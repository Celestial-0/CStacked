+++
title = "Install where you work."
description = "Two independent installation routes producing the exact same 34 self-contained Agent Skills."
weight = 2

[extra]
slug = "installation"
palette_title = "Installation guide"
palette_sub = "Native cstacked@0.0.3 CLI & direct GitHub skills route"
palette_search = "installation bunx npx github skills targets universal"
source = "README.md"
footer_label = "Interactive tool"
footer_link_label = "Customize in CLI Builder"
footer_link_path = "/cli/"
footer_link_icon = "terminal-12"
+++

## Requirements & guarantees {#requirements}

The native CLI requires **Node ≥24.24.0 or Bun**. Version `0.0.3` ships with zero runtime dependencies, sends zero telemetry, and keeps every installed skill self-contained even after ephemeral `bunx`/`npx` caches are cleared.

## Native CStacked CLI (npm) {#native}

{{ terminal(label="Interactive project install", cmd="bunx cstacked@0.0.3 install", copy="Copy") }}

{{ terminal(label="Non-interactive universal project install", cmd="bunx cstacked@0.0.3 install --yes", copy="Copy") }}

{{ terminal(label="Global install for Codex and Claude Code", cmd="bunx cstacked@0.0.3 install --global --agent codex --agent claude-code", copy="Copy") }}

{{ terminal(label="Install selected skills to a custom directory", cmd="bunx cstacked@0.0.3 install --skill diagnose --skill tdd --dir ./my-agent/skills", copy="Copy") }}

| Target flag | Host destination |
| --- | --- |
| `universal` | Universal Agent Skills directory (`.agents/skills`) |
| `codex` | Codex |
| `claude-code` | Claude Code |
| `opencode` | OpenCode |
| `cursor` | Cursor |

## Direct GitHub route (skills CLI) {#github}

If your team uses the official `skills` CLI ecosystem, install directly from GitHub:

{{ terminal(label="Independent GitHub route", cmd="bunx skills add Celestial-0/CStacked", copy="Copy") }}

{% callout() %}
Native `cstacked` and `skills add Celestial-0/CStacked` are independent writers that produce identical skill trees without sharing lockfiles or metadata. Unmodified external trees can be adopted without rewriting disk; modified external copies are reported as `edited` or `unknown` and protected unless explicitly confirmed or forced.
{% end %}

## Reference-only adapters & verification {#adapters}

In `0.0.3`, files under `adapters/` are reference-only documentation. Installing CStacked never mutates host configuration files, installs hooks, or auto-enables continuing response modes.

{{ terminal(label="Check installation status without writing files", cmd="bunx cstacked@0.0.3 status", copy="Copy") }}
