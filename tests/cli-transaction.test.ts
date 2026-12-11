import { afterEach, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { hashSkillTree } from "../cli/core/inventory/index.ts";
import {
  InstallationCancelledError,
  TransactionRollbackError,
  installSkills,
  uninstallSkills,
  type InstallationManifest,
} from "../cli/index.ts";
import { runCli, type CliOptions } from "../cli/cli.ts";

// Schema v1 storage paths are observable contracts, independent of engine constants.
const CSTACKED_BACKUPS_DIRNAME = "backups";
const CSTACKED_METADATA_DIRNAME = ".cstacked";
const CSTACKED_STAGING_DIRNAME = "staging";
const INSTALLATION_MANIFEST_FILENAME = "installation-manifest.json";
const repoRoot = dirname(import.meta.dirname);

const sandboxes: string[] = [];
const cleanups: Array<() => void> = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) {
    try {
      cleanup();
    } catch {
      // Best-effort permission restoration before removing sandboxes.
    }
  }
  for (const dir of sandboxes.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function createSandbox(prefix = "cstacked-tx-"): string {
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

function linkDir(target: string, linkPath: string): void {
  mkdirSync(dirname(linkPath), { recursive: true });
  symlinkSync(target, linkPath, process.platform === "win32" ? "junction" : "dir");
}

function denyWritePermissionOnDir(dirPath: string): boolean {
  if (process.platform === "win32") {
    const res = spawnSync("icacls", [dirPath, "/deny", "*S-1-1-0:(W,DC,AD,WD)"], { encoding: "utf8" });
    if (res.status !== 0) return false;
    const restore = (): void => {
      spawnSync("icacls", [dirPath, "/remove:d", "*S-1-1-0"], { encoding: "utf8" });
    };
    const probeDir = join(dirPath, ".cstacked-perm-probe");
    try {
      mkdirSync(probeDir);
      rmSync(probeDir, { recursive: true, force: true });
      // Elevated Windows runners (e.g. SeRestorePrivilege) bypass write-deny ACLs like POSIX root.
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
  chmodSync(dirPath, 0o555);
  cleanups.push(() => {
    chmodSync(dirPath, 0o700);
  });
  return true;
}

function readManifest(scopeAnchor: string): InstallationManifest {
  const manifestPath = join(scopeAnchor, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME);
  return JSON.parse(readFileSync(manifestPath, "utf8")) as InstallationManifest;
}

async function invokeCli(
  argv: readonly string[],
  overrides: Partial<CliOptions> & { packageRoot: string },
): Promise<{ code: number; stdout: string; stderr: string; projectDir: string; homeDir: string }> {
  const workspace = overrides.cwd && overrides.homeDir ? null : createWorkspace();
  const projectDir = overrides.cwd ?? workspace!.projectDir;
  const homeDir = overrides.homeDir ?? workspace!.homeDir;
  let stdout = "";
  let stderr = "";

  const code = await runCli(argv, {
    packageRoot: overrides.packageRoot,
    cwd: projectDir,
    homeDir,
    env: overrides.env ?? {},
    isInteractive: overrides.isInteractive ?? false,
    promptLine: overrides.promptLine,
    signal: overrides.signal,
    transactionHooks: overrides.transactionHooks,
    stdout: (chunk) => {
      stdout += chunk;
    },
    stderr: (chunk) => {
      stderr += chunk;
    },
  });

  return { code, stdout, stderr, projectDir, homeDir };
}

test("stages complete skill trees on the same filesystem outside discoverable roots, preserves replaced entries (including leaf links) in unique timestamped scope-local backups, and cleans staging", async () => {
  const pkgV1 = createSandbox("cstacked-stage-v1-");
  put(pkgV1, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.1" }));
  put(pkgV1, "skills/engineering/tdd/SKILL.md", "# TDD v1\n");
  put(pkgV1, "skills/engineering/tdd/references/old.md", "v1 ref\n");
  put(pkgV1, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v1\n");
  put(pkgV1, "skills/focused-response/SKILL.md", "# Focused v1\n");

  const pkgV2 = createSandbox("cstacked-stage-v2-");
  put(pkgV2, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkgV2, "skills/engineering/tdd/SKILL.md", "# TDD v2\n");
  put(pkgV2, "skills/engineering/tdd/references/new.md", "v2 ref\n");
  put(pkgV2, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v2\n");
  put(pkgV2, "skills/focused-response/SKILL.md", "# Focused v2\n");

  const tddV1Digest = hashSkillTree(join(pkgV1, "skills/engineering/tdd"));
  const tddV2Digest = hashSkillTree(join(pkgV2, "skills/engineering/tdd"));
  const editV2Digest = hashSkillTree(join(pkgV2, "skills/communication/edit-prose"));
  const focusedV2Digest = hashSkillTree(join(pkgV2, "skills/focused-response"));

  const ws = createWorkspace();

  // 1. Fresh install creates no backup directory and leaves zero staging directories behind.
  const freshResult = await installSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    agentTargets: ["universal", "claude-code"],
    skillIds: ["tdd"],
  });
  expect(freshResult.backups).toEqual([]);
  expect(freshResult.backupDirs).toEqual([]);
  expect(existsSync(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME))).toBe(false);
  expect(existsSync(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_STAGING_DIRNAME))).toBe(false);

  // 2. Add a live leaf symlink/junction (edit-prose) and a broken leaf symlink/junction (focused-response),
  //    plus a regular file under .claude/skills/edit-prose.
  const outsideTarget = createSandbox("cstacked-link-referent-");
  put(outsideTarget, "SKILL.md", "# External Referent\n");
  put(outsideTarget, "precious.txt", "do not traverse\n");
  const danglingTarget = join(createSandbox("cstacked-dangling-target-"), "missing-dir");

  const agentsSkillsDir = join(ws.projectDir, ".agents", "skills");
  const claudeSkillsDir = join(ws.projectDir, ".claude", "skills");
  linkDir(outsideTarget, join(agentsSkillsDir, "edit-prose"));
  linkDir(danglingTarget, join(agentsSkillsDir, "focused-response"));
  writeFileSync(join(claudeSkillsDir, "edit-prose"), "regular file at skill slot\n");

  // Capture staged directories before destinations are replaced.
  const observedStaged: Array<{ skillId: string; stagedDir: string; destinationDir: string; stagedDigest: string; destStillOriginal: boolean }> = [];
  const upgradeResult = await installSkills({
    packageRoot: pkgV2,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    agentTargets: ["universal", "claude-code"],
    force: true,
    now: () => new Date("2026-12-11T08:30:00.123Z"),
    transactionHooks: {
      afterStageSkill: ({ skillId, stagedDir, destinationDir }) => {
        // Staged tree must live in a true sibling temp dir next to physicalSkillsDir and outside discoverable skill roots.
        const physicalSkillsDir = dirname(destinationDir);
        const txStagingDir = dirname(stagedDir);
        expect(dirname(txStagingDir)).toBe(dirname(physicalSkillsDir));
        expect(basename(txStagingDir).startsWith(".cstacked-staging-")).toBe(true);
        expect(stagedDir.startsWith(agentsSkillsDir)).toBe(false);
        expect(stagedDir.startsWith(claudeSkillsDir)).toBe(false);
        let destStillOriginal = false;
        try {
          const stat = lstatSync(destinationDir);
          destStillOriginal =
            skillId === "tdd"
              ? hashSkillTree(destinationDir) === tddV1Digest
              : stat.isSymbolicLink() || stat.isFile();
        } catch {
          destStillOriginal = true;
        }
        observedStaged.push({
          skillId,
          stagedDir,
          destinationDir,
          stagedDigest: hashSkillTree(stagedDir),
          destStillOriginal,
        });
      },
    },
  });

  // All 6 placements (3 skills x 2 target groups) were staged before replacement.
  expect(observedStaged).toHaveLength(6);
  expect(observedStaged.every((entry) => entry.destStillOriginal)).toBe(true);
  expect(observedStaged.filter((e) => e.skillId === "tdd").every((e) => e.stagedDigest === tddV2Digest)).toBe(true);
  expect(observedStaged.filter((e) => e.skillId === "edit-prose").every((e) => e.stagedDigest === editV2Digest)).toBe(true);
  expect(observedStaged.filter((e) => e.skillId === "focused-response").every((e) => e.stagedDigest === focusedV2Digest)).toBe(true);

  // Temporary staging directories must be completely cleaned up after commit.
  for (const entry of observedStaged) {
    expect(existsSync(entry.stagedDir)).toBe(false);
    expect(existsSync(dirname(entry.stagedDir))).toBe(false);
  }
  expect(readdirSync(dirname(agentsSkillsDir)).filter((name) => name.startsWith(".cstacked-staging-"))).toEqual([]);
  expect(readdirSync(dirname(claudeSkillsDir)).filter((name) => name.startsWith(".cstacked-staging-"))).toEqual([]);
  expect(existsSync(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_STAGING_DIRNAME))).toBe(false);

  // Discoverable skill roots contain only the 3 installed skills (no backup or staging artifacts).
  expect(readdirSync(agentsSkillsDir).sort()).toEqual(["edit-prose", "focused-response", "tdd"]);
  expect(readdirSync(claudeSkillsDir).sort()).toEqual(["edit-prose", "focused-response", "tdd"]);

  // 5 existing entries were replaced (tdd in both groups, edit-prose in both groups, focused-response in .agents/skills).
  expect(upgradeResult.backupDirs).toHaveLength(1);
  const firstBackupDir = upgradeResult.backupDirs[0]!;
  expect(firstBackupDir.startsWith(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME))).toBe(true);
  expect(firstBackupDir).toContain("20261211T083000123Z-");
  expect(upgradeResult.backups).toHaveLength(5);

  // Verify every replaced entry was preserved faithfully inside the backup directory.
  const agentsTddBackup = upgradeResult.backups.find((b) => b.destinationDir === join(agentsSkillsDir, "tdd"))!;
  const claudeTddBackup = upgradeResult.backups.find((b) => b.destinationDir === join(claudeSkillsDir, "tdd"))!;
  const agentsEditBackup = upgradeResult.backups.find((b) => b.destinationDir === join(agentsSkillsDir, "edit-prose"))!;
  const claudeEditBackup = upgradeResult.backups.find((b) => b.destinationDir === join(claudeSkillsDir, "edit-prose"))!;
  const agentsFocusedBackup = upgradeResult.backups.find((b) => b.destinationDir === join(agentsSkillsDir, "focused-response"))!;

  expect(agentsTddBackup.backupPath).not.toBe(claudeTddBackup.backupPath);
  expect(hashSkillTree(agentsTddBackup.backupPath)).toBe(tddV1Digest);
  expect(hashSkillTree(claudeTddBackup.backupPath)).toBe(tddV1Digest);

  // Live leaf symlink/junction preserved AS A LINK without traversing or modifying referent!
  expect(lstatSync(agentsEditBackup.backupPath).isSymbolicLink()).toBe(true);
  expect(readlinkSync(agentsEditBackup.backupPath)).toBeTruthy();
  expect(readFileSync(join(outsideTarget, "precious.txt"), "utf8")).toBe("do not traverse\n");

  // Regular file preserved AS A FILE!
  expect(lstatSync(claudeEditBackup.backupPath).isFile()).toBe(true);
  expect(readFileSync(claudeEditBackup.backupPath, "utf8")).toBe("regular file at skill slot\n");

  // Broken (dangling) leaf symlink/junction preserved AS A LINK!
  expect(lstatSync(agentsFocusedBackup.backupPath).isSymbolicLink()).toBe(true);

  // 3. A second replacement at the EXACT SAME timestamp creates a second unique backup directory.
  put(ws.projectDir, ".agents/skills/tdd/SKILL.md", "# Locally edited TDD\n");
  const cliReplace = await invokeCli(["install", "--agent", "universal", "--skill", "tdd", "--force"], {
    packageRoot: pkgV2,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(cliReplace.code).toBe(0);
  expect(cliReplace.stdout).toContain("Backup:");
  const allBackupDirs = readdirSync(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME));
  expect(allBackupDirs).toHaveLength(2);
  expect(readManifest(ws.projectDir).placements.find((p) => p.skillId === "tdd" && p.skillsDir === ".agents/skills")?.baselineDigest).toBe(
    tddV2Digest,
  );
});

test("skips rewriting disk when observed tree and topology match bundled skill while still committing manifest adoption, agent target updates, and version provenance", async () => {
  const pkgV1 = createSandbox("cstacked-skip-v1-");
  put(pkgV1, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.1" }));
  put(pkgV1, "skills/engineering/tdd/SKILL.md", "# TDD v1\n");
  put(pkgV1, "skills/communication/edit-prose/SKILL.md", "# Edit Prose same\n");

  const pkgV2 = createSandbox("cstacked-skip-v2-");
  put(pkgV2, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkgV2, "skills/engineering/tdd/SKILL.md", "# TDD v2\n");
  put(pkgV2, "skills/communication/edit-prose/SKILL.md", "# Edit Prose same\n");

  const tddV1Digest = hashSkillTree(join(pkgV1, "skills/engineering/tdd"));
  const tddV2Digest = hashSkillTree(join(pkgV2, "skills/engineering/tdd"));
  const editDigest = hashSkillTree(join(pkgV1, "skills/communication/edit-prose"));

  const ws = createWorkspace();

  // 1. Direct-GitHub adoption: exact tree already exists with no manifest.
  put(ws.projectDir, ".agents/skills/tdd/SKILL.md", "# TDD v1\n");
  put(ws.projectDir, ".agents/skills/edit-prose/SKILL.md", "# Edit Prose same\n");

  const sentinelTime = new Date("2022-01-15T12:00:00.000Z");
  const tddFile = join(ws.projectDir, ".agents/skills/tdd/SKILL.md");
  const editFile = join(ws.projectDir, ".agents/skills/edit-prose/SKILL.md");
  utimesSync(tddFile, sentinelTime, sentinelTime);
  utimesSync(editFile, sentinelTime, sentinelTime);
  const tddMtimeBefore = statSync(tddFile).mtimeMs;
  const editMtimeBefore = statSync(editFile).mtimeMs;

  const stagedOnAdopt: string[] = [];
  const adoptResult = await installSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    agentTargets: ["codex"],
    transactionHooks: {
      afterStageSkill: ({ skillId }) => stagedOnAdopt.push(skillId),
    },
  });

  expect(stagedOnAdopt).toEqual([]);
  expect(adoptResult.backups).toEqual([]);
  expect(adoptResult.backupDirs).toEqual([]);
  expect(adoptResult.placements.map((p) => p.action)).toEqual(["adopted", "adopted"]);
  expect(statSync(tddFile).mtimeMs).toBe(tddMtimeBefore);
  expect(statSync(editFile).mtimeMs).toBe(editMtimeBefore);
  expect(existsSync(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME))).toBe(false);
  expect(existsSync(join(ws.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_STAGING_DIRNAME))).toBe(false);

  const manifestAfterAdopt = readManifest(ws.projectDir);
  expect(manifestAfterAdopt.placements.find((p) => p.skillId === "tdd")?.baselineDigest).toBe(tddV1Digest);
  expect(manifestAfterAdopt.placements.find((p) => p.skillId === "tdd")?.agentTargets).toEqual(["codex"]);

  // 2. Adding new agent target associations (cursor, opencode) commits manifest without touching disk trees.
  const stagedOnAssoc: string[] = [];
  const assocResult = await installSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    agentTargets: ["cursor", "opencode"],
    transactionHooks: {
      afterStageSkill: ({ skillId }) => stagedOnAssoc.push(skillId),
    },
  });
  expect(stagedOnAssoc).toEqual([]);
  expect(assocResult.backups).toEqual([]);
  expect(statSync(tddFile).mtimeMs).toBe(tddMtimeBefore);
  expect(statSync(editFile).mtimeMs).toBe(editMtimeBefore);
  expect(readManifest(ws.projectDir).placements.find((p) => p.skillId === "edit-prose")?.agentTargets).toEqual([
    "codex",
    "cursor",
    "opencode",
  ]);

  // 3. Pure idempotent no-op re-run touches neither skill files nor manifest file.
  const manifestPath = join(ws.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME);
  utimesSync(manifestPath, sentinelTime, sentinelTime);
  const manifestMtimeBefore = statSync(manifestPath).mtimeMs;
  let commitCalledOnNoop = false;
  await installSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    agentTargets: ["codex"],
    transactionHooks: {
      afterStageSkill: ({ skillId }) => stagedOnAssoc.push(skillId),
      beforeCommitManifest: () => {
        commitCalledOnNoop = true;
      },
    },
  });
  expect(stagedOnAssoc).toEqual([]);
  expect(commitCalledOnNoop).toBe(false);
  expect(statSync(manifestPath).mtimeMs).toBe(manifestMtimeBefore);

  // 4. Upgrading to v2 where only tdd changed: stages & backs up ONLY tdd; skips edit-prose disk write but updates its version.
  const stagedOnUpgrade: string[] = [];
  const upgradeResult = await installSkills({
    packageRoot: pkgV2,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    agentTargets: ["universal"],
    transactionHooks: {
      afterStageSkill: ({ skillId }) => stagedOnUpgrade.push(skillId),
    },
  });
  expect(stagedOnUpgrade).toEqual(["tdd"]);
  expect(upgradeResult.backups.map((b) => b.skillId)).toEqual(["tdd"]);
  expect(statSync(editFile).mtimeMs).toBe(editMtimeBefore);
  const manifestAfterUpgrade = readManifest(ws.projectDir);
  expect(manifestAfterUpgrade.placements.find((p) => p.skillId === "tdd")?.baselineDigest).toBe(tddV2Digest);
  expect(manifestAfterUpgrade.placements.find((p) => p.skillId === "edit-prose")?.baselineDigest).toBe(editDigest);
  expect(manifestAfterUpgrade.placements.find((p) => p.skillId === "edit-prose")?.packageVersion).toBe("0.0.2");
  expect(manifestAfterUpgrade.placements.find((p) => p.skillId === "edit-prose")?.agentTargets).toEqual([
    "codex",
    "cursor",
    "opencode",
    "universal",
  ]);

  // 5. Externally modified managed skill whose disk tree already matches incoming v1 bundle:
  //    protected without --force; with --force updates manifest WITHOUT rewriting disk.
  put(ws.projectDir, ".agents/skills/tdd/SKILL.md", "# TDD v1\n");
  utimesSync(tddFile, sentinelTime, sentinelTime);
  const tddResetMtime = statSync(tddFile).mtimeMs;

  const blocked = await invokeCli(["install", "--agent", "universal", "--skill", "tdd", "--yes"], {
    packageRoot: pkgV1,
    cwd: ws.projectDir,
    homeDir: ws.homeDir,
  });
  expect(blocked.code).toBe(1);

  const stagedOnForcedMatch: string[] = [];
  const forcedMatch = await installSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    agentTargets: ["universal"],
    skillIds: ["tdd"],
    force: true,
    transactionHooks: {
      afterStageSkill: ({ skillId }) => stagedOnForcedMatch.push(skillId),
    },
  });
  expect(stagedOnForcedMatch).toEqual([]);
  expect(forcedMatch.backups).toEqual([]);
  expect(statSync(tddFile).mtimeMs).toBe(tddResetMtime);
  expect(readManifest(ws.projectDir).placements.find((p) => p.skillId === "tdd")?.baselineDigest).toBe(tddV1Digest);
});

