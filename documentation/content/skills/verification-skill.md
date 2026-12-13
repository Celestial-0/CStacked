+++
title = "verification-skill"
description = "Create repeatable verification procedures grounded in the real system."
weight = 17

[extra]
id = "verification-skill"
category = "Verify"
source_group = "engineering"
icon = "check-shield"
summary = "Create repeatable verification procedures grounded in the real system."
when = "Use to create or maintain a reusable real-system check; a one-time command needs no procedure edit, and unexecuted procedures remain drafts."
output = "A reusable procedure and separate run record with target identity, observations, coverage, cleanup, and limits."
example = "Use verification-skill to create and exercise a repeatable check of this CLI's install, status, and uninstall behavior."
authority = "One-time commands need no procedure edits; unexecuted procedures remain drafts."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/verification-skill/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill verification-skill --agent universal"
+++
