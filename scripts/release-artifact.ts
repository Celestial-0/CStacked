import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, join, relative } from "node:path";
import { tmpdir } from "node:os";
import { installedSkillPath, skillEntriesFromFiles } from "./skill-layout.ts";
import { runSkillPackage } from "./skill-package.ts";

const ensure: (condition: unknown, message: string) => asserts condition = (condition, message) => { if (!condition) throw new Error(message); };
const isMapping = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every((item: unknown) => typeof item === "string");
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const integrity = (bytes: Buffer) => `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
const artifactManifestFilename = "artifact-manifest.json";
type NpmManifest = Record<string, unknown> & { name: string; version: string; files: string[] };

function run(executable: string, args: string[], cwd: string) {
  const result = spawnSync(executable, args, { cwd, encoding: "utf8", timeout: 120000,
    env: { ...process.env, CI: "1", NO_COLOR: "1", DISABLE_TELEMETRY: "1", DO_NOT_TRACK: "1", NPM_CONFIG_IGNORE_SCRIPTS: "true" } });
  if (result.error) throw result.error;
  ensure(result.status === 0, `${executable} failed (${result.status}): ${result.stderr || result.stdout}`);
  return result.stdout;
}

function listRelativeFiles(directory: string, prefix = ""): string[] {
  return readdirSync(join(directory, prefix), { withFileTypes: true }).flatMap((entry) => {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    ensure(!entry.isSymbolicLink(), `linked artifact resource: ${path}`);
    if (entry.isDirectory()) return listRelativeFiles(directory, path);
    ensure(entry.isFile(), `non-file artifact resource: ${path}`);
    return [path];
  }).sort();
}

export function expectedNpmInventory(packageRoot: string) {
  const manifest: unknown = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8"));
  ensure(isMapping(manifest), "package manifest must be a JSON object");
  ensure(typeof manifest.name === "string" && typeof manifest.version === "string", "package name and version must be strings");
  ensure(isStringArray(manifest.files) && manifest.files.length > 0, "explicit ordinary-file npm allowlist is required");
  const resourcePaths = [...listRelativeFiles(join(packageRoot, "skills")).map((path) => `skills/${path}`),
    ...listRelativeFiles(join(packageRoot, "adapters")).map((path) => `adapters/${path}`)].sort();
  for (const path of manifest.files) {
    ensure(typeof path === "string" && /^(?:README\.md|LICENSE(?:\.md)?|NOTICE(?:\.md)?|(?:skills|adapters)\/[a-zA-Z0-9./-]+)$/.test(path)
      && !path.split("/").some((part) => ["", ".", ".."].includes(part)), `invalid public allowlist entry: ${path}`);
    const entry = lstatSync(join(packageRoot, path));
    ensure(entry.isFile() && !entry.isSymbolicLink(), `allowlist must contain ordinary files: ${path}`);
  }
  const files = ["package.json", ...manifest.files].sort();
  ensure(new Set(files).size === files.length, "duplicate public allowlist entry");
  const allowedResources = files.filter((path) => /^(skills|adapters)\//.test(path));
  ensure(JSON.stringify(allowedResources) === JSON.stringify(resourcePaths), "allowlist must cover all skill and adapter resources exactly");
  const entries = skillEntriesFromFiles(files);
  const skills = entries.map(({ id }) => id).sort();
  ensure(skills.length === 34 && new Set(skills).size === skills.length, "public package must contain all 34 unique skills");
  for (const field of ["dependencies", "optionalDependencies", "peerDependencies"]) {
    const dependencies = manifest[field];
    ensure(dependencies == null || (isMapping(dependencies) && Object.keys(dependencies).length === 0), `data package must not install ${field}`);
  }
  const checkedManifest: NpmManifest = { ...manifest, name: manifest.name, version: manifest.version, files: manifest.files };
  return { manifest: checkedManifest, files, skills, entries };
}

function assertNpmArchiveWithInventory(packageRoot: string, archive: string, inventory: ReturnType<typeof expectedNpmInventory>) {
  const { manifest, files, skills } = inventory;
  const archiveInfo = lstatSync(archive);
  ensure(archiveInfo.isFile() && !archiveInfo.isSymbolicLink(), "archive must be an ordinary file");
  const names = run("tar", ["-tf", archive], packageRoot).trim().split(/\r?\n/).sort();
  ensure(JSON.stringify(names) === JSON.stringify(files.map((path) => `package/${path}`)), "actual tar archive differs from the exact public inventory");
  const types = run("tar", ["-tvf", archive], packageRoot).trim().split(/\r?\n/);
  ensure(types.length === files.length && types.every((line) => line.startsWith("-")), "archive contains a link or non-file entry");
  const bytes = readFileSync(archive);
  return { manifest, files, skills, sha256: sha256(bytes), integrity: integrity(bytes) };
}

export function assertNpmArchive(packageRoot: string, archive: string) {
  return assertNpmArchiveWithInventory(packageRoot, archive, expectedNpmInventory(packageRoot));
}

function npmPackReport(text: string) {
  const reports: unknown = JSON.parse(text);
  ensure(Array.isArray(reports) && reports.length === 1, "npm pack must report exactly one archive");
  const report: unknown = reports[0];
  ensure(isMapping(report) && typeof report.filename === "string" && typeof report.integrity === "string" && Array.isArray(report.files), "invalid npm pack report");
  const files = report.files.map((entry: unknown) => {
    ensure(isMapping(entry) && typeof entry.path === "string", "invalid npm pack file entry");
    return entry.path;
  }).sort();
  return { filename: report.filename, integrity: report.integrity, files };
}

export function packNpmArtifact(packageRoot: string, directory: string) {
  const inventory = expectedNpmInventory(packageRoot);
  const { manifest, files } = inventory;
  mkdirSync(directory, { recursive: true });
  ensure(readdirSync(directory).length === 0, "pack destination must start empty");
  const args = ["pack", "--json", "--ignore-scripts", "--registry=https://registry.npmjs.org", "--pack-destination", directory];
  const packed = npmPackReport(run("npm", args, packageRoot));
  ensure(JSON.stringify(packed.files) === JSON.stringify(files), "npm pack report differs from the exact public inventory");
  const filename = packed.filename;
  ensure(filename === `cstacked-${manifest.version}.tgz` && basename(filename) === filename, "unexpected packed archive name");
  const archive = join(directory, filename);
  const checked = assertNpmArchiveWithInventory(packageRoot, archive, inventory);
  ensure(packed.integrity === checked.integrity, "npm integrity differs from actual archive bytes");
  const receipt = { package: manifest.name, name: manifest.name, version: manifest.version, archive,
    sha256: checked.sha256, integrity: checked.integrity, files, skills: checked.skills };
  writeFileSync(join(directory, artifactManifestFilename), `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx" });
  console.log(`PASS packed ${manifest.name}@${manifest.version}: ${files.length} files, SHA-256 ${checked.sha256}.`);
  return receipt;
}

