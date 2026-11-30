/* harness_control.mjs — the driver keeps the wheel, and nothing goes NaN.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Written after the v6.57 showstopper, which was two faults wearing one
 * costume and neither of them was catchable by any harness that existed:
 *
 *   "no left right arrow lateral control"
 *   "THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN"
 *
 * WHAT ACTUALLY HAPPENED, both times on Hannegan and neither on the highway:
 *
 *   THE WHEEL.  The dirt washboard added `wash * washK * 0.92` to the steer
 *   axis and clamped the sum to ±1. On `hannegan_rd` surf.rough is 0.90 and
 *   the summed sines reach ~1.0, so corrugation alone reached ±0.83 and the
 *   rock spikes another ±1.05 on top. The clamp was therefore ALREADY
 *   saturated before the player's input was added, and pressing LEFT or
 *   RIGHT changed nothing. The road was steering the ambulance.
 *
 *   THE BUFFER.  v6.57 let unplowed roads build snow pack about twice as
 *   fast. The renderer rebuilt the entire corridor whenever pack moved 0.07,
 *   with no minimum interval — so on Hannegan that fired every frame.
 *
 * The lesson worth keeping is that BOTH only appeared on the shortest,
 * roughest, least-travelled stage in the game, and every existing harness
 * tested the geometry, the placement and the arithmetic rather than the act
 * of DRIVING. So this file drives.
 *
 * It runs the real game logic against the JS kernel twin with no renderer:
 * game.js is pure arithmetic until something asks it to draw.
 *
 *   node tools/harness_control.mjs
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

/* ---- a renderer-shaped hole ---------------------------------------------- */
function V() { const v = { x: 0, y: 0, z: 0 };
  v.set = (x, y, z) => { v.x = x; v.y = y; v.z = z; return v; }; return v; }
class O3 { constructor() { this.children = []; this.userData = {};
  this.position = V(); this.rotation = V(); this.scale = V(); }
  add(o) { this.children.push(o); return this; } }
const GEO = class { dispose() {} };
const THREE = {
  Group: O3, Object3D: class extends O3 { updateMatrix() {} },
  Mesh: class extends O3 { constructor(g, m) { super(); this.geometry = g; this.material = m; } },
  InstancedMesh: class extends O3 { constructor(g, m, c) { super();
    this.count = c; this.instanceMatrix = {}; } setMatrixAt() {} },
  BoxGeometry: GEO, PlaneGeometry: GEO, CylinderGeometry: GEO, ConeGeometry: GEO,
  TorusGeometry: GEO, SphereGeometry: GEO, CircleGeometry: GEO, BufferGeometry: GEO,
  LatheGeometry: GEO, ShapeGeometry: GEO, Shape: GEO,
  MeshLambertMaterial: class { constructor(o) { Object.assign(this, o || {}); } },
  MeshPhongMaterial: class { constructor(o) { Object.assign(this, o || {}); } },
  MeshBasicMaterial: class { constructor(o) { Object.assign(this, o || {}); } },
  CanvasTexture: class {}, DoubleSide: 2
};
const noop = () => {};
const ctx = () => new Proxy({}, { get: (_, k) =>
  (k === 'createLinearGradient' || k === 'createRadialGradient')
    ? () => ({ addColorStop: noop })
    : k === 'measureText' ? () => ({ width: 10 })
    : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) })
    : noop, set: () => true });
globalThis.window = globalThis;
globalThis.THREE = THREE;
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {},
  getContext: ctx }), addEventListener: noop, removeEventListener: noop,
  getElementById: () => null };
globalThis.performance = { now: () => 0 };

const win = globalThis;
for (const f of ['kernel.js', 'scores.js', 'era.js', 'track.js', 'striping.js',
                 'signs.js', 'geo.js', 'tex.js', 'deer.js', 'weather.js',
                 'furniture.js', 'input.js', 'game.js']) {
  const src = await readFile(join(ROOT, 'live', 'js', f), 'utf8');
  new Function('window', src)(win);
}
const Game = win.AidGame, G = Game.state;

let pass = 0, fail = 0;
const failures = [];
function check(what, ok, why) {
  if (ok) { pass++; console.log(`  ok   ${what}`); }
  else { fail++; failures.push(`${what} — ${why}`); console.log(`  FAIL ${what}\n       ${why}`); }
}

