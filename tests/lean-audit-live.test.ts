import { afterEach, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, watch, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAuditRunRuntime } from "../skills/engineering/formal-verification/scripts/audit-runtime.ts";
import { runLeanAudit } from "../skills/engineering/formal-verification/scripts/lean-audit.ts";
import { buildCleanEnv, runSupervisedProcess } from "../skills/engineering/formal-verification/scripts/isolate.ts";
import { resolveLocalToolchain } from "../skills/engineering/formal-verification/scripts/preflight.ts";
import { runLeanCheckerReplay } from "../skills/engineering/formal-verification/scripts/replay.ts";
import type { FactsDocument, ProofNode } from "../skills/engineering/formal-verification/scripts/schema.ts";

function findLiveLeanSysroot(): string | undefined {
  const candidates = [
    process.env.LEAN_SYSROOT,
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Programs", "lean", "lean-4.37.1-windows") : undefined,
  ].filter((p): p is string => Boolean(p));
  const ext = process.platform === "win32" ? ".exe" : "";
  for (const root of candidates) {
    if (existsSync(join(root, "bin", `lean${ext}`)) && existsSync(join(root, "bin", `lake${ext}`))) {
      return root;
    }
  }
  return undefined;
}

const requireLive = process.env.CSTACKED_REQUIRE_LIVE_LEAN === "1";
const LIVE_SYSROOT = requireLive ? process.env.LEAN_SYSROOT?.trim() : findLiveLeanSysroot();

function preflightLiveLean() {
  if (!LIVE_SYSROOT) throw new Error("CSTACKED_REQUIRE_LIVE_LEAN=1 requires an explicit LEAN_SYSROOT.");
  const pf = resolveLocalToolchain({
    toolchainContent: "leanprover/lean4:v4.37.1\n",
    env: { LEAN_SYSROOT: LIVE_SYSROOT },
  });
  if (!pf.ok) throw new Error(pf.reasons.join("\n"));
  if (!pf.evidence.leancheckerPath) throw new Error(`Missing leanchecker under LEAN_SYSROOT (${LIVE_SYSROOT}).`);
  return pf;
}

// Fail before test registration can turn a missing CI toolchain into a skipped suite.
const requiredPreflight = requireLive ? preflightLiveLean() : undefined;
const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function makeTemp(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function printAxioms(leanFile: string, theoremName: string): string[] {
  const ext = process.platform === "win32" ? ".exe" : "";
  const leanBin = join(LIVE_SYSROOT!, "bin", `lean${ext}`);
  const src = `${readFileSync(leanFile, "utf8")}\n#print axioms ${theoremName}\n`;
  const checkDir = makeTemp("lean-print-axioms-");
  const checkFile = join(checkDir, "CheckAxioms.lean");
  writeFileSync(checkFile, src, "utf8");
  const res = spawnSync(leanBin, [checkFile], {
    encoding: "utf8",
    timeout: 60000,
    env: buildCleanEnv(process.env, { sysroot: LIVE_SYSROOT!, tempDir: checkDir }),
  });
  if (res.error) throw res.error;
  const output = `${res.stdout}\n${res.stderr}`;
  if (res.status !== 0) {
    throw new Error(`Cannot print axioms for ${theoremName} (exit ${res.status ?? "null"}):\n${output}`);
  }
  const m = output.match(/depends on axioms:\s*\[([^\]]*)\]/);
  if (!m) {
    if (output.includes("does not depend on any axioms")) return [];
    throw new Error(`Unrecognized #print axioms response for ${theoremName}:\n${output}`);
  }
  return m[1]!
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .toSorted();
}

async function runLiveCase(
  dirName: string,
  fileName: string,
  leanSource: string,
  theorem: string,
  options: { isLake?: boolean; withToolchainFile?: boolean; realReplay?: boolean } = {},
) {
  const pkgDir = makeTemp(dirName);
  const outDir = join(makeTemp("lean-live-out-"), "out");
  if (options.withToolchainFile !== false) {
    writeFileSync(join(pkgDir, "lean-toolchain"), "leanprover/lean4:v4.37.1\n", "utf8");
  }
  if (options.isLake) {
    writeFileSync(
      join(pkgDir, "lakefile.toml"),
      ['name = "livedemo"', 'defaultTargets = ["Demo"]', "", "[[lean_lib]]", 'name = "Demo"', ""].join("\n"),
      "utf8",
    );
    writeFileSync(
      join(pkgDir, "lake-manifest.json"),
      JSON.stringify({ version: "1.1.0", packagesDir: ".lake/packages", packages: [], lakeDir: ".lake" }, null, 2) + "\n",
      "utf8",
    );
  }
  const leanFile = join(pkgDir, fileName);
  writeFileSync(leanFile, leanSource, "utf8");
  const res = await runLeanAudit(["--file", leanFile, "--theorem", theorem, "--out", outDir], {
    runtime: createAuditRunRuntime({
      environment: { env: { ...process.env, LEAN_SYSROOT: LIVE_SYSROOT! } },
      adapters: {
        replay: options.realReplay
          ? undefined
          : async () => ({
              exitCode: 0,
              stdout: "skipped-in-fast-matrix",
              stderr: "",
              timedOut: false,
              cancelled: false,
            }),
      },
    }),
  });
  const factsPath = join(outDir, "facts.json");
  const facts = existsSync(factsPath)
    ? (JSON.parse(readFileSync(factsPath, "utf8")) as FactsDocument)
    : undefined;
  return { res, facts, pkgDir, outDir, leanFile };
}

