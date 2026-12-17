# Assessment evidence log

Mode: **preparation** (assessment not started). Nothing below claims business functionality, scores or grades. Weights are the nine IAS competency weights as recorded in `CLAUDE.md`; they were not re-checked against the original rubric PDF (page 16) in this session, so confirm them against that page before submission.

## Business requirements

Awaiting specification (`docs/REQUIREMENTS.md`).

| ID  | Requirement / acceptance criterion | Implementation | Verification | Status |
| --- | ---------------------------------- | -------------- | ------------ | ------ |

## Foundation capabilities (domain-independent, from `CLAUDE.md`, not business requirements)

| Capability                                         | Implementation                                                    | Verification                                                                                                      | Status                                         |
| -------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Validated env config, safe test DB                 | `apps/api/src/config/*`, `test/support/database.ts`               | `env.validation.spec.ts`, `env-file.spec.ts`, `database-isolation.integration-spec.ts`                            | verified                                       |
| DTO whitelist, RFC 9457 errors, safe body parsing  | `common/http/*`, `app.setup.ts`                                   | `app.integration-spec.ts` (validation, malformed JSON, 413 json/urlencoded, hidden 500 details, 404 problem)      | verified                                       |
| Request correlation, JSON logging                  | `request-context.middleware.ts`, `json-logger.ts`                 | `request-context.middleware.spec.ts`, `json-logger.spec.ts`, integration "request correlation"                    | verified                                       |
| Security headers, CORS allow-list, no prod Swagger | `app.setup.ts`                                                    | integration "security" tests                                                                                      | verified                                       |
| Bounded pagination                                 | `common/pagination/pagination.dto.ts`                             | `pagination.dto.spec.ts`, integration "pagination DTO"                                                            | verified                                       |
| Migrations, `synchronize:false`, graceful shutdown | `database/*`, `main.ts`                                           | `database.config.spec.ts`, integration "shutdown"; no migration exists yet (nothing to run)                       | verified (infrastructure only)                 |
| Liveness / readiness                               | `health/*`                                                        | integration "health" (incl. 503 when DB down)                                                                     | verified                                       |
| Typed API client, retries, abort/timeouts          | `apps/web/src/shared/api/*`                                       | `client.test.ts`, `retry.test.ts`                                                                                 | verified                                       |
| Loading/empty/error/success states, forms          | `shared/components/*`, `shared/forms/*`, `features/system-status` | `query-state.test.tsx`, `forms.test.tsx`, `system-status-page.test.tsx`, `tests/e2e/system-status-states.spec.ts` | verified                                       |
| Accessibility checks                               | axe in Vitest (`src/test/axe.ts`) and Playwright; keyboard specs  | `tests/e2e/accessibility.spec.ts` (`@a11y`), `keyboard.spec.ts`; manual checklist in `docs/TESTING.md`            | automated verified; manual review **not done** |
| Visual regression                                  | `tests/e2e/visual.spec.ts`, `-win32` baselines                    | `pnpm test:visual` (Windows only)                                                                                 | verified on Windows only                       |
| Container deployment                               | `apps/*/Dockerfile`, `compose.full.yaml`, `apps/web/nginx.conf`   | `docs/DEPLOYMENT.md` "Verified" section                                                                           | verified locally                               |
| CI                                                 | `.github/workflows/*.yml`                                         | actionlint (static) only                                                                                          | **implemented, not yet run on GitHub**         |

## Rubric evidence

Weights per `CLAUDE.md`. "Evidence" lists only what exists today; the business work that earns these competencies has not started. No scores are recorded.

