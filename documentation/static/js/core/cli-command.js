export function createInitialCliState(defaultDir) {
  return {
    route: 'native',
    runner: 'bunx',
    action: 'install',
    scope: 'project',
    dir: defaultDir,
    agents: new Set(['universal']),
    subset: 'all',
    categories: new Set(['engineering']),
    skills: new Set(),
    yes: false,
    force: false,
    skillFilter: '',
  };
}

export function hydrateCliStateFromSearch(state, search, skillIds = []) {
  const params = new URLSearchParams(search || '');
  const qSkill = params.get('skill');
  if (qSkill && skillIds.includes(qSkill)) {
    const nextSkills = new Set(state.skills);
    nextSkills.add(qSkill);
    return {
      ...state,
      route: 'native',
      action: 'install',
      subset: 'skills',
      skills: nextSkills,
    };
  }
  return state;
}

export function formatDirArg(rawDir, defaultDir = '') {
  const cleanDir = String(rawDir || '').trim() || defaultDir;
  const quoted = /\s/.test(cleanDir)
    ? `"${cleanDir.replace(/"/g, '\\"')}"`
    : cleanDir;
  return { cleanDir, quoted };
}

export function orderedFromSet(set, order = []) {
  const ordered = order.filter((item) => set.has(item));
  set.forEach((item) => {
    if (!ordered.includes(item)) ordered.push(item);
  });
  return ordered;
}

export function filterSkillIds(skillIds, query, keywordsById = new Map()) {
  const terms = String(query || '').trim().toLowerCase().split(/\s+/);
  return (skillIds || []).filter((id) => {
    const text = `${id} ${keywordsById.get(id) || ''}`.toLowerCase();
    return terms.every((term) => text.includes(term));
  });
}

function isSupportedDir(dir) {
  // Permit a drive prefix, but never a bare root, a flag or shell expansions.
  const path = dir.replace(/^[a-z]:[\\/]/i, '');
  return /^[\p{L}\p{M}\p{N} ._\\/-]+$/u.test(path) && !dir.startsWith('-') && !/^[\\/]+$/.test(path);
}

function resolveTargets(state, agents, ex) {
  if (state.scope === 'dir') {
    // A cleared field must not silently select the example directory. A final
    // Windows separator can escape the closing quote in a path with spaces.
    const dir = formatDirArg(String(state.dir || '').trim().replace(/\\+$/, ''));
    if (!isSupportedDir(dir.cleanDir)) {
      return { args: [], explain: ex.v_scope_dir_invalid ?? ex.v_cmd_incomplete, missing: true };
    }
    return { args: ['--dir', dir.quoted], explain: ex.v_scope_dir_prefix + dir.cleanDir };
  }
  if (agents.length) {
    return { args: agents.flatMap((agent) => ['--agent', agent]), explain: agents.join(', ') };
  }
  if (state.action === 'install') {
    return { args: [], explain: state.yes ? ex.v_hosts_install_yes : ex.v_hosts_prompt };
  }
  if (state.action === 'status') return { args: [], explain: ex.v_hosts_status_all };

  // Restore and uninstall without --agent can affect every target in scope.
  return { args: [], explain: ex.v_hosts_maintenance_empty, missing: true };
}

function resolveSubset(state, categoryOrder, ex) {
  if (state.subset === 'all') {
    const explain = state.action === 'install' ? ex.v_selection_all : ex.v_selection_unfiltered ?? ex.v_selection_all;
    return { args: [], explain };
  }
  if (state.subset === 'category') {
    const categories = orderedFromSet(state.categories, categoryOrder);
    if (!categories.length) return { args: [], explain: ex.v_selection_cat_empty, missing: true };
    return {
      args: categories.flatMap((category) => ['--category', category]),
      explain: ex.v_selection_cat_prefix + categories.join(', '),
    };
  }
  const skills = Array.from(state.skills);
  if (!skills.length) return { args: [], explain: ex.v_selection_skills_empty, missing: true };
  const unit = skills.length === 1 ? ex.v_selection_skill_singular : ex.v_selection_skill_plural;
  return {
    args: skills.flatMap((skill) => ['--skill', skill]),
    explain: `${skills.length}${unit}${skills.join(', ')}`,
  };
}

