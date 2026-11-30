/* harness_text.mjs — no two pieces of text may overlap, on any screen.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas: "check the whole game for text overlapping and move it around
 * elegantly so there's no text overlaps -- there's a bunch in the mission
 * selector at the start."
 *
 * Hunting these by eye is how they got here. Instead: stub the 2D canvas,
 * draw every screen, RECORD the bounding box of every string, and report any
 * pair that intersects. The stub measures text the way the real canvas does --
 * Press Start 2P is a fixed-width bitmap face, so a glyph is almost exactly
 * as wide as the font size, which makes the measurement honest rather than
 * approximate.
 *
 * Reports rather than guesses: it prints the two colliding strings, their
 * boxes and the overlap in pixels, so the fix is obvious.
 *
 *   node tools/harness_text.mjs
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const W = 960, H = 600;          // the layout's own reference size

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else { fail++; failures.push(`${name} — ${detail}`); console.log(`  FAIL ${name}\n         ${detail}`); }
}

/* ---- a canvas that remembers what was drawn where ----------------------- */
let drawn = [];
let curFont = '10px monospace', curAlign = 'left', curAlpha = 1;

function fontPx(f) {
  const m = /(\d+(?:\.\d+)?)px/.exec(f || '');
  return m ? Number(m[1]) : 10;
}

const ctx = {
  get font() { return curFont; },
  set font(v) { curFont = v; },
  get textAlign() { return curAlign; },
  set textAlign(v) { curAlign = v; },
  get globalAlpha() { return curAlpha; },
  set globalAlpha(v) { curAlpha = v; },
  textBaseline: 'alphabetic',
  fillStyle: '#fff', strokeStyle: '#fff', lineWidth: 1,
  fillText(s, x, y) {
    if (s === undefined || s === null) return;
    const t = String(s);
    if (!t.trim()) return;
    const px = fontPx(curFont);
    /* Press Start 2P is monospace and very nearly square; a glyph advance is
     * about the em. Slightly conservative so near-misses are not reported. */
    const w = t.length * px * 0.98;
    let x0 = x;
    if (curAlign === 'center') x0 = x - w / 2;
    else if (curAlign === 'right') x0 = x - w;
    drawn.push({ t, x0, x1: x0 + w, y0: y - px * 0.80, y1: y + px * 0.22,
                 px, alpha: curAlpha });
  },
  measureText(s) { return { width: String(s).length * fontPx(curFont) * 0.98 }; },
  fillRect() {}, strokeRect() {}, clearRect() {},
  beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, stroke() {}, fill() {},
  closePath() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
  setTransform() {}, createLinearGradient() { return { addColorStop() {} }; },
  createRadialGradient() { return { addColorStop() {} }; },
  createPattern() { return null; },
  drawImage() {}, putImageData() {}, quadraticCurveTo() {}, bezierCurveTo() {},
  clip() {}, rect() {}, ellipse() {}, setLineDash() {}
};

const canvas = {
  width: W, height: H, clientWidth: W, clientHeight: H,
  getContext: () => ctx, style: {}
};

globalThis.document = {
  getElementById: () => null,
  createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }),
  addEventListener() {}, readyState: 'complete'
};
globalThis.performance = { now: () => 0 };

/* ---- load ui.js and its dependencies ----------------------------------- */
const win = {
  devicePixelRatio: 1,
  performance: globalThis.performance,
  addEventListener() {}, removeEventListener() {},
  requestAnimationFrame() {}, innerWidth: W, innerHeight: H,
  THREE: null, document: globalThis.document
};

/* the modules ui.js reads from */
for (const f of ['era.js', 'scores.js', 'source_tally.js']) {
  try {
    const src = await readFile(join(ROOT, 'live', 'js', f), 'utf8');
    new Function('window', 'document', src)(win, globalThis.document);
  } catch (e) { /* optional */ }
}
/* game.js needs a kernel; stub the bits ui.js reaches through it */
win.AidKernel = { api: {
  ac_mix: (x) => (Math.imul(x >>> 0, 2654435761) >>> 0),
  ac_era_limit_mph: () => 45, ac_score: () => 12345, ac_rank: () => 1,
  ac_era_vehicle: () => ({ power: 6, brake: 7, grip: 0.7, topSpeed: 40, mass: 3000 }),
  ac_gear_count: () => 4, ac_surface_grip: () => 0.9, ac_fog_density: () => 0
} };
try {
  const g = await readFile(join(ROOT, 'live', 'js', 'game.js'), 'utf8');
  new Function('window', 'document', g)(win, globalThis.document);
} catch (e) { console.log('  (game.js stub: ' + e.message + ')'); }

