# ADR 0003: Layered testing with isolated environments

Status: accepted (foundation). Date: 2026-12-17.

**Decision.**

| Layer              | Tooling                                                       | Scope                                                           |
| ------------------ | ------------------------------------------------------------- | --------------------------------------------------------------- |
| API unit           | Jest                                                          | config, domain rules, DTOs, filters                             |
| API integration    | Jest + Supertest, real `assessment_test` DB, serial           | HTTP contract, errors, security headers, DB readiness           |
| Web unit/component | Vitest, jsdom, Testing Library, user-event, MSW 3, axe        | behaviour visible to users; any unmocked request fails the test |
| E2E                | Playwright, own API (:3100) + DB + production web build       | critical flows; `@smoke`, `@a11y` (axe), responsive, keyboard   |
| Cross-browser      | Playwright projects chromium, chrome, msedge, firefox, mobile | manual workflow / local; Chromium alone is not Edge evidence    |
| Visual             | Playwright screenshots                                        | reviewed Windows baselines only; never auto-updated             |

**Alternatives.** Mocking the database (hides constraint/race bugs); Cypress (Playwright already covers Chrome/Edge/Firefox channels); coverage thresholds (numbers without meaning; coverage is reported, not enforced).

**Consequences.** Fast PR gate (`pnpm check`) plus real-DB integration and Chromium smoke/a11y in CI; slow/manual evidence (browser matrix, visual) is local or manual-dispatch. Linux visual baselines do not exist, so visual comparison is not a CI gate. Details: `docs/TESTING.md`, `docs/CI.md`.
