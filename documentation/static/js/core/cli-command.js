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

export function filterSkillIds(skillIds, query) {
  const q = String(query || '').trim().toLowerCase();
  return (skillIds || []).filter((id) => !q || id.toLowerCase().includes(q));
}

export function buildCliViewModel(state, config) {
  const { explain: ex, defaultDir, agentOrder = [], categoryOrder = [] } = config;
  const isNative = state.route === 'native';
  const isList = isNative && state.action === 'list';
  const isReadOnly = isList || state.action === 'status';

  let cmd = '';
  let outputLabel = '';
  const explain = [];
  const { cleanDir, quoted: quotedDir } = formatDirArg(state.dir, defaultDir);
  const agents = orderedFromSet(state.agents, agentOrder);

  if (!isNative) {
    cmd = `${state.runner} ${ex.github_cmd_suffix}`;
    outputLabel = ex.github_bar;
    explain.push([ex.k_writer, ex.v_writer]);
    explain.push([ex.k_collection, ex.v_collection]);
    explain.push([ex.k_interop, ex.v_interop]);
    explain.push([ex.k_adapters, ex.v_adapters]);
  } else {
    const parts = [state.runner, ex.pkg_version, state.action];
    outputLabel = `${ex.native_bar_prefix}${state.action}`;
    explain.push([ex.k_runtime, state.runner === 'bunx' ? ex.v_runtime_bun : ex.v_runtime_node]);

    if (isList) {
      explain.push([ex.k_behavior, ex.v_behavior_list]);
    } else {
      if (state.scope === 'global') {
        parts.push('--global');
        explain.push([ex.k_scope, ex.v_scope_global]);
      } else if (state.scope === 'dir') {
        parts.push('--dir', quotedDir);
        explain.push([ex.k_scope, `${ex.v_scope_dir_prefix}${cleanDir}`]);
      } else {
        explain.push([ex.k_scope, ex.v_scope_project]);
      }

      if (state.scope !== 'dir') {
        if (agents.length) {
          agents.forEach((a) => parts.push('--agent', a));
          explain.push([ex.k_hosts, agents.join(', ')]);
        } else {
          explain.push([ex.k_hosts, ex.v_hosts_prompt]);
        }
      }

      if (state.subset === 'category') {
        const cats = orderedFromSet(state.categories, categoryOrder);
        cats.forEach((c) => parts.push('--category', c));
        explain.push([
          ex.k_selection,
          cats.length ? `${ex.v_selection_cat_prefix}${cats.join(', ')}` : ex.v_selection_cat_empty,
        ]);
      } else if (state.subset === 'skills') {
        const sks = Array.from(state.skills);
        sks.forEach((s) => parts.push('--skill', s));
        if (!sks.length) {
          explain.push([ex.k_selection, ex.v_selection_skills_empty]);
        } else {
          const unit = sks.length === 1 ? ex.v_selection_skill_singular : ex.v_selection_skill_plural;
          explain.push([ex.k_selection, `${sks.length}${unit}${sks.join(', ')}`]);
        }
      } else {
        explain.push([ex.k_selection, ex.v_selection_all]);
      }

      if (!isReadOnly) {
        if (state.yes) parts.push('--yes');
        if (state.force) parts.push('--force');
        if (state.force) {
          explain.push([ex.k_safeguards, ex.v_safeguards_force]);
        } else if (state.yes) {
          explain.push([ex.k_safeguards, ex.v_safeguards_yes]);
        } else {
          explain.push([ex.k_safeguards, ex.v_safeguards_default]);
        }
      }
      explain.push([ex.k_guarantees, ex.v_guarantees]);
    }
    cmd = parts.join(' ');
  }

  const statusParts = [state.runner, ex.pkg_version, 'status'];
  if (isNative) {
    if (state.scope === 'global') statusParts.push('--global');
    if (state.scope === 'dir') {
      statusParts.push('--dir', quotedDir);
    } else {
      agents.forEach((a) => statusParts.push('--agent', a));
    }
  }
  const statusCmd = statusParts.join(' ');
  const listCmd = `${state.runner} ${ex.pkg_version} list`;

  return {
    cmd,
    outputLabel,
    explain,
    statusCmd,
    listCmd,
    visibility: {
      showNativeOptions: isNative,
      showGithubNote: !isNative,
      showScopeTargets: !isList,
      showDirInput: state.scope === 'dir',
      showTargetsWrap: state.scope !== 'dir',
      showCategoryPicker: state.subset === 'category',
      showSkillPicker: state.subset === 'skills',
      showFlagsWrap: !isReadOnly,
      showForceWarning: isNative && !isReadOnly && Boolean(state.force),
    },
  };
}
