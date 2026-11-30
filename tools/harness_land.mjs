/* harness_land.mjs — the farmed valley and the wild verge, proven.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas named the ground he wanted: cattle from Chance Road east to Kendall,
 * "predominantly Holstein" with Simmental, Hereford, Charolais and Guernsey in
 * proportion and "relatively few" Simbrah; berry fields with the strawberry
 * rows the Mount Baker students used to pick; and wild plants and flowers on
 * the roadside east of Maple Falls and up.
 *
 * Every one of those is a claim about PROPORTION or PLACE, and both are
 * testable without a browser. The point of this file is that "predominantly
 * Holstein" is not a vibe, it is a number, and if a change to the breed table
 * ever makes Charolais the commonest cow in Whatcom County this fails.
 *
 *   node tools/harness_land.mjs
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

/* Both modules are pure data and arithmetic until build() is called, so they
 * load against a stub that only has to exist. */
const THREE = {
  Group: class { constructor() { this.children = []; this.userData = {}; } },
  Mesh: class { constructor() { this.userData = {}; } },
  BoxGeometry: class {},
  MeshLambertMaterial: class {}
};
const win = { THREE };
for (const f of ['livestock.js', 'flora.js']) {
  const src = await readFile(join(ROOT, 'live', 'js', f), 'utf8');
  new Function('window', src)(win);
}
const L = win.AidLivestock, F = win.AidFlora;

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else { fail++; failures.push(`${name} — ${detail}`); console.log(`  FAIL ${name}\n         ${detail}`); }
}

console.log('GLACIER AID CALL — land, stock and flora harness\n');

/* ---- 1. the herd is predominantly Holstein ------------------------------ */
console.log('[cattle] "predominantly Holstein markings"');

function census(kind, decade, n = 40000) {
  const counts = {};
  for (let i = 0; i < n; i++) {
    const b = L.pick(kind, decade, (i + 0.5) / n);
    counts[b.id] = (counts[b.id] || 0) + 1;
  }
  for (const k of Object.keys(counts)) counts[k] /= n;
  return counts;
}

