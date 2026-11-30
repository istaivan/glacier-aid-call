/* main.js - boot, phase router, frame loop.
 *
 * GLACIER AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 */
(function (global) {
  'use strict';

  /* THE version. Bump this and nothing else: package_zips.py checks that
   * AC_VERSION in aid_kernel.c and the twin's ac_version() both agree with it,
   * and the splash prints it. The kernel's copy sat at 50 while this reached
   * 1.12, so the boot screen read "v0.50" on a v1.12 build for a dozen
   * releases and nothing complained. */
  var VERSION = '8.17';

  var canvas3d, canvas2d, renderer, track, loaded = {};
  var last = 0, splashT = 0, howToPage = 0, creditPage = 0, scene = null;
  function UIRef() { return global.AidUI; }
  var G = global.AidGame.state;
  var PHASE = global.AidGame.PHASE;

  /* The kind governing the CURRENT LEG (v6.70). A mixed chain flies one leg
   * and drives another, so the rotor bed, the arrival caption and the coda
   * must ask the leg rather than the mission. Falls back to the mission's
   * own kind, which is what every unchained run has always answered. */
  function curKind() {
    return global.AidGame.activeKind
      ? global.AidGame.activeKind()
      : ((G.mission && G.mission.kind) || 'TRANSPORT');
  }

  var sel = {
    era: 5, rig: 0, month: 1, seed: (Date.now() >>> 0) || 1,
    units: 'mph', stage: 'baker_stjoe', diff: 1, hour: 14,
    /* -1 = DISPATCHER'S CHOICE (rolled from the seed, the old and
     * still-default behaviour). 0..n-1 picks a specific run, which is
     * how Harborview and the Canada routes become reachable at all. */
    mission: -1,
    /* DETERMINISM HOOK — see the block below `sel`. */
    /* MANUAL HELICOPTER FLIGHT, OFF BY DEFAULT.
     *
     * Douglas: "for safety we should have a fundamental toggle in mission
     * select to disable manual helicopter flying by the player for
     * ground-only, so the shippable game works for the jam but we have freedom
     * to experiment."
     *
     * The default is the whole point: OFF. Every zip that leaves this project
     * is ground-only unless someone deliberately arms it, so an unfinished
     * flight mode cannot reach a judge because it was left switched on. The
     * kernel's flight model is built and twinned and simply goes unused.
     *
     * THE CONTRACT: any future entry point into flight MUST check
     * `G.airEnabled`. That is what the switch is for. */
    air: false
  };

  /* ---- DETERMINISM HOOK ---------------------------------------------------
   *
   * `?seed=1&stage=hannegan_rd&era=5&month=1&diff=1&hour=14&mission=2`
   *
   * Every field of `sel` may be pinned from the query string. Nothing else
   * changes: no parameter present means no behaviour changes, so an ordinary
   * player and an itch page are untouched, and the flight toggle is
   * deliberately NOT reachable from here (see the contract above).
   *
   * WHY THIS EXISTS, and it is worth stating because it looks like a debug
   * nicety and is actually the most valuable four lines in the file for
   * anybody trying to verify a build.
   *
   * The v6.56–6.58 investigation cost most of a session, and the single most
   * expensive step in it was a comparison that was NOT CONTROLLED. Two builds
   * were driven "the same way", but the seed comes from `Date.now()`, so each
   * run rolled a different mission on a different stage starting at a
   * different milepost. One build reported the fault and the other did not —
   * and the conclusion drawn from that ("the regression is in v6.57") was
   * WRONG and had to be retracted. The older build simply never drove past
   * the bridge that was breaking.
   *
   * Current practice in browser-test tooling says the same thing in one line:
   * prefer DETERMINISM OVER RETRIES — make time, RNG and input controllable
   * so flake is removed at the source rather than papered over. With the seed
   * and the stage pinned, two builds drive the same metres of the same road
   * past the same objects, and a difference between them is a real
   * difference. See `_playbooks/FAST_FAULT_ISOLATION_PLAYBOOK.md` §2. */
  var PINNED = {};
  (function pinFromQuery() {
    var q;
    try { q = new URLSearchParams(global.location.search); } catch (e) { return; }
    if (!q) return;
    var NUM = { era: 1, rig: 1, month: 1, seed: 1, diff: 1, hour: 1,
                mission: 1 };
    var STR = { units: 1, stage: 1 };
    q.forEach(function (v, k) {
      if (NUM[k]) {
        var n = Number(v);
        if (isFinite(n)) { sel[k] = k === 'seed' ? (n >>> 0) || 1 : n;
                           PINNED[k] = 1; }
      } else if (STR[k]) {
        sel[k] = v; PINNED[k] = 1;
      }
    });
  })();
  /* A pinned field must survive the ATTRACT LOOP, which rerolls month, era and
   * seed every 30-50 s while the title screen demo plays.
   *
   * This is not a detail — it is the whole hook working or not working. The
   * first cut pinned `sel` at boot and stopped there, and the verification
   * probe still got a different stage on each run from the SAME seed, because
   * a probe waits ~13 s on the splash and the attract reroll fires underneath
   * it. A determinism hook that is silently overwritten is worse than none:
   * it makes an uncontrolled comparison LOOK controlled, which is exactly the
   * failure §2 of FAST_FAULT_ISOLATION_PLAYBOOK is about. Caught only because
   * the claim was tested rather than assumed. */
  function pinnedOr(key, value) {
    return PINNED[key] ? sel[key] : value;
  }

  var entry = { idx: [0, 0, 0], pos: 0, place: -1 };

  function setStatus(msg) {
    var el = document.getElementById('boot-status');
    if (el) el.textContent = msg;
  }

  // ---- stage loading --------------------------------------------------------
  function loadStage(id) {
    if (loaded[id]) {
      return global.AidFurniture.load(id).then(function () { return loaded[id]; });
    }
    setStatus('LOADING ' + id.toUpperCase().replace('_', ' ') + ' ...');
    return global.AidTrack.load(id).then(function (t) {
      loaded[id] = t;
      return global.AidFurniture.load(id).then(function () {
        /* the crossings come with the stage, and fail open if the corridor
         * has not been surveyed -- see loadCrossings() */
        if (global.AidCity && global.AidCity.loadCrossings) {
          return global.AidCity.loadCrossings(id).then(function () { return t; });
        }
        return t;
      });
    });
  }

  var stageRequestSerial = 0;
  /* entryOrMp: optional { fromStage, entry } or direct { mp, frac, dir }. */
  global.AidGame.requestStage = function (id, entryOrMp) {
    if (!id || !global.AidGame.STAGES[id]) {
      console.warn('[FORK] requestStage unknown id', id);
      return;
    }
    var requestSerial = ++stageRequestSerial;
    var sourceTrack = G.track;
    var sourceMission = G.mission;
    var installedTrack = null;
    var fromStage = (G.stage && G.stage.id) || null;
    /* Same-stage request is a no-op (would look like a teleport to mid-road). */
    if (fromStage && id === fromStage) {
      G.junction = null;
      global.AidGame.setPhase(PHASE.PLAYING);
      return;
    }
    var entryOverride = null;
    if (entryOrMp && typeof entryOrMp === 'object') {
      if (entryOrMp.fromStage) fromStage = entryOrMp.fromStage;
      /* Full pack — careAway + entry both reach resolveStageEntry */
      entryOverride = entryOrMp;
    }
    loadStage(id).then(function (t) {
      /* A slow earlier load cannot replace a newer turn or a restarted run. */
      if (requestSerial !== stageRequestSerial || G.track !== sourceTrack ||
          G.mission !== sourceMission) return;
      var shortConnector = global.AidGame.STAGES[id] && global.AidGame.STAGES[id].connector &&
        t && t.source && t.source.connector && t.source.connector.fabricatedEdges === 0 && t.n >= 3;
      if (!t || !isFinite(t.length) || t.length < (shortConnector ? 20 : 100)) {
        throw new Error('Stage load failed or tiny: ' + id);
      }
      /* Resolve and validate before installing the new world. A failed entry
       * must leave the player on the road they were actually driving. */
      if (!G.careDest && G.mission) {
        G.careDest = global.AidGame.careDestination
          ? global.AidGame.careDestination(G.mission, G.stage && G.stage.dest)
          : (G.mission.dest || null);
      }
      var placed = global.AidGame.resolveStageEntry(fromStage, id, t, entryOverride);
      if (!placed || !isFinite(placed.metres) || placed.metres < 0 ||
          placed.metres > t.length || (placed.dir !== 1 && placed.dir !== -1)) {
        throw new Error('Invalid stage entry: ' + fromStage + '>' + id);
      }
      installedTrack = t;
      if (G._careTransfer && (!entryOverride || !entryOverride.careTransfer || entryOverride.careAway)) G._careTransfer = null;
      if (G._legTransfer || G._careTransfer || G._choiceTransfer) {
        G.priorMetres = (G.priorMetres || 0) + Math.abs(G.distance - G.startDistance);
      }
      track = t;
      G.track = t;
      G.prevStage = fromStage;
      G.stage = global.AidGame.STAGES[id];
      G.distance = 0;
      G.junction = null;
      G.forkTaken = true;
      G.forkPrompt = false;
      G.forkPromptIdx = -1;
      G.forksTaken = {};
      G.forkArm = null;
      renderer.track = t;
      renderer.baseStation = -99999;
      /* CRITICAL (v6.32): snap chase camera — do not lerp across ENU origins
       * after a fork / redispatch (Nugent north → Skagit → VGH class). */
      if (renderer.snapCamera) renderer.snapCamera();

      G.dir = placed.dir;
      G.distance = placed.metres;
      G.connectorAway = G.stage.connector ? placed.careAway : false;
      var lo = t.length * 0.02, hi = t.length * 0.97;
      G.goal = G.dir > 0 ? hi : lo;
      G.legLength = Math.abs(G.goal - G.distance);
      G.startDistance = G.distance;
      G.forkGraceM = placed.clear || 160;
      /* Multi-leg: apply the objective while preserving the physical entry. */
      var appliedMissionLeg = global.AidGame.applyChoiceTransferAfterStageLoad
        ? global.AidGame.applyChoiceTransferAfterStageLoad() : false;
      if (!appliedMissionLeg && global.AidGame.applyPendingLegAfterStageLoad) {
        appliedMissionLeg = global.AidGame.applyPendingLegAfterStageLoad(t);
      }
      if (!appliedMissionLeg && global.AidGame.applyCareTransferAfterStageLoad) {
        appliedMissionLeg = global.AidGame.applyCareTransferAfterStageLoad();
      }

      if (!G.missionHomeStage && G.mission) {
        G.missionHomeStage = G.mission.stage || id;
      }
      var serves = global.AidGame.stageServesMission
        ? global.AidGame.stageServesMission(id, G.mission)
        : true;
      var wasRoaming = !!G.roaming;
      G.roaming = G._circleResume ? G._circleResume.roaming : (appliedMissionLeg ? false : !serves);
      if (!G.roaming) {
        G.roamMetres = 0;
        G._roamWarned = 0;
        G._roamCoolT = 0;
        if (wasRoaming) {
          global.AidGame.say('BACK ON THE ASSIGNED CORRIDOR', 2.2);
        }
        /* Point goal at care campus when it lives on this road; else far end
         * in the care-oriented dir resolveStageEntry already chose. */
        if (appliedMissionLeg) {
          /* The scripted intermediate objective owns this leg. Replacing it
           * with the ultimate care campus skips detours and their junctions. */
        } else if (!G.stage.connector && G.carrying && G.careDest && global.AidGame.retargetCareGoal) {
          var rt = global.AidGame.retargetCareGoal(G.careDest);
          if (!rt || !rt.ok) {
            G.goal = G.dir > 0 ? hi : lo;
          }
        } else if (G.mission && G.carrying && G.careDest && G.stage &&
            G.stage.dest === G.careDest) {
          G.goal = G.dir > 0 ? hi : lo;
        } else if (G.mission && !G.carrying && G.missionHomeStage === id) {
          G.goal = G.dir > 0 ? hi : lo;
        } else {
          G.goal = G.dir > 0 ? hi : lo;
        }
        G.legLength = Math.abs(G.goal - G.distance);
      } else if (!wasRoaming) {
        global.AidGame.say('OFF THE ASSIGNED ROUTE - KEEP DRIVING', 2.4);
      }
      var restoredCircle = global.AidGame.restoreCircleObjective && global.AidGame.restoreCircleObjective();
      if (!restoredCircle && !G._circleResume) G.time = Math.max(G.time,
        global.AidGame.secondsFor(G.legLength, G.difficulty));
      var Diff = G.difficulty;
      if (!restoredCircle && !G._circleResume && G.roaming && Diff && Diff.id === 'rookie') {
        G.time = Math.max(G.time, G.time + 90);
      }
      G.nextCp = 0;
      if (global.AidGame.armCheckpoints) global.AidGame.armCheckpoints();
      G.approach = null;
      G.exiting = null;
      G._roadHalf = undefined;
      if (global.AidKernel.api.ac_set_roadway) {
        global.AidKernel.api.ac_set_roadway(0, 0);
      }

      global.AidKernel.api.ac_traffic_reset(G.seed, sel.era,
                                            G.distance * G.dir, G.stage.connector ? 0 : 22);
      global.AidGame.setPhase(PHASE.PLAYING);
      global.AidGame.say(global.AidGame.travelName ? global.AidGame.travelName(G.stage, G.dir) : G.stage.name, 2.0);
    }).catch(function (err) {
      if (requestSerial !== stageRequestSerial ||
          (G.track !== sourceTrack && G.track !== installedTrack) ||
          G.mission !== sourceMission) return;
      console.error('[FORK] requestStage failed', id, err);
      G.junction = null;
      global.AidGame.setPhase(PHASE.PLAYING);
    });
  };

  // ---- boot -----------------------------------------------------------------
  function boot() {
    canvas3d = document.getElementById('view3d');
    canvas2d = document.getElementById('hud');

    /* AidGeo first: poles, cars, furniture, livestock and flora all build
     * their geometry through it, and it was added without an init() call --
     * which threw "Cannot read properties of null (reading 'ExtrudeGeometry')"
     * out of the very first buildRig() and took the title screen down with it.
     * A module that needs THREE injected has to be injected HERE. */
    global.AidGeo.init(global.THREE);
    /* BEFORE everything that asks it for a surface. AidTex draws its textures
     * onto canvases at first request, so it only needs THREE in hand early --
     * but a module that builds geometry in its own init() would ask for one
     * mid-construction, and a null T there is the same crash AidGeo caused. */
    if (global.AidTex) global.AidTex.init(global.THREE);
    global.AidPoles.init(global.THREE);
    global.AidSigns.init(global.THREE);
    if (global.AidLivestock) global.AidLivestock.init(global.THREE);
    if (global.AidFlora) global.AidFlora.init(global.THREE);
    if (global.AidDeer) global.AidDeer.init(global.THREE);
    if (global.AidAircraft) global.AidAircraft.init(global.THREE);
    if (global.AidBridges) global.AidBridges.init(global.THREE);
    if (global.AidCity) global.AidCity.init(global.THREE);
    global.AidUI.init(canvas2d);
    global.AidInput.bind();
    global.AidInput.bindTouch(document.getElementById('touch'));

    setStatus('LOADING SIGN FONTS ...');
    /* FHWA Series / Highway Gothic must be in document.fonts before any
     * canvas sign face is baked — otherwise every plate falls back to Arial.
     * DOT Alpine/Alternate Gothic (hazmat placard numerals) loads in parallel. */
    var fontsP = Promise.all([
      global.AidSigns && global.AidSigns.loadFonts
        ? global.AidSigns.loadFonts() : Promise.resolve(false),
      global.AidHazmat && global.AidHazmat.loadFonts
        ? global.AidHazmat.loadFonts() : Promise.resolve(false)
    ]);

    setStatus('STARTING KERNEL ...');
    Promise.all([global.AidKernel.boot(), fontsP]).then(function (pair) {
      var info = pair[0];
      var k = document.getElementById('kernel-note');
      if (k) {
        k.textContent = 'KERNEL ' + info.source.toUpperCase() +
                        ' v' + (info.version / 100).toFixed(2);
      }
      setStatus('LOADING ROAD DATA ...');
      return loadStage('baker_stjoe');
    }).then(function (t) {
      track = t;
      G.track = t;
      G.units = sel.units;
      setStatus('BUILDING WORLD ...');
      renderer = new global.AidRender.Renderer(
        canvas3d, t, global.AidEra.byIndex(sel.era));
      renderer.rigIndex = sel.rig;
      resize();
      global.addEventListener('resize', resize);
      var b = document.getElementById('boot');
      if (b) b.style.display = 'none';
      global.AidGame.setPhase(PHASE.SPLASH);
      requestAnimationFrame(frame);
    }).catch(function (err) {
      setStatus('FAILED: ' + err.message);
      console.error(err);
    });
  }

  function resize() {
    var w = global.innerWidth, h = global.innerHeight;
    canvas3d.style.width = w + 'px';
    canvas3d.style.height = h + 'px';
    canvas2d.style.width = w + 'px';
    canvas2d.style.height = h + 'px';
    if (renderer) renderer.resize(w, h);
    global.AidUI.resize();
  }

  // ---- phase handling --------------------------------------------------------
  function firstGesture() {
    global.AidSfx.init();
    global.AidSfx.unlock();
    if (global.GlacierMusic && global.GlacierMusic.resumeCurrent) {
      global.GlacierMusic.resumeCurrent();
    }
  }

  var gestured = false;
  function gesture() {
    if (gestured) return;
    gestured = true;
    firstGesture();
  }
  global.addEventListener('keydown', gesture, { once: false });
  global.addEventListener('pointerdown', gesture, { once: false });

  function applyEra() {
    var era = global.AidEra.byIndex(sel.era);
    renderer.rigIndex = sel.rig;
    renderer.applyEra(era);
  }

  /* --- the attract-mode autopilot ------------------------------------------
   *
   * Not a replay and not a scripted camera: it actually DRIVES, through the
   * same kernel step the player uses, so what you see behind the title is the
   * real game. It steers toward the centreline with a little wander, holds a
   * sane speed for the road class, and re-rolls onto a different route every
   * forty seconds or so -- including the cutscene phases, which get their own
   * moment before the drive begins.
   */
  var attract = (function () {
    var on = false, t = 0, life = 0, seeded = false, dwell = 0;
    var rollSerial = 0, loading = false;

    function reroll() {
      /* Prefer winter months more often so flood modules show up in attract;
       * February gets a real bite (Douglas: big winner for valley flooding). */
      var moRoll = Math.random();
      var mo;
      if (moRoll < 0.18) mo = 2;                  /* Feb */
      else if (moRoll < 0.30) mo = 11;            /* Nov */
      else if (moRoll < 0.40) mo = 12;            /* Dec */
      else if (moRoll < 0.48) mo = 1;             /* Jan */
      else mo = 1 + ((Math.random() * 12) | 0);
      var demoMonth = pinnedOr('month', mo);
      var picks = global.AidGame.chooseable();
      if (!picks.length || !renderer) return;
      /* Weighted pick using mission monthWeight when present */
      var bag = [];
      for (var pi = 0; pi < picks.length; pi++) {
        var pm = picks[pi];
        var ww = 1;
        if (global.AidGame.missionMonthWeight)
          ww = Math.max(1, Math.round(global.AidGame.missionMonthWeight(pm, demoMonth) * 2));
        for (var wj = 0; wj < ww; wj++) bag.push(pm);
      }
      var m = bag[(Math.random() * bag.length) | 0];
      /* a pinned mission index selects from the same list the player sees */
      if (PINNED.mission && sel.mission >= 0 && sel.mission < picks.length) {
        m = picks[sel.mission];
      }
      var demoEra = pinnedOr('era', (Math.random() * 8) | 0);
      var demoSeed = pinnedOr('seed',
        (Date.now() ^ ((Math.random() * 0xffffff) | 0)) >>> 0);
      var demoStage = m.stage || 'baker_stjoe', serial = ++rollSerial;
      loading = true;
      loadStage(demoStage).then(function (demoTrack) {
        if (!on || serial !== rollSerial || G.phase !== PHASE.SPLASH) return;
        sel.month = demoMonth; sel.era = demoEra; sel.seed = demoSeed;
        G.units = sel.units; G.seed = demoSeed; G.month = demoMonth;
        G.difficulty = global.AidGame.DIFFICULTY[1];
        G.mission = m;
        G.call = global.AidGame.rollCall(demoSeed, demoMonth, m);
        track = demoTrack;
        renderer.track = demoTrack;
        renderer.baseStation = -99999;
        if (renderer.snapCamera) renderer.snapCamera();
        applyEra();
        global.AidGame.startRun(demoTrack, demoStage, demoEra, demoMonth, demoSeed);
        global.AidGame.setPhase(PHASE.SPLASH);
        G.attract = true;
        life = 34 + Math.random() * 16;
        dwell = Math.random() < 0.34 ? 3.5 + Math.random() * 3.0 : 0;
      }).catch(function (e) {
        if (on && serial === rollSerial) { life = 3; console.error('[ATTRACT]', e); }
      }).then(function () { if (serial === rollSerial) loading = false; });
    }

    return {
      active: function () { return on; },
      stop: function () { on = false; G.attract = false; loading = false; rollSerial++; },
      step: function (dt) {
        if (!renderer || !track || G.phase !== PHASE.SPLASH) return;
        if (!on) { on = true; seeded = false; life = 0; }
        if (loading) return;
        /* every sound in the game checks this flag */
        G.attract = true;
        t += dt;
        life -= dt;
        if (life <= 0) { reroll(); return; }

        /* drive it: hold the lane with a slow wander, and keep a speed the
         * road can take. No input, no player, just the same sim. */
        var wander = Math.sin(t * 0.31) * 1.4 + Math.sin(t * 0.13) * 0.9;
        var want = wander - (G.lateral || 0);
        var steer = Math.max(-1, Math.min(1, want * 0.22));
        var thr = (G.speed || 0) < 30 ? 1 : 0.55;

        /* ---- SOMETIMES IT JUST SITS THERE ---------------------------------
         *
         * Douglas: "i thought the title screen showed actual gameplay stills,
         * just that some are when the ambulance is stationary at the scene."
         *
         * It did not -- the autopilot pulled away the instant a run started,
         * every time, so the one moment worth looking at went past in under a
         * second. Which is a shame, because the scene is now the busiest thing
         * in the game: a deputy turning traffic, somebody laying the flare
         * taper, an engine parked as a blocker, and once in a long while a
         * fuel tank letting go.
         *
         * So about a third of attract rolls now HOLD for the first few seconds
         * -- parked, beacons going, watching the scene work -- before the
         * autopilot drives away. That is the still Douglas thought he was
         * already seeing, and it is a real one: nothing is faked, the world is
         * simply being looked at instead of driven through. */
        if (dwell > 0) {
          dwell -= dt;
          thr = 0;
          steer = 0;
        }
        try {
          // Simulate a real drive behind the title, retaining ownership of
          // the splash screen. A completed segment rotates to the next demo.
          G.phase = PHASE.PLAYING;
          global.AidGame.step(dt, {
            throttle: thr, brake: 0, steer: steer,
            upEdge: 0, downEdge: 0, leftEdge: 0, rightEdge: 0,
            confirmEdge: 0, backEdge: 0
          });
          if (G.phase !== PHASE.PLAYING) life = 0;
        } catch (e) { life = 0; console.error('[ATTRACT]', e); }
        finally { G.phase = PHASE.SPLASH; G.attract = true; }
        renderer.update(G, dt);
      }
    };
  })();

  function menuKeys(inp) {
    var moved = false;
    /* ...Menu = arrows only. Using the driving edges here is what made KeyD
     * cycle the difficulty AND step the ambulance model at the same time. */
    if (inp.upEdgeMenu) { sel.era = (sel.era + 1) % 8; moved = true; }
    if (inp.downEdgeMenu) { sel.era = (sel.era + 7) % 8; moved = true; }
    if (inp.rightEdgeMenu) { sel.rig = (sel.rig + 1) % 3; moved = true; }
    if (inp.leftEdgeMenu) { sel.rig = (sel.rig + 2) % 3; moved = true; }
    if (moved) { global.AidSfx.menu(); applyEra(); }
    return moved;
  }

  global.addEventListener('aid-key', function (e) {
    var code = e.detail;
    if (G.phase === PHASE.SELECT) {
      if (code === 'KeyM') { sel.month = (sel.month % 12) + 1; global.AidSfx.menu(); }
      if (code === 'KeyU') {
        sel.units = sel.units === 'mph' ? 'kmh' : 'mph';
        G.units = sel.units;
        global.AidSfx.menu();
      }
      if (code === 'KeyR') { sel.seed = (Date.now() >>> 0) || 1; global.AidSfx.menu(); }
      /* T steps the clock. Three hours a press walks the whole day in eight,
       * and it lands on the hours that matter -- 05:00, 08:00, 14:00, 17:00,
       * 20:00, 23:00 -- rather than making the player hunt for dusk. */
      if (code === 'KeyT') {
        sel.hour = (sel.hour + 3) % 24;
        G.hour = sel.hour;
        global.AidSfx.menu();
      }
      /* A arms or disarms manual flight. GROUND ONLY is the default and the
       * shippable state; MANUAL is experimental and says so on the selector. */
      if (code === 'KeyA') {
        sel.air = !sel.air;
        G.airEnabled = sel.air;
        global.AidSfx.menu();
      }
      /* C cycles the CALL. Without this, rollMission() draws only from the
       * five Mount Baker runs and the Harborview and Canada missions -- built,
       * dressed and sitting in the table -- can never be reached. */
      if (code === 'KeyC') {
        var picks = global.AidGame.chooseable();
        sel.mission = sel.mission + 1;
        if (sel.mission >= picks.length) sel.mission = -1;
        global.AidSfx.menu();
      }
      if (code === 'KeyD') {
        sel.diff = (sel.diff + 1) % global.AidGame.DIFFICULTY.length;
        G.difficulty = global.AidGame.DIFFICULTY[sel.diff];
        global.AidSfx.menu();
      }
    }
    if (G.phase === PHASE.SPLASH) {
      if (code === 'KeyH') { howToPage = 0; global.AidGame.setPhase(PHASE.HOWTO); }
      if (code === 'KeyS') global.AidGame.setPhase(PHASE.HISCORE);
      if (code === 'KeyC') { creditPage = 0; global.AidGame.setPhase(PHASE.CREDITS); }
    }

    /* X cycles the attract screens, the way every DPS title does. From the
     * splash it enters the rotation; inside it, it advances and wraps back to
     * the title, so X alone is a complete tour without touching anything else. */
    if (code === 'KeyX') {
      global.AidSfx.menu();
      switch (G.phase) {
        case PHASE.SPLASH:
          howToPage = 0;
          global.AidGame.setPhase(PHASE.HOWTO);
          break;
        case PHASE.HOWTO:
          howToPage++;
          if (howToPage >= UIRef().howToPages) {
            howToPage = 0;
            creditPage = 0;
            global.AidGame.setPhase(PHASE.CREDITS);
          }
          break;
        case PHASE.CREDITS:
          creditPage++;
          if (creditPage >= UIRef().creditPages) {
            creditPage = 0;
            global.AidGame.setPhase(PHASE.HISCORE);
          }
          break;
        case PHASE.HISCORE:
          global.AidGame.setPhase(PHASE.TALLY);
          break;
        case PHASE.TALLY:
          global.AidGame.setPhase(PHASE.SPLASH);
          break;
        default:
          break;
      }
    }
    if (G.phase === PHASE.PLAYING || G.phase === PHASE.JUNCTION) {
      if (code === 'KeyU') {
        sel.units = sel.units === 'mph' ? 'kmh' : 'mph';
        G.units = sel.units;
      }

      /* Flight-sim view rig. V cycles, Shift+V cycles back so you can step out
       * of a view without touring the whole list, 1-6 jump straight to one,
       * and R hangs a rear-view inset above the road. All six are listed in
       * the COMMAND REFERENCE, per the standing rule that a key the player
       * cannot discover may as well not exist. */
      var r3d = renderer;
      if (r3d) {
        if (code === 'KeyV') {
          G.viewName = r3d.cycleView(global.AidInput.shift() ? -1 : 1);
          G.viewToast = 1.8;
          global.AidSfx.menu();
        }
        for (var dv = 1; dv <= 6; dv++) {
          if (code === 'Digit' + dv) {
            G.viewName = r3d.setView(dv - 1);
            G.viewToast = 1.8;
            global.AidSfx.menu();
          }
        }
        if (code === 'KeyR') {
          G.viewName = r3d.toggleMirror() ? 'MIRROR ON' : 'MIRROR OFF';
          G.viewToast = 1.8;
          global.AidSfx.menu();
        }
      }
    }

    /* F6 - WRITE THE LEG LOG OUT.
     *
     * Douglas wanted the evidence to survive as "a dump txt in the directory"
     * for the next session, and a browser page cannot write to the project
     * folder -- so this does the nearest honest thing: prints the whole log to
     * the console AND offers it as a download called LEGLOG.txt, which lands
     * in the downloads folder ready to be dropped next to game.js.
     *
     * It is here rather than automatic because a download that fires by
     * itself is obnoxious; the log accumulates silently and comes out when it
     * is asked for. */
    if (code === 'F6') {
      var txt = global.AidGame.legLog();
      console.log(txt);
      try {
        var blob = new Blob([txt], { type: 'text/plain' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'LEGLOG.txt';
        a.click();
        URL.revokeObjectURL(a.href);
      } catch (e) { /* console copy is the fallback */ }
      global.AidGame.say('LEG LOG WRITTEN', 1.8);
    }

    /* F7 - fire the dispatch squelch, era-gated to the selected decade.
     *
     * Douglas asked for the WRHSERSERPZZP and for "decent pitch variation so
     * it's almost never the same sounding", then agreed the technology should
     * gate to the decade. Both are in AidSfx.squelch(): every burst redraws
     * its centre frequency, Q, sweep, length and burst count, and the ERA
     * decides how narrow and hissy the set is.
     *
     * 1950s     narrow AM, heavy hiss, long ragged tail
     * 1980s     wider, cleaner, still a real squelch tail
     * 2020s     trunked digital -- almost no tail, opens with a two-tone alert
     *
     * Bound to a key now so it can be HEARD and tuned before the redispatch
     * feature it exists for is built. Press it repeatedly: it should not sound
     * the same twice. */
    if (code === 'F7') {
      var sqEra = global.AidEra.byIndex(sel.era).decade;
      global.AidSfx.squelch(sqEra, 0.6);
    }

    /* ` and / - SLEW. Jump five miles down the road, for playtesting a
     * ninety-mile run without driving all of it. Both keys do the same thing
     * because Douglas named both and neither was already bound. Listed in the
     * command reference like every other debug key, so a jam runner who finds
     * it knows what it is and knows the run was marked. */
    if (code === 'Backquote' || code === 'Slash') {
      if (global.AidGame.slew(5)) global.AidSfx.confirm();
    }

    /* F9 - freeze the clock. Playtest aid so every route, fork and cutscene
     * can be walked through without racing. Listed in the command reference on
     * the splash rather than hidden, so a jam runner who finds it knows what
     * it is and knows it was not used for the score. */
    if (code === 'F9') {
      G.freezeClock = !G.freezeClock;
      G.cheated = G.cheated || G.freezeClock;
      global.AidSfx.confirm();
      global.AidGame.say(G.freezeClock ? 'CLOCK FROZEN' : 'CLOCK RUNNING', 1.6);
    }

    /* F8 - put the score table back to the shipped defaults, DES and all. */
    if (code === 'F8') {
      global.AidScores.reset();
      global.AidSfx.confirm();
      global.AidGame.say('HIGH SCORES RESET', 1.8);
    }

    /* F10 - difficulty, live, for the same reason. */
    if (code === 'F10') {
      var D = global.AidGame.DIFFICULTY;
      var idx = D.indexOf(G.difficulty);
      G.difficulty = D[(idx + 1) % D.length];
      global.AidSfx.menu();
      global.AidGame.say('DIFFICULTY ' + G.difficulty.label, 1.6);
    }
  });

  // ---- frame -----------------------------------------------------------------
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    splashT += dt;

    var inp = global.AidInput.sample();
    var UI = global.AidUI;
    UI.clear();

    /* DEFENCE IN DEPTH FOR THE SAME CLASS OF FAULT.
     *
     * The canvas is cleared above and redrawn below. Anything that throws in
     * between leaves the player looking at an empty screen for that frame, and
     * a fault that recurs on a timer turns into a strobe. One undeclared
     * variable in the renderer did exactly that at 4 Hz.
     *
     * So the phase body is fenced. If it throws we keep the LAST GOOD FRAME on
     * screen instead of a blank one -- a stale frame is survivable, a strobing
     * one is a medical hazard. The fault is still reported once per unique
     * site so it cannot hide, and the harness treats any report as a failure.
     *
     * This is a safety net, not a licence: the throw is still a bug. It is
     * here so that the NEXT one cannot hurt anybody. */
    try {
      framePhase(inp, UI, dt, now);
    } catch (err) {
      noteFault(err);
      UI.restoreLastFrame();
    }
  }

  /* Every unique fault site is reported once, with a count, so a throw at
   * 60 Hz cannot bury the console it needs to appear in. */
  var faults = Object.create(null);
  function noteFault(err) {
    var key = (err && (err.stack || err.message)) ? String(err.stack || err.message) : String(err);
    key = key.split('\n').slice(0, 2).join(' | ');
    if (!faults[key]) {
      faults[key] = 0;
      console.error('[FRAME FAULT] ' + key);
    }
    faults[key]++;
    G._faultCount = (G._faultCount || 0) + 1;
    G._faultKeys = Object.keys(faults).length;
  }
  global.AidFaults = {
    count: function () { return G._faultCount || 0; },
    sites: function () { return Object.keys(faults); },
    clear: function () { faults = Object.create(null); G._faultCount = 0; }
  };

  /* `now` is the rAF timestamp. It MUST be passed: it is a parameter of
   * frame(), not a closure variable, so a bare `now` in here is an undeclared
   * identifier and throws.
   *
   * That is exactly what happened. When the phase body was moved into this
   * function to fence it against the 4 Hz flicker, the monitor beep line kept
   * reading `now` and nothing supplied it -- so PLAYING threw on every frame,
   * one line before UI.drawHUD(). The fence did its job and held the last good
   * frame, which meant no strobe and also NO HUD AT ALL. A silent blank canvas
   * instead of a flashing one.
   *
   * The lesson is the one this project keeps relearning: an undeclared
   * identifier is not a typo here, it is a whole-screen outage. */
  function framePhase(inp, UI, dt, now) {
    switch (G.phase) {
      case PHASE.SPLASH:
        /* the coda belongs to the two score screens and nowhere else */
        if (UI.airCodaOn()) UI.airCodaStop();
        if (inp.confirmEdge) {
          attract.stop();
          global.AidGame.setPhase(PHASE.SELECT);
          global.AidSfx.confirm();
        }
        /* ATTRACT MODE. Douglas: "make the title screen less austere by running
         * automated gameplay scenes as a faint transparency behind the title,
         * sort of the way Supreme Commander has the spider mecha and a battle
         * raging behind its title text -- but keep the title's text more
         * prominent over it."
         *
         * So the 3D world keeps rendering behind the splash while an autopilot
         * drives it, and the 2D panel is drawn over the top at reduced
         * opacity so the road shows through without ever competing with the
         * title. It picks a random era, month, stage and mission each time it
         * loops, which means the attract screen is also a shop window for
         * every route in the game. */
        attract.step(dt);
        UI.drawSplash(splashT, attract.active());
        break;

      case PHASE.HOWTO:
        if (inp.rightEdge) howToPage = (howToPage + 1) % UI.howToPages;
        if (inp.leftEdge) howToPage = (howToPage + UI.howToPages - 1) % UI.howToPages;
        if (inp.confirmEdge || inp.backEdge) global.AidGame.setPhase(PHASE.SPLASH);
        UI.drawHowTo(howToPage);
        break;

      case PHASE.HISCORE:
        if (inp.confirmEdge || inp.backEdge) {
          UI.airCodaStop();            // the title takes the screen back
          global.AidGame.setPhase(PHASE.SPLASH);
        }
        UI.airCodaTick(dt);
        UI.drawAirCoda();              // behind the table, if it is running
        UI.drawScores(0);
        break;

      case PHASE.CREDITS:
        if (inp.rightEdge) creditPage = (creditPage + 1) % UI.creditPages;
        if (inp.leftEdge) creditPage = (creditPage + UI.creditPages - 1) % UI.creditPages;
        if (inp.confirmEdge || inp.backEdge) global.AidGame.setPhase(PHASE.SPLASH);
        /* the dedication's loading vignette runs on a wall clock; the other
         * credit pages are static and ignore it */
        if (UI.creditTick) UI.creditTick(dt);
        UI.drawCredits(creditPage, sel.units === 'kmh');
        break;

      case PHASE.TALLY:
        if (UI.airCodaOn()) UI.airCodaStop();
        if (inp.confirmEdge || inp.backEdge) global.AidGame.setPhase(PHASE.SPLASH);
        UI.drawSourceTally();
        break;

      case PHASE.SELECT:
        menuKeys(inp);
        if (inp.backEdge) global.AidGame.setPhase(PHASE.SPLASH);
        if (inp.confirmEdge) {
          G.era = global.AidEra.byIndex(sel.era);
          G.eraIndex = sel.era;
          G.month = sel.month;
          G.seed = sel.seed;
          G.stage = global.AidGame.STAGES[sel.stage];
          G.difficulty = global.AidGame.DIFFICULTY[sel.diff];
          /* carried into the run so flight code has exactly one flag to
           * check -- see the note on sel.air */
          G.airEnabled = !!sel.air;
          G.hour = sel.hour;
          // some runs start you at the scene, some make you drive up to it
          var picked = global.AidGame.chooseable();
          G.mission = (sel.mission >= 0 && sel.mission < picked.length)
            ? picked[sel.mission]
            : global.AidGame.rollMission(
                sel.seed, global.AidEra.byIndex(sel.era).year);
          /* ticket AFTER mission so non-542 runs do not inherit ski-area MPs */
          G.call = global.AidGame.rollCall(sel.seed, sel.month, G.mission);
          /* a chosen run may live on another stage; load it before dispatch.
           * A mission with no stage lives on the Mount Baker highway -- so it
           * must pull baker_stjoe BACK in when a previous run (or the attract
           * loop) left an I-5 or border track loaded. This was the bug where
           * dispatch said "down 542" and the rig spawned southbound on I-5
           * in Bellingham, or at Peace Arch headed for Vancouver.
           * The load is QUIET: requestStage() ends in setPhase(PLAYING),
           * which would stomp the dispatch screen. */
          var home = G.mission.stage || 'baker_stjoe';
          if (home !== sel.stage || !loaded[home]) {
            sel.stage = home;
            loadStage(home).then(function (t) {
              track = t;
              G.track = t;
              G.stage = global.AidGame.STAGES[home];
              renderer.track = t;
              renderer.baseStation = -99999;
              if (renderer.snapCamera) renderer.snapCamera();
            });
          }
          global.AidGame.setPhase(PHASE.DISPATCH);
          global.AidSfx.confirm();
          if (global.AidCopyright) global.AidCopyright.pulseAll('dispatch');
        }
        UI.drawSelect(sel);
        break;

      case PHASE.DISPATCH:
        if (inp.confirmEdge) {
          // the scramble runs BEFORE the sim starts, so the crew reaching the
          // rig is what hands you the wheel
          scene = global.AidCutscene.forMission(
            G.mission, global.AidEra.byIndex(sel.era),
            { rigIndex: sel.rig, brief: G.mission.brief, night: sel.month < 4 || sel.month > 9 });
          global.AidGame.setPhase(PHASE.SCRAMBLE);
          global.AidSfx.confirm();
        }
        UI.drawDispatch(G, splashT);
        break;

      case PHASE.SCRAMBLE:
        if (scene) {
          scene.update(dt);
          scene.draw(UI.ctx, UI.width, UI.height);
          if (inp.confirmEdge) scene.skip();
          if (scene.done && loaded[sel.stage]) {
            /* the gate on loaded[sel.stage] is the other half of the
             * wrong-track fix: the crew does not reach the rig until the
             * mission's own road is genuinely in hand. */
            scene = null;
            var env = global.AidEra.envelopeFor(sel.era, sel.rig);
            if (track !== loaded[sel.stage]) {
              track = loaded[sel.stage];
              G.track = track;
              renderer.track = track;
              renderer.baseStation = -99999;
              if (renderer.snapCamera) renderer.snapCamera();
            }
            global.AidGame.startRun(track, sel.stage, sel.era, sel.month, sel.seed);
            global.AidKernel.api.ac_set_vehicle(env.power, env.brake, env.grip,
                                                env.topSpeed, env.mass);
            G.units = sel.units;
            G.forkTaken = false;
            G.forkPrompt = false;
            if (!G.attract) global.AidSfx.setSiren(true);
          }
        } else {
          global.AidGame.setPhase(PHASE.DISPATCH);
        }
        break;

      case PHASE.HANDOFF:
        if (scene) {
          scene.update(dt);
          scene.draw(UI.ctx, UI.width, UI.height);
          if (inp.confirmEdge) scene.skip();
          if (scene.done) {
            scene = null;
            global.AidGame.setPhase(G.arrived ? PHASE.ARRIVED : PHASE.GAMEOVER);
          }
        } else {
          global.AidGame.setPhase(PHASE.ARRIVED);
        }
        break;

      case PHASE.PLAYING:
      case PHASE.JUNCTION:
        /* P or ESC lifts you out of the run. `pauseEdge` has been produced by
         * input.js since the beginning and nothing ever read it -- the sixth
         * time in this project that the wiring, not the feature, was missing.
         *
         * The clock stops because AidGame.step is simply not called: PAUSED is
         * a phase, so nothing downstream of it runs at all. */
        if (inp.pauseEdge || inp.backEdge) {
          global.AidGame.setPhase(PHASE.PAUSED);
          global.AidSfx.setSiren(false);
          global.AidSfx.drive(0, 0, 0, false, 0);
          global.AidSfx.menu();
          break;
        }
        global.AidGame.step(dt, inp);
        renderer.update(G, dt);
        if (!G.attract) global.AidSfx.drive(G.speed, G.rev || 0, G.gear || 0,
                            Math.abs(G.lateral) > 4.6, G.strain || 0);
        if (!G.attract && (now | 0) % 900 < 20) global.AidSfx.monitor(G.patient);

        /* WEATHER AND TYRES ON THE SOUNDTRACK.
         *
         * The renderer already knows what the sky is doing at this milepost --
         * it assessed it to decide whether to draw rain or snow -- so the audio
         * reads the same report rather than deriving a second opinion that
         * could disagree with the picture.
         *
         * The squeal is driven by LATERAL LOAD, not by steering input: a
         * corner held hard at speed squeals, and so does a violent lane change
         * on a freeway straight. Sawing the wheel at 20 mph does not. */
        G.wx = renderer.wx || null;
        /* THE ROTOR, on the air missions. The bird is turning and burning at
         * the landing zone, so it is audible for the whole run in and it gets
         * louder as you close on it. When the real flight model lands, this
         * same bed gets driven properly -- see the note on setRotor about rpm,
         * blade loading and vortex ring state. */
        if (!G.attract && G.mission && curKind() === 'AIR') {
          var toLZ = Math.abs((G.goal || 0) - G.distance);
          global.AidSfx.setRotor(true, 1, 0.30 + 0.45 * Math.max(0, 1 - toLZ / 900));
        }
        if (!G.attract) {
          var wx = renderer.wx;
          global.AidSfx.setRain(wx ? wx.intensity : 0,
                                wx ? wx.kind === 'snow' : false);
          /* curvature * v^2 is the sideways demand; the drift term catches the
           * jank that curvature alone misses */
          var latLoad = Math.min(1,
            Math.abs(G.curv || 0) * G.speed * G.speed * 0.055 +
            Math.abs(G.drift || 0) * 0.55 +
            Math.abs(G.yaw || 0) * 0.85);
          global.AidSfx.setSqueal(latLoad, G.speed);
        }
        UI.drawHUD(G);
        break;

      /* ---- FLIGHT ----------------------------------------------------------
       * Reachable only with manual flight armed (A on the selector), and
       * AidGame.step re-checks G.airEnabled before it touches the model, so
       * neither guard is load bearing on its own.
       *
       * No siren and no engine bed: you are in an aircraft. The rotor is
       * driven by the flight model here, which is what AidSfx.setRotor was
       * built for and has never once been given -- until now it was fed a
       * constant derived from how close the AMBULANCE was to a meadow. */
      case PHASE.FLIGHT:
        if (inp.pauseEdge || inp.backEdge) {
          global.AidGame.setPhase(PHASE.PAUSED);
          global.AidSfx.setRotor(false, 0, 0);
          global.AidSfx.menu();
          break;
        }
        global.AidSfx.setSiren(false);
        global.AidSfx.drive(0, 0, 0, false, 0);
        global.AidGame.step(dt, inp);
        renderer.update(G, dt);
        G.wx = renderer.wx || null;
        UI.drawHUD(G);
        break;

      case PHASE.PAUSED:
        /* The world is still drawn behind the panel -- frozen, not hidden. A
         * pause that blanks the screen loses the player's place on the road.
         * renderer.update is given dt 0 so nothing animates: no rain, no
         * wipers, no traffic creeping forward while you are not looking. */
        renderer.update(G, 0);
        UI.drawPause(G);
        /* P or CONFIRM goes back to the run. */
        if (inp.pauseEdge || inp.confirmEdge) {
          global.AidGame.setPhase(PHASE.PLAYING);
          global.AidSfx.menu();
          break;
        }
        /* ESC AGAIN RESIGNS. Douglas: "hitting escape again from pause menu is
         * like resigning the game to title screen ... if the player fully
         * qualifies for a high score they would go to high score initials
         * screen from here instead, just like any qualifying high score
         * game-over situation."
         *
         * So this uses the SAME placeFor() test as arrival does, and the same
         * entry record. A resigned run is still a run: whatever the player
         * banked before quitting stands, and if it places, they name it. */
        if (inp.backEdge) {
          global.AidSfx.confirm();
          var rplace = global.AidScores.placeFor(G.score);
          if (rplace >= 0) {
            entry = { idx: [0, 0, 0], pos: 0, place: rplace };
            global.AidGame.setPhase(PHASE.ENTRY);
          } else {
            global.AidGame.setPhase(PHASE.SPLASH);
          }
        }
        break;

      case PHASE.ARRIVED:
      case PHASE.GAMEOVER:
        global.AidSfx.setSiren(false);
        // the handoff plays once, on a successful arrival, before the results
        if (G.arrived && !G._handoffPlayed) {
          G._handoffPlayed = true;
          scene = global.AidCutscene.arrivalFor(
            G.mission, global.AidEra.byIndex(sel.era),
            { rigIndex: sel.rig,
              kind: curKind(),
              brief: curKind() === 'AIR' ? 'BIRD HAS THE PATIENT'
                                         : 'PATIENT DELIVERED',
              night: sel.month < 4 || sel.month > 9 });
          global.AidGame.setPhase(PHASE.HANDOFF);
          break;
        }
        renderer.update(G, dt);
        UI.drawResult(G);
        if (inp.confirmEdge) {
          /* THE AIR CODA. If this run handed the patient to an aircraft, the
           * aircraft is still flying while the player types their initials.
           * Started here rather than at arrival so the result panel is not
           * competing with it. */
          /* AIR hands them to an aircraft; anywhere else in the CARE list
           * hands them to a hospital. Both keep moving after you stop. */
          /* THE AMBULANCE CONTINUES (v6.70). If the player FLEW this leg and
           * put down somewhere that is not a hospital -- an L.Z., a staging
           * area, a field -- then the player is the aircraft, the aircraft is
           * down, and the thing that carries on is the ground unit that came
           * to meet them. Checked before the plain air coda because it is the
           * more specific case; a flight that ends ON a hospital campus still
           * gets the ordinary hand-off. Aura's 3D heliOff is a separate layer
           * and is deliberately left exactly as v6.66 set it. */
          var flownToGround = G.flight && G.flight.landed &&
                              / L\.Z\.| STAGING|FIELD/.test(G.flight.pad || '');
          if (flownToGround) {
            UI.airCodaStart('ambulance', G.seed);
          } else if (G.mission && curKind() === 'AIR') {
            UI.airCodaStart('air', G.seed);
          } else if (global.AidGame.isCare
                     ? global.AidGame.isCare(G.careDest)
                     : !!G.careDest) {
            UI.airCodaStart('ground', G.seed);
          }
          var place = global.AidScores.placeFor(G.score);
          if (place >= 0) {
            entry = { idx: [0, 0, 0], pos: 0, place: place };
            global.AidGame.setPhase(PHASE.ENTRY);
          } else {
            global.AidGame.setPhase(PHASE.HISCORE);
          }
        }
        if (G.phase === PHASE.ARRIVED && global.AidCopyright && !G._pulsed) {
          G._pulsed = true;
          global.AidCopyright.pulseAll('arrive');
        }
        break;

      case PHASE.ENTRY:
        /* Index arithmetic only - never character codes. See the note above
         * ALPHABET in scores.js for why that distinction is the whole bug. */
        var S = global.AidScores;
        if (inp.upEdge) {
          entry.idx[entry.pos] = S.cycle(entry.idx[entry.pos], 1);
          global.AidSfx.menu();
        }
        if (inp.downEdge) {
          entry.idx[entry.pos] = S.cycle(entry.idx[entry.pos], -1);
          global.AidSfx.menu();
        }
        // position clamps rather than wraps, and every slot is equally live
        if (inp.rightEdge) {
          entry.pos = Math.min(S.NAME_LEN - 1, entry.pos + 1);
          global.AidSfx.menu();
        }
        if (inp.leftEdge) {
          entry.pos = Math.max(0, entry.pos - 1);
          global.AidSfx.menu();
        }
        if (inp.confirmEdge) {
          var name = entry.idx.map(function (i) { return S.charAt(i); }).join('');
          /* Horror badge only on a finished path-block win — not resign mid-run. */
          var horrorWin = !!(G.arrived && G.mission && G.mission.horror);
          global.AidScores.insert(entry.place, name, G.score, G.finalMs,
                                  G.era.label.toUpperCase(),
                                  (G.stage && G.stage.id) || '',
                                  horrorWin ? { horror: true } : null);
          G._pulsed = false;
          global.AidGame.setPhase(PHASE.HISCORE);
        }
        UI.airCodaTick(dt);
        UI.drawAirCoda();
        UI.drawEntry(entry);
        break;

      default:
        break;
    }
  }

  global.GLACIER_AID_CALL = {
    VERSION: VERSION,
    /** Music System bridge: SPLASH | PLAYING | GAMEOVER | PAUSED */
    getState: function () {
      switch (G.phase) {
        case PHASE.PLAYING:
        case PHASE.JUNCTION:
        case PHASE.FLIGHT:
          return 'PLAYING';
        case PHASE.ARRIVED:
        case PHASE.GAMEOVER:
        case PHASE.ENTRY:
        case PHASE.HISCORE:
        case PHASE.HANDOFF:
          return 'GAMEOVER';
        case PHASE.SCRAMBLE:
        case PHASE.PAUSED:
          return 'PAUSED';        // hold the title bed under the scramble
        default:
          return 'SPLASH';
      }
    },
    setSfxVolume: function (v) { global.AidSfx.setVolume(v); },
    unlock: function () { global.AidSfx.init(); global.AidSfx.unlock(); },
    get state() { return G; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
