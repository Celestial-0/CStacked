import type {
  ConsistencyCheck,
  EvidenceKind,
  FactsDocument,
  ProofFinalState,
  ProofGoal,
  ProofMVarEvidence,
  ProofNode,
  ProofRoot,
} from "./schema.ts";
import type { TrustAnalysis } from "./trust.ts";

export function checkAxiomClosure(
  graphDerivedAxioms: readonly string[],
  collectedAxioms: readonly string[],
): ConsistencyCheck {
  const derivedSet = new Set(graphDerivedAxioms);
  const collectedSet = new Set(collectedAxioms);
  const details: string[] = [];

  for (const ax of [...derivedSet].toSorted()) {
    if (!collectedSet.has(ax)) {
      details.push(`The dependency graph includes axiom "${ax}". Lean did not list it in collectedAxioms.`);
    }
  }
  for (const ax of [...collectedSet].toSorted()) {
    if (!derivedSet.has(ax)) {
      details.push(`Lean listed axiom "${ax}" in collectedAxioms. The dependency graph does not account for it.`);
    }
  }

  return {
    name: "axiom-closure",
    passed: details.length === 0,
    details,
  };
}

export function checkDependencyAxioms(
  facts: FactsDocument,
  analysis: TrustAnalysis,
  reachable = analysis.closure.reachable,
): { readonly check: ConsistencyCheck; readonly limits: string[] } {
  const coverage = facts.dependencyCoverage;
  const limits: string[] = [];
  const details: string[] = [];
  const byName = new Map(facts.declarations.map((decl) => [decl.name, decl]));
  const boundaries = new Set(coverage?.summarizedImports);
  const summaryOnly = new Set<string>();
  const sources = new Map<string, string[]>();
  const claims = new Map<string, string[]>();
  const add = (map: Map<string, string[]>, ax: string, name: string): void => {
    const names = map.get(ax) ?? [];
    names.push(name);
    map.set(ax, names);
  };

  if (coverage?.status === "partial") {
    details.push("Dependency coverage is partial. The audit cannot establish all axiom paths.");
  }
  for (const name of boundaries) {
    const decl = byName.get(name);
    if (!decl?.isImported || name === analysis.resolution.target || !reachable.has(name)) {
      details.push(`Invalid summary boundary "${name}". Only reachable imports can supply summaries.`);
      boundaries.delete(name);
    } else {
      limits.push(`Axiom paths stop at the summary for import "${name}". The audit cannot check paths inside this import.`);
    }
  }
  for (const ax of analysis.graphDerivedAxioms) {
    if (reachable.has(ax)) add(sources, ax, ax);
  }
  for (const name of reachable) {
    const decl = byName.get(name);
    if (!decl) {
      details.push(`Dependency "${name}" has no declaration.`);
      continue;
    }
    for (const ax of new Set(decl.axioms)) {
      if (boundaries.has(name)) {
        add(sources, ax, name);
      } else if (!coverage && !byName.has(ax)) {
        // Older fixtures can omit axiom declarations entirely. Never infer a path from this list.
        summaryOnly.add(ax);
      } else {
        add(claims, ax, name);
      }
    }
  }

  // Walk back from each endpoint once, including through mutual dependencies.
  // An alternate route from the target does not prove a helper's own claim.
  const parents = new Map<string, string[]>();
  for (const edge of analysis.closure.closureEdges) add(parents, edge.to, edge.from);
  for (const [ax, names] of claims) {
    const supported = new Set(sources.get(ax));
    for (const child of supported) {
      for (const parent of parents.get(child) ?? []) supported.add(parent);
    }
    for (const name of names) {
      if (!supported.has(name)) details.push(`No dependency path from "${name}" to axiom "${ax}" or a summary boundary for it.`);
    }
  }

  if (!coverage) {
    limits.push("These format 2 facts do not specify dependency coverage.");
    if (summaryOnly.size) limits.push(`Summary only: ${[...summaryOnly].toSorted().join(", ")}. No axiom declarations support these paths.`);
  }
  const comparison = checkAxiomClosure([...sources.keys(), ...summaryOnly], facts.collectedAxioms);
  details.push(...comparison.details);
  return { check: { name: "axiom-closure", passed: details.length === 0, details }, limits };
}

