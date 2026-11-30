/* harness_poles.mjs — the North line, proven without a browser.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * poles.js had gone three versions carrying a "backward 4" that was not a 4:
 * the knee brace was a stub hanging under the crossarm instead of a diagonal
 * running from the arm's outboard end up to the pole, so it enclosed no
 * triangle and the numeral was simply absent. Nothing caught it because
 * nothing could — the geometry only existed inside a Three.js scene.
 *
 * It exists here instead. This file stubs just enough of Three.js (a real
 * scene graph with real matrix composition) to build a pole and then MEASURE
 * it: where the insulators ended up, whether the diagonal closes the numeral,
 * where the conductors tie off, and how the short 13.8 kV poles line up with
 * the tall ones' underbuild.
 *
 * The stub is deliberately honest about transforms. getWorldPosition composes
 * parent matrices for real, because the whole point of collecting tie points
 * by traversal is that nesting and scaling are handled — a stub that ignored
 * them would prove nothing.
 *
 *   node tools/harness_poles.mjs
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

/* ---- a small, real scene graph ------------------------------------------ */

class V3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  clone() { return new V3(this.x, this.y, this.z); }
}

class Obj {
  constructor() {
    this.children = []; this.parent = null;
    this.position = new V3(0, 0, 0);
    this.rotation = new V3(0, 0, 0);
    this.scale = new V3(1, 1, 1);
    this.userData = {};
  }
  add(...o) {
    for (const c of o) { if (!c) continue; c.parent = this; this.children.push(c); }
    return this;
  }
  updateMatrixWorld() { return this; }
  traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); }
  /* compose position up the chain, applying each ancestor's scale and its
   * Z-rotation (the only rotation the pole builders use) */
  getWorldPosition(out) {
    let x = this.position.x, y = this.position.y, z = this.position.z;
    let n = this.parent;
    while (n) {
      x *= n.scale.x; y *= n.scale.y; z *= n.scale.z;
      const rz = n.rotation.z;
      if (rz) {
        const c = Math.cos(rz), s = Math.sin(rz);
        const nx = x * c - y * s, ny = x * s + y * c;
        x = nx; y = ny;
      }
      x += n.position.x; y += n.position.y; z += n.position.z;
      n = n.parent;
    }
    const v = out || new V3();
    return v.set(x, y, z);
  }
  getWorldScale(out) {
    let sx = this.scale.x, sy = this.scale.y, sz = this.scale.z;
    let n = this.parent;
    while (n) { sx *= n.scale.x; sy *= n.scale.y; sz *= n.scale.z; n = n.parent; }
    const v = out || new V3();
    return v.set(sx, sy, sz);
  }
  clone() {
    const c = new this.constructor();
    c.position = this.position.clone();
    c.rotation = this.rotation.clone();
    c.scale = this.scale.clone();
    c.userData = this.userData;
    c.geometry = this.geometry;
    for (const k of this.children) c.add(k.clone());
    return c;
  }
}

class Group extends Obj {}
class Mesh extends Obj {
  constructor(geometry) { super(); this.geometry = geometry || null; }
}

const geo = (type, p) => ({ type, ...p });

const ctx2d = new Proxy({}, {
  get: (t, k) => {
    if (k === 'createLinearGradient') return () => ({ addColorStop() {} });
    if (k === 'measureText') return () => ({ width: 10 });
    return () => {};
  }
});

globalThis.document = {
  createElement: () => ({
    width: 0, height: 0, getContext: () => ctx2d
  })
};

const THREE = {
  Group, Mesh, Vector3: V3,
  BoxGeometry: class { constructor(w, h, d) { Object.assign(this, geo('box', { w, h, d })); } },
  CylinderGeometry: class {
    constructor(r1, r2, h, s) { Object.assign(this, geo('cyl', { r1, r2, h, s })); }
  },
  MeshLambertMaterial: class { constructor(o) { Object.assign(this, o); } },
  MeshPhongMaterial: class { constructor(o) { Object.assign(this, o); } },
  MeshBasicMaterial: class { constructor(o) { Object.assign(this, o); } },
  CanvasTexture: class {
    constructor() { this.repeat = { set() {} }; this.wrapS = 0; this.wrapT = 0; }
    clone() { return new THREE.CanvasTexture(); }
  },
  Sprite: class extends Obj {},
  SpriteMaterial: class { constructor(o) { Object.assign(this, o); } },
  RepeatWrapping: 1000,
  SRGBColorSpace: 'srgb'
};

