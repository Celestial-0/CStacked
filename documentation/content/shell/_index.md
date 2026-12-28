+++
title = "CStacked"
render = false

[extra]
site_name = "CStacked"
site_title_sep = " — "
home_aria = "CStacked home"
skip_link = "Skip to content"
nav_aria = "Primary navigation"
search_placeholder_btn = "Search skills, routes, docs…"
search_aria = "Open command palette (Ctrl+K)"
shortcut_win = "Ctrl K"
shortcut_mac = "Cmd K"
version_url = "https://github.com/Celestial-0/CStacked"
version_aria = "CStacked {version} on GitHub"
mobile_menu_open_aria = "Open navigation menu"
mobile_menu_close_aria = "Close navigation menu"
copy_label = "Copy"
copied_label = "Copied"
copy_fallback_label = "Select text"
copy_live_ok = "Copied to clipboard."
copy_live_err = "Clipboard unavailable; select text manually."
footer_edition = "EDITION {version} · 34 SKILLS · OFFLINE MANUAL"
footer_credit = "Copyright (c) 2026 Yash Kumar Singh (Celestial-0). Written skills CC BY 4.0 · CLI & tooling MIT."
footer_nav_aria = "Footer navigation"
noscript_lead = "JavaScript enables the interactive workflow simulator, CLI configurator, command palette, and live skill search."
noscript_link_label = "Read the full CStacked documentation on GitHub."
noscript_link_url = "https://github.com/Celestial-0/CStacked#readme"

[[extra.nav]]
id = "overview"
label = "Overview"
path = "/"
icon = "tab-overview"
icon_fill = "tab-overview-fill"

[[extra.nav]]
id = "skills"
label = "Skill Explorer"
path = "/skills/"
icon = "tab-skills"
icon_fill = "tab-skills-fill"
count = "34"

[[extra.nav]]
id = "cli"
label = "CLI Builder"
path = "/cli/"
icon = "tab-cli"
icon_fill = "tab-cli-fill"

[[extra.nav]]
id = "docs"
label = "Documentation"
path = "/docs/quickstart/"
icon = "tab-docs"
icon_fill = "tab-docs-fill"

[[extra.footer_links]]
label = "34 Skills"
path = "/skills/"
external = false

[[extra.footer_links]]
label = "CLI Builder"
path = "/cli/"
external = false

[[extra.footer_links]]
label = "Principles"
path = "/docs/principles/"
external = false

[[extra.footer_links]]
label = "License"
path = "/docs/license/"
external = false

[[extra.footer_links]]
label = "GitHub"
path = "https://github.com/Celestial-0/CStacked"
external = true

[extra.palette]
label = "Search skills, workflow scenarios, CLI builder, or documentation"
placeholder = "Jump to any of 34 skills, copy a prompt, or open docs…"
close_label = "ESC"
close_aria = "Close command palette"
results_aria = "Search results"
count_default = "{skills} skills · {workflows} workflows · {guides} guides"
match_singular = "match"
match_plural = "matches"
zero_matches = "0 matches"
empty_title_prefix = "No results for “"
empty_title_suffix = "”."
empty_body = "Try a skill ID (like <code>diagnose</code> or <code>prepare-pr</code>), host name, or doc topic."
copy_aria_prefix = "Copy example prompt for "
hint_nav = "navigate"
hint_open = "open"
hint_cycle = "cycle"
hint_close = "close"
hint_esc = "Esc"
single_stage = "1 stage"
stage_suffix = " stages"
tool_title = "CLI Install Configurator"
tool_sub = "Build bunx or npx commands for {pkg_spec} or GitHub skills"
tool_badge = "CLI"
tool_search = "cli install configurator builder bunx npx global agent cursor claude codex opencode"
docs_badge = "Docs"

[extra.palette.groups]
Tool = "Tools"
Workflow = "Workflows"
Skill = "Skills"
Doc = "Documentation"
+++
