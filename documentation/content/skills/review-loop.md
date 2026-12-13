+++
title = "review-loop"
description = "Verify findings, fix authorized defects, and re-review within bounded rounds."
weight = 21

[extra]
id = "review-loop"
category = "Verify"
source_group = "engineering"
icon = "loop"
summary = "Verify findings, fix authorized defects, and re-review within bounded rounds."
when = "Use for findings adjudication or authorized fix-and-review cycles; preserve the round budget, defaulting to two total rounds when unspecified."
output = "A findings ledger, recorded round budget, authorized fixes, verification, scoped re-review, unresolved disputes, and endpoint."
example = "Use review-loop to verify these findings, fix confirmed in-scope defects, and re-review within two total rounds."
authority = "Adjudicates and fixes only authorized defects within an explicit round budget (default 2 total rounds)."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/review-loop/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill review-loop --agent universal"
+++
