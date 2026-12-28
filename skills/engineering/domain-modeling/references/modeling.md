# Domain modeling checklist

## Find the source of truth

- Follow project steering and terminology indexes first. Search examples include
  a glossary, `GLOSSARY.md`, `GLOSSARY-MAP` with or without an extension, domain
  docs, context catalogs, and linked product documentation. These are discovery
  examples, not mandatory files. Follow only contexts relevant to the work.
- Inspect decision indexes and relevant accepted records under their local
  names, which may be design notes, RFCs, ADRs, proposals, or another convention.
  Record format, status, naming/numbering, scope, and supersession rules before
  writing. A proposed decision does not override an accepted one.
- Read relevant code and tests plus the public and stored representations of the
  concept. Record revision and representative paths. Trace producers/consumers
  when a name crosses a boundary; avoid treating an internal class name as the
  universal domain definition.
- Record OBSERVED sources, NOT FOUND within a stated search scope, BLOCKED access,
  and CONFLICT between sources. Absence of a root glossary is not absence of
  terminology. An unreadable glossary cannot be replaced by a confident guess.

## Build only the relevant model

For each term, capture:

```text
Term and context: exact local spelling, owner/boundary
Meaning: documented definition and/or observed code usage
Evidence: source pointers and revision; disagreements and confidence limits
Related names: aliases, overloaded meanings, external/stored names
Status: OBSERVED vocabulary or PROPOSED term/definition
Resolution: settled meaning and rationale, or decision/options still open
Durable destination: actual existing entry/record, proposed location, or none needed
```

For the relevant state model, capture:

- Entity or value concept, identity if relevant, and owner of each state.
- States and triggering events; permitted transitions, forbidden transitions,
  preconditions, side effects, and terminal/error behavior relevant to the task.
- Invariants and their scope: entity, transaction, context, or cross-system.
  Identify the enforcing code/constraint and public verification evidence, or
  mark enforcement unverified/proposed. Separate intended rules from current
  implementation so a defect does not silently become an accepted rule.
- Boundary translations, compatibility/persistence implications, and material
  concurrency or recovery concerns. Refer design or proof work to the next
  appropriate phase; naming alone proves no invariant.

## Probe an uncertain change

If a changed definition or invariant remains ambiguous, walk through one concrete
boundary or failure scenario that distinguishes the plausible meanings. Label
invented cases HYPOTHETICAL. Keep settled terminology lookups short; they need no
probe or scenario inventory.

- Identify the state owner and invariant that each meaning would require.
- Check available sources for the scenario's outcome. Separate evidence of current
  behavior from support for the proposed meaning.
- Record the scenario and its evidence-backed resolution with the model. If the
  sources cannot settle it, retain the alternatives and their consequences as an
  unresolved decision. Ask only a material decision under the entrypoint's rule.
  The hypothetical case alone cannot support a settled glossary or decision entry.

HYPOTHETICAL: an order has one shipped line and one cancelled line. One possible
whole-order invariant forbids a cancelled order from containing a shipped line.
A line-level alternative permits cancellation of the unshipped line while the
shipped line stays fulfilled. Check which concept owns cancellation and what
fulfillment or payment obligations remain. Existing whole-order evidence need not
settle the proposed mixed state. Keep that gap explicit; this example establishes
no product behavior or defect.

## Handle overloads and conflicts

When two contexts use "account" differently, record both meanings and translation
points before suggesting a rename. A valid context-local overload can stay. If
one interface combines incompatible meanings, cite the ambiguity and propose
the narrowest distinction with its observable compatibility effects. Inspect
accepted decisions before reopening one; preserve history and surface conflict.
Do not turn a glossary edit into a broad code, schema, or public API migration.

## Record an accepted reversal

- If code conflicts with an accepted decision, record the conflict as evidence of drift.
  Examine the relevant code, tests, and scope of the decision. Show the user the conflict.
  Until the owner approves a change, keep the accepted decision in force.
- For inspection-only work, identify the evidence necessary to resolve the conflict.
  Code alone does not authorize a new or revised ADR.
- If the owner accepts a consequential reversal and authorizes a record, follow
  the project's rules for records and supersession. Record the earlier choice,
  the new choice, and the reason for the change.
- Keep the earlier record and every clause that remains in force. Identify
  which clauses the new decision replaces and which clauses it keeps.
  One changed clause alone does not make the entire record obsolete.

## Save and hand off

- Extend the established glossary entry or mapped context document for settled
   terms. Use the project's decision record for a consequential settled choice,
   not for every new word. Match neighboring names, headings, status, and links.
  Include the settled reason and affected domain boundary in the local format.
  A reader must recover both from the record alone.
- A modeling request can authorize relevant local documentation edits. Inspect
  and preserve existing changes; write only settled, in-scope content. A request
  for analysis alone returns proposed edits. Remote publication needs applicable
  authority. Verify every claimed write and its affected links after editing.
- Save a first settled record when the request authorizes writing and gives a clear destination.
  Read the saved record back. A missing record convention does not require another approval.
  Keep analysis-only requests as drafts, even when they name a possible destination.
- If the destination remains unclear, describe the bounded search and propose a minimal local choice.
  Keep an unsaved draft distinct from a saved record.
  Resolve only the storage or ownership decision needed for the requested result.
  No universal glossary or ADR skeleton is required.
- Return the model, source pointers, decisions, changed entries/records or draft,
  missing/conflicting sources, enforcement/check limits, PASS / ISSUES / BLOCKED,
  and one next action. Name the next skill and actual handoff artifact when more
  work is required. Preserve unresolved alternatives so a later session can act
  without interpreting a proposal as consensus.
