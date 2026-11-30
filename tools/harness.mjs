/* harness.mjs — can this thing actually be driven?
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * The smoke test proved the kernel's functions exist and return numbers. It
 * did not ask the only question that matters: CAN A COMPETENT DRIVER HOLD THE
 * ROAD? It could not, and the evidence was sitting in the smoke output all
 * along — 30 s of full throttle covering 763 m, because the rig drifted onto
 * the gravel at second four and ploughed the rest of the way.
 *
 * So this harness drives. It runs an autopilot modelled on a decent player
 * (look ahead, read the curve, slow to a speed the corner allows, hold the
 * line) over the REAL track data, for every era, and asserts on the result.
 *
 * The assertions encode what "an OutRun-like driving game" actually means:
 *
 *   1. HOLDABLE     a competent line never leaves the asphalt
 *   2. FAST         the run averages arcade speed, not delivery-van speed
 *   3. COMPLETABLE  the stage finishes inside a plausible clock
 *   4. RESPONSIVE   steering authority beats the corner at sane speeds
 *   5. PUNISHING    but only when you deserve it — the patient survives a
 *                   clean line and suffers a reckless one
 *   6. DETERMINISTIC same seed, same run, bit for bit
 *   7. FRAME-RATE   60 Hz and 30 Hz produce the same drive
 *   8. FINITE       no NaN, ever, anywhere
 *
 * Usage:  node tools/harness.mjs [--era N] [--verbose]
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const VERBOSE = argv.includes('--verbose');

const ROAD_HALF = 4.6;          // must match aid_kernel.c
const SHOULDER = 2.2;

// ---------------------------------------------------------------- loading --
const wasmBuf = await readFile(join(ROOT, 'live', 'aid_kernel.wasm'));
const { instance } = await WebAssembly.instantiate(wasmBuf, {});
const K = instance.exports;

const trackJson = JSON.parse(
  await readFile(join(ROOT, 'live', 'data', 'track_baker_stjoe.json'), 'utf8'));

const N = trackJson.count;
const STEP = trackJson.stepM;
const curv = new Float32Array(N);
const grade = new Float32Array(N);
const bank = new Float32Array(N);
for (let i = 0; i < N; i++) {
  curv[i] = trackJson.curv[i] / 100000;
  grade[i] = trackJson.grade[i] / 10000;
  bank[i] = trackJson.bank[i] / 10000;
}
const LENGTH = trackJson.lengthM;

function sampleAt(m) {
  const f = Math.max(0, Math.min(N - 1.001, m / STEP));
  const i = f | 0, t = f - i, j = Math.min(i + 1, N - 1);
  return {
    curv: curv[i] + (curv[j] - curv[i]) * t,
    grade: grade[i] + (grade[j] - grade[i]) * t,
    bank: bank[i] + (bank[j] - bank[i]) * t,
  };
}

function envelope(era) {
  const heap = K.__heap_base ? K.__heap_base.value : 1024;
  K.ac_era_vehicle(era, heap, heap + 4, heap + 8, heap + 12, heap + 16);
  const a = new Float32Array(K.memory.buffer), o = heap >> 2;
  return { power: a[o], brake: a[o + 1], grip: a[o + 2],
           topSpeed: a[o + 3], mass: a[o + 4] };
}

// ------------------------------------------------------------- autopilot --
/* A decent player, not a perfect one. Looks a couple of seconds up the road,
 * finds the worst corner in that window, works out what speed it allows, and
 * gets there. Holds the centre of its lane. Deliberately NOT a solver — if
 * this can drive the road, a human can. */
function makeDriver(latBudget = 6.5) {
  return function drive(s, v, lateral) {
    const look = Math.max(60, v * 2.6);
    let worst = 0;
    for (let d = 0; d < look; d += STEP) {
      const k = Math.abs(sampleAt(s + d).curv);
      if (k > worst) worst = k;
    }
    // v_target = sqrt(a_lat / k)
    const target = worst > 1e-5
      ? Math.min(120, Math.sqrt(latBudget / worst))
      : 120;

    let throttle = 0, brake = 0;
    if (v < target - 1.5) throttle = 1;
    else if (v > target + 1.5) brake = Math.min(1, (v - target) / 8);
    else throttle = 0.45;

    // hold the middle of the descending lane
    const want = -2.2;
    const err = want - lateral;
    const steer = Math.max(-1, Math.min(1, err * 0.55));
    return { throttle, brake, steer };
  };
}