for (const decade of [1950, 1980, 2020]) {
  const d = census('dairy', decade);
  const top = Object.entries(d).sort((a, b) => b[1] - a[1])[0];
  check(`${decade} dairy herd is predominantly Holstein`,
        top[0] === 'holstein', `commonest was ${top[0]} at ${(top[1] * 100).toFixed(1)}%`);
  check(`${decade} Holstein is a clear majority`, d.holstein > 0.55,
        `${(d.holstein * 100).toFixed(1)}%`);
  console.log(`  ${decade} dairy: ` + Object.entries(d)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${(v * 100).toFixed(1)}%`).join('  '));
}

/* ---- 2. the breeds Douglas named are all actually reachable -------------- */
console.log('\n[cattle] every named breed exists and can be drawn');
for (const id of ['holstein', 'simmental', 'hereford', 'charolais',
                  'guernsey', 'simbrah']) {
  const b = L.byId(id);
  check(`${id} is in the table`, b.id === id, `byId returned ${b.id}`);
  check(`${id} has a documented note`, !!b.note && b.note.length > 12,
        'undocumented');
}

/* every breed must be reachable in SOME herd, or it is dead data */
{
  const all = { ...census('dairy', 1955), ...census('beef', 1955),
                ...census('dairy', 2020), ...census('beef', 2020) };
  for (const b of L.BREEDS) {
    check(`${b.id} actually appears in some herd`, all[b.id] > 0,
          'weight is zero in every kind and era — dead entry');
  }
}

/* ---- 3. Simbrah is rare, as Douglas said -------------------------------- */
console.log('\n[cattle] Simbrah is "relatively few"');
{
  const beef = census('beef', 2020);
  const simbrah = beef.simbrah || 0;
  console.log(`  Simbrah is ${(simbrah * 100).toFixed(2)}% of a beef herd ` +
              `(about 1 in ${Math.round(1 / simbrah)})`);
  check('Simbrah appears at all', simbrah > 0, 'absent — Douglas asked for a few');
  check('Simbrah is rare', simbrah < 0.01, `${(simbrah * 100).toFixed(2)}% is not "few"`);
  /* It is a Gulf Coast composite, so it must be the rarest of the actual BEEF
   * breeds. Comparing it against every entry was wrong: by 2020 Guernsey's
   * token beef presence has faded further than Simbrah's, which is correct
   * behaviour -- a collapsed dairy breed on a beef pasture is rarer than a
   * rare beef composite. The claim is about the beef breeds. */
  const beefBreeds = ['angus', 'hereford', 'simmental', 'charolais', 'simbrah'];
  const rarestBeef = beefBreeds
    .map((id) => [id, beef[id] || 0])
    .sort((a, b) => a[1] - b[1])[0];
  check('Simbrah is the rarest of the beef breeds',
        rarestBeef[0] === 'simbrah', `${rarestBeef[0]} was rarer`);
  check('Simbrah is far rarer than Hereford, Simmental or Charolais',
        beef.simbrah < beef.charolais / 10,
        `${(beef.simbrah * 100).toFixed(2)}% vs Charolais ` +
        `${(beef.charolais * 100).toFixed(2)}%`);
  check('Simbrah is not in dairy herds at all',
        (census('dairy', 2020).simbrah || 0) === 0, 'it is not a dairy animal');
}

/* ---- 4. the era story ---------------------------------------------------- */
console.log('\n[cattle] Guernsey fades, Jersey rises');
{
  const early = census('dairy', 1950), late = census('dairy', 2020);
  console.log(`  Guernsey ${(early.guernsey * 100).toFixed(1)}% -> ` +
              `${(late.guernsey * 100).toFixed(1)}%`);
  console.log(`  Jersey   ${(early.jersey * 100).toFixed(1)}% -> ` +
              `${(late.jersey * 100).toFixed(1)}%`);
  check('Guernsey was commoner in the fifties than today',
        early.guernsey > late.guernsey * 2,
        'the national Guernsey collapse is not represented');
  check('Jersey is commoner today than in the fifties',
        late.jersey > early.jersey,
        'Jersey has risen to be the clear second dairy breed and should show it');
  check('Jersey is the second dairy breed today',
        Object.entries(late).sort((a, b) => b[1] - a[1])[1][0] === 'jersey',
        'second place went elsewhere');
}

/* ---- 5. where the cattle are -------------------------------------------- */
console.log('\n[bands] Chance Rd to Kendall, and nowhere else');
{
  /* Douglas: "all points west of Kendall to Chance Road", plus Noon Rd and
   * Van Wyck specifically. Checked against the WSDOT logged mileposts. */
  const named = [
    ['Chance Rd', 2.46, true],
    ['Noon Rd', 3.80, true],
    ['Van Wyck', 3.90, true],
    ['Everson-Goshen', 4.80, true],
    ['Smith Rd', 8.86, true],
    ["Nugent's Corner", 9.98, true],
    ['Deming', 14.57, true],
    ['just west of Kendall', 22.50, true],
    ['Kendall', 22.89, false],
    ['Maple Falls', 25.80, false],
    ['Glacier', 33.80, false],
    ['Powerhouse Hill', 40.00, false],
    ['the ski area', 52.00, false],
    ['downtown Bellingham', 0.90, false]
  ];
  for (const [name, mp, want] of named) {
    const got = !!L.bandAt(mp);
    check(`${name} (MP ${mp}) ${want ? 'is' : 'is NOT'} farmed`, got === want,
          got ? 'has cattle' : 'has none');
  }
  // the bands must tile without gaps or overlaps
  const bs = L.BANDS.slice().sort((a, b) => a.mp0 - b.mp0);
  for (let i = 1; i < bs.length; i++) {
    check(`bands ${i - 1} and ${i} meet exactly`, bs[i].mp0 === bs[i - 1].mp1,
          `${bs[i - 1].mp1} then ${bs[i].mp0}`);
  }
  check('the farmed corridor starts at Chance Rd', bs[0].mp0 === 2.46, `${bs[0].mp0}`);
  check('the farmed corridor ends at Kendall',
        bs[bs.length - 1].mp1 === 22.89, `${bs[bs.length - 1].mp1}`);
}

/* ---- 6. herds are deterministic ------------------------------------------ */
console.log('\n[determinism] the same field carries the same herd');
{
  for (const mp of [4.2, 9.1, 17.7]) {
    const a = L.herd(mp, 1980, 12345, 9).join(',');
    const b = L.herd(mp, 1980, 12345, 9).join(',');
    check(`MP ${mp} is stable`, a === b, `${a} then ${b}`);
  }
  const x = L.herd(9.1, 1980, 1, 9).join(',');
  const y = L.herd(9.1, 1980, 2, 9).join(',');
  check('a different seed gives a different herd', x !== y, 'seed is ignored');
  check('an unfarmed milepost returns no herd', L.herd(40, 1980, 1, 9).length === 0,
        'cattle above Powerhouse Hill');
}

/* ---- 7. the berries, and the era they belong to ------------------------- */
console.log('\n[crops] the strawberry decline and the raspberry rise');
{
  const straw = F.CROPS.find((c) => c.id === 'strawberry');
  const rasp = F.CROPS.find((c) => c.id === 'raspberry');
  const blue = F.CROPS.find((c) => c.id === 'blueberry');
  check('strawberry exists', !!straw, 'missing');
  check('raspberry exists', !!rasp, 'missing');

  console.log(`  strawberry ${F.cropShare(straw, 1950)} -> ${F.cropShare(straw, 2020)}`);
  console.log(`  raspberry  ${F.cropShare(rasp, 1950)} -> ${F.cropShare(rasp, 2020)}`);
  console.log(`  blueberry  ${F.cropShare(blue, 1950)} -> ${F.cropShare(blue, 2020)}`);

  check('strawberry was a big crop in the fifties',
        F.cropShare(straw, 1950) >= 30, `${F.cropShare(straw, 1950)}`);
  check('strawberry has collapsed by the 2020s',
        F.cropShare(straw, 2020) < F.cropShare(straw, 1950) / 5,
        'the hand-picking era ended and the acreage went with it');
  check('raspberry is the leading crop by the 2000s',
        F.cropShare(rasp, 2000) > F.cropShare(straw, 2000) &&
        F.cropShare(rasp, 2000) > F.cropShare(blue, 2000),
        'Whatcom grows most of the US red raspberry crop');
  check('blueberry is absent before the seventies',
        F.cropShare(blue, 1950) === 0 && F.cropShare(blue, 1960) === 0,
        'blueberry acreage here is a modern thing');
  check('blueberry has expanded by the 2020s',
        F.cropShare(blue, 2020) > 20, `${F.cropShare(blue, 2020)}`);
  check('raspberry is trellised, which is its silhouette',
        rasp.form === 'trellis', rasp.form);
  check('strawberry is a low mounded row', straw.form === 'mound', straw.form);

  // a field always grows something
  for (const decade of [1950, 1970, 1990, 2010, 2020]) {
    const c = F.cropFor(7.4, decade, 99);
    check(`a ${decade} field grows something`, !!c && !!c.id, 'nothing chosen');
    check(`the ${decade} crop is open in that decade`,
          decade >= c.open && decade <= c.close,
          `${c.id} is gated ${c.open}-${c.close}`);
  }
}

/* ---- 8. the wild verge -------------------------------------------------- */
console.log('\n[flora] east of Maple Falls, and banded by elevation');
{
  check('nothing wild is placed down in the farmed valley',
        F.wildAt(8.0, 60, 7).length === 0,
        'wildflower banding leaked into the dairy country');
  check('the verge is planted above Maple Falls',
        F.wildAt(26.0, 250, 7).length > 0, 'nothing on the verge at Maple Falls');
  check('Glacier has a verge', F.wildAt(33.8, 300, 7).length > 0, 'nothing');

  const low = F.wildAt(26.0, 250, 7).map((w) => w.id);
  const high = F.wildAt(52.0, 1300, 8).map((w) => w.id);
  console.log(`  MP 26 @ 250 m : ${low.join(', ')}`);
  console.log(`  MP 52 @ 1300 m: ${high.join(', ')}`);

  check('foxglove and fireweed are on the lower verge',
        low.includes('foxglove') || low.includes('fireweed'), low.join(','));
  check('heather appears at Heather Meadows',
        high.includes('redheather') || high.includes('whiteheather'),
        high.join(','));
  check('heather does NOT appear down at Maple Falls',
        !low.includes('redheather'), 'alpine species in the lowland');
  check('foxglove does NOT appear up in the heather',
        !high.includes('foxglove'), 'lowland weed at 1300 m');
  check('lupine and paintbrush ride together up top',
        high.includes('lupine') && high.includes('paintbrush'), high.join(','));

  // bloom gating
  const fw = F.WILD.find((w) => w.id === 'fireweed');
  check('fireweed blooms in August', F.inBloom(fw, 8), 'not blooming');
  check('fireweed does not bloom in February', !F.inBloom(fw, 2), 'blooming in snow');
  const br = F.WILD.find((w) => w.id === 'bracken');
  check('bracken never blooms (it is a fern)', !F.inBloom(br, 7),
        'a fern was given a flower');

  for (const w of F.WILD) {
    check(`${w.id} has a documented note`, !!w.note && w.note.length > 12, 'undocumented');
    check(`${w.id} has a sane elevation band`, w.minZ < w.maxZ,
          `${w.minZ}..${w.maxZ}`);
    check(`${w.id} has a bloom window`, Array.isArray(w.months) && w.months.length > 0,
          'no months');
  }
}

/* ---- THE FOREST, AT THE SIZE IT REALLY IS --------------------------------
 *
 * Douglas: "super huge simplified trees as the only trees."
 *
 * The cause was that crown size was expressed as a FRACTION OF HEIGHT and
 * then multiplied by the height again on all three axes, so a 30 m Douglas
 * fir was drawn 25 m wide. Nothing caught it because nothing here knew what a
 * tree is supposed to look like. Now it does: the ratio of crown DIAMETER to
 * height is a real, checkable property of a real tree, and no species in the
 * table may violate it. */
console.log('\n[forest] every species is a plausible shape, in real metres');
{
  const win = { performance: { now: () => 0 } };
  globalThis.window = win;
  const tsrc = await readFile(join(ROOT, 'live', 'js', 'trees.js'), 'utf8');
  // eslint-disable-next-line no-new-func
  new Function('window', tsrc)(win);
  const TR = win.AidTrees;

  check('the forest module loads', !!TR && !!TR.SPECIES, 'AidTrees missing');
  check('there are many more species than the original nine',
        TR.SPECIES.length >= 20, `${TR.SPECIES.length} species`);

  let broadest = 0, tallest = 0;
  for (const sp of TR.SPECIES) {
    check(`${sp.id}: crown is a radius in METRES, not a fraction of height`,
          Array.isArray(sp.crown) && sp.crown[0] > 0 && sp.crown[1] >= sp.crown[0],
          `crown=${JSON.stringify(sp.crown)}`);
    check(`${sp.id}: height range is real`,
          sp.h[0] > 0 && sp.h[1] >= sp.h[0] && sp.h[1] <= 60,
          `${sp.h[0]}..${sp.h[1]} m`);
    /* THE RATIO THAT WAS WRONG: crown DIAMETER over height, at the WORST
     * pairing the table allows -- widest crown against shortest trunk.
     *
     * The limit has to be per FORM, because "wider than it is tall" is a real
     * shape for some trees and an absurdity for others. An old orchard apple
     * genuinely is broader than it is high, and so is a bank willow; a
     * Douglas fir emphatically is not, and a fir drawn that way is precisely
     * the "super huge simplified trees" Douglas was looking at. Applying one
     * threshold to both would either let the firs through or condemn the
     * apple, and neither is the truth.
     *
     * krummholz is exempt because a wind-flattened mat wider than it is tall
     * is not an error, it is the definition of the thing. */
    const LIMIT = { conifer: 0.60, columnar: 0.40, snag: 0.60,
                    broadleaf: 1.50, krummholz: Infinity };
    let lim = LIMIT[sp.form] !== undefined ? LIMIT[sp.form] : 0.60;
    /* Two honest exceptions, both flagged on the species rather than waived
     * here, so the exception travels with the thing it describes:
     *   GNARLED   a coastal shore pine really is broad and flat-topped; that
     *             is the shape wind gives a pine on this coast.
     *   SAPLING   a young conifer is bushy before it draws up. Ours top out
     *             at 5 m, so the generous ratio only ever applies to
     *             genuinely small trees. */
    if (sp.gnarl) lim = 0.85;
    if (sp.sapling) lim = 1.30;
    const ratio = (sp.crown[1] * 2) / sp.h[0];
    check(`${sp.id}: crown-to-height is plausible for a ${sp.form}`,
          ratio <= lim,
          `crown diameter / height = ${ratio.toFixed(2)} (limit ${lim}) — a ` +
          `${sp.h[0]} m tree ${(sp.crown[1] * 2).toFixed(1)} m across`);
    broadest = Math.max(broadest, ratio);
    tallest = Math.max(tallest, sp.h[1]);
    check(`${sp.id}: has more than one model`, sp.models >= 2,
          `${sp.models} — every one of them would be the same mesh`);
    check(`${sp.id}: belongs to at least one region`, sp.reg > 0, 'reg=0');
  }
  console.log(`  ${TR.SPECIES.length} species, tallest ${tallest} m, ` +
              `broadest crown/height ${broadest.toFixed(2)}`);

  /* the geometry contract: unit height AND unit radius, so the instance
   * matrix can be scale(crownR, height, crownR) in metres */
  check('the geometry normalises to unit height and unit radius',
        /function normalise/.test(tsrc) && /geo\.scale\(1 \/ r, 1 \/ h, 1 \/ r\)/.test(tsrc),
        'without this the crown radius is a fraction of height again');
  check('placement scales height and crown independently',
        /d\.scale\.set\(cr, h, cr\)/.test(tsrc),
        'scale.set(h*..., h, h*...) is the original bug');

  /* region awareness: the Fraser delta must not be planted from the Cascade
   * crest's species pool */
  check('there is a region model', typeof TR.regionFor === 'function',
        'species chosen by elevation alone again');
  const cascade = TR.regionFor('baker_stjoe', 45, 900, 0);
  const delta = TR.regionFor('peacearch_vgh', 20, 4, 0);
  check('the mountain and the delta are different communities',
        cascade !== delta, `both ${cascade}`);
  check('the delta is not Cascade forest', !(delta & TR.REG.CASCADE),
        'Richmond would be planted with mountain hemlock');
}

console.log('\n[ground] shrubs and grasses at a size that gives the eye a scale');
{
  const win2 = { performance: { now: () => 0 } };
  globalThis.window = win2;
  const fsrc = await readFile(join(ROOT, 'live', 'js', 'flora.js'), 'utf8');
  // eslint-disable-next-line no-new-func
  new Function('window', fsrc)(win2);
  const FL = win2.AidFlora;

  check('there is a shrub layer', Array.isArray(FL.SHRUBS) && FL.SHRUBS.length >= 10,
        `${FL.SHRUBS ? FL.SHRUBS.length : 0} shrubs`);
  check('there is a grass layer', Array.isArray(FL.GRASSES) && FL.GRASSES.length >= 12,
        `${FL.GRASSES ? FL.GRASSES.length : 0} grasses`);
  for (const s of FL.SHRUBS) {
    check(`${s.id}: spread is a radius in metres`, s.spread > 0 && s.spread <= 2.0,
          `${s.spread}`);
    check(`${s.id}: is a shrub, not a tree`, s.h > 0 && s.h <= 3.0, `${s.h} m`);
  }
  for (const gr of FL.GRASSES) {
    check(`${gr.id}: is grass height`, gr.h > 0 && gr.h <= 1.7, `${gr.h} m`);
    check(`${gr.id}: tuft radius is small`, gr.tuft > 0 && gr.tuft <= 0.4,
          `${gr.tuft} m`);
  }
  /* every wild plant now carries an explicit spread rather than deriving a
   * cube from its own height */
  for (const w of FL.WILD) {
    check(`${w.id}: carries an explicit spread`, w.spread > 0,
          'the foliage would be a cube derived from height again');
    check(`${w.id}: a spike is narrow`, !w.spike || w.spread <= 0.35,
          `spike with spread ${w.spread} m`);
  }
  const comms = new Set(FL.GRASSES.map(g => g.comm));
  console.log(`  grass communities: ${[...comms].join(', ')}`);
  check('there are distinct grass communities', comms.size >= 4,
        `${comms.size}`);
  check('the sward is instanced', typeof FL.GroundCover === 'function',
        'a dense sward built from clones would not be affordable');
}

console.log('\n[deer] the thing that comes out of the trees');
{
  const win3 = { performance: { now: () => 0 } };
  globalThis.window = win3;
  const dsrc = await readFile(join(ROOT, 'live', 'js', 'deer.js'), 'utf8');
  // eslint-disable-next-line no-new-func
  new Function('window', dsrc)(win3);
  const DE = win3.AidDeer;

  check('the deer module loads', !!DE && !!DE.KINDS, 'AidDeer missing');
  check('there are does, fawns and bucks',
        DE.KINDS.some(k => k.id === 'doe') && DE.KINDS.some(k => k.id === 'fawn') &&
        DE.KINDS.some(k => k.id === 'buck'), 'missing a size class');
  const doe = DE.kindById('doe'), fawn = DE.kindById('fawn'),
        buck = DE.kindById('buck');
  check('a fawn is smaller than a doe', fawn.size < doe.size,
        `${fawn.size} vs ${doe.size}`);
  check('a buck is larger than a doe', buck.size > doe.size,
        `${buck.size} vs ${doe.size}`);
  check('only bucks carry antlers',
        DE.KINDS.every(k => !k.antlers || k.id === 'buck' || k.id === 'muley'),
        'a doe with antlers');

  /* THE WINDOW DOUGLAS NAMED, exactly. */
  const r542 = DE.RANGE.baker_stjoe;
  check('SR-542 deer run MP 18 to about MP 52',
        r542 && r542.lo === 18 && r542.hi >= 50 && r542.hi <= 54,
        `${r542 ? r542.lo + '..' + r542.hi : 'missing'}`);
  check('SR-9 carries a lesser chance than SR-542',
        DE.RANGE.nooksack_sr9.rate < r542.rate,
        `${DE.RANGE.nooksack_sr9.rate} vs ${r542.rate}`);
  check('SR-20 carries a lesser chance than SR-9',
        DE.RANGE.skagit_sr20.rate < DE.RANGE.nooksack_sr9.rate,
        `${DE.RANGE.skagit_sr20.rate}`);
  check('the Canada side has deer too',
        DE.RANGE.fraser_vgh && DE.RANGE.lynden_vgh,
        'the Fraser Valley uplands carry blacktail in the same numbers');
  check('the Richmond bog is the lowest rate in Canada',
        DE.RANGE.peacearch_vgh.rate < DE.RANGE.fraser_vgh.rate,
        'farmland and dyke, not forest');

  /* CROSSINGS ARE RARE, AND THEY COME IN BUNCHES. Both are Douglas's words
   * and both are measurable, so they are measured rather than asserted. */
  let crossings = 0, buckets = 0, animals = 0, biggest = 0, withFawn = 0;
  for (let b = 0; b < 6000; b++) {
    const mp = 18 + (b % 34);
    buckets++;
    const X = DE.crossingAt('baker_stjoe', 12345, b, mp, 9);
    if (!X) continue;
    crossings++;
    animals += X.members.length;
    biggest = Math.max(biggest, X.members.length);
    if (X.members.some(m => m.kind === 'fawn')) {
      withFawn++;
      check('a fawn is never alone',
            X.members.some(m => m.kind === 'doe' || m.kind === 'yearling'),
            `bucket ${b} has a fawn with no doe`);
    }
  }
  const perBucket = crossings / buckets;
  const meanGroup = crossings ? animals / crossings : 0;
  console.log(`  ${crossings} crossings in ${buckets} buckets ` +
              `(${(perBucket * 100).toFixed(1)}% of 400 m stretches), ` +
              `mean ${meanGroup.toFixed(1)} animals, largest ${biggest}`);
  check('a crossing is RARE', perBucket > 0.005 && perBucket < 0.12,
        `${(perBucket * 100).toFixed(1)}% of stretches — Douglas said ` +
        '"not all the time but sometimes"');
  check('deer cross in BUNCHES', meanGroup > 1.6,
        `mean group ${meanGroup.toFixed(2)} — singles only is not a bunch`);
  check('a big bunch is possible', biggest >= 5, `largest was ${biggest}`);
  check('the same seed always gives the same crossing',
        JSON.stringify(DE.crossingAt('baker_stjoe', 99, 40, 30, 9)) ===
        JSON.stringify(DE.crossingAt('baker_stjoe', 99, 40, 30, 9)),
        'a crossing could be re-rolled by driving back and forth');
  check('outside the window there are no deer',
        DE.crossingAt('baker_stjoe', 12345, 3, 12, 9) === null,
        'a deer below MP 18, in fenced farmland');

  /* the collision must go through the ONE impact model */
  const gsrcD = await readFile(join(ROOT, 'live', 'js', 'game.js'), 'utf8');
  check('a deer strike is a real collision',
        /ac_impact\(sev\)/.test(gsrcD) && /DEER STRIKE/.test(gsrcD),
        'the deer would be scenery');
  check('a deer strike uses the same impact model as a car',
        /function stepDeer/.test(gsrcD) && /k\.ac_impact/.test(gsrcD),
        'a second set of penalties would drift from the traffic shunt');
}

/* ---- THE BUILT ENVIRONMENT ------------------------------------------------
 *
 * Douglas named this as the biggest remaining deficit: the cities had no
 * skylines, the semi-urban stretches had nothing beside them, and the last
 * mile into every hospital except St Joseph's ended at a milepost in open
 * ground. */
console.log('\n[city] skylines, the roadside, and the last mile');
{
  const win4 = { performance: { now: () => 0 } };
  globalThis.window = win4;
  const csrc = await readFile(join(ROOT, 'live', 'js', 'city.js'), 'utf8');
  // eslint-disable-next-line no-new-func
  new Function('window', csrc)(win4);
  /* metropolitan fabric (Oak Street, Canadian corridors, First Hill) is a
   * separate additive module — load it so strip/archetype checks see reality */
  try {
    const msrc = await readFile(join(ROOT, 'live', 'js', 'city_metro.js'), 'utf8');
    // eslint-disable-next-line no-new-func
    new Function('window', msrc)(win4);
  } catch (e) { /* optional only if the file is absent */ }
  const CY = win4.AidCity;

  check('the city module loads', !!CY && !!CY.CITIES, 'AidCity missing');
  check('the metro fabric is online', !!CY.METRO,
        'city_metro.js did not attach — Oak Street / Canada strips are dark');

  /* every city Douglas named must actually be somewhere */
  const named = ['seattle', 'everett', 'vancouver', 'bellingham'];
  const allCities = new Set();
  for (const list of Object.values(CY.CITIES)) {
    for (const c of list) allCities.add(c.id);
  }
  for (const n of named) {
    check(`${n} has a downtown`, allCities.has(n), 'not in CITIES');
  }
  console.log(`  ${allCities.size} distinct downtowns across ` +
              `${Object.keys(CY.CITIES).length} stages`);

  /* the profiles must actually differ, or every city is the same city */
  const profiles = new Set();
  for (const list of Object.values(CY.CITIES)) {
    for (const c of list) {
      /* Foothills are mountain ridge lobes, not tower cities — peak is
       * metres of mountain (up to ~1000 m), not storeys. */
      if (c.kind === 'foothill') {
        check(`${c.id}: foothill peak`, c.peak > 50 && c.peak <= 1200,
              `${c.peak} m`);
        check(`${c.id}: foothill radius`, c.radius >= 800 && c.radius <= 5000,
              `${c.radius} m`);
        continue;
      }
      /* Alpine ridge wall (Church → Skyline → Shuksan → Baker): peak is
       * real summit elevation catalogue cue; draw uses relative relief. */
      if (c.kind === 'alpine_ridge') {
        check(`${c.id}: alpine peak`, c.peak > 500 && c.peak <= 4500,
              `${c.peak} m`);
        check(`${c.id}: alpine relief`, c.relief > 40 && c.relief <= 320,
              `${c.relief} m`);
        check(`${c.id}: alpine radius`, c.radius >= 1200 && c.radius <= 6000,
              `${c.radius} m`);
        check(`${c.id}: alpine offset`, Math.abs(c.offset || c.lat || 2000) >= 1200,
              `${c.offset || c.lat}`);
        continue;
      }
      profiles.add(c.profile);
      check(`${c.id}: has a peak height`, c.peak > 0 && c.peak <= 400,
            `${c.peak} m`);
      check(`${c.id}: has a core radius`, c.radius >= 400 && c.radius <= 4000,
            `${c.radius} m`);
      check(`${c.id}: says when it got its skyline`,
            c.builtBy >= 1900 && c.builtBy <= 2026, `${c.builtBy}`);
    }
  }
  console.log(`  profiles in use: ${[...profiles].join(', ')}`);
  check('cities do not all share one profile', profiles.size >= 3,
        `${profiles.size} — Seattle, Vancouver and Everett read the same`);

  /* THE ERA GATE IS THE POINT. A 1955 skyline must be materially shorter than
   * a 2025 one, or changing the decade does nothing to a city. */
  const sea = CY.CITIES.harborview_i5.find(c => c.id === 'seattle');
  let tall1955 = 0, tall2025 = 0;
  for (let d = 0; d < 20; d++) {
    const h = CY.heightAt(sea, d / 20, 0.9);
    if (CY.standingIn(sea, 1955, h, 0.5)) tall1955 = Math.max(tall1955, h);
    if (CY.standingIn(sea, 2025, h, 0.5)) tall2025 = Math.max(tall2025, h);
  }
  console.log(`  Seattle tallest standing: 1955 ${tall1955.toFixed(0)} m, ` +
              `2025 ${tall2025.toFixed(0)} m`);
  check('a 1950s skyline is much lower than a modern one',
        tall1955 < tall2025 * 0.55,
        `${tall1955.toFixed(0)} vs ${tall2025.toFixed(0)} m — the era gate ` +
        'is not doing anything');
  check('low-rise stands in every era', CY.standingIn(sea, 1950, 18, 0.5),
        'a city with no buildings at all before its towers arrived');

  /* the landmark archetypes: genuinely distinct models, era-dated */
  const kinds = new Set();
  for (const [city, marks] of Object.entries(CY.LANDMARKS)) {
    for (const L of marks) {
      kinds.add(L.kind);
      check(`${city}/${L.kind}: is dated`, L.since >= 1900 && L.since <= 2026,
            `since=${L.since}`);
    }
  }
  console.log(`  landmark archetypes: ${[...kinds].sort().join(', ')}`);
  check('there are many distinct landmark archetypes', kinds.size >= 8,
        `${kinds.size}`);
  for (const fn of ['pointTower', 'gothicTower', 'observationTower',
                    'assemblyHall', 'containerCrane', 'waterTower',
                    'grainElevator', 'dome', 'sphere']) {
    check(`${fn} is a real model`, typeof CY[fn] === 'function', 'missing');
  }

  /* ---- THE ROADSIDE, which is most of the driving ---------------------- */
  const rsKinds = Object.keys(CY.RS);
  console.log(`  roadside archetypes: ${rsKinds.sort().join(', ')}`);
  check('there is a roadside archetype set', rsKinds.length >= 10,
        `${rsKinds.length}`);
  /* the ones Douglas named by example must all exist */
  for (const k of ['espresso', 'fuel', 'fastfood', 'burger', 'produce_shed']) {
    check(`roadside archetype ${k} exists`, rsKinds.includes(k),
          'Douglas named this one specifically');
  }
  /* every strip must reference only archetypes that exist */
  let stripCount = 0;
  for (const [stage, strips] of Object.entries(CY.STRIPS)) {
    for (const s of strips) {
      stripCount++;
      check(`${stage}/${s.id}: window is ordered`, s.hi > s.lo,
            `${s.lo}..${s.hi}`);
      check(`${stage}/${s.id}: is era-gated`, s.since >= 1900, 'no since');
      for (const m of s.mix) {
        check(`${stage}/${s.id}: knows how to build "${m}"`,
              rsKinds.includes(m), 'unknown archetype');
      }
    }
  }
  console.log(`  ${stripCount} semi-urban strips across ` +
              `${Object.keys(CY.STRIPS).length} stages`);
  /* the two Douglas named must be there */
  check('Avon Avenue through Burlington is a strip',
        (CY.STRIPS.skagit_sr20 || []).some(s => s.id === 'avon'),
        'he named it specifically');
  check('the SR-20 stretch west of Sedro-Woolley is a strip',
        (CY.STRIPS.skagit_sr20 || []).some(s => s.id === 'sw_west'),
        'the tame stretch past United General');
  check('Lynden has its creamery',
        (CY.STRIPS.lynden_west || []).some(s => s.mix.includes('creamery')),
        'a dairy town built around nothing');

  /* ---- THE LAST MILE --------------------------------------------------- */
  const gsrcC = await readFile(join(ROOT, 'live', 'js', 'game.js'), 'utf8');
  const careBlock = (gsrcC.match(/var CARE = \{[\s\S]*?\};/) || [''])[0];
  const cares = [...careBlock.matchAll(/'([^']+)':\s*1/g)].map((m) => m[1]);
  const hospitals = Object.keys(CY.HOSPITALS);
  console.log(`  hospitals with a last mile: ${hospitals.length}`);
  /* EVERY place of care that is a hospital must have an approach -- this is
   * the check that would have caught "only St Joe's". */
  for (const c of cares) {
    if (c === 'GLACIER FIRE HALL' || c === 'GLACIER L.Z.') continue;  // not hospitals
    check(`${c} has a last mile into it`, hospitals.includes(c),
          'it would still end at a milepost in open ground');
  }
  /* THE APPROACH LENGTH DEPENDS ON THE KIND OF ARRIVAL, and this check used
   * to assume there was only one kind.
   *
   * `approachM >= 700` encoded "every hospital is reached down a last mile of
   * city street", which was true while every hospital was in a town. United
   * General is not: OSM puts its driveway meeting SR-20 at WSDOT MP 63.36,
   * out on the straight stretch between Sedro-Woolley and Burlington. Douglas:
   * "the final approach is sort of a simple turning off onto a driveway /
   * parking lot so it's not quite like the freeway offramp into stuff like
   * harborview or VGH."
   *
   * For that arrival a LONG approach is the defect, not the requirement — a
   * kilometre of 25 mph city street across open farmland is exactly what made
   * it read like Vancouver. So the bound now follows `form`. */
  for (const [name, h] of Object.entries(CY.HOSPITALS)) {
    if (h.form === 'driveway') {
      check(`${name}: the driveway approach is SHORT`,
            h.approachM >= 150 && h.approachM <= 600,
            `${h.approachM} m — a driveway arrival must not run a city ` +
            `last mile across open highway`);
      check(`${name}: the turn has a hand`,
            h.turnHand === 1 || h.turnHand === -1,
            'a driveway is entered by turning off; which way must be stated');
      check(`${name}: grows no avenues`, !h.avenues,
            'named avenues are city fabric and there is no city here');
    } else {
      check(`${name}: the approach is about a mile`,
            h.approachM >= 700 && h.approachM <= 2200, `${h.approachM} m`);
      check(`${name}: has a block spacing`, h.blocks >= 80 && h.blocks <= 200,
            `${h.blocks} m`);
    }
    check(`${name}: names the street`, !!h.street, 'no street');
  }
  check('the ambulance entrance is a real model',
        typeof CY.hospital === 'function' && /THE CANOPY/.test(csrc),
        'the run would still end at a caption');
  check('the street fabric is a real model',
        typeof CY.streetBlock === 'function' && typeof CY.parkedCars === 'function',
        'no kerbs, signals or parked cars');
  check('signals are era-correct in FORM',
        /span wire across/.test(csrc) && /mast arm out over the lanes/.test(csrc),
        'a 1955 street with a modern mast-arm signal');

  /* the approach must genuinely change the road, not merely dress it */
  check('the last mile narrows the carriageway IN THE SIM',
        /ac_set_roadway\(7\.0, 1\.2\)/.test(gsrcC),
        'the kerbs would be scenery and the rig would still drive a freeway');
  check('the last mile drops the posted limit',
        /approachLimit\(\) \|\|/.test(gsrcC),
        'a 25 mph street reading 60 because the stage is a freeway');
  check('the approach is cleared at the start of a leg',
        /G\.approach = null;/.test(gsrcC),
        'the second leg would start already inside a city street');

  /* geometry contract: city.js writes only into declared accumulators */
  const used = new Set([...csrc.matchAll(/\bB\.(\w+)\.box\(/g)].map(m => m[1]));
  for (const u of used) {
    check(`accumulator "${u}" is declared in MATERIALS`,
          CY.MATERIALS.includes(u),
          'the renderer would never create a mesh for it and it would vanish');
  }
  console.log(`  materials in use: ${[...used].sort().join(', ')}`);
}

/* ---- THE TRAFFIC ----------------------------------------------------------
 *
 * Douglas asked for three things here and they are checkable separately:
 * era-correct body CURVATURE (and, crucially, that curvature is not monotonic
 * with time), vehicle families beyond "car" with their own AI, and exotics
 * that are genuinely rare and genuinely decade-gated. */
console.log('\n[traffic] era body language, the families, and the rare ones');
{
  const win5 = { performance: { now: () => 0 } };
  globalThis.window = win5;
  const carsrc = await readFile(join(ROOT, 'live', 'js', 'cars.js'), 'utf8');
  // eslint-disable-next-line no-new-func
  new Function('window', carsrc)(win5);
  const CA = win5.AidCars;

  check('cars.js exposes its era body language', !!CA && !!CA.BODY_ERA,
        'AidCars.BODY_ERA missing');

  /* CURVATURE IS NOT MONOTONIC WITH TIME, and getting that wrong is the
   * commonest way to draw a period car badly. The 1970s were the flattest
   * decade there has ever been and the 1980s were sharp rather than round;
   * a straight ramp from blocky to curvy gets both backwards. */
  const round = (d) => CA.BODY_ERA[d].aero + CA.BODY_ERA[d].crown +
                       CA.BODY_ERA[d].tumble + CA.BODY_ERA[d].fender;
  const angular = (d) => CA.BODY_ERA[d].wedge + CA.BODY_ERA[d].chamfer;
  console.log('  roundness  ' + [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020]
    .map(d => `${d}:${round(d).toFixed(2)}`).join(' '));
  console.log('  angularity ' + [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020]
    .map(d => `${d}:${angular(d).toFixed(2)}`).join(' '));
  check('the 1970s are the flattest decade', round(1970) < round(1960) &&
        round(1970) < round(1980), `1970 ${round(1970).toFixed(2)}`);
  check('the 1980s are the most ANGULAR decade',
        angular(1980) >= Math.max(...[1950, 1960, 1970, 1990, 2000, 2010, 2020]
          .map(angular)), `1980 ${angular(1980).toFixed(2)}`);
  check('the 1990s are the most ROUND decade',
        round(1990) >= Math.max(...[1960, 1970, 1980, 2000, 2010].map(round)),
        `1990 ${round(1990).toFixed(2)}`);
  check('modern cars are curved AND creased',
        CA.BODY_ERA[2020].aero > 0.15 && CA.BODY_ERA[2020].crease > 0.15,
        'the "angled non-blocky" half is missing');
  check('fins are a fifties thing only',
        CA.BODY_ERA[1950].fins === 1 &&
        [1960, 1970, 1980, 1990, 2000, 2010, 2020].every(d => !CA.BODY_ERA[d].fins),
        'a fin in 1995');

  /* THE FAMILIES, and their AI */
  const ksrc = await readFile(join(ROOT, 'live', 'js', 'kernel.js'), 'utf8');
  const win6 = { performance: { now: () => 0 } };
  globalThis.window = win6;
  // eslint-disable-next-line no-new-func
  new Function('window', ksrc)(win6);
  const TW = win6.AidKernel.twin;
  const nKind = TW.ac_kind_count();
  console.log(`  ${nKind} silhouette families`);
  check('there are far more than the original six families', nKind >= 14,
        `${nKind}`);
  check('every family has a builder',
        Object.keys(CA.KIND).length === nKind,
        `${Object.keys(CA.KIND).length} in cars.js vs ${nKind} in the kernel`);
  /* the AI half: a family's pace has to differ, and in the right direction */
  const sp = (n) => TW.ac_kind_speed(CA.KIND[n]);
  console.log(`  pace: tractor ${sp('TRACTOR')} logtruck ${sp('LOGTRUCK')} ` +
              `car ${sp('CAR')} moto ${sp('MOTORCYCLE')} exotic ${sp('EXOTIC')}`);
  check('a farm tractor is much slower than a car', sp('TRACTOR') < 0.4,
        `${sp('TRACTOR')}`);
  check('a loaded log truck is slower than a car', sp('LOGTRUCK') < sp('CAR'),
        `${sp('LOGTRUCK')}`);
  check('a semi is slower than a car', sp('SEMI') < sp('CAR'), `${sp('SEMI')}`);
  check('a motorcycle is quicker than a car', sp('MOTORCYCLE') > sp('CAR'),
        `${sp('MOTORCYCLE')}`);
  check('an exotic is the quickest thing on the road',
        sp('EXOTIC') >= Math.max(...Object.keys(CA.KIND).map(sp)),
        `${sp('EXOTIC')}`);
  check('heavy vehicles do not overtake blind',
        /var heavy = \(k === K_SEMI/.test(ksrc) && /recklessCut = heavy \? 0\.02/.test(ksrc),
        'a loaded log truck crossing the centre line on a blind curve');

  /* THE RARE ONES */
  const forms = CA.EXOTIC_FORMS;
  console.log(`  exotic forms: ${forms.map(f => f.id).join(', ')}`);
  check('there are many exotic forms', forms.length >= 8, `${forms.length}`);
  for (const F of forms) {
    check(`exotic ${F.id}: has a real decade window`,
          F.from >= 1950 && F.to > F.from && F.to <= 2029,
          `${F.from}..${F.to}`);
    check(`exotic ${F.id}: is described`, !!F.text, 'no source description');
  }
  /* DECADE GATING is the whole ask: a mid-engine wedge in 1955 would be as
   * wrong as a fin in 1995. */
  const f55 = CA.exoticFormsFor(1955).map(f => f.id);
  const f85 = CA.exoticFormsFor(1985).map(f => f.id);
  const f25 = CA.exoticFormsFor(2025).map(f => f.id);
  console.log(`  1955: ${f55.join(', ')}`);
  console.log(`  1985: ${f85.join(', ')}`);
  console.log(`  2025: ${f25.join(', ')}`);
  check('no mid-engine wedge in 1955', !f55.includes('wedge_mid'),
        'a 1971 shape twenty years early');
  check('no 1950s roadster in 2025', !f25.includes('roadster'), 'anachronism');
  check('every decade offers at least one exotic form',
        [1955, 1965, 1975, 1985, 1995, 2005, 2015, 2025]
          .every(y => CA.exoticFormsFor(y).length > 0), 'a decade with none');
  /* and RARE means rare */
  const wm = ksrc.match(/var KIND_W = \[([\s\S]*?)\]/);
  const weights = wm ? wm[1].split(',').map(Number) : [];
  const exoticW = weights[CA.KIND.EXOTIC];
  console.log(`  exotic share: ${(exoticW * 100).toFixed(1)}%`);
  check('an exotic is statistically rare', exoticW > 0 && exoticW <= 0.03,
        `${(exoticW * 100).toFixed(1)}% — Douglas said "obviously they're not ` +
        'common statistically"');
  check('the family weights sum to one',
        Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 0.02,
        `sum ${weights.reduce((a, b) => a + b, 0).toFixed(3)}`);

  /* THE WIRING, which is where this class of feature usually dies */
  const rsrc3 = await readFile(join(ROOT, 'live', 'js', 'render3d.js'), 'utf8');
  check('the renderer uses the kernel KIND for the model',
        /syncCarKind/.test(rsrc3) && /ac_traffic_kind\(c\)/.test(rsrc3),
        'slot i would always get body i % 6 and the new families would never ' +
        'appear on the road at all');
}

