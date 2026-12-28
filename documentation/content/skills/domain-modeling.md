+++
title = "domain-modeling"
description = "Resolve conflicting domain terms, states, boundaries, and invariants."
weight = 7

[extra]
id = "domain-modeling"
category = "Design"
source_group = "engineering"
icon = "cube"
keywords = "glossary ADR domain contexts accepted decision reversal"
summary = "Resolve conflicting domain terms, states, boundaries, and invariants."
when = "Use this skill when teams use the same term differently or code conflicts with an accepted decision. The agent checks local definitions, decisions, code, and tests."
output = "The model separates current usage from proposed meanings and identifies who owns each state. For an authorized decision update, the agent records which rules changed, why they changed, and which rules still apply."
example = "Use domain-modeling to check whether a rejected import can contain saved records. Compare the decision record with the code and tests."
authority = "An accepted decision stays in force until the owner changes it. Agreement on a term gives no permission to rename code or schema fields."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/domain-modeling/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill domain-modeling --agent universal"
+++
