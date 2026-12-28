import { afterEach, describe, expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runCli } from '../cli/cli.ts';
import { cleanupWorkspaces, createWorkspace, repoRoot } from './helpers/cli-workspace.ts';
import { addEl, createEvent, installFakeDom } from './helpers/fake-dom.ts';
import {
  buildCliViewModel,
  createInitialCliState,
  filterSkillIds,
  formatDirArg,
  hydrateCliStateFromSearch,
  orderedFromSet,
  // @ts-expect-error — pure ESM .js module without .d.ts
} from '../documentation/static/js/core/cli-command.js';
// @ts-expect-error — pure ESM .js module without .d.ts
import { initCLI } from '../documentation/static/js/features/cli.js';
import {
  buildInspectorViewModel,
  compileRouterRules,
  getStepStatusTag,
  resolveInitialRouteAction,
  simulateRoute,
  // @ts-expect-error — pure ESM .js module without .d.ts
} from '../documentation/static/js/core/router-engine.js';
import {
  buildExplorerUrl,
  buildPaletteIndex,
  buildPaletteResults,
  filterSkills,
  groupPaletteItems,
  hydrateSkillsFiltersFromSearch,
  queryPaletteItems,
  reconcileExplorerState,
  resolveSelectedSkillId,
  // @ts-expect-error — pure ESM .js module without .d.ts
} from '../documentation/static/js/core/catalog-query.js';
import {
  initSkills,
  // @ts-expect-error — pure ESM .js module without .d.ts
} from '../documentation/static/js/features/skills.js';
import {
  initShell,
  // @ts-expect-error — pure ESM .js module without .d.ts
} from '../documentation/static/js/features/shell.js';
import {
  createCopyController,
  // @ts-expect-error — pure ESM .js module without .d.ts
} from '../documentation/static/js/core/copy-controller.js';
import {
  copyText,
  resetCopyState,
  syncCopyValue,
  // @ts-expect-error — pure ESM .js module without .d.ts
} from '../documentation/static/js/features/dom.js';

const CLI_EXPLAIN = {
  pkg_version: 'cstacked@0.0.3',
  github_cmd_suffix: 'skills add Celestial-0/CStacked',
  github_bar: 'GitHub skills CLI',
  native_bar_prefix: 'cstacked · ',
  incomplete_bar_prefix: 'Incomplete · ',
  v_cmd_incomplete: 'Complete selection',
  k_writer: 'Writer',
  v_writer: 'skills CLI',
  k_collection: 'Collection',
  v_collection: 'CStacked',
  k_interop: 'Interop',
  v_interop: 'Standard',
  k_adapters: 'Adapters',
  v_adapters: 'Included',
  k_runtime: 'Runtime',
  v_runtime_bun: 'Bun',
  v_runtime_node: 'Node',
  k_behavior: 'Behavior',
  v_behavior_list: 'Lists skills',
  k_scope: 'Scope',
  v_scope_global: 'Global',
  v_scope_dir_prefix: 'Custom dir: ',
  v_scope_project: 'Project',
  k_hosts: 'Hosts',
  v_hosts_prompt: 'Interactive prompt (Enter selects universal)',
  v_hosts_install_yes: 'universal default (--yes)',
  v_hosts_status_all: 'All agent targets (read-only)',
  v_hosts_maintenance_empty: 'Select at least one --agent target',
  k_selection: 'Selection',
  v_selection_cat_prefix: 'Categories: ',
  v_selection_cat_empty: 'No categories selected',
  v_selection_skills_empty: 'No skills selected',
  v_selection_skill_singular: ' skill: ',
  v_selection_skill_plural: ' skills: ',
  v_selection_all: 'All skills',
  k_safeguards: 'Safeguards',
  v_safeguards_force: 'Force overwrite',
  v_safeguards_yes: 'Auto-confirm',
  v_safeguards_default: 'Prompt on conflict',
  k_guarantees: 'Guarantees',
  v_guarantees: 'Idempotent',
};

