import { $, $$, escapeHTML, iconSVG, readJSON, syncCopyValue } from './dom.js';
import { initRouteMap } from './route-map.js';
import {
  buildInspectorViewModel,
  compileRouterRules,
  getStepStatusTag,
  resolveInitialRouteAction,
  simulateRoute,
} from '../core/router-engine.js';

export function initWorkbench(catalog) {
  const data = readJSON('workbench-data');
  if (!data || !catalog || !$('#workbench-plate')) return null;

  const ui = data.ui;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const byId = new Map((catalog.skills || []).map((s) => [s.id, s]));
  const scenariosByKey = new Map((data.scenarios || []).map((sc) => [sc.key, sc]));
  const compiledRules = compileRouterRules(data.routerRules);

  let activeRouteData = null;
  let activeStepIndex = 0;
  const routeMap = initRouteMap(ui, (index) => {
    activeStepIndex = index;
    renderWorkbenchInspector();
  });

  function renderWorkbenchInspector(newRoute = false) {
    const routeData = activeRouteData;
    const vm = buildInspectorViewModel(routeData, activeStepIndex, byId, ui);
    if (!vm) return;

    routeMap.update(vm.rail, vm.step.artifact, newRoute);

    $$('.wb-step', $('#wb-steps')).forEach((el, idx) => {
      el.setAttribute('aria-pressed', String(idx === activeStepIndex));
      const tagEl = el.querySelector('.wb-step-tag');
      const step = routeData.steps[idx];
      if (tagEl) tagEl.textContent = getStepStatusTag(step, idx, activeStepIndex, ui, byId.get(step.id));
    });

    const insGlyph = $('#wb-ins-glyph');
    if (insGlyph) {
      insGlyph.innerHTML = iconSVG(vm.glyphIcon, 'icon');
      insGlyph.className = vm.glyphClass;
    }

    const insId = $('#wb-ins-id');
    const badge = $('#wb-ins-limit-badge');
    const insInput = $('#wb-ins-input');
    const inputRow = $('#wb-ins-input-row');
    const insOutput = $('#wb-ins-output');
    const insLimit = $('#wb-ins-limit');
    const insNext = $('#wb-ins-next');
    const insPrompt = $('#wb-ins-prompt');
    const wbCopy = $('#wb-copy-prompt');
    const linkExplorer = $('#wb-link-explorer');
    const linkCli = $('#wb-link-cli');
    const noteEl = $('#wb-route-note');

    if (insId) insId.textContent = vm.skill.id;
    if (badge) {
      badge.textContent = vm.skill.limitBadge;
      badge.className = vm.badgeClass;
    }
    if (insInput) insInput.textContent = vm.step.input || '';
    if (inputRow) inputRow.hidden = !vm.step.input;
    if (insOutput) insOutput.textContent = vm.skill.output;
    if (insLimit) insLimit.textContent = vm.skill.authority;
    if (insNext) insNext.textContent = vm.handoffText;

    if (insPrompt) insPrompt.textContent = vm.skill.example;
    syncCopyValue(wbCopy, vm.skill.example);
    if (linkExplorer) linkExplorer.href = vm.skill.url;
    for (const link of $$('[data-wb-guide]')) link.hidden = link.dataset.wbGuide !== vm.guide;
    if (linkCli) {
      const baseCli = linkCli.getAttribute('href').split('?')[0];
      linkCli.href = `${baseCli}?skill=${encodeURIComponent(vm.skill.id)}`;
    }
    if (noteEl) noteEl.textContent = routeData.note;

    const { trace } = vm;
    const routeValueHTML = trace.hasBlockedGate
      ? `<span class="tv">${escapeHTML(trace.routeChain)}</span> <span class="tb">${escapeHTML(ui.trace_blocked_suffix)}</span>`
      : `<span class="tv">${escapeHTML(trace.routeChain)}</span>`;

    let currentValueHTML;
    if (trace.isGated) {
      currentValueHTML = `<span class="tb">${escapeHTML(vm.skill.id)} ${escapeHTML(ui.trace_gated_note)}</span>`;
    } else {
      const nextHint = trace.nextStep
        ? (trace.nextStep.gated
          ? ` <span class="tk">${escapeHTML(ui.trace_boundary_label)}</span> <span class="tb">${escapeHTML(ui.trace_boundary_val)}</span>`
          : ` <span class="tk">${escapeHTML(ui.trace_next_label)}</span> <span class="tv">${escapeHTML(trace.nextStep.id)}</span>`)
        : '';
      currentValueHTML = `<span class="ta">${escapeHTML(vm.skill.id)}</span> <span class="tk">(${trace.autoPos}/${trace.autoTotal})</span>${nextHint}`;
    }

    const traceEl = $('#wb-trace-code');
    if (traceEl) {
      traceEl.innerHTML =
        `<span class="tk">${escapeHTML(ui.trace_route)}</span><span>${routeValueHTML}</span>` +
        `<span class="tk">${escapeHTML(ui.trace_artifacts)}</span><span>${escapeHTML(trace.artifactChain)}</span>` +
        `<span class="tk">${escapeHTML(ui.trace_current)}</span><span>${currentValueHTML}</span>` +
        `<span class="tk">${escapeHTML(ui.trace_limit)}</span><span>${escapeHTML(routeData.limit)}</span>`;
    }

    const prevBtn = $('#wb-prev-step');
    const nextBtn = $('#wb-next-step');
    if (prevBtn) prevBtn.disabled = !vm.canPrev;
    if (nextBtn) nextBtn.disabled = !vm.canNext;
  }

  function renderWorkbench(routeData, stepIndex = 0, animate = false) {
    activeRouteData = routeData;
    activeStepIndex = Math.max(0, Math.min(stepIndex, routeData.steps.length - 1));

    const statusBar = $('#wb-status-bar');
    const statusText = $('#wb-status-text');
    if (statusText) statusText.textContent = routeData.status;
    if (statusBar) statusBar.classList.toggle('is-guarded', Boolean(routeData.guard));

    const guardBanner = $('#wb-guard-banner');
    const guardText = $('#wb-guard-text');
    if (guardBanner && guardText) {
      if (routeData.guard) {
        guardBanner.hidden = false;
        guardText.innerHTML = routeData.guard;
      } else {
        guardBanner.hidden = true;
        guardText.textContent = '';
      }
    }

    const stepsEl = $('#wb-steps');
    if (stepsEl) {
      stepsEl.classList.remove('is-entering');
      stepsEl.dataset.count = String(routeData.steps.length);
      stepsEl.replaceChildren(
        ...routeData.steps.map((step, idx) => {
          const skill = byId.get(step.id);
          const iconName = step.gated ? 'lock' : (skill ? skill.icon : 'cube');
          const tag = getStepStatusTag(step, idx, activeStepIndex, ui, skill);
          const phaseUpper = (skill ? skill.category : ui.meta_phase_fallback).toUpperCase();
          const metaText = step.gated
            ? `${ui.meta_explicit_prefix}${phaseUpper}`
            : `${String(idx + 1).padStart(2, '0')} · ${phaseUpper}`;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'wb-step';
          btn.dataset.stepIndex = String(idx);
          if (step.gated) btn.dataset.gated = 'true';
          btn.setAttribute('aria-pressed', String(idx === activeStepIndex));
          btn.innerHTML = `
            <div class="wb-step-top">
              <span class="wb-step-meta">
                ${iconSVG(iconName, 'icon wb-step-icon')}
                <span>${escapeHTML(metaText)}</span>
              </span>
              <span class="wb-step-tag">${escapeHTML(tag)}</span>
            </div>
            <div class="wb-step-id">${escapeHTML(step.id)}</div>
            <div class="wb-step-desc">${escapeHTML(step.short)}</div>
          `;
          btn.addEventListener('click', () => routeMap.select(idx));
          return btn;
        })
      );
      if (animate && !reduceMotion.matches) {
        requestAnimationFrame(() => stepsEl.classList.add('is-entering'));
      }
    }

    renderWorkbenchInspector(true);
  }

  function setActiveTab(key) {
    $$('.wb-tab').forEach((tab, i) => {
      const selected = tab.dataset.scenario === key;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected || (!key && i === 0) ? 0 : -1;
    });
    const panel = $('#wb-panel');
    if (!panel) return;
    if (key) {
      panel.removeAttribute('aria-label');
      panel.setAttribute('aria-labelledby', `tab-${key}`);
    } else {
      panel.removeAttribute('aria-labelledby');
      panel.setAttribute('aria-label', ui.simulated_panel_aria);
    }
  }

  function selectScenario(key, clearInput = true, animate = false) {
    const scenario = scenariosByKey.get(key) || data.scenarios[0];
    if (!scenario) return;
    setActiveTab(scenario.search_only ? null : scenario.key);
    const input = $('#wb-task-input');
    if (clearInput && input) input.value = '';
    renderWorkbench(scenario, 0, animate);
  }

  function simulateTaskRoute(rawQuery) {
    const result = simulateRoute(rawQuery, {
      compiledRules,
      scenarios: data.scenarios,
      scenariosByKey,
      routerFallback: data.routerFallback,
    });

    if (result.type === 'reset') {
      selectScenario(result.scenarioKey, true, true);
      return;
    }

    setActiveTab(null);
    renderWorkbench(result.route, 0, true);
  }

  $$('.wb-tab').forEach((tab, idx, all) => {
    tab.addEventListener('click', () => selectScenario(tab.dataset.scenario, true, true));
    tab.addEventListener('keydown', (e) => {
      let next;
      if (e.key === 'Home') next = all[0];
      else if (e.key === 'End') next = all[all.length - 1];
      else if (e.key === 'ArrowRight') next = all[(idx + 1) % all.length];
      else if (e.key === 'ArrowLeft') next = all[(idx + all.length - 1) % all.length];
      else return;
      e.preventDefault();
      next.focus();
      selectScenario(next.dataset.scenario, true, true);
    });
  });

  const routerForm = $('#wb-router-form');
  if (routerForm) {
    routerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      simulateTaskRoute($('#wb-task-input').value);
    });
  }

  function focusWorkbenchPlate() {
    const plate = $('#workbench-plate');
    if (plate) {
      if (!plate.hasAttribute('tabindex')) plate.setAttribute('tabindex', '-1');
      // If the inspector is taller than the screen, scroll to the task form.
      const target = routerForm && plate.offsetHeight > window.innerHeight ? routerForm : plate;
      target.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
      plate.focus({ preventScroll: true });
    }
    const live = $('#live-status');
    if (live && activeRouteData?.status) {
      live.textContent = activeRouteData.status;
    }
  }

  $$('[data-try-route]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const q = chip.dataset.tryRoute || '';
      const input = $('#wb-task-input');
      if (input) input.value = q;
      simulateTaskRoute(q);
      focusWorkbenchPlate();
    });
  });

  $$('[data-boundary-action="simulate-merge"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $('#wb-task-input');
      if (input) input.value = ui.simulate_merge_query;
      simulateTaskRoute(ui.simulate_merge_query);
      focusWorkbenchPlate();
    });
  });

  const initialAction = resolveInitialRouteAction(window.location.search, data.scenarios);
  if (initialAction.type === 'simulate') {
    const input = $('#wb-task-input');
    if (input) input.value = initialAction.query;
    simulateTaskRoute(initialAction.query);
  } else {
    selectScenario(initialAction.key, true, false);
  }

  return {
    selectScenario(key, { scroll = false } = {}) {
      selectScenario(key, true, true);
      if (scroll) {
        const plate = $('#workbench-plate');
        if (plate) {
          plate.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'nearest' });
        }
      }
    },
  };
}
