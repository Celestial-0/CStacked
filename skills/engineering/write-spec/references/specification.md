# Specification guide

## Contract areas

Use these headings by default, with short content under each:

```markdown
## Goal
## Behavior
## Constraints
## Non-goals
## Decisions
## Risks
## Acceptance checks
```

The project may use different names or a different document shape. Follow its
established convention and preserve the same meaning. State `None identified`
when a section has no applicable items instead of leaving it ambiguous. A
validator may accept another heading set when the caller configures its local
rules.

## Proportionate detail

- For a small, reversible change, keep each area brief. Name the outcome,
  visible behavior, relevant constraint, excluded behavior, settled choice, real
  risk, and a check someone can perform.
- For high-impact or hard-to-reverse work, cover affected users and systems,
  compatibility, data/state invariants, failure and recovery behavior, authority,
  migration or rollout constraints, and measurable acceptance evidence where
  they apply.
- Keep implementation choices only when accepted or required by a constraint.
  Put alternatives and unresolved decisions in the problem framing until they
  are settled.
- Do not turn acceptance checks into an implementation plan or ticket list.
  Say what must be observed; leave task boundaries and dependency edges to
  `create-tickets`.

## Acceptance coverage

Check both directions: material accepted behavior to observable checks, then
checks back to accepted scope. Include relevant success, failure, cancellation,
and unchanged cases already in the framing. One check can cover several behaviors.
For small work, a short cross-check is enough. No new table, identifier scheme,
story inventory, or approval phase is required.

Record each independently known expected result and its basis with the acceptance check.
Carry both into ticket checks during decomposition.
Use accepted inputs or contract evidence for the expectation.
Agreement between outputs from the same service does not establish correctness.
For two known selected records, expect count `2` and both records at the chosen path.
A preview and service response that both report `1` fail that count check.

For changed behavior, name what would distinguish the baseline from the intended
result. For example, a post-write summary cannot establish a required preview
before writing. State the observable ordering and file state instead. Preserved
refactor invariants can already pass. Use inspected baseline evidence when
available. Label an unverified baseline and keep unrun checks planned. Spec writing
does not require running implementation tests.

## Evidence and uncertainty

Attach the source or artifact for decision-relevant facts. Label inference and
assumptions. Keep an unresolved decision visible with its consequence and next
owner/input. Do not turn missing evidence into a requirement or claim a planned
check has already passed.

## Accepted contract at handoff

Identify the saved spec contents with a retrievable snapshot or a revision that identifies those contents.
A content digest must point to retrievable contents. A path alone does not identify a version.
Include relevant working changes when HEAD does not identify the saved contents.
Pass the accepted framing pointer and the source and scope of acceptance.
Use an existing user instruction or accepted project decision as the acceptance basis when it covers this contract.
Accepted framing alone does not establish acceptance of an unresolved spec choice.
Mark a reviewable draft as pending when no acceptance basis exists.

Before ticketing, compare current spec contents with the identified accepted contents.
Inspect differences for changes to behavior, scope, constraints, decisions, or acceptance checks.
For a material change, use the retrievable accepted version or hold affected decomposition and report the mismatch.
Preserve intervening edits. Do not treat changed contents at the same path as accepted without a basis.
If acceptance still covers the current contract, proceed with authorized ticketing without another approval round.
Record any harmless content difference and why the existing acceptance still applies.