describe('cli-command core', () => {
  test('formatDirArg trims, falls back to defaultDir, and quotes/escapes spaces', () => {
    expect(formatDirArg('', '.agents/skills')).toEqual({
      cleanDir: '.agents/skills',
      quoted: '.agents/skills',
    });
    expect(formatDirArg('  custom/dir  ', '.agents/skills')).toEqual({
      cleanDir: 'custom/dir',
      quoted: 'custom/dir',
    });
    expect(formatDirArg('path with "quotes" and spaces', '.agents/skills')).toEqual({
      cleanDir: 'path with "quotes" and spaces',
      quoted: '"path with \\"quotes\\" and spaces"',
    });
  });

  test('orderedFromSet preserves order array and appends extra items', () => {
    const set = new Set(['claude', 'extra', 'universal']);
    expect(orderedFromSet(set, ['universal', 'codex', 'claude'])).toEqual([
      'universal',
      'claude',
      'extra',
    ]);
  });

  test('filterSkillIds performs case-insensitive substring filtering', () => {
    const ids = ['frame-problem', 'prepare-pr', 'merge-pr'];
    expect(filterSkillIds(ids, '')).toEqual(ids);
    expect(filterSkillIds(ids, '  PR ')).toEqual(['frame-problem', 'prepare-pr', 'merge-pr']);
    expect(filterSkillIds(ids, 'merge')).toEqual(['merge-pr']);
  });

  test('CLI Builder adds the companion on request and clears --force when the selection changes', () => {
    const dom = installFakeDom({ url: 'https://example.test/cli/?skill=implement-spec' });
    try {
      const { doc } = dom;
      const cli = addEl(doc, doc.body, 'section', { id: 'cli' });
      const config = {
        explain: CLI_EXPLAIN,
        workflow: { skill: 'implement-spec', companion: 'implement-ticket' },
        lean: { skill: 'formal-verification' },
      };
      addEl(doc, cli, 'script', { id: 'cli-data', textContent: JSON.stringify(config) });
      const add = addEl(doc, cli, 'button', { id: 'cli-add-companion' });
      const filter = addEl(doc, cli, 'input', { id: 'cli-skill-filter' });
      const chips = addEl(doc, cli, 'div', { id: 'cli-skill-chips' });
      const lean = addEl(doc, cli, 'p', { id: 'cli-lean-requirements' });
      const force = addEl(doc, cli, 'input', { id: 'cli-flag-force' });
      const copy = addEl(doc, cli, 'button', { id: 'cli-copy-main' });
      const status = addEl(doc, cli, 'button', { id: 'cli-copy-status' });
      const restore = addEl(doc, cli, 'button', { 'data-cli-action': 'restore' });
      initCLI({ skills: [
        { id: 'implement-spec' }, { id: 'implement-ticket', keywords: 'isolated commits' },
        { id: 'formal-verification', keywords: 'Lean 4 proof audit' },
      ] });

      const install = `bunx ${CLI_EXPLAIN.pkg_version} install --agent universal --skill implement-spec`;
      expect(copy.dataset.copy).toBe(install);
      expect(add.hidden).toBe(false);
      force.checked = true;
      force.dispatchEvent(createEvent('change'));
      expect(copy.dataset.copy).toBe(`${install} --force`);
      add.click();
      expect(force.checked).toBe(false);
      expect(add.hidden).toBe(true);
      expect(doc.activeElement?.dataset.cliSkill).toBe('implement-ticket');
      expect(copy.dataset.copy).toBe(`${install} --skill implement-ticket`);

      filter.value = 'commits';
      filter.dispatchEvent(createEvent('input'));
      expect(chips.children.map(btn => btn.dataset.cliSkill)).toEqual(['implement-ticket']);
      filter.value = 'Lean audit';
      filter.dispatchEvent(createEvent('input'));
      expect(chips.children.map(btn => btn.dataset.cliSkill)).toEqual(['formal-verification']);
      expect(lean.hidden).toBe(true);
      chips.children[0].click();
      expect(lean.hidden).toBe(false);
      restore.click();
      expect(lean.hidden).toBe(true);
      expect(copy.dataset.copy).toBe(`${install.replace(' install ', ' restore ')} --skill implement-ticket --skill formal-verification`);
      expect(status.dataset.copy).toBe(copy.dataset.copy.replace(' restore ', ' status '));
    } finally {
      dom.restore();
    }
  });

  test('invalid custom directories disable both copy actions without falling back to another target', () => {
    const state = createInitialCliState('./my-agent/skills');
    state.scope = 'dir';
    state.action = 'uninstall';
    const config = { explain: CLI_EXPLAIN };
    for (const dir of ['', '  ', '/', 'C:\\', '--global', 'a&b', 'a"b', '$HOME/skills', 'a\nb']) {
      state.dir = dir;
      expect(buildCliViewModel(state, config), dir).toMatchObject({
        cmd: '', statusCmd: '', canCopy: false, visibility: { showDirError: true },
      });
    }
    state.dir = 'C:\\Agent workspace\\skills\\';
    expect(buildCliViewModel(state, config).cmd).toBe(`bunx ${CLI_EXPLAIN.pkg_version} uninstall --dir "C:\\Agent workspace\\skills"`);
  });

  test('hydrateCliStateFromSearch selects matching skill and switches to native install skills mode', () => {
    const initial = createInitialCliState('.agents/skills');
    const hydrated = hydrateCliStateFromSearch(initial, '?skill=diagnose', ['diagnose', 'tdd']);
    expect(hydrated.route).toBe('native');
    expect(hydrated.action).toBe('install');
    expect(hydrated.subset).toBe('skills');
    expect(hydrated.skills.has('diagnose')).toBe(true);

    const unchanged = hydrateCliStateFromSearch(initial, '?skill=unknown', ['diagnose', 'tdd']);
    expect(unchanged.subset).toBe('all');
    expect(unchanged.skills.size).toBe(0);
  });

  test('buildCliViewModel builds native install command with flags and dir quoting', () => {
    const state = createInitialCliState('.agents/skills');
    state.scope = 'dir';
    state.dir = 'my skills/dir';
    state.subset = 'skills';
    state.skills.add('diagnose');
    state.yes = true;
    state.force = true;

    const vm = buildCliViewModel(state, {
      explain: CLI_EXPLAIN,
      defaultDir: '.agents/skills',
      agentOrder: ['universal', 'claude'],
      categoryOrder: ['engineering', 'communication'],
    });

    expect(vm.cmd).toBe(
      'bunx cstacked@0.0.3 install --dir "my skills/dir" --skill diagnose --yes --force'
    );
    expect(vm.statusCmd).toBe('bunx cstacked@0.0.3 status --dir "my skills/dir"');
    expect(vm.listCmd).toBe('bunx cstacked@0.0.3 list');
    expect(vm.visibility.showForceWarning).toBe(true);
    expect(vm.visibility.showFlagsWrap).toBe(true);
  });

  test('buildCliViewModel suppresses --yes, --force, and showForceWarning for read-only actions', () => {
    const state = createInitialCliState('.agents/skills');
    state.action = 'status';
    state.yes = true;
    state.force = true;

    const vm = buildCliViewModel(state, {
      explain: CLI_EXPLAIN,
      defaultDir: '.agents/skills',
      agentOrder: ['universal'],
      categoryOrder: ['engineering'],
    });

    expect(vm.cmd).toBe('bunx cstacked@0.0.3 status --agent universal');
    expect(vm.visibility.showFlagsWrap).toBe(false);
    expect(vm.visibility.showForceWarning).toBe(false);
  });

  test('buildCliViewModel handles github route', () => {
    const state = createInitialCliState('.agents/skills');
    state.route = 'github';
    state.runner = 'npx';

    const vm = buildCliViewModel(state, {
      explain: CLI_EXPLAIN,
      defaultDir: '.agents/skills',
      agentOrder: ['universal'],
      categoryOrder: ['engineering'],
    });

    expect(vm.cmd).toBe('npx skills add Celestial-0/CStacked');
    expect(vm.outputLabel).toBe('GitHub skills CLI');
    expect(vm.visibility.showNativeOptions).toBe(false);
    expect(vm.visibility.showGithubNote).toBe(true);
    expect(vm.canCopy).toBe(true);
  });

  test('blocks empty category, empty skill IDs, and empty agent targets on mutating maintenance actions', () => {
    const cfg = {
      explain: CLI_EXPLAIN,
      defaultDir: '.agents/skills',
      agentOrder: ['universal', 'codex'],
      categoryOrder: ['engineering', 'root'],
    };

    // For uninstall --yes, clear the last target and category.
    const uninstallEmpty = createInitialCliState('.agents/skills');
    uninstallEmpty.action = 'uninstall';
    uninstallEmpty.yes = true;
    uninstallEmpty.agents = new Set();
    uninstallEmpty.subset = 'category';
    uninstallEmpty.categories = new Set();

    const uvm = buildCliViewModel(uninstallEmpty, cfg);
    expect(uvm.canCopy).toBe(false);
    expect(uvm.cmd).toBe('');
    expect(uvm.displayCmd).toBe('Complete selection');
    expect(uvm.outputLabel).toBe('Incomplete · uninstall');
    expect(uvm.explain).toContainEqual(['Hosts', 'Select at least one --agent target']);
    expect(uvm.explain).toContainEqual(['Selection', 'No categories selected']);
    // The status command can still check all targets without a filter.
    expect(uvm.statusCmd).toBe('bunx cstacked@0.0.3 status');

    // Even for all skills, the builder requires a target for restore.
    const restoreEmpty = createInitialCliState('.agents/skills');
    restoreEmpty.action = 'restore';
    restoreEmpty.agents = new Set();
    restoreEmpty.subset = 'all';
    const rvm = buildCliViewModel(restoreEmpty, cfg);
    expect(rvm.canCopy).toBe(false);
    expect(rvm.cmd).toBe('');
    expect(rvm.explain).toContainEqual(['Hosts', CLI_EXPLAIN.v_hosts_maintenance_empty]);

    // For installation by skill ID, the user must select at least one skill.
    const skillsEmpty = createInitialCliState('.agents/skills');
    skillsEmpty.subset = 'skills';
    skillsEmpty.skills = new Set();
    const svm = buildCliViewModel(skillsEmpty, cfg);
    expect(svm.canCopy).toBe(false);
    expect(svm.cmd).toBe('');
    expect(svm.explain).toContainEqual(['Selection', CLI_EXPLAIN.v_selection_skills_empty]);

    // With one target and all skills selected, the user can copy the uninstall command.
    const uninstallScoped = createInitialCliState('.agents/skills');
    uninstallScoped.action = 'uninstall';
    uninstallScoped.yes = true;
    uninstallScoped.agents = new Set(['universal']);
    uninstallScoped.subset = 'all';
    const scvm = buildCliViewModel(uninstallScoped, cfg);
    expect(scvm.canCopy).toBe(true);
    expect(scvm.cmd).toBe('bunx cstacked@0.0.3 uninstall --agent universal --yes');

    // For a custom directory, --dir specifies the target.
    const uninstallDir = createInitialCliState('.agents/skills');
    uninstallDir.action = 'uninstall';
    uninstallDir.scope = 'dir';
    uninstallDir.agents = new Set();
    uninstallDir.subset = 'all';
    const dvm = buildCliViewModel(uninstallDir, cfg);
    expect(dvm.canCopy).toBe(true);
    expect(dvm.cmd).toBe('bunx cstacked@0.0.3 uninstall --dir .agents/skills');

    // The list command ignores both filters.
    const listState = createInitialCliState('.agents/skills');
    listState.action = 'list';
    listState.agents = new Set();
    listState.subset = 'category';
    listState.categories = new Set();
    const lvm = buildCliViewModel(listState, cfg);
    expect(lvm.canCopy).toBe(true);
    expect(lvm.cmd).toBe('bunx cstacked@0.0.3 list');
  });

  test('explains install prompt vs --yes universal default and unfiltered status accurately', () => {
    const cfg = {
      explain: CLI_EXPLAIN,
      defaultDir: '.agents/skills',
      agentOrder: ['universal', 'codex'],
      categoryOrder: ['engineering', 'root'],
    };

    const installPrompt = createInitialCliState('.agents/skills');
    installPrompt.action = 'install';
    installPrompt.agents = new Set();
    installPrompt.yes = false;
    const pvm = buildCliViewModel(installPrompt, cfg);
    expect(pvm.canCopy).toBe(true);
    expect(pvm.cmd).toBe('bunx cstacked@0.0.3 install');
    expect(pvm.explain).toContainEqual(['Hosts', 'Interactive prompt (Enter selects universal)']);

    const installYes = createInitialCliState('.agents/skills');
    installYes.action = 'install';
    installYes.agents = new Set();
    installYes.yes = true;
    const yvm = buildCliViewModel(installYes, cfg);
    expect(yvm.canCopy).toBe(true);
    expect(yvm.cmd).toBe('bunx cstacked@0.0.3 install --yes');
    expect(yvm.explain).toContainEqual(['Hosts', 'universal default (--yes)']);

    const statusAll = createInitialCliState('.agents/skills');
    statusAll.action = 'status';
    statusAll.agents = new Set();
    statusAll.subset = 'all';
    const svm = buildCliViewModel(statusAll, cfg);
    expect(svm.canCopy).toBe(true);
    expect(svm.cmd).toBe('bunx cstacked@0.0.3 status');
    expect(svm.explain).toContainEqual(['Hosts', 'All agent targets (read-only)']);
  });

  test('two-target CLI fixture confirms why empty uninstall filters must be blocked and scoped commands stay isolated', async () => {
    const capture = () => {
      const state = { out: '', err: '' };
      return {
        state,
        io: {
          stdout: (chunk: string) => { state.out += chunk; },
          stderr: (chunk: string) => { state.err += chunk; },
        },
      };
    };
    const cfg = {
      explain: CLI_EXPLAIN,
      defaultDir: '.agents/skills',
      agentOrder: ['universal', 'claude-code'],
      categoryOrder: ['engineering', 'root'],
    };

    // Without filters, uninstall --yes removes the clean copy from both targets without a prompt.
    const ws1 = createWorkspace();
    const io1 = { packageRoot: repoRoot, cwd: ws1.projectDir, homeDir: ws1.homeDir, env: {}, isInteractive: false, ...capture().io };
    expect(
      await runCli(['install', '--agent', 'universal', '--agent', 'claude-code', '--skill', 'diagnose', '--yes'], io1)
    ).toBe(0);
    expect(readdirSync(join(ws1.projectDir, '.agents/skills'))).toEqual(['diagnose']);
    expect(readdirSync(join(ws1.projectDir, '.claude/skills'))).toEqual(['diagnose']);
    expect(await runCli(['uninstall', '--yes'], io1)).toBe(0);
    expect(readdirSync(join(ws1.projectDir, '.agents/skills'))).toEqual([]);
    expect(readdirSync(join(ws1.projectDir, '.claude/skills'))).toEqual([]);

    // The builder blocks the empty selection. An explicit target limits removal to that target.
    const ws2 = createWorkspace();
    const cap2 = capture();
    const io2 = { packageRoot: repoRoot, cwd: ws2.projectDir, homeDir: ws2.homeDir, env: {}, isInteractive: false, ...cap2.io };
    expect(
      await runCli(['install', '--agent', 'universal', '--agent', 'claude-code', '--skill', 'diagnose', '--yes'], io2)
    ).toBe(0);

    const dom = installFakeDom();
    let command: string;
    try {
      const { doc } = dom;
      const container = addEl(doc, doc.body, 'section', { id: 'cli' });
      addEl(doc, container, 'script', { id: 'cli-data', textContent: JSON.stringify(cfg) });
      const action = addEl(doc, container, 'button', { 'data-cli-action': 'uninstall' });
      const target = addEl(doc, container, 'button', { 'data-cli-agent': 'universal' });
      const subset = addEl(doc, container, 'button', { 'data-cli-subset': 'category' });
      const category = addEl(doc, container, 'button', { 'data-cli-cat': 'engineering' });
      const yes = addEl(doc, container, 'input', { id: 'cli-flag-yes' });
      const output = addEl(doc, container, 'span', { id: 'cli-generated-cmd' });
      const copy = addEl(doc, container, 'button', { id: 'cli-copy-main' });
      const hints = addEl(doc, container, 'ul', { id: 'cli-explain-list' });
      initCLI({ skills: [{ id: 'diagnose' }] });
      action.click();
      subset.click();
      yes.checked = true;
      yes.dispatchEvent(createEvent('change'));
      target.click();
      category.click();
      expect(copy.disabled).toBe(true);
      expect(copy.dataset.copy).toBe('');
      expect(output.textContent).toBe(CLI_EXPLAIN.v_cmd_incomplete);
      expect(hints.innerHTML).toContain(CLI_EXPLAIN.v_hosts_maintenance_empty);
      expect(hints.innerHTML).toContain(CLI_EXPLAIN.v_selection_cat_empty);
      target.click();
      expect(copy.disabled).toBe(true);
      category.click();
      expect(copy.disabled).toBe(false);
      command = copy.dataset.copy;
      expect(command).toBe(output.textContent);
      expect(command).toBe('bunx cstacked@0.0.3 uninstall --agent universal --category engineering --yes');
    } finally {
      dom.restore();
    }
    expect(await runCli(command.split(' ').slice(2), io2)).toBe(0);
    expect(readdirSync(join(ws2.projectDir, '.agents/skills'))).toEqual([]);
    expect(readdirSync(join(ws2.projectDir, '.claude/skills'))).toEqual(['diagnose']);

    // Without filters, status finds the remaining copy.
    const capStatus = capture();
    const statusState = createInitialCliState('.agents/skills');
    statusState.action = 'status';
    statusState.agents = new Set();
    const statusVm = buildCliViewModel(statusState, cfg);
    expect(await runCli(statusVm.cmd.split(' ').slice(2), { ...io2, ...capStatus.io })).toBe(0);
    expect(capStatus.state.out).toContain('diagnose');
    expect(capStatus.state.out).toContain('claude-code');

    // Without --agent, install --yes selects only the universal target.
    const ws3 = createWorkspace();
    const io3 = { packageRoot: repoRoot, cwd: ws3.projectDir, homeDir: ws3.homeDir, env: {}, isInteractive: false, ...capture().io };
    const installYesState = createInitialCliState('.agents/skills');
    installYesState.action = 'install';
    installYesState.agents = new Set();
    installYesState.subset = 'skills';
    installYesState.skills = new Set(['diagnose']);
    installYesState.yes = true;
    const installYesVm = buildCliViewModel(installYesState, cfg);
    expect(installYesVm.canCopy).toBe(true);
    expect(installYesVm.explain).toContainEqual(['Hosts', 'universal default (--yes)']);
    expect(await runCli(installYesVm.cmd.split(' ').slice(2), io3)).toBe(0);
    expect(readdirSync(join(ws3.projectDir, '.agents/skills'))).toEqual(['diagnose']);
    expect(readdirSync(join(ws3.projectDir))).not.toContain('.claude');
  });
});

