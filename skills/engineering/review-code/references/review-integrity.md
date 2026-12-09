# Stable review inputs and separate reports

Use this procedure before dispatching reviewers or overlapping a review with
edits or checks. The coordinator owns reviewer selection and consolidation.

## Pin the input and assignment

Record each required question, assigned lens/reviewer, comparison, included paths,
and input identity. Preserve intentional duplicate passes as separate assignments.
For committed-only scope, use resolved revisions and read their actual contents.
For WIP or combined scope, preserve the net tracked result and relevant untracked
contents with a snapshot identifier or file digests. Keep baseline, `HEAD`, and
staged/unstaged provenance with that input. A `HEAD` label alone cannot pin WIP.
Keep the intent and standards sources stable too.

Give each reviewer a direct brief with:

- Its question, lens, pinned input identity, and required source materials.
- The included paths, expected evidence, and stopping boundary.
- Read-only source access and one unique writable report path if files are used.
  Keep report paths outside the reviewed input. A reply-only report needs no file.
- An instruction to perform the assigned pass directly. Forbid further agents or
  review orchestration unless the coordinator explicitly assigns nested delegation.
- A request to return the question answered, actual input identity and inspected
  scope, findings, checks, and gaps. Stop and report an inaccessible input.

Give initial reviewers no peer findings. Do not grant source edits or aggregate
ledger writes through a review brief. Only the coordinator updates the aggregate.

## Keep readers on one input

Keep a shared reviewed checkout unchanged until all readers finish. This includes
otherwise authorized fixes after an early report. Alternatively, give readers
preserved immutable snapshots before editing elsewhere. Read the pinned contents;
recording a SHA while reading mutable working files does not preserve an input.
Ordinary read-only passes can share an unchanged checkout without a worktree.

Run checks that mutate files in separately owned disposable copies. If the same
checkout must be used, wait for its readers to finish first. Preserve the reviewed
state and restore only task-owned effects before reuse. Do not overwrite user WIP.
If an input changes during a pass, invalidate affected coverage. Record what was
actually inspected and require scoped re-review at the new pin for a clean result.

## Accept coverage, then consolidate

Match every required question to the returned answer, inspected paths, and actual
revision or snapshot. A returned report is not coverage for an omitted question
or another input. Retain useful findings with their original pin. Mark missing,
wrong-revision, inaccessible, or invalidated coverage as a gap. Use the entrypoint's
ISSUES/BLOCKED rule and name the bounded next check. Do not add automatic retries.
