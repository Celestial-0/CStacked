import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runSpecTicketGraph } from "../scripts/validate-spec-tickets.ts";

const cli = join(import.meta.dirname, "../scripts/validate-spec-tickets.ts");
const sandboxes: string[] = [];

afterEach(() => {
  for (const root of sandboxes.splice(0)) rmSync(root, { recursive: true, force: true });
});

function put(root: string, path: string, contents: string) {
  const destination = join(root, path);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, contents);
}

function createWorkspace() {
  const root = mkdtempSync(join(tmpdir(), "cstacked-spec-tickets-test-"));
  sandboxes.push(root);
  const spec = join(root, "spec.md");
  const tickets = join(root, "issues");
  put(root, "spec.md", `# Feature specification

## Goal
Deliver a small data export.

## Behavior
The command writes one output file.

## Constraints
Use the existing command interface.

## Non-goals
No scheduling or hosted storage.

## Decisions
Keep the current file format.

## Risks
Large exports may take longer.

## Acceptance checks
The command output can be inspected.
`);
  mkdirSync(tickets);
  put(root, "issues/01-export-data.md", `# 01 Export data

Blocked by: none

## Output
One export file.
`);
  return { root, spec, tickets };
}

function run({ spec, tickets }: { spec: string; tickets: string }, ...options: string[]) {
  const result = runSpecTicketGraph(["--spec", spec, "--tickets", tickets, ...options]);
  return { ...result, output: result.stdout + result.stderr };
}

function runCli(...args: string[]) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, output: result.stdout + result.stderr };
}

test("the validator accepts a complete spec and an acyclic ticket graph", () => {
  const workspace = createWorkspace();
  put(workspace.root, "issues/02-review-export.md", "# Review export\n\nBlocked by: 01\n");
  const result = run(workspace);

  expect(result.status).toBe(0);
  expect(result.output).toContain("PASS spec/ticket graph: 2 ticket");
});

test("a missing required spec section identifies the spec file and section", () => {
  const workspace = createWorkspace();
  put(workspace.root, "spec.md", "# Feature specification\n\n## Goal\nExport data.\n");

  const result = run(workspace);

  expect(result.status).toBe(1);
  expect(result.output).toContain(`${workspace.spec}: missing required section "Behavior"`);
});

test("duplicate ticket identifiers report both conflicting filenames", () => {
  const workspace = createWorkspace();
  put(workspace.root, "issues/01-export-data.md", "# Export data\n\nBlocked by: none\n");
  put(workspace.root, "issues/01-write-data.md", "# Write data\n\nBlocked by: none\n");

  const result = run(workspace);

  expect(result.status).toBe(1);
  expect(result.output).toContain(join(workspace.tickets, "01-export-data.md"));
  expect(result.output).toContain(join(workspace.tickets, "01-write-data.md"));
  expect(result.output).toContain(`duplicate ticket identifier "01"`);
});

test("an identifier outside the selected portable default is actionable", () => {
  const workspace = createWorkspace();
  rmSync(join(workspace.tickets, "01-export-data.md"));
  put(workspace.root, "issues/A1-export-data.md", "# Export data\n\nBlocked by: none\n");

  const result = run(workspace);

  expect(result.status).toBe(1);
  expect(result.output).toContain(`${join(workspace.tickets, "A1-export-data.md")}: invalid ticket identifier "A1"`);
});

test("a ticket filename outside the selected convention is diagnosed", () => {
  const workspace = createWorkspace();
  rmSync(join(workspace.tickets, "01-export-data.md"));
  put(workspace.root, "issues/01-Export_Data.md", "# Export data\n\nBlocked by: none\n");

  const result = run(workspace);

  expect(result.status).toBe(1);
  expect(result.output).toContain(`${join(workspace.tickets, "01-Export_Data.md")}: filename does not match --ticket-filename-pattern`);
});

test("a malformed blocker line explains the accepted syntax", () => {
  const workspace = createWorkspace();
  put(workspace.root, "issues/01-export-data.md", "# Export data\n\nBlocked by: 02,\n");

  const result = run(workspace);

  expect(result.status).toBe(1);
  expect(result.output).toContain(`${join(workspace.tickets, "01-export-data.md")}: malformed blocker line`);
  expect(result.output).toContain('use "none" or comma-separated ticket identifiers');
});

test("a missing blocker line identifies the ticket and required field", () => {
  const workspace = createWorkspace();
  put(workspace.root, "issues/01-export-data.md", "# Export data\n\nNo dependency field.\n");

  const result = run(workspace);

  expect(result.status).toBe(1);
  expect(result.output).toContain(`${join(workspace.tickets, "01-export-data.md")}: missing blocker line for "Blocked by"`);
  expect(result.output).toContain('use "none" or comma-separated ticket identifiers');
});