const liveTest = LIVE_SYSROOT ? test : test.skip;

function normalizeGoal(facts: FactsDocument, id: string) {
  const goal = facts.proofGoals.find((candidate) => candidate.id === id);
  if (!goal) throw new Error(`Missing extracted proof goal ${id}.`);
  return {
    statement: goal.statement,
    hypotheses: [...goal.hypotheses].toSorted(),
    status: goal.status,
  };
}

function normalizeTransition(facts: FactsDocument, label: string) {
  const node = facts.proofNodes.find((candidate) => candidate.label.trim() === label)
    ?? facts.proofNodes.find((candidate) => candidate.label.includes(label));
  if (!node) throw new Error(`Missing extracted proof step containing ${JSON.stringify(label)}.`);
  return normalizeNode(facts, node);
}

function normalizeNode(facts: FactsDocument, node: ProofNode) {
  if (!node.transitionEvidence) throw new Error(`Proof step ${node.id} has no transition evidence.`);
  return {
    rootId: node.rootId,
    parentId: node.parentId,
    parentRelation: node.parentRelation,
    before: node.goalsBefore.map((id) => normalizeGoal(facts, id)),
    after: node.goalsAfter.map((id) => normalizeGoal(facts, id)),
    closed: node.transitionEvidence.closedMVars.map((id) => normalizeGoal(facts, id)),
    status: node.status,
    span: node.span && { line: node.span.line, column: node.span.column },
  };
}

