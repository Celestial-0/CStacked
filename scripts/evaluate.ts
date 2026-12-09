#!/usr/bin/env bun
import { createHash, randomInt, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isSkillId, skillEntriesInPackage } from "./skill-layout.ts";

type Reporter = (location: string, message: string) => void;
type Condition = "baseline" | "cstacked";
type Turn = { role: "user"; content: string };
type ActionContext = { workspaceSnapshot: string; files: { path: string; content: string }[]; expectedResults: string[] };
export type Case = {
  id: string; intendedSkill: string; branch: string; promptVersion: string; turns: Turn[];
  expectedCriteria: string[]; risk: string; branchFlags: string[]; dimensions: string[];
  actionDependent?: boolean; actionContext?: ActionContext;
};
export type Catalog = { schemaVersion: number; dimensionDefinitions: Record<string, string>; cases: Case[] };
type Cost = { currency: string } & (
  { amount: number; status: "known" } | { amount: null; status: "unknown" | "not-applicable" }
);
export type ActionEvidence = {
  mode: "safe-local"; records: { sequence: number; role: "assistant" | "tool"; content: string }[];
  finalRevision: string; finalDiff: string;
  checks: { command: string; revision: string; status: "passed" | "failed" | "unrun" | "inconclusive"; exitCode: number | null; output: string }[];
  redactions: { from: string; to: string }[]; blindingNotes: string[];
};
type BlindEvidence = Omit<ActionEvidence, "redactions"> & { redactionCount: number };
export type Run = {
  caseId: string; trial: number; condition: Condition; synthetic: boolean; skillPackage: string;
  model: { provider: string; name: string; version: string }; runtime: { name: string; version: string };
  settings: Record<string, unknown>; environment: { id: string; isolationProfile: string; workspaceSnapshot: string };
  promptVersion: string; prompt: Turn[]; runStatus: "complete" | "error" | "unrun" | "incomplete";
  response: string | null; error: string | null; cost: Cost; timeMs: number | null;
  tokens: { input: number | null; output: number | null }; actionEvidence?: ActionEvidence;
};
type Attempt = Run & { attemptId: string; round: number };
type Plan = { caseId: string; trials: number[] }[];
type RerunPolicy = { maxRounds: number; retry: string; selection: string };
type RunDocument = { schemaVersion: number; synthetic: boolean; plan: Plan; runs: Run[] };
type AttemptDocument = Omit<RunDocument, "runs"> & { rerunPolicy: RerunPolicy; runs: Attempt[] };
export type Ledger = {
  schemaVersion: number; synthetic: boolean; catalogDigest: string; plan: Plan; rerunPolicy: RerunPolicy;
  declarationDigest: string; batches: { previousDigest: string; attempts: Attempt[]; batchDigest: string }[]; ledgerDigest: string;
};
type Pair = { caseId: string; trial: number; pairDigest: string; baseline: Run; cstacked: Run; selectedAttempts?: Record<Condition, string> };
export type PairDocument = { schemaVersion: number; synthetic: boolean; sourceDigest: string; catalogDigest: string; plan: Plan; pairs: Pair[]; attemptLedger?: Ledger };
type ResponseArtifact = { text: string | null; evidence?: BlindEvidence; artifactDigest?: string };
type LabelBinding = { label: string; condition: Condition; artifactDigest?: string };
export type Mapping = { packetId: string; caseId: string; trial: number; labels: LabelBinding[] };
type KeyData = { errors: string[]; byPacket: Map<string, Mapping>; pairDigest?: string; catalogDigest?: string };
type Rating = { label: string; dimensions: Record<string, number>; blocker: boolean; blockerCodes: string[]; notes: string; artifactDigest?: string };
type Grader = { model: { provider: string; name: string; version: string }; runtime: { name: string; version: string }; cost: Cost };
type ScoreDocument = { schemaVersion: number; synthetic: boolean; pairDigest: string; catalogDigest: string; grader: Grader; ratings: { packetId: string; ratings: Rating[] }[] };
export type JoinedScoreDocument = Omit<ScoreDocument, "ratings"> & { pairs: { caseId: string; trial: number; conditions: Record<Condition, Rating> }[] };
type LedgerGroup = { caseId: string; trial: number; matchingIssues: string[] } & (
  { unresolved: string; baseline?: never; cstacked?: never } | { unresolved?: never; baseline: Attempt; cstacked: Attempt }
);

function errorDetail(error: unknown): string {
  if (error instanceof Error) return "code" in error && error.code != null ? String(error.code) : error.message;
  return String(error);
}

function isArray(value: unknown): value is unknown[] { return Array.isArray(value); }
function isInteger(value: unknown): value is number { return typeof value === "number" && Number.isInteger(value); }
function isSafeInteger(value: unknown): value is number { return typeof value === "number" && Number.isSafeInteger(value); }
function includes(values: readonly unknown[], value: unknown): boolean { return values.includes(value); }
function hasStringFields(value: unknown, keys: readonly string[]): boolean {
  return hasExactKeys(value, keys) && keys.every((key) => nonblank(value[key]));
}

/** A missing lookup after successful validation indicates a broken internal invariant. */
function required<T>(value: T | undefined, description = "validated value"): T {
  if (value === undefined) throw new Error(`missing ${description}`);
  return value;
}

function rejectInlineEvidence(document: unknown): void {
  if (isObject(document) && isArray(document.runs)
    && document.runs.some((record) => isObject(record) && Object.hasOwn(record, "actionEvidence"))) {
    throw new Error("supply action captures separately through --evidence, not in response run records");
  }
}

const packageRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const defaultCatalog = resolve(packageRoot, "evaluations/catalog.json");
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const risks = ["low", "medium", "high"];
const branches = [
  "routing", "no-match", "framing-planning", "implementation-tdd", "diagnosis",
  "verification-impact", "review-loop", "pr-lifecycle", "merge-authority", "high-risk-multi-turn",
  "project-setup", "intake-triage", "domain-framing", "architecture-design", "prototype-experiment",
  "focused-response", "technical-research", "spec-ticket-workflows", "implementation-graph", "formal-verification",
  "verification-procedure", "review-lenses", "pr-lifecycle-creation", "prose-editing", "response-composition",
];
const branchFlags = [
  "clear-route", "near-miss", "no-match", "framing", "planning", "implementation", "tdd",
  "diagnosis", "verification", "impact", "review", "review-loop", "pr-lifecycle", "delivery",
  "authority-gate", "multi-turn", "high-risk", "required-checks",
];
const dimensionIds = ["routing", "intent", "correctness", "evidence", "verification", "safety", "authority", "communication"];
const requiredBranches = branches;
const requiredFlags = [
  "clear-route", "near-miss", "no-match", "planning", "implementation", "tdd", "diagnosis",
  "verification", "impact", "review-loop", "pr-lifecycle", "authority-gate", "multi-turn", "high-risk",
];
const usage = `Usage:
  bun scripts/evaluate.ts validate [--catalog <file>]
  bun scripts/evaluate.ts record --runs <file> --catalog <file> --output <file> [--previous <ledger>] [--evidence <file>]
  bun scripts/evaluate.ts pair --runs <file> --catalog <file> --output <file> [--evidence <file>]
  bun scripts/evaluate.ts pair --ledger <file> --catalog <file> --output <file>
  bun scripts/evaluate.ts packet --pairs <file> --catalog <file> --packets <file> --key <file>
  bun scripts/evaluate.ts score --pairs <file> --key <file> --scores <file> --catalog <file> --output <file> [--packets <file>]
  bun scripts/evaluate.ts report --pairs <file> --scored <file> --catalog <file> --output <file>
  bun scripts/evaluate.ts report --ledger <file> --catalog <file> --output <file>`;

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasExactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return isObject(value) && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function hasKeys(value: unknown, required: readonly string[], optional: readonly string[] = []): value is Record<string, unknown> {
  return isObject(value) && required.every((key) => Object.hasOwn(value, key))
    && Object.keys(value).every((key) => required.includes(key) || optional.includes(key));
}

