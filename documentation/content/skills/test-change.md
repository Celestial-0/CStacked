+++
title = "test-change"
description = "Challenge a change or defect claim against the real implementation."
weight = 19

[extra]
id = "test-change"
category = "Verify"
source_group = "engineering"
icon = "bug"
summary = "Challenge a change or defect claim against the real implementation."
when = "Use for adversarial real-code checks of a specified claim; preserve the target implementation and retained tests, using isolated probes without product fixes."
output = "Reproducible findings distinguishing confirmed defects, false positives, environmental failures, and unverified concerns, with coverage limits."
example = "Use test-change to challenge the claim that this retry change can submit the same import twice."
authority = "Adversarial isolated probes only; preserves target implementation and retained tests with no product fixes."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/test-change/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill test-change --agent universal"
+++
