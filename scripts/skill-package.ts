#!/usr/bin/env bun
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, posix, resolve } from "node:path";
import { parseArgs } from "node:util";
import { discoverSkillCollection, isSkillId, walkOrdinaryTree } from "../cli/core/inventory/index.ts";
import { isMapping } from "./release/process.ts";

export { isMapping };

type Skill = { id: string; sourceRoot: string; entrypoint: string };
type Inspection = { errors: string[]; skills: Skill[]; files: Set<string>; directories: Set<string>; validRoot: boolean };
type ReferenceCopy = { source: string; target: string; bytes: Buffer };
type Report = (path: string, message: string) => void;
type MarkdownLink = { offset: number; target?: string; missingLabel?: string };
type Output = Pick<Console, "log" | "error">;

const standardFields = new Set(["name", "description", "license", "compatibility", "metadata", "allowed-tools"]);
const defaultPackageRoot = dirname(import.meta.dirname);
const usage = "Usage: bun scripts/skill-package.ts <check|materialize> [package-root]";

export function linesOutsideFences(markdown: string): string[] {
  let fence: string | undefined;
  return markdown.split(/\r?\n/).map((line) => {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length
        && !line.slice(marker[0].length).trim()) fence = undefined;
      return "";
    }
    if (marker) {
      fence = marker[1];
      return "";
    }
    return line;
  });
}

function resolveSkillSourceRoot(filePath: string, knownRoots: ReadonlyMap<string, unknown>): string | undefined {
  const parts = filePath.split("/");
  if (parts[0] !== "skills") return undefined;
  const nestedRoot = parts.length > 3 ? `${parts[0]}/${parts[1]}/${parts[2]}` : undefined;
  if (nestedRoot && knownRoots.has(nestedRoot)) return nestedRoot;
  const directRoot = parts.length > 2 ? `${parts[0]}/${parts[1]}` : undefined;
  return directRoot && knownRoots.has(directRoot) ? directRoot : undefined;
}

