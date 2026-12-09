---
name: create-pr
description: >-
  Prepares a problem-first pull request description or creates the requested
  pull request after checking the current change, evidence, risk, and authority.
  Use for a new PR, opening a PR, or a request to write its body.
---

# Create a pull request

## Contract

- Trigger: the user asks for a PR description, asks to open or create a PR, or
  requests delivery of a new branch as a pull request.
- Inputs: the original problem or issue, accepted specification when available,
  base and head identity, current revision and diff, tests and other evidence,
  target-platform formatting and attribution rules, and the requested delivery
  status.
- Output: a concise PR title and body, or the created PR identity when creation
  was explicitly requested and an approved target capability is available. The
  body states the problem, resulting behavior, evidence, merge danger, base/head,
  issue or spec, checks, limitations, and rollback or migration danger when
  relevant.
- Completion: the body leads with the problem and resulting behavior; every
  claim is supported or labeled unverified; the requested draft or created state
  is explicit. A description-only request can complete with PASS without a PR
  identity, service access, or a service call. Require a verified PR identity
  only for an existing PR or after creation, with current target state verified.
- Failure: use BLOCKED when the goal or current change is missing. Missing target
  access or an approved capability blocks requested creation only; return the
  complete title and body and identify the blocked step. Use ISSUES for a usable
  draft with unrun checks or unresolved evidence about the change. Creation that
  was not requested is not a failure. Use ISSUES when an issued creation has an
  unverified result. Keep that result separate from body completion.

Read [Celestial's taste](references/celestials-taste.md).

## Prepare the change and body

1. Inspect the current workspace and revision. Resolve the actual base and head,
   record the merge base, and read the complete diff, relevant issue or spec,
   changed tests, and project conventions.
   Separate the intended committed base-to-head diff from staged, unstaged, and untracked local work.
   Compare each verification claim and its checked snapshot with the intended committed contents before creation.
   Matching local and remote head revisions do not include uncommitted inputs.
   If a required part of the intended change remains local, return the complete title and body.
   Label its evidence as local to the checked snapshot. Report the missing committed change as the creation blocker.
   Preserve unrelated dirty work. For a description-only request, use
   local or supplied existing-PR evidence; service access is not required. State
   when existing-PR state is unverified without treating it as a draft failure.
   Before external creation, verify the branch's current PR state. If that check
   is unavailable before any attempt, return the draft and report creation as BLOCKED.
   After an issued attempt, use the recovery steps below.
   If a PR is identified before an attempt, stop treating this as a new PR.
   Hand off to `prepare-pr`, or `update-pr` for a stale PR.
2. State the smallest problem in the user's or project's domain language. Follow
   it immediately with the resulting behavior and the changed surface. Do not
   lead with an inventory of files, implementation techniques, or agent work.
3. Add evidence that a reviewer can reproduce: exact checks, relevant before and
   after observations, revision, environment, and the result. Separate executed
   checks from planned or unavailable checks.
   Keep valid local draft evidence with its checked snapshot and limits.
   Attribute evidence to the published diff only when the relevant checked contents match its committed contents.
   Include issue/spec links or paths
   and the base/head identity.
4. Describe merge danger. Identify whether the change is a one-way or two-way
   door, its blast radius, rollback path, migration or compatibility danger, and
   any data, permission, production, or external-system consequence. Name the
   requested status, such as draft, ready for review, or created.
5. Choose the smallest clear representation. Use plain prose for a simple
   change, a tree for ownership or file shape, and a diff sketch for a local
   transformation. Use Mermaid only for a graph-shaped flow, sequence,
   dependency, or state relationship where it is clearer than prose. Keep the
   representation adjacent to the claim it explains.
6. Check the target platform's title, body, link, quote, attribution, and secret
   handling rules. Use local or supplied rules for description-only requests;
   label unavailable rules unverified. Preserve existing authorship and co-author
   credit. Do not guess a model, user, email, or platform identity.
   When squash is expected, carry the original PR link when available.
   Carry verified contributor identities and co-author trailers.
   Record the target platform's squash credit requirements. Keep planned credit separate from observed commit credit.
   Report final merge credit as pending until the merged commit is inspected.
7. Separate drafting from creation. If creation was not requested, return the
   complete title and body and state that creation was not requested or performed.
   Creating a PR requires an explicit user request and the Contract's creation
   prerequisites. Apply its failure path when a prerequisite is missing. Record
   the intended repositories, base/head refs, head revision, title, body, and draft state before sending.
   Record the attempt time and any supported deduplication key. Use the recovery
   steps after any issued creation, including a timeout or lost receipt.

## Recover an issued creation

1. Read the target platform for the recorded base and head, including their repositories.
   Compare the live base/head refs and head revision with the recorded request.
   Check the matching PR identity, title, body, and draft state against the recorded request.
   Record the read source and time.
2. If one matching PR has the requested state, return its verified identity.
   Treat creation as confirmed even if its receipt was lost. Continue to `prepare-pr` without another creation.
3. Report mismatched fields or multiple candidates as unresolved evidence.
   Preserve the requested draft state. Do not change a discovered PR to make it match without authority.
4. Retry only after confirmed non-creation or a documented platform guarantee that prevents duplicate creation.
   An empty or unavailable search alone does not establish non-creation after an uncertain request.
   Keep the same target, title, body, requested draft state, and existing authority.
   Reuse the recorded deduplication key when the guarantee requires it.
   Use an approved capability that supports that state. A ready-only capability cannot retry a draft request.
   Recheck the current PR state before retrying. Verify the result through these recovery steps.
5. Report a confirmed rejection as `BLOCKED` for creation with its evidence.
   Report an unresolved outcome as `ISSUES`, with the issued attempt and available observations.
   Give a read-only lookup of the matching PR as the next action.
   Do not report an uncertain creation as failed, absent, or successful.

## Handoff

Return the title, body, base/head and revision, issue/spec, exact evidence,
merge-danger assessment, requested status, creation result if any, limits, and
one next action. Report draft completion separately from creation being not
requested, confirmed, rejected, blocked before issuance, or unverified.
Include local evidence limits and the squash credit record when applicable.
For delivery after a created or identified PR, hand off to `prepare-pr` with
the PR identity, latest head, checks, reviews,
findings, and remaining risk. For a stale existing PR, hand off to `update-pr`.
Check that the destination is available and do not claim it ran.
