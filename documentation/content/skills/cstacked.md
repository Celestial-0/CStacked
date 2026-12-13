+++
title = "cstacked"
description = "Route requests to the shortest suitable CStacked workflow."
weight = 33

[extra]
id = "cstacked"
category = "Collection"
source_group = "root"
icon = "route"
summary = "Route requests to the shortest suitable CStacked workflow."
when = "Use for engineering intake, collection help, combined preferences, or phase handoffs; help-only questions explain the route without starting the workflow."
output = "A visible route, current skill, success check, and named handoff with the artifact needed next."
example = "Use cstacked to route this migration request through the necessary phases and name each handoff artifact."
authority = "Help-only questions explain the route and stop; automatic routing never invokes merge-pr."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/cstacked/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill cstacked --agent universal"
+++