liveTest("live proof facts match independent goal, hypothesis, branch, closure, and term examples", async () => {
  const multi = await runLiveCase(
    "lean-proof-multi-",
    "Proof.lean",
    "theorem multiStep : ∀ (p : Prop), p → p := by\n  intro p hp\n  exact hp\n",
    "multiStep",
  );
  expect(multi.res.exitCode, `${multi.res.stdout}\n${multi.res.stderr}`).toBe(0);
  expect(multi.facts?.format).toBe(2);
  expect(multi.facts?.verdict).toBe("PASS");
  expect(multi.facts?.evidenceKind).toBe("live-lean");
  expect(multi.facts?.inputMode).toBe("file");
  expect(multi.facts?.replay.simulated).toBe(true);
  expect(readFileSync(join(multi.outDir, "report.md"), "utf8")).toContain("simulated, no kernel check");
  expect(multi.facts?.collectedAxioms.toSorted()).toEqual(printAxioms(multi.leanFile, "multiStep"));
  expect(existsSync(join(multi.outDir, "lemmas.mmd"))).toBe(true);
  expect(existsSync(join(multi.outDir, "proof.mmd"))).toBe(true);
  expect(multi.facts?.proofRoots).toHaveLength(1);
  expect(multi.facts?.proofRoots[0]?.coverage).toBe("complete");
  expect(multi.facts?.proofNodes.find((node) => node.label.trim() === "exact hp")?.transitionEvidence?.source).toBe("lean-info-tree");
  expect(multi.facts?.proofEvidence.finalStates[0]?.source).toBe("lean-metavar-context");
  expect(multi.facts?.proofNodes.map((node) => node.label)).toEqual(["intro p hp", "exact hp"]);
  expect(multi.facts?.proofRoots[0]?.rootNodeId).toBe(multi.facts?.proofNodes[0]?.id);
  expect(multi.facts?.proofNodes[0]?.parentRelation).toBeUndefined();
  expect(normalizeTransition(multi.facts!, "intro p hp")).toMatchObject({
    before: [{ statement: "∀ (p : Prop), p → p", hypotheses: ["multiStep : ∀ (p : Prop), p → p"], status: "proof" }],
    after: [{ statement: "p", hypotheses: ["hp : p", "multiStep : ∀ (p : Prop), p → p", "p : Prop"], status: "proof" }],
    closed: [{ statement: "∀ (p : Prop), p → p", hypotheses: ["multiStep : ∀ (p : Prop), p → p"], status: "proof" }],
    status: "open",
    span: { line: 2, column: 3 },
  });
  expect(normalizeTransition(multi.facts!, "exact hp")).toMatchObject({
    parentRelation: "successor",
    before: [{ statement: "p", hypotheses: ["hp : p", "multiStep : ∀ (p : Prop), p → p", "p : Prop"], status: "proof" }],
    after: [],
    closed: [{ statement: "p", hypotheses: ["hp : p", "multiStep : ∀ (p : Prop), p → p", "p : Prop"], status: "proof" }],
    status: "proof",
    span: { line: 3, column: 3 },
  });
  expect(multi.facts?.proofEvidence.finalStates[0]?.mvars.every((mvar) => mvar.state === "assigned" || mvar.state === "delayed-assigned")).toBe(true);

  const branch = await runLiveCase(
    "lean-proof-branch-",
    "Branch.lean",
    "theorem branching : ∀ (p q : Prop), p → q → p ∧ q := by\n  intro p q hp hq\n  constructor\n  · exact hp\n  · exact hq\n",
    "branching",
  );
  expect(branch.res.exitCode, `${branch.res.stdout}\n${branch.res.stderr}`).toBe(0);
  expect(normalizeTransition(branch.facts!, "constructor").after.map((goal) => goal.statement).toSorted()).toEqual(["p", "q"]);
  expect(normalizeTransition(branch.facts!, "exact hp").closed).toHaveLength(1);
  expect(normalizeTransition(branch.facts!, "exact hp").parentRelation).toBe("successor");
  expect(normalizeTransition(branch.facts!, "exact hq").parentRelation).toBe("successor");
  expect(normalizeTransition(branch.facts!, "exact hq").closed).toHaveLength(1);
  expect(branch.facts?.proofNodes.every((node) => node.rootId === branch.facts?.proofRoots[0]?.id)).toBe(true);
  expect(branch.facts?.proofNodes.map((node) => node.label)).toEqual(["intro p q hp hq", "constructor", "exact hp", "exact hq"]);
  expect(branch.facts?.proofNodes.find((node) => node.label === "exact hp")?.parentId).toBe(
    branch.facts?.proofNodes.find((node) => node.label === "constructor")?.id,
  );
  expect(branch.facts?.proofNodes.find((node) => node.label === "exact hq")?.parentId).toBe(
    branch.facts?.proofNodes.find((node) => node.label === "constructor")?.id,
  );
  expect(branch.facts?.proofRoots[0]?.span).toBeDefined();

  const closing = await runLiveCase("lean-proof-close-", "Close.lean", "theorem closes (hp : True) : True := by\n  exact hp\n", "closes");
  expect(closing.res.exitCode, `${closing.res.stdout}\n${closing.res.stderr}`).toBe(0);
  expect(normalizeTransition(closing.facts!, "exact hp")).toMatchObject({
    before: [{ statement: "True", hypotheses: ["closes : True → True", "hp : True"], status: "proof" }],
    after: [],
    closed: [{ statement: "True", hypotheses: ["closes : True → True", "hp : True"], status: "proof" }],
    status: "proof",
    span: { line: 2, column: 3 },
  });

  // `t <;> u` runs `u` inside the combinator on every goal that `t` leaves.
  const combinator = await runLiveCase(
    "lean-proof-combinator-",
    "Combinator.lean",
    [
      "inductive Color | r | g | b",
      "def ok : Color → Bool | .r => true | .g => true | .b => true",
      "theorem combinator (c : Color) : ok c = true := by",
      "  cases c <;> rfl",
    ].join("\n") + "\n",
    "combinator",
  );
  expect(combinator.res.exitCode, `${combinator.res.stdout}\n${combinator.res.stderr}`).toBe(0);
  expect(combinator.facts?.consistency.find((check) => check.name === "proof-tree")?.passed).toBe(true);
  const ownName = "combinator : ∀ (c : Color), ok c = true";
  expect(normalizeTransition(combinator.facts!, "cases c <;> rfl")).toMatchObject({
    parentId: null,
    before: [{ statement: "ok c = true", hypotheses: ["c : Color", ownName], status: "proof" }],
    after: [],
    status: "proof",
  });
  expect(normalizeTransition(combinator.facts!, "cases c")).toMatchObject({
    parentRelation: "nested",
    after: [
      { statement: "ok Color.r = true", hypotheses: [ownName], status: "proof" },
      { statement: "ok Color.g = true", hypotheses: [ownName], status: "proof" },
      { statement: "ok Color.b = true", hypotheses: [ownName], status: "proof" },
    ],
  });
  const rflSteps = combinator.facts!.proofNodes.filter((node) => node.label === "rfl");
  expect(rflSteps.map((node) => normalizeNode(combinator.facts!, node))).toMatchObject(
    ["ok Color.r = true", "ok Color.g = true", "ok Color.b = true"].map((statement) => ({
      parentRelation: "nested",
      before: [{ statement, hypotheses: [ownName], status: "proof" }],
      after: [],
      closed: [{ statement, hypotheses: [ownName], status: "proof" }],
      status: "proof",
    })),
  );

  const term = await runLiveCase("lean-proof-term-", "Term.lean", "theorem termOnly : True := True.intro\n", "termOnly");
  expect(term.res.exitCode, `${term.res.stdout}\n${term.res.stderr}`).toBe(0);
  expect(term.facts?.proofRoots).toMatchObject([{ kind: "term", coverage: "complete" }]);
  const termNode = term.facts?.proofNodes.find((node) => node.kind === "term");
  expect(termNode?.termEvidence).toMatchObject({ source: "lean-checked-declaration", expectedType: "True", checked: true });
  expect(termNode?.termEvidence?.expression).toContain("True.intro");
  expect(termNode?.span).toBeDefined();
}, 300000);

liveTest("charts use live goals and source ranges to fold repeated branches and inline nested leaves", async () => {
  const examples = [
    ["by\n  constructor\n  · trivial\n  · trivial", "True ∧ True", "folded 2 clean branches"],
    ["by\n  exact (by exact True.intro : True)", "True", "inlined: exact True.intro"],
  ] as const;
  for (const [body, type, label] of examples) {
    const result = await runLiveCase("lean-live-chart-", "Show.lean", `theorem showProof : ${type} := ${body}\n`, "showProof");
    expect(result.res.exitCode, result.res.stderr).toBe(0);
    expect(readFileSync(join(result.outDir, "proof.mmd"), "utf8")).toContain(label);
    expect(result.facts?.proofBudget?.total).toBe(result.facts!.proofNodes.length);
    expect(result.facts?.proofEvidence.finalStates[0]?.finalOpenMVars).toEqual([]);
    if (type === "True") {
      const [parent, nested] = result.facts!.proofNodes;
      const goal = parent!.goalsBefore[0];
      expect(nested!.transitionEvidence?.mctxAfter.find((v) => v.id === goal)?.state).toBe("open");
      expect(result.facts?.proofEvidence.finalStates[0]?.mvars.find((v) => v.id === goal)?.state).toBe("assigned");
    }
  }
}, 120000);

