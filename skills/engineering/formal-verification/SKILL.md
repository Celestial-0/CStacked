---
name: formal-verification
description: >-
  Models and checks high-consequence invariants or state spaces when explicit
  reasoning adds assurance beyond ordinary tests. Use for consequential concurrency,
  state-machine, parser, safety, or similar correctness properties.
---

# Check a consequential invariant

## Contract

- Trigger: a consequential property needs explicit modeling, exhaustive bounded
  checking, or proof; ordinary changes continue with proportionate behavior tests.
- Inputs: the harm and property, actual source/revision, system boundary and
  assumptions, available checker/library/tool, and scope/authority for artifacts.
- Output: a property and assumption ledger, original-trigger reachability,
  model/source correspondence, runnable checks when available, results or
  counterexamples, and precise limits.
- Completion: every claim states its method, checked scope/bounds, assumptions,
  tool/version and source evidence, trigger reachability, result, and
  implementation correspondence.
  Missing execution or proof remains explicit; completion is not a proof claim.
- Failure: use BLOCKED when the property, code, or required checker/access is
  missing. Use ISSUES for counterexamples, inconclusive checks, or a bounded/manual
  assessment that cannot establish the requested assurance.

Read [Celestial's taste](references/celestials-taste.md) and the
[modeling and evidence checklist](references/checking.md).

## Bound, check, and interpret

1. Read the target code, current revision, requirements, local terminology,
   invariants, tests, and existing verification tooling. State the property and
   harm in plain language. Explain why explicit checking adds useful assurance.
   If ordinary tests suffice, say so and use `tdd` with the behavior contract and
   public seam if available; do not force a formal-method project.
2. Define the boundary, state/input domains, transitions, assumptions, excluded
   behavior, and desired strength of assurance. Distinguish safety from progress
   properties and state any scheduling/fairness assumptions. Resolve material
   ambiguities before interpreting results.
   Report trigger reachability under the original assumptions and bounds. State
   reachable, unreachable within those bounds, or unverified. Give a witness for
   reachable. Give evidence for unreachable.
3. Select an available method suited to the question and confirm its actual tool,
   version, invocation, documentation/source, and semantics. Map every modeled
   operation and property to implementation evidence. For a separate model, trace
   concrete initialization and each in-scope property-affecting path back into the model.
   Record the transition, exclusion, or unresolved mapping for each path.
   For a direct source check, identify the checked paths and excluded behavior.
   Record abstractions, bounds, atomicity, and
   unsupported behavior before running a check.
4. Execute the scoped check when authorized and available; retain commands,
   configuration, output, and model/source identity. Examine counterexamples in
   implementation terms and distinguish model mistakes from possible real defects.
   When a relevant counterexample claims to describe implementation behavior and a
   safe, runnable public seam exists, replay its mapped actions at that seam. Record
   the model/source version, each mapping, expected result, observed result, and
   disposition. Keep an unavailable replay, an impossible model step, and an
   observed implementation defect separate. Keep the original failing trace; never
   weaken a required property to obtain green.
5. Assess whether the check can detect a relevant violation using an existing
   negative case or, when authorized, an isolated owned variant. Record the exact
   configuration and changes. A variant failure shows that the variant violates
   the property. It does not show that the trigger is reachable in the original
   check. Keep both results separate. Rerun the original check after a variant.
   Report missing sensitivity evidence; do not alter the user's working code or
   invent a checker result to demonstrate rigor. Do not add a new replay harness,
   use production access, or edit product code only to make a counterexample
   runnable. If a model step cannot occur, classify it as impossible or a model
   error when the concrete precondition is known; otherwise report the replay as
   unavailable or unresolved. An abstract trace is never a reproduced product bug
   by itself.
6. Reconcile results with the actual implementation and list remaining assumptions
   and limits. If no suitable checker/library/tool is available, report the
   limitation and offer explicitly bounded manual reasoning or tests against real
   code. Neither is a machine-checked proof. Recheck changed models or code before
   advancing their last-verified revision.

## Handoff

Return the property/harm, model or source paths, assumptions, correspondence,
tool/source evidence, exact commands/results, counterexamples, bounds, cleanup,
current revision, and one next action. A confirmed implementation failure can go
to `diagnose` with the trace and expected invariant; a source or contract gap stays
blocked with its required evidence. Check destination availability. Do not claim
whole-system correctness, unbounded proof, or a later review/delivery phase.