function markdownLinks(text: string) {
  const visible = linesOutsideFences(text).join("\n").replace(/(`+)[\s\S]*?\1/g, (code) => code.replace(/[^\n]/g, " "));
  const links: MarkdownLink[] = [];
  const labels = new Set<string>();
  const normalizeLabel = (label: string) => label.trim().replace(/\s+/g, " ").toLowerCase();
  for (const match of visible.matchAll(/!?\[[^\]\n]*\]\(/g)) {
    let index = match.index + match[0].length;
    while (/[ \t]/.test(visible[index] ?? "\n")) index++;
    const start = index;
    let depth = 0;
    if (visible[index] === "<") {
      const end = visible.indexOf(">", index + 1);
      if (end === -1) continue;
      links.push({ target: visible.slice(index + 1, end), offset: match.index });
      continue;
    }
    for (; index < visible.length; index++) {
      const char = visible[index];
      if ((char === ")" || /\s/.test(char)) && depth === 0) break;
      if (char === "(") depth++;
      if (char === ")") depth--;
    }
    links.push({ target: visible.slice(start, index), offset: match.index });
  }
  for (const match of visible.matchAll(/^[ \t]{0,3}\[(?!\^)([^\]\n]+)\]:[ \t]*(?:<([^>\n]+)>|(\S+))/gm)) {
    labels.add(normalizeLabel(match[1]));
    links.push({ target: match[2] ?? match[3], offset: match.index });
  }
  for (const match of visible.matchAll(/\[([^\]\n]+)\]\[([^\]\n]*)\]/g)) {
    const label = match[2] || match[1];
    if (!labels.has(normalizeLabel(label))) links.push({ missingLabel: label, offset: match.index });
  }
  return links.map((link) => ({ ...link, line: visible.slice(0, link.offset).split("\n").length }));
}

function checkSkillReferences(packageRoot: string, packageFiles: Set<string>, skillIds: Skill[], report: Report,
  plannedCopies: ReadonlyMap<string, Buffer> = new Map()) {
  const filesBySkillRoot = new Map<string, string[]>(skillIds.map(({ sourceRoot }) => [sourceRoot, []]));
  for (const file of packageFiles) {
    if (!file.toLowerCase().endsWith(".md")) continue;
    const sourceRoot = resolveSkillSourceRoot(file, filesBySkillRoot);
    if (sourceRoot) filesBySkillRoot.get(sourceRoot)?.push(file);
  }
  for (const { sourceRoot: skillRoot } of skillIds) {
    for (const file of filesBySkillRoot.get(skillRoot) ?? []) {
      const text = (plannedCopies.get(file) ?? readFileSync(resolve(packageRoot, file))).toString("utf8");
      for (const { target, line, missingLabel } of markdownLinks(text)) {
        if (missingLabel) {
          report(`${file}:${line}`, `undefined reference label "${missingLabel}"`);
          continue;
        }
        if (target === undefined || target.startsWith("#") || /^(?:https?:|mailto:|tel:)/i.test(target)) continue;
        let path;
        try { path = decodeURIComponent(target.split(/[?#]/, 1)[0]); } catch { /* Invalid escapes are diagnosed below. */ }
        if (!path || /^[\/\\]|^[a-z][a-z0-9+.-]*:/i.test(path) || /[\\\0<>:"|?*]/.test(path)
          || path.split("/").includes("..") || path.includes("${")) {
          report(`${file}:${line}`, `invalid reference path "${target}"; use a file path inside this skill`);
          continue;
        }
        if (!packageFiles.has(`${skillRoot}/${posix.normalize(path)}`)) {
          report(`${file}:${line}`, `missing reference file "${target}" (relative to the skill root; case-sensitive)`);
        }
      }
    }
  }
}

function validateSharedReferences(packageRoot: string, inspection: Inspection): ReferenceCopy[] {
  const { files, directories, skills, errors } = inspection;
  const skillsById = new Map(skills.map((skill) => [skill.id, skill]));
  const report: Report = (path, message) => { errors.push(`${path}: ${message}`); };
  const sharedReferenceMapFile = "shared-references.json";
  let sharedReferencesBySkill: unknown;
  try {
    if (!files.has(sharedReferenceMapFile)) throw new Error();
    sharedReferencesBySkill = JSON.parse(readFileSync(resolve(packageRoot, sharedReferenceMapFile), "utf8"));
    if (!isMapping(sharedReferencesBySkill)) throw new Error();
  } catch {
    report(sharedReferenceMapFile, "must be a JSON object mapping every skill ID to its shared reference filenames");
    return [];
  }
  if (!isMapping(sharedReferencesBySkill)) return [];
  for (const { id } of skillsById.values()) {
    if (!Object.hasOwn(sharedReferencesBySkill, id)) report(sharedReferenceMapFile, `missing dependency entry for skill "${id}" (use [] for none)`);
  }
  const declaredBySkillId = new Map(Object.entries(sharedReferencesBySkill)
    .map(([id, names]) => [id, new Set<unknown>(Array.isArray(names) ? names : [])]));
  const skillsBySourceRoot = new Map(skills.map((skill) => [skill.sourceRoot, skill]));
  for (const path of files) {
    const sourceRoot = resolveSkillSourceRoot(path, skillsBySourceRoot);
    const skill = sourceRoot ? skillsBySourceRoot.get(sourceRoot) : undefined;
    if (!skill) continue;
    const prefix = `${skill.sourceRoot}/references/`;
    if (!path.startsWith(prefix) || !files.has(`references/${path.slice(prefix.length)}`)) continue;
    if (!declaredBySkillId.get(skill.id)?.has(path.slice(prefix.length))) {
      report(path, "shared copy is not declared in shared-references.json");
    }
  }
  const referenceCopies: ReferenceCopy[] = [];
  for (const [id, names] of Object.entries(sharedReferencesBySkill)) {
    if (!isSkillId(id) || !skillsById.has(id)) {
      report(sharedReferenceMapFile, `unknown or invalid skill ID "${id}"`);
      continue;
    }
    if (!Array.isArray(names)) {
      report(sharedReferenceMapFile, `dependencies for "${id}" must be an array`);
      continue;
    }
    const skillRoot = skillsById.get(id)?.sourceRoot;
    if (!skillRoot) continue;
    const seen = new Set<string>();
    const dependencyNames: unknown[] = names;
    for (const name of dependencyNames) {
      if (typeof name !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(name)) {
        report(sharedReferenceMapFile, `invalid shared reference path ${JSON.stringify(name)}; use a flat lowercase .md filename`);
        continue;
      }
      if (seen.has(name)) {
        report(sharedReferenceMapFile, `duplicate shared reference "${name}" for "${id}"`);
        continue;
      }
      seen.add(name);
      const source = `references/${name}`;
      const directory = `${skillRoot}/references`;
      const target = `${directory}/${name}`;
      if (!files.has(source)) {
        report(source, "missing canonical shared reference");
        continue;
      }
      if (files.has(directory) || directories.has(target)) {
        report(target, "invalid shared reference destination; expected an ordinary file under references/");
        continue;
      }
      referenceCopies.push({ source, target, bytes: readFileSync(resolve(packageRoot, source)) });
    }
  }
  return referenceCopies;
}

const skippedRootEntries = new Set([".git", "node_modules"]);

function validateSkillFrontmatter(packageRoot: string, skill: Skill, report: Report): void {
  const file = skill.entrypoint;
  const id = skill.id;
  const text = readFileSync(resolve(packageRoot, file), "utf8");
  const frontmatterMatch = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  let frontmatterData: unknown;
  try {
    if (!frontmatterMatch) throw new Error();
    frontmatterData = Bun.YAML.parse(frontmatterMatch[1]);
    if (!isMapping(frontmatterData)) throw new Error();
  } catch {
    report(file, "frontmatter must be a YAML mapping between --- delimiters");
    return;
  }
  if (!isMapping(frontmatterData)) return;
  for (const field of ["name", "description"]) {
    if (typeof frontmatterData[field] !== "string" || !frontmatterData[field].trim()) report(file, `${field} must be a non-empty string`);
  }
  if (typeof frontmatterData.name === "string") {
    if (!isSkillId(frontmatterData.name)) report(file, "name must use 1–64 lowercase ASCII letters, digits, and single separating hyphens");
    if (frontmatterData.name !== id) report(file, `name must match directory "${id}"`);
  }
  if (typeof frontmatterData.description === "string" && [...frontmatterData.description].length > 1024) {
    report(file, "description must be 1–1024 characters");
  }
  for (const field of ["license", "compatibility", "allowed-tools"]) {
    if (Object.hasOwn(frontmatterData, field) && typeof frontmatterData[field] !== "string") report(file, `${field} must be a string`);
  }
  if (typeof frontmatterData.compatibility === "string" && [...frontmatterData.compatibility].length > 500) {
    report(file, "compatibility must be at most 500 characters");
  }
  if (Object.hasOwn(frontmatterData, "metadata") && (!isMapping(frontmatterData.metadata)
    || Object.values(frontmatterData.metadata).some((value) => typeof value !== "string"))) {
    report(file, "metadata must be a string-to-string mapping");
  }
  for (const field of Object.keys(frontmatterData)) {
    if (!standardFields.has(field)) report(file, `unsupported frontmatter field "${field}"; use an optional adapter`);
  }
}

function inspectSkillPackage(packageRoot: string): Inspection {
  const errors: string[] = [];
  const report: Report = (path, message) => { errors.push(`${path}: ${message}`); };
  const walked = walkOrdinaryTree(packageRoot, { skipNames: skippedRootEntries });
  if (!walked.validRoot) {
    report(".", "package root must be an existing directory, not a link");
    return { errors, skills: [], files: new Set(), directories: new Set(), validRoot: false };
  }

  for (const issue of walked.issues) {
    report(issue.path, issue.message);
  }

  const files = new Set(walked.files);
  const directories = new Set(walked.directories);

  for (const local of walked.files) {
    if (local.startsWith("skills/")) continue;
    const filename = local.slice(local.lastIndexOf("/") + 1);
    if (filename.toLowerCase() === "skill.md") {
      report(local, "invalid skill path; expected skills/<skill-id>/SKILL.md or skills/<category>/<skill-id>/SKILL.md (case-sensitive)");
    }
  }

  const collection = discoverSkillCollection(packageRoot);
  for (const issue of collection.issues) {
    report(issue.path, issue.message);
  }

  const skills: Skill[] = collection.skills.map(({ id, sourceRoot, entrypoint }) => ({ id, sourceRoot, entrypoint }));
  for (const skill of skills) {
    validateSkillFrontmatter(packageRoot, skill, report);
  }

  return { errors, skills, files, directories, validRoot: true };
}

function parseArguments(args: string[]) {
  try {
    const { values, positionals, tokens } = parseArgs({
      args, strict: true, allowPositionals: true, tokens: true,
      options: { help: { type: "boolean" } },
    });
    if (values.help && args.length === 1) return "help";
    const [action, location, ...extra] = positionals;
    if (values.help || (action !== "check" && action !== "materialize") || extra.length
      || location?.startsWith("-") || tokens.some((token) => token.kind === "option-terminator")) return undefined;
    return { action, packageRoot: resolve(location ?? defaultPackageRoot) };
  } catch {
    return undefined;
  }
}

export function runSkillPackage(args: string[], output: Output = console): number {
  const options = parseArguments(args);
  if (options === "help") {
    output.log(usage);
    return 0;
  }
  if (!options) {
    output.error(usage);
    return 2;
  }
  const { action, packageRoot } = options;
  const inspection = inspectSkillPackage(packageRoot);
  const referenceCopies = inspection.validRoot ? validateSharedReferences(packageRoot, inspection) : [];
  // Validate the complete proposed filesystem, including canonical bytes that
  // replace stale copies, before touching any generated destination.
  const plannedCopies = action === "materialize" ? new Map(referenceCopies.map(({ target, bytes }) => [target, bytes])) : new Map<string, Buffer>();
  const proposedFiles = new Set([...inspection.files, ...plannedCopies.keys()]);
  checkSkillReferences(packageRoot, proposedFiles, inspection.skills,
    (path, message) => inspection.errors.push(`${path}: ${message}`), plannedCopies);
  const pendingCopies = action === "materialize" && !inspection.errors.length
    ? referenceCopies.filter(({ target, bytes }) => !inspection.files.has(target) || !bytes.equals(readFileSync(resolve(packageRoot, target))))
    : [];
  let materialized = 0;
  if (action === "materialize" && !inspection.errors.length) {
    for (const { target, bytes } of pendingCopies) {
      mkdirSync(dirname(resolve(packageRoot, target)), { recursive: true });
      writeFileSync(resolve(packageRoot, target), bytes);
      materialized++;
    }
    output.log(`MATERIALIZED ${materialized} shared reference ${materialized === 1 ? "copy" : "copies"}.`);
  }
  if (action === "check") {
    for (const { target, bytes } of referenceCopies) {
      if (!inspection.files.has(target)) {
        inspection.errors.push(`${target}: missing shared copy; run the materialize command`);
      } else if (!bytes.equals(readFileSync(resolve(packageRoot, target)))) {
        inspection.errors.push(`${target}: stale shared copy; run the materialize command`);
      }
    }
  }
  if (inspection.errors.length) {
    const errors = [...new Set(inspection.errors)].sort();
    output.error(`FAIL CStacked package (${errors.length} errors)\n${errors.join("\n")}`);
    return 1;
  }
  output.log(`PASS CStacked package: ${inspection.skills.length} skill(s), ${referenceCopies.length} shared reference copies checked.`);
  return 0;
}

if (import.meta.main) {
  try {
    process.exitCode = runSkillPackage(process.argv.slice(2));
  } catch (error) {
    const detail = isMapping(error) && typeof error.code === "string" ? error.code : error instanceof Error ? error.message : String(error);
    console.error(`FAIL CStacked package: filesystem or input error (${detail})`);
    process.exitCode = 1;
  }
}
