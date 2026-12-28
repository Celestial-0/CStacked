const PALETTE_GROUP_ORDER = ['Tool', 'Workflow', 'Skill', 'Doc'];

export function hydrateSkillsFiltersFromSearch(search, validSources = [], validPurposes = []) {
  const params = new URLSearchParams(search || '');
  let source = 'all';
  let purpose = 'All';
  let query = '';

  const qSource = params.get('source');
  if (qSource && validSources.includes(qSource)) {
    source = qSource;
  }

  const qPurpose = params.get('purpose');
  if (qPurpose) {
    const targetLow = qPurpose.trim().toLowerCase();
    const matched = validPurposes.find((p) => String(p || '').toLowerCase() === targetLow);
    if (matched) purpose = matched;
  }

  const qSearch = params.get('q');
  if (qSearch !== null) {
    query = qSearch;
  }

  return { query, purpose, source };
}

function skillSearchText(skill) {
  return [skill.id, skill.category, skill.sourceGroup, skill.summary, skill.when,
    skill.output, skill.authority, skill.example, skill.keywords].join(' ').toLowerCase();
}

function matchesTerms(text, terms) {
  // A search for the prover should not return every mention of clean or cleanup.
  return terms.every((term) => term === 'lean' ? /\blean(?:4)?\b/.test(text) : text.includes(term));
}

export function filterSkills(skills = [], filters = {}) {
  const { query = '', purpose = 'All', source = 'all' } = filters;
  const terms = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);

  return skills.filter((s) => {
    if (purpose !== 'All' && s.category !== purpose) return false;
    if (source !== 'all' && s.sourceGroup !== source) return false;
    return !terms.length || matchesTerms(skillSearchText(s), terms);
  });
}

export function resolveSelectedSkillId(filteredSkills = [], currentSelectedId = '') {
  if (!filteredSkills.length) return '';
  if (filteredSkills.some((s) => s.id === currentSelectedId)) return currentSelectedId;
  return filteredSkills[0].id;
}

export function reconcileExplorerState(skills = [], state = {}) {
  const filters = {
    query: state.query ?? '',
    purpose: state.purpose || 'All',
    source: state.source || 'all',
  };
  const filtered = filterSkills(skills, filters);
  const selectedId = resolveSelectedSkillId(filtered, state.selectedId || '');
  const selectedSkill = selectedId ? (filtered.find((s) => s.id === selectedId) || null) : null;
  const hasActiveFilters = Boolean(filters.query || filters.purpose !== 'All' || filters.source !== 'all');
  return {
    filters,
    filtered,
    selectedId,
    selectedSkill,
    hasActiveFilters,
  };
}

export function buildExplorerUrl({
  currentHref = '',
  origin = '',
  selectedSkill = null,
  filters = {},
  baseSkillsUrl = '',
} = {}) {
  if (!origin) return null;
  let currentUrl;
  try {
    currentUrl = new URL(currentHref || '/', origin);
  } catch {
    return null;
  }

  let pathname = currentUrl.pathname;
  if (selectedSkill && selectedSkill.url) {
    try {
      const targetUrl = new URL(selectedSkill.url, origin);
      if (targetUrl.origin === origin) {
        pathname = targetUrl.pathname;
      }
    } catch {
      // If the URL for the selected skill is invalid, keep the current path.
    }
  } else if (baseSkillsUrl) {
    try {
      const baseUrl = new URL(baseSkillsUrl, origin);
      if (baseUrl.origin === origin) {
        pathname = baseUrl.pathname;
      }
    } catch {
      // If the base URL is invalid, keep the current path.
    }
  }

  const params = new URLSearchParams(currentUrl.search);
  params.delete('source');
  params.delete('purpose');
  params.delete('q');

  if (filters.source && filters.source !== 'all') {
    params.set('source', filters.source);
  }
  if (filters.purpose && filters.purpose !== 'All') {
    params.set('purpose', filters.purpose);
  }
  if (filters.query) {
    params.set('q', filters.query);
  }

  const search = params.toString();
  return `${pathname}${search ? `?${search}` : ''}${currentUrl.hash || ''}`;
}

export function buildPaletteIndex(catalog) {
  const p = catalog.shell.palette;
  const urls = catalog.urls || {};
  const items = [
    {
      group: 'Tool',
      icon: 'terminal',
      title: p.tool_title,
      sub: p.tool_sub,
      badge: p.tool_badge,
      search: p.tool_search,
      actionTarget: { type: 'navigate', url: urls.cli },
    },
  ];

  (catalog.workflows || []).forEach((wf) => {
    items.push({
      group: 'Workflow',
      searchOnly: wf.searchOnly,
      icon: 'route',
      title: wf.label,
      sub: wf.steps.join(' -> '),
      badge: wf.steps.length === 1 ? p.single_stage : `${wf.steps.length}${p.stage_suffix}`,
      search: [wf.label, ...wf.steps, wf.search].join(' ').toLowerCase(),
      actionTarget: { type: 'workflow', key: wf.key, homeUrl: urls.home },
    });
  });

  (catalog.skills || []).forEach((sk) => {
    items.push({
      group: 'Skill',
      icon: sk.icon || 'cube',
      title: sk.id,
      sub: sk.summary,
      badge: sk.category,
      copy: sk.example,
      search: skillSearchText(sk),
      actionTarget: { type: 'navigate', url: sk.url },
    });
  });

  (catalog.docs || []).forEach((doc) => {
    items.push({
      group: 'Doc',
      icon: 'book',
      title: doc.title,
      sub: doc.sub,
      badge: p.docs_badge,
      search: [doc.title, doc.sub, doc.search].join(' ').toLowerCase(),
      actionTarget: { type: 'navigate', url: doc.url },
    });
  });

  return items;
}

export function queryPaletteItems(allItems = [], rawQuery = '') {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) {
    return allItems.filter((item) => !item.searchOnly).slice(0, 14);
  }

  const terms = q.split(/\s+/);
  return allItems
    .map((item) => {
      let score = 0;
      const titleLow = item.title.toLowerCase();
      if (titleLow === q) score += 100;
      else if (titleLow.startsWith(q)) score += 60;
      else if (titleLow.includes(q)) score += 40;
      else if (matchesTerms(item.search, terms)) score += 15;
      return { item, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map((x) => x.item);
}

export function groupPaletteItems(items = [], groupLabels = {}) {
  const grouped = [];
  PALETTE_GROUP_ORDER.forEach((group) => {
    const rows = items.filter((it) => it.group === group);
    if (!rows.length) return;
    grouped.push({
      group,
      label: groupLabels[group] || '',
      items: rows,
    });
  });
  return grouped;
}

export function buildPaletteResults(allItems = [], rawQuery = '', groupLabels = {}) {
  const ranked = queryPaletteItems(allItems, rawQuery);
  const groups = groupPaletteItems(ranked, groupLabels);
  const items = [];
  const indexedGroups = groups.map((section) => ({
    ...section,
    items: section.items.map((item) => {
      const index = items.length;
      items.push(item);
      return { item, index };
    }),
  }));

  return {
    groups: indexedGroups,
    items,
    total: items.length,
    isFiltered: Boolean(String(rawQuery || '').trim()),
  };
}
