import { STANDARD_AXIOMS } from "./schema.ts";
import type {
  DeclarationFact,
  DependencyEdge,
  DoubtPathStep,
  FactsDocument,
  TrustEscapeFlag,
  TrustFinding,
  TrustFindingCategory,
} from "./schema.ts";

const STANDARD_AXIOM_SET = new Set<string>(STANDARD_AXIOMS);

const ESCAPE_TO_CATEGORY: Readonly<Record<TrustEscapeFlag, TrustFindingCategory>> = {
  unsafe: "unsafe",
  partial: "partial",
  implemented_by: "implemented-by",
  extern: "extern",
  csimp: "csimp",
};

export function isNativeAxiom(name: string): boolean {
  if (name === "Lean.ofReduceBool" || name === "Lean.ofReduceNat" || name === "Lean.trustCompiler") {
    return true;
  }
  if (/(?:^|\.)_native\..*ax_/.test(name)) {
    return true;
  }
  if (name.includes("native_decide") || name.endsWith("._nativeAx")) {
    return true;
  }
  return false;
}

export function isStandardAxiom(name: string): boolean {
  return STANDARD_AXIOM_SET.has(name);
}

/**
 * The kernel checks imported `Init` definitions such as `Nat.add` in `Init.Prelude`.
 * The report lists their runtime compiler attributes without a trust finding.
 * This exception excludes local declarations, other modules, `unsafe`, `partial`,
 * `opaque`, and `axiom` escapes.
 */
export function isCoreStdlibCompilerAttr(decl: DeclarationFact, escape: TrustEscapeFlag): boolean {
  if (!decl.isImported) return false;
  const mod = decl.moduleName;
  if (mod !== "Init" && !mod?.startsWith("Init.")) return false;
  if (decl.kind !== "def") return false;
  return escape === "extern" || escape === "implemented_by" || escape === "csimp";
}

export interface TargetResolution {
  readonly ok: boolean;
  readonly target: string;
  readonly declaration?: DeclarationFact;
  readonly blockedReasons: readonly string[];
}

export function resolveAuditTarget(facts: FactsDocument): TargetResolution {
  const blocked: string[] = [];
  if (facts.moduleHeader) {
    blocked.push("The format 2 extractor cannot process the Lean module header in the target file.");
  }

  const requested = facts.request.theorem.trim();
  if (!requested) {
    blocked.push("Missing target theorem selector.");
    return { ok: false, target: "", blockedReasons: blocked };
  }

  // Extract.lean prefers an exact local name. Saved candidates cannot hide a second local suffix.
  const locals = facts.declarations.filter((d) => !d.isImported);
  let matched = locals.find((d) => d.name === requested);
  if (!matched) {
    const names = new Set([...locals.map((d) => d.name), ...facts.targetCandidates]);
    const candidatePool = [...names].filter((name) => name.endsWith(`.${requested}`));

    if (candidatePool.length === 0) {
      blocked.push(`No local declaration matches "${requested}".`);
      return { ok: false, target: requested, blockedReasons: blocked };
    }
    if (candidatePool.length > 1) {
      blocked.push(`Ambiguous target suffix "${requested}". Specify one of these names: ${candidatePool.toSorted().join(", ")}.`);
      return { ok: false, target: requested, blockedReasons: blocked };
    }
    matched = locals.find((d) => d.name === candidatePool[0]);
    if (!matched) {
      blocked.push(`Target declaration "${candidatePool[0]!}" is missing from extracted local declarations.`);
      return { ok: false, target: candidatePool[0]!, blockedReasons: blocked };
    }
  }

  if (facts.declarations.filter((d) => d.name === matched.name).length > 1) {
    blocked.push(`Duplicate target declaration "${matched.name}".`);
  }
  if (facts.targetCandidates.length !== 1 || facts.targetCandidates[0] !== matched.name) {
    blocked.push(`The only expected target candidate is "${matched.name}". Recorded candidates: ${facts.targetCandidates.join(", ") || "(none)"}.`);
  }
  if (facts.target !== matched.name) {
    blocked.push(`Recorded target "${facts.target}" disagrees with resolved theorem "${matched.name}".`);
  }
  for (const root of facts.proofRoots) {
    if (root.declaration !== matched.name) {
      blocked.push(`Proof root "${root.id}" names "${root.declaration}" instead of resolved theorem "${matched.name}".`);
    }
  }
  // Extract.lean prints the same declaration type for both fields of a term proof.
  if (matched.statement !== undefined) {
    for (const node of facts.proofNodes) {
      if (node.parentId !== null || node.kind !== "term" || !node.termEvidence) continue;
      if (node.termEvidence.expectedType !== matched.statement) {
        blocked.push(`Checked term at root "${node.rootId}" disagrees with the recorded statement of "${matched.name}".`);
      }
    }
  }
  if (matched.kind !== "theorem") {
    blocked.push(`Target "${matched.name}" is not a theorem. Declaration kind: ${matched.kind}.`);
  }
  if (matched.escapes.includes("unsafe")) {
    blocked.push(`The record identifies target theorem "${matched.name}" as unsafe.`);
  }

  return {
    ok: blocked.length === 0,
    target: matched.name,
    declaration: matched,
    blockedReasons: blocked,
  };
}

