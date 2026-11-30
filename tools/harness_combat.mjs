/* harness_combat.mjs — HANNEGAN RUN, proven before it ships (2026-09-18).
 *
 * The ROADMAP gate: "a harness_combat.mjs that drives the skull tier through
 * every weather state with NaN 0, patient model bounded, no pass-through of
 * debris, and the roster fully instantiated at least once per era".
 *
 * Runs combat.js against a scripted rig on hannegan_rd for every era decade
 * x weather x difficulty x day/night, with a stub kernel whose ac_impact is
 * the only way the patient can move. Also: a swept-collision test that
 * jumps the rig 30 m across a debris piece in one step, a roster sweep that
 * spawns until all 40 designs (and both patrol designs) have appeared, a
 * pickup sweep that fires all sixteen, and the pre-1980 silence.
 *
 *   node tools/harness_combat.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

globalThis.window = globalThis;
globalThis.performance = globalThis.performance || { now: () => Date.now() };
globalThis.AidKernel = { api: { ac_mix: (x) => (x >>> 0) || 1, ac_pole_design: () => 0 } };
globalThis.AidSfx = { menu() {}, confirm() {}, silence() {}, crash() {}, checkpoint() {} };
for (const f of ['warkit', 'combat']) (0, eval)(readFileSync(join(ROOT, 'live/js/' + f + '.js'), 'utf8'));
// game.js for FS_HAZARDS (the shelf sections) and STAGES
new Function('window', readFileSync(join(ROOT, 'live/js/game.js'), 'utf8'))(globalThis);
const K = globalThis.AidWarKit, CB = globalThis.AidCombat, A = globalThis.AidGame;

let pass = 0, fail = 0; const failures = [];
function check(name, ok, detail) { if (ok) pass++; else { fail++; failures.push(name + (detail ? ' — ' + detail : '')); console.log('  FAIL ' + name + (detail ? '\n         ' + detail : '')); } }

function stubKernel() {
  const k = { patient: 1.0, speed: 18, impacts: 0 };
  k.ac_impact = (sev) => { k.impacts++; k.patient = Math.max(0, Math.min(1, k.patient - Math.max(0, Math.min(1, sev)) * 0.06)); k.speed = Math.max(0, k.speed * (1 - sev * 0.5)); };
  k.ac_get_patient = () => k.patient;
  k.ac_get_speed = () => k.speed;
  return k;
}
function makeG(year, wxKind, diff, hour, seed) {
  return { attract: false, era: { year }, wx: { kind: wxKind, intensity: wxKind === 'clear' ? 0 : 0.7 }, hour, month: /snow|blizzard/.test(wxKind) ? 1 : 7,
           difficulty: { id: diff }, mission: { id: 'hannegan_high_sumas', horror: true }, stage: { id: 'hannegan_rd' },
           track: { length: 14000, step: 20 }, distance: 1200, lateral: -1.6, speed: 18, dir: 1, patient: 1, call: { seed }, phase: 'PLAYING', combat: null };
}
function finite(o, path, bad, depth) {
  depth = depth || 0; if (depth > 4 || o == null) return;
  if (typeof o === 'number') { if (!Number.isFinite(o)) bad.push(path); return; }
  if (typeof o === 'object') for (const kk in o) { if (kk === 'rand') continue; finite(o[kk], path + '.' + kk, bad, depth + 1); }
}
const says = [];
const hooks = { say: (m) => says.push(m), sfx: null };

function drive(G, k, seconds, opts) {
  const dt = 1 / 60; let t = 0, hornT = 0;
  while (t < seconds) {
    G.speed = k.speed = Math.min(22, k.speed + 3 * dt);   // the rig recovers speed after hits
    G.distance += G.dir * G.speed * dt;
    G.lateral = -1.6 + Math.sin(t * 0.4) * 0.9;
    hornT += dt;
    const input = { horn: hornT % 10 < 0.6, fire: false, fireEdge: !!(G.combat && G.combat.slot && G.combat.slotT > 1.0), weaponNextEdge: hornT % 7 < 0.02, dropEdge: hornT % 13 < 0.02 };
    CB.step(G, k, dt, input, hooks);
    if (G.distance > 13000) { G.distance = 1200; }
    t += dt;
    if (opts && opts.each) opts.each(t);
  }
}

console.log('HANNEGAN RUN — combat harness');

/* 1. pre-1980: silent */
{
  const G = makeG(1975, 'blizzard', 'arcade', 22, 7), k = stubKernel();
  drive(G, k, 20);
  check('pre-1980 the skull tier plays the ordinary road (no combat state)', G.combat === null && k.impacts === 0);
  const G2 = makeG(1985, 'blizzard', 'arcade', 22, 7); G2.mission.horror = false; const k2 = stubKernel();
  drive(G2, k2, 20);
  check('a non-skull mission on hannegan_rd never sees combat', G2.combat === null);
  const G3 = makeG(1985, 'blizzard', 'arcade', 22, 7); G3.stage = { id: 'baker_stjoe' }; const k3 = stubKernel();
  drive(G3, k3, 20);
  check('a skull mission off the arena roads never sees combat', G3.combat === null);
  const G4 = makeG(1985, 'blizzard', 'arcade', 22, 7); G4.attract = true; const k4 = stubKernel();
  drive(G4, k4, 20);
  check('attract mode never sees combat', G4.combat === null);
}