function expectedFixtureSource(evidenceKind: EvidenceKind): "offline-fixture" | "offline-stub" | undefined {
  if (evidenceKind === "offline-fixture") return "offline-fixture";
  if (evidenceKind === "offline-stub") return "offline-stub";
  return undefined;
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const remaining = new Set(left);
  return remaining.size === right.length && right.every((value) => remaining.delete(value));
}

function stateMap(states: readonly ProofMVarEvidence[]): Map<string, ProofMVarEvidence["state"]> {
  return new Map(states.map((state) => [state.id, state.state]));
}

export function checkProofTree(
  goals: readonly ProofGoal[],
  nodes: readonly ProofNode[],
  roots: readonly ProofRoot[],
  finalStates: readonly ProofFinalState[] = [],
  evidenceKind: EvidenceKind = "offline-fixture",
): ConsistencyCheck {
  const details: string[] = [];
  const goalById = new Map<string, ProofGoal>();
  for (const goal of goals) {
    if (goalById.has(goal.id)) {
      details.push(`Duplicate proof goal ID "${goal.id}".`);
    } else {
      goalById.set(goal.id, goal);
    }
    if (goal.id !== goal.mvarId) {
      details.push(`Proof goal "${goal.id}" does not preserve its actual Lean metavariable ID "${goal.mvarId}".`);
    }
  }

  const nodeById = new Map<string, ProofNode>();
  const childrenByParent = new Map<string, ProofNode[]>();
  for (const node of nodes) {
    if (nodeById.has(node.id)) {
      details.push(`Duplicate proof node ID "${node.id}" (multiply-parented or duplicated node).`);
      continue;
    }
    nodeById.set(node.id, node);
  }

  const rootById = new Map<string, ProofRoot>();
  for (const root of roots) {
    if (rootById.has(root.id)) {
      details.push(`Duplicate proof root ID "${root.id}".`);
    } else {
      rootById.set(root.id, root);
    }
    if (root.coverage !== "complete") {
      details.push(`Proof root "${root.id}" has ${root.coverage} coverage${root.partialCoverageNote ? `: ${root.partialCoverageNote}` : "."}`);
    }
  }
  if (roots.length === 0) {
    details.push("The audit record contains no proof root or checked term for the target theorem.");
  }

  for (const node of nodes) {
    const root = rootById.get(node.rootId);
    if (!root) {
      details.push(`Proof node "${node.id}" references missing proof root "${node.rootId}".`);
    }
    if (node.parentId !== null) {
      if (node.parentRelation === undefined) {
        details.push(`Proof node "${node.id}" has no observed parent relation (nested or successor).`);
      }
      const parent = nodeById.get(node.parentId);
      if (!parent) {
        details.push(`Proof node "${node.id}" references missing parent "${node.parentId}".`);
      } else {
        const list = childrenByParent.get(node.parentId) ?? [];
        list.push(node);
        childrenByParent.set(node.parentId, list);
        if (parent.rootId !== node.rootId) {
          details.push(`Proof node "${node.id}" and parent "${parent.id}" disagree about root identity.`);
        }
      }
    } else if (node.parentRelation !== undefined) {
      details.push(`Root proof node "${node.id}" cannot claim a parent relation.`);
    }
    for (const gid of [...node.goalsBefore, ...node.goalsAfter]) {
      const goal = goalById.get(gid);
      if (!goal) {
        details.push(`Proof node "${node.id}" references unknown goal "${gid}".`);
      } else if (goal.rootId !== node.rootId) {
        details.push(`Proof node "${node.id}" references goal "${gid}" from another root.`);
      }
    }
  }

  // Each node must have a path to a declared root. Reject cycles.
  const reportedCycles = new Set<string>();
  for (const node of nodeById.values()) {
    const seen = new Set<string>();
    let current: ProofNode | undefined = node;
    while (current && current.parentId !== null) {
      if (seen.has(current.id)) {
        if (!reportedCycles.has(current.id)) {
          reportedCycles.add(current.id);
          details.push(`The proof tree contains a cycle through node "${current.id}".`);
        }
        break;
      }
      seen.add(current.id);
      current = nodeById.get(current.parentId);
    }
  }

  const rootNodeIds = new Set<string>();
  const reachableNodes = new Set<string>();
  for (const root of roots) {
    if (root.rootNodeId === null) {
      details.push(`Proof root "${root.id}" (${root.kind}) has no observed root node.`);
      continue;
    }
    if (rootNodeIds.has(root.rootNodeId)) {
      details.push(`More than one proof root specifies node "${root.rootNodeId}" as its root node.`);
      continue;
    }
    rootNodeIds.add(root.rootNodeId);
    const rootNode = nodeById.get(root.rootNodeId);
    if (!rootNode) {
      details.push(`Proof root "${root.id}" points to missing node "${root.rootNodeId}".`);
      continue;
    }
    if (rootNode.parentId !== null) {
      details.push(`Proof root "${root.id}" points to non-root node "${root.rootNodeId}" (parent "${rootNode.parentId}").`);
    }
    if (rootNode.rootId !== root.id) {
      details.push(`Proof root "${root.id}" and root node "${rootNode.id}" disagree about root identity.`);
    }
    if ((root.kind === "term" && rootNode.kind !== "term") || (root.kind === "tactic" && rootNode.kind === "term")) {
      details.push(`Proof root "${root.id}" (${root.kind}) disagrees with its ${rootNode.kind} evidence.`);
    }

    const queue = [rootNode.id];
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (reachableNodes.has(id)) continue;
      reachableNodes.add(id);
      for (const child of childrenByParent.get(id) ?? []) queue.push(child.id);
    }
  }
  for (const node of nodeById.values()) {
    if (!reachableNodes.has(node.id)) {
      details.push(`Proof node "${node.id}" is unreachable from every declared proof root.`);
    }
  }

  const finalStateByRoot = new Map<string, { source: ProofFinalState["source"]; states: ReturnType<typeof stateMap> }>();
  for (const finalState of finalStates) {
    const states = stateMap(finalState.mvars);
    if (finalStateByRoot.has(finalState.rootId)) {
      details.push(`Duplicate final metavariable state for proof root "${finalState.rootId}".`);
    } else {
      finalStateByRoot.set(finalState.rootId, { source: finalState.source, states });
    }
    if (!rootById.has(finalState.rootId)) {
      details.push(`Final metavariable state references missing proof root "${finalState.rootId}".`);
    }
    const fixtureSource = expectedFixtureSource(evidenceKind);
    if (fixtureSource && finalState.source !== fixtureSource) {
      details.push(`Proof root "${finalState.rootId}" uses ${finalState.source} evidence in an ${evidenceKind} document.`);
    }
    if (evidenceKind === "live-lean" && finalState.source !== "lean-metavar-context" && finalState.source !== "lean-checked-declaration") {
      details.push(`Live proof root "${finalState.rootId}" lacks Lean final-state evidence.`);
    }
    if (states.size !== finalState.mvars.length) {
      details.push(`Final metavariable state for proof root "${finalState.rootId}" contains duplicate IDs.`);
    }
    if (finalState.mvars.some((mvar) => mvar.state === "missing")) {
      details.push(`Final metavariable state for proof root "${finalState.rootId}" contains a missing metavariable.`);
    }
    const openIds = finalState.mvars.filter((mvar) => mvar.state === "open").map((mvar) => mvar.id);
    if (!sameStrings(openIds, finalState.finalOpenMVars)) {
      details.push(`Final open-goal list for proof root "${finalState.rootId}" disagrees with its final metavariable context.`);
    }
    for (const mvar of finalState.mvars) {
      const goal = goalById.get(mvar.id);
      if (!goal) {
        details.push(`Final metavariable "${mvar.id}" has no extracted proof goal record.`);
      }
      if (goal && goal.rootId !== finalState.rootId) {
        details.push(`The final state and the goal record specify different proof roots for metavariable "${mvar.id}".`);
      }
      if (goal?.status === "proof" && mvar.state !== "assigned" && mvar.state !== "delayed-assigned") {
        details.push(`The record identifies proof goal "${mvar.id}" as closed. Its final Lean state is ${mvar.state}.`);
      }
      if (goal?.status === "open" && mvar.state !== "open") {
        details.push(`The record identifies proof goal "${mvar.id}" as open. Its final Lean state is ${mvar.state}.`);
      }
    }
  }
  for (const root of roots) {
    const finalState = finalStateByRoot.get(root.id);
    if (!finalState) {
      details.push(`Proof root "${root.id}" has no final Lean-state evidence.`);
      continue;
    }
    const rootNode = root.rootNodeId ? nodeById.get(root.rootNodeId) : undefined;
    if (rootNode?.kind === "term" && evidenceKind === "live-lean" && finalState.source !== "lean-checked-declaration") {
      details.push(`Term proof root "${root.id}" lacks final checked-declaration evidence.`);
    }
    if (rootNode && rootNode.kind !== "term" && evidenceKind === "live-lean" && finalState.source !== "lean-metavar-context") {
      details.push(`Tactic proof root "${root.id}" lacks final MetavarContext evidence.`);
    }
  }

  const observedAssignments = new Set<string>();
  for (const node of nodeById.values()) {
    const children = childrenByParent.get(node.id) ?? [];
    const finalState = finalStateByRoot.get(node.rootId);
    if (node.kind === "term") {
      if (node.transitionEvidence) {
        details.push(`Checked-term node "${node.id}" must not claim a tactic goal transition.`);
      }
      if (!node.termEvidence || !node.termEvidence.checked) {
        details.push(`Term node "${node.id}" lacks checked Lean term evidence.`);
      } else {
        const fixtureSource = expectedFixtureSource(evidenceKind);
        if (fixtureSource && node.termEvidence.source !== fixtureSource) {
          details.push(`Term node "${node.id}" uses ${node.termEvidence.source} evidence in an ${evidenceKind} document.`);
        }
        if (evidenceKind === "live-lean" && node.termEvidence.source !== "lean-checked-declaration") {
          details.push(`Live term node "${node.id}" lacks checked Lean declaration evidence.`);
        }
      }
      if (node.goalsBefore.length > 0 || node.goalsAfter.length > 0) {
        details.push(`Checked-term node "${node.id}" claims tactic goals without a metavariable transition.`);
      }
      if (node.status === "open" && node.termEvidence?.checked) {
        details.push(`The record gives checked term node "${node.id}" the incompatible status "open".`);
      }
      continue;
    }

    const transition = node.transitionEvidence;
    if (!transition) {
      details.push(`Proof node "${node.id}" has no observed before/after metavariable transition.`);
      continue;
    }
    const fixtureSource = expectedFixtureSource(evidenceKind);
    if (fixtureSource && transition.source !== fixtureSource) {
      details.push(`Proof node "${node.id}" uses ${transition.source} evidence in an ${evidenceKind} document.`);
    }
    if (evidenceKind === "live-lean" && transition.source !== "lean-info-tree") {
      details.push(`Live proof node "${node.id}" lacks Lean InfoTree transition evidence.`);
    }
    if (node.termEvidence) {
      details.push(`Proof node "${node.id}" mixes tactic transition and term evidence.`);
    }

    const before = stateMap(transition.before);
    const after = stateMap(transition.after);
    const mctxAfter = stateMap(transition.mctxAfter);
    // A tactic can assign goals other than its current focus, including nested goals.
    for (const [id, state] of mctxAfter) {
      if ((state === "assigned" || state === "delayed-assigned") && goalById.get(id)?.rootId === node.rootId) {
        observedAssignments.add(id);
      }
    }
    if (before.size !== transition.before.length || after.size !== transition.after.length
      || mctxAfter.size !== transition.mctxAfter.length) {
      details.push(`Proof node "${node.id}" contains duplicate metavariable state IDs.`);
    }
    if (!sameStrings(node.goalsBefore, transition.before.map((mvar) => mvar.id))) {
      details.push(`Proof node "${node.id}" goalsBefore disagrees with its observed Lean before-state.`);
    }
    if (!sameStrings(node.goalsAfter, transition.after.map((mvar) => mvar.id))) {
      details.push(`Proof node "${node.id}" goalsAfter disagrees with its observed Lean after-state.`);
    }
    for (const goalId of node.goalsBefore) {
      if (before.get(goalId) !== "open") {
        details.push(`Proof node "${node.id}" begins with goal "${goalId}" that is not open in the observed before-state.`);
      }
    }
    for (const goalId of node.goalsAfter) {
      if (after.get(goalId) !== "open" || mctxAfter.get(goalId) !== "open") {
        details.push(`Proof node "${node.id}" leaves goal "${goalId}" that is not open in the observed after-state.`);
      }
    }
    const actuallyClosed = node.goalsBefore.filter((id) => mctxAfter.get(id) === "assigned" || mctxAfter.get(id) === "delayed-assigned");
    if (!sameStrings(transition.closedMVars, actuallyClosed)) {
      details.push(`Proof node "${node.id}" has missing or false closing-goal evidence.`);
    }

    if (node.status === "proof" && (node.goalsBefore.length === 0 || node.goalsAfter.length > 0
      || node.goalsBefore.some((id) => mctxAfter.get(id) !== "assigned" && mctxAfter.get(id) !== "delayed-assigned"))) {
      details.push(`Closed proof step "${node.id}" does not have an observed closing transition.`);
    }
    if (node.status === "open" && node.goalsAfter.length === 0
      && !node.goalsBefore.some((id) => mctxAfter.get(id) === "open")) {
      details.push(`Open proof step "${node.id}" reports no open goal in its observed after-state.`);
    }
    // A step can close some goals while leaving others open.
    if (finalState) {
      for (const id of actuallyClosed) {
        const finalStatus = finalState.states.get(id);
        if (finalStatus !== "assigned" && finalStatus !== "delayed-assigned") {
          details.push(`Closed proof step "${node.id}" disagrees with final Lean state for goal "${id}" (${finalStatus ?? "missing"}).`);
        }
      }
    }
    for (const child of children) {
      for (const id of child.goalsBefore) {
        if (mctxAfter.get(id) === undefined || mctxAfter.get(id) === "missing") {
          details.push(`Child node "${child.id}" starts with goal "${id}". The metavariable context of parent "${node.id}" lacks this goal.`);
        }
      }
      // A successor starts after its parent finishes. A nested child finishes inside its parent.
      if (child.parentRelation === "successor") {
        for (const id of child.goalsBefore) {
          if (!node.goalsAfter.includes(id) || mctxAfter.get(id) !== "open") {
            details.push(`Successor node "${child.id}" starts with goal "${id}". Parent "${node.id}" does not report this goal as open after the step.`);
          }
        }
      } else if (child.parentRelation === "nested") {
        for (const id of child.transitionEvidence?.closedMVars ?? []) {
          const parentState = mctxAfter.get(id);
          if (parentState !== "assigned" && parentState !== "delayed-assigned") {
            details.push(`Nested node "${child.id}" closes goal "${id}". The state of this goal after parent "${node.id}" is ${parentState ?? "missing"}.`);
          }
        }
      }
    }
  }

  const usedGoalIds = new Set<string>();
  for (const node of nodes) {
    for (const id of [...node.goalsBefore, ...node.goalsAfter]) usedGoalIds.add(id);
  }
  for (const goal of goals) {
    if (!rootById.has(goal.rootId)) {
      details.push(`Proof goal "${goal.id}" references missing proof root "${goal.rootId}".`);
    }
    if (!usedGoalIds.has(goal.id)) {
      details.push(`No observed transition includes proof goal "${goal.id}".`);
    }
    if (!finalStateByRoot.get(goal.rootId)?.states.has(goal.mvarId)) {
      details.push(`Proof goal "${goal.id}" is absent from its root's final metavariable state.`);
    } else if (goal.status === "proof" && !observedAssignments.has(goal.mvarId)) {
      details.push(`No observed step assigns closed proof goal "${goal.id}".`);
    }
  }

  return {
    name: "proof-tree",
    passed: details.length === 0,
    details,
  };
}