export function resolveCliSelection(state, config) {
  const { explain: ex, agentOrder, categoryOrder } = config;
  const isNative = state.route === 'native';
  const isList = isNative && state.action === 'list';
  const isReadOnly = isList || state.action === 'status';
  const selection = { isNative, isList, isReadOnly, valid: true, args: [], explain: [], statusArgs: [] };
  if (!isNative) return selection;

  const agents = orderedFromSet(state.agents, agentOrder);
  const targets = resolveTargets(state, agents, ex);
  // The status command keeps the selected scope and targets even when the user selects list.
  const scopeArgs = state.scope === 'global' ? ['--global'] : [];
  selection.statusArgs = state.scope === 'dir' && targets.missing ? null : [...scopeArgs, ...targets.args];
  if (isList) return selection;

  const subset = resolveSubset(state, categoryOrder, ex);
  selection.valid = !targets.missing && !subset.missing;
  if (selection.valid) {
    selection.args = [...selection.statusArgs, ...subset.args];
    if (state.action !== 'install') selection.statusArgs = selection.args;
  }
  if (state.scope === 'dir') {
    selection.explain.push([ex.k_scope, targets.explain]);
  } else {
    selection.explain.push([ex.k_scope, state.scope === 'global' ? ex.v_scope_global : ex.v_scope_project]);
    selection.explain.push([ex.k_hosts, targets.explain]);
  }
  selection.explain.push([ex.k_selection, subset.explain]);
  return selection;
}

export function buildCliViewModel(state, config) {
  const { explain: ex, workflow, lean } = config;
  const { isNative, isList, isReadOnly, valid, args, explain: selection, statusArgs } = resolveCliSelection(state, config);
  const isInstall = isNative && state.action === 'install';
  const pickSkills = isInstall && state.subset === 'skills';
  const showWorkflowNote = pickSkills && state.skills.has(workflow?.skill);
  const explain = [];
  let cmd = '';
  let outputLabel;

  if (!isNative) {
    cmd = `${state.runner} ${ex.github_cmd_suffix}`;
    outputLabel = ex.github_bar;
    explain.push([ex.k_writer, ex.v_writer]);
    explain.push([ex.k_collection, ex.v_collection]);
    explain.push([ex.k_interop, ex.v_interop]);
    explain.push([ex.k_adapters, ex.v_adapters]);
  } else {
    const parts = [state.runner, ex.pkg_version, state.action, ...args];
    outputLabel = (valid ? ex.native_bar_prefix : ex.incomplete_bar_prefix) + state.action;
    explain.push([ex.k_runtime, state.runner === 'bunx' ? ex.v_runtime_bun : ex.v_runtime_node]);
    if (isList) {
      explain.push([ex.k_behavior, ex.v_behavior_list]);
    } else {
      explain.push(...selection);
      const behavior = ex[`v_behavior_${state.action}`];
      if (behavior) explain.push([ex.k_behavior, behavior]);
      if (!isReadOnly) {
        if (state.yes) parts.push('--yes');
        if (state.force) parts.push('--force');
        const safeguards = state.force ? ex.v_safeguards_force : state.yes ? ex.v_safeguards_yes : ex.v_safeguards_default;
        explain.push([ex.k_safeguards, safeguards]);
      }
      explain.push([ex.k_guarantees, ex.v_guarantees]);
    }
    if (valid) cmd = parts.join(' ');
  }

  return {
    cmd,
    displayCmd: valid ? cmd : ex.v_cmd_incomplete,
    canCopy: valid,
    outputLabel,
    explain,
    statusCmd: statusArgs ? [state.runner, ex.pkg_version, 'status', ...statusArgs].join(' ') : '',
    listCmd: `${state.runner} ${ex.pkg_version} list`,
    visibility: {
      showNativeOptions: isNative,
      showGithubNote: !isNative,
      showScopeTargets: !isList,
      showDirInput: state.scope === 'dir',
      showDirError: !isList && statusArgs === null,
      showTargetsWrap: state.scope !== 'dir',
      showCategoryPicker: state.subset === 'category',
      showSkillPicker: state.subset === 'skills',
      showWorkflowNote,
      showAddCompanion: showWorkflowNote && !state.skills.has(workflow.companion),
      showLeanRequirements: pickSkills && state.skills.has(lean?.skill),
      showFlagsWrap: !isReadOnly,
      showForceWarning: isNative && !isReadOnly && Boolean(state.force),
    },
  };
}