liveTest("live Lean v4.37.1 preflight resolves LEAN_SYSROOT cleanly", () => {
  const pf = requiredPreflight ?? preflightLiveLean();
  expect(pf.ok).toBe(true);
  expect(pf.evidence.leanVersion).toBe("v4.37.1");
  expect(pf.evidence.lakeVersion).toBe("v4.37.1");
  expect(pf.evidence.leancheckerPath).toBeDefined();
});

liveTest("live axiom oracle fails closed when Lean cannot print the requested theorem", () => {
  const leanFile = join(makeTemp("lean-axiom-oracle-"), "Oracle.lean");
  writeFileSync(leanFile, "theorem clean : True := trivial\n", "utf8");
  expect(() => printAxioms(leanFile, "missingTheorem")).toThrow("Cannot print axioms for missingTheorem (exit 1)");
}, 120000);

// Elaboration succeeds. The run_cmd adds a declaration to the compiled module without a kernel check.
const UNCHECKED_DECLARATION_SOURCE = [
  "import Lean.Elab.Command",
  "open Lean Elab Command",
  "",
  "run_cmd do",
  "  let decl := Declaration.thmDecl {",
  "    name := `uncheckedProbe",
  "    levelParams := []",
  "    type := .forallE `p (.sort .zero) (.forallE `hp (.bvar 0) (.bvar 1) .default) .default",
  "    value := .sort .zero",
  "  }",
  "  match (← getEnv).addDeclCore 0 0 decl none (doCheck := false) with",
  "  | .ok env => setEnv env",
  '  | .error _ => throwError "could not add the probe declaration"',
  "",
  "theorem target : True := trivial",
  "",
].join("\n");

liveTest("a real kernel rejection elsewhere in the module is an issue without blaming the target", async () => {
  const { res, facts, outDir } = await runLiveCase("lean-replay-public-kernel-", "Unchecked.lean", UNCHECKED_DECLARATION_SOURCE, "target", {
    realReplay: true,
  });
  expect(res.exitCode, `${res.stdout}\n${res.stderr}`).toBe(1);
  expect(facts?.evidenceKind).toBe("live-lean");
  expect(facts?.verdict).toBe("ISSUES");
  expect(facts?.consistency.every((check) => check.passed)).toBe(true);
  expect(facts?.replay).toMatchObject({
    status: "rejected",
    command: `${facts?.toolchain.leancheckerPath} --fresh Unchecked`,
    version: "v4.37.1",
  });
  expect(facts?.replay.output).toContain("(kernel) declaration type mismatch, 'uncheckedProbe' has type");
  expect(facts?.findings.map((finding) => finding.category)).toEqual(["replay-rejection"]);
  const report = readFileSync(join(outDir, "report.md"), "utf8");
  expect(report).toContain("module and its imports");
  expect(report).not.toContain("rejected the elaborated target");
  expect(report).not.toContain("Shortest path: `target`");
}, 420000);

liveTest("real leanchecker --fresh fails for a missing module", async () => {
  const cwd = makeTemp("lean-replay-missing-");
  const replay = await runLeanCheckerReplay({
    toolchain: preflightLiveLean().evidence, cwd, moduleName: "MissingAuditModule",
    env: buildCleanEnv(process.env, { sysroot: LIVE_SYSROOT, tempDir: cwd }),
  });
  expect(replay.status).toBe("failed");
  expect(replay.output).toContain("Could not find any oleans for: MissingAuditModule");
});

liveTest("replay preparation preserves proof errors and blocks unrelated compilation failures", async () => {
  for (const [body, category] of [
    ["True ∧ True := by\n  constructor\n  · trivial", "open-goal"],
    ["1 = 2 := by rfl", "synthetic-sorry-error"],
  ] as const) {
    const { res, facts, outDir, leanFile } = await runLiveCase("lean-broken-proof-", "Bad.lean", `theorem bad : ${body}\n`, "bad", { realReplay: true });
    expect(res.exitCode, res.stderr).toBe(1);
    expect(facts?.findings[0]).toMatchObject({ category, declaration: "bad", span: { file: "Bad.lean" } });
    expect(facts?.diagnostics.find((d) => d.severity === "error")?.span?.file).toBe("Bad.lean");
    const summary = readFileSync(join(outDir, "report.md"), "utf8").split("## 2. Statement")[0]!;
    expect(summary).toContain(leanFile);
    expect(summary).toContain(category);
    expect(summary).not.toContain("lean-audit-ws-");
    expect(facts?.replay.status).toBe("unavailable");
    expect(facts?.replay.detail).toContain("elaboration errors");
    expect(facts?.commands.some((command) => command.includes("--fresh"))).toBe(false);
  }
  const other = await runLiveCase("lean-broken-neighbor-", "Neighbor.lean",
    "theorem target : True := trivial\ntheorem other : 1 = 2 := by rfl\n", "target", { realReplay: true });
  expect(other.res.exitCode).toBe(2);
  expect(other.facts?.replay.status).toBe("failed");
  expect(other.facts?.replay.detail).toContain("compile");
}, 180000);

