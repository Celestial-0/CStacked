import { expect, test } from "bun:test";
import { LEMMA_BUDGET_CAP, PROOF_BUDGET_CAP, renderCharts } from "../skills/engineering/formal-verification/scripts/charts.ts";
import { evaluateFactsDocument } from "../skills/engineering/formal-verification/scripts/report.ts";
import type { RenderedCharts } from "../skills/engineering/formal-verification/scripts/report.ts";
import type { DeclarationFact, DependencyEdge, ProofGoal, ProofNode } from "../skills/engineering/formal-verification/scripts/schema.ts";
import { makeBaseFacts, makeCleanShape, makeDecl, makeSpan } from "./helpers/lean-audit-fixtures.ts";

function renderSafeCharts(...args: Parameters<typeof renderCharts>): RenderedCharts {
  const result = renderCharts(...args);
  if (!result.ok) throw new Error(`Expected safe chart rendering, got ${result.code}: ${result.error}`);
  return result.charts;
}

test("Clean, Mutual, and EquationArms emit valid Mermaid with groups and edge kinds", () => {
  const clean = evaluateFactsDocument(makeCleanShape("Clean"));
  const cleanCharts = renderSafeCharts(clean.document, clean.analysis);
  expect(cleanCharts.lemmasMermaid).toContain("flowchart TD");
  expect(cleanCharts.proofMermaid).toContain("flowchart TD");
  expect(cleanCharts.lemmaBudget.drawn).toBe(2);
  expect(cleanCharts.lemmaBudget.hidden).toBe(0);

  const mutual = evaluateFactsDocument(makeCleanShape("Mutual"));
  const mutualCharts = renderSafeCharts(mutual.document, mutual.analysis);
  expect(mutualCharts.lemmasMermaid).toContain("subgraph");
  expect(mutualCharts.lemmasMermaid).toContain("mutual: parity");

  const eq = evaluateFactsDocument(makeCleanShape("EquationArms"));
  const eqCharts = renderSafeCharts(eq.document, eq.analysis);
  expect(eqCharts.proofMermaid).toContain("arm 0");
  expect(eqCharts.proofMermaid).toContain("arm n+1");
});

test("TermMode omits proof.mmd and a mixed proof reports which steps the chart omits", () => {
  const term = evaluateFactsDocument(makeCleanShape("TermMode"));
  const termCharts = renderSafeCharts(term.document, term.analysis);
  expect(termCharts.proofMermaid).toBeUndefined();
  expect(termCharts.proofBudget).toBeUndefined();

  const mixed = evaluateFactsDocument(
    makeBaseFacts({
      declarations: [makeDecl("Demo.clean", { axioms: [], hasTermModePortion: true })],
      collectedAxioms: [],
      proofRoots: [
        { id: "r1", kind: "tactic", declaration: "Demo.clean", rootNodeId: "n1", coverage: "partial", partialCoverageNote: "Term subexpression skipped." },
      ],
    }),
  );
  const mixedCharts = renderSafeCharts(mixed.document, mixed.analysis);
  expect(mixedCharts.proofMermaid).toContain("Partial coverage:");
  expect(mixedCharts.partialCoverageNotes?.length).toBeGreaterThanOrEqual(1);
});

