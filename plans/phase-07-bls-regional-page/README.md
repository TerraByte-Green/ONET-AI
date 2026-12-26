# Phase 07: Regional jobs and wages page
Goal: Show OEWS employment and wages by national, state, territory and metro/nonmetro area next to O*NET data, on a new /regions page and a section on each occupation page.
## Tasks
- [x] S1: src/web/lib/bls.ts data access (parameterized, via lib/db.ts): national summary for an O*NET code, all states, metro/nonmetro areas (optionally by state), national industry breakdown | Done when: each function returns typed rows; aggregate-code matches and suppressed values are marked in the result.
- [x] S2: Map approach: state choropleth as an inline SVG component (states + DC; territories as a list); choose a geometry source with a confirmed license and record it in ref/decisions.md; no metro boundary map (metro/nonmetro shown as tables) | Done when: component renders from a metric + values, has a legend, keyboard focus per state, and a table alternative for screen readers.
- [ ] S3: /regions page: occupation picker, metric picker (employment, jobs per 1,000, median annual wage, mean annual wage; hourly versions for hourly-only jobs), state map, ranked state table, metro/nonmetro table filterable by state; all state in the URL | Done when: changing any control updates the URL and results; works without JS (GET form) like /search.
- [ ] S4: Wage distribution chart (10th to 90th percentile) for national vs selected area | Done when: hourly-only and annual-only occupations display correctly; top-coded wages read as "at least $X".
- [ ] S5: O*NET panel on /regions: title, job zone, top interests, top skills, link to /occupations/[code] | Done when: panel matches data shown on the occupation page.
- [ ] S6: "Jobs and wages" section on /occupations/[code]: national employment and wages, top 5 states, link to /regions with the occupation preselected | Done when: occupations with no OEWS match show a clear "no BLS estimate" note.
- [ ] S7: Data notes and export: source citation with both versions (O*NET 31.0, OEWS May 2025), suppression legend, aggregate-code note ("BLS reports this as part of <group>"), CSV export of the current tables | Done when: CSV matches on-screen rows.
- [ ] S8: Brand, accessibility and mobile check against ref/BRANDGUIDE.md and src/web/DESIGN.md | Done when: color contrast passes, map colors are distinguishable without color alone (values in table), layout works at phone width.

## Resume point
Phase: 07 Regional jobs and wages page
Story: S3 to S8 (all code written; none ticked, waiting on user checks)
Status: in progress. S3 to S5 live; S6 to S8 written, uncommitted, not built. Phase 09 S2+S3 (CSV) committed locally in 1fb9734; push and build not confirmed.
Next step: user runs build, lint and check:colors, then commits and deploys (Render builds src/web/ from main).
Then check in a browser:
- S3: controls, map visuals, map keyboard focus. User decides on the known issue below.
- S4: annual-only job (a teacher), top-coded job (a physician), hourly-only job (actors).
- S5: already matched by HTML fetch 2026-12-16; visual check only.
- S6: /occupations/15-1252.00 (numbers), a 55-xxxx military job (no-estimate note), 29-1141.01 (group note).
- S7: the 3 CSV downloads match the tables; "About these numbers" shows O*NET 31.0 and May 2025.
- S8: /regions at 320px and 390px wide.
When all pass: tick S3 to S8, move the phase folder to plans/done/, set 07 to Done in plans/README.md, tick phase 09 S2+S3, start the next phase.
Known issue (S3, not fixed, user said no changes): src/web/app/regions/page.tsx clears state when no job is picked (stateKnown false), so /regions?q=nurse&metric=amedian&state=TX drops state=TX. Works once a job is picked.
Not an issue: search order is by design; /regions picker shows the first 8 results only (user chose to leave it).
Blockers: no local Node. Verify top-code cutoffs ($115/hr, $239,200/yr) in OEWS table footnotes. Pending from user: phase 05 build/lint + EXPLAIN check; AI widget check on live site (phase 09 S1, fe348cb).
Key files: src/web/components/BlsNotes.tsx, src/web/app/occupations/[code]/page.tsx, src/web/app/regions/page.tsx, src/web/app/regions/csv/route.ts, src/web/components/StateMap.tsx, src/web/components/WageRange.tsx, src/web/components/brand.tsx, src/web/lib/bls-metrics.ts, src/web/lib/bls.ts
Deploy: GitHub -> Render auto-deploys src/web/ from main; Supabase applies migrations on push; load-data.yml loads data. Live URL: https://tbg-career-explorer-1g6n.onrender.com
Map source: https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_state_20m.zip -> python3 src/scripts/build_state_map.py <zip>