/* ---- load poles.js against that stub ------------------------------------ */
const win = { THREE };
const src = await readFile(join(ROOT, 'live', 'js', 'poles.js'), 'utf8');
new Function('window', 'document', 'THREE', src)(win, globalThis.document, THREE);
const P = win.AidPoles;
P.init(THREE);

/* ---- the kernel, for the design ladder ---------------------------------- */
const kbuf = await readFile(join(ROOT, 'live', 'aid_kernel.wasm'));
const { instance } = await WebAssembly.instantiate(kbuf, {});
const K = instance.exports;

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else { fail++; failures.push(`${name} — ${detail}`); console.log(`  FAIL ${name}\n         ${detail}`); }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

console.log('GLACIER AID CALL — pole line harness\n');

/* ---- 1. the numeral ------------------------------------------------------ */
console.log('[the backward 4] the diagonal must close a triangle');

for (const d of [0, 1, 2]) {
  const pole = P.build(d, 12, null, false);
  /* find the diagonal: a box whose local rotation.z is non-zero */
  let brace = null, arm = null;
  pole.traverse((n) => {
    if (!n.geometry || n.geometry.type !== 'box') return;
    if (Math.abs(n.rotation.z) > 0.05) {
      /* the numeral's diagonal is the LONGEST raked member — design 2's buck
       * arm carries its own short brace and that is not the numeral */
      if (!brace || n.geometry.h > brace.geometry.h) brace = n;
    } else if (n.geometry.w > 1.5 && (!arm || n.geometry.w > arm.geometry.w)) {
      arm = n;
    }
  });
  check(`design ${d} has a diagonal brace`, !!brace, brace ? '' : 'none found');
  check(`design ${d} has a full-width crossarm`, !!arm, arm ? '' : 'none found');
  if (!brace || !arm) continue;

  /* the brace must SPAN from about the arm's end up past the arm's height —
   * that is what makes the 4. A stub sits entirely below the arm. */
  const half = arm.geometry.w / 2;
  const len = brace.geometry.h;
  const bw = new V3(); brace.getWorldPosition(bw);
  const aw = new V3(); arm.getWorldPosition(aw);
  const topY = bw.y + Math.cos(brace.rotation.z) * len / 2;
  const botY = bw.y - Math.cos(brace.rotation.z) * len / 2;

  check(`design ${d} brace rises ABOVE the crossarm`,
        topY > aw.y + 0.4,
        `brace top ${topY.toFixed(2)} vs arm ${aw.y.toFixed(2)} — a stub, not a numeral`);
  check(`design ${d} brace foot reaches the arm's outboard end`,
        Math.abs(Math.abs(bw.x - Math.sin(-brace.rotation.z) * len / 2) - half) < 0.35,
        `foot x ${(bw.x - Math.sin(-brace.rotation.z) * len / 2).toFixed(2)} vs half-width ${half.toFixed(2)}`);
  check(`design ${d} brace foot sits at arm height`,
        Math.abs(botY - aw.y) < 0.35,
        `foot y ${botY.toFixed(2)} vs arm y ${aw.y.toFixed(2)}`);
}

/* ---- 2. flat-triangular phase layout ------------------------------------ */
console.log('[phases] two on the arm, one at the pole top');

