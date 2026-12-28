import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { CANONICAL_CSTACKED_SKILLS } from "../cli/core/inventory/index.ts";
import { CLI_BUNDLE_RELATIVE_PATH } from "../scripts/build-cli.ts";
import {
  assertRelease,
  assertReleaseManifest,
  assertReleaseReceipt,
  parseReleaseArgs,
} from "../scripts/release.ts";
import {
  NPM_PACKAGE_NAME as npmPackageName,
  NPM_REGISTRY as npmRegistry,
  PUBLISHER_REPOSITORY as publisherRepository,
  EXPECTED_BIN_NAME,
  EXPECTED_BIN_PATH,
  EXPECTED_NODE_ENGINE,
  EXPECTED_SPLIT_LICENSE,
  PINNED_SKILLS_VERSION,
  PINNED_BUN_VERSION,
  PINNED_MINIMUM_NODE_VERSION,
  PINNED_NODE_VERSION,
  PINNED_NPM_VERSION,
} from "../scripts/release/contract.ts";
import {
  assertNpmArchive,
  assertPackageManifest,
  checkNpmArtifact,
  expectedNpmInventory,
  packNpmArtifact,
  tarExecutable,
} from "../scripts/release/archive.ts";
import { verifyNpmArtifact } from "../scripts/release/consumer.ts";
import { cleanSubprocessEnv } from "./helpers/cli-workspace.ts";

const repoRoot = dirname(import.meta.dirname);

const sourceSha = "a".repeat(40);
const validSyntheticCliSource = [
  "#!/usr/bin/env node",
  'import { join } from "node:path";',
  'console.log(join("cstacked", "0.0.2"));',
  "",
].join("\n");

const syntheticFiles = [
  "LICENSE.md",
  "NOTICE.md",
  "README.md",
  "adapters/README.md",
  "adapters/claude-code/merge-pr.frontmatter.yaml",
  CLI_BUNDLE_RELATIVE_PATH,
  ...CANONICAL_CSTACKED_SKILLS.map((skill) => skill.entrypoint),
];

function createValidManifest(overrides: Record<string, unknown> = {}) {
  return {
    name: npmPackageName as string,
    version: "0.0.2",
    private: false,
    license: EXPECTED_SPLIT_LICENSE as string,
    engines: { node: EXPECTED_NODE_ENGINE as string },
    bin: { cstacked: EXPECTED_BIN_PATH as string },
    publishConfig: { access: "public", registry: `${npmRegistry}/` },
    repository: { type: "git", url: `git+https://github.com/${publisherRepository}.git` },
    files: [...syntheticFiles],
    ...overrides,
  };
}

function createReleaseCandidate() {
  return structuredClone({
    eventName: "push",
    event: {
      repository: { full_name: publisherRepository as string, private: false },
      ref: "refs/tags/v0.0.2",
      before: "0".repeat(40),
      after: sourceSha,
      created: true,
      deleted: false,
      forced: false,
    },
    manifest: createValidManifest(),
    sha: sourceSha,
    head: sourceSha,
    tagCommit: sourceSha,
    tagMessage: "Release v0.0.2\n\nCSTACKED-PRIVATE-TRIALS: PASS\nCSTACKED-BLIND-GRADING: PASS\n",
    tagVerified: true,
    onMain: true,
    repo: publisherRepository as string,
    ref: "refs/tags/v0.0.2",
    workflowRef: `${publisherRepository}/.github/workflows/release.yml@refs/tags/v0.0.2`,
  });
}

type ReleaseCandidate = ReturnType<typeof createReleaseCandidate>;

function writeFixture(directory: string, relativePath: string, contents: string): void {
  const fullPath = join(directory, relativePath);
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, contents, "utf8");
}

function createSyntheticCollection(root: string, options: { includeBuiltCli?: boolean } = {}): void {
  const includeBuiltCli = options.includeBuiltCli ?? true;
  writeFixture(root, "package.json", `${JSON.stringify(createValidManifest(), null, 2)}\n`);
  for (const file of syntheticFiles) {
    if (file === CLI_BUNDLE_RELATIVE_PATH) {
      if (includeBuiltCli) {
        writeFixture(root, file, validSyntheticCliSource);
      }
      continue;
    }
    writeFixture(root, file, `Synthetic fixture for ${file}.\n`);
  }
}

const sandboxes: string[] = [];
let sharedSyntheticRoot = "";

beforeAll(() => {
  sharedSyntheticRoot = mkdtempSync(join(tmpdir(), "cstacked-synthetic-collection-"));
  createSyntheticCollection(sharedSyntheticRoot, { includeBuiltCli: true });
});

afterAll(() => {
  if (sharedSyntheticRoot) {
    rmSync(sharedSyntheticRoot, { recursive: true, force: true });
  }
});