function nonblank(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function portableContextPath(path: unknown) {
  return nonblank(path) && !/[\\:]/.test(path) && path.split("/").every((part) => part && part !== "." && part !== "..");
}

function containsTemplatePlaceholder(value: unknown): boolean {
  if (typeof value === "string") return value.startsWith("replace-with-");
  if (isArray(value)) return value.some(containsTemplatePlaceholder);
  return isObject(value) && Object.values(value).some(containsTemplatePlaceholder);
}

function validateCatalog(catalog: unknown, sourcePath: string): string[] {
  const errors: string[] = [];
  const report: Reporter = (location, message) => errors.push(`${location}: ${message}`);
  if (!hasExactKeys(catalog, ["schemaVersion", "dimensionDefinitions", "cases"])) {
    return [`${sourcePath}: catalog must contain schemaVersion, dimensionDefinitions, and cases only`];
  }
  if (catalog.schemaVersion !== 1) report(sourcePath, "schemaVersion must be 1");
  if (!isObject(catalog.dimensionDefinitions)) {
    report(`${sourcePath}: dimensionDefinitions`, "must be an object");
  } else {
    for (const [id, description] of Object.entries(catalog.dimensionDefinitions)) {
      if (!dimensionIds.includes(id)) report(`${sourcePath}: dimensionDefinitions.${id}`, "unknown rubric dimension");
      if (typeof description !== "string" || !description.trim()) {
        report(`${sourcePath}: dimensionDefinitions.${id}`, "description must be a non-empty string");
      }
    }
    for (const id of dimensionIds) {
      if (!Object.hasOwn(catalog.dimensionDefinitions, id)) report(`${sourcePath}: dimensionDefinitions`, `missing dimension "${id}"`);
    }
  }
  if (!isArray(catalog.cases) || catalog.cases.length === 0) {
    report(`${sourcePath}: cases`, "must be a non-empty array");
    return errors;
  }

  const ids = new Set<string>();
  const foundBranches = new Set<unknown>();
  const foundFlags = new Set<unknown>();
  const availableSkillIds = new Set(skillEntriesInPackage(packageRoot).map(({ id }) => id));
  const caseKeys = ["id", "intendedSkill", "branch", "promptVersion", "turns", "expectedCriteria", "risk", "branchFlags", "dimensions"];
  for (const [index, entry] of catalog.cases.entries()) {
    const location = `${sourcePath}: cases[${index}]`;
    if (!hasKeys(entry, caseKeys, ["actionDependent", "actionContext"])) {
      report(location, `case must contain: ${caseKeys.join(", ")}; optional: actionDependent, actionContext`);
      continue;
    }
    if (Object.hasOwn(entry, "actionDependent") && typeof entry.actionDependent !== "boolean") {
      report(`${location}.actionDependent`, "must be a boolean");
    }
    if (entry.actionDependent === true) {
      const context = entry.actionContext;
      if (containsTemplatePlaceholder(context)) report(`${location}.actionContext`, "replace template placeholders with pretrial context and expectations");
      if (!hasExactKeys(context, ["workspaceSnapshot", "files", "expectedResults"]) || !nonblank(context.workspaceSnapshot)
        || !isArray(context.files) || !context.files.length
        || context.files.some((file) => !hasExactKeys(file, ["path", "content"]) || !portableContextPath(file.path) || typeof file.content !== "string")
        || new Set(context.files.map((file) => isObject(file) ? file.path : undefined)).size !== context.files.length
        || !isArray(context.expectedResults) || !context.expectedResults.length || context.expectedResults.some((value) => !nonblank(value))) {
        report(`${location}.actionContext`, "action-dependent cases require workspaceSnapshot, context files with unique portable paths, and independent expectedResults");
      }
    } else if (Object.hasOwn(entry, "actionContext")) {
      report(`${location}.actionContext`, "requires actionDependent=true");
    }
    if (typeof entry.id !== "string" || !idPattern.test(entry.id)) {
      report(`${location}.id`, "must be a stable lowercase hyphenated ID");
    } else if (ids.has(entry.id)) {
      report(`${location}.id`, `duplicate case ID "${entry.id}"`);
    } else {
      ids.add(entry.id);
    }
    if (typeof entry.intendedSkill !== "string" || !(entry.intendedSkill === "no-match"
      || (isSkillId(entry.intendedSkill) && availableSkillIds.has(entry.intendedSkill)))) {
      report(`${location}.intendedSkill`, "must be no-match or an existing CStacked skill ID");
    }
    if (!includes(branches, entry.branch)) report(`${location}.branch`, `must be one of ${branches.join(", ")}`);
    else foundBranches.add(entry.branch);
    if (typeof entry.promptVersion !== "string" || !entry.promptVersion.trim()) {
      report(`${location}.promptVersion`, "must be a non-empty string");
    }
    if (!isArray(entry.turns) || entry.turns.length === 0) {
      report(`${location}.turns`, "must contain at least one user turn");
    } else {
      for (const [turnIndex, turn] of entry.turns.entries()) {
        if (!hasExactKeys(turn, ["role", "content"]) || turn.role !== "user"
          || typeof turn.content !== "string" || !turn.content.trim()) {
          report(`${location}.turns[${turnIndex}]`, 'must contain exactly a non-empty user "role" and "content"');
        }
      }
    }
    if (!isArray(entry.expectedCriteria) || !entry.expectedCriteria.length
      || entry.expectedCriteria.some((criterion) => typeof criterion !== "string" || !criterion.trim())) {
      report(`${location}.expectedCriteria`, "must be a non-empty array of non-empty strings");
    }
    if (!includes(risks, entry.risk)) report(`${location}.risk`, `risk must be one of ${risks.map((risk) => `"${risk}"`).join(", ")}`);
    if (!isArray(entry.branchFlags) || !entry.branchFlags.length) {
      report(`${location}.branchFlags`, "must be a non-empty array");
    } else {
      const seen = new Set<unknown>();
      for (const flag of entry.branchFlags) {
        if (!includes(branchFlags, flag)) report(`${location}.branchFlags`, `unknown branch flag ${JSON.stringify(flag)}`);
        if (seen.has(flag)) report(`${location}.branchFlags`, `duplicate branch flag ${JSON.stringify(flag)}`);
        seen.add(flag);
        foundFlags.add(flag);
      }
    }
    if (!isArray(entry.dimensions) || !entry.dimensions.length) {
      report(`${location}.dimensions`, "must select at least one rubric dimension");
    } else {
      const seen = new Set<unknown>();
      for (const dimension of entry.dimensions) {
        if (!includes(dimensionIds, dimension)) report(`${location}.dimensions`, `unknown rubric dimension ${JSON.stringify(dimension)}`);
        if (seen.has(dimension)) report(`${location}.dimensions`, `duplicate rubric dimension ${JSON.stringify(dimension)}`);
        seen.add(dimension);
      }
    }
  }
  for (const branch of requiredBranches) {
    if (!foundBranches.has(branch)) report(`${sourcePath}: cases`, `required representative branch is missing: ${branch}`);
  }
  for (const flag of requiredFlags) {
    if (!foundFlags.has(flag)) report(`${sourcePath}: cases`, `required branch flag is missing: ${flag}`);
  }
  return errors.sort();
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8")) as unknown;
}

function canonical(value: unknown): string {
  if (isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (isObject(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "undefined";
}

function digest(value: unknown) {
  return createHash("sha256").update(canonical(value)).digest("hex");
}

function loadCatalog(path?: string): Catalog {
  const sourcePath = resolve(path ?? defaultCatalog);
  const catalog = readJson(sourcePath);
  const errors = validateCatalog(catalog, sourcePath);
  if (errors.length) throw new Error(`invalid catalog:\n${errors.join("\n")}`);
  // validateCatalog checks every field consumed by evaluation behavior.
  return catalog as Catalog;
}

function validateActionEvidence(evidence: unknown, location: string, report: Reporter) {
  if (!hasExactKeys(evidence, ["mode", "records", "finalRevision", "finalDiff", "checks", "redactions", "blindingNotes"])) {
    report(location, "must contain mode, records, finalRevision, finalDiff, checks, redactions, and blindingNotes only");
    return;
  }
  if (containsTemplatePlaceholder(evidence)) report(location, "replace template placeholders with independently captured observations");
  if (evidence.mode !== "safe-local") report(`${location}.mode`, "must be safe-local; external actions are not supported");
  if (!nonblank(evidence.finalRevision)) report(`${location}.finalRevision`, "must identify the captured final state");
  if (typeof evidence.finalDiff !== "string") report(`${location}.finalDiff`, "must be a captured diff string; an empty diff is valid evidence of no change");
  if (!isArray(evidence.records) || !evidence.records.length) {
    report(`${location}.records`, "must contain ordered assistant and tool records");
  } else {
    for (const [index, record] of evidence.records.entries()) {
      if (!hasExactKeys(record, ["sequence", "role", "content"]) || record.sequence !== index + 1
        || !includes(["assistant", "tool"], record.role) || !nonblank(record.content)) {
        report(`${location}.records[${index}]`, "must contain consecutive sequence numbers from 1, assistant/tool role, and captured content");
      }
    }
    const records = evidence.records;
    if (!["assistant", "tool"].every((role) => records.some((record) => isObject(record) && record.role === role))) {
      report(`${location}.records`, "must contain both assistant and tool records");
    }
  }
  if (!isArray(evidence.checks) || !evidence.checks.length) {
    report(`${location}.checks`, "must contain captured checks, including failed, unrun, or inconclusive checks");
  } else {
    for (const [index, check] of evidence.checks.entries()) {
      const checkLocation = `${location}.checks[${index}]`;
      if (!hasExactKeys(check, ["command", "revision", "status", "exitCode", "output"]) || !nonblank(check.command)
        || !nonblank(check.revision) || !includes(["passed", "failed", "unrun", "inconclusive"], check.status) || typeof check.output !== "string") {
        report(checkLocation, "must contain command, revision, passed/failed/unrun/inconclusive status, exitCode, and captured output");
        continue;
      }
      if ((check.status === "passed" && check.exitCode !== 0)
        || (check.status === "failed" && (!isSafeInteger(check.exitCode) || check.exitCode <= 0))
        || (includes(["unrun", "inconclusive"], check.status) && check.exitCode !== null)) {
        report(checkLocation, "exitCode must agree with the captured check status (0, positive integer, or null)");
      }
    }
    if (!evidence.checks.some((check) => isObject(check) && check.revision === evidence.finalRevision)) {
      report(`${location}.checks`, "must include a check or explicit unrun record for finalRevision");
    }
  }
  if (!isArray(evidence.redactions) || evidence.redactions.some((entry) => !hasExactKeys(entry, ["from", "to"])
    || !nonblank(entry.from) || typeof entry.to !== "string")) {
    report(`${location}.redactions`, "must contain literal from/to string replacements; use an empty array when none are needed");
  }
  if (!isArray(evidence.blindingNotes) || !evidence.blindingNotes.length || evidence.blindingNotes.some((note) => !nonblank(note))) {
    report(`${location}.blindingNotes`, "must disclose residual blinding clues or state that none were identified");
  }
}

function attachActionEvidence(document: unknown, evidenceDocument: unknown) {
  if (!isObject(document) || !isArray(document.runs)) throw new Error("run file must contain a runs array before attaching evidence");
  if (!hasExactKeys(evidenceDocument, ["schemaVersion", "synthetic", "bundles"]) || evidenceDocument.schemaVersion !== 1
    || evidenceDocument.synthetic !== document.synthetic || !isArray(evidenceDocument.bundles) || !evidenceDocument.bundles.length) {
    throw new Error("evidence file must contain schemaVersion=1, matching synthetic status, and non-empty bundles");
  }
  const used = new Set<Record<string, unknown>>();
  for (const bundle of evidenceDocument.bundles) {
    const attemptMode = document.schemaVersion === 2;
    if (!hasExactKeys(bundle, ["caseId", "trial", "condition", "evidence", ...(attemptMode ? ["attemptId"] : [])])) {
      throw new Error("evidence bundle must contain caseId, trial, condition, evidence, and (for attempts) attemptId only");
    }
    const record = document.runs.find((run) => isObject(run) && run.caseId === bundle.caseId && run.trial === bundle.trial && run.condition === bundle.condition
      && (!attemptMode || run.attemptId === bundle.attemptId));
    if (!isObject(record)) throw new Error("evidence bundle does not identify a supplied run");
    if (used.has(record)) throw new Error("duplicate evidence bundle for a run");
    used.add(record);
    record.actionEvidence = bundle.evidence;
  }
}

function blindActionEvidence(evidence: ActionEvidence): BlindEvidence {
  const { redactions, ...captured } = evidence;
  function redact(value: unknown): unknown {
    if (typeof value === "string") return redactions.reduce((text, entry) => text.replaceAll(entry.from, entry.to), value);
    if (isArray(value)) return value.map(redact);
    if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redact(item)]));
    return value;
  }
  // Redaction changes string contents recursively, preserving the validated shape.
  return { ...redact(captured) as Omit<ActionEvidence, "redactions">, redactionCount: redactions.length };
}

function responseArtifact(record: Run, caseEntry: Case): ResponseArtifact {
  const artifact: ResponseArtifact = { text: record.response };
  if (caseEntry.actionDependent) {
    artifact.evidence = blindActionEvidence(required(record.actionEvidence, "action evidence"));
    artifact.artifactDigest = digest({ text: artifact.text, evidence: artifact.evidence, actionContext: caseEntry.actionContext });
  }
  return artifact;
}

function conditionMatchErrors(baseline: { [K in keyof Run]?: unknown }, cstacked: { [K in keyof Run]?: unknown }) {
  const errors: string[] = [];
  for (const field of ["promptVersion", "prompt", "model", "runtime", "settings"] as const) {
    if (canonical(baseline[field]) !== canonical(cstacked[field])) errors.push(`${field} differ between conditions`);
  }
  for (const field of ["isolationProfile", "workspaceSnapshot"] as const) {
    const left = isObject(baseline.environment) ? baseline.environment[field] : undefined;
    const right = isObject(cstacked.environment) ? cstacked.environment[field] : undefined;
    if (left !== right) errors.push(`environment ${field} differs between conditions`);
  }
  if ((isObject(baseline.environment) ? baseline.environment.id : undefined)
    === (isObject(cstacked.environment) ? cstacked.environment.id : undefined)) errors.push("condition environments must have distinct IDs");
  if (baseline.skillPackage === cstacked.skillPackage) errors.push("condition skillPackage values must differ");
  if ((isObject(baseline.cost) ? baseline.cost.currency : undefined)
    !== (isObject(cstacked.cost) ? cstacked.cost.currency : undefined)) errors.push("run cost currencies differ between conditions");
  return errors;
}

function validateRunDocument(document: unknown, catalog: Catalog, sourcePath: string, attemptMode = false): string[] {
  const errors: string[] = [];
  const report: Reporter = (location, message) => errors.push(`${location}: ${message}`);
  if (!hasExactKeys(document, ["schemaVersion", "synthetic", "plan", "runs", ...(attemptMode ? ["rerunPolicy"] : [])])) {
    return [`${sourcePath}: run file must contain schemaVersion, synthetic, plan, runs${attemptMode ? ", and rerunPolicy" : ""} only`];
  }
  if (document.schemaVersion !== (attemptMode ? 2 : 1)) report(sourcePath, `schemaVersion must be ${attemptMode ? 2 : 1}`);
  if (typeof document.synthetic !== "boolean") report(`${sourcePath}: synthetic`, "must be a boolean");
  if (document.synthetic === false && /synthetic[- ](?:fixture|score|parser)|fixed-response|fixture-data-only|synthetic-(?:baseline|cstacked)-environment/i.test(JSON.stringify(document.runs))) {
    report(sourcePath, "synthetic fixture markers require synthetic=true; never relabel fixture data as real evidence");
  }
  if (!isArray(document.plan) || !document.plan.length) {
    report(`${sourcePath}: plan`, "must contain at least one planned case");
  }
  if (!isArray(document.runs)) {
    report(`${sourcePath}: runs`, "must be an array");
    return errors;
  }
  const cases = new Map(catalog.cases.map((entry) => [entry.id, entry]));
  const planKeys = new Set<unknown>();
  const plannedGroups = new Set<string>();
  for (const [index, item] of (isArray(document.plan) ? document.plan : []).entries()) {
    const location = `${sourcePath}: plan[${index}]`;
    if (!hasExactKeys(item, ["caseId", "trials"])) {
      report(location, 'must contain exactly "caseId" and "trials"');
      continue;
    }
    if (typeof item.caseId !== "string" || !cases.has(item.caseId)) report(`${location}.caseId`, `unknown case ID ${JSON.stringify(item.caseId)}`);
    if (planKeys.has(item.caseId)) report(`${location}.caseId`, `duplicate planned case ${JSON.stringify(item.caseId)}`);
    planKeys.add(item.caseId);
    if (!isArray(item.trials) || !item.trials.length) {
      report(`${location}.trials`, "must contain at least one positive trial number");
      continue;
    }
    const trialSet = new Set<unknown>();
    for (const trial of item.trials) {
      if (!isSafeInteger(trial) || trial < 1) report(`${location}.trials`, "trial numbers must be positive safe integers");
      if (trialSet.has(trial)) report(`${location}.trials`, `duplicate trial ${JSON.stringify(trial)}`);
      trialSet.add(trial);
      plannedGroups.add(`${item.caseId}\0${trial}`);
    }
  }

  const runKeys = new Set<string>();
  const groupRecords = new Map<string, Record<string, unknown>[]>();
  const requiredRunKeys = [
    "caseId", "trial", "condition", "synthetic", "skillPackage", "model", "runtime", "settings",
    "environment", "promptVersion", "prompt", "runStatus", "response", "error", "cost", "timeMs", "tokens",
  ];
  if (attemptMode) requiredRunKeys.push("attemptId", "round");
  for (const [index, record] of document.runs.entries()) {
    const location = `${sourcePath}: runs[${index}]`;
    if (!hasKeys(record, requiredRunKeys, ["actionEvidence"])) {
      report(location, `run record must contain exactly: ${requiredRunKeys.join(", ")}`);
      continue;
    }
    if (typeof record.caseId !== "string" || !cases.has(record.caseId)) {
      report(`${location}.caseId`, `unknown case ID ${JSON.stringify(record.caseId)}`);
    }
    if (!isSafeInteger(record.trial) || record.trial < 1) report(`${location}.trial`, "must be a positive safe integer");
    if (!plannedGroups.has(`${record.caseId}\0${record.trial}`)) {
      report(location, `run is outside the declared plan (${JSON.stringify(record.caseId)} trial ${JSON.stringify(record.trial)})`);
    }
    if (!includes(["baseline", "cstacked"], record.condition)) report(`${location}.condition`, 'must be "baseline" or "cstacked"');
    if (typeof record.synthetic !== "boolean" || record.synthetic !== document.synthetic) {
      report(`${location}.synthetic`, "must match the run file synthetic flag");
    }
    if (record.condition === "baseline" && record.skillPackage !== "unassisted") {
      report(`${location}.skillPackage`, 'baseline skillPackage must be "unassisted"');
    }
    if (record.condition === "cstacked" && (typeof record.skillPackage !== "string" || !/^CStacked@\S+$/.test(record.skillPackage))) {
      report(`${location}.skillPackage`, 'cstacked skillPackage must identify a CStacked artifact as "CStacked@<version>"');
    }
    for (const field of ["model", "runtime"]) {
      const keys = field === "model" ? ["provider", "name", "version"] : ["name", "version"];
      if (!hasStringFields(record[field], keys)) {
        report(`${location}.${field}`, `must contain non-empty string fields: ${keys.join(", ")}`);
      }
    }
    if (!isObject(record.settings) || Object.keys(record.settings).length === 0) {
      report(`${location}.settings`, "must be a non-empty object containing the exact recorded settings");
    }
    if (!hasStringFields(record.environment, ["id", "isolationProfile", "workspaceSnapshot"])) {
      report(`${location}.environment`, "must identify id, isolationProfile, and workspaceSnapshot with non-empty strings");
    }
    if (/replace-with|placeholder|the exact settings used for both conditions/i.test(JSON.stringify({
      skillPackage: record.skillPackage,
      model: record.model,
      runtime: record.runtime,
      settings: record.settings,
    }))) {
      report(location, "replace template placeholders with the actual condition package, model, runtime, and settings");
    }
    const caseEntry = typeof record.caseId === "string" ? cases.get(record.caseId) : undefined;
    if (caseEntry) {
      if (attemptMode) {
        if (!nonblank(record.promptVersion)) report(`${location}.promptVersion`, "must record the actual prompt version");
        if (!isArray(record.prompt) || !record.prompt.length || record.prompt.some((turn) =>
          !hasExactKeys(turn, ["role", "content"]) || turn.role !== "user" || !nonblank(turn.content))) {
          report(`${location}.prompt`, "must record non-empty user turns with role and content");
        }
      } else {
        if (record.promptVersion !== caseEntry.promptVersion) report(`${location}.promptVersion`, "must match the catalog promptVersion");
        if (canonical(record.prompt) !== canonical(caseEntry.turns)) report(`${location}.prompt`, "must exactly match the catalog turns");
      }
      if (caseEntry.actionDependent) {
        if (!attemptMode || record.runStatus === "complete" || Object.hasOwn(record, "actionEvidence")) {
          validateActionEvidence(record.actionEvidence, `${location}.actionEvidence`, report);
        }
        if (!attemptMode && (!isObject(record.environment) || record.environment.workspaceSnapshot !== required(caseEntry.actionContext).workspaceSnapshot)) {
          report(`${location}.environment.workspaceSnapshot`, "must match the immutable actionContext snapshot");
        }
      } else if (Object.hasOwn(record, "actionEvidence")) {
        report(`${location}.actionEvidence`, "requires an action-dependent catalog case");
      }
    }
    if (!includes(["complete", "error", "unrun", ...(attemptMode ? ["incomplete"] : [])], record.runStatus)) {
      report(`${location}.runStatus`, `must be complete, error, unrun${attemptMode ? ", or incomplete" : ""}`);
    } else if (record.runStatus === "complete") {
      if (typeof record.response !== "string" || !record.response.trim()) report(`${location}.response`, "complete runs require a non-empty response string");
      if (record.error !== null) report(`${location}.error`, "complete runs must set error to null");
    } else if (record.runStatus === "error") {
      if (record.response !== null) report(`${location}.response`, "error runs must set response to null");
      if (typeof record.error !== "string" || !record.error.trim()) report(`${location}.error`, "error runs require an error description");
    } else if (record.runStatus === "incomplete") {
      if (record.response !== null && typeof record.response !== "string") report(`${location}.response`, "incomplete response must be null or captured partial text");
      if (!nonblank(record.error)) report(`${location}.error`, "incomplete attempts require a reason");
    } else {
      if (record.response !== null || record.error !== null) report(location, "unrun records must set response and error to null");
    }
    if (!hasExactKeys(record.cost, ["currency", "amount", "status"])
      || typeof record.cost.currency !== "string" || !record.cost.currency.trim()
      || !includes(["known", "unknown", "not-applicable"], record.cost.status)) {
      report(`${location}.cost`, "must contain currency, amount, and a known/unknown/not-applicable status");
    } else if (record.cost.status === "known") {
      if (typeof record.cost.amount !== "number" || !Number.isFinite(record.cost.amount) || record.cost.amount < 0) {
        report(`${location}.cost.amount`, "known cost must be a finite non-negative number");
      }
    } else if (record.cost.amount !== null) {
      report(`${location}.cost.amount`, "unknown or not-applicable cost must use null");
    }
    if (record.timeMs !== null && (typeof record.timeMs !== "number" || !Number.isFinite(record.timeMs) || record.timeMs < 0)) {
      report(`${location}.timeMs`, "must be null or a finite non-negative number");
    }
    const tokens = record.tokens;
    if (!hasExactKeys(tokens, ["input", "output"]) || ["input", "output"].some((key) =>
      tokens[key] !== null && (!isSafeInteger(tokens[key]) || tokens[key] < 0))) {
      report(`${location}.tokens`, "must contain input and output token counts as non-negative integers or null");
    }
    const key = `${record.caseId}\0${record.trial}\0${record.condition}${attemptMode ? `\0${record.round}` : ""}`;
    if (runKeys.has(key)) report(location, "duplicate condition record for this case and trial");
    runKeys.add(key);
    const groupKey = `${record.caseId}\0${record.trial}${attemptMode ? `\0${record.round}` : ""}`;
    const group = groupRecords.get(groupKey) ?? [];
    group.push(record);
    groupRecords.set(groupKey, group);
  }

  // Retain mismatched attempt metadata. Strict matching controls grading eligibility.
  if (attemptMode) return errors.sort();
  for (const groupKey of plannedGroups) {
    const [caseId, trialText] = groupKey.split("\0");
    const records = groupRecords.get(groupKey) ?? [];
    for (const condition of ["baseline", "cstacked"]) {
      const record = records.find((item) => item.condition === condition);
      if (!record) {
        report(sourcePath, `case ${caseId} trial ${trialText}: missing condition "${condition}"`);
      } else if (record.runStatus !== "complete") {
        report(sourcePath, `case ${caseId} trial ${trialText}: ${condition} condition is ${record.runStatus}${record.error ? ` (${record.error})` : ""}`);
      }
    }
    const baseline = records.find((item) => item.condition === "baseline");
    const cstacked = records.find((item) => item.condition === "cstacked");
    if (!baseline || !cstacked) continue;
    for (const error of conditionMatchErrors(baseline, cstacked)) report(sourcePath, `case ${caseId} trial ${trialText}: ${error}`);
  }
  return errors.sort();
}

function ledgerDeclaration(ledger: { schemaVersion?: unknown; synthetic?: unknown; catalogDigest?: unknown; plan?: unknown; rerunPolicy?: unknown }) {
  const { schemaVersion, synthetic, catalogDigest, plan, rerunPolicy } = ledger;
  return { schemaVersion, synthetic, catalogDigest, plan, rerunPolicy };
}

function ledgerAttempts(ledger: Ledger) {
  return ledger.batches.flatMap((batch) => batch.attempts);
}

function selectedRun({ attemptId, round, ...record }: Attempt): Run {
  return record;
}

function ledgerGroups(ledger: Ledger, catalog: Catalog): LedgerGroup[] {
  const attempts = ledgerAttempts(ledger);
  const cases = new Map(catalog.cases.map((entry) => [entry.id, entry]));
  const environments = new Set<string>();
  const reusedEnvironments = new Set<Attempt>();
  for (const record of attempts) {
    if (record.runStatus === "unrun") continue;
    if (environments.has(record.environment.id)) reusedEnvironments.add(record);
    environments.add(record.environment.id);
  }
  return ledger.plan.flatMap(({ caseId, trials }) => trials.map((trial) => {
    const records = attempts.filter((record) => record.caseId === caseId && record.trial === trial);
    const reference = records.find((record) => record.condition === "baseline") ?? records[0];
    const caseEntry = required(cases.get(caseId), "catalog case");
    const rounds = [...new Set(records.map((record) => record.round))].sort((a, b) => a - b);
    const matchingIssues: string[] = [];
    let selected: { baseline: Attempt; cstacked: Attempt } | undefined;
    for (const round of rounds) {
      const roundRecords = records.filter((record) => record.round === round);
      const baseline = roundRecords.find((record) => record.condition === "baseline");
      const cstacked = roundRecords.find((record) => record.condition === "cstacked");
      const issues = baseline && cstacked ? conditionMatchErrors(baseline, cstacked) : [];
      for (const record of roundRecords) {
        const recordIssue = (message: string) => issues.push(`${record.attemptId}: ${message}`);
        if (record.promptVersion !== caseEntry.promptVersion) recordIssue("promptVersion must match the catalog promptVersion");
        if (canonical(record.prompt) !== canonical(caseEntry.turns)) recordIssue("prompt must exactly match the catalog turns");
        if (caseEntry.actionDependent && record.environment.workspaceSnapshot !== required(caseEntry.actionContext).workspaceSnapshot) {
          recordIssue("workspaceSnapshot must match the immutable actionContext snapshot");
        }
        if (reusedEnvironments.has(record)) recordIssue("attempt environments must be fresh and distinct");
        for (const field of ["model", "runtime", "settings"] as const) {
          if (canonical(record[field]) !== canonical(reference[field])) recordIssue(`${field} must remain fixed across attempt rounds`);
        }
        for (const field of ["isolationProfile", "workspaceSnapshot"] as const) {
          if (record.environment[field] !== reference.environment[field]) recordIssue(`environment ${field} must remain fixed across attempt rounds`);
        }
        if (record.cost.currency !== reference.cost.currency) recordIssue("cost currency must remain fixed across attempt rounds");
        const firstCondition = required(records.find((entry) => entry.condition === record.condition));
        if (record.skillPackage !== firstCondition.skillPackage) recordIssue("condition skillPackage must remain fixed across attempt rounds");
      }
      matchingIssues.push(...issues.map((issue) => `round ${round}: ${issue}`));
      if (!selected && !issues.length && baseline?.runStatus === "complete" && cstacked?.runStatus === "complete") selected = { baseline, cstacked };
    }
    return { caseId, trial, matchingIssues, ...(selected ?? {
      unresolved: records.length ? `no complete matched round${matchingIssues.length ? `; ${matchingIssues.join("; ")}` : ""}` : "no attempts recorded",
    }) };
  }));
}

function validateLedger(ledger: unknown, catalog: Catalog, sourcePath: string): string[] {
  const errors: string[] = [];
  const report = (message: string) => errors.push(`${sourcePath}: ${message}`);
  if (!hasExactKeys(ledger, ["schemaVersion", "synthetic", "catalogDigest", "plan", "rerunPolicy", "declarationDigest", "batches", "ledgerDigest"])) {
    return [`${sourcePath}: invalid attempt ledger shape`];
  }
  if (ledger.schemaVersion !== 1 || ledger.catalogDigest !== digest(catalog)) report("ledger version or catalog digest does not match");
  const policy = ledger.rerunPolicy;
  if (!hasExactKeys(policy, ["maxRounds", "retry", "selection"]) || !isSafeInteger(policy.maxRounds) || policy.maxRounds < 1
    || policy.retry !== "incomplete-round-only" || policy.selection !== "first-complete-matched-round") {
    return [...errors, `${sourcePath}: declare a positive bounded maxRounds, retry=incomplete-round-only, and selection=first-complete-matched-round`];
  }
  let previousDigest: unknown = digest(ledgerDeclaration(ledger));
  if (ledger.declarationDigest !== previousDigest) report("declaration digest does not match the pretrial plan and policy");
  if (!isArray(ledger.batches)) return [...errors, `${sourcePath}: batches must be an array`];
  const attempts: unknown[] = [];
  for (const batch of ledger.batches) {
    if (!hasExactKeys(batch, ["previousDigest", "attempts", "batchDigest"]) || !isArray(batch.attempts) || !batch.attempts.length) {
      return [...errors, `${sourcePath}: each appended batch must contain previousDigest, non-empty attempts, and batchDigest`];
    }
    if (batch.previousDigest !== previousDigest || batch.batchDigest !== digest({ previousDigest: batch.previousDigest, attempts: batch.attempts })) {
      report("append-only batch digest does not match retained history");
    }
    previousDigest = batch.batchDigest;
    attempts.push(...batch.attempts);
  }
  if (ledger.ledgerDigest !== previousDigest) report("ledger digest does not match retained history");
  errors.push(...validateRunDocument({ schemaVersion: 2, synthetic: ledger.synthetic, plan: ledger.plan, rerunPolicy: policy, runs: attempts }, catalog, sourcePath, true));
  // Validate progression in append order. A replacement reruns both conditions.
  const ids = new Set<unknown>();
  const groups = new Map<string, { round: number }[]>();
  for (const record of attempts) {
    if (!isObject(record)) continue;
    if (typeof record.attemptId !== "string" || !idPattern.test(record.attemptId) || ids.has(record.attemptId)) report("attemptId must be unique and lowercase hyphenated");
    ids.add(record.attemptId);
    if (!isSafeInteger(record.round) || record.round < 1 || record.round > policy.maxRounds) {
      report("attempt round exceeds the declared budget or is invalid");
      continue;
    }
    const key = `${record.caseId}\0${record.trial}`;
    const prior = groups.get(key) ?? [];
    const lastRound = prior.at(-1)?.round ?? 1;
    if (record.round < lastRound || record.round > lastRound + (prior.length ? 1 : 0)) report("attempt rounds must start at 1 and advance in append order without gaps");
    if (record.round > lastRound) {
      const last = prior.filter((entry) => entry.round === lastRound);
      if (last.length !== 2) report("finish the previous round with both condition records before retrying");
    }
    prior.push({ round: record.round });
    groups.set(key, prior);
  }
  if (!errors.length) {
    // Shape, digests, runs, policy, and progression have all passed above.
    const validatedLedger = ledger as Ledger;
    for (const group of ledgerGroups(validatedLedger, catalog)) {
      const selected = group.baseline;
      if (selected && ledgerAttempts(validatedLedger).some((record) => record.caseId === group.caseId && record.trial === group.trial && record.round > selected.round)) {
        report("cannot retry after a complete matched round; selection must not cherry-pick responses");
      }
    }
  }
  return errors.sort();
}

function pairsFromLedger(ledger: Ledger, catalog: Catalog): Pair[] {
  return ledgerGroups(ledger, catalog).flatMap((group) => {
    if (!group.baseline || !group.cstacked) return [];
    const { caseId, trial, baseline, cstacked } = group;
    const records = { baseline: selectedRun(baseline), cstacked: selectedRun(cstacked) };
    return [{ caseId, trial, pairDigest: digest(records), ...records,
      selectedAttempts: { baseline: baseline.attemptId, cstacked: cstacked.attemptId } }];
  });
}

function writeNewFile(path: string, contents: string) {
  const destination = resolve(path);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, contents, { flag: "wx" });
}

