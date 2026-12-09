---
name: write-spec
description: >-
  Turns accepted problem framing and evidence into a concise behavioral
  specification. Use when intent is settled and a durable contract is needed.
---

# Write a specification

## Contract

- Trigger: the desired outcome is settled and needs a reviewable durable
  specification before implementation or ticket breakdown.
- Inputs: accepted problem framing, verified evidence, constraints, decisions,
  unresolved questions, and the project's specification and storage conventions.
- Output: a concise specification in the project's established location and
  format, with observable acceptance checks proportionate to risk.

Read [Celestial's taste](references/celestials-taste.md) and the
[specification guide](references/specification.md).

## Write the contract

1. Read the accepted framing and inspect its cited evidence and current project
   conventions. Reuse settled decisions. Separate verified facts, inference,
   assumptions, and unresolved questions.
2. State the goal and observable behavior. Record relevant constraints,
   non-goals, decisions, and risks. Match detail to impact, uncertainty,
   reversibility, and coordination; do not inflate a small feature into a long
   requirements catalog.
3. Write acceptance checks that describe observable results and meaningful
   failure behavior. Include commands or direct observations only when known;
   mark future checks as planned, not run.
4. Save to the project's established spec location and format. Link evidence
   that affects scope or acceptance. Do not invent a tracker, directory, design,
   owner, decision, or implementation detail.
5. Check that every required contract area is present. Map each material accepted
   behavior to an observable acceptance check. Check that each check traces back
   to accepted scope. For changed behavior, name an observation that distinguishes
   the baseline from the intended result. Keep specification writing separate
   from ticket decomposition.

## Completion and failure

PASS means the spec is saved, reviewable, consistent with accepted framing, and
has observable checks for material accepted behavior without added scope.
PASS alone does not establish acceptance. Name `create-tickets` as the next skill.
Pass the spec contents, accepted framing pointer, acceptance basis or pending status,
evidence, and local tracker conventions. Use the specification guide's handoff check.
A specification-only request can end at the spec.

Use ISSUES when the spec is useful but contains non-blocking assumptions; label
them. Use BLOCKED when evidence conflicts, a consequential decision is
unresolved, or the project has no safe storage convention. Preserve the draft,
identify the exact gap, and name `frame-problem`, `technical-research`, or
`setup-project-workflow` with the missing decision, fact, or convention as its
input. Do not claim acceptance or create tickets while a blocking decision
remains open.
