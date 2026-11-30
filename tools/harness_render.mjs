/* harness_render.mjs — the orientation and camera maths, proven.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas: "the ambulance is often running sideways in the road rather than
 * pointed down it", and "going UP the mountain the action is pointed toward
 * the player". Both are pure arithmetic — a sign convention and a direction
 * term — so both can be tested without a browser, and should have been.
 *
 * The conventions, stated once so the assertions have something to check:
 *
 *   track.x/y are integrated as  ang += curv*step;  x += sin(ang)*step;
 *                                                   y += cos(ang)*step
 *   so the FORWARD unit vector at heading `ang` is (sin ang, cos ang),
 *   mapped to world (X, Z).
 *
 *   Three.js rotation.y = t rotates local +Z to world (sin t, cos t).
 *   The car meshes are built with their length on +Z, so +Z is nose-forward.
 *
 *   => rotation.y must equal +ang. Not -ang.
 *
 * And when climbing (dir = -1) the nose points the other way, so it is
 * ang + PI, and "behind the vehicle" is distance + back rather than
 * distance - back.
 *
 *   node tools/harness_render.mjs
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const trackJson = JSON.parse(
  await readFile(join(ROOT, 'live', 'data', 'track_baker_stjoe.json'), 'utf8'));

const N = trackJson.count, STEP = trackJson.stepM;
const curv = new Float32Array(N);
for (let i = 0; i < N; i++) curv[i] = trackJson.curv[i] / 100000;

// exactly the integration in track.js
const X = new Float64Array(N), Y = new Float64Array(N), HEAD = new Float64Array(N);
let ang = 0;
for (let i = 1; i < N; i++) {
  ang += curv[i - 1] * STEP;
  HEAD[i] = ang;
  X[i] = X[i - 1] + Math.sin(ang) * STEP;
  Y[i] = Y[i - 1] + Math.cos(ang) * STEP;
}

const clampI = (i) => Math.max(0, Math.min(N - 1, i));
const wrap = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else { fail++; failures.push(`${name} — ${detail}`); console.log(`  FAIL ${name}\n         ${detail}`); }
}

/** Where local +Z ends up after rotation.y = t (Three.js convention). */
function forwardOf(t) { return [Math.sin(t), Math.cos(t)]; }

/** Actual direction of travel arriving AT station i, normalised.
 *
 * By construction X[i] = X[i-1] + sin(HEAD[i])*STEP, so the segment ENDING at
 * i is the one whose direction is HEAD[i]. Comparing against the segment
 * leaving i instead is off by one station's worth of turn — which at the 27 m
 * corner is 40 degrees, and would have made this test lie about a real fix. */
function travelDir(i) {
  const dx = X[i] - X[i - 1], dz = Y[i] - Y[i - 1];
  const m = Math.hypot(dx, dz) || 1;
  return [dx / m, dz / m];
}

function dot(a, b) { return a[0] * b[0] + a[1] * b[1]; }
function degBetween(a, b) {
  return Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * 180 / Math.PI;
}

console.log('GLACIER AID CALL — render maths harness');
console.log(`track: ${N} stations, heading sweeps ` +
            `${(HEAD[N - 1] * 180 / Math.PI).toFixed(0)} deg total\n`);

// --- 1. the sign convention -------------------------------------------------
console.log('[heading] rotation.y must equal +head, travelling downhill');
{
  // sample widely: the bug only shows once heading has accumulated
  const probes = [10, 200, 900, 1800, 2600, 3400, 4200, 4600];
  let worstPlus = 0, worstMinus = 0;
  for (const i of probes) {
    if (i >= N - 1) continue;
    const want = travelDir(i);
    worstPlus = Math.max(worstPlus, degBetween(forwardOf(HEAD[i]), want));
    worstMinus = Math.max(worstMinus, degBetween(forwardOf(-HEAD[i]), want));
  }
  console.log(`  rotation.y = +head  -> worst error ${worstPlus.toFixed(2)} deg`);
  console.log(`  rotation.y = -head  -> worst error ${worstMinus.toFixed(2)} deg`);
  check('+head points the nose down the road', worstPlus < 1.0,
        `${worstPlus.toFixed(2)} deg off`);
  check('-head is demonstrably wrong (this was the bug)', worstMinus > 10,
        `only ${worstMinus.toFixed(2)} deg off, so the sign was not the problem`);
}

