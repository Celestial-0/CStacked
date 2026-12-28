import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CANONICAL_CSTACKED_SKILLS } from "../cli/core/inventory/index.ts";
import { assertPackageManifest, expectedNpmInventory } from "../scripts/release/archive.ts";
import {
  cleanupWorkspaces,
  cleanSubprocessEnv,
  createSandbox,
  createWorkspace,
  put as writeFixture,
  readRepoVersion,
  repoRoot,
} from "./helpers/cli-workspace.ts";
import {
  CLI_BUILD_DIR_NAME,
  CLI_BUNDLE_FILENAME,
  CLI_BUNDLE_RELATIVE_PATH,
  CLI_ENTRY_RELATIVE_PATH,
  CLI_LICENSE_BANNER,
  POSIX_NODE_SHEBANG,
  assertValidCliBundle,
  buildCliBundle,
  validateCliBundleSource,
} from "../scripts/build-cli.ts";

const CANONICAL_AUTHOR_NAME = "Yash Kumar Singh (Celestial-0)";
const CANONICAL_COPYRIGHT_LINE = `Copyright (c) 2026 ${CANONICAL_AUTHOR_NAME}`;
const CANONICAL_SKILL_NOTICE = [
  "# CStacked attribution",
  "",
  CANONICAL_COPYRIGHT_LINE,
  "",
  "This skill and its bundled written references are part of",
  "[CStacked](https://github.com/Celestial-0/CStacked) by **Yash Kumar Singh",
  "(Celestial-0)** and are licensed under",
  "[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).",
  "",
  "When sharing or adapting this skill, retain this notice, credit CStacked and",
  "Yash Kumar Singh (Celestial-0), link to the license, and indicate changes.",
  "",
].join("\n");
const CANONICAL_ADAPTER_NOTICE = [
  "# CStacked adapter attribution",
  "",
  CANONICAL_COPYRIGHT_LINE,
  "",
  "The CStacked adapter documentation and configuration examples in this",
  "directory are written content from",
  "[CStacked](https://github.com/Celestial-0/CStacked) by **Yash Kumar Singh",
  "(Celestial-0)** and are licensed under",
  "[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).",
  "",
  "When sharing or adapting an adapter, retain this notice, credit CStacked and",
  "Yash Kumar Singh (Celestial-0), link to the license, and indicate changes.",
  "",
].join("\n");
const STALE_ATTRIBUTION_PATTERNS: readonly RegExp[] = [
  /Copyright \(c\) 2026 Celestial-0\b/,
  /CStacked by Celestial-0\b/,
  /by \*\*Celestial-0\*\*/,
  /credit CStacked and\s+Celestial-0\b/,
  /credit to Celestial-0\b/,
  /by Celestial-0\./,
];

afterEach(cleanupWorkspaces);