afterEach(cleanupWorkspaces);

const WB_UI = {
  tag_explicit_active: 'EXPLICIT · ACTIVE',
  tag_explicit: 'EXPLICIT',
  tag_active: 'ACTIVE',
  tag_gate: 'GATE',
  rail_aria_blocked: 'blocked gate',
  rail_aria_stage: 'stage ',
  rail_aria_prefix: 'Inspect ',
  rail_caption_explicit: 'Explicit gate · ',
  handoff_gated: 'Requires explicit user invocation',
  handoff_arrow: ' via ',
  handoff_prepare_pr: 'Ready for review',
  handoff_terminal: 'Terminal step',
};

const WB_SCENARIOS = [
  {
    key: 'feature',
    label: 'Feature',
    status: 'Feature route',
    guard: '',
    note: 'Default feature route',
    limit: 'No merge',
    steps: [
      { id: 'frame-problem', artifact: 'problem.md', short: 'Frame' },
      { id: 'prepare-pr', artifact: 'pr.md', short: 'Prepare PR' },
      { id: 'merge-pr', artifact: 'merge', short: 'Merge', gated: true },
    ],
  },
];

describe('router-engine core', () => {
  test('resolveInitialRouteAction prioritizes ?try= over ?scenario= over default', () => {
    expect(resolveInitialRouteAction('?try=merge+my+pr&scenario=feature', WB_SCENARIOS)).toEqual({
      type: 'simulate',
      query: 'merge my pr',
    });
    expect(resolveInitialRouteAction('?scenario=feature', WB_SCENARIOS)).toEqual({
      type: 'scenario',
      key: 'feature',
    });
    expect(resolveInitialRouteAction('?scenario=missing', WB_SCENARIOS)).toEqual({
      type: 'scenario',
      key: 'feature',
    });
  });

  test('simulateRoute uses literal {q} replacement without interpreting $& or $1', () => {
    const compiledRules = compileRouterRules([
      {
        pattern: 'merge',
        label: 'Merge guard',
        status: 'Guarded',
        guard: '<strong>Blocked</strong>',
        note_template: 'Query was: {q}',
        base_scenario: 'feature',
      },
    ]);
    const scenariosByKey = new Map(WB_SCENARIOS.map((s) => [s.key, s]));
    const result = simulateRoute('merge $& $1 $$', {
      compiledRules,
      scenarios: WB_SCENARIOS,
      scenariosByKey,
      routerFallback: {
        base_scenario: 'feature',
        status: 'Fallback',
        note_template: 'Fallback: {q}',
      },
    });

    expect(result.type).toBe('route');
    if (result.type === 'route') {
      expect(result.route.note).toBe('Query was: merge $& $1 $$');
      expect(result.route.guard).toBe('<strong>Blocked</strong>');
    }
  });

  test('simulateRoute returns reset on empty query and fallback when no rule matches', () => {
    const compiledRules = compileRouterRules([{ pattern: '^merge$', status: 'G', note_template: '{q}' }]);
    const scenariosByKey = new Map(WB_SCENARIOS.map((s) => [s.key, s]));
    const cfg = {
      compiledRules,
      scenarios: WB_SCENARIOS,
      scenariosByKey,
      routerFallback: {
        base_scenario: 'feature',
        status: 'Fallback status',
        note_template: 'Fallback: {q}',
      },
    };

    expect(simulateRoute('   ', cfg)).toEqual({ type: 'reset', scenarioKey: 'feature' });

    const fb = simulateRoute('fix a bug', cfg);
    expect(fb.type).toBe('route');
    if (fb.type === 'route') {
      expect(fb.route.status).toBe('Fallback status');
      expect(fb.route.note).toBe('Fallback: fix a bug');
    }
  });

  test('getStepStatusTag and buildInspectorViewModel compute step tags, handoff, and trace', () => {
    const steps = WB_SCENARIOS[0].steps;
    const skillsById = new Map([
      ['frame-problem', { id: 'frame-problem', icon: 'compass', limitBadge: 'Safe', output: 'problem.md', authority: 'Read', example: 'frame', url: '/skills/frame-problem/', gateTier: 'standard', tone: 'default' }],
      ['prepare-pr', { id: 'prepare-pr', icon: 'git-pr', limitBadge: 'Gate', output: 'pr.md', authority: 'Branch', example: 'pr', url: '/skills/prepare-pr/', gateTier: 'readiness-gate', tone: 'teal' }],
      ['merge-pr', { id: 'merge-pr', icon: 'lock', limitBadge: 'Hard gate', output: 'merge', authority: 'Explicit', example: 'merge', url: '/skills/merge-pr/', gateTier: 'hard-gate', tone: 'brass' }],
    ]);

    expect(getStepStatusTag(steps[0], 0, 0, WB_UI, skillsById.get(steps[0].id))).toBe('ACTIVE');
    expect(getStepStatusTag(steps[1], 1, 0, WB_UI, skillsById.get(steps[1].id))).toBe('GATE');
    expect(getStepStatusTag(steps[2], 2, 0, WB_UI, skillsById.get(steps[2].id))).toBe('EXPLICIT');
    expect(getStepStatusTag(steps[2], 2, 2, WB_UI, skillsById.get(steps[2].id))).toBe('EXPLICIT · ACTIVE');

    const vm0 = buildInspectorViewModel(WB_SCENARIOS[0], 0, skillsById, WB_UI);
    expect(vm0).not.toBeNull();
    expect(vm0?.handoffText).toBe('prepare-pr via problem.md');
    expect(vm0?.canPrev).toBe(false);
    expect(vm0?.canNext).toBe(true);
    expect(vm0?.trace.hasBlockedGate).toBe(true);
    expect(vm0?.trace.autoTotal).toBe(2);
    expect(vm0?.rail.nodes).toMatchObject([
      { id: 'frame-problem', gated: false },
      { id: 'prepare-pr', gated: false },
      { id: 'merge-pr', gated: true },
    ]);

    const vm1 = buildInspectorViewModel(WB_SCENARIOS[0], 1, skillsById, WB_UI);
    expect(vm1?.handoffText).toBe('Ready for review');
    expect(vm1?.glyphClass).toBe('phase-glyph is-teal');
    expect(vm1?.badgeClass).toBe('badge badge-teal');

    const vm2 = buildInspectorViewModel(WB_SCENARIOS[0], 2, skillsById, WB_UI);
    expect(vm2?.handoffText).toBe('Requires explicit user invocation');
    expect(vm2?.glyphIcon).toBe('lock');
    expect(vm2?.glyphClass).toBe('phase-glyph is-brass');
    expect(vm2?.canNext).toBe(false);
  });
});

