+++
title = "Engineering judgment, made inspectable."
description = "Explore 34 portable Agent Skills. Preview a workflow, inspect each handoff, or build an installation command for your agent."
template = "index.html"

[extra.hero]
title_plain = "Engineering judgment,"
title_em = "made inspectable."
lead_before = "Ask"
lead_token = "cstacked"
lead_token_path = "/skills/cstacked/"
lead_after = "to choose from 34 portable Agent Skills. Preview each step and see what the next skill needs."
primary_cta = "Explore 34 skills"
primary_cta_path = "/skills/"
cli_sigil = "$"
cli_cmd = "bunx {pkg_spec} install"
cli_copy_aria = "Copy quick install command"
install_note = "Use this command after npm publication, or"
source_label = "install from source"

[extra.workbench]
section_aria = "Interactive CStacked workflow and handoff simulator"
tablist_aria = "Workflow scenarios"
default_status = "6 stages · Ends at prepare-pr"
router_badge_label = "cstacked"
router_badge_tag = "AUTO-ROUTER"
router_badge_title = "Inspect the main cstacked auto-router skill"
router_badge_path = "/skills/cstacked/"
router_input_label = "Task to simulate"
router_placeholder = "Try “fix a bug”"
router_submit = "Route"
rail_aria = "Workflow stages"
view_aria = "Route view"
map_label = "Route map"
steps_label = "Steps"
trace_label = "Route details"
default_note = "Simulated example route."
prev_label = "Previous stage"
next_label = "Next stage"
key_input = "Input"
key_artifact = "Artifact"
key_limit = "Limit"
key_handoff = "Handoff"
prompt_bar = "Prompt"
prompt_sigil = "> "
copy_prompt_aria = "Copy example prompt"
inspect_link = "Inspect contract"
cli_link = "CLI Builder"
guides = [
  { key = "lean-source", label = "Source audit guide", path = "/docs/lean-audit/", anchor = "source" },
  { key = "lean-facts", label = "Saved facts guide", path = "/docs/lean-audit/", anchor = "saved" },
  { key = "verification", label = "Checks and evidence", path = "/docs/verification/" },
  { key = "resume", label = "Checkpoint guide", path = "/docs/workflows/", anchor = "resume" },
  { key = "closures", label = "Issue closures", path = "/docs/principles/", anchor = "pr-descriptions" },
  { key = "workflow", label = "Workflow guide", path = "/docs/workflows/" },
  { key = "principles", label = "Authority limits", path = "/docs/principles/" },
]
legend_aria = "Color logic legend"
hosts = ["universal", "codex", "claude-code", "opencode", "cursor"]
legend_carbon = "Structure"
legend_teal = "Active route"
legend_brass = "Explicit gate"

[extra.workbench.ui]
play_label = "Play route"
pause_label = "Pause"
replay_label = "Replay"
simulated_panel_aria = "Simulated task route"
tag_explicit_active = "EXPLICIT · ACTIVE"
tag_explicit = "EXPLICIT"
tag_active = "ACTIVE"
tag_gate = "GATE"
meta_explicit_prefix = "EXPLICIT · "
meta_phase_fallback = "Phase"
rail_aria_prefix = "Inspect "
rail_aria_blocked = "blocked explicit stage"
rail_aria_stage = "stage "
rail_caption_explicit = "EXPLICIT · "
handoff_gated = "Invoke the skill directly in your host for one PR. The skill checks the PR again."
handoff_prepare_pr = "Stop after the verdict. To merge, invoke merge-pr directly for one PR."
handoff_terminal = "Stop when the result meets the request."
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
note = "This example includes a request to check PR readiness. Reuse earlier work only after you check the evidence."
limit = "Start ticketing only after acceptance. Stop at the readiness verdict."
steps = [
  { id = "frame-problem", artifact = "Problem brief and success check", short = "Define the outcome" },
  { id = "write-spec", artifact = "Spec with acceptance checks", short = "Specify the behavior", handoff = "Pass the accepted spec to create-tickets only when you have permission to create tickets." },
  { id = "create-tickets", artifact = "Linked tickets", short = "Identify dependencies" },
  { id = "implement-spec", artifact = "Verified changes", short = "Integrate ready tickets", handoff = "Each ticket requires implement-ticket. For review, give review-code the integrated revision, spec and checks." },
  { id = "review-code", artifact = "Spec and standards findings", short = "Review the change" },
  { id = "prepare-pr", artifact = "READY / NOT READY / UNKNOWN", short = "Check the current PR" },
]

[[extra.workbench.scenarios]]
key = "regression"
icon = "bug"
label = "Fix a regression"
status = "4 stages · Evidence first"
note = "Reproduce the failure before you change the code. This example includes review and a PR readiness check."
limit = "Repeat the original check on the changed revision."
steps = [
  { id = "diagnose", artifact = "Failure and evidence of its cause", short = "Reproduce the failure" },
  { id = "tdd", artifact = "Regression test and fix", short = "Check the fix" },
  { id = "review-code", artifact = "Spec and standards findings", short = "Review the change" },
  { id = "prepare-pr", artifact = "READY / NOT READY / UNKNOWN", short = "Check the current PR" },
]

[[extra.workbench.scenarios]]
key = "review"
icon = "eye"
label = "Review a change"
status = "5 stages · Review and follow-up"
note = "This example includes a request to fix confirmed defects and check PR readiness. A review alone stops at the findings."
limit = "Check findings against the current revision. Fix only authorized defects."
steps = [
  { id = "assess-impact", artifact = "Caller & risk map", short = "Trace downstream risk" },
  { id = "review-code", artifact = "Spec and standards findings", short = "Check both separately" },
  { id = "test-change", artifact = "Isolated probes", short = "Challenge live code" },
  { id = "review-loop", artifact = "Findings and decisions", short = "Verify fixes in scope" },
  { id = "prepare-pr", artifact = "READY / NOT READY / UNKNOWN", short = "Check the current PR" },
]