// ------------------------------------------------------------------- run --
function runStage(opts = {}) {
  const era = opts.era ?? 5;
  const seed = opts.seed ?? 1234;
  const hz = opts.hz ?? 60;
  const month = opts.month ?? 7;
  const startS = opts.startS ?? 0;
  const driver = opts.driver ?? makeDriver();
  const traffic = opts.traffic ?? true;
  const maxSeconds = opts.maxSeconds ?? 900;

  const v0 = envelope(era);
  K.ac_set_vehicle(v0.power, v0.brake, v0.grip, v0.topSpeed, v0.mass);
  K.ac_set_surface(0.16);
  K.ac_sim_reset(14);
  if (traffic) K.ac_traffic_reset(seed, era, startS, 22);

  const dt = 1 / hz;
  let s = startS, t = 0;
  let offRoadTime = 0, worstOff = 0, hits = 0;
  let vSum = 0, vN = 0, vMax = 0;
  let nan = false;
  const steps = Math.ceil(maxSeconds * hz);

  for (let n = 0; n < steps; n++) {
    const road = sampleAt(s);
    const v = K.ac_get_speed();
    const lat = K.ac_get_lateral();
    if (!Number.isFinite(v) || !Number.isFinite(lat)) { nan = true; break; }

    const grip = K.ac_surface_grip(57.2 - s / 1609.344, month, seed);
    const inp = driver(s, v, lat);
    K.ac_sim_step(dt, inp.throttle, inp.brake, inp.steer,
                  road.curv, road.grade, road.bank, grip);
    s += K.ac_get_speed() * dt;
    t += dt;

    if (traffic) {
      K.ac_traffic_step(dt, s, K.ac_get_lateral(), road.curv, grip);
      if (K.ac_traffic_take_hit() >= 0) hits++;
    }

    const off = Math.abs(K.ac_get_lateral()) - ROAD_HALF;
    if (off > 0) { offRoadTime += dt; if (off > worstOff) worstOff = off; }
    const vv = K.ac_get_speed();
    vSum += vv; vN++;
    if (vv > vMax) vMax = vv;

    if (s >= LENGTH - 40) break;
  }

  return {
    era, seed, hz,
    finished: s >= LENGTH - 40,
    seconds: t,
    distance: s - startS,
    avgSpeed: vN ? vSum / vN : 0,
    maxSpeed: vMax,
    offRoadTime, offRoadPct: t ? offRoadTime / t : 0,
    worstOff,
    hits,
    patient: K.ac_get_patient(),
    nan,
  };
}

// ------------------------------------------------------------------ util --
let pass = 0, fail = 0;
const failures = [];

function check(name, ok, detail) {
  if (ok) { pass++; if (VERBOSE) console.log(`  ok   ${name}`); }
  else { fail++; failures.push(`${name} — ${detail}`); console.log(`  FAIL ${name}\n         ${detail}`); }
}

const mph = (v) => (v * 2.23694).toFixed(1);

// ============================================================ THE TESTS ====
console.log('GLACIER AID CALL — driving harness');
console.log(`track: ${(LENGTH / 1000).toFixed(2)} km, ${N} stations\n`);

// --- 4. RESPONSIVE: can steering beat the corner at all? --------------------
console.log('[responsiveness] steering authority vs centrifugal push');
{
  // The hard question: at a given speed on a given radius, does full lock
  // produce more lateral acceleration than the corner takes away? If not, the
  // corner is simply undriveable at that speed and no player input matters.
  const era = 5;
  const v0 = envelope(era);
  const cases = [
    { R: 400, v: 30 }, { R: 200, v: 22 }, { R: 120, v: 17 },
    { R: 80, v: 14 }, { R: 40, v: 10 },
  ];
  for (const c of cases) {
    K.ac_set_vehicle(v0.power, v0.brake, v0.grip, v0.topSpeed, v0.mass);
    K.ac_set_surface(0.16);
    K.ac_sim_reset(c.v);
    // hold full opposite lock into the curve for 3 s and see where we end up
    let lat = 0;
    for (let i = 0; i < 180; i++) {
      K.ac_sim_step(1 / 60, 0.5, 0, 1.0, -1 / c.R, 0, 0.04, 1.0);
      lat = K.ac_get_lateral();
    }
    const held = lat > -(ROAD_HALF);
    check(`R=${c.R}m @ ${mph(c.v)}mph holdable at full lock`,
          held, `drifted to lateral ${lat.toFixed(2)} m (road half-width ${ROAD_HALF})`);
  }
}

