+++
title = "prepare-pr"
description = "Assess current pull request readiness without merging."
weight = 29

[extra]
id = "prepare-pr"
category = "Deliver"
source_group = "engineering"
icon = "flag"
summary = "Assess current pull request readiness without merging."
when = "Use to get a PR ready or assess whether it can merge; stop before merging, queuing, auto-merge, or external state changes."
output = "READY, NOT READY, or UNKNOWN, with target identity, current gate evidence, lifecycle policy, findings, risks, and blockers."
example = "Use prepare-pr to assess PR #123's current diff, checks, reviews, lifecycle state, and merge readiness."
authority = "Establishes current READY / NOT READY / UNKNOWN evidence and stops before merge, queue, or auto-merge."
limit_badge = "Stops before merge"
gate_tier = "readiness-gate"
tone = "teal"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/prepare-pr/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill prepare-pr --agent universal"
+++
