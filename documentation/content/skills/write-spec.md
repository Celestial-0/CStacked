+++
title = "write-spec"
description = "Describe agreed behavior and give observable acceptance checks."
weight = 12

[extra]
id = "write-spec"
category = "Build"
source_group = "engineering"
icon = "doc-spec"
summary = "Describe agreed behavior and give observable acceptance checks."
when = "Use this skill when the goal is clear. Ask for a draft in chat or a saved spec in the project's format. An open decision holds up only the requirements that depend on it."
output = "The spec links each requirement to a check and its expected result. It records cited facts separately from owner decisions. The report gives the acceptance status and verifies any requested save."
example = "Use write-spec to draft the import spec in chat. Include checks for files at the agreed limit and one record above it."
authority = "Acceptance stays pending without evidence. The agent passes the accepted version to create-tickets only when you authorize ticket creation."
limit_badge = "No implementation writes"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/write-spec/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill write-spec --agent universal"
+++