function readRepoFile(relativePath: string): string {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

test("package.json declares valid release metadata, canonical author, build command, and explicit public files", () => {
  const pkg = JSON.parse(readRepoFile("package.json")) as {
    name?: string;
    private?: boolean;
    version?: string;
    author?: unknown;
    license?: string;
    engines?: Record<string, string>;
    bin?: Record<string, string>;
    files?: string[];
    scripts?: Record<string, string>;
    dependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
  };

  expect(() => assertPackageManifest(pkg)).not.toThrow();
  expect(pkg.author).toEqual({
    name: CANONICAL_AUTHOR_NAME,
    email: "yashkumarsingh.work@gmail.com",
    url: "https://github.com/Celestial-0",
  });
  expect(Array.isArray(pkg.files)).toBe(true);
  expect(pkg.files).toContain("dist/cstacked.mjs");
  expect(pkg.files).toContain("LICENSE.md");
  expect(pkg.files).toContain("NOTICE.md");
  expect(pkg.files).toContain("README.md");
  expect(pkg.files).toContain("adapters/README.md");
  expect(pkg.files).toContain("adapters/NOTICE.md");
  expect(pkg.files?.some((entry) => entry.includes("*"))).toBe(false);

  expect(pkg.scripts?.build).toBe("bun scripts/build-cli.ts");
});

test("split licensing and uniform attribution are reflected in LICENSE.md, NOTICE.md, README.md, adapters/, all 34 skill NOTICE.md files, and .gitignore", () => {
  const licenseMd = readRepoFile("LICENSE.md");
  expect(licenseMd).not.toContain("\r");
  expect(licenseMd).toContain("(MIT AND CC-BY-4.0)");
  expect(licenseMd).toContain("CC BY 4.0");
  expect(licenseMd).toContain("MIT License");
  expect(licenseMd).toContain("dist/cstacked.mjs");
  expect(licenseMd).toContain(CANONICAL_COPYRIGHT_LINE);
  expect(licenseMd).toContain(`> ${CANONICAL_COPYRIGHT_LINE}`);
  expect(licenseMd).toContain("[CStacked](https://github.com/Celestial-0/CStacked)");
  expect(licenseMd).toMatch(/CLI executable/i);
  expect(licenseMd).toMatch(/TypeScript/i);
  expect(licenseMd).toMatch(/repository tooling/i);
  expect(licenseMd).not.toMatch(/tooling in\s+the source repository are licensed under the MIT License/i);

  const noticeMd = readRepoFile("NOTICE.md");
  expect(noticeMd).not.toContain("\r");
  expect(noticeMd).toContain(CANONICAL_COPYRIGHT_LINE);
  expect(noticeMd).toContain(`**${CANONICAL_AUTHOR_NAME}**`);
  expect(noticeMd).toContain("[CStacked](https://github.com/Celestial-0/CStacked)");
  expect(noticeMd).toContain("CC BY");
  expect(noticeMd).toContain("MIT");
  expect(noticeMd).toContain("dist/cstacked.mjs");

  const readmeMd = readRepoFile("README.md");
  expect(readmeMd).not.toContain("\r");
  expect(readmeMd).toContain(readRepoVersion());
  expect(readmeMd).toContain("bunx cstacked install");
  expect(readmeMd).toContain("npx cstacked install");
  expect(readmeMd).toContain("bunx skills add Celestial-0/CStacked");
  expect(readmeMd).toContain("Node >= 24.24.0");
  expect(readmeMd).toContain("MIT");
  expect(readmeMd).toContain("CC BY 4.0");
  expect(readmeMd).toContain("[CStacked](https://github.com/Celestial-0/CStacked)");
  expect(readmeMd).toMatch(/Yash Kumar\s+Singh\s+\(Celestial-0\)/);
  expect(readmeMd).toMatch(/reference-only/i);
  expect(readmeMd).toContain("adapters/");

  const adaptersNotice = readRepoFile("adapters/NOTICE.md");
  expect(adaptersNotice).toBe(CANONICAL_ADAPTER_NOTICE);

  for (const [label, content] of [
    ["LICENSE.md", licenseMd],
    ["NOTICE.md", noticeMd],
    ["README.md", readmeMd],
    ["adapters/NOTICE.md", adaptersNotice],
  ] as const) {
    for (const stalePattern of STALE_ATTRIBUTION_PATTERNS) {
      expect(content, `${label} matched stale attribution pattern ${stalePattern}`).not.toMatch(stalePattern);
    }
  }

  for (const skill of CANONICAL_CSTACKED_SKILLS) {
    const skillNoticePath = `${skill.sourceRoot}/NOTICE.md`;
    const skillNoticeBytes = readFileSync(join(repoRoot, skillNoticePath));
    expect(skillNoticeBytes.includes(0x0d), `${skillNoticePath} must use LF line endings`).toBe(false);
    const skillNoticeText = skillNoticeBytes.toString("utf8");
    if (existsSync(join(repoRoot, skill.sourceRoot, "scripts"))) {
      expect(skillNoticeText, `${skillNoticePath} must carry copyright`).toContain(CANONICAL_COPYRIGHT_LINE);
      expect(skillNoticeText, `${skillNoticePath} must credit author`).toContain(`**${CANONICAL_AUTHOR_NAME}**`);
      expect(skillNoticeText, `${skillNoticePath} must declare CC BY 4.0 for docs`).toContain("CC BY 4.0");
      expect(skillNoticeText, `${skillNoticePath} must declare MIT for shipped scripts`).toContain("MIT");
      for (const stalePattern of STALE_ATTRIBUTION_PATTERNS) {
        expect(skillNoticeText, `${skillNoticePath} matched stale attribution pattern ${stalePattern}`).not.toMatch(stalePattern);
      }
    } else {
      expect(skillNoticeText, `${skillNoticePath} drifted from canonical notice`).toBe(CANONICAL_SKILL_NOTICE);
    }
  }

  const adaptersReadme = readRepoFile("adapters/README.md");
  expect(adaptersReadme).toContain(readRepoVersion());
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
  writeFixture(
    sandbox,
    "cli/main.ts",
    '#!/usr/bin/env bun\r\nimport { join } from "node:path";\r\nconsole.log(join("a", "b"));\r\n',
  );
  writeFixture(outDir, "stale.mjs", "console.log('stale');\n");
  writeFixture(outDir, "nested/junk.txt", "stale\n");

  const built = await buildCliBundle({ packageRoot: sandbox, outDir });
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
  expect(text.startsWith(`${POSIX_NODE_SHEBANG}${CLI_LICENSE_BANNER}`)).toBe(true);
  expect(validateCliBundleSource(text).ok).toBe(true);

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
  const baseManifest = JSON.parse(readRepoFile("package.json"));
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

test("bun run build emits an isolated standalone bundle with working Node and Bun entrypoints", () => {
  const fixture = createSandbox("cstacked-bundle-checkout-");
  writeFixture(fixture, "package.json", readRepoFile("package.json"));
  writeFixture(fixture, "skills/engineering/alpha/SKILL.md", "# Alpha\n");
  cpSync(join(repoRoot, "cli"), join(fixture, "cli"), { recursive: true });
  for (const script of ["build-cli.ts", "release/contract.ts"]) {
    writeFixture(fixture, `scripts/${script}`, readRepoFile(`scripts/${script}`));
  }
  const buildRun = spawnSync(process.execPath, ["run", "build"], {
    cwd: fixture,
    env: cleanSubprocessEnv(),
    encoding: "utf8",
    timeout: 30000,
  });
  if (buildRun.error) throw buildRun.error;
  expect(buildRun.status).toBe(0);
  expect(buildRun.stdout).toContain(CLI_BUNDLE_RELATIVE_PATH);
  expect(readdirSync(join(fixture, CLI_BUILD_DIR_NAME))).toEqual([CLI_BUNDLE_FILENAME]);
  const builtFile = join(fixture, CLI_BUNDLE_RELATIVE_PATH);
  const source = readFileSync(builtFile, "utf8");
  expect(source.startsWith(`${POSIX_NODE_SHEBANG}${CLI_LICENSE_BANNER}`)).toBe(true);
  expect(source).toContain(CANONICAL_COPYRIGHT_LINE);
  expect(source).toContain("SPDX-License-Identifier: MIT");
  expect(assertValidCliBundle(source).imports).toContain("node:util");

  // Exhaustive argument cases live in cli-adapter; full packed workflows live in release-artifact.
  for (const [label, runtime] of [["node", "node"], ["bun", process.execPath]] as const) {
    const { projectDir, homeDir } = createWorkspace(`cstacked-bundle-${label}-`);
    const env = cleanSubprocessEnv({
      HOME: homeDir,
      USERPROFILE: homeDir,
      XDG_CONFIG_HOME: join(homeDir, ".config"),
      CLAUDE_CONFIG_DIR: join(homeDir, ".claude"),
      CODEX_HOME: join(homeDir, ".codex"),
      NO_COLOR: "1",
    });
    const invoke = (args: string[]) => {
      const result = spawnSync(runtime, [builtFile, ...args], { cwd: projectDir, env, encoding: "utf8", timeout: 20000 });
      if (result.error) throw result.error;
      return result;
    };
    const version = invoke(["--version"]);
    expect(version.status).toBe(0);
    expect(version.stderr).toBe("");
    expect(version.stdout.trim()).toBe(`cstacked ${readRepoVersion()}`);

    const listed = invoke(["list"]);
    expect(listed.status).toBe(0);
    expect(listed.stderr).toBe("");
    expect(listed.stdout).toContain("CStacked skills (1):");
    expect(listed.stdout).toContain("alpha");
    expect(readdirSync(projectDir)).toEqual([]);
    expect(readdirSync(homeDir).filter((entry) => !(label === "bun" && entry === ".bun"))).toEqual([]);

    const invalid = invoke(["list", "--help", "--unknown"]);
    expect(invalid.status).toBe(2);
    expect(invalid.stdout).toBe("");
    expect(invalid.stderr).toContain("Error:");

    const installed = invoke(["install", "-gya", "codex", "-salpha"]);
    expect(installed.status).toBe(0);
    expect(installed.stderr).toBe("");
    expect(installed.stdout).toContain("1 installed");
    expect(readFileSync(join(homeDir, ".agents/skills/alpha/SKILL.md"), "utf8")).toBe("# Alpha\n");
    expect(readdirSync(projectDir)).toEqual([]);
  }
}, 30000);

