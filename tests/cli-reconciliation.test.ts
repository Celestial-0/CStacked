import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { hashSkillTree } from "../cli/core/inventory/index.ts";
import {
  inspectStatus,
  installSkills,
  type InstallationManifest,
} from "../cli/index.ts";
import { runCli, type CliOptions } from "../cli/cli.ts";

// Schema v1 storage paths are observable contracts, independent of engine constants.
const CSTACKED_METADATA_DIRNAME = ".cstacked";
const INSTALLATION_MANIFEST_FILENAME = "installation-manifest.json";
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

function createSandbox(prefix = "cstacked-reconcile-"): string {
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
    stdout: (chunk) => {
      stdout += chunk;
    },
    stderr: (chunk) => {
      stderr += chunk;
    },
  });

  return { code, stdout, stderr, projectDir, homeDir };
}

test("clean managed placements with older Installation baselines upgrade automatically without --force", async () => {
  const pkgV1 = createSandbox("cstacked-pkg-v1-");
  put(pkgV1, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.1" }));
  put(pkgV1, "skills/engineering/tdd/SKILL.md", "# TDD v1\n");
  put(pkgV1, "skills/engineering/tdd/references/old-guide.md", "obsolete v1 guide\n");
  put(pkgV1, "skills/communication/edit-prose/SKILL.md", "# Edit Prose unchanged\n");
  put(pkgV1, "skills/focused-response/SKILL.md", "# Focused Response v1\n");

  const pkgV2 = createSandbox("cstacked-pkg-v2-");
  put(pkgV2, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkgV2, "skills/engineering/tdd/SKILL.md", "# TDD v2\n");
  put(pkgV2, "skills/engineering/tdd/references/new-guide.md", "fresh v2 guide\n");
  put(pkgV2, "skills/communication/edit-prose/SKILL.md", "# Edit Prose unchanged\n");
  put(pkgV2, "skills/focused-response/SKILL.md", "# Focused Response v2\n");

  const workspace = createWorkspace();

  // Install all v1 skills for codex.
  const installV1 = await invokeCli(["install", "--agent", "codex"], {
    packageRoot: pkgV1,
    cwd: workspace.projectDir,
    homeDir: workspace.homeDir,
  });
  expect(installV1.code).toBe(0);

  const tddV2Digest = hashSkillTree(join(pkgV2, "skills/engineering/tdd"));
  const editDigest = hashSkillTree(join(pkgV2, "skills/communication/edit-prose"));
  const focusedV1Digest = hashSkillTree(join(pkgV1, "skills/focused-response"));

  // Upgrade only tdd and edit-prose from v2 WITHOUT --force (leaving focused-response unselected).
  const upgradeV2 = await invokeCli(["install", "--agent", "cursor", "--skill", "tdd,edit-prose"], {
    packageRoot: pkgV2,
    cwd: workspace.projectDir,
    homeDir: workspace.homeDir,
  });
  expect(upgradeV2.code).toBe(0);
  expect(upgradeV2.stderr).toBe("");
  expect(upgradeV2.stdout).toContain("1 upgraded");
  expect(upgradeV2.stdout).toContain("1 unchanged");

  // Upgraded skill must have new v2 files and must NOT retain deleted v1 files.
  const tddDest = join(workspace.projectDir, ".agents", "skills", "tdd");
  expect(existsSync(join(tddDest, "references", "old-guide.md"))).toBe(false);
  expect(readFileSync(join(tddDest, "references", "new-guide.md"), "utf8")).toBe("fresh v2 guide\n");
  expect(hashSkillTree(tddDest)).toBe(tddV2Digest);

  // Manifest records updated baseline/version/associations for selected skills and preserves unselected skill.
  const manifest = readManifest(workspace.projectDir);
  expect(manifest.placements).toHaveLength(3);

  const tddEntry = manifest.placements.find((p) => p.skillId === "tdd");
  expect(tddEntry?.baselineDigest).toBe(tddV2Digest);
  expect(tddEntry?.packageVersion).toBe("0.0.2");
  expect(tddEntry?.agentTargets).toEqual(["codex", "cursor"]);

  const editEntry = manifest.placements.find((p) => p.skillId === "edit-prose");
  expect(editEntry?.baselineDigest).toBe(editDigest);
  expect(editEntry?.packageVersion).toBe("0.0.2");
  expect(editEntry?.agentTargets).toEqual(["codex", "cursor"]);

  const focusedEntry = manifest.placements.find((p) => p.skillId === "focused-response");
  expect(focusedEntry?.baselineDigest).toBe(focusedV1Digest);
  expect(focusedEntry?.packageVersion).toBe("0.0.1");
  expect(focusedEntry?.agentTargets).toEqual(["codex"]);
});

test("direct-GitHub adoption adopts exact complete-tree matches without --force while preserving upstream lockfiles byte-for-byte", async () => {
  const pkg = createSandbox("cstacked-adopt-pkg-");
  put(pkg, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkg, "skills/engineering/tdd/SKILL.md", "# TDD\n");
  put(pkg, "skills/engineering/tdd/references/testing.md", "testing ref\n");
  put(pkg, "skills/focused-response/SKILL.md", "# Focused\n");

  const tddDigest = hashSkillTree(join(pkg, "skills/engineering/tdd"));
  const focusedDigest = hashSkillTree(join(pkg, "skills/focused-response"));

  // 1. Project scope: pre-existing direct-GitHub install + skills-lock.json.
  const projectWs = createWorkspace();
  const projectLockBytes = Buffer.from('{\n  "version": 1,\n  "skills": { "tdd": { "source": "Celestial-0/CStacked" } }\n}\n');
  put(projectWs.projectDir, "skills-lock.json", projectLockBytes);
  put(projectWs.projectDir, ".agents/skills/tdd/SKILL.md", "# TDD\n");
  put(projectWs.projectDir, ".agents/skills/tdd/references/testing.md", "testing ref\n");

  const adoptProject = await invokeCli(["install", "--agent", "codex,cursor", "--skill", "tdd,focused-response"], {
    packageRoot: pkg,
    cwd: projectWs.projectDir,
    homeDir: projectWs.homeDir,
  });
  expect(adoptProject.code).toBe(0);
  expect(adoptProject.stderr).toBe("");
  expect(adoptProject.stdout).toContain("1 adopted");
  expect(adoptProject.stdout).toContain("1 installed");

  // Upstream project lockfile must remain byte-for-byte identical.
  expect(readFileSync(join(projectWs.projectDir, "skills-lock.json"))).toEqual(projectLockBytes);

  const projectManifest = readManifest(projectWs.projectDir);
  expect(projectManifest.placements).toHaveLength(2);
  const adoptedTdd = projectManifest.placements.find((p) => p.skillId === "tdd");
  expect(adoptedTdd?.baselineDigest).toBe(tddDigest);
  expect(adoptedTdd?.agentTargets).toEqual(["codex", "cursor"]);
  expect(adoptedTdd?.packageVersion).toBe("0.0.2");
  expect(projectManifest.placements.find((p) => p.skillId === "focused-response")?.baselineDigest).toBe(focusedDigest);

  // 2. Global scope: pre-existing direct-GitHub install + ~/.agents/.skill-lock.json.
  const globalWs = createWorkspace();
  const globalLockBytes = Buffer.from('{\n  "version": 3,\n  "skills": { "tdd": { "source": "Celestial-0/CStacked" } }\n}\n');
  put(globalWs.homeDir, ".agents/.skill-lock.json", globalLockBytes);
  put(globalWs.homeDir, ".agents/skills/tdd/SKILL.md", "# TDD\n");
  put(globalWs.homeDir, ".agents/skills/tdd/references/testing.md", "testing ref\n");

  const adoptGlobal = await invokeCli(["install", "--global", "--agent", "universal", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: globalWs.projectDir,
    homeDir: globalWs.homeDir,
  });
  expect(adoptGlobal.code).toBe(0);
  expect(adoptGlobal.stderr).toBe("");
  expect(adoptGlobal.stdout).toContain("1 adopted");
  expect(readFileSync(join(globalWs.homeDir, ".agents", ".skill-lock.json"))).toEqual(globalLockBytes);
  expect(readManifest(globalWs.homeDir).placements.find((p) => p.skillId === "tdd")?.baselineDigest).toBe(tddDigest);
});

test("adoption rejects extra files or extra empty directories, and an existing manifest mismatch stays protected even if disk matches the incoming bundle", async () => {
  const pkgV1 = createSandbox("cstacked-mismatch-v1-");
  put(pkgV1, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.1" }));
  put(pkgV1, "skills/engineering/tdd/SKILL.md", "# TDD v1\n");
  put(pkgV1, "skills/focused-response/SKILL.md", "# Focused v1\n");

  const pkgV2 = createSandbox("cstacked-mismatch-v2-");
  put(pkgV2, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkgV2, "skills/engineering/tdd/SKILL.md", "# TDD v2\n");
  put(pkgV2, "skills/focused-response/SKILL.md", "# Focused v2\n");

  // 1. Unmanaged placement with an extra file cannot be adopted without --force.
  const extraFileWs = createWorkspace();
  const lockBytes = Buffer.from('{"version":1}\n');
  put(extraFileWs.projectDir, "skills-lock.json", lockBytes);
  put(extraFileWs.projectDir, ".agents/skills/tdd/SKILL.md", "# TDD v2\n");
  put(extraFileWs.projectDir, ".agents/skills/tdd/notes.md", "my local notes\n");

  const extraFileRes = await invokeCli(["install", "--agent", "universal", "--skill", "tdd,focused-response"], {
    packageRoot: pkgV2,
    cwd: extraFileWs.projectDir,
    homeDir: extraFileWs.homeDir,
  });
  expect(extraFileRes.code).toBe(1);
  expect(existsSync(join(extraFileWs.projectDir, ".agents/skills/focused-response"))).toBe(false);
  expect(existsSync(join(extraFileWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
  expect(readFileSync(join(extraFileWs.projectDir, ".agents/skills/tdd/notes.md"), "utf8")).toBe("my local notes\n");
  expect(readFileSync(join(extraFileWs.projectDir, "skills-lock.json"))).toEqual(lockBytes);

  // 2. Unmanaged placement with an extra empty directory cannot be adopted without --force.
  const extraDirWs = createWorkspace();
  put(extraDirWs.projectDir, ".agents/skills/tdd/SKILL.md", "# TDD v2\n");
  mkdirSync(join(extraDirWs.projectDir, ".agents/skills/tdd/extra-empty"), { recursive: true });

  const extraDirRes = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    packageRoot: pkgV2,
    cwd: extraDirWs.projectDir,
    homeDir: extraDirWs.homeDir,
  });
  expect(extraDirRes.code).toBe(1);
  expect(existsSync(join(extraDirWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 3. Existing manifest entry with v1 baseline whose disk content was externally changed to match v2 stays protected!
  const mismatchWs = createWorkspace();
  const initialV1 = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    packageRoot: pkgV1,
    cwd: mismatchWs.projectDir,
    homeDir: mismatchWs.homeDir,
  });
  expect(initialV1.code).toBe(0);
  const v1Baseline = readManifest(mismatchWs.projectDir).placements[0]!.baselineDigest;

  // Externally overwrite SKILL.md on disk so it now matches pkgV2 byte-for-byte.
  put(mismatchWs.projectDir, ".agents/skills/tdd/SKILL.md", "# TDD v2\n");
  expect(hashSkillTree(join(mismatchWs.projectDir, ".agents/skills/tdd"))).toBe(
    hashSkillTree(join(pkgV2, "skills/engineering/tdd")),
  );

  const blockedWithoutForce = await invokeCli(["install", "--yes", "--skill", "tdd,focused-response"], {
    packageRoot: pkgV2,
    cwd: mismatchWs.projectDir,
    homeDir: mismatchWs.homeDir,
  });
  expect(blockedWithoutForce.code).toBe(1);
  expect(blockedWithoutForce.stderr).toContain("edited");
  expect(existsSync(join(mismatchWs.projectDir, ".agents/skills/focused-response"))).toBe(false);
  expect(readManifest(mismatchWs.projectDir).placements[0]?.baselineDigest).toBe(v1Baseline);
  expect(readManifest(mismatchWs.projectDir).placements[0]?.packageVersion).toBe("0.0.1");

  // Authorizing replacement via --force updates the manifest baseline & version to v2.
  const authorizedMismatch = await invokeCli(["install", "--yes", "--force", "--skill", "tdd"], {
    packageRoot: pkgV2,
    cwd: mismatchWs.projectDir,
    homeDir: mismatchWs.homeDir,
  });
  expect(authorizedMismatch.code).toBe(0);
  expect(authorizedMismatch.stdout).toContain("1 replaced");
  expect(readManifest(mismatchWs.projectDir).placements[0]?.baselineDigest).toBe(
    hashSkillTree(join(pkgV2, "skills/engineering/tdd")),
  );
  expect(readManifest(mismatchWs.projectDir).placements[0]?.packageVersion).toBe("0.0.2");

  // 4. Case-mismatched entrypoint (skill.md instead of SKILL.md) must NOT be falsely adopted even on case-insensitive OSes.
  const caseWs = createWorkspace();
  put(caseWs.projectDir, ".agents/skills/tdd/skill.md", "# TDD v2\n");
  const caseRes = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    packageRoot: pkgV2,
    cwd: caseWs.projectDir,
    homeDir: caseWs.homeDir,
  });
  expect(caseRes.code).toBe(1);
  expect(caseRes.stderr).toContain("unknown");
  expect(existsSync(join(caseWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
});

test("protected replacement stops before any write unless explicitly confirmed interactively or authorized via --force, and --yes never authorizes replacement", async () => {
  const pkg = createSandbox("cstacked-protect-pkg-");
  put(pkg, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkg, "skills/engineering/tdd/SKILL.md", "# Bundled TDD\n");
  put(pkg, "skills/focused-response/SKILL.md", "# Bundled Focused\n");

  const tddDigest = hashSkillTree(join(pkg, "skills/engineering/tdd"));
  const focusedDigest = hashSkillTree(join(pkg, "skills/focused-response"));

  // Help mentions --force.
  const helpRes = await invokeCli(["install", "--help"], { packageRoot: pkg });
  expect(helpRes.code).toBe(0);
  expect(helpRes.stdout).toContain("--force");

  // Prepare workspace with an edited managed skill (tdd) and a missing skill (focused-response).
  const editedWs = createWorkspace();
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: editedWs.projectDir,
        homeDir: editedWs.homeDir,
      })
    ).code,
  ).toBe(0);
  put(editedWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Locally Edited TDD\n");

  // 1. --yes in non-interactive mode fails safe without writing sibling missing skill.
  const yesNonInteractive = await invokeCli(["install", "--yes", "--skill", "tdd,focused-response"], {
    packageRoot: pkg,
    cwd: editedWs.projectDir,
    homeDir: editedWs.homeDir,
    isInteractive: false,
  });
  expect(yesNonInteractive.code).toBe(1);
  expect(yesNonInteractive.stderr).toContain("--force");
  expect(readFileSync(join(editedWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# Locally Edited TDD\n");
  expect(existsSync(join(editedWs.projectDir, ".agents/skills/focused-response"))).toBe(false);

  // 2. --yes in interactive mode accepts ordinary prompts without authorizing or prompting for protected replacement.
  let promptCallsWithYes = 0;
  const yesInteractive = await invokeCli(["install", "--yes", "--skill", "tdd,focused-response"], {
    packageRoot: pkg,
    cwd: editedWs.projectDir,
    homeDir: editedWs.homeDir,
    isInteractive: true,
    promptLine: async () => {
      promptCallsWithYes += 1;
      return "y";
    },
  });
  expect(yesInteractive.code).toBe(1);
  expect(promptCallsWithYes).toBe(0);
  expect(readFileSync(join(editedWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# Locally Edited TDD\n");
  expect(existsSync(join(editedWs.projectDir, ".agents/skills/focused-response"))).toBe(false);

  // 3. Interactive decline (empty Enter default No, "n", or null cancel) aborts with zero writes.
  for (const answer of ["", "n", "no", null] as const) {
    const res = await invokeCli(["install", "--agent", "universal", "--skill", "tdd,focused-response"], {
      packageRoot: pkg,
      cwd: editedWs.projectDir,
      homeDir: editedWs.homeDir,
      isInteractive: true,
      promptLine: async () => answer,
    });
    expect(res.code).toBe(1);
    expect(readFileSync(join(editedWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# Locally Edited TDD\n");
    expect(existsSync(join(editedWs.projectDir, ".agents/skills/focused-response"))).toBe(false);
  }

  // 4. Interactive confirmation ("yes") replaces the edited skill and installs missing sibling skill.
  let promptQuestion = "";
  const interactiveConfirm = await invokeCli(["install", "--agent", "universal", "--skill", "tdd,focused-response"], {
    packageRoot: pkg,
    cwd: editedWs.projectDir,
    homeDir: editedWs.homeDir,
    isInteractive: true,
    promptLine: async (question) => {
      promptQuestion = question;
      return "yes";
    },
  });
  expect(interactiveConfirm.code).toBe(0);
  expect(interactiveConfirm.stderr).toBe("");
  expect(promptQuestion.toLowerCase()).toContain("replace");
  expect(interactiveConfirm.stdout).toContain("1 replaced");
  expect(interactiveConfirm.stdout).toContain("1 installed");
  expect(hashSkillTree(join(editedWs.projectDir, ".agents/skills/tdd"))).toBe(tddDigest);
  expect(hashSkillTree(join(editedWs.projectDir, ".agents/skills/focused-response"))).toBe(focusedDigest);

  // 5. --force replaces unknown content, regular leaf file, internal symlink, and leaf symlink/junction without touching link targets.
  const forceWs = createWorkspace();
  const outsideTarget = createSandbox("cstacked-leaf-referent-");
  put(outsideTarget, "SKILL.md", "# Precious External Skill\n");
  put(outsideTarget, "keep.txt", "never touch\n");

  const skillsDir = join(forceWs.projectDir, ".agents", "skills");
  mkdirSync(skillsDir, { recursive: true });
  // Leaf symlink/junction for tdd.
  symlinkSync(outsideTarget, join(skillsDir, "tdd"), process.platform === "win32" ? "junction" : "dir");
  // Leaf regular file for focused-response.
  writeFileSync(join(skillsDir, "focused-response"), "not a directory\n");

  // Without --force, both are unknown & protected.
  const leafBlocked = await invokeCli(["install", "--agent", "universal"], {
    packageRoot: pkg,
    cwd: forceWs.projectDir,
    homeDir: forceWs.homeDir,
  });
  expect(leafBlocked.code).toBe(1);
  expect(lstatSync(join(skillsDir, "tdd")).isSymbolicLink()).toBe(true);
  expect(lstatSync(join(skillsDir, "focused-response")).isFile()).toBe(true);

  // With --force (and --yes), both are replaced cleanly without touching outsideTarget!
  const leafForced = await invokeCli(["install", "--yes", "--force"], {
    packageRoot: pkg,
    cwd: forceWs.projectDir,
    homeDir: forceWs.homeDir,
  });
  expect(leafForced.code).toBe(0);
  expect(leafForced.stdout).toContain("2 replaced");
  expect(lstatSync(join(skillsDir, "tdd")).isSymbolicLink()).toBe(false);
  expect(lstatSync(join(skillsDir, "tdd")).isDirectory()).toBe(true);
  expect(hashSkillTree(join(skillsDir, "tdd"))).toBe(tddDigest);
  expect(hashSkillTree(join(skillsDir, "focused-response"))).toBe(focusedDigest);
  // Referent of the replaced leaf link must remain completely intact!
  expect(readFileSync(join(outsideTarget, "keep.txt"), "utf8")).toBe("never touch\n");
  expect(readFileSync(join(outsideTarget, "SKILL.md"), "utf8")).toBe("# Precious External Skill\n");

  // 6. Managed skill with an added internal symlink is classified as edited (protected), replaceable with -f without touching link target.
  const innerRef = createSandbox("cstacked-inner-referent-");
  put(innerRef, "safe.txt", "still safe\n");
  symlinkSync(innerRef, join(skillsDir, "tdd", "linked-sub"), process.platform === "win32" ? "junction" : "dir");

  const innerBlocked = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: forceWs.projectDir,
    homeDir: forceWs.homeDir,
  });
  expect(innerBlocked.code).toBe(1);
  expect(innerBlocked.stderr).toContain("edited");

  const innerForced = await invokeCli(["install", "--agent", "universal", "--skill", "tdd", "-f"], {
    packageRoot: pkg,
    cwd: forceWs.projectDir,
    homeDir: forceWs.homeDir,
  });
  expect(innerForced.code).toBe(0);
  expect(hashSkillTree(join(skillsDir, "tdd"))).toBe(tddDigest);
  expect(readFileSync(join(innerRef, "safe.txt"), "utf8")).toBe("still safe\n");

  // 7. Broken (dangling) leaf symlink/junction is classified as unknown (protected) and replaced cleanly with --force.
  const danglingWs = createWorkspace();
  const danglingSkillsDir = join(danglingWs.projectDir, ".agents", "skills");
  mkdirSync(danglingSkillsDir, { recursive: true });
  const missingTarget = join(createSandbox("cstacked-dangling-"), "does-not-exist");
  symlinkSync(missingTarget, join(danglingSkillsDir, "tdd"), process.platform === "win32" ? "junction" : "dir");

  const danglingBlocked = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: danglingWs.projectDir,
    homeDir: danglingWs.homeDir,
  });
  expect(danglingBlocked.code).toBe(1);
  expect(danglingBlocked.stderr).toContain("unknown");
  expect(lstatSync(join(danglingSkillsDir, "tdd")).isSymbolicLink()).toBe(true);

  const danglingForced = await invokeCli(["install", "--agent", "universal", "--skill", "tdd", "--force"], {
    packageRoot: pkg,
    cwd: danglingWs.projectDir,
    homeDir: danglingWs.homeDir,
  });
  expect(danglingForced.code).toBe(0);
  expect(lstatSync(join(danglingSkillsDir, "tdd")).isSymbolicLink()).toBe(false);
  expect(hashSkillTree(join(danglingSkillsDir, "tdd"))).toBe(tddDigest);
});

test("observation and topology errors (symlink/junction ancestors, non-directory ancestors, malformed manifests, unreadable paths) abort preflight and cannot be bypassed by --force or --yes", async () => {
  const pkg = createSandbox("cstacked-errors-pkg-");
  put(pkg, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkg, "skills/engineering/tdd/SKILL.md", "# TDD\n");
  put(pkg, "skills/focused-response/SKILL.md", "# Focused\n");

  // 1. Symlink/junction at project .agents ancestor -> rejected even with --force --yes.
  const outsideAgents = createSandbox("cstacked-outside-agents-");
  const agentsLinkWs = createWorkspace();
  linkDir(outsideAgents, join(agentsLinkWs.projectDir, ".agents"));

  const agentsLinkRes = await invokeCli(["install", "--agent", "universal", "--force", "--yes"], {
    packageRoot: pkg,
    cwd: agentsLinkWs.projectDir,
    homeDir: agentsLinkWs.homeDir,
  });
  expect(agentsLinkRes.code).toBe(1);
  expect(agentsLinkRes.stderr.toLowerCase()).toContain("symlink");
  expect(existsSync(join(outsideAgents, "skills"))).toBe(false);
  expect(existsSync(join(agentsLinkWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 2. Symlink/junction at .agents/skills ancestor -> rejected even with --force --yes.
  const outsideSkills = createSandbox("cstacked-outside-skills-");
  const skillsLinkWs = createWorkspace();
  linkDir(outsideSkills, join(skillsLinkWs.projectDir, ".agents", "skills"));

  const skillsLinkRes = await invokeCli(["install", "--agent", "universal,claude-code", "--force", "--yes"], {
    packageRoot: pkg,
    cwd: skillsLinkWs.projectDir,
    homeDir: skillsLinkWs.homeDir,
  });
  expect(skillsLinkRes.code).toBe(1);
  expect(skillsLinkRes.stderr.toLowerCase()).toContain("symlink");
  expect(existsSync(join(outsideSkills, "tdd"))).toBe(false);
  expect(existsSync(join(skillsLinkWs.projectDir, ".claude"))).toBe(false);

  // 3. Symlink/junction aliasing .claude/skills -> .agents/skills -> rejected even though both resolve to same realpath!
  const aliasLinkWs = createWorkspace();
  mkdirSync(join(aliasLinkWs.projectDir, ".agents", "skills"), { recursive: true });
  linkDir(join(aliasLinkWs.projectDir, ".agents", "skills"), join(aliasLinkWs.projectDir, ".claude", "skills"));

  const aliasLinkRes = await invokeCli(["install", "--agent", "universal,claude-code", "--force", "--yes"], {
    packageRoot: pkg,
    cwd: aliasLinkWs.projectDir,
    homeDir: aliasLinkWs.homeDir,
  });
  expect(aliasLinkRes.code).toBe(1);
  expect(aliasLinkRes.stderr.toLowerCase()).toContain("symlink");
  expect(existsSync(join(aliasLinkWs.projectDir, ".agents", "skills", "tdd"))).toBe(false);

  // 4. Symlink/junction at .cstacked metadata directory -> rejected even with --force --yes.
  const outsideMeta = createSandbox("cstacked-outside-meta-");
  const metaLinkWs = createWorkspace();
  linkDir(outsideMeta, join(metaLinkWs.projectDir, CSTACKED_METADATA_DIRNAME));

  const metaLinkRes = await invokeCli(["install", "--agent", "universal", "--force", "--yes"], {
    packageRoot: pkg,
    cwd: metaLinkWs.projectDir,
    homeDir: metaLinkWs.homeDir,
  });
  expect(metaLinkRes.code).toBe(1);
  expect(metaLinkRes.stderr.toLowerCase()).toContain("symlink");
  expect(existsSync(join(metaLinkWs.projectDir, ".agents"))).toBe(false);
  expect(existsSync(join(outsideMeta, INSTALLATION_MANIFEST_FILENAME))).toBe(false);

  // 5. Global CLAUDE_CONFIG_DIR symlink/junction ancestor -> rejected even with --force --yes.
  const outsideClaude = createSandbox("cstacked-outside-claude-");
  const claudeEnvWs = createWorkspace();
  const linkedClaudeConfig = join(claudeEnvWs.root, "linked-claude-config");
  linkDir(outsideClaude, linkedClaudeConfig);

  const claudeEnvRes = await invokeCli(["install", "--global", "--agent", "claude-code", "--force", "--yes"], {
    packageRoot: pkg,
    cwd: claudeEnvWs.projectDir,
    homeDir: claudeEnvWs.homeDir,
    env: { CLAUDE_CONFIG_DIR: linkedClaudeConfig },
  });
  expect(claudeEnvRes.code).toBe(1);
  expect(claudeEnvRes.stderr.toLowerCase()).toContain("symlink");
  expect(existsSync(join(outsideClaude, "skills"))).toBe(false);

  // 6. Custom --dir symlinked parent AND custom --dir itself as symlink/junction -> rejected even with --force --yes.
  const outsideCustom = createSandbox("cstacked-outside-custom-");
  const customWs = createWorkspace();
  const linkedParent = join(customWs.root, "linked-custom-parent");
  linkDir(outsideCustom, linkedParent);

  const customParentRes = await invokeCli(["install", "--dir", join(linkedParent, "my-skills"), "--force", "--yes"], {
    packageRoot: pkg,
    cwd: customWs.projectDir,
    homeDir: customWs.homeDir,
  });
  expect(customParentRes.code).toBe(1);
  expect(customParentRes.stderr.toLowerCase()).toContain("symlink");
  expect(existsSync(join(outsideCustom, "my-skills"))).toBe(false);

  const customDirectRes = await invokeCli(["install", "--dir", linkedParent, "--force", "--yes"], {
    packageRoot: pkg,
    cwd: customWs.projectDir,
    homeDir: customWs.homeDir,
  });
  expect(customDirectRes.code).toBe(1);
  expect(customDirectRes.stderr.toLowerCase()).toContain("symlink");
  expect(existsSync(join(outsideCustom, "tdd"))).toBe(false);

  // 7. Non-directory ancestor (.agents is a regular file) -> rejected even with --force --yes.
  const fileAncestorWs = createWorkspace();
  put(fileAncestorWs.projectDir, ".agents", "not a directory\n");

  const fileAncestorRes = await invokeCli(["install", "--agent", "universal", "--force", "--yes"], {
    packageRoot: pkg,
    cwd: fileAncestorWs.projectDir,
    homeDir: fileAncestorWs.homeDir,
  });
  expect(fileAncestorRes.code).toBe(1);
  expect(readFileSync(join(fileAncestorWs.projectDir, ".agents"), "utf8")).toBe("not a directory\n");
  expect(existsSync(join(fileAncestorWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 8. Malformed Installation manifest -> rejected even with --force --yes and never prompts.
  const malformedWs = createWorkspace();
  put(malformedWs.projectDir, `${CSTACKED_METADATA_DIRNAME}/${INSTALLATION_MANIFEST_FILENAME}`, "{ not valid json");
  let prompted = false;
  const malformedRes = await invokeCli(["install", "--agent", "universal", "--force"], {
    packageRoot: pkg,
    cwd: malformedWs.projectDir,
    homeDir: malformedWs.homeDir,
    isInteractive: true,
    promptLine: async () => {
      prompted = true;
      return "y";
    },
  });
  expect(malformedRes.code).toBe(1);
  expect(prompted).toBe(false);
  expect(existsSync(join(malformedWs.projectDir, ".agents"))).toBe(false);

  // 9. Unreadable destination file AND unreadable ancestor directory -> rejected even with --force --yes.
  const unreadableFileWs = createWorkspace();
  const secretPath = join(unreadableFileWs.projectDir, ".agents", "skills", "tdd", "SKILL.md");
  put(unreadableFileWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Unreadable TDD\n");
  if (denyReadPermission(secretPath, false)) {
    const unreadableFileRes = await invokeCli(["install", "--agent", "universal", "--force", "--yes"], {
      packageRoot: pkg,
      cwd: unreadableFileWs.projectDir,
      homeDir: unreadableFileWs.homeDir,
    });
    expect(unreadableFileRes.code).toBe(1);
    expect(existsSync(join(unreadableFileWs.projectDir, ".agents", "skills", "focused-response"))).toBe(false);
    expect(existsSync(join(unreadableFileWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
  }

  const unreadableDirWs = createWorkspace();
  const lockedSkillsDir = join(unreadableDirWs.projectDir, ".agents", "skills");
  mkdirSync(lockedSkillsDir, { recursive: true });
  if (denyReadPermission(lockedSkillsDir, true)) {
    const unreadableDirRes = await invokeCli(["install", "--agent", "universal", "--force", "--yes"], {
      packageRoot: pkg,
      cwd: unreadableDirWs.projectDir,
      homeDir: unreadableDirWs.homeDir,
    });
    expect(unreadableDirRes.code).toBe(1);
    expect(existsSync(join(unreadableDirWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
  }

  // 10. Broken (dangling) ancestor symlink/junction at .agents -> rejected even with --force --yes.
  const brokenAncestorWs = createWorkspace();
  const nonexistentAnchorTarget = join(createSandbox("cstacked-dangling-anc-"), "missing-dir");
  linkDir(nonexistentAnchorTarget, join(brokenAncestorWs.projectDir, ".agents"));
  const brokenAncestorRes = await invokeCli(["install", "--agent", "universal", "--force", "--yes"], {
    packageRoot: pkg,
    cwd: brokenAncestorWs.projectDir,
    homeDir: brokenAncestorWs.homeDir,
  });
  expect(brokenAncestorRes.code).toBe(1);
  expect(brokenAncestorRes.stderr.toLowerCase()).toContain("symlink");
  expect(existsSync(join(brokenAncestorWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 11. Regular file at .cstacked metadata directory -> rejected even with --force --yes.
  const fileMetaWs = createWorkspace();
  put(fileMetaWs.projectDir, CSTACKED_METADATA_DIRNAME, "not a directory\n");
  const fileMetaRes = await invokeCli(["install", "--agent", "universal", "--force", "--yes"], {
    packageRoot: pkg,
    cwd: fileMetaWs.projectDir,
    homeDir: fileMetaWs.homeDir,
  });
  expect(fileMetaRes.code).toBe(1);
  expect(existsSync(join(fileMetaWs.projectDir, ".agents"))).toBe(false);
  expect(readFileSync(join(fileMetaWs.projectDir, CSTACKED_METADATA_DIRNAME), "utf8")).toBe("not a directory\n");

  // 12. Unreadable destination skill directory itself AND unreadable file alongside internal symlink -> rejected even with --force --yes.
  const unreadableSkillDirWs = createWorkspace();
  put(unreadableSkillDirWs.projectDir, ".agents/skills/tdd/SKILL.md", "# TDD\n");
  const lockedSkillDir = join(unreadableSkillDirWs.projectDir, ".agents", "skills", "tdd");
  if (denyReadPermission(lockedSkillDir, true)) {
    const res = await invokeCli(["install", "--agent", "universal", "--force", "--yes"], {
      packageRoot: pkg,
      cwd: unreadableSkillDirWs.projectDir,
      homeDir: unreadableSkillDirWs.homeDir,
    });
    expect(res.code).toBe(1);
    expect(existsSync(join(unreadableSkillDirWs.projectDir, ".agents", "skills", "focused-response"))).toBe(false);
    expect(existsSync(join(unreadableSkillDirWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
  }

  const mixedLinkAndUnreadableWs = createWorkspace();
  const mixedRef = createSandbox("cstacked-mixed-ref-");
  const mixedSecret = join(mixedLinkAndUnreadableWs.projectDir, ".agents", "skills", "tdd", "SKILL.md");
  put(mixedLinkAndUnreadableWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Secret\n");
  linkDir(mixedRef, join(mixedLinkAndUnreadableWs.projectDir, ".agents", "skills", "tdd", "linked"));
  if (denyReadPermission(mixedSecret, false)) {
    const res = await invokeCli(["install", "--agent", "universal", "--force", "--yes"], {
      packageRoot: pkg,
      cwd: mixedLinkAndUnreadableWs.projectDir,
      homeDir: mixedLinkAndUnreadableWs.homeDir,
    });
    expect(res.code).toBe(1);
    expect(existsSync(join(mixedLinkAndUnreadableWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
  }
});

test("overlapping agent targets deduplicate into one Target group for prompts, decisions, writes, and reporting while preserving all logical agent target associations", async () => {
  const pkg = createSandbox("cstacked-dedup-pkg-");
  put(pkg, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkg, "skills/engineering/tdd/SKILL.md", "# Bundled TDD\n");
  put(pkg, "skills/focused-response/SKILL.md", "# Bundled Focused\n");

  const tddDigest = hashSkillTree(join(pkg, "skills/engineering/tdd"));
  const focusedDigest = hashSkillTree(join(pkg, "skills/focused-response"));

  // 1. All four universal-path agents share one Target group -> prompted ONCE, reported ONCE, all 4 preserved in manifest.
  const ws = createWorkspace();
  expect(
    (
      await invokeCli(["install", "--agent", "codex", "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: ws.projectDir,
        homeDir: ws.homeDir,
      })
    ).code,
  ).toBe(0);
  // Make tdd edited and focused-response unknown.
  put(ws.projectDir, ".agents/skills/tdd/SKILL.md", "# Edited TDD\n");
  put(ws.projectDir, ".agents/skills/focused-response/SKILL.md", "# Unknown Focused\n");

  const prompts: string[] = [];
  const res = await invokeCli(
    ["install", "--agent", "universal,codex,opencode,cursor", "--skill", "tdd,focused-response"],
    {
      packageRoot: pkg,
      cwd: ws.projectDir,
      homeDir: ws.homeDir,
      isInteractive: true,
      promptLine: async (question) => {
        prompts.push(question);
        return "y";
      },
    },
  );
  expect(res.code).toBe(0);
  expect(res.stderr).toBe("");
  expect(prompts).toHaveLength(1);
  expect(res.stdout).toContain("[codex, cursor, opencode, universal]");
  expect(res.stdout).toContain("2 replaced");
  // Exactly one Target line in report.
  expect(res.stdout.match(/^\s*Target:/gm)?.length).toBe(1);

  const manifest = readManifest(ws.projectDir);
  expect(manifest.placements).toHaveLength(2);
  for (const placement of manifest.placements) {
    expect(placement.agentTargets).toEqual(["codex", "cursor", "opencode", "universal"]);
  }
  expect(hashSkillTree(join(ws.projectDir, ".agents/skills/tdd"))).toBe(tddDigest);
  expect(hashSkillTree(join(ws.projectDir, ".agents/skills/focused-response"))).toBe(focusedDigest);

  // 2. Two distinct Target groups (codex+cursor -> .agents/skills, claude-code -> .claude/skills):
  // Approving Group 1 and declining Group 2 mutates NEITHER group!
  const multiWs = createWorkspace();
  put(multiWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Unknown Agents TDD\n");
  put(multiWs.projectDir, ".claude/skills/tdd/SKILL.md", "# Unknown Claude TDD\n");

  const multiPrompts: string[] = [];
  const partialDecline = await invokeCli(["install", "--agent", "codex,cursor,claude-code", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: multiWs.projectDir,
    homeDir: multiWs.homeDir,
    isInteractive: true,
    promptLine: async (question) => {
      multiPrompts.push(question);
      // Approve first group, decline second group.
      return multiPrompts.length === 1 ? "y" : "n";
    },
  });
  expect(partialDecline.code).toBe(1);
  expect(multiPrompts).toHaveLength(2);
  expect(readFileSync(join(multiWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# Unknown Agents TDD\n");
  expect(readFileSync(join(multiWs.projectDir, ".claude/skills/tdd/SKILL.md"), "utf8")).toBe("# Unknown Claude TDD\n");
  expect(existsSync(join(multiWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 3. Global scope where CLAUDE_CONFIG_DIR collapses claude-code onto ~/.agents -> deduplicated to 1 group!
  const globalOverlapWs = createWorkspace();
  put(globalOverlapWs.homeDir, ".agents/skills/tdd/SKILL.md", "# Unknown Global TDD\n");

  const globalPrompts: string[] = [];
  const globalOverlapRes = await invokeCli(
    ["install", "--global", "--agent", "codex,claude-code", "--skill", "tdd"],
    {
      packageRoot: pkg,
      cwd: globalOverlapWs.projectDir,
      homeDir: globalOverlapWs.homeDir,
      env: { CLAUDE_CONFIG_DIR: join(globalOverlapWs.homeDir, ".agents") },
      isInteractive: true,
      promptLine: async (question) => {
        globalPrompts.push(question);
        return "y";
      },
    },
  );
  expect(globalOverlapRes.code).toBe(0);
  expect(globalPrompts).toHaveLength(1);
  expect(globalOverlapRes.stdout.match(/^\s*Target:/gm)?.length).toBe(1);
  expect(globalOverlapRes.stdout).toContain("[claude-code, codex]");
  expect(globalOverlapRes.stdout).toContain("1 replaced");
  const globalManifest = readManifest(globalOverlapWs.homeDir);
  expect(globalManifest.placements).toHaveLength(1);
  expect(globalManifest.placements[0]?.agentTargets).toEqual(["claude-code", "codex"]);
});

test("revalidates target state immediately after interactive confirmation prompts and aborts before first write on concurrent changes", async () => {
  const pkg = createSandbox("cstacked-toctou-pkg-");
  put(pkg, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkg, "skills/engineering/tdd/SKILL.md", "# Bundled TDD\n");
  put(pkg, "skills/communication/edit-prose/SKILL.md", "# Bundled Edit Prose\n");
  put(pkg, "skills/focused-response/SKILL.md", "# Bundled Focused\n");

  // 1. Concurrent creation of a previously missing sibling skill during confirmation prompt aborts with zero writes.
  const missingRaceWs = createWorkspace();
  put(missingRaceWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Unknown TDD\n");

  const missingRace = await invokeCli(["install", "--agent", "universal", "--skill", "tdd,focused-response"], {
    packageRoot: pkg,
    cwd: missingRaceWs.projectDir,
    homeDir: missingRaceWs.homeDir,
    isInteractive: true,
    promptLine: async () => {
      put(missingRaceWs.projectDir, ".agents/skills/focused-response/SKILL.md", "# Created During Prompt\n");
      return "y";
    },
  });
  expect(missingRace.code).toBe(1);
  expect(readFileSync(join(missingRaceWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# Unknown TDD\n");
  expect(readFileSync(join(missingRaceWs.projectDir, ".agents/skills/focused-response/SKILL.md"), "utf8")).toBe(
    "# Created During Prompt\n",
  );
  expect(existsSync(join(missingRaceWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 2. Concurrent edit to a previously clean sibling skill during confirmation prompt aborts with zero writes.
  const cleanRaceWs = createWorkspace();
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "tdd,edit-prose"], {
        packageRoot: pkg,
        cwd: cleanRaceWs.projectDir,
        homeDir: cleanRaceWs.homeDir,
      })
    ).code,
  ).toBe(0);
  put(cleanRaceWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Edited TDD\n");
  const manifestBeforeCleanRace = readFileSync(
    join(cleanRaceWs.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME),
    "utf8",
  );

  const cleanRace = await invokeCli(["install", "--agent", "universal", "--skill", "tdd,edit-prose"], {
    packageRoot: pkg,
    cwd: cleanRaceWs.projectDir,
    homeDir: cleanRaceWs.homeDir,
    isInteractive: true,
    promptLine: async () => {
      put(cleanRaceWs.projectDir, ".agents/skills/edit-prose/SKILL.md", "# Edited During Prompt\n");
      return "y";
    },
  });
  expect(cleanRace.code).toBe(1);
  expect(readFileSync(join(cleanRaceWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# Edited TDD\n");
  expect(readFileSync(join(cleanRaceWs.projectDir, ".agents/skills/edit-prose/SKILL.md"), "utf8")).toBe(
    "# Edited During Prompt\n",
  );
  expect(
    readFileSync(join(cleanRaceWs.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME), "utf8"),
  ).toBe(manifestBeforeCleanRace);

  // 3. Concurrent edit to the confirmed edited skill itself during prompt aborts so newer edits are never overwritten.
  const selfRaceWs = createWorkspace();
  put(selfRaceWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Version A\n");

  const selfRace = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: selfRaceWs.projectDir,
    homeDir: selfRaceWs.homeDir,
    isInteractive: true,
    promptLine: async () => {
      put(selfRaceWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Version B Saved During Prompt\n");
      return "y";
    },
  });
  expect(selfRace.code).toBe(1);
  expect(readFileSync(join(selfRaceWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe(
    "# Version B Saved During Prompt\n",
  );
  expect(existsSync(join(selfRaceWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 4. Concurrent addition of an extra file into an adoptable sibling skill aborts with zero writes.
  const adoptRaceWs = createWorkspace();
  put(adoptRaceWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Unknown TDD\n");
  put(adoptRaceWs.projectDir, ".agents/skills/focused-response/SKILL.md", "# Bundled Focused\n");

  const adoptRace = await invokeCli(["install", "--agent", "universal", "--skill", "tdd,focused-response"], {
    packageRoot: pkg,
    cwd: adoptRaceWs.projectDir,
    homeDir: adoptRaceWs.homeDir,
    isInteractive: true,
    promptLine: async () => {
      put(adoptRaceWs.projectDir, ".agents/skills/focused-response/notes.md", "extra local note\n");
      return "y";
    },
  });
  expect(adoptRace.code).toBe(1);
  expect(readFileSync(join(adoptRaceWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# Unknown TDD\n");
  expect(existsSync(join(adoptRaceWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 5. Concurrent introduction of a symlink/junction ancestor during prompt aborts with zero writes.
  const symlinkRaceWs = createWorkspace();
  const outsideDir = createSandbox("cstacked-toctou-link-");
  put(symlinkRaceWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Unknown TDD\n");

  const symlinkRace = await invokeCli(["install", "--agent", "universal,claude-code", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: symlinkRaceWs.projectDir,
    homeDir: symlinkRaceWs.homeDir,
    isInteractive: true,
    promptLine: async () => {
      linkDir(outsideDir, join(symlinkRaceWs.projectDir, ".claude", "skills"));
      return "y";
    },
  });
  expect(symlinkRace.code).toBe(1);
  expect(symlinkRace.stderr.toLowerCase()).toContain("symlink");
  expect(readFileSync(join(symlinkRaceWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# Unknown TDD\n");
  expect(existsSync(join(outsideDir, "tdd"))).toBe(false);
  expect(existsSync(join(symlinkRaceWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);

  // 6. Concurrent modification of Installation manifest during prompt aborts with zero writes.
  const manifestRaceWs = createWorkspace();
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
        packageRoot: pkg,
        cwd: manifestRaceWs.projectDir,
        homeDir: manifestRaceWs.homeDir,
      })
    ).code,
  ).toBe(0);
  put(manifestRaceWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Edited TDD\n");

  const manifestRace = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: manifestRaceWs.projectDir,
    homeDir: manifestRaceWs.homeDir,
    isInteractive: true,
    promptLine: async () => {
      const mPath = join(manifestRaceWs.projectDir, CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME);
      const current = JSON.parse(readFileSync(mPath, "utf8")) as InstallationManifest;
      writeFileSync(mPath, `${JSON.stringify({ ...current, updatedAt: "2026-12-10T23:59:59.000Z" }, null, 2)}\n`);
      return "y";
    },
  });
  expect(manifestRace.code).toBe(1);
  expect(readFileSync(join(manifestRaceWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# Edited TDD\n");

  // 7. Multi-group confirmation TOCTOU: Group 1 mutates while waiting for Group 2 confirmation -> aborts with zero writes to either group.
  const multiGroupRaceWs = createWorkspace();
  put(multiGroupRaceWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Agents A\n");
  put(multiGroupRaceWs.projectDir, ".claude/skills/tdd/SKILL.md", "# Claude A\n");

  let multiGroupPromptCount = 0;
  const multiGroupRace = await invokeCli(["install", "--agent", "universal,claude-code", "--skill", "tdd"], {
    packageRoot: pkg,
    cwd: multiGroupRaceWs.projectDir,
    homeDir: multiGroupRaceWs.homeDir,
    isInteractive: true,
    promptLine: async () => {
      multiGroupPromptCount += 1;
      if (multiGroupPromptCount === 2) {
        put(multiGroupRaceWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Agents B Saved During Prompt 2\n");
      }
      return "y";
    },
  });
  expect(multiGroupRace.code).toBe(1);
  expect(multiGroupPromptCount).toBe(2);
  expect(readFileSync(join(multiGroupRaceWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe(
    "# Agents B Saved During Prompt 2\n",
  );
  expect(readFileSync(join(multiGroupRaceWs.projectDir, ".claude/skills/tdd/SKILL.md"), "utf8")).toBe("# Claude A\n");
  expect(existsSync(join(multiGroupRaceWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
});

test("the public engine reports adoptable trees, installs missing siblings, and rejects invalid metadata before writes", async () => {
  const pkg = createSandbox("cstacked-api-pkg-");
  put(pkg, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkg, "skills/engineering/tdd/SKILL.md", "# TDD v2\n");
  put(pkg, "skills/focused-response/SKILL.md", "# Focused v2\n");

  const ws = createWorkspace();
  put(ws.projectDir, ".agents/skills/tdd/SKILL.md", "# TDD v2\n");

  const options = {
    packageRoot: pkg,
    scope: "project" as const,
    projectDir: ws.projectDir,
    homeDir: ws.homeDir,
    agentTargets: ["codex", "cursor"] as const,
    skillIds: ["tdd", "focused-response"] as const,
  };
  const status = inspectStatus(options);
  expect(status.placements.find((p) => p.skillId === "tdd")).toMatchObject({ status: "unknown", adoptable: true });
  expect(existsSync(join(ws.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
  const installed = await installSkills(options);
  expect(installed.placements.find((p) => p.skillId === "tdd")?.action).toBe("adopted");
  expect(installed.placements.find((p) => p.skillId === "focused-response")?.action).toBe("installed");
  expect(inspectStatus(options).counts).toEqual({ clean: 2, outdated: 0, edited: 0, missing: 0, unknown: 0 });

  // Invalid manifests fail through both read-only inspection and installation.
  const malformedWs = createWorkspace();
  put(malformedWs.projectDir, `${CSTACKED_METADATA_DIRNAME}/${INSTALLATION_MANIFEST_FILENAME}`, "{ broken");
  const malformedOptions = {
    ...options,
    projectDir: malformedWs.projectDir,
    homeDir: malformedWs.homeDir,
  };
  expect(() => inspectStatus(malformedOptions)).toThrow(/malformed/i);
  await expect(installSkills(malformedOptions)).rejects.toThrow(/malformed/i);
  expect(existsSync(join(malformedWs.projectDir, ".agents"))).toBe(false);

  // Symlinked metadata is refused without following the link.
  const linkedMetaWs = createWorkspace();
  const outsideMeta = createSandbox("cstacked-api-outside-meta-");
  linkDir(outsideMeta, join(linkedMetaWs.projectDir, CSTACKED_METADATA_DIRNAME));
  const linkedOptions = {
    ...options,
    projectDir: linkedMetaWs.projectDir,
    homeDir: linkedMetaWs.homeDir,
  };
  expect(() => inspectStatus(linkedOptions)).toThrow(/symlink/i);
  await expect(installSkills(linkedOptions)).rejects.toThrow(/symlink/i);
  expect(existsSync(join(outsideMeta, INSTALLATION_MANIFEST_FILENAME))).toBe(false);
});

test("installation rejects package version drift during protected replacement confirmation before writes", async () => {
  const pkg = createSandbox("cstacked-version-drift-pkg-");
  put(pkg, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkg, "skills/engineering/tdd/SKILL.md", "# Bundled TDD\n");
  const versionDriftWs = createWorkspace();
  put(versionDriftWs.projectDir, ".agents/skills/tdd/SKILL.md", "# Local TDD\n");
  const versionDriftOpts = {
    packageRoot: pkg,
    scope: "project" as const,
    projectDir: versionDriftWs.projectDir,
    homeDir: versionDriftWs.homeDir,
    agentTargets: ["universal"] as const,
    skillIds: ["tdd"] as const,
  };
  await expect(installSkills({
    ...versionDriftOpts,
    confirmProtectedGroup: () => {
      put(pkg, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.3" }));
      return true;
    },
  })).rejects.toThrow(/package metadata changed/i);
  expect(readFileSync(join(versionDriftWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# Local TDD\n");
  expect(existsSync(join(versionDriftWs.projectDir, CSTACKED_METADATA_DIRNAME))).toBe(false);
});

test("SemVer comparison auto-upgrades older clean baselines, preserves same-version refreshes, and protects clean downgrades", async () => {
  const pkgV2 = createSandbox("cstacked-semver-v2-");
  put(pkgV2, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkgV2, "skills/engineering/tdd/SKILL.md", "# TDD v0.0.2\n");
  put(pkgV2, "skills/focused-response/SKILL.md", "# Focused Shared\n");
  put(pkgV2, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v0.0.2\n");

  const pkgV2Rebuilt = createSandbox("cstacked-semver-v2-rebuilt-");
  put(pkgV2Rebuilt, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2" }));
  put(pkgV2Rebuilt, "skills/engineering/tdd/SKILL.md", "# TDD v0.0.2 rebuilt\n");
  put(pkgV2Rebuilt, "skills/focused-response/SKILL.md", "# Focused Shared\n");
  put(pkgV2Rebuilt, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v0.0.2\n");

  const pkgV10 = createSandbox("cstacked-semver-v10-");
  put(pkgV10, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.10" }));
  put(pkgV10, "skills/engineering/tdd/SKILL.md", "# TDD v0.0.10\n");
  put(pkgV10, "skills/focused-response/SKILL.md", "# Focused Shared\n");
  put(pkgV10, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v0.0.10\n");

  const pkgPrerelease = createSandbox("cstacked-semver-pre-");
  put(pkgPrerelease, "package.json", JSON.stringify({ name: "cstacked", version: "0.0.2-alpha.1" }));
  put(pkgPrerelease, "skills/engineering/tdd/SKILL.md", "# TDD v0.0.2-alpha.1\n");
  put(pkgPrerelease, "skills/focused-response/SKILL.md", "# Focused Shared\n");
  put(pkgPrerelease, "skills/communication/edit-prose/SKILL.md", "# Edit Prose v0.0.2-alpha.1\n");

  // 1. Multi-digit SemVer upgrade (0.0.2 -> 0.0.10) auto-upgrades cleanly without --force.
  const upgradeWs = createWorkspace();
  expect(
    (
      await invokeCli(["install", "--agent", "universal", "--skill", "tdd,focused-response"], {
        packageRoot: pkgV2,
        cwd: upgradeWs.projectDir,
        homeDir: upgradeWs.homeDir,
      })
    ).code,
  ).toBe(0);

  // Same-version refresh with changed content (0.0.2 -> rebuilt 0.0.2) preserves auto-upgrade behavior.
  const sameVersionRefresh = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    packageRoot: pkgV2Rebuilt,
    cwd: upgradeWs.projectDir,
    homeDir: upgradeWs.homeDir,
  });
  expect(sameVersionRefresh.code).toBe(0);
  expect(sameVersionRefresh.stdout).toContain("1 upgraded");
  expect(readFileSync(join(upgradeWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# TDD v0.0.2 rebuilt\n");

  // Upgrade from 0.0.2 to 0.0.10 (numeric 10 > 2, NOT lexicographic "10" < "2") auto-upgrades without --force.
  const multiDigitUpgrade = await invokeCli(["install", "--agent", "universal", "--skill", "tdd,focused-response"], {
    packageRoot: pkgV10,
    cwd: upgradeWs.projectDir,
    homeDir: upgradeWs.homeDir,
  });
  expect(multiDigitUpgrade.code).toBe(0);
  expect(multiDigitUpgrade.stdout).toContain("1 upgraded");
  expect(multiDigitUpgrade.stdout).toContain("1 unchanged");
  expect(readFileSync(join(upgradeWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# TDD v0.0.10\n");
  expect(readManifest(upgradeWs.projectDir).placements.find((p) => p.skillId === "tdd")?.packageVersion).toBe("0.0.10");

  // 2. Clean downgrade (0.0.10 -> 0.0.2) with differing digest MUST be protected (never auto-replaced, never bypassed by --yes).
  const blockedNonInteractive = await invokeCli(["install", "--agent", "universal", "--skill", "tdd,edit-prose"], {
    packageRoot: pkgV2,
    cwd: upgradeWs.projectDir,
    homeDir: upgradeWs.homeDir,
    isInteractive: false,
  });
  expect(blockedNonInteractive.code).toBe(1);
  expect(blockedNonInteractive.stderr.toLowerCase()).toContain("downgrade");
  expect(readFileSync(join(upgradeWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# TDD v0.0.10\n");
  expect(existsSync(join(upgradeWs.projectDir, ".agents/skills/edit-prose"))).toBe(false);

  // --yes MUST NOT bypass downgrade protection (neither non-interactive nor interactive).
  let promptsWithYes = 0;
  const blockedWithYes = await invokeCli(["install", "--yes", "--skill", "tdd,edit-prose"], {
    packageRoot: pkgV2,
    cwd: upgradeWs.projectDir,
    homeDir: upgradeWs.homeDir,
    isInteractive: true,
    promptLine: async () => {
      promptsWithYes += 1;
      return "y";
    },
  });
  expect(blockedWithYes.code).toBe(1);
  expect(promptsWithYes).toBe(0);
  expect(readFileSync(join(upgradeWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# TDD v0.0.10\n");
  expect(existsSync(join(upgradeWs.projectDir, ".agents/skills/edit-prose"))).toBe(false);

  // Clean downgrade where skill bytes are identical (focused-response) does NOT rewrite disk or downgrade manifest version.
  const unchangedDowngrade = await invokeCli(["install", "--agent", "universal", "--skill", "focused-response"], {
    packageRoot: pkgV2,
    cwd: upgradeWs.projectDir,
    homeDir: upgradeWs.homeDir,
  });
  expect(unchangedDowngrade.code).toBe(0);
  expect(unchangedDowngrade.stdout).toContain("1 unchanged");
  expect(readManifest(upgradeWs.projectDir).placements.find((p) => p.skillId === "focused-response")?.packageVersion).toBe("0.0.10");

  // Interactive decline aborts cleanly with zero writes.
  const declineDowngrade = await invokeCli(["install", "--agent", "universal", "--skill", "tdd,edit-prose"], {
    packageRoot: pkgV2,
    cwd: upgradeWs.projectDir,
    homeDir: upgradeWs.homeDir,
    isInteractive: true,
    promptLine: async () => "n",
  });
  expect(declineDowngrade.code).toBe(1);
  expect(readFileSync(join(upgradeWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# TDD v0.0.10\n");
  expect(existsSync(join(upgradeWs.projectDir, ".agents/skills/edit-prose"))).toBe(false);

  // Interactive confirmation allows the downgrade and replaces the skill safely.
  const confirmDowngrade = await invokeCli(["install", "--agent", "universal", "--skill", "tdd,edit-prose"], {
    packageRoot: pkgV2,
    cwd: upgradeWs.projectDir,
    homeDir: upgradeWs.homeDir,
    isInteractive: true,
    promptLine: async () => "y",
  });
  expect(confirmDowngrade.code).toBe(0);
  expect(confirmDowngrade.stdout).toContain("1 replaced");
  expect(confirmDowngrade.stdout).toContain("1 installed");
  expect(readFileSync(join(upgradeWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# TDD v0.0.2\n");
  expect(readManifest(upgradeWs.projectDir).placements.find((p) => p.skillId === "tdd")?.packageVersion).toBe("0.0.2");

  // 3. Prerelease downgrade (0.0.2 -> 0.0.2-alpha.1) is also protected, and --force authorizes it;
  //    then upgrading back (0.0.2-alpha.1 -> 0.0.2) auto-upgrades cleanly without --force.
  const prereleaseBlocked = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    packageRoot: pkgPrerelease,
    cwd: upgradeWs.projectDir,
    homeDir: upgradeWs.homeDir,
  });
  expect(prereleaseBlocked.code).toBe(1);
  expect(readFileSync(join(upgradeWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# TDD v0.0.2\n");

  const prereleaseForced = await invokeCli(["install", "--agent", "universal", "--force", "--skill", "tdd"], {
    packageRoot: pkgPrerelease,
    cwd: upgradeWs.projectDir,
    homeDir: upgradeWs.homeDir,
  });
  expect(prereleaseForced.code).toBe(0);
  expect(prereleaseForced.stdout).toContain("1 replaced");
  expect(readFileSync(join(upgradeWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# TDD v0.0.2-alpha.1\n");

  const promoteToStable = await invokeCli(["install", "--agent", "universal", "--skill", "tdd"], {
    packageRoot: pkgV2,
    cwd: upgradeWs.projectDir,
    homeDir: upgradeWs.homeDir,
  });
  expect(promoteToStable.code).toBe(0);
  expect(promoteToStable.stdout).toContain("1 upgraded");
  expect(readFileSync(join(upgradeWs.projectDir, ".agents/skills/tdd/SKILL.md"), "utf8")).toBe("# TDD v0.0.2\n");
});