[[extra.workbench.scenarios]]
key = "takeover"
icon = "git-pr"
label = "Take over a PR"
status = "4 stages · Check inherited work"
note = "Verify the current PR state and preserve contributor credit. This example includes an authorized update and review."
limit = "A takeover gives no permission to replace the PR or push changes."
steps = [
  { id = "continue-work", artifact = "Takeover report", short = "Check claims and credit", example = "Use continue-work to check the current state of PR #123. Verify inherited claims and identify the branch owner and contributors." },
  { id = "update-pr", artifact = "Current goal and change evidence", short = "Reassess the target branch", example = "Use update-pr to check whether PR #123 still meets its goal on the target branch. Verify the local change and report any gaps. Do not push." },
  { id = "review-code", artifact = "Spec and standards findings", short = "Review the current diff" },
  { id = "prepare-pr", artifact = "READY / NOT READY / UNKNOWN", short = "Check the current PR" },
]

[[extra.workbench.scenarios]]
key = "lean-source"
search_only = true
label = "Audit Lean source"
status = "1 stage · Lean 4 source audit"
note = "Audit a local Lean 4 theorem only in a trusted project. Check for scripts/lean-audit.ts. CStacked v0.0.3 does not include the Lean audit scripts."
limit = "Lean and Lake can run code with your permissions. The temporary copy provides no sandbox. The audit does not install tools."

[[extra.workbench.scenarios.steps]]
id = "formal-verification"
guide = "lean-source"
short = "Audit a local Lean 4 theorem"
input = "--file Demo.lean --theorem Demo.addZero"
artifact = "report.md and facts.json"
output = "The report shows the theorem, promise and trust findings. It gives the kernel replay status separately from elaboration."
limit_badge = "Source audit"
authority = "Local Lean and Lake must both report Lean v4.37.1 and match any project pin. Missing or incompatible tools give BLOCKED."
handoff = "Compare the statement with the promise. Read the verdict and replay status in report.md. Keep facts.json for a later assessment."
example = "Use formal-verification to audit Demo.addZero in Demo.lean. Check that adding zero on the right preserves each natural number. Report the assumptions and kernel replay status."

[[extra.workbench.scenarios]]
key = "lean-facts"
search_only = true
label = "Recheck Lean facts"
status = "1 stage · Saved Lean evidence"
note = "To reassess saved evidence without Lean, supply a trusted format 2 facts.json file. Omit --file and --theorem."
limit = "Use a copy that includes scripts/lean-audit.ts. A verdict from saved evidence cannot verify the current source."

[[extra.workbench.scenarios.steps]]
id = "formal-verification"
guide = "lean-facts"
short = "Reassess a saved Lean audit"
input = "--facts facts.json"
artifact = "Verdict from saved facts"
output = "The audit checks the saved facts for consistency and calculates the verdict again. The report identifies the original evidence and replay status."
limit_badge = "Historical evidence"
authority = "This check runs without Lean or Lake. It skips kernel replay and gives no new evidence about the current source."
handoff = "For current evidence or a different theorem, request a new source audit."
example = "Use formal-verification to reassess the saved evidence with --facts facts.json. Report the verdict and mark the original replay as historical."

# The first match selects an example. A question about a skill can mention a gated action.
[[extra.workbench.router_rules]]
pattern = '^cstacked$|^(?:(?:use cstacked to )?(?:choose|recommend) (?:an? |the )?(?:cstacked )?skill|which (?:cstacked )?skill|(?:what (?:does|is)|how (?:do i|to) (?:invoke|use)) (?:the )?[`"“]?[$/@]?(?:[a-z]+-[a-z-]+|tdd|cstacked))\b'
label = "Choose a skill"
status = "1 stage · Collection help"
note_template = "The router can recommend a skill without starting the work. A catalog entry alone cannot confirm installation."
limit = "If the contract cannot be verified, label the recommendation as unverified."

[[extra.workbench.router_rules.steps]]
id = "cstacked"
short = "Find the right skill"
artifact = "Skill recommendation"
output = "The answer names a skill and explains how to invoke it. An unverified recommendation identifies the catalog as its source."
authority = "A question about a skill gives no permission to run it."
example = "Which CStacked skill can help me investigate a failing test? Show one example. Stop after the recommendation."
handoff = "Stop after the answer."

[[extra.workbench.router_rules]]
pattern = '\b(?:auto[- ]?merge|ship when green|merge-pr|mergeable|be merged)\b|(?<!\bon )\bmerge\b(?! (?:risks?|base|conflicts?)\b)'
label = "Simulated task"
status = "Automatic routing stops at prepare-pr"
guard = "<strong>Automatic routing stops at <code>prepare-pr</code>.</strong> To inspect <code>merge-pr</code>, select the lock. To request a merge, invoke the skill directly in your host. Name exactly one PR in the invocation."
note_template = "This simulation cannot invoke a skill. A READY verdict gives no permission to merge."
limit = "Automatic routing stops at prepare-pr. In your host, invoke merge-pr directly for exactly one PR."
steps = [
  { id = "prepare-pr", artifact = "Current gate verdict (READY / NOT READY / UNKNOWN)", short = "Assess current readiness", gated = false },
  { id = "merge-pr", artifact = "Blocked from auto-routing", short = "Direct host invocation only", gated = true },
]

# Keep direct requests for one skill ahead of general task keywords.
[[extra.workbench.router_rules]]
pattern = '^(?:use )?cstacked-preferences\b'
label = "Check a preference"
status = "1 stage · Shared preferences"
note_template = "Check which defaults apply to this task and how the project rules affect them."
limit = "Consulting a preference does not change stored settings."
steps = [
  { id = "cstacked-preferences", artifact = "Applicable preferences", short = "Check the shared defaults", guide = "principles" },
]