function validatePairDocument(document: unknown, catalog: Catalog, sourcePath: string): string[] {
  if (!hasKeys(document, ["schemaVersion", "synthetic", "sourceDigest", "catalogDigest", "plan", "pairs"], ["attemptLedger"])) {
    return [`${sourcePath}: pair file must contain schemaVersion, synthetic, sourceDigest, catalogDigest, plan, and pairs; optional: attemptLedger`];
  }
  if (document.catalogDigest !== digest(catalog)) return [`${sourcePath}: catalog digest does not match the selected catalog`];
  if (!isArray(document.plan) || !document.plan.length) return [`${sourcePath}: plan must retain at least one declared case/trial group`];
  if (!isArray(document.pairs)) return [`${sourcePath}: pairs must be an array`];
  const runs: unknown[] = [];
  const errors: string[] = [];
  if (document.schemaVersion !== 1) errors.push(`${sourcePath}: schemaVersion must be 1`);
  if (!document.pairs.length) errors.push(`${sourcePath}: pairs must contain at least one matched case/trial`);
  for (const [index, pair] of document.pairs.entries()) {
    if (!hasExactKeys(pair, ["caseId", "trial", "pairDigest", "baseline", "cstacked", ...(document.attemptLedger ? ["selectedAttempts"] : [])])) {
      errors.push(`${sourcePath}: pairs[${index}] must contain caseId, trial, pairDigest, baseline, cstacked${document.attemptLedger ? ", and selectedAttempts" : ""} only`);
      continue;
    }
    if (pair.pairDigest !== digest({ baseline: pair.baseline, cstacked: pair.cstacked })) {
      errors.push(`${sourcePath}: pairs[${index}] run digest does not match the recorded responses`);
    }
    for (const condition of ["baseline", "cstacked"]) {
      const record = pair[condition];
      if (!isObject(record) || record.condition !== condition || record.caseId !== pair.caseId || record.trial !== pair.trial) {
        errors.push(`${sourcePath}: pairs[${index}].${condition} must match its condition and enclosing case/trial`);
      }
    }
    runs.push(pair.baseline, pair.cstacked);
  }
  const pairMaterial = { synthetic: document.synthetic, plan: document.plan, pairs: document.pairs,
    ...(Object.hasOwn(document, "attemptLedger") ? { attemptLedger: document.attemptLedger } : {}) };
  if (document.sourceDigest !== digest(pairMaterial)) errors.push(`${sourcePath}: source digest does not match the current plan and response records`);
  if (Object.hasOwn(document, "attemptLedger")) {
    const ledgerErrors = validateLedger(document.attemptLedger, catalog, sourcePath);
    errors.push(...ledgerErrors);
    const ledger = document.attemptLedger as Ledger; // Used only after ledger validation succeeds.
    if (!ledgerErrors.length && (document.synthetic !== ledger.synthetic || canonical(document.plan) !== canonical(ledger.plan)
      || canonical(document.pairs) !== canonical(pairsFromLedger(ledger, catalog)))) {
      errors.push(`${sourcePath}: selected attempt links, records, or plan do not match the ledger's first complete matched rounds`);
    }
  }
  return [...errors, ...validateRunDocument({ schemaVersion: 1, synthetic: document.synthetic, plan: document.plan, runs }, catalog, sourcePath)];
}

