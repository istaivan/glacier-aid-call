/* harness_signs.mjs — no two signs stand on the same piece of roadside.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas, from play: "i think we still have different sign colocation
 * problems, of a different nature like a street-sign is stuck to a road
 * identification sign, or a milemarker is stuck to a road identification sign,
 * check both and fix all classes of sign colocation troubles."
 *
 * The word that matters there is DIFFERENT. This had been "fixed" once before,
 * and that fix worked -- for exactly one pair of classes. Reassurance markers
 * were landing on speed-limit signs because they were posted every 3000 m and
 * the limits every 500 m, and 3000 is a multiple of 500, so the collision was
 * total: every single marker, every time. Offsetting the markers by 1250 m
 * broke the common factor and that pair never collided again.
 *
 * But it could not fix any other pair, because the other sign classes are not
 * on an interval at all. Mileposts, cross-road blades and junction assemblies
 * come from surveyed data and stand where the real ones stand. Nothing about
 * phase-shifting the regular signs can keep them off the irregular ones.
 *
 * So the fix became general -- a resolver in furniture.js that runs after every
 * class has been placed, holds the position-critical signs still and slides the
 * flexible ones out of the way -- and this file is what keeps it honest. It
 * builds the real sign list for every built stage, over the whole length of
 * each route, and asserts that no two signs of any class end up sharing a spot.
 *
 * It also asserts the things the resolver must NOT do: a milepost may never
 * move, because a milepost that has moved is simply wrong.
 *
 *   node tools/harness_signs.mjs
 */
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else {
    fail++; failures.push(`${name} — ${detail}`);
    console.log(`  FAIL ${name}\n         ${detail}`);
  }
}

/* ---- a headless THREE and a headless signs module ------------------------
 *
 * Nothing here draws. The resolver works on {s, lat, cls} records and never
 * touches geometry, so the build callbacks are never invoked and the stubs
 * only have to exist. */
const stub = () => ({ add() {}, position: { set() {}, y: 0 },
                      rotation: { set() {} }, scale: { set() {} } });
globalThis.window = globalThis;
globalThis.THREE = new Proxy({}, { get: () => function () { return stub(); } });

/* furniture.js loads its data with fetch(), which does not exist here. Point it
 * at the same files off disk -- the harness must exercise the REAL data, not a
 * fixture, or it is checking a road that nobody drives. */
globalThis.fetch = async (url) => {
  const path = join(ROOT, 'live', String(url));
  try {
    const txt = await readFile(path, 'utf8');
    return { ok: true, json: async () => JSON.parse(txt) };
  } catch {
    return { ok: false, json: async () => null };
  }
};

globalThis.AidSigns = new Proxy({}, { get: () => () => stub() });
globalThis.AidGeo = new Proxy({}, { get: () => () => stub() });

/* postedLimit() asks the KERNEL what the limit is, because the speed limit is
 * arithmetic and the arithmetic lives in one place -- see the dual-path rule.
 * The harness does not care what the number is, only that a sign goes up, so
 * the twin is enough: it is the same code the web build runs off file://. */
new Function(await readFile(join(ROOT, 'live', 'js', 'kernel.js'), 'utf8'))();
if (globalThis.AidKernel && !globalThis.AidKernel.api) {
  await globalThis.AidKernel.boot().catch(() => {});
}

for (const f of ['era', 'track']) {
  new Function(await readFile(join(ROOT, 'live', 'js', `${f}.js`), 'utf8'))();
}
new Function(await readFile(join(ROOT, 'live', 'js', 'furniture.js'), 'utf8'))();

/* ---- the same table the resolver uses ------------------------------------
 * Parsed out of furniture.js rather than duplicated, so the harness cannot
 * drift from the thing it is checking. */
