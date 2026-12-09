---
name: prototype
description: >-
  Runs a disposable experiment to answer one named engineering or design question
  that source inspection and reasoning cannot settle reliably. Use before choosing
  an implementation when an observable result can reduce uncertainty.
---

# Run a bounded prototype

## Contract

- Trigger: one consequential design question remains uncertain after inspection,
  and a narrow experiment can observe evidence that resolves it.
- Inputs: the named question, current problem/design context, target project,
  relevant constraints, and a safe real implementation or environment to inspect.
- Output: isolated disposable experiment, recorded observations and limits,
  explicit delete/preserve outcome, and evidence returned to the owning problem or
  planning artifact.

Read [Celestial's taste](references/celestials-taste.md) and the
[experiment checklist](references/experiment.md).

## Define and run the experiment

1. Read the current brief, design, revision, constraints, project steering, and
   scratch/storage conventions. Name one decision question and why available
   source evidence cannot settle it. If paper evidence is enough, hand off to
   `technical-research` or `codebase-design` instead.
2. Before writing or running anything, define the hypothesis, smallest observable
   experiment, real inputs/implementation, success and failure signals, bounds,
   risks, and exit conditions. Name the exact deletion or preservation condition
   and destination. If these cannot be made safe and checkable, report BLOCKED.
3. Isolate all disposable code and output from production source and normal build
   paths. Follow an existing task-scratch convention; otherwise use a task-owned
   temporary area and record its exact path. Prefer an existing real implementation
   and public seam. If a mock, fake, stub, or mock-only dependency appears
   necessary, explain why, compare it with a real-implementation alternative, and
   ask before adding it. Do not run external, destructive, or production-effect
   commands without the required authority.
4. Run only the defined experiment. Record exact inputs, commands, environment,
   revision, raw observable result, and whether each exit condition passed.
   Separate observations from interpretation. Record the limits of the experiment.
   Verify each observable precondition before interpreting its signal.
   For concurrency, prove overlap at the relevant operation. A serial result is inconclusive for concurrency.
5. Before authorized cleanup, save the smallest authorized rerun recipe or source pointer in the owning artifact.
   Include transient setup needed after scratch removal. If retention or replay is unauthorized or unsafe, report replay as BLOCKED.
   Apply the predeclared exit condition. Delete only task-owned disposable files
   when deletion was selected, and verify their removal. If replay is authorized and safe, check a clean rerun from the handoff.
   Record the result and any remaining replay limit. Preserve code only at the
   pre-agreed non-production destination and label it disposable evidence; never
   promote it into production. Return the result to the originating
   `frame-problem` or `plan-project` artifact. When evidence settles intent, name
   `write-spec` and the accepted problem/design evidence as the next handoff.

## Completion and failure

PASS requires one answered question, isolated experiment, reproducible observed
result, stated limitations, verified exit/deletion or preservation condition, and
a named owning-artifact handoff. After DELETE, PASS also requires a clean rerun from the retained handoff.
Use ISSUES when results are mixed or only narrow
conclusions are supported. Use BLOCKED when no safe real seam, required access,
authorization, or storage condition exists. State the attempted setup, affected
question, retained or removed files, and one next action. A prototype is evidence,
not production behavior or an implementation decision.
