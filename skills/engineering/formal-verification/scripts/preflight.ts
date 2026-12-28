import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, posix, win32 } from "node:path";
import type { AllowlistStatus, ResolutionSource, ToolchainEvidence } from "./schema.ts";

/** First stable Lean 4 candidate pin (pre-releases such as v4.38.0-rc2 are excluded). */
export const CANDIDATE_LEAN_VERSION = "v4.37.1" as const;

/** This checks the release version. The audit guide records the platforms tested with live Lean. */
export const VERIFIED_LEAN_VERSIONS: readonly string[] = [
  "v4.37.1",
] as const;

export const DISALLOWED_LAKE_SUBCOMMANDS = new Set([
  "update",
  "get",
  "upload",
  "cache",
]);

export interface VersionProbeResult {
  readonly ok: boolean;
  readonly output: string;
  readonly error?: string;
}

export type VersionProbe = (binaryPath: string, args: readonly string[]) => VersionProbeResult;

export interface ToolchainResolveOptions {
  readonly toolchainPath?: string;
  readonly toolchainContent?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly platform?: NodeJS.Platform;
  readonly arch?: string;
  readonly verifiedVersions?: readonly string[];
  readonly probeVersion?: VersionProbe;
}

export interface PreflightResult {
  readonly ok: boolean;
  readonly evidence: ToolchainEvidence;
  readonly reasons: readonly string[];
}

export function normalizeLeanVersion(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed || /[\r\n\0]/.test(trimmed)) return undefined;
  const fromPin = trimmed.match(/^(?:leanprover\/lean4:)?v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/);
  if (fromPin) return `v${fromPin[1]}`;
  return undefined;
}

export function parseLeanToolchain(content: string): {
  readonly ok: true;
  readonly raw: string;
  readonly pin: string;
  readonly digest: string;
} | {
  readonly ok: false;
  readonly error: string;
} {
  const digest = `sha256:${createHash("sha256").update(content, "utf8").digest("hex")}`;
  const normalizedNewlines = content.replaceAll("\r\n", "\n");
  const lines = normalizedNewlines.endsWith("\n")
    ? normalizedNewlines.slice(0, -1).split("\n")
    : normalizedNewlines.split("\n");
  if (lines.length !== 1) {
    return { ok: false, error: `lean-toolchain must contain exactly one nonblank line (found ${lines.length} lines).` };
  }
  const raw = lines[0]!.trim();
  if (!raw) {
    return { ok: false, error: "lean-toolchain is blank." };
  }
  if (/^https?:\/\//i.test(raw) || raw.includes("://")) {
    return { ok: false, error: "lean-toolchain must not contain a network URL." };
  }
  const pin = normalizeLeanVersion(raw);
  if (!pin) {
    return { ok: false, error: `Unsupported lean-toolchain pin "${raw}". Specify one Lean 4 version, for example leanprover/lean4:v4.37.1.` };
  }
  return { ok: true, raw, pin, digest };
}