test("BranchFold and InlineSubproof fold clean blocks while protecting marked or differing subtrees", () => {
  const bf = evaluateFactsDocument(makeCleanShape("BranchFold"));
  const bfCharts = renderSafeCharts(bf.document, bf.analysis);
  expect(bfCharts.proofMermaid).toContain("folded 3 clean branches");
  expect(bfCharts.proofBudget?.total).toBe(4);
  expect(bfCharts.proofBudget?.drawn).toBe(2);
  expect(bfCharts.proofBudget?.hidden).toBe(2);

  // A different branch key keeps the third branch separate.
  const diffGoals = makeCleanShape("BranchFold");
  const diffNodes = diffGoals.proofNodes.map((n) => (n.id === "c3" ? { ...n, branchKey: "Q y" } : n));
  const diffEvaluated = evaluateFactsDocument({ ...diffGoals, proofNodes: diffNodes });
  const diffCharts = renderSafeCharts(diffEvaluated.document, diffEvaluated.analysis);
  expect(diffCharts.proofMermaid).toContain("folded 2 clean branches");
  expect(diffCharts.proofBudget?.drawn).toBe(3);

  // A repeated hint or tactic name cannot hide a different proof obligation.
  for (const change of [{ statement: "P y" }, { hypotheses: ["ok : P x", "extra : True"] }]) {
    const proofGoals = diffGoals.proofGoals.map((g) => g.id === "g3" ? { ...g, ...change } : g);
    const different = evaluateFactsDocument({ ...diffGoals, proofGoals });
    expect(renderSafeCharts(different.document, different.analysis).proofBudget?.drawn).toBe(3);
  }
  const custom = renderSafeCharts(bf.document, bf.analysis, { proofDetails: new Map([["c2", "distinct case"]]) });
  expect(custom.proofMermaid).toContain("distinct case");

  // The chart keeps the branch with a sorry separate from the two clean branches.
  const marked = makeCleanShape("BranchFold");
  const markedNodes = marked.proofNodes.map((n) => (n.id === "c2" || n.id === "root" ? { ...n, status: "sorry" as const } : n));
  const markedEvaluated = evaluateFactsDocument({ ...marked, proofNodes: markedNodes });
  expect(markedEvaluated.document.consistency.every((c) => c.passed)).toBe(true);
  const markedCharts = renderSafeCharts(markedEvaluated.document, markedEvaluated.analysis);
  expect(markedCharts.proofMermaid).toContain("case b");
  expect(markedCharts.proofMermaid).toContain("folded 2 clean branches");

  // Only a clean subproof inside the parent step can appear inline.
  const inlined = evaluateFactsDocument(makeCleanShape("InlineSubproof"));
  const inlinedCharts = renderSafeCharts(inlined.document, inlined.analysis);
  expect(inlinedCharts.proofMermaid).toContain("(inlined: have h : Q := by trivial)");
  expect(inlinedCharts.proofBudget?.drawn).toBe(1);
  expect(inlinedCharts.proofBudget?.hidden).toBe(1);

  for (const span of [undefined, inlined.document.proofNodes[0]!.span, makeSpan("Demo.lean", 2, 3)]) {
    const proofNodes = inlined.document.proofNodes.map((n) => n.id === "sub" ? { ...n, span } : n);
    expect(renderSafeCharts({ ...inlined.document, proofNodes }, inlined.analysis).proofBudget?.drawn).toBe(2);
  }

  const dirtyInline = makeCleanShape("InlineSubproof");
  const dirtyNodes = dirtyInline.proofNodes.map((n) => ({ ...n, status: "error" as const }));
  const dirtyEval = evaluateFactsDocument({ ...dirtyInline, proofNodes: dirtyNodes });
  expect(dirtyEval.document.consistency.every((c) => c.passed)).toBe(true);
  const dirtyCharts = renderSafeCharts(dirtyEval.document, dirtyEval.analysis);
  expect(dirtyCharts.proofMermaid).not.toContain("(inlined:");
});

test("budget overflow keeps target, every doubt, and every doubt ancestor past 60/40 nominal caps", () => {
  const decls: DeclarationFact[] = [makeDecl("Demo.target", { axioms: ["sorryAx"] })];
  const edges: DependencyEdge[] = [];
  // The target has 10 clean leaves and a chain of 65 declarations. The last declaration contains a sorry.
  let prev = "Demo.target";
  for (let i = 1; i <= 65; i++) {
    const name = `Demo.chain${String(i).padStart(2, "0")}`;
    const isLeafDoubt = i === 65;
    decls.push(
      makeDecl(name, {
        kind: i % 2 === 0 ? "def" : "theorem",
        axioms: ["sorryAx"],
        explicitSorrySpans: isLeafDoubt ? [makeSpan("Demo.lean", 100 + i, 1)] : [],
      }),
    );
    edges.push({ from: prev, to: name, kind: i % 2 === 0 ? "def" : "proof" });
    prev = name;
  }
  for (let i = 1; i <= 10; i++) {
    const name = `Demo.cleanLeaf${i}`;
    decls.push(makeDecl(name, { axioms: [] }));
    edges.push({ from: "Demo.target", to: name, kind: "proof" });
  }

  // The proof has 46 nodes, from step 0 to step 45. Step 45 contains a sorry.
  const goals: ProofGoal[] = [];
  const pnodes: ProofNode[] = [];
  for (let i = 0; i <= 45; i++) {
    goals.push({ id: `g${i}`, mvarId: `g${i}`, rootId: "r1", statement: `S${i}`, hypotheses: [], status: i === 45 ? "sorry" : "proof" });
    pnodes.push({
      id: `p${i}`,
      rootId: "r1",
      parentId: i === 0 ? null : `p${i - 1}`,
      parentRelation: i === 0 ? undefined : "successor",
      kind: "tactic",
      label: `step ${i}`,
      goalsBefore: [`g${i}`],
      goalsAfter: i === 45 ? [] : [`g${i + 1}`],
      status: i === 45 ? "sorry" : "proof",
      transitionEvidence: {
        source: "offline-fixture",
        before: [{ id: `g${i}`, state: "open" }],
        after: i === 45 ? [] : [{ id: `g${i + 1}`, state: "open" }],
        mctxAfter: Array.from({ length: 46 }, (_, index) => ({
          id: `g${index}`,
          state: index <= i ? "assigned" as const : index === i + 1 ? "open" as const : "missing" as const,
        })),
        closedMVars: [`g${i}`],
      },
    });
  }
  // Give each ancestor the same status as the final step.
  const consistentNodes = pnodes.map((n) => ({ ...n, status: "sorry" as const }));

  const evaluated = evaluateFactsDocument(
    makeBaseFacts({
      target: "Demo.target",
      targetCandidates: ["Demo.target"],
      request: { targetPath: "Demo.lean", theorem: "Demo.target", assumptions: [] },
      declarations: decls,
      edges,
      collectedAxioms: ["sorryAx"],
      proofGoals: goals,
      proofNodes: consistentNodes,
      proofRoots: [{ id: "r1", kind: "tactic", declaration: "Demo.target", rootNodeId: "p0", coverage: "complete" }],
    }),
  );

  expect(evaluated.document.verdict).toBe("ISSUES");
  const charts = renderSafeCharts(evaluated.document, evaluated.analysis);
  expect(charts.lemmaBudget.nominalCap).toBe(LEMMA_BUDGET_CAP);
  expect(charts.lemmaBudget.doubtOverride).toBe(true);
  expect(charts.lemmaBudget.drawn).toBe(66);
  expect(charts.lemmaBudget.hidden).toBe(10);
  expect(charts.lemmaBudget.total).toBe(76);
  expect(charts.lemmasMermaid).toContain("The chart limit hides 10 dependencies.");
  expect(charts.lemmasMermaid).not.toContain("indirect");
  const withView = renderSafeCharts(evaluated.document, evaluated.analysis, {
    hiddenCleanLemmas: new Set(["Demo.cleanLeaf1", "Demo.cleanLeaf2"]),
  });
  expect(withView.lemmaBudget).toMatchObject({ drawn: 66, hidden: 10, viewHidden: 2 });
  expect(withView.lemmasMermaid).toContain("2 hidden dependencies. The chart limit hides 8 dependencies.");
  expect(withView.lemmasMermaid).not.toContain("indirect");
  expect(charts.lemmasMermaid).toContain("Demo.target");
  expect(charts.lemmasMermaid).toContain("Demo.chain65");
  expect(charts.lemmasMermaid).toContain("via def (doubt)");

  expect(charts.proofBudget?.nominalCap).toBe(PROOF_BUDGET_CAP);
  expect(charts.proofBudget?.doubtOverride).toBe(true);
  expect(charts.proofBudget?.drawn).toBe(46);
  expect(charts.proofBudget?.hidden).toBe(0);
  expect(charts.proofBudget?.total).toBe(46);
  expect(charts.proofMermaid).toContain("step 45");
});

