#!/usr/bin/env bun
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assertNpmArchive, packNpmArtifact, verifyNpmArtifact } from "./release-artifact.ts";

export const publisherRepository = "Celestial-0/CStacked";
export const npmPackageName = "cstacked";
export const npmRegistry = "https://registry.npmjs.org";
const sourceRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const stableVersion = /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)$/;
const commit = /^[a-f0-9]{40}$/;
const receiptName = "release-integrity.json";
const ensure: (condition: unknown, message: string) => asserts condition = (condition, message) => { if (!condition) throw new Error(message); };
const isMapping = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
type ReleaseManifest = Record<string, unknown> & { name: string; version: string };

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
  ensure(isMapping(manifest), "package manifest must be a JSON object");
  ensure(manifest.name === npmPackageName, `package name must be ${npmPackageName}`);
  ensure(typeof manifest.version === "string" && manifest.version.trim() === manifest.version
    && manifest.version.length <= 256 && stableVersion.test(manifest.version)
    && manifest.version.split(".").every((part) => Number.isSafeInteger(Number(part))), "package version must be canonical stable SemVer");
  ensure(manifest.private !== true, "private packages cannot be released");
  const publishConfig = record(manifest.publishConfig, "publishConfig.access must explicitly be public");
  ensure(publishConfig.access === "public", "publishConfig.access must explicitly be public");
  ensure(publishConfig.registry === npmRegistry || publishConfig.registry === `${npmRegistry}/`, `publishConfig.registry must be ${npmRegistry}`);
  ensure(isMapping(manifest.repository) && manifest.repository.url === `git+https://github.com/${publisherRepository}.git`, "package repository identity does not match the publisher");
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
  ensure(manifest.version !== "0.0.1", "0.0.1 uses the separately authorized staged bootstrap, not direct OIDC");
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

export function inspectReleaseTarball(path: string, manifest: unknown) {
  assertReleaseManifest(manifest);
  const tarballInfo = lstatSync(path);
  ensure(tarballInfo.isFile() && !tarballInfo.isSymbolicLink(), "tarball must be an ordinary file");
  const bytes = readFileSync(path);
  const packed: unknown = JSON.parse(command("tar", ["-xOf", path, "package/package.json"]));
  assertReleaseManifest(packed);
  ensure(packed.version === manifest.version, "packed version differs from release source");
  return { sha256: createHash("sha256").update(bytes).digest("hex"),
    integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}` };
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
  const manifest: unknown = JSON.parse(readFileSync(join(sourceRoot, "package.json"), "utf8"));
  assertReleaseManifest(manifest);
  ensure(filename === `cstacked-${manifest.version}.tgz`, "tarball filename must match the release version");
  const event = releaseEvent();
  const digest = inspectReleaseTarball(join(directory, filename), manifest);
  assertNpmArchive(sourceRoot, join(directory, filename));
  const receipt = { filename, ...digest, version: manifest.version, name: npmPackageName, source: process.env.GITHUB_SHA, releaseId: event.release.id };
  writeFileSync(join(directory, receiptName), `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx" });
  output({ filename, integrity: digest.integrity, sha256: digest.sha256 });
  console.log(`PASS frozen tarball: ${filename}, ${digest.integrity}`);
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
  const manifest: unknown = JSON.parse(readFileSync(join(sourceRoot, "package.json"), "utf8"));
  assertReleaseManifest(manifest);
  const event = releaseEvent();
  const digest = inspectReleaseTarball(join(directory, filename), manifest);
  assertNpmArchive(sourceRoot, join(directory, filename));
  assertReleaseReceipt(receipt, { filename, integrity: process.env.EXPECTED_INTEGRITY, sha256: process.env.EXPECTED_SHA256,
    version: manifest.version, source: process.env.GITHUB_SHA, releaseId: event.release.id }, digest);
  output({ tarball: join(directory, filename) });
  console.log(`PASS exact build-job tarball: ${filename}.`);
}

function specs() {
  const scratch = join(sourceRoot, ".scratch");
  let checked = 0;
  if (existsSync(scratch)) {
    for (const entry of readdirSync(scratch, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const spec = join(scratch, entry.name, "spec.md");
      const tickets = join(scratch, entry.name, "issues");
      if (existsSync(spec) && existsSync(tickets)) {
        console.log(command(process.execPath, [join(sourceRoot, "scripts/validate-spec-tickets.ts"), "--spec", spec, "--tickets", tickets]));
        checked++;
      }
    }
  }
  console.log(`PASS applicable in-repository spec/ticket graphs: ${checked}. Private parent-workspace records are outside this checkout; the full tests exercise the validator.`);
}

if (import.meta.main) {
  try {
    const [action, option, location, ...extra] = process.argv.slice(2);
    ensure(!extra.length, "unexpected arguments");
    if (action === "validate" && !option) await validate();
    else if (action === "capture" && option && !location) capture(option);
    else if (action === "handoff" && option && !location) handoff(option);
    else if (action === "specs" && !option) specs();
    else if (action === "pack" && option === "--out" && location) {
      assertReleaseManifest(JSON.parse(readFileSync(join(sourceRoot, "package.json"), "utf8")));
      packNpmArtifact(sourceRoot, artifactDirectory(location, true));
    } else if (action === "verify" && option === "--dir" && location) {
      assertReleaseManifest(JSON.parse(readFileSync(join(sourceRoot, "package.json"), "utf8")));
      verifyNpmArtifact(sourceRoot, artifactDirectory(location));
    } else throw new Error("Usage: bun scripts/release.ts pack --out DIR | verify --dir DIR | validate | specs | capture DIR | handoff DIR");
  } catch (error) {
    console.error(`FAIL release: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
