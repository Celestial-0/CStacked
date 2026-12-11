import { spawnSync } from "node:child_process";

export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export function runWithResult(executable: string, args: string[], cwd: string, env?: NodeJS.ProcessEnv) {
  const result = spawnSync(executable, args, {
    cwd,
    encoding: "utf8",
    timeout: 120000,
    env: env ?? { ...process.env, CI: "1", NO_COLOR: "1", DISABLE_TELEMETRY: "1", DO_NOT_TRACK: "1", NPM_CONFIG_IGNORE_SCRIPTS: "true" },
  });
  if (result.error) throw result.error;
  return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

export function run(executable: string, args: string[], cwd: string, env?: NodeJS.ProcessEnv) {
  const result = runWithResult(executable, args, cwd, env);
  ensure(result.status === 0, `${executable} ${args.join(" ")} failed (${result.status}): ${result.stderr || result.stdout}`);
  return result.stdout;
}
