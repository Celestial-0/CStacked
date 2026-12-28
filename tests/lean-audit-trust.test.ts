import { expect, test } from "bun:test";
import { evaluateFactsDocument, renderReportMarkdown } from "../skills/engineering/formal-verification/scripts/report.ts";
import { formatDoubtPath } from "../skills/engineering/formal-verification/scripts/trust.ts";
import { validateFactsDocument } from "../skills/engineering/formal-verification/scripts/schema.ts";
import { makeBaseFacts, makeCleanShape, makeDecl, makeSpan } from "./helpers/lean-audit-fixtures.ts";

test.each(["Clean", "TermMode", "BranchFold", "EquationArms", "InlineSubproof", "Mutual"] as const)(
  "clean shape %s yields PASS (exit 0)",
  (shape) => {
    const { document } = evaluateFactsDocument(makeCleanShape(shape));
    expect(document.verdict).toBe("PASS");
    expect(document.exitCode).toBe(0);
    expect(document.findings).toHaveLength(0);
    expect(document.consistency.every((c) => c.passed)).toBe(true);
    expect(document.limits.some((l) => l.includes("Offline fixture"))).toBe(true);
  },
);

const complete = { status: "complete", summarizedImports: [] } as const;

test("removing only the helper-to-propext edge blocks the audit even with unchanged summaries", () => {
  const facts = makeBaseFacts({
    declarations: [
      makeDecl("Demo.clean", { axioms: ["propext"] }),
      makeDecl("Demo.mid", { kind: "def", axioms: ["propext"] }),
      makeDecl("propext", { kind: "axiom", isImported: true }),
    ],
    edges: [
      { from: "Demo.clean", to: "Demo.mid", kind: "def" },
      { from: "Demo.mid", to: "propext", kind: "proof" },
    ],
  });
  for (const dependencyCoverage of [undefined, complete]) {
    const intact = { ...facts, dependencyCoverage };
    expect(evaluateFactsDocument(intact).document.verdict).toBe("PASS");
    const broken = { ...intact, edges: intact.edges.slice(0, 1) };
    const { analysis, document } = evaluateFactsDocument(broken);
    expect(analysis.closure.reachable.has("propext")).toBe(false);
    expect(document.verdict).toBe("BLOCKED");
    expect(document.exitCode).toBe(2);
    expect(analysis.graphDerivedAxioms).toEqual([]);
    expect(document.consistency.find((c) => c.name === "proof-tree")?.passed).toBe(true);
    expect(document.consistency.find((c) => c.name === "axiom-closure")?.passed).toBe(false);
    expect(document.blockedReasons.join(" ")).toContain("propext");
  }
  // A second route from the target cannot establish the helper's own claim.
  const bypass = evaluateFactsDocument({
    ...facts, dependencyCoverage: complete,
    edges: [facts.edges[0]!, { from: "Demo.clean", to: "propext", kind: "proof" }],
  });
  expect(bypass.document.verdict).toBe("BLOCKED");
  expect(bypass.document.blockedReasons.join(" ")).toContain("Demo.mid");
});

test("axiom reachability cannot distinguish a redundant edge from an omitted edge", () => {
  const facts = makeBaseFacts({
    dependencyCoverage: complete,
    declarations: [
      makeDecl("Demo.clean", { axioms: ["propext"] }),
      makeDecl("Demo.helper", { axioms: ["propext"] }),
      makeDecl("Demo.bridge", { axioms: ["propext"] }),
      makeDecl("propext", { kind: "axiom", isImported: true }),
    ],
    edges: [
      { from: "Demo.clean", to: "Demo.helper", kind: "proof" },
      { from: "Demo.helper", to: "Demo.bridge", kind: "proof" },
      { from: "Demo.bridge", to: "propext", kind: "proof" },
      { from: "Demo.helper", to: "propext", kind: "proof" },
    ],
  });
  expect(evaluateFactsDocument(facts).document.verdict).toBe("PASS");
  const indirect = evaluateFactsDocument({ ...facts, edges: facts.edges.slice(0, 3) });
  expect(indirect.document.verdict).toBe("PASS");
  expect(indirect.analysis.closure.shortestPaths.get("propext")?.map((step) => step.declaration))
    .toEqual(["Demo.clean", "Demo.helper", "Demo.bridge", "propext"]);
  expect(evaluateFactsDocument({ ...facts, edges: facts.edges.slice(0, 2) }).document.verdict).toBe("BLOCKED");
});

