# Full-stack assessment starter

Domain-independent starter: NestJS 11 + TypeORM + PostgreSQL 17 API (`apps/api`) and React 19 + Vite web app (`apps/web`) in a pnpm workspace. No business entities, authentication or domain endpoints exist yet (preparation mode; see `CLAUDE.md`).

## Prerequisites

| Tool     | Version                                                                                                    |
| -------- | ---------------------------------------------------------------------------------------------------------- |
| Node.js  | 26 (`.nvmrc`)                                                                                              |
| pnpm     | 12.29.0 (`packageManager`). Node 26 has no Corepack: `npm install -g pnpm@12.29.0`                         |
| Docker   | Desktop with Compose v2 (verified with Docker 29.10 / Compose 5.8)                                         |
| Browsers | `pnpm e2e:install` (Playwright Chromium/Firefox). Real Chrome and Edge are needed only for `test:browsers` |

## Setup and startup (PowerShell, repo root)

```powershell
pnpm install --frozen-lockfile
Copy-Item .env.example .env        # local-only throwaway credentials; .env is git-ignored
pnpm db:up                         # development PostgreSQL on :5432
pnpm db:migrate                    # apply migrations (none exist yet, so this is a no-op today)
pnpm dev                           # API http://localhost:3000/api and web http://localhost:5173
```

## Environment (`.env`, validated at API startup; see `.env.example`)

| Variable                          | Purpose                                                                                            |
| --------------------------------- | -------------------------------------------------------------------------------------------------- |
| `NODE_ENV`, `LOG_LEVEL`           | runtime mode and log level                                                                         |
| `API_PORT`, `WEB_PORT`            | ports (3000, 5173); the Vite proxy forwards `/api` to the API                                      |
| `POSTGRES_*`, `DATABASE_URL`      | development database container and connection                                                      |
| `TEST_DATABASE_URL`               | isolated test database on :5433; **the name must end in `_test`** or the API/tests refuse to start |
| `CORS_ORIGINS`, `SWAGGER_ENABLED` | CORS allow-list; Swagger at `/api/docs` only when `NODE_ENV=development`                           |
| `DB_POOL_MAX`, `DB_SSL`           | optional database tuning                                                                           |
| `VITE_API_URL`                    | browser API base (default relative `/api`); only `VITE_*` reaches browser code                     |

The API refuses to boot with invalid configuration.

## Migrations

`pnpm db:migrate`, `pnpm db:migrate:status`, `pnpm db:migrate:revert` target the development database; `pnpm db:migrate:test` and `db:migrate:status:test` target the test database. Create/generate through the API package: `pnpm --filter api migration:create src/database/migrations/<Name>` or `migration:generate` (see `apps/api/package.json`). `synchronize` is off everywhere.

## Docker (full stack)

```powershell
pnpm docker:config     # merged configuration
pnpm docker:up         # build, migrate (one-shot), start api + web, wait for health -> http://localhost:8080
pnpm docker:down       # stops only this Compose project
```

Needs `POSTGRES_USER`, `POSTGRES_PASSWORD` (URL-safe) and `POSTGRES_DB` from `.env`. Only `127.0.0.1:8080` is published. Details, hardening and verification: `docs/DEPLOYMENT.md`.

## Tests and quality gates

| Command                                         | Purpose                                                                     | Needs                 |
| ----------------------------------------------- | --------------------------------------------------------------------------- | --------------------- |
| `pnpm check`                                    | lint, format:check, typecheck, unit/component tests, run-guard tests, build | nothing               |
| `pnpm test` / `pnpm test:coverage`              | API Jest + web Vitest (jsdom, MSW, axe)                                     | nothing               |
| `pnpm db:up:test`, then `pnpm test:integration` | API Supertest against the isolated `assessment_test` database               | test DB (:5433)       |
| `pnpm test:e2e:ci`                              | Chromium `@smoke` + `@a11y` (axe) against its own API/DB/web build          | test DB               |
| `pnpm test:e2e` / `test:a11y`                   | all functional specs / accessibility only (Chromium)                        | test DB               |
| `pnpm test:browsers`                            | Chromium, Chrome, Edge, Firefox, mobile emulation                           | test DB, Chrome, Edge |
| `pnpm test:visual`                              | screenshots against reviewed `-win32` baselines                             | test DB, Windows      |
| `pnpm check:full`                               | `check` + integration + every Playwright project                            | all of the above      |
| `pnpm deps:audit`                               | dependency audit, fails on high/critical                                    | network               |

