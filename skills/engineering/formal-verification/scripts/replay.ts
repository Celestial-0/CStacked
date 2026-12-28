import { runSupervisedProcess } from "./isolate.ts";
import type { ReplayEvidence, ToolchainEvidence } from "./schema.ts";

export interface ReplayOptions {
  readonly toolchain: ToolchainEvidence;
  readonly cwd: string;
  readonly env: Readonly<Record<string, string>>;
  readonly moduleName: string;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
  readonly onChildSpawned?: (pid: number) => void;
}

export interface ReplayExecResult {
  readonly exitCode: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly timedOut: boolean;
  readonly cancelled: boolean;
  readonly error?: string;
}

export type ReplayRunner = (
  command: string,
  args: readonly string[],
  options: ReplayOptions,
) => Promise<ReplayExecResult>;

// Lean.Replay emits kernel diagnostics or a failed constructor/recursor check.
// A loader error can name Kernel.olean without a kernel rejection.
const KERNEL_REJECTION_PATTERNS = [
  /\(kernel\)\s+\S/i,
  /\bkernel (?:declaration )?type mismatch\b/i,
  /^(?:uncaught exception: )?(?:Invalid|No such) (?:constructor|recursor) \S/im,
];

const INVOCATION_ERROR_PATTERNS = [
  /\bunknown option\b/i,
  /\bunrecognized option\b/i,
  /\bcould not find any oleans\b/i,
  /\bcould not resolve module\b/i,
  /\busage:/i,
  /\bsegmentation fault\b/i,
  /\bpanic/i,
];

export function classifyLeanCheckerResult(
  command: string,
  version: string | undefined,
  result: ReplayExecResult,
): ReplayEvidence {
  const output = `${result.stdout}${result.stderr ? `\n${result.stderr}` : ""}`.trim();

  if (result.error) {
    return {
      status: "failed",
      command,
      version,
      output,
      detail: `Failed to execute leanchecker --fresh: ${result.error}`,
    };
  }
  if (result.timedOut || result.cancelled) {
    return {
      status: "failed",
      command,
      version,
      output,
      detail: result.timedOut
        ? "leanchecker --fresh timed out."
        : "leanchecker --fresh was cancelled.",
    };
  }
  if (result.exitCode === 0) {
    return {
      status: "passed",
      command,
      version,
      output,
      detail: "leanchecker --fresh replay passed for the module and its imports.",
    };
  }
  if (INVOCATION_ERROR_PATTERNS.some((re) => re.test(output))) {
    return {
      status: "failed",
      command,
      version,
      output,
      detail: `leanchecker --fresh invocation error or unsupported flag (exit ${result.exitCode ?? "null"}).`,
    };
  }
  if (result.exitCode === 1 && KERNEL_REJECTION_PATTERNS.some((re) => re.test(output))) {
    return {
      status: "rejected",
      command,
      version,
      output,
      detail: "Lean rejected a declaration during replay of the module and its imports. See the checker output for the declaration.",
    };
  }
  return {
    status: "failed",
    command,
    version,
    output,
    detail: `leanchecker --fresh exited unexpectedly with status ${result.exitCode ?? "null"}.`,
  };
}

export async function runLeanCheckerReplay(
  options: ReplayOptions,
  runner?: ReplayRunner,
): Promise<ReplayEvidence> {
  const checkerPath = options.toolchain.leancheckerPath;
  if (!checkerPath) {
    return {
      status: "unavailable",
      detail: "The audit did not find leanchecker beside Lean. Replay did not run. The verdict uses elaboration evidence only.",
    };
  }

  const args = ["--fresh", options.moduleName];
  const command = `${checkerPath} ${args.join(" ")}`;
  const timeoutMs = options.timeoutMs ?? (process.platform === "win32" ? 300000 : 180000);
  const execResult: ReplayExecResult = runner
    ? await runner(checkerPath, args, options)
    : await runSupervisedProcess(checkerPath, args, {
        cwd: options.cwd,
        env: options.env,
        timeoutMs,
        signal: options.signal,
        onChildSpawned: options.onChildSpawned,
      });

  const evidence = classifyLeanCheckerResult(command, options.toolchain.leancheckerVersion ?? options.toolchain.leanVersion, execResult);
  return runner ? { ...evidence, simulated: true, detail: `Simulated replay result: ${evidence.status}.` } : evidence;
}
