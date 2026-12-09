# Ticket implementation checklist

## Entry gate

- Identify the exact ticket and its parent specification or approved scope.
- Read local tracker state and confirm the ticket is ready. Check every blocker
  in the actual tracker; a numbered dependency is not evidence that it is done.
- Compare the requested scope with existing work and current repository state.
  Keep unrelated local changes separate and do not overwrite them.
- If the ticket is ambiguous, out of scope, blocked, or materially conflicts with
  the accepted specification, stop and report the exact conflict and next owner.

## Contract and evidence

- Map each acceptance check to an observable result and a real verification path.
- Prefer behavior checks through the public interface or real application.
- Before editing, reuse trustworthy current baseline evidence or run practical,
  narrow checks that cover affected behavior. Record each command, revision,
  checked snapshot, workspace, result, relevant output, and observed failures.
  Capture the scoped tracked and relevant untracked inputs when the check runs, as Celestial's taste requires.
  Do not require a
  broad preflight suite or a new harness. If no baseline is practical or
  available, record that gap.
- Before a new test, state the public seam, what it observes, and what it misses.
  Use project contracts and conventions to choose a credible seam. Ask only when
  the seam or behavior is materially unsettled, the choice changes the result,
  or no credible seam exists.
- At closeout, use introduced, pre-existing, flaky, or environmental only when
  evidence supports the classification. A matching failure observed before edits
  supports pre-existing; a new failure supports introduced only when evidence
  links it to the change. Variable results across comparable repeated runs
  support flaky. Classify a failure as environmental only when setup or runtime
  prevented the check from assessing the change. Otherwise, report attribution
  as unverified.
- Keep red-before-green evidence for new behavior separate from baseline and
  final-revision checks. Retain relevant output from the initial baseline and
  final checks. Preserve unrelated failing fixtures and report them.
- Keep tests focused on user-visible behavior, not private helpers or call order.
- When asked for a test double, explain its need, the real-implementation option,
  and fidelity and maintenance costs; wait for approval before adding it.
- Separate changed behavior from structural cleanup. Do not use cleanup evidence
  as proof of behavior.

## Closeout record

Record the ticket ID and status, affected paths, current revision, checked snapshots, exact commands
and results, direct observations, unrun checks and reasons, related commit if
present, remaining uncertainty, blockers, and one next action. Use the role-based
completion rules in `implement-ticket` for tracker updates.
Compare current scoped contents with each checked snapshot before carrying its evidence into the handoff.
Keep a stale result attached to its original snapshot until the affected check runs again.
