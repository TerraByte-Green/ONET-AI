# Security

## Trust boundaries
All URL params are untrusted. Pages and CSV routes parse them in `src/web/lib/` before querying. The browser never talks to the database: the `onet` schema is closed to Supabase's public roles.

## Auth
No login yet. `src/web/proxy.ts` sends every request through `authCheck()` in `src/web/lib/auth.ts`, which lets everything through. `AUTH_ENABLED=true` adds no protection until a real check is written there.

## Secrets
`DATABASE_URL` and `DATABASE_PASSWORD` live in the Render dashboard, GitHub Actions secrets and local `.env` files. Never log the URL: it can contain the password.
Without `DATABASE_CA_CERT`, the web app uses TLS but does not verify the database's certificate.

## Rules
- SQL values are bind params. Table names are literals or come from the allowlist in `src/web/lib/browse.ts`.
- Database code stays server-only (`import "server-only"`).
