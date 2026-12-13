+++
title = "Engineering judgment, made inspectable."
description = "CStacked — 34 portable Agent Skills guided by Celestial’s taste. Interactive workflow workbench, CLI install configurator, 34-skill explorer, and manual."
template = "index.html"

[extra.hero]
title_plain = "Engineering judgment,"
title_em = "made inspectable."
lead_before = "One"
lead_token = "cstacked"
lead_token_path = "/skills/cstacked/"
lead_after = "auto-router across 34 portable Agent Skills. Visible routes, fresh checks, hard authority gates."
primary_cta = "Explore 34 skills"
primary_cta_path = "/skills/"
cli_sigil = "$"
cli_cmd = "bunx cstacked@0.0.3 install"
cli_copy_aria = "Copy quick install command"

[extra.workbench]
section_aria = "Interactive CStacked workflow and handoff simulator"
tablist_aria = "Workflow scenarios"
default_status = "6-stage route · Delivery ends at prepare-pr"
router_badge_label = "cstacked"
router_badge_tag = "AUTO-ROUTER"
router_badge_title = "Inspect the main cstacked auto-router skill"
router_badge_path = "/skills/cstacked/"
router_placeholder = "Try: \"fix retry bug\", \"merge PR #123 now\", or \"audit schema impact\""
router_submit = "Route"
rail_aria = "Interactive workflow stage rail"
default_note = "Simulated example route."
prev_label = "Prev"
next_label = "Next"
key_artifact = "Artifact"
key_limit = "Limit"
key_handoff = "Handoff"
prompt_bar = "Prompt"
prompt_sigil = "> "
inspect_link = "Inspect contract"
cli_link = "CLI Builder"
legend_aria = "Color logic legend"
hosts = ["universal", "codex", "claude-code", "opencode", "cursor"]
legend_carbon = "Structure"
legend_teal = "Active route"
legend_brass = "Explicit gate"

[extra.workbench.ui]
simulated_panel_aria = "Simulated task route"
tag_explicit_active = "EXPLICIT · ACTIVE"
tag_explicit = "EXPLICIT"
tag_active = "ACTIVE"
tag_gate = "GATE"
meta_explicit_prefix = "EXPLICIT · "
meta_phase_fallback = "Phase"
rail_tip_explicit_suffix = " (explicit only)"
rail_aria_prefix = "Inspect "
rail_aria_blocked = "blocked explicit stage"
rail_aria_stage = "stage "
rail_caption_explicit = "EXPLICIT · "
handoff_gated = "Not auto-routed. Direct host invocation naming one PR only."
handoff_prepare_pr = "Stops at merge-ready verdict. Direct merge-pr invocation required to merge."
handoff_terminal = "Terminal artifact unless a follow-up phase is requested."
handoff_arrow = " <- "
trace_route = "Route"
trace_artifacts = "Artifacts"
trace_current = "Current"
trace_limit = "Limit"
trace_sep = " -> "
trace_blocked_suffix = "| merge-pr blocked from auto-route"
trace_gated_note = "(explicit direct invocation only · not auto-routed)"
trace_boundary_label = "· Boundary:"
trace_boundary_val = "stops before merge-pr"
trace_next_label = "· Next:"
simulate_merge_query = "merge PR #123 now"

[[extra.workbench.scenarios]]
key = "feature"
icon = "layers"
label = "Build a feature"
status = "6 stages · Ends at prepare-pr"
note = "Skip phases whose evidence already exists."
limit = "ends at merge-ready; merge-pr not invoked"
steps = [
  { id = "frame-problem", artifact = "Problem brief + check", short = "Scope & success check" },
  { id = "write-spec", artifact = "Behavioral spec", short = "Behavioral contract" },
  { id = "create-tickets", artifact = "Linked tickets", short = "Delivery slice graph" },
  { id = "implement-spec", artifact = "Verified changes", short = "Execute ticket graph" },
  { id = "review-code", artifact = "Intent + standards", short = "Separate dual audit" },
  { id = "prepare-pr", artifact = "READY / NOT READY", short = "Current gate check" },
]

[[extra.workbench.scenarios]]
key = "regression"
icon = "bug"
label = "Fix a regression"
status = "4 stages · Evidence first"
note = "Isolate a discriminating signal before changing code."
limit = "re-verify original signal on current revision"
steps = [
  { id = "diagnose", artifact = "Signal + root cause", short = "Reproduce & test" },
  { id = "tdd", artifact = "Regression test + fix", short = "Red-green-refactor" },
  { id = "review-code", artifact = "Intent + standards", short = "Audit change" },
  { id = "prepare-pr", artifact = "READY / NOT READY", short = "Current gate check" },
]