test("dependency coverage is independent of proof-root coverage and distinguishes summary-only facts", () => {
  const facts = makeBaseFacts();
  const legacy = evaluateFactsDocument(facts);
  expect(legacy.document.verdict).toBe("PASS");
  expect(legacy.analysis.graphDerivedAxioms).toEqual([]);
  expect(renderReportMarkdown(legacy.document)).toContain("Summary only: propext");
  const missing = evaluateFactsDocument({ ...facts, dependencyCoverage: complete });
  expect(missing.document.verdict).toBe("BLOCKED");
  expect(missing.document.blockedReasons.join(" ")).toContain("propext");
  const partial = evaluateFactsDocument(makeBaseFacts({
    dependencyCoverage: { ...complete, status: "partial" },
    declarations: [makeDecl("Demo.clean")], collectedAxioms: [],
  }));
  expect(partial.document.verdict).toBe("BLOCKED");
  expect(partial.document.blockedReasons.join(" ")).toContain("partial");
  expect(validateFactsDocument({ ...facts, dependencyCoverage: { ...complete, status: "maybe" } }).ok).toBe(false);
  expect(validateFactsDocument({ ...facts, dependencyCoverage: { ...complete, summarizedImports: [42] } }).ok).toBe(false);
});

test("only an explicit reachable import can supply a boundary in complete evidence", () => {
  const dependencyCoverage = { ...complete, summarizedImports: ["Lib.rule"] };
  const facts = makeBaseFacts({
    dependencyCoverage,
    declarations: [
      makeDecl("Demo.clean", { axioms: ["Lib.oracle"] }),
      makeDecl("Lib.rule", { isImported: true, axioms: ["Lib.oracle"] }),
    ],
    edges: [{ from: "Demo.clean", to: "Lib.rule", kind: "proof" }],
    collectedAxioms: ["Lib.oracle"],
    replay: { status: "rejected", detail: "Kernel rejected the proof." },
  });
  expect(validateFactsDocument(facts).ok).toBe(true);
  const accepted = evaluateFactsDocument(facts).document;
  expect(accepted.verdict).toBe("ISSUES");
  expect(accepted.findings.map((f) => f.category)).toEqual(["custom-axiom", "replay-rejection"]);
  expect(accepted.findings[0]?.declaration).toBe("Lib.rule");
  expect(accepted.limits.join(" ")).toContain("Lib.rule");
  for (const change of [
    { edges: [] },
    { dependencyCoverage: complete },
    { dependencyCoverage: { ...complete, summarizedImports: ["Demo.clean"] } },
    { declarations: facts.declarations.map((d) => ({ ...d, isImported: false })) },
  ]) {
    const blocked = evaluateFactsDocument({ ...facts, ...change }).document;
    expect(blocked.verdict).toBe("BLOCKED");
    expect(blocked.findings.map((f) => f.category)).toEqual(["custom-axiom", "replay-rejection"]);
  }
});

test("local sorry and synthetic failing tactic return ISSUES with distinct categories", () => {
  const localSorry = evaluateFactsDocument(
    makeBaseFacts({
      declarations: [
        makeDecl("Demo.clean", { axioms: ["sorryAx"], explicitSorrySpans: [makeSpan("Demo.lean", 4, 3)] }),
      ],
      collectedAxioms: ["sorryAx"],
    }),
  ).document;
  expect(localSorry.verdict).toBe("ISSUES");
  expect(localSorry.exitCode).toBe(1);
  expect(localSorry.findings[0]?.category).toBe("sorry");
  expect(localSorry.findings[0]?.span?.line).toBe(4);

  const errorTactic = evaluateFactsDocument(
    makeBaseFacts({
      declarations: [
        makeDecl("Demo.clean", {
          axioms: ["sorryAx"],
          syntheticSorrySpans: [makeSpan("Demo.lean", 7, 5)],
          failingTactics: [{ message: "unsolved goals", span: makeSpan("Demo.lean", 7, 5) }],
        }),
      ],
      collectedAxioms: ["sorryAx"],
    }),
  ).document;
  expect(errorTactic.verdict).toBe("ISSUES");
  expect(errorTactic.exitCode).toBe(1);
  expect(errorTactic.findings.every((f) => f.category === "synthetic-sorry-error")).toBe(true);
});

