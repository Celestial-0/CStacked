+++
title = "create-tickets"
description = "Decompose an accepted specification into dependency-linked delivery slices."
weight = 13

[extra]
id = "create-tickets"
category = "Build"
source_group = "engineering"
icon = "tickets"
summary = "Decompose an accepted specification into dependency-linked delivery slices."
when = "Use when an accepted specification lacks an implementable breakdown; ticket creation does not implement work or silently revise the specification."
output = "Tickets following local conventions, with scoped outputs, acceptance and verification checks, and verified dependency edges."
example = "Use create-tickets to break this accepted specification into useful delivery slices with acceptance checks and dependency edges."
authority = "Ticket creation decomposes an accepted spec; does not implement work or revise the spec silently."
limit_badge = "No implementation writes"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/create-tickets/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill create-tickets --agent universal"
+++
