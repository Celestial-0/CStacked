import { spawnSync } from "node:child_process";
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const repoRoot = dirname(dirname(import.meta.dirname));

let cachedRepoVersion: string | undefined;

export function readRepoVersion(): string {
  if (cachedRepoVersion === undefined) {
    const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")) as { version?: unknown };
    if (typeof pkg.version !== "string" || pkg.version.trim().length === 0) {
      throw new Error(`Expected non-empty version in ${join(repoRoot, "package.json")}`);
    }
    cachedRepoVersion = pkg.version;
  }
  return cachedRepoVersion;
}

const sandboxes: string[] = [];
const cleanups: Array<() => void> = [];

export function cleanupWorkspaces(): void {
  for (const cleanup of cleanups.splice(0).reverse()) {
    try {
      cleanup();
    } catch {
      // Best-effort cleanup before removing temp directories.
    }
  }
  for (const dir of sandboxes.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function createSandbox(prefix = "cstacked-test-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  sandboxes.push(dir);
  return dir;
}

export interface CliWorkspace {
  readonly root: string;
  readonly projectDir: string;
  readonly homeDir: string;
}

export function createWorkspace(prefix = "cstacked-test-"): CliWorkspace {
  const root = createSandbox(prefix);
  const projectDir = join(root, "project");
  const homeDir = join(root, "home");
  mkdirSync(projectDir, { recursive: true });
  mkdirSync(homeDir, { recursive: true });
  return { root, projectDir, homeDir };
}

export function put(root: string, relativePath: string, contents: string | Buffer): void {
  const destination = join(root, ...relativePath.split("/"));
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, contents);
}

export function linkDir(target: string, linkPath: string): void {
  mkdirSync(dirname(linkPath), { recursive: true });
  symlinkSync(target, linkPath, process.platform === "win32" ? "junction" : "dir");
}

const STRIPPED_SUBPROCESS_ENV_KEYS = new Set([
  "CLAUDE_CONFIG_DIR",
  "CODEX_HOME",
  "XDG_CONFIG_HOME",
]);

export function cleanSubprocessEnv(
  overrides: Readonly<Record<string, string | undefined>> = {},
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    const upper = key.toUpperCase();
    if (STRIPPED_SUBPROCESS_ENV_KEYS.has(upper) || upper.startsWith("NPM_CONFIG_")) {
      continue;
    }
    env[key] = value;
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete env[key];
    } else {
      env[key] = value;
    }
  }
  return env;
}

function makeOnce(fn: () => void): () => void {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    fn();
  };
}

/**
 * Deny read permission on `targetPath` and return an idempotent cleanup callback,
 * or `null` if the current user/environment bypasses read-deny ACLs (e.g. POSIX root
 * or elevated Windows runners). The cleanup callback is also registered with
 * `cleanupWorkspaces()` as a safety net.
 */
export function denyReadPermission(targetPath: string, isDirectory?: boolean): (() => void) | null {
  const targetIsDir = isDirectory ?? lstatSync(targetPath).isDirectory();
  if (process.platform === "win32") {
    const res = spawnSync("icacls", [targetPath, "/deny", "*S-1-1-0:(R)"], { encoding: "utf8" });
    if (res.status !== 0) return null;
    const restore = makeOnce(() => {
      spawnSync("icacls", [targetPath, "/remove:d", "*S-1-1-0"], { encoding: "utf8" });
    });
    try {
      if (targetIsDir) {
        readdirSync(targetPath);
      } else {
        readFileSync(targetPath);
      }
      // Elevated Windows runners (e.g. SeBackupPrivilege) bypass read-deny ACLs like POSIX root.
      restore();
      return null;
    } catch {
      cleanups.push(restore);
      return restore;
    }
  }
  if (typeof process.getuid === "function" && process.getuid() === 0) {
    return null;
  }
  chmodSync(targetPath, 0o000);
  const restore = makeOnce(() => {
    chmodSync(targetPath, targetIsDir ? 0o700 : 0o600);
  });
  cleanups.push(restore);
  return restore;
}

/**
 * Deny write permission on directory `dirPath` and return an idempotent cleanup callback,
 * or `null` if the current user/environment bypasses write-deny ACLs (e.g. POSIX root
 * or elevated Windows runners). The cleanup callback is also registered with
 * `cleanupWorkspaces()` as a safety net.
 */
export function denyWritePermission(dirPath: string): (() => void) | null {
  if (process.platform === "win32") {
    const res = spawnSync("icacls", [dirPath, "/deny", "*S-1-1-0:(W,DC,AD,WD)"], { encoding: "utf8" });
    if (res.status !== 0) return null;
    const restore = makeOnce(() => {
      spawnSync("icacls", [dirPath, "/remove:d", "*S-1-1-0"], { encoding: "utf8" });
    });
    const probeDir = join(dirPath, ".cstacked-perm-probe");
    try {
      mkdirSync(probeDir);
      rmSync(probeDir, { recursive: true, force: true });
      // Elevated Windows runners (e.g. SeRestorePrivilege) bypass write-deny ACLs like POSIX root.
      restore();
      return null;
    } catch {
      cleanups.push(restore);
      return restore;
    }
  }
  if (typeof process.getuid === "function" && process.getuid() === 0) {
    return null;
  }
  chmodSync(dirPath, 0o555);
  const restore = makeOnce(() => {
    chmodSync(dirPath, 0o700);
  });
  cleanups.push(restore);
  return restore;
}