async function loadTrack(stage) {
  const raw = JSON.parse(await readFile(
    join(ROOT, 'live', 'data', `track_${stage}.json`), 'utf8'));
  let poles = null;
  try { poles = JSON.parse(await readFile(
    join(ROOT, 'live', 'data', `poles_${stage}.json`), 'utf8')); } catch (e) {}
  const t = new win.AidTrack.Track(raw, poles);
  t.id = stage;
  return t;
}

/* Drive a stage with a fixed steer command and report what the rig did.
 * `month` matters: a winter run on an unplowed road is the snowed case. */
async function drive(stage, steerCmd, frames, month = 1, era = 5) {
  const t = await loadTrack(stage);
  Game.startRun(t, stage, era, month, 12345);
  G.phase = Game.PHASE.PLAYING;
  const input = { throttle: 1, brake: 0, steer: 0 };
  let nan = null, latMin = Infinity, latMax = -Infinity;
  /* let it get rolling before the steering command is judged */
  for (let i = 0; i < 240; i++) { input.steer = 0; Game.step(1 / 60, input); }
  const lat0 = G.lateral;
  let wrongWay = 0, appliedSum = 0, judged = 0;
  for (let i = 0; i < frames; i++) {
    input.steer = steerCmd;
    Game.step(1 / 60, input);
    /* PER-FRAME AUTHORITY, which is the thing the player actually feels.
     * Only judged while the rig is under the driver's own control — the
     * u-turn, the ramps and the hospital last mile are SUPPOSED to override
     * the wheel and must not be counted as lost control. */
    const onRails = !!(G.junction || G.turn || G.exiting || G.onramp ||
                       G.approach || G.baying);
    if (steerCmd !== 0 && !onRails) {
      judged++;
      const a = G.steerApplied;
      if (typeof a === 'number' && Number.isFinite(a)) {
        appliedSum += a * Math.sign(steerCmd);
        if (Math.sign(a) !== Math.sign(steerCmd)) wrongWay++;
      }
    }
    for (const k of ['speed', 'lateral', 'yaw', 'patient', 'grip', 'distance',
                     'roadRough', 'roadShake', '_roadHalf', '_roadSh']) {
      const v = G[k];
      if (typeof v === 'number' && !Number.isFinite(v) && !nan) nan = k;
    }
    if (G.lateral < latMin) latMin = G.lateral;
    if (G.lateral > latMax) latMax = G.lateral;
  }
  return { lat0, lat1: G.lateral, moved: G.lateral - lat0, nan,
           latMin, latMax, speed: G.speed, rough: G.roadRough,
           pack: G.wx ? (G.wx.snowCover || 0) : 0,
           unplowed: !!(G.wx && G.wx.snowUnplowed),
           /* fraction of judged frames where the wheel went the OTHER way */
           wrongWay: judged ? wrongWay / judged : 0,
           /* mean applied lock in the commanded direction, -1..1 */
           authority: judged ? appliedSum / judged : 0 };
}

/* Every stage that has a surveyed track of its own. The FS spurs are the
 * point of this file, but a regression that only fires on the highway is
 * just as bad, so all of them are driven. */
const STAGES = ['baker_stjoe', 'hannegan_rd', 'church_mtn_rd', 'nooksack_sr9',
                'skagit_sr20', 'harborview_i5'];

console.log('\n=== 1. THE DRIVER KEEPS THE WHEEL ===========================');
/* Full lock must move the rig in the commanded direction on EVERY road,
 * including the worst one. This is the assertion that v6.57 failed. */
/* NET DRIFT IS THE WRONG MEASUREMENT, and the first version of this file
 * used it and passed on the known-bad build. Over 900 frames a saturating
 * washboard averages out: the corrugation is a zero-mean oscillation, so the
 * player's +1 still biases the sum and the rig still drifts a metre. It
 * looks like control and is not. What the player feels is whether THIS
 * frame's wheel is going where they pointed it, so that is what is measured:
 * the mean applied lock in the commanded direction, and how often the wheel
 * goes the other way entirely. */
