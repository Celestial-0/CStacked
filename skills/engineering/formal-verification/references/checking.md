# Modeling and checking evidence

## Choose the assurance claim

Identify what ordinary tests miss. Examples include interleavings, retry and
lease states, parser input classes, resource safety and transitions with
irreversible effects. If the potential harm and difficult cases do not justify
the cost, skip explicit modeling.

Identify what the method checks.

- An abstract model.
- Real code with bounds on executions or inputs.
- A theorem under stated assumptions.

Give test results and manual case analysis separately. Neither method gives a machine-checked proof.

For a Lean audit, follow the [toolchain checks](references/lean-proof-audit.md#toolchain-preflight-and-allowlist-policy).
Never run `leanchecker --help`.
For other methods, use the tool's version or help command to show that the tool is available.
You can also use evidence that the project has the dependency and a command that runs it.

If the claim depends on how the tool works, give evidence for the applicable version.
Use primary documentation or local evidence from the tool or its source. Record unavailable sources as a limit.

### Select a verification method

Select the least costly credible method. No specific tool or modeling language
is mandatory. Project constraints override the defaults in the table. Record
why the method fits the property. Never install a tool silently.

| Property or question | Default method | Fallback when no suitable tool exists |
| --- | --- | --- |
| Event ordering, interleavings, concurrency races, retries or leases | If a local checker is available, run a bounded transition model, such as a TLA+ model. | Run bounded tests of interleavings in real code. Examine the traces manually. Tell the user that these checks give weaker assurance than model checking. |
| Property that must hold for all inputs (arithmetic, bounds, memory or parser invariant) | If a local code-level verifier is available, run the verifier directly on the code. | Test real code within bounds or with generated inputs. Tell the user that the tests give weaker assurance than a verifier or proof. |
| Lean 4 theorem or saved audit | Follow the [Lean 4 proof audit](references/lean-proof-audit.md). For current source, use `--file`. For saved evidence, use `--facts`. | Without Lean, use `BLOCKED` for the source check. You can still reassess a saved audit offline. |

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

Use the original configuration, assumptions, and bounds to classify the exact trigger.

- If the trigger is reachable, give a witness. A valid witness establishes reachability even if exploration stops early.
- If the trigger is unreachable within the bounds, give the evidence.
- If neither conclusion has sufficient evidence, record reachability as unverified.

For example, a trace can show that a worker received a cancellation request.
To show that the worker tried to complete the canceled work, the trace must include the later attempt.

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

### Retire an obsolete check

Examine the current contract and the change record.

If the promise still applies, record the change as drift. Update the mapping
between the model and the code. Rerun the check. For example, a refactor that
moves charge retries counts as drift if the contract still forbids duplicate
charges.

Retire a check only if the evidence shows that the property and the covered behavior no longer apply.
Bounded unreachability alone never justifies retirement.
A clean bounded run cannot prove that a property is obsolete.

1. Make sure that the property is no longer part of the contract.
2. Make sure that the code no longer implements the behavior that the check covers.
3. Save a retirement record with the property, original promise, revision and
   location of the gate to remove.
4. In the retirement record, include evidence from the contract and the change
   record.
5. Within the authorized scope only, remove the obsolete check from active gates.

## Counterexamples and check sensitivity

Keep the raw trace. Give the shortest relevant sequence in the project's terms.
Include the initial state, actions, interleaving, input, violated property, and consequence.
Compare the trace with the code. Identify the result as a real violation, a model error, or an unresolved mapping.

If the evidence shows a model error, correct the model within scope.
Keep the original result and explanation. Change the product only if you have permission to do so.

First use a real, existing negative case. If authorized, use a temporary variant that you control.
Record whether the variant changes the model or the implementation. Keep unrelated work intact.
Remove only your own artifacts. Then rerun the original check.

If sensitivity evidence is missing, identify the limit. Missing evidence gives no permission to add test substitutes.
It also gives no permission to change shared or production systems.

### Optional Mermaid chart for a TLA+ counterexample

Make a chart only if a recorded TLA+ run shows a nontrivial violation.
If a short ordinary run passes, do not make a chart.
Do not install TLC, Java, or an external renderer.

1. Put a compact plain-text Mermaid `flowchart TD` beside the complete, unchanged raw trace.
2. Make sure that each state and edge in the chart agrees with the raw trace.
3. Keep every distinct violating state and a shortest path from an initial state
   to each violating state.
4. If all concrete states in a merged node violate the property, use the label `breaks`.
5. If only some concrete states in a merged node violate the property, use the label `mayBreak`.
6. For a temporal counterexample, show the path and the loop as a lasso.
7. For a cycle through multiple states, identify the back edge as a loop.
8. For a self-loop without a state change, identify the step as stuttering.
9. Count every hidden or merged step.
10. Beside the chart, give the numbers or names of the hidden and merged steps.
    An omission does not show that a state is clean.

Identify every active restriction or caveat. Where applicable, include
`CONSTRAINT`, `ACTION_CONSTRAINT`, `VIEW`, `SYMMETRY`, excluded initial states,
early stop and deadlock handling.

For example, if a merged node represents two invalid states and one valid
state, use the label `mayBreak`. Keep both violating states and their paths
in the raw trace.

## Replay a relevant counterexample at a real seam

Replay the sequence only if all these conditions hold.

- The model represents the behavior of the implementation.
- The counterexample concerns the property under review.
- An existing test, command, API, or other public operation can expose the sequence safely.
- You have permission to run the sequence with read-only or disposable data.

Do not use production access. Do not add a harness, dependency, or provider solely for replay.
Do not edit the product solely for replay.

1. Keep the raw trace, model identity, source revision, tool version, assumptions, bounds, and correspondence status.
2. Map each action in the shortest relevant sequence to a concrete public operation.
3. For each action, record the initial model state and the expected final state or property result.
4. Record the initial state and operation in the implementation.
5. If the conditions for replay hold, run the mapped sequence.
6. For each action, record whether it ran, was impossible, or was unavailable. Include the observed result and evidence.

Use the result that matches the evidence.

- If the complete replay shows the violation, use **actual replay — implementation defect**.
- If the complete replay shows no violation, use **actual replay — no violation observed**.
  Unless the source explains the difference, record the correspondence as unresolved.
- If the code makes a required precondition or operation impossible, use **impossible model step — model error**.
  Keep the original trace.
- If the seam, runtime, controlled interleaving, or access is unavailable, use **unavailable replay — unresolved correspondence**.

An abstract trace or a partial replay alone cannot prove that the product has a defect.
Without a replay, do not claim that replay passed. Keep the original bounds and limits on the model result.
After a relevant change to code, assumptions, bounds, tools, or the seam, check correspondence again.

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
