# Project planning checklist

## Choose planning depth

Use a short chat or existing-ticket contract when the outcome is clear, scope is
bounded, dependencies are known, work fits one session, reversal is practical, and
a real verification boundary is available. Include outcome, current evidence,
scope/constraints, success and unchanged/failure cases, check, and open decision
status. This is the `frame-problem` short form, not a durable project plan.

Use a durable plan when multiple sessions/owners, unresolved decisions, cross-
component dependencies, migration, material risk, or evidence gaps change the
execution path. Reuse local planning artifacts and conventions. If no destination
is established, keep an unsaved draft or ask for a needed storage decision; do not
install a universal tracker or directory.

## Keep decisions separate from delivery

Decisions are unresolved choices whose answer changes behavior, scope, ownership,
compatibility, risk handling, or acceptance. Record each with evidence, viable
options, consequences, accountable owner/input, affected tasks, and blocking state.
Record any unresolved decision or inspection that determines a decision's
applicability or options. A short note in the existing plan is sufficient; no
question graph is required. Gather inspectable facts first. Use reasonable
reversible defaults within scope for routine choices. Ask only material questions
without such a default and with settled prerequisites. Keep dependent questions
pending while independent questions and inspections proceed.

For an identity migration, legacy-client support (A) determines which transition
policy (B) applies. Retention (C) is independent. Ask A and C first. If support
continues, ask B with options grounded in that answer. If support ends, retire B
as inapplicable and note why. Recompute affected delivery dependencies from the
actual answer. Finish the plan when its completion criteria are met; no extra
confirmation is required.

Delivery tasks produce bounded artifacts or observable outcomes. Record each
task's local identifier if it exists, output, owner if known, acceptance evidence,
verification, dependencies, and blocked-by decisions. A plan can group delivery
work without creating tracker tickets. Apply the project's dependency/status
syntax only when updating its real tracker is part of the request.

## Dependencies, evidence, and frontier

- Draw only evidenced ordering constraints. Distinguish tasks that can proceed
  independently from those blocked by a decision, source, permission, or prior
  artifact. Cite the source of each dependency.
- Track evidence gaps as questions or investigations with the affected conclusion,
  accessible sources, owner, and next safe action. Mark unrun checks UNRUN.
- A task is READY only when its inputs, prerequisites, blocking decisions,
  authority, and verification boundary are available. Present the ready frontier
  with one recommended next action. If it is empty, name the smallest blocker and
  preserve independent ready work.
- Rebuild the map when revision, accepted decisions, dependencies, or evidence
  changes. Recompute which questions are answerable and which tasks are ready.
  Retire inapplicable branches and note why. Preserve completed evidence and
  revalidate it against the current state.

## Resume decisions that gate work

For each accepted decision that gates work, record the acceptance source beside the decision.
Identify the accepting authority and date or revision from that source.
Record the applicable records, systems, phases, and any accepted exception.
Name the affected tasks and acceptance evidence. Keep unavailable source or scope evidence explicit.

On resume, compare the recorded acceptance source and scope with current evidence.
Check the current source's authority, effective date, scope, and exception rules.
If the sources conflict or their scopes cannot be reconciled, reopen only the affected decision.
Hold its dependent tasks. Recheck affected acceptance evidence. Preserve unaffected decisions, completed evidence, and ready work.
Ask the accountable owner only after accessible evidence cannot resolve the conflict.
Retain a decision without another confirmation when supported scopes or an accepted exception reconcile the sources.

A saved 30-day identity-record decision can conflict with a current 90-day policy of unclear scope.
Keep retention-dependent tasks blocked until the source and scope conflict is resolved.
Continue an independent schema inventory when its prerequisites are satisfied.
If the policy applies only to security audit logs, retain the accepted 30-day identity-record decision.

## Assess the requested outcome

A completed migration map can still leave the requested safe execution path BLOCKED.
If every route needs the data owner to identify the system of record, name that decision.
Ask which system is the system of record for these records during this migration.
Keep independent ready tasks available. A supported safe route with only optional evidence missing permits ISSUES.
For a map-only request, assess the map's acceptance checks and report execution blockers separately.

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
Next action + input artifact:
Status, saved pointer or unsaved draft, limits:
Handoff: write-spec + accepted brief (then create-tickets + accepted spec),
         or create-tickets + existing accepted spec
```

`plan-project` resolves an execution path. `write-spec` converts settled intent
into a reviewable behavioral contract; `create-tickets` decomposes that accepted
specification into dependency-linked implementation work. Keep those artifacts
and decisions distinct from this plan.
