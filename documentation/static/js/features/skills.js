import { $, $$, escapeHTML, iconSVG, readJSON, syncCopyValue } from './dom.js';
import {
  buildExplorerUrl,
  hydrateSkillsFiltersFromSearch,
  reconcileExplorerState,
} from '../core/catalog-query.js';

export function initSkills(catalog, { isPaletteOpen = () => false } = {}) {
  const data = readJSON('skills-data');
  if (!data || !catalog || !$('#skills')) return;

  const ui = data.ui;
  const skills = catalog.skills || [];
  const toneClass = (skill) => (skill.tone && skill.tone !== 'default' ? ` is-${skill.tone}` : '');
  const guideGroups = $$('[data-skill-guides]');

  const state = {
    query: '',
    purpose: 'All',
    source: 'all',
    selectedId: data.initialSkillId || (skills[0] && skills[0].id) || '',
  };

  function syncUrl(selectedSkill) {
    if (!window.history || typeof window.history.replaceState !== 'function') return;
    const nextUrl = buildExplorerUrl({
      currentHref: window.location.href,
      origin: window.location.origin,
      selectedSkill,
      filters: state,
      baseSkillsUrl: (catalog.urls && catalog.urls.skills) || '',
    });
    if (!nextUrl) return;
    try {
      const currentRel = `${window.location.pathname}${window.location.search}${window.location.hash || ''}`;
      if (nextUrl !== currentRel) {
        window.history.replaceState(null, '', nextUrl);
      }
    } catch {
      // If the browser rejects the URL change, keep the current selection.
    }
  }

  function closeMobileInspector(restoreFocus = true) {
    const plate = $('#explorer-plate');
    if (!plate || !plate.classList.contains('is-inspecting')) return;
    plate.classList.remove('is-inspecting');
    if (restoreFocus && state.selectedId) {
      const listEl = $('#explorer-list');
      const selectedRow = listEl
        ? $$('.skill-row', listEl).find((row) => row.dataset.skill === state.selectedId)
        : null;
      if (selectedRow) selectedRow.focus();
    }
  }

  function setActionLinkState(linkEl, href) {
    if (!linkEl) return;
    if (href) {
      linkEl.setAttribute('href', href);
      linkEl.removeAttribute('aria-disabled');
      linkEl.removeAttribute('tabindex');
    } else {
      linkEl.removeAttribute('href');
      linkEl.setAttribute('aria-disabled', 'true');
      linkEl.setAttribute('tabindex', '-1');
    }
  }

  function clearInspector() {
    state.selectedId = '';
    const inspector = $('#skill-inspector');
    if (inspector) {
      inspector.hidden = true;
      inspector.dataset.empty = 'true';
    }
    const glyphEl = $('#ins-phase-glyph');
    if (glyphEl) {
      glyphEl.className = 'phase-glyph';
      glyphEl.innerHTML = '';
    }
    const clearTextIds = [
      '#ins-skill-title',
      '#ins-phase-badge',
      '#ins-source-badge',
      '#ins-skill-summary',
      '#ins-when',
      '#ins-output',
      '#ins-example',
      '#ins-install-cmd',
      '#ins-authority-text',
    ];
    clearTextIds.forEach((sel) => {
      const el = $(sel);
      if (el) el.textContent = '';
    });
    syncCopyValue($('#ins-copy-prompt'), '');
    syncCopyValue($('#ins-copy-install'), '');
    $$('[data-workflow-install]').forEach((block) => {
      block.hidden = true;
    });
    setActionLinkState($('#ins-send-to-cli'), '');
    setActionLinkState($('#ins-doc-link'), '');
    setActionLinkState($('#ins-source-link'), '');
    closeMobileInspector(false);
  }

  function renderInspector(skill) {
    guideGroups.forEach((group) => {
      group.hidden = !skill || !group.dataset.skillGuides.split(' ').includes(skill.id);
    });
    if (!skill) {
      clearInspector();
      return;
    }
    state.selectedId = skill.id;

    const inspector = $('#skill-inspector');
    if (inspector) {
      inspector.hidden = false;
      delete inspector.dataset.empty;
    }

    const glyphEl = $('#ins-phase-glyph');
    if (glyphEl) {
      glyphEl.className = `phase-glyph${toneClass(skill)}`;
      glyphEl.innerHTML = iconSVG(skill.icon || 'cube', 'icon');
    }

    const insId = $('#ins-skill-title');
    const insCat = $('#ins-phase-badge');
    const insSrc = $('#ins-source-badge');
    const insSum = $('#ins-skill-summary');
    const insWhen = $('#ins-when');
    const insOut = $('#ins-output');
    const insEx = $('#ins-example');
    const insInstall = $('#ins-install-cmd');
    const insAuthText = $('#ins-authority-text');
    const insAuthIcon = $('#ins-authority-icon');

    const installCmd = `${ui.installPrefix}${skill.id}${ui.installSuffix}`;
    const docUrl = `${catalog.urls.docsSkillsBase}${skill.id}/`;

    if (insId) insId.textContent = skill.id;
    if (insCat) insCat.textContent = skill.category;
    if (insSrc) insSrc.textContent = `${ui.sourcePrefix}${skill.sourceGroup}`;
    if (insSum) insSum.textContent = skill.summary;
    if (insWhen) insWhen.textContent = skill.when;
    if (insOut) insOut.textContent = skill.output;
    if (insEx) insEx.textContent = skill.example;
    syncCopyValue($('#ins-copy-prompt'), skill.example);
    if (insInstall) insInstall.textContent = installCmd;
    syncCopyValue($('#ins-copy-install'), installCmd);
    $$('[data-workflow-install]').forEach((block) => {
      block.hidden = block.dataset.workflowInstall !== skill.id;
    });
    if (insAuthText) insAuthText.textContent = skill.authority;

    const isHardGate = skill.gateTier === 'hard-gate';
    if (insAuthIcon) {
      const use = insAuthIcon.querySelector('use');
      if (use) use.setAttribute('href', isHardGate ? '#i-lock' : '#i-shield');
    }

    setActionLinkState($('#ins-send-to-cli'), `${catalog.urls.cli}?skill=${encodeURIComponent(skill.id)}`);
    setActionLinkState($('#ins-doc-link'), docUrl);
    setActionLinkState($('#ins-source-link'), skill.sourceUrl || '');

    $$('.skill-row', $('#explorer-list')).forEach((r) => {
      r.setAttribute('aria-pressed', String(r.dataset.skill === skill.id));
    });
    if (inspector) inspector.scrollTop = 0;
  }

  function renderSkillList() {
    const reconciled = reconcileExplorerState(skills, state);
    const { filtered, selectedSkill, hasActiveFilters } = reconciled;
    state.selectedId = reconciled.selectedId;

    const unit = skills.length === 1 ? ui.countSingular : ui.countPlural;
    const countEl = $('#explorer-count');
    if (countEl) countEl.textContent = `${filtered.length}${ui.countOf}${skills.length}${unit}`;
    const clearBtn = $('#explorer-clear');
    if (clearBtn) clearBtn.disabled = !hasActiveFilters;

    const listEl = $('#explorer-list');
    const emptyEl = $('#explorer-empty');
    $('#explorer-plate')?.classList.toggle('is-empty', !filtered.length);
    if (!filtered.length) {
      if (listEl) listEl.replaceChildren();
      if (emptyEl) emptyEl.hidden = false;
      renderInspector(null);
      syncUrl(null);
      return;
    }

    if (emptyEl) emptyEl.hidden = true;

    if (listEl) {
      listEl.replaceChildren(
        ...filtered.map((s) => {
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'skill-row';
          row.dataset.skill = s.id;
          row.dataset.purpose = s.category;
          row.dataset.source = s.sourceGroup;
          row.setAttribute('aria-pressed', String(s.id === state.selectedId));
          row.setAttribute('aria-controls', 'skill-inspector');
          const glyphTone = toneClass(s);
          row.innerHTML = `
            <span class="skill-row-id">
              <span class="phase-glyph is-sm${glyphTone}" aria-hidden="true">${iconSVG(s.icon || 'cube', 'icon')}</span>
              <span>${escapeHTML(s.id)}</span>
            </span>
            <span class="skill-row-summary">${escapeHTML(s.summary)}</span>
            <span class="skill-row-purpose">${escapeHTML(s.category)}</span>
          `;
          row.addEventListener('click', () => {
            renderInspector(s);
            syncUrl(s);
            if (window.matchMedia('(max-width: 960px)').matches) {
              const plate = $('#explorer-plate');
              if (plate) plate.classList.add('is-inspecting');
              const ins = $('#skill-inspector');
              if (ins) ins.focus({ preventScroll: true });
            }
          });
          return row;
        })
      );
    }

    renderInspector(selectedSkill);
    syncUrl(selectedSkill);
  }

  function resetFilters(focusSearch = false) {
    closeMobileInspector(false);
    state.query = '';
    state.purpose = 'All';
    state.source = 'all';
    const search = $('#explorer-search');
    const src = $('#explorer-source-filter');
    if (search) search.value = '';
    if (src) src.value = 'all';
    $$('.filter-pill[data-purpose]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.purpose === 'All'));
    });
    renderSkillList();
    if (focusSearch && search) search.focus();
  }

  const searchInput = $('#explorer-search');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      closeMobileInspector(false);
      state.query = e.target.value;
      renderSkillList();
    });
  }

  const sourceSelect = $('#explorer-source-filter');
  if (sourceSelect) {
    sourceSelect.addEventListener('change', (e) => {
      closeMobileInspector(false);
      state.source = e.target.value;
      renderSkillList();
    });
  }

  $$('.filter-pill[data-purpose]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeMobileInspector(false);
      state.purpose = btn.dataset.purpose;
      $$('.filter-pill[data-purpose]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      renderSkillList();
    });
  });

  const clearBtn = $('#explorer-clear');
  const emptyReset = $('#explorer-reset');
  const mobileBack = $('#ins-back-btn');
  if (clearBtn) clearBtn.addEventListener('click', () => resetFilters(true));
  if (emptyReset) emptyReset.addEventListener('click', () => resetFilters(true));
  if (mobileBack) mobileBack.addEventListener('click', () => closeMobileInspector(true));

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (isPaletteOpen()) return;
    const plate = $('#explorer-plate');
    if (plate && plate.classList.contains('is-inspecting') && window.matchMedia('(max-width: 960px)').matches) {
      e.preventDefault();
      closeMobileInspector(true);
    }
  });

  const listEl = $('#explorer-list');
  if (listEl) {
    listEl.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const rows = $$('.skill-row', listEl);
      if (!rows.length) return;
      const idx = rows.indexOf(document.activeElement);
      if (idx === -1) return;
      e.preventDefault();
      const next = rows[(idx + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length];
      next.focus();
      next.click();
    });
  }

  const validSources = sourceSelect ? Array.from(sourceSelect.options).map((o) => o.value) : [];
  const purposePills = $$('.filter-pill[data-purpose]');
  const validPurposes = purposePills.map((btn) => btn.dataset.purpose || '');
  const hydrated = hydrateSkillsFiltersFromSearch(window.location.search, validSources, validPurposes);

  state.source = hydrated.source;
  if (sourceSelect && hydrated.source !== 'all') sourceSelect.value = hydrated.source;

  state.purpose = hydrated.purpose;
  if (hydrated.purpose !== 'All') {
    purposePills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.purpose === hydrated.purpose)));
  }

  state.query = hydrated.query;
  if (searchInput && hydrated.query) searchInput.value = hydrated.query;

  renderSkillList();
}
