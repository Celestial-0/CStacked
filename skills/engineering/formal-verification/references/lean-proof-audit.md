# Lean 4 proof audit

Use this guide to identify the assumptions of a Lean 4 theorem.
[lean-audit.ts](scripts/lean-audit.ts) checks the evidence and writes the report.
For a source audit, [Extract.lean](scripts/Extract.lean) collects the evidence from Lean.

**Caution.** Use only trusted inputs. Lean code, Lake scripts, plugins, and a
`--view` module can access files and the network with your permissions.
A temporary copy protects the checkout from normal build operations. It is not a sandbox.

Do not install Lean, Lake, Elan, `mise`, or a renderer automatically.

## Local terminology

- The **target theorem** is the local theorem that you select for the audit.
- The **dependency closure** includes the target and each declaration that the
  audit can reach from it. The audit follows constants in types and values.
  A `proof` edge follows a theorem body. A `via def` edge follows a type,
  constructor, or definition.
- A **doubt node** represents a declaration in the closure with a trust finding.
- A **doubt ancestor** depends directly or indirectly on a doubt node.
  The audit protects the target, each doubt node, and all doubt ancestors.
- The **trusted computing base (TCB)** consists of the components that you must
  trust for the result to hold. The outside-the-TCB checklist gives the
  assumptions and limits of the kernel check.
- A **view overlay** is an optional TypeScript file. It can change chart labels
  and groups or hide clean lemmas.
- The **evidence kind** (`evidenceKind`) identifies the original source of the
  evidence (`live-lean`, `offline-fixture`, or `offline-stub`). The input mode
  (`inputMode`) identifies the input for this run (`file` or `facts`).

## Required inputs

Use Node `>=24.24.0` or Bun. Select one input mode.

- For a source audit, use `--file <target.lean>` with `--theorem <name>`.
- For a new assessment of saved evidence, use `--facts <facts.json>` with a `format: 2` JSON file.
  Do not use `--theorem`. To select a different theorem, run a new source audit.

`--facts` checks the saved evidence for consistency and calculates the verdict again.
It skips toolchain discovery, Lean, and kernel replay. The toolchain, commands,
hashes, and replay status come from the original run. A saved `live-lean` result
cannot show that the current source passes. The audit runs only the `--view`
module that you supply for this run.

### Options

- For the contract, use `--promise <text>`, `--harm <text>`,
  `--assumption <text>`, and `--contract-notes <text>` as applicable.
  For each additional assumption, use `--assumption <text>` again.
- Never write output in the directory that contains the target `.lean` file.
  For `--out <dir>`, select an empty directory or a path that does not exist.
  Without `--out`, the script makes a temporary directory.
- By default, the script produces charts. To change the charts, use `--view <file.ts>`.
  To skip both charts, use `--no-charts`. Do not use `--view` and `--no-charts` together.

### Examples

From the skill directory, run the command for your input mode.

```sh
node scripts/lean-audit.ts --file path/to/Target.lean --theorem My.theorem --out /path/to/empty-dir
bun scripts/lean-audit.ts --facts path/to/facts.json --no-charts --out /path/to/empty-dir
```

## Toolchain preflight and allowlist policy

These checks apply only to `--file`. A failed check gives `BLOCKED` (exit `2`).

Do not invoke `mise`, `lake update`, `lake build --update` or a network URL.
Do not run `leanchecker --help`. In Lean 4.37.1, `leanchecker` has no `--help`
flag. If you supply no arguments, it starts a replay.

1. If the project has a `lean-toolchain` file, read the version pin.
   The file must contain one nonblank line. Reject blank files, extra lines, and URLs.
2. If you set `LEAN_SYSROOT`, use an absolute path.
   On Windows, find `bin\lean.exe` and `bin\lake.exe` under that path.
   On POSIX, find `bin/lean` and `bin/lake` there.
   If `LEAN_SYSROOT` is unset, search `PATH` for both tools.
3. If either tool is missing, stop. If the allowlist excludes the project pin,
   stop before either version check.
4. Run `lean --version` and `lake --version` with explicit executable paths and argument arrays.
   Do not use shell interpolation.
5. Compare the Lean versions that the two tools report. Both must match each
   other and the project pin, if present. The allowlist must include that release.

The allowlist applies to release versions. For evidence about a specific host,
examine the results of the live tests on that host.

## Disposable-copy isolation

For a source audit, the script works in a temporary copy.

1. Copy the files into a new workspace. Do not include `.git`, `.lake`, or `node_modules`
   in the source snapshot. If an input is a symlink, a Windows junction, or
   another special file, return `BLOCKED`.