/* ---- THE CAMEO -----------------------------------------------------------
 * Flagged critical by Douglas, and it is the one deliberate exception to the
 * archetype rule in the whole project -- his own car, his own plate, on the
 * road he grew up on. Checked because a memento that quietly stops appearing
 * is worse than one that was never built. */
console.log('\n[cameo] the Dasher');
{
  const win7 = { performance: { now: () => 0 } };
  globalThis.window = win7;
  const carsrc2 = await readFile(join(ROOT, 'live', 'js', 'cars.js'), 'utf8');
  // eslint-disable-next-line no-new-func
  new Function('window', carsrc2)(win7);
  const CA2 = win7.AidCars;
  const D = CA2.DASHER;

  check('the Dasher exists', !!D && typeof CA2.buildDasher === 'function',
        'missing');
  check('the plate is FFC-239', D.plate === 'FFC-239', String(D.plate));
  check('the plate is Washington', D.state === 'WASHINGTON', String(D.state));
  /* THIS USED TO PIN ONE HEX VALUE, and that was the wrong assertion.
   *
   * `D.paint === 0x4a3120` guarded a magic number, not a fact, so the moment
   * the colour was researched properly against Volkswagen's own 1977-78 chart
   * it failed for being CORRECTED rather than for being wrong. A harness that
   * fails when the thing it checks gets better is a harness that teaches
   * people to edit the harness, which is the opposite of the point.
   *
   * The claim Douglas actually made is "chocolate brown" -- a dark, warm,
   * red-cast brown -- so that is what is asserted: red above green above
   * blue, dark enough to read as chocolate rather than tan, and in the same
   * hue family as VW's documented Panama Brown L12A which the model records
   * as its anchor. Any colour satisfying all of that IS the car. */
  const R = (D.paint >> 16) & 255, Gc = (D.paint >> 8) & 255, B = D.paint & 255;
  const anchor = D.paintRef && D.paintRef.hex;
  check('it is chocolate brown',
        R > Gc && Gc > B && R >= 0x40 && R <= 0x80 && B < 0x40,
        '0x' + D.paint.toString(16) + ' is not a dark warm brown');
  check('the colour records the Volkswagen chart it came from',
        !!(anchor && D.paintRef.code && D.paintRef.name),
        'the shipped colour is Douglas\'s testimony; the VW code it was ' +
        'derived from must be recorded beside it, per the provenance rule');
  check('it shares the hue of the documented VW brown',
        !!anchor && ((anchor >> 16) & 255) > ((anchor >> 8) & 255) &&
        ((anchor >> 8) & 255) > (anchor & 255),
        'the anchor must itself be a warm brown or it is not an anchor');
  check('it runs in the seventies, eighties and nineties',
        JSON.stringify(D.eras) === JSON.stringify([1970, 1980, 1990]),
        JSON.stringify(D.eras));
  check('it carries plates FRONT and BACK',
        /var front = new T\.Mesh/.test(carsrc2) &&
        /var rear = new T\.Mesh/.test(carsrc2),
        'Washington has always required two plates');
  check('its headlights work',
        /userData\.lights/.test(carsrc2) && typeof CA2.setLights === 'function',
        'no lamps');

  const rate = (stage) => {
    let n = 0;
    for (let i = 0; i < 8000; i++) {
      if (CA2.dasherHere(stage, { decade: 1980 }, i, 7)) n++;
    }
    return n / 8000;
  };
  const home = rate('baker_stjoe');
  const sr9 = rate('nooksack_sr9');
  const sr20 = rate('skagit_sr20');
  const i5 = rate('harborview_i5');
  const van = rate('peacearch_vgh');
  console.log('  SR-542 ' + (home * 100).toFixed(1) + '%  SR-9 ' +
              (sr9 * 100).toFixed(1) + '%  SR-20 ' + (sr20 * 100).toFixed(1) +
              '%  I-5 ' + (i5 * 100).toFixed(1) + '%  PeaceArch-VGH ' +
              (van * 100).toFixed(1) + '%');
  check('it is on SR-542 most often', home > sr9 && home > i5 && home > van,
        'the mountain is the home road');
  /* Douglas asked for SR-9 and SR-20 at 40% of the SR-542 rate */
  const ratio9 = sr9 / home, ratio20 = sr20 / home;
  check('SR-9 runs at about 40% of the SR-542 rate',
        ratio9 > 0.28 && ratio9 < 0.55, (ratio9 * 100).toFixed(0) + '%');
  check('SR-20 runs at about 40% of the SR-542 rate',
        ratio20 > 0.28 && ratio20 < 0.55, (ratio20 * 100).toFixed(0) + '%');
  check('it is rarer on the freeway than at home', i5 > 0 && i5 < home,
        (i5 * 100).toFixed(1) + '%');
  check('it made the Vancouver trips', van > 0, 'never went');
  check('it is not there in the wrong decade',
        !CA2.dasherHere('baker_stjoe', { decade: 2020 }, 3, 7) &&
        !CA2.dasherHere('baker_stjoe', { decade: 1950 }, 3, 7),
        'a 1970s car in 1955');
  check('the same seed always puts it in the same place',
        CA2.dasherHere('baker_stjoe', { decade: 1980 }, 3, 7) ===
        CA2.dasherHere('baker_stjoe', { decade: 1980 }, 3, 7),
        'a memento, not a lottery');
}