describe('catalog-query core', () => {
  const skills = [
    { id: 'diagnose', category: 'Engineering', sourceGroup: 'engineering', summary: 'Debug bugs', when: 'broken', output: 'root cause', authority: 'read', example: 'diagnose this' },
    { id: 'edit-prose', category: 'Communication', sourceGroup: 'communication', summary: 'Polish text', when: 'writing', output: 'clean copy', authority: 'edit', example: 'edit prose' },
  ];

  test('hydrateSkillsFiltersFromSearch validates source, matches purpose case-insensitively, and reads q', () => {
    expect(
      hydrateSkillsFiltersFromSearch(
        '?source=engineering&purpose=communication&q=prose',
        ['all', 'engineering', 'communication'],
        ['All', 'Engineering', 'Communication']
      )
    ).toEqual({
      query: 'prose',
      purpose: 'Communication',
      source: 'engineering',
    });

    expect(
      hydrateSkillsFiltersFromSearch(
        '?source=invalid&purpose=unknown',
        ['all', 'engineering'],
        ['All', 'Engineering']
      )
    ).toEqual({
      query: '',
      purpose: 'All',
      source: 'all',
    });
  });

  test('filterSkills and resolveSelectedSkillId filter and preserve/fallback selection', () => {
    const filtered = filterSkills(skills, { query: 'bugs', purpose: 'All', source: 'all' });
    expect(filtered.map((s: { id: string }) => s.id)).toEqual(['diagnose']);
    expect(resolveSelectedSkillId(filtered, 'edit-prose')).toBe('diagnose');
    expect(resolveSelectedSkillId(filtered, 'diagnose')).toBe('diagnose');
    expect(resolveSelectedSkillId([], 'diagnose')).toBe('');
  });

  test('explorer reconciles filters, URL round-trip, zero matches, base path, unrelated params, same-origin guard, and mobile inspector', () => {
    const origin = 'https://example.test';
    const baseSkillsUrl = 'https://example.test/preview/CStacked/skills/';
    const explorerSkills = [
      {
        id: 'focused-response',
        category: 'Collection',
        sourceGroup: 'root',
        icon: 'cube',
        summary: 'Concise answers',
        when: 'always',
        output: 'brief reply',
        authority: 'read',
        example: 'focus',
        sourceUrl: 'https://github.com/Celestial-0/CStacked/blob/main/skills/focused-response/SKILL.md',
        url: 'https://example.test/preview/CStacked/skills/focused-response/',
        gateTier: 'standard',
        tone: 'teal',
      },
      {
        id: 'diagnose',
        category: 'Understand',
        sourceGroup: 'engineering',
        icon: 'bug',
        summary: 'Debug failures',
        when: 'broken',
        output: 'root cause',
        authority: 'read',
        example: 'diagnose this',
        sourceUrl: 'https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/diagnose/SKILL.md',
        url: 'https://example.test/preview/CStacked/skills/diagnose/',
        gateTier: 'standard',
        tone: 'default',
      },
    ];

    // The URL builder keeps the base path and unrelated parameters. It removes old filters and rejects other origins.
    expect(
      buildExplorerUrl({
        currentHref: `${origin}/preview/CStacked/skills/focused-response/?source=root&ref=home`,
        origin,
        selectedSkill: explorerSkills[1],
        filters: { source: 'all', purpose: 'All', query: '' },
        baseSkillsUrl,
      })
    ).toBe('/preview/CStacked/skills/diagnose/?ref=home');

    expect(
      buildExplorerUrl({
        currentHref: `${origin}/preview/CStacked/skills/diagnose/?ref=home`,
        origin,
        selectedSkill: { url: 'https://evil.example/steal/' },
        filters: { source: 'all', purpose: 'All', query: '' },
        baseSkillsUrl,
      })
    ).toBe('/preview/CStacked/skills/diagnose/?ref=home');

    expect(
      reconcileExplorerState(explorerSkills, { query: 'zzz-no-match', purpose: 'All', source: 'all', selectedId: 'diagnose' })
    ).toMatchObject({ filtered: [], selectedId: '', selectedSkill: null, hasActiveFilters: true });

    const mountExplorer = (url: string, initialSkillId: string, isMobile = false) => {
      const dom = installFakeDom({ url, isMobile });
      const section = addEl(dom.doc, dom.doc.body, 'section', { id: 'skills' });
      const search = addEl(dom.doc, section, 'input', { id: 'explorer-search' });
      const sourceSelect = addEl(dom.doc, section, 'select', { id: 'explorer-source-filter', value: 'all' });
      sourceSelect.options = [{ value: 'all' }, { value: 'root' }, { value: 'engineering' }];
      const clearBtn = addEl(dom.doc, section, 'button', { id: 'explorer-clear' });
      const pillAll = addEl(dom.doc, section, 'button', { class: 'filter-pill', 'data-purpose': 'All', 'aria-pressed': 'true' });
      addEl(dom.doc, section, 'button', { class: 'filter-pill', 'data-purpose': 'Understand', 'aria-pressed': 'false' });
      addEl(dom.doc, section, 'span', { id: 'explorer-count' });
      const plate = addEl(dom.doc, section, 'div', { id: 'explorer-plate' });
      const listEl = addEl(dom.doc, plate, 'div', { id: 'explorer-list' });
      const emptyEl = addEl(dom.doc, plate, 'div', { id: 'explorer-empty', hidden: true });
      const resetBtn = addEl(dom.doc, emptyEl, 'button', { id: 'explorer-reset' });
      const inspector = addEl(dom.doc, plate, 'aside', { id: 'skill-inspector' });
      addEl(dom.doc, inspector, 'span', { id: 'ins-phase-glyph' });
      const insTitle = addEl(dom.doc, inspector, 'h2', { id: 'ins-skill-title' });
      addEl(dom.doc, inspector, 'span', { id: 'ins-phase-badge' });
      addEl(dom.doc, inspector, 'span', { id: 'ins-source-badge' });
      addEl(dom.doc, inspector, 'p', { id: 'ins-skill-summary' });
      addEl(dom.doc, inspector, 'dd', { id: 'ins-when' });
      addEl(dom.doc, inspector, 'dd', { id: 'ins-output' });
      addEl(dom.doc, inspector, 'span', { id: 'ins-example' });
      const insCopyPrompt = addEl(dom.doc, inspector, 'button', { id: 'ins-copy-prompt' });
      const insInstall = addEl(dom.doc, inspector, 'span', { id: 'ins-install-cmd' });
      const insCopyInstall = addEl(dom.doc, inspector, 'button', { id: 'ins-copy-install' });
      const wfBlock = addEl(dom.doc, inspector, 'div', { 'data-workflow-install': 'diagnose', hidden: true });
      const guides = addEl(dom.doc, inspector, 'nav', { 'data-skill-guides': 'diagnose test-change', hidden: true });
      addEl(dom.doc, inspector, 'span', { id: 'ins-authority-text' });
      addEl(dom.doc, inspector, 'svg', { id: 'ins-authority-icon' });
      const insCli = addEl(dom.doc, inspector, 'a', { id: 'ins-send-to-cli' });
      const insDoc = addEl(dom.doc, inspector, 'a', { id: 'ins-doc-link' });
      const insSrc = addEl(dom.doc, inspector, 'a', { id: 'ins-source-link' });
      const backBtn = addEl(dom.doc, inspector, 'button', { id: 'ins-back-btn' });
      const script = addEl(dom.doc, dom.doc.body, 'script', { id: 'skills-data' });
      script.textContent = JSON.stringify({
        initialSkillId,
        ui: {
          countOf: ' of ',
          countSingular: ' skill',
          countPlural: ' skills',
          sourcePrefix: 'source: ',
          installPrefix: 'bunx cstacked@0.0.3 install --skill ',
          installSuffix: ' --agent universal',
        },
      });
      initSkills({
        urls: {
          home: `${origin}/preview/CStacked/`,
          skills: baseSkillsUrl,
          cli: `${origin}/preview/CStacked/cli/`,
          docsSkillsBase: `${origin}/preview/CStacked/docs/skills/`,
        },
        skills: explorerSkills,
      });
      return {
        dom, search, sourceSelect, clearBtn, pillAll, plate, listEl, emptyEl, resetBtn,
        inspector, insTitle, insCopyPrompt, insInstall, insCopyInstall, wfBlock, guides, insCli, insDoc, insSrc, backBtn,
      };
    };

    // After the user clears the root filter, a reload must keep the selected skill and the ref parameter.
    const m1 = mountExplorer(`${origin}/preview/CStacked/skills/?source=root&ref=home`, 'diagnose');
    try {
      expect(m1.insTitle.textContent).toBe('focused-response');
      expect(m1.guides.hidden).toBe(true);
      expect(m1.dom.location.search).toBe('?ref=home&source=root');

      m1.clearBtn.click();
      expect(m1.dom.location.search).toBe('?ref=home');

      const diagnoseRow = m1.listEl.querySelectorAll('.skill-row').find((r) => r.dataset.skill === 'diagnose')!;
      diagnoseRow.click();
      expect(m1.insTitle.textContent).toBe('diagnose');
      expect(m1.guides.hidden).toBe(false);
      const savedHref = `${origin}${m1.dom.location.pathname}${m1.dom.location.search}`;
      expect(savedHref).toBe(`${origin}/preview/CStacked/skills/diagnose/?ref=home`);

      // Reload the saved URL without the old source=root filter.
      m1.dom.restore();
      const m2 = mountExplorer(savedHref, 'diagnose');
      try {
        expect(m2.insTitle.textContent).toBe('diagnose');
        expect(m2.insInstall.textContent).toBe('bunx cstacked@0.0.3 install --skill diagnose --agent universal');

        // If no skills match, the inspector clears the selection and disables its actions.
        m2.search.value = 'no-such-skill-xyz';
        m2.search.dispatchEvent(createEvent('input', { target: m2.search }));
        expect(m2.emptyEl.hidden).toBe(false);
        expect(m2.inspector.hidden).toBe(true);
        expect(m2.insTitle.textContent).toBe('');
        expect(m2.insCopyPrompt.disabled).toBe(true);
        expect(m2.insCopyPrompt.dataset.copy).toBe('');
        expect(m2.insCopyInstall.disabled).toBe(true);
        expect(m2.insCopyInstall.dataset.copy).toBe('');
        expect(m2.wfBlock.hidden).toBe(true);
        expect(m2.guides.hidden).toBe(true);
        expect(m2.insCli.getAttribute('href')).toBeNull();
        expect(m2.insCli.getAttribute('aria-disabled')).toBe('true');
        expect(m2.insDoc.getAttribute('href')).toBeNull();
        expect(m2.insSrc.getAttribute('href')).toBeNull();
        expect(m2.dom.location.pathname).toBe('/preview/CStacked/skills/');
        expect(m2.dom.location.search).toBe('?ref=home&q=no-such-skill-xyz');

        // Reset restores the list.
        m2.resetBtn.click();
        expect(m2.emptyEl.hidden).toBe(true);
        expect(m2.inspector.hidden).toBe(false);
        expect(m2.insCopyPrompt.disabled).toBe(false);
        expect(m2.insCopyInstall.disabled).toBe(false);
        expect(m2.insCli.getAttribute('href')).toContain('?skill=');
        expect(m2.dom.location.search).toBe('?ref=home');
      } finally {
        m2.dom.restore();
      }
    } finally {
      m1.dom.restore();
    }

    // On mobile, Back returns focus to the selected row. If no skills match, the inspector closes.
    const mm = mountExplorer(`${origin}/preview/CStacked/skills/`, 'diagnose', true);
    try {
      const row = mm.listEl.querySelectorAll('.skill-row').find((r) => r.dataset.skill === 'diagnose')!;
      row.click();
      expect(mm.plate.classList.contains('is-inspecting')).toBe(true);
      expect(mm.dom.doc.activeElement).toBe(mm.inspector);
      mm.backBtn.click();
      expect(mm.plate.classList.contains('is-inspecting')).toBe(false);
      expect(mm.dom.doc.activeElement).toBe(row);
      row.click();
      mm.search.value = 'no-match-mobile';
      mm.search.dispatchEvent(createEvent('input', { target: mm.search }));
      expect(mm.plate.classList.contains('is-inspecting')).toBe(false);
    } finally {
      mm.dom.restore();
    }
  });

  test('buildPaletteIndex, queryPaletteItems scoring (100/60/40/15) and 14/20 limits, and groupPaletteItems order', () => {
    const paletteSkills = Array.from({ length: 25 }, (_, i) => ({
      id: i === 0 ? 'test' : i === 1 ? 'test-prefix' : i === 2 ? 'my-test-mid' : `skill-${i}`,
      icon: 'cube',
      summary: i === 3 ? 'contains test in summary' : 'other',
      category: 'Engineering',
      sourceGroup: 'engineering',
      when: '',
      output: '',
      authority: '',
      example: `run ${i}`,
      url: `/skills/${i}`,
    }));

    const index = buildPaletteIndex({
      urls: {
        cli: '/cli/',
        home: '/',
        docsSkillsBase: '/docs/skills/',
      },
      shell: {
        palette: {
          tool_title: 'CLI Builder',
          tool_sub: 'Build commands',
          tool_badge: 'Tool',
          tool_search: 'cli install',
          stage_suffix: ' stages',
          docs_badge: 'Doc',
        },
      },
      workflows: [{ key: 'wf1', label: 'Workflow 1', steps: ['a', 'b'] }],
      skills: paletteSkills,
      docs: [{ title: 'Guide', sub: 'Read me', search: 'guide', url: '/guide/' }],
    });

    // Empty query caps at 14
    expect(queryPaletteItems(index, '').length).toBe(14);

    // Exact (100) > startsWith (60) > includes (40) > search-only (15)
    const scored = queryPaletteItems(index, 'test');
    expect(scored.map((i: { title: string }) => i.title)).toEqual([
      'test',
      'test-prefix',
      'my-test-mid',
      'skill-3',
    ]);

    // Non-empty query caps at 20
    expect(queryPaletteItems(index, 'skill').length).toBe(20);

    // Grouping preserves ['Tool', 'Workflow', 'Skill', 'Doc'] order
    const grouped = groupPaletteItems(index, {
      Tool: 'Tools',
      Workflow: 'Workflows',
      Skill: 'Skills',
      Doc: 'Docs',
    });
    expect(grouped.map((g: { group: string }) => g.group)).toEqual(['Tool', 'Workflow', 'Skill', 'Doc']);
  });

  test('palette click, Enter, arrows, Home, End, and aria agree with displayed group order for diagnose and install', () => {
    const dom = installFakeDom({ url: 'https://example.test/' });
    try {
      const openBtn = addEl(dom.doc, dom.doc.body, 'button', { id: 'open-palette' });
      const backdrop = addEl(dom.doc, dom.doc.body, 'div', { id: 'palette-backdrop', hidden: true });
      const dialog = addEl(dom.doc, backdrop, 'div', { id: 'palette-dialog' });
      const input = addEl(dom.doc, dialog, 'input', { id: 'palette-input' });
      addEl(dom.doc, dialog, 'button', { id: 'palette-close' });
      const resultsEl = addEl(dom.doc, dialog, 'div', { id: 'palette-results' });
      addEl(dom.doc, dialog, 'div', { id: 'palette-empty', hidden: true });
      addEl(dom.doc, dialog, 'div', { id: 'palette-count' });

      const catalog = {
        urls: { cli: '/cli/', home: '/', docsSkillsBase: '/docs/skills/' },
        shell: {
          shortcutMac: '⌘K',
          mobileOpenAria: 'Open',
          mobileCloseAria: 'Close',
          copyLabel: 'Copy',
          copiedLabel: 'Copied',
          copyFallbackLabel: 'Failed',
          copyLiveOk: 'Copied',
          copyLiveErr: 'Failed',
          palette: {
            tool_title: 'CLI Builder',
            tool_sub: 'Build install commands',
            tool_badge: 'Tool',
            tool_search: 'cli install command',
            stage_suffix: ' stages',
            docs_badge: 'Doc',
            empty_title_prefix: 'No results for "',
            empty_title_suffix: '"',
            empty_body: 'Try another term',
            zero_matches: '0 matches',
            match_singular: 'match',
            match_plural: 'matches',
            count_default: 'Quick jump',
            copy_aria_prefix: 'Copy ',
            groups: { Tool: 'Tools', Workflow: 'Workflows', Skill: 'Skills', Doc: 'Docs' },
          },
        },
        workflows: [
          { key: 'regression', label: 'Fix a regression', steps: ['diagnose', 'tdd'] },
        ],
        skills: [
          {
            id: 'diagnose',
            icon: 'cube',
            summary: 'Find root cause',
            category: 'Engineering',
            sourceGroup: 'engineering',
            when: 'bugs',
            output: 'cause',
            authority: 'read',
            example: 'diagnose this',
            url: '/skills/diagnose/',
          },
          {
            id: 'update-pr',
            icon: 'cube',
            summary: 'Address review comments',
            category: 'Engineering',
            sourceGroup: 'engineering',
            when: 'install docs',
            output: 'diff',
            authority: 'edit',
            example: 'update pr',
            url: '/skills/update-pr/',
          },
        ],
        docs: [
          { title: 'Installation', sub: 'How to install', search: 'install guide', url: '/docs/installation/' },
        ],
      };

      const selectedWorkflows: string[] = [];
      initShell(catalog, {
        onSelectWorkflow: (key: string) => selectedWorkflows.push(key),
      });

      const pressKey = (key: string) => {
        input.focus();
        dialog.dispatchEvent(createEvent('keydown', { key, target: input }));
      };
      const typeQuery = (q: string) => {
        openBtn.click();
        input.value = q;
        input.dispatchEvent(createEvent('input', { target: input }));
      };
      const displayedTitles = () =>
        resultsEl.querySelectorAll('.palette-row').map((r) => r.querySelector('.palette-item-title')?.textContent);

      // Even if the skill has a higher score, the results follow the order of the displayed groups.
      const diagnoseResults = buildPaletteResults(buildPaletteIndex(catalog), 'diagnose', catalog.shell.palette.groups);
      expect(diagnoseResults.items.map((i: { title: string }) => i.title)).toEqual(['Fix a regression', 'diagnose']);

      // For "diagnose", the palette shows the workflow first and the skill second.
      typeQuery('diagnose');
      expect(displayedTitles()).toEqual(['Fix a regression', 'diagnose']);
      expect(input.getAttribute('aria-activedescendant')).toBe('palette-opt-0');
      expect(resultsEl.querySelectorAll('.palette-row')[0].getAttribute('aria-selected')).toBe('true');

      // On the first row, Enter starts the workflow.
      pressKey('Enter');
      expect(selectedWorkflows).toEqual(['regression']);
      expect(dom.navigations).toEqual([]);

      // A click on the first row starts the same workflow.
      typeQuery('diagnose');
      resultsEl.querySelectorAll('.palette-row')[0].querySelector('.palette-item-main')!.click();
      expect(selectedWorkflows).toEqual(['regression', 'regression']);

      // ArrowDown selects the second row and updates aria-activedescendant. Enter opens the skill page.
      typeQuery('diagnose');
      pressKey('ArrowDown');
      expect(input.getAttribute('aria-activedescendant')).toBe('palette-opt-1');
      expect(resultsEl.querySelectorAll('.palette-row')[1].getAttribute('aria-selected')).toBe('true');
      pressKey('Enter');
      expect(dom.navigations).toEqual(['/skills/diagnose/']);

      // For "install", check keyboard navigation against the displayed order.
      dom.navigations.length = 0;
      typeQuery('install');
      const installOrder = displayedTitles();
      expect(installOrder).toEqual(['CLI Builder', 'update-pr', 'Installation']);

      pressKey('End');
      expect(input.getAttribute('aria-activedescendant')).toBe('palette-opt-2');
      expect(resultsEl.querySelectorAll('.palette-row')[2].getAttribute('aria-selected')).toBe('true');
      pressKey('Enter');
      expect(dom.navigations).toEqual(['/docs/installation/']);

      typeQuery('install');
      pressKey('End');
      pressKey('Home');
      expect(input.getAttribute('aria-activedescendant')).toBe('palette-opt-0');
      pressKey('ArrowDown');
      expect(input.getAttribute('aria-activedescendant')).toBe('palette-opt-1');
      pressKey('Enter');
      expect(dom.navigations).toEqual(['/docs/installation/', '/skills/update-pr/']);

      // A click on the same row opens the same page as Enter.
      typeQuery('install');
      resultsEl.querySelectorAll('.palette-row')[1].querySelector('.palette-item-main')!.click();
      expect(dom.navigations).toEqual(['/docs/installation/', '/skills/update-pr/', '/skills/update-pr/']);

      // Without an onSelectWorkflow callback, the palette opens the URL with the scenario parameter.
      dom.navigations.length = 0;
      const dom2 = installFakeDom({ url: 'https://example.test/docs/' });
      try {
        const openBtn2 = addEl(dom2.doc, dom2.doc.body, 'button', { id: 'open-palette' });
        const backdrop2 = addEl(dom2.doc, dom2.doc.body, 'div', { id: 'palette-backdrop', hidden: true });
        const dialog2 = addEl(dom2.doc, backdrop2, 'div', { id: 'palette-dialog' });
        const input2 = addEl(dom2.doc, dialog2, 'input', { id: 'palette-input' });
        addEl(dom2.doc, dialog2, 'button', { id: 'palette-close' });
        addEl(dom2.doc, dialog2, 'div', { id: 'palette-results' });
        addEl(dom2.doc, dialog2, 'div', { id: 'palette-empty', hidden: true });
        addEl(dom2.doc, dialog2, 'div', { id: 'palette-count' });
        initShell(catalog);
        openBtn2.click();
        input2.value = 'diagnose';
        input2.dispatchEvent(createEvent('input', { target: input2 }));
        input2.focus();
        dialog2.dispatchEvent(createEvent('keydown', { key: 'Enter', target: input2 }));
        expect(dom2.navigations).toEqual(['/?scenario=regression']);
      } finally {
        dom2.restore();
      }
    } finally {
      dom.restore();
    }
  });
});