/* THE BENCHMARK.
 *
 * I called 92.86 km "not an arcade course" and proposed chopping the road up.
 * Douglas corrected me: his mother drove EMT on this route and made the run in
 * 28 minutes. The arithmetic backs him and not me —
 *
 *   Glacier (MP 33) to St Joseph is 33.0 mi. In 28 min that is 70.7 mph.
 *   Artist Point to St Joseph in 28 min would be 122.6 mph, which is not a
 *   thing anyone did, so the 28-minute run was the Glacier leg.
 *
 * The autopilot averages 60-64 mph. The sim's pace was already in the right
 * neighbourhood — slightly conservative against a hot run, which is correct
 * for an autopilot that is deliberately not a solver. What was wrong was the
 * 900-second cap in this file asserting that a 33-mile drive should finish in
 * fifteen minutes. The road is real and it stays. The caps below are sized to
 * the real thing. */
const BENCHMARK_MPH = 70.7;   // Glacier -> St Joseph in 28 minutes

console.log('\n[benchmark] the real-world reference');
{
  const glacierM = (57.2 - 33.0) * 1609.344;   // where MP 33 sits on our track
  console.log(`  Glacier is at ${(glacierM / 1000).toFixed(1)} km along the route`);
  console.log(`  MP 33 -> MP 0 is 33.0 mi; 28 min => ${BENCHMARK_MPH} mph average`);
}

// --- 1/2/3. the full descent, every era ------------------------------------
console.log('\n[full descent] autopilot drives Artist Point -> Bellingham');
const results = [];
for (let era = 0; era < 8; era++) {
  const r = runStage({ era, seed: 1234, month: 7, maxSeconds: 4200 });
  results.push(r);
  const label = ['1950s', '1960s', '1970s', '1980s', '1990s', '2000s',
                 '2010s', '2020s'][era];
  console.log(`  ${label}  finished=${r.finished ? 'Y' : 'N'} ` +
              `t=${r.seconds.toFixed(0)}s ` +
              `dist=${(r.distance / 1000).toFixed(1)}km ` +
              `avg=${mph(r.avgSpeed)}mph max=${mph(r.maxSpeed)}mph ` +
              `off=${(r.offRoadPct * 100).toFixed(1)}% ` +
              `worstOff=${r.worstOff.toFixed(1)}m ` +
              `hits=${r.hits} patient=${r.patient.toFixed(2)}`);

  check(`era ${label}: no NaN`, !r.nan, 'sim produced a non-finite value');
  check(`era ${label}: completes the stage`, r.finished,
        `stopped after ${(r.distance / 1000).toFixed(1)} km of ${(LENGTH / 1000).toFixed(1)} km`);
  check(`era ${label}: holds the asphalt`, r.offRoadPct < 0.05,
        `off the road ${(r.offRoadPct * 100).toFixed(1)}% of the run ` +
        `(worst ${r.worstOff.toFixed(1)} m past the edge)`);
  // pace measured against the real run, not against a guess
  const pct = (r.avgSpeed * 2.23694) / BENCHMARK_MPH;
  check(`era ${label}: within reach of the 28-minute benchmark`, pct > 0.70,
        `averaged ${mph(r.avgSpeed)} mph, only ` +
        `${(pct * 100).toFixed(0)}% of the ${BENCHMARK_MPH} mph reference`);
  check(`era ${label}: patient survives a clean line`, r.patient > 0.45,
        `patient ended at ${r.patient.toFixed(2)} on a competent drive`);
}

// --- the leg that actually has a real-world time to beat -------------------
console.log('\n[the Glacier leg] MP 33 -> St Joseph, against 28 minutes');
{
  const glacierM = (57.2 - 33.0) * 1609.344;
  const r = runStage({ era: 5, seed: 4242, month: 7, startS: glacierM,
                       maxSeconds: 4200 });
  const mins = r.seconds / 60;
  console.log(`  finished=${r.finished ? 'Y' : 'N'} ` +
              `${mins.toFixed(1)} min, avg ${mph(r.avgSpeed)} mph, ` +
              `off=${(r.offRoadPct * 100).toFixed(1)}%, ` +
              `patient=${r.patient.toFixed(2)}`);
  check('Glacier leg completes', r.finished,
        `only ${(r.distance / 1000).toFixed(1)} km`);
  check('Glacier leg lands in a believable window (20-45 min)',
        mins > 20 && mins < 45, `took ${mins.toFixed(1)} min`);
}

