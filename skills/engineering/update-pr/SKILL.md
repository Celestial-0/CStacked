---
name: update-pr
description: >-
  Compares or rewrites existing PR descriptions and keeps the intended issue closures.
  Reassesses the original goal and current base for stale PRs, rebases, CI fixes,
  and review follow-up.
---

# Update a pull request

Read [Celestial's taste](references/celestials-taste.md).

## Description only

If the user also requests code or branch changes, follow the full workflow from **Reassessment and branch changes**.
Compare the descriptions against the intended final PR state.

For a comparison or rewrite alone, keep the branch unchanged.
Do not reassess the branch, reproduce failures, or run tests.

1. For a local comparison, use the supplied bodies.
2. For a rewrite, read the full original body. Draft the requested change.
   Keep supported claims, links, and directives.
   Compare each new factual claim with the relevant evidence.
3. Follow the [issue closure check](references/pr-issue-closures.md).
4. Give the user the comparison, any draft, and the limits of the evidence.
   Identify any unknown effects on issue closures.
5. If the user did not request publication, stop.

Publish only with explicit authority for the specific body and PR.
Immediately before publication, compare the live body, base, head, and closure rules with your records.

- If any input changed, stop the attempt. Keep concurrent edits intact. Compare the descriptions again.
- If all inputs still match and the issue closure check permits publication, publish the authorized body.

After you send the update, follow step 8 of **Reassess before changing**.
Tell the user the publication status. Stop.

## Reassessment and branch changes

- Trigger: The user requests a PR reassessment, branch update, rebase, CI fix, or work on a review finding.
- Inputs: Identify the PR, original problem, and specification.
  Examine the current base, head, diff, branch, and worktree.
  Examine discussions, reviews, CI evidence, current compatibility, and repository commands.
  Make external changes only with explicit authority.
- Output: Give the current status of the PR and any decision that the user must make.
  Tell the user if the original goal still applies. Give the evidence for the plan or change within scope.
  Classify failures as introduced, pre-existing, flaky, infrastructure, or unverified.
  Record fresh checks. Identify unresolved differences and limits on authority.
- Completion: Examine the current revision. When applicable, test the revision.
  Make sure that each fix is reversible, in scope, and supported by evidence.
  Rerun the original signal or the relevant current check.
  Claim an external change only with explicit user authorization and a verified result.
- Failure: If the PR, original goal, current source, safe access, or authority is missing, use BLOCKED.
  For an incomplete reproduction, unresolved goal decision, unavailable runtime, or nonblocking unverified check, use ISSUES.

## Reassess before changing

1. Rebuild the current PR state. Record the URL or target identity and the author.
   Record the repositories and branches for the base and head.
   Record the current head SHA and merge base.
   Record the base repository, ref, and SHA you use for verification.

   Record the worktree state, uncommitted changes, and complete diff.
   Include the linked issue or spec, discussions, reviews, checks, and current compatibility.
   Compare the claims in prior summaries and bot reports with the current source before you use them.
2. Identify the original goal without extra scope.
   Before you propose an update, use these comparisons to see if the goal still applies.

   - Compare the goal with current product intent, APIs, schemas, dependencies, architecture, and overlapping changes.
   - Examine the changes from the merge base to the actual base branch.
   - In a second comparison, examine the changes from the merge base to the PR head.
   - Find related open and merged PRs that target the same base repository and branch.
   - Compare behavior at the current base SHA and in each candidate fix against the original acceptance checks.

   A backport can still be necessary after a fix on `main`.
   Even after a merged backport or a clean rebase, compare target branch behavior with the acceptance checks.
   Give references to the relevant PRs, revisions, code, and test evidence.
   If evidence is missing, identify what remains uncertain.

   If the goal is uncertain, obsolete, changed, or a possible duplicate, pause for the user's decision.
   If the user is unavailable, record the open decision.
   Keep the goal unchanged. The user decides what to do with the PR.
3. On the current revision, reproduce each relevant failure with the actual project command or check.
   Classify the result as introduced by this PR, pre-existing, flaky, infrastructure, or unverified.
   Give the observation that supports the classification.
   Before you change code, compare bot findings with the current source.
   If the evidence disproves a finding, use `comment-pr` for the response.
4. If the evidence identifies the cause, make only reversible fixes within the original goal and authorized scope.
   Keep unrelated work intact. If local changes or ownership make isolation necessary, use a temporary worktree.
   If you cannot resolve a rebase conflict without a product or architecture decision, stop. Identify the decision for the user.
5. On the current revision, rerun the check that showed the original failure.
   Run focused checks. Then run the applicable full suite.
   Record the exact output and remaining limits.
   Identify local proposals separately from branch pushes, PR changes, and posted messages.
6. Post a comment or change external PR state only with explicit authority for that action.
   Get separate approval for force-pushes, permission changes, deployments, and other restricted actions.
   A request to diagnose or draft an update grants no such authority.
   Do not merge in this workflow. Merge readiness does not grant merge authority.

   Permission to update a branch does not authorize a description change.
   If you rewrite the description, apply the [issue closure check](references/pr-issue-closures.md).
   For a rewrite, show the user the proposed body and the comparison before any authorized publication.
7. Before an authorized branch update, record the remote repository and branch ref.
   Record the SHA of the inspected remote head and the intended new head.
   Reread the remote branch ref. If the remote head changed, stop publication.

   For an authorized non-fast-forward update, use a lease pinned to the inspected remote head or an equivalent conditional write.
   For Git, use `--force-with-lease=<ref>:<expected-head>` with the branch ref and the SHA of the inspected remote head.
   A bare lease based on a mutable remote-tracking ref is insufficient.
   If enforcement is unavailable or unknown, use `BLOCKED` for publication.

   If the head changes or the platform rejects the lease, keep the remote work and local result intact.
   Tell the user whether you sent a request and what you observed.
   Never retry with unconditional force. Never silently replace the expected head.
   Before another attempt within existing authority, examine the current state again. Rerun affected checks.

   Before publication, reread the base repository, ref, and SHA.
   Compare all three values with the records from the goal assessment and update verification.
   If any required read is unavailable, use `BLOCKED` for publication.

   If any base value changed, stop the attempt.
   A change to the base invalidates affected evidence even if the head stays the same.

   - Reassess the original goal and full diff against the new base.
   - If the new target changes the requested result, get the user's decision on the scope.
   - Record the new base repository, ref, SHA, and current head.
   - Make sure that the full diff is compatible with the new base.
   - Rerun affected required checks for the current head.

   Before you continue, make sure that the goal remains in scope.
   The diff must be compatible. All affected mandatory checks must pass.
   Immediately before publication, read the base repository, ref, SHA, and head again.
   Continue publication only if all four values match the new evidence and the existing approval still applies.
8. After you send an update, examine the result even after a timeout or a lost receipt.
   Read the branch ref directly from the intended remote repository.
   Read the head and base of the identified live PR.
   Compare the remote head, PR head, and PR base with the recorded intended state.
   For a description update, compare the live PR body with the intended text.
   Record each observation, source, and time.

   Identify each difference separately.

   - Claim successful publication only if all required observations match. This rule also applies after a lost push receipt.
   - If only the remote ref matches, record that match. Keep the PR status unverified.
   - For a confirmed rejection, use `BLOCKED` for publication. Keep the remote work and local result intact.
   - If you sent the update and the result is still unknown, use `ISSUES`.
     Give a read-only check of the intended remote ref and identified PR as the next action.

   Before any retry, reread the remote ref and the identified live PR.
   Retry only after confirmed non-delivery or for a documented idempotent operation.
   Stay within the existing authority. For branch updates, keep the lease from step 7 for the same remote head.
   Before another authorized attempt, examine the changed state again. Rerun affected checks.

## Handoff

Give the disposition, original goal, current PR state, base, head, diff, and ownership.
Include failure classifications, changed paths, and exact checks.
Give the authority and result for each external action.
Include unresolved decisions, limits, and one next action.

If the goal is stale, get the user's decision.
Before each handoff, apply the [destination check](references/celestials-taste.md#check-the-destination-skill).

- For a verified discussion response, hand off to `comment-pr`.
- For supported follow-up events, hand off to `monitor-pr`.
- For a new merge-readiness assessment, hand off to `prepare-pr`.

Include only posts, pushes, rebases, and merges that occurred.
