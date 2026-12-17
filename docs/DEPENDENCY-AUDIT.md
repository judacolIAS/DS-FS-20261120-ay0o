# Dependency advisory review

Reviewed 2026-12-17 against the committed `pnpm-lock.yaml` with `pnpm audit --json`, `pnpm audit --prod --json`, the GitHub advisory database, the npm registry (`npm view`) and the installed sources.

**Result:** 5 advisories, all _moderate_ (GitHub: medium). 0 high, 0 critical. `pnpm deps:audit` (threshold `high`) passes and is a CI gate. `apps/web` has no advisories. Only **one** runtime chain is affected: `typeorm` → `glob@10.5.0` → `minimatch@9.0.9`; everything else is development tooling (`@nestjs/cli`, `jest`, `ts-jest`) and is not shipped in the Docker images.

Nothing is suppressed: no `ignoreGhsas`/`auditConfig`, no `overrides`, and the audit step is not disabled. The informational full `pnpm audit` step in CI keeps printing these until they are fixed.

## Why none of them is reachable in this application

TypeORM calls `glob.sync(pattern)` with a single argument (no `ignore`, no `signal`) in `DirectoryExportedClassesLoader`, and only for the two static patterns in `apps/api/src/database/database.config.ts` (`**/*.entity.{ts,js}`, `migrations/*.{ts,js}`). Our code never imports `glob` or `minimatch` and never calls `minimatch.escape()`. No HTTP input, environment value or user data reaches these functions. Runtime working directory is `/app` (no braces).

## Advisories

### 1. GHSA-c6wh-w8c3-cv3g (CVE-2026-144291) — `glob` `ignore` bypass

|                       |                                                                                                                                                                                                                |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Severity              | Moderate                                                                                                                                                                                                       |
| Vulnerable / patched  | `glob <= 14.0.5` / `>= 14.0.6`                                                                                                                                                                                 |
| Installed and path    | `10.5.0` via `api > typeorm > glob` and `api > @nestjs/typeorm > typeorm > glob` (**runtime**); `13.0.6` via `api > @nestjs/cli > glob` (dev); `13.0.7` via `api > jest > jest-cli > jest-config > glob` (dev) |
| Exploit prerequisites | Caller passes the `ignore` option **and** the search root/cwd path contains `{}`, so an absolute ignore pattern is silently not applied                                                                        |
| Applicability         | Not applicable: no `ignore` option is used by TypeORM here; static patterns; paths contain no braces. Dev chains: static Jest/Nest config                                                                      |
| Mitigation            | Implemented: none needed beyond the above. Static patterns are in version control; Docker runtime copies only compiled output                                                                                  |
| Residual risk         | Very low. Would only matter if someone later introduces `ignore` globs or a brace-containing checkout path                                                                                                     |
| Upgrade strategy      | Runtime: move to TypeORM 1.x (drops `glob`, see below). Dev: `@nestjs/cli@12` drops `glob`; the Jest chain waits for Jest (see 3 and "Upstream status")                                                        |

### 2. GHSA-3g3m-2fjr-6pw4 (CVE-2026-118773) — `glob` keeps walking after abort

|                       |                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Severity              | Moderate                                                                                                                             |
| Vulnerable / patched  | `glob >= 9.0.0 < 13.0.7` / `>= 14.0.0`                                                                                               |
| Installed and path    | `10.5.0` via `api > typeorm > glob` (**runtime**); `13.0.6` via `api > @nestjs/cli > glob` (dev)                                     |
| Exploit prerequisites | Caller supplies an `AbortSignal` to bound a traversal of an attacker-influenced tree; the aborted walk continues reading directories |
| Applicability         | Not applicable: no `signal` is passed; traversal covers our own `src`/`dist` directory                                               |
| Mitigation            | None needed; no untrusted directory is traversed                                                                                     |
| Residual risk         | Very low (resource use only, no data exposure)                                                                                       |
| Upgrade strategy      | TypeORM 1.x for runtime; `@nestjs/cli@12` for the dev chain                                                                          |

### 3. GHSA-qxr8-q827-836c (CVE-2026-137196) — `glob` brace-expansion limit in `ignore`

|                       |                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Severity              | Moderate                                                                                                                              |
| Vulnerable / patched  | `glob >= 13.0.5 <= 14.0.5` / `>= 14.0.6`                                                                                              |
| Installed and path    | `13.0.6` via `api > @nestjs/cli > glob`; `13.0.7` via `api > jest > jest-cli > jest-config > glob` (**dev only**)                     |
| Exploit prerequisites | Attacker-controlled `ignore` patterns without a `braceExpandMax` limit (pattern-driven denial of service)                             |
| Applicability         | Not applicable: dev-only, patterns come from repo config (`jest.config`, `nest-cli.json`); not in production images                   |
| Mitigation            | Dev tooling only runs on trusted checkouts; CI uses `contents: read` and no secrets                                                   |
| Residual risk         | Very low                                                                                                                              |
| Upgrade strategy      | `@nestjs/cli@12` removes this chain. The Jest chain has **no upstream fix yet** (Jest 30.5.2 is the latest and depends on `glob ^13`) |