[[extra.workbench.scenarios]]
key = "review"
icon = "eye"
label = "Review a change"
status = "5 stages · Risk-scaled audit"
note = "Findings never authorize silent fixes; review-loop bounds repairs."
limit = "current-revision evidence; no silent merge"
steps = [
  { id = "assess-impact", artifact = "Caller & risk map", short = "Trace downstream risk" },
  { id = "review-code", artifact = "Intent + standards", short = "Dual audit" },
  { id = "test-change", artifact = "Isolated probes", short = "Challenge live code" },
  { id = "review-loop", artifact = "Adjudicated ledger", short = "Bounded fix loop" },
  { id = "prepare-pr", artifact = "READY / NOT READY", short = "Current gate check" },
]

[[extra.workbench.scenarios]]
key = "takeover"
icon = "git-pr"
label = "Take over a PR"
status = "4 stages · Rebuilt attribution"
note = "Verify inherited claims from live repo state first."
limit = "external pushes require explicit authority"
steps = [
  { id = "continue-work", artifact = "Takeover report", short = "Verified vs inherited" },
  { id = "update-pr", artifact = "Reassessment plan", short = "Update locally" },
  { id = "review-code", artifact = "Intent + standards", short = "Fresh diff audit" },
  { id = "prepare-pr", artifact = "READY / NOT READY", short = "Current gate check" },
]

[[extra.workbench.router_rules]]
pattern = "\\bmerge\\b|\\bauto[- ]?merge\\b|\\bship when green\\b"
label = "Simulated task"
status = "Authority boundary triggered · Auto-route stops at prepare-pr"
guard = "<strong>Natural-language merge request blocked from automatic routing:</strong> Per <code>routes.md</code>, requests like “merge PR #123 now” or “merge when green” never select <code>merge-pr</code>. Automatic routing stops at <code>prepare-pr</code>; inspect the separate <code>merge-pr</code> tile to view its direct-invocation contract."
note_template = "Simulated route for “{q}”. Readiness evidence never substitutes for direct merge invocation."
limit = "auto-route stops at prepare-pr; merge-pr requires direct host invocation naming one PR"
steps = [
  { id = "prepare-pr", artifact = "Current gate verdict (READY / NOT READY / UNKNOWN)", short = "Assess current readiness", gated = false },
  { id = "merge-pr", artifact = "Blocked from auto-routing", short = "Direct host invocation only", gated = true },
]

[[extra.workbench.router_rules]]
pattern = "\\b(bug|fail|crash|flaky|intermittent|slow|latency|perf|error|regression|broken|diagnos)\\b"
base_scenario = "regression"
status = "Simulated route · 4 stages (starts at diagnose)"
note_template = "Simulated route for “{q}”. Begins with isolating a discriminating failure signal."

[[extra.workbench.router_rules]]
pattern = "\\b(takeover|take over|abandon|delegate|handoff|orphan)\\b"
base_scenario = "takeover"
status = "Simulated route · 4 stages (starts at continue-work)"
note_template = "Simulated route for “{q}”. Reconstructs verified vs inherited claims with attribution preserved."

[[extra.workbench.router_rules]]
pattern = "\\b(comment|reply|bot finding)\\b"
label = "Draft PR comment"
status = "Simulated route · 1 stage (comment-pr)"
note_template = "Simulated route for “{q}”. Produces an evidence-backed draft without posting unless explicitly authorized."
limit = "drafting authorizes no external post; publishing requires explicit authority"
steps = [
  { id = "comment-pr", artifact = "Sourced comment draft", short = "Exact evidence & checks" },
]

[[extra.workbench.router_rules]]
pattern = "\\b(monitor|watch ci|watch pr|poll)\\b"
label = "Monitor PR"
status = "Simulated route · 1 stage (monitor-pr)"
note_template = "Simulated route for “{q}”. Reports observed state and supported event monitors or explicit limits."
limit = "observed events carry zero authority to modify code or PR state"
steps = [
  { id = "monitor-pr", artifact = "Observed PR state & monitor bounds", short = "Watch supported events" },
]

