import { afterEach, expect, test } from "bun:test";
import { appendFileSync, cpSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runCli } from "../cli/cli.ts";
import { checkDocsLinks } from "../scripts/docs-links.ts";
import { materializeDocsData, verifyDocsParity } from "../scripts/docs-sync.ts";
import { createAuditRunRuntime, runLeanAudit } from "../skills/engineering/formal-verification/scripts/lean-audit.ts";
import { VERIFIED_LEAN_VERSIONS } from "../skills/engineering/formal-verification/scripts/preflight.ts";
import { evaluateFactsDocument } from "../skills/engineering/formal-verification/scripts/report.ts";
import { cleanupWorkspaces, createSandbox, createWorkspace, readRepoVersion, repoRoot } from "./helpers/cli-workspace.ts";
import { makeBaseFacts } from "./helpers/lean-audit-fixtures.ts";

// Pages opts in after it has installed its pinned Zola. The ordinary suite needs only Bun.
const siteTest = process.env.CSTACKED_TEST_ZOLA === "1" ? test : test.skip;
const previewBase = "https://example.test/preview/CStacked";
afterEach(cleanupWorkspaces);

function fixture() {
  const root = createSandbox("cstacked-docs-build-");
  for (const path of ["package.json", "skills", "documentation"]) {
    cpSync(join(repoRoot, path), join(root, path), {
      recursive: true,
      filter: (src) => src !== join(repoRoot, "documentation/public"),
    });
  }
  return root;
}

function build(root: string) {
  const result = Bun.spawnSync(["zola", "--root", "documentation", "build", "--base-url", previewBase], { cwd: root });
  if (result.exitCode !== 0) throw new Error(result.stderr.toString() + result.stdout.toString());
  const output = join(root, "documentation/public");
  const baseline = JSON.parse(readFileSync(join(root, "documentation/published-links.json"), "utf8"));
  expect(checkDocsLinks(output, previewBase, baseline).issues).toEqual([]);
  return (page: string) => readFileSync(join(output, page, "index.html"), "utf8");
}

function readJsonScript(html: string, id: string) {
  const match = html.match(new RegExp(`<script id="${id}" type="application/json">([\\s\\S]*?)</script>`));
  if (!match) throw new Error(`Missing JSON island #${id}`);
  return JSON.parse(match[1]);
}

function installCommands(html: string, version: string) {
  const commands: string[] = [];
  let workflowCopyLabel: string | null = null;
  new HTMLRewriter().on("button[data-copy]", { element(button) {
    const cmd = button.getAttribute("data-copy");
    if (cmd?.startsWith("bunx ")) commands.push(cmd);
    if (cmd?.includes("--skill implement-ticket")) workflowCopyLabel = button.getAttribute("aria-label");
  } }).transform(html);
  expect(commands).toEqual([
    `bunx cstacked@${version} install --skill implement-spec --agent universal`,
    `bunx cstacked@${version} install --skill implement-spec --skill implement-ticket --agent universal`,
  ]);
  expect<string | null>(workflowCopyLabel).toBe("Copy Install both required skills");
  const section = html.slice(html.indexOf(commands[0]), html.lastIndexOf(commands[1]));
  expect(section).toContain("To use implement-spec, the agent must have access to implement-ticket, even for serial execution.");
  expect(section).toContain("The review-code skill is optional. For a review, make sure that the agent can access review-code.");
  return commands;
}

siteTest("Tera components render in templates and Markdown", () => {
  const root = fixture();
  appendFileSync(join(root, "documentation/content/docs/workflows.md"), `

{% <docs.terminal label='Example "command"' sigil=""> %}
echo "<file>" & data
echo next
{% </docs.terminal> %}
`);
  const page = build(root);
  const handoff = page("docs/workflows");
  const escapedCommand = "echo &quot;&lt;file&gt;&quot; &amp; data\necho next";
  expect(handoff).toContain(`data-copy="${escapedCommand}" aria-label="Copy Example &quot;command&quot;"`);
  expect(handoff).toContain(`<span class="t-prompt"></span>${escapedCommand}</div>`);

  const guide = page("docs/installation");
  expect(guide).toContain(`data-copy="bunx cstacked@${readRepoVersion()} install --yes"`);
  expect(guide).toContain('\n<div class="doc-callout">The native <code>cstacked</code>');
  expect(guide).not.toMatch(/<p>\s*<div class="doc-callout">/);

  const home = page("");
  expect(home).toContain('<figure class="dark-photo-plate"');
  expect(home).toContain('aria-controls="authority-notes"');
  expect(home).toContain('<span class="t-prompt">&gt; </span><span id="wb-ins-prompt">');
  expect(page("cli")).toContain('data-nav="cli" aria-current="page"');
  expect(page("skills")).toContain(`"docsSkillsBase": "${previewBase}/docs/skills/"`);
});

