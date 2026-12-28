---
name: create-pr
description: >-
  Prepares a problem-first pull request description or creates the requested
  pull request after checking the current change, evidence, risk, and authority.
  Use for a new PR, opening a PR, or a request to write its body.
---

# Create a pull request

## Contract

- Trigger: The user requests a PR description, a new PR, or delivery of a new branch through a PR.
- Inputs: Use the original problem or issue and any accepted specification.
  Identify the base and head. Examine the current revision, diff, tests, and other evidence.
  Read the target platform's rules for formatting and attribution. Identify the requested delivery status.
- Output: For a draft, give the user a concise PR title and body.
  After authorized creation through an approved tool, give the verified PR identity.
  Give the problem, new behavior, evidence, and risks of a merge in the body.
  Include the base, head, issue or spec, checks, and limitations.
  Where applicable, include the risks of a rollback or migration.
- Completion: Start the body with the problem and resulting behavior.
  Identify each unsupported claim as unverified. Give the status of the requested draft or creation.
  For a description-only request, you can use PASS without a PR identity, service access, or a service call.
  For an existing or newly created PR, compare its identity and current target state with the request.
- Failure: If the goal or current change is missing, use BLOCKED.
  If checks did not run or evidence about the change remains unresolved, use ISSUES for a usable draft.
  If the user did not request creation, use `not requested` for creation.

  If you lack target access or an approved capability, use BLOCKED only for the requested creation.
  Give the user the complete title and body. Identify the blocked step.
  If you sent a creation request and the result is still unknown, use ISSUES for creation.
  Give the draft status separately.

Read [Celestial's taste](references/celestials-taste.md).

## Prepare the change and body

1. Examine the current workspace and revision. Identify the actual base and head.
   Record the merge base.
   Read the complete diff, relevant issue or spec, changed tests, and project conventions.

   Separate the intended committed base-to-head diff from staged, unstaged, and untracked local work.
   Before creation, compare each verification claim and its checked snapshot with the intended committed contents.
   Even if the local and remote heads match, neither includes uncommitted changes.

   If a necessary change exists only in the local workspace, give the user the complete title and body.
   Identify the local snapshot that the evidence covers. Tell the user which missing change prevents PR creation.
   Keep unrelated local changes intact.

   For a description-only request, use local or supplied evidence about existing PRs.
   Service access is optional. If the PR state is unknown, include that limit in the draft handoff.
   An unverified PR state does not make the draft fail.

   Before you send a creation request, find out if the branch already has a PR.

   - If the PR state is unknown before the first attempt, give the user the draft. Use BLOCKED for creation.
   - If you find an existing PR before an attempt, stop creation. Follow **Handoff** for the existing PR.
2. Start with the problem in the user's or project's terms.
   Give the new behavior and the interfaces or workflows that changed.
   Keep file lists and implementation details out of the opening.
3. Give the reviewer the exact checks, revision, environment, and results.
   Include relevant observations from before and after the change.
   Identify the checks that ran, the planned checks, and any unavailable checks.

   Keep valid local draft evidence with its checked snapshot and limits.
   Attribute evidence to the published diff only when the relevant checked contents match its committed contents.
   Include links or paths to the issue or spec. Identify the base and head.
4. Identify the risks of a merge. Tell the reviewer if the change is reversible.
   Identify the affected users and systems. Give the rollback procedure or the reason a rollback is impossible.
   Include any risks to migration, compatibility, data, permissions, production, or external systems.
   Give the requested status, such as draft, ready for review, or created.
5. Select the simplest format that shows the change clearly. For a simple change, use plain prose.
   For ownership or file shape, use a tree. For a local transformation, use a diff sketch.
   Use Mermaid only if a graph shows a flow, sequence, dependency, or state relationship more clearly than words.
   Put the tree, diff, or graph next to the applicable claim.
6. Apply the target platform's title, body, link, quote, attribution, and secret
   handling rules. For description-only requests, use local or supplied rules.
   Identify unavailable rules as unverified. Keep existing authorship and co-author
   credit. Do not guess a model, user, email, or platform identity.

   If you expect a squash merge, include the original PR link if available.
   Keep verified contributor identities and co-author trailers.
   Record the target platform's rules for credit after a squash merge.
   Keep planned credit separate from credit in the commit.
   Until you examine the merged commit, record final merge credit as pending.

   If you revise an earlier draft, apply the [issue closure check](references/pr-issue-closures.md).
   Before authorized creation from a revised draft, show the user the draft and the comparison with the original.
7. Apply the user's instructions for PR creation.

   - If the user did not request creation, give the user the complete title and body.
     Tell the user that you prepared the requested draft and did not create a PR. Stop after the draft handoff.
   - Create a PR only if the user explicitly requests it and you meet all prerequisites in **Contract**.
     If a prerequisite is missing, follow the failure instructions in **Contract**.

   Before you send the request, record the intended repositories, base/head refs, head revision, title, body, and draft state.
   Record the attempt time and any supported deduplication key.
   After you send the request, follow **Check the result of a creation request**.
   This check also applies after a timeout or a lost receipt.

## Check the result of a creation request

1. On the target platform, find PRs with the recorded base and head repositories and branches.
   Compare the current base and head refs and the head revision with the recorded request.
   For each match, compare the PR identity, title, body, and draft state with the request.
   Record the source and time of each observation.
2. If you find only one candidate and all fields match, give the user the verified PR identity.
   Even if you lost the receipt, this match confirms creation. Follow **Handoff** without another creation request.
3. If fields differ or multiple candidates remain, identify each difference or candidate as unresolved.
   Keep the requested draft state. Without permission, do not change an existing PR to match the request.
4. Retry only if one of these conditions applies.

   - You have proof that no earlier attempt created a PR.
   - The platform gives a documented guarantee against duplicate creation.

   An empty or unavailable search alone cannot show that the platform created no PR.
   Keep the same target, title, body, requested draft state, and existing authority.
   Reuse the recorded deduplication key when the guarantee requires it.

   Use an approved tool that supports the requested draft state.
   For a draft, do not use a tool that can create only PRs ready for review.
   Before you retry, read the current PR state again. After a retry, start again at step 1.
5. If the platform rejected the request, use `BLOCKED` for creation. Give the evidence for the rejection.
   If the result is still unknown, use `ISSUES`. Include the request you sent and the available observations.
   In that case, recommend a read-only search for the matching PR as the next action.
   Do not claim success, failure, or absence of a PR without evidence.

## Handoff

Give the title, body, base, head, revision, and issue or spec.
Include the exact evidence, risks of a merge, requested status, limits, and one next action.
When applicable, include the local evidence limits and the squash credit record.
Give the draft status separately from the creation result.
For creation, use `not requested`, `confirmed`, `rejected`, `blocked before issuance`, or `unverified`.

Before each handoff, apply the [destination check](references/celestials-taste.md#check-the-destination-skill).

- For a stale PR or a request to rewrite an existing PR description, hand off to `update-pr`.
- For all other identified PRs and newly created PRs, hand off to `prepare-pr`.

For either handoff, pass the PR identity, latest head, checks, reviews, findings, and remaining risk.
Do not claim that the destination skill ran.