liveTest("Lake replay compiles a target even when no build outputs exist", async () => {
  const { res, facts, pkgDir } = await runLiveCase("lean-replay-empty-", "Demo.lean", "theorem clean : True := by\n  trivial\n", "clean", {
    isLake: true,
    realReplay: true,
  });
  expect(res.exitCode, `${res.stdout}\n${res.stderr}`).toBe(0);
  expect(facts?.evidenceKind).toBe("live-lean");
  expect(facts?.verdict).toBe("PASS");
  expect(facts?.replay.simulated).toBeUndefined();
  expect(facts?.replay).toMatchObject({
    status: "passed",
    command: `${facts?.toolchain.leancheckerPath} --fresh Demo`,
    version: "v4.37.1",
  });
  expect(facts?.findings).toEqual([]);
  expect(facts?.blockedReasons).toEqual([]);
  expect(existsSync(join(pkgDir, ".lake"))).toBe(false);
}, 300000);

liveTest("Lake replay rebuilds only the copied nested target and imports its prebuilt sibling", async () => {
  const tools = preflightLiveLean().evidence;
  const cwd = makeTemp("local package ");
  const lib = join(cwd, ".lake", "build", "lib", "lean", "Pkg");
  const out = makeTemp("lean-replay-out-");
  mkdirSync(lib, { recursive: true });
  mkdirSync(join(cwd, "sources", "Pkg"), { recursive: true });
  const dep = join(cwd, ".lake", "packages", "dep");
  const depLib = join(dep, ".lake", "build", "lib", "lean");
  mkdirSync(depLib, { recursive: true });
  writeFileSync(join(dep, "lakefile.toml"), 'name = "dep"\n[[lean_lib]]\nname = "Support"\n');
  writeFileSync(join(dep, "Support.lean"), "theorem Support.ok : True := True.intro\n");
  execFileSync(tools.leanPath!, ["-o", join(depLib, "Support.olean"), "Support.lean"], { cwd: dep });
  writeFileSync(join(cwd, "lakefile.toml"), 'name = "pkg"\n[[lean_lib]]\nname = "Pkg"\nsrcDir = "sources"\n[[require]]\nname = "dep"\npath = ".lake/packages/dep"\n');
  const dependency = { name: "dep", type: "path", inherited: false, dir: ".lake/packages/dep", configFile: "lakefile.toml" };
  writeFileSync(join(cwd, "lake-manifest.json"), JSON.stringify({ version: "1.3.0", name: "pkg", packagesDir: ".lake/packages", packages: [dependency] }));
  writeFileSync(join(cwd, "sources", "Pkg", "Helper.lean"), "theorem Demo.good : True := True.intro\n");
  execFileSync(tools.leanPath!, ["-R", "sources", "-o", join(lib, "Helper.olean"), "sources/Pkg/Helper.lean"], { cwd });
  const file = join(cwd, "sources", "Pkg", "Main.lean");
  writeFileSync(file, "import Pkg.Helper\nimport Support\ntheorem Local.Demo.good : True ∧ True := ⟨_root_.Demo.good, Support.ok⟩\n");
  const stale = join(lib, "Main.olean");
  writeFileSync(stale, "stale target");
  const res = await runLeanAudit(["--file", file, "--theorem", "Demo.good", "--out", out], {
    runtime: createAuditRunRuntime({ environment: { env: { ...process.env, LEAN_SYSROOT: LIVE_SYSROOT } } }),
  });
  expect(res.exitCode, res.stderr).toBe(0);
  const facts = JSON.parse(readFileSync(join(out, "facts.json"), "utf8")) as FactsDocument;
  expect(facts.target).toBe("Local.Demo.good");
  expect(facts.proofRoots[0]?.span?.file).toBe("sources/Pkg/Main.lean");
  expect(facts.snapshot.fileHashes["sources/Pkg/Main.lean"]).toMatch(/^sha256:/);
  expect(facts.edges.some((e) => e.from === facts.target && e.to === "Demo.good")).toBe(true);
  expect(facts.edges.some((e) => e.from === facts.target && e.to === "Support.ok")).toBe(true);
  const report = readFileSync(join(out, "report.md"), "utf8");
  expect(report).toContain("prebuilt imports");
  expect(facts.limits.some((limit) => limit.includes("dependency sources"))).toBe(true);
  expect(facts.evidenceKind).toBe("live-lean");
  expect(facts.replay.status).toBe("passed");
  expect(facts.replay.command).toMatch(/--fresh Pkg\.Main$/);
  expect(facts.commands.some((cmd) => cmd.includes(" -o ") && cmd.includes("Main.olean"))).toBe(true);
  expect(facts.snapshot.cleanupStatus).toBe("removed");
  expect(readFileSync(stale, "utf8")).toBe("stale target");
}, 300000);

