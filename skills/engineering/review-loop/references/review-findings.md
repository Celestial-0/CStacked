# Review findings and adjudication

Use one record per distinct, evidence-backed root cause. Preserve the review lens
and merge duplicate reports instead of counting them as separate defects.

## Finding record

- ID and source lens: intent/spec, standards/code quality, or adversarial check.
- Changed code: file and line, symbol, behavior, or affected diff hunk.
- Claim and impact: concrete failure or consequence for a caller, user, contract,
  data, security boundary, or maintenance burden.
- Severity: blocker, high, medium, low, or nit, with a short consequence-based
  reason. A style preference without a violated standard or concrete impact is
  not an actionable defect.
- Evidence: exact source, diff, test, command, output, or observation. State whether
  it is direct evidence or inference.
  Include the checked snapshot captured during the check, with its base, scoped tracked inputs, and relevant untracked contents.
- Uncertainty: what was not observed, why, and what evidence would settle it.
- Proposed action: smallest in-scope correction or check.
- Disposition: `fixed`, `disagree`, or `deferred`.
- Rationale/evidence: why that disposition fits, including the actual fix and
  verification for `fixed`, the contrary evidence for `disagree`, or the reason,
  owner/decision, and reopening trigger for `deferred`.
- Re-review status: `not-needed`, `pending`, `verified`, or `blocked`, with the
  inspected scope, checked snapshot, and evidence when checked.

Keep proposed findings separate until evidence has been independently checked.
Use `fixed` only after the correction and applicable verification pass. Use
`disagree` when evidence shows the claim is false or does not violate the stated
contract. Use `deferred` when a material concern remains but is outside scope,
unsafe to change, or needs a decision or unavailable evidence. Do not describe a
deferred concern as resolved.

## Re-review boundary

Re-review only behavior changed by a fix and unresolved material findings. Record
those paths or findings in the re-review status. Mark unrelated entries
`not-needed`; do not restart the entire review for a nit. A blocked re-review names
the missing code, access, runtime, or decision and its consequence.
Compare current scoped contents with the checked snapshot before reusing a verified status.
After a mismatch, mark affected coverage `pending` until a scoped refresh verifies the current contents.
Retain the earlier result with its original snapshot. Keep unaffected coverage and completed-round counts.
