---
name: review-solution
description: Read-only review of the current change or repository against the IAS rubric (correctness, architecture, security, concurrency, performance, tests, accessibility, risk). Reports findings with severity and evidence; never edits.
argument-hint: '[path, branch or focus area]'
allowed-tools: Read Grep Glob Bash(git status:*) Bash(git diff:*) Bash(git log:*) Bash(pnpm lint) Bash(pnpm typecheck) Bash(pnpm test) Bash(pnpm format:check)
---

# Review a solution

Scope: `$ARGUMENTS`, else the uncommitted diff plus files it touches. **Do not edit, create or delete files, and do not commit.** Propose fixes only; wait for approval before any change.

Review each dimension against the code, not assumptions:

- **Correctness**: requirements/acceptance criteria vs behaviour, invariants, boundaries, error paths, async failure handling.
- **Architecture**: feature boundaries, thin controllers, business rules outside HTTP, DTO vs persistence shapes, unjustified abstractions, dead code.
- **Security**: input validation and whitelisting, SQL parameterization, sort allowlists, unsafe HTML, CORS/headers, secrets in code/logs/responses, authN/authZ only where the spec requires it, dependency advisories.
- **Concurrency and data**: transactions, races (check-then-act), unique/check constraints, migrations, indexes vs queries, N+1, unbounded queries, pagination determinism.
- **Performance**: complexity of hot paths, memory, query cost at realistic sizes.
- **Tests**: behaviour coverage (happy, boundary, invalid, not found, conflict, race), real-DB integration, weakened/skipped/flaky tests, meaningful assertions.
- **Accessibility and UI**: semantic HTML, labels, keyboard/focus, contrast, error messages, loading/empty/error states, responsive layout. Automated axe is not conformance.
- **Risk and docs**: register entries, assumptions, limitations stated honestly, traceability.

Evidence may include running read-only checks (`pnpm lint`, `pnpm typecheck`, `pnpm test`); state which you ran and which you did not.

## Output

Findings ordered by severity (`critical`, `high`, `medium`, `low`, `nit`), each with: location (`file:line`), what is wrong, concrete failure scenario, evidence (code excerpt, command output), suggested fix. Then: what was verified OK, what was not reviewed, and a short list of recommended next actions awaiting approval. Do not pad with speculative or style-only findings.
