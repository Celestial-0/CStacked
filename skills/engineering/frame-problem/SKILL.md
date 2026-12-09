---
name: frame-problem
description: >-
  Defines an engineering outcome, current state, constraints, success check,
  risks, and consequential open decisions. Use for unclear requests or changed
  scope; produces a short behavioral contract for bounded work or a durable
  problem brief for larger, risky, or ambiguous work.
---

# Frame the problem

## Contract

- Trigger: intent, boundaries, or success are unclear, or new evidence changes
  the agreed problem. Reuse a current accepted contract instead of reframing it.
- Inputs: the request, target/artifact, existing briefs or tickets, and available
  constraints and evidence. A missing required input is a gap, not a default fact.
- Output: a concise behavioral contract or durable problem brief, with evidence,
  risk, unresolved decisions, and one next skill/artifact or a framing endpoint.

Read [Celestial's taste](references/celestials-taste.md). Use the
[framing guide](references/framing.md) for risk checks, the question frontier,
and the two output forms.

## Establish the contract

1. Inspect the request, current workspace/revision, relevant steering, code,
   tests, tracker context, and accepted decisions. Reuse current intake/setup
   evidence. Establish what happens now and which evidence supports it; retain
   reported behavior, assumptions, and unknowns separately from verified facts.
   Gather inspectable environmental facts yourself before considering questions.
2. State the desired outcome and who or what observes it. Separate the requested
   result from a suggested solution. Establish included and excluded behavior,
   compatibility and authority limits, dependencies, and constraints from actual
   sources. Label inferred constraints and proposed defaults. Preserve settled
   decisions unless new evidence requires reopening a specific one.
3. Define an observable success check at a credible public boundary. Include
   relevant failure behavior and unchanged behavior. Identify the command or
   direct observation, prerequisites, expected signal, and missing coverage.
   A planned check is UNRUN until executed; framing does not verify a future fix.
4. Match depth to uncertainty, impact, reversibility, and coordination. For a
   clear, bounded change with a credible check, write a short behavioral contract
   in chat or the existing ticket. For larger, high-risk, multi-session, or still
   ambiguous work, use the project's durable problem-brief location and format.
   Include material state/invariant, migration, security, data, or operational
   risks when relevant. A tiny diff can still require the deeper path.
5. Build the question frontier: only unresolved decisions whose answers change
   scope, behavior, constraints, authority, risk handling, or the success check.
   For each, state its effect, available evidence, viable options, and a suggested
   default if one is safe. Resolve inspectable facts through tools; record blocked
   access instead of asking the user to repeat accessible evidence. Use reasonable
   reversible defaults within scope. Track any decision or inspection that
   determines a question's applicability or options. Ask only consequential
   questions whose prerequisites are settled and that have no safe default.
   Batch currently answerable questions. Recompute the frontier after answers or
   new evidence. Retire inapplicable branches and update the brief. Continue
   independent inspection.
6. Deliver the contract with resolved decisions, explicit assumptions, remaining
   risks and blockers, and evidence pointers. Use local terminology and existing
   source-of-truth conventions; create no parallel spec/ticket system. A request
   to frame work does not authorize implementation or consequential operations.
   If storage is unknown, keep the draft in chat and identify the storage gap;
   do not claim the durable brief was saved.
7. Name the next skill and its input artifact. Use `domain-modeling` when terms
   or invariants block agreement; `technical-research` for a missing technical
   fact; `tdd` or `diagnose` for ready bounded work; `plan-project` for an uncertain
   larger path; or `write-spec` for settled intent needing a specification.
   A framing-only request can end at the brief. Verify the destination through a
   host loader or readable installed/source `SKILL.md`. If unavailable, preserve
   the artifact and report that next phase BLOCKED without claiming execution.

## Completion and failure

PASS requires an evidence-backed current state, explicit outcome and boundaries,
constraints, a credible success check, proportional risk coverage, resolved
blocking decisions, and an endpoint or named handoff. Verify the durable write
when that output is required. PASS means framing is complete, not implementation.
Use ISSUES when a nonblocking unknown leaves a named material claim provisional.
Link that claim to the agreed outcome, acceptance check, or material risk assessment.
Keep PASS when unknowns affect none of those areas and all completion requirements hold.
Use BLOCKED when a required source, outcome decision, permission, storage location,
or verification input prevents an actionable contract. Preserve unresolved
decisions and attempted inspections, state which work can proceed independently,
and give one next action. Never present an unanswered decision as agreement or
claim completion of a blocked brief or downstream phase.
