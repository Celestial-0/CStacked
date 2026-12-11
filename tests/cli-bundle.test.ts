import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { CANONICAL_CSTACKED_SKILLS, hashSkillTree } from "../cli/core/inventory/index.ts";
import { expectedNpmInventory } from "../scripts/release/archive.ts";
import {
  CLI_BUILD_DIR_NAME,
  CLI_BUNDLE_FILENAME,
  CLI_BUNDLE_RELATIVE_PATH,
  CLI_ENTRY_RELATIVE_PATH,
  POSIX_NODE_SHEBANG,
  assertValidCliBundle,
  buildCliBundle,
  validateCliBundleSource,
} from "../scripts/build-cli.ts";

const repoRoot = dirname(import.meta.dirname);
const sandboxes: string[] = [];

afterEach(() => {
  for (const dir of sandboxes.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function createSandbox(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  sandboxes.push(dir);
  return dir;
}

function writeFixture(root: string, relativePath: string, content: string): void {
  const fullPath = join(root, relativePath);
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, content, "utf8");
}

function readRepoFile(relativePath: string): string {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

test("package.json declares 0.0.2 metadata, split MIT and CC-BY-4.0 license, Node >=24.24.0, cstacked bin, zero runtime deps, and explicit dist/cstacked.mjs allowlist", () => {
  const pkg = JSON.parse(readRepoFile("package.json")) as {
    name?: string;
    private?: boolean;
    version?: string;
    license?: string;
    engines?: Record<string, string>;
    bin?: Record<string, string>;
    files?: string[];
    scripts?: Record<string, string>;
    dependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
  };

  expect(pkg.name).toBe("cstacked");
  expect(pkg.private).toBe(false);
  expect(pkg.version).toBe("0.0.2");
  expect(pkg.license).toBe("(MIT AND CC-BY-4.0)");
  expect(pkg.engines).toEqual({ node: ">=24.24.0" });
  expect(pkg.bin).toEqual({ cstacked: "dist/cstacked.mjs" });

  expect(pkg.dependencies).toBeUndefined();
  expect(pkg.optionalDependencies).toBeUndefined();
  expect(pkg.peerDependencies).toBeUndefined();

  expect(Array.isArray(pkg.files)).toBe(true);
  expect(pkg.files).toContain("dist/cstacked.mjs");
  expect(pkg.files).toContain("LICENSE.md");
  expect(pkg.files).toContain("NOTICE.md");
  expect(pkg.files).toContain("README.md");
  expect(pkg.files).toContain("adapters/README.md");
  expect(pkg.files?.some((entry) => entry.includes("*"))).toBe(false);

  expect(pkg.scripts?.build).toBe("bun scripts/build-cli.ts");
});

test("split licensing and reference-only adapter documentation are reflected in LICENSE.md, NOTICE.md, README.md, adapters/README.md, and .gitignore", () => {
  const licenseMd = readRepoFile("LICENSE.md");
  expect(licenseMd).toContain("(MIT AND CC-BY-4.0)");
  expect(licenseMd).toContain("CC BY 4.0");
  expect(licenseMd).toContain("MIT License");
  expect(licenseMd).toContain("dist/cstacked.mjs");
  expect(licenseMd).toMatch(/CLI executable/i);
  expect(licenseMd).toMatch(/TypeScript/i);
  expect(licenseMd).toMatch(/repository tooling/i);
  expect(licenseMd).not.toMatch(/tooling in\s+the source repository are licensed under the MIT License/i);

  const noticeMd = readRepoFile("NOTICE.md");
  expect(noticeMd).toContain("CC BY");
  expect(noticeMd).toContain("MIT");
  expect(noticeMd).toContain("dist/cstacked.mjs");

  const readmeMd = readRepoFile("README.md");
  expect(readmeMd).toContain("0.0.2");
  expect(readmeMd).not.toContain("cstacked@0.0.1");
  expect(readmeMd).not.toContain("cstacked-0.0.1.tgz");
  expect(readmeMd).toContain("bunx cstacked install");
  expect(readmeMd).toContain("npx cstacked install");
  expect(readmeMd).toContain("bunx skills add Celestial-0/CStacked");
  expect(readmeMd).toContain("Node >= 24.24.0");
  expect(readmeMd).toContain("MIT");
  expect(readmeMd).toContain("CC BY 4.0");
  expect(readmeMd).toMatch(/reference-only/i);
  expect(readmeMd).toContain("adapters/");

  const adaptersReadme = readRepoFile("adapters/README.md");
  expect(adaptersReadme).toContain("0.0.2");
  expect(adaptersReadme).toMatch(/reference-only/i);
  expect(adaptersReadme).toMatch(/cstacked install/i);

  const gitignore = readRepoFile(".gitignore");
  const gitignoreLines = gitignore.split(/\r?\n/).map((line) => line.trim());
  expect(gitignoreLines).toContain("dist/");
});

test("validateCliBundleSource accepts a valid standalone Node ESM bundle and lists its node:* imports", () => {
  expect(CLI_ENTRY_RELATIVE_PATH).toBe("cli/main.ts");
  expect(CLI_BUILD_DIR_NAME).toBe("dist");
  expect(CLI_BUNDLE_FILENAME).toBe("cstacked.mjs");
  expect(CLI_BUNDLE_RELATIVE_PATH).toBe("dist/cstacked.mjs");
  expect(POSIX_NODE_SHEBANG).toBe("#!/usr/bin/env node\n");

  const validSource = [
    "#!/usr/bin/env node",
    'import { readFileSync } from "node:fs";',
    'import { join } from "node:path";',
    "",
    '// Comment mentioning Bun.version and "bun" should be ignored.',
    'const re = /["\'`\\/]/g;',
    'const help = `Install bundled skills with bunx cstacked install (${10 / 2})`;',
    "const root = join(import.meta.dirname, '..');",
    "console.log(re.test(help), readFileSync(join(root, 'package.json'), 'utf8').length);",
    "",
  ].join("\n");

  const result = validateCliBundleSource(validSource);
  expect(result.ok).toBe(true);
  expect(result.errors).toEqual([]);
  expect(result.imports).toEqual(["node:fs", "node:path"]);
  expect(assertValidCliBundle(validSource).imports).toEqual(["node:fs", "node:path"]);
});

test.each(["url", "filename", "dirname"])("validateCliBundleSource accepts stable Node 24 import.meta.%s", (property) => {
  const source = `#!/usr/bin/env node\nconsole.log(import.meta.${property});\n`;
  expect(validateCliBundleSource(source)).toEqual({ ok: true, errors: [], imports: [] });
});

test.each<[string, string, RegExp]>([
  ["missing shebang", 'import { join } from "node:path";\nconsole.log(join("a", "b"));\n', /shebang/i],
  ["bun shebang", '#!/usr/bin/env bun\nconsole.log("hi");\n', /shebang/i],
  ["BOM before shebang", '\uFEFF#!/usr/bin/env node\nconsole.log("hi");\n', /shebang|BOM/i],
  ["duplicate shebang", '#!/usr/bin/env node\n#!/usr/bin/env node\nconsole.log("hi");\n', /shebang/i],
  ["CRLF line endings", '#!/usr/bin/env node\r\nconsole.log("hi");\r\n', /LF|line ending|CR/i],
  ["CR line endings", '#!/usr/bin/env node\nconsole.log("hi");\r\n', /LF|line ending|CR/i],
  ["external package import", '#!/usr/bin/env node\nimport chalk from "chalk";\nconsole.log(chalk);\n', /non-builtin|node:/i],
  ["bare builtin without node: prefix", '#!/usr/bin/env node\nimport fs from "fs";\nconsole.log(fs);\n', /non-builtin|node:/i],
  ["relative import", '#!/usr/bin/env node\nimport { x } from "./chunk.mjs";\nconsole.log(x);\n', /non-builtin|node:/i],
  ["external re-export", '#!/usr/bin/env node\nexport { x } from "pkg";\n', /non-builtin|node:/i],
  ["dynamic external import", '#!/usr/bin/env node\nconst m = await import("pkg");\nconsole.log(m);\n', /non-builtin|node:/i],
  ["dynamic non-literal import", '#!/usr/bin/env node\nconst p = "node:fs";\nconst m = await import(p);\nconsole.log(m);\n', /dynamic import/i],
  ["CommonJS require call", '#!/usr/bin/env node\nconst fs = require("node:fs");\nconsole.log(fs);\n', /require/i],
  ["aliased createRequire import", '#!/usr/bin/env node\nimport { createRequire as load } from "node:module";\nconsole.log(load(import.meta.url));\n', /CommonJS|createRequire/i],
  ["CommonJS require shim", '#!/usr/bin/env node\nconsole.log(__require.main === __require.module);\n', /CommonJS|require/i],
  ["unknown node: module", '#!/usr/bin/env node\nimport x from "node:nonexistent-fake-builtin";\nconsole.log(x);\n', /builtin/i],
  ["Bun global property access", '#!/usr/bin/env node\nconsole.log(Bun.version);\n', /Bun/i],
  ["globalThis.Bun access", '#!/usr/bin/env node\nconsole.log(globalThis.Bun);\n', /Bun/i],
  ["typeof Bun check", '#!/usr/bin/env node\nconsole.log(typeof Bun);\n', /Bun/i],
  ["import.meta.main", '#!/usr/bin/env node\nif (import.meta.main) console.log("main");\n', /import\.meta/i],
  ["parenthesized import.meta main", '#!/usr/bin/env node\nconsole.log((import.meta)["main"]);\n', /import\.meta/i],
  ["bare import.meta alias", '#!/usr/bin/env node\nconst m = import.meta; console.log(m);\n', /import\.meta/i],
  ["parenthesized import.meta filename", '#!/usr/bin/env node\nconsole.log((import.meta).filename);\n', /import\.meta/i],
  ["optional-chained import.meta filename", '#!/usr/bin/env node\nconsole.log(import.meta?.filename);\n', /import\.meta/i],
  ["import.meta.dir", '#!/usr/bin/env node\nconsole.log(import.meta.dir);\n', /import\.meta/i],
  ["computed import.meta.url", '#!/usr/bin/env node\nconsole.log(import.meta["url"]);\n', /import\.meta/i],
  ["computed import.meta.filename", '#!/usr/bin/env node\nconsole.log(import.meta["filename"]);\n', /import\.meta/i],
  ["computed import.meta.dirname", '#!/usr/bin/env node\nconsole.log(import.meta?.["dirname"]);\n', /import\.meta/i],
  ["bun module import", '#!/usr/bin/env node\nimport { file } from "bun";\nconsole.log(file);\n', /bun|node:/i],
  ["bun:sqlite import", '#!/usr/bin/env node\nimport { Database } from "bun:sqlite";\nconsole.log(Database);\n', /bun:|node:/i],
  ['double-quoted "bun" reference', '#!/usr/bin/env node\nconst runtime = "bun";\nconsole.log(runtime);\n', /bun/i],
  ["single-quoted 'bun' reference", "#!/usr/bin/env node\nconst runtime = 'bun';\nconsole.log(runtime);\n", /bun/i],
  ["bun: string reference", '#!/usr/bin/env node\nconst mod = "bun:ffi";\nconsole.log(mod);\n', /bun:/i],
  ["escaped bun string literal", '#!/usr/bin/env node\nconst runtime = "\\x62un";\nconsole.log(runtime);\n', /bun/i],
  ["template interpolation referencing Bun", '#!/usr/bin/env node\nconst s = `v=${Bun.version}`;\nconsole.log(s);\n', /Bun/i],
  ["template literal containing bun:", '#!/usr/bin/env node\nconst mod = `bun:${"ffi"}`;\nconsole.log(mod);\n', /bun:/i],
  ["Bun global after regex containing quote", '#!/usr/bin/env node\nconst r = /"/; console.log(r, Bun.version);\n', /Bun/i],
  ["ternary referencing Bun global", '#!/usr/bin/env node\nconst x = true ? Bun : null;\nconsole.log(x);\n', /Bun/i],
  ["optional-chained globalThis?.Bun", '#!/usr/bin/env node\nconsole.log(globalThis?.Bun);\n', /Bun/i],
  ["optional-chained import.meta?.main", '#!/usr/bin/env node\nconsole.log(import.meta?.main);\n', /import\.meta/i],
  ["optional-chained process?.versions?.bun", '#!/usr/bin/env node\nconsole.log(process?.versions?.bun);\n', /bun/i],
  ["process.versions.bun", '#!/usr/bin/env node\nconsole.log(process.versions.bun);\n', /bun/i],
])("validateCliBundleSource rejects %s", (_label, source, pattern) => {
  const result = validateCliBundleSource(source);
  expect(result.ok).toBe(false);
  expect(result.errors.join("\n")).toMatch(pattern);
  expect(() => assertValidCliBundle(source)).toThrow(pattern);
});

test.each(['(import.meta)["main"]', "import.meta.main"])(
  "real Bun.build output for %s rejects generated CommonJS shims before writing a bundle",
  async (expression) => {
    const packageRoot = createSandbox("cstacked-build-import-meta-");
    const entryPath = join(packageRoot, "cli/main.ts");
    writeFixture(packageRoot, "cli/main.ts", `console.log(${expression});\n`);
    const built = await Bun.build({ entrypoints: [entryPath], target: "node", format: "esm" });
    expect(built.success).toBe(true);
    expect(built.outputs).toHaveLength(1);
    const source = `${POSIX_NODE_SHEBANG}${await built.outputs[0]!.text()}`;
    expect(source).toContain("createRequire");
    const validation = validateCliBundleSource(source);
    expect(validation.ok).toBe(false);
    expect(validation.errors.join("\n")).toMatch(/CommonJS|createRequire/i);
    await expect(buildCliBundle({ packageRoot })).rejects.toThrow(/CommonJS|createRequire/i);
    expect(existsSync(join(packageRoot, CLI_BUNDLE_RELATIVE_PATH))).toBe(false);
  },
);

test("buildCliBundle cleans stale output files, normalizes Windows CRLF to LF with POSIX shebang, and rejects invalid synthetic bundles", async () => {
  const sandbox = createSandbox("cstacked-build-clean-");
  const outDir = join(sandbox, "dist");
  writeFixture(outDir, "stale.mjs", "console.log('stale');\n");
  writeFixture(outDir, "nested/junk.txt", "stale\n");

  const built = await buildCliBundle({ packageRoot: repoRoot, outDir });
  expect(built.outDir).toBe(outDir);
  expect(built.outFile).toBe(join(outDir, CLI_BUNDLE_FILENAME));
  expect(built.relativePath).toBe(CLI_BUNDLE_RELATIVE_PATH);
  expect(built.bytes).toBeGreaterThan(0);
  expect(built.imports.length).toBeGreaterThan(0);
  expect(built.imports.every((spec) => spec.startsWith("node:"))).toBe(true);

  expect(readdirSync(outDir)).toEqual([CLI_BUNDLE_FILENAME]);
  const rawBytes = readFileSync(built.outFile);
  expect(rawBytes.includes(0x0d)).toBe(false);
  const text = rawBytes.toString("utf8");
  expect(text.startsWith(POSIX_NODE_SHEBANG)).toBe(true);
  expect(validateCliBundleSource(text).ok).toBe(true);

  // Synthetic CRLF TypeScript source still produces LF-only bundle with POSIX shebang.
  const crlfPkg = createSandbox("cstacked-build-crlf-");
  writeFixture(
    crlfPkg,
    "cli/main.ts",
    '#!/usr/bin/env bun\r\nimport { join } from "node:path";\r\nconsole.log(join("a", "b"));\r\n',
  );
  const crlfOutDir = join(crlfPkg, "dist");
  const crlfBuilt = await buildCliBundle({ packageRoot: crlfPkg, outDir: crlfOutDir });
  const crlfBytes = readFileSync(crlfBuilt.outFile);
  expect(crlfBytes.includes(0x0d)).toBe(false);
  expect(crlfBytes.toString("utf8").startsWith(POSIX_NODE_SHEBANG)).toBe(true);

  // Synthetic entry referencing Bun runtime fails validation and writes no bundle.
  const badPkg = createSandbox("cstacked-build-bad-");
  writeFixture(badPkg, "cli/main.ts", "console.log(Bun.version);\n");
  const badOutDir = join(badPkg, "dist");
  await expect(buildCliBundle({ packageRoot: badPkg, outDir: badOutDir })).rejects.toThrow(/Bun/i);
  expect(existsSync(join(badOutDir, CLI_BUNDLE_FILENAME))).toBe(false);
});

test("expectedNpmInventory allows dist/cstacked.mjs on clean checkouts, enforces presence when requireBuiltCli is true, and rejects other dist/ paths", () => {
  const cleanInventory = expectedNpmInventory(repoRoot, { requireBuiltCli: false });
  expect(cleanInventory.files).toContain(CLI_BUNDLE_RELATIVE_PATH);

  const sandbox = createSandbox("cstacked-inventory-dist-");
  const pkgFiles = ["README.md", "adapters/README.md", CLI_BUNDLE_RELATIVE_PATH, ...CANONICAL_CSTACKED_SKILLS.map((skill) => skill.entrypoint)];
  const baseManifest = {
    name: "cstacked",
    version: "0.0.2",
    private: false,
    license: "(MIT AND CC-BY-4.0)",
    engines: { node: ">=24.24.0" },
    bin: { cstacked: CLI_BUNDLE_RELATIVE_PATH },
    publishConfig: { access: "public", registry: "https://registry.npmjs.org/" },
    repository: { type: "git", url: "git+https://github.com/Celestial-0/CStacked.git" },
  };
  writeFixture(
    sandbox,
    "package.json",
    JSON.stringify({ ...baseManifest, files: pkgFiles }),
  );
  for (const file of pkgFiles) {
    if (file === CLI_BUNDLE_RELATIVE_PATH) continue;
    writeFixture(sandbox, file, "# Fixture\n");
  }

  expect(expectedNpmInventory(sandbox, { requireBuiltCli: false }).files).toContain(CLI_BUNDLE_RELATIVE_PATH);
  expect(() => expectedNpmInventory(sandbox, { requireBuiltCli: true })).toThrow("built CLI artifact is missing");

  // Extra unapproved file under dist/ must be rejected even if it exists on disk.
  writeFixture(sandbox, "dist/extra.mjs", "export {};\n");
  writeFixture(
    sandbox,
    "package.json",
    JSON.stringify({ ...baseManifest, files: [...pkgFiles, "dist/extra.mjs"] }),
  );
  expect(() => expectedNpmInventory(sandbox)).toThrow("invalid public allowlist entry: dist/extra.mjs");
});

test("standalone Node and Bun bundles preserve bundled flags, strict diagnostics, and protected maintenance exits", async () => {
  const fixture = createSandbox("cstacked-adapter-bundle-");
  writeFixture(fixture, "package.json", JSON.stringify({ name: "cstacked", version: "1.2.3" }));
  writeFixture(fixture, "skills/engineering/alpha/SKILL.md", "# Alpha\n");
  const bundle = await buildCliBundle({ packageRoot: repoRoot, outDir: join(fixture, "dist") });
  expect(bundle.imports).toContain("node:util");

  for (const runtime of ["node", process.execPath]) {
    const root = createSandbox("cstacked-adapter-consumer-");
    const projectDir = join(root, "project");
    const homeDir = join(root, "home");
    mkdirSync(projectDir);
    mkdirSync(homeDir);
    const invoke = (args: readonly string[]) => {
      const result = spawnSync(runtime, [bundle.outFile, ...args], {
        cwd: projectDir,
        env: { ...process.env, HOME: homeDir, USERPROFILE: homeDir, CLAUDE_CONFIG_DIR: join(homeDir, ".claude") },
        encoding: "utf8",
        timeout: 20000,
      });
      if (result.error) throw result.error;
      return result;
    };
    expect(invoke(["list"]).stdout).toContain("CStacked skills (1):");
    for (const args of [
      ["list", "--help", "--unknown"],
      ["--help", "extra"],
      ["--version", "extra"],
      ["install", "-gyq"],
      ["install", "--dir", "--yes"],
      ["status", "-gy"],
      ["restore", "-s"],
      ["uninstall", "--force=true"],
      ["install", "-gd", "custom"],
      ["status", "--", "extra"],
    ]) {
      const invalid = invoke(args);
      expect(invalid.status).toBe(2);
      expect(invalid.stdout).toBe("");
      expect(invalid.stderr).toContain("Error:");
    }
    expect(readdirSync(projectDir)).toEqual([]);

    const installed = invoke(["install", "-gya", "codex", "-salpha"]);
    expect(installed.status).toBe(0);
    expect(installed.stderr).toBe("");
    expect(installed.stdout).toContain("1 installed");
    const status = invoke(["status", "-gs", "alpha"]);
    expect(status.status).toBe(0);
    expect(status.stdout).toContain("1 clean");
    const skillFile = join(homeDir, ".agents/skills/alpha/SKILL.md");
    writeFileSync(skillFile, "# Local edit\n");
    const refused = invoke(["restore", "-gy", "-salpha"]);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain("--force");
    expect(readFileSync(skillFile, "utf8")).toBe("# Local edit\n");
    const restored = invoke(["restore", "-gfy", "-salpha"]);
    expect(restored.status).toBe(0);
    expect(restored.stdout).toContain("1 restored");
    expect(readFileSync(skillFile, "utf8")).toBe("# Alpha\n");
    const uninstalled = invoke(["uninstall", "-gy", "-salpha"]);
    expect(uninstalled.status).toBe(0);
    expect(uninstalled.stdout).toContain("1 removed");
    expect(invoke(["status", "-gsalpha"]).stdout).toContain("No CStacked skill placements found.");
    expect(readdirSync(projectDir)).toEqual([]);
  }
}, 20000);

test("bun run build emits gitignored dist/cstacked.mjs that executes cleanly under both Node and Bun", () => {
  const distDir = join(repoRoot, CLI_BUILD_DIR_NAME);
  const builtFile = join(repoRoot, CLI_BUNDLE_RELATIVE_PATH);
  const hadDistBefore = existsSync(distDir);

  try {
    const buildRun = spawnSync(process.execPath, ["run", "build"], {
      cwd: repoRoot,
      encoding: "utf8",
      timeout: 30000,
    });
    if (buildRun.error) throw buildRun.error;
    expect(buildRun.status).toBe(0);
    expect(buildRun.stdout).toContain("dist/cstacked.mjs");

    expect(readdirSync(distDir)).toEqual([CLI_BUNDLE_FILENAME]);
    const rawBytes = readFileSync(builtFile);
    expect(rawBytes.includes(0x0d)).toBe(false);
    const source = rawBytes.toString("utf8");
    const validation = validateCliBundleSource(source);
    expect(validation.ok).toBe(true);
    expect(validation.errors).toEqual([]);
    expect(validation.imports.length).toBeGreaterThan(0);
    expect(validation.imports.every((spec) => spec.startsWith("node:"))).toBe(true);

    // Build output directory must be gitignored and leave git status clean for dist/.
    const ignoreCheck = spawnSync("git", ["check-ignore", "-q", CLI_BUNDLE_RELATIVE_PATH], {
      cwd: repoRoot,
      encoding: "utf8",
      timeout: 15000,
    });
    if (ignoreCheck.error) throw ignoreCheck.error;
    expect(ignoreCheck.status).toBe(0);

    const distStatus = spawnSync("git", ["status", "--porcelain", "--", CLI_BUILD_DIR_NAME], {
      cwd: repoRoot,
      encoding: "utf8",
      timeout: 15000,
    });
    if (distStatus.error) throw distStatus.error;
    expect(distStatus.status).toBe(0);
    expect(distStatus.stdout.trim()).toBe("");

    // Execute built dist/cstacked.mjs directly under both Node and Bun.
    const runtimes: readonly [string, string][] = [
      ["node", "node"],
      ["bun", process.execPath],
    ];

    for (const [label, runtimeBin] of runtimes) {
      const workspace = createSandbox(`cstacked-exec-${label}-`);
      const projectDir = join(workspace, "project");
      const homeDir = join(workspace, "home");
      mkdirSync(projectDir, { recursive: true });
      mkdirSync(homeDir, { recursive: true });

      const isolatedEnv: NodeJS.ProcessEnv = {
        ...process.env,
        HOME: homeDir,
        USERPROFILE: homeDir,
        XDG_CONFIG_HOME: join(homeDir, ".config"),
        CLAUDE_CONFIG_DIR: join(homeDir, ".claude"),
        CODEX_HOME: join(homeDir, ".codex"),
        NO_COLOR: "1",
      };

      const versionRun = spawnSync(runtimeBin, [builtFile, "--version"], {
        cwd: projectDir,
        env: isolatedEnv,
        encoding: "utf8",
        timeout: 30000,
      });
      if (versionRun.error) throw versionRun.error;
      expect(versionRun.status).toBe(0);
      expect(versionRun.stderr).toBe("");
      expect(versionRun.stdout.trim()).toBe("cstacked 0.0.2");

      const listRun = spawnSync(runtimeBin, [builtFile, "list"], {
        cwd: projectDir,
        env: isolatedEnv,
        encoding: "utf8",
        timeout: 30000,
      });
      if (listRun.error) throw listRun.error;
      expect(listRun.status).toBe(0);
      expect(listRun.stderr).toBe("");
      expect(listRun.stdout).toContain("CStacked skills (34):");
      expect(listRun.stdout).toContain("engineering (30):");
      expect(listRun.stdout).toContain("communication (1):");
      expect(listRun.stdout).toContain("root (3):");
      for (const skill of CANONICAL_CSTACKED_SKILLS) {
        expect(listRun.stdout).toContain(skill.id);
      }
      expect(readdirSync(projectDir)).toEqual([]);
      expect(readdirSync(homeDir).filter((entry) => !(label === "bun" && entry === ".bun"))).toEqual([]);

      const installRun = spawnSync(runtimeBin, [builtFile, "install", "--yes"], {
        cwd: projectDir,
        env: isolatedEnv,
        encoding: "utf8",
        timeout: 30000,
      });
      if (installRun.error) throw installRun.error;
      expect(installRun.status).toBe(0);
      expect(installRun.stderr).toBe("");
      expect(installRun.stdout).toContain("Installed 34 CStacked skill(s)");
      expect(installRun.stdout).toContain("v0.0.2");

      const installedSkillsDir = join(projectDir, ".agents", "skills");
      expect(readdirSync(installedSkillsDir).sort()).toEqual(
        CANONICAL_CSTACKED_SKILLS.map((skill) => skill.id).sort(),
      );
      for (const skill of CANONICAL_CSTACKED_SKILLS) {
        expect(hashSkillTree(join(installedSkillsDir, skill.id))).toBe(
          hashSkillTree(join(repoRoot, skill.sourceRoot)),
        );
      }

      const manifest = JSON.parse(
        readFileSync(join(projectDir, ".cstacked", "installation-manifest.json"), "utf8"),
      ) as { scope: string; placements: Array<{ packageVersion: string }> };
      expect(manifest.scope).toBe("project");
      expect(manifest.placements).toHaveLength(34);
      expect(manifest.placements.every((p) => p.packageVersion === "0.0.2")).toBe(true);
      expect(readdirSync(homeDir).filter((entry) => !(label === "bun" && entry === ".bun"))).toEqual([]);

      const usageRun = spawnSync(runtimeBin, [builtFile, "unknown-subcommand"], {
        cwd: projectDir,
        env: isolatedEnv,
        encoding: "utf8",
        timeout: 30000,
      });
      if (usageRun.error) throw usageRun.error;
      expect(usageRun.status).toBe(2);
      expect(usageRun.stderr).toContain("unknown-subcommand");
    }
  } finally {
    if (!hadDistBefore) {
      rmSync(distDir, { recursive: true, force: true });
    }
  }
}, 60000);