describe('copy-controller and clipboard adapter', () => {
  function deferred<T = void>() {
    let resolve!: (val: T | PromiseLike<T>) => void;
    let reject!: (err?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }

  test('pure controller discards stale writes, late timers, and stale fallbacks', async () => {
    const timers: Array<{ fn: () => void; ms: number; cancelled: boolean }> = [];
    const controller = createCopyController({
      feedbackDurationMs: 1800,
      schedule: (fn: () => void, ms: number) => {
        const entry = { fn, ms, cancelled: false };
        timers.push(entry);
        return entry;
      },
      cancel: (entry: { cancelled: boolean }) => {
        entry.cancelled = true;
      },
    });

    const target = {};
    const events: string[] = [];
    const writeA = deferred();
    const writeB = deferred();
    let fallbackCalls = 0;

    // If the value changes to B before copy A finishes, the controller ignores the result of A.
    const pA = controller.copy(target, 'cmd-A', {
      write: () => writeA.promise,
      fallback: () => { fallbackCalls++; return true; },
      onReset: () => events.push('reset'),
      onResult: (_t: unknown, r: { value: string; copied: boolean }) => events.push(`result:${r.value}:${r.copied}`),
      onAnnounce: (r: { value: string; copied: boolean }) => events.push(`announce:${r.value}:${r.copied}`),
    });
    controller.setValue(target, 'cmd-B', () => events.push('reset-for-B'));
    writeA.resolve(undefined);
    expect(await pA).toMatchObject({ stale: true });
    expect(events).toEqual(['reset', 'reset-for-B']);
    expect(timers).toHaveLength(0);

    // Only the current request B can start the fallback. The later failure of A2 has no effect.
    const writeA2 = deferred();
    const pA2 = controller.copy(target, 'cmd-A2', {
      write: () => writeA2.promise,
      fallback: () => { fallbackCalls++; return true; },
      onReset: () => {},
      onResult: (_t: unknown, r: { value: string; copied: boolean }) => events.push(`result:${r.value}:${r.copied}`),
      onAnnounce: (r: { value: string; copied: boolean }) => events.push(`announce:${r.value}:${r.copied}`),
    });
    const pB = controller.copy(target, 'cmd-B', {
      write: () => writeB.promise,
      fallback: () => { fallbackCalls++; return false; },
      onReset: () => events.push('reset-B'),
      onResult: (_t: unknown, r: { value: string; copied: boolean }) => events.push(`result:${r.value}:${r.copied}`),
      onAnnounce: (r: { value: string; copied: boolean }) => events.push(`announce:${r.value}:${r.copied}`),
    });
    writeB.reject(new Error('denied'));
    expect(await pB).toMatchObject({ stale: false, copied: false, usedFallback: true });
    writeA2.reject(new Error('late denied'));
    expect(await pA2).toMatchObject({ stale: true, usedFallback: false });
    expect(fallbackCalls).toBe(1);
    expect(events).toEqual([
      'reset',
      'reset-for-B',
      'reset-B',
      'result:cmd-B:false',
      'announce:cmd-B:false',
    ]);

    // A canceled timer must not reset a newer command.
    expect(timers).toHaveLength(1);
    controller.setValue(target, 'cmd-C', () => events.push('reset-for-C'));
    expect(timers[0].cancelled).toBe(true);
    timers[0].fn();
    expect(events.at(-1)).toBe('reset-for-C');
  });

  test('a superseded or detached button cannot retry a copy, take focus or announce a result', async () => {
    const pending = deferred();
    const dom = installFakeDom({
      clipboardWriteText: (text) => text === 'old' ? pending.promise : Promise.resolve(),
    });
    try {
      let retries = 0;
      dom.doc.execCommand = () => { retries++; return false; };
      const live = addEl(dom.doc, dom.doc.body, 'div', { id: 'live-status' });
      const first = addEl(dom.doc, dom.doc.body, 'button', { textContent: 'Copy' });
      const second = addEl(dom.doc, dom.doc.body, 'button', { textContent: 'Copy' });
      const labels = { copiedLabel: 'Copied', copyLiveOk: 'Copied', copyLiveErr: 'Failed' };
      const old = copyText('old', first, labels);
      second.focus();
      await copyText('new', second, labels);
      pending.reject(new Error('late denial'));
      await old;
      expect(retries).toBe(0);
      expect(dom.doc.activeElement).toBe(second);
      expect(live.textContent).toBe('Copied');
      expect(first.dataset.state).toBeUndefined();
      resetCopyState(second);

      const hidden = copyText('workflow', first, labels);
      first.setAttribute('hidden', '');
      live.textContent = '';
      await hidden;
      expect(live.textContent).toBe('');
      first.removeAttribute('hidden');

      // A palette search can remove a result while its write is pending.
      live.textContent = '';
      const removed = copyText('result', first, labels);
      first.remove();
      await removed;
      expect(live.textContent).toBe('');
      expect(first.dataset.state).toBeUndefined();
    } finally {
      dom.restore();
    }
  });

  test('dom copyText protects label, icon, focus, and live announcement across races and failures', async () => {
    const writes = new Map<string, ReturnType<typeof deferred<void>>>();
    const dom = installFakeDom({
      clipboardWriteText: (text: string) => {
        const d = deferred<void>();
        writes.set(text, d);
        return d.promise;
      },
    });
    const shellData = {
      copyLabel: 'Copy',
      copiedLabel: 'Copied',
      copyFallbackLabel: 'Copy manually',
      copyLiveOk: 'Copied to clipboard',
      copyLiveErr: 'Copy failed',
    };

    try {
      const live = addEl(dom.doc, dom.doc.body, 'div', { id: 'live-status' });
      const btn = addEl(dom.doc, dom.doc.body, 'button', { id: 'cli-copy-main' });
      btn.innerHTML = '<svg><use href="#i-copy-12"></use></svg><span>Copy</span>';
      const otherEl = addEl(dom.doc, dom.doc.body, 'button', { id: 'other-btn' });
      const labelEl = btn.querySelector('span')!;
      const iconUse = btn.querySelector('use')!;

      // If A succeeds after the button changes to B, the button still offers B.
      syncCopyValue(btn, 'cmd-A');
      const copyA = copyText('cmd-A', btn, shellData);
      syncCopyValue(btn, 'cmd-B');
      writes.get('cmd-A')!.resolve(undefined);
      await copyA;

      expect(btn.dataset.copy).toBe('cmd-B');
      expect(btn.dataset.state).toBeUndefined();
      expect(labelEl.textContent).toBe('Copy');
      expect(iconUse.getAttribute('href')).toBe('#i-copy-12');
      expect(live.textContent).toBe('');

      // A late failure of A2 must not start the fallback or move focus.
      let execCalls = 0;
      dom.doc.execCommand = () => { execCalls++; return true; };
      otherEl.focus();
      const copyA2 = copyText('cmd-A2', btn, shellData);
      syncCopyValue(btn, 'cmd-B2');
      writes.get('cmd-A2')!.reject(new Error('late error'));
      await copyA2;

      expect(execCalls).toBe(0);
      expect(dom.doc.activeElement).toBe(otherEl);
      expect(labelEl.textContent).toBe('Copy');
      expect(btn.dataset.state).toBeUndefined();
      expect(live.textContent).toBe('');

      // After a successful copy, the button and the live region confirm the result.
      const copyB = copyText('cmd-B2', btn, shellData);
      writes.get('cmd-B2')!.resolve(undefined);
      await copyB;
      expect(btn.dataset.state).toBe('success');
      expect(labelEl.textContent).toBe('Copied');
      expect(iconUse.getAttribute('href')).toBe('#i-check-12');
      expect(live.textContent).toBe('Copied to clipboard');

      // If both methods fail, the button offers a manual copy and receives focus.
      dom.doc.execCommand = () => { execCalls++; return false; };
      otherEl.focus();
      const copyC = copyText('cmd-C', btn, shellData);
      writes.get('cmd-C')!.reject(new Error('blocked'));
      await copyC;
      expect(execCalls).toBe(1);
      expect(btn.dataset.state).toBe('error');
      expect(labelEl.textContent).toBe('Copy manually');
      expect(iconUse.getAttribute('href')).toBe('#i-copy-12');
      expect(live.textContent).toBe('Copy failed');
      expect(dom.doc.activeElement).toBe(btn);

      // The reader can move focus while the browser waits for clipboard permission.
      const copyD = copyText('cmd-D', btn, shellData);
      otherEl.focus();
      dom.doc.execCommand = () => true;
      writes.get('cmd-D')!.reject(new Error('blocked'));
      await copyD;
      expect(btn.dataset.state).toBe('success');
      expect(dom.doc.activeElement).toBe(otherEl);

      resetCopyState(btn);
      expect(btn.dataset.state).toBeUndefined();
      expect(labelEl.textContent).toBe('Copy');
      expect(iconUse.getAttribute('href')).toBe('#i-copy-12');
    } finally {
      dom.restore();
    }
  });
});
