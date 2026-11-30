/* harness_wildlife.mjs — the animals on the mountain, proven.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas named the ground: "have lots of wildlife like bears, cougars, deer,
 * coyotes, put all that up there" on Hannegan Pass Road, and "there should
 * anyways be these creatures a fair amount even above milepost 35 up to ski
 * area on SR 542 too" — and then, the part that has teeth, "let collision with
 * these animals mess up the patient."
 *
 * Every one of those is a claim about PROPORTION, PLACE or CONSEQUENCE, and
 * all three are testable without a browser.
 *
 * What this file is really guarding, though, is the group composition, because
 * that is where a wildlife generator stops being animals and becomes a random
 * number in a costume:
 *
 *   A BEAR DOES NOT CROSS THE ROAD WITH TWO DEER AND A COYOTE.
 *   A SOW DOES NOT CROSS AHEAD OF HER OWN CUBS.
 *   A COUGAR IS NEVER IN COMPANY.
 *   A CUB IS NEVER ALONE, AND NEITHER IS A FAWN.
 *
 * The second of those was a real defect found by this harness at 2818 sampled
 * sow groups: her lead was drawn from 1.1–2.5 s while a cub's was 0–1.5 s, the
 * ranges overlapped, and about one sow in sixteen walked out in front of her
 * own litter. Nothing in the source looked wrong. That is the whole argument
 * for writing the assertion in the same sitting as the feature.
 *
 * And the last block asserts the thing Douglas actually asked for: that the
 * severity handed to ac_impact scales with what the animal WEIGHS, so hitting
 * a black bear costs the patient roughly twice what a doe costs and a coyote
 * costs a fraction — rather than every animal being one generic "strike".
 *
 *   node tools/harness_wildlife.mjs
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

/* deer.js is pure data and arithmetic until build() is called. */
const THREE = {
  Group: class { constructor() { this.children = []; this.userData = {}; }
                 add(o) { this.children.push(o); } },
  Mesh: class { constructor() { this.userData = {}; this.position = mkVec();
                                this.rotation = mkVec(); } },
  BoxGeometry: class {},
  MeshLambertMaterial: class {}
};
function mkVec() {
  const v = { x: 0, y: 0, z: 0 };
  v.set = (x, y, z) => { v.x = x; v.y = y; v.z = z; return v; };
  return v;
}
const win = { THREE };
for (const f of ['deer.js']) {
  const src = await readFile(join(ROOT, 'live', 'js', f), 'utf8');
  new Function('window', src)(win);
}
const D = win.AidDeer;
D.init(THREE);

let pass = 0, fail = 0;
const failures = [];
function check(what, ok, why) {
  if (ok) { pass++; console.log(`  ok   ${what}`); }
  else { fail++; failures.push(`${what} — ${why}`); console.log(`  FAIL ${what}\n       ${why}`); }
}
const fam = (id) => D.kindById(id).family || 'cervid';

/* Walk a stage's buckets over many seeds and count what comes out. */
function census(stage, mpLo, mpHi, seeds = 60, buckets = 400) {
  const c = Object.create(null);
  const groups = [];
  let animals = 0;
  for (let s = 1; s <= seeds; s++) {
    for (let b = 0; b < buckets; b++) {
      const mp = mpLo + (mpHi - mpLo) * ((b * 37) % buckets) / buckets;
      const X = D.crossingAt(stage, s, b, mp, 7);
      if (!X) continue;
      groups.push(X);
      for (const m of X.members) { c[m.kind] = (c[m.kind] || 0) + 1; animals++; }
    }
  }
  return { c, groups, animals };
}
const shareOf = (r, ids) =>
  ids.reduce((t, i) => t + (r.c[i] || 0), 0) / Math.max(1, r.animals);

const BEARS = ['bear', 'sow', 'cub', 'cinnamon'];

console.log('\n=== 1. THE VALLEY IS STILL ONLY DEER =========================');
/* The whole point of the additive pool table is that every stage that existed
 * before it means exactly what it meant. If a bear ever turns up on the Sedro
 * flats or below Glacier, this table has been widened by accident. */
for (const [stage, lo, hi] of [
  ['baker_stjoe', 19, 34], ['nooksack_sr9', 59, 79],
  ['skagit_sr20', 36, 64], ['fraser_vgh', 2, 58],
  ['harborview_i5', 241, 251]
]) {
  const r = census(stage, lo, hi, 40);
  const wild = shareOf(r, BEARS.concat(['cougar', 'bobcat', 'coyote']));
  check(`${stage} MP ${lo}-${hi} is deer only`, r.animals > 100 && wild === 0,
        `${(wild * 100).toFixed(1)}% non-cervid in ${r.animals} animals`);
}

