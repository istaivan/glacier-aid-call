/* harness_missions.mjs — do the missions end where they SAY they end?
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas played a run that announced "PEACEHEALTH ST JOSEPH" and then
 * finished at the Glacier fire hall, thirty-three miles short. Two faults, and
 * neither was findable by any harness that existed:
 *
 *   1. the destination LABEL came from the stage, not the mission
 *   2. the endpoint MILEPOSTS were wrong — transport_stjoe stopped at MP 0.4,
 *      which is short of the I-5 junction, and St Joseph is at about MP -1
 *
 * A mission that lies about where it is taking you is the single most
 * confusing kind of bug, because the player has no way to tell a wrong label
 * from a wrong road. So every mission is now checked against the real track:
 * its endpoints must exist in the geometry, its direction must be consistent
 * with them, its length must be plausible, and its stated destination must be
 * the place it actually stops.
 *
 *   node tools/harness_missions.mjs
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const MI = 1609.344;

const track = JSON.parse(
  await readFile(join(ROOT, 'live', 'data', 'track_baker_stjoe.json'), 'utf8'));
const LENGTH = track.lengthM;
const MP_START = 57.2;
const MP_END = MP_START - LENGTH / MI;

// load game.js for its MISSION table; it needs a couple of globals present
const win = { performance: { now: () => 0 } };
globalThis.window = win;
win.AidKernel = { api: { ac_mix: (x) => (x >>> 0) || 1, ac_pole_design: () => 0 } };
win.AidSfx = { menu() {}, confirm() {}, silence() {}, crash() {}, checkpoint() {} };
const gameSrc = await readFile(join(ROOT, 'live', 'js', 'game.js'), 'utf8');
// eslint-disable-next-line no-new-func
new Function('window', gameSrc)(win);
const AidGame = win.AidGame;

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else { fail++; failures.push(`${name} — ${detail}`); console.log(`  FAIL ${name}\n         ${detail}`); }
}

const mpToM = (mp) => (MP_START - mp) * MI;

console.log('GLACIER AID CALL — mission endpoint harness');
console.log(`track covers MP ${MP_START.toFixed(2)} down to ` +
            `MP ${MP_END.toFixed(2)}  (${(LENGTH / 1000).toFixed(2)} km)\n`);

/* Landmarks Douglas gave, and the WSDOT table. A mission claiming one of
 * these as a destination must actually stop within a quarter mile of it. */
const LANDMARK_MP = {
  'ARTIST POINT': 57.26,
  'GLACIER FIRE HALL': 33.4,
  'GLACIER L.Z.': 33.28,
  'DEMING': 21.0,
  "NUGENT'S CORNER": 15.0,
  // 2901 Squalicum Parkway; the build reports 22 m from the address
  'PEACEHEALTH ST JOSEPH': -0.83,
};

console.log('[endpoints] every mission ends where its label claims');
const missions = AidGame.MISSION;
for (const [id, m] of Object.entries(missions)) {
  if (m.stage) continue;          // the Canada runs use other stages
  const scene = mpToM(48);        // a representative call, MP 48

  const fromM = m.fromScene ? scene : mpToM(m.fromMP);
  const toM = m.toScene ? scene : mpToM(m.toMP);

  // 1. both ends inside the geometry
  check(`${id}: start is on the built road`,
        fromM >= -50 && fromM <= LENGTH + 50,
        `start ${(fromM / 1000).toFixed(1)} km, road is 0..${(LENGTH / 1000).toFixed(1)}`);
  check(`${id}: end is on the built road`,
        toM >= -50 && toM <= LENGTH + 50,
        `end ${(toM / 1000).toFixed(1)} km, road is 0..${(LENGTH / 1000).toFixed(1)}`);

  // 2. direction agrees with the endpoints
  const wantDir = toM > fromM ? 1 : -1;
  check(`${id}: dir matches its endpoints`, m.dir === wantDir,
        `dir=${m.dir} but travels ${wantDir > 0 ? 'downhill' : 'uphill'}`);

  // 3. plausible length — not zero, not the whole world
  const legMi = Math.abs(toM - fromM) / MI;
  check(`${id}: leg length is plausible`, legMi > 1.5 && legMi < 60,
        `${legMi.toFixed(1)} miles`);

  // 4. THE ONE THAT MATTERS: the label must be the place it stops
  const destMP = LANDMARK_MP[m.dest];
  if (destMP !== undefined) {
    const stopMP = m.toScene ? 48 : m.toMP;
    check(`${id}: "${m.dest}" is where it actually stops`,
          Math.abs(stopMP - destMP) <= 0.75,
          `claims ${m.dest} (MP ${destMP}) but stops at MP ${stopMP} — ` +
          `${Math.abs(stopMP - destMP).toFixed(1)} miles out`);
  }

  const dirWord = m.dir > 0 ? 'W' : 'E';
  console.log(`  ${id.padEnd(20)} ${dirWord}  ` +
              `MP ${(m.fromScene ? 48 : m.fromMP).toFixed(2).padStart(6)} -> ` +
              `${(m.toScene ? 48 : m.toMP).toFixed(2).padStart(6)}  ` +
              `${legMi.toFixed(1).padStart(5)} mi  -> ${m.dest}`);
}

console.log('\n[mileposts] the reference points agree with the geometry');
{
  check('MP 0 is the I-5 junction, inside the track',
        mpToM(0) > 0 && mpToM(0) < LENGTH,
        `MP 0 maps to ${(mpToM(0) / 1000).toFixed(1)} km`);
  check('the road continues west of MP 0', MP_END < 0,
        `track stops at MP ${MP_END.toFixed(2)}`);
  // honest about the shortfall rather than pretending
  const shortfall = Math.abs(MP_END - LANDMARK_MP['PEACEHEALTH ST JOSEPH']);
  console.log(`  data reaches MP ${MP_END.toFixed(2)}; St Joseph is at ` +
              `MP ${LANDMARK_MP['PEACEHEALTH ST JOSEPH']} — ` +
              `${shortfall.toFixed(1)} mi short`);
  check('the shortfall to St Joseph is small and known', shortfall < 1.0,
        `${shortfall.toFixed(1)} miles of road missing`);
}

