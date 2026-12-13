import { afterEach, expect, test } from "bun:test";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runCli, type CliOptions } from "../cli/cli.ts";
import { cleanupWorkspaces, createWorkspace, readRepoVersion, repoRoot } from "./helpers/cli-workspace.ts";

afterEach(cleanupWorkspaces);

function workspace() {
  const ws = createWorkspace("cstacked-adapter-");
  return { cwd: ws.projectDir, homeDir: ws.homeDir };
}

async function invoke(argv: readonly string[], overrides: Partial<CliOptions> = {}) {
  const paths = overrides.cwd && overrides.homeDir ? overrides : workspace();
  let stdout = "";
  let stderr = "";
  const code = await runCli(argv, {
    packageRoot: repoRoot,
    ...paths,
    env: {},
    isInteractive: false,
    ...overrides,
    stdout: (chunk) => { stdout += chunk; },
    stderr: (chunk) => { stderr += chunk; },
  });
  return { code, stdout, stderr };
}

test("bundled global-plus-yes flags install globally and status accepts an attached short option value", async () => {
  const paths = workspace();
  const installed = await invoke(["install", "-gy", "-stdd"], paths);
  expect(installed.code).toBe(0);
  expect(installed.stderr).toBe("");
  expect(installed.stdout).toContain("1 installed");

  const status = await invoke(["status", "-gs", "tdd"], paths);
  expect(status.code).toBe(0);
  expect(status.stdout).toContain("global scope");
  expect(status.stdout).toContain("1 clean");
  expect(readdirSync(paths.cwd)).toEqual([]);
});

test.each([
  [["list", "--help", "--nope"]],
  [["--help", "--nope"]],
  [["list", "-h", "extra"]],
  [["--help", "extra"]],
])("help validates the complete invocation before succeeding: %j", async (argv) => {
  const result = await invoke(argv);
  expect(result.code).toBe(2);
  expect(result.stderr).toMatch(/nope|extra/);
  expect(result.stdout).toBe("");
});

test.each([
  ["install", "-gyq", /Unknown option.*q/i],
  ["status", "-gy", /Unknown option.*y/i],
  ["status", "-gf", /Unknown option.*f/i],
  ["list", "-g", /Unknown option.*-g/i],
  ["restore", "--yes=false", /does not take an argument/i],
  ["uninstall", "--force=true", /does not take an argument/i],
] as const)("strict options reject invalid flag syntax for %s %s", async (command, flag, diagnostic) => {
  const paths = workspace();
  const result = await invoke([command, flag], paths);
  expect(result.code).toBe(2);
  expect(result.stdout).toBe("");
  expect(result.stderr).toMatch(diagnostic);
  expect(readdirSync(paths.cwd)).toEqual([]);
  expect(readdirSync(paths.homeDir)).toEqual([]);
});

test.each(["install", "status", "restore", "uninstall"])("%s rejects missing values and positional arguments without writes", async (command) => {
  const paths = workspace();
  for (const flag of ["--agent", "-a", "--dir", "-d", "--skill", "-s", "--category", "-c"]) {
    const missing = await invoke([command, flag], paths);
    expect(missing.code).toBe(2);
    expect(missing.stderr).toMatch(/argument.*missing|requires.*value/i);
    expect(missing.stderr).toContain(flag);

    const ambiguous = await invoke([command, flag, "--global"], paths);
    expect(ambiguous.code).toBe(2);
    expect(ambiguous.stderr).toMatch(/ambiguous|argument.*missing|requires.*value/i);
  }
  for (const args of [["extra"], ["--", "extra"], ["--global", "extra"]]) {
    const positional = await invoke([command, ...args], paths);
    expect(positional.code).toBe(2);
    expect(positional.stderr).toContain("extra");
    expect(positional.stderr).toMatch(/positional/i);
  }
  expect(readdirSync(paths.cwd)).toEqual([]);
  expect(readdirSync(paths.homeDir)).toEqual([]);
});

test.each(["install", "status", "restore", "uninstall"])("%s preserves scope, repeated directory, and selector validation", async (command) => {
  const paths = workspace();
  const cases: readonly [readonly string[], RegExp][] = [
    [["-gd", "custom"], /Cannot combine --dir with --global/],
    [["-d", "custom", "-a", "codex"], /Cannot combine --dir with --agent/],
    [["-d", "one", "--dir=two"], /only.*once/],
    [["--dir="], /non-empty path/],
    [["--dir", "  "], /non-empty path/],
    [["--agent="], /non-empty value/],
    [["-a", "codex,"], /empty value/],
    [["-s", "tdd,,cstacked"], /empty value/],
    [["--category="], /non-empty value/],
    [["-a", "unknown"], /Unknown agent target.*unknown/],
    [["-a", "codex", "-s", "unknown"], /Unknown skill ID.*unknown/],
    [["-a", "codex", "-c", "unknown"], /Unknown category.*unknown/],
  ];
  for (const [args, diagnostic] of cases) {
    const result = await invoke([command, ...args], paths);
    expect(result.code).toBe(2);
    expect(result.stderr).toMatch(diagnostic);
  }
  expect(readdirSync(paths.cwd)).toEqual([]);
  expect(readdirSync(paths.homeDir)).toEqual([]);
});