// --- 5. PUNISHING: a reckless line must cost more than a clean one ---------
console.log('\n[patient model] clean line vs reckless line');
{
  const clean = runStage({ era: 5, seed: 99, driver: makeDriver(5.0), traffic: false });
  const reckless = runStage({
    era: 5, seed: 99, traffic: false,
    // ignores the corner entirely: full throttle, hold the line, no lifting
    driver: (s, v, lateral) => ({
      throttle: 1, brake: 0,
      steer: Math.max(-1, Math.min(1, (-2.2 - lateral) * 0.55)),
    }),
  });
  console.log(`  clean:    patient=${clean.patient.toFixed(3)} avg=${mph(clean.avgSpeed)}mph`);
  console.log(`  reckless: patient=${reckless.patient.toFixed(3)} avg=${mph(reckless.avgSpeed)}mph`);
  check('reckless driving costs the patient more',
        reckless.patient < clean.patient - 0.05,
        `clean ${clean.patient.toFixed(3)} vs reckless ${reckless.patient.toFixed(3)}`);
  check('a clean line keeps the patient alive', clean.patient > 0.5,
        `clean line still ended at ${clean.patient.toFixed(3)}`);
}

// --- 6. DETERMINISM --------------------------------------------------------
console.log('\n[determinism] same seed, same run');
{
  const a = runStage({ era: 3, seed: 777 });
  const b = runStage({ era: 3, seed: 777 });
  check('identical seeds produce identical distance',
        Math.abs(a.distance - b.distance) < 1e-6,
        `${a.distance} vs ${b.distance}`);
  check('identical seeds produce identical patient',
        Math.abs(a.patient - b.patient) < 1e-9,
        `${a.patient} vs ${b.patient}`);
}

// --- 7. FRAME-RATE INDEPENDENCE -------------------------------------------
console.log('\n[frame rate] 60 Hz vs 30 Hz must drive the same road');
{
  const a = runStage({ era: 5, seed: 55, hz: 60, traffic: false });
  const b = runStage({ era: 5, seed: 55, hz: 30, traffic: false });
  const dv = Math.abs(a.avgSpeed - b.avgSpeed) / Math.max(1, a.avgSpeed);
  const dt = Math.abs(a.seconds - b.seconds) / Math.max(1, a.seconds);
  console.log(`  60Hz: ${a.seconds.toFixed(1)}s avg ${mph(a.avgSpeed)}mph`);
  console.log(`  30Hz: ${b.seconds.toFixed(1)}s avg ${mph(b.avgSpeed)}mph`);
  check('average speed within 8% across frame rates', dv < 0.08,
        `${(dv * 100).toFixed(1)}% apart`);
  check('elapsed time within 8% across frame rates', dt < 0.08,
        `${(dt * 100).toFixed(1)}% apart`);
}

// --- 8. the geometry the road actually asks for ---------------------------
console.log('\n[track] what the real road demands');
{
  let worstK = 0, worstAt = 0;
  for (let i = 0; i < N; i++) {
    if (Math.abs(curv[i]) > worstK) { worstK = Math.abs(curv[i]); worstAt = i; }
  }
  const R = 1 / worstK;
  console.log(`  tightest radius ${R.toFixed(0)} m at station ${worstAt} ` +
              `(MP ${(57.2 - worstAt * STEP / 1609.344).toFixed(1)})`);
  // what speed does that corner allow at a 6.5 m/s^2 lateral budget?
  const vAllowed = Math.sqrt(6.5 * R);
  console.log(`  allows ${mph(vAllowed)} mph at a 0.66 g lateral budget`);
  check('tightest corner is driveable above walking pace', vAllowed > 6,
        `only ${mph(vAllowed)} mph`);
}