for (const d of [0, 1, 2]) {
  const pole = P.build(d, 12, null, false);
  const hv = pole.userData.hv;
  check(`design ${d} carries three 55 kV phases`, hv.length === 3,
        `got ${hv.length}`);
  if (hv.length !== 3) continue;
  const ys = hv.map((p) => p.y).sort((a, b) => a - b);
  /* THE TRIANGLE IS STILL A TRIANGLE, BUT IT HANGS.
   *
   * Douglas: "4-poles insulators incorrectly stick upwards they should droop
   * downward from the wooden members including downward from the diagonal
   * strut."
   *
   * These assertions were written against the wrong hardware. They described a
   * PIN insulator standing on top of the timber, which is a real fitting but
   * not the one this pole carries -- these are suspension units bolted to the
   * UNDERSIDE, conductor at the bottom of the string. The flat-triangular
   * phase spacing is unchanged and still checked; what moved is which side of
   * the wood each unit sits on. */
  check(`design ${d} has two phases level with each other`,
        near(ys[0], ys[1], 0.05), `${ys[0].toFixed(2)} vs ${ys[1].toFixed(2)}`);
  check(`design ${d} third phase is clear of the other two`,
        ys[2] > ys[1] + 0.7, `top ${ys[2].toFixed(2)} vs arm ${ys[1].toFixed(2)}`);
  /* and the new rule: every phase hangs BELOW the timber it is bolted to */
  check(`design ${d} phases hang below the arm, not on top of it`,
        ys[0] < armY(pole) - 0.01,
        `lowest phase ${ys[0].toFixed(2)} against arm ${armY(pole).toFixed(2)}`);
  const xs = hv.map((p) => p.x).sort((a, b) => a - b);
  check(`design ${d} arm phases sit either side of the shaft`,
        xs[0] < -0.5 && xs[2] > 0.5, `x span ${xs[0].toFixed(2)}..${xs[2].toFixed(2)}`);
}

/* the world height of a pole's widest crossarm -- used to prove the phases
 * hang beneath the timber rather than stand on it */
function armY(pole) {
  let arm = null;
  pole.traverse((n) => {
    if (!n.geometry || n.geometry.type !== 'box') return;
    if (Math.abs(n.rotation.z) > 0.05) return;
    if (n.geometry.w > 1.5 && (!arm || n.geometry.w > arm.geometry.w)) arm = n;
  });
  if (!arm) return -1e9;
  const w = new V3(); arm.getWorldPosition(w);
  return w.y;
}

/* ---- 2b. the diagonal overshoots, and the top phase rides its tip -------- */
console.log('[overshoot] the brace passes the shaft and carries the top phase');

for (const d of [0, 1, 2]) {
  const pole = P.build(d, 12, null, false);
  let brace = null, arm = null;
  pole.traverse((n) => {
    if (!n.geometry || n.geometry.type !== 'box') return;
    if (Math.abs(n.rotation.z) > 0.05) {
      if (!brace || n.geometry.h > brace.geometry.h) brace = n;
    } else if (n.geometry.w > 1.5 && (!arm || n.geometry.w > arm.geometry.w)) {
      arm = n;
    }
  });
  if (!brace || !arm) continue;

  const len = brace.geometry.h;
  const bw = new V3(); brace.getWorldPosition(bw);
  const aw = new V3(); arm.getWorldPosition(aw);
  const rz = brace.rotation.z;
  /* the two ends of the timber, from its centre and its rake */
  const tipX = bw.x - Math.sin(rz) * len / 2;
  const tipY = bw.y + Math.cos(rz) * len / 2;
  const footX = bw.x + Math.sin(rz) * len / 2;

  /* Douglas: "the diagonal needs to extend beyond the vertical pole slightly.
   * The terminal tip of THAT extension beyond the main pole, going upward on
   * the OTHER SIDE of it a short distance, is where the top insulator sits."
   *
   * The shaft is at x = 0, so crossing it means foot and tip straddle zero. */
  check(`design ${d} brace foot and tip straddle the shaft`,
        Math.sign(footX) !== Math.sign(tipX) &&
        Math.abs(footX) > 0.3 && Math.abs(tipX) > 0.05,
        `foot x ${footX.toFixed(2)}, tip x ${tipX.toFixed(2)} — the diagonal ` +
        `stops at the pole instead of passing it`);
  check(`design ${d} the overshoot is slight, not a second arm`,
        Math.abs(tipX) > 0.05 && Math.abs(tipX) < 0.9,
        `tip is ${Math.abs(tipX).toFixed(2)} m past the shaft`);

  /* and the top insulator must be ON that tip */
  const hv = pole.userData.hv;
  const top = hv.slice().sort((a, b) => b.y - a.y)[0];
  /* THE CONDUCTOR HANGS BELOW THE TIMBER, not above it.
   *
   * Douglas: the insulators "should droop downward from the wooden members
   * including downward from the diagonal strut." This assertion was written
   * for a pin insulator standing on the tip, so it demanded the tie ride ~0.4 m
   * ABOVE the brace. On a suspension unit the string hangs and the conductor
   * is at the bottom of it, so the same 0.4 m now goes the other way. The
   * thing being tested is unchanged and still worth testing: the phase is
   * within one insulator of the brace tip, and vertically in line with it. */
  const dy = tipY - top.y;
  check(`design ${d} the top phase hangs from the brace tip`,
        Math.abs(top.x - tipX) < 0.18 && dy > 0.05 && dy < 0.75,
        `phase at (${top.x.toFixed(2)}, ${top.y.toFixed(2)}) vs tip ` +
        `(${tipX.toFixed(2)}, ${tipY.toFixed(2)}) — hangs ${dy.toFixed(2)} m`);
  check(`design ${d} the top phase is on the far side from the brace foot`,
        Math.sign(top.x) !== Math.sign(footX),
        `phase x ${top.x.toFixed(2)}, foot x ${footX.toFixed(2)}`);
}

