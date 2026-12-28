---
name: codebase-design
description: >-
  Chooses or evaluates a code boundary, interface, ownership model, or seam from
  evidence in an existing codebase. Use when an engineering change needs a design
  choice rather than implementation alone.
---

# Design from the codebase

## Contract

- Trigger: a module boundary, public interface, ownership rule, dependency, or
  verification seam needs a reasoned design choice.
- Inputs: the target project and requested behavior, relevant constraints,
  available code, and any current problem or decision record.
- Output: an evidence-backed design contract with owners, interfaces, dependency
  direction, demonstrated variation, risks, alternatives, maintenance cost, and a
  verification seam.

Read [Celestial's taste](references/celestials-taste.md) and the
[design checklist](references/design.md).

## Trace the current design

1. Confirm target, revision, scope, steering, and existing changes. Read relevant
   specifications, decisions, terminology, and prior evidence. Keep unrelated work
   untouched. If the target or required source is unavailable, state the limit.
2. Trace the behavior through real entrypoints, callers, implementations, data or
   state owners, and consumers. Inspect public interfaces, dependency direction,
   tests, command definitions, and error paths. Use names as search clues, not as
   proof of ownership or architecture.
3. Record evidence for each affected owner, interface, dependency, constraint,
   failure mode, and stable test seam. Separate observed behavior from intended
   behavior, inferred structure, and unresolved facts. Give the paths, symbols,
   and revision. Identify gaps in access.
4. Identify variation only when current implementations, callers, supported configurations, or an explicit requirement show it.
   For each proposed boundary, give an estimate of the complexity it can hide.
   Identify which responsibilities the boundary assigns to each owner.
   Include a maintenance cost estimate for each additional interface, adapter, level of indirection, or migration.
5. Compare the current boundary with a local change.
   If the evidence supports a new boundary or adapter, include that option.
   State behavior, ownership, dependencies, failure handling, testability, and
   maintenance consequences for each. For serious changed-interface alternatives,
   use the [caller-flow comparison](references/design.md#caller-flow-comparison).
   Recommend the smallest design that meets the stated constraints. Prefer no new
   abstraction when no meaningful complexity, ownership, or demonstrated variation
   justifies it.
6. Return the design contract, sources, chosen and rejected options, open
   decisions, risks, verification seam, and planned evidence. Do not implement
   the proposal. Do not claim that the project accepted the proposal.

   - For a missing external fact, use `technical-research`.
   - For a written specification of the agreed behavior, use `write-spec`.
   - If an experiment is necessary for a design decision, include a brief in the design contract.
     Record the question, revision, evidence gap, constraints, and observable success check.
     Before you pass the brief to `prototype`, apply the
     [destination check](references/celestials-taste.md#check-the-destination-skill).

## Completion and failure

For PASS, identify the owners and interfaces. Show their dependencies.
Give evidence of variation or its absence. Include relevant constraints, failure modes, and a real test seam.

If a choice exists, compare at least two realistic options.
Recommend an option within scope. Give its maintenance costs.

If missing code, inaccessible decisions, or an unresolved requirement prevents a sound choice, use BLOCKED.
For a useful design with nonblocking unknowns, use ISSUES.
Identify the affected conclusions, evidence limits, and one next action.
A design alone neither implements the change nor authorizes changes to public behavior.
