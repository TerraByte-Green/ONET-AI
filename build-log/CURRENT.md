Phase: 07 Regional jobs and wages page
Story: S5 O*NET panel on /regions (S3, S4 code done, awaiting build + browser check)
Status: in progress. S3, S4, S5 code committed and pushed (cce53ca, 90ee81d) on phase-07-regions; not yet built or browser checked.
Next step: branch phase-07-regions pushed (cce53ca). User opens PR at https://github.com/TerraByte-Green/ONET-AI/pull/new/phase-07-regions with Render previews on; on the preview URL check /regions: S3 controls/URL/no-JS; S4 chart for a normal job (15-1252.00), an hourly-only job (actors 27-2011.00: picker, map, tables and chart all hourly), an annual-only job (a teacher code), and a top-coded job (a physician code). S5: panel title, zone, top 3 interests, top 5 essential skills match /occupations/[code]. Then tick S3, S4, S5; next is S6 (Jobs and wages section on occupation page).
Blockers: no local Node; checks must run on VM or live deploy. Verify the hourly-only/annual-only reason text in web/components/WageRange.tsx against the OEWS technical notes (written from memory). Pending from user: phase 05 build/lint + EXPLAIN check; build/type check and browser check of bls.ts and StateMap.
Key files: web/app/regions/page.tsx, web/components/WageRange.tsx, web/lib/bls-metrics.ts, web/lib/bls.ts, web/components/StateMap.tsx, web/lib/site.ts
Metrics on /regions: employment, jobs per 1,000, median and mean annual wage (hourly for hourly-only jobs). Location quotient dropped; no separate hourly mean column.
Deploy: GitHub (user pushes) -> Render auto-deploys web/; Supabase applies migrations on push; load-data.yml loads data. Checks must run on a GCP VM or the live deployment.
Map source: https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_state_20m.zip -> python3 scripts/build_state_map.py <zip>
