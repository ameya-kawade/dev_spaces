import asyncio
import logging
import time
from datetime import datetime

from worker.runner import run_nix_search
from worker.filter import parse_and_filter
from worker.db import upsert_packages, calculate_upsert_stats

logger = logging.getLogger(__name__)

CATEGORIES = {
    "runtime": [
        "nodejs", "python3", "ruby", "go", "rust", "java", "php", "dotnet", "elixir",
        "erlang", "scala", "kotlin", "swift", "perl", "lua", "r", "zig", "nim", "crystal",
        "deno", "bun"
    ],
    "package_manager": [
        "yarn", "pnpm", "cargo", "poetry", "pipenv", "maven", "gradle", "sbt",
        "mix", "bundler", "composer", "cabal-install", "stack", "rustup"
    ],
    "build_tool": [
        "cmake", "gnumake", "ninja", "bazel", "meson", "pkg-config", "autoconf",
        "automake", "gcc", "clang", "llvm", "binutils"
    ],
    "database": [
        "postgresql", "mysql", "sqlite", "redis", "mongodb", "mariadb",
        "cassandra", "elasticsearch", "memcached", "influxdb"
    ],
    "devops": [
        "kubectl", "helm", "terraform", "ansible", "awscli2", "azure-cli",
        "google-cloud-sdk", "k9s", "kind", "minikube", "skaffold",
        "argocd", "vault", "consul", "pulumi"
    ],
    "cli_tool": [
        "git", "curl", "wget", "jq", "yq", "ripgrep", "fzf", "tmux", "zsh", "fish",
        "htop", "tree", "unzip", "openssl", "gnupg", "age", "sops", "direnv",
        "starship", "neovim", "vim", "bat", "fd", "delta", "gh", "glab"
    ],
    "language_server": [
        "pyright", "rust-analyzer", "gopls", "nil", "lua-language-server", "clangd"
    ],
    "container": [
        "docker", "podman", "buildah", "skopeo", "dive", "containerd"
    ],
    "data_science": [
        "jupyter", "pandas", "numpy", "scipy", "scikit-learn", "matplotlib"
    ]
}

async def run_single_query_workflow(
    query: str,
    category: str,
    nixpkgs_ref: str,
    timeout: int,
    sem: asyncio.Semaphore,
    delay_ms: int,
    stats_aggregator: dict
):
    """
    Run nix search for a single query with retry logic.
    Filters the results and adds them to category results.
    """
    start_time = time.monotonic()
    attempts = 4
    backoff = 2.0
    raw_results = {}
    success = False
    
    async with sem:
        for attempt in range(1, attempts + 1):
            logger.info("query started", extra={"query": query, "category": category})
            try:
                raw_results = await run_nix_search(query, nixpkgs_ref, timeout)
                success = True
                break
            except Exception as e:
                logger.error("query failed", extra={
                    "query": query,
                    "category": category,
                    "error": str(e),
                    "attempt": attempt
                })
                if attempt == attempts:
                    stats_aggregator["queries_failed"] += 1
                    return
                # Wait with exponential backoff
                await asyncio.sleep(backoff)
                backoff *= 2.0

    if success:
        duration = time.monotonic() - start_time
        stats_aggregator["queries_run"] += 1
        
        raw_count = len(raw_results)
        filtered_pkgs = parse_and_filter(raw_results, category)
        after_filter_count = len(filtered_pkgs)
        
        logger.info("query finished", extra={
            "query": query,
            "category": category,
            "raw_count": raw_count,
            "after_filter_count": after_filter_count,
            "duration_seconds": duration
        })
        
        stats_aggregator["raw_sum"] += raw_count
        for pkg in filtered_pkgs:
            attr_name = pkg["attr_name"]
            stats_aggregator["category_packages"][attr_name] = pkg

async def run_catalogue_sync(engine, config, category_filter=None, dry_run=False):
    """
    Run the complete catalogue synchronization process.
    """
    categories_to_run = {}
    if category_filter:
        if category_filter in CATEGORIES:
            categories_to_run = {category_filter: CATEGORIES[category_filter]}
        else:
            raise ValueError(f"Unknown category: {category_filter}")
    else:
        categories_to_run = CATEGORIES
        
    total_queries = sum(len(queries) for queries in categories_to_run.values())
    
    logger.info("sync started", extra={
        "nixpkgs_ref": config.NIXPKGS_REF,
        "total_queries": total_queries
    })
    
    sync_stats = {
        "packages_added": 0,
        "packages_updated": 0,
        "packages_skipped": 0,
        "queries_run": 0,
        "queries_failed": 0,
    }
    
    start_time = time.monotonic()
    dry_run_summary = []
    
    sem = asyncio.Semaphore(config.MAX_CONCURRENT_NIX)
    
    conn = None
    trans = None
    if not dry_run:
        conn = engine.connect()
        trans = conn.begin()
        
    try:
        for category, queries in categories_to_run.items():
            stats_aggregator = {
                "queries_run": 0,
                "queries_failed": 0,
                "raw_sum": 0,
                "category_packages": {}
            }
            
            # Run queries concurrently (respecting semaphore & launching with 500ms delay)
            tasks = []
            for query in queries:
                task = asyncio.create_task(
                    run_single_query_workflow(
                        query, category, config.NIXPKGS_REF, config.NIX_SEARCH_TIMEOUT,
                        sem, config.QUERY_DELAY_MS, stats_aggregator
                    )
                )
                tasks.append(task)
                # Apply delay between launching each query
                await asyncio.sleep(config.QUERY_DELAY_MS / 1000.0)
                
            await asyncio.gather(*tasks)
            
            sync_stats["queries_run"] += stats_aggregator["queries_run"]
            sync_stats["queries_failed"] += stats_aggregator["queries_failed"]
            
            category_packages_list = list(stats_aggregator["category_packages"].values())
            raw_sum = stats_aggregator["raw_sum"]
            filtered_count = len(category_packages_list)
            
            now_str = datetime.utcnow().isoformat() + "Z"
            
            if dry_run:
                # Calculate what would be inserted or updated
                with engine.connect() as check_conn:
                    w_insert, w_update, w_skip = calculate_upsert_stats(
                        check_conn, category_packages_list, config.NIXPKGS_REF
                    )
                dry_run_summary.append({
                    "category": category,
                    "raw": raw_sum,
                    "filtered": filtered_count,
                    "would_insert": w_insert,
                    "would_update": w_update,
                    "would_skip": w_skip
                })
                sync_stats["packages_added"] += w_insert
                sync_stats["packages_updated"] += w_update
                sync_stats["packages_skipped"] += w_skip
            else:
                added, updated, skipped = upsert_packages(
                    conn, category_packages_list, config.NIXPKGS_REF, now_str
                )
                sync_stats["packages_added"] += added
                sync_stats["packages_updated"] += updated
                sync_stats["packages_skipped"] += skipped
                
                logger.info("upsert batch", extra={
                    "category": category,
                    "added": added,
                    "updated": updated,
                    "skipped": skipped
                })
                
        if not dry_run and trans:
            trans.commit()
            
    except Exception as e:
        if not dry_run and trans:
            trans.rollback()
        raise e
    finally:
        if not dry_run and conn:
            conn.close()
            
    duration = time.monotonic() - start_time
    
    # Log sync finished
    logger.info("sync finished", extra={
        "status": "success",
        "total_added": sync_stats["packages_added"],
        "total_updated": sync_stats["packages_updated"],
        "total_skipped": sync_stats["packages_skipped"],
        "duration_seconds": duration
    })
    
    return sync_stats, dry_run_summary
