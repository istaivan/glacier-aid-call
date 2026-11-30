#!/usr/bin/env node
// tools/record_take.mjs — Glacier Aid Call (v8.17) Skilled 5-Min (300.0 s) Playthrough Video
// & Combined Y8 / Game Jolt / itch.io Catty-Spec Store Art Recorder.
//
// Powered by D:\DPS Playthrough Utility (v0.15):
//   - Zero-dependency CDP capture + deterministic 30 fps RAF pump (`lib/cdp.mjs`)
//   - Purposeful winning driving, Hannegan Run combat, and vortex-safe flight (`lib/pilots/driving_3d.mjs`)
//   - Riders-modeled partway-through waypoint progression across eras, seasons, borders, combat & flight
//   - Bottom / in-gameplay Music Display System visible & synced 1:1 to real Douglas P. Stoothoff tracks
//   - Tested version (`v8.17`) enshrined in MP4 filenames (`videoFilespec`)
//   - Supports `DRY=1` fast telemetry gate before full capture!
//
// Usage:
//   DRY=1 node tools/record_take.mjs
//   python "D:/dps phaser projects/tools/gentle.py" run --preset test --release -- node tools/record_take.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIVE_DIR = path.join(ROOT, 'live');
const UTIL_DIR = 'D:/DPS Playthrough Utility';

const { startStaticServer, launchCdpSession, sweepOrphans, openVideoPipe, mixTracksAndMux } =
  await import(pathToFileURL(path.join(UTIL_DIR, 'lib/cdp.mjs')).href);
const { freshSeed, parseSeed, formatSeed, deriveRunSeed, mulberry32, readHistory, appendHistory, latestTake, selectDiverse } =
  await import(pathToFileURL(path.join(UTIL_DIR, 'lib/diversity.mjs')).href);
const { videoFilespec, nextKeepForeverTake, auditVideo, probeFile } =
  await import(pathToFileURL(path.join(UTIL_DIR, 'lib/video.mjs')).href);
const { buildStoreArtSuite, auditPromoPack } =
  await import(pathToFileURL(path.join(UTIL_DIR, 'lib/storeart.mjs')).href);

const DRY = process.env.DRY === '1' || process.argv.includes('--dry');
const FPS = 30;
const SLUG = 'GlacierAidCall';

