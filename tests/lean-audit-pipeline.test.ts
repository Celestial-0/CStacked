import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createAuditRunRuntime } from "../skills/engineering/formal-verification/scripts/audit-runtime.ts";
import { runLeanAudit } from "../skills/engineering/formal-verification/scripts/lean-audit.ts";
import { classifyLeanCheckerResult } from "../skills/engineering/formal-verification/scripts/replay.ts";
import { validateFactsDocument } from "../skills/engineering/formal-verification/scripts/schema.ts";
import { makeBaseFacts, makeCleanShape } from "./helpers/lean-audit-fixtures.ts";

const repoRoot = dirname(import.meta.dirname);
const cliPath = join(repoRoot, "skills/engineering/formal-verification/scripts/lean-audit.ts");
const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function makeTemp(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeFakeToolchain(withChecker = true): string {
  const root = makeTemp("lean-stub-tc-");
  const binDir = join(root, "bin");
  mkdirSync(binDir, { recursive: true });
  const ext = process.platform === "win32" ? ".exe" : "";
  writeFileSync(join(binDir, `lean${ext}`), "stub", { mode: 0o755 });
  writeFileSync(join(binDir, `lake${ext}`), "stub", { mode: 0o755 });
  if (withChecker) {
    writeFileSync(join(binDir, `leanchecker${ext}`), "stub", { mode: 0o755 });
  }
  return root;
}

test("Extract.lean is shipped in formal-verification/scripts/ with clean-room header", () => {
  const extractPath = join(repoRoot, "skills/engineering/formal-verification/scripts/Extract.lean");
  expect(existsSync(extractPath)).toBe(true);
  const src = readFileSync(extractPath, "utf8");
  expect(src).toContain("Clean-room Lean 4 trust-audit fact extractor (format: 2)");
  expect(src).toContain("v4.37.1");
  expect(src.toLowerCase()).not.toContain("p stack");
  expect(src.toLowerCase()).not.toContain("pstack");
});

test.each([
  ["passed", true, { exitCode: 0, stdout: "ok", stderr: "", timedOut: false, cancelled: false }, 0, "PASS"],
  ["unavailable", false, undefined, 0, "PASS"],
  ["rejected", true, { exitCode: 1, stdout: "", stderr: "kernel type mismatch in Demo.clean", timedOut: false, cancelled: false }, 1, "ISSUES"],
  ["failed", true, { exitCode: 2, stdout: "", stderr: "unknown option --fresh", timedOut: false, cancelled: false }, 2, "BLOCKED"],
] as const)(
  "audit run records replay disposition %s -> exit %d (%s)",
  async (label, withChecker, replayExec, expectedExit, expectedVerdict) => {
    const pkgDir = makeTemp("lean-stub-pkg-");
    const outDir = join(makeTemp("lean-stub-out-"), "report");
    writeFileSync(join(pkgDir, "lean-toolchain"), "leanprover/lean4:v4.37.1\n", "utf8");
    const leanFile = join(pkgDir, "Demo.lean");
    writeFileSync(leanFile, "theorem clean : True := trivial\n", "utf8");

    const sysroot = makeFakeToolchain(withChecker);
    const res = await runLeanAudit(
      ["--file", leanFile, "--theorem", "Demo.clean", "--out", outDir, "--promise", "Clean holds"],
      {
        runtime: createAuditRunRuntime({
          environment: {
            env: { LEAN_SYSROOT: sysroot },
            verifiedVersions: ["v4.37.1"],
            probeVersion: () => ({ ok: true, output: "Lean (version 4.37.1, commit stub)" }),
          },
          adapters: {
            extractor: async () => ({
              ok: true,
              command: "stub-extract Demo.lean Demo.clean",
              facts: makeBaseFacts({ evidenceKind: "offline-stub", replay: { status: "unavailable" } }),
            }),
            replay: replayExec ? async () => replayExec : undefined,
          },
        }),
      },
    );

    expect(res.exitCode, label).toBe(expectedExit);
    const report = readFileSync(join(outDir, "report.md"), "utf8");
    const facts = JSON.parse(readFileSync(join(outDir, "facts.json"), "utf8")) as {
      verdict: string;
      replay: { status: string };
      evidenceKind: string;
      snapshot: { isolationMode: string; cleanupStatus: string };
    };
    expect(facts.verdict).toBe(expectedVerdict);
    expect(facts.replay.status).toBe(label);
    expect(facts.evidenceKind).toBe("offline-stub");
    expect(facts.snapshot.isolationMode).toBe("disposable-copy");
    expect(facts.snapshot.cleanupStatus).toBe("removed");
    expect(report).toContain("Offline stub-command evidence only. Lean did not run.");
    expect(report.split("## 2. Statement")[0]).toContain(`**Kernel replay:** ${label}`);
    expect(existsSync(join(outDir, "lemmas.mmd"))).toBe(true);
    expect(existsSync(join(outDir, "proof.mmd"))).toBe(true);
    if (label === "unavailable") {
      expect(report).toContain("unavailable");
      expect(report).toContain("elaboration evidence only");
    }
  },
);

test("offline stub pipeline propagates module-header BLOCKED cleanly", async () => {
  const pkgDir = makeTemp("lean-stub-mod-");
  const outDir = join(makeTemp("lean-stub-mod-out-"), "out");
  writeFileSync(join(pkgDir, "lean-toolchain"), "leanprover/lean4:v4.37.1\n", "utf8");
  const leanFile = join(pkgDir, "Mod.lean");
  writeFileSync(leanFile, "module\ntheorem x : True := trivial\n", "utf8");
  const sysroot = makeFakeToolchain(false);

  const res = await runLeanAudit(["--file", leanFile, "--theorem", "x", "--out", outDir], {
    runtime: createAuditRunRuntime({
      environment: {
        env: { LEAN_SYSROOT: sysroot },
        verifiedVersions: ["v4.37.1"],
        probeVersion: () => ({ ok: true, output: "Lean (version 4.37.1, commit stub)" }),
      },
      adapters: {
        extractor: async () => ({
          ok: true,
          command: "stub-extract Mod.lean x",
          facts: makeBaseFacts({
            evidenceKind: "offline-stub", moduleHeader: true, request: { theorem: "x", assumptions: [] },
            target: "x", targetCandidates: [], declarations: [], proofRoots: [], proofGoals: [], proofNodes: [],
          }),
        }),
      },
    }),
  });
  expect(res.exitCode).toBe(2);
  expect(res.stderr).toContain("module");
});

test("classifyLeanCheckerResult distinguishes timeout/crash from kernel rejection", () => {
  const timedOut = classifyLeanCheckerResult("leanchecker --fresh Demo", "v4.37.1", {
    exitCode: null,
    stdout: "",
    stderr: "",
    timedOut: true,
    cancelled: false,
  });
  expect(timedOut.status).toBe("failed");
  const classify = (stderr: string) => classifyLeanCheckerResult("leanchecker --fresh Demo", "v4.37.1", {
    exitCode: 1, stdout: "", stderr, timedOut: false, cancelled: false,
  });
  expect(classify("error: could not read file 'Kernel.olean'").status).toBe("failed");
  expect(classify("uncaught exception: (kernel) declaration type mismatch, 'bad' has type True").status).toBe("rejected");
});

test("reading saved live evidence preserves its origin and never claims a fresh check or view", async () => {
  const dir = makeTemp("lean-recorded-");
  const original = makeCleanShape("TermMode");
  const term = original.proofNodes[0]!;
  const replay = { status: "passed", command: "leanchecker --fresh Demo", version: "v4.37.1" };
  const saved = {
    ...original, evidenceKind: "live-lean", replay,
    proofNodes: [{ ...term, termEvidence: { ...term.termEvidence, source: "lean-checked-declaration" } }],
    proofEvidence: { finalStates: [{ ...original.proofEvidence.finalStates[0], source: "lean-checked-declaration" }] },
    request: { ...original.request, viewPath: "old-view.ts" },
    snapshot: { ...original.snapshot, viewDigest: "sha256:old" },
    commands: ["lean --run Extract.lean", replay.command],
  };
  let input = join(dir, "saved.json");
  writeFileSync(input, JSON.stringify(saved));
  for (const name of ["first", "again"]) {
    const out = join(dir, name);
    const result = await runLeanAudit(["--facts", input, "--out", out]);
    expect(result.exitCode, result.stderr).toBe(0);
    expect(result.stdout).toMatch(/saved facts.*current source/i);
    const report = readFileSync(join(out, "report.md"), "utf8");
    const lead = report.split("## 2. Statement")[0]!;
    expect(lead).toContain("Saved facts");
    expect(lead).toContain("The audit did not check the current source.");
    expect(lead).toContain("Recorded kernel replay:** passed");
    expect(report).toContain("This report uses no --view overlay.");
    expect(report).toContain("Previous report view: old-view.ts (sha256:old).");
    input = join(out, "facts.json");
    const checked = validateFactsDocument(JSON.parse(readFileSync(input, "utf8")));
    if (!checked.ok) throw new Error(checked.errors.join("\n"));
    expect(checked.value).toMatchObject({ inputMode: "facts", evidenceKind: "live-lean", replay, commands: saved.commands });
    expect(checked.value.snapshot.fileHashes).toEqual(original.snapshot.fileHashes);
    expect(checked.value.request.viewPath).toBeUndefined();
    expect(checked.value.snapshot.viewDigest).toBeUndefined();
    expect(checked.value.limits.filter((s) => s.includes("current source"))).toHaveLength(1);
    expect(validateFactsDocument({ ...checked.value, inputMode: "bogus" }).ok).toBe(false);
  }
});

test("--no-charts keeps the audit and removes stale chart counts without running a view", async () => {
  const dir = makeTemp("lean-no-charts-");
  const input = join(dir, "input.json");
  const budget = { nominalCap: 60, drawn: 1, total: 1, hidden: 0, viewHidden: 0, doubtOverride: false };
  writeFileSync(input, JSON.stringify({ ...makeCleanShape("Clean"), lemmaBudget: budget, proofBudget: budget }));
  const out = join(dir, "report");
  const args = ["--facts", input, "--no-charts", "--out", out];
  const conflict = await runLeanAudit([...args, "--view", "missing.ts"]);
  expect(conflict.exitCode).toBe(2);
  expect(conflict.stderr).toContain("--view");
  const result = await runLeanAudit(args);
  expect(result.exitCode, result.stderr).toBe(0);
  const report = readFileSync(join(out, "report.md"), "utf8");
  expect(report).not.toContain("```mermaid");
  expect(report).toContain("Step `n1` `trivial`");
  const saved = JSON.parse(readFileSync(join(out, "facts.json"), "utf8"));
  expect(saved.lemmaBudget).toBeUndefined();
  expect(saved.proofBudget).toBeUndefined();
  expect(saved.consistency.map((c: { passed: boolean }) => c.passed)).toEqual([true, true]);
  for (const name of ["lemmas.mmd", "proof.mmd"]) expect(existsSync(join(out, name))).toBe(false);
});

test("the plain report keeps partial-coverage notes even when charts are disabled", async () => {
  const dir = makeTemp("lean-plain-report-");
  const input = join(dir, "input.json");
  const out = join(dir, "report");
  const facts = makeBaseFacts();
  writeFileSync(input, JSON.stringify({ ...facts,
    proofNodes: facts.proofNodes.map((node) => ({ ...node, partialCoverage: true })),
    declarations: facts.declarations.map((decl) => ({ ...decl, hasTermModePortion: true })),
  }));
  const result = await runLeanAudit(["--facts", input, "--no-charts", "--out", out]);
  expect(result.exitCode).toBe(0);
  const report = readFileSync(join(out, "report.md"), "utf8");
  expect(report).toContain("Step n1 (trivial) omits term-mode details");
  expect(report).toContain("Declaration Demo.clean contains term-mode proof portions");
});

test.each(["returned", "thrown"])("a %s renderer failure preserves findings, facts and report without publishing a partial chart", async (mode) => {
  const dir = makeTemp("lean-chart-failure-");
  const input = join(dir, "input.json");
  const out = join(dir, "report");
  writeFileSync(input, JSON.stringify(makeBaseFacts({ replay: { status: "rejected" } })));
  const runtime = createAuditRunRuntime({ adapters: {
    renderCharts: () => {
      if (mode === "thrown") throw new Error("chart failed");
      return { ok: false, code: "render-failed", error: "chart failed" };
    },
  } });
  const result = await runLeanAudit(["--facts", input, "--out", out], { runtime });
  expect(result.exitCode, result.stderr).toBe(1);
  expect(result.stderr).toContain("chart failed");
  const report = readFileSync(join(out, "report.md"), "utf8");
  expect(report).toContain("chart failed");
  expect(report).toContain("replay-rejection");
  expect(JSON.parse(readFileSync(join(out, "facts.json"), "utf8")).verdict).toBe("ISSUES");
  expect(existsSync(join(out, "lemmas.mmd"))).toBe(false);
});

test("an ambiguous proof diagram cannot prevent the blocked audit report", async () => {
  const dir = makeTemp("lean-chart-duplicate-");
  const input = join(dir, "input.json");
  const out = join(dir, "report");
  const facts = makeBaseFacts();
  writeFileSync(input, JSON.stringify({ ...facts, proofNodes: [...facts.proofNodes, ...facts.proofNodes] }));
  const result = await runLeanAudit(["--facts", input, "--out", out]);
  expect(result.exitCode).toBe(2);
  expect(readFileSync(join(out, "report.md"), "utf8")).toContain("Duplicate proof node ID");
  expect(existsSync(join(out, "proof.mmd"))).toBe(false);
});

test.each(["node", "bun"] as const)("full end-to-end --facts CLI runs on %s emitting report, facts, charts, and applying/rejecting --view", (runtime) => {
  const work = makeTemp(`lean-e2e-${runtime}-`);
  const factsPath = join(work, "clean.facts.json");
  const outDir = join(work, "out");
  const viewPath = join(work, "view.ts");
  writeFileSync(factsPath, JSON.stringify(makeCleanShape("Clean")), "utf8");
  writeFileSync(viewPath, 'export default { title: "E2E Overlay" };\n', "utf8");

  const okRun = spawnSync(runtime, [cliPath, "--facts", factsPath, "--out", outDir, "--view", viewPath], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 20000,
  });
  if (okRun.error) throw okRun.error;
  expect(okRun.status).toBe(0);
  expect(readFileSync(join(outDir, "lemmas.mmd"), "utf8")).toContain("E2E Overlay");
  expect(readFileSync(join(outDir, "report.md"), "utf8")).toContain("Executed --view TypeScript overlay");
  expect(existsSync(join(outDir, "proof.mmd"))).toBe(true);

  const badView = join(work, "bad.view.ts");
  writeFileSync(badView, 'export default { hideLemma: (l: { isTarget: boolean }) => l.isTarget };\n', "utf8");
  const badOut = join(work, "bad-out");
  const badRun = spawnSync(runtime, [cliPath, "--facts", factsPath, "--out", badOut, "--view", badView], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 20000,
  });
  if (badRun.error) throw badRun.error;
  expect(badRun.status).toBe(2);
  for (const artifact of ["facts.json", "report.md", "lemmas.mmd", "proof.mmd"]) {
    expect(existsSync(join(badOut, artifact)), artifact).toBe(false);
  }
});
