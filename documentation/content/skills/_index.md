+++
title = "Skill Explorer"
description = "Filter all 34 CStacked Agent Skills by phase or source group, inspect artifacts and authority limits, or send directly to CLI Builder."
sort_by = "weight"
template = "features/skills/section.html"
page_template = "features/skills/page.html"

[extra]
heading = "Skill Explorer."
lead = "Search 34 skills by task or phase. Select one to see its inputs, results, and limits."
cta_cli = "Open CLI Builder"
cta_cli_path = "/cli/"
search_sr = "Search 34 skills by ID, task, output, or limit"
search_placeholder = "Search by skill or task…"
source_filter_aria = "Filter by repository source category"
clear_label = "Clear"
purpose_group_aria = "Filter skills by phase"
count_default = "34 of 34 skills"
count_of = " of "
count_singular = " skill"
count_plural = " skills"
col_id = "Skill ID"
col_summary = "Summary"
col_phase = "Phase"
empty_title = "No matching skills."
empty_body = "Try a broader engineering term or reset the current phase and source filters."
empty_reset = "Reset all filters"
default_skill = "frame-problem"

[[extra.source_options]]
value = "all"
label = "All source groups (34)"

[[extra.source_options]]
value = "engineering"
label = "engineering (30)"

[[extra.source_options]]
value = "communication"
label = "communication (1)"

[[extra.source_options]]
value = "root"
label = "root (3)"

[[extra.purpose_pills]]
value = "All"
label = "All"
count = "34"
icon = ""

[[extra.purpose_pills]]
value = "Understand"
label = "Understand"
icon = "compass"

[[extra.purpose_pills]]
value = "Design"
label = "Design"
icon = "layers"

[[extra.purpose_pills]]
value = "Build"
label = "Build"
icon = "code"

[[extra.purpose_pills]]
value = "Verify"
label = "Verify"
icon = "check-shield"

[[extra.purpose_pills]]
value = "Deliver"
label = "Deliver"
icon = "git-pr"

[[extra.purpose_pills]]
value = "Communicate"
label = "Communicate"
icon = "feather"

[[extra.purpose_pills]]
value = "Collection"
label = "Collection"
icon = "route"

[extra.inspector]
back_label = "Back to skill list"
source_prefix = "source: "
authority_heading = "Authority boundary"
when_label = "When to use it"
output_label = "What the skill returns"
prompt_bar = "Ask your agent"
prompt_sigil = "> "
install_bar = "Install this skill after npm publication"
install_sigil = "$ "
install_prefix = "bunx {pkg_spec} install --skill "
install_suffix = " --agent universal"
send_to_cli = "Customize in CLI Builder"
full_guide = "Full guide"
source_link = "SKILL.md"
+++
