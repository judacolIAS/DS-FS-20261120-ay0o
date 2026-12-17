# Architecture

Scope: the domain-independent foundation that exists today. No business module exists yet; sections marked _(planned)_ describe the convention a first feature must follow, not implemented code.

## Shape

pnpm workspace, two deployables, one database.

```
browser -> web (React SPA, nginx in containers / Vite in dev) --/api--> api (NestJS) --> PostgreSQL 17
```

Decisions: `docs/adr/0001-modular-monolith.md`, `0002-persistence.md`, `0003-testing-strategy.md`.

## API (`apps/api/src`)

| Area                      | Responsibility                                                                                                                                                             | Files                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Bootstrap                 | One `configureApp()` shared by `main.ts` and integration tests: `/api` prefix, Helmet, CORS allow-list, body parsers, global pipe/filter, shutdown hooks, dev-only Swagger | `app.setup.ts`, `main.ts`                            |
| Config                    | Root `.env` resolution and Joi validation; refuses to start on invalid env; test DB URL must end in `_test`                                                                | `config/*`                                           |
| Database                  | `DatabaseModule` (TypeORM `forRootAsync`) and `data-source.ts` (migration CLI) both use `buildDataSourceOptions`; `synchronize`/`dropSchema`/`migrationsRun` fixed off     | `database/*`                                         |
| Cross-cutting (`common/`) | RFC 9457 problem-details filter, request-id middleware, JSON logger, safe body parsers, validation options, bounded pagination DTO                                         | `common/http`, `common/logging`, `common/pagination` |
| Health                    | `GET /api/health/live` (process only), `GET /api/health/ready` (database ping, 503 otherwise)                                                                              | `health/*`                                           |

**Module boundaries.** `AppModule` imports `ConfigModule` (global), `DatabaseModule`, `HealthModule`. A feature _(planned)_ is a folder `src/<feature>` with its own module exporting only what others need; features do not import each other's repositories, only exported services.

**Dependency injection.** Constructor injection throughout (`ConfigService<Env, true>`, Terminus indicators). Services depend on TypeORM repositories (`@InjectRepository`) _(planned)_; ports/adapters are introduced only where there is real variability (YAGNI). Controllers stay thin: DTO in, service call, DTO out; business rules live in services/domain functions that are unit-testable without HTTP.

**Data flow of a request.** Request-id middleware -> body parser (size-limited, safe errors) -> Helmet/CORS -> global `ValidationPipe` (whitelist, forbid unknown) -> controller -> service -> repository -> PostgreSQL. Any exception goes through the problem-details filter (`application/problem+json`, request id echoed, internals hidden for 5xx).

## Web (`apps/web/src`)

`app/` (providers, router, layout, error boundaries) · `features/<name>/` (page, queries, schemas, tests) · `shared/api` (typed fetch client with timeout, abort and Zod validation; read-only retry policy) · `shared/components` (loading/empty/error/`QueryState`) · `shared/forms` (React Hook Form + Zod, API field-error mapping) · `components/ui` (generated shadcn/Radix, not hand-edited).

State: server state in TanStack Query with per-feature key factories and explicit invalidation after mutations; UI state local. The `/api` base is relative, so the same bundle works behind Vite's proxy and nginx.

## Alternatives considered (summary)

| Choice                                    | Rejected alternative               | Why                                                                                                                    |
| ----------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Modular monolith                          | Microservices                      | One team, 120 min, one database; boundaries stay explicit via modules without network cost                             |
| TypeORM repositories + migrations         | Raw SQL / query builder everywhere | Mandated stack; repositories keep services simple, raw SQL stays available for hot queries                             |
| Own `express.json()` parser               | Nest default parser                | Default parser errors echo request fragments and urlencoded overflow surfaced as 500 (see `DIAGNOSTICS.md` D-01, D-02) |
| Nginx reverse proxy for `/api` in Compose | CORS between two public origins    | Single origin: no CORS surface, no cookie/credential complications, only one published port                            |

## Scaling path (proposal, not implemented)

- API is stateless: run N replicas behind the proxy; pool size is `DB_POOL_MAX` per replica, so total connections = replicas x pool (watch PostgreSQL `max_connections`; add PgBouncer if needed).
- Pagination is bounded by the shared DTO; list endpoints must add indexes matching their filter/sort and use deterministic ordering (keyset pagination if offsets get deep).
- Heavy or slow work should move to a queue only if a requirement demands it; none exists.
- Read replicas, caching and API versioning are not justified by any current requirement and are not built.

## Complexity notes

Foundation code is O(1) per request (validation, one `SELECT 1` for readiness). Complexity analysis of business operations belongs in the feature's decision record once requirements exist.
