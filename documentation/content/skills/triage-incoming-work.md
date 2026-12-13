+++
title = "triage-incoming-work"
description = "Classify incoming work using verified evidence and local tracker vocabulary."
weight = 2

[extra]
id = "triage-incoming-work"
category = "Understand"
source_group = "engineering"
icon = "list"
summary = "Classify incoming work using verified evidence and local tracker vocabulary."
when = "Use when an issue, PR, or incomplete report needs classification or readiness assessment; intake alone authorizes no implementation or tracker changes."
output = "An intake brief with local classification, evidence, scope, readiness, blockers, and the next handoff."
example = "Use triage-incoming-work to assess this issue's evidence, scope, dependencies, and readiness for implementation."
authority = "Intake alone produces a brief; authorizes no implementation or tracker writes."
limit_badge = "No implementation writes"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/triage-incoming-work/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill triage-incoming-work --agent universal"
+++
