import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { assertReleaseManifest, assertReleaseReceipt, assertRelease, npmPackageName, npmRegistry, publisherRepository } from "../scripts/release.ts";
import { assertNpmArchive, checkNpmArtifact, expectedNpmInventory } from "../scripts/release-artifact.ts";

const sourceSha = "a".repeat(40);
type ReleaseMetadata = { id: number; tag_name: string; draft: boolean; prerelease: boolean; immutable: boolean; published_at: string | null; target_commitish: string };
const releaseFixture: ReleaseMetadata = { id: 42, tag_name: "v0.0.2", draft: false, prerelease: false, immutable: true,
  published_at: "2026-12-08T00:00:00Z", target_commitish: "main" };
const packageManifest = { name: npmPackageName, version: "0.0.2", private: false, publishConfig: { access: "public", registry: npmRegistry },
  repository: { type: "git", url: `git+https://github.com/${publisherRepository}.git` } };
function createReleaseCandidate() {
  return structuredClone({ event: { action: "published", repository: { full_name: publisherRepository, private: false }, release: releaseFixture },
    liveRelease: releaseFixture, manifest: packageManifest, sha: sourceSha, head: sourceSha, tagCommit: sourceSha, onMain: true, repo: publisherRepository,
    ref: "refs/tags/v0.0.2", workflowRef: `${publisherRepository}/.github/workflows/release.yml@refs/tags/v0.0.2` });
}
type ReleaseCandidate = ReturnType<typeof createReleaseCandidate>;

test("stable release metadata accepts only the exact public source and workflow", () => {
  expect(() => assertRelease(createReleaseCandidate())).not.toThrow();
});

test.each(["0.0.2-beta.1", "0.0.2+build", "00.0.2", "0.00.2", "0.0.02", "=0.0.2", "v0.0.2", "0.0", "0.0.2\n", "9007199254740992.0.0"])(
  "rejects noncanonical stable version %j", (version) => {
    expect(() => assertReleaseManifest({ ...packageManifest, version })).toThrow("stable SemVer");
  });

test.each<[string, (value: ReleaseCandidate) => void]>([
  ["private repository", (value) => { value.event.repository.private = true; }],
  ["fork", (value) => { value.repo = "someone/CStacked"; }],
  ["wrong event", (value) => { value.event.action = "created"; }],
  ["unapproved commit", (value) => { value.onMain = false; }],
  ["moved tag", (value) => { value.tagCommit = "b".repeat(40); }],
  ["wrong checkout", (value) => { value.head = "b".repeat(40); }],
  ["invalid event SHA", (value) => { value.sha = "main"; }],
  ["mismatched tag version", (value) => {
    value.event.release.tag_name = "v0.0.3";
    value.liveRelease.tag_name = "v0.0.3";
    value.ref = "refs/tags/v0.0.3";
    value.workflowRef = `${publisherRepository}/.github/workflows/release.yml@${value.ref}`;
  }],
  ["noncanonical tag", (value) => {
    value.event.release.tag_name = "0.0.2";
    value.liveRelease.tag_name = "0.0.2";
    value.ref = "refs/tags/0.0.2";
    value.workflowRef = `${publisherRepository}/.github/workflows/release.yml@${value.ref}`;
  }],
  ["mismatched tag ref", (value) => {
    value.ref = "refs/tags/v0.0.3";
    value.workflowRef = `${publisherRepository}/.github/workflows/release.yml@${value.ref}`;
  }],
  ["mismatched live tag", (value) => { value.liveRelease.tag_name = "v0.0.3"; }],
  ["draft", (value) => { value.liveRelease.draft = true; }],
  ["prerelease", (value) => { value.event.release.prerelease = true; }],
  ["missing publication date", (value) => { value.liveRelease.published_at = null; }],
  ["mutable release", (value) => { value.liveRelease.immutable = false; }],
  ["replaced release", (value) => { value.liveRelease.id = 43; }],
  ["unsupported release target", (value) => { value.liveRelease.target_commitish = "feature"; }],
  ["wrong workflow", (value) => { value.workflowRef = `${publisherRepository}/.github/workflows/other.yml@${value.ref}`; }],
  ["branch execution", (value) => { value.ref = "refs/heads/main"; }],
  ["private package", (value) => { value.manifest.private = true; }],
  ["wrong package name", (value) => { value.manifest.name = "@celestial-0/cstacked"; }],
  ["restricted access", (value) => { value.manifest.publishConfig.access = "restricted"; }],
  ["wrong registry", (value) => { value.manifest.publishConfig.registry = "https://example.com"; }],
  ["wrong source identity", (value) => { value.manifest.repository.url = "git+https://github.com/someone/CStacked.git"; }],
])("rejects %s", (_description, change) => {
  const releaseCandidate = createReleaseCandidate();
  // Keep event and current API state independent for changes in either direction.
  releaseCandidate.liveRelease = { ...releaseCandidate.liveRelease };
  change(releaseCandidate);
  expect(() => assertRelease(releaseCandidate)).toThrow();
});

