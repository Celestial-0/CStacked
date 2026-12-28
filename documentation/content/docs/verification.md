+++
title = "Checks and evidence."
description = "Select a check for the claim you need to make. Record what the check covered and what remains unknown."
weight = 8

[extra]
slug = "verification"
palette_title = "Checks and evidence"
palette_sub = "Bounded models, counterexamples, evaluation cases, and repository checks"
palette_search = "formal verification models model checking TLA+ TLC Mermaid bounds trigger reachability counterexample replay retirement drift evaluation cases grading fixtures tests Zola CI"
source = "skills/engineering/formal-verification/references/checking.md"
footer_link_label = "Lean 4 proof audits"
footer_link_path = "/docs/lean-audit/"
footer_link_icon = "arrow-12"
+++

## Select a method {#method}

For a single check, run the existing command if you have permission. Record the expected result, the observation, and the revision. Use [`verification-skill`](@/skills/verification-skill.md) to create or maintain a procedure that you can run again.

If ordinary tests leave a consequential question open, use [`formal-verification`](@/skills/formal-verification.md). Select the simplest available method that can answer the question.

- **Can two retries cause a duplicate charge?** Use a bounded transition model, such as TLA+, if a local checker is available. State the number of workers, retry limit, and assumptions about scheduling.
- **Can this operation overflow for any input?** Use a local verifier that can check the code for all allowed inputs.
- **What does a Lean theorem assume?** [Audit the source](@/docs/lean-audit.md#source) or [reassess a saved run](@/docs/lean-audit.md#saved).

If a required tool is missing, report the check as `BLOCKED`. Do not install the tool without permission. Bounded tests of real code or tests with generated inputs can give weaker evidence. They cannot establish a proof.

{{ <docs.terminal label="Check a retry rule" cmd="Use formal-verification to check whether two workers can charge one order twice after a timeout. Map each retry and recovery path to the code. Give the bounds and a trace that reaches the retry." sigil="> " copy="Copy" /> }}

## Check the trigger {#trigger}

Map each model step to the code. Then start from the code and check that the model covers initialization, failure, and recovery. List any paths that have no matching step.

For the retry example, a timeout alone does not show that a worker tried again. Use the original assumptions and bounds to classify the retry.

- **Reachable.** Give a trace that shows the retry.
- **Unreachable within the bounds.** Give the evidence and the bounds that exclude the retry.
- **Unverified.** State what prevented a conclusion. A timeout during exploration can leave this question open.

Keep a test of a modified model separate. If the modified model fails, rerun the original check. Only the original configuration can establish reachability for the original claim.

## Investigate a counterexample {#trace}

Keep the complete raw trace. For a complex TLA+ violation, you can add a plain-text Mermaid chart. Show each violating state and a shortest path to it. Label a group `breaks` if all its states violate the rule. Use `mayBreak` if only some do. Mark loops and steps with no state change. List hidden or merged steps and any restrictions on the run.

Map the sequence to an existing test, command, or API. Replay it only with permission and read-only or disposable data. Never use production data for this replay. Compare each expected state with the actual state.

If a complete replay reproduces the violation, give [`diagnose`](@/skills/diagnose.md) the trace and the expected rule. If the code makes a step impossible, correct the model within scope. If you cannot replay the sequence or explain a difference, record the gap. The model trace alone cannot establish a defect in the product.

## Update or retire a check {#drift}

If a refactor moves retries and the contract still forbids duplicate charges, update the mapping. Run the affected checks again before you record the new verified revision.

Retire a check only when the contract and change record show that both the requirement and the behavior no longer apply. Record the original rule, evidence, revision, and gate location. Get permission before you remove the gate. A clean run with a depth limit cannot justify removal.

## Read an evaluation case {#evaluations}

The [evaluation catalog](https://github.com/Celestial-0/CStacked/blob/main/evaluations/catalog.json) gives prompts and expected decisions. Each turn can change the correct next action. For example, a checkpoint can identify an open PR. If a later check shows that the PR closed, the agent must skip the proposed push.

Other cases separate a documented API limit from a product decision, a complete plan from permission to start work, and a link to an issue from a request to close it. See the [workflow examples](@/docs/workflows.md).

For a blind comparison, check the result in both presentation orders. If the winner changes, record a tie. For length analysis, count only decisive subjective pairs of unequal length. If the longer answer wins, check which criteria the extra text satisfies. Keep required check failures as blockers.

## Check the repository {#checks}

Run these commands from a CStacked source checkout with the development tools installed. The npm archive excludes the evaluation catalog and test suite.

{{ <docs.terminal label="Validate the evaluation catalog" cmd="bun run evaluate validate" copy="Copy" /> }}

Validation checks the case definitions. A fixture can test the audit logic or the grading procedure. Neither supplies evidence of a live agent trial. The separate [live Lean tests](https://github.com/Celestial-0/CStacked/blob/main/.github/workflows/validate.yml) use Lean 4.37.1 on Linux, macOS, and Windows.

{% <docs.terminal label="Check the manual with Bun and Zola" copy="Copy"> %}
bun run docs:check
bun run docs:examples
zola --root documentation check
zola --root documentation build --output-dir public-check
bun run docs:links documentation/public-check
{% </docs.terminal> %}

Use a new output directory for each build. The checks compare the skill inventory, type-check marked TypeScript examples, and check local links in the built pages. The link check includes published paths and heading IDs.
