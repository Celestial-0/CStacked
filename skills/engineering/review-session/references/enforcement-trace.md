# Trace existing enforcement

Use this trace for a repeated mechanical error before selecting an environment
proposal. Keep the repeated session evidence as the reason for investigation.

## Inspect the relevant path

1. Reuse an available current conventions map and its verification pointers.
   Check those pointers against current source. If no map is available, record
   "map unavailable" and inspect the bounded source locations directly. At
   minimum, inspect the affected rule/configuration, local command definition and
   caller, and CI workflow/job or its access limit. Inspect only the affected
   command chain and local/CI invocation. Stop after that set when the gap is
   supported; otherwise stop when those sources and their relevant filters,
   conditions, and failure handling are exhausted. Record the search boundary and
   missing access. A separate setup workflow or an environment-wide audit is not
   required.
2. Read the applicable rule and check configuration. Determine whether they cover
   the recorded mistake in the affected workspace and files. Inspect exclusions,
   overrides, and suppressions that can change that coverage.
3. Read the command definition and its callers. Trace the documented local entry
   command and the actual CI invocation to the affected check. Include working
   directory, arguments, workspace filters, job conditions, and failure handling
   where they affect coverage. A command's existence does not show that it runs.
4. Retain exact definition and invocation pointers. Separate source inspection,
   recorded run evidence, and independently observed current runs. For a run,
   record the command, working directory, revision, result, and coverage limits.
   Mark unrun commands UNRUN. Keep inaccessible or unobserved CI results unknown.
   Validate any historical command against current instructions and scope before
   use. An analysis-only request returns a plan without executing source workflows.

## Classify the gap and select a proposal

- **Absent enforcement:** no relevant check was found in the bounded inspected
  sources. State that boundary. Propose a small deterministic check only when
  the repeated mistake warrants one.
- **Ineffective check:** the check is reached, but its rule, configuration, or
  result handling does not reject the mistake. Cite the supporting evidence.
  Prefer repairing that check or its configuration.
- **Unreached check:** the check covers the mistake, but the relevant local or CI
  command never reaches it for the affected workspace or files. Cite both the
  coverage evidence and the invocation gap. Prefer repairing the existing command,
  workspace filter, or job wiring.
- **Unknown:** available evidence cannot distinguish these cases. Name the missing
  definition, invocation, or result and one bounded next check. Keep a suspected
  cause provisional. A missing log alone does not prove a check never ran.

Classify local and CI paths separately when they differ. If the existing path
already enforces the rule, report that evidence without adding another guardrail.
A missing hook alone does not justify a new hook.

## Validate within current authority

Include a validation plan with each proposal. Use the recorded mistake and its
corrected case through the existing real check boundary. For a wiring repair,
check that the revised entry command selects the affected workspace, rejects the
bad case, accepts the corrected case, and propagates a failure. Retain unrun CI
coverage as a limit. Keep planned commands and proposed locations distinct from
observed runs and inspected files. Use exact commands and locations only when
the inspected sources support them.

Report proposals without persistent edits when no specific modification was
requested. If the active request already authorizes the specific edit, apply and
verify it within that scope. Separate applied changes from remaining proposals.
Archived approvals supply evidence, not current modification authority.
