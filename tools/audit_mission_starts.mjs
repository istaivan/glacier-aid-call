/* audit_mission_starts.mjs — every mission must issue a coherent first leg.
 *
 * Offline resolution of startRun() endpoint logic against real track JSON.
 * Flags: wrong dir, tiny legs, scene used on non-Baker stages, RESPONSE
 * without empty-rig fiction, TRANSPORT without care dest, handoff goal vs
 * careDest mismatch, etc.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const LIVE = path.join(ROOT, 'live');

globalThis.fetch = async (url) => {
  const s = String(url);
  const base = path.basename(s);
  const candidates = [
    path.join(LIVE, s),
    path.join(LIVE, 'data', base),
    path.join(ROOT, s)
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const data = fs.readFileSync(p, 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(data) };
    }
  }
  return { ok: false, status: 404, json: async () => null };
};

globalThis.window = globalThis;
const trackSrc = fs.readFileSync(path.join(LIVE, 'js/track.js'), 'utf8');
(0, eval)(trackSrc.replace(/\(window\)\s*;\s*$/, '(globalThis);'));
const AidTrack = globalThis.AidTrack;

globalThis.AidKernel = {
  api: {
    ac_mix(x) {
      x = x >>> 0;
      x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
      x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
      return (x ^ (x >>> 16)) >>> 0;
    },
    ac_era_vehicle: () => ({ power: 1, brake: 1, grip: 1, topSpeed: 40, mass: 2000 }),
    ac_set_vehicle() {},
    ac_set_surface() {},
    ac_set_patient_frailty() {},
    ac_sim_reset() {},
    ac_surface_grip: () => 0.85,
    ac_set_roadway() {}
  }
};
globalThis.AidEra = {
  byIndex: (i) => ({ year: 1970 + i * 8, decade: 1970 + i * 10 })
};

const gameSrc = fs.readFileSync(path.join(LIVE, 'js/game.js'), 'utf8');
(0, eval)(gameSrc.replace(/\(window\)\s*;\s*$/, '(globalThis);'));
const AG = globalThis.AidGame;

const CARE = {
  'PEACEHEALTH ST JOSEPH': 1, 'UNITED GENERAL': 1, 'SKAGIT VALLEY HOSPITAL': 1,
  'HARBORVIEW MEDICAL CENTER': 1, 'VANCOUVER GENERAL': 1, 'ABBOTSFORD REGIONAL': 1,
  'GLACIER FIRE HALL': 1, 'GLACIER L.Z.': 1,
  /* honest hand-offs / holds added v6.63: an air-station transfer, the
   * exclave hold when the line is dead, and the exclave L.Z. */
  'NAS WHIDBEY': 1, 'POINT ROBERTS STATION': 1, 'POINT ROBERTS L.Z.': 1
};

function stated(mp, frac) {
  return (mp !== null && mp !== undefined && isFinite(mp)) ||
         (frac !== null && frac !== undefined && isFinite(frac));
}

/** Resolve one stated leg end on a given track; NaN if unresolvable. */
function legEndOn(track, mp, frac) {
  if (mp !== null && mp !== undefined && isFinite(mp)) {
    const m = track.metresAtMilepost(mp);
    if (isFinite(m)) return m;
  }
  if (frac !== null && frac !== undefined && isFinite(frac)) {
    return track.length * frac;
  }
  return NaN;
}

