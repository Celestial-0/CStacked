---
name: assess-impact
description: >-
  Traces downstream effects and checks consequential safety assumptions for a
  proposed or existing change. Use for affected callers, data/system boundaries,
  public contracts, compatibility, recovery, security, or dependency risks.
---

# Assess a change's impact

## Contract

- Trigger: determine who or what a change affects and whether key assumptions hold.
- Inputs: proposed contract/diff or identified change, current target workspace and
  revision, known consumers/dependencies, constraints, and available safe access.
- Output: a cited impact map, risk and assumption ledger, direct check results,
  unchecked assumptions/blocking gaps, and a bounded recommendation.
- Completion: affected boundaries are traced within stated coverage; high-risk
  assumptions have direct evidence or explicit gaps; compatibility, failures,
  recovery, and security/authority consequences are addressed. A safe conclusion
  is withheld when a blocking assumption remains unverified.
- Failure: use BLOCKED for a missing change/target, required evidence/access, or
  authority that prevents the requested conclusion. Use ISSUES for a useful partial
  assessment with unresolved risks; never equate an unchecked assumption to safety.

Read [Celestial's taste](references/celestials-taste.md) and the
[impact checklist](references/impact.md).

## Trace and check

1. Inspect the actual proposal/diff, current revision and working state, project
   instructions, relevant contracts, tests, and decisions. Define before/after
   behavior, scope, expected benefit, and the decision this assessment supports.
   If only a proposal exists, label predicted effects as predictions.
2. Trace changed symbols, entrypoints, schemas, messages, configuration, and data
   through real callers and downstream dependencies. Include public and dynamic
   consumers, storage and deployment/version boundaries, failure/recovery paths,
   and security/authority assumptions. State searched areas and blind spots.
3. Build a risk and assumption ledger with source citations, consequence if wrong,
   evidence status, and a discriminating direct check. Prioritize by consequence,
   uncertainty, and exposure; separate blocking evidence from nonblocking limits.
4. Run available safe checks against actual interfaces and implementations for
   the highest-risk assumptions. Inspect what test/dry-run modes really affect.
   Preserve unrelated work; use isolated owned data and follow shared approval
   rules. An assessment does not authorize production, credential, permission,
   external-system, destructive, or messaging changes.
5. Record exact inputs/commands, target and environment, observed result versus
   expectation, and cleanup. When a check cannot run, state why, what remains
   unknown, its consequence, and the next evidence needed. Search absence and
   green compilation alone cannot prove downstream compatibility or safety.
6. Return the impact map and recommendation conditional on its actual evidence.
   Distinguish observed facts, inference, and unchecked assumptions. Do not fix,
   migrate, deploy, or broaden access as part of a read-only assessment unless
   that specific action is already authorized; preserve the blocking decision.

## Handoff

Return change identity/revision, affected contracts/callers/data/system boundaries,
dependency and recovery risks, security/authority assumptions, check results,
coverage/blind spots, blockers, and one next action. If a real failure is found,
name `diagnose` with the discriminating evidence. If a requested check needs a
repeatable procedure, name `verification-skill` with the real surface, expected
result, and access limits. Check availability. A complete assessment may report a
blocked change; it does not authorize implementation, review, or delivery.
