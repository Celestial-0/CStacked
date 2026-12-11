import { createHash, randomBytes } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { INSTALLATION_MANIFEST_SCHEMA_VERSION } from "../constants.ts";
import { EngineError } from "../errors.ts";
import { SKILL_TREE_HASH_VERSION, compareUtf8, errorCode, isSkillId } from "../inventory/index.ts";
import {
  canonicalPathForComparison,
  isPlacementTargetId,
  type InstallationScope,
  type PlacementTargetId,
} from "../targets/index.ts";

export interface InstallationPlacement {
  readonly skillId: string;
  readonly category: string;
  readonly skillsDir: string;
  readonly baselineDigest: string;
  readonly hashVersion: typeof SKILL_TREE_HASH_VERSION;
  readonly packageName: string;
  readonly packageVersion: string;
  readonly agentTargets: readonly PlacementTargetId[];
  readonly installedAt: string;
}

export interface InstallationManifest {
  readonly schemaVersion: typeof INSTALLATION_MANIFEST_SCHEMA_VERSION;
  readonly hashVersion: typeof SKILL_TREE_HASH_VERSION;
  readonly scope: InstallationScope;
  readonly updatedAt: string;
  readonly placements: readonly InstallationPlacement[];
}

export type ManifestReadResult =
  | { readonly status: "missing" }
  | { readonly status: "ok"; readonly manifest: InstallationManifest; readonly rawDigest: string }
  | { readonly status: "error"; readonly message: string };

const sha256DigestPattern = /^sha256:[0-9a-f]{64}$/;
const semverPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const numericIdentifierPattern = /^(0|[1-9]\d*)$/;

interface ParsedSemVer {
  readonly major: bigint;
  readonly minor: bigint;
  readonly patch: bigint;
  readonly prerelease: readonly string[];
}

function parseSemVer(version: string): ParsedSemVer | null {
  const match = semverPattern.exec(version);
  if (!match) return null;
  const prereleaseRaw = match[4];
  const prerelease = prereleaseRaw ? prereleaseRaw.split(".") : [];
  for (const ident of prerelease) {
    if (/^\d+$/.test(ident) && !numericIdentifierPattern.test(ident)) {
      return null;
    }
  }
  return {
    major: BigInt(match[1]!),
    minor: BigInt(match[2]!),
    patch: BigInt(match[3]!),
    prerelease,
  };
}

