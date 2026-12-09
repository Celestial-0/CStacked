---
name: prepare-pr
description: >-
  Verifies a pull request's current diff, required checks and reviews, branch
  state, draft lifecycle state, and remaining risk, then reports merge readiness
  without merging. Use when asked to get a PR ready, assess whether it can merge,
  or prepare delivery.
---

# Prepare a pull request for merge

## Contract

- Trigger: the user asks to assess or finish delivery through merge readiness.
  Requests to merge now belong to `merge-pr` only through its explicit-invocation
  branch.
- Inputs: an identified PR and repository, the original goal or specification,
  current local workspace and diff, project rules, required check/review policy,
  and any prior material findings.
- Output: `READY`, `NOT READY`, or `UNKNOWN`; the observed PR/base/head identity,
  current diff and branch state, draft lifecycle state and policy, required checks
  and reviews, unresolved material findings, recent updates, remaining risks,
  blockers, and one next action.
- Completion: check every required state against the current PR head and base.
  Record each gate as pass, fail, pending, or unknown with evidence. Take no merge action.
- Failure: use `BLOCKED` when the PR identity or safe access is missing. For
  partial assessments, apply the status rules below. Name the missing evidence
  and owner/source. Never report `READY` with an unknown gate.

Read [Celestial's taste](references/celestials-taste.md).

## Assess the current PR

1. Resolve one exact PR in one repository. Confirm its URL or repository plus
   number, state, base and head repositories/branches, latest head SHA, current
   base SHA, author, and latest update time. If more than one target fits, ask
   which one. Do not treat a previous report or `READY` label as current proof.
   Read the platform's draft or equivalent not-ready-for-review field explicitly.
   Record its field name, value, source, and observation time. Keep this lifecycle
   evidence separate from open/closed state and conflict mergeability.
2. Read local lifecycle, merge, CI, review, and release rules; the original
   issue/spec; the full PR diff from its merge base; current discussions and
   reviews; and the current local worktree, branch, staged/unstaged/untracked
   state, and diff.
   Separate local-only work from the PR diff. Confirm the local branch identity
   and whether its source matches the current PR head.
3. Determine required lifecycle gates, checks, and approvals from the repository's
   actual policy and target platform. Cite the policy that determines whether the
   observed lifecycle state blocks readiness. A draft blocks only when that policy
   makes it a blocker. Keep unavailable lifecycle evidence in the ledger. Treat it
   as an unknown gate when the missing evidence can change the readiness decision.
   For every required check, record its name, state, head SHA, and latest observed
   time. Record queued or running checks as pending. Record completed failures as
   fail. Both states block readiness, but only a completed failure can support a
   repair decision. Treat an absent, stale, or inaccessible result as unknown.
   Treat a result for an older head as stale. Distinguish required checks from
   optional jobs.
4. Read the latest reviews and all unresolved review threads or material
   findings. Check that any required approval applies to the current head and is
   not dismissed or superseded. Verify each material finding against current
   source and cited evidence. An unresolved material finding blocks readiness
   even if the platform shows enough approvals.
5. Verify that the PR head is current with the required base, that the platform
   reports it mergeable, and that no conflict or required update remains. Before
   the verdict, re-read the base repository, base ref, base SHA, head SHA, and
   lifecycle field. Read recent policy, review, comment, and check changes.
   Compare the final base repository, ref, and SHA with the values used for the
   diff and gate checks. If the base repository, ref, or SHA changed, invalidate
   affected diff, policy, compatibility, and check evidence. Reassess the goal,
   full diff, required gates, and currentness against the observed base. If the
   new base changes the requested scope, report UNKNOWN and ask for a decision.
    Repeat affected reads. Re-read the base repository, ref, SHA, and head after
    those reads. If any value changed again, repeat evidence invalidation and
    reassessment. If evidence stays unavailable, mark it unknown.
6. Report a compact evidence ledger: target and observation time; base/head SHAs;
   local branch/worktree relationship; diff scope; each required check and
   approval; lifecycle field, value, source, observation time, applicable policy,
   and pass/fail/pending/unknown result; material findings and dispositions;
   currentness/mergeability; known remaining risk; and evidence gaps.
7. Assign status:
   - `READY`: every required gate is known and passes, the target is current and
     mergeable, and no material finding remains unresolved. List residual risks.
   - `NOT READY`: a required gate fails or is pending, or a material blocker
     remains, including a known lifecycle blocker under the applicable policy.
     List each blocker and its evidence. Keep other evidence gaps visible. For a
     pending check, state that it is queued or running and recheck when it
     finishes. Do not report it as a completed failure. For a completed failure,
     use the existing `update-pr` handoff when an in-scope repair needs assessment.
   - `UNKNOWN`: no known blocker exists, but a required policy, check, review,
     lifecycle state, target state, or currentness cannot be verified. Name the
     decision-critical missing evidence and its owner/source.

`READY` is a report, not merge permission. Stop before merging, queuing,
activating auto-merge, or changing external PR state. Do not load or invoke
`merge-pr` automatically. If the user wants a merge after reviewing this result,
handoff the exact PR identity, latest head SHA, gates, findings, and risks; the
user must invoke `merge-pr` in a new direct request. Any material target or
context change requires a new readiness assessment.

## Handoff

Return the status, exact target, observation time, head/base SHAs, full-diff and
local-worktree distinction, lifecycle evidence and policy result, required-gate
evidence, review/finding dispositions, remaining risk, unknowns, and one next action.
For a lifecycle blocker, name the required next action and its owner. Keep the PR
state unchanged. For a requested merge, name `merge-pr` and the exact PR identity,
but wait for its separate explicit user invocation. For a stale branch or failing
in-scope checks, hand off to `update-pr`
with the original goal, current head, failure evidence, and bounded change scope.
Check destination availability; do not claim a handoff ran.