2. Record the SHA-256 hash of each audited `.lean` file and configuration file.
   The configuration files are `lean-toolchain`, `lakefile.lean`, `lakefile.toml`,
   and `lake-manifest.json`. Use paths relative to the copy root for locations
   and hashes. Include the requested source path in the report.
   If available, record the Git revision.
3. Start child processes with only the permitted environment variables.
   These include `LEAN_SYSROOT`, `PATH`, home and temporary directories, locale,
   and Windows system variables. Do not include proxy variables, `ELAN_HOME`, or unrelated secrets.
4. After execution, compare the copy with the snapshot.
   If an audited source or configuration file changed, appeared, or disappeared, return `BLOCKED`.
5. On timeout or cancellation, stop the child processes and their descendants.
   On Windows, use `taskkill /t /f`. On POSIX, stop the detached process group.
6. After each run, remove the temporary workspace. This includes failures,
   timeouts, and cancellations. Record the result of the cleanup.

## Target rules and `module` headers

- If the target file uses a Lean `module` header, return `BLOCKED` (exit `2`).
- Search only local declarations. If a name matches exactly, select that declaration.
  If there is no exact match, the dotted suffix must match exactly one local declaration.
  For example, `addZero` can select `Demo.addZero` even if an import defines `addZero`.
- If the selector has no match or several matches, return `BLOCKED`.
  If the match is not a theorem or the theorem is `unsafe`, return `BLOCKED`.
- Make sure that the extractor recorded exactly one candidate.
  Each reachable name must have exactly one declaration.
  The selector, candidate, target, and each proof root must identify the same local theorem.
- If both values are available, compare the expected type of the checked term with the recorded statement.
  If the evidence conflicts, return `BLOCKED`. Keep the original target in the saved facts.

## Trust classification

The standard axioms are `propext`, `Classical.choice`, and `Quot.sound`.
Examine the target and its direct and indirect dependencies. Ignore unused
`partial` or `unsafe` declarations outside the closure.

If no condition blocks the audit, any of these findings gives `ISSUES` (exit `1`).

- An explicit `sorry` or `sorryAx` leaves a gap in the proof.
- A synthetic `sorryAx` or a failed tactic indicates an elaboration error.
  Even without declaration diagnostics, count `sorry` and `error` markers on steps or goals.
- A goal remains open at the end of the proof. Examine the final open metavariables
  for each root and the declaration diagnostics. A later step can close an
  intermediate goal. If the final list conflicts with the observed states, return `BLOCKED`.
- The proof uses a native or compiler axiom. Examples include `Lean.ofReduceBool`,
  `Lean.ofReduceNat`, `Lean.trustCompiler`, and names that match `_native...ax_`.
- The proof uses a custom axiom or another nonstandard axiom.
- A declaration has a trust escape (`unsafe`, `partial`, `implemented_by`, `extern`, or `csimp`).
  The extractor checks `isPartial`. For `opaqueInfo`, it also checks whether
  the `_unsafe_rec` companion is `partial`.

### Compiler attributes in `Init`

Some imported `def` declarations in `Init` use `extern`, `implemented_by`, or
`csimp` only at runtime. The kernel still checks the Lean definition.
For example, `Nat.add` in `Init.Prelude` can use a runtime attribute without
a finding for `2 + 2 = 4`.

Record these attributes in the outside-the-TCB checklist. Do not count them as
findings for imported `Init` definitions. This exception does not cover local
declarations, other modules, `unsafe`, `partial`, `opaque`, or `axiom` escapes.

### Paths and generated names

For each distinct declaration finding, calculate a shortest path from the target to that declaration.
Keep `proof` and `via def` edges distinct.

With `Elab.async = false`, Lean 4.37.1 can name a generated `native_decide` axiom
`...ax_1`. With the default settings, Lean can use `...ax_1_1`.
Classify both forms as `native-axiom`.

## Self-consistency checks

Run `axiom-closure` and `proof-tree` for each audit. If either check fails,
return `BLOCKED` (exit `2`).

### Check the proof tree

1. Make sure that each proof root has a root node, complete coverage, and the correct evidence for its kind.
   For a term proof, make sure that the record includes a checked term. A checked term cannot be open.
2. Reject unknown goals, missing nodes, duplicate nodes, cycles, and nodes with more than one parent.
3. Examine the transitions for each tactic. A closed leaf must have a transition that closes its goals.
   Reject a closed step with unresolved children or an open final goal.
   Each proved goal must have an observed assignment and a matching final state.
4. Compare `parentRelation` with the Lean `InfoTree`.
   A root node has no parent relation. Each child must have one.

For `nested`, the parent node in the `InfoTree` contains the child.
For each goal that the child closes, examine the parent's metavariable context after the parent step.
The context must show an assignment for that goal.

For `successor`, the parent step ends before the child starts.
Each initial goal of the child must appear in the parent's list of open goals after the step.

