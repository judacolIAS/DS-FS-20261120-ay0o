# Container deployment (full stack)

Single-host Docker Compose deployment: PostgreSQL, a one-shot migration job, the NestJS API and an Nginx container serving the Vite build.
Local development (`compose.yaml`, `pnpm dev`, `pnpm dev:web`) and the test database workflow are unchanged.

## Commands (PowerShell or Bash, repo root)

```powershell
# Needs POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB (root .env or --env-file). Password must be URL-safe.
pnpm docker:full:config     # print the merged configuration
pnpm docker:full:up         # build, start, wait until healthy   (http://localhost:8080)
pnpm docker:full:ps
pnpm docker:full:logs
pnpm docker:full:down       # stops/removes only this project; add -v to also delete its database volume
```

Equivalent raw command: `docker compose -f compose.yaml -f compose.full.yaml up -d --build --wait`.
Change the public port with `FULL_WEB_PORT` (default 8080, bound to 127.0.0.1). API log level: `API_LOG_LEVEL` (default `info`).

## Topology

```
host:8080 (loopback)  ->  web (nginx-unprivileged :8080)  --/api/*-->  api (:3000, internal only)  -->  db (:5432, internal only)
                                                                         ^ migrate (one-shot, runs before api)
```

- Startup order is enforced by health: `db` healthy -> `migrate` completed successfully (`node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js`, compiled JS, no ts-node) -> `api` healthy (`/api/health/ready`, includes a DB ping) -> `web` healthy (`/healthz`).
- Migrations are never run by the API process. A failing migration keeps `api` and `web` from starting.
- `/api/...` is forwarded unchanged (the API owns the `/api` prefix). Nginx resolves `api` through Docker DNS per request, so it survives an API restart without being restarted itself.
- Unknown non-API paths fall back to `index.html` (React Router renders the 404 page). Hashed `/assets/*` are cached immutably; HTML is `no-cache`.

## Isolation from development

- The overlay sets its own project name (`fullstack-assessment-full`), so containers, network and the `postgres_data` volume are separate from the dev stack. Dev containers on 5432/5433 are not touched.
- Compose **merges** `ports` lists across files, so `compose.full.yaml` clears the inherited mappings with `!reset []` for `db` and `db-test`. Only `web` publishes a port. Verify with `docker compose -f compose.yaml -f compose.full.yaml config`.
- Dev-only variables in `.env` (`NODE_ENV`, `LOG_LEVEL`, `DATABASE_URL`, `SWAGGER_ENABLED`) are not forwarded; the API gets an explicit environment (`NODE_ENV=production`, `DATABASE_URL` pointing at `db:5432`).

## Hardening applied

- Images: Node 26 Alpine, pnpm 12.29.0 pinned (Node 26 has no Corepack), `pnpm install --frozen-lockfile`, multi-stage, runtime contains no pnpm, sources or devDependencies. API runs as `node` (uid 1000), web as `nginx` (uid 101).
- Containers: read-only root filesystem with `/tmp` tmpfs, all capabilities dropped, `no-new-privileges`, `init: true`.
- `.dockerignore` excludes `.env*`, `.git`, `node_modules`, build output, tests and docs; no secret file is in any image.
- Swagger is not exposed (it is development-only in the API and `NODE_ENV=production`).
- Web headers (Nginx): CSP (`script-src 'self'`, no `unsafe-eval`), `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy`. `/api` responses carry the API's own Helmet headers.
  `style-src` allows `'unsafe-inline'` because Radix/Sonner set inline styles at runtime.
- Zod's JIT is disabled (`src/shared/zod-setup.ts`): it probes `new Function`, which a strict CSP reports as a violation.
- Graceful shutdown: `docker stop` sends SIGTERM; Nest shutdown hooks close the HTTP server and the database pool, then re-raise the signal, so the container exits with code **143**. This is Nest's normal behaviour, not a crash. Grace periods: API 30 s, web 15 s.

## Verified (2026-12-17, Windows 11 + Docker 29.10 / Compose 5.8)

See the hand-off report for command output. Summary: merged config shows no published ports except `web`; build OK; `up --wait` healthy; migration job exit 0; `/`, SPA routes, `/api/health/live`, `/api/health/ready` (DB up) OK through Nginx; `/api/docs` 404; no CSP/console errors in Chromium, Chrome, Edge and Firefox; API stop took 2.6 s (exit 143, no abrupt DB disconnects logged) and Nginx recovered when the API returned.

## Limitations and residual risks

- No TLS or HSTS: terminate TLS in front of the `web` container (reverse proxy / load balancer), then add HSTS there. `X-Forwarded-Proto` is forwarded but the API does not configure `trust proxy`.
- Credentials are plain Compose environment values (visible via `docker inspect` on the host). Use Docker/Swarm/Kubernetes secrets or a secret manager for real deployments.
- No image vulnerability scan, SBOM or digest pinning (`node:26-alpine` and `nginx-unprivileged:stable-alpine` are floating tags), no resource limits, no database backups, single host only.
- The database password is embedded in a URL: it must be URL-safe or percent-encoded.
- The Nginx CSP check was done with Playwright on the running stack, not yet automated in the test suite.
- Migrations: none exist yet, so the job only creates the `migrations` table. The glob picks up compiled `dist/database/migrations/*.js` once added.
- Linux hosts: not run here. Containers are Linux either way, but host-side behaviour (volume permissions, port binding) was only observed on Docker Desktop for Windows.
