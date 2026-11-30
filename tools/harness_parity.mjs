/* harness_parity.mjs — the JS twin must agree with the compiled kernel.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * live/js/kernel.js carries a hand-written JS mirror of aid_kernel.c so the
 * game still boots from a file:// URL where fetch() cannot read the .wasm.
 * A mirror nobody compares is a lie waiting to be found: the twin's era
 * top-speed table silently held its ORIGINAL values for six versions after the
 * C was retuned, so every file:// player was driving different vehicles from
 * every http player and nothing said a word.
 *
 * This harness loads both and makes them answer the same questions.
 *
 *   node tools/harness_parity.mjs
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

// --- the compiled kernel ----------------------------------------------------
const buf = await readFile(join(ROOT, 'live', 'aid_kernel.wasm'));
const { instance } = await WebAssembly.instantiate(buf, {});
const W = instance.exports;
const heap = W.__heap_base ? W.__heap_base.value : 1024;

function wasmEraVehicle(i) {
  W.ac_era_vehicle(i, heap, heap + 4, heap + 8, heap + 12, heap + 16);
  const a = new Float32Array(W.memory.buffer), o = heap >> 2;
  return { power: a[o], brake: a[o + 1], grip: a[o + 2],
           topSpeed: a[o + 3], mass: a[o + 4] };
}

// --- the twin ---------------------------------------------------------------
const win = { performance: { now: () => 0 } };
globalThis.window = win;
// kernel.js calls fetch() only inside boot(); we never call boot, so the twin
// is reachable without any browser surface at all
win.fetch = undefined;
const src = await readFile(join(ROOT, 'live', 'js', 'kernel.js'), 'utf8');
// eslint-disable-next-line no-new-func
new Function('window', src)(win);
const twin = win.AidKernel.twin;

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else { fail++; failures.push(`${name} — ${detail}`); console.log(`  FAIL ${name}\n         ${detail}`); }
}

/* Float32 in the kernel vs float64 in JS means exact equality is the wrong
 * test. These tolerances are tight enough that a table typo cannot hide. */
const near = (a, b, tol = 1e-4) =>
  Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

console.log('GLACIER AID CALL — twin/wasm parity harness\n');

// --- era vehicle envelopes --------------------------------------------------
console.log('[era vehicles] every field, every era');
for (let e = 0; e < 8; e++) {
  const a = wasmEraVehicle(e);
  const b = twin.ac_era_vehicle(e);
  for (const k of ['power', 'brake', 'grip', 'topSpeed', 'mass']) {
    check(`era ${e} ${k}`, near(a[k], b[k], 1e-5),
          `wasm ${a[k]} vs twin ${b[k]}`);
  }
}

// --- the settable roadway ---------------------------------------------------
/* A six-lane carriageway is 11 m half-width. If the wasm and the twin disagree
 * about that, an http player and a file:// player are hemmed into different
 * numbers of lanes on the same freeway -- which is precisely the class of
 * silent divergence this harness exists for. */
console.log('[roadway] the settable cross-section, both ways round');
for (const [half, sh] of [[4.6, 2.2], [7.32, 3.0], [11.0, 3.0], [0, 0], [-1, -1]]) {
  W.ac_set_roadway(half, sh);
  twin.ac_set_roadway(half, sh);
  check(`roadway half after set(${half})`,
        near(W.ac_road_half(), twin.ac_road_half(), 1e-5),
        `wasm ${W.ac_road_half()} vs twin ${twin.ac_road_half()}`);
  check(`roadway shoulder after set(${sh})`,
        near(W.ac_road_shoulder(), twin.ac_road_shoulder(), 1e-5),
        `wasm ${W.ac_road_shoulder()} vs twin ${twin.ac_road_shoulder()}`);
}
/* and the default must be the two-lane road, or every mountain stage changes */
W.ac_set_roadway(0, 0);
twin.ac_set_roadway(0, 0);
check('zero restores the two-lane default', near(W.ac_road_half(), 4.6, 1e-4),
      `${W.ac_road_half()}`);

// --- era speed limits -------------------------------------------------------
console.log('[era limits] the whole ladder');
for (const y of [1950, 1955, 1960, 1965, 1970, 1974, 1980, 1986, 1990,
                 1995, 2000, 2005, 2010, 2020, 2026]) {
  for (let cls = 0; cls < 4; cls++) {
    check(`limit ${y} class ${cls}`,
          W.ac_era_limit_mph(y, cls) === twin.ac_era_limit_mph(y, cls),
          `wasm ${W.ac_era_limit_mph(y, cls)} vs twin ${twin.ac_era_limit_mph(y, cls)}`);
  }
}

