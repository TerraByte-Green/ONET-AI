Phase: 07 Regional jobs and wages page
Story: S3 /regions controls, S4 wage chart, S5 O*NET panel (all live; awaiting user browser check before ticking)
Status: in progress. Live site checked by HTML fetch on 2026-12-16 (https://tbg-career-explorer-1g6n.onrender.com/regions).
Next step: (1) user checks AI widget fix fe348cb on live site (phase 09 S1); if Render build fails, fix first. (2) user does the browser check (visuals, map, JS-on controls, map keyboard focus) and decides whether S3 passes with the known issue below or stays open until it is fixed. Then tick S3, S4, S5; next is S6 (Jobs and wages section on occupation page).
Fetch results: S3 passes except known issue. S5 passes (15-1252.00 and 27-2011.00 match /occupations/[code]). Actors hourly-only display and new WageRange note are live.
Known issue (S3, not fixed, user said no changes): web/app/regions/page.tsx:74 clears state when no job is picked (stateKnown false), so /regions?q=nurse&metric=amedian&state=TX drops state=TX from hidden input and Pick links. Works once a job is picked.
Not an issue: search order is correct by design (code, exact title, title prefix, title contains, alt, reported, tech; then title). /regions picker shows the first 8 results only (PICK_RESULTS); user chose to leave it.
Blockers: no local Node; checks must run on VM or live deploy. Verify top-code cutoffs ($115/hr, $239,200/yr) in OEWS table footnotes. S4 annual-only (teacher) and top-coded (physician) jobs not yet checked. Pending from user: phase 05 build/lint + EXPLAIN check; build/type check of bls.ts and StateMap.
Key files: web/components/AiWidget.tsx, planning/README.md (phases 09-16 added 2026-12-26), web/app/regions/page.tsx, web/components/WageRange.tsx, web/lib/bls-metrics.ts, web/lib/bls.ts, web/lib/onet.ts, web/components/StateMap.tsx
Deploy: GitHub -> Render auto-deploys web/ from main; Supabase applies migrations on push; load-data.yml loads data. Live URL: https://tbg-career-explorer-1g6n.onrender.com
Map source: https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_state_20m.zip -> python3 scripts/build_state_map.py <zip>
