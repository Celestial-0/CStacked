import type { DeclarationFact, EvidenceKind, FactsDocument, ProofEvidence, ProofGoal, ProofMVarEvidence, ProofNode, ProofRoot } from "../../skills/engineering/formal-verification/scripts/schema.ts";

export function makeSpan(file = "Demo.lean", line = 1, column = 1) {
  return { file, line, column };
}

export function makeDecl(name: string, overrides: Partial<DeclarationFact> = {}): DeclarationFact {
  return {
    name,
    kind: "theorem",
    isImported: false,
    isMeta: false,
    span: makeSpan(),
    statement: `${name} : True`,
    rawStatement: `theorem ${name} : True`,
    axioms: [],
    escapes: [],
    explicitSorrySpans: [],
    syntheticSorrySpans: [],
    openGoals: [],
    failingTactics: [],
    ...overrides,
  };
}

function makeOfflineProofEvidence(
  evidenceKind: EvidenceKind,
  goals: readonly ProofGoal[],
  nodes: readonly ProofNode[],
  roots: readonly ProofRoot[],
): { readonly proofNodes: readonly ProofNode[]; readonly proofEvidence: ProofEvidence } {
  const source: "offline-fixture" | "offline-stub" = evidenceKind === "offline-stub" ? "offline-stub" : "offline-fixture";
  const goalById = new Map(goals.map((goal) => [goal.id, goal]));
  const stateFor = (id: string): ProofMVarEvidence["state"] => {
    const status = goalById.get(id)?.status;
    if (status === "proof" || status === "sorry") return "assigned";
    if (status === "open" || status === "error") return "open";
    return "missing";
  };
  const finalStates = roots.map((root) => {
    const rootGoals = goals.filter((goal) => goal.rootId === root.id);
    const rootNodes = nodes.filter((node) => node.rootId === root.id);
    const ids = new Set(rootGoals.map((goal) => goal.mvarId));
    for (const node of rootNodes) {
      for (const id of [...node.goalsBefore, ...node.goalsAfter]) ids.add(id);
    }
    const mvars = [...ids].toSorted().map((id) => ({ id, state: stateFor(id) }));
    return {
      rootId: root.id,
      source,
      mvars,
      finalOpenMVars: mvars.filter((mvar) => mvar.state === "open").map((mvar) => mvar.id),
    } as const;
  });

  const proofNodes = nodes.map((node) => {
    if (node.kind === "term") {
      return {
        ...node,
        termEvidence: node.termEvidence ?? {
          source,
          expression: node.label || "offline fixture term",
          expectedType: goalById.get(node.goalsBefore[0] ?? "")?.statement ?? "True",
          checked: true,
        },
      };
    }
    if (node.transitionEvidence) return node;
    const before = node.goalsBefore.map((id) => ({ id, state: "open" as const }));
    const after = node.goalsAfter.map((id) => ({ id, state: "open" as const }));
    const mctxAfter = finalStates.find((state) => state.rootId === node.rootId)?.mvars ?? [];
    const mctxAfterById = new Map(mctxAfter.map((mvar) => [mvar.id, mvar.state]));
    const closedMVars = node.goalsBefore.filter((id) => !node.goalsAfter.includes(id)
      && (mctxAfterById.get(id) === "assigned" || mctxAfterById.get(id) === "delayed-assigned"));
    return {
      ...node,
      transitionEvidence: { source, before, after, mctxAfter, closedMVars },
    };
  });
  return { proofNodes, proofEvidence: { finalStates } };
}

