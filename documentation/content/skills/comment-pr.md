+++
title = "comment-pr"
description = "Draft or explicitly post an evidence-backed pull request comment."
weight = 25

[extra]
id = "comment-pr"
category = "Deliver"
source_group = "engineering"
icon = "comment"
summary = "Draft or explicitly post an evidence-backed pull request comment."
when = "Use for PR discussion, review replies, or bot findings; drafting does not authorize posting, which needs explicit authority and verified delivery."
output = "A sourced comment draft, or verified posted location when authorized, with checks, impact, uncertainty, and attribution."
example = "Use comment-pr to draft a reply to this review finding with exact source evidence and reproducible checks."
authority = "Drafting never authorizes posting; publishing requires explicit authority and verified delivery."
limit_badge = "Explicit external authority"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/comment-pr/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill comment-pr --agent universal"
+++
