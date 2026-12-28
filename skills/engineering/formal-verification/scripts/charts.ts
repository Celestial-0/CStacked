import { proofCoverageNotes, type RenderedCharts } from "./report.ts";
import type {
  ChartBudget,
  DependencyEdge,
  FactsDocument,
  ProofNode,
  SourceSpan,
} from "./schema.ts";
import type { TrustAnalysis } from "./trust.ts";

export const LEMMA_BUDGET_CAP = 60 as const;
export const PROOF_BUDGET_CAP = 40 as const;

export interface ChartOverlayOptions {
  readonly title?: string;
  readonly lemmaLabels?: ReadonlyMap<string, string>;
  readonly lemmaGroups?: ReadonlyMap<string, string>;
  readonly hiddenCleanLemmas?: ReadonlySet<string>;
  readonly bridgedEdges?: readonly DependencyEdge[];
  readonly proofBranchLabels?: ReadonlyMap<string, string>;
  readonly proofDetails?: ReadonlyMap<string, string>;
  readonly caseEdgeLabels?: ReadonlyMap<string, string>;
}

export type ChartRenderFailureCode = "invalid-overlay" | "unsafe-overlay" | "render-failed";

export type ChartRenderResult =
  | { readonly ok: true; readonly charts: RenderedCharts }
  | { readonly ok: false; readonly code: ChartRenderFailureCode; readonly error: string };

const OVERLAY_KEYS = new Set([
  "title",
  "lemmaLabels",
  "lemmaGroups",
  "hiddenCleanLemmas",
  "bridgedEdges",
  "proofBranchLabels",
  "proofDetails",
  "caseEdgeLabels",
]);

function failedChart(code: ChartRenderFailureCode, error: string): ChartRenderResult {
  return { ok: false, code, error };
}

function edgeKey(edge: DependencyEdge): string {
  return `${edge.from}\0${edge.to}\0${edge.kind}`;
}

export function bridgeHiddenCleanEdges(
  closureEdges: readonly DependencyEdge[],
  hiddenClean: ReadonlySet<string>,
): readonly DependencyEdge[] {
  if (hiddenClean.size === 0) return closureEdges;

  const outgoing = new Map<string, DependencyEdge[]>();
  for (const edge of closureEdges) {
    const list = outgoing.get(edge.from) ?? [];
    list.push(edge);
    outgoing.set(edge.from, list);
  }

  const result: DependencyEdge[] = [];
  const seen = new Set<string>();
  const addEdge = (from: string, to: string, kind: DependencyEdge["kind"]): void => {
    if (from === to) return;
    const key = `${from}\0${to}\0${kind}`;
    if (seen.has(key)) return;
    seen.add(key);
    result.push({ from, to, kind });
  };

  for (const edge of closureEdges) {
    if (hiddenClean.has(edge.from)) continue;
    if (!hiddenClean.has(edge.to)) {
      addEdge(edge.from, edge.to, edge.kind);
      continue;
    }

    // A hidden declaration can be reached by both a proof and a definition path.
    const queue = [{ node: edge.to, kind: edge.kind }];
    const visited = { proof: new Set<string>(), def: new Set<string>() };
    visited[edge.kind].add(edge.to);
    for (const current of queue) {
      for (const next of outgoing.get(current.node) ?? []) {
        const mergedKind: DependencyEdge["kind"] = current.kind === "def" || next.kind === "def" ? "def" : "proof";
        if (hiddenClean.has(next.to)) {
          if (!visited[mergedKind].has(next.to)) {
            visited[mergedKind].add(next.to);
            queue.push({ node: next.to, kind: mergedKind });
          }
        } else {
          addEdge(edge.from, next.to, mergedKind);
        }
      }
    }
  }

  return result;
}

