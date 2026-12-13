+++
title = "formal-verification"
description = "Model and check consequential invariants with explicit assumptions and bounds."
weight = 18

[extra]
id = "formal-verification"
category = "Verify"
source_group = "engineering"
icon = "proof"
summary = "Model and check consequential invariants with explicit assumptions and bounds."
when = "Use when high-consequence state or concurrency properties warrant explicit modeling; bounded or manual reasoning does not establish whole-system correctness."
output = "A property ledger, model correspondence, trigger reachability, checks or counterexamples, and precise assurance limits."
example = "Use formal-verification to check whether concurrent import transitions can violate this ownership invariant within explicit bounds."
authority = "Bounded checks or manual reasoning never establish whole-system correctness."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/formal-verification/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill formal-verification --agent universal"
+++