[[extra.workbench.router_rules]]
pattern = "\\b(impact|schema|caller|compat|migrat|downstream|breaking)\\b"
label = "Impact & design route"
status = "Simulated route · 4 stages (starts at assess-impact)"
note_template = "Simulated route for “{q}”. Maps downstream callers and assumptions before locking a contract."
limit = "impact and design outputs authorize no fixes or migrations until accepted"
steps = [
  { id = "assess-impact", artifact = "Cited caller & risk map", short = "Trace callers & assumptions" },
  { id = "codebase-design", artifact = "Ownership & interface contract", short = "Choose module seams" },
  { id = "write-spec", artifact = "Durable behavioral contract", short = "Lock acceptance checks" },
  { id = "prepare-pr", artifact = "READY / NOT READY verdict", short = "Current gate readiness" },
]

[[extra.workbench.router_rules]]
pattern = "\\b(prose|humaniz|release note|copyedit|wording|rewrite text|blog|docs tone)\\b"
label = "Prose review / edit"
status = "Simulated route · 1 stage (edit-prose)"
note_template = "Simulated route for “{q}”. Preserves meaning, voice, and protected technical strings."
limit = "named files are edited only with explicit authorization"
steps = [
  { id = "edit-prose", artifact = "Edited prose or findings without writes", short = "Tighten prose faithfully" },
]

[[extra.workbench.router_rules]]
pattern = "\\b(formal|concurrency|race|deadlock|invariant|state machine|tla)\\b"
label = "Formal invariant check"
status = "Simulated route · 3 stages (starts at domain-modeling)"
note_template = "Simulated route for “{q}”. Models consequential invariants with explicit bounds and assumptions."
limit = "bounded checks carry explicit assurance limits, never whole-system proof claims"
steps = [
  { id = "domain-modeling", artifact = "Term & state invariant model", short = "Clarify state meanings" },
  { id = "formal-verification", artifact = "Property ledger & counterexamples", short = "Check bounded invariants" },
  { id = "test-change", artifact = "Isolated adversarial probes", short = "Challenge live code" },
]

[[extra.workbench.router_rules]]
pattern = "\\b(research|api|docs|version|library|primary source|sdk)\\b"
label = "Research & implement"
status = "Simulated route · 2 stages (technical-research -> tdd)"
note_template = "Simulated route for “{q}”. Resolves version-matched primary sources before writing code."
limit = "research ends at cited findings and recommendation before implementation starts"
steps = [
  { id = "technical-research", artifact = "Cited version-matched findings", short = "Verify primary sources" },
  { id = "tdd", artifact = "Public-boundary tests & change", short = "Implement cited contract" },
]

[[extra.workbench.router_rules]]
pattern = "\\b(panel|high[- ]?risk|dispute|independent review)\\b"
label = "Independent review panel"
status = "Simulated route · 3 stages (starts at review-panel)"
note_template = "Simulated route for “{q}”. Coordinates risk-scaled independent reviewers and explicit independence limits."
limit = "consensus is not proof; unavailable evidence stays visible"
steps = [
  { id = "review-panel", artifact = "Separate reviewer reports & limits", short = "Coordinate risk-scaled panel" },
  { id = "review-loop", artifact = "Adjudicated findings ledger", short = "Bounded repair rounds" },
  { id = "prepare-pr", artifact = "READY / NOT READY verdict", short = "Current gate readiness" },
]

[[extra.workbench.router_rules]]
pattern = "\\b(review|audit|branch|diff|pr check)\\b"
base_scenario = "review"
status = "Simulated route · 5 stages (review & challenge)"
note_template = "Simulated route for “{q}”. Checks originating intent separately from repository standards."

[[extra.workbench.router_rules]]
pattern = "\\b(tdd|unit test|small fix|bounded behavior|regression test)\\b"
label = "Bounded test-first change"
status = "Simulated route · 2 stages (tdd -> review-code)"
note_template = "Simulated route for “{q}”. Skips heavy spec/ticket ceremony for clear, bounded behavior."
limit = "ask before adding mocks, fakes, or mock-only dependencies"
steps = [
  { id = "tdd", artifact = "Focused public-boundary tests + fix", short = "Red-green-refactor" },
  { id = "review-code", artifact = "Intent + standards findings", short = "Verify before handoff" },
]

[[extra.workbench.router_rules]]
pattern = "\\b(convention|setup|unfamiliar repo|onboard|steering)\\b"
label = "Repository onboarding"
status = "Simulated route · 2 stages (setup-project-workflow)"
note_template = "Simulated route for “{q}”. Discovers tracker, glossary, ADR, and verification conventions first."
limit = "discovery produces an evidence report; setup changes require explicit authorization"
steps = [
  { id = "setup-project-workflow", artifact = "Conventions map & gap report", short = "Discover repo conventions" },
  { id = "triage-incoming-work", artifact = "Agent-ready intake brief", short = "Classify ready work" },
]

