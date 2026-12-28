export const AUDIT_FORMAT_VERSION = 2 as const;

export const EXIT_CODES = {
  PASS: 0,
  ISSUES: 1,
  BLOCKED: 2,
  SIGINT: 130,
  SIGTERM: 143,
} as const;

export type ExitCode = (typeof EXIT_CODES)[keyof typeof EXIT_CODES];
export type VerdictExitCode = typeof EXIT_CODES.PASS | typeof EXIT_CODES.ISSUES | typeof EXIT_CODES.BLOCKED;
export type AuditVerdict = "PASS" | "ISSUES" | "BLOCKED";

export const STANDARD_AXIOMS = [
  "propext",
  "Classical.choice",
  "Quot.sound",
] as const;

export const TRUST_FINDING_CATEGORIES = [
  "sorry",
  "synthetic-sorry-error",
  "open-goal",
  "native-axiom",
  "custom-axiom",
  "unsafe",
  "partial",
  "implemented-by",
  "extern",
  "csimp",
  "replay-rejection",
] as const;

export type TrustFindingCategory = (typeof TRUST_FINDING_CATEGORIES)[number];

export const DECLARATION_KINDS = [
  "theorem",
  "def",
  "opaque",
  "axiom",
  "inductive",
  "constructor",
  "recursor",
  "instance",
  "abbrev",
  "other",
] as const;

export type DeclarationKind = (typeof DECLARATION_KINDS)[number];

export const TRUST_ESCAPE_FLAGS = [
  "unsafe",
  "partial",
  "implemented_by",
  "extern",
  "csimp",
] as const;

export type TrustEscapeFlag = (typeof TRUST_ESCAPE_FLAGS)[number];

export const DEPENDENCY_EDGE_KINDS = ["proof", "def"] as const;
export type DependencyEdgeKind = (typeof DEPENDENCY_EDGE_KINDS)[number];

export const PROOF_STATUSES = ["proof", "sorry", "error", "open"] as const;
export type ProofEventStatus = (typeof PROOF_STATUSES)[number];

export const PROOF_COVERAGE_STATUSES = ["complete", "partial", "unsupported"] as const;
export type ProofCoverageStatus = (typeof PROOF_COVERAGE_STATUSES)[number];

export const PROOF_MVAR_STATES = ["open", "assigned", "delayed-assigned", "missing"] as const;
export type ProofMVarState = (typeof PROOF_MVAR_STATES)[number];

export const PROOF_TRANSITION_SOURCES = ["lean-info-tree", "offline-fixture", "offline-stub"] as const;
export type ProofTransitionSource = (typeof PROOF_TRANSITION_SOURCES)[number];

export const PROOF_FINAL_STATE_SOURCES = [
  "lean-metavar-context",
  "lean-checked-declaration",
  "offline-fixture",
  "offline-stub",
] as const;
export type ProofFinalStateSource = (typeof PROOF_FINAL_STATE_SOURCES)[number];

export const PROOF_PARENT_RELATIONS = ["nested", "successor"] as const;
export type ProofParentRelation = (typeof PROOF_PARENT_RELATIONS)[number];

export const PROOF_NODE_KINDS = ["tactic", "equation-arm", "term", "termination", "block"] as const;
export type ProofNodeKind = (typeof PROOF_NODE_KINDS)[number];

export const PROOF_ROOT_KINDS = ["tactic", "equation", "term", "termination"] as const;
export type ProofRootKind = (typeof PROOF_ROOT_KINDS)[number];

export const REPLAY_STATUSES = ["passed", "rejected", "unavailable", "failed"] as const;
export type ReplayStatus = (typeof REPLAY_STATUSES)[number];