[[extra.workbench.router_rules]]
pattern = '^(?:use )?focused-response\b'
label = "Focus a response"
status = "1 stage · Response style"
note_template = "Give the result first. Keep the evidence and any limits that affect the next action."
limit = "Apply the style only for the requested duration."
steps = [
  { id = "focused-response", artifact = "Focused answer", short = "Lead with the result", guide = "principles" },
]

[[extra.workbench.router_rules]]
pattern = '^(?:use )?improve-architecture\b'
label = "Assess the architecture"
status = "1 stage · Architecture survey"
note_template = "Trace a change through the affected modules. Compare the cost and risks of each proposed improvement."
limit = "A survey gives no permission to refactor the code."
steps = [
  { id = "improve-architecture", artifact = "Proposals with costs and checks", short = "Compare improvements" },
]

[[extra.workbench.router_rules]]
pattern = '^(?:use )?prototype\b'
label = "Test a design choice"
status = "1 stage · Design experiment"
note_template = "Use an isolated experiment when inspection cannot settle a design question. Record the result and its limits."
limit = "Keep the experiment separate from production code."
steps = [
  { id = "prototype", artifact = "Observations and limits", short = "Test one design question" },
]

[[extra.workbench.router_rules]]
pattern = '^(?:use )?review-session\b'
label = "Review a session"
status = "1 stage · Session review"
note_template = "Find at least two examples of the same correction. Propose the smallest change that could prevent it."
limit = "Changes to shared instructions require explicit permission."
steps = [
  { id = "review-session", artifact = "Repeated corrections and a proposal", short = "Compare corrections" },
]

[[extra.workbench.router_rules]]
pattern = '^(?:use )?frame-problem\b'
label = "Define the problem"
status = "1 stage · Problem brief"
note_template = "Define the expected result, constraints and a check for success. Identify any open decisions."
limit = "Stop after the brief unless the request includes further work."
steps = [
  { id = "frame-problem", artifact = "Problem brief and success check", short = "Define the outcome" },
]

[[extra.workbench.router_rules]]
pattern = '^(?:use )?diagnose\b'
label = "Investigate a failure"
status = "1 stage · Diagnosis"
note_template = "Reproduce the failure and test possible causes. Identify what the evidence supports."
limit = "A request for diagnosis alone leaves the code unchanged."
steps = [
  { id = "diagnose", artifact = "Failure and evidence of its cause", short = "Isolate the cause" },
]

[[extra.workbench.router_rules]]
pattern = '\b(trusted (?:skill|handoff)s?|destination (?:skill|check)|skill (?:identity|origin|collision|conflict|unavailable|handoff)|verify (?:a |the )?(?:skill|handoff)|(?:missing|unavailable) skill|same[- ]name)\b'
label = "Check a handoff"
status = "1 stage · Verify the destination"
note_template = "Check the skill ID and collection against trusted host metadata, a trusted manifest or a known checkout. A name alone cannot show the origin."
limit = "Respect access denials. Keep the input for a blocked phase. Independent authorized work can continue."

[[extra.workbench.router_rules.steps]]
id = "cstacked"
guide = "principles"
short = "Verify the destination skill"
artifact = "Verified destination or BLOCKED"
output = "The handoff identifies the goal, success check, workspace, revision, evidence, permissions and one next action."
authority = "If the agent cannot identify or access the correct copy, that phase is BLOCKED. The agent must not bypass a denial."
handoff = "For a blocked phase, keep the input and identify the missing skill or path."
example = "Use cstacked to verify the origin of review-code before a handoff. Two copies have the same name. Keep the review input if you cannot verify the CStacked copy."

# A source audit can mention facts.json as an output. Explicit input flags take priority.
[[extra.workbench.router_rules]]
pattern = '--facts\b'
base_scenario = "lean-facts"

[[extra.workbench.router_rules]]
pattern = '\.lean\b|--theorem\b|\blean(?: ?4)? source\b'
base_scenario = "lean-source"

[[extra.workbench.router_rules]]
pattern = '\b(facts\.json|lean(?: ?4)? (?:audit )?facts|saved (?:lean(?: ?4)? )?(?:(?:audit|proof|theorem) )?(?:facts|evidence|audit|proof)|(?:historical|offline|earlier|previous|existing) (?:lean(?: ?4)? )?audit)\b'
base_scenario = "lean-facts"

[[extra.workbench.router_rules]]
pattern = '\b(lean(?: ?4)?|theorem|leanchecker|proof audit|audit (?:a |the )?proof)\b'
base_scenario = "lean-source"

[[extra.workbench.router_rules]]
pattern = '\b(formal|concurren(?:t|cy)|race|deadlock|invariants?|state[- ](?:machine|model)|tla|bounded model|model (?:a |the )?(?:retry|retries|check|checking)|counterexample|trigger reachability)\b'
label = "Check a bounded model"
status = "1 stage · Bounded model"
note_template = "Map each transition to the code. Check each relevant code path for a corresponding transition or an explicit exclusion."
limit = "A model result applies only within the stated bounds and assumptions. An abstract trace alone cannot establish a defect."

[[extra.workbench.router_rules.steps]]
id = "formal-verification"
guide = "verification"
short = "Model concurrent retries"
artifact = "Property and assumption ledger"
output = "The ledger gives the bounds, assumptions and trigger reachability. It maps the model to the code and records any counterexample."
limit_badge = "Bounded model"
authority = "A passing model cannot prove that the implementation is correct. Record any behavior the model excludes."
handoff = "With permission, replay a counterexample against the real code before you report a defect."
example = "Use formal-verification to model two workers that can each retry one import once. Can they submit it twice? Show whether the retry is reachable and map each transition to the code."