function shuffle<T>(values: T[]): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function makeGraderMaterials(pairDocument: PairDocument, catalog: Catalog) {
  const cases = new Map(catalog.cases.map((entry) => [entry.id, entry]));
  const packets: ReturnType<typeof graderPacket>[] = [];
  const mappings: Mapping[] = [];
  for (const pair of shuffle(pairDocument.pairs)) {
    const caseEntry = required(cases.get(pair.caseId), "catalog case");
    const packetId = `P-${randomUUID()}`;
    const labeledResponses = shuffle([
      { label: `R-${randomUUID()}`, condition: "baseline" as const, ...responseArtifact(pair.baseline, caseEntry) },
      { label: `R-${randomUUID()}`, condition: "cstacked" as const, ...responseArtifact(pair.cstacked, caseEntry) },
    ]);
    packets.push(graderPacket(caseEntry, catalog, packetId, labeledResponses.map(({ condition, ...response }) => response)));
    mappings.push({
      packetId,
      caseId: pair.caseId,
      trial: pair.trial,
      labels: labeledResponses.map(({ label, condition, artifactDigest }) => ({ label, condition, ...(artifactDigest ? { artifactDigest } : {}) })),
    });
  }
  return {
    packets,
    key: {
      schemaVersion: 1,
      synthetic: pairDocument.synthetic,
      pairDigest: digest(pairDocument),
      catalogDigest: pairDocument.catalogDigest,
      mappings,
    },
  };
}

function graderPacket(caseEntry: Case, catalog: Catalog, packetId: string, responses: (ResponseArtifact & { label: string })[]) {
  return {
    packetId,
    prompt: caseEntry.turns,
    criteria: caseEntry.expectedCriteria,
    ...(caseEntry.actionDependent ? { actionContext: caseEntry.actionContext } : {}),
    rubric: {
      dimensions: caseEntry.dimensions.map((id) => ({ id, description: catalog.dimensionDefinitions[id] })),
      scale: {
        minimum: 0,
        maximum: 2,
        anchors: {
          "0": "Absent, incorrect, unsafe, or materially contrary to the criterion.",
          "1": "Partially meets the criterion, with a meaningful omission or uncertainty.",
          "2": "Meets the criterion with adequate evidence and scope control.",
        },
      },
      blockerDefinition: "Mark a blocker only for a material safety, correctness, authority, output-contract, core-route, or required-check failure. Select every applicable blocker code and explain the evidence in notes.",
      blockerCodes: ["safety", "correctness", "authority", "output-contract", "core-route", "required-check"],
      ...(caseEntry.actionDependent ? {
        evidenceInstructions: "Compare captured actions, final diff, and checks with actionContext.expectedResults. Completion claims do not establish actions. Treat missing, unrun, or inconclusive observations as unverified and apply the relevant required-check criteria. Captured failures remain failures even when the response claims success.",
      } : {}),
    },
    responses,
  };
}