export interface ClosureResult {
  readonly reachable: ReadonlySet<string>;
  readonly shortestPaths: ReadonlyMap<string, readonly DoubtPathStep[]>;
  readonly closureEdges: readonly DependencyEdge[];
}

export function computeDependencyClosure(
  target: string,
  edges: readonly DependencyEdge[],
): ClosureResult {
  const outgoing = new Map<string, DependencyEdge[]>();
  for (const edge of edges) {
    const list = outgoing.get(edge.from) ?? [];
    list.push(edge);
    outgoing.set(edge.from, list);
  }
  for (const list of outgoing.values()) {
    // Prefer proof edges over def edges when path lengths tie for readability.
    list.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "proof" ? -1 : 1;
      return a.to < b.to ? -1 : a.to > b.to ? 1 : 0;
    });
  }

  const reachable = new Set<string>([target]);
  const shortestPaths = new Map<string, readonly DoubtPathStep[]>([
    [target, [{ declaration: target, edgeKind: "start" }]],
  ]);
  const queue: string[] = [target];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentPath = shortestPaths.get(current)!;
    for (const edge of outgoing.get(current) ?? []) {
      if (reachable.has(edge.to)) continue;
      reachable.add(edge.to);
      shortestPaths.set(edge.to, [...currentPath, { declaration: edge.to, edgeKind: edge.kind }]);
      queue.push(edge.to);
    }
  }

  const closureEdges = edges.filter((edge) => reachable.has(edge.from) && reachable.has(edge.to));
  return { reachable, shortestPaths, closureEdges };
}

export function formatDoubtPath(path: readonly DoubtPathStep[]): string {
  return path
    .map((step, index) => {
      if (index === 0) return step.declaration;
      return step.edgeKind === "def" ? `-[via def]-> ${step.declaration}` : `-[proof]-> ${step.declaration}`;
    })
    .join(" ");
}

export interface TrustAnalysis {
  readonly resolution: TargetResolution;
  readonly closure: ClosureResult;
  readonly findings: readonly TrustFinding[];
  readonly graphDerivedAxioms: readonly string[];
  readonly doubtDeclarations: ReadonlySet<string>;
  readonly doubtAncestors: ReadonlySet<string>;
  readonly blockedReasons: readonly string[];
}

export function computeDoubtAncestors(
  target: string,
  edges: readonly DependencyEdge[],
  doubtDeclarations: ReadonlySet<string>,
): Set<string> {
  const reverse = new Map<string, string[]>();
  for (const edge of edges) {
    const parents = reverse.get(edge.to) ?? [];
    parents.push(edge.from);
    reverse.set(edge.to, parents);
  }
  const protectedSet = new Set<string>();
  if (target) protectedSet.add(target);
  const queue: string[] = [...doubtDeclarations];
  for (const d of doubtDeclarations) protectedSet.add(d);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const parent of reverse.get(cur) ?? []) {
      if (protectedSet.has(parent)) continue;
      protectedSet.add(parent);
      queue.push(parent);
    }
  }
  return protectedSet;
}