// Read both file views and direct overlays without invoking property getters.
export function readOverlayFields(input: unknown, allowed: ReadonlySet<string>, label: string): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error(`${label} must be a plain object.`);
  const prototype = Object.getPrototypeOf(input);
  if (prototype !== Object.prototype && prototype !== null) throw new Error(`${label} must be a plain object.`);
  const fields: Record<string, unknown> = Object.create(null);
  for (const key of Reflect.ownKeys(input)) {
    if (typeof key !== "string" || !allowed.has(key)) {
      throw new Error(`${label} contains unsupported or disallowed key "${String(key)}".`);
    }
    const property = Object.getOwnPropertyDescriptor(input, key);
    if (!property || !("value" in property)) throw new Error(`${label} property "${key}" must be a data property.`);
    fields[key] = property.value;
  }
  if (fields.title !== undefined && (typeof fields.title !== "string" || !fields.title.trim())) {
    throw new Error(`${label} title must be a non-empty string.`);
  }
  return fields;
}

// Use the analysis, even if a hook changes the information object it was given.
export function protectedLemmaReason(analysis: TrustAnalysis, target: string, name: string): string | undefined {
  if (name === target) return "target theorem";
  if (analysis.doubtDeclarations.has(name)) return "doubt-bearing declaration";
  if (analysis.doubtAncestors.has(name)) return "doubt ancestor";
}

function normalizeOverlay(
  facts: FactsDocument,
  analysis: TrustAnalysis,
  overlay: ChartOverlayOptions | undefined,
): { readonly ok: true; readonly value?: ChartOverlayOptions } | { readonly ok: false; readonly failure: ChartRenderResult } {
  if (overlay === undefined) return { ok: true };

  try {
    const values = readOverlayFields(overlay, OVERLAY_KEYS, "Chart overlay");
    const reachable = analysis.closure.reachable;
    const proofNodeIds = new Set(facts.proofNodes.map((node) => node.id));
    const readStringMap = (
      field: string,
      allowedKeys: ReadonlySet<string>,
    ): ReadonlyMap<string, string> | undefined => {
      const raw = values[field];
      if (raw === undefined) return undefined;
      if (!(raw instanceof Map)) {
        throw new Error(`Chart overlay "${field}" must be a Map.`);
      }
      const result = new Map<string, string>();
      for (const [key, value] of raw as Map<unknown, unknown>) {
        if (typeof key !== "string" || !allowedKeys.has(key)) {
          throw new Error(`Chart overlay "${field}" contains an unknown key.`);
        }
        if (typeof value !== "string" || !value.trim()) {
          throw new Error(`Chart overlay "${field}" values must be non-empty strings.`);
        }
        result.set(key, value);
      }
      return result;
    };

    const lemmaLabels = readStringMap("lemmaLabels", reachable);
    const lemmaGroups = readStringMap("lemmaGroups", reachable);
    const proofBranchLabels = readStringMap("proofBranchLabels", proofNodeIds);
    const proofDetails = readStringMap("proofDetails", proofNodeIds);
    const caseEdgeLabels = readStringMap("caseEdgeLabels", proofNodeIds);

    const hiddenValue = values.hiddenCleanLemmas;
    const hiddenCleanLemmas = new Set<string>();
    const target = analysis.resolution.target || facts.target;
    if (hiddenValue !== undefined) {
      if (!(hiddenValue instanceof Set)) {
        throw new Error('Chart overlay "hiddenCleanLemmas" must be a Set.');
      }
      for (const name of hiddenValue as Set<unknown>) {
        if (typeof name !== "string" || !reachable.has(name)) {
          throw new Error('Chart overlay "hiddenCleanLemmas" must contain reachable declaration names.');
        }
        const reason = protectedLemmaReason(analysis, target, name);
        if (reason) {
          return {
            ok: false,
            failure: failedChart("unsafe-overlay", `Chart overlay cannot hide ${reason} "${name}".`),
          };
        }
        hiddenCleanLemmas.add(name);
      }
    }

    const suppliedEdgesValue = values.bridgedEdges;
    const canonicalEdges = bridgeHiddenCleanEdges(analysis.closure.closureEdges, hiddenCleanLemmas);
    const canonicalKeys = new Set(canonicalEdges.map(edgeKey));
    if (suppliedEdgesValue !== undefined) {
      if (!Array.isArray(suppliedEdgesValue)) {
        throw new Error('Chart overlay "bridgedEdges" must be an array.');
      }
      const suppliedKeys = new Set<string>();
      for (const edge of suppliedEdgesValue) {
        if (edge === null || typeof edge !== "object") {
          throw new Error('Chart overlay "bridgedEdges" must contain dependency edges.');
        }
        const candidate = edge as Partial<DependencyEdge>;
        if (typeof candidate.from !== "string" || typeof candidate.to !== "string"
          || (candidate.kind !== "proof" && candidate.kind !== "def")) {
          throw new Error('Chart overlay "bridgedEdges" contains a malformed dependency edge.');
        }
        if (!reachable.has(candidate.from) || !reachable.has(candidate.to)) {
          throw new Error('Chart overlay "bridgedEdges" can only connect reachable declarations.');
        }
        suppliedKeys.add(edgeKey(candidate as DependencyEdge));
      }
      if (suppliedKeys.size !== canonicalKeys.size || [...suppliedKeys].some((key) => !canonicalKeys.has(key))) {
        return {
          ok: false,
          failure: failedChart(
            "unsafe-overlay",
            'Chart overlay "bridgedEdges" does not match the safe dependency closure and clean-lemma bridges.',
          ),
        };
      }
    }

    for (const key of buildDoubtPathEdgeSet(analysis)) {
      if (!canonicalKeys.has(key)) {
        const [from, to] = key.split("\0");
        return {
          ok: false,
          failure: failedChart("unsafe-overlay", `The chart overlay hides the edge "${from}" -> "${to}" on a shortest path to a doubt node.`),
        };
      }
    }

    return {
      ok: true,
      value: {
        title: values.title as string | undefined,
        lemmaLabels,
        lemmaGroups,
        hiddenCleanLemmas,
        bridgedEdges: canonicalEdges,
        proofBranchLabels,
        proofDetails,
        caseEdgeLabels,
      },
    };
  } catch (error) {
    return {
      ok: false,
      failure: failedChart(
        "invalid-overlay",
        error instanceof Error ? error.message : String(error),
      ),
    };
  }
}