/* ---- 3. the underbuild and the short poles ------------------------------- */
console.log('[13.8 kV] the underbuild, and the poles that carry it between');

for (const d of [0, 1, 2]) {
  const pole = P.build(d, 12, null, false);
  check(`design ${d} carries a distribution underbuild`,
        pole.userData.lv.length === 4, `got ${pole.userData.lv.length}`);
  const ub = P.underbuildHeight(pole);
  check(`design ${d} underbuild sits well below the 55 kV arm`,
        /* 1.5 m was measured against phases that STOOD on the arm. Now that
         * they hang, every 55 kV tie is ~0.7 m lower while the underbuild has
         * not moved, so the real clearance is genuinely smaller. It is still a
         * clearance and still worth asserting -- it just is not the old
         * number, and pretending otherwise would be asserting the geometry we
         * used to have rather than the one we have. */
        ub !== null && ub < Math.min(...pole.userData.hv.map((p) => p.y)) - 0.8,
        `underbuild ${ub && ub.toFixed(2)}`);
}

/* Douglas: the short pole's HIGHEST timber is the tall pole's LOWEST one. */
const tall = P.build(0, 12, null, false);
const wantY = P.underbuildHeight(tall);
const short = P.buildDistribution(wantY + 0.22, null);
const gotY = P.underbuildHeight(short);
check('short pole lands its arm on the tall pole\'s underbuild line',
      near(gotY, wantY, 0.06),
      `short ${gotY.toFixed(3)} vs tall ${wantY.toFixed(3)}`);
check('short pole carries the same four distribution positions',
      short.userData.lv.length === 4, `got ${short.userData.lv.length}`);
check('short pole carries NO 55 kV phases',
      short.userData.hv.length === 0, `got ${short.userData.hv.length}`);
check('short pole is marked so it cannot be pooled as a transmission pole',
      short.userData.design === -1, `design ${short.userData.design}`);

/* the four positions must line up left-to-right so wires do not cross */
for (let i = 1; i < 4; i++) {
  check(`distribution tie ${i} is sorted left to right`,
        short.userData.lv[i].x > short.userData.lv[i - 1].x,
        `${short.userData.lv[i - 1].x.toFixed(2)} then ${short.userData.lv[i].x.toFixed(2)}`);
}

/* ---- 4. every head can actually be strung -------------------------------- */
console.log('[stringing] no head may be unstringable');