test.each(["theorem", "def", "opaque", "inductive"] as const)(
  "transitive sorry through %s reports shortest path preserving via-def edge kind",
  (kind) => {
    const edgeKind = kind === "theorem" ? "proof" : "def";
    const { document } = evaluateFactsDocument(
      makeBaseFacts({
        declarations: [
          makeDecl("Demo.clean", { axioms: ["sorryAx"] }),
          makeDecl("Demo.helper", {
            kind,
            axioms: ["sorryAx"],
            explicitSorrySpans: [makeSpan("Helpers.lean", 12, 5)],
          }),
        ],
        edges: [{ from: "Demo.clean", to: "Demo.helper", kind: edgeKind }],
        collectedAxioms: ["sorryAx"],
      }),
    );
    expect(document.verdict).toBe("ISSUES");
    expect(document.exitCode).toBe(1);
    expect(document.findings[0]?.category).toBe("sorry");
    const pathText = formatDoubtPath(document.findings[0]!.path);
    expect(pathText).toContain(edgeKind === "def" ? "-[via def]-> Demo.helper" : "-[proof]-> Demo.helper");
  },
);

test("the report leads with an open target goal and keeps the generated error and dependency findings", () => {
  const { document } = evaluateFactsDocument(
    makeBaseFacts({
      declarations: [
        makeDecl("Array.mk", { isImported: true, kind: "constructor", escapes: ["extern"] }),
        makeDecl("Demo.clean", { openGoals: ["⊢ x = y"], syntheticSorrySpans: [makeSpan()] }),
      ],
      edges: [{ from: "Demo.clean", to: "Array.mk", kind: "def" }],
      collectedAxioms: [],
    }),
  );
  expect(document.verdict).toBe("ISSUES");
  expect(document.findings.map((f) => f.category)).toEqual(["open-goal", "synthetic-sorry-error", "extern"]);
  expect(renderReportMarkdown(document).split("## 2. Statement")[0]).toContain("open-goal");
});

test.each([["sorry", "sorry"], ["error", "synthetic-sorry-error"]] as const)(
  "the %s marker in proof evidence survives missing declaration diagnostics", (status, category) => {
    const facts = makeBaseFacts();
    const proofNodes = facts.proofNodes.map((node) => ({ ...node, status }));
    const proofGoals = facts.proofGoals.map((goal) => ({ ...goal, status }));
    for (const evidence of [{ proofNodes }, { proofGoals }, { proofNodes, proofGoals }]) {
      const { document } = evaluateFactsDocument({ ...facts, ...evidence });
      expect(document.verdict).toBe("ISSUES");
      expect(document.findings.map((f) => [f.declaration, f.category])).toEqual([[facts.target, category]]);
    }
  },
);

test("a checked term cannot also be open", () => {
  const term = makeCleanShape("TermMode");
  const proofNodes = term.proofNodes.map((node) => ({ ...node, status: "open" as const }));
  const { document } = evaluateFactsDocument({ ...term, proofNodes });
  expect(document.verdict).toBe("BLOCKED");
  expect(document.blockedReasons.join(" ")).toContain("term-root");
});

test("conflicting declarations for a reachable helper block both input orders", () => {
  const facts = makeCleanShape("Clean");
  const duplicate = makeDecl("Demo.helper", { escapes: ["partial"], axioms: ["propext"] });
  for (const declarations of [[...facts.declarations, duplicate], [duplicate, ...facts.declarations]]) {
    const { document } = evaluateFactsDocument({ ...facts, declarations });
    expect(document.verdict).toBe("BLOCKED");
    expect(document.blockedReasons.join(" ")).toMatch(/Duplicate.*Demo\.helper/);
  }
});

test.each([
  ["native_decide generated axiom", "Demo._native.native_decide.ax_1", "native-axiom"],
  ["Lean.ofReduceBool", "Lean.ofReduceBool", "native-axiom"],
  ["Lean.ofReduceNat", "Lean.ofReduceNat", "native-axiom"],
  ["Lean.trustCompiler", "Lean.trustCompiler", "native-axiom"],
  ["custom axiom", "MyLib.trustedOracle", "custom-axiom"],
] as const)("axiom %s classifies as %s (exit 1)", (_label, axiomName, expectedCategory) => {
  const { document } = evaluateFactsDocument(
    makeBaseFacts({
      declarations: [
        makeDecl("Demo.clean", { axioms: [axiomName] }),
        makeDecl(axiomName, { kind: "axiom", isImported: true, axioms: [] }),
      ],
      edges: [{ from: "Demo.clean", to: axiomName, kind: "proof" }],
      collectedAxioms: [axiomName],
    }),
  );
  expect(document.verdict).toBe("ISSUES");
  expect(document.exitCode).toBe(1);
  expect(document.findings.some((f) => f.category === expectedCategory)).toBe(true);
});

