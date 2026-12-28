---
name: technical-research
description: >-
  Resolves an engineering question from version-matched primary sources. Use when
  a technical fact, API contract, compatibility rule, or platform behavior could
  change a design or implementation decision.
---

# Research an engineering question

## Contract

- Trigger: a decision depends on a technical fact that needs source verification.
- Inputs: the exact question, target project/context, relevant versions or
  platform, and the decision the answer may affect.
- Output: cited findings, source facts separated from inference and uncertainty,
  a bounded recommendation, search coverage, limitations, and a named handoff.

Read [Celestial's taste](references/celestials-taste.md) and the
[research checklist](references/research.md).

## Resolve the question

1. State the exact question and what decision it affects. Inspect project manifests,
   lockfiles, source, configuration, and prior decisions for versions and context
   before asking. If a consequential version or environment remains unknown,
   bound the answer to explicit alternatives or request that input.
2. Search official, version-matched primary sources first: product/API docs,
   standards, release notes, and source code at the relevant release or commit.
   Use secondary sources only to locate primary evidence or explain a source gap.
   Record the source version/date, retrieval date, and the searches or source areas
   actually checked.
3. Attach a direct citation to each decision-relevant source claim. Prefer a
   versioned documentation page, section, release, or source permalink that
   supports the precise claim. Do not use a search-result snippet as evidence.
4. Separate SOURCE FACTS from INFERENCE, ASSUMPTIONS, UNCERTAINTY, and CONFLICTS.
   Compare conflicting primary sources by product version, scope, publication or
   effective date, and authority. Identify any unresolved disagreement.
   If you select one source over another, give the reason.
5. If a verified fact leaves a material product choice open, follow the
   [owner decision steps](references/research.md#carry-evidence-across-an-owner-decision).
   Hold only the work that depends on the choice. Continue independent work
   within your authority.

## Research report

1. Give the findings and their effect on the decision.
2. Identify the alternatives.
3. If the evidence supports a recommendation, give the recommendation and its limits.
   If it does not, give the reason.
4. Give the scope and limits of the search.
5. Identify one next skill and its input artifact.
6. Save the report only if the request calls for a written record outside chat.
   For that record, follow the project's research conventions.

Research ends with the report. Implementation is a separate phase with its own decision and handoff.

## Completion and failure

For PASS, give a direct answer with evidence for the relevant version and context.
Include a direct citation for each claim that affects the decision.
Identify facts and inferences separately. Include the search coverage and limits.
Give a recommendation within scope or explain why the evidence supports no recommendation.

If partial evidence or conflicting sources still permit useful conclusions, use ISSUES.
If limited source access or missing context prevents a decision-relevant answer,
use BLOCKED.
Identify the affected conclusion and one next action.

Claim exhaustive or current coverage only if the search record supports that claim.
Do not implement changes as part of research.
