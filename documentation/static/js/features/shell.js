import { $, $$, escapeHTML, iconSVG, copyText } from './dom.js';
import {
  buildPaletteIndex,
  buildPaletteResults,
} from '../core/catalog-query.js';

export function initShell(catalog, { onSelectWorkflow = null } = {}) {
  if (!catalog || !catalog.shell) return null;

  const shellData = catalog.shell;

  // Platform shortcut badge
  if (/Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)) {
    const shortcutEl = $('#palette-shortcut');
    if (shortcutEl) shortcutEl.textContent = shellData.shortcutMac;
  }

  // Command palette
  const isPaletteOpen = initPalette(catalog, { onSelectWorkflow });

  // Mobile navigation drawer
  const mobileBtn = $('#mobile-menu-btn');
  const mainNav = $('#main-nav');
  const siteHeader = $('.site-header');
  if (mobileBtn && mainNav) {
    const closeMobileNav = ({ restoreFocus = false } = {}) => {
      if (!mainNav.classList.contains('is-open')) return;
      mainNav.classList.remove('is-open');
      mobileBtn.setAttribute('aria-expanded', 'false');
      mobileBtn.setAttribute('aria-label', shellData.mobileOpenAria);
      if (restoreFocus) mobileBtn.focus();
    };

    mobileBtn.addEventListener('click', () => {
      const isOpen = mainNav.classList.toggle('is-open');
      mobileBtn.setAttribute('aria-expanded', String(isOpen));
      mobileBtn.setAttribute('aria-label', isOpen ? shellData.mobileCloseAria : shellData.mobileOpenAria);
    });

    mainNav.addEventListener('click', (e) => {
      if (e.target.closest('a')) closeMobileNav();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !mainNav.classList.contains('is-open')) return;
      if (isPaletteOpen()) return;
      e.preventDefault();
      closeMobileNav({ restoreFocus: true });
    });

    document.addEventListener('click', (e) => {
      if (!mainNav.classList.contains('is-open')) return;
      if (siteHeader && !siteHeader.contains(e.target)) {
        closeMobileNav();
      }
    });
  }

  // Delegated copy buttons across all pages
  document.addEventListener('click', (e) => {
    const copyBtn = e.target.closest('[data-copy]');
    if (!copyBtn || copyBtn.disabled || copyBtn.getAttribute('aria-disabled') === 'true') return;
    const value = copyBtn.dataset.copy || '';
    if (!value) return;
    copyText(value, copyBtn, shellData);
  });

  return { isPaletteOpen };
}

