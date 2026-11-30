/* copyright.js — (c) 2026 Douglas P. Stoothoff
 *
 * The usual DPS habit: a per-character staggered flowing copyright line.
 * Prior art across the catalogue:
 *   - Vampire Hunter ....... letterBob + gold copyrightColorCycle
 *   - Penguin / Flightless . wv wave + cc chroma, 0.07s stagger
 *   - Psionic Xybots ....... Psi-Ribbon dual-stream Lissajous + ghost
 *   - DiceBloom / Archipelago static pixel footer COPYRIGHT constant
 *
 * NEW for Glacier Aid Call: "Beacon Sweep". The cascade is the lightbar —
 * a red/blue alternation crawling along the glyphs with a bright sweep
 * running through it at a different rate, so the line reads the way a bar
 * looks from a distance on a wet road. Amber sub-cascade underneath for the
 * older eras' single gumball.
 */
(function () {
  'use strict';

  const COPYRIGHT = '(c) 2026 Douglas P. Stoothoff';

  function mount(el, opts) {
    if (!el) return null;
    opts = opts || {};
    const line = opts.text || COPYRIGHT;
    const delayStep = opts.delayStep != null ? opts.delayStep : 0.055;
    const chromaStep = opts.chromaStep != null ? opts.chromaStep : 0.095;

    el.classList.add('aid-copyright');
    el.setAttribute('aria-label', line);
    el.innerHTML = '';

    const bar = document.createElement('span');
    bar.className = 'aid-copyright__bar';
    bar.setAttribute('role', 'text');

    [...line].forEach((ch, i) => {
      const cell = document.createElement('span');
      cell.className = 'aid-copyright__cell';
      cell.style.setProperty('--i', String(i));
      cell.style.setProperty('--n', String(line.length));
      // three staggered clocks: bob, chroma crawl, and the sweep highlight
      cell.style.animationDelay =
        `${(i * delayStep).toFixed(3)}s, ` +
        `${(i * chromaStep).toFixed(3)}s, ` +
        `${(i * delayStep * 0.42).toFixed(3)}s`;

      const glyph = document.createElement('span');
      glyph.className = 'aid-copyright__glyph';
      glyph.textContent = ch === ' ' ? ' ' : ch;

      const sweep = document.createElement('span');
      sweep.className = 'aid-copyright__sweep';
      sweep.setAttribute('aria-hidden', 'true');
      sweep.textContent = ch === ' ' ? ' ' : ch;
      sweep.style.animationDelay = `${(i * 0.038).toFixed(3)}s`;

      cell.appendChild(sweep);
      cell.appendChild(glyph);
      bar.appendChild(cell);
    });

    el.appendChild(bar);

    const scan = document.createElement('span');
    scan.className = 'aid-copyright__scan';
    scan.setAttribute('aria-hidden', 'true');
    el.appendChild(scan);

    return {
      el,
      /** kind: 'dispatch' | 'arrive' | 'lost' */
      pulse(kind) {
        el.classList.remove('is-dispatch', 'is-arrive', 'is-lost');
        void el.offsetWidth;
        if (kind === 'arrive') el.classList.add('is-arrive');
        else if (kind === 'lost') el.classList.add('is-lost');
        else el.classList.add('is-dispatch');
        clearTimeout(el._aidT);
        el._aidT = setTimeout(() => {
          el.classList.remove('is-dispatch', 'is-arrive', 'is-lost');
        }, 750);
      },
    };
  }

  function boot() {
    const nodes = document.querySelectorAll('[data-aid-copyright]');
    const instances = [];
    nodes.forEach((n) => {
      instances.push(mount(n, {
        text: n.getAttribute('data-aid-copyright') || COPYRIGHT,
      }));
    });
    window.AidCopyright = {
      text: COPYRIGHT,
      instances,
      mount,
      pulseAll(kind) {
        instances.forEach((inst) => { if (inst && inst.pulse) inst.pulse(kind); });
      },
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
