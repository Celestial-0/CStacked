#!/usr/bin/env bun
import { readdirSync } from "node:fs";
import { join } from "node:path";

const root = import.meta.dir + "/..";

function rejectJavaScript(directory: string): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) rejectJavaScript(path);
    else if (/\.[cm]?js$/.test(entry.name)) throw new Error(`Maintained tooling must be TypeScript: ${path}`);
  }
}

try {
  for (const directory of ["scripts", "tests"]) rejectJavaScript(join(root, directory));
  const commands = [
    ["run", "typecheck"],
    ["scripts/skill-package.ts", "check"],
    ["scripts/evaluate.ts", "validate"],
    ["scripts/release.ts", "specs"],
    ["test", "--timeout", "20000"],
  ];
  for (const args of commands) {
    const result = Bun.spawnSync([process.execPath, ...args], { cwd: root, stdout: "inherit", stderr: "inherit" });
    if (result.exitCode !== 0) process.exit(result.exitCode);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