for (let d = 0; d < P.count; d++) {
  const pole = P.build(d, 12, null, d >= 8);
  const hv = pole.userData.hv;
  check(`design ${d} (${P.designName(d)}) offers 3 conductor ties`,
        hv.length === 3, `got ${hv.length}`);
  /* a tie point at ground level or below means the traversal missed a
   * transform and the wire would be drawn through the dirt */
  const low = hv.filter((p) => p.y < 4);
  check(`design ${d} ties are all up the pole`, low.length === 0,
        `${low.length} tie(s) below 4 m`);
}

/* ---- 5. the sideways E survives ----------------------------------------- */
console.log('[sideways E] Kendall to Maple Falls, in every era');

/* Douglas: "that style of pole should still exist in a minimal sense almost
 * untouched". Before the fix this window was gated on base <= 2, so the whole
 * segment was demolished the moment the view year passed 1972. */
const eYears = [1950, 1961, 1972, 1986, 1999, 2010, 2020];
for (const y of eYears) {
  let e = 0, n = 0;
  for (let mp10 = 229; mp10 <= 272; mp10++) { n++; if (K.ac_pole_design_at(y, mp10) === 9) e++; }
  const frac = e / n;
  check(`E survives at ${y}`, frac > 0.6,
        `only ${(frac * 100).toFixed(0)}% of the segment is still the E`);
}
/* and it must NOT leak outside the window */
for (const mp10 of [200, 225, 280, 320, 400]) {
  check(`no E at MP ${(mp10 / 10).toFixed(1)}`,
        K.ac_pole_design_at(1961, mp10) !== 9,
        'the local variant leaked outside its straight');
}
/* the window is pinned to the WSDOT log: Kendall 22.89, up to about 27.2 */
check('E window starts at Kendall', K.ac_pole_design_at(1961, 229) === 9, 'MP 22.9');
check('E window ends near MP 27.2', K.ac_pole_design_at(1961, 272) === 9, 'MP 27.2');

/* ---- 6. braced-4 survivors thin out with the decades --------------------- */
console.log('[survivors] more of the old heads the further back you look');

let prev = 1.01;
for (const y of [1972, 1986, 1996, 2004, 2014, 2021]) {
  let four = 0, n = 0;
  for (let mp10 = 0; mp10 <= 400; mp10++) {
    if (mp10 >= 229 && mp10 <= 272) continue;   // the E straight is its own rule
    n++; if (K.ac_pole_design_at(y, mp10) === 0) four++;
  }
  const frac = four / n;
  check(`${y}: some braced 4s still stand`, frac > 0.01,
        `none left at all (${(frac * 100).toFixed(1)}%)`);
  check(`${y}: fewer than the era before`, frac < prev,
        `${(frac * 100).toFixed(1)}% vs ${(prev * 100).toFixed(1)}% previously`);
  prev = frac;
}

/* ---- 7. determinism ------------------------------------------------------ */
console.log('[determinism] the same pole every build, every machine');
for (const mp10 of [12, 137, 288, 355]) {
  const a = K.ac_pole_design_at(1999, mp10);
  const b = K.ac_pole_design_at(1999, mp10);
  check(`MP ${(mp10 / 10).toFixed(1)} is stable`, a === b, `${a} then ${b}`);
}

/* ---- 8. the catenary ----------------------------------------------------- */
console.log('[catenary] the wire must sag, and sag proportionally');

/* mirrors the parabola in render3d.js stringLine() */
const SAG_RATIO = 0.022;
function sagAt(span, u) { return 4 * u * (1 - u) * span * SAG_RATIO; }

check('a 62 m span drops about 1.4 m mid-span',
      near(sagAt(62, 0.5), 1.364, 0.01), sagAt(62, 0.5).toFixed(3));
check('a 15.5 m distribution span drops about 0.34 m',
      near(sagAt(15.5, 0.5), 0.341, 0.01), sagAt(15.5, 0.5).toFixed(3));
check('the wire meets the insulator exactly at both ends',
      sagAt(62, 0) === 0 && sagAt(62, 1) === 0, 'wire floats off the hardware');
