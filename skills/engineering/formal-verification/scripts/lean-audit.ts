import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createAuditRunRuntime, runLeanAudit, signalExitCode } from "./audit-runtime.ts";
import { killProcessTree } from "./isolate.ts";

export * from "./audit-runtime.ts";

const invokedPath = process.argv[1];
if (invokedPath !== undefined && import.meta.url === pathToFileURL(resolve(invokedPath)).href) {
  const controller = new AbortController();
  const cleanups: (() => void)[] = [];
  let activePid: number | undefined;
  const onSignal = (signal: "SIGINT" | "SIGTERM") => {
    controller.abort();
    if (activePid !== undefined) killProcessTree(activePid);
    for (const cleanup of cleanups.splice(0)) {
      try {
        cleanup();
      } catch {
        // Best-effort cleanup during interruption.
      }
    }
    process.stderr.write(`${signal} interrupted the audit. The audit did not write a partial verdict.\n`);
    process.exit(signalExitCode(signal));
  };
  process.once("SIGINT", () => onSignal("SIGINT"));
  process.once("SIGTERM", () => onSignal("SIGTERM"));

  const runtime = createAuditRunRuntime({
    execution: {
      signal: controller.signal,
      registerCleanup: (fn) => cleanups.push(fn),
      onChildSpawned: (pid) => {
        activePid = pid;
      },
    },
  });
  void runLeanAudit(process.argv.slice(2), { runtime }).then((result) => {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    process.exitCode = result.exitCode;
  });
}
