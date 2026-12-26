# Index
src/web/: Next.js app, deployed to Render
src/web/proxy.ts: request hook for every page and API route (entry)
src/web/app/: pages, plus csv/route.ts exports beside the page they export (entry)
src/web/app/tokens.css: brand colors, the only file with hex values
src/web/components/: shared UI; brand.tsx has headings, dividers and score pins
src/web/lib/db.ts: Postgres pool and query()
src/web/lib/onet.ts: O*NET queries (occupations, ratings, keyword search)
src/web/lib/bls.ts, bls-metrics.ts: BLS wage and employment queries; formatting, ranking, top codes
src/web/lib/search.ts, search-filters.ts: /search query; URL filter parsing and chips
src/web/lib/browse.ts, summaries.ts: /explore table browser (allowlist); summary presets
src/web/lib/csv.ts, url.ts, zones.ts, soc.ts, site.ts: CSV output, URL params, job zone text, SOC groups, nav
src/web/lib/auth.ts: auth check, a no-op until login exists
src/web/lib/us-state-shapes.ts: generated map shapes, do not edit
src/web/DESIGN.md: design system
src/scripts/build_csv.py, build_bls_csv.py: xlsx to CSV
src/scripts/build_state_map.py: Census shapes to us-state-shapes.ts
src/scripts/load.py: CSV to Postgres, full reload (entry)
src/supabase/migrations/: schema and v_* views
src/onet-data/: source xlsx, read-only
src/data/: generated CSVs and manifest.json
.github/workflows/load-data.yml: checks CSVs and loads data on push to main (entry)
render.yaml: Render service for src/web