[[extra.workbench.router_rules]]
pattern = '\bresearch\b.{0,80}\b(?:write|draft|save)\b.{0,32}\bspec(?:ification)?\b'
label = "Research and draft a spec"
status = "2 stages · Research and specification"
note_template = "An API limit sets the largest request size. The owner decides whether to split or reject a larger import."
limit = "Keep the cited limit and the owner’s decision separate. Hold only the requirements that depend on an open choice."
steps = [
  { id = "technical-research", artifact = "API limit and source", short = "Check the API limit", handoff = "Give write-spec the version, citation and owner’s decision once the owner chooses how to handle larger imports." },
  { id = "write-spec", artifact = "Draft and acceptance checks", short = "Describe the agreed behavior", handoff = "Report acceptance separately. A draft alone gives no permission to create tickets." },
]

[[extra.workbench.router_rules]]
pattern = '\b(?:research|verify|check)\b.{0,80}\b(?:and|then) (?:implement|build|add)\b'
label = "Research and implement"
status = "2 stages · Research and implementation"
note_template = "Research stops at the report. Start the requested implementation only after the owner resolves any open product decision."
limit = "Cite each fact for the version in use. Record the owner’s decision separately."
steps = [
  { id = "technical-research", artifact = "Cited facts and open choices", short = "Check primary sources", handoff = "Give tdd the verified facts, agreed behavior and verification plan when the decision is settled." },
  { id = "tdd", artifact = "Change and test results", short = "Test the agreed behavior", example = "Use tdd to split imports at the verified API batch limit. Check the behavior at the limit and one item above it." },
]

[[extra.workbench.router_rules]]
pattern = '\b(research|primary sources?|version[- ]matched|compatibility rule|sqlite version|release notes for)\b'
label = "Research a technical question"
status = "1 stage · Technical research"
note_template = "Check the component the application uses. Cite the primary source for each version that changes the answer."
limit = "A recommendation leaves product decisions with the owner. Keep work that needs a decision on hold."
steps = [
  { id = "technical-research", artifact = "Cited facts and remaining uncertainty", short = "Check the version in use", handoff = "If a product choice remains open, give the owner the facts, versions, citations and options." },
]

[[extra.workbench.router_rules]]
pattern = '^(?:please )?(?:plan|ready work)\b|\b(plan-project|planning|(?:project|migration) plan|(?:resume|revisit) (?:the |this )?plan|child tickets|ready tasks|execution blockers|open decisions)\b'
label = "Plan a project"
status = "1 stage · Decisions and ready work"
note_template = "Check the prerequisites for each decision. If no ticket is ready, check the remaining scope for work without a ticket."
limit = "A complete map can still show that execution is BLOCKED. Hold only the work that depends on an open decision."
steps = [
  { id = "plan-project", artifact = "Blockers and ready tasks", short = "Plan work across sessions", handoff = "Give the owner the next question that has all its inputs. Keep independent work on the ready list." },
]

[[extra.workbench.router_rules]]
pattern = '\b(write-spec|(?:draft|save|write|prepare) (?:an? |the |this )?(?:\w+ )?spec(?:ification)?)\b'
label = "Write a specification"
status = "1 stage · Draft a spec"
note_template = "Record each cited fact separately from the owner’s decision. Give an observable check for each requirement."
limit = "A draft can be complete while acceptance is pending. Save it only on request."
steps = [
  { id = "write-spec", artifact = "Spec and acceptance status", short = "Define observable behavior", handoff = "Hold ticketing until the spec is accepted and you have permission to create tickets." },
]

[[extra.workbench.router_rules]]
pattern = '\b(create-tickets|(?:create|write|split into|break into) (?:the |linked )?tickets|break down (?:an? |the |this )?(?:accepted )?spec|no tickets|without tickets)\b'
label = "Break down an accepted spec"
status = "1 stage · Linked tickets"
note_template = "Confirm acceptance and permission to create tickets. Keep a check for each requirement."
limit = "Ticket creation alone gives no permission to implement the change."
steps = [
  { id = "create-tickets", artifact = "Tickets with dependencies and checks", short = "Split the accepted spec" },
]

[[extra.workbench.router_rules]]
pattern = '\b(implement-spec|ticket graph|(?:implement|execute|resume) (?:an? |the |this )?(?:accepted )?(?:\w+ )?spec(?:ification)?)\b'
label = "Implement a spec"
status = "1 stage · Integrate ready tickets"
note_template = "Use implement-ticket for each assignment, even when one agent handles the tickets in sequence."
limit = "Before you resume a ticket, check the current files, the starting revision and the evidence for its prerequisites."
steps = [
  { id = "implement-spec", artifact = "Integrated changes and check results", short = "Execute the existing ticket graph", handoff = "For a requested review, give review-code the integrated revision, spec, tickets and check results." },
]

[[extra.workbench.router_rules]]
pattern = '\b(implement-ticket|(?:implement|complete|work on|pick up) (?:one |an? |the |this )?(?:ready )?ticket|single ticket|ready ticket)\b'
label = "Implement a ticket"
status = "1 stage · One ready ticket"
note_template = "Check the ticket against its parent scope and current blockers. Verify the changed behavior on the current revision."
limit = "Preserve unrelated edits. Stop before staging if the ticket change cannot be isolated."
steps = [
  { id = "implement-ticket", artifact = "Ticket change and verification evidence", short = "Verify one ready ticket" },
]

[[extra.workbench.router_rules]]
pattern = '\b(resume|continue-work(?!\b.{0,60}\bcheckpoint\b)|continue (?:this |the )?(?:branch|work|pr|thread)|restore (?:a |the )?checkpoint)\b'
label = "Resume work"
status = "1 stage · Check current state"
note_template = "Read the current PR status even if the head commit is unchanged. Verify inherited claims before you act."
limit = "A checkpoint grants no authority. Do not push to a closed or merged PR."
steps = [
  { id = "continue-work", artifact = "Verified state and open checks", short = "Rebuild the current state", guide = "resume", example = "Use continue-work to resume PR #123 from this checkpoint. Check whether the PR is still open and verify its base, head, checks and ownership.", handoff = "For a requested update to an open PR, pass the current evidence to update-pr." },
]

