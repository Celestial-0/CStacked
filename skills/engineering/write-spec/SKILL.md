---
name: write-spec
description: >-
  Turns accepted problem framing and evidence into a concise behavioral
  specification. Once intent is settled, use this skill for a chat draft or a
  saved contract.
---

# Write a specification

## Contract

- Trigger: The user or project calls for a specification of an agreed outcome.
- Inputs: Use the accepted framing, evidence, constraints, decisions, open
  questions, and project conventions. For a requested save, identify the destination.
- Output: Give the user a chat draft or a saved specification in the project's format.
  Select observable acceptance checks that cover the risks.

Read [Celestial's taste](references/celestials-taste.md) and the
[specification guide](references/specification.md).

## Check the evidence and decisions

Read the accepted framing. Examine the cited evidence and current project
conventions. Use settled decisions. Keep verified facts, inference,
assumptions, and open questions separate.

Record each research fact with its version and citation. Record the owner's
decision and its source separately from the cited facts.

If a material choice remains open, pause work on the affected contract.
When you have the owner's decision, use it with the cited facts to continue work.
Keep the evidence that still applies.

## Write the contract

1. Give the goal and observable behavior.
2. Record relevant constraints, non-goals, decisions, and risks.
3. Use impact, uncertainty, reversibility, and coordination needs to select the level of detail.
   For a small feature, keep the requirements brief.
4. Write acceptance checks for observable results and relevant failure cases.
5. Include only known commands or direct observations. Identify future checks as planned.
6. Link the evidence that affects scope or acceptance.
7. Follow the project's format. Do not invent a tracker, directory, design,
   owner, decision, or implementation detail.

Make sure that the contract covers every required area.
For each material behavior in the agreed scope, give an observable acceptance check.
Make sure that each check refers to a requirement in that scope.
For changed behavior, identify an observation that shows the difference between the baseline and the intended result.
Keep specification writing and ticket decomposition in separate phases.

## Completion and failure

For PASS, give a spec that a reviewer can compare with the accepted framing.
Include observable checks for the agreed behavior. Keep the scope unchanged.

- For a chat-only result, identify the spec as an unsaved draft.
- For an authorized save, write the spec to the project's established spec location.
  Before you give a PASS result, compare the saved contents with the intended specification.

If the spec is useful but relies on nonblocking assumptions, use ISSUES.
Identify each assumption.

If evidence conflicts or a consequential decision remains open, use BLOCKED.
While a blocking decision remains open, do not claim acceptance. Hold all dependent ticketing.
If there is no safe destination for a requested save, use BLOCKED.
If you cannot show that the saved contents match the intended specification, use BLOCKED.

For BLOCKED, keep the draft. Identify the missing decision, fact, or convention.
Give the name of the next skill (`frame-problem`, `technical-research`, or
`setup-project-workflow`).

Give the acceptance status separately from the result.
Without evidence of acceptance, record the status as pending. For a spec-only request, stop here.

For authorized ticketing, use the specification guide's handoff check.
If acceptance is pending, hold ticketing. Once you have an accepted spec and
authority to create tickets, pass the accepted contents to `create-tickets`.
Include a pointer to the accepted framing and the basis for acceptance.
Include the evidence and local tracker conventions.
