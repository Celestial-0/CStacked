+++
title = "implement-spec"
description = "Execute an accepted specification through its existing ticket graph."
weight = 15

[extra]
id = "implement-spec"
category = "Build"
source_group = "engineering"
icon = "code"
summary = "Execute an accepted specification through its existing ticket graph."
when = "Use when authorized implementation spans an accepted specification's existing dependency-linked tickets; blocked work stays blocked, and delivery authority does not expand."
output = "Integrated scoped changes, evidence-backed ticket updates, per-ticket handoffs, final verification, and remaining work."
example = "Use implement-spec to execute this accepted migration specification through its existing ticket graph and verify the integrated result."
authority = "Executes only existing dependency-linked tickets; blocked work stays blocked and delivery stops before merge."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/implement-spec/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill implement-spec --agent universal"
+++
