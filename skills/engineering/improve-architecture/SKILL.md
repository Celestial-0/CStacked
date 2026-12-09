---
name: improve-architecture
description: >-
  Surveys codebase evidence for ownership, interface, dependency, failure, or agent
  workflow friction and proposes bounded architecture improvements. Use for a
  codebase-wide improvement survey or delivery of an authorized selected candidate.
---

# Improve architecture from evidence

## Contract

- Trigger: survey structural friction or deliver an identified architecture
  improvement within authorized scope.
- Inputs: target codebase/revision, observed pain or survey goal, local decisions
  and constraints, available verification, and discovery versus change authority.
- Output: an evidence-backed candidate assessment with costs, migration and checks;
  scoped changes and verified impact only when selected work is authorized.
- Completion: inspected coverage and limits are explicit; each recommendation has
  concrete evidence and a bounded outcome. Delivered work has current-revision
  behavior, compatibility, and structural evidence against its accepted scope.
- Failure: use BLOCKED for inaccessible code, an unresolved material decision, or
   no safe way to deliver the requested change. Use ISSUES for partial coverage or
   unverified impact within the accepted scope. A survey finding no justified change
   is a valid result.

Read [Celestial's taste](references/celestials-taste.md) and the
[survey and delivery checklist](references/improvement.md).

## Survey, select, and deliver

1. Inspect current source and working state, project instructions, domain terms,
   decisions, entrypoints, dependency structure, tests, and available failure or
   workflow evidence. State the survey boundary and requested result. Preserve
   unrelated work; read summaries as pointers, not proof.
2. Trace representative real flows across the relevant codebase. Identify concrete
   state/decision ownership, public contracts, dependency direction, failure and
   recovery behavior, and repeated agent navigation/change friction. Cite paths,
   symbols, callers, incidents, or measurements for each finding; mark inference
   and areas not inspected.
3. Propose a small set of bounded candidates only where evidence supports a gain.
   Compare keeping the current shape, a local repair, and a deeper boundary when
   justified. Include expected benefit, affected callers, costs, compatibility,
   migration/rollback, and a checkable success signal. Avoid abstract layers or
   broad cleanups justified only by taste or hypothetical reuse.
4. Separate discovery from delivery. Return the candidate assessment for a survey
   request. For a change request, use the selected scope already authorized; ask
   only if selection or a consequential decision is missing. A survey request or
   recommendation alone grants no authority to refactor the codebase.
5. For selected authorized work, establish a bounded contract and baseline checks,
   then implement coherent slices using project conventions. Keep behavior changes
   distinct from structural movement; make intended contract changes explicit.
   Inspect downstream impact and verify the migration/compatibility assumptions
   before relying on them. Apply the checklist's migration and retirement rules.
   Follow shared authority and test-substitute rules.
6. Rerun public behavior checks and examine the intended structural result on the
   current revision. Record actual versus expected benefit, changed dependencies
   and callers, migration/retirement/recovery evidence, remaining risks, and
   incomplete checks.
   Report a failure or narrow the claim rather than declaring a refactor safe
   because it compiles or looks simpler.

## Handoff

Return survey coverage, findings/candidates with evidence, selected scope and
authority, costs, migration and verification plan, delivered changes if any,
results, revision, limits, and one next action. For an unresolved boundary, name
`codebase-design` with the candidate and evidence; for consequential downstream
uncertainty, name `assess-impact` with the proposed diff and assumptions. Large
selected work can go to `write-spec` with the accepted candidate and decisions.
Check availability before any handoff; do not silently start another phase or
claim unselected work, review, or delivery occurred.
