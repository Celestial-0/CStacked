# Ticket graph guide

## Local conventions first

Inspect the target's tracker documentation, existing tickets, status terms,
identifier rules, numbering order, filename pattern, blocker syntax, and
verification conventions. Reuse them. Do not impose `.scratch/`, Markdown files,
numeric IDs, or a `Blocked by:` label on projects that use another tracker.
When no convention is established, keep a proposed breakdown unsaved and ask
only for the storage or relationship decision that blocks publication.

## Accepted contract check

Read the accepted framing pointer and the source and scope of spec acceptance.
Identify the accepted spec contents through a retrievable snapshot, digest with contents, or revision that identifies those contents.
Include working changes when HEAD does not identify the accepted contents.
Compare current contents before decomposition. A matching path alone does not establish the accepted version.
Inspect differences for changes to behavior, scope, constraints, decisions, or acceptance checks.
Use the retrievable accepted version or hold affected decomposition when a material difference lacks acceptance.
Report the mismatch and preserve intervening edits.
Do not silently replace the accepted contract with a draft at the same path.
Proceed without another approval when existing acceptance and ticketing authority still cover the contract.
Record harmless content differences and why acceptance still applies.
Keep an unaccepted choice open; a reviewable spec alone does not establish acceptance.

## Useful slices

- Give each ticket one outcome that can be reviewed or demonstrated on its own.
- Include all layers needed for that outcome, such as behavior, tests, docs, or
  migration, rather than grouping work by technical layer alone.
- State explicit scope boundaries, produced artifact or behavior, acceptance
  checks, and how to verify them. Use the project's ticket template and status.
- Split independent work only when the slices can make useful progress without
  pretending a dependency exists. Record genuine prerequisite edges and leave
  unrelated tickets unblocked.
- Order IDs by dependencies only if local numbering is dependency ordered.
  Preserve established identifiers when adding work to an existing tracker.

## Migration slices

Select the slice boundary from the accepted compatibility and verification
constraints. Keep a small internal change in one coordinated slice when all
affected callers can move and be verified atomically. It needs no adapter.

When compatibility obligations or independently landed batches require coexistence,
use expand -> caller migrations -> contract:

- Expand: add the replacement alongside the old form. Preserve required behavior
  and compatibility while both forms exist.
- Caller migrations: group callers into bounded, separately verifiable batches.
  Block each batch on expand. Leave independent batches unblocked from each other.
  Give each batch behavior checks and an observable migration outcome. If batches
  cannot be verified independently, keep them coordinated or surface the missing
  verification boundary.
- Contract: retire the authorized obsolete surfaces. Block this ticket on every
  caller migration. One completed migration cannot satisfy another's blocker.
  Require all migrations' verification evidence and satisfied compatibility
  obligations before retirement.

Record the known consumers and superseded entrypoints, adapters, examples, and
implementation-specific tests in the relevant tickets. Map important behavioral
assertions to checks at the migrated public seam. Remove a redundant test only
after its useful assertions are preserved; retain unique regression coverage.
For each retained obsolete surface, record why it must remain, its owner, and an
observable removal condition. Keep removal blocked when required consumer or
compatibility evidence is unavailable.

Give contract a remaining-caller check and retirement evidence for the named
surfaces. State the searched revision, paths, consumer boundaries, and exclusions.
No matches establishes only that no caller was found in that scope. It does not
establish that no external caller exists or authorize removal beyond accepted scope.

## Acceptance coverage

Before saving, map material accepted behavior to the tickets' observable checks.
Check that every check traces back to accepted scope and has an owning ticket.
Name an observation that would falsify each acceptance criterion. Repair missing
coverage within the accepted spec; surface a scope conflict without revising the
spec silently. Reuse spec checks and existing coverage where they fit.

Carry each independently known expected result and its basis from the accepted spec into its owning ticket's check.
Use accepted inputs or contract evidence for expected values.
Do not derive the expectation from the same service under test.
For two known selected records, require count `2`, the exact destination, and both expected records after confirmation.
A service response and preview that both report `1` fail the count check, even with correct preview ordering.

For each behavior-changing ticket, name at least one observation that distinguishes
the baseline from the intended result. A count and destination in an existing
post-write summary do not prove a required preview before writes. An observation
of no write before confirmation distinguishes that ordering. Use inspected baseline
evidence when available. Mark an unverified baseline and unrun checks explicitly;
leave red/green execution to implementation.

Separate changed behavior from preserved invariants. Refactor invariant checks
can already pass. Name the separately verifiable structural outcome when that is
the ticket's accepted purpose. Keep the cross-check proportionate; it needs no
new artifact or exhaustive state inventory.

When accepted behavior spans tickets, assign its integrated acceptance check to
one owning ticket. Name the ticket owner who must run the check.
Name the required ticket outputs and the integration point.
Keep the owning ticket incomplete until that check passes after integration.
For cancellation and queue execution, cancel a queued export before the worker
processes it. Then let the worker process that job. Check that the destination
stays absent. A canceled-status check and an ordinary export check cannot
establish this result.

## Graph checks

Check every local ticket ID and filename against the project's own rules.
Require the local blocker field on every ticket; use its explicit no-blocker
value when there is no prerequisite. Parse references as IDs, reject malformed
lists and duplicate edges, and confirm every local reference resolves.
Inspect the full dependency graph for cycles, including relevant dependencies
outside the selected folder.

Preserve each real tracker dependency, including completed prerequisites when
local rules require their edges. For each prerequisite outside the selected
folder, record its real ID, tracker location, observed status, and check source.
Use a tracker-aware validator or direct inspection of the authoritative tracker
record. Check identity separately from completion under the project's dependency
rules.

- A verified completed external prerequisite satisfies its edge under those
  rules. Keep any required tracker edge. It does not block an otherwise ready
  ticket.
- A verified open external prerequisite remains a valid reference. Keep its
  dependent tickets blocked.
- A missing or unreadable external record leaves identity or completion
  unverified. Keep the dependent tickets blocked. Report the evidence gap.
- A local ID that has no ticket and no verified external identity is a broken
  local reference. Report the graph error.

The CStacked source package includes a deterministic checker for Markdown specs
and flat Markdown ticket folders. It resolves IDs only inside the selected
folder. It does not read tracker status or external records. It reports an
outside reference as missing, even when that external ticket is complete.
This diagnostic alone does not establish a broken tracker reference.

Use that checker for a graph whose references fit its supported scope. For a
graph with outside dependencies, use a tracker-aware validator or manual graph
checks. Preserve missing-local-ID and cycle checks. Record each checked source
and any unchecked part of the graph. If the required graph cannot be checked,
report BLOCKED. The checker's defaults cover one convention. Structural
validation cannot establish semantic ticket quality.