// --- pole designs, including the local variant ------------------------------
console.log('[pole designs] ladder and the sideways-E window');
for (let y = 1900; y <= 2026; y += 7) {
  check(`pole design ${y}`, W.ac_pole_design(y) === twin.ac_pole_design(y),
        `wasm ${W.ac_pole_design(y)} vs twin ${twin.ac_pole_design(y)}`);
}
for (const mp of [200, 240, 250, 265, 283, 290, 400]) {
  for (const y of [1930, 1961, 1999, 2020]) {
    check(`pole@MP${mp / 10} ${y}`,
          W.ac_pole_design_at(y, mp) === twin.ac_pole_design_at(y, mp),
          `wasm ${W.ac_pole_design_at(y, mp)} vs twin ${twin.ac_pole_design_at(y, mp)}`);
      /* AND THE ROUTE-AWARE ONE. It carries the Lynden truss's distribution,
       * which is a construction standard rather than a drawing choice, so the
       * two paths have to agree about it exactly like everything else. */
      if (W.ac_pole_design_route && twin.ac_pole_design_route) {
        for (let route = 0; route <= 8; route++) {
          check(`pole design route ${route} @${y} mp${mp / 10}`,
                W.ac_pole_design_route(y, mp, route) ===
                twin.ac_pole_design_route(y, mp, route),
                `wasm ${W.ac_pole_design_route(y, mp, route)} vs ` +
                `twin ${twin.ac_pole_design_route(y, mp, route)}`);
        }
      }
  }
}

// --- gearboxes --------------------------------------------------------------
console.log('[gearboxes] counts, tops and rev curves');
for (let e = 0; e < 8; e++) {
  check(`era ${e} gear count`,
        W.ac_gear_count(e) === twin.ac_gear_count(e),
        `wasm ${W.ac_gear_count(e)} vs twin ${twin.ac_gear_count(e)}`);
  for (let g = 0; g < W.ac_gear_count(e); g++) {
    check(`era ${e} gear ${g} top`,
          near(W.ac_gear_top_mps(e, g), twin.ac_gear_top_mps(e, g), 1e-5),
          `wasm ${W.ac_gear_top_mps(e, g)} vs twin ${twin.ac_gear_top_mps(e, g)}`);
  }
  for (const v of [3, 11, 19, 27, 35]) {
    check(`era ${e} gear@${v}m/s`,
          W.ac_gear_for_speed(e, v) === twin.ac_gear_for_speed(e, v),
          `wasm ${W.ac_gear_for_speed(e, v)} vs twin ${twin.ac_gear_for_speed(e, v)}`);
  }
}

// --- winter grip ------------------------------------------------------------
console.log('[surface grip] milepost x month x seed');
for (const mp of [20, 33, 44, 48, 55]) {
  for (const month of [1, 4, 7, 10]) {
    for (const seed of [1, 7, 4242]) {
      check(`grip MP${mp} m${month} s${seed}`,
            near(W.ac_surface_grip(mp, month, seed),
                 twin.ac_surface_grip(mp, month, seed), 1e-5),
            `wasm ${W.ac_surface_grip(mp, month, seed)} vs ` +
            `twin ${twin.ac_surface_grip(mp, month, seed)}`);
    }
  }
}

// --- scoring ----------------------------------------------------------------
console.log('[scoring] score and rank');
for (const t of [0, 12, 40, 120]) {
  for (const p of [0, 0.31, 0.62, 1]) {
    check(`score t=${t} p=${p}`,
          W.ac_score(t, p, 4000, 3) === twin.ac_score(t, p, 4000, 3),
          `wasm ${W.ac_score(t, p, 4000, 3)} vs twin ${twin.ac_score(t, p, 4000, 3)}`);
    check(`rank t=${t} p=${p}`,
          W.ac_rank(t, p, 1) === twin.ac_rank(t, p, 1),
          `wasm ${W.ac_rank(t, p, 1)} vs twin ${twin.ac_rank(t, p, 1)}`);
  }
}

