import { spawnSync } from "node:child_process";

const DEFAULT_PROCESS_TIMEOUT_MS = 120000;

export interface ProcessResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

export function isMapping(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function defaultProcessEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    CI: "1",
    NO_COLOR: "1",
    DISABLE_TELEMETRY: "1",
    DO_NOT_TRACK: "1",
    NPM_CONFIG_IGNORE_SCRIPTS: "true",
  };
}

export function runWithResult(executable: string, args: string[], cwd: string, env?: NodeJS.ProcessEnv): ProcessResult {
  const result = spawnSync(executable, args, {
    cwd,
    encoding: "utf8",
    timeout: DEFAULT_PROCESS_TIMEOUT_MS,
    env: env ?? defaultProcessEnv(),
  });
  if (result.error) throw result.error;
  return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

export function run(executable: string, args: string[], cwd: string, env?: NodeJS.ProcessEnv): string {
  const result = runWithResult(executable, args, cwd, env);
  ensure(result.status === 0, `${executable} ${args.join(" ")} failed (${result.status}): ${result.stderr || result.stdout}`);
  return result.stdout;
}

export async function runWithResultAsync(
  executable: string,
  args: string[],
  cwd: string,
  env?: NodeJS.ProcessEnv,
): Promise<ProcessResult> {
  const proc = Bun.spawn([executable, ...args], {
    cwd,
    env: env ?? defaultProcessEnv(),
    stdout: "pipe",
    stderr: "pipe",
  });

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    try {
      proc.kill();
    } catch {
      // Process already exited before timeout cleanup.
    }
  }, DEFAULT_PROCESS_TIMEOUT_MS);

  try {
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    if (timedOut) {
      throw new Error(`${executable} ${args.join(" ")} timed out after ${DEFAULT_PROCESS_TIMEOUT_MS}ms`);
    }
    return { status: exitCode, stdout, stderr };
  } finally {
    clearTimeout(timer);
  }
}

export async function runAsync(
  executable: string,
  args: string[],
  cwd: string,
  env?: NodeJS.ProcessEnv,
): Promise<string> {
  const result = await runWithResultAsync(executable, args, cwd, env);
  ensure(result.status === 0, `${executable} ${args.join(" ")} failed (${result.status}): ${result.stderr || result.stdout}`);
  return result.stdout;
}
