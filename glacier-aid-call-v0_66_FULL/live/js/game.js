/* game.js — the run: dispatch, descent, checkpoints, forks, arrival.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * The loop is OutRun's, with the one change that gives a SPEED jam a reason
 * to exist: you are carrying a patient. Time pressure is real, checkpoints
 * extend the clock, the stages fork — and every hard corner, late brake and
 * dropped wheel costs the person in the back. The optimal line is fast AND
 * smooth, which is a more interesting thing to ask of a driver than fast.
 *
 * Douglas's dispatch rule: the calls are always above Glacier. Ice starts
 * around milepost 44; the ski area at 55 is the far end of it. So the run
 * begins at the scene, high on the mountain, and descends.
 *
 * Junctions are on rails, as asked. At a fork the player picks a direction
 * and the rig is steered onto it — no missing an exit ramp at 80 mph.
 */
(function (global) {
  'use strict';

  var PHASE = {
    BOOT: 'BOOT', SPLASH: 'SPLASH', ATTRACT: 'ATTRACT', HOWTO: 'HOWTO',
    SELECT: 'SELECT', DISPATCH: 'DISPATCH',
    // Douglas could not tell whether he was still in a cutscene. These are
    // their own phases now, so the state is never ambiguous — to the player
    // or to the code.
    SCRAMBLE: 'SCRAMBLE', HANDOFF: 'HANDOFF',
    PLAYING: 'PLAYING',
    JUNCTION: 'JUNCTION', ARRIVED: 'ARRIVED', GAMEOVER: 'GAMEOVER',
    HISCORE: 'HISCORE', ENTRY: 'ENTRY'
  };

  var MI = 1609.344;

  /* Stage graph. OutRun's fork, mapped onto the real road network: at Deming
   * the highway meets SR-9 and you choose the valley run to United General or
   * carry on to St Joseph in Bellingham. */
  var STAGES = {
    baker_stjoe: {
      id: 'baker_stjoe',
      name: 'MOUNT BAKER HIGHWAY',
      dest: 'PEACEHEALTH ST JOSEPH',
      checkpoints: [
        { mp: 46, name: 'SNOWLINE', bonus: 22 },
        { mp: 33, name: 'GLACIER', bonus: 26 },
        { mp: 27, name: 'MAPLE FALLS', bonus: 24 },
        { mp: 21, name: 'DEMING', bonus: 24 },
        { mp: 15, name: "NUGENT'S CORNER", bonus: 22 },
        { mp: 5, name: 'BELLINGHAM', bonus: 26 }
      ],
      fork: { mp: 21.2, left: 'nooksack_sr9', right: null,
              leftLabel: 'SR-9 SOUTH', rightLabel: 'SR-542 WEST' }
    },
    nooksack_sr9: {
      id: 'nooksack_sr9',
      name: 'NOOKSACK VALLEY  SR-9',
      dest: 'UNITED GENERAL',
      checkpoints: [
        { mp: 0.30, name: 'ACME', bonus: 26, frac: true },
        { mp: 0.62, name: 'WICKERSHAM', bonus: 26, frac: true }
      ],
      fork: null
    },
    skagit_sr20: {
      id: 'skagit_sr20',
      name: 'NORTH CASCADES  SR-20',
      dest: 'UNITED GENERAL',
      checkpoints: [{ mp: 0.55, name: 'SEDRO-WOOLLEY', bonus: 24, frac: true }],
      fork: null
    }
  };

  /* MISSIONS — the fix for "not really a driving game yet".
   *
   * v0.52 made the whole 92.86 km descent the stage. The harness measured what
   * that means: a competent autopilot averages a perfectly good 60 mph and
   * still only covers 25 km before a 15-minute cap. Artist Point to Bellingham
   * is a fifty-eight minute commute. No arcade racer is fifty-eight minutes.
   * OutRun's whole course is about fifteen kilometres.
   *
   * So a mission is a LEG of the real road, sized for three to six minutes,
   * and Douglas's request splits naturally along the same seam:
   *
   *   RESPONSE   from the station or the hospital, EAST and uphill, to the
   *              scene. You arrive at a wreck.
   *   TRANSPORT  from the scene, WEST and downhill, to a hospital. You are
   *              carrying someone.
   *   AIR        from the scene down to the Glacier landing zone, where the
   *              helicopter takes over. The shortest and most frantic.
   *   MARATHON   the whole descent, for anyone who wants the commute.
   *
   * `dir` is +1 when travelling in the direction the track data is stored
   * (downhill, west) and -1 when climbing. Curvature, grade and bank all flip
   * sign when you drive a polyline backwards; the kernel is fed a coordinate
   * multiplied by `dir` so traffic keeps working unchanged. */
  var MISSION = {
    transport_glacier: {
      id: 'transport_glacier', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT — SCENE TO GLACIER',
      fromScene: true, toMP: 33.0,
      dest: 'GLACIER FIRE HALL',
      clock: 96,
      brief: 'PATIENT LOADED. RUN IT DOWN TO THE HALL.'
    },
    transport_stjoe: {
      id: 'transport_stjoe', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT — SCENE TO ST JOSEPH',
      fromScene: true, toMP: 0.4,
      dest: 'PEACEHEALTH ST JOSEPH',
      clock: 150, marathon: true,
      brief: 'LONG TRANSPORT. THE WHOLE MOUNTAIN.'
    },
    air_glacier: {
      id: 'air_glacier', kind: 'AIR', dir: 1,
      name: 'AIR TRANSFER — SCENE TO GLACIER L.Z.',
      fromScene: true, toMP: 33.28,
      dest: 'GLACIER L.Z.',
      clock: 84, maxYear: 1992,
      brief: 'BIRD IS INBOUND. MEET IT AT THE MEADOW.'
    },
    response_glacier: {
      id: 'response_glacier', kind: 'RESPONSE', dir: -1,
      name: 'RESPONSE — GLACIER TO THE SCENE',
      fromMP: 33.0, toScene: true,
      dest: 'THE SCENE',
      clock: 108,
      brief: 'TONED OUT. GET UP THERE.'
    },
    response_stjoe: {
      id: 'response_stjoe', kind: 'RESPONSE', dir: -1,
      name: 'RESPONSE — ST JOSEPH TO THE SCENE',
      fromMP: 6.0, toScene: true,
      dest: 'THE SCENE',
      clock: 165, marathon: true,
      brief: 'NO UNIT CLOSER. YOU ARE COMING FROM TOWN.'
    }
  };

  /* Which missions a seed can roll. Douglas: some runs should start already at
   * the scene, some should make you drive up to it — randomly. */
  var ROLLABLE = ['transport_glacier', 'transport_glacier', 'response_glacier',
                  'air_glacier', 'transport_stjoe'];

  function rollMission(seed, year) {
    var k = api();
    var s = k.ac_mix((seed ^ 0x5eed1234) >>> 0);
    var pick = ROLLABLE[(s >>> 5) % ROLLABLE.length];
    var m = MISSION[pick];
    // the landing zone was built over; no air transfers in the later eras
    if (m.maxYear && year > m.maxYear) m = MISSION.transport_glacier;
    return m;
  }

  var G = {
    phase: PHASE.BOOT,
    track: null,
    stage: null,
    era: null,
    eraIndex: 5,
    month: 1,
    seed: 1,
    units: 'mph',
    distance: 0,
    lateral: 0,
    speed: 0,
    yaw: 0,
    patient: 1,
    time: 0,
    elapsed: 0,
    score: 0,
    gear: 0,
    checkpointsHit: 0,
    nextCp: 0,
    callMP: 48,
    message: '',
    messageT: 0,
    junction: null,
    lastLimit: 0,
    bestLapMs: 0,
    splitMs: 0,
    hits: 0
  };

  function api() { return global.AidKernel.api; }

  // ---- time formatting, Pole Position style: M'SS"hh -----------------------
  function fmtTime(ms) {
    if (ms < 0) ms = 0;
    var m = Math.floor(ms / 60000);
    var s = Math.floor((ms % 60000) / 1000);
    var h = Math.floor((ms % 1000) / 10);
    return m + "'" + (s < 10 ? '0' : '') + s + '"' + (h < 10 ? '0' : '') + h;
  }

  // ---- dispatch ------------------------------------------------------------
  /* Where the call is, and what the weather is doing there. Douglas: ice from
   * milepost 44, the ski area at 55 the far end. Winter severity comes from
   * the kernel so the same seed gives the same conditions everywhere. */
  function rollCall(seed, month) {
    var k = api();
    var s = k.ac_mix(seed ^ (month * 7919));
    var r = ((s >>> 8) & 0xffff) / 65536;
    var mp = 44 + r * 11;                       // MP 44..55
    var grip = k.ac_surface_grip(mp, month, seed);
    var kinds = ['SINGLE VEHICLE, ICE', 'TWO VEHICLE, HEAD-ON',
                 'VEHICLE OFF ROADWAY', 'ROLLOVER', 'PEDESTRIAN STRUCK',
                 'CARDIAC, LODGE'];
    var kind = kinds[(s >>> 3) % kinds.length];
    return {
      mp: mp,
      grip: grip,
      kind: kind,
      snow: grip < 0.72,
      severity: grip < 0.55 ? 'PRIORITY 1' : 'PRIORITY 2'
    };
  }

  function seasonName(month) {
    return ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY',
            'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER',
            'DECEMBER'][Math.max(0, Math.min(11, month - 1))];
  }

  // ---- run lifecycle -------------------------------------------------------
  function startRun(track, stageId, eraIndex, month, seed) {
    var k = api();
    G.track = track;
    G.stage = STAGES[stageId];
    G.eraIndex = eraIndex;
    G.era = global.AidEra.byIndex(eraIndex);
    G.month = month;
    G.seed = seed >>> 0 || 1;
    G.call = rollCall(G.seed, G.month);

    var v = k.ac_era_vehicle(eraIndex);
    k.ac_set_vehicle(v.power, v.brake, v.grip, v.topSpeed, v.mass);
    k.ac_set_surface(G.era.year < 1975 ? 0.30 : 0.16);
    k.ac_sim_reset(12);

    /* Where this leg begins and ends, in metres along the stored polyline. */
    var M = G.mission || MISSION.transport_glacier;
    G.mission = M;
    G.dir = M.dir;
    var sceneM = Math.max(0, track.metresAtMilepost(G.call.mp));
    if (M.fromScene) {
      G.distance = sceneM;
      G.goal = track.metresAtMilepost(M.toMP);
    } else {
      G.distance = track.metresAtMilepost(M.fromMP);
      G.goal = sceneM;
    }
    G.distance = Math.max(0, Math.min(track.length - 60, G.distance));
    G.goal = Math.max(0, Math.min(track.length - 40, G.goal));
    G.legLength = Math.abs(G.goal - G.distance);
    G.startDistance = G.distance;
    G.lateral = 0;
    G.patient = M.kind === 'RESPONSE' ? 1 : 1;   // nobody aboard on a response
    G.carrying = M.kind !== 'RESPONSE';
    G.time = M.clock;
    G.elapsed = 0;
    G.score = 0;
    G.hits = 0;
    G.checkpointsHit = 0;
    G.nextCp = 0;
    G.junction = null;
    G.splitMs = 0;
    G._handoffPlayed = false;
    G._pulsed = false;
    // skip checkpoints already behind the scene
    var cps = cpDistances();
    while (G.nextCp < cps.length && cps[G.nextCp] <= G.distance) G.nextCp++;

    // the kernel works in a monotonic coordinate; on a climb that is -distance
    k.ac_traffic_reset(G.seed, eraIndex, G.distance * G.dir, 22);
    setPhase(PHASE.PLAYING);
    say('GO', 1.6);
  }

  /** Fraction of the leg completed, 0..1. */
  function progress() {
    if (!G.legLength) return 0;
    return Math.min(1, Math.abs(G.distance - G.startDistance) / G.legLength);
  }

  function cpDistances() {
    var t = G.track, out = [];
    var cps = G.stage.checkpoints;
    for (var i = 0; i < cps.length; i++) {
      out.push(cps[i].frac ? t.length * cps[i].mp : t.metresAtMilepost(cps[i].mp));
    }
    return out;
  }

  function say(msg, secs) { G.message = msg; G.messageT = secs || 2; }

  function setPhase(p) {
    G.phase = p;
    if (global.AidUI) global.AidUI.onPhase(p);
  }

  // ---- the step ------------------------------------------------------------
  function step(dt, input) {
    if (G.phase !== PHASE.PLAYING && G.phase !== PHASE.JUNCTION) return;
    var k = api(), t = G.track;

    var road = t.sample(G.distance);
    var mp = road.mp;
    var dir = G.dir || 1;

    /* Driving the polyline backwards flips what the road does to you: a left
     * bend becomes a right one, a descent becomes a climb, and the banking
     * works against you instead of for you. One sign carries all three. */
    var curvNow = road.curv * dir;
    var gradeNow = road.grade * dir;
    var bankNow = road.bank * dir;

    // surface: winter grip from the kernel, by milepost and month
    var grip = k.ac_surface_grip(mp, G.month, G.seed);
    G.grip = grip;

    var steer = input.steer;

    /* The on-rails junction handler. Douglas wanted OutRun's simplicity: the
     * rig takes the right ramp for you. During the window the player's steer
     * input is overridden and the lateral is driven to the chosen side, so
     * the exit is never missed and never has to be threaded. */
    if (G.junction) {
      var J = G.junction;
      J.t += dt;
      var want = J.dir * 3.2;
      steer = Math.max(-1, Math.min(1, (want - G.lateral) * 0.5));
      if (J.t > J.dur) {
        if (J.target) {
          global.AidGame.requestStage(J.target, mp);
          return;
        }
        G.junction = null;
        setPhase(PHASE.PLAYING);
        say(J.label, 1.4);
      }
    }

    k.ac_sim_step(dt, input.throttle, input.brake, steer,
                  curvNow, gradeNow, bankNow, grip);

    G.speed = k.ac_get_speed();
    G.lateral = k.ac_get_lateral();
    G.yaw = k.ac_get_yaw();
    G.patient = k.ac_get_patient();
    G.strain = k.ac_get_strain();
    G.distance += G.speed * dt * dir;
    G.elapsed += dt;

    k.ac_traffic_step(dt, G.distance * dir, G.lateral, curvNow, grip);
    var hit = k.ac_traffic_take_hit();
    if (hit >= 0) {
      G.hits++;
      G.patient = k.ac_get_patient();
      G.speed = k.ac_get_speed();
      say('COLLISION', 1.1);
      if (global.AidSfx) global.AidSfx.crash(hit);
    }

    G.gear = k.ac_gear_for_speed(G.eraIndex, G.speed);
    G.rev = k.ac_gear_rev(G.eraIndex, G.gear, G.speed);
    G.limit = global.AidFurniture.postedLimit(t, G.era, G.distance);

    // clock
    G.time -= dt;
    if (G.messageT > 0) G.messageT -= dt;

    // checkpoints
    var cps = cpDistances();
    if (G.nextCp < cps.length && G.distance >= cps[G.nextCp]) {
      var cp = G.stage.checkpoints[G.nextCp];
      G.time += cp.bonus;
      G.checkpointsHit++;
      G.nextCp++;
      say('CHECKPOINT  ' + cp.name + '  +' + cp.bonus, 2.2);
      if (global.AidSfx) global.AidSfx.checkpoint();
    }

    // the fork
    var fork = G.stage.fork;
    if (fork && !G.forkTaken && !G.junction) {
      var fd = t.metresAtMilepost(fork.mp);
      if (G.distance > fd - 320 && G.distance < fd) {
        if (!G.forkPrompt) {
          G.forkPrompt = true;
          say('FORK AHEAD - CHOOSE', 3.0);
        }
        if (input.forkLeft || input.forkRight) {
          G.forkTaken = true;
          var goLeft = !!input.forkLeft;
          G.junction = {
            t: 0, dur: 2.2, dir: goLeft ? 1 : -1,
            target: goLeft ? fork.left : fork.right,
            label: goLeft ? fork.leftLabel : fork.rightLabel
          };
          setPhase(PHASE.JUNCTION);
        }
      } else if (G.distance >= fd && !G.forkTaken) {
        G.forkTaken = true;                    // straight on by default
      }
    }

    // arrival / timeout — measured against the leg's goal, not the end of the
    // road, so a response run finishes at the wreck and an air transfer at the
    // meadow rather than both being dragged to Bellingham
    var arrived = dir > 0 ? (G.distance >= G.goal - 30)
                          : (G.distance <= G.goal + 30);
    if (arrived) {
      G.distance = G.goal;
      finish(true);
    } else if (dir > 0 && G.distance >= t.length - 40) {
      finish(true);
    } else if (dir < 0 && G.distance <= 40) {
      finish(true);
    } else if (G.time <= 0) {
      G.time = 0;
      finish(false);
    } else if (G.patient <= 0) {
      finish(false, true);
    }
  }

  function finish(arrived, lost) {
    var k = api();
    G.arrived = arrived;
    G.lostPatient = !!lost;
    G.progress = progress();
    var frac = arrived ? 1 : 0;
    G.score = k.ac_score(G.time, G.patient, G.distance - G.startDistance,
                         G.checkpointsHit);
    G.rank = k.ac_rank(G.time, G.patient, frac);
    G.finalMs = Math.round(G.elapsed * 1000);
    setPhase(arrived ? PHASE.ARRIVED : PHASE.GAMEOVER);
  }

  global.AidGame = {
    PHASE: PHASE,
    STAGES: STAGES,
    state: G,
    get track() { return G.track; },
    startRun: startRun,
    step: step,
    setPhase: setPhase,
    say: say,
    fmtTime: fmtTime,
    rollCall: rollCall,
    MISSION: MISSION,
    rollMission: rollMission,
    progress: progress,
    seasonName: seasonName,
    finish: finish,
    requestStage: function () {}      // main.js installs the real one
  };
})(window);
