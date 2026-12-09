# Codebase design checklist

## Evidence map

For each changed behavior, trace actual producers, callers, owners, and consumers.
Record:

- Target revision and relevant paths, symbols, tests, decisions, and requirements.
- Data/state owner and the boundary responsible for its invariants and failures.
- Public interface: inputs, outputs, effects, errors, compatibility, and callers.
- Dependencies and their direction; note cycles or hidden knowledge only when
  observed in the trace.
- Constraints, failure modes, and recovery behavior relevant to the choice.
- Existing tests and a stable public seam that can observe the required behavior.
- OBSERVED facts, INFERRED structure, PROPOSED behavior, and BLOCKED sources.

## Variation and boundary test

Before adding a boundary, cite the actual variants or requirement that it handles.
Ask what complexity moves behind it, who owns it, and which callers become simpler
or safer. If there is no meaningful hidden complexity, clarified ownership, or
demonstrated variation, prefer a local change or the existing boundary.

Compare the smallest credible alternatives, including keeping the current shape.
For each, assess:

| Concern | Evidence and consequence |
| --- | --- |
| Behavior and compatibility | Observable changes, retained cases, migration needs |
| Ownership | State, invariant, and failure owner before and after |
| Dependencies | Call direction, required collaborators, affected consumers |
| Variation | Actual cases handled now; unsupported hypothetical cases excluded |
| Failure modes | Errors, retries, recovery, and degraded behavior |
| Verification | Existing or proposed public boundary and regression evidence |
| Maintenance | Indirection, adapter upkeep, concepts, coordination, and migration cost |

## Caller-flow comparison

For each serious alternative that changes an interface:

1. Show a compact signature or protocol sketch. Include the inputs, results,
   effects, and errors needed to assess the choice. Label proposed behavior.
2. Trace one representative caller flow through that interface. Ground it in an
   inspected call site and cite its path, symbol, and revision. Show relevant
   operation ordering and a failure or partial-failure path. Name the owner of
   recovery when only part of the operation completes.
   Inspect a second real caller when different ordering, compatibility, ownership,
   or recovery duties could change the recommendation.
3. State the obligations left with the caller. Include relevant invariants,
   sequencing, configuration, and performance constraints.
4. Identify which caller coordination moves behind the boundary. Explain why the
   proposed owner can enforce it. Use the flow to justify the ownership and
   complexity claims in the comparison.

Keep unchanged interfaces as source pointers. Keep detail proportionate to the
decision; a full implementation or exhaustive caller inventory is not required.
If caller evidence is unavailable, mark the gap and limit affected conclusions.
Compare only credible alternatives. Retaining the current boundary is valid.

## Design contract

```text
Question and scope:
Target revision and evidence:
Current owners and interfaces:
Dependencies and demonstrated variation:
Constraints, failures, and verification seam:
Options: current shape / local change / evidence-backed boundary
Changed-interface sketches, caller flows, and remaining obligations (when relevant):
Recommendation and evidence:
Maintenance and compatibility cost:
Open decisions and limits:
Next skill + input artifact:
```

Use project-local names and record formats. Keep a proposed design distinct from
an accepted decision. Point to `prototype` only when a defined experiment can
resolve a decision that source inspection and comparison cannot settle.
