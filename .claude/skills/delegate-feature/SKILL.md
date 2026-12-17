---
name: delegate-feature
description: Write a junior-developer handoff for a feature (objective, scope, acceptance criteria, contracts, steps, tests, PR checkpoints, mentoring, definition of done). Planning document only.
disable-model-invocation: true
argument-hint: '<feature or requirement IDs>'
allowed-tools: Read Grep Glob Write Edit
---

# Delegate a feature

Feature: `$ARGUMENTS`. This produces a plan; do not implement the feature and do not claim any mentoring or coordination actually happened. Write into the "Junior handoff" section of `docs/ASSESSMENT.md` (or `docs/handoff/<feature>.md` if long).

Base it on the real repository: read the relevant modules and existing conventions and cite actual paths.

Include:

1. **Objective** and why it matters (one paragraph, linked requirement IDs).
2. **Scope / non-goals**: explicit boundaries, what must not be touched.
3. **Acceptance criteria**: observable, testable.
4. **Relevant files and contracts**: modules to extend, endpoints/DTOs, schema or migration changes, dependencies on other work, decisions already made (and the reason) vs decisions the junior owns.
5. **Suggested steps**: small, ordered, each ending in a runnable check; leave implementation details to the junior within the constraints.
6. **Test scenarios**: happy path, boundaries, invalid input, not found, conflict, concurrency if relevant, accessibility; which test layer for each; exact commands.
7. **PR checkpoints**: e.g. after migration + failing tests, after API, after UI; what the reviewer checks at each; maximum PR size; commit conventions.
8. **Definition of done**: checks green (`pnpm check`, `pnpm test:integration`, relevant e2e), docs updated, no weakened tests, no unexplained `any`, risks noted.
9. **How to unblock**: where to look first, who/when to ask, time-box before asking (e.g. 30 minutes), common pitfalls in this repo (test DB guards, `synchronize` off, MSW unhandled requests, visual baselines Windows-only).
10. **Feedback approach**: review criteria, how comments are given (explain the why, distinguish blocking vs suggestion), and a short growth note.
