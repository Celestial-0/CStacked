#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { dirname } from "node:path";
import { EXIT_FAILURE, runCli } from "./cli.ts";

function resolveDefaultPackageRoot(rawEntryPath: string): string {
  let resolvedEntryPath = rawEntryPath;
  try {
    resolvedEntryPath = realpathSync(rawEntryPath);
  } catch {
    resolvedEntryPath = rawEntryPath;
  }
  return dirname(dirname(resolvedEntryPath));
}

async function main(): Promise<void> {
  const packageRoot = resolveDefaultPackageRoot(import.meta.filename);
  const controller = new AbortController();
  const onSignal = (): void => {
    if (!controller.signal.aborted) {
      controller.abort();
    }
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
  try {
    process.exitCode = await runCli(process.argv.slice(2), {
      packageRoot,
      signal: controller.signal,
    });
  } finally {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Error: ${message}\n`);
  process.exitCode = EXIT_FAILURE;
});
