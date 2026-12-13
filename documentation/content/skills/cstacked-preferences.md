+++
title = "cstacked-preferences"
description = "Consult Celestial's shared workflow and output preferences."
weight = 34

[extra]
id = "cstacked-preferences"
category = "Collection"
source_group = "root"
icon = "sliders"
summary = "Consult Celestial's shared workflow and output preferences."
when = "Use when requested or referenced by another CStacked skill; this reference entrypoint does not select workflows or activate continuing response modes."
output = "Relevant shared preferences available to the active task, with persistent changes only when requested and verified."
example = "Use cstacked-preferences to consult Celestial's taste for this task while following the project's established conventions."
authority = "Reference entrypoint only; does not select workflows or activate continuing response modes."
limit_badge = "Opt-in only"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/cstacked-preferences/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill cstacked-preferences --agent universal"
+++
