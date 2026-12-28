+++
title = "Documentation"
description = "Install CStacked, choose a workflow, and check the evidence for a change."
sort_by = "weight"
template = "features/docs/section.html"
page_template = "features/docs/page.html"

[extra]
sidebar_summary = "Documentation index"
nav_aria = "Documentation"
toc_heading = "On this page"
toc_aria = "On this page"
view_source = "View source"
repo_link_label = "View repository"
repo_link_url = "https://github.com/Celestial-0/CStacked"
source_base_url = "https://github.com/Celestial-0/CStacked/blob/main/"
copy_aria_prefix = "Copy "

[[extra.groups]]
title = "Get started"
links = [
  { slug = "quickstart", label = "Quickstart", path = "/docs/quickstart/" },
  { slug = "installation", label = "Installation", path = "/docs/installation/" },
  { slug = "workflows", label = "Compose a workflow", path = "/docs/workflows/" },
]

[[extra.groups]]
title = "Verification"
links = [
  { slug = "verification", label = "Checks and evidence", path = "/docs/verification/" },
  { slug = "lean-audit", label = "Lean 4 proof audits", path = "/docs/lean-audit/" },
]

[[extra.groups]]
title = "Reference"
links = [
  { slug = "", label = "All 34 skills", path = "/skills/" },
  { slug = "", label = "CLI Builder", path = "/cli/" },
  { slug = "cli", label = "CLI reference", path = "/docs/cli/" },
  { slug = "principles", label = "Principles & boundaries", path = "/docs/principles/" },
  { slug = "license", label = "License & attribution", path = "/docs/license/" },
]

[extra.skill_doc]
guides_aria = "Related guides"
breadcrumb_aria = "Breadcrumb"
breadcrumb_root = "Skill Explorer"
breadcrumb_root_path = "/skills/"
authority_prefix = "Authority boundary ("
authority_mid = " · source: "
authority_suffix = "):"
h_when = "When to use it"
h_output = "What the skill returns"
h_invoke = "Example invocation"
invoke_bar = "Ask your coding agent"
invoke_sigil = "> "
invoke_note = "Replace example files, branches, and PR numbers with concrete repository evidence. Use your host’s direct skill selector whenever available."
h_install = "Install this skill"
install_bar = "Universal project install · after npm publication"
install_sigil = "$ "
h_contract = "Authoritative contract"
contract_before = "This manual page summarizes the skill contract. Read the authoritative procedure, verification rules, and edge-case limits in "
contract_after = "/SKILL.md on GitHub"
footer_back = "Back to Skill Explorer"

[[extra.skill_guides]]
skills = ["formal-verification"]
links = [
  { label = "Audit Lean source", path = "/docs/lean-audit/", anchor = "source" },
  { label = "Reassess saved facts", path = "/docs/lean-audit/", anchor = "saved" },
  { label = "Check a model", path = "/docs/verification/", anchor = "trigger" },
]

[[extra.skill_guides]]
skills = ["verification-skill", "test-change"]
links = [
  { label = "Select a check", path = "/docs/verification/", anchor = "method" },
  { label = "Review the evidence", path = "/docs/principles/", anchor = "evidence" },
]

[[extra.skill_guides]]
skills = ["cstacked", "cstacked-preferences", "setup-project-workflow", "prototype"]
links = [
  { label = "Verify a skill", path = "/docs/principles/", anchor = "portable" },
  { label = "Hand off a result", path = "/docs/workflows/", anchor = "handoff-format" },
]

[[extra.skill_guides]]
skills = ["technical-research", "plan-project", "domain-modeling", "codebase-design", "write-spec", "create-tickets"]
links = [
  { label = "Resolve open decisions", path = "/docs/workflows/", anchor = "decisions" },
  { label = "Hand off a result", path = "/docs/workflows/", anchor = "handoff-format" },
]

[[extra.skill_guides]]
skills = ["implement-ticket", "implement-spec"]
links = [
  { label = "Install required skills", path = "/docs/installation/", anchor = "workflow" },
  { label = "Isolate a commit", path = "/docs/principles/", anchor = "authority" },
]

[[extra.skill_guides]]
skills = ["continue-work", "create-pr", "update-pr"]
links = [
  { label = "Resume from a checkpoint", path = "/docs/workflows/", anchor = "resume" },
  { label = "Check issue closures", path = "/docs/principles/", anchor = "pr-descriptions" },
]

[extra.not_found]
title = "Document not found."
lead = "Choose a guide from the manual index or return to the 34-skill Explorer."
cta = "Explore all 34 skills"
cta_path = "/skills/"
+++
