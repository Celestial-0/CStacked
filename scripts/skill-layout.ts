import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const skillIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface SkillEntry {
  id: string;
  category?: string;
  sourceRoot: string;
  entrypoint: string;
}

export function isSkillId(value: unknown): value is string {
  return typeof value === "string" && value.length <= 64 && skillIdPattern.test(value);
}

/**
 * Return the stable ID and source root for a root or one-category entrypoint.
 * Source roots are deliberately separate from stable IDs: installation flattens
 * both forms back to skills/<id>/.
 */
export function parseSkillEntrypointPath(path: string): SkillEntry | null {
  const parts = path.split("/");
  if (parts.length === 3 && parts[0] === "skills" && parts[2] === "SKILL.md") {
    return { id: parts[1], sourceRoot: `skills/${parts[1]}`, entrypoint: path };
  }
  if (parts.length === 4 && parts[0] === "skills" && parts[3] === "SKILL.md") {
    return { id: parts[2], category: parts[1], sourceRoot: `skills/${parts[1]}/${parts[2]}`, entrypoint: path };
  }
  return null;
}

export function skillEntriesFromFiles(files: Iterable<string>): SkillEntry[] {
  return [...files].map(parseSkillEntrypointPath).filter((entry) => entry !== null).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function skillEntriesInPackage(packageRoot: string): SkillEntry[] {
  const skillsRoot = join(packageRoot, "skills");
  if (!existsSync(skillsRoot)) return [];
  const entries = [];
  for (const candidate of readdirSync(skillsRoot, { withFileTypes: true })) {
    if (!candidate.isDirectory()) continue;
    const direct = join(skillsRoot, candidate.name, "SKILL.md");
    if (existsSync(direct)) {
      entries.push(parseSkillEntrypointPath(`skills/${candidate.name}/SKILL.md`));
      continue;
    }
    for (const child of readdirSync(join(skillsRoot, candidate.name), { withFileTypes: true })) {
      if (child.isDirectory() && existsSync(join(skillsRoot, candidate.name, child.name, "SKILL.md"))) {
        entries.push(parseSkillEntrypointPath(`skills/${candidate.name}/${child.name}/SKILL.md`));
      }
    }
  }
  return entries.filter((entry) => entry !== null).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function skillEntrypointForId(packageRoot: string, id: string): string | null {
  const direct = join(packageRoot, "skills", id, "SKILL.md");
  if (existsSync(direct)) return direct;
  const skillsRoot = join(packageRoot, "skills");
  if (!existsSync(skillsRoot)) return null;
  for (const entry of readdirSync(skillsRoot, { withFileTypes: true })) {
    if (entry.isDirectory() && existsSync(join(skillsRoot, entry.name, id, "SKILL.md"))) {
      return join(skillsRoot, entry.name, id, "SKILL.md");
    }
  }
  return null;
}

/** Map a source package file to its flat installed host path. */
export function installedSkillPath(path: string, entries: SkillEntry[]): string {
  const entry = entries.find(({ sourceRoot }) => path === sourceRoot || path.startsWith(`${sourceRoot}/`));
  if (!entry) return path;
  const suffix = path.slice(entry.sourceRoot.length).replace(/^\//, "");
  return `skills/${entry.id}/${suffix}`;
}