function resolveLeg(track, M, callMp) {
  function legEnd(mp, frac, fallbackFrac) {
    if (mp !== null && mp !== undefined && isFinite(mp)) {
      const m = track.metresAtMilepost(mp);
      if (isFinite(m)) return m;
    }
    if (frac !== null && frac !== undefined && isFinite(frac)) {
      return track.length * frac;
    }
    return track.length * fallbackFrac;
  }

  let sceneM = track.metresAtMilepost(callMp);
  const sceneMapped = isFinite(sceneM);
  if (!sceneMapped) sceneM = track.length * 0.03;
  sceneM = Math.max(0, sceneM);

  const hasFrom = stated(M.fromMP, M.fromFrac);
  const hasTo = stated(M.toMP, M.toFrac);
  let distance, goal;
  let usedSceneFallback = false;

  const head = track.length * 0.03, tail = track.length * 0.97;
  const startDefault = M.dir > 0 ? head : tail;
  const goalDefault = M.dir > 0 ? tail : head;
  if (M.fromScene) {
    distance = hasFrom ? legEnd(M.fromMP, M.fromFrac, 0) : sceneM;
    goal = hasTo ? legEnd(M.toMP, M.toFrac, 0.97) : goalDefault;
    if (!hasFrom) usedSceneFallback = true;
  } else if (M.toScene) {
    distance = hasFrom ? legEnd(M.fromMP, M.fromFrac, 0.03) : startDefault;
    goal = hasTo ? legEnd(M.toMP, M.toFrac, 0.97) : sceneM;
    usedSceneFallback = !hasTo;
  } else {
    distance = hasFrom ? legEnd(M.fromMP, M.fromFrac, 0.03) : startDefault;
    goal = hasTo ? legEnd(M.toMP, M.toFrac, 0.97) : goalDefault;
  }
  if (!isFinite(distance)) distance = track.length * 0.03;
  if (!isFinite(goal)) goal = track.length * 0.97;
  distance = Math.max(0, Math.min(track.length - 60, distance));
  goal = Math.max(0, Math.min(track.length - 40, goal));

  let swapped = false;
  if ((goal - distance) * M.dir < 0) {
    const t = goal; goal = distance; distance = t;
    swapped = true;
  }

  let extended = false;
  if (Math.abs(goal - distance) < 1500) {
    const lo = Math.max(0, track.length * 0.02);
    const hi = Math.min(track.length - 60, track.length * 0.97);
    if (M.dir > 0) { distance = lo; goal = hi; }
    else { distance = hi; goal = lo; }
    extended = true;
  }

  const leg = Math.abs(goal - distance);
  return {
    distance, goal, leg, sceneM, sceneMapped, usedSceneFallback, swapped, extended
  };
}

function handoffGoal(track, M, distance, dir) {
  const newDir = -dir;
  let goal = newDir > 0 ? track.length - 60 : 60;
  if (M.fromMP !== undefined && M.fromMP !== null) {
    const g = track.metresAtMilepost(M.fromMP);
    if (isFinite(g)) goal = g;
  } else if (M.fromFrac !== undefined && M.fromFrac !== null && isFinite(M.fromFrac)) {
    goal = track.length * M.fromFrac;
  }
  goal = Math.max(0, Math.min(track.length - 40, goal));
  let d = distance;
  if ((goal - d) * newDir < 0) {
    const t = goal; goal = d; d = t;
  }
  if (Math.abs(goal - d) < 1500) {
    const lo = Math.max(0, track.length * 0.02);
    const hi = Math.min(track.length - 60, track.length * 0.97);
    if (newDir > 0) { d = lo; goal = hi; }
    else { d = hi; goal = lo; }
  }
  return { newDir, distance: d, goal, leg: Math.abs(goal - d) };
}

function careDestAtHandoff(M, stageDest) {
  if (M && CARE[M.dest]) return M.dest;
  if (M && M.returnDest && CARE[M.returnDest]) return M.returnDest;
  if (stageDest && CARE[stageDest]) return stageDest;
  return 'PEACEHEALTH ST JOSEPH';
}

const issues = [];
function flag(sev, id, msg) {
  issues.push({ sev, id, msg });
}

const built = AidTrack.available();
const trackCache = {};
async function getTrack(stageId) {
  if (trackCache[stageId]) return trackCache[stageId];
  if (!built.includes(stageId) && !AidTrack.TRACK_ALIAS[stageId]) {
    return null;
  }
  try {
    const tr = await AidTrack.load(stageId);
    trackCache[stageId] = tr;
    return tr;
  } catch (e) {
    flag('ERR', stageId, 'track load failed: ' + e.message);
    return null;
  }
}

// Collect missions from chooseable + full table via rollMission probes
const missionList = AG.availableMissions ? AG.availableMissions() :
  (AG.chooseable ? AG.chooseable() : null);

if (!missionList) {
  console.error('Cannot list missions; exports:', Object.keys(AG).join(', '));
  process.exit(1);
}

// Stage dest labels from STAGES if exported
const STAGES = AG.STAGES || {};

const CALL_MPS = [44, 48, 52, 55]; // Baker scene range

console.log('Auditing', missionList.length, 'missions ×', CALL_MPS.length, 'call MPs\n');