export function makeBaseFacts(overrides: Partial<FactsDocument> = {}): FactsDocument {
  const facts: FactsDocument = {
    format: 2,
    evidenceKind: "offline-fixture",
    moduleHeader: false,
    target: "Demo.clean",
    targetCandidates: ["Demo.clean"],
    request: {
      targetPath: "Demo.lean",
      theorem: "Demo.clean",
      promise: "Target holds for all valid inputs.",
      harm: "An invalid claim could bypass safety checks.",
      assumptions: ["Host Lean kernel is sound."],
    },
    toolchain: {
      toolchainRaw: "leanprover/lean4:v4.37.1",
      toolchainPin: "v4.37.1",
      toolchainDigest: "sha256:0000000000000000000000000000000000000000000000000000000000000000",
      resolutionSource: "none",
      os: "win32",
      arch: "x64",
      allowlistStatus: "untested",
    },
    snapshot: {
      isolationMode: "direct-read",
      cleanupStatus: "not-needed",
      fileHashes: { "Demo.lean": "sha256:1111111111111111111111111111111111111111111111111111111111111111" },
    },
    declarations: [
      makeDecl("Demo.clean", { axioms: ["propext"] }),
    ],
    edges: [],
    collectedAxioms: ["propext"],
    proofGoals: [
      { id: "g1", mvarId: "g1", rootId: "r1", statement: "True", hypotheses: [], status: "proof" },
    ],
    proofNodes: [
      {
        id: "n1",
        rootId: "r1",
        parentId: null,
        kind: "tactic",
        label: "trivial",
        span: makeSpan("Demo.lean", 2, 3),
        goalsBefore: ["g1"],
        goalsAfter: [],
        status: "proof",
      },
    ],
    proofRoots: [
      { id: "r1", kind: "tactic", declaration: overrides.target ?? "Demo.clean", rootNodeId: "n1", coverage: "complete" },
    ],
    proofEvidence: {
      finalStates: [
        { rootId: "r1", source: "offline-fixture", mvars: [{ id: "g1", state: "assigned" }], finalOpenMVars: [] },
      ],
    },
    diagnostics: [],
    findings: [],
    replay: { status: "unavailable", detail: "Offline fixture; replay not executed." },
    consistency: [],
    outsideTcb: [],
    commands: ["offline-fixture"],
    limits: [],
    verdict: "PASS",
    exitCode: 0,
    blockedReasons: [],
    ...overrides,
  };
  const offlineEvidence = makeOfflineProofEvidence(facts.evidenceKind, facts.proofGoals, facts.proofNodes, facts.proofRoots);
  return {
    ...facts,
    proofNodes: facts.proofEvidence === overrides.proofEvidence ? facts.proofNodes : offlineEvidence.proofNodes,
    proofEvidence: overrides.proofEvidence ?? offlineEvidence.proofEvidence,
  };
}