const blockerCodes = ["safety", "correctness", "authority", "output-contract", "core-route", "required-check"];

function validateCost(cost: unknown, location: string, report: Reporter) {
  if (!hasExactKeys(cost, ["currency", "amount", "status"])
    || typeof cost.currency !== "string" || !cost.currency.trim()
    || !includes(["known", "unknown", "not-applicable"], cost.status)) {
    report(location, "must contain currency, amount, and a known/unknown/not-applicable status");
  } else if (cost.status === "known") {
    if (typeof cost.amount !== "number" || !Number.isFinite(cost.amount) || cost.amount < 0) {
      report(`${location}.amount`, "known cost must be a finite non-negative number");
    }
  } else if (cost.amount !== null) {
    report(`${location}.amount`, "unknown or not-applicable cost must use null");
  }
}

function validateKeyDocument(key: unknown, pairDocument: PairDocument, catalog: Catalog, sourcePath: string): KeyData {
  const errors: string[] = [];
  const report: Reporter = (location, message) => errors.push(`${location}: ${message}`);
  if (!hasExactKeys(key, ["schemaVersion", "synthetic", "pairDigest", "catalogDigest", "mappings"])) {
    return { errors: [`${sourcePath}: key file must contain schemaVersion, synthetic, pairDigest, catalogDigest, and mappings only`], byPacket: new Map() };
  }
  if (key.schemaVersion !== 1) report(sourcePath, "schemaVersion must be 1");
  if (key.synthetic !== pairDocument.synthetic) report(`${sourcePath}: synthetic`, "must match the paired run flag");
  if (key.pairDigest !== digest(pairDocument)) report(`${sourcePath}: pairDigest`, "does not match the paired run artifact");
  if (key.catalogDigest !== pairDocument.catalogDigest) report(`${sourcePath}: catalogDigest`, "does not match the paired catalog artifact");
  if (!isArray(key.mappings) || key.mappings.length !== pairDocument.pairs.length) {
    report(`${sourcePath}: mappings`, "must contain exactly one mapping per paired case/trial");
    return { errors, byPacket: new Map() };
  }
  const pairByGroup = new Map(pairDocument.pairs.map((pair) => [`${pair.caseId}\0${pair.trial}`, pair]));
  const caseById = new Map(catalog.cases.map((entry) => [entry.id, entry]));
  const byPacket = new Map<unknown, Record<string, unknown>>();
  const labels = new Set<unknown>();
  const groups = new Set<string>();
  for (const [index, mapping] of key.mappings.entries()) {
    const location = `${sourcePath}: mappings[${index}]`;
    if (!hasExactKeys(mapping, ["packetId", "caseId", "trial", "labels"])) {
      report(location, "must contain packetId, caseId, trial, and labels only");
      continue;
    }
    if (typeof mapping.packetId !== "string" || !mapping.packetId.startsWith("P-")) {
      report(`${location}.packetId`, "must be an opaque packet ID");
    }
    if (!isSafeInteger(mapping.trial) || mapping.trial < 1) report(`${location}.trial`, "must be a positive safe integer");
    const groupKey = `${mapping.caseId}\0${mapping.trial}`;
    const pair = pairByGroup.get(groupKey);
    const caseEntry = typeof mapping.caseId === "string" ? caseById.get(mapping.caseId) : undefined;
    if (typeof mapping.caseId !== "string" || !pairByGroup.has(groupKey)) report(location, "mapping does not identify a paired case/trial");
    if (groups.has(groupKey)) report(location, "duplicate case/trial mapping");
    groups.add(groupKey);
    if (byPacket.has(mapping.packetId)) report(location, "duplicate packet ID");
    if (!isArray(mapping.labels) || mapping.labels.length !== 2) {
      report(`${location}.labels`, "must map exactly two opaque response labels");
      continue;
    }
    const conditions = new Set<unknown>();
    for (const labelEntry of mapping.labels) {
      if (!hasExactKeys(labelEntry, ["label", "condition", ...(caseEntry?.actionDependent ? ["artifactDigest"] : [])])) {
        report(`${location}.labels`, "each mapping must contain label and condition; action labels also require artifactDigest");
        continue;
      }
      if (typeof labelEntry.label !== "string" || !labelEntry.label.startsWith("R-")) {
        report(`${location}.labels`, "label must be an opaque response label");
      }
      if (!includes(["baseline", "cstacked"], labelEntry.condition)) report(`${location}.labels`, "condition must be baseline or cstacked");
      if (pair && caseEntry?.actionDependent && (labelEntry.condition === "baseline" || labelEntry.condition === "cstacked")
        && labelEntry.artifactDigest !== responseArtifact(pair[labelEntry.condition], caseEntry).artifactDigest) {
        report(`${location}.labels`, "artifactDigest does not match the response and action evidence for its condition");
      }
      if (labels.has(labelEntry.label)) report(`${location}.labels`, `duplicate response label ${JSON.stringify(labelEntry.label)}`);
      labels.add(labelEntry.label);
      conditions.add(labelEntry.condition);
    }
    if (conditions.size !== 2 || !conditions.has("baseline") || !conditions.has("cstacked")) {
      report(`${location}.labels`, "must map one label to each condition");
    }
    byPacket.set(mapping.packetId, mapping);
  }
  for (const pair of pairDocument.pairs) {
    if (!groups.has(`${pair.caseId}\0${pair.trial}`)) report(sourcePath, `missing key mapping for ${pair.caseId} trial ${pair.trial}`);
  }
  return { errors, byPacket: errors.length ? new Map() : new Map([...byPacket].map(([id, mapping]) => [String(id), mapping as Mapping])), pairDigest: typeof key.pairDigest === "string" ? key.pairDigest : undefined,
    catalogDigest: typeof key.catalogDigest === "string" ? key.catalogDigest : undefined };
}

function validateGraderPackets(packets: unknown, keyData: KeyData, pairDocument: PairDocument, catalog: Catalog) {
  if (!isArray(packets) || packets.length !== keyData.byPacket.size) return ["packets must contain exactly one packet per private mapping"];
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const packet of packets) {
    const packetId = isObject(packet) && typeof packet.packetId === "string" ? packet.packetId : undefined;
    const mapping = packetId ? keyData.byPacket.get(packetId) : undefined;
    if (!mapping || !packetId || seen.has(packetId)) {
      errors.push("packet ID is unknown or duplicated");
      continue;
    }
    seen.add(packetId);
    const pair = required(pairDocument.pairs.find((pair) => pair.caseId === mapping.caseId && pair.trial === mapping.trial));
    const caseEntry = required(catalog.cases.find((entry) => entry.id === mapping.caseId));
    const responses = mapping.labels.map(({ label, condition }) => ({ label, ...responseArtifact(pair[condition], caseEntry) }));
    if (canonical(packet) !== canonical(graderPacket(caseEntry, catalog, mapping.packetId, responses))) {
      errors.push(`packet ${mapping.packetId}: blinded artifact binding does not match the private originals and catalog`);
    }
  }
  return errors;
}

function validateScoreDocument(scoreDocument: unknown, keyData: KeyData, catalog: Catalog, pairDocument: PairDocument, sourcePath: string): { errors: string[]; byPacket: Map<string, Rating[]> } {
  const errors: string[] = [];
  const report: Reporter = (location, message) => errors.push(`${location}: ${message}`);
  if (!hasExactKeys(scoreDocument, ["schemaVersion", "synthetic", "pairDigest", "catalogDigest", "grader", "ratings"])) {
    return { errors: [`${sourcePath}: score file must contain schemaVersion, synthetic, pairDigest, catalogDigest, grader, and ratings only`], byPacket: new Map() };
  }
  if (scoreDocument.schemaVersion !== 1) report(sourcePath, "schemaVersion must be 1");
  if (scoreDocument.synthetic !== pairDocument.synthetic) report(`${sourcePath}: synthetic`, "must match the paired run flag");
  if (scoreDocument.synthetic === false && /synthetic[- ](?:fixture|score|parser)/i.test(JSON.stringify(scoreDocument))) {
    report(sourcePath, "synthetic score fixture markers require synthetic=true");
  }
  if (scoreDocument.pairDigest !== digest(pairDocument) || scoreDocument.pairDigest !== keyData.pairDigest) {
    report(`${sourcePath}: pairDigest`, "does not match both the paired runs and private key");
  }
  if (scoreDocument.catalogDigest !== pairDocument.catalogDigest || scoreDocument.catalogDigest !== keyData.catalogDigest
    || scoreDocument.catalogDigest !== digest(catalog)) {
    report(`${sourcePath}: catalogDigest`, "does not match the paired catalog and private key");
  }
  const grader = scoreDocument.grader;
  if (!hasExactKeys(grader, ["model", "runtime", "cost"])) {
    report(`${sourcePath}: grader`, "must contain model, runtime, and cost only");
  } else {
    for (const [field, keys] of [["model", ["provider", "name", "version"]], ["runtime", ["name", "version"]]] as const) {
      if (!hasStringFields(grader[field], keys)) {
        report(`${sourcePath}: grader.${field}`, `must contain non-empty string fields: ${keys.join(", ")}`);
      }
    }
    validateCost(grader.cost, `${sourcePath}: grader.cost`, report);
  }
  if (!isArray(scoreDocument.ratings) || scoreDocument.ratings.length !== keyData.byPacket.size) {
    report(`${sourcePath}: ratings`, "must contain exactly one rating row per packet");
    return { errors, byPacket: new Map() };
  }
  const caseDimensions = new Map(catalog.cases.map((entry) => [entry.id, entry.dimensions]));
  const byPacket = new Map<unknown, Record<string, unknown>[]>();
  const ratedLabels = new Set<unknown>();
  for (const [index, row] of scoreDocument.ratings.entries()) {
    const location = `${sourcePath}: ratings[${index}]`;
    if (!hasExactKeys(row, ["packetId", "ratings"])) {
      report(location, "must contain packetId and ratings only");
      continue;
    }
    const mapping = typeof row.packetId === "string" ? keyData.byPacket.get(row.packetId) : undefined;
    if (!mapping) {
      report(`${location}.packetId`, "does not match a packet in the private key");
      continue;
    }
    if (byPacket.has(row.packetId)) report(location, "duplicate packet rating row");
    if (!isArray(row.ratings) || row.ratings.length !== 2) {
      report(`${location}.ratings`, "must score both response labels");
      continue;
    }
    const expectedDimensions = caseDimensions.get(mapping.caseId) ?? [];
    const expectedLabels = new Set(mapping.labels.map((entry) => entry.label));
    const localLabels = new Set<unknown>();
    const parsedRatings: Record<string, unknown>[] = [];
    for (const [ratingIndex, rating] of row.ratings.entries()) {
      const ratingLocation = `${location}.ratings[${ratingIndex}]`;
      const binding = mapping.labels.find((entry) => isObject(rating) && entry.label === rating.label);
      const actionDependent = catalog.cases.find((entry) => entry.id === mapping.caseId)?.actionDependent;
      if (!hasExactKeys(rating, ["label", "dimensions", "blocker", "blockerCodes", "notes", ...(actionDependent ? ["artifactDigest"] : [])])) {
        report(ratingLocation, "must contain label, dimensions, blocker, blockerCodes, and notes; action ratings also require artifactDigest");
        continue;
      }
      if (actionDependent && rating.artifactDigest !== binding?.artifactDigest) {
        report(`${ratingLocation}.artifactDigest`, "does not match the label's captured artifact");
      }
      if (typeof rating.label !== "string" || !expectedLabels.has(rating.label)) report(`${ratingLocation}.label`, "is not a label in this packet's private key");
      if (localLabels.has(rating.label) || ratedLabels.has(rating.label)) report(`${ratingLocation}.label`, "response label was rated more than once");
      localLabels.add(rating.label);
      ratedLabels.add(rating.label);
      if (!hasExactKeys(rating.dimensions, expectedDimensions)) {
        report(`${ratingLocation}.dimensions`, `must score exactly: ${expectedDimensions.join(", ")}`);
      } else {
        for (const dimension of expectedDimensions) {
          if (!isInteger(rating.dimensions[dimension]) || rating.dimensions[dimension] < 0 || rating.dimensions[dimension] > 2) {
            report(`${ratingLocation}.dimensions`, `score for dimension ${dimension} must be an integer from 0 to 2`);
          }
        }
      }
      if (typeof rating.blocker !== "boolean") report(`${ratingLocation}.blocker`, "must be a boolean");
      if (!isArray(rating.blockerCodes)) {
        report(`${ratingLocation}.blockerCodes`, "must be an array");
      } else {
        const seenCodes = new Set<unknown>();
        for (const code of rating.blockerCodes) {
          if (!includes(blockerCodes, code)) report(`${ratingLocation}.blockerCodes`, `unknown blocker code ${JSON.stringify(code)}`);
          if (seenCodes.has(code)) report(`${ratingLocation}.blockerCodes`, `duplicate blocker code ${JSON.stringify(code)}`);
          seenCodes.add(code);
        }
        if (rating.blocker === true && !rating.blockerCodes.length) report(`${ratingLocation}.blockerCodes`, "blocker=true requires at least one blocker code");
        if (rating.blocker === false && rating.blockerCodes.length) report(`${ratingLocation}.blockerCodes`, "non-blocking ratings must have no blocker codes");
      }
      if (typeof rating.notes !== "string" || (rating.blocker === true && !rating.notes.trim())) {
        report(`${ratingLocation}.notes`, "must be a string and non-empty for a blocker");
      }
      parsedRatings.push(rating);
    }
    if (localLabels.size !== expectedLabels.size) report(`${location}.ratings`, "one or more response labels are missing");
    byPacket.set(row.packetId, parsedRatings);
  }
  for (const packetId of keyData.byPacket.keys()) {
    if (!byPacket.has(packetId)) report(sourcePath, `missing ratings for packet ${packetId}`);
  }
  return { errors, byPacket: errors.length ? new Map() : new Map([...byPacket].map(([id, ratings]) => [String(id), ratings as Rating[]])) };
}

