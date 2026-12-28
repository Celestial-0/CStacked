import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { CleanupStatus } from "./schema.ts";
import { isRecord } from "./schema.ts";

export const CONFIG_FILENAMES = [
  "lean-toolchain",
  "lakefile.lean",
  "lakefile.toml",
  "lake-manifest.json",
] as const;

const SKIPPED_COPY_DIRS = new Set([".git", ".lake", "node_modules"]);

const ALLOWED_ENV_KEYS = new Set([
  "PATH",
  "Path",
  "HOME",
  "USERPROFILE",
  "TMP",
  "TEMP",
  "TMPDIR",
  "LANG",
  "LC_ALL",
  "LC_CTYPE",
  "SystemRoot",
  "WINDIR",
  "ComSpec",
  "PATHEXT",
]);

export function buildCleanEnv(
  baseEnv: Readonly<Record<string, string | undefined>>,
  options: { readonly sysroot?: string; readonly tempDir?: string; readonly path?: string },
): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const key of ALLOWED_ENV_KEYS) {
    const val = baseEnv[key];
    if (val !== undefined) clean[key] = val;
  }
  if (options.path !== undefined) {
    clean.PATH = options.path;
    delete clean.Path;
  }
  if (options.sysroot !== undefined) {
    clean.LEAN_SYSROOT = options.sysroot;
  }
  if (options.tempDir !== undefined) {
    clean.TMP = options.tempDir;
    clean.TEMP = options.tempDir;
    clean.TMPDIR = options.tempDir;
  }
  return clean;
}

export interface DetectedPackage {
  readonly root: string;
  readonly isLakePackage: boolean;
  readonly toolchainPath?: string;
}

export function detectLakePackage(targetFilePath: string): DetectedPackage {
  const absTarget = resolve(targetFilePath);
  let current = dirname(absTarget);
  let toolchainPath: string | undefined;

  while (true) {
    const candidateToolchain = join(current, "lean-toolchain");
    if (!toolchainPath && existsSync(candidateToolchain)) {
      toolchainPath = candidateToolchain;
    }
    if (existsSync(join(current, "lakefile.lean")) || existsSync(join(current, "lakefile.toml"))) {
      return { root: current, isLakePackage: true, toolchainPath };
    }
    if (existsSync(join(current, ".git"))) {
      return { root: current, isLakePackage: false, toolchainPath };
    }
    const parent = dirname(current);
    if (parent === current) {
      return { root: dirname(absTarget), isLakePackage: false, toolchainPath };
    }
    current = parent;
  }
}

function toPosix(rel: string): string {
  return rel.split(sep).join("/");
}