// Read exact live VERSION from live/js/main.js (canonical source of truth for Glacier Aid Call)
function readLiveVersion() {
  const txt = fs.readFileSync(path.join(LIVE_DIR, 'js/main.js'), 'utf8');
  const m = txt.match(/var\s+VERSION\s*=\s*['"]([0-9.]+)['"]/);
  return m ? m[1] : '8.17';
}
const VERSION = readLiveVersion();

// Seeded diversity & history
const TAKE_SEED = parseSeed(process.env.TAKE_SEED) || freshSeed();
const RUN_SEED = parseSeed(process.env.RUN_SEED) || deriveRunSeed(TAKE_SEED);
const rng = mulberry32(TAKE_SEED);
const history = readHistory(ROOT, 'Glacier Aid Call');
const prev = latestTake(history);

// Discover all real instrumental bundled Douglas P. Stoothoff tracks in live/assets/music/
const MUSIC_DIR = path.join(LIVE_DIR, 'assets/music');
const CANDIDATE_BGM = [
  'bgm01', 'bgm02', 'bgm04', 'bgm05', 'bgm08', 'bgm09', 'bgm10', 'bgm11', 'bgm12',
  'bgm13', 'bgm14', 'bgm15', 'bgm18', 'bgm22', 'bgm23', 'bgm25', 'bgm26', 'bgm27',
  'bgm28', 'bgm29', 'bgm30', 'bgm31', 'bgm32', 'bgm33', 'bgm34', 'bgm41', 'bgm43',
  'old02', 'old04', 'old06', 'old12', 'old14', 'old17', 'old20', 'old22', 'old30', 'old31', 'old34', 'old35',
].filter((k) => fs.existsSync(path.join(MUSIC_DIR, `${k}.mp3`)));

const chosenBgm = selectDiverse(CANDIDATE_BGM, 7, prev.tracks || [], rng, (x) => x);
function trackFile(id) {
  if (id === 'title') return path.join(MUSIC_DIR, 'titlebgm.mp3');
  if (id === 'hiscore') return path.join(MUSIC_DIR, 'hiscore.mp3');
  return path.join(MUSIC_DIR, `${id}.mp3`);
}

// Alternate secondary showcase routes rotated across takes via TAKE_SEED
const scenicPool = [
  { missionId: 'whidbey_sr20', stage: 'skagit_sr20', label: 'deception_pass_1950s', era: 0, rig: 0, month: 7, hour: 13, desc: '1950s Low-Drag Professional Car — Deception Pass / SR-20 Summer' },
  { missionId: 'chuckanut_stjoe', stage: 'chuckanut_sr11', label: 'chuckanut_drive_1960s', era: 1, rig: 1, month: 8, hour: 16, desc: '1960s Classic Rig — Chuckanut Drive Coastal Run' },
];
const borderPool = [
  { missionId: 'vip_peacearch', stage: 'peacearch_vgh', label: 'peace_arch_canada', era: 5, rig: 0, month: 10, hour: 16, desc: '2000s Crude 1-Hz CAD Map — Peace Arch to Vancouver General (km/h)' },
  { missionId: 'vip_whistler', stage: 'whistler_vgh', label: 'sea_to_sky_whistler', era: 6, rig: 1, month: 6, hour: 17, desc: '2010s Modern Rig — Whistler Sea-to-Sky to Vancouver General' },
];
const scenicPick = selectDiverse(scenicPool, 1, prev.branches || [], rng, (x) => x.label)[0];
const borderPick = borderPool[0];
const whistlerPick = borderPool[1];

// 12-Waypoint 300.0 s exact Riders-style Progression Tour
const WAYPOINTS = [
  { id: 'title_attract',       secs: 4.0,  track: 'title',       kind: 'splash',   desc: 'Title & Live SR-542 Attract Backdrop' },
  { id: 'select_dispatch',     secs: 8.0,  track: 'title',       kind: 'dispatch', era: 7, rig: 0, month: 1, hour: 15, missionId: 'transport_stjoe', desc: 'Select Decade/Rig Spec Sheet -> Dispatch -> Scramble Cutscene' },
  { id: 'mt_baker_winter',     secs: 40.0, track: chosenBgm[0],  kind: 'drive',    era: 7, rig: 0, month: 1, hour: 14, missionId: 'transport_stjoe', stage: 'baker_stjoe', startFrac: 0.08, viewDemo: true, desc: 'Early Game: 2020s SR-542 Mt. Baker Winter Snow Descent (Patient-Safe <0.35g)' },
  { id: 'response_1980s_rain', secs: 26.0, track: chosenBgm[1],  kind: 'drive',    era: 3, rig: 1, month: 11, hour: 17, missionId: 'response_glacier', stage: 'baker_stjoe', startFrac: 0.42, emptyFast: true, desc: 'Respond-Then-Carry: 1980s Rig + Slim MDT Strip, High-Speed Wet Rain Uphill' },
  { id: scenicPick.label,      secs: 30.0, track: chosenBgm[2],  kind: 'drive',    era: scenicPick.era, rig: scenicPick.rig, month: scenicPick.month, hour: scenicPick.hour, missionId: scenicPick.missionId, stage: scenicPick.stage, startFrac: 0.14, desc: scenicPick.desc },
  { id: borderPick.label,      secs: 34.0, track: chosenBgm[3],  kind: 'drive',    era: borderPick.era, rig: borderPick.rig, month: borderPick.month, hour: borderPick.hour, missionId: borderPick.missionId, stage: borderPick.stage, startFrac: 0.18, metric: true, desc: borderPick.desc },
  { id: 'hannegan_run_combat', secs: 42.0, track: chosenBgm[4],  kind: 'combat',   era: 7, rig: 2, month: 12, hour: 22, missionId: 'hannegan_high_sumas', stage: 'hannegan_rd', startFrac: 0.25, desc: 'Escalation: HANNEGAN RUN Night Blizzard Highway Combat (Bandits, Pickups, Z/C/H)' },
  { id: 'air_ambulance_flight',secs: 34.0, track: chosenBgm[5],  kind: 'flight',   era: 6, rig: 0, month: 2, hour: 15, missionId: 'air_glacier_harborview', stage: 'baker_stjoe', desc: 'Specialist Mode: Air Ambulance Rotary-Wing Flight over Mount Baker Valley' },
  { id: whistlerPick.label,    secs: 32.0, track: chosenBgm[6],  kind: 'drive',    era: whistlerPick.era, rig: whistlerPick.rig, month: whistlerPick.month, hour: whistlerPick.hour, missionId: whistlerPick.missionId, stage: whistlerPick.stage, startFrac: 0.22, mirrorDemo: true, desc: whistlerPick.desc },
  { id: 'hospital_arrival',    secs: 28.0, track: chosenBgm[0],  kind: 'arrival',  era: 7, rig: 0, month: 5, hour: 13, missionId: 'transport_stjoe', stage: 'baker_stjoe', desc: 'Climax: Final Mile into PeaceHealth St Joseph -> ARRIVED -> Handoff Cutscene -> Rank' },
  { id: 'splash_explanations', secs: 14.0, track: 'hiscore',     kind: 'howto',    desc: 'In-Game Splash Screen Explanations (How To Play, Command Ref, Road Test, When The Map Lies)' },
  { id: 'hiscore_coda',        secs: 8.0,  track: 'hiscore',     kind: 'hiscore',  desc: 'Best Times Hall of Fifty over Live Arrival Coda' },
];
const TOTAL_SECS = +WAYPOINTS.reduce((a, w) => a + w.secs, 0).toFixed(1);

// Client-side helper script injected into Glacier Aid Call to expose renderer, clean waypoint staging,
// purposeful driving/combat/flight pilot control, and synced visible music display!
const PAGE_HELPER_SCRIPT = `(() => {
  window.__gacRec = {
    renderer: null,
    overrideInp: null,
    trackId: 'title',
    stats: {},
  };

  // Capture the real Renderer instance as soon as main.js calls renderer.update()
  function hookRenderer() {
    if (!window.AidRender || !AidRender.Renderer || AidRender.Renderer.prototype.__recHooked) return;
    const origUpd = AidRender.Renderer.prototype.update;
    AidRender.Renderer.prototype.update = function(G, dt) {
      window.__gacRec.renderer = this;
      return origUpd.call(this, G, dt);
    };
    AidRender.Renderer.prototype.__recHooked = true;
  }

  // Wrap AidInput.sample so our purposeful pilot drives strictly through AidGame.step's real input contract
  function hookInput() {
    if (!window.AidInput || AidInput.__recHooked) return;
    const origSample = AidInput.sample;
    AidInput.sample = function() {
      const base = origSample.call(AidInput);
      const ov = window.__gacRec.overrideInp;
      if (ov) {
        Object.assign(base, ov);
        // Clear one-shot edge pulses after they are consumed by the frame!
        for (const ek of ['confirmEdge', 'backEdge', 'pauseEdge', 'fireEdge', 'weaponNextEdge', 'dropEdge', 'upEdge', 'downEdge', 'leftEdge', 'rightEdge', 'upEdgeMenu', 'downEdgeMenu', 'leftEdgeMenu', 'rightEdgeMenu']) {
          if (ov[ek]) ov[ek] = false;
        }
      }
      return base;
    };
    AidInput.__recHooked = true;
  }

  window.__gacInstallHooks = () => { hookRenderer(); hookInput(); return true; };

  // Keep the bottom/in-gameplay Music Display System visible & synced 1:1 to the real track!
  window.__gacSyncMusic = (trackId, forceShowMini = true) => {
    window.__gacRec.trackId = trackId;
    try {
      if (window.PXMusic && PXMusic.db && PXMusic.db[trackId]) {
        PXMusic.currentTrackId = null;
        PXMusic.play(trackId);
      }
      const mini = document.getElementById('music-mini');
      const mnp = document.getElementById('mini-nowplaying');
      if (mini && forceShowMini) {
        mini.hidden = false;
        if (window.AidUI && AidUI.positionMusicMini) AidUI.positionMusicMini();
      }
      if (mnp && forceShowMini) {
        mnp.style.visibility = 'visible';
      }
    } catch (_) {}
    return {
      trackId,
      title: (document.getElementById('mnp-title')?.textContent || document.getElementById('track-title')?.textContent || '').trim(),
      album: (document.getElementById('mnp-album')?.textContent || document.getElementById('music-album')?.textContent || '').trim(),
    };
  };

  // Purposeful winning pilot (mirrors D:\\DPS Playthrough Utility\\lib\\pilots\\driving_3d.mjs)
  window.__gacPilotTick = (mode, opts = {}) => {
    const G = window.AidGame && AidGame.state;
    if (!G || !G.track) return null;
    if (mode === 'flight' && G.phase === 'FLIGHT') {
      const F = G.flight || {};
      const distToGoal = Math.abs((F.to || 0) - (F.s || G.distance || 0));
      const agl = Math.max(0, (F.alt || 30) - (F.groundZ || 0));
      const fwd = F.fwdSpeed || F.speed || 20;
      const vz = F.vz || 0;
      const approaching = distToGoal < 350;
      const desiredAlt = approaching ? Math.max(8, (distToGoal / 350) * 48) : 52;
      const desiredSpd = approaching ? Math.max(6, (distToGoal / 350) * 32) : 38;
      const cyclic = fwd < desiredSpd - 1.5 ? 0.85 : (fwd > desiredSpd + 2 ? -0.45 : 0.25);
      let collective = 0;
      if (agl < desiredAlt - 3) collective = 0.65;
      else if (agl > desiredAlt + 4 && vz > -1.4) collective = -0.35;
      window.__gacRec.overrideInp = {
        throttle: 0, brake: 0, steer: 0,
        cyclic, collective, yaw: 0,
        up: cyclic > 0, down: cyclic < 0, upW: collective > 0, downS: collective < 0,
      };
      return { phase: G.phase, distToGoal: Math.round(distToGoal), agl: Math.round(agl), fwd: +fwd.toFixed(1) };
    }

    const t = G.track;
    const step = t.step || 20;
    const n = t.n || t.count || 1;
    const dir = G.dir || 1;
    let maxCurv = 0;
    for (let lookM = 30; lookM <= 180; lookM += 25) {
      const idx = Math.max(0, Math.min(n - 1, Math.round((G.distance + dir * lookM) / step)));
      const k = Math.abs((t.curv && t.curv[idx]) || 0);
      if (k > maxCurv) maxCurv = k;
    }
    const carrying = !!G.carrying && !opts.emptyFast;
    const maxLatG = carrying ? 0.30 : 0.62;
    const grip = (G.call && G.call.grip) || 0.88;
    let targetSpd = carrying ? 31 : 39;
    if (opts.finalApproach) targetSpd = Math.min(targetSpd, 22);
    if (maxCurv > 0.0008) {
      targetSpd = Math.min(targetSpd, Math.sqrt((maxLatG * 9.81 * Math.max(0.5, grip)) / maxCurv));
    }
    targetSpd = Math.max(carrying ? 11.5 : 14, targetSpd);

    let desiredLat = -1.65;
    let fireEdge = false, dropEdge = false, weaponNextEdge = false, horn = false;

    if (mode === 'combat' && G.combat) {
      const C = G.combat;
      // Steer toward safe pickups ahead
      for (const p of C.pickups || []) {
        if (p.taken) continue;
        const ds = (p.s - G.distance) * dir;
        if (ds > 4 && ds < 95) { desiredLat = Math.max(-2.4, Math.min(2.4, p.lat)); break; }
      }
      // Avoid road debris ahead
      for (const d of C.debris || []) {
        const ds = (d.s - G.distance) * dir;
        if (ds > 0 && ds < 55 && Math.abs(d.lat - desiredLat) < 1.8) {
          desiredLat = d.lat > 0 ? -1.9 : 1.7;
          break;
        }
      }
      let ahead = false, behind = false, close = false;
      for (const b of C.bandits || []) {
        if (!b.alive) continue;
        const ds = (b.s - G.distance) * dir;
        if (ds > 4 && ds < 58) ahead = true;
        if (ds < -2 && ds > -42) behind = true;
        if (Math.abs(ds) < 18 && Math.abs(b.lat - G.lateral) < 2.5) close = true;
      }
      horn = close;
      if (C.slots && C.slots.length > 0 && (C.slotT || 0) > 0.35) {
        if (behind) dropEdge = true;
        else if (ahead) fireEdge = true;
      }
    }

    const err = desiredLat - (G.lateral || 0);
    const steer = Math.max(-1, Math.min(1, err * 0.44));
    const spd = G.speed || 0;
    const throttle = spd < targetSpd - 0.8 ? 1 : (spd < targetSpd ? 0.35 : 0);
    const brake = spd > targetSpd + 2.6 ? Math.min(1, (spd - targetSpd) * 0.14) : 0;

    window.__gacRec.overrideInp = {
      throttle, brake, steer, horn,
      fire: fireEdge, fireEdge, weaponNextEdge, dropEdge,
      forkLeft: false, forkRight: false,
      confirmEdge: false, backEdge: false, pauseEdge: false,
    };
    return {
      phase: G.phase,
      dist: Math.round(G.distance || 0),
      spdKmh: Math.round((G.speed || 0) * 3.6),
      lat: +(G.lateral || 0).toFixed(2),
      patient: +(G.patient == null ? 1 : G.patient).toFixed(3),
      score: G.score | 0,
      hits: G.hits | 0,
      combat: G.combat ? {
        bandits: G.combat.bandits.length,
        destroyed: G.combat.stats.destroyed,
        used: G.combat.stats.pickupsUsed,
        slots: G.combat.slots.length,
      } : null,
    };
  };

  // Stage any Glacier Aid Call waypoint cleanly using real AidTrack.load + AidGame.startRun + renderer sync
  window.__gacStageWaypoint = async (cfg) => {
    const G = AidGame.state;
    const R = window.__gacRec.renderer;
    window.__gacRec.overrideInp = null;
    if (!R) throw new Error('Renderer not yet captured');

    const picks = AidGame.chooseable();
    const mission = picks.find((m) => m.id === cfg.missionId) || picks[0];
    const stageId = cfg.stage || (mission && mission.stage) || 'baker_stjoe';
    const t = await AidTrack.load(stageId);
    if (window.AidFurniture && AidFurniture.load) await AidFurniture.load(stageId);
    if (window.AidCity && AidCity.loadCrossings) {
      try { await AidCity.loadCrossings(stageId); } catch (_) {}
    }

    const eraIdx = cfg.era != null ? cfg.era : 7;
    const rigIdx = cfg.rig != null ? cfg.rig : 0;
    const month = cfg.month != null ? cfg.month : 1;
    const hour = cfg.hour != null ? cfg.hour : 14;
    const seed = cfg.seed || 12345;

    G.era = AidEra.byIndex(eraIdx);
    G.eraIndex = eraIdx;
    G.month = month;
    G.hour = hour;
    G.seed = seed;
    G.units = cfg.metric ? 'kmh' : 'mph';
    G.difficulty = AidGame.DIFFICULTY[1]; // NORMAL
    G.mission = mission;
    G.airEnabled = cfg.kind === 'flight';
    G.call = AidGame.rollCall(seed, month, mission);
    G.attract = false;
    G._handoffPlayed = false;
    G.arrived = false;
    G.combat = null;
    G.flight = null;

    R.track = t;
    R.rigIndex = rigIdx;
    R.applyEra(G.era);
    R.baseStation = -99999;
    R.setView(0);
    if (R.mirrorOn && R.toggleMirror) R.toggleMirror();
    if (R.snapCamera) R.snapCamera();

    AidGame.startRun(t, stageId, eraIdx, month, seed);
    const env = AidEra.envelopeFor(eraIdx, rigIdx);
    AidKernel.api.ac_set_vehicle(env.power, env.brake, env.grip, env.topSpeed, env.mass);
    G.attract = false;
    G.hour = hour;
    G.units = cfg.metric ? 'kmh' : 'mph';
    G.airEnabled = cfg.kind === 'flight';
    G.mission = mission;
    G.call = AidGame.rollCall(seed, month, mission);
    G.time = Math.max(G.time || 90, 180);
    G.patient = 1.0;

    // Position partway along the stage if requested (waypoint progression!)
    if (cfg.kind === 'arrival') {
      // Position ~260 m from the hospital finish line so we drive cleanly through the final city approach & trigger ARRIVED!
      const goal = G.goal || (t.length * 0.97);
      G.distance = Math.max(100, Math.min(t.length - 100, goal - G.dir * 260));
      G.speed = 18;
      G.score = Math.max(G.score | 0, 42800);
      G.checkpointsHit = Math.max(G.checkpointsHit | 0, 9);
      G.elapsed = 192;
      G.patient = 0.96;
    } else if (cfg.kind === 'flight') {
      G.carrying = true;
      G.airEnabled = true;
      G.dir = 1;
      G.distance = t.metresAtMilepost ? t.metresAtMilepost(33.28) : (t.length * 0.35);
      AidGame.startFlight(G.distance, mission.dest || 'PEACEHEALTH ST JOSEPH');
      if (G.flight) {
        G.flight.alt = (G.flight.groundZ || 300) + 46;
        G.flight.fwdSpeed = 30;
      }
    } else if (cfg.startFrac != null) {
      const frac = Math.max(0.05, Math.min(0.85, cfg.startFrac));
      G.distance = t.length * frac;
      if (G.dir > 0 && G.goal <= G.distance + 400) G.goal = t.length * 0.97;
      if (G.dir < 0 && G.goal >= G.distance - 400) G.goal = t.length * 0.03;
      G.speed = 16;
      if (AidKernel.api.ac_traffic_reset) {
        AidKernel.api.ac_traffic_reset(seed, eraIdx, G.distance * G.dir, 22);
      }
    }

    if (cfg.kind === 'combat') {
      window.__aidDebug = Object.assign(window.__aidDebug || {}, { combatAnywhere: true });
      if (G.mission) G.mission.horror = true;
      G.horrorMult = 6;
      // Prime combat state immediately so action begins right on frame 1 of the waypoint
      if (window.AidCombat) {
        AidCombat.step(G, AidKernel.api, 1 / 30, {}, { say: (m) => AidGame.say(m, 2.0), sfx: null });
        if (G.combat && (!G.combat.slots || G.combat.slots.length === 0)) {
          G.combat.slots = ['siren_pulse', 'chain_spikes', 'emp_burst'];
          G.combat.active = 0;
          G.combat.slot = 'siren_pulse';
          G.combat.slotT = 1.5;
        }
      }
    } else {
      if (window.__aidDebug) window.__aidDebug.combatAnywhere = false;
    }

    if (R.snapCamera) R.snapCamera();
    AidGame.setPhase(cfg.kind === 'flight' ? AidGame.PHASE.FLIGHT : AidGame.PHASE.PLAYING);
    return { stage: G.stage?.id, phase: G.phase, dist: Math.round(G.distance), goal: Math.round(G.goal), era: G.era?.label };
  };
})();`;

async function main() {
  console.log(`\n=== GLACIER AID CALL v${VERSION} PLAYTHROUGH RECORDER (${DRY ? 'DRY=1 GATE' : 'FULL 300s CAPTURE'}) ===`);
  console.log(`Seeds: TAKE_SEED=${formatSeed(TAKE_SEED)}  RUN_SEED=${formatSeed(RUN_SEED)}  Target=${TOTAL_SECS}s`);
  console.log(`Music pool picked: title + [${chosenBgm.join(', ')}] + hiscore`);

  sweepOrphans('gac-rec-');
  const srv = await startStaticServer(LIVE_DIR);
  const url = `${srv.baseUrl}index.html?seed=${RUN_SEED}&stage=baker_stjoe&era=7&month=1&diff=1&hour=14`;

  const outBase = path.join(ROOT, '_out', `promo-v${VERSION.replace(/\./g, '_')}`);
  fs.mkdirSync(outBase, { recursive: true });
  const promoDir = path.join(ROOT, 'promo', `v${VERSION}`);
  fs.mkdirSync(promoDir, { recursive: true });

  const takeN = nextKeepForeverTake(promoDir, SLUG, VERSION);
  const out16 = path.join(promoDir, videoFilespec(SLUG, VERSION, '16x9', takeN));
  const out43 = path.join(promoDir, videoFilespec(SLUG, VERSION, '4x3', takeN));
  const videoOnly = path.join(outBase, `video_only_take${takeN}.mp4`);

  const sess = await launchCdpSession(url, {
    width: 1280,
    height: 720,
    fps: FPS,
    rafPump: true,
    tag: 'gac-rec-',
    initScript: PAGE_HELPER_SCRIPT,
  });

  let pipe = null;
  const phaseMarks = {};
  const audioCues = [];
  const telemetry = [];
  let framesWritten = 0;

  try {
    // Pump until boot overlay hides and SPLASH is active
    for (let i = 0; i < 400; i++) {
      const ready = await sess.cdp.ev(`(() => {
        if (window.__gacInstallHooks) window.__gacInstallHooks();
        const b = document.getElementById('boot');
        const G = window.AidGame && AidGame.state;
        if (window.__pump) window.__pump(1);
        return !!(G && G.phase && G.phase !== 'BOOT' && (!b || b.style.display === 'none') && window.__gacRec?.renderer);
      })()`).catch(() => false);
      if (ready) break;
      await new Promise((r) => setTimeout(r, 40));
    }

    const bootState = await sess.cdp.ev(`({ phase: AidGame.state?.phase, hasRenderer: !!window.__gacRec?.renderer, hasMusic: !!window.PXMusic })`);
    if (!bootState.hasRenderer) throw new Error('Glacier Aid Call failed to initialize 3D renderer: ' + JSON.stringify(bootState));
    console.log('Boot ready:', JSON.stringify(bootState));

    if (DRY) {
      await sess.cdp.ev(`window.__aidDebug = Object.assign(window.__aidDebug || {}, { skipDraw: true });`);
    } else {
      pipe = openVideoPipe(videoOnly, { fps: FPS, targetSecs: TOTAL_SECS, width: 1280, height: 720 });
    }

    async function captureFrames(count, stepFn) {
      if (DRY && !stepFn) {
        for (let f = 0; f < count; f += 30) {
          const n = Math.min(30, count - f);
          await sess.cdp.ev(`window.__pump(${n})`);
          framesWritten += n;
        }
        return;
      }
      for (let f = 0; f < count; f++) {
        if (stepFn) await stepFn(f);
        await sess.cdp.ev('window.__pump(1)');
        if (!DRY) {
          const jpg = await sess.cdp.captureJpeg(84);
          await pipe.writeFrame(jpg);
        }
        framesWritten++;
      }
    }

    let elapsedSec = 0;
    let musicHudVerifiedCount = 0;

    for (let wi = 0; wi < WAYPOINTS.length; wi++) {
      const w = WAYPOINTS[wi];
      const frames = Math.round(w.secs * FPS);
      phaseMarks[w.id] = +elapsedSec.toFixed(2);
      audioCues.push({ id: w.id, track: w.track, file: trackFile(w.track), startSec: elapsedSec, durationSec: w.secs });

      // Sync visible music HUD to exact track playing now
      const musInfo = await sess.cdp.ev(`window.__gacSyncMusic(${JSON.stringify(w.track)}, ${w.kind === 'drive' || w.kind === 'combat' || w.kind === 'flight' || w.kind === 'arrival'})`);

      let startDist = 0, endDist = 0, minPatient = 1, maxSpd = 0, combatKilled = 0, combatUsed = 0, arrivedOk = false;

      if (w.kind === 'splash') {
        await sess.cdp.ev(`AidGame.setPhase(AidGame.PHASE.SPLASH); window.__gacSyncMusic('title', true);`);
        await captureFrames(frames);
      } else if (w.kind === 'dispatch') {
        // SELECT (2.5s) -> DISPATCH (2.5s) -> SCRAMBLE cutscene (3.0s)
        const fSel = Math.round(2.5 * FPS);
        const fDisp = Math.round(2.5 * FPS);
        const fScr = frames - fSel - fDisp;
        await sess.cdp.ev(`AidGame.setPhase(AidGame.PHASE.SELECT); window.__gacSyncMusic('title', true);`);
        await captureFrames(fSel);
        await sess.cdp.ev(`window.__gacRec.overrideInp = { confirmEdge: true };`);
        await captureFrames(fDisp);
        await sess.cdp.ev(`window.__gacRec.overrideInp = { confirmEdge: true };`);
        await captureFrames(fScr);
        await sess.cdp.ev(`window.__gacRec.overrideInp = null;`);
      } else if (w.kind === 'drive' || w.kind === 'combat' || w.kind === 'flight' || w.kind === 'arrival') {
        const st0 = await sess.cdp.ev(`window.__gacStageWaypoint(${JSON.stringify({ ...w, seed: (RUN_SEED + wi * 7919) >>> 0 })})`);
        startDist = st0.dist || 0;
        await sess.cdp.ev(`window.__gacSyncMusic(${JSON.stringify(w.track)}, true);`);

        // Verify music HUD visibility at start of live gameplay waypoint!
        const hudVis = await sess.verifyMusicHudVisible(['#music-mini', '#mini-nowplaying', '#mnp-title']);
        if (hudVis.anyVisible) musicHudVerifiedCount++;

        await captureFrames(frames, async (f) => {
          // Camera view demo on Mount Baker Winter (brief Cockpit view 4 -> Chase 1)
          if (w.viewDemo) {
            if (f === Math.round(18 * FPS)) await sess.cdp.ev(`if(window.__gacRec.renderer){ window.__gacRec.renderer.setView(3); AidGame.state.viewName='COCKPIT'; AidGame.state.viewToast=1.8; }`);
            if (f === Math.round(23 * FPS)) await sess.cdp.ev(`if(window.__gacRec.renderer){ window.__gacRec.renderer.setView(0); AidGame.state.viewName='CHASE'; AidGame.state.viewToast=1.8; }`);
          }
          // Rear-view mirror demo on Whistler Sea-to-Sky (uses real toggleMirror() from main.js!)
          if (w.mirrorDemo) {
            if (f === Math.round(8 * FPS)) await sess.cdp.ev(`if(window.__gacRec.renderer && window.__gacRec.renderer.toggleMirror){ const on = window.__gacRec.renderer.toggleMirror(); AidGame.state.viewName = on ? 'MIRROR ON' : 'MIRROR OFF'; AidGame.state.viewToast = 1.6; }`);
            if (f === Math.round(20 * FPS)) await sess.cdp.ev(`if(window.__gacRec.renderer && window.__gacRec.renderer.toggleMirror){ window.__gacRec.renderer.toggleMirror(); }`);
          }
          // Ensure music-mini remains visible during FLIGHT too so track title never disappears!
          if (w.kind === 'flight' && f % 15 === 0) {
            await sess.cdp.ev(`(() => { const el = document.getElementById('music-mini'); if (el) el.hidden = false; })()`);
          }
          // Keep arrival waypoint rolling into ARRIVED -> HANDOFF -> Result cleanly
          if (w.kind === 'arrival') {
            const ph = await sess.cdp.ev(`AidGame.state.phase`);
            if (ph === 'ARRIVED') arrivedOk = true;
            if (ph === 'PLAYING' || ph === 'JUNCTION') {
              const s = await sess.cdp.ev(`window.__gacPilotTick('drive', { finalApproach: true })`);
              if (s) {
                endDist = s.dist;
                minPatient = Math.min(minPatient, s.patient);
                maxSpd = Math.max(maxSpd, s.spdKmh);
              }
            } else {
              await sess.cdp.ev(`window.__gacRec.overrideInp = null;`);
            }
            return;
          }
          // Standard driving / combat / flight tick
          const s = await sess.cdp.ev(`window.__gacPilotTick(${JSON.stringify(w.kind)}, ${JSON.stringify({ emptyFast: !!w.emptyFast })})`);
          if (s) {
            if (s.dist != null) endDist = s.dist;
            if (s.patient != null) minPatient = Math.min(minPatient, s.patient);
            if (s.spdKmh != null) maxSpd = Math.max(maxSpd, s.spdKmh);
            if (s.combat) {
              combatKilled = Math.max(combatKilled, s.combat.destroyed || 0);
              combatUsed = Math.max(combatUsed, s.combat.used || 0);
            }
          }
        });
      } else if (w.kind === 'howto') {
        // Show 4 key in-game splash explanation screens (HOW TO PLAY, COMMAND REF, ROAD TEST DATA, WHEN THE MAP LIES)
        await sess.cdp.ev(`window.__gacRec.overrideInp = null; window.__gacSyncMusic('hiscore', true);`);
        const pages = [
          { phase: 'HOWTO', taps: 0 },
          { phase: 'HOWTO', taps: 3 },
          { phase: 'CREDITS', taps: 10 }, // Command Reference
          { phase: 'CREDITS', taps: 16 }, // When The Map Lies (horror splash)
        ];
        const per = Math.floor(frames / pages.length);
        for (let pi = 0; pi < pages.length; pi++) {
          const pg = pages[pi];
          await sess.cdp.ev(`AidGame.setPhase(AidGame.PHASE.${pg.phase});`);
          for (let k = 0; k < pg.taps; k++) {
            await sess.cdp.ev(`window.__gacRec.overrideInp = { rightEdge: true }; window.__pump(1);`);
          }
          await sess.cdp.ev(`window.__gacRec.overrideInp = null;`);
          await captureFrames(pi === pages.length - 1 ? (frames - per * pi) : per);
        }
      } else if (w.kind === 'hiscore') {
        await sess.cdp.ev(`window.__gacRec.overrideInp = null; if(AidUI.airCodaStart) AidUI.airCodaStart('ground', ${RUN_SEED}); AidGame.setPhase(AidGame.PHASE.HISCORE); window.__gacSyncMusic('hiscore', true);`);
        await captureFrames(frames);
      }

      const row = {
        id: w.id,
        kind: w.kind,
        secs: w.secs,
        track: w.track,
        trackTitle: musInfo?.title || w.track,
        movedM: Math.abs(endDist - startDist),
        maxSpdKmh: maxSpd,
        minPatient: +minPatient.toFixed(2),
        combatKilled,
        combatUsed,
        arrivedOk,
      };
      telemetry.push(row);
      console.log(`  [${String(wi + 1).padStart(2, '0')}/${WAYPOINTS.length}] ${w.id.padEnd(22)} ${String(w.secs).padStart(4)}s · track=${w.track} ("${row.trackTitle.slice(0, 32)}") · moved=${row.movedM}m · max=${row.maxSpdKmh}km/h · pt=${row.minPatient}${w.kind === 'combat' ? ` · kills=${combatKilled} used=${combatUsed}` : ''}${w.kind === 'arrival' ? ` · arrived=${arrivedOk}` : ''}`);
      elapsedSec += w.secs;
    }

    if (pipe) await pipe.finish();

    // Gate verification
    const driveRows = telemetry.filter((t) => t.kind === 'drive' || t.kind === 'combat');
    const allDrove = driveRows.every((t) => t.movedM >= 150);
    const combatRow = telemetry.find((t) => t.kind === 'combat');
    const combatActive = !!(combatRow && (combatRow.combatKilled > 0 || combatRow.combatUsed > 0));
    const errs = sess.consoleErrors.length;
    const gateOk = errs === 0 && allDrove && musicHudVerifiedCount >= 5;

    const solverLog = {
      game: 'Glacier Aid Call',
      version: VERSION,
      takeSeed: formatSeed(TAKE_SEED),
      runSeed: formatSeed(RUN_SEED),
      dry: DRY,
      totalSecs: TOTAL_SECS,
      framesWritten,
      musicHudVerifiedCount,
      consoleErrors: sess.consoleErrors,
      phaseMarks,
      audioCues: audioCues.map((c) => ({ id: c.id, track: c.track, startSec: c.startSec, durationSec: c.durationSec })),
      telemetry,
      gateOk,
    };
    fs.writeFileSync(path.join(outBase, `solver-log-v${VERSION}.json`), JSON.stringify(solverLog, null, 2) + '\n');
    fs.writeFileSync(path.join(promoDir, `phase_marks_v${VERSION.replace(/\./g, '_')}.json`), JSON.stringify({ phaseMarks, takeSeed: formatSeed(TAKE_SEED), runSeed: formatSeed(RUN_SEED) }, null, 2) + '\n');

    console.log(`\nDRY/CAPTURE SUMMARY: frames=${framesWritten} (${(framesWritten / FPS).toFixed(1)}s) · allDrove=${allDrove} · combatActive=${combatActive} · musicHudVerified=${musicHudVerifiedCount} · errors=${errs} · gateOk=${gateOk}`);
    if (errs > 0) console.log('Console errors:', sess.consoleErrors.slice(0, 5));

    if (DRY) {
      if (!gateOk) process.exitCode = 1;
      return;
    }

    // Mix real Douglas P. Stoothoff multi-track audio (-16 LUFS) & mux 16:9 + 4:3 (< 50 MB)
    console.log('\nMixing multi-track Douglas P. Stoothoff soundtrack & muxing 16:9 + 4:3 MP4s...');
    mixTracksAndMux({
      videoOnlyMp4: videoOnly,
      cues: audioCues,
      totalSecs: TOTAL_SECS,
      out16x9: out16,
      out4x3: out43,
    });

    const a16 = auditVideo(out16);
    const a43 = auditVideo(out43);
    console.log(`16:9 AUDIT: ${a16.ok ? 'PASS' : 'FAIL'} · ${path.basename(out16)} (${a16.probe?.mb} MB, ${a16.probe?.duration}s)`);
    for (const c of a16.checks) if (!c.ok) console.log(`  FAIL ${c.name}: ${c.detail}`);
    console.log(`4:3  AUDIT: ${a43.ok ? 'PASS' : 'FAIL'} · ${path.basename(out43)} (${a43.probe?.mb} MB, ${a43.probe?.duration}s)`);
    for (const c of a43.checks) if (!c.ok) console.log(`  FAIL ${c.name}: ${c.detail}`);

    // Build complete combined Y8 + Game Jolt + itch.io Catty-spec store art suite locally (smooth lanczos for 3D Three.js!)
    console.log('\nGenerating combined Y8 + Game Jolt + itch.io Catty-spec store art suite...');
    const art = buildStoreArtSuite(ROOT, {
      fromVideo: out16,
      outDir: promoDir,
      seed: TAKE_SEED,
      smooth: true,
      version: VERSION,
      slug: SLUG,
    });
    console.log(`STORE ART: ${art.writtenCount} images · contact sheet -> ${art.contactSheet}`);
    console.log(`PACK AUDIT: ${art.audit.ok ? 'PACK PASS' : 'PACK INCOMPLETE'}`);
    for (const c of art.audit.checks) console.log(`  ${c.ok ? 'ok ' : 'NOT'} ${c.name} :: ${c.detail}`);

    // Append to promo/PLAYTHROUGH_HISTORY.json for next version's seeded diversity
    appendHistory(ROOT, 'Glacier Aid Call', {
      version: VERSION,
      takeN,
      takeSeed: formatSeed(TAKE_SEED),
      runSeed: formatSeed(RUN_SEED),
      tracks: chosenBgm,
      branches: [scenicPick.label, borderPick.label, whistlerPick.label],
      mp4_16x9: path.basename(out16),
      mp4_4x3: path.basename(out43),
      contactSheet: art.contactSheet,
    });

    if (!gateOk || !a16.ok || !a43.ok || !art.audit.ok) process.exitCode = 1;
  } finally {
    await sess.cleanup();
    srv.server.close();
  }
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
