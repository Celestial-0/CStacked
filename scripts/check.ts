#!/usr/bin/env bun
import { dirname, join } from "node:path";
import { walkOrdinaryTree } from "../cli/core/inventory/index.ts";

const root = dirname(import.meta.dirname);
const maintainedSourceDirectories = ["cli", "scripts", "tests"] as const;
const ignoredDirectoryNames = new Set(["dist", "node_modules", ".git", "coverage", ".scratch"]);

export function assertTypeScriptOnlySources(repoRoot: string): void {
  for (const directory of maintainedSourceDirectories) {
    const target = join(repoRoot, directory);
    const walked = walkOrdinaryTree(target, { skipNames: ignoredDirectoryNames });
    if (!walked.ok) {
      const first = walked.issues[0];
      throw new Error(first ? `${directory}/${first.path}: ${first.message}` : `Invalid source directory: ${target}`);
    }
    for (const file of walked.files) {
      if (/\.[cm]?js$/.test(file)) {
        throw new Error(`Maintained tooling must be TypeScript: ${join(target, file)}`);
      }
    }
  }
}

if (import.meta.main) {
  try {
    assertTypeScriptOnlySources(root);
    const commands = [
      ["run", "typecheck"],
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
}
