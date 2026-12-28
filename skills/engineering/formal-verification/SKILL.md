---
name: formal-verification
description: >-
  Checks high-consequence concurrency, state-machine, parser and safety
  properties when ordinary tests leave gaps. Audits Lean 4 theorems from
  source or reassesses saved proof evidence.
---

# Check a consequential invariant

## Contract

- Trigger: Use this skill for a formal check of a consequential property or a trust audit of a Lean theorem.
- Inputs: Identify the promise, potential harm, boundary, assumptions, scope and
  source revision. For a historical Lean audit, use saved facts in place of the
  current source. Identify the available verification tools.
  Identify which artifacts you have permission to create and where.
- Output: For a Lean audit, give the user the report and facts.
  For other properties, give the user a property and assumption ledger.
  Where applicable, include runnable checks, results, counterexamples, and limits in the ledger.
- Completion: For each claim, give the method, scope, assumptions, tool version,
  evidence, and result. For each model, give the reachability status of the trigger.
  Show how the model corresponds to the implementation. Identify each check that did not run.
- Failure: If necessary evidence, access, or tools are missing, use BLOCKED.
  Otherwise, for findings, counterexamples, or insufficient assurance, use ISSUES.

Read [Celestial's taste](references/celestials-taste.md).

- For a Lean 4 theorem or saved audit, start at
  [Lean 4 theorem trust audit](#lean-4-theorem-trust-audit).
- For other properties, start at
  [Bound, check, and interpret](#bound-check-and-interpret).

## Lean 4 theorem trust audit

Follow the [Lean 4 proof audit guide](references/lean-proof-audit.md).
Compare the promise, potential harm, and assumptions with the request.
Do not install Lean, Lake, Elan, or `mise` automatically.

- For a source audit, use `--file` with `--theorem`. The local
  toolchain must match the verified allowlist. If `LEAN_SYSROOT` is set, use
  that directory. Otherwise, search `PATH`. If the toolchain is missing,
  mismatched, or untested, use `BLOCKED`. If the target is missing or has a
  `module` header, use `BLOCKED`.
- To reassess a saved audit, use `--facts` without `--theorem`.
  This mode works without Lean. It gives no new evidence about the current source.
  Identify the evidence and replay as historical.

Never write beside the target `.lean` file.

1. For `--out <dir>`, select an empty directory or a path that does not exist.
   Without `--out`, the script creates a temporary directory.
2. To produce only the report and facts, use `--no-charts`.
3. Run [lean-audit.ts](scripts/lean-audit.ts) with Node or Bun.

Identify the source of the evidence. Show live elaboration, test fixtures, stubs, and simulated replay separately.
`leanchecker --fresh` checks the module and its imports. A rejection alone
cannot identify which theorem depends on the rejected declaration.

For a completed audit, give the promise, verdict, and kernel replay status first.
Show any difference between the promise and the formal statement.
For each declaration with a finding, show the path from the target through `proof` and `via def` links.

Before any charts, give the user `report.md`, trust limits, commands, and digests.
For each chart, give `drawn / hidden / total`. If a chart fails to render, identify the failure.

- For a completed audit, return exit code `0` (`PASS`), `1` (`ISSUES`)
  or `2` (`BLOCKED`).
- If the audit exits with `130` or `143`, tell the user about the interruption and give the exit code.
  Do not give a partial verdict.

## Bound, check, and interpret

Use the [modeling and evidence checklist](references/checking.md).

1. Examine the current code, revision, requirements, terminology, invariants, tests, and verification tools.
   Give the property and potential harm in plain language. Identify the extra evidence that an explicit check can give.
   If ordinary tests suffice, say so. In that case, use `tdd` with the behavioral contract and any available public seam.
2. Record the boundary, state and input domains, transitions, assumptions, exclusions, and required assurance.
   Identify safety properties and progress properties separately. Record any scheduling and fairness assumptions.
   Resolve material ambiguities before you interpret results.
3. Select an available method that fits the question.
   Identify the tool, version, and command. Use the applicable documentation or source to find what the tool checks.
   Before the check, record abstractions, bounds, atomicity, and unsupported behavior.

   - For a separate model, map every operation and property to evidence in the code.
     Then work from the code to the model. Include initialization and each relevant code path.
     Record the transition, exclusion, or unresolved mapping for each path.
   - For a direct source check, identify the checked paths and excluded behavior.
4. If the check is available and authorized, run it within scope.
   Keep the exact commands, configuration, and output. Record the revisions of the model and the source.

   Use the original assumptions and bounds to identify the trigger's status.
   - For `reachable`, give a witness.
   - For `unreachable within those bounds`, give the evidence.
   - Without sufficient evidence for either result, use `unverified`.
5. For a counterexample, keep the original trace. Never weaken a required property to make the check pass.
   For a model of implementation behavior, use the [replay procedure](references/checking.md#replay-a-relevant-counterexample-at-a-real-seam).
   Record each mapping, expected result, observation, and conclusion.
   An abstract trace alone cannot prove that the code has a defect.
6. For a sensitivity check, use an existing negative case or an authorized isolated variant of your own.
   Record the exact configuration and changes. A failure in the variant cannot prove reachability in the original check.
   Keep the results separate. After a variant, rerun the original check.

   If sensitivity evidence is missing, identify that limit. Never invent a result.
   Do not change the user's working code to demonstrate sensitivity.
7. Compare the results with the implementation. Record remaining assumptions and limits.
   If no suitable tool is available, tell the user.
   In that case, recommend bounded manual analysis or tests against real code.
   Neither method gives a machine-checked proof.
   Before you update the last verified revision, rerun the checks for changed models or code.

## Handoff

Give the property, potential harm, model or source paths, and assumptions.
Show how the model corresponds to the implementation, if applicable.
Include evidence from the tool and source, exact commands and results, counterexamples, and bounds.
Give the cleanup status, current revision, and one next action.

Before execution, apply the [destination check](references/celestials-taste.md#check-the-destination-skill).
If you select `diagnose` for a confirmed implementation failure, include the trace and expected invariant.
For a gap in the source or contract, keep the check blocked. Identify the
evidence needed to resolve the gap.

Do not claim whole-system correctness or an unbounded proof. Do not claim
that a later review or delivery phase ran.