function sanitizeLabel(text: string): string {
  return text
    .replace(/\r\n?|[\n\u2028\u2029]/g, " ")
    .replace(/\p{Bidi_Control}/gu, "")
    .replaceAll('"', "'")
    .replaceAll("[", "(")
    .replaceAll("]", ")")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .trim();
}

function makeNodeId(prefix: string, index: number): string {
  return `${prefix}${index}`;
}

function isSpanStrictlyNested(inner: SourceSpan | undefined, outer: SourceSpan | undefined): boolean {
  if (!inner || !outer || inner.file !== outer.file || !inner.endLine || !inner.endColumn || !outer.endLine || !outer.endColumn) return false;
  const start = inner.line - outer.line || inner.column - outer.column;
  const end = outer.endLine - inner.endLine || outer.endColumn - inner.endColumn;
  const length = inner.endLine - inner.line || inner.endColumn - inner.column;
  return length > 0 && start >= 0 && end >= 0 && (start > 0 || end > 0);
}

function buildDoubtPathEdgeSet(analysis: TrustAnalysis): Set<string> {
  const set = new Set<string>();
  for (const finding of analysis.findings) {
    for (let i = 1; i < finding.path.length; i++) {
      const from = finding.path[i - 1]!.declaration;
      const to = finding.path[i]!.declaration;
      const kind = finding.path[i]!.edgeKind;
      set.add(`${from}\0${to}\0${kind}`);
    }
  }
  return set;
}