siteTest("the manual and explorer offer the same single and workflow installs", async () => {
  const page = build(fixture());
  const commands = installCommands(page("docs/skills/implement-spec"), readRepoVersion());
  const explorer = page("skills/implement-spec");
  expect(installCommands(explorer, readRepoVersion())).toEqual(commands);
  expect(explorer).toContain('data-workflow-install="implement-spec">');
  expect(page("skills/implement-ticket")).toContain('data-workflow-install="implement-spec" hidden>');
  expect(page("docs/skills/implement-ticket")).not.toContain(commands[1]);

  // Use the rendered arguments with the local CLI. Never launch bunx or a shell.
  for (const [index, command] of commands.entries()) {
    const { projectDir, homeDir } = createWorkspace();
    const code = await runCli(command.split(" ").slice(2), {
      packageRoot: repoRoot, cwd: projectDir, homeDir, env: {}, isInteractive: false,
    });
    expect(code).toBe(0);
    expect(readdirSync(join(projectDir, ".agents/skills")).sort()).toEqual(
      index === 0 ? ["implement-spec"] : ["implement-spec", "implement-ticket"],
    );
    expect(readdirSync(homeDir)).toEqual([]);
  }
});

siteTest("the Explorer and manual explain bounded checks and the Lean audit results", async () => {
  const page = build(fixture());
  const { projectDir, root } = createWorkspace();
  const file = join(projectDir, "Demo.lean");
  writeFileSync(file, "theorem Demo.addZero (n : Nat) : n + 0 = n := rfl\n");
  const missing = await runLeanAudit(["--file", file, "--theorem", "Demo.addZero", "--out", join(root, "out")], {
    runtime: createAuditRunRuntime({ environment: { env: { PATH: "" } } }),
  });
  expect(missing.exitCode).toBe(2);
  expect(missing.stderr).toMatch(/^BLOCKED: .*lean.*lake/i);

  for (const [route, selector] of [
    ["skills/formal-verification", "#skill-inspector"],
    ["docs/skills/formal-verification", "#docs-article"],
  ] as const) {
    // Exclude the page metadata and the JSON catalog shared by all skills.
    let text = "";
    new HTMLRewriter().on(selector, { text(chunk) { text += chunk.text; } }).transform(page(route));
    expect(text, route).toContain("explicit bounds");
    expect(text, route).toContain("audit an existing Lean 4 theorem");
    expect(text, route).toContain("CStacked v0.0.3 does not include the Lean audit scripts.");
    expect(text, route).toContain("scripts/lean-audit.ts");
    expect(text, route).toContain("Use formal-verification to audit Demo.addZero in Demo.lean");
    expect(text, route).toContain(`local Lean ${VERIFIED_LEAN_VERSIONS[0]} and Lake`);
    expect(text, route).toContain("BLOCKED if a tool is missing");
    expect(text, route).toContain("does not install tools automatically");
    expect(text, route).toMatch(/kernel replay.*leanchecker --fresh.*separately from elaboration/);
    for (const [status, condition] of [
      ["unavailable", "replay is unavailable"],
      ["rejected", "the kernel rejects a declaration in the module or its imports"],
      ["failed", "the checker crashes or times out"],
    ] as const) {
      const { document } = evaluateFactsDocument(makeBaseFacts({ replay: { status } }));
      expect(text, route).toMatch(new RegExp(`${condition}[^.]*${document.verdict}`));
    }
  }
});

