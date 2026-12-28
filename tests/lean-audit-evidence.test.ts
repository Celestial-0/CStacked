import assert from "node:assert/strict";
import { existsSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runLeanAudit } from "../skills/engineering/formal-verification/scripts/audit-runtime.ts";
import { validateFactsDocument } from "../skills/engineering/formal-verification/scripts/schema.ts";
import type { FactsDocument, ProofNode } from "../skills/engineering/formal-verification/scripts/schema.ts";

const target = "Example.main";
const source = "offline-fixture";

// The first tactic leaves the goal open. Only the successor closes it.
function proof(leaveOpen = false) {
  const open = { id: "m1", state: "open" } as const;
  const assigned = { id: "m1", state: "assigned" } as const;
  const nodes: ProofNode[] = [{
    id: "s1", rootId: "r", parentId: null, kind: "tactic", label: "skip", status: "open",
    goalsBefore: ["m1"], goalsAfter: ["m1"],
    transitionEvidence: { source, before: [open], after: [open], mctxAfter: [open], closedMVars: [] },
  }];
  if (!leaveOpen) {
    nodes.push({
      id: "s2", rootId: "r", parentId: "s1", parentRelation: "successor", kind: "tactic",
      label: "trivial", status: "proof", goalsBefore: ["m1"], goalsAfter: [],
      transitionEvidence: { source, before: [open], after: [], mctxAfter: [assigned], closedMVars: ["m1"] },
    });
  }

  return {
    format: 2, evidenceKind: source, moduleHeader: false, target, targetCandidates: [target],
    request: { theorem: target, assumptions: [] },
    toolchain: { resolutionSource: "none", os: "unknown", arch: "unknown", allowlistStatus: "missing" },
    snapshot: { isolationMode: "direct-read", cleanupStatus: "not-needed", fileHashes: {} },
    declarations: [{
      name: target, kind: "theorem", isImported: false, isMeta: false, statement: "True",
      axioms: [], escapes: [], explicitSorrySpans: [], syntheticSorrySpans: [], failingTactics: [], openGoals: [],
    }],
    edges: [], dependencyCoverage: { status: "complete", summarizedImports: [] }, collectedAxioms: [],
    proofRoots: [{ id: "r", declaration: target, kind: "tactic", rootNodeId: "s1", coverage: "complete" }],
    proofNodes: nodes,
    proofGoals: [{ id: "m1", mvarId: "m1", rootId: "r", statement: "True", hypotheses: [], status: leaveOpen ? "open" : "proof" }],
    proofEvidence: { finalStates: [{
      rootId: "r", source, mvars: [leaveOpen ? open : assigned], finalOpenMVars: leaveOpen ? ["m1"] : [],
    }] },
    diagnostics: [], findings: [], replay: { status: "unavailable" }, consistency: [], outsideTcb: [],
    commands: [], limits: [], verdict: "PASS", exitCode: 0, blockedReasons: [],
  } satisfies FactsDocument;
}

async function run(input: FactsDocument, ...args: string[]) {
  const dir = mkdtempDisposableSync(join(tmpdir(), "lean-audit-test-"));
  try {
    const file = join(dir.path, "input.json");
    const out = join(dir.path, "out");
    writeFileSync(file, JSON.stringify(input));
    const result = await runLeanAudit(["--facts", file, "--out", out, ...args]);
    const path = join(out, "facts.json");
    if (!existsSync(path)) return { ...result, document: undefined };
    const saved = validateFactsDocument(JSON.parse(readFileSync(path, "utf8")));
    assert.ok(saved.ok, result.stderr);
    assert.equal(saved.value.exitCode, result.exitCode);
    return { ...result, document: saved.value };
  } finally {
    dir.remove();
  }
}

async function audit(input: FactsDocument) {
  const { document, stderr } = await run(input);
  assert.ok(document, stderr);
  return document;
}

test("--facts cannot be redirected to a helper or a nonexistent theorem", async () => {
  const facts = proof();
  facts.declarations.push({ ...facts.declarations[0]!, name: "Example.helper" });
  for (const selector of ["Example.helper", "typo"]) {
    const result = await run(facts, "--theorem", selector);
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /--theorem/);
    assert.match(result.stderr, /--facts/);
    assert.equal(result.document, undefined);
  }
});

test("a stale candidate cannot rescue an unknown selector", async () => {
  const facts = proof();
  facts.request.theorem = "typo";
  assert.equal((await audit(facts)).verdict, "BLOCKED");
});

test("a blocked report retains the conflicting target for the next audit", async () => {
  const input = { ...proof(), target: "Example.different" };
  const blocked = await audit(input);
  assert.equal(blocked.verdict, "BLOCKED");
  assert.equal(blocked.target, input.target);
  assert.equal(blocked.request.theorem, target);
  assert.equal(blocked.lemmaBudget, undefined);
  // Even without the previous verdict's diagnostics the evidence must still disagree.
  const repeated = await audit({ ...blocked, blockedReasons: [] });
  assert.equal(repeated.verdict, "BLOCKED");
  assert.match(repeated.blockedReasons.join(" "), /Example\.different.*Example\.main/);
});

