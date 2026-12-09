---
name: triage-incoming-work
description: >-
  Classifies incoming issues, PRs, and incomplete work reports using verified
  evidence and the active project's tracker vocabulary. Use to assess readiness,
  identify missing evidence, or prepare an agent-ready intake brief.
---

# Triage incoming work

## Contract

- Trigger: incoming work needs classification, evidence checks, or a readiness
  assessment. An accepted, current implementation ticket can skip intake.
- Inputs: the report or issue/PR pointer, target project, and available evidence.
  Resolve the target from available context before asking for its identity.
- Output: an intake brief with local category/status, evidence, scope, blockers,
  readiness, and the next skill and artifact. An incomplete brief stays marked
  incomplete; producing it does not make the work ready.

Read [Celestial's taste](references/celestials-taste.md). Use the
[intake checklist and brief](references/intake.md) for evidence fields and checks.

## Establish readiness

1. Resolve the target and item identity. Read applicable steering, tracker rules,
   templates, and current records before classifying. Inspect the workspace,
   revision, relevant code, tests, and command definitions. Reuse a current
   conventions map. If conventions block classification, name
   `setup-project-workflow` and the specific discovery gap.
2. For an existing issue or PR, read its description, acceptance checks, linked
   work, decisions, dependencies, and available discussion. For a PR, also check
   base/head, changed scope, and current check/review evidence. Preserve prior
   agreements and distinguish stale evidence from the present revision. Report
   inaccessible records and unrun checks explicitly.
3. When new evidence arrives, update the existing brief. Close each question that
   the evidence answers. Keep unanswered questions open. Rerun only checks that
   the new evidence enables. Record each result. Reassess readiness and blockers.
4. Keep four evidence groups: reported facts, verified facts, assumptions, and
   unknowns. Attach a source to each claim and a command/revision to each observed
   check. A reporter's claim remains reported until independently checked;
   confirming that a report exists does not verify the reported behavior.
5. Gather environmental facts with available authorized inspection before asking
   the user. Check versions, configuration, affected paths, and reproduction
   inputs where relevant. Run a bounded safe reproduction when possible. Record
   the exact result or access limit. Stop before commands with unauthorized
   external, destructive, or production effects. Ask only for unavailable inputs
   or decisions that change classification, scope, or the safe next action.
6. Before you classify a possible duplicate, compare its trigger, affected
   revision, and observed behavior with the canonical item. Check the canonical
   item's current state. Confirm a duplicate only when the evidence supports all
   three matches. Treat a similar symptom on a newer revision after closure as a
   separate regression lead until evidence proves a match. Link to the canonical
   item. Cite evidence for each match. Give one proposed next action in local tracker terms. A
   supported duplicate disposition can complete intake when implementation
   readiness does not apply. Do not invent a duplicate status. Do not write a
   tracker change without authority.
7. Classify the item with the project's documented category and status scheme.
   Inspect actual records if the scheme is implicit and label any inference.
   When readiness applies, support it with local criteria, dependencies, and
   evidence. For a confirmed duplicate, record implementation readiness as not
   applicable. Keep category, priority, and status separate where the tracker
   does. If a mapping
   is missing or conflicting, show the sources and provisional meaning; leave
   the unsupported local field unresolved. Never import this collection's source
   repository labels or create a tracker vocabulary to fill the gap.
8. Produce the brief. Bound included and excluded work, expected behavior,
   acceptance evidence, risks, blockers, and unresolved decisions. Draft a
   classification unless applying tracker changes is within the user's request;
   posting or changing remote records requires applicable authority. Intake
   alone authorizes no implementation, PR update, closure, or merge.
9. Name one next skill and its input artifact: `frame-problem` for unsettled intent,
   `domain-modeling` for conflicting terms, `diagnose` for an unverified failure,
   or `implement-ticket` for a ready ticket. If intake itself was requested, the
   brief or a supported duplicate disposition can be the endpoint. Check
   availability with a host loader or a verified
   installed/source `SKILL.md`; keep the handoff and mark the next phase BLOCKED
   if neither is available. Do not claim an absent specialist ran.

## Completion and failure

PASS requires a supported local classification, traceable evidence groups,
bounded scope, a credible success check or disposition, applicable readiness
requirements, and an explicit endpoint or next skill/artifact. A confirmed
duplicate completes intake when evidence supports the match, canonical item, and
one proposed next action. Implementation readiness does not apply to that
disposition. This completes intake only.
Use ISSUES for incomplete evidence that leaves a useful provisional brief; state
which conclusions and readiness claims remain unsupported. Use BLOCKED when the
target, required record, reproduction input, dependency, or material decision
prevents classification or the next phase. Separate intake status from downstream
readiness. For each gap, give the attempted source, observed limit, affected
conclusion, and one next action. Never claim completion of blocked work.
