+++
title = "cstacked"
description = "Route requests to the shortest suitable CStacked workflow."
weight = 33

[extra]
id = "cstacked"
category = "Collection"
source_group = "root"
icon = "route"
keywords = "trusted handoffs destination skill origin name collision"
summary = "Route requests to the shortest suitable CStacked workflow."
when = "Ask which skill fits your task, or ask the agent to coordinate several phases. For help alone, the agent recommends a skill and stops."
output = "For work across phases, the agent identifies the success check and the input for each skill. If you request only the final result, it omits the route."
example = "Use cstacked to recommend a skill for this accepted spec. We have no tickets yet. Give one example prompt and stop."
authority = "Before each handoff, the agent verifies the skill ID and collection against a trusted source. Automatic routing never invokes merge-pr."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/cstacked/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill cstacked --agent universal"
+++