/* ---- PEDESTRIAN CROSSINGS -------------------------------------------------
 *
 * Douglas: "only where they really really are in real life." That is a
 * checkable claim, and this is the check: every crossing the game draws must
 * be traceable to the OSM pull, and nothing may be invented. */
console.log('\n[crossings] mapped data only, and era-gated by device');
{
  const { readdir } = await import('node:fs/promises');
  const files = (await readdir(join(ROOT, 'live', 'data')))
    .filter(f => f.startsWith('crossings_') && f.endsWith('.json'));
  check('crossing data was built for several stages', files.length >= 4,
        files.length + ' stages have crossing data');

  let total = 0;
  const allKinds = {};
  for (const f of files) {
    const d = JSON.parse(await readFile(join(ROOT, 'live', 'data', f), 'utf8'));
    total += d.count;
    for (const [k, v] of Object.entries(d.kinds || {})) {
      allKinds[k] = (allKinds[k] || 0) + v;
    }
    check(f + ': cites its source', /OpenStreetMap/.test(d.source || ''),
          'unsourced geodata');
    check(f + ': says it invents nothing',
          /Nothing here is inferred/.test(d.note || ''),
          'the honesty note is the point of the file');
    let offBad = 0, kindBad = 0;
    for (const c of d.crossings) {
      if (c.off > 30) offBad++;
      if (!['marked', 'signal', 'rrfb', 'hawk'].includes(c.kind)) kindBad++;
    }
    check(f + ': every crossing is on the road', offBad === 0,
          offBad + ' further than 30 m off the centreline');
    check(f + ': every crossing has a known kind', kindBad === 0,
          kindBad + ' unknown');
    check(f + ': no unmarked crossings are drawn',
          !d.crossings.some(c => c.kind === 'unmarked'),
          'an unmarked crossing IS nothing');
  }
  console.log('  ' + total + ' crossings across ' + files.length +
              ' stages: ' + JSON.stringify(allKinds));
  check('there are real crossings to draw', total >= 40, String(total));

  /* THE ERA GATE. The rapid-flash beacon did not exist before 2008 and a
   * countdown head is a 2000s object; drawing either in 1955 would be the
   * anachronism this whole system exists to avoid. */
  const csrc2 = await readFile(join(ROOT, 'live', 'js', 'city.js'), 'utf8');
  check('the crossing builder is era-aware',
        /function crossing\(B, x, z, halfW, spec, year, isBC\)/.test(csrc2),
        'no year passed, so no gating possible');
  check('high-visibility markings are a 1990s change',
        /var ladder = year >= 1995/.test(csrc2),
        'two parallel lines were the standard before that');
  check('countdown heads are a 2000s change',
        /year >= 2005 \? 0\.62 : 0\.44/.test(csrc2), 'missing');
  check('span-wire signals give way to mast arms around 1960',
        /if \(year >= 1960\)/.test(csrc2), 'missing');
  check('the BC half-signal exists and is BC only',
        /THE BC HALF-SIGNAL/.test(csrc2) &&
        /isBC && kind === 'signal'/.test(csrc2),
        'a genuinely British Columbian device');
  check('the RRFB is drawn post-mounted below the sign',
        /THE RRFB/.test(csrc2), 'missing');

  const bsrc = await readFile(join(ROOT, 'tools', 'geo', 'build_crossings.py'),
                              'utf8');
  check('the RRFB is dated 2008', /"rrfb": 2008/.test(bsrc), 'wrong date');
  check('the HAWK is dated 2009', /"hawk": 2009/.test(bsrc), 'wrong date');
  check('unmarked crossings are dropped at BUILD time',
        /kind"\) == "unmarked"/.test(bsrc),
        'they would reach the renderer and be filtered twice');
  check('the crossing build invents nothing',
        /INVENTS NOTHING/.test(bsrc), 'the constraint is the specification');

  check('a stage with no crossing data draws none rather than throwing',
        /CROSS\[stage\] = \(j && j\.crossings\) \|\| \[\]/.test(csrc2),
        'an unsurveyed corridor would take the game down');
}