test.each([
  ["unsafe", "unsafe"],
  ["partial", "partial"],
  ["implemented_by", "implemented-by"],
  ["extern", "extern"],
  ["csimp", "csimp"],
] as const)("in-closure trust escape %s returns ISSUES (%s)", (flag, expectedCategory) => {
  const { document } = evaluateFactsDocument(
    makeBaseFacts({
      declarations: [
        makeDecl("Demo.clean", { axioms: [] }),
        makeDecl("Demo.escapeHelper", { kind: "def", escapes: [flag], axioms: [] }),
      ],
      edges: [{ from: "Demo.clean", to: "Demo.escapeHelper", kind: "def" }],
      collectedAxioms: [],
    }),
  );
  expect(document.verdict).toBe("ISSUES");
  expect(document.exitCode).toBe(1);
  expect(document.findings.some((f) => f.category === expectedCategory)).toBe(true);
});

test("negative control: unused partial and unsafe helpers outside target closure stay PASS", () => {
  const { document } = evaluateFactsDocument(
    makeBaseFacts({
      declarations: [
        makeDecl("Demo.clean", { axioms: ["propext"] }),
        makeDecl("Demo.unusedPartial", { kind: "def", escapes: ["partial"] }),
        makeDecl("Demo.unusedUnsafe", { kind: "def", escapes: ["unsafe"] }),
      ],
      edges: [],
      collectedAxioms: ["propext"],
    }),
  );
  expect(document.verdict).toBe("PASS");
  expect(document.exitCode).toBe(0);
  expect(document.findings).toHaveLength(0);
});

test.each([
  ["ambiguous suffix", { target: "dup", request: { theorem: "dup", assumptions: [] }, targetCandidates: ["A.dup", "B.dup"], declarations: [makeDecl("A.dup"), makeDecl("B.dup")], collectedAxioms: [] }],
  ["missing target", { target: "missing", request: { theorem: "missing", assumptions: [] }, targetCandidates: [], declarations: [makeDecl("Demo.clean")], collectedAxioms: [] }],
  ["non-theorem target", { target: "Demo.myDef", request: { theorem: "Demo.myDef", assumptions: [] }, targetCandidates: ["Demo.myDef"], declarations: [makeDecl("Demo.myDef", { kind: "def" })], collectedAxioms: [] }],
  ["unsafe target", { target: "Demo.bad", request: { theorem: "Demo.bad", assumptions: [] }, targetCandidates: ["Demo.bad"], declarations: [makeDecl("Demo.bad", { escapes: ["unsafe"] })], collectedAxioms: [] }],
  ["module header", { moduleHeader: true }],
  ["axiom-closure mismatch", { collectedAxioms: ["propext", "Classical.choice"] }],
] as const)("BLOCKED shape: %s exits 2", (_label, overrides) => {
  const { document } = evaluateFactsDocument(makeBaseFacts(overrides));
  expect(document.verdict).toBe("BLOCKED");
  expect(document.exitCode).toBe(2);
  expect(document.blockedReasons.length).toBeGreaterThan(0);
});