export function compareSemVer(a: string, b: string): -1 | 0 | 1 | null {
  const parsedA = parseSemVer(a);
  const parsedB = parseSemVer(b);
  if (!parsedA || !parsedB) return null;

  if (parsedA.major !== parsedB.major) return parsedA.major < parsedB.major ? -1 : 1;
  if (parsedA.minor !== parsedB.minor) return parsedA.minor < parsedB.minor ? -1 : 1;
  if (parsedA.patch !== parsedB.patch) return parsedA.patch < parsedB.patch ? -1 : 1;

  const preA = parsedA.prerelease;
  const preB = parsedB.prerelease;
  if (preA.length === 0 && preB.length === 0) return 0;
  if (preA.length === 0) return 1;
  if (preB.length === 0) return -1;

  const sharedLength = Math.min(preA.length, preB.length);
  for (let i = 0; i < sharedLength; i++) {
    const idA = preA[i]!;
    const idB = preB[i]!;
    if (idA === idB) continue;
    const numA = numericIdentifierPattern.test(idA);
    const numB = numericIdentifierPattern.test(idB);
    if (numA && numB) {
      return BigInt(idA) < BigInt(idB) ? -1 : 1;
    }
    if (numA) return -1;
    if (numB) return 1;
    return idA < idB ? -1 : 1;
  }

  if (preA.length !== preB.length) {
    return preA.length < preB.length ? -1 : 1;
  }
  return 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function readInstallationManifest(
  manifestPath: string,
  expectedScope?: InstallationScope,
): ManifestReadResult {
  let stat;
  try {
    stat = lstatSync(manifestPath);
  } catch (error) {
    if (errorCode(error) === "ENOENT") {
      return { status: "missing" };
    }
    const detail = error instanceof Error ? error.message : String(error);
    return { status: "error", message: `Unable to inspect Installation manifest at ${manifestPath}: ${detail}` };
  }

  if (stat.isSymbolicLink() || !stat.isFile()) {
    return {
      status: "error",
      message: `Installation manifest at ${manifestPath} must be an ordinary file`,
    };
  }

  let rawBytes: Buffer;
  let raw: string;
  try {
    rawBytes = readFileSync(manifestPath);
    raw = rawBytes.toString("utf8");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { status: "error", message: `Unable to read Installation manifest at ${manifestPath}: ${detail}` };
  }
  const rawDigest = `sha256:${createHash("sha256").update(rawBytes).digest("hex")}`;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { status: "error", message: `Malformed JSON in Installation manifest at ${manifestPath}: ${detail}` };
  }

  if (!isRecord(parsed)) {
    return { status: "error", message: `Installation manifest at ${manifestPath} must be a JSON object` };
  }

  if (parsed.schemaVersion !== INSTALLATION_MANIFEST_SCHEMA_VERSION) {
    return {
      status: "error",
      message: `Unsupported Installation manifest schemaVersion at ${manifestPath}: ${String(parsed.schemaVersion)}`,
    };
  }

  if (parsed.hashVersion !== SKILL_TREE_HASH_VERSION) {
    return {
      status: "error",
      message: `Unsupported Installation manifest hashVersion at ${manifestPath}: ${String(parsed.hashVersion)}`,
    };
  }

  const scope = parsed.scope;
  if (scope !== "project" && scope !== "global" && scope !== "custom") {
    return { status: "error", message: `Invalid scope in Installation manifest at ${manifestPath}: ${String(scope)}` };
  }
  if (expectedScope !== undefined && scope !== expectedScope) {
    return {
      status: "error",
      message: `Installation manifest at ${manifestPath} has scope "${scope}", expected "${expectedScope}"`,
    };
  }

  if (typeof parsed.updatedAt !== "string" || parsed.updatedAt.trim().length === 0) {
    return { status: "error", message: `Installation manifest at ${manifestPath} is missing "updatedAt"` };
  }

  if (!Array.isArray(parsed.placements)) {
    return { status: "error", message: `Installation manifest at ${manifestPath} must contain a "placements" array` };
  }

  const placements: InstallationPlacement[] = [];
  const seenKeys = new Set<string>();

  for (let index = 0; index < parsed.placements.length; index++) {
    const item = parsed.placements[index];
    if (!isRecord(item)) {
      return { status: "error", message: `Invalid placement at index ${index} in ${manifestPath}` };
    }
    if (!isSkillId(item.skillId)) {
      return { status: "error", message: `Invalid skillId at placements[${index}] in ${manifestPath}` };
    }
    if (typeof item.category !== "string" || item.category.trim().length === 0) {
      return { status: "error", message: `Invalid category at placements[${index}] in ${manifestPath}` };
    }
    if (typeof item.skillsDir !== "string" || item.skillsDir.trim().length === 0) {
      return { status: "error", message: `Invalid skillsDir at placements[${index}] in ${manifestPath}` };
    }
    if (typeof item.baselineDigest !== "string" || !sha256DigestPattern.test(item.baselineDigest)) {
      return { status: "error", message: `Invalid baselineDigest at placements[${index}] in ${manifestPath}` };
    }
    if (item.hashVersion !== SKILL_TREE_HASH_VERSION) {
      return { status: "error", message: `Unsupported hashVersion at placements[${index}] in ${manifestPath}` };
    }
    if (typeof item.packageName !== "string" || item.packageName.trim().length === 0) {
      return { status: "error", message: `Invalid packageName at placements[${index}] in ${manifestPath}` };
    }
    if (typeof item.packageVersion !== "string" || item.packageVersion.trim().length === 0) {
      return { status: "error", message: `Invalid packageVersion at placements[${index}] in ${manifestPath}` };
    }
    if (typeof item.installedAt !== "string" || item.installedAt.trim().length === 0) {
      return { status: "error", message: `Invalid installedAt at placements[${index}] in ${manifestPath}` };
    }
    if (!Array.isArray(item.agentTargets) || item.agentTargets.length === 0) {
      return { status: "error", message: `Invalid agentTargets at placements[${index}] in ${manifestPath}` };
    }
    const validTargets: PlacementTargetId[] = [];
    for (const target of item.agentTargets) {
      if (!isPlacementTargetId(target)) {
        return {
          status: "error",
          message: `Invalid agentTarget "${String(target)}" at placements[${index}] in ${manifestPath}`,
        };
      }
      validTargets.push(target);
    }

    const dedupedTargets = Array.from(new Set(validTargets)).toSorted(compareUtf8);
    const key = `${item.skillsDir}\0${item.skillId}`;
    if (seenKeys.has(key)) {
      return {
        status: "error",
        message: `Duplicate placement entry for "${item.skillId}" in "${item.skillsDir}" at ${manifestPath}`,
      };
    }
    seenKeys.add(key);

    placements.push({
      skillId: item.skillId,
      category: item.category,
      skillsDir: item.skillsDir,
      baselineDigest: item.baselineDigest,
      hashVersion: SKILL_TREE_HASH_VERSION,
      packageName: item.packageName,
      packageVersion: item.packageVersion,
      agentTargets: dedupedTargets,
      installedAt: item.installedAt,
    });
  }

  return {
    status: "ok",
    rawDigest,
    manifest: {
      schemaVersion: INSTALLATION_MANIFEST_SCHEMA_VERSION,
      hashVersion: SKILL_TREE_HASH_VERSION,
      scope,
      updatedAt: parsed.updatedAt,
      placements,
    },
  };
}