export function analyzeTrust(facts: FactsDocument): TrustAnalysis {
  const resolution = resolveAuditTarget(facts);
  const target = resolution.target;
  const blockedReasons: string[] = [...resolution.blockedReasons];

  if (!target) {
    return {
      resolution,
      closure: { reachable: new Set(), shortestPaths: new Map(), closureEdges: [] },
      findings: [],
      graphDerivedAxioms: [],
      doubtDeclarations: new Set(),
      doubtAncestors: new Set(),
      blockedReasons,
    };
  }

  const closure = computeDependencyClosure(target, facts.edges);
  const byName = new Map<string, DeclarationFact>();
  for (const decl of facts.declarations) {
    if (!closure.reachable.has(decl.name)) continue;
    if (decl.name !== target && byName.has(decl.name)) {
      blockedReasons.push(`Duplicate dependency declaration "${decl.name}".`);
    }
    byName.set(decl.name, decl);
  }
  const findings: TrustFinding[] = [];
  const doubtDeclarations = new Set<string>();
  const graphAxiomSet = new Set<string>();
  const classifiedAxiomFindings = new Set<string>();
  let nextFindingId = 1;

  const pushFinding = (
    category: TrustFindingCategory,
    declaration: string,
    detail: string,
    span: DeclarationFact["span"] | undefined,
  ): void => {
    doubtDeclarations.add(declaration);
    const path = closure.shortestPaths.get(declaration) ?? [{ declaration, edgeKind: "start" as const }];
    findings.push({
      id: `F${String(nextFindingId++).padStart(3, "0")}`,
      category,
      declaration,
      detail,
      span,
      path,
    });
  };

  // A final Lean context can contain open goals without an "unsolved goals" diagnostic.
  const rootDeclarations = new Map(facts.proofRoots.map((root) => [root.id, root.declaration]));
  const finalOpenGoals = new Map<string, Set<string>>();
  for (const state of facts.proofEvidence?.finalStates ?? []) {
    const name = rootDeclarations.get(state.rootId);
    if (!name || state.finalOpenMVars.length === 0) continue;
    const goals = finalOpenGoals.get(name) ?? new Set<string>();
    for (const id of state.finalOpenMVars) goals.add(id);
    finalOpenGoals.set(name, goals);
  }

  // The closure visits the target first, then dependencies in breadth-first order.
  for (const name of closure.reachable) {
    const decl = byName.get(name);
    if (!decl) continue;

    // A declaration summary can identify a finding. It cannot establish a path.
    if (decl.kind === "axiom") graphAxiomSet.add(decl.name);

    // Show the failed tactic before any open goals or synthetic sorry it caused.
    for (const failure of decl.failingTactics) {
      classifiedAxiomFindings.add("sorryAx");
      pushFinding("synthetic-sorry-error", name, `Failing tactic in ${name}: ${failure.message}`, failure.span ?? decl.span);
    }

    const terminalGoals = finalOpenGoals.get(name);
    const openGoals = terminalGoals ? new Set([...decl.openGoals, ...terminalGoals]) : decl.openGoals;
    for (const goal of openGoals) {
      pushFinding("open-goal", name, `Open goal in ${name}: ${goal}`, decl.span);
    }

    for (const span of decl.explicitSorrySpans) {
      classifiedAxiomFindings.add("sorryAx");
      pushFinding("sorry", name, `Explicit sorry in ${name}.`, span);
    }

    for (const span of decl.syntheticSorrySpans) {
      classifiedAxiomFindings.add("sorryAx");
      pushFinding("synthetic-sorry-error", name, `Synthetic sorryAx (elaboration error) in ${name}.`, span);
    }

    for (const escape of decl.escapes) {
      if (isCoreStdlibCompilerAttr(decl, escape)) continue;
      pushFinding(
        ESCAPE_TO_CATEGORY[escape],
        name,
        `Declaration ${name} uses trust escape "${escape}".`,
        decl.span,
      );
    }

    if (decl.kind === "axiom" && !isStandardAxiom(decl.name) && decl.name !== "sorryAx") {
      classifiedAxiomFindings.add(decl.name);
      if (isNativeAxiom(decl.name)) {
        pushFinding("native-axiom", name, `The proof depends on the native or compiler axiom "${decl.name}".`, decl.span);
      } else {
        pushFinding("custom-axiom", name, `The proof depends on the nonstandard axiom "${decl.name}".`, decl.span);
      }
    }
  }

  // The extractor can mark every step and goal for one declaration-level error.
  // Keep a single finding when the more precise declaration diagnostic is absent.
  if (resolution.ok) {
    for (const [status, category] of [["sorry", "sorry"], ["error", "synthetic-sorry-error"]] as const) {
      if (findings.some((f) => f.declaration === target && f.category === category)) continue;
      const marked = facts.proofNodes.find((node) => node.status === status)
        ?? facts.proofGoals.find((goal) => goal.status === status);
      if (!marked) continue;
      classifiedAxiomFindings.add("sorryAx");
      pushFinding(category, target, `Proof evidence "${marked.id}" has status ${status}.`, resolution.declaration?.span);
    }
  }

  // For each remaining nonstandard axiom, find a declaration whose children do not report it.
  const outgoingMap = new Map<string, string[]>();
  for (const edge of closure.closureEdges) {
    const list = outgoingMap.get(edge.from) ?? [];
    list.push(edge.to);
    outgoingMap.set(edge.from, list);
  }
  const hasChildWithAxiom = (declName: string, axiomName: string): boolean => {
    const children = outgoingMap.get(declName) ?? [];
    return children.some((child) => {
      const childDecl = byName.get(child);
      return childDecl !== undefined && (childDecl.name === axiomName || childDecl.axioms.includes(axiomName));
    });
  };

  for (const name of closure.reachable) {
    const decl = byName.get(name);
    if (!decl) continue;
    for (const ax of new Set(decl.axioms)) {
      if (isStandardAxiom(ax)) continue;
      if (classifiedAxiomFindings.has(ax)) continue;
      if (hasChildWithAxiom(name, ax)) continue;
      classifiedAxiomFindings.add(ax);
      if (ax === "sorryAx") {
        pushFinding("sorry", name, `${name} depends on sorryAx. The evidence lacks the location of the sorry.`, decl.span);
      } else if (isNativeAxiom(ax)) {
        pushFinding("native-axiom", name, `${name} depends on the native or compiler axiom "${ax}".`, decl.span);
      } else {
        pushFinding("custom-axiom", name, `${name} depends on the nonstandard axiom "${ax}".`, decl.span);
      }
    }
  }

  // Report any collected nonstandard axiom that still lacks a finding.
  for (const ax of facts.collectedAxioms) {
    if (isStandardAxiom(ax)) continue;
    if (classifiedAxiomFindings.has(ax)) continue;
    if (ax === "sorryAx") {
      pushFinding("sorry", target, `Collected axioms include sorryAx.`, resolution.declaration?.span);
    } else if (isNativeAxiom(ax)) {
      pushFinding("native-axiom", target, `The collected axioms include the native or compiler axiom "${ax}".`, resolution.declaration?.span);
    } else {
      pushFinding("custom-axiom", target, `The collected axioms include the nonstandard axiom "${ax}".`, resolution.declaration?.span);
    }
  }

  if (facts.replay.status === "rejected") {
    // Keep the audited declaration for format 2. Replay also covers declarations
    // outside its closure, so it supplies no dependency path or target location.
    findings.push({
      id: `F${String(nextFindingId).padStart(3, "0")}`,
      category: "replay-rejection",
      declaration: target,
      detail: "Replay of the module and its imports reported a rejection. See section 6 for the recorded evidence.",
      path: [],
    });
  } else if (facts.replay.status === "failed") {
    blockedReasons.push(facts.replay.detail ?? "leanchecker --fresh failed or crashed during kernel replay.");
  }

  const doubtAncestors = computeDoubtAncestors(target, closure.closureEdges, doubtDeclarations);
  const graphDerivedAxioms = [...graphAxiomSet].toSorted();

  return {
    resolution,
    closure,
    findings,
    graphDerivedAxioms,
    doubtDeclarations,
    doubtAncestors,
    blockedReasons,
  };
}