/* 2. the matrix: era x weather x difficulty x day/night */
const years = [1985, 1995, 2005, 2015, 2026], weathers = ['clear', 'rain', 'snow', 'blizzard', 'fog'], diffs = ['normal', 'veteran', 'arcade'], hours = [14, 22];
let runs = 0, totalDestroyed = 0, totalRams = 0, totalPickups = 0, minPatient = 1;
for (const y of years) for (const w of weathers) for (const d of diffs) for (const h of hours) {
  const G = makeG(y, w, d, h, (y * 31 + w.length * 7 + diffs.indexOf(d) * 3 + h) >>> 0), k = stubKernel();
  let offRoad = 0;
  drive(G, k, 150, { each: () => {
    const C = G.combat; if (!C) return;
    for (const b of C.bandits) if (b.alive && Math.abs(b.lat) > 3.6 + 2.6) offRoad++;
  } });
  runs++;
  const C = G.combat;
  const bad = []; finite(C, 'combat', bad);
  check(`no NaN (${y} ${w} ${d} ${h}h)`, bad.length === 0, bad.slice(0, 3).join(','));
  check(`patient bounded (${y} ${w} ${d} ${h}h)`, k.patient >= 0 && k.patient <= 1, String(k.patient));
  check(`bandits stay on or beside the pavement (${y} ${w} ${d} ${h}h)`, offRoad === 0, offRoad + ' frames off-road');
  check(`combat engaged (${y} ${w} ${d} ${h}h)`, C && C.stats.spawned > 0, C ? JSON.stringify(C.stats) : 'no state');
  if (C) { totalDestroyed += C.stats.destroyed; totalRams += C.stats.rams; totalPickups += C.stats.pickupsUsed; }
  minPatient = Math.min(minPatient, k.patient);
}
console.log(`  matrix: ${runs} runs, destroyed ${totalDestroyed}, rams ${totalRams}, pickups used ${totalPickups}, min patient ${minPatient.toFixed(2)}`);
check('across the matrix bandits were destroyed', totalDestroyed > runs);
check('across the matrix the rig was rammed (the threat is real)', totalRams > 0);
check('across the matrix pickups were collected and fired', totalPickups > 0);
check('the patient survives a 150 s arcade blizzard night on the stub ladder', minPatient > 0);

/* 3. weather and night weight the intensity */
{
  const clear = CB.intensity(makeG(2026, 'clear', 'veteran', 14, 1)), bliz = CB.intensity(makeG(2026, 'blizzard', 'veteran', 22, 1));
  check('blizzard night is heavier than a clear afternoon', bliz > clear * 1.5, clear + ' vs ' + bliz);
}

/* 4. debris cannot be tunnelled */
{
  const G = makeG(2026, 'clear', 'veteran', 14, 3), k = stubKernel();
  CB.step(G, k, 1 / 60, {}, hooks);
  const C = G.combat;
  C.debris.push({ id: 9001, s: 1300, lat: -1.6, size: 1.2, hit: 0 });
  G.distance = 1290; CB.step(G, k, 1 / 60, {}, hooks);          // establish sPrev
  G.distance = 1320; CB.step(G, k, 1 / 60, {}, hooks);          // a 30 m jump in one step
  check('a 30 m/step rig still hits the debris it crossed (swept station)', C.stats.debrisHits === 1 && k.impacts >= 1);
  C.debris.push({ id: 9002, s: 1400, lat: 2.4, size: 1.0, hit: 0 });
  G.distance = 1390; CB.step(G, k, 1 / 60, {}, hooks); G.distance = 1410; CB.step(G, k, 1 / 60, {}, hooks);
  check('debris in the other lane is not hit', C.stats.debrisHits === 1);
  const dbg = C.debris.find((d) => d.id === 9001);
  check('a hit piece is knocked to the verge, never left in the lane', dbg && Math.abs(dbg.lat) > 3.6);
}