export function placementKey(scopeAnchor: string, skillsDir: string, skillId: string): string {
  const physical = resolve(scopeAnchor, skillsDir);
  return `${canonicalPathForComparison(physical)}\0${skillId}`;
}

export function mergeInstallationManifest(
  existing: InstallationManifest | null,
  updates: readonly InstallationPlacement[],
  scope: InstallationScope,
  scopeAnchor: string,
  updatedAt: string,
): InstallationManifest {
  const merged = new Map<string, InstallationPlacement>();

  if (existing) {
    for (const placement of existing.placements) {
      merged.set(placementKey(scopeAnchor, placement.skillsDir, placement.skillId), placement);
    }
  }

  for (const update of updates) {
    const key = placementKey(scopeAnchor, update.skillsDir, update.skillId);
    const previous = merged.get(key);
    const combinedTargets = new Set(previous?.agentTargets).union(new Set(update.agentTargets));

    merged.set(key, {
      ...update,
      agentTargets: Array.from(combinedTargets).toSorted(compareUtf8),
    });
  }

  const orderedPlacements = Array.from(merged.values()).toSorted(
    (a, b) => compareUtf8(a.skillsDir, b.skillsDir) || compareUtf8(a.skillId, b.skillId),
  );

  return {
    schemaVersion: INSTALLATION_MANIFEST_SCHEMA_VERSION,
    hashVersion: SKILL_TREE_HASH_VERSION,
    scope,
    updatedAt,
    placements: orderedPlacements,
  };
}

export function writeInstallationManifestAtomic(manifestPath: string, manifest: InstallationManifest): void {
  const dir = dirname(manifestPath);
  mkdirSync(dir, { recursive: true });
  const nonce = randomBytes(8).toString("hex");
  const tempPath = join(dir, `.${basename(manifestPath)}.${process.pid}.${nonce}.tmp`);
  const serialized = `${JSON.stringify(manifest, null, 2)}\n`;

  try {
    writeFileSync(tempPath, serialized, "utf8");
    renameSync(tempPath, manifestPath);
  } catch (error) {
    try {
      rmSync(tempPath, { force: true });
    } catch {
      // Best-effort cleanup of temporary manifest file.
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new EngineError("operational", `Unable to write Installation manifest at ${manifestPath}: ${detail}`);
  }
}

export function manifestsSemanticallyEqual(
  existing: InstallationManifest | null,
  next: InstallationManifest,
): boolean {
  if (!existing) return false;
  if (
    existing.schemaVersion !== next.schemaVersion ||
    existing.hashVersion !== next.hashVersion ||
    existing.scope !== next.scope ||
    existing.placements.length !== next.placements.length
  ) {
    return false;
  }
  for (let i = 0; i < existing.placements.length; i++) {
    const a = existing.placements[i]!;
    const b = next.placements[i]!;
    if (
      a.skillId !== b.skillId ||
      a.category !== b.category ||
      a.skillsDir !== b.skillsDir ||
      a.baselineDigest !== b.baselineDigest ||
      a.hashVersion !== b.hashVersion ||
      a.packageName !== b.packageName ||
      a.packageVersion !== b.packageVersion ||
      a.agentTargets.length !== b.agentTargets.length ||
      a.agentTargets.some((target, idx) => target !== b.agentTargets[idx])
    ) {
      return false;
    }
  }
  return true;
}