console.log('\n=== 2. ABOVE MP 35 ON SR-542 CARRIES THE FULL FAUNA ==========');
const hi542 = census('baker_stjoe', 36, 51, 60);
const lo542 = census('baker_stjoe', 19, 34, 60);
check('the mountain band produces animals at all', hi542.animals > 500,
      `only ${hi542.animals}`);
check('bears are present above MP 35',
      shareOf(hi542, BEARS) > 0.03,
      `bear family only ${(shareOf(hi542, BEARS) * 100).toFixed(1)}%`);
check('coyotes are present above MP 35',
      shareOf(hi542, ['coyote']) > 0.05,
      `coyote only ${(shareOf(hi542, ['coyote']) * 100).toFixed(1)}%`);
check('deer are still the commonest animal above MP 35',
      shareOf(hi542, ['doe', 'yearling', 'fawn', 'buck', 'muley']) > 0.6,
      'the mountain should still read as deer country, not a zoo');
check('a cougar is nearly never seen',
      shareOf(hi542, ['cougar']) > 0 && shareOf(hi542, ['cougar']) < 0.02,
      `cougar ${(shareOf(hi542, ['cougar']) * 100).toFixed(2)}% — the animal ` +
      `is genuinely present and genuinely almost never seen; both must hold`);
check('the cinnamon phase is rarer than the black one west of the crest',
      (hi542.c.cinnamon || 0) < (hi542.c.bear || 0) * 0.25,
      'coastal black bears are black; brown is the event');
check('the mountain band is busier than the valley band',
      hi542.groups.length > lo542.groups.length,
      `${hi542.groups.length} vs ${lo542.groups.length} crossings`);

console.log('\n=== 3. HANNEGAN IS BEAR COUNTRY =============================');
const han = census('hannegan_rd', 0.2, 5.6, 40);
check('Hannegan produces crossings', han.animals > 1000, `only ${han.animals}`);
check('Hannegan is the densest road in the game',
      han.groups.length / 40 > hi542.groups.length / 60,
      'five miles of one-lane forest road with no through traffic should be ' +
      'the wildest place on the map');
check('bears are ordinary on Hannegan, not an event',
      shareOf(han, BEARS) > 0.25,
      `bear family ${(shareOf(han, BEARS) * 100).toFixed(1)}% — Douglas asked ` +
      `for lots of them up there`);
check('deer are the minority on Hannegan',
      shareOf(han, ['doe', 'yearling', 'fawn', 'buck', 'muley']) < 0.5,
      'the proportions invert on the spur; that is the point of the pool');
check('all four families Douglas named appear on Hannegan',
      (han.c.doe || 0) > 0 && shareOf(han, BEARS) > 0 &&
      (han.c.cougar || 0) > 0 && (han.c.coyote || 0) > 0,
      'bears, cougars, deer, coyotes — the literal ask');
check('Church Mountain Road shares the wilderness pool',
      shareOf(census('church_mtn_rd', 0.2, 4.6, 40), BEARS) > 0.2,
      'the other high FS spur is the same country');

console.log('\n=== 4. A GROUP IS ANIMALS, NOT A DICE ROLL ==================');
let mixed = 0, sows = 0, sowBad = 0, cats = 0, catsInCompany = 0;
let orphanCub = 0, orphanFawn = 0, boarInCompany = 0, sampled = 0;
for (let s = 1; s <= 500; s++) {
  for (let b = 0; b < 160; b++) {
    for (const [stage, mp] of [['hannegan_rd', 2.5], ['baker_stjoe', 44]]) {
      const X = D.crossingAt(stage, s, b, mp, 7);
      if (!X) continue;
      sampled++;
      const ids = X.members.map((m) => m.kind);
      if (new Set(ids.map(fam)).size > 1) mixed++;

      if (ids.includes('sow')) {
        sows++;
        const cubs = ids.filter((i) => i === 'cub').length;
        const sow = X.members.find((m) => m.kind === 'sow');
        /* she is LAST: nothing in the group starts after her */
        const last = X.members.every((m) => m === sow || m.lead < sow.lead);
        if (cubs < 1 || cubs > 3 || !last) sowBad++;
      }
      if (ids.includes('cub') && !ids.includes('sow')) orphanCub++;
      if (ids.includes('fawn') &&
          !ids.some((i) => i === 'doe' || i === 'yearling')) orphanFawn++;
      if (ids.includes('cougar') || ids.includes('bobcat')) {
        cats++;
        if (X.members.length > 1) catsInCompany++;
      }
      if ((ids.includes('bear') || ids.includes('cinnamon')) &&
          X.members.length > 1) boarInCompany++;
    }
  }
}
console.log(`  sampled ${sampled} crossings`);
check('no group mixes two families', mixed === 0,
      `${mixed} groups contained more than one family — a bear does not ` +
      `cross the road with two deer and a coyote`);
