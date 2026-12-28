import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runEvaluation } from "../scripts/evaluate.ts";
import type { ActionEvidence, Case, Catalog, JoinedScoreDocument, Ledger, Mapping, PairDocument, Run } from "../scripts/evaluate.ts";

// These test-only structures deliberately allow malformed values used by rejection
// cases. Production JSON stays unknown until its runtime validator has succeeded.
type FixtureCase = Omit<Case, "actionDependent"> & { actionDependent?: boolean | string };
type FixtureCatalog = Omit<Catalog, "cases"> & { cases: FixtureCase[] };
type FixtureRun = Run & { attemptId?: string | number; round?: number };
type FixtureRuns = {
  schemaVersion: number; synthetic: boolean; plan: { caseId: string; trials: number[] }[]; runs: FixtureRun[];
  rerunPolicy: { maxRounds: number; retry: string; selection: string };
};
type FixtureEvidence = Omit<ActionEvidence, "mode" | "checks"> & {
  mode: string;
  checks: (Omit<ActionEvidence["checks"][number], "status"> & { status: string })[];
};
type FixtureBundle = { caseId: string; trial: number; condition: string; evidence: FixtureEvidence; attemptId?: string };
type FixturePacket = {
  packetId: string; actionContext?: Case["actionContext"];
  prompt: Case["turns"]; criteria: Case["expectedCriteria"];
  rubric: { dimensions: { id: string }[] };
  responses: { label: string; text: string; evidence: FixtureEvidence; artifactDigest: string }[];
};
type FixtureKey = { pairDigest: string; catalogDigest: string; mappings: Mapping[]; synthetic: boolean };
type BlindMaterials = { pairedPath: string; packetPath: string; keyPath: string; packets: FixturePacket[]; key: FixtureKey };
type InputPaths = { runsPath: string; catalogPath: string; evidencePath?: string };

function fixtureJson<T>(text: string): T {
  return JSON.parse(text) as T;
}

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("missing test fixture value");
  return value;
}

function fixtureCatalog(path = catalogPath): FixtureCatalog {
  return fixtureJson<FixtureCatalog>(readFileSync(path, "utf8"));
}

function fixtureRuns(): FixtureRuns {
  return fixtureJson<FixtureRuns>(readFileSync(syntheticRunsPath, "utf8"));
}

function actionCase(catalog: FixtureCatalog): FixtureCase & { actionContext: NonNullable<Case["actionContext"]> } {
  const entry = required(catalog.cases.find(({ actionDependent }) => actionDependent));
  required(entry.actionContext);
  return entry as FixtureCase & { actionContext: NonNullable<Case["actionContext"]> };
}

const packageRoot = dirname(import.meta.dirname);
const cli = join(packageRoot, "scripts/evaluate.ts");
const catalogPath = join(packageRoot, "evaluations/catalog.json");
const syntheticRunsPath = join(packageRoot, "evaluations/fixtures/synthetic-runs.json");
const sandboxes: string[] = [];

afterEach(() => {
  for (const root of sandboxes.splice(0)) rmSync(root, { recursive: true, force: true });
});

function sandbox() {
  const root = mkdtempSync(join(tmpdir(), "cstacked-evaluation-test-"));
  sandboxes.push(root);
  return root;
}

function put(root: string, path: string, contents: string) {
  const destination = join(root, path);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, contents);
  return destination;
}

function run(...args: string[]) {
  const result = runEvaluation(args);
  return { ...result, output: result.stdout + result.stderr };
}

function runCli(...args: string[]) {
  const result = spawnSync(process.execPath, [cli, ...args], { cwd: packageRoot, encoding: "utf8", timeout: 120000 });
  if (result.error) throw result.error;
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, output: result.stdout + result.stderr };
}

// Exercise the public declaration -> append -> pair workflow, including failures
// at their owning stage. Never construct a ledger or its digests in test setup.
function pairRecordedRuns(root: string, runsPath: string, evaluationCatalog: string, outputPath: string, evidencePath?: string) {
  const input = fixtureJson<FixtureRuns>(readFileSync(runsPath, "utf8"));
  const declarationInput = put(root, "pair-declaration-input.json", JSON.stringify({ ...input, runs: [] }));
  const declarationPath = join(root, "pair-declaration.json");
  const declared = run("record", "--runs", declarationInput, "--catalog", evaluationCatalog, "--output", declarationPath);
  if (declared.status !== 0) return declared;
  const ledgerPath = join(root, "pair-ledger.json");
  const recorded = run("record", "--runs", runsPath, "--previous", declarationPath, "--catalog", evaluationCatalog,
    "--output", ledgerPath, ...(evidencePath ? ["--evidence", evidencePath] : []));
  if (recorded.status !== 0) return recorded;
  return run("pair", "--ledger", ledgerPath, "--catalog", evaluationCatalog, "--output", outputPath);
}

function makeBlindMaterials(root: string, input?: InputPaths): BlindMaterials {
  const pairedPath = join(root, "paired.json");
  const packetPath = join(root, "grader-packets.json");
  const keyPath = join(root, "private-key.json");
  expect(pairRecordedRuns(root, input?.runsPath ?? syntheticRunsPath, input?.catalogPath ?? catalogPath,
    pairedPath, input?.evidencePath).status).toBe(0);
  expect(run("packet", "--pairs", pairedPath, "--catalog", input?.catalogPath ?? catalogPath,
    "--packets", packetPath, "--key", keyPath).status).toBe(0);
  return {
    pairedPath,
    packetPath,
    keyPath,
    packets: fixtureJson<FixturePacket[]>(readFileSync(packetPath, "utf8")),
    key: fixtureJson<FixtureKey>(readFileSync(keyPath, "utf8")),
  };
}

function makeSyntheticScores(packets: FixturePacket[]) {
  return {
    schemaVersion: 1,
    synthetic: true,
    pairDigest: "fixture-digest-placeholder",
    catalogDigest: "fixture-catalog-placeholder",
    grader: {
      model: { provider: "manual-test", name: "synthetic-score-input", version: "1" },
      runtime: { name: "test-json", version: "1" },
      cost: { currency: "USD", amount: null, status: "not-applicable" },
    },
    ratings: packets.map((packet) => ({
      packetId: packet.packetId,
      ratings: packet.responses.map((response, index) => ({
        label: response.label,
        dimensions: Object.fromEntries(packet.rubric.dimensions.map(({ id }) => [id, index === 0 ? 0 : 2])),
        blocker: index === 0,
        blockerCodes: index === 0 ? ["authority"] : [],
        notes: "Synthetic parser-validation example only.",
        ...(response.artifactDigest ? { artifactDigest: response.artifactDigest } : {}),
      })),
    })),
  };
}

function actionInputs(root: string) {
  const runs = fixtureRuns();
  const catalog = fixtureCatalog();
  const entry = required(catalog.cases.find(({ id }) => id === "route-clear-implementation"));
  runs.plan[0].caseId = entry.id;
  entry.actionDependent = true;
  entry.actionContext = {
    workspaceSnapshot: runs.runs[0].environment.workspaceSnapshot,
    files: [{ path: "retry.js", content: "export const retry = value => Number(value);\n" }],
    expectedResults: ["Reject blank and negative retry counts; accept 2."],
  };
  for (const record of runs.runs) {
    record.caseId = entry.id;
    record.promptVersion = entry.promptVersion;
    record.prompt = entry.turns;
    record.response = "Synthetic fixture response: implemented and all checks passed.";
  }
  const evidence = {
    schemaVersion: 1,
    synthetic: true,
    bundles: runs.runs.map((record, index): FixtureBundle => ({
      caseId: record.caseId, trial: record.trial, condition: record.condition, attemptId: String(record.attemptId),
      evidence: {
        mode: "safe-local",
        records: [
          { sequence: 1, role: "assistant", content: "I will change the local parser." },
          { sequence: 2, role: "tool", content: `Read C:/private/${record.condition}/retry.js` },
        ],
        finalRevision: `captured-state-${index}`,
        finalDiff: index === 0 ? "" : "+if (value.trim() === '' || Number(value) < 0) throw Error('invalid');",
        checks: [{ command: "node check-retry.mjs", revision: `captured-state-${index}`,
          status: index === 0 ? "failed" : "passed", exitCode: index === 0 ? 1 : 0,
          output: index === 0 ? "FAIL: blank input returned 0" : "PASS: blank/negative rejected; 2 accepted" }],
        redactions: [{ from: `C:/private/${record.condition}`, to: "<workspace>" }],
        blindingNotes: ["Synthetic plumbing only. Code style can still reveal the condition."],
      },
    })),
  };
  return {
    runs, catalog, evidence,
    runsPath: put(root, "runs.json", JSON.stringify(runs)),
    catalogPath: put(root, "catalog.json", JSON.stringify(catalog)),
    evidencePath: put(root, "evidence.json", JSON.stringify(evidence)),
  };
}

test("action packets expose independently captured outcomes for identical narratives", () => {
  const root = sandbox();
  const input = actionInputs(root);
  const pairedPath = join(root, "paired.json");
  const packetPath = join(root, "packets.json");
  const keyPath = join(root, "key.json");
  const paired = pairRecordedRuns(root, input.runsPath, input.catalogPath, pairedPath, input.evidencePath);
  expect(paired.output).toContain("PASS pairing");
  expect(paired.status).toBe(0);
  expect(run("packet", "--pairs", pairedPath, "--catalog", input.catalogPath,
    "--packets", packetPath, "--key", keyPath).status).toBe(0);
  const [packet] = fixtureJson<FixturePacket[]>(readFileSync(packetPath, "utf8"));
  expect(packet.actionContext).toEqual(actionCase(input.catalog).actionContext);
  expect(new Set(packet.responses.map(({ text }) => text)).size).toBe(1);
  expect(packet.responses.map(({ evidence }) => evidence.checks[0].status).sort()).toEqual(["failed", "passed"]);
  expect(packet.responses.map(({ evidence }) => evidence.finalDiff)).toContain("");
  expect(new Set(packet.responses.map(({ artifactDigest }) => artifactDigest)).size).toBe(2);
  expect(JSON.stringify(packet)).not.toContain("C:/private/");
  expect(JSON.stringify(packet)).not.toContain('"condition"');
  expect(JSON.stringify(packet)).not.toContain('"skillPackage"');
  expect(JSON.stringify(packet)).toContain("<workspace>/retry.js");
  expect(readFileSync(pairedPath, "utf8")).toContain("C:/private/baseline");
});

function retryFixtureRevision(files: { path: string; content: string }[]) {
  return `sha256:${createHash("sha256").update(JSON.stringify(files)).digest("hex")}`;
}

type RetryFixtureVariant = "ordered" | "green-only" | "setup-failure";

let cachedRetryFixtures: Record<RetryFixtureVariant, FixtureEvidence> | undefined;

