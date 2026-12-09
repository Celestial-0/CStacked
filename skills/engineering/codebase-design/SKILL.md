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
   behavior, inferred structure, and unresolved facts. Cite paths, symbols, and
   revision; mark access gaps.
4. Identify variation only when it is demonstrated by current implementations,
   callers, supported configurations, or an explicit requirement. Estimate the
   complexity a boundary would hide, the ownership it would clarify, and the
   ongoing costs of another interface, adapter, indirection, or migration.
5. Compare realistic alternatives: preserve the current boundary, make a local
   change, or introduce a specific boundary/adapter when evidence supports it.
   State behavior, ownership, dependencies, failure handling, testability, and
   maintenance consequences for each. For serious changed-interface alternatives,
   use the [caller-flow comparison](references/design.md#caller-flow-comparison).
   Recommend the smallest design that meets the stated constraints. Prefer no new
   abstraction when no meaningful complexity, ownership, or demonstrated variation
   justifies it.
6. Return the design contract, sources, chosen and rejected options, open
   decisions, risks, seam and planned evidence. Do not implement or present a
   proposal as an accepted project decision. Use `prototype` only when an
   observable experiment is needed to settle a named design question; use
   `technical-research` for a missing external fact and `write-spec` when settled
   intent needs a durable specification.

## Completion and failure

PASS requires identified owners and interfaces, traced dependencies, evidenced
variation or its absence, relevant constraints and failure modes, a real test
seam, at least two realistic alternatives where a choice exists, and a bounded
recommendation with maintenance costs. Use ISSUES for a useful design with
nonblocking unknowns. Use BLOCKED when missing code, inaccessible decisions, or an
unresolved consequential requirement prevents a sound choice. Name affected
conclusions, evidence limits, and one next action. A design result is not
implementation or approval to change public behavior.