[[extra.workbench.router_rules]]
pattern = '\b(checkpoint|dated handoff|handoff (?:report|note|summary))\b'
label = "Prepare a checkpoint"
status = "1 stage · Dated checkpoint"
note_template = "Record when you collected each observation. Identify what to check again when work resumes."
limit = "Save a checkpoint only with permission to write. Stop after a checkpoint-only request."

[[extra.workbench.router_rules.steps]]
id = "continue-work"
guide = "resume"
short = "Record the current evidence"
artifact = "Dated checkpoint"
output = "The checkpoint records the revision, local changes, owners, evidence times, blockers and fields to check again."
authority = "A checkpoint gives no permission to act. Save it only with permission to write."
example = "Use continue-work to draft a checkpoint for PR #123 in chat. Record when you collected the evidence and which checks to repeat."

[[extra.workbench.router_rules]]
pattern = '\b(takeover|take over|abandon(?:ed)?|delegate(?:d)?|handoff|orphan(?:ed)?)\b'
base_scenario = "takeover"

[[extra.workbench.router_rules]]
pattern = '\b(comment|reply|bot finding)\b'
label = "Draft PR comment"
status = "1 stage · Draft a PR comment"
note_template = "Cite the relevant source and give a check that the reviewer can repeat."
limit = "Posting the draft requires explicit permission."
steps = [
  { id = "comment-pr", artifact = "Sourced comment draft", short = "Exact evidence & checks" },
]

[[extra.workbench.router_rules]]
pattern = '\b(monitor|watch (?:the )?(?:ci|pr|checks)|poll)\b'
label = "Monitor PR"
status = "1 stage · Monitor a PR"
note_template = "Identify the events the host can monitor. Report any gaps in coverage."
limit = "Permission to monitor a PR gives no permission to change it."
steps = [
  { id = "monitor-pr", artifact = "Observed PR state & monitor bounds", short = "Watch supported events" },
]

[[extra.workbench.router_rules]]
pattern = '\b(issue closures?|closing directives?|which issues?\b.{0,64}\bclose|(?:rewrite|compare|revise|review|edit|update)(?=\b.{0,72}\b(?:pr|pull request)\b)(?=.{0,72}\b(?:descriptions?|bodies|body)\b)|(?:existing pr|pr #?\d+) (?:description|body)|pr (?:descriptions|bodies))\b'
label = "Compare PR descriptions"
status = "1 stage · Check issue closures"
note_template = "Compare each proposal with the original. Distinguish issue references from directives that close issues on the target branch."
limit = "Before authorized publication, check the live text, base, head and closure rules again. Stop if an input changed."

[[extra.workbench.router_rules.steps]]
id = "update-pr"
guide = "closures"
short = "Compare existing PR descriptions"
artifact = "Lost, new and unknown issue closures"
output = "For each proposal, the comparison lists the issue closures it adds or removes. It identifies unknown effects and changes to inactive directives."
authority = "A comparison alone leaves the branch unchanged and runs no tests. Publication requires approval for the exact PR and text."
example = "Use update-pr to compare the original description of PR #123 with these drafts. List lost, new and unknown issue closures for each draft. Do not publish."

[[extra.workbench.router_rules]]
pattern = '\b(update-pr|rebase|backport|(?:stale|old|older|reassess|update|repair|fix) (?:an? |the |this )?(?:pr|pull request)|(?:pr|pull request) (?:#?\d+ )?(?:update|ci|failure)|fix (?:failing )?ci|review follow-up)\b'
label = "Reassess a PR"
status = "1 stage · Reassess the original goal"
note_template = "Check the actual target branch and related PRs. A fix on the main branch can still require a backport."
limit = "Check the base and head again before an authorized push. Stop if either changed."

[[extra.workbench.router_rules.steps]]
id = "update-pr"
guide = "principles"
short = "Reassess the PR and classify failures"
artifact = "Goal assessment and current checks"
example = "Use update-pr to reassess PR #123 against its current target branch. Check whether the original goal still applies and classify the CI failure. Do not push."
handoff = "If the goal changed or another PR already meets it, ask the owner how to proceed."

[[extra.workbench.router_rules]]
pattern = '\b(create-pr|(?:draft|write|open|create|new) (?:an? |the |this )?(?:new |draft )?(?:pr|pull request)|(?:pr|pull request) (?:description|body|draft|title))\b'
label = "Prepare a new PR"
status = "1 stage · New PR"
note_template = "Start the description with the problem and the new behavior. Distinguish the committed diff from local changes."
limit = "Creation requires an explicit request. If the result is uncertain, check for a matching PR before any retry."
steps = [
  { id = "create-pr", artifact = "Title, description and evidence", short = "Draft a new PR", guide = "principles", handoff = "Stop after a draft. For requested creation, verify the PR identity and report the creation result separately." },
]

[[extra.workbench.router_rules]]
pattern = '\b(prepare-pr|readiness(?! for implementation)|prepare (?:a |the |this )?pr|ready for (?:review|release)|get .{0,48}ready)\b'
label = "Check PR readiness"
status = "1 stage · Check the current PR"
note_template = "Check the PR identity, base, head, reviews and required checks again before the verdict."
limit = "A READY verdict gives no permission to merge."
steps = [
  { id = "prepare-pr", artifact = "READY / NOT READY / UNKNOWN", short = "Assess current readiness" },
]