### Interpret dependency coverage

For `axiom-closure`, compare the axioms from dependency paths with Lean's `collectedAxioms`.
The extractor follows `proof` and `via def` edges through local and imported declarations.
Each declaration's `axioms` list includes transitive dependencies. The list alone cannot show a path.
The `coverage` field of a proof root applies only to the proof steps.

- For `dependencyCoverage.status: complete`, examine each reachable declaration's axiom claims.
  Each claim must have a path to the axiom declaration or to an import in `summarizedImports`.
  For a path to an import, make sure that the import summary includes the axiom.
  Only a reachable import other than the target can supply this summary.
  Identify the import. Give the reason that the audit cannot check paths inside it.
- If the graph lacks a required path, use `BLOCKED` (exit `2`).
  A second path from the target cannot support a missing path from a helper.
- For `dependencyCoverage.status: partial`, use `BLOCKED` (exit `2`) for incomplete evidence.
- Older `format: 2` facts do not always include `dependencyCoverage`.
  When an axiom declaration exists, the audit checks the path to it.
  When the declaration is absent, the audit can compare only the summaries with `collectedAxioms` for that axiom.
  Include this limit even for `PASS`.

The check establishes reachability within the supplied graph. It cannot detect every missing edge if another path supports the same claim.
Keep trust findings and kernel replay results separate from this check.

## Optional kernel replay (`leanchecker --fresh`)

Use only the `leanchecker` beside the selected Lean executable.
The checker replays the module and its imports in a new environment with the same Lean kernel.
It skips `unsafe` and `partial` declarations. The default timeout is 180 seconds.
A simulated replay does not run the kernel check.

### Prepare a Lake package

1. Make sure that `lake-manifest.json` and the dependencies are available locally.
   If a package is missing or outside the workspace, return `BLOCKED`.
2. Copy the listed packages into the temporary workspace.
3. Compare each Git dependency with its locked revision.
4. Give Lake local paths for the dependencies.
5. To find source and library paths, run `lake env` with `--no-build`, `--no-cache`, and `--keep-toolchain`.
6. Use prebuilt imports from the copied libraries.
   The audit assumes that these imports match the current dependency sources.
   In the audit limits, make clear that the audit did not check this assumption.

### Replay the target module

Never build in the caller's checkout. Never use a stale target.
If the checker is absent, record the replay status as `unavailable`.
If the checker is available, examine these two conditions before you compile the module for replay.

- Lean reports an error.
- The audit finds `open-goal` or `synthetic-sorry-error` in the dependency closure.

If both conditions apply, do not compile the module for replay.
Keep the finding. Record the replay status as `unavailable`.

In other cases, if the checker is available, compile the copied target to a new `.olean`.
For replay, use the full module name relative to the source root.
For example, with `srcDir = "sources"`, replay `sources/Pkg/Main.lean` as `Pkg.Main`.

### Interpret the replay status

- `passed` means that the separate kernel replay succeeded.
- For `unavailable`, give the reason that replay did not run. If the checker is absent,
  a clean elaboration can pass when all other checks pass.
- For `rejected`, return `ISSUES` (exit `1`) unless another condition blocks the audit. Give the relevant checker output.
  The rejected declaration can be outside the theorem's dependencies.
  The rejection alone cannot show a dependency path or identify the target as the cause.
- For `failed`, return `BLOCKED` (exit `2`). Compilation can fail.
  The checker can crash, exceed the time limit, reject flags, or fail to find the module.

## Contract-first `report.md` and outputs

Read the promise, verdict, and replay status together. A closed goal can still
depend on an unproved axiom. Compare the formal statement with the promise.
For example, if the conclusion is the same as a premise, the proof gives no new guarantee.

For the first finding, the summary gives a shortest dependency path or the scope of the replay rejection.
Use the trust ledger to examine all findings and their paths.

### Output files

- `report.md` starts with the verdict, contract, and potential harm.
  It gives the printed and raw statements, a fidelity note, and a proof outline.
  The checklist and trust ledger precede the replay result.
  The report then gives the sources, digests, commands, chart budgets, diagnostics, and limits.
  The charts appear last.
- `facts.json` contains the `format: 2` audit record. It gives the coverage for
  each proof root, the Lean metavariable transitions, and the final state.
- `lemmas.mmd` shows the dependencies in a Mermaid chart. The audit determines
  the trust class of each node.
- `proof.mmd` shows the proof steps in a Mermaid `flowchart TD`.
  A proof that uses only terms has no proof chart. Coverage notes identify
  the term details that do not appear in the tactic steps.

If the renderer fails, keep the verdict, `facts.json`, and `report.md`.
Identify the chart failure. Do not include the charts or their counts.
The plain report retains both consistency checks and the coverage notes.
An invalid or unsafe overlay blocks output.

