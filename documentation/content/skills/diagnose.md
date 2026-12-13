+++
title = "diagnose"
description = "Investigate failures and slowness before claiming a cause or fix."
weight = 6

[extra]
id = "diagnose"
category = "Understand"
source_group = "engineering"
icon = "bug"
summary = "Investigate failures and slowness before claiming a cause or fix."
when = "Use for broken, intermittent, or slow behavior; diagnosis-only requests leave implementation unchanged, and authorized repairs require checking the original signal again."
output = "Observed symptoms, a discriminating signal, tested hypotheses, supported cause or uncertainty, and repair status."
example = "Use diagnose to investigate this intermittent import failure and report the cause evidence without changing code."
authority = "Diagnosis-only requests leave code untouched; authorized fixes must re-check the original signal."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/diagnose/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill diagnose --agent universal"
+++
