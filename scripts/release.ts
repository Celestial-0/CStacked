#!/usr/bin/env bun
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  NPM_PACKAGE_NAME as npmPackageName,
  NPM_REGISTRY as npmRegistry,
  PUBLISHER_REPOSITORY as publisherRepository,
} from "./release/contract.ts";
import {
  assertNpmArchive,
  assertPackageManifest,
  packNpmArtifact,
  type ValidatedPackageManifest,
} from "./release/archive.ts";
import { verifyNpmArtifact } from "./release/consumer.ts";
import { ensure } from "./release/process.ts";
import { isMapping } from "./skill-package.ts";

const sourceRoot = dirname(import.meta.dirname);
const commit = /^[a-f0-9]{40}$/;
const receiptName = "release-integrity.json";
type ReleaseManifest = ValidatedPackageManifest;

function record(value: unknown, message: string): Record<string, unknown> {
  ensure(isMapping(value), message);
  return value;
}

function releaseEvent() {
  const path = process.env.GITHUB_EVENT_PATH;
  ensure(typeof path === "string", "release event path is required");
  const event = record(JSON.parse(readFileSync(path, "utf8")), "release event must be a JSON object");
  const release = record(event.release, "release metadata is required");
  ensure(Number.isSafeInteger(release.id) && typeof release.id === "number" && release.id > 0, "invalid release ID");
  ensure(typeof release.tag_name === "string", "release tag is required");
  return { ...event, release: { ...release, id: release.id, tag_name: release.tag_name } };
}

export function assertReleaseManifest(manifest: unknown): asserts manifest is ReleaseManifest {
  assertPackageManifest(manifest);
}

export function assertRelease(input: unknown) {
  const { event: eventValue, liveRelease: liveReleaseValue, manifest, sha, head, tagCommit, onMain, repo, ref, workflowRef } = record(input, "release candidate must be an object");
  const event = record(eventValue, "release event must be an object");
  const liveRelease = record(liveReleaseValue, "live release must be an object");
  assertReleaseManifest(manifest);
  ensure(repo === publisherRepository && isMapping(event.repository) && event.repository.full_name === publisherRepository && event.repository.private === false,
    `release requires the public ${publisherRepository} repository`);
  ensure(event.action === "published", "only release:published is supported");
  ensure(typeof sha === "string" && commit.test(sha) && head === sha && tagCommit === sha, "release SHA, checkout, and live tag must identify the same commit");
  ensure(onMain === true, "release commit must be approved through protected main");
  const release = record(event.release, "release ID is missing or invalid");
  ensure(Number.isSafeInteger(release.id) && typeof release.id === "number" && release.id > 0, "release ID is missing or invalid");
  ensure(release.tag_name === `v${manifest.version}`, "release tag must exactly match the stable package version");
  ensure(ref === `refs/tags/${release.tag_name}`, "workflow ref must be the stable release tag");
  ensure(workflowRef === `${publisherRepository}/.github/workflows/release.yml@${ref}`, "unexpected release workflow identity");
  for (const value of [release, liveRelease]) {
    ensure(value?.id === release.id && value.tag_name === release.tag_name, "release identity changed");
    ensure(value.draft === false && value.prerelease === false && typeof value.published_at === "string"
      && Number.isFinite(Date.parse(value.published_at)), "draft, prerelease, or unpublished releases are unsupported");
    ensure(value.target_commitish === "main" || value.target_commitish === sha, "release target must be main or the exact approved SHA");
  }
  ensure(liveRelease.immutable === true, "stable publication requires an immutable GitHub Release");
}

function command(executable: string, args: string[]) {
  const result = spawnSync(executable, args, { cwd: sourceRoot, encoding: "utf8" });
  if (result.error) throw result.error;
  ensure(result.status === 0, `${executable} failed: ${result.stderr?.trim() || result.stdout?.trim() || result.status}`);
  return result.stdout.trim();
}

