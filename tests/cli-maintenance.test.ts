import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { SKILL_TREE_HASH_VERSION, hashSkillTree } from "../cli/core/inventory/index.ts";
import {
  TransactionRollbackError,
  inspectStatus,
  restoreSkills,
  uninstallSkills,
  type InstallationManifest,
} from "../cli/index.ts";
import { runCli, type CliOptions } from "../cli/cli.ts";

// Schema v1 storage paths are observable contracts, independent of engine constants.
const CSTACKED_BACKUPS_DIRNAME = "backups";
const CSTACKED_METADATA_DIRNAME = ".cstacked";
const INSTALLATION_MANIFEST_FILENAME = "installation-manifest.json";
const repoRoot = dirname(import.meta.dirname);
const sandboxes: string[] = [];
const cleanups: Array<() => void> = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) {
    try {
      cleanup();
    } catch {
      // Best-effort cleanup before removing temp directories.
    }
  }
  for (const dir of sandboxes.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function createSandbox(prefix = "cstacked-maint-"): string {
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

function put(root: string, relativePath: string, content: string): void {
  const target = join(root, ...relativePath.split("/"));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

function createSyntheticPackage(version = "0.0.2", suffix = ""): string {
  const pkgRoot = createSandbox(`cstacked-pkg-${version}-`);
  put(pkgRoot, "package.json", JSON.stringify({ name: "cstacked", version }, null, 2));
  put(pkgRoot, "skills/tdd/SKILL.md", `# TDD ${version}${suffix}\n`);
  put(pkgRoot, "skills/tdd/references/checklist.md", `Checklist ${version}${suffix}\n`);
  put(pkgRoot, "skills/grill-me/SKILL.md", `# Grill Me ${version}${suffix}\n`);
  put(pkgRoot, "skills/engineering/design-review/SKILL.md", `# Design Review ${version}${suffix}\n`);
  put(pkgRoot, "skills/communication/focused-response/SKILL.md", `# Focused Response ${version}${suffix}\n`);
  return pkgRoot;
}

async function invokeCli(
  argv: readonly string[],
  overrides: Partial<CliOptions> = {},
): Promise<{ code: number; stdout: string; stderr: string; prompts: string[] }> {
  let stdout = "";
  let stderr = "";
  const prompts: string[] = [];
  const code = await runCli(argv, {
    packageRoot: overrides.packageRoot ?? repoRoot,
    cwd: overrides.cwd,
    homeDir: overrides.homeDir,
    env: overrides.env ?? {},
    isInteractive: overrides.isInteractive ?? false,
    promptLine:
      overrides.promptLine ??
      (async (question) => {
        prompts.push(question);
        return null;
      }),
    stdout: (chunk) => {
      stdout += chunk;
    },
    stderr: (chunk) => {
      stderr += chunk;
    },
    signal: overrides.signal,
    transactionHooks: overrides.transactionHooks,
    now: overrides.now,
  });
  return { code, stdout, stderr, prompts };
}

function readManifest(manifestPath: string): InstallationManifest {
  return JSON.parse(readFileSync(manifestPath, "utf8")) as InstallationManifest;
}

function denyReadPermission(targetPath: string, isDirectory: boolean): boolean {
  if (process.platform === "win32") {
    const res = spawnSync("icacls", [targetPath, "/deny", "*S-1-1-0:(R)"], { encoding: "utf8" });
    if (res.status !== 0) return false;
    const restore = (): void => {
      spawnSync("icacls", [targetPath, "/remove:d", "*S-1-1-0"], { encoding: "utf8" });
    };
    try {
      if (isDirectory) {
        readdirSync(targetPath);
      } else {
        readFileSync(targetPath);
      }
      // Elevated Windows runners (e.g. SeBackupPrivilege) bypass read-deny ACLs like POSIX root.
      restore();
      return false;
    } catch {
      cleanups.push(restore);
      return true;
    }
  }
  if (typeof process.getuid === "function" && process.getuid() === 0) {
    return false;
  }
  chmodSync(targetPath, 0o000);
  cleanups.push(() => {
    chmodSync(targetPath, isDirectory ? 0o700 : 0o600);
  });
  return true;
}

function linkDir(target: string, linkPath: string): void {
  mkdirSync(dirname(linkPath), { recursive: true });
  symlinkSync(target, linkPath, process.platform === "win32" ? "junction" : "dir");
}

test("CLI --help and command help document status, restore, and uninstall and validate status usage flags", async () => {
  const pkg = createSyntheticPackage("0.0.2");

  const topHelp = await invokeCli(["--help"], { packageRoot: pkg });
  expect(topHelp.code).toBe(0);
  expect(topHelp.stdout).toContain("status");
  expect(topHelp.stdout).toContain("restore");
  expect(topHelp.stdout).toContain("uninstall");

  for (const cmd of ["status", "restore", "uninstall"] as const) {
    const cmdHelp = await invokeCli([cmd, "--help"], { packageRoot: pkg });
    expect(cmdHelp.code).toBe(0);
    expect(cmdHelp.stderr).toBe("");
    expect(cmdHelp.stdout).toContain(`cstacked ${cmd}`);
    expect(cmdHelp.stdout).toContain("--global");
    expect(cmdHelp.stdout).toContain("--dir");
    expect(cmdHelp.stdout).toContain("--agent");
    expect(cmdHelp.stdout).toContain("--skill");
    expect(cmdHelp.stdout).toContain("--category");

    const viaHelp = await invokeCli(["help", cmd], { packageRoot: pkg });
    expect(viaHelp.code).toBe(0);
    expect(viaHelp.stdout).toBe(cmdHelp.stdout);
  }

  const ws = createWorkspace();
  for (const cmd of ["status", "restore", "uninstall"] as const) {
    const dirAndGlobal = await invokeCli([cmd, "--dir", "./custom", "--global"], {
      packageRoot: pkg,
      cwd: ws.projectDir,
      homeDir: ws.homeDir,
    });
    expect(dirAndGlobal.code).toBe(2);

    const dirAndAgent = await invokeCli([cmd, "--dir", "./custom", "--agent", "universal"], {
      packageRoot: pkg,
      cwd: ws.projectDir,
      homeDir: ws.homeDir,
    });
    expect(dirAndAgent.code).toBe(2);

    const badAgent = await invokeCli([cmd, "--agent", "nonexistent"], {
      packageRoot: pkg,
      cwd: ws.projectDir,
      homeDir: ws.homeDir,
    });
    expect(badAgent.code).toBe(2);

    const badSkill = await invokeCli([cmd, "--skill", "nonexistent"], {
      packageRoot: pkg,
      cwd: ws.projectDir,
      homeDir: ws.homeDir,
    });
    expect(badSkill.code).toBe(2);

    const badCategory = await invokeCli([cmd, "--category", "nonexistent"], {
      packageRoot: pkg,
      cwd: ws.projectDir,
      homeDir: ws.homeDir,
    });
    expect(badCategory.code).toBe(2);

    const unknownOpt = await invokeCli([cmd, "--bogus-flag"], {
      packageRoot: pkg,
      cwd: ws.projectDir,
      homeDir: ws.homeDir,
    });
    expect(unknownOpt.code).toBe(2);
  }

  const unexpectedForce = await invokeCli(["status", "--force"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(unexpectedForce.code).toBe(2);

  const unexpectedYes = await invokeCli(["status", "--yes"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(unexpectedYes.code).toBe(2);

  // Empty workspace no-ops for restore and uninstall do not create metadata or skill directories
  const emptyRestore = await invokeCli(["restore"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(emptyRestore.code).toBe(0);
  expect(existsSync(join(ws.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
  expect(existsSync(join(ws.projectDir, ".agents"))).toBe(false);

  const emptyUninstall = await invokeCli(["uninstall"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(emptyUninstall.code).toBe(0);
  expect(existsSync(join(ws.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
  expect(existsSync(join(ws.projectDir, ".agents"))).toBe(false);
});

test("cstacked status reports clean, outdated, edited, missing, and unknown placements without mutating disk", async () => {
  const pkgOld = createSyntheticPackage("0.0.1");
  const pkgNew = createSyntheticPackage("0.0.2");
  const ws = createWorkspace();

  // Empty project: read-only, zero placements, does not create .cstacked or .agents.
  const emptyRes = await invokeCli(["status"], {
    packageRoot: pkgNew,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(emptyRes.code).toBe(0);
  expect(emptyRes.stderr).toBe("");
  expect(existsSync(join(ws.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
  expect(existsSync(join(ws.projectDir, ".agents"))).toBe(false);

  // Install outdated skill from pkgOld (0.0.1) for universal
  const installOld = await invokeCli(["install", "--agent", "universal", "--skill", "design-review"], {
    packageRoot: pkgOld,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(installOld.code).toBe(0);

  // Install tdd (will stay clean), grill-me (will be edited), focused-response (will be deleted -> missing) from pkgNew (0.0.2)
  const installNew = await invokeCli(
    ["install", "--agent", "codex", "--agent", "claude-code", "--skill", "tdd,grill-me"],
    {
      packageRoot: pkgNew,
      cwd: ws.projectDir,
      homeDir: ws.homeDir,
    },
  );
  expect(installNew.code).toBe(0);

  // Make grill-me edited in .agents/skills, missing in .claude/skills, and add an untracked unknown focused-response + unrelated non-CStacked skill
  put(ws.projectDir, ".agents/skills/grill-me/SKILL.md", "# Locally Edited Grill Me\n");
  rmSync(join(ws.projectDir, ".claude", "skills", "grill-me"), { recursive: true, force: true });
  put(ws.projectDir, ".agents/skills/focused-response/SKILL.md", "# Untracked Focused Response\n");
  put(ws.projectDir, ".agents/skills/unrelated-third-party/SKILL.md", "# Not CStacked\n");

  const manifestPath = join(ws.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME);
  const manifestBefore = readFileSync(manifestPath, "utf8");

  const statusResult = inspectStatus({
    packageRoot: pkgNew,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    env: {},
  });

  const byKey = new Map(statusResult.placements.map((p) => [`${p.skillsDir}/${p.skillId}`, p]));
  expect(byKey.get(".agents/skills/design-review")?.status).toBe("outdated");
  expect(byKey.get(".agents/skills/tdd")?.status).toBe("clean");
  expect(byKey.get(".agents/skills/grill-me")?.status).toBe("edited");
  expect(byKey.get(".agents/skills/focused-response")?.status).toBe("unknown");
  expect(byKey.get(".claude/skills/tdd")?.status).toBe("clean");
  expect(byKey.get(".claude/skills/grill-me")?.status).toBe("missing");
  // Unrelated non-CStacked skill is never reported
  expect(byKey.has(".agents/skills/unrelated-third-party")).toBe(false);

  expect(statusResult.counts).toEqual({
    clean: 2,
    outdated: 1,
    edited: 1,
    missing: 1,
    unknown: 1,
  });

  // CLI output shows every state clearly and does not touch disk/manifest.
  const cliRes = await invokeCli(["status"], {
    packageRoot: pkgNew,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(cliRes.code).toBe(0);
  expect(cliRes.stderr).toBe("");
  expect(cliRes.stdout).toContain("clean");
  expect(cliRes.stdout).toContain("outdated");
  expect(cliRes.stdout).toContain("edited");
  expect(cliRes.stdout).toContain("missing");
  expect(cliRes.stdout).toContain("unknown");
  expect(cliRes.stdout).not.toContain("unrelated-third-party");
  expect(readFileSync(manifestPath, "utf8")).toBe(manifestBefore);
});

test("cstacked status uses SemVer comparison so newer clean baselines are not reported as outdated while older and same-version changed baselines are", async () => {
  const pkgOld = createSyntheticPackage("0.0.1");
  const pkgCurrent = createSyntheticPackage("0.0.2");
  const pkgCurrentRebuilt = createSyntheticPackage("0.0.2", " rebuilt");
  const pkgNewer = createSyntheticPackage("0.0.10");
  const ws = createWorkspace();

  // Install older 0.0.1 (design-review), same-version 0.0.2 (grill-me), and newer 0.0.10 (tdd).
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "design-review"], {
        packageRoot: pkgOld,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "grill-me"], {
        packageRoot: pkgCurrent,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
        packageRoot: pkgNewer,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);

  // Inspecting with 0.0.2: design-review (0.0.1) is outdated, grill-me (0.0.2) is clean, tdd (0.0.10 > 0.0.2, digest differs) MUST be clean (NOT outdated).
  const statusAtCurrent = inspectStatus({
    packageRoot: pkgCurrent,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    env: {},
  });
  const bySkillCurrent = new Map(statusAtCurrent.placements.map((p) => [p.skillId, p]));
  expect(bySkillCurrent.get("design-review")?.status).toBe("outdated");
  expect(bySkillCurrent.get("grill-me")?.status).toBe("clean");
  expect(bySkillCurrent.get("tdd")?.status).toBe("clean");
  expect(statusAtCurrent.counts).toEqual({ clean: 2, outdated: 1, edited: 0, missing: 0, unknown: 0 });

  // Inspecting with same-version rebuilt 0.0.2: grill-me (0.0.2, digest differs) is outdated, tdd (0.0.10) stays clean.
  const statusAtRebuilt = inspectStatus({
    packageRoot: pkgCurrentRebuilt,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    env: {},
  });
  const bySkillRebuilt = new Map(statusAtRebuilt.placements.map((p) => [p.skillId, p]));
  expect(bySkillRebuilt.get("design-review")?.status).toBe("outdated");
  expect(bySkillRebuilt.get("grill-me")?.status).toBe("outdated");
  expect(bySkillRebuilt.get("tdd")?.status).toBe("clean");
  expect(statusAtRebuilt.counts).toEqual({ clean: 1, outdated: 2, edited: 0, missing: 0, unknown: 0 });
});

test("cstacked status respects --skill, --category (including root), --agent, --global, and --dir filters", async () => {
  const pkg = createSyntheticPackage("0.0.2");
  const ws = createWorkspace();

  // Project install: codex + opencode share .agents/skills, claude-code uses .claude/skills
  expect(
    (
      await invokeCli(["install", "--agent", "codex", "--agent", "opencode", "--category", "root"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  expect(
    (
      await invokeCli(["install", "--agent", "claude-code", "--category", "engineering"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);

  // Filter by --category root
  const rootOnly = inspectStatus({
    packageRoot: pkg,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    env: {},
    categories: ["root"],
  });
  expect(rootOnly.placements.map((p) => p.skillId).sort()).toEqual(["grill-me", "tdd"]);

  // Filter by --agent claude-code
  const claudeOnly = inspectStatus({
    packageRoot: pkg,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    env: {},
    agentTargets: ["claude-code"],
  });
  expect(claudeOnly.placements.map((p) => `${p.skillsDir}/${p.skillId}`)).toEqual([".claude/skills/design-review"]);

  // Filter by --agent cursor (shares .agents/skills physically, but NOT an owner of codex/opencode placements)
  const cursorOnly = inspectStatus({
    packageRoot: pkg,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    env: {},
    agentTargets: ["cursor"],
  });
  expect(cursorOnly.placements).toEqual([]);

  // Filter by --agent codex + --skill grill-me
  const codexGrill = inspectStatus({
    packageRoot: pkg,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    env: {},
    agentTargets: ["codex"],
    skillIds: ["grill-me"],
  });
  expect(codexGrill.placements.map((p) => `${p.skillsDir}/${p.skillId}`)).toEqual([".agents/skills/grill-me"]);
  expect(codexGrill.placements[0]?.agentTargets).toEqual(["codex", "opencode"]);

  // Global scope isolation
  expect(
    (
      await invokeCli(["install", "--global", "--agent", "universal", "--skill", "focused-response"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  const globalStatus = await invokeCli(["status", "--global"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(globalStatus.code).toBe(0);
  expect(globalStatus.stdout).toContain("global scope");
  expect(globalStatus.stdout).toContain("focused-response");
  expect(globalStatus.stdout).not.toContain("design-review");

  // Custom --dir scope isolation
  const customDir = join(ws.root, "custom-skills");
  expect(
    (
      await invokeCli(["install", "--dir", customDir, "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  put(customDir, "tdd/SKILL.md", "# Edited Custom TDD\n");
  const customStatus = await invokeCli(["status", "--dir", customDir], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(customStatus.code).toBe(0);
  expect(customStatus.stdout).toContain("custom scope");
  expect(customStatus.stdout).toContain("edited");
  expect(customStatus.stdout).toContain("tdd");
});

test("cstacked restore restores missing managed placements without --force while preserving unselected skills, shared agentTargets, and clean/outdated placements", async () => {
  const pkgOld = createSyntheticPackage("0.0.1");
  const pkgNew = createSyntheticPackage("0.0.2");
  const ws = createWorkspace();

  // Install outdated design-review from 0.0.1
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "design-review"], {
        packageRoot: pkgOld,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);

  // Install tdd + grill-me into shared codex+opencode target group, and focused-response into claude-code
  expect(
    (
      await invokeCli(["install", "--agent", "codex", "--agent", "opencode", "--skill", "tdd,grill-me"], {
        packageRoot: pkgNew,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  expect(
    (
      await invokeCli(["install", "--agent", "claude-code", "--skill", "focused-response"], {
        packageRoot: pkgNew,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);

  // Delete tdd on disk so it becomes missing
  const tddDir = join(ws.projectDir, ".agents", "skills", "tdd");
  rmSync(tddDir, { recursive: true, force: true });
  expect(existsSync(tddDir)).toBe(false);

  // Restore scoped to --agent codex without --force: restores missing tdd, preserves ["codex", "opencode"], leaves outdated design-review and unselected claude-code untouched.
  const restoreRes = await invokeCli(["restore", "--agent", "codex"], {
    packageRoot: pkgNew,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(restoreRes.code).toBe(0);
  expect(restoreRes.stderr).toBe("");
  expect(restoreRes.stdout).toContain("tdd");
  expect(existsSync(join(tddDir, "SKILL.md"))).toBe(true);
  expect(hashSkillTree(tddDir)).toBe(hashSkillTree(join(pkgNew, "skills", "tdd")));

  // Outdated design-review was NOT overwritten by restore (still 0.0.1 content)
  expect(readFileSync(join(ws.projectDir, ".agents", "skills", "design-review", "SKILL.md"), "utf8")).toContain("0.0.1");

  // Manifest still preserves both codex & opencode on tdd, plus grill-me, design-review, and claude-code focused-response
  const manifest = readManifest(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME));
  const tddEntry = manifest.placements.find((p) => p.skillsDir === ".agents/skills" && p.skillId === "tdd");
  expect(tddEntry?.agentTargets).toEqual(["codex", "opencode"]);
  expect(tddEntry?.baselineDigest).toBe(hashSkillTree(join(pkgNew, "skills", "tdd")));
  expect(manifest.placements.find((p) => p.skillsDir === ".claude/skills" && p.skillId === "focused-response")).toBeDefined();
  expect(manifest.placements.find((p) => p.skillsDir === ".agents/skills" && p.skillId === "design-review")?.packageVersion).toBe("0.0.1");
});

test("cstacked restore protects edited managed placements (--yes never bypasses), requires interactive approval or --force, and backs up replaced edits", async () => {
  const pkg = createSyntheticPackage("0.0.2");
  const ws = createWorkspace();

  expect(
    (
      await invokeCli(["install", "--agent", "codex", "--agent", "opencode", "--skill", "tdd,grill-me"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);

  // Edit tdd (extra file + modified SKILL.md) and replace grill-me with a leaf symlink to outside dir
  const tddSkillFile = join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md");
  put(ws.projectDir, ".agents/skills/tdd/SKILL.md", "# My Custom TDD Edit\n");
  put(ws.projectDir, ".agents/skills/tdd/local-notes.md", "Keep safe\n");

  const outsideTarget = createSandbox("cstacked-outside-restore-");
  put(outsideTarget, "sentinel.txt", "do-not-touch\n");
  const grillDir = join(ws.projectDir, ".agents", "skills", "grill-me");
  rmSync(grillDir, { recursive: true, force: true });
  linkDir(outsideTarget, grillDir);

  // 1. Non-interactive without --force fails safely with exit 1 and zero mutations
  const nonInteractive = await invokeCli(["restore"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: false,
  });
  expect(nonInteractive.code).toBe(1);
  expect(readFileSync(tddSkillFile, "utf8")).toBe("# My Custom TDD Edit\n");
  expect(lstatSync(grillDir).isSymbolicLink()).toBe(true);

  // 2. --yes NEVER bypasses edit protection
  const withYes = await invokeCli(["restore", "--yes"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: true,
  });
  expect(withYes.code).toBe(1);
  expect(withYes.prompts).toEqual([]);
  expect(readFileSync(tddSkillFile, "utf8")).toBe("# My Custom TDD Edit\n");

  // 3. Interactive decline aborts cleanly with zero mutations
  const declined = await invokeCli(["restore", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: true,
    promptLine: async () => "n",
  });
  expect(declined.code).toBe(1);
  expect(readFileSync(tddSkillFile, "utf8")).toBe("# My Custom TDD Edit\n");

  // 4. Interactive approval restores tdd with timestamped backup and preserves ["codex", "opencode"]
  let promptCount = 0;
  const approved = await invokeCli(["restore", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: true,
    promptLine: async () => {
      promptCount += 1;
      return "y";
    },
  });
  expect(approved.code).toBe(0);
  expect(promptCount).toBe(1);
  expect(approved.stdout).toContain("Backup:");
  expect(hashSkillTree(join(ws.projectDir, ".agents", "skills", "tdd"))).toBe(hashSkillTree(join(pkg, "skills", "tdd")));
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "tdd", "local-notes.md"))).toBe(false);
  expect(existsSync(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME))).toBe(true);

  // 5. --force restores leaf-symlink-replaced grill-me without modifying outside symlink target
  const forced = await invokeCli(["restore", "--skill", "grill-me", "--force"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(forced.code).toBe(0);
  expect(lstatSync(grillDir).isSymbolicLink()).toBe(false);
  expect(hashSkillTree(grillDir)).toBe(hashSkillTree(join(pkg, "skills", "grill-me")));
  expect(readFileSync(join(outsideTarget, "sentinel.txt"), "utf8")).toBe("do-not-touch\n");
});

test("cstacked restore revalidates target state after interactive prompt (TOCTOU) and never silently overwrites unknown placements", async () => {
  const pkg = createSyntheticPackage("0.0.2");
  const ws = createWorkspace();

  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "tdd,grill-me"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);

  // Edit tdd
  put(ws.projectDir, ".agents/skills/tdd/SKILL.md", "# Edit v1\n");

  // During prompt, concurrent modification changes tdd again -> TOCTOU aborts with zero writes
  const raceRes = await invokeCli(["restore", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: true,
    promptLine: async () => {
      put(ws.projectDir, ".agents/skills/tdd/SKILL.md", "# Concurrent Edit v2\n");
      return "y";
    },
  });
  expect(raceRes.code).toBe(1);
  expect(raceRes.stderr.toLowerCase()).toContain("changed");
  expect(readFileSync(join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md"), "utf8")).toBe("# Concurrent Edit v2\n");

  // Unknown placement handling:
  // Place an untracked focused-response directory (no manifest entry)
  put(ws.projectDir, ".agents/skills/focused-response/SKILL.md", "# Unknown Focused Response\n");

  // Explicitly targeting unknown skill fails safely even with --force
  const unknownExplicit = await invokeCli(["restore", "--skill", "focused-response", "--force"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(unknownExplicit.code).toBe(1);
  expect(readFileSync(join(ws.projectDir, ".agents", "skills", "focused-response", "SKILL.md"), "utf8")).toBe(
    "# Unknown Focused Response\n",
  );

  // Unknown-only workspace fails safely even with --force
  const unknownOnlyWs = createWorkspace();
  put(unknownOnlyWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Unmanaged TDD\n");
  const unknownOnly = await invokeCli(["restore", "--force"], {
    packageRoot: pkg,
    cwd: unknownOnlyWs.projectDir,
    homeDir: unknownOnlyWs.homeDir,
  });
  expect(unknownOnly.code).toBe(1);
  expect(readFileSync(join(unknownOnlyWs.projectDir, ".agents", "skills", "tdd", "SKILL.md"), "utf8")).toBe(
    "# Unmanaged TDD\n",
  );

  // Mixed workspace: restoring all managed skills with --force restores edited tdd while leaving unknown focused-response untouched
  const mixedRes = await invokeCli(["restore", "--force"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(mixedRes.code).toBe(0);
  expect(hashSkillTree(join(ws.projectDir, ".agents", "skills", "tdd"))).toBe(hashSkillTree(join(pkg, "skills", "tdd")));
  expect(readFileSync(join(ws.projectDir, ".agents", "skills", "focused-response", "SKILL.md"), "utf8")).toBe(
    "# Unknown Focused Response\n",
  );
  // Unknown skill must NOT be added to the manifest
  const manifest = readManifest(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME));
  expect(manifest.placements.find((p) => p.skillId === "focused-response")).toBeUndefined();
});

test("cstacked restore works across --global and --dir scopes and rolls back cleanly on mid-transaction failure", async () => {
  const pkg = createSyntheticPackage("0.0.2");
  const ws = createWorkspace();

  // Global scope restore
  expect(
    (
      await invokeCli(["install", "--global", "--agent", "universal", "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  rmSync(join(ws.homeDir, ".agents", "skills", "tdd"), { recursive: true, force: true });
  const globalRestore = await invokeCli(["restore", "--global"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(globalRestore.code).toBe(0);
  expect(hashSkillTree(join(ws.homeDir, ".agents", "skills", "tdd"))).toBe(hashSkillTree(join(pkg, "skills", "tdd")));

  // Custom --dir scope restore + rollback verification
  const customDir = join(ws.root, "custom-restore");
  expect(
    (
      await invokeCli(["install", "--dir", customDir, "--skill", "tdd,grill-me"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  put(customDir, "tdd/SKILL.md", "# Edited Custom TDD\n");
  put(customDir, "grill-me/SKILL.md", "# Edited Custom Grill\n");

  const customManifestPath = join(ws.root, ".custom-restore.cstacked", INSTALLATION_MANIFEST_FILENAME);
  const manifestBefore = readFileSync(customManifestPath, "utf8");

  await expect(
    restoreSkills({
      packageRoot: pkg,
      scope: "custom",
      projectDir: ws.projectDir,
      homeDir: ws.homeDir,
      customDir,
      env: {},
      confirmProtectedGroup: (group) => {
        expect(group.placements.map((p) => p.skillId).sort()).toEqual(["grill-me", "tdd"]);
        return true;
      },
      transactionHooks: {
        beforeCommitManifest: () => {
          throw new Error("simulated restore manifest commit failure");
        },
      },
    }),
  ).rejects.toThrow("Rolled back all changes cleanly");

  // Both edited directories and manifest are completely restored after rollback!
  expect(readFileSync(join(customDir, "tdd", "SKILL.md"), "utf8")).toBe("# Edited Custom TDD\n");
  expect(readFileSync(join(customDir, "grill-me", "SKILL.md"), "utf8")).toBe("# Edited Custom Grill\n");
  expect(readFileSync(customManifestPath, "utf8")).toBe(manifestBefore);

  // Now restore succeeds cleanly
  const customRestore = await invokeCli(["restore", "--dir", customDir, "--force"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(customRestore.code).toBe(0);
  expect(hashSkillTree(join(customDir, "tdd"))).toBe(hashSkillTree(join(pkg, "skills", "tdd")));
  expect(hashSkillTree(join(customDir, "grill-me"))).toBe(hashSkillTree(join(pkg, "skills", "grill-me")));
});

test("cstacked uninstall removes clean/outdated/missing subsets across project, global, and custom scopes while preserving unselected skills and upstream lockfiles", async () => {
  const pkgOld = createSyntheticPackage("0.0.1");
  const pkgNew = createSyntheticPackage("0.0.2");
  const ws = createWorkspace();

  // Seed upstream `skills` lockfiles that CStacked must never read, modify, or delete
  const projectLock = JSON.stringify({ version: 1, skills: { tdd: { source: "Celestial-0/CStacked" } } }, null, 2) + "\n";
  const agentLock = JSON.stringify({ version: 3, skills: { "grill-me": { source: "Celestial-0/CStacked" } } }, null, 2) + "\n";
  put(ws.projectDir, "skills-lock.json", projectLock);
  put(ws.projectDir, ".agents/.skill-lock.json", agentLock);
  put(ws.homeDir, ".agents/.skill-lock.json", agentLock);

  // Install outdated design-review (0.0.1) + clean root skills (0.0.2) + focused-response (0.0.2) + unrelated non-CStacked skill
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "design-review"], {
        packageRoot: pkgOld,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "tdd,grill-me,focused-response"], {
        packageRoot: pkgNew,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  put(ws.projectDir, ".agents/skills/my-custom-tool/SKILL.md", "# Unrelated third-party skill\n");

  // Delete focused-response from disk so uninstall prunes its stale manifest entry cleanly
  rmSync(join(ws.projectDir, ".agents", "skills", "focused-response"), { recursive: true, force: true });

  // Uninstall only --category root (tdd, grill-me)
  const rootUninstall = await invokeCli(["uninstall", "--category", "root"], {
    packageRoot: pkgNew,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(rootUninstall.code).toBe(0);
  expect(rootUninstall.stderr).toBe("");
  expect(rootUninstall.stdout).toContain("Backup:");
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "tdd"))).toBe(false);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "grill-me"))).toBe(false);
  // Unselected design-review + unrelated third-party skill preserved
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "design-review", "SKILL.md"))).toBe(true);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "my-custom-tool", "SKILL.md"))).toBe(true);

  const manifestAfterRoot = readManifest(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME));
  expect(manifestAfterRoot.placements.map((p) => p.skillId).sort()).toEqual(["design-review", "focused-response"]);

  // Uninstall remaining (clean-but-outdated design-review + missing focused-response) without --force
  const allUninstall = await invokeCli(["uninstall"], {
    packageRoot: pkgNew,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(allUninstall.code).toBe(0);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "design-review"))).toBe(false);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "my-custom-tool", "SKILL.md"))).toBe(true);
  const manifestAfterAll = readManifest(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME));
  expect(manifestAfterAll.placements).toEqual([]);

  // Global & custom --dir uninstall
  expect(
    (
      await invokeCli(["install", "--global", "--agent", "universal", "--skill", "tdd"], {
        packageRoot: pkgNew,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  expect(
    (
      await invokeCli(["uninstall", "--global", "--skill", "tdd"], {
        packageRoot: pkgNew,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  expect(existsSync(join(ws.homeDir, ".agents", "skills", "tdd"))).toBe(false);

  const customDir = join(ws.root, "custom-uninstall");
  expect(
    (
      await invokeCli(["install", "--dir", customDir, "--skill", "tdd,grill-me"], {
        packageRoot: pkgNew,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  expect(
    (
      await invokeCli(["uninstall", "--dir", customDir, "--skill", "tdd"], {
        packageRoot: pkgNew,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  expect(existsSync(join(customDir, "tdd"))).toBe(false);
  expect(existsSync(join(customDir, "grill-me", "SKILL.md"))).toBe(true);

  // Upstream `skills` lockfiles preserved byte-for-byte across all operations
  expect(readFileSync(join(ws.projectDir, "skills-lock.json"), "utf8")).toBe(projectLock);
  expect(readFileSync(join(ws.projectDir, ".agents", ".skill-lock.json"), "utf8")).toBe(agentLock);
  expect(readFileSync(join(ws.homeDir, ".agents", ".skill-lock.json"), "utf8")).toBe(agentLock);
});

test("cstacked uninstall dissociates targeted agents on shared Target groups without deleting disk until no logical owners remain", async () => {
  const pkg = createSyntheticPackage("0.0.2");
  const ws = createWorkspace();

  // tdd owned by codex + opencode in .agents/skills; grill-me owned only by codex in .agents/skills; design-review owned by claude-code in .claude/skills
  expect(
    (
      await invokeCli(["install", "--agent", "codex", "--agent", "opencode", "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  expect(
    (
      await invokeCli(["install", "--agent", "codex", "--skill", "grill-me"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  expect(
    (
      await invokeCli(["install", "--agent", "claude-code", "--skill", "design-review"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);

  // Uninstall --agent codex: dissociates codex from tdd (keeps disk!), physically removes grill-me, leaves claude-code untouched
  const codexUninstall = await invokeCli(["uninstall", "--agent", "codex"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(codexUninstall.code).toBe(0);
  expect(codexUninstall.stdout).toContain("dissociated");
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "grill-me"))).toBe(false);
  expect(existsSync(join(ws.projectDir, ".claude", "skills", "design-review", "SKILL.md"))).toBe(true);

  const manifestMid = readManifest(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME));
  const tddEntry = manifestMid.placements.find((p) => p.skillsDir === ".agents/skills" && p.skillId === "tdd");
  expect(tddEntry?.agentTargets).toEqual(["opencode"]);
  expect(manifestMid.placements.find((p) => p.skillId === "grill-me")).toBeUndefined();

  // status --agent codex is now empty while status --agent opencode still sees tdd
  expect(
    inspectStatus({
      packageRoot: pkg,
      scope: "project",
      projectDir: ws.projectDir,
      homeDir: ws.homeDir,
      env: {},
      agentTargets: ["codex"],
    }).placements,
  ).toEqual([]);
  expect(
    inspectStatus({
      packageRoot: pkg,
      scope: "project",
      projectDir: ws.projectDir,
      homeDir: ws.homeDir,
      env: {},
      agentTargets: ["opencode"],
    }).placements.map((p) => p.skillId),
  ).toEqual(["tdd"]);

  // Uninstall --agent cursor --force does NOT remove opencode's tdd even though cursor shares .agents/skills!
  const cursorUninstall = await invokeCli(["uninstall", "--agent", "cursor", "--force"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(cursorUninstall.code).toBe(0);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);

  // Now uninstall --agent opencode: last logical owner removed -> physically deletes .agents/skills/tdd!
  const opencodeUninstall = await invokeCli(["uninstall", "--agent", "opencode"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(opencodeUninstall.code).toBe(0);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "tdd"))).toBe(false);
  expect(existsSync(join(ws.projectDir, ".claude", "skills", "design-review", "SKILL.md"))).toBe(true);
});

test("cstacked uninstall protects edited and unknown placements (--yes never bypasses), validates TOCTOU after prompts, and rolls back cleanly on failure", async () => {
  const pkg = createSyntheticPackage("0.0.2");
  const ws = createWorkspace();

  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "tdd,grill-me"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);

  // Edit tdd; leave grill-me clean; add an unknown focused-response (matching bundle bytes!) and a leaf symlink unknown design-review
  put(ws.projectDir, ".agents/skills/tdd/SKILL.md", "# Edited TDD\n");
  put(ws.projectDir, ".agents/skills/focused-response/SKILL.md", readFileSync(join(pkg, "skills", "communication", "focused-response", "SKILL.md"), "utf8"));
  const outsideDir = createSandbox("cstacked-outside-uninstall-");
  put(outsideDir, "keep.txt", "safe-outside\n");
  linkDir(outsideDir, join(ws.projectDir, ".agents", "skills", "design-review"));

  const manifestPath = join(ws.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME);
  const manifestBefore = readFileSync(manifestPath, "utf8");

  // 1. Non-interactive without --force fails safely (protects edited tdd + unknown focused-response & design-review; clean grill-me is NOT deleted either!)
  const blocked = await invokeCli(["uninstall"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: false,
  });
  expect(blocked.code).toBe(1);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "grill-me", "SKILL.md"))).toBe(true);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "focused-response", "SKILL.md"))).toBe(true);
  expect(readFileSync(manifestPath, "utf8")).toBe(manifestBefore);

  // 2. --yes NEVER bypasses edit or unknown protection
  const withYes = await invokeCli(["uninstall", "--yes"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: true,
  });
  expect(withYes.code).toBe(1);
  expect(withYes.prompts).toEqual([]);
  expect(readFileSync(manifestPath, "utf8")).toBe(manifestBefore);

  // 3. Unknown skill matching bundle bytes is STILL protected during uninstall --skill focused-response
  const unknownMatchingBundle = await invokeCli(["uninstall", "--skill", "focused-response"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: false,
  });
  expect(unknownMatchingBundle.code).toBe(1);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "focused-response", "SKILL.md"))).toBe(true);

  // 4. Interactive decline aborts with zero mutations
  const declined = await invokeCli(["uninstall", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: true,
    promptLine: async () => "n",
  });
  expect(declined.code).toBe(1);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);

  // 5. TOCTOU revalidation aborts if target changes during interactive prompt
  const toctouRace = await invokeCli(["uninstall", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: true,
    promptLine: async () => {
      put(ws.projectDir, ".agents/skills/tdd/SKILL.md", "# Edited Again Mid-Prompt\n");
      return "y";
    },
  });
  expect(toctouRace.code).toBe(1);
  expect(toctouRace.stderr.toLowerCase()).toContain("changed");
  expect(readFileSync(join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md"), "utf8")).toBe(
    "# Edited Again Mid-Prompt\n",
  );

  // 6. Rollback on mid-uninstall manifest commit failure restores all removed skills cleanly!
  await expect(
    uninstallSkills({
      packageRoot: pkg,
      scope: "project",
      projectDir: ws.projectDir,
      homeDir: ws.homeDir,
      env: {},
      confirmProtectedGroup: (group) => {
        expect(group.placements.map((p) => p.skillId).sort()).toEqual(["design-review", "focused-response", "tdd"]);
        return true;
      },
      transactionHooks: {
        beforeCommitManifest: () => {
          throw new Error("simulated uninstall manifest failure");
        },
      },
    }),
  ).rejects.toThrow("Rolled back all changes cleanly");

  expect(existsSync(join(ws.projectDir, ".agents", "skills", "grill-me", "SKILL.md"))).toBe(true);
  expect(readFileSync(join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md"), "utf8")).toBe(
    "# Edited Again Mid-Prompt\n",
  );
  expect(lstatSync(join(ws.projectDir, ".agents", "skills", "design-review")).isSymbolicLink()).toBe(true);
  expect(readFileSync(manifestPath, "utf8")).toBe(manifestBefore);

  // 7. Interactive approval removes protected group cleanly, preserves leaf symlink referent, and backs up entries
  let promptCalls = 0;
  const approved = await invokeCli(["uninstall"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: true,
    promptLine: async () => {
      promptCalls += 1;
      return "yes";
    },
  });
  expect(approved.code).toBe(0);
  expect(promptCalls).toBe(1);
  expect(approved.stdout).toContain("Backup:");
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "tdd"))).toBe(false);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "grill-me"))).toBe(false);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "focused-response"))).toBe(false);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "design-review"))).toBe(false);
  expect(readFileSync(join(outsideDir, "keep.txt"), "utf8")).toBe("safe-outside\n");
  expect(readManifest(manifestPath).placements).toEqual([]);

  // 8. Force uninstall of unknown skill when NO manifest exists does not create a manifest, and rollback failure throws TransactionRollbackError
  const noManifestWs = createWorkspace();
  put(noManifestWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Unmanaged TDD\n");
  const unknownForceRes = await invokeCli(["uninstall", "--skill", "tdd", "--force"], {
    packageRoot: pkg,
    cwd: noManifestWs.projectDir,
    homeDir: noManifestWs.homeDir,
  });
  expect(unknownForceRes.code).toBe(0);
  expect(existsSync(join(noManifestWs.projectDir, ".agents", "skills", "tdd"))).toBe(false);
  expect(existsSync(join(noManifestWs.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME))).toBe(false);

  // Rollback failure test
  const rbWs = createWorkspace();
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: rbWs.projectDir,
        homeDir: rbWs.homeDir,
      })
    ).code,
  ).toBe(0);
  let caughtError: unknown;
  try {
    await uninstallSkills({
      packageRoot: pkg,
      scope: "project",
      projectDir: rbWs.projectDir,
      homeDir: rbWs.homeDir,
      env: {},
      transactionHooks: {
        beforeCommitManifest: () => {
          throw new Error("primary failure");
        },
        beforeRestoreBackup: () => {
          throw new Error("restore failure");
        },
      },
    });
  } catch (err) {
    caughtError = err;
  }
  expect(caughtError).toBeInstanceOf(TransactionRollbackError);
  const rbErr = caughtError as TransactionRollbackError;
  expect(rbErr.preservedBackups).toHaveLength(1);
  expect(existsSync(rbErr.preservedBackups[0]!.backupPath)).toBe(true);
});

test("observation and topology errors fail safely with exit code 1 and zero writes across status, restore, and uninstall (never bypassed by --force or --yes)", async () => {
  const pkg = createSyntheticPackage("0.0.2");

  const assertAllThreeFailSafely = async (
    ws: { root: string; projectDir: string; homeDir: string },
    extraArgs: readonly string[] = [],
    env: Readonly<Record<string, string | undefined>> = {},
    expectedStderrFragment?: string,
  ): Promise<void> => {
    const statusRes = await invokeCli(["status", ...extraArgs], {
      packageRoot: pkg,
      cwd: ws.projectDir,
      homeDir: ws.homeDir,
      env,
    });
    expect(statusRes.code).toBe(1);
    if (expectedStderrFragment) {
      expect(statusRes.stderr.toLowerCase()).toContain(expectedStderrFragment);
    }

    const restoreRes = await invokeCli(["restore", "--force", "--yes", ...extraArgs], {
      packageRoot: pkg,
      cwd: ws.projectDir,
      homeDir: ws.homeDir,
      env,
    });
    expect(restoreRes.code).toBe(1);
    if (expectedStderrFragment) {
      expect(restoreRes.stderr.toLowerCase()).toContain(expectedStderrFragment);
    }

    const uninstallRes = await invokeCli(["uninstall", "--force", "--yes", ...extraArgs], {
      packageRoot: pkg,
      cwd: ws.projectDir,
      homeDir: ws.homeDir,
      env,
    });
    expect(uninstallRes.code).toBe(1);
    if (expectedStderrFragment) {
      expect(uninstallRes.stderr.toLowerCase()).toContain(expectedStderrFragment);
    }
  };

  // 1. Symlink/junction at .agents ancestor
  const agentsLinkWs = createWorkspace();
  const outsideAgents = createSandbox("cstacked-outside-agents-");
  put(outsideAgents, "skills/tdd/SKILL.md", "# Outside TDD\n");
  linkDir(outsideAgents, join(agentsLinkWs.projectDir, ".agents"));
  await assertAllThreeFailSafely(agentsLinkWs, [], {}, "symlink");
  expect(readFileSync(join(outsideAgents, "skills", "tdd", "SKILL.md"), "utf8")).toBe("# Outside TDD\n");
  expect(existsSync(join(agentsLinkWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 2. Symlink/junction at .agents/skills ancestor
  const skillsLinkWs = createWorkspace();
  const outsideSkills = createSandbox("cstacked-outside-skills-");
  put(outsideSkills, "tdd/SKILL.md", "# Outside Skills TDD\n");
  linkDir(outsideSkills, join(skillsLinkWs.projectDir, ".agents", "skills"));
  await assertAllThreeFailSafely(skillsLinkWs, [], {}, "symlink");
  expect(readFileSync(join(outsideSkills, "tdd", "SKILL.md"), "utf8")).toBe("# Outside Skills TDD\n");

  // 3. Symlink/junction at .cstacked metadata directory
  const metaLinkWs = createWorkspace();
  const outsideMeta = createSandbox("cstacked-outside-meta-");
  linkDir(outsideMeta, join(metaLinkWs.projectDir, CSTACKED_METADATA_DIRNAME));
  await assertAllThreeFailSafely(metaLinkWs, [], {}, "symlink");

  // 4. Non-directory ancestor (.agents is a regular file)
  const fileAncestorWs = createWorkspace();
  put(fileAncestorWs.projectDir, ".agents", "not a directory\n");
  await assertAllThreeFailSafely(fileAncestorWs, [], {}, "directory");

  // 5. Malformed JSON manifest AND unsupported schemaVersion AND wrong scope
  const malformedWs = createWorkspace();
  put(malformedWs.projectDir, `${CSTACKED_METADATA_DIRNAME}/${INSTALLATION_MANIFEST_FILENAME}`, "{ broken json");
  await assertAllThreeFailSafely(malformedWs, [], {}, "malformed");

  const badSchemaWs = createWorkspace();
  put(
    badSchemaWs.projectDir,
    `${CSTACKED_METADATA_DIRNAME}/${INSTALLATION_MANIFEST_FILENAME}`,
    JSON.stringify({ schemaVersion: 99, hashVersion: SKILL_TREE_HASH_VERSION, scope: "project", updatedAt: "2026-01-01T00:00:00Z", placements: [] }),
  );
  await assertAllThreeFailSafely(badSchemaWs, [], {}, "schemaversion");

  const wrongScopeWs = createWorkspace();
  put(
    wrongScopeWs.projectDir,
    `${CSTACKED_METADATA_DIRNAME}/${INSTALLATION_MANIFEST_FILENAME}`,
    JSON.stringify({ schemaVersion: 1, hashVersion: SKILL_TREE_HASH_VERSION, scope: "global", updatedAt: "2026-01-01T00:00:00Z", placements: [] }),
  );
  await assertAllThreeFailSafely(wrongScopeWs, [], {}, "scope");

  // 6. Global CLAUDE_CONFIG_DIR symlink ancestor
  const claudeEnvWs = createWorkspace();
  const outsideClaude = createSandbox("cstacked-outside-claude-");
  const linkedClaude = join(claudeEnvWs.root, "linked-claude-config");
  linkDir(outsideClaude, linkedClaude);
  await assertAllThreeFailSafely(claudeEnvWs, ["--global", "--agent", "claude-code"], { CLAUDE_CONFIG_DIR: linkedClaude }, "symlink");

  // 7. Project directory physically colliding with homeDir AND custom --dir colliding with global root / symlinked custom --dir
  const collisionWs = createWorkspace();
  await assertAllThreeFailSafely(
    { root: collisionWs.root, projectDir: collisionWs.homeDir, homeDir: collisionWs.homeDir },
    [],
    {},
    "collides",
  );
  await assertAllThreeFailSafely(
    collisionWs,
    ["--dir", join(collisionWs.homeDir, ".agents", "skills")],
    {},
    "collides",
  );
  const outsideCustom = createSandbox("cstacked-outside-custom-");
  const linkedCustom = join(collisionWs.root, "linked-custom-dir");
  linkDir(outsideCustom, linkedCustom);
  await assertAllThreeFailSafely(collisionWs, ["--dir", linkedCustom], {}, "symlink");

  // 8. Unreadable destination file and unreadable skills directory
  const unreadableWs = createWorkspace();
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: unreadableWs.projectDir,
        homeDir: unreadableWs.homeDir,
      })
    ).code,
  ).toBe(0);
  const lockedFile = join(unreadableWs.projectDir, ".agents", "skills", "tdd", "SKILL.md");
  if (denyReadPermission(lockedFile, false)) {
    await assertAllThreeFailSafely(unreadableWs, [], {});
  }

  const unreadableDirWs = createWorkspace();
  const lockedDir = join(unreadableDirWs.projectDir, ".agents", "skills");
  mkdirSync(lockedDir, { recursive: true });
  if (denyReadPermission(lockedDir, true)) {
    await assertAllThreeFailSafely(unreadableDirWs, [], {});
  }
});

test("shared Target-group edited dissociation, unbundled legacy manifest entries, CLAUDE_CONFIG_DIR tracking, and interrupt/cancellation safety", async () => {
  const pkg = createSyntheticPackage("0.0.2");
  const ws = createWorkspace();

  // 1. Edited skill in shared codex+opencode group: dissociating codex preserves edits + opencode ownership; removing opencode protects edits!
  expect(
    (
      await invokeCli(["install", "--agent", "codex", "--agent", "opencode", "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  put(ws.projectDir, ".agents/skills/tdd/SKILL.md", "# Shared Local Edit\n");

  const dissociateEdited = await invokeCli(["uninstall", "--agent", "codex"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(dissociateEdited.code).toBe(0);
  expect(readFileSync(join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md"), "utf8")).toBe("# Shared Local Edit\n");

  // Removing the last remaining owner (opencode) without --force now protects the local edit!
  const removeLastEdited = await invokeCli(["uninstall", "--agent", "opencode"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(removeLastEdited.code).toBe(1);
  expect(readFileSync(join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md"), "utf8")).toBe("# Shared Local Edit\n");

  // 2. Global CLAUDE_CONFIG_DIR placement remains discoverable by status --global even when CLAUDE_CONFIG_DIR is unset
  const customClaudeDir = join(ws.root, "alt-claude-config");
  expect(
    (
      await invokeCli(["install", "--global", "--agent", "claude-code", "--skill", "grill-me"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
        env: { CLAUDE_CONFIG_DIR: customClaudeDir },
      })
    ).code,
  ).toBe(0);
  const globalStatusUnset = inspectStatus({
    packageRoot: pkg,
    scope: "global",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    env: {},
  });
  expect(globalStatusUnset.placements.some((p) => p.skillId === "grill-me" && p.status === "clean")).toBe(true);

  // 3. AbortSignal pre-abort and mid-prompt cancellation + EOF leave disk untouched across status, restore, uninstall
  const preAborted = new AbortController();
  preAborted.abort();
  for (const argv of [["status"], ["restore", "--force"], ["uninstall", "--force"]]) {
    const res = await invokeCli(argv, {
      packageRoot: pkg,
      cwd: ws.projectDir,
      homeDir: ws.homeDir,
      signal: preAborted.signal,
    });
    expect(res.code).toBe(1);
    expect(res.stderr.toLowerCase()).toContain("cancel");
  }
  expect(readFileSync(join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md"), "utf8")).toBe("# Shared Local Edit\n");

  const midAbortRestore = new AbortController();
  const midRestoreRes = await invokeCli(["restore", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: true,
    signal: midAbortRestore.signal,
    promptLine: async () => {
      midAbortRestore.abort();
      return "y";
    },
  });
  expect(midRestoreRes.code).toBe(1);
  expect(readFileSync(join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md"), "utf8")).toBe("# Shared Local Edit\n");

  const eofUninstall = await invokeCli(["uninstall", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
    isInteractive: true,
    promptLine: async () => null,
  });
  expect(eofUninstall.code).toBe(1);
  expect(eofUninstall.stderr).toContain("Uninstall cancelled.");
  expect(readFileSync(join(ws.projectDir, ".agents", "skills", "tdd", "SKILL.md"), "utf8")).toBe("# Shared Local Edit\n");

  // 4. TOCTOU: concurrent introduction of an unknown skill during uninstall prompt aborts before writes
  const raceWs = createWorkspace();
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: raceWs.projectDir,
        homeDir: raceWs.homeDir,
      })
    ).code,
  ).toBe(0);
  put(raceWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Edited TDD\n");
  const raceUninstall = await invokeCli(["uninstall"], {
    packageRoot: pkg,
    cwd: raceWs.projectDir,
    homeDir: raceWs.homeDir,
    isInteractive: true,
    promptLine: async () => {
      put(raceWs.projectDir, ".agents/skills/grill-me/SKILL.md", "# Appeared Mid-Prompt\n");
      return "y";
    },
  });
  expect(raceUninstall.code).toBe(1);
  expect(raceUninstall.stderr.toLowerCase()).toContain("changed");
  expect(existsSync(join(raceWs.projectDir, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);
  expect(existsSync(join(raceWs.projectDir, ".agents", "skills", "grill-me", "SKILL.md"))).toBe(true);

  // 5. Legacy manifest skill not present in invoked bundle: status reports clean, restore fails safely when missing, uninstall removes cleanly
  const legacyWs = createWorkspace();
  put(legacyWs.projectDir, ".agents/skills/legacy-skill/SKILL.md", "# Legacy Skill\n");
  const legacyDigest = hashSkillTree(join(legacyWs.projectDir, ".agents", "skills", "legacy-skill"));
  const legacyManifest: InstallationManifest = {
    schemaVersion: 1,
    hashVersion: SKILL_TREE_HASH_VERSION,
    scope: "project",
    updatedAt: "2026-01-01T00:00:00.000Z",
    placements: [
      {
        skillId: "legacy-skill",
        category: "root",
        skillsDir: ".agents/skills",
        baselineDigest: legacyDigest,
        hashVersion: SKILL_TREE_HASH_VERSION,
        packageName: "cstacked",
        packageVersion: "0.0.2",
        agentTargets: ["universal"],
        installedAt: "2026-01-01T00:00:00.000Z",
      },
    ],
  };
  put(
    legacyWs.projectDir,
    `${CSTACKED_METADATA_DIRNAME}/${INSTALLATION_MANIFEST_FILENAME}`,
    JSON.stringify(legacyManifest, null, 2) + "\n",
  );
  const legacyStatus = inspectStatus({
    packageRoot: pkg,
    scope: "project",
    projectDir: legacyWs.projectDir,
    homeDir: legacyWs.homeDir,
    env: {},
  });
  expect(legacyStatus.placements[0]?.status).toBe("clean");

  // Delete legacy-skill -> restore fails with exit 1 because it's not bundled
  rmSync(join(legacyWs.projectDir, ".agents", "skills", "legacy-skill"), { recursive: true, force: true });
  const legacyRestore = await invokeCli(["restore"], {
    packageRoot: pkg,
    cwd: legacyWs.projectDir,
    homeDir: legacyWs.homeDir,
  });
  expect(legacyRestore.code).toBe(1);
  expect(legacyRestore.stderr.toLowerCase()).toContain("not bundled");

  // Uninstall prunes missing legacy-skill cleanly
  const legacyUninstall = await invokeCli(["uninstall"], {
    packageRoot: pkg,
    cwd: legacyWs.projectDir,
    homeDir: legacyWs.homeDir,
  });
  expect(legacyUninstall.code).toBe(0);
  expect(readManifest(join(legacyWs.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME)).placements).toEqual([]);
});

test("end-to-end executable boundary cli/main.ts executes status, restore, and uninstall across isolated project and global directories", () => {
  const mainEntry = join(repoRoot, "cli", "main.ts");
  const ws = createWorkspace();
  const isolatedEnv = {
    ...process.env,
    HOME: ws.homeDir,
    USERPROFILE: ws.homeDir,
    CLAUDE_CONFIG_DIR: "",
  };

  const runBin = (args: readonly string[]) =>
    spawnSync(process.execPath, [mainEntry, ...args], {
      cwd: ws.projectDir,
      env: isolatedEnv,
      encoding: "utf8",
      timeout: 20000,
    });

  // Project lifecycle: install -> status -> edit -> status -> restore (blocked without --force) -> restore --force -> uninstall
  expect(runBin(["install", "--yes", "--skill", "tdd,focused-response"]).status).toBe(0);

  const stClean = runBin(["status"]);
  expect(stClean.status).toBe(0);
  expect(stClean.stdout).toContain("2 clean");

  put(ws.projectDir, ".agents/skills/tdd/SKILL.md", "# Subprocess Local Edit\n");
  const stEdited = runBin(["status"]);
  expect(stEdited.status).toBe(0);
  expect(stEdited.stdout).toContain("1 clean");
  expect(stEdited.stdout).toContain("1 edited");

  expect(runBin(["restore", "--yes"]).status).toBe(1);
  expect(runBin(["restore", "--force"]).status).toBe(0);
  expect(hashSkillTree(join(ws.projectDir, ".agents", "skills", "tdd"))).toBe(
    hashSkillTree(join(repoRoot, "skills", "engineering", "tdd")),
  );

  expect(runBin(["uninstall", "--skill", "tdd"]).status).toBe(0);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "tdd"))).toBe(false);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "focused-response", "SKILL.md"))).toBe(true);

  expect(runBin(["uninstall"]).status).toBe(0);
  expect(existsSync(join(ws.projectDir, ".agents", "skills", "focused-response"))).toBe(false);

  // Global lifecycle: install --global -> status --global -> delete -> restore --global -> uninstall --global
  expect(runBin(["install", "--global", "--yes", "--skill", "tdd"]).status).toBe(0);
  const stGlobal = runBin(["status", "--global"]);
  expect(stGlobal.status).toBe(0);
  expect(stGlobal.stdout).toContain("global scope");
  expect(stGlobal.stdout).toContain("tdd");

  rmSync(join(ws.homeDir, ".agents", "skills", "tdd"), { recursive: true, force: true });
  expect(runBin(["status", "--global"]).stdout).toContain("missing");
  expect(runBin(["restore", "--global"]).status).toBe(0);
  expect(existsSync(join(ws.homeDir, ".agents", "skills", "tdd", "SKILL.md"))).toBe(true);
  expect(runBin(["uninstall", "--global"]).status).toBe(0);
  expect(existsSync(join(ws.homeDir, ".agents", "skills", "tdd"))).toBe(false);
});

test("unfiltered status/restore/uninstall skip unrelated symlinked non-manifest built-in target roots (e.g. .claude) but strictly abort when --agent claude-code is requested or tracked in the manifest", async () => {
  const pkg = createSyntheticPackage("0.0.2");

  // 1. Project scope: only universal (.agents/skills) is installed; unrelated .claude is a symlink to dotfiles outside the project.
  const projectWs = createWorkspace();
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: projectWs.projectDir,
        homeDir: projectWs.homeDir,
      })
    ).code,
  ).toBe(0);

  const outsideClaude = createSandbox("cstacked-dotfiles-claude-");
  put(outsideClaude, "skills/tdd/SKILL.md", "# Dotfiles Outside Claude TDD\n");
  linkDir(outsideClaude, join(projectWs.projectDir, ".claude"));

  // Unfiltered status succeeds, reports only .agents/skills/tdd, and does not inspect or follow symlinked .claude.
  const statusProject = await invokeCli(["status"], {
    packageRoot: pkg,
    cwd: projectWs.projectDir,
    homeDir: projectWs.homeDir,
  });
  expect(statusProject.code).toBe(0);
  expect(statusProject.stdout).toContain("1 clean");
  expect(statusProject.stdout).not.toContain(".claude");

  // Unfiltered restore succeeds on edited .agents/skills/tdd and leaves symlinked .claude untouched.
  put(projectWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Local Project Edit\n");
  const restoreProject = await invokeCli(["restore", "--force"], {
    packageRoot: pkg,
    cwd: projectWs.projectDir,
    homeDir: projectWs.homeDir,
  });
  expect(restoreProject.code).toBe(0);
  expect(readFileSync(join(outsideClaude, "skills", "tdd", "SKILL.md"), "utf8")).toBe(
    "# Dotfiles Outside Claude TDD\n",
  );

  // Explicit --agent claude-code strictly aborts with exit code 1 across status/restore/uninstall.
  for (const args of [
    ["status", "--agent", "claude-code"],
    ["restore", "--agent", "claude-code", "--force"],
    ["uninstall", "--agent", "claude-code", "--force"],
  ]) {
    const res = await invokeCli(args, {
      packageRoot: pkg,
      cwd: projectWs.projectDir,
      homeDir: projectWs.homeDir,
    });
    expect(res.code).toBe(1);
    expect(res.stderr.toLowerCase()).toContain("symlink");
  }
  expect(readFileSync(join(outsideClaude, "skills", "tdd", "SKILL.md"), "utf8")).toBe(
    "# Dotfiles Outside Claude TDD\n",
  );

  // Unfiltered uninstall succeeds on .agents/skills/tdd and leaves symlinked .claude untouched.
  const uninstallProject = await invokeCli(["uninstall"], {
    packageRoot: pkg,
    cwd: projectWs.projectDir,
    homeDir: projectWs.homeDir,
  });
  expect(uninstallProject.code).toBe(0);
  expect(existsSync(join(projectWs.projectDir, ".agents", "skills", "tdd"))).toBe(false);
  expect(readFileSync(join(outsideClaude, "skills", "tdd", "SKILL.md"), "utf8")).toBe(
    "# Dotfiles Outside Claude TDD\n",
  );

  // 2. Global scope: universal installed globally while ~/.claude is a symlink to dotfiles.
  const globalWs = createWorkspace();
  expect(
    (
      await invokeCli(["install", "--global", "--agent", "universal", "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: globalWs.projectDir,
        homeDir: globalWs.homeDir,
      })
    ).code,
  ).toBe(0);

  const outsideGlobalClaude = createSandbox("cstacked-dotfiles-global-claude-");
  put(outsideGlobalClaude, "skills/tdd/SKILL.md", "# Global Dotfiles Claude TDD\n");
  linkDir(outsideGlobalClaude, join(globalWs.homeDir, ".claude"));

  const statusGlobal = await invokeCli(["status", "--global"], {
    packageRoot: pkg,
    cwd: globalWs.projectDir,
    homeDir: globalWs.homeDir,
  });
  expect(statusGlobal.code).toBe(0);
  expect(statusGlobal.stdout).toContain("1 clean");

  const statusGlobalClaude = await invokeCli(["status", "--global", "--agent", "claude-code"], {
    packageRoot: pkg,
    cwd: globalWs.projectDir,
    homeDir: globalWs.homeDir,
  });
  expect(statusGlobalClaude.code).toBe(1);
  expect(statusGlobalClaude.stderr.toLowerCase()).toContain("symlink");

  // Same for global symlinked CLAUDE_CONFIG_DIR when claude-code is neither tracked nor requested.
  const outsideGlobalEnvClaude = createSandbox("cstacked-dotfiles-global-env-claude-");
  put(outsideGlobalEnvClaude, "skills/tdd/SKILL.md", "# Global Env Dotfiles Claude TDD\n");
  const linkedClaudeEnvDir = join(globalWs.homeDir, "linked-claude-config");
  linkDir(outsideGlobalEnvClaude, linkedClaudeEnvDir);

  const statusGlobalEnvUnfiltered = await invokeCli(["status", "--global"], {
    packageRoot: pkg,
    cwd: globalWs.projectDir,
    homeDir: globalWs.homeDir,
    env: { CLAUDE_CONFIG_DIR: linkedClaudeEnvDir },
  });
  expect(statusGlobalEnvUnfiltered.code).toBe(0);
  expect(statusGlobalEnvUnfiltered.stdout).toContain("1 clean");

  const statusGlobalEnvClaude = await invokeCli(["status", "--global", "--agent", "claude-code"], {
    packageRoot: pkg,
    cwd: globalWs.projectDir,
    homeDir: globalWs.homeDir,
    env: { CLAUDE_CONFIG_DIR: linkedClaudeEnvDir },
  });
  expect(statusGlobalEnvClaude.code).toBe(1);
  expect(statusGlobalEnvClaude.stderr.toLowerCase()).toContain("symlink");

  // 3. When .claude/skills IS tracked in the Installation manifest, unfiltered status/restore/uninstall strictly abort with exit code 1.
  const managedClaudeWs = createWorkspace();
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--agent", "claude-code", "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: managedClaudeWs.projectDir,
        homeDir: managedClaudeWs.homeDir,
      })
    ).code,
  ).toBe(0);

  const outsideManagedClaude = createSandbox("cstacked-managed-claude-link-");
  put(outsideManagedClaude, "skills/tdd/SKILL.md", "# Outside Managed Target\n");
  rmSync(join(managedClaudeWs.projectDir, ".claude"), { recursive: true, force: true });
  linkDir(outsideManagedClaude, join(managedClaudeWs.projectDir, ".claude"));

  for (const args of [
    ["status"],
    ["status", "--skill", "grill-me"],
    ["restore", "--force"],
    ["uninstall", "--force"],
  ]) {
    const res = await invokeCli(args, {
      packageRoot: pkg,
      cwd: managedClaudeWs.projectDir,
      homeDir: managedClaudeWs.homeDir,
    });
    expect(res.code).toBe(1);
    expect(res.stderr.toLowerCase()).toContain("symlink");
  }
  expect(readFileSync(join(outsideManagedClaude, "skills", "tdd", "SKILL.md"), "utf8")).toBe(
    "# Outside Managed Target\n",
  );
});



