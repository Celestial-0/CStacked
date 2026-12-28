---
name: implement-ticket
description: >-
  Implements one identified, in-scope, unblocked ticket and verifies the changed
  behavior. Use when a single ready ticket is the authorized unit of work.
---

# Implement one ticket

## Contract

- Trigger: the user asks to implement one identified ticket, or
  `implement-spec` assigns a ticket to a graph worker.
- Inputs: the ticket, its accepted specification or parent scope, the current
  project workspace, and local implementation and verification conventions.
- Output: a scoped change, current-revision evidence, and a handoff with findings
  and remaining work. Standalone work also includes an evidence-backed ticket
  update when local rules permit it.
- Completion: Make sure that the ticket is in scope and unblocked.
  Compare the behavior on the current revision with the acceptance checks.
  Give the changed paths, results, and limits.
- Failure: use BLOCKED if the ticket is missing, out of scope, blocked, or needs
  an unresolved decision. Use ISSUES for incomplete evidence or non-blocking gaps.

Read [Celestial's taste](references/celestials-taste.md) and the
[ticket workflow](references/ticket-workflow.md).

## Implement and verify

1. Inspect the current revision, working-tree changes, project instructions,
   tracker rules, relevant implementation, and existing tests. Preserve unrelated
   work. Read the complete ticket and its specification. Confirm its identity,
   scope, status, acceptance checks, and every blocker against the current tracker.
2. Stop before implementation if the ticket is not identified, in scope, ready,
   and unblocked. Do not infer that a missing or unresolved prerequisite is done.
   Report the evidence gap and name `create-tickets`, `write-spec`, or
   `setup-project-workflow` with the artifact needed to unblock work.
3. State a concise behavioral contract: expected user-visible result, included
   and excluded scope, acceptance checks, and verification. Distinguish required
   behavior from optional structural cleanup. Before editing, use the narrow
   baseline guidance in the ticket checklist when it can improve failure
   attribution. Use `diagnose` first for an existing failure. Pass the report,
   expected behavior, current revision, and reproduction or measurement. Use
   `tdd` for new behavior, passing the behavioral contract, acceptance checks,
   and proposed public seam.
4. Before you add a test, identify its stable public seam. Give the scope and limits of the test.
   For routine work, use the project contract and conventions to select a credible seam.
   Get clarification only if no credible seam exists or uncertainty about the seam or behavior affects the result.
   Without the user's approval, do not add a mock, fake, stub, or mock-only dependency.
   Follow the decision path in the linked checklist.
5. Implement the smallest useful vertical slices. Run focused checks during the
   work, then run the applicable full suite once. Verify the changed behavior on
   the current revision. Report behavior evidence separately from any structural
   cleanup checks. If a check cannot run, state why and what remains unverified.
6. Use the completion rule for your role.
   - When local rules permit a standalone update, use verified facts and the
     project's local status format. Keep the ticket open if acceptance or
     required verification is missing.
   - For graph work, give the current tracker status and worker check results to
     the coordinator. Leave tracker updates to the coordinator.

7. Examine the user's request and the local workflow for a commit instruction.
   - If the user did not request a commit and the workflow does not mandate one, do not commit.
   - For an authorized commit, follow the [commit checks](references/ticket-workflow.md#check-the-proposed-commit).
   - Before you include a commit in the report, make sure that the commit exists.
   - Do not push. Do not merge.
   - Do not claim that another phase ran.

## Handoff

Identify the ticket, its status, scope, changed paths, and any commit.
Give the exact commands and the evidence for the changed behavior.
Give the cleanup evidence separately. Include open decisions, blockers, limits, and one next action.

For one-time verification, give the existing command, expected result, and checked revision.
Run the command once within the authorized scope. Give the actual result and limits.
Keep the procedure unchanged.

Before you load either specialist, apply the [destination check](references/celestials-taste.md#check-the-destination-skill).
Do not claim that an absent skill ran.

- If the user requests a reusable procedure, select `verification-skill`.
- If the user requests a review, select `review-code`. Pass the changed revision, checks, and evidence.