export const EVIDENCE_KINDS = ["live-lean", "offline-fixture", "offline-stub"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const RESOLUTION_SOURCES = ["LEAN_SYSROOT", "PATH", "none"] as const;
export type ResolutionSource = (typeof RESOLUTION_SOURCES)[number];

export const ALLOWLIST_STATUSES = ["verified", "untested", "mismatched", "missing"] as const;
export type AllowlistStatus = (typeof ALLOWLIST_STATUSES)[number];

export const ISOLATION_MODES = ["direct-read", "disposable-copy"] as const;
export type IsolationMode = (typeof ISOLATION_MODES)[number];

export const CLEANUP_STATUSES = ["not-needed", "removed", "failed", "retained"] as const;
export type CleanupStatus = (typeof CLEANUP_STATUSES)[number];

export const OUTSIDE_TCB_STATUSES = ["disclosed", "not-applicable", "missing"] as const;
export type OutsideTcbStatus = (typeof OUTSIDE_TCB_STATUSES)[number];

export const DIAGNOSTIC_SEVERITIES = ["error", "warning", "info"] as const;
export type DiagnosticSeverity = (typeof DIAGNOSTIC_SEVERITIES)[number];

export interface SourceSpan {
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly endLine?: number;
  readonly endColumn?: number;
}

export interface AuditRequest {
  readonly targetPath?: string;
  readonly theorem: string;
  readonly promise?: string;
  readonly harm?: string;
  readonly assumptions: readonly string[];
  readonly outDir?: string;
  readonly viewPath?: string;
  readonly contractNotes?: string;
}

export interface ToolchainEvidence {
  readonly toolchainRaw?: string;
  readonly toolchainPin?: string;
  readonly toolchainDigest?: string;
  readonly resolutionSource: ResolutionSource;
  readonly sysroot?: string;
  readonly leanPath?: string;
  readonly lakePath?: string;
  readonly leancheckerPath?: string;
  readonly leanVersion?: string;
  readonly lakeVersion?: string;
  readonly leancheckerVersion?: string;
  readonly os: string;
  readonly arch: string;
  readonly allowlistStatus: AllowlistStatus;
}

export interface SourceSnapshot {
  readonly gitRevision?: string;
  readonly isolationMode: IsolationMode;
  readonly workspacePath?: string;
  readonly cleanupStatus: CleanupStatus;
  readonly fileHashes: Readonly<Record<string, string>>;
  readonly viewDigest?: string;
  readonly mutationDetected?: boolean;
}

export interface DependencyEdge {
  readonly from: string;
  readonly to: string;
  readonly kind: DependencyEdgeKind;
  readonly span?: SourceSpan;
}

export interface FailingTactic {
  readonly message: string;
  readonly span?: SourceSpan;
}

export interface DeclarationFact {
  readonly name: string;
  readonly kind: DeclarationKind;
  readonly isImported: boolean;
  readonly isMeta: boolean;
  readonly span?: SourceSpan;
  readonly statement?: string;
  readonly rawStatement?: string;
  readonly rawStatementSpan?: SourceSpan;
  readonly docstring?: string;
  readonly moduleName?: string;
  readonly mutualGroup?: string;
  readonly axioms: readonly string[];
  readonly escapes: readonly TrustEscapeFlag[];
  readonly explicitSorrySpans: readonly SourceSpan[];
  readonly syntheticSorrySpans: readonly SourceSpan[];
  readonly openGoals: readonly string[];
  readonly failingTactics: readonly FailingTactic[];
  readonly hasTermModePortion?: boolean;
}

export interface ProofGoal {
  readonly id: string;
  readonly mvarId: string;
  readonly rootId: string;
  readonly statement: string;
  readonly hypotheses: readonly string[];
  readonly status: ProofEventStatus;
}

export interface ProofMVarEvidence {
  readonly id: string;
  readonly state: ProofMVarState;
}

export interface ProofTransitionEvidence {
  readonly source: ProofTransitionSource;
  readonly before: readonly ProofMVarEvidence[];
  readonly after: readonly ProofMVarEvidence[];
  readonly mctxAfter: readonly ProofMVarEvidence[];
  readonly closedMVars: readonly string[];
}

export interface CheckedTermEvidence {
  readonly source: "lean-checked-declaration" | "offline-fixture" | "offline-stub";
  readonly expression: string;
  readonly expectedType: string;
  readonly checked: boolean;
}

export interface ProofNode {
  readonly id: string;
  readonly rootId: string;
  readonly parentId: string | null;
  readonly parentRelation?: ProofParentRelation;
  readonly kind: ProofNodeKind;
  readonly label: string;
  readonly span?: SourceSpan;
  readonly goalsBefore: readonly string[];
  readonly goalsAfter: readonly string[];
  readonly status: ProofEventStatus;
  readonly transitionEvidence?: ProofTransitionEvidence;
  readonly termEvidence?: CheckedTermEvidence;
  readonly detail?: string;
  readonly branchKey?: string;
  readonly partialCoverage?: boolean;
  readonly inlineCandidate?: boolean;
  readonly edgeLabel?: string;
}

export interface ProofRoot {
  readonly id: string;
  readonly kind: ProofRootKind;
  readonly declaration: string;
  readonly rootNodeId: string | null;
  readonly span?: SourceSpan;
  readonly coverage: ProofCoverageStatus;
  readonly partialCoverageNote?: string;
}

export interface ProofFinalState {
  readonly rootId: string;
  readonly source: ProofFinalStateSource;
  readonly mvars: readonly ProofMVarEvidence[];
  readonly finalOpenMVars: readonly string[];
}

export interface ProofEvidence {
  readonly finalStates: readonly ProofFinalState[];
}

export interface Diagnostic {
  readonly severity: DiagnosticSeverity;
  readonly message: string;
  readonly declaration?: string;
  readonly span?: SourceSpan;
}

export interface DoubtPathStep {
  readonly declaration: string;
  readonly edgeKind: "start" | DependencyEdgeKind;
}

export interface TrustFinding {
  readonly id: string;
  readonly category: TrustFindingCategory;
  readonly declaration: string;
  readonly detail: string;
  readonly span?: SourceSpan;
  readonly path: readonly DoubtPathStep[];
}

export interface ReplayEvidence {
  readonly status: ReplayStatus;
  readonly simulated?: boolean;
  readonly command?: string;
  readonly version?: string;
  readonly output?: string;
  readonly detail?: string;
}

export interface ConsistencyCheck {
  readonly name: "axiom-closure" | "proof-tree";
  readonly passed: boolean;
  readonly details: readonly string[];
}

export interface OutsideTcbEntry {
  readonly id: string;
  readonly title: string;
  readonly status: OutsideTcbStatus;
  readonly detail: string;
}

export interface ChartBudget {
  readonly nominalCap: number;
  readonly drawn: number;
  readonly hidden: number;
  readonly total: number;
  readonly doubtOverride: boolean;
  readonly viewHidden: number;
}

export interface FactsDocument {
  readonly format: typeof AUDIT_FORMAT_VERSION;
  // Older format 2 documents identify the evidence source only.
  readonly inputMode?: "file" | "facts";
  readonly evidenceKind: EvidenceKind;
  readonly moduleHeader: boolean;
  readonly target: string;
  readonly targetCandidates: readonly string[];
  readonly request: AuditRequest;
  readonly toolchain: ToolchainEvidence;
  readonly snapshot: SourceSnapshot;
  readonly declarations: readonly DeclarationFact[];
  readonly edges: readonly DependencyEdge[];
  // Older format 2 records give proof-root coverage only.
  readonly dependencyCoverage?: {
    readonly status: "complete" | "partial";
    readonly summarizedImports: readonly string[];
  };
  readonly collectedAxioms: readonly string[];
  readonly proofGoals: readonly ProofGoal[];
  readonly proofNodes: readonly ProofNode[];
  readonly proofRoots: readonly ProofRoot[];
  readonly proofEvidence: ProofEvidence;
  readonly diagnostics: readonly Diagnostic[];
  readonly findings: readonly TrustFinding[];
  readonly replay: ReplayEvidence;
  readonly consistency: readonly ConsistencyCheck[];
  readonly outsideTcb: readonly OutsideTcbEntry[];
  readonly lemmaBudget?: ChartBudget;
  readonly proofBudget?: ChartBudget;
  readonly commands: readonly string[];
  readonly limits: readonly string[];
  readonly verdict: AuditVerdict;
  readonly exitCode: VerdictExitCode;
  readonly blockedReasons: readonly string[];
}

export type ValidationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly errors: readonly string[] };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

