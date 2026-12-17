# Full-stack assessment starter

Domain-independent starter: NestJS 11 + TypeORM + PostgreSQL 17 API (`apps/api`) and React 19 + Vite web app (`apps/web`) in a pnpm workspace. It contains no business entities, authentication or domain endpoints yet.

## Prerequisites

Node.js 26 (`.nvmrc`), pnpm 12.29.0 (`packageManager`; `npm i -g pnpm@12.29.0` since Node 26 has no Corepack), Docker. Playwright browsers: `pnpm e2e:install` (Chrome/Edge must be installed separately for `test:browsers`).

## Setup and startup (PowerShell, repo root)

```powershell
pnpm install --frozen-lockfile
Copy-Item .env.example .env        # local-only credentials; .env is git-ignored
pnpm db:up                         # development PostgreSQL on :5432
pnpm db:migrate                    # apply migrations (synchronize is off everywhere)
pnpm dev                           # API http://localhost:3000/api, web http://localhost:5173
```

Environment variables are documented in `.env.example` and validated at startup (the API refuses to boot with invalid configuration). Swagger is available in development at `/api/docs`.

Full stack in containers (own Compose project, only the web port `127.0.0.1:8080` is published): `pnpm docker:up`, `pnpm docker:down` — see `docs/DEPLOYMENT.md`.

## Quality gates and tests

| Command                                            | Purpose                                                               |
| -------------------------------------------------- | --------------------------------------------------------------------- |
| `pnpm check`                                       | lint, format:check, typecheck, unit/component tests, build (no DB)    |
| `pnpm db:up:test` then `pnpm test:integration`     | API integration tests against the isolated `assessment_test` database |
| `pnpm test:e2e:ci` / `test:a11y` / `test:browsers` | Playwright smoke + axe accessibility / matrix (needs `db:up:test`)    |
| `pnpm test:visual`                                 | Screenshot comparison (reviewed Windows baselines only)               |
| `pnpm check:full`                                  | everything above                                                      |
| `pnpm deps:audit`                                  | dependency audit, fails on high/critical                              |

Complete script catalogue: `docs/CI.md`. Test strategy, manual accessibility checklist and visual-baseline policy: `docs/TESTING.md`.

## Documentation

- `docs/ASSESSMENT.md`, `docs/REQUIREMENTS.md` — requirements and rubric mapping
- `docs/TESTING.md` — test commands and policy; `docs/CI.md` — scripts and GitHub Actions
- `docs/DEPENDENCY-AUDIT.md` — per-advisory review; `docs/DEPLOYMENT.md` — containers
- `apps/api/README.md`, `apps/web/README.md` — per-app details

## Architecture

Feature-based modular monolith (NestJS modules, thin controllers, DTO validation, TypeORM migrations) and a feature-folder React SPA (TanStack Query for server state, Zod-validated API client). In containers, nginx serves the SPA and proxies `/api` to the API.

## Known limitations

- Preparation state: no domain functionality, authentication or authorization.
- Visual baselines exist only for Windows (`-win32`); they are not run in CI.
- Five moderate dependency advisories remain (not reachable here); see `docs/DEPENDENCY-AUDIT.md`.
- GitHub Actions workflows are statically validated only until they have run on GitHub.
- Web bundle is one ~745 kB chunk (no route-level code splitting).