[[extra.workbench.router_rules]]
pattern = '\b(conventions?|setup|unfamiliar repo|onboard(?:ing)?|steering|discover (?:the )?(?:tracker|workflow))\b'
label = "Discover project conventions"
status = "1 stage · Project conventions"
note_template = "Check the tracker, glossary, decision records, verification commands and project instructions. Identify commands that did not run."
limit = "Discovery alone leaves the project unchanged. After authorized setup, check the saved files and make sure a second run changes nothing."
steps = [
  { id = "setup-project-workflow", artifact = "Conventions and evidence gaps", short = "Find the project rules", handoff = "For a pending task, return the map to the skill that requested it. Otherwise, stop after discovery." },
]

[[extra.workbench.router_rules]]
pattern = '\b(triage|classify (?:incoming )?(?:work|issues?))\b'
label = "Triage incoming work"
status = "1 stage · Triage"
note_template = "Use the project’s own status names. Identify open questions before you mark work ready."
limit = "Classification alone gives no permission to implement a change."
steps = [
  { id = "triage-incoming-work", artifact = "Intake brief with blockers", short = "Classify incoming work" },
]

[[extra.workbench.router_rules]]
pattern = '\b(prose|humaniz(?:e|ing)|release notes?|copyedit|wording|rewrite text|blog|docs tone)\b'
label = "Review or edit prose"
status = "1 stage · Prose"
note_template = "Preserve the meaning, voice, layout and literal commands. For a review, give findings only."
limit = "Edit files only with permission."
steps = [
  { id = "edit-prose", artifact = "Edited text or review findings", short = "Preserve meaning and voice" },
]

[[extra.workbench.router_rules]]
pattern = '\b(domain[- ]model(?:ing)?|terminology|glossary|conflicting (?:terms|states)|(?:reverse|supersede) (?:an? |the )?(?:adr|decision))\b'
label = "Resolve conflicting terms"
status = "1 stage · Domain model"
note_template = "Use an example to distinguish the possible meanings of an uncertain term. Check it against the project’s records and code."
limit = "A conflict alone gives no permission to replace an accepted decision. Record an accepted reversal only within scope."
steps = [
  { id = "domain-modeling", artifact = "Terms, states and unresolved conflicts", short = "Compare local meanings" },
]

[[extra.workbench.router_rules]]
pattern = '\b(codebase[- ]design|module (?:boundar(?:y|ies)|interface|ownership)|caller flow|design (?:an? |the )?(?:api|interface|module)|verification seam)\b'
label = "Compare interface designs"
status = "1 stage · Interface design"
note_template = "Trace a real caller through each proposed interface. Show who handles a partial failure and what the caller must still do."
limit = "Compare the options with a local change. A design proposal gives no permission to implement it."
steps = [
  { id = "codebase-design", artifact = "Interface and ownership proposal", short = "Trace callers and recovery" },
]

[[extra.workbench.router_rules]]
pattern = '\b(panel|high[- ]?risk|dispute|independent review)\b'
label = "Independent review panel"
status = "1 stage · Independent review"
note_template = "Match the review to the risk. Report where reviewers shared evidence or could not run a check."
limit = "A review alone gives no permission to fix defects or prepare delivery."
steps = [
  { id = "review-panel", artifact = "Reviewer reports and limits", short = "Compare independent findings" },
]

[[extra.workbench.router_rules]]
pattern = '\b(impact|schema|callers?|compat|downstream|breaking)\b'
label = "Assess the impact of a change"
status = "1 stage · Downstream impact"
note_template = "Trace the proposed change to callers and dependencies. Identify the assumptions that still need a check."
limit = "An impact assessment gives no permission to change the schema or migrate data."
steps = [
  { id = "assess-impact", artifact = "Caller and risk map", short = "Trace the effects on callers", handoff = "If the change requires an interface decision, give codebase-design the caller map and risks." },
]

[[extra.workbench.router_rules]]
pattern = '\b(one[- ](?:time|off) (?:check|command|verification)|run (?:the |this )?(?:check|command) once)\b'
label = "Run an existing check"
status = "1 stage · One-time check"
note_template = "Identify the target, expected result and existing command. Leave the verification procedure unchanged."
limit = "Use verification-skill only for a requested reusable procedure."

[[extra.workbench.router_rules.steps]]
id = "cstacked"
guide = "verification"
short = "Use the existing command once"
artifact = "Check result and limits"
output = "The report gives the command, revision, expected result, actual result and limits."
authority = "Run an existing command only when the target and permission are clear."
example = "Use cstacked to run the check once on this revision. Compare the result with the expected behavior. Leave the procedure unchanged."

[[extra.workbench.router_rules]]
pattern = '\b(verification-skill|(?:repeatable|reusable) (?:verification |test )?(?:checks?|procedure)|verification procedure)\b'
label = "Create a verification procedure"
status = "1 stage · Repeatable check"
note_template = "Record the inputs, commands, observations and limits. Identify a procedure that has not run as a draft."
limit = "For a one-time check, run the existing command and keep the procedure unchanged."
steps = [
  { id = "verification-skill", artifact = "Procedure and run record", short = "Check the real application", guide = "verification" },
]

[[extra.workbench.router_rules]]
pattern = '\b(test-change|challenge (?:a |the |this )?(?:change|claim))\b'
label = "Test a claim"
status = "1 stage · Check a claim"
note_template = "Try to reproduce the reported behavior with the real implementation. Identify any conditions you could not check."
limit = "Keep the implementation and existing tests unchanged."
steps = [
  { id = "test-change", artifact = "Reproduction and findings", short = "Check the reported behavior" },
]

[[extra.workbench.router_rules]]
pattern = '\b(review[- ]loop|re-review|review rounds?)\b'
label = "Review fixes"
status = "1 stage · Review fixes"
note_template = "Check each finding against the current code. Record the result of each review round."
limit = "Fix only authorized defects. Stop at the agreed number of rounds."
steps = [
  { id = "review-loop", artifact = "Findings and verification results", short = "Verify the fixes in scope" },
]

