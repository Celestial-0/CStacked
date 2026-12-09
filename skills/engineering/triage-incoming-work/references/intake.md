# Intake checklist and brief

## Evidence to inspect

- Read the target's instructions and tracker definitions, then its actual item.
  Follow relevant linked issues, PRs, incident records, and accepted decisions.
  Note duplicate, superseded, or already-resolved work with supporting pointers.
  A recommendation to close an item is distinct from closing it.
- For a possible duplicate, compare its trigger, affected revision, and observed
  behavior with the canonical item. Check the canonical item's current state.
  Cite evidence for each match. A similar symptom on a newer revision after the
  older item closed is a separate regression lead until evidence proves a match.
- Confirm the affected component and current revision. Inspect related public
  behavior, source, tests, configuration, versions, and recent changes where they
  can explain the report. Search only the relevant scope; note search limits.
- Compare expected and reported behavior. For failures, retain minimal inputs,
  environment, frequency/impact, and the actual reproduction result. Distinguish
  a failed application check from unavailable tools or credentials. A CI badge or
  old transcript alone does not verify the current local revision.
- Check what the local readiness/status rule requires. Examples can include an
  acceptance check, resolved dependency, human decision, or ownership. These are
  inspection prompts, not labels or required tracker fields to install.
- For existing PRs, retain identity, base/head, purpose, changed scope, accepted
  feedback, unresolved review threads, and check revisions. Preserve attribution.
  A proposed takeover or branch change is a later action with its own scope.

## Evidence groups

- **Reported facts:** what a person, issue, PR, or log excerpt supplied claims.
  Record its source and version/date if available. Retain conflicting reports.
- **Verified facts:** direct observations from inspected sources or executed
  checks. State exactly what was established and on which revision/environment.
  Source inspection proves the inspected statement or code, not an unrun result.
- **Assumptions:** working inferences not established by evidence. Give the
  reason, consequence if wrong, and how to check or resolve each material one.
- **Unknowns:** missing or inaccessible facts and unresolved decisions. Say what
  was tried, why it matters, whether it blocks work, and who/what can resolve it.

If a group is empty, say so. Move a claim between groups only with new evidence;
retain enough provenance to explain the change. Redact secrets and personal data.

## When evidence returns

- Compare each reply with the open questions and the existing brief.
- Close questions that the reply answers. Keep unanswered questions open.
- Rerun only checks that the new evidence enables. Record each command, revision,
  and result. Do not claim that a report is verified unless a check establishes it.
- Update the evidence groups, blockers, and readiness. Name each remaining blocker.
  Give one next action.
- Keep a proposed tracker transition separate from an authorized tracker write.

## Confirmed duplicate

Complete intake when evidence supports the match and the canonical item. Link to
the canonical item. Cite evidence for each match. Give one proposed next action
in local tracker terms. Use the existing status scheme. Do not add a duplicate status. Implementation readiness
does not apply to this disposition. Do not close a tracker item without authority.
Do not change a tracker item without authority.

## Agent-ready brief

Use the project's existing issue/brief format and storage when available. For a
small intake, chat can carry these fields; larger work needs a durable pointer.

```text
Item and target: identity, project/component, workspace/revision
Goal and success check: desired behavior and observable acceptance
Classification: local category/status, definition source, rationale
Application: proposed or applied; actual write result if authorized
Scope: included work; exclusions and authority limits
Evidence: reported facts; verified facts; assumptions; unknowns, with pointers
Current context: relevant code/tests, dependencies, prior decisions, PR head/base
Risks and blockers: impact, unresolved decisions, access or verification gaps
Readiness: ready or incomplete/blocked against local criteria, or not applicable
  to a supported duplicate disposition
Intake result: PASS / ISSUES / BLOCKED, with limits
Next: named skill + this brief's actual pointer, or completed intake endpoint
Next action: one concrete step, owner/input needed if blocked
```

When no tracker scheme can be found, record the bounded search and describe the
work in plain language. Mark local category/status unresolved and the brief
provisional. Ask about a missing mapping only if classification or the requested
action depends on it. A hosted tracker access failure is not an empty tracker.

For example, a target may define type `Defect` and status `Awaiting evidence`.
Use those exact terms only after inspecting their definitions. A report saying
"export fails" with no accessible reproduction remains reported, with unverified
behavior and a missing input in the brief; it does not become agent-ready merely
because a classification was proposed.