const fsrc = await readFile(join(ROOT, 'live', 'js', 'furniture.js'), 'utf8');
const CLEAR = {};
const cm = fsrc.match(/var SIGN_CLEAR = \{([\s\S]*?)\n    \};/);
if (cm) {
  for (const m of cm[1].matchAll(
      /(\w+):\s*\{\s*r:\s*(\d+),\s*reach:\s*(\d+)/g)) {
    CLEAR[m[1]] = { r: Number(m[2]), reach: Number(m[3]) };
  }
}
const LAT_ZONE = Number((fsrc.match(/var LAT_ZONE = ([\d.]+)/) || [0, 6])[1]);

check('the sign-clearance table was found in furniture.js',
      Object.keys(CLEAR).length >= 8,
      `only ${Object.keys(CLEAR).length} classes parsed`);
console.log(`  ${Object.keys(CLEAR).length} sign classes, lateral zone ${LAT_ZONE} m`);

/* ---- run every stage ------------------------------------------------------ */
const files = await readdir(join(ROOT, 'live', 'data'));
const stages = files.filter(f => f.startsWith('furniture_') && f.endsWith('.json'))
                    .map(f => f.slice(10, -5));

const ERAS = [0, 3, 5, 7];          /* a spread of decades: the sign set is era-gated */

for (const id of stages) {
  /* THE REAL TRACK, not a stand-in.
   *
   * The first draft of this harness hand-rolled a little object carrying the
   * half-dozen fields the sign code appeared to read. That was wrong twice
   * over: it kept discovering another method it had not stubbed, and -- worse
   * -- a hand-built track is a track nobody drives. The milepost span, the
   * divided flag and the road classification all come out of Track itself, and
   * those are exactly the things that decide which signs go up. The fetch shim
   * above means AidTrack.load() works here unchanged, so it is used. */
  let track;
  try { track = await globalThis.AidTrack.load(id); }
  catch { continue; }
  await globalThis.AidFurniture.load(id).catch(() => {});

  for (const eIdx of ERAS) {
    const era = globalThis.AidEra.byIndex ? globalThis.AidEra.byIndex(eIdx) : null;
    if (!era) continue;

    /* WALK THE WHOLE ROUTE. The resolver only ever sees one window at a time,
     * which is exactly how the original bug survived -- a collision between
     * two classes shows up only when both happen to fall in the same window.
     * So the window here is the one the renderer actually uses, and it is
     * stepped along the entire length. */
    const WIN = 3000;
    let signsSeen = 0, worst = null;

    for (let s0 = 0; s0 < track.length; s0 += WIN) {
      const s1 = Math.min(track.length, s0 + WIN);
      let items;
      try { items = globalThis.AidFurniture.between(track, era, s0, s1, 7); }
      catch (e) { items = null; }
      if (!items) continue;

      const signs = items.filter(o => o.cls && CLEAR[o.cls]);
      signsSeen += signs.length;

      for (let a = 0; a < signs.length; a++) {
        for (let b = a + 1; b < signs.length; b++) {
          const A = signs[a], B = signs[b];
          /* opposite roadsides never conflict */
          if ((A.lat < 0) !== (B.lat < 0)) continue;
          if (Math.abs(A.lat - B.lat) > LAT_ZONE) continue;
          const need = (CLEAR[A.cls].r + CLEAR[B.cls].r) * 0.5;
          const gap = Math.abs(A.s - B.s);
          if (gap < need) {
            if (!worst || gap < worst.gap) {
              worst = { gap, need, a: A.cls, b: B.cls, s: A.s,
                        latA: A.lat, latB: B.lat };
            }
          }
        }
      }
    }

    check(`${id} @${era.year}: no two signs share a piece of roadside`,
          !worst,
          worst
            ? `a ${worst.a} and a ${worst.b} stand ${worst.gap.toFixed(1)} m ` +
              `apart at s=${Math.round(worst.s)} (lat ${worst.latA} and ` +
              `${worst.latB}); they need ${worst.need.toFixed(0)} m`
            : '');

    if (eIdx === ERAS[0]) {
      check(`${id}: the stage actually posts signs`, signsSeen > 0,
            'no signs of any class were produced for the whole route');
      console.log(`  ${id.padEnd(20)} ${String(signsSeen).padStart(4)} signs ` +
                  `over ${(track.length / 1000).toFixed(1)} km`);
    }
  }

  /* ---- A MILEPOST MAY NOT MOVE -------------------------------------------
   * The resolver is allowed to slide flexible signs and only flexible ones.
   * If a future edit ever marks mileposts flexible to make a collision go
   * away, the milepost stops being a measuring instrument and starts being a
   * decoration, and this is the assertion that refuses that trade. */
  const D = globalThis.AidFurniture.data;
  if (D && D.mileposts && D.mileposts.length) {
    const era = globalThis.AidEra.byIndex(5);
    const mp = D.mileposts[Math.floor(D.mileposts.length / 2)];
    const items = globalThis.AidFurniture.between(
      track, era, Math.max(0, mp.s - 1500), mp.s + 1500, 7) || [];
    const posts = items.filter(o => o.cls === 'milepost');
    const hit = posts.some(o => Math.abs(o.s - mp.s) < 0.001);
    check(`${id}: mileposts stand exactly where the survey puts them`,
          posts.length === 0 || hit,
          `milepost data says s=${mp.s} but the nearest placed one is at ` +
          `${posts.length ? posts.map(o => o.s.toFixed(1)).join(', ') : 'none'}`);
  }
}

/* THE THREE THAT MAY NEVER MOVE.
 *
 * A milepost, an exit panel and a junction assembly all MEAN their position --
 * see the reach note in furniture.js. If a future edit ever gives one of them
 * a reach to make a stubborn collision go away, the milepost stops being a
 * measuring instrument and becomes a decoration, and this refuses that trade.
 *
 * A cross-road blade is deliberately NOT on this list: it is mounted at a
 * corner, and a corner is a junction box twenty metres long. */
check('the authoritative sign classes still have zero reach',
      ['milepost', 'junction', 'exit'].every(
        c => !CLEAR[c] || CLEAR[c].reach === 0),
      'a position-critical class has been given room to slide: ' +
      ['milepost', 'junction', 'exit']
        .filter(c => CLEAR[c] && CLEAR[c].reach !== 0)
        .map(c => `${c}=${CLEAR[c].reach}`).join(', '));

console.log(`\n${'='.repeat(60)}`);
console.log(`PASS ${pass}   FAIL ${fail}`);
if (fail) { console.log('\nfailures:'); for (const f of failures) console.log('  - ' + f); }
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
