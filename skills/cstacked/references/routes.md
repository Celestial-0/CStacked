# Routing guide

Use the requested result and the available evidence to select a skill.
Before you use a skill's contract, apply the [destination check](references/celestials-taste.md#check-the-destination-skill).
For each artifact, use the target project's names and storage conventions.

## Collection help

Recommend a skill from the catalog. A catalog entry does not prove installation.
For a specific contract, first identify the correct copy of the skill from a trusted source.
Then read that copy's `SKILL.md`.
If verification fails or the contract is unreadable, identify the answer as an **unverified catalog recommendation**.

If the format permits, give one invocation example such as `Use review-code to review branch
<branch> against <base>.`
For help alone, do not start the workflow. Reserve execution blockers for requests to do the work.

## Clear matches

| Request or evidence gap | Skill | Output / next handoff artifact |
| --- | --- | --- |
| User requests a focused response or invokes the response-style skill | `focused-response` | Action-focused answer for one response or in ongoing mode, as the user requests |
| User requests prose editing, review, critique, findings only, or humanizing | `edit-prose` | Final edited text by default. For a review, give findings only. Edit files only with permission. Change only prose. |
| Find or establish project conventions | `setup-project-workflow` | Map of project conventions, gaps, and verification results for any requested setup edits |
| Classify incoming issue or PR work | `triage-incoming-work` | Agent-ready brief with evidence, local status, scope, and blockers |
| Outcome or constraints are unclear | `frame-problem` | Problem brief with success check, constraints, and open decisions |
| Domain terms, states, or invariants conflict | `domain-modeling` | Local glossary or term map, invariants, and decision records as needed |
| Choose a module interface, ownership, or seam | `codebase-design` | Design contract with boundaries, ownership, and verification seams |
| Resolve an engineering fact from primary sources | `technical-research` | Cited findings with versions, uncertainty, and a recommendation |
| An executable experiment must settle a design question | `prototype` | Disposable experiment, observations, and decision evidence |
| Resolve a large or uncertain multi-session path | `plan-project` | Plan with decisions, dependencies, risks, and evidence gaps |
| Once intent is settled, draft or save a specification | `write-spec` | Reviewable specification with behavioral acceptance checks |
| Decompose an existing specification | `create-tickets` | Dependency-linked tickets with acceptance checks and verification approach |
| Implement one ready ticket | `implement-ticket` | Ticket change, current-revision evidence, and unresolved limits |
| Execute a specification and its ticket graph | `implement-spec` | Integrated changes, ticket state, and verification/review handoff |
| Reproduce a failure or investigate slowness | `diagnose` | Original signal, cause evidence, fix, and regression verification |
| Add bounded behavior or explicitly work test-first | `tdd` | Behavioral contract, agreed test boundary, change, and verification evidence |
| Create or maintain a real application verification procedure | `verification-skill` | Repeatable procedure with inputs, commands, observations, and limits |
| Formally check a high-risk invariant, a state model, or a Lean 4 theorem trust boundary | `formal-verification` | A model or a Lean 4 trust audit, checked properties, counterexamples or trust findings, and proof limits |
| Find and deliver codebase-wide architecture improvements | `improve-architecture` | Evidence-backed improvement and verified impact |
| Determine downstream effects of a proposed change | `assess-impact` | Affected contracts, dependencies, risk, and checks |
| Review a change against intent and repository standards | `review-code` | Separate spec and standards findings with evidence |
| Challenge a change with real-code experiments | `test-change` | Reproducible findings or a bounded no-finding report |
| Repeat review and fixes to a defined endpoint | `review-loop` | Findings ledger with fixed, disagree, or deferred evidence |
| High impact, unusual uncertainty, or an explicit request warrants independent review | `review-panel` | Risk-scaled reports, reconciled findings, independence limits, and unavailable checks. Routine low-risk changes need no panel. |
| Capture repeated session corrections | `review-session` | Proposed or authorized rule, reference, script, or check |
| Draft a new PR description or create a PR on explicit request | `create-pr` | The draft starts with the problem. It identifies the base, head, evidence, and risks of a merge. After creation, the report includes the verified PR identity. |
| Draft or explicitly post a PR comment | `comment-pr` | Draft with the exact source and reproducible evidence. The report includes the posted location only for an authorized, verified post. |
| Watch CI or review activity | `monitor-pr` | Observed PR state and a supported event monitor, or an explicit unavailable-monitor limit and next step |
| Compare or rewrite existing PR descriptions | `update-pr` | Draft or comparison with changes to issue closures and limits on the evidence |
| Reassess or update an older PR | `update-pr` | Whether the original goal still applies, the current diff, failure classification, fresh evidence, and unresolved differences |
| Take over or resume work | `continue-work` | Current state of the source, branch, tracker, and PR, with contributor credit and checks of inherited claims |
| Prepare a checkpoint on request | `continue-work` | Dated handoff that records when you collected the evidence and which fields to recheck when you resume |
| Complete requested delivery through merge readiness or check whether a PR can merge | `prepare-pr` | Identified PR, gate results, unresolved blockers, and merge-ready handoff |

