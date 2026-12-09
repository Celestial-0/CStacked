---
name: review-panel
description: >-
  Selects and reconciles independent reviewers in proportion to change impact and
  uncertainty. Use for material risk, an explicit request for independent review,
  or consequential unresolved findings.
---

# Convene a proportionate review panel

## Contract

- Trigger: change impact or uncertainty warrants independent review, a material
  dispute needs another perspective, or the user explicitly requests a panel.
- Inputs: pinned change, intent/spec, relevant standards, risk and uncertainty,
  available reviewer/tool capabilities, and the user's scope.
- Output: reviewer scope and independence limits, separate evidence-backed reports,
  coordinator-adjudicated findings, and unavailable evidence or disagreements.
- Completion: panel size is justified by risk; real available reviewers receive
  bounded tasks; required questions match returned scope and actual input identity;
  duplicate findings are reconciled and material claims are evidence-checked;
  independence limits and coverage gaps are stated.
- Failure: use BLOCKED when an unavailable prerequisite prevents the requested
  decision. Retain supported findings. Otherwise, use ISSUES for material findings
  or useful partial coverage with unresolved evidence or independence limits.

Read [Celestial's taste](references/celestials-taste.md) and the
[review findings format](references/review-findings.md).

## Scale and coordinate

1. Pin the revision, diff, source intent, and review questions. Keep a coverage
   record for each required question or risk boundary, assigned reviewer, and
   pinned input. Distinguish duplicate passes from partitioned coverage. Estimate
   impact, uncertainty, external boundaries, and consequence of a missed defect.
   Routine low-risk changes need no panel; use one careful review and proportionate
   checks.
2. Add independent reviewers for high impact, security-sensitive or stateful
   behavior, unusually uncertain evidence, a material unresolved finding, or an
   explicit user request. Select only reviewers actually available and capable of
   the needed check. When consequence and uncertainty justify the extra cost, use
   different providers or models when genuinely available to reduce shared blind
   spots. Do not require cross-provider work for routine changes or invent agents,
   tools, identities, or cross-provider results. If a reviewer or provider is
   unavailable, report that limit and continue only with authorized available
   evidence.
3. Read the [panel integrity procedure](references/panel-integrity.md) before
   dispatch. Give each reviewer stable read-only inputs, its pinned question, a
   bounded direct brief, and a unique report path when files are used. Forbid
   further delegation unless the coordinator explicitly assigns it. Keep shared
   reviewed files unchanged until readers finish, or preserve their immutable
   inputs before edits elsewhere. Ordinary read-only review needs no worktree.
   Give reviewers no peer findings before submission. Apply the procedure's exposure disclosure rule.
   Start dispatched reviewers in fresh contexts. Describe shared provider, model, prompt, or data when it
   limits independence. Separate perspectives are not statistically independent
   merely because they come from different sessions.
4. Keep each report and its evidence distinct. The coordinator checks findings
   against actual code and contract, merges duplicates by root cause, preserves
   material disagreement, and records uncertainty. For risk-relevant adversarial
   claims, require an experiment against real code through `test-change` when
   available. Reviewer count, consensus, or majority is not proof.
5. Reconcile every required question with returned answers, actual inspected scope,
   and revision or snapshot. Check required independence too. Record missing questions, wrong inputs, and invalidated
   passes as coverage gaps, even when the expected number of reports arrived.
   Return this coverage record, risk basis for panel size, actual reviewers/tools,
   independence limits, reconciled ledger, unavailable checks, and a bounded next
   action. Use `review-loop` for authorized fixes and scoped re-review when needed.

## Report and failure path

Report separate contributions without implying cross-provider independence unless
it was actually achieved. If no independent reviewer is available, say so and
label the coordinator's own pass accurately. If needed runtime/evidence is missing,
distinguish an environmental failure from an unverified concern.
Use BLOCKED when a missing prerequisite prevents the requested decision, even when a confirmed defect exists elsewhere.
Retain each supported finding with its checked snapshot and evidence.
When the evidence supports the requested decision, report ISSUES for any open material finding.
Also report ISSUES for useful partial coverage when the request permits a partial assessment.
The same missing rollback evidence can block a required comprehensive decision while permitting a useful partial assessment.
Report PASS only when all required coverage and independence conditions are met and no material finding remains open.
Name the smallest missing check or decision as the next action.
Do not convert consensus into
correctness or use a panel to expand code-change or delivery authority.
