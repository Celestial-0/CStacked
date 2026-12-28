# Project planning checklist

## Choose planning depth

The `frame-problem` short form applies when all of these conditions hold.

- The outcome is clear and the scope is bounded.
- You know the dependencies.
- The work fits one session.
- Reversal is practical.
- A real verification boundary is available.

For the short form, give the contract in chat or in an existing ticket.
Give the outcome, current evidence, scope, and constraints.
Include the success cases, failure cases, and behavior that must stay unchanged.
Give the verification check and the status of open decisions.

If any of these factors changes the execution path, use a durable plan.

- Multiple sessions or owners
- Unresolved decisions
- Dependencies across components
- Migration, material risk, or evidence gaps

Use the existing planning records and local conventions.
If the project has no established destination, keep an unsaved draft.
If a storage decision is necessary, get the destination from the user.
Do not install a universal tracker or directory.

## Keep decisions separate from delivery

Decisions are unresolved choices whose answer changes behavior, scope, ownership,
compatibility, risk handling, or acceptance. Record each with evidence, viable
options, consequences, accountable owner/input, affected tasks, and blocking state.
Record any unresolved decision or inspection that determines a decision's
applicability or options. A short note in the existing plan is sufficient.
A separate graph of questions is optional.

First, examine the available evidence. For routine choices, use reasonable, reversible defaults within scope.
Get a decision only if the choice is material, no such default exists, and all prerequisites are clear.
Keep dependent questions open. Continue independent inspections and questions.

For an identity migration, legacy-client support (A) determines which transition
policy (B) applies. Retention (C) is independent. Start with questions A and C.

- If support continues, use the answer to A to select the options for B. Then get the owner's decision on B.
- If support ends, retire B. Record why B no longer applies.

Use the actual answer to update the affected delivery dependencies.
When the plan meets the completion criteria, no further confirmation is necessary.

Delivery tasks produce bounded artifacts or observable outcomes.
For each task, record the output, acceptance evidence, verification, dependencies, and decisions that block the task.
If available, include the local identifier and owner.
A plan can group delivery work without new tracker tickets.
The project's syntax for dependencies and status applies only to requested updates to the actual tracker.

## Dependencies, evidence, and frontier

- Draw only evidenced ordering constraints. Distinguish tasks that can proceed
  independently from those blocked by a decision, source, permission, or prior
  artifact. Cite the source of each dependency.
- Track evidence gaps as questions or investigations with the affected conclusion,
  accessible sources, owner, and next safe action. Mark unrun checks UNRUN.
- A task is `READY` only when all three conditions hold.
  - The required inputs, evidence, authority, and verification boundary are available.
  - The task meets all prerequisites.
  - Each blocking decision has an answer.
- If the revision, accepted decisions, dependencies, or evidence change, rebuild the map.
  Identify the questions you can answer and the tasks that are ready.
  Retire branches that no longer apply. Record why each branch no longer applies.
  Keep the evidence from completed work. Make sure that the evidence still applies.

## Check the child tickets

1. For each parent, use the tracker's authoritative child list or the project's local map and child files.
2. In the tracker, follow each page link or cursor until the tracker shows the end of the list.
3. For a local map, examine every child entry.
4. If a page or record is missing, continue with all accessible records.
5. Make sure that each child belongs to the parent. A project search can include unrelated tickets.
6. Under local rules, examine each child's current status, every blocker, and any active claim.
7. Do not include closed tickets or tickets with active claims in the ready list.
8. If a blocker or claim has an unknown status, keep the affected child off the ready list.
9. Give the source, the pages or entries you examined, and any missing evidence.
10. If coverage is incomplete, include only the work that the available evidence shows is `READY`.
    Even if the list is empty, the missing records can contain ready work.

## Check the remaining scope

An empty ready list does not prove that discovery is complete.

1. Compare the agreed goal and success checks with the brief, map, decisions, and current evidence.
2. Include uncertainties within scope that have no ticket.
3. Do not include unrelated possibilities.
4. Use the available records to answer as many open questions as possible.
5. For each remaining gap, identify any effects on behavior, scope, safety, or acceptance.
6. Identify gaps in coverage, active claims, and pending dependencies.

For each material gap, identify the affected work and the smallest missing input.
Keep dependent work BLOCKED. Continue independent inspection within scope.

- If a question has unresolved prerequisites, defer the question.
- If the owner of a necessary rule is unknown, find out who can confirm the rule.
- After each answer, update the ready list.
- Without authorization, do not create tickets.

If coverage is complete and no material uncertainty remains, tell the user that discovery is complete.
Identify unfinished work separately.
If no work remains in scope, stop. Do not add work.

For example, the billing inventory can close while the approval rule for manual adjustments is still unknown.
If migration safety depends on the rule, find out from the user who can confirm it.

For a map-only request, a map that records the gap can PASS. The safe migration path stays BLOCKED.

## Resume decisions that gate work

For each accepted decision that gates work, record the acceptance source beside the decision.
Identify the accepting authority and date or revision from that source.
Record the applicable records, systems, phases, and any accepted exception.
Name the affected tasks and acceptance evidence. Keep unavailable source or scope evidence explicit.

On resume, compare the recorded acceptance source and scope with current evidence.
Check the current source's authority, effective date, scope, and exception rules.

If the sources conflict or you cannot reconcile their scopes, reopen only the affected decision.
Hold the tasks that depend on that decision. Examine the affected acceptance evidence again.
Keep unaffected decisions, evidence from completed work, and ready work.
If accessible evidence cannot resolve the conflict, get a decision from the accountable owner.
If the applicable scopes or an accepted exception resolve the conflict, keep the decision without another confirmation.

A saved 30-day identity-record decision can conflict with a current 90-day policy of unclear scope.
Until you resolve the conflict over sources and scope, keep retention-dependent tasks blocked.
If the independent schema inventory meets all prerequisites, continue the inventory.
If the policy applies only to security audit logs, keep the accepted 30-day limit for identity records.

## Assess the requested outcome

A completed migration map can still leave the requested safe execution path BLOCKED.
If every route depends on the same decision, identify that decision.
For example, get the data owner's decision about which system is authoritative during the migration.
Keep independent ready tasks available. If the route is safe and only optional evidence is missing, use ISSUES.

For a map-only request, compare the map with its acceptance checks.
Identify execution blockers separately.

## Plan artifact

```text
Goal and observable success:
Target, revision, local conventions, and sources:
Accepted gating decisions: decision / acceptance source / authority / date or revision / applicable scope / affected tasks and evidence:
Other accepted decisions and constraints:
Open decisions: evidence / options / owner / applicability / prerequisites / affected tasks / blocker:
Delivery tasks: output / owner / acceptance / verification / dependencies:
Evidence gaps and independent work:
Ready frontier:
Next action and input artifact, or reason no work remains:
Status, saved pointer or unsaved draft, limits:
```

A plan alone cannot settle decisions or authorize delivery.

- If the user requests only a plan, stop after you give the result.
- If the user requests a spec and intent is settled, pass the accepted brief, decisions, and evidence to `write-spec`.
- If you have an accepted spec and authorization to create tickets, send the spec directly to `create-tickets`.