test("proof-tree invariant violations return BLOCKED", () => {
  // Unknown goal
  const unknownGoal = evaluateFactsDocument(makeBaseFacts({
    proofNodes: [{ id: "n1", rootId: "r1", parentId: null, kind: "tactic", label: "trivial", goalsBefore: ["missing-goal"], goalsAfter: [], status: "proof" }],
  })).document;
  expect(unknownGoal.exitCode).toBe(2);
  expect(unknownGoal.consistency.find((c) => c.name === "proof-tree")?.passed).toBe(false);

  // Vanished root node
  const vanishedRoot = evaluateFactsDocument(makeBaseFacts({
    proofRoots: [{ id: "r1", kind: "tactic", declaration: "Demo.clean", rootNodeId: null, coverage: "complete" }],
  })).document;
  expect(vanishedRoot.exitCode).toBe(2);

  // Cycle
  const cyclic = evaluateFactsDocument(makeBaseFacts({
    proofNodes: [
      { id: "a", rootId: "r1", parentId: "b", kind: "tactic", label: "a", goalsBefore: ["g1"], goalsAfter: [], status: "proof" },
      { id: "b", rootId: "r1", parentId: "a", kind: "tactic", label: "b", goalsBefore: ["g1"], goalsAfter: [], status: "proof" },
    ],
  })).document;
  expect(cyclic.exitCode).toBe(2);

  // Duplicate / multiply-parented node
  const dupNode = evaluateFactsDocument(makeBaseFacts({
    proofNodes: [
      { id: "n1", rootId: "r1", parentId: null, kind: "tactic", label: "a", goalsBefore: ["g1"], goalsAfter: [], status: "proof" },
      { id: "n1", rootId: "r1", parentId: null, kind: "tactic", label: "b", goalsBefore: ["g1"], goalsAfter: [], status: "proof" },
    ],
  })).document;
  expect(dupNode.exitCode).toBe(2);

  // Closed step with open final goal
  const openAfter = evaluateFactsDocument(makeBaseFacts({
    proofNodes: [{ id: "n1", rootId: "r1", parentId: null, kind: "tactic", label: "skip", goalsBefore: ["g1"], goalsAfter: ["g1"], status: "proof" }],
  })).document;
  expect(openAfter.exitCode).toBe(2);

  // Proved leaf without closing goal transition
  const unclosedLeaf = evaluateFactsDocument(makeBaseFacts({
    proofNodes: [{ id: "n1", rootId: "r1", parentId: null, kind: "tactic", label: "noop", goalsBefore: [], goalsAfter: [], status: "proof" }],
  })).document;
  expect(unclosedLeaf.exitCode).toBe(2);
});

test("proof-tree rejects an apparent close that conflicts with the final goal status", () => {
  const contradictedClose = evaluateFactsDocument(makeBaseFacts({
    proofGoals: [
      { id: "g1", mvarId: "g1", rootId: "r1", statement: "True", hypotheses: [], status: "open" },
    ],
    proofNodes: [
      { id: "n1", rootId: "r1", parentId: null, kind: "tactic", label: "trivial", goalsBefore: ["g1"], goalsAfter: [], status: "proof" },
    ],
    proofRoots: [
      { id: "r1", kind: "tactic", declaration: "Demo.clean", rootNodeId: "n1", coverage: "complete" },
    ],
  })).document;

  expect(contradictedClose.exitCode).toBe(2);
  expect(contradictedClose.consistency.find((check) => check.name === "proof-tree")?.passed).toBe(false);
});

test("proof-tree rejects orphan nodes and child goals without an observed transition", () => {
  const orphaned = evaluateFactsDocument(makeBaseFacts({
    proofNodes: [
      { id: "n1", rootId: "r1", parentId: null, kind: "tactic", label: "trivial", goalsBefore: ["g1"], goalsAfter: [], status: "proof" },
      { id: "orphan", rootId: "r1", parentId: null, kind: "tactic", label: "unreachable", goalsBefore: ["g1"], goalsAfter: [], status: "proof" },
    ],
  })).document;
  expect(orphaned.exitCode).toBe(2);
  expect(orphaned.consistency.find((check) => check.name === "proof-tree")?.details.join(" ")).toContain("unreachable");

  const absentTransition = evaluateFactsDocument(makeBaseFacts({
    proofNodes: [
      { id: "n1", rootId: "r1", parentId: null, kind: "tactic", label: "unobserved", goalsBefore: ["g1"], goalsAfter: [], status: "proof" },
    ],
    proofEvidence: {
      finalStates: [
        { rootId: "r1", source: "offline-fixture", mvars: [{ id: "g1", state: "assigned" }], finalOpenMVars: [] },
      ],
    },
  })).document;
  expect(absentTransition.exitCode).toBe(2);
  expect(absentTransition.consistency.find((check) => check.name === "proof-tree")?.details.join(" ")).toContain("no observed before/after");
});