function renderLemmaChart(
  facts: FactsDocument,
  analysis: TrustAnalysis,
  overlay?: ChartOverlayOptions,
): { readonly mermaid: string; readonly budget: ChartBudget } {
  const target = analysis.resolution.target || facts.target;
  const byName = new Map(facts.declarations.map((d) => [d.name, d]));
  const hiddenByView = overlay?.hiddenCleanLemmas ?? new Set<string>();
  const allReachable = [...analysis.closure.reachable].toSorted();
  const visiblePool = allReachable.filter((name) => !hiddenByView.has(name));
  const total = allReachable.length;

  const activeEdges = overlay?.bridgedEdges ?? analysis.closure.closureEdges;
  const doubtPathEdges = buildDoubtPathEdgeSet(analysis);

  // Compute BFS distance from target across active edges for deterministic budget selection.
  const outgoing = new Map<string, string[]>();
  for (const edge of activeEdges) {
    const list = outgoing.get(edge.from) ?? [];
    list.push(edge.to);
    outgoing.set(edge.from, list);
  }
  const distance = new Map<string, number>();
  if (target && visiblePool.includes(target)) {
    distance.set(target, 0);
    const queue: string[] = [target];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const d = distance.get(cur)!;
      for (const nxt of (outgoing.get(cur) ?? []).toSorted()) {
        if (!distance.has(nxt) && !hiddenByView.has(nxt)) {
          distance.set(nxt, d + 1);
          queue.push(nxt);
        }
      }
    }
  }

  const drawnSet = new Set(visiblePool.filter((name) => protectedLemmaReason(analysis, target, name)));
  if (drawnSet.size < LEMMA_BUDGET_CAP) {
    const candidates = visiblePool
      .filter((name) => !drawnSet.has(name))
      .toSorted((a, b) => {
        const da = distance.get(a) ?? Number.MAX_SAFE_INTEGER;
        const db = distance.get(b) ?? Number.MAX_SAFE_INTEGER;
        if (da !== db) return da - db;
        return a < b ? -1 : a > b ? 1 : 0;
      });
    for (const name of candidates) {
      if (drawnSet.size >= LEMMA_BUDGET_CAP) break;
      drawnSet.add(name);
    }
  }

  const drawn = [...drawnSet].toSorted();
  const hidden = total - drawn.length;
  const doubtOverride = drawn.length > LEMMA_BUDGET_CAP;
  const budget: ChartBudget = {
    nominalCap: LEMMA_BUDGET_CAP,
    drawn: drawn.length,
    hidden,
    total,
    doubtOverride,
    viewHidden: hiddenByView.size,
  };

  const nodeIds = new Map<string, string>();
  drawn.forEach((name, idx) => nodeIds.set(name, makeNodeId("L", idx)));

  const lines: string[] = [];
  lines.push("flowchart TD");
  if (overlay?.title) {
    lines.push(`  %% Title: ${sanitizeLabel(overlay.title)}`);
  }
  lines.push(
    `  %% Budget: drawn ${budget.drawn} / hidden ${budget.hidden} / total ${budget.total} (nominal cap ${budget.nominalCap}${doubtOverride ? ", doubt-protection override" : ""}${budget.viewHidden > 0 ? `, view-hidden ${budget.viewHidden}` : ""})`,
  );
  if (hidden > 0) {
    lines.push("  %% This chart gives no evidence for hidden nodes.");
  }

  // Prefer the overlay group, then the mutual group. Group other declarations
  // by module only if at least two members are visible.
  const groups = new Map<string, { label: string; members: string[]; isMutual: boolean }>();
  const ungrouped: string[] = [];
  for (const name of drawn) {
    const decl = byName.get(name);
    const viewGroup = overlay?.lemmaGroups?.get(name);
    const mutualGroup = decl?.mutualGroup;
    const moduleName = decl?.moduleName;
    const key = viewGroup
      ? `view:${viewGroup}`
      : mutualGroup
        ? `mutual:${mutualGroup}`
        : moduleName
          ? `mod:${moduleName}`
          : undefined;
    if (!key) {
      ungrouped.push(name);
      continue;
    }
    const label = viewGroup
      ? viewGroup
      : mutualGroup
        ? `mutual: ${mutualGroup}`
        : `module: ${moduleName}`;
    const existing = groups.get(key) ?? { label, members: [], isMutual: Boolean(mutualGroup && !viewGroup) };
    existing.members.push(name);
    groups.set(key, existing);
  }

  const warnings = new Map<string, Set<string>>();
  for (const finding of analysis.findings) {
    if (finding.category === "replay-rejection") {
      lines.push('  Replay["Audit warning: replay rejected a declaration in the module or its imports."]');
      continue;
    }
    const categories = warnings.get(finding.declaration) ?? new Set<string>();
    categories.add(finding.category);
    warnings.set(finding.declaration, categories);
  }
  const nodeLine = (name: string): string => {
    const id = nodeIds.get(name)!;
    const decl = byName.get(name);
    const customLabel = overlay?.lemmaLabels?.get(name);
    const baseText = customLabel ?? name;
    const kindSuffix = decl && decl.kind !== "theorem" ? ` (${decl.kind})` : "";
    const importedSuffix = decl?.isImported ? " [imported]" : "";
    const categories = warnings.get(name);
    const warning = categories ? [...categories].join(", ")
      : analysis.doubtDeclarations.size && analysis.doubtAncestors.has(name) ? "depends on a finding" : "";
    const suffix = warning ? ` (audit: ${warning})` : "";
    return `${id}["${sanitizeLabel(`${baseText}${kindSuffix}${importedSuffix}`)}${suffix}"]`;
  };

  let groupIdx = 0;
  for (const key of [...groups.keys()].toSorted()) {
    const group = groups.get(key)!;
    if (group.members.length < 2 && !group.isMutual && !key.startsWith("view:")) {
      ungrouped.push(...group.members);
      continue;
    }
    lines.push(`  subgraph G${groupIdx++}["${sanitizeLabel(group.label)}"]`);
    for (const member of group.members.toSorted()) {
      lines.push(`    ${nodeLine(member)}`);
    }
    lines.push("  end");
  }
  for (const name of ungrouped.toSorted()) {
    lines.push(`  ${nodeLine(name)}`);
  }

  const directEdges = budget.viewHidden > 0 ? new Set(analysis.closure.closureEdges.map(edgeKey)) : undefined;
  const emittedEdges = new Set<string>();
  let hasIndirectArrow = false;
  for (const edge of activeEdges) {
    const fromId = nodeIds.get(edge.from);
    const toId = nodeIds.get(edge.to);
    if (!fromId || !toId) continue;
    const key = edgeKey(edge);
    if (emittedEdges.has(key)) continue;
    emittedEdges.add(key);
    const onDoubtPath = doubtPathEdges.has(key);
    const indirect = directEdges !== undefined && !directEdges.has(key);
    hasIndirectArrow ||= indirect;
    if (edge.kind === "def") {
      const label = onDoubtPath ? "via def (doubt)" : indirect ? "via def (indirect)" : "via def";
      lines.push(`  ${fromId} -. "${label}" .-> ${toId}`);
    } else if (onDoubtPath) {
      lines.push(`  ${fromId} ==> ${toId}`);
    } else if (indirect) {
      lines.push(`  ${fromId} -- "indirect" --> ${toId}`);
    } else {
      lines.push(`  ${fromId} --> ${toId}`);
    }
  }

  if (budget.hidden > 0) {
    const notes: string[] = [];
    const capHidden = budget.hidden - budget.viewHidden;
    if (budget.viewHidden > 0) {
      notes.push(`This view has ${budget.viewHidden} hidden ${budget.viewHidden === 1 ? "dependency" : "dependencies"}.`);
    }
    if (capHidden > 0) {
      notes.push(`The chart limit hides ${capHidden} ${capHidden === 1 ? "dependency" : "dependencies"}.`);
    }
    if (hasIndirectArrow) notes.push("Arrows marked indirect skip hidden steps.");
    lines.push(`  Legend["${notes.join(" ")}"]`);
  }

  lines.push("  classDef target fill:#dbeafe,stroke:#1d4ed8,stroke-width:2px,color:#0f172a");
  lines.push("  classDef doubt fill:#fee2e2,stroke:#b91c1c,stroke-width:2px,color:#0f172a");
  lines.push("  classDef ancestor fill:#fef3c7,stroke:#b45309,stroke-width:2px,color:#0f172a");
  lines.push("  classDef clean fill:#ecfdf5,stroke:#047857,stroke-width:1px,color:#0f172a");

  for (const name of drawn) {
    const id = nodeIds.get(name)!;
    // Machine-derived trust styling only (never overridden by view).
    if (analysis.doubtDeclarations.has(name)) {
      lines.push(`  class ${id} doubt`);
    } else if (name === target) {
      lines.push(`  class ${id} target`);
    } else if (analysis.doubtAncestors.has(name)) {
      lines.push(`  class ${id} ancestor`);
    } else {
      lines.push(`  class ${id} clean`);
    }
  }

  return { mermaid: lines.join("\n"), budget };
}