### 4. GHSA-g3hv-75wg-m249 (CVE-2026-118764) — `minimatch` pattern amplification

|                       |                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Severity              | Moderate                                                                                                                                   |
| Vulnerable / patched  | `minimatch >= 7.0.0 < 11.0.1` / `>= 11.0.1`                                                                                                |
| Installed and path    | `9.0.9` via `api > typeorm > glob > minimatch` (**runtime**); `10.2.6` via `api > @nestjs/cli > glob > minimatch`, `ts-jest`, `jest` (dev) |
| Exploit prerequisites | Attacker-controlled glob pattern **and** `optimizationLevel >= 2` (globstar-part amplification, denial of service)                         |
| Applicability         | Not applicable: patterns are two static strings; no pattern originates from a request, file upload or env value                            |
| Mitigation            | None needed beyond static patterns                                                                                                         |
| Residual risk         | Very low                                                                                                                                   |
| Upgrade strategy      | TypeORM 1.x removes `glob`/`minimatch` from the runtime tree; `@nestjs/cli@12` pulls `minimatch@11.0.9`; Jest chain waits for upstream     |

### 5. GHSA-c859-jr93-m5j4 (CVE-2026-140006, CVSS 5.4) — `minimatch.escape()` incomplete escaping

|                       |                                                                                                                                                     |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Severity              | Moderate (`CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:L/A:N`)                                                                                           |
| Vulnerable / patched  | `minimatch >= 7.4.0 <= 11.0.7` / `>= 11.0.8`                                                                                                        |
| Installed and path    | same as 4: `9.0.9` (**runtime**, via TypeORM → glob) and `10.2.6` (dev)                                                                             |
| Exploit prerequisites | Application passes untrusted input through `minimatch.escape()` and relies on the result matching only literally (leading `!`/`#`, backslash cases) |
| Applicability         | Not applicable: neither our code nor TypeORM/glob calls `minimatch.escape()` on any input                                                           |
| Mitigation            | Code review rule: do not use glob/minimatch escaping for access control; no such use exists                                                         |
| Residual risk         | Very low                                                                                                                                            |
| Upgrade strategy      | As for 4                                                                                                                                            |

## Upgrade strategy (not performed in this phase)

Verified against the registry on 2026-12-17.

1. **TypeORM.** Dist-tags: `latest` = `1.1.4`, `legacy` = `0.3.31`, `beta` = `1.0.0-beta.3`. TypeORM 1.1.4 replaces `glob` with `tinyglobby ^0.2.17`, which removes `glob` and `minimatch` from the runtime tree. It is a **major** migration: `@nestjs/typeorm` 12.0.3 (peers `typeorm ^0.3.0 || ^1.0.0-dev`), `@nestjs/terminus` 12.x (peers `@nestjs/common ^11 || ^12`) and the installed Nest 11 packages need aligning; read TypeORM 1.0 breaking changes. Verification plan: `pnpm check:full`, migration CLI scripts (`db:migrate*`), the Docker `migrate` one-shot job, and a diff of the generated SQL for existing migrations. Do this deliberately in a separate change, not during assessment time.
2. **`@nestjs/cli` 12.0.15** has no `glob` dependency and uses `minimatch 11.0.9` (patched); this clears the build-tool chain.
3. **Jest / ts-jest** chain: Jest 30.5.2 is already the latest and `jest-runtime`/`test-exclude` still depend on `glob ^13`. No fix available upstream; re-check at each Jest release.

Rejected alternatives: forcing `glob@14` through `pnpm.overrides` (untested major bump of a library whose API TypeORM 0.3 consumes at `^10`); `ignoreGhsas` (hides the finding without reducing risk); disabling the audit step.

## Upstream status and next action

| Chain                | Fix exists?       | Next action                                                    |
| -------------------- | ----------------- | -------------------------------------------------------------- |
| TypeORM runtime      | Yes (TypeORM 1.x) | Planned major upgrade after assessment; owner: repo maintainer |
| `@nestjs/cli` (dev)  | Yes (12.0.15)     | Upgrade together with Nest toolchain                           |
| Jest / ts-jest (dev) | No                | Re-check on each Jest release                                  |

If a **high** or **critical** advisory appears, `pnpm deps:audit` fails CI; that is the trigger to act immediately instead of waiting for these planned upgrades.
