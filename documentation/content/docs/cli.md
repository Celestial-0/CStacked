+++
title = "CLI reference (cstacked@0.0.3)."
description = "List, install, inspect status, restore, and uninstall tracked skill copies with consistent flags and safe backups."
weight = 4

[extra]
slug = "cli"
palette_title = "CLI reference"
palette_sub = "list, install, status, restore, uninstall, --yes, --force safeguards"
palette_search = "cli reference flags status restore uninstall force yes backups"
source = "README.md"
footer_label = "Try interactively"
footer_link_label = "Open CLI Builder"
footer_link_path = "/cli/"
footer_link_icon = "terminal-12"
+++

## Lifecycle commands {#commands}

{{ terminal(label="List all 34 bundled skills without writing files", cmd="bunx cstacked@0.0.3 list", copy="Copy") }}

{{ terminal(label="Install interactively to the current project", cmd="bunx cstacked@0.0.3 install", copy="Copy") }}

{{ terminal(label="Inspect clean, outdated, edited, missing, or unknown copies", cmd="bunx cstacked@0.0.3 status", copy="Copy") }}

{{ terminal(label="Restore a modified or missing tracked skill", cmd="bunx cstacked@0.0.3 restore --skill tdd", copy="Copy") }}

{{ terminal(label="Uninstall tracked skills", cmd="bunx cstacked@0.0.3 uninstall --skill tdd", copy="Copy") }}

## Scope & filter flags {#flags}

| Flag | Applies to | Behavior |
| --- | --- | --- |
| `--global` | install, status, restore, uninstall | Target global user scope instead of current project. |
| `--agent <target>` | install, status, restore, uninstall | Repeat for multiple hosts: `universal`, `codex`, `claude-code`, `opencode`, `cursor`. |
| `--dir <path>` | install, status, restore, uninstall | Use a custom skill destination directory for any agent. |
| `--skill <id>` | install, status, restore, uninstall | Filter by stable skill ID (paths never embed source categories). |
| `--category <name>` | install, status, restore, uninstall | Filter by repository source group: `engineering`, `communication`, or `root`. |

## Overwrite & backup safeguards {#safeguards}

`--yes` accepts non-destructive defaults (such as the default `universal` target) without bypassing overwrite or removal protections. `--force` explicitly authorizes replacing, restoring, or removing protected placements (`edited`, `unknown`, or version downgrades) after writing timestamped backups outside discoverable skill roots. Scope-local manifests live outside discoverable skill directories and leave upstream `skills` lockfiles untouched.
