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
when = "Use this reference to check how Celestial's taste applies to a task. Other CStacked skills also consult these defaults."
output = "The agent applies the relevant defaults within your project rules. For a requested permanent change, it reports which installed copies it updated and which it could not verify."
example = "Use cstacked-preferences to explain what evidence to keep when a check includes uncommitted changes."
authority = "Consulting the reference does not start a workflow or activate a response mode. The agent changes stored preferences only on request."
limit_badge = "Opt-in only"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/cstacked-preferences/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill cstacked-preferences --agent universal"
+++
