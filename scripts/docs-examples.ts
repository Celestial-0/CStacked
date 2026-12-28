#!/usr/bin/env bun
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { listOrdinaryFiles } from "../cli/core/inventory/index.ts";

type Example = { markdownPath: string; line: number; source: string };

const checkedFence = /^```ts cstacked-check\r?\n([\s\S]*?)^```[ \t]*$/gm;
const documentationDirectories = ["docs", "documentation/content/docs"] as const;

function collectExamples(root: string): Example[] {
  const markdownPaths = [join(root, "cli/README.md")];
  for (const directory of documentationDirectories) {
    const path = join(root, directory);
    if (!existsSync(path)) continue;
    markdownPaths.push(...listOrdinaryFiles(path)
      .filter((file) => file.endsWith(".md"))
      .map((file) => join(path, file)));
  }

  const examples: Example[] = [];
  for (const markdownPath of markdownPaths) {
    if (!existsSync(markdownPath)) continue;
    const markdown = readFileSync(markdownPath, "utf8");
    checkedFence.lastIndex = 0;
    for (let match = checkedFence.exec(markdown); match; match = checkedFence.exec(markdown)) {
      const source = match[1];
      if (!source.trim()) throw new Error(`${relative(root, markdownPath)}: The marked TypeScript example is empty.`);
      examples.push({
        markdownPath,
        line: markdown.slice(0, match.index).split("\n").length,
        source,
      });
    }
  }
  return examples;
}

export function checkDocumentationExamples(rootDirectory: string): number {
  const root = resolve(rootDirectory);
  const examples = collectExamples(root);
  if (!examples.length) throw new Error("The documentation contains no marked TypeScript examples.");

  const temporaryPaths: string[] = [];
  const configPath = join(root, `tsconfig.__cstacked-doc-examples-${process.pid}.json`);
  let createdConfig = false;
  try {
    const roots = examples.map((example, index) => {
      const path = join(dirname(example.markdownPath), `.cstacked-doc-example-${process.pid}-${index}.ts`);
      if (existsSync(path)) throw new Error(`The temporary example file already exists at ${path}. The check cannot replace it.`);
      writeFileSync(path, example.source, { flag: "wx" });
      temporaryPaths.push(path);
      return path;
    });
    if (existsSync(configPath)) throw new Error(`The temporary TypeScript configuration file already exists at ${configPath}. The check cannot replace it.`);
    writeFileSync(configPath, JSON.stringify({
      extends: join(root, "tsconfig.json"),
      files: roots,
      include: [],
    }), { flag: "wx" });
    createdConfig = true;

    const compiler = join(import.meta.dirname, "../node_modules/typescript/bin/tsc");
    const result = Bun.spawnSync([process.execPath, compiler, "--project", configPath, "--noEmit", "--pretty", "false"], {
      cwd: root,
      stdout: "pipe",
      stderr: "pipe",
    });
    if (result.exitCode !== 0) {
      let output = `${result.stdout.toString()}${result.stderr.toString()}`;
      examples.forEach((example, index) => {
        const temporaryPath = relative(root, roots[index]);
        output = output.replaceAll(temporaryPath, `${relative(root, example.markdownPath)}:${example.line}`);
      });
      throw new Error(`TypeScript documentation examples failed:\n${output.trim()}`);
    }
    return examples.length;
  } finally {
    for (const path of temporaryPaths) unlinkSync(path);
    if (createdConfig) unlinkSync(configPath);
  }
}

if (import.meta.main) {
  const [action, rootArgument, extra] = process.argv.slice(2);
  if (action !== "check" || extra !== undefined) {
    console.error("Usage: bun scripts/docs-examples.ts check [repository-root]");
    process.exitCode = 2;
  } else {
    try {
      const count = checkDocumentationExamples(rootArgument ? resolve(rootArgument) : resolve(import.meta.dirname, ".."));
      console.log(`PASS documentation examples: ${count} checked. The marked TypeScript examples pass the type check against the current source.`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }
}