siteTest("the workbench routes the Explorer prompts and links each audit to the right evidence", async () => {
  const home = build(fixture())("");
  const catalog = readJsonScript(home, "site-catalog");
  const data = readJsonScript(home, "workbench-data");
  expect(catalog.urls.cli).toBe(`${previewBase}/cli/`);
  // @ts-expect-error — pure ESM .js module without .d.ts
  const router = await import("../documentation/static/js/core/router-engine.js");
  // @ts-expect-error — pure ESM .js module without .d.ts
  const search = await import("../documentation/static/js/core/catalog-query.js");
  const config = { ...data, compiledRules: router.compileRouterRules(data.routerRules) };
  const route = (prompt: string) => router.simulateRoute(prompt, config).route;
  const byId = new Map<string, { example: string }>(catalog.skills.map((s: { id: string }) => [s.id, s]));
  expect(byId.size).toBe(34);
  for (const [id, skill] of byId) {
    const { steps } = route(skill.example);
    const automatic = steps.filter((step: { gated?: boolean }) => !step.gated);
    expect(automatic.map((step: { id: string }) => step.id), id).toEqual([id === "merge-pr" ? "prepare-pr" : id]);
    if (id === "merge-pr") expect(steps[1]).toMatchObject({ id, gated: true });
  }
  expect(route("How do I use merge-pr?").steps[0].id).toBe("cstacked");
  expect(route("Which skill can audit a Lean 4 theorem?").steps[0].id).toBe("cstacked");
  expect(route("merge PR #123 now").steps[1]).toMatchObject({ id: "merge-pr", gated: true });
  expect(route("compare PR bodies").steps[0].guide).toBe("closures");
  expect(route("resume from a checkpoint").steps[0].guide).toBe("resume");

  const guides = new Map<string, string>();
  const tabs: string[] = [];
  new HTMLRewriter().on('.wb-tab', { element(el) {
    tabs.push(el.getAttribute('data-scenario')!);
  } }).on('[data-try-route]', { element(el) {
    expect(route(el.getAttribute('data-try-route')!).steps[0].id).not.toBe('formal-verification');
  } }).transform(home);
  expect(tabs).toEqual(['feature', 'regression', 'review', 'takeover']);
  new HTMLRewriter().on("[data-wb-guide]", { element(el) {
    guides.set(el.getAttribute("data-wb-guide")!, el.getAttribute("href")!);
  } }).transform(home);
  const inspect = (prompt: string) => router.buildInspectorViewModel(route(prompt), 0, byId, data.ui);
  const source = inspect(byId.get("formal-verification")!.example);
  const saved = inspect("recheck facts.json without Lean");
  const model = inspect("model retries");
  expect(source.step.input).toBe("--file Demo.lean --theorem Demo.addZero");
  expect(source.skill.authority).toContain(VERIFIED_LEAN_VERSIONS[0]);
  expect(saved.step.input).toBe("--facts facts.json");
  expect(saved.skill.example).toContain("--facts facts.json");
  expect(saved.skill.authority).toContain("no new evidence");
  expect(guides.get(source.guide)).toBe(`${previewBase}/docs/lean-audit/#source`);
  expect(guides.get(saved.guide)).toBe(`${previewBase}/docs/lean-audit/#saved`);
  expect(guides.get(model.guide)).toBe(`${previewBase}/docs/verification/`);
  expect(model.skill.example).not.toContain("Demo.lean");
  expect(inspect("audit Demo.lean and save facts.json").guide).toBe(source.guide);
  expect(inspect("reassess --facts facts.json from Demo.lean").guide).toBe(saved.guide);

  expect(search.filterSkills(catalog.skills, { query: "Lean audit" })).toMatchObject([{ id: "formal-verification" }]);
  const index = search.buildPaletteIndex(catalog);
  const defaults = search.queryPaletteItems(index, "");
  expect(defaults.filter((item: { group: string }) => item.group === "Workflow")
    .map((item: { actionTarget: { key: string } }) => item.actionTarget.key)).toEqual(tabs);
  const palette = search.queryPaletteItems(index, "Lean");
  const targets = palette.map((item: { actionTarget: unknown }) => item.actionTarget);
  expect(targets).toContainEqual({ type: "navigate", url: `${previewBase}/docs/lean-audit/` });
  for (const key of ["lean-source", "lean-facts"]) {
    expect(targets).toContainEqual({ type: "workflow", key, homeUrl: `${previewBase}/` });
  }
});

