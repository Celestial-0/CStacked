+++
title = "Compose a workflow."
description = "Tell the agent what you need, which evidence you have, and where to stop. Start with the skill that can supply the next result."
weight = 3

[extra]
slug = "workflows"
palette_title = "Compose a workflow"
palette_sub = "Choose a skill, hand off a result, or resume from a checkpoint"
palette_search = "compose workflow routes handoff checkpoint resume research plan spec tickets merge-pr prepare-pr"
source = "skills/cstacked/references/routes.md"
footer_label = "Next guide"
footer_link_label = "Principles & boundaries"
footer_link_path = "/docs/principles/"
footer_link_icon = "arrow-12"
+++

## Choose the entry point {#entry}

Ask [`cstacked`](@/skills/cstacked.md) to recommend a skill, or invoke a specialist directly. If you ask only for help, the agent explains how to use the skill and stops. A recommendation does not confirm installation.

If unknown project rules block the work, start with [`setup-project-workflow`](@/skills/setup-project-workflow.md). It locates the tracker, terminology, decision records, verification commands, and project instructions.

| What you have | Start with | What you get |
| --- | --- | --- |
| Unclear goal | [`frame-problem`](@/skills/frame-problem.md) | A brief and a check for success |
| Failure or slowdown | [`diagnose`](@/skills/diagnose.md) | Evidence for the cause and any gaps |
| Small, clear change | [`tdd`](@/skills/tdd.md) | A test at a public interface and the change |
| Accepted spec without tickets | [`create-tickets`](@/skills/create-tickets.md) | Tickets with dependencies and acceptance checks |
| One ready ticket | [`implement-ticket`](@/skills/implement-ticket.md) | The change and its check results |
| Accepted spec with linked tickets | [`implement-spec`](@/skills/implement-spec.md) | Integrated changes and results for each ticket |
| Branch to review | [`review-code`](@/skills/review-code.md) | Separate findings on intent and project standards |
| Pull request (PR) to assess | [`prepare-pr`](@/skills/prepare-pr.md) | `READY`, `NOT READY`, or `UNKNOWN` |

For a single check, ask the agent to run the existing command. Use [`verification-skill`](@/skills/verification-skill.md) to create or update a reusable procedure.

If ordinary tests leave a question open, [choose a check that can answer it](@/docs/verification.md#method).

## Resolve open decisions {#decisions}

Use [`technical-research`](@/skills/technical-research.md) to check an external fact for the version your project uses. For example, an API can limit the number of records per request. The product owner decides whether to split a large import or reject it.

Use [`domain-modeling`](@/skills/domain-modeling.md) if teams disagree about what a rejected import means. Use [`codebase-design`](@/skills/codebase-design.md) to decide which component should enforce the limit.

For work across sessions, [`plan-project`](@/skills/plan-project.md) separates open decisions from tasks that can start. A plan alone gives no permission to start work. Once the owner settles the behavior, [`write-spec`](@/skills/write-spec.md) describes it and gives observable acceptance checks.

Before creating tickets, the agent compares the current spec with the accepted version. Your instructions or an existing project decision can establish acceptance. The agent also needs permission to create tickets.

## Hand off the result {#handoff-format}

Each handoff identifies the goal, success check, workspace, revision, and evidence. It names the current skill, the next skill, and the input that skill needs. The agent lists open decisions, blockers, the limits of the request, and one next action.

{% <docs.terminal label="Example handoff for a fictional import API" sigil="" copy="Copy"> %}
Route: technical-research -> write-spec
Goal: prevent requests above the API limit
Workspace: importer/ at a1b2c3d
Current: technical-research found a limit of 100 records per request
Source: Import API v2, section 3, Request limits
Decision: reject larger imports before sending data (owner, issue #42)
Next: write-spec uses the limit and decision to draft the spec
Check: with 101 records, show an error and send no requests
Scope: draft in chat only
{% </docs.terminal> %}

For a small change, you can describe the behavior and the verification plan in chat. Before a [handoff to another skill](@/docs/principles.md#portable), the agent checks the skill ID and its source.

## Resume work {#resume}

Use [`continue-work`](@/skills/continue-work.md) to take over a branch, PR, thread, or worktree. Ask for a checkpoint if you need a dated record. It states when the agent collected the evidence and what to check again.

When work resumes, the agent checks earlier claims against current files, local edits, ownership, and tracker records. It checks any instructions in the handoff against your current request. A checkpoint grants no permission to change a branch or PR.

A PR can close or merge while the head commit stays the same. The agent checks the status again and skips the push if the PR has closed or merged. For an open PR, it checks whether the target branch still needs the change.

If you request completion without a PR, the agent gives `implement-ticket` or `implement-spec` the first unfinished acceptance check.

## Delivery ends at merge readiness {#merge-gate}

Use [`create-pr`](@/skills/create-pr.md) for a new PR description. Use [`update-pr`](@/skills/update-pr.md) to compare descriptions or reassess an existing PR. Check [which issues a merge can close](@/docs/principles.md#pr-descriptions) before you approve a rewrite.

`prepare-pr` checks the current base and head, required checks, reviews, and draft policy. It stops before a merge, queue entry, or automatic merge. To request a merge, invoke `merge-pr` directly for one PR. Neither “merge PR #123 now” nor “merge when green” invokes the skill.
