import { $, $$ } from './dom.js';

export function initDocs() {
  const article = $('#docs-article');
  const tocList = $('#docs-toc-list');
  if (!article || !tocList) return;

  const headings = $$('h2[id]', article);
  const tocLinks = $$('.toc-link[data-toc-id]', tocList);
  let activeId = '';
  let clickLockUntil = 0;

  const setActiveToc = (id) => {
    if (!id || id === activeId) return;
    activeId = id;
    tocLinks.forEach((a) => {
      if (a.dataset.tocId === id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  };

  // Smooth scroll on ToC link click + update URL hash without jump
  tocLinks.forEach((link) => {
    link.addEventListener('click', (e) => {
      const id = link.dataset.tocId;
      const target = document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      clickLockUntil = Date.now() + (prefersReduced ? 120 : 650);
      target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
      if (window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, '', `#${encodeURIComponent(id)}`);
      }
      setActiveToc(id);
    });
  });

  // Track active heading while scrolling, including bottom-of-page headings
  if (headings.length && tocLinks.length) {
    const syncActiveHeading = () => {
      if (Date.now() < clickLockUntil) return;
      const docEl = document.documentElement;
      const atBottom = window.innerHeight + window.scrollY >= docEl.scrollHeight - 4;
      if (atBottom) {
        setActiveToc(headings[headings.length - 1].id);
        return;
      }
      const offset = 112;
      let current = headings[0].id;
      for (const h of headings) {
        if (h.getBoundingClientRect().top <= offset) current = h.id;
        else break;
      }
      setActiveToc(current);
    };

    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        syncActiveHeading();
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    const initialHash = window.location.hash ? decodeURIComponent(window.location.hash.slice(1)) : '';
    if (initialHash && headings.some((h) => h.id === initialHash)) {
      setActiveToc(initialHash);
    } else {
      syncActiveHeading();
    }
  }

  // The summary is hidden on desktop, so a closed mobile index must reopen.
  const details = $('#docs-nav-details');
  if (details) {
    const narrow = window.matchMedia('(max-width: 960px)');
    const syncIndex = () => { details.open = !narrow.matches; };
    syncIndex();
    narrow.addEventListener('change', syncIndex);
  }
}