function initPalette(catalog, { onSelectWorkflow = null } = {}) {
  const backdrop = $('#palette-backdrop');
  const dialog = $('#palette-dialog');
  const input = $('#palette-input');
  const resultsEl = $('#palette-results');
  const emptyEl = $('#palette-empty');
  const countEl = $('#palette-count');
  if (!backdrop || !dialog || !input || !resultsEl || !emptyEl || !countEl) return () => false;

  const shellData = catalog.shell;
  const p = shellData.palette;
  let lastFocus = null;
  let prevBodyOverflow = '';
  let paletteItems = [];
  let paletteIdx = 0;

  const isPaletteOpen = () => !backdrop.hidden;

  const navigate = (url) => {
    window.location.href = url;
  };

  function runAction(actionTarget) {
    if (!actionTarget) return;
    if (actionTarget.type === 'workflow') {
      if (typeof onSelectWorkflow === 'function') {
        onSelectWorkflow(actionTarget.key);
      } else {
        navigate(`${actionTarget.homeUrl}?scenario=${encodeURIComponent(actionTarget.key)}`);
      }
      return;
    }
    if (actionTarget.type === 'navigate') {
      navigate(actionTarget.url);
    }
  }

  const allItems = buildPaletteIndex(catalog);

  function renderResults(rawQuery) {
    const results = buildPaletteResults(allItems, rawQuery, p.groups || {});
    paletteItems = results.items;

    paletteIdx = 0;
    resultsEl.scrollTop = 0;

    if (!paletteItems.length) {
      resultsEl.replaceChildren();
      emptyEl.hidden = false;
      emptyEl.innerHTML = `<p><strong>${escapeHTML(p.empty_title_prefix)}${escapeHTML(rawQuery.trim())}${escapeHTML(p.empty_title_suffix)}</strong></p><p>${p.empty_body}</p>`;
      countEl.textContent = p.zero_matches;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      return;
    }

    emptyEl.hidden = true;
    input.setAttribute('aria-expanded', 'true');
    const unit = paletteItems.length === 1 ? p.match_singular : p.match_plural;
    countEl.textContent = results.isFiltered ? `${paletteItems.length} ${unit}` : p.count_default;

    const frag = document.createDocumentFragment();

    results.groups.forEach((section) => {
      const head = document.createElement('div');
      head.className = 'palette-group-title';
      head.textContent = section.label;
      frag.append(head);

      section.items.forEach(({ item: it, index: currentIdx }) => {
        const row = document.createElement('div');
        row.className = 'palette-row';
        row.id = `palette-opt-${currentIdx}`;
        row.setAttribute('role', 'row');
        row.dataset.index = String(currentIdx);
        row.setAttribute('aria-selected', String(currentIdx === paletteIdx));

        const mainBtn = document.createElement('button');
        mainBtn.type = 'button';
        mainBtn.className = 'palette-item-main';
        mainBtn.innerHTML = `
          ${iconSVG(it.icon || 'cube', 'icon')}
          <div class="palette-item-body">
            <div class="palette-item-title">${escapeHTML(it.title)}</div>
            <div class="palette-item-sub">${escapeHTML(it.sub)}</div>
          </div>
          <span class="palette-item-badge">${escapeHTML(it.badge)}</span>
        `;
        mainBtn.addEventListener('click', () => {
          closePalette({ restoreFocus: false });
          runAction(it.actionTarget);
        });
        row.append(mainBtn);

        if (it.copy) {
          const copyBtn = document.createElement('button');
          copyBtn.type = 'button';
          copyBtn.className = 'palette-copy-btn';
          copyBtn.setAttribute('aria-label', `${p.copy_aria_prefix}${it.title}`);
          copyBtn.innerHTML = `${iconSVG('copy-12', 'icon icon-12')}<span>${escapeHTML(shellData.copyLabel)}</span>`;
          copyBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            copyText(it.copy, copyBtn, shellData);
          });
          row.append(copyBtn);
        }

        row.addEventListener('mouseenter', () => setActive(currentIdx));
        frag.append(row);
      });
    });

    resultsEl.replaceChildren(frag);
    input.setAttribute('aria-activedescendant', `palette-opt-${paletteIdx}`);
  }

  function setActive(newIdx) {
    if (!paletteItems.length) return;
    paletteIdx = (newIdx + paletteItems.length) % paletteItems.length;
    let activeId = '';
    $$('.palette-row', resultsEl).forEach((row) => {
      const active = Number(row.dataset.index) === paletteIdx;
      row.setAttribute('aria-selected', String(active));
      if (active) {
        activeId = row.id;
        row.scrollIntoView({ block: 'nearest' });
      }
    });
    if (activeId) input.setAttribute('aria-activedescendant', activeId);
    else input.removeAttribute('aria-activedescendant');
  }

  function openPalette() {
    if (!backdrop.hidden) return;
    lastFocus = document.activeElement;
    prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    backdrop.hidden = false;
    input.value = '';
    renderResults('');
    requestAnimationFrame(() => input.focus());
  }

  function closePalette({ restoreFocus = true } = {}) {
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    document.body.style.overflow = prevBodyOverflow;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    const target = lastFocus;
    lastFocus = null;
    if (restoreFocus && target && target.isConnected && typeof target.focus === 'function') {
      target.focus();
    }
  }

  const openBtn = $('#open-palette');
  const closeBtn = $('#palette-close');
  if (openBtn) openBtn.addEventListener('click', openPalette);
  if (closeBtn) closeBtn.addEventListener('click', () => closePalette());
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closePalette();
  });
  input.addEventListener('input', () => renderResults(input.value));

  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closePalette();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(paletteIdx + 1);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(paletteIdx - 1);
      return;
    }
    if (e.key === 'Home' && paletteItems.length) {
      e.preventDefault();
      setActive(0);
      return;
    }
    if (e.key === 'End' && paletteItems.length) {
      e.preventDefault();
      setActive(paletteItems.length - 1);
      return;
    }
    if (e.key === 'Enter' && document.activeElement === input) {
      e.preventDefault();
      const item = paletteItems[paletteIdx];
      if (item) {
        closePalette({ restoreFocus: false });
        runAction(item.actionTarget);
      }
      return;
    }
    if (e.key === 'Tab') {
      const focusables = $$('button, input', dialog).filter((el) => !el.disabled && el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !backdrop.hidden) {
      e.preventDefault();
      closePalette();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (backdrop.hidden) openPalette();
      else closePalette();
      return;
    }
    const tag = document.activeElement ? document.activeElement.tagName : '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (!typing && e.key === '/' && backdrop.hidden) {
      e.preventDefault();
      openPalette();
    }
  });

  return isPaletteOpen;
}
