import { $, $$, escapeHTML, readJSON, syncCopyValue } from './dom.js';
import {
  buildCliViewModel,
  createInitialCliState,
  filterSkillIds,
  hydrateCliStateFromSearch,
} from '../core/cli-command.js';

export function initCLI(catalog) {
  const data = readJSON('cli-data');
  if (!data || !catalog || !$('#cli')) return;

  const skillIds = (catalog.skills || []).map((s) => s.id);
  const keywordsById = new Map((catalog.skills || []).map((s) => [s.id, s.keywords]));
  const agentOrder = $$('[data-cli-agent]').map((btn) => btn.dataset.cliAgent);
  const categoryOrder = $$('[data-cli-cat]').map((btn) => btn.dataset.cliCat);

  let cliState = createInitialCliState(data.defaultDir);

  // A different command or destination needs its own decision about --force.
  function renderChangedSelection() {
    cliState.force = false;
    if (forceCb) forceCb.checked = false;
    renderCLI();
  }

  function renderCliSkillChips() {
    const grid = $('#cli-skill-chips');
    if (!grid) return;
    const list = filterSkillIds(skillIds, cliState.skillFilter, keywordsById);
    const empty = $('#cli-skill-empty');
    if (empty) empty.hidden = list.length > 0;
    grid.replaceChildren(
      ...list.map((id) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'skill-toggle-chip';
        btn.dataset.cliSkill = id;
        btn.setAttribute('aria-pressed', String(cliState.skills.has(id)));
        btn.textContent = id;
        btn.addEventListener('click', () => {
          if (cliState.skills.has(id)) cliState.skills.delete(id);
          else cliState.skills.add(id);
          btn.setAttribute('aria-pressed', String(cliState.skills.has(id)));
          renderChangedSelection();
        });
        return btn;
      })
    );
  }

  function renderCLI() {
    const vm = buildCliViewModel(cliState, {
      explain: data.explain,
      workflow: data.workflow,
      lean: data.lean,
      agentOrder,
      categoryOrder,
    });

    const { visibility } = vm;
    const nativeOptions = $('#cli-native-options');
    const githubNote = $('#cli-github-note');
    const scopeTargets = $('#cli-scope-and-targets');
    const dirLabel = $('#cli-dir-label');
    const dirError = $('#cli-dir-error');
    const targetsWrap = $('#cli-targets-group-wrap');
    const catPicker = $('#cli-category-picker');
    const skillPicker = $('#cli-skill-picker');
    const workflowNote = $('#cli-workflow-note');
    const leanRequirements = $('#cli-lean-requirements');
    const flagsWrap = $('#cli-flags-wrap');
    const forceWarning = $('#cli-force-warning');

    if (nativeOptions) nativeOptions.hidden = !visibility.showNativeOptions;
    if (githubNote) githubNote.hidden = !visibility.showGithubNote;
    if (scopeTargets) scopeTargets.hidden = !visibility.showScopeTargets;
    if (dirLabel) dirLabel.hidden = !visibility.showDirInput;
    if (dirInput) {
      dirInput.hidden = !visibility.showDirInput;
      dirInput.setAttribute('aria-invalid', String(visibility.showDirError));
      if (visibility.showDirError) dirInput.setAttribute('aria-describedby', 'cli-dir-error');
      else dirInput.removeAttribute('aria-describedby');
    }
    if (dirError) dirError.hidden = !visibility.showDirError;
    if (targetsWrap) targetsWrap.hidden = !visibility.showTargetsWrap;
    if (catPicker) catPicker.hidden = !visibility.showCategoryPicker;
    if (skillPicker) skillPicker.hidden = !visibility.showSkillPicker;
    if (workflowNote) workflowNote.hidden = !visibility.showWorkflowNote;
    if (addCompanion) addCompanion.hidden = !visibility.showAddCompanion || !skillIds.includes(data.workflow.companion);
    if (leanRequirements) leanRequirements.hidden = !visibility.showLeanRequirements;
    if (flagsWrap) flagsWrap.hidden = !visibility.showFlagsWrap;
    if (forceWarning) forceWarning.hidden = !visibility.showForceWarning;

    const bar = $('#cli-output-label');
    if (bar) bar.textContent = vm.outputLabel;

    const cmdEl = $('#cli-generated-cmd');
    const copyBtn = $('#cli-copy-main');
    const terminalWell = cmdEl ? cmdEl.closest('.terminal-well') : null;
    if (cmdEl) cmdEl.textContent = vm.displayCmd;
    if (terminalWell) {
      terminalWell.dataset.incomplete = String(!vm.canCopy);
    }
    syncCopyValue(copyBtn, vm.cmd);

    const explainEl = $('#cli-explain-list');
    if (explainEl) {
      explainEl.innerHTML = vm.explain
        .map(([k, v]) => `<li><span class="ek">${escapeHTML(k)}</span><span class="ev">${escapeHTML(v)}</span></li>`)
        .join('');
    }

    const rStatus = $('#cli-recipe-status');
    const rStatusCopy = $('#cli-copy-status');
    const rList = $('#cli-recipe-list');
    const rListCopy = $('#cli-copy-list');
    if (rStatus) {
      rStatus.textContent = vm.statusCmd;
      const row = rStatus.closest('.recipe-row');
      if (row) row.hidden = !vm.statusCmd;
    }
    syncCopyValue(rStatusCopy, vm.statusCmd);

    if (rList) rList.textContent = vm.listCmd;
    syncCopyValue(rListCopy, vm.listCmd);
  }

  $$('[data-cli-route]').forEach((btn) =>
    btn.addEventListener('click', () => {
      if (cliState.route === btn.dataset.cliRoute) return;
      cliState.route = btn.dataset.cliRoute;
      $$('[data-cli-route]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      renderChangedSelection();
    })
  );

  $$('[data-cli-runner]').forEach((btn) =>
    btn.addEventListener('click', () => {
      if (cliState.runner === btn.dataset.cliRunner) return;
      cliState.runner = btn.dataset.cliRunner;
      $$('[data-cli-runner]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      renderChangedSelection();
    })
  );

  $$('[data-cli-action]').forEach((btn) =>
    btn.addEventListener('click', () => {
      if (cliState.action === btn.dataset.cliAction) return;
      cliState.action = btn.dataset.cliAction;
      $$('[data-cli-action]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      renderChangedSelection();
    })
  );

  $$('[data-cli-scope]').forEach((btn) =>
    btn.addEventListener('click', () => {
      if (cliState.scope === btn.dataset.cliScope) return;
      cliState.scope = btn.dataset.cliScope;
      $$('[data-cli-scope]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      renderChangedSelection();
    })
  );

  const dirInput = $('#cli-dir-path');
  if (dirInput) {
    dirInput.addEventListener('input', (e) => {
      cliState.dir = e.target.value;
      renderChangedSelection();
    });
  }

  $$('[data-cli-agent]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const val = btn.dataset.cliAgent;
      if (!val) return;
      if (cliState.agents.has(val)) cliState.agents.delete(val);
      else cliState.agents.add(val);
      btn.setAttribute('aria-pressed', String(cliState.agents.has(val)));
      renderChangedSelection();
    })
  );

  $$('[data-cli-subset]').forEach((btn) =>
    btn.addEventListener('click', () => {
      if (cliState.subset === btn.dataset.cliSubset) return;
      cliState.subset = btn.dataset.cliSubset;
      $$('[data-cli-subset]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      if (cliState.subset === 'skills') renderCliSkillChips();
      renderChangedSelection();
    })
  );

  $$('[data-cli-cat]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const val = btn.dataset.cliCat;
      if (!val) return;
      if (cliState.categories.has(val)) cliState.categories.delete(val);
      else cliState.categories.add(val);
      btn.setAttribute('aria-pressed', String(cliState.categories.has(val)));
      renderChangedSelection();
    })
  );

  const skillFilter = $('#cli-skill-filter');
  if (skillFilter) {
    skillFilter.addEventListener('input', (e) => {
      cliState.skillFilter = e.target.value;
      renderCliSkillChips();
    });
  }

  const skillClear = $('#cli-skill-clear');
  if (skillClear) {
    skillClear.addEventListener('click', () => {
      cliState.skills.clear();
      renderCliSkillChips();
      renderChangedSelection();
    });
  }

  const addCompanion = $('#cli-add-companion');
  if (addCompanion) {
    addCompanion.addEventListener('click', () => {
      const id = data.workflow.companion;
      if (addCompanion.hidden || !skillIds.includes(id)) return;
      cliState.skills.add(id);
      cliState.skillFilter = '';
      if (skillFilter) skillFilter.value = '';
      renderCliSkillChips();
      renderChangedSelection();
      $(`[data-cli-skill="${id}"]`)?.focus();
    });
  }

  const yesCb = $('#cli-flag-yes');
  const forceCb = $('#cli-flag-force');
  if (yesCb) {
    yesCb.addEventListener('change', (e) => {
      cliState.yes = e.target.checked;
      renderCLI();
    });
  }
  if (forceCb) {
    forceCb.addEventListener('change', (e) => {
      cliState.force = e.target.checked;
      renderCLI();
    });
  }

  const hydrated = hydrateCliStateFromSearch(cliState, window.location.search, skillIds);
  if (hydrated !== cliState) {
    cliState = hydrated;
    $$('[data-cli-subset]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cliSubset === 'skills')));
    renderCliSkillChips();
  }

  renderCLI();
}