export function checkNpmArtifact(packageRoot: string, directory: string) {
  const receipt: unknown = JSON.parse(readFileSync(join(directory, artifactManifestFilename), "utf8"));
  ensure(isMapping(receipt), "artifact manifest must be a JSON object");
  const inventory = expectedNpmInventory(packageRoot);
  const { manifest, files, entries } = inventory;
  const archive = join(directory, `cstacked-${manifest.version}.tgz`);
  ensure(typeof receipt.archive === "string" && isAbsolute(receipt.archive)
    && relative(directory, receipt.archive) === basename(archive), "artifact manifest archive must name its exact local tarball");
  ensure(receipt.package === manifest.name && receipt.name === manifest.name && receipt.version === manifest.version
    && JSON.stringify(receipt.files) === JSON.stringify(files), "artifact manifest identity/inventory differs from source");
  const checked = assertNpmArchiveWithInventory(packageRoot, archive, inventory);
  ensure(checked.sha256 === receipt.sha256 && checked.integrity === receipt.integrity, "artifact digest mismatch");
  ensure(isStringArray(receipt.skills) && JSON.stringify(receipt.skills.slice().sort()) === JSON.stringify(checked.skills), "artifact manifest skill inventory differs");
  return { ...checked, archive, entries };
}

function skillList(text: string): Record<string, unknown>[] {
  const value: unknown = JSON.parse(text);
  ensure(Array.isArray(value), "skills CLI list must be an array of objects");
  return value.map((entry: unknown) => {
    ensure(isMapping(entry), "skills CLI list must be an array of objects");
    return entry;
  });
}