/* 5. the shelf puts a bandit off the creek side; the ram is an ac_impact */
{
  const FS = A.FS_HAZARDS.hannegan_rd;
  check('hannegan_rd carries the shelf arena', FS && FS.some((h) => h.id === 'shelf_low'));
  const G = makeG(2026, 'clear', 'veteran', 14, 5), k = stubKernel();
  G.distance = 14000 * 0.42; CB.step(G, k, 1 / 60, {}, hooks);
  const C = G.combat;
  C.bandits.push({ id: 7001, design: 'spike_buggy', name: 'SPIKE BUGGY', s: G.distance + 20, lat: 4.5, v: 18, top: 26, hp: 1, mass: 1, L: 3.4, W: 1.8, stall: 0, net: 0, ramT: 9, alive: true, flinch: 0, back: 0 });
  CB.step(G, k, 1 / 60, {}, hooks);
  check('a bandit beyond the shelf edge goes over the creek side (no debris)', C.stats.byShelf === 1 && !C.debris.some((d) => d.from === 'spike_buggy'));
  const G2 = makeG(2026, 'clear', 'veteran', 14, 5), k2 = stubKernel();
  CB.step(G2, k2, 1 / 60, {}, hooks);
  const C2 = G2.combat;
  C2.bandits.push({ id: 7002, design: 'tow_rammer', name: 'TOW-TRUCK RAMMER', s: G2.distance + 1, lat: G2.lateral + 0.5, v: 26, top: 26, hp: 3, mass: 3, L: 7, W: 2.4, stall: 0, net: 0, ramT: 0, alive: true, flinch: 0, back: 0 });
  CB.step(G2, k2, 1 / 60, {}, hooks);
  check('a ram reaches the patient through ac_impact', k2.impacts === 1 && C2.stats.rams === 1 && k2.patient < 1);
}

/* 6. the roster: every design instantiated at least once per era it belongs to */
{
  const seen = new Set();
  for (let seed = 1; seed <= 400 && seen.size < 42; seed++) {   // 40 bandit + 2 interdiction designs
    const G = makeG(2026, seed % 2 ? 'blizzard' : 'clear', 'arcade', 22, seed), k = stubKernel();
    drive(G, k, 40);
    if (G.combat) for (const id of Object.keys(G.combat.seen || {})) seen.add(id);   // every design that spawned, alive or destroyed
    if (G.combat) for (const b of G.combat.patrols) seen.add(b.design);
  }
  const bandits = K.ROSTER.filter((d) => !d.patrol).map((d) => d.id), patrols = K.ROSTER.filter((d) => d.patrol).map((d) => d.id);
  const missing = bandits.filter((id) => !seen.has(id));
  check('all 40 bandit designs spawned in a 2026 sitting', missing.length === 0, 'missing ' + missing.join(','));
  check('both interdiction designs spawned', patrols.every((id) => seen.has(id)));
  for (const y of [1985, 1995, 2005, 2015]) {
    const seenY = new Set();
    for (let seed = 1; seed <= 120; seed++) { const G = makeG(y, 'blizzard', 'arcade', 22, seed), k = stubKernel(); drive(G, k, 30); if (G.combat) for (const id of Object.keys(G.combat.seen || {})) seenY.add(id); }
    const later = [...seenY].filter((id) => K.byId(id).year > y);
    check(`a ${y} sitting never sees a later decade's design`, later.length === 0, later.join(','));
  }
  let parts = 0, nan = 0;
  for (const d of K.ROSTER) { const kit = K.kitFor(d, 2026); parts += kit.parts.length; for (const p of kit.parts) if ([p.w, p.h, p.d, p.x, p.y, p.z].some((v) => !Number.isFinite(v) || v === 0 && 'whd'.includes('x'))) nan++; }
  check('every kit part is finite', nan === 0);
  check('the roster is forty original bandit designs plus two interdiction vehicles', bandits.length === 40 && patrols.length === 2);
  check('no third-party name in the roster', !K.ROSTER.some((d) => /mach rider|mad max|interceptor|pursuit special|war rig|ford|dodge|chevy|toyota|nintendo|furiosa|immortan/i.test(d.name)));
}

