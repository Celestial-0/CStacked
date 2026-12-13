+++
title = "create-pr"
description = "Draft a problem-first PR description or explicitly create the PR."
weight = 24

[extra]
id = "create-pr"
category = "Deliver"
source_group = "engineering"
icon = "git-pr"
summary = "Draft a problem-first PR description or explicitly create the PR."
when = "Use for a new PR description or requested PR creation; description-only work requires no service call, and creation needs an explicit request."
output = "A supported PR title and body, base/head evidence, merge-danger assessment, and verified PR identity only if created."
example = "Use create-pr to draft a title and description for this branch, including behavior, verification, and merge risks."
authority = "Description-only work makes no remote calls; creating a PR requires an explicit request."
limit_badge = "Explicit external authority"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/create-pr/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill create-pr --agent universal"
+++
