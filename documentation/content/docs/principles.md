+++
title = "Principles & authority boundaries."
description = "Celestial’s taste gives the skills shared defaults. Your request sets the scope. The agent follows your project rules and checks the current evidence."
weight = 5

[extra]
slug = "principles"
palette_title = "Principles & boundaries"
palette_sub = "Trusted skills, current evidence, and permission to act"
palette_search = "principles boundaries authority evidence trusted source snapshot commit co-author trailers issue closures merge adapters preferences"
source = "README.md"
footer_label = "Legal & attribution"
footer_link_label = "License & attribution"
footer_link_path = "/docs/license/"
footer_link_icon = "arrow-12"
+++

## Portable Agent Skills format {#portable}

Each skill includes its own references and `NOTICE.md` attribution. You can use the skills without a specific model, provider, hook, or tool API.

Before a [workflow handoff](@/docs/workflows.md#handoff-format), the agent verifies the skill ID and collection. It uses trusted host metadata, a trusted manifest, or a known checkout. If two skills have the same name, the agent selects the verified copy from your chosen installation.

If the agent cannot identify or access that copy, it reports `BLOCKED` for that phase. It keeps the input for the handoff and continues independent work within your request.

## Evidence before certainty {#evidence}

The agent records the command or observation, environment, result, and limits of each check. It identifies checks that did not run. A diagnosis distinguishes observed failures from possible causes. A review reports findings about intent and project standards separately.

For a repository check, the agent records the base revision, `HEAD`, scope, and exclusions. A commit identifies the snapshot only if all relevant inputs match it. Otherwise, the snapshot also covers staged and unstaged edits, relevant untracked files, tests, and fixtures.

Before the agent uses a result again, it compares the current inputs with that snapshot. For example, a change to a test fixture can invalidate a result even when `HEAD` stays the same. The agent repeats the affected checks within the scope of your request.

## Actions stay inside task authority {#authority}

- Project discovery leaves files unchanged. For requested setup edits, the agent follows the project links to the saved instructions. A second setup run must leave the files unchanged.
- A review gives you findings. Fixes require a request that covers them.
- `implement-ticket` commits only if you request a commit or the project workflow requires one. The agent checks the entire proposed diff and compares it with the actual commit. Unrelated edits keep their contents and staging state, even in the same file.
- A draft description or comment stays local until you authorize publication. A branch push, an edit to a pull request (PR) description, and a [merge](#readiness) each require separate permission.

## Check PR descriptions {#pr-descriptions}

When you revise a draft or an existing PR description, the agent compares each proposal with the original. It uses the rules for the tracker, repository, and target branch. For example, suppose `Closes #42` closes the issue on merge into `main`. Changing the text to `See #42` keeps the reference but can leave the issue open.

The comparison lists lost, new, and unknown issue closures. It also flags changes to directives that have no effect on the target branch. If a required rule is unknown, you can still get a local draft. Publication waits for the missing evidence and your approval of the text for that PR.

Before publishing a rewrite, the agent checks the live description, base, head, and closure rules again. If any input changed, the agent preserves concurrent edits and repeats the comparison.

For a squash merge, the handoff keeps the original PR link when available, verified contributor identities, and co-author trailers (`Co-authored-by`). Final credit stays pending until the agent checks the merged commit.

## Readiness vs merging {#readiness}

Automatic routing stops at `prepare-pr`. A `READY` result gives no permission to merge. You must invoke `merge-pr` directly for one PR. The agent checks the current PR and all required conditions again before a merge. See the [merge-pr invocation adapter guide](https://github.com/Celestial-0/CStacked/blob/main/adapters/merge-pr-invocation.md) for manual host setup.

## Optional communication modes {#preferences}

Installation leaves `focused-response` and `edit-prose` off. You can request or stop each mode separately. If you specify an exact output format, the agent keeps that format.