test("initial version remains on the separately authorized staged bootstrap path", () => {
  const releaseCandidate = createReleaseCandidate();
  releaseCandidate.manifest.version = "0.0.1";
  releaseCandidate.event.release.tag_name = "v0.0.1";
  releaseCandidate.liveRelease = { ...releaseCandidate.event.release };
  releaseCandidate.ref = "refs/tags/v0.0.1";
  releaseCandidate.workflowRef = `${publisherRepository}/.github/workflows/release.yml@${releaseCandidate.ref}`;
  expect(() => assertRelease(releaseCandidate)).toThrow("staged bootstrap");
});

const expectedHandoff = { filename: "cstacked-0.0.2.tgz", integrity: "sha512-approved", sha256: "approved", version: "0.0.2", source: sourceSha, releaseId: 42 };
const expectedDigest = { integrity: expectedHandoff.integrity, sha256: expectedHandoff.sha256 };
const releaseReceipt = { ...expectedHandoff, name: npmPackageName };
test("handoff accepts the build job's exact tarball and identity", () => {
  expect(() => assertReleaseReceipt(releaseReceipt, expectedHandoff, expectedDigest)).not.toThrow();
});
test.each([
  ["changed archive", { ...releaseReceipt }, { ...expectedDigest, integrity: "sha512-changed" }],
  ["changed receipt", { ...releaseReceipt, integrity: "sha512-changed" }, expectedDigest],
  ["changed SHA-256", { ...releaseReceipt }, { ...expectedDigest, sha256: "changed" }],
  ["wrong commit", { ...releaseReceipt, source: "b".repeat(40) }, expectedDigest],
  ["wrong release", { ...releaseReceipt, releaseId: 43 }, expectedDigest],
  ["wrong version", { ...releaseReceipt, version: "0.0.3" }, expectedDigest],
  ["wrong name", { ...releaseReceipt, name: "@celestial-0/cstacked" }, expectedDigest],
])("handoff rejects %s", (_description, value, observed) => {
  expect(() => assertReleaseReceipt(value, expectedHandoff, observed)).toThrow();
});
test("handoff rejects traversal before addressing the tarball", () => {
  expect(() => assertReleaseReceipt(releaseReceipt, { ...expectedHandoff, filename: "../outside.tgz" }, expectedDigest)).toThrow("unsafe");
});