test("the extractor must report exactly one candidate matching the saved target", async () => {
  for (const targetCandidates of [[], [target, target], ["Example.helper"]]) {
    const result = await audit({ ...proof(), targetCandidates });
    assert.equal(result.verdict, "BLOCKED", JSON.stringify(targetCandidates));
  }
});

test("a second local suffix is ambiguous, but an exact local name wins", async () => {
  const facts = proof();
  facts.declarations.push({ ...facts.declarations[0]!, name: "Other.Example.main" });
  assert.equal((await audit(facts)).verdict, "PASS");
  facts.request.theorem = "main";
  assert.equal((await audit(facts)).verdict, "BLOCKED");
});

test("a proof for a different declaration cannot establish the target", async () => {
  const facts = proof();
  facts.proofRoots[0]!.declaration = "Example.helper";
  assert.equal((await audit(facts)).verdict, "BLOCKED");
});

test("a checked term must agree with the recorded theorem statement", async () => {
  const facts = proof();
  const term = {
    ...facts,
    proofRoots: [{ ...facts.proofRoots[0]!, kind: "term" }],
    proofNodes: [{
      id: "s1", rootId: "r", parentId: null, kind: "term", label: "checked term", status: "proof",
      goalsBefore: [], goalsAfter: [], termEvidence: { source, expression: "True.intro", expectedType: "True", checked: true },
    }],
    proofGoals: [], proofEvidence: { finalStates: [{ rootId: "r", source, mvars: [], finalOpenMVars: [] }] },
  } satisfies FactsDocument;
  assert.equal((await audit(term)).verdict, "PASS");
  term.declarations[0]!.statement = "False";
  assert.equal((await audit(term)).verdict, "BLOCKED");
});

test("a unique suffix resolves and a goal closed by a later step passes", async () => {
  const facts = proof();
  facts.request.theorem = "main";
  const result = await audit(facts);
  assert.equal(result.verdict, "PASS");
  assert.equal(result.target, target);
});

test("a saved final assignment without a supporting transition cannot close a goal", async () => {
  const facts = proof();
  facts.proofNodes.pop();
  const result = await audit(facts);
  assert.equal(result.verdict, "BLOCKED");
  assert.match(result.blockedReasons.join(" "), /m1/);
});

test("a tactic proof cannot be relabeled as a term root", async () => {
  const facts = proof();
  const proofRoots = facts.proofRoots.map((root) => ({ ...root, kind: "term" as const }));
  assert.equal((await audit({ ...facts, proofRoots })).verdict, "BLOCKED");
});

test("an imported exact name cannot redirect a local suffix or hide its findings", async () => {
  const facts = proof();
  const local = facts.declarations[0]!;
  const clash: FactsDocument = {
    ...facts,
    declarations: [local, { ...local, name: "main", isImported: true },
      { ...local, name: "Example.helper", kind: "def", escapes: ["extern"] }],
    edges: [{ from: target, to: "main", kind: "proof" }, { from: target, to: "Example.helper", kind: "def" }],
  };
  for (const theorem of [target, "main"]) {
    const result = await audit({ ...clash, request: { ...clash.request, theorem } });
    assert.equal(result.target, target);
    assert.equal(result.verdict, "ISSUES");
    assert.deepEqual(result.findings.map((f) => f.category), ["extern"]);
  }
});

test("a final open goal is a finding even without a declaration diagnostic", async () => {
  const result = await audit(proof(true));
  assert.equal(result.verdict, "ISSUES");
  assert.equal(result.exitCode, 1);
  assert.deepEqual(result.findings.map((f) => [f.category, f.declaration]), [["open-goal", target]]);
  assert.match(result.findings[0]!.detail, /m1/);
});

test("diagnostics do not mask or duplicate final goal IDs", async () => {
  const facts = proof(true);
  for (const openGoals of [["m1"], ["other diagnostic"]]) {
    const result = await audit({ ...facts, declarations: [{ ...facts.declarations[0]!, openGoals }] });
    assert.equal(result.findings.filter((f) => f.category === "open-goal" && f.detail.includes("m1")).length, 1);
  }
});

test("a failed tactic leads the report even when it leaves a goal open", async () => {
  const facts = proof(true);
  const result = await audit({ ...facts, declarations: [{
    ...facts.declarations[0]!, failingTactics: [{ message: "rfl failed" }],
  }] });
  assert.equal(result.verdict, "ISSUES");
  assert.match(result.findings[0]!.detail, /rfl failed/);
  assert.deepEqual(result.findings.map((f) => f.category), ["synthetic-sorry-error", "open-goal"]);
});

test("contradictory final goal evidence blocks the audit", async () => {
  const facts = proof(true);
  facts.proofEvidence.finalStates[0]!.finalOpenMVars = [];
  assert.equal((await audit(facts)).verdict, "BLOCKED");
});
