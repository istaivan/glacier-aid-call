/* smoke_kernel.mjs — prove the wasm instance can actually run a dispatch.
 *
 * The v0.50 showstopper was that ac_traffic_reset existed in the .c and in the
 * JS twin but was never re-exported by the wasm wrapper, so pressing SPACE at
 * the dispatch screen threw. A node --check pass cannot see that; only calling
 * the functions can. This does exactly what game.js startRun() does, against
 * the real live/aid_kernel.wasm.
 *
 *   node tools/smoke_kernel.mjs
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WASM = join(ROOT, 'live', 'aid_kernel.wasm');

// the same list kernel.js enforces at boot
const REQUIRED = [
  'ac_sim_reset', 'ac_set_vehicle', 'ac_set_surface', 'ac_sim_step', 'ac_land',
  'ac_get_speed', 'ac_get_lateral', 'ac_get_drift', 'ac_get_yaw',
  'ac_get_patient', 'ac_get_strain', 'ac_get_odo', 'ac_version',
  'ac_era_limit_mph', 'ac_pole_design', 'ac_pole_design_at', 'ac_era_vehicle',
  'ac_gear_count', 'ac_gear_top_mps', 'ac_gear_for_speed', 'ac_gear_rev',
  'ac_traffic_reset', 'ac_traffic_step', 'ac_traffic_count', 'ac_traffic_s',
  'ac_traffic_lat', 'ac_traffic_speed', 'ac_traffic_kind',
  'ac_traffic_behaviour', 'ac_traffic_take_hit',
  'ac_score', 'ac_rank', 'ac_mix', 'ac_surface_grip'
];

const buf = await readFile(WASM);
const { instance } = await WebAssembly.instantiate(buf, {});
const e = instance.exports;

let fail = 0;

const missing = REQUIRED.filter((n) => typeof e[n] !== 'function');
if (missing.length) {
  console.log('MISSING EXPORTS:');
  for (const m of missing) console.log('  - ' + m);
  fail++;
} else {
  console.log(`exports: all ${REQUIRED.length} required present`);
}

if (!missing.length) {
  console.log(`version: ${e.ac_version()}`);

  // ac_era_vehicle writes through five float* — hand it scratch, as kernel.js does
  const heap = e.__heap_base ? e.__heap_base.value : 1024;
  const f32 = () => new Float32Array(e.memory.buffer);
  e.ac_era_vehicle(5, heap, heap + 4, heap + 8, heap + 12, heap + 16);
  const a = f32(), o = heap >> 2;
  const v = { power: a[o], brake: a[o + 1], grip: a[o + 2],
              topSpeed: a[o + 3], mass: a[o + 4] };
  console.log('era 5 envelope:', JSON.stringify(v));
  if (!(v.topSpeed > 1)) { console.log('BAD ENVELOPE'); fail++; }

  // --- the exact sequence startRun() performs -----------------------------
  e.ac_set_vehicle(v.power, v.brake, v.grip, v.topSpeed, v.mass);
  e.ac_set_surface(0.16);
  e.ac_sim_reset(12);
  const startS = 38900;                       // ~MP 33, a real station
  e.ac_traffic_reset(1234, 5, startS, 22);
  console.log(`traffic_reset ok, count=${e.ac_traffic_count()}`);
  if (e.ac_traffic_count() !== 22) { console.log('BAD TRAFFIC COUNT'); fail++; }

  // --- and the frame loop -------------------------------------------------
  let s = startS, hits = 0;
  for (let i = 0; i < 1800; i++) {
    e.ac_sim_step(1 / 60, 1, 0, 0.05, 1 / 500, -0.04, 0.03, 0.9);
    s += e.ac_get_speed() / 60;
    e.ac_traffic_step(1 / 60, s, e.ac_get_lateral(), 1 / 500, 0.9);
    if (e.ac_traffic_take_hit() >= 0) hits++;
  }
  const gear = e.ac_gear_for_speed(5, e.ac_get_speed());
  console.log(`30 s run: speed=${e.ac_get_speed().toFixed(2)} m/s ` +
              `dist=${(s - startS).toFixed(0)} m gear=${gear + 1} ` +
              `rev=${e.ac_gear_rev(5, gear, e.ac_get_speed()).toFixed(3)} ` +
              `patient=${e.ac_get_patient().toFixed(3)} hits=${hits}`);
  console.log(`car0: s=${e.ac_traffic_s(0).toFixed(1)} ` +
              `lat=${e.ac_traffic_lat(0).toFixed(2)} ` +
              `v=${e.ac_traffic_speed(0).toFixed(2)} ` +
              `beh=${e.ac_traffic_behaviour(0)}`);
  console.log(`pole design @1961 MP27 = ${e.ac_pole_design_at(1961, 270)} ` +
              `(expect 9, the sideways E)`);
  if (e.ac_pole_design_at(1961, 270) !== 9) { console.log('BAD POLE VARIANT'); fail++; }
  console.log(`score=${e.ac_score(40, e.ac_get_patient(), s - startS, 3)} ` +
              `rank=${e.ac_rank(40, e.ac_get_patient(), 1)}`);
  if (!(e.ac_get_speed() > 1)) { console.log('RIG NEVER MOVED'); fail++; }
}

console.log(fail ? `\nSMOKE FAILED (${fail})` : '\nSMOKE OK');
process.exit(fail ? 1 : 0);
