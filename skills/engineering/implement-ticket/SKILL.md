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
- Completion: the ticket is in scope and unblocked; acceptance behavior is
  verified on the current revision; changed paths, results, and limits are clear.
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
4. Before adding a test, identify its stable public seam and state what it catches
   and misses. Use the project contract and conventions to choose a credible seam
   during routine work. Ask only when the seam or expected behavior is materially
   unsettled or no credible seam exists. Do not add a mock, fake, stub, or
   mock-only dependency without the user's approval; follow the decision path in
   the linked checklist.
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

   Commit only when requested or required by the local workflow. Report a commit
   only if one exists. Do not push, merge, or claim another phase ran.

## Handoff

Return the ticket and scope, changed paths, behavior evidence and exact commands,
separate cleanup evidence, ticket status, commit if any, open decisions, blockers,
limits, and one next action. For one-time verification, pass the existing command,
expected result, and checked revision.
Run the command once within the authorized scope. Return its actual result and limits without procedure edits.
Select `verification-skill` when the user requests a reusable procedure.
Select `review-code` for a requested review. Pass the changed revision, checks, and evidence.
Check destination availability before loading either specialist. Do not claim an absent skill ran.
