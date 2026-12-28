+++
title = "CLI Install Configurator"
description = "Build a command for the native CLI ({pkg_spec}) after npm publication or install skills directly from GitHub."
template = "features/cli/section.html"

[extra]
heading = "CLI Install Configurator."
lead_html = "Use the native commands for <code>{pkg_spec}</code> after npm publication. They require Bun or Node &ge;24.24.0. You can also install from GitHub or"
source_path = "/docs/installation/"
source_cta = "build the CLI from source"
ref_cta = "CLI reference"
ref_path = "/docs/cli/"
default_dir = "./my-agent/skills"
dir_aria = "Skill directory"
skill_filter_label = "Filter skills"
skill_filter_placeholder = "Filter by skill ID or keyword…"
skill_empty = "No skills match. Delete the search text to see all skills."
skill_clear_label = "Clear selection"
output_heading = "Generated command"
output_bar_default = "Native CLI after npm publication · install"
copy_cmd_label = "Copy command"
cmd_sigil = "$ "
recipes_label = "Read-only commands for the native CLI"
copy_status_label = "Copy status command"
copy_list_label = "Copy list command"
recipe_status_default = "bunx {pkg_spec} status --agent universal"
recipe_list_default = "bunx {pkg_spec} list"

[extra.groups.route]
label = "Installation route"
hint = "The two sources can contain different revisions."
aria = "Installation route"
options = [
  { value = "native", icon = "terminal", html = "Native CLI (<code>{pkg_spec}</code>)" },
  { value = "github", icon = "git-pr", html = "GitHub (<code>skills add Celestial-0/CStacked</code>)" },
]

[extra.groups.runner]
label = "Package runner"
hint = "Choose the runner on your system."
aria = "Package runner"
options = [
  { value = "bunx", html = "<code>bunx</code> (Bun)" },
  { value = "npx", html = "<code>npx</code> (npm)" },
]

[extra.groups.action]
label = "Command"
hint = "Use status before you restore or remove skills."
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
hint = "The default is the current project."
aria = "Installation scope"
options = [
  { value = "project", icon = "folder", html = "Project (default)" },
  { value = "global", icon = "globe", html = "Global (<code>--global</code>)" },
  { value = "dir", icon = "sliders", html = "Custom (<code>--dir</code>)" },
]

[extra.groups.agent]
label_html = "Agent targets (<code>--agent</code>)"
hint = "For restore or uninstall, select at least one target."
aria = "Agent host targets"
options = ["universal", "codex", "claude-code", "opencode", "cursor"]

[extra.groups.subset]
label = "Skill subset"
hint = "The CLI uses only the skills you select."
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
hint = "Changing the command, scope or selection clears --force."
yes_flag = "--yes"
yes_desc = "Skip CStacked prompts. This flag alone does not authorize changes to protected copies."
force_flag = "--force"
force_desc = "Allow the command to replace or remove protected copies without a prompt."

[extra.workflow]
skill = "implement-spec"
companion = "implement-ticket"
add_label = "Add implement-ticket"

[extra.lean]
skill = "formal-verification"
path = "/docs/lean-audit/"
cta = "Lean 4 audit guide"
requirements = "Source audits require local Lean v4.37.1 and Lake. You can recheck saved facts without Lean. That result applies only to the original run."

[extra.callouts.github]
title = "Install from GitHub"
body_html = "The <code>skills</code> CLI and the native CLI keep separate installation records. Check the GitHub revision if you need a specific version of a skill."

[extra.callouts.force]
title = "You selected --force"
body_html = "The command can overwrite local changes or remove protected copies without asking. Check the scope and skill IDs before you run it."

[extra.explain]
pkg_version = "{pkg_spec}"
github_cmd_suffix = "skills add Celestial-0/CStacked"
github_bar = "Independent GitHub route · skills CLI"
native_bar_prefix = "Native CLI after npm publication · "
incomplete_bar_prefix = "Incomplete selection · "
v_cmd_incomplete = "Complete the selection to generate a command."
k_writer = "Source"
v_writer = "The skills CLI installs from GitHub."
k_collection = "Collection"
v_collection = "Select the skills and targets at the prompts."
k_interop = "Native install"
v_interop = "The native CLI can adopt an untracked copy if it matches the bundled skill byte for byte."
k_adapters = "Adapters"
v_adapters = "In {version_tag}, the files in adapters/ are for reference only. Apply host fragments manually."
k_runtime = "Runtime"
v_runtime_bun = "Bun"
v_runtime_node = "Node ≥24.24.0 with npm"
k_behavior = "Behavior"
v_behavior_list = "List all 34 bundled skills by source category without changing files."
v_behavior_restore = "Restore missing or edited tracked copies from the bundle. The CLI cannot restore untracked copies."
v_behavior_uninstall = "The CLI can remove unmodified tracked copies without a prompt. Removing edited or untracked copies requires approval or --force."
k_scope = "Scope"
v_scope_global = "Global user scope (--global)"
v_scope_dir_prefix = "Custom directory: "
v_scope_dir_invalid = "Enter a directory such as ./my-agent/skills. Use letters, numbers, spaces, dots, hyphens, underscores and path separators. Start a relative path with ./ if its name starts with a hyphen."
v_scope_project = "Current project scope (default)"
k_hosts = "Host targets"
v_hosts_prompt = "Choose targets at the prompt. Press Enter for universal. For a non-interactive installation, select a target or use --yes."
v_hosts_install_yes = "Without --agent or --dir, --yes selects universal."
v_hosts_status_all = "The status command checks all agent targets in this scope and does not change files."
v_hosts_maintenance_empty = "Without --agent, restore and uninstall can affect every agent target in this scope. Select at least one target."
k_selection = "Selection"
v_selection_all = "All 34 skills (30 engineering, 1 communication, 3 root)"
v_selection_unfiltered = "All matching copies in this scope"
v_selection_cat_prefix = "Source categories: "
v_selection_cat_empty = "Select a source category or the “All 34 skills” option."
v_selection_skills_empty = "Select a skill ID or the “All 34 skills” option."
v_selection_skill_singular = " selected skill: "
v_selection_skill_plural = " selected skills: "
k_safeguards = "Safeguards"
v_safeguards_force = "Before the CLI replaces or removes a protected copy, it saves a timestamped backup outside the skill directories."
v_safeguards_yes = "--yes skips prompts. It does not authorize changes to protected copies."
v_safeguards_default = "To replace or remove protected copies, confirm at the prompt or use --force."
k_guarantees = "Guarantees"
v_guarantees = "No runtime dependencies or telemetry. The CLI installs no hooks and leaves host configuration files unchanged."
+++
