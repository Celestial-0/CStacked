+++
title = "CLI Install Configurator"
description = "Build copy-ready commands for native cstacked@0.0.3 (Node >=24.24.0 or Bun) or the independent GitHub skills route."
template = "features/cli/section.html"

[extra]
heading = "CLI Install Configurator."
lead_html = "Build copy-ready commands for native <code>cstacked@0.0.3</code> (Node &ge;24.24.0 or Bun) or the independent GitHub <code>skills</code> route."
ref_cta = "CLI reference"
ref_path = "/docs/cli/"
default_dir = "./my-agent/skills"
dir_aria = "Custom destination skill directory"
skill_filter_placeholder = "Filter 34 skill IDs…"
skill_clear_label = "Clear selection"
output_heading = "Generated command"
output_bar_default = "Native CStacked CLI · install"
copy_cmd_label = "Copy command"
cmd_sigil = "$ "
recipes_label = "Inspect without writing files"
recipe_status_default = "bunx cstacked@0.0.3 status --agent universal"
recipe_list_default = "bunx cstacked@0.0.3 list"

[extra.groups.route]
label = "Installation route"
hint = "Two independent writers, identical skill trees"
aria = "Installation route"
options = [
  { value = "native", icon = "terminal", html = "Native CLI (<code>cstacked@0.0.3</code>)" },
  { value = "github", icon = "git-pr", html = "GitHub (<code>skills add Celestial-0/CStacked</code>)" },
]

[extra.groups.runner]
label = "Package runner"
hint = "Bun or Node ≥24.24.0"
aria = "Package runner"
options = [
  { value = "bunx", html = "<code>bunx</code> (Bun)" },
  { value = "npx", html = "<code>npx</code> (Node &ge;24.24.0)" },
]

[extra.groups.action]
label = "Command"
hint = "Consistent scope and filter flags across lifecycle actions"
aria = "CLI command"
options = [
  { value = "install", icon = "box-install", label = "install" },
  { value = "status", icon = "status", label = "status" },
  { value = "restore", icon = "restore", label = "restore" },
  { value = "uninstall", icon = "trash", label = "uninstall" },
  { value = "list", icon = "list", label = "list" },
]

[extra.groups.scope]
label = "Installation scope"
hint = "Project-local by default; adds zero package deps"
aria = "Installation scope"
options = [
  { value = "project", icon = "folder", html = "Project (default)" },
  { value = "global", icon = "globe", html = "Global (<code>--global</code>)" },
  { value = "dir", icon = "sliders", html = "Custom (<code>--dir</code>)" },
]

[extra.groups.agent]
label_html = "Agent targets (<code>--agent</code>)"
hint = "Toggle one or more hosts, or leave unselected to prompt"
aria = "Agent host targets"
options = ["universal", "codex", "claude-code", "opencode", "cursor"]

[extra.groups.subset]
label = "Skill subset"
hint = "All 34, by source category, or pick exact skill IDs"
aria = "Skill selection mode"
options = [
  { value = "all", html = "All 34 skills" },
  { value = "category", html = "By <code>--category</code>" },
  { value = "skills", html = "Pick <code>--skill</code> IDs" },
]
categories = [
  { value = "engineering", html = "<code>engineering</code> (30)" },
  { value = "communication", html = "<code>communication</code> (1)" },
  { value = "root", html = "<code>root</code> (3)" },
]

[extra.groups.flags]
label = "Execution safeguards"
hint = "Protected copies are never overwritten silently"
yes_flag = "--yes"
yes_desc = "Accept non-destructive defaults without bypassing overwrite protections."
force_flag = "--force"
force_desc = "Replace, restore, or remove protected copies after writing timestamped backups outside discoverable roots."

[extra.callouts.github]
title = "Independent GitHub writer"
body_html = "<code>skills add Celestial-0/CStacked</code> writes the same 34-skill tree without sharing lockfiles or metadata with native <code>cstacked</code>. Subsequent <code>cstacked</code> runs guard external edits unless confirmed or forced."

[extra.callouts.force]
title = "Protected placement override active (--force)"
body_html = "Before replacing or removing <code>edited</code>, <code>unknown</code>, or downgraded skills, CStacked writes timestamped backups outside discoverable skill directories."

[extra.explain]
pkg_version = "cstacked@0.0.3"
github_cmd_suffix = "skills add Celestial-0/CStacked"
github_bar = "Independent GitHub route · skills CLI"
native_bar_prefix = "Native CStacked CLI · "
k_writer = "Writer"
v_writer = "Upstream skills CLI installing directly from GitHub (independent of native cstacked metadata)"
k_collection = "Collection"
v_collection = "Exact same 34 self-contained CStacked skills (30 engineering, 1 communication, 3 root)"
k_interop = "Interop"
v_interop = "Native cstacked adopts unmodified GitHub trees and guards modified external copies"
k_adapters = "Adapters"
v_adapters = "Reference-only in v0.0.3; no host configuration files or hooks are mutated"
k_runtime = "Runtime"
v_runtime_bun = "Bun (ephemeral execution; adds nothing to package.json)"
v_runtime_node = "Node >=24.24.0 (ephemeral execution; adds nothing to package.json)"
k_behavior = "Behavior"
v_behavior_list = "Lists all 34 bundled skills grouped by source category without writing files"
k_scope = "Scope"
v_scope_global = "Global user scope (--global)"
v_scope_dir_prefix = "Custom directory: "
v_scope_project = "Current project scope (default)"
k_hosts = "Host targets"
v_hosts_prompt = "Interactive prompt across universal, codex, claude-code, opencode, cursor"
k_selection = "Selection"
v_selection_all = "All 34 skills (30 engineering, 1 communication, 3 root)"
v_selection_cat_prefix = "Source categories: "
v_selection_cat_empty = "Select at least one source category"
v_selection_skills_empty = "No --skill filter active (select IDs above, or command targets all 34 skills)"
v_selection_skill_singular = " selected skill: "
v_selection_skill_plural = " selected skills: "
k_safeguards = "Safeguards"
v_safeguards_force = "Protected copies backed up outside discoverable skill roots before overwrite/removal"
v_safeguards_yes = "--yes accepts non-destructive defaults without bypassing overwrite protections"
v_safeguards_default = "Protected (edited / unknown) placements require explicit confirmation or --force"
k_guarantees = "Guarantees"
v_guarantees = "Zero runtime dependencies · No telemetry · Reference-only adapters · No hooks installed"
+++