/* ---- TIME OF DAY, LAMPS AND FLARES ---------------------------------------
 *
 * The game had NO time of day until v3.20: 'night' was faked from the month,
 * so an October run was "night" at noon. Everything here depends on that one
 * number being real, which makes it worth measuring rather than asserting. */
console.log('\n[daylight] the sun, the lamps and the flares');
{
  const win8 = { performance: { now: () => 0 } };
  globalThis.window = win8;
  const dsrc = await readFile(join(ROOT, 'live', 'js', 'daylight.js'), 'utf8');
  // eslint-disable-next-line no-new-func
  new Function('window', dsrc)(win8);
  const DL = win8.AidDaylight;

  check('the daylight module loads', !!DL && !!DL.levelFor, 'missing');

  /* AT 48.9 NORTH the swing across the year is enormous, and it is part of
   * the setting: a December call is dark by half past four. */
  const jun = DL.sunTimes(6), dec = DL.sunTimes(12);
  console.log('  June  rise ' + jun.rise.toFixed(1) + ' set ' + jun.set.toFixed(1) +
              '  (' + jun.length.toFixed(1) + ' h)');
  console.log('  Dec   rise ' + dec.rise.toFixed(1) + ' set ' + dec.set.toFixed(1) +
              '  (' + dec.length.toFixed(1) + ' h)');
  check('midsummer is a very long day at this latitude',
        jun.length > 15.5 && jun.length < 17,
        jun.length.toFixed(1) + ' h');
  check('midwinter is a very short one',
        dec.length > 7.5 && dec.length < 9, dec.length.toFixed(1) + ' h');
  check('the year swings by more than six hours',
        jun.length - dec.length > 6.5,
        (jun.length - dec.length).toFixed(1) + ' h');

  /* the level itself */
  check('noon in July is full daylight', DL.levelFor(12, 7) > 0.99,
        String(DL.levelFor(12, 7)));
  check('two in the morning is full dark', DL.levelFor(2, 7) === 0,
        String(DL.levelFor(2, 7)));
  check('December at 17:00 is dark', DL.levelFor(17, 12) < 0.3,
        String(DL.levelFor(17, 12).toFixed(2)));
  check('June at 21:00 still has light', DL.levelFor(21, 6) > 0.3,
        String(DL.levelFor(21, 6).toFixed(2)));
  check('the level is monotonic through a morning',
        DL.levelFor(5, 7) <= DL.levelFor(7, 7) &&
        DL.levelFor(7, 7) <= DL.levelFor(10, 7), 'not monotonic');

  const phases = new Set();
  for (let h = 0; h < 24; h++) phases.add(DL.phaseName(h, 7));
  console.log('  July phases: ' + [...phases].join(', '));
  check('there is a dead of night', phases.has('DEAD OF NIGHT'), 'missing');
  check('there is a dusk and a dawn',
        phases.has('DUSK') && phases.has('DAWN'), 'missing');

  /* ---- LAMPS, and the fog rule that is the whole point --------------- */
  const clearNight = DL.lamps(0, { kind: 'clear', intensity: 0, fog: 0 });
  const foggyDay = DL.lamps(1, { kind: 'fog', intensity: 0.2, fog: 0.8 });
  const clearDay = DL.lamps(1, { kind: 'clear', intensity: 0, fog: 0 });
  check('lamps are off on a clear day', !clearDay.on, 'lit at noon');
  check('lamps are on at night', clearNight.on, 'dark and unlit');
  check('lamps come on IN FOG at midday', foggyDay.on,
        'a vehicle in fog runs its lights at noon');
  check('high beam is available in clear dark', clearNight.high, 'missing');
  check('HIGH BEAM IS SUPPRESSED IN FOG', !foggyDay.high,
        'the light comes straight back at you — this is a real rule');
  check('the visible BEAM needs something to scatter off',
        foggyDay.beam > clearNight.beam,
        'in clear air you see the lamp, not the shaft: ' +
        'fog ' + foggyDay.beam.toFixed(2) + ' vs clear ' +
        clearNight.beam.toFixed(2));
  check('fog lamps are for fog, not for darkness',
        foggyDay.fogLamp && !clearNight.fogLamp, 'wrong trigger');

  /* ---- FLARES ------------------------------------------------------- */
  const fClear = DL.flare(0, { kind: 'clear', intensity: 0, fog: 0 });
  const fFog = DL.flare(0, { kind: 'fog', intensity: 0.2, fog: 0.85 });
  const fRain = DL.flare(0, { kind: 'rain', intensity: 0.8, fog: 0.1 });
  console.log('  flare clear: halo ' + fClear.halo.toFixed(2) +
              ' reach ' + fClear.reach.toFixed(2) +
              ' | fog: halo ' + fFog.halo.toFixed(2) +
              ' reach ' + fFog.reach.toFixed(2));
  check('THE HALO GROWS IN FOG', fFog.halo > fClear.halo * 1.5,
        'the halo is the fog being lit');
  check('and the REACH collapses in the same fog', fFog.reach < fClear.reach * 0.5,
        'that inversion is what makes a flare in fog read correctly');
  check('a wet road stretches the pool', fRain.pool > fClear.pool,
        'rain makes tarmac specular');
  check('a flare is stronger in the dark than at noon',
        DL.flare(0, {}).core > DL.flare(1, {}).core, 'no light dependence');

  /* the wiring, which is where this class of feature dies */
  const rsrc4 = await readFile(join(ROOT, 'live', 'js', 'render3d.js'), 'utf8');
  const carsrc4 = await readFile(join(ROOT, 'live', 'js', 'cars.js'), 'utf8');
  const flsrc = await readFile(join(ROOT, 'live', 'js', 'flares.js'), 'utf8');
  check('the renderer computes a light level each frame',
        /AidDaylight\.levelFor\(hr, mo\)/.test(rsrc4), 'nothing would dim');
  check('the sun follows the real elevation',
        /AidDaylight\.elevation\(hr, mo\)/.test(rsrc4), 'a fixed sun');
  check('every vehicle can carry lamps',
        /function fitLamps/.test(carsrc4), 'only the cameo would light up');
  check('the rig lights up too', /THE RIG'S OWN LAMPS/.test(rsrc4), 'missing');
  check('lamp state comes from ONE model',
        /D\.lamps\(level, wx\)/.test(carsrc4),
        'two lamp rules would drift apart');
  check('flares take a continuous darkness, not a boolean',
        /Flares\.prototype\.update = function \(dt, camPos, night, lit\)/
          .test(flsrc), 'still a month-derived boolean');
  check('a motorcycle shows ONE lamp',
        /single: true/.test(carsrc4), 'how you identify one at night');
}

console.log('\n[events] somebody else\'s call');
{
  const gsrc4 = await readFile(join(ROOT, 'live', 'js', 'game.js'), 'utf8');
  const carsrc5 = await readFile(join(ROOT, 'live', 'js', 'cars.js'), 'utf8');
  check('there are unrelated events', /function armEvent/.test(gsrc4), 'missing');
  /* v5.12 — side-road diversions OFF (restores v5.01 free driving) */
  check('side-road diversions are disabled by default',
        /SIDE_ROADS_ENABLED = false/.test(gsrc4),
        'would still yank the player onto county roads at GO');
  check('gamepad confirm is edge-triggered',
        /padConfirmHeld/.test(await readFile(join(ROOT, 'live', 'js', 'input.js'), 'utf8')),
        'holding A would still re-fire confirm every frame');
  check('redispatch waits until real mid-leg',
        /f < 0\.45 \|\| f > 0\.75/.test(gsrc4) &&
        /elapsed \|\| 0\) < 45/.test(gsrc4),
        'dispatch would still re-route in the opening stretch');
  /* v6.94: a pursuit is no longer only ever an overtake. Douglas asked for
   * ONCOMING pursuits on two-lane roads, so the contract is now about WHERE
   * each kind is allowed, not that one kind is the only kind. */
  check('a pursuit can overtake from behind',
        /s: onc \? \(G\.distance \+ G\.dir \* 700\) : \(G\.distance - G\.dir \* 320\)/
          .test(gsrc4),
        'the overtaking pursuit must still start behind you');
  check('an oncoming pursuit is UNDIVIDED-ROAD ONLY',
        /var onc = !divided &&/.test(gsrc4),
        'a wrong-way car in the player half of a freeway is exactly what ' +
        'the uniform-half rule exists to prevent');
  check('the oncoming pursuit sits in the opposing lane',
        /lat: onc \? 3\.0 : -3\.0/.test(gsrc4),
        'it must not close on us inside our own lane');
  check('each pursuit kind gets its own warning',
        /PURSUIT ONCOMING - GET RIGHT/.test(gsrc4) &&
        /PURSUIT PASSING - HOLD YOUR LANE/.test(gsrc4),
        'you hold your lane for an overtake and get right for a closing one');
  check('another agency runs its own aid call',
        /kind: 'incident'/.test(gsrc4), 'missing');
  /* Douglas: US patrol stops Canadian semis on SR-9 south of Prairie Rd
   * for bypassing freeway weigh stations — same "not your call" class. */
  check('SR-9 has a weigh-bypass traffic stop',
        /kind: 'weigh_stop'/.test(gsrc4) && /prairie_rd_sr9/.test(gsrc4),
        'the Prairie Rd CV stop is missing');
  check('the weigh-bypass stop is era-gated',
        /since: 1965/.test(gsrc4) && /armWeighBypassStop/.test(gsrc4),
        'would fire in 1955 before the I-5 scale network reads as a pattern');
  check('the renderer draws a semi and a patrol car for the stop',
        /weigh_stop/.test(await readFile(join(ROOT, 'live', 'js', 'render3d.js'), 'utf8')),
        'event would arm and never appear');
  check('there is a patrol car and a pumper',
        /function buildPolice/.test(carsrc5) &&
        /function buildFireEngine/.test(carsrc5), 'missing');
  check('the light bar is era-correct in FORM',
        /a single rotating beacon on the roof/.test(carsrc5) &&
        /low-profile LED bar/.test(carsrc5), 'one bar for every decade');
  check('a rotating beacon sweeps rather than flashes',
        /a ROTATING beacon: a smooth sweep, not a flash/.test(carsrc5),
        'a 1955 beacon strobing like an LED bar');

  /* POLICE TOP SPEED BY DECADE, which Douglas asked for explicitly */
  const win9 = { performance: { now: () => 0 } };
  globalThis.window = win9;
  win9.AidSfx = { menu() {}, confirm() {}, silence() {}, crash() {},
                  checkpoint() {}, squelch() {} };
  win9.AidUI = { onPhase() {} };
  win9.AidKernel = { api: { ac_mix: (x) => (x >>> 0) || 1 } };
  // eslint-disable-next-line no-new-func
  new Function('window', gsrc4)(win9);
  const GM = win9.AidGame;
  const mph = (d) => GM.pursuitTopMps(d) / 0.44704;
  console.log('  pursuit top speed: ' +
              [1950, 1970, 1990, 2010, 2020]
                .map(d => d + ':' + mph(d).toFixed(0)).join(' '));
  check('a modern patrol car will do about 150', mph(2010) > 145 && mph(2010) < 160,
        mph(2010).toFixed(0) + ' mph');
  check('a 1950s cruiser will NOT', mph(1950) < 110, mph(1950).toFixed(0) + ' mph');
  check('the seventies are slower than the sixties', mph(1970) < mph(1960),
        'emissions strangled them and it shows');
  check('every decade is faster than ordinary traffic', mph(1950) > 90,
        mph(1950).toFixed(0) + ' mph');
}

