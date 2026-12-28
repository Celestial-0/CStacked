import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  CANDIDATE_LEAN_VERSION,
  VERIFIED_LEAN_VERSIONS,
  assertSafeLakeCommand,
  parseLeanToolchain,
  resolveLocalToolchain,
} from "../skills/engineering/formal-verification/scripts/preflight.ts";
import {
  buildCleanEnv,
  copyTreeRealOnly,
  detectLakePackage,
  prepareLakePackages,
  runSupervisedProcess,
  withDisposableWorkspace,
} from "../skills/engineering/formal-verification/scripts/isolate.ts";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function makeTemp(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeFakeBinDir(root: string, names: readonly string[]): string {
  const binDir = join(root, "bin");
  mkdirSync(binDir, { recursive: true });
  for (const name of names) {
    writeFileSync(join(binDir, name), "offline-placeholder", { mode: 0o755 });
  }
  return binDir;
}

test("shipped Lean allowlist pins live-verified v4.37.1", () => {
  expect(VERIFIED_LEAN_VERSIONS).toEqual(["v4.37.1"]);
  expect(CANDIDATE_LEAN_VERSION).toBe("v4.37.1");
});

test("parseLeanToolchain accepts one pin line and rejects blank, multiline, or URL values", () => {
  const ok = parseLeanToolchain("leanprover/lean4:v4.37.1\n");
  expect(ok.ok).toBe(true);
  if (ok.ok) {
    expect(ok.pin).toBe("v4.37.1");
    expect(ok.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
  }
  expect(parseLeanToolchain("").ok).toBe(false);
  expect(parseLeanToolchain("   \n").ok).toBe(false);
  expect(parseLeanToolchain("v4.37.1\nv4.36.0\n").ok).toBe(false);
  expect(parseLeanToolchain("https://example.invalid/lean.tgz").ok).toBe(false);
});

test("assertSafeLakeCommand blocks network and update invocations", () => {
  expect(assertSafeLakeCommand(["env", "lean", "Demo.lean"]).ok).toBe(true);
  expect(assertSafeLakeCommand(["update"]).ok).toBe(false);
  expect(assertSafeLakeCommand(["build", "--update"]).ok).toBe(false);
  expect(assertSafeLakeCommand(["get", "https://example.invalid"]).ok).toBe(false);
});

test("preflight skips both version probes for an unsupported pin and checks both tools for an allowed pin", () => {
  const sysroot = makeTemp("lean-pin-");
  const ext = process.platform === "win32" ? ".exe" : "";
  const bin = makeFakeBinDir(sysroot, [`lean${ext}`, `lake${ext}`, `leanchecker${ext}`]);
  const lean = join(bin, `lean${ext}`);
  const lake = join(bin, `lake${ext}`);
  const toolchainPath = join(sysroot, "lean-toolchain");
  const probes: string[][] = [];
  let lakeVersion = "4.37.1";
  const options = {
    toolchainPath,
    env: { LEAN_SYSROOT: sysroot },
    probeVersion(path: string, args: readonly string[]) {
      probes.push([path, ...args]);
      const output = path === lake ? `Lake version 5.0.0-src (Lean version ${lakeVersion})` : "Lean (version 4.37.1, commit abc)";
      return { ok: true, output };
    },
  };

  writeFileSync(toolchainPath, "leanprover/lean4:v4.36.0\n");
  const blocked = resolveLocalToolchain(options);
  expect(probes).toEqual([]);
  expect(blocked.ok).toBe(false);
  expect(blocked.evidence).toMatchObject({
    toolchainRaw: "leanprover/lean4:v4.36.0", toolchainPin: "v4.36.0",
    allowlistStatus: "untested", resolutionSource: "LEAN_SYSROOT",
  });
  expect(blocked.evidence.toolchainDigest).toMatch(/^sha256:[0-9a-f]{64}$/);
  expect(blocked.evidence.leanVersion).toBeUndefined();
  expect(blocked.evidence.lakeVersion).toBeUndefined();
  expect(blocked.reasons.join(" ")).toMatch(/lean-toolchain.*v4\.36\.0.*allowlist.*v4\.37\.1/);

  writeFileSync(toolchainPath, "leanprover/lean4:v4.37.1\n");
  const allowed = resolveLocalToolchain(options);
  expect(probes).toEqual([[lean, "--version"], [lake, "--version"]]);
  expect(allowed.ok).toBe(true);
  expect(allowed.evidence.allowlistStatus).toBe("verified");
  expect(allowed.evidence.leancheckerPath).toBeDefined();

  probes.length = 0;
  lakeVersion = "4.36.0";
  const mismatch = resolveLocalToolchain(options);
  expect(probes).toEqual([[lean, "--version"], [lake, "--version"]]);
  expect(mismatch.ok).toBe(false);
  expect(mismatch.evidence.allowlistStatus).toBe("mismatched");
});

test.each([
  ["4.36.0", ["v4.36.0"], "verified", 2],
  ["v4.37.1", ["v4.36.0"], "untested", 0],
  ["v4.37.1", [], "untested", 0],
  ["v4.37.1", ["v4.36.0", "v4.37.1"], "mismatched", 2],
  [undefined, ["v4.36.0"], "verified", 2],
  [undefined, undefined, "untested", 2],
  ["v4.36.0\nv4.37.1", ["v4.36.0"], "mismatched", 0],
] as const)("PATH with pin %p and allowlist %p gives %s after %d probes", (toolchainContent, verifiedVersions, status, count) => {
  const ext = process.platform === "win32" ? ".exe" : "";
  const bin = makeFakeBinDir(makeTemp("lean-path-"), [`lean${ext}`, `lake${ext}`]);
  let probes = 0;
  const result = resolveLocalToolchain({
    toolchainContent, verifiedVersions, env: { PATH: bin },
    probeVersion() {
      probes++;
      return { ok: true, output: "Lean (version 4.36.0, commit old)" };
    },
  });
  expect(probes).toBe(count);
  expect(result.ok).toBe(status === "verified");
  expect(result.evidence.allowlistStatus).toBe(status);
});

test("PATH never borrows leanchecker from a second toolchain", () => {
  const ext = process.platform === "win32" ? ".exe" : "";
  const bin = makeFakeBinDir(makeTemp("selected-"), [`lean${ext}`, `lake${ext}`]);
  const other = makeFakeBinDir(makeTemp("other-"), [`leanchecker${ext}`]);
  const resolve = () => resolveLocalToolchain({
    env: { PATH: [bin, other].join(delimiter) },
    probeVersion: () => ({ ok: true, output: "Lean (version 4.37.1)" }),
  });
  const selected = resolve();
  expect(selected.ok).toBe(true);
  expect(selected.evidence.leancheckerPath).toBeUndefined();
  expect(selected.evidence.leancheckerVersion).toBeUndefined();
  const checker = join(bin, `leanchecker${ext}`);
  writeFileSync(checker, "", { mode: 0o755 });
  expect(resolve().evidence.leancheckerPath).toBe(checker);
});

test("offline resolver matrix covers LEAN_SYSROOT, PATH, missing binaries and prereleases", () => {
  const winSysroot = makeTemp("lean-win-sysroot-");
  const winExt = process.platform === "win32" ? ".exe" : "";
  makeFakeBinDir(winSysroot, [`lean${winExt}`, `lake${winExt}`, `leanchecker${winExt}`]);

  const matchingProbe = () => ({ ok: true, output: "Lean (version 4.37.1, x86_64-unknown-none, commit abc, Release)" });
  const preReleaseProbe = () => ({ ok: true, output: "Lean (version 4.38.0-rc2, x86_64-unknown-none, commit abc, Release)" });

  // The allowlist excludes v4.38.0-rc2.
  const rcBlocked = resolveLocalToolchain({
    toolchainContent: "leanprover/lean4:v4.38.0-rc2\n",
    env: { LEAN_SYSROOT: winSysroot },
    verifiedVersions: ["v4.37.1"],
    probeVersion: preReleaseProbe,
  });
  expect(rcBlocked.ok).toBe(false);
  expect(rcBlocked.evidence.allowlistStatus).toBe("untested");

  // Without LEAN_SYSROOT, the audit searches PATH.
  const fromPath = resolveLocalToolchain({
    toolchainContent: "leanprover/lean4:v4.37.1\n",
    env: { PATH: join(winSysroot, "bin") },
    verifiedVersions: ["v4.37.1"],
    probeVersion: matchingProbe,
  });
  expect(fromPath.ok).toBe(true);
  expect(fromPath.evidence.resolutionSource).toBe("PATH");

  // If LEAN_SYSROOT contains Lean without Lake, the audit stops.
  const incompleteSysroot = makeTemp("lean-incomplete-");
  makeFakeBinDir(incompleteSysroot, [`lean${winExt}`]);
  const missingLake = resolveLocalToolchain({
    toolchainContent: "leanprover/lean4:v4.37.1\n",
    env: { LEAN_SYSROOT: incompleteSysroot },
    verifiedVersions: ["v4.37.1"],
    probeVersion: matchingProbe,
  });
  expect(missingLake.ok).toBe(false);
  expect(missingLake.evidence.allowlistStatus).toBe("missing");

  // The audit rejects a relative path for LEAN_SYSROOT.
  const relativeSysroot = resolveLocalToolchain({
    toolchainContent: "leanprover/lean4:v4.37.1\n",
    env: { LEAN_SYSROOT: "./relative/sysroot" },
    verifiedVersions: ["v4.37.1"],
    probeVersion: matchingProbe,
  });
  expect(relativeSysroot.ok).toBe(false);
});

test("buildCleanEnv drops proxies, ELAN_HOME, and unrelated secrets", () => {
  const clean = buildCleanEnv(
    {
      PATH: "/usr/bin",
      HTTPS_PROXY: "http://proxy.invalid:8080",
      HTTP_PROXY: "http://proxy.invalid:8080",
      ELAN_HOME: "/home/user/.elan",
      API_SECRET: "should-not-leak",
    },
    { sysroot: "/opt/lean", tempDir: "/tmp/lean-ws" },
  );
  expect(clean.LEAN_SYSROOT).toBe("/opt/lean");
  expect(clean.TMPDIR).toBe("/tmp/lean-ws");
  expect(clean.HTTPS_PROXY).toBeUndefined();
  expect(clean.HTTP_PROXY).toBeUndefined();
  expect(clean.ELAN_HOME).toBeUndefined();
  expect(clean.API_SECRET).toBeUndefined();
});

test("disposable workspace isolates Lake packages, rejects links, detects config mutation, and cleans up", async () => {
  const pkgDir = makeTemp("lean pkg with spaces ");
  writeFileSync(join(pkgDir, "lean-toolchain"), "leanprover/lean4:v4.37.1\n", "utf8");
  writeFileSync(join(pkgDir, "lakefile.toml"), 'name = "demo"\n', "utf8");
  writeFileSync(join(pkgDir, "lake-manifest.json"), '{"version":"1.1.0"}\n', "utf8");
  const target = join(pkgDir, "Demo.lean");
  writeFileSync(target, "theorem clean : True := trivial\n", "utf8");

  const detected = detectLakePackage(target);
  expect(detected.isLakePackage).toBe(true);
  expect(detected.root).toBe(pkgDir);

  let copyDirSeen = "";
  const okOutcome = await withDisposableWorkspace(pkgDir, target, async (ws) => {
    copyDirSeen = ws.path;
    expect(ws.path).not.toBe(pkgDir);
    writeFileSync(join(ws.path, ".lake-marker"), "inside-copy-only", "utf8");
    return "done";
  });
  expect(okOutcome.ok).toBe(true);
  expect(okOutcome.cleanupStatus).toBe("removed");
  expect(existsSync(copyDirSeen)).toBe(false);
  expect(existsSync(join(pkgDir, ".lake-marker"))).toBe(false);
  expect(okOutcome.fileHashes["Demo.lean"]).toMatch(/^sha256:/);
  expect(okOutcome.fileHashes["lakefile.toml"]).toMatch(/^sha256:/);

  // A change to the copied manifest blocks the audit. The original manifest stays intact.
  const mutatedOutcome = await withDisposableWorkspace(pkgDir, target, async (ws) => {
    writeFileSync(join(ws.path, "lake-manifest.json"), '{"version":"mutated"}\n', "utf8");
  });
  expect(mutatedOutcome.ok).toBe(false);
  expect(mutatedOutcome.mutations[0]).toContain("lake-manifest.json");
  expect(mutatedOutcome.cleanupStatus).toBe("removed");
  expect(readFileSync(join(pkgDir, "lake-manifest.json"), "utf8")).toBe('{"version":"1.1.0"}\n');

  // The copy operation rejects symlinks and Windows junctions.
  const linkPkg = makeTemp("lean-link-pkg-");
  const outside = makeTemp("lean-link-outside-");
  writeFileSync(join(outside, "Other.lean"), "theorem x : True := trivial\n", "utf8");
  symlinkSync(outside, join(linkPkg, "linked"), process.platform === "win32" ? "junction" : "dir");
  const rejected = copyTreeRealOnly(linkPkg, makeTemp("lean-copy-dest-"));
  expect(rejected.ok).toBe(false);
  if (!rejected.ok) expect(rejected.error).toContain("symlink or junction");
});

test("audited source changes invalidate the copy even when the command succeeds", async () => {
  const pkg = makeTemp("lean-mutated-source-");
  const target = join(pkg, "Demo.lean");
  const original = "theorem target : True := trivial\n";
  writeFileSync(target, original);
  mkdirSync(join(pkg, "Lib"));
  writeFileSync(join(pkg, "Lib", "Helper.lean"), original);

  const result = await withDisposableWorkspace(pkg, target, async (ws) => {
    writeFileSync(ws.targetPath, "theorem target : False := by sorry\n");
    rmSync(join(ws.path, "Lib", "Helper.lean"));
    writeFileSync(join(ws.path, "Lib", "New.lean"), original);
    writeFileSync(join(ws.path, "Demo.olean"), "build output");
  });
  expect(result.ok).toBe(false);
  expect(result.mutations).toHaveLength(3);
  for (const file of ["Demo.lean", "Lib/Helper.lean", "Lib/New.lean"]) {
    expect(result.mutations.some((message) => message.includes(file)), file).toBe(true);
  }
  expect(result.cleanupStatus).toBe("removed");
  expect(readFileSync(target, "utf8")).toBe(original);
  expect(existsSync(join(pkg, "Lib", "Helper.lean"))).toBe(true);
  expect(existsSync(join(pkg, "Lib", "New.lean"))).toBe(false);
});

test("Lake accepts canonical library paths when the temporary directory has an alias", () => {
  const pkg = makeTemp("lean-temp-alias-source-");
  const target = join(pkg, "Demo.lean");
  writeFileSync(target, "theorem clean : True := trivial\n");
  const library = join(pkg, ".lake", "build", "lib", "lean");
  mkdirSync(library, { recursive: true });
  writeFileSync(join(library, "Helper.olean"), "cached import");
  const realTemp = makeTemp("lean-temp-real-");
  const aliasParent = makeTemp("lean-temp-alias-");
  const alias = join(aliasParent, "tmp");
  symlinkSync(realTemp, alias, process.platform === "win32" ? "junction" : "dir");
  const aliases = [alias];
  if (process.platform === "win32") {
    const shortPath = spawnSync("cmd.exe", ["/d", "/c", "for %I in (.) do @echo %~fsI"], { cwd: realTemp, encoding: "utf8", timeout: 5000 });
    if (shortPath.error) throw shortPath.error;
    expect(shortPath.status, shortPath.stderr).toBe(0);
    const shortAlias = shortPath.stdout.trim();
    if (shortAlias !== realTemp) aliases.push(shortAlias);
  }
  const isolateUrl = pathToFileURL(join(import.meta.dirname, "../skills/engineering/formal-verification/scripts/isolate.ts")).href;
  const script = `
    import { join } from "node:path";
    import { readFileSync, realpathSync } from "node:fs";
    const { withDisposableWorkspace, copyLakeDirectory } = await import(${JSON.stringify(isolateUrl)});
    const result = await withDisposableWorkspace(${JSON.stringify(pkg)}, ${JSON.stringify(target)}, async (workspace) => {
      const output = join(realpathSync.native(workspace.path), ".lake", "build", "lib", "lean");
      copyLakeDirectory(${JSON.stringify(pkg)}, workspace, output);
      return readFileSync(join(output, "Helper.olean"), "utf8");
    });
    console.log(JSON.stringify(result));
  `;
  for (const temporaryAlias of aliases) {
    const result = spawnSync(process.execPath, ["--eval", script], {
      cwd: pkg,
      env: { ...process.env, TMPDIR: temporaryAlias, TMP: temporaryAlias, TEMP: temporaryAlias },
      encoding: "utf8",
      timeout: 20000,
    });
    if (result.error) throw result.error;
    expect(result.status, result.stderr).toBe(0);
    const outcome = JSON.parse(result.stdout);
    expect(outcome.ok, outcome.error).toBe(true);
    expect(outcome.value).toBe("cached import");
    expect(outcome.cleanupStatus).toBe("removed");
  }
  expect(readFileSync(join(library, "Helper.olean"), "utf8")).toBe("cached import");
});

test("Lake stages only local, locked inputs and rejects missing dependencies and links", async () => {
  const pkg = makeTemp("lean-local-deps-");
  const target = join(pkg, "Demo.lean");
  const manifest = join(pkg, "lake-manifest.json");
  writeFileSync(target, "theorem ok : True := trivial\n");
  writeFileSync(join(pkg, "lakefile.toml"), 'name = "demo"\n');
  const stage = () => withDisposableWorkspace(pkg, target, async (ws) => prepareLakePackages(pkg, ws));
  expect((await stage()).error).toContain("lake-manifest.json");
  const entry = { name: "dep", type: "path", dir: ".lake/packages/dep", inherited: false };
  const setDep = (dependency: object) => writeFileSync(manifest, JSON.stringify({ version: "1.3.0", packages: [dependency] }));
  setDep({ ...entry, dir: "../outside" });
  expect((await stage()).error).toContain("outside");
  setDep({ name: "dep", type: "git", url: "https://example.invalid/dep", rev: "a".repeat(40), inherited: false });
  expect((await stage()).ok).toBe(false);
  setDep(entry);
  const dep = join(pkg, ".lake", "packages", "dep");
  mkdirSync(dep, { recursive: true });
  writeFileSync(join(dep, "lakefile.toml"), 'name = "dep"\n');
  const staged = await withDisposableWorkspace(pkg, target, async (ws) => {
    prepareLakePackages(pkg, ws);
    return readFileSync(join(ws.path, entry.dir, "lakefile.toml"), "utf8");
  });
  expect(staged.value).toBe('name = "dep"\n');
  symlinkSync(makeTemp("other-"), join(dep, "link"), process.platform === "win32" ? "junction" : "dir");
  expect((await stage()).error).toContain("symlink or junction");
});

test("supervised process handles paths with spaces, output caps, timeouts, and process-tree cancellation", async () => {
  const work = makeTemp("lean proc with spaces ");
  const scriptPath = join(work, "child script.mjs");
  writeFileSync(
    scriptPath,
    'console.log("ok-arg:" + process.argv[2]); console.log("x".repeat(2000));\n',
    "utf8",
  );
  const res = await runSupervisedProcess(process.execPath, [scriptPath, "value with spaces"], {
    cwd: work,
    env: buildCleanEnv(process.env, { tempDir: work }),
    timeoutMs: 10000,
    maxOutputBytes: 512,
  });
  expect(res.exitCode).toBe(0);
  expect(res.stdout).toContain("ok-arg:value with spaces");
  expect(res.truncated).toBe(true);

  const sleeper = join(work, "sleeper.mjs");
  writeFileSync(
    sleeper,
    [
      'import { spawn } from "node:child_process";',
      'const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { stdio: "ignore" });',
      'console.log("GRANDCHILD:" + child.pid);',
      'setTimeout(() => {}, 30000);',
    ].join("\n"),
    "utf8",
  );
  const timedOut = await runSupervisedProcess(process.execPath, [sleeper], {
    cwd: work,
    env: buildCleanEnv(process.env, { tempDir: work }),
    timeoutMs: 400,
  });
  expect(timedOut.timedOut).toBe(true);
  expect(timedOut.treeKillAttempted).toBe(true);
  const grandchildMatch = timedOut.stdout.match(/GRANDCHILD:(\d+)/);
  if (grandchildMatch) {
    const grandchildPid = Number(grandchildMatch[1]);
    expect(() => process.kill(grandchildPid, 0)).toThrow();
  }

  const controller = new AbortController();
  setTimeout(() => controller.abort(), 300);
  const cancelled = await runSupervisedProcess(process.execPath, [sleeper], {
    cwd: work,
    env: buildCleanEnv(process.env, { tempDir: work }),
    timeoutMs: 10000,
    signal: controller.signal,
  });
  expect(cancelled.cancelled).toBe(true);
  expect(cancelled.treeKillAttempted).toBe(true);
});
