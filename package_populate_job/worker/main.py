import argparse
import asyncio
import logging
import os
import sys
from datetime import datetime

from sqlalchemy import insert, update

from worker.db import get_engine, init_db, sync_log
from worker.catalogue import run_catalogue_sync

logger = logging.getLogger(__name__)

class Config:
    NIXPKGS_REF = os.getenv("NIXPKGS_REF", "github:NixOS/nixpkgs/nixos-25.05")
    DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./packages.db")
    MAX_CONCURRENT_NIX = int(os.getenv("MAX_CONCURRENT_NIX", "2"))
    QUERY_DELAY_MS = int(os.getenv("QUERY_DELAY_MS", "500"))
    NIX_SEARCH_TIMEOUT = int(os.getenv("NIX_SEARCH_TIMEOUT", "120"))
    LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")

def setup_logging(level: str):
    numeric_level = getattr(logging, level.upper(), None)
    if not isinstance(numeric_level, int):
        numeric_level = logging.INFO
        
    handler = logging.StreamHandler(sys.stderr)
    formatter = jsonlogger.JsonFormatter(
        fmt='%(asctime)s %(levelname)s %(name)s %(message)s'
    )
    handler.setFormatter(formatter)
    
    root_logger = logging.getLogger()
    root_logger.setLevel(numeric_level)
    # Clear any default handlers to avoid duplicate output
    root_logger.handlers = []
    root_logger.addHandler(handler)

def print_dry_run_table(dry_run_summary: list):
    print(f"\n{'Category':<20} | {'Raw':<8} | {'Filtered':<10} | {'Would Insert':<14} | {'Would Update':<14}")
    print("-" * 76)
    for row in dry_run_summary:
        print(f"{row['category']:<20} | {row['raw']:<8} | {row['filtered']:<10} | {row['would_insert']:<14} | {row['would_update']:<14}")
    print("-" * 76)

def print_stats(engine):
    from sqlalchemy import select, func
    from worker.db import packages, sync_log
    
    try:
        with engine.connect() as conn:
            # Total packages
            total_stmt = select(func.count()).select_from(packages)
            total_pkgs = conn.execute(total_stmt).scalar() or 0
            
            # Category breakdown
            cat_stmt = select(packages.c.category, func.count()).select_from(packages).group_by(packages.c.category)
            cat_counts = conn.execute(cat_stmt).all()
            
            # Popular packages
            pop_stmt = select(func.count()).select_from(packages).where(packages.c.is_popular == 1)
            pop_pkgs = conn.execute(pop_stmt).scalar() or 0
            
            # Last sync
            sync_stmt = select(
                sync_log.c.nixpkgs_ref,
                sync_log.c.started_at,
                sync_log.c.finished_at,
                sync_log.c.status,
                sync_log.c.packages_added,
                sync_log.c.packages_updated,
                sync_log.c.packages_skipped
            ).order_by(sync_log.c.id.desc()).limit(1)
            
            last_sync = conn.execute(sync_stmt).mappings().first()
            
        print("Database Statistics:")
        print("--------------------")
        print(f"Total Packages:   {total_pkgs}")
        print(f"Popular Packages: {pop_pkgs}")
        print("\nCategory Breakdown:")
        for cat, count in cat_counts:
            print(f"  - {cat:<20}: {count}")
            
        print("\nLast Sync:")
        if last_sync:
            print(f"  Nixpkgs Ref: {last_sync['nixpkgs_ref']}")
            print(f"  Started At:  {last_sync['started_at']}")
            print(f"  Finished At: {last_sync['finished_at']}")
            print(f"  Status:      {last_sync['status']}")
            print(f"  Added:       {last_sync['packages_added']}")
            print(f"  Updated:     {last_sync['packages_updated']}")
            print(f"  Skipped:     {last_sync['packages_skipped']}")
        else:
            print("  No sync has been run yet.")
    except Exception as e:
        print(f"Error fetching stats from database: {e}", file=sys.stderr)
        sys.exit(1)