siteTest("a release bump updates live commands and labels while preserving historical examples", async () => {
  const root = fixture();
  const originalVersion = readRepoVersion();
  const version = "9.8.7";
  const pkgSpec = `cstacked@${version}`;
  const pkg = join(root, "package.json");
  writeFileSync(pkg, JSON.stringify({ ...JSON.parse(readFileSync(pkg, "utf8")), version }));
  materializeDocsData(root);
  expect(verifyDocsParity(root).issues.map(issue => issue.code)).toEqual(["config-version-drift"]);
  const path = join(root, "documentation/config.toml");
  writeFileSync(path, readFileSync(path, "utf8").replace(`version = "v${readRepoVersion()}"`, `version = "v${version}"`));
  expect(verifyDocsParity(root).issues).toEqual([]);
  const page = build(root);

  // Shell labels & historical example
  const manual = page("docs/installation");
  expect(manual).toMatch(/class="version-link"[^>]+aria-label="CStacked v9\.8\.7 on GitHub">\s*<span>v9\.8\.7<\/span>/);
  expect(manual).toContain('<span class="colophon-edition">EDITION v9.8.7 · 34 SKILLS · OFFLINE MANUAL</span>');
  expect(manual).toContain("In <code>0.0.3</code>, files under");
  expect(manual).toContain(`Version <code>${version}</code> has no runtime dependencies and sends no telemetry.`);
  expect(manual).toContain(`data-copy="bunx ${pkgSpec} install --yes"`);
  const audit = page("docs/lean-audit");
  const auditInstall = `data-copy="bunx ${pkgSpec} install --skill formal-verification --agent universal"`;
  expect(manual).not.toContain(auditInstall);
  expect(audit).toContain(auditInstall);
  expect(audit).toContain("CStacked v0.0.3 does not include them.");
  expect(audit).toContain(`The source tree for CStacked <code>${version}</code> includes the audit scripts.`);
  expect(manual).toContain('data-copy="bunx skills add Celestial-0/CStacked"');

  // Overview hero, authority items, install banner, and unversioned GitHub route
  const home = page("");
  expect(home).toContain(`data-copy="bunx ${pkgSpec} install"`);
  expect(home).toContain(`Native npm CLI · v${version}`);
  expect(home).toContain(`Reference-only in v${version}.`);
  expect(home).toContain(`<span class="boundary-code">${pkgSpec}</span>`);
  expect(home).toContain('data-copy="bunx skills add Celestial-0/CStacked"');

  // Palette catalog labels
  const catalog = readJsonScript(home, "site-catalog");
  expect(catalog.shell.palette.tool_sub).toContain(pkgSpec);
  const installDoc = catalog.docs.find((d: { url: string }) => d.url.includes("/docs/installation/"));
  expect(installDoc?.sub).toContain(pkgSpec);

  // Manual CLI reference & quickstart
  const cliRef = page("docs/cli");
  expect(cliRef).toContain(`<h1>CLI reference (${pkgSpec}).</h1>`);
  expect(cliRef).toContain(`data-copy="bunx ${pkgSpec} list"`);
  for (const action of ["status", "restore", "uninstall"]) {
    expect(cliRef).toContain(`data-copy="bunx ${pkgSpec} ${action} --skill tdd --agent universal"`);
  }
  expect(cliRef).toContain("Without <code>--agent</code>, <code>restore</code> and <code>uninstall</code> can affect all agent targets in the current project");
  expect(cliRef).toContain("can also remove untracked copies");
  const quickstart = page("docs/quickstart");
  expect(quickstart).toContain(`Install with Bun (pinned to v${version})`);
  expect(quickstart).toContain(`data-copy="bunx ${pkgSpec} install"`);
  expect(quickstart).toContain(`data-copy="npx ${pkgSpec} install"`);

  // Interactive CLI Builder page, recipes, and JSON island
  const cliHtml = page("cli");
  expect(cliHtml).toContain(`Native CLI (<code>${pkgSpec}</code>)`);
  expect(cliHtml).toContain(`data-copy="bunx ${pkgSpec} status --agent universal"`);
  expect(cliHtml).toContain(`data-copy="bunx ${pkgSpec} list"`);
  const cliData = readJsonScript(cliHtml, "cli-data");
  expect(cliData.explain.pkg_version).toBe(pkgSpec);
  expect(cliData.explain.v_adapters).toContain(`v${version}`);

  // Manual & Explorer commands including Explorer -> CLI Builder handoff
  installCommands(page("docs/skills/implement-spec"), version);
  const explorerHtml = page("skills/implement-spec");
  installCommands(explorerHtml, version);
  for (const { id } of catalog.skills) {
    const command = `data-copy="bunx ${pkgSpec} install --skill ${id} --agent universal"`;
    expect(page(`skills/${id}`)).toContain(command);
    expect(page(`docs/skills/${id}`)).toContain(command);
  }
  const skillsData = readJsonScript(explorerHtml, "skills-data");
  expect(skillsData.ui.installPrefix).toBe(`bunx ${pkgSpec} install --skill `);

  const handoffMatch = explorerHtml.match(/id="ins-send-to-cli"\s+href="([^"]+)"/);
  expect(handoffMatch?.[1]).toBe(`${previewBase}/cli/?skill=implement-spec`);
  const handoffSearch = new URL(handoffMatch![1], previewBase).search;
  // @ts-expect-error — pure ESM .js module without .d.ts
  const cliMod = await import("../documentation/static/js/core/cli-command.js");
  const hydrated = cliMod.hydrateCliStateFromSearch(
    cliMod.createInitialCliState(cliData.defaultDir),
    handoffSearch,
    catalog.skills.map((s: { id: string }) => s.id),
  );
  const vm = cliMod.buildCliViewModel(hydrated, {
    ...cliData,
    agentOrder: ["universal", "codex", "claude-code", "opencode", "cursor"],
    categoryOrder: ["engineering", "communication", "root"],
  });
  expect(vm.cmd).toBe(`bunx ${pkgSpec} install --agent universal --skill implement-spec`);
  expect(vm.visibility.showAddCompanion).toBe(true);
  expect(cliData.workflow.companion).toBe("implement-ticket");
  expect(vm.statusCmd).toBe(`bunx ${pkgSpec} status --agent universal`);
  expect(vm.listCmd).toBe(`bunx ${pkgSpec} list`);
  expect(readRepoVersion()).toBe(originalVersion);
});
