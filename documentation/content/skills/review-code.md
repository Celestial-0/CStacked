+++
title = "review-code"
description = "Review changes separately against originating intent and repository standards."
weight = 20

[extra]
id = "review-code"
category = "Verify"
source_group = "engineering"
icon = "eye"
summary = "Review changes separately against originating intent and repository standards."
when = "Use for branch, PR, or working-tree review against a fixed point; review requests alone do not authorize fixing findings."
output = "Separate Intent/Spec and Standards/Code Quality reports, a findings ledger, checked scope, evidence, and coverage limits."
example = "Use review-code to review this branch against main, checking the originating specification and repository standards separately."
authority = "Review requests produce separate intent and standards reports; they do not authorize fixing findings."
limit_badge = "No implementation writes"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/review-code/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill review-code --agent universal"
+++
