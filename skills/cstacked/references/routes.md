# Routing guide

Select by the requested result and the evidence already available. A skill ID is
a destination, not proof of availability. Check it at handoff. Artifacts below
describe content; use the target project's names and storage conventions.

## Collection help

For a question about which skill fits, what it does, or how to invoke it, choose
the shortest route below and read that skill's `SKILL.md` before describing its
contract when readable. Give one example invocation when the output contract
permits, then stop without starting the workflow or reporting an execution
blocker. Preserve an exact-output or final-only format; omit the example when that
format does not permit it. If the contract is unavailable, call the route an
**unverified catalog recommendation**.

A question such as “Which skill reviews a branch, and what should I type?” can be
answered with `review-code` and an example: `Use review-code to review branch
<branch> against <base>.` This example is guidance, not a review request. If the
user also asks for the work, use the normal route and resolve destination
availability. Mentioning or quoting `merge-pr` in a help question does not invoke
it; its existing direct invocation and authority checks still apply.

## Clear matches

| Request or evidence gap | Skill | Output / next handoff artifact |
| --- | --- | --- |
| User requests a focused response or invokes the response-style skill | `focused-response` | Action-focused answer; one-response scope or ongoing mode follows the user's request |
| User requests prose editing, review, critique, findings only, or humanizing | `edit-prose` | Final edited text by default; review findings without writes; authorized prose-only file change |
| Find or establish project conventions | `setup-project-workflow` | Evidence-backed conventions map, gaps, and recommended next skill |
| Classify incoming issue or PR work | `triage-incoming-work` | Agent-ready brief with evidence, local status, scope, and blockers |
| Outcome or constraints are unclear | `frame-problem` | Problem brief with success check, constraints, and open decisions |
| Domain terms, states, or invariants conflict | `domain-modeling` | Local glossary or term map, invariants, and decision records as needed |
| Choose a module interface, ownership, or seam | `codebase-design` | Design contract with boundaries, ownership, and verification seams |
| Resolve an engineering fact from primary sources | `technical-research` | Cited findings with versions, uncertainty, and a recommendation |
| An executable experiment must settle a design question | `prototype` | Disposable experiment, observations, and decision evidence |
| Resolve a large or uncertain multi-session path | `plan-project` | Plan with decisions, dependencies, risks, and evidence gaps |
| Intent is settled; write its durable contract | `write-spec` | Reviewable specification with behavioral acceptance checks |
| Decompose an existing specification | `create-tickets` | Dependency-linked tickets with acceptance checks and verification approach |
| Implement one ready ticket | `implement-ticket` | Ticket change, current-revision evidence, and unresolved limits |
| Execute a specification and its ticket graph | `implement-spec` | Integrated changes, ticket state, and verification/review handoff |
| Reproduce a failure or investigate slowness | `diagnose` | Original signal, cause evidence, fix, and regression verification |
| Add bounded behavior or explicitly work test-first | `tdd` | Behavioral contract, agreed test boundary, change, and verification evidence |
| Create or maintain a real application verification procedure | `verification-skill` | Repeatable procedure with inputs, commands, observations, and limits |
| Check a high-risk invariant or state model formally | `formal-verification` | Model, checked properties, counterexamples or proof limits |
| Find and deliver codebase-wide architecture improvements | `improve-architecture` | Evidence-backed improvement and verified impact |
| Determine downstream effects of a proposed change | `assess-impact` | Affected contracts, dependencies, risk, and checks |
| Review a change against intent and repository standards | `review-code` | Separate spec and standards findings with evidence |
| Challenge a change with real-code experiments | `test-change` | Reproducible findings or a bounded no-finding report |
| Repeat review and fixes to a defined endpoint | `review-loop` | Findings ledger with fixed, disagree, or deferred evidence |
| High impact, unusual uncertainty, or an explicit request warrants independent review | `review-panel` | Risk-scaled reports, reconciled findings, independence limits, and unavailable checks; routine low-risk changes need no panel |
| Capture repeated session corrections | `review-session` | Proposed or authorized rule, reference, script, or check |
| Prepare a PR description or create the requested PR | `create-pr` | Problem-first body, base/head and evidence, merge danger, and verified PR identity only if created |
| Draft or explicitly post a PR comment | `comment-pr` | Exact source and reproducible evidence in a draft; posted location only when authorized and verified |
| Watch CI or review activity | `monitor-pr` | Observed PR state and a supported event monitor, or an explicit unavailable-monitor limit and next step |
| Reassess and update an older PR | `update-pr` | Original-goal disposition, current diff and failure classification, fresh evidence, and unresolved differences |
| Take over abandoned or delegated work | `continue-work` | Rebuilt source, branch, tracker, and PR state with preserved attribution and verified versus inherited claims |
| Finish requested delivery through merge readiness; check whether a PR can merge | `prepare-pr` | Identified PR, gate results, unresolved blockers, and merge-ready handoff |