test("proof-tree blocks a nested child closure contradicted by its parent's final context", () => {
  // The InfoTree records this child inside the parent. Its assignment must therefore
  // remain assigned in the parent's after-context, unlike a later successor's work.
  const facts = makeBaseFacts({
    proofGoals: [
      { id: "g0", mvarId: "g0", rootId: "r1", statement: "P", hypotheses: [], status: "proof" },
      { id: "g1", mvarId: "g1", rootId: "r1", statement: "Q", hypotheses: [], status: "proof" },
      { id: "g2", mvarId: "g2", rootId: "r1", statement: "R", hypotheses: [], status: "proof" },
    ],
    proofNodes: [
      {
        id: "parent", rootId: "r1", parentId: null, kind: "tactic", label: "build continuation",
        goalsBefore: ["g0"], goalsAfter: ["g2"], status: "open",
        transitionEvidence: {
          source: "offline-fixture",
          before: [{ id: "g0", state: "open" }],
          after: [{ id: "g2", state: "open" }],
          mctxAfter: [
            { id: "g0", state: "assigned" },
            { id: "g1", state: "open" },
            { id: "g2", state: "open" },
          ],
          closedMVars: ["g0"],
        },
      },
      {
        id: "nested-child", rootId: "r1", parentId: "parent", parentRelation: "nested", kind: "tactic", label: "close nested goal",
        goalsBefore: ["g1"], goalsAfter: [], status: "proof",
        transitionEvidence: {
          source: "offline-fixture",
          before: [{ id: "g1", state: "open" }],
          after: [],
          mctxAfter: [
            { id: "g0", state: "assigned" },
            { id: "g1", state: "assigned" },
            { id: "g2", state: "open" },
          ],
          closedMVars: ["g1"],
        },
      },
      {
        id: "successor-child", rootId: "r1", parentId: "parent", parentRelation: "successor", kind: "tactic", label: "close continuation",
        goalsBefore: ["g2"], goalsAfter: [], status: "proof",
        transitionEvidence: {
          source: "offline-fixture",
          before: [{ id: "g2", state: "open" }],
          after: [],
          mctxAfter: [
            { id: "g0", state: "assigned" },
            { id: "g1", state: "assigned" },
            { id: "g2", state: "assigned" },
          ],
          closedMVars: ["g2"],
        },
      },
    ],
    proofRoots: [
      { id: "r1", kind: "tactic", declaration: "Demo.clean", rootNodeId: "parent", coverage: "complete" },
    ],
    proofEvidence: {
      finalStates: [
        {
          rootId: "r1",
          source: "offline-fixture",
          mvars: [
            { id: "g0", state: "assigned" },
            { id: "g1", state: "assigned" },
            { id: "g2", state: "assigned" },
          ],
          finalOpenMVars: [],
        },
      ],
    },
  });
  expect(validateFactsDocument(facts).ok).toBe(true);
  const { document } = evaluateFactsDocument(facts);
  expect(document.exitCode).toBe(2);
  expect(document.consistency.find((check) => check.name === "proof-tree")?.details).toEqual([
    'Nested node "nested-child" closes goal "g1". The state of this goal after parent "parent" is open.',
  ]);
});

test.each([
  ["successor", 2],
  ["nested", 0],
] as const)("proof-tree distinguishes a %s child from an enclosing closing tactic", (parentRelation, expectedExit) => {
  const facts = makeBaseFacts({
    proofNodes: [
      {
        id: "n1", rootId: "r1", parentId: null, kind: "tactic", label: "trivial",
        goalsBefore: ["g1"], goalsAfter: [], status: "proof",
      },
      {
        id: "n2", rootId: "r1", parentId: "n1", parentRelation, kind: "tactic", label: "apply True.intro",
        goalsBefore: ["g1"], goalsAfter: [], status: "proof",
      },
    ],
  });
  expect(validateFactsDocument(facts).ok).toBe(true);
  const { document } = evaluateFactsDocument(facts);
  expect(document.exitCode).toBe(expectedExit);
  expect(document.consistency.find((check) => check.name === "proof-tree")?.details).toEqual(
    expectedExit === 2
      ? ['Successor node "n2" starts with goal "g1". Parent "n1" does not report this goal as open after the step.']
      : [],
  );
});