| Competency                                 | Weight | Evidence (files, commands, results)                                                                                   | Gaps                                                                                        |
| ------------------------------------------ | -----: | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Diseño de software                         |    18% | `docs/ARCHITECTURE.md`, `docs/adr/0001-0002`; module/DI structure in `apps/api/src`                                   | No feature module yet; complexity analysis pending requirements                             |
| Diagnóstico y resolución de problemas      |    18% | `docs/DIAGNOSTICS.md` (real foundation-phase defects, each with regression)                                           | No assessment-phase diagnoses yet                                                           |
| Pruebas y calidad                          |    15% | `docs/TESTING.md`, `docs/adr/0003`; 47 API unit, 31 integration, 59 web, 7 tooling, 9 CI e2e (see Final verification) | No business-rule or race tests (no domain); manual a11y/Edge/Firefox evidence is local only |
| Construcción y mantenibilidad              |    10% | strict TS, ESLint, Prettier gates in `pnpm check`; feature-folder layout                                              | —                                                                                           |
| Seguridad de software                      |    10% | Helmet/CORS/validation/problem-details tests; `docs/DEPENDENCY-AUDIT.md`; container hardening in `docs/DEPLOYMENT.md` | No authN/authZ (none required yet); 5 moderate advisories remain, not reachable             |
| Integración y datos                        |     8% | migrations infrastructure, isolated test DBs, readiness check, Swagger in dev                                         | No schema, constraints or concurrency tests until entities exist                            |
| Gestión de cambios y documentación técnica |     8% | `README.md`, `docs/*`, ADRs, one commit per phase in `git log`                                                        | Traceability rows for business requirements pending                                         |
| Riesgo técnico                             |     7% | `docs/RISK_REGISTER.md`                                                                                               | Business risks pending                                                                      |
| Coordinación técnica y desarrollo de otros |     6% | `docs/DELEGATION.md` (template; no actual mentoring happened)                                                         | Real handoff pending a feature                                                              |

## Decisions

Index: `docs/adr/0001-modular-monolith.md`, `0002-persistence.md`, `0003-testing-strategy.md`. Add new ADRs per significant decision (context, alternatives, rationale, consequences).

## Diagnosis log

See `docs/DIAGNOSTICS.md`.

## Risks

See `docs/RISK_REGISTER.md`.

## Junior handoff

Template and rules: `docs/DELEGATION.md`.

## Final verification

Preparation-state runs on Windows 11 (PowerShell/Git Bash), 2026-12-17. Re-run everything in `finalize-assessment` before submission.

| Command / manual check                                                     | Result                                                                                                                                | Notes                                                                                                              |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `pnpm check`                                                               | exit 0 (lint, format:check, typecheck, 44 API + 59 web tests, build)                                                                  | re-run after the documentation edits of this change: exit 0                                                        |
| `pnpm test:integration`                                                    | 30 passed                                                                                                                             | needs `pnpm db:up:test`                                                                                            |
| `pnpm test:e2e:ci`                                                         | 9 passed (4 smoke, 5 axe)                                                                                                             | Chromium                                                                                                           |
| `pnpm check:full` (3 consecutive runs, 2026-12-17, after the D-08 changes) | each: exit 0; 47 API unit, 59 web, 7 tooling, 31 integration, Playwright 96 passed, 3 skipped (about 1.5 min for the Playwright part) | the 3 skipped are the mobile-project keyboard specs, skipped by design (`keyboard.spec.ts`: `test.skip(isMobile)`) |
| Concurrent second `run-playwright.mjs` while a first run is active         | second exit 2, started nothing; first run 76/76 passed; lock removed afterwards                                                       | D-08a; automated by `pnpm test:tooling`                                                                            |
| `pnpm test:browsers`                                                       | 92 passed, 3 skipped                                                                                                                  | Chrome, Edge, Firefox, mobile installed locally                                                                    |
| `pnpm test:visual`                                                         | 4 passed                                                                                                                              | Windows baselines                                                                                                  |
| `jest -t "malformed JSON                                                   | urlencoded"`(integration) +`vitest run src/features/system-status`                                                                    | 2 passed + 13 passed                                                                                               | D-01, D-02, D-04 regressions |
| `pnpm deps:audit`                                                          | exit 0; `pnpm audit`: 5 moderate, 0 high/critical                                                                                     | `docs/DEPENDENCY-AUDIT.md`                                                                                         |
| `docker compose ... config` / `build` (as in `docker.yml`)                 | exit 0                                                                                                                                | full `docker:up` smoke documented in `docs/DEPLOYMENT.md`                                                          |
| GitHub Actions workflows                                                   | actionlint: no findings. **Not executed on GitHub.**                                                                                  |                                                                                                                    |

## Known limitations and future work

Implemented: everything listed under "Foundation capabilities". Proposals (not implemented): TypeORM 1.x migration, Linux visual baselines, authentication, any business feature, scaling items in `docs/ARCHITECTURE.md`. See also `README.md` limitations.
