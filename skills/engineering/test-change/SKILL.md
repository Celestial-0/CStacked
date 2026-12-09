---
name: test-change
description: >-
  Challenges a specified code change, defect claim, or hypothesis with evidence
  from the real implementation. Use when an adversarial check or reproducible
  experiment is needed.
---

# Test a change

## Contract

- Trigger: the user asks to challenge a specific change, claim, or hypothesis, or
  a review contract/risk requires an adversarial real-code check.
- Inputs: the claim and expected contract, target code and revision, real runtime
  or test setup, safe execution limits, and relevant evidence already collected.
- Output: a reproducible result or bounded evidence report that separates
  confirmed defects, false positives, environmental failures, and unverified
  concerns.
- Completion: each challenged claim has a real-code experiment when required, or
  an explicit evidence gap and next discriminating check. No result exceeds the
  inspected implementation, revision, and execution scope.
- Failure: use BLOCKED when the target, runtime, safe setup, or required decision
  is unavailable. Use ISSUES when useful source evidence exists but execution or
  reproduction is incomplete.

Read [Celestial's taste](references/celestials-taste.md) and the
[review findings format](references/review-findings.md).

Keep the target implementation, retained tests, and original workspace unchanged.
A test request permits safe task-owned temporary probes; it does not authorize
product fixes. If dispatched, perform the assigned question directly. Start no
further agents or review orchestration unless the coordinator assigns delegation.
Write report files only to the uniquely assigned report path outside the input.

## Challenge the claim

1. Restate the specific claim, expected behavior, affected change, revision, and
   consequence if it is true. Separate a reporter's interpretation from observed
   behavior. Pin the actual input, including a snapshot or file digests for WIP
   and relevant untracked contents. Keep the contract sources stable too. Do not
   test a vague assertion as if its target were known.
2. Inspect the real changed code, its callers, relevant contract, and existing
   executable test or runtime path. Choose a safe experiment that can distinguish
   the claim from a plausible alternative. Prefer a small public-boundary test,
   existing command, or real application path. Use actual implementations and
   owned, disposable data where needed. Derive expected values from the accepted
   contract, a worked example, or another independent source. Do not compute them
   with the implementation under test.
   Put source mutations, temporary tests, generated files, and other probe writes
   in an owned disposable copy or temporary path. Record its location and owner.
   Keep shared review inputs stable until readers finish, or preserve their
   immutable snapshots before edits elsewhere. Ordinary read-only inspection
   needs no worktree. Do not apply a product fix during this challenge.
3. When the risk or review contract requires reproducibility, run the experiment
   against the real code. Record exact revision, setup, command/input, expected
   result, actual result, environment, and cleanup. Distinguish the original pin
   from any deliberate probe mutation. For a fix or regression claim, apply the
   [regression evidence guide](references/regression-evidence.md).
   Remove only owned probe artifacts, or record their explicit preservation and
   owner. Verify the original workspace and diff remain unchanged. If source changes
   under a pass, invalidate affected
   coverage and require a check on the new input. A static observation can explain
   why an experiment is unavailable; it cannot prove a runtime defect or make a
   broad claim about unexecuted paths.
4. Classify the result precisely:
   - `confirmed defect`: the real implementation violates the stated contract,
     supported by a reproduced failure or equivalent direct runtime evidence.
   - `false positive`: checked evidence contradicts the claim or shows that it is
     only an ungrounded style preference, not a violated rule or concrete defect.
   - `environmental failure`: the experiment could not answer the claim because
     setup, infrastructure, or runtime failed. Preserve that failure separately.
   - `unverified concern`: evidence is incomplete, inaccessible, unsafe to obtain,
     or only static. Name what is unknown and what would settle it.
5. Keep findings narrow to the tested revision and conditions. Do not call a
   non-reproduced claim false without contrary evidence. Do not turn one passing
   test into proof of untested callers or broad safety. Send actionable findings
   to `review-loop` only when requested and available.

## Report and failure path

Return the assigned question and answer, claim, contract, actual target/revision
or snapshot, inspected code, experiment and exact result, classification, evidence
strength, impact/severity/uncertainty, probe ownership/cleanup, coverage gaps, and
one next action. Mark an omitted question or mismatched input as a gap. For missing
runtime, unsafe execution, or incomplete coverage, report BLOCKED or ISSUES
according to what can still be established; never invent a result or substitute
a mock-only system. Hand a confirmed finding to a separately authorized fix phase.
A real finding has no automatic permission to change production, access,
credentials, permissions, or external systems.
