# Ticket implementation checklist

## Entry gate

- Identify the exact ticket and its parent specification or approved scope.
- In the local tracker, make sure that the ticket is ready.
- Examine every blocker in the tracker. A dependency number alone does not show that the prerequisite is complete.
- Before you edit, record the current revision, staged changes, unstaged changes, and untracked files.
- Compare the requested scope with the initial record.
- Keep the contents and staging state of unrelated changes intact, including other hunks in the same file.
- If the ticket is ambiguous, out of scope, blocked, or in material conflict with the accepted specification, stop.
  Identify the exact conflict and the next owner.

## Contract and evidence

- Map each acceptance check to an observable result and a real verification path.
- Prefer behavior checks through the public interface or real application.
- Before you edit, use reliable, current baseline evidence if available.
  Otherwise, run practical checks for the affected behavior only.
  A full test suite or a new harness is unnecessary for this baseline.
  If you cannot get a baseline, record the gap.
- For each check, record the command, revision, snapshot, workspace, result, relevant output, and failures.
  When the check runs, record the tracked and untracked inputs in scope.
  Follow the snapshot instructions in Celestial's taste.
- Before a new test, state the public seam, what it observes, and what it misses.
  Use project contracts and conventions to choose a credible seam. Ask only when
  the seam or behavior is materially unsettled, the choice changes the result,
  or no credible seam exists.
- At closeout, use the evidence to classify each failure.
  - For a matching failure before the change, use `pre-existing`.
  - For a new failure, use `introduced` only if the evidence links the failure to the change.
  - If the results vary across comparable runs, use `flaky`.
  - If setup or the runtime prevented the check from testing the change, use `environmental`.
  - If the evidence does not support a classification, use `unverified`.
- Keep red-before-green evidence for new behavior separate from baseline and
  final-revision checks. Retain relevant output from the initial baseline and
  final checks. Preserve unrelated failing fixtures and report them.
- Keep tests focused on user-visible behavior, not private helpers or call order.
- For each requested test double, give the reason for its use.
  Compare the test double with the real implementation. Include differences in fidelity and maintenance costs.
  Before you add the test double, wait for the user's approval.
- Separate changed behavior from structural cleanup. Do not use cleanup evidence
  as proof of behavior.

## Check the proposed commit

An ordinary `git commit` includes all staged changes.
If you pass paths to `git commit`, Git can include unstaged hunks in those files.

1. Identify the exact files and hunks that the ticket authorizes.
2. Before you stage any changes, compare the current index and working tree with the initial record from **Entry gate**.
3. If you cannot isolate the ticket changes and keep prior work and its staging state intact, stop.
   Do not stage any changes. Do not commit. Identify the conflict and the necessary decision.
4. Prepare only the authorized changes.
5. Immediately before you commit, examine the full diff from `HEAD` to the proposed commit.
   - For a commit from the index, use `git diff --cached` without a path filter.
   - For any other method, examine the exact tree that Git will commit.
6. Compare every file and hunk with the changes that the ticket authorizes.
   Include additions, deletions, renames, and file mode changes.
7. If an authorized change is missing or the proposal includes an unrelated or unclear change, stop before you commit.
8. Commit only the exact proposal that passed these checks.
9. Compare the full diff of the actual commit with the proposal.
10. Compare the contents and staging state of each unrelated change with the initial record.
11. If either check fails, show the user each difference before you attempt any repair.

## Closeout record

Record the ticket ID and status, affected paths, current revision, and any related commit.
For tracker updates, follow the completion rules for your role in `implement-ticket`.

Include the checked snapshots, exact commands, results, and direct observations.
For each check that did not run, give the reason.
Before the handoff, compare the current contents in scope with each checked snapshot.
Keep a stale result attached to its original snapshot until the affected check runs again.
Identify remaining uncertainties, blockers, and one next action.
