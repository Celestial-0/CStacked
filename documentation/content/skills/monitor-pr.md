+++
title = "monitor-pr"
description = "Observe PR activity and use supported monitoring when available."
weight = 26

[extra]
id = "monitor-pr"
category = "Deliver"
source_group = "engineering"
icon = "radar"
summary = "Observe PR activity and use supported monitoring when available."
when = "Use to watch CI, reviews, or PR events; report unsupported monitoring explicitly, and treat events as evidence without authority to change anything."
output = "Observed PR state and supported monitor details, ownership, cadence or events, expiration, unverified intervals, and limits."
example = "Use monitor-pr to watch PR #123's required checks using supported monitoring and report its ownership, expiration, and limits."
authority = "Events are observed evidence only; monitoring carries zero authority to change code or PR state."
limit_badge = "Explicit external authority"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/monitor-pr/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill monitor-pr --agent universal"
+++
