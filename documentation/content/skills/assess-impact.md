+++
title = "assess-impact"
description = "Trace downstream effects and check consequential change assumptions."
weight = 10

[extra]
id = "assess-impact"
category = "Design"
source_group = "engineering"
icon = "radar"
summary = "Trace downstream effects and check consequential change assumptions."
when = "Use when a change may affect callers, contracts, compatibility, recovery, security, or dependencies; assessment alone does not authorize fixes or migrations."
output = "A cited impact map, risk and assumption ledger, direct checks, evidence gaps, and bounded recommendation."
example = "Use assess-impact to trace this schema proposal's callers, compatibility risks, recovery paths, and unchecked assumptions."
authority = "Impact assessment maps callers and risks; does not authorize fixes or migrations."
limit_badge = "No implementation writes"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/assess-impact/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill assess-impact --agent universal"
+++
