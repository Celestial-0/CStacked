import { lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { walkOrdinaryTree } from "./tree.ts";
import {
  VIRTUAL_ROOT_CATEGORY,
  compareUtf8,
  type CanonicalCStackedCategory,
  type CollectionDiscoveryResult,
  type CollectionIssue,
  type DiscoveredSkill,
  type OrdinaryTreeEntry,
  type SkillEntry,
} from "./types.ts";

const skillIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function canonicalEntry(id: string, category: CanonicalCStackedCategory): SkillEntry {
  const sourceRoot = category === VIRTUAL_ROOT_CATEGORY ? `skills/${id}` : `skills/${category}/${id}`;
  return Object.freeze({
    id,
    category,
    sourceRoot,
    entrypoint: `${sourceRoot}/SKILL.md`,
  });
}

const canonicalSkillSpecs: readonly (readonly [string, CanonicalCStackedCategory])[] = [
  ["assess-impact", "engineering"],
  ["codebase-design", "engineering"],
  ["comment-pr", "engineering"],
  ["continue-work", "engineering"],
  ["create-pr", "engineering"],
  ["create-tickets", "engineering"],
  ["cstacked", "root"],
  ["cstacked-preferences", "root"],
  ["diagnose", "engineering"],
  ["domain-modeling", "engineering"],
  ["edit-prose", "communication"],
  ["focused-response", "root"],
  ["formal-verification", "engineering"],
  ["frame-problem", "engineering"],
  ["implement-spec", "engineering"],
  ["implement-ticket", "engineering"],
  ["improve-architecture", "engineering"],
  ["merge-pr", "engineering"],
  ["monitor-pr", "engineering"],
  ["plan-project", "engineering"],
  ["prepare-pr", "engineering"],
  ["prototype", "engineering"],
  ["review-code", "engineering"],
  ["review-loop", "engineering"],
  ["review-panel", "engineering"],
  ["review-session", "engineering"],
  ["setup-project-workflow", "engineering"],
  ["tdd", "engineering"],
  ["technical-research", "engineering"],
  ["test-change", "engineering"],
  ["triage-incoming-work", "engineering"],
  ["update-pr", "engineering"],
  ["verification-skill", "engineering"],
  ["write-spec", "engineering"],
];

export const CANONICAL_CSTACKED_SKILLS: readonly SkillEntry[] = Object.freeze(
  canonicalSkillSpecs
    .map(([id, category]) => canonicalEntry(id, category))
    .toSorted((a, b) => compareUtf8(a.id, b.id)),
);

const canonicalCStackedById: ReadonlyMap<string, SkillEntry> = new Map(
  CANONICAL_CSTACKED_SKILLS.map((entry) => [entry.id, entry]),
);

export function isSkillId(value: unknown): value is string {
  return typeof value === "string" && value.length <= 64 && skillIdPattern.test(value);
}

export function isCategoryDirectoryName(value: unknown): value is string {
  return isSkillId(value) && value !== VIRTUAL_ROOT_CATEGORY;
}

function sortCollectionIssues(issues: readonly CollectionIssue[]): CollectionIssue[] {
  const sorted = issues
    .toSorted(
      (a, b) =>
        compareUtf8(a.path, b.path) ||
        compareUtf8(a.code, b.code) ||
        compareUtf8(a.message, b.message),
    );
  const deduped: CollectionIssue[] = [];
  for (const issue of sorted) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.path === issue.path && prev.code === issue.code && prev.message === issue.message) {
      continue;
    }
    deduped.push(issue);
  }
  return deduped;
}

/**
 * Return the stable ID, virtual or physical category, and source root for a
 * root or one-category entrypoint. Top-level skills map to virtual category
 * "root"; literal "skills/root/<skill>/SKILL.md" paths are rejected.
 */
export function parseSkillEntrypointPath(path: string): SkillEntry | null {
  const parts = path.split("/");
  if (parts.length === 3 && parts[0] === "skills" && parts[2] === "SKILL.md" && isSkillId(parts[1])) {
    return {
      id: parts[1],
      category: VIRTUAL_ROOT_CATEGORY,
      sourceRoot: `skills/${parts[1]}`,
      entrypoint: path,
    };
  }
  if (
    parts.length === 4 &&
    parts[0] === "skills" &&
    parts[3] === "SKILL.md" &&
    isCategoryDirectoryName(parts[1]) &&
    isSkillId(parts[2])
  ) {
    return {
      id: parts[2],
      category: parts[1],
      sourceRoot: `skills/${parts[1]}/${parts[2]}`,
      entrypoint: path,
    };
  }
  return null;
}

