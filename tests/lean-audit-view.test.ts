import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { renderCharts } from "../skills/engineering/formal-verification/scripts/charts.ts";
import type { RenderedCharts } from "../skills/engineering/formal-verification/scripts/report.ts";
import { evaluateFactsDocument, renderReportMarkdown } from "../skills/engineering/formal-verification/scripts/report.ts";
import { applyViewOverlay, loadAndValidateView } from "../skills/engineering/formal-verification/scripts/view.ts";
import { makeBaseFacts, makeDecl, makeSpan } from "./helpers/lean-audit-fixtures.ts";

const tempDirs: string[] = [];

function renderSafeCharts(...args: Parameters<typeof renderCharts>): RenderedCharts {
  const result = renderCharts(...args);
  if (!result.ok) throw new Error(`Expected safe chart rendering, got ${result.code}: ${result.error}`);
  return result.charts;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function makeTemp(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeChainFacts() {
  return makeBaseFacts({
    target: "Demo.root",
    targetCandidates: ["Demo.root"],
    request: { targetPath: "Demo.lean", theorem: "Demo.root", assumptions: [] },
    declarations: [
      makeDecl("Demo.root", { axioms: ["propext"] }),
      makeDecl("Demo.mid", { kind: "def", axioms: ["propext"] }),
      makeDecl("Demo.leaf", { axioms: ["propext"] }),
    ],
    edges: [
      { from: "Demo.root", to: "Demo.mid", kind: "def" },
      { from: "Demo.mid", to: "Demo.leaf", kind: "proof" },
    ],
    collectedAxioms: ["propext"],
  });
}

test("the lemma diagram identifies hidden dependencies and indirect arrows without comments or styles", () => {
  const { document, analysis } = evaluateFactsDocument(makeChainFacts());
  const charts = renderSafeCharts(document, analysis, { hiddenCleanLemmas: new Set(["Demo.mid"]) });
  const visible = charts.lemmasMermaid.split("\n")
    .filter((line) => !/^\s*(?:%%|classDef |class |style |linkStyle )/.test(line))
    .join("\n");

  expect(charts.lemmaBudget).toMatchObject({ drawn: 2, hidden: 1, total: 3, viewHidden: 1 });
  expect(visible).not.toContain("Demo.mid");
  expect(visible).toContain("1 hidden dependency");
  expect(visible).toContain("Arrows marked indirect skip hidden steps.");
  expect(visible).toMatch(/L\d+ -\. "via def \(indirect\)" \.-> L\d+/);

  const full = renderSafeCharts(document, analysis).lemmasMermaid;
  expect(full).toContain("Demo.mid");
  expect(full).toContain('-. "via def" .->');
  expect(full).not.toMatch(/hidden dependenc|indirect/);
});

test("a hidden proof step does not change the label on a direct definition edge", () => {
  const chain = makeChainFacts();
  const { document, analysis } = evaluateFactsDocument({
    ...chain,
    declarations: [...chain.declarations, makeDecl("Demo.helper", { axioms: ["propext"] })],
    edges: [
      ...chain.edges,
      { from: "Demo.root", to: "Demo.helper", kind: "proof" },
      { from: "Demo.helper", to: "Demo.leaf", kind: "proof" },
    ],
  });
  const { lemmasMermaid } = renderSafeCharts(document, analysis, { hiddenCleanLemmas: new Set(["Demo.helper"]) });
  expect(lemmasMermaid).toContain('-. "via def" .->');
  expect(lemmasMermaid).toContain('-- "indirect" -->');
  expect(lemmasMermaid).toMatch(/L\d+ --> L\d+/);
});

test("hidden paths preserve both proof and definition links in either input order", () => {
  const chain = makeChainFacts();
  const edges = [
    { from: "Demo.root", to: "Demo.mid", kind: "proof" },
    { from: "Demo.mid", to: "Demo.shared", kind: "proof" },
    { from: "Demo.mid", to: "Demo.shared", kind: "def" },
    { from: "Demo.shared", to: "Demo.leaf", kind: "proof" },
  ] as const;
  for (const order of [edges, edges.toReversed()]) {
    const { document, analysis } = evaluateFactsDocument({
      ...chain, edges: order,
      declarations: [makeDecl("Demo.root"), makeDecl("Demo.mid"), makeDecl("Demo.shared"), makeDecl("Demo.leaf")],
      collectedAxioms: [],
    });
    expect(document.verdict).toBe("PASS");
    const { lemmasMermaid } = renderSafeCharts(document, analysis, { hiddenCleanLemmas: new Set(["Demo.mid", "Demo.shared"]) });
    expect(lemmasMermaid).toContain('L1 -- "indirect" --> L0');
    expect(lemmasMermaid).toContain('L1 -. "via def (indirect)" .-> L0');
  }
});

test("valid erasable-TS view renames labels, hides clean lemma, bridges edges/axioms, binds digest, and discloses outside TCB", async () => {
  const dir = makeTemp("lean-view-valid-");
  const viewPath = join(dir, "custom.view.ts");
  writeFileSync(
    viewPath,
    [
      "const view = {",
      '  title: "Friendly Audit",',
      '  lemmaLabel: (l: { name: string }) => (l.name === "Demo.root" ? "Main Safety Claim" : undefined),',
      '  lemmaGroup: () => "Safety Core",',
      '  hideLemma: (l: { name: string }) => l.name === "Demo.mid",',
      '  proofBranchLabel: (s: { id: string }) => (s.id === "n1" ? "Close trivially" : undefined),',
      '  proofDetail: (s: { id: string }) => (s.id === "n1" ? "zero subgoals" : undefined),',
      '  caseEdgeLabel: (s: { id: string }) => (s.id === "n1" ? "base" : undefined),',
      "};",
      "export default view;",
    ].join("\n"),
    "utf8",
  );

  const loaded = await loadAndValidateView(viewPath);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) return;
  expect(loaded.value.digest).toMatch(/^sha256:[0-9a-f]{64}$/);

  const evaluated = evaluateFactsDocument(makeChainFacts());
  expect(evaluated.document.verdict).toBe("PASS");
  const applied = applyViewOverlay(evaluated.document, evaluated.analysis, loaded.value);
  expect(applied.ok).toBe(true);
  if (!applied.ok) return;

  expect(applied.hiddenCount).toBe(1);
  expect(applied.hiddenLemmas).toEqual(["Demo.mid"]);
  expect(applied.bridgedAxiomCheck.passed).toBe(true);
  expect(applied.overlay.bridgedEdges).toEqual([{ from: "Demo.root", to: "Demo.leaf", kind: "def" }]);

  const charts = renderSafeCharts(evaluated.document, evaluated.analysis, applied.overlay);
  expect(charts.lemmasMermaid).toContain("Friendly Audit");
  expect(charts.lemmasMermaid).toContain('["Main Safety Claim"]');
  expect(charts.lemmasMermaid).toContain("Safety Core");
  expect(charts.lemmasMermaid).not.toContain("Demo.mid");
  expect(charts.lemmasMermaid).toContain("via def");
  expect(charts.lemmaBudget.viewHidden).toBe(1);
  expect(charts.proofMermaid).toContain('["Close trivially — zero subgoals"]');

  const withView = evaluateFactsDocument({
    ...evaluated.document,
    request: { ...evaluated.document.request, viewPath },
    snapshot: { ...evaluated.document.snapshot, viewDigest: loaded.value.digest },
  });
  const md = renderReportMarkdown(withView.document, charts);
  expect(md).toContain("Executed --view TypeScript overlay");
  expect(md).toContain(loaded.value.digest);
  expect(md).toContain("view-hidden 1");
});

test("a revised view at the same path loads the code matching the new digest", async () => {
  const dir = makeTemp("lean-view #reload-");
  const file = join(dir, "view.ts");
  writeFileSync(join(dir, "label.ts"), 'export const label = "Later";');
  writeFileSync(file, 'export default { title: "First" };');
  const first = await loadAndValidateView(file);
  if (!first.ok) throw new Error(first.error);
  writeFileSync(file, 'import { label } from "./label.ts"; export default { title: label };');
  const later = await loadAndValidateView(file);
  if (!later.ok) throw new Error(later.error);
  expect(later.value.digest).not.toBe(first.value.digest);
  expect(later.value.view.title).toBe("Later");
  writeFileSync(file, 'export default { verdict: "PASS" };');
  expect((await loadAndValidateView(file)).ok).toBe(false);
});

test("a view preserves explicit axiom paths and hidden endpoints but cannot repair a broken graph", () => {
  const chain = makeChainFacts();
  const facts = {
    ...chain,
    dependencyCoverage: { status: "complete", summarizedImports: [] } as const,
    declarations: [...chain.declarations, makeDecl("propext", { kind: "axiom", isImported: true })],
    edges: [...chain.edges, { from: "Demo.leaf", to: "propext", kind: "proof" } as const],
  };
  const view = {
    digest: `sha256:${"0".repeat(64)}`, path: "memory.ts",
    view: { hideLemma: (l: { name: string }) => l.name === "Demo.mid" || l.name === "propext" },
  };
  const intact = evaluateFactsDocument(facts);
  const applied = applyViewOverlay(intact.document, intact.analysis, view);
  expect(applied.ok).toBe(true);
  if (!applied.ok) throw new Error(applied.error);
  expect(applied.bridgedAxiomCheck.passed).toBe(true);
  expect(applied.overlay.bridgedEdges).toEqual([{ from: "Demo.root", to: "Demo.leaf", kind: "def" }]);
  const broken = evaluateFactsDocument({ ...facts, edges: chain.edges });
  expect(applyViewOverlay(broken.document, broken.analysis, view).ok).toBe(false);
});

test("Verified cannot hide a local sorry in either Mermaid node without styles or comments", () => {
  const base = makeBaseFacts();
  const { document, analysis } = evaluateFactsDocument(makeBaseFacts({
    declarations: [makeDecl("Demo.clean", { axioms: ["sorryAx"], explicitSorrySpans: [makeSpan()] })],
    collectedAxioms: ["sorryAx"],
    proofNodes: [{ ...base.proofNodes[0]!, status: "sorry", label: "sorry" }],
    proofGoals: [{ ...base.proofGoals[0]!, status: "sorry" }],
  }));
  const applied = applyViewOverlay(document, analysis, {
    digest: `sha256:${"0".repeat(64)}`, path: "memory.ts",
    view: { lemmaLabel: () => "Verified", proofBranchLabel: () => "Verified" },
  });
  if (!applied.ok) throw new Error(applied.error);
  const charts = renderSafeCharts(document, analysis, applied.overlay);
  // Read just the two node labels. A class name or a warning elsewhere cannot satisfy this check.
  expect(charts.lemmasMermaid).toMatch(/^\s*L0\["Verified \(audit: sorry\)"\]$/m);
  expect(charts.proofMermaid).toMatch(/^\s*P0\["Verified \(audit: sorry\)"\]$/m);
  expect(charts.lemmasMermaid).toContain("class L0 doubt");
  expect(charts.proofMermaid).toContain("class P0 sorry");
  expect(document.findings.map((finding) => finding.category)).toEqual(["sorry"]);
  expect(document.exitCode).toBe(1);
  expect(renderReportMarkdown(document, charts)).toContain("**Verdict:** ISSUES");
});

test("custom details stay inside the proof label and precede the audit warning", () => {
  const { document, analysis } = evaluateFactsDocument(makeBaseFacts({
    declarations: [makeDecl("Demo.clean"), makeDecl("Demo.helper", { openGoals: ["⊢ True"] })],
    edges: [{ from: "Demo.clean", to: "Demo.helper", kind: "proof" }],
    collectedAxioms: [],
    // Keep the first step open but close the target's goal in the successor.
    // Only the helper has a final finding, so the target remains an ancestor.
    proofNodes: [{
      id: "n1", rootId: "r1", parentId: null, kind: "tactic", label: "skip",
      goalsBefore: ["g1"], goalsAfter: ["g1"], status: "open",
      transitionEvidence: {
        source: "offline-fixture", before: [{ id: "g1", state: "open" }], after: [{ id: "g1", state: "open" }],
        mctxAfter: [{ id: "g1", state: "open" }], closedMVars: [],
      },
    }, {
      id: "n2", rootId: "r1", parentId: "n1", parentRelation: "successor", kind: "tactic", label: "trivial",
      goalsBefore: ["g1"], goalsAfter: [], status: "proof",
    }],
  }));
  expect(document.verdict).toBe("ISSUES");
  const charts = renderSafeCharts(document, analysis, {
    lemmaLabels: new Map([["Demo.clean", "Claim"], ["Demo.helper", "Helper"]]),
    proofBranchLabels: new Map([["n1", "Verified"]]),
    proofDetails: new Map([["n1", 'ok"]\r\n<style>\u202e']]),
  });
  expect(charts.lemmasMermaid).toContain('["Claim (audit: depends on a finding)"]');
  expect(charts.lemmasMermaid).toContain('["Helper (audit: open-goal)"]');
  expect(charts.proofMermaid).toMatch(/^\s*P0\["Verified — ok'\) &lt;style&gt; \(audit: open\)"\]$/m);
});

test("adversarial views attempting to hide target, doubt, doubt ancestor, or override trust are rejected", async () => {
  const dir = makeTemp("lean-view-adv-");
  const doubtFacts = evaluateFactsDocument(
    makeBaseFacts({
      target: "Demo.root",
      targetCandidates: ["Demo.root"],
      request: { targetPath: "Demo.lean", theorem: "Demo.root", assumptions: [] },
      declarations: [
        makeDecl("Demo.root", { axioms: ["sorryAx"] }),
        makeDecl("Demo.mid", { kind: "def", axioms: ["sorryAx"] }),
        makeDecl("Demo.bad", { axioms: ["sorryAx"], explicitSorrySpans: [makeSpan("Demo.lean", 9, 1)] }),
      ],
      edges: [
        { from: "Demo.root", to: "Demo.mid", kind: "def" },
        { from: "Demo.mid", to: "Demo.bad", kind: "proof" },
      ],
      collectedAxioms: ["sorryAx"],
    }),
  );

  for (const [name, body, expected] of [
    ["hide-target.ts", 'export default { hideLemma: (l: { name: string }) => l.name === "Demo.root" };', "target theorem"],
    ["hide-doubt.ts", 'export default { hideLemma: (l: { name: string }) => l.name === "Demo.bad" };', "doubt-bearing"],
    ["hide-ancestor.ts", 'export default { hideLemma: (l: { name: string }) => l.name === "Demo.mid" };', "doubt ancestor"],
    ["recolor-trust.ts", 'export default { trustStatus: () => "PASS" };', "disallowed key"],
  ] as const) {
    const file = join(dir, name);
    writeFileSync(file, body, "utf8");
    const loaded = await loadAndValidateView(file);
    if (!loaded.ok) {
      expect(loaded.error).toContain(expected);
      continue;
    }
    const applied = applyViewOverlay(doubtFacts.document, doubtFacts.analysis, loaded.value);
    expect(applied.ok).toBe(false);
    if (!applied.ok) expect(applied.error).toContain(expected);
  }
});

test.each([
  ['Object.defineProperty({}, "verdict", { value: "PASS" })', "verdict"],
  ['{ [Symbol("trust")]: true }', "trust"],
  ['new (class { hideLemma() { return false; } })()', "plain object"],
  ['{ get title() { throw new Error("unexpected read"); } }', "data property"],
])("--view rejects invalid properties before evaluating hooks in %s", async (body, reason) => {
  const file = join(makeTemp("lean-view-shape-"), "view.ts");
  writeFileSync(file, `export default ${body};`);
  const result = await loadAndValidateView(file);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toContain(reason);
});

test("a hook cannot clear the target flag to hide the audited theorem", async () => {
  const file = join(makeTemp("lean-view-target-"), "view.ts");
  writeFileSync(file, 'export default { hideLemma(info) { info.isTarget = info.isDoubtAncestor = false; return true; } };');
  const loaded = await loadAndValidateView(file);
  if (!loaded.ok) throw new Error(loaded.error);
  const { document, analysis } = evaluateFactsDocument(makeBaseFacts());
  const applied = applyViewOverlay(document, analysis, loaded.value);
  expect(applied.ok).toBe(false);
  if (!applied.ok) expect(applied.error).toContain("target theorem");
});

test("invalid export shapes, missing files, and non-erasable enum syntax under Node are rejected", async () => {
  const dir = makeTemp("lean-view-bad-");
  const missing = await loadAndValidateView(join(dir, "nope.ts"));
  expect(missing.ok).toBe(false);

  const nonDefault = join(dir, "no-default.ts");
  writeFileSync(nonDefault, "export const helper = 1;\n", "utf8");
  expect((await loadAndValidateView(nonDefault)).ok).toBe(false);

  const badHook = join(dir, "bad-hook.ts");
  writeFileSync(badHook, "export default { hideLemma: 42 };\n", "utf8");
  expect((await loadAndValidateView(badHook)).ok).toBe(false);

  const enumView = join(dir, "enum-view.ts");
  writeFileSync(enumView, "export enum Mode { A }\nexport default { title: 'x' };\n", "utf8");
  const nodeCheck = spawnSync(
    "node",
    [
      "--input-type=module",
      "-e",
      `import { loadAndValidateView } from ${JSON.stringify(pathToFileURL(join(import.meta.dirname, "../skills/engineering/formal-verification/scripts/view.ts")).href)}; const res = await loadAndValidateView(${JSON.stringify(enumView)}); console.log(JSON.stringify(res));`,
    ],
    { encoding: "utf8", timeout: 15000 },
  );
  if (nodeCheck.error) throw nodeCheck.error;
  expect(nodeCheck.status).toBe(0);
  const parsed = JSON.parse(nodeCheck.stdout.trim()) as { ok: boolean; error?: string };
  expect(parsed.ok).toBe(false);
  expect(parsed.error).toContain("erasable TypeScript");
});