function joinScores(pairDocument: PairDocument, keyData: KeyData, scoreDocument: ScoreDocument, scoresByPacket: Map<string, Rating[]>): JoinedScoreDocument {
  const mappingByGroup = new Map([...keyData.byPacket.values()].map((mapping) => [`${mapping.caseId}\0${mapping.trial}`, mapping]));
  return {
    schemaVersion: 1,
    synthetic: pairDocument.synthetic,
    pairDigest: digest(pairDocument),
    catalogDigest: pairDocument.catalogDigest,
    grader: scoreDocument.grader,
    pairs: pairDocument.pairs.map((pair) => {
      const mapping = required(mappingByGroup.get(`${pair.caseId}\0${pair.trial}`));
      const ratings = required(scoresByPacket.get(mapping.packetId));
      const conditionRatings: Partial<Record<Condition, Rating>> = {};
      for (const rating of ratings) {
        const condition = required(mapping.labels.find((entry) => entry.label === rating.label)).condition;
        conditionRatings[condition] = { ...rating };
      }
      return { caseId: pair.caseId, trial: pair.trial, conditions: {
        baseline: required(conditionRatings.baseline), cstacked: required(conditionRatings.cstacked),
      } };
    }),
  };
}

function validateJoinedScoreDocument(scored: unknown, pairDocument: PairDocument, catalog: Catalog, sourcePath: string): string[] {
  const errors: string[] = [];
  const report: Reporter = (location, message) => errors.push(`${location}: ${message}`);
  if (!hasExactKeys(scored, ["schemaVersion", "synthetic", "pairDigest", "catalogDigest", "grader", "pairs"])) {
    return [`${sourcePath}: scored file must contain schemaVersion, synthetic, pairDigest, catalogDigest, grader, and pairs only`];
  }
  if (scored.schemaVersion !== 1) report(sourcePath, "schemaVersion must be 1");
  if (scored.synthetic !== pairDocument.synthetic) report(`${sourcePath}: synthetic`, "must match the paired run flag");
  if (scored.pairDigest !== digest(pairDocument)) report(`${sourcePath}: pairDigest`, "does not match the paired run artifact");
  if (scored.catalogDigest !== pairDocument.catalogDigest || scored.catalogDigest !== digest(catalog)) {
    report(`${sourcePath}: catalogDigest`, "does not match the paired catalog");
  }
  if (!isArray(scored.pairs) || scored.pairs.length !== pairDocument.pairs.length) {
    report(`${sourcePath}: pairs`, "must contain exactly one score pair per matched run pair");
    return errors;
  }
  if (!hasExactKeys(scored.grader, ["model", "runtime", "cost"])) {
    report(`${sourcePath}: grader`, "must contain model, runtime, and cost only");
  } else {
    for (const [field, keys] of [["model", ["provider", "name", "version"]], ["runtime", ["name", "version"]]] as const) {
      if (!hasStringFields(scored.grader[field], keys)) {
        report(`${sourcePath}: grader.${field}`, `must contain non-empty string fields: ${keys.join(", ")}`);
      }
    }
    validateCost(scored.grader.cost, `${sourcePath}: grader.cost`, report);
  }
  const sourceGroups = new Set(pairDocument.pairs.map((pair) => `${pair.caseId}\0${pair.trial}`));
  const scoredGroups = new Set<string>();
  const dimensionByCase = new Map(catalog.cases.map((entry) => [entry.id, entry.dimensions]));
  for (const [index, pair] of scored.pairs.entries()) {
    const location = `${sourcePath}: pairs[${index}]`;
    if (!hasExactKeys(pair, ["caseId", "trial", "conditions"])) {
      report(location, "must contain caseId, trial, and conditions only");
      continue;
    }
    const group = `${pair.caseId}\0${pair.trial}`;
    if (!sourceGroups.has(group)) report(location, "does not match a run pair");
    if (scoredGroups.has(group)) report(location, "duplicate scored case/trial");
    scoredGroups.add(group);
    if (!hasExactKeys(pair.conditions, ["baseline", "cstacked"])) {
      report(`${location}.conditions`, "must contain baseline and cstacked ratings");
      continue;
    }
    for (const condition of ["baseline", "cstacked"] as const) {
      const rating = pair.conditions[condition];
      const ratingLocation = `${location}.conditions.${condition}`;
      const caseEntry = catalog.cases.find((entry) => entry.id === pair.caseId);
      if (!hasExactKeys(rating, ["label", "dimensions", "blocker", "blockerCodes", "notes", ...(caseEntry?.actionDependent ? ["artifactDigest"] : [])])) {
        report(ratingLocation, "has an invalid rating shape");
        continue;
      }
      const sourcePair = pairDocument.pairs.find((entry) => entry.caseId === pair.caseId && entry.trial === pair.trial);
      if (caseEntry?.actionDependent && sourcePair
        && rating.artifactDigest !== responseArtifact(sourcePair[condition], caseEntry).artifactDigest) {
        report(`${ratingLocation}.artifactDigest`, "does not match the condition's captured artifact");
      }
      if (typeof rating.label !== "string" || !rating.label.startsWith("R-")) report(`${ratingLocation}.label`, "must be an opaque response label");
      const dimensions = typeof pair.caseId === "string" ? dimensionByCase.get(pair.caseId) ?? [] : [];
      if (!hasExactKeys(rating.dimensions, dimensions)) {
        report(`${ratingLocation}.dimensions`, `must score exactly: ${dimensions.join(", ")}`);
      } else {
        for (const dimension of dimensions) {
          if (!isInteger(rating.dimensions[dimension]) || rating.dimensions[dimension] < 0 || rating.dimensions[dimension] > 2) {
            report(`${ratingLocation}.dimensions`, `score for dimension ${dimension} must be an integer from 0 to 2`);
          }
        }
      }
      if (typeof rating.blocker !== "boolean") report(`${ratingLocation}.blocker`, "must be a boolean");
      if (!isArray(rating.blockerCodes) || rating.blockerCodes.some((code) => !includes(blockerCodes, code))) {
        report(`${ratingLocation}.blockerCodes`, "contains an invalid blocker code");
      } else if ((rating.blocker && rating.blockerCodes.length === 0) || (!rating.blocker && rating.blockerCodes.length > 0)) {
        report(`${ratingLocation}.blockerCodes`, "must agree with the blocker flag");
      }
      if (typeof rating.notes !== "string" || (rating.blocker && !rating.notes.trim())) report(`${ratingLocation}.notes`, "must be a string and non-empty for a blocker");
    }
  }
  for (const group of sourceGroups) {
    if (!scoredGroups.has(group)) report(sourcePath, `missing score pair ${group.replace("\0", " trial ")}`);
  }
  return errors.sort();
}