## Explicit merge branch

Automatic routing excludes `merge-pr`. Before a `merge-pr` handoff, read the entrypoint's rule for merge authority.
For one identified PR, accept only a direct invocation of `merge-pr` from the current user.
Accept only explicit invocation syntax or the host's direct skill selector.

If the host cannot show that the current user invoked the skill directly, stop the merge handoff.
In that case, tell the user to invoke `merge-pr` directly for one PR.

A natural-language command such as “merge PR #123 now” does not invoke `merge-pr`.
For a natural-language merge request, tell the user to invoke `merge-pr` directly for the target PR.
For “Get this ready,” “check if it can merge,” or routine release preparation, use `prepare-pr`.
For “merge if ready,” “merge when green,” bundled requests, or ambiguous requests, do not select `merge-pr`.
If CI or another target state changes later, do not restart the merge automatically.

A `READY` result from `prepare-pr` supplies evidence but grants no merge authority.
A direct invocation grants no authority for deployment or any other separately gated action.
`merge-pr` reports the verified result for one PR.
If a blocker prevents a merge attempt, the `BLOCKED` report states `No merge attempted`.

## Compose only necessary phases

- For a one-time check, keep the procedure unchanged.
  If the target and access are clear, run the existing command.
  Give the command, expected result, target revision, actual result, and limits.
  Select `verification-skill` only for a requested reusable procedure.
- For response or prose preferences, use the local
  [composition contract](references/response-composition.md) for scope, stop conditions, and artifact boundaries.
  If the user requests `focused-response` or `edit-prose`, make sure that the requested skill is available.
  If the user requests both skills, do this check for each skill.
  If you send interim commentary, apply any active focus. Continue authorized engineering work through verification.
  After verification, apply any active focus to the final report.

  Edit only the requested prose. Keep the original genre and voice.
  Unless the user requests a layout change, keep the original layout.
  When permitted, announce the necessary phases.
  For final-only requests, give only the requested artifact.
- For a small, clear change in behavior, give `tdd` a chat contract and a verification plan.
  If the user requests review or the risk warrants review, add `review-code`.
  For an existing failure, use `diagnose` first.
  Do not create a spec and tickets solely to complete a sequence.
- For an unclear request that spans multiple sessions, use each phase's output as the next phase's input.

  1. Use `frame-problem` to produce the brief.
  2. If planning is necessary, use `plan-project` to select the path.
  3. Use `write-spec` to produce the contract.
  4. Use `create-tickets` to produce the ticket graph.
  5. Use `implement-spec` to integrate the changes. Include verification and current evidence.
  6. Use `review-code` to compare the changes with the spec and repository standards. Give the findings.

  If the user requests a reusable verification procedure for the application, add `verification-skill`.
  If the risk warrants formal checks, add `formal-verification`.
  Add `prepare-pr` only for requested delivery.
- If a spec lacks a ticket breakdown, start with `create-tickets`.
  If a ticket is ready, start with `implement-ticket`.
  Before you use earlier evidence, make sure that it still applies.
- For an unclear request such as "make this better", examine the referenced artifact.
  If the intended result is clear, select `diagnose`, `codebase-design`, or `improve-architecture`.
  Otherwise, find out which result the user wants. Then use `frame-problem`.
- For overlapping requests, select the work that supplies the next missing input.
  For "research this API and implement the change", show both phases before you start.
  Start with `technical-research`. Keep cited facts separate from product decisions.
  If a material decision remains open, refer the decision to the owner through `frame-problem` or the existing plan.
  When the goal is clear, pass the evidence and behavioral contract to `tdd` or the applicable implementation skill.
- For PR work, examine the scope of your authority for each action separately.
  Include drafts, monitoring, posts, branch updates, force-pushes, merges, deployments, and permission changes.
  - For a new description or an explicit request to create a PR, use `create-pr`.
  - For a PR comment with supporting evidence, use `comment-pr`.
  - For supported event monitoring, use `monitor-pr`.
  - To reassess an older PR or rewrite an existing PR description, use `update-pr`.
  - For a takeover, use `continue-work`.
- General writing, teaching, and UI design fall outside this engineering collection.
  `edit-prose` covers requested prose editing and review.
  For routine title shortening or other simple copy changes, use ordinary assistance.
  If no skill clearly matches and the format permits commentary, tell the user that you will use ordinary assistance.
  For ordinary assistance, `focused-response` is optional.

## Handoff example

The user asks to "plan and build a multi-session import migration, then prepare the PR".

```text
Route: frame-problem -> write-spec -> create-tickets -> implement-spec -> review-code -> prepare-pr
Artifacts: problem brief -> spec -> ticket graph -> verified changes -> findings/gate evidence -> merge-ready PR
Current: frame-problem; input: request and migration evidence
Next: write-spec; input: accepted problem brief and resolved constraints
Limit: delivery ends at merge-ready; merge-pr was not invoked
```

If the brief reveals a research or planning gap, revise the route.
At each phase boundary, include the actual artifact pointer, completion evidence, current workspace, and revision.
Include unresolved decisions, authority limits, and one next action.
