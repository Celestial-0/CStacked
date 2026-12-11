import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, join, relative } from "node:path";
import { tmpdir } from "node:os";
import { assertCStackedCollection, listOrdinaryFiles, skillEntriesFromFiles, verifyCStackedEntries } from "../../cli/core/inventory/index.ts";
import { assertValidCliBundle, buildCliBundle } from "../build-cli.ts";
import { isMapping } from "../skill-package.ts";
import { EXPECTED_BIN_NAME, EXPECTED_BIN_PATH, EXPECTED_NODE_ENGINE, EXPECTED_SPLIT_LICENSE, NPM_PACKAGE_NAME, NPM_REGISTRY, PUBLISHER_REPOSITORY } from "./contract.ts";
import { ensure, run } from "./process.ts";

export type ArchiveVerificationMode = "workspace" | "handoff";

export interface ArchiveVerificationOptions {
  readonly mode?: ArchiveVerificationMode;
}

export type ValidatedPackageManifest = Record<string, unknown> & {
  name: typeof NPM_PACKAGE_NAME;
  version: string;
  private: false;
  license: typeof EXPECTED_SPLIT_LICENSE;
  engines: { node: typeof EXPECTED_NODE_ENGINE };
  bin: { cstacked: typeof EXPECTED_BIN_PATH };
};

type NpmManifest = ValidatedPackageManifest & { files: string[] };

export interface NpmInventoryOptions {
  readonly requireBuiltCli?: boolean;
}

const stableVersion = /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)$/;
const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every((item: unknown) => typeof item === "string");
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const integrity = (bytes: Buffer) => `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
const artifactManifestFilename = "artifact-manifest.json";

export function assertPackageManifest(manifest: unknown): asserts manifest is ValidatedPackageManifest {
  ensure(isMapping(manifest), "package manifest must be a JSON object");
  ensure(manifest.name === NPM_PACKAGE_NAME, `package name must be ${NPM_PACKAGE_NAME}`);
  ensure(
    typeof manifest.version === "string"
      && manifest.version.trim() === manifest.version
      && manifest.version.length <= 256
      && stableVersion.test(manifest.version)
      && manifest.version.split(".").every((part) => Number.isSafeInteger(Number(part))),
    "package version must be canonical stable SemVer",
  );
  ensure(manifest.private === false, "private packages cannot be released");
  ensure(manifest.license === EXPECTED_SPLIT_LICENSE, `package license must be split SPDX ${EXPECTED_SPLIT_LICENSE}`);
  ensure(
    isMapping(manifest.engines) && manifest.engines.node === EXPECTED_NODE_ENGINE,
    `package engines.node must be ${EXPECTED_NODE_ENGINE}`,
  );
  ensure(
    isMapping(manifest.bin)
      && Object.keys(manifest.bin).length === 1
      && manifest.bin[EXPECTED_BIN_NAME] === EXPECTED_BIN_PATH,
    `package bin must expose only "${EXPECTED_BIN_NAME}": "${EXPECTED_BIN_PATH}"`,
  );
  ensure(isMapping(manifest.publishConfig) && manifest.publishConfig.access === "public", "publishConfig.access must explicitly be public");
  ensure(
    manifest.publishConfig.registry === NPM_REGISTRY || manifest.publishConfig.registry === `${NPM_REGISTRY}/`,
    `publishConfig.registry must be ${NPM_REGISTRY}`,
  );
  ensure(
    isMapping(manifest.repository) && manifest.repository.url === `git+https://github.com/${PUBLISHER_REPOSITORY}.git`,
    "package repository identity does not match the publisher",
  );
  for (const field of ["dependencies", "optionalDependencies", "peerDependencies"] as const) {
    const dependencies = manifest[field];
    ensure(
      dependencies == null || (isMapping(dependencies) && Object.keys(dependencies).length === 0),
      `published package must not declare runtime ${field}`,
    );
  }
}

