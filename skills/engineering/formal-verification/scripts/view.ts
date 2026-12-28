import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { ChartOverlayOptions } from "./charts.ts";
import { bridgeHiddenCleanEdges, protectedLemmaReason, readOverlayFields } from "./charts.ts";
import { checkDependencyAxioms } from "./consistency.ts";
import type { ConsistencyCheck, FactsDocument } from "./schema.ts";
import { isRecord } from "./schema.ts";
import type { TrustAnalysis } from "./trust.ts";
import { computeDependencyClosure } from "./trust.ts";
import type { LeanAuditLemmaInfo, LeanAuditProofStepInfo, LeanAuditView } from "./view-types.d.ts";

const HOOK_KEYS = [
  "lemmaLabel",
  "lemmaGroup",
  "hideLemma",
  "proofBranchLabel",
  "proofDetail",
  "caseEdgeLabel",
] as const;
const ALLOWED_VIEW_KEYS = new Set(["title", ...HOOK_KEYS]);

export interface LoadedView {
  readonly path: string;
  readonly digest: string;
  readonly view: LeanAuditView;
}

export async function loadAndValidateView(
  viewPath: string,
): Promise<{ readonly ok: true; readonly value: LoadedView } | { readonly ok: false; readonly error: string }> {
  if (!viewPath.toLowerCase().endsWith(".ts")) {
    return { ok: false, error: `The --view path "${viewPath}" lacks the .ts extension. Select a .ts file that uses erasable TypeScript syntax.` };
  }
  const absPath = resolve(viewPath);
  let stat: ReturnType<typeof lstatSync>;
  try {
    stat = lstatSync(absPath);
  } catch (error) {
    return {
      ok: false,
      error: `Cannot access --view file ${absPath}: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  if (!stat.isFile() || stat.isSymbolicLink()) {
    return { ok: false, error: `The --view path ${absPath} does not identify an ordinary file. Select a file directly without a link.` };
  }

  let bytes: Buffer;
  try {
    bytes = readFileSync(absPath);
  } catch (error) {
    return {
      ok: false,
      error: `Cannot read --view file ${absPath}: ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  // The view can change between audits. Use its contents as the module cache key.
  const digest = `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
  const url = pathToFileURL(absPath);
  url.searchParams.set("digest", digest);
  // Bun 1.4 drops the query on file URLs, but preserves it on absolute paths.
  if (process.versions.bun && absPath.includes("?")) {
    return { ok: false, error: "For --view with Bun, select a path without a literal question mark." };
  }
  const specifier = process.versions.bun ? absPath + url.search : url.href;
  let imported: unknown;
  try {
    imported = await import(specifier);
    if (!bytes.equals(readFileSync(absPath))) return { ok: false, error: `--view file changed while loading: ${absPath}` };
  } catch (error) {
    return {
      ok: false,
      error: `The audit failed to import ${absPath}. Make sure that the --view file uses erasable TypeScript syntax. ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  if (!isRecord(imported) || !Object.hasOwn(imported, "default")) {
    return { ok: false, error: `In the --view file ${absPath}, export a LeanAuditView object as the default export.` };
  }

  try {
    const candidate = readOverlayFields(imported.default, ALLOWED_VIEW_KEYS, "--view default export");
    for (const hook of HOOK_KEYS) {
      if (candidate[hook] !== undefined && typeof candidate[hook] !== "function") {
        return { ok: false, error: `If you include the --view hook "${hook}", define it as a function.` };
      }
    }
    return { ok: true, value: { path: absPath, digest, view: candidate as LeanAuditView } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function setLabel(labels: Map<string, string>, id: string, hook: keyof LeanAuditView, value: unknown): void {
  if (value === undefined) return;
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${hook} must return a non-empty string or undefined.`);
  }
  labels.set(id, value);
}

export interface AppliedViewResult {
  readonly ok: true;
  readonly overlay: ChartOverlayOptions;
  readonly digest: string;
  readonly hiddenCount: number;
  readonly hiddenLemmas: readonly string[];
  readonly bridgedAxiomCheck: ConsistencyCheck;
}

export function applyViewOverlay(
  facts: FactsDocument,
  analysis: TrustAnalysis,
  loaded: LoadedView,
): AppliedViewResult | { readonly ok: false; readonly error: string } {
  const { view, digest } = loaded;
  const target = analysis.resolution.target || facts.target;
  const byName = new Map(facts.declarations.map((d) => [d.name, d]));

  const lemmaLabels = new Map<string, string>();
  const lemmaGroups = new Map<string, string>();
  const hiddenCleanLemmas = new Set<string>();

  for (const name of [...analysis.closure.reachable].toSorted()) {
    const decl = byName.get(name);
    const info: LeanAuditLemmaInfo = {
      name,
      kind: decl?.kind ?? "other",
      moduleName: decl?.moduleName,
      mutualGroup: decl?.mutualGroup,
      isTarget: name === target,
      hasDoubt: analysis.doubtDeclarations.has(name),
      isDoubtAncestor: analysis.doubtAncestors.has(name),
    };

    try {
      setLabel(lemmaLabels, name, "lemmaLabel", view.lemmaLabel?.(info));
      setLabel(lemmaGroups, name, "lemmaGroup", view.lemmaGroup?.(info));
      if (view.hideLemma) {
        const hide = view.hideLemma(info);
        if (typeof hide !== "boolean") {
          return { ok: false, error: `--view hideLemma returned a non-boolean value for "${name}".` };
        }
        if (hide) {
          const reason = protectedLemmaReason(analysis, target, name);
          if (reason) return { ok: false, error: `Unsound --view: attempted to hide ${reason} "${name}".` };
          hiddenCleanLemmas.add(name);
        }
      }
    } catch (error) {
      return { ok: false, error: `--view hook failed for "${name}": ${error instanceof Error ? error.message : String(error)}` };
    }
  }

  const bridgedEdges = bridgeHiddenCleanEdges(analysis.closure.closureEdges, hiddenCleanLemmas);

  // Visible endpoints must still have a path through the bridges. Retain incoming
  // edges to hidden nodes for the audit only, including hidden axiom leaves.
  const auditEdges = [...bridgedEdges, ...analysis.closure.closureEdges.filter((edge) => hiddenCleanLemmas.has(edge.to))];
  const { reachable } = computeDependencyClosure(target, auditEdges);
  const { check: bridgedAxiomCheck } = checkDependencyAxioms(facts, analysis, reachable);
  if (!bridgedAxiomCheck.passed) {
    return {
      ok: false,
      error: `Unsound --view: The axiom closure check failed after the audit reconnected the visible nodes. ${bridgedAxiomCheck.details.join(" ")}`,
    };
  }

  const proofBranchLabels = new Map<string, string>();
  const proofDetails = new Map<string, string>();
  const caseEdgeLabels = new Map<string, string>();
  for (const node of facts.proofNodes) {
    const stepInfo: LeanAuditProofStepInfo = {
      id: node.id,
      kind: node.kind,
      label: node.label,
      status: node.status,
      edgeLabel: node.edgeLabel,
    };
    try {
      setLabel(proofBranchLabels, node.id, "proofBranchLabel", view.proofBranchLabel?.(stepInfo));
      setLabel(proofDetails, node.id, "proofDetail", view.proofDetail?.(stepInfo));
      setLabel(caseEdgeLabels, node.id, "caseEdgeLabel", view.caseEdgeLabel?.(stepInfo));
    } catch (error) {
      return { ok: false, error: `--view proof hook failed for step "${node.id}": ${error instanceof Error ? error.message : String(error)}` };
    }
  }

  return {
    ok: true,
    digest,
    hiddenCount: hiddenCleanLemmas.size,
    hiddenLemmas: [...hiddenCleanLemmas].toSorted(),
    bridgedAxiomCheck,
    overlay: {
      title: view.title,
      lemmaLabels,
      lemmaGroups,
      hiddenCleanLemmas,
      bridgedEdges,
      proofBranchLabels,
      proofDetails,
      caseEdgeLabels,
    },
  };
}