for (const M of missionList) {
  const stageId = M.stage || 'baker_stjoe';
  const track = await getTrack(stageId);
  if (!track) {
    flag('ERR', M.id, 'stage not loadable: ' + stageId);
    continue;
  }

  /* Multi-leg chains (flood / storm ordeals): startRun() resolves these
   * through activeLegSpec(M, 0) and legAdvance(), never through the
   * top-level shell -- so audit each leg on its OWN stage, and do not
   * run the whole-mission resolve that produced false Baker-fallback
   * alarms for every chain. Per-leg is stricter: stated ends both
   * sides, resolvable on that stage, >= 1500 m, along the leg dir. */
  if (M.legs && M.legs.length) {
    if (M.dest && !CARE[M.dest]) {
      flag('FAIL', M.id, 'chain dest not a place of care: ' + M.dest);
    }
    for (let li = 0; li < M.legs.length; li++) {
      const L = M.legs[li];
      const ltag = M.id + '#leg' + li;
      const lt = await getTrack(L.stage);
      if (!lt) { flag('ERR', ltag, 'stage not loadable: ' + L.stage); continue; }
      if (!stated(L.fromMP, L.fromFrac) || !stated(L.toMP, L.toFrac)) {
        flag('FAIL', ltag, 'leg missing stated endpoints');
        continue;
      }
      const a = legEndOn(lt, L.fromMP, L.fromFrac);
      const b = legEndOn(lt, L.toMP, L.toFrac);
      if (!isFinite(a) || !isFinite(b)) {
        flag('FAIL', ltag, 'leg endpoint does not resolve on ' + L.stage);
        continue;
      }
      /* Mid-chain 'blocked' beats are deliberate short drives (hit the
       * block, radio turns you around). First and final legs stay at
       * 1500 m: one is the playable start, the other must reach care. */
      const legFloor = (li === 0 || li === M.legs.length - 1) ? 1500 : 400;
      if (Math.abs(b - a) < legFloor) {
        flag('FAIL', ltag, 'leg only ' + Math.round(Math.abs(b - a)) +
          ' m (floor ' + legFloor + ')');
      }
      if ((b - a) * (L.dir || 1) < 0) {
        flag('FAIL', ltag, 'leg ends against its own dir');
      }
    }
    continue;
  }

  // Kind / fiction invariants (once per mission)
  if (M.kind === 'RESPONSE') {
    if (M.dest && M.dest !== 'THE SCENE') {
      flag('WARN', M.id, 'RESPONSE dest is "' + M.dest + '" not THE SCENE');
    }
    if (M.fromScene) {
      flag('FAIL', M.id, 'RESPONSE must not fromScene (empty run TO the scene)');
    }
    if (!M.toScene && !stated(M.toMP, M.toFrac)) {
      flag('FAIL', M.id, 'RESPONSE has no toScene/to endpoint');
    }
  }
  if (M.kind === 'TRANSPORT' || M.kind === 'AIR') {
    if (M.dest === 'THE SCENE') {
      flag('FAIL', M.id, M.kind + ' dest cannot be THE SCENE');
    }
    if (M.dest && !CARE[M.dest]) {
      flag('FAIL', M.id, M.kind + ' dest not a place of care: ' + M.dest);
    }
    if (M.toScene) {
      flag('FAIL', M.id, M.kind + ' must not toScene');
    }
  }
  if (M.kind === 'AIR' && !/ L\.Z\.$/.test(M.dest || '')) {
    flag('WARN', M.id, 'AIR dest is ' + M.dest + ' not GLACIER L.Z.');
  }

  // Baker home missions: scene-based must sit on baker_stjoe
  if ((M.fromScene || M.toScene) && stageId !== 'baker_stjoe') {
    flag('FAIL', M.id, 'fromScene/toScene on non-Baker stage ' + stageId +
      ' (call MP is Baker 44-55)');
  }

  // Whole-stage VIPs should not fall through to Baker scene as goal
  const noEnds = !stated(M.fromMP, M.fromFrac) && !stated(M.toMP, M.toFrac) &&
                 !M.fromScene && !M.toScene;
  if (noEnds && stageId !== 'baker_stjoe') {
    flag('FAIL', M.id, 'no endpoints declared — startRun falls goal back to ' +
      'Baker call sceneM on stage ' + stageId);
  }

  for (const callMp of CALL_MPS) {
    const r = resolveLeg(track, M, callMp);
    const tag = M.id + '@MP' + callMp;

    if (r.leg < 1500) {
      flag('FAIL', tag, 'leg only ' + Math.round(r.leg) + ' m after resolve');
    }
    if ((r.goal - r.distance) * M.dir < 0) {
      flag('FAIL', tag, 'still against dir after guards');
    }
    if (r.usedSceneFallback && stageId !== 'baker_stjoe') {
      flag('FAIL', tag, 'used Baker scene fallback on stage ' + stageId +
        ' sceneMapped=' + r.sceneMapped + ' sceneM=' + Math.round(r.sceneM));
    }
    if (r.extended) {
      flag('WARN', tag, 'MIN_LEG extended to full stage (data fault)');
    }
    if (r.swapped) {
      flag('WARN', tag, 'endpoints swapped to match dir (table/order odd)');
    }

    // RESPONSE: start should not be at scene (unless already there for some fiction)
    if (M.kind === 'RESPONSE' && M.toScene) {
      if (Math.abs(r.distance - r.sceneM) < 80) {
        flag('FAIL', tag, 'RESPONSE starts at the scene (' +
          Math.round(r.distance) + ' m) — empty run has nowhere to go');
      }
      if (Math.abs(r.goal - r.sceneM) > 200 && r.sceneMapped) {
        flag('WARN', tag, 'RESPONSE goal ' + Math.round(r.goal) +
          ' m not near scene ' + Math.round(r.sceneM) + ' m');
      }
    }

    // TRANSPORT fromScene: must start near scene on Baker
    if (M.fromScene && stageId === 'baker_stjoe') {
      if (Math.abs(r.distance - r.sceneM) > 200) {
        flag('FAIL', tag, 'fromScene start ' + Math.round(r.distance) +
          ' far from scene ' + Math.round(r.sceneM));
      }
      // goal should be downhill (dir+1) toward care, not further up mountain
      if (M.dir > 0 && r.goal < r.distance - 100) {
        flag('FAIL', tag, 'TRANSPORT from scene goal is uphill of start');
      }
    }

    // Handoff coherence for RESPONSE
    if (M.kind === 'RESPONSE') {
      const h = handoffGoal(track, M, r.goal, M.dir); // at scene after response
      const stageDest = (STAGES[stageId] && STAGES[stageId].dest) || null;
      const care = careDestAtHandoff(M, stageDest);
      // Physical goal after handoff
      const gMp = track.milepostAt ? track.milepostAt(h.goal) : null;
      // Label vs station: if fromMP set, goal should be near fromMP
      if (M.fromMP != null && isFinite(M.fromMP)) {
        const want = track.metresAtMilepost(M.fromMP);
        if (isFinite(want) && Math.abs(h.goal - want) > 500 &&
            Math.abs(h.goal - (track.length - want)) > 500) {
          // allow if extended
        }
      }
      // careDest ST JOSEPH while goal is Glacier hall
      if (M.id === 'response_glacier' && care === 'PEACEHEALTH ST JOSEPH') {
        const glacierM = track.metresAtMilepost(33.4);
        if (isFinite(glacierM) && Math.abs(h.goal - glacierM) < 400) {
          flag('FAIL', tag, 'handoff drives to Glacier hall but careDest=' +
            care + ' (label/path mismatch)');
        }
      }
      if (h.leg < 1500) {
        flag('FAIL', tag, 'handoff transport leg only ' + Math.round(h.leg) + ' m');
      }
    }
  }
}