test("bundled force-plus-yes authorizes restore and uninstall while bundled yes alone preserves edited skills", async () => {
  const paths = workspace();
  expect((await invoke(["install", "-gya", "codex", "-stdd"], paths)).code).toBe(0);
  const skillFile = join(paths.homeDir, ".agents/skills/tdd/SKILL.md");
  const original = readFileSync(skillFile, "utf8");
  writeFileSync(skillFile, "# Local edit\n");

  const refused = await invoke(["restore", "-gy", "-stdd"], paths);
  expect(refused.code).toBe(1);
  expect(refused.stderr).toContain("--force");
  expect(readFileSync(skillFile, "utf8")).toBe("# Local edit\n");

  const restored = await invoke(["restore", "-gfy", "-stdd"], paths);
  expect(restored.code).toBe(0);
  expect(restored.stdout).toContain("1 restored");
  expect(restored.stdout).toContain("Backup:");
  expect(readFileSync(skillFile, "utf8")).toBe(original);

  writeFileSync(skillFile, "# Another local edit\n");
  expect((await invoke(["uninstall", "-gy", "-stdd"], paths)).code).toBe(1);
  const removed = await invoke(["uninstall", "-gfy", "-stdd"], paths);
  expect(removed.code).toBe(0);
  expect(removed.stdout).toContain("1 removed");
  expect((await invoke(["status", "-gs", "tdd"], paths)).stdout).toContain("No CStacked skill placements found.");
  expect(readdirSync(paths.cwd)).toEqual([]);
});

test("all command help and version aliases remain available and mutually exclusive", async () => {
  const topHelp = await invoke(["--help"]);
  expect(topHelp.code).toBe(0);
  expect(topHelp.stderr).toBe("");
  const noCommand = await invoke([]);
  expect(noCommand.code).toBe(2);
  expect(noCommand.stdout).toBe("");
  expect(noCommand.stderr).toContain("Usage:");

  for (const command of ["list", "install", "status", "restore", "uninstall"]) {
    expect(topHelp.stdout).toContain(command);
    let commandHelp: string | undefined;
    for (const argv of [["help", command], [command, "-h"], [command, "--help"]]) {
      const result = await invoke(argv);
      expect(result.code).toBe(0);
      expect(result.stdout).toContain(`Usage: cstacked ${command}`);
      expect(result.stderr).toBe("");
      if (commandHelp !== undefined) expect(result.stdout).toBe(commandHelp);
      commandHelp = result.stdout;
    }
    if (command !== "list") {
      for (const flag of ["--global", "--dir", "--agent", "--skill", "--category"]) {
        expect(commandHelp).toContain(flag);
      }
      if (command === "install") expect(commandHelp).toContain("--yes");
    }
    const version = await invoke([command, "-v"]);
    expect(version.code).toBe(2);
    expect(version.stderr).toMatch(/Unknown option/i);
  }
  expect((await invoke(["-v"])).stdout).toBe(`cstacked ${readRepoVersion()}\n`);
  expect((await invoke(["-hv"])).code).toBe(2);
});

test("short and long selectors remain repeatable, comma-separated, and usable after bundled booleans", async () => {
  const paths = workspace();
  const installed = await invoke([
    "install", "-ya", "codex", "-aopencode,cursor", "--agent=claude-code",
    "-ccommunication", "--category=root", "-stdd", "--skill=cstacked",
  ], paths);
  expect(installed.code).toBe(0);
  expect(installed.stdout).toContain("Installed 5 CStacked skill(s)");
  expect(installed.stdout).toContain("10 installed");
  const status = await invoke(["status", "-a", "codex,claude-code", "-stdd", "-croot,communication"], paths);
  expect(status.code).toBe(0);
  expect(status.stdout).toContain("10 clean");
});

test("an attached custom directory with spaces works after bundled force and yes", async () => {
  const paths = workspace();
  const installed = await invoke(["install", "-fy", "-dvendor skills", "-stdd"], paths);
  expect(installed.code).toBe(0);
  expect(installed.stdout).toContain("custom scope");
  expect((await invoke(["status", "-dvendor skills", "-stdd"], paths)).stdout).toContain("1 clean");
  const removed = await invoke(["uninstall", "-fydvendor skills", "-stdd"], paths);
  expect(removed.code).toBe(0);
  expect(removed.stdout).toContain("1 removed");
  expect(readdirSync(paths.homeDir)).toEqual([]);
});

test("package and selector validation completes before the interactive agent menu", async () => {
  const paths = workspace();
  let prompted = false;
  const promptOptions = {
    ...paths,
    isInteractive: true,
    promptLine: async () => { prompted = true; return "universal"; },
  };
  const badSkill = await invoke(["install", "--skill", "unknown"], promptOptions);
  expect(badSkill.code).toBe(2);
  expect(badSkill.stderr).toContain("Unknown skill ID");
  const badCategory = await invoke(["install", "--category", "unknown"], promptOptions);
  expect(badCategory.code).toBe(2);
  const badPackage = await invoke(["install"], { ...promptOptions, packageRoot: paths.cwd });
  expect(badPackage.code).toBe(1);
  expect(badPackage.stderr).toContain("package metadata");
  expect(prompted).toBe(false);
  expect(readdirSync(paths.cwd)).toEqual([]);
  expect(readdirSync(paths.homeDir)).toEqual([]);
});
