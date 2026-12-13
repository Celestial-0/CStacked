export function compileRouterRules(routerRules) {
  return (routerRules || []).map((rule) => ({
    ...rule,
    regex: new RegExp(rule.pattern, 'i'),
  }));
}

export function resolveInitialRouteAction(search, scenarios = []) {
  const params = new URLSearchParams(search || '');
  const qTry = params.get('try');
  const qScenario = params.get('scenario');
  if (qTry) {
    return { type: 'simulate', query: qTry };
  }
  if (qScenario && scenarios.some((sc) => sc.key === qScenario)) {
    return { type: 'scenario', key: qScenario };
  }
  return { type: 'scenario', key: scenarios[0] ? scenarios[0].key : '' };
}

export function simulateRoute(rawQuery, { compiledRules = [], scenarios = [], scenariosByKey, routerFallback }) {
  const q = String(rawQuery || '').trim();
  if (!q) {
    return { type: 'reset', scenarioKey: scenarios[0] ? scenarios[0].key : '' };
  }

  const byKey = scenariosByKey || new Map(scenarios.map((sc) => [sc.key, sc]));
  const formatNote = (tpl) => (tpl || '').replace('{q}', () => q);

  for (const rule of compiledRules) {
    if (rule.regex.test(q)) {
      const base = rule.base_scenario ? byKey.get(rule.base_scenario) : null;
      return {
        type: 'route',
        route: {
          label: rule.label || (base ? base.label : ''),
          status: rule.status,
          guard: rule.guard || '',
          note: formatNote(rule.note_template),
          limit: rule.limit || (base ? base.limit : ''),
          steps: rule.steps || (base ? base.steps : []),
        },
      };
    }
  }

  const base = (routerFallback && byKey.get(routerFallback.base_scenario)) || scenarios[0];
  return {
    type: 'route',
    route: {
      ...base,
      status: routerFallback.status,
      note: formatNote(routerFallback.note_template),
    },
  };
}

export function getStepStatusTag(step, index, activeStepIndex, ui, skill = null) {
  if (step.gated) return index === activeStepIndex ? ui.tag_explicit_active : ui.tag_explicit;
  if (index === activeStepIndex) return ui.tag_active;
  if (skill?.gateTier === 'readiness-gate') return ui.tag_gate;
  return '';
}

export function buildInspectorViewModel(routeData, activeStepIndex, skillsById, ui) {
  if (!routeData || !routeData.steps || !routeData.steps.length) return null;
  const steps = routeData.steps;
  const step = steps[activeStepIndex] || steps[0];
  const nextStep = steps[activeStepIndex + 1];
  const skill = skillsById.get(step.id);
  if (!skill) return null;

  const autoSteps = steps.filter((s) => !s.gated);
  const hasBlockedGate = steps.some((s) => s.gated);
  const isReadinessGate = skill.gateTier === 'readiness-gate';
  const toneClass = skill.tone && skill.tone !== 'default' ? ` is-${skill.tone}` : '';

  let handoffText;
  if (step.gated) {
    handoffText = ui.handoff_gated;
  } else if (nextStep && !nextStep.gated) {
    handoffText = `${nextStep.id}${ui.handoff_arrow}${step.artifact}`;
  } else if (isReadinessGate) {
    handoffText = ui.handoff_prepare_pr;
  } else {
    handoffText = ui.handoff_terminal;
  }

  const railNodes = steps.map((s, idx) => {
    const sSkill = skillsById.get(s.id);
    const iconName = s.gated ? 'lock' : (sSkill ? sSkill.icon : 'cube');
    const stateClass = s.gated
      ? (idx === activeStepIndex ? 'is-gated is-active' : 'is-gated')
      : (idx === activeStepIndex ? 'is-active' : (idx < activeStepIndex ? 'is-past' : ''));
    const lineClass = idx > 0
      ? (s.gated ? 'is-blocked' : (idx <= activeStepIndex ? 'is-done' : ''))
      : '';
    const stageTip = s.gated ? `${s.id}${ui.rail_tip_explicit_suffix}` : s.id;
    const ariaScope = s.gated ? ui.rail_aria_blocked : `${ui.rail_aria_stage}${idx + 1}`;
    return {
      idx,
      id: s.id,
      iconName,
      stateClass,
      lineClass,
      stageTip,
      ariaScope,
      isActive: idx === activeStepIndex,
    };
  });

  const captionText = step.gated
    ? `${ui.rail_caption_explicit}${step.id}`
    : `${String(autoSteps.findIndex((s) => s.id === step.id) + 1).padStart(2, '0')} / ${String(autoSteps.length).padStart(2, '0')} · ${step.id}`;

  return {
    step,
    nextStep,
    skill,
    glyphIcon: step.gated ? 'lock' : skill.icon,
    glyphClass: `phase-glyph${step.gated ? ' is-brass' : toneClass}`,
    badgeClass: `badge ${isReadinessGate ? 'badge-teal' : 'badge-brass'}`,
    handoffText,
    rail: {
      nodes: railNodes,
      captionText,
      captionIsBrass: Boolean(step.gated),
    },
    trace: {
      routeChain: autoSteps.map((s) => s.id).join(ui.trace_sep || ' -> '),
      artifactChain: autoSteps.map((s) => s.artifact).join(ui.trace_sep || ' -> '),
      hasBlockedGate,
      autoPos: step.gated ? 0 : autoSteps.findIndex((s) => s.id === step.id) + 1,
      autoTotal: autoSteps.length,
      nextStep,
      isGated: Boolean(step.gated),
    },
    canPrev: activeStepIndex > 0,
    canNext: activeStepIndex < steps.length - 1,
  };
}
