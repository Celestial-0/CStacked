# Panel input, report, and coverage ownership

The coordinator owns assignments, the coverage record, and the aggregate ledger.
Each reviewer owns one direct pass and its separate report.

## Prepare each brief

Give reviewers the same stable code input and the sources needed for their lens.
Resolve committed revisions and require reads of those contents. For WIP, preserve
the selected net files, relevant untracked contents, comparison, and baseline/HEAD
provenance. Identify that snapshot or record file digests. A commit SHA alone does
not identify current working files. Keep intent and standards sources stable too.

Give each reviewer:

- One pinned question or explicit bounded set of questions, with included paths.
- The input identity, required sources, evidence requirements, and stop condition.
- Read-only source access. Assign a different writable report path for each
  reviewer if reports are files. Put reports outside the reviewed input and apart
  from the aggregate ledger. Reply-only reports need no writable file.
- A direct-review boundary: perform the assigned review yourself. Do not start
  agents or review orchestration unless the coordinator assigns nested delegation.
- A peer-report boundary: avoid peer reports until you submit your own report.
  Exclude peer report paths from searches when possible.
  Disclose accidental exposure in your report. Identify the peer report and the contents you saw.
- A return contract: question answered, actual revision or snapshot, inspected
  paths, findings and evidence, checks, and omitted or blocked coverage.

Do not let reviewers update peer reports or the aggregate ledger. Preserve each
original contribution before the coordinator consolidates it.

## Preserve concurrent inputs

Delay shared-checkout fixes until every reader of that checkout finishes, even
when fixes are authorized. Alternatively, preserve immutable inputs for ongoing
readers before editing a different copy. A recorded SHA does not protect readers
who still open mutable working files. An unchanged shared checkout is sufficient
for ordinary read-only review; a worktree is optional.

Put checks that mutate files in owned disposable copies. Serialize them after
readers if a shared checkout is necessary. Preserve its reviewed state and restore
only task-owned effects before reuse. If any input changes under a pass, invalidate
affected coverage. Keep useful evidence at its original pin and require a scoped
re-review at the new pin before claiming that coverage is complete.

## Reconcile the coverage record

For each required question, record the assigned reviewer, expected input identity,
returned answer, actual inspected paths and revision or snapshot, and result or
gap. Record peer-report exposure and whether required independence was met.
Accept coverage only when the answer addresses the question on the assigned
input. Intentional overlap does not replace an uncovered risk boundary.

After peer-report exposure, retain evidence that the coordinator can check against the pinned source and contract.
Keep that report's actual input identity and disclosure with its findings.
An exposed report does not satisfy a required independent pass.
Mark that pass outstanding. Name a fresh, unexposed pass as the bounded next check when independence is required.
Apply the entrypoint's verdict rule to the requested decision. Do not erase supported evidence because independence is missing.

For example, revocation, old-client compatibility, and rollback are three required
questions. Three token-parsing reports omit rollback. A report for another revision
leaves its assigned current question unchecked too. Retain useful findings from
those reports, but state both gaps. Two reviewers can cover all three questions if
their bounded assignments and returned evidence do so. Use the entrypoint's
ISSUES/BLOCKED rule; report count and agreement cannot establish correctness.