[[extra.workbench.router_rules]]
pattern = '\b(bugs?|fail(?:ing|s|ed|ures?)?|crash(?:es)?|flaky|intermittent|slow|latency|perf(?:ormance)?|errors?|regression(?! (?:test|check))|broken|diagnos(?:e|is))\b'
base_scenario = "regression"

[[extra.workbench.router_rules]]
pattern = '\b(tdd|unit tests?|small fix|bounded behavior|regression tests?|test[- ]first)\b'
label = "Test a small change"
status = "1 stage · Test first"
note_template = "For a small change, a short contract and verification plan in chat can be enough. Add review when risk or the request calls for it."
limit = "Ask before adding a mock, fake, stub or dependency used only for a substitute."
steps = [
  { id = "tdd", artifact = "Focused tests and verified change", short = "Test the public behavior" },
]

[[extra.workbench.router_rules]]
pattern = '\b(review (?:a |the |this )?change|review and (?:fix|prepare)|review with fixes)\b'
base_scenario = "review"

[[extra.workbench.router_rules]]
pattern = '\b(review|audit|branch|diff|pr check)\b'
label = "Review code"
status = "1 stage · Review findings"
note_template = "Check the current diff against the specification and the project’s standards separately."
limit = "Review alone stops at the findings."
steps = [
  { id = "review-code", artifact = "Spec and standards findings", short = "Review the current revision" },
]

[[extra.workbench.router_rules]]
pattern = '\b(api|docs|versions?|library|sdk)\b'
label = "Check an API contract"
status = "1 stage · Technical research"
note_template = "Check primary sources for the version the application uses. Keep facts separate from product decisions."
limit = "Stop after the report. Implementation requires a separate request or an existing instruction to continue."
steps = [
  { id = "technical-research", artifact = "Versioned findings and citations", short = "Verify the API contract" },
]

[extra.workbench.router_fallback]
base_scenario = "feature"
status = "6 stages · Example feature route"
note_template = "For “{q}”, the workbench shows a feature example. Agree on the outcome and success check before you choose more phases."

[extra.spotlight]
kicker = "MAIN ENTRYPOINT · AUTO-ROUTER"
title_html = "Give <code>cstacked</code> the outcome you need."
copy_html = "Ask which skill fits your task, or ask the agent to do the work. For a question alone, the agent recommends a skill and stops. The workbench shows example routes. It does not run skills or read your files."
try_aria = "Simulate a task in the workbench"
try_label = "Try an example"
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
label = "“plan a migration”"
query = "plan a migration"
tone = "default"

[[extra.spotlight.try_chips]]
label = "“verify a handoff”"
query = "verify a handoff"
tone = "default"

[[extra.spotlight.try_chips]]
label = "“research API limits”"
query = "research API limits"
tone = "default"

[[extra.spotlight.try_chips]]
label = "“compare PR bodies”"
query = "compare PR bodies"
tone = "default"

[[extra.spotlight.try_chips]]
label = "“merge PR #123 now”"
query = "merge PR #123 now"
tone = "brass"

[[extra.spotlight.pillars]]
num = "01"
name = "Choose the shortest route"
tone = "carbon"
desc_html = "Start with <code>diagnose</code> for a failure or <code>tdd</code> for a small behavior change. For work across sessions, keep the brief, accepted spec and linked tickets."

[[extra.spotlight.pillars]]
num = "02"
name = "Verify each handoff"
tone = "teal"
desc_html = "Before execution, the agent checks the skill ID and collection against a trusted source. If the correct copy is unavailable, the agent keeps the input and marks that phase <code>BLOCKED</code>."

[[extra.spotlight.pillars]]
num = "03"
name = "Stop before a merge"
tone = "brass"
desc_html = "For delivery, automatic routing stops at <code>prepare-pr</code>. To merge, invoke <code>merge-pr</code> directly for one PR in your host. The skill checks the PR again."

[extra.ledger]
title = "What does each step produce?"
desc = "Select a point on the diagram to follow a feature from the first brief to a pull request. Open a skill to see its inputs and results."
plate_tag = "PLATE 01 · WORKFLOW"
plate_hud = "ATKINSON 1-BIT · 280×180"
plate_algo = "ATKINSON"
plate_img = "images/plate-workflow.webp"
plate_width = 840
plate_height = 540
plate_alt = "Isometric Atkinson 1-bit pixel-dithered diagram of 6 ascending workflow monoliths linked by pine-teal bridges and a separate brass gate"
plate_caption = "Six stages and a separate merge step"
plate_link_label = "Workflow guide"
plate_link_path = "/docs/workflows/"
plate_points = [
  { x = 18, y = 29, stem = 22, tone = "carbon", label = "Define the problem", text = "The first two stages produce a problem brief and a spec. The spec defines an outcome you can test." },
  { x = 43, y = 19, stem = 22, tone = "carbon", label = "Build from the spec", text = "With permission, split the accepted spec into linked tickets. The implement-spec skill uses implement-ticket for each assignment." },
  { x = 68, y = 14, stem = 14, tone = "teal", label = "Check readiness", text = "After review, prepare-pr checks the current revision. Even if the verdict is READY, automatic routing stops at prepare-pr." },
  { x = 86, y = 43, stem = 24, tone = "brass", label = "Request a merge", text = "The separate brass block represents merge-pr. You must invoke merge-pr directly for exactly one PR." },
]

[[extra.ledger.rows]]
stage = "Before code"
copy = "Agree on terms and scope."
icon = "compass"
accent = ""
chips = [
  { id = "frame-problem", tone = "", icon = "arrow-12" },
  { id = "domain-modeling", tone = "", icon = "arrow-12" },
  { id = "assess-impact", tone = "", icon = "arrow-12" },
  { id = "write-spec", tone = "", icon = "arrow-12" },
]

