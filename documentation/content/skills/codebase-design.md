+++
title = "codebase-design"
description = "Choose code boundaries and ownership from existing implementation evidence."
weight = 8

[extra]
id = "codebase-design"
category = "Design"
source_group = "engineering"
icon = "layers"
summary = "Choose code boundaries and ownership from existing implementation evidence."
when = "Use this skill to choose which module owns a behavior or how callers should use an interface. The agent traces real callers and failure paths."
output = "The proposal compares options, dependencies, maintenance costs, and ways to test the behavior. If a decision needs an experiment, the proposal includes a brief for the prototype skill."
example = "Use codebase-design to compare enforcing the batch limit in the importer or the API client. Trace a failed request for each option."
authority = "The agent recommends a design. It leaves the code unchanged and records any decisions that remain open."
limit_badge = "No implementation writes"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/codebase-design/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill codebase-design --agent universal"
+++