/* ---- A NAMED BRIDGE MUST LAND ON A REAL DECK ----------------------------
 *
 * Douglas: "look for similar omissions like the nugent's bridge."
 *
 * The audit that came out of that found something better than another missing
 * bridge: it found bridges that are NAMED IN THE TABLE AND CAN NEVER FIRE.
 *
 * `CROSSINGS` entries are matched against the decks the track builder actually
 * flagged. An entry whose milepost lands nowhere near a deck is not a bridge --
 * it is a comment that looks like data. It costs nothing at runtime and it
 * silently misleads: the table says PORT MANN BRIDGE is handled, and the player
 * drives over an anonymous viaduct.
 *
 * Port Mann was exactly that. Typed at MP 71.36 with a 4.0 mile tolerance while
 * its measured 1,820 m deck sits at MP 66.38 -- adrift by about a mile, so the
 * longest structure in the game fell through to the generic length rule. The
 * cause is a category error: the tolerance was compared against the deck's
 * MIDPOINT, but a typed milepost usually names a point on the APPROACH, and a
 * 1.8 km crossing's centre is half a mile from either end.
 *
 * Fixed by widening the window by half the deck's own length. This counts what
 * is left, so the number can only shrink -- the same discipline as the borrow
 * census in harness_missions. */
console.log('\n[bridges] every named crossing lands on a measured deck');
{
  const bsrc = await readFile(join(ROOT, 'live', 'js', 'bridges.js'), 'utf8');
  const MIb = 1609.344;
  /* the milepost scales these stages actually use */
  /* THE UNIT IS PART OF THE SCALE, and leaving it out is how this check
   * invented four bridges that were never broken.
   *
   * The BC stages are numbered in KILOMETRES -- BC MOTI counts Highway 99 in km
   * from the border -- and the first version of this audit divided every stage
   * by 1609 as though it were miles. Oak Street's deck sits at km 106.82
   * against a typed 105.92 and matched perfectly; the audit reported it 39
   * MILES adrift, and on the strength of that I moved Port Mann, which had
   * also been fine. A measurement is only as good as its units. */
  const BSCALE = {
    baker_stjoe: [56.79, -1, 1609.344], nooksack_sr9: [79.4, -1, 1609.344],
    skagit_sr20: [65.07, -1, 1609.344], harborview_i5: [255.0, -1, 1609.344],
    peacearch_vgh: [0, 1, 1000], fraser_vgh: [0, 1, 1000],
    lynden_vgh: [0, 1, 1000]
  };
  /* and peacearch_vgh carries a SPAN -- its 84 km of track is mapped onto the
   * real 50 km of BC-99, so a deck's milepost is a fraction of the span, not a
   * distance along the polyline */
  const BSPAN = { peacearch_vgh: 50.0 };
  const cm = bsrc.match(/var CROSSINGS = \{([\s\S]*?)\n  \};/);
  let orphans = 0, checked = 0;
  const detail = [];

  if (cm) {
    for (const stg of cm[1].matchAll(/(\w+): \[([\s\S]*?)\n    \]/g)) {
      const sid = stg[1];
      const sc = BSCALE[sid];
      if (!sc) continue;
      let tj;
      try {
        tj = JSON.parse(await readFile(
          join(ROOT, 'live', 'data', `track_${sid}.json`), 'utf8'));
      } catch { continue; }
      const bits = tj.bridge || [];
      const step = tj.lengthM / (tj.count - 1);
      /* every contiguous run of bridge flags is one deck */
      const decks = [];
      let run = null;
      for (let i = 0; i < bits.length; i++) {
        if (bits[i]) { if (run === null) run = i; }
        else if (run !== null) { decks.push([run, i - 1]); run = null; }
      }
      if (run !== null) decks.push([run, bits.length - 1]);
      const per = sc[2];
      const span = BSPAN[sid];
      const dm = decks.map(([a, z]) => {
        const mid = Math.floor((a + z) / 2);
        const mp = span
          ? sc[0] + sc[1] * span * ((mid * step) / tj.lengthM)
          : sc[0] + sc[1] * (mid * step / per);
        return { mp: mp, len: (z - a + 1) * step };
      });

      for (const e of stg[2].matchAll(
          /mp: ([\d.]+), tol: ([\d.]+), type: '(\w+)'[^}]*?name: '([^']+)'/g)) {
        checked++;
        const emp = Number(e[1]), tol = Number(e[2]), nm = e[4];
        const hit = dm.some(
          (d) => Math.abs(d.mp - emp) <= tol + (d.len / per) * 0.5);
        if (!hit) {
          orphans++;
          const near = dm.reduce((b, d) =>
            (!b || Math.abs(d.mp - emp) < Math.abs(b.mp - emp)) ? d : b, null);
          detail.push(`${sid} "${nm}" typed MP ${emp} — nearest deck ` +
                      (near ? `MP ${near.mp.toFixed(2)} (${near.len | 0} m), ` +
                              `${Math.abs(near.mp - emp).toFixed(1)} ${per > 1500 ? 'mi' : 'km'} away`
                            : 'none on this track'));
        }
      }
    }
  }

  check('the crossings table was parsed', checked > 10,
        `only ${checked} named crossings found`);
  console.log(`  ${checked} named crossings, ${orphans} landing on no deck`);
  for (const d of detail) console.log(`    - ${d}`);

  /* TWO is the real debt, and both are genuine: a Nooksack entry on SR-542 and
   * one on SR-9, each typed a few miles from the deck it means. The other five
   * this check first reported were an artefact of its own units bug -- see
   * BSCALE above -- and three of those were "fixed" before the bug was found,
   * which is the expensive way to learn to check a measurement before acting
   * on it. They are listed above every run so they cannot be forgotten. */
  check('no NEW orphaned bridge names have been added', orphans <= 2,
        `${orphans} named crossings match no deck, was 2 — a named bridge ` +
        `that never fires is a comment pretending to be data`);
}

