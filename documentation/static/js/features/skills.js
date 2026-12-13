import { $, $$, escapeHTML, iconSVG, readJSON, resetCopyState } from './dom.js';
import {
  filterSkills,
  hydrateSkillsFiltersFromSearch,
  resolveSelectedSkillId,
} from '../core/catalog-query.js';

export function initSkills(catalog, { isPaletteOpen = () => false } = {}) {
  const data = readJSON('skills-data');
  if (!data || !catalog || !$('#skills')) return;

  const ui = data.ui;
  const skills = catalog.skills || [];
  const byId = new Map(skills.map((s) => [s.id, s]));
  const toneClass = (skill) => (skill.tone && skill.tone !== 'default' ? ` is-${skill.tone}` : '');

  const state = {
    query: '',
    purpose: 'All',
    source: 'all',
    selectedId: data.initialSkillId || (skills[0] && skills[0].id) || '',
  };

  function closeMobileInspector(restoreFocus = true) {
    const plate = $('#explorer-plate');
    if (!plate || !plate.classList.contains('is-inspecting')) return;
    plate.classList.remove('is-inspecting');
    if (restoreFocus) {
      const listEl = $('#explorer-list');
      const selectedRow = listEl
        ? $$('.skill-row', listEl).find((row) => row.dataset.skill === state.selectedId)
        : null;
      if (selectedRow) selectedRow.focus();
    }
  }

  function renderInspector(skill) {
    if (!skill) return;
    state.selectedId = skill.id;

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
    const insCopyPrompt = $('#ins-copy-prompt');
    const insInstall = $('#ins-install-cmd');
    const insCopyInstall = $('#ins-copy-install');
    const insAuthText = $('#ins-authority-text');
    const insAuthIcon = $('#ins-authority-icon');
    const insCli = $('#ins-send-to-cli');
    const insDoc = $('#ins-doc-link');
    const insSourceLink = $('#ins-source-link');

    const installCmd = `${ui.installPrefix}${skill.id}${ui.installSuffix}`;
    const docUrl = `${catalog.urls.docsSkillsBase}${skill.id}/`;

    if (insId) insId.textContent = skill.id;
    if (insCat) insCat.textContent = skill.category;
    if (insSrc) insSrc.textContent = `${ui.sourcePrefix}${skill.sourceGroup}`;
    if (insSum) insSum.textContent = skill.summary;
    if (insWhen) insWhen.textContent = skill.when;
    if (insOut) insOut.textContent = skill.output;
    if (insEx) insEx.textContent = skill.example;
    if (insCopyPrompt) {
      insCopyPrompt.dataset.copy = skill.example;
      resetCopyState(insCopyPrompt);
    }
    if (insInstall) insInstall.textContent = installCmd;
    if (insCopyInstall) {
      insCopyInstall.dataset.copy = installCmd;
      resetCopyState(insCopyInstall);
    }
    if (insAuthText) insAuthText.textContent = skill.authority;

    const isHardGate = skill.gateTier === 'hard-gate';
    if (insAuthIcon) {
      const use = insAuthIcon.querySelector('use');
      if (use) use.setAttribute('href', isHardGate ? '#i-lock' : '#i-shield');
    }

    if (insCli) insCli.href = `${catalog.urls.cli}?skill=${encodeURIComponent(skill.id)}`;
    if (insDoc) insDoc.href = docUrl;
    if (insSourceLink) insSourceLink.href = skill.sourceUrl;

    $$('.skill-row', $('#explorer-list')).forEach((r) => {
      r.setAttribute('aria-pressed', String(r.dataset.skill === skill.id));
    });
    const inspector = $('#skill-inspector');
    if (inspector) inspector.scrollTop = 0;
  }

  function renderSkillList() {
    const filtered = filterSkills(skills, state);

    const unit = filtered.length === 1 ? ui.countSingular : ui.countPlural;
    const countEl = $('#explorer-count');
    if (countEl) countEl.textContent = `${filtered.length}${ui.countOf}${skills.length}${unit}`;
    const clearBtn = $('#explorer-clear');
    if (clearBtn) clearBtn.disabled = !(state.query || state.purpose !== 'All' || state.source !== 'all');

    const listEl = $('#explorer-list');
    const emptyEl = $('#explorer-empty');
    if (!filtered.length) {
      listEl.replaceChildren();
      if (emptyEl) emptyEl.hidden = false;
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    state.selectedId = resolveSelectedSkillId(filtered, state.selectedId);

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
          if (s.url && window.history && window.history.replaceState) {
            try {
              const targetUrl = new URL(s.url, window.location.origin);
              if (targetUrl.origin === window.location.origin) {
                window.history.replaceState(null, '', targetUrl.pathname + window.location.search);
              }
            } catch {
              // ignore invalid URL
            }
          }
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

    const activeSkill = byId.get(state.selectedId);
    if (activeSkill) renderInspector(activeSkill);
  }

  function resetFilters(focusSearch = false) {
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
      state.query = e.target.value;
      renderSkillList();
    });
  }

  const sourceSelect = $('#explorer-source-filter');
  if (sourceSelect) {
    sourceSelect.addEventListener('change', (e) => {
      state.source = e.target.value;
      renderSkillList();
    });
  }

  $$('.filter-pill[data-purpose]').forEach((btn) => {
    btn.addEventListener('click', () => {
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
    if (plate && plate.classList.contains('is-inspecting')) {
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