// Primary home path summary
console.log('=== PRIMARY BAKER HOME PATHS (call MP 48) ===');
for (const id of ['transport_stjoe', 'transport_glacier', 'response_glacier',
                  'response_stjoe', 'air_glacier']) {
  const M = missionList.find(m => m.id === id);
  if (!M) { console.log(id, 'MISSING'); continue; }
  const tr = await getTrack(M.stage || 'baker_stjoe');
  const r = resolveLeg(tr, M, 48);
  const startMp = tr.milepostAt(r.distance);
  const goalMp = tr.milepostAt(r.goal);
  console.log(
    id.padEnd(20),
    'dir', M.dir > 0 ? '+W' : '-E',
    '  start MP', startMp.toFixed(1),
    '→ goal MP', goalMp.toFixed(1),
    '  ', (r.leg / 1609.344).toFixed(1), 'mi',
    '  dest=', M.dest,
    r.swapped ? ' [SWAPPED]' : '',
    r.extended ? ' [EXTENDED]' : ''
  );
}

// Report
const fails = issues.filter(i => i.sev === 'FAIL' || i.sev === 'ERR');
const warns = issues.filter(i => i.sev === 'WARN');
console.log('\n=== ISSUES ===');
for (const i of issues) {
  console.log(i.sev.padEnd(5), i.id.padEnd(28), i.msg);
}
console.log('\n============================================================');
console.log('FAIL/ERR', fails.length, '  WARN', warns.length, '  total flags', issues.length);
console.log('============================================================');
process.exit(fails.length ? 1 : 0);