async function github(path: string): Promise<Record<string, unknown>> {
  ensure(process.env.GH_TOKEN, "read-only GitHub token is required");
  const response = await fetch(`https://api.github.com/repos/${publisherRepository}/${path}`, {
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${process.env.GH_TOKEN}`, "X-GitHub-Api-Version": "2022-11-28" },
  });
  ensure(response.ok, `GitHub read failed (${response.status})`);
  return record(await response.json(), "GitHub response must be a JSON object");
}

async function validate() {
  ensure(process.env.GITHUB_EVENT_NAME === "release", "only the release event is supported");
  const event = releaseEvent();
  const manifest: unknown = JSON.parse(readFileSync(join(sourceRoot, "package.json"), "utf8"));
  // Validate before using the tag in a URL or a Git argument.
  assertReleaseManifest(manifest);
  ensure(event.release?.tag_name === `v${manifest.version}`, "release tag/version mismatch");
  ensure(Number.isSafeInteger(event.release.id) && event.release.id > 0, "invalid release ID");
  const liveRelease = await github(`releases/${event.release.id}`);
  let object = record((await github(`git/ref/tags/${encodeURIComponent(event.release.tag_name)}`)).object, "tag must resolve to a commit");
  for (let depth = 0; object.type === "tag" && depth < 5; depth++) {
    ensure(typeof object.sha === "string" && commit.test(object.sha), "invalid tag object SHA");
    object = record((await github(`git/tags/${object.sha}`)).object, "tag must resolve to a commit");
  }
  ensure(object.type === "commit", "tag must resolve to a commit");
  const sha = process.env.GITHUB_SHA;
  ensure(typeof sha === "string" && commit.test(sha), "invalid event commit SHA");
  command("git", ["fetch", "--no-tags", "origin", "+refs/heads/main:refs/remotes/origin/main"]);
  const ancestry = spawnSync("git", ["merge-base", "--is-ancestor", sha, "refs/remotes/origin/main"], { cwd: sourceRoot });
  assertRelease({ event, liveRelease, manifest, sha, tagCommit: object.sha,
    head: command("git", ["rev-parse", "HEAD"]), onMain: ancestry.status === 0,
    repo: process.env.GITHUB_REPOSITORY, ref: process.env.GITHUB_REF, workflowRef: process.env.GITHUB_WORKFLOW_REF });
  // The package must already exist; never bootstrap it or reuse a version here.
  const packageURL = `${npmRegistry}/${encodeURIComponent(npmPackageName)}`;
  ensure((await fetch(packageURL)).status === 200, "npm package must already exist before direct OIDC publishing");
  ensure((await fetch(`${packageURL}/${manifest.version}`)).status === 404, "release version exists or registry availability is uncertain");
  console.log(`PASS stable release identity: ${manifest.version} at ${sha}.`);
  console.log("EXTERNAL GATE: maintainer-reviewed private matched-runtime trials and blind grading must have passed before tag creation; CI cannot verify them.");
}

function artifactDirectory(location: string, create = false) {
  ensure(location && isAbsolute(location), "artifact directory must be an absolute external path");
  const directory = resolve(location);
  const inside = relative(sourceRoot, directory);
  ensure(inside && (inside.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) || isAbsolute(inside)), "artifacts must stay outside the source checkout");
  if (create && !existsSync(directory)) mkdirSync(directory, { recursive: true });
  const directoryInfo = lstatSync(directory);
  ensure(directoryInfo.isDirectory() && !directoryInfo.isSymbolicLink(), "artifact directory must be ordinary");
  return directory;
}

function output(values: Record<string, string>) {
  if (process.env.GITHUB_OUTPUT) {
    for (const [key, value] of Object.entries(values)) appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
  }
}

function capture(location: string) {
  const directory = artifactDirectory(location);
  const archives = readdirSync(directory).filter((name) => name.endsWith(".tgz"));
  ensure(archives.length === 1, "expected exactly one prebuilt tarball");
  const filename = archives[0];
  ensure(/^cstacked-[0-9]+\.[0-9]+\.[0-9]+\.tgz$/.test(filename), "unexpected tarball filename");
  const event = releaseEvent();
  const checked = assertNpmArchive(sourceRoot, join(directory, filename), { mode: "workspace" });
  ensure(filename === `cstacked-${checked.manifest.version}.tgz`, "tarball filename must match the release version");
  const receipt = {
    filename,
    sha256: checked.sha256,
    integrity: checked.integrity,
    version: checked.manifest.version,
    name: npmPackageName,
    source: process.env.GITHUB_SHA,
    releaseId: event.release.id,
  };
  writeFileSync(join(directory, receiptName), `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx" });
  output({ filename, integrity: checked.integrity, sha256: checked.sha256 });
  console.log(`PASS frozen tarball: ${filename}, ${checked.integrity}`);
}

export function assertReleaseReceipt(receiptValue: unknown, expectedValue: unknown, digestValue: unknown) {
  const receipt = record(receiptValue, "artifact receipt must be a JSON object");
  const { filename, integrity, sha256, version, source, releaseId } = record(expectedValue, "approved artifact identity is required");
  const digest = record(digestValue, "artifact digest is required");
  ensure(typeof filename === "string" && basename(filename) === filename && /^cstacked-[0-9]+\.[0-9]+\.[0-9]+\.tgz$/.test(filename), "unsafe artifact filename");
  ensure(receipt.name === npmPackageName && receipt.filename === filename && receipt.version === version
    && receipt.source === source && receipt.releaseId === releaseId, "artifact receipt does not match the approved release");
  ensure(receipt.integrity === integrity && digest.integrity === integrity && receipt.sha256 === sha256
    && digest.sha256 === sha256, "prebuilt tarball integrity mismatch");
}

function handoff(location: string) {
  const directory = artifactDirectory(location);
  const filename = process.env.EXPECTED_FILENAME;
  ensure(typeof filename === "string" && basename(filename) === filename, "missing or unsafe expected filename");
  ensure(JSON.stringify(readdirSync(directory).sort()) === JSON.stringify([filename, receiptName].sort()), "unexpected handoff files");
  const receipt: unknown = JSON.parse(readFileSync(join(directory, receiptName), "utf8"));
  const event = releaseEvent();
  const checked = assertNpmArchive(sourceRoot, join(directory, filename), { mode: "handoff" });
  assertReleaseReceipt(receipt, {
    filename,
    integrity: process.env.EXPECTED_INTEGRITY,
    sha256: process.env.EXPECTED_SHA256,
    version: checked.manifest.version,
    source: process.env.GITHUB_SHA,
    releaseId: event.release.id,
  }, { sha256: checked.sha256, integrity: checked.integrity });
  output({ tarball: join(directory, filename) });
  console.log(`PASS exact build-job tarball: ${filename}.`);
}

if (import.meta.main) {
  try {
    const [action, ...args] = process.argv.slice(2);
    const usage = "Usage: bun scripts/release.ts pack --out DIR | verify --dir DIR [--handoff] | validate | capture DIR | handoff DIR";
    ensure(action && ["pack", "verify", "validate", "capture", "handoff"].includes(action), usage);
    const { values, positionals, tokens } = parseArgs({
      args,
      options: action === "pack"
        ? { out: { type: "string" } }
        : action === "verify" ? { dir: { type: "string" }, handoff: { type: "boolean" } } : {},
      strict: true,
      allowPositionals: action === "capture" || action === "handoff",
      tokens: true,
    });
    const optionNames = (tokens ?? []).flatMap((token) => token.kind === "option" ? [token.name] : []);
    ensure(new Set(optionNames).size === optionNames.length, "duplicate release option");
    if (action === "validate") await validate();
    else if (action === "capture" || action === "handoff") {
      ensure(positionals.length === 1, usage);
      if (action === "capture") capture(positionals[0]!);
      else handoff(positionals[0]!);
    } else if (action === "pack") {
      ensure(typeof values.out === "string" && values.out.length > 0, usage);
      assertReleaseManifest(JSON.parse(readFileSync(join(sourceRoot, "package.json"), "utf8")));
      await packNpmArtifact(sourceRoot, artifactDirectory(values.out, true));
    } else if (action === "verify") {
      ensure(typeof values.dir === "string" && values.dir.length > 0, usage);
      assertReleaseManifest(JSON.parse(readFileSync(join(sourceRoot, "package.json"), "utf8")));
      verifyNpmArtifact(sourceRoot, artifactDirectory(values.dir), {
        archiveMode: values.handoff ? "handoff" : "workspace",
      });
    }
  } catch (error) {
    console.error(`FAIL release: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