for (const stage of STAGES) {
  for (const [dir, nm] of [[1, 'LEFT'], [-1, 'RIGHT']]) {
    let r;
    try { r = await drive(stage, dir, 900, 1); }
    catch (e) { check(`${stage} drives at all`, false, e.message); continue; }
    console.log(`    ${stage} ${nm}: authority ${r.authority.toFixed(2)} · ` +
                `wrong-way ${(r.wrongWay * 100).toFixed(1)}% · ` +
                `drift ${r.moved.toFixed(2)} m`);
    check(`${stage}: full ${nm} lock keeps the wheel`,
          r.nan === null && r.authority > 0.45 && r.wrongWay < 0.12,
          r.nan ? `G.${r.nan} went NaN`
                : `mean applied lock ${r.authority.toFixed(2)} and the wheel ` +
                  `went the WRONG way on ${(r.wrongWay * 100).toFixed(1)}% of ` +
                  `frames — the surface is overruling the driver`);
  }
}

console.log('\n=== 2. THE ROAD STILL FIGHTS YOU ============================');
/* The other half: the fix must not have flattened the feature. Hands off the
 * wheel on a washboard road must still wander, and it must wander MORE than
 * the paved highway does. */
const loose = await drive('hannegan_rd', 0, 900, 7);
const paved = await drive('baker_stjoe', 0, 900, 7);
const looseSwing = loose.latMax - loose.latMin;
const pavedSwing = paved.latMax - paved.latMin;
console.log(`  hannegan swing ${looseSwing.toFixed(2)} m · ` +
            `baker swing ${pavedSwing.toFixed(2)} m`);
check('hands off, a dirt road still throws the rig around',
      looseSwing > 0.25,
      `only ${looseSwing.toFixed(2)} m of wander — the washboard has been ` +
      `neutered, which is the opposite failure`);
check('the dirt road is rougher than the highway',
      looseSwing > pavedSwing,
      `${looseSwing.toFixed(2)} vs ${pavedSwing.toFixed(2)}`);
check('the FS spur reports a dirt surface',
      loose.rough > 0.5, `roadRough ${loose.rough}`);

console.log('\n=== 2b. BUT THE INTENDED RAILS STILL WIN =====================');
/* Douglas, and this is the boundary that matters:
 *
 *   "there are rare cases in the stage transitions where the u-turn and
 *    stuff are forced autopilot like the last approach to the hospital as
 *    the ambulance decreases speed to end the mission, so temper giving the
 *    player authority with the intended things."
 *
 * He is right, and those predate this bug by many versions. The turnaround,
 * the exit ramp, the on-ramp and the city last mile all deliberately take
 * the wheel, because being taken down a ramp at speed is not a skill test.
 *
 * Section 1 above asserts authority on ORDINARY road. This section asserts
 * the opposite where the opposite is correct — so that no future attempt to
 * "give the player more control" can quietly dismantle the on-rails
 * transitions by widening the fix that closed v6.57.
 *
 * The guard is structural: the washboard block that section 1 fixed is
 * already gated off entirely during those states, and it must stay that way.
 */
const gsrc = await readFile(join(ROOT, 'live', 'js', 'game.js'), 'utf8');
const washGate = /surf\s*&&\s*surf\.dirt[\s\S]{0,260}?!G\.junction[\s\S]{0,120}?!G\.turn[\s\S]{0,120}?!G\.exiting[\s\S]{0,120}?!G\.onramp/.test(gsrc);
check('the washboard is gated off during junction / turn / exit / on-ramp',
      washGate,
      'the surface model must not touch the wheel while the rig is on rails ' +
      'for a u-turn, a ramp or the hospital last mile');
check('the city last mile still owns the roadway width',
      /if\s*\(G\.approach\s*\|\|\s*G\.baying\)\s*return;/.test(gsrc),
      'syncRoadwayWidth must keep yielding to armApproach / armBay');
check('the turnaround still overrides the driver',
      /THE TURNAROUND[\s\S]{0,600}?OVERRIDES THE DRIVER/i.test(gsrc),
      'the on-rails contract for the u-turn has been weakened');

console.log('\n=== 3. NOTHING GOES NaN, ON ANY ROAD, IN ANY SEASON =========');
/* The NaN reached the vertex buffer, but it can only get there through the
 * published state, so this is where to catch it. January and July because
 * the snow model is the thing that changed. */
