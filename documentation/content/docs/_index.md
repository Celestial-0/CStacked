+++
title = "Documentation"
description = "CStacked manual — quickstart, installation, workflow composition, CLI reference, principles, and licensing."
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
title = "Reference"
links = [
  { slug = "", label = "All 34 skills", path = "/skills/" },
  { slug = "", label = "CLI Builder", path = "/cli/" },
  { slug = "cli", label = "CLI reference", path = "/docs/cli/" },
  { slug = "principles", label = "Principles & boundaries", path = "/docs/principles/" },
  { slug = "license", label = "License & attribution", path = "/docs/license/" },
]

[extra.skill_doc]
breadcrumb_aria = "Breadcrumb"
breadcrumb_root = "Skill Explorer"
breadcrumb_root_path = "/skills/"
authority_prefix = "Authority boundary ("
authority_mid = " · source: "
authority_suffix = "):"
h_when = "When to use it"
h_output = "What you get (handoff artifact)"
h_invoke = "Example invocation"
invoke_bar = "Ask your coding agent"
invoke_sigil = "> "
invoke_note = "Replace example files, branches, and PR numbers with concrete repository evidence. Use your host’s direct skill selector whenever available."
h_install = "Install this skill"
install_bar = "Install to the universal project target"
install_sigil = "$ "
h_contract = "Authoritative contract"
contract_before = "This manual page summarizes the skill contract. Read the authoritative procedure, verification rules, and edge-case limits in "
contract_after = "/SKILL.md on GitHub"
footer_back = "Back to Skill Explorer"

[extra.not_found]
title = "Document not found."
lead = "Choose a guide from the manual index or return to the 34-skill Explorer."
cta = "Explore all 34 skills"
cta_path = "/skills/"
+++