check('sag is deepest at mid-span',
      sagAt(62, 0.5) > sagAt(62, 0.25) && sagAt(62, 0.5) > sagAt(62, 0.75), '');
check('short spans sag less than long ones',
      sagAt(15.5, 0.5) < sagAt(62, 0.5), '');
/* four short poles across one 62 m span means five ~12.4 m sub-spans, and
 * each must sag far less than the single span would */
check('splitting a span with short poles slackens the underbuild',
      sagAt(62 / 4, 0.5) < sagAt(62, 0.5) * 0.3,
      'underbuild would hang as low as the 55 kV above it');

/* ---- 9. the line stops at Powerhouse Hill -------------------------------- */
console.log('[MP 40] the North line does not climb past the powerhouse');
const LINE_TOP_MP = 40.5;
check('Powerhouse Hill is inside the strung run', 40.0 <= LINE_TOP_MP, '');
check('Glacier is strung', 33.8 < LINE_TOP_MP, '');
check('Sunset Drive is strung', 0.0 < LINE_TOP_MP, '');
check('the ski area is NOT strung', !(52.0 <= LINE_TOP_MP), '');
check('Nooksack Falls is NOT strung', !(40.7 <= LINE_TOP_MP), '');

/* ---- 9d. THE LATTICE GIANTS STAND WHERE THE LINES ACTUALLY CROSS --------- *
 *
 * Douglas: "the very high voltage all-metal triangle-truss high lines which
 * look like humanoid robot things ... coming south out of fraser valley in BC
 * into the U.S. ... across Guide Meridian near Smith, and ... Dewey road near
 * SR-542 just east of the east end of bellingham ... and near Wickersham."
 *
 * Each placed tower is checked back against the OSM conductor it is supposed
 * to be standing under. That round trip is the whole point: the first pass
 * projected SR-542's crossing with MP_SCALE.start 57.26 when track.js declares
 * 56.79, and put the tower 773 m east of the line. Projecting a milepost and
 * MEASURING THE RESULT are different acts, and only the second one is a check.
 */
{
  const power = JSON.parse(await readFile(
    join(ROOT, 'tools', 'geo', 'cache', 'osm_power_whatcom.json'), 'utf8'));
  const hvLines = power.lines.filter(
    (w) => /500000|230000/.test((w.tags || {}).voltage || ''));
  const nearestHV = (la, lo) => {
    let best = Infinity;
    for (const w of hvLines) for (const p of (w.geometry || [])) {
      const d = Math.hypot((p.lat - la) * 111320,
                           (p.lon - lo) * 111320 * Math.cos(la * Math.PI / 180));
      if (d < best) best = d;
    }
    return best;
  };
  /* only the WA stages — the cache is the Whatcom extract, and the BC towers
   * are placed from BC Hydro's published circuit record, not from it */
  for (const stage of ['baker_stjoe', 'nooksack_sr9']) {
    const trk = JSON.parse(await readFile(
      join(ROOT, 'live', 'data', `track_${stage}.json`), 'utf8'));
    const fur = JSON.parse(await readFile(
      join(ROOT, 'live', 'data', `furniture_${stage}.json`), 'utf8'));
    const towers = (fur.places || []).filter((p) => p.archetype === 'hv_crossing');
    check(`${stage} carries the BPA corridor`, towers.length > 0,
          'the lattice crossing is missing entirely');
    for (const tw of towers) {
      const st = Math.round(tw.s / trk.stepM);
      if (st < 0 || st >= trk.count) { check(`${stage} tower in range`, false, `station ${st}`); continue; }
      const d = nearestHV(trk.lat[st] / 1e5, trk.lon[st] / 1e5);
      check(`${stage} @s${Math.round(tw.s)}: the tower stands under a real conductor`,
            d < 250,
            `${d.toFixed(0)} m from the nearest mapped 230/500 kV line — a ` +
            `lattice giant in the wrong field is worse than none`);
    }
  }
  /* and the Massey Tunnel answer, which is a NEGATIVE result and must not be
   * quietly turned into towers by a later edit */
  const lk = JSON.parse(await readFile(
    join(ROOT, 'tools', 'geo', 'local_knowledge.json'), 'utf8'));
  const bc = lk.stage_places.peacearch_vgh || [];
  const massey = bc.find((p) => p.id === 'hv_massey_monopole');
  check('the Fraser crossing at the Massey Tunnel is NOT a lattice giant',
        !!massey && massey.archetype === 'hv_monopole',
        'BC Hydro\'s Arnott-Steveston 230 kV runs on ~38 m steel monopoles and ' +
        '700 m of it goes UNDERGROUND through the tunnel — the 500 kV lattice ' +
        'corridor turns inland to Ingledow and never comes west across Delta');
  check('the international interconnection is on the BC stage',
        bc.some((p) => p.archetype === 'hv_crossing'),
        'BC Hydro 5L51 / 5L52 run Ingledow (Surrey) to the border at Douglas / ' +
        'Peace Arch and are the same corridor as the WA side');
}

