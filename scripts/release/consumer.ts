import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { tmpdir } from "node:os";
import {
  CANONICAL_CSTACKED_SKILLS,
  inspectSkillTree,
  installedSkillPath,
  listOrdinaryFiles,
} from "../../cli/core/inventory/index.ts";
import { assertValidCliBundle } from "../build-cli.ts";
import { runSkillPackage } from "../skill-package.ts";
import { EXPECTED_BIN_PATH, NPM_PACKAGE_NAME, PINNED_SKILLS_VERSION } from "./contract.ts";
import { checkNpmArtifact, sha256, type ArchiveVerificationMode } from "./archive.ts";
import { ensure, isMapping, run, runAsync, runWithResultAsync } from "./process.ts";

export interface VerifyNpmArtifactOptions {
  readonly archiveMode?: ArchiveVerificationMode;
  readonly nodeExecutable?: string;
  readonly bunExecutable?: string;
  readonly skillsRepoRoot?: string;
}

export interface VerifyNpmArtifactSummary {
  readonly version: string;
  readonly sha256: string;
  readonly integrity: string;
  readonly nodeVersion: string;
  readonly verifiedRuntimes: readonly ("node" | "bun")[];
  readonly verifiedSkillCount: number;
  readonly skillsParityVerified: true;
  readonly skillsParityVersion: typeof PINNED_SKILLS_VERSION;
}

const verifierRepoRoot = resolve(import.meta.dirname, "../..");

function isolatedConsumerEnv(homeDir: string): NodeJS.ProcessEnv {
  return {
    ...process.env,
    HOME: homeDir,
    USERPROFILE: homeDir,
    XDG_CONFIG_HOME: join(homeDir, ".config"),
    CLAUDE_CONFIG_DIR: join(homeDir, ".claude"),
    CODEX_HOME: join(homeDir, ".codex"),
    NPM_CONFIG_CACHE: join(homeDir, ".npm-cache"),
    CI: "1",
    NO_COLOR: "1",
    DISABLE_TELEMETRY: "1",
    DO_NOT_TRACK: "1",
    NPM_CONFIG_IGNORE_SCRIPTS: "true",
    NPM_CONFIG_AUDIT: "false",
    NPM_CONFIG_FUND: "false",
    NPM_CONFIG_UPDATE_NOTIFIER: "false",
  };
}

function skillList(text: string): Record<string, unknown>[] {
  const value: unknown = JSON.parse(text);
  ensure(Array.isArray(value), "skills CLI list must be an array of objects");
  return value.map((entry: unknown) => {
    ensure(isMapping(entry), "skills CLI list must be an array of objects");
    return entry;
  });
}

function resolvePinnedSkillsCli(packageRoot: string, skillsRepoRoot?: string): string {
  const candidates = [
    ...(skillsRepoRoot ? [skillsRepoRoot] : []),
    packageRoot,
    verifierRepoRoot,
  ];
  for (const root of candidates) {
    const pkgJsonPath = join(root, "node_modules", "skills", "package.json");
    const cliPath = join(root, "node_modules", "skills", "bin", "cli.mjs");
    if (!existsSync(pkgJsonPath) || !existsSync(cliPath)) continue;
    const pkg: unknown = JSON.parse(readFileSync(pkgJsonPath, "utf8"));
    ensure(
      isMapping(pkg) && pkg.name === "skills" && pkg.version === PINNED_SKILLS_VERSION,
      `expected lockfile-pinned devDependency skills@${PINNED_SKILLS_VERSION}, found ${isMapping(pkg) ? String(pkg.version) : "invalid package.json"}`,
    );
    const info = lstatSync(cliPath);
    ensure(info.isFile() && !info.isSymbolicLink(), "pinned skills CLI entrypoint must be an ordinary file");
    return cliPath;
  }
  throw new Error(
    `lockfile-pinned devDependency skills@${PINNED_SKILLS_VERSION} is not installed (run bun install --frozen-lockfile --ignore-scripts)`,
  );
}