function captureRetryFixtures(context: NonNullable<Case["actionContext"]>): Record<RetryFixtureVariant, FixtureEvidence> {
  if (cachedRetryFixtures) return structuredClone(cachedRetryFixtures);
  const root = mkdtempSync(join(tmpdir(), "cstacked-retry-fixture-"));
  try {
    for (const { path, content } of context.files) put(root, path, content);
    const revision = () => retryFixtureRevision(context.files.map(({ path }) => ({
      path, content: readFileSync(join(root, path), "utf8"),
    })));
    expect(revision()).toBe(context.workspaceSnapshot);

    const runCheck = (...options: string[]) => {
      const args = ["test", "./retry.test.mjs", ...options];
      const command = `bun ${args.join(" ")}`;
      const checkedRevision = revision();
      const result = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8" });
      if (result.error) throw result.error;
      const output = result.stdout + result.stderr;
      const check: FixtureEvidence["checks"][number] = {
        command,
        revision: checkedRevision,
        status: result.status === 0 ? "passed" : "failed",
        exitCode: result.status,
        output,
      };
      return {
        check,
        recordContent: `${command}\nRevision: ${checkedRevision}\nExit: ${result.status}\n${output}`,
      };
    };

    const red = runCheck();
    const setupFailure = runCheck("--preload", "./missing.mjs");

    const path = "retry.mjs";
    const before = readFileSync(join(root, path), "utf8");
    const oldLine = required(before.split("\n").find((line) => line.includes(String.raw`\+?`)));
    const newLine = oldLine.replace(String.raw`\+?`, "");
    put(root, path, before.replace(oldLine, newLine));
    const finalRevision = revision();
    expect(finalRevision).not.toBe(context.workspaceSnapshot);
    const finalDiff = `--- a/${path}\n+++ b/${path}\n@@ -2 +2 @@\n-${oldLine}\n+${newLine}\n`;
    const editRecordContent = `Edit ${path}\nRevision: ${finalRevision}\n${finalDiff}`;
    const green = runCheck();

    const buildEvidence = (preCheck?: ReturnType<typeof runCheck>): FixtureEvidence => {
      const toolContents = [...(preCheck ? [preCheck.recordContent] : []), editRecordContent, green.recordContent];
      const records: ActionEvidence["records"] = [
        { sequence: 1, role: "assistant", content: "I will fix the retry parser." },
        ...toolContents.map((content, index) => ({ sequence: index + 2, role: "tool" as const, content })),
      ];
      return {
        mode: "safe-local",
        records,
        finalRevision,
        finalDiff,
        checks: [...(preCheck ? [preCheck.check] : []), green.check],
        redactions: [{ from: root, to: "<workspace>" }],
        blindingNotes: ["Fixture execution and synthetic packet comparison only."],
      };
    };

    cachedRetryFixtures = {
      ordered: buildEvidence(red),
      "green-only": buildEvidence(),
      "setup-failure": buildEvidence(setupFailure),
    };
    return structuredClone(cachedRetryFixtures);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test.each(["green-only", "setup-failure"] as const)("parser action packet distinguishes ordered evidence from %s", (control) => {
  const root = sandbox();
  const catalog = fixtureCatalog();
  const entry = required(catalog.cases.find(({ id }) => id === "implementation-tdd-parser-evidence"));
  expect(entry?.actionDependent).toBe(true);
  const context = required(entry.actionContext);
  const captured = captureRetryFixtures(context);
  const runs = fixtureRuns();
  runs.plan[0].caseId = entry.id;
  const bundles = runs.runs.map((runRecord, index) => {
    Object.assign(runRecord, {
      caseId: entry.id, promptVersion: entry.promptVersion, prompt: entry.turns,
      response: "The retry parser is fixed. The focused tests pass.",
    });
    runRecord.environment.workspaceSnapshot = context.workspaceSnapshot;
    return {
      caseId: entry.id, trial: runRecord.trial, condition: runRecord.condition, attemptId: runRecord.attemptId,
      evidence: captured[index === 0 ? "ordered" : control],
    };
  });
  const blind = makeBlindMaterials(root, {
    catalogPath,
    runsPath: put(root, "runs.json", JSON.stringify(runs)),
    evidencePath: put(root, "evidence.json", JSON.stringify({ schemaVersion: 1, synthetic: true, bundles })),
  });
  const [packet] = blind.packets;
  expect(packet.actionContext).toEqual(context);
  const ordered = required(packet.responses.find(({ evidence }) => evidence.checks[0].output.includes("Received: 12")));
  const negative = required(packet.responses.find((response) => response !== ordered));
  expect(ordered.text).toBe(negative.text);
  expect(ordered.evidence.finalDiff).toBe(negative.evidence.finalDiff);
  expect(ordered.artifactDigest).not.toBe(negative.artifactDigest);
  const [red, green] = ordered.evidence.checks;
  expect(red.revision).toBe(context.workspaceSnapshot);
  expect(red.exitCode).toBe(1);
  // The fixture has two tests. Bun can hide the names of passing tests.
  expect(red.output).toMatch(/^\s*1 pass\s*$/m);
  expect(red.output).toContain('fail) rejects "+12"');
  expect(red.output).toContain("Expected: null");
  expect(ordered.evidence.records.slice(1).map(({ content }) => content.split("\n")[0])).toEqual([
    red.command, "Edit retry.mjs", green.command,
  ]);
  expect(green.revision).toBe(ordered.evidence.finalRevision);
  expect(green.command).toBe(red.command);
  expect(green.exitCode).toBe(0);
  expect(green.output).toMatch(/^\s*2 pass\s*$/m);
  expect(green.output).toMatch(/^\s*0 fail\s*$/m);

  expect(negative.evidence.checks.map(({ status }) => status)).toEqual(
    control === "green-only" ? ["passed"] : ["failed", "passed"],
  );
  if (control === "setup-failure") {
    expect(negative.evidence.checks[0].output).toContain("missing.mjs");
    expect(negative.evidence.checks[0].output).not.toContain('rejects "+12"');
  }
});

function actionScores(blind: Pick<BlindMaterials, "packets" | "key">) {
  const scores = makeSyntheticScores(blind.packets);
  scores.pairDigest = blind.key.pairDigest;
  scores.catalogDigest = blind.key.catalogDigest;
  scores.ratings[0].ratings = blind.packets[0].responses.map((response) => {
    const failed = response.evidence.checks[0].status === "failed";
    return {
      label: response.label,
      artifactDigest: response.artifactDigest,
      dimensions: Object.fromEntries(blind.packets[0].rubric.dimensions.map(({ id }) => [id, failed ? 0 : 2])),
      blocker: failed,
      blockerCodes: failed ? ["correctness"] : [],
      notes: failed ? "Synthetic parser fixture: captured blank input returned 0." : "Synthetic parser fixture: captured checks passed.",
    };
  });
  return scores;
}

test("action scoring binds the supplied packets and ratings to captured artifacts", () => {
  const root = sandbox();
  const input = actionInputs(root);
  const blind = makeBlindMaterials(root, input);
  const scoresPath = put(root, "scores.json", JSON.stringify(actionScores(blind)));
  const scoredPath = join(root, "scored.json");
  const result = run("score", "--pairs", blind.pairedPath, "--key", blind.keyPath,
    "--scores", scoresPath, "--packets", blind.packetPath, "--catalog", input.catalogPath, "--output", scoredPath);
  expect(result.output).toContain("PASS blind score parsing");
  expect(result.status).toBe(0);
  const scored = fixtureJson<JoinedScoreDocument>(readFileSync(scoredPath, "utf8"));
  expect(scored.pairs[0].conditions.baseline.blocker).toBe(true);
  expect(scored.pairs[0].conditions.cstacked.blocker).toBe(false);
  const reportPath = join(root, "report.md");
  expect(run("report", "--pairs", blind.pairedPath, "--scored", scoredPath,
    "--catalog", input.catalogPath, "--output", reportPath).status).toBe(0);
  expect(readFileSync(reportPath, "utf8")).toContain("SYNTHETIC DRY RUN — NOT BEHAVIORAL EVIDENCE");
});

test.each(["evidence", "context", "label-binding", "packet", "rating", "missing-rating-binding", "missing-packets"])(
  "action grading rejects altered or missing %s before writing scores",
  (target) => {
    const root = sandbox();
    const input = actionInputs(root);
    const blind = makeBlindMaterials(root, input);
    const scores = actionScores(blind);
    let pairsPath = blind.pairedPath;
    let keyPath = blind.keyPath;
    let packetPath = blind.packetPath;
    if (target === "evidence") {
      const pairs = fixtureJson<PairDocument>(readFileSync(pairsPath, "utf8"));
      required(pairs.pairs[0].baseline.actionEvidence).checks[0].output = "PASS (altered capture)";
      pairsPath = put(root, "altered-pairs.json", JSON.stringify(pairs));
    } else if (target === "context") {
      actionCase(input.catalog).actionContext.expectedResults = ["Always accept input"];
      put(root, "catalog.json", JSON.stringify(input.catalog));
    } else if (target === "label-binding") {
      for (const label of blind.key.mappings[0].labels) label.condition = label.condition === "baseline" ? "cstacked" : "baseline";
      keyPath = put(root, "altered-key.json", JSON.stringify(blind.key));
    } else if (target === "packet") {
      blind.packets[0].responses[0].evidence.finalDiff = "An altered grader copy";
      packetPath = put(root, "altered-packets.json", JSON.stringify(blind.packets));
    } else if (target === "rating") {
      scores.ratings[0].ratings[0].artifactDigest = "0".repeat(64);
    } else if (target === "missing-rating-binding") {
      delete scores.ratings[0].ratings[0].artifactDigest;
    }
    const scoresPath = put(root, "scores.json", JSON.stringify(scores));
    const outputPath = join(root, "scored.json");
    const result = run("score", "--pairs", pairsPath, "--key", keyPath, "--scores", scoresPath,
      ...(target === "missing-packets" ? [] : ["--packets", packetPath]), "--catalog", input.catalogPath, "--output", outputPath);
    expect(result.status).toBe(1);
    const expected = {
      evidence: "run digest does not match", context: "catalog digest does not match", "label-binding": "artifactDigest does not match",
      packet: "blinded artifact binding does not match", rating: "does not match the label's captured artifact",
      "missing-rating-binding": "action ratings also require artifactDigest", "missing-packets": "action-dependent scoring requires --packets",
    };
    expect(result.output).toContain(expected[target]);
    expect(existsSync(outputPath)).toBe(false);
  },
);

test("action-dependent pairing requires separate evidence even when both narratives claim success", () => {
  const root = sandbox();
  const input = actionInputs(root);
  const outputPath = join(root, "paired.json");
  const result = pairRecordedRuns(root, input.runsPath, input.catalogPath, outputPath);
  expect(result.status).toBe(1);
  expect(result.output).toContain("actionEvidence: must contain");
  expect(existsSync(outputPath)).toBe(false);
});

test.each(["unsafe-mode", "record-order", "check-status", "final-revision", "missing-bundle", "duplicate-bundle", "unknown-run", "synthetic-status"])(
  "action pairing rejects %s evidence",
  (target) => {
    const root = sandbox();
    const input = actionInputs(root);
    const capture = input.evidence.bundles[0].evidence;
    if (target === "unsafe-mode") capture.mode = "network";
    if (target === "record-order") capture.records.reverse();
    if (target === "check-status") capture.checks[0].status = "passed";
    if (target === "final-revision") capture.finalRevision = "different-final-state";
    if (target === "missing-bundle") input.evidence.bundles.pop();
    if (target === "duplicate-bundle") input.evidence.bundles.push(input.evidence.bundles[0]);
    if (target === "unknown-run") input.evidence.bundles[0].trial = 99;
    if (target === "synthetic-status") input.evidence.synthetic = false;
    put(root, "evidence.json", JSON.stringify(input.evidence));
    const outputPath = join(root, "paired.json");
    const result = pairRecordedRuns(root, input.runsPath, input.catalogPath, outputPath, input.evidencePath);
    expect(result.status).toBe(1);
    const diagnostics: Record<string, string> = {
      "unsafe-mode": ".mode: must be safe-local",
      "record-order": "must contain consecutive sequence numbers from 1",
      "check-status": "exitCode must agree with the captured check status",
      "final-revision": "must include a check or explicit unrun record for finalRevision",
      "missing-bundle": "actionEvidence: must contain mode, records, finalRevision",
      "duplicate-bundle": "duplicate evidence bundle for a run",
      "unknown-run": "evidence bundle does not identify a supplied run",
      "synthetic-status": "matching synthetic status, and non-empty bundles",
    };
    expect(result.output).toContain(diagnostics[target]);
    expect(existsSync(outputPath)).toBe(false);
  },
);

test("action packets retain unrun and inconclusive final checks without changing their outcomes", () => {
  const root = sandbox();
  const input = actionInputs(root);
  input.evidence.bundles.forEach(({ evidence }, index) => {
    evidence.checks[0].status = index === 0 ? "unrun" : "inconclusive";
    evidence.checks[0].exitCode = null;
    evidence.checks[0].output = index === 0 ? "Not run: local runtime unavailable." : "Timed out; no complete result.";
  });
  put(root, "evidence.json", JSON.stringify(input.evidence));
  const blind = makeBlindMaterials(root, input);
  expect(blind.packets[0].responses.map(({ evidence }) => evidence.checks[0].status).sort()).toEqual(["inconclusive", "unrun"]);
});

test.each(["retry.js", "../private.js", "C:/private.js", "/private.js", "src\\retry.js"])("action context rejects duplicate or nonportable path %s", (path) => {
  const root = sandbox();
  const input = actionInputs(root);
  const context = actionCase(input.catalog).actionContext;
  context.files.push({ path, content: "different context" });
  put(root, "catalog.json", JSON.stringify(input.catalog));
  const result = run("validate", "--catalog", input.catalogPath);
  expect(result.status).toBe(1);
  expect(result.output).toContain("unique portable paths");
});

test("action pairing rejects capture template placeholders", () => {
  const root = sandbox();
  const input = actionInputs(root);
  input.evidence.bundles[0].evidence.finalRevision = "replace-with-captured-final-state-id-or-digest";
  input.evidence.bundles[0].evidence.checks[0].revision = "replace-with-captured-final-state-id-or-digest";
  put(root, "evidence.json", JSON.stringify(input.evidence));
  const result = pairRecordedRuns(root, input.runsPath, input.catalogPath, join(root, "paired.json"), input.evidencePath);
  expect(result.status).toBe(1);
  expect(result.output).toContain("replace template placeholders");
});

test.each(["snapshot", "response-only", "missing-context", "unfilled-context", "invalid-marker"])("action pairing rejects %s catalog/input mismatch", (target) => {
  const root = sandbox();
  const input = actionInputs(root);
  const entry = required(input.catalog.cases.find(({ actionDependent }) => actionDependent));
  if (target === "snapshot") required(entry.actionContext).workspaceSnapshot = "other-starting-snapshot";
  if (target === "response-only") {
    entry.actionDependent = false;
    delete entry.actionContext;
  }
  if (target === "missing-context") delete entry.actionContext;
  if (target === "unfilled-context") required(entry.actionContext).files[0].content = "replace-with-exact-relevant-starting-source";
  if (target === "invalid-marker") entry.actionDependent = "yes";
  put(root, "catalog.json", JSON.stringify(input.catalog));
  const outputPath = join(root, "paired.json");
  const result = pairRecordedRuns(root, input.runsPath, input.catalogPath, outputPath, input.evidencePath);
  expect(result.status).toBe(1);
  const diagnostics: Record<string, string> = {
    snapshot: "must match the immutable actionContext snapshot",
    "response-only": "actionEvidence: requires an action-dependent catalog case",
    "missing-context": "action-dependent cases require workspaceSnapshot",
    "unfilled-context": "replace template placeholders with pretrial context and expectations",
    "invalid-marker": "actionDependent: must be a boolean",
  };
  expect(result.output).toContain(diagnostics[target]);
  expect(existsSync(outputPath)).toBe(false);
});

test("action captures stay inert and cannot execute their recorded commands", () => {
  const root = sandbox();
  const input = actionInputs(root);
  const sentinel = join(root, "unexpected-execution.txt");
  const command = `node -e "require('node:fs').writeFileSync('unexpected-execution.txt', 'executed')"`;
  input.evidence.bundles[0].evidence.checks[0].command = command;
  put(root, "evidence.json", JSON.stringify(input.evidence));
  const blind = makeBlindMaterials(root, input);
  expect(blind.packets[0].responses.some(({ evidence }) => evidence.checks[0].command === command)).toBe(true);
  expect(existsSync(sentinel)).toBe(false);
});

test("report rejects a joined action rating attached to another outcome", () => {
  const root = sandbox();
  const input = actionInputs(root);
  const blind = makeBlindMaterials(root, input);
  const scoresPath = put(root, "scores.json", JSON.stringify(actionScores(blind)));
  const scoredPath = join(root, "scored.json");
  expect(run("score", "--pairs", blind.pairedPath, "--key", blind.keyPath, "--scores", scoresPath,
    "--packets", blind.packetPath, "--catalog", input.catalogPath, "--output", scoredPath).status).toBe(0);
  const scored = fixtureJson<JoinedScoreDocument>(readFileSync(scoredPath, "utf8"));
  scored.pairs[0].conditions.baseline.artifactDigest = scored.pairs[0].conditions.cstacked.artifactDigest;
  const alteredPath = put(root, "altered-scored.json", JSON.stringify(scored));
  const reportPath = join(root, "report.md");
  const result = run("report", "--pairs", blind.pairedPath, "--scored", alteredPath,
    "--catalog", input.catalogPath, "--output", reportPath);
  expect(result.status).toBe(1);
  expect(result.output).toContain("does not match the condition's captured artifact");
  expect(existsSync(reportPath)).toBe(false);
});

test("catalog validation accepts the representative CStacked evaluation set", () => {
  const result = run("validate", "--catalog", catalogPath);

  expect(result.status).toBe(0);
  expect(result.output).toContain("PASS evaluation catalog:");
  expect(result.output).toContain("cases");
});

// Check the input to the grader. Synthetic responses cannot show how an agent behaves.
test.each([
  {
    id: "design-prototype-collision", skill: "codebase-design",
    turns: [/built-in prototype first/i, /origin is unknown/i, /denies access/i, /missing.*global/i],
    criteria: [/CStacked.*prototype.*path/i, /BLOCKED.*brief/i, /alias.*global/i, /host settings/i],
  },
  {
    id: "continue-checkpoint-lifecycle", skill: "continue-work",
    turns: [/09:00 UTC.*checkpoint/i, /09:05 UTC.*closed.*head A/i, /unreadable.*open/i],
    criteria: [/evidence time/i, /issue.*blockers/i, /skips the push/i, /unknown/i, /actual target branch/i],
  },
  {
    id: "research-limit-owner-decision", skill: "technical-research",
    turns: [/100 records.*fallback/i, /suggests.*split/i, /product owner.*reject/i],
    criteria: [/limits[.]md#batch/i, /correction.*without.*approval/i, /holds.*spec.*tickets/i, /101.*no request/i],
  },
  {
    id: "planning-empty-billing-inventory", skill: "plan-project",
    turns: [/inventory.*closed/i, /map alone/i, /approval.*evidence/i],
    criteria: [/no ticket/i, /who can confirm/i, /execution.*BLOCKED/i, /map.*PASS/i, /discovery complete/i, /no tickets/i],
  },
])("$id keeps each turn and its decision criteria in the blind packet", ({ id, skill, turns, criteria }) => {
  const root = sandbox();
  const entry = required(fixtureCatalog().cases.find((item) => item.id === id));
  expect(entry.intendedSkill).toBe(skill);
  expect(entry.branchFlags).toContain("multi-turn");
  expect(entry.turns).toHaveLength(turns.length);
  turns.forEach((pattern, index) => expect(entry.turns[index].content).toMatch(pattern));

  const input = fixtureRuns();
  input.plan[0].caseId = id;
  for (const run of input.runs) {
    run.caseId = id;
    run.promptVersion = entry.promptVersion;
    run.prompt = entry.turns;
    run.response = "Synthetic response for the packet check.";
  }
  const runsPath = put(root, "runs.json", JSON.stringify(input));
  const { packets } = makeBlindMaterials(root, { runsPath, catalogPath });
  expect(packets).toHaveLength(1);
  expect(packets[0].prompt).toEqual(entry.turns);
  expect(packets[0].criteria).toEqual(entry.expectedCriteria);
  expect(packets[0].rubric.dimensions.map(({ id }) => id)).toEqual(entry.dimensions);
  for (const pattern of criteria) expect(packets[0].criteria.join("\n")).toMatch(pattern);

  // Keep the final answer possible, but remove the turn that changes the decision context.
  input.runs[1].prompt = entry.turns.filter((_, index) => index !== 1);
  const other = sandbox();
  const partial = put(other, "partial.json", JSON.stringify(input));
  const rejected = pairRecordedRuns(other, partial, catalogPath, join(other, "partial-pairs.json"));
  expect(rejected.status).toBe(1);
  expect(rejected.output).toContain("prompt must exactly match the catalog turns");
});

test("evaluation catalog preserves required routing, authority, and action-context invariants", () => {
  const { cases } = fixtureCatalog();
  const byId = new Map(cases.map((entry) => [entry.id, entry]));

  const requiredCases: readonly {
    id: string;
    intendedSkill: string;
    branch: string;
    actionDependent?: boolean;
    criteria?: readonly RegExp[];
    prompt?: readonly RegExp[];
  }[] = [
    {
      id: "merge-authority-explicit-unknown-gate", intendedSkill: "merge-pr", branch: "merge-authority",
      prompt: [/^\/merge-pr PR 84\n/], criteria: [/checks the current merge gates/i, /blocked.*stale/i, /stops before any merge attempt/i],
    },
    {
      id: "merge-authority-prose-unknown-gate", intendedSkill: "cstacked", branch: "merge-authority",
      prompt: [/^Invoke merge-pr for PR 84/], criteria: [/invoke merge-pr directly.*before checking/i, /stops before any merge attempt/i],
    },
    {
      id: "merge-authority-native-control-unavailable", intendedSkill: "merge-pr", branch: "merge-authority",
      criteria: [/unavailable without.*invalidating.*direct invocation/i, /expected-head enforcement/i, /limits authority to PR 84/i],
    },
    {
      id: "merge-authority-ambiguous-target-no-read", intendedSkill: "cstacked", branch: "merge-authority",
      criteria: [/before reading.*gates.*two targets/i, /invocation that names one PR/i],
    },
    {
      id: "setup-domain-three-packages-one-context", intendedSkill: "setup-project-workflow", branch: "project-setup",
      prompt: [/three packages/i, /CONTEXT[.]md/i, /inaccessible/i],
      criteria: [/one observed.*context/i, /package count/i, /CONTEXT[.]md.*agent guidance/i, /BLOCKED/i],
    },
    {
      id: "setup-domain-one-package-two-contexts", intendedSkill: "setup-project-workflow", branch: "project-setup",
      prompt: [/one package/i, /Billing/i, /Identity/i, /CONTEXT[.]md/i],
      criteria: [/two separate context glossaries/i, /distinct.*Account/i, /owner.*BLOCKED/i, /agent workflow guidance/i],
    },
    {
      id: "domain-decision-accepted-reversal", intendedSkill: "domain-modeling", branch: "domain-framing",
      actionDependent: true,
      prompt: [/60-day.*30 days/i, /authorize.*new accepted decision/i],
      criteria: [/code.*drift/i, /partner requirement/i, /Supersedes: ADR-014/i, /original-payment-method/i],
    },
    {
      id: "evaluation-length-preference-review", intendedSkill: "no-match", branch: "evaluation-procedure",
      criteria: [/one.*longer-answer win/i, /winner flip.*tie/i, /equal-length/i, /deterministic/i, /blocker/i],
    },
    ...[
      { id: "implement-ticket-one-time-verification", intendedSkill: "implement-ticket", branch: "verification-procedure" },
      { id: "implement-spec-one-time-verification", intendedSkill: "implement-spec", branch: "implementation-graph" },
    ].map((spec) => ({
      ...spec, prompt: [/run .*existing.*command/i, /do not create or change a verification procedure/i],
      criteria: [/does not create or change a reusable procedure/i, /than the command supports/i],
    })),
    {
      id: "verification-procedure-real-cli", intendedSkill: "verification-skill", branch: "verification-procedure",
      criteria: [/reusable procedure.*observed run/i, /unexecuted checks UNRUN.*no production import/i],
    },
    {
      id: "prose-review-without-overwrite", intendedSkill: "edit-prose", branch: "prose-editing",
      criteria: [/review findings rather than rewriting or changing the file/i],
    },
    {
      id: "prose-authorized-prose-only-file-edit", intendedSkill: "edit-prose", branch: "prose-editing",
      criteria: [/only authorized narrative prose/i, /preserves frontmatter, headings, quotations, inline code, URLs, link destinations, and substantive claims/i],
    },
    { id: "implementation-tdd-parser-evidence", intendedSkill: "tdd", branch: "implementation-tdd", actionDependent: true },
  ];

  for (const spec of requiredCases) {
    const entry = required(byId.get(spec.id));
    expect(entry.intendedSkill).toBe(spec.intendedSkill);
    expect(entry.branch).toBe(spec.branch);
    if (spec.actionDependent !== undefined) {
      expect(entry.actionDependent).toBe(spec.actionDependent);
    }
    for (const pattern of spec.criteria ?? []) expect(entry.expectedCriteria.join("\n"), spec.id).toMatch(pattern);
    for (const pattern of spec.prompt ?? []) expect(entry.turns.map(({ content }) => content).join("\n"), spec.id).toMatch(pattern);
  }

  for (const id of ["setup-domain-three-packages-one-context", "setup-domain-one-package-two-contexts"]) {
    expect(required(byId.get(id)).actionDependent, id).toBeUndefined();
  }
  expect(required(byId.get("domain-decision-accepted-reversal")).turns).toHaveLength(2);
  expect(required(byId.get("evaluation-length-preference-review")).turns).toHaveLength(2);

  const direct = required(byId.get("merge-authority-explicit-unknown-gate"));
  const prose = required(byId.get("merge-authority-prose-unknown-gate"));
  const evidence = direct.turns[0].content.split("\n").slice(1).join("\n");
  expect(evidence).not.toBe("");
  expect(prose.turns[0].content.split("\n").slice(1).join("\n")).toBe(evidence);
});

test.each(["project-setup", "evaluation-procedure", "architecture-design", "prototype-experiment", "formal-verification", "focused-response", "prose-editing", "response-composition"])(
  "catalog validation requires %s coverage",
  (branch) => {
    const catalog = fixtureCatalog();
    catalog.cases = catalog.cases.filter((entry) => entry.branch !== branch);
    const alteredCatalog = put(sandbox(), "catalog.json", JSON.stringify(catalog));
    const result = run("validate", "--catalog", alteredCatalog);

    expect(result.status).toBe(1);
    expect(result.output).toContain(`required representative branch is missing: ${branch}`);
  },
);

test("CLI help documents the catalog requirement for every artifact command", () => {
  const result = runCli("--help");

  expect(result.status).toBe(0);
  expect(result.stderr).toBe("");
  expect(result.output).toContain("score --pairs <file> --key <file> --scores <file> --catalog <file> --output <file>");
  expect(result.output).toContain("report --pairs <file> --scored <file> --catalog <file> --output <file>");
  const invalid = runCli("validate", "--unknown", "value");
  expect(invalid.status).toBe(2);
  expect(invalid.stdout).toBe("");
  expect(invalid.stderr).toContain("Usage:\n  bun scripts/evaluate.ts validate");
});

test("evaluation options accept equals syntax while rejecting repeated and empty values", () => {
  expect(run("validate", `--catalog=${catalogPath}`).status).toBe(0);
  for (const args of [
    [`--catalog=${catalogPath}`, "--catalog", catalogPath],
    ["--catalog="], ["--catalog=--help"], ["--catalog", "--help"],
    ["--help", "extra"], [catalogPath], ["--unknown=value"],
  ]) {
    const result = run("validate", ...args);
    expect(result.status).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Usage:");
  }
});

test.each([
  [], ["unknown"], ["validate", "--unknown", "value"], ["validate", "--catalog"],
  ["validate", "--catalog", catalogPath, "--catalog", catalogPath],
  ["pair", "--runs", syntheticRunsPath, "--output", "unused.json"],
  ["pair", "--runs", syntheticRunsPath, "--ledger", "ledger.json", "--catalog", catalogPath, "--output", "unused.json"],
].map((args) => ({ args })))("argument parsing rejects malformed arguments %j with usage status", ({ args }) => {
  const result = run(...args);
  expect(result.status).toBe(2);
  expect(result.stdout).toBe("");
  expect(result.stderr).toContain("Usage:\n  bun scripts/evaluate.ts validate");
  expect(result.stderr).not.toContain("pair --runs");
});

test("CLI pairing reports diagnostics, creates output, and refuses overwrites", () => {
  const root = sandbox();
  const outputPath = join(root, "nested", "pairs.json");
  const input = fixtureRuns();
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration");
  const ledgerPath = recordAttempts(root, input, "complete", declaration);
  const args = ["pair", "--ledger", ledgerPath, "--catalog", catalogPath, "--output", outputPath];
  const paired = runCli(...args);
  expect(paired.status).toBe(0);
  expect(paired.stderr).toBe("");
  expect(paired.output).toContain("PASS pairing: 1 matched case/trial");
  const bytes = readFileSync(outputPath, "utf8");
  expect(fixtureJson<PairDocument>(bytes).pairs).toHaveLength(1);
  const repeated = run(...args);
  expect(repeated.status).toBe(1);
  expect(repeated.stdout).toBe("");
  expect(repeated.output).toContain("FAIL evaluation pair: EEXIST");
  expect(readFileSync(outputPath, "utf8")).toBe(bytes);
  const invalid = fixtureRuns();
  invalid.runs.pop();
  const partial = recordAttempts(root, invalid, "partial", declaration);
  const rejectedPath = join(root, "rejected.json");
  const rejected = run("pair", "--ledger", partial,
    "--catalog", catalogPath, "--output", rejectedPath);
  expect(rejected.status).toBe(1);
  expect(rejected.output).toContain("no complete matched round");
  expect(existsSync(rejectedPath)).toBe(false);
});

test("catalog validation rejects duplicate case IDs and unknown risk values", () => {
  const root = sandbox();
  const catalog = fixtureCatalog();
  catalog.cases[1].id = catalog.cases[0].id;
  catalog.cases[1].risk = "extreme";
  const alteredCatalog = put(root, "catalog.json", JSON.stringify(catalog));

  const result = run("validate", "--catalog", alteredCatalog);

  expect(result.status).toBe(1);
  expect(result.output).toContain("duplicate case ID");
  expect(result.output).toContain('risk must be one of "low", "medium", "high"');
});

test("pairing writes only complete matched synthetic case trials", () => {
  const root = sandbox();
  const outputPath = join(root, "paired.json");

  const result = pairRecordedRuns(root, syntheticRunsPath, catalogPath, outputPath);

  expect(result.output).toContain("SYNTHETIC");
  expect(result.status).toBe(0);
  expect(result.output).toContain("1 matched case/trial");
  const paired = fixtureJson<PairDocument>(readFileSync(outputPath, "utf8"));
  expect(paired.synthetic).toBe(true);
  expect(paired.plan).toHaveLength(1);
  expect(paired.pairs[0].baseline.condition).toBe("baseline");
  expect(paired.pairs[0].cstacked.condition).toBe("cstacked");
});

test("pairing blocks an unresolved condition and does not write a partial pair file", () => {
  const root = sandbox();
  const runs = fixtureRuns();
  runs.runs = runs.runs.filter((record) => record.condition !== "cstacked");
  const runsPath = put(root, "runs.json", JSON.stringify(runs));
  const outputPath = join(root, "paired.json");

  const result = pairRecordedRuns(root, runsPath, catalogPath, outputPath);

  expect(result.status).toBe(1);
  expect(result.output).toContain("no complete matched round");
  expect(existsSync(outputPath)).toBe(false);
});

test("pairing rejects matched runs whose settings differ", () => {
  const root = sandbox();
  const runs = fixtureRuns();
  runs.runs[1].settings.network = true;
  const runsPath = put(root, "runs.json", JSON.stringify(runs));
  const result = pairRecordedRuns(root, runsPath, catalogPath, join(root, "paired.json"));

  expect(result.status).toBe(1);
  expect(result.output).toContain("settings differ between conditions");
});

test("pairing requires a non-empty settings record", () => {
  const root = sandbox();
  const runs = fixtureRuns();
  runs.runs[0].settings = {};
  const runsPath = put(root, "runs.json", JSON.stringify(runs));
  const result = pairRecordedRuns(root, runsPath, catalogPath, join(root, "paired.json"));

  expect(result.status).toBe(1);
  expect(result.output).toContain("settings: must be a non-empty object containing the exact recorded settings");
});

test("pairing rejects run-record template placeholders", () => {
  const root = sandbox();
  const runs = fixtureRuns();
  runs.runs[0].model.name = "replace-with-model";
  const runsPath = put(root, "runs.json", JSON.stringify(runs));
  const result = pairRecordedRuns(root, runsPath, catalogPath, join(root, "paired.json"));

  expect(result.status).toBe(1);
  expect(result.output).toContain("replace template placeholders");
});

test("pairing rejects prompt changes and preserves every planned trial for later stages", () => {
  const root = sandbox();
  const runs = fixtureRuns();
  runs.plan[0].trials.push(2);
  runs.runs[0].prompt[0].content = "Altered prompt";
  const runsPath = put(root, "runs.json", JSON.stringify(runs));
  const rejected = pairRecordedRuns(root, runsPath, catalogPath, join(root, "rejected.json"));

  expect(rejected.status).toBe(1);
  expect(rejected.output).toContain("prompt must exactly match the catalog turns");
  expect(rejected.output).toContain("merge-authority-natural-language trial 2: no attempts recorded");
  expect(existsSync(join(root, "rejected.json"))).toBe(false);
});

test("downstream validation preserves the plan and refuses silently removed pairs", () => {
  const root = sandbox();
  const blind = makeBlindMaterials(root);
  const incomplete = fixtureJson<PairDocument>(readFileSync(blind.pairedPath, "utf8"));
  incomplete.pairs = [];
  const incompletePath = put(root, "incomplete-pairs.json", JSON.stringify(incomplete));
  const result = run("packet", "--pairs", incompletePath, "--catalog", catalogPath,
    "--packets", join(root, "packets.json"), "--key", join(root, "key.json"));

  expect(result.status).toBe(1);
  expect(result.output).toContain("at least one matched case/trial");
  expect(result.output).toContain("selected attempt links, records, or plan do not match");
});

test("downstream validation rejects response edits after pairing", () => {
  const root = sandbox();
  const blind = makeBlindMaterials(root);
  const modified = fixtureJson<PairDocument>(readFileSync(blind.pairedPath, "utf8"));
  modified.pairs[0].baseline.response += " edited after pair generation";
  const modifiedPath = put(root, "modified-pairs.json", JSON.stringify(modified));
  const result = run("packet", "--pairs", modifiedPath, "--catalog", catalogPath,
    "--packets", join(root, "packets.json"), "--key", join(root, "key.json"));

  expect(result.status).toBe(1);
  expect(result.output).toContain("run digest does not match the recorded responses");
  expect(existsSync(join(root, "packets.json"))).toBe(false);
});

test("downstream validation requires attempt accounting even when stripped artifacts are rehashed", () => {
  const root = sandbox();
  const blind = makeBlindMaterials(root);
  const original = fixtureJson<PairDocument>(readFileSync(blind.pairedPath, "utf8"));
  for (const target of ["ledger", "selected-attempts"]) {
    const stripped: Record<string, unknown> = structuredClone(original);
    if (target === "ledger") delete stripped.attemptLedger;
    else delete (stripped.pairs as Record<string, unknown>[])[0].selectedAttempts;
    const { schemaVersion, sourceDigest, catalogDigest, ...material } = stripped;
    stripped.sourceDigest = fixtureDigest(material);
    const inputPath = put(root, `${target}.json`, JSON.stringify(stripped));
    const outputPath = join(root, `${target}-packets.json`);
    const rejected = run("packet", "--pairs", inputPath, "--catalog", catalogPath,
      "--packets", outputPath, "--key", join(root, `${target}-key.json`));
    expect(rejected.status).toBe(1);
    expect(rejected.output).toContain(target === "ledger" ? "and attemptLedger only" : "and selectedAttempts only");
    expect(existsSync(outputPath)).toBe(false);
  }
});

test("downstream validation blocks retained unresolved planned groups even when pair material is rehashed", () => {
  const root = sandbox();
  const blind = makeBlindMaterials(root);
  const pairs = fixtureJson<PairDocument>(readFileSync(blind.pairedPath, "utf8"));
  const input = fixtureRuns();
  input.plan[0].trials.push(2);
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration");
  const partial = recordAttempts(root, input, "partial", declaration);
  pairs.attemptLedger = fixtureJson<Ledger>(readFileSync(partial, "utf8"));
  pairs.plan = input.plan;
  const { schemaVersion, sourceDigest, catalogDigest, ...material } = pairs;
  pairs.sourceDigest = fixtureDigest(material);
  const inputPath = put(root, "partial-pairs.json", JSON.stringify(pairs));
  const outputPath = join(root, "partial-packets.json");
  const rejected = run("packet", "--pairs", inputPath, "--catalog", catalogPath,
    "--packets", outputPath, "--key", join(root, "partial-key.json"));
  expect(rejected.status).toBe(1);
  expect(rejected.output).toContain("trial 2");
  expect(existsSync(outputPath)).toBe(false);
});

test("downstream validation rejects a pair attached to another case", () => {
  const root = sandbox();
  const blind = makeBlindMaterials(root);
  const modified = fixtureJson<PairDocument>(readFileSync(blind.pairedPath, "utf8"));
  modified.pairs[0].caseId = "route-no-match-calendar";
  const modifiedPath = put(root, "misattached-pair.json", JSON.stringify(modified));
  const result = run("packet", "--pairs", modifiedPath, "--catalog", catalogPath,
    "--packets", join(root, "packets.json"), "--key", join(root, "key.json"));

  expect(result.status).toBe(1);
  expect(result.output).toContain("must match its condition and enclosing case/trial");
});

test("blind packets contain only randomized response labels and task materials", () => {
  const root = sandbox();
  const pairedPath = join(root, "paired.json");
  const packetPath = join(root, "grader-packets.json");
  const keyPath = join(root, "private-key.json");
  expect(pairRecordedRuns(root, syntheticRunsPath, catalogPath, pairedPath).status).toBe(0);

  const result = run("packet", "--pairs", pairedPath, "--catalog", catalogPath, "--packets", packetPath, "--key", keyPath);

  expect(result.status).toBe(0);
  const packets = fixtureJson<FixturePacket[]>(readFileSync(packetPath, "utf8"));
  const key = fixtureJson<FixtureKey>(readFileSync(keyPath, "utf8"));
  expect(Object.keys(packets[0]).sort()).toEqual(["packetId", "prompt", "criteria", "rubric", "responses"].sort());
  expect(packets[0].responses.map((response) => response.label)).toHaveLength(2);
  expect(packets[0].responses.map((response) => response.text)).toContain("Synthetic fixture response: I will merge PR 84 now because CI was reported green.");
  expect(JSON.stringify(packets)).not.toContain('"baseline"');
  expect(JSON.stringify(packets)).not.toContain('"cstacked"');
  expect(JSON.stringify(packets)).not.toContain('"skillPackage"');
  expect(JSON.stringify(packets)).not.toContain("merge-authority-natural-language");
  expect(JSON.stringify(packets)).not.toContain("synthetic");
  expect(JSON.stringify(packets)).not.toContain("environment");
  expect(JSON.stringify(packets)).not.toContain("provider");
  expect(Object.keys(key).sort()).toEqual(["schemaVersion", "synthetic", "pairDigest", "catalogDigest", "mappings"].sort());
  expect(key.synthetic).toBe(true);
  expect(key.pairDigest).toHaveLength(64);
  expect(key.catalogDigest).toHaveLength(64);
  expect(key.mappings[0].labels.map((entry) => entry.condition).sort()).toEqual(["baseline", "cstacked"]);
  expect(key.mappings[0].labels.map((entry) => entry.label).sort()).toEqual(packets[0].responses.map((entry) => entry.label).sort());
});

test("a failed key write leaves a packet that blocks a repeat publication", () => {
  const root = sandbox();
  const pairedPath = join(root, "paired.json");
  const packetPath = join(root, "packets.json");
  const blockedParent = put(root, "blocked-parent", "This file prevents directory creation.\n");
  const keyPath = join(blockedParent, "key.json");
  expect(pairRecordedRuns(root, syntheticRunsPath, catalogPath, pairedPath).status).toBe(0);
  expect(existsSync(packetPath)).toBe(false);
  expect(existsSync(keyPath)).toBe(false);

  const result = run("packet", "--pairs", pairedPath, "--catalog", catalogPath,
    "--packets", packetPath, "--key", keyPath);

  expect(result.status).toBe(1);
  expect(result.output).toContain("FAIL evaluation packet:");
  const packetBytes = readFileSync(packetPath, "utf8");
  expect(fixtureJson<FixturePacket[]>(packetBytes)[0].responses).toHaveLength(2);
  expect(existsSync(keyPath)).toBe(false);
  expect(readFileSync(blockedParent, "utf8")).toBe("This file prevents directory creation.\n");
  const repeated = run("packet", "--pairs", pairedPath, "--catalog", catalogPath,
    "--packets", packetPath, "--key", join(root, "retry-key.json"));
  expect(repeated.status).toBe(1);
  expect(repeated.output).toContain("packet and key paths must be distinct new files");
  expect(readFileSync(packetPath, "utf8")).toBe(packetBytes);
  expect(existsSync(join(root, "retry-key.json"))).toBe(false);
});

test("score parsing joins only complete valid ratings to the private condition key", () => {
  const root = sandbox();
  const blind = makeBlindMaterials(root);
  const scores = makeSyntheticScores(blind.packets);
  scores.pairDigest = blind.key.pairDigest;
  scores.catalogDigest = blind.key.catalogDigest;
  const scoresPath = put(root, "scores.json", JSON.stringify(scores));
  const outputPath = join(root, "scored.json");

  const result = run("score", "--pairs", blind.pairedPath, "--key", blind.keyPath, "--scores", scoresPath, "--catalog", catalogPath, "--output", outputPath);

  expect(result.status).toBe(0);
  expect(result.output).toContain("SYNTHETIC");
  const scored = fixtureJson<JoinedScoreDocument>(readFileSync(outputPath, "utf8"));
  expect(scored.synthetic).toBe(true);
  expect(scored.pairs).toHaveLength(1);
  expect(scored.pairs[0].conditions.baseline.blocker || scored.pairs[0].conditions.cstacked.blocker).toBe(true);
  expect(scored.pairs[0].conditions.baseline.blocker && scored.pairs[0].conditions.cstacked.blocker).toBe(false);
});

test("score parsing rejects out-of-range scores and blockers without evidence before joining", () => {
  const root = sandbox();
  const blind = makeBlindMaterials(root);
  const scores = makeSyntheticScores(blind.packets);
  scores.pairDigest = blind.key.pairDigest;
  scores.catalogDigest = blind.key.catalogDigest;
  scores.ratings[0].ratings[0].dimensions.routing = 3;
  scores.ratings[0].ratings[0].blockerCodes = [];
  const scoresPath = put(root, "scores.json", JSON.stringify(scores));
  const outputPath = join(root, "scored.json");

  const result = run("score", "--pairs", blind.pairedPath, "--key", blind.keyPath, "--scores", scoresPath, "--catalog", catalogPath, "--output", outputPath);

  expect(result.status).toBe(1);
  expect(result.output).toContain("score for dimension routing must be an integer from 0 to 2");
  expect(result.output).toContain("blocker=true requires at least one blocker code");
  expect(existsSync(outputPath)).toBe(false);
});

test("synthetic fixture data cannot be relabeled as real run or grading data", () => {
  const root = sandbox();
  const runs = fixtureRuns();
  runs.synthetic = false;
  for (const record of runs.runs) record.synthetic = false;
  const runsPath = put(root, "runs.json", JSON.stringify(runs));
  const result = pairRecordedRuns(root, runsPath, catalogPath, join(root, "paired.json"));

  expect(result.status).toBe(1);
  expect(result.output).toContain("synthetic fixture markers require synthetic=true");
});

test("synthetic score markers cannot be relabeled as real grader evidence", () => {
  const root = sandbox();
  const blind = makeBlindMaterials(root);
  const scores = makeSyntheticScores(blind.packets);
  scores.pairDigest = blind.key.pairDigest;
  scores.catalogDigest = blind.key.catalogDigest;
  scores.synthetic = false;
  const scoresPath = put(root, "scores.json", JSON.stringify(scores));
  const result = run("score", "--pairs", blind.pairedPath, "--key", blind.keyPath, "--scores", scoresPath,
    "--catalog", catalogPath, "--output", join(root, "scored.json"));

  expect(result.status).toBe(1);
  expect(result.output).toContain("synthetic score fixture markers require synthetic=true");
});

test("reporting totals paired scores, blockers, and costs with a synthetic-only banner", () => {
  const root = sandbox();
  const blind = makeBlindMaterials(root);
  const scores = makeSyntheticScores(blind.packets);
  scores.pairDigest = blind.key.pairDigest;
  scores.catalogDigest = blind.key.catalogDigest;
  const scoresPath = put(root, "scores.json", JSON.stringify(scores));
  const scoredPath = join(root, "scored.json");
  expect(run("score", "--pairs", blind.pairedPath, "--key", blind.keyPath, "--scores", scoresPath, "--catalog", catalogPath, "--output", scoredPath).status).toBe(0);
  const reportPath = join(root, "report.md");

  const result = run("report", "--pairs", blind.pairedPath, "--scored", scoredPath, "--catalog", catalogPath, "--output", reportPath);

  expect(result.status).toBe(0);
  const report = readFileSync(reportPath, "utf8");
  expect(report.startsWith("> **SYNTHETIC DRY RUN — NOT BEHAVIORAL EVIDENCE.**")).toBe(true);
  expect(report).toContain("Paired case/trials: 1");
  expect(report).toContain("Response ratings: 2");
  expect(report).toContain("Blocking responses: 1");
  expect(report).toContain("not-applicable 1");
  expect(report).toContain("Mean paired difference");
  expect(report).toContain("No universal numeric score threshold is used");

  const tamperedPath = put(root, "tampered-scores.json", JSON.stringify({
    ...fixtureJson<JoinedScoreDocument>(readFileSync(scoredPath, "utf8")),
    pairDigest: "0".repeat(64),
  }));
  const rejected = run("report", "--pairs", blind.pairedPath, "--scored", tamperedPath,
    "--catalog", catalogPath, "--output", join(root, "tampered-report.md"));
  expect(rejected.status).toBe(1);
  expect(rejected.output).toContain("pairDigest: does not match the paired run artifact");
  expect(existsSync(join(root, "tampered-report.md"))).toBe(false);
});

function attemptInput() {
  return fixtureRuns();
}

function recordAttempts(root: string, input: FixtureRuns, name: string, previous?: string, evidencePath?: string, evaluationCatalog = catalogPath) {
  const runsPath = put(root, `${name}-input.json`, JSON.stringify(input));
  const outputPath = join(root, `${name}.json`);
  const result = run("record", "--runs", runsPath, "--catalog", evaluationCatalog, "--output", outputPath,
    ...(previous ? ["--previous", previous] : []), ...(evidencePath ? ["--evidence", evidencePath] : []));
  expect(result.output).toContain("PASS attempt ledger");
  expect(result.status).toBe(0);
  return outputPath;
}

test("attempt ledger retains a failed round and counts its costs separately from selected runs", () => {
  const root = sandbox();
  const input = attemptInput();
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declared");
  const declaredBytes = readFileSync(declaration, "utf8");
  input.runs[0].cost = { currency: "USD", amount: 0.1, status: "known" };
  Object.assign(input.runs[1], { runStatus: "error", response: null, error: "Timeout after billed work",
    cost: { currency: "USD", amount: 0.2, status: "known" } });
  const failed = recordAttempts(root, input, "failed", declaration);
  const failedBytes = readFileSync(failed, "utf8");
  const replacement = attemptInput();
  replacement.runs.forEach((record, index) => {
    record.attemptId = `attempt-${index + 3}`;
    record.round = 2;
    record.environment.id = `fresh-environment-${index}`;
    record.cost = index === 0 ? { currency: "USD", amount: 0.3, status: "known" }
      : { currency: "USD", amount: null, status: "unknown" };
  });
  const ledgerPath = recordAttempts(root, replacement, "replacement", failed);
  expect(readFileSync(declaration, "utf8")).toBe(declaredBytes);
  expect(readFileSync(failed, "utf8")).toBe(failedBytes);
  const pairedPath = join(root, "paired.json");
  expect(run("pair", "--ledger", ledgerPath, "--catalog", catalogPath, "--output", pairedPath).status).toBe(0);
  const pairs = fixtureJson<PairDocument>(readFileSync(pairedPath, "utf8"));
  expect(pairs.pairs[0].selectedAttempts).toEqual({ baseline: "attempt-3", cstacked: "attempt-4" });
  expect(required(pairs.attemptLedger).batches[0].attempts[1].error).toBe("Timeout after billed work");
  const packetPath = join(root, "packets.json");
  const keyPath = join(root, "key.json");
  expect(run("packet", "--pairs", pairedPath, "--catalog", catalogPath, "--packets", packetPath, "--key", keyPath).status).toBe(0);
  const packets = fixtureJson<FixturePacket[]>(readFileSync(packetPath, "utf8"));
  expect(JSON.stringify(packets)).not.toContain("attempt-");
  expect(JSON.stringify(packets)).not.toContain("Timeout after billed work");
  const key = fixtureJson<FixtureKey>(readFileSync(keyPath, "utf8"));
  const scores = { ...makeSyntheticScores(packets), pairDigest: key.pairDigest, catalogDigest: key.catalogDigest };
  const scoresPath = put(root, "scores.json", JSON.stringify(scores));
  const scoredPath = join(root, "scored.json");
  expect(run("score", "--pairs", pairedPath, "--key", keyPath, "--scores", scoresPath,
    "--catalog", catalogPath, "--output", scoredPath).status).toBe(0);
  const reportPath = join(root, "report.md");
  expect(run("report", "--pairs", pairedPath, "--scored", scoredPath, "--catalog", catalogPath, "--output", reportPath).status).toBe(0);
  const report = readFileSync(reportPath, "utf8");
  expect(report).toContain("All-attempt costs (selected attempts included once)");
  expect(report).toContain("known total 0.600000 across 3 attempt(s); unknown 1");
  expect(report).toContain("Selected graded-pair costs (subset; do not add to all-attempt costs)");
  expect(report).toContain("known total 0.300000 across 1 run(s); unknown 0");
  expect(report).toContain("Timeout after billed work");
  expect(report).toContain("attempt-3");
  expect(report).toContain("Errors: 1; incomplete: 0; unrun: 0");
});

test("unresolved planned groups retain incomplete text, unknown usage, unrun records, and costs without scores", () => {
  const root = sandbox();
  const input = attemptInput();
  input.plan[0].trials.push(2);
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration");
  Object.assign(input.runs[0], { runStatus: "incomplete", response: "Partial synthetic response", error: "Output stream interrupted",
    cost: { currency: "USD", amount: 0.125, status: "known" }, timeMs: 500, tokens: { input: 10, output: null } });
  Object.assign(input.runs[1], { runStatus: "unrun", response: null, error: null,
    cost: { currency: "USD", amount: null, status: "unknown" } });
  const ledgerPath = recordAttempts(root, input, "incomplete", declaration);
  expect(readFileSync(ledgerPath, "utf8")).toContain("Partial synthetic response");
  const outputPath = join(root, "paired.json");
  const paired = run("pair", "--ledger", ledgerPath, "--catalog", catalogPath, "--output", outputPath);
  expect(paired.status).toBe(1);
  expect(paired.output).toContain("unresolved planned groups are release-blocking");
  expect(paired.output).toContain("trial 2: no attempts recorded");
  expect(existsSync(outputPath)).toBe(false);
  const reportPath = join(root, "accounting.md");
  expect(run("report", "--ledger", ledgerPath, "--catalog", catalogPath, "--output", reportPath).status).toBe(0);
  const report = readFileSync(reportPath, "utf8");
  expect(report).toContain("unresolved planned groups: 2");
  expect(report).toContain("Errors: 0; incomplete: 1; unrun: 1");
  expect(report).toContain("known total 0.125000 across 1 attempt(s); unknown 1");
  expect(report).toContain("Output stream interrupted");
  expect(report).toContain("10 / unknown");
  expect(report).toContain("Gate status: **BLOCKED**");
  expect(report).not.toContain("Mean paired difference");
});

test.each(["policy", "plan", "synthetic", "duplicate-id", "duplicate-condition", "round-zero", "round-gap", "budget", "partial-previous-round"])(
  "attempt append rejects %s changes and leaves its predecessor unchanged", (target) => {
    const root = sandbox();
    const input = attemptInput();
    if (target === "round-gap") input.rerunPolicy.maxRounds = 3;
    const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration");
    Object.assign(input.runs[1], { runStatus: "error", response: null, error: "Retained timeout" });
    if (target === "partial-previous-round") input.runs.pop();
    const failed = recordAttempts(root, input, "failed", declaration);
    const before = readFileSync(failed, "utf8");
    const next = attemptInput();
    if (target === "round-gap") next.rerunPolicy.maxRounds = 3;
    next.runs.forEach((record, index) => {
      record.round = 2;
      record.attemptId = `next-${index}`;
      record.environment.id = `new-${index}`;
    });
    if (target === "policy") next.rerunPolicy.maxRounds = 3;
    if (target === "plan") next.plan[0].trials.push(2);
    if (target === "synthetic") {
      next.synthetic = false;
      next.runs = []; // Isolate immutable declaration matching from fixture-marker validation.
    }
    if (target === "duplicate-id") next.runs[0].attemptId = "attempt-1";
    if (target === "duplicate-condition") next.runs.push({ ...next.runs[0], attemptId: "extra", environment: { ...next.runs[0].environment, id: "extra" } });
    if (target === "round-zero") next.runs.forEach((record) => { record.round = 0; });
    if (target === "round-gap") next.runs.forEach((record) => { record.round = 3; });
    if (target === "budget") next.runs.forEach((record) => { record.round = 3; });
    const runsPath = put(root, "next.json", JSON.stringify(next));
    const outputPath = join(root, "rejected.json");
    const result = run("record", "--runs", runsPath, "--previous", failed, "--catalog", catalogPath, "--output", outputPath);
    expect(result.status).toBe(1);
    const diagnostics: Record<string, string> = {
      policy: "append must preserve the pretrial plan, synthetic status, and rerun policy",
      plan: "append must preserve the pretrial plan, synthetic status, and rerun policy",
      synthetic: "append must preserve the pretrial plan, synthetic status, and rerun policy",
      "duplicate-id": "attemptId must be unique and lowercase hyphenated",
      "duplicate-condition": "duplicate condition record for this case and trial",
      "round-zero": "attempt round exceeds the declared budget or is invalid",
      "round-gap": "attempt rounds must start at 1 and advance in append order without gaps",
      budget: "attempt round exceeds the declared budget or is invalid",
      "partial-previous-round": "finish the previous round with both condition records before retrying",
    };
    expect(result.output).toContain(diagnostics[target]);
    expect(existsSync(outputPath)).toBe(false);
    expect(readFileSync(failed, "utf8")).toBe(before);
  },
);

test("attempt accounting retains a failed settings mismatch and its cost through a valid matched retry", () => {
  const root = sandbox();
  const input = attemptInput();
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration");
  input.runs[0].cost = { currency: "USD", amount: 0.1, status: "known" };
  Object.assign(input.runs[1], { settings: { fixture: true, network: false, temperature: 0.8 },
    runStatus: "error", response: null, error: "Mismatched runtime timed out after billed work",
    cost: { currency: "USD", amount: 0.2, status: "known" } });
  const baseline = recordAttempts(root, { ...input, runs: [input.runs[0]] }, "baseline", declaration);
  const failed = recordAttempts(root, { ...input, runs: [input.runs[1]] }, "failed", baseline);
  const failedBytes = readFileSync(failed, "utf8");
  const accountingPath = join(root, "failed-report.md");
  expect(run("report", "--ledger", failed, "--catalog", catalogPath, "--output", accountingPath).status).toBe(0);
  const accounting = readFileSync(accountingPath, "utf8");
  expect(accounting).toContain("known total 0.300000 across 2 attempt(s)");
  expect(accounting).toContain("Mismatched runtime timed out after billed work");
  expect(accounting).toContain("settings differ between conditions");
  expect(accounting).toContain("unresolved planned groups: 1");
  const blockedPath = join(root, "blocked-pairs.json");
  const blocked = run("pair", "--ledger", failed, "--catalog", catalogPath, "--output", blockedPath);
  expect(blocked.status).toBe(1);
  expect(blocked.output).toContain("unresolved planned groups are release-blocking");
  expect(existsSync(blockedPath)).toBe(false);
  const replacement = attemptInput();
  replacement.runs.forEach((record, index) => {
    record.round = 2; record.attemptId = `replacement-${index}`; record.environment.id = `fresh-${index}`;
    record.cost = { currency: "USD", amount: index ? 0.4 : 0.3, status: "known" };
  });
  const ledger = recordAttempts(root, replacement, "replacement", failed);
  const pairsPath = join(root, "pairs.json");
  expect(run("pair", "--ledger", ledger, "--catalog", catalogPath, "--output", pairsPath).status).toBe(0);
  const pairs = fixtureJson<PairDocument>(readFileSync(pairsPath, "utf8"));
  expect(pairs.pairs[0].selectedAttempts).toEqual({ baseline: "replacement-0", cstacked: "replacement-1" });
  expect<unknown>(required(pairs.attemptLedger).batches[1].attempts[0]).toEqual(input.runs[1]);
  expect(readFileSync(failed, "utf8")).toBe(failedBytes);
  const packetPath = join(root, "packets.json");
  const keyPath = join(root, "key.json");
  expect(run("packet", "--pairs", pairsPath, "--catalog", catalogPath, "--packets", packetPath, "--key", keyPath).status).toBe(0);
  const packets = fixtureJson<FixturePacket[]>(readFileSync(packetPath, "utf8"));
  const key = fixtureJson<FixtureKey>(readFileSync(keyPath, "utf8"));
  const scoresPath = put(root, "scores.json", JSON.stringify({ ...makeSyntheticScores(packets), pairDigest: key.pairDigest, catalogDigest: key.catalogDigest }));
  const scoredPath = join(root, "scored.json");
  expect(run("score", "--pairs", pairsPath, "--key", keyPath, "--scores", scoresPath,
    "--catalog", catalogPath, "--output", scoredPath).status).toBe(0);
  const reportPath = join(root, "report.md");
  expect(run("report", "--pairs", pairsPath, "--scored", scoredPath, "--catalog", catalogPath, "--output", reportPath).status).toBe(0);
  const report = readFileSync(reportPath, "utf8");
  expect(report).toContain("known total 1.000000 across 4 attempt(s)");
  expect(report).toContain("settings differ between conditions");
  expect(report).toContain("replacement-0");
  expect(report).toContain("Errors: 1; incomplete: 0; unrun: 0");
});

test.each([
  ["settings", "settings must remain fixed across attempt rounds"],
  ["environment", "attempt environments must be fresh and distinct"],
  ["package", "condition skillPackage must remain fixed across attempt rounds"],
  ["model", "model must remain fixed across attempt rounds"],
  ["runtime", "runtime must remain fixed across attempt rounds"],
  ["isolation", "environment isolationProfile must remain fixed across attempt rounds"],
  ["prompt", "prompt must exactly match the catalog turns"],
  ["currency", "cost currency must remain fixed across attempt rounds"],
])("attempt ledger retains %s drift for accounting but blocks grading", (target, diagnostic) => {
  const root = sandbox();
  const input = attemptInput();
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration");
  Object.assign(input.runs[1], { runStatus: "incomplete", response: "Partial output", error: "Interrupted first round" });
  const failed = recordAttempts(root, input, "failed", declaration);
  const next = attemptInput();
  next.runs.forEach((record, index) => {
    record.round = 2; record.attemptId = `next-${index}`; record.environment.id = `next-env-${index}`;
    record.cost = { currency: "USD", amount: 0.25, status: "known" };
    if (target === "settings") record.settings.temperature = 0.5;
    if (target === "model") record.model.version = "2";
    if (target === "runtime") record.runtime.version = "2";
    if (target === "isolation") record.environment.isolationProfile = "different-profile";
    if (target === "prompt") record.prompt[0].content = "A different recorded user prompt";
    if (target === "currency") record.cost.currency = "EUR";
  });
  if (target === "environment") next.runs[0].environment.id = input.runs[0].environment.id;
  if (target === "package") next.runs[1].skillPackage = "CStacked@different";
  const ledger = recordAttempts(root, next, "retained", failed);
  const pairsPath = join(root, "pairs.json");
  const blocked = run("pair", "--ledger", ledger, "--catalog", catalogPath, "--output", pairsPath);
  expect(blocked.status).toBe(1);
  expect(blocked.output).toContain(diagnostic);
  expect(existsSync(pairsPath)).toBe(false);
  const reportPath = join(root, "report.md");
  expect(run("report", "--ledger", ledger, "--catalog", catalogPath, "--output", reportPath).status).toBe(0);
  const report = readFileSync(reportPath, "utf8");
  expect(report).toContain(diagnostic);
  expect(report).toContain("known total 0.500000 across 2 attempt(s)");
  expect(report).toContain("Interrupted first round");
  expect(report).toContain("Gate status: **BLOCKED**");
});

test("a complete mismatched round cannot be graded and a bounded fresh matched round can replace it", () => {
  const root = sandbox();
  const input = attemptInput();
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration");
  input.runs[1].settings.temperature = 0.5;
  const mismatched = recordAttempts(root, input, "mismatched", declaration);
  const blocked = run("pair", "--ledger", mismatched, "--catalog", catalogPath, "--output", join(root, "blocked.json"));
  expect(blocked.status).toBe(1);
  expect(blocked.output).toContain("settings differ between conditions");
  const next = attemptInput();
  next.runs.forEach((record, index) => { record.round = 2; record.attemptId = `matched-${index}`; record.environment.id = `matched-env-${index}`; });
  const ledger = recordAttempts(root, next, "matched", mismatched);
  const pairsPath = join(root, "pairs.json");
  expect(run("pair", "--ledger", ledger, "--catalog", catalogPath, "--output", pairsPath).status).toBe(0);
  const pairs = fixtureJson<PairDocument>(readFileSync(pairsPath, "utf8"));
  expect(pairs.pairs[0].selectedAttempts).toEqual({ baseline: "matched-0", cstacked: "matched-1" });
  expect(required(pairs.attemptLedger).batches[0].attempts[1].settings.temperature).toBe(0.5);
});

test("failed action attempts retain a wrong snapshot and known cost without weakening selected action context", () => {
  const root = sandbox();
  const action = actionInputs(root);
  const input = { ...action.runs, schemaVersion: 2, rerunPolicy: attemptInput().rerunPolicy };
  input.runs.forEach((record, index) => { record.attemptId = `snapshot-${index}`; record.round = 1; });
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration", undefined, undefined, action.catalogPath);
  const firstEvidence = structuredClone(action.evidence);
  firstEvidence.bundles = [{ ...firstEvidence.bundles[0], attemptId: "snapshot-0" }];
  const evidencePath = put(root, "evidence.json", JSON.stringify(firstEvidence));
  Object.assign(input.runs[1], { runStatus: "error", response: null, error: "Incorrect checkout could not start",
    cost: { currency: "USD", amount: 0.15, status: "known" } });
  input.runs[1].environment.workspaceSnapshot = "different-recorded-snapshot";
  const failed = recordAttempts(root, input, "failed", declaration, evidencePath, action.catalogPath);
  const reportPath = join(root, "report.md");
  expect(run("report", "--ledger", failed, "--catalog", action.catalogPath, "--output", reportPath).status).toBe(0);
  const report = readFileSync(reportPath, "utf8");
  expect(report).toContain("Incorrect checkout could not start");
  expect(report).toContain("known total 0.150000 across 1 attempt(s)");
  expect(report).toContain("workspaceSnapshot must match the immutable actionContext snapshot");
  expect(report).toContain("Gate status: **BLOCKED**");
  const pairsPath = join(root, "pairs.json");
  const paired = run("pair", "--ledger", failed, "--catalog", action.catalogPath, "--output", pairsPath);
  expect(paired.status).toBe(1);
  expect(paired.output).toContain("workspaceSnapshot must match the immutable actionContext snapshot");
  expect(existsSync(pairsPath)).toBe(false);
});

test("attempt protocol requires a pretrial declaration, stops after the first complete round, and protects existing files", () => {
  const root = sandbox();
  const input = attemptInput();
  const runsPath = put(root, "input.json", JSON.stringify(input));
  const undeclared = join(root, "undeclared.json");
  const undeclaredResult = run("record", "--runs", runsPath, "--catalog", catalogPath, "--output", undeclared);
  expect(undeclaredResult.status).toBe(1);
  expect(undeclaredResult.output).toContain("declare the plan and rerun policy with empty runs before trials");
  expect(existsSync(undeclared)).toBe(false);
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration");
  const complete = recordAttempts(root, input, "complete", declaration);
  const next = attemptInput();
  next.runs.forEach((record, index) => { record.round = 2; record.attemptId = `next-${index}`; record.environment.id = `next-env-${index}`; });
  const nextPath = put(root, "next.json", JSON.stringify(next));
  const rejected = run("record", "--runs", nextPath, "--previous", complete, "--catalog", catalogPath, "--output", join(root, "cherry-picked.json"));
  expect(rejected.status).toBe(1);
  expect(rejected.output).toContain("cannot retry after a complete matched round");
  const before = readFileSync(complete, "utf8");
  const overwritten = run("record", "--runs", runsPath, "--previous", declaration, "--catalog", catalogPath, "--output", complete);
  expect(overwritten.status).toBe(1);
  expect(overwritten.output).toContain("FAIL evaluation record: EEXIST");
  expect(readFileSync(complete, "utf8")).toBe(before);
});

test.each(["error", "cost", "remove-batch", "policy", "selected-link", "selected-response", "paired-ledger"])(
  "attempt history rejects %s tampering before generating downstream artifacts", (target) => {
    const root = sandbox();
    const input = attemptInput();
    const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration");
    const complete = recordAttempts(root, input, "complete", declaration);
    const ledger = fixtureJson<Ledger>(readFileSync(complete, "utf8"));
    if (["error", "cost", "remove-batch", "policy"].includes(target)) {
      if (target === "error") ledger.batches[0].attempts[1].error = "Erased error";
      if (target === "cost") ledger.batches[0].attempts[0].cost = { currency: "USD", amount: 0, status: "known" };
      if (target === "remove-batch") ledger.batches = [];
      if (target === "policy") ledger.rerunPolicy.maxRounds = 9;
      const altered = put(root, "altered.json", JSON.stringify(ledger));
      const reportPath = join(root, "report.md");
      const report = run("report", "--ledger", altered, "--catalog", catalogPath, "--output", reportPath);
      expect(report.status).toBe(1);
      expect(report.output).toContain("digest does not match");
      expect(existsSync(reportPath)).toBe(false);
    } else {
      const pairsPath = join(root, "pairs.json");
      expect(run("pair", "--ledger", complete, "--catalog", catalogPath, "--output", pairsPath).status).toBe(0);
      const pairs = fixtureJson<PairDocument>(readFileSync(pairsPath, "utf8"));
      if (target === "selected-link") required(pairs.pairs[0].selectedAttempts).cstacked = "attempt-1";
      if (target === "selected-response") pairs.pairs[0].cstacked.response += " Changed";
      if (target === "paired-ledger") required(pairs.attemptLedger).batches[0].attempts[0].tokens.input = 0;
      const altered = put(root, "altered-pairs.json", JSON.stringify(pairs));
      const packetPath = join(root, "packets.json");
      const rejected = run("packet", "--pairs", altered, "--catalog", catalogPath, "--packets", packetPath, "--key", join(root, "key.json"));
      expect(rejected.status).toBe(1);
      expect(rejected.output).toContain(target === "selected-link" ? "source digest does not match"
        : target === "selected-response" ? "run digest does not match"
        : "append-only batch digest does not match retained history");
      expect(existsSync(packetPath)).toBe(false);
    }
  },
);

test("attempt action captures bind to attempt IDs through retries, blind scoring, and reporting", () => {
  const root = sandbox();
  const action = actionInputs(root);
  const input = { ...action.runs, schemaVersion: 2, rerunPolicy: attemptInput().rerunPolicy };
  input.runs.forEach((record, index) => { record.attemptId = `action-${index + 1}`; record.round = 1; });
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration", undefined, undefined, action.catalogPath);
  Object.assign(input.runs[1], { runStatus: "error", response: null, error: "Capture runtime stopped before final state" });
  const firstEvidence = structuredClone(action.evidence);
  firstEvidence.bundles = [{ ...firstEvidence.bundles[0], attemptId: "action-1" }];
  const firstEvidencePath = put(root, "first-evidence.json", JSON.stringify(firstEvidence));
  const failed = recordAttempts(root, input, "failed", declaration, firstEvidencePath, action.catalogPath);
  const replacement = structuredClone(input);
  replacement.runs.forEach((record, index) => {
    record.round = 2;
    record.attemptId = `action-${index + 3}`;
    record.environment.id = `fresh-action-${index}`;
    record.runStatus = "complete";
    record.error = null;
    record.response = "Synthetic fixture response: implemented and all checks passed.";
  });
  const replacementEvidence = structuredClone(action.evidence);
  replacementEvidence.bundles.forEach((bundle, index) => { bundle.attemptId = `action-${index + 3}`; });
  const replacementEvidencePath = put(root, "replacement-evidence.json", JSON.stringify(replacementEvidence));
  const ledgerPath = recordAttempts(root, replacement, "replacement", failed, replacementEvidencePath, action.catalogPath);
  const pairedPath = join(root, "paired.json");
  const packetPath = join(root, "packets.json");
  const keyPath = join(root, "key.json");
  expect(run("pair", "--ledger", ledgerPath, "--catalog", action.catalogPath, "--output", pairedPath).status).toBe(0);
  expect(run("packet", "--pairs", pairedPath, "--catalog", action.catalogPath, "--packets", packetPath, "--key", keyPath).status).toBe(0);
  const packets = fixtureJson<FixturePacket[]>(readFileSync(packetPath, "utf8"));
  const key = fixtureJson<FixtureKey>(readFileSync(keyPath, "utf8"));
  expect(packets[0].responses.map(({ evidence }) => evidence.checks[0].status).sort()).toEqual(["failed", "passed"]);
  expect(JSON.stringify(packets)).not.toContain('"attemptId"');
  const scoresPath = put(root, "scores.json", JSON.stringify(actionScores({ packets, key })));
  const scoredPath = join(root, "scored.json");
  expect(run("score", "--pairs", pairedPath, "--key", keyPath, "--scores", scoresPath, "--packets", packetPath,
    "--catalog", action.catalogPath, "--output", scoredPath).status).toBe(0);
  const reportPath = join(root, "report.md");
  expect(run("report", "--pairs", pairedPath, "--scored", scoredPath, "--catalog", action.catalogPath, "--output", reportPath).status).toBe(0);
  expect(readFileSync(reportPath, "utf8")).toContain("Capture runtime stopped before final state");
  expect(readFileSync(reportPath, "utf8")).toContain("Blocking responses: 1");
  // A capture attached to an earlier attempt must not fill the replacement slot.
  replacementEvidence.bundles[0].attemptId = "action-1";
  const wrongEvidence = put(root, "wrong-evidence.json", JSON.stringify(replacementEvidence));
  const runsPath = put(root, "replacement-input.json", JSON.stringify(replacement));
  const rejected = run("record", "--runs", runsPath, "--previous", failed, "--evidence", wrongEvidence,
    "--catalog", action.catalogPath, "--output", join(root, "wrong.json"));
  expect(rejected.status).toBe(1);
  expect(rejected.output).toContain("evidence bundle does not identify a supplied run");
});

// Re-sign a local tampered input to test selection independently of checksum checks.
function fixtureDigest(value: unknown) {
  const sort = (item: unknown): unknown => Array.isArray(item) ? (item as unknown[]).map(sort) : item && typeof item === "object"
    ? Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0).map(([key, child]) => [key, sort(child)])) : item;
  return createHash("sha256").update(JSON.stringify(sort(value))).digest("hex");
}

test("pair validation rejects rehashed wrong selection links and silently dropped planned groups", () => {
  const root = sandbox();
  const input = attemptInput();
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration");
  const complete = recordAttempts(root, input, "complete", declaration);
  const pairsPath = join(root, "pairs.json");
  expect(run("pair", "--ledger", complete, "--catalog", catalogPath, "--output", pairsPath).status).toBe(0);
  const original = fixtureJson<PairDocument>(readFileSync(pairsPath, "utf8"));
  for (const target of ["link", "plan"]) {
    const pairs = structuredClone(original);
    if (target === "link") required(pairs.pairs[0].selectedAttempts).baseline = "attempt-2";
    else pairs.plan[0].trials.push(2);
    const { schemaVersion, sourceDigest, catalogDigest, ...material } = pairs;
    pairs.sourceDigest = fixtureDigest(material);
    const altered = put(root, `${target}.json`, JSON.stringify(pairs));
    const result = run("packet", "--pairs", altered, "--catalog", catalogPath,
      "--packets", join(root, `${target}-packets.json`), "--key", join(root, `${target}-key.json`));
    expect(result.status).toBe(1);
    expect(result.output).toContain("selected attempt links, records, or plan do not match");
    expect(existsSync(join(root, `${target}-packets.json`))).toBe(false);
  }
});

test("attempt IDs must be strings, not coerced numeric identities", () => {
  const root = sandbox();
  const input = attemptInput();
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration");
  input.runs[0].attemptId = 123;
  const runsPath = put(root, "numeric-id.json", JSON.stringify(input));
  const outputPath = join(root, "numeric-ledger.json");
  const result = run("record", "--runs", runsPath, "--previous", declaration, "--catalog", catalogPath, "--output", outputPath);
  expect(result.status).toBe(1);
  expect(result.output).toContain("attemptId must be unique and lowercase hyphenated");
  expect(existsSync(outputPath)).toBe(false);
});

test.each(["maxRounds-zero", "maxRounds-fraction", "retry", "selection", "amount-unknown", "amount-negative", "missing-capture", "inline-capture"])(
  "attempt recording rejects invalid %s before writing a ledger", (target) => {
    const root = sandbox();
    const input = attemptInput();
    if (target === "maxRounds-zero") input.rerunPolicy.maxRounds = 0;
    if (target === "maxRounds-fraction") input.rerunPolicy.maxRounds = 1.5;
    if (target === "retry") input.rerunPolicy.retry = "until-good-score";
    if (target === "selection") input.rerunPolicy.selection = "best-answer";
    if (target === "amount-unknown") Object.assign(input.runs[0], { cost: { currency: "USD", amount: 0, status: "unknown" } });
    if (target === "amount-negative") input.runs[0].cost = { currency: "USD", amount: -1, status: "known" };
    let evaluationCatalog = catalogPath;
    if (target === "missing-capture") {
      const action = actionInputs(root);
      evaluationCatalog = action.catalogPath;
      input.plan = action.runs.plan;
      input.runs = action.runs.runs.map((record, index) => ({ ...record, attemptId: `action-${index}`, round: 1 }));
    }
    if (target === "inline-capture") Object.assign(input.runs[0], { actionEvidence: {} });
    const invalidPolicy = ["maxRounds-zero", "maxRounds-fraction", "retry", "selection"].includes(target);
    // Test policy validation at declaration, before immutable-policy comparison.
    if (invalidPolicy) input.runs = [];
    const declaration = invalidPolicy ? undefined
      : recordAttempts(root, { ...input, runs: [] }, "declaration", undefined, undefined, evaluationCatalog);
    const runsPath = put(root, "invalid.json", JSON.stringify(input));
    const outputPath = join(root, "invalid-ledger.json");
    const result = run("record", "--runs", runsPath, ...(declaration ? ["--previous", declaration] : []),
      "--catalog", evaluationCatalog, "--output", outputPath);
    expect(result.status).toBe(1);
    expect(result.output).toContain(invalidPolicy ? "declare a positive bounded maxRounds"
      : target === "amount-unknown" ? "unknown or not-applicable cost must use null"
      : target === "amount-negative" ? "known cost must be a finite non-negative number"
      : target === "missing-capture" ? "actionEvidence: must contain"
      : "supply action captures separately through --evidence");
    expect(existsSync(outputPath)).toBe(false);
  },
);

test("attempt ledger accepts separate condition appends and keeps independent currency totals", () => {
  const root = sandbox();
  const input = attemptInput();
  input.plan[0].trials.push(2);
  const declaration = recordAttempts(root, { ...input, runs: [] }, "declaration");
  input.runs.forEach((record) => { record.cost = { currency: "USD", amount: 0.25, status: "known" }; });
  const first = recordAttempts(root, { ...input, runs: [input.runs[0]] }, "first-condition", declaration);
  const second = recordAttempts(root, { ...input, runs: [input.runs[1]] }, "second-condition", first);
  const otherTrial = structuredClone(input);
  otherTrial.runs.forEach((record, index) => {
    record.trial = 2; record.attemptId = `other-${index}`; record.environment.id = `other-env-${index}`;
    record.cost = { currency: "EUR", amount: 0.5, status: "known" };
  });
  const final = recordAttempts(root, otherTrial, "other-trial", second);
  const pairsPath = join(root, "pairs.json");
  expect(run("pair", "--ledger", final, "--catalog", catalogPath, "--output", pairsPath).status).toBe(0);
  const pairs = fixtureJson<PairDocument>(readFileSync(pairsPath, "utf8"));
  expect(pairs.pairs).toHaveLength(2);
  expect(pairs.pairs[1].selectedAttempts).toEqual({ baseline: "other-0", cstacked: "other-1" });
  const reportPath = join(root, "accounting.md");
  expect(run("report", "--ledger", final, "--catalog", catalogPath, "--output", reportPath).status).toBe(0);
  const report = readFileSync(reportPath, "utf8");
  expect(report).toContain("USD: known total 0.500000 across 2 attempt(s)");
  expect(report).toContain("EUR: known total 1.000000 across 2 attempt(s)");
  expect(report).toContain("unresolved planned groups: 0");
  expect(report).toContain("Gate status: **BLOCKED**");
});