afterEach(() => {
  for (const directory of sandboxes.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function syntheticRootWithManifest(overrides: Record<string, unknown>): string {
  const root = mkdtempSync(join(tmpdir(), "cstacked-synthetic-manifest-"));
  sandboxes.push(root);
  createSyntheticCollection(root);
  writeFixture(root, "package.json", `${JSON.stringify(createValidManifest(overrides), null, 2)}\n`);
  return root;
}

test("shared release contract defines canonical metadata and accepts a valid synthetic collection", () => {
  expect(EXPECTED_SPLIT_LICENSE).toBe("(MIT AND CC-BY-4.0)");
  expect(EXPECTED_NODE_ENGINE).toBe(">=24.24.0");
  expect(EXPECTED_BIN_NAME).toBe("cstacked");
  expect(EXPECTED_BIN_PATH).toBe("dist/cstacked.mjs");
  expect([PINNED_NODE_VERSION, PINNED_MINIMUM_NODE_VERSION, PINNED_NPM_VERSION, PINNED_BUN_VERSION, PINNED_SKILLS_VERSION])
    .toEqual(["26.15.0", "24.24.0", "11.21.3", "1.5.0", "1.10.1"]);

  expect(() => assertPackageManifest(createValidManifest())).not.toThrow();
  expect(() => assertReleaseManifest(createValidManifest())).not.toThrow();

  const inventory = expectedNpmInventory(sharedSyntheticRoot, { requireBuiltCli: true });
  expect(inventory.skills).toEqual(CANONICAL_CSTACKED_SKILLS.map((skill) => skill.id));
  expect(inventory.trackedFiles).not.toContain(CLI_BUNDLE_RELATIVE_PATH);
  expect(inventory.generatedFiles).toEqual([CLI_BUNDLE_RELATIVE_PATH]);
  expect(inventory.files).toContain(CLI_BUNDLE_RELATIVE_PATH);
});

test.each<[string, Record<string, unknown>, RegExp]>([
  ["missing license", { license: undefined }, /license/i],
  ["single CC-BY-4.0 license instead of split SPDX", { license: "CC-BY-4.0" }, /license/i],
  ["single MIT license instead of split SPDX", { license: "MIT" }, /license/i],
  ["missing engines", { engines: undefined }, /engines/i],
  ["old Node 20 engine floor", { engines: { node: ">=20.0.0" } }, /engines/i],
  ["Node 22 engine floor instead of >=24.24.0", { engines: { node: ">=22.20.0" } }, /engines/i],
  ["missing bin", { bin: undefined }, /bin/i],
  ["wrong bin path", { bin: { cstacked: "bin/cstacked.js" } }, /bin/i],
  ["extra bin entry", { bin: { cstacked: "dist/cstacked.mjs", extra: "dist/cstacked.mjs" } }, /bin/i],
  ["runtime dependencies", { dependencies: { skills: PINNED_SKILLS_VERSION } }, /dependencies/i],
  ["optionalDependencies", { optionalDependencies: { unexpected: "1.0.0" } }, /optionalDependencies/i],
  ["peerDependencies", { peerDependencies: { unexpected: "1.0.0" } }, /peerDependencies/i],
  ["private true", { private: true }, /private/i],
  ["wrong package name", { name: "@celestial-0/cstacked" }, /package name/i],
  ["restricted publishConfig", { publishConfig: { access: "restricted", registry: npmRegistry } }, /publishConfig/i],
  ["wrong registry", { publishConfig: { access: "public", registry: "https://example.com" } }, /registry/i],
  ["wrong repository", { repository: { type: "git", url: "git+https://github.com/someone/CStacked.git" } }, /repository/i],
])("synthetic manifest validation rejects %s", (_label, overrides, pattern) => {
  expect(() => assertPackageManifest(createValidManifest(overrides))).toThrow(pattern);
});

test("public inventory validates package metadata before reading resource trees", () => {
  const root = mkdtempSync(join(tmpdir(), "cstacked-invalid-manifest-"));
  sandboxes.push(root);
  writeFixture(root, "package.json", JSON.stringify(createValidManifest({ private: true })));
  expect(() => expectedNpmInventory(root)).toThrow(/private/i);
});

test.each<[string, (files: string[]) => unknown, string]>([
  ["directory entry", (files) => [...files, "skills"], "invalid public allowlist entry"],
  ["top-level adapter directory", (files) => [...files, "adapters"], "invalid public allowlist entry"],
  ["resource subdirectory", (files) => [...files, "adapters/claude-code"], "allowlist must contain ordinary files"],
  ["glob entry", (files) => [...files, "skills/**"], "invalid public allowlist entry"],
  ["traversal", (files) => [...files, "skills/../private.md"], "invalid public allowlist entry"],
  ["extra dist file", (files) => [...files, "dist/extra.mjs"], "invalid public allowlist entry"],
  ["missing dist/cstacked.mjs in files", (files) => files.filter((f) => f !== CLI_BUNDLE_RELATIVE_PATH), "dist/cstacked.mjs"],
  ["duplicate file", (files) => [...files, files[0]], "duplicate public allowlist entry"],
  ["omitted resource", (files) => files.filter((path) => path !== "adapters/README.md"), "allowlist must cover all skill and adapter resources exactly"],
  ["non-string entry", (files) => [...files, 42], "explicit ordinary-file npm allowlist is required"],
])("synthetic public inventory rejects %s", (_case, change, diagnostic) => {
  const root = syntheticRootWithManifest({ files: change([...syntheticFiles]) });
  expect(() => expectedNpmInventory(root, { requireBuiltCli: true })).toThrow(diagnostic);
});

test("synthetic public inventory rejects canonical category drift even when all 34 skill IDs exist", () => {
  const dir = mkdtempSync(join(tmpdir(), "cstacked-category-drift-"));
  sandboxes.push(dir);
  createSyntheticCollection(dir, { includeBuiltCli: true });

  const movedPath = "skills/engineering/edit-prose/SKILL.md";
  rmSync(join(dir, "skills/communication"), { recursive: true });
  writeFixture(dir, movedPath, "# Moved\n");
  const updatedFiles = syntheticFiles
    .filter((file) => !file.startsWith("skills/communication/edit-prose/"))
    .concat(movedPath);
  writeFixture(dir, "package.json", JSON.stringify(createValidManifest({ files: updatedFiles })));

  expect(() => expectedNpmInventory(dir, { requireBuiltCli: true })).toThrow(
    'canonical CStacked skill "edit-prose" must be in category "communication"',
  );
});

test("stable tag push accepts the exact public source and workflow without a GitHub Release", () => {
  expect(() => assertRelease(createReleaseCandidate())).not.toThrow();
});

test("release CLI rejects removed --consumer-only before inspecting an artifact", () => {
  const result = spawnSync(process.execPath, [join(repoRoot, "scripts/release.ts"), "verify", "--dir", repoRoot, "--consumer-only"], {
    cwd: repoRoot,
    env: cleanSubprocessEnv(),
    encoding: "utf8",
    timeout: 20000,
  });
  if (result.error) throw result.error;
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Unknown option '--consumer-only'");
});

test.each<[string[], ReturnType<typeof parseReleaseArgs>]>([
  [["validate"], { action: "validate" }],
  [["capture", "artifact"], { action: "capture", dir: "artifact" }],
  [["handoff", "artifact"], { action: "handoff", dir: "artifact" }],
  [["pack", "--out", "artifact"], { action: "pack", out: "artifact" }],
  [["verify", "--dir=artifact"], { action: "verify", dir: "artifact" }],
])("release arguments parse supported invocation %j", (args, expected) => {
  expect(parseReleaseArgs(args)).toEqual(expected);
});

test.each<[string[], RegExp]>([
  [[], /Usage:/],
  [["specs"], /Usage:/],
  [["pack"], /Usage:/],
  [["verify", "--dir="], /Usage:/],
  [["verify", "--dir"], /requires a value|argument missing/i],
  [["verify", "--dir", repoRoot, "extra"], /Unexpected argument/],
  [["verify", "--dir", repoRoot, "--dir", repoRoot], /duplicate release option/],
  [["verify", "--handoff", "--dir", repoRoot], /Unknown option/],
  [["pack", "--out", repoRoot, "--handoff"], /Unknown option/],
  [["validate", "--dir", repoRoot], /Unknown option/],
  [["capture", repoRoot, "extra"], /Usage:/],
])("release arguments reject unsupported invocation %j", (args, diagnostic) => {
  expect(() => parseReleaseArgs(args)).toThrow(diagnostic);
});

test.each([
  "0.0.2-beta.1",
  "0.0.2+build",
  "00.0.2",
  "0.00.2",
  "0.0.02",
  "=0.0.2",
  "v0.0.2",
  "0.0",
  "0.0.2\n",
  "9007199254740992.0.0",
])("rejects noncanonical stable version %j", (version) => {
  expect(() => assertReleaseManifest(createValidManifest({ version }))).toThrow("stable SemVer");
});

test.each<[string, (value: ReleaseCandidate) => void]>([
  ["private repository", (value) => { value.event.repository.private = true; }],
  ["fork", (value) => { value.repo = "someone/CStacked"; }],
  ["wrong event", (value) => { value.eventName = "release"; }],
  ["updated tag", (value) => { value.event.created = false; }],
  ["deleted tag", (value) => { value.event.deleted = true; }],
  ["forced tag", (value) => { value.event.forced = true; }],
  ["replaced existing tag", (value) => { value.event.before = "b".repeat(40); }],
  ["unverified tag signature", (value) => { value.tagVerified = false; }],
  ["missing private trial attestation", (value) => { value.tagMessage = "CSTACKED-BLIND-GRADING: PASS"; }],
  ["missing blind grading attestation", (value) => { value.tagMessage = "CSTACKED-PRIVATE-TRIALS: PASS"; }],
  ["unapproved commit", (value) => { value.onMain = false; }],
  ["moved tag", (value) => { value.tagCommit = "b".repeat(40); }],
  ["wrong checkout", (value) => { value.head = "b".repeat(40); }],
  ["invalid event SHA", (value) => { value.sha = "main"; }],
  ["mismatched tag version", (value) => {
    value.event.ref = "refs/tags/v0.0.3";
    value.ref = "refs/tags/v0.0.3";
    value.workflowRef = `${publisherRepository}/.github/workflows/release.yml@${value.ref}`;
  }],
  ["noncanonical tag", (value) => {
    value.event.ref = "refs/tags/0.0.2";
    value.ref = "refs/tags/0.0.2";
    value.workflowRef = `${publisherRepository}/.github/workflows/release.yml@${value.ref}`;
  }],
  ["mismatched tag ref", (value) => {
    value.ref = "refs/tags/v0.0.3";
    value.workflowRef = `${publisherRepository}/.github/workflows/release.yml@${value.ref}`;
  }],
  ["branch push", (value) => { value.event.ref = "refs/heads/main"; }],
  ["wrong workflow", (value) => { value.workflowRef = `${publisherRepository}/.github/workflows/other.yml@${value.ref}`; }],
  ["branch execution", (value) => { value.ref = "refs/heads/main"; }],
  ["private package", (value) => { value.manifest.private = true; }],
  ["wrong package name", (value) => { value.manifest.name = "@celestial-0/cstacked"; }],
  ["restricted access", (value) => { value.manifest.publishConfig.access = "restricted"; }],
  ["wrong registry", (value) => { value.manifest.publishConfig.registry = "https://example.com"; }],
  ["wrong source identity", (value) => { value.manifest.repository.url = "git+https://github.com/someone/CStacked.git"; }],
  ["wrong license", (value) => { value.manifest.license = "CC-BY-4.0"; }],
  ["wrong engines", (value) => { value.manifest.engines.node = ">=22.0.0"; }],
  ["wrong bin", (value) => { value.manifest.bin.cstacked = "bin/cstacked.js"; }],
])("release gate rejects %s", (_description, change) => {
  const releaseCandidate = createReleaseCandidate();
  change(releaseCandidate);
  expect(() => assertRelease(releaseCandidate)).toThrow();
});

test("stable release identity has no historical version exception", () => {
  const releaseCandidate = createReleaseCandidate();
  releaseCandidate.manifest.version = "0.0.1";
  releaseCandidate.event.ref = "refs/tags/v0.0.1";
  releaseCandidate.ref = "refs/tags/v0.0.1";
  releaseCandidate.workflowRef = `${publisherRepository}/.github/workflows/release.yml@${releaseCandidate.ref}`;
  expect(() => assertRelease(releaseCandidate)).not.toThrow();
});

const expectedHandoff = {
  filename: "cstacked-0.0.2.tgz",
  integrity: "sha512-approved",
  sha256: "approved",
  version: "0.0.2",
  source: sourceSha,
  ref: "refs/tags/v0.0.2",
};
const expectedDigest = { integrity: expectedHandoff.integrity, sha256: expectedHandoff.sha256 };
const releaseReceipt = { ...expectedHandoff, name: npmPackageName };

test("handoff receipt validation accepts exact identity and rejects mismatches or traversal", () => {
  expect(() => assertReleaseReceipt(releaseReceipt, expectedHandoff, expectedDigest)).not.toThrow();
  for (const [value, observed] of [
    [{ ...releaseReceipt }, { ...expectedDigest, integrity: "sha512-changed" }],
    [{ ...releaseReceipt, integrity: "sha512-changed" }, expectedDigest],
    [{ ...releaseReceipt }, { ...expectedDigest, sha256: "changed" }],
    [{ ...releaseReceipt, source: "b".repeat(40) }, expectedDigest],
    [{ ...releaseReceipt, ref: "refs/tags/v0.0.3" }, expectedDigest],
    [{ ...releaseReceipt, ref: undefined }, expectedDigest],
    [{ ...releaseReceipt, version: "0.0.3" }, expectedDigest],
    [{ ...releaseReceipt, name: "@celestial-0/cstacked" }, expectedDigest],
  ] as const) {
    expect(() => assertReleaseReceipt(value, expectedHandoff, observed)).toThrow();
  }
  expect(() => assertReleaseReceipt(releaseReceipt, { ...expectedHandoff, filename: "../outside.tgz" }, expectedDigest)).toThrow("unsafe");
});

test.each<[unknown]>([[null], [[]], [42], ["release"]])("external release validators reject malformed JSON values %j", (value) => {
  expect(() => assertPackageManifest(value)).toThrow();
  expect(() => assertReleaseManifest(value)).toThrow();
  expect(() => assertRelease(value)).toThrow();
  expect(() => assertReleaseReceipt(value, expectedHandoff, expectedDigest)).toThrow();
});

function packSyntheticTarball(stagedPackageDir: string, archivePath: string): void {
  const result = spawnSync(
    tarExecutable(),
    ["-czf", archivePath, "-C", dirname(stagedPackageDir), ...["package.json", ...syntheticFiles].map((file) => `package/${file}`)],
    { encoding: "utf8" },
  );
  if (result.error) throw result.error;
  expect(result.status).toBe(0);
}

function copyReleaseScripts(targetRoot: string): void {
  mkdirSync(join(targetRoot, "cli/core"), { recursive: true });
  mkdirSync(join(targetRoot, "scripts"), { recursive: true });
  cpSync(join(repoRoot, "cli/core/inventory"), join(targetRoot, "cli/core/inventory"), { recursive: true });
  for (const script of ["build-cli.ts", "release.ts", "skill-package.ts", "release"]) {
    cpSync(join(repoRoot, "scripts", script), join(targetRoot, "scripts", script), { recursive: true });
  }
}

test.each(["annotated", "lightweight"])("%s tag validation enforces the private gate and fails closed on registry errors", (tagType) => {
  const directory = mkdtempSync(join(tmpdir(), "cstacked-registry-guards-"));
  sandboxes.push(directory);
  const checkout = join(directory, "checkout");
  createSyntheticCollection(checkout);
  copyReleaseScripts(checkout);
  const git = (args: string[]) => {
    const result = spawnSync("git", args, { cwd: checkout, encoding: "utf8", env: cleanSubprocessEnv({ GIT_TERMINAL_PROMPT: "0" }) });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(result.stderr);
    return result.stdout.trim();
  };
  git(["init", "--initial-branch=main"]);
  git(["add", "package.json"]);
  git(["-c", "user.name=Release Fixture", "-c", "user.email=fixture@example.invalid", "-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", "commit", "-m", "Fixture"]);
  git(["remote", "add", "origin", checkout]);
  const sha = git(["rev-parse", "HEAD"]);
  const tagObjectSha = "c".repeat(40);
  const eventPath = join(directory, "event.json");
  writeFileSync(eventPath, JSON.stringify({ ...createReleaseCandidate().event, after: tagType === "annotated" ? tagObjectSha : sha }));
  const preload = join(directory, "registry-fixture.ts");
  const packageURL = `${npmRegistry}/${npmPackageName}`;
  for (const [packageStatus, versionStatus, diagnostic] of [
    [200, 404, "PASS stable release identity"],
    [404, 404, "npm package must already exist"],
    [503, 404, "npm package must already exist"],
    [200, 200, "release version exists or registry availability is uncertain"],
    [200, 503, "release version exists or registry availability is uncertain"],
  ] as const) {
    const fixtures = {
      [`https://api.github.com/repos/${publisherRepository}/git/ref/tags/v0.0.2`]: {
        status: 200,
        body: { object: tagType === "annotated" ? { type: "tag", sha: tagObjectSha } : { type: "commit", sha } },
      },
      [`https://api.github.com/repos/${publisherRepository}/git/tags/${tagObjectSha}`]: {
        status: 200,
        body: {
          object: { type: "commit", sha },
          message: "Release v0.0.2\n\nCSTACKED-PRIVATE-TRIALS: PASS\nCSTACKED-BLIND-GRADING: PASS\n",
          verification: { verified: true, reason: "valid" },
        },
      },
      [packageURL]: { status: packageStatus, body: {} },
      [`${packageURL}/0.0.2`]: { status: versionStatus, body: {} },
    };
    writeFileSync(preload, `const fixtures = ${JSON.stringify(fixtures)};\nglobalThis.fetch = async (input) => {\n  const fixture = fixtures[String(input)];\n  if (!fixture) throw new Error("Unexpected external request: " + input);\n  return new Response(JSON.stringify(fixture.body), { status: fixture.status });\n};\n`);
    const result = spawnSync(process.execPath, ["--preload", preload, join(checkout, "scripts/release.ts"), "validate"], {
      cwd: checkout,
      encoding: "utf8",
      env: cleanSubprocessEnv({
        GH_TOKEN: "external-api-fixture",
        GITHUB_EVENT_NAME: "push",
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_SHA: sha,
        GITHUB_REPOSITORY: publisherRepository,
        GITHUB_REF: "refs/tags/v0.0.2",
        GITHUB_WORKFLOW_REF: `${publisherRepository}/.github/workflows/release.yml@refs/tags/v0.0.2`,
      }),
    });
    if (result.error) throw result.error;
    expect(result.status).toBe(tagType === "annotated" && packageStatus === 200 && versionStatus === 404 ? 0 : 1);
    expect(result.stdout + result.stderr).toContain(tagType === "annotated"
      ? diagnostic
      : "release requires a signed annotated tag with private-gate attestations");
  }
}, 20000);

test("release validation rejects a lightweight tag before package lookup", () => {
  const directory = mkdtempSync(join(tmpdir(), "cstacked-lightweight-tag-"));
  sandboxes.push(directory);
  const checkout = join(directory, "checkout");
  createSyntheticCollection(checkout);
  copyReleaseScripts(checkout);
  const git = (args: string[]) => {
    const result = spawnSync("git", args, { cwd: checkout, encoding: "utf8", env: cleanSubprocessEnv({ GIT_TERMINAL_PROMPT: "0" }) });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(result.stderr);
    return result.stdout.trim();
  };
  git(["init", "--initial-branch=main"]);
  git(["add", "package.json"]);
  git(["-c", "user.name=Release Fixture", "-c", "user.email=fixture@example.invalid", "-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", "commit", "-m", "Fixture"]);
  git(["remote", "add", "origin", checkout]);
  const sha = git(["rev-parse", "HEAD"]);
  const eventPath = join(directory, "event.json");
  writeFileSync(eventPath, JSON.stringify(createReleaseCandidate().event));
  const preload = join(directory, "registry-fixture.ts");
  const refURL = `https://api.github.com/repos/${publisherRepository}/git/ref/tags/v0.0.2`;
  writeFileSync(preload, `globalThis.fetch = async (input) => {
    if (String(input) === ${JSON.stringify(refURL)}) return new Response(JSON.stringify({ object: { type: "commit", sha: ${JSON.stringify(sha)} } }), { status: 200 });
    throw new Error("Unexpected external request: " + input);
  };\n`);
  const result = spawnSync(process.execPath, ["--preload", preload, join(checkout, "scripts/release.ts"), "validate"], {
    cwd: checkout,
    encoding: "utf8",
    env: cleanSubprocessEnv({
      GH_TOKEN: "external-api-fixture",
      GITHUB_EVENT_NAME: "push",
      GITHUB_EVENT_PATH: eventPath,
      GITHUB_SHA: sha,
      GITHUB_REPOSITORY: publisherRepository,
      GITHUB_REF: "refs/tags/v0.0.2",
      GITHUB_WORKFLOW_REF: `${publisherRepository}/.github/workflows/release.yml@refs/tags/v0.0.2`,
    }),
  });
  if (result.error) throw result.error;
  expect(result.status).toBe(1);
  expect(result.stdout + result.stderr).toContain("release requires a signed annotated tag with private-gate attestations");
}, 20000);

test("assertNpmArchive distinguishes workspace verification from clean-checkout handoff verification", () => {
  const sandbox = mkdtempSync(join(tmpdir(), "cstacked-archive-modes-"));
  sandboxes.push(sandbox);

  const workspaceSource = join(sandbox, "workspace");
  const cleanCheckoutSource = join(sandbox, "clean-checkout");
  const stagedPackage = join(sandbox, "staged", "package");
  const archivePath = join(sandbox, "cstacked-0.0.2.tgz");

  createSyntheticCollection(workspaceSource, { includeBuiltCli: true });
  createSyntheticCollection(cleanCheckoutSource, { includeBuiltCli: false });
  createSyntheticCollection(stagedPackage, { includeBuiltCli: true });
  packSyntheticTarball(stagedPackage, archivePath);

  // Workspace mode verifies both tracked source files and on-disk dist/cstacked.mjs.
  const workspaceChecked = assertNpmArchive(workspaceSource, archivePath, { mode: "workspace" });
  expect(workspaceChecked.files).toEqual(["package.json", ...syntheticFiles].sort());
  expect(workspaceChecked.sha256).toMatch(/^[a-f0-9]{64}$/);
  expect(workspaceChecked.integrity).toMatch(/^sha512-/);

  // Clean checkout has no dist/cstacked.mjs on disk: workspace mode rejects it, handoff mode validates the frozen bundle inside the tarball.
  expect(existsSync(join(cleanCheckoutSource, CLI_BUNDLE_RELATIVE_PATH))).toBe(false);
  expect(() => assertNpmArchive(cleanCheckoutSource, archivePath, { mode: "workspace" })).toThrow("built CLI artifact is missing");

  const handoffChecked = assertNpmArchive(cleanCheckoutSource, archivePath, { mode: "handoff" });
  expect(handoffChecked.sha256).toBe(workspaceChecked.sha256);
  expect(handoffChecked.integrity).toBe(workspaceChecked.integrity);

  // Workspace mode catches on-disk dist/cstacked.mjs diverging from the packed tarball.
  writeFixture(workspaceSource, CLI_BUNDLE_RELATIVE_PATH, `${validSyntheticCliSource}// drifted\n`);
  expect(() => assertNpmArchive(workspaceSource, archivePath, { mode: "workspace" })).toThrow(/dist\/cstacked\.mjs|differ/i);
  writeFixture(workspaceSource, CLI_BUNDLE_RELATIVE_PATH, validSyntheticCliSource);

  // Both modes catch tracked source drift between disk and tarball.
  writeFixture(stagedPackage, "README.md", "Tampered tracked README.\n");
  packSyntheticTarball(stagedPackage, archivePath);
  expect(() => assertNpmArchive(workspaceSource, archivePath, { mode: "workspace" })).toThrow(/README\.md|differ/i);
  expect(() => assertNpmArchive(cleanCheckoutSource, archivePath, { mode: "handoff" })).toThrow(/README\.md|differ/i);
  writeFixture(stagedPackage, "README.md", "Synthetic fixture for README.md.\n");

  // Handoff mode rejects an invalid CLI bundle inside the frozen tarball even when dist/ is absent on disk.
  for (const [label, badBundle] of [
    ["missing Node shebang", 'import { join } from "node:path";\nconsole.log(join("a", "b"));\n'],
    ["CRLF line endings", '#!/usr/bin/env node\r\nconsole.log("hi");\r\n'],
    ["non-builtin import", '#!/usr/bin/env node\nimport chalk from "chalk";\nconsole.log(chalk);\n'],
    ["Bun global reference", '#!/usr/bin/env node\nconsole.log(Bun.version);\n'],
    ["import.meta.main reference", '#!/usr/bin/env node\nif (import.meta.main) console.log("hi");\n'],
  ] as const) {
    writeFixture(stagedPackage, CLI_BUNDLE_RELATIVE_PATH, badBundle);
    packSyntheticTarball(stagedPackage, archivePath);
    expect(() => assertNpmArchive(cleanCheckoutSource, archivePath, { mode: "handoff" }), label).toThrow(/bundle|shebang|LF|builtin|Bun|import\.meta/i);
  }
});

test("release capture and clean-checkout handoff delegate archive inspection and work without node_modules or dist on disk", () => {
  const releaseScriptSource = readFileSync(join(repoRoot, "scripts", "release.ts"), "utf8");
  expect(releaseScriptSource).not.toContain("node:crypto");
  expect(releaseScriptSource).not.toContain("inspectReleaseTarball");

  const directory = mkdtempSync(join(tmpdir(), "cstacked-release-handoff-"));
  sandboxes.push(directory);

  const buildCheckout = join(directory, "build-checkout");
  const publishCheckout = join(directory, "publish-checkout");
  const stagedPackage = join(directory, "staged", "package");
  const handoffRoot = join(directory, "handoff");
  mkdirSync(handoffRoot, { recursive: true });

  createSyntheticCollection(buildCheckout, { includeBuiltCli: true });
  createSyntheticCollection(publishCheckout, { includeBuiltCli: false });
  createSyntheticCollection(stagedPackage, { includeBuiltCli: true });
  copyReleaseScripts(buildCheckout);
  copyReleaseScripts(publishCheckout);

  // Confirm clean publish checkout truly has neither node_modules nor dist on disk.
  expect(existsSync(join(publishCheckout, "node_modules"))).toBe(false);
  expect(existsSync(join(publishCheckout, "dist"))).toBe(false);

  const archiveFilename = expectedHandoff.filename;
  const archivePath = join(handoffRoot, archiveFilename);
  packSyntheticTarball(stagedPackage, archivePath);

  const eventPath = join(directory, "event.json");
  const buildOutputPath = join(directory, "build-output.txt");
  const publishOutputPath = join(directory, "publish-output.txt");
  writeFileSync(eventPath, JSON.stringify(createReleaseCandidate().event));
  writeFileSync(buildOutputPath, "");
  writeFileSync(publishOutputPath, "");

  const runRelease = (checkoutRoot: string, action: string, outputPath: string, overrides: NodeJS.ProcessEnv = {}) => {
    const result = spawnSync(process.execPath, [join(checkoutRoot, "scripts", "release.ts"), action, handoffRoot], {
      cwd: checkoutRoot,
      env: cleanSubprocessEnv({
        GITHUB_EVENT_NAME: "push",
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_SHA: sourceSha,
        GITHUB_REF: "refs/tags/v0.0.2",
        GITHUB_OUTPUT: outputPath,
        ...overrides,
      }),
      encoding: "utf8",
    });
    if (result.error) throw result.error;
    return { status: result.status, output: result.stdout + result.stderr };
  };

  const captured = runRelease(buildCheckout, "capture", buildOutputPath);
  expect(captured.status).toBe(0);
  expect(JSON.parse(readFileSync(join(handoffRoot, "release-integrity.json"), "utf8"))).toMatchObject({
    ref: "refs/tags/v0.0.2",
    source: sourceSha,
  });

  const outputs = Object.fromEntries(
    readFileSync(buildOutputPath, "utf8")
      .trim()
      .split(/\r?\n/)
      .map((line) => {
        const separator = line.indexOf("=");
        return [line.slice(0, separator), line.slice(separator + 1)];
      }),
  );
  const independentOutputs = {
    EXPECTED_FILENAME: outputs.filename,
    EXPECTED_INTEGRITY: outputs.integrity,
    EXPECTED_SHA256: outputs.sha256,
  };

  // Clean-checkout handoff succeeds without node_modules or dist/cstacked.mjs on disk.
  const handoffResult = runRelease(publishCheckout, "handoff", publishOutputPath, independentOutputs);
  expect(handoffResult.status).toBe(0);
  expect(readFileSync(publishOutputPath, "utf8").trim()).toBe(`tarball=${archivePath}`);
  const wrongRef = runRelease(publishCheckout, "handoff", publishOutputPath, { ...independentOutputs, GITHUB_REF: "refs/tags/v0.0.3" });
  expect(wrongRef.status).toBe(1);
  expect(wrongRef.output).toContain("workflow ref must be the stable release tag");

  // Verify artifact-manifest.json validation in workspace mode.
  const artifactManifest = {
    package: npmPackageName,
    name: npmPackageName,
    version: "0.0.2",
    archive: archivePath,
    sha256: outputs.sha256,
    integrity: outputs.integrity,
    files: ["package.json", ...syntheticFiles].sort(),
    skills: expectedNpmInventory(buildCheckout, { requireBuiltCli: true }).skills,
  };
  writeFileSync(join(handoffRoot, "artifact-manifest.json"), JSON.stringify(artifactManifest));
  expect(checkNpmArtifact(buildCheckout, handoffRoot).sha256).toBe(outputs.sha256);

  for (const changedReceipt of [
    { ...artifactManifest, archive: archiveFilename },
    { ...artifactManifest, archive: join(directory, archiveFilename) },
    { ...artifactManifest, name: "another-package" },
    { ...artifactManifest, version: "0.0.3" },
    { ...artifactManifest, files: artifactManifest.files.slice(1) },
    { ...artifactManifest, sha256: "changed" },
    { ...artifactManifest, integrity: "sha512-changed" },
  ]) {
    writeFileSync(join(handoffRoot, "artifact-manifest.json"), JSON.stringify(changedReceipt));
    expect(() => checkNpmArtifact(buildCheckout, handoffRoot)).toThrow();
  }
  writeFileSync(join(handoffRoot, "artifact-manifest.json"), JSON.stringify({ ...artifactManifest, skills: ["wrong-skill"] }));
  expect(() => checkNpmArtifact(buildCheckout, handoffRoot)).toThrow("skill inventory differs");
  rmSync(join(handoffRoot, "artifact-manifest.json"));

  // Tampering with packed dist/cstacked.mjs bytes breaks clean-checkout handoff integrity.
  writeFixture(stagedPackage, CLI_BUNDLE_RELATIVE_PATH, `${validSyntheticCliSource}// tampered\n`);
  packSyntheticTarball(stagedPackage, archivePath);
  const tamperedCli = runRelease(publishCheckout, "handoff", publishOutputPath, independentOutputs);
  expect(tamperedCli.status).toBe(1);
  expect(tamperedCli.output).toContain("integrity mismatch");

  // Tampering with a tracked source file breaks clean-checkout handoff before publish.
  writeFixture(stagedPackage, CLI_BUNDLE_RELATIVE_PATH, validSyntheticCliSource);
  writeFixture(stagedPackage, "README.md", "Replaced release contents.\n");
  packSyntheticTarball(stagedPackage, archivePath);
  const tamperedTracked = runRelease(publishCheckout, "handoff", publishOutputPath, independentOutputs);
  expect(tamperedTracked.status).toBe(1);
});

test("single real-package pack excludes source and build-output sentinels, embeds exact CLI bundle, and passes offline consumer and skills@1.10.1 parity verification", async () => {
  const verifierSource = readFileSync(join(repoRoot, "scripts", "release", "consumer.ts"), "utf8");
  expect(verifierSource).not.toMatch(/["']npx["']/);

  const root = mkdtempSync(join(tmpdir(), "cstacked-real-pack-"));
  sandboxes.push(root);
  const realSource = join(root, "source");
  const packOut = join(root, "packed");

  const repoInventory = expectedNpmInventory(repoRoot, { requireBuiltCli: false });
  for (const relativePath of repoInventory.trackedFiles) {
    const destination = join(realSource, relativePath);
    mkdirSync(dirname(destination), { recursive: true });
    cpSync(join(repoRoot, relativePath), destination);
  }
  cpSync(join(repoRoot, "cli"), join(realSource, "cli"), { recursive: true });

  const outsideSentinels = [
    ".env",
    ".npmrc",
    ".scratch/private.md",
    "docs/private.md",
    "evaluations/private.json",
    "tests/private.test.ts",
    "research/private.md",
    "archive.tgz",
    "cli/private-sentinel.ts",
    "scripts/private-sentinel.ts",
  ];
  const buildOutputSentinels = [
    "dist/private-sentinel.mjs",
    "dist/cstacked.mjs.map",
    "dist/nested/junk.txt",
  ];
  for (const path of [...outsideSentinels, ...buildOutputSentinels]) {
    writeFixture(realSource, path, "Private-file exclusion sentinel.\n");
  }

  // Packing explicitly cleans dist/, compiles dist/cstacked.mjs, and archives with --ignore-scripts.
  const receipt = await packNpmArtifact(realSource, packOut);
  expect(receipt.version).toBe(repoInventory.manifest.version);
  expect(receipt.files).toEqual(repoInventory.files);
  expect(receipt.skills).toEqual(repoInventory.skills);
  for (const sentinel of [...outsideSentinels, ...buildOutputSentinels]) {
    expect(receipt.files).not.toContain(sentinel);
  }
  for (const sentinel of buildOutputSentinels) {
    expect(existsSync(join(realSource, sentinel))).toBe(false);
  }
  expect(existsSync(join(realSource, CLI_BUNDLE_RELATIVE_PATH))).toBe(true);

  // Full offline consumer verification: Node + Bun + self-contained removal + local pinned skills@1.10.1 parity.
  const fullSummary = await verifyNpmArtifact(realSource, packOut, {
    skillsRepoRoot: repoRoot,
  });
  expect(fullSummary).not.toHaveProperty("mode");
  expect(fullSummary.verifiedRuntimes).toEqual(["node", "bun"]);
  expect(fullSummary.skillsParityVerified).toBe(true);
  expect(fullSummary.skillsParityVersion).toBe(PINNED_SKILLS_VERSION);
  expect(fullSummary.verifiedSkillCount).toBe(CANONICAL_CSTACKED_SKILLS.length);

  // Raw literal allowlist check: even with private siblings under skills/, adapters/, and dist/, npm pack excludes them.
  const resourceSentinels = [
    "adapters/private.md",
    "skills/cstacked/references/private-evidence.md",
    "dist/private-sentinel.mjs",
  ];
  for (const path of resourceSentinels) {
    writeFixture(realSource, path, "Private resource sibling sentinel.\n");
  }
  expect(() => expectedNpmInventory(realSource, { requireBuiltCli: true })).toThrow(
    "allowlist must cover all skill and adapter resources exactly",
  );

  const rawPackDir = join(root, "raw-pack");
  mkdirSync(rawPackDir, { recursive: true });
  const rawPack = spawnSync(
    "npm",
    ["pack", "--json", "--ignore-scripts", "--registry=https://registry.npmjs.org", "--pack-destination", rawPackDir],
    {
      cwd: realSource,
      encoding: "utf8",
      timeout: 60000,
      env: cleanSubprocessEnv({
        CI: "1",
        NPM_CONFIG_IGNORE_SCRIPTS: "true",
        NPM_CONFIG_CACHE: join(root, "raw-npm-cache"),
        NPM_CONFIG_USERCONFIG: join(root, "absent-npmrc"),
        NPM_CONFIG_GLOBALCONFIG: join(root, "absent-global-npmrc"),
      }),
    },
  );
  if (rawPack.error) throw rawPack.error;
  expect(rawPack.status).toBe(0);

  const rawChecked = assertNpmArchive(
    repoRoot,
    join(rawPackDir, `cstacked-${repoInventory.manifest.version}.tgz`),
    { mode: "handoff" },
  );
  expect(rawChecked.files).toEqual(repoInventory.files);
  for (const sentinel of [...outsideSentinels, ...buildOutputSentinels, ...resourceSentinels]) {
    expect(rawChecked.files).not.toContain(sentinel);
  }
}, 120000);

function isMapping(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function mapping(value: unknown): Record<string, unknown> {
  if (!isMapping(value)) throw new Error("Expected YAML mapping");
  return value;
}

function loadWorkflow(workflowName: string) {
  const document = mapping(
    Bun.YAML.parse(readFileSync(join(repoRoot, ".github", "workflows", `${workflowName}.yml`), "utf8")),
  );
  const jobs = Object.fromEntries(
    Object.entries(mapping(document.jobs)).map(([name, value]) => {
      const job = mapping(value);
      if (!Array.isArray(job.steps)) throw new Error("Expected workflow steps");
      const steps = job.steps.map((stepValue: unknown) => {
        const step = mapping(stepValue);
        if (step.uses !== undefined && typeof step.uses !== "string") throw new Error("Expected action ref string");
        if (step.run !== undefined && typeof step.run !== "string") throw new Error("Expected command string");
        const stepWith = step.with !== undefined ? mapping(step.with) : undefined;
        return { uses: step.uses, run: step.run, with: stepWith };
      });
      return [
        name,
        {
          ...job,
          permissions: job.permissions,
          environment: job.environment,
          "runs-on": job["runs-on"],
          strategy: job.strategy,
          steps,
        },
      ];
    }),
  );
  return { permissions: document.permissions, on: mapping(document.on), jobs };
}

test("CI workflows fully verify current and minimum Node with pinned tools, SHA-pinned actions, and clean-checkout OIDC publication", () => {
  const validationWorkflow = loadWorkflow("validate");
  const releaseWorkflow = loadWorkflow("release");

  expect(validationWorkflow.permissions).toEqual({ contents: "read" });
  expect(validationWorkflow.on.pull_request).toBeDefined();
  expect(validationWorkflow.on.pull_request_target).toBeUndefined();

  // Validate workflow runs on both Linux and Windows.
  const validateJob = validationWorkflow.jobs.validate;
  expect(validateJob).toBeDefined();
  expect(validateJob["runs-on"]).toBe("${{ matrix.os }}");
  const strategy = mapping(validateJob.strategy);
  const matrix = mapping(strategy.matrix);
  expect(matrix.os).toEqual(["ubuntu-26.04", "windows-2025"]);

  // Both LTS lines run the same full verification against the packed artifact.
  const nodeVersions = validateJob.steps
    .filter((step) => step.uses?.startsWith("actions/setup-node@"))
    .map((step) => step.with?.["node-version"]);
  expect(nodeVersions).toEqual([PINNED_NODE_VERSION, PINNED_MINIMUM_NODE_VERSION]);

  const bunVersions = validateJob.steps
    .filter((step) => step.uses?.startsWith("oven-sh/setup-bun@"))
    .map((step) => step.with?.["bun-version"]);
  expect(bunVersions).toEqual([PINNED_BUN_VERSION]);

  const validateCommands = validateJob.steps.map((step) => step.run ?? "").join("\n");
  expect(validateCommands).toContain("bun install --frozen-lockfile --ignore-scripts");
  expect(validateCommands).toContain("bun run check");
  expect(validateCommands).toContain("bun scripts/release.ts pack --out");
  expect(validateCommands).toContain('bun scripts/release.ts verify --dir "$RUNNER_TEMP/cstacked-artifact"');
  expect(validateCommands).not.toContain("--consumer-only");
  expect(validateCommands).not.toMatch(/\bnode\s+scripts\//);
  expect(validateCommands).not.toContain("scripts/release.ts specs");

  // Release workflow publishes stable tag pushes with minimal permissions and clean-checkout OIDC publication.
  expect(releaseWorkflow.on).toEqual({ push: { tags: ["v*"] } });
  expect(releaseWorkflow.permissions).toEqual({ contents: "read" });
  expect(releaseWorkflow.jobs.build.permissions).toEqual({ contents: "read" });
  expect(releaseWorkflow.jobs.publish.permissions).toEqual({ contents: "read", "id-token": "write" });
  expect(releaseWorkflow.jobs.publish.environment).toBe("npm");
  for (const job of Object.values(releaseWorkflow.jobs)) {
    expect(job["runs-on"]).toBe("ubuntu-24.04");
  }

  const fullVerifyCommand = 'bun scripts/release.ts verify --dir "$RUNNER_TEMP/cstacked-artifact"';
  for (const job of [validateJob, releaseWorkflow.jobs.build]) {
    const setupIndices = job.steps.flatMap((step, index) => step.uses?.startsWith("actions/setup-node@") ? [index] : []);
    expect(setupIndices.map((index) => job.steps[index]!.with?.["node-version"])).toEqual([PINNED_NODE_VERSION, PINNED_MINIMUM_NODE_VERSION]);
    expect(job.steps.filter((step) => step.uses?.startsWith("oven-sh/setup-bun@")).map((step) => step.with?.["bun-version"])).toEqual([PINNED_BUN_VERSION]);
    for (const [position, index] of setupIndices.entries()) {
      const commands = job.steps.slice(index + 1, setupIndices[position + 1]).map((step) => step.run ?? "").join("\n");
      const version = position === 0 ? PINNED_NODE_VERSION : PINNED_MINIMUM_NODE_VERSION;
      expect(commands).toContain(`'v${version}'`);
      expect(commands).toContain("npm --version");
      expect(commands).toContain(`'${PINNED_NPM_VERSION}'`);
      expect(commands.split("\n").map((line) => line.trim()).filter((line) => line.startsWith("bun scripts/release.ts verify"))).toEqual([fullVerifyCommand]);
      expect(commands).not.toContain("--consumer-only");
    }
  }
  const releaseBuildSteps = releaseWorkflow.jobs.build.steps;
  const floorSetupIndex = releaseBuildSteps.findIndex((step) => step.with?.["node-version"] === PINNED_MINIMUM_NODE_VERSION);
  const floorVerifyIndex = releaseBuildSteps.findIndex((step, index) => index > floorSetupIndex && step.run?.includes(fullVerifyCommand));
  const captureIndex = releaseBuildSteps.findIndex((step) => step.run?.includes("bun scripts/release.ts capture"));
  const uploadIndex = releaseBuildSteps.findIndex((step) => step.uses?.startsWith("actions/upload-artifact@"));
  expect(floorVerifyIndex).toBeGreaterThan(floorSetupIndex);
  expect(captureIndex).toBeGreaterThan(floorVerifyIndex);
  expect(uploadIndex).toBeGreaterThan(captureIndex);
  expect(readFileSync(join(repoRoot, ".github", "workflows", "release.yml"), "utf8")).not.toContain("0.0.1");

  const actionRefs = [validationWorkflow, releaseWorkflow].flatMap((document) =>
    Object.values(document.jobs).flatMap((job) => job.steps.flatMap((step) => (step.uses ? [step.uses] : []))),
  );
  const actionPins = new Map<string, string>();
  for (const ref of actionRefs) {
    expect(ref).toMatch(/^[\w-]+\/[\w-]+@[a-f0-9]{40}$/);
    const action = ref.split("@")[0]!;
    if (actionPins.has(action)) expect(ref).toBe(actionPins.get(action)!);
    actionPins.set(action, ref);
  }
  expect([...actionPins.keys()].sort()).toEqual([
    "actions/checkout", "actions/download-artifact", "actions/setup-node", "actions/upload-artifact", "oven-sh/setup-bun",
  ]);

  const publishCommands = releaseWorkflow.jobs.publish.steps.map((step) => step.run ?? "").join("\n");
  expect(releaseWorkflow.jobs.publish.steps.filter((step) => step.uses?.startsWith("actions/setup-node@")).map((step) => step.with?.["node-version"])).toEqual([PINNED_NODE_VERSION]);
  expect(publishCommands).toContain(`'v${PINNED_NODE_VERSION}'`);
  expect(publishCommands).toContain(`'${PINNED_NPM_VERSION}'`);
  expect(publishCommands).toContain("--ignore-scripts");
  expect(publishCommands).toContain("--access public");
  expect(publishCommands).toContain("--provenance");
  expect(publishCommands).toContain('npm publish "$TARBALL"');
  expect(publishCommands).toContain("bun scripts/release.ts validate");
  expect(publishCommands).toContain("bun scripts/release.ts handoff");
  expect(publishCommands).not.toMatch(/npm (?:pack|install)|bun (?:test|run|install)/);

  const releaseBuildCommands = releaseWorkflow.jobs.build.steps.map((step) => step.run ?? "").join("\n");
  expect(releaseBuildCommands).not.toMatch(/\bnode\s+scripts\//);
  expect(releaseBuildCommands).toContain("bun run check");
  expect(releaseBuildCommands.match(/bun scripts\/release\.ts verify --dir/g)).toHaveLength(2);

  // Confirm package.json enforces strict Node 24 runtime typecheck as part of typecheck/check.
  const rootPkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")) as {
    scripts?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  expect(rootPkg.scripts?.typecheck).toContain("tsconfig.runtime.json");
  expect(rootPkg.devDependencies?.["@types-node24/node"]).toBe("npm:@types/node@24.19.5");
  expect(rootPkg.devDependencies?.["@types-node20/node"]).toBeUndefined();
  expect(rootPkg.devDependencies?.skills).toBe(PINNED_SKILLS_VERSION);
});