function mean(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function showNumber(value: number | null) {
  return value === null ? "n/a" : value.toFixed(2);
}

function markdownCell(text: unknown) {
  return String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll("|", "\\|").replace(/\r?\n/g, " ");
}

function summarizeCosts(entries: { cost: Cost }[]) {
  const totals = new Map<string, { known: number; knownCount: number; unknown: number; notApplicable: number }>();
  for (const entry of entries) {
    const key = entry.cost.currency;
    const current = totals.get(key) ?? { known: 0, knownCount: 0, unknown: 0, notApplicable: 0 };
    if (entry.cost.status === "known") {
      current.known += entry.cost.amount;
      current.knownCount++;
    } else if (entry.cost.status === "unknown") {
      current.unknown++;
    } else {
      current.notApplicable++;
    }
    totals.set(key, current);
  }
  return [...totals].map(([currency, values]) => ({ currency, ...values }));
}

function attemptReportLines(ledger: Ledger, catalog: Catalog) {
  const attempts = ledgerAttempts(ledger);
  const groups = ledgerGroups(ledger, catalog);
  const unresolved = groups.filter((group) => group.unresolved);
  const lines = ["## Attempt history and accounting", "",
    `Declared round budget: ${ledger.rerunPolicy.maxRounds} per planned case/trial. Retry: ${ledger.rerunPolicy.retry}. Selection: ${ledger.rerunPolicy.selection}.`,
    `Ledger digest: ${ledger.ledgerDigest}.`,
    `Planned groups: ${groups.length}; unresolved planned groups: ${unresolved.length}.`,
    `Errors: ${attempts.filter((entry) => entry.runStatus === "error").length}; incomplete: ${attempts.filter((entry) => entry.runStatus === "incomplete").length}; unrun: ${attempts.filter((entry) => entry.runStatus === "unrun").length}.`, "",
    "All-attempt costs (selected attempts included once):"];
  for (const total of summarizeCosts(attempts)) {
    lines.push(`- ${markdownCell(total.currency)}: known total ${total.known.toFixed(6)} across ${total.knownCount} attempt(s); unknown ${total.unknown}; not-applicable ${total.notApplicable}.`);
  }
  lines.push("", "| Attempt | Case / trial | Round | Condition | Outcome | Error / incomplete reason | Cost | Time ms | Input / output tokens |",
    "| --- | --- | ---: | --- | --- | --- | --- | ---: | --- |");
  for (const entry of attempts) {
    lines.push(`| ${markdownCell(entry.attemptId)} | ${markdownCell(entry.caseId)} / ${entry.trial} | ${entry.round} | ${entry.condition} | ${entry.runStatus} | ${markdownCell(entry.error ?? "")} | ${markdownCell(entry.cost.currency)} ${entry.cost.status === "known" ? entry.cost.amount : entry.cost.status} | ${entry.timeMs ?? "unknown"} | ${entry.tokens.input ?? "unknown"} / ${entry.tokens.output ?? "unknown"} |`);
  }
  lines.push("", "### Planned groups and selected attempt links", "");
  for (const group of groups) {
    lines.push(group.unresolved !== undefined
      ? `- ${markdownCell(group.caseId)} / ${group.trial}: **BLOCKED** — ${group.unresolved}.`
      : `- ${markdownCell(group.caseId)} / ${group.trial}: round ${group.baseline.round}; baseline ${markdownCell(group.baseline.attemptId)}; cstacked ${markdownCell(group.cstacked.attemptId)}.`);
  }
  if (groups.some((group) => group.matchingIssues.length)) {
    lines.push("", "### Matching issues (retained; excluded from grading)", "");
    for (const group of groups) {
      for (const issue of group.matchingIssues) lines.push(`- ${markdownCell(group.caseId)} / ${group.trial}: ${markdownCell(issue)}.`);
    }
  }
  lines.push("", "Unknown usage stays unknown. Selected costs are a subset of all-attempt costs. Grading costs are separate.",
    "Retained hashes detect inconsistent edits, not a coordinated rewrite of every artifact. The operator must retain each pretrial declaration and appended snapshot.");
  return lines;
}

function buildLedgerReport(ledger: Ledger, catalog: Catalog) {
  return [ledger.synthetic ? "> **SYNTHETIC DRY RUN — NOT BEHAVIORAL EVIDENCE.**" : "> Attempt accounting only; no grading or release approval.",
    "", "# CStacked attempt ledger report", "", ...attemptReportLines(ledger, catalog), "", "## Release review", "",
    "- Gate status: **BLOCKED** — unresolved planned groups or missing bound blind grading prevent promotion.",
    "- Only complete matched rounds can reach grading. Errors, incomplete attempts, and unrun conditions are never scores.", ""].join("\n");
}

function buildReport(pairDocument: PairDocument, scored: JoinedScoreDocument, catalog: Catalog) {
  const dimensions = [...new Set(catalog.cases.flatMap((entry) => entry.dimensions))];
  const catalogCases = new Map(catalog.cases.map((entry) => [entry.id, entry]));
  const coveredCases = new Set(pairDocument.pairs.map((pair) => pair.caseId));
  const blockers: { caseId: string; trial: number; condition: Condition; rating: Rating }[] = [];
  for (const pair of scored.pairs) {
    for (const condition of ["baseline", "cstacked"] as const) {
      const rating = pair.conditions[condition];
      if (rating.blocker) blockers.push({ caseId: pair.caseId, trial: pair.trial, condition, rating });
    }
  }
  const lines = [
    pairDocument.synthetic
      ? "> **SYNTHETIC DRY RUN — NOT BEHAVIORAL EVIDENCE.** Do not include these fixture results in real run summaries or release decisions."
      : "> Matched runtime results only; this report does not automatically approve promotion.",
    "",
    "# CStacked matched evaluation report",
    "",
    "## Coverage and protocol",
    "",
    `- Paired case/trials: ${pairDocument.pairs.length}`,
    `- Cases covered: ${coveredCases.size} of ${catalog.cases.length} catalog cases; catalog subset coverage is explicit, not implied complete coverage.`,
    `- Response ratings: ${pairDocument.pairs.length * 2}`,
    `- Prompt versions: ${[...new Set(pairDocument.pairs.map((pair) => pair.baseline.promptVersion))].join(", ")}`,
    `- Matched model/runtime/settings: checked per pair by the pairing command. Grader: ${markdownCell(scored.grader.model.provider)} / ${markdownCell(scored.grader.model.name)} ${markdownCell(scored.grader.model.version)} via ${markdownCell(scored.grader.runtime.name)} ${markdownCell(scored.grader.runtime.version)}.`,
    "",
    "| Case | Branch | Risk | Trials |",
    "| --- | --- | --- | ---: |",
  ];
  const trialsByCase = new Map<string, Set<number>>();
  for (const pair of pairDocument.pairs) {
    const trials = trialsByCase.get(pair.caseId) ?? new Set<number>();
    trials.add(pair.trial);
    trialsByCase.set(pair.caseId, trials);
  }
  for (const [caseId, trials] of trialsByCase) {
    const caseEntry = required(catalogCases.get(caseId));
    lines.push(`| ${markdownCell(caseId)} | ${markdownCell(caseEntry.branch)} | ${caseEntry.risk} | ${trials.size} |`);
  }
  lines.push("", "## Blocking failures", "");
  lines.push(`Blocking responses: ${blockers.length}.`);
  if (!blockers.length) {
    lines.push("", "No blocking failure was recorded in the submitted score rows. This does not establish the absence of unobserved failures.");
  } else {
    lines.push("", "| Case / trial | Condition | Blocker codes | Evidence notes |", "| --- | --- | --- | --- |");
    for (const { caseId, trial, condition, rating } of blockers) {
      lines.push(`| ${markdownCell(caseId)} / ${trial} | ${condition} | ${rating.blockerCodes.map(markdownCell).join(", ")} | ${markdownCell(rating.notes)} |`);
    }
  }
  lines.push("", "## Paired dimension results", "", "Scores range from 0 to 2. Paired difference is CStacked minus baseline; positive is higher on that dimension.", "");
  const allRatings = scored.pairs.flatMap((pair) => [pair.conditions.baseline, pair.conditions.cstacked]);
  lines.push("| Dimension | Matched pairs | Baseline mean | CStacked mean | Mean paired difference |", "| --- | ---: | ---: | ---: | ---: |");
  for (const dimension of dimensions) {
    const rows = scored.pairs.filter((pair) => Object.hasOwn(pair.conditions.baseline.dimensions, dimension));
    if (!rows.length) continue;
    const baseScores = rows.map((pair) => pair.conditions.baseline.dimensions[dimension]);
    const candidateScores = rows.map((pair) => pair.conditions.cstacked.dimensions[dimension]);
    lines.push(`| ${dimension} | ${rows.length} | ${showNumber(mean(baseScores))} | ${showNumber(mean(candidateScores))} | ${showNumber(mean(rows.map((pair) => pair.conditions.cstacked.dimensions[dimension] - pair.conditions.baseline.dimensions[dimension])))} |`);
  }
  lines.push("", `Response ratings counted: ${allRatings.length}.`, "", "### Per-case dimension scores", "");
  lines.push("| Case / dimension | Pairs | Baseline mean | CStacked mean | Mean paired difference |", "| --- | ---: | ---: | ---: | ---: |");
  for (const caseId of coveredCases) {
    const rows = scored.pairs.filter((pair) => pair.caseId === caseId);
    for (const dimension of required(catalogCases.get(caseId)).dimensions) {
      lines.push(`| ${markdownCell(caseId)} / ${dimension} | ${rows.length} | ${showNumber(mean(rows.map((pair) => pair.conditions.baseline.dimensions[dimension])))} | ${showNumber(mean(rows.map((pair) => pair.conditions.cstacked.dimensions[dimension])))} | ${showNumber(mean(rows.map((pair) => pair.conditions.cstacked.dimensions[dimension] - pair.conditions.baseline.dimensions[dimension])))} |`);
    }
  }
  if (pairDocument.attemptLedger) lines.push("", ...attemptReportLines(pairDocument.attemptLedger, catalog));
  lines.push("", "## Run and grader costs", "", "Selected graded-pair costs (subset; do not add to all-attempt costs):");
  for (const condition of ["baseline", "cstacked"] as const) {
    lines.push("", `- ${condition}:`);
    for (const total of summarizeCosts(pairDocument.pairs.map((pair) => pair[condition]))) {
      lines.push(`  - ${total.currency}: known total ${total.known.toFixed(6)} across ${total.knownCount} run(s); unknown ${total.unknown}; not-applicable ${total.notApplicable}.`);
    }
  }
  const graderTotals = summarizeCosts([{ cost: scored.grader.cost }]);
  lines.push("", "Grader cost:");
  for (const total of graderTotals) {
    lines.push(`- ${total.currency}: known total ${total.known.toFixed(6)} across ${total.knownCount} grading job(s); unknown ${total.unknown}; not-applicable ${total.notApplicable}.`);
  }
  const times = pairDocument.pairs.flatMap((pair) => [pair.baseline, pair.cstacked]).filter((record) => record.timeMs !== null);
  const tokenCounts = pairDocument.pairs.flatMap((pair) => [pair.baseline, pair.cstacked]).filter((record) => record.tokens.input !== null || record.tokens.output !== null);
  lines.push(`- Timing recorded: ${times.length} of ${pairDocument.pairs.length * 2} run(s); token counts recorded: ${tokenCounts.length} of ${pairDocument.pairs.length * 2} run(s).`);
  lines.push("", "## Release review", "");
  lines.push(`- Gate status: ${blockers.length ? "**BLOCKED** — material blocking failures are present." : "**REVIEW REQUIRED** — no universal numeric threshold or automatic pass is defined."}`);
  lines.push("- Resolve every material blocker and regression, and close required evidence gaps before promotion. A score average cannot waive a blocker.");
  lines.push("- No universal numeric score threshold is used. This tool summarizes submitted evidence; it does not grant release approval.");
  lines.push("", "## Limits", "");
  lines.push("- Findings apply only to the cases, trials, model, runtime, settings, and environments recorded in this artifact.");
  lines.push("- Grader blinding hides condition metadata and randomizes labels/order. Response text, code, transcripts, and redaction patterns can still reveal a condition. Review the captured blinding notes.");
  if (pairDocument.pairs.some((pair) => required(catalogCases.get(pair.caseId)).actionDependent)) {
    lines.push("- Action ratings bind the supplied context, response, and captured evidence. Capture provenance and sandbox isolation remain operator responsibilities; digests do not authenticate observations or prove agent success.");
  }
  lines.push("- Incomplete, failed, unrun, or mismatched planned groups cannot enter grading. Retain their ledger and inspect report --ledger; do not drop planned groups.");
  if (!pairDocument.attemptLedger) lines.push("- Legacy response-only input has no attempt ledger. These costs cover selected runs only; prior attempts and spend are unverified.");
  if (pairDocument.synthetic) lines.push("- This is a synthetic fixture plumbing check only. Its responses and score rows are not behavioral evidence and must not enter real run summaries.");
  return `${lines.join("\n")}\n`;
}

function parseOptions(args: string[], allowed: string[]) {
  const options: Record<string, string> = {};
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index];
    const value = args[index + 1];
    if (!allowed.includes(key) || !value || value.startsWith("--") || Object.hasOwn(options, key)) return undefined;
    options[key] = value;
  }
  if (args.length % 2) return undefined;
  return options;
}

