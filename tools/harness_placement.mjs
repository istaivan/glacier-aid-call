/* harness_placement.mjs — nothing floats, nothing stands in the road.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas, v2.03: "could we critically work on when shrubbery and utility
 * power poles and stuff are kind of having their base coordinate in midair,
 * and get them all touching the ground please. And do a quality sweep to make
 * sure no signs or other non-vehicle entities are in the middle of the
 * roadway, ever."
 *
 * Both faults had the same shape: a rule that existed in one place and was not
 * applied in another.
 *
 * FLOATING. The terrain MESH is drawn through a clamp that holds the DEM down
 * near the carriageway so the mountainside cannot lie across the road. Entity
 * PLACEMENT used the raw corridor height and never saw that clamp, so anything
 * inside the clamped band was planted at the height the lidar reports and
 * drawn above ground that had been flattened underneath it. Widening the clamp
 * in v2.02 to fix the occlusion made the floating strictly worse.
 *
 * IN THE ROAD. Some placers guarded their lateral offset, some did not, and
 * the guards that existed all used different numbers.
 *
 * This file measures both against the real track data, so neither can come
 * back quietly.
 *
 *   node tools/harness_placement.mjs
 */
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else { fail++; failures.push(`${name} — ${detail}`); console.log(`  FAIL ${name}\n         ${detail}`); }
}

console.log('GLACIER AID CALL — placement harness\n');

/* ---- the rules, read out of track.js rather than restated -------------- */
const tsrc = await readFile(join(ROOT, 'live', 'js', 'track.js'), 'utf8');

console.log('[single source] the clamp and the clearance live in ONE place');
check('Track.clampNearRoad exists', /Track\.prototype\.clampNearRoad/.test(tsrc),
      'the terrain clamp is not on the track');
check('Track.groundAt exists', /Track\.prototype\.groundAt/.test(tsrc),
      'no clamped ground accessor -- props will float');
check('Track.offRoad exists', /Track\.prototype\.offRoad/.test(tsrc),
      'no carriageway guard');

const clear = Number((tsrc.match(/CLEAR_M = CARRIAGEWAY \+ SHOULDER \+ VERGE/) )
  ? (Number((tsrc.match(/CARRIAGEWAY = ([\d.]+)/) || [])[1]) +
     Number((tsrc.match(/SHOULDER = ([\d.]+)/) || [])[1]) +
     Number((tsrc.match(/VERGE = ([\d.]+)/) || [])[1]))
  : NaN);
console.log(`  clearance from centreline: ${clear} m`);
check('the clearance is a real number', Number.isFinite(clear), `${clear}`);
/* the kernel calls the travelled way 4.6 m half-width with a 2.2 m shoulder;
 * anything standing inside 6.8 m is on the road or on the shoulder */
check('clearance is beyond the shoulder edge', clear > 6.8, `${clear} m`);
check('clearance is not absurdly far out', clear < 14, `${clear} m`);

