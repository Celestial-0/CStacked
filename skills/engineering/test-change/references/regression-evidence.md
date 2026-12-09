# Evidence for a fix or regression claim

Use this guide when a claim says a change fixes a failure. Keep the original
workspace, retained tests, and review inputs unchanged. Put probe writes in an
owned disposable copy or temporary path, as required by the entrypoint.

## Choose a distinguishing check

Trace the claimed fix to accepted behavior and the original failing scenario.
Name the observation that separates the failure from the intended result. Use
an independent expected value from the contract or a known worked example.
A current green check alone does not establish that the claimed failure changed.

If an absence-only check would accept a disabled operation, reuse existing
positive public-boundary coverage for the same contract. When it is missing, add
a proportionate positive probe in the owned copy. For example, check no outbox
entry for an opted-out account and exactly one for an opted-in account. This
distinguishes both always-send and never-send behavior without expanding scope.

## Compare when feasible

Run the same distinguishing check against the pre-change revision and the current
revision when safe and feasible. An isolated deliberate revert or regression
mutation is an alternative when it can represent the claimed failure. Identify
that probe separately from historical baseline evidence. Use the same input and
independent expected result. Check that a failing control fails for the relevant
behavior, rather than setup or environment. No mutation framework or new harness
is required.

Identify plausible factors that could change the result apart from the claimed edit.
Match dependency versions, runtime, configuration, input, and other relevant conditions where feasible.
Record material differences and their effect on attribution.
If the edit and dependency version both change, a current pass alone cannot identify the cause.
Report that pass for the observed revision and conditions.
Keep attribution to the edit unverified and report ISSUES while that evidence gap remains.

Use a matched control or an isolated change to test attribution when safe and feasible.
For a dependency change, keep one version fixed while changing only the claimed edit in the owned copy.
A relevant failure after reverting only the edit supports attribution under that fixed version.
It does not establish the edit's effect under another version.
Label the revert as deliberate probe evidence.
If the control still passes, record that it does not support attribution to the edit.
If the control is unavailable, record the reason and the next discriminating check.

If only a minimized probe is feasible, rerun the original scenario when possible.
Report the proxy's limits and any missing original-scenario check. Record unavailable
baseline or control evidence and its reason. Keep the causal fix claim unverified
when the evidence cannot distinguish the pre-change failure. Report a current pass
only for the revision and conditions observed. Preserved refactor invariants can
already pass; this comparison does not require every acceptance check to start red.

Record the revisions or probe identity, setup, input, independent expected value,
actual results, ownership, and cleanup or explicit preservation. Classify the result
with the entrypoint's evidence categories. Keep incomplete evidence visible.
