import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, parse } from "node:path";
import { CANONICAL_CSTACKED_SKILLS, hashSkillTree, SKILL_TREE_HASH_VERSION } from "../cli/core/inventory/index.ts";
import { type InstallationManifest } from "../cli/index.ts";
import { runCli, type CliOptions } from "../cli/cli.ts";

// Schema v1 storage paths are observable contracts, independent of engine constants.
const CSTACKED_METADATA_DIRNAME = ".cstacked";
const INSTALLATION_MANIFEST_FILENAME = "installation-manifest.json";
const INSTALLATION_MANIFEST_SCHEMA_VERSION = 1;
const repoRoot = dirname(import.meta.dirname);
const sandboxes: string[] = [];

afterEach(() => {
  for (const dir of sandboxes.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function createSandbox(prefix = "cstacked-cli-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  sandboxes.push(dir);
  return dir;
}

function createWorkspace(): { root: string; projectDir: string; homeDir: string } {
  const root = createSandbox();
  const projectDir = join(root, "project");
  const homeDir = join(root, "home");
  mkdirSync(projectDir, { recursive: true });
  mkdirSync(homeDir, { recursive: true });
  return { root, projectDir, homeDir };
}

function put(root: string, relativePath: string, contents: string | Buffer): void {
  const destination = join(root, relativePath);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, contents);
}

async function invokeCli(
  argv: readonly string[],
  overrides: Partial<CliOptions> & { packageRoot?: string } = {},
): Promise<{ code: number; stdout: string; stderr: string; projectDir: string; homeDir: string }> {
  const workspace = overrides.cwd && overrides.homeDir ? null : createWorkspace();
  const projectDir = overrides.cwd ?? workspace!.projectDir;
  const homeDir = overrides.homeDir ?? workspace!.homeDir;
  let stdout = "";
  let stderr = "";

  const code = await runCli(argv, {
    packageRoot: overrides.packageRoot ?? repoRoot,
    cwd: projectDir,
    homeDir,
    env: overrides.env ?? {},
    isInteractive: overrides.isInteractive ?? false,
    promptLine: overrides.promptLine,
    stdout: (chunk) => {
      stdout += chunk;
    },
    stderr: (chunk) => {
      stderr += chunk;
    },
  });

  return { code, stdout, stderr, projectDir, homeDir };
}

test("cstacked list prints all 34 bundled skills grouped by engineering, communication, and root without mutating files", async () => {
  const { code, stdout, stderr, projectDir, homeDir } = await invokeCli(["list"]);

  expect(code).toBe(0);
  expect(stderr).toBe("");
  expect(stdout).toContain("34");

  const engineeringIdx = stdout.indexOf("engineering");
  const communicationIdx = stdout.indexOf("communication");
  const rootIdx = stdout.indexOf("root");
  expect(engineeringIdx).toBeGreaterThanOrEqual(0);
  expect(communicationIdx).toBeGreaterThan(engineeringIdx);
  expect(rootIdx).toBeGreaterThan(communicationIdx);

  for (const skill of CANONICAL_CSTACKED_SKILLS) {
    expect(stdout).toContain(skill.id);
  }
  expect(stdout.indexOf("tdd")).toBeGreaterThan(engineeringIdx);
  expect(stdout.indexOf("tdd")).toBeLessThan(communicationIdx);
  expect(stdout.indexOf("edit-prose")).toBeGreaterThan(communicationIdx);
  expect(stdout.indexOf("edit-prose")).toBeLessThan(rootIdx);
  expect(stdout.indexOf("cstacked-preferences")).toBeGreaterThan(rootIdx);

  expect(readdirSync(projectDir)).toEqual([]);
  expect(readdirSync(homeDir)).toEqual([]);
});

test("cstacked --version reads package version dynamically from injected packageRoot and --help prints concise usage", async () => {
  const realVersion = await invokeCli(["--version"]);
  expect(realVersion.code).toBe(0);
  expect(realVersion.stderr).toBe("");
  expect(realVersion.stdout.trim()).toContain("0.0.2");

  const syntheticPkg = createSandbox("cstacked-pkg-ver-");
  put(syntheticPkg, "package.json", JSON.stringify({ name: "cstacked", version: "9.8.7" }));
  put(syntheticPkg, "skills/alpha/SKILL.md", "# Alpha\n");

  const customVersion = await invokeCli(["-v"], { packageRoot: syntheticPkg });
  expect(customVersion.code).toBe(0);
  expect(customVersion.stdout.trim()).toContain("9.8.7");

  const topHelp = await invokeCli(["--help"]);
  expect(topHelp.code).toBe(0);
  expect(topHelp.stderr).toBe("");
  expect(topHelp.stdout).toContain("install");
  expect(topHelp.stdout).toContain("list");

  const installHelp = await invokeCli(["install", "--help"]);
  expect(installHelp.code).toBe(0);
  expect(installHelp.stdout).toContain("--agent");
  expect(installHelp.stdout).toContain("--dir");
  expect(installHelp.stdout).toContain("--global");
  expect(installHelp.stdout).toContain("--skill");
  expect(installHelp.stdout).toContain("--category");
  expect(installHelp.stdout).toContain("--yes");

  const listHelp = await invokeCli(["list", "--help"]);
  expect(listHelp.code).toBe(0);
  expect(listHelp.stdout).toContain("list");
});

test("CLI returns exit code 2 for usage errors and exit code 1 for operational package errors", async () => {
  const noArgs = await invokeCli([]);
  expect(noArgs.code).toBe(2);
  expect(noArgs.stderr).not.toBe("");

  const unknownCmd = await invokeCli(["bogus"]);
  expect(unknownCmd.code).toBe(2);
  expect(unknownCmd.stderr).toContain("bogus");

  const unknownFlag = await invokeCli(["list", "--nope"]);
  expect(unknownFlag.code).toBe(2);
  expect(unknownFlag.stderr).toContain("--nope");

  const brokenPkg = createSandbox("cstacked-broken-pkg-");
  const missingMeta = await invokeCli(["--version"], { packageRoot: brokenPkg });
  expect(missingMeta.code).toBe(1);
  expect(missingMeta.stderr).not.toBe("");

  put(brokenPkg, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  const missingSkills = await invokeCli(["list"], { packageRoot: brokenPkg });
  expect(missingSkills.code).toBe(1);
  expect(missingSkills.stderr).not.toBe("");
});

test("fresh project cstacked install --yes installs all 34 skills flat into .agents/skills and records a scope-local Installation manifest outside discoverable roots", async () => {
  const { code, stdout, stderr, projectDir, homeDir } = await invokeCli(["install", "--yes"]);

  expect(code).toBe(0);
  expect(stderr).toBe("");
  expect(stdout).toContain("34");
  expect(stdout).toContain("universal");

  const skillsDest = join(projectDir, ".agents", "skills");
  const installedDirs = readdirSync(skillsDest).sort();
  expect(installedDirs).toEqual(CANONICAL_CSTACKED_SKILLS.map((skill) => skill.id).sort());
  expect(installedDirs).not.toContain(CSTACKED_METADATA_DIRNAME);
  expect(installedDirs).not.toContain(INSTALLATION_MANIFEST_FILENAME);

  // Global home directory must remain untouched during project installation.
  expect(readdirSync(homeDir)).toEqual([]);

  // Manifest lives outside discoverable skill roots under <project>/.cstacked/.
  const manifestPath = join(projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME);
  expect(existsSync(manifestPath)).toBe(true);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as InstallationManifest;

  expect(manifest.schemaVersion).toBe(INSTALLATION_MANIFEST_SCHEMA_VERSION);
  expect(manifest.hashVersion).toBe(SKILL_TREE_HASH_VERSION);
  expect(manifest.scope).toBe("project");
  expect(manifest.placements).toHaveLength(34);

  const bySkillId = new Map(manifest.placements.map((placement) => [placement.skillId, placement]));
  for (const skill of CANONICAL_CSTACKED_SKILLS) {
    const installedSkillDir = join(skillsDest, skill.id);
    const sourceSkillDir = join(repoRoot, skill.sourceRoot);
    const expectedDigest = hashSkillTree(sourceSkillDir);
    expect(hashSkillTree(installedSkillDir)).toBe(expectedDigest);

    const placement = bySkillId.get(skill.id);
    expect(placement).toBeDefined();
    expect(placement?.category).toBe(skill.category);
    expect(placement?.skillsDir).toBe(".agents/skills");
    expect(placement?.baselineDigest).toBe(expectedDigest);
    expect(placement?.hashVersion).toBe(SKILL_TREE_HASH_VERSION);
    expect(placement?.packageName).toBe("cstacked");
    expect(placement?.packageVersion).toBe("0.0.2");
    expect(placement?.agentTargets).toEqual(["universal"]);
  }
});

test("installed skills are self-contained copies with all local references intact after the source package cache is removed", async () => {
  const cachePkg = createSandbox("cstacked-ephemeral-cache-");
  cpSync(join(repoRoot, "package.json"), join(cachePkg, "package.json"));
  cpSync(join(repoRoot, "skills"), join(cachePkg, "skills"), { recursive: true });

  const { code, stderr, projectDir } = await invokeCli(["install", "--agent", "universal"], {
    packageRoot: cachePkg,
  });
  expect(code).toBe(0);
  expect(stderr).toBe("");

  // Simulate npx/bunx cache eviction immediately after installation.
  rmSync(cachePkg, { recursive: true, force: true });
  expect(existsSync(cachePkg)).toBe(false);

  const skillsDest = join(projectDir, ".agents", "skills");
  for (const [skillId, relativeAsset] of [
    ["merge-pr", "agents/openai.yaml"],
    ["tdd", "references/testing.md"],
    ["tdd", "references/celestials-taste.md"],
    ["cstacked", "references/routes.md"],
    ["edit-prose", "references/patterns.md"],
    ["edit-prose", "NOTICE.md"],
  ] as const) {
    const installedFile = join(skillsDest, skillId, relativeAsset);
    expect(lstatSync(installedFile).isSymbolicLink()).toBe(false);
    expect(lstatSync(installedFile).isFile()).toBe(true);
    const sourceSkill = CANONICAL_CSTACKED_SKILLS.find((entry) => entry.id === skillId)!;
    expect(readFileSync(installedFile)).toEqual(readFileSync(join(repoRoot, sourceSkill.sourceRoot, relativeAsset)));
  }

  for (const skill of CANONICAL_CSTACKED_SKILLS) {
    const installedSkillDir = join(skillsDest, skill.id);
    expect(lstatSync(installedSkillDir).isSymbolicLink()).toBe(false);
    expect(hashSkillTree(installedSkillDir)).toBe(hashSkillTree(join(repoRoot, skill.sourceRoot)));
  }
});

test("cstacked install supports --global, major agent targets (universal, codex, claude-code, opencode, cursor), overlapping target groups, and --dir", async () => {
  // 1. Global install with --global works even when cwd === homeDir, and leaves a separate project untouched.
  const globalWorkspace = createWorkspace();
  const globalRes = await invokeCli(["install", "--global", "--agent", "universal", "--skill", "tdd"], {
    cwd: globalWorkspace.homeDir,
    homeDir: globalWorkspace.homeDir,
  });
  expect(globalRes.code).toBe(0);
  expect(globalRes.stderr).toBe("");
  expect(existsSync(join(globalWorkspace.homeDir, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);
  const globalManifest = JSON.parse(
    readFileSync(join(globalWorkspace.homeDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME), "utf8"),
  ) as InstallationManifest;
  expect(globalManifest.scope).toBe("global");
  expect(globalManifest.placements).toHaveLength(1);
  expect(globalManifest.placements[0]?.skillsDir).toBe(".agents/skills");
  expect(globalManifest.placements[0]?.agentTargets).toEqual(["universal"]);

  // 2. Project install targeting overlapping universal agents (codex, opencode, cursor) + claude-code.
  const multiRes = await invokeCli([
    "install",
    "--agent",
    "codex",
    "--agent",
    "opencode,cursor",
    "--agent=claude-code",
    "--skill",
    "tdd",
  ]);
  expect(multiRes.code).toBe(0);
  expect(multiRes.stderr).toBe("");
  expect(existsSync(join(multiRes.projectDir, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);
  expect(existsSync(join(multiRes.projectDir, ".claude", "skills", "tdd", "SKILL.md"))).toBe(true);
  expect(readdirSync(multiRes.homeDir)).toEqual([]);

  const multiManifest = JSON.parse(
    readFileSync(join(multiRes.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME), "utf8"),
  ) as InstallationManifest;
  expect(multiManifest.placements).toHaveLength(2);
  const agentsPlacement = multiManifest.placements.find((p) => p.skillsDir === ".agents/skills");
  const claudePlacement = multiManifest.placements.find((p) => p.skillsDir === ".claude/skills");
  expect(agentsPlacement?.agentTargets).toEqual(["codex", "cursor", "opencode"]);
  expect(claudePlacement?.agentTargets).toEqual(["claude-code"]);

  // 3. Global claude-code respects default ~/.claude/skills AND explicit CLAUDE_CONFIG_DIR env override.
  const claudeDefault = await invokeCli(["install", "--global", "--agent", "claude-code", "--skill", "cstacked"]);
  expect(claudeDefault.code).toBe(0);
  expect(existsSync(join(claudeDefault.homeDir, ".claude", "skills", "cstacked", "SKILL.md"))).toBe(true);

  const customClaudeCfg = createSandbox("cstacked-claude-cfg-");
  const claudeEnvRes = await invokeCli(["install", "--global", "--agent", "claude-code", "--skill", "cstacked"], {
    env: { CLAUDE_CONFIG_DIR: customClaudeCfg },
  });
  expect(claudeEnvRes.code).toBe(0);
  expect(existsSync(join(customClaudeCfg, "skills", "cstacked", "SKILL.md"))).toBe(true);

  // Relative CLAUDE_CONFIG_DIR resolves against homeDir (never cwd/projectDir), so changing cwd keeps global resolution identical.
  const relHome = createSandbox("cstacked-claude-rel-home-");
  const relProjectA = createSandbox("cstacked-claude-rel-proj-a-");
  const relProjectB = createSandbox("cstacked-claude-rel-proj-b-");
  const relEnv = { CLAUDE_CONFIG_DIR: ".config/claude-custom" };

  const relInstallA = await invokeCli(["install", "--global", "--agent", "claude-code", "--skill", "cstacked"], {
    cwd: relProjectA,
    homeDir: relHome,
    env: relEnv,
  });
  expect(relInstallA.code).toBe(0);
  expect(existsSync(join(relHome, ".config", "claude-custom", "skills", "cstacked", "SKILL.md"))).toBe(true);
  expect(existsSync(join(relProjectA, ".config"))).toBe(false);

  const relInstallB = await invokeCli(["install", "--global", "--agent", "claude-code", "--skill", "cstacked"], {
    cwd: relProjectB,
    homeDir: relHome,
    env: relEnv,
  });
  expect(relInstallB.code).toBe(0);
  expect(relInstallB.stdout).toContain("1 unchanged");
  expect(existsSync(join(relProjectB, ".config"))).toBe(false);

  const relStatusB = await invokeCli(["status", "--global", "--agent", "claude-code"], {
    cwd: relProjectB,
    homeDir: relHome,
    env: relEnv,
  });
  expect(relStatusB.code).toBe(0);
  expect(relStatusB.stdout).toContain("1 clean");

  // Global protected-root collision check also resolves relative CLAUDE_CONFIG_DIR against homeDir (not projectDir).
  const relCollisionCustom = await invokeCli(
    ["install", "--dir", join(relHome, ".config", "claude-custom", "skills"), "--skill", "cstacked"],
    {
      cwd: relProjectA,
      homeDir: relHome,
      env: relEnv,
    },
  );
  expect(relCollisionCustom.code).toBe(1);
  expect(relCollisionCustom.stderr).toContain("collides");

  // 4. Custom --dir installs directly into custom dir and stores manifest outside discoverable skill roots.
  const customWorkspace = createWorkspace();
  const customDir = join(customWorkspace.projectDir, "vendor-agent-skills");
  const customRes = await invokeCli(["install", "--dir", "vendor-agent-skills", "--skill", "edit-prose"], {
    cwd: customWorkspace.projectDir,
    homeDir: customWorkspace.homeDir,
  });
  expect(customRes.code).toBe(0);
  expect(customRes.stderr).toBe("");
  expect(readdirSync(customDir)).toEqual(["edit-prose"]);
  expect(existsSync(join(customDir, "edit-prose", "SKILL.md"))).toBe(true);
  expect(existsSync(join(customWorkspace.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  const customManifestPath = join(
    customWorkspace.projectDir,
    ".vendor-agent-skills.cstacked",
    INSTALLATION_MANIFEST_FILENAME,
  );
  expect(existsSync(customManifestPath)).toBe(true);
  const customManifest = JSON.parse(readFileSync(customManifestPath, "utf8")) as InstallationManifest;
  expect(customManifest.scope).toBe("custom");
  expect(customManifest.placements).toHaveLength(1);
  expect(customManifest.placements[0]?.skillsDir).toBe(".");
  expect(customManifest.placements[0]?.agentTargets).toEqual(["custom"]);

  // 5. Project directory nested inside homeDir works normally without false project/global collision.
  const nestedHome = createSandbox("cstacked-nested-home-");
  const nestedProject = join(nestedHome, "workspace", "my-app");
  mkdirSync(nestedProject, { recursive: true });
  const nestedRes = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    cwd: nestedProject,
    homeDir: nestedHome,
  });
  expect(nestedRes.code).toBe(0);
  expect(existsSync(join(nestedProject, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);
  expect(existsSync(join(nestedHome, ".agents"))).toBe(false);
});

test("cstacked install rejects unsupported scope/target combinations and physical project/global collisions before any write", async () => {
  // Unsupported scope/target combinations -> exit 2, zero writes.
  const comboWorkspace = createWorkspace();
  const customDir = join(comboWorkspace.root, "custom-out");

  const globalWithDir = await invokeCli(["install", "--global", "--dir", customDir, "--skill", "tdd"], {
    cwd: comboWorkspace.projectDir,
    homeDir: comboWorkspace.homeDir,
  });
  expect(globalWithDir.code).toBe(2);
  expect(existsSync(customDir)).toBe(false);

  const agentWithDir = await invokeCli(["install", "--agent", "codex", "--dir", customDir, "--skill", "tdd"], {
    cwd: comboWorkspace.projectDir,
    homeDir: comboWorkspace.homeDir,
  });
  expect(agentWithDir.code).toBe(2);
  expect(existsSync(customDir)).toBe(false);

  const unknownAgent = await invokeCli(["install", "--agent", "mystery-ide", "--skill", "tdd"], {
    cwd: comboWorkspace.projectDir,
    homeDir: comboWorkspace.homeDir,
  });
  expect(unknownAgent.code).toBe(2);
  expect(unknownAgent.stderr).toContain("mystery-ide");

  const dupDir = await invokeCli(["install", "--dir", customDir, "--dir", `${customDir}-2`, "--skill", "tdd"], {
    cwd: comboWorkspace.projectDir,
    homeDir: comboWorkspace.homeDir,
  });
  expect(dupDir.code).toBe(2);

  const fsRoot = parse(comboWorkspace.root).root;
  const rootDir = await invokeCli(["install", "--dir", fsRoot, "--skill", "tdd"], {
    cwd: comboWorkspace.projectDir,
    homeDir: comboWorkspace.homeDir,
  });
  expect(rootDir.code).toBe(2);

  expect(readdirSync(comboWorkspace.projectDir)).toEqual([]);
  expect(readdirSync(comboWorkspace.homeDir)).toEqual([]);

  // Physical project/global collision: project cwd === homeDir.
  const sameDir = createSandbox("cstacked-collide-same-");
  const sameRes = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    cwd: sameDir,
    homeDir: sameDir,
  });
  expect(sameRes.code).toBe(1);
  expect(sameRes.stderr.toLowerCase()).toContain("collides");
  expect(readdirSync(sameDir)).toEqual([]);

  // Physical project/global collision via symlink/junction pointing projectDir -> homeDir.
  const linkRoot = createSandbox("cstacked-collide-link-");
  const realHome = join(linkRoot, "real-home");
  const linkedProject = join(linkRoot, "linked-project");
  mkdirSync(realHome, { recursive: true });
  symlinkSync(realHome, linkedProject, process.platform === "win32" ? "junction" : "dir");
  const linkedRes = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    cwd: linkedProject,
    homeDir: realHome,
  });
  expect(linkedRes.code).toBe(1);
  expect(linkedRes.stderr.toLowerCase()).toContain("collides");
  expect(readdirSync(realHome)).toEqual([]);

  // Physical project/global collision: CLAUDE_CONFIG_DIR points to <project>/.claude.
  const claudeCollide = createWorkspace();
  const claudeCollideRes = await invokeCli(["install", "--agent", "claude-code", "--skill", "tdd"], {
    cwd: claudeCollide.projectDir,
    homeDir: claudeCollide.homeDir,
    env: { CLAUDE_CONFIG_DIR: join(claudeCollide.projectDir, ".claude") },
  });
  expect(claudeCollideRes.code).toBe(1);
  expect(claudeCollideRes.stderr.toLowerCase()).toContain("collides");
  expect(readdirSync(claudeCollide.projectDir)).toEqual([]);

  // Custom --dir colliding with global skills root or project metadata directory.
  const dirCollide = createWorkspace();
  const dirGlobalCollide = await invokeCli(
    ["install", "--dir", join(dirCollide.homeDir, ".agents", "skills"), "--skill", "tdd"],
    { cwd: dirCollide.projectDir, homeDir: dirCollide.homeDir },
  );
  expect(dirGlobalCollide.code).toBe(1);
  expect(readdirSync(dirCollide.homeDir)).toEqual([]);

  const dirMetaCollide = await invokeCli(
    ["install", "--dir", join(dirCollide.projectDir, CSTACKED_METADATA_DIRNAME), "--skill", "tdd"],
    { cwd: dirCollide.projectDir, homeDir: dirCollide.homeDir },
  );
  expect(dirMetaCollide.code).toBe(1);
  expect(readdirSync(dirCollide.projectDir)).toEqual([]);

  // Interactive project install inside homeDir rejects collision BEFORE prompting.
  let prompted = false;
  const interactiveCollide = await invokeCli(["install", "--skill", "tdd"], {
    cwd: sameDir,
    homeDir: sameDir,
    isInteractive: true,
    promptLine: async () => {
      prompted = true;
      return "universal";
    },
  });
  expect(interactiveCollide.code).toBe(1);
  expect(prompted).toBe(false);
  expect(readdirSync(sameDir)).toEqual([]);
});

test("cstacked install supports --skill and --category (including root) subsets and rejects unknown IDs or categories with exit code 2", async () => {
  // --category root installs only the 3 top-level skills.
  const rootCat = await invokeCli(["install", "--agent", "universal", "--category", "root"]);
  expect(rootCat.code).toBe(0);
  expect(readdirSync(join(rootCat.projectDir, ".agents", "skills")).sort()).toEqual([
    "cstacked",
    "cstacked-preferences",
    "focused-response",
  ]);

  // --category communication installs only edit-prose.
  const commCat = await invokeCli(["install", "--agent", "universal", "--category=communication"]);
  expect(commCat.code).toBe(0);
  expect(readdirSync(join(commCat.projectDir, ".agents", "skills"))).toEqual(["edit-prose"]);

  // --category engineering installs all 30 engineering skills.
  const engCat = await invokeCli(["install", "--agent", "universal", "--category", "engineering"]);
  expect(engCat.code).toBe(0);
  const expectedEng = CANONICAL_CSTACKED_SKILLS.filter((s) => s.category === "engineering")
    .map((s) => s.id)
    .sort();
  expect(readdirSync(join(engCat.projectDir, ".agents", "skills")).sort()).toEqual(expectedEng);

  // Union of --category root and --skill edit-prose + comma-separated --skill.
  const unionRes = await invokeCli([
    "install",
    "--agent",
    "universal",
    "--category",
    "root",
    "--skill",
    "edit-prose,tdd",
  ]);
  expect(unionRes.code).toBe(0);
  expect(readdirSync(join(unionRes.projectDir, ".agents", "skills")).sort()).toEqual([
    "cstacked",
    "cstacked-preferences",
    "edit-prose",
    "focused-response",
    "tdd",
  ]);

  // Unknown skill ID -> exit code 2, zero writes.
  const badSkill = await invokeCli(["install", "--agent", "universal", "--skill", "not-a-real-skill"]);
  expect(badSkill.code).toBe(2);
  expect(badSkill.stderr).toContain("not-a-real-skill");
  expect(readdirSync(badSkill.projectDir)).toEqual([]);

  // Unknown category -> exit code 2, zero writes.
  const badCat = await invokeCli(["install", "--agent", "universal", "--category", "unknown-cat"]);
  expect(badCat.code).toBe(2);
  expect(badCat.stderr).toContain("unknown-cat");
  expect(readdirSync(badCat.projectDir)).toEqual([]);

  // Empty comma segment -> exit code 2, zero writes.
  const trailingComma = await invokeCli(["install", "--agent", "universal", "--skill", "tdd,"]);
  expect(trailingComma.code).toBe(2);
  expect(readdirSync(trailingComma.projectDir)).toEqual([]);
});

test("subset installations merge into the Installation manifest and preserve unselected skills, baselines, provenance, and agent target associations", async () => {
  // Create two synthetic package versions to prove unselected placements preserve their original packageVersion & baselineDigest.
  const pkgV1 = createSandbox("cstacked-subset-v1-");
  put(pkgV1, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.1" }));
  put(pkgV1, "skills/engineering/tdd/SKILL.md", "# TDD v1\n");
  put(pkgV1, "skills/engineering/tdd/references/testing.md", "v1 guide\n");
  put(pkgV1, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v1\n");
  put(pkgV1, "skills/focused-response/SKILL.md", "# Focused Response v1\n");

  const pkgV2 = createSandbox("cstacked-subset-v2-");
  put(pkgV2, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkgV2, "skills/engineering/tdd/SKILL.md", "# TDD v2\n");
  put(pkgV2, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v2\n");
  put(pkgV2, "skills/focused-response/SKILL.md", "# Focused Response v2\n");

  const workspace = createWorkspace();
  const manifestPath = join(workspace.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME);
  const tddV1Digest = hashSkillTree(join(pkgV1, "skills", "engineering", "tdd"));
  const editV2Digest = hashSkillTree(join(pkgV2, "skills", "communication", "edit-prose"));
  const focusedV2Digest = hashSkillTree(join(pkgV2, "skills", "focused-response"));

  // Step 1: Install tdd for codex from v0.0.1.
  const step1 = await invokeCli(["install", "--agent", "codex", "--skill", "tdd"], {
    packageRoot: pkgV1,
    cwd: workspace.projectDir,
    homeDir: workspace.homeDir,
  });
  expect(step1.code).toBe(0);

  // Step 2: Install edit-prose for claude-code from v0.0.2 -> must preserve tdd (disk, v0.0.1 provenance, baseline, codex association).
  const step2 = await invokeCli(["install", "--agent", "claude-code", "--category", "communication"], {
    packageRoot: pkgV2,
    cwd: workspace.projectDir,
    homeDir: workspace.homeDir,
  });
  expect(step2.code).toBe(0);

  const manifestAfter2 = JSON.parse(readFileSync(manifestPath, "utf8")) as InstallationManifest;
  expect(manifestAfter2.placements).toHaveLength(2);
  const tddAfter2 = manifestAfter2.placements.find((p) => p.skillId === "tdd");
  const editAfter2 = manifestAfter2.placements.find((p) => p.skillId === "edit-prose");
  expect(tddAfter2?.packageVersion).toBe("0.0.1");
  expect(tddAfter2?.baselineDigest).toBe(tddV1Digest);
  expect(tddAfter2?.agentTargets).toEqual(["codex"]);
  expect(editAfter2?.packageVersion).toBe("0.0.2");
  expect(editAfter2?.baselineDigest).toBe(editV2Digest);
  expect(editAfter2?.agentTargets).toEqual(["claude-code"]);
  expect(hashSkillTree(join(workspace.projectDir, ".agents", "skills", "tdd"))).toBe(tddV1Digest);

  // Step 3: Add cursor association for already-clean tdd (same physical .agents/skills/tdd) and verify union of agentTargets.
  const step3 = await invokeCli(["install", "--agent", "cursor", "--skill", "tdd"], {
    packageRoot: pkgV1,
    cwd: workspace.projectDir,
    homeDir: workspace.homeDir,
  });
  expect(step3.code).toBe(0);
  expect(step3.stdout).toContain("1 unchanged");

  // Step 4: Install root category from v0.0.2 for universal -> preserves tdd (["codex", "cursor"], v0.0.1) & edit-prose (["claude-code"], v0.0.2).
  const step4 = await invokeCli(["install", "--agent", "universal", "--category", "root"], {
    packageRoot: pkgV2,
    cwd: workspace.projectDir,
    homeDir: workspace.homeDir,
  });
  expect(step4.code).toBe(0);

  const manifestFinal = JSON.parse(readFileSync(manifestPath, "utf8")) as InstallationManifest;
  expect(manifestFinal.placements).toHaveLength(3);

  const tddFinal = manifestFinal.placements.find((p) => p.skillId === "tdd");
  const editFinal = manifestFinal.placements.find((p) => p.skillId === "edit-prose");
  const focusedFinal = manifestFinal.placements.find((p) => p.skillId === "focused-response");

  expect(tddFinal?.skillsDir).toBe(".agents/skills");
  expect(tddFinal?.packageVersion).toBe("0.0.1");
  expect(tddFinal?.baselineDigest).toBe(tddV1Digest);
  expect(tddFinal?.agentTargets).toEqual(["codex", "cursor"]);

  expect(editFinal?.skillsDir).toBe(".claude/skills");
  expect(editFinal?.packageVersion).toBe("0.0.2");
  expect(editFinal?.baselineDigest).toBe(editV2Digest);
  expect(editFinal?.agentTargets).toEqual(["claude-code"]);

  expect(focusedFinal?.skillsDir).toBe(".agents/skills");
  expect(focusedFinal?.packageVersion).toBe("0.0.2");
  expect(focusedFinal?.baselineDigest).toBe(focusedV2Digest);
  expect(focusedFinal?.agentTargets).toEqual(["universal"]);
});

test("cstacked install prompts for agent targets in interactive mode, honors --yes, cancels cleanly, and requires explicit targets when non-interactive", async () => {
  // 1. Empty prompt response defaults to universal.
  let askedQuestion = "";
  const defaultPromptRes = await invokeCli(["install", "--skill", "tdd"], {
    isInteractive: true,
    promptLine: async (question) => {
      askedQuestion = question;
      return "";
    },
  });
  expect(defaultPromptRes.code).toBe(0);
  expect(askedQuestion).toContain("universal");
  expect(defaultPromptRes.stdout).toContain("Select agent target(s)");
  expect(existsSync(join(defaultPromptRes.projectDir, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);

  // 2. Numeric & named multi-target selection ("2, claude-code").
  const multiPromptRes = await invokeCli(["install", "--skill", "tdd"], {
    isInteractive: true,
    promptLine: async () => "2, claude-code",
  });
  expect(multiPromptRes.code).toBe(0);
  expect(existsSync(join(multiPromptRes.projectDir, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);
  expect(existsSync(join(multiPromptRes.projectDir, ".claude", "skills", "tdd", "SKILL.md"))).toBe(true);
  const multiPromptManifest = JSON.parse(
    readFileSync(
      join(multiPromptRes.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME),
      "utf8",
    ),
  ) as InstallationManifest;
  expect(multiPromptManifest.placements.find((p) => p.skillsDir === ".agents/skills")?.agentTargets).toEqual(["codex"]);
  expect(multiPromptManifest.placements.find((p) => p.skillsDir === ".claude/skills")?.agentTargets).toEqual(["claude-code"]);

  // 3. Cancel (null / EOF / Ctrl+C) exits 1 without mutating disk.
  const cancelRes = await invokeCli(["install", "--skill", "tdd"], {
    isInteractive: true,
    promptLine: async () => null,
  });
  expect(cancelRes.code).toBe(1);
  expect(cancelRes.stderr.toLowerCase()).toContain("cancelled");
  expect(readdirSync(cancelRes.projectDir)).toEqual([]);

  // 4. Invalid prompt response exits 2 without mutating disk.
  const badPromptRes = await invokeCli(["install", "--skill", "tdd"], {
    isInteractive: true,
    promptLine: async () => "99",
  });
  expect(badPromptRes.code).toBe(2);
  expect(readdirSync(badPromptRes.projectDir)).toEqual([]);

  // 5. --yes skips interactive target prompt and defaults to universal.
  let promptCalledWithYes = false;
  const yesRes = await invokeCli(["install", "--yes", "--skill", "tdd"], {
    isInteractive: true,
    promptLine: async () => {
      promptCalledWithYes = true;
      return "claude-code";
    },
  });
  expect(yesRes.code).toBe(0);
  expect(promptCalledWithYes).toBe(false);
  expect(existsSync(join(yesRes.projectDir, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);

  // 6. Non-interactive mode without --agent, --dir, or --yes exits 2 without mutating disk.
  const nonInteractiveRes = await invokeCli(["install", "--skill", "tdd"], {
    isInteractive: false,
  });
  expect(nonInteractiveRes.code).toBe(2);
  expect(nonInteractiveRes.stderr).toContain("--agent");
  expect(readdirSync(nonInteractiveRes.projectDir)).toEqual([]);
});

test("cstacked install aborts before writing on malformed manifests or pre-existing unmanaged destinations", async () => {
  // Malformed manifest fails before writing any skill.
  const badManifestWs = createWorkspace();
  put(
    badManifestWs.projectDir,
    `${CSTACKED_METADATA_DIRNAME}/${INSTALLATION_MANIFEST_FILENAME}`,
    "{ not valid json\n",
  );
  const badManifestRes = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    cwd: badManifestWs.projectDir,
    homeDir: badManifestWs.homeDir,
  });
  expect(badManifestRes.code).toBe(1);
  expect(existsSync(join(badManifestWs.projectDir, ".agents"))).toBe(false);

  // Existing unmanaged skill blocks the entire batch before writing any other selected skill.
  const existingWs = createWorkspace();
  put(existingWs.projectDir, ".agents/skills/tdd/SKILL.md", "# My Custom Local TDD\n");
  const existingRes = await invokeCli(["install", "--agent", "universal", "--skill", "diagnose,tdd"], {
    cwd: existingWs.projectDir,
    homeDir: existingWs.homeDir,
  });
  expect(existingRes.code).toBe(1);
  expect(readFileSync(join(existingWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe(
    "# My Custom Local TDD\n",
  );
  expect(existsSync(join(existingWs.projectDir, ".agents/skills/diagnose"))).toBe(false);
  expect(existsSync(join(existingWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
});

test("thin executable bootstrap cli/main.ts resolves default packageRoot portably under Bun, Node, special paths, and bin shims/symlinks", async () => {
  const mainEntry = join(repoRoot, "cli", "main.ts");
  expect(existsSync(mainEntry)).toBe(true);

  const mainSource = readFileSync(mainEntry, "utf8");
  expect(mainSource).toContain("import.meta.filename");
  expect(mainSource).not.toContain("node:url");
  expect(mainSource).not.toContain("import.meta.dirname");
  expect(mainSource).not.toContain("import.meta.dir");
  expect(mainSource).not.toContain("import.meta.main");
  expect(mainSource).not.toContain("Bun.");

  // 1. Direct execution via Bun in isolated project & home directories.
  const bunWs = createWorkspace();
  const isolatedEnv = {
    ...process.env,
    HOME: bunWs.homeDir,
    USERPROFILE: bunWs.homeDir,
    CLAUDE_CONFIG_DIR: "",
  };

  const listProc = spawnSync(process.execPath, [mainEntry, "list"], {
    cwd: bunWs.projectDir,
    env: isolatedEnv,
    encoding: "utf8",
    timeout: 20000,
  });
  expect(listProc.error).toBeUndefined();
  expect(listProc.status).toBe(0);
  expect(listProc.stdout).toContain("34");
  expect(listProc.stdout).toContain("engineering");
  expect(listProc.stdout).toContain("communication");
  expect(listProc.stdout).toContain("root");

  const installProc = spawnSync(process.execPath, [mainEntry, "install", "--yes", "--skill", "tdd"], {
    cwd: bunWs.projectDir,
    env: isolatedEnv,
    encoding: "utf8",
    timeout: 20000,
  });
  expect(installProc.error).toBeUndefined();
  expect(installProc.status).toBe(0);
  expect(existsSync(join(bunWs.projectDir, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);
  expect(existsSync(join(bunWs.homeDir, ".agents"))).toBe(false);
  expect(existsSync(join(bunWs.homeDir, ".claude"))).toBe(false);
  expect(existsSync(join(bunWs.homeDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 2. Real Node ESM execution from a package directory with spaces & URL-special characters (#, %) and symlink/shim.
  const nodeRoot = createSandbox("cstacked-node-bootstrap-");
  const specialPkg = join(nodeRoot, "pkg #1 100%");
  mkdirSync(join(specialPkg, "dist"), { recursive: true });
  put(specialPkg, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2-test" }));
  put(specialPkg, "skills/engineering/tdd/SKILL.md", "# TDD Node Test\n");
  put(specialPkg, "skills/cstacked/SKILL.md", "# CStacked Node Test\n");

  const buildResult = await Bun.build({
    entrypoints: [mainEntry],
    outdir: join(specialPkg, "dist"),
    naming: "cstacked.mjs",
    target: "node",
    format: "esm",
  });
  expect(buildResult.success).toBe(true);
  const builtEntry = join(specialPkg, "dist", "cstacked.mjs");

  const nodeWs = createWorkspace();
  const nodeEnv = {
    ...process.env,
    HOME: nodeWs.homeDir,
    USERPROFILE: nodeWs.homeDir,
    CLAUDE_CONFIG_DIR: "",
  };

  // Invoke built ESM directly via Node.
  const nodeVersionProc = spawnSync("node", [builtEntry, "--version"], {
    cwd: nodeWs.projectDir,
    env: nodeEnv,
    encoding: "utf8",
    timeout: 20000,
  });
  expect(nodeVersionProc.error).toBeUndefined();
  expect(nodeVersionProc.status).toBe(0);
  expect(nodeVersionProc.stdout.trim()).toBe("cstacked 0.0.2-test");

  // Invoke via symlinked package directory (pnpm / bin shim pattern) with --preserve-symlinks-main.
  const linkedPkgDir = join(nodeRoot, "linked-node-modules", "cstacked");
  mkdirSync(dirname(linkedPkgDir), { recursive: true });
  symlinkSync(specialPkg, linkedPkgDir, process.platform === "win32" ? "junction" : "dir");
  const linkedEntry = join(linkedPkgDir, "dist", "cstacked.mjs");

  const symlinkInstallProc = spawnSync(
    "node",
    ["--preserve-symlinks-main", linkedEntry, "install", "--yes", "--category", "root"],
    {
      cwd: nodeWs.projectDir,
      env: nodeEnv,
      encoding: "utf8",
      timeout: 20000,
    },
  );
  expect(symlinkInstallProc.error).toBeUndefined();
  expect(symlinkInstallProc.status).toBe(0);
  expect(existsSync(join(nodeWs.projectDir, ".agents", "skills", "cstacked", "SKILL.md"))).toBe(true);
  expect(existsSync(join(nodeWs.projectDir, ".agents", "skills", "tdd"))).toBe(false);

  // Also test direct file symlink (npm POSIX .bin/cstacked -> ../cstacked/dist/cstacked.mjs) when OS permits file symlinks.
  const binDir = join(nodeRoot, "linked-node-modules", ".bin");
  mkdirSync(binDir, { recursive: true });
  const fileSymlink = join(binDir, "cstacked.mjs");
  let createdFileSymlink = false;
  try {
    symlinkSync(builtEntry, fileSymlink, "file");
    createdFileSymlink = true;
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? (error as { code?: string }).code : undefined;
    if (process.platform !== "win32" || code !== "EPERM") {
      throw error;
    }
  }
  if (createdFileSymlink) {
    const fileLinkProc = spawnSync("node", ["--preserve-symlinks-main", fileSymlink, "--version"], {
      cwd: nodeWs.projectDir,
      env: nodeEnv,
      encoding: "utf8",
      timeout: 20000,
    });
    expect(fileLinkProc.error).toBeUndefined();
    expect(fileLinkProc.status).toBe(0);
    expect(fileLinkProc.stdout.trim()).toBe("cstacked 0.0.2-test");
  }
});

test("copy preserves empty directories inside skill trees, custom --dir merges subsets, interactive --global prompts with home paths, and missing flag values exit 2", async () => {
  // 1. Empty subdirectories inside a bundled skill are preserved and match complete-tree digest.
  const syntheticPkg = createSandbox("cstacked-empty-dir-pkg-");
  put(syntheticPkg, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(syntheticPkg, "skills/engineering/alpha/SKILL.md", "# Alpha\n");
  mkdirSync(join(syntheticPkg, "skills/engineering/alpha/assets/empty-sub"), { recursive: true });
  put(syntheticPkg, "skills/beta/SKILL.md", "# Beta\n");

  const customWs = createWorkspace();
  const customOut = join(customWs.root, "custom-skills");
  const firstCustom = await invokeCli(["install", "--dir", customOut, "--skill", "alpha"], {
    packageRoot: syntheticPkg,
    cwd: customWs.projectDir,
    homeDir: customWs.homeDir,
  });
  expect(firstCustom.code).toBe(0);
  expect(lstatSync(join(customOut, "alpha", "assets", "empty-sub")).isDirectory()).toBe(true);
  expect(hashSkillTree(join(customOut, "alpha"))).toBe(hashSkillTree(join(syntheticPkg, "skills/engineering/alpha")));

  // 2. Second custom --dir subset install merges into the sibling manifest and preserves alpha.
  const secondCustom = await invokeCli(["install", "--dir", customOut, "--skill", "beta"], {
    packageRoot: syntheticPkg,
    cwd: customWs.projectDir,
    homeDir: customWs.homeDir,
  });
  expect(secondCustom.code).toBe(0);
  const customManifest = JSON.parse(
    readFileSync(join(customWs.root, ".custom-skills.cstacked", INSTALLATION_MANIFEST_FILENAME), "utf8"),
  ) as InstallationManifest;
  expect(customManifest.placements.map((p) => p.skillId)).toEqual(["alpha", "beta"]);
  expect(readdirSync(customOut).sort()).toEqual(["alpha", "beta"]);

  // 3. Interactive --global install displays global paths and installs globally.
  const globalPromptRes = await invokeCli(["install", "--global", "--skill", "tdd"], {
    isInteractive: true,
    promptLine: async () => "3",
  });
  expect(globalPromptRes.code).toBe(0);
  expect(globalPromptRes.stdout).toContain("~/.claude/skills");
  expect(existsSync(join(globalPromptRes.homeDir, ".claude", "skills", "tdd", "SKILL.md"))).toBe(true);
  expect(readdirSync(globalPromptRes.projectDir)).toEqual([]);

  // 4. Missing option values and unexpected positional arguments return exit code 2.
  for (const badArgs of [
    ["install", "--agent"],
    ["install", "--skill"],
    ["install", "--category"],
    ["install", "--dir"],
    ["install", "--dir="],
    ["install", "--agent", "--global"],
    ["install", "extra-positional"],
    ["install", "--unknown-flag"],
  ]) {
    const res = await invokeCli(badArgs);
    expect(res.code).toBe(2);
    expect(res.stderr).not.toBe("");
  }
});
