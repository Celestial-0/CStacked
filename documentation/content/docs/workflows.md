+++
title = "Compose only necessary phases."
description = "A workflow follows missing evidence from intake through merge readiness without filling stages for ceremony."
weight = 3

[extra]
slug = "workflows"
palette_title = "Compose a workflow"
palette_sub = "Entry points, handoff artifacts, and merge-pr authority gate"
palette_search = "compose workflow routes handoff merge-pr prepare-pr"
source = "skills/cstacked/references/routes.md"
footer_label = "Next guide"
footer_link_label = "Principles & boundaries"
footer_link_path = "/docs/principles/"
footer_link_icon = "arrow-12"
+++

## Choose the entry point {#entry}

| What you have | Start with | Artifact produced |
| --- | --- | --- |
| Unclear outcome or boundaries | [`frame-problem`](@/skills/frame-problem.md) | Problem brief & observable success check |
| Bug or performance regression | [`diagnose`](@/skills/diagnose.md) | Discriminating signal & supported cause |
| Clear, small behavior | [`tdd`](@/skills/tdd.md) | Public-boundary test, minimal change & evidence |
| Accepted specification | [`implement-spec`](@/skills/implement-spec.md) | Integrated changes & ticket verification |
| Branch needing audit | [`review-code`](@/skills/review-code.md) | Separate Intent/Spec and Standards reports |
| PR needing readiness check | [`prepare-pr`](@/skills/prepare-pr.md) | READY, NOT READY, or UNKNOWN verdict |

## Standard handoff contract {#handoff-format}

Multi-phase work names the exact route, artifact sequence, active skill, next handoff input, and authority limit at every boundary:

{% terminal(label="Handoff artifact example (routes.md)", sigil="", copy="Copy") %}
Route: frame-problem -> write-spec -> create-tickets -> implement-spec -> review-code -> prepare-pr
Artifacts: problem brief -> spec -> ticket graph -> verified changes -> findings/gate evidence -> merge-ready PR
Current: frame-problem; input: request and migration evidence
Next: write-spec; input: accepted problem brief and resolved constraints
Limit: delivery ends at merge-ready; merge-pr was not invoked
{% end %}

## Delivery ends at merge readiness {#merge-gate}

`prepare-pr` checks the current revision, CI gates, reviews, and lifecycle policy, then stops before merging, queuing, or enabling auto-merge. `merge-pr` sits outside automatic routing and requires a current direct skill invocation naming one PR. Natural-language requests such as “merge PR #123 now” or “merge when green” never select it.