for (const stage of STAGES) {
  for (const month of [1, 7]) {
    let r;
    try { r = await drive(stage, 0.4, 600, month); }
    catch (e) { check(`${stage} m${month} survives`, false, e.message); continue; }
    check(`${stage} month ${month}: no NaN in the published state`,
          r.nan === null, `G.${r.nan} went NaN`);
  }
}

console.log('\n=== 4. THE ROADWAY IS ALWAYS A REAL WIDTH ===================');
/* _roadHalf / _roadSh are handed straight to ac_set_roadway AND read back by
 * the renderer to build the road mesh, so a bad value here is exactly how a
 * NaN reaches a vertex. Both kernels also reinterpret a shoulder <= 0.2 as
 * "use the default", so a hazard that means it must not pass 0. */
const HAZ = win.AidGame.FS_HAZARDS || null;
if (HAZ) {
  let bad = [];
  for (const [stage, list] of Object.entries(HAZ))
    for (const h of list) {
      if (!(h.half > 0.5)) bad.push(`${stage}/${h.id} half=${h.half}`);
      if (!(h.sh > 0.2)) bad.push(`${stage}/${h.id} sh=${h.sh} (<=0.2 is ` +
        `silently replaced by the kernel default — say 0.25, not 0)`);
    }
  check('every FS hazard declares a width both kernels will accept',
        bad.length === 0, bad.join('; '));
} else {
  check('FS_HAZARDS is reachable for testing', false,
        'game.js does not export FS_HAZARDS, so the pinch table is untestable');
}

console.log('\n=== 5. THE SNOW REBUILD IS RATE-LIMITED =====================');
/* Not drivable without a renderer, so this is asserted on the source: the
 * corridor rebuild must be behind BOTH a threshold and a minimum interval.
 * Without the interval an unplowed road rebuilds the world every frame. */
const rsrc = await readFile(join(ROOT, 'live', 'js', 'render3d.js'), 'utf8');
check('the snow-pack corridor rebuild has a minimum interval',
      /_packT[\s\S]{0,400}?baseStation\s*=\s*-99999/.test(rsrc),
      'a pack that builds fast will rebuild the whole corridor every frame');
check('the road mesh fences non-finite vertices',
      /_roadNaN/.test(rsrc),
      'one NaN vertex poisons the whole buffer and prints once per frame ' +
      'for the rest of the session');

console.log('\n=== 5b. A RESTING CONTROLLER CANNOT MUTE THE KEYBOARD =======');
/* Douglas, v6.58: "no lateral control at all right from the start", on SR-542,
 * before Hannegan, on every run.
 *
 * It was never the road. `sample()` wrote the keyboard's steer and then the
 * gamepad block OVERWROTE it: `if (Math.abs(ax) > 0.12) s.steer = -ax;`. A
 * real analogue stick does not rest at zero — around 0.18 is ordinary — and
 * 0.18 clears a 0.12 dead zone. So a controller lying still on the desk pinned
 * the wheel and the arrow keys were read, written, and discarded one line
 * later, every frame.
 *
 * Asserted by driving a FAKE PAD at rest against a held arrow key, because
 * the property is behavioural: the active device wins. */
{
  const isrc = await readFile(join(ROOT, 'live', 'js', 'input.js'), 'utf8');
  const mkPad = (axis0) => ({
    connected: true, axes: [axis0, 0],
    buttons: Array.from({ length: 8 }, () => ({ value: 0, pressed: false }))
  });
  /* input.js registers its listeners on `window`; capture them, then feed the
   * real handler synthetic key events so the REAL key map is exercised. */
  function withKeys(codes, padAxis) {
    const handlers = {};
    const w = {
      navigator: padAxis === null ? {} :
        { getGamepads: () => [mkPad(padAxis)] },
      addEventListener: (t, fn) => { handlers[t] = fn; },
      removeEventListener() {},
      dispatchEvent() {},
      CustomEvent: function (n, o) { return { type: n, detail: o && o.detail }; }
    };
    new Function('window', isrc)(w);
    const I = w.AidInput;
    I.bind();
    for (const c of codes)
      if (handlers.keydown) handlers.keydown({ code: c, preventDefault() {},
                                               repeat: false });
    return I.sample();
  }
  const restingPad = 0.187;          /* the value observed in the wild */
  const held = withKeys(['ArrowLeft'], restingPad);
  check('a held arrow beats a resting stick',
        held && Math.abs(held.steer - 1) < 1e-6,
        `steer came out ${held && held.steer} — the pad overwrote the keyboard, ` +
        `which is the v6.58 showstopper exactly`);
  const idle = withKeys([], restingPad);
  check('a resting stick inside the dead zone steers nothing',
        idle && idle.steer === 0,
        `idle steer ${idle && idle.steer} — dead zone too small for real hardware`);
  const pushed = withKeys([], 0.8);
  check('a deliberately pushed stick still steers',
        pushed && Math.abs(pushed.steer) > 0.5,
        'the fix must not disable the pad, only give the keyboard precedence');
  const noPad = withKeys(['ArrowRight'], null);
  check('the keyboard alone still steers',
        noPad && Math.abs(noPad.steer + 1) < 1e-6,
        `steer ${noPad && noPad.steer}`);
}

