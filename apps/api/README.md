# API (NestJS) — backend foundation

Domain-independent infrastructure only: no business entities, auth or endpoints beyond health.

## Commands (PowerShell, from the repo root)

```powershell
pnpm install
Copy-Item .env.example .env          # once; .env is git-ignored
pnpm db:up                           # dev PostgreSQL (docker compose)
pnpm db:up:test                      # isolated test PostgreSQL on :5433 (tmpfs, discarded on stop)
pnpm db:migrate                      # apply migrations (never run automatically)
pnpm dev                             # watch mode; API on http://localhost:3000/api

pnpm lint; pnpm typecheck; pnpm build
pnpm test                            # unit tests, no database needed
pnpm test:integration                # HTTP + real test database (requires db:up:test)
```

Migration scripts (run from `apps/api`, or `pnpm --filter api <script>`):

| Script                                              | Purpose                                                    |
| --------------------------------------------------- | ---------------------------------------------------------- |
| `migration:generate src/database/migrations/<Name>` | diff entities vs. database, write a migration              |
| `migration:create src/database/migrations/<Name>`   | empty migration                                            |
| `migration:run` / `migration:show`                  | apply pending / list status (`[X]` applied, `[ ]` pending) |
| `migration:revert`                                  | undo the last applied migration                            |

Set `NODE_ENV=test` (`$env:NODE_ENV = 'test'`) to point the CLI at the test database.
`pnpm test:integration` applies pending migrations to the test database automatically (Jest global setup).

Endpoints: `GET /api/health/live` (no dependencies), `GET /api/health/ready` (database ping, 503 when down),
`/api/docs` (Swagger, only when `NODE_ENV=development` and `SWAGGER_ENABLED=true`).

## Layout

```
src/
  app.module.ts        root module (config, database, features)
  app.setup.ts         configureApp(): every HTTP concern, shared by main.ts and tests
  main.ts              runtime entry point
  config/              Joi env schema, root .env resolution, loadEnv() for non-Nest code
  database/            shared TypeORM options, CLI data source, migrations/
  common/              cross-cutting only: http (filter, request id, validation), logging, pagination
  health/              first feature module (liveness/readiness)
test/
  integration/         supertest against the real app + test DB
  support/             Jest env + global setup
```

New features go in `src/<feature>/` (module, controller, service, DTOs, `*.entity.ts`). Entities and migrations
are discovered by glob (`**/*.entity.{ts,js}`, `database/migrations/*`), so no registry needs editing.

## Decisions

| Decision                                                                                                                                            | Why / consequence                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `configureApp()` shared by runtime and tests                                                                                                        | Tests exercise the exact pipeline (prefix, pipes, filter, helmet, CORS).                                                                                                                                                                    |
| Env validated by Joi at startup; typed `Env`; `.env` found by walking up to `pnpm-workspace.yaml`                                                   | Independent of cwd and OS path style; process variables override the file; fails fast with all problems listed and no secret values.                                                                                                        |
| `NODE_ENV=test` uses `TEST_DATABASE_URL` only, and its DB name must end in `_test` and differ from `DATABASE_URL`                                   | A misconfigured test run cannot touch dev data. Enforced in `validateEnv`, covered by unit tests.                                                                                                                                           |
| One `buildDataSourceOptions()` for runtime and CLI; `synchronize`, `dropSchema`, `migrationsRun` hard-coded `false`                                 | Schema changes only via reviewed migrations run explicitly.                                                                                                                                                                                 |
| Own JSON logger (~60 lines) instead of pino/winston                                                                                                 | No new dependency; one JSON line per event; request log omits query string, headers and bodies. Swap for pino if log shipping/redaction needs grow.                                                                                         |
| Own `express.json()` registration + error mapper                                                                                                    | Nest's default converts parser errors to `BadRequestException(err.message)`, and Node's JSON messages can echo body fragments. Registering the parser first makes Nest skip its own; errors get fixed messages (400/413). Body limit 100kb. |
| RFC 9457-style errors (`application/problem+json`: `type`, `title`, `status`, `detail`, `instance`, plus `requestId` and `errors[]` for validation) | Stable contract; 5xx always return a generic `detail`, real cause only in logs. `type` is `about:blank` (no problem-type URIs defined yet).                                                                                                 |
| Offset pagination, `limit` ≤ 100, `page` ≤ 10 000                                                                                                   | Bounded cost per request; deep offset scans are O(offset). Switch to keyset pagination if a table needs deep paging.                                                                                                                        |
| Swagger only in `development`; CSP is relaxed only then                                                                                             | Swagger UI needs inline scripts. Production/test keep Helmet defaults.                                                                                                                                                                      |
| `@nestjs/throttler` is installed but **not** wired                                                                                                  | No requirement yet; adding it is a one-module change when needed.                                                                                                                                                                           |

## Verified behaviour and limits

- Graceful shutdown: `enableShutdownHooks()` is enabled and closing the app releases the DB pool (integration-tested).
  OS signal delivery (SIGTERM/SIGINT) was **not** verified on Windows, where Node cannot catch forced termination; verify in Docker/Linux.
- Request ids are accepted from clients only if they match `[A-Za-z0-9._-]{1,128}`; otherwise a UUID is generated.
- `trust proxy` is not configured; set it when deploying behind a reverse proxy.
- No authentication/authorization; CORS allows no origin unless `CORS_ORIGINS` lists exact origins.
- No migrations exist yet (no entities), so `migration:generate` reports "No changes".
