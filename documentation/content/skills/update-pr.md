+++
title = "update-pr"
description = "Reassess an existing PR before applying a bounded update."
weight = 27

[extra]
id = "update-pr"
category = "Deliver"
source_group = "engineering"
icon = "restore"
summary = "Reassess an existing PR before applying a bounded update."
when = "Use for stale PRs, rebases, CI fixes, or review follow-up; external updates need explicit authority, and this workflow never merges."
output = "Original-goal disposition, current PR evidence, classified failures, update plan or scoped change, fresh checks, and unresolved differences."
example = "Use update-pr to reassess PR #123's original goal and fix its evidenced in-scope CI failure locally."
authority = "External pushes or PR edits require explicit authority; this workflow never merges."
limit_badge = "Explicit external authority"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/update-pr/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill update-pr --agent universal"
+++