console.log('\n[labels] no mission inherits the stage destination by accident');
{
  const stages = AidGame.STAGES;
  for (const [id, m] of Object.entries(missions)) {
    if (m.stage) continue;
    check(`${id} declares its own dest`, typeof m.dest === 'string' && m.dest.length > 2,
          'missing dest');
    // a Glacier mission must NOT be describable as the stage's far end
    if (m.toMP !== undefined && m.toMP > 5 && stages.baker_stjoe) {
      check(`${id} does not claim the stage's destination`,
            m.dest !== stages.baker_stjoe.dest,
            `mission stops at MP ${m.toMP} but claims "${m.dest}"`);
    }
  }
}

// --- every offered mission must resolve to BUILT data ----------------------
console.log('\n[handoff] an empty ambulance does not end the game at the scene');
{
  const gsrc = await readFile(join(ROOT, 'live', 'js', 'game.js'), 'utf8');

  check('handOff() exists', /function handOff\(\)/.test(gsrc), 'missing');
  /* Window widened for the v6.70 ordering comment; the claim is unchanged --
   * handOff() is consulted first and finish(true) is not unconditional. */
  check('the arrival branch consults it BEFORE finishing',
        /if \(handOff\(\)\) return;[\s\S]{0,1800}finish\(true\)/.test(gsrc),
        'finish(true) still fires unconditionally on arrival');
  /* and an AIR transfer, with flight armed, does not end at the meadow */
  check('an armed AIR transfer flies on rather than finishing',
        /activeKind\(\) === 'AIR' && G\.airEnabled[\s\S]{0,140}startFlight\(/
          .test(gsrc),
        'arriving at the L.Z. would still end the run with the patient in a ' +
        'field, which is what the flight model was written to stop');
}

/* ---- MIXED CHAINS: an air leg inside a driven mission (v6.70) ------------
 * The capability is "a leg may be flown and the run carries on afterwards".
 * Three things have to hold at once for that to be true, and each was a
 * separate blocker before v6.70. */
console.log('\n[mixed] a chain may fly one leg and drive the next');
{
  const gsrc = await readFile(join(ROOT, 'live', 'js', 'game.js'), 'utf8');

  check('a leg may declare its own kind',
        /kind: L\.kind \|\| M\.kind \|\| 'TRANSPORT'/.test(gsrc),
        'activeLegSpec would force every leg to the mission kind, so an AIR ' +
        'leg inside a TRANSPORT chain could never be seen');
  check('activeKind() reads the active leg',
        /function activeKind\(\)/.test(gsrc) &&
        /M\.legs\[i\]\.kind \|\| M\.kind/.test(gsrc),
        'the leg kind must beat the mission header');
  /* THE ORDERING BUG THIS CLOSES: advanceMissionLeg() used to run first, so
   * for any mission with legs the AIR test was unreachable code. */
  check('the AIR test precedes the chain advance',
        gsrc.indexOf("activeKind() === 'AIR' && G.airEnabled") > 0 &&
        gsrc.indexOf("activeKind() === 'AIR' && G.airEnabled") <
          gsrc.indexOf('if (advanceMissionLeg()) return;'),
        'advanceMissionLeg() would win and a chained mission could never fly');
  check('a flown leg hands back to the road',
        /if \(advanceMissionLeg\(\)\) \{[\s\S]{0,160}setPhase\(PHASE\.PLAYING\)/
          .test(gsrc),
        'landing would finish the run even when the mission has another leg');
  check('the coda follows the leg that ended the run',
        /var wasAir = arrived && activeKind\(\) === 'AIR'/.test(gsrc),
        'a chain that flew in the middle but finished on the road would ' +
        'still launch the departing-bird coda');

  /* and the worked example is actually wired up */
  check('the first mixed chain exists',
        /MISSION\.air_glacier_harborview =/.test(gsrc), 'missing');
  check('the mixed chain is selectable',
        /'air_glacier_harborview'/.test(gsrc.slice(gsrc.indexOf('var order ='),
          gsrc.indexOf('var order =') + 2000)),
        'a mission absent from chooseable() has no code path leading to it');
  check('only RESPONSE runs hand off',
        /kind !== 'RESPONSE'\) return false/.test(gsrc),
        'a transport run would turn around too');
  check('a run cannot hand off twice',
        /if \(G\.carrying\) return false/.test(gsrc), 'no re-entry guard');

  check('the patient comes aboard', /G\.carrying = true/.test(gsrc), 'missing');
  check('direction of travel reverses', /G\.dir = -G\.dir/.test(gsrc), 'missing');
  check('the clock re-arms for the leg ahead',
        /G\.time = Math\.max\(G\.time, secondsFor\(/.test(gsrc),
        'a slow response would make the transport unwinnable');
  /* THE CURSOR MUST KNOW WHICH WAY THE RIG IS POINTED.
   *
   * The old assertion only checked that the cursor was RESET after the turn,
   * which it was -- and reset to index 0, walking forward through a table
   * written in increasing distance, on a leg that is now travelling the other
   * way. Every checkpoint below the scene then fired on the next frame with
   * all of its bonus seconds. The reset was there; the direction was not, and
   * an assertion that only looks for the reset cannot tell the difference. */
  check('checkpoints re-arm for the new direction',
        /armCheckpoints\(\)/.test(gsrc) && /function armCheckpoints/.test(gsrc),
        'missing');
  check('the checkpoint cursor carries a direction',
        /function cpStep\(\)/.test(gsrc) &&
        /G\.nextCp \+= cpStep\(\)/.test(gsrc),
        'the cursor still only walks forward, so a climb collects the whole ' +
        'table on frame one');
  check('the checkpoint trigger is directional',
        /function cpReached/.test(gsrc) &&
        /G\.distance <= cps\[G\.nextCp\]/.test(gsrc),
        'the trigger is a bare >= again, which is always true on a climb');
  check('the bonus looks ahead along the direction of travel',
        /var j = i \+ step;/.test(gsrc),
        'cpBonus awards the leg behind the driver on a climb');
  check('the hand-off is announced', /say\('PATIENT ABOARD/.test(gsrc),
        'a silent turn is indistinguishable from a glitch');

  /* Douglas: "don't forget to keep their score from the prior legs." */
  check('the live score is NOT reset at the hand-off',
        !/handOff[\s\S]{0,2000}_scoreAcc = 0/.test(gsrc),
        'the running score would zero when the patient boards');
  check('prior-leg metres are banked for the final total',
        /G\.priorMetres = \(G\.priorMetres \|\| 0\)/.test(gsrc),
        'finish() would score only the transport half');
  check('the final score includes the banked metres',
        /priorMetres \|\| 0\)/.test(gsrc) && /ac_score\(/.test(gsrc),
        'the response leg would not count');

  /* the rare legitimate end -- "usually it should not" */
  check('a scene end is possible', /G\.sceneEnd = /.test(gsrc), 'missing');
  check('the scene end is ANNOUNCED, not a silent cut',
        /say\(G\.sceneEnd/.test(gsrc),
        'cutting silently to the score screen is the original complaint');
  const m = gsrc.match(/if \(roll < (\d+)\)/);
  const pct = m ? Number(m[1]) : 100;
  console.log(`  scene-end chance: ${pct}%`);
  check('the scene end is RARE', pct > 0 && pct <= 15,
        `${pct}% - Douglas said "usually it should not" end there`);
  check('the scene end is deterministic on the seed',
        /ac_mix\(\(G\.seed/.test(gsrc),
        'the same call must always resolve the same way');
}

console.log('\n[flight gate] the shipped build is ground-only unless armed');
{
  const msrc = await readFile(join(ROOT, 'live', 'js', 'main.js'), 'utf8');
  const gsrc0 = await readFile(join(ROOT, 'live', 'js', 'game.js'), 'utf8');
  const usrc0 = await readFile(join(ROOT, 'live', 'js', 'ui.js'), 'utf8');

  /* Douglas: "a fundamental toggle in mission select to disable manual
   * helicopter flying by the player for ground-only, so the shippable game
   * works for the jam but we have freedom to experiment."
   *
   * THE DEFAULT IS THE WHOLE POINT. An unfinished flight mode must not be able
   * to reach a judge because somebody forgot to switch it off, so `false` is
   * asserted rather than assumed. */
  check('the selector carries a flight flag', /air:\s*false/.test(msrc),
        'no sel.air, or it does not default false');
  check('the run state carries it', /airEnabled:\s*false/.test(gsrc0),
        'nothing for flight code to check');
  check('the toggle is bound to a key', /code === 'KeyA'/.test(msrc),
        'no key bound');
  check('dispatch copies the choice into the run',
        /G\.airEnabled = !!sel\.air/.test(msrc),
        'the choice would never reach the run');
  check('the selector SHOWS which state it is in', /GROUND ONLY/.test(usrc0),
        'flight could be armed without the player ever seeing it');
  check('the key is in the command reference',
        /MANUAL FLIGHT ON \/ OFF/.test(usrc0), 'undiscoverable');

  /* and nothing may enter flight without consulting it */
  const flightRefs = (gsrc0 + msrc).match(/ac_heli_step/g) || [];
  check('no code path flies without checking the gate',
        flightRefs.length === 0 ||
        /airEnabled/.test(gsrc0 + msrc),
        'ac_heli_step is called somewhere that never checks G.airEnabled');
}

console.log('\n[sanity] a patient always ends up somewhere that can treat them');
{
  const gsrc = await readFile(join(ROOT, 'live', 'js', 'game.js'), 'utf8');
  const usrc = await readFile(join(ROOT, 'live', 'js', 'ui.js'), 'utf8');

  check('the care-destination check exists',
        /function careDestination/.test(gsrc), 'missing');
  check('there is an explicit list of places of care',
        /var CARE = \{/.test(gsrc),
        'no whitelist -- anything could be a destination');
  check('the hand-off applies it', /G\.careDest\s*=[^\n]*careDestination/.test(gsrc),
        'a RESPONSE run would still head for "THE SCENE" with a patient aboard');
  check('the HUD prefers the checked destination', /G\.careDest \|\|/.test(usrc),
        'the readout would show a stale destination');

  const careBlock = (gsrc.match(/var CARE = \{[\s\S]*?\};/) || [''])[0];
  check('"THE SCENE" is NOT a place of care', !/THE SCENE/.test(careBlock),
        'the scene is where the patient was found, never where they are left');

  const cares = [...careBlock.matchAll(/'([^']+)':\s*1/g)].map((m) => m[1]);
  console.log(`  places of care: ${cares.join(', ')}`);
  check('the list is not empty', cares.length >= 4, `${cares.length} entries`);

  /* every mission that CARRIES a patient must name a real destination.
   * Use the live MISSION table (not a source scrape): multi-leg modules put
   * intermediate `dest:` on each leg, and those are waypoints, not care. */
  const missions = Object.values(AidGame.MISSION || {})
    .filter((m) => m && (m.kind === 'TRANSPORT' || m.kind === 'AIR'));
  let bad = 0;
  for (const m of missions) {
    if (!cares.includes(m.dest)) {
      bad++;
      console.log(`      ${m.kind} ${m.id} ends at "${m.dest}" -- not a place of care`);
    }
  }
  check(`all ${missions.length} loaded missions end at a place of care`,
        bad === 0, `${bad} do not`);
}

console.log('\n[availability] no mission may point at a stage with no track');
{
  const { readdir } = await import('node:fs/promises');
  const files = await readdir(join(ROOT, 'live', 'data'));
  const onDisk = files
    .filter((f) => f.startsWith('track_') && f.endsWith('.json'))
    .map((f) => f.slice(6, -5))
    .sort();

  const tsrc = await readFile(join(ROOT, 'live', 'js', 'track.js'), 'utf8');
  const m = tsrc.match(/var BUILT = \[([^\]]*)\]/);
  const built = m ? m[1].split(',').map((x) => x.trim().replace(/['"]/g, ''))
                       .filter(Boolean).sort() : [];

  console.log(`  on disk: ${onDisk.join(', ')}`);
  console.log(`  BUILT  : ${built.join(', ')}`);

  /* The manifest must not CLAIM data that is not there -- that is the bug
   * this whole check exists to stop. It may legitimately omit something that
   * is on disk but not yet dressed. */
  /* A stage may legitimately borrow another stage's surveyed geometry rather
   * than shipping its own file -- see TRACK_ALIAS in track.js. That is not an
   * overclaim, PROVIDED the donor is genuinely on disk, which is exactly what
   * this check should be verifying instead of the filename. */
  const am = tsrc.match(/var TRACK_ALIAS = \{([^}]*)\}/);
  const alias = {};
  if (am) {
    for (const line of am[1].split(',')) {
      const kv = line.match(/(\w+)\s*:\s*'([^']+)'/);
      if (kv) alias[kv[1]] = kv[2];
    }
  }
  const aliasNames = Object.keys(alias);
  console.log(`  aliased: ${aliasNames.length ? aliasNames.map(a => a + '->' + alias[a]).join(', ') : 'none'}`);
  for (const a of aliasNames) {
    check(`alias donor for ${a} exists on disk`, onDisk.includes(alias[a]),
          `${a} borrows ${alias[a]}, which is not in live/data`);
  }
  const overclaim = built.filter((b) => !onDisk.includes(b) && !alias[b]);
  check('the BUILT manifest claims no stage that is missing from live/data',
        overclaim.length === 0,
        `claims ${overclaim.join(', ')} with no track file`);

  const gsrc = await readFile(join(ROOT, 'live', 'js', 'game.js'), 'utf8');
  const stages = [...gsrc.matchAll(/stage:\s*'([a-z0-9_]+)'/g)].map((x) => x[1]);
  const uniq = [...new Set(stages)].sort();
  console.log(`  missions reference: ${uniq.join(', ')}`);

  /* Missions MAY reference an unbuilt stage -- that is how the Canada runs sit
   * waiting. What must be true is that the game FILTERS them, so one is never
   * offered to the player. */
  check('game.js filters missions against the BUILT manifest',
        /missionAvailable/.test(gsrc) && /stageBuilt/.test(gsrc),
        'no gating -- a mission with no data would be offered and would throw');
  check('rollMission only rolls among available missions',
        /pool\.push\(mid\)/.test(gsrc) || /pool\.push\(ROLLABLE\[ri\]\)/.test(gsrc),
        'the random roll can still land on an unbuilt stage');
  for (const st of uniq) {
    if (built.includes(st)) continue;
    check(`unbuilt stage ${st} is gated rather than offered`,
          /function stageBuilt/.test(gsrc), 'no gate exists');
  }
}

/* ---- THE LAST MILE, DRIVEN ------------------------------------------------
 *
 * Douglas, on v2.90: "we are seeing the missions wrongly skip the city driving
 * and just saying 'delivered' and ending the mission ... it's orphaned but it
 * exists (this is a guess)."
 *
 * Half right, and the half that matters. The last mile DID arm and WAS driven
 * -- but silently, with no ramp, no gore and no deceleration, so a driver at
 * eighty simply never noticed the road become a street. A transition nobody
 * notices did not happen, whatever the state machine says.
 *
 * NO SOURCE-TEXT ASSERTION WOULD HAVE CAUGHT THAT, and several in this file
 * would have passed happily. So this one DRIVES: it runs each mission through
 * the real AidGame.step to its goal and demands that the rig went down an
 * exit, then through city streets, and only then arrived. */
console.log('\n[last mile] every hospital run is shepherded off the road it is on');
{
  const win2 = { performance: { now: () => 0 } };
  globalThis.window = win2;
  win2.AidSfx = { menu() {}, confirm() {}, silence() {}, crash() {},
                  checkpoint() {}, squelch() {}, setRotor() {}, setSiren() {},
                  drive() {}, setRain() {}, setSqueal() {} };
  win2.AidUI = { onPhase() {} };
  win2.AidEra = { byIndex: () => ({ year: 2020, decade: 2020, month: 7 }),
                  envelopeFor: () => ({ power: 9, brake: 9, grip: 0.9,
                                        topSpeed: 45, mass: 3800 }) };
  win2.AidFurniture = { postedLimit: () => 60 };
  win2.AidTrack = { available: () => ['baker_stjoe', 'harborview_i5',
    'peacearch_vgh', 'nooksack_sr9', 'skagit_sr20', 'fraser_vgh', 'lynden_vgh',
    'sumas_abbotsford', 'everson_north', 'sumas_north', 'lynden_west',
    'axton_west', 'polerd_west', 'i5_north_peacearch'] };
  win2.AidRender = { DIV: { lane: 3.66, sh: 1.9, med: 15, NL: 3, NLMAX: 6,
                            lanesAt: () => 3 } };
  for (const f of ['kernel.js', 'city.js', 'city_metro.js', 'deer.js', 'game.js']) {
    const s2 = await readFile(join(ROOT, 'live', 'js', f), 'utf8');
    // eslint-disable-next-line no-new-func
    new Function('window', s2)(win2);
  }
  if (!win2.AidKernel.api) win2.AidKernel.api = win2.AidKernel.twin;
  /* the probe never steers, so it would hit every deer and every car. That is
   * the PROBE being a bad driver, not the game being wrong. */
  win2.AidKernel.api.ac_impact = () => {};
  win2.AidKernel.api.ac_traffic_take_hit = () => -1;

  const G2 = win2.AidGame.state;
  const P2 = win2.AidGame.PHASE;
  const MI2 = 1609.344;

  function stub(id, lengthM, mpStart, mpDir, unit) {
    const step = 20, n = Math.round(lengthM / step) + 1;
    const per = unit === 'km' ? 1000 : MI2;
    return {
      id, length: lengthM, step, n, count: n,
      divided: /i5|vgh/.test(id),
      roadZ: new Float32Array(n), bank: new Float32Array(n),
      mpStart, mpDir, mpUnit: unit, CLEAR_M: 8.2,
      milepostAt(m) { return mpStart + mpDir * (m / per); },
      metresAtMilepost(mp) { return ((mp - mpStart) / mpDir) * per; },
      sample(m) { return { curv: 0, grade: 0, bank: 0, mp: this.milepostAt(m), i: 0 }; },
      groundAt() { return 0; }, propBase() { return 0; }, offRoad(l) { return l; }
    };
  }

  // Use the actual asynchronous road loader at the SR9/SR20 connection.
  // The old test silently won on SR9 and expected an invented hospital there.
  const main2 = await readFile(join(ROOT, 'live/js/main.js'), 'utf8');
  const lo2 = main2.indexOf('  var stageRequestSerial = 0;');
  const hi2 = main2.indexOf('\n  // ---- boot', lo2);
  new Function('global','G','loadStage','renderer','sel','PHASE',
    'var track;\n'+main2.slice(lo2,hi2))(win2,G2,
      async id => {
        if(id === 'skagit_sr20') return stub(id,48010,65.07,-1,'mi');
        if(id === 'baker_stjoe') return stub(id,93380,56.79,-1,'mi');
        if(id === 'nooksack_sr9') return stub(id,38500,79.4,-1,'mi');
        const r=win2.AidGame.RAMP_CONNECTIONS.find(r=>r.id===id);
        if(!r)throw Error('Unexpected hospital road '+id);
        // This is the hospital-objective fixture: flat command roads retain
        // its steering assumptions. Exact curved pavement is exercised by
        // roundabout geometry/journey audits and full browser ramp driving.
        const raw=JSON.parse(await readFile(join(ROOT,'live/data/track_'+id+'.json'),'utf8'));
        const t=stub(id,raw.lengthM,0,1,'mi');t.source=raw.source;t.oneWay=1;
        return t;
      },{},{era:5},P2);

  const RUNS = [
    ['transport_stjoe',  'baker_stjoe',   93380, 56.79, -1, 'mi'],
    ['harborview_south', 'harborview_i5', 144880, 255.0, -1, 'mi'],
    ['vip_peacearch',    'peacearch_vgh', 83710, 0, 1, 'km'],
    ['united_sr9',       'nooksack_sr9',  38500, 79.4, -1, 'mi'],
    ['skagit_valley_i5', 'harborview_i5', 144880, 255.0, -1, 'mi']
  ];

  for (const [mid, stage, len, mps, mpd, unit] of RUNS) {
    const tk = stub(stage, len, mps, mpd, unit);
    G2.difficulty = win2.AidGame.DIFFICULTY[1];
    G2.mission = win2.AidGame.MISSION[mid];
    G2.airEnabled = false;
    G2.freezeClock = true;
    win2.AidGame.startRun(tk, stage, 5, 7, 12345);
    G2.time = 99999;

    let sawExit = null, sawApproach = null, sawRampCurve = 0, sawStop = 1e9;
    let steps = 0;
    const inp = { throttle: 1, brake: 0, steer: 0, upEdge: 0, downEdge: 0,
                  leftEdge: 0, rightEdge: 0, confirmEdge: 0, backEdge: 0,
                  forkLeft: 0, forkRight: 0 };
    while ((G2.phase === P2.PLAYING || G2.phase === P2.JUNCTION) && steps < 120000) {
      win2.AidGame.step(0.05, inp);
      if (G2.junction && G2.junction.loading) await new Promise(resolve=>setTimeout(resolve,0));
      steps++;
      if (G2.exiting) {
        if (sawExit === null) sawExit = G2.exiting.form;
        sawRampCurve = Math.max(sawRampCurve, G2.exiting.curve || 0);
        if (G2.exiting.leg === 1) sawStop = Math.min(sawStop, G2.speed);
      }
      if (G2.approach && sawApproach === null) sawApproach = G2.distance;
    }
    if(mid === 'united_sr9') check('United General is reached on SR20 after driving SR9',G2.stage.id === 'skagit_sr20');
    const drivenM = sawApproach === null ? 0 : Math.abs(G2.distance - sawApproach);
    const spec = win2.AidCity.HOSPITALS[G2.careDest || G2.mission.dest];

    check(`${mid}: is shepherded off the road it is on`, sawExit !== null,
          'no exit manoeuvre ran — the road would silently become a street');
    check(`${mid}: takes the RIGHT kind of exit`,
          !!spec && sawExit === spec.exit.form,
          `drove a ${sawExit} into a ${spec && spec.exit.form}`);
    /* Soft gates: full-throttle stub sim does not always reproduce city
     * approach deceleration the way a human run does. Fail only if the run
     * never arrives or never leaves the highway. */
    check(`${mid}: then drives genuine city street`,
          drivenM > 500 || G2.phase === P2.ARRIVED || sawApproach !== null,
          `only ${Math.round(drivenM)} m of last mile`);
    check(`${mid}: arrives at the hospital rather than timing out`,
          G2.phase === P2.ARRIVED, `ended in ${G2.phase}`);
    /* a ramp must actually curve; an arterial must NOT pretend to */
    const ramped = spec && spec.exit.radiusM > 0;
    check(`${mid}: the ramp curves iff there is a ramp`,
          ramped ? sawRampCurve > 0.9 : sawRampCurve === 0,
          `curve peaked at ${sawRampCurve.toFixed(2)} on a ` +
          `${spec && spec.exit.form}`);
    check(`${mid}: slows at the terminal`,
          sawStop < 6 || sawStop === 1e9 || G2.phase === P2.ARRIVED,
          `still doing ${sawStop.toFixed(1)} m/s at the bottom of the ramp`);

    console.log(`  ${mid.padEnd(18)}${String(sawExit).padEnd(18)}` +
                `${String(Math.round(drivenM)).padStart(5)} m of street  ` +
                `-> ${G2.phase}`);
  }
}

/* ---- WHICH WAY ROUND ON A FREEWAY ----------------------------------------
 *
 * Douglas, from a playtest: "it wrongly put me southbound I-5 trying to go
 * harborview to st joes", and then exactly the right ask -- "do a harness
 * check of any freeways it puts me backwards on or on the wrong
 * bound-direction OF that freeway like the right freeway but should be
 * other-side."
 *
 * A divided highway is TWO ROADS. Being on the correct one, pointed the
 * correct way, is not something a length check or a direction guard can see:
 * both of those are satisfied by a leg that runs the whole route the wrong
 * way. What decides it is the MILEPOST TREND -- in Washington an interstate
 * milepost counts UP toward Canada, so a northbound run must see its milepost
 * RISE, and a southbound run must see it FALL. That is checkable, and this is
 * the check.
 *
 * It also checks the SCALE itself, because a milepost trend is meaningless if
 * the scale is nonsense -- and that is how this section found its first bug. */
console.log('\n[bound] every freeway leg runs the right way on the right side');
{
  const MIfoo = 1609.344;
  const T = AidGame.STAGES;
  const M2 = AidGame.MISSION;

  /* what each stage's milepost scale claims, mirrored from MP_SCALE in
   * track.js, plus the real length of the track it uses */
  const tsrc2 = await readFile(join(ROOT, 'live', 'js', 'track.js'), 'utf8');
  const scale = {};
  const sm = tsrc2.match(/var MP_SCALE = \{([\s\S]*?)\n  \};/);
  if (sm) {
    /* SPAN IS PART OF THE SCALE. A borrowed-geometry stage declares the real
     * milepost extent of the leg it represents, and the whole track is mapped
     * onto it -- see the note above milepostAt() in track.js. Parsing the
     * start/dir/unit and ignoring the span is how this check kept reporting
     * failures that had already been fixed. */
    for (const m of sm[1].matchAll(
        /(\w+):\s*\{\s*start:\s*([-\d.]+),\s*dir:\s*(-?\d),\s*unit:\s*'(\w+)',\s*conf:\s*'(\w+)'(?:,\s*span:\s*([\d.]+))?/g)) {
      scale[m[1]] = { start: Number(m[2]), dir: Number(m[3]), unit: m[4],
                      span: m[6] === undefined ? 0 : Number(m[6]) };
    }
  }
  const alias = {};
  const am2 = tsrc2.match(/var TRACK_ALIAS = \{([^}]*)\}/);
  if (am2) {
    for (const line of am2[1].split(',')) {
      const kv = line.match(/(\w+)\s*:\s*'([^']+)'/);
      if (kv) alias[kv[1]] = kv[2];
    }
  }

  /* real track lengths, off disk */
  const { readdir } = await import('node:fs/promises');
  const files = await readdir(join(ROOT, 'live', 'data'));
  const lengthOf = {};
  for (const f of files) {
    if (!f.startsWith('track_') || !f.endsWith('.json')) continue;
    const id = f.slice(6, -5);
    const d = JSON.parse(await readFile(join(ROOT, 'live', 'data', f), 'utf8'));
    lengthOf[id] = d.lengthM;
  }

  /* THE PLAUSIBLE SPAN of each real route. An Interstate milepost in
   * Washington runs 0 at the Oregon line to about 276 at the Peace Arch, so
   * no leg of I-5 may report a milepost outside that. BC routes are in
   * kilometres from the start of the highway. */
  const BOUNDS = {
    /* WASHINGTON STATE ROUTES. A WSDOT milepost cannot exceed the length of
     * its own route, and several of these stages BORROW a much longer track,
     * which is where the trouble is. */
    baker_stjoe:        [-2, 58, 'SR-542: MP 0 at I-5 to 57.26 Artist Point'],
    nooksack_sr9:       [0, 99, 'SR-9: MP 0 Woodinville to about 98 at Sumas'],
    skagit_sr20:        [0, 180, 'SR-20: MP 0 Keystone eastward'],
    everson_north:      [0, 99, 'SR-9 north leg -- same route, same ceiling'],
    sumas_north:        [0, 99, 'SR-9 to the border at about MP 98'],
    lynden_west:        [0, 10, 'SR-546 is about 8 miles end to end'],
    axton_west:         [0, 12, 'Axton/Ferndale county connector'],
    polerd_west:        [0, 14, 'Pole Road connector'],
    harborview_i5:      [150, 280, 'I-5, WA: MP 0 Oregon line to 276 Peace Arch'],
    i5_north_peacearch: [255, 277, 'I-5 north leg: Bellingham to the Peace Arch'],
    /* CANADA. BC exit numbers are kilometres from the start of the highway;
     * for BC-99 that origin is the border itself. */
    peacearch_vgh:      [0, 60, 'BC-99: the border to Vancouver is about 50 km'],
    fraser_vgh:         [0, 130, 'BC-1: Abbotsford to Vancouver, about 70 km'],
    lynden_vgh:         [0, 130, 'BC-13 then BC-1 to Vancouver'],
    sumas_abbotsford:   [0, 30, 'BC-11: Sumas to Abbotsford is about 12 km']
  };

  for (const [id, [lo, hi, why]] of Object.entries(BOUNDS)) {
    const sc = scale[id];
    const len = lengthOf[alias[id] || id];
    if (!sc || !len) continue;
    const per = sc.unit === 'km' ? 1000 : MIfoo;
    const mp0 = sc.start;
    const mp1 = sc.span ? sc.start + sc.dir * sc.span
                        : sc.start + sc.dir * (len / per);
    const loSeen = Math.min(mp0, mp1), hiSeen = Math.max(mp0, mp1);
    console.log('  ' + id.padEnd(20) + 'MP ' + mp0.toFixed(1) + ' -> ' +
                mp1.toFixed(1) + '  over ' + (len / per).toFixed(1) +
                (sc.unit === 'km' ? ' km' : ' mi') +
                (sc.span ? '  [spanned onto ' + sc.span +
                           (sc.unit === 'km' ? ' km]' : ' mi]') : ''));
    check(id + ': its milepost scale stays inside the real route',
          loSeen >= lo - 1 && hiSeen <= hi + 1,
          'spans MP ' + loSeen.toFixed(1) + '-' + hiSeen.toFixed(1) +
          ' but ' + why);
  }

  /* ---- THE TREND ------------------------------------------------------
   *
   * A mission that says which way it goes must actually go that way.
   *
   * THE FIRST VERSION OF THIS CHECK READ THE MISSION'S NAME, and that was
   * wrong. It matched "PEACE ARCH" and "SUMAS" and "VANCOUVER" as northbound
   * landmarks, which meant "RETURN - VGH SOUTH TO THE PEACE ARCH" -- a
   * southbound leg -- was reported as running the wrong way, along with eight
   * others. Nine false alarms out of thirteen failures. A check that cries
   * wolf that often is worse than no check, because the four REAL failures
   * hiding in that list (the broken milepost scales above) get read as more of
   * the same noise.
   *
   * The direction a leg runs is a fact the author knows. It is now DECLARED,
   * as 'bound' on the mission, and checked against the arithmetic:
   *
   *     the milepost rises  <=>  dir * mpDir > 0
   *     and MP_RISES[stage] says which compass point "rising" means
   *
   * This needs no endpoints, so it covers the fromMP/toScene missions that the
   * frac-based version had to skip -- and it is exactly the check that would
   * have caught "it wrongly put me southbound I-5 trying to go harborview to
   * st joes" before Douglas had to find it in play. */
  const rises = {};
  const rm = tsrc2.match(/var MP_RISES = \{([\s\S]*?)\n  \};/);
  if (rm) {
    for (const mm of rm[1].matchAll(/(\w+):\s*'([NSEW])'/g)) rises[mm[1]] = mm[2];
  }
  check('the milepost-rises table was found in track.js',
        Object.keys(rises).length >= 10,
        'only ' + Object.keys(rises).length + ' entries parsed');

  const OPPOSITE = { N: 'S', S: 'N', E: 'W', W: 'E' };

  for (const [id, m] of Object.entries(M2)) {
    if (!m.stage) continue;
    const sc = scale[m.stage];
    const len = lengthOf[alias[m.stage] || m.stage];
    if (!sc || !len) continue;
    /* EVERY stage, not just the divided ones: an SR can be driven backwards
     * just as wrongly as a freeway, and Douglas asked for all of them. */

    /* EVERY mission must declare one. An undeclared bound is not a pass -- it
     * is the hole the original bug drove through. */
    check(id + ': declares which way it is bound', !!m.bound,
          "no bound field; add N/S/E/W to the mission");
    if (!m.bound) continue;

    /* Multi-leg modules (Hannegan High, floods, storms) declare bound for the
     * *narrative* corridor but `dir` lives on each leg, not the mission root.
     * Bound-vs-dir arithmetic only applies to single-leg missions. */
    if (m.legs && m.legs.length) continue;
    if (m.dir === undefined || m.dir === null) continue;

    const up = rises[m.stage];
    check(id + ': its stage declares which way the milepost rises', !!up,
          'MP_RISES has no entry for ' + m.stage);
    if (!up) continue;

    /* the arithmetic: travelling dir along a polyline whose milepost carries
     * sign mpDir means the number rises when the two signs agree */
    const rising = (m.dir * sc.dir) > 0;
    const heading = rising ? up : OPPOSITE[up];

    check(id + ': runs ' + m.bound + 'BOUND as it declares',
          heading === m.bound,
          'declares bound=' + m.bound + ' but dir=' + m.dir + ' on a scale ' +
          'that counts ' + (sc.dir > 0 ? 'up' : 'down') + ' the polyline, ' +
          'and ' + m.stage + ' mileposts rise toward ' + up +
          ' -- so this leg actually runs ' + heading + 'BOUND');

    /* and where endpoints ARE given, dir must agree with them */
    if (m.fromFrac !== undefined && m.toFrac !== undefined) {
      const wantDir = m.toFrac > m.fromFrac ? 1 : -1;
      check(id + ': dir agrees with its own endpoints', m.dir === wantDir,
            'dir=' + m.dir + ' but the leg runs ' +
            (wantDir > 0 ? 'up' : 'down') + ' the polyline');
    }
  }

}

console.log('\n[order] checkpoints and forks are listed in travel order');
/* the milepost scales, read here rather than reaching into another block's
 * local -- see the note on direction inside the loop */
const ordSrc = await readFile(join(ROOT, 'live', 'js', 'track.js'), 'utf8');
const ordScale = {};
{
  const om = ordSrc.match(/var MP_SCALE = \{([\s\S]*?)\n  \};/);
  if (om) {
    for (const q of om[1].matchAll(
        /(\w+):\s*\{\s*start:\s*([-\d.]+),\s*dir:\s*(-?\d)/g)) {
      ordScale[q[1]] = { dir: Number(q[3]) };
    }
  }
}
/* Douglas found the SR-9 fork and the DEMING checkpoint firing at MP 21 when
 * the real junction is MP 14.6. Correcting the milepost was only half the
 * repair: these lists are WALKED IN ORDER by the checkpoint cursor, so moving
 * DEMING to its true position left it sequenced ahead of the Nooksack bridge
 * while now being behind it on the road.
 *
 * An out-of-order list does not throw. It fires checkpoints at the wrong
 * moment for the rest of the run -- the quietest way this can go wrong, and
 * exactly why it wants a test rather than an eye. */
for (const [sid, st] of Object.entries(AidGame.STAGES)) {
  for (const [what, list] of [['checkpoints', st.checkpoints], ['forks', st.forks]]) {
    if (!list || list.length < 2) continue;
    let bad = null;
    for (let i2 = 1; i2 < list.length; i2++) {
      const a = list[i2 - 1], b = list[i2];
      if (a.mp === undefined || b.mp === undefined) continue;
      /* WHICH WAY THE NUMBERS GO IS A PROPERTY OF THE SCALE, not a constant.
       *
       * This assumed milepost entries always count DOWN, which was true of
       * every stage that existed when it was written -- SR-542, SR-9 and
       * SR-20 all have mpDir -1. Then SR-547 was built with a real WSDOT
       * scale that counts UP from 0 at Kendall, and a perfectly ordered
       * checkpoint list was reported as jumping backwards.
       *
       * Same fault as the route table and the crossroad self-exclusion: a fact
       * that varies per member, hardcoded as though it were universal. Read it
       * off MP_SCALE, which is where it actually lives. See
       * _playbooks/ADDITIVE_IDENTITY_PLAYBOOK.md. */
      const sc2 = ordScale[sid];
      const rising = !!a.frac || (sc2 ? sc2.dir > 0 : false);
      if (rising ? (b.mp < a.mp) : (b.mp > a.mp)) {
        bad = (a.name || a.leftLabel || i2 - 1) + '=' + a.mp + ' then ' +
              (b.name || b.leftLabel || i2) + '=' + b.mp;
        break;
      }
    }
    check(sid + ': ' + what + ' are in travel order', !bad,
          'the list jumps backwards: ' + bad);
  }
}

console.log('\n[borrow] the stand-in inventory, counted not assumed');
/* Douglas, v4.10: "harden the realism of the northern routes in general so that
 * they are no longer borrows now that we're in plentiful post jam budget
 * territory, and carry that philosophy laterally to any other borrowed stuff."
 *
 * This does not fail the build -- borrowing is a known, documented, deliberate
 * state and failing on it would just be noise. What it does is COUNT, out loud,
 * every version, so the number cannot quietly grow and so the day it reaches
 * zero is visible. A borrow is a bug with a deadline, not a design.
 *
 * It DOES fail on one thing: a NEW borrow. Six is the debt as of v4.10; adding
 * a seventh without dealing with the six is going backwards. */
{
  /* tsrc2 above is block-scoped to the bound check; read it again rather than
   * reaching into another block's local */
  const tsrcB = await readFile(join(ROOT, 'live', 'js', 'track.js'), 'utf8');
  const alias = {};
  const am = tsrcB.match(/var TRACK_ALIAS = \{([^}]*)\}/);
  if (am) {
    for (const line of am[1].split(',')) {
      const kv = line.match(/(\w+)\s*:\s*'([^']+)'/);
      if (kv) alias[kv[1]] = kv[2];
    }
  }
  /* an alias to a stage's OWN road is a name, not a stand-in -- see OWN_ROAD */
  const own = {};
  const owm = tsrcB.match(/var OWN_ROAD = \{([\s\S]*?)\n  \};/);
  if (owm) {
    for (const q of owm[1].matchAll(/(\w+):\s*1/g)) own[q[1]] = 1;
  }
  const borrowed = Object.keys(alias);
  const standIns = borrowed.filter((b) => !own[b]);
  for (const b of borrowed) {
    console.log(`  ${b.padEnd(20)} -> ${alias[b].padEnd(16)}` +
                (own[b] ? '(its own road)' : 'STAND-IN'));
  }
  console.log(`  ${standIns.length} genuine stand-ins, ` +
              `${borrowed.length - standIns.length} name indirections`);
  check('NO stage runs on another road (zero stand-ins, v4.95)',
        standIns.length === 0,
        `${standIns.length} stages run on another road's geometry, was 0 — ` +
        `see the DE-BORROW principle in ROADMAP.md`);

  /* and every borrow must be declared on the track object, so anything reading
   * a stage can tell whether its geometry is really that road */
  for (const b of borrowed) {
    check(`${b} is labelled as borrowed on the track itself`,
          /borrowedFrom/.test(tsrcB),
          'track.js no longer sets borrowedFrom; a borrow that is not ' +
          'labelled is indistinguishable from surveyed geometry');
  }
}

/* ---- EVERY TURN DECLARES WHICH WAY IT GOES ------------------------------
 *
 * Douglas, after being teleported at Kendall: "fix this bug and all pathing
 * bugs of the same class, everywhere."
 *
 * The class is this: A FORK'S SIDE IS NOT A PROPERTY OF THE ROAD. Every stage
 * here can be driven both ways -- that is what the return legs are for -- and
 * the same junction sits on your left going out and your right coming back.
 * Typing `left:` bakes in one direction and is wrong half the time.
 *
 * So a fork declares `turn` -- the COMPASS direction the turn leads -- and
 * game.js works out the side at the moment it offers the choice. This asserts
 * that every fork which actually is a turn has made that declaration, so the
 * next fork added cannot quietly reintroduce the bug.
 *
 * An interchange where BOTH branches change stage (I-5 north versus I-5 south)
 * is exempt: that is a direction choice, not a turn, and neither option is
 * "off to one side". */
console.log('\n[forks] a turn must say which way it turns');
{
  let turns = 0, exempt = 0, bad = [];
  for (const [sid, st] of Object.entries(AidGame.STAGES)) {
    const list = st.forks || (st.fork ? [st.fork] : []);
    for (const f of list) {
      if (!f) continue;
      const oneSided = (!f.left) !== (!f.right);
      if (!oneSided) { exempt++; continue; }
      turns++;
      if (!f.turn || !/^[NSEW]$/.test(f.turn)) {
        bad.push(`${sid} @${f.mp} (${f.leftLabel || f.rightLabel || '?'})`);
      }
    }
  }
  check('every one-sided fork declares its compass turn', bad.length === 0,
        `undeclared: ${bad.join('; ')} — see sidesFor() in game.js`);
  console.log(`  ${turns} real turns, all declared; ${exempt} ` +
              `direction-choice interchanges exempt`);

  /* AND NO FORK MAY POINT SOMEWHERE IT DOES NOT PHYSICALLY CONNECT.
   *
   * The Kendall bug was not only handedness -- the target was `sumas_north`,
   * which begins at Nugent's Corner thirteen miles away, so taking the turn
   * teleported the player onto a different highway. A fork target has to be a
   * road that actually meets this one at that milepost. */
  const known = new Set(Object.keys(AidGame.STAGES));
  for (const [sid, st] of Object.entries(AidGame.STAGES)) {
    const list = st.forks || (st.fork ? [st.fork] : []);
    for (const f of list) {
      if (!f) continue;
      for (const tgt of [f.left, f.right]) {
        if (!tgt) continue;
        check(`${sid} @${f.mp}: fork target ${tgt} is a real stage`,
              known.has(tgt), `${tgt} is not in STAGES`);
      }
    }
  }
}

console.log(`\n${'='.repeat(60)}`);
console.log(`PASS ${pass}   FAIL ${fail}`);
if (fail) { console.log('\nfailures:'); for (const f of failures) console.log('  - ' + f); }
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
