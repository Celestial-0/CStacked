#!/usr/bin/env bun
import { readFileSync } from "node:fs";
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

export function assertSkillScriptsTypeScriptOnly(repoRoot: string): void {
  const skillsRoot = join(repoRoot, "skills");
  const walked = walkOrdinaryTree(skillsRoot, { skipNames: ignoredDirectoryNames });
  if (!walked.ok) {
    const first = walked.issues[0];
    throw new Error(first ? `skills/${first.path}: ${first.message}` : `Invalid skills directory: ${skillsRoot}`);
  }
  for (const file of walked.files) {
    const normalized = file.replaceAll("\\", "/");
    if (!/(?:^|\/)scripts\//.test(normalized)) continue;
    if (/\.[cm]?js$/i.test(normalized)) {
      throw new Error(`Shipped skill scripts must not contain JavaScript source files: ${join(skillsRoot, file)}`);
    }
    if (/\.ts$/i.test(normalized) && !/\.d\.ts$/i.test(normalized)) {
      const text = readFileSync(join(skillsRoot, file), "utf8");
      if (/\bimport\s*\.\s*meta\s*\.\s*main\b/.test(text)) {
        throw new Error(`Shipped skill scripts must not use import.meta.main: ${join(skillsRoot, file)}`);
      }
    }
  }
}

if (import.meta.main) {
  try {
    assertTypeScriptOnlySources(root);
    assertSkillScriptsTypeScriptOnly(root);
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