export function skillEntriesFromFiles(files: Iterable<string>): SkillEntry[] {
  const entries: SkillEntry[] = [];
  for (const file of files) {
    const parsed = parseSkillEntrypointPath(file);
    if (parsed) entries.push(parsed);
  }
  return entries.toSorted((a, b) => compareUtf8(a.id, b.id));
}

/** Map a source package path to its flat installed host path (`skills/<id>/...`). */
export function installedSkillPath(path: string, entries: readonly SkillEntry[]): string {
  const entry = entries.find(({ sourceRoot }) => path === sourceRoot || path.startsWith(`${sourceRoot}/`));
  if (!entry) return path;
  if (path === entry.sourceRoot) return `skills/${entry.id}`;
  return `skills/${entry.id}/${path.slice(entry.sourceRoot.length + 1)}`;
}

function hasExactOrdinaryFile(directory: string, filename: string): boolean {
  let dirents;
  try {
    dirents = readdirSync(directory, { withFileTypes: true });
  } catch {
    return false;
  }
  const match = dirents.find((entry) => entry.name === filename);
  if (!match || match.isSymbolicLink()) return false;
  try {
    const stat = lstatSync(join(directory, filename));
    return stat.isFile() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

function isOrdinaryDirectory(directory: string): boolean {
  try {
    const stat = lstatSync(directory);
    return stat.isDirectory() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

/**
 * Resolve the exact on-disk SKILL.md path for a skill ID without traversing
 * symlinks or accepting case-mismatched entrypoints on case-insensitive OSes.
 */
export function skillEntrypointForId(packageRoot: string, id: string): string | null {
  if (!isSkillId(id)) return null;
  const skillsRoot = join(packageRoot, "skills");
  if (!isOrdinaryDirectory(skillsRoot)) return null;

  let topLevel;
  try {
    topLevel = readdirSync(skillsRoot, { withFileTypes: true }).toSorted((a, b) => compareUtf8(a.name, b.name));
  } catch {
    return null;
  }

  for (const entry of topLevel) {
    if (entry.name !== id || entry.isSymbolicLink()) continue;
    const directDir = join(skillsRoot, entry.name);
    if (isOrdinaryDirectory(directDir) && hasExactOrdinaryFile(directDir, "SKILL.md")) {
      return join(directDir, "SKILL.md");
    }
  }

  for (const entry of topLevel) {
    if (!isCategoryDirectoryName(entry.name) || entry.isSymbolicLink()) continue;
    const categoryDir = join(skillsRoot, entry.name);
    if (!isOrdinaryDirectory(categoryDir) || hasExactOrdinaryFile(categoryDir, "SKILL.md")) continue;

    let children;
    try {
      children = readdirSync(categoryDir, { withFileTypes: true });
    } catch {
      continue;
    }
    const child = children.find((candidate) => candidate.name === id);
    if (!child || child.isSymbolicLink()) continue;
    const skillDir = join(categoryDir, child.name);
    if (isOrdinaryDirectory(skillDir) && hasExactOrdinaryFile(skillDir, "SKILL.md")) {
      return join(skillDir, "SKILL.md");
    }
  }

  return null;
}

export function discoverSkillCollection(packageRoot: string): CollectionDiscoveryResult {
  const skillsRoot = join(packageRoot, "skills");
  const walked = walkOrdinaryTree(skillsRoot);

  if (!walked.validRoot) {
    const first = walked.issues[0];
    if (first?.code === "missing-root") {
      return {
        ok: false,
        validRoot: false,
        skills: [],
        files: [],
        directories: [],
        issues: [{ code: "missing-skills-root", path: "skills", message: "at least one skill directory is required" }],
      };
    }
    const prefixedIssues: CollectionIssue[] = walked.issues.map((issue) => ({
      code: issue.code,
      path: issue.path === "." ? "skills" : `skills/${issue.path}`,
      message: issue.message,
    }));
    return {
      ok: false,
      validRoot: false,
      skills: [],
      files: [],
      directories: [],
      issues: sortCollectionIssues(prefixedIssues),
    };
  }

  const issues: CollectionIssue[] = walked.issues.map((issue) => ({
    code: issue.code,
    path: issue.path === "." ? "skills" : `skills/${issue.path}`,
    message: issue.message,
  }));

  const files = walked.files.map((path) => `skills/${path}`);
  const directories = walked.directories.map((path) => `skills/${path}`);
  const entriesWithPrefix: readonly OrdinaryTreeEntry[] = walked.entries.map((entry) => ({
    kind: entry.kind,
    path: `skills/${entry.path}`,
  }));

  const fileSet = new Set(files);

  for (const path of files) {
    const parts = path.split("/");
    const filename = parts[parts.length - 1]!;
    if (parts.length === 2) {
      issues.push({
        code: "loose-file",
        path,
        message: "invalid skill path; expected a skill directory",
      });
      continue;
    }
    if (filename.toLowerCase() === "skill.md") {
      if (filename !== "SKILL.md" || parts.length > 4) {
        issues.push({
          code: "invalid-skill-path",
          path,
          message: "invalid skill path; expected skills/<skill-id>/SKILL.md or skills/<category>/<skill-id>/SKILL.md (case-sensitive)",
        });
      }
    }
  }

  const directDirectories = directories.filter((path) => path.split("/").length === 2);
  const discovered: DiscoveredSkill[] = [];
  const seenIds = new Set<string>();

  const registerSkill = (id: string, category: string, sourceRoot: string, entrypoint: string): void => {
    if (seenIds.has(id)) {
      issues.push({
        code: "duplicate-skill-id",
        path: entrypoint,
        message: `duplicate skill ID "${id}"; source IDs must be unique`,
      });
      return;
    }
    seenIds.add(id);

    const prefix = `${sourceRoot}/`;
    const skillEntries: OrdinaryTreeEntry[] = [];
    const skillFiles: string[] = [];
    const skillDirs: string[] = [];

    for (const entry of entriesWithPrefix) {
      if (!entry.path.startsWith(prefix)) continue;
      const relativePath = entry.path.slice(prefix.length);
      skillEntries.push({ kind: entry.kind, path: relativePath });
      if (entry.kind === "file") skillFiles.push(relativePath);
      else skillDirs.push(relativePath);
    }

    discovered.push({
      id,
      category,
      sourceRoot,
      entrypoint,
      entries: skillEntries,
      files: skillFiles,
      directories: skillDirs,
    });
  };

  for (const directPath of directDirectories) {
    const dirName = directPath.slice("skills/".length);
    const directEntrypoint = `${directPath}/SKILL.md`;
    const childPrefix = `${directPath}/`;
    const childDirs = directories.filter((candidate) => candidate.startsWith(childPrefix) && candidate.split("/").length === 3);
    const childFiles = files.filter((candidate) => candidate.startsWith(childPrefix) && candidate.split("/").length === 3);
    const childSkillDirs = childDirs.filter((child) => fileSet.has(`${child}/SKILL.md`));

    if (fileSet.has(directEntrypoint)) {
      if (childSkillDirs.length > 0) {
        issues.push({
          code: "ambiguous-parent-skill",
          path: directEntrypoint,
          message: "ambiguous parent skill; category directories cannot also be skill directories",
        });
      }
      if (!isSkillId(dirName)) {
        issues.push({
          code: "invalid-skill-id",
          path: directPath,
          message: "invalid skill path; use a 1–64 character lowercase, single-hyphen skill ID",
        });
        continue;
      }
      registerSkill(dirName, VIRTUAL_ROOT_CATEGORY, directPath, directEntrypoint);
      continue;
    }

    if (dirName === VIRTUAL_ROOT_CATEGORY) {
      issues.push({
        code: "literal-root-category",
        path: directPath,
        message: 'literal "root" category directory is reserved for top-level skills',
      });
      continue;
    }

    const hasCaseInsensitiveChildEntrypoint = childDirs.some((child) => {
      const prefix = `${child}/`;
      return files.some((file) => {
        if (!file.startsWith(prefix)) return false;
        const rest = file.slice(prefix.length);
        return !rest.includes("/") && rest.toLowerCase() === "skill.md";
      });
    });

    if (childSkillDirs.length === 0 && !hasCaseInsensitiveChildEntrypoint) {
      issues.push({
        code: "missing-entrypoint",
        path: directEntrypoint,
        message: "missing skill entrypoint (case-sensitive)",
      });
      continue;
    }

    const validCategory = isCategoryDirectoryName(dirName);
    if (!validCategory) {
      issues.push({
        code: "invalid-category-name",
        path: directPath,
        message: 'invalid category directory name; use a 1–64 character lowercase, single-hyphen name (excluding "root")',
      });
    }

    for (const file of childFiles) {
      issues.push({
        code: "loose-file",
        path: file,
        message: "loose files are not allowed at the category level; place files inside a skill directory",
      });
    }

    for (const child of childDirs) {
      const childId = child.slice(childPrefix.length);
      const childEntrypoint = `${child}/SKILL.md`;
      if (!fileSet.has(childEntrypoint)) {
        issues.push({
          code: "missing-entrypoint",
          path: childEntrypoint,
          message: "missing skill entrypoint (case-sensitive)",
        });
        continue;
      }
      if (!isSkillId(childId)) {
        issues.push({
          code: "invalid-skill-id",
          path: child,
          message: "invalid skill path; use a 1–64 character lowercase, single-hyphen skill ID",
        });
        continue;
      }
      if (validCategory) {
        registerSkill(childId, dirName, child, childEntrypoint);
      }
    }
  }

  if (discovered.length === 0) {
    issues.push({
      code: "empty-collection",
      path: "skills",
      message: "at least one skill directory is required",
    });
  }

  const sortedIssues = sortCollectionIssues(issues);

  return {
    ok: sortedIssues.length === 0,
    validRoot: true,
    skills: discovered.toSorted((a, b) => compareUtf8(a.id, b.id)),
    issues: sortedIssues,
    files,
    directories,
  };
}

export function verifyCStackedEntries(entries: readonly SkillEntry[]): CollectionIssue[] {
  const issues: CollectionIssue[] = [];
  const byId = new Map<string, SkillEntry>();

  for (const entry of entries) {
    if (byId.has(entry.id)) {
      issues.push({
        code: "duplicate-skill-id",
        path: entry.entrypoint,
        message: `duplicate skill ID "${entry.id}"; source IDs must be unique`,
      });
      continue;
    }
    byId.set(entry.id, entry);
  }

  for (const canonical of CANONICAL_CSTACKED_SKILLS) {
    const found = byId.get(canonical.id);
    if (!found) {
      issues.push({
        code: "missing-canonical-skill",
        path: canonical.entrypoint,
        message: `missing canonical CStacked skill "${canonical.id}"`,
      });
      continue;
    }
    if (found.category !== canonical.category) {
      issues.push({
        code: "category-mismatch",
        path: found.entrypoint,
        message: `canonical CStacked skill "${canonical.id}" must be in category "${canonical.category}", found "${found.category}"`,
      });
    } else if (found.sourceRoot !== canonical.sourceRoot || found.entrypoint !== canonical.entrypoint) {
      issues.push({
        code: "invalid-skill-path",
        path: found.entrypoint,
        message: `canonical CStacked skill "${canonical.id}" must live at "${canonical.entrypoint}"`,
      });
    }
  }

  for (const entry of entries) {
    if (!canonicalCStackedById.has(entry.id)) {
      issues.push({
        code: "unexpected-skill",
        path: entry.entrypoint,
        message: `unexpected skill "${entry.id}" is not part of the canonical CStacked collection`,
      });
    }
  }

  return sortCollectionIssues(issues);
}

export function verifyCStackedCollection(packageRoot: string): CollectionDiscoveryResult {
  const discovery = discoverSkillCollection(packageRoot);
  const catalogIssues = verifyCStackedEntries(discovery.skills);
  const issues = sortCollectionIssues([...discovery.issues, ...catalogIssues]);
  return {
    ...discovery,
    ok: issues.length === 0,
    issues,
  };
}

export function assertCStackedCollection(packageRoot: string): readonly DiscoveredSkill[] {
  const result = verifyCStackedCollection(packageRoot);
  if (!result.ok) {
    const detail = result.issues.map((issue) => `${issue.path}: ${issue.message}`).join("\n");
    throw new Error(`Invalid CStacked collection:\n${detail}`);
  }
  return result.skills;
}