export function extractLeanVersionFromOutput(output: string): string | undefined {
  const parenMatch = output.match(/Lean\s*\(version\s+v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\b/i);
  if (parenMatch) return `v${parenMatch[1]}`;
  const lakeMatch = output.match(/\(Lean\s+version\s+v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\)/i);
  if (lakeMatch) return `v${lakeMatch[1]}`;
  const plainMatch = output.match(/\bLean\s+version\s+v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\b/i);
  if (plainMatch) return `v${plainMatch[1]}`;
  return undefined;
}

export function assertSafeLakeCommand(args: readonly string[]): { readonly ok: true } | { readonly ok: false; readonly error: string } {
  for (const arg of args) {
    if (arg === "--update" || arg === "-U" || arg.startsWith("--update=")) {
      return { ok: false, error: `The audit rejects the Lake flag "${arg}" because it requests a dependency update.` };
    }
    if (/^https?:\/\//i.test(arg)) {
      return { ok: false, error: `The audit does not accept the network URL "${arg}" as a Lake argument.` };
    }
  }
  const firstPositional = args.find((arg) => !arg.startsWith("-"));
  if (firstPositional !== undefined && DISALLOWED_LAKE_SUBCOMMANDS.has(firstPositional)) {
    return { ok: false, error: `The audit does not permit the Lake subcommand "${firstPositional}". Use local dependencies and the existing manifest.` };
  }
  return { ok: true };
}

export function defaultVersionProbe(binaryPath: string, args: readonly string[]): VersionProbeResult {
  const res = spawnSync(binaryPath, [...args], {
    shell: false,
    encoding: "utf8",
    timeout: 10000,
    maxBuffer: 1024 * 1024,
  });
  if (res.error) {
    return { ok: false, output: "", error: res.error.message };
  }
  const output = `${res.stdout ?? ""}${res.stderr ?? ""}`.trim();
  return res.status === 0
    ? { ok: true, output }
    : { ok: false, output, error: `Exited with status ${res.status ?? "null"}` };
}

function executableName(base: string, platform: NodeJS.Platform): string {
  return platform === "win32" ? `${base}.exe` : base;
}

function joinForPlatform(platform: NodeJS.Platform, ...parts: string[]): string {
  return platform === "win32" ? win32.join(...parts) : posix.join(...parts);
}

function isAbsoluteForPlatform(value: string, platform: NodeJS.Platform): boolean {
  return platform === "win32" ? win32.isAbsolute(value) : isAbsolute(value) && !/^[A-Za-z]:/.test(value);
}

function isUsableBinary(filePath: string, platform: NodeJS.Platform): boolean {
  try {
    const stat = lstatSync(filePath);
    if (!stat.isFile() || stat.isSymbolicLink()) return false;
    if (platform === "win32") return true;
    return (stat.mode & 0o111) !== 0;
  } catch {
    return false;
  }
}

function searchPathForBinary(base: string, pathVar: string | undefined, platform: NodeJS.Platform): string | undefined {
  if (!pathVar) return undefined;
  const separator = platform === "win32" ? ";" : ":";
  const fileName = executableName(base, platform);
  for (const rawEntry of pathVar.split(separator)) {
    const entry = rawEntry.trim().replace(/^"(.*)"$/, "$1");
    if (!entry) continue;
    const candidate = platform === "win32" ? win32.join(entry, fileName) : join(entry, fileName);
    if (isUsableBinary(candidate, platform)) return candidate;
  }
  return undefined;
}

function allowlistHint(versions: readonly string[]): string {
  return versions.length === 0
    ? "The configured allowlist contains no verified Lean versions."
    : `The audit accepts ${versions.join(", ")}.`;
}

export function resolveLocalToolchain(options: ToolchainResolveOptions): PreflightResult {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const arch = options.arch ?? process.arch;
  const verifiedVersions = options.verifiedVersions ?? VERIFIED_LEAN_VERSIONS;
  const probe = options.probeVersion ?? defaultVersionProbe;
  const reasons: string[] = [];

  let toolchainContent = options.toolchainContent;
  if (toolchainContent === undefined && options.toolchainPath !== undefined) {
    try {
      toolchainContent = readFileSync(options.toolchainPath, "utf8");
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        reasons: [`Cannot read lean-toolchain at ${options.toolchainPath}: ${msg}`],
        evidence: { resolutionSource: "none", os: platform, arch, allowlistStatus: "missing" },
      };
    }
  }

  let toolchainRaw: string | undefined;
  let toolchainPin: string | undefined;
  let toolchainDigest: string | undefined;
  if (toolchainContent !== undefined) {
    const parsed = parseLeanToolchain(toolchainContent);
    if (!parsed.ok) {
      return {
        ok: false,
        reasons: [parsed.error],
        evidence: { resolutionSource: "none", os: platform, arch, allowlistStatus: "mismatched" },
      };
    }
    toolchainRaw = parsed.raw;
    toolchainPin = parsed.pin;
    toolchainDigest = parsed.digest;
  }

  const envSysroot = env.LEAN_SYSROOT?.trim();
  let resolutionSource: ResolutionSource = "none";
  let sysroot: string | undefined;
  let leanPath: string | undefined;
  let lakePath: string | undefined;
  let leancheckerPath: string | undefined;

  if (envSysroot) {
    if (!isAbsoluteForPlatform(envSysroot, platform)) {
      return {
        ok: false,
        reasons: [`LEAN_SYSROOT must be an absolute path (got "${envSysroot}").`],
        evidence: {
          toolchainRaw,
          toolchainPin,
          toolchainDigest,
          resolutionSource: "LEAN_SYSROOT",
          os: platform,
          arch,
          allowlistStatus: "missing",
        },
      };
    }
    resolutionSource = "LEAN_SYSROOT";
    sysroot = envSysroot;
    const candidateLean = joinForPlatform(platform, envSysroot, "bin", executableName("lean", platform));
    const candidateLake = joinForPlatform(platform, envSysroot, "bin", executableName("lake", platform));
    if (isUsableBinary(candidateLean, platform)) leanPath = candidateLean;
    if (isUsableBinary(candidateLake, platform)) lakePath = candidateLake;
  } else {
    const pathVar = env.PATH ?? env.Path;
    leanPath = searchPathForBinary("lean", pathVar, platform);
    lakePath = searchPathForBinary("lake", pathVar, platform);
    if (leanPath || lakePath) {
      resolutionSource = "PATH";
      if (leanPath) sysroot = dirname(dirname(leanPath));
    }
  }

  // The checker has no version probe. Only use the one bundled beside this Lean.
  if (leanPath) {
    const checker = joinForPlatform(platform, dirname(leanPath), executableName("leanchecker", platform));
    if (isUsableBinary(checker, platform)) leancheckerPath = checker;
  }

  const localEvidence = {
    toolchainRaw, toolchainPin, toolchainDigest, resolutionSource, sysroot,
    leanPath, lakePath, leancheckerPath, os: platform, arch,
  };
  if (toolchainPin && !verifiedVersions.includes(toolchainPin)) {
    return {
      ok: false,
      reasons: [`The lean-toolchain pin ${toolchainPin} is not in the live-verified allowlist. ${allowlistHint(verifiedVersions)}`],
      evidence: { ...localEvidence, allowlistStatus: "untested" },
    };
  }

  if (!leanPath || !lakePath) {
    const missing: string[] = [];
    if (!leanPath) missing.push(executableName("lean", platform));
    if (!lakePath) missing.push(executableName("lake", platform));
    return {
      ok: false,
      reasons: [envSysroot
        ? `Cannot find ${missing.join(" and ")} under LEAN_SYSROOT (${envSysroot}).`
        : `Cannot find ${missing.join(" and ")} on PATH. Set LEAN_SYSROOT or PATH to use a local toolchain. ${allowlistHint(verifiedVersions)} The audit does not download tools.`],
      evidence: { ...localEvidence, allowlistStatus: "missing" },
    };
  }

  const leanProbe = probe(leanPath, ["--version"]);
  const lakeProbe = probe(lakePath, ["--version"]);
  if (!leanProbe.ok) {
    reasons.push(`Failed to run ${leanPath} --version: ${leanProbe.error ?? leanProbe.output}`);
  }
  if (!lakeProbe.ok) {
    reasons.push(`Failed to run ${lakePath} --version: ${lakeProbe.error ?? lakeProbe.output}`);
  }

  const leanVersion = leanProbe.ok ? extractLeanVersionFromOutput(leanProbe.output) : undefined;
  const lakeVersion = lakeProbe.ok ? extractLeanVersionFromOutput(lakeProbe.output) : undefined;
  // leanchecker has no --help flag. Without arguments, it starts a replay.
  const leancheckerVersion = leancheckerPath ? leanVersion : undefined;

  if (leanProbe.ok && !leanVersion) {
    reasons.push(`The audit cannot identify the Lean version in the output of lean --version: "${leanProbe.output}".`);
  }
  if (lakeProbe.ok && !lakeVersion) {
    reasons.push(`The audit cannot identify the Lean version in the output of lake --version: "${lakeProbe.output}".`);
  }

  let allowlistStatus: AllowlistStatus = "missing";
  if (leanVersion && lakeVersion) {
    if (leanVersion !== lakeVersion) {
      allowlistStatus = "mismatched";
      reasons.push(`Local lean (${leanVersion}) and lake (${lakeVersion}) versions do not match.`);
    } else if (toolchainPin && leanVersion !== toolchainPin) {
      allowlistStatus = "mismatched";
      reasons.push(`Local toolchain version (${leanVersion}) does not match lean-toolchain pin (${toolchainPin}).`);
    } else if (!verifiedVersions.includes(leanVersion)) {
      allowlistStatus = "untested";
      reasons.push(`Lean version ${leanVersion} is not in the live-verified allowlist. ${allowlistHint(verifiedVersions)}`);
    } else {
      allowlistStatus = "verified";
    }
  } else if (reasons.length === 0) {
    allowlistStatus = "missing";
  }

  const evidence: ToolchainEvidence = {
    ...localEvidence,
    leanVersion,
    lakeVersion,
    leancheckerVersion,
    allowlistStatus,
  };

  return { ok: reasons.length === 0 && allowlistStatus === "verified", evidence, reasons };
}