[extra.workbench.router_fallback]
base_scenario = "feature"
status = "Simulated route · 6 stages (full discovery to merge-ready)"
note_template = "Simulated route for “{q}”. Starts at frame-problem to establish boundaries and an observable success check."

[extra.spotlight]
kicker = "MAIN ENTRYPOINT · AUTO-ROUTER"
title_html = "Start with <code>cstacked</code> — never guess which skill to pick."
copy_html = "Describe the engineering outcome, collection question, or prose task. The main <code>cstacked</code> auto-router inspects your workspace, picks the shortest suitable path across all 34 skills, and states every handoff artifact up front."
try_aria = "Try live auto-router examples"
try_label = "Try in workbench:"
action_contract_html = "Inspect <code>cstacked</code> contract"
action_contract_path = "/skills/cstacked/"
action_guide = "Read routing guide"
action_guide_path = "/docs/workflows/"

[[extra.spotlight.try_chips]]
label = "“fix retry bug”"
query = "fix retry bug"
tone = "default"

[[extra.spotlight.try_chips]]
label = "“audit schema impact”"
query = "audit schema impact"
tone = "default"

[[extra.spotlight.try_chips]]
label = "“merge PR #123 now”"
query = "merge PR #123 now"
tone = "brass"

[[extra.spotlight.pillars]]
num = "01"
name = "Shortest suitable path"
tone = "carbon"
desc_html = "Bounded work jumps straight to <code>tdd</code> or <code>diagnose</code>; multi-session work preserves spec, tickets, and review."

[[extra.spotlight.pillars]]
num = "02"
name = "Visible phase handoffs"
tone = "teal"
desc_html = "States the ordered route before loading each specialist, checks every artifact, and names what comes next."

[[extra.spotlight.pillars]]
num = "03"
name = "Hard stop before merge"
tone = "brass"
desc_html = "Automatic routing always ends at <code>prepare-pr</code>. Natural-language merge requests never invoke <code>merge-pr</code>."

[extra.ledger]
title = "A way to work, at every handoff."
desc = "Start where evidence is missing. Stop at concrete artifacts."
plate_tag = "PLATE 01 · WORKFLOW"
plate_hud = "ATKINSON 1-BIT · 280×180"
plate_algo = "ATKINSON"
plate_img = "images/plate-workflow.webp"
plate_width = 840
plate_height = 540
plate_alt = "Isometric Atkinson 1-bit pixel-dithered diagram of 6 ascending workflow monoliths linked by pine-teal bridges and a separate brass gate"
plate_caption = "6-stage monoliths & explicit gate"
plate_link_label = "routes.md"
plate_link_path = "/docs/workflows/"

[[extra.ledger.rows]]
stage = "Before code"
copy = "Scope, terms & risk."
icon = "compass"
accent = ""
stagger = "0ms"
chips = [
  { id = "frame-problem", tone = "", icon = "arrow-12" },
  { id = "domain-modeling", tone = "", icon = "arrow-12" },
  { id = "assess-impact", tone = "", icon = "arrow-12" },
  { id = "write-spec", tone = "", icon = "arrow-12" },
]

[[extra.ledger.rows]]
stage = "During build"
copy = "Isolate cause; build at seams."
icon = "code"
accent = ""
stagger = "60ms"
chips = [
  { id = "diagnose", tone = "", icon = "arrow-12" },
  { id = "tdd", tone = "", icon = "arrow-12" },
  { id = "implement-ticket", tone = "", icon = "arrow-12" },
  { id = "implement-spec", tone = "", icon = "arrow-12" },
]

[[extra.ledger.rows]]
stage = "At readiness"
copy = "Dual audit; stop before merge."
icon = "check-shield"
accent = "teal"
stagger = "120ms"
chips = [
  { id = "review-code", tone = "", icon = "arrow-12" },
  { id = "test-change", tone = "", icon = "arrow-12" },
  { id = "review-loop", tone = "", icon = "arrow-12" },
  { id = "prepare-pr", tone = "teal", icon = "arrow-12" },
]

