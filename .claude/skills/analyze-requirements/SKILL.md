---
name: analyze-requirements
description: Turn a supplied specification into acceptance criteria, assumptions, invariants, data model, API, UI, alternatives, complexity, risks and vertical slices. Assessment mode only.
disable-model-invocation: true
argument-hint: '[specification text or path]'
allowed-tools: Read Grep Glob Write Edit
---

# Analyze requirements

Precondition: **assessment mode** (the human stated the assessment started and supplied the specification). In preparation mode stop and say so: no business analysis is invented.

Input: `$ARGUMENTS`, otherwise the specification pasted in `docs/ASSESSMENT.md` / `docs/REQUIREMENTS.md`. Quote requirements, never paraphrase them into new ones. Time-box this step (about 10 minutes).

Produce, in `docs/ASSESSMENT.md` (Requirements and Decisions sections), concisely:

1. **Requirement table**: ID, verbatim criterion, priority (mandatory/optional), planned implementation, planned verification, status (`not started`).
2. **Ambiguities and assumptions**: list each, pick a reversible default, mark blocking ones and ask the human only for those.
3. **Invariants and edge cases**: business rules that must always hold (uniqueness, state transitions, ranges, ownership), plus boundaries, empty/invalid input, not found, conflict, concurrency.
4. **Data model**: entities, relations, foreign keys, unique/check constraints, indexes matched to the queries, migration plan.
5. **API contract**: endpoints, DTOs, validation, errors (RFC 9457 as in the repo), bounded pagination, deterministic ordering, allowlisted sort fields.
6. **UI**: screens, states (loading/empty/error/success), forms, keyboard and accessibility needs, server-state keys and invalidation.
7. **Alternatives**: at least one rejected option per significant decision, with consequences. Prefer KISS/YAGNI; abstractions only where variability is real.
8. **Complexity**: time/space and query cost of important operations at realistic sizes; N+1 and unbounded-collection risks; a plausible scaling path (not implemented claims).
9. **Risks**: rows for the risk register (data loss, races, security, configuration, scope).
10. **Vertical slices**: ordered by priority; slice 1 is the smallest end-to-end flow (migration -> API -> UI -> tests) and must work by minute 60. Mark what freezes at minute 90.

Do not write feature code in this skill. End by listing blocking questions (if any) and the proposed first slice.
