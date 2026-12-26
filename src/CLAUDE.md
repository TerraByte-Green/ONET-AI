# src

<!-- Loads only when Claude reads a file in src/. -->

- Match the surrounding code. No new folder, dependency or abstraction unless the current task needs it.
- Keep files under ~300 lines; split by responsibility so reads and edits stay small.
- TESTS=on: tests for new logic sit next to the code. Off: write and run none.
- CODE_COMMENTS=off: none, except tool directives (lint/type pragmas, license headers). On: only a non-obvious why.
- web/: read `web/AGENTS.md` before writing Next.js code.
- Database access only through `query()` in `web/lib/db.ts`: values are bind params, table names are literals or allowlisted.
- Hex colors only in `web/app/tokens.css`.
- Pages keep their state in URL params and work without JS (GET forms).
- Schema changes are new files in `supabase/migrations/`, applied by the Supabase integration, never by hand.

## Commands
From `src/web/`:
- Install: npm install --no-bin-links
- Dev: npm run dev
- Build: npm run build
- Lint: npm run lint
- Color check: npm run check:colors

From `src/`:
- Rebuild O*NET CSVs: python scripts/build_csv.py
- Rebuild BLS CSVs: python scripts/build_bls_csv.py --source <xlsx in ../ref/>
- Load the database: python scripts/load.py
