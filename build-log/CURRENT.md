Phase: 06 BLS OEWS data load
Story: S1/S4/S5 verification (S2, S3 done)
Status: blocked on user DB run
Next step: user follows ref/BLS_LOAD_INSTRUCTIONS.txt: applies migrations 20261114000000/000100, runs `python scripts/load.py`, then `psql "$DATABASE_URL" -f scripts/check_bls.sql`; tick S1/S4/S5 if counts match, both EXPLAINs use indexes, DB size is under limit.
Blockers: S5 "anon can read" conflicts with existing no-anon policy; built to match existing, needs user confirmation. Still pending from phase 05: user runs build/lint and EXPLAIN check.
Key files: planning/phase-06-bls-data-load.md, supabase/migrations/20261114000000_create_bls_schema.sql, supabase/migrations/20261114000100_create_bls_views.sql, scripts/build_bls_csv.py, scripts/load.py, scripts/check_bls.sql
Notes: build_bls_csv.py is stdlib-only (~100s). Crosswalk: 818 direct OEWS codes, 12 aggregates -> 28 O*NET SOC6, 21 O*NET SOC6 not in OEWS.
Uncommitted: all phase 06 work (migrations, scripts, data/bls/, planning, build-log). No local .env on this machine yet.
