---
name: review-code
description: >-
  Reviews a code change against its originating intent and repository standards
  as separate evidence-backed lenses. Use for a branch, pull request, or working
  tree review against a fixed point.
---

# Review code

## Contract

- Trigger: the user requests a review of a branch, pull request, or working tree.
- Inputs: a fixed point, current repository and revision, the requested change,
  its originating issue/spec or accepted intent, and available project standards.
- Output: separate Intent/Spec and Standards/Code Quality reports plus a findings
  ledger with evidence, impact, severity, uncertainty, and an actionable next step.
- Completion: the fixed point and inspected diff are recorded; each requested
  lens is reported against its assigned questions and actual inspected inputs;
  unavailable evidence stays a coverage gap; each retained finding has changed-code
  evidence and a clear disposition or unresolved evidence gap.
- Failure: use BLOCKED for an unresolved fixed point, inaccessible change, or
  missing evidence that prevents the requested decision. Use ISSUES for a material
  finding or a useful partial review with an unverified requested lens.

Read [Celestial's taste](references/celestials-taste.md), the
[review findings format](references/review-findings.md), and the
[standards checklist](references/standards-checklist.md).

## Review the fixed change

1. Select the requested lenses and decision before you inspect the change.
   Select one review scope. Record the scope, the
   original fixed-point ref, the resolved commit, `HEAD`, and the included paths.
   For branch-relative scope, record the merge base with `HEAD`. For an exact
   revision request, use that revision as the baseline. Replace command placeholders
   with the recorded commit IDs and requested pathspec, if any.
   - **Committed-only:** review commits after the fixed point. Capture
     `git diff <fixed-point>...<head>` and
     `git log <fixed-point>..<head> --oneline` for branch-relative scope. For an
     exact revision comparison, capture `git diff <baseline> <head> -- <paths>`
     instead of substituting a merge base. Exclude index, worktree, and
     untracked changes. Keep ordinary committed-only PR review on this path.
   - **WIP-only:** use recorded `HEAD` as the WIP base. Capture staged changes with
     `git diff --cached -- <paths>` and unstaged changes with `git diff -- <paths>`.
     Inspect the net tracked WIP with `git diff <head> -- <paths>`. List relevant
     untracked files with `git ls-files --others --exclude-standard -- <paths>` and
     inspect their contents. The index and worktree diffs record provenance; review
     the resulting worktree once.
   - **Combined:** capture the staged and unstaged diffs and list relevant untracked
     files as above. Inspect the net tracked result with
     `git diff <baseline> -- <paths>`, where `<baseline>` is the resolved merge base
     for branch-relative scope or the requested commit for an exact revision
     comparison. Add relevant untracked contents. The net result is authoritative;
     do not review separate patches as independent current behavior. A committed
     defect repaired by WIP is not a current defect. Preserve unrelated WIP and
     report included and excluded paths. Do not claim an exhaustive review of
     uninspected files.
   Fail clearly on an invalid base or an empty requested change after checking
   relevant untracked contents. Do not commit, stash, reset, or otherwise alter WIP
   to obtain any scope.
2. For a requested Intent/Spec lens, find the originating intent in issue references,
   a user-supplied path, or a matching project spec/ticket. Read the actual artifact and quote or cite the
   relevant requirement. If none is available, report that the intent lens cannot
   establish spec fidelity; do not invent a spec or treat the diff as its own
   acceptance contract.
3. Find the project's actual standards and conventions, including contribution
   guidance. Read every relevant source. Apply the local rules first. Use the
   checklist's labelled code-quality heuristics only as judgment calls, not hard
   violations, and skip concerns the tooling already enforces.
4. Inspect the complete changed code and enough callers, tests, and surrounding
   behavior to support each claim. Keep requested Intent/Spec and Standards/Code Quality passes separate.
   Keep each pass's inputs stable and read-only.
   Ordinary read-only review needs no worktree. Before dispatching reviewers or
   overlapping review with edits or checks, read the
   [review integrity procedure](references/review-integrity.md). If actual
   independent reviewers are available and warranted, give each a bounded direct
   assignment in a fresh context. Otherwise perform distinct passes and do not
   claim independence.
5. Retain only concrete findings tied to changed code. For each, record impact,
   severity, direct evidence versus inference, uncertainty, and the smallest
   actionable correction or check. Link duplicate reports to one root cause.
   Use the findings reference for dispositions and re-review status.
6. State the selected scope, fixed point and baseline, `HEAD`, comparison,
   included and excluded paths, originating sources, commands or observations,
   unavailable evidence, and limits. Match required questions to each pass's
   actual inspected scope and revision or snapshot. Report omitted questions,
   mismatched inputs, and invalidated passes as coverage gaps.
   Keep each requested lens required when its evidence is missing.
   Report that lens as `not assessable`. Retain supported findings with their checked snapshots.
   Use BLOCKED when missing evidence prevents the requested decision, even when other findings are supported.
   Otherwise, use ISSUES for material findings or a useful partial review with an unverified requested lens.
   An ordinary two-lens review with unavailable intent returns ISSUES.
   A decision that requires verified spec fidelity returns BLOCKED without that evidence.
   A Standards-only request requires only that lens; identify Intent/Spec as outside the requested scope.
   Report PASS only after complete requested coverage of the selected comparison finds no material issue.
   Reviewer count or agreement is not proof of correctness.

## Report and handoff

Use these headings even when a lens has no findings:

1. `Intent / Spec`: requirement, evidence from changed code, missing behavior,
   incorrect behavior, and unrequested scope. State `not assessable` when its
   required originating intent is unavailable. State when this lens is outside the requested scope.
2. `Standards / Code Quality`: standards source and rule, changed-code evidence,
   and separately labelled judgment calls.
3. `Findings ledger`: the fields in the linked reference. Do not combine the two
   lenses into one score or let one hide a finding in the other.
4. `Coverage and limits`: scope, fixed point, baseline, `HEAD`, comparison,
   included and excluded paths, required questions and each pass's actual
   inspected scope/revision or snapshot, coverage gaps, relevant inspected files,
   checks, unverified concerns, and one next action.

Do not fix findings merely because a review was requested. Hand a verified ledger
to `review-loop` when bounded adjudication and fixes are requested. Check that
skill's availability and preserve the user's scope and delivery endpoint.
