---
name: diagnose
description: >-
  Investigates a reported bug or performance problem from reproducible evidence
  before identifying its cause or claiming a fix.
---

# Diagnose a failure

## Contract

- Trigger: the user reports incorrect, broken, intermittent, or slow behavior.
- Inputs: the report, expected behavior, available reproduction or measurement,
  affected project and environment, and current workspace state.
- Output: reported and observed symptoms, a discriminating signal, tested
  hypotheses, a supported cause or unresolved status, and repair status.
- Completion: a supported cause completes a diagnosis-only request. Report diagnosis
  complete and repair pending. After an authorized repair, check the original signal
  again. For an unresolved cause, report the failure and the next evidence needed.
- Failure: use ISSUES when available evidence cannot support the requested diagnosis.
  Use BLOCKED when required access, expected behavior, or a safe next action is unavailable.

Read [Celestial's taste](references/celestials-taste.md) and the
[diagnosis guide](references/diagnosis.md).

## Establish evidence before cause

1. Inspect the current revision, working-tree state, relevant project guidance,
   implementation, and verification paths. Preserve existing work. Record what
   the reporter says separately from what you can directly observe.
2. State expected behavior from an authoritative contract or ask for the missing
   expectation. Find the smallest real command, input, scenario, or measurement
   that distinguishes the reported failure from correct behavior. Record the
   environment and current result before changing code.
   For intermittent behavior, apply the guide's reproduction budget before
   retrying or requesting more evidence.
3. If the signal does not reproduce locally, do not guess a cause or claim a
   locally verified fix. Check whether the report includes credible, citable
   logs, traces, recordings, or measurements that discriminate expected from
   observed behavior. You may form and test a clearly labeled, provisional cause
   from that evidence, recording its source, confidence, and limits. Otherwise
   request the exact input, environment, or access needed and report ISSUES or
   BLOCKED.
4. Test one explicit hypothesis at a time. State what observation would support or
   reject it, run the discriminating check, and retain the result. Do not promote
   a plausible explanation to root cause without reproducible or otherwise cited
   evidence that rules out relevant alternatives. State when the cause is supported
   only by cited evidence and has not been reproduced locally.
5. For a diagnosis-only request, return the supported cause, evidence, limits, and
   next repair action. Keep the implementation unchanged. Repair remains pending.
   If authorized to fix it, correct the evidenced cause rather than suppressing
   the visible symptom. Use `tdd` for a focused regression check at an agreed
   public seam. Do not introduce mocks, fakes, stubs, or mock-only dependencies
   without user approval.
6. After an authorized repair, re-run the original signal on the current revision.
   Run focused checks, then the applicable full suite once. If the original signal
   cannot be retained, explain why and state what substitute evidence does and
   does not establish. Separate behavior changes from structural cleanup.

## Handoff

Report the expected behavior, reporter's claim, observed result, environment,
exact reproduction or measurement, hypotheses and evidence, cause status, changed
paths, repair status, any fix and regression evidence, remaining uncertainty,
and one next action.
For a ticketed fix, name `implement-ticket` and pass the ticket, acceptance
checks, original signal, affected revision, and evidence. For new behavior or a
regression check, name `tdd` and pass the behavioral requirement, original signal,
and agreed public seam. For later review, name `review-code` and pass the changed
revision, acceptance checks, and evidence. Verify each destination is available
and do not claim it ran when it did not.