The audit rejects format 1 facts because their proof transitions can be synthetic.
For these facts, run the source audit again with the format 2 extractor.

## Outside-the-TCB checklist

The kernel is part of the trusted computing base. The checklist also covers code that runs outside the kernel proof check.
Include all seven items in each report.

1. `meta` declarations and initializers.
2. Lean plugins and native shared libraries.
3. Lake configuration and build scripts.
4. Trust assumptions about the Lean kernel, elaborator, compiler, host operating system, and hardware.
5. Differences between the formal statement and the intended result.
   Examine implicit arguments, coercions, notation, and alpha-equivalence.
6. The `--view` TypeScript overlay and its SHA-256 digest, if the overlay ran.
7. Availability of separate kernel replay (`leanchecker --fresh`).

## Erasable TypeScript `--view <file.ts>` contract

Use one `.ts` file with erasable TypeScript syntax. Export a plain object as the default export.
Use only the fields and methods in [view-types.d.ts](scripts/view-types.d.ts).
Do not use getters, setters, class instances, or symbol keys.
For Bun, use a path without a literal `?`.

The digest covers only the overlay file. If you change an imported helper,
start a new process to load the updated helper.

1. At runtime, validate the export keys, hook types, and return values.
   For unknown keys or attempts to override trust classes or styles, return `BLOCKED`.
2. If the overlay hides the target, a doubt node, or a doubt ancestor, return `BLOCKED`.
   Do not write a partial report that indicates `PASS`.
3. If the overlay hides a clean dependency, connect its visible parents to its next visible dependencies.
   Keep the hidden axioms in the audit. Run `axiom-closure` again.
4. Keep the audit warning after any custom label or proof detail.
   Lemma nodes show the finding categories or a dependency warning.
   Proof nodes show `sorry`, `error`, or `open` when applicable.
   A later step can close an `open` goal.
5. Record the SHA-256 digest in `facts.json` and `report.md`.
   Include the execution of `--view` in the outside-the-TCB checklist.

If the chart hides dependencies, read the legend in `lemmas.mmd`.
It gives separate counts for the overlay and the chart limit.
An arrow with the label `indirect` skips one or more hidden steps.
The label `via def (indirect)` indicates a path through a type, constructor, or definition.

## Chart budgets, folding, and inlining

The usual limits are `60` lemma nodes and `40` proof blocks.
Keep the target, all doubt nodes, all shortest doubt paths, and all doubt ancestors.
If necessary, use more nodes or blocks to keep this evidence.

Give the exact `drawn / hidden / total` counts in the Mermaid comments and `report.md`.
An omitted node supplies no evidence of verification.

- Inline a closed leaf only if the enclosing step is closed and the goals are distinct.
  The leaf must have an observed `nested` relation.
  Its source range must lie strictly inside the range of the enclosing step.
- Fold distinct sibling goals only if their statements, hypotheses, and closed subtrees match.
  Keep marked, partial, and customized steps.

## Exit codes

| Code | Verdict / state | Meaning |
| --- | --- | --- |
| `0` | `PASS` | The evidence shows clean elaboration, only standard axioms, and no findings. Both checks pass. Replay is `passed` or `unavailable`. |
| `1` | `ISSUES` | The closure contains a trust finding or the kernel rejects a declaration during replay. |
| `2` | `BLOCKED` | The audit cannot give a reliable result. Read the reasons in the report or error output. |
| `130` | Interrupted | The script received `SIGINT`. |
| `143` | Interrupted | The script received `SIGTERM`. |

`BLOCKED` takes precedence over `ISSUES`. Examine the arguments, output directory,
toolchain, target, and overlay. A `module` header, a change to audited files,
a consistency error, or a failed replay also blocks the audit.

On either interrupt, the script attempts to stop the process tree and remove the temporary workspace.
Do not give a partial verdict.

## Current live-verification status

The Lean `v4.37.1` tests cover proof states, agreement with `#print axioms`,
trust findings, Lake isolation, nested paths, and cancellation.
`EquationArms` and `Mutual` return `BLOCKED` because the proof coverage is partial.

The `leanchecker --fresh` tests cover a clean term and an unbuilt Lake target.
They also cover a nested module with prebuilt imports and a kernel rejection.
A direct check of a missing module tests the `failed` result.
Other tests can simulate replay to check extraction separately.

Earlier runs covered Windows x64 and Linux x64 under WSL2.
For a new result, give the revision and platform of the actual run.
The configuration of a CI job alone cannot show that the tests ran.

Give a reader only the report and charts.
Find out if the reader can identify the contract, findings, replay limits, and omissions.
Record this assessment separately from the live Lean results.