console.log('\n=== 6. A NaN CANNOT REACH A VERTEX BUFFER ===================');
/* THE v6.57 SHOWSTOPPER, tracked to its author.
 *
 * Every poisoned geometry in a captured session was built by
 * Beams.geometry() — the bridge member accumulator — reached through
 * rebuildCity. The degenerate-member guard read `if (L < 1e-4) return;`, and
 * `NaN < 1e-4` is false, so one non-finite coordinate built thirty-six NaN
 * vertices and took the entire bridge with it.
 *
 * This is asserted by CALLING it with the poison rather than by reading the
 * source, because the property that matters is behavioural. */
const bsrc = await readFile(join(ROOT, 'live', 'js', 'bridges.js'), 'utf8');
const bwin = { THREE };
new Function('window', bsrc)(bwin);
const B = bwin.AidBridges;
B.init(THREE);
if (B && B.Beams) {
  const POISON = [
    ['x0', [NaN, 0, 0, 10, 0, 0, 1, 1]],
    ['y1', [0, 0, 0, 10, NaN, 0, 1, 1]],
    ['z1', [0, 0, 0, 10, 0, NaN, 1, 1]],
    ['width', [0, 0, 0, 10, 0, 0, NaN, 1]],
    ['height', [0, 0, 0, 10, 0, 0, 1, NaN]],
    ['undefined coord', [0, 0, 0, undefined, 0, 0, 1, 1]],
    ['Infinity', [0, 0, 0, Infinity, 0, 0, 1, 1]]
  ];
  let leaked = [];
  for (const [nm, args] of POISON) {
    const acc = new B.Beams();
    acc.box.apply(acc, args);
    const bad = acc.pos.some((v) => !Number.isFinite(v));
    if (acc.pos.length || bad) leaked.push(`${nm} produced ${acc.pos.length} floats`);
  }
  check('a non-finite member is refused instead of drawn',
        leaked.length === 0,
        leaked.join('; ') + ' — `NaN < 1e-4` is false, so a `<` guard does ' +
        'not reject NaN; the comparison must be inverted');

  /* and an honest member must still build, or the fence has eaten the feature */
  const good = new B.Beams();
  good.box(0, 0, 0, 10, 0, 0, 1, 1);
  check('an ordinary member still builds',
        good.pos.length === 108 && good.pos.every((v) => Number.isFinite(v)),
        `got ${good.pos.length} floats`);
  check('geometry() refuses a poisoned buffer rather than emitting it',
        (function () {
          const g = new B.Beams();
          g.pos.push(0, 0, 0, 1, 1, 1, NaN, 0, 0);
          return g.geometry() === null;
        })(),
        'one NaN vertex makes the bounding sphere NaN, which fails every ' +
        'frustum test and prints once per frame forever');
} else {
  check('bridges.js exports Beams for testing', false, 'not exported');
}

console.log('\n=== JUNCTION APPROACH AND ASYNC LOAD =======================');
await drive('baker_stjoe', 0, 1, 7);
let stageRequests=0;
const savedRequest=Game.requestStage;
Game.requestStage=()=>{stageRequests++;};
G.phase=Game.PHASE.JUNCTION;
G.goal=G.track.length-100;
G.time=1000;
G.junction={t:0,dur:2.2,dir:1,atM:G.distance+1000,target:'everson_north',fromStage:'baker_stjoe'};
for(let frame=0;frame<240;frame++)Game.step(1/60,{throttle:0,brake:1,steer:0});
check('a committed turn waits until the actual junction',stageRequests===0,
      'stage changed while still approaching the junction');
