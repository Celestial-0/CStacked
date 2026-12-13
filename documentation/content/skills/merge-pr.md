+++
title = "merge-pr"
description = "Merge one directly invoked PR after fresh guarded checks."
weight = 30

[extra]
id = "merge-pr"
category = "Deliver"
source_group = "engineering"
icon = "lock"
summary = "Merge one directly invoked PR after fresh guarded checks."
when = "Use only through a current direct merge-pr invocation naming one PR; readiness, natural-language merge requests, and future conditions do not invoke it."
output = "The verified result for one PR, or a blocked or unverified report stating whether a merge was attempted."
example = "/merge-pr https://github.com/owner/repo/pull/123 — verify fresh gates and merge this one PR."
authority = "Outside automatic routing. Requires a current direct skill invocation naming one PR and fresh guarded checks."
limit_badge = "Explicit direct invocation only"
gate_tier = "hard-gate"
tone = "brass"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/merge-pr/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill merge-pr --agent universal"
+++
