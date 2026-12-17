# Root scripts and CI

Everything below runs from the repo root and avoids shell-specific syntax: environment variables go through `cross-env`, chaining uses `&&`, parallelism uses `pnpm --parallel`. Verified on Windows (PowerShell/Git Bash); the same scripts run on Linux in CI.

## Script catalogue

| Group      | Scripts                                                                                                                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Develop    | `dev` (API + web in parallel), `dev:api`, `dev:web`                                                                                                                                                       |
| Static     | `build`, `lint`, `typecheck` (api, web and the Playwright project), `format` (write), `format:check`, `deps:audit`                                                                                        |
| Tests      | `test`, `test:coverage`, `test:integration`, `test:e2e`, `test:e2e:smoke`, `test:e2e:ci`, `test:browsers`, `test:a11y`, `test:visual`, `test:visual:update`, `e2e:install` — details in `docs/TESTING.md` |
| Database   | `db:up`, `db:up:test` (alias `db:test:up`), `db:migrate`, `db:migrate:status`, `db:migrate:revert`, `db:migrate:test`, `db:migrate:status:test`                                                           |
| Containers | `docker:build`, `docker:up`, `docker:down`, `docker:config`, `docker:ps`, `docker:logs` — full stack in its own Compose project, see `docs/DEPLOYMENT.md`                                                 |
| Gates      | `check` (fast), `check:full`                                                                                                                                                                              |

- `db:migrate*` without `:test` target the **development** database from `.env`; the `:test` variants force `NODE_ENV=test` and therefore `TEST_DATABASE_URL` only (name must end in `_test`).
- `format` rewrites files; `.prettierignore` deliberately skips generated shadcn files, the shadcn token sheet (`index.css`, `lib/utils.ts`) and the hand-authored dev `compose.yaml`.
- `check` = `lint` + `format:check` + `typecheck` + `test` + `test:tooling` + `build`. It needs no database, Docker or browsers.
- `check:full` = `check` + `test:integration` + `playwright test` (all projects: Chromium, Chrome, Edge, Firefox, mobile, visual). It needs the test database, installed Chrome/Edge, and, for visual specs, baselines for the current OS (only `-win32` exist today).

## GitHub Actions (`.github/workflows/`)

All workflows: permissions `contents: read`, no secrets, no registry login, no deploy steps, actions pinned to commit SHAs.

### `ci.yml` — pull requests, push to `main`, manual (fast path)

| Job           | Gates                                                                                                                                                                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quality`     | frozen install, `deps:audit` (fails on high/critical), full `pnpm audit` (informational), lint, format:check, typecheck, `test:coverage` (includes jsdom axe checks), `test:tooling` (Playwright run-guard tests), build; uploads coverage                                                        |
| `integration` | ephemeral `postgres:17` service as `assessment_test`; `db:migrate:test`, `db:migrate:status:test`, `test:integration`                                                                                                                                                                             |
| `e2e-smoke`   | same service container; Chromium only; `test:e2e:ci` = `@smoke` + `@a11y` (axe, WCAG 2.x A/AA tags) against its own API (`NODE_ENV=test`) and dedicated `assessment_e2e_test` database; uploads `playwright-report` and `test-results` (traces, screenshots and the API log `api.log`) on failure |

### `docker.yml` — image build validation (path-filtered on PRs, push to `main`, manual)

`docker compose -f compose.yaml -f compose.full.yaml config --quiet` and `docker compose … build` (api image used by `migrate` + `api`, web image). Images are neither pushed nor run. Triggered on PRs only when Dockerfiles, nginx config, Compose files, `.dockerignore`, manifests or the lockfile change. If this check is ever made a required status, a path-filtered workflow stays "pending" on unrelated PRs; keep it optional or add an always-run wrapper.

### `extended.yml` — extended browser matrix (manual only)

`workflow_dispatch` only. Matrix `chromium`, `chrome`, `msedge`, `firefox`, `mobile` (fail-fast off, one PostgreSQL service per job), functional specs only. Run it before releases or when touching cross-browser behaviour.

### Playwright run guard

Locally, all Playwright scripts run through `scripts/run-playwright.mjs` (one run per checkout, see `docs/TESTING.md`). CI runners are isolated machines, so `extended.yml` calls Playwright directly.

### Visual baselines

Only reviewed `-win32` baselines exist. No workflow runs `test:visual`, none regenerates or uploads baselines, and screenshot failures are never suppressed. To add Linux coverage deliberately: run `pnpm test:visual:update` on a Linux machine (or a one-off dispatch), review every PNG, commit the `-linux` files in a normal reviewed change, and only then add a visual step.

### Supply chain

Node from `.nvmrc` (26); pnpm from `packageManager` (12.29.0); `pnpm install --frozen-lockfile`; build-script protection (`allowBuilds` in `pnpm-workspace.yaml`) untouched; no `--ignore-scripts=false` or audit bypass flags.

Not in CI: visual specs, real Chrome/Edge/Firefox/mobile on pull requests (available through `extended.yml`), container start-up (`pnpm docker:up` smoke is local only).

## Dependency audit

Per-advisory review (severity, IDs, paths, prerequisites, applicability, mitigation, residual risk, upgrade strategy): **`docs/DEPENDENCY-AUDIT.md`**. Summary (2026-12-17): 5 moderate advisories (`glob`, `minimatch`), 0 high/critical; the only runtime chain is `typeorm@0.3.31` → `glob@10` → `minimatch@9` and is unreachable from our static patterns. TypeORM 1.x (`latest`; 0.3.31 is the `legacy` tag) removes it but is a major migration, deferred. Nothing is suppressed or overridden.

## Verification status

- **Locally verified (Windows):** all root scripts listed above (see hand-off for the run), including `test:e2e:ci` (9 passed), `docker:config`, `docker:build` and the Compose `config`/`build` commands used in `docker.yml`.
- **Statically validated only:** all three workflow files with actionlint (`rhysd/actionlint` via Docker); SHA pins were resolved with `git ls-remote`.
- **Requires execution on GitHub:** service-container networking, `pnpm/action-setup` with pnpm 12 on Node 26, cache, artifact upload, `playwright install --with-deps` on Ubuntu (including Chrome/Edge/Firefox in `extended.yml`), Linux rendering in axe checks, Docker build on the runner, path-filter behaviour.