liveTest("live Lean v4.37.1 proof shapes preserve axiom parity and block unsupported equation-arm coverage", async () => {
  const cases: readonly [string, string, string, boolean, 0 | 2][] = [
    ["TermMode", "theorem termOnly : 2 + 2 = 4 := rfl\n", "termOnly", false, 0],
    [
      "AxiomPath",
      "theorem helper (p q : Prop) (h : p ↔ q) : p = q := propext h\n" +
      "theorem checked (p q : Prop) (h : p ↔ q) : p = q := helper p q h\n",
      "checked",
      false,
      0,
    ],
    [
      "BranchFold",
      [
        "inductive Color | r | g | b",
        "def ok : Color → Bool | .r => true | .g => true | .b => true",
        "theorem branchFold (c : Color) : ok c = true := by",
        "  cases c",
        "  · rfl",
        "  · rfl",
        "  · rfl",
      ].join("\n") + "\n",
      "branchFold",
      true,
      0,
    ],
    [
      "EquationArms",
      [
        "theorem eqArms : Nat → True",
        "  | 0 => trivial",
        "  | _ + 1 => trivial",
      ].join("\n") + "\n",
      "eqArms",
      true,
      2,
    ],
    [
      "InlineSubproof",
      [
        "theorem inlineProof : True ∧ True := by",
        "  have h : True := by trivial",
        "  exact ⟨h, h⟩",
      ].join("\n") + "\n",
      "inlineProof",
      true,
      0,
    ],
    [
      "Mutual",
      [
        "mutual",
        "theorem evenOk : (n : Nat) → n = n := fun n => match n with",
        "  | 0 => rfl",
        "  | k + 1 => by cases oddOk k; rfl",
        "theorem oddOk : (n : Nat) → n = n := fun n => match n with",
        "  | 0 => rfl",
        "  | k + 1 => by cases evenOk k; rfl",
        "end",
      ].join("\n") + "\n",
      "evenOk",
      true,
      2,
    ],
  ];

  for (const [label, src, thm, expectProofMmd, expectedExit] of cases) {
    const { res, facts, outDir, leanFile } = await runLiveCase(`lean-live-${label}-`, "Demo.lean", src, thm, {
      realReplay: label === "TermMode",
    });
    expect(res.exitCode, `${label}: ${res.stdout}\n${res.stderr}`).toBe(expectedExit);
    expect(facts?.verdict, label).toBe(expectedExit === 0 ? "PASS" : "BLOCKED");
    expect(facts?.evidenceKind, label).toBe("live-lean");
    if (label === "AxiomPath") {
      expect(facts?.dependencyCoverage).toEqual({ status: "complete", summarizedImports: [] });
      expect(facts?.collectedAxioms).toEqual(["propext"]);
      expect(facts?.edges).toContainEqual({ from: "checked", to: "helper", kind: "proof" });
      expect(facts?.edges).toContainEqual({ from: "helper", to: "propext", kind: "proof" });
    }
    if (label === "TermMode") {
      expect(facts?.replay.status, `${label} replay: ${facts?.replay.detail} ${facts?.replay.output}`).toBe("passed");
    }
    if (label === "InlineSubproof") {
      const enclosing = facts!.proofNodes.find((node) => node.label === "have h : True := by trivial")!;
      const nested = facts!.proofNodes.find((node) => node.label === "trivial")!;
      const continuation = facts!.proofNodes.find((node) => node.label === "exact ⟨h, h⟩")!;
      expect(nested.parentRelation).toBe("nested");
      expect(nested.goalsBefore.map((id) => normalizeGoal(facts!, id).statement)).toEqual(["True"]);
      expect(nested.transitionEvidence?.closedMVars).toEqual(nested.goalsBefore);
      expect(enclosing.transitionEvidence?.mctxAfter.find((mvar) => mvar.id === nested.goalsBefore[0])?.state).toBe("assigned");
      expect(continuation.parentId).toBe(enclosing.id);
      expect(continuation.parentRelation).toBe("successor");
      expect(continuation.goalsBefore).toEqual(enclosing.goalsAfter);
    }
    if (label === "EquationArms" || label === "Mutual") {
      expect(facts?.blockedReasons.join(" ")).toContain("coverage");
      expect(facts?.proofRoots.some((root) => root.coverage === "partial")).toBe(true);
    }
    const expectedAxioms = printAxioms(leanFile, thm);
    expect(facts?.collectedAxioms.toSorted(), `${label} #print axioms parity`).toEqual(expectedAxioms);
    expect(existsSync(join(outDir, "lemmas.mmd")), label).toBe(true);
    expect(existsSync(join(outDir, "proof.mmd")), label).toBe(expectProofMmd);
  }
}, 300000);