export function copyTreeRealOnly(srcDir: string, dstDir: string): { readonly ok: true; readonly files: readonly string[] } | { readonly ok: false; readonly error: string } {
  const copiedFiles: string[] = [];

  const visit = (currentSrc: string, currentDst: string): string | undefined => {
    const rootStat = lstatSync(currentSrc);
    if (rootStat.isSymbolicLink()) {
      return `The audit cannot copy the symlink or junction at ${currentSrc}.`;
    }
    if (!rootStat.isDirectory()) {
      return `The audit expected a directory at ${currentSrc}.`;
    }
    mkdirSync(currentDst, { recursive: true });
    const entries = readdirSync(currentSrc, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      if (SKIPPED_COPY_DIRS.has(entry.name)) continue;
      const srcPath = join(currentSrc, entry.name);
      const dstPath = join(currentDst, entry.name);
      const stat = lstatSync(srcPath);
      if (stat.isSymbolicLink()) {
        return `The audit cannot copy the symlink or junction at ${srcPath}.`;
      }
      if (stat.isDirectory()) {
        const err = visit(srcPath, dstPath);
        if (err) return err;
      } else if (stat.isFile()) {
        copyFileSync(srcPath, dstPath);
        copiedFiles.push(toPosix(relative(srcDir, srcPath)));
      } else {
        return `The audit can copy only ordinary files and directories. It cannot copy ${srcPath}.`;
      }
    }
    return undefined;
  };

  try {
    const error = visit(resolve(srcDir), resolve(dstDir));
    if (error) return { ok: false, error };
    copiedFiles.sort();
    return { ok: true, files: copiedFiles };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export function sha256File(path: string): string {
  return `sha256:${createHash("sha256").update(readFileSync(path)).digest("hex")}`;
}

export function insideDirectory(root: string, path: string): boolean {
  const rel = relative(root, path);
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`);
}

// The source copy excludes .lake. Copy only the selected packages and libraries.
// Examine each directory in the path for junctions.
export function copyLakeDirectory(sourceRoot: string, workspace: DisposableWorkspace, dir: string): void {
  if (!insideDirectory(workspace.path, dir)) throw new Error(`Lake directory outside the workspace: ${dir}`);
  const rel = relative(workspace.path, dir);
  if (!rel.split(sep).includes(".lake")) return; // Ordinary source directories were already copied.
  let src = sourceRoot;
  for (const part of rel.split(sep)) {
    src = join(src, part);
    const stat = lstatSync(src, { throwIfNoEntry: false });
    if (!stat) return; // A previously unbuilt library is allowed.
    if (stat.isSymbolicLink()) throw new Error(`The audit cannot copy the Lake symlink or junction at ${src}.`);
    if (!stat.isDirectory()) throw new Error(`Expected Lake directory: ${src}`);
  }
  const copied = copyTreeRealOnly(src, dir);
  if (!copied.ok) throw new Error(copied.error);
}

// Even with `--no-build`, Lake can fetch Git packages. Use local paths in a
// separate file to override the locked entries. Keep the audited manifest intact.
export function prepareLakePackages(sourceRoot: string, workspace: DisposableWorkspace): string[] {
  const file = join(workspace.path, "lake-manifest.json");
  if (!existsSync(file)) throw new Error("The project has no lake-manifest.json. The audit cannot let Lake create the manifest and resolve dependencies.");
  const manifest: unknown = JSON.parse(readFileSync(file, "utf8"));
  if (!isRecord(manifest)) throw new Error("Invalid lake-manifest.json.");
  const entries = manifest.packages ?? [];
  if (!Array.isArray(entries)) throw new Error("Invalid Lake manifest package list.");
  const packagesDir = manifest.packagesDir ?? ".lake/packages";
  if (typeof packagesDir !== "string") throw new Error("Invalid Lake packages directory.");
  const packages = [];
  for (const entry of entries) {
    if (!isRecord(entry) || typeof entry.name !== "string" || !entry.name || /[\\/]/.test(entry.name)) {
      throw new Error("Invalid or unsupported Lake package entry.");
    }
    const cached = entry.type === "git" || entry.copy === true;
    const path = cached ? join(packagesDir, entry.name) : entry.dir;
    if (typeof path !== "string" || (entry.type !== "path" && entry.type !== "git")) {
      throw new Error(`Unsupported Lake package source for ${entry.name}.`);
    }
    const root = resolve(workspace.path, path);
    const subDir = entry.type === "git" ? entry.subDir ?? "." : ".";
    if (typeof subDir !== "string") throw new Error(`Invalid Lake subdirectory for ${entry.name}.`);
    const dir = resolve(root, subDir);
    if (!insideDirectory(workspace.path, root) || !insideDirectory(root, dir) || dir === workspace.path) {
      throw new Error(`Lake package outside the disposable workspace: ${path}`);
    }
    for (const config of [entry.configFile, entry.manifestFile]) {
      if (config != null && (typeof config !== "string" || !insideDirectory(dir, resolve(dir, config)))) {
        throw new Error(`Lake configuration outside package ${entry.name}.`);
      }
    }
    copyLakeDirectory(sourceRoot, workspace, dir);
    if (!existsSync(dir)) throw new Error(`The local Lake dependency ${entry.name} is missing. The audit did not try to download it.`);
    if (entry.type === "git") {
      const checkout = join(sourceRoot, relative(workspace.path, root));
      if (typeof entry.rev !== "string" || !existsSync(join(checkout, ".git")) || readGitRevision(checkout) !== entry.rev) {
        throw new Error(`Local Lake dependency ${entry.name} does not match its locked revision.`);
      }
    }
    packages.push({ ...entry, type: "path", copy: false, dir: toPosix(relative(workspace.path, dir)) });
  }
  if (!packages.length) return [];
  const overrides = join(workspace.tempDir, "local-packages.json");
  writeFileSync(overrides, JSON.stringify({ version: "1.3.0", packages }));
  return [`--packages=${overrides}`];
}

export function hashConfigFiles(rootDir: string): Record<string, string> {
  const hashes: Record<string, string> = {};
  for (const name of CONFIG_FILENAMES) {
    const full = join(rootDir, name);
    try {
      const stat = lstatSync(full);
      if (stat.isFile() && !stat.isSymbolicLink()) {
        hashes[name] = sha256File(full);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return hashes;
}

export function hashAuditedFiles(rootDir: string): Record<string, string> {
  const hashes: Record<string, string> = {};
  const visit = (dir: string): void => {
    const entries = readdirSync(dir, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      if (SKIPPED_COPY_DIRS.has(entry.name)) continue;
      const full = join(dir, entry.name);
      const stat = lstatSync(full);
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) {
        visit(full);
      } else if (stat.isFile()) {
        const rel = toPosix(relative(rootDir, full));
        if (rel.toLowerCase().endsWith(".lean") || (CONFIG_FILENAMES as readonly string[]).includes(entry.name)) {
          hashes[rel] = sha256File(full);
        }
      }
    }
  };
  visit(resolve(rootDir));
  return Object.fromEntries(Object.keys(hashes).sort().map((key) => [key, hashes[key]!]));
}

export function detectConfigMutations(
  before: Readonly<Record<string, string>>,
  afterDir: string,
): readonly string[] {
  return changedInputs(before, hashConfigFiles(afterDir));
}

function changedInputs(before: Readonly<Record<string, string>>, after: Readonly<Record<string, string>>): string[] {
  const mutations: string[] = [];
  const allKeys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of [...allKeys].sort()) {
    if (before[key] === after[key]) continue;
    const change = before[key] === undefined ? "created" : after[key] === undefined ? "deleted" : "modified";
    mutations.push(`Audited input ${change} during execution: ${key}`);
  }
  return mutations;
}

export function readGitRevision(dir: string): string | undefined {
  const res = spawnSync("git", ["rev-parse", "HEAD"], {
    cwd: dir,
    shell: false,
    encoding: "utf8",
    timeout: 5000,
    env: buildCleanEnv(process.env, {}),
  });
  if (res.error || res.status !== 0) return undefined;
  const sha = res.stdout?.trim();
  return sha && /^[0-9a-f]{40}$/i.test(sha) ? sha : undefined;
}

export function killProcessTree(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (process.platform === "win32") {
    const res = spawnSync("taskkill", ["/pid", String(pid), "/t", "/f"], {
      shell: false,
      stdio: "ignore",
      timeout: 10000,
    });
    return res.error === undefined && (res.status === 0 || res.status === 128);
  }
  try {
    process.kill(-pid, "SIGKILL");
    return true;
  } catch {
    try {
      process.kill(pid, "SIGKILL");
      return true;
    } catch {
      return false;
    }
  }
}

export interface SupervisedProcessOptions {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string>>;
  readonly timeoutMs?: number;
  readonly maxOutputBytes?: number;
  readonly signal?: AbortSignal;
  readonly onChildSpawned?: (pid: number) => void;
}

export interface SupervisedProcessResult {
  readonly exitCode: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly timedOut: boolean;
  readonly cancelled: boolean;
  readonly truncated: boolean;
  readonly treeKillAttempted: boolean;
  readonly error?: string;
}

export async function runSupervisedProcess(
  command: string,
  args: readonly string[],
  options: SupervisedProcessOptions,
): Promise<SupervisedProcessResult> {
  const timeoutMs = options.timeoutMs ?? 60000;
  const maxOutputBytes = options.maxOutputBytes ?? 4 * 1024 * 1024;

  return new Promise<SupervisedProcessResult>((resolvePromise) => {
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let outputBytes = 0;
    let truncated = false;
    let timedOut = false;
    let cancelled = false;
    let treeKillAttempted = false;
    let settled = false;

    const child = spawn(command, [...args], {
      cwd: options.cwd,
      env: { ...options.env },
      shell: false,
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
    });

    if (child.pid !== undefined) {
      options.onChildSpawned?.(child.pid);
    }

    const terminateTree = () => {
      if (child.pid !== undefined && !treeKillAttempted) {
        treeKillAttempted = true;
        killProcessTree(child.pid);
      }
    };

    const appendChunk = (target: Buffer[], chunk: Buffer) => {
      if (outputBytes >= maxOutputBytes) {
        truncated = true;
        return;
      }
      const remaining = maxOutputBytes - outputBytes;
      if (chunk.length > remaining) {
        target.push(chunk.subarray(0, remaining));
        outputBytes += remaining;
        truncated = true;
      } else {
        target.push(chunk);
        outputBytes += chunk.length;
      }
    };

    child.stdout?.on("data", (chunk: Buffer) => appendChunk(stdoutChunks, chunk));
    child.stderr?.on("data", (chunk: Buffer) => appendChunk(stderrChunks, chunk));

    const timer = setTimeout(() => {
      timedOut = true;
      terminateTree();
    }, timeoutMs);

    const onAbort = () => {
      cancelled = true;
      terminateTree();
    };
    if (options.signal) {
      if (options.signal.aborted) {
        onAbort();
      } else {
        options.signal.addEventListener("abort", onAbort, { once: true });
      }
    }

    const finish = (exitCode: number | null, signal: NodeJS.Signals | null, error?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onAbort);
      resolvePromise({
        exitCode,
        signal,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
        timedOut,
        cancelled,
        truncated,
        treeKillAttempted,
        error,
      });
    };

    child.once("error", (err) => finish(null, null, err.message));
    child.once("close", (code, sig) => finish(code, sig));
  });
}

export interface DisposableWorkspace {
  readonly path: string;
  readonly targetPath: string;
  readonly targetRelative: string;
  readonly gitRevision?: string;
  readonly fileHashes: Readonly<Record<string, string>>;
  readonly configHashesBefore: Readonly<Record<string, string>>;
  readonly tempDir: string;
}

export interface DisposableWorkspaceOutcome<T> {
  readonly ok: boolean;
  readonly value?: T;
  readonly error?: string;
  readonly mutations: readonly string[];
  readonly cleanupStatus: CleanupStatus;
  readonly workspacePath?: string;
  readonly fileHashes: Readonly<Record<string, string>>;
  readonly gitRevision?: string;
}

export async function withDisposableWorkspace<T>(
  sourceRoot: string,
  targetFile: string,
  fn: (workspace: DisposableWorkspace) => Promise<T>,
  registerCleanup?: (cleanup: () => void) => void,
): Promise<DisposableWorkspaceOutcome<T>> {
  const absSource = resolve(sourceRoot);
  const absTarget = resolve(targetFile);
  const relTarget = relative(absSource, absTarget);
  if (isAbsolute(relTarget) || relTarget.startsWith("..") || relTarget === "") {
    return {
      ok: false,
      error: `Target file ${absTarget} is not inside source root ${absSource}.`,
      mutations: [],
      cleanupStatus: "not-needed",
      fileHashes: {},
    };
  }

  const workspaceRoot = mkdtempSync(join(tmpdir(), "lean-audit-ws-"));
  const removeWorkspace = (): CleanupStatus => {
    try {
      rmSync(workspaceRoot, { recursive: true, force: true });
      return existsSync(workspaceRoot) ? "failed" : "removed";
    } catch {
      return "failed";
    }
  };
  let gitRevision: string | undefined;
  let fileHashes: Readonly<Record<string, string>> = {};
  let value: T | undefined;
  let error: string | undefined;
  let mutations: readonly string[] = [];
  let cleanupStatus: CleanupStatus = "retained";
  try {
    registerCleanup?.(removeWorkspace);
    // Lake expands Windows short paths when it reports its search paths.
    const canonicalRoot = realpathSync.native(workspaceRoot);
    const copyDir = join(canonicalRoot, "src");
    const childTempDir = join(canonicalRoot, "tmp");
    mkdirSync(childTempDir, { recursive: true });
    const copied = copyTreeRealOnly(absSource, copyDir);
    if (!copied.ok) throw new Error(copied.error);
    gitRevision = readGitRevision(absSource);
    fileHashes = hashAuditedFiles(copyDir);
    const configHashesBefore = Object.fromEntries(CONFIG_FILENAMES.filter((name) => Object.hasOwn(fileHashes, name))
      .map((name) => [name, fileHashes[name]!]));
    try {
      value = await fn({
        path: copyDir,
        targetPath: join(copyDir, relTarget),
        targetRelative: toPosix(relTarget),
        gitRevision,
        fileHashes,
        configHashesBefore,
        tempDir: childTempDir,
      });
    } finally {
      mutations = changedInputs(fileHashes, hashAuditedFiles(copyDir));
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  } finally {
    cleanupStatus = removeWorkspace();
  }

  return {
    ok: error === undefined && mutations.length === 0 && cleanupStatus === "removed",
    value,
    error,
    mutations,
    cleanupStatus,
    workspacePath: workspaceRoot,
    fileHashes,
    gitRevision,
  };
}
