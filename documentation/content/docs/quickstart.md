+++
title = "Quickstart: your first workflow."
description = "Install the skills in your project. Give your agent a task and a way to check the result."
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

Use Bun or **Node ≥24.24.0**. The commands below require version {{ <docs.version /> }} on npm. If this version is unavailable, see the [installation options](@/docs/installation.md).

Run one command from the project directory. Select your agent at the prompt. The native CLI copies the skills into the project. It does not add a project dependency.

{{ <docs.terminal label="Install with Bun (pinned to {version_tag})" cmd="bunx {pkg_spec} install" copy="Copy" /> }}

{{ <docs.terminal label="Install with npm (Node ≥24.24.0)" cmd="npx {pkg_spec} install" copy="Copy" /> }}

## Start with the missing piece {#choose}

Ask [`cstacked`](@/skills/cstacked.md) to select a skill, or select a specialist in your host. To run a workflow, the agent needs access to each required skill. For example, [`implement-spec`](@/skills/implement-spec.md) requires [`implement-ticket`](@/skills/implement-ticket.md) even for one ticket at a time.

{{ <docs.terminal label="Clarify a feature request" cmd="Use frame-problem to clarify our request to add team invitations. Define the problem, constraints, and observable success check before proposing a solution." sigil="> " copy="Copy" /> }}

{{ <docs.terminal label="Investigate a test failure or regression" cmd="Use diagnose to investigate this regression. Reproduce it, isolate a discriminating signal, test competing causes, and report what the evidence supports." sigil="> " copy="Copy" /> }}

## Inspect every handoff {#handoff}

Check the result against your request. Before the next [handoff](@/docs/workflows.md#handoff-format), verify the destination skill and the evidence for this revision. If you stop work, ask [`continue-work`](@/skills/continue-work.md) for a dated checkpoint.

{% <docs.callout> %}
Adapt the example prompt to your task. Give the agent your repository, the command that fails, the issue, or the acceptance criteria. Each claim must have current evidence.
{% </docs.callout> %}
