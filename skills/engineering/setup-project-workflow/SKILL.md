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
3. Inspect all five areas: issue tracker; glossary or GLOSSARY-MAP; decision
   records or ADRs; verification commands; and steering files. Follow established
   maps and links. Search plausible alternate names before reporting absence.
   Inspect real records and command definitions where available. Record the
    searched scope when evidence is missing. An inaccessible external tracker is
    BLOCKED, not absent; a missing glossary map does not prove no glossary exists.
    Treat a documented deferred glossary or ADR policy as OBSERVED. Record its
    source and creation trigger. Preserve that trigger. Missing deferred records
    alone require no gap, warning, recommendation, or ISSUES verdict.
4. Build the conventions map before proposing changes. For each area, give its
   evidence state, file or service pointer, local vocabulary, applicable scope,
   and remaining uncertainty. Separate an observed rule from an inferred pattern.
   For commands, include their working directory, purpose, prerequisites, and
   definition source. Label results VERIFIED only when the command ran on the
   current revision; otherwise label it UNRUN with the reason. Discovery does not
   require executing every command.
5. Reuse the project's tracker, status names, term structure, decision-record
   format, architecture, and toolchain. If rules conflict, record both sources
   and the applicable instruction precedence. Ask for a decision only when the
   unresolved conflict blocks the intended work. Do not import CStacked's own
   repository paths, labels, architecture, or tools into another project.
6. Recommend the smallest addition for a demonstrated gap. State why it is
   needed, how it fits the observed conventions, and what remains undecided.
   For a project with no conventions, propose a minimal project-local choice and
   label it proposed. Distinguish "not found in the searched scope" from "not
   used by this project". Make convention changes only when the request covers
   them; discovery alone produces a report. Preserve existing work and never
   claim a proposed convention is established. When edits are authorized, follow
   the [setup edit checks](references/inspection.md#authorized-setup-edits) before
   handoff.
7. Check the full request, including authorized setup edits and saved-state checks.
   When a standalone discovery or setup request is satisfied, deliver its result.
   Finish that request. Resume a specific original task only when one exists.
   Return the map to its named caller once, when the caller's input is ready.
   For an original task without a caller, name `frame-problem` for an unresolved goal, or
   `cstacked` to route that task. Check availability before handoff. Use a
   host loader or a verified direct `SKILL.md` path. If neither exists, name the
   missing skill and retain the map. An incomplete setup request keeps its failure
   and next action; routing alone cannot complete it.

## Completion and failure

Discovery is complete when all five areas have evidence states and pointers or
search limits, recommendations follow that evidence, and any next skill and
handoff artifact are named. Report PASS for a complete map without blocking
gaps. Report ISSUES when the map is usable but contains nonblocking gaps,
conflicts, or unverified commands. Report BLOCKED when missing access, target
identity, or a required decision prevents discovery or the intended next phase.
Separate discovery status from the next phase's status. A missing optional
convention can be reported accurately without blocking all work.
An established deferral policy satisfies the corresponding convention area.
Other evidence gaps can still affect discovery status.

For authorized setup edits, also require a usable saved result through the normal
discovery entrypoint and an unchanged rerun with no diff or extra files. Report
setup status separately from discovery status. Keep requested setup incomplete
when a requested change is unapplied or its saved result cannot be verified.
Successful readback and an unchanged rerun can complete standalone setup.
A later workflow is required only for an existing original task.

For each failure, name the attempted source or command, the observed error or
access limit, the affected conclusion, and one next action. Keep unavailable
service content and unrun command outcomes unknown. Redact secrets in the map;
retain only the evidence pointers needed for the next phase.
