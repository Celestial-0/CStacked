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
- Output: a local-convention plan that separates open decisions from delivery
  tasks, maps dependencies and evidence gaps, and identifies a ready frontier.

Read [Celestial's taste](references/celestials-taste.md) and the
[planning checklist](references/planning.md).

## Build the execution map

1. Inspect the target, current revision and changes, steering, brief, accepted
   decisions, existing plan/spec/tickets, tracker rules, owners, and relevant
   verification definitions. Reuse current setup evidence; use
   `setup-project-workflow` when unknown conventions block planning. Follow local
   names, storage, and status rules. On resume, revalidate decisions that gate work
   with the planning checklist. Hold only affected tasks.
   Preserve unaffected decisions, completed evidence, and ready work.
2. Test whether the task is clear, bounded, one-session, and independently
   verifiable. If so, skip a durable plan and return a short behavioral contract
   and verification check consistent with `frame-problem`. Do not create a plan
   merely to fill a workflow sequence.
3. For larger work, restate the goal and success evidence. List unresolved
   decisions separately from delivery tasks. For each decision, state options,
   evidence, consequence, owner, and what tasks it blocks. For each accepted decision
   that gates work, record its acceptance source and applicable scope. Record any decision or
   inspection that determines its applicability or options. For each task, state
   outcome, owner if known, acceptance evidence, prerequisites, dependencies, and
   verification. Do not count an unanswered decision as a task dependency resolved.
4. Map task dependencies and evidence gaps. Record source, affected conclusion,
   and work that can proceed safely in parallel or independently. Use the planning
   checklist to select currently answerable material questions. Keep assumptions
   explicit; do not invent owners, estimates, approvals, or tracker states.
5. Identify the ready frontier: tasks whose prerequisites and blocking decisions
   are resolved and whose evidence/authority boundary is clear. Give one
   recommended next action and its input artifact. If no task is ready, name the
   smallest decision or evidence item that unlocks work. Recompute question and
   task frontiers after answers or new evidence. Retire inapplicable branches and
   continue independent inspection.
6. Save only in the project's established planning location when durable planning
   is requested and authorized. Otherwise return a draft with its proposed
   destination clearly labeled. This plan is not a specification or ticket graph:
   once intent is settled, hand off to `write-spec` with the accepted brief,
   decisions, and evidence to produce a reviewable specification; after that spec
   is accepted, hand off to `create-tickets` with it to produce dependency-linked
   tickets. If an accepted spec already exists and only decomposition is missing,
   name `create-tickets` directly with that spec.

## Completion and failure

Assess completion against the requested planning outcome. Report map completion separately from that outcome.
Use BLOCKED when a required source, owner decision, storage, authority, or goal gap prevents that outcome.
BLOCKED takes precedence even when the map is complete or independent tasks are ready.
PASS requires a goal, success evidence, separate decisions and tasks, explicit dependencies, and evidence gaps.
Give a ready frontier with one next action.
Verify any required durable write. Use ISSUES for a useful plan with a safe path and nonblocking gaps.
A map-only request can PASS when the map meets its acceptance checks.
Keep its execution blockers explicit. State affected conclusions, independent ready work, and one next action.
A plan does not settle decisions, authorize delivery, or claim downstream artifacts.
