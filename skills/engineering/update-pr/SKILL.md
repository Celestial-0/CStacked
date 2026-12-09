---
name: update-pr
description: >-
  Reassesses an older pull request against its original goal and current base,
  code, discussions, checks, reviews, and compatibility before proposing or
  applying a bounded update. Use for stale PRs, rebases, CI fixes, and review
  follow-up.
---

# Update a pull request

## Contract

- Trigger: the user asks to update, rebase, fix, refresh, or reassess an existing
  PR, including a stale CI or review finding.
- Inputs: PR identity, original problem and specification, current base/head/diff,
  branch and worktree state, discussions and reviews, CI evidence, current
  compatibility, repository commands, and explicit authority for any external
  update.
- Output: a disposition and evidence-backed update plan or scoped change. It
  identifies whether the original goal still applies, classifies failures as
  introduced, pre-existing, flaky, or infrastructure, records fresh checks, and
  reports unresolved differences and authority limits.
- Completion: the current revision has been inspected and tested as applicable;
  every fix is evidenced, reversible, and in scope; the original signal or
  relevant current check was rerun. External state is reported changed only when
  the requested action was explicitly authorized and verified.
- Failure: use BLOCKED when the PR, original goal, current source, safe access, or
  authority is missing. Use ISSUES for an incomplete reproduction, unresolved
  goal decision, unavailable runtime, or nonblocking unverified check.

Read [Celestial's taste](references/celestials-taste.md).

## Reassess before changing

1. Rebuild the actual PR state. Record URL or target identity, author, base and
   head repositories and branches, current head SHA, base repository, base ref,
   and base SHA used for verification, merge base, worktree and uncommitted
   changes, complete diff, linked issue/spec, discussions, reviews, checks, and
   current compatibility. Treat prior summaries and bot reports as claims until
   checked against the source.
2. State the smallest original goal and compare it with current product intent,
   APIs, schemas, dependencies, architecture, and overlapping changes. If the
   goal is stale, superseded, or directionally changed, pause and ask for a
   disposition or record the decision needed. Do not silently expand the PR to a
   new goal. A clean merge or rebase is not evidence that the goal remains valid.
3. Reproduce each relevant failure on the current revision with the real project
   command or check. Classify the result as introduced by this PR, pre-existing,
   flaky, infrastructure, or unverified, and cite the observation supporting the
   classification. Verify bot findings against current source before changing
   code; use `comment-pr` for a supported false-finding response.
4. Fix only an evidenced, reversible cause within the original goal and explicit
   scope. Preserve unrelated work. Use a disposable worktree when local changes
   or ownership make isolation necessary. If rebase conflicts reveal a product
   or architecture decision, stop and surface it instead of guessing.
5. Rerun the original signal and focused checks on the current revision, then the
   applicable full suite. Record exact outputs and remaining limits. Distinguish
   a proposed local change from a pushed branch, changed PR, or posted message.
6. Require explicit authority before posting comments, updating external PR
   state, force-pushing, changing permissions, merging, deploying, or making any
   other separately gated action. A request to diagnose or draft an update does
   not grant those actions. This workflow does not merge; merge readiness and
   explicit merge authority remain separate.
7. Before an authorized branch update, record the remote repository, branch ref,
   inspected remote head SHA, and intended new head. Re-read that remote ref;
   stop publication if it changed. For an authorized non-fast-forward update,
   require a lease pinned to the inspected remote head or an equivalent
   conditional write. For Git, use `--force-with-lease=<ref>:<expected-head>`
   with that SHA; a bare lease based on a mutable remote-tracking ref is not
   sufficient. If enforcement is unavailable or unknown, return `BLOCKED` for
   publication. On a changed head or rejected lease, preserve the remote
   work and local result. Report whether a request was issued and its observed
   result. Reinspect the current state and rerun affected checks before another
   attempt within existing authority. Never retry with unconditional force or
   silently substitute the new expected head. Before publication, re-read the
   base repository, ref, and SHA. Compare them with the values used to assess
   the goal and verify the update. If any value changed, stop this publication
   attempt. Invalidate affected diff, compatibility, and check evidence.
   Re-read the full diff against the observed base. Reassess the original goal.
   Rerun affected compatibility and required checks. Ask the user for a scope
   decision if the retarget changes the requested result. Record the base tuple
   and head used for refreshed evidence. Resume publication within existing
   authority only if the goal remains in scope. Confirm that the full diff is
   compatible with the new base. Confirm that all affected required checks pass
   for the current head. Immediately before resuming, reread the base tuple and
   head. Continue only if they match the refreshed evidence. Use original evidence
   only when the original base repository, ref, and SHA remain unchanged. If a
   required read is unavailable, return `BLOCKED` for publication.
8. After any issued update, read the intended remote repository and branch ref directly.
   Do this after a timeout or lost receipt as well. Read the identified live PR's head and base.
   Compare the remote head, PR head, and PR base with the recorded intended state.
   Record each observation, source, and time. Report publication as confirmed only when all required observations match.
   Report matching publication even if the push receipt was lost. Report each divergence separately.
   If only the remote ref matches, report that observation with PR confirmation still unverified.
   Report a confirmed rejection as `BLOCKED` for publication. Preserve the remote work and local result.
   Use `ISSUES` for an issued update whose result remains unverified.
   Give a read-only check of the intended remote ref and identified PR as the next action.
   Re-read both before any retry. Retry only after confirmed non-delivery or a documented idempotent operation.
   Keep the existing authority and inspected-head lease from step 7.
   Reinspect changed state and rerun affected checks before another authorized attempt.

## Handoff

Return the disposition, original goal, current PR/base/head state, diff and
ownership, failure classifications, changed paths, exact checks, external-action
authority and result, unresolved decisions, limits, and one next action. Hand off
to `comment-pr` for a verified discussion response, `monitor-pr` for supported
follow-up events, or `prepare-pr` for a new merge-readiness assessment. A stale
goal hands back to the user for a decision. Check each destination and do not
claim a post, push, rebase, or merge that did not occur.
