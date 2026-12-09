---
name: tdd
description: >-
  Builds or fixes concrete behavior with focused public-boundary tests using a
  red, green, refactor loop. Use for test-first implementation or regression work.
---

# Test-driven development

## Contract

- Trigger: the user asks to work test-first, add behavior tests, or fix a concrete
  behavior with a regression check.
- Inputs: an accepted behavioral requirement, project code and test conventions,
  and current revision. Select a credible stable public test seam from the project
  contract and conventions; ask only when the contract or seam is materially
  unsettled or no credible seam exists.
- Output: a concise behavior contract, focused tests, the minimal behavior change,
  and current-revision verification evidence.
- Completion: each in-scope behavior has a durable public-boundary check; the
  targeted checks pass after the change and applicable cleanup, and the full suite
  has been run once when applicable.
- Failure: use BLOCKED when expected behavior is missing or no credible seam can
  be selected safely. Use ISSUES when the real behavior cannot be executed or
  regression coverage is incomplete; state what evidence is still needed.

Read [Celestial's taste](references/celestials-taste.md) and the
[test workflow](references/testing.md).

## Run the loop

1. Read the project test conventions, relevant code, current revision, and any
   local domain terminology or decisions. State the expected user-visible result
   and its independent source of truth.
2. Name each proposed seam: the public interface under test, what it catches, and
   what it misses. Use the project contract and conventions to choose a credible
   stable seam during routine work. Ask the user only when the interface or
   expected behavior is materially unsettled, the choice changes the result, or
   no credible seam exists; do not test private helpers to avoid making that
   decision.
3. Run the relevant existing tests at the selected seam before you write a test.
   Reuse existing tests that cover the required behavior. If coverage is
   missing, add one test for an observable result. Follow the
   [evidence sequence](references/testing.md#evidence-sequence) before you edit
   production code.
4. Make only the smallest change that passes that test. Run the focused check and
   confirm green. Repeat one vertical slice at a time; do not write a batch of
   imagined tests before learning from the implementation.
5. After behavior is green, refactor only when it improves the implementation
   without changing its contract. Keep refactoring separate from the red/green
   step and rerun focused checks afterward.
6. Ask before introducing any mock, fake, stub, or mock-only infrastructure or
   dependency. Explain why it is needed, the real-implementation alternative,
   and the fidelity and maintenance tradeoff. If approval is not given, use the
   real implementation or stop and report the limitation.
7. Run targeted checks during each slice and the applicable full suite once at
   the end. Verify on the current revision. Keep behavior evidence separate from
   structural cleanup, and report every unrun or inconclusive check.

For natural-language instructions with no deterministic implementation helper,
do not invent a runtime or phrase-search test. Use a representative walkthrough
against the public skill files and label it as expected instruction coverage,
not observed runtime behavior.

## Handoff

Return the behavior contract, agreed seams and limits, test cases, commands and
results, changed behavior, separate cleanup, current revision, remaining risks,
and one next action. For a ticket, name `implement-ticket` and pass the ticket,
acceptance checks, contract, and verification evidence. For a bug without a
ticket, name `diagnose` and pass the original signal, expected behavior, and
current evidence. Include any unresolved seam decision in either handoff.
