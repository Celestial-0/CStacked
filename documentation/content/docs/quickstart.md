+++
title = "Quickstart: your first workflow."
description = "Install the collection with zero runtime dependencies, pick the skill matching your evidence gap, and hand your agent a concrete task."
weight = 1

[extra]
slug = "quickstart"
palette_title = "Quickstart guide"
palette_sub = "Install CStacked and run your first workflow"
palette_search = "quickstart start install first workflow"
source = "README.md"
footer_label = "Next guide"
footer_link_label = "Installation options"
footer_link_path = "/docs/installation/"
footer_link_icon = "arrow-12"
+++

## Install the collection {#install}

Use Bun, or use npm with **Node ≥24.24.0**. The native CLI defaults to project-local skill copies and prompts for your agent target without adding CStacked to your project dependencies.

{{ terminal(label="Install with Bun (pinned v0.0.3)", cmd="bunx cstacked@0.0.3 install", copy="Copy") }}

{{ terminal(label="Install with npm (Node >=24.24.0)", cmd="npx cstacked@0.0.3 install", copy="Copy") }}

## Start with the missing piece {#choose}

Invoke an individual skill directly or ask `cstacked` to route the request. Your host determines how installed skills are discovered and invoked.

{{ terminal(label="An unclear feature request", cmd="Use frame-problem to clarify our request to add team invitations. Define the problem, constraints, and observable success check before proposing a solution.", sigil="> ", copy="Copy") }}

{{ terminal(label="A failing test or regression", cmd="Use diagnose to investigate this regression. Reproduce it, isolate a discriminating signal, test competing causes, and report what the evidence supports.", sigil="> ", copy="Copy") }}

## Inspect every handoff {#handoff}

Each workflow ends in a concrete artifact: a problem brief, durable specification, ticket graph, verified change, review findings ledger, or readiness verdict. Continue only with the phases your task actually needs.

{% callout() %}
A named example is a starting prompt. Supply your repository, failing command, issue, or acceptance criteria so the agent grounds every claim in live evidence.
{% end %}
