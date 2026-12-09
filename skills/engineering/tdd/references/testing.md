# Focused behavior test checklist

## Agree the seam

Write a one-line proposal for each test boundary:

```text
Public interface: <what a caller can exercise>
Observes: <user-visible behavior this check can catch>
Misses: <important behavior outside this check>
```

Use the proposal to choose a seam during routine work. Ask the user only when the
interface or expected behavior is materially unsettled, the choice changes the
result, or no credible seam exists. Prefer the real application, service, CLI,
library API, or persisted user-visible result. Use project terminology and an
independent expected result from the specification or a known example.

## Keep the test useful

- Cover one important behavior at a time with a small, readable input.
- Assert outcomes a user or caller depends on, not private methods, call order,
  internal collaborator calls, or a test-specific object shape.
- Avoid duplicate assertions, oversized fixtures, snapshots that obscure intent,
  and expected values recomputed using the implementation's logic.
- For an absence-only check, ask whether disabling the whole operation would also
  pass. If it would, and positive behavior belongs to the same contract, reuse an
  existing public-boundary check that proves it occurs. Add a focused companion
  only when that coverage is missing. For notifications, no enqueue for an opted-out
  account needs coverage of exactly one enqueue for an opted-in account. Together these
  checks reject both always-enqueue and never-enqueue behavior. Use the next
  vertical slice for missing coverage; no mutation framework is required.
- Before any test double or test-only dependency, ask the user. State its need,
  the real-implementation alternative, and the fidelity and maintenance costs.

## Evidence sequence

Confirm that the tests cover the material accepted behavior. Check each test
against the accepted scope.

Keep existing tests for behavior that already meets the requirement. A new
test for this behavior can pass on its first run. Use an existing test for red
if its assertion fails for the reported defect. A setup failure does not show
the reported defect.

If a test passes unexpectedly, repeat the reported reproduction at the public
interface. Check the input, setup, and assertion against the reproduction.
Confirm that the test fails because of the reported defect before you edit
production code. If you cannot reproduce the defect, report the
verification limit.

Record the red result. Make the smallest production change. Run the same test
again. Record the green result. Refactor only after green. Run the focused
tests again after a refactor. Run the complete applicable suite once at the
end. Record each command, environment, revision, and result. List the tests
that could not run.

If the requested behavior is prose or portable agent instructions with no
deterministic executable helper, use public-file walkthrough cases. Do not add a
mock runtime, fake implementation, or phrase-search test to simulate one.
