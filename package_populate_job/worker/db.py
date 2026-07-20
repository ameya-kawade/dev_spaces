import os
import uuid
from sqlalchemy import create_engine, MetaData, Table, Column, Integer, String, Index, text, select, insert, update

# --- PostgreSQL Migration Notes ---
# 1. Change DATABASE_URL to postgresql+psycopg2://user:pass@host/db
# 2. In schema: INTEGER AUTOINCREMENT → use autoincrement=True on BigInteger column
#    SQLAlchemy maps this to BIGSERIAL automatically for PostgreSQL
# 3. Timestamp columns: replace TEXT + datetime('now') with TIMESTAMP + func.now()
# 4. Boolean: replace INTEGER (0/1) with Boolean() — SQLAlchemy handles both dialects
# 5. Upsert: ON CONFLICT(attr_name) DO UPDATE syntax is identical for PostgreSQL 9.5+
# 6. Add alembic for schema migrations before going to production
# 7. Add connection pooling: pool_size=10, max_overflow=20 in create_engine()
# ---------------------------------

metadata = MetaData()

packages = Table(
    'packages',
    metadata,
    Column('id', String, primary_key=True),
    Column('attr_name', String, nullable=False, unique=True),
    Column('pname', String, nullable=False),
    Column('version', String, nullable=False),
    Column('description', String, nullable=False, server_default=''),
    Column('category', String, nullable=False),
    Column('is_popular', Integer, nullable=False, server_default='0'),
    Column('nixpkgs_ref', String, nullable=False),
    Column('last_seen', String),
    Column('created_at', String, nullable=False, server_default=text("(datetime('now'))")),
    Column('updated_at', String, nullable=False, server_default=text("(datetime('now'))")),
)

sync_log = Table(
    'sync_log',
    metadata,
    Column('id', Integer, primary_key=True, autoincrement=True),
    Column('nixpkgs_ref', String, nullable=False),
    Column('started_at', String, nullable=False),
    Column('finished_at', String),
    Column('status', String, nullable=False, server_default='running'),
    Column('packages_added', Integer, nullable=False, server_default='0'),
    Column('packages_updated', Integer, nullable=False, server_default='0'),
    Column('packages_skipped', Integer, nullable=False, server_default='0'),
    Column('queries_run', Integer, nullable=False, server_default='0'),
    Column('queries_failed', Integer, nullable=False, server_default='0'),
    Column('error_message', String),
)

# Explicitly define indices
Index('idx_packages_pname', packages.c.pname)
Index('idx_packages_category', packages.c.category)
Index('idx_packages_popular', packages.c.is_popular)

def get_engine(database_url: str):
    return create_engine(database_url)

def init_db(engine):
    metadata.create_all(engine)

def calculate_upsert_stats(conn, package_list, nixpkgs_ref):
    """
    Query the database to see which packages would be added, updated, or skipped.
    Returns: (would_insert, would_update, would_skip)
    """
    if not package_list:
        return 0, 0, 0

    would_insert = 0
    would_update = 0
    would_skip = 0

    attr_names = [pkg['attr_name'] for pkg in package_list]
    
    # Process in chunks of 500 to avoid limits on IN operator
    chunk_size = 500
    existing_map = {}
    for i in range(0, len(attr_names), chunk_size):
        chunk_attrs = attr_names[i:i+chunk_size]
        stmt = select(
            packages.c.attr_name,
            packages.c.pname,
            packages.c.version,
            packages.c.description,
            packages.c.category,
            packages.c.is_popular,
            packages.c.nixpkgs_ref
        ).where(packages.c.attr_name.in_(chunk_attrs))
        
        rows = conn.execute(stmt).mappings().all()
        for row in rows:
            existing_map[row['attr_name']] = row

    for pkg in package_list:
        attr_name = pkg['attr_name']
        if attr_name not in existing_map:
            would_insert += 1
        else:
            existing = existing_map[attr_name]
            has_changed = (
                existing['pname'] != pkg['pname'] or
                existing['version'] != pkg['version'] or
                existing['description'] != pkg['description'] or
                existing['category'] != pkg['category'] or
                existing['nixpkgs_ref'] != nixpkgs_ref
            )
            if has_changed:
                would_update += 1
            else:
                would_skip += 1

    return would_insert, would_update, would_skip

def upsert_packages(conn, package_list, nixpkgs_ref, now_str):
    """
    Upsert packages into SQLite database using sqlite dialect.
    DO NOT overwrite is_popular.
    Returns: (added, updated, skipped)
    """
    if not package_list:
        return 0, 0, 0

    # First calculate stats to log correctly
    added, updated, skipped = calculate_upsert_stats(conn, package_list, nixpkgs_ref)

    # Use SQLite's insert with on_conflict_do_update
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    # SQLite limits variables in a single statement. Let's write in chunks.
    chunk_size = 500
    for i in range(0, len(package_list), chunk_size):
        chunk = package_list[i:i+chunk_size]
        
        values_list = []
        for pkg in chunk:
            values_list.append({
                'id': pkg.get('id') or str(uuid.uuid4()),
                'attr_name': pkg['attr_name'],
                'pname': pkg['pname'],
                'version': pkg['version'],
                'description': pkg['description'],
                'category': pkg['category'],
                'is_popular': pkg['is_popular'],
                'nixpkgs_ref': nixpkgs_ref,
                'last_seen': now_str,
                'created_at': now_str,
                'updated_at': now_str
            })

        insert_stmt = sqlite_insert(packages)
        upsert_stmt = insert_stmt.on_conflict_do_update(
            index_elements=['attr_name'],
            set_={
                'version': insert_stmt.excluded.version,
                'description': insert_stmt.excluded.description,
                'last_seen': insert_stmt.excluded.last_seen,
                'updated_at': insert_stmt.excluded.updated_at,
                'nixpkgs_ref': insert_stmt.excluded.nixpkgs_ref,
                'pname': insert_stmt.excluded.pname,
                'category': insert_stmt.excluded.category,
            }
        )
        conn.execute(upsert_stmt, values_list)

    return added, updated, skipped
