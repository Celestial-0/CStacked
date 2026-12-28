---
name: setup-project-workflow
description: >-
  Discovers project-local engineering conventions before workflow setup or
  unfamiliar project work. Use to find the issue tracker, glossary or
  GLOSSARY-MAP, decision records, verification commands, and steering files,
  or to recommend missing conventions from evidence.
---

# Set up the project workflow

## Contract

- Trigger: the user requests project workflow discovery or setup, or missing
  conventions block the next engineering phase.
- Inputs: target project path and intended work. Existing tracker links,
  documentation, and constraints are useful inputs, not prerequisites to search.
- Output: an evidence-backed conventions map, missing or blocked inputs,
  recommendations only where needed, and the completed endpoint or a needed handoff.
  For requested setup edits, include applied changes and saved-state checks.

Read [Celestial's taste](references/celestials-taste.md). Use the
[inspection checklist](references/inspection.md) for evidence sources and the
conventions map fields. Its filenames are search examples, not required layout.

## Inspect before recommending

1. Confirm the target project and scope. Inspect its workspace, repository roots,
   current revision, and existing changes. When scope spans repositories or
   packages, identify which conventions apply to each. If the target is unknown
   or unreadable, report BLOCKED and the required path or access.
2. Read relevant steering files from the target's root and the directories in
   scope. Follow their pointers to workflow documentation. Include applicable
   parent instructions within the host's instruction hierarchy. Derive
   conventions from the target project, not from the CStacked source repository.
3. Examine the issue tracker, glossary or GLOSSARY-MAP, decision records or ADRs,
   verification commands, and steering files. Follow the project's maps and links.
   Where available, read actual records and command definitions. Before you
   identify a source as missing, search for other likely names.

   - If evidence is missing, record the scope of your search.
   - If you cannot access the tracker, use BLOCKED for the tracker.
   - If a documented policy defers glossary or ADR creation, record the policy as
     OBSERVED. Record the source and the exact trigger for creation. Until the
     trigger applies, missing deferred records alone do not justify a warning,
     recommendation, or ISSUES verdict.

4. Before you propose changes, build the conventions map. For each area, give the
   evidence state, file or service pointer, local vocabulary, scope, and remaining
   uncertainty. Show observed rules and inferred patterns separately.

   For each command, give the working directory, purpose, prerequisites, and
   definition source. If the command ran on the current revision, record the
   result as VERIFIED. Otherwise, use UNRUN. Give the reason for each
   UNRUN command. For discovery alone, command execution is optional.
5. Reuse the project's tracker, status names, term structure, decision-record
   format, architecture, and toolchain. If rules conflict, record both sources
   and the applicable instruction precedence. Ask for a decision only when the
   unresolved conflict blocks the intended work. Do not import CStacked's own
   repository paths, labels, architecture, or tools into another project.
6. For a gap that the evidence shows, recommend the smallest necessary addition.
   Give the reason for the addition and show how it fits the existing conventions.
   Identify any open decisions. A limited search cannot prove that the project has no such convention.

   If the project has no conventions, suggest a minimal local convention.
   Identify the new convention as a proposal. Show established conventions separately.

   For discovery alone, give the findings without edits. Change conventions
   only within the scope of the request. Keep existing work intact. For authorized
   edits, complete the [setup edit checks](references/inspection.md#authorized-setup-edits)
   before handoff.
7. Compare the results with the full request, including authorized setup edits and checks of the saved files.
   If setup remains incomplete, give the reason and one next action separately
   from discovery. For standalone discovery or setup, give the requested result. Then stop.

   If an original task remains, select the applicable route.

   - When the map is ready for a named caller, return the map to that caller exactly once.
   - If the task has no caller and the goal remains unresolved, use `frame-problem`.
   - If the task has no caller and the goal is clear, use `cstacked` to route the task.

## Completion and failure

Before you mark discovery complete, examine all five areas in the map.
For each area, give the evidence state and either a source pointer or the search limits.
Make sure that the evidence supports each recommendation.
Only for a pending task, identify the next skill and the handoff artifact.
Give the discovery status separately from the status of the next phase.

For each requested phase, apply the first condition that matches.

1. If missing access, an unknown target, or a pending decision prevents that phase, use BLOCKED.
2. For a usable map with nonblocking gaps, conflicts, or unverified commands, use ISSUES.
3. Otherwise, for a complete map, use PASS.

A missing optional convention need not block all work. An established deferral
policy satisfies the corresponding convention area. Other evidence gaps can
still affect discovery status.

For authorized setup edits, use the normal discovery entrypoint to find the saved result.
Make sure that the result is usable. Apply the same setup rules again with the same configuration.
The rerun must produce no diff or extra files.

Give the setup status separately from the discovery status. If a requested change is missing, keep setup incomplete.
If you cannot show that the saved result is correct, keep setup incomplete.
Successful readback and an unchanged rerun can complete standalone setup.

For each failure, identify the source or command and the error or access limit you found.
Identify the affected conclusion. Give one next action.
Keep unavailable service content and the results of unrun commands unknown.
Remove secrets from the map. Keep only the evidence pointers necessary for the next phase.