Script catalogue and GitHub Actions: `docs/CI.md`. Strategy, manual a11y checklist, baseline policy: `docs/TESTING.md`.

## Troubleshooting

| Symptom                                                                  | Cause / fix                                                                                                    |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `corepack` not found / wrong pnpm version                                | Node 26 ships no Corepack; install pnpm 12.29.0 with npm                                                       |
| `/api/health/ready` returns 503                                          | database not reachable: `pnpm db:up` (and check `DATABASE_URL`)                                                |
| API/tests refuse to start mentioning the test database                   | `TEST_DATABASE_URL` must be set and its database name must end in `_test`                                      |
| Integration/E2E cannot connect                                           | start the test database: `pnpm db:up:test` (port 5433)                                                         |
| E2E fails to start: port 3100 or 5180 in use                             | a stale E2E process: `netstat -ano \| findstr :3100`, then `taskkill /PID <pid> /F` for your own process only  |
| `test:browsers` fails for `chrome`/`msedge`                              | those projects need real Chrome/Edge installed; run `pnpm test:e2e` for Chromium only                          |
| `test:visual` fails on Linux/macOS                                       | baselines exist only for Windows; do not regenerate to pass (`docs/TESTING.md`)                                |
| Playwright exits with code 2: "Another Playwright run is already active" | one Playwright run per checkout; wait for it, or delete `.playwright-run.lock` if you are sure none is running |
| `docker:up` says a variable is not set                                   | `POSTGRES_USER/PASSWORD/DB` missing from `.env`                                                                |
| A web test fails with "Unmocked network request"                         | add an MSW handler; unmocked requests intentionally fail tests                                                 |

## Architecture and documents

Feature-based modular monolith: NestJS modules (thin controllers, DTO validation, TypeORM migrations) and a feature-folder React SPA (TanStack Query, Zod-validated client). In containers nginx serves the SPA and proxies `/api`.

| Document                                                                          | Content                                                         |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `docs/ARCHITECTURE.md`, `docs/adr/`                                               | boundaries, DI, data flow, alternatives, scaling; decisions     |
| `docs/REQUIREMENTS.md`, `docs/ASSESSMENT.md`                                      | specification (pending), traceability, rubric evidence, results |
| `docs/IMPLEMENTATION_PLAN.md`                                                     | assessment-mode procedure and checkpoints                       |
| `docs/DIAGNOSTICS.md`, `docs/RISK_REGISTER.md`                                    | real defects and fixes; risks with verification                 |
| `docs/DELEGATION.md`                                                              | junior task template                                            |
| `docs/TESTING.md`, `docs/CI.md`, `docs/DEPLOYMENT.md`, `docs/DEPENDENCY-AUDIT.md` | testing, CI, containers, advisories                             |
| `apps/api/README.md`, `apps/web/README.md`                                        | per-app details                                                 |

## Known limitations

- Preparation state: no business functionality, authentication or authorization, and no migrations yet.
- Visual baselines exist only for Windows and are not a CI gate; Safari/WebKit is not covered.
- Manual accessibility review (keyboard checklist in `docs/TESTING.md`) is not recorded as done; automated axe is not a WCAG conformance claim.
- Five moderate dependency advisories remain (not reachable here): `docs/DEPENDENCY-AUDIT.md`.
- GitHub Actions workflows are statically validated only until they have run on GitHub.
- Web bundle is one ~745 kB chunk (no route-level code splitting).
