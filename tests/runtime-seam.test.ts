import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { assertTypeScriptOnlySources } from "../scripts/check.ts";

const repoRoot = dirname(import.meta.dirname);
const tscBin = join(repoRoot, "node_modules", "typescript", "bin", "tsc");
const runtimeTsconfig = join(repoRoot, "tsconfig.runtime.json");
const sandboxes: string[] = [];

afterEach(() => {
  for (const dir of sandboxes.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function createSandbox(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  sandboxes.push(dir);
  return dir;
}

function put(root: string, relativePath: string, content: string): void {
  const destination = join(root, relativePath);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, content);
}

function runTsc(tsconfigPath: string) {
  const result = spawnSync(process.execPath, [tscBin, "-p", tsconfigPath, "--noEmit"], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 30000,
  });
  if (result.error) throw result.error;
  return { status: result.status, output: `${result.stdout}\n${result.stderr}` };
}

test("runtime tsconfig accepts Node 24.24.0 built-ins and complete ES2025 APIs", () => {
  const sandbox = createSandbox("cstacked-runtime-valid-");
  put(
    sandbox,
    "cli/valid.ts",
    [
      'import { createHash } from "node:crypto";',
      'import { lstatSync, readdirSync, readFileSync } from "node:fs";',
      'import { tmpdir } from "node:os";',
      'import { join } from "node:path";',
      'import { parseArgs } from "node:util";',
      "",
      "export function probe(dir: string): string {",
      "  const base: string = import.meta.dirname;",
      "  const filename: string = import.meta.filename;",
      '  const args = parseArgs({ args: [], options: { yes: { type: "boolean" } } });',
      "  const stat = lstatSync(join(dir, base.slice(0, 0)));",
      "  const names = readdirSync(tmpdir(), { withFileTypes: true }).map((entry) => entry.name).toSorted();",
      "  const groups = Object.groupBy(names, (name) => name.length);",
      "  const deferred = Promise.withResolvers<string>();",
      "  deferred.resolve(filename);",
      "  const members = new Set(names).union(new Set([filename])).intersection(new Set(names));",
      "  const remaining = members.difference(new Set([filename])).symmetricDifference(new Set(names));",
      "  const subset = remaining.isSubsetOf(members) || members.isSupersetOf(remaining) || members.isDisjointFrom(remaining);",
      "  const first = names.values().map((name) => RegExp.escape(name)).filter(Boolean).take(1).toArray();",
      "  void Promise.try(() => deferred.promise);",
      '  const bytes = stat.isFile() ? readFileSync(dir) : Buffer.from(names.join(","), "utf8");',
      '  const hasKey = Object.hasOwn({ groups, first, subset, args }, "groups");',
      '  const cmp = Buffer.compare(bytes, Buffer.from(String(hasKey), "utf8"));',
      '  return createHash("sha256").update(String(cmp)).digest("hex");',
      "}",
      "",
    ].join("\n"),
  );
  const probeConfig = join(sandbox, "tsconfig.probe.json");
  put(
    sandbox,
    "tsconfig.probe.json",
    JSON.stringify({
      extends: runtimeTsconfig,
      compilerOptions: { rootDir: "./cli" },
      include: ["cli/**/*.ts"],
    }),
  );

  const result = runTsc(probeConfig);
  expect(result.status).toBe(0);
});

test("runtime tsconfig isolates Node 24 types and rejects Bun, post-Node-24 APIs, ES2026+ APIs, and reverse imports", () => {
  const sandbox = createSandbox("cstacked-runtime-reject-");
  const config = JSON.parse(readFileSync(runtimeTsconfig, "utf8")) as {
    compilerOptions?: { rootDir?: string; target?: string; lib?: string[]; typeRoots?: string[]; types?: string[] };
  };
  expect(config.compilerOptions?.rootDir).toBe("cli");
  expect(config.compilerOptions?.target).toBe("ES2025");
  expect(config.compilerOptions?.lib).toEqual(["ES2025"]);
  expect(config.compilerOptions?.typeRoots).toEqual(["./node_modules/@types-node24"]);
  expect(config.compilerOptions?.types).toEqual(["node"]);

  put(sandbox, "scripts/helper.ts", "export const secret = 1;\n");
  put(sandbox, "tests/helper.ts", "export const testSecret = 2;\n");

  const forbiddenCases: readonly [string, string][] = [
    ["bun-global.ts", "export const v: string = Bun.version;\n"],
    ["bun-import.ts", 'import { version } from "bun";\nexport const v = version;\n'],
    ["bun-test-import.ts", 'import { expect } from "bun:test";\nexport const e = expect;\n'],
    ["bun-meta-dir.ts", "export const dir: string = import.meta.dir;\n"],
    ["node25-vfs.ts", 'export * from "node:vfs";\n'],
    ["node25-ffi.ts", 'export * from "node:ffi";\n'],
    ["node25-quic.ts", 'export * from "node:quic";\n'],
    ["node25-stream-iter.ts", 'export * from "node:stream/iter";\n'],
    ["node25-zlib-iter.ts", 'export * from "node:zlib/iter";\n'],
    ["node25-uncaught-callback.ts", "export const capture = process.addUncaughtExceptionCaptureCallback;\n"],
    ["es2026-error-is-error.ts", "export const isError = Error.isError;\n"],
    ["es2026-array-from-async.ts", "export const fromAsync = Array.fromAsync;\n"],
    ["reverse-import.ts", 'import { secret } from "../scripts/helper.ts";\nexport const s = secret;\n'],
    ["reverse-test-import.ts", 'import { testSecret } from "../tests/helper.ts";\nexport const s = testSecret;\n'],
  ];

  for (const [filename, content] of forbiddenCases) {
    put(sandbox, `cli/${filename}`, content);
  }

  const probeConfig = join(sandbox, "tsconfig.probe.json");
  put(
    sandbox,
    "tsconfig.probe.json",
    JSON.stringify({
      extends: runtimeTsconfig,
      compilerOptions: { rootDir: "./cli" },
      include: ["cli/**/*.ts"],
    }),
  );

  const result = runTsc(probeConfig);
  expect(result.status).not.toBe(0);
  for (const [filename] of forbiddenCases) {
    expect(result.output).toContain(filename);
  }
});

test("TypeScript-only source enforcement covers cli, scripts, and tests while ignoring dist build output", () => {
  const sandbox = createSandbox("cstacked-ts-only-");
  put(sandbox, "cli/runtime.ts", "export const ok = true;\n");
  put(sandbox, "scripts/tool.ts", "export const ok = true;\n");
  put(sandbox, "tests/example.test.ts", "export const ok = true;\n");
  put(sandbox, "dist/cstacked.mjs", "#!/usr/bin/env node\nconsole.log('built');\n");

  expect(() => assertTypeScriptOnlySources(sandbox)).not.toThrow();

  for (const [dir, file] of [
    ["cli", "cli/bad.mjs"],
    ["scripts", "scripts/bad.js"],
    ["tests", "tests/bad.cjs"],
  ] as const) {
    const caseDir = createSandbox(`cstacked-ts-only-${dir}-`);
    put(caseDir, "cli/runtime.ts", "export const ok = true;\n");
    put(caseDir, "scripts/tool.ts", "export const ok = true;\n");
    put(caseDir, "tests/example.test.ts", "export const ok = true;\n");
    put(caseDir, "dist/cstacked.mjs", "export {};\n");
    put(caseDir, file, "export {};\n");
    expect(() => assertTypeScriptOnlySources(caseDir)).toThrow("Maintained tooling must be TypeScript");
  }
});