[[extra.ledger.rows]]
stage = "Explicit gates"
copy = "Never triggered silently."
icon = "lock"
accent = "brass"
stagger = "180ms"
chips = [
  { id = "merge-pr", tone = "brass", icon = "lock-12" },
  { id = "focused-response", tone = "", icon = "arrow-12" },
  { id = "edit-prose", tone = "", icon = "arrow-12" },
  { id = "cstacked-preferences", tone = "", icon = "arrow-12" },
]

[extra.authority]
title = "The next step needs evidence."
lead = "Readiness never grants silent merge permission."
link_label = "Read Principles & boundaries"
link_path = "/docs/principles/"
plate_tag = "PLATE 02 · BOUNDARY"
plate_hud = "BAYER 8×8 · 280×172"
plate_algo = "BAYER 8×8"
plate_img = "images/plate-authority.webp"
plate_width = 840
plate_height = 516
plate_alt = "Bayer 8x8 pixel-dithered isometric calibration aperture ring in mint-teal locked by a solid warm-brass deadbolt keystone"
plate_caption = "Authority aperture & brass lock"
plate_link_label = "principles"
plate_link_path = "/docs/principles/"

[[extra.authority.items]]
code = "prepare-pr"
icon = "flag"
arrow_icon = "arrow"
tone = ""
action = "url"
target = "/skills/prepare-pr/"
stagger = "0ms"
desc_html = "<strong>Stops at readiness.</strong> <code>READY</code> · <code>NOT READY</code> · <code>UNKNOWN</code> — never merges."

[[extra.authority.items]]
code = "merge-pr"
icon = "lock"
arrow_icon = "route"
tone = "brass"
action = "simulate-merge"
target = ""
stagger = "65ms"
desc_html = "<strong>Outside auto-routing.</strong> Direct invocation naming one PR. Click to test guard."

[[extra.authority.items]]
code = "adapters/"
icon = "sliders"
arrow_icon = "arrow"
tone = ""
action = "url"
target = "/docs/installation/"
stagger = "130ms"
desc_html = "<strong>Reference-only in v0.0.3.</strong> Zero host config edits or hooks installed."

[[extra.authority.items]]
code = "cstacked@0.0.3"
icon = "check-shield"
arrow_icon = "arrow"
tone = ""
action = "url"
target = "/cli/"
stagger = "195ms"
desc_html = "<strong>Zero deps &amp; safe backups.</strong> No telemetry; timestamped backups on <code>--force</code>."

[extra.collection]
title = "34 skills, three source groups."
desc = "Flat installed paths by skill ID. Color-coded to match Plate 03."
plate_tag = "PLATE 03 · COLLECTION"
plate_hud = "ATKINSON 1-BIT · 280×172"
plate_algo = "ATKINSON"
plate_img = "images/plate-collection.webp"
plate_width = 840
plate_height = 516
plate_alt = "Isometric Atkinson 1-bit pixel-dithered 34-block matrix: 30 carbon engineering plinths, 1 warm-brass communication spire, and 3 pine-teal root columns"
plate_caption = "34-block source matrix"
plate_link_label = "30 · 1 · 3"
plate_link_path = "/skills/"

[[extra.collection.groups]]
count = "30"
name = "engineering"
tone = "carbon"
href = "/skills/?source=engineering"
stagger = "0ms"
desc_html = "Framing, specs, TDD, diagnosis, review &amp; PRs."

[[extra.collection.groups]]
count = "1"
name = "communication"
tone = "brass"
href = "/skills/edit-prose/"
stagger = "75ms"
desc_html = "<code>edit-prose</code> · sharpens copy, keeps literals."

[[extra.collection.groups]]
count = "3"
name = "root"
tone = "teal"
href = "/skills/?source=root"
stagger = "150ms"
desc_html = "<code>cstacked</code>, <code>focused-response</code>, <code>cstacked-preferences</code>."

[extra.install_banner]
title = "Install in one command."
desc_html = "Pinned native CLI (<code>Node &ge;24.24.0</code> or Bun) or GitHub <code>skills</code>."
primary_label = "Open CLI Builder"
primary_path = "/cli/"
secondary_label = "Install guide"
secondary_path = "/docs/installation/"

[[extra.install_banner.routes]]
bar = "Native npm CLI · v0.0.3"
copy_label = "Copy native"
copy_aria = "Copy native CLI install command"
sigil = "$ "
cmd = "bunx cstacked@0.0.3 install"

[[extra.install_banner.routes]]
bar = "GitHub route · skills CLI"
copy_label = "Copy GitHub"
copy_aria = "Copy GitHub skills install command"
sigil = "$ "
cmd = "bunx skills add Celestial-0/CStacked"
+++
