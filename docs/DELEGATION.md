# Delegation: junior task template

Planning artefact only. **No delegation or mentoring has taken place**; copy the template per task (generate it with the `delegate-feature` skill once a feature exists). The example block shows the level of detail expected and uses the existing system-status feature, not a business requirement.

## Principles

- State the boundary and the reason; leave implementation choices inside it to the junior.
- Small PRs (one slice, ideally under ~300 changed lines), each ending in a runnable check.
- Feedback explains why, separates blocking from suggestions, and is given at the checkpoints below.

## Template

| Field               | Content                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Objective           | One paragraph and linked requirement IDs                                                                                                               |
| Scope / non-goals   | What to build; what not to touch (e.g. migrations of other features, generated `components/ui`, visual baselines, test DB guards)                      |
| Acceptance criteria | Observable, testable bullets (behaviour, error cases, accessibility)                                                                                   |
| Contracts           | Endpoint(s), request/response DTOs, error shape (RFC 9457), schema/migration changes, query keys; decisions already made and why                       |
| Relevant files      | Modules to extend and existing code to copy conventions from                                                                                           |
| Suggested steps     | Ordered, each with a check (e.g. 1 migration + `pnpm db:migrate:test`; 2 service + unit tests; 3 controller + integration test; 4 UI + RTL; 5 E2E)     |
| Test scenarios      | Happy path, boundaries, invalid input, not found, conflict, concurrency (if an invariant depends on it), keyboard/axe; layer and command for each      |
| Review checkpoints  | CP1 plan agreed (10 min conversation, before coding) · CP2 migration + failing tests · CP3 API green · CP4 UI + a11y · CP5 final PR review             |
| Support / unblock   | Time-box 30 min on a blocker, then ask; where to look first (`docs/TESTING.md`, `README.md` troubleshooting); pairing slot at CP2                      |
| Definition of done  | `pnpm check` and `pnpm test:integration` green; relevant e2e run; docs and risk row updated; no weakened tests, unexplained `any` or suppressed errors |

## Example (illustrative, not a business task)

Objective: show the API readiness result on the status page in a new "last checked" line.
Scope: `apps/web/src/features/system-status` only; no API change. Acceptance: shows a timestamp after a successful check; unchanged states for 503/unreachable; announced by the existing live region. Contract: reuse `GET /api/health/ready`; query key factory `systemStatusKeys`. Tests: extend `system-status-page.test.tsx` (MSW handlers) and the `@a11y` states. Done: `pnpm check`, `pnpm test:e2e:ci`.

## Repo pitfalls to hand over

Test DB URL must end in `_test`; never `synchronize`; unmocked requests fail web tests (MSW guard); visual baselines are Windows-only and reviewed (never regenerate to pass); regenerate nothing in `components/ui`; ports 3100/5180 are used by E2E.
