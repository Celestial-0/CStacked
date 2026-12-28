---
name: plan-project
description: >-
  Maps a large, uncertain, or multi-session engineering effort into decisions,
  dependent delivery work, evidence gaps, and a ready next action. Use when framing
  alone cannot establish a safe execution path.
---

# Plan a project

## Contract

- Trigger: work spans sessions, owners, components, or unresolved choices, or its
  dependencies and evidence gaps make the next safe action unclear.
- Inputs: the goal and current problem brief, target project, relevant artifacts,
  owners, constraints, decisions, and available tracker/planning conventions.
- Output: a plan that follows local conventions and separates open decisions from
  delivery tasks. The plan shows dependencies, evidence gaps, and which tasks are ready.

Read [Celestial's taste](references/celestials-taste.md) and the
[planning checklist](references/planning.md).

## Build the execution map

1. Examine the target project, current revision, and changes.
   - Read the project instructions, brief, and accepted decisions.
   - Examine the existing plan, spec, and tickets.
   - Identify the tracker rules, owners, and applicable verification procedures.
   - Use current setup evidence.
   - If unknown conventions block planning, use `setup-project-workflow`.
   - Follow local rules for names, storage, and status.
   - On resume, use the planning checklist to revalidate decisions that gate work.
     Hold only the affected tasks. Keep unaffected decisions, existing evidence, and ready work.
2. Examine all the conditions for the short form in [Choose planning depth](references/planning.md#choose-planning-depth).
   If the short form applies, give only the `frame-problem` behavioral contract and verification check.
   A workflow step alone does not justify a durable plan.
3. For larger work, restate the goal and success evidence.
   - Record unresolved decisions separately from delivery tasks.
   - For each decision, give the options, evidence, consequences, owner, and blocked tasks.
   - For each accepted decision that gates work, record the acceptance source and applicable scope.
   - Record any decision or inspection that determines whether a decision applies or which options are available.
   - For each task, give the outcome, owner if known, acceptance evidence, prerequisites, dependencies, and verification.
   - Until a blocking decision has an answer, keep the dependency open.
4. Map task dependencies and evidence gaps.
   - Record each source, the affected conclusion, and work that can continue safely in parallel or independently.
   - Use the planning checklist to identify which material questions have all their prerequisites.
   - Identify all assumptions. Do not invent owners, estimates, approvals, or tracker states.
5. Before you give the list of ready tasks, [examine the child tickets](references/planning.md#check-the-child-tickets) for each existing parent.
   - Include every available task that meets the `READY` criteria.
   - If coverage is incomplete, identify the conclusions that remain open.
   - If no task or ticket is ready, [examine the remaining scope](references/planning.md#check-the-remaining-scope).
   - If no question is ready, do the same check.
   - Always examine the remaining scope before you close discovery.
   - After each answer or change in evidence, identify the questions you can answer and the tasks you can start.
   - Retire branches that no longer apply.
   - Continue independent inspection.
6. If the user requests only an assessment, stop after you give the result.
7. For a plan, use the [plan artifact](references/planning.md#plan-artifact).
   - If the user requests and authorizes storage, save the plan only in the project's established planning location.
     Compare the saved plan with the intended contents.
   - Otherwise, identify the plan as an unsaved draft. If known, include the proposed destination.

## Completion and failure

Compare the result with the user's goal, even if the map is complete.

- If a missing source, owner decision, storage, authority, or goal prevents the requested outcome, use BLOCKED.
  A complete map or independent ready work does not change that status.
- A map-only request can PASS when the map covers the goal, success evidence, decisions, tasks, dependencies, and evidence gaps.
- If a useful plan offers a safe path and only nonblocking gaps remain, use ISSUES.

Give one list of execution blockers and one list of ready work. Include both lists even if they are empty.
Identify the conclusions that each gap affects.
If work remains, recommend one next action with its input artifact.