function isOneOf<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

function checkOptionalString(obj: Record<string, unknown>, key: string, loc: string, errors: string[]): void {
  if (Object.hasOwn(obj, key) && obj[key] !== undefined && typeof obj[key] !== "string") {
    errors.push(`${loc}.${key}: must be a string`);
  }
}

function checkOptionalBoolean(obj: Record<string, unknown>, key: string, loc: string, errors: string[]): void {
  if (Object.hasOwn(obj, key) && obj[key] !== undefined && typeof obj[key] !== "boolean") {
    errors.push(`${loc}.${key}: must be a boolean`);
  }
}

function checkSpan(value: unknown, loc: string, errors: string[]): void {
  if (!isRecord(value)) {
    errors.push(`${loc}: must be an object`);
    return;
  }
  if (typeof value.file !== "string" || !value.file.length) errors.push(`${loc}.file: must be a non-empty string`);
  if (!isPositiveInt(value.line)) errors.push(`${loc}.line: must be a positive integer`);
  if (!isPositiveInt(value.column)) errors.push(`${loc}.column: must be a positive integer`);
  if (value.endLine !== undefined && !isPositiveInt(value.endLine)) errors.push(`${loc}.endLine: must be a positive integer`);
  if (value.endColumn !== undefined && !isPositiveInt(value.endColumn)) errors.push(`${loc}.endColumn: must be a positive integer`);
}

