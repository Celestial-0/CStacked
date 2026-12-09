# Framing guide

## Choose depth by risk

A bounded contract is sufficient when the result and scope are clear, the work
fits one session, dependencies are known, reversal is practical, and success can
be checked at an agreed boundary. A clear validation rule or isolated CLI change
often fits. Keep the contract to a few sentences or fields; skip ceremony.

Use a durable brief when uncertainty, cross-component dependencies, multiple
sessions/owners, compatibility, security, persistent data, production impact, or
costly reversal warrants it. Identify the affected owners, states, invariants,
failure modes, and recovery evidence only to the depth relevant to this work.
Follow existing planning and decision conventions. A durable brief frames the
problem; a later specification defines the agreed behavior in implementation
detail. Reuse existing artifacts and settled answers.

## Question frontier

Before each question, check:

1. Is this an environmental fact discoverable from available files, code, command
   definitions, existing records, or authorized inspection? Inspect it instead.
   Record the result and its scope. If access fails, name the missing input and
   ask only for the access or evidence needed to unblock it.
2. Has the user or an accepted project decision already settled it? Cite and reuse
   that decision. Surface a conflict rather than quietly replacing the answer.
3. Can different answers change included work, externally observed behavior,
   compatibility, acceptance, authority, or handling of a material risk? If not,
   remove it from the frontier and make the routine choice yourself.
4. Does an unresolved decision or inspection determine this question's
   applicability or options? Record that prerequisite in the existing notes.
   Keep the question pending until the prerequisite settles. Ask independent
   questions that are currently answerable.
5. Is a reasonable reversible default available within the request? State it
   with its consequence and continue. Otherwise give the smallest useful set of
   options, explain the scope/behavior effect, and request the decision.

After answers or new evidence, recompute the frontier. Ground newly available
options in the settled prerequisites. Retire questions whose branches no longer
apply and note why. Keep independent inspection moving. A short dependency note
is sufficient; no question graph is required. Finish when the contract meets the
completion criteria without an extra confirmation step.

For an identifier migration, the compatibility decision (A) determines whether
an old-to-new mapping policy (B) applies. A retention decision (C) is independent.
Ask A and C first. Keep B pending. If old clients remain supported, ask B with
options grounded in that answer. If support ends, retire B as inapplicable.

Examples: the installed runtime version is an inspection task. Whether an old
client remains supported through a migration may need an owner decision after
reading the compatibility policy. "Which skill should I use?" is not a framing
decision. An unavailable database is blocked evidence, not proof it has no data.
Ask for the intended result when a request such as "make this better" supplies no
resolvable outcome. Keep unrelated independent investigation moving.

## Bounded behavioral contract

Use chat or the target's existing ticket. Include:

```text
Outcome: who observes which change
Current state: verified behavior/source; reported or unverified claims
Scope and constraints: included/excluded behavior, compatibility, authority
Success check: input/action -> expected result; relevant failure/unchanged case
Verification: real boundary, command/observation, prerequisites, UNRUN gaps
Risk and decisions: material risks, chosen defaults, unresolved blockers or none
Next: named skill + contract pointer, or completed framing endpoint
```

For example: "The CLI rejects negative quantities with exit 2 and a readable
error before writing output; zero and positive quantities retain current
behavior. Source inspection identifies the parser and existing CLI checks;
execution is UNRUN. Scope is input validation, with no output format change.
Verify rejection and unchanged valid cases through the real CLI. No unresolved
behavior decision; next `tdd` receives this contract and boundary."
This is a sample contract, not evidence that any CLI was inspected or executed.

## Durable problem brief

Use the established format and record actual pointers. Cover:

- Goal, affected users/systems, desired outcome, and why it matters.
- Current state and evidence: inspected revision/scope, reported facts, verified
  facts, assumptions with consequences, unknowns, and failed access attempts.
- Boundaries and constraints: inclusions, exclusions, dependencies, accepted
  decisions, compatibility, authority limits, and affected ownership.
- Success check: observable behavior, material failure/unchanged cases, real
  verification boundary, prerequisites, planned evidence, and UNRUN checks.
- Risks: material invariants, transitions, failure modes, rollback/recovery or
  migration concerns, and which uncertainties need investigation before design.
- Decisions: settled answers with sources; the remaining question frontier,
  options/effects, recommended defaults, owner/input, and blocking status.
- Result: PASS / ISSUES / BLOCKED, exact saved artifact or unsaved draft, next
  skill and handoff, limits, and one next action.

For ISSUES, name the material claim that remains provisional and the missing evidence.
Link the claim to the agreed outcome, acceptance check, or material risk assessment.
An optional exposure measurement does not lower PASS when those areas are supported.
A requested exposure estimate can remain provisional while an actionable input-validation contract proceeds.
If the missing estimate prevents an actionable contract, use BLOCKED.
Name work that can proceed independently and work that depends on the missing evidence or decision.
Retain rejected options only when their rationale matters to later work. Redact sensitive evidence.