// ============================================================== SUMMARY ====
// ===========================================================================
// PATIENT: CORNERING vs COLLISION, and the difficulty slide
//
// Douglas: the patient loses more status on the hairpins than in collisions.
// The arithmetic agreed — at 0.8 g the old coefficient cost 0.119 condition
// over three seconds, where a full-severity contact costs 0.11. Being hit by
// a car must be worse than taking a corner quickly, or the whole model reads
// as arbitrary punishment.
// ===========================================================================
console.log('\n[patient] cornering must cost LESS than being hit');
{
  const DIFFS = [
    { label: 'ROOKIE', frailty: 0.30, floor: 0.62 },
    { label: 'NORMAL', frailty: 0.55, floor: 0.50 },
    { label: 'VETERAN', frailty: 0.85, floor: 0.42 },
    { label: 'ARCADE', frailty: 1.15, floor: 0.35 },
  ];

  /** Condition lost holding a hairpin for `secs`. */
  function cornerCost(d, radius, mps, secs) {
    const v0 = envelope(5);
    K.ac_set_vehicle(v0.power, v0.brake, v0.grip, v0.topSpeed, v0.mass);
    K.ac_set_surface(0.16);
    if (K.ac_set_patient_frailty) K.ac_set_patient_frailty(d.frailty, d.floor);
    K.ac_sim_reset(mps);
    const before = K.ac_get_patient();
    const n = Math.round(secs * 60);
    for (let i = 0; i < n; i++) {
      // hold the line through the bend: throttle to keep speed, steer to hold
      K.ac_sim_step(1 / 60, 0.55, 0, 0.35, 1 / radius, -0.03, 0.05, 1.0);
    }
    return before - K.ac_get_patient();
  }

  const results = [];
  for (const d of DIFFS) {
    // the 27 m hairpin near Artist Point, held for three seconds
    const cost = cornerCost(d, 60, 16, 3);
    results.push({ d, cost });
    console.log(`  ${d.label.padEnd(8)} 3 s through a 60 m bend costs ` +
                `${(cost * 100).toFixed(2)}% condition`);
  }

  // a full-severity collision is 0.11 in the kernel
  const COLLISION = 0.11;
  for (const r of results) {
    check(`${r.d.label}: 3 s of hard cornering costs less than a collision`,
          r.cost < COLLISION,
          `cornering ${(r.cost * 100).toFixed(2)}% vs collision ` +
          `${(COLLISION * 100).toFixed(0)}%`);
  }

  // the slide must be monotonic and actually meaningful
  for (let i = 1; i < results.length; i++) {
    check(`${results[i].d.label} is harsher than ${results[i - 1].d.label}`,
          results[i].cost >= results[i - 1].cost,
          `${(results[i].cost * 100).toFixed(2)}% vs ` +
          `${(results[i - 1].cost * 100).toFixed(2)}%`);
  }
  const spread = results[3].cost / Math.max(1e-6, results[0].cost);
  console.log(`  ARCADE punishes cornering ${spread.toFixed(1)}x ROOKIE`);
  check('the difficulty slide is a real spread', spread > 2.0,
        `only ${spread.toFixed(1)}x between easiest and hardest`);

  // and the headline: ROOKIE should forgive genuinely radical driving
  const rookieHard = cornerCost(DIFFS[0], 40, 20, 6);
  console.log(`  ROOKIE 6 s through a 40 m bend at 45 mph costs ` +
              `${(rookieHard * 100).toFixed(2)}%`);
  check('ROOKIE forgives sustained radical cornering', rookieHard < 0.10,
        `${(rookieHard * 100).toFixed(1)}% for six seconds of abuse`);
}

// ===========================================================================
// CHECKPOINT BALANCE
//
// Douglas held 80 mph the whole way and failed after ONE checkpoint. The old
// bonuses were typed by hand with no relationship to a real 57-mile road:
// Snowline to Glacier is thirteen miles — 585 seconds at 80 mph — and awarded
// 26. Unsurvivable at any speed.
//
// Bonuses now derive from real distance and a difficulty target pace. This
// asserts the thing he actually asked for: that most people reach Bellingham
// on the default setting.
// ===========================================================================
console.log('\n[balance] can an ordinary drive survive the clock?');

const MI_M = 1609.344;
const MP_START = 57.2;
const CP_MP = [50.0, 46.0, 41.0, 37.0, 33.0, 30.0, 27.0, 25.0, 21.0,
               17.0, 15.0, 11.0, 7.0, 4.0, 1.5];
