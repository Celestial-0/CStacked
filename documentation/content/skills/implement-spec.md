+++
title = "implement-spec"
description = "Execute an accepted specification through its existing ticket graph."
weight = 15

[extra]
id = "implement-spec"
category = "Build"
source_group = "engineering"
icon = "code"
summary = "Execute an accepted specification through its existing ticket graph."
when = "Use this skill when an accepted spec already has linked tickets. On resume, the agent checks which changes are present and assigns only the remaining work on ready tickets."
output = "Each ticket has a handoff with its starting revision or snapshot, prerequisites, changes, and check results. One coordinator verifies the integrated changes, updates ticket status, and reports remaining work."
example = "Use implement-spec to resume this accepted migration spec. Check the existing tickets and local edits, then complete ready work and verify the combined result."
authority = "Blocked tickets must wait. Permission to implement the spec does not authorize a push, merge, or deployment."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/implement-spec/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill implement-spec --agent universal"

[extra.workflow_install]
note = "To use implement-spec, the agent must have access to implement-ticket, even for serial execution. The review-code skill is optional. For a review, make sure that the agent can access review-code."
label = "Install both required skills"
cmd = "bunx {pkg_spec} install --skill implement-spec --skill implement-ticket --agent universal"
+++
