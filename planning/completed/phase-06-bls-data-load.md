# Phase 06: BLS OEWS data load
Goal: Load all 413,527 rows of BLS OEWS May 2025 (ref/all_data.xlsx) into Supabase, linked to O*NET occupations through a SOC crosswalk.
## Stories
- [x] S1: Schema migration: bls_area (area code, title, area_type 1/2/3/4/6, prim_state), bls_industry (naics, title, i_group), bls_ownership (own_code, label), bls_oews_estimate (area, naics, own_code, occ_code, o_group, occ_title, tot_emp, emp_prse, jobs_1000, loc_quotient, pct_total, pct_rpt, h_/a_ mean and percentiles, mean_prse, annual_only, hourly_only), plus a source/release table | Done when: migration applies cleanly; numeric columns are numeric; markers `*` and `**` become NULL with a reason flag and `#` (top-coded wage) is kept distinguishable from "not available"; PK chosen after S2 proves uniqueness (aggregated occupations appear twice, as broad and detailed).
- [x] S2: scripts/build_bls_csv.py: xlsx to CSVs in data/bls/, entry in data/manifest.json (release "May 2025", source URL, row counts) | Done when: script fails on any unexpected header, marker or non-numeric value; row count is 413,527; key uniqueness is checked; Field Descriptions sheet is not loaded but its marker rules are enforced.
- [x] S3: SOC crosswalk table onet_oews_crosswalk (onetsoc_code to OEWS occ_code) | Done when: 818 direct SOC6 matches are generated; the 12 OEWS aggregate codes (13-1020, 13-2020, 21-1018, 25-2052, 25-9045, 29-2010, 31-1120, 39-7010, 47-4090, 51-2028, 51-2090, 53-1047) are mapped by hand to their 28 O*NET SOC6 codes (33 O*NET-SOC codes), each checked against BLS OEWS documentation; any O*NET code left unmatched is listed in DECISIONS.md with the reason.
- [x] S4: Extend scripts/load.py to load BLS tables (COPY, same .env) | Done when: Supabase row counts match the manifest; reload is idempotent; table size checked against the Supabase plan storage limit.
- [x] S5: Indexes and views: estimates by (occ_code, area_type), by area; view joining crosswalk + cross-industry estimates per O*NET code; grants/RLS match existing O*NET tables | Done when: EXPLAIN ANALYZE on "one occupation, all states" and "one occupation, all metro/nonmetro areas in a state" uses indexes; anon key can read, not write.

## Status notes (2026-11-14)
- S1, S4, S5: code written (supabase/migrations/20261114000000_create_bls_schema.sql, 20261114000100_create_bls_views.sql, scripts/load.py). Not ticked until the user applies the migrations, runs load.py and scripts/check_bls.sql.
- S5 conflict: "anon key can read" contradicts "grants match existing O*NET tables" (anon has no access to onet). Built to match existing; user to confirm.

## Completion (2026-11-28)
- S1, S4, S5 verified by user on the deployed pipeline (GitHub push -> Supabase migrations + load-data.yml). S5 kept the existing no-anon policy (app reads server-side only).
