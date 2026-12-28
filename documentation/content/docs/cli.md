+++
title = "CLI reference ({pkg_spec})."
description = "List the bundled skills, install a selection, and check the installed copies before you restore or remove them."
weight = 7

[extra]
slug = "cli"
palette_title = "CLI reference"
palette_sub = "list, install, status, restore, uninstall, --yes, --force safeguards"
palette_search = "cli reference flags list install agent dir global skill category status restore uninstall force yes backups manifest edited unknown"
source = "README.md"
footer_label = "Try interactively"
footer_link_label = "Open CLI Builder"
footer_link_path = "/cli/"
footer_link_icon = "terminal-12"
+++

## Lifecycle commands {#commands}

Use the pinned commands after npm publication. To use a local build, follow the [source installation instructions](@/docs/installation.md#source).

{{ <docs.terminal label="List all 34 bundled skills (read-only)" cmd="bunx {pkg_spec} list" copy="Copy" /> }}

{{ <docs.terminal label="Install skills interactively in the current project" cmd="bunx {pkg_spec} install" copy="Copy" /> }}

{{ <docs.terminal label="Check all project targets without changing files" cmd="bunx {pkg_spec} status" copy="Copy" /> }}

**Caution.** Check the target and skill before you change files.
Without `--agent`, `restore` and `uninstall` can affect all agent targets in the current project.
Use the same scope, target, and skill filters for `status` and the command that follows.

{{ <docs.terminal label="Check tdd for the universal target" cmd="bunx {pkg_spec} status --skill tdd --agent universal" copy="Copy" /> }}

`restore` uses the bundled files for missing or edited copies that the native CLI tracks. It cannot restore untracked copies. To update an `outdated` copy, use `install`.

{{ <docs.terminal label="Restore tdd for the universal target" cmd="bunx {pkg_spec} restore --skill tdd --agent universal" copy="Copy" /> }}

`uninstall` can remove an unmodified tracked copy without a prompt. If other tracked targets share the copy, the CLI keeps the files for those targets.
If you approve removal at the prompt or use `--force`, `uninstall` can also remove untracked copies.

{{ <docs.terminal label="Uninstall tdd for the universal target" cmd="bunx {pkg_spec} uninstall --skill tdd --agent universal" copy="Copy" /> }}

## Scope & filter flags {#flags}

Use these flags with `install`, `status`, `restore`, and `uninstall`. The `list` command always shows the full bundle.

| Flag | Effect |
| --- | --- |
| `--global` | Select your user account. The default scope is the current project. |
| `--agent <target>` | Select `universal`, `codex`, `claude-code`, `opencode`, or `cursor`. Repeat the flag for additional targets. |
| `--dir <path>` | Select one custom directory. Omit `--agent` and `--global`. Quote paths that contain spaces. |
| `--skill <id>` | Select a skill by ID. Omit the source category from the ID. |
| `--category <name>` | Select the `engineering`, `communication`, or `root` group. |

You can repeat `--skill` and `--category`. If you combine them, the CLI includes each matching skill once. Without either flag, the command applies to all skills in scope.

{{ <docs.terminal label="Select the three root skills and tdd" cmd="bunx {pkg_spec} install --category root --skill tdd --agent universal" copy="Copy" /> }}

The CLI installs only the skills you select. Check [which skills your workflow needs](@/docs/installation.md#workflow) before you install a subset.

## Overwrite & backup safeguards {#safeguards}

`status` compares each copy with the native installation record and the bundle. A tracked copy can be `clean`, `outdated`, `edited`, or `missing`. An `unknown` copy has no native record.

- `--yes` skips prompts. For `install` without `--agent` or `--dir`, it selects `universal`. It gives no permission to replace or remove protected copies.
- `--force` authorizes protected changes without a prompt. These can include replacing local edits, installing an older version, or removing an untracked copy. Check the selected paths first.

To review protected changes at the prompt, run the command interactively without either flag. The CLI makes a timestamped backup before it replaces or removes protected files. The command output gives the backup path. The native manifest and backups stay outside the skill directories. The CLI leaves `skills` lockfiles unchanged.