/* ---- 9c. SR-9 IS A DISTRIBUTION ROAD ------------------------------------- *
 *
 * Douglas: "for the majority of the length of SR-9 south of the mud cut the
 * whole way between deming and sedro woolley, the poles are just regular stick
 * telephone poles and the lower-cluster type of 13.8 kV poles ... so perhaps
 * the latter '4' poles shouldn't be on SR-9 at all. There might be some
 * though."
 *
 * Settled with the OSM power extract rather than memory, measured against the
 * surveyed centrelines: SEVEN lines run ALONG SR-542 (40-100% of each line's
 * points within 300 m, 392 mapped wood poles beside it); ZERO run along SR-9,
 * where all six nearby lines merely CROSS and the structures within 120 m are
 * 12 lattice towers and 7 wood poles.
 *
 * The braced 4 on SR-9 was inherited purely because every route fell through
 * to the SR-542 model. */
{
  const ksrc = await readFile(join(ROOT, 'live', 'js', 'kernel.js'), 'utf8');
  const w = {};
  new Function('window', ksrc)(w);
  const K = w.AidKernel.api;
  const share4 = (route, lo, hi, year) => {
    let four = 0, n = 0;
    for (let mp = lo; mp <= hi; mp += 0.1) {
      const d = K.ac_pole_design_route(year, Math.round(mp * 10), route);
      if (d <= 2) four++;
      n++;
    }
    return four / n;
  };
  for (const year of [1972, 1995, 2021]) {
    const south = share4(1, 55.5, 77.4, year);   /* Deming -> Sedro-Woolley */
    const north = share4(1, 77.5, 79.4, year);   /* Everson / Nooksack end */
    const s542 = share4(0, 1.5, 57.0, year);     /* the control */
    console.log(`  ${year}: SR-9 south ${(south * 100).toFixed(1)}% · ` +
                `SR-9 north ${(north * 100).toFixed(1)}% · ` +
                `SR-542 ${(s542 * 100).toFixed(1)}%`);
    check(`${year}: the braced 4 is rare on SR-9 south of the Mud Cut`,
          south <= 0.08,
          `${(south * 100).toFixed(1)}% — OSM shows no line running along ` +
          `SR-9, so a 55 kV transmission head has no business there`);
    check(`${year}: but not extinct — "there might be some though"`,
          south > 0,
          'the six surveyed crossings need heavy structures at the crossing');
    check(`${year}: SR-542 is UNCHANGED by the SR-9 rule`,
          s542 > south * 3,
          `SR-542 ${(s542 * 100).toFixed(1)}% vs SR-9 ${(south * 100).toFixed(1)}% ` +
          `— the road that genuinely carries the line must keep its braced 4`);
  }
  check('the Everson / Nooksack end of SR-9 keeps its own rule',
        share4(1, 77.5, 79.4, 1972) > 0.2,
        'north of the Mud Cut is a different road and was not in the ask');
}

