+++
title = "update-pr"
description = "Compare PR descriptions or reassess a branch before an update."
weight = 27

[extra]
id = "update-pr"
category = "Deliver"
source_group = "engineering"
icon = "restore"
keywords = "issue closures closing directives rewrite PR body backport"
summary = "Compare PR descriptions or reassess a branch before an update."
when = "Supply the original description and each proposal for a local comparison. A rewrite or comparison alone leaves the branch unchanged and runs no tests. Before a rebase or CI fix, the agent checks the target branch and related PRs. A fix on main can still need a backport."
output = "Each comparison identifies lost, new, and unknown issue closures. It lists references separately. For a branch update, the report explains failures, changes, check results, and unresolved differences."
example = "Use update-pr to compare these two drafts with the original PR description. Show which issues each version would close on merge."
authority = "Approve a push and a description edit separately. The agent checks the live base and head again before publication. It verifies the result after an update and never merges."
limit_badge = "Explicit external authority"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/update-pr/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill update-pr --agent universal"
+++