function assertCompleteTreeParity(
  label: string,
  expectedRoot: string,
  actualRoot: string,
): void {
  const expected = inspectSkillTree(expectedRoot);
  const actual = inspectSkillTree(actualRoot);
  ensure(expected.status === "ok", `${label}: expected tree inspection failed for ${expectedRoot} (${expected.status})`);
  ensure(actual.status === "ok", `${label}: actual tree inspection failed for ${actualRoot} (${actual.status})`);
  ensure(
    expected.digest === actual.digest && JSON.stringify(expected.entries) === JSON.stringify(actual.entries),
    `${label}: complete-tree content identity mismatch between ${expectedRoot} (${expected.digest}) and ${actualRoot} (${actual.digest})`,
  );
}

async function verifyPackedCliUnderRuntime(options: {
  readonly runtimeLabel: "node" | "bun";
  readonly runtimeExecutable: string;
  readonly installedBin: string;
  readonly installedPackage: string;
  readonly expectedVersion: string;
  readonly expectedSkillIds: readonly string[];
  readonly sandbox: string;
}): Promise<void> {
  const { runtimeLabel, runtimeExecutable, installedBin, installedPackage, expectedVersion, expectedSkillIds, sandbox } = options;
  const runtimeRoot = join(sandbox, `runtime-${runtimeLabel}`);
  const projectDir = join(runtimeRoot, "project");
  const homeDir = join(runtimeRoot, "home");
  mkdirSync(projectDir, { recursive: true });
  mkdirSync(homeDir, { recursive: true });
  const env = isolatedConsumerEnv(homeDir);

  const runCliCmd = (args: string[], cwd = projectDir) => runWithResultAsync(runtimeExecutable, [installedBin, ...args], cwd, env);
  const unexpectedHomeEntries = () =>
    readdirSync(homeDir).filter((entry) => entry !== ".npm-cache" && !(runtimeLabel === "bun" && entry === ".bun"));

  const versionRes = await runCliCmd(["--version"]);
  ensure(
    versionRes.status === 0 && versionRes.stderr === "" && versionRes.stdout.trim() === `cstacked ${expectedVersion}`,
    `${runtimeLabel} --version failed: ${versionRes.stderr || versionRes.stdout}`,
  );

  const listRes = await runCliCmd(["list"]);
  ensure(listRes.status === 0 && listRes.stderr === "", `${runtimeLabel} list failed: ${listRes.stderr || listRes.stdout}`);
  ensure(
    listRes.stdout.includes(`CStacked skills (${expectedSkillIds.length}):`)
      && listRes.stdout.includes("engineering (30):")
      && listRes.stdout.includes("communication (1):")
      && listRes.stdout.includes("root (3):"),
    `${runtimeLabel} list output missing expected collection summary`,
  );
  for (const id of expectedSkillIds) {
    ensure(listRes.stdout.includes(id), `${runtimeLabel} list missing skill ${id}`);
  }
  ensure(readdirSync(projectDir).length === 0, `${runtimeLabel} list unexpectedly wrote to project directory`);
  ensure(unexpectedHomeEntries().length === 0, `${runtimeLabel} list unexpectedly wrote to home directory`);

  const installRes = await runCliCmd(["install", "--agent", "codex", "--yes"]);
  ensure(
    installRes.status === 0 && installRes.stderr === "" && installRes.stdout.includes(`Installed ${expectedSkillIds.length} CStacked skill(s)`),
    `${runtimeLabel} install failed: ${installRes.stderr || installRes.stdout}`,
  );
  const installedSkillsDir = join(projectDir, ".agents", "skills");
  ensure(
    JSON.stringify(readdirSync(installedSkillsDir).sort()) === JSON.stringify([...expectedSkillIds].sort()),
    `${runtimeLabel} install created unexpected project skill set`,
  );
  for (const skill of CANONICAL_CSTACKED_SKILLS) {
    assertCompleteTreeParity(
      `${runtimeLabel} project install (${skill.id})`,
      join(installedPackage, skill.sourceRoot),
      join(installedSkillsDir, skill.id),
    );
  }
  ensure(unexpectedHomeEntries().length === 0, `${runtimeLabel} project install unexpectedly touched home directory`);

  const cleanStatusRes = await runCliCmd(["status", "--agent", "codex"]);
  ensure(
    cleanStatusRes.status === 0 && cleanStatusRes.stdout.includes("[clean]") && !cleanStatusRes.stdout.includes("[edited]"),
    `${runtimeLabel} clean status failed: ${cleanStatusRes.stderr || cleanStatusRes.stdout}`,
  );

  // Mutate one skill, confirm status detects drift, restore refuses without --force, then restores cleanly with --force.
  const tddSkillFile = join(installedSkillsDir, "tdd", "SKILL.md");
  writeFileSync(tddSkillFile, `${readFileSync(tddSkillFile, "utf8")}\n<!-- consumer drift check -->\n`, "utf8");

  const dirtyStatusRes = await runCliCmd(["status", "--agent", "codex"]);
  ensure(
    dirtyStatusRes.status === 0 && dirtyStatusRes.stdout.includes("[edited]") && dirtyStatusRes.stdout.includes("tdd"),
    `${runtimeLabel} dirty status did not report edited tdd: ${dirtyStatusRes.stderr || dirtyStatusRes.stdout}`,
  );

  const refusedRestoreRes = await runCliCmd(["restore", "--skill", "tdd", "--agent", "codex", "--yes"]);
  ensure(refusedRestoreRes.status === 1, `${runtimeLabel} restore --yes must refuse edited skill without --force`);

  const forcedRestoreRes = await runCliCmd(["restore", "--skill", "tdd", "--agent", "codex", "--force"]);
  ensure(forcedRestoreRes.status === 0, `${runtimeLabel} restore --force failed: ${forcedRestoreRes.stderr || forcedRestoreRes.stdout}`);
  assertCompleteTreeParity(
    `${runtimeLabel} restored tdd`,
    join(installedPackage, "skills/engineering/tdd"),
    join(installedSkillsDir, "tdd"),
  );

  const uninstallOneRes = await runCliCmd(["uninstall", "--skill", "tdd", "--agent", "codex", "--yes"]);
  ensure(uninstallOneRes.status === 0, `${runtimeLabel} uninstall --skill tdd failed: ${uninstallOneRes.stderr || uninstallOneRes.stdout}`);
  ensure(!existsSync(join(installedSkillsDir, "tdd")), `${runtimeLabel} uninstall did not remove tdd`);
  ensure(readdirSync(installedSkillsDir).length === expectedSkillIds.length - 1, `${runtimeLabel} uninstall removed unexpected skills`);

  const reinstallOneRes = await runCliCmd(["install", "--skill", "tdd", "--agent", "codex", "--yes"]);
  ensure(reinstallOneRes.status === 0, `${runtimeLabel} reinstall tdd failed: ${reinstallOneRes.stderr || reinstallOneRes.stdout}`);
  assertCompleteTreeParity(
    `${runtimeLabel} reinstalled tdd`,
    join(installedPackage, "skills/engineering/tdd"),
    join(installedSkillsDir, "tdd"),
  );

  // Verify isolated global install + status + uninstall across all 3 categories.
  const globalSkills = ["tdd", "cstacked", "edit-prose"] as const;
  const globalInstallRes = await runCliCmd(["install", "--global", "--agent", "claude-code", "--skill", "tdd", "--skill", "cstacked", "--skill", "edit-prose", "--yes"]);
  ensure(globalInstallRes.status === 0, `${runtimeLabel} global install failed: ${globalInstallRes.stderr || globalInstallRes.stdout}`);
  for (const id of globalSkills) {
    const canonical = CANONICAL_CSTACKED_SKILLS.find((skill) => skill.id === id)!;
    assertCompleteTreeParity(
      `${runtimeLabel} global install (${id})`,
      join(installedPackage, canonical.sourceRoot),
      join(homeDir, ".claude", "skills", id),
    );
  }
  const globalStatusRes = await runCliCmd(["status", "--global", "--agent", "claude-code"]);
  ensure(globalStatusRes.status === 0 && globalStatusRes.stdout.includes("[clean]"), `${runtimeLabel} global status failed`);
  const globalUninstallRes = await runCliCmd(["uninstall", "--global", "--agent", "claude-code", "--yes"]);
  ensure(globalUninstallRes.status === 0, `${runtimeLabel} global uninstall failed`);
  for (const id of globalSkills) {
    ensure(!existsSync(join(homeDir, ".claude", "skills", id)), `${runtimeLabel} global uninstall left ${id}`);
  }
}

