# Modeling and checking evidence

## Choose the assurance claim

Use explicit modeling only where the harm and difficult cases justify its cost.
State what ordinary tests miss, such as interleavings, retry/lease states, parser
input classes, resource safety, or transitions with irreversible effects. Choose
the least costly credible method; no tool or modeling language is mandatory.

Identify whether the method checks an abstract model, bounded executions/inputs
of real code, or a theorem under stated assumptions. Tests and manual case analysis
remain tests and manual reasoning. Tool availability is established by an actual
version/help invocation or project dependency and runnable command, not by naming
a tool. Cite version-matched primary documentation or local tool/source evidence
for semantics that affect the claim; record unavailable sources as a limit.

## Property and assumption ledger

For each property, record:

- Requirement/source, plain-language promise and harm, and precise predicate.
- Scope: initial states, state variables/input domains, transitions, actors,
  environment, error/recovery paths, and excluded interactions.
- Assumptions: trust/authority, clocks, storage consistency, ordering, atomicity,
  faults, scheduler/fairness, and third-party guarantees. Mark each checked,
  source-backed, or unverified. An assumption cannot be counted as a proved result.
- Bounds and abstraction: actor count, queue/input sizes, time/depth limits,
  nondeterministic choices, pruning/symmetry, and behavior omitted by abstraction.
- Method/tool version, configuration, complete command, model/source revision,
  expected evidence, resource/time budget, and stopping condition.

For progress claims, expose environmental/fairness assumptions and treatment of
deadlock or stuttering. For every method, inspect vacuity: can a relevant initial
state and transition occur, and are property preconditions reachable? A timeout,
incomplete exploration, unsupported feature, or solver-unknown result is
inconclusive. A zero exit code alone does not establish the desired property;
read completion status, explored scope, warnings, and property results.

Report whether the exact property trigger is reachable under the original
configuration, assumptions, and bounds. Choose one disposition: reachable,
unreachable within stated bounds, or unverified. Give a witness for a reachable
trigger. A valid witness establishes reachability even if exploration stops early.
Give evidence for an unreachable trigger. If neither conclusion has sufficient evidence, report reachability as unverified.
Reaching one action, such as
cancellation, does not establish a later trigger, such as an attempted stale
completion.

Keep the original configuration separate from a changed configuration or
deliberate variant. A violating variant shows that the variant can fail. It does
not establish reachability in the original check. Record the changed assumptions,
configuration, or code. Rerun the original check after the variant.

## Implementation correspondence

Map modeled state, initialization, each transition, and property to concrete
paths/symbols and current-revision evidence. For direct source verification, note
the covered functions and trusted contracts/runtime/library behavior instead.
Check that modeled atomic steps match actual atomic operations or state the
refinement obligation. Include retries, cancellation, failures, persistence,
concurrency, startup recovery writers, overflow/input limits, and external
guarantees where relevant.

For a separate model, start a second pass from concrete initialization and property-affecting paths.
Trace each in-scope path, including persistence and recovery writers, into a model
transition. Record an explicit exclusion or unresolved correspondence when no
transition covers a path. A complete model-to-source map does not show that every
relevant source path is modeled. Do not treat a hypothetical fixture as source
evidence.

An abstract-model pass checks the model under its assumptions. It does not prove
that the implementation refines it. Report the correspondence as inspected,
tested, mechanically established, or unverified, with evidence for that status.
Mark drift when code, assumptions, or tool configuration changes. Update the sync
revision only after checking correspondence and rerunning affected checks.

## Counterexamples and check sensitivity

Keep the raw trace and explain the shortest relevant sequence using codebase terms:
initial state, actions/interleaving/input, violated property, and consequence.
Trace it back to actual code to classify a real violation, model error, or unresolved
correspondence gap. Do not call an abstract counterexample a reproduced production
bug. Correct an evidenced model mistake within scope and retain the original
result and explanation; a product fix requires authorization for that scope.

Use existing real negative cases first. If authorized, use a disposable owned
model/code variant to show that the property can fail. Identify whether the
variant affects only the model or actual implementation. Preserve unrelated work,
clean only owned artifacts, and rerun the original check afterward. Missing
sensitivity evidence is a limit, not permission to create test substitutes or
modify shared/production systems.

## Replay a relevant counterexample at a real seam

Use this conditional bridge only when the model claims to describe implementation
behavior, the counterexample is relevant to the property, and an existing safe,
runnable public seam can expose the sequence. A seam can be an existing test,
command, API, or other public operation. It must use authorized read-only or
disposable data. Do not use production access. Do not add a harness, dependency,
provider, or product edit only to make the replay possible.

Before replay, preserve the raw trace, model version or identity, source revision,
tool/version, assumptions, bounds, and correspondence status. Map the shortest
relevant sequence one action at a time. For every action, record:

- the abstract pre-state, action, and expected post-state or property result;
- the concrete public operation and its concrete pre-state;
- the observed result and evidence; and
- whether the action was replayed, impossible at the concrete boundary, or not
  available to replay.

Run the mapped sequence only when its safety and authority are clear. A complete
sequence that observes the invariant violation is an **actual replay —
implementation defect**. A complete sequence that runs but does not observe the
model result is **actual replay — no violation observed**; keep correspondence
unresolved unless source evidence explains the difference. If a mapped action has
an impossible concrete precondition or operation, report **impossible model step —
model error** and retain the original trace. If the seam, runtime, controlled
interleaving, or required access is unavailable, report **unavailable replay —
unresolved correspondence**. A partial sequence is not a reproduced product bug.

The disposition must state which of these cases occurred. Do not convert a missing
replay into a pass, and do not call an abstract counterexample a reproduced product
bug. Keep the bounded abstract result valid at its actual strength. Recheck
correspondence after relevant code, assumption, bound, tool, or seam changes.

## Evidence and failure report

Save model/source identity, environment, tool/version and source citations, exact
commands, configuration, output/artifacts, result, checked bounds, assumptions,
correspondence status, counterexamples, sensitivity evidence, and cleanup. Label
one-time runs separately from checked-in recurring verification and state its
actual runner integration. Record original-trigger reachability and its witness or
bounded-unreachability evidence. Keep variant results and changed configuration
separate. List the in-scope implementation paths that lack model transitions.
Redact sensitive inputs and traces.

When required source/input/tool/access is absent, preserve a draft property and
boundary, name the missing prerequisite, and say that the requested proof/check
did not run. Offer bounded manual reasoning or real-code testing only at its
actual strength. Request a consequential decision or installation/access approval
only when required; do not silently add a new toolchain or claim assurance from
unavailable tooling. A bounded pass cannot become an unbounded or whole-system
claim, even if all explored states pass.