export function verifyNpmArtifact(packageRoot: string, directory: string) {
  const checked = checkNpmArtifact(packageRoot, directory);
  const temporaryRoot = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Temp", "opencode") : tmpdir();
  const consumer = mkdtempSync(join(temporaryRoot, "cstacked-release-consumer-"));
  try {
    writeFileSync(join(consumer, "package.json"), '{"name":"cstacked-release-consumer","version":"0.0.0","private":true}\n');
    run("npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--no-package-lock", checked.archive], consumer);
    const installedPackage = join(consumer, "node_modules", "cstacked");
    ensure(JSON.stringify(listRelativeFiles(installedPackage)) === JSON.stringify(checked.files), "installed npm inventory differs from the archive");
    const expectedBytes = new Map(checked.files.map((path) => [path, readFileSync(join(packageRoot, path))]));
    for (const [path, bytes] of expectedBytes) ensure(readFileSync(join(installedPackage, path)).equals(bytes), `installed package contents differ: ${path}`);
    ensure(!existsSync(join(consumer, ".agents")), "npm installation unexpectedly installed agent skills");
    const skills = (args: string[]) => run("npx", ["--yes", "--ignore-scripts", "skills@1.10.1", ...args], consumer);
    ensure(skills(["--version"]).trim() === "1.10.1", "skills CLI version mismatch");
    ensure(skillList(skills(["list", "--agent", "codex", "--json"])).length === 0, "consumer must start with no installed skills");
    const discovery = skills(["add", installedPackage, "--list", "--bypass-audit"]).replace(/\x1b\[[0-9;]*m/g, "");
    ensure(/Found 34 skills/.test(discovery), "skills CLI did not discover all 34 skills");
    for (const id of checked.skills) ensure(new RegExp(`(?:^|\\s)${id}(?:\\s|$)`).test(discovery), `skill discovery missing ${id}`);
    skills(["add", installedPackage, "--skill", "*", "--agent", "codex", "--yes", "--copy", "--bypass-audit"]);
    const installed = skillList(skills(["list", "--agent", "codex", "--json"]));
    ensure(JSON.stringify(installed.map((skill) => skill.name).sort()) === JSON.stringify(checked.skills), "skills CLI installed a different collection");
    for (const skill of installed) {
      const hostAgentsValid = skill.agents == null || (Array.isArray(skill.agents)
        && (skill.agents.length === 0 || skill.agents.includes("Codex")));
      ensure(typeof skill.name === "string" && typeof skill.path === "string" && skill.scope === "project" && hostAgentsValid
        && relative(join(consumer, ".agents", "skills"), skill.path).replaceAll("\\", "/") === skill.name, "skill installation scope mismatch");
    }
    // These copies must remain self-contained after removing their actual npm source.
    rmSync(join(consumer, "node_modules"), { recursive: true });
    const installedRoot = join(consumer, ".agents");
    const expectedSkills = checked.files.filter((path) => path.startsWith("skills/")).map((path) => installedSkillPath(path, checked.entries)).sort();
    ensure(JSON.stringify(listRelativeFiles(join(installedRoot, "skills")).map((path) => `skills/${path}`).sort()) === JSON.stringify(expectedSkills), "copied skill inventory differs");
    for (const sourcePath of checked.files.filter((path) => path.startsWith("skills/"))) {
      const installedPath = installedSkillPath(sourcePath, checked.entries);
      const bytes = expectedBytes.get(sourcePath);
      ensure(bytes && readFileSync(join(installedRoot, installedPath)).equals(bytes), `copied skill bytes differ: ${sourcePath}`);
    }
    // Validate installed Markdown links without bringing canonical references
    // from the checkout into the consumer. Each skill must carry its own files.
    writeFileSync(join(installedRoot, "shared-references.json"),
      `${JSON.stringify(Object.fromEntries(checked.skills.map((id) => [id, []])), null, 2)}\n`);
    ensure(runSkillPackage(["check", installedRoot]) === 0, "copied skill references failed validation");
    ensure(sha256(readFileSync(checked.archive)) === checked.sha256, "archive bytes changed during smoke test");
    console.log(`PASS verified ${checked.manifest.name}@${checked.manifest.version}: exact inventory/digest and all 34 self-contained skills via skills@1.10.1.`);
  } finally {
    rmSync(consumer, { recursive: true, force: true });
  }
}
