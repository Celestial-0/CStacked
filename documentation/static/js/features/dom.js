export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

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

export function resetCopyState(btn) {
  if (!btn) return;
  if (btn._copyTimer) {
    clearTimeout(btn._copyTimer);
    btn._copyTimer = null;
  }
  delete btn.dataset.state;
  const labelEl = btn.querySelector('span') || btn;
  if (btn.dataset.origLabel) {
    labelEl.textContent = btn.dataset.origLabel;
  }
  const iconUse = btn.querySelector('use');
  if (iconUse && btn.dataset.origIcon) {
    iconUse.setAttribute('href', btn.dataset.origIcon);
  }
}

export async function copyText(text, btn, shellData) {
  if (!btn) return;
  if (btn._copyTimer) {
    clearTimeout(btn._copyTimer);
    btn._copyTimer = null;
  }

  const value = text == null ? '' : String(text);
  if (!value) {
    resetCopyState(btn);
    return;
  }

  const labelEl = btn.querySelector('span') || btn;
  if (!btn.dataset.origLabel) btn.dataset.origLabel = labelEl.textContent;
  const iconUse = btn.querySelector('use');
  if (iconUse && !btn.dataset.origIcon) {
    btn.dataset.origIcon = iconUse.getAttribute('href') || '';
  }

  delete btn.dataset.state;
  let copied = false;

  try {
    if (!navigator.clipboard?.writeText) throw new Error();
    await navigator.clipboard.writeText(value);
    copied = true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    } finally {
      ta.remove();
      btn.focus({ preventScroll: true });
    }
  }

  btn.dataset.state = copied ? 'success' : 'error';
  if (shellData) {
    labelEl.textContent = copied ? shellData.copiedLabel : shellData.copyFallbackLabel;
  }
  if (iconUse) {
    const origHref = btn.dataset.origIcon || '';
    if (copied) {
      iconUse.setAttribute('href', origHref.endsWith('-12') ? '#i-check-12' : '#i-check');
    } else if (origHref) {
      iconUse.setAttribute('href', origHref);
    }
  }
  const live = $('#live-status');
  if (live && shellData) live.textContent = copied ? shellData.copyLiveOk : shellData.copyLiveErr;

  btn._copyTimer = setTimeout(() => {
    resetCopyState(btn);
    if (!btn.dataset.origLabel && shellData?.copyLabel) {
      labelEl.textContent = shellData.copyLabel;
    }
  }, 1800);
}