export function expectedNpmInventory(packageRoot: string, options: NpmInventoryOptions = {}) {
  const requireBuiltCli = options.requireBuiltCli ?? false;
  const manifest: unknown = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8"));
  assertPackageManifest(manifest);
  ensure(isStringArray(manifest.files) && manifest.files.length > 0, "explicit ordinary-file npm allowlist is required");
  ensure(manifest.files.includes(EXPECTED_BIN_PATH), `public allowlist must include built CLI executable ${EXPECTED_BIN_PATH}`);

  const resourcePaths = [
    ...listOrdinaryFiles(join(packageRoot, "skills")).map((path) => `skills/${path}`),
    ...listOrdinaryFiles(join(packageRoot, "adapters")).map((path) => `adapters/${path}`),
  ].sort();

  for (const path of manifest.files) {
    ensure(
      (path === EXPECTED_BIN_PATH || /^(?:README\.md|LICENSE(?:\.md)?|NOTICE(?:\.md)?|(?:skills|adapters)\/[a-zA-Z0-9./-]+)$/.test(path))
        && !path.split("/").some((part) => ["", ".", ".."].includes(part)),
      `invalid public allowlist entry: ${path}`,
    );
    if (path === EXPECTED_BIN_PATH) {
      let entry: ReturnType<typeof lstatSync> | null = null;
      try {
        entry = lstatSync(join(packageRoot, path));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
      if (entry === null) {
        ensure(!requireBuiltCli, `built CLI artifact is missing: ${path}`);
      } else {
        ensure(entry.isFile() && !entry.isSymbolicLink(), `allowlist must contain ordinary files: ${path}`);
      }
      continue;
    }
    const entry = lstatSync(join(packageRoot, path));
    ensure(entry.isFile() && !entry.isSymbolicLink(), `allowlist must contain ordinary files: ${path}`);
  }

  const files = ["package.json", ...manifest.files].sort();
  ensure(new Set(files).size === files.length, "duplicate public allowlist entry");
  const trackedFiles = files.filter((path) => path !== EXPECTED_BIN_PATH);
  const generatedFiles = files.filter((path) => path === EXPECTED_BIN_PATH);
  const allowedResources = files.filter((path) => /^(skills|adapters)\//.test(path));
  ensure(JSON.stringify(allowedResources) === JSON.stringify(resourcePaths), "allowlist must cover all skill and adapter resources exactly");

  const discoveredSkills = assertCStackedCollection(packageRoot);
  const entries = skillEntriesFromFiles(files);
  const catalogIssues = verifyCStackedEntries(entries);
  ensure(
    catalogIssues.length === 0 && entries.length === discoveredSkills.length,
    `public package must contain the canonical CStacked collection:\n${catalogIssues.map((issue) => `${issue.path}: ${issue.message}`).join("\n")}`,
  );
  const skills = entries.map(({ id }) => id).sort();
  const checkedManifest: NpmManifest = { ...manifest, files: manifest.files };
  return { manifest: checkedManifest, files, trackedFiles, generatedFiles, skills, entries };
}

export function tarExecutable(): string {
  if (process.platform === "win32") {
    const systemRoot = process.env.SystemRoot ?? process.env.WINDIR ?? "C:\\Windows";
    const systemTar = join(systemRoot, "System32", "tar.exe");
    if (existsSync(systemTar)) return systemTar;
  }
  return "tar";
}

function assertNpmArchiveWithInventory(packageRoot: string, archive: string, inventory: ReturnType<typeof expectedNpmInventory>, mode: ArchiveVerificationMode) {
  const { manifest, files, trackedFiles, generatedFiles, skills, entries } = inventory;
  const archiveInfo = lstatSync(archive);
  ensure(archiveInfo.isFile() && !archiveInfo.isSymbolicLink(), "archive must be an ordinary file");
  const tar = tarExecutable();
  const names = run(tar, ["-tf", archive], packageRoot).trim().split(/\r?\n/).sort();
  ensure(JSON.stringify(names) === JSON.stringify(files.map((path) => `package/${path}`)), "actual tar archive differs from the exact public inventory");
  const types = run(tar, ["-tvf", archive], packageRoot).trim().split(/\r?\n/);
  ensure(types.length === files.length && types.every((line) => line.startsWith("-")), "archive contains a link or non-file entry");

  const extractDir = mkdtempSync(join(tmpdir(), "cstacked-archive-inspect-"));
  try {
    run(tar, ["-xzf", archive, "-C", extractDir], packageRoot);
    const extractedRoot = join(extractDir, "package");
    const packedManifest: unknown = JSON.parse(readFileSync(join(extractedRoot, "package.json"), "utf8"));
    assertPackageManifest(packedManifest);
    ensure(packedManifest.version === manifest.version, "packed version differs from release source");

    for (const path of trackedFiles) {
      const extractedFile = join(extractedRoot, path);
      const info = lstatSync(extractedFile);
      ensure(info.isFile() && !info.isSymbolicLink(), `extracted archive entry must be an ordinary file: ${path}`);
      ensure(readFileSync(extractedFile).equals(readFileSync(join(packageRoot, path))), `archive tracked file differs from source: ${path}`);
    }

    for (const path of generatedFiles) {
      const extractedFile = join(extractedRoot, path);
      const info = lstatSync(extractedFile);
      ensure(info.isFile() && !info.isSymbolicLink(), `extracted CLI artifact must be an ordinary file: ${path}`);
      const archiveBytes = readFileSync(extractedFile);
      assertValidCliBundle(archiveBytes.toString("utf8"));
      if (mode === "workspace") {
        ensure(archiveBytes.equals(readFileSync(join(packageRoot, path))), `archive generated CLI artifact differs from built output: ${path}`);
      }
    }
  } finally {
    rmSync(extractDir, { recursive: true, force: true });
  }

  const bytes = readFileSync(archive);
  return { manifest, files, trackedFiles, generatedFiles, skills, entries, sha256: sha256(bytes), integrity: integrity(bytes) };
}

export function assertNpmArchive(packageRoot: string, archive: string, options: ArchiveVerificationOptions = {}) {
  const mode = options.mode ?? "workspace";
  return assertNpmArchiveWithInventory(packageRoot, archive, expectedNpmInventory(packageRoot, { requireBuiltCli: mode === "workspace" }), mode);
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

export async function packNpmArtifact(packageRoot: string, directory: string) {
  await buildCliBundle({ packageRoot });
  const inventory = expectedNpmInventory(packageRoot, { requireBuiltCli: true });
  const { manifest, files } = inventory;
  mkdirSync(directory, { recursive: true });
  ensure(readdirSync(directory).length === 0, "pack destination must start empty");
  const args = ["pack", "--json", "--ignore-scripts", `--registry=${NPM_REGISTRY}`, "--pack-destination", directory];
  const packed = npmPackReport(run("npm", args, packageRoot));
  ensure(JSON.stringify(packed.files) === JSON.stringify(files), "npm pack report differs from the exact public inventory");
  const filename = packed.filename;
  ensure(filename === `${NPM_PACKAGE_NAME}-${manifest.version}.tgz` && basename(filename) === filename, "unexpected packed archive name");
  const archive = join(directory, filename);
  const checked = assertNpmArchiveWithInventory(packageRoot, archive, inventory, "workspace");
  ensure(packed.integrity === checked.integrity, "npm integrity differs from actual archive bytes");
  const receipt = {
    package: manifest.name,
    name: manifest.name,
    version: manifest.version,
    archive,
    sha256: checked.sha256,
    integrity: checked.integrity,
    files,
    skills: checked.skills,
  };
  writeFileSync(join(directory, artifactManifestFilename), `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx" });
  console.log(`PASS packed ${manifest.name}@${manifest.version}: ${files.length} files, SHA-256 ${checked.sha256}.`);
  return receipt;
}

export function checkNpmArtifact(packageRoot: string, directory: string, options: ArchiveVerificationOptions = {}) {
  const mode = options.mode ?? "workspace";
  const receipt: unknown = JSON.parse(readFileSync(join(directory, artifactManifestFilename), "utf8"));
  ensure(isMapping(receipt), "artifact manifest must be a JSON object");
  const inventory = expectedNpmInventory(packageRoot, { requireBuiltCli: mode === "workspace" });
  const { manifest, files } = inventory;
  const archive = join(directory, `${NPM_PACKAGE_NAME}-${manifest.version}.tgz`);
  ensure(
    typeof receipt.archive === "string" && isAbsolute(receipt.archive) && relative(directory, receipt.archive) === basename(archive),
    "artifact manifest archive must name its exact local tarball",
  );
  ensure(
    receipt.package === manifest.name && receipt.name === manifest.name && receipt.version === manifest.version
      && JSON.stringify(receipt.files) === JSON.stringify(files),
    "artifact manifest identity/inventory differs from source",
  );
  const checked = assertNpmArchiveWithInventory(packageRoot, archive, inventory, mode);
  ensure(checked.sha256 === receipt.sha256 && checked.integrity === receipt.integrity, "artifact digest mismatch");
  ensure(isStringArray(receipt.skills) && JSON.stringify(receipt.skills.toSorted()) === JSON.stringify(checked.skills), "artifact manifest skill inventory differs");
  return { ...checked, archive };
}
