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

export function filterSkills(skills = [], filters = {}) {
  const { query = '', purpose = 'All', source = 'all' } = filters;
  const q = String(query || '').trim().toLowerCase();

  return skills.filter((s) => {
    if (purpose !== 'All' && s.category !== purpose) return false;
    if (source !== 'all' && s.sourceGroup !== source) return false;
    if (q) {
      const hay = `${s.id} ${s.category} ${s.sourceGroup} ${s.summary} ${s.when} ${s.output} ${s.authority} ${s.example}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function resolveSelectedSkillId(filteredSkills = [], currentSelectedId = '') {
  if (!filteredSkills.length) return currentSelectedId;
  if (filteredSkills.some((s) => s.id === currentSelectedId)) return currentSelectedId;
  return filteredSkills[0].id;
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
      icon: 'route',
      title: wf.label,
      sub: wf.steps.join(' -> '),
      badge: `${wf.steps.length}${p.stage_suffix}`,
      search: `${wf.label} ${wf.steps.join(' ')}`.toLowerCase(),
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
      search: `${sk.id} ${sk.category} ${sk.sourceGroup} ${sk.summary} ${sk.when} ${sk.output} ${sk.authority}`.toLowerCase(),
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
      search: doc.search.toLowerCase(),
      actionTarget: { type: 'navigate', url: doc.url },
    });
  });

  return items;
}

export function queryPaletteItems(allItems = [], rawQuery = '') {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) {
    return allItems.slice(0, 14);
  }

  return allItems
    .map((item) => {
      let score = 0;
      const titleLow = item.title.toLowerCase();
      if (titleLow === q) score += 100;
      else if (titleLow.startsWith(q)) score += 60;
      else if (titleLow.includes(q)) score += 40;
      else if (item.search.includes(q)) score += 15;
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
