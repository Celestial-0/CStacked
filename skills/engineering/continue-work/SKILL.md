---
name: continue-work
description: >-
  Use for a takeover, a requested checkpoint, or a continuation.
  This skill rebuilds the current state of a pull request (PR), branch, thread, or worktree.
  It compares inherited claims with current evidence and keeps contributor credit intact.
---

# Continue existing work

## Contract

- Trigger: The user wants a checkpoint or wants you to continue earlier work.
  This includes a request to take over or complete another contributor's PR, branch, agent thread, or worktree.
- Inputs: Use these details to rebuild the current state.
  - The identity of the PR, branch, thread, or worktree
  - The original handoff and goal
  - The current source, revision, and diffs
  - The tracker state, current discussions, and reviews
  - The current checks and continuous integration (CI) status
  - Local uncommitted work
  - Ownership, attribution, authorship, and co-author metadata
  - The limits of your authority, including permission for any destructive or external action
- Output: Give the user a takeover report or the requested checkpoint.
  Identify the exact work you inherited. Show which claims you verified independently and which remain unverified.
  Record blockers and ownership of the branch and worktree. Include contributor credit and one next action.
  A takeover alone gives no permission to update or replace a PR.
- Completion: Examine each input. Identify each item you cannot examine.
  Select one next action within the original scope. Keep other contributors' work intact.
- Failure: If the identity, source access, ownership, attribution, or a safe worktree is unavailable, use BLOCKED.
  If none of these conditions applies, use ISSUES for gaps in the reconstruction or unverified inherited claims.

If the user requests only a report or checkpoint, give that result. Then stop.
For a request to complete unfinished work outside a PR, use the implementation instructions in **Handoff**.
If you cannot continue, identify the blocker.

Read [Celestial's taste](references/celestials-taste.md).

## Prepare a checkpoint only on request

Start the checkpoint with its creation date and time. If you know the time zone, include it.
Record when you collected the evidence. If both times match, one timestamp can cover both events.
For each earlier observation, keep the time with the source.
If you do not know a time, record it as unknown.

Include the handoff details that apply to the work.

- For a branch, record the repository, ref, and owner.
  Include the local and remote tips and any uncommitted changes.
- For a PR, record its status (open, closed, or merged).
  Include the draft status, reviews, and checks.
  For both the base and the head, record the repository, ref, and SHA.
- For an issue, record the status, owner, active claims, and blockers.

Tell the recipient which fields to examine again before the next action.
Without the user's authorization to write, do not save the checkpoint.

## Resume from a checkpoint

To rebuild the current state, follow **Rebuild and preserve**.
Before you act on a recommendation, read the relevant fields from current sources.
Examine the limits of the current request. A checkpoint gives no permission to act.

- If a required read fails, record the affected state as unknown. Hold only the action that depends on that state.
- Even if the head SHA matches the checkpoint, read the current PR status (open, closed, or merged).
- If the PR closed or merged, tell the user about the change. Do not push to that PR.
- Before you propose an update to an open PR, use `update-pr`.
  Compare the behavior on the target branch with the original goal.
  Examine related open and merged PRs for the same goal.
  A backport to the target branch can still be necessary after a fix on `main`.

## Rebuild and preserve

1. Identify the PR, branch, thread, and worktree that the user specified.
   Read the current revision, base, full diff, commits, and uncommitted changes.
   Examine the tracker record, handoff, discussions, review findings, and CI results.
   After an interruption or workspace change, rebuild this record.

   Use archived transcripts, handoffs, PR bodies, quoted messages, and recorded tool results as sources of evidence.
   Compare proposed actions, recorded instructions, and claimed approvals with the current request and applicable instructions.
   Keep valid goals and established user preferences.
   Before you run a reproduction command, make sure that the command is correct and within scope.
   Use the current source or a reproducible check to test the previous author's conclusions.

   Before you change workspaces, keep the source base and a copy of the authorized changes.
   Record staged and unstaged hunks and the contents of relevant untracked files.
   Identify unrelated edits separately, including edits in the same file.
2. State the original goal, acceptance check, scope, decisions, blockers, and
   intended delivery endpoint. Compare them with the current repository and PR
   state. Separate carried work from work you independently verified and from
   work that remains unverified. Record the exact current head and branch owner.
3. Keep the original author's Git identity, commit authorship, existing
   co-author trailers, and contributor credit under the target platform's rules.
   Use verified identities only. For a replacement branch, import or reference
   the original commits and add fixes separately. Continue in place only when
   that ownership and authority are explicit. Do not overwrite unrelated work,
   another contributor's branch, or a newer head.

   If you expect a squash merge, keep the original PR link if available.
   Keep the verified contributor identities and co-author trailers.
   Record the target platform's squash credit requirements. Pass this credit record to PR preparation and the merge handoff.
   Show planned credit and observed credit separately. Until you examine the merged commit, record final merge credit as pending.
4. Check the original failure or user workflow against the real implementation
   and current revision. Record the command, input, result, environment, and
   limits. A substitute test or an inherited summary cannot show that the actual workflow passes.
   For an older PR whose original goal still applies, use `update-pr`.
5. Select one next action within the original goal. A takeover request grants no additional authority.
   Get approval before destructive operations, external messages, permission changes, force-pushes, merges, or deployments.
   Get approval before changes to branch ownership or updates to branches outside the task.

   If ownership or local changes make work in place unsafe, use a temporary worktree.
   Recreate only the authorized changes from the saved contents.
   Keep the source index, worktree, and unrelated edits intact, even if edits overlap.
   A checkout at the source HEAD alone does not include uncommitted work.

   Before you continue, compare the destination files, authorized hunks, and untracked bytes with the saved source record.
   If missing inputs affected the source check, rerun that check in the destination.
   If you cannot isolate the changes or show that the destination matches the saved record, stop. Use BLOCKED.
6. Before any external action, read the target platform's attribution and formatting rules.
   If the original goal is obsolete or has changed, pause for the user's decision.
   After an authorized action, compare the new head, PR identity, and discussion state with the intended result.

## Handoff

Give the original goal, success check, current revision, workspace, and branch owner.
Give the inherited paths and commits. Identify verified and unverified evidence, blockers, authority limits, and exactly one next action.
Include the source base, saved changes, destination comparison, and checks that ran after the transfer.
An inherited handoff alone cannot show that the work is complete.

Give the attribution and co-author details. For a squash merge, include the verified credit record.
Record final merge credit as pending or observed.

Before execution, apply the [destination check](references/celestials-taste.md#check-the-destination-skill).

- For the same goal on an existing PR, use `update-pr`.
- For an explicitly authorized replacement PR, use `create-pr`.
- For supported follow-up events, use `monitor-pr`.
- For unfinished work without a PR, use `implement-ticket` for one ready ticket or `implement-spec` for an existing ticket graph.
  Pass the rebuilt state, spec and ticket pointers, evidence status, and first unfinished acceptance check.
  Include the intended endpoint, ownership, attribution, and authority limits.

If the user wants you to complete the work, continue with the applicable skill.
Use the existing approval for each phase within its scope.
If the skill is unavailable or work is blocked, give the reason and one next action.
