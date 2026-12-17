---
name: implement-feature
description: Implement one vertical slice end to end (migration, API, UI, tests) with verification evidence. Assessment mode only.
disable-model-invocation: true
argument-hint: '<slice or requirement IDs>'
---

# Implement a feature slice

Precondition: **assessment mode** and an analyzed requirement (`docs/ASSESSMENT.md`; run `analyze-requirements` first if missing). In preparation mode refuse: only domain-independent infrastructure may be built.

Slice: `$ARGUMENTS`. Implement the smallest complete slice, then stop and report; expand by priority only when asked or when the plan says so.

## Steps

1. Inspect existing conventions first (`apps/api/src/<feature>` modules, `apps/web/src/features`, `test/support`). Reuse them; no new dependency without a stated need.
2. **Database**: TypeORM migration (never `synchronize`), explicit FKs, unique/check constraints and indexes for the real queries. Apply with `pnpm db:migrate`; verify `pnpm db:migrate:status` and that revert works if reasonable.
3. **API**: module with thin controller, DTOs (whitelist, reject unknown properties), service holding business rules, repository access via TypeORM. Parameterized queries, allowlisted sort fields, bounded pagination with deterministic order, transactions for atomic operations, concurrency protection chosen from the invariant (conditional update, lock, unique constraint, version). Swagger decorators.
4. **Web**: feature folder, typed API client with Zod, TanStack Query with stable key factory and explicit invalidation, loading/empty/error/success via `QueryState`, labelled forms with accessible errors, keyboard operation.
5. **Tests** (write alongside, not afterwards): unit for domain rules; API integration against the isolated test DB (happy path, validation, not found, conflict, boundaries, a real race if an invariant depends on one); RTL for user-visible behaviour; a Playwright flow for the critical path with `@smoke`/`@a11y` tags where relevant. Never weaken or skip tests to get green.
6. **Evidence**: run focused tests while working, then `pnpm check` and `pnpm test:integration` (needs `pnpm db:up:test`), plus the relevant e2e command. Record exact commands and outcomes in `docs/ASSESSMENT.md` (requirement table + Final verification). Mark each requirement verified / implemented but unverified / partial / not implemented.
7. Update docs: decisions (context, alternatives, consequences), risks, API/limitations. Do not document unimplemented capabilities.

Do not commit or push unless the human asks. Report what was run, what failed and what was not run.