async def main_async():
    config = Config()
    
    # Import jsonlogger dynamically to avoid import error if requirements are not installed
    # (though they should be installed, importing here is safe)
    global jsonlogger
    from pythonjsonlogger import jsonlogger

    parser = argparse.ArgumentParser(description="Nix Package Catalogue Populator Worker")
    subparsers = parser.add_subparsers(dest="command", required=True)
    
    # Sync command
    sync_parser = subparsers.add_parser("sync", help="Sync packages database with nixpkgs search results")
    sync_parser.add_argument("--dry-run", action="store_true", help="Execute sync but do not write to packages table")
    sync_parser.add_argument("--category", type=str, default=None, help="Filter to only run queries in this category")
    
    # Stats command
    subparsers.add_parser("stats", help="Show current packages database status")
    
    args = parser.parse_args()
    
    if args.command == "sync":
        # Setup logging only for sync commands
        setup_logging(config.LOG_LEVEL)
        
        engine = get_engine(config.DATABASE_URL)
        init_db(engine)
        
        if args.dry_run:
            try:
                sync_stats, dry_run_summary = await run_catalogue_sync(
                    engine, config, category_filter=args.category, dry_run=True
                )
                print_dry_run_table(dry_run_summary)
            except FileNotFoundError as e:
                logger.error(f"Sync failed: {e}")
                sys.stderr.write(f"Error: {e}\n")
                sys.exit(1)
            except Exception as e:
                logger.exception("Dry run failed")
                sys.exit(1)
        else:
            # Real sync: manage sync_log lifecycle
            conn = engine.connect()
            trans = conn.begin()
            log_id = None
            started_at = datetime.utcnow().isoformat() + "Z"
            
            try:
                stmt = insert(sync_log).values(
                    nixpkgs_ref=config.NIXPKGS_REF,
                    started_at=started_at,
                    status="running",
                    packages_added=0,
                    packages_updated=0,
                    packages_skipped=0,
                    queries_run=0,
                    queries_failed=0
                )
                res = conn.execute(stmt)
                log_id = res.inserted_primary_key[0]
                trans.commit()
            except Exception as e:
                trans.rollback()
                conn.close()
                sys.stderr.write(f"Database write failure during initialization of sync_log: {e}\n")
                raise e
            
            sync_stats = {
                "packages_added": 0,
                "packages_updated": 0,
                "packages_skipped": 0,
                "queries_run": 0,
                "queries_failed": 0
            }
            
            try:
                sync_stats, _ = await run_catalogue_sync(
                    engine, config, category_filter=args.category, dry_run=False
                )
                
                # Write success status
                trans = conn.begin()
                finished_at = datetime.utcnow().isoformat() + "Z"
                upd_stmt = update(sync_log).where(sync_log.c.id == log_id).values(
                    finished_at=finished_at,
                    status="success",
                    packages_added=sync_stats["packages_added"],
                    packages_updated=sync_stats["packages_updated"],
                    packages_skipped=sync_stats["packages_skipped"],
                    queries_run=sync_stats["queries_run"],
                    queries_failed=sync_stats["queries_failed"]
                )
                conn.execute(upd_stmt)
                trans.commit()
                
            except FileNotFoundError as e:
                # Update sync_log to failed
                try:
                    trans = conn.begin()
                    finished_at = datetime.utcnow().isoformat() + "Z"
                    upd_stmt = update(sync_log).where(sync_log.c.id == log_id).values(
                        finished_at=finished_at,
                        status="failed",
                        packages_added=sync_stats["packages_added"],
                        packages_updated=sync_stats["packages_updated"],
                        packages_skipped=sync_stats["packages_skipped"],
                        queries_run=sync_stats["queries_run"],
                        queries_failed=sync_stats["queries_failed"],
                        error_message=str(e)
                    )
                    conn.execute(upd_stmt)
                    trans.commit()
                except Exception:
                    pass
                sys.stderr.write(f"Error: {e}\n")
                sys.exit(1)
                
            except Exception as e:
                # Update sync_log to failed
                try:
                    trans = conn.begin()
                    finished_at = datetime.utcnow().isoformat() + "Z"
                    upd_stmt = update(sync_log).where(sync_log.c.id == log_id).values(
                        finished_at=finished_at,
                        status="failed",
                        packages_added=sync_stats.get("packages_added", 0),
                        packages_updated=sync_stats.get("packages_updated", 0),
                        packages_skipped=sync_stats.get("packages_skipped", 0),
                        queries_run=sync_stats.get("queries_run", 0),
                        queries_failed=sync_stats.get("queries_failed", 0),
                        error_message=str(e)
                    )
                    conn.execute(upd_stmt)
                    trans.commit()
                except Exception:
                    pass
                
                logger.error("sync finished", extra={
                    "status": "failed",
                    "total_added": sync_stats.get("packages_added", 0),
                    "total_updated": sync_stats.get("packages_updated", 0),
                    "total_skipped": sync_stats.get("packages_skipped", 0),
                    "duration_seconds": 0.0
                })
                raise e
            finally:
                conn.close()
                
    elif args.command == "stats":
        engine = get_engine(config.DATABASE_URL)
        print_stats(engine)

def main():
    asyncio.run(main_async())

if __name__ == "__main__":
    main()
