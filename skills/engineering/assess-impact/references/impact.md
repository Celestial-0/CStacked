# Downstream impact checklist

## Establish the change and trace boundary

Identify the actual diff/proposal, base and target revision, local modifications,
before/after contract, and the decision the user needs. Inspect current source and
project decisions before reusing previous analysis. A proposal has predicted impact;
an implemented change can also have observed impact. Keep those claims separate.

Trace evidence through:

- Callers/producers/consumers: imports, invocations, exports, entrypoints, routes,
  plugin/registry lookup, reflection/configuration, jobs, and scripts where relevant.
  Follow the relevant call and data path beyond the first match.
- Public contracts: API/CLI/library inputs, outputs, errors, side effects, ordering,
  idempotency, versioning, documentation, and externally consumed behavior.
  Include caller-dependent latency, memory, streaming, and downstream request
  fan-out assumptions when the change or source evidence makes them material.
- Data: schemas, serialization, validation, persisted records, migrations,
  backfills, caches, queues/events, retention, sensitive fields, and mixed versions.
- System/dependency boundaries: external clients, libraries/services, build and
  runtime dependencies, scheduled/asynchronous work, deployment order, feature
  flags/configuration, and old/new producer-consumer combinations.
- Failure and recovery: timeouts, retry/replay, cancellation, partial writes,
  duplicates, unavailable dependencies, rollback, irreversible transformations,
  recovery ownership, and degraded behavior.
- Security and authority: authentication/authorization, tenant isolation, trust
  boundaries, input handling, permission/credential assumptions, secrets, network
  exposure, and external effects. Do not print credentials while inspecting them.

Cite paths/symbols, contract sections, dependency manifests, consumer versions, or
actual observations for material conclusions. Record search roots, exclusions,
generated/dynamic consumers, remote dependencies, and inaccessible repositories.
No search matches means none found in the searched scope; it does not prove there
are no consumers. Test expectations describe a contract, not universal deployment.

## Risk and assumption ledger

For each consequential assumption, state:

```text
Assumption and affected caller/boundary:
Consequence if false; exposure and uncertainty:
Evidence/source and status: observed / source-backed / inferred / unchecked
Direct check: real surface, input, independent expected observation
Authority, prerequisites, isolation, effects, cleanup:
Result: actual observation, command, environment/revision, evidence location
Gap: why unchecked/inconclusive, blocking or nonblocking, next evidence needed
```

Prioritize assumptions that could corrupt data, break external consumers, expand
authority/exposure, or defeat recovery. Directly exercise the relevant real public
boundary when safe and available: an actual caller, parser/serializer, read-only
API, local command, or authorized isolated real service. Use independent contract
expectations; do not derive expected output using the changed implementation.
Before adding a substitute, follow the shared user-approval requirement.

## Safe direct checks

Inspect command/help/source or existing procedure to establish effects and target
identity before execution. A dry-run label or read-looking endpoint is not proof
of safety. Prefer local real implementations and owned disposable inputs; examine
the exact caller/version/data condition behind the assumption. Preserve the first
failure, record bounded retries, and clean only owned resources while retaining
evidence. Label manual observations as one-time evidence, not regression coverage.

For a material performance or resource assumption, use a bounded real workload
against an evidenced requirement or comparable observed baseline. Trace the
affected caller and supported input size or concurrency. When buffering replaces
streaming, check peak memory and first-byte delivery if callers rely on them.
Unchanged small-output tests do not clear that risk. If the check cannot run,
record the specific unchecked assumption and its consequence in the ledger.

For a comparison, state revisions, workload, runtime/version, equivalent build and
configuration, concurrency, and warm/cold conditions. Measure through correct
completed work, including awaited tasks and result consumption. Set a sample/time
budget and practical decision rule first. Use bounded paired or interleaved
repeats when useful; balance which side runs first. Report each side's sample
count, units, summary, spread, and failed or incomplete work. Keep small noisy
differences inconclusive when the protocol cannot resolve the decision. Range
overlap alone proves neither a difference nor equivalence. A single-run ballpark
cannot resolve the assumption. Routine changes need no benchmark or profiler
phase.

An analysis request permits inspection and safe checks within existing authority.
It does not grant production writes, migrations, deploys, permission changes,
credential changes, external messages, or mutation of external systems. Request
the required explicit approval before such an action. Credentials are never an
artifact to request in chat or copy into the report; use the host's approved secret
mechanism if access is needed. A safer local check can reduce risk but cannot prove
the untested environment or consumer condition.

## Recommendation and gaps

For each material risk, report confirmed impact, inference, supporting evidence,
remaining uncertainty, and mitigation or next check. Check upgrade/downgrade and
mixed-version compatibility, migration and rollback/recovery assumptions when
relevant; mark untested paths explicitly. Compilation, source search, and tests
outside the affected public path provide supporting evidence only.

List reachable reader and writer versions at each consequential rollout or rollback
step. Identify retained data at each step. Record evidence or a blocker before
proceeding. After rollback, check the restored reader against actual data produced
by the new writer. Identify the first incompatible write, if any, after which
code rollback alone cannot restore compatibility.

If missing evidence blocks the decision, say the change is BLOCKED pending that
specific check or decision, even if the assessment artifact is complete. For an
incomplete but useful assessment, use ISSUES and name the unresolved assumptions.
Limit a positive recommendation to the checked scope; never infer global safety
from a local pass. Include exact commands/results, revision, inspected coverage,
unrun checks, authority limits, and one next action. Product fixes and external
actions stay separate from the assessment unless specifically authorized.
