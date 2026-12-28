import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { assertSkillScriptsTypeScriptOnly } from "../scripts/check.ts";
import { expectedNpmInventory } from "../scripts/release/archive.ts";
import { EXIT_CODES, validateFactsDocument } from "../skills/engineering/formal-verification/scripts/schema.ts";
import { signalExitCode } from "../skills/engineering/formal-verification/scripts/lean-audit.ts";

const repoRoot = dirname(import.meta.dirname);
const skillRoot = join(repoRoot, "skills/engineering/formal-verification");
const cliPath = join(skillRoot, "scripts/lean-audit.ts");
const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function makeTemp(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeMinimalFacts(overrides: Record<string, unknown> = {}) {
  return {
    format: 2,
    evidenceKind: "offline-fixture",
    moduleHeader: false,
    target: "Demo.clean",
    targetCandidates: ["Demo.clean"],
    request: {
      targetPath: "Demo.lean",
      theorem: "Demo.clean",
      assumptions: [],
    },
    toolchain: {
      resolutionSource: "none",
      os: process.platform,
      arch: process.arch,
      allowlistStatus: "missing",
    },
    snapshot: {
      isolationMode: "direct-read",
      cleanupStatus: "not-needed",
      fileHashes: {},
    },
    declarations: [
      {
        name: "Demo.clean",
        kind: "theorem",
        isImported: false,
        isMeta: false,
        axioms: [],
        escapes: [],
        explicitSorrySpans: [],
        syntheticSorrySpans: [],
        openGoals: [],
        failingTactics: [],
      },
    ],
    edges: [],
    collectedAxioms: [],
    proofGoals: [],
    proofNodes: [
      {
        id: "n1",
        rootId: "r1",
        parentId: null,
        kind: "term",
        label: "checked fixture term",
        goalsBefore: [],
        goalsAfter: [],
        status: "proof",
        termEvidence: { source: "offline-fixture", expression: "True.intro", expectedType: "True", checked: true },
      },
    ],
    proofRoots: [
      { id: "r1", kind: "term", declaration: "Demo.clean", rootNodeId: "n1", coverage: "complete" },
    ],
    proofEvidence: {
      finalStates: [
        { rootId: "r1", source: "offline-fixture", mvars: [], finalOpenMVars: [] },
      ],
    },
    diagnostics: [],
    findings: [],
    replay: { status: "unavailable" },
    consistency: [
      { name: "axiom-closure", passed: true, details: [] },
      { name: "proof-tree", passed: true, details: [] },
    ],
    outsideTcb: [],
    commands: [],
    limits: [],
    verdict: "PASS",
    exitCode: 0,
    blockedReasons: [],
    ...overrides,
  };
}

function runWith(runtime: "node" | "bun", args: string[]) {
  const result = spawnSync(runtime, [cliPath, ...args], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 20000,
  });
  if (result.error) throw result.error;
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

test.each(["node", "bun"] as const)("lean-audit.ts runs directly on %s for --help, temp --out, and strict rejections", (runtime) => {
  const help = runWith(runtime, ["--help"]);
  expect(help.status).toBe(EXIT_CODES.PASS);
  expect(help.stdout).toContain("Usage:");

  const invalid = runWith(runtime, ["--unknown"]);
  expect(invalid.status).toBe(EXIT_CODES.BLOCKED);
  expect(invalid.stderr).toContain("BLOCKED:");

  const work = makeTemp(`lean-audit-${runtime}-`);
  const factsPath = join(work, "facts.json");
  writeFileSync(factsPath, JSON.stringify(makeMinimalFacts()), "utf8");

  const tempRun = runWith(runtime, ["--facts", factsPath]);
  expect(tempRun.status).toBe(EXIT_CODES.PASS);
  const match = tempRun.stdout.match(/Output directory: (.+)/);
  expect(match).not.toBeNull();
  const createdTemp = match![1]!.trim();
  tempDirs.push(createdTemp);
  expect(existsSync(createdTemp)).toBe(true);

  const nonEmptyOut = join(work, "existing");
  mkdirSync(nonEmptyOut);
  const sentinelPath = join(nonEmptyOut, "keep.txt");
  writeFileSync(sentinelPath, "original-bytes", "utf8");
  const refused = runWith(runtime, ["--facts", factsPath, "--out", nonEmptyOut]);
  expect(refused.status).toBe(EXIT_CODES.BLOCKED);
  expect(refused.stderr).toContain("not empty");
  expect(readFileSync(sentinelPath, "utf8")).toBe("original-bytes");

  const invalidParent = runWith(runtime, ["--facts", factsPath, "--out", join(sentinelPath, "out")]);
  expect(invalidParent.status).toBe(EXIT_CODES.BLOCKED);
  expect(invalidParent.stderr).toContain("BLOCKED:");
  expect(readFileSync(sentinelPath, "utf8")).toBe("original-bytes");

  const leanDir = join(work, "src");
  mkdirSync(leanDir);
  const leanFile = join(leanDir, "Demo.lean");
  writeFileSync(leanFile, "theorem clean : True := trivial\n", "utf8");
  const beside = runWith(runtime, ["--file", leanFile, "--theorem", "clean", "--out", leanDir]);
  expect(beside.status).toBe(EXIT_CODES.BLOCKED);
  expect(beside.stderr).toContain("beside the target .lean file");
});

(process.platform === "win32" ? test : test.skip).each(["node", "bun"] as const)(
  "native Windows CLI on %s rejects case-equivalent output beside the target with the identity guard",
  (runtime) => {
    const work = makeTemp("lean-output-case-");
    const source = "theorem clean : True := trivial\n";
    const leanFile = join(work, "Demo.lean");
    writeFileSync(leanFile, source, "utf8");
    const result = runWith(runtime, ["--file", leanFile, "--theorem", "clean", "--out", work.toUpperCase()]);
    expect(result.status).toBe(2);
    // The error must identify the target directory even if the directory also contains files.
    expect(result.stderr).toContain("beside the target .lean file");
    expect(readFileSync(leanFile, "utf8")).toBe(source);
    for (const artifact of ["facts.json", "report.md", "lemmas.mmd", "proof.mmd"]) {
      expect(existsSync(join(work, artifact))).toBe(false);
    }
  },
);

(process.platform !== "win32" ? test : test.skip).each(["node", "bun"] as const)(
  "native POSIX CLI on %s does not conflate differently cased source and output directories",
  (runtime) => {
    const work = makeTemp("lean-output-case-");
    const sourceDir = join(work, "src");
    const outputDir = join(work, "SRC");
    mkdirSync(sourceDir);
    // A missing target stops the run before toolchain discovery, after the output guard.
    const result = runWith(runtime, ["--file", join(sourceDir, "Missing.lean"), "--theorem", "clean", "--out", outputDir]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Cannot access target .lean file");
    expect(existsSync(outputDir)).toBe(true);
  },
);

test("format: 2 validator accepts evidence and explicitly rejects legacy synthetic format: 1 facts", () => {
  expect(validateFactsDocument(makeMinimalFacts()).ok).toBe(true);
  expect(validateFactsDocument(null).ok).toBe(false);
  const legacy = validateFactsDocument(makeMinimalFacts({ format: 1 }));
  expect(legacy.ok).toBe(false);
  if (!legacy.ok) expect(legacy.errors.join(" ")).toContain("legacy synthetic proof-tree facts");
  expect(validateFactsDocument(makeMinimalFacts({ format: 3 })).ok).toBe(false);
  expect(validateFactsDocument(makeMinimalFacts({ verdict: "MAYBE" })).ok).toBe(false);
  expect(validateFactsDocument(makeMinimalFacts({ exitCode: 99 })).ok).toBe(false);
  expect(validateFactsDocument(makeMinimalFacts({ replay: { status: "unknown" } })).ok).toBe(false);
  const unknownRelation = validateFactsDocument(makeMinimalFacts({
    proofNodes: [{ ...makeMinimalFacts().proofNodes[0], parentRelation: "sideways" }],
  }));
  expect(unknownRelation.ok).toBe(false);
  if (!unknownRelation.ok) {
    expect(unknownRelation.errors).toContain("facts.proofNodes[0].parentRelation: must be one of nested, successor");
  }

  const work = makeTemp("lean-audit-bad-facts-");
  const badPath = join(work, "bad.json");
  writeFileSync(badPath, JSON.stringify({ format: 99 }), "utf8");
  const res = runWith("node", ["--facts", badPath]);
  expect(res.status).toBe(EXIT_CODES.BLOCKED);
  expect(res.stderr).toContain("Invalid format: 2 facts document");

  const legacyPath = join(work, "legacy-v1.json");
  writeFileSync(legacyPath, JSON.stringify(makeMinimalFacts({ format: 1 })), "utf8");
  const legacyRun = runWith("node", ["--facts", legacyPath]);
  expect(legacyRun.status).toBe(EXIT_CODES.BLOCKED);
  expect(legacyRun.stderr).toContain("legacy synthetic proof-tree facts");
});

test("signal exit codes map SIGINT to 130 and SIGTERM to 143", () => {
  expect(signalExitCode("SIGINT")).toBe(130);
  expect(signalExitCode("SIGTERM")).toBe(143);
});

test("skill script enforcement rejects JS files and import.meta.main while accepting shipped scripts", () => {
  expect(() => assertSkillScriptsTypeScriptOnly(repoRoot)).not.toThrow();

  for (const [label, file, content] of [
    ["js file", "skills/demo/scripts/bad.js", "export const x = 1;\n"],
    ["mjs file", "skills/demo/scripts/bad.mjs", "export const x = 1;\n"],
    ["cjs file", "skills/demo/scripts/bad.cjs", "module.exports = {};\n"],
    ["import.meta.main", "skills/demo/scripts/entry.ts", "if (import.meta.main) console.log(1);\n"],
  ] as const) {
    const sandbox = makeTemp(`skill-script-reject-${label.replaceAll(" ", "-")}-`);
    const target = join(sandbox, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, "utf8");
    expect(() => assertSkillScriptsTypeScriptOnly(sandbox), label).toThrow();
  }
});

test("package.json files allowlist covers formal-verification scripts and NOTICE declares split license cleanly", () => {
  const inventory = expectedNpmInventory(repoRoot, { requireBuiltCli: false });
  expect(inventory.files).toContain("skills/engineering/formal-verification/scripts/lean-audit.ts");
  expect(inventory.files).toContain("skills/engineering/formal-verification/scripts/schema.ts");

  const notice = readFileSync(join(skillRoot, "NOTICE.md"), "utf8");
  expect(notice).toContain("CC BY 4.0");
  expect(notice).toContain("MIT");
  expect(notice.toLowerCase()).not.toContain("p stack");
  expect(notice.toLowerCase()).not.toContain("pstack");
});
