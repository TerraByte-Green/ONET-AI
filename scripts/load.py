"""Load the CSVs in data/ (O*NET) and data/bls/ (BLS OEWS) into the onet schema, replacing whatever is there.

Usage:
    python scripts/load.py [--data data] [--wait-for-migrations SECONDS] [--size-limit-mb MB]

Reads DATABASE_URL from the environment or from .env. The password in it may
contain any characters, encoded or not. Alternatively, leave the password out of
the URL and set DATABASE_PASSWORD. The schema must already exist (apply supabase/migrations/ first). Everything runs in one transaction:
if any table fails to load or a row count doesn't match the manifest, nothing
changes. BLS tables load only if manifest.json has a "bls" entry. After the
load it prints table sizes and warns if the database is near --size-limit-mb.
"""

import argparse
import json
import os
import re
import sys
import time
from pathlib import Path

import psycopg
from dotenv import load_dotenv

SCHEMA = "onet"
# Supabase Free plan database size limit; override with --size-limit-mb.
DEFAULT_SIZE_LIMIT_MB = 500


def split_raw_password(url):
    """Pull an unencoded password out of postgresql://user:PASSWORD@host/...

    The password is everything between the first ':' after the user and the
    last '@', so it may contain any characters, including '@', '%', '/' and '#'.
    """
    m = re.fullmatch(r"(postgres(?:ql)?://[^:@/]*):(.*)@([^@]*)", url, re.S)
    if not m:
        return url, None
    return f"{m[1]}@{m[3]}", m[2]


def connect(url, **kwargs):
    """Connect without letting connection-string errors echo the password into logs."""
    password = os.environ.get("DATABASE_PASSWORD")
    try:
        psycopg.conninfo.conninfo_to_dict(url)
    except psycopg.ProgrammingError:
        # Not a valid URL as written, most likely an unencoded password.
        url, raw = split_raw_password(url)
        password = password or raw
    if password:
        kwargs["password"] = password
    try:
        return psycopg.connect(url, **kwargs)
    except psycopg.ProgrammingError:
        sys.exit("DATABASE_URL could not be parsed. Expected "
                 "postgresql://user:password@host:port/database")


def wait_for_migrations(url, migrations_dir, timeout):
    """Block until Supabase has applied the newest migration in the repo.

    Used in CI, where the Supabase GitHub integration applies migrations on the
    same push that triggers this load.
    """
    latest = max(p.name.split("_", 1)[0] for p in migrations_dir.glob("*.sql"))
    deadline = time.monotonic() + timeout
    with connect(url, autocommit=True) as conn:
        while True:
            try:
                applied = conn.execute(
                    "select 1 from supabase_migrations.schema_migrations where version = %s",
                    (latest,)).fetchone()
            except psycopg.errors.UndefinedTable:
                applied = None
            if applied:
                print(f"Migration {latest} is applied")
                return
            if time.monotonic() > deadline:
                sys.exit(f"Timed out after {timeout}s waiting for migration {latest}. "
                         "Check the Supabase GitHub integration's deploy log.")
            print(f"Waiting for Supabase to apply migration {latest}...")
            time.sleep(15)


def main():
    root = Path(__file__).resolve().parent.parent
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--data", type=Path, default=root / "data",
                    help="directory containing the CSVs and manifest.json")
    ap.add_argument("--wait-for-migrations", type=int, metavar="SECONDS",
                    help="first wait up to SECONDS for the newest supabase/migrations "
                         "file to be applied (for CI with the Supabase GitHub integration)")
    ap.add_argument("--size-limit-mb", type=int, default=DEFAULT_SIZE_LIMIT_MB,
                    help="database size limit of the Supabase plan, for the size check "
                         f"(default {DEFAULT_SIZE_LIMIT_MB})")
    args = ap.parse_args()

    load_dotenv(root / ".env")
    url = os.environ.get("DATABASE_URL")
    if not url:
        sys.exit("DATABASE_URL is not set (see .env.example)")

    if args.wait_for_migrations:
        wait_for_migrations(url, root / "supabase" / "migrations", args.wait_for_migrations)

    manifest = json.loads((args.data / "manifest.json").read_text())
    # (label, manifest section, CSV directory, release table)
    datasets = [("O*NET", manifest, args.data, "release_info")]
    if "bls" in manifest:
        datasets.append(("BLS OEWS", manifest["bls"], args.data / "bls", "bls_release_info"))
    else:
        print("No \"bls\" entry in manifest.json; skipping BLS tables")

    all_tables = [t["table"] for _, m, _, rel in datasets for t in m["tables"]]
    release_tables = [rel for _, _, _, rel in datasets]
    total = 0

    with connect(url) as conn:
        with conn.cursor() as cur:
            # One truncate for everything: the crosswalk references tables in both sets.
            qualified = ", ".join(f"{SCHEMA}.{t}" for t in all_tables + release_tables)
            cur.execute(f"truncate {qualified} restart identity")

            for label, section, csv_dir, release_table in datasets:
                print(f"Loading {label} {section['release']} ({len(section['tables'])} tables)")
                for entry in section["tables"]:
                    total += load_table(cur, csv_dir, entry["table"], entry["rows"])
                cur.execute(
                    f"insert into {SCHEMA}.{release_table} "
                    "(release, release_name, source_url, license) values (%s, %s, %s, %s)",
                    (section["release"], section["release_name"],
                     section["source_url"], section["license"]))
        conn.commit()

        # Refresh planner statistics after the bulk load.
        conn.autocommit = True
        conn.execute(f"analyze {qualified}")
        report_sizes(conn, all_tables, args.size_limit_mb)

    print(f"Done: {total:,} rows loaded.")


def load_table(cur, csv_dir, table, expected):
    start = time.monotonic()
    path = csv_dir / f"{table}.csv"
    with path.open("rb") as fh:
        header = fh.readline().decode("utf-8").strip()
        copy_sql = f"copy {SCHEMA}.{table} ({header}) from stdin with (format csv)"
        with cur.copy(copy_sql) as copy:
            while chunk := fh.read(1 << 20):
                copy.write(chunk)
    cur.execute(f"select count(*) from {SCHEMA}.{table}")
    loaded = cur.fetchone()[0]
    if loaded != expected:
        raise RuntimeError(f"{table}: loaded {loaded} rows, manifest says {expected}")
    print(f"  {table:<36} {loaded:>8,} rows  {time.monotonic() - start:5.1f}s")
    return loaded


def report_sizes(conn, tables, limit_mb):
    """Print the largest tables (with indexes) and the database size vs the plan limit."""
    rows = conn.execute(
        "select c.relname, pg_total_relation_size(c.oid) from pg_class c "
        "join pg_namespace n on n.oid = c.relnamespace "
        "where n.nspname = %s and c.relname = any(%s) order by 2 desc limit 5",
        (SCHEMA, tables)).fetchall()
    print("Largest tables (data + indexes):")
    for name, size in rows:
        print(f"  {name:<36} {size / 2**20:8.1f} MB")
    db_mb = conn.execute("select pg_database_size(current_database())").fetchone()[0] / 2**20
    print(f"Database size: {db_mb:.1f} MB of {limit_mb} MB plan limit ({db_mb / limit_mb:.0%})")
    if db_mb > 0.8 * limit_mb:
        print(f"WARNING: database is over 80% of the {limit_mb} MB limit")


if __name__ == "__main__":
    main()