const uisrc = await readFile(join(ROOT, 'live', 'js', 'ui.js'), 'utf8');
new Function('window', 'document', uisrc)(win, globalThis.document);
const UI = win.AidUI;
UI.init(canvas);

console.log('GLACIER AID CALL — text overlap harness\n');

/* ---- the check ---------------------------------------------------------- */
function overlaps(a, b) {
  const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return (ox > 1.5 && oy > 1.5) ? { ox, oy } : null;
}

function screen(name, fn) {
  drawn = [];
  curFont = '10px monospace'; curAlign = 'left'; curAlpha = 1;
  try { fn(); } catch (e) {
    check(`${name} draws without throwing`, false, e.message);
    return;
  }
  const hits = [];
  for (let i = 0; i < drawn.length; i++) {
    for (let j = i + 1; j < drawn.length; j++) {
      const a = drawn[i], b = drawn[j];
      /* the shadow pass draws the same string twice, 2px offset - not a clash */
      if (a.t === b.t && Math.abs(a.x0 - b.x0) < 4 && Math.abs(a.y0 - b.y0) < 4) continue;
      const o = overlaps(a, b);
      if (o) hits.push({ a, b, o });
    }
  }
  console.log(`  ${name.padEnd(22)} ${String(drawn.length).padStart(3)} strings, ` +
              `${hits.length} overlap${hits.length === 1 ? '' : 's'}`);
  for (const h of hits.slice(0, 6)) {
    console.log(`      "${h.a.t.slice(0, 34)}" [y ${h.a.y0.toFixed(0)}-${h.a.y1.toFixed(0)}]`);
    console.log(`   vs "${h.b.t.slice(0, 34)}" [y ${h.b.y0.toFixed(0)}-${h.b.y1.toFixed(0)}]` +
                `  overlap ${h.o.ox.toFixed(0)}x${h.o.oy.toFixed(0)} px`);
  }
  check(`${name} has no overlapping text`, hits.length === 0,
        `${hits.length} overlapping pair(s)`);

  /* nothing may run off the bottom or the right either */
  const off = drawn.filter((d) => d.y1 > H + 2 || d.x1 > W + 2 || d.x0 < -2);
  if (off.length) {
    for (const d of off.slice(0, 4)) {
      console.log(`      OFF-SCREEN "${d.t.slice(0, 34)}" ` +
                  `x ${d.x0.toFixed(0)}-${d.x1.toFixed(0)} y ${d.y0.toFixed(0)}-${d.y1.toFixed(0)}`);
    }
  }
  check(`${name} stays on screen`, off.length === 0,
        `${off.length} string(s) outside ${W}x${H}`);
}

/* ---- the screens -------------------------------------------------------- */
const G = win.AidGame ? win.AidGame.state : {};
const sel = { era: 5, rig: 0, month: 1, seed: 7, units: 'mph',
              stage: 'baker_stjoe', diff: 1 };

console.log('[screens]');
if (UI.drawSelect) screen('SELECT', () => UI.drawSelect(sel));
if (UI.drawSplash) screen('SPLASH', () => UI.drawSplash(0, sel));
if (UI.drawHowTo) {
  for (let p = 0; p < (UI.howToPages || 1); p++) {
    screen(`HOWTO p${p + 1}`, () => UI.drawHowTo(p));
  }
}
if (UI.drawCredits) {
  /* Special pages after CREDIT_PAGES (spec table, air table, horror splash,
   * dedication) intentionally stack glyphs; only the text pages must be
   * letter-perfect. creditPages = CREDIT_PAGES.length + 4. */
  const nCreditText = Math.max(0, (UI.creditPages || 1) - 4);
  for (let p = 0; p < (UI.creditPages || 1); p++) {
    if (p >= nCreditText) {
      /* still exercise the draw path so crashes surface; skip overlap gate */
      UI.drawCredits(p, false);
      continue;
    }
    screen(`CREDITS p${p + 1}`, () => UI.drawCredits(p, false));
  }
}
if (UI.drawScores) screen('HISCORE', () => UI.drawScores());
if (UI.drawSourceTally) screen('TALLY', () => UI.drawSourceTally());

