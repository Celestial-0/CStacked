---
name: verification-skill
description: >-
  Creates or maintains a repeatable verification procedure for a real application,
  CLI, API, or service. Use when a project needs a runnable behavior check or its
  existing procedure has drifted from the target.
---

# Verify a real system

## Contract

- Trigger: create or maintain a project-specific behavior verification procedure.
- Inputs: target workspace and revision, expected behavior and scope, available
  runtime/access, and any existing procedure and verification conventions.
- Output: a reusable procedure grounded in the actual target, plus a separate run
  record with evidence, coverage, cleanup, and limits.
- Completion: setup, exact inputs and execution, expected observations, evidence,
  cleanup, repeatability, and failure handling are specified; each claimed run is
  supported by current-target evidence. Label unexecuted procedures as drafts.
- Failure: use BLOCKED when a prerequisite prevents every requested journey.
  Use ISSUES when meaningful journey execution leaves failed or incomplete coverage.
  Setup checks alone are not meaningful journey execution. Preserve each journey's
  result and evidence. Mark each unrun journey with its exact missing prerequisite.
  Request the smallest action that permits the remaining execution.

Read [Celestial's taste](references/celestials-taste.md) and the
[procedure checklist](references/procedure.md).

## Build and exercise the procedure

1. Inspect the current source, revision, project instructions, documented commands,
   actual public surfaces, existing procedures, and tests. Find setup and expected
   behavior in project evidence; ask only for material facts unavailable there.
2. Select the real user/caller path and its observable result. Identify safe data,
   instance ownership, dependencies, effects, and access before execution. Use the
   existing real harness when available. Follow shared approval rules before any
   substitute or consequential action; a mode named dry-run is not safety evidence.
3. Write or update the procedure using the checklist. Resolve actual commands,
   inputs, handles, expected outcomes, and cleanup from the target. Keep unresolved
   prerequisites explicit in a draft; never replace the target with a fake demo.
4. Before execution, use a read-only check to identify the build that will run.
   For a service, check the served instance. For a local CLI, check the executable or script the command selects.
   Include relevant local changes in the intended build identity.
   Follow the checklist's identity requirements. Missing evidence or a mismatch
   blocks setup; leave affected journeys unrun. After a match, execute the safe,
   scoped procedure against that target. Record each journey's action, result,
   environment, evidence paths, and cleanup. Recheck after procedure edits.
   Maintain an existing procedure within its authorized scope. Report product
   regressions instead of changing expected behavior to make the check pass.
5. Separate procedure completeness from observed execution. Distinguish one-time
   manual/runtime evidence from an automated check that will run again. State the
   runner and invocation for actual regression coverage; automation requires its
   own observed result. Retain evidence after cleanup and record remaining gaps.

## Handoff

Return the procedure path or inline artifact, checked revision and dirty scope,
exact execution/results, evidence, cleanup state, coverage type, limits, and one
next action. If a real failure needs diagnosis, name `diagnose` with expected
versus observed behavior and the reproduction. If durable automation is requested,
name `tdd` with the real public seam, procedure, and independent expected result.
Check destination availability before loading it; an absent skill does not mean
that phase ran. End here when the requested procedure and run record are complete.