function checkBudget(value: unknown, loc: string, errors: string[]): void {
  if (!isRecord(value)) {
    errors.push(`${loc}: must be an object`);
    return;
  }
  for (const key of ["nominalCap", "drawn", "hidden", "total", "viewHidden"] as const) {
    if (!isNonNegativeInt(value[key])) errors.push(`${loc}.${key}: must be a non-negative integer`);
  }
  if (typeof value.doubtOverride !== "boolean") errors.push(`${loc}.doubtOverride: must be a boolean`);
}

export function validateFactsDocument(input: unknown): ValidationResult<FactsDocument> {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: ["facts: root value must be a JSON object"] };
  }
  if (input.format === 1) {
    errors.push("facts.format: Format 1 contains legacy synthetic proof-tree facts. These facts cannot pass the proof-tree check. Run the source audit again with the format 2 extractor.");
  } else if (input.format !== AUDIT_FORMAT_VERSION) {
    errors.push(`facts.format: expected ${AUDIT_FORMAT_VERSION}`);
  }
  if (input.inputMode !== undefined && !isOneOf(["file", "facts"], input.inputMode)) {
    errors.push("facts.inputMode: expected file or facts");
  }
  if (!isOneOf(EVIDENCE_KINDS, input.evidenceKind)) {
    errors.push(`facts.evidenceKind: must be one of ${EVIDENCE_KINDS.join(", ")}`);
  }
  if (typeof input.moduleHeader !== "boolean") errors.push("facts.moduleHeader: must be a boolean");
  if (typeof input.target !== "string") errors.push("facts.target: must be a string");
  if (!isStringArray(input.targetCandidates)) errors.push("facts.targetCandidates: must be a string array");

  if (!isRecord(input.request)) {
    errors.push("facts.request: must be an object");
  } else {
    checkOptionalString(input.request, "targetPath", "facts.request", errors);
    if (typeof input.request.theorem !== "string") errors.push("facts.request.theorem: must be a string");
    checkOptionalString(input.request, "promise", "facts.request", errors);
    checkOptionalString(input.request, "harm", "facts.request", errors);
    checkOptionalString(input.request, "outDir", "facts.request", errors);
    checkOptionalString(input.request, "viewPath", "facts.request", errors);
    checkOptionalString(input.request, "contractNotes", "facts.request", errors);
    if (!isStringArray(input.request.assumptions)) errors.push("facts.request.assumptions: must be a string array");
  }

  if (!isRecord(input.toolchain)) {
    errors.push("facts.toolchain: must be an object");
  } else {
    for (const key of ["toolchainRaw", "toolchainPin", "toolchainDigest", "sysroot", "leanPath", "lakePath", "leancheckerPath", "leanVersion", "lakeVersion", "leancheckerVersion"]) {
      checkOptionalString(input.toolchain, key, "facts.toolchain", errors);
    }
    if (!isOneOf(RESOLUTION_SOURCES, input.toolchain.resolutionSource)) {
      errors.push(`facts.toolchain.resolutionSource: must be one of ${RESOLUTION_SOURCES.join(", ")}`);
    }
    if (typeof input.toolchain.os !== "string" || !input.toolchain.os.length) errors.push("facts.toolchain.os: must be a non-empty string");
    if (typeof input.toolchain.arch !== "string" || !input.toolchain.arch.length) errors.push("facts.toolchain.arch: must be a non-empty string");
    if (!isOneOf(ALLOWLIST_STATUSES, input.toolchain.allowlistStatus)) {
      errors.push(`facts.toolchain.allowlistStatus: must be one of ${ALLOWLIST_STATUSES.join(", ")}`);
    }
  }

  if (!isRecord(input.snapshot)) {
    errors.push("facts.snapshot: must be an object");
  } else {
    checkOptionalString(input.snapshot, "gitRevision", "facts.snapshot", errors);
    checkOptionalString(input.snapshot, "workspacePath", "facts.snapshot", errors);
    checkOptionalString(input.snapshot, "viewDigest", "facts.snapshot", errors);
    checkOptionalBoolean(input.snapshot, "mutationDetected", "facts.snapshot", errors);
    if (!isOneOf(ISOLATION_MODES, input.snapshot.isolationMode)) {
      errors.push(`facts.snapshot.isolationMode: must be one of ${ISOLATION_MODES.join(", ")}`);
    }
    if (!isOneOf(CLEANUP_STATUSES, input.snapshot.cleanupStatus)) {
      errors.push(`facts.snapshot.cleanupStatus: must be one of ${CLEANUP_STATUSES.join(", ")}`);
    }
    if (!isRecord(input.snapshot.fileHashes) || Object.values(input.snapshot.fileHashes).some((v) => typeof v !== "string")) {
      errors.push("facts.snapshot.fileHashes: must be a string-to-string object");
    }
  }

  if (!Array.isArray(input.declarations)) {
    errors.push("facts.declarations: must be an array");
  } else {
    input.declarations.forEach((decl, i) => {
      const loc = `facts.declarations[${i}]`;
      if (!isRecord(decl)) {
        errors.push(`${loc}: must be an object`);
        return;
      }
      if (typeof decl.name !== "string" || !decl.name.length) errors.push(`${loc}.name: must be a non-empty string`);
      if (!isOneOf(DECLARATION_KINDS, decl.kind)) errors.push(`${loc}.kind: must be one of ${DECLARATION_KINDS.join(", ")}`);
      if (typeof decl.isImported !== "boolean") errors.push(`${loc}.isImported: must be a boolean`);
      if (typeof decl.isMeta !== "boolean") errors.push(`${loc}.isMeta: must be a boolean`);
      if (decl.span !== undefined) checkSpan(decl.span, `${loc}.span`, errors);
      if (decl.rawStatementSpan !== undefined) checkSpan(decl.rawStatementSpan, `${loc}.rawStatementSpan`, errors);
      for (const key of ["statement", "rawStatement", "docstring", "moduleName", "mutualGroup"]) {
        checkOptionalString(decl, key, loc, errors);
      }
      checkOptionalBoolean(decl, "hasTermModePortion", loc, errors);
      if (!isStringArray(decl.axioms)) errors.push(`${loc}.axioms: must be a string array`);
      if (!Array.isArray(decl.escapes) || decl.escapes.some((e) => !isOneOf(TRUST_ESCAPE_FLAGS, e))) {
        errors.push(`${loc}.escapes: must be an array of ${TRUST_ESCAPE_FLAGS.join(", ")}`);
      }
      if (!Array.isArray(decl.explicitSorrySpans)) {
        errors.push(`${loc}.explicitSorrySpans: must be an array`);
      } else {
        decl.explicitSorrySpans.forEach((span, j) => checkSpan(span, `${loc}.explicitSorrySpans[${j}]`, errors));
      }
      if (!Array.isArray(decl.syntheticSorrySpans)) {
        errors.push(`${loc}.syntheticSorrySpans: must be an array`);
      } else {
        decl.syntheticSorrySpans.forEach((span, j) => checkSpan(span, `${loc}.syntheticSorrySpans[${j}]`, errors));
      }
      if (!isStringArray(decl.openGoals)) errors.push(`${loc}.openGoals: must be a string array`);
      if (!Array.isArray(decl.failingTactics)) {
        errors.push(`${loc}.failingTactics: must be an array`);
      } else {
        decl.failingTactics.forEach((ft, j) => {
          if (!isRecord(ft) || typeof ft.message !== "string") {
            errors.push(`${loc}.failingTactics[${j}]: must have a string message`);
          } else if (ft.span !== undefined) {
            checkSpan(ft.span, `${loc}.failingTactics[${j}].span`, errors);
          }
        });
      }
    });
  }

  if (!Array.isArray(input.edges)) {
    errors.push("facts.edges: must be an array");
  } else {
    input.edges.forEach((edge, i) => {
      const loc = `facts.edges[${i}]`;
      if (!isRecord(edge)) {
        errors.push(`${loc}: must be an object`);
        return;
      }
      if (typeof edge.from !== "string" || !edge.from.length) errors.push(`${loc}.from: must be a non-empty string`);
      if (typeof edge.to !== "string" || !edge.to.length) errors.push(`${loc}.to: must be a non-empty string`);
      if (!isOneOf(DEPENDENCY_EDGE_KINDS, edge.kind)) errors.push(`${loc}.kind: must be one of ${DEPENDENCY_EDGE_KINDS.join(", ")}`);
      if (edge.span !== undefined) checkSpan(edge.span, `${loc}.span`, errors);
    });
  }

  const coverage = input.dependencyCoverage;
  if (coverage !== undefined && (!isRecord(coverage) || !isOneOf(["complete", "partial"], coverage.status)
    || !isStringArray(coverage.summarizedImports) || coverage.summarizedImports.some((name) => !name.trim()))) {
    errors.push("facts.dependencyCoverage: expected status (complete | partial) and summarizedImports (non-empty names)");
  }
  if (!isStringArray(input.collectedAxioms)) errors.push("facts.collectedAxioms: must be a string array");

  if (!Array.isArray(input.proofGoals)) {
    errors.push("facts.proofGoals: must be an array");
  } else {
    input.proofGoals.forEach((goal, i) => {
      const loc = `facts.proofGoals[${i}]`;
      if (!isRecord(goal)) {
        errors.push(`${loc}: must be an object`);
        return;
      }
      if (typeof goal.id !== "string" || !goal.id.length) errors.push(`${loc}.id: must be a non-empty string`);
      if (typeof goal.mvarId !== "string" || !goal.mvarId.length) errors.push(`${loc}.mvarId: must be a non-empty Lean metavariable identifier`);
      if (typeof goal.rootId !== "string" || !goal.rootId.length) errors.push(`${loc}.rootId: must be a non-empty proof root identifier`);
      if (typeof goal.statement !== "string") errors.push(`${loc}.statement: must be a string`);
      if (!isStringArray(goal.hypotheses)) errors.push(`${loc}.hypotheses: must be a string array`);
      if (!isOneOf(PROOF_STATUSES, goal.status)) errors.push(`${loc}.status: must be one of ${PROOF_STATUSES.join(", ")}`);
    });
  }

  if (!Array.isArray(input.proofNodes)) {
    errors.push("facts.proofNodes: must be an array");
  } else {
    input.proofNodes.forEach((node, i) => {
      const loc = `facts.proofNodes[${i}]`;
      if (!isRecord(node)) {
        errors.push(`${loc}: must be an object`);
        return;
      }
      if (typeof node.id !== "string" || !node.id.length) errors.push(`${loc}.id: must be a non-empty string`);
      if (typeof node.rootId !== "string" || !node.rootId.length) errors.push(`${loc}.rootId: must be a non-empty proof root identifier`);
      if (node.parentId !== null && typeof node.parentId !== "string") errors.push(`${loc}.parentId: must be a string or null`);
      if (node.parentRelation !== undefined && !isOneOf(PROOF_PARENT_RELATIONS, node.parentRelation)) {
        errors.push(`${loc}.parentRelation: must be one of ${PROOF_PARENT_RELATIONS.join(", ")}`);
      }
      if (!isOneOf(PROOF_NODE_KINDS, node.kind)) errors.push(`${loc}.kind: must be one of ${PROOF_NODE_KINDS.join(", ")}`);
      if (typeof node.label !== "string") errors.push(`${loc}.label: must be a string`);
      if (node.span !== undefined) checkSpan(node.span, `${loc}.span`, errors);
      if (!isStringArray(node.goalsBefore)) errors.push(`${loc}.goalsBefore: must be a string array`);
      if (!isStringArray(node.goalsAfter)) errors.push(`${loc}.goalsAfter: must be a string array`);
      if (!isOneOf(PROOF_STATUSES, node.status)) errors.push(`${loc}.status: must be one of ${PROOF_STATUSES.join(", ")}`);
      for (const key of ["detail", "branchKey", "edgeLabel"]) checkOptionalString(node, key, loc, errors);
      for (const key of ["partialCoverage", "inlineCandidate"]) checkOptionalBoolean(node, key, loc, errors);
      if (node.transitionEvidence !== undefined) {
        const evidenceLoc = `${loc}.transitionEvidence`;
        if (!isRecord(node.transitionEvidence)) {
          errors.push(`${evidenceLoc}: must be an object`);
        } else {
          if (!isOneOf(PROOF_TRANSITION_SOURCES, node.transitionEvidence.source)) {
            errors.push(`${evidenceLoc}.source: must be one of ${PROOF_TRANSITION_SOURCES.join(", ")}`);
          }
          for (const key of ["before", "after", "mctxAfter"] as const) {
            const stateList = node.transitionEvidence[key];
            if (!Array.isArray(stateList)) {
              errors.push(`${evidenceLoc}.${key}: must be an array`);
            } else {
              stateList.forEach((state, j) => {
                const stateLoc = `${evidenceLoc}.${key}[${j}]`;
                if (!isRecord(state) || typeof state.id !== "string" || !state.id.length
                  || !isOneOf(PROOF_MVAR_STATES, state.state)) {
                  errors.push(`${stateLoc}: must have a non-empty id and valid metavariable state`);
                }
              });
            }
          }
          if (!isStringArray(node.transitionEvidence.closedMVars)) {
            errors.push(`${evidenceLoc}.closedMVars: must be a string array`);
          }
        }
      }
      if (node.termEvidence !== undefined) {
        const termLoc = `${loc}.termEvidence`;
        if (!isRecord(node.termEvidence)
          || !isOneOf(["lean-checked-declaration", "offline-fixture", "offline-stub"], node.termEvidence.source)
          || typeof node.termEvidence.expression !== "string" || !node.termEvidence.expression.length
          || typeof node.termEvidence.expectedType !== "string" || !node.termEvidence.expectedType.length
          || typeof node.termEvidence.checked !== "boolean") {
          errors.push(`${termLoc}: must contain a source, non-empty expression and expectedType, and boolean checked`);
        }
      }
    });
  }

  if (!Array.isArray(input.proofRoots)) {
    errors.push("facts.proofRoots: must be an array");
  } else {
    input.proofRoots.forEach((root, i) => {
      const loc = `facts.proofRoots[${i}]`;
      if (!isRecord(root)) {
        errors.push(`${loc}: must be an object`);
        return;
      }
      if (typeof root.id !== "string" || !root.id.length) errors.push(`${loc}.id: must be a non-empty string`);
      if (!isOneOf(PROOF_ROOT_KINDS, root.kind)) errors.push(`${loc}.kind: must be one of ${PROOF_ROOT_KINDS.join(", ")}`);
      if (typeof root.declaration !== "string" || !root.declaration.length) errors.push(`${loc}.declaration: must be a non-empty string`);
      if (root.rootNodeId !== null && typeof root.rootNodeId !== "string") errors.push(`${loc}.rootNodeId: must be a string or null`);
      if (!isOneOf(PROOF_COVERAGE_STATUSES, root.coverage)) errors.push(`${loc}.coverage: must be one of ${PROOF_COVERAGE_STATUSES.join(", ")}`);
      if (root.span !== undefined) checkSpan(root.span, `${loc}.span`, errors);
      checkOptionalString(root, "partialCoverageNote", loc, errors);
    });
  }

  if (!isRecord(input.proofEvidence) || !Array.isArray(input.proofEvidence.finalStates)) {
    errors.push("facts.proofEvidence: must contain a finalStates array");
  } else {
    input.proofEvidence.finalStates.forEach((state, i) => {
      const loc = `facts.proofEvidence.finalStates[${i}]`;
      if (!isRecord(state)) {
        errors.push(`${loc}: must be an object`);
        return;
      }
      if (typeof state.rootId !== "string" || !state.rootId.length) errors.push(`${loc}.rootId: must be a non-empty proof root identifier`);
      if (!isOneOf(PROOF_FINAL_STATE_SOURCES, state.source)) {
        errors.push(`${loc}.source: must be one of ${PROOF_FINAL_STATE_SOURCES.join(", ")}`);
      }
      if (!Array.isArray(state.mvars)) {
        errors.push(`${loc}.mvars: must be an array`);
      } else {
        state.mvars.forEach((mvar, j) => {
          if (!isRecord(mvar) || typeof mvar.id !== "string" || !mvar.id.length
            || !isOneOf(PROOF_MVAR_STATES, mvar.state)) {
            errors.push(`${loc}.mvars[${j}]: must have a non-empty id and valid metavariable state`);
          }
        });
      }
      if (!isStringArray(state.finalOpenMVars)) errors.push(`${loc}.finalOpenMVars: must be a string array`);
    });
  }

  if (!Array.isArray(input.diagnostics)) {
    errors.push("facts.diagnostics: must be an array");
  } else {
    input.diagnostics.forEach((diag, i) => {
      const loc = `facts.diagnostics[${i}]`;
      if (!isRecord(diag)) {
        errors.push(`${loc}: must be an object`);
        return;
      }
      if (!isOneOf(DIAGNOSTIC_SEVERITIES, diag.severity)) errors.push(`${loc}.severity: must be one of ${DIAGNOSTIC_SEVERITIES.join(", ")}`);
      if (typeof diag.message !== "string") errors.push(`${loc}.message: must be a string`);
      checkOptionalString(diag, "declaration", loc, errors);
      if (diag.span !== undefined) checkSpan(diag.span, `${loc}.span`, errors);
    });
  }

  if (!Array.isArray(input.findings)) {
    errors.push("facts.findings: must be an array");
  } else {
    input.findings.forEach((finding, i) => {
      const loc = `facts.findings[${i}]`;
      if (!isRecord(finding)) {
        errors.push(`${loc}: must be an object`);
        return;
      }
      if (typeof finding.id !== "string" || !finding.id.length) errors.push(`${loc}.id: must be a non-empty string`);
      if (!isOneOf(TRUST_FINDING_CATEGORIES, finding.category)) {
        errors.push(`${loc}.category: must be one of ${TRUST_FINDING_CATEGORIES.join(", ")}`);
      }
      if (typeof finding.declaration !== "string" || !finding.declaration.length) errors.push(`${loc}.declaration: must be a non-empty string`);
      if (typeof finding.detail !== "string") errors.push(`${loc}.detail: must be a string`);
      if (finding.span !== undefined) checkSpan(finding.span, `${loc}.span`, errors);
      if (!Array.isArray(finding.path)) {
        errors.push(`${loc}.path: must be an array`);
      } else {
        finding.path.forEach((step, j) => {
          if (!isRecord(step) || typeof step.declaration !== "string" || !isOneOf(["start", ...DEPENDENCY_EDGE_KINDS], step.edgeKind)) {
            errors.push(`${loc}.path[${j}]: must have declaration and edgeKind (start | proof | def)`);
          }
        });
      }
    });
  }

  if (!isRecord(input.replay)) {
    errors.push("facts.replay: must be an object");
  } else {
    if (!isOneOf(REPLAY_STATUSES, input.replay.status)) errors.push(`facts.replay.status: must be one of ${REPLAY_STATUSES.join(", ")}`);
    checkOptionalBoolean(input.replay, "simulated", "facts.replay", errors);
    for (const key of ["command", "version", "output", "detail"]) checkOptionalString(input.replay, key, "facts.replay", errors);
  }

  if (!Array.isArray(input.consistency)) {
    errors.push("facts.consistency: must be an array");
  } else {
    input.consistency.forEach((check, i) => {
      const loc = `facts.consistency[${i}]`;
      if (!isRecord(check) || (check.name !== "axiom-closure" && check.name !== "proof-tree")
        || typeof check.passed !== "boolean" || !isStringArray(check.details)) {
        errors.push(`${loc}: must have name (axiom-closure | proof-tree), boolean passed, and string[] details`);
      }
    });
  }

  if (!Array.isArray(input.outsideTcb)) {
    errors.push("facts.outsideTcb: must be an array");
  } else {
    input.outsideTcb.forEach((entry, i) => {
      const loc = `facts.outsideTcb[${i}]`;
      if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id.length
        || typeof entry.title !== "string" || !isOneOf(OUTSIDE_TCB_STATUSES, entry.status)
        || typeof entry.detail !== "string") {
        errors.push(`${loc}: must have id, title, status, and detail`);
      }
    });
  }

  if (input.lemmaBudget !== undefined) checkBudget(input.lemmaBudget, "facts.lemmaBudget", errors);
  if (input.proofBudget !== undefined) checkBudget(input.proofBudget, "facts.proofBudget", errors);
  if (!isStringArray(input.commands)) errors.push("facts.commands: must be a string array");
  if (!isStringArray(input.limits)) errors.push("facts.limits: must be a string array");
  if (input.verdict !== "PASS" && input.verdict !== "ISSUES" && input.verdict !== "BLOCKED") {
    errors.push("facts.verdict: must be PASS, ISSUES, or BLOCKED");
  }
  if (input.exitCode !== EXIT_CODES.PASS && input.exitCode !== EXIT_CODES.ISSUES && input.exitCode !== EXIT_CODES.BLOCKED) {
    errors.push("facts.exitCode: must be 0, 1, or 2");
  }
  if (!isStringArray(input.blockedReasons)) errors.push("facts.blockedReasons: must be a string array");

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, value: input as unknown as FactsDocument };
}
