+++
title = "continue-work"
description = "Rebuild delegated work from current evidence while preserving attribution."
weight = 28

[extra]
id = "continue-work"
category = "Deliver"
source_group = "engineering"
icon = "route"
summary = "Rebuild delegated work from current evidence while preserving attribution."
when = "Use to take over a PR, branch, thread, or worktree; reconstruction-only requests end at the report, while finish requests continue within authority."
output = "A rebuilt takeover report with carried work, verified and inherited claims, ownership, attribution, blockers, and next action."
example = "Use continue-work to reconstruct this abandoned branch's goal, source changes, ownership, attribution, and unfinished acceptance checks."
authority = "Reconstruction-only requests end at the takeover report; finish requests stay within authority."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/continue-work/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill continue-work --agent universal"
+++
