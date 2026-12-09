# Diagnosis evidence checklist

## Separate report from observation

Record each item independently:

| Item | Evidence |
| --- | --- |
| Reported symptom | Reporter statement, including frequency and impact |
| Expected behavior | Spec, documented contract, known-good behavior, or open question |
| Observed result | Exact output, trace, timing, or visible behavior from this run |
| Environment | Revision, runtime/version, relevant configuration, and input |
| Signal | Smallest command or measurement that distinguishes expected from observed |

Do not fill missing cells with assumptions.

## Intermittent reproduction

Before safe local attempts, set a proportionate attempt or time budget.
Use the reported frequency, reset safety, trial cost, and available time to choose the bound.
Record the bound and its reason before the first attempt.
Keep the revision, runtime, configuration, input, and reset conditions with each result.
Record each trial outcome, including clean trials and errors.
Stop reproduction early when useful evidence answers the current reproduction question.
Retain the failure signal before testing a cause.
Reproduction alone does not establish a cause.

Stop at the bound when evidence remains insufficient.
Report trial count, conditions, and outcomes before requesting more evidence.
Name the next useful capture, exact input, or environment check.
Clean trials alone do not reject the report or establish a fix.
Stop earlier if a reset becomes unsafe or too costly.
Record that reason and the evidence still needed.

## Performance comparisons

When a performance comparison supports a cause or fix claim, retain the baseline
revision, workload, and units. Match runtime/version, build mode, configuration,
and concurrency except for the intended change. State warm/cold cache and
initialization conditions on each side. Correct biased conditions or leave the
comparison unresolved.

Measure the actual work through successful completion, including awaited tasks
and result consumption. Check outputs or effects against an independent
expectation. Retain errors and incomplete work; do not count fast failures as
successful samples.

Set a sample/time budget and practical decision rule before the comparison. Use
bounded paired or interleaved repeats when useful to control warmup or drift.
Balance which side runs first. Report samples and order, each side's sample count,
summary, and spread, such as median and range. Keep a noisy small difference
inconclusive when the protocol cannot resolve the decision. Range overlap alone
does not prove a regression, a fix, or equivalence. A single-run ballpark cannot
confirm a cause or fix. Stop at the bound and state the next evidence needed.

Apply this only to material performance claims. Ordinary bugs need no benchmark
or profiler phase.

## Hypothesis record

For each hypothesis, state:

1. One candidate cause and the evidence that motivated it.
2. A concrete observation that would support it and one that would reject it.
3. The single check performed, with command or measurement and result.
4. Whether the result supports, rejects, or leaves the hypothesis unresolved.

Do not change multiple candidate causes between observations. If the signal is
flaky, preserve trial count, inputs, and outcomes; do not label the issue fixed
based on a passing run alone.

## Diagnosis and repair status

For a diagnosis-only request, finish when evidence supports the cause over relevant alternatives.
Cite the relevant code condition and discriminating trace or observation.
Include the fixture when used.
Label supplied evidence and local observations separately.
State the conclusion's scope and remaining uncertainty.
Report diagnosis complete and repair pending.
Give one next repair action within the user's authority.
Keep the implementation unchanged.
Post-fix checks apply only after an authorized repair.

## After an authorized repair

Tie the fix to the evidenced cause. Preserve the original failing signal as a
regression check when feasible. Re-run it on the current revision, plus focused
checks and the applicable full suite. If a signal cannot be automated, record
the manual steps, observations, and missing ongoing coverage. State what was not
reproduced, measured, or checked; identify the next evidence needed.