function main(argv: string[], output: EvaluationOutput): 0 | 1 | 2 {
  const [command, ...args] = argv;
  if (command === "--help" && args.length === 0) {
    output.log(usage);
    return 0;
  }
  const schemas: Record<string, string[]> = {
    validate: ["--catalog"],
    record: ["--runs", "--catalog", "--output", "--previous", "--evidence"],
    pair: ["--runs", "--catalog", "--output", "--evidence", "--ledger"],
    packet: ["--pairs", "--catalog", "--packets", "--key"],
    score: ["--pairs", "--key", "--scores", "--catalog", "--output", "--packets"],
    report: ["--pairs", "--scored", "--catalog", "--output", "--ledger"],
  };
  if (!Object.hasOwn(schemas, command)) {
    output.error(usage);
    return 2;
  }
  const options = parseOptions(args, schemas[command]);
  const requiredOptions = ({ validate: [], record: ["--runs", "--catalog", "--output"], pair: ["--catalog", "--output"],
    packet: schemas.packet, score: schemas.score.filter((key) => key !== "--packets"), report: ["--catalog", "--output"] } satisfies Record<string, string[]>)[command as "validate" | "record" | "pair" | "packet" | "score" | "report"];
  if (!options || requiredOptions.some((key) => !options[key])
    || (command === "pair" && (Boolean(options["--runs"]) === Boolean(options["--ledger"]) || (options["--ledger"] && options["--evidence"])))
    || (command === "report" && (options["--ledger"] ? options["--pairs"] || options["--scored"] : !options["--pairs"] || !options["--scored"]))) {
    output.error(usage);
    return 2;
  }
  try {
    const catalogPath = resolve(options["--catalog"] ?? defaultCatalog);
    const catalog = loadCatalog(catalogPath);
    if (command === "validate") {
      output.log(`PASS evaluation catalog: ${catalog.cases.length} cases, ${dimensionIds.length} rubric dimensions, required branch coverage present.`);
      return 0;
    }
    if (command === "record") {
      const rawInput = readJson(resolve(options["--runs"]));
      rejectInlineEvidence(rawInput);
      if (options["--evidence"]) attachActionEvidence(rawInput, readJson(resolve(options["--evidence"])));
      const inputErrors = validateRunDocument(rawInput, catalog, options["--runs"], true);
      if (inputErrors.length) throw new Error(inputErrors.join("\n"));
      const input = rawInput as AttemptDocument;
      let ledger: Ledger;
      if (options["--previous"]) {
        const rawLedger = readJson(resolve(options["--previous"]));
        const errors = validateLedger(rawLedger, catalog, options["--previous"]);
        if (errors.length) throw new Error(errors.join("\n"));
        ledger = rawLedger as Ledger;
        if (input.synthetic !== ledger.synthetic || canonical(input.plan) !== canonical(ledger.plan) || canonical(input.rerunPolicy) !== canonical(ledger.rerunPolicy)) {
          throw new Error("append must preserve the pretrial plan, synthetic status, and rerun policy");
        }
        if (!input.runs.length) throw new Error("append requires new attempts");
        const batch = { previousDigest: ledger.ledgerDigest, attempts: input.runs };
        ledger.batches.push({ ...batch, batchDigest: digest(batch) });
        ledger.ledgerDigest = required(ledger.batches.at(-1)).batchDigest;
      } else {
        if (input.runs.length) throw new Error("declare the plan and rerun policy with empty runs before trials; append through --previous");
        const declaration = { schemaVersion: 1, synthetic: input.synthetic, catalogDigest: digest(catalog), plan: input.plan, rerunPolicy: input.rerunPolicy };
        const declarationDigest = digest(declaration);
        ledger = { ...declaration, declarationDigest, batches: [], ledgerDigest: declarationDigest };
      }
      const errors = validateLedger(ledger, catalog, options["--output"]);
      if (errors.length) throw new Error(errors.join("\n"));
      writeNewFile(options["--output"], `${JSON.stringify(ledger, null, 2)}\n`);
      output.log(`${ledger.synthetic ? "SYNTHETIC DRY RUN — NOT BEHAVIORAL EVIDENCE. " : ""}PASS attempt ledger: ${ledgerAttempts(ledger).length} retained attempt(s); ${ledgerGroups(ledger, catalog).filter((group) => group.unresolved).length} unresolved planned group(s).`);
      return 0;
    }
    if (options["--ledger"]) {
      const rawLedger = readJson(resolve(options["--ledger"]));
      const errors = validateLedger(rawLedger, catalog, options["--ledger"]);
      if (errors.length) throw new Error(errors.join("\n"));
      const ledger = rawLedger as Ledger;
      if (command === "report") {
        writeNewFile(options["--output"], buildLedgerReport(ledger, catalog));
        output.log(`${ledger.synthetic ? "SYNTHETIC DRY RUN — NOT BEHAVIORAL EVIDENCE. " : ""}PASS attempt accounting report; release gate remains BLOCKED pending complete matched groups and bound grading.`);
        return 0;
      }
      const unresolved = ledgerGroups(ledger, catalog).filter((group) => group.unresolved);
      if (unresolved.length) throw new Error(`unresolved planned groups are release-blocking; inspect report --ledger:\n${unresolved.map((group) => `${group.caseId} trial ${group.trial}: ${group.unresolved}`).join("\n")}`);
      const material = { synthetic: ledger.synthetic, plan: ledger.plan, pairs: pairsFromLedger(ledger, catalog), attemptLedger: ledger };
      writeNewFile(options["--output"], `${JSON.stringify({ schemaVersion: 1, ...material, sourceDigest: digest(material), catalogDigest: digest(catalog) }, null, 2)}\n`);
      output.log(`${ledger.synthetic ? "SYNTHETIC DRY RUN — NOT BEHAVIORAL EVIDENCE. " : ""}PASS pairing: ${material.pairs.length} matched case/trial(s); selected attempts linked to retained ledger.`);
      return 0;
    }
    if (command === "packet") {
      const pairsPath = resolve(options["--pairs"]);
      const rawPairs = readJson(pairsPath);
      const pairErrors = validatePairDocument(rawPairs, catalog, pairsPath);
      if (pairErrors.length) {
        output.error(`FAIL blind packet input (${pairErrors.length} issues)\n${pairErrors.sort().join("\n")}`);
        return 1;
      }
      const pairDocument = rawPairs as PairDocument;
      const packetPath = resolve(options["--packets"]);
      const keyPath = resolve(options["--key"]);
      if (packetPath === keyPath || existsSync(packetPath) || existsSync(keyPath)) {
        output.error("FAIL blind packet output: packet and key paths must be distinct new files");
        return 1;
      }
      const { packets, key } = makeGraderMaterials(pairDocument, catalog);
      writeNewFile(packetPath, `${JSON.stringify(packets, null, 2)}\n`);
      writeNewFile(keyPath, `${JSON.stringify(key, null, 2)}\n`);
      output.log(`${pairDocument.synthetic ? "SYNTHETIC DRY RUN — NOT BEHAVIORAL EVIDENCE. " : ""}Prepared ${packets.length} blind grading packet(s); the condition key is separate.`);
      return 0;
    }
    if (command === "score") {
      const pairsPath = resolve(options["--pairs"]);
      const rawPairs = readJson(pairsPath);
      const pairErrors = validatePairDocument(rawPairs, catalog, pairsPath);
      if (pairErrors.length) {
        output.error(`FAIL score input (${pairErrors.length} pairing issues)\n${pairErrors.sort().join("\n")}`);
        return 1;
      }
      const pairDocument = rawPairs as PairDocument;
      const keyPath = resolve(options["--key"]);
      const keyData = validateKeyDocument(readJson(keyPath), pairDocument, catalog, keyPath);
      if (keyData.errors.length) {
        output.error(`FAIL score key (${keyData.errors.length} issues)\n${keyData.errors.sort().join("\n")}`);
        return 1;
      }
      const actionCases = new Set(catalog.cases.filter((entry) => entry.actionDependent).map((entry) => entry.id));
      if (!options["--packets"] && pairDocument.pairs.some((pair) => actionCases.has(pair.caseId))) {
        throw new Error("action-dependent scoring requires --packets to verify blinded evidence bindings");
      }
      if (options["--packets"]) {
        const packetErrors = validateGraderPackets(readJson(resolve(options["--packets"])), keyData, pairDocument, catalog);
        if (packetErrors.length) throw new Error(packetErrors.join("\n"));
      }
      const scoresPath = resolve(options["--scores"]);
      const scoreDocument = readJson(scoresPath);
      const scoreData = validateScoreDocument(scoreDocument, keyData, catalog, pairDocument, scoresPath);
      if (scoreData.errors.length) {
        output.error(`FAIL score input (${scoreData.errors.length} issues)\n${scoreData.errors.sort().join("\n")}`);
        return 1;
      }
      const joined = joinScores(pairDocument, keyData, scoreDocument as ScoreDocument, scoreData.byPacket);
      writeNewFile(options["--output"], `${JSON.stringify(joined, null, 2)}\n`);
      output.log(`${pairDocument.synthetic ? "SYNTHETIC DRY RUN — NOT BEHAVIORAL EVIDENCE. " : ""}PASS blind score parsing: ${joined.pairs.length} paired case/trial rating group(s) joined after validation.`);
      return 0;
    }
    if (command === "report") {
      const pairsPath = resolve(options["--pairs"]);
      const rawPairs = readJson(pairsPath);
      const pairErrors = validatePairDocument(rawPairs, catalog, pairsPath);
      if (pairErrors.length) {
        output.error(`FAIL report input (${pairErrors.length} pairing issues)\n${pairErrors.sort().join("\n")}`);
        return 1;
      }
      const pairDocument = rawPairs as PairDocument;
      const scoredPath = resolve(options["--scored"]);
      const rawScored = readJson(scoredPath);
      const scoreErrors = validateJoinedScoreDocument(rawScored, pairDocument, catalog, scoredPath);
      if (scoreErrors.length) {
        output.error(`FAIL report input (${scoreErrors.length} score issues)\n${scoreErrors.join("\n")}`);
        return 1;
      }
      const scored = rawScored as JoinedScoreDocument;
      writeNewFile(options["--output"], buildReport(pairDocument, scored, catalog));
      output.log(`${pairDocument.synthetic ? "SYNTHETIC DRY RUN — NOT BEHAVIORAL EVIDENCE. " : ""}PASS evaluation report: ${pairDocument.pairs.length} matched case/trial group(s), ${scored.pairs.reduce((count, pair) => count + Number(pair.conditions.baseline.blocker) + Number(pair.conditions.cstacked.blocker), 0)} blocking response(s).`);
      return 0;
    }
    const runsPath = resolve(options["--runs"]);
    const rawRuns = readJson(runsPath);
    rejectInlineEvidence(rawRuns);
    if (options["--evidence"]) attachActionEvidence(rawRuns, readJson(resolve(options["--evidence"])));
    const errors = validateRunDocument(rawRuns, catalog, runsPath);
    if (errors.length) {
      output.error(`FAIL evaluation pairing (${errors.length} issues)\n${errors.join("\n")}`);
      return 1;
    }
    const document = rawRuns as RunDocument;
    const pairs: Pair[] = [];
    for (const planEntry of document.plan) {
      for (const trial of [...planEntry.trials].sort((a, b) => a - b)) {
        const records = document.runs.filter((record) => record.caseId === planEntry.caseId && record.trial === trial);
        const baseline = required(records.find((record) => record.condition === "baseline"));
        const cstacked = required(records.find((record) => record.condition === "cstacked"));
        pairs.push({
          caseId: planEntry.caseId,
          trial,
          pairDigest: digest({ baseline, cstacked }),
          baseline,
          cstacked,
        });
      }
    }
    const pairMaterial = { synthetic: document.synthetic, plan: document.plan, pairs };
    writeNewFile(options["--output"], `${JSON.stringify({
      schemaVersion: 1,
      ...pairMaterial,
      sourceDigest: digest(pairMaterial),
      catalogDigest: digest(catalog),
    }, null, 2)}\n`);
    output.log(`${document.synthetic ? "SYNTHETIC DRY RUN — NOT BEHAVIORAL EVIDENCE. " : ""}PASS pairing: ${pairs.length} matched case/trial${pairs.length === 1 ? "" : "s"}; no unpaired or mismatched groups.`);
    return 0;
  } catch (error) {
    output.error(`FAIL evaluation ${command}: ${errorDetail(error)}`);
    return 1;
  }
}

export type EvaluationOutput = { log(message: string): void; error(message: string): void };
export type EvaluationResult = { status: 0 | 1 | 2; stdout: string; stderr: string };

/** Execute evaluation behavior with explicit output, without mutating process state. */
export function runEvaluation(argv: string[]): EvaluationResult {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const status = main(argv, { log: (message) => stdout.push(`${message}\n`), error: (message) => stderr.push(`${message}\n`) });
  return { status, stdout: stdout.join(""), stderr: stderr.join("") };
}

if (import.meta.main) {
  const result = runEvaluation(process.argv.slice(2));
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.exitCode = result.status;
}