test("direct chart rendering rejects a fabricated overlay that hides shortest doubt evidence", () => {
  const evaluated = evaluateFactsDocument(
    makeBaseFacts({
      target: "Demo.root",
      targetCandidates: ["Demo.root"],
      request: { targetPath: "Demo.lean", theorem: "Demo.root", assumptions: [] },
      declarations: [
        makeDecl("Demo.root", { axioms: [] }),
        makeDecl("Demo.mid", { kind: "def", axioms: [] }),
        makeDecl("Demo.bad", {
          axioms: ["sorryAx"],
          explicitSorrySpans: [makeSpan("Demo.lean", 9, 1)],
        }),
      ],
      edges: [
        { from: "Demo.root", to: "Demo.mid", kind: "def" },
        { from: "Demo.mid", to: "Demo.bad", kind: "proof" },
      ],
      collectedAxioms: ["sorryAx"],
    }),
  );

  for (const declaration of ["Demo.root", "Demo.mid", "Demo.bad"] as const) {
    const result = renderCharts(evaluated.document, evaluated.analysis, {
      hiddenCleanLemmas: new Set([declaration]),
    });

    expect(result.ok, declaration).toBe(false);
    if (result.ok) throw new Error(`Expected ${declaration} to be protected.`);
    expect(result.code, declaration).toBe("unsafe-overlay");
    expect(result.error, declaration).toContain(declaration);
  }
});

test("direct chart rendering rejects bridged edges that sever a shortest doubt path", () => {
  const evaluated = evaluateFactsDocument(
    makeBaseFacts({
      target: "Demo.root",
      targetCandidates: ["Demo.root"],
      request: { targetPath: "Demo.lean", theorem: "Demo.root", assumptions: [] },
      declarations: [
        makeDecl("Demo.root", { axioms: [] }),
        makeDecl("Demo.mid", { kind: "def", axioms: [] }),
        makeDecl("Demo.bad", {
          axioms: ["sorryAx"],
          explicitSorrySpans: [makeSpan("Demo.lean", 9, 1)],
        }),
      ],
      edges: [
        { from: "Demo.root", to: "Demo.mid", kind: "def" },
        { from: "Demo.mid", to: "Demo.bad", kind: "proof" },
      ],
      collectedAxioms: ["sorryAx"],
    }),
  );
  const result = renderCharts(evaluated.document, evaluated.analysis, { bridgedEdges: [] });

  expect(result.ok).toBe(false);
  if (result.ok) throw new Error("Expected omitted shortest-path edges to be rejected.");
  expect(result.code).toBe("unsafe-overlay");
  expect(result.error).toContain("bridgedEdges");
});

test("direct chart rendering returns a structured failure for malformed overlay collections", () => {
  const evaluated = evaluateFactsDocument(makeCleanShape("Clean"));
  const result = renderCharts(evaluated.document, evaluated.analysis, {
    hiddenCleanLemmas: {} as ReadonlySet<string>,
  });

  expect(result.ok).toBe(false);
  if (result.ok) throw new Error("Expected malformed overlay to be rejected.");
  expect(result.code).toBe("invalid-overlay");
  expect(result.error).toContain("hiddenCleanLemmas");
});
