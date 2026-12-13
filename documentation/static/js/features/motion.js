import { $, $$ } from './dom.js';

export function initMotion() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const meterWrap = $('.scroll-meter');
  const meterFill = $('#scroll-meter-fill');
  const plates = $$('[data-parallax="plate"]');
  const parallaxCols = $$('[data-parallax-col]');
  const revealTargets = $$('[data-reveal], [data-reveal-item]');

  // 1. Scroll Reveal Choreography (armed strictly after user scroll so static initial renders stay 100% opaque)
  let revealsArmed = false;
  let revealObserver = null;

  function armScrollReveals() {
    if (revealsArmed || reduceMotion.matches || !revealTargets.length) return;
    revealsArmed = true;
    const vh = window.innerHeight || 900;
    revealTargets.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < vh * 0.96) el.classList.add('is-revealed');
    });
    document.documentElement.classList.add('js-scroll-armed');
    if ('IntersectionObserver' in window) {
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-revealed');
              revealObserver.unobserve(entry.target);
            }
          });
        },
        { rootMargin: '0px 0px -36px 0px', threshold: 0.08 }
      );
      revealTargets.forEach((el) => {
        if (!el.classList.contains('is-revealed')) revealObserver.observe(el);
      });
    } else {
      revealTargets.forEach((el) => el.classList.add('is-revealed'));
    }
  }

  // 2. Scroll Progress Meter + Plate & Column Parallax + Live HUD
  const plateHudRefs = plates.map((plate) => {
    const hud = plate.querySelector('.plate-hud');
    const baseText = plate.dataset.hudBase || (hud ? hud.textContent.trim() : '');
    const algo = plate.dataset.hudAlgo || (baseText.includes('BAYER') ? 'BAYER 8×8' : 'ATKINSON');
    const img = plate.querySelector('.plate-art-img');
    return {
      plate,
      hud,
      baseText,
      algo,
      img,
      media: plate.querySelector('.photo-plate-media, .dark-photo-plate-media'),
      reticle: plate.querySelector('.plate-reticle'),
    };
  });

  function resetReducedMotionState() {
    plates.forEach((fig) => {
      fig.style.transform = '';
    });
    parallaxCols.forEach((col) => {
      col.style.transform = '';
    });
    plateHudRefs.forEach(({ hud, baseText, reticle }) => {
      if (hud) hud.textContent = baseText;
      if (reticle) reticle.classList.remove('is-visible');
    });
    if (revealObserver) {
      revealObserver.disconnect();
      revealObserver = null;
    }
    revealTargets.forEach((el) => el.classList.add('is-revealed'));
  }

  // 4. Canonical 8×8 Bayer Matrix (matches Plates 01-03 & cstacked-concept.html)
  const BAYER8 = new Uint8Array([
     0, 32,  8, 40,  2, 34, 10, 42,
    48, 16, 56, 24, 50, 18, 58, 26,
    12, 44,  4, 36, 14, 46,  6, 38,
    60, 28, 52, 20, 62, 30, 54, 22,
     3, 35, 11, 43,  1, 33,  9, 41,
    51, 19, 59, 27, 49, 17, 57, 25,
    15, 47,  7, 39, 13, 45,  5, 37,
    63, 31, 55, 23, 61, 29, 53, 21,
  ]);
  const BAYER8_NORM = Float32Array.from(BAYER8, (v) => (v + 0.5) / 64);

  // Grid-locked 2px-cell diamond-stitch live light-wave renderer for .dither-rule dividers
  const ditherRuleItems = $$('[data-dither-rule]')
    .map((el, idx) => {
      const canvas = el.querySelector('.dither-rule-canvas');
      const ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
      return {
        el,
        canvas,
        ctx,
        idx,
        visible: false,
        cols: 0,
        rows: 3,
        imgData: null,
        phaseOffset: idx === 0 ? 0.24 : 0.42,
      };
    })
    .filter((r) => r.ctx);

  // 4 active Bayer-ordered illumination tones from stone into Pine-Teal
  const RULE_TONES_R = [0, 175, 116, 53, 13];
  const RULE_TONES_G = [0, 190, 162, 124, 92];
  const RULE_TONES_B = [0, 184, 155, 116, 84];

  let ruleRafId = 0;
  let ruleLastStep = 0;
  let ruleScrollBias = 0;
  const RULE_STEP_MS = 28;

  function ensureRuleBuffer(r) {
    const w = Math.max(48, Math.ceil((r.el.clientWidth || window.innerWidth || 1440) / 2));
    if (w !== r.cols || !r.imgData) {
      r.cols = w;
      r.canvas.width = w;
      r.canvas.height = r.rows;
      r.imgData = r.ctx.createImageData(w, r.rows);
      return true;
    }
    return false;
  }

  function renderDitherRule(r, nowMs) {
    if (reduceMotion.matches) return;
    ensureRuleBuffer(r);
    const { cols, rows, imgData, phaseOffset, idx } = r;
    const data = imgData.data;

    const lead = 36;
    const tail = 104;
    const margin = 136;
    const span = cols + margin * 2;
    const speed = 50;
    const rawPos = (phaseOffset * span + (nowMs * 0.001) * speed + ruleScrollBias * (idx % 2 === 0 ? 1 : -0.65)) % span;
    const headX = (rawPos < 0 ? rawPos + span : rawPos) - margin;

    let ptr = 0;
    for (let y = 0; y < rows; y++) {
      const bayerRow = (y & 7) << 3;
      for (let x = 0; x < cols; x++) {
        const m8 = x & 7;
        const isStitch =
          (y === 0 && (m8 === 0 || m8 === 4)) ||
          (y === 1 && (x & 1) === 1) ||
          (y === 2 && (m8 === 2 || m8 === 6));

        if (!isStitch) {
          data[ptr] = 245;
          data[ptr + 1] = 243;
          data[ptr + 2] = 238;
          data[ptr + 3] = 255;
          ptr += 4;
          continue;
        }

        const dist = x - headX;
        let w = 0;
        if (dist > 0 && dist < lead) {
          const n = dist / lead;
          w = Math.pow(Math.cos(n * Math.PI * 0.5), 1.9);
        } else if (dist <= 0 && -dist < tail) {
          const n = -dist / tail;
          w = Math.pow(Math.cos(n * Math.PI * 0.5), 1.85);
        }

        let lvl = 0;
        if (w > 0.01) {
          const scaled = w * 4;
          const lo = scaled | 0;
          const frac = scaled - lo;
          const thresh = BAYER8_NORM[bayerRow | m8];
          lvl = frac > thresh ? (lo < 4 ? lo + 1 : 4) : lo;
        }

        if (lvl === 0) {
          if (y === 1 && (x & 3) === 1) {
            data[ptr] = 184; data[ptr + 1] = 177; data[ptr + 2] = 161;
          } else if ((y === 0 && m8 === 0) || (y === 2 && m8 === 6)) {
            data[ptr] = 212; data[ptr + 1] = 206; data[ptr + 2] = 193;
          } else {
            data[ptr] = 207; data[ptr + 1] = 201; data[ptr + 2] = 188;
          }
        } else {
          data[ptr] = RULE_TONES_R[lvl];
          data[ptr + 1] = RULE_TONES_G[lvl];
          data[ptr + 2] = RULE_TONES_B[lvl];
        }
        data[ptr + 3] = 255;
        ptr += 4;
      }
    }

    r.ctx.putImageData(imgData, 0, 0);
  }

  function stepRuleLoop(now) {
    ruleRafId = 0;
    if (reduceMotion.matches || document.visibilityState !== 'visible') return;
    if (!ditherRuleItems.some((r) => r.visible)) return;

    if (now - ruleLastStep >= RULE_STEP_MS) {
      ruleLastStep = now;
      for (const r of ditherRuleItems) {
        if (r.visible) renderDitherRule(r, now);
      }
    }
    ruleRafId = requestAnimationFrame(stepRuleLoop);
  }

  function syncRuleLoop() {
    if (reduceMotion.matches || document.visibilityState !== 'visible') {
      if (ruleRafId) {
        cancelAnimationFrame(ruleRafId);
        ruleRafId = 0;
      }
      return;
    }
    const anyVisible = ditherRuleItems.some((r) => r.visible);
    if (anyVisible && !ruleRafId) {
      ruleLastStep = performance.now();
      ruleRafId = requestAnimationFrame(stepRuleLoop);
    } else if (!anyVisible && ruleRafId) {
      cancelAnimationFrame(ruleRafId);
      ruleRafId = 0;
    }
  }

  if (ditherRuleItems.length) {
    if ('IntersectionObserver' in window) {
      const ruleObserver = new IntersectionObserver(
        (entries) => {
          const now = performance.now();
          entries.forEach((entry) => {
            const r = ditherRuleItems.find((item) => item.el === entry.target);
            if (!r) return;
            r.visible = entry.isIntersecting;
            if (r.visible && !reduceMotion.matches && document.visibilityState === 'visible') {
              renderDitherRule(r, now);
            }
          });
          syncRuleLoop();
        },
        { rootMargin: '80px 0px 80px 0px', threshold: 0 }
      );
      ditherRuleItems.forEach((r) => ruleObserver.observe(r.el));
    } else {
      const now = performance.now();
      ditherRuleItems.forEach((r) => {
        r.visible = true;
        if (!reduceMotion.matches) renderDitherRule(r, now);
      });
      syncRuleLoop();
    }
  }

  // Quantized Bayer 8×8 live threshold-dissolve renderer (3px logical cells matching Plates 01-03)
  const ditherBands = $$('[data-dither-band]')
    .map((el) => {
      const canvas = el.querySelector('.dither-band-canvas');
      const ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
      return {
        el,
        canvas,
        ctx,
        invert: el.dataset.ditherBand === 'to-light',
        visible: false,
        cols: 0,
        rows: 16,
        imgData: null,
        scrollNorm: 0.5,
      };
    })
    .filter((b) => b.ctx);

  let ditherTick = 0;
  let bandRafId = 0;
  let bandLastStep = 0;
  const DITHER_STEP_MS = 145;

  function ensureDitherBuffer(b) {
    const w = Math.max(32, Math.ceil((b.el.clientWidth || window.innerWidth || 1440) / 3));
    if (w !== b.cols || !b.imgData) {
      b.cols = w;
      b.canvas.width = w;
      b.canvas.height = b.rows;
      b.imgData = b.ctx.createImageData(w, b.rows);
      return true;
    }
    return false;
  }

  function renderBayerBand(b, tick) {
    if (reduceMotion.matches) {
      delete b.el.dataset.ditherLive;
      return;
    }
    ensureDitherBuffer(b);
    const { cols, rows, invert, scrollNorm, imgData } = b;
    const data = imgData.data;
    const dir = invert ? -1 : 1;
    const phase = tick * 0.24;
    const scrollPhase = scrollNorm * 3.6;

    // 3-ink palette: Bone (#f5f3ee), Carbon (#141413), Pine-Teal (#0d5c54) / Mint-Teal (#5eead4) frontier accent
    const lr = 245, lg = 243, lb = 238;
    const dr = 20,  dg = 20,  db = 19;
    const ar = invert ? 94 : 13;
    const ag = invert ? 234 : 92;
    const ab = invert ? 212 : 84;

    const colWave = new Float32Array(cols);
    for (let x = 0; x < cols; x++) {
      colWave[x] =
        Math.sin(x * 0.052 - dir * (phase + scrollPhase)) * 0.135 +
        Math.cos(x * 0.023 + dir * (phase * 0.58 - scrollPhase * 0.72)) * 0.072;
    }

    const scrollBiasBase = (scrollNorm - 0.5) * 0.22 * dir;

    let ptr = 0;
    for (let y = 0; y < rows; y++) {
      const rawT = (y + 0.5) / rows;
      const t = invert ? 1 - rawT : rawT;
      const baseDensity = t * t * (3 - 2 * t);
      const env = Math.sin(Math.PI * rawT);
      const rowBias = scrollBiasBase * env;
      const bayerRow = (y & 7) << 3;

      for (let x = 0; x < cols; x++) {
        const bIdx = bayerRow | (x & 7);
        const thresh = BAYER8_NORM[bIdx];
        const density = baseDensity + colWave[x] * env + rowBias;
        const delta = density - thresh;

        if (env > 0.42 && delta > -0.026 && delta < 0.026 && (bIdx === 0 || bIdx === 34 || bIdx === 50)) {
          data[ptr] = ar;
          data[ptr + 1] = ag;
          data[ptr + 2] = ab;
          data[ptr + 3] = 255;
        } else if (delta > 0) {
          data[ptr] = dr;
          data[ptr + 1] = dg;
          data[ptr + 2] = db;
          data[ptr + 3] = 255;
        } else {
          data[ptr] = lr;
          data[ptr + 1] = lg;
          data[ptr + 2] = lb;
          data[ptr + 3] = 255;
        }
        ptr += 4;
      }
    }

    b.ctx.putImageData(imgData, 0, 0);
    b.el.dataset.ditherLive = 'true';
  }

  function stepBandLoop(now) {
    bandRafId = 0;
    if (reduceMotion.matches || document.visibilityState !== 'visible') return;
    if (!ditherBands.some((b) => b.visible)) return;

    if (now - bandLastStep >= DITHER_STEP_MS) {
      bandLastStep = now;
      ditherTick++;
      for (const b of ditherBands) {
        if (b.visible) renderBayerBand(b, ditherTick);
      }
    }
    bandRafId = requestAnimationFrame(stepBandLoop);
  }

  function syncBandLoop() {
    if (reduceMotion.matches || document.visibilityState !== 'visible') {
      if (bandRafId) {
        cancelAnimationFrame(bandRafId);
        bandRafId = 0;
      }
      if (reduceMotion.matches) {
        ditherBands.forEach((b) => { delete b.el.dataset.ditherLive; });
      }
      return;
    }
    const anyVisible = ditherBands.some((b) => b.visible);
    if (anyVisible && !bandRafId) {
      bandLastStep = performance.now();
      bandRafId = requestAnimationFrame(stepBandLoop);
    } else if (!anyVisible && bandRafId) {
      cancelAnimationFrame(bandRafId);
      bandRafId = 0;
    }
  }

  if (ditherBands.length) {
    if ('IntersectionObserver' in window) {
      const bandObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const b = ditherBands.find((item) => item.el === entry.target);
            if (!b) return;
            b.visible = entry.isIntersecting;
            if (b.visible && !reduceMotion.matches && document.visibilityState === 'visible') {
              renderBayerBand(b, ditherTick);
            }
          });
          syncBandLoop();
        },
        { rootMargin: '120px 0px 120px 0px', threshold: 0 }
      );
      ditherBands.forEach((b) => bandObserver.observe(b.el));
    } else {
      ditherBands.forEach((b) => {
        b.visible = true;
        if (!reduceMotion.matches) renderBayerBand(b, 0);
      });
      syncBandLoop();
    }
  }

  function updateScrollEffects() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = maxScroll > 20 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;

    if (meterFill) {
      meterFill.style.transform = `translate3d(${(-100 + ratio * 100).toFixed(3)}%, 0, 0)`;
      if (meterWrap) {
        meterWrap.classList.toggle('is-scrolling', ratio > 0.002 && ratio < 0.996);
      }
    }

    if (reduceMotion.matches) {
      resetReducedMotionState();
      return;
    }

    if (scrollTop > 4 && !revealsArmed) {
      armScrollReveals();
    }

    ruleScrollBias = scrollTop * 0.14;

    const vh = window.innerHeight || 900;
    const allowParallax = window.innerWidth > 960;

    plates.forEach((fig) => {
      if (!allowParallax) {
        fig.style.transform = '';
        return;
      }
      const r = fig.getBoundingClientRect();
      if (r.bottom < -120 || r.top > vh + 120) return;
      const norm = (r.top + r.height * 0.5 - vh * 0.5) / (vh * 0.5 + r.height * 0.5);
      const clamped = Math.max(-1, Math.min(1, norm));
      const shiftY = Math.round(clamped * 14);
      fig.style.transform = `translate3d(0, ${shiftY}px, 0)`;
    });

    parallaxCols.forEach((col) => {
      if (!allowParallax) {
        col.style.transform = '';
        return;
      }
      const r = col.getBoundingClientRect();
      if (r.bottom < -120 || r.top > vh + 120) return;
      const norm = (r.top + r.height * 0.5 - vh * 0.5) / (vh * 0.5 + r.height * 0.5);
      const clamped = Math.max(-1, Math.min(1, norm));
      const driftY = Math.round(clamped * -10);
      col.style.transform = `translate3d(0, ${driftY}px, 0)`;
    });

    ditherBands.forEach((b) => {
      if (!b.visible) return;
      const r = b.el.getBoundingClientRect();
      b.scrollNorm = Math.max(0, Math.min(1, (r.top + r.height) / (vh + r.height)));
    });
  }

  let scrollRafId = 0;
  function requestScrollTick() {
    if (scrollRafId || document.visibilityState !== 'visible') return;
    scrollRafId = requestAnimationFrame(() => {
      scrollRafId = 0;
      updateScrollEffects();
    });
  }

  window.addEventListener('scroll', requestScrollTick, { passive: true });
  updateScrollEffects();

  // 3. Interactive Plate Calibration Reticle
  plateHudRefs.forEach(({ hud, baseText, algo, img, media, reticle }) => {
    if (!media) return;
    const maxX = Math.round((Number(img && img.getAttribute('width')) || 840) / 3);
    const maxY = Math.round((Number(img && img.getAttribute('height')) || 540) / 3);

    media.addEventListener('pointermove', (e) => {
      const rect = media.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.max(0, Math.min(maxX - 1, Math.floor(((e.clientX - rect.left) / rect.width) * maxX)));
      const py = Math.max(0, Math.min(maxY - 1, Math.floor(((e.clientY - rect.top) / rect.height) * maxY)));
      if (hud) {
        hud.textContent = `X:${String(px).padStart(3, '0')} Y:${String(py).padStart(3, '0')} · ${algo}`;
      }
      if (reticle && !reduceMotion.matches) {
        const snapX = Math.round(((px + 0.5) / maxX) * rect.width);
        const snapY = Math.round(((py + 0.5) / maxY) * rect.height);
        reticle.style.transform = `translate3d(${snapX}px, ${snapY}px, 0)`;
        reticle.classList.add('is-visible');
      }
    });

    media.addEventListener('pointerleave', () => {
      if (hud) hud.textContent = baseText;
      if (reticle) reticle.classList.remove('is-visible');
    });
  });

  // Avoid redundant canvas redraws or scroll work when resize fires without dimension changes
  let lastWinW = window.innerWidth;
  let lastWinH = window.innerHeight;
  window.addEventListener(
    'resize',
    () => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      if (nextW === lastWinW && nextH === lastWinH) return;
      const widthChanged = nextW !== lastWinW;
      lastWinW = nextW;
      lastWinH = nextH;

      requestScrollTick();
      if (widthChanged && !reduceMotion.matches && document.visibilityState === 'visible') {
        const now = performance.now();
        ditherRuleItems.forEach((r) => {
          if (r.visible && ensureRuleBuffer(r)) renderDitherRule(r, now);
        });
        ditherBands.forEach((b) => {
          if (b.visible && ensureDitherBuffer(b)) renderBayerBand(b, ditherTick);
        });
      }
    },
    { passive: true }
  );

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') {
      if (scrollRafId) {
        cancelAnimationFrame(scrollRafId);
        scrollRafId = 0;
      }
    } else {
      requestScrollTick();
    }
    syncRuleLoop();
    syncBandLoop();
  });

  function handleReducedMotionChange() {
    if (reduceMotion.matches) {
      if (scrollRafId) {
        cancelAnimationFrame(scrollRafId);
        scrollRafId = 0;
      }
      resetReducedMotionState();
      ditherBands.forEach((b) => {
        delete b.el.dataset.ditherLive;
      });
    } else {
      const now = performance.now();
      updateScrollEffects();
      ditherRuleItems.forEach((r) => {
        if (r.visible) renderDitherRule(r, now);
      });
      ditherBands.forEach((b) => {
        if (b.visible) renderBayerBand(b, ditherTick);
      });
    }
    syncRuleLoop();
    syncBandLoop();
  }

  if (typeof reduceMotion.addEventListener === 'function') {
    reduceMotion.addEventListener('change', handleReducedMotionChange);
  } else if (typeof reduceMotion.addListener === 'function') {
    reduceMotion.addListener(handleReducedMotionChange);
  }
}
