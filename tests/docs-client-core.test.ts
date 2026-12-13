import { describe, expect, test } from 'bun:test';
import {
  buildCliViewModel,
  createInitialCliState,
  filterSkillIds,
  formatDirArg,
  hydrateCliStateFromSearch,
  orderedFromSet,
  // @ts-expect-error — pure ESM .js module without .d.ts
} from '../documentation/static/js/core/cli-command.js';
import {
  buildInspectorViewModel,
  compileRouterRules,
  getStepStatusTag,
  resolveInitialRouteAction,
  simulateRoute,
  // @ts-expect-error — pure ESM .js module without .d.ts
} from '../documentation/static/js/core/router-engine.js';
import {
  buildPaletteIndex,
  filterSkills,
  groupPaletteItems,
  hydrateSkillsFiltersFromSearch,
  queryPaletteItems,
  resolveSelectedSkillId,
  // @ts-expect-error — pure ESM .js module without .d.ts
} from '../documentation/static/js/core/catalog-query.js';

const CLI_EXPLAIN = {
  pkg_version: 'cstacked@0.0.3',
  github_cmd_suffix: 'skills add Celestial-0/CStacked',
  github_bar: 'GitHub skills CLI',
  native_bar_prefix: 'cstacked · ',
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
  v_hosts_prompt: 'Interactive prompt',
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
  });
});

const WB_UI = {
  tag_explicit_active: 'EXPLICIT · ACTIVE',
  tag_explicit: 'EXPLICIT',
  tag_active: 'ACTIVE',
  tag_gate: 'GATE',
  rail_tip_explicit_suffix: ' (explicit)',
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
});