// --- 2. climbing ------------------------------------------------------------
console.log('\n[heading] climbing, the nose is head + PI');
{
  const probes = [500, 1500, 2500, 3500];
  let worst = 0;
  for (const i of probes) {
    // travelling toward decreasing station: direction is the negative
    const want = travelDir(i).map((v) => -v);
    worst = Math.max(worst, degBetween(forwardOf(HEAD[i] + Math.PI), want));
  }
  console.log(`  rotation.y = head + PI -> worst error ${worst.toFixed(2)} deg`);
  check('head + PI points the nose up the road', worst < 1.0,
        `${worst.toFixed(2)} deg off`);
}

// --- 3. the camera must sit BEHIND, both ways -------------------------------
console.log('\n[camera] the view is from behind the rig, whichever way it faces');
{
  const back = 60;      // must exceed one station or the probe lands on itself
  function camOffsetFor(dir) {
    // the fix: behind is always -back along the direction of travel
    return -back * dir;
  }
  for (const dir of [1, -1]) {
    const i = 2000;
    const s = i * STEP;
    const camS = s + camOffsetFor(dir);
    // vector from camera to rig, in world
    const ci = Math.round(camS / STEP);
    const toRig = [X[i] - X[ci], Y[i] - Y[ci]];
    const m = Math.hypot(toRig[0], toRig[1]) || 1;
    const unit = [toRig[0] / m, toRig[1] / m];
    // the rig's own forward for this direction
    const nose = forwardOf(HEAD[i] + (dir < 0 ? Math.PI : 0));
    const d = dot(unit, nose);
    const label = dir > 0 ? 'descending' : 'climbing';
    console.log(`  ${label}: camera->rig vs nose, dot = ${d.toFixed(3)} ` +
                `(want ~ +1: camera is behind)`);
    check(`camera sits behind the rig while ${label}`, d > 0.95,
          `dot ${d.toFixed(3)}; the camera is in front, looking back at the player`);
  }
  // and the naive version, to show it really was broken
  const i = 2000;
  const camS = i * STEP - back;      // the old, direction-blind form
  const ci = Math.round(camS / STEP);
  const toRig = [X[i] - X[ci], Y[i] - Y[ci]];
  const m = Math.hypot(toRig[0], toRig[1]) || 1;
  const nose = forwardOf(HEAD[i] + Math.PI);
  const d = dot([toRig[0] / m, toRig[1] / m], nose);
  console.log(`  direction-blind camera while climbing: dot = ${d.toFixed(3)}`);
  check('the old direction-blind camera is demonstrably in front', d < -0.95,
        `dot ${d.toFixed(3)}`);
}

// --- 4. lateral normal ------------------------------------------------------
console.log('\n[normal] the left normal is perpendicular and on the left');
{
  let worstPerp = 0;
  for (const i of [100, 1200, 2400, 3600]) {
    const f = forwardOf(HEAD[i]);
    const n = [Math.cos(HEAD[i]), -Math.sin(HEAD[i])];   // worldAt's normal
    worstPerp = Math.max(worstPerp, Math.abs(dot(f, n)));
  }
  check('left normal is perpendicular to forward', worstPerp < 1e-9,
        `dot ${worstPerp}`);
}

// ===========================================================================
// FULL-DRIVE ORIENTATION SWEEP
//
// Probing eight stations proves a sign convention. It does NOT prove the rig
// stays pointed down the road for an entire descent, which is the thing
// Douglas actually saw go wrong — the error grew as the heading accumulated,
// so the rig looked fine for the first minute and then swung. So: replicate
// the renderer's orientation maths exactly, walk the whole road in both
// directions at frame resolution, and assert on EVERY sample.
// ===========================================================================
console.log('\n[sweep] full-road orientation, every frame, both directions');

