import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EngineError } from "./errors.ts";
import {
  compareUtf8,
  discoverSkillCollection,
  type DiscoveredSkill,
} from "./inventory/index.ts";

export interface PackageMetadata {
  readonly name: string;
  readonly version: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function readPackageMetadata(packageRoot: string): PackageMetadata {
  const manifestPath = join(packageRoot, "package.json");
  let raw: string;
  try {
    raw = readFileSync(manifestPath, "utf8");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new EngineError("operational", `Unable to read package metadata at ${manifestPath}: ${detail}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new EngineError("operational", `Invalid JSON in package metadata at ${manifestPath}: ${detail}`);
  }

  if (!isRecord(parsed)) {
    throw new EngineError("operational", `Package metadata at ${manifestPath} must be a JSON object`);
  }

  const name = parsed.name;
  const version = parsed.version;
  if (typeof name !== "string" || name.trim().length === 0) {
    throw new EngineError("operational", `Package metadata at ${manifestPath} is missing a valid "name"`);
  }
  if (typeof version !== "string" || version.trim().length === 0) {
    throw new EngineError("operational", `Package metadata at ${manifestPath} is missing a valid "version"`);
  }

  return { name, version };
}

export function loadBundledCollection(packageRoot: string): readonly DiscoveredSkill[] {
  const discovery = discoverSkillCollection(packageRoot);
  if (!discovery.ok) {
    const detail = discovery.issues.map((issue) => `${issue.path}: ${issue.message}`).join("; ");
    throw new EngineError("operational", `Invalid CStacked collection at ${packageRoot}: ${detail}`);
  }
  return discovery.skills;
}

export function selectBundledSkills(
  availableSkills: readonly DiscoveredSkill[],
  selector: { readonly skillIds?: readonly string[]; readonly categories?: readonly string[] },
): readonly DiscoveredSkill[] {
  const requestedSkillIds = selector.skillIds ?? [];
  const requestedCategories = selector.categories ?? [];

  if (requestedSkillIds.length === 0 && requestedCategories.length === 0) {
    return availableSkills.toSorted((a, b) => compareUtf8(a.id, b.id));
  }

  const byId = new Map(availableSkills.map((skill) => [skill.id, skill]));
  const byCategory = Map.groupBy(availableSkills, (skill) => skill.category);

  const unknownSkills = requestedSkillIds.filter((id) => !byId.has(id));
  if (unknownSkills.length > 0) {
    const uniqueUnknown = Array.from(new Set(unknownSkills)).toSorted(compareUtf8);
    throw new EngineError(
      "usage",
      `Unknown skill ID(s): ${uniqueUnknown.join(", ")}. Run "cstacked list" to see available skills.`,
    );
  }

  const unknownCategories = requestedCategories.filter((cat) => !byCategory.has(cat));
  if (unknownCategories.length > 0) {
    const uniqueUnknown = Array.from(new Set(unknownCategories)).toSorted(compareUtf8);
    const knownCategories = Array.from(byCategory.keys()).toSorted(compareUtf8);
    throw new EngineError(
      "usage",
      `Unknown category name(s): ${uniqueUnknown.join(", ")}. Available categories: ${knownCategories.join(", ")}.`,
    );
  }

  const selected = new Map<string, DiscoveredSkill>();
  for (const id of requestedSkillIds) {
    const match = byId.get(id);
    if (match) selected.set(match.id, match);
  }
  for (const category of requestedCategories) {
    for (const match of byCategory.get(category) ?? []) {
      selected.set(match.id, match);
    }
  }

  return Array.from(selected.values()).toSorted((a, b) => compareUtf8(a.id, b.id));
}