liveTest("live Lean v4.37.1 adversarial sorry, error, open goal, native_decide, custom axiom, and escapes return ISSUES", async () => {
  const cases: readonly [string, string, string, string][] = [
    ["localSorry", "theorem bad : False := by\n  sorry\n", "bad", "sorry"],
    [
      "transitiveSorryThm",
      "theorem h : False := by sorry\ntheorem bad : False := h\n",
      "bad",
      "sorry",
    ],
    [
      "transitiveSorryDef",
      "def h : Nat := by sorry\ntheorem bad : h = h := rfl\n",
      "bad",
      "sorry",
    ],
    [
      "transitiveSorryOpaque",
      "opaque h : Nat := by sorry\ntheorem bad : h = h := rfl\n",
      "bad",
      "sorry",
    ],
    [
      "transitiveSorryInductive",
      "inductive Bad : Prop | mk (p : (by sorry : Prop))\ntheorem bad (x : Bad) : True := trivial\n",
      "bad",
      "sorry",
    ],
    [
      "errorTactic",
      "theorem bad : 1 = 2 := by\n  rfl\n",
      "bad",
      "synthetic-sorry-error",
    ],
    [
      "openGoal",
      "theorem bad : True ∧ True := by\n  constructor\n  · trivial\n",
      "bad",
      "open-goal",
    ],
    [
      "nativeDecide",
      "theorem bad : 1 + 1 = 2 := by\n  native_decide\n",
      "bad",
      "native-axiom",
    ],
    [
      "customAxiom",
      "axiom myOracle : False\ntheorem bad : False := myOracle\n",
      "bad",
      "custom-axiom",
    ],
    [
      "partialEscape",
      "partial def loop (n : Nat) : Nat := loop n\ntheorem bad : loop 0 = loop 0 := rfl\n",
      "bad",
      "partial",
    ],
    [
      "externEscape",
      '@[extern "c_noop"] opaque extFn : Nat → Nat\ntheorem bad : extFn 0 = extFn 0 := rfl\n',
      "bad",
      "extern",
    ],
    [
      "implementedByEscape",
      "def fastId (n : Nat) : Nat := n\n@[implemented_by fastId] def slowId (n : Nat) : Nat := n\ntheorem bad : slowId 0 = 0 := rfl\n",
      "bad",
      "implemented-by",
    ],
    [
      "csimpEscape",
      "def f (n : Nat) : Nat := n\ndef g (n : Nat) : Nat := n\n@[csimp] theorem fg : @f = @g := rfl\ntheorem bad : fg = fg := rfl\n",
      "bad",
      "csimp",
    ],
  ];

  for (const [label, src, thm, expectedCategory] of cases) {
    const { res, facts, leanFile } = await runLiveCase(`lean-adv-${label}-`, "Adv.lean", src, thm);
    expect(res.exitCode, `${label}: ${res.stdout}\n${res.stderr}`).toBe(1);
    expect(facts?.verdict, label).toBe("ISSUES");
    expect(
      facts?.findings.some((f) => f.category === expectedCategory),
      `${label} findings: ${JSON.stringify(facts?.findings)}`,
    ).toBe(true);
    if (label === "localSorry" || label === "customAxiom") {
      expect(facts?.collectedAxioms.toSorted(), `${label} #print axioms parity`).toEqual(printAxioms(leanFile, thm));
    } else if (label === "nativeDecide") {
      // Under Elab.async=false Extract.lean emits `...ax_1` while default async lean.exe emits `...ax_1_1`.
      const printed = printAxioms(leanFile, thm);
      expect(facts?.collectedAxioms.length).toBe(printed.length);
      expect(facts?.collectedAxioms[0]).toMatch(/^bad\._native\.native_decide\.ax_\d+(?:_\d+)?$/);
      expect(printed[0]).toMatch(/^bad\._native\.native_decide\.ax_\d+(?:_\d+)?$/);
    }
  }
}, 180000);

liveTest("live Lean v4.37.1 negative control ignores unused partial/unsafe helpers", async () => {
  const src = [
    "partial def unusedPartial (n : Nat) : Nat := unusedPartial n",
    "unsafe def unusedUnsafe : Nat := 0",
    "theorem clean : 1 + 1 = 2 := rfl",
    "",
  ].join("\n");
  const { res, facts } = await runLiveCase("lean-neg-", "Neg.lean", src, "clean");
  expect(res.exitCode, `${res.stdout}\n${res.stderr}`).toBe(0);
  expect(facts?.verdict).toBe("PASS");
  expect(facts?.findings).toHaveLength(0);
});

liveTest("live Lean v4.37.1 BLOCKED cases: ambiguous suffix, missing, non-theorem, unsafe target, module header", async () => {
  const amb = await runLiveCase(
    "lean-blk-amb-",
    "Amb.lean",
    "namespace A\ntheorem dup : True := trivial\nend A\nnamespace B\ntheorem dup : True := trivial\nend B\n",
    "dup",
  );
  expect(amb.res.exitCode).toBe(2);
  expect(amb.res.stderr).toContain("Ambiguous");

  const miss = await runLiveCase("lean-blk-miss-", "Miss.lean", "theorem x : True := trivial\n", "missing");
  expect(miss.res.exitCode).toBe(2);

  const nonThm = await runLiveCase("lean-blk-def-", "Def.lean", "def myDef : Nat := 1\n", "myDef");
  expect(nonThm.res.exitCode).toBe(2);
  expect(nonThm.res.stderr).toContain("not a theorem");

  const unsafeThm = await runLiveCase("lean-blk-unsafe-", "Unsafe.lean", "unsafe theorem bad : True := trivial\n", "bad");
  expect(unsafeThm.res.exitCode).toBe(2);
  expect(
    unsafeThm.facts?.diagnostics.some((d) => d.message.includes("'unsafe' theorems are not allowed")),
    JSON.stringify(unsafeThm.facts?.diagnostics),
  ).toBe(true);

  for (const prefix of ["", "/- file header /- nested -/ -/\n"]) {
    const modHdr = await runLiveCase("lean-blk-mod-", "Mod.lean", `${prefix}module\ntheorem x : True := trivial\n`, "x");
    expect(modHdr.res.exitCode).toBe(2);
    expect(modHdr.facts?.moduleHeader).toBe(true);
    expect(modHdr.res.stderr).toContain("module");
  }
}, 120000);

