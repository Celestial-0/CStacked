+++
title = "Install where you work."
description = "Install all 34 skills or select the skills you need. Choose a project, your user account, or a custom directory."
weight = 2

[extra]
slug = "installation"
palette_title = "Installation guide"
palette_sub = "Native {pkg_spec} CLI or direct installation from GitHub"
palette_search = "install installation bunx npx npm github skills targets universal source checkout adapters implement-spec implement-ticket"
source = "README.md"
footer_label = "Interactive tool"
footer_link_label = "Customize in CLI Builder"
footer_link_path = "/cli/"
footer_link_icon = "terminal-12"
+++

## Requirements & guarantees {#requirements}

For the native CLI, use **Node ≥24.24.0 or Bun**. Version {{ <docs.version /> }} has no runtime dependencies and sends no telemetry. The CLI copies each skill with its local resources. You can clear the `bunx` or `npx` cache after installation.

Use the pinned npm commands after publication of the specified version. Until then, [build the CLI from source](#source) or [install from GitHub](#github). Check that the revision you use includes the files you need.

## Native CStacked CLI (npm) {#native}

Run the command from your project directory. At the prompt, select one or more targets. Press Enter to select `universal`.

{{ <docs.terminal label="Install skills interactively in the current project" cmd="bunx {pkg_spec} install" copy="Copy" /> }}

{{ <docs.terminal label="Install all skills for universal without a prompt" cmd="bunx {pkg_spec} install --yes" copy="Copy" /> }}

{{ <docs.terminal label="Install skills globally for Codex and Claude Code" cmd="bunx {pkg_spec} install --global --agent codex --agent claude-code" copy="Copy" /> }}

{{ <docs.terminal label="Install selected skills in a custom directory" cmd="bunx {pkg_spec} install --skill diagnose --skill tdd --dir ./my-agent/skills" copy="Copy" /> }}

| Value of `--agent` | Default directory |
| --- | --- |
| `universal`, `codex`, `opencode`, `cursor` | `.agents/skills` |
| `claude-code` | `.claude/skills` |

The paths start in your project directory. With `--global`, they start in your home directory. If you set `CLAUDE_CONFIG_DIR`, a global Claude Code installation uses its `skills` subdirectory.

Targets that share a directory use one copy of each skill. To select a custom directory, use `--dir` without `--agent` or `--global`.

## Install skills for a workflow {#workflow}

Use `--skill` once for each skill you need. The `cstacked` router does not install other skills when it selects a [workflow](@/docs/workflows.md).

To use `implement-spec`, the agent needs access to `implement-ticket`, even when it works on one ticket at a time. If you also request a review, make sure the agent can access `review-code`.

{{ <docs.terminal label="Install both required skills for implement-spec" cmd="bunx {pkg_spec} install --skill implement-spec --skill implement-ticket --agent universal" copy="Copy" /> }}

## Build the CLI from source {#source}

In a trusted CStacked checkout, run these commands with Bun.

{% <docs.terminal label="Build the native CLI" copy="Copy"> %}
bun install --frozen-lockfile --ignore-scripts
bun run build
{% </docs.terminal> %}

Then change to the project where you want to install the skills. Replace the runner and package name in a native command with `bun` and the path to the built CLI. This example assumes that your project and the `CStacked` checkout share a parent directory.

{{ <docs.terminal label="Install from a sibling CStacked checkout" cmd="bun ../CStacked/dist/cstacked.mjs install --agent universal" copy="Copy" /> }}

## Direct GitHub route (skills CLI) {#github}

The independent `skills` CLI reads the repository on GitHub. Select the skills and targets at its prompts.

{{ <docs.terminal label="Install CStacked with the skills CLI" cmd="bunx skills add Celestial-0/CStacked" copy="Copy" /> }}

{% <docs.callout> %}
The native `cstacked` CLI and the `skills` CLI keep separate installation records. The files can differ if the two sources use different revisions.
{% </docs.callout> %}

If an untracked copy matches the bundled skill byte for byte, `cstacked install` can record it without rewriting the files. Before you replace or remove a different copy, check its [status and safeguards](@/docs/cli.md#safeguards).

## Host adapters and verification {#adapters}

In `0.0.3`, files under `adapters/` were for reference only. The same rule applies to version {{ <docs.version /> }}. Installation leaves host configuration files unchanged. It installs no hooks and enables no continuing response preferences.

The `merge-pr` skill includes the Codex setting in `agents/openai.yaml`. For Claude Code or OpenCode, follow the [adapter guide](https://github.com/Celestial-0/CStacked/blob/main/adapters/merge-pr-invocation.md) to apply and verify the optional fragment manually. These settings control discovery. They grant no [merge authority](@/docs/principles.md#readiness).

Use the same scope and target flags that you used for installation. `status` checks the files and the native installation record. It cannot confirm how your host loads a skill.

{{ <docs.terminal label="Check all project targets without changing files" cmd="bunx {pkg_spec} status" copy="Copy" /> }}