function isMapping(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function mapping(value: unknown): Record<string, unknown> {
  if (!isMapping(value)) throw new Error("Expected fixture mapping");
  return value;
}

function loadWorkflow(workflowName: string) {
  const document = mapping(Bun.YAML.parse(readFileSync(new URL(`../.github/workflows/${workflowName}.yml`, import.meta.url), "utf8")));
  const jobs = Object.fromEntries(Object.entries(mapping(document.jobs)).map(([name, value]) => {
    const job = mapping(value);
    if (!Array.isArray(job.steps)) throw new Error("Expected workflow steps");
    const steps = job.steps.map((value: unknown) => {
      const step = mapping(value);
      if (step.uses !== undefined && typeof step.uses !== "string") throw new Error("Expected action ref string");
      if (step.run !== undefined && typeof step.run !== "string") throw new Error("Expected command string");
      return { uses: step.uses, run: step.run };
    });
    return [name, { ...job, permissions: job.permissions, environment: job.environment, "runs-on": job["runs-on"], steps }];
  }));
  return { permissions: document.permissions, on: mapping(document.on), jobs };
}
test("workflow authority is confined to the stable release publisher", () => {
  const validationWorkflow = loadWorkflow("validate");
  const releaseWorkflow = loadWorkflow("release");
  expect(validationWorkflow.permissions).toEqual({ contents: "read" });
  expect(validationWorkflow.on.pull_request).toBeDefined();
  expect(validationWorkflow.on.pull_request_target).toBeUndefined();
  expect(releaseWorkflow.on).toEqual({ release: { types: ["published"] } });
  expect(releaseWorkflow.permissions).toEqual({ contents: "read" });
  expect(releaseWorkflow.jobs.build.permissions).toEqual({ contents: "read" });
  expect(releaseWorkflow.jobs.publish.permissions).toEqual({ contents: "read", "id-token": "write" });
  expect(releaseWorkflow.jobs.publish.environment).toBe("npm");
  for (const document of [validationWorkflow, releaseWorkflow]) {
    for (const job of Object.values(document.jobs)) expect(job["runs-on"]).toBe("ubuntu-26.04");
  }
  const actionRefs = [validationWorkflow, releaseWorkflow].flatMap((document) => Object.values(document.jobs)
    .flatMap((job) => job.steps.flatMap((step) => step.uses ? [step.uses] : [])));
  const expectedActionRefs = [
    "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
    "actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce",
    "oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6",
    "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9",
    "actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333",
  ];
  expect(actionRefs.every((ref) => expectedActionRefs.includes(ref))).toBe(true);
  for (const ref of expectedActionRefs) expect(actionRefs).toContain(ref);
  const publishCommands = releaseWorkflow.jobs.publish.steps.map((step) => step.run ?? "").join("\n");
  expect(publishCommands).toContain("--ignore-scripts");
  expect(publishCommands).toContain("--access public");
  expect(publishCommands).toContain("--provenance");
  expect(publishCommands).toContain('npm publish "$TARBALL"');
  expect(publishCommands).toContain("bun scripts/release.ts validate");
  expect(publishCommands).toContain("bun scripts/release.ts handoff");
  expect(publishCommands).not.toMatch(/npm (?:pack|install)|bun (?:test|run)/);
  for (const document of [validationWorkflow, releaseWorkflow]) {
    const commands = Object.values(document.jobs).flatMap((job) => job.steps.map((step) => step.run ?? "")).join("\n");
    expect(commands).not.toMatch(/\bnode\s+scripts\//);
    expect(commands.match(/bun scripts\/release\.ts verify --dir/g)).toHaveLength(1);
    expect(commands).toContain("bun run check");
  }
});

const sandboxes: string[] = [];
afterEach(() => {
  for (const directory of sandboxes.splice(0)) rmSync(directory, { recursive: true, force: true });
});

test("real tarball survives capture and separate-job verification, while replaced bytes fail", () => {
  const temporaryRoot = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Temp", "opencode") : tmpdir();
  const directory = mkdtempSync(join(temporaryRoot, "cstacked-release-"));
  sandboxes.push(directory);
  const sourceRoot = join(directory, "source");
  const packedRoot = join(directory, "packed");
  const handoffRoot = join(directory, "handoff");
  mkdirSync(join(sourceRoot, "scripts"), { recursive: true });
  mkdirSync(join(packedRoot, "package"), { recursive: true });
  mkdirSync(handoffRoot);
  for (const script of ["release.ts", "release-artifact.ts", "skill-layout.ts", "skill-package.ts"]) {
    cpSync(new URL(`../scripts/${script}`, import.meta.url), join(sourceRoot, "scripts", script));
  }
  const packageFiles = ["README.md", "adapters/README.md", ...Array.from({ length: 17 }, (_, index) => `skills/skill-${index}/SKILL.md`),
    ...Array.from({ length: 17 }, (_, index) => `skills/engineering/skill-${index + 17}/SKILL.md`)];
  const fixtureManifest = { ...packageManifest, files: packageFiles };
  writeFileSync(join(sourceRoot, "package.json"), JSON.stringify(fixtureManifest));
  writeFileSync(join(packedRoot, "package", "package.json"), JSON.stringify(fixtureManifest));
  for (const path of packageFiles) {
    for (const packageRoot of [sourceRoot, join(packedRoot, "package")]) {
      const destination = join(packageRoot, path);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, "Approved release contents.\n");
    }
  }
  writeFileSync(join(packedRoot, "package", "README.md"), "Approved release contents.\n");
  const archiveFilename = expectedHandoff.filename;
  function createArchive() {
    const result = spawnSync("tar", ["-czf", join(handoffRoot, archiveFilename), "-C", packedRoot,
      ...["package.json", ...packageFiles].map((path) => `package/${path}`)], { encoding: "utf8" });
    if (result.error) throw result.error;
    expect(result.status).toBe(0);
  }
  createArchive();
  expect(assertNpmArchive(sourceRoot, join(handoffRoot, archiveFilename)).files).toEqual(["package.json", ...packageFiles].sort());
  const eventPath = join(directory, "event.json");
  const outputPath = join(directory, "output.txt");
  writeFileSync(eventPath, JSON.stringify({ release: releaseFixture }));
  writeFileSync(outputPath, "");
  const releaseEnv = { ...process.env, GITHUB_EVENT_PATH: eventPath, GITHUB_SHA: sourceSha, GITHUB_OUTPUT: outputPath };
  function runReleaseAction(action: string, overrides: NodeJS.ProcessEnv = {}) {
    const result = spawnSync(process.execPath, [join(sourceRoot, "scripts", "release.ts"), action, handoffRoot], {
      env: { ...releaseEnv, ...overrides }, encoding: "utf8",
    });
    if (result.error) throw result.error;
    return { status: result.status, output: result.stdout + result.stderr };
  }
  const captured = runReleaseAction("capture");
  expect(captured.status).toBe(0);
  const outputs = Object.fromEntries(readFileSync(outputPath, "utf8").trim().split("\n").map((line) => {
    const separator = line.indexOf("=");
    return [line.slice(0, separator), line.slice(separator + 1)];
  }));
  const independentOutputs = { EXPECTED_FILENAME: outputs.filename, EXPECTED_INTEGRITY: outputs.integrity, EXPECTED_SHA256: outputs.sha256 };
  expect(runReleaseAction("handoff", independentOutputs).status).toBe(0);
  const artifactManifest = { package: npmPackageName, name: npmPackageName, version: packageManifest.version,
    archive: join(handoffRoot, archiveFilename), sha256: outputs.sha256, integrity: outputs.integrity,
    files: ["package.json", ...packageFiles].sort(),
    skills: expectedNpmInventory(sourceRoot).skills };
  writeFileSync(join(handoffRoot, "artifact-manifest.json"), JSON.stringify(artifactManifest));
  expect(checkNpmArtifact(sourceRoot, handoffRoot).sha256).toBe(outputs.sha256);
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
    expect(() => checkNpmArtifact(sourceRoot, handoffRoot)).toThrow();
  }
  writeFileSync(join(handoffRoot, "artifact-manifest.json"), JSON.stringify({ ...artifactManifest, skills: ["wrong-skill"] }));
  expect(() => checkNpmArtifact(sourceRoot, handoffRoot)).toThrow("skill inventory differs");
  rmSync(join(handoffRoot, "artifact-manifest.json"));
  // Valid archive, same manifest/version: only the content bytes have changed.
  writeFileSync(join(packedRoot, "package", "README.md"), "Replaced release contents.\n");
  createArchive();
  const changed = runReleaseAction("handoff", independentOutputs);
  expect(changed.status).toBe(1);
  expect(changed.output).toContain("integrity mismatch");
});

test.each<[unknown]>([[null], [[]], [42], ["release"]])("external release validators reject malformed JSON values %j", (value) => {
  expect(() => assertReleaseManifest(value)).toThrow();
  expect(() => assertRelease(value)).toThrow();
  expect(() => assertReleaseReceipt(value, expectedHandoff, expectedDigest)).toThrow();
});
