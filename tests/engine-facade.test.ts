import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import * as engine from "../cli/index.ts";
import type { InstallSkillsOptions, InstallationManifest, MaintenanceScopeOptions } from "../cli/index.ts";

const sandboxes: string[] = [];
afterEach(() => {
  for (const sandbox of sandboxes.splice(0)) rmSync(sandbox, { recursive: true, force: true });
});

function put(root: string, relativePath: string, content: string): void {
  const path = join(root, relativePath);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function fixture(): { packageRoot: string; projectDir: string; homeDir: string } {
  const root = mkdtempSync(join(tmpdir(), "cstacked-engine-facade-"));
  sandboxes.push(root);
  const packageRoot = join(root, "package with spaces");
  const projectDir = join(root, "project");
  const homeDir = join(root, "home");
  mkdirSync(projectDir);
  mkdirSync(homeDir);
  put(packageRoot, "package.json", JSON.stringify({ name: "cstacked", version: "1.2.3" }));
  put(packageRoot, "skills/engineering/alpha/SKILL.md", "# Alpha\n");
  put(packageRoot, "skills/engineering/alpha/references/baseline.txt", "baseline\n");
  return { packageRoot, projectDir, homeDir };
}

test("the public engine facade exposes operations, collection readers, and engine errors only", () => {
  expect(Object.keys(engine).toSorted()).toEqual([
    "EngineError",
    "InstallationCancelledError",
    "TransactionRollbackError",
    "inspectStatus",
    "installSkills",
    "listAgentTargets",
    "listBundledSkills",
    "loadBundledCollection",
    "prepareInstall",
    "readPackageMetadata",
    "restoreSkills",
    "uninstallSkills",
  ]);
});

test("collection readers use the injected package root and preserve canonical groups before sorted extra categories", () => {
  const { packageRoot } = fixture();
  put(packageRoot, "skills/zoo/zebra/SKILL.md", "# Zebra\n");
  put(packageRoot, "skills/aaa/aardvark/SKILL.md", "# Aardvark\n");
  put(packageRoot, "skills/root-skill/SKILL.md", "# Root\n");
  put(packageRoot, "skills/communication/prose/SKILL.md", "# Prose\n");
  put(packageRoot, "skills/engineering/beta/SKILL.md", "# Beta\n");

  expect(engine.readPackageMetadata(packageRoot)).toEqual({ name: "cstacked", version: "1.2.3" });
  const listing = engine.listBundledSkills(packageRoot);
  expect(listing.totalCount).toBe(6);
  expect(listing.groups.map((group) => [group.category, group.skills.map((skill) => skill.id)])).toEqual([
    ["engineering", ["alpha", "beta"]],
    ["communication", ["prose"]],
    ["root", ["root-skill"]],
    ["aaa", ["aardvark"]],
    ["zoo", ["zebra"]],
  ]);
  expect(engine.loadBundledCollection(packageRoot).map((skill) => skill.id)).toEqual([
    "aardvark", "alpha", "beta", "prose", "root-skill", "zebra",
  ]);
});

test("the typed facade installs, inspects, restores, and uninstalls one physical placement shared by agent targets", async () => {
  const paths = fixture();
  const options: InstallSkillsOptions = {
    ...paths,
    scope: "project",
    agentTargets: ["universal", "codex", "universal"],
    now: () => new Date("2026-12-11T08:30:00.123Z"),
  };
  const installed = await engine.installSkills(options);
  expect(installed.targetGroups).toHaveLength(1);
  expect(installed.placements.map((placement) => [placement.skillId, placement.agentTargets, placement.action])).toEqual([
    ["alpha", ["codex", "universal"], "installed"],
  ]);
  const manifest: InstallationManifest = installed.manifest;
  expect(manifest).toEqual({
    schemaVersion: 1,
    hashVersion: "cstacked-skill-tree-v1",
    scope: "project",
    updatedAt: "2026-12-11T08:30:00.123Z",
    placements: [{
      skillId: "alpha",
      category: "engineering",
      skillsDir: ".agents/skills",
      baselineDigest: "sha256:02ba31b1dbefefd10e62d464be5854fb968f47f24138e618c5f327a487716b05",
      hashVersion: "cstacked-skill-tree-v1",
      packageName: "cstacked",
      packageVersion: "1.2.3",
      agentTargets: ["codex", "universal"],
      installedAt: "2026-12-11T08:30:00.123Z",
    }],
  });
  const unchanged = await engine.installSkills({ ...options, now: () => new Date("2026-12-12T00:00:00Z") });
  expect(unchanged.placements[0]!.action).toBe("unchanged");
  expect(unchanged.manifest).toEqual(manifest);

  const maintenance: MaintenanceScopeOptions = { ...paths, scope: "project" };
  expect(engine.inspectStatus(maintenance).counts).toEqual({ clean: 1, outdated: 0, edited: 0, missing: 0, unknown: 0 });
  put(paths.projectDir, ".agents/skills/alpha/references/baseline.txt", "edited\n");
  expect(engine.inspectStatus(maintenance).placements[0]!.status).toBe("edited");
  const restored = await engine.restoreSkills({ ...maintenance, force: true, now: options.now });
  expect(restored.placements[0]!.action).toBe("restored");
  expect(restored.backups).toHaveLength(1);
  expect(readFileSync(join(restored.backups[0]!.backupPath, "references/baseline.txt"), "utf8")).toBe("edited\n");
  expect(engine.inspectStatus(maintenance).placements[0]!.status).toBe("clean");

  const dissociated = await engine.uninstallSkills({ ...maintenance, agentTargets: ["codex"] });
  expect(dissociated.placements[0]!.action).toBe("dissociated");
  expect(engine.inspectStatus(maintenance).placements[0]!.agentTargets).toEqual(["universal"]);
  const removed = await engine.uninstallSkills(maintenance);
  expect(removed.placements[0]!.action).toBe("removed");
  expect(engine.inspectStatus(maintenance).placements).toEqual([]);
});

test("protected replacement revalidates state changed during confirmation through the public facade", async () => {
  const paths = fixture();
  const options: InstallSkillsOptions = { ...paths, scope: "project", agentTargets: ["universal"] };
  await engine.installSkills(options);
  put(paths.projectDir, ".agents/skills/alpha/SKILL.md", "first edit\n");
  await expect(engine.installSkills({
    ...options,
    confirmProtectedGroup: () => {
      put(paths.projectDir, ".agents/skills/alpha/SKILL.md", "concurrent edit\n");
      return true;
    },
  })).rejects.toThrow("Target state changed before writes began");
  expect(readFileSync(join(paths.projectDir, ".agents/skills/alpha/SKILL.md"), "utf8")).toBe("concurrent edit\n");
  expect(engine.inspectStatus({ ...paths, scope: "project" }).placements[0]!.status).toBe("edited");
});

test("the facade preserves typed usage errors and cancellation errors", async () => {
  const paths = fixture();
  try {
    await engine.installSkills({ ...paths, scope: "project", agentTargets: ["universal"], skillIds: ["absent"] });
    throw new Error("expected a usage error");
  } catch (error) {
    expect(error).toBeInstanceOf(engine.EngineError);
    if (!(error instanceof engine.EngineError)) throw error;
    expect(error.kind).toBe("usage");
  }
  const controller = new AbortController();
  controller.abort();
  await expect(engine.installSkills({
    ...paths, scope: "project", agentTargets: ["universal"], signal: controller.signal,
  })).rejects.toBeInstanceOf(engine.InstallationCancelledError);
});