G.distance=G.junction.atM;
for(let frame=0;frame<300;frame++)Game.step(1/60,{throttle:0,brake:1,steer:0});
check('one junction issues one asynchronous load',stageRequests===1,
      `issued ${stageRequests} stage requests for one turn`);
Game.requestStage=savedRequest;

for(const direction of [-1,1])for(const initialSpeed of [4,28]){
  await drive('baker_stjoe',0,1,7);
  const junctionM=G.track.metresAtMilepost(7);
  Object.assign(G,{phase:Game.PHASE.JUNCTION,dir:direction,distance:junctionM-80*direction,
    startDistance:junctionM-80*direction,goal:junctionM+1000*direction,time:1000,
    turn:null,approach:null,exiting:null,onramp:null,sideRoad:null});
  win.AidKernel.api.ac_sim_reset(initialSpeed);
  G.junction={t:0,dur:2.2,dir:1,atM:junctionM,target:'dewey_rd',fromStage:'baker_stjoe'};
  const requested=[];let overshoot=0;
  Game.requestStage=()=>{requested.push(G.distance);};
  for(let frame=0;frame<1200;frame++){
    Game.step(1/60,{throttle:1,brake:0,steer:0});
    overshoot=Math.max(overshoot,(G.distance-junctionM)*direction);
  }
  check(`turn loads at source junction dir=${direction} speed=${initialSpeed}`,
    requested.length===1&&Math.abs(requested[0]-junctionM)<0.001,
    `requests=${requested.length}, station error=${requested[0]-junctionM}`);
  check(`turn cannot drive past source junction dir=${direction} speed=${initialSpeed}`,
    overshoot<0.001,`overshot ${overshoot} metres before loading the destination`);
  Game.requestStage=savedRequest;
}

console.log('\n=== ROAD CONDITIONS RETAIN JUNCTION COMMANDS =============');
// Surface braking used to reconstruct a partial input object and discard
// A/D arming and O, intermittently swallowing ordinary gravel-road turns.
for(const condition of ['gravel','flood'])for(const phase of [0,.03,.09,.2,.35,.6]){
  const t=await loadTrack('silverlake_rd');
  G.mission={id:'silverlake-input',stage:t.id,kind:'TRANSPORT',dir:-1,
    fromFrac:.9,toFrac:0,dest:'PEACEHEALTH ST JOSEPH'};
  Game.startRun(t,t.id,7,7,12345);
  const f=Game.STAGES[t.id].forks.find(f=>f.left==='silverlake_approach');
  Object.assign(G,{phase:Game.PHASE.PLAYING,distance:f.metres+20,dir:-1,goal:0,
    startDistance:t.length,time:1000,elapsed:phase,roaming:true,redispatched:true,
    forkGraceM:0,forksTaken:{},forkPromptIdx:-1,forkArm:null,turn:null,
    junction:null,approach:null,exiting:null,onramp:null,baying:null,sideRoad:null,
    needReverse:false,wx:{kind:condition==='flood'?'flood':'clear',intensity:1}});
  win.AidKernel.api.ac_sim_reset(12);G.speed=12;
  const arms=Game.resolveForkSides(f,t.bearingAt(G.distance,-1));
  const left=arms.left==='silverlake_approach';
  Game.step(.01,{throttle:1,brake:0,steer:0,forkLeft:left,forkRight:!left});
  check(`${condition} phase ${phase}: driver can arm the real return turn`,
    G.forkArm===(left?'left':'right'),'surface input modifier swallowed A/D');
  Game.step(.01,{throttle:1,brake:0,steer:0,confirmEdge:true,careAway:true});
  check(`${condition} phase ${phase}: commitment retains O override`,
    G.junction?.target==='silverlake_approach'&&G.junction?.careAway===true,
    'lost selected junction or care-away command');
}

console.log('\n' + '='.repeat(60));
console.log(`PASS ${pass}   FAIL ${fail}`);
if (failures.length) {
  console.log('\nfailures:');
  for (const f of failures) console.log('  - ' + f);
}
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
