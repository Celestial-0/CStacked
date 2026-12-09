# Ticket graph execution checklist

## Ready frontier

For each ticket, record its ID, scope, status, blockers, affected boundaries, and
verification path. Read the project's dependency and closure rules. Record what
satisfies each edge. A ticket enters the frontier only when it is in the
authorized scope and every referenced blocker meets those rules. Keep invalid
references, cycles, unknown status, and unresolved scope visible. A structural
validator can find graph errors; it cannot decide semantic readiness.

Some projects keep prerequisite issues open until the final merge. Use integrated
acceptance evidence for a code prerequisite only when local conventions explicitly
permit that distinction. Record the rule, prerequisite ID, integrated revision or
working snapshot, and passing acceptance evidence in the existing ticket trace or
coordinator ledger. Keep the actual tracker status visible. Reconcile this record
with current source and checks after integration, interruption, or external changes.
Recompute the frontier after verified integration. Failed or stale evidence does
not satisfy an edge.

Preserve release, external, decision, and explicitly closure-dependent blockers.
If local conventions require closure or do not establish an integration-based
rule, keep the ticket blocked and report the exact unmet condition. Do not close
an issue early or merge to advance the frontier.

## Resume interrupted work

Before you dispatch work, compare the current integrated diff with the scope of
each open ticket. Use saved handoffs to locate changes when available. Inspect
the current files to confirm which changes are present. Include staged, unstaged,
and relevant untracked changes in a working snapshot.

- If the full change is present, resume at graph ticket completion. Keep the
  ticket out of the implementation frontier until you identify a correction.
- If part of the change is present, preserve it. Dispatch only the confirmed
  remaining work when the ticket is ready.
- If you cannot determine which changes are present, record the missing evidence.
  Defer dispatch for that ticket until you resolve the gap.

## Worker starting state

For each dispatch, pin the coordinator's current integration revision or authorized
working snapshot. Include the required prerequisite IDs, integrated changes, and
acceptance evidence. For uncommitted work, identify the snapshot with its base
revision and retained diff or content evidence, including relevant untracked files.
Commits remain optional under the project's workflow.

Before editing, each worker must inspect its actual revision and working state.
Compare them with the supplied baseline. Check that the checkout contains each
required prerequisite's integrated files and contracts. Record the expected
baseline, actual starting state, and the observations that verify the contents.
A branch name, ancestry check, tracker status, or worker summary alone is not
proof that the required contents are present.

On mismatch, stop before implementation. Safely recreate or update only the
task-owned checkout from the authorized baseline when the host supports it.
Preserve dirty and unrelated work; do not reset or discard it. Repeat the check
after recovery. If isolation cannot preserve the baseline, serialize on the correct
state. If no safe path is available, report BLOCKED with the expected state,
observed state, missing prerequisites, and one next action. Refresh the baseline
and prerequisite evidence before a later dispatch after integration or a state
change.

## Serial or isolated execution

Use serial execution when there is one ticket, when ready tickets depend on one
another, or when scopes, files, shared interfaces, data, or verification conflict.
Parallel writes are safe only when all of these are true:

- At least two tickets are ready at the same time.
- Their actual write sets and contracts do not conflict.
- Each change can be verified independently before integration.
- The host supports separate worktrees or equivalent isolated checkouts.
- One coordinator retains decisions, integration ownership, and final checks.

If any condition is uncertain or unavailable, serialize. Do not assume a host
API, create an unapproved branch, or describe serial work as parallel.

## Per-ticket trace

```text
Ticket: <ID and title>
Scope: <included behavior and exclusions>
Baseline: <expected integration revision or authorized working snapshot>
Workspace: <branch/worktree, actual starting revision and working state>
Prerequisites: <IDs, dependency rules, integrated evidence, verified contents>
Result: <changed paths and commit, if any>
Evidence: <worker commands, results, direct observations>
Acceptance: <integrated revision or working snapshot, checks, results, pending checks>
Status: <local tracker status and evidence basis>
Remaining: <blockers, limits, uncertainty>
Next: <one action>
```

## Graph ticket completion

After integration, read the current source and tracker. Compare the combined
change with the accepted spec. Use evidence from checks that run after
integration on the current integrated revision or working snapshot. Run each
required check that lacks current integrated evidence. Record the integrated
revision or working snapshot and each check result in the ticket trace.

Only the coordinator can update graph ticket completion. When the required
checks pass, update the tracker according to local closure rules. If a required
check fails or is pending, keep the ticket open. If a required check fails or is
pending, keep its dependent tickets blocked. Record each failed or pending check
in the handoff. If you dispatch a correction, limit its scope to the remaining
work on the integrated change.
