+++
title = "Audit a Lean 4 theorem."
description = "Find the assumptions behind a proof. Check the theorem against your promise and decide what the evidence supports."
weight = 4

[extra]
slug = "lean-audit"
palette_title = "Lean 4 proof audit"
palette_sub = "Check a theorem, reassess saved facts, or trace a trust finding"
palette_search = "lean audit formal-verification theorem source saved facts.json report kernel replay leanchecker lake axioms mermaid charts"
source = "skills/engineering/formal-verification/references/lean-proof-audit.md"
footer_label = "Next guide"
footer_link_label = "Principles & boundaries"
footer_link_path = "/docs/principles/"
footer_link_icon = "arrow-12"
+++

## Choose the evidence {#choose}

Start with the property you need to check. Tell [`formal-verification`](@/skills/formal-verification.md) what can go wrong if the property fails.

- To check a theorem at the current revision, [audit the source](#source).
- To review an earlier result without Lean, [reassess the saved facts](#saved).
- To check if two workers can claim the same job, ask for a [bounded model](@/docs/verification.md#trigger). Specify the initial state, transitions, assumptions and bounds. Ask for a trace in which both workers attempt to claim the job.

For a model, check how each transition maps to the code. Check the reverse direction for missing paths, including recovery and retries. A model trace alone cannot establish a defect. [Replay the sequence](@/docs/verification.md#trace) only with permission, through an existing operation and with read-only or disposable data.

## Prepare the audit {#prepare}

Use Node.js 24.24.0 or later, or Bun. Install `formal-verification` from your project root. If the pinned version is unavailable on npm, [build the CLI from source](@/docs/installation.md#source).

{{ <docs.terminal label="Install formal-verification in the current project" cmd="bunx {pkg_spec} install --skill formal-verification --agent universal" copy="Copy" /> }}

The examples use the [universal project installation](@/docs/installation.md#native). For another installation, change the path to the script. You can use `node` or `bun` for both audit modes.

Check that your copy includes `scripts/lean-audit.ts`. The source tree for CStacked {{ <docs.version /> }} includes the audit scripts. CStacked v0.0.3 does not include them.

{{ <docs.terminal label="Check the installed script" cmd="node .agents/skills/formal-verification/scripts/lean-audit.ts --help" copy="Copy" /> }}

{% <docs.callout> %}
**Use only trusted inputs.** Lean code, Lake scripts, plugins and a `--view` module can access files and the network with your permissions. The temporary source copy provides no sandbox. Confirm which code the agent can run and where it can write. The agent does not install tools or a renderer automatically.
{% </docs.callout> %}

For each run, set `--out` to a new or empty directory. Never write the results beside the target `.lean` file. If you omit `--out`, the script prints the path to a temporary output directory.

## Audit current source {#source}

1. Use local Lean **v4.37.1** and Lake. Both must report this Lean version. If `lean-toolchain` exists, its single version pin must match. Set `LEAN_SYSROOT` to an absolute toolchain path or leave it unset to search `PATH`.
2. For a Lake project, make `lake-manifest.json`, locked dependencies and prebuilt imports available locally. The audit assumes that the imports match their sources.
3. Select a safe theorem in the target file. The script looks for an exact local name first. Otherwise, the suffix must match exactly one local declaration. A missing or ambiguous target, an imported theorem, an `unsafe` target or a `module` header blocks the audit.

For a small example, save this line in a new `Demo.lean` file at the root of a [prepared test project](#prepare).

{{ <docs.terminal label="Demo.lean" cmd="theorem Demo.addZero (n : Nat) : n + 0 = n := rfl" sigil="" copy="Copy" /> }}

{% <docs.terminal label="Audit Demo.addZero" copy="Copy"> %}
node .agents/skills/formal-verification/scripts/lean-audit.ts --file Demo.lean --theorem Demo.addZero --promise "Adding zero on the right preserves each natural number." --out audit-source
{% </docs.terminal> %}

Open `audit-source/report.md` and keep `audit-source/facts.json` for a later assessment. For your own theorem, give the expected result with `--promise`. Add `--harm` and `--contract-notes` as needed. Repeat `--assumption` for each assumption.

The script runs `Extract.lean` in a temporary copy. It checks the source and configuration hashes for changes and removes the copy. The audit returns `BLOCKED` if Lean or Lake is missing or the version is unsupported. Symbolic links, junctions and changes to audited files in the copy also block the audit.

## Reassess saved facts {#saved}

Give the [installed script](#prepare) a trusted `facts.json` file with `format: 2`. Use `--facts` and omit `--file` and `--theorem`. The file identifies the theorem. For format 1 or a different theorem, run a new [source audit](#source).

{{ <docs.terminal label="Reassess the saved evidence without charts" cmd="bun .agents/skills/formal-verification/scripts/lean-audit.ts --facts audit-source/facts.json --no-charts --out audit-saved" copy="Copy" /> }}

Open `audit-saved/report.md`. The script checks consistency and calculates the verdict again. It skips toolchain discovery, Lean and kernel replay. The tool versions, commands, source hashes and replay status belong to the original run. Even a `PASS` gives no new evidence about the current source.

## Read the report {#report}

1. Open `report.md`. Read the promise, verdict and replay status together. Compare the raw and printed statements with the promise. For example, `n + 0 = n` covers addition on the right. A promise about `0 + n` needs a different statement.
2. Check `inputMode` in `facts.json` for this run (`file` or `facts`). Check `evidenceKind` for the origin. `live-lean` records Lean evidence. `offline-fixture` and `offline-stub` identify test data. A simulated replay gives no kernel evidence.
3. Read the trust checklist. The Lean kernel is part of the trusted computing base (TCB). The result also depends on the elaborator, compiler, operating system and hardware. Meta code, initializers, plugins, Lake scripts and chart code can run outside the kernel check.
4. Check the revision when available, tool versions, commands, SHA-256 digests, cleanup status and limits. Keep both files with the [workflow handoff](@/docs/workflows.md#handoff-format).

## Trace a finding {#findings}

In the trust ledger, follow the shortest path from the theorem to each flagged declaration. A `proof` link follows a theorem body. A `via def` link follows a type, constructor or definition. For example, a helper that uses `sorry` leaves a gap in each proof that depends on it. An unused helper outside the dependency graph adds no such finding.

- Check for `sorry`, `sorryAx`, failed tactics and goals still open at the end of the proof.
- Check for native, compiler or custom axioms. The standard axioms are `propext`, `Classical.choice` and `Quot.sound`.
- Check dependencies for `unsafe`, `partial`, `extern`, `implemented_by` and `csimp`. For imported `Init` definitions, the checklist records the last three runtime attributes without a finding.

`axiom-closure` checks dependency paths against the axioms Lean collected. `proof-tree` checks proof steps, terms and final goal states. A failed check or partial coverage blocks the audit. Read the limits for summarized imports and older records with unspecified dependency coverage. The audit cannot check paths inside an import summary.

## Check kernel replay {#replay}

During elaboration, Lean translates the source into terms for the kernel. If `leanchecker` is available beside Lean, the script normally compiles a fresh `.olean` file in the copy. Then `leanchecker --fresh` checks the module and its imports in a new environment with the same kernel. It skips `unsafe` and `partial` declarations. Read the replay status separately from elaboration.

- `passed` means the separate check succeeded. Review the trust findings even if replay passed.
- `unavailable` means replay did not run. A missing checker still permits `PASS` if all other checks pass. If a proof error prevented compilation, the finding still applies.
- `rejected` means the kernel rejected a declaration. Inspect the checker output. The declaration can be outside the theorem's dependencies. A rejection alone cannot identify the theorem as the cause.
- `failed` means compilation or the checker failed. Check for a missing module, a crash or a timeout. The checker has a 180-second time limit.

## Act on the verdict {#verdict}

| Result | Next action |
| --- | --- |
| `PASS` (0) | Both consistency checks passed with no findings. Report the assumptions, scope and any missing replay. Check that the formal statement covers the promise. |
| `ISSUES` (1) | Investigate each trust finding or replay rejection. After a correction, audit the source again. |
| `BLOCKED` (2) | Read the blocked reasons or terminal error if there is no report. Correct the input, toolchain or replay failure before you retry. |

`BLOCKED` takes precedence over `ISSUES`. Exit codes `130` and `143` indicate an interruption. Record the code and give no partial verdict.

## Read the charts {#charts}

Open `report.md` in a local Markdown viewer with Mermaid support, or open the `.mmd` files in a local Mermaid viewer. `lemmas.mmd` shows dependencies. `proof.mmd` shows proof steps. The `rfl` example uses only a term, so it has no proof chart. To see the steps, change `rfl` to `by rfl` in the example and repeat the source audit with a new output directory.

Check the `drawn / hidden / total` counts. The usual limits are 60 lemma nodes and 40 proof blocks. The charts can exceed these limits to keep findings visible. An `indirect` arrow skips hidden steps. Use `facts.json` to inspect omitted details.

Use `--no-charts` for the report and facts alone. If rendering fails, keep the verdict and both files. Record the chart failure and omit the counts.

To change labels or groups, or to hide clean lemmas, supply `--view file.ts` with charts enabled. Use erasable TypeScript and export a plain object as the default export. See `scripts/view-types.d.ts` in the skill. Review the module and its imports before you run it. The digest covers only the file you supply. With `--facts`, the script ignores any previous view unless you supply it again.

The script blocks the audit if the view tries to change trust classes or hide a protected declaration. It protects the target, each declaration with a finding and every declaration that depends on one.
