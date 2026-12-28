#!/usr/bin/env bun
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
} from "./release/archive.ts";
import { verifyNpmArtifact } from "./release/consumer.ts";
import { ensure, isMapping, run, runWithResult } from "./release/process.ts";

export { assertPackageManifest as assertReleaseManifest } from "./release/archive.ts";

export type ReleaseCommand =
  | { readonly action: "validate" }
  | { readonly action: "capture"; readonly dir: string }
  | { readonly action: "handoff"; readonly dir: string }
  | { readonly action: "pack"; readonly out: string }
  | { readonly action: "verify"; readonly dir: string };

const sourceRoot = dirname(import.meta.dirname);
const commit = /^[a-f0-9]{40}$/;
const receiptName = "release-integrity.json";
const releaseUsage = "Usage: bun scripts/release.ts pack --out DIR | verify --dir DIR | validate | capture DIR | handoff DIR";

function record(value: unknown, message: string): Record<string, unknown> {
  ensure(isMapping(value), message);
  return value;
}

function tagPushEvent(value: unknown): Record<string, unknown> & { ref: string } {
  const event = record(value, "tag push event must be a JSON object");
  ensure(typeof event.ref === "string" && event.ref.startsWith("refs/tags/"), "pushed ref must be a tag");
  ensure(event.created === true && event.deleted === false && event.forced === false && event.before === "0".repeat(40),
    "only new tag pushes are supported; tag updates and deletions cannot publish");
  return { ...event, ref: event.ref };
}

function releaseEvent() {
  ensure(process.env.GITHUB_EVENT_NAME === "push", "only the tag push event is supported");
  const path = process.env.GITHUB_EVENT_PATH;
  ensure(typeof path === "string" && path.length > 0, "release event path is required");
  return tagPushEvent(JSON.parse(readFileSync(path, "utf8")));
}

export function parseReleaseArgs(argv: string[]): ReleaseCommand {
  const [action, ...args] = argv;
  ensure(action && ["pack", "verify", "validate", "capture", "handoff"].includes(action), releaseUsage);
  const { values, positionals, tokens } = parseArgs({
    args,
    options: action === "pack"
      ? { out: { type: "string" } }
      : action === "verify" ? { dir: { type: "string" } } : {},
    strict: true,
    allowPositionals: action === "capture" || action === "handoff",
    tokens: true,
  });
  const optionNames = (tokens ?? []).flatMap((token) => token.kind === "option" ? [token.name] : []);
  ensure(new Set(optionNames).size === optionNames.length, "duplicate release option");
  if (action === "validate") return { action: "validate" };
  if (action === "capture" || action === "handoff") {
    ensure(positionals.length === 1 && positionals[0]!.length > 0, releaseUsage);
    return { action, dir: positionals[0]! };
  }
  if (action === "pack") {
    ensure(typeof values.out === "string" && values.out.length > 0, releaseUsage);
    return { action: "pack", out: values.out };
  }
  ensure(typeof values.dir === "string" && values.dir.length > 0, releaseUsage);
  return { action: "verify", dir: values.dir };
}

