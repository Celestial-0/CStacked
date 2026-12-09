# Real-surface procedure checklist

## Ground the procedure

Identify the actual application/CLI/API/service, its source entrypoints, revision
and local modifications, and the behavior contract. Prefer existing project
commands and stable selectors, options, routes, or public calls. Build/lint success,
process readiness, or a health endpoint alone does not establish feature behavior.
Cover each requested journey; list omitted surfaces and their consequences.

Use the project's procedure/skill location and format. Write a portable Markdown
procedure when no local format exists. Create a project-local Agent Skill only
when requested or conventional, with valid frontmatter and resources inside its
own root. A host-specific tool can be an explicit prerequisite for that target;
the reusable CStacked workflow requires no particular host.

## Required procedure content

### Bind execution to the intended build

Before the first journey, compare the intended build with the artifact under test.
Use a read-only check through project evidence, such as immutable build metadata or an artifact digest.
For a served instance, record its address and instance handle. For a local CLI, resolve the executable or script the command selects.
Record the target, expected identity, observed identity, check time, and evidence path.
Tie the expected identity to the intended source and relevant local changes.
Obtain the observed identity from the running instance or the selected local artifact.
A matching commit alone is insufficient when relevant build inputs have local changes.
Health, readiness, checkout HEAD, and a common journey result do not prove served build identity.
If identity evidence is missing or differs, stop setup for that instance.
Mark its requested journeys unrun with the exact identity prerequisite.
Repeat the identity check after an instance change or restart.

### Describe the scoped run

- **Setup:** source/build identity, working directory, runtime/tool versions,
  install/build/start commands, dependency services, configuration names without
  secret values, authorized account/role, input data provenance, and readiness
  check. Identify owned ports, processes, temporary data, and shared resources.
  Use isolated real instances where available; do not reset a user's session.
- **Execution:** exact ordered commands or interactions and complete small inputs,
  with stable handles from the actual target. Include the failure/recovery or
  compatibility path required by the contract. Distinguish prerequisites from
  actions to avoid reporting setup failure as product failure.
- **Expected observations:** independent expected exit/status, output/state,
  visible errors, and required effects. Cite the contract or known example. Check
  relevant persisted results through the public surface; use authorized logs or
  storage inspection as supplementary evidence, not a substitute for the journey.
- **Evidence:** action plus resulting observation, command/transcript, relevant
  logs, responses, or screenshots, revision, environment, time, and exact artifact
  location. Redact secrets and unnecessary personal data. Label each result as
  observed, failed, unrun, or inconclusive; an instruction is not a run transcript.
- **Cleanup:** stop only owned instances by recorded identity; remove only owned
  disposable state. Specify safe teardown on failure, evidence retention outside
  disposable state, and a final check that artifacts remain and owned resources
  are released. Do not perform an unapproved destructive cleanup; report residue.
- **Repeatability:** reset/reseed steps using safe owned data, unique run identity,
  initial/final state, ordering, timeout and bounded retry policy, nondeterminism,
  concurrent-instance conflicts, and rerun command. A retry records the original
  failure; repeating until green does not erase it. If no reset is safe, state that
  the procedure is single-use and what must change for another run.
- **Limits:** unavailable runtimes/dependencies, manual steps, omitted environments
  and paths, external effects not exercised, and conditions that invalidate the
  procedure. No synthetic runtime, invented target, or claimed unobserved result.

## Failures and maintenance

Record each requested journey separately as passed, failed, unrun, or inconclusive.
Retain each executed journey's inputs, observations, and evidence location.
For each unrun journey, name the exact missing prerequisite and the smallest action that permits execution.
Use aggregate ISSUES when meaningful execution leaves a failed, inconclusive, or unrun journey.
Meaningful execution exercises requested behavior, including an observed behavior failure.
Source inspection, health responses, and other setup checks alone do not count.
Use aggregate BLOCKED when a prerequisite prevents every requested journey.
For example, preserve a passed ordinary export when the admin export lacks an authorized admin test account.
Mark the admin export unrun, return ISSUES, and request only that account.
If both exports need a missing test session, mark both unrun and return BLOCKED.

Finish independent inspection when the target, behavior, or safe access is missing.
A source-grounded draft can still be useful; label its unexecuted journeys and their prerequisites.
Never silently install tools, change credentials, broaden permissions, touch production, send messages,
or weaken the scenario to bypass the gap.

On surprising behavior, preserve the first signal and check target identity,
readiness, inputs, and harness before distinguishing procedure drift from a product
defect. Correct evidenced procedure drift only within scope and rerun the affected
steps. Report a product defect with the original expectation; fixing it is separate
authorized work. Capture cleanup failures and remaining owned resources.

When maintaining a procedure, reconcile its existing journey inventory with current
source and requested scope. Mark each journey exercised, unrun, or obsolete with
evidence; keep omitted coverage visible. Move its last-verified revision only for
the steps actually rerun. Recheck on relevant command, interface, dependency,
permission, or behavior changes.

## Separate procedure and run record

The reusable procedure describes how to run; a dated run record describes what
occurred. Record manual/operator evidence as one-time evidence, even when the
recipe is repeatable. Claim automated regression coverage only when a real checked-in
test or harness exercises the behavior with assertions, a documented invocation
and runner/CI integration status, and an observed result. A checklist, screenshot,
generated script, package validation, or successful install alone proves no future
behavior coverage. State whether a second clean run actually tested repeatability.