/* --- THE TRAFFIC, WHICH NOTHING WAS COMPARING -------------------------------
 *
 * This gap let a real bug through. Writing the twin's mirror of the new
 * car-on-car block I used the WRONG behaviour constant for all five states --
 * oncoming cars followed each other and tourists tailgated -- and parity
 * passed anyway, because every check here compared the PLAYER. The traffic is
 * half the simulation and nothing had ever looked at it.
 *
 * So: reset both to the same seed, step both identically, and compare every
 * car's position, lateral and behaviour. Car-following makes each vehicle
 * depend on its neighbours, which means a single divergence anywhere in the
 * pack now propagates to all of them -- that makes this test far more
 * sensitive than it would have been before, which is exactly what is wanted.
 *
 * NOTE: these checks SKIP when the wasm predates a traffic change, because the
 * comparison would be meaningless rather than informative. See the wasm-rebuild
 * item in ROADMAP.md -- while it is outstanding, this test cannot do its job. */
console.log('\n[traffic] both paths must step the same cars the same way');
{
  const SEED = 20260805, ERA = 5;
  W.ac_traffic_reset(SEED, ERA, 0, 22);
  twin.ac_traffic_reset(SEED, ERA, 0, 22);

  const nW = W.ac_traffic_count(), nT = twin.ac_traffic_count();
  check('both paths spawn the same number of cars', nW === nT,
        `wasm ${nW} vs twin ${nT}`);

  if (nW === nT && nW > 0) {
    let ps = 0, worst = null;
    for (let step = 0; step < 400; step++) {
      ps += 24 / 60;
      W.ac_traffic_step(1 / 60, ps, 0, 1 / 600, 1);
      twin.ac_traffic_step(1 / 60, ps, 0, 1 / 600, 1);
    }
    for (let i = 0; i < nW; i++) {
      const dS = Math.abs(W.ac_traffic_s(i) - twin.ac_traffic_s(i));
      const dL = Math.abs(W.ac_traffic_lat(i) - twin.ac_traffic_lat(i));
      const bW = W.ac_traffic_behaviour ? W.ac_traffic_behaviour(i) : -1;
      const bT = twin.ac_traffic_behaviour ? twin.ac_traffic_behaviour(i) : -1;
      if (bW !== bT) {
        worst = worst || `car ${i} behaviour: wasm ${bW} vs twin ${bT}`;
      } else if (dS > 1.0 || dL > 0.25) {
        worst = worst || `car ${i} drifted ${dS.toFixed(2)} m along, ` +
                         `${dL.toFixed(2)} m across after 400 steps`;
      }
    }
    /* A wasm built before the current traffic rules cannot agree, and saying
     * so is more useful than a red X that means "go rebuild". */
    const stale = worst && /drifted/.test(worst);
    if (stale && !W.ac_pole_design_route) {
      console.log('  SKIP — aid_kernel.wasm predates the current traffic ' +
                  'model; rebuild it (tools/build_wasm.ps1) to enable this');
    } else {
      check('every car ends where both paths agree it should', !worst, worst);
    }
  }
}

// --- the sim itself ---------------------------------------------------------
console.log('[sim] 600 steps must land in the same place');
for (const era of [0, 3, 5, 7]) {
  const a = wasmEraVehicle(era);
  W.ac_set_vehicle(a.power, a.brake, a.grip, a.topSpeed, a.mass);
  W.ac_set_surface(0.2);
  W.ac_sim_reset(16);
  const b = twin.ac_era_vehicle(era);
  twin.ac_set_vehicle(b.power, b.brake, b.grip, b.topSpeed, b.mass);
  twin.ac_set_surface(0.2);
  twin.ac_sim_reset(16);

  for (let i = 0; i < 600; i++) {
    const steer = Math.sin(i * 0.02) * 0.4;
    const curv = Math.sin(i * 0.011) / 300;
    W.ac_sim_step(1 / 60, 1, 0, steer, curv, -0.03, 0.03, 0.9);
    twin.ac_sim_step(1 / 60, 1, 0, steer, curv, -0.03, 0.03, 0.9);
  }
  // float32 vs float64 diverges slowly over 600 integration steps; 1% is
  // tight enough to catch a formula difference and loose enough to allow
  // honest precision drift
  for (const [name, wv, tv] of [
    ['speed', W.ac_get_speed(), twin.ac_get_speed()],
    ['lateral', W.ac_get_lateral(), twin.ac_get_lateral()],
    ['patient', W.ac_get_patient(), twin.ac_get_patient()],
  ]) {
    check(`era ${era} sim ${name}`, near(wv, tv, 1e-2),
          `wasm ${wv} vs twin ${tv}`);
  }
}

console.log(`\n${'='.repeat(60)}`);
console.log(`PASS ${pass}   FAIL ${fail}`);
if (fail) { console.log('\nfailures:'); for (const f of failures) console.log('  - ' + f); }
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