const DIFFS = [
  { label: 'ROOKIE', targetMph: 38, margin: 1.45 },
  { label: 'NORMAL', targetMph: 52, margin: 1.20 },
  { label: 'VETERAN', targetMph: 64, margin: 1.08 },
  { label: 'ARCADE', targetMph: 76, margin: 1.00 },
];

function secondsFor(metres, d) {
  return (metres / MI_M / d.targetMph) * 3600 * d.margin;
}

/** Simulate the clock over a whole descent at a fixed average speed. */
function clockRun(startMP, avgMph, d) {
  const cps = CP_MP.filter((mp) => mp < startMP)
                   .map((mp) => (MP_START - mp) * MI_M);
  const startM = (MP_START - startMP) * MI_M;
  const goalM = (MP_START - 0.4) * MI_M;
  const mps = avgMph * 0.44704;

  let clock = Math.max(30, Math.round(
    secondsFor(Math.abs((cps[0] ?? goalM) - startM), d)));
  let pos = startM, worst = clock, hit = 0;

  const marks = cps.concat([goalM]);
  for (let i = 0; i < marks.length; i++) {
    const leg = marks[i] - pos;
    const takes = leg / mps;
    clock -= takes;
    if (clock < worst) worst = clock;
    if (clock <= 0) {
      return { reached: false, hit, failedAtMP: MP_START - marks[i] / MI_M, worst };
    }
    pos = marks[i];
    if (i < cps.length) {
      // the leg AHEAD — a checkpoint buys the next section, not the last one
      const next = (i + 1 < cps.length) ? cps[i + 1] : goalM;
      clock += Math.max(8, Math.round(secondsFor(Math.abs(next - cps[i]), d)));
      hit++;
    }
  }
  return { reached: true, hit, worst };
}

for (const d of DIFFS) {
  // an ordinary player: 55 mph average, which is below the autopilot's 60-70
  const r = clockRun(48, 55, d);
  console.log(`  ${d.label.padEnd(8)} @55mph  reached=${r.reached ? 'Y' : 'N'} ` +
              `checkpoints=${r.hit} ` +
              `tightest margin=${r.worst.toFixed(0)}s` +
              (r.reached ? '' : ` (died at MP ${r.failedAtMP.toFixed(1)})`));
}

{
  const normal = DIFFS[1];
  const ordinary = clockRun(48, 55, normal);
  check('NORMAL: an ordinary 55 mph drive reaches the hospital',
        ordinary.reached,
        `failed at MP ${(ordinary.failedAtMP ?? 0).toFixed(1)} after ` +
        `${ordinary.hit} checkpoints`);
  check('NORMAL: it is not a walkover either', ordinary.worst < 90,
        `never dropped below ${ordinary.worst.toFixed(0)}s of slack`);

  // the exact case Douglas played: 80 mph, and it must now be comfortable
  const fast = clockRun(48, 80, normal);
  check("NORMAL: Douglas's 80 mph run reaches the hospital", fast.reached,
        `still fails at MP ${(fast.failedAtMP ?? 0).toFixed(1)}`);

  // a slow, careful driver should survive ROOKIE
  const slow = clockRun(48, 40, DIFFS[0]);
  check('ROOKIE: a careful 40 mph drive still arrives', slow.reached,
        `failed at MP ${(slow.failedAtMP ?? 0).toFixed(1)}`);

  // ARCADE must actually bite
  const arcadeSlow = clockRun(48, 55, DIFFS[3]);
  check('ARCADE: 55 mph is not good enough', !arcadeSlow.reached,
        'a middling pace cleared the hardest setting');

  // and no leg may be individually impossible — the original sin
  for (const d of DIFFS) {
    let impossible = null;
    const marks = CP_MP.filter((mp) => mp < 48);
    for (let i = 1; i < marks.length; i++) {
      const legM = (marks[i - 1] - marks[i]) * MI_M;
      const award = secondsFor(legM, d);
      const needAtTop = legM / (105 * 0.44704);   // flat out in the fastest rig
      if (award < needAtTop) impossible = `MP ${marks[i - 1]}->${marks[i]}`;
    }
    check(`${d.label}: no leg is unsurvivable at full throttle`, !impossible,
          `${impossible} awards less time than the fastest rig needs`);
  }
}

console.log(`\n${'='.repeat(60)}`);
console.log(`PASS ${pass}   FAIL ${fail}`);
if (fail) {
  console.log('\nfailures:');
  for (const f of failures) console.log('  - ' + f);
}
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
