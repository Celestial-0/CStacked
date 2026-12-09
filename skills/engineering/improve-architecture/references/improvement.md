# Architecture survey and delivery checklist

## Evidence before candidates

Map the codebase's relevant entrypoints, modules, state owners, public interfaces,
dependency/build configuration, local decisions, and verification surfaces. Sample
real flows across module boundaries and widen the survey only when a trace or
stated scope requires it. Identify inspected areas and exclusions; a sample is not
an exhaustive architecture audit.

Look for demonstrated friction:

- Ownership: the same state/invariant is coordinated in multiple places, or no
  boundary owns validation, lifecycle, or recovery.
- Interfaces: callers know internal sequencing or representation; one behavior
  change repeatedly spreads across consumers.
- Dependencies: evidenced cycles, reversed ownership, failure coupling, or actual
  variation that requires coordination across modules.
- Failures: retries, cancellation, partial writes, or degraded paths lack a clear
  owner or cannot be verified at a credible public boundary.
- Agent workflow: repeated task evidence shows costly navigation, hidden setup,
  conflicting terminology, or cross-file coordination. A documented convention or
  pointer may solve this more cheaply than an abstraction.

For each, cite current paths/symbols and caller/dependency traces, relevant tests,
incidents, change history, or observed task steps. Separate observed facts from
inferred cause and proposed benefit. A large file, low test count, search result,
or unfamiliar style alone is not evidence of architecture harm.

## Candidate assessment

Each candidate needs a bounded problem and outcome, concrete evidence, affected
owners/callers/contracts, and the smallest credible alternatives including no
change. Explain what complexity becomes local, who owns state/failure, and which
callers become simpler or safer. Name demonstrated variation; omit speculative
future use. If only one candidate is justified, do not invent more.

Record implementation effort, migration/coordination burden, new concepts and
indirection, adapter upkeep, compatibility, data/system boundaries, authority,
failure/recovery, security assumptions, and verification cost. Use estimates as
estimates, with their basis. Rank by observed pain, risk reduction, and cost; keep
the user's priorities and consequential decisions explicit.

State a checkable success signal: preserved public behavior plus the structural
outcome or measured workflow improvement that addresses the evidence. Include
baseline evidence, intended dependency/ownership change, migration order,
compatibility window, rollback/recovery conditions, and exact available checks.
Mark unavailable commands, consumers, or measurements as evidence gaps. A proposal
can be complete without implementing it; only authorized selection starts delivery.

## Selected delivery

Confirm accepted scope, exclusions, authority, current revision/dirty state, and
project decisions before edits. A selection already made by the user needs no
second selection approval. If the work is too broad or has unresolved contract
decisions, preserve a candidate/decision artifact for planning rather than quietly
expanding the change.

Establish existing public behavior at a credible seam. Implement reversible slices
in migration order; expose intended behavior/compatibility changes separately from
pure structural moves. Preserve unrelated work and approved contracts. Exercise
high-risk assumptions using real callers/services/data paths where safe; carry
unchecked ones as risks or blockers. Production, permission, credential, external,
or destructive actions require the applicable explicit approval.

### Migration and retirement

Inventory known consumers and superseded entrypoints, exports, adapters, examples,
and implementation-specific tests. Name the migrated public seam and its behavior
checks. Preserve important behavioral assertions at that seam before removing a
redundant test. Keep unique regression coverage; test age or coupling alone does
not justify deletion.

Keep an internal change in one coordinated slice when all affected callers can
move and be verified atomically. Add no adapter solely to split that change.
When compatibility obligations or independently landed batches require coexistence,
use expand -> caller migrations -> contract. Verify each bounded caller migration.
Block each migration on expand. Block contract on every migration and require
their verification evidence. Keep required compatibility through its agreed window.
Do not retire a surface while a required consumer or compatibility check is missing.

Remove obsolete surfaces only within authorized scope after those gates pass.
For each retained obsolete surface, record the compatibility reason or evidence
gap, its owner, and an observable removal condition. An inaccessible external
consumer leaves removal blocked until the required compatibility evidence exists.

### Verification and completion

Verify both axes of the improvement: public behavior and the targeted structural
change. Check affected callers, dependency direction, ownership, failure/recovery,
compatibility and data migration where relevant. Reuse applicable project checks;
compilation alone cannot demonstrate preserved behavior. Measure claimed workflow
or performance gains at the same boundary before and after, or label the gain
unmeasured. Report exact commands, observations, revision, cleanup, and limits.

Include migrated behavior checks and retirement evidence for the named surfaces.
Accept an authorized caller batch when its behavior, call sites, and required
coexistence checks pass. Report remaining callers and compatibility obligations
separately. Report retained surfaces, their owners, and retirement conditions
separately. If the accepted scope includes retirement, keep that work incomplete
until its gates pass. Failed or unverified required coexistence prevents batch
acceptance.

State the revision, paths, consumer boundaries, and exclusions of caller searches.
No matches means none found in that scope; it does not prove no callers exist
elsewhere. Distinguish verified retirement from retained surfaces and their owned
removal conditions. A pending condition is not completed retirement.

Finish with delivered versus deferred candidates, acceptance and evidence, changed
paths, migration/recovery state, and one next action. Do not mark an unexecuted
migration verified or present unselected cleanup as part of the accepted work.
