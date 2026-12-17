# Implementation plan

Procedure only; **no business scope is defined** until the specification is supplied. Mode today: preparation.

## Preparation (done, one commit per phase in `git log`)

Backend foundation, frontend foundation, testing infrastructure, container deployment, root scripts + CI. Evidence: `docs/ASSESSMENT.md`, `docs/CI.md`, `docs/DEPLOYMENT.md`, `docs/TESTING.md`. Skills for the next phase: `.claude/skills`.

## Assessment mode (starts only when the human says so)

| Time (human-supplied) | Action                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0 - ~15 min           | `analyze-requirements`: fill the requirement table, assumptions, invariants, data model, API/UI sketch, risks, ordered slices. Ask only about blocking ambiguities |
| ~15 - 60 min          | `implement-feature` slice 1 end to end: migration -> API -> UI -> tests; commit-sized steps; focused tests continuously                                            |
| minute 60 checkpoint  | A working end-to-end flow against the real database must exist; otherwise cut scope                                                                                |
| 60 - 90 min           | Remaining mandatory requirements by priority, then optional ones; `diagnose-problem` for defects; log in `DIAGNOSTICS.md`                                          |
| minute 90 checkpoint  | Freeze optional features                                                                                                                                           |
| last ~15 min          | `finalize-assessment`: run gates, fill traceability and final verification, limitations, risk register, delegation document                                        |

## Slice template (fill per slice)

Requirement IDs · invariants · migration · endpoints/DTOs · UI states · tests per layer · evidence command · risk rows · status.

## Reversible defaults

Ambiguities get a recorded assumption in `docs/ASSESSMENT.md` and the cheapest reversible choice (e.g. soft behaviour behind a constant, not a schema commitment).
