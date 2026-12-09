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
   effective date, and authority. Preserve unresolved disagreement; do not pick a
   convenient source silently.
5. Return the findings, bounded recommendation and alternatives, decision impact,
   search coverage and limits, and one next skill plus its input artifact. Save to
   the project's existing research convention only when the request requires a
   durable artifact. Research ends at evidence and recommendation; implementation
   needs a separate decision and handoff.

## Completion and failure

PASS requires an answer tied to the exact question, version/context evidence,
direct citations for decision-relevant claims, distinct facts and inference,
search coverage, limitations, and a bounded recommendation or reason none is
supported. Use ISSUES when evidence is partial or sources conflict without
blocking useful conclusions. Use BLOCKED when source access or missing context
prevents a decision-relevant answer. Name the affected conclusion and one next
action. Never claim exhaustive or current coverage beyond the recorded search;
never implement as a side effect of research.
