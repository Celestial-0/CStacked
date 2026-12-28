import { $, $$, escapeHTML } from './dom.js';

// When the inspector changes stages, keep keyboard focus on the same control.
export function initRouteMap(ui, onSelect) {
  const rail = $('#wb-rail');
  const steps = $('#wb-steps');
  const toolbar = $('#wb-toolbar');
  const play = $('#wb-play');
  const readout = $('#wb-readout');
  const views = $$('.wb-views button', toolbar);
  let buttons = [];
  let index = 0;
  let lastPlayable = 0;
  let timer = 0;

  function showView(selected) {
    for (const view of views) view.setAttribute('aria-pressed', String(view === selected));
    rail.hidden = selected !== views[0];
    steps.hidden = !rail.hidden;
  }

  function syncPlay() {
    const replay = index >= lastPlayable;
    play.hidden = lastPlayable < 1;
    $('span', play).textContent = timer ? ui.pause_label : replay ? ui.replay_label : ui.play_label;
    $('use', play).setAttribute('href', timer ? '#wb-pause' : replay ? '#i-restore' : '#wb-start');
    play.classList.toggle('is-playing', Boolean(timer));
  }

  function pause() {
    if (!timer) return;
    clearInterval(timer);
    timer = 0;
    syncPlay();
  }

  function select(next) {
    pause();
    if (buttons[next]) onSelect(next);
  }

  play.addEventListener('click', () => {
    if (timer) return pause();
    if (lastPlayable < 1) return;
    if (index >= lastPlayable) onSelect(0);
    timer = window.setInterval(() => {
      if (index < lastPlayable) onSelect(index + 1);
      if (index >= lastPlayable) pause();
    }, 2600);
    syncPlay();
  });

  $('#wb-prev-step').addEventListener('click', () => select(index - 1));
  $('#wb-next-step').addEventListener('click', () => select(index + 1));
  rail.addEventListener('focusin', pause);
  steps.addEventListener('focusin', pause);
  // Keep the selected prompt and guide stable while a visitor uses the inspector.
  $('.wb-right')?.addEventListener('focusin', pause);
  views.forEach((view) => view.addEventListener('click', () => {
    pause();
    showView(view);
  }));
  rail.addEventListener('keydown', (event) => {
    const keys = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 };
    let next;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = buttons.length - 1;
    else if (keys[event.key]) next = (index + keys[event.key] + buttons.length) % buttons.length;
    else return;
    event.preventDefault();
    select(next);
    buttons[next].focus();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide', pause);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) pause(); });
    observer.observe($('.wb-left'));
  }

  function build(nodes) {
    pause();
    // Playback stops before the first gated stage. The user can still select that stage.
    const boundary = nodes.findIndex((node) => node.gated);
    lastPlayable = (boundary < 0 ? nodes.length : boundary) - 1;
    $('.wb-stepper-btns', toolbar).hidden = nodes.length < 2;
    rail.dataset.count = String(nodes.length);
    buttons = nodes.map((node) => {
      const button = document.createElement('button');
      button.type = 'button';
      const task = node.task ? ` · ${node.task}` : '';
      button.setAttribute('aria-label', `${ui.rail_aria_prefix}${node.ariaScope}: ${node.id}${task}`);
      button.innerHTML = `
        <svg class="wb-stack" viewBox="-46 -49 92 84" aria-hidden="true" shape-rendering="crispEdges">
          <path fill="url(#wb-stipple)" d="M-38 12 0 -7 38 12 0 31Z"/>
          <use href="#wb-layer"/>
          <use class="wb-middle" href="#wb-layer" y="-9"/>
          <g class="wb-lid">
            <use href="#wb-layer" y="-18"/>
            <use href="#i-${escapeHTML(node.iconName)}" x="-10" y="-28" width="20" height="20" fill="var(--glyph, currentColor)"/>
          </g>
        </svg>
        <span class="wb-map-label">
          <span class="wb-map-number">${node.gated ? escapeHTML(ui.tag_explicit) : String(node.idx + 1).padStart(2, '0')}</span>
          <span class="wb-map-id">${escapeHTML(node.id)}</span>
        </span>
        ${node.task ? `<span class="wb-map-task">${escapeHTML(node.task)}</span>` : ''}`;
      button.addEventListener('click', () => select(node.idx));
      return button;
    });
    rail.replaceChildren(...buttons);
  }

  function update(railVm, artifact, newRoute) {
    if (newRoute) build(railVm.nodes);
    for (const node of railVm.nodes) {
      const button = buttons[node.idx];
      if (node.isActive) index = node.idx;
      button.className = `wb-rail-node ${node.stateClass}`.trim();
      button.tabIndex = node.isActive ? 0 : -1;
      button.setAttribute('aria-pressed', String(node.isActive));
    }
    readout.hidden = false;
    readout.classList.toggle('is-brass', railVm.captionIsBrass);
    $('.wb-rail-caption', readout).textContent = railVm.captionText;
    $('#wb-artifact').textContent = artifact;
    syncPlay();
  }

  toolbar.hidden = false;
  showView(views[0]);
  return { update, select };
}