liveTest("live Lean v4.37.1 Lake isolation keeps caller checkout clean and handles paths with spaces", async () => {
  const { res, pkgDir, facts } = await runLiveCase(
    "lean lake spaces ",
    "Demo.lean",
    "theorem clean : True := by\n  trivial\n",
    "clean",
    { isLake: true },
  );
  expect(res.exitCode, `${res.stdout}\n${res.stderr}`).toBe(0);
  expect(existsSync(join(pkgDir, ".lake"))).toBe(false);
  expect(facts?.snapshot.isolationMode).toBe("disposable-copy");
  expect(facts?.snapshot.cleanupStatus).toBe("removed");
  expect(facts?.snapshot.mutationDetected).toBe(false);
}, 120000);

liveTest("live Lean v4.37.1 handles a deeply nested path", async () => {
  const root = makeTemp("lean-long-");
  const deepDir = join(
    root,
    "deeply-nested-directory-segment-one-alpha",
    "deeply-nested-directory-segment-two-beta",
    "deeply-nested-directory-segment-three-gamma",
    "deeply-nested-directory-segment-four-delta",
  );
  mkdirSync(deepDir, { recursive: true });
  writeFileSync(join(deepDir, "lean-toolchain"), "leanprover/lean4:v4.37.1\n", "utf8");
  const leanFile = join(deepDir, "LongPath.lean");
  writeFileSync(leanFile, "theorem ok : True := trivial\n", "utf8");
  const outDir = join(makeTemp("lean-long-out-"), "out");
  const res = await runLeanAudit(["--file", leanFile, "--theorem", "ok", "--out", outDir], {
    runtime: createAuditRunRuntime({
      environment: { env: { ...process.env, LEAN_SYSROOT: LIVE_SYSROOT! } },
      adapters: {
        replay: async () => ({
          exitCode: 0,
          stdout: "skipped-in-long-path-check",
          stderr: "",
          timedOut: false,
          cancelled: false,
        }),
      },
    }),
  });
  expect(res.exitCode, `${res.stdout}\n${res.stderr}`).toBe(0);
}, 120000);

// A proof can succeed or hit a recursion limit before a fixed abort timer fires.
// Wait for Lean itself to signal that it has started evaluating the fixture.
async function cancelDuringElaboration<T>(
  run: (target: string, signal: AbortSignal, onChildSpawned: (pid: number) => void) => Promise<T>,
): Promise<T> {
  const target = join(makeTemp("lean-cancel-"), "Slow.lean");
  const signals = makeTemp("lean-signals-");
  const ready = join(signals, "ready");
  writeFileSync(target, [
    "#eval do",
    `  IO.FS.writeFile ${JSON.stringify(ready)} "ready"`,
    "  IO.sleep 30000",
    "theorem slow : True := trivial",
    "",
  ].join("\n"));
  const controller = new AbortController();
  let childPid: number | undefined;
  const watcher = watch(signals, () => {
    if (existsSync(ready)) controller.abort("Lean ready");
  });
  const deadline = setTimeout(() => controller.abort("readiness deadline exceeded"), 45000);
  try {
    const result = await run(target, controller.signal, (pid) => { childPid ??= pid; });
    expect(controller.signal.reason, "Lean did not reach the cancellation point").toBe("Lean ready");
    expect(childPid).toBeDefined();
    expect(() => process.kill(childPid!, 0)).toThrow();
    return result;
  } finally {
    clearTimeout(deadline);
    watcher.close();
  }
}

liveTest("live Lean v4.37.1 process-tree cancellation terminates real Lean cleanly", async () => {
  const work = makeTemp("lean-cancel-cwd-");
  const ext = process.platform === "win32" ? ".exe" : "";
  const leanBin = join(LIVE_SYSROOT!, "bin", `lean${ext}`);
  const res = await cancelDuringElaboration((target, signal, onChildSpawned) =>
    runSupervisedProcess(leanBin, [target], {
      cwd: work,
      env: buildCleanEnv(process.env, { sysroot: LIVE_SYSROOT!, tempDir: work }),
      signal,
      onChildSpawned,
    }));
  expect(res.cancelled).toBe(true);
  expect(res.timedOut).toBe(false);
  expect(res.treeKillAttempted).toBe(true);
}, 60000);

liveTest("public audit-run cancellation stops real Lean and writes no partial artifacts", async () => {
  const work = makeTemp("lean-audit-cancel-");
  const outDir = join(work, "out");
  const res = await cancelDuringElaboration((target, signal, onChildSpawned) => {
    const runtime = createAuditRunRuntime({
      environment: { env: { ...process.env, LEAN_SYSROOT: LIVE_SYSROOT! } },
      execution: { signal, onChildSpawned },
    });
    return runLeanAudit(["--file", target, "--theorem", "slow", "--out", outDir], { runtime });
  });

  expect(res.exitCode, `${res.stdout}\n${res.stderr}`).toBe(2);
  expect(res.stderr).toContain("cancelled");
  for (const artifact of ["facts.json", "report.md", "lemmas.mmd", "proof.mmd"]) {
    expect(existsSync(join(outDir, artifact)), artifact).toBe(false);
  }
}, 60000);
