---
name: implement-spec
description: >-
  Executes an accepted specification through its existing dependency-linked
  ticket graph. Use when implementation spans multiple tickets or sessions.
---

# Implement a specification

## Contract

- Trigger: the user authorizes implementation of an accepted specification and
  its existing ticket graph.
- Inputs: the specification, current tracker or ticket files, project workspace,
  local standards, and verification conventions.
- Output: integrated scoped changes, evidence-backed ticket updates, per-ticket
  handoffs, and a final verification and remaining-work report.
- Completion: the authorized graph work is complete or has stopped at a named
  blocker; each completed ticket has current-revision evidence and a traceable
  handoff.
- Failure: use BLOCKED for invalid or unavailable scope, unresolved dependencies,
  or missing decisions. Use ISSUES for incomplete checks or remaining work that
  does not prevent the next safe action.

Read [Celestial's taste](references/celestials-taste.md) and the
[graph execution guide](references/graph-execution.md).

## Execute the graph

1. Inspect the current workspace and revision. Read the full accepted spec,
   tracker conventions, all relevant tickets, and their current statuses. Check
   the graph with an available deterministic validator; treat it as a structural
   check, not a scope or quality decision. Record the current integration revision
   or authorized working snapshot. Preserve unrelated changes.
2. When you resume the graph, follow the recovery steps in the graph execution
   guide before you build the ready frontier. Build the ready frontier from
   tracker state and current integrated evidence. A ticket is ready for
   implementation only when it is in scope and every blocker meets local rules.
   Use the guide to distinguish verified integration from deferred administrative
   closure. List ready tickets, blocked tickets, dependency edges, and their
   evidence. Do not implement blocked work or revise the accepted spec to make the
   graph appear ready.
3. Decide execution mode from actual overlap and isolation. Keep one-ticket work
   serial. Run multiple ready tickets concurrently only when their writes are
   independent, each has a clear verification boundary, and separate worktrees
   are available and safe. Otherwise serialize. Never invent an orchestration or
   worktree API; if reliable isolation is unavailable, use a serial sequence.
4. Assign scope tracking, integration, final verification, and graph ticket
   completion to one coordinator. Ask the user to make consequential decisions.
   Use `implement-ticket` in the graph worker role for each implementation
   assignment, including during serial work. Identify this role in the assignment.
   Give the worker the ticket, parent spec, current state, local conventions,
   and agreed verification seams. Supply the integration baseline and
   prerequisite evidence. Before editing, each worker must verify its actual
   checkout against that baseline. Each worker must confirm the required
   prerequisite contents.
   Follow the guide's safe recovery path on mismatch. If the skill is not
   available, verify its public entrypoint before handing off; report BLOCKED
   rather than claiming it ran when no usable instructions are available.
5. Preserve a handoff for every ticket: ticket ID and scope, branch/worktree,
   expected baseline, verified starting state and prerequisites, resulting
   revision, commit if any, exact checks and results, status, blockers, and limits.
   Rebuild context and inspect current files when a worker, worktree, or session
   returns; summaries are pointers, not proof.
6. Integrate only authorized changes. Resolve conflicts against the accepted spec
   and current code. Inspect the integrated diff. Follow the graph ticket
   completion steps in the guide for each integrated change. Run the applicable
   full suite once after the final integration. Stop at the user's authorized
   endpoint; do not infer permission to push, merge, deploy, or perform another
   consequential action.

## Handoff

Return the graph and ready frontier, execution mode and why it is safe, ticket
handoffs, integrated revision, commands and results, incomplete tickets,
uncertainty, authority limits, and one next action.
For one-time verification, pass the existing command, expected result, and
integrated revision.
Run the command once within the authorized scope. Return its actual result and limits without procedure edits.
Select `verification-skill` when the user requests a reusable procedure.
Select `review-code` for a requested review. Pass the integrated revision, spec, tickets, and evidence.
Check destination availability before loading either specialist. Do not claim an absent skill ran.
