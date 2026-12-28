import { createCopyController } from '../core/copy-controller.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const copyController = createCopyController();

export function escapeHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function iconSVG(name, cls = 'icon') {
  return `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

export function readJSON(id) {
  const el = document.getElementById(id);
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || 'null');
  } catch {
    return null;
  }
}

function captureCopyOriginals(btn) {
  const labelEl = btn.querySelector('span') || btn;
  if (btn.dataset.origLabel === undefined) {
    btn.dataset.origLabel = labelEl.textContent || '';
  }
  const iconUse = btn.querySelector('use');
  if (iconUse && btn.dataset.origIcon === undefined) {
    btn.dataset.origIcon = iconUse.getAttribute('href') || '';
  }
  return { labelEl, iconUse };
}

function applyResetVisual(btn) {
  if (!btn) return;
  delete btn.dataset.state;
  const labelEl = btn.querySelector('span') || btn;
  if (btn.dataset.origLabel !== undefined && btn.dataset.origLabel !== '') {
    labelEl.textContent = btn.dataset.origLabel;
  }
  const iconUse = btn.querySelector('use');
  if (iconUse && btn.dataset.origIcon) {
    iconUse.setAttribute('href', btn.dataset.origIcon);
  }
}

function fallbackExecCopy(value, focusTarget) {
  const ta = document.createElement('textarea');
  ta.value = value;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.append(ta);
  try {
    ta.select();
    return typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
  } finally {
    ta.remove();
    if (focusTarget?.isConnected) focusTarget.focus({ preventScroll: true });
  }
}

export function syncCopyValue(btn, value) {
  if (!btn) return;
  const nextValue = String(value ?? '');
  btn.dataset.copy = nextValue;
  btn.disabled = !nextValue;
  btn.setAttribute('aria-disabled', String(!nextValue));
  copyController.setValue(btn, nextValue, applyResetVisual);
}

export function resetCopyState(btn) {
  if (!btn) return;
  copyController.reset(btn, applyResetVisual);
}

export async function copyText(text, btn, shellData) {
  if (!btn) return;
  const { labelEl, iconUse } = captureCopyOriginals(btn);
  const initialFocus = document.activeElement;
  return copyController.copy(btn, String(text ?? ''), {
    write: (value) => navigator.clipboard.writeText(value),
    isAvailable: () => btn.isConnected && !btn.disabled && !btn.closest('[hidden]'),
    fallback: (value) => fallbackExecCopy(value, document.activeElement === initialFocus ? btn : document.activeElement),
    onReset: applyResetVisual,
    onResult: (target, { copied }) => {
      target.dataset.state = copied ? 'success' : 'error';
      if (shellData) {
        labelEl.textContent = copied ? shellData.copiedLabel : shellData.copyFallbackLabel;
      }
      if (iconUse) {
        const origHref = target.dataset.origIcon || '';
        if (copied) {
          iconUse.setAttribute('href', origHref.endsWith('-12') ? '#i-check-12' : '#i-check');
        } else if (origHref) {
          iconUse.setAttribute('href', origHref);
        }
      }
    },
    onAnnounce: ({ copied }) => {
      const live = $('#live-status');
      if (live && shellData) {
        live.textContent = copied ? shellData.copyLiveOk : shellData.copyLiveErr;
      }
    },
  });
}