interface ShapedProofNode {
  readonly id: string;
  readonly parentId: string | null;
  readonly label: string;
  readonly status: ProofNode["status"];
  readonly edgeLabel?: string;
}

function renderProofChart(
  facts: FactsDocument,
  overlay?: ChartOverlayOptions,
): { readonly mermaid?: string; readonly budget?: ChartBudget; readonly partialCoverageNotes: readonly string[] } {
  const activeRoots = facts.proofRoots.filter((r) => r.kind === "tactic" || r.kind === "equation" || r.kind === "termination");
  const partialCoverageNotes = proofCoverageNotes(facts);

  if (activeRoots.length === 0) {
    return { partialCoverageNotes };
  }

  const rawNodes = facts.proofNodes;
  const totalRaw = rawNodes.length;
  const nodeById = new Map<string, ProofNode>(rawNodes.map((n) => [n.id, n]));
  if (nodeById.size !== totalRaw) throw new Error("Duplicate proof node IDs make the diagram ambiguous.");
  const childrenByParent = new Map<string, ProofNode[]>();
  for (const node of rawNodes) {
    if (node.parentId === null) continue;
    const list = childrenByParent.get(node.parentId) ?? [];
    list.push(node);
    childrenByParent.set(node.parentId, list);
  }

  const goals = new Map(facts.proofGoals.map((goal) => [goal.id, goal]));
  const complete = new Set(activeRoots.filter((root) => root.coverage === "complete").map((root) => root.id));
  const canCollapse = (node: ProofNode) => node.status === "proof" && complete.has(node.rootId)
    && !node.partialCoverage && !node.detail && !overlay?.proofBranchLabels?.has(node.id)
    && !overlay?.proofDetails?.has(node.id) && !overlay?.caseEdgeLabels?.has(node.id);

  // Compare observed goals, including hypotheses, even when a fixture supplies a branchKey.
  // Intern each subtree once. A missing goal, a cycle or a marked step prevents folding.
  const signatures = new Map<string, number>();
  const byNode = new Map<string, number | undefined>();
  const signature = (node: ProofNode): number | undefined => {
    if (byNode.has(node.id)) return byNode.get(node.id);
    byNode.set(node.id, undefined);
    if (!canCollapse(node) || !node.goalsBefore.length) return;
    const inputs = [];
    for (const id of node.goalsBefore) {
      const goal = goals.get(id);
      if (!goal || goal.status !== "proof") return;
      inputs.push([goal.statement, goal.hypotheses]);
    }
    const children = [];
    for (const child of childrenByParent.get(node.id) ?? []) {
      const sig = signature(child);
      if (sig === undefined) return;
      children.push([child.edgeLabel, sig]);
    }
    const key = JSON.stringify([node.kind, node.parentRelation, node.branchKey, node.label, inputs, children]);
    const id = signatures.get(key) ?? signatures.size;
    signatures.set(key, id);
    byNode.set(node.id, id);
    return id;
  };

  const inlinedChildIds = new Set<string>();
  const inlinedLabelsByParent = new Map<string, string[]>();
  for (const node of rawNodes) {
    if (node.inlineCandidate === false || node.parentRelation !== "nested" || node.parentId === null || node.edgeLabel) continue;
    const parent = nodeById.get(node.parentId);
    if (!parent) continue;
    const hasOwnChildren = (childrenByParent.get(node.id) ?? []).length > 0;
    if (
      !hasOwnChildren
      && canCollapse(node) && canCollapse(parent)
      && node.goalsBefore.length > 0 && node.goalsBefore.every((id) => goals.get(id)?.status === "proof" && !parent.goalsBefore.includes(id))
      && isSpanStrictlyNested(node.span, parent.span)
    ) {
      inlinedChildIds.add(node.id);
      const list = inlinedLabelsByParent.get(parent.id) ?? [];
      list.push(node.label);
      inlinedLabelsByParent.set(parent.id, list);
    }
  }

  // Fold only separate obligations. Multiple events for the same goal are not branches.
  const foldedSkippedIds = new Set<string>();
  const foldedMeta = new Map<string, { count: number; labels: string[] }>();

  const markSubtreeSkipped = (id: string): void => {
    foldedSkippedIds.add(id);
    for (const child of childrenByParent.get(id) ?? []) {
      markSubtreeSkipped(child.id);
    }
  };

  for (const siblings of childrenByParent.values()) {
    if (siblings.length < 2) continue;
    const bySig = new Map<number, ProofNode[]>();
    for (const cand of siblings) {
      if (inlinedChildIds.has(cand.id)) continue;
      const sig = signature(cand);
      if (sig === undefined) continue;
      const bucket = bySig.get(sig) ?? [];
      bucket.push(cand);
      bySig.set(sig, bucket);
    }
    for (const bucket of bySig.values()) {
      if (bucket.length < 2) continue;
      const ids = bucket.flatMap((node) => node.goalsBefore);
      if (new Set(ids).size !== ids.length) continue;
      const rep = bucket[0]!;
      const dropped = bucket.slice(1);
      foldedMeta.set(rep.id, {
        count: dropped.length,
        labels: bucket.map((n) => n.edgeLabel ?? n.label),
      });
      for (const extra of dropped) {
        markSubtreeSkipped(extra.id);
      }
    }
  }

  const shapedNodes: ShapedProofNode[] = [];
  for (const node of rawNodes) {
    if (inlinedChildIds.has(node.id) || foldedSkippedIds.has(node.id)) continue;
    const inlined = inlinedLabelsByParent.get(node.id) ?? [];
    const fold = foldedMeta.get(node.id);
    const customLabel = overlay?.proofBranchLabels?.get(node.id);
    const customDetail = overlay?.proofDetails?.get(node.id);
    const customEdge = overlay?.caseEdgeLabels?.get(node.id);

    let label = customLabel ?? node.label;
    if (inlined.length > 0) {
      label = `${label} [inlined: ${inlined.join("; ")}]`;
    }
    if (fold) {
      label = `${label} [folded ${fold.count + 1} clean branches: ${fold.labels.join(", ")}]`;
    }
    if (customDetail) {
      label = `${label} — ${customDetail}`;
    }

    shapedNodes.push({
      id: node.id,
      parentId: node.parentId,
      label,
      status: node.status,
      edgeLabel: customEdge ?? node.edgeLabel,
    });
  }

  const shapedById = new Map(shapedNodes.map((n) => [n.id, n]));
  const protectedIds = new Set<string>();
  for (const root of activeRoots) {
    if (root.rootNodeId && shapedById.has(root.rootNodeId)) protectedIds.add(root.rootNodeId);
  }
  for (const node of shapedNodes) {
    if (node.status !== "proof") {
      protectedIds.add(node.id);
      let cursor: ShapedProofNode | undefined = node;
      const seen = new Set<string>();
      while (cursor && cursor.parentId !== null && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        protectedIds.add(cursor.parentId);
        cursor = shapedById.get(cursor.parentId);
      }
    }
  }

  const drawnSet = new Set<string>(protectedIds);
  if (drawnSet.size < PROOF_BUDGET_CAP) {
    // BFS order from roots.
    const kidsMap = new Map<string, string[]>();
    for (const node of shapedNodes) {
      if (node.parentId === null) continue;
      const list = kidsMap.get(node.parentId) ?? [];
      list.push(node.id);
      kidsMap.set(node.parentId, list);
    }
    const queue = shapedNodes.filter((n) => n.parentId === null).map((n) => n.id);
    while (queue.length > 0 && drawnSet.size < PROOF_BUDGET_CAP) {
      const cur = queue.shift()!;
      if (!drawnSet.has(cur)) drawnSet.add(cur);
      for (const kid of kidsMap.get(cur) ?? []) {
        queue.push(kid);
      }
    }
    for (const node of shapedNodes) {
      if (drawnSet.size >= PROOF_BUDGET_CAP) break;
      drawnSet.add(node.id);
    }
  }

  const drawnNodes = shapedNodes.filter((n) => drawnSet.has(n.id));
  const hidden = totalRaw - drawnNodes.length;
  const doubtOverride = drawnNodes.length > PROOF_BUDGET_CAP;
  const budget: ChartBudget = {
    nominalCap: PROOF_BUDGET_CAP,
    drawn: drawnNodes.length,
    hidden,
    total: totalRaw,
    doubtOverride,
    viewHidden: 0,
  };

  const mmdIds = new Map<string, string>();
  drawnNodes.forEach((n, idx) => mmdIds.set(n.id, makeNodeId("P", idx)));

  const lines: string[] = [];
  lines.push("flowchart TD");
  lines.push(
    `  %% Budget: drawn ${budget.drawn} / hidden ${budget.hidden} / total ${budget.total} (nominal cap ${budget.nominalCap}${doubtOverride ? ", doubt-protection override" : ""})`,
  );
  if (inlinedChildIds.size > 0) {
    lines.push(`  %% Collapsed clean inline subproofs: ${inlinedChildIds.size}`);
  }
  if (foldedSkippedIds.size > 0) {
    lines.push(`  %% Folded duplicate clean branch nodes: ${foldedSkippedIds.size}`);
  }
  if (hidden > 0) {
    lines.push("  %% This chart gives no evidence for hidden blocks.");
  }

  for (const [index, note] of partialCoverageNotes.entries()) {
    lines.push(`  NOTE_COV${index}["Partial coverage: ${sanitizeLabel(note)}"]`);
  }

  for (const node of drawnNodes) {
    const id = mmdIds.get(node.id)!;
    const suffix = node.status === "proof" ? "" : ` (audit: ${node.status})`;
    lines.push(`  ${id}["${sanitizeLabel(node.label)}${suffix}"]`);
  }

  for (const node of drawnNodes) {
    if (node.parentId === null) continue;
    const parentMmd = mmdIds.get(node.parentId);
    const childMmd = mmdIds.get(node.id);
    if (!parentMmd || !childMmd) continue;
    if (node.edgeLabel) {
      lines.push(`  ${parentMmd} -- "${sanitizeLabel(node.edgeLabel)}" --> ${childMmd}`);
    } else {
      lines.push(`  ${parentMmd} --> ${childMmd}`);
    }
  }

  lines.push("  classDef proof fill:#ecfdf5,stroke:#047857,stroke-width:1px,color:#0f172a");
  lines.push("  classDef sorry fill:#fee2e2,stroke:#b91c1c,stroke-width:2px,color:#0f172a");
  lines.push("  classDef error fill:#fecaca,stroke:#991b1b,stroke-width:2px,color:#0f172a");
  lines.push("  classDef open fill:#fef3c7,stroke:#b45309,stroke-width:2px,color:#0f172a");

  for (const node of drawnNodes) {
    const id = mmdIds.get(node.id)!;
    lines.push(`  class ${id} ${node.status}`);
  }

  return {
    mermaid: lines.join("\n"),
    budget,
    partialCoverageNotes,
  };
}

export function renderCharts(
  facts: FactsDocument,
  analysis: TrustAnalysis,
  overlay?: ChartOverlayOptions,
): ChartRenderResult {
  const normalized = normalizeOverlay(facts, analysis, overlay);
  if (!normalized.ok) return normalized.failure;

  try {
    const lemmas = renderLemmaChart(facts, analysis, normalized.value);
    const proof = renderProofChart(facts, normalized.value);
    return {
      ok: true,
      charts: {
        lemmasMermaid: lemmas.mermaid,
        proofMermaid: proof.mermaid,
        lemmaBudget: lemmas.budget,
        proofBudget: proof.budget,
        partialCoverageNotes: proof.partialCoverageNotes,
      },
    };
  } catch (error) {
    return failedChart("render-failed", error instanceof Error ? error.message : String(error));
  }
}