check('a sow always crosses behind her cubs, 1-3 of them',
      sows > 200 && sowBad === 0,
      `${sowBad} violations in ${sows} sow groups`);
check('a cub is never alone', orphanCub === 0, `${orphanCub} orphaned cubs`);
check('a fawn is never alone', orphanFawn === 0, `${orphanFawn} orphaned fawns`);
check('a cat is never in company', cats > 100 && catsInCompany === 0,
      `${catsInCompany} of ${cats} cat crossings had company`);
check('a boar is never in company', boarInCompany === 0,
      `${boarInCompany} lone-bear groups had company`);

console.log('\n=== 5. THE COLLISION MESSES UP THE PATIENT ==================');
/* Douglas: "let collision with these animals mess up the patient." The strike
 * calls ac_impact, which is the same call the traffic shunt makes, so the
 * question this harness can answer is whether the severity handed to it is a
 * statement about the animal. */
const f = (id) => D.impactFactor(id);
check('a doe is the reference animal', Math.abs(f('doe') - 1) < 0.001,
      `doe factor ${f('doe')}`);
check('a black bear hurts far more than a deer', f('bear') > 1.9,
      `bear ${f('bear').toFixed(2)}× a doe — it is twice the mass and it goes ` +
      `UNDER the front rather than over the bonnet`);
check('a sow hurts more than a buck', f('sow') > f('buck'),
      `${f('sow').toFixed(2)} vs ${f('buck').toFixed(2)}`);
check('a coyote hurts much less than a deer', f('coyote') < 0.55,
      `coyote ${f('coyote').toFixed(2)}× — thirteen kilogrammes`);
check('a fawn hurts less than a doe', f('fawn') < f('doe'), 'mass ordering');
/* Mass ordering holds WITHIN a family and deliberately not across them.
 *
 * The first cut of this asserted a single global ordering by mass and it
 * failed on the sow — 85 kg, and a worse strike than a 90 kg buck. That is
 * not a defect, it is the model working: ride height is a second, independent
 * fact. A deer is tall and light, so it breaks at the legs and comes over the
 * bonnet; a bear is low and dense and goes under the front and stops you, and
 * a dead stop is what wrecks a patient on a cot. Writing the assertion as one
 * global sort asserted something nobody had claimed. */
for (const family of ['cervid', 'bear', 'cat', 'canid']) {
  const ks = D.KINDS.filter((k) => (k.family || 'cervid') === family)
                    .sort((a, b) => a.mass - b.mass);
  check(`mass ordering holds within ${family}`,
        ks.every((k, i) => i === 0 || f(k.id) >= f(ks[i - 1].id)),
        'inside one family a heavier animal must never be the cheaper strike');
}
check('a low dense animal outranks a taller heavier one',
      f('sow') > f('buck') && D.kindById('sow').mass < D.kindById('buck').mass,
      'ride height must be a real second term, not decoration');
check('every kind declares a real mass',
      D.KINDS.every((k) => k.mass > 0 && k.mass < 400),
      'mass is the only thing the collision consults; it may not be absent');

console.log('\n=== 6. EVERY ANIMAL CAN ACTUALLY BE DRAWN ===================');
let built = 0, empty = [];
for (const k of D.KINDS) {
  const g = D.build(k.id, 10, 0.37);
  if (!g || !g.children || g.children.length < 8) empty.push(k.id);
  else built++;
}
check('every kind builds a mesh group', empty.length === 0,
      `no geometry for: ${empty.join(', ')}`);
console.log(`  ${built} animals built`);
/* the silhouette rules that distinguish the families, asserted as ratios */
check('bears and deer are not the same skeleton',
      D.kindById('bear').family === 'bear' &&
      D.kindById('doe').family === 'cervid',
      'a bear drawn as a recoloured deer is the cow mistake again');
check('every pool id names a kind that exists',
      Object.values(D.POOLS).every((p) =>
        p.every((e) => D.KINDS.some((k) => k.id === e.id))),
      'a pool entry with no kind behind it is a silent hole in the table');
check('every pool share is positive',
      Object.values(D.POOLS).every((p) => p.every((e) => e.share > 0)),
      'a zero share is a member that is declared and cannot happen');

console.log('\n' + '='.repeat(60));
console.log(`PASS ${pass}   FAIL ${fail}`);
if (failures.length) {
  console.log('\nfailures:');
  for (const f2 of failures) console.log('  - ' + f2);
}
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
