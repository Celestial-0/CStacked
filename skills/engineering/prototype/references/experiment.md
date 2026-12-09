# Prototype experiment checklist

## Experiment card

Complete before creating files or running a command:

```text
Owning problem/plan and exact pointer:
One named decision question:
Why inspection/reasoning cannot settle it:
Hypothesis and competing outcomes:
Smallest observable experiment:
Real implementation, input, environment, and public seam:
Success/failure signal and bounded sample:
Observable precondition and evidence required to interpret that signal:
Performance decision only: conditions, completion check, repeat budget/order, decision rule:
Risks, side effects, permissions, and stop condition:
Isolation path; production paths excluded:
Exit condition: DELETE exact task-owned files, or PRESERVE at exact non-production path
Authorized rerun recipe/source destination; clean rerun check after DELETE:
Evidence returned to owning artifact:
```

Reject experiments with no observable signal, unbounded scope, or unclear cleanup.
Do not use a disposable experiment to conceal a required change to production.

## Observable preconditions

- Name each condition that makes the signal distinguish the competing outcomes.
  Record direct evidence that the condition held. Otherwise, keep the affected conclusion inconclusive.
- For cache refresh, show the second request entering the same key's refresh path while the first upstream load remains pending.
  Use deterministic synchronization and the real implementation's normal interfaces when available.
  Record key, event order, pending state, and load count before releasing the first load.
  A serial control can also report one load. That result is inconclusive for concurrency.

## Comparative performance

Use this section when timing, throughput, or resource use drives the decision.

- State each revision, workload, runtime/version, build mode, configuration, and
  concurrency. Use equivalent conditions apart from the intended change. State
  warm/cold cache and initialization conditions for each side. Correct a mismatch
  before comparing, or report its effect as an evidence gap.
- Measure the actual work through successful completion, including awaited tasks
  and result consumption. Verify outputs or effects against an independent
  expectation. A fast rejection or incomplete operation is not a speedup. Retain
  failed and incomplete results separately from successful samples.
- Before running, set a sample/time budget and practical decision rule. Use bounded
  paired or interleaved repeats when useful to control warmup or drift. Balance
  which side runs first. Choose the count for the question and cost; a requested
  single run is a labeled ballpark and cannot select a winner.
- Report each side's sample count, units, summary, and spread, such as median and
  range. Retain samples and run order. Keep small noisy differences inconclusive
  when the chosen protocol cannot resolve the practical decision. Range overlap
  alone proves neither a difference nor its absence. Stop at the declared bound.

## Isolation and evidence

- Inspect the target's scratch convention and current work first. Keep experiments
  outside production source/build paths. Record the task-owned paths explicitly.
- Use a real implementation or a safe external boundary. If a mock, fake, stub,
  or substitute dependency appears necessary, explain why, compare the real
  implementation, and ask before adding it. A prototype is not permission to add
  mock-only infrastructure.
- Capture revision, exact input and command, relevant environment/version,
  observed output, and exit status. Preserve raw evidence needed to reproduce the
  result without recording secrets. Distinguish observation from inference.
- Stop at the defined sample and condition. A negative or inconclusive result is
  useful evidence when the experiment was valid; do not expand it silently.
- Before authorized DELETE, save the smallest authorized rerun recipe or stable source pointer in the owning artifact.
  Include required transient setup, revision or content identity, inputs, commands, environment, and expected raw signal.
  A command that needs deleted untracked code is not a rerun recipe.
  Preserve only material covered by retention authority. Exclude secrets and existing user work from cleanup.
  If no authorized recipe or source can survive cleanup, report replay as BLOCKED. Complete the agreed cleanup.
- For DELETE, remove only the recorded task-owned paths and verify absence. For
  PRESERVE, retain only at the agreed non-production path, label it disposable,
  state who owns follow-up, and give a review/deletion condition.
- After DELETE, check that replay is authorized and safe. Use only the retained handoff and its authorized source pointers.
  Recreate transient setup in a new task-owned path. Verify that the removed experiment is absent.
  Record the command, observed result, and remaining replay limits. Apply the authorized exit condition to the recreated setup.
- Update the originating problem or project plan with the result, limits, and
  changed decision status. Hand to `write-spec` only after intent is accepted;
  implementation requires a separate ready artifact and decision.

## Result

```text
Question and owning artifact:
Experiment path and revision:
Inputs/command/environment:
Observed result (raw signal):
Observable precondition evidence, including overlap when required:
Interpretation and supported scope:
Uncertainty and failure coverage:
Exit condition and cleanup/preservation evidence:
Retained rerun recipe/source; clean rerun after removal; remaining replay limits:
Decision status and next skill + input artifact:
```