[[extra.ledger.rows]]
stage = "During build"
copy = "Test each ticket change."
icon = "code"
accent = ""
chips = [
  { id = "diagnose", tone = "", icon = "arrow-12" },
  { id = "tdd", tone = "", icon = "arrow-12" },
  { id = "implement-ticket", tone = "", icon = "arrow-12" },
  { id = "implement-spec", tone = "", icon = "arrow-12" },
]

[[extra.ledger.rows]]
stage = "At readiness"
copy = "Check the current revision."
icon = "check-shield"
accent = "teal"
chips = [
  { id = "review-code", tone = "", icon = "arrow-12" },
  { id = "test-change", tone = "", icon = "arrow-12" },
  { id = "review-loop", tone = "", icon = "arrow-12" },
  { id = "prepare-pr", tone = "teal", icon = "arrow-12" },
]

[[extra.ledger.rows]]
stage = "Your choices"
copy = "Request each action separately."
icon = "lock"
accent = "brass"
chips = [
  { id = "merge-pr", tone = "brass", icon = "lock-12" },
  { id = "focused-response", tone = "", icon = "arrow-12" },
  { id = "edit-prose", tone = "", icon = "arrow-12" },
  { id = "cstacked-preferences", tone = "", icon = "arrow-12" },
]

[extra.authority]
title = "The next step needs evidence."
lead = "A readiness check gives no permission to merge."
link_label = "Read Principles & boundaries"
link_path = "/docs/principles/"
plate_tag = "PLATE 02 · BOUNDARY"
plate_hud = "BAYER 8×8 · 280×172"
plate_algo = "BAYER 8×8"
plate_img = "images/plate-authority.webp"
plate_width = 840
plate_height = 516
plate_alt = "Bayer 8x8 pixel-dithered isometric calibration aperture ring in mint-teal locked by a solid warm-brass deadbolt keystone"
plate_caption = "Readiness and merge permission"
plate_link_label = "principles"
plate_link_path = "/docs/principles/"
plate_points = [
  { x = 30, y = 82, stem = 24, up = true, tone = "teal", label = "Readiness check", text = "The teal ring represents the evidence for one revision. New commits can change the verdict." },
  { x = 62, y = 14, stem = 20, tone = "brass", label = "Merge permission", text = "Even if all checks pass, the brass lock stays closed. When you invoke merge-pr directly for one PR, the skill checks that PR again." },
]

[[extra.authority.items]]
code = "prepare-pr"
plate_row = true
icon = "flag"
arrow_icon = "arrow"
tone = ""
action = "url"
target = "/skills/prepare-pr/"
desc_html = "<strong>Stops at readiness.</strong> <code>READY</code> · <code>NOT READY</code> · <code>UNKNOWN</code> — never merges."

[[extra.authority.items]]
code = "merge-pr"
plate_row = true
icon = "lock"
arrow_icon = "route"
tone = "brass"
action = "simulate-merge"
target = ""
desc_html = "<strong>Invoke this skill directly for one PR.</strong> Select this row to preview where automatic routing stops."

[[extra.authority.items]]
code = "adapters/"
icon = "sliders"
arrow_icon = "arrow"
tone = ""
action = "url"
target = "/docs/installation/"
desc_html = "<strong>Reference-only in {version_tag}.</strong> The installer does not change host configuration files or install hooks."

[[extra.authority.items]]
code = "{pkg_spec}"
icon = "check-shield"
arrow_icon = "arrow"
tone = ""
action = "url"
target = "/cli/"
desc_html = "<strong>Check the target first.</strong> Use <code>status</code> before you replace or remove edited files with <code>--force</code>."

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
plate_caption = "34 skills by source group"
plate_link_label = "All skills"
plate_link_path = "/skills/"
plate_points = [
  { x = 32, y = 17, stem = 26, tone = "carbon", label = "30 engineering skills", text = "Each short block represents a skill. For example, diagnose can reproduce a reported failure and pass the evidence to tdd." },
  { x = 77, y = 14, stem = 26, tone = "brass", label = "1 communication skill", text = "The brass tower represents edit-prose. The skill clarifies the prose and keeps code, commands, and quoted text unchanged." },
  { x = 59, y = 30, stem = 43, tone = "teal", label = "3 root skills", text = "The three skills in teal route tasks, set the response style, and apply the preferences you select for reuse." },
]

[[extra.collection.groups]]
count = "30"
name = "engineering"
tone = "carbon"
href = "/skills/?source=engineering"
desc_html = "Planning, implementation, verification, review and PRs."

[[extra.collection.groups]]
count = "1"
name = "communication"
tone = "brass"
href = "/skills/edit-prose/"
desc_html = "<code>edit-prose</code> · sharpens copy, keeps literals."

[[extra.collection.groups]]
count = "3"
name = "root"
tone = "teal"
href = "/skills/?source=root"
desc_html = "<code>cstacked</code>, <code>focused-response</code>, <code>cstacked-preferences</code>."

[extra.install_banner]
title = "Install in one command."
desc_html = "Use the pinned command after npm publication with Bun or <code>Node &ge;24.24.0</code>. The GitHub command uses the repository revision."
primary_label = "Open CLI Builder"
primary_path = "/cli/"
secondary_label = "Install guide"
secondary_path = "/docs/installation/"

[[extra.install_banner.routes]]
bar = "Native npm CLI · {version_tag}"
copy_label = "Copy native"
copy_aria = "Copy native CLI install command"
sigil = "$ "
cmd = "bunx {pkg_spec} install"

[[extra.install_banner.routes]]
bar = "GitHub route · skills CLI"
copy_label = "Copy GitHub"
copy_aria = "Copy GitHub skills install command"
sigil = "$ "
cmd = "bunx skills add Celestial-0/CStacked"
+++