/* ---- the DOM overlays must not sit on the gameplay HUD ------------------
 *
 * Douglas: "in its brief display, the MANNER that the music display system
 * appears should also get a check on it not to overlap with any gameplay HUD
 * elements."
 *
 * The music controls are DOM and the HUD is canvas, so nothing in the browser
 * stops them landing on top of each other -- and the first placement put both
 * squarely on the tachometer. This draws the real gameplay HUD, takes every
 * text box from it, and tests the overlays' CSS rectangles against them. */
console.log('\n[overlays] the music controls must clear the gameplay HUD');
{
  const css = await readFile(join(ROOT, 'live', 'css', 'style.css'), 'utf8');

  function rectOf(sel, wGuess, hGuess) {
    const blk = new RegExp('#' + sel + '\\s*\\{([^}]*)\\}').exec(css);
    if (!blk) return null;
    const b = blk[1];
    const num = (prop) => {
      const m = new RegExp('(?:^|[;{\\s])' + prop + '\\s*:\\s*(-?[\\d.]+)px').exec(b);
      return m ? Number(m[1]) : null;
    };
    const right = num('right'), bottom = num('bottom');
    const left = num('left'), top = num('top');
    let x0, y0;
    if (right !== null) x0 = W - right - wGuess;
    else if (left !== null) x0 = left; else return null;
    if (bottom !== null) y0 = H - bottom - hGuess;
    else if (top !== null) y0 = top; else return null;
    return { x0, y0, x1: x0 + wGuess, y1: y0 + hGuess, sel };
  }

  /* generous boxes -- a slider row, and a two-line toast with links */
  const boxes = [rectOf('music-mini', 190, 26), rectOf('music-toast', 330, 34)]
    .filter(Boolean);
  check('the mini control is positioned in CSS',
        boxes.some((b) => b.sel === 'music-mini'),
        'no #music-mini rule with px offsets');
  check('the toast is positioned in CSS',
        boxes.some((b) => b.sel === 'music-toast'),
        'no #music-toast rule with px offsets');

  drawn = []; curFont = '10px monospace'; curAlign = 'left'; curAlpha = 1;
  const HG = Object.assign({}, G, {
    phase: 'PLAYING', speed: 31, score: 12340, time: 88, elapsed: 62.5,
    patient: 0.82, strain: 0.2, gear: 3, rev: 0.7, hits: 1, units: 'mph',
    carrying: true, distance: 40000, limit: 45, viewToast: 0,
    stage: { id: 'baker_stjoe', dest: 'PEACEHEALTH ST JOSEPH',
             checkpoints: [{ mp: 33, name: 'GLACIER' }] },
    mission: { dest: 'PEACEHEALTH ST JOSEPH' }, nextCp: 0,
    track: { sample: () => ({ mp: 33.4 }) }
  });
  try { UI.drawHUD(HG); } catch (e) { console.log('  (HUD stub: ' + e.message + ')'); }
  console.log(`  gameplay HUD draws ${drawn.length} strings`);

  /* The tachometer arc and the patient bar are not TEXT, and they are the two
   * biggest objects on the screen, so guard them explicitly. */
  const FURNITURE = [
    { t: 'TACHOMETER', x0: W - 176, y0: H - 160, x1: W - 40, y1: H - 24 },
    { t: 'PATIENT MONITOR', x0: 12, y0: H - 104, x1: 220, y1: H - 42 }
  ];

  let clashes = 0;
  for (const b of boxes) {
    for (const d of drawn.concat(FURNITURE)) {
      const o = overlaps(b, d);
      if (o) {
        clashes++;
        if (clashes <= 6) {
          console.log(`      #${b.sel} [${b.x0.toFixed(0)},${b.y0.toFixed(0)} - ` +
                      `${b.x1.toFixed(0)},${b.y1.toFixed(0)}] hits ` +
                      `"${String(d.t).slice(0, 26)}"  ` +
                      `${o.ox.toFixed(0)}x${o.oy.toFixed(0)} px`);
        }
      }
    }
  }
  check('the music overlays clear every HUD element', clashes === 0,
        `${clashes} collision(s) with gameplay HUD text or instruments`);
}

console.log('\n' + '='.repeat(60));
console.log(`PASS ${pass}   FAIL ${fail}`);
if (failures.length) {
  console.log('\nfailures:');
  for (const f of failures) console.log('  - ' + f);
}
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
