+++
title = "continue-work"
description = "Resume work or prepare a checkpoint that preserves contributor credit."
weight = 28

[extra]
id = "continue-work"
category = "Deliver"
source_group = "engineering"
icon = "route"
keywords = "handoff takeover resume worktree checkpoint"
summary = "Resume work or prepare a checkpoint that preserves contributor credit."
when = "Use this skill to take over a PR, branch, thread, or worktree. On resume, the agent checks inherited claims against current files, local edits, and PR status."
output = "The report identifies owners, contributor credit, verified and unverified claims, blockers, and one next action. A requested checkpoint adds dates, observation times, and fields to check again."
example = "Use continue-work to prepare a checkpoint for PR #123 in chat. Include uncommitted work, co-author trailers, and checks to repeat."
authority = "A checkpoint grants no permission to act. The agent saves it only with your approval. For a report or checkpoint alone, the agent stops there."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/continue-work/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill continue-work --agent universal"
+++
