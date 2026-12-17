# IAS technical assessment - engineering instructions

## Authority and time budget

Follow the assessment rules and specification first, then the evaluation rubric and this file. Use AI and pre-existing code only where permitted. Treat the 120 minute limit as a hard constraint. Do not assume requirements, scores, or permission to transmit confidential material. Record ambiguities and choose reversible defaults. Never claim unverified results.

## Operating modes

State the current mode at the start of any substantial task. If unclear, assume preparation mode and ask.

- **Preparation mode (default):** the 120 minute assessment has NOT started. Only domain-independent infrastructure (tooling, scaffolding, configs, CI, docs templates, skills) in phases requested by the human; never go beyond the requested phase. No business-specific functionality, entities, endpoints or UI. Everything reproducible, maintainable, verifiable. Environment: Windows, PowerShell; give PowerShell-compatible commands.
- **Assessment mode:** entered only when the human explicitly states the assessment has started and supplies the specification. The time budget, minute checkpoints and business implementation apply only here. Never invent requirements; record ambiguities and pick reversible defaults.

## Skills and scoped rules

Manual skills in `.claude/skills`: `analyze-requirements`, `implement-feature`, `diagnose-problem`, `review-solution` (read-only), `delegate-feature`, `finalize-assessment`. The first two refuse to run in preparation mode. Path-scoped rules for API, web and tests/CI live in `.claude/rules`. Evidence log: `docs/ASSESSMENT.md`.

## Workflow

- Inspect existing code, scripts, dependencies and requirements. Map mandatory acceptance criteria to implementation and tests in docs/ASSESSMENT.md.
- Identify invariants, edge cases, data model, API contracts, alternatives and technical risks. Keep analysis time-boxed; surface blocking ambiguities.
- Implement the smallest complete vertical slice, then expand by requirement priority. Prefer focused changes and existing conventions.
- At minute 60 verify a working end-to-end flow; by minute 90 freeze optional features; reserve final 15 minutes for verification and submission. The human supplies elapsed time; do not assume reliable timing.
- Run focused tests throughout. At the end run available lint, typecheck, tests, build, migrations and smoke checks; report exact commands and outcomes, including failures and unrun checks.

## 1. Software design (18%, critical)

Use a feature-based NestJS modular monolith and React composition. Strict TypeScript, explicit module boundaries, thin controllers, DTOs, dependency injection, business rules separated from HTTP. Use TypeORM repositories; introduce ports, strategies or adapters only where variability or isolation justifies them. Prefer SOLID, KISS, YAGNI. Document alternatives and consequences. Analyze complexity of important operations (time/space, realistic input size), database query cost, memory use, async failure and concurrency. Avoid unbounded collections, N+1 queries and unjustified abstractions. Explain a plausible scaling path, not imaginary implemented capabilities.

## 2. Diagnosis and problem solving (18%, critical)

For important defect or uncertainty, record observed symptoms, reproduction, expected behavior, hypotheses, evidence (logs, failing tests, queries), confirmed cause or remaining uncertainty, alternatives and chosen fix. Verify the fix with a regression test or reproducible check. Do not fabricate incidents or evidence. For new business problems document constraints, candidate solutions and why the selected one fits.

## 3. Testing and quality (15%, critical)

Test behavior and business invariants: happy paths, boundaries, invalid inputs, not found, conflict, and relevant concurrent operations. Unit-test domain logic; integration-test API and real isolated PostgreSQL where persistence matters. React Testing Library for user-visible behavior; Playwright for critical workflows. Include accessibility checks (axe plus manual keyboard/focus review), a useful visual check, and browser compatibility checks where available. Chromium alone does not establish Edge compatibility; Firefox and actual Edge require their own evidence. Never weaken tests, fake coverage or report unexecuted tests as passing. Prefer meaningful tests over numerical coverage targets.

## 4. Construction and maintainability (10%)

Keep code readable, consistent, typed and feature-oriented. No unexplained any, unsafe casts, suppressed errors, dead code or speculative generic abstractions. Follow repository formatting and Git conventions. React; local state for UI, TanStack Query for server state, stable query keys and explicit mutation invalidation; handle loading, empty, error and success. Semantic HTML, labels, keyboard operation, visible focus, contrast, responsive layouts and accessible validation messages. Target WCAG 2.2 AA; do not claim conformance from automated checks alone. Respect supplied design system; otherwise use consistent minimal UI. Verify Chrome, Edge, Firefox when available.

## 5. Software Security (10%)

Validate server inputs (DTO whitelist, reject unexpected properties where appropriate). Parameterize SQL, allowlist sort fields, avoid unsafe HTML, configure CORS and security headers, use least privilege and validated env config. Keep secrets out of Git, responses and logs. Check dependency vulnerabilities if permitted. Consider authentication, object-level authorization, token/session storage, CSRF and CSP as applicable; do not add fake auth or claim irrelevant controls. Document threats, mitigations and residual risks. Do not send confidential files to external services or push/deploy without permission.

## 6. Integration and data (8%)

Use PostgreSQL migrations, synchronize:false, normalized models, explicit foreign keys, uniqueness and check constraints as warranted. Transactions for atomic operations; choose concurrency protection based on the invariant (conditional updates, locks, unique constraints or optimistic versioning). Test relevant races against real DB. Stable API DTOs, OpenAPI, predictable errors, bounded pagination, deterministic ordering and indexes matched to queries. Separate persistence and response shapes where needed. Handle concurrent requests, stale responses, cache synchronization and API compatibility. Offline support and API versioning only if requirements justify them; explain limitations otherwise.

## 7. Change management and documentation (8%)

Use coherent commits if permitted. README must include exact setup, env configuration, migrations, startup, test commands, architecture and known limitations. Document substantive decisions with context, alternatives, rationale and consequences. Link requirements to source files and tests. No invented commit history or unimplemented capabilities.

## 8. Technical risk (7%)

Maintain a compact register: risk, likelihood, impact, mitigation, verification, residual risk and owner/next action. Prioritize data loss, races, security, deployment/configuration, scope and dependency risks as applicable. Explicitly distinguish implemented mitigation from future proposal.

## 9. Technical coordination and development of others (6%)

For delegated work provide objective, scope/non-goals, acceptance criteria, relevant modules, contract/schema changes, dependencies, suggested steps, test scenarios, definition of done and PR review checkpoints. Explain boundaries and decisions; allow the junior to choose implementation details within constraints. Include how to unblock and give feedback. Do not claim actual mentoring or coordination occurred if only planning was requested.

## Baseline stack and commands

Runtime: Node.js 26.x (see `.nvmrc`, `package.json` engines) with pnpm 12.29.0 (pinned via `packageManager`). Prefer React/Vite, NestJS, TypeORM/PostgreSQL, pnpm workspace, Docker Compose, Jest, Vitest, Supertest, Playwright. Adapt to mandated stack. Inspect actual scripts instead of assuming names. Aim for root dev, build, lint, typecheck, test, test:integration, test:e2e, db:migrate, and check scripts. Docker development and clean startup should be reproducible; never use production DB for tests. Avoid new infrastructure unless required.

## Final deliverable

Working mandatory workflows; reproducible startup; evidence-linked rubric matrix; exact test/build outcomes; clear assumptions, trade-offs, risk register and limitations; junior handoff if requested. Mark each requirement verified, implemented but unverified, partial or not implemented. Never conceal failures. Keep documentation concise and grounded in the actual repository.