export function assertRelease(input: unknown) {
  const { eventName, event: eventValue, manifest, sha, head, tagCommit, tagMessage, tagVerified, onMain, repo, ref, workflowRef } = record(input, "release candidate must be an object");
  ensure(eventName === "push", "only the tag push event is supported");
  const event = tagPushEvent(eventValue);
  assertPackageManifest(manifest);
  ensure(repo === publisherRepository && isMapping(event.repository) && event.repository.full_name === publisherRepository && event.repository.private === false,
    `release requires the public ${publisherRepository} repository`);
  ensure(typeof sha === "string" && commit.test(sha) && head === sha && tagCommit === sha, "release SHA, checkout, and live tag must identify the same commit");
  ensure(tagVerified === true, "release tag must have a GitHub-verified signature");
  ensure(typeof tagMessage === "string", "release requires a signed annotated tag");
  const tagLines = new Set(tagMessage.split(/\r?\n/).map((line) => line.trim()));
  ensure(tagLines.has("CSTACKED-PRIVATE-TRIALS: PASS") && tagLines.has("CSTACKED-BLIND-GRADING: PASS"),
    "signed release tag must attest that private matched-runtime trials and blind grading passed");
  ensure(onMain === true, "release commit must be approved through protected main");
  ensure(event.ref === `refs/tags/v${manifest.version}`, "pushed tag must exactly match the stable package version");
  ensure(ref === event.ref, "workflow ref must be the stable release tag");
  ensure(workflowRef === `${publisherRepository}/.github/workflows/release.yml@${ref}`, "unexpected release workflow identity");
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
  const event = releaseEvent();
  const manifest: unknown = JSON.parse(readFileSync(join(sourceRoot, "package.json"), "utf8"));
  // Validate before using the tag in a URL or a Git argument.
  assertPackageManifest(manifest);
  const tag = `v${manifest.version}`;
  ensure(event.ref === `refs/tags/${tag}` && process.env.GITHUB_REF === event.ref, "release tag/version mismatch");
  const reference = record((await github(`git/ref/tags/${encodeURIComponent(tag)}`)).object, "tag must resolve to an annotated tag");
  ensure(reference.type === "tag" && typeof reference.sha === "string" && commit.test(reference.sha),
    "release requires a signed annotated tag with private-gate attestations");
  const tagObject = await github(`git/tags/${reference.sha}`);
  const verification = record(tagObject.verification, "release tag signature verification is required");
  const tagMessage = tagObject.message;
  const object = record(tagObject.object, "annotated tag must resolve directly to a commit");
  ensure(object.type === "commit" && typeof object.sha === "string" && commit.test(object.sha), "tag must resolve to a commit");
  const sha = process.env.GITHUB_SHA;
  ensure(typeof sha === "string" && commit.test(sha), "invalid event commit SHA");
  run("git", ["fetch", "--no-tags", "origin", "+refs/heads/main:refs/remotes/origin/main"], sourceRoot);
  const ancestry = runWithResult("git", ["merge-base", "--is-ancestor", sha, "refs/remotes/origin/main"], sourceRoot);
  assertRelease({ eventName: process.env.GITHUB_EVENT_NAME, event, manifest, sha, tagCommit: object.sha,
    tagMessage, tagVerified: verification.verified === true,
    head: run("git", ["rev-parse", "HEAD"], sourceRoot).trim(), onMain: ancestry.status === 0,
    repo: process.env.GITHUB_REPOSITORY, ref: process.env.GITHUB_REF, workflowRef: process.env.GITHUB_WORKFLOW_REF });
  // The package must already exist; never bootstrap it or reuse a version here.
  const packageURL = `${npmRegistry}/${encodeURIComponent(npmPackageName)}`;
  ensure((await fetch(packageURL)).status === 200, "npm package must already exist before direct OIDC publishing");
  ensure((await fetch(`${packageURL}/${manifest.version}`)).status === 404, "release version exists or registry availability is uncertain");
  console.log(`PASS stable release identity: ${manifest.version} at ${sha}.`);
  console.log("PASS private matched-runtime trials and blind grading: the GitHub-verified tag contains both maintainer attestations; evidence stays private.");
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
  ensure(event.ref === `refs/tags/v${checked.manifest.version}` && process.env.GITHUB_REF === event.ref, "release tag/version mismatch");
  const receipt = {
    filename,
    sha256: checked.sha256,
    integrity: checked.integrity,
    version: checked.manifest.version,
    name: npmPackageName,
    source: process.env.GITHUB_SHA,
    ref: event.ref,
  };
  writeFileSync(join(directory, receiptName), `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx" });
  output({ filename, integrity: checked.integrity, sha256: checked.sha256 });
  console.log(`PASS frozen tarball: ${filename}, ${checked.integrity}`);
}

export function assertReleaseReceipt(receiptValue: unknown, expectedValue: unknown, digestValue: unknown) {
  const receipt = record(receiptValue, "artifact receipt must be a JSON object");
  const { filename, integrity, sha256, version, source, ref } = record(expectedValue, "approved artifact identity is required");
  const digest = record(digestValue, "artifact digest is required");
  ensure(typeof filename === "string" && basename(filename) === filename && /^cstacked-[0-9]+\.[0-9]+\.[0-9]+\.tgz$/.test(filename), "unsafe artifact filename");
  ensure(filename === `cstacked-${version}.tgz` && ref === `refs/tags/v${version}` && typeof source === "string" && commit.test(source),
    "approved artifact must identify the stable tag and source commit");
  ensure(receipt.name === npmPackageName && receipt.filename === filename && receipt.version === version
    && receipt.source === source && receipt.ref === ref, "artifact receipt does not match the approved release");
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
  ensure(process.env.GITHUB_REF === event.ref, "workflow ref must be the stable release tag");
  assertReleaseReceipt(receipt, {
    filename,
    integrity: process.env.EXPECTED_INTEGRITY,
    sha256: process.env.EXPECTED_SHA256,
    version: checked.manifest.version,
    source: process.env.GITHUB_SHA,
    ref: event.ref,
  }, { sha256: checked.sha256, integrity: checked.integrity });
  output({ tarball: join(directory, filename) });
  console.log(`PASS exact build-job tarball: ${filename}.`);
}

if (import.meta.main) {
  try {
    const parsed = parseReleaseArgs(process.argv.slice(2));
    if (parsed.action === "validate") await validate();
    else if (parsed.action === "capture") capture(parsed.dir);
    else if (parsed.action === "handoff") handoff(parsed.dir);
    else if (parsed.action === "pack") await packNpmArtifact(sourceRoot, artifactDirectory(parsed.out, true));
    else await verifyNpmArtifact(sourceRoot, artifactDirectory(parsed.dir));
  } catch (error) {
    console.error(`FAIL release: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
