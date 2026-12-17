---
name: finalize-assessment
description: Final verification and submission readiness - run the real gates, build the traceability matrix, state limitations honestly. Never claims unverified results.
disable-model-invocation: true
argument-hint: '[notes]'
---

# Finalize the assessment

Use in the last ~15 minutes (the human supplies elapsed time). Freeze optional features first. Do not commit, push or deploy unless the human asks.

1. **Clean state**: `git status`; no stray secrets (`.env` is ignored), no debug code, no leftover `.only`/skipped tests.
2. **Run the gates for real** (PowerShell-compatible; start `pnpm db:up:test` first if needed): `pnpm check`, `pnpm test:integration`, `pnpm test:e2e:ci`, `pnpm deps:audit`; add `pnpm test:browsers`/`pnpm test:visual`/`pnpm check:full` only if time and browsers allow. Run migrations from scratch on an empty database if possible (`pnpm db:migrate`, `pnpm db:migrate:status`). If Docker deployment is claimed: `pnpm docker:config` and a `docker:up` smoke.
3. **Record outcomes** in `docs/ASSESSMENT.md` -> Final verification: exact command, result (counts, exit code), notes. Failures and unrun checks stay in the table.
4. **Traceability**: every requirement row -> source files + tests + status (`verified`, `implemented but unverified`, `partial`, `not implemented`). Fill the rubric evidence table with file paths and commands; list gaps.
5. **Documents**: README (setup, env, migrations, startup, test commands, architecture, limitations) matches the real scripts; decisions with alternatives and consequences; risk register distinguishing implemented mitigations from proposals; junior handoff if requested; assumptions list.
6. **Limitations**: browser coverage actually run (Chromium is not Edge; Firefox/Edge need their own evidence), Windows-only visual baselines, advisory status (`docs/DEPENDENCY-AUDIT.md`), anything cut for time.
7. **Submission readiness** verdict: ready / ready with caveats / not ready, with the blocking items. Confirm submission rules (what may be sent, where) with the human rather than assuming.

Report plainly: what passed, what failed, what was not run. Never describe a check as passing unless you ran it in this session.