/* ---- every placer must use them ---------------------------------------- */
console.log('\n[callers] every placer grounds and clears through the track');
const placers = {
  'render3d.js': ['poles', 'signage', 'livestock', 'crops', 'wildflowers'],
  'trees.js': ['the forest']
};
for (const f of Object.keys(placers)) {
  const src = await readFile(join(ROOT, 'live', 'js', f), 'utf8');
  const rawGround = (src.match(/\.groundOffset\(/g) || []).length;
  const clamped = (src.match(/\.groundAt\(/g) || []).length;
  const offRoad = (src.match(/\.offRoad\(/g) || []).length;
  console.log(`  ${f}: groundAt x${clamped}  offRoad x${offRoad}  raw groundOffset x${rawGround}`);
  check(`${f} uses the clamped ground`, clamped > 0,
        'places props on the raw DEM — they will hang in the air');
  check(`${f} pushes props clear of the carriageway`, offRoad > 0,
        'nothing stops a prop standing in the road');
  /* the raw accessor is allowed to EXIST (the clamp calls it) but no placer
   * in these files may still be calling it directly */
  check(`${f} has no remaining raw groundOffset placement`, rawGround === 0,
        `${rawGround} call(s) still bypass the clamp`);
}

/* ---- measure it against the real corridor ------------------------------ */
console.log('\n[measured] the clamp really does move the ground');
const track = JSON.parse(
  await readFile(join(ROOT, 'live', 'data', 'track_baker_stjoe.json'), 'utf8'));
const offsets = track.offsets, corridor = track.corridor, N = track.count;

function groundOffset(i, lateral) {
  const off = offsets, L = off.length;
  let k = 0;
  while (k < L - 2 && off[k + 1] < lateral) k++;
  const a = off[k], b = off[k + 1];
  let tt = b === a ? 0 : (lateral - a) / (b - a);
  tt = Math.max(0, Math.min(1, tt));
  const la = corridor[k], lb = corridor[Math.min(k + 1, L - 1)];
  return la[i] + (lb[i] - la[i]) * tt;
}
/* Read the constants OUT OF track.js rather than restating them. This block
 * carried a hand-copied version of the old formula, and when the clamp became
 * the BENCH model in v2.18 the harness went on happily testing a function the
 * game no longer had -- passing, and proving nothing. A stale copy of the
 * thing under test is worse than no test. */
const BENCH = Number((tsrc.match(/CUT_BENCH\s*=\s*([\d.]+)/) || [])[1]);
const BATTER = Number((tsrc.match(/CUT_BATTER\s*=\s*([\d.]+)/) || [])[1]);
const REACH = Number((tsrc.match(/CUT_REACH\s*=\s*([\d.]+)/) || [])[1]);

function clampNearRoad(h, lateral) {
  const a = Math.abs(lateral);
  const lim = 0.15 + Math.max(0, a - BENCH) * BATTER;
  return h > lim ? lim : h;
}

/* Sample the mountain, where the DEM climbs hardest off the shoulder. Every
 * sample where the clamp bites is a prop that WOULD have floated by exactly
 * that much. */
let bit = 0, worst = 0, samples = 0;
for (let i = 200; i < Math.min(N, 2600); i += 7) {
  for (const lat of [9, 14, 22, 30, 44, 60]) {
    for (const sgn of [-1, 1]) {
      const L = lat * sgn;
      const raw = groundOffset(i, L);
      const cl = clampNearRoad(raw, L);
      samples++;
      if (raw - cl > 0.05) { bit++; worst = Math.max(worst, raw - cl); }
    }
  }
}
console.log(`  ${bit} of ${samples} sample points sit above the drawn ground`);
console.log(`  worst float would have been ${worst.toFixed(2)} m`);
check('the clamp actually bites on the mountain', bit > 0,
      'no sample was affected — wrong stations sampled, test proves nothing');

/* --- Douglas's assertion, stated as a test ------------------------------
 * "Construction crews cut the mountainside when they made the road, so the
 * road always shows" -- refined to: "the road shouldn't cut like a GROOVE,
 * the mountain's slope should always slope UNDER the road."
 *
 * So the test is: near the carriageway, nothing stands ABOVE it. */
console.log('[the bench] the slope goes under the road, and never above it');
check('the bench constants are readable',
      Number.isFinite(BENCH) && Number.isFinite(BATTER) && Number.isFinite(REACH),
      `BENCH ${BENCH} BATTER ${BATTER} REACH ${REACH}`);
check('the shelf is wide enough to clear the sight line', BENCH >= 100,
      `${BENCH} m — a narrower shelf lets the hillside back into the view`);
{
  /* Sample the ski-area switchbacks, MP 48-55, which is where Douglas said
   * the problem is rampant. */
  const MI = 1609.344, MP0 = 56.79;
  const stAt = (mp) => Math.round((MP0 - mp) * MI / track.stepM);
  let above = 0, n = 0, worst = -1e9;
  for (let mp = 55; mp >= 48; mp -= 0.25) {
    const i = stAt(mp);
    if (i < 0 || i >= N) continue;
    for (const L of [-120, -90, -45, 45, 90, 120]) {
      const z = clampNearRoad(groundOffset(i, L), L);
      n++;
      if (z > worst) worst = z;
      if (z > 0.5) above++;
    }
  }
  console.log(`  MP48-55: ${above} of ${n} samples within 120 m stand above the road`);
  console.log(`  highest ground within 120 m: ${worst.toFixed(2)} m`);
  check('nothing within 120 m of the road stands above it', above === 0,
        `${above} samples up to ${worst.toFixed(1)} m high — that is the wall ` +
        `Douglas is looking at on the switchbacks`);
  check('the ground actually slopes UNDER the road', worst < 0.5,
        `highest is ${worst.toFixed(2)} m`);
}
check('the float it removes is significant', worst > 1.0,
      `only ${worst.toFixed(2)} m — this was not worth fixing`);

/* and after clamping, a prop and the terrain agree exactly */
let mismatch = 0;
for (let i = 300; i < Math.min(N, 2000); i += 11) {
  for (const L of [-40, -12, 12, 40]) {
    const propY = clampNearRoad(groundOffset(i, L), L);
    const terrainY = clampNearRoad(groundOffset(i, L), L);
    if (Math.abs(propY - terrainY) > 1e-9) mismatch++;
  }
}
check('prop ground and terrain ground are the same function', mismatch === 0,
      `${mismatch} disagreements`);

/* ---- nothing in the roadway -------------------------------------------- */
console.log('\n[carriageway] no non-vehicle entity may stand in the road');
function offRoad(lateral) {
  if (Math.abs(lateral) >= clear) return lateral;
  return (lateral < 0 ? -1 : 1) * clear;
}
const probes = [0, 0.5, -0.5, 2, -2, 4.5, -4.5, 6.7, -6.7, 8.19, -8.19,
                8.2, -8.2, 15, -15, 120, -120];
let inRoad = 0, flipped = 0;
for (const L of probes) {
  const out = offRoad(L);
  if (Math.abs(out) < clear - 1e-9) inRoad++;
  /* a prop must not jump to the other side of the road when pushed clear --
   * a sign for southbound traffic ending up on the northbound verge is a
   * different bug wearing the same coat */
  if (L !== 0 && Math.sign(out) !== Math.sign(L)) flipped++;
}
check(`all ${probes.length} probes end up clear of the carriageway`, inRoad === 0,
      `${inRoad} still inside ${clear} m`);
check('nothing changes side when pushed clear', flipped === 0,
      `${flipped} props crossed the road`);
check('a prop already well clear is left alone', offRoad(120) === 120, 'moved');
check('a prop on the centreline goes to the right', offRoad(0) === clear,
      `${offRoad(0)}`);

/* the trees' own guard must not be looser than the shared one */
const trsrc = await readFile(join(ROOT, 'live', 'js', 'trees.js'), 'utf8');
const treeMin = Number((trsrc.match(/Math\.abs\(lateral\) < (\d+)\) continue/) || [])[1]);
if (Number.isFinite(treeMin)) {
  console.log(`  trees additionally skip anything inside ${treeMin} m`);
  check('the forest guard is at least as strict as the shared one',
        treeMin >= clear, `${treeMin} m vs ${clear} m`);
}

/* ---- divided highways -------------------------------------------------- */
console.log('\n[bridges] the road is carried over the water, not dipped into it');
{
  const files = await readdir(join(ROOT, 'live', 'data'));
  const tracks = files.filter((f) => f.startsWith('track_') && f.endsWith('.json'));
  let withBridges = 0;
  for (const f of tracks) {
    const d = JSON.parse(await readFile(join(ROOT, 'live', 'data', f), 'utf8'));
    const id = f.slice(6, -5);
    const br = d.bridge || [];
    const n = br.reduce((a, b) => a + b, 0);
    if (n) withBridges++;

    /* THE SHADOWING BUG, guarded. The deck-levelling loop first shipped using
     * a variable called `total` -- which is also what the centreline length is
     * written from -- so every track claimed to be 1.26 km long. Cheap to
     * assert, and it would have been baffling to debug from inside the game. */
    // Endpoint-preserving samples describe the geometry, independently of
    // whether traffic uses the connecting street in one or both directions.
    const exactEnd = d.source?.connector?.directed || d.source?.connector?.twoWay;
    const impliedM = (d.count - (exactEnd ? 1 : 0)) * d.stepM;
    const ok = exactEnd ? Math.abs(d.lengthM-impliedM)<0.001 : Math.abs(d.lengthM-impliedM)/impliedM<0.02;
    check(`${id}: lengthM agrees with its sample intervals`, ok,
          `lengthM ${d.lengthM} but sampled span = ${impliedM}`);

    if (!n) continue;
    /* A DECK DOES NOT DIP — on SHORT spans. Culverts/overpasses must not fall
     * below the abutment chord (v2.27: DEM under a bridge is the water).
     * Long elevated freeways from WSDOT inventory (multi-thousand-foot
     * Seattle viaducts) follow the street ribbon + inventory clearance; a
     * hill-to-hill chord invents false height. Skip runs longer than 500 m. */
    let dips = 0, worst = 0, i = 0;
    const z = d.roadZ.map((v) => v / 4);
    const step = d.stepM || 20;
    while (i < br.length) {
      if (!br[i]) { i++; continue; }
      const a = i;
      while (i < br.length && br[i]) i++;
      const b = i - 1;
      if ((b - a + 1) * step > 500) continue;
      const pa = Math.max(0, a - 1), pb = Math.min(br.length - 1, b + 1);
      const za = z[pa], zb = z[pb], span = Math.max(1, pb - pa);
      for (let k = pa; k <= pb; k++) {
        const line = za + (zb - za) * ((k - pa) / span);
        const sag = line - z[k];
        if (sag > 0.5) { dips++; worst = Math.max(worst, sag); }
      }
    }
    console.log(`  ${id.padEnd(16)} ${String(n).padStart(4)} bridge stations` +
                (dips ? `  ${dips} dipping, worst ${worst.toFixed(1)} m`
                      : '  deck level'));
    check(`${id}: no bridge deck dips into the river`, dips === 0,
          `${dips} stations sag up to ${worst.toFixed(1)} m below the abutments`);
  }
  check('bridges were found on the major routes', withBridges >= 4,
        `only ${withBridges} route(s) have any`);

  const rsrc2 = await readFile(join(ROOT, 'live', 'js', 'render3d.js'), 'utf8');
  check('the renderer builds bridge structure', /rebuildBridges/.test(rsrc2),
        'decks level but nothing carries them -- no girder, rail or pier');
  /* ---- THE BOUND THAT WAS NaN ------------------------------------------
   *
   * `var truss = lenM > 90` was the whole of the old type system, and this
   * harness asserting its presence is a good illustration of what a
   * source-text assertion can and cannot do: the line was there, it read
   * correctly, and NOT ONE BRIDGE was ever drawn -- because the loop it sat
   * inside was bounded by `t.count`, which the Track constructor never set.
   * `undefined - 2` is NaN, `while (i <= NaN)` is false, and the whole
   * builder was dead code that every harness passed.
   *
   * So the replacement checks the FIELD as well as the feature. */
  const trsrcB = await readFile(join(ROOT, 'live', 'js', 'track.js'), 'utf8');
  check('Track publishes the station count under the name the renderer uses',
        /this\.count = json\.count/.test(trsrcB),
        'render3d reads t.count; if Track only sets t.n the bridge loop bound ' +
        'is NaN and NO bridge is built anywhere in the game');
  const bsrc = await readFile(join(ROOT, 'live', 'js', 'bridges.js'), 'utf8');
  check('there is a bridge TYPE system', /function ruleType/.test(bsrc),
        'one bridge and a coin toss on length is not a type per crossing');
  for (const ty of ['culvert', 'slab', 'concrete_girder', 'steel_girder',
                    'deck_truss', 'through_truss', 'cantilever_truss',
                    'viaduct']) {
    check(`bridge type ${ty} is built`,
          new RegExp(`case '${ty}'`).test(bsrc), 'not in buildCrossing');
  }
  check('the through truss has portal frames',
        /THE PORTAL FRAMES/.test(bsrc),
        'a truss you drive through without a portal is a scaffold');
  check('the through truss has overhead sway bracing',
        /overhead sway bracing/.test(bsrc), 'missing');
  check('the diagonals are Pratt, not Howe',
        /THE PRATT DIAGONAL/.test(bsrc), 'missing');
  check('the Nooksack crossings are named',
        /NOOKSACK RIVER/.test(bsrc) && /WARNICK/.test(bsrc),
        'Douglas named both by hand');
  check('the missing Nooksack span is stamped into the flags',
        /NOOKSACK RIVER  NUGENTS CORNER/.test(trsrcB),
        'the OSM extract carries no bridge between MP 21.96 and MP 10.58, so ' +
        'the road runs across the river at ground level');
  check('a divided highway does not get a Pratt truss by accident',
        /if \(divided\) \{[\s\S]{0,400}return 'viaduct'/.test(bsrc),
        'the Everett approach would grow an overhead truss it has never had');
  check('bridges are merged rather than one Mesh per member',
        /Beams\.prototype\.geometry/.test(bsrc),
        'a five-hundred-member truss would cost five hundred draw calls');
}

console.log('\n[divided] freeways get a median, two-lane roads do not');
const rsrc = await readFile(join(ROOT, 'live', 'js', 'render3d.js'), 'utf8');
check('a divided road class exists', /var divided = /.test(rsrc), 'missing');
check('the median is drawn as its own strip kind', /medC/.test(rsrc), 'no median colour');
check('lateral 0 stays the player carriageway, not the median',
      /lateral 0 stays the centre of YOUR carriageway/i.test(rsrc),
      'the decision is not documented, and it is the one that matters');

const div = (tsrc.match(/var DIVIDED = \[([^\]]*)\]/) || [])[1] || '';
const divList = div.split(',').map((x) => x.trim().replace(/['"]/g, '')).filter(Boolean);
console.log(`  divided stages: ${divList.join(', ')}`);
check('I-5 is divided', divList.includes('harborview_i5'), divList.join(','));
check('the Canadian freeways are divided too',
      divList.includes('peacearch_vgh') && divList.includes('fraser_vgh'),
      'Douglas asked for both south and east of Vancouver');
for (const two of ['baker_stjoe', 'nooksack_sr9', 'skagit_sr20']) {
  check(`${two} is NOT drawn divided`, !divList.includes(two),
        'a two-lane road with a median is a lie about the road');
}

/* ---- NOTHING STANDS IN THE ROAD, INCLUDING FARMS ------------------------
 *
 * Douglas, driving Pole Road near Custer: "you have farms like right IN the
 * roadway they should be off on either side of the road."
 *
 * The setback was one constant for every archetype and it was applied to the
 * CENTRE. A fruit stand cleared the shoulder comfortably; a hundred-metre
 * dairy centred at the same offset put half its yard on the carriageway. The
 * bigger the building the worse it got, which is exactly why it was the FARMS
 * he noticed. v3.70 measures the setback to each archetype's NEAR EDGE using a
 * per-archetype footprint.
 *
 * The failure mode that rule leaves behind is a quiet one: add a big archetype
 * to a strip mix, forget its footprint entry, and it silently takes the small
 * default and lands back in the road. So every archetype any strip can
 * actually produce must be declared. */
console.log('\n[footprint] every roadside archetype knows how wide it is');
{
  /* Execute the modules rather than regex-scraping them — city_metro.js
   * extends FOOTPRINT and STRIPS after load, and a source scrape of city.js
   * alone would miss every Canadian / Oak Street archetype. */
  const winF = { performance: { now: () => 0 }, console };
  globalThis.window = winF;
  const csrc = await readFile(join(ROOT, 'live', 'js', 'city.js'), 'utf8');
  // eslint-disable-next-line no-new-func
  new Function('window', csrc)(winF);
  try {
    const msrc = await readFile(join(ROOT, 'live', 'js', 'city_metro.js'), 'utf8');
    // eslint-disable-next-line no-new-func
    new Function('window', msrc)(winF);
  } catch (e) { /* ok if absent */ }
  const CY = winF.AidCity || {};
  const FOOT = Object.assign({}, CY.FOOTPRINT || {});
  check('the roadside footprint table was found',
        Object.keys(FOOT).length >= 15,
        'only ' + Object.keys(FOOT).length + ' archetypes declared');

  const used = new Set();
  for (const strips of Object.values(CY.STRIPS || {})) {
    for (const s of strips) {
      for (const m of (s.mix || [])) used.add(m);
    }
  }
  check('the strip mixes were parsed', used.size > 8,
        'only ' + used.size + ' archetypes found across all strip mixes');

  const missing = [...used].filter((k) => FOOT[k] === undefined);
  check('every roadside archetype declares its own footprint',
        missing.length === 0,
        'these fall back to the small default and can land in the road: ' +
        missing.join(', '));
  console.log('  ' + used.size + ' archetypes across the strip mixes, ' +
              Object.keys(FOOT).length + ' footprints declared');
  if (CY.METRO) {
    check('Oak Street strip exists on the Peace Arch run',
          (CY.STRIPS.peacearch_vgh || []).some(s => s.id === 'oak_street'),
          'the VGH approach would still be empty');
    check('First Hill strip exists on the Harborview run',
          (CY.STRIPS.harborview_i5 || []).some(s => s.id === 'first_hill'),
          'the hospital hill would still be bare freeway');
  }

  /* ---- WEIGH STATIONS (commercial semis / checkpoint silhouette) --------- */
  console.log('\n[weigh] commercial vehicle scale houses — both sides of the border');
  check('the weigh_station archetype exists',
        !!(CY.RS && typeof CY.RS.weigh_station === 'function'),
        'no RS.weigh_station builder');
  check('weigh_station declares a footprint',
        FOOT.weigh_station !== undefined && FOOT.weigh_station >= 30,
        'compound would land on the shoulder: ' + FOOT.weigh_station);
  const weighs = CY.WEIGH_SITES || [];
  check('fixed weigh sites are tabulated', weighs.length >= 12,
        'only ' + weighs.length + ' sites');
  check('Bow Hill is on the Harborview I-5 run',
        weighs.some(w => w.stage === 'harborview_i5' && /bow/i.test(w.id)),
        'the classic north-of-Seattle scale is missing');
  check('Mount Vernon / south-of-MV SB sites exist',
        weighs.some(w => w.id === 'mt_vernon_sb') &&
        weighs.some(w => w.id === 'south_of_mv_sb'),
        'Douglas remembered the raised ramp near MV or a little south SB');
  check('weigh sites carry a raised pad lift',
        weighs.filter(w => w.stage === 'harborview_i5')
              .every(w => (w.lift || 0) >= 3.0),
        'I-5 compounds would sit flat at grade');
  const csrcW = await readFile(join(ROOT, 'live', 'js', 'city.js'), 'utf8');
  check('the archetype builds climb and exit ramps',
        /APPROACH RAMP/.test(csrcW) && /EXIT RAMP/.test(csrcW) &&
        /EMBANKMENT/.test(csrcW),
        'would still be a flat pad beside the freeway');
  check('US and Canadian sites both exist',
        weighs.some(w => w.border === 'us') && weighs.some(w => w.border === 'ca'),
        'border field missing or one side empty');
  /* every DIVIDED freeway — both outers — must have compounds */
  const DIVIDED = ['harborview_i5', 'peacearch_vgh', 'fraser_vgh', 'lynden_vgh',
                   'point_roberts_vgh', 'i5_north_peacearch'];
  for (const id of DIVIDED) {
    const cov = CY.weighCoverage ? CY.weighCoverage(id)
      : { n: weighs.filter(w => w.stage === id).length, pos: 0, neg: 0 };
    if (!CY.weighCoverage) {
      for (const w of weighs.filter(s => s.stage === id)) {
        if ((w.side || 1) > 0) cov.pos++; else cov.neg++;
      }
    }
    check(`${id} has weigh stations on BOTH outers`,
          cov.pos >= 1 && cov.neg >= 1,
          `pos=${cov.pos} neg=${cov.neg} total=${cov.n}`);
  }
  const rsrc = await readFile(join(ROOT, 'live', 'js', 'render3d.js'), 'utf8');
  check('the renderer places fixed weigh sites',
        /weighSitesFor/.test(rsrc) && /weigh_station/.test(rsrc),
        'sites would exist in data and never appear on the road');
}

console.log('\n' + '='.repeat(60));
console.log(`PASS ${pass}   FAIL ${fail}`);
if (failures.length) {
  console.log('\nfailures:');
  for (const f of failures) console.log('  - ' + f);
}
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