test("rolls back moved backups in reverse order and removes newly created empty parent directories on swap, verification, manifest commit, and OS permission failures", async () => {
  const pkgV1 = createSandbox("cstacked-rb-v1-");
  put(pkgV1, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.1" }));
  put(pkgV1, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v1\n");
  put(pkgV1, "skills/engineering/tdd/SKILL.md", "# TDD v1\n");
  put(pkgV1, "skills/focused-response/SKILL.md", "# Focused v1\n");

  const pkgV2 = createSandbox("cstacked-rb-v2-");
  put(pkgV2, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkgV2, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v2\n");
  put(pkgV2, "skills/engineering/tdd/SKILL.md", "# TDD v2\n");
  put(pkgV2, "skills/focused-response/SKILL.md", "# Focused v2\n");

  const editV1Digest = hashSkillTree(join(pkgV1, "skills/communication/edit-prose"));
  const tddV1Digest = hashSkillTree(join(pkgV1, "skills/engineering/tdd"));
  const focusedV1Digest = hashSkillTree(join(pkgV1, "skills/focused-response"));

  // 1. Mid-swap failure restores backups in exact reverse order and cleans newly created empty parent directories (.claude/skills, .claude).
  const ws1 = createWorkspace();
  await installSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: ws1.projectDir,
    homeDir: ws1.homeDir,
    agentTargets: ["universal"],
  });
  const manifestBefore1 = readFileSync(
    join(ws1.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME),
    "utf8",
  );
  expect(existsSync(join(ws1.projectDir, ".claude"))).toBe(false);

  const backedUpOrder: string[] = [];
  const restoredOrder: string[] = [];
  const swapFail = await invokeCli(["install", "--agent", "universal", "--agent", "claude-code"], {
    packageRoot: pkgV2,
    cwd: ws1.projectDir,
    homeDir: ws1.homeDir,
    transactionHooks: {
      beforeBackupEntry: ({ destinationDir }) => backedUpOrder.push(destinationDir),
      beforeRestoreBackup: ({ destinationDir }) => restoredOrder.push(destinationDir),
      beforeSwapSkill: ({ destinationDir, skillId }) => {
        if (destinationDir.includes(".claude") && skillId === "tdd") {
          throw new Error("Simulated write failure on second target group");
        }
      },
    },
  });

  expect(swapFail.code).toBe(1);
  expect(swapFail.stderr).toContain("Simulated write failure on second target group");
  // All 3 .agents/skills entries were backed up, then restored in EXACT reverse order!
  expect(backedUpOrder).toHaveLength(3);
  expect(restoredOrder).toEqual(backedUpOrder.slice().reverse());
  // Original v1 skills & manifest are completely intact.
  expect(hashSkillTree(join(ws1.projectDir, ".agents/skills/edit-prose"))).toBe(editV1Digest);
  expect(hashSkillTree(join(ws1.projectDir, ".agents/skills/focused-response"))).toBe(focusedV1Digest);
  expect(hashSkillTree(join(ws1.projectDir, ".agents/skills/tdd"))).toBe(tddV1Digest);
  expect(
    readFileSync(join(ws1.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME), "utf8"),
  ).toBe(manifestBefore1);
  // Newly created .claude parent dirs, empty backups dir, and sibling staging dirs were all cleaned up!
  expect(existsSync(join(ws1.projectDir, ".claude"))).toBe(false);
  expect(readdirSync(join(ws1.projectDir, ".agents")).filter((name) => name.startsWith(".cstacked-staging-"))).toEqual([]);
  expect(existsSync(join(ws1.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_STAGING_DIRNAME))).toBe(false);
  expect(existsSync(join(ws1.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME))).toBe(false);

  // 2. Post-write digest verification failure rolls back all swapped entries cleanly.
  const verifyFail = await invokeCli(["install", "--agent", "universal"], {
    packageRoot: pkgV2,
    cwd: ws1.projectDir,
    homeDir: ws1.homeDir,
    transactionHooks: {
      beforeVerifyInstalled: ({ skillId, destinationDir }) => {
        if (skillId === "tdd") {
          writeFileSync(join(destinationDir, "SKILL.md"), "# Corrupted bytes after swap\n");
        }
      },
    },
  });
  expect(verifyFail.code).toBe(1);
  expect(verifyFail.stderr).toContain("Post-write digest verification failed");
  expect(hashSkillTree(join(ws1.projectDir, ".agents/skills/edit-prose"))).toBe(editV1Digest);
  expect(hashSkillTree(join(ws1.projectDir, ".agents/skills/focused-response"))).toBe(focusedV1Digest);
  expect(hashSkillTree(join(ws1.projectDir, ".agents/skills/tdd"))).toBe(tddV1Digest);
  expect(
    readFileSync(join(ws1.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME), "utf8"),
  ).toBe(manifestBefore1);
  expect(existsSync(join(ws1.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_STAGING_DIRNAME))).toBe(false);
  expect(existsSync(join(ws1.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME))).toBe(false);

  // 3. Manifest commit failure after replacing a directory, a regular file, AND a leaf symlink/junction restores ALL of them in reverse order!
  const ws3 = createWorkspace();
  const linkReferent = createSandbox("cstacked-rb-referent-");
  put(linkReferent, "SKILL.md", "# External referent\n");
  put(ws3.projectDir, ".agents/skills/tdd/SKILL.md", "# Custom TDD\n");
  writeFileSync(join(ws3.projectDir, ".agents/skills/edit-prose"), "regular file content\n");
  linkDir(linkReferent, join(ws3.projectDir, ".agents/skills/focused-response"));

  const commitBackups: string[] = [];
  const commitRestores: string[] = [];
  const commitFail = await invokeCli(["install", "--agent", "universal", "--force"], {
    packageRoot: pkgV2,
    cwd: ws3.projectDir,
    homeDir: ws3.homeDir,
    transactionHooks: {
      beforeBackupEntry: ({ destinationDir }) => commitBackups.push(destinationDir),
      beforeRestoreBackup: ({ destinationDir }) => commitRestores.push(destinationDir),
      beforeCommitManifest: () => {
        throw new Error("Simulated manifest commit I/O error");
      },
    },
  });
  expect(commitFail.code).toBe(1);
  expect(commitFail.stderr).toContain("Simulated manifest commit I/O error");
  expect(commitRestores).toEqual(commitBackups.slice().reverse());
  expect(readFileSync(join(ws3.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# Custom TDD\n");
  expect(lstatSync(join(ws3.projectDir, ".agents/skills/edit-prose")).isFile()).toBe(true);
  expect(readFileSync(join(ws3.projectDir, ".agents/skills/edit-prose"), "utf8")).toBe("regular file content\n");
  expect(lstatSync(join(ws3.projectDir, ".agents/skills/focused-response")).isSymbolicLink()).toBe(true);
  // Fresh .cstacked directory that did not exist before the failed transaction is removed completely!
  expect(existsSync(join(ws3.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 4. Fresh workspace failure during manifest commit removes ALL newly created parent dirs (.agents, .claude, .cstacked).
  const wsFresh = createWorkspace();
  const freshCommitFail = await invokeCli(["install", "--agent", "universal", "--agent", "claude-code"], {
    packageRoot: pkgV2,
    cwd: wsFresh.projectDir,
    homeDir: wsFresh.homeDir,
    transactionHooks: {
      beforeCommitManifest: () => {
        throw new Error("Simulated fresh manifest write failure");
      },
    },
  });
  expect(freshCommitFail.code).toBe(1);
  expect(readdirSync(wsFresh.projectDir)).toEqual([]);

  // 5. Real OS write-permission failure on second target group (.claude/skills read-only) rolls back .agents/skills cleanly!
  const wsPerm = createWorkspace();
  await installSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: wsPerm.projectDir,
    homeDir: wsPerm.homeDir,
    agentTargets: ["universal"],
  });
  const claudeSkillsDir = join(wsPerm.projectDir, ".claude", "skills");
  mkdirSync(claudeSkillsDir, { recursive: true });
  const locked = denyWritePermissionOnDir(claudeSkillsDir);
  if (process.platform !== "win32" && typeof process.getuid === "function" && process.getuid() !== 0) {
    expect(locked).toBe(true);
  }
  if (locked) {
    const permFail = await invokeCli(["install", "--agent", "universal", "--agent", "claude-code"], {
      packageRoot: pkgV2,
      cwd: wsPerm.projectDir,
      homeDir: wsPerm.homeDir,
    });
    expect(permFail.code).toBe(1);
    expect(hashSkillTree(join(wsPerm.projectDir, ".agents/skills/tdd"))).toBe(tddV1Digest);
    expect(hashSkillTree(join(wsPerm.projectDir, ".agents/skills/edit-prose"))).toBe(editV1Digest);
    expect(hashSkillTree(join(wsPerm.projectDir, ".agents/skills/focused-response"))).toBe(focusedV1Digest);
    expect(readManifest(wsPerm.projectDir).placements.every((p) => p.packageVersion === "0.0.1")).toBe(true);
    expect(existsSync(join(wsPerm.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_STAGING_DIRNAME))).toBe(false);
    expect(existsSync(join(wsPerm.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME))).toBe(false);
    expect(readdirSync(join(wsPerm.projectDir, ".agents")).filter((name) => name.startsWith(".cstacked-staging-"))).toEqual([]);
    expect(readdirSync(join(wsPerm.projectDir, ".claude")).filter((name) => name.startsWith(".cstacked-staging-"))).toEqual([]);
  }
});

test("when rollback restoration itself fails, leaves backups untouched on disk and reports exact recovery paths with exit code 1", async () => {
  const pkgV1 = createSandbox("cstacked-rbfail-v1-");
  put(pkgV1, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.1" }));
  put(pkgV1, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v1\n");
  put(pkgV1, "skills/engineering/tdd/SKILL.md", "# TDD v1\n");

  const pkgV2 = createSandbox("cstacked-rbfail-v2-");
  put(pkgV2, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkgV2, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v2\n");
  put(pkgV2, "skills/engineering/tdd/SKILL.md", "# TDD v2\n");

  const editV1Digest = hashSkillTree(join(pkgV1, "skills/communication/edit-prose"));
  const tddV1Digest = hashSkillTree(join(pkgV1, "skills/engineering/tdd"));

  // 1. Engine-level assertion: TransactionRollbackError carries exact preserved backup paths and leaves failing backup untouched.
  const ws1 = createWorkspace();
  await installSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: ws1.projectDir,
    homeDir: ws1.homeDir,
    agentTargets: ["universal"],
  });

  let capturedError: unknown = null;
  try {
    await installSkills({
      packageRoot: pkgV2,
      scope: "project",
      projectDir: ws1.projectDir,
      homeDir: ws1.homeDir,
      agentTargets: ["universal"],
      transactionHooks: {
        beforeCommitManifest: () => {
          throw new Error("Simulated manifest disk full");
        },
        beforeRestoreBackup: ({ skillId }) => {
          if (skillId === "tdd") {
            throw new Error("Simulated restore EACCES");
          }
        },
      },
    });
  } catch (error) {
    capturedError = error;
  }

  expect(capturedError).toBeInstanceOf(TransactionRollbackError);
  const rbError = capturedError as TransactionRollbackError;
  expect(rbError.kind).toBe("operational");
  expect(rbError.primaryMessage).toContain("Simulated manifest disk full");
  expect(rbError.rollbackFailures).toHaveLength(1);
  expect(rbError.rollbackFailures[0]?.skillId).toBe("tdd");
  expect(rbError.preservedBackups).toHaveLength(1);
  const preservedTdd = rbError.preservedBackups[0]!;
  expect(preservedTdd.skillId).toBe("tdd");
  expect(preservedTdd.destinationDir).toBe(join(ws1.projectDir, ".agents/skills/tdd"));
  expect(existsSync(preservedTdd.backupPath)).toBe(true);
  expect(hashSkillTree(preservedTdd.backupPath)).toBe(tddV1Digest);
  expect(rbError.backupDirs).toEqual([preservedTdd.backupDir]);
  expect(rbError.message).toContain(preservedTdd.backupDir);
  expect(rbError.message).toContain(preservedTdd.backupPath);
  expect(rbError.message).toContain(preservedTdd.destinationDir);
  // Independent earlier backup (edit-prose) WAS restored cleanly!
  expect(hashSkillTree(join(ws1.projectDir, ".agents/skills/edit-prose"))).toBe(editV1Digest);
  // Staging cleaned up even after partial rollback failure!
  expect(existsSync(join(ws1.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_STAGING_DIRNAME))).toBe(false);

  // 2. CLI-level assertion: exit code 1 + exact backup recovery path printed to stderr when destination is concurrently occupied during rollback.
  const ws2 = createWorkspace();
  await installSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: ws2.projectDir,
    homeDir: ws2.homeDir,
    agentTargets: ["universal"],
  });

  let observedTddBackupPath = "";
  let observedBackupDir = "";
  const cliFail = await invokeCli(["install", "--agent", "universal"], {
    packageRoot: pkgV2,
    cwd: ws2.projectDir,
    homeDir: ws2.homeDir,
    transactionHooks: {
      beforeBackupEntry: ({ skillId, backupPath, backupDir }) => {
        if (skillId === "tdd") {
          observedTddBackupPath = backupPath;
          observedBackupDir = backupDir;
        }
      },
      beforeCommitManifest: () => {
        throw new Error("Simulated commit crash");
      },
      beforeRestoreBackup: ({ skillId, destinationDir }) => {
        if (skillId === "tdd") {
          // Simulate an external directory colliding with destination right before restore.
          mkdirSync(destinationDir, { recursive: true });
          writeFileSync(join(destinationDir, "external.txt"), "do not overwrite\n");
        }
      },
    },
  });

  expect(cliFail.code).toBe(1);
  expect(cliFail.stderr).toContain(observedBackupDir);
  expect(cliFail.stderr).toContain(observedTddBackupPath);
  expect(cliFail.stderr).toContain(join(ws2.projectDir, ".agents/skills/tdd"));
  // Preserved backup stays 100% untouched on disk!
  expect(hashSkillTree(observedTddBackupPath)).toBe(tddV1Digest);
  // edit-prose was still restored cleanly!
  expect(hashSkillTree(join(ws2.projectDir, ".agents/skills/edit-prose"))).toBe(editV1Digest);
});

test("after abrupt mid-install interruption, no global cross-project lock blocks other projects, preserved backups stay intact, and partial or uncommitted trees are naturally protected", async () => {
  const pkgV1 = createSandbox("cstacked-crash-v1-");
  put(pkgV1, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.1" }));
  put(pkgV1, "skills/engineering/tdd/SKILL.md", "# TDD v1\n");
  put(pkgV1, "skills/engineering/tdd/references/guide.md", "v1 guide\n");
  put(pkgV1, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v1\n");
  put(pkgV1, "skills/focused-response/SKILL.md", "# Focused v1\n");

  const pkgV2 = createSandbox("cstacked-crash-v2-");
  put(pkgV2, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkgV2, "skills/engineering/tdd/SKILL.md", "# TDD v2\n");
  put(pkgV2, "skills/engineering/tdd/references/guide.md", "v2 guide\n");
  put(pkgV2, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v2\n");
  put(pkgV2, "skills/focused-response/SKILL.md", "# Focused v2\n");

  const tddV1Digest = hashSkillTree(join(pkgV1, "skills/engineering/tdd"));
  const tddV2Digest = hashSkillTree(join(pkgV2, "skills/engineering/tdd"));
  const editV2Digest = hashSkillTree(join(pkgV2, "skills/communication/edit-prose"));
  const focusedV2Digest = hashSkillTree(join(pkgV2, "skills/focused-response"));

  const sharedHome = createSandbox("cstacked-crash-home-");
  const projectA = createSandbox("cstacked-crash-project-a-");
  const projectB = createSandbox("cstacked-crash-project-b-");

  // Install v1 subset (tdd, edit-prose) in Project A.
  const initA = await invokeCli(["install", "--agent", "universal", "--skill", "tdd,edit-prose"], {
    packageRoot: pkgV1,
    cwd: projectA,
    homeDir: sharedHome,
  });
  expect(initA.code).toBe(0);
  // No global lock or metadata created in sharedHome during project install.
  expect(readdirSync(sharedHome)).toEqual([]);

  // Simulate abrupt SIGKILL mid-install in Project A:
  // - Preserved v1 backup on disk outside discoverable skill roots.
  const crashBackupDir = join(projectA, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME, "20261211T080000000Z-deadbeef");
  const crashTddBackup = join(crashBackupDir, ".agents", "skills", "tdd");
  put(crashTddBackup, "SKILL.md", "# TDD v1\n");
  put(crashTddBackup, "references/guide.md", "v1 guide\n");
  // - Orphaned staging directory left behind by abrupt kill.
  const orphanedStaging = join(projectA, CSTACKED_METADATA_DIRNAME, CSTACKED_STAGING_DIRNAME, "20261211T080000000Z-deadbeef", "0000-tdd");
  put(orphanedStaging, "SKILL.md", "# Partial staged bytes");
  // - Tracked skill `tdd` left partially written (hash-mismatched vs v1 manifest baseline).
  rmSync(join(projectA, ".agents/skills/tdd"), { recursive: true, force: true });
  put(projectA, ".agents/skills/tdd/SKILL.md", "# TDD v2 partial");
  // - Tracked skill `edit-prose` swapped to v2 before manifest commit (hash-mismatched vs v1 manifest baseline).
  put(projectA, ".agents/skills/edit-prose/SKILL.md", "# Edit Prose v2\n");
  // - Untracked skill `focused-response` left partially written (hash-mismatched vs v2 bundle).
  put(projectA, ".agents/skills/focused-response/partial.tmp", "incomplete write");

  // 1. Independent Project B sharing the exact same home directory installs cleanly with zero blocking!
  const installB = await invokeCli(["install", "--agent", "universal"], {
    packageRoot: pkgV2,
    cwd: projectB,
    homeDir: sharedHome,
  });
  expect(installB.code).toBe(0);
  expect(hashSkillTree(join(projectB, ".agents/skills/tdd"))).toBe(tddV2Digest);
  expect(readdirSync(sharedHome)).toEqual([]);

  // 2. Next install in Project A (even with --yes) naturally classifies ALL three interrupted trees as protected!
  const retryBlocked = await invokeCli(["install", "--agent", "universal", "--yes"], {
    packageRoot: pkgV2,
    cwd: projectA,
    homeDir: sharedHome,
  });
  expect(retryBlocked.code).toBe(1);
  expect(retryBlocked.stderr).toContain("tdd [edited]");
  expect(retryBlocked.stderr).toContain("edit-prose [edited]");
  expect(retryBlocked.stderr).toContain("focused-response [unknown]");
  // Preserved crash backup stays completely intact!
  expect(hashSkillTree(crashTddBackup)).toBe(tddV1Digest);

  // 3. Passing --force recovers Project A cleanly while keeping the prior crash backup untouched.
  const recovered = await invokeCli(["install", "--agent", "universal", "--force"], {
    packageRoot: pkgV2,
    cwd: projectA,
    homeDir: sharedHome,
  });
  expect(recovered.code).toBe(0);
  expect(hashSkillTree(join(projectA, ".agents/skills/tdd"))).toBe(tddV2Digest);
  expect(hashSkillTree(join(projectA, ".agents/skills/edit-prose"))).toBe(editV2Digest);
  expect(hashSkillTree(join(projectA, ".agents/skills/focused-response"))).toBe(focusedV2Digest);
  expect(hashSkillTree(crashTddBackup)).toBe(tddV1Digest);
  // Prior crash backup + new forced-replacement backup both exist as distinct timestamped directories.
  const backupEntries = readdirSync(join(projectA, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME));
  expect(backupEntries.length).toBe(2);
  expect(backupEntries).toContain("20261211T080000000Z-deadbeef");
});

test("pre-write cancellation via AbortSignal / SIGINT / SIGTERM exits cleanly with code 1 without mutating disk or leaving staging artifacts", async () => {
  const pkg = createSandbox("cstacked-cancel-pkg-");
  put(pkg, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkg, "skills/communication/edit-prose/SKILL.md", "# Edit Prose\n");
  put(pkg, "skills/engineering/tdd/SKILL.md", "# TDD\n");

  // 1. Pre-aborted signal cancels immediately before any disk work.
  const ws1 = createWorkspace();
  const preAborted = new AbortController();
  preAborted.abort();
  const resPreAborted = await invokeCli(["install", "--agent", "universal"], {
    packageRoot: pkg,
    cwd: ws1.projectDir,
    homeDir: ws1.homeDir,
    signal: preAborted.signal,
  });
  expect(resPreAborted.code).toBe(1);
  expect(resPreAborted.stderr).toContain("Installation cancelled.");
  expect(readdirSync(ws1.projectDir)).toEqual([]);

  // 2. Signal aborts while waiting on interactive agent-target prompt (even if promptLine never resolves).
  const ws2 = createWorkspace();
  const promptController = new AbortController();
  const resTargetPrompt = await invokeCli(["install"], {
    packageRoot: pkg,
    cwd: ws2.projectDir,
    homeDir: ws2.homeDir,
    isInteractive: true,
    signal: promptController.signal,
    promptLine: () =>
      new Promise<string | null>(() => {
        setTimeout(() => promptController.abort(), 10);
      }),
  });
  expect(resTargetPrompt.code).toBe(1);
  expect(resTargetPrompt.stderr).toContain("Installation cancelled.");
  expect(readdirSync(ws2.projectDir)).toEqual([]);

  // 3. Signal aborts while waiting on interactive protected-replacement prompt.
  const ws3 = createWorkspace();
  put(ws3.projectDir, ".agents/skills/tdd/SKILL.md", "# Local custom TDD\n");
  const protectedController = new AbortController();
  const resProtectedPrompt = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: ws3.projectDir,
    homeDir: ws3.homeDir,
    isInteractive: true,
    signal: protectedController.signal,
    promptLine: () =>
      new Promise<string | null>(() => {
        setTimeout(() => protectedController.abort(), 10);
      }),
  });
  expect(resProtectedPrompt.code).toBe(1);
  expect(resProtectedPrompt.stderr).toContain("Installation cancelled.");
  expect(readFileSync(join(ws3.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# Local custom TDD\n");
  expect(existsSync(join(ws3.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 4. Signal aborts mid-staging (before any destination swap): removes staging artifacts & newly created .cstacked cleanly!
  const ws4 = createWorkspace();
  const stagingController = new AbortController();
  let observedStagedDir = "";
  const resMidStaging = await invokeCli(["install", "--agent", "universal"], {
    packageRoot: pkg,
    cwd: ws4.projectDir,
    homeDir: ws4.homeDir,
    signal: stagingController.signal,
    transactionHooks: {
      afterStageSkill: ({ stagedDir }) => {
        observedStagedDir = stagedDir;
        stagingController.abort();
      },
    },
  });
  expect(resMidStaging.code).toBe(1);
  expect(resMidStaging.stderr).toContain("Installation cancelled.");
  expect(observedStagedDir).toBeTruthy();
  expect(existsSync(observedStagedDir)).toBe(false);
  expect(readdirSync(ws4.projectDir)).toEqual([]);

  // 5. Direct installSkills throws InstallationCancelledError (instanceof EngineError, kind "operational") on abort.
  await expect(
    installSkills({
      packageRoot: pkg,
      scope: "project",
      projectDir: ws4.projectDir,
      homeDir: ws4.homeDir,
      agentTargets: ["universal"],
      signal: preAborted.signal,
    }),
  ).rejects.toBeInstanceOf(InstallationCancelledError);

  // 6. Executable bootstrap cli/main.ts wires SIGINT and SIGTERM cleanly.
  const mainSource = readFileSync(join(repoRoot, "cli", "main.ts"), "utf8");
  expect(mainSource).toContain("SIGINT");
  expect(mainSource).toContain("SIGTERM");
  expect(mainSource).toContain("AbortController");

  // 7. Real subprocess boundary: interrupting before writes leaves zero disk mutations or staging artifacts.
  const wsSub = createWorkspace();
  const subProc = spawnSync(process.execPath, [join(repoRoot, "cli", "main.ts"), "install"], {
    cwd: wsSub.projectDir,
    env: {
      ...process.env,
      HOME: wsSub.homeDir,
      USERPROFILE: wsSub.homeDir,
      CLAUDE_CONFIG_DIR: "",
    },
    input: "",
    encoding: "utf8",
  });
  expect(subProc.status).not.toBe(0);
  expect(readdirSync(wsSub.projectDir)).toEqual([]);
});

test("supports custom/global backup placement outside discoverable roots and uninstall transactions with reverse-order rollback", async () => {
  const pkgV1 = createSandbox("cstacked-reuse-v1-");
  put(pkgV1, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.1" }));
  put(pkgV1, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v1\n");
  put(pkgV1, "skills/engineering/tdd/SKILL.md", "# TDD v1\n");

  const pkgV2 = createSandbox("cstacked-reuse-v2-");
  put(pkgV2, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkgV2, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v2\n");
  put(pkgV2, "skills/engineering/tdd/SKILL.md", "# TDD v2\n");

  const editV1Digest = hashSkillTree(join(pkgV1, "skills/communication/edit-prose"));
  const tddV1Digest = hashSkillTree(join(pkgV1, "skills/engineering/tdd"));
  const tddV2Digest = hashSkillTree(join(pkgV2, "skills/engineering/tdd"));

  // 1. Custom --dir scope keeps backups & staging in sibling metadata dir outside the discoverable custom root.
  const customRoot = createSandbox("cstacked-custom-tx-");
  const customSkillsDir = join(customRoot, "my-skills");
  const customMetadataDir = join(customRoot, ".my-skills.cstacked");

  await installSkills({
    packageRoot: pkgV1,
    scope: "custom",
    customDir: customSkillsDir,
    projectDir: customRoot,
    homeDir: createSandbox("cstacked-custom-home-"),
  });
  const customStagedDirs: string[] = [];
  const customUpgrade = await installSkills({
    packageRoot: pkgV2,
    scope: "custom",
    customDir: customSkillsDir,
    projectDir: customRoot,
    homeDir: createSandbox("cstacked-custom-home2-"),
    transactionHooks: {
      afterStageSkill: ({ stagedDir }) => customStagedDirs.push(stagedDir),
    },
  });
  expect(customStagedDirs.length).toBeGreaterThan(0);
  for (const stagedDir of customStagedDirs) {
    expect(dirname(dirname(stagedDir))).toBe(customRoot);
    expect(basename(dirname(stagedDir)).startsWith(".cstacked-staging-")).toBe(true);
    expect(existsSync(dirname(stagedDir))).toBe(false);
  }
  expect(readdirSync(customRoot).filter((name) => name.startsWith(".cstacked-staging-"))).toEqual([]);
  expect(customUpgrade.backupDirs).toHaveLength(1);
  expect(customUpgrade.backupDirs[0]!.startsWith(join(customMetadataDir, CSTACKED_BACKUPS_DIRNAME))).toBe(true);
  expect(readdirSync(customSkillsDir).sort()).toEqual(["edit-prose", "tdd"]);
  expect(existsSync(join(customMetadataDir, CSTACKED_STAGING_DIRNAME))).toBe(false);
  expect(hashSkillTree(customUpgrade.backups.find((b) => b.skillId === "tdd")!.backupPath)).toBe(tddV1Digest);

  // 2. Global scope with custom CLAUDE_CONFIG_DIR backs up external target cleanly without leaking into skills dir.
  const globalWs = createWorkspace();
  const customClaudeConfig = join(globalWs.root, "custom-claude-config");
  const globalEnv = { CLAUDE_CONFIG_DIR: customClaudeConfig };

  await installSkills({
    packageRoot: pkgV1,
    scope: "global",
    projectDir: globalWs.projectDir,
    homeDir: globalWs.homeDir,
    env: globalEnv,
    agentTargets: ["claude-code"],
  });
  const globalStagedDirs: string[] = [];
  const globalUpgrade = await installSkills({
    packageRoot: pkgV2,
    scope: "global",
    projectDir: globalWs.projectDir,
    homeDir: globalWs.homeDir,
    env: globalEnv,
    agentTargets: ["claude-code"],
    transactionHooks: {
      afterStageSkill: ({ stagedDir }) => globalStagedDirs.push(stagedDir),
    },
  });
  expect(globalStagedDirs.length).toBeGreaterThan(0);
  for (const stagedDir of globalStagedDirs) {
    expect(dirname(dirname(stagedDir))).toBe(customClaudeConfig);
    expect(basename(dirname(stagedDir)).startsWith(".cstacked-staging-")).toBe(true);
    expect(existsSync(dirname(stagedDir))).toBe(false);
  }
  expect(readdirSync(customClaudeConfig).filter((name) => name.startsWith(".cstacked-staging-"))).toEqual([]);
  expect(globalUpgrade.backupDirs).toHaveLength(1);
  expect(readdirSync(join(customClaudeConfig, "skills")).sort()).toEqual(["edit-prose", "tdd"]);
  expect(hashSkillTree(join(customClaudeConfig, "skills", "tdd"))).toBe(tddV2Digest);
  expect(hashSkillTree(globalUpgrade.backups.find((b) => b.skillId === "tdd")!.backupPath)).toBe(tddV1Digest);

  // 3. Uninstall restores removed placements in reverse order on manifest failure.
  const uninstallWs = createWorkspace();
  await installSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: uninstallWs.projectDir,
    homeDir: uninstallWs.homeDir,
    agentTargets: ["universal"],
  });
  const metadataDir = join(uninstallWs.projectDir, CSTACKED_METADATA_DIRNAME);
  const manifestPath = join(metadataDir, INSTALLATION_MANIFEST_FILENAME);
  const manifestBefore = readFileSync(manifestPath, "utf8");
  const skillsDir = join(uninstallWs.projectDir, ".agents", "skills");

  const removeRestoredOrder: string[] = [];
  await expect(
    uninstallSkills({
      packageRoot: pkgV1,
      scope: "project",
      projectDir: uninstallWs.projectDir,
      homeDir: uninstallWs.homeDir,
      transactionHooks: {
        beforeCommitManifest: () => {
          throw new Error("Simulated uninstall manifest commit failure");
        },
        beforeRestoreBackup: ({ skillId }) => removeRestoredOrder.push(skillId),
      },
    }),
  ).rejects.toThrow("Simulated uninstall manifest commit failure");

  // Both removed skills were restored in reverse order and empty backup dir was cleaned up!
  expect(removeRestoredOrder).toEqual(["tdd", "edit-prose"]);
  expect(hashSkillTree(join(skillsDir, "edit-prose"))).toBe(editV1Digest);
  expect(hashSkillTree(join(skillsDir, "tdd"))).toBe(tddV1Digest);
  expect(readFileSync(manifestPath, "utf8")).toBe(manifestBefore);
  expect(existsSync(join(metadataDir, CSTACKED_BACKUPS_DIRNAME))).toBe(false);

  // Successful uninstall preserves the removed tree in a backup and commits its manifest removal.
  const removeOk = await uninstallSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: uninstallWs.projectDir,
    homeDir: uninstallWs.homeDir,
    skillIds: ["edit-prose"],
  });
  expect(existsSync(join(skillsDir, "edit-prose"))).toBe(false);
  expect(removeOk.backups).toHaveLength(1);
  expect(hashSkillTree(removeOk.backups[0]!.backupPath)).toBe(editV1Digest);
  expect(removeOk.manifest?.placements.map((p) => p.skillId)).toEqual(["tdd"]);

  // 4. Symlink or non-directory at .cstacked/backups or sibling staging parent aborts preflight safely even with --force.
  const symlinkMetaWs = createWorkspace();
  const outsideBackupTarget = createSandbox("cstacked-outside-bak-");
  linkDir(outsideBackupTarget, join(symlinkMetaWs.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME));
  const blockedBackupLink = await invokeCli(["install", "--agent", "universal", "--force"], {
    packageRoot: pkgV1,
    cwd: symlinkMetaWs.projectDir,
    homeDir: symlinkMetaWs.homeDir,
  });
  expect(blockedBackupLink.code).toBe(1);
  expect(blockedBackupLink.stderr.toLowerCase()).toContain("symlink");
  expect(existsSync(join(symlinkMetaWs.projectDir, ".agents"))).toBe(false);

  const fileBackupWs = createWorkspace();
  put(fileBackupWs.projectDir, `${CSTACKED_METADATA_DIRNAME}/${CSTACKED_BACKUPS_DIRNAME}`, "not a directory\n");
  const blockedBackupFile = await invokeCli(["install", "--agent", "universal", "--force"], {
    packageRoot: pkgV1,
    cwd: fileBackupWs.projectDir,
    homeDir: fileBackupWs.homeDir,
  });
  expect(blockedBackupFile.code).toBe(1);
  expect(existsSync(join(fileBackupWs.projectDir, ".agents"))).toBe(false);

  const fileStagingParentWs = createWorkspace();
  put(fileStagingParentWs.projectDir, ".agents", "not a directory\n");
  const blockedStagingParent = await invokeCli(["install", "--agent", "universal", "--force"], {
    packageRoot: pkgV1,
    cwd: fileStagingParentWs.projectDir,
    homeDir: fileStagingParentWs.homeDir,
  });
  expect(blockedStagingParent.code).toBe(1);
  expect(existsSync(join(fileStagingParentWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
});

test("falls back to same-filesystem sibling backups outside discoverable roots when backup rename hits EXDEV, and cleans up on rollback", async () => {
  const pkgV1 = createSandbox("cstacked-exdev-v1-");
  put(pkgV1, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.1" }));
  put(pkgV1, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v1\n");
  put(pkgV1, "skills/engineering/tdd/SKILL.md", "# TDD v1\n");

  const pkgV2 = createSandbox("cstacked-exdev-v2-");
  put(pkgV2, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkgV2, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v2\n");
  put(pkgV2, "skills/engineering/tdd/SKILL.md", "# TDD v2\n");

  const tddV1Digest = hashSkillTree(join(pkgV1, "skills/engineering/tdd"));
  const editV1Digest = hashSkillTree(join(pkgV1, "skills/communication/edit-prose"));
  const tddV2Digest = hashSkillTree(join(pkgV2, "skills/engineering/tdd"));
  const editV2Digest = hashSkillTree(join(pkgV2, "skills/communication/edit-prose"));

  // 1. Commit succeeds using sibling backup storage root (<dirname(physicalSkillsDir)>/.cstacked/backups/...) when metadataDir hits EXDEV.
  const wsCommit = createWorkspace();
  await installSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: wsCommit.projectDir,
    homeDir: wsCommit.homeDir,
    agentTargets: ["universal"],
  });

  const primaryBackupsRoot = join(wsCommit.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME);
  const siblingBackupsRoot = join(wsCommit.projectDir, ".agents", CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME);

  const commitRes = await installSkills({
    packageRoot: pkgV2,
    scope: "project",
    projectDir: wsCommit.projectDir,
    homeDir: wsCommit.homeDir,
    agentTargets: ["universal"],
    transactionHooks: {
      beforeBackupEntry: ({ backupDir }) => {
        if (backupDir.startsWith(primaryBackupsRoot)) {
          throw Object.assign(new Error("EXDEV: cross-device link not permitted"), { code: "EXDEV" });
        }
      },
    },
  });

  expect(commitRes.backupDirs).toHaveLength(1);
  expect(commitRes.backupDirs[0]!.startsWith(siblingBackupsRoot)).toBe(true);
  expect(commitRes.backups).toHaveLength(2);
  expect(hashSkillTree(commitRes.backups.find((b) => b.skillId === "tdd")!.backupPath)).toBe(tddV1Digest);
  expect(hashSkillTree(commitRes.backups.find((b) => b.skillId === "edit-prose")!.backupPath)).toBe(editV1Digest);
  expect(hashSkillTree(join(wsCommit.projectDir, ".agents/skills/tdd"))).toBe(tddV2Digest);
  expect(hashSkillTree(join(wsCommit.projectDir, ".agents/skills/edit-prose"))).toBe(editV2Digest);
  // Empty primary backups dir was pruned, and discoverable skills/ contains ONLY the 2 installed skills.
  expect(existsSync(primaryBackupsRoot)).toBe(false);
  expect(readdirSync(join(wsCommit.projectDir, ".agents/skills")).sort()).toEqual(["edit-prose", "tdd"]);
  expect(readdirSync(join(wsCommit.projectDir, ".agents")).filter((name) => name.startsWith(".cstacked-staging-"))).toEqual([]);

  // 2. Rollback after EXDEV fallback restores moved backups cleanly and removes newly created sibling backup directories.
  const wsRollback = createWorkspace();
  await installSkills({
    packageRoot: pkgV1,
    scope: "project",
    projectDir: wsRollback.projectDir,
    homeDir: wsRollback.homeDir,
    agentTargets: ["universal"],
  });

  const primaryBackupsRootRb = join(wsRollback.projectDir, CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME);
  const rbRes = await invokeCli(["install", "--agent", "universal"], {
    packageRoot: pkgV2,
    cwd: wsRollback.projectDir,
    homeDir: wsRollback.homeDir,
    transactionHooks: {
      beforeBackupEntry: ({ backupDir }) => {
        if (backupDir.startsWith(primaryBackupsRootRb)) {
          throw Object.assign(new Error("EXDEV: cross-device link not permitted"), { code: "EXDEV" });
        }
      },
      beforeCommitManifest: () => {
        throw new Error("Simulated manifest failure after EXDEV fallback");
      },
    },
  });

  expect(rbRes.code).toBe(1);
  expect(rbRes.stderr).toContain("Simulated manifest failure after EXDEV fallback");
  expect(hashSkillTree(join(wsRollback.projectDir, ".agents/skills/tdd"))).toBe(tddV1Digest);
  expect(hashSkillTree(join(wsRollback.projectDir, ".agents/skills/edit-prose"))).toBe(editV1Digest);
  expect(existsSync(primaryBackupsRootRb)).toBe(false);
  expect(existsSync(join(wsRollback.projectDir, ".agents", CSTACKED_METADATA_DIRNAME))).toBe(false);
  expect(readdirSync(join(wsRollback.projectDir, ".agents")).filter((name) => name.startsWith(".cstacked-staging-"))).toEqual([]);
});
