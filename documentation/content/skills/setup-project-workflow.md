+++
title = "setup-project-workflow"
description = "Discover project conventions before unfamiliar engineering work."
weight = 1

[extra]
id = "setup-project-workflow"
category = "Understand"
source_group = "engineering"
icon = "wrench"
summary = "Discover project conventions before unfamiliar engineering work."
when = "Use this skill for project discovery or setup, or when unknown rules block the next step. A project can defer a glossary or decision record until a documented condition applies."
output = "The report maps project rules to their sources and marks commands VERIFIED or UNRUN. The agent identifies domain contexts by vocabulary and ownership. Package count alone cannot establish the number of contexts. After setup edits, it checks the links to the instructions and repeats setup to check for further changes."
example = "Use setup-project-workflow to find the tracker, glossary, decision records, verification commands, and project instructions. Report any gaps."
authority = "Discovery leaves files unchanged. The agent edits project conventions only when you request those changes."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/setup-project-workflow/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill setup-project-workflow --agent universal"
+++
