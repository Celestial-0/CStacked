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
when = "Use when a boundary, interface, ownership rule, dependency, or test seam needs a reasoned choice; design alone does not implement it."
output = "A design contract with ownership, interfaces, dependencies, alternatives, risks, maintenance costs, and verification seams."
example = "Use codebase-design to compare ownership and interface options for this import pipeline using its current callers."
authority = "Design produces an ownership and seam contract; does not implement the change."
limit_badge = "No implementation writes"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/codebase-design/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill codebase-design --agent universal"
+++
