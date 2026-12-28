+++
title = "plan-project"
description = "Map uncertain engineering work into decisions, dependencies, and ready actions."
weight = 4

[extra]
id = "plan-project"
category = "Understand"
source_group = "engineering"
icon = "route"
summary = "Map uncertain engineering work into decisions, dependencies, and ready actions."
when = "Use this skill when dependencies or decisions affect work across sessions, teams, or components. On resume, the agent checks whether earlier decisions still apply."
output = "The plan lists blockers and ready work separately. For each parent, the agent checks every available page of child tickets and reports missing records. A ticket stays off the ready list if a blocker or claim has an unknown status. If no ticket is ready, the agent checks the goal for work without a ticket."
example = "Use plan-project to check the child tickets for this migration. Show which tasks can start while the retention policy is open."
authority = "A plan alone gives no permission to create tickets or start delivery. The agent saves the plan only on request."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/plan-project/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill plan-project --agent universal"
+++
