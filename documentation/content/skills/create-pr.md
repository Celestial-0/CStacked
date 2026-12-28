+++
title = "create-pr"
description = "Draft a new PR description or open a PR on request."
weight = 24

[extra]
id = "create-pr"
category = "Deliver"
source_group = "engineering"
icon = "git-pr"
summary = "Draft a new PR description or open a PR on request."
when = "Ask for a title and description from local evidence. Before opening a PR, the agent checks for an existing PR and compares the tested files with the committed changes."
output = "The draft starts with the problem and new behavior. It gives the base, head, checks, and merge risks. The agent checks issue closures and preserves co-author trailers. It reports creation separately and identifies the PR after verification."
example = "Use create-pr to draft a title and body for this branch. Separate local test results from checks of the committed changes."
authority = "A draft needs no service access. Creation requires an explicit request. After a timeout, the agent checks for a matching PR and retries only if it can rule out duplicates."
limit_badge = "Explicit external authority"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/create-pr/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill create-pr --agent universal"
+++