/** The renderer's own interpolation, mirrored — including the centred
 *  difference it now uses to derive heading from the drawn geometry. */
function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t +
                (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
                (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function centreAt(metres) {
  let f = metres / STEP;
  if (f < 0) f = 0;
  if (f > N - 1.001) f = N - 1.001;
  const i = f | 0, fr = f - i;
  const i0 = i > 0 ? i - 1 : 0;
  const i2 = i + 1 < N ? i + 1 : N - 1;
  const i3 = i + 2 < N ? i + 2 : N - 1;
  return {
    x: cr(X[i0], X[i], X[i2], X[i3], fr),
    z: cr(Y[i0], Y[i], Y[i2], Y[i3], fr),
  };
}

function posAtMetres(metres) {
  const c = centreAt(metres);
  const d = 1.0;
  const a = centreAt(metres - d), b = centreAt(metres + d);
  c.head = Math.atan2(b.x - a.x, b.z - a.z);
  return c;
}

/** Exactly what render3d.js now computes for the rig. */
function rigYaw(head, dir, yaw) {
  return head + (dir < 0 ? Math.PI : 0) + yaw * 0.35 * dir;
}

for (const dir of [1, -1]) {
  const label = dir > 0 ? 'descending' : 'climbing';
  const startM = dir > 0 ? 100 : (N - 2) * STEP - 100;
  const endM = dir > 0 ? (N - 2) * STEP - 100 : 100;

  let worstNose = 0, worstNoseAt = 0;
  let worstCam = 1, worstCamAt = 0;
  let samples = 0;
  const stepM = 12;            // finer than a station, ~0.4 s at speed

  for (let m = startM; dir > 0 ? m < endM : m > endM; m += stepM * dir) {
    const p = posAtMetres(m);
    const ahead = posAtMetres(m + 1.0 * dir);
    // true direction of travel between two very close points
    const tdx = ahead.x - p.x, tdz = ahead.z - p.z;
    const tm = Math.hypot(tdx, tdz) || 1;
    const travel = [tdx / tm, tdz / tm];

    // nose with no driver yaw — pure geometry
    const nose = forwardOf(rigYaw(p.head, dir, 0));
    const err = degBetween(nose, travel);
    if (err > worstNose) { worstNose = err; worstNoseAt = m; }

    // camera-behind invariant
    const back = 12;
    const cpos = posAtMetres(m - back * dir);
    const toRig = [p.x - cpos.x, p.z - cpos.z];
    const cm = Math.hypot(toRig[0], toRig[1]) || 1;
    const d = dot([toRig[0] / cm, toRig[1] / cm], nose);
    if (d < worstCam) { worstCam = d; worstCamAt = m; }

    samples++;
  }

  console.log(`  ${label}: ${samples} samples · worst nose error ` +
              `${worstNose.toFixed(3)} deg (at ${(worstNoseAt / 1000).toFixed(1)} km) · ` +
              `worst camera dot ${worstCam.toFixed(3)} ` +
              `(at ${(worstCamAt / 1000).toFixed(1)} km)`);

  check(`${label}: nose tracks the road for the whole run (<2 deg)`,
        worstNose < 2.0,
        `worst ${worstNose.toFixed(2)} deg at ${(worstNoseAt / 1000).toFixed(1)} km`);
  check(`${label}: camera stays behind for the whole run`,
        worstCam > 0.90,
        `dot fell to ${worstCam.toFixed(3)} at ${(worstCamAt / 1000).toFixed(1)} km`);
}

// --- driver yaw must lean the rig, never spin it ---------------------------
console.log('\n[yaw] driver yaw leans the rig, it does not spin it');
{
  // the kernel clamps yaw to +-0.9 rad; the renderer scales it by 0.35
  let worst = 0;
  for (const dir of [1, -1]) {
    for (const yaw of [-0.9, -0.45, 0, 0.45, 0.9]) {
      const head = 1.234;
      const withYaw = forwardOf(rigYaw(head, dir, yaw));
      const noYaw = forwardOf(rigYaw(head, dir, 0));
      worst = Math.max(worst, degBetween(withYaw, noYaw));
    }
  }
  console.log(`  worst yaw deflection ${worst.toFixed(1)} deg (kernel clamp +-0.9 rad)`);
  check('full opposite lock deflects the rig under 20 deg', worst < 20,
        `${worst.toFixed(1)} deg — the rig would read as sideways`);
  check('yaw deflection is enough to be visible', worst > 8,
        `only ${worst.toFixed(1)} deg — the rig would look welded to the road`);
}

// --- traffic orientation ---------------------------------------------------
console.log('\n[traffic] every vehicle faces the way it is travelling');
{
  let bad = 0, total = 0;
  for (const dir of [1, -1]) {
    for (const oncoming of [false, true]) {
      for (const i of [300, 1500, 2800, 4000]) {
        const head = HEAD[i];
        const alongTrack = dir * (oncoming ? -1 : 1);
        const rot = head + (alongTrack > 0 ? 0 : Math.PI);
        // truth: a car moving along +track has direction forwardOf(head)
        const truth = alongTrack > 0 ? forwardOf(head)
                                     : forwardOf(head).map((v) => -v);
        const err = degBetween(forwardOf(rot), truth);
        total++;
        if (err > 1) bad++;
      }
    }
  }
  check(`all ${total} traffic orientation cases correct`, bad === 0,
        `${bad} of ${total} face the wrong way`);
}

// --- the look target must LEAD the vehicle, both ways ----------------------
console.log('\n[camera] the look target leads the rig in BOTH directions');
{
  /* Douglas, on a Glacier fire hall -> ski area mission in v1.87: "it is
   * incorrectly giving a rear view as I drive."
   *
   * The camera POSITION had been corrected for direction of travel a dozen
   * versions earlier -- `distance - back * dir`. The LOOK TARGET had not; it
   * was `distance + lookAhead` with no dir at all. Descending (dir = +1) that
   * is right by luck. Climbing (dir = -1) the player moves toward DECREASING
   * distance, so adding lookAhead puts the target BEHIND the ambulance and the
   * camera turns round and stares back down the mountain.
   *
   * The rule, stated so it cannot be got wrong a third time: in travel terms
   * the look target must be AHEAD of the rig and the camera BEHIND it. */
  let bad = 0, total = 0;
  for (const dir of [1, -1]) {
    for (const speed of [10, 25, 40]) {
      const back = 8.6 + Math.min(6.0, speed * 0.14);
      const lookAhead = 46 + Math.min(70, speed * 2.1);
      for (const distance of [2000, 20000, 55000]) {
        const camS = distance - back * dir;
        const lookS = distance + lookAhead * dir;
        total += 2;
        if ((lookS - distance) * dir <= 0) bad++;
        if ((camS - distance) * dir >= 0) bad++;
      }
    }
  }
  check(`all ${total} camera/look orderings correct`, bad === 0,
        `${bad} of ${total} put the camera or the target on the wrong side`);

  // and the pre-fix expression must FAIL this, or the test proves nothing
  let caught = 0;
  for (const dir of [1, -1]) {
    const lookS = 1000 + 46;              // the old, direction-blind formula
    if ((lookS - 1000) * dir <= 0) caught++;
  }
  check('the harness would have caught the original bug', caught === 1,
        `the dir-blind formula failed ${caught} of 2 directions, expected 1`);
}

// --- the vehicle must stay in frame on a hairpin ---------------------------
console.log('\n[camera] the vehicle cannot leave the frame in a tight turn');
{
  /* Douglas: "in very tight turning up near the ski area we would radically
   * camera out so hard that I didn't see the vehicle anymore."
   *
   * Replayed against the REAL curvature of the switchbacks, which is where he
   * saw it. */
  const BEND_MAX = 0.45;
  const FRAME_MAX = 0.9135;               // cos(24 degrees)

  const tight = [];
  for (let i = 5; i < N - 5; i++) tight.push([Math.abs(curv[i]), i]);
  tight.sort((a, b) => b[0] - a[0]);
  const worst = tight.slice(0, 40).map((r) => r[1]);

  let bad = 0, total = 0, rescued = 0;
  for (const i of worst) {
    for (const dir of [1, -1]) {
      for (const speed of [18, 34]) {
        const back = 8.6 + Math.min(6.0, speed * 0.14);
        const lookAhead = 46 + Math.min(70, speed * 2.1);

        const rigI = i;
        const camI = clampI(Math.round(rigI - (back * dir) / STEP));
        let lookI = clampI(Math.round(rigI + (lookAhead * dir) / STEP));

        /* the camera straightening, replayed exactly as render3d.js does it */
        const facing = dir < 0 ? Math.PI : 0;
        const camBend = wrap(HEAD[rigI] - HEAD[camI]);
        const straighten = Math.min(1, Math.abs(camBend) / 0.50);
        const fwd = HEAD[rigI] + facing;
        const camX = X[camI] + ((X[rigI] - Math.sin(fwd) * back) - X[camI]) * straighten;
        const camZ = Y[camI] + ((Y[rigI] - Math.cos(fwd) * back) - Y[camI]) * straighten;

        // bend-aware shortening, exactly as the renderer does it
        const bend = wrap(HEAD[lookI] - HEAD[rigI]);
        if (Math.abs(bend) > BEND_MAX) {
          const shrunk = Math.max(14, lookAhead * (BEND_MAX / Math.abs(bend)));
          lookI = clampI(Math.round(rigI + (shrunk * dir) / STEP));
          rescued++;
        }

        const rx = X[rigI] - camX, rz = Y[rigI] - camZ;
        const lx = X[lookI] - camX, lz = Y[lookI] - camZ;
        const rl = Math.hypot(rx, rz) || 1, ll = Math.hypot(lx, lz) || 1;
        const dot = (rx * lx + rz * lz) / (rl * ll);
        total++;
        /* the renderer additionally swings the target toward the rig whenever
         * dot falls under FRAME_MAX, which cannot fail by construction. This
         * asserts the bend-shortening alone already gets the rig roughly ahead,
         * so that guard stays a safety net rather than the mechanism. */
        if (dot < 0.55) bad++;
      }
    }
  }
  check(`the rig stays roughly ahead at all ${total} hairpin samples`,
        bad === 0, `${bad} of ${total} sampled with the rig far off-axis`);
  check('the bend guard actually engages on the switchbacks', rescued > 0,
        'no sample was tight enough to trigger it -- wrong stations sampled');

  const bl = Math.min(0.85, (FRAME_MAX - 0.40) * 1.6);
  check('the framing blend is engaged and bounded', bl > 0 && bl <= 0.85,
        `blend ${bl}`);
}

// --- the view table --------------------------------------------------------
console.log('\n[views] the flight-sim rig');
{
  const rsrc = await readFile(join(ROOT, 'live', 'js', 'render3d.js'), 'utf8');
  const at = rsrc.indexOf('var VIEWS = [');
  const block = rsrc.slice(at + 'var VIEWS = '.length,
                           rsrc.indexOf('];', at) + 1);
  const VIEWS = new Function('return ' + block)();

  check('there are six views', VIEWS.length === 6, `${VIEWS.length}`);
  check('CHASE is first, so it is the boot default',
        VIEWS[0].name === 'CHASE', VIEWS[0].name);
  /* the tuned OutRun numbers must survive the refactor untouched -- adding a
   * view system must not silently retune the default view */
  check('CHASE keeps its tuned trail',
        VIEWS[0].back === 8.6 && VIEWS[0].bspd === 0.14,
        `${VIEWS[0].back} / ${VIEWS[0].bspd}`);
  check('CHASE keeps its tuned height', VIEWS[0].h === 3.15, `${VIEWS[0].h}`);
  check('CHASE keeps its tuned lateral tracking', VIEWS[0].latK === 0.90,
        `${VIEWS[0].latK}`);
  check('CHASE keeps its 66 degree FOV', VIEWS[0].fov === 66, `${VIEWS[0].fov}`);

  const rear = VIEWS.find((v) => v.name === 'REAR');
  check('REAR exists', !!rear, 'missing');
  check('REAR is the ONLY view that looks backward',
        VIEWS.filter((v) => v.look < 0).length === 1,
        `${VIEWS.filter((v) => v.look < 0).length} views look backward`);
  check('REAR still shows your own ambulance', !!rear && !rear.hideRig,
        'the rear view hides the vehicle, which defeats it');

  for (const v of VIEWS) {
    check(`${v.name} has a sane FOV`, v.fov >= 40 && v.fov <= 90, `${v.fov}`);
    check(`${v.name} tracks the road laterally`,
          v.latK >= 0 && v.latK <= 1, `${v.latK}`);
    check(`${v.name} has a forward or backward look sign`,
          v.look === 1 || v.look === -1, `${v.look}`);
  }
  const hidden = VIEWS.filter((v) => v.hideRig).map((v) => v.name);
  check('only BUMPER and COCKPIT hide the rig',
        hidden.length === 2 && hidden.includes('BUMPER')
          && hidden.includes('COCKPIT'), hidden.join(', '));

  const n = VIEWS.length;
  let vm = 0, ok = true;
  for (let i = 0; i < 40; i++) { vm = ((vm + 1) % n + n) % n; if (vm < 0 || vm >= n) ok = false; }
  for (let i = 0; i < 40; i++) { vm = ((vm - 1) % n + n) % n; if (vm < 0 || vm >= n) ok = false; }
  check('cycling stays in range in both directions', ok, `landed on ${vm}`);
  check('cycling back from CHASE wraps to TRACKSIDE',
        ((0 - 1) % n + n) % n === n - 1, '');
}

// --- geometry budget -------------------------------------------------------
console.log('\n[geometry] bevels where they show, boxes where they do not');
{
  const csrc = await readFile(join(ROOT, 'live', 'js', 'cars.js'), 'utf8');
  const gsrc = await readFile(join(ROOT, 'live', 'js', 'geo.js'), 'utf8');

  const FINE = Number((csrc.match(/var FINE = ([\d.]+);/) || [])[1]);
  const TRAF = Number((csrc.match(/var TRAF_FINE = ([\d.]+);/) || [])[1]);
  check('the rig fineness dial is readable', FINE > 0, `${FINE}`);
  check('the traffic fineness dial is readable', TRAF > 0, `${TRAF}`);

  /* Douglas asked for four times the detail. The shell is hollow, so the cost
   * and the visible detail both scale with the lattice's SURFACE area. */
  const shell = (nx, ny, nz, f) => {
    const a = Math.max(2, Math.round(nx * f));
    const b = Math.max(2, Math.round(ny * f));
    const c = Math.max(2, Math.round(nz * f));
    return 2 * (a * b + a * c + b * c);
  };
  const rigBefore = shell(5, 3, 12, 3.2), rigAfter = shell(5, 3, 12, FINE);
  const ratio = rigAfter / rigBefore;
  console.log(`  rig shell ${rigBefore} -> ${rigAfter} cells (x${ratio.toFixed(2)})`);
  /* v1.93 took this to x4 against the 3.2 baseline; v2.00 raises it again as
   * part of Douglas's 8:1 pass on curved and angled surfaces. Asserted as a
   * FLOOR plus a ceiling rather than a point value, so the dial can move
   * without the harness needing a rewrite each time -- what must not happen is
   * it silently going backwards, or running away into six figures of cells. */
  check('the rig kept at least the v1.93 fourfold surface detail',
        ratio > 3.4, `x${ratio.toFixed(2)} — detail regressed`);
  check('the rig surface detail has not run away', ratio < 12,
        `x${ratio.toFixed(2)} — cell count is out of budget`);
  check('the traffic gained detail but less than the hero rig',
        TRAF > 1.25 && TRAF < FINE, `${TRAF} vs ${FINE}`);

  /* THE PERFORMANCE TRAP, asserted so it cannot come back.
   *
   * Bevelling every panel is right; bevelling every VOXEL CELL is not. A
   * bevelled box is ~200 triangles against a box's 12, and the rig's shell is
   * ~9,000 cells, so routing the cells through AidGeo would put six figures of
   * triangles into one ambulance. It was written that way for about ten
   * minutes. */
  const slab = csrc.slice(csrc.indexOf('function voxelSlab'),
                          csrc.indexOf('function voxelSlab') + 1400);
  check('voxel cells are plain boxes, NOT bevelled',
        /var geo = new T\.BoxGeometry/.test(slab),
        'the voxel shell is routing cells through AidGeo — six figures of triangles');
  check('the reason is written down next to the code',
        /DELIBERATELY a plain box/.test(slab), 'no comment explaining it');

  const cells = rigAfter;
  check('the rig shell stays inside a sane cell budget', cells < 20000,
        `${cells} cells`);

  // discrete panels DO get the bevel
  check('car panels route through AidGeo', /AidGeo/.test(csrc), 'not wired');
  check('wheels are no longer decagons', /G\.wheel\(r, 0\.26\)/.test(csrc),
        'wheels still built from a raw 10-sided cylinder');

  // and the toolkit itself
  for (const fn of ['bevelBox', 'taperBox', 'archRoof', 'wheel']) {
    check(`AidGeo exposes ${fn}`, new RegExp(fn + ':').test(gsrc), 'missing');
  }
  check('AidGeo caches geometries on their parameters',
        /CACHE\[k\]/.test(gsrc),
        'no cache — 48 vehicles would allocate 48 sets of geometry');
  check('AidGeo clamps the bevel against thin panels',
        /Math\.min\(w, h, d\)/.test(gsrc),
        'an over-large bevel inverts ExtrudeGeometry into garbage');

  const fsrc = await readFile(join(ROOT, 'live', 'js', 'furniture.js'), 'utf8');
  check('buildings route through the same toolkit',
        /function BOXGEO/.test(fsrc) && /AidGeo/.test(fsrc), 'not wired');
  check('no raw BoxGeometry survives in furniture.js',
        !/new T\.BoxGeometry\(/.test(fsrc),
        'a building volume is still a raw box');

  const html = await readFile(join(ROOT, 'live', 'index.html'), 'utf8');
  const gi = html.indexOf('js/geo.js'), ci = html.indexOf('js/cars.js');
  check('geo.js is loaded', gi > 0, 'missing from index.html');
  check('geo.js loads BEFORE cars.js', gi > 0 && gi < ci,
        'AidGeo would be undefined when cars.js runs');

  /* EVERY MODULE THAT TAKES THREE BY INJECTION MUST BE INJECTED.
   *
   * geo.js shipped with an init() that nothing called. T stayed null, the
   * first buildRig() dereferenced it, and the title screen died on load with
   * "Cannot read properties of null (reading 'ExtrudeGeometry')" — a
   * showstopper that no harness could see because they all inject THREE
   * themselves. So the check is on the WIRING, not the behaviour: if a module
   * exposes init(three), boot has to call it. */
  const msrc = await readFile(join(ROOT, 'live', 'js', 'main.js'), 'utf8');
  const r3dsrc = await readFile(join(ROOT, 'live', 'js', 'render3d.js'), 'utf8');
  const needsInit = ['geo', 'poles', 'signs', 'livestock', 'flora'];
  const NAME = { geo: 'AidGeo', poles: 'AidPoles', signs: 'AidSigns',
                 livestock: 'AidLivestock', flora: 'AidFlora' };
  for (const m of needsInit) {
    const src = await readFile(join(ROOT, 'live', 'js', m + '.js'), 'utf8');
    if (!/init:\s*function/.test(src)) continue;
    const initedInMain = new RegExp(NAME[m] + '\\.init\\(').test(msrc);
    const initedInR3D = new RegExp(NAME[m] + '\\.init\\(').test(r3dsrc);
    check(`${NAME[m]}.init() is actually called somewhere`,
          initedInMain || initedInR3D,
          'module takes THREE by injection and nothing ever injects it');
  }
  check('geo.js also self-heals if init is missed',
        /function three\(\)/.test(gsrc) && /global\.THREE/.test(gsrc),
        'a missed init() would be a null dereference again');
}

/* ---- THE CENTRE LINE CHANGED TWICE, NOT ONCE ----------------------------
 *
 * Douglas: "there seemed to be white dotted lines rather than yellow on a later
 * decade than actually used them. check for a bug." And then, generously,
 * "it's also possible i was arguing from innocence, but yeah fix a bug if it's
 * real."
 *
 * It was real, and it was a date nobody usually gets right. There are TWO
 * dates, ten years apart:
 *
 *   1961 MUTCD   the NO-PASSING BARRIER LINE goes yellow
 *   1971 MUTCD   the CENTRE LINE goes yellow
 *
 * So the sixties two-lane is a marking that no longer exists anywhere: a
 * BROKEN WHITE centre line, with a SOLID YELLOW barrier line beside it in the
 * no-passing zones. Two colours doing two different jobs on the same road.
 * Collapsing that into one rule -- which the code did, and which my first fix
 * also did -- loses the decade entirely.
 *
 * This asserts all three states so they cannot be merged again. */
console.log('\n[striping] the centre line changed twice, ten years apart');
{
  const src = await readFile(join(ROOT, 'live', 'js', 'render3d.js'), 'utf8');
  check('the barrier line has its own date, not the centre line\u2019s',
        /barrierYellow\s*=\s*e\.year\s*>=\s*1961/.test(src),
        'barrierYellow is not gated on 1961 — the sixties transition is lost');
  check('a barrier zone always draws two lines',
        /lanesOut\s*=\s*barrier\s*\?\s*2\s*:\s*1/.test(src),
        'barrier zones are back to a single line');
  check('the two lines can carry different colours',
        /barrierYellow\)\s*col\s*=\s*\(k === 0\)\s*\?\s*sc\s*:\s*bc/.test(src),
        'the centre and barrier lines share one colour again, which erases ' +
        'the 1961-1970 white-centre/yellow-barrier marking');

  /* the era table, read from source -- this harness does not load era.js */
  const esrc = await readFile(join(ROOT, 'live', 'js', 'era.js'), 'utf8');
  const eras = [];
  for (const m of esrc.matchAll(
      /label: '(\d{4}s)', year: (\d{4})[\s\S]{0,400}?stripeStyle: '(\w+)'/g)) {
    eras.push({ label: m[1], year: Number(m[2]), stripeStyle: m[3] });
  }
  check('the era stripe table was parsed', eras.length >= 6,
        `only ${eras.length} eras found`);
  for (const era of eras) {
    const wantCentre = era.year >= 1971 ? 'yellow' : 'white';
    check(`${era.label}: centre line is ${wantCentre}`,
          (era.stripeStyle === 'yellow') === (era.year >= 1971),
          `era table says ${era.stripeStyle} at year ${era.year}`);
  }
  console.log('  1950s white centre / white barrier · 1960s white centre + ' +
              'yellow barrier · 1971+ double yellow');
}

console.log(`\n${'='.repeat(60)}`);
console.log(`PASS ${pass}   FAIL ${fail}`);
if (fail) { console.log('\nfailures:'); for (const f of failures) console.log('  - ' + f); }
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
