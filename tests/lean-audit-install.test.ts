import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runCli } from "../cli/cli.ts";
import { expectedNpmInventory } from "../scripts/release/archive.ts";
import { cleanupWorkspaces, createWorkspace, repoRoot } from "./helpers/cli-workspace.ts";
import { makeCleanShape } from "./helpers/lean-audit-fixtures.ts";

afterEach(cleanupWorkspaces);

const EXPECTED_FORMAL_VERIFICATION_SCRIPTS = [
  "Extract.lean",
  "audit-runtime.ts",
  "charts.ts",
  "consistency.ts",
  "isolate.ts",
  "lean-audit.ts",
  "preflight.ts",
  "replay.ts",
  "report.ts",
  "schema.ts",
  "trust.ts",
  "view-types.d.ts",
  "view.ts",
] as const;

test("disposable cstacked project install copies formal-verification scripts, references, and updated cstacked route intact", async () => {
  const workspace = createWorkspace("cstacked-fv-install-");
  let stdout = "";
  let stderr = "";
  const code = await runCli(
    ["install", "--skill", "formal-verification", "--skill", "cstacked", "--agent", "codex", "--yes"],
    {
      packageRoot: repoRoot,
      cwd: workspace.projectDir,
      homeDir: workspace.homeDir,
      env: {},
      stdout: (text) => { stdout += text; },
      stderr: (text) => { stderr += text; },
    },
  );
  expect(code, `${stdout}\n${stderr}`).toBe(0);

  const fvDir = join(workspace.projectDir, ".agents", "skills", "formal-verification");
  const cstackedDir = join(workspace.projectDir, ".agents", "skills", "cstacked");
  expect(existsSync(join(fvDir, "SKILL.md"))).toBe(true);
  expect(existsSync(join(fvDir, "NOTICE.md"))).toBe(true);
  expect(existsSync(join(fvDir, "references", "checking.md"))).toBe(true);
  expect(existsSync(join(fvDir, "references", "lean-proof-audit.md"))).toBe(true);

  for (const script of EXPECTED_FORMAL_VERIFICATION_SCRIPTS) {
    expect(existsSync(join(fvDir, "scripts", script)), script).toBe(true);
  }

  const installedCli = join(fvDir, "scripts", "lean-audit.ts");
  const recorded = join(workspace.projectDir, "recorded.json");
  writeFileSync(recorded, JSON.stringify(makeCleanShape("TermMode")));
  for (const runtime of ["node", "bun"] as const) {
    const res = spawnSync(runtime, [installedCli, "--help"], { encoding: "utf8", timeout: 15000 });
    if (res.error) throw res.error;
    expect(res.status, runtime).toBe(0);
    expect(res.stdout).toContain("lean-audit.ts --file");
    const out = join(workspace.projectDir, `audit-${runtime}`);
    const run = spawnSync(runtime, [installedCli, "--facts", recorded, "--out", out, "--no-charts"], {
      cwd: workspace.projectDir, encoding: "utf8", timeout: 15000,
    });
    if (run.error) throw run.error;
    expect(run.status, run.stderr).toBe(0);
    expect(readdirSync(out).sort()).toEqual(["facts.json", "report.md"]);
    expect(readFileSync(join(out, "report.md"), "utf8")).toContain("The audit did not check the current source.");
  }

  const routes = readFileSync(join(cstackedDir, "references", "routes.md"), "utf8");
  expect(routes).toContain("Lean 4 theorem trust boundary");
  expect(routes).toContain("formal-verification");

  // Check the package.json file list for the guide and the audit scripts.
  const inventory = expectedNpmInventory(repoRoot, { requireBuiltCli: false });
  expect(inventory.files).toContain("skills/engineering/formal-verification/references/lean-proof-audit.md");
  for (const script of EXPECTED_FORMAL_VERIFICATION_SCRIPTS) {
    expect(inventory.files).toContain(`skills/engineering/formal-verification/scripts/${script}`);
  }
});