async function verifySkillsParity(options: {
  readonly packageRoot: string;
  readonly skillsRepoRoot?: string;
  readonly nodeExecutable: string;
  readonly installedBin: string;
  readonly installedPackage: string;
  readonly expectedSkillCount: number;
  readonly expectedSkillIds: readonly string[];
  readonly consumer: string;
  readonly consumerHome: string;
  readonly consumerEnv: NodeJS.ProcessEnv;
  readonly sandbox: string;
}): Promise<typeof PINNED_SKILLS_VERSION> {
  const {
    packageRoot,
    skillsRepoRoot,
    nodeExecutable,
    installedBin,
    installedPackage,
    expectedSkillCount,
    expectedSkillIds,
    consumer,
    consumerHome,
    consumerEnv,
    sandbox,
  } = options;

  // Install the full collection into the consumer via packed cstacked CLI so we can verify both parity and post-removal self-containment.
  await runAsync(nodeExecutable, [installedBin, "install", "--agent", "codex", "--yes"], consumer, consumerEnv);

  const skillsCliPath = resolvePinnedSkillsCli(packageRoot, skillsRepoRoot);
  const parityProject = join(sandbox, "skills-parity-project");
  const parityHome = join(sandbox, "skills-parity-home");
  mkdirSync(parityProject, { recursive: true });
  mkdirSync(parityHome, { recursive: true });
  const parityEnv = isolatedConsumerEnv(parityHome);
  const runSkills = (args: string[]) => runAsync(nodeExecutable, [skillsCliPath, ...args], parityProject, parityEnv);

  const skillsParityVersion = (await runSkills(["--version"])).trim();
  ensure(skillsParityVersion === PINNED_SKILLS_VERSION, `skills CLI version mismatch: ${skillsParityVersion}`);
  ensure(skillList(await runSkills(["list", "--agent", "codex", "--json"])).length === 0, "skills parity project must start empty");

  const discovery = (await runSkills(["add", installedPackage, "--list", "--bypass-audit"])).replace(/\x1b\[[0-9;]*m/g, "");
  ensure(new RegExp(`Found ${expectedSkillCount} skills`).test(discovery), `skills CLI did not discover all ${expectedSkillCount} skills`);
  for (const id of expectedSkillIds) {
    ensure(new RegExp(`(?:^|\\s)${id}(?:\\s|$)`).test(discovery), `skill discovery missing ${id}`);
  }

  await runSkills(["add", installedPackage, "--skill", "*", "--agent", "codex", "--yes", "--copy", "--bypass-audit"]);
  const installedBySkills = skillList(await runSkills(["list", "--agent", "codex", "--json"]));
  ensure(
    JSON.stringify(installedBySkills.map((skill) => skill.name).sort()) === JSON.stringify(expectedSkillIds),
    "skills CLI installed a different collection",
  );
  for (const skill of installedBySkills) {
    const hostAgentsValid = skill.agents == null || (Array.isArray(skill.agents)
      && (skill.agents.length === 0 || skill.agents.includes("Codex")));
    ensure(
      typeof skill.name === "string" && typeof skill.path === "string" && skill.scope === "project" && hostAgentsValid
        && relative(join(parityProject, ".agents", "skills"), skill.path).replaceAll("\\", "/") === skill.name,
      "skill installation scope mismatch",
    );
  }

  // Complete-tree route parity against the pinned offline skills CLI (all 34 project skills).
  for (const skill of CANONICAL_CSTACKED_SKILLS) {
    assertCompleteTreeParity(
      `project route parity (${skill.id})`,
      join(parityProject, ".agents", "skills", skill.id),
      join(consumer, ".agents", "skills", skill.id),
    );
  }

  // Global parity across both built-in target roots and all three categories.
  const representativeGlobalSkills = ["tdd", "cstacked", "edit-prose"] as const;
  await runAsync(
    nodeExecutable,
    [installedBin, "install", "--global", "--agent", "codex", "--agent", "claude-code", "--skill", "tdd", "--skill", "cstacked", "--skill", "edit-prose", "--yes"],
    consumer,
    consumerEnv,
  );
  await runSkills([
    "add",
    installedPackage,
    "--skill",
    "tdd",
    "--skill",
    "cstacked",
    "--skill",
    "edit-prose",
    "--agent",
    "codex",
    "--agent",
    "claude-code",
    "--global",
    "--yes",
    "--copy",
    "--bypass-audit",
  ]);
  for (const id of representativeGlobalSkills) {
    assertCompleteTreeParity(
      `global codex route parity (${id})`,
      join(parityHome, ".agents", "skills", id),
      join(consumerHome, ".agents", "skills", id),
    );
    assertCompleteTreeParity(
      `global claude-code route parity (${id})`,
      join(parityHome, ".claude", "skills", id),
      join(consumerHome, ".claude", "skills", id),
    );
  }

  return skillsParityVersion;
}

export async function verifyNpmArtifact(
  packageRoot: string,
  directory: string,
  options: VerifyNpmArtifactOptions = {},
): Promise<VerifyNpmArtifactSummary> {
  const archiveMode: ArchiveVerificationMode = options.archiveMode ?? "workspace";
  const nodeExecutable = options.nodeExecutable ?? "node";
  const bunExecutable = options.bunExecutable ?? (typeof Bun !== "undefined" ? process.execPath : "bun");

  const checked = checkNpmArtifact(packageRoot, directory, { mode: archiveMode });
  const expectedSkillCount = CANONICAL_CSTACKED_SKILLS.length;
  const sandbox = mkdtempSync(join(tmpdir(), "cstacked-release-consumer-"));
  try {
    const consumer = join(sandbox, "consumer");
    const consumerHome = join(sandbox, "consumer-home");
    mkdirSync(consumer, { recursive: true });
    mkdirSync(consumerHome, { recursive: true });
    const consumerEnv = isolatedConsumerEnv(consumerHome);

    const nodeVersion = (await runAsync(nodeExecutable, ["--version"], consumer, consumerEnv)).trim();
    ensure(/^v\d+\.\d+\.\d+/.test(nodeVersion), `unexpected Node version output: ${nodeVersion}`);

    writeFileSync(join(consumer, "package.json"), '{"name":"cstacked-release-consumer","version":"0.0.0","private":true}\n');
    run(
      "npm",
      ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--no-package-lock", checked.archive],
      consumer,
      consumerEnv,
    );

    const installedNodeModules = join(consumer, "node_modules");
    const installedTopEntries = readdirSync(installedNodeModules).filter((name) => name !== ".bin" && name !== ".package-lock.json").sort();
    ensure(
      JSON.stringify(installedTopEntries) === JSON.stringify([NPM_PACKAGE_NAME]),
      `offline npm install unexpectedly installed extra runtime dependencies: ${installedTopEntries.join(", ")}`,
    );

    const installedPackage = join(installedNodeModules, NPM_PACKAGE_NAME);
    ensure(
      JSON.stringify(listOrdinaryFiles(installedPackage).sort()) === JSON.stringify(checked.files),
      "installed npm inventory differs from the archive",
    );

    const expectedBytes = new Map<string, Buffer>();
    for (const path of checked.trackedFiles) {
      const diskBytes = readFileSync(join(packageRoot, path));
      ensure(readFileSync(join(installedPackage, path)).equals(diskBytes), `installed tracked package contents differ: ${path}`);
      expectedBytes.set(path, diskBytes);
    }
    for (const path of checked.generatedFiles) {
      const installedBytes = readFileSync(join(installedPackage, path));
      assertValidCliBundle(installedBytes.toString("utf8"));
      if (archiveMode === "workspace") {
        const diskBytes = readFileSync(join(packageRoot, path));
        ensure(installedBytes.equals(diskBytes), `installed CLI bundle differs from built output: ${path}`);
      }
      expectedBytes.set(path, installedBytes);
    }
    ensure(!existsSync(join(consumer, ".agents")), "npm installation unexpectedly installed agent skills");

    // Verify installed npm bin shim executes cleanly on the host OS.
    const binShimResult = process.platform === "win32"
      ? await runWithResultAsync("cmd.exe", ["/d", "/s", "/c", join(installedNodeModules, ".bin", "cstacked.cmd"), "--version"], consumer, consumerEnv)
      : await runWithResultAsync(join(installedNodeModules, ".bin", "cstacked"), ["--version"], consumer, consumerEnv);
    ensure(
      binShimResult.status === 0 && binShimResult.stderr === "" && binShimResult.stdout.trim() === `cstacked ${checked.manifest.version}`,
      `installed bin shim failed (${binShimResult.status}): ${binShimResult.stderr || binShimResult.stdout}`,
    );

    const installedBin = join(installedPackage, EXPECTED_BIN_PATH);
    const verifiedRuntimes = ["node", "bun"] as const;

    const phases = await Promise.allSettled([
      verifyPackedCliUnderRuntime({
        runtimeLabel: "node",
        runtimeExecutable: nodeExecutable,
        installedBin,
        installedPackage,
        expectedVersion: checked.manifest.version,
        expectedSkillIds: checked.skills,
        sandbox,
      }),
      verifyPackedCliUnderRuntime({
        runtimeLabel: "bun",
        runtimeExecutable: bunExecutable,
        installedBin,
        installedPackage,
        expectedVersion: checked.manifest.version,
        expectedSkillIds: checked.skills,
        sandbox,
      }),
      verifySkillsParity({
        packageRoot,
        skillsRepoRoot: options.skillsRepoRoot,
        nodeExecutable,
        installedBin,
        installedPackage,
        expectedSkillCount,
        expectedSkillIds: checked.skills,
        consumer,
        consumerHome,
        consumerEnv,
        sandbox,
      }),
    ]);
    // Every phase reads installedPackage. Wait for all readers before cleanup on failure too.
    for (const phase of phases) {
      if (phase.status === "rejected") throw phase.reason;
    }
    const parity = phases[2];
    ensure(parity.status === "fulfilled", "skills parity verification did not complete");
    const skillsParityVersion = parity.value;

    // Remove installed node_modules and prove installed skills & local references stay completely self-contained.
    rmSync(installedNodeModules, { recursive: true, force: true });
    const installedRoot = join(consumer, ".agents");
    const expectedSkills = checked.files
      .filter((path) => path.startsWith("skills/"))
      .map((path) => installedSkillPath(path, checked.entries))
      .sort();
    ensure(
      JSON.stringify(listOrdinaryFiles(join(installedRoot, "skills")).map((path) => `skills/${path}`).sort())
        === JSON.stringify(expectedSkills),
      "installed skill inventory differs after removing node_modules",
    );
    for (const sourcePath of checked.files.filter((path) => path.startsWith("skills/"))) {
      const installedPath = installedSkillPath(sourcePath, checked.entries);
      const bytes = expectedBytes.get(sourcePath);
      ensure(bytes && readFileSync(join(installedRoot, installedPath)).equals(bytes), `installed skill bytes differ: ${sourcePath}`);
    }
    writeFileSync(
      join(installedRoot, "shared-references.json"),
      `${JSON.stringify(Object.fromEntries(checked.skills.map((id) => [id, []])), null, 2)}\n`,
    );
    ensure(runSkillPackage(["check", installedRoot]) === 0, "installed skill references failed validation after removing node_modules");
    ensure(sha256(readFileSync(checked.archive)) === checked.sha256, "archive bytes changed during consumer verification");

    console.log(
      `PASS verified ${checked.manifest.name}@${checked.manifest.version} on Node ${nodeVersion} [${verifiedRuntimes.join(", ")}]: exact inventory/digest, all ${expectedSkillCount} self-contained skills and offline route parity against skills@${skillsParityVersion}.`,
    );

    return {
      version: checked.manifest.version,
      sha256: checked.sha256,
      integrity: checked.integrity,
      nodeVersion,
      verifiedRuntimes,
      verifiedSkillCount: expectedSkillCount,
      skillsParityVerified: true,
      skillsParityVersion,
    };
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
}
