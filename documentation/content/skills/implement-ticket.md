+++
title = "implement-ticket"
description = "Implement one ready ticket and verify its changed behavior."
weight = 14

[extra]
id = "implement-ticket"
category = "Build"
source_group = "engineering"
icon = "code"
keywords = "isolated commits staging unrelated changes"
summary = "Implement one ready ticket and verify its changed behavior."
when = "Use this skill for one ready ticket. The agent checks the parent scope, each prerequisite, and existing local edits before it changes a file."
output = "The handoff gives the ticket status, changed paths, exact checks, results, and gaps. For an authorized commit, the agent compares the full commit with the proposed changes and checks that unrelated edits kept their staging state."
example = "Use implement-ticket to complete ticket 03 and verify its acceptance checks. Keep unrelated edits in the same files intact."
authority = "The agent commits only if you request it or the project workflow requires it. If it cannot isolate the ticket changes, it stops before staging. It never pushes or merges."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/implement-ticket/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill implement-ticket --agent universal"
+++