export function makeCleanShape(shape: "Clean" | "TermMode" | "BranchFold" | "EquationArms" | "InlineSubproof" | "Mutual"): FactsDocument {
  if (shape === "Clean") {
    return makeBaseFacts({
      declarations: [
        makeDecl("Demo.clean", { moduleName: "Demo", axioms: ["propext", "Classical.choice", "Quot.sound"] }),
        makeDecl("Demo.helper", { moduleName: "Demo", axioms: ["propext"] }),
      ],
      edges: [{ from: "Demo.clean", to: "Demo.helper", kind: "proof" }],
      collectedAxioms: ["Classical.choice", "Quot.sound", "propext"],
    });
  }
  if (shape === "TermMode") {
    return makeBaseFacts({
      target: "Demo.termOnly",
      targetCandidates: ["Demo.termOnly"],
      request: { targetPath: "Demo.lean", theorem: "Demo.termOnly", assumptions: [] },
      declarations: [makeDecl("Demo.termOnly", {
        moduleName: "Demo", statement: "2 + 2 = 4", rawStatement: "theorem Demo.termOnly : 2 + 2 = 4 := rfl",
      })],
      collectedAxioms: [],
      proofGoals: [],
      proofNodes: [
        {
          id: "term-root",
          rootId: "r1",
          parentId: null,
          kind: "term",
          label: "checked term",
          goalsBefore: [],
          goalsAfter: [],
          status: "proof",
          termEvidence: { source: "offline-fixture", expression: "rfl", expectedType: "2 + 2 = 4", checked: true },
        },
      ],
      proofRoots: [
        { id: "r1", kind: "term", declaration: "Demo.termOnly", rootNodeId: "term-root", coverage: "complete" },
      ],
    });
  }
  if (shape === "BranchFold") {
    const proofGoals: ProofGoal[] = [
      { id: "g0", mvarId: "g0", rootId: "r1", statement: "P x", hypotheses: ["ok : P x", "h : Color"], status: "proof" },
      { id: "g1", mvarId: "g1", rootId: "r1", statement: "P x", hypotheses: ["ok : P x"], status: "proof" },
      { id: "g2", mvarId: "g2", rootId: "r1", statement: "P x", hypotheses: ["ok : P x"], status: "proof" },
      { id: "g3", mvarId: "g3", rootId: "r1", statement: "P x", hypotheses: ["ok : P x"], status: "proof" },
    ];
    const proofNodes: ProofNode[] = [
      { id: "root", rootId: "r1", parentId: null, kind: "tactic", label: "cases h <;> exact ok", goalsBefore: ["g0"], goalsAfter: [], status: "proof" },
      {
        id: "c1", rootId: "r1", parentId: "root", parentRelation: "nested", kind: "tactic", label: "exact ok",
        goalsBefore: ["g1"], goalsAfter: [], status: "proof", branchKey: "P x", edgeLabel: "case a",
        transitionEvidence: {
          source: "offline-fixture", before: [{ id: "g1", state: "open" }], after: [], closedMVars: ["g1"],
          mctxAfter: [{ id: "g0", state: "assigned" }, { id: "g1", state: "assigned" }, { id: "g2", state: "open" }, { id: "g3", state: "open" }],
        },
      },
      {
        id: "c2", rootId: "r1", parentId: "root", parentRelation: "nested", kind: "tactic", label: "exact ok",
        goalsBefore: ["g2"], goalsAfter: [], status: "proof", branchKey: "P x", edgeLabel: "case b",
        transitionEvidence: {
          source: "offline-fixture", before: [{ id: "g2", state: "open" }], after: [], closedMVars: ["g2"],
          mctxAfter: [{ id: "g0", state: "assigned" }, { id: "g1", state: "assigned" }, { id: "g2", state: "assigned" }, { id: "g3", state: "open" }],
        },
      },
      { id: "c3", rootId: "r1", parentId: "root", parentRelation: "nested", kind: "tactic", label: "exact ok", goalsBefore: ["g3"], goalsAfter: [], status: "proof", branchKey: "P x", edgeLabel: "case c" },
    ];
    const proofRoots: ProofRoot[] = [
      { id: "r1", kind: "tactic", declaration: "Demo.branchFold", rootNodeId: "root", coverage: "complete" },
    ];
    return makeBaseFacts({
      target: "Demo.branchFold",
      targetCandidates: ["Demo.branchFold"],
      request: { targetPath: "Demo.lean", theorem: "Demo.branchFold", assumptions: [] },
      declarations: [makeDecl("Demo.branchFold", { moduleName: "Demo", axioms: [] })],
      collectedAxioms: [],
      proofGoals,
      proofNodes,
      proofRoots,
    });
  }
  if (shape === "EquationArms") {
    return makeBaseFacts({
      target: "Demo.eqArms",
      targetCandidates: ["Demo.eqArms"],
      request: { targetPath: "Demo.lean", theorem: "Demo.eqArms", assumptions: [] },
      declarations: [makeDecl("Demo.eqArms", { moduleName: "Demo", axioms: [] })],
      collectedAxioms: [],
      proofGoals: [
        { id: "g0", mvarId: "g0", rootId: "r1", statement: "f n = n", hypotheses: [], status: "proof" },
        { id: "g1", mvarId: "g1", rootId: "r1", statement: "f 0 = 0", hypotheses: [], status: "proof" },
        { id: "g2", mvarId: "g2", rootId: "r1", statement: "f (n + 1) = n + 1", hypotheses: [], status: "proof" },
      ],
      proofNodes: [
        { id: "root", rootId: "r1", parentId: null, kind: "equation-arm", label: "equation arms", goalsBefore: ["g0"], goalsAfter: [], status: "proof" },
        {
          id: "a1", rootId: "r1", parentId: "root", parentRelation: "nested", kind: "equation-arm", label: "| 0 => rfl",
          goalsBefore: ["g1"], goalsAfter: [], status: "proof", edgeLabel: "arm 0",
          transitionEvidence: {
            source: "offline-fixture", before: [{ id: "g1", state: "open" }], after: [], closedMVars: ["g1"],
            mctxAfter: [{ id: "g0", state: "assigned" }, { id: "g1", state: "assigned" }, { id: "g2", state: "open" }],
          },
        },
        { id: "a2", rootId: "r1", parentId: "root", parentRelation: "nested", kind: "equation-arm", label: "| n + 1 => rfl", goalsBefore: ["g2"], goalsAfter: [], status: "proof", edgeLabel: "arm n+1" },
      ],
      proofRoots: [{ id: "r1", kind: "equation", declaration: "Demo.eqArms", rootNodeId: "root", coverage: "complete" }],
    });
  }
  if (shape === "InlineSubproof") {
    return makeBaseFacts({
      target: "Demo.inlineProof",
      targetCandidates: ["Demo.inlineProof"],
      request: { targetPath: "Demo.lean", theorem: "Demo.inlineProof", assumptions: [] },
      declarations: [makeDecl("Demo.inlineProof", { moduleName: "Demo", axioms: [] })],
      collectedAxioms: [],
      proofGoals: [
        { id: "g0", mvarId: "g0", rootId: "r1", statement: "P", hypotheses: [], status: "proof" },
        { id: "g1", mvarId: "g1", rootId: "r1", statement: "Q", hypotheses: [], status: "proof" },
      ],
      proofNodes: [
        { id: "root", rootId: "r1", parentId: null, kind: "block", label: "by", span: { ...makeSpan("Demo.lean", 1, 1), endLine: 3, endColumn: 10 }, goalsBefore: ["g0"], goalsAfter: [], status: "proof" },
        {
          id: "sub",
          rootId: "r1",
          parentId: "root",
          parentRelation: "nested",
          kind: "tactic",
          label: "have h : Q := by trivial",
          span: { ...makeSpan("Demo.lean", 2, 3), endLine: 2, endColumn: 27 },
          goalsBefore: ["g1"],
          goalsAfter: [],
          status: "proof",
          inlineCandidate: true,
          transitionEvidence: {
            source: "offline-fixture", before: [{ id: "g1", state: "open" }], after: [], closedMVars: ["g1"],
            mctxAfter: [{ id: "g0", state: "open" }, { id: "g1", state: "assigned" }],
          },
        },
      ],
      proofRoots: [{ id: "r1", kind: "tactic", declaration: "Demo.inlineProof", rootNodeId: "root", coverage: "complete" }],
    });
  }
  // Mutual
  return makeBaseFacts({
    target: "Demo.evenOk",
    targetCandidates: ["Demo.evenOk"],
    request: { targetPath: "Demo.lean", theorem: "Demo.evenOk", assumptions: [] },
    declarations: [
      makeDecl("Demo.evenOk", { moduleName: "Demo.Parity", mutualGroup: "parity", axioms: [] }),
      makeDecl("Demo.oddOk", { moduleName: "Demo.Parity", mutualGroup: "parity", axioms: [] }),
    ],
    edges: [
      { from: "Demo.evenOk", to: "Demo.oddOk", kind: "proof" },
      { from: "Demo.oddOk", to: "Demo.evenOk", kind: "proof" },
    ],
    collectedAxioms: [],
    proofGoals: [{ id: "g1", mvarId: "g1", rootId: "r1", statement: "EvenOk n", hypotheses: [], status: "proof" }],
    proofNodes: [{ id: "n1", rootId: "r1", parentId: null, kind: "tactic", label: "exact oddOk", goalsBefore: ["g1"], goalsAfter: [], status: "proof" }],
    proofRoots: [{ id: "r1", kind: "tactic", declaration: "Demo.evenOk", rootNodeId: "n1", coverage: "complete" }],
  });
}