## Explicit merge branch

`merge-pr` is outside the automatic route table. Select it only when the current
user explicitly invokes the skill by name or through the host's direct skill
selector, with one PR identity. A natural-language command such as “merge PR
#123 now” is not a skill invocation: name `merge-pr` and ask the user to invoke
it directly. “Get this ready,” “check if it can merge,” routine release prep,
“merge if ready,” “merge when green,” bundled requests, and ambiguous requests do
not select it. If a host cannot prove the current caller made the direct skill
invocation, stop and ask for one. Never resume automatically when CI or another
target state later changes.

Its output is the verified result for one PR or a blocked report that states no
merge was attempted. A `READY` result from `prepare-pr` is evidence, not
authorization. Read the entrypoint's authority rule before handing off. Explicit
merge invocation grants no authority for deployment or another separately gated
action.

## Compose only necessary phases

- One-time verification: run the existing command when the target and access are clear.
  Return the command, expected result, target revision, actual result, and limits.
  Do not edit a procedure.
  Select `verification-skill` only when the user requests a reusable procedure.
- Response/prose preferences: use the local
  [composition contract](references/response-composition.md) for scope, stopping,
  and artifact boundaries. Resolve requested `focused-response` and `edit-prose`
  availability independently. Apply active focus to interim commentary when sent.
  Continue authorized engineering work through verification. Apply focus to the
  final report after those checks. Edit only the requested prose target.
  Preserve the target's genre and voice; change its layout only when requested.
  Announce needed phases where allowed, keeping final-only artifacts final-only.
- Clear small behavior: `tdd` receives a chat contract and verification plan.
  Add `review-code` if requested or warranted by risk. Use `diagnose` first for
  an existing failure. Do not create a spec and tickets only to fill a sequence.
- Multi-session work from an unclear request: `frame-problem` produces the brief;
  `plan-project` resolves the path when needed; `write-spec` produces the contract;
  `create-tickets` produces the graph; `implement-spec` produces integrated changes
  and current evidence; `review-code` produces spec and standards findings.
  Implementation must include verification. Add `verification-skill` when a
  repeatable application procedure is needed and `formal-verification` when risk
  calls for it. Add `prepare-pr` only for requested delivery. Each semicolon is a
  phase boundary with the named output as the next input.
- Existing spec, missing breakdown: start at `create-tickets`. Existing ready
  ticket: start at `implement-ticket`. Check stale evidence before reusing it.
- Unclear "make this better": inspect the referenced artifact. Choose
  `diagnose`, `codebase-design`, or `improve-architecture` when the intended result
  is evident. Otherwise ask which result matters, then use `frame-problem`.
- Overlapping requests: select the work that produces the next missing input.
  For "research this API and implement the change", use `technical-research`
  first, then pass cited decisions and a behavioral contract to `tdd` or the
  appropriate implementation skill. Show both stages before starting.
- PR lifecycle requests: use `create-pr` for a new description or explicitly
  requested creation, `comment-pr` for an evidence-backed discussion artifact,
  `monitor-pr` for actual supported event monitoring, `update-pr` for an older
  PR whose original goal needs reassessment, and `continue-work` for a takeover.
  Keep drafting, monitoring, posting, branch updates, force-pushes, merging,
  deployment, and permission changes as separate authority decisions.
- General writing, teaching, and UI design are outside this engineering
  collection. `edit-prose` covers requested prose editing and review; ordinary
  title shortening and other simple copy changes remain on the ordinary path.
  State the no-specialist fallback when no clear match exists. `focused-response`
  is optional and is not a prerequisite for ordinary assistance.

## Handoff example

For "plan and build a multi-session import migration, then prepare the PR":

```text
Route: frame-problem -> write-spec -> create-tickets -> implement-spec -> review-code -> prepare-pr
Artifacts: problem brief -> spec -> ticket graph -> verified changes -> findings/gate evidence -> merge-ready PR
Current: frame-problem; input: request and migration evidence
Next: write-spec; input: accepted problem brief and resolved constraints
Limit: delivery ends at merge-ready; merge-pr was not invoked
```

Revise this route if the brief reveals a research or planning gap. At each
boundary, include the actual artifact pointer, completion evidence, current
workspace/revision, unresolved decisions, authority limits, and one next action.