console.log('\n' + '='.repeat(60));
/* ---- THE 16x ENRICHMENT: COUNT WHAT REACHES THE ROAD (v6.97) ------------
 *
 * Douglas asked for 16:1 more vehicle, tree, plant and grass variety "and
 * make full proper use of them so they actually appear in the game".
 *
 * The second clause is the one that fails silently, and this project has the
 * scar tissue to prove it: PLATE_RANGE sat declared and unread for versions,
 * the pole plates drew the wrong number for longer, the lyrics pane needed an
 * explicit font load or every plate rendered in the fallback face. A library
 * that does not reach the road is the same bug at larger scale.
 *
 * So the measure of this work is DECLARED vs REACHABLE, not declared alone.
 * A variant is reachable when some species that owns it can actually be
 * selected -- i.e. it is inside that species' own model count. Anything
 * beyond it is authored and unreachable, which is exactly the failure mode
 * worth failing the build over. */
{
  const tsrc = await readFile(join(ROOT, 'live', 'js', 'trees.js'), 'utf8');
  const decl = [...tsrc.matchAll(/models: (\d+)/g)].map((m) => Number(m[1]));
  const species = [...tsrc.matchAll(/\{ id: '([a-z_]+)', name:/g)].length;
  const total = decl.reduce((a, b) => a + b, 0);
  check('the species table still parses', species >= 25 && decl.length >= 25,
        `species ${species}, model decls ${decl.length}`);
  check('every species declares at least one variant',
        decl.every((n) => n >= 1), 'a species with 0 models can never appear');
  check('the variant loop actually walks the declared count',
        /for \(var v = 0; v < sp\.models; v\+\+\)/.test(tsrc),
        'variants are declared but never built -- the classic failure');
  check('each variant gets its own foliage tile seed',
        /foliageTile\(\s*0xffffff,[\s\S]{0,80}v\)/.test(tsrc),
        'variants sharing one tile look identical however many are declared');
  /* the tranche itself: this is the number Douglas is buying */
  check('tree variety is above the pre-enrichment baseline of 77',
        total >= 200, `only ${total} variants declared`);
  console.log(`  [enrichment] trees: ${species} species, ${total} variants ` +
              `(mean ${(total / decl.length).toFixed(1)}/species)`);
}

console.log(`PASS ${pass}   FAIL ${fail}`);
if (failures.length) {
  console.log('\nfailures:');
  for (const f of failures) console.log('  - ' + f);
}
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