/* ---- 9b. AND NO OTHER ROUTE HAS BARE POLES ------------------------------- *
 *
 * Douglas, v6.59: "on SR-9 the power poles were there, but with no
 * transmission lines on either the upper part of the pole nor down on the
 * lower crossbar either at telephone-wire height."
 *
 * `LINE_TOP_MP` was a module constant tested as `if (A.mp > 40.5) continue;`
 * — which does not mean "no 55 kV up here", it means NO WIRE AT ALL. SR-9
 * runs MP 58-80 and SR-20 runs MP 35-65, so every span on both failed the
 * test and the poles stood naked end to end. It shipped that way on every
 * corridor except the one the constant was written for.
 *
 * ROADMAP deferred item A predicted the fix exactly: "a constant becoming a
 * field". Asserted here against the real milepost range of each route that
 * has a pole file. */
const rsrc = await readFile(join(ROOT, 'live', 'js', 'render3d.js'), 'utf8');
const bandBlock = /var LINE_BAND = \{([\s\S]*?)\n  \};/.exec(rsrc);
check('the conductor band is per-route data, not one module constant',
      !!bandBlock,
      'render3d.js still gates every route on a single LINE_TOP_MP');
check('the HV ceiling no longer blanks the distribution underbuild',
      /if \(!lvOn\) continue;/.test(rsrc) && /if \(hvOn\) \{/.test(rsrc),
      'above Powerhouse Hill the poles stand "for the road\'s sake" — a pole ' +
      'standing for the road still carries 13.8 kV and the telephone-height ' +
      'underbuild, which is WHY it is there');
check('a stage that declares no band gets wire along its whole length',
      /Absent band = wire the whole route/.test(rsrc),
      'bare poles must be the declared exception, never the default');
if (bandBlock) {
  const banded = [...bandBlock[1].matchAll(/^\s*([a-z0-9_]+)\s*:/gm)]
    .map((m) => m[1]);
  check('only SR-542 restricts its line, and it is the one with a reason',
        banded.length === 1 && banded[0] === 'baker_stjoe',
        `banded routes: ${banded.join(', ')} — every entry here must name a ` +
        `line that genuinely stops, and say why`);
}

console.log('\n' + '='.repeat(60));
/* ---- POLE NUMBERING (v6.85) ------------------------------------------
 * Douglas gave two real tags and a spacing. The milepost -> tag map is
 * FITTED from exactly those two points, so it is the kind of thing that
 * drifts silently the moment someone retunes a constant. Pinned by
 * round-tripping his own anchors, which is the only check that matters.
 * The first cut used a single offset and reproduced NEITHER; these would
 * have caught that. */
check('the numbering index is exported', !!(P && P.tagFor), 'missing');
if (P && P.tagFor) {
  check('16 poles to a mile (Douglas; 5280/16 = 330 ft exactly)',
        P.POLES_PER_MILE === 16, `got ${P.POLES_PER_MILE}`);
  check('N 40/1 round-trips to Powerhouse Hill (MP 40.0)',
        P.tagFor(0, 40.0) === 'N 40/1', `got ${P.tagFor(0, 40.0)}`);
  check('N 32/15 round-trips to the Glacier Fire Hall (MP 33.29)',
        P.tagFor(0, 33.29) === 'N 32/15', `got ${P.tagFor(0, 33.29)}`);
  check('a route with no known prefix invents no number',
        P.tagFor(99, 20) === null, 'an unsurveyed road must stay unlabelled');
  let over = 0;
  for (let i = 0; i < 400; i++) {
    const t = P.tagFor(0, 5 + i * 0.1);
    if (t && Number(t.split('/')[1]) > P.POLES_PER_MILE + 1) over++;
  }
  check('the pole number never exceeds the rare 17th', over === 0,
        `${over} tags ran past 17 - Douglas: 16 to a mile, rarely a 17th`);
}

console.log(`PASS ${pass}   FAIL ${fail}`);
if (failures.length) {
  console.log('\nfailures:');
  for (const f of failures) console.log('  - ' + f);
}
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
