---
name: domain-modeling
description: >-
  Resolves domain vocabulary, overloaded terms, states, and invariants using
  project terminology sources and relevant code. Use when naming or behavior
  crosses conflicting meanings, or when durable terminology or domain decisions
  need to be recorded in the project's existing conventions.
---

# Model the domain

## Contract

- Trigger: terms, states, invariants, or context boundaries are unclear or
  conflicting, or the user requests a durable terminology/decision update.
- Inputs: target project, concept or behavior in scope, available problem brief,
  and relevant domain sources. Discover their actual locations before proposing.
- Output: an evidence-backed term/state model, observed/proposed distinctions,
  resolved or open conflicts, authorized durable updates, and the next artifact.

Read [Celestial's taste](references/celestials-taste.md). Use the
[modeling checklist](references/modeling.md) for discovery, term/state fields,
and durable-record checks.

## Reconcile meaning before naming

1. Confirm scope, current revision, and applicable steering. Locate the project's
   terminology source or index. Inspect a glossary or GLOSSARY-MAP if present and
   follow its pointers into each relevant context; names and extensions vary.
   Also inspect relevant decisions, domain docs, and accepted records. Search
   bounded alternate locations before reporting NOT FOUND; inaccessible sources
   remain BLOCKED. Reuse a current conventions map when available.
2. Read representative code, public interfaces, schemas, tests, and persisted or
   emitted names for the concept before proposing terminology. Trace enough of
   the affected behavior to identify owners and boundaries. Cite actual sources;
   tests or code alone may reveal current behavior without proving intended
   meaning. Inspect both sides of a cross-context translation.
3. Build a small model using observed vocabulary first. Record each term's
   definition, context, source, aliases/overloads, and evidence state. Distinguish
   documented meaning from observed code usage; label every new name or changed
   definition PROPOSED until resolved. Identify conflicting uses without choosing
   a winner silently. Different bounded contexts may legitimately keep the same
   word with different meanings; make translations explicit.
4. Identify relevant entities/value concepts, state ownership, allowed and
   forbidden transitions, and invariants. State the scope in which each must
   hold, which code/test supports it, and whether it is observed, intended, or
   proposed. Mark enforcement and verification gaps. Choose detail from the
   actual behavior and risk; a naming question need not invent a new architecture.
5. Resolve ambiguity using source precedence, accepted decisions, and the current
   goal. If a changed definition or invariant remains ambiguous, use the
   [single hypothetical probe](references/modeling.md#probe-an-uncertain-change).
   Gather inspectable facts yourself. Ask only decisions whose answers
   change meaning, behavior, ownership, or compatibility and lack a safe default.
   For an unresolved conflict, retain both sources and the effect of each option.
   Treat persistent/API names and migrations as separate compatibility work;
   terminology agreement alone authorizes no code/schema rename.
6. Record settled terminology in the project's existing source of truth and
   settled consequential decisions in its established record format, naming,
   status, and scope. Reuse an existing entry or context map; preserve decision
   history. Include the settled reason and affected domain boundary in that format.
   Write only when the request covers the update and read it back.
   Save a first record when the request authorizes it and the destination is clear.
   This rule also applies when no record convention exists. Keep analysis-only work
   as an explicit draft. If storage remains unclear, propose the smallest local
   location and resolve only the storage decision needed for the requested result.
   Do not impose a root glossary, ADR directory, numbering scheme, or tracker.
7. Report observed terms, proposals, states/invariants, resolved and open
   conflicts, actual writes or unsaved drafts, evidence gaps, and the next
   artifact. Resume the caller's skill with this model when ready; otherwise use
   `frame-problem` for unsettled behavior or `write-spec` for settled larger work.
   A terminology-only request can end at the verified update/report. At handoff,
   verify the destination through a host loader or readable installed/source
   `SKILL.md`. An unavailable destination blocks that phase, not completed
   independent modeling.

## Completion and failure

PASS requires inspection of relevant terminology sources and code, an explicit
observed/proposed distinction, scoped states/invariants and overloads (or evidence
that none are relevant), resolved blocking conflicts, and a named endpoint or
next artifact. Required durable updates must be saved in the established source
and read back before reporting completion. Use ISSUES for a useful provisional
model with nonblocking gaps or proposed terms awaiting acceptance. Use BLOCKED
when missing code, inaccessible sources, conflicting authority, a material
meaning decision, or required storage prevents the requested result. State
search/access limits, affected conclusions, what remains unwritten or unverified,
and one next action. Never claim consensus, persistence, or enforcement from a
proposal or an unrun check.