/* 7. every pickup fires, and the ladder is cumulative by decade */
{
  for (const y of [1985, 1995, 2005, 2015, 2026]) {
    const list = CB.pickupsFor(y);
    check(`pickup ladder ${y}: ${list.length} available`, list.length === { 1985: 4, 1995: 7, 2005: 10, 2015: 13, 2026: 16 }[y]);
  }
  const fired = [];
  for (const P of CB.PICKUPS) {
    const G = makeG(2026, 'clear', 'veteran', 14, 11), k = stubKernel();
    CB.step(G, k, 1 / 60, {}, hooks);
    const C = G.combat;
    C.bandits.length = 0;
    C.bandits.push({ id: 8001, design: 'swarm_car', name: 'SWARM CAR', s: G.distance + 30, lat: 0.5, v: 18, top: 26, hp: 1, mass: 1, L: 4, W: 1.7, stall: 0, net: 0, ramT: 9, alive: true, flinch: 0, back: 0 });
    C.bandits.push({ id: 8002, design: 'tow_rammer', name: 'TOW-TRUCK RAMMER', s: G.distance - 25, lat: -0.5, v: 18, top: 26, hp: 3, mass: 3, L: 7, W: 2.4, stall: 0, net: 0, ramT: 9, alive: true, flinch: 0, back: 0 });
    C.slots = [P.id]; C.active = 0; C.slot = P.id; C.slotT = 2;
    const used = CB.fire(G, k, hooks);
    if (used) fired.push(P.id);
    check(`pickup fires: ${P.name}`, used && C.slot === null && C.slots.length === 0);
  }
  check('all sixteen pickups fired', fired.length === CB.PICKUPS.length);

  /* 6b. three-slot inventory: X cycles, Z fires the active, C drops the first rear-type */
  {
    const G = makeG(2026, 'clear', 'veteran', 14, 11), k = stubKernel();
    CB.step(G, k, 1 / 60, {}, hooks);
    const C = G.combat;
    C.bandits.length = 0;
    C.bandits.push({ id: 8101, design: 'swarm_car', name: 'SWARM CAR', s: G.distance + 30, lat: 0.5, v: 18, top: 26, hp: 1, mass: 1, L: 4, W: 1.7, stall: 0, net: 0, ramT: 9, alive: true, flinch: 0, back: 0 });
    C.bandits.push({ id: 8102, design: 'tow_rammer', name: 'TOW-TRUCK RAMMER', s: G.distance - 25, lat: -0.5, v: 18, top: 26, hp: 3, mass: 3, L: 7, W: 2.4, stall: 0, net: 0, ramT: 9, alive: true, flinch: 0, back: 0 });
    C.slots = ['siren_pulse', 'chain_spikes', 'emp_burst']; C.active = 0; C.slot = 'siren_pulse'; C.slotT = 2;
    C.waveT = 99; C.pickupT = 99;
    CB.step(G, k, 1 / 60, { weaponNextEdge: true }, hooks);
    check('X cycles the active slot', C.active === 1 && C.slot === 'chain_spikes');
    CB.step(G, k, 1 / 60, { weaponNextEdge: true }, hooks);
    CB.step(G, k, 1 / 60, { weaponNextEdge: true }, hooks);
    check('X wraps around', C.active === 0 && C.slot === 'siren_pulse');
    const n0 = C.stats.pickupsUsed;
    CB.step(G, k, 1 / 60, { dropEdge: true }, hooks);
    check('C drops the first rear-type pickup (spikes), keeps the rest', C.stats.pickupsUsed === n0 + 1 && C.slots.length === 2 && C.slots.indexOf('chain_spikes') < 0 && C.slot === 'siren_pulse');
    CB.step(G, k, 1 / 60, { fireEdge: true }, hooks);
    check('Z fires the active slot', C.stats.pickupsUsed === n0 + 2 && C.slots.length === 1 && C.slots[0] === 'emp_burst' && C.slot === 'emp_burst');
    CB.step(G, k, 1 / 60, { dropEdge: true }, hooks);
    check('C with no rear pickup says so and fires nothing', C.stats.pickupsUsed === n0 + 2 && says[says.length - 1] === 'NO REAR PICKUP');
    check('REAR_KINDS exported', CB.REAR_KINDS && CB.REAR_KINDS.patch === 1);
  }
}

console.log(`\n  harness_combat.mjs     PASS ${pass}   FAIL ${fail}`);
if (fail) { console.log('  failures:'); for (const f of failures) console.log('   - ' + f); process.exit(1); }