test("fenced examples do not count as blocker fields", () => {
  const workspace = createWorkspace();
  put(workspace.root, "issues/01-export-data.md", [
    "# Export data",
    "",
    "Example:",
    "",
    "```text",
    "Blocked by: 99",
    "```",
    "",
    "Blocked by: none",
    "",
  ].join("\n"));

  const result = run(workspace);

  expect(result.status).toBe(0);
});

test("a blocker reference to an absent ticket identifies the source ticket", () => {
  const workspace = createWorkspace();
  put(workspace.root, "issues/01-export-data.md", "# Export data\n\nBlocked by: 99\n");

  const result = run(workspace);

  expect(result.status).toBe(1);
  expect(result.output).toContain(`${join(workspace.tickets, "01-export-data.md")}: blocker reference "99" does not match a ticket identifier`);
});

test("a dependency cycle reports the ticket path through the cycle", () => {
  const workspace = createWorkspace();
  put(workspace.root, "issues/01-export-data.md", "# Export data\n\nBlocked by: 02\n");
  put(workspace.root, "issues/02-write-data.md", "# Write data\n\nBlocked by: 01\n");

  const result = run(workspace);

  expect(result.status).toBe(1);
  expect(result.output).toContain("dependency cycle");
  expect(result.output).toContain("01 -> 02 -> 01");
});

test("project-local sections, identifiers, filenames, and blocker labels can be selected", () => {
  const workspace = createWorkspace();
  rmSync(join(workspace.tickets, "01-export-data.md"));
  put(workspace.root, "spec.md", "# Feature specification\n\n## Goal\nDeliver a small data export.\n");
  put(workspace.root, "issues/ENG-7-export-data.md", "# Export data\n\nDepends on: none\n");

  const result = run(workspace,
    "--section", "Goal",
    "--id-pattern", "ENG-[0-9]+",
    "--ticket-filename-pattern", "(?<id>ENG-[0-9]+)-[a-z0-9]+(?:-[a-z0-9]+)*\\.md",
    "--blocker-label", "Depends on");

  expect(result.status).toBe(0);
  expect(result.output).toContain("PASS spec/ticket graph: 1 ticket");
});

test("equals options preserve repeated sections and exact custom blocker labels", () => {
  const workspace = createWorkspace();
  const label = "Needs [A-Z]+ (build)? / v1.0-$";
  put(workspace.root, "spec.md", "## Goal\nExport data.\n\n## Behavior\nWrite a file.\n");
  put(workspace.root, "issues/01-export-data.md", `# Export\n\n${label}: none\n`);
  put(workspace.root, "issues/02-review-export.md", `# Review\n\n${label}: 01\n`);
  const options = ["--section=Goal", "--section", "Behavior", `--blocker-label=${label}`];
  expect(run(workspace, ...options).status).toBe(0);
  put(workspace.root, "issues/02-review-export.md", "# Review\n\nNeeds Z build / v1x0-$: 01\n");
  const rejected = run(workspace, ...options);
  expect(rejected.status).toBe(1);
  expect(rejected.output).toContain(`missing blocker line for "${label}"`);
});

test("graph options reject repeated singleton flags, missing values, and unexpected arguments", () => {
  const workspace = createWorkspace();
  for (const options of [
    ["--spec", workspace.spec], ["--tickets="], ["--section"], ["--section="],
    ["--blocker-label", "--help"], ["--id-pattern", "["], ["--blocker-label", "Invalid: label"],
    ["--blocker-label", "First", "--blocker-label=Second"], ["unexpected"], ["--", "unexpected"],
  ]) {
    const result = run(workspace, ...options);
    expect(result.status).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Usage:");
  }
});

test("invalid CLI arguments use the documented usage exit code", () => {
  const workspace = createWorkspace();
  const result = runCli("--spec", workspace.spec, "--tickets", workspace.tickets, "--unknown", "value");

  expect(result.status).toBe(2);
  expect(result.stdout).toBe("");
  expect(result.output).toContain("Usage: bun scripts/validate-spec-tickets.ts");
});

test("CLI help and validation diagnostics preserve their output streams and exit codes", () => {
  const help = runCli("--help");
  expect(help.status).toBe(0);
  expect(help.stderr).toBe("");
  expect(help.output).toContain("Usage: bun scripts/validate-spec-tickets.ts");
  const workspace = createWorkspace();
  const pass = runCli("--spec", workspace.spec, "--tickets", workspace.tickets);
  expect(pass.status).toBe(0);
  expect(pass.output).toContain("PASS spec/ticket graph: 1 ticket");
  put(workspace.root, "issues/01-export-data.md", "# Export data\n\nBlocked by: 99\n");
  const failure = runCli("--spec", workspace.spec, "--tickets", workspace.tickets);
  expect(failure.status).toBe(1);
  expect(failure.stdout).toBe("");
  expect(failure.output).toContain('blocker reference "99" does not match a ticket identifier');
});