test("proof-tree requires an observed parent relation on every child and none on a root", () => {
  const closingChild = (parentRelation?: "nested") => makeBaseFacts({
    proofNodes: [
      {
        id: "n1", rootId: "r1", parentId: null, kind: "tactic", label: "trivial",
        goalsBefore: ["g1"], goalsAfter: [], status: "proof",
      },
      {
        id: "n2", rootId: "r1", parentId: "n1", kind: "tactic", label: "apply True.intro",
        goalsBefore: ["g1"], goalsAfter: [], status: "proof", ...(parentRelation ? { parentRelation } : {}),
      },
    ],
  });
  const missing = evaluateFactsDocument(closingChild()).document;
  expect(missing.exitCode).toBe(2);
  expect(missing.consistency.find((check) => check.name === "proof-tree")?.details).toEqual([
    'Proof node "n2" has no observed parent relation (nested or successor).',
  ]);

  const rootClaim = closingChild("nested");
  const rootWithRelation = evaluateFactsDocument({
    ...rootClaim,
    proofNodes: rootClaim.proofNodes.map((node) => (node.id === "n1" ? { ...node, parentRelation: "successor" as const } : node)),
  }).document;
  expect(rootWithRelation.exitCode).toBe(2);
  expect(rootWithRelation.consistency.find((check) => check.name === "proof-tree")?.details).toEqual([
    'Root proof node "n1" cannot claim a parent relation.',
  ]);
});

test("the contract exposes missing replay and explains how an axiom enters the proof", () => {
  const { document } = evaluateFactsDocument(makeBaseFacts({
    declarations: [
      makeDecl("Demo.clean", { axioms: ["Demo.rule"] }),
      makeDecl("Demo.helper", { kind: "def", axioms: ["Demo.rule"] }),
      makeDecl("Demo.rule", { kind: "axiom", axioms: [] }),
    ],
    edges: [
      { from: "Demo.clean", to: "Demo.helper", kind: "proof" },
      { from: "Demo.helper", to: "Demo.rule", kind: "def" },
    ],
    collectedAxioms: ["Demo.rule"],
    replay: { status: "unavailable" },
  }));
  const report = renderReportMarkdown(document);
  const summary = report.slice(0, report.indexOf("## 2. Statement"));
  expect(summary).toContain("**Verdict:** ISSUES");
  expect(summary).toContain("**Kernel replay:** unavailable");
  expect(summary).toContain("Demo.clean -[proof]-> Demo.helper -[via def]-> Demo.rule");
  expect(summary).toContain("custom-axiom");
  expect(report).toContain("`proof` follows a theorem body");
  expect(report).toContain("`via def` follows a type, constructor or definition");
});

test("multiline Lean diagnostics stay in the same ledger row as the finding and path", () => {
  const message = "unsolved goals\r\ncase | left\n⊢ True";
  const { document } = evaluateFactsDocument(makeBaseFacts({
    declarations: [makeDecl("Demo.clean", { axioms: ["propext"], openGoals: [message] })],
  }));
  const row = renderReportMarkdown(document).split("\n").find((line) => line.startsWith("| F001 |"));
  expect(row).toContain("unsolved goals<br>case \\| left<br>⊢ True | `Demo.clean` |");
  expect(document.findings[0]?.detail).toContain(message);
});

test("report.md is contract-first before any chart section", () => {
  const { document } = evaluateFactsDocument(makeCleanShape("Clean"));
  const md = renderReportMarkdown(document, {
    lemmasMermaid: "flowchart TD\n  A[Demo.clean]\n",
    lemmaBudget: { nominalCap: 60, drawn: 1, hidden: 0, total: 1, doubtOverride: false, viewHidden: 0 },
  });
  expect(md).toContain("### Observed Lean proof-state evidence");
  expect(md).toContain("The Lean kernel is part of the trusted computing base (TCB).");
  expect(md).toContain("Goal `g1`");
  expect(md).toContain("Step `n1`");
  expect(md).toContain("Final root `r1` (offline-fixture)");
  expect(md).not.toContain("**First finding");
  const positions = [
    md.indexOf("**Verdict:**"),
    md.indexOf("## 1. Stated contract and harm"),
    md.indexOf("## 2. Statement and fidelity note"),
    md.indexOf("## 4. Outside-the-TCB checklist"),
    md.indexOf("## 5. Trust ledger and shortest doubt paths"),
    md.indexOf("## 6. Separate kernel replay"),
    md.indexOf("## 7. Provenance, digests, and commands"),
    md.indexOf("## 8. Chart budgets"),
    md.indexOf("## 10. Charts"),
  ];
  for (let i = 0; i < positions.length; i++) {
    expect(positions[i]).toBeGreaterThan(-1);
    if (i > 0) expect(positions[i]!).toBeGreaterThan(positions[i - 1]!);
  }
});
