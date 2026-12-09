---
name: review-loop
description: >-
  Independently verifies review findings, coordinates in-scope fixes, and
  re-reviews changed behavior to a bounded endpoint. Use when a review needs
  evidence-based adjudication and a findings ledger.
---

# Run a bounded review loop

## Contract

- Trigger: the user requests review adjudication, findings fixes, or a bounded
  fix-and-re-review cycle.
- Inputs: pinned change and intent, review reports/findings, current workspace,
  authorized scope, project verification commands, and any iteration or delivery
  endpoint set by the user.
- Output: a root-cause findings ledger, loop state, authorized fixes and evidence,
  scoped re-review results, unresolved disputes, and a clear endpoint. Loop state
  records the total allowance, completed-round count, and any in-progress round.
- Completion: every material finding has a verified disposition; changed behavior
  and unresolved material findings were re-reviewed; no blocker or actionable
  defect remains, or the bounded unresolved dispute is handed to the user.
- Failure: use BLOCKED when unavailable code, evidence, access, or authority
  prevents the requested decision. Use ISSUES for a useful report with unresolved,
  explicitly deferred work, including a defect retained at the round limit.

Read [Celestial's taste](references/celestials-taste.md) and the
[review findings format](references/review-findings.md).

## Round budget

At entry, record the user's total allowance for fix-and-re-review rounds. If the
user gives no limit, use a proportionate default of two total rounds for this
request. One round is one authorized batch of fixes followed by its scoped
re-review; the initial adjudication is not a round. Set the completed-round count
to zero for a new request. Authorization permits rounds but does not consume
allowance. Increment the completed-round count only after that round's fix batch
and scoped re-review finish. Honor the user's stated limit, including zero, and
preserve other explicit endpoints. If the user changes the limit, record the new
total and keep the completed count. For a handoff or repeated invocation, carry
forward the same allowance, completed count, and any in-progress round; do not
reset or count an in-progress round twice. A new finding does not reset the count.
Write this loop state in the existing findings ledger or request record. Include
it as `round budget: total N; completed N; in progress: none` or name the active
round and its fix/re-review state. On resume, use that record. If it is missing,
reconstruct the completed count and active-round state from the ledger and handoff
evidence before resuming or starting a round. If a fix or re-review was interrupted,
identify the active round and its remaining work. If either the count or active-round
state cannot be established, stop and report `BLOCKED`; do not reset, duplicate, or
skip a round. Include the same state in every handoff and in the final report.

## Verify, adjudicate, and act

1. Pin the baseline, current revision, exact diff, originating contract, and
   authorized scope. Read the current source rather than accepting reports or
   handoff summaries as proof. Preserve unrelated work.
2. For every proposed finding, locate the changed code and independently check the
   claim against the contract and evidence. Re-run a safe reproduction or focused
   test when its risk or review contract requires real-code proof. Distinguish
   unavailable environment, false positive, and unverified concern.
3. Group duplicate reports by root cause. Preserve distinct evidence and lenses
   within the single finding; do not count repeated wording as independent proof.
4. Record each material finding using the linked ledger. Decide `fixed` only after
   an in-scope correction and its relevant verification pass. Decide `disagree`
   only with evidence and a rationale. Decide `deferred` when a real concern
   remains but is outside scope, unsafe, or awaits evidence or a user decision.
   Name the owner/decision and condition for reopening it.
5. Fix only verified, actionable defects inside the user's authorized change
   scope. Do not expand a review into unrelated cleanup. If changing code is not
   authorized, report the verified finding and next action without editing it.
6. Re-review only changed behavior and unresolved material findings. Record the
   exact paths/findings examined and the result in `re-review status`. Mark
   unrelated entries `not-needed`; do not restart for nits or settled findings.
   Before the final verdict, compare current scoped inputs with the checked snapshots for required evidence.
   Mark affected evidence `pending` after a mismatch. Refresh that coverage within existing review authority before reporting PASS.
   A refresh of completed-round evidence without another fix batch consumes no additional round, including at the round limit.
   Preserve the total allowance, completed count, and any in-progress round's normal completion rule.
   A newly confirmed defect still needs remaining fix-round authority before another fix batch.
7. Stop when no blocker or actionable defect remains. If a material dispute still
   cannot be resolved after one evidence-based adjudication, or required evidence
   remains unavailable, record it as `deferred` and surface the bounded decision
   to the user instead of looping. Stop earlier when another blocker prevents
   safe progress. If a scoped re-review reveals a new material defect, record it
   and continue only when another round is already authorized and remains within
   the total budget. If the budget ends with material findings unresolved, mark
   each one `deferred`, name its owner or decision and reopening trigger, report
   `ISSUES` or `BLOCKED` as appropriate, and give one bounded next action.
   Reaching the round limit does not decide the verdict.
   Report PASS after a clean final authorized round when current evidence verifies all required work and the endpoint.
   At that same limit, retain a new unresolved material defect and report ISSUES with one bounded next action.
   Use BLOCKED when missing evidence or another prerequisite prevents the requested decision.
   Start no further fix batch without remaining round authority. The round limit grants no delivery approval.

## Authority and delivery

Keep fixes within explicit user authority. A review request does not authorize
merging, deployment, destructive changes, production changes, credential or
permission changes, external messages, or force-pushing another branch. Default
delivery ends at merge-ready; enter `merge-pr` only after the user's explicit
invocation for the identified PR and that skill's gates. A disposition is not a
claim that deferred work was fixed.

Return the pinned change, ledger, changed files, verification evidence, re-review
scope, unresolved decision, delivery endpoint, and one next action. Report PASS
only when the endpoint and evidence support it; otherwise use ISSUES or BLOCKED.
