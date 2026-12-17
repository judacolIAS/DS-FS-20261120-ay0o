---
name: diagnose-problem
description: Diagnose a defect or uncertainty with reproduction, hypotheses, evidence, confirmed cause, chosen fix and a regression test.
disable-model-invocation: true
argument-hint: '<symptom, failing test or log excerpt>'
---

# Diagnose a problem

Symptom: `$ARGUMENTS`. Never fabricate incidents or evidence; record only what you observed.

1. **Observe**: exact symptom, command, error text, request/response, environment (which DB, which port, which browser). Check `git status`/`git diff` for recent changes.
2. **Reproduce** with the smallest reliable trigger (failing test, curl, SQL). If it cannot be reproduced, say so and stop guessing.
3. **Expected behaviour**: cite the requirement or invariant.
4. **Hypotheses**: list 2-4, each with the evidence that would confirm or refute it. Test the cheapest first (logs, query plan, debugger, bisect). Change one thing at a time.
5. **Cause**: state what is confirmed and what remains uncertain.
6. **Alternatives and fix**: at least one rejected fix with why; implement the smallest fix at the root cause, not a symptom patch. No suppressed errors, no weakened assertions.
7. **Regression**: a test that fails before and passes after (show both runs), plus the surrounding suite (`pnpm check`; `pnpm test:integration` if persistence or HTTP is involved).
8. **Record** in `docs/ASSESSMENT.md` (Diagnosis log): observation, reproduction, hypotheses, evidence, cause/uncertainty, fix, verification. Add a risk row if residual risk remains.

Do not commit or push unless asked.
