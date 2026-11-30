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
    SCRAMBLE: 'SCRAMBLE', HANDOFF: 'HANDOFF', CREDITS: 'CREDITS',
    PLAYING: 'PLAYING',
    /* FLIGHT is its own phase for exactly the reason PAUSED is: a flag on
     * PLAYING would have to be tested by the stepper, the renderer, the
     * siren, the traffic and the clock independently, and the one that got
     * missed would be the bug. Reachable ONLY with G.airEnabled -- see the
     * contract on that flag. */
    FLIGHT: 'FLIGHT',
    JUNCTION: 'JUNCTION', ARRIVED: 'ARRIVED', GAMEOVER: 'GAMEOVER',
    /* PAUSED is its own phase rather than a flag on PLAYING. A flag would
     * have to be tested by the stepper, the renderer, the siren, the monitor
     * and the clock independently, and the one that got missed would be the
     * bug. A phase simply never reaches them. */
    PAUSED: 'PAUSED',
    HISCORE: 'HISCORE', ENTRY: 'ENTRY', TALLY: 'TALLY'
  };

  var MI = 1609.344;

  /* Stage graph. OutRun's fork, mapped onto the real road network: at Deming
   * the highway meets SR-9 and you choose the valley run to United General or
   * carry on to St Joseph in Bellingham. */
  /* DIFFICULTY, and the reason it exists.
   *
   * Douglas playtested at a steady 80 mph and died after ONE checkpoint. The
   * numbers say he never had a chance: the checkpoint bonuses were hand-typed
   * arcade values with no relationship to the distances of a real 57-mile
   * road. Snowline to Glacier is THIRTEEN MILES — 585 seconds at 80 mph — and
   * it awarded 26. That leg was unsurvivable at any speed a road vehicle can
   * do.
   *
   * So bonuses are no longer typed. Each one is DERIVED from the real distance
   * to the previous checkpoint and a target average speed, times a forgiveness
   * margin. Change the difficulty and every bonus on every stage re-derives.
   *
   * `targetMph` is the average a player must hold to arrive with nothing to
   * spare; `margin` is how much slack on top. The autopilot in the harness
   * averages 60-70 mph, and Douglas wants most people reaching Bellingham on
   * the default — so NORMAL targets 52 with 20% slack, which a 60 mph drive
   * clears comfortably even after losing time to traffic. */
  /* `frailty` scales every insult to the patient; `cornerFloor` is the
   * lateral g below which cornering costs nothing at all. Douglas found the
   * hairpins bleeding more condition than collisions did — which the
   * arithmetic confirmed — so the cornering coefficient was cut threefold in
   * the kernel AND these two knobs now slide with difficulty on top of it.
   * On ROOKIE the point is to see the road, so radical driving is very nearly
   * free; ARCADE is slightly harsher than the old default ever was. */
  var DIFFICULTY = [
    /* `redispatch` is how often the radio changes its mind on you mid-run.
     *
     * Douglas: "should dispatch be more invasively changing its mind on you in
     * the higher difficulty realism settings? Let's say that's a big YES."
     *
     * And it IS the realism axis, not merely a cruelty axis. Real dispatch
     * re-routes constantly -- a bed closes, a trauma bay fills, a specialist
     * is in theatre, the receiving hospital diverts. What a rookie is
     * protected from is not the road, it is the RADIO. So ROOKIE never gets
     * re-routed at all, and ARCADE is being talked to the whole way down.
     *
     * These are the probability that a given loaded leg gets one change. Never
     * more than one per leg, whatever the setting -- being redirected twice
     * stops being a decision and becomes noise. */
    /* `offMission` = metres down a silly spur before each radio beat.
     * abort:0 = never force hand-off (soft rejoin only). ARCADE is the only
     * setting that can abort — and even then it is NOT the old 140 m bug:
     * full radio ladder, hundreds of metres of free drive, U always works.
     * "Mad" is not "yank the rig before it can go anywhere." */
    { id: 'rookie', label: 'ROOKIE', targetMph: 38, margin: 1.45,
      frailty: 0.30, cornerFloor: 0.62, redispatch: 0.00,
      offMission: { mild: 280, firm: 600, angry: 1000, softRejoin: 1400, abort: 0 },
      blurb: 'GENEROUS. THE ROAD, NOT THE CLOCK.' },
    { id: 'normal', label: 'NORMAL', targetMph: 52, margin: 1.20,
      frailty: 0.55, cornerFloor: 0.50, redispatch: 0.08,
      offMission: { mild: 220, firm: 480, angry: 850, softRejoin: 1200, abort: 0 },
      blurb: 'MOST DRIVERS REACH BELLINGHAM.' },
    { id: 'veteran', label: 'VETERAN', targetMph: 64, margin: 1.08,
      frailty: 0.85, cornerFloor: 0.42, redispatch: 0.28,
      offMission: { mild: 160, firm: 340, angry: 580, softRejoin: 950, abort: 0 },
      blurb: 'NO LOITERING. DISPATCH WILL CHANGE ITS MIND.' },
    { id: 'arcade', label: 'ARCADE', targetMph: 76, margin: 1.00,
      frailty: 1.15, cornerFloor: 0.35, redispatch: 0.48,
      /* shortest fuse that is still fair: ~0.5+ mi of deliberate wrong-way
       * after SPACE, three warnings, then hand-off. Never a few hundred feet. */
      offMission: { mild: 200, firm: 400, angry: 650, softRejoin: 0, abort: 900 },
      blurb: 'CABINET RULES. TRUST NOTHING THE RADIO SAID.' }
  ];

  var MI_ = 1609.344;

  /** Seconds a leg of `metres` is worth at this difficulty. */
  function secondsFor(metres, diff, mul) {
    var miles = metres / MI_;
    var m = (mul != null && isFinite(mul) && mul > 0) ? mul : 1;
    return (miles / diff.targetMph) * 3600 * diff.margin * m;
  }

  /** Extra clock for mountain FS / horror detours (gravel, low speed). */
  function missionTimeMul(M) {
    if (!M) return 1;
    if (M.timeMul != null && isFinite(M.timeMul)) return M.timeMul;
    if (M.module === 'HANNEGAN HIGH' || /hannegan/i.test(M.id || '')) return 1.55;
    if (M.horror || M.knownBlock) return 1.25;
    return 1;
  }

  /**
   * Dirt / FS surface profile for a stage.
   * rough 0..1 → kernel ac_set_surface (drag + patient insult).
   * dirt  → washboard steer kicks + camera/rig shake + grip cut.
   */
  function stageRoadSurface(stageId) {
    if (stageId === 'hannegan_rd') {
      return { rough: 0.90, dirt: true, wash: 1.0, name: 'DIRT' };
    }
    if (stageId === 'church_mtn_rd') {
      return { rough: 0.80, dirt: true, wash: 0.85, name: 'DIRT' };
    }
    if (stageId === 'southpass_rd') {
      return { rough: 0.48, dirt: true, wash: 0.45, name: 'GRAVEL' };
    }
    if (stageId === 'silverlake_rd') {
      return { rough: 0.40, dirt: true, wash: 0.35, name: 'GRAVEL' };
    }
    /* Wells Creek Road at the falls (2026-09-18, Douglas: "accurately the
     * sense of the awful primitive conditions"): potholed gravel, hairpins
     * of 30 m radius, 9 % grades. Rougher than South Pass, short of the
     * Hannegan Pass dirt. */
    if (stageId === 'wellscreek_rd') {
      return { rough: 0.68, dirt: true, wash: 0.75, name: 'ROUGH GRAVEL' };
    }
    return null;
  }

  /* ==========================================================================
   * FOREST ROAD 32 — THE HAZARDS, AND WHY THEY ARE THESE ONES
   * ==========================================================================
   *
   * Douglas: "hannegan pass road is kind of the Final Boss of how nasty a
   * drive is supposed to be in the entire game, come up with some surprises!"
   *
   * The temptation with that brief is to invent obstacles. This project does
   * not do that -- so every hazard below is a documented feature of the real
   * road, and the design work was finding which of the real features are
   * nastiest to DRIVE rather than which are most dramatic to describe.
   *
   * There are three, and they are placed at the same fracs as the geometry in
   * local_knowledge.json, because the pinch has to be where the player can
   * SEE the reason for it. A road that narrows for no visible cause is a bug
   * report; a road that narrows where the hillside is obviously gone is the
   * best moment on the drive.
   *
   *   THE WASHOUT BYPASS  f 0.86-0.91.  USFS project 66840, decision signed
   *       2024-09-24: Ruth Creek took the road out just short of the
   *       trailhead and the district cut a bypass above it. A bypass bench is
   *       ONE LANE. So the carriageway goes from the kernel's 4.6 m mountain
   *       half to 2.6 m -- narrower than anything else in the game including
   *       the city streets -- with no shoulder at all, on loose shot rock,
   *       with the drop on your right. This is the boss.
   *
   *   THE AVALANCHE CHUTE  f 0.57-0.63.  USFS says "avalanche terrain" for
   *       Road 32 above the Goat Mountain trailhead, in those words. In
   *       winter that means old debris across the road: dirty compacted snow
   *       with rock and broken timber in it, which is both the worst grip and
   *       the worst surface on the route. Out of season it is just the rubble
   *       fan, and much milder -- the hazard is seasonal because the thing
   *       causing it is.
   *
   *   THE SHELF  f 0.38-0.46 and f 0.74-0.82.  The road is a bench cut into
   *       the valley wall with the creek below and NO GUARDRAIL, because
   *       there is no guardrail anywhere on this road. Narrowed, and the
   *       shoulder taken away entirely -- dropping a wheel here is not a
   *       gravel rumble, there is nothing out there.
   *
   * `half` is the carriageway half-width in metres passed to ac_set_roadway;
   * `sh` is the shoulder. `sh: 0` means there is genuinely nothing beside the
   * travelled way. `grip` and `rough` multiply what the surface already does.
   */
  var FS_HAZARDS = {
    hannegan_rd: [
      { id: 'shelf_low', lo: 0.38, hi: 0.46, half: 3.3, sh: 0.4,
        grip: 0.96, rough: 1.06, say: 'NO SHOULDER — CREEK SIDE' },
      { id: 'avalanche', lo: 0.57, hi: 0.63, half: 3.6, sh: 0.6,
        grip: 0.80, rough: 1.30, winterGrip: 0.58, winterRough: 1.62,
        say: 'AVALANCHE DEBRIS ON ROAD' },
      { id: 'shelf_high', lo: 0.74, hi: 0.82, half: 3.1, sh: 0.3,
        grip: 0.94, rough: 1.10, say: 'NO SHOULDER — CREEK SIDE' },
      /* `sh: 0.25`, NOT `sh: 0`.
       *
       * There is genuinely nothing beside the bypass bench, so 0 is the
       * truth -- and 0 is exactly what the kernel cannot be told. Both
       * ac_set_roadway implementations read `shoulder > 0.2 ? shoulder :
       * DEFAULT`, so passing 0 does not mean "no shoulder", it silently
       * restores the 2.2 m mountain default. The nastiest place on the road
       * was quietly getting a WIDER shoulder than the shelf sections above
       * it, which is the opposite of what this table says.
       *
       * This is the sentinel trap from ADDITIVE_IDENTITY_PLAYBOOK wearing a
       * physics costume: a value that means "not applicable" handed to an
       * API that reserves it for "use the default". The narrowest legal
       * shoulder is used instead, and the reason is written down rather than
       * left for whoever next wonders why 0 did nothing. */
      { id: 'washout', lo: 0.86, hi: 0.91, half: 2.6, sh: 0.25,
        grip: 0.72, rough: 1.55, since: 2021,
        say: 'WASHOUT BYPASS — ONE LANE' }
    ],
    /* Church Mountain is the same country and a shorter, gentler road. It
     * gets the shelf, because it has one, and neither of the other two,
     * because the record does not put them there. */
    church_mtn_rd: [
      { id: 'shelf', lo: 0.45, hi: 0.60, half: 3.5, sh: 0.5,
        grip: 0.96, rough: 1.05, say: 'NO SHOULDER' }
    ]
  };

  /** Where along its own length is the rig, 0..1? */
  function stageFrac(t) {
    if (!t || !t.count || !t.step) return 0;
    var len = t.count * t.step;
    if (!(len > 0)) return 0;
    var f = G.distance / len;
    return f < 0 ? 0 : (f > 1 ? 1 : f);
  }

  /** The hazard the rig is inside right now, or null. */
  function fsHazardAt(t) {
    if (!t) return null;
    var list = FS_HAZARDS[t.id];
    if (!list) return null;
    var f = stageFrac(t);
    var year = (G.era && G.era.year) || 2020;
    for (var i = 0; i < list.length; i++) {
      var h = list[i];
      if (f < h.lo || f > h.hi) continue;
      if (h.since && year < h.since) continue;
      return h;
    }
    return null;
  }

  /* THE ROAD'S NAME DEPENDS ON WHICH WAY YOU ARE GOING (2026-09-17).
   * Douglas, 7.72 EXE, I-5 northbound out of Seattle: "it referred to it as
   * I-5 south instead of I-5 north as labeling at the beginning". A stage's
   * `name` is written for the direction its track is stored in; a return
   * leg drives it backwards. `reverseName` is the same road announced the
   * other way, and travelName() picks by G.dir. Stages without one keep
   * announcing their single name exactly as before. */
  function travelName(stage, dir) {
    if (!stage) return 'THE ROAD';
    if ((dir || G.dir || 1) < 0 && stage.reverseName) return stage.reverseName;
    return stage.name;
  }
  var STAGES = {
    baker_stjoe: {
      id: 'baker_stjoe',
      name: 'MOUNT BAKER HIGHWAY',
      dest: 'PEACEHEALTH ST JOSEPH',
      /* Spaced 3-5 miles rather than 2-13. A clock that only tops up twice in
       * thirty miles is not a checkpoint system, it is a cliff. */
      checkpoints: [
        { mp: 50.0, name: 'AUSTIN PASS' },
        { mp: 46.0, name: 'HIGHWAY DEPT' },
        { mp: 41.0, name: 'NOOKSACK FALLS' },
        { mp: 37.0, name: 'DOUGLAS FIR' },
        { mp: 33.0, name: 'GLACIER' },
        /* Douglas corrected this one from memory -- he grew up here.
         * MP 29 is GLACIER SPRINGS; Mount Baker Rim is not this. */
        { mp: 29.0, name: 'GLACIER SPRINGS' },
        { mp: 27.0, name: 'MAPLE FALLS' },
        { mp: 22.88, name: 'KENDALL' },
        /* ORDER IS LOAD-BEARING: this list must descend, because the
         * checkpoint cursor walks it in travel order. Moving DEMING from 21.2
         * to its real 14.6 put it BEHIND the Nooksack bridge, and Nugent's
         * Corner ahead of Everson-Goshen (west of the SR-9 overlap), so both
         * had to move in the list as well as on the road. A silently
         * out-of-order list does not throw -- it just fires checkpoints at
         * the wrong moment for the rest of the run.
         *
         * EVERSON-GOSHEN was wrongly at MP 11.0 (east of Deming / rail jct
         * west of Mt Baker Vineyard). WSDOT + surveyed crossroad: MP 4.8 —
         * ~1 mi east of Noon×542 (MP 3.8), entirely west of Y-Road (6.07)
         * and Rome Grocery. Douglas playtest 6.32. */
        { mp: 17.0, name: 'NOOKSACK BRIDGE' },
        { mp: 14.56, name: 'DEMING' },
        { mp: 9.98, name: "NUGENT'S CORNER" },
        { mp: 7.0, name: 'HANNEGAN' },
        { mp: 4.8, name: 'EVERSON-GOSHEN' },
        { mp: 4.0, name: 'BELLINGHAM' },
        { mp: 1.5, name: 'SUNSET DRIVE' }
      ],
      /* TWO DECISION POINTS ON 542, both real junctions on the ground.
       * Douglas: "there should be other junction choices than just the SR-9
       * junction to 542." Ordered as the player meets them descending. */
      /* ---- MEASURED, NOT REMEMBERED ---------------------------------
       *
       * Douglas, from play: "the DEMING checkpoint and the SR-9 south fork
       * choice are happening at MP 21 instead of MP 14. please check the stale
       * internet data to get those correct to the nearest tenth of a mile."
       *
       * He was right, and the data to settle it was already on disk. We hold
       * the surveyed OSM centreline of SR-542 AND of SR-9; where they meet is
       * a MEASUREMENT, not a recollection. tools/geo/audit_junctions.py walks
       * one centreline and asks how close the other ever gets:
       *
       *     SR-9 south fork    was MP 21.2    really MP 14.6    out by 6.6 mi
       *     Nugent's Corner    was MP 15.0    really MP 10.0    out by 5.0 mi
       *
       * Both wrong, both by a similar amount, which is the signature of a bad
       * projection rather than two typos.
       *
       * AND THE TWO ARE ONE JUNCTION SEEN TWICE. SR-9 and SR-542 are
       * CONCURRENT for 4.6 miles -- literally the same pavement from Deming to
       * Nugent's Corner, which is why SR-9's own WSDOT milepost sheet jumps
       * across that stretch. So there are exactly two real decision points and
       * they are the ENDS of the shared section: the east end where SR-9 SOUTH
       * peels off for Van Zandt and Sedro-Woolley, and the west end where SR-9
       * NORTH leaves for Everson and Sumas. That is the geometry the fork was
       * always trying to model, now placed where it actually is. */
      forks: [
        /* ---- KENDALL: THE TURN IS BACK, AND IT GOES SOMEWHERE ----------
       *
       * Withdrawn in v4.25 because it pointed at `sumas_north` -- SR-9's
       * geometry starting at Nugent's Corner -- so taking it teleported the
       * player thirteen miles onto a different highway. Douglas reported
       * exactly that.
       *
       * SR-547 is now a real surveyed road, so the turn leads where the sign
       * says. `turn: 'N'` rather than a typed left/right: driving west on
       * SR-542, north is on your RIGHT, and coming back east it is on your
       * left. The side is computed from travel direction at the moment the
       * choice is offered -- see sidesFor(). */
      /* ---- THE FORKS SIT ON THEIR SURVEYED JUNCTIONS ------------------
       *
       * Douglas: "we need the newer-era roundabout version of the SR-547
       * handoff at Kendall too. and all the other roundabouts like at 542 JCT
       * with Smith road."
       *
       * They already exist and are already era-gated -- junctions_baker_stjoe
       * carries four of them with mapped centres, radii and opening years:
       * Nugent's Corner 2009, SR-547 Kendall 2011, Deming/SR-9 2012, Smith
       * Road 2015. Before those dates each is drawn as the priority T it was.
       *
       * What was wrong is that the FORKS did not sit on them. The decision
       * points were typed to the nearest tenth and drifted from the surveyed
       * junction by up to a third of a mile, so a player could be asked to
       * choose several hundred metres before or after the roundabout they were
       * actually looking at. Each fork is now pinned to its junction's own
       * milepost, which is measured rather than remembered.
       *
       * The Deming figure moves furthest -- 14.9 to 14.56 -- and that is the
       * one to check first if it reads wrong, because 14.9 was Douglas's own
       * estimate and the 14.56 is the mapped roundabout centre. */
        /* Travel order along the centreline (MP descending westbound): high
         * mountain FS spurs first, then South Pass / Silver Lake, Kendall,
         * Deming / SR-9, Nugent's. List order MUST match MP order or the
         * checkpoint cursor fires them wrong. */
        /* WSDOT / WTA / local_knowledge: Hannegan Pass Rd (FR-32) leaves
         * SR-542 ~MP 46.5, just before the high Nooksack bridge (Twin Lakes
         * Rd band ~46.25). Westbound: turn is north of the highway. */
        { mp: 46.5, left: 'hannegan_rd', right: null, turn: 'N',
          prompt: 'HANNEGAN PASS ROAD  MP 46.5 - CHOOSE',
          leftLabel: 'HANNEGAN PASS RD  HIGH',
          rightLabel: 'SR-542  CONTINUE',
          leftEntry: { frac: 0.04, dir: 1, clear: 180 },
          windowM: 520 },
        { mp: 38.8, left: 'church_mtn_rd', right: null, turn: 'N',
          prompt: 'CHURCH MOUNTAIN ROAD - CHOOSE',
          leftLabel: 'NF-3040  CHURCH MTN', rightLabel: 'SR-542  CONTINUE' },
        { mp: 27.0, left: 'southpass_rd', right: null, turn: 'N',
          prompt: 'SOUTH PASS ROAD - CHOOSE',
          leftLabel: 'SOUTH PASS RD', rightLabel: 'SR-542  CONTINUE' },
        { mp: 26.5, left: 'silverlake_rd', right: null, turn: 'N',
          prompt: 'SILVER LAKE ROAD - CHOOSE',
          leftLabel: 'SILVER LAKE RD  NORTH', rightLabel: 'SR-542  CONTINUE' },
        { mp: 22.88, left: 'kendall_sr547', right: null, turn: 'N',
          prompt: 'KENDALL - SR-547 CHOOSE',
          leftLabel: 'SR-547 NORTH  SUMAS',
          rightLabel: 'SR-542  CONTINUE' },
        { mp: 14.56, left: 'nooksack_sr9', right: null, turn: 'S',
          prompt: 'SR-9 JUNCTION - CHOOSE',
          leftLabel: 'SR-9 SOUTH  SEDRO-WOOLLEY', rightLabel: 'SR-542  CONTINUE' },
        /* NUGENT'S CORNER. Both hands are real roads: north to Everson / the
         * border, or stay on 542. Player may take either; mission stays sticky. */
        { mp: 9.98, left: 'everson_north', right: null, turn: 'N',
          prompt: "NUGENT'S CORNER - CHOOSE",
          leftLabel: 'SR-9 NORTH  EVERSON', rightLabel: 'SR-542  CONTINUE' },
        /* ---- COUNTY SPURS (short detours; missions stay sticky) ----------
         * Douglas: Smith 542→I-5, Noon Smith→542, Kelly / Kline / Van Wyck /
         * Dewey as forkable driveable roads for short detours only. */
        /* WSDOT State Highway Log junctions (tools/geo/wsdot_mileposts.json).
         * Track endpoints re-projected to 542: Smith Δ0.00, Kelly −0.01,
         * Noon −0.01, Van Wyck +0.04, Dewey Δ0.00 (after reverse rebuild).
         * Hemmi does NOT meet 542 — see hemmi_rd / Guide Meridian forks. */
        { mp: 8.86, left: 'smith_rd', right: null, turn: 'W',
          prompt: 'SMITH / ALLISON - CHOOSE',
          leftLabel: 'SMITH RD  TO I-5', rightLabel: 'SR-542  CONTINUE' },
        { mp: 7.48, left: 'kelly_rd', right: null, turn: 'W',
          prompt: 'KELLY ROAD - CHOOSE',
          leftLabel: 'KELLY RD  WEST', rightLabel: 'SR-542  CONTINUE' },
        { mp: 3.90, left: 'vanwyck_rd', right: null, turn: 'W',
          prompt: 'VAN WYCK ROAD - CHOOSE',
          leftLabel: 'VAN WYCK RD  WEST', rightLabel: 'SR-542  CONTINUE' },
        { mp: 3.80, left: 'noon_rd', right: null, turn: 'N',
          prompt: 'NOON ROAD - CHOOSE',
          leftLabel: 'NOON RD  TO SMITH', rightLabel: 'SR-542  CONTINUE' },
        /* Britton Road — WSDOT MP 2.79, east of Chance (2.46). HV corridor;
         * Lake Padden / Whatcom / Alabama Hill approach. Westbound travel
         * order: Britton (2.79) before I-5 (2.5) before Dewey (2.10). */
        { mp: 2.79, left: 'whatcom_lakes', right: null, turn: 'S',
          prompt: 'BRITTON ROAD - CHOOSE',
          leftLabel: 'BRITTON  LAKE WHATCOM / PADDEN',
          rightLabel: 'SR-542  CONTINUE',
          leftEntry: { frac: 0.97, dir: -1, clear: 180 } },
        /* Bellingham / I-5 — before Dewey (MP 2.5 > 2.1) for travel order */
        { mp: 2.5, left: 'harborview_i5', right: 'i5_north_peacearch', turn: 'W',
          prompt: 'I-5 - CHOOSE',
          leftLabel: 'I-5 SOUTH  SEATTLE',
          rightLabel: 'I-5 NORTH  PEACE ARCH' },
        { mp: 2.10, left: 'dewey_rd', right: null, turn: 'N',
          prompt: 'DEWEY ROAD - CHOOSE',
          leftLabel: 'DEWEY RD  NORTH', rightLabel: 'SR-542  CONTINUE' },
        /* Woburn / Hannegan — WSDOT MP 0.93. Chuckanut / Lakeway approach:
         * nearly-finished St Joe runs can peel south onto SR-11, or
         * northbound Chuckanut traffic can land here for the last mile. */
        { mp: 0.93, left: 'chuckanut_sr11', right: null, turn: 'S',
          prompt: 'WOBURN / LAKEWAY - CHOOSE',
          leftLabel: 'WOBURN  CHUCKANUT  SR-11',
          rightLabel: 'SR-542  ST JOE' }
      ]
    },
    /* ---- COUNTY DETOUR STAGES (Bellingham-east net) ---------------------- */
    smith_rd: {
      id: 'smith_rd',
      name: 'SMITH ROAD',
      dest: 'SR-542',
      checkpoints: [
        { mp: 0.15, name: 'SR-542', frac: true },
        { mp: 0.55, name: 'SMITH', frac: true },
        { mp: 0.90, name: 'I-5', frac: true }
      ],
      forks: [
        { mp: 0.08, left: null, right: 'baker_stjoe', frac: true, turn: 'E',
          prompt: 'SR-542 - CHOOSE',
          leftLabel: 'SMITH RD', rightLabel: 'SR-542  HIGHWAY' },
        { mp: 0.45, left: 'noon_rd', right: null, frac: true, turn: 'S',
          prompt: 'NOON ROAD - CHOOSE',
          leftLabel: 'NOON RD  TO 542', rightLabel: 'SMITH RD  CONTINUE' },
        { mp: 0.55, left: 'kline_rd', right: null, frac: true, turn: 'S',
          prompt: 'KLINE ROAD - CHOOSE',
          leftLabel: 'KLINE RD', rightLabel: 'SMITH RD  CONTINUE' },
        { mp: 0.92, left: 'i5_north_peacearch', right: 'harborview_i5', frac: true, turn: 'W',
          prompt: 'I-5 - CHOOSE',
          leftLabel: 'I-5 NORTH', rightLabel: 'I-5 SOUTH' }
      ]
    },
    noon_rd: {
      id: 'noon_rd',
      name: 'NOON ROAD',
      dest: 'SR-542',
      checkpoints: [
        { mp: 0.15, name: 'SMITH RD', frac: true },
        { mp: 0.55, name: 'NOON', frac: true },
        { mp: 0.90, name: 'SR-542', frac: true }
      ],
      forks: [
        { mp: 0.08, left: 'smith_rd', right: null, frac: true, turn: 'W',
          prompt: 'SMITH ROAD - CHOOSE',
          leftLabel: 'SMITH RD', rightLabel: 'NOON RD  CONTINUE' },
        { mp: 0.92, left: null, right: 'baker_stjoe', frac: true, turn: 'S',
          prompt: 'SR-542 - CHOOSE',
          leftLabel: 'NOON RD', rightLabel: 'SR-542  HIGHWAY' }
      ]
    },
    kelly_rd: {
      id: 'kelly_rd',
      name: 'KELLY ROAD',
      dest: 'SR-542',
      checkpoints: [
        { mp: 0.20, name: 'SR-542', frac: true },
        { mp: 0.85, name: 'I-5', frac: true }
      ],
      forks: [
        { mp: 0.08, left: null, right: 'baker_stjoe', frac: true, turn: 'E',
          prompt: 'SR-542 - CHOOSE',
          leftLabel: 'KELLY RD', rightLabel: 'SR-542  HIGHWAY' },
        { mp: 0.55, left: 'kline_rd', right: null, frac: true, turn: 'N',
          prompt: 'KLINE ROAD - CHOOSE',
          leftLabel: 'KLINE RD', rightLabel: 'KELLY RD  CONTINUE' },
        { mp: 0.92, left: 'i5_north_peacearch', right: 'harborview_i5', frac: true, turn: 'W',
          prompt: 'I-5 - CHOOSE',
          leftLabel: 'I-5 NORTH', rightLabel: 'I-5 SOUTH' }
      ]
    },
    kline_rd: {
      id: 'kline_rd',
      name: 'KLINE ROAD',
      dest: 'SMITH RD',
      checkpoints: [
        { mp: 0.30, name: 'KLINE', frac: true },
        { mp: 0.85, name: 'I-5', frac: true }
      ],
      forks: [
        { mp: 0.15, left: 'kelly_rd', right: null, frac: true, turn: 'S',
          prompt: 'KELLY ROAD - CHOOSE',
          leftLabel: 'KELLY RD', rightLabel: 'KLINE RD  CONTINUE' },
        { mp: 0.85, left: 'smith_rd', right: null, frac: true, turn: 'N',
          prompt: 'SMITH ROAD - CHOOSE',
          leftLabel: 'SMITH RD', rightLabel: 'KLINE RD  CONTINUE' }
      ]
    },
    vanwyck_rd: {
      id: 'vanwyck_rd',
      name: 'VAN WYCK ROAD',
      dest: 'SR-542',
      checkpoints: [
        { mp: 0.15, name: 'SR-542', frac: true },
        { mp: 0.85, name: 'WEST', frac: true }
      ],
      forks: [
        /* Continuous OSM tertiary only (~3.5 km); does not reach I-5. */
        { mp: 0.08, left: null, right: 'baker_stjoe', frac: true, turn: 'E',
          prompt: 'SR-542 - CHOOSE',
          leftLabel: 'VAN WYCK RD', rightLabel: 'SR-542  HIGHWAY' },
        { mp: 0.92, left: null, right: 'baker_stjoe', frac: true, turn: 'E',
          prompt: 'TURN BACK - SR-542',
          leftLabel: 'VAN WYCK RD', rightLabel: 'SR-542  HIGHWAY' }
      ]
    },
    dewey_rd: {
      id: 'dewey_rd',
      name: 'DEWEY ROAD',
      dest: 'VAN WYCK',
      checkpoints: [
        { mp: 0.08, name: 'SR-542', frac: true },
        { mp: 0.50, name: 'DEWEY', frac: true },
        { mp: 0.92, name: 'NORTH', frac: true }
      ],
      forks: [
        /* Track rebuilt 542→north (WSDOT MP 2.10 @ start, dist 1 m). */
        { mp: 0.08, left: null, right: 'baker_stjoe', frac: true, turn: 'S',
          prompt: 'SR-542 - CHOOSE',
          leftLabel: 'DEWEY RD', rightLabel: 'SR-542  HIGHWAY' },
        { mp: 0.90, left: 'vanwyck_rd', right: null, frac: true, turn: 'W',
          prompt: 'VAN WYCK - CHOOSE',
          leftLabel: 'VAN WYCK RD', rightLabel: 'DEWEY RD  CONTINUE' }
      ]
    },
    /* East Hemmi — OSM tertiary lat ~48.862, ~10.1 km E→W.
     * Does NOT meet SR-542 (nearest 542 pin ~4.5 km). Access: Guide Meridian
     * (west end, f≈0.35 on guide) and Hannegan cross (mid). WSDOT note:
     * the 8.86 roundabout is Smith/Allison — not Cedarville (wsdot_mileposts
     * correction). East tip is Goshen fringe; Cedarville Rd is a separate
     * back road south of Hemmi. */
    hemmi_rd: {
      id: 'hemmi_rd',
      name: 'HEMMI ROAD',
      dest: 'GUIDE MERIDIAN',
      checkpoints: [
        { mp: 0.05, name: 'GOSHEN', frac: true },
        { mp: 0.51, name: 'HANNEGAN', frac: true },
        { mp: 0.75, name: 'HEMMI', frac: true },
        { mp: 0.95, name: 'GUIDE', frac: true }
      ],
      forks: [
        { mp: 0.94, left: 'guide_sr539', right: null, frac: true, turn: 'N',
          prompt: 'GUIDE MERIDIAN - CHOOSE',
          leftLabel: 'SR-539  GUIDE', rightLabel: 'HEMMI RD  CONTINUE' }
      ]
    },
    /* ---- SR-547, KENDALL TO SUMAS -- BUILT, NOT BORROWED --------------
     *
     * Douglas: "most especially make all the northern routes fully real and
     * especially SR-547 and north from maple falls to the Sumas crossing."
     *
     * This is the first of them, and it is real: 17.4 km of surveyed
     * centreline draped on 3DEP, with three bridge spans, a tightest radius of
     * 51 m and a 10.4% maximum grade -- the Reese Hill traverse of Sumas
     * Mountain, which the terrain produced on its own rather than being drawn.
     *
     * The waypoints are the ones GROK13 lists northbound, in order, and the
     * milepost is WSDOT's own: 0 at the SR-542 junction, about 10.79 at SR-9
     * in Sumas. No span, no alias, no stand-in. */
    kendall_sr547: {
      id: 'kendall_sr547',
      name: 'KENDALL-SUMAS  SR-547',
      dest: 'THE SUMAS CROSSING',
      checkpoints: [
        { mp: 1.2,  name: 'KENDALL' },
        { mp: 2.6,  name: 'BALFORD' },
        { mp: 4.4,  name: 'PEACEFUL VALLEY' },
        { mp: 6.8,  name: 'REESE HILL' },
        { mp: 9.0,  name: 'SUMAS MOUNTAIN' },
        { mp: 10.4, name: 'SUMAS' }
      ],
      /* return to 542 at Kendall — full interoperability */
      forks: [
        { mp: 0.5, left: 'baker_stjoe', right: null, turn: 'S',
          prompt: 'SR-542 JUNCTION - CHOOSE',
          leftLabel: 'SR-542  MOUNT BAKER HWY',
          rightLabel: 'SR-547 NORTH  SUMAS' }
      ]
    },
    /* County connectors off 542 — real tracks, now forked both ways */
    southpass_rd: {
      id: 'southpass_rd',
      name: 'SOUTH PASS ROAD',
      dest: 'SR-542',
      checkpoints: [
        { mp: 0.25, name: 'SOUTH PASS', frac: true },
        { mp: 0.55, name: 'RIDGE', frac: true },
        { mp: 0.85, name: 'JUNCTION', frac: true }
      ],
      forks: [
        { mp: 0.92, left: null, right: 'baker_stjoe', frac: true, turn: 'S',
          prompt: 'SR-542 - CHOOSE',
          leftLabel: 'SOUTH PASS RD', rightLabel: 'SR-542  HIGHWAY' }
      ]
    },
    hannegan_rd: {
      id: 'hannegan_rd',
      name: 'HANNEGAN PASS ROAD',
      dest: 'HANNEGAN CAMPGROUND',
      checkpoints: [
        { mp: 0.05, name: 'SR-542', frac: true },
        { mp: 0.35, name: 'GOAT MOUNTAIN', frac: true },
        { mp: 0.55, name: 'RUTH CREEK', frac: true },
        { mp: 0.92, name: 'HANNEGAN CG', frac: true }
      ],
      forks: [
        { mp: 0.06, left: null, right: 'baker_stjoe', frac: true, turn: 'S',
          prompt: 'SR-542 - CHOOSE',
          leftLabel: 'HANNEGAN PASS RD', rightLabel: 'SR-542  HIGHWAY' }
      ]
    },
    /* Wells Creek Road, the falls end (2026-09-18): SR-542 at WSDOT MP 40.68
     * (OSM node 37101108) down the gravel switchbacks 0.94 km to the
     * informal parking on the west side of Nooksack Falls, where the
     * penstock runs behind the wire fence. Its own surveyed track. */
    wellscreek_rd: {
      id: 'wellscreek_rd',
      name: 'WELLS CREEK ROAD',
      dest: 'NOOKSACK FALLS PARKING',
      checkpoints: [
        { mp: 0.10, name: 'SR-542', frac: true },
        { mp: 0.55, name: 'SWITCHBACKS', frac: true },
        { mp: 0.95, name: 'THE FALLS', frac: true }
      ],
      forks: [
        { left: 'baker_stjoe', right: 'baker_stjoe', leftTurn: 'W', rightTurn: 'E', fromDir: -1,
          prompt: 'SR-542 - CHOOSE', leftLabel: 'SR-542 WEST  GLACIER / ST JOSEPH', rightLabel: 'SR-542 EAST  MT BAKER',
          leftEntry: { dir: 1, forceDir: true }, rightEntry: { dir: -1, forceDir: true } }
      ]
    },
    church_mtn_rd: {
      id: 'church_mtn_rd',
      name: 'CHURCH MOUNTAIN ROAD  NF-3040',
      dest: 'CHURCH MOUNTAIN TRAILHEAD',
      checkpoints: [
        { mp: 0.10, name: 'SR-542', frac: true },
        { mp: 0.90, name: 'TRAILHEAD', frac: true }
      ],
      forks: [
        { mp: 0.08, left: null, right: 'baker_stjoe', frac: true, turn: 'S',
          prompt: 'SR-542 - CHOOSE',
          leftLabel: 'CHURCH MTN RD', rightLabel: 'SR-542  HIGHWAY' }
      ]
    },
    silverlake_rd: {
      id: 'silverlake_rd',
      name: 'SILVER LAKE ROAD',
      dest: 'SR-542',
      checkpoints: [
        { mp: 0.30, name: 'SILVER LAKE', frac: true },
        { mp: 0.70, name: 'JUNCTION', frac: true }
      ],
      forks: [
        { mp: 0.90, left: 'baker_stjoe', right: null, frac: true, turn: 'N',
          prompt: 'SR-542 - CHOOSE',
          leftLabel: 'SR-542  HIGHWAY', rightLabel: 'SILVER LAKE RD' }
      ]
    },
    nooksack_sr9: {
      id: 'nooksack_sr9',
      name: 'NOOKSACK VALLEY  SR-9',
      dest: 'UNITED GENERAL',
      /* THE MUD CUT. GROK17 documents the whole corridor -- south from the
       * SR-542 junction east of Deming through Van Zandt, Clipper, Acme and
       * Wickersham, over the South Fork Nooksack, into Sedro-Woolley. This was
       * a TWO-checkpoint stub, which is not a leg, it is a cliff with a name
       * on it. Fractional because the stage carries no WSDOT scale of its own. */
      checkpoints: [
        { mp: 0.10, name: 'VAN ZANDT', frac: true },
        { mp: 0.24, name: 'CLIPPER', frac: true },
        { mp: 0.38, name: 'ACME', frac: true },
        { mp: 0.52, name: 'WICKERSHAM', frac: true },
        { mp: 0.68, name: 'SOUTH FORK', frac: true },
        { mp: 0.84, name: 'SKAGIT COUNTY', frac: true },
        { mp: 0.95, name: 'SEDRO-WOOLLEY', frac: true }
      ],
      /* ---- THE SR-20 JUNCTION, WHICH DID NOT EXIST -----------------------
       *
       * Douglas: "on an sr-9 south to sr-20 united general call it skipped
       * letting me experience turning west on sr-20 and just assumed i was
       * already at united general the instant i was at the south end of sr-9
       * i didnt get to see the dairy queen intersection to turn right to go
       * west."
       *
       * Exactly right, and the cause is the line that used to be here:
       * `fork: null`. SR-9 had NO junction at its south end at all, so
       * `united_sr9` simply ran to 97% of the SR-9 track and announced UNITED
       * GENERAL -- at a T junction in Sedro-Woolley, with the hospital still
       * west of you down SR-20 and no way to get there.
       *
       * United General is not on SR-9. You come down the valley, you reach
       * SR-20, and you TURN RIGHT to go west. That turn is the whole end of
       * the run and it was missing.
       *
       * Placed at 0.93 rather than at the very end so the junction is
       * approached and signed rather than arrived at, and `right` is the
       * hospital because a southbound driver turns right to go west --
       * getting that the wrong way round would be worse than having no fork.
       */
      forks: [
        /* Frac order along the polyline: north (Deming/Nugent) first, south
         * (SR-20 / United) last. Empty unit out of United climbs the valley
         * and may take 542, Everson, or stay — full interoperability. */
        /* Near Deming (s≈1150), NOT out by Van Zandt / Rutsatz. 0.08 was
         * ~s=3080 and offered a 542 fork in the middle of the valley where
         * no such junction exists — then requestStage dumped you on the ski
         * area. */
        { mp: 0.032, left: 'baker_stjoe', right: 'everson_north', frac: true,
          turn: 'N',
          prompt: 'SR-542 / DEMING - CHOOSE',
          leftLabel: 'SR-542  MOUNT BAKER HWY',
          rightLabel: 'SR-9 NORTH  EVERSON' },
        /* MEASURED: SR-20 junction at ~0.965 along this stage. */
        { mp: 0.965, left: null, right: 'skagit_sr20', frac: true, turn: 'W',
          prompt: 'SR-20 JUNCTION - CHOOSE',
          leftLabel: 'SR-9 SOUTH  SEDRO-WOOLLEY',
          rightLabel: 'SR-20 WEST  UNITED GENERAL' }
      ]
    },
    /* HARBORVIEW. 144.88 km of real I-5 from Bellingham to First Hill, draped
     * over 3DEP lidar -- the longest stage in the game by a wide margin and
     * the one Douglas named as the headline.
     *
     * Checkpoints are the REAL EXIT NUMBERS from the GROK16 corridor file,
     * not invented waypoints. I-5 exit numbers ARE mileposts in Washington, so
     * they double as the milepost scale and the player's sense of place at
     * once. Fractional positions along the built centreline, because the stage
     * runs north to south while the exit numbers count down.
     *
     * Spaced for the same 3-6 minute legs as every other stage; a ninety-mile
     * commute is not an arcade course, so a MISSION takes a slice of this. */
    harborview_i5: {
      id: 'harborview_i5',
      name: 'INTERSTATE 5 SOUTH',
      reverseName: 'INTERSTATE 5 NORTH',
      dest: 'HARBORVIEW MEDICAL CENTER',
      checkpoints: [
        { mp: 0.04, name: 'LAKEWAY DR',      frac: true },
        { mp: 0.07, name: 'SAMISH WAY',      frac: true },
        { mp: 0.10, name: 'FAIRHAVEN',       frac: true },
        { mp: 0.16, name: 'LAKE SAMISH',     frac: true },
        { mp: 0.22, name: 'ALGER',           frac: true },
        { mp: 0.27, name: 'BOW HILL',        frac: true },
        { mp: 0.32, name: 'COOK ROAD',       frac: true },
        { mp: 0.35, name: 'BURLINGTON',      frac: true },
        { mp: 0.38, name: 'GEORGE HOPPER',   frac: true },
        { mp: 0.42, name: 'MOUNT VERNON',    frac: true },
        { mp: 0.50, name: 'STANWOOD',        frac: true },
        { mp: 0.58, name: 'ARLINGTON',       frac: true },
        { mp: 0.66, name: 'MARYSVILLE',      frac: true },
        { mp: 0.73, name: 'EVERETT',         frac: true },
        { mp: 0.82, name: 'LYNNWOOD',        frac: true },
        { mp: 0.90, name: 'SHIP CANAL',      frac: true },
        { mp: 0.96, name: 'DOWNTOWN',        frac: true }
      ],
      /* FULL INTEROP: circuitous paths (e.g. United → west 20 → I-5 north
       * past Cook Rd → Bellingham → 542 east to Glacier). Frac order =
       * southbound along the polyline. */
      forks: [
        /* Southbound frac order: Bellingham → Ferndale → Cook/SR-20 → Mt Vernon.
         * Circuitous: United → west 20 → I-5 north past Cook → Bellingham →
         * 542 east to Glacier. */
        /* Exit 253 / Lakeway — Moore & King Street surface ramps (same
         * interchange family as the Lakeway diamond). Projected Exit 253
         * pin ≈ frac 0.020 on harborview; Chuckanut lands at Lakeway end. */
        { mp: 0.023, left: 'chuckanut_sr11', right: null, frac: true, turn: 'E',
          prompt: 'LAKEWAY DR / EXIT 253 - CHOOSE',
          leftLabel: 'LAKEWAY  CHUCKANUT  SR-11',
          rightLabel: 'I-5 SOUTH  SEATTLE',
          leftEntry: { frac: 0.96, dir: -1, clear: 180 } },
        { mp: 0.06, left: 'baker_stjoe', right: 'i5_north_peacearch',
          frac: true, leftTurn: 'E', rightTurn: 'N',
          prompt: 'BELLINGHAM - CHOOSE',
          leftLabel: 'SR-542 EAST  GLACIER',
          rightLabel: 'I-5 NORTH  PEACE ARCH' },
        { mp: 0.12, left: 'axton_west', right: 'polerd_west', frac: true,
          prompt: 'FERNDALE CONNECTORS - CHOOSE',
          leftLabel: 'AXTON RD EAST',
          rightLabel: 'POLE RD EAST' },
        /* Exit 231 / Bow Hill — SR-11 official start (WSDOT). Land mid-
         * corridor north of Burlington Blvd on the extended chuckanut file. */
        { mp: 0.205, left: 'chuckanut_sr11', right: null, frac: true, turn: 'E',
          prompt: 'SR-11 / CHUCKANUT - CHOOSE',
          leftLabel: 'SR-11 NORTH  CHUCKANUT  BELLINGHAM',
          rightLabel: 'I-5 SOUTH  SEATTLE',
          leftEntry: { frac: 0.30, dir: 1, clear: 200 } },
        { mp: 0.278, left: 'skagit_sr20', right: null, frac: true, turn: 'E',
          prompt: 'COOK RD / SR-20 - CHOOSE',
          leftLabel: 'SR-20 EAST  SEDRO-WOOLLEY / UNITED',
          rightLabel: 'I-5 SOUTH  SEATTLE',
          leftEntry: { frac: 0.185, dir: 1, clear: 160 } }
      ]
    },
    skagit_sr20: {
      id: 'skagit_sr20',
      name: 'NORTH CASCADES  SR-20',
      dest: 'NAS WHIDBEY',
      /* Westbound Sedro-Woolley → Burlington → Swinomish → Deception Pass →
       * Oak Harbor / NAS Whidbey (Ault Field Rd). United General stays a
       * mid-corridor care campus. Checkpoints by WSDOT MP frac of the
       * extended ~48 km stage. */
      /* Fracs from WSDOT SRMP calibration (calibrate_sr20_mileposts.py):
       * MP 65.07→35.14 on 48.01 km. Landmark fracs = (65.07−mp)/29.83. */
      checkpoints: [
        { mp: 0.03, name: 'SEDRO-WOOLLEY', frac: true },      /* ~MP 64 */
        { mp: 0.14, name: 'SR-9 JUNCTION', frac: true },       /* MP 61.0 */
        { mp: 0.22, name: 'UNITED GENERAL', frac: true },      /* ~MP 58.5 */
        { mp: 0.27, name: 'BURLINGTON / I-5', frac: true },    /* ~MP 57 */
        { mp: 0.48, name: 'SWINOMISH', frac: true },           /* MP 50.85 */
        { mp: 0.62, name: 'FIDALGO', frac: true },
        { mp: 0.77, name: 'DECEPTION PASS', frac: true },      /* MP 41.81 */
        { mp: 0.90, name: 'OAK HARBOR', frac: true },          /* ~MP 38 */
        { mp: 0.98, name: 'NAS WHIDBEY', frac: true }          /* ~MP 35.3 Ault Field */
      ],
      /* ---- THE OTHER HALF OF THE SEDRO-WOOLLEY TURN -------------------
       *
       * Douglas: "did we catch the problem where it assumes going from united
       * general hospital that as soon as you were supposed to be at the east
       * end of SR-20 and properly would have gone up SR-9 north, that it
       * instead assumes you're automatically at the destination? for any
       * mission out of united general where you go east then north. again we
       * see the dairy queen intersection isn't there yet at SR-9 JCT with
       * SR-20."
       *
       * We had not. This is the EXACT MIRROR of the bug he found coming the
       * other way -- SR-9 southbound had `fork: null` and so announced UNITED
       * GENERAL at a T junction with the hospital still miles west. That got a
       * junction at the SR-9 end. The SR-20 end never got one, so a run
       * leaving United General eastbound reached the same intersection and
       * declared itself arrived instead of turning north up the valley.
       *
       * One intersection, two approaches, and it needed wiring from both
       * sides. It is the Dairy Queen corner in Sedro-Woolley, and measurement
       * puts SR-9 meeting SR-20 at the very east end of this stage -- the
       * audit reports the two sharing pavement from MP 61.0 to 60.7, and this
       * stage starts at MP 61.0. So the turn is at the far end of the run in
       * the eastbound direction, which is frac 0.06 along the stored polyline.
       *
       * The Dairy Queen building itself is still missing and is roadmapped;
       * what matters first is that the road goes where the road goes. */
      forks: [
        /* SR-9 at Sedro — polyline join is track start (frac ~0), not 0.14.
         * Checkpoint "SR-9 JUNCTION" at 0.14 remains the Metcalf/State band. */
        { mp: 0.02, left: 'nooksack_sr9', right: null, frac: true, turn: 'N',
          prompt: 'SR-9 JUNCTION - CHOOSE',
          leftLabel: 'SR-9 NORTH  DEMING',
          rightLabel: 'SR-20 WEST  WHIDBEY',
          leftEntry: { frac: 0.998, dir: -1, clear: 140 } },
        /* Westbound travel order: Sedro → Blvd → I-5 Cook. */
        /* North Burlington Blvd → SR-11 Chuckanut (continuous pavement).
         * WSDOT/Wikipedia: Blvd turns INTO SR-11 at Exit 231 family; our
         * stage starts at SR-20 × Blvd (frac 0.165) and runs north. */
        { mp: 0.165, left: 'chuckanut_sr11', right: null, frac: true, turn: 'N',
          prompt: 'BURLINGTON BLVD / SR-11 - CHOOSE',
          leftLabel: 'BLVD NORTH  CHUCKANUT  SR-11',
          rightLabel: 'SR-20 WEST  WHIDBEY',
          leftEntry: { frac: 0.02, dir: 1, clear: 160 } },
        /* Cook / Burlington I-5 — nearest pin skagit 0.185 ↔ I-5 0.278 */
        { mp: 0.185, left: null, right: 'harborview_i5', frac: true, turn: 'S',
          prompt: 'I-5 / BURLINGTON - CHOOSE',
          leftLabel: 'SR-20 WEST  WHIDBEY',
          rightLabel: 'I-5  FREEWAY',
          rightEntry: { frac: 0.278, dir: 1, clear: 160 } }
      ]
    },
    /* ---- SR-11 CHUCKANUT + BURLINGTON BLVD -------------------------------
     *
     * Continuous corridor (south→north):
     *   SR-20 in Burlington × North Burlington Blvd
     *     → Blvd north (turns INTO SR-11 / Chuckanut)
     *     → Bow / Edison flats → Larrabee cliffs → Fairhaven
     *     → Lakeway × Woburn.
     * South stub only was newly draped; Bow→Lakeway retained (no full re-drape).
     * Lakeway decision: left I-5 Exit 253 (Moore/King), right Woburn→542→St Joe.
     * South end: peel onto SR-20 west/east in Burlington proper. */
    chuckanut_sr11: {
      id: 'chuckanut_sr11',
      name: 'CHUCKANUT  SR-11 / BURLINGTON BLVD',
      dest: 'LAKEWAY DRIVE',
      checkpoints: [
        { mp: 0.02, name: 'BURLINGTON / SR-20', frac: true },
        { mp: 0.12, name: 'BURLINGTON BLVD', frac: true },
        { mp: 0.30, name: 'BOW / EDISON', frac: true },
        { mp: 0.48, name: 'CHUCKANUT BAY', frac: true },
        { mp: 0.65, name: 'LARRABEE', frac: true },
        { mp: 0.80, name: 'FAIRHAVEN', frac: true },
        { mp: 0.92, name: 'LAKEWAY DR', frac: true },
        { mp: 0.97, name: 'WOBURN', frac: true }
      ],
      forks: [
        /* South end — continuous Blvd lands on SR-20 in Burlington proper. */
        { mp: 0.03, left: 'skagit_sr20', right: 'skagit_sr20', frac: true,
          turn: 'S',
          prompt: 'SR-20 / BURLINGTON - CHOOSE',
          leftLabel: 'SR-20 EAST  SEDRO / UNITED',
          rightLabel: 'SR-20 WEST  WHIDBEY',
          leftEntry: { frac: 0.165, dir: -1, clear: 160 },
          rightEntry: { frac: 0.165, dir: 1, clear: 160 } },
        /* North end — Lakeway decision. */
        { mp: 0.96, left: 'harborview_i5', right: 'baker_stjoe', frac: true,
          turn: 'W',
          prompt: 'LAKEWAY DR - CHOOSE',
          leftLabel: 'I-5  EXIT 253  MOORE / KING',
          rightLabel: 'WOBURN  SR-542  ST JOE',
          leftEntry: { frac: 0.023, dir: 1, clear: 180 },
          rightEntry: { mp: 0.93, dir: -1, clear: 200 } }
      ]
    },
    /* ---- LAKE PADDEN / WHATCOM → ALABAMA HILL → BRITTON → SR-542 --------
     *
     * Douglas: west into Bellingham around Lake Whatcom / Lake Padden; link
     * the top of Alabama Hill coming down to Lake Padden, shoreline streets,
     * then Britton Road west to SR-542 (HV corridor east of Chance Road,
     * WSDOT MP 2.79). Centreline: Yew (Padden) → Lakeway → Electric
     * (Alabama band) → North Shore Drive → Britton → 542. */
    whatcom_lakes: {
      id: 'whatcom_lakes',
      name: 'LAKE PADDEN / WHATCOM',
      dest: 'SR-542  BRITTON',
      checkpoints: [
        { mp: 0.04, name: 'LAKE PADDEN', frac: true },
        { mp: 0.22, name: 'YEW STREET', frac: true },
        { mp: 0.42, name: 'LAKEWAY DR', frac: true },
        { mp: 0.58, name: 'ALABAMA HILL', frac: true },
        { mp: 0.72, name: 'ELECTRIC AVE', frac: true },
        { mp: 0.84, name: 'NORTH SHORE', frac: true },
        { mp: 0.94, name: 'BRITTON RD', frac: true }
      ],
      forks: [
        /* End of Britton at 542 — HV corridor, east of Chance (WSDOT 2.79).
         * Both hands land on baker at Britton; dir chooses mountain vs St Joe. */
        { mp: 0.96, left: 'baker_stjoe', right: 'baker_stjoe', frac: true,
          turn: 'E',
          prompt: 'SR-542 / BRITTON - CHOOSE',
          leftLabel: 'SR-542 EAST  GLACIER',
          rightLabel: 'SR-542 WEST  ST JOE',
          leftEntry: { mp: 2.79, dir: -1, clear: 180 },
          rightEntry: { mp: 2.79, dir: 1, clear: 180 } }
      ]
    },

    /* THE CANADIAN STAGES.
     *
     * These did not exist. The tracks were built, the missions referenced them
     * and the mission roll could select them -- but STAGES had no entry, so
     * G.stage came back undefined and cpDistances() threw on
     * `G.stage.checkpoints` the instant a Vancouver run started. That is the
     * Peace Arch showstopper: not a pathing fault, a missing table row.
     *
     * Checkpoints are fractional: the BC stages carry kilometre scales from
     * the built centreline rather than a WSDOT milepost, so a fraction is the
     * honest way to place them. Names are the real sequence of places on each
     * route, and the two crossings of the Fraser -- the George Massey Tunnel
     * and the Oak Street Bridge -- are checkpoints in their own right because
     * they are the moments the route is actually about. */
    peacearch_vgh: {
      id: 'peacearch_vgh',
      name: 'BC-99 NORTH  PEACE ARCH',
      reverseName: 'BC-99 SOUTH  TO THE LINE',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.08, name: 'DOUGLAS CROSSING', frac: true },
        { mp: 0.18, name: 'WHITE ROCK',       frac: true },
        { mp: 0.30, name: 'KING GEORGE',      frac: true },
        { mp: 0.42, name: 'DELTA',            frac: true },
        { mp: 0.48, name: 'TSAWWASSEN',       frac: true },
        { mp: 0.54, name: 'MASSEY TUNNEL',    frac: true },
        { mp: 0.66, name: 'RICHMOND',         frac: true },
        { mp: 0.76, name: 'BRIDGEPORT',       frac: true },
        { mp: 0.85, name: 'OAK ST BRIDGE',    frac: true },
        { mp: 0.93, name: 'GRANVILLE',        frac: true },
        { mp: 0.97, name: 'VGH  12TH AND OAK', frac: true }
      ],
      fork: null
    },
    /* POINT ROBERTS EXCLAVE — own surveyed track (~37.6 km OSM + 3DEP/terrarium).
     * Fracs from projected pins on track_point_roberts_vgh. */
    point_roberts_vgh: {
      id: 'point_roberts_vgh',
      name: 'POINT ROBERTS  EXCLAVE TO VGH',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.04, name: 'POINT ROBERTS',    frac: true },
        { mp: 0.08, name: 'PR BORDER',        frac: true },
        { mp: 0.16, name: 'TSAWWASSEN',       frac: true },
        { mp: 0.28, name: 'HWY 17',           frac: true },
        { mp: 0.54, name: 'MASSEY TUNNEL',    frac: true },
        { mp: 0.75, name: 'RICHMOND',         frac: true },
        { mp: 0.83, name: 'OAK ST BRIDGE',    frac: true },
        { mp: 0.99, name: 'VGH  12TH AND OAK', frac: true }
      ],
      fork: null
    },
    /* WHISTLER -> VANCOUVER GENERAL (2026-09-17). Douglas's long goal: "ski
     * area accident stuff at Whistler is pathed south from Whistler to VGH on
     * the appropriate highway parallel to how the Mt Baker Ski area stuff is
     * to St Joes". Own surveyed track (track_whistler_vgh, 124.2 km, OSM
     * BC 99 + CDEM): Whistler Village -> Sea-to-Sky through Squamish, Britannia,
     * Porteau, Lions Bay -> Horseshoe Bay -> Upper Levels (Hwy 1/99) ->
     * Taylor Way exit 13 -> Marine Drive -> Lions Gate Bridge -> Stanley Park
     * Causeway -> West Georgia -> Howe (the SOUTHBOUND couplet) -> Granville
     * Bridge -> Granville -> West 12th -> Oak Street, ending on the SAME Oak
     * Street node (OSM 571700365) as the four southern VGH corridors.
     * Fractions are projected pins on the built centreline. Whistler Mountain
     * opened 1966, the Village and Blackcomb 1980 (whistler.ca history). */
    whistler_vgh: {
      id: 'whistler_vgh',
      name: 'SEA-TO-SKY  WHISTLER TO VGH',
      reverseName: 'SEA-TO-SKY  NORTH TO WHISTLER',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.005, name: 'WHISTLER VILLAGE',  frac: true },
        { mp: 0.036, name: 'FUNCTION JUNCTION', frac: true },
        { mp: 0.135, name: 'BRANDYWINE',        frac: true },
        { mp: 0.187, name: 'DAISY LAKE',        frac: true },
        { mp: 0.465, name: 'SQUAMISH',          frac: true },
        { mp: 0.496, name: 'SHANNON FALLS',     frac: true },
        { mp: 0.556, name: 'BRITANNIA BEACH',   frac: true },
        { mp: 0.623, name: 'PORTEAU COVE',      frac: true },
        { mp: 0.725, name: 'LIONS BAY',         frac: true },
        { mp: 0.809, name: 'HORSESHOE BAY',     frac: true },
        { mp: 0.867, name: 'UPPER LEVELS',      frac: true },
        { mp: 0.914, name: 'TAYLOR WAY',        frac: true },
        { mp: 0.934, name: 'LIONS GATE BRIDGE', frac: true },
        { mp: 0.949, name: 'STANLEY PARK',      frac: true },
        { mp: 0.963, name: 'GEORGIA STREET',    frac: true },
        { mp: 0.981, name: 'GRANVILLE BRIDGE',  frac: true },
        { mp: 0.995, name: 'VGH  12TH AND OAK', frac: true }
      ],
      fork: null
    },
    /* THE PACIFIC HIGHWAY CROSSING (2026-09-17). The fourth land crossing,
     * fetched on 2026-08-01 and never built until now: I-5 exit 275 -> SR-543
     * -> the Pacific Highway port of entry -> BC 15 (176 Street) north through
     * Hazelmere and the Cloverdale Bypass to the Fraser Highway signal, where
     * fraser_vgh / lynden_vgh already turn onto 176 Street (OSM node
     * 5999499506). Own surveyed track, 16.8 km. Without it a Surrey patient
     * bound for Abbotsford was routed through the United States twice. */
    pacific_hwy15: {
      id: 'pacific_hwy15',
      name: 'PACIFIC HIGHWAY  SR-543 / BC-15 NORTH',
      reverseName: 'PACIFIC HIGHWAY SOUTH  TO I-5',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.05, name: 'SR-543',            frac: true },
        { mp: 0.09, name: 'PACIFIC HWY PORT OF ENTRY', frac: true },
        { mp: 0.12, name: '8 AVENUE',          frac: true },
        { mp: 0.40, name: 'HAZELMERE',         frac: true },
        { mp: 0.72, name: 'CLOVERDALE BYPASS', frac: true },
        { mp: 0.86, name: 'CLOVERDALE',        frac: true },
        { mp: 0.97, name: 'FRASER HIGHWAY',    frac: true }
      ],
      /* an array from the start: the exit 275 ramp registry pushes the I-5
       * entry choice here before the Fraser Highway fork is added below */
      forks: []
    },
    /* HIGHWAY 1, THE NORTH SHORE (2026-09-18). The Trans-Canada does not
     * end at the Grandview exit: it crosses the Second Narrows on the
     * Ironworkers Memorial Bridge and climbs the Upper Levels through North
     * and West Vancouver to Taylor Way, where whistler_vgh drives the same
     * pavement from Horseshoe Bay. Without it the graph sent a Trans-Canada
     * patient to Whistler through White Rock (3.48x the straight line).
     * 16.26 km on CDEM; fractions from the built way sequence. */
    hwy1_northshore: {
      id: 'hwy1_northshore',
      name: 'HIGHWAY 1  SECOND NARROWS / UPPER LEVELS',
      reverseName: 'HIGHWAY 1 EAST  BURNABY / TRANS-CANADA',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.04, name: 'BOUNDARY ROAD',       frac: true },
        { mp: 0.20, name: 'HASTINGS / CASSIAR',  frac: true },
        { mp: 0.32, name: 'IRONWORKERS BRIDGE',  frac: true },
        { mp: 0.44, name: 'NORTH VANCOUVER',     frac: true },
        { mp: 0.62, name: 'LONSDALE',            frac: true },
        { mp: 0.82, name: 'CAPILANO',            frac: true },
        { mp: 0.97, name: 'TAYLOR WAY',          frac: true }
      ],
      forks: []
    },
    /* 8 AVENUE (2026-09-18). Highway 99 exit 2A east to 176 Street: the
     * BC-internal link between the Peace Arch corridor and the Pacific
     * Highway crossing / Fraser Highway, parked yesterday because the CDEM
     * put its overpass 25 m above Highway 99; built today with the
     * short-span overpass rule (deck 20-22 m over the freeway at 11 m).
     * Ends on OSM node 4902019743 on 176 Street (pacific_hwy15 3121.2 m). */
    eighth_ave: {
      id: 'eighth_ave',
      name: '8 AVENUE EAST  176 STREET',
      reverseName: '8 AVENUE WEST  HIGHWAY 99',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.06, name: 'HWY 99 / EXIT 2A',  frac: true },
        { mp: 0.16, name: 'OVER HIGHWAY 99',   frac: true },
        { mp: 0.55, name: '8 AVENUE',          frac: true },
        { mp: 0.96, name: '176 STREET',        frac: true }
      ],
      forks: []
    },
    /* KINCAID STREET (2026-09-18). I-5 exit 226 to Skagit Valley Hospital,
     * 1415 East Kincaid Street, Mount Vernon. SKAGIT VALLEY - THE DIVERT has
     * named this hospital since the Skagit hospitals were added, and until
     * today it finished on the I-5 mainline at milepost 226 with a dressed
     * freeway for a last mile. This is the driven access: Kincaid through
     * the diamond, Broad Street up the hill (12 %, real), East Broadway,
     * South 13th, Hospital Parkway to the emergency entrance. 1.71 km on
     * 3DEP. Fractions from the built way sequence. The exit 226 ramp
     * registry (KINCAID_INTERCHANGE) pushes the I-5 choices here. */
    kincaid_st: {
      id: 'kincaid_st',
      name: 'KINCAID STREET  SKAGIT VALLEY HOSPITAL',
      reverseName: 'KINCAID STREET WEST  TO I-5',
      dest: 'SKAGIT VALLEY HOSPITAL',
      checkpoints: [
        { mp: 0.06, name: 'WEST KINCAID',      frac: true },
        { mp: 0.24, name: 'I-5 / EXIT 226',    frac: true },
        { mp: 0.40, name: 'BROAD STREET HILL', frac: true },
        { mp: 0.70, name: 'EAST BROADWAY',     frac: true },
        { mp: 0.82, name: 'SOUTH 13TH',        frac: true },
        { mp: 0.96, name: 'HOSPITAL PARKWAY',  frac: true }
      ],
      forks: []
    },
    /* THE TRUE TRANS-CANADA (2026-09-18). fraser_vgh and lynden_vgh were
     * re-described yesterday because neither drives Highway 1 west of exit
     * 73; this is the road they were named for. From the 264 Street
     * divergence: Highway 1 through Langley (200 Street), Port Kells (176
     * Street, exit 53), the Port Mann Bridge, Coquitlam (Cape Horn,
     * Brunette), Burnaby (Gaglardi, Kensington, Willingdon), the Grandview
     * Highway exit at Boundary Road, then Grandview Highway -> East 12th
     * Avenue -> West 12th Avenue to the Oak Street corner every VGH corridor
     * ends on (node 571700365). 52.77 km on the TCH 1 ways of the bc1
     * extract (the Port Mann span fetched separately). Fractions from the
     * built way sequence. */
    transcanada_vgh: {
      id: 'transcanada_vgh',
      name: 'TRANS-CANADA  HIGHWAY 1 WEST',
      reverseName: 'HIGHWAY 1 EAST  TO ABBOTSFORD',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.03, name: '264 STREET / EXIT 73',  frac: true },
        { mp: 0.265, name: '200 STREET  LANGLEY',  frac: true },
        { mp: 0.386, name: 'PORT KELLS  176 ST',   frac: true },
        { mp: 0.50, name: 'PORT MANN BRIDGE',      frac: true },
        { mp: 0.607, name: 'COQUITLAM  BRUNETTE',  frac: true },
        { mp: 0.706, name: 'BURNABY  GAGLARDI',    frac: true },
        { mp: 0.807, name: 'WILLINGDON',           frac: true },
        { mp: 0.854, name: 'GRANDVIEW HWY  EXIT',  frac: true },
        { mp: 0.91, name: 'EAST 12TH AVENUE',      frac: true },
        { mp: 0.96, name: 'MAIN STREET',           frac: true },
        { mp: 0.99, name: 'VGH  OAK STREET',       frac: true }
      ],
      forks: []
    },
    /* RE-DESCRIBED 2026-09-17 from the built centrelines. The "BC 1" extract
     * ends where the Trans-Canada's ways are tagged "TCH 1", so both of these
     * corridors leave Highway 1 at exit 73 (264 Street) and run the Fraser
     * Highway through Aldergrove and Langley, 176 Street, the South Fraser
     * Perimeter Road along the river, Hwy 17A, Hwy 99, the George Massey
     * Tunnel and the Oak Street Bridge. That is a real and reasonable route
     * to VGH; the Port Mann / Coquitlam / Burnaby / Cassiar names that stood
     * here described a road these tracks never drove. The true Trans-Canada
     * (Port Mann, Burnaby, 1st Avenue) is a separate corridor still to build.
     * Fractions are projected from the way sequence of each track. */
    fraser_vgh: {
      id: 'fraser_vgh',
      name: 'FRASER HIGHWAY / SFPR  TO VGH',
      reverseName: 'FRASER HIGHWAY EAST  TO ABBOTSFORD',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.08, name: 'ABBOTSFORD',        frac: true },
        { mp: 0.194, name: 'EXIT 73  264 STREET', frac: true },
        { mp: 0.235, name: 'ALDERGROVE',       frac: true },
        { mp: 0.32, name: 'FRASER HIGHWAY',    frac: true },
        { mp: 0.38, name: 'LANGLEY',           frac: true },
        { mp: 0.409, name: 'CLOVERDALE  176 ST', frac: true },
        { mp: 0.457, name: 'PORT KELLS  SFPR', frac: true },
        { mp: 0.56, name: 'NORTH DELTA',       frac: true },
        { mp: 0.70, name: 'TILBURY',           frac: true },
        { mp: 0.778, name: 'HIGHWAY 17A',      frac: true },
        { mp: 0.832, name: 'HIGHWAY 99',       frac: true },
        { mp: 0.847, name: 'MASSEY TUNNEL',    frac: true },
        { mp: 0.877, name: 'RICHMOND',         frac: true },
        { mp: 0.928, name: 'OAK ST BRIDGE',    frac: true },
        { mp: 0.98, name: 'VGH  12TH AND OAK', frac: true }
      ],
      fork: null
    },
    lynden_vgh: {
      id: 'lynden_vgh',
      name: 'LYNDEN-ALDERGROVE  BC-13',
      reverseName: 'BC-13 SOUTH  TO THE LYNDEN CROSSING',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.10, name: 'GUIDE MERIDIAN',    frac: true },
        { mp: 0.209, name: 'ALDERGROVE CROSSING', frac: true },
        { mp: 0.263, name: 'FRASER HIGHWAY',   frac: true },
        { mp: 0.38, name: 'LANGLEY',           frac: true },
        { mp: 0.431, name: 'CLOVERDALE  176 ST', frac: true },
        { mp: 0.477, name: 'PORT KELLS  SFPR', frac: true },
        { mp: 0.58, name: 'NORTH DELTA',       frac: true },
        { mp: 0.71, name: 'TILBURY',           frac: true },
        { mp: 0.786, name: 'HIGHWAY 17A',      frac: true },
        { mp: 0.838, name: 'HIGHWAY 99',       frac: true },
        { mp: 0.852, name: 'MASSEY TUNNEL',    frac: true },
        { mp: 0.878, name: 'RICHMOND',         frac: true },
        { mp: 0.931, name: 'OAK ST BRIDGE',    frac: true },
        { mp: 0.98, name: 'VGH  12TH AND OAK', frac: true }
      ],
      fork: null
    },
    /* THE NORTHERN ROUTES.
     *
     * Skeletal by design: these borrow surveyed geometry from SR-9 and SR-20
     * (see TRACK_ALIAS in track.js) so that the CHOICE exists and is drivable
     * now, before the scenery for them exists. Douglas asked for exactly that
     * -- "make sure ... they CAN run that way if going to VGH ... even if it's
     * boring."
     *
     * The places are real and in the right order, and so are the two border
     * crossings they lead to. Sumas is open 24 hours; Lynden-Aldergrove is
     * not, which is a genuine reason a dispatcher might send you one way
     * rather than the other. */
    everson_north: {
      id: 'everson_north',
      name: 'SR-9 NORTH  EVERSON',
      reverseName: 'SR-9 SOUTH  DEMING',
      dest: 'THE BORDER',
      checkpoints: [
        { mp: 0.12, name: 'NUGENTS CORNER', frac: true },
        { mp: 0.30, name: 'NOOKSACK RIVER', frac: true },
        { mp: 0.48, name: 'EVERSON',        frac: true },
        { mp: 0.66, name: 'NOOKSACK CITY',  frac: true },
        { mp: 0.84, name: 'POLE ROAD',      frac: true }
      ],
      /* the second real decision: north to Sumas, or west across the dairy
       * flats to the Lynden crossing */
      /* THREE DECISIONS ON ONE ROAD, which is what the fork array was rebuilt
       * for. Every one of them is a real intersection you can stand at.
       * `right: null` means carry straight on up SR-9 -- a genuine choice, and
       * the default if the player does nothing. */
      forks: [
        /* Back south to 542 / the mountain or the valley proper */
        { mp: 0.10, left: 'baker_stjoe', right: 'nooksack_sr9', frac: true,
          turn: 'S',
          prompt: "NUGENT'S / 542 - CHOOSE",
          leftLabel: 'SR-542  MOUNT BAKER HWY',
          rightLabel: 'SR-9 SOUTH  DEMING' },
        /* AXTON ROAD, west across the flats to I-5 at Ferndale. */
        { mp: 0.52, left: 'axton_west', right: null, frac: true, turn: 'W',
          prompt: 'AXTON ROAD - CHOOSE',
          leftLabel: 'AXTON ROAD WEST  I-5', rightLabel: 'SR-9 NORTH' },
        /* SR-546 west to the Lynden crossing. */
        { mp: 0.72, left: 'lynden_west', right: null, frac: true, turn: 'W',
          prompt: 'SR-546 JUNCTION - CHOOSE',
          leftLabel: 'SR-546 WEST  LYNDEN', rightLabel: 'SR-9 NORTH' },
        /* POLE ROAD: the last chance to go west, or carry on to Sumas. */
        { mp: 0.86, left: 'polerd_west', right: 'sumas_north', frac: true,
          turn: 'W', leftTurn: 'W', rightTurn: 'N',
          prompt: 'POLE ROAD - CHOOSE YOUR CROSSING',
          leftLabel: 'POLE RD WEST  I-5 EXIT 266',
          rightLabel: 'SR-9 NORTH  SUMAS' }
      ]
    },
    sumas_north: {
      id: 'sumas_north',
      name: 'SR-9 NORTH  SUMAS',
      reverseName: 'SR-9 SOUTH  FROM SUMAS',
      dest: 'SUMAS CROSSING',
      checkpoints: [
        { mp: 0.18, name: 'CLEARBROOK',   frac: true },
        { mp: 0.42, name: 'SR-547 JCT',   frac: true },
        { mp: 0.66, name: 'SUMAS',        frac: true },
        { mp: 0.90, name: 'THE CROSSING', frac: true }
      ],
      forks: [
        { mp: 0.12, left: 'everson_north', right: 'kendall_sr547', frac: true,
          turn: 'S',
          prompt: 'SOUTH FROM SUMAS - CHOOSE',
          leftLabel: 'SR-9 SOUTH  EVERSON',
          rightLabel: 'SR-547  KENDALL' }
      ]
    },
    lynden_west: {
      id: 'lynden_west',
      name: 'SR-546 WEST  LYNDEN',
      dest: 'LYNDEN CROSSING',
      checkpoints: [
        { mp: 0.16, name: 'POLE ROAD',      frac: true },
        { mp: 0.38, name: 'SR-539 GUIDE',   frac: true },
        { mp: 0.60, name: 'LYNDEN',         frac: true },
        { mp: 0.84, name: 'BADGER ROAD',    frac: true },
        { mp: 0.94, name: 'THE CROSSING',   frac: true }
      ],
      forks: [
        { mp: 0.10, left: 'everson_north', right: null, frac: true, turn: 'E',
          prompt: 'BACK TO SR-9 - CHOOSE',
          leftLabel: 'SR-9  EVERSON',
          rightLabel: 'SR-546 WEST  LYNDEN' },
        /* Guide Meridian is the real N–S on the flats (travel order). */
        { mp: 0.40, left: 'guide_sr539', right: null, frac: true, turn: 'N',
          prompt: 'GUIDE MERIDIAN - CHOOSE',
          leftLabel: 'SR-539  GUIDE',
          rightLabel: 'SR-546  CONTINUE' }
      ]
    },
    /* THE FERNDALE CONNECTORS.
     *
     * Douglas: "give me the axton road options west to I-5 Exit 263 and 266
     * (really both the ferndale axton thing) and pole road west to exit 266
     * where they can come west in that system to I-5 then go peace arch up to
     * VGH thru massey."
     *
     * Both run west across dead-flat dairy country to the freeway, and both
     * end at the same decision: the on-ramp. North is Canada, south is
     * Seattle, and that is the most consequential fork in the whole game
     * because the two answers are ninety miles apart. */
    axton_west: {
      id: 'axton_west',
      name: 'AXTON ROAD WEST',
      dest: 'I-5  FERNDALE',
      checkpoints: [
        { mp: 0.16, name: 'SR-539 GUIDE',  frac: true },
        { mp: 0.38, name: 'AXTON ROAD',    frac: true },
        { mp: 0.60, name: 'NORTHWEST DR',  frac: true },
        { mp: 0.80, name: 'FERNDALE',      frac: true },
        { mp: 0.93, name: 'I-5 EXIT 263',  frac: true }
      ],
      forks: [
        { mp: 0.12, left: 'everson_north', right: null, frac: true, turn: 'E',
          prompt: 'BACK EAST - CHOOSE',
          leftLabel: 'SR-9  EVERSON',
          rightLabel: 'AXTON ROAD WEST' },
        { mp: 0.90, left: 'i5_north_peacearch', right: 'harborview_i5',
          frac: true,
          prompt: 'THE ON-RAMP - NORTH OR SOUTH',
          leftLabel: 'I-5 NORTH  CANADA',
          rightLabel: 'I-5 SOUTH  SEATTLE' }
      ]
    },
    polerd_west: {
      id: 'polerd_west',
      name: 'POLE ROAD WEST',
      dest: 'I-5  BIRCH BAY',
      checkpoints: [
        { mp: 0.18, name: 'POLE ROAD',       frac: true },
        { mp: 0.40, name: 'SR-539 GUIDE',    frac: true },
        { mp: 0.62, name: 'BIRCH BAY-LYNDEN', frac: true },
        { mp: 0.86, name: 'CUSTER',          frac: true },
        { mp: 0.94, name: 'I-5 EXIT 266',    frac: true }
      ],
      forks: [
        { mp: 0.12, left: 'everson_north', right: null, frac: true, turn: 'E',
          prompt: 'BACK EAST - CHOOSE',
          leftLabel: 'SR-9  EVERSON',
          rightLabel: 'POLE ROAD WEST' },
        { mp: 0.40, left: 'guide_sr539', right: null, frac: true, turn: 'N',
          prompt: 'THE GUIDE - CHOOSE',
          /* Dir on Guide is care-oriented (St Joe → south); O holds away. */
          leftLabel: 'SR-539  GUIDE MERIDIAN',
          rightLabel: 'POLE ROAD WEST' },
        { mp: 0.91, left: 'i5_north_peacearch', right: 'harborview_i5',
          frac: true,
          prompt: 'THE ON-RAMP - NORTH OR SOUTH',
          leftLabel: 'I-5 NORTH  CANADA',
          rightLabel: 'I-5 SOUTH  SEATTLE' }
      ]
    },
    /* GUIDE MERIDIAN — real surveyed SR-539, Cordata belt north to the line.
     * Douglas asked for it by name; stage_places carry Viking / Park Bowl /
     * Walmart-cluster / WinCo era fabric. */
    guide_sr539: {
      id: 'guide_sr539',
      name: 'GUIDE MERIDIAN',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.06, name: 'CORDATA',        frac: true },
        { mp: 0.18, name: 'BIG BOX BELT',   frac: true },
        { mp: 0.40, name: 'DAIRY FLATS',    frac: true },
        { mp: 0.72, name: 'LYNDEN',         frac: true },
        { mp: 0.94, name: 'BORDER APPROACH', frac: true }
      ],
      forks: [
        { mp: 0.08, left: 'baker_stjoe', right: 'harborview_i5', frac: true,
          prompt: 'BACK TO BELLINGHAM - CHOOSE',
          leftLabel: 'SR-542 EAST  GLACIER',
          rightLabel: 'I-5 SOUTH  SEATTLE' },
        { mp: 0.35, left: 'hemmi_rd', right: 'polerd_west', frac: true, turn: 'E',
          prompt: 'HEMMI / POLE - CHOOSE',
          leftLabel: 'HEMMI RD  EAST',
          rightLabel: 'SR-544 WEST  CUSTER' },
        { mp: 0.70, left: 'lynden_west', right: null, frac: true, turn: 'W',
          prompt: 'LYNDEN CROSSING - CHOOSE',
          leftLabel: 'SR-546 WEST  BORDER',
          rightLabel: 'GUIDE NORTH' }
      ]
    },
    /* I-5 NORTHBOUND TO THE LINE. A genuine divided freeway, and it borrows
     * the Harborview track, which IS Interstate 5 -- so it arrives already
     * carrying the six-lane cross-section, the median, the opposing
     * carriageway, the AASHTO smoothing and the federal shield. */
    i5_north_peacearch: {
      id: 'i5_north_peacearch',
      name: 'INTERSTATE 5 NORTH',
      reverseName: 'INTERSTATE 5 SOUTH',
      dest: 'PEACE ARCH  CANADA',
      checkpoints: [
        { mp: 0.12, name: 'FERNDALE',       frac: true },
        { mp: 0.28, name: 'GRANDVIEW RD',   frac: true },
        { mp: 0.42, name: 'PORTAL WAY',     frac: true },
        { mp: 0.56, name: 'BIRCH BAY',      frac: true },
        { mp: 0.70, name: 'CUSTER',         frac: true },
        { mp: 0.84, name: 'BLAINE',         frac: true },
        { mp: 0.95, name: 'PEACE ARCH',     frac: true }
      ],
      /* Northbound I-5: back to Bellingham/542, county connectors, or into BC */
      forks: [
        { mp: 0.10, left: 'baker_stjoe', right: 'harborview_i5', frac: true,
          leftTurn: 'E', rightTurn: 'S',
          prompt: 'BELLINGHAM / I-5 - CHOOSE',
          leftLabel: 'SR-542 EAST  GLACIER',
          rightLabel: 'I-5 SOUTH  SEATTLE' },
        { mp: 0.30, left: 'axton_west', right: 'polerd_west', frac: true,
          prompt: 'COUNTY ROADS - CHOOSE',
          leftLabel: 'AXTON RD EAST',
          rightLabel: 'POLE RD EAST' },
        { mp: 0.92, left: 'peacearch_vgh', right: null, frac: true, turn: 'N',
          prompt: 'PEACE ARCH - CHOOSE',
          leftLabel: 'BC-99 NORTH  VGH',
          rightLabel: 'I-5  HOLD AT THE LINE' }
      ]
    },
    sumas_abbotsford: {
      id: 'sumas_abbotsford',
      name: 'SUMAS CROSSING  BC-11',
      dest: 'ABBOTSFORD REGIONAL',
      checkpoints: [
        { mp: 0.14, name: 'SUMAS CROSSING', frac: true },
        { mp: 0.34, name: 'VYE ROAD',       frac: true },
        { mp: 0.56, name: 'HIGHWAY 1',      frac: true },
        { mp: 0.78, name: 'ABBOTSFORD',     frac: true },
        { mp: 0.94, name: 'MARSHALL ROAD',  frac: true }
      ],
      forks: [
        { mp: 0.12, left: 'sumas_north', right: 'fraser_vgh', frac: true,
          leftTurn: 'S', rightTurn: 'E',
          prompt: 'CROSSING / HWY 1 - CHOOSE',
          leftLabel: 'SUMAS  BACK TO US',
          rightLabel: 'HWY 1 WEST  VANCOUVER' }
      ]
    }
  };

  /* ---- STAGE ENTRY ANCHORS -----------------------------------------------
   *
   * CRITICAL (v5.58): requestStage() used to ignore the junction entirely and
   * dump the rig at 2% or 97% of the NEW track in the old travel direction.
   * Southbound SR-9 past Rutsatz (Van Zandt) + a steer-edge "fork" therefore
   * teleported the player to the Mount Baker ski area westbound on 542 —
   * because dir>0 maps to the high-MP (mountain) end of baker_stjoe.
   *
   * Every real road connection has a real place to land. Keys are
   * `fromStage>toStage`. Values resolve on the DESTINATION track:
   *   mp / frac / metres — where to put the rig
   *   dir — travel on the new road (+1 = increasing metres)
   *   clear — metres past the pin so the reverse fork does not re-fire
   */
  var STAGE_ENTRY = {
    /* Deming / Nugent — fracs from lat/lon nearest on both files */
    'nooksack_sr9>baker_stjoe':   { mp: 14.56, dir: 1, clear: 160 },
    'baker_stjoe>nooksack_sr9':   { frac: 0.029, dir: 1, clear: 160 },
    'nooksack_sr9>everson_north': { frac: 0.03, dir: 1, clear: 140 },
    'everson_north>nooksack_sr9': { frac: 0.03, dir: -1, clear: 140 },
    /* Nugent’s — nearest lat/lon on SR-9 north file is frac ~0.001 (was 0.02). */
    'everson_north>baker_stjoe':  { mp: 9.98, dir: 1, clear: 180 },
    'baker_stjoe>everson_north':  { frac: 0.001, dir: 1, clear: 180 },
    /* Kendall / 547 — co-located ~70 m */
    'baker_stjoe>kendall_sr547':  { frac: 0.01, dir: 1, clear: 120 },
    'kendall_sr547>baker_stjoe':  { mp: 22.88, dir: 1, clear: 120 },
    'kendall_sr547>sumas_north':  { frac: 0.88, dir: 1, clear: 160 },
    'sumas_north>kendall_sr547':  { frac: 0.92, dir: -1, clear: 160 },
    'kendall_sr547>sumas_abbotsford': { frac: 0.08, dir: 1, clear: 160 },
    'sumas_abbotsford>kendall_sr547': { frac: 0.90, dir: -1, clear: 160 },
    /* County spurs back to 542 */
    'southpass_rd>baker_stjoe':   { mp: 27.0, dir: 1, clear: 160 },
    'baker_stjoe>southpass_rd':   { frac: 0.08, dir: 1, clear: 140 },
    'silverlake_rd>baker_stjoe':  { mp: 26.5, dir: 1, clear: 160 },
    'baker_stjoe>silverlake_rd':  { frac: 0.08, dir: 1, clear: 140 },
    /* Hannegan Pass Rd / Church Mountain — high FS spurs.
     * Land ON FR-32 at the 542 end (low frac); return to 542 at WSDOT MP 46.5. */
    'baker_stjoe>hannegan_rd':    { frac: 0.04, dir: 1, clear: 200 },
    'hannegan_rd>baker_stjoe':    { mp: 46.5, dir: 1, clear: 200 },
    'baker_stjoe>church_mtn_rd':  { frac: 0.06, dir: 1, clear: 140 },
    'church_mtn_rd>baker_stjoe':  { mp: 38.8, dir: 1, clear: 160 },
    /* Bellingham-east county net — short detours (WSDOT MPs on 542) */
    /* County spur STAGE_ENTRY — WSDOT MPs on 542; track ends re-surveyed. */
    'baker_stjoe>smith_rd':       { frac: 0.04, dir: 1, clear: 140 },
    'smith_rd>baker_stjoe':       { mp: 8.86, dir: 1, clear: 160 },
    'baker_stjoe>kelly_rd':       { frac: 0.04, dir: 1, clear: 140 },
    'kelly_rd>baker_stjoe':       { mp: 7.48, dir: 1, clear: 160 },
    'baker_stjoe>noon_rd':        { frac: 0.95, dir: -1, clear: 140 },
    'noon_rd>baker_stjoe':        { mp: 3.80, dir: 1, clear: 160 },
    'baker_stjoe>vanwyck_rd':     { frac: 0.04, dir: 1, clear: 140 },
    'vanwyck_rd>baker_stjoe':     { mp: 3.90, dir: 1, clear: 160 },
    'baker_stjoe>dewey_rd':       { frac: 0.04, dir: 1, clear: 140 },
    'dewey_rd>baker_stjoe':       { mp: 2.10, dir: 1, clear: 160 },
    /* Hemmi never meets 542 — only Guide Meridian (survey f≈0.35). */
    'hemmi_rd>guide_sr539':       { frac: 0.35, dir: 1, clear: 140 },
    'guide_sr539>hemmi_rd':       { frac: 0.94, dir: -1, clear: 140 },
    /* Smith × Guide (west Smith / Meridian band) — flood-grid handoff */
    'smith_rd>guide_sr539':       { frac: 0.55, dir: -1, clear: 140 },
    'guide_sr539>smith_rd':       { frac: 0.88, dir: 1, clear: 140 },
    'smith_rd>noon_rd':           { frac: 0.08, dir: 1, clear: 120 },
    'noon_rd>smith_rd':           { frac: 0.45, dir: 1, clear: 120 },
    'smith_rd>kline_rd':          { frac: 0.15, dir: 1, clear: 120 },
    'kline_rd>smith_rd':          { frac: 0.85, dir: 1, clear: 120 },
    'kelly_rd>kline_rd':          { frac: 0.15, dir: 1, clear: 120 },
    'kline_rd>kelly_rd':          { frac: 0.55, dir: 1, clear: 120 },
    /* Dewey track is 542→north; north end meets Van Wyck fringe. */
    'dewey_rd>vanwyck_rd':        { frac: 0.55, dir: 1, clear: 120 },
    'vanwyck_rd>dewey_rd':        { frac: 0.92, dir: -1, clear: 120 },
    'smith_rd>i5_north_peacearch': { frac: 0.40, dir: 1, clear: 160 },
    'smith_rd>harborview_i5':     { frac: 0.08, dir: 1, clear: 160 },
    'kelly_rd>i5_north_peacearch': { frac: 0.38, dir: 1, clear: 160 },
    'kelly_rd>harborview_i5':     { frac: 0.08, dir: 1, clear: 160 },
    'i5_north_peacearch>smith_rd': { frac: 0.92, dir: -1, clear: 140 },
    'harborview_i5>smith_rd':     { frac: 0.92, dir: -1, clear: 140 },
    'i5_north_peacearch>kelly_rd': { frac: 0.92, dir: -1, clear: 140 },
    'harborview_i5>kelly_rd':     { frac: 0.92, dir: -1, clear: 140 },
    /* SR-9 south ↔ SR-20 at Sedro — track ends meet (Δ ~3 m). NOT frac 0.14
     * on both files (that was 35 km apart after the Whidbey extension). */
    'nooksack_sr9>skagit_sr20':   { frac: 0.001, dir: 1, clear: 140 },
    'skagit_sr20>nooksack_sr9':   { frac: 0.998, dir: -1, clear: 140 },
    /* I-5 × 542 — nearest polylines meet at baker ~frac 0.988 / I-5 ~0.003 */
    'harborview_i5>baker_stjoe':  { frac: 0.988, dir: -1, clear: 200 },
    'baker_stjoe>harborview_i5':  { frac: 0.003, dir: 1, clear: 200 },
    'harborview_i5>i5_north_peacearch': { frac: 0.002, dir: 1, clear: 200 },
    'i5_north_peacearch>harborview_i5': { frac: 0.002, dir: 1, clear: 200 },
    /* Cook Rd / Burlington band — nearest Δ ~2 m (skagit 0.185 ↔ I-5 0.278) */
    'harborview_i5>skagit_sr20':  { frac: 0.185, dir: 1, clear: 160 },
    'skagit_sr20>harborview_i5':  { frac: 0.278, dir: 1, clear: 160 },
    'harborview_i5>axton_west':   { frac: 0.08, dir: 1, clear: 140 },
    'harborview_i5>polerd_west':  { frac: 0.08, dir: 1, clear: 140 },
    'axton_west>harborview_i5':   { frac: 0.12, dir: 1, clear: 160 },
    'polerd_west>harborview_i5':  { frac: 0.12, dir: 1, clear: 160 },
    'axton_west>baker_stjoe':     { mp: 3.5, dir: 1, clear: 160 },
    'polerd_west>baker_stjoe':    { mp: 3.5, dir: 1, clear: 160 },
    'baker_stjoe>axton_west':     { frac: 0.08, dir: 1, clear: 140 },
    'baker_stjoe>polerd_west':    { frac: 0.08, dir: 1, clear: 140 },
    /* Guide / dairy */
    'guide_sr539>baker_stjoe':    { mp: 0.4, dir: 1, clear: 160 },
    'baker_stjoe>guide_sr539':    { frac: 0.08, dir: 1, clear: 140 },
    'guide_sr539>polerd_west':    { frac: 0.90, dir: 1, clear: 140 },
    'polerd_west>guide_sr539':    { frac: 0.40, dir: 1, clear: 140 },
    /* Peace Arch (real): on peacearch_vgh ~f=0.438 (not Bellingham start or
     * VGH end). On track_i5_north_peacearch ~f=0.99 (not harborview_i5!). */
    'i5_north_peacearch>peacearch_vgh': { frac: 0.438, dir: 1, clear: 150 },
    'peacearch_vgh>i5_north_peacearch': { frac: 0.97, dir: -1, clear: 150 },
    'peacearch_vgh>point_roberts_vgh':  { frac: 0.45, dir: 1, clear: 180 },
    'point_roberts_vgh>peacearch_vgh':  { frac: 0.45, dir: 1, clear: 180 },
    'sumas_north>sumas_abbotsford':     { frac: 0.08, dir: 1, clear: 180 },
    'sumas_abbotsford>sumas_north':     { frac: 0.88, dir: -1, clear: 180 },
    'sumas_abbotsford>fraser_vgh':      { frac: 0.12, dir: 1, clear: 180 },
    'fraser_vgh>sumas_abbotsford':      { frac: 0.10, dir: 1, clear: 180 },
    'fraser_vgh>lynden_vgh':            { frac: 0.12, dir: 1, clear: 160 },
    'lynden_vgh>fraser_vgh':            { frac: 0.12, dir: 1, clear: 160 },
    'lynden_vgh>lynden_west':           { frac: 0.90, dir: -1, clear: 160 },
    'lynden_west>lynden_vgh':           { frac: 0.12, dir: 1, clear: 160 },
    'everson_north>sumas_north':        { frac: 0.12, dir: 1, clear: 160 },
    'sumas_north>everson_north':        { frac: 0.88, dir: -1, clear: 160 },
    'everson_north>lynden_west':        { frac: 0.10, dir: 1, clear: 140 },
    'everson_north>axton_west':         { frac: 0.10, dir: 1, clear: 140 },
    'everson_north>polerd_west':        { frac: 0.10, dir: 1, clear: 140 },
    'lynden_west>everson_north':        { frac: 0.70, dir: 1, clear: 140 },
    'axton_west>everson_north':         { frac: 0.55, dir: 1, clear: 140 },
    'polerd_west>everson_north':        { frac: 0.80, dir: 1, clear: 140 },
    /* Ferndale / Axton band on true northbound I-5 (~f=0.365) */
    'i5_north_peacearch>axton_west':    { frac: 0.10, dir: 1, clear: 140 },
    'i5_north_peacearch>polerd_west':   { frac: 0.12, dir: 1, clear: 140 },
    'axton_west>i5_north_peacearch':    { frac: 0.365, dir: 1, clear: 160 },
    'polerd_west>i5_north_peacearch':   { frac: 0.40, dir: 1, clear: 160 },
    /* 542 ↔ I-5 north — Bellingham start of northbound file (Δ ~400 m) */
    'baker_stjoe>i5_north_peacearch':   { frac: 0.0, dir: 1, clear: 200 },
    'i5_north_peacearch>baker_stjoe':   { frac: 0.988, dir: -1, clear: 200 },
    'guide_sr539>harborview_i5':        { frac: 0.05, dir: 1, clear: 200 },
    'harborview_i5>guide_sr539':        { frac: 0.10, dir: 1, clear: 160 },
    'guide_sr539>lynden_west':          { frac: 0.55, dir: 1, clear: 160 },
    'lynden_west>guide_sr539':          { frac: 0.40, dir: 1, clear: 160 },
    'fraser_vgh>sumas_abbotsford':      { frac: 0.20, dir: -1, clear: 180 },
    'fraser_vgh>lynden_vgh':            { frac: 0.15, dir: 1, clear: 160 },
    'lynden_vgh>fraser_vgh':            { frac: 0.15, dir: 1, clear: 160 },
    'lynden_vgh>lynden_west':           { frac: 0.92, dir: -1, clear: 160 },
    'sumas_abbotsford>lynden_vgh':      { frac: 0.12, dir: 1, clear: 160 },
    /* Chuckanut SR-11 ↔ Lakeway Exit 253 / Woburn→542 / Bow Exit 231 (2026-08).
     * Lakeway diamond nearest: chuckanut ~0.943 ↔ I-5 ~0.023 (Δ ~6 m).
     * Exit 231 Bow uses fork leftEntry {frac:0.04, dir:+1} on chuckanut.
     * Woburn→542 skips ~2.7 km residential connector (honest jam hop). */
    /* Chuckanut + Burlington Blvd (south stub suture; Bow→Lakeway kept). */
    'chuckanut_sr11>harborview_i5':     { frac: 0.023, dir: 1, clear: 180 },
    'harborview_i5>chuckanut_sr11':     { frac: 0.96, dir: -1, clear: 180 },
    'chuckanut_sr11>baker_stjoe':       { mp: 0.93, dir: -1, clear: 200 },
    'baker_stjoe>chuckanut_sr11':       { frac: 0.96, dir: -1, clear: 200 },
    'chuckanut_sr11>skagit_sr20':       { frac: 0.165, dir: 1, clear: 160 },
    'skagit_sr20>chuckanut_sr11':       { frac: 0.02, dir: 1, clear: 160 },
    /* Lake Padden / Whatcom / Alabama → Britton (WSDOT MP 2.79, east of Chance) */
    'whatcom_lakes>baker_stjoe':        { mp: 2.79, dir: -1, clear: 180 },
    /* Britton face on whatcom_lakes is the high-s end (~0.97); single pin. */
    'baker_stjoe>whatcom_lakes':        { frac: 0.97, dir: -1, clear: 180 }
  };

  /** Pin metres on `track` for a STAGE_ENTRY value, or null. */
  function entryPinMetres(e, track) {
    if (!e || !track) return null;
    if (e.metres != null && isFinite(e.metres)) return e.metres;
    if (e.frac != null && isFinite(e.frac)) return track.length * e.frac;
    if (e.mp != null && isFinite(e.mp) && track.metresAtMilepost) {
      var m = track.metresAtMilepost(e.mp);
      if (isFinite(m)) return m;
    }
    return null;
  }

  /**
   * Stages that host `careDest` (finish there or named campus on HELI_PAD /
   * HOSPITALS). Used to BFS the road graph for "which way is the house?"
   */
  function stagesHostingCare(dest) {
    var out = {}, id, i, pads, h;
    if (!dest) return out;
    if (global.AidCity && global.AidCity.HOSPITALS &&
        global.AidCity.HOSPITALS[dest] &&
        global.AidCity.HOSPITALS[dest].stage) {
      out[global.AidCity.HOSPITALS[dest].stage] = 1;
    }
    // A stage's dest is a signposted onward destination, not proof that its
    // pavement reaches that hospital (Guide -> VGH and SR-9 -> United General
    // are examples). Physical campuses come from explicit hosts/pads below.
    for (id in HELI_PAD) {
      pads = HELI_PAD[id];
      if (!pads) continue;
      for (i = 0; i < pads.length; i++) {
        if (pads[i].name === dest) out[id] = 1;
      }
    }
    /* St Joe is always on baker even if stage dest label differs */
    if (dest === 'PEACEHEALTH ST JOSEPH') out.baker_stjoe = 1;
    if (dest === 'HARBORVIEW MEDICAL CENTER') out.harborview_i5 = 1;
    if (dest === 'VANCOUVER GENERAL') {
      out.peacearch_vgh = 1; out.fraser_vgh = 1; out.lynden_vgh = 1;
      out.point_roberts_vgh = 1; out.whistler_vgh = 1;
      out.transcanada_vgh = 1;   /* the true Trans-Canada, 2026-09-18 */
      /* hwy1_northshore is a FEEDER: its dest signposts VGH but the campus
       * is reached by whistler_vgh from Taylor Way (care exit), 2026-09-18 */
    }
    if (dest === 'SQUAMISH GENERAL' || dest === 'WHISTLER VILLAGE PATROL') out.whistler_vgh = 1;
    if (dest === 'UNITED GENERAL') out.skagit_sr20 = 1;
    if (dest === 'ABBOTSFORD REGIONAL') out.sumas_abbotsford = 1;
    /* 2026-09-18: hosted on kincaid_st (the real last mile) AND still on
     * harborview_i5 at MP 226 (the earlier freeway finish is kept) */
    if (dest === 'SKAGIT VALLEY HOSPITAL') { out.harborview_i5 = 1; out.kincaid_st = 1; }
    if (dest === 'NAS WHIDBEY') out.skagit_sr20 = 1;
    if (dest === 'POINT ROBERTS STATION' || dest === 'POINT ROBERTS L.Z.') out.point_roberts_vgh = 1;
    return out;
  }

  /**
   * Hop distance along actual selectable road choices. Entry metadata is
   * placement data, not permission to invent a road or its reverse link.
   * Walk incoming edges from care so every suggested next step is playable.
   */
  function careHopDistances(dest) {
    return roadHopDistances(stagesHostingCare(dest));
  }

  function roadHopDistances(hosts) {
    var adj = {}, k, a, b, q = [], dist = {}, i, cur, nbs, j, nb;
    for (a in STAGES) {
      var stage = STAGES[a];
      var forks = stage.forks || (stage.fork ? [stage.fork] : []);
      for (var fi = 0; fi < forks.length; fi++) {
        var targets = [forks[fi].left, forks[fi].right];
        for (var side = 0; side < targets.length; side++) {
          b = targets[side];
          if (!b || b === a || !STAGES[b]) continue;
          if (!adj[b]) adj[b] = [];
          if (adj[b].indexOf(a) < 0) adj[b].push(a);
        }
      }
    }
    for (k in hosts) {
      if (!hosts[k]) continue;
      dist[k] = 0;
      q.push(k);
    }
    i = 0;
    while (i < q.length) {
      cur = q[i++];
      nbs = adj[cur] || [];
      for (j = 0; j < nbs.length; j++) {
        nb = nbs[j];
        if (dist[nb] != null) continue;
        dist[nb] = dist[cur] + 1;
        q.push(nb);
      }
    }
    return dist;
  }

  /* The next road is chosen at a fork on THIS road. A reciprocal landing
   * can be elsewhere, missing, or in an entirely different milepost scale. */
  function careRouteExit(stageId, track, metres, dest) {
    var physical = physicalRouteExit(stageId, track, metres, stagesHostingCare(dest));
    if (physical) return physical;
    return routeExit(stageId, track, metres, careHopDistances(dest));
  }

  function stageRouteExit(stageId, track, metres, targetId) {
    var hosts = {}; hosts[targetId] = 1;
    var physical = physicalRouteExit(stageId, track, metres, hosts);
    if (physical) return physical;
    return routeExit(stageId, track, metres, roadHopDistances(hosts));
  }

  /* Route on junction STATIONS, not merely road names. Two roads may meet
   * twice or overlap, and crossing a 90-mile road is not a one-hop shortcut.
   * Edges along a road cost actual metres; crossing edges use the calibrated
   * shared node. Unrepaired components still use the legacy playable graph,
   * explicitly marked by the absence of physical:true in diagnostics.
   */
  var physicalRoutes = {};
  function physicalRouteExit(stageId, track, metres, hosts) {
    if (!track || hosts[stageId]) return null;
    var key = Object.keys(hosts).filter(function (id) { return hosts[id]; }).sort().join('|');
    var graph = physicalRoutes[key];
    if (!graph) {
      var nodes = [], groups = {}, edges = [], distance = [], next = [], visited = [];
      VERIFIED_JUNCTIONS.forEach(function (j) {
        var a = nodes.length, b = a + 1;
        nodes.push({ stage: j.a, metres: j.aM, node: j.node });
        nodes.push({ stage: j.b, metres: j.bM, node: j.node });
        // These are INCOMING edges: the search starts at the destination.
        // Reversing the search must not reverse a ramp's permitted travel.
        edges[a] = []; edges[b] = [];
        // A declared cost keeps a road change from being cheaper than staying
        // on the same pavement (alias corridors such as Guide/Meridian).
        if (j.aToB !== false) edges[b].push({ to: a, cost: j.cost || j.maxGapM || 1 });
        if (j.bToA !== false) edges[a].push({ to: b, cost: j.cost || j.maxGapM || 1 });
        (groups[j.a] || (groups[j.a] = [])).push(a);
        (groups[j.b] || (groups[j.b] = [])).push(b);
      });
      Object.keys(groups).forEach(function (id) {
        var list = groups[id];
        list.sort(function (a, b) { return nodes[a].metres - nodes[b].metres; });
        for (var i = 1; i < list.length; i++) {
          var a = list[i - 1], b = list[i], cost = nodes[b].metres - nodes[a].metres;
          var flow = STAGES[id] && STAGES[id].oneWay;
          if (flow !== 1) edges[a].push({ to: b, cost: cost });
          if (flow !== -1) edges[b].push({ to: a, cost: cost });
        }
      });
      nodes.forEach(function (n, i) { distance[i] = hosts[n.stage] ? 0 : Infinity; next[i] = -1; });
      for (var count = 0; count < nodes.length; count++) {
        var at = -1, best = Infinity;
        for (var i = 0; i < nodes.length; i++) {
          if (!visited[i] && distance[i] < best) { at = i; best = distance[i]; }
        }
        if (at < 0) break;
        visited[at] = true;
        edges[at].forEach(function (e) {
          var cost = best + e.cost;
          if (cost < distance[e.to]) { distance[e.to] = cost; next[e.to] = at; }
        });
      }
      graph = physicalRoutes[key] = { nodes: nodes, groups: groups, distance: distance, next: next };
    }
    var indices = graph.groups[stageId] || [], chosen = -1, score = Infinity;
    var flow = STAGES[stageId] && STAGES[stageId].oneWay;
    indices.forEach(function (i) {
      if (flow && (graph.nodes[i].metres - metres) * flow < -0.01) return;
      var value = Math.abs(graph.nodes[i].metres - metres) + graph.distance[i];
      if (value < score) { chosen = i; score = value; }
    });
    if (chosen < 0) return null;
    var cursor = chosen, hops = 0, crossing = null;
    for (var guard = 0; guard < graph.nodes.length && graph.next[cursor] >= 0; guard++) {
      var to = graph.next[cursor], a = graph.nodes[cursor], b = graph.nodes[to];
      if (a.stage !== b.stage) {
        hops++;
        if (!crossing) crossing = { from: a, to: b, toIndex: to };
      }
      cursor = to;
    }
    if (!crossing || crossing.from.stage !== stageId) return null;
    var arrivalDir = 0, onward = graph.next[crossing.toIndex];
    for (var ag = 0; onward >= 0 && ag < graph.nodes.length; ag++) {
      var onwardNode = graph.nodes[onward];
      if (onwardNode.stage !== crossing.to.stage) break;
      if (Math.abs(onwardNode.metres - crossing.to.metres) > 1) {
        arrivalDir = onwardNode.metres > crossing.to.metres ? 1 : -1;
        break;
      }
      onward = graph.next[onward];
    }
    var stage = STAGES[stageId], forks = stage.forks || (stage.fork ? [stage.fork] : []);
    for (var fi = 0; fi < forks.length; fi++) {
      var fork = forks[fi];
      if (fork.junctionNode !== crossing.from.node) continue;
      for (var si = 0; si < 2; si++) {
        var side = si ? 'right' : 'left', entry = fork[side + 'Entry'];
        if (fork[side] !== crossing.to.stage || !entry || entry.junctionNode !== crossing.to.node) continue;
        if (arrivalDir && fork.left === fork.right && entry.forceDir && entry.dir !== arrivalDir) continue;
        return { target: crossing.to.stage, metres: crossing.from.metres, arrivalDir: arrivalDir,
            hops: hops, distanceM: score, physical: true, forkIndex: fi, side: side,
            approachDir: fork.fromDir || 0, fork: fork };
      }
    }
    return null;
  }

  function routeExit(stageId, track, metres, hops) {
    var stage = STAGES[stageId];
    if (!stage || !track) return null;
    var forks = stage.forks || (stage.fork ? [stage.fork] : []);
    var best = null, bestScore = Infinity;
    for (var i = 0; i < forks.length; i++) {
      var fork = forks[i], pin = forkMetres(track, fork);
      if (!isFinite(pin) || pin < 0 || pin > track.length) continue;
      if (stage.oneWay && (pin - metres) * stage.oneWay < -0.01) continue;
      var targets = [fork.left, fork.right];
      for (var side = 0; side < targets.length; side++) {
        var to = targets[side], h = hops[to];
        if (!to || to === stageId || h == null ||
            (hops[stageId] != null && h >= hops[stageId])) continue;
        var score = h * 1e6 + Math.abs(pin - metres);
        if (score < bestScore) {
          bestScore = score;
          best = { target: to, metres: pin, hops: h + 1, forkIndex: i,
            side: side === 0 ? 'left' : 'right', fork: fork };
        }
      }
    }
    return best;
  }

  /**
   * Face the destination road TOWARD care (hospital / hall / LZ).
   *
   * Douglas: Pole Road → Guide wrongly sent north to Lynden when the run is
   * to St Joe — entry dir must prefer the house. Hold O to override and go
   * the nonsensical way (away from care).
   *
   * 1) Campus on this track → face the campus pin
   * 2) Else face an actual outgoing fork leading toward care
   * 3) Else keep table dir
   * 4) If careAway override → flip
   */
  function orientDirTowardCare(toId, toTrack, metres, tableDir, careAway) {
    var dest = G.careDest;
    if (!dest && G.mission) {
      dest = careDestination(G.mission, G.stage && G.stage.dest);
    }
    var dir = (tableDir === -1 || tableDir === 1) ? tableDir
            : (G.dir > 0 ? 1 : -1);
    if (!dest || !toTrack || !toId) {
      return careAway ? -dir : dir;
    }

    var campus = careCampusMetres(dest, toTrack);
    if (campus != null && isFinite(campus) && Math.abs(campus - metres) > 60) {
      dir = campus >= metres ? 1 : -1;
      return careAway ? -dir : dir;
    }

    var exit = careRouteExit(toId, toTrack, metres, dest);
    if (exit && Math.abs(exit.metres - metres) > 1) {
      dir = exit.metres > metres ? 1 : -1;
    }

    if (careAway) dir = -dir;
    return dir;
  }

  /* A fork arm is one destination, label AND destination-coordinate entry.
   * Reversing travel must move the complete arm, never just its label. */
  function resolveForkSides(fork, heading) {
    var bearing = typeof heading === 'number' && isFinite(heading) ? heading : null;
    if (bearing != null) heading = ['N', 'E', 'S', 'W'][Math.round((bearing + 360) % 360 / 90) % 4];
    var out = {
      left: fork.left, right: fork.right,
      leftLabel: fork.leftLabel, rightLabel: fork.rightLabel,
      leftEntry: fork.leftEntry || fork.entryLeft || null,
      rightEntry: fork.rightEntry || fork.entryRight || null
    };
    var rightOf = { N: 'E', E: 'S', S: 'W', W: 'N' };
    var leftOf = { N: 'W', E: 'N', S: 'E', W: 'S' };
    var single = (!fork.left) !== (!fork.right);
    var desiredSide = fork.turn && (rightOf[heading] === fork.turn ? 'right'
      : leftOf[heading] === fork.turn ? 'left' : null);
    if (single && bearing != null && isFinite(fork.departureBearing)) {
      var delta = (fork.departureBearing - bearing + 540) % 360 - 180;
      desiredSide = delta >= 0 ? 'right' : 'left';
    }
    var swap = single ? desiredSide && !fork[desiredSide]
      : fork.turn && rightOf[heading] === fork.turn;
    if (swap) {
      out.left = fork.right; out.right = fork.left;
      out.leftLabel = fork.rightLabel; out.rightLabel = fork.leftLabel;
      out.leftEntry = fork.rightEntry || fork.entryRight || null;
      out.rightEntry = fork.leftEntry || fork.entryLeft || null;
    }
    /* EAST and WEST onto the same named road are distinct player choices.
     * Automatic care guidance must not collapse both arms into one direction. */
    if (out.left && out.left === out.right) {
      ['leftEntry', 'rightEntry'].forEach(function (key) {
        var entry = out[key];
        if (entry && (entry.dir === 1 || entry.dir === -1)) {
          out[key] = Object.assign({}, entry, { forceDir: true });
        }
      });
    }
    return out;
  }

  /** Resolve where to land on `toTrack` when arriving from `fromId`. */
  function resolveStageEntry(fromId, toId, toTrack, entryOverride) {
    var e = null;
    var careAway = !!(G.junction && G.junction.careAway);
    if (entryOverride && typeof entryOverride === 'object') {
      if (entryOverride.careAway) careAway = true;
      /* Packed { entry, careAway } from requestStage / junction */
      if (entryOverride.entry && typeof entryOverride.entry === 'object') {
        e = entryOverride.entry;
      } else if (entryOverride.mp != null || entryOverride.frac != null ||
                 entryOverride.metres != null || entryOverride.dir != null) {
        e = entryOverride;
      }
    }
    if (!e && fromId && toId) e = STAGE_ENTRY[fromId + '>' + toId] || null;
    /* Symmetric fallback: if only the reverse link is tabled, land at that
     * pin and face the opposite way (you are arriving the other direction). */
    var mirrored = false;
    if (!e && fromId && toId && STAGE_ENTRY[toId + '>' + fromId]) {
      e = STAGE_ENTRY[toId + '>' + fromId];
      mirrored = true;
    }
    var metres = null;
    var dir = (G.dir > 0 ? 1 : -1);
    var clear = 160;
    if (e) {
      if (e.dir === 1 || e.dir === -1) dir = mirrored ? -e.dir : e.dir;
      if (e.clear != null && isFinite(e.clear)) clear = e.clear;
      if (e.metres != null && isFinite(e.metres)) metres = e.metres;
      else if (e.frac != null && isFinite(e.frac)) metres = toTrack.length * e.frac;
      else if (e.mp != null && isFinite(e.mp) && toTrack.metresAtMilepost) {
        metres = toTrack.metresAtMilepost(e.mp);
      }
    }
    /* Last resort: still better than random 2%/97% with inherited dir —
     * enter near the middle of the destination and face dir. */
    if (metres == null || !isFinite(metres)) {
      metres = toTrack.length * 0.5;
      console.warn('[FORK] no STAGE_ENTRY for ' + fromId + '>' + toId +
                   ' — landing mid-stage');
    }
    /* v6.52: point travel ON the new road toward care (unless O override).
     * Multi-leg forceDir keeps scripted entryDir (Hannegan climb, etc.). */
    var forceDir = !!(entryOverride && entryOverride.forceDir) ||
                   !!(e && e.forceDir);
    if (entryOverride && entryOverride.missionTransfer && G._pendingLeg && G._legTransfer) {
      var pending = G._pendingLeg, routeGoal;
      if (pending.stage === toId) routeGoal = legGoalMetres(pending, toTrack);
      else {
        var nextExit = stageRouteExit(toId, toTrack, metres, pending.stage);
        if (nextExit) routeGoal = nextExit.metres;
      }
      if (isFinite(routeGoal) && Math.abs(routeGoal - metres) > 1) {
        dir = routeGoal > metres ? 1 : -1;
        forceDir = true;
      }
    }
    if (entryOverride && entryOverride.choiceTransfer && G._choiceTransfer &&
        G._choiceTransfer.target !== toId) {
      var choiceExit = stageRouteExit(toId, toTrack, metres, G._choiceTransfer.target);
      if (choiceExit && Math.abs(choiceExit.metres - metres) > 1) {
        dir = choiceExit.metres > metres ? 1 : -1;
        forceDir = true;
        careAway = false;
      }
    }
    // A logical EAST/WEST choice may require intervening streets. Carry its
    // final heading, never its obsolete landing station, through that journey.
    if (entryOverride && entryOverride.choiceTransfer && G._choiceTransfer &&
        G._choiceTransfer.target === toId &&
        (G._choiceTransfer.finalDir === 1 || G._choiceTransfer.finalDir === -1) &&
        !(e && e.lockDir)) {
      dir = G._choiceTransfer.finalDir;
      forceDir = true;
    }
    if (!forceDir) {
      dir = orientDirTowardCare(toId, toTrack, metres, dir, careAway);
    } else if (careAway) {
      dir = -dir;
    }
    if (e && e.junctionNode) {
      /* A surveyed entry is the junction itself. Clearance is a prompt grace
       * distance to DRIVE, never permission to jump forty/eighty metres.
       * At a terminating spur there is only one physical departing arm;
       * neither a care order nor O may point the rig off that road end. */
      metres = Math.max(0, Math.min(toTrack.length, metres));
      if (metres < 40) dir = 1;
      else if (metres > toTrack.length - 40) dir = -1;
    } else {
      metres = Math.max(40, Math.min(toTrack.length - 80, metres + dir * clear));
    }
    // A choice may go away from care, but a ramp/merge still follows traffic.
    // Any necessary reverse happens at a later usable junction, never here.
    var flow = STAGES[toId] && STAGES[toId].oneWay;
    if (flow) dir = flow;
    else if (e && e.lockDir && (e.dir === 1 || e.dir === -1)) dir = e.dir;
    return { metres: metres, dir: dir, clear: clear, careAway: careAway };
  }

  /* ---- CIRCUITOUS INTEROP FORKS on stages that were dead ends ------------ */
  STAGES.fraser_vgh.forks = [
    { mp: 0.10, left: 'sumas_abbotsford', right: 'lynden_vgh', frac: true,
      leftTurn: 'E', rightTurn: 'E',
      prompt: 'FRASER VALLEY - CHOOSE',
      leftLabel: 'EAST  ABBOTSFORD / SUMAS',
      rightLabel: 'GUIDE / LYNDEN APPROACH' }
  ];
  STAGES.lynden_vgh.forks = [
    { mp: 0.10, left: 'lynden_west', right: 'fraser_vgh', frac: true,
      leftTurn: 'E', rightTurn: 'W',
      prompt: 'LYNDEN CORRIDOR - CHOOSE',
      leftLabel: 'BACK TO LYNDEN CROSSING',
      rightLabel: 'HWY 1  VANCOUVER' }
  ];
  STAGES.peacearch_vgh.forks = [
    { mp: 0.08, left: 'i5_north_peacearch', right: 'point_roberts_vgh',
      frac: true,
      prompt: 'BORDER - CHOOSE',
      leftLabel: 'I-5 SOUTH  US',
      rightLabel: 'POINT ROBERTS  EXCLAVE' }
  ];
  STAGES.point_roberts_vgh.forks = [
    { mp: 0.12, left: 'peacearch_vgh', right: null, frac: true, turn: 'N',
      prompt: 'LEAVE EXCLAVE - CHOOSE',
      leftLabel: 'TSAWWASSEN / BC-99',
      rightLabel: 'POINT ROBERTS  STAY' }
  ];
  /* Fill remaining one-way holes so every weird circuit can come home */
  STAGES.lynden_west.forks.push(
    { mp: 0.90, left: 'lynden_vgh', right: null, frac: true, turn: 'N',
      prompt: 'CROSSING NORTH - CHOOSE',
      leftLabel: 'BC-13 / VGH CORRIDOR',
      rightLabel: 'LYNDEN  STAY US SIDE' }
  );
  STAGES.kendall_sr547.forks.push(
    { mp: 10.2, left: 'sumas_north', right: null, turn: 'N',
      prompt: 'SUMAS - CHOOSE',
      leftLabel: 'SR-9  SUMAS / CROSSING',
      rightLabel: 'SR-547 SOUTH  KENDALL' }
  );
  STAGES.sumas_north.forks.push(
    { mp: 0.88, left: 'sumas_abbotsford', right: null, frac: true, turn: 'N',
      prompt: 'THE CROSSING - CHOOSE',
      leftLabel: 'BC-11  ABBOTSFORD',
      rightLabel: 'SUMAS  STAY US SIDE' }
  );

  /* Junction anchors in the coordinate frames of BOTH surveyed roads.
   * These are shared OSM nodes, not reciprocal mileposts copied between
   * unrelated scales. Evidence: tools/audit_junction_topology.mjs. Keep
   * unverified connections visible for repair rather than guessing at them.
   * A menu that combined two geographically different departures is split
   * into two physical forks, retaining both original destination choices.
   */
  var RAMP_CONNECTIONS = [
    { id: 'sunset_i5_sb_exit', from: 'i5_north_peacearch', to: 'baker_stjoe',
      fromM: 0.2563633955050545, toM: 91493.6546182165, length: 430.43975237531436,
      startNode: 37031632, endNode: 37031614, fromDir: -1, turn: 'S', bearing: 159.873, name: 'EXIT 255 SUNSET DRIVE' },
    { id: 'sunset_i5_nb_entry', from: 'baker_stjoe', to: 'i5_north_peacearch',
      fromM: 91296.88235791982, toM: 112.52790494097069, length: 526.450519921606,
      startNode: 37021731, endNode: 37021719, joinDir: 1, turn: 'N', bearing: 323.842, name: 'SUNSET  I-5 NORTH RAMP' },
    { id: 'sunset_i5_nb_exit', from: 'harborview_i5', to: 'baker_stjoe',
      fromM: 687.4234479531333, toM: 91296.88235791982, length: 313.5408801295936,
      startNode: 37021752, endNode: 37021731, fromDir: -1, turn: 'N', bearing: 8.793, name: 'EXIT 255  SUNSET DRIVE' },
    { id: 'sunset_i5_sb_entry_loop', from: 'baker_stjoe', to: 'harborview_i5',
      fromM: 91413.60570639247, toM: 417.3514629517345, length: 235.67008198708376,
      startNode: 37045743, endNode: 37045770, fromDir: 1, joinDir: 1, turn: 'S', bearing: 269.494, name: 'SUNSET  I-5 SOUTH LOOP' },
    { id: 'sunset_i5_sb_entry_west', from: 'baker_stjoe', to: 'harborview_i5',
      fromM: 91493.6546182165, toM: 417.3514629517345, length: 232.00734315319744,
      startNode: 37031614, endNode: 37045770, fromDir: -1, joinDir: 1, turn: 'E', bearing: 10.659, name: 'SUNSET  I-5 SOUTH RAMP' }
  ];
  // BEGIN GENERATED ROUNDABOUT CONNECTIONS
  RAMP_CONNECTIONS = RAMP_CONNECTIONS.concat([
  {
    "id": "kendall_542_wb_to_547",
    "fromM": 54519.136384653466,
    "toM": 0.20714285702589613,
    "from": "baker_stjoe",
    "to": "kendall_sr547",
    "length": 126.62265385794947,
    "startNode": 3813287476,
    "endNode": 37050359,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 284.72535661973893,
    "automatic": false,
    "roundabout": true,
    "label": "SR-547 NORTH / SUMAS",
    "name": "SR-547 NORTH / SUMAS ROUNDABOUT"
  },
  {
    "id": "kendall_542_eb_to_547",
    "fromM": 54618.05190973291,
    "toM": 0.20714285702589613,
    "from": "baker_stjoe",
    "to": "kendall_sr547",
    "length": 125.80421087999667,
    "startNode": 3813287475,
    "endNode": 37050359,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 357.5858594946917,
    "automatic": false,
    "roundabout": true,
    "label": "SR-547 NORTH / SUMAS",
    "name": "SR-547 NORTH / SUMAS ROUNDABOUT"
  },
  {
    "id": "kendall_547_to_542_wb",
    "fromM": 0.20714285702589613,
    "toM": 54618.05190973291,
    "from": "kendall_sr547",
    "to": "baker_stjoe",
    "length": 90.04415846000691,
    "startNode": 37050359,
    "endNode": 3813287475,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 98.82416048903046,
    "automatic": false,
    "roundabout": true,
    "label": "SR-542 WEST / BELLINGHAM",
    "name": "SR-542 WEST / BELLINGHAM ROUNDABOUT"
  },
  {
    "id": "kendall_547_to_542_eb",
    "fromM": 0.20714285702589613,
    "toM": 54519.136384653466,
    "from": "kendall_sr547",
    "to": "baker_stjoe",
    "length": 139.16441785752806,
    "startNode": 37050359,
    "endNode": 3813287476,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 98.82416048903046,
    "automatic": false,
    "roundabout": true,
    "label": "SR-542 EAST / GLACIER",
    "name": "SR-542 EAST / GLACIER ROUNDABOUT"
  },
  {
    "id": "kendall_542_wb_through",
    "fromM": 54519.136384653466,
    "toM": 54618.05190973291,
    "from": "baker_stjoe",
    "to": "baker_stjoe",
    "length": 139.31902131375134,
    "startNode": 3813287476,
    "endNode": 3813287475,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 284.72535661973893,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR-542",
    "name": "CONTINUE SR-542 ROUNDABOUT"
  },
  {
    "id": "kendall_542_eb_through",
    "fromM": 54618.05190973291,
    "toM": 54519.136384653466,
    "from": "baker_stjoe",
    "to": "baker_stjoe",
    "length": 98.21935334680839,
    "startNode": 3813287475,
    "endNode": 3813287476,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 357.5858594946917,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR-542",
    "name": "CONTINUE SR-542 ROUNDABOUT"
  },
  {
    "id": "pole_guide_nb_to_544",
    "fromM": 11755.28268990904,
    "toM": 0.03733515805010219,
    "from": "guide_sr539",
    "to": "polerd_west",
    "length": 62.13865220028219,
    "startNode": 1358335065,
    "endNode": 1358335190,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 56.002567690866485,
    "automatic": false,
    "roundabout": true,
    "label": "POLE RD / SR-544 EAST / EVERSON",
    "name": "POLE RD / SR-544 EAST / EVERSON ROUNDABOUT"
  },
  {
    "id": "pole_guide_sb_to_544",
    "fromM": 11794.028596449552,
    "toM": 0.03733515805010219,
    "from": "guide_sr539",
    "to": "polerd_west",
    "length": 161.18671088126237,
    "startNode": 1358335079,
    "endNode": 1358335190,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 309.9250828573952,
    "automatic": false,
    "roundabout": true,
    "label": "POLE RD / SR-544 EAST / EVERSON",
    "name": "POLE RD / SR-544 EAST / EVERSON ROUNDABOUT"
  },
  {
    "id": "pole_544_to_guide_nb",
    "fromM": 0.03733515805010219,
    "toM": 11794.028596449552,
    "from": "polerd_west",
    "to": "guide_sr539",
    "length": 57.74862169439042,
    "startNode": 1358335190,
    "endNode": 1358335079,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 272.68246384456495,
    "automatic": false,
    "roundabout": true,
    "label": "GUIDE NORTH / LYNDEN",
    "name": "GUIDE NORTH / LYNDEN ROUNDABOUT"
  },
  {
    "id": "pole_544_to_guide_sb",
    "fromM": 0.03733515805010219,
    "toM": 11755.28268990904,
    "from": "polerd_west",
    "to": "guide_sr539",
    "length": 157.37468972881538,
    "startNode": 1358335190,
    "endNode": 1358335065,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 272.68246384456495,
    "automatic": false,
    "roundabout": true,
    "label": "GUIDE SOUTH / BELLINGHAM",
    "name": "GUIDE SOUTH / BELLINGHAM ROUNDABOUT"
  },
  {
    "id": "pole_guide_nb_through",
    "fromM": 11755.28268990904,
    "toM": 11794.028596449552,
    "from": "guide_sr539",
    "to": "guide_sr539",
    "length": 39.33301963599205,
    "startNode": 1358335065,
    "endNode": 1358335079,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 56.002567690866485,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE GUIDE MERIDIAN",
    "name": "CONTINUE GUIDE MERIDIAN ROUNDABOUT"
  },
  {
    "id": "pole_guide_sb_through",
    "fromM": 11794.028596449552,
    "toM": 11755.28268990904,
    "from": "guide_sr539",
    "to": "guide_sr539",
    "length": 99.82805879286907,
    "startNode": 1358335079,
    "endNode": 1358335065,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 309.9250828573952,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE GUIDE MERIDIAN",
    "name": "CONTINUE GUIDE MERIDIAN ROUNDABOUT"
  }
]);
  // END GENERATED ROUNDABOUT CONNECTIONS
  // BEGIN GENERATED ROUNDABOUT_NETWORK CONNECTIONS
  RAMP_CONNECTIONS = RAMP_CONNECTIONS.concat([
  {
    "id": "baker_stjoe_circle_865165246_forward",
    "fromM": 67942.96296296285,
    "toM": 67998.12977913469,
    "from": "baker_stjoe",
    "to": "baker_stjoe",
    "length": 57.913241613642064,
    "startNode": 8063974189,
    "endNode": 8063974197,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 261.32799606923174,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE DEMING / SR-9",
    "name": "CONTINUE DEMING / SR-9 ROUNDABOUT"
  },
  {
    "id": "baker_stjoe_circle_865165246_reverse",
    "fromM": 68009.50219703163,
    "toM": 67926.66809855656,
    "from": "baker_stjoe",
    "to": "baker_stjoe",
    "length": 98.18212422075669,
    "startNode": 8063970582,
    "endNode": 37101983,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 96.85729335737625,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE DEMING / SR-9",
    "name": "CONTINUE DEMING / SR-9 ROUNDABOUT"
  },
  {
    "id": "baker_stjoe_circle_685999132_forward",
    "fromM": 75320.20983520197,
    "toM": 75387.93339110143,
    "from": "baker_stjoe",
    "to": "baker_stjoe",
    "length": 78.6817954002692,
    "startNode": 4761223775,
    "endNode": 4761223784,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 266.87312335825465,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE NUGENT'S CORNER",
    "name": "CONTINUE NUGENT'S CORNER ROUNDABOUT"
  },
  {
    "id": "baker_stjoe_circle_685999132_reverse",
    "fromM": 75386.1923161049,
    "toM": 75313.86537187923,
    "from": "baker_stjoe",
    "to": "baker_stjoe",
    "length": 72.11931504694186,
    "startNode": 4761223780,
    "endNode": 4761223771,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 83.14678932389958,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE NUGENT'S CORNER",
    "name": "CONTINUE NUGENT'S CORNER ROUNDABOUT"
  },
  {
    "id": "baker_stjoe_circle_755687139_forward",
    "fromM": 77087.71259884918,
    "toM": 77167.30601065281,
    "from": "baker_stjoe",
    "to": "baker_stjoe",
    "length": 93.86404554023157,
    "startNode": 4761224151,
    "endNode": 4761224167,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 241.16578392777447,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SMITH RD / ALLISON RD",
    "name": "CONTINUE SMITH RD / ALLISON RD ROUNDABOUT"
  },
  {
    "id": "baker_stjoe_circle_755687139_reverse",
    "fromM": 77166.68234548862,
    "toM": 77080.54248429865,
    "from": "baker_stjoe",
    "to": "baker_stjoe",
    "length": 85.30350524872644,
    "startNode": 4761224178,
    "endNode": 4761224145,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 56.78413025869812,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SMITH RD / ALLISON RD",
    "name": "CONTINUE SMITH RD / ALLISON RD ROUNDABOUT"
  },
  {
    "id": "guide_sr539_circle_121294945_forward",
    "fromM": 9297.57261629583,
    "toM": 9381.154814673213,
    "from": "guide_sr539",
    "to": "guide_sr539",
    "length": 83.23524298433755,
    "startNode": 2488754381,
    "endNode": 1358334972,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 21.959478681692328,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 539",
    "name": "CONTINUE SR 539 ROUNDABOUT"
  },
  {
    "id": "guide_sr539_circle_121294945_reverse",
    "fromM": 9380.284211137234,
    "toM": 9289.94047329338,
    "from": "guide_sr539",
    "to": "guide_sr539",
    "length": 105.4339375338104,
    "startNode": 1358334976,
    "endNode": 2488754356,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 192.67907449217157,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 539",
    "name": "CONTINUE SR 539 ROUNDABOUT"
  },
  {
    "id": "guide_sr539_circle_121297301_forward",
    "fromM": 13445.005764296531,
    "toM": 13526.879949591867,
    "from": "guide_sr539",
    "to": "guide_sr539",
    "length": 80.87513237657238,
    "startNode": 1806209855,
    "endNode": 1358335093,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 15.334444012881306,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 539",
    "name": "CONTINUE SR 539 ROUNDABOUT"
  },
  {
    "id": "guide_sr539_circle_121297301_reverse",
    "fromM": 13539.999691385668,
    "toM": 13441.425282221748,
    "from": "guide_sr539",
    "to": "guide_sr539",
    "length": 106.73084123017141,
    "startNode": 1806209881,
    "endNode": 1358335028,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 188.4281338033935,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 539",
    "name": "CONTINUE SR 539 ROUNDABOUT"
  },
  {
    "id": "guide_sr539_circle_121297328_forward",
    "fromM": 15236.913982981276,
    "toM": 15319.210198609611,
    "from": "guide_sr539",
    "to": "guide_sr539",
    "length": 82.34801562966852,
    "startNode": 1806209879,
    "endNode": 1806209868,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 21.796861028090213,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 539",
    "name": "CONTINUE SR 539 ROUNDABOUT"
  },
  {
    "id": "guide_sr539_circle_121297328_reverse",
    "fromM": 15320.0,
    "toM": 15236.688975049226,
    "from": "guide_sr539",
    "to": "guide_sr539",
    "length": 97.23682785269183,
    "startNode": 1358335104,
    "endNode": 1806209773,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 197.24511060277322,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 539",
    "name": "CONTINUE SR 539 ROUNDABOUT"
  },
  {
    "id": "lynden_west_circle_275087764_forward",
    "fromM": 2382.326032581057,
    "toM": 2462.8002823728552,
    "from": "lynden_west",
    "to": "lynden_west",
    "length": 90.90465758598972,
    "startNode": 4761265486,
    "endNode": 2797487316,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 93.25956335226392,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 546",
    "name": "CONTINUE SR 546 ROUNDABOUT"
  },
  {
    "id": "lynden_west_circle_275087764_reverse",
    "fromM": 2463.0279259941144,
    "toM": 2388.947551362875,
    "from": "lynden_west",
    "to": "lynden_west",
    "length": 73.62706223992399,
    "startNode": 2797487311,
    "endNode": 2797487334,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 273.89230180953257,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 546",
    "name": "CONTINUE SR 546 ROUNDABOUT"
  },
  {
    "id": "lynden_west_circle_275087763_forward",
    "fromM": 3200.4260929337875,
    "toM": 3277.0590488322055,
    "from": "lynden_west",
    "to": "lynden_west",
    "length": 83.29178379005874,
    "startNode": 4761265472,
    "endNode": 2797487358,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 107.16999221428641,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 546",
    "name": "CONTINUE SR 546 ROUNDABOUT"
  },
  {
    "id": "lynden_west_circle_275087763_reverse",
    "fromM": 3275.613630150128,
    "toM": 3194.5124217456378,
    "from": "lynden_west",
    "to": "lynden_west",
    "length": 80.29997140620002,
    "startNode": 2797487353,
    "endNode": 2797487346,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 284.7526174453245,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 546",
    "name": "CONTINUE SR 546 ROUNDABOUT"
  },
  {
    "id": "lynden_west_circle_1340015167_forward",
    "fromM": 5667.852803832486,
    "toM": 5733.716118801216,
    "from": "lynden_west",
    "to": "lynden_west",
    "length": 64.88671316760176,
    "startNode": 12395472333,
    "endNode": 12395472326,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 96.64367488572385,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 546",
    "name": "CONTINUE SR 546 ROUNDABOUT"
  },
  {
    "id": "lynden_vgh_circle_121294945_forward",
    "fromM": 9708.133413407078,
    "toM": 9791.18379308838,
    "from": "lynden_vgh",
    "to": "lynden_vgh",
    "length": 83.27835164411243,
    "startNode": 2488754381,
    "endNode": 1358334972,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 21.959478681692328,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 539",
    "name": "CONTINUE SR 539 ROUNDABOUT"
  },
  {
    "id": "lynden_vgh_circle_121294945_reverse",
    "fromM": 9790.971051557775,
    "toM": 9700.0,
    "from": "lynden_vgh",
    "to": "lynden_vgh",
    "length": 105.62017886448005,
    "startNode": 1358334976,
    "endNode": 2488754356,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 192.67907449217157,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 539",
    "name": "CONTINUE SR 539 ROUNDABOUT"
  },
  {
    "id": "lynden_vgh_circle_121297320_forward",
    "fromM": 12144.208269438574,
    "toM": 12226.24625982844,
    "from": "lynden_vgh",
    "to": "lynden_vgh",
    "length": 81.05393679878051,
    "startNode": 3114077374,
    "endNode": 3114077384,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 19.838038506140673,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE GUIDE MERIDIAN / POLE ROAD",
    "name": "CONTINUE GUIDE MERIDIAN / POLE ROAD ROUNDABOUT"
  },
  {
    "id": "lynden_vgh_circle_121297320_reverse",
    "fromM": 12227.521583345975,
    "toM": 12140.613050421382,
    "from": "lynden_vgh",
    "to": "lynden_vgh",
    "length": 99.5657662517894,
    "startNode": 1358335131,
    "endNode": 3114077372,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 209.93750927298115,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE GUIDE MERIDIAN / POLE ROAD",
    "name": "CONTINUE GUIDE MERIDIAN / POLE ROAD ROUNDABOUT"
  },
  {
    "id": "lynden_vgh_circle_121297301_forward",
    "fromM": 13855.870390236543,
    "toM": 13937.352152378968,
    "from": "lynden_vgh",
    "to": "lynden_vgh",
    "length": 80.88302556143775,
    "startNode": 1806209855,
    "endNode": 1358335093,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 15.334444012881306,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 539",
    "name": "CONTINUE SR 539 ROUNDABOUT"
  },
  {
    "id": "lynden_vgh_circle_121297301_reverse",
    "fromM": 13940.0,
    "toM": 13854.913001442315,
    "from": "lynden_vgh",
    "to": "lynden_vgh",
    "length": 98.46540745993686,
    "startNode": 1358335026,
    "endNode": 1358335028,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 197.62809957752026,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 539",
    "name": "CONTINUE SR 539 ROUNDABOUT"
  },
  {
    "id": "lynden_vgh_circle_121297328_forward",
    "fromM": 15646.270689841687,
    "toM": 15729.856209464671,
    "from": "lynden_vgh",
    "to": "lynden_vgh",
    "length": 82.4651700130807,
    "startNode": 1806209879,
    "endNode": 1806209868,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 21.796861028090213,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 539",
    "name": "CONTINUE SR 539 ROUNDABOUT"
  },
  {
    "id": "lynden_vgh_circle_121297328_reverse",
    "fromM": 15731.403813584255,
    "toM": 15638.99705443509,
    "from": "lynden_vgh",
    "to": "lynden_vgh",
    "length": 102.96310874389172,
    "startNode": 1358335104,
    "endNode": 1806209825,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 197.24511060277322,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 539",
    "name": "CONTINUE SR 539 ROUNDABOUT"
  },
  {
    "id": "nooksack_sr9_circle_865165246_forward",
    "fromM": 1089.3580475909644,
    "toM": 1143.5235464305338,
    "from": "nooksack_sr9",
    "to": "nooksack_sr9",
    "length": 53.338613628768364,
    "startNode": 8063970582,
    "endNode": 8063974191,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 96.85729335737625,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE DEMING / SR-9",
    "name": "CONTINUE DEMING / SR-9 ROUNDABOUT"
  },
  {
    "id": "nooksack_sr9_circle_865165246_reverse",
    "fromM": 1155.9750936089563,
    "toM": 1082.3560852131532,
    "from": "nooksack_sr9",
    "to": "nooksack_sr9",
    "length": 120.85486858013395,
    "startNode": 8063970561,
    "endNode": 8063974196,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 5.479720871188751,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE DEMING / SR-9",
    "name": "CONTINUE DEMING / SR-9 ROUNDABOUT"
  },
  {
    "id": "nooksack_sr9_circle_169465283_forward",
    "fromM": 37961.1712928325,
    "toM": 38033.287461238804,
    "from": "nooksack_sr9",
    "to": "nooksack_sr9",
    "length": 71.983117901274,
    "startNode": 1806267390,
    "endNode": 1806267261,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 272.25857033773553,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 9;SR 20",
    "name": "CONTINUE SR 9;SR 20 ROUNDABOUT"
  },
  {
    "id": "nooksack_sr9_circle_169465283_reverse",
    "fromM": 38034.88236658968,
    "toM": 37962.31358489147,
    "from": "nooksack_sr9",
    "to": "nooksack_sr9",
    "length": 79.87203253897108,
    "startNode": 1806267220,
    "endNode": 1806267313,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 112.33717681564782,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR 9;SR 20",
    "name": "CONTINUE SR 9;SR 20 ROUNDABOUT"
  },
  {
    "id": "skagit_sr20_circle_590249261_forward",
    "fromM": 28545.601021771326,
    "toM": 28640.0,
    "from": "skagit_sr20",
    "to": "skagit_sr20",
    "length": 96.32468040459806,
    "startNode": 5635774936,
    "endNode": 5635774922,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 220.30189396583614,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE State Route 20",
    "name": "CONTINUE State Route 20 ROUNDABOUT"
  },
  {
    "id": "skagit_sr20_circle_590249261_reverse",
    "fromM": 28638.745279407485,
    "toM": 28547.93791295143,
    "from": "skagit_sr20",
    "to": "skagit_sr20",
    "length": 90.39366183253227,
    "startNode": 5635774939,
    "endNode": 5694061874,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 68.21136038250664,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE State Route 20",
    "name": "CONTINUE State Route 20 ROUNDABOUT"
  },
  {
    "id": "everson_north_circle_685999132_forward",
    "fromM": 25.788732694651646,
    "toM": 88.56482430261423,
    "from": "everson_north",
    "to": "everson_north",
    "length": 41.95339856092672,
    "startNode": 4761223775,
    "endNode": 4761223769,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 266.87312335825465,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE NUGENT'S CORNER",
    "name": "CONTINUE NUGENT'S CORNER ROUNDABOUT"
  },
  {
    "id": "everson_north_circle_685999132_reverse",
    "fromM": 95.71999905066386,
    "toM": 75313.86537187923,
    "from": "everson_north",
    "to": "baker_stjoe",
    "length": 106.52837945351258,
    "startNode": 1358352567,
    "endNode": 4761223771,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 204.27640698922505,
    "automatic": true,
    "roundabout": true,
    "label": "CONTINUE SR-542 EAST / GLACIER",
    "name": "CONTINUE SR-542 EAST / GLACIER ROUNDABOUT"
  }
]);
  // END GENERATED ROUNDABOUT_NETWORK CONNECTIONS
  // BEGIN GENERATED ROUNDABOUT_APPROACHES CONNECTIONS
  RAMP_CONNECTIONS = RAMP_CONNECTIONS.concat([
  {
    "id": "smith_542_west_to_smith_rd",
    "fromM": 77087.71259884919,
    "toM": 136.62777033242307,
    "from": "baker_stjoe",
    "to": "smith_rd",
    "length": 156.6165504600083,
    "startNode": 4761224151,
    "endNode": 1446663590,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 241.16578392777447,
    "automatic": false,
    "roundabout": true,
    "label": "SMITH ROAD WEST / GUIDE",
    "name": "SMITH ROAD WEST / GUIDE ROUNDABOUT"
  },
  {
    "id": "smith_smith_rd_to_542_west",
    "fromM": 136.62777033242307,
    "toM": 77167.30601065281,
    "from": "smith_rd",
    "to": "baker_stjoe",
    "length": 134.46317605012362,
    "startNode": 1446663590,
    "endNode": 4761224167,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 97.48270090006598,
    "automatic": false,
    "roundabout": true,
    "label": "SR-542 WEST / BELLINGHAM",
    "name": "SR-542 WEST / BELLINGHAM ROUNDABOUT"
  },
  {
    "id": "smith_542_east_to_smith_rd",
    "fromM": 77166.68234548863,
    "toM": 136.62777033242307,
    "from": "baker_stjoe",
    "to": "smith_rd",
    "length": 215.18189593285396,
    "startNode": 4761224178,
    "endNode": 1446663590,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 56.78413025869812,
    "automatic": false,
    "roundabout": true,
    "label": "SMITH ROAD WEST / GUIDE",
    "name": "SMITH ROAD WEST / GUIDE ROUNDABOUT"
  },
  {
    "id": "smith_smith_rd_to_542_east",
    "fromM": 136.62777033242307,
    "toM": 77080.54248429865,
    "from": "smith_rd",
    "to": "baker_stjoe",
    "length": 197.85943250869465,
    "startNode": 1446663590,
    "endNode": 4761224145,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 97.48270090006598,
    "automatic": false,
    "roundabout": true,
    "label": "SR-542 EAST / GLACIER",
    "name": "SR-542 EAST / GLACIER ROUNDABOUT"
  },
  {
    "id": "deming_542_west_to_nooksack_sr9",
    "fromM": 67942.96296296285,
    "toM": 1143.5235464305338,
    "from": "baker_stjoe",
    "to": "nooksack_sr9",
    "length": 84.19211304307449,
    "startNode": 8063974189,
    "endNode": 8063974191,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 261.32799606923174,
    "automatic": false,
    "roundabout": true,
    "label": "SR-9 SOUTH / SEDRO-WOOLLEY",
    "name": "SR-9 SOUTH / SEDRO-WOOLLEY ROUNDABOUT"
  },
  {
    "id": "deming_nooksack_sr9_to_542_west",
    "fromM": 1155.9750936089565,
    "toM": 67998.1297791347,
    "from": "nooksack_sr9",
    "to": "baker_stjoe",
    "length": 100.2592747661869,
    "startNode": 8063970561,
    "endNode": 8063974197,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 5.479720871188751,
    "automatic": false,
    "roundabout": true,
    "label": "SR-542 WEST / BELLINGHAM",
    "name": "SR-542 WEST / BELLINGHAM ROUNDABOUT"
  },
  {
    "id": "deming_542_east_to_nooksack_sr9",
    "fromM": 68009.50219703163,
    "toM": 1143.5235464305338,
    "from": "baker_stjoe",
    "to": "nooksack_sr9",
    "length": 55.50442735461005,
    "startNode": 8063970582,
    "endNode": 8063974191,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 96.85729335737625,
    "automatic": false,
    "roundabout": true,
    "label": "SR-9 SOUTH / SEDRO-WOOLLEY",
    "name": "SR-9 SOUTH / SEDRO-WOOLLEY ROUNDABOUT"
  },
  {
    "id": "deming_nooksack_sr9_to_542_east",
    "fromM": 1155.9750936089565,
    "toM": 67926.66809855656,
    "from": "nooksack_sr9",
    "to": "baker_stjoe",
    "length": 75.17169505180118,
    "startNode": 8063970561,
    "endNode": 37101983,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 5.479720871188751,
    "automatic": false,
    "roundabout": true,
    "label": "SR-542 EAST / GLACIER",
    "name": "SR-542 EAST / GLACIER ROUNDABOUT"
  },
  {
    "id": "nugent_542_west_to_everson_north",
    "fromM": 75320.20983520197,
    "toM": 88.56482430261423,
    "from": "baker_stjoe",
    "to": "everson_north",
    "length": 41.6298973587551,
    "startNode": 4761223775,
    "endNode": 4761223769,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 266.87312335825465,
    "automatic": false,
    "roundabout": true,
    "label": "SR-9 NORTH / EVERSON",
    "name": "SR-9 NORTH / EVERSON ROUNDABOUT"
  },
  {
    "id": "nugent_everson_north_to_542_west",
    "fromM": 95.71999905066386,
    "toM": 75387.93339110143,
    "from": "everson_north",
    "to": "baker_stjoe",
    "length": 58.79814706388264,
    "startNode": 1358352567,
    "endNode": 4761223784,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 204.27640698922505,
    "automatic": false,
    "roundabout": true,
    "label": "SR-542 WEST / BELLINGHAM",
    "name": "SR-542 WEST / BELLINGHAM ROUNDABOUT"
  },
  {
    "id": "nugent_542_east_to_everson_north",
    "fromM": 75386.1923161049,
    "toM": 88.56482430261423,
    "from": "baker_stjoe",
    "to": "everson_north",
    "length": 81.98566582464412,
    "startNode": 4761223780,
    "endNode": 4761223769,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 83.14678932389958,
    "automatic": false,
    "roundabout": true,
    "label": "SR-9 NORTH / EVERSON",
    "name": "SR-9 NORTH / EVERSON ROUNDABOUT"
  },
  {
    "id": "nugent_everson_north_to_542_east",
    "fromM": 95.71999905066386,
    "toM": 75313.86537187923,
    "from": "everson_north",
    "to": "baker_stjoe",
    "length": 106.52837945351258,
    "startNode": 1358352567,
    "endNode": 4761223771,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 204.27640698922505,
    "automatic": false,
    "roundabout": true,
    "label": "SR-542 EAST / GLACIER",
    "name": "SR-542 EAST / GLACIER ROUNDABOUT"
  },
  {
    "id": "sr9_to_sr20",
    "fromM": 38458.12300698517,
    "toM": 41.459094556146965,
    "from": "nooksack_sr9",
    "to": "skagit_sr20",
    "length": 89.67247589359536,
    "startNode": 3689622485,
    "endNode": 3689607676,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 189.44017288817247,
    "automatic": false,
    "roundabout": true,
    "label": "SR-20 WEST / UNITED GENERAL",
    "name": "SR-20 WEST / UNITED GENERAL ROUNDABOUT"
  },
  {
    "id": "sr20_to_sr9",
    "fromM": 34.932614676024244,
    "toM": 38447.21635362492,
    "from": "skagit_sr20",
    "to": "nooksack_sr9",
    "length": 90.13118934930758,
    "startNode": 3689607678,
    "endNode": 3689622492,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 14.670557669548392,
    "automatic": false,
    "roundabout": true,
    "label": "SR-9 NORTH / DEMING",
    "name": "SR-9 NORTH / DEMING ROUNDABOUT"
  }
]);
  // END GENERATED ROUNDABOUT_APPROACHES CONNECTIONS
  // BEGIN GENERATED CANADIAN_HANDOFFS CONNECTIONS
  RAMP_CONNECTIONS = RAMP_CONNECTIONS.concat([
  {
    "id": "i5_peacearch_north",
    "fromM": 33430.30368766915,
    "toM": 35725.895339837094,
    "from": "i5_north_peacearch",
    "to": "peacearch_vgh",
    "length": 239.6408627831885,
    "startNode": 2808978434,
    "endNode": 37056475,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 309.775791166148,
    "exitBearing": 308.53371233334997,
    "automatic": false,
    "roundabout": false,
    "label": "CONTINUE NORTH / PEACE ARCH / VANCOUVER",
    "name": "CONTINUE NORTH / PEACE ARCH / VANCOUVER HIGHWAY LINK"
  },
  {
    "id": "peacearch_i5_south",
    "fromM": 35652.39132213048,
    "toM": 33358.09878472713,
    "from": "peacearch_vgh",
    "to": "i5_north_peacearch",
    "length": 237.65406355986153,
    "startNode": 6344075553,
    "endNode": 6344075542,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 128.22537118925834,
    "exitBearing": 133.5766389070888,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 SOUTH / BELLINGHAM",
    "name": "I-5 SOUTH / BELLINGHAM HIGHWAY LINK"
  },
  {
    "id": "point_roberts_bc99_north",
    "fromM": 18482.721200557346,
    "toM": 64943.37303861262,
    "from": "point_roberts_vgh",
    "to": "peacearch_vgh",
    "length": 331.9228909385787,
    "startNode": 3846298673,
    "endNode": 3426156131,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 305.13662654959245,
    "exitBearing": 304.26037962719505,
    "automatic": false,
    "roundabout": false,
    "label": "BC-99 NORTH / VANCOUVER",
    "name": "BC-99 NORTH / VANCOUVER HIGHWAY LINK"
  },
  {
    "id": "bc99_point_roberts_south",
    "fromM": 64942.751829041285,
    "toM": 18638.14591475532,
    "from": "peacearch_vgh",
    "to": "point_roberts_vgh",
    "length": 177.5968483198974,
    "startNode": 3846298682,
    "endNode": 3426156138,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 123.12890391401606,
    "exitBearing": 125.84780281263785,
    "automatic": false,
    "roundabout": false,
    "label": "HIGHWAY 17 / TSAWWASSEN / POINT ROBERTS",
    "name": "HIGHWAY 17 / TSAWWASSEN / POINT ROBERTS HIGHWAY LINK"
  }
]);
  // END GENERATED CANADIAN_HANDOFFS CONNECTIONS
  // BEGIN GENERATED I5_INTERCHANGES CONNECTIONS
  RAMP_CONNECTIONS = RAMP_CONNECTIONS.concat([
  {
    "id": "meridian_i5_nb_exit",
    "fromM": 1289.0910780042882,
    "toM": 187.8444444445343,
    "from": "i5_north_peacearch",
    "to": "lynden_vgh",
    "length": 612.1765811799976,
    "startNode": 5756771917,
    "endNode": 1038838763,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 285.0938440873987,
    "exitBearing": 343.5429401517019,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 256  MERIDIAN ST / GUIDE / LYNDEN",
    "name": "EXIT 256  MERIDIAN ST / GUIDE / LYNDEN HIGHWAY LINK"
  },
  {
    "id": "meridian_i5_sb_exit",
    "fromM": 2303.233770828427,
    "toM": 19.947057826963245,
    "from": "i5_north_peacearch",
    "to": "lynden_vgh",
    "length": 495.2306678968229,
    "startNode": 37057361,
    "endNode": 14054553155,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 97.38905125102436,
    "exitBearing": 358.9629323506942,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 256  MERIDIAN ST / GUIDE / LYNDEN",
    "name": "EXIT 256  MERIDIAN ST / GUIDE / LYNDEN HIGHWAY LINK"
  },
  {
    "id": "meridian_i5_nb_entry",
    "fromM": 166.3395782025164,
    "toM": 2347.7379801980073,
    "from": "lynden_vgh",
    "to": "i5_north_peacearch",
    "length": 528.8828943965299,
    "startNode": 1038838789,
    "endNode": 5756772040,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 207.96912150588926,
    "exitBearing": 271.4110877274544,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 NORTH / BLAINE / VANCOUVER",
    "name": "I-5 NORTH / BLAINE / VANCOUVER HIGHWAY LINK"
  },
  {
    "id": "meridian_i5_sb_entry",
    "fromM": 13.528663972335785,
    "toM": 1287.9348014889022,
    "from": "lynden_vgh",
    "to": "i5_north_peacearch",
    "length": 538.0764261042877,
    "startNode": 5213266522,
    "endNode": 8456167452,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 94.89594044367676,
    "exitBearing": 99.39190404061664,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 SOUTH / SEATTLE",
    "name": "I-5 SOUTH / SEATTLE HIGHWAY LINK"
  },
  {
    "id": "burlington_i5_sb_exit_east",
    "fromM": 40230.19056810941,
    "toM": 9069.495176387454,
    "from": "harborview_i5",
    "to": "skagit_sr20",
    "length": 970.3173196617472,
    "startNode": 3015718988,
    "endNode": 243582979,
    "fromDir": 1,
    "joinDir": -1,
    "bearing": 184.87205520411078,
    "exitBearing": 61.841945344172686,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 230  SR-20 EAST / SEDRO-WOOLLEY",
    "name": "EXIT 230  SR-20 EAST / SEDRO-WOOLLEY HIGHWAY LINK"
  },
  {
    "id": "burlington_i5_sb_exit_west",
    "fromM": 40230.19056810941,
    "toM": 9069.495176387454,
    "from": "harborview_i5",
    "to": "skagit_sr20",
    "length": 970.3173196617472,
    "startNode": 3015718988,
    "endNode": 243582979,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 184.87205520411078,
    "exitBearing": 61.841945344172686,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 230  SR-20 WEST / ANACORTES",
    "name": "EXIT 230  SR-20 WEST / ANACORTES HIGHWAY LINK"
  },
  {
    "id": "burlington_i5_nb_exit_east",
    "fromM": 40885.033309197264,
    "toM": 8760.13675335351,
    "from": "harborview_i5",
    "to": "skagit_sr20",
    "length": 715.1034188064385,
    "startNode": 323075212,
    "endNode": 36868651,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 3.4483797812960555,
    "exitBearing": 334.2191611861323,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 230  SR-20 EAST / SEDRO-WOOLLEY",
    "name": "EXIT 230  SR-20 EAST / SEDRO-WOOLLEY HIGHWAY LINK"
  },
  {
    "id": "burlington_i5_nb_exit_west",
    "fromM": 40885.033309197264,
    "toM": 8760.13675335351,
    "from": "harborview_i5",
    "to": "skagit_sr20",
    "length": 715.1034188064385,
    "startNode": 323075212,
    "endNode": 36868651,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 3.4483797812960555,
    "exitBearing": 334.2191611861323,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 230  SR-20 WEST / ANACORTES",
    "name": "EXIT 230  SR-20 WEST / ANACORTES HIGHWAY LINK"
  },
  {
    "id": "burlington_i5_sb_entry_from_east",
    "fromM": 9069.495176387454,
    "toM": 40923.94444444396,
    "from": "skagit_sr20",
    "to": "harborview_i5",
    "length": 980.4931292569147,
    "startNode": 243582979,
    "endNode": 323075270,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 330.8777653053517,
    "exitBearing": 175.36952492223045,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 SOUTH / MOUNT VERNON / SEATTLE",
    "name": "I-5 SOUTH / MOUNT VERNON / SEATTLE HIGHWAY LINK"
  },
  {
    "id": "burlington_i5_sb_entry_from_west",
    "fromM": 8760.13675335351,
    "toM": 40923.94444444396,
    "from": "skagit_sr20",
    "to": "harborview_i5",
    "length": 1285.6288285204232,
    "startNode": 36868651,
    "endNode": 323075270,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 338.51268582535783,
    "exitBearing": 175.36952492223045,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 SOUTH / MOUNT VERNON / SEATTLE",
    "name": "I-5 SOUTH / MOUNT VERNON / SEATTLE HIGHWAY LINK"
  },
  {
    "id": "burlington_i5_nb_entry_from_east",
    "fromM": 8773.747728042523,
    "toM": 39951.03673143854,
    "from": "skagit_sr20",
    "to": "harborview_i5",
    "length": 604.8812827946426,
    "startNode": 243588096,
    "endNode": 323075225,
    "fromDir": 1,
    "joinDir": -1,
    "bearing": 153.76267919688786,
    "exitBearing": 354.5718664529616,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 NORTH / BELLINGHAM",
    "name": "I-5 NORTH / BELLINGHAM HIGHWAY LINK"
  },
  {
    "id": "burlington_i5_nb_entry_from_west",
    "fromM": 8804.344897467934,
    "toM": 39951.03673143854,
    "from": "skagit_sr20",
    "to": "harborview_i5",
    "length": 620.2349398646401,
    "startNode": 1806299731,
    "endNode": 323075225,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 80.41510525267577,
    "exitBearing": 354.5718664529616,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 NORTH / BELLINGHAM",
    "name": "I-5 NORTH / BELLINGHAM HIGHWAY LINK"
  }
]);
  // END GENERATED I5_INTERCHANGES CONNECTIONS
  // BEGIN GENERATED PACIFIC_INTERCHANGE CONNECTIONS
  RAMP_CONNECTIONS = RAMP_CONNECTIONS.concat([
  {
    "id": "pacific_i5_nb_exit",
    "fromM": 31981.694414084093,
    "toM": 151.30000000020775,
    "from": "i5_north_peacearch",
    "to": "pacific_hwy15",
    "length": 718.3506508003983,
    "startNode": 37011528,
    "endNode": 13244683622,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 338.5271603209373,
    "exitBearing": 359.52943458830526,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 275  SR-543 / PACIFIC HWY CROSSING",
    "name": "EXIT 275  SR-543 / PACIFIC HWY CROSSING HIGHWAY LINK"
  },
  {
    "id": "pacific_i5_sb_entry",
    "fromM": 0.5043798958951347,
    "toM": 31569.689228943807,
    "from": "pacific_hwy15",
    "to": "i5_north_peacearch",
    "length": 1059.7259666333264,
    "startNode": 37011537,
    "endNode": 6346344650,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 186.7758099363025,
    "exitBearing": 143.37212236911373,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 SOUTH / BELLINGHAM",
    "name": "I-5 SOUTH / BELLINGHAM HIGHWAY LINK"
  }
]);
  // END GENERATED PACIFIC_INTERCHANGE CONNECTIONS
  // BEGIN GENERATED LAKEWAY_INTERCHANGE CONNECTIONS
  RAMP_CONNECTIONS = RAMP_CONNECTIONS.concat([
  {
    "id": "lakeway_i5_sb_exit_east",
    "fromM": 3069.8830446684806,
    "toM": 37919.55864293971,
    "from": "harborview_i5",
    "to": "chuckanut_sr11",
    "length": 325.05070595463326,
    "startNode": 37006214,
    "endNode": 11074313805,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 202.05627217548823,
    "exitBearing": 90.88005257884807,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 253  LAKEWAY DR / CHUCKANUT  SR-11",
    "name": "EXIT 253  LAKEWAY DR / CHUCKANUT  SR-11 HIGHWAY LINK"
  },
  {
    "id": "lakeway_i5_sb_exit_west",
    "fromM": 3069.8830446684806,
    "toM": 37899.17504276387,
    "from": "harborview_i5",
    "to": "chuckanut_sr11",
    "length": 305.43769343825875,
    "startNode": 37006214,
    "endNode": 37006191,
    "fromDir": 1,
    "joinDir": -1,
    "bearing": 202.05627217548823,
    "exitBearing": 196.15794767477914,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 253  LAKEWAY DR / CHUCKANUT  SR-11",
    "name": "EXIT 253  LAKEWAY DR / CHUCKANUT  SR-11 HIGHWAY LINK"
  },
  {
    "id": "lakeway_i5_nb_exit_east",
    "fromM": 3300.85572686497,
    "toM": 38118.41737356902,
    "from": "harborview_i5",
    "to": "chuckanut_sr11",
    "length": 408.5709197484485,
    "startNode": 37030058,
    "endNode": 37077525,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 29.59918707306004,
    "exitBearing": 180.3725928070933,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 253  LAKEWAY DR / CHUCKANUT  SR-11",
    "name": "EXIT 253  LAKEWAY DR / CHUCKANUT  SR-11 HIGHWAY LINK"
  },
  {
    "id": "lakeway_i5_nb_exit_west",
    "fromM": 3300.85572686497,
    "toM": 38105.02408588884,
    "from": "harborview_i5",
    "to": "chuckanut_sr11",
    "length": 416.8253606138635,
    "startNode": 37030058,
    "endNode": 11074604525,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 29.59918707306004,
    "exitBearing": 270.87853410854706,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 253  LAKEWAY DR / CHUCKANUT  SR-11",
    "name": "EXIT 253  LAKEWAY DR / CHUCKANUT  SR-11 HIGHWAY LINK"
  },
  {
    "id": "lakeway_i5_sb_entry_from_west",
    "fromM": 37826.46913624224,
    "toM": 3780.7777777781826,
    "from": "chuckanut_sr11",
    "to": "harborview_i5",
    "length": 481.9258470098769,
    "startNode": 10026158865,
    "endNode": 37006171,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 180.61778618153224,
    "exitBearing": 178.1220796337736,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 SOUTH / SEATTLE",
    "name": "I-5 SOUTH / SEATTLE HIGHWAY LINK"
  },
  {
    "id": "lakeway_i5_sb_entry_from_east",
    "fromM": 37899.17504276387,
    "toM": 3780.7777777781826,
    "from": "chuckanut_sr11",
    "to": "harborview_i5",
    "length": 411.3222566532832,
    "startNode": 37006191,
    "endNode": 37006171,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 194.66387061126633,
    "exitBearing": 178.1220796337736,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 SOUTH / SEATTLE",
    "name": "I-5 SOUTH / SEATTLE HIGHWAY LINK"
  },
  {
    "id": "lakeway_i5_nb_entry_from_west",
    "fromM": 38105.02408588884,
    "toM": 2913.2144304652143,
    "from": "chuckanut_sr11",
    "to": "harborview_i5",
    "length": 452.3233109291401,
    "startNode": 11074604525,
    "endNode": 37044613,
    "fromDir": 1,
    "joinDir": -1,
    "bearing": 90.8785341417561,
    "exitBearing": 10.826712786056332,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 NORTH / SUNSET / PEACE ARCH",
    "name": "I-5 NORTH / SUNSET / PEACE ARCH HIGHWAY LINK"
  },
  {
    "id": "lakeway_i5_nb_entry_from_east",
    "fromM": 38118.41737356902,
    "toM": 2913.2144304652143,
    "from": "chuckanut_sr11",
    "to": "harborview_i5",
    "length": 443.92016578358675,
    "startNode": 37077525,
    "endNode": 37044613,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 0.37259355884394946,
    "exitBearing": 10.826712786056332,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 NORTH / SUNSET / PEACE ARCH",
    "name": "I-5 NORTH / SUNSET / PEACE ARCH HIGHWAY LINK"
  }
]);
  // END GENERATED LAKEWAY_INTERCHANGE CONNECTIONS
  // BEGIN GENERATED CHUCKANUT231_INTERCHANGE CONNECTIONS
  RAMP_CONNECTIONS = RAMP_CONNECTIONS.concat([
  {
    "id": "chuckanut231_i5_sb_exit_north",
    "fromM": 38382.77808998888,
    "toM": 1240.0,
    "from": "harborview_i5",
    "to": "chuckanut_sr11",
    "length": 403.72027324258914,
    "startNode": 323169491,
    "endNode": 2017700384,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 210.29429078944284,
    "exitBearing": 355.38269974180923,
    "automatic": false,
    "roundabout": true,
    "label": "EXIT 231  CHUCKANUT DR  SR-11 / BOW-EDISON",
    "name": "EXIT 231  CHUCKANUT DR  SR-11 / BOW-EDISON ROUNDABOUT"
  },
  {
    "id": "chuckanut231_i5_nb_exit_north",
    "fromM": 38912.712342561674,
    "toM": 1022.5453100525623,
    "from": "harborview_i5",
    "to": "chuckanut_sr11",
    "length": 545.176679446675,
    "startNode": 323169497,
    "endNode": 2716382801,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 50.09415678831379,
    "exitBearing": 313.84764935008303,
    "automatic": false,
    "roundabout": true,
    "label": "EXIT 231  CHUCKANUT DR  SR-11 / BOW-EDISON",
    "name": "EXIT 231  CHUCKANUT DR  SR-11 / BOW-EDISON ROUNDABOUT"
  },
  {
    "id": "chuckanut231_i5_sb_entry_from_south",
    "fromM": 1244.336501697314,
    "toM": 38858.20041511512,
    "from": "chuckanut_sr11",
    "to": "harborview_i5",
    "length": 408.5630787529523,
    "startNode": 2017700370,
    "endNode": 323169489,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 323.1006423917396,
    "exitBearing": 212.24811179780818,
    "automatic": false,
    "roundabout": true,
    "label": "I-5 SOUTH / MOUNT VERNON / SEATTLE",
    "name": "I-5 SOUTH / MOUNT VERNON / SEATTLE ROUNDABOUT"
  },
  {
    "id": "chuckanut231_i5_sb_entry_from_north",
    "fromM": 1327.0645553176842,
    "toM": 38858.20041511512,
    "from": "chuckanut_sr11",
    "to": "harborview_i5",
    "length": 463.92660828973067,
    "startNode": 243598645,
    "endNode": 323169489,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 191.84060274060056,
    "exitBearing": 212.24811179780818,
    "automatic": false,
    "roundabout": true,
    "label": "I-5 SOUTH / MOUNT VERNON / SEATTLE",
    "name": "I-5 SOUTH / MOUNT VERNON / SEATTLE ROUNDABOUT"
  },
  {
    "id": "chuckanut231_i5_nb_entry_from_south",
    "fromM": 1244.336501697314,
    "toM": 38057.43333333338,
    "from": "chuckanut_sr11",
    "to": "harborview_i5",
    "length": 1179.4649885102694,
    "startNode": 2017700370,
    "endNode": 2716382818,
    "fromDir": 1,
    "joinDir": -1,
    "bearing": 323.1006423917396,
    "exitBearing": 354.8001846934795,
    "automatic": false,
    "roundabout": true,
    "label": "I-5 NORTH / BELLINGHAM",
    "name": "I-5 NORTH / BELLINGHAM ROUNDABOUT"
  }
]);
  // END GENERATED CHUCKANUT231_INTERCHANGE CONNECTIONS
  // BEGIN GENERATED KINCAID_INTERCHANGE CONNECTIONS
  RAMP_CONNECTIONS = RAMP_CONNECTIONS.concat([
  {
    "id": "kincaid_i5_sb_exit_east",
    "fromM": 45953.73266146881,
    "toM": 416.1555555553992,
    "from": "harborview_i5",
    "to": "kincaid_st",
    "length": 335.3720962937198,
    "startNode": 323078245,
    "endNode": 323078227,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 170.2626629462775,
    "exitBearing": 170.639956096604,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 226  KINCAID ST / SKAGIT VALLEY HOSPITAL",
    "name": "EXIT 226  KINCAID ST / SKAGIT VALLEY HOSPITAL HIGHWAY LINK"
  },
  {
    "id": "kincaid_i5_sb_exit_west",
    "fromM": 45953.73266146881,
    "toM": 374.37777777789927,
    "from": "harborview_i5",
    "to": "kincaid_st",
    "length": 346.9300699250576,
    "startNode": 323078245,
    "endNode": 2196982278,
    "fromDir": 1,
    "joinDir": -1,
    "bearing": 170.2626629462775,
    "exitBearing": 233.68102698122158,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 226  KINCAID ST / SKAGIT VALLEY HOSPITAL",
    "name": "EXIT 226  KINCAID ST / SKAGIT VALLEY HOSPITAL HIGHWAY LINK"
  },
  {
    "id": "kincaid_i5_nb_exit_west",
    "fromM": 46689.9802809317,
    "toM": 486.1127791335656,
    "from": "harborview_i5",
    "to": "kincaid_st",
    "length": 404.9731943429497,
    "startNode": 323078273,
    "endNode": 434855506,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 359.14036185308197,
    "exitBearing": 280.8147581795987,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 226  KINCAID ST / SKAGIT VALLEY HOSPITAL",
    "name": "EXIT 226  KINCAID ST / SKAGIT VALLEY HOSPITAL HIGHWAY LINK"
  },
  {
    "id": "kincaid_i5_sb_entry_from_west",
    "fromM": 416.1555555553992,
    "toM": 46858.89938071037,
    "from": "kincaid_st",
    "to": "harborview_i5",
    "length": 569.8537553196643,
    "startNode": 323078227,
    "endNode": 323078264,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 165.425103237716,
    "exitBearing": 173.86489353442371,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 SOUTH / EVERETT / SEATTLE",
    "name": "I-5 SOUTH / EVERETT / SEATTLE HIGHWAY LINK"
  },
  {
    "id": "kincaid_i5_sb_entry_from_east",
    "fromM": 475.0625357900391,
    "toM": 46858.89938071037,
    "from": "kincaid_st",
    "to": "harborview_i5",
    "length": 628.4409903681286,
    "startNode": 3705722356,
    "endNode": 323078264,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 270.6401638536555,
    "exitBearing": 173.86489353442371,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 SOUTH / EVERETT / SEATTLE",
    "name": "I-5 SOUTH / EVERETT / SEATTLE HIGHWAY LINK"
  },
  {
    "id": "kincaid_i5_nb_entry_from_west",
    "fromM": 486.1127791335656,
    "toM": 45842.408361965274,
    "from": "kincaid_st",
    "to": "harborview_i5",
    "length": 537.1013475239021,
    "startNode": 434855506,
    "endNode": 323067855,
    "fromDir": 1,
    "joinDir": -1,
    "bearing": 100.81476592723534,
    "exitBearing": 334.547920886841,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 NORTH / BURLINGTON / BELLINGHAM",
    "name": "I-5 NORTH / BURLINGTON / BELLINGHAM HIGHWAY LINK"
  },
  {
    "id": "kincaid_i5_nb_exit_east",
    "fromM": 46689.9802809317,
    "toM": 486.1127791335656,
    "from": "harborview_i5",
    "to": "kincaid_st",
    "length": 404.9731943429497,
    "startNode": 323078273,
    "endNode": 434855506,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 359.14036185308197,
    "exitBearing": 280.8147581795987,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 226  KINCAID ST / SKAGIT VALLEY HOSPITAL",
    "name": "EXIT 226  KINCAID ST / SKAGIT VALLEY HOSPITAL HIGHWAY LINK"
  },
  {
    "id": "kincaid_i5_nb_entry_from_east",
    "fromM": 486.1127791335656,
    "toM": 45842.408361965274,
    "from": "kincaid_st",
    "to": "harborview_i5",
    "length": 537.1013475239021,
    "startNode": 434855506,
    "endNode": 323067855,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 100.81476592723534,
    "exitBearing": 334.547920886841,
    "automatic": false,
    "roundabout": false,
    "label": "I-5 NORTH / BURLINGTON / BELLINGHAM",
    "name": "I-5 NORTH / BURLINGTON / BELLINGHAM HIGHWAY LINK"
  }
]);
  // END GENERATED KINCAID_INTERCHANGE CONNECTIONS
  // BEGIN GENERATED EXIT2A_INTERCHANGE CONNECTIONS
  RAMP_CONNECTIONS = RAMP_CONNECTIONS.concat([
  {
    "id": "exit2a_hwy99_nb_exit_east",
    "fromM": 37607.822222222836,
    "toM": 316.5348760412734,
    "from": "peacearch_vgh",
    "to": "eighth_ave",
    "length": 675.7256188877287,
    "startNode": 6415471668,
    "endNode": 8688161448,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 5.148305984114283,
    "exitBearing": 55.012141880796534,
    "automatic": false,
    "roundabout": true,
    "label": "EXIT 2A  8 AVENUE / 176 ST / CLOVERDALE",
    "name": "EXIT 2A  8 AVENUE / 176 ST / CLOVERDALE ROUNDABOUT"
  },
  {
    "id": "exit2a_hwy99_nb_exit_west",
    "fromM": 37607.822222222836,
    "toM": 210.3500000006664,
    "from": "peacearch_vgh",
    "to": "eighth_ave",
    "length": 824.9295527225603,
    "startNode": 6415471668,
    "endNode": 268713079,
    "fromDir": 1,
    "joinDir": -1,
    "bearing": 5.148305984114283,
    "exitBearing": 259.7026612574284,
    "automatic": false,
    "roundabout": true,
    "label": "EXIT 2A  8 AVENUE / 176 ST / CLOVERDALE",
    "name": "EXIT 2A  8 AVENUE / 176 ST / CLOVERDALE ROUNDABOUT"
  },
  {
    "id": "exit2a_hwy99_sb_exit_east",
    "fromM": 38708.08233462495,
    "toM": 119.96066678508325,
    "from": "peacearch_vgh",
    "to": "eighth_ave",
    "length": 935.8705700770519,
    "startNode": 761140627,
    "endNode": 2320116455,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 161.73147851130003,
    "exitBearing": 74.08643071582976,
    "automatic": false,
    "roundabout": false,
    "label": "EXIT 2A  8 AVENUE / 176 ST / CLOVERDALE",
    "name": "EXIT 2A  8 AVENUE / 176 ST / CLOVERDALE HIGHWAY LINK"
  },
  {
    "id": "exit2a_hwy99_sb_entry_from_east",
    "fromM": 72.94643315869547,
    "toM": 37914.676205765776,
    "from": "eighth_ave",
    "to": "peacearch_vgh",
    "length": 677.0918767616354,
    "startNode": 356202733,
    "endNode": 250917138,
    "fromDir": -1,
    "joinDir": -1,
    "bearing": 268.2756353111861,
    "exitBearing": 158.13244060459803,
    "automatic": false,
    "roundabout": true,
    "label": "HWY 99 SOUTH / PEACE ARCH",
    "name": "HWY 99 SOUTH / PEACE ARCH ROUNDABOUT"
  },
  {
    "id": "exit2a_hwy99_nb_entry_from_east",
    "fromM": 688.8642162593777,
    "toM": 38761.288587550756,
    "from": "eighth_ave",
    "to": "peacearch_vgh",
    "length": 888.3972545448313,
    "startNode": 268713081,
    "endNode": 290038629,
    "fromDir": -1,
    "joinDir": 1,
    "bearing": 278.7099504595059,
    "exitBearing": 336.7067739829414,
    "automatic": false,
    "roundabout": true,
    "label": "HWY 99 NORTH / VANCOUVER",
    "name": "HWY 99 NORTH / VANCOUVER ROUNDABOUT"
  },
  {
    "id": "exit2a_hwy99_sb_entry_from_west",
    "fromM": 0.02567134970986699,
    "toM": 37914.676205765776,
    "from": "eighth_ave",
    "to": "peacearch_vgh",
    "length": 630.1916786821771,
    "startNode": 356202780,
    "endNode": 250917138,
    "fromDir": 1,
    "joinDir": -1,
    "bearing": 33.40467901497443,
    "exitBearing": 158.13244060459803,
    "automatic": false,
    "roundabout": true,
    "label": "HWY 99 SOUTH / PEACE ARCH",
    "name": "HWY 99 SOUTH / PEACE ARCH ROUNDABOUT"
  },
  {
    "id": "exit2a_hwy99_nb_entry_from_west",
    "fromM": 316.5348760412734,
    "toM": 38761.288587550756,
    "from": "eighth_ave",
    "to": "peacearch_vgh",
    "length": 542.2150495172897,
    "startNode": 8688161448,
    "endNode": 290038629,
    "fromDir": 1,
    "joinDir": 1,
    "bearing": 55.359059854784505,
    "exitBearing": 336.7067739829414,
    "automatic": false,
    "roundabout": true,
    "label": "HWY 99 NORTH / VANCOUVER",
    "name": "HWY 99 NORTH / VANCOUVER ROUNDABOUT"
  }
]);
  // END GENERATED EXIT2A_INTERCHANGE CONNECTIONS
  // Preserve each original named destination through its connecting pavement.
  var rampChoiceTemplates = {};
  RAMP_CONNECTIONS.forEach(function (r) {
    var source = STAGES[r.from], key = r.from + '>' + r.to;
    var template = rampChoiceTemplates[key];
    if (r.automatic) template = {label:r.label,entry:{dir:r.joinDir,forceDir:true}};
    if (!template) {
      var old = source.forks.find(function (f) { return f.left === r.to || f.right === r.to; });
      // A surveyed interchange may be a NEW choice (2026-09-17: I-5 exits 256
      // and 230). It then supplies its own label and merge direction instead
      // of inheriting an original menu entry; original choices are untouched.
      if (!old && r.label && r.joinDir) template = rampChoiceTemplates[key] =
        { label: r.label, entry: { dir: r.joinDir, forceDir: true } };
      else if (!old) throw new Error('Missing original ramp choice ' + key);
    }
    if (!template) {
      var side = old.left === r.to ? 'left' : 'right';
      template = rampChoiceTemplates[key] = { label: old[side + 'Label'], entry: old[side + 'Entry'] };
      old[side] = null; old[side + 'Label'] = 'CONTINUE ' + source.name;
      delete old[side + 'Entry'];
      var remaining = side === 'left' ? 'right' : 'left';
      old.turn = old[remaining + 'Turn'] || old.turn;
      if (!old.left && !old.right) source.forks.splice(source.forks.indexOf(old), 1);
    }
    var existing = !r.automatic && source.forks.find(function(f){
      return !f.automatic && f.metres === r.fromM && f.fromDir === r.fromDir && !f.right &&
        (r.roundabout ? f.roundabout : (!f.roundabout && f.departureBearing !== undefined && f.pairedNode === r.startNode));
    });
    var label = r.label || template.label;
    if (existing) {
      // Two movements leaving the same physical node (a roundabout's exits, or
      // the two turns at the signal an exit ramp ends at) are one prompt.
      existing.right = r.id; existing.rightDestination = r.to;
      existing.rightLabel = label; existing.rightLegacyLabel = template.label;
      existing.rightEntry = {dir:1,lockDir:true}; existing.pairedNode = r.startNode;
      existing.prompt = r.roundabout ? 'ROUNDABOUT - CHOOSE EXIT' : 'EXIT - CHOOSE';
    } else source.forks.push({ metres: r.fromM, left: r.id, right: null,
      leftDestination: r.to, fromDir: r.fromDir,
      turn: r.turn || ['N','E','S','W'][Math.round(r.bearing/90)%4], departureBearing: r.bearing,
      roundabout: !!r.roundabout, automatic: !!r.automatic,
      leftLabel: label, leftLegacyLabel: template.label, rightLabel: 'CONTINUE ' + source.name,
      prompt: label + ' - CHOOSE', leftEntry: { dir: 1, lockDir: true },
      pairedNode: r.roundabout ? undefined : r.startNode });
    STAGES[r.id] = { id: r.id, name: r.name, dest: STAGES[r.to].dest,
      connector: true, roundabout: !!r.roundabout, oneWay: 1, checkpoints: [], forks: [{
        metres: r.length, left: r.to, right: null, automatic: true,
        turn: r.exitBearing !== undefined ? ['N','E','S','W'][Math.round(r.exitBearing/90)%4] : (r.joinDir ? 'S' : 'E'), leftLabel: template.label,
        rightLabel: 'CONTINUE', prompt: 'RAMP END',
        leftEntry: r.joinDir ? { dir: r.joinDir, forceDir: true, lockDir: true } : template.entry
      }] };
  });
  var VERIFIED_JUNCTIONS = [
    { a: 'baker_stjoe', b: 'hannegan_rd', node: 3438475848,
      aM: 16502.891, bM: 0.386 },
    { a: 'baker_stjoe', b: 'church_mtn_rd', node: 37091842,
      aM: 28984.740, bM: 0.061 },
    { a: 'baker_stjoe', b: 'smith_rd', node: 37102784,
      aM: 77139.067, bM: 0 },
    { a: 'baker_stjoe', b: 'kelly_rd', node: 37065677,
      aM: 79371.979, bM: 0.074 },
    { a: 'baker_stjoe', b: 'noon_rd', node: 37102540,
      aM: 85297.660, bM: 3340 },
    { a: 'baker_stjoe', b: 'dewey_rd', node: 37087679,
      aM: 88021.380, bM: 0.144 },
    { a: 'smith_rd', b: 'noon_rd', node: 37142530,
      aM: 6851.177, bM: 22.883 },
    { a: 'hemmi_rd', b: 'guide_sr539', node: 37124087,
      aM: 10100, bM: 8517.667 },
    { a: 'lynden_vgh', b: 'lynden_west', node: 37136633,
      aM: 20305.200, bM: 0 },
    { a: 'everson_north', b: 'lynden_west', node: 37072467,
      // Shipped SR-546 ends 10.9m short of the shared node. Its last sample
      // and SR-9's rounded corner are 13.73m apart inside the junction apron.
      aM: 15542.733, bM: 12880, maxGapM: 14 },
    { a: 'lynden_west', b: 'guide_sr539', node: 37136633,
      aM: 0, bM: 19895.200 },
    { a: 'harborview_i5', b: 'i5_north_peacearch', node: 37031632,
      aM: 0, bM: 0.256 },
    // At Deming SR-9 briefly shares Baker's pavement. Use the actual
    // branching node, not the unrelated start of its surveyed polyline.
    { a: 'baker_stjoe', b: 'nooksack_sr9', node: 8063974194,
      aM: 68055.180, bM: 1042.542 },
    { a: 'baker_stjoe', b: 'everson_north', node: 4761223773,
      aM: 75294.441, bM: 0.029 },
    { a: 'nooksack_sr9', b: 'skagit_sr20', node: 3689607706,
      aM: 38500, bM: 0.409 },
    { a: 'skagit_sr20', b: 'chuckanut_sr11', node: 434859212,
      aM: 7950.267, bM: 0 },
    // These routes overlap. Handoffs belong at the entrance to that shared
    // pavement, never at matching fractions of differently sized routes.
    { a: 'fraser_vgh', b: 'sumas_abbotsford', node: 4663761491,
      aM: 0, bM: 25300 },
    { a: 'fraser_vgh', b: 'lynden_vgh', node: 867168706,
      aM: 26998.084, bM: 31375.350 },
    { a: 'everson_north', b: 'sumas_north', node: 37072364,
      aM: 10295.458, bM: 10295.458 }
  ];
  // A real circulating approach replaces the earlier same-node handoff.
  // Keep the original menu identity via rampChoiceTemplates, while the
  // road-to-road graph now uses both measured ends of the driven connector.
  VERIFIED_JUNCTIONS = VERIFIED_JUNCTIONS.filter(function(j){
    return !RAMP_CONNECTIONS.some(function(r){return !r.automatic &&
      ((r.from===j.a&&r.to===j.b)||(r.from===j.b&&r.to===j.a));});
  });
  RAMP_CONNECTIONS.forEach(function (r) {
    VERIFIED_JUNCTIONS.push(
      { a: r.from, b: r.id, aM: r.fromM, bM: 0, node: r.startNode, bToA: false },
      { a: r.id, b: r.to, aM: r.length, bM: r.toM, node: r.endNode, bToA: false });
  });
  STAGES.vanwyck_rd.forks[1].logical = true;
  VERIFIED_JUNCTIONS.push({a:'baker_stjoe',b:'vanwyck_rd',aM:85066.73313591792,bM:0,node:37084937});
  STAGES.vanwyck_rd.forks.push({metres:1818.1142857145092,left:'dewey_rd',right:null,turn:'S',
    prompt:'DEWEY ROAD - CHOOSE',leftLabel:'DEWEY RD  SR-542',rightLabel:'CONTINUE VAN WYCK',leftEntry:{dir:-1}});
  VERIFIED_JUNCTIONS.push(
    {a:'dewey_rd',b:'vanwyck_rd',aM:2260,bM:1818.1142857145092,node:37084867},
    {a:'everson_north',b:'polerd_west',aM:10295.457692533635,bM:14280,node:37072364},
    {a:'kendall_sr547',b:'sumas_north',aM:17180,bM:21200,node:11457640733});
  // SUMAS BORDER JUNCTION. OSM node 11457640733 (Cherry Street / West Front
  // Street) is ONE three-way intersection: sr9_north ends there at 21200 m,
  // kendall_sr547 ends there at 17180 m, and sumas_abbotsford -- a compound
  // route that begins at Kendall on the same SR-547 pavement -- passes 4.39 m
  // from it at station 17222.42 before crossing the 49th parallel at 18301 m.
  // The old frac 0.08 entries landed the rig ~15 km back at Kendall and the
  // physical planner reached Abbotsford via Everson/Lynden/Fraser instead.
  // Measured 2026-09-17: _out/sumas-shared-node.json, _out/sumas-border-pins.json.
  STAGES.kendall_sr547.forks.forEach(function (f) {
    if (f.left !== 'sumas_north' || f.right !== null) return;
    f.right = 'sumas_abbotsford';
    f.rightLabel = 'CHERRY ST NORTH  SUMAS CROSSING / ABBOTSFORD';
    f.leftTurn = f.turn; f.rightTurn = 'N';
    f.pairedNode = 11457640733;
    f.rightEntry = { dir: 1 };
  });
  VERIFIED_JUNCTIONS.push(
    {a:'sumas_north',b:'sumas_abbotsford',aM:21200,bM:17222.42200176426,node:11457640733},
    {a:'kendall_sr547',b:'sumas_abbotsford',aM:17180,bM:17222.42200176426,node:11457640733,bToA:false});
  // GUIDE / MERIDIAN ALIAS SEAM (2026-09-17). guide_sr539 is the same Meridian
  // Street pavement as the first 24.5 km of lynden_vgh; its south end is
  // OSM node 5213266529, 410.81 m up lynden_vgh (0.18 m apart), 400 m north
  // of the I-5 exit 256 ramps installed above. Without this seam every Guide
  // county road reached I-5 by Smith/Noon/Baker/Sunset (20 km for 3.5 km).
  STAGES.guide_sr539.forks.push({metres:0, left:'lynden_vgh', right:null, turn:'S', fromDir:-1,
    prompt:'MERIDIAN SOUTH - CHOOSE', leftLabel:'MERIDIAN ST SOUTH  I-5 / BELLINGHAM',
    rightLabel:'CONTINUE GUIDE', leftEntry:{dir:-1, forceDir:true}});
  STAGES.lynden_vgh.forks.push({metres:410.8111111111321, left:'guide_sr539', right:null, turn:'N', fromDir:1,
    prompt:'GUIDE MERIDIAN - CHOOSE', leftLabel:'SR-539 GUIDE MERIDIAN  NORTH / LYNDEN',
    rightLabel:'CONTINUE MERIDIAN  HWY 13 / VANCOUVER', leftEntry:{dir:1, forceDir:true}});
  VERIFIED_JUNCTIONS.push({a:'guide_sr539',b:'lynden_vgh',aM:0,bM:410.8111111111321,node:5213266529,cost:30});
  // MERIDIAN CORRIDOR MIRROR (2026-09-17). lynden_vgh carries the same county
  // junctions as guide_sr539 at the same shared OSM nodes (measured stations,
  // gap 0.00 m). One-way rows: a player on the Meridian/BC corridor gets the
  // same county choices; each county road keeps its single existing Guide arm.
  [
    ['kline_rd', 3670.000000000016, 3400, 37110728, 'KLINE ROAD - CHOOSE', 'KLINE RD  EAST', {dir:-1}],
    ['kelly_rd', 4071.11111111069, 11660, 37065746, 'KELLY ROAD - CHOOSE', 'KELLY RD  EAST', {dir:-1}],
    ['smith_rd', 5689.999999999227, 13260, 37132995, 'SMITH ROAD - CHOOSE', 'SMITH RD  EAST', {dir:-1}],
    ['hemmi_rd', 8930.000000000016, 10100, 37124087, 'HEMMI ROAD - CHOOSE', 'HEMMI RD  EAST', {dir:-1}]
  ].forEach(function (row) {
    STAGES.lynden_vgh.forks.push({metres:row[1], left:row[0], right:null, turn:'E',
      prompt:row[4], leftLabel:row[5], rightLabel:'CONTINUE MERIDIAN', leftEntry:row[6]});
    VERIFIED_JUNCTIONS.push({a:'lynden_vgh', b:row[0], aM:row[1], bM:row[2], node:row[3], bToA:false, cost:30});
  });
  STAGES.lynden_vgh.forks.push({metres:7310.000000000016, left:'axton_west', right:'axton_west',
    leftTurn:'W', rightTurn:'E', prompt:'AXTON ROAD - CHOOSE',
    leftLabel:'AXTON ROAD WEST', rightLabel:'AXTON ROAD EAST',
    leftEntry:{dir:1,forceDir:true}, rightEntry:{dir:-1,forceDir:true}});
  VERIFIED_JUNCTIONS.push({a:'lynden_vgh', b:'axton_west', aM:7310.000000000016, bM:5565.10881729438, node:37067088, bToA:false, cost:30});
  // Short terminal sutures retain all preceding county road samples.
  STAGES.smith_rd.forks.push({metres:13260, left:'guide_sr539', right:'guide_sr539',
    leftTurn:'N', rightTurn:'S', prompt:'GUIDE MERIDIAN - CHOOSE',
    leftLabel:'GUIDE NORTH  LYNDEN', rightLabel:'GUIDE SOUTH  BELLINGHAM',
    leftEntry:{dir:1,forceDir:true}, rightEntry:{dir:-1,forceDir:true}});
  STAGES.guide_sr539.forks.push({metres:5281.6005342181925, left:'smith_rd', right:null, turn:'E',
    prompt:'SMITH ROAD - CHOOSE',leftLabel:'SMITH RD  EAST',rightLabel:'CONTINUE GUIDE',leftEntry:{dir:-1}});
  VERIFIED_JUNCTIONS.push({a:'smith_rd',b:'guide_sr539',aM:13260,bM:5281.6005342181925,node:37132995});
  STAGES.kelly_rd.forks.push({metres:11660, left:'guide_sr539', right:'guide_sr539',
    leftTurn:'N', rightTurn:'S', prompt:'GUIDE MERIDIAN - CHOOSE',
    leftLabel:'GUIDE NORTH  LYNDEN', rightLabel:'GUIDE SOUTH  BELLINGHAM',
    leftEntry:{dir:1,forceDir:true}, rightEntry:{dir:-1,forceDir:true}});
  STAGES.guide_sr539.forks.push({metres:3659.0777777780186, left:'kelly_rd', right:null, turn:'E',
    prompt:'KELLY ROAD - CHOOSE',leftLabel:'KELLY RD  EAST',rightLabel:'CONTINUE GUIDE',leftEntry:{dir:-1}});
  VERIFIED_JUNCTIONS.push({a:'kelly_rd',b:'guide_sr539',aM:11660,bM:3659.0777777780186,node:37065746});
  STAGES.kline_rd.forks.push({metres:3400, left:'guide_sr539', right:'guide_sr539',
    leftTurn:'N', rightTurn:'S', prompt:'GUIDE MERIDIAN - CHOOSE',
    leftLabel:'GUIDE NORTH  LYNDEN', rightLabel:'GUIDE SOUTH  BELLINGHAM',
    leftEntry:{dir:1,forceDir:true}, rightEntry:{dir:-1,forceDir:true}});
  STAGES.guide_sr539.forks.push({metres:3258.3333333335963, left:'kline_rd', right:null, turn:'E',
    prompt:'KLINE ROAD - CHOOSE',leftLabel:'KLINE RD  EAST',rightLabel:'CONTINUE GUIDE',leftEntry:{dir:-1}});
  VERIFIED_JUNCTIONS.push({a:'kline_rd',b:'guide_sr539',aM:3400,bM:3258.3333333335963,node:37110728});
  // Original distant menu choices now reach these real intermediate roads.
  // Evidence: county_shared_junctions.json; no unrelated road stations moved.
  STAGES.kendall_sr547.forks.push({metres:6235.072560583708,left:'southpass_rd',right:null,turn:'W',
    prompt:'SOUTH PASS ROAD - CHOOSE',leftLabel:'SOUTH PASS ROAD WEST',rightLabel:'CONTINUE SR-547',leftEntry:{dir:1}});
  STAGES.southpass_rd.forks.push({metres:0,left:'kendall_sr547',right:'kendall_sr547',
    leftTurn:'N',rightTurn:'S',prompt:'KENDALL ROAD / SR-547 - CHOOSE',
    leftLabel:'SR-547 NORTH  SUMAS',rightLabel:'SR-547 SOUTH  SR-542',
    leftEntry:{dir:1,forceDir:true},rightEntry:{dir:-1,forceDir:true}});
  VERIFIED_JUNCTIONS.push({a:'kendall_sr547',b:'southpass_rd',aM:6235.072560583708,bM:0,node:11458210161});
  STAGES.axton_west.forks.push({metres:5565.10881729438,left:'guide_sr539',right:'guide_sr539',
    leftTurn:'N',rightTurn:'S',prompt:'GUIDE MERIDIAN - CHOOSE',
    leftLabel:'GUIDE NORTH  LYNDEN',rightLabel:'GUIDE SOUTH  BELLINGHAM',
    leftEntry:{dir:1,forceDir:true},rightEntry:{dir:-1,forceDir:true}});
  STAGES.guide_sr539.forks.push({metres:6896.033333332802,left:'axton_west',right:'axton_west',
    leftTurn:'W',rightTurn:'E',prompt:'AXTON ROAD - CHOOSE',
    leftLabel:'AXTON ROAD WEST',rightLabel:'AXTON ROAD EAST',
    leftEntry:{dir:1,forceDir:true},rightEntry:{dir:-1,forceDir:true}});
  VERIFIED_JUNCTIONS.push({a:'axton_west',b:'guide_sr539',aM:5565.10881729438,bM:6896.033333332802,node:37067088});
  // BEGIN GENERATED TWO-WAY COUNTY APPROACHES
  [
  {
    "id": "silverlake_approach",
    "host": "silverlake_rd",
    "name": "SILVER LAKE ROAD APPROACH",
    "length": 638.7781330369945,
    "bakerM": 49816.978738591795,
    "hostM": 0.21708416380110257,
    "bakerNode": 37150244,
    "hostNode": 37150274,
    "hostDir": 1
  },
  {
    "id": "britton_approach",
    "host": "whatcom_lakes",
    "name": "BRITTON ROAD APPROACH",
    "length": 573.1900000836582,
    "bakerM": 86905.21359976174,
    "hostM": 11149.217162190762,
    "bakerNode": 3662269463,
    "hostNode": 37123975,
    "hostDir": -1
  }
].forEach(function(r){
    // A small two-way street fills a missing asset interval. The original
    // destination menus remain intact and the physical planner drives here.
    STAGES[r.id]={id:r.id,name:r.name,dest:STAGES[r.host].dest,connector:true,streetConnection:r,
      twoWayConnector:true,checkpoints:[],forks:[
        {metres:0,fromDir:-1,left:'baker_stjoe',right:null,turn:'W',
          automatic:true,leftLabel:'SR-542 / MOUNT BAKER HIGHWAY',rightLabel:'CONTINUE',
          leftEntry:{dir:1}},
        {metres:r.length,fromDir:1,left:r.host,right:null,automatic:true,turn:r.hostDir>0?'N':'S',
          leftLabel:STAGES[r.host].name,rightLabel:'CONTINUE',leftEntry:{dir:r.hostDir}}
      ]};
    var original=STAGES.baker_stjoe.forks.find(function(f){return f.left===r.host||f.right===r.host;});
    if(!original)throw new Error('Missing original county approach choice '+r.id);
    var side=original.left===r.host?'left':'right';
    original[side]=r.id;original[side+'Destination']=r.host;
    original[side+'Entry']={dir:1};original.metres=r.bakerM;
    STAGES[r.host].forks.push({metres:r.hostM,fromDir:-r.hostDir,left:r.id,right:null,
      turn:r.hostDir>0?'S':'N',prompt:'SR-542 APPROACH - CHOOSE',
      leftLabel:'SR-542 / MOUNT BAKER HIGHWAY',rightLabel:'CONTINUE',leftEntry:{dir:-1}});
    VERIFIED_JUNCTIONS.push(
      {a:'baker_stjoe',b:r.id,aM:r.bakerM,bM:0,node:r.bakerNode},
      {a:r.id,b:r.host,aM:r.length,bM:r.hostM,node:r.hostNode});
  });
  // END GENERATED TWO-WAY COUNTY APPROACHES
  // WHISTLER / OAK STREET JUNCTION (2026-09-17). whistler_vgh and
  // peacearch_vgh both end on Oak Street node 571700365 (last samples 6.5 m
  // short of it on each, 5.6 m apart, heights 54.0 / 53.5 m). One surveyed
  // node, both ends, so the Sea-to-Sky corridor is part of the road graph
  // instead of an island: a Whistler run can be redispatched anywhere the
  // rest of the network reaches, and the graph journeys cover it.
  STAGES.whistler_vgh.forks = [
    { metres: 124206.4, left: 'peacearch_vgh', right: null, turn: 'S', fromDir: 1,
      prompt: 'OAK STREET - CHOOSE', leftLabel: 'OAK ST SOUTH  BC-99 / BORDER',
      rightLabel: 'CONTINUE  VGH', leftEntry: { dir: -1, forceDir: true } }
  ];
  STAGES.peacearch_vgh.forks.push(
    { metres: 83712, left: 'whistler_vgh', right: null, turn: 'N', fromDir: 1,
      prompt: 'OAK STREET - CHOOSE', leftLabel: '12TH AVE WEST  GRANVILLE / SEA-TO-SKY',
      rightLabel: 'CONTINUE  VGH', leftEntry: { dir: -1, forceDir: true } });
  VERIFIED_JUNCTIONS.push({a:'whistler_vgh', b:'peacearch_vgh', aM:124206.4, bM:83712, node:571700365});
  // EXIT 73 / 264 STREET (2026-09-18). fraser_vgh leaves Highway 1 here for
  // 264 Street and the Fraser Highway; transcanada_vgh begins on the same
  // node (7352326608, its sample 0 is 0.12 m from it; fraser_vgh passes it
  // at 22114.2 m, 2.75 m off its own line). Westbound the choice is HIGHWAY
  // 1 WEST (the Port Mann) or 264 STREET / 22114.2SER HIGHWAY (continue); an
  // eastbound Trans-Canada driver arrives on fraser_vgh backwards toward
  // Abbotsford, which is the same Highway 1 pavement.
  STAGES.fraser_vgh.forks = STAGES.fraser_vgh.forks || [];
  STAGES.fraser_vgh.forks.push(
    { metres: 22114.2, left: 'transcanada_vgh', right: null, turn: 'W',
      prompt: 'EXIT 73 / 264 STREET - CHOOSE', leftLabel: 'HWY 1 WEST  PORT MANN / VANCOUVER',
      rightLabel: '264 ST  22114.2SER HWY / VGH', leftEntry: { dir: 1, forceDir: true } });
  STAGES.transcanada_vgh.forks.push(
    { metres: 0, left: 'fraser_vgh', right: null, fromDir: -1, turn: 'E', automatic: true,
      prompt: 'HIGHWAY 1 EAST', leftLabel: 'HWY 1 EAST  ABBOTSFORD',
      rightLabel: 'CONTINUE', leftEntry: { dir: -1, forceDir: true } });
  VERIFIED_JUNCTIONS.push(
    {a:'fraser_vgh', b:'transcanada_vgh', aM:22114.2, bM:0, node:7352326608, maxGapM:4});
  // GRANDVIEW DIVERGENCE (2026-09-18): transcanada_vgh leaves Highway 1 for
  // the exit 28 ramp at 44293.1 m; hwy1_northshore begins on that node
  // (12433372134). Westbound: stay on Highway 1 for the Second Narrows and
  // the North Shore, or take Grandview for 12th Avenue and VGH.
  STAGES.transcanada_vgh.forks.push(
    { metres: 44293.1, left: 'hwy1_northshore', right: null, turn: 'N', fromDir: 1,
      prompt: 'GRANDVIEW EXIT - CHOOSE', leftLabel: 'HWY 1  SECOND NARROWS / NORTH SHORE',
      rightLabel: 'GRANDVIEW HWY  12TH AVE / VGH', leftEntry: { dir: 1, forceDir: true } });
  STAGES.hwy1_northshore.forks.push(
    { metres: 0, left: 'transcanada_vgh', right: null, fromDir: -1, turn: 'E', automatic: true,
      prompt: 'HIGHWAY 1 EAST', leftLabel: 'HWY 1 EAST  PORT MANN / ABBOTSFORD',
      rightLabel: 'CONTINUE', leftEntry: { dir: -1, forceDir: true } });
  VERIFIED_JUNCTIONS.push(
    {a:'transcanada_vgh', b:'hwy1_northshore', aM:44293.1, bM:0, node:12433372134, maxGapM:4});
  // TAYLOR WAY (2026-09-18): the Upper Levels node 6389866052 that whistler_vgh
  // passes at 112306.8 m before its Taylor Way ramp; hwy1_northshore's last
  // sample is 19.63 m short of it (declared). Westbound: Highway 1 on to
  // Horseshoe Bay and the Sea-to-Sky (whistler_vgh driven backwards) or
  // Taylor Way down to the Lions Gate and VGH (whistler_vgh forwards). An
  // eastbound whistler driver gets the Second Narrows arm.
  STAGES.hwy1_northshore.forks.push(
    { metres: 16259.7, left: 'whistler_vgh', right: 'whistler_vgh', leftTurn: 'W', rightTurn: 'S', fromDir: 1,
      prompt: 'TAYLOR WAY - CHOOSE', leftLabel: 'HWY 1 WEST  HORSESHOE BAY / SEA-TO-SKY',
      rightLabel: 'TAYLOR WAY  LIONS GATE / VGH',
      leftEntry: { dir: -1, forceDir: true }, rightEntry: { dir: 1, forceDir: true } });
  STAGES.whistler_vgh.forks.push(
    { metres: 112306.8, left: 'hwy1_northshore', right: null, turn: 'E', fromDir: 1,
      prompt: 'UPPER LEVELS - CHOOSE', leftLabel: 'HWY 1 EAST  SECOND NARROWS / TRANS-CANADA',
      rightLabel: 'TAYLOR WAY  LIONS GATE / VGH', leftEntry: { dir: -1, forceDir: true } });
  VERIFIED_JUNCTIONS.push(
    {a:'hwy1_northshore', b:'whistler_vgh', aM:16259.7, bM:112306.8, node:6389866052, maxGapM:21});
  // 176 STREET / FRASER HIGHWAY (2026-09-17). pacific_hwy15 ends on OSM node
  // 5999499506 (last sample 8.7 m short); fraser_vgh passes it at 46622 m and
  // lynden_vgh at 51022.7 m on the same pavement (both turn from the Fraser
  // Highway onto 176 Street here). From the crossing the choice is EAST on
  // the Fraser Highway (fraser_vgh driven backwards, toward Langley and
  // Abbotsford) or NORTH on 176 (fraser_vgh forwards, SFPR and VGH). The
  // lynden_vgh row is one-way, like the Meridian mirror rows: a Lynden
  // corridor driver gets the prompt; county-side roads keep one arm.
  STAGES.pacific_hwy15.forks.push(
    { metres: 16808.4, left: 'fraser_vgh', right: 'fraser_vgh', leftTurn: 'E', rightTurn: 'N', fromDir: 1,
      prompt: 'FRASER HIGHWAY - CHOOSE', leftLabel: 'FRASER HWY EAST  LANGLEY / ABBOTSFORD',
      rightLabel: '176 ST NORTH  SFPR / VANCOUVER',
      leftEntry: { dir: -1, forceDir: true }, rightEntry: { dir: 1, forceDir: true } });
  STAGES.fraser_vgh.forks = STAGES.fraser_vgh.forks || [];
  STAGES.fraser_vgh.forks.push(
    { metres: 46622.0, left: 'pacific_hwy15', right: null, turn: 'S',
      prompt: '176 STREET - CHOOSE', leftLabel: '176 ST SOUTH  PACIFIC HWY CROSSING / I-5',
      rightLabel: 'CONTINUE  VGH', leftEntry: { dir: -1, forceDir: true } });
  STAGES.lynden_vgh.forks.push(
    { metres: 51022.7, left: 'pacific_hwy15', right: null, turn: 'S',
      prompt: '176 STREET - CHOOSE', leftLabel: '176 ST SOUTH  PACIFIC HWY CROSSING / I-5',
      rightLabel: 'CONTINUE  VGH', leftEntry: { dir: -1, forceDir: true } });
  // 8 AVENUE / 176 STREET (2026-09-18). eighth_ave ends on node 4902019743
  // (last sample 3.69 m short, declared); pacific_hwy15 passes it at
  // 3121.2 m. East end: NORTH on 176 (Cloverdale, Fraser Highway, VGH) or
  // SOUTH (the truck crossing, I-5). The pacific driver gets the westbound
  // arm to Highway 99 / White Rock.
  STAGES.eighth_ave.forks.push(
    { metres: 1963.5, left: 'pacific_hwy15', right: 'pacific_hwy15', leftTurn: 'N', rightTurn: 'S', fromDir: 1,
      prompt: '176 STREET - CHOOSE', leftLabel: '176 ST NORTH  CLOVERDALE / FRASER HWY',
      rightLabel: '176 ST SOUTH  PACIFIC HWY CROSSING / I-5',
      leftEntry: { dir: 1, forceDir: true }, rightEntry: { dir: -1, forceDir: true } });
  STAGES.pacific_hwy15.forks.push(
    { metres: 3121.2, left: 'eighth_ave', right: null, turn: 'W',
      prompt: '8 AVENUE - CHOOSE', leftLabel: '8 AVE WEST  HWY 99 / WHITE ROCK',
      rightLabel: 'CONTINUE  176 ST', leftEntry: { dir: -1, forceDir: true } });
  VERIFIED_JUNCTIONS.push(
    {a:'eighth_ave', b:'pacific_hwy15', aM:1963.5, bM:3121.2, node:4902019743, maxGapM:6});
  VERIFIED_JUNCTIONS.push(
    {a:'pacific_hwy15', b:'fraser_vgh', aM:16808.4, bM:46622.0, node:5999499506},
    // lynden_vgh's nearest station sits 3.6 m on the far side of the node from
    // pacific's last sample (8.7 m short of it): 14.95 m measured, declared.
    {a:'lynden_vgh', b:'pacific_hwy15', aM:51022.7, bM:16808.4, node:5999499506, bToA:false, cost:30, maxGapM:16});
  // BEGIN THE BELLINGHAM-NORTH GRID (Douglas, 2026-09-18) --------------------
  // "ordinary Hannegan" -- the farm-country Hannegan Road north from the Woburn
  // / SR-542 junction (OSM node 37073520), down through the dip (2nd Time
  // Computers, Cowden Gravel), up the hill to Bakerview and on past Van Wyck,
  // Kline, Kelly, the Smith roundabout, Hemmi and Pole Road to Lynden;
  // Bakerview Road from the Guide past James Street to east of Hannegan; and
  // the Irongate complex (Division, Iron Gate, Midway, Bakerview Spur). Every
  // junction below is a shared OSM node measured on both tracks
  // (_out/grid_junctions.py); the calibrator further down fills the forks.
  STAGES.hannegan_lynden = { id: 'hannegan_lynden', name: 'HANNEGAN ROAD', dest: 'LYNDEN',
    checkpoints: [{'mp': 0.08, 'name': 'BAKERVIEW', 'frac': true}, {'mp': 0.34, 'name': 'SMITH RD', 'frac': true}, {'mp': 0.52, 'name': 'HEMMI RD', 'frac': true}, {'mp': 0.7, 'name': 'POLE RD', 'frac': true}, {'mp': 0.97, 'name': 'LYNDEN', 'frac': true}],
    forks: [
      {'left': 'baker_stjoe', 'right': 'baker_stjoe', 'leftTurn': 'W', 'rightTurn': 'E', 'prompt': 'SR-542 / WOBURN - CHOOSE', 'leftLabel': 'SR-542 WEST  BELLINGHAM / ST JOSEPH', 'rightLabel': 'SR-542 EAST  DEMING / MT BAKER', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}, 'fromDir': -1},
      {'left': 'division_st', 'right': null, 'turn': 'W', 'prompt': 'DIVISION STREET - CHOOSE', 'leftLabel': 'DIVISION ST WEST  IRONGATE', 'rightLabel': 'CONTINUE HANNEGAN', 'leftEntry': {'dir': 1, 'forceDir': true}},
      {'left': 'midway_ln', 'right': null, 'turn': 'W', 'prompt': 'MIDWAY LANE - CHOOSE', 'leftLabel': 'MIDWAY LN WEST  IRONGATE', 'rightLabel': 'CONTINUE HANNEGAN', 'leftEntry': {'dir': -1, 'forceDir': true}},
      {'left': 'bakerview_rd', 'right': 'bakerview_rd', 'leftTurn': 'W', 'rightTurn': 'E', 'prompt': 'BAKERVIEW ROAD - CHOOSE', 'leftLabel': 'BAKERVIEW WEST  JAMES ST / THE GUIDE', 'rightLabel': 'BAKERVIEW EAST', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}},
      {'left': null, 'right': 'vanwyck_rd', 'turn': 'E', 'prompt': 'VAN WYCK ROAD - CHOOSE', 'rightLabel': 'VAN WYCK RD EAST  SR-542', 'leftLabel': 'CONTINUE HANNEGAN', 'rightEntry': {'dir': -1, 'forceDir': true}},
      {'left': 'kline_rd', 'right': null, 'turn': 'W', 'prompt': 'KLINE ROAD - CHOOSE', 'leftLabel': 'KLINE RD WEST  I-5', 'rightLabel': 'CONTINUE HANNEGAN', 'leftEntry': {'dir': 1, 'forceDir': true}},
      {'left': 'kelly_rd', 'right': 'kelly_rd', 'leftTurn': 'W', 'rightTurn': 'E', 'prompt': 'KELLY ROAD - CHOOSE', 'leftLabel': 'KELLY RD WEST  I-5', 'rightLabel': 'KELLY RD EAST  SR-542', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}},
      {'left': 'smith_rd', 'right': 'smith_rd', 'leftTurn': 'W', 'rightTurn': 'E', 'prompt': 'SMITH ROAD ROUNDABOUT - CHOOSE', 'leftLabel': 'SMITH RD WEST  I-5', 'rightLabel': 'SMITH RD EAST  SR-542', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}},
      {'left': 'hemmi_rd', 'right': 'hemmi_rd', 'leftTurn': 'W', 'rightTurn': 'E', 'prompt': 'HEMMI ROAD - CHOOSE', 'leftLabel': 'HEMMI RD WEST  THE GUIDE', 'rightLabel': 'HEMMI RD EAST  GOSHEN', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}},
      {'left': 'polerd_west', 'right': 'polerd_west', 'leftTurn': 'W', 'rightTurn': 'E', 'prompt': 'POLE ROAD SR-544 - CHOOSE', 'leftLabel': 'POLE RD WEST  THE GUIDE', 'rightLabel': 'POLE RD EAST  EVERSON', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}},
    ] };
  STAGES.bakerview_rd = { id: 'bakerview_rd', name: 'BAKERVIEW ROAD', dest: 'HANNEGAN',
    checkpoints: [{'mp': 0.06, 'name': 'THE GUIDE', 'frac': true}, {'mp': 0.35, 'name': 'JAMES ST', 'frac': true}, {'mp': 0.55, 'name': 'IRONGATE', 'frac': true}, {'mp': 0.73, 'name': 'HANNEGAN', 'frac': true}],
    forks: [
      {'left': 'guide_sr539', 'right': 'guide_sr539', 'leftTurn': 'S', 'rightTurn': 'N', 'prompt': 'GUIDE MERIDIAN - CHOOSE', 'leftLabel': 'GUIDE MERIDIAN SOUTH  BELLINGHAM', 'rightLabel': 'GUIDE MERIDIAN NORTH  LYNDEN', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}, 'fromDir': -1},
      {'left': 'irongate_rd', 'right': 'irongate_rd', 'leftTurn': 'S', 'rightTurn': 'N', 'prompt': 'IRON GATE ROAD - CHOOSE', 'leftLabel': 'IRON GATE RD SOUTH  DIVISION', 'rightLabel': 'IRON GATE RD NORTH', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}},
      {'left': 'bakerview_spur', 'right': 'bakerview_spur', 'leftTurn': 'S', 'rightTurn': 'N', 'prompt': 'BAKERVIEW SPUR - CHOOSE', 'leftLabel': 'BAKERVIEW SPUR SOUTH  DIVISION', 'rightLabel': 'BAKERVIEW SPUR NORTH', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}},
      {'left': 'hannegan_lynden', 'right': 'hannegan_lynden', 'leftTurn': 'S', 'rightTurn': 'N', 'prompt': 'HANNEGAN ROAD - CHOOSE', 'leftLabel': 'HANNEGAN SOUTH  SR-542', 'rightLabel': 'HANNEGAN NORTH  LYNDEN', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}},
    ] };
  STAGES.division_st = { id: 'division_st', name: 'DIVISION STREET', dest: 'IRONGATE',
    checkpoints: [{'mp': 0.5, 'name': 'IRONGATE', 'frac': true}],
    forks: [
      {'left': 'hannegan_lynden', 'right': 'hannegan_lynden', 'leftTurn': 'N', 'rightTurn': 'S', 'prompt': 'HANNEGAN ROAD - CHOOSE', 'leftLabel': 'HANNEGAN NORTH  BAKERVIEW', 'rightLabel': 'HANNEGAN SOUTH  SR-542', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}, 'fromDir': -1},
      {'left': null, 'right': 'bakerview_spur', 'turn': 'N', 'prompt': 'BAKERVIEW SPUR - CHOOSE', 'rightLabel': 'BAKERVIEW SPUR NORTH', 'leftLabel': 'CONTINUE DIVISION', 'rightEntry': {'dir': 1, 'forceDir': true}},
      {'left': 'irongate_rd', 'right': 'irongate_rd', 'leftTurn': 'S', 'rightTurn': 'N', 'prompt': 'IRON GATE ROAD - CHOOSE', 'leftLabel': 'IRON GATE RD SOUTH', 'rightLabel': 'IRON GATE RD NORTH  BAKERVIEW', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}},
    ] };
  STAGES.irongate_rd = { id: 'irongate_rd', name: 'IRON GATE ROAD', dest: 'BAKERVIEW',
    checkpoints: [{'mp': 0.22, 'name': 'DIVISION', 'frac': true}, {'mp': 0.65, 'name': 'BAKERVIEW', 'frac': true}],
    forks: [
      {'left': 'division_st', 'right': 'division_st', 'leftTurn': 'W', 'rightTurn': 'E', 'prompt': 'DIVISION STREET - CHOOSE', 'leftLabel': 'DIVISION ST WEST', 'rightLabel': 'DIVISION ST EAST  HANNEGAN', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}},
      {'left': 'midway_ln', 'right': 'midway_ln', 'leftTurn': 'W', 'rightTurn': 'E', 'prompt': 'MIDWAY LANE - CHOOSE', 'leftLabel': 'MIDWAY LN WEST', 'rightLabel': 'MIDWAY LN EAST  HANNEGAN', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}},
      {'left': 'bakerview_rd', 'right': 'bakerview_rd', 'leftTurn': 'W', 'rightTurn': 'E', 'prompt': 'BAKERVIEW ROAD - CHOOSE', 'leftLabel': 'BAKERVIEW WEST  THE GUIDE', 'rightLabel': 'BAKERVIEW EAST  HANNEGAN', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}},
    ] };
  STAGES.midway_ln = { id: 'midway_ln', name: 'MIDWAY LANE', dest: 'HANNEGAN',
    checkpoints: [{'mp': 0.5, 'name': 'IRONGATE', 'frac': true}],
    forks: [
      {'left': 'irongate_rd', 'right': 'irongate_rd', 'leftTurn': 'S', 'rightTurn': 'N', 'prompt': 'IRON GATE ROAD - CHOOSE', 'leftLabel': 'IRON GATE RD SOUTH  DIVISION', 'rightLabel': 'IRON GATE RD NORTH  BAKERVIEW', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}},
      {'left': 'bakerview_spur', 'right': 'bakerview_spur', 'leftTurn': 'S', 'rightTurn': 'N', 'prompt': 'BAKERVIEW SPUR - CHOOSE', 'leftLabel': 'BAKERVIEW SPUR SOUTH  DIVISION', 'rightLabel': 'BAKERVIEW SPUR NORTH  BAKERVIEW', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}},
      {'left': 'hannegan_lynden', 'right': 'hannegan_lynden', 'leftTurn': 'N', 'rightTurn': 'S', 'prompt': 'HANNEGAN ROAD - CHOOSE', 'leftLabel': 'HANNEGAN NORTH  BAKERVIEW', 'rightLabel': 'HANNEGAN SOUTH  SR-542', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}, 'fromDir': 1},
    ] };
  STAGES.bakerview_spur = { id: 'bakerview_spur', name: 'BAKERVIEW SPUR', dest: 'BAKERVIEW',
    checkpoints: [{'mp': 0.4, 'name': 'MIDWAY', 'frac': true}, {'mp': 0.8, 'name': 'BAKERVIEW', 'frac': true}],
    forks: [
      {'left': 'division_st', 'right': 'division_st', 'leftTurn': 'W', 'rightTurn': 'E', 'prompt': 'DIVISION STREET - CHOOSE', 'leftLabel': 'DIVISION ST WEST  IRON GATE', 'rightLabel': 'DIVISION ST EAST  HANNEGAN', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}, 'fromDir': -1},
      {'left': 'midway_ln', 'right': 'midway_ln', 'leftTurn': 'W', 'rightTurn': 'E', 'prompt': 'MIDWAY LANE - CHOOSE', 'leftLabel': 'MIDWAY LN WEST  IRON GATE', 'rightLabel': 'MIDWAY LN EAST  HANNEGAN', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}},
      {'left': 'bakerview_rd', 'right': 'bakerview_rd', 'leftTurn': 'W', 'rightTurn': 'E', 'prompt': 'BAKERVIEW ROAD - CHOOSE', 'leftLabel': 'BAKERVIEW WEST  THE GUIDE', 'rightLabel': 'BAKERVIEW EAST  HANNEGAN', 'leftEntry': {'dir': -1, 'forceDir': true}, 'rightEntry': {'dir': 1, 'forceDir': true}},
    ] };
  STAGES.baker_stjoe.forks.push({'left': 'hannegan_lynden', 'right': null, 'turn': 'N', 'prompt': 'HANNEGAN ROAD - CHOOSE', 'leftLabel': 'HANNEGAN RD NORTH  BAKERVIEW / LYNDEN', 'rightLabel': 'SR-542  CONTINUE', 'leftEntry': {'dir': 1, 'forceDir': true}});
  STAGES.guide_sr539.forks.push({'left': null, 'right': 'bakerview_rd', 'turn': 'E', 'prompt': 'BAKERVIEW ROAD - CHOOSE', 'rightLabel': 'BAKERVIEW RD EAST  IRONGATE / HANNEGAN', 'leftLabel': 'CONTINUE GUIDE MERIDIAN', 'rightEntry': {'dir': 1, 'forceDir': true}});
  STAGES.vanwyck_rd.forks.push({'left': 'hannegan_lynden', 'right': 'hannegan_lynden', 'leftTurn': 'N', 'rightTurn': 'S', 'prompt': 'HANNEGAN ROAD - CHOOSE', 'leftLabel': 'HANNEGAN NORTH  LYNDEN', 'rightLabel': 'HANNEGAN SOUTH  BAKERVIEW / SR-542', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}, 'fromDir': 1});
  STAGES.kline_rd.forks.push({'left': 'hannegan_lynden', 'right': 'hannegan_lynden', 'leftTurn': 'N', 'rightTurn': 'S', 'prompt': 'HANNEGAN ROAD - CHOOSE', 'leftLabel': 'HANNEGAN NORTH  LYNDEN', 'rightLabel': 'HANNEGAN SOUTH  BAKERVIEW / SR-542', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}});
  STAGES.kelly_rd.forks.push({'left': 'hannegan_lynden', 'right': 'hannegan_lynden', 'leftTurn': 'N', 'rightTurn': 'S', 'prompt': 'HANNEGAN ROAD - CHOOSE', 'leftLabel': 'HANNEGAN NORTH  LYNDEN', 'rightLabel': 'HANNEGAN SOUTH  BAKERVIEW / SR-542', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}});
  STAGES.smith_rd.forks.push({'left': 'hannegan_lynden', 'right': 'hannegan_lynden', 'leftTurn': 'N', 'rightTurn': 'S', 'prompt': 'HANNEGAN ROUNDABOUT - CHOOSE', 'leftLabel': 'HANNEGAN NORTH  LYNDEN', 'rightLabel': 'HANNEGAN SOUTH  BAKERVIEW / SR-542', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}});
  STAGES.hemmi_rd.forks.push({'left': 'hannegan_lynden', 'right': 'hannegan_lynden', 'leftTurn': 'N', 'rightTurn': 'S', 'prompt': 'HANNEGAN ROAD - CHOOSE', 'leftLabel': 'HANNEGAN NORTH  LYNDEN', 'rightLabel': 'HANNEGAN SOUTH  BAKERVIEW / SR-542', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}});
  STAGES.polerd_west.forks.push({'left': 'hannegan_lynden', 'right': 'hannegan_lynden', 'leftTurn': 'N', 'rightTurn': 'S', 'prompt': 'HANNEGAN ROAD - CHOOSE', 'leftLabel': 'HANNEGAN NORTH  LYNDEN', 'rightLabel': 'HANNEGAN SOUTH  BELLINGHAM', 'leftEntry': {'dir': 1, 'forceDir': true}, 'rightEntry': {'dir': -1, 'forceDir': true}});
  VERIFIED_JUNCTIONS.push(
    { a: 'baker_stjoe', b: 'hannegan_lynden', aM: 89888.225, bM: 0.0, node: 37073520 },
    { a: 'hannegan_lynden', b: 'division_st', aM: 704.867, bM: 0.105, node: 37128526 },
    { a: 'hannegan_lynden', b: 'midway_ln', aM: 1231.7, bM: 1100.0, node: 7324358282 },
    { a: 'hannegan_lynden', b: 'bakerview_rd', aM: 1514.577, bM: 3193.079, node: 37128531 },
    { a: 'hannegan_lynden', b: 'vanwyck_rd', aM: 3151.956, bM: 3440.0, node: 37128546, maxGapM: 12 },
    { a: 'hannegan_lynden', b: 'kline_rd', aM: 4331.078, bM: 241.444, node: 37128555 },
    { a: 'hannegan_lynden', b: 'smith_rd', aM: 6400.474, bM: 10126.776, node: 37142550, maxGapM: 24 },
    { a: 'hannegan_lynden', b: 'hemmi_rd', aM: 9726.778, bM: 6940.629, node: 37128629 },
    { a: 'hannegan_lynden', b: 'kelly_rd', aM: 4767.078, bM: 8509.185, node: 37065722 },
    { a: 'hannegan_lynden', b: 'polerd_west', aM: 12988.0, bM: 3079.214, node: 37080409 },
    { a: 'bakerview_rd', b: 'guide_sr539', aM: 0.133, bM: 427.567, node: 37087207, maxGapM: 9 },
    { a: 'bakerview_rd', b: 'irongate_rd', aM: 2398.489, bM: 1204.178, node: 37064062 },
    { a: 'bakerview_rd', b: 'bakerview_spur', aM: 2793.311, bM: 808.389, node: 37116283 },
    { a: 'division_st', b: 'irongate_rd', aM: 795.852, bM: 400.778, node: 37154764 },
    { a: 'division_st', b: 'bakerview_spur', aM: 401.053, bM: 0.0, node: 37147004 },
    { a: 'midway_ln', b: 'irongate_rd', aM: 199.926, bM: 804.556, node: 4512908001 },
    { a: 'midway_ln', b: 'bakerview_spur', aM: 602.9, bM: 397.222, node: 37146997, maxGapM: 7 });
  // END THE BELLINGHAM-NORTH GRID
  // WELLS CREEK ROAD AT THE FALLS (2026-09-18): one node-verified junction.
  STAGES.baker_stjoe.forks.push({ left: 'wellscreek_rd', right: null, turn: 'S', prompt: 'WELLS CREEK ROAD - CHOOSE',
    leftLabel: 'WELLS CREEK RD  NOOKSACK FALLS', rightLabel: 'SR-542  CONTINUE', leftEntry: { dir: 1, forceDir: true } });
  VERIFIED_JUNCTIONS.push({ a: 'baker_stjoe', b: 'wellscreek_rd', aM: 25931.952, bM: 0, node: 37101108 });
  VERIFIED_JUNCTIONS.forEach(function (j) {
    [[j.a, j.b, j.aM, j.bM, j.aToB], [j.b, j.a, j.bM, j.aM, j.bToA]].forEach(function (edge) {
      if (edge[4] === false) return;
      var from = edge[0], to = edge[1], stage = STAGES[from];
      var candidates = (stage.forks || (stage.fork ? [stage.fork] : []))
        .filter(function (f) { return !f.logical && (f.left === to || f.right === to); });
      if (candidates.length !== 1) {
        throw new Error('Ambiguous surveyed junction ' + from + '>' + to);
      }
      var fork = candidates[0], side = fork.left === to ? 'left' : 'right';
      var other = side === 'left' ? 'right' : 'left';
      if (fork[other] && fork[other] !== to && fork.pairedNode !== j.node) {
        var original = fork;
        fork = Object.assign({}, original);
        fork[other] = null;
        fork[other + 'Label'] = 'CONTINUE ' + stage.name;
        delete fork[other + 'Entry'];
        delete fork['entry' + (other === 'left' ? 'Left' : 'Right')];
        fork.prompt = fork[side + 'Label'] + ' - CHOOSE';
        original[side] = null;
        original[side + 'Label'] = 'CONTINUE ' + stage.name;
        delete original[side + 'Entry'];
        delete original['entry' + (side === 'left' ? 'Left' : 'Right')];
        original.prompt = original[other + 'Label'] + ' - CHOOSE';
        // Each half retains its own departure direction. An interchange's
        // two named destinations need not lead to the same compass quarter.
        fork.turn = fork[side + 'Turn'] || fork.turn;
        original.turn = original[other + 'Turn'] || original.turn;
        stage.forks.splice(stage.forks.indexOf(original) + 1, 0, fork);
      }
      fork.metres = edge[2];
      fork.junctionNode = j.node;
      // East and west onto ONE road share the physical node, but retain
      // their distinct directions. Calibrating one arm must not consume
      // or overwrite the other arm's explicit heading.
      ['left', 'right'].forEach(function (arm) {
        if (fork[arm] !== to) return;
        var old = fork[arm + 'Entry'] ||
          fork['entry' + (arm === 'left' ? 'Left' : 'Right')] ||
          STAGE_ENTRY[from + '>' + to] || {};
        var entry = Object.assign({}, old, {
          metres: edge[3], clear: 0, junctionNode: j.node
        });
        if (fork.left === fork.right) entry.forceDir = true;
        delete entry.mp; delete entry.frac;
        fork[arm + 'Entry'] = entry;
        if (arm === side) STAGE_ENTRY[from + '>' + to] = entry;
      });
    });
  });

  function forkMetres(track, fork) {
    return fork.metres != null ? fork.metres
      : fork.frac ? track.length * fork.mp : track.metresAtMilepost(fork.mp);
  }

  function forkWindowM(fork, speed) {
    var win = fork.windowM != null && isFinite(fork.windowM) ? fork.windowM : 320;
    if (/hannegan|church_mtn|southpass|silverlake/i.test(String(fork.left || '') + String(fork.right || ''))) win = Math.max(win, 520);
    /* TIME, NOT METRES (Douglas, 2026-09-18: "give the player a few more
     * seconds especially the faster they are going to pick the junctions").
     * The sign goes up at least fourteen seconds out at the current speed,
     * plus a car length of slack: 320 m was twelve seconds at 60 mph and
     * eight at 90, and a mountain junction was over before it was read. */
    if (speed != null && isFinite(speed)) win = Math.max(win, Math.abs(speed) * 14 + 80);
    return win;
  }

  // Adjacent ramp choices may share a signing window. Only the nearest usable
  // junction owns the keys this frame; array order must not erase an armed turn.
  function nextForkIndex(stage, track, metres, dir, taken, prevStage, grace) {
    var forks = stage.forks || (stage.fork ? [stage.fork] : []), best = -1, gap = Infinity;
    forks.forEach(function (f, i) {
      if ((taken && taken[i]) || f.automatic || (f.fromDir && f.fromDir !== dir)) return;
      if (grace > 0 && (grace > 80 ||
          ((!f.left || f.left === prevStage) && (!f.right || f.right === prevStage)))) return;
      var ahead = (forkMetres(track, f) - metres) * dir;
      if (ahead > 0 && ahead < forkWindowM(f, G.speed) && ahead < gap) { best = i; gap = ahead; }
    });
    return best;
  }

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
  /* MILEPOSTS, GOT RIGHT.
   *
   * Douglas caught a run that announced "PEACEHEALTH ST JOSEPH" and then ended
   * at the Glacier fire hall around MP 33.4. Two separate faults:
   *
   *   1. The label came from `G.stage.dest` — a property of the STAGE, which
   *      is always "PeaceHealth St Joseph" for baker_stjoe — instead of from
   *      the MISSION, which may legitimately finish at Glacier. Every screen
   *      now reads the mission.
   *
   *   2. The endpoints themselves were sloppy. Douglas: MP 0 is the I-5
   *      junction, and St Joseph is genuinely about MP -1 to -1.5, west of it.
   *      `transport_stjoe` was set to stop at MP 0.4 — short of the junction,
   *      let alone the hospital.
   *
   * The built track runs MP 57.20 down to MP -0.50, so the data does continue
   * past the interchange but stops roughly half a mile short of the hospital
   * doors. TRACK_END_MP records that honestly rather than pretending, and the
   * mission that claims to reach St Joseph runs to the end of the road we
   * actually have. Extending the extract the last half mile is in the roadmap.
   *
   * Reference mileposts, from Douglas and from the WSDOT table:
   *   57.26  Artist Point (WSDOT's own end of route)
   *   33.4   Glacier fire hall
   *   33.28  the meadow behind the post office — the helicopter L.Z.
   *   21     Deming, SR-9 junction
   *   15     Nugent's Corner
   *    0     I-5 junction
   *   -1.0   PeaceHealth St Joseph, give or take
   */
  /* The geometry now runs to the hospital doors. Fetching Bellingham's named
   * street network -- Sunset, the turn at Ellis, the approach past the medical
   * district -- extended the route from 92.86 km to 94.34 km and moved the far
   * end from MP -0.50 to MP -1.42, which is where Douglas said St Joseph was.
   * The build reports the last node as 9 m from the address.
   *
   * The old shortfall was never a data limit; it was that every extract had
   * been `ref`-based and city streets carry no ref, so Ellis was invisible. */
  var TRACK_END_MP = -0.83;     // the route now ends 22 m from the address
  var STJOE_MP = -0.83;         // and that is the hospital

  var MISSION = {
    transport_glacier: {
      bound: 'W',
      id: 'transport_glacier', kind: 'TRANSPORT', dir: 1, stage: 'baker_stjoe',
      name: 'TRANSPORT — SCENE TO GLACIER',
      fromScene: true, toMP: 33.4,
      dest: 'GLACIER FIRE HALL',
      brief: 'PATIENT LOADED. RUN IT DOWN TO THE HALL.'
    },
    transport_stjoe: {
      bound: 'W',
      id: 'transport_stjoe', kind: 'TRANSPORT', dir: 1, stage: 'baker_stjoe',
      name: 'TRANSPORT — SCENE TO ST JOSEPH',
      fromScene: true, toMP: TRACK_END_MP,
      dest: 'PEACEHEALTH ST JOSEPH', marathon: true,
      brief: 'LONG TRANSPORT. THE WHOLE MOUNTAIN.'
    },
    air_glacier: {
      bound: 'W',
      id: 'air_glacier', kind: 'AIR', dir: 1, stage: 'baker_stjoe',
      name: 'AIR TRANSFER — SCENE TO GLACIER L.Z.',
      fromScene: true, toMP: 33.28,
      dest: 'GLACIER L.Z.', maxYear: 1992,
      brief: 'BIRD IS INBOUND. MEET IT AT THE MEADOW.'
    },
    response_glacier: {
      bound: 'E',
      id: 'response_glacier', kind: 'RESPONSE', dir: -1, stage: 'baker_stjoe',
      name: 'RESPONSE — GLACIER TO THE SCENE',
      fromMP: 33.4, toScene: true,
      dest: 'THE SCENE',
      /* After load, the transport half goes back where the unit CAME FROM —
       * the hall — not the stage's default St Joseph label. */
      returnDest: 'GLACIER FIRE HALL',
      brief: 'TONED OUT. GET UP THERE.'
    },
    response_stjoe: {
      bound: 'E',
      id: 'response_stjoe', kind: 'RESPONSE', dir: -1, stage: 'baker_stjoe',
      name: 'RESPONSE — ST JOSEPH TO THE SCENE',
      fromMP: TRACK_END_MP, toScene: true,
      dest: 'THE SCENE', marathon: true,
      returnDest: 'PEACEHEALTH ST JOSEPH',
      brief: 'NO UNIT CLOSER. YOU ARE COMING FROM TOWN.'
    }
  };

  /* THE VIP CANADA RUNS.
   *
   * Not invented. Cascade Ambulance Service, out of Whatcom County, runs
   * transports into southern British Columbia, and the documented example is
   * this exact shape: a patient collected at PeaceHealth St Joseph and
   * delivered to Abbotsford Regional Hospital and Cancer Centre.
   *
   * Four ways out of the county, one way in to Vancouver. Douglas's synthesis
   * and it is the right structure — whichever crossing you take, everything
   * turns west and finishes going up OAK STREET, because Vancouver General
   * sits at Oak and 12th and BC 99 becomes Oak Street over the bridge. That
   * is branching approaches and a converging run-in, which is how OutRun's
   * stage tree worked.
   *
   * The Sumas crossing has two US-side approaches and Douglas wants both:
   * north at Kendall on SR-547, or the sneaky way — north out of MAPLE FALLS
   * at Der Storehausen and across on Pole Road (SR-544). Same border post,
   * different drive. */
  var CANADA = {
    vip_peacearch: {
      bound: 'N',
      id: 'vip_peacearch', kind: 'TRANSPORT', dir: 1,
      name: 'VIP — PEACE ARCH TO VANCOUVER GENERAL',
      stage: 'peacearch_vgh',
      /* Whole corridor — never fall through to Baker call MP as a "scene". */
      fromFrac: 0.03, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL', crossing: 'PEACE ARCH',
      clock: 0, vip: true,
      brief: 'I-5 NORTH. PEACE ARCH. THEN OAK STREET.'
    },
    /* POINT ROBERTS — the exclave premise. Real surveyed centreline
     * (track_point_roberts_vgh, ~37.6 km): Tyee border → Tsawwassen → Hwy 17 →
     * Massey → Richmond → Oak Street Bridge → VGH. */
    vip_point_roberts: {
      bound: 'N',
      id: 'vip_point_roberts', kind: 'TRANSPORT', dir: 1,
      name: 'VIP — POINT ROBERTS TO VGH',
      stage: 'point_roberts_vgh', fromMP: null, toMP: null,
      fromFrac: 0.03, toFrac: 0.99,
      dest: 'VANCOUVER GENERAL',
      crossing: 'POINT ROBERTS → TSAWWASSEN → RICHMOND → OAK',
      clock: 0, vip: true,
      brief: 'EXCLAVE CALL. NO HOSPITAL ON THE PENINSULA. NORTH THROUGH TSAWWASSEN. RICHMOND. OAK STREET TO VGH.'
    },
    /* Air transfer out of the exclave: drive to a Point Roberts L.Z., then
     * (with FLIGHT armed) fly the patient to VGH along the same corridor. */
    air_point_roberts: {
      bound: 'N',
      id: 'air_point_roberts', kind: 'AIR', dir: 1,
      name: 'AIR — POINT ROBERTS L.Z. TO VGH',
      stage: 'point_roberts_vgh',
      /* The exclave is short: the surveyed centreline crosses the
       * border at 2,820 m (frac 0.075). The old 0.03->0.04 leg was
       * 376 m -- under MIN_LEG, so the runtime silently stretched it
       * to the FULL 37.6 km corridor and the meet-the-bird became a
       * drive to Vancouver. 0.005->0.065 is ~2.25 km, ending at a
       * field L.Z. short of the Tyee line, which is the premise:
       * you cannot drive out tonight. */
      fromFrac: 0.005, toFrac: 0.065,
      dest: 'POINT ROBERTS L.Z.',
      minYear: 1980,
      clock: 0, vip: true,
      brief: 'BIRD INBOUND TO THE EXCLAVE. MEET IT. THEN FLY NORTH TO VGH.'
    },
    /* Double border: out of the exclave into Canada, then south through Peace
     * Arch back into the US toward St Joseph. Uses Peace Arch geometry for the
     * southbound half; ticket still names the exclave premise. */
    vip_point_roberts_stjoe: {
      bound: 'S',
      id: 'vip_point_roberts_stjoe', kind: 'TRANSPORT', dir: -1,
      name: 'VIP — POINT ROBERTS TO ST JOSEPH (DOUBLE BORDER)',
      stage: 'peacearch_vgh',
      fromFrac: 0.55, toFrac: 0.04,
      dest: 'PEACEHEALTH ST JOSEPH',
      crossing: 'TSAWWASSEN OUT → PEACE ARCH SOUTH',
      clock: 0, vip: true,
      brief: 'OUT OF THE EXCLAVE. THEN SOUTH THROUGH PEACE ARCH. TWICE ACROSS THE LINE.'
    },
    /* WHISTLER (2026-09-17). Ski-area incident at the village base, patrol
     * handoff, then SOUTH on the real Sea-to-Sky to Vancouver General -- the
     * Mount Baker -> St Joseph shape moved to the other resort. Whistler
     * Mountain opened January 1966, so the corridor is dark before that. */
    vip_whistler: {
      bound: 'S',
      id: 'vip_whistler', kind: 'TRANSPORT', dir: 1,
      name: 'SKI PATROL - WHISTLER TO VANCOUVER GENERAL',
      stage: 'whistler_vgh',
      fromFrac: 0.005, toFrac: 0.995,
      dest: 'VANCOUVER GENERAL', crossing: 'SEA-TO-SKY 99 SOUTH',
      minYear: 1966,
      clock: 0, vip: true, marathon: true,
      brief: 'PATROL HANDOFF AT THE VILLAGE. SEA-TO-SKY SOUTH. LIONS GATE. OAK STREET.'
    },
    /* The near hospital: Squamish General, community ER at the head of Howe
     * Sound. Half the corridor, for a patient who cannot wait for the city. */
    whistler_squamish: {
      bound: 'S',
      id: 'whistler_squamish', kind: 'TRANSPORT', dir: 1,
      name: 'SKI PATROL - WHISTLER TO SQUAMISH GENERAL',
      stage: 'whistler_vgh',
      fromFrac: 0.005, toFrac: 0.4565,
      dest: 'SQUAMISH GENERAL', crossing: 'SEA-TO-SKY 99 SOUTH',
      minYear: 1966,
      clock: 0, vip: true,
      brief: 'PATROL HANDOFF. DOWN THE CHEAKAMUS TO SQUAMISH. THE NEAR HOSPITAL.'
    },
    /* THE GUIDE, WITHOUT THE FREEWAY. Douglas: "what if our doctor with the
     * reflector sends them from St Joe's WEST to the Guide, then all the way
     * up the Guide to the Canadian border without using I-5." That is the
     * interfacility bounce turning into a completely different drive -- and it
     * is the natural destination for the HH transfer cutscene. */
    vip_guide_direct: {
      bound: 'N',
      id: 'vip_guide_direct', kind: 'TRANSPORT', dir: 1,
      name: 'VIP - THE GUIDE, NO FREEWAY',
      stage: 'lynden_vgh',
      fromFrac: 0.03, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL', crossing: 'LYNDEN / ALDERGROVE',
      clock: 0, vip: true,
      brief: 'WEST TO THE GUIDE, THEN NORTH. NO INTERSTATE.'
    },
    /* THE NORTHERN WAY TO CANADA. Reaches Vancouver without going near
     * Bellingham or I-5 at all -- north from Nugent's Corner through Everson,
     * then either crossing. Douglas: "do you go north through Sumas crossing
     * or keep going west on 544 or 546 to the Lynden crossing? These things."
     * Both are offered, and the fork at Pole Road is where you decide. */
    vip_everson_north: {
      bound: 'N',
      id: 'vip_everson_north', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT - THE NORTH VALLEY RUN',
      stage: 'everson_north', fromMP: null, toMP: null,
      fromScene: false, fromFrac: 0.02, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL', crossing: 'SUMAS OR LYNDEN (FORK)',
      brief: 'NORTH THROUGH EVERSON. PICK YOUR CROSSING AT POLE ROAD.'
    },
    vip_sumas_north: {
      bound: 'N',
      id: 'vip_sumas_north', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT - SUMAS CROSSING',
      stage: 'sumas_north', fromMP: null, toMP: null,
      fromScene: false, fromFrac: 0.02, toFrac: 0.97,
      dest: 'ABBOTSFORD REGIONAL', crossing: 'SUMAS / HUNTINGDON',
      brief: 'SUMAS IS OPEN AROUND THE CLOCK. RUN IT NORTH.'
    },
    vip_axton_i5: {
      bound: 'W',
      id: 'vip_axton_i5', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT - AXTON ROAD TO I-5',
      stage: 'axton_west', fromMP: null, toMP: null,
      fromScene: false, fromFrac: 0.02, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL', crossing: 'I-5 RAMP (FERNDALE)',
      brief: 'WEST TO THE FREEWAY. NORTH OR SOUTH IS YOURS AT THE RAMP.'
    },
    vip_polerd_i5: {
      bound: 'W',
      id: 'vip_polerd_i5', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT - POLE ROAD TO I-5',
      stage: 'polerd_west', fromMP: null, toMP: null,
      fromScene: false, fromFrac: 0.02, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL', crossing: 'I-5 EXIT 266',
      brief: 'POLE ROAD WEST TO EXIT 266, THEN THE FREEWAY.'
    },
    vip_i5_peacearch: {
      bound: 'N',
      id: 'vip_i5_peacearch', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT - I-5 NORTH TO THE LINE',
      stage: 'i5_north_peacearch', fromMP: null, toMP: null,
      fromScene: false, fromFrac: 0.02, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL', crossing: 'PEACE ARCH',
      brief: 'RUN IT UP THE FREEWAY. PEACE ARCH, THEN MASSEY.'
    },
    vip_lynden_west: {
      bound: 'W',
      id: 'vip_lynden_west', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT - LYNDEN CROSSING',
      stage: 'lynden_west', fromMP: null, toMP: null,
      fromScene: false, fromFrac: 0.02, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL', crossing: 'LYNDEN / ALDERGROVE',
      brief: 'WEST ACROSS THE DAIRY FLATS TO THE LYNDEN CROSSING.'
    },
    /* THE TRUCK CROSSING (2026-09-17). Off I-5 at exit 275, up SR-543 to the
     * Pacific Highway port of entry, then 176 Street to the Fraser Highway
     * -- the crossing a crew uses when Peace Arch is backed up, and the way
     * into Cloverdale, Langley and the Fraser Highway route to VGH. */
    vip_pacific: {
      bound: 'N',
      id: 'vip_pacific', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT - PACIFIC HIGHWAY CROSSING',
      stage: 'pacific_hwy15', fromMP: null, toMP: null,
      fromScene: false, fromFrac: 0.02, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL', crossing: 'PACIFIC HIGHWAY / TRUCK CROSSING',
      brief: 'EXIT 275. THE TRUCK CROSSING. 176 STREET NORTH TO THE FRASER HIGHWAY.'
    },
    vip_lynden: {
      bound: 'N',
      id: 'vip_lynden', kind: 'TRANSPORT', dir: 1,
      name: 'VIP — LYNDEN CROSSING TO VANCOUVER GENERAL',
      stage: 'lynden_vgh',
      fromFrac: 0.03, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL', crossing: 'LYNDEN / ALDERGROVE',
      clock: 0, vip: true,
      brief: 'EXIT 256, UP THE GUIDE, THEN THE FREEWAY NORTH.'
    },
    /* Dairy-country run up the real Guide Meridian toward the Lynden
     * crossing and VGH — transport must name a place of care. */
    guide_north: {
      bound: 'N',
      id: 'guide_north', kind: 'TRANSPORT', dir: 1,
      name: 'GUIDE MERIDIAN - NORTH TO THE LINE',
      stage: 'guide_sr539', fromFrac: 0.02, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL', clock: 0,
      brief: 'CORDATA, THE BIG BOXES, DAIRY COUNTRY, THEN THE CROSSING.',
      crossing: 'LYNDEN / ALDERGROVE'
    },
    guide_response: {
      bound: 'N',
      id: 'guide_response', kind: 'RESPONSE', dir: 1,
      name: 'RESPONSE - GUIDE MERIDIAN',
      stage: 'guide_sr539', fromFrac: 0.05, toFrac: 0.55,
      dest: 'THE SCENE', clock: 0,
      returnDest: 'PEACEHEALTH ST JOSEPH',
      brief: 'NORTH ON THE GUIDE. SCENE ON THE DAIRY FLATS.'
    },
    vip_sumas_kendall: {
      bound: 'N',
      id: 'vip_sumas_kendall', kind: 'TRANSPORT', dir: 1,
      name: 'VIP — SUMAS VIA KENDALL',
      stage: 'sumas_abbotsford',
      fromFrac: 0.03, toFrac: 0.97,
      dest: 'ABBOTSFORD REGIONAL', crossing: 'SUMAS / HUNTINGDON',
      clock: 0, vip: true,
      brief: 'NORTH AT KENDALL ON SR-547.'
    },
    vip_sumas_polerd: {
      bound: 'N',
      id: 'vip_sumas_polerd', kind: 'TRANSPORT', dir: 1,
      name: 'VIP — SUMAS VIA POLE ROAD',
      stage: 'sumas_abbotsford',
      fromFrac: 0.03, toFrac: 0.97,
      dest: 'ABBOTSFORD REGIONAL', crossing: 'SUMAS / HUNTINGDON',
      clock: 0, vip: true,
      brief: 'NORTH AT DER STOREHAUSEN. THE SNEAKY WAY.'
    },
    vip_fraser: {
      bound: 'W',
      id: 'vip_fraser', kind: 'TRANSPORT', dir: 1,
      name: 'VIP — FRASER VALLEY TO VANCOUVER GENERAL',
      stage: 'fraser_vgh',
      fromFrac: 0.03, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL', crossing: 'TRANS-CANADA 1 WEST',
      clock: 0, vip: true,
      brief: 'HIGHWAY 1 WEST THROUGH THE VALLEY. THEN OAK STREET.'
    },
    /* THE PORT MANN RUN (2026-09-18): the Trans-Canada proper, from the
     * exit 73 divergence to VGH by Grandview and 12th Avenue. */
    vip_transcanada: {
      bound: 'W',
      id: 'vip_transcanada', kind: 'TRANSPORT', dir: 1,
      name: 'VIP - TRANS-CANADA OVER THE PORT MANN',
      stage: 'transcanada_vgh',
      fromFrac: 0.02, toFrac: 0.985,
      dest: 'VANCOUVER GENERAL', crossing: 'HIGHWAY 1 / PORT MANN BRIDGE',
      clock: 0, vip: true,
      brief: 'HIGHWAY 1 ALL THE WAY. THE PORT MANN, BURNABY, THEN TWELFTH AVENUE TO OAK.'
    },
    /* THE NORTH SHORE (2026-09-18): stay on Highway 1 past Grandview, over
     * the Second Narrows and along the Upper Levels, down Taylor Way to the
     * Lions Gate and VGH by the whistler_vgh last mile. */
    vip_northshore: {
      bound: 'W',
      id: 'vip_northshore', kind: 'TRANSPORT', dir: 1,
      name: 'VIP - SECOND NARROWS AND THE UPPER LEVELS',
      stage: 'hwy1_northshore',
      fromFrac: 0.02, toFrac: 0.985,
      dest: 'VANCOUVER GENERAL', crossing: 'HIGHWAY 1 / SECOND NARROWS',
      clock: 0, vip: true,
      brief: 'STAY ON ONE. THE IRONWORKERS BRIDGE, THE UPPER LEVELS, THEN TAYLOR WAY TO THE LIONS GATE.'
    }
  };
  /* The Harborview runs. Major trauma out of Whatcom County goes to Harborview
   * -- it is the only Level I trauma centre for Washington, Alaska, Montana
   * and Idaho, so this is the real referral pattern rather than a premise
   * invented for a game. Two legs, because 144 km in one go is a commute:
   * the valley run south, and the metropolitan approach into First Hill. */
  MISSION.harborview_north = {
    bound: 'S',
    id: 'harborview_north', kind: 'TRANSPORT', dir: 1,
    name: 'HARBORVIEW - THE VALLEY RUN',
    stage: 'harborview_i5', fromFrac: 0.00, toFrac: 0.42,
    dest: 'HARBORVIEW MEDICAL CENTER', clock: 0,
    brief: 'I-5 SOUTH. CHUCKANUT, THEN THE SKAGIT FLATS.',
    crossing: 'I-5 SOUTH (WHATCOM → SKAGIT)'
  };
  MISSION.harborview_south = {
    bound: 'S',
    id: 'harborview_south', kind: 'TRANSPORT', dir: 1,
    name: 'HARBORVIEW - THE CITY APPROACH',
    stage: 'harborview_i5', fromFrac: 0.42, toFrac: 1.00,
    dest: 'HARBORVIEW MEDICAL CENTER', clock: 0,
    brief: 'EVERETT, THE SHIP CANAL, THEN FIRST HILL.',
    crossing: 'I-5 SOUTH (SNOHOMISH → KING)'
  };

  /* ---- THE SKAGIT HOSPITALS ------------------------------------------------
   *
   * Douglas: "in addition to United General missions needing full fleshing,
   * do the same for Skagit Valley Hospital as a possible divert for the
   * dispatcher at 1415 Kincaid."
   *
   * Both were destinations with nothing going to them. UNITED GENERAL has
   * been the declared `dest` of two whole stages -- nooksack_sr9 and
   * skagit_sr20 -- since they were built, and not one mission in the table
   * ever ended there, so the only way to see Sedro-Woolley was to take the
   * SR-9 fork by hand and drive to the end of the road. SKAGIT VALLEY did not
   * exist at all.
   *
   * They are different hospitals doing different jobs and the missions say so:
   * United General is the small district hospital at the top of the valley,
   * and Skagit Valley at 1415 East Kincaid Street in Mount Vernon is the
   * bigger one at I-5 exit 226 that a deteriorating patient gets diverted to.
   */
  MISSION.skagit_valley_i5 = {
    bound: 'S',
    id: 'skagit_valley_i5', kind: 'TRANSPORT', dir: 1,
    name: 'SKAGIT VALLEY - THE DIVERT',
    stage: 'harborview_i5', fromFrac: 0.00, toFrac: 0.43,
    dest: 'SKAGIT VALLEY HOSPITAL', clock: 0,
    brief: 'I-5 SOUTH. THEY WILL TAKE HIM AT KINCAID STREET.',
    crossing: 'I-5 EXIT 226'
  };
  MISSION.united_sr9 = {
    bound: 'S',
    id: 'united_sr9', kind: 'TRANSPORT', dir: 1,
    name: 'UNITED GENERAL - DOWN THE VALLEY',
    stage: 'nooksack_sr9', fromFrac: 0.03, toFrac: 0.99,
    dest: 'UNITED GENERAL', clock: 0,
    /* the goal sits past the fork on purpose: you are meant to TAKE the
     * junction at 0.93 and finish on SR-20, not run to the end of SR-9 */
    brief: 'SOUTH ON NINE, THEN WEST ON TWENTY.',
    crossing: 'SR-9 → SR-20'
  };
  MISSION.united_sr20 = {
    bound: 'E',
    id: 'united_sr20', kind: 'TRANSPORT', dir: -1,
    name: 'UNITED GENERAL - EAST FROM BURLINGTON',
    /* United General ~WSDOT MP 58.5 → frac 0.22 */
    stage: 'skagit_sr20', fromFrac: 0.30, toFrac: 0.20,
    dest: 'UNITED GENERAL', clock: 0,
    brief: 'EAST ON TWENTY. GARDNER, DISTRICT LINE, FRUITDALE.',
    crossing: 'SR-20 EAST'
  };
  MISSION.skagit_valley_sr20 = {
    bound: 'W',
    id: 'skagit_valley_sr20', kind: 'TRANSPORT', dir: 1,
    name: 'SKAGIT VALLEY - WEST TO BURLINGTON',
    /* Finish at I-5 / Burlington (WSDOT ~MP 57 → frac 0.27). */
    stage: 'skagit_sr20', fromFrac: 0.04, toFrac: 0.28,
    dest: 'SKAGIT VALLEY HOSPITAL', clock: 0,
    brief: 'WEST ON TWENTY, THEN DOWN TO KINCAID STREET.',
    crossing: 'SR-20 WEST → I-5'
  };
  /* NAS Whidbey run — full west: flats, Swinomish, Pass, Ault Field (MP 35). */
  MISSION.whidbey_sr20 = {
    bound: 'W',
    id: 'whidbey_sr20', kind: 'TRANSPORT', dir: 1,
    name: 'NAS WHIDBEY - OVER DECEPTION PASS',
    stage: 'skagit_sr20', fromFrac: 0.04, toFrac: 0.98,
    dest: 'NAS WHIDBEY', clock: 0,
    brief: 'WEST ON TWENTY. SWINOMISH, THE PASS, AULT FIELD.',
    crossing: 'SR-20 → DECEPTION PASS → WHIDBEY'
  };
  /* Full corridor: Burlington Blvd / SR-20 → SR-11 Chuckanut → Lakeway →
   * Woburn → SR-542 last mile into St Joe. Player may peel at Lakeway for
   * Exit 253 (Moore/King); careDest stays sticky. */
  MISSION.chuckanut_stjoe = {
    bound: 'N',
    id: 'chuckanut_stjoe', kind: 'TRANSPORT', dir: 1,
    name: 'CHUCKANUT - BURLINGTON TO ST JOSEPH',
    stage: 'chuckanut_sr11', fromFrac: 0.02, toFrac: 0.97,
    dest: 'PEACEHEALTH ST JOSEPH', clock: 0,
    brief: 'NORTH ON THE BLVD INTO ELEVEN. BOW, LARRABEE, FAIRHAVEN, LAKEWAY, WOBURN TO 542.',
    crossing: 'SR-20 → BLVD → SR-11 → LAKEWAY → WOBURN → SR-542'
  };
  /* Lake Padden / Whatcom shoreline → Alabama Hill → Britton → 542 → St Joe */
  MISSION.whatcom_lakes_stjoe = {
    bound: 'N',
    id: 'whatcom_lakes_stjoe', kind: 'TRANSPORT', dir: 1,
    name: 'WHATCOM LAKES - PADDEN TO ST JOSEPH',
    stage: 'whatcom_lakes', fromFrac: 0.04, toFrac: 0.97,
    dest: 'PEACEHEALTH ST JOSEPH', clock: 0,
    brief: 'YEW TO LAKEWAY. ALABAMA HILL. NORTH SHORE. BRITTON TO 542, THEN ST JOE.',
    crossing: 'PADDEN → BRITTON → SR-542 → ST JOE'
  };
  /* the empty run the other way: United General is sending a unit UP the
   * valley to a scene, which is the only RESPONSE this corridor has ever had */
  MISSION.united_response = {
    bound: 'N',
    id: 'united_response', kind: 'RESPONSE', dir: -1,
    name: 'RESPONSE - SEDRO-WOOLLEY TO THE SCENE',
    stage: 'nooksack_sr9', fromFrac: 0.97, toFrac: 0.03,
    dest: 'THE SCENE',
    returnDest: 'UNITED GENERAL',
    brief: 'NO UNIT CLOSER. YOU ARE COMING UP FROM THE VALLEY.',
    crossing: 'SR-9 NORTH'
  };

  /* ---- THE RETURN LEGS -----------------------------------------------------
   *
   * Douglas asked for "the flexibility for the player to correctly go back
   * the other way up the state routes and the freeways on both sides of the
   * Canadian border on missions that already exist."
   *
   * Every mission in this table until now ran ONE WAY. Twenty-odd routes, all
   * of them downhill, southbound or northbound-to-Canada, and no way to drive
   * any of them back. That is half a road network.
   *
   * These are the counterparts, and they are not invented errands: a return
   * transfer is one of the commonest things a rural ambulance does. A patient
   * stabilised at Vancouver General goes home to Bellingham. Somebody who was
   * flown out comes back by road. A unit that took a transfer south to
   * Harborview is sent back north with somebody else. Each of these ends at a
   * genuine place of care, which is what careDestination() insists on.
   *
   * `dir: -1` and the endpoints written high-to-low, so the leg genuinely runs
   * against the stored polyline -- which is exactly the case the checkpoint
   * cursor could not previously handle, and the reason that fix had to land
   * before these could.
   *
   * On a DIVIDED stage a reversal is not free: see armTurnaround(). */
  var RETURNS = {
    harborview_return: {
      bound: 'N',
      kind: 'TRANSPORT', stage: 'harborview_i5',
      name: 'RETURN - I-5 NORTH TO ST JOSEPH',
      fromFrac: 0.96, toFrac: 0.04, dest: 'PEACEHEALTH ST JOSEPH',
      brief: 'THEY ARE STABLE. TAKE THEM HOME UP THE FREEWAY.'
    },
    skagit_valley_return: {
      bound: 'W',
      kind: 'TRANSPORT', stage: 'kincaid_st', dir: -1,
      name: 'RETURN - KINCAID STREET TO I-5',
      fromFrac: 0.96, toFrac: 0.04, dest: 'PEACEHEALTH ST JOSEPH',
      brief: 'DOWN BROAD STREET, WEST ON KINCAID. I-5 NORTH AT THE DIAMOND.'
    },
    i5_south_return: {
      bound: 'S',
      kind: 'TRANSPORT', stage: 'i5_north_peacearch',
      name: 'RETURN - I-5 SOUTH FROM THE LINE',
      fromFrac: 0.96, toFrac: 0.04, dest: 'PEACEHEALTH ST JOSEPH',
      brief: 'BACK DOWN THE FREEWAY FROM BLAINE.'
    },
    peacearch_return: {
      bound: 'S',
      kind: 'TRANSPORT', stage: 'peacearch_vgh',
      name: 'RETURN - VGH SOUTH TO THE PEACE ARCH',
      fromFrac: 0.96, toFrac: 0.04, dest: 'PEACEHEALTH ST JOSEPH',
      brief: 'OAK STREET, MASSEY, THEN THE LINE. SOUTHBOUND.'
    },
    pacific_return: {
      bound: 'S',
      kind: 'TRANSPORT', stage: 'pacific_hwy15',
      name: 'RETURN - 176 STREET SOUTH TO I-5',
      fromFrac: 0.96, toFrac: 0.04, dest: 'PEACEHEALTH ST JOSEPH',
      brief: 'BACK DOWN 176 STREET. THE TRUCK CROSSING, THEN SR-543 TO I-5.'
    },
    whistler_return: {
      bound: 'N',
      kind: 'TRANSPORT', stage: 'whistler_vgh',
      name: 'RETURN - VGH NORTH TO WHISTLER',
      fromFrac: 0.96, toFrac: 0.0025, dest: 'WHISTLER VILLAGE PATROL',
      minYear: 1966,
      brief: 'LIONS GATE, THEN THE SEA-TO-SKY NORTH. BACK TO THE VILLAGE.'
    },
    fraser_return: {
      bound: 'E',
      kind: 'TRANSPORT', stage: 'fraser_vgh',
      name: 'RETURN - HIGHWAY 1 EAST TO ABBOTSFORD',
      fromFrac: 0.96, toFrac: 0.04, dest: 'ABBOTSFORD REGIONAL',
      /* brief corrected 2026-09-18: this corridor crosses the Fraser in the
       * Massey Tunnel and returns by the SFPR / Fraser Highway; the Port Mann
       * belongs to transcanada_return below */
      brief: 'OAK STREET BRIDGE, THE MASSEY, THE SFPR. FRASER HIGHWAY EAST TO ABBOTSFORD.'
    },
    transcanada_return: {
      bound: 'E',
      kind: 'TRANSPORT', stage: 'transcanada_vgh',
      name: 'RETURN - TRANS-CANADA EAST OVER THE PORT MANN',
      fromFrac: 0.96, toFrac: 0.04, dest: 'ABBOTSFORD REGIONAL',
      brief: 'TWELFTH TO GRANDVIEW, HIGHWAY 1 EAST. THE PORT MANN, THEN THE VALLEY.'
    },
    northshore_return: {
      bound: 'E',
      kind: 'TRANSPORT', stage: 'hwy1_northshore', dir: -1,
      name: 'RETURN - UPPER LEVELS EAST TO THE TRANS-CANADA',
      fromFrac: 0.96, toFrac: 0.04, dest: 'ABBOTSFORD REGIONAL',
      brief: 'UP TAYLOR WAY, EAST ON ONE. THE SECOND NARROWS, THEN THE PORT MANN.'
    },
    lynden_vgh_return: {
      bound: 'S',
      kind: 'TRANSPORT', stage: 'lynden_vgh',
      name: 'RETURN - VGH TO THE LYNDEN CROSSING',
      fromFrac: 0.96, toFrac: 0.04, dest: 'PEACEHEALTH ST JOSEPH',
      brief: 'BACK DOWN THE GUIDE. THE CROSSING SHUTS AT MIDNIGHT.'
    },
    sumas_return: {
      bound: 'S',
      kind: 'TRANSPORT', stage: 'sumas_north',
      name: 'RETURN - SOUTH FROM SUMAS',
      fromFrac: 0.96, toFrac: 0.04, dest: 'PEACEHEALTH ST JOSEPH',
      brief: 'SOUTH ON NINE FROM THE CROSSING.'
    },
    everson_return: {
      bound: 'S',
      kind: 'TRANSPORT', stage: 'everson_north',
      name: 'RETURN - SOUTH TO NUGENTS CORNER',
      fromFrac: 0.96, toFrac: 0.04, dest: 'PEACEHEALTH ST JOSEPH',
      brief: 'BACK DOWN THROUGH EVERSON.'
    },
    lynden_west_return: {
      bound: 'E',
      kind: 'TRANSPORT', stage: 'lynden_west',
      name: 'RETURN - EAST FROM THE LYNDEN CROSSING',
      fromFrac: 0.96, toFrac: 0.04, dest: 'PEACEHEALTH ST JOSEPH',
      brief: 'EAST ACROSS THE DAIRY FLATS ON BADGER ROAD.'
    },
    axton_return: {
      bound: 'E',
      kind: 'TRANSPORT', stage: 'axton_west',
      name: 'RETURN - AXTON ROAD EAST FROM I-5',
      fromFrac: 0.96, toFrac: 0.04, dest: 'PEACEHEALTH ST JOSEPH',
      brief: 'OFF AT FERNDALE AND EAST ON AXTON.'
    },
    polerd_return: {
      bound: 'E',
      kind: 'TRANSPORT', stage: 'polerd_west',
      name: 'RETURN - POLE ROAD EAST FROM I-5',
      fromFrac: 0.96, toFrac: 0.04, dest: 'PEACEHEALTH ST JOSEPH',
      brief: 'OFF AT 266 AND EAST ON POLE ROAD.'
    },
    sr9_return: {
      bound: 'N',
      kind: 'TRANSPORT', stage: 'nooksack_sr9',
      name: 'RETURN - SR-9 NORTH TO DEMING',
      fromFrac: 0.96, toFrac: 0.04, dest: 'PEACEHEALTH ST JOSEPH',
      brief: 'NORTH ON NINE. WICKERSHAM, ACME, VAN ZANDT.'
    }
  };

  for (var rk in RETURNS) {
    var R = RETURNS[rk];
    MISSION[rk] = {
      id: rk, kind: R.kind, dir: -1, stage: R.stage,
      name: R.name, fromFrac: R.fromFrac, toFrac: R.toFrac,
      /* THE BOUND HAS TO SURVIVE THE COPY. This literal rebuilds each return
       * field by field rather than cloning, so a field added to RETURNS is
       * silently dropped unless it is named here -- which is exactly what
       * happened to `bound` the moment it was introduced, leaving all eleven
       * return legs undeclared while the table above said otherwise. */
      bound: R.bound,
      /* era gate survives the copy too (Whistler is dark before 1966) */
      minYear: R.minYear,
      dest: R.dest, clock: 0, isReturn: true, brief: R.brief
    };
  }

  for (var ck in CANADA) MISSION[ck] = CANADA[ck];

  /* ========================================================================
   * MODULE: HANNEGAN HIGH  (short tag — formal road is Hannegan Pass Road)
   * ========================================================================
   *
   * Formal: Hannegan Pass Road (USFS FR-32 / NF-32). OSM + WTA surveyed.
   * Module + minimap keep HANNEGAN HIGH for slab brevity (OutRun energy).
   *
   * Obscure multi-leg when 542 west is closed. Real geography: the Pass Road
   * is a dead-end spur — story forces that high climb first, then crawl north
   * via Sumas or Lynden. Mission ids stay hannegan_high_* for handoffs.
   *
   * Legs advance on arrival; score carries. Ultimate dest is care only.
   */
  var HANNEGAN_HIGH = {
    module: 'HANNEGAN HIGH',   /* minimap / dispatch-tree short tag */
    horror: true,
    /* Open plan already knows 542 west is closed — serpentine singular map */
    knownBlock: true,
    /* FS gravel spur + long valley finish need real mountain pace, not 64 mph */
    timeMul: 1.55,
    vip: true,
    bound: 'N',
    clock: 0,
    stage: 'baker_stjoe'
  };

  /* ========================================================================
   * THE FIRST MIXED CHAIN — DRIVE, FLY, THEN DRIVE AGAIN  (v6.70)
   * ========================================================================
   *
   * Douglas: "puzzling through pathing for the air missions and mixing them
   * to ground missions et cetera."
   *
   * Every air mission so far has been all-air-at-the-end: you drive to a
   * meadow and the run stops there, or flight is armed and the flight is the
   * last thing that happens. This is the other shape — the one that makes an
   * aircraft a LEG of a transport rather than its ending.
   *
   * WHY THIS ROUTE AND NOT AN INVENTED ONE. Three facts the game already
   * holds do the work, and no new survey is required:
   *
   *   1. baker_stjoe already carries two pads — GLACIER L.Z. (MP 33.28) and
   *      PEACEHEALTH ST JOSEPH — so the flown leg runs between two places
   *      that are already on the stage's own mileposts.
   *   2. St Joseph is a community hospital. Harborview is the trauma centre
   *      the region actually escalates to, which is why `harborview_i5`
   *      exists at all and why the freeway corridor was surveyed.
   *   3. STAGE_ENTRY 'baker_stjoe>harborview_i5' is already declared
   *      (frac 0.003, dir 1), so the hand-back to the road is a path the
   *      chain machinery already knows how to walk.
   *
   * So: collect high on 542, run DOWN to the Glacier meadow, fly the valley
   * to Bellingham — and then the bird is done, because the weather that
   * grounded it for the pass is the same weather that will not let it go
   * south, and the patient still needs a trauma centre. You get back in the
   * rig at St Joseph and drive I-5.
   *
   * DEGRADES HONESTLY. With manual flight disarmed the AIR leg declines to
   * start a flight and the chain simply advances — the crew you met at the
   * meadow flies the patient down and you pick the transport back up in
   * Bellingham. Same route, same ending, one fewer thing to hand-fly.
   *
   * minYear 1982: air medical service to Harborview from this far north is a
   * 1980s-and-later proposition, so the run is not offered to the early eras
   * (the same gate air_point_roberts uses, one year tighter). */
  MISSION.air_glacier_harborview = {
    id: 'air_glacier_harborview',
    kind: 'TRANSPORT',
    module: 'MIXED',
    name: 'GLACIER MEADOW — BIRD TO ST JOSEPH, THEN I-5 SOUTH',
    dest: 'HARBORVIEW MEDICAL CENTER',
    bound: 'W',
    vip: true,
    minYear: 1982,
    clock: 0,
    brief: 'HEAD INJURY HIGH ON 542. MEET THE BIRD AT GLACIER. IT ONLY GETS YOU TO BELLINGHAM.',
    stage: 'baker_stjoe',
    legs: [
      {
        /* Down the mountain to the meadow. Westbound is MP FALLING, which is
         * dir 1 on this stage — the v6.63 lesson, stated here so a later edit
         * does not copy a dir 1 onto a rising-MP leg again. */
        stage: 'baker_stjoe', dir: 1,
        kind: 'AIR',
        fromMP: 44.0, toMP: 33.28,
        dest: 'GLACIER L.Z.',
        mapLabel: '542 → L.Z.',
        brief: 'PATIENT ABOARD. DOWN THE HIGHWAY. BIRD IS TURNING AT THE MEADOW.',
        radio: 'DISPATCH: AIRLIFT IS ON THE GROUND AT GLACIER. RUN IT DOWN TO THEM.'
      },
      {
        stage: 'harborview_i5', dir: 1,
        fromFrac: 0.005, toFrac: 1.00,
        entryFrac: 0.005, entryDir: 1,
        dest: 'HARBORVIEW MEDICAL CENTER',
        mapLabel: 'I-5 → HARBORVIEW',
        brief: 'BIRD IS DOWN AT ST JOSEPH AND STAYING DOWN. YOU HAVE THE FREEWAY.',
        radio: 'DISPATCH: CEILING IS ON THE DECK SOUTH OF TOWN. NO AIR. HARBORVIEW IS EXPECTING YOU BY ROAD.'
      }
    ]
  };

    /* NOOKSACK FALLS PARKING (Douglas, 2026-09-18: "missions originating in
     * the parking area next to the falls and the pickup site is just a few
     * feet from the wooden pipe yet we must drive a short distance on Wells
     * Creek Road west to get back up on the SR 542 then commence normally"). */
  MISSION.falls_parking_stjoe = {
      bound: 'W',
      id: 'falls_parking_stjoe', kind: 'TRANSPORT', module: 'WELLS CREEK',
      name: 'NOOKSACK FALLS PARKING — ST JOSEPH',
      dest: 'PEACEHEALTH ST JOSEPH', marathon: true, clock: 0,
      brief: 'PICKUP AT THE FALLS PARKING, BESIDE THE PENSTOCK. WELLS CREEK ROAD OUT. THEN 542 THE WHOLE WAY.',
      stage: 'wellscreek_rd',
      legs: [
        { stage: 'wellscreek_rd', dir: -1, fromFrac: 0.96, toFrac: 0.02, entryFrac: 0.96, entryDir: -1,
          shortLegOk: true, sceneAtStart: true,
          dest: 'SR-542', mapLabel: 'WELLS CK ↑ 542',
          brief: 'WELLS CREEK ROAD. ROUGH GRAVEL. HAIRPINS. CRAWL IT UP TO THE HIGHWAY.',
          radio: 'DISPATCH: PATIENT IS AT THE FALLS PARKING BY THE PENSTOCK. WELLS CREEK ROAD BACK UP TO 542. IT IS ROUGH. TAKE YOUR TIME.' },
        { stage: 'baker_stjoe', dir: 1, fromMP: 40.68, toMP: TRACK_END_MP, entryMp: 40.68, entryDir: 1,
          dest: 'PEACEHEALTH ST JOSEPH', mapLabel: '542 → ST JOE',
          brief: '542 WEST. THE WHOLE MOUNTAIN.',
          radio: 'DISPATCH: ON THE HIGHWAY. WESTBOUND. ST JOSEPH.' }
      ]
  };
  MISSION.falls_parking_glacier = {
      bound: 'W',
      id: 'falls_parking_glacier', kind: 'TRANSPORT', module: 'WELLS CREEK',
      name: 'NOOKSACK FALLS PARKING — GLACIER L.Z.',
      dest: 'GLACIER L.Z.', clock: 0, maxYear: 1992,
      brief: 'PICKUP AT THE FALLS PARKING. WELLS CREEK ROAD OUT. BIRD AT THE MEADOW.',
      stage: 'wellscreek_rd',
      legs: [
        { stage: 'wellscreek_rd', dir: -1, fromFrac: 0.96, toFrac: 0.02, entryFrac: 0.96, entryDir: -1,
          shortLegOk: true, sceneAtStart: true,
          dest: 'SR-542', mapLabel: 'WELLS CK ↑ 542',
          brief: 'WELLS CREEK ROAD. ROUGH GRAVEL. HAIRPINS.',
          radio: 'DISPATCH: BY THE PENSTOCK AT THE FALLS. WELLS CREEK ROAD UP TO 542.' },
        { stage: 'baker_stjoe', dir: 1, fromMP: 40.68, toMP: 33.28, entryMp: 40.68, entryDir: 1,
          dest: 'GLACIER L.Z.', mapLabel: '542 → GLACIER',
          brief: 'WEST TO THE MEADOW. THE BIRD IS INBOUND.',
          radio: 'DISPATCH: BIRD IS ON THE GROUND AT GLACIER. SEVEN MILES.' }
      ]
  };
  MISSION.hannegan_high_sumas = {
    id: 'hannegan_high_sumas',
    kind: 'TRANSPORT',
    module: 'HANNEGAN HIGH',
    name: 'HANNEGAN PASS ROAD — SUMAS',
    dest: 'ABBOTSFORD REGIONAL',
    crossing: 'SUMAS',
    bound: HANNEGAN_HIGH.bound,
    vip: true,
    horror: true,
    knownBlock: true,
    timeMul: HANNEGAN_HIGH.timeMul,
    clock: 0,
    brief: 'HANNEGAN PASS ROAD. 542 WEST GONE. UP THE PASS ROAD FIRST. THEN KENDALL. SUMAS. ABBOTSFORD.',
    stage: 'baker_stjoe',
    legs: [
      {
        /* Scene high → WSDOT MP 46.5 Hannegan Pass Rd / FR-32 jct (westbound).
         * Fork + mission goal both pin here. Generous first leg for mountain. */
        stage: 'baker_stjoe', dir: 1,
        fromMP: 52.0, toMP: 46.5,
        dest: 'HANNEGAN PASS RD',
        mapLabel: '542 → HIGH',
        brief: 'PATIENT ABOARD. WESTBOUND. DISPATCH: HIGHWAY CLOSED WEST OF HANNEGAN PASS ROAD.',
        radio: 'DISPATCH: 542 CLOSED WESTBOUND AT THE RIVER. TAKE HANNEGAN PASS ROAD AT MP 46.5. DO NOT CONTINUE WEST ON THE HIGHWAY.'
      },
      {
        stage: 'hannegan_rd', dir: 1,
        fromFrac: 0.04, toFrac: 0.97,
        entryFrac: 0.04, entryDir: 1,
        dest: 'HANNEGAN CAMPGROUND',
        mapLabel: 'HANNEGAN HIGH',
        brief: 'HANNEGAN PASS ROAD. HIGH. NARROW. NO BIRD ON STANDBY.',
        radio: 'DISPATCH: NO AIR ASSETS. RUN IT TO THE END OF THE PASS ROAD AND COME BACK DOWN.'
      },
      {
        stage: 'hannegan_rd', dir: -1,
        fromFrac: 0.97, toFrac: 0.04,
        entryFrac: 0.97, entryDir: -1,
        dest: 'SR-542',
        mapLabel: 'HIGH ↓ 542',
        brief: 'BACK DOWN HANNEGAN PASS ROAD. REJOIN 542.',
        radio: 'DISPATCH: ONE LANE REOPENING WEST WITH PILOT CAR. CRAWL TO KENDALL. THEN 547 NORTH.'
      },
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 46.5, toMP: 22.88,
        entryMp: 46.5, entryDir: 1,
        dest: 'KENDALL',
        mapLabel: '542 → KENDALL',
        brief: 'ONE LANE. PILOT CAR. WEST TO KENDALL.',
        radio: 'DISPATCH: DO NOT STOP FOR SIGHTSEERS. KENDALL IS YOUR NEXT TURN.'
      },
      {
        stage: 'kendall_sr547', dir: 1,
        fromFrac: 0.02, toFrac: 0.94,
        entryFrac: 0.02, entryDir: 1,
        dest: 'SUMAS',
        mapLabel: '547 → SUMAS',
        brief: 'SR-547 NORTH. REESE HILL. SUMAS.',
        radio: 'DISPATCH: CROSSING IS OPEN. ABBOTSFORD IS WAITING.'
      },
      {
        stage: 'sumas_abbotsford', dir: 1,
        fromFrac: 0.06, toFrac: 0.94,
        entryFrac: 0.06, entryDir: 1,
        dest: 'ABBOTSFORD REGIONAL',
        mapLabel: 'SUMAS → ABBY',
        brief: 'ACROSS THE LINE. ABBOTSFORD REGIONAL.',
        radio: 'DISPATCH: YOU ARE CLEAR INTO CANADA. HOSPITAL IS THE END.'
      }
    ]
  };

  MISSION.hannegan_high_lynden = {
    id: 'hannegan_high_lynden',
    kind: 'TRANSPORT',
    module: 'HANNEGAN HIGH',
    name: 'HANNEGAN PASS ROAD — LYNDEN',
    dest: 'VANCOUVER GENERAL',
    crossing: 'LYNDEN / ALDERGROVE',
    bound: HANNEGAN_HIGH.bound,
    vip: true,
    horror: true,
    knownBlock: true,
    timeMul: HANNEGAN_HIGH.timeMul,
    clock: 0,
    brief: 'HANNEGAN PASS ROAD. 542 WEST GONE. UP THE PASS ROAD FIRST. THEN LYNDEN CROSSING TO VGH.',
    stage: 'baker_stjoe',
    legs: [
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 52.0, toMP: 46.5,
        dest: 'HANNEGAN PASS RD',
        mapLabel: '542 → HIGH',
        brief: 'PATIENT ABOARD. WESTBOUND. DISPATCH: HIGHWAY CLOSED WEST OF HANNEGAN PASS ROAD.',
        radio: 'DISPATCH: 542 CLOSED WESTBOUND. TAKE HANNEGAN PASS ROAD AT MP 46.5. THEN WE WILL GET YOU TO LYNDEN.'
      },
      {
        stage: 'hannegan_rd', dir: 1,
        fromFrac: 0.04, toFrac: 0.97,
        entryFrac: 0.04, entryDir: 1,
        dest: 'HANNEGAN CAMPGROUND',
        mapLabel: 'HANNEGAN HIGH',
        brief: 'HANNEGAN PASS ROAD. ALL THE WAY UP.',
        radio: 'DISPATCH: NO HELICOPTER. END OF THE PASS ROAD. THEN BACK.'
      },
      {
        stage: 'hannegan_rd', dir: -1,
        fromFrac: 0.97, toFrac: 0.04,
        entryFrac: 0.97, entryDir: -1,
        dest: 'SR-542',
        mapLabel: 'HIGH ↓ 542',
        brief: 'BACK DOWN THE PASS ROAD TO THE HIGHWAY.',
        radio: 'DISPATCH: CRAWL WEST TO NUGENT\'S. THEN NORTH. THEN WEST ON 546 TO LYNDEN.'
      },
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 46.5, toMP: 9.98,
        entryMp: 46.5, entryDir: 1,
        dest: "NUGENT'S",
        mapLabel: "542 → NUGENT'S",
        brief: 'ONE LANE WEST TO NUGENT\'S CORNER.',
        radio: 'DISPATCH: AT NUGENT\'S TAKE NINE NORTH. WE WILL HAND YOU TO THE BADGER.'
      },
      {
        stage: 'everson_north', dir: 1,
        fromFrac: 0.02, toFrac: 0.55,
        entryFrac: 0.02, entryDir: 1,
        dest: 'POLE / BADGER NET',
        mapLabel: 'SR-9 N',
        brief: 'SR-9 NORTH TOWARD EVERSON. PICK THE WEST TURN TO LYNDEN.',
        radio: 'DISPATCH: LYNDEN CROSSING. NOT SUMAS. WEST ON THE DAIRY ROADS.'
      },
      {
        stage: 'lynden_west', dir: 1,
        fromFrac: 0.08, toFrac: 0.92,
        entryFrac: 0.08, entryDir: 1,
        dest: 'LYNDEN CROSSING',
        mapLabel: '546 → LYNDEN',
        brief: 'SR-546 WEST. LYNDEN. THE CROSSING.',
        radio: 'DISPATCH: AFTER THE LINE, NORTH TO VGH IF THEY STILL WANT YOU.'
      },
      {
        stage: 'lynden_vgh', dir: 1,
        fromFrac: 0.08, toFrac: 0.96,
        entryFrac: 0.08, entryDir: 1,
        dest: 'VANCOUVER GENERAL',
        mapLabel: '→ VGH',
        brief: 'ACROSS. GUIDE / 13 / HIGHWAY 1. OAK TO VGH.',
        radio: 'DISPATCH: VGH IS THE HOUSE. YOU MADE THE LONG WAY.'
      }
    ]
  };

  /* aliases so old handoff ids still resolve */
  MISSION.horror_hannegan_sumas = MISSION.hannegan_high_sumas;
  MISSION.horror_hannegan_lynden = MISSION.hannegan_high_lynden;

  /* ========================================================================
   * MODULE: NOOKSACK FLOOD  (progressive — dispatch keeps losing roads)
   * ========================================================================
   *
   * Real flood pattern (Whatcom / Nooksack): Everson water-over, SR-9 north
   * of Morgan closed, Sumas border out, 546 at 9 closed, Hannegan flooded
   * south of Lynden. Dispatch starts with the simple Sumas plan; each leg
   * the water is worse and the detour is longer. Minimap short tag: FLOOD.
   *
   * Care ends at VGH via Lynden — Sumas is progressively cancelled.
   */
  MISSION.flood_nooksack_vgh = {
    id: 'flood_nooksack_vgh',
    kind: 'TRANSPORT',
    module: 'NOOKSACK FLOOD',
    name: 'NOOKSACK FLOOD — VGH',
    dest: 'VANCOUVER GENERAL',
    crossing: 'LYNDEN / ALDERGROVE',
    bound: 'N',
    vip: true,
    horror: true,
    /* Progressive water: map opens serpentine-singular (no reverse/box) */
    knownBlock: true,
    clock: 0,
    /* Winter atmospheric-river window only (matches weather.js flood season).
     * February weighted heaviest — Douglas: big winner for valley flooding. */
    months: [11, 12, 1, 2],
    monthWeight: { 11: 2.5, 12: 1.2, 1: 1.2, 2: 4.0 },
    brief: 'WINTER RIVER. NOOKSACK RISING. DISPATCH WANTS SUMAS. FEBRUARY WATER WILL CHANGE THAT.',
    stage: 'baker_stjoe',
    legs: [
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 14.57, toMP: 9.98,
        dest: "NUGENT'S",
        mapLabel: '542 → NUGENT\'S',
        brief: 'PATIENT ABOARD. WEST TO NUGENT\'S. PLAN: NINE NORTH. SUMAS. ABBY.',
        radio: 'DISPATCH: ATMOSPHERIC RIVER. NOOKSACK IS HIGH BUT SUMAS IS STILL OPEN. NINE NORTH FROM NUGENT\'S. DO NOT DELAY.'
      },
      {
        stage: 'everson_north', dir: 1,
        fromFrac: 0.04, toFrac: 0.42,
        entryFrac: 0.04, entryDir: 1,
        dest: 'EVERSON APPROACH',
        mapLabel: '9 N → EVERSON',
        brief: 'SR-9 NORTH. EVERSON AHEAD. WATER ON BOTH SHOULDERS. WINTER DITCHES FULL.',
        radio: 'DISPATCH: WATER OVER THE ROAD AT EVERSON. ABORT. TURN AROUND NOW. BACK TO NUGENT\'S. SUMAS IS OUT.'
      },
      {
        stage: 'everson_north', dir: -1,
        fromFrac: 0.42, toFrac: 0.04,
        entryFrac: 0.42, entryDir: -1,
        dest: "NUGENT'S",
        mapLabel: '9 ↓ NUGENT\'S',
        brief: 'SOUTH ON NINE. BACK TO THE HIGHWAY. THE BRIDGE APPROACH IS GONE BEHIND YOU.',
        radio: 'DISPATCH: NINE NORTH OF MORGAN IS CLOSED. SUMAS BORDER CLOSED. NEW PLAN: WEST ON FIVE-FORTY-TWO. GUIDE NORTH. LYNDEN CROSSING. VGH.'
      },
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 9.98, toMP: 3.5,
        entryMp: 9.98, entryDir: 1,
        dest: 'POLE / GUIDE BAND',
        mapLabel: '542 W → GUIDE',
        brief: 'WEST ON 542. PAST NOON. PAST VAN WYCK. GUIDE MERIDIAN IS YOUR NORTH.',
        radio: 'DISPATCH: HEMMI IS UNDER WATER EAST OF HANNEGAN. FEBRUARY GRID IS DONE. STAY ON THE HIGHWAY TO THE GUIDE.'
      },
      {
        stage: 'guide_sr539', dir: 1,
        fromFrac: 0.08, toFrac: 0.70,
        entryFrac: 0.08, entryDir: 1,
        dest: 'LYNDEN TURN',
        mapLabel: '539 → LYNDEN',
        brief: 'GUIDE NORTH. DAIRY FLATS UNDER FOG. FIVE-FORTY-SIX WEST TO THE CROSSING.',
        radio: 'DISPATCH: FIVE-FORTY-SIX WAS CLOSED AT NINE EARLIER. IT IS OPEN FROM THE GUIDE. LYNDEN IS YOUR LINE.'
      },
      {
        stage: 'lynden_west', dir: 1,
        fromFrac: 0.08, toFrac: 0.92,
        entryFrac: 0.08, entryDir: 1,
        dest: 'LYNDEN CROSSING',
        mapLabel: '546 → LINE',
        brief: 'SR-546 WEST. LYNDEN. THE CROSSING.',
        radio: 'DISPATCH: AFTER THE LINE KEEP NORTH. VGH IS STILL THE HOUSE. SUMAS NEVER REOPENED.'
      },
      {
        stage: 'lynden_vgh', dir: 1,
        fromFrac: 0.08, toFrac: 0.96,
        entryFrac: 0.08, entryDir: 1,
        dest: 'VANCOUVER GENERAL',
        mapLabel: '→ VGH',
        brief: 'ACROSS. GUIDE / 13 / ONE. OAK TO VGH.',
        radio: 'DISPATCH: YOU BEAT THE WINTER RIVER THE LONG WAY. VGH IS THE END.'
      }
    ]
  };

  /* ========================================================================
   * MODULE: SKAGIT FLOOD  (Sedro trap — progressive Skagit closures)
   * ========================================================================
   *
   * Real pattern: SR-9 south of Sedro closed near South Skagit Hwy (no
   * detour on Nine); SR-20 closed at Collins / flood walls in Mount Vernon.
   * Dispatch wants Harborview the short way; the river cancels both main
   * options and forces the long north-around via 542 and I-5.
   */
  MISSION.flood_skagit_harbor = {
    id: 'flood_skagit_harbor',
    kind: 'TRANSPORT',
    module: 'SKAGIT FLOOD',
    name: 'SKAGIT FLOOD — HARBORVIEW',
    dest: 'HARBORVIEW MEDICAL CENTER',
    bound: 'S',
    vip: true,
    horror: true,
    knownBlock: true,
    clock: 0,
    months: [11, 12, 1, 2],
    monthWeight: { 11: 2.5, 12: 1.2, 1: 1.2, 2: 4.0 },
    brief: 'WINTER SKAGIT. DISPATCH WANTS HARBORVIEW THE SHORT WAY. FEBRUARY WATER DISAGREES.',
    stage: 'nooksack_sr9',
    legs: [
      {
        stage: 'nooksack_sr9', dir: 1,
        fromFrac: 0.55, toFrac: 0.92,
        dest: 'SEDRO-WOOLLEY',
        mapLabel: '9 S → SEDRO',
        brief: 'SR-9 SOUTH. SEDRO. PLAN: NINE ALL THE WAY TO I-5 / HARBORVIEW.',
        radio: 'DISPATCH: SKAGIT IS HIGH — WINTER CREST. NINE SOUTH IS STILL OPEN PAST SEDRO. KEEP GOING.'
      },
      {
        stage: 'nooksack_sr9', dir: 1,
        fromFrac: 0.92, toFrac: 0.98,
        entryFrac: 0.92, entryDir: 1,
        dest: 'NINE BLOCKED',
        mapLabel: '9 S BLOCKED',
        brief: 'WATER OVER NINE SOUTH OF SEDRO. NO DETOUR ON NINE.',
        radio: 'DISPATCH: NINE CLOSED SOUTH OF SOUTH SKAGIT HIGHWAY. NO DETOUR ON NINE. WEST ON TWENTY TOWARD I-5. NOW.'
      },
      {
        stage: 'skagit_sr20', dir: 1,
        fromFrac: 0.08, toFrac: 0.55,
        entryFrac: 0.08, entryDir: 1,
        dest: 'SR-20 WEST',
        mapLabel: '20 W → I-5',
        brief: 'SR-20 WEST. BURLINGTON. I-5 SOUTH WAS THE PLAN.',
        radio: 'DISPATCH: TWENTY IS FLOODING AT COLLINS. MOUNT VERNON WALLS ARE UP. TURN AROUND. BACK TO SEDRO. WE ARE SENDING YOU NORTH.'
      },
      {
        stage: 'skagit_sr20', dir: -1,
        fromFrac: 0.55, toFrac: 0.08,
        entryFrac: 0.55, entryDir: -1,
        dest: 'SEDRO AGAIN',
        mapLabel: '20 ↓ SEDRO',
        brief: 'EAST ON TWENTY. BACK TO NINE. BOTH SHORT PATHS ARE UNDER.',
        radio: 'DISPATCH: NINE SOUTH CLOSED. TWENTY WEST CLOSED. NEW PLAN: NINE NORTH TO FIVE-FORTY-TWO. WEST TO I-5. SOUTH TO HARBORVIEW. THE LONG WAY.'
      },
      {
        stage: 'nooksack_sr9', dir: -1,
        fromFrac: 0.92, toFrac: 0.15,
        entryFrac: 0.92, entryDir: -1,
        dest: 'SR-542',
        mapLabel: '9 N → 542',
        brief: 'NORTH ON NINE. AWAY FROM THE RIVER. FIVE-FORTY-TWO IS YOUR WEST.',
        radio: 'DISPATCH: AT THE HIGHWAY GO WEST. I-5 SOUTH AT BELLINGHAM. HARBORVIEW IS STILL THE HOUSE.'
      },
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 14.57, toMP: 2.5,
        entryMp: 14.57, entryDir: 1,
        dest: 'I-5',
        mapLabel: '542 → I-5',
        brief: 'WEST ON 542. PAST DEMING. PAST NUGENT\'S. I-5 SOUTH.',
        radio: 'DISPATCH: I-5 IS OPEN. SOUTH TO SEATTLE. NO MORE DETOURS IF THE FREEWAY HOLDS.'
      },
      {
        stage: 'harborview_i5', dir: 1,
        fromFrac: 0.05, toFrac: 0.96,
        entryFrac: 0.05, entryDir: 1,
        dest: 'HARBORVIEW MEDICAL CENTER',
        mapLabel: 'I-5 → HARBORVIEW',
        brief: 'I-5 SOUTH. HARBORVIEW. THE LONG WAY AROUND THE WINTER SKAGIT.',
        radio: 'DISPATCH: YOU BEAT BOTH RIVERS. HARBORVIEW IS THE END.'
      }
    ]
  };

  /* ========================================================================
   * MODULE: GRID FLOOD  (county net — progressive side-road drowning)
   * ========================================================================
   *
   * Real pattern: E Hemmi water-over, Hannegan culvert failure (Bakerview–
   * Van Wyck) with detour via Guide + Smith, East Kelly flood spots, Noon
   * water. Dispatch wants a simple 542 west to St Joe; the grid collapses
   * one road at a time and forces Smith → Guide → back south.
   */
  MISSION.flood_grid_stjoe = {
    id: 'flood_grid_stjoe',
    kind: 'TRANSPORT',
    module: 'GRID FLOOD',
    name: 'GRID FLOOD — ST JOE',
    dest: 'PEACEHEALTH ST JOSEPH',
    bound: 'W',
    vip: true,
    horror: true,
    clock: 0,
    months: [11, 12, 1, 2],
    monthWeight: { 11: 2.5, 12: 1.2, 1: 1.2, 2: 4.0 },
    brief: 'WINTER GRID. DISPATCH WANTS 542 STRAIGHT IN. FEBRUARY DITCHES WILL NOT STAY OPEN.',
    stage: 'baker_stjoe',
    legs: [
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 14.57, toMP: 7.48,
        dest: 'KELLY RD',
        mapLabel: '542 → KELLY',
        brief: 'WEST ON 542. ST JOE STRAIGHT AHEAD. PLAN WAS NEVER THE GRID.',
        radio: 'DISPATCH: WATER AT SQUALICUM APPROACH — WINTER PONDING. DO NOT STAY ON 542 INTO TOWN. TAKE KELLY WEST.'
      },
      {
        stage: 'kelly_rd', dir: 1,
        fromFrac: 0.04, toFrac: 0.55,
        entryFrac: 0.04, entryDir: 1,
        dest: 'KELLY MID',
        mapLabel: 'KELLY W',
        brief: 'KELLY WEST. BERRY ROWS. WATER IN THE DITCHES.',
        radio: 'DISPATCH: KELLY FLOODING WEST OF THE STABLES. TURN AROUND. BACK TO 542. TAKE SMITH AT EIGHT-EIGHTY-SIX. HEMMI IS ALREADY UNDER.'
      },
      {
        stage: 'kelly_rd', dir: -1,
        fromFrac: 0.55, toFrac: 0.04,
        entryFrac: 0.55, entryDir: -1,
        dest: 'SR-542',
        mapLabel: 'KELLY ↓ 542',
        brief: 'BACK TO THE HIGHWAY. KELLY IS DONE BEHIND YOU.',
        radio: 'DISPATCH: SMITH WEST TO THE GUIDE. HANNEGAN BETWEEN BAKERVIEW AND VAN WYCK IS CLOSED — CULVERT. DO NOT CUT NORTH ON HANNEGAN.'
      },
      {
        /* EASTBOUND on 542 (MP rising) is dir -1 on baker_stjoe. This
         * leg said dir 1; applyLegOnCurrentTrack silently swapped the
         * ends and the rig teleported to Smith heading west, skipping
         * the half-mile-east beat the radio just called. v6.63 */
        stage: 'baker_stjoe', dir: -1,
        fromMP: 7.48, toMP: 8.86,
        entryMp: 7.48, entryDir: -1,
        dest: 'SMITH RD',
        mapLabel: '542 → SMITH',
        brief: 'EAST A HALF MILE TO SMITH. THEN WEST ON THE GRID THE COUNTY STILL HAS.',
        radio: 'DISPATCH: SMITH IS OPEN TO THE GUIDE. HEMMI IS NOT. NOON CORNER IS STANDING WATER. STAY ON SMITH.'
      },
      {
        stage: 'smith_rd', dir: 1,
        fromFrac: 0.04, toFrac: 0.92,
        entryFrac: 0.04, entryDir: 1,
        dest: 'I-5 / GUIDE',
        mapLabel: 'SMITH → I-5',
        brief: 'SMITH WEST. PAST NOON. PAST KLINE. GUIDE AND I-5 AHEAD.',
        radio: 'DISPATCH: ST JOE IS ON 542 WEST OF THE INTERCHANGE. TAKE THE GUIDE SOUTH TO 542. ST JOE IS STILL THE HOUSE.'
      },
      {
        stage: 'guide_sr539', dir: -1,
        fromFrac: 0.55, toFrac: 0.08,
        entryFrac: 0.55, entryDir: -1,
        dest: 'SR-542',
        mapLabel: '539 ↓ 542',
        brief: 'GUIDE SOUTH. BACK TO THE HIGHWAY AT THE CITY EDGE.',
        radio: 'DISPATCH: 542 WEST INTO ST JOE. THE WINTER GRID LOST THREE ROADS. YOU KEPT ONE.'
      },
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 2.5, toMP: 0.15,
        entryMp: 2.5, entryDir: 1,
        dest: 'PEACEHEALTH ST JOSEPH',
        mapLabel: '542 → ST JOE',
        brief: 'LAST MILES ON 542. ST JOSEPH.',
        radio: 'DISPATCH: YOU ARE CLEAR TO THE RAMP. ST JOE IS THE END.'
      }
    ]
  };

  MISSION.horror_flood_nooksack = MISSION.flood_nooksack_vgh;
  MISSION.horror_flood_skagit = MISSION.flood_skagit_harbor;
  MISSION.horror_flood_grid = MISSION.flood_grid_stjoe;

  /* ========================================================================
   * MODULE: GLACIER CUTOFF  (542 water/debris — reverse west only)
   * ========================================================================
   *
   * Real pattern (2021 / 2025 / seasonal): SR-542 closed Maple Falls ~MP 27.5
   * class; east of Glacier repair windows; Glacier access cut; Hannegan /
   * Church die with upper highway. Dispatch wants the mountain; the road
   * kills eastbound and forces the west-side car to St Joe.
   */
  MISSION.storm_glacier_cutoff = {
    id: 'storm_glacier_cutoff',
    kind: 'TRANSPORT',
    module: 'GLACIER CUTOFF',
    name: 'GLACIER CUTOFF — ST JOE',
    dest: 'PEACEHEALTH ST JOSEPH',
    bound: 'W',
    vip: true,
    horror: true,
    clock: 0,
    months: [11, 12, 1, 2, 3],
    monthWeight: { 11: 2.0, 12: 3.0, 1: 2.5, 2: 2.0, 3: 1.5 },
    brief: 'WINTER 542. DISPATCH WANTS GLACIER. THE HIGHWAY WILL DISAGREE.',
    stage: 'baker_stjoe',
    legs: [
      {
        stage: 'baker_stjoe', dir: -1,
        fromMP: 22.88, toMP: 27.2,
        dest: 'MAPLE FALLS',
        mapLabel: '542 → MAPLE',
        brief: 'EAST ON 542. KENDALL. MAPLE FALLS. PLAN: GLACIER. PATIENT NEEDS THE HALL.',
        radio: 'DISPATCH: GLACIER IS STILL OPEN. PUSH EAST. WATER IS HIGH BUT THE HIGHWAY IS MOVING.'
      },
      {
        stage: 'baker_stjoe', dir: -1,
        fromMP: 27.2, toMP: 27.6,
        entryMp: 27.2, entryDir: -1,
        dest: '542 BLOCKED',
        mapLabel: 'CUTOFF',
        brief: 'WATER AND DEBRIS ON 542. MAPLE FALLS. NO ETA.',
        radio: 'DISPATCH: FIVE-FORTY-TWO CLOSED AT MAPLE FALLS. NO THROUGH TRAFFIC. GLACIER IS STRANDED EAST OF YOU. TURN AROUND NOW.'
      },
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 27.6, toMP: 22.88,
        entryMp: 27.6, entryDir: 1,
        dest: 'KENDALL',
        mapLabel: '542 ↓ KENDALL',
        brief: 'WEST ONLY. BACK TO KENDALL. DO NOT TRY THE CLOSURE.',
        radio: 'DISPATCH: HANNEGAN HIGH AND CHURCH ARE CLOSED WITH THE HIGHWAY. YOU ARE THE WEST-SIDE CAR. ST JOE IS THE HOUSE.'
      },
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 22.88, toMP: 0.15,
        entryMp: 22.88, entryDir: 1,
        dest: 'PEACEHEALTH ST JOSEPH',
        mapLabel: '542 → ST JOE',
        brief: 'WEST ON 542. PAST DEMING. PAST NUGENT\'S. ST JOSEPH.',
        radio: 'DISPATCH: EAST IS DONE UNTIL CREWS CLEAR IT. YOU BEAT THE CUTOFF THE LONG WAY WEST.'
      }
    ]
  };

  /* ========================================================================
   * MODULE: PRAIRIE UNDER  (Sumas → Abbotsford dies — Lynden is the line)
   * ========================================================================
   *
   * Real pattern: 1990 Everson→Sumas Overflow doctrine; 2021 Nooksack into
   * Abbotsford lake-bottom; 2025 Badger @ Van Buren border close / personnel
   * evacuated. Dispatch wants Abby via Sumas; Prairie kills the push; VGH
   * via Lynden is the only care left.
   */
  MISSION.storm_prairie_abby = {
    id: 'storm_prairie_abby',
    kind: 'TRANSPORT',
    module: 'PRAIRIE UNDER',
    name: 'PRAIRIE UNDER — VGH',
    dest: 'VANCOUVER GENERAL',
    crossing: 'LYNDEN / ALDERGROVE',
    bound: 'N',
    vip: true,
    horror: true,
    clock: 0,
    months: [11, 12, 1, 2],
    monthWeight: { 11: 2.5, 12: 1.5, 1: 1.2, 2: 4.0 },
    brief: 'WINTER OVERFLOW. DISPATCH WANTS SUMAS AND ABBY. THE PRAIRIE WILL TAKE THE PLAN.',
    stage: 'sumas_north',
    legs: [
      {
        stage: 'sumas_north', dir: 1,
        fromFrac: 0.08, toFrac: 0.92,
        dest: 'SUMAS BORDER',
        mapLabel: '9 N → SUMAS',
        brief: 'SR-9 NORTH. SUMAS. PLAN: CROSSING. ABBOTSFORD REGIONAL.',
        radio: 'DISPATCH: SUMAS IS STILL OPEN. BADGER IS WET BUT MOVING. PUSH THE LINE.'
      },
      {
        stage: 'sumas_abbotsford', dir: 1,
        fromFrac: 0.06, toFrac: 0.40,
        entryFrac: 0.06, entryDir: 1,
        dest: 'PRAIRIE EDGE',
        mapLabel: 'SUMAS → PRAIRIE',
        brief: 'ACROSS THE LINE. PRAIRIE AHEAD. ABBY WAS THE HOUSE.',
        radio: 'DISPATCH: PRAIRIE UNDER. ABBOTSFORD DIVERT. DO NOT COMMIT EAST. WATER ON THE OVERFLOW. TURN AROUND NOW.'
      },
      {
        stage: 'sumas_abbotsford', dir: -1,
        fromFrac: 0.40, toFrac: 0.06,
        entryFrac: 0.40, entryDir: -1,
        dest: 'SUMAS LINE',
        mapLabel: 'PRAIRIE ↓ LINE',
        brief: 'BACK TO THE LINE. THE PRAIRIE IS DONE BEHIND YOU.',
        radio: 'DISPATCH: BORDER PERSONNEL EVACUATING. BADGER CLASS CLOSE. BACK INTO THE US. LYNDEN IS YOUR LINE.'
      },
      {
        stage: 'sumas_north', dir: -1,
        fromFrac: 0.92, toFrac: 0.12,
        entryFrac: 0.92, entryDir: -1,
        dest: 'EVERSON BAND',
        mapLabel: '9 ↓ EVERSON',
        brief: 'SOUTH ON NINE. AWAY FROM SUMAS. BACK TOWARD EVERSON.',
        radio: 'DISPATCH: SOUTH TO THE FIVE-FORTY-SIX TURN. NOT SUMAS. LYNDEN IS YOUR LINE.'
      },
      {
        stage: 'everson_north', dir: -1,
        fromFrac: 0.88, toFrac: 0.72,
        entryFrac: 0.88, entryDir: -1,
        dest: 'SR-546',
        mapLabel: '9 → 546',
        brief: 'SR-9 SOUTH TO THE FIVE-FORTY-SIX JUNCTION. WEST TO LYNDEN.',
        radio: 'DISPATCH: FIVE-FORTY-SIX WEST. VGH IS STILL THE HOUSE. THE PRAIRIE NEVER REOPENED.'
      },
      {
        stage: 'lynden_west', dir: 1,
        fromFrac: 0.08, toFrac: 0.92,
        entryFrac: 0.08, entryDir: 1,
        dest: 'LYNDEN CROSSING',
        mapLabel: '546 → LYNDEN',
        brief: 'SR-546 WEST. LYNDEN. THE CROSSING THAT STILL WORKS.',
        radio: 'DISPATCH: AFTER THE LINE KEEP NORTH. YOU BEAT THE OVERFLOW.'
      },
      {
        stage: 'lynden_vgh', dir: 1,
        fromFrac: 0.08, toFrac: 0.96,
        entryFrac: 0.08, entryDir: 1,
        dest: 'VANCOUVER GENERAL',
        mapLabel: '→ VGH',
        brief: 'ACROSS. GUIDE / 13 / ONE. OAK TO VGH.',
        radio: 'DISPATCH: YOU BEAT THE OVERFLOW THE LONG WAY. VGH IS THE END.'
      }
    ]
  };

  /* ========================================================================
   * MODULE: BIG BLOW  (Columbus-class timber — trees, not river)
   * ========================================================================
   *
   * Real pattern: 12 Oct 1962 Columbus Day Storm (Whatcom: 98 mph BLI,
   * Lynden/Ferndale parks impassable, barns, power days). Same grammar as
   * Inauguration Day 1993 / Hanukkah Eve 2006 — path kills are timber.
   * October only (strict). No new mesh: reverse/detour on staged roads.
   */
  MISSION.storm_columbus = {
    id: 'storm_columbus',
    kind: 'TRANSPORT',
    module: 'BIG BLOW',
    name: 'BIG BLOW — ST JOE',
    dest: 'PEACEHEALTH ST JOSEPH',
    bound: 'W',
    vip: true,
    horror: true,
    clock: 0,
    months: [10],
    monthWeight: { 10: 5.0 },
    brief: 'OCTOBER WIND. DISPATCH WANTS 542 STRAIGHT IN. THE TIMBER DISAGREES.',
    stage: 'baker_stjoe',
    legs: [
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 14.57, toMP: 7.48,
        dest: 'KELLY RD',
        mapLabel: '542 → KELLY',
        brief: 'WEST ON 542. ST JOE AHEAD. WIND IS UP. PLAN WAS NEVER THE GRID.',
        radio: 'DISPATCH: TREES DOWN ON 542 WEST OF HANNEGAN. DO NOT STAY ON THE HIGHWAY INTO TOWN. TAKE KELLY WEST.'
      },
      {
        stage: 'kelly_rd', dir: 1,
        fromFrac: 0.04, toFrac: 0.50,
        entryFrac: 0.04, entryDir: 1,
        dest: 'KELLY MID',
        mapLabel: 'KELLY W',
        brief: 'KELLY WEST. POWER IS OUT. TREES IN THE LANES.',
        radio: 'DISPATCH: KELLY BLOCKED WEST OF THE STABLES. TIMBER. TURN AROUND. BACK TO 542. TAKE SMITH. HEMMI IS ALREADY DOWN.'
      },
      {
        stage: 'kelly_rd', dir: -1,
        fromFrac: 0.50, toFrac: 0.04,
        entryFrac: 0.50, entryDir: -1,
        dest: 'SR-542',
        mapLabel: 'KELLY ↓ 542',
        brief: 'BACK TO THE HIGHWAY. KELLY IS TIMBER BEHIND YOU.',
        radio: 'DISPATCH: SMITH WEST TO THE GUIDE. HANNEGAN IS TREES FROM BAKERVIEW TO VAN WYCK. DO NOT CUT NORTH ON HANNEGAN.'
      },
      {
        /* EASTBOUND on 542 (MP rising) is dir -1 on baker_stjoe. This
         * leg said dir 1; applyLegOnCurrentTrack silently swapped the
         * ends and the rig teleported to Smith heading west, skipping
         * the half-mile-east beat the radio just called. v6.63 */
        stage: 'baker_stjoe', dir: -1,
        fromMP: 7.48, toMP: 8.86,
        entryMp: 7.48, entryDir: -1,
        dest: 'SMITH RD',
        mapLabel: '542 → SMITH',
        brief: 'EAST A HALF MILE TO SMITH. THE GRID ROAD THAT STILL MOVES.',
        radio: 'DISPATCH: SMITH IS OPEN TO THE GUIDE. LYNDEN AND FERNDALE PARKS ARE IMPASSABLE. STAY ON SMITH.'
      },
      {
        stage: 'smith_rd', dir: 1,
        fromFrac: 0.04, toFrac: 0.92,
        entryFrac: 0.04, entryDir: 1,
        dest: 'I-5 / GUIDE',
        mapLabel: 'SMITH → I-5',
        brief: 'SMITH WEST. PAST NOON. PAST KLINE. GUIDE AHEAD.',
        radio: 'DISPATCH: POWER OUT COUNTYWIDE. DISPATCH ON BACKUP. GUIDE SOUTH TO 542. ST JOE IS STILL THE HOUSE.'
      },
      {
        stage: 'guide_sr539', dir: -1,
        fromFrac: 0.55, toFrac: 0.08,
        entryFrac: 0.55, entryDir: -1,
        dest: 'SR-542',
        mapLabel: '539 ↓ 542',
        brief: 'GUIDE SOUTH. BACK TO THE HIGHWAY AT THE CITY EDGE.',
        radio: 'DISPATCH: 542 WEST INTO ST JOE. THE BLOW TOOK THREE ROADS. YOU KEPT ONE.'
      },
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 2.5, toMP: 0.15,
        entryMp: 2.5, entryDir: 1,
        dest: 'PEACEHEALTH ST JOSEPH',
        mapLabel: '542 → ST JOE',
        brief: 'LAST MILES ON 542. ST JOSEPH.',
        radio: 'DISPATCH: YOU BEAT THE BIG BLOW. ST JOE IS THE END.'
      }
    ]
  };

  /* ========================================================================
   * MODULE: I-5 SLIDE  (freeway dies — long south around)
   * ========================================================================
   *
   * Real pattern: Nov 2021 landslides NB I-5 south of Bellingham (hours/days
   * class). Dispatch wants Harborview on the freeway; slides kill the short
   * plan; long way via 542 → 9 → 20 → I-5 south of the mess.
   */
  MISSION.storm_i5_slide = {
    id: 'storm_i5_slide',
    kind: 'TRANSPORT',
    module: 'I-5 SLIDE',
    name: 'I-5 SLIDE — HARBORVIEW',
    dest: 'HARBORVIEW MEDICAL CENTER',
    bound: 'S',
    vip: true,
    horror: true,
    clock: 0,
    months: [11, 12, 1, 2],
    monthWeight: { 11: 3.0, 12: 1.5, 1: 1.2, 2: 2.0 },
    brief: 'WINTER FREEWAY. DISPATCH WANTS HARBORVIEW ON I-5. THE HILL WILL DISAGREE.',
    stage: 'baker_stjoe',
    legs: [
      {
        stage: 'baker_stjoe', dir: 1,
        fromMP: 9.98, toMP: 2.5,
        dest: 'I-5',
        mapLabel: '542 → I-5',
        brief: 'WEST ON 542. I-5 SOUTH WAS THE PLAN. HARBORVIEW.',
        radio: 'DISPATCH: FREEWAY IS OPEN. SOUTH TO SEATTLE. DO NOT DELAY.'
      },
      {
        stage: 'harborview_i5', dir: 1,
        fromFrac: 0.05, toFrac: 0.14,
        entryFrac: 0.05, entryDir: 1,
        dest: 'SLIDE ZONE',
        mapLabel: 'I-5 SLIDE',
        brief: 'I-5 SOUTH. SLIDES AHEAD SOUTH OF BELLINGHAM.',
        radio: 'DISPATCH: I-5 CLOSED — SLIDES SOUTH OF BELLINGHAM. NO ETA. TURN AROUND. FREEWAY PLAN IS DEAD.'
      },
      {
        stage: 'harborview_i5', dir: -1,
        fromFrac: 0.14, toFrac: 0.05,
        entryFrac: 0.14, entryDir: -1,
        dest: 'BELLINGHAM',
        mapLabel: 'I-5 ↓ 542',
        brief: 'NORTH OFF THE FREEWAY. BACK TO 542.',
        radio: 'DISPATCH: NEW PLAN. EAST ON FIVE-FORTY-TWO. NINE SOUTH. TWENTY WEST. REJOIN I-5 SOUTH OF THE SLIDES.'
      },
      {
        stage: 'baker_stjoe', dir: -1,
        fromMP: 2.5, toMP: 14.57,
        entryMp: 2.5, entryDir: -1,
        dest: 'DEMING / SR-9',
        mapLabel: '542 → DEMING',
        brief: 'EAST ON 542. DEMING. NINE SOUTH IS YOUR LONG WAY.',
        radio: 'DISPATCH: AT DEMING TAKE NINE SOUTH. DO NOT TRY THE FREEWAY AGAIN FROM BELLINGHAM.'
      },
      {
        stage: 'nooksack_sr9', dir: 1,
        fromFrac: 0.04, toFrac: 0.92,
        entryFrac: 0.04, entryDir: 1,
        dest: 'SEDRO-WOOLLEY',
        mapLabel: '9 S → SEDRO',
        brief: 'SR-9 SOUTH. SEDRO. THEN WEST ON TWENTY TO THE FREEWAY.',
        radio: 'DISPATCH: AT SEDRO TAKE TWENTY WEST. REJOIN I-5 AT BURLINGTON. HARBORVIEW IS STILL THE HOUSE.'
      },
      {
        stage: 'skagit_sr20', dir: 1,
        fromFrac: 0.08, toFrac: 0.94,
        entryFrac: 0.08, entryDir: 1,
        dest: 'I-5 / BURLINGTON',
        mapLabel: '20 W → I-5',
        brief: 'SR-20 WEST. BURLINGTON. I-5 SOUTH OF THE SLIDES.',
        radio: 'DISPATCH: FREEWAY IS OPEN FROM HERE SOUTH. NO MORE DETOURS IF THE HILL HOLDS.'
      },
      {
        stage: 'harborview_i5', dir: 1,
        fromFrac: 0.30, toFrac: 0.96,
        entryFrac: 0.30, entryDir: 1,
        dest: 'HARBORVIEW MEDICAL CENTER',
        mapLabel: 'I-5 → HARBORVIEW',
        brief: 'I-5 SOUTH. HARBORVIEW. THE LONG WAY AROUND THE SLIDES.',
        radio: 'DISPATCH: YOU BEAT THE FREEWAY THE LONG WAY. HARBORVIEW IS THE END.'
      }
    ]
  };

  /* ========================================================================
   * MODULE: PR CUTOFF  (exclave land line dies — hold the peninsula)
   * ========================================================================
   *
   * Real pattern: 2020–21 land-border restrictions; Point Roberts cut from
   * the US mainland by land; ferry/air emphasis. Mid-mission Tyee/line dies;
   * care becomes local hold (no invented roads). Destination is still a
   * place of care on the peninsula — VGH is cancelled by the line.
   */
  MISSION.storm_point_roberts = {
    id: 'storm_point_roberts',
    kind: 'TRANSPORT',
    module: 'PR CUTOFF',
    name: 'PR CUTOFF — HOLD',
    dest: 'POINT ROBERTS STATION',
    crossing: 'LINE DEAD',
    bound: 'N',
    vip: true,
    horror: true,
    clock: 0,
    months: [11, 12, 1, 2, 3],
    monthWeight: { 11: 1.5, 12: 2.0, 1: 2.0, 2: 1.5, 3: 1.2 },
    brief: 'EXCLAVE CALL. DISPATCH WANTS VGH THROUGH TSAWWASSEN. THE LINE MAY DISAGREE.',
    stage: 'point_roberts_vgh',
    legs: [
      {
        stage: 'point_roberts_vgh', dir: 1,
        fromFrac: 0.03, toFrac: 0.10,
        dest: 'PR BORDER',
        mapLabel: 'PR → LINE',
        brief: 'NORTH OFF THE PENINSULA. PLAN: TSAWWASSEN. RICHMOND. OAK. VGH.',
        radio: 'DISPATCH: LINE IS OPEN. PUSH TYEE. VGH IS THE HOUSE.'
      },
      {
        stage: 'point_roberts_vgh', dir: 1,
        fromFrac: 0.10, toFrac: 0.12,
        entryFrac: 0.10, entryDir: 1,
        dest: 'LINE BLOCKED',
        mapLabel: 'LINE DEAD',
        brief: 'LAND LINE CLOSED. NO THROUGH TO TSAWWASSEN.',
        radio: 'DISPATCH: LINE IS DEAD. LAND ONLY VIA CANADA IS OUT. TURN AROUND. HOLD THE EXCLAVE. AIR IF ARMED — OTHERWISE LOCAL CARE.'
      },
      {
        stage: 'point_roberts_vgh', dir: -1,
        fromFrac: 0.12, toFrac: 0.04,
        entryFrac: 0.12, entryDir: -1,
        dest: 'POINT ROBERTS STATION',
        mapLabel: 'PR HOLD',
        brief: 'BACK INTO THE EXCLAVE. STATION. YOU ARE THE PENINSULA CAR.',
        radio: 'DISPATCH: VGH IS CANCELLED. YOU HOLD POINT ROBERTS. FERRY AND AIR ARE THE ONLY WAYS OUT — AND THEY ARE NOT YOURS TONIGHT.'
      }
    ]
  };

  MISSION.horror_storm_glacier = MISSION.storm_glacier_cutoff;
  MISSION.horror_storm_prairie = MISSION.storm_prairie_abby;
  MISSION.horror_storm_columbus = MISSION.storm_columbus;
  MISSION.horror_storm_i5 = MISSION.storm_i5_slide;
  MISSION.horror_storm_pr = MISSION.storm_point_roberts;

  /* ------------------------------------------------------------------------
   * WHICH STAGES ACTUALLY HAVE DATA.
   *
   * The mission selector was offering five Canada runs and FOUR OF THEM
   * pointed at stages with no track file at all -- `lynden_vgh` is not even a
   * recipe in build_track.py. Selecting one failed at stage load. Offering a
   * mission that errors is worse than not offering it, and it shipped that way
   * in v1.99 and v2.00.
   *
   * The fix is not a hand-maintained blocklist, which would rot the moment a
   * stage IS built. `AidTrack.available()` reports what data exists, and this
   * filters against it -- so a mission lights up automatically the day its
   * track is built, and goes dark automatically if the data is missing. The
   * harness asserts that every mission offered resolves to a built stage.
   * ---------------------------------------------------------------------- */
  function stageBuilt(id) {
    if (!id) return true;                       // missions on the current stage
    var av = global.AidTrack && global.AidTrack.available;
    if (!av) return true;                       // no manifest: fail open
    return av().indexOf(id) >= 0;
  }

  function missionAvailable(m) {
    if (!m) return false;
    var y = (G && G.era && G.era.year) || 2020;
    if (m.maxYear && y > m.maxYear) return false;
    if (m.minYear && y < m.minYear) return false;
    /* Seasonal gate — flood/storm horror modules only in their months[].
     * Floods: Nov–Feb (Feb big winner). Glacier cutoff: Nov–Mar.
     * Columbus Big Blow: October only. PR cutoff: winter border season. */
    if (m.months && m.months.length) {
      var mo = (G && G.month) || 1;
      if (m.months.indexOf(mo) < 0) return false;
    }
    /* multi-leg: every stage in the chain must be built */
    if (m.legs && m.legs.length) {
      for (var li = 0; li < m.legs.length; li++) {
        if (!stageBuilt(m.legs[li].stage)) return false;
      }
      return true;
    }
    return stageBuilt(m.stage);
  }

  /** Weight for weighted mission pick (attract / roll). Default 1. */
  function missionMonthWeight(m, month) {
    if (!m) return 0;
    if (m.monthWeight && m.monthWeight[month] != null)
      return m.monthWeight[month];
    return 1;
  }

  /** Active leg view of a multi-leg mission (or the mission itself). */
  function activeLegSpec(M, legIndex) {
    if (!M) return null;
    if (!M.legs || !M.legs.length) return M;
    var i = legIndex === undefined || legIndex === null
      ? (G.legIndex | 0) : (legIndex | 0);
    if (i < 0) i = 0;
    if (i >= M.legs.length) i = M.legs.length - 1;
    var L = M.legs[i];
    return {
      id: M.id,
      /* A LEG MAY DECLARE ITS OWN KIND (v6.70). Until now this took the
       * mission's kind and nothing else, so a chain could never contain a
       * flown leg: `kind: 'AIR'` was only ever readable at the top level.
       * The fallback is the mission's kind, so every leg written before
       * this line existed resolves exactly as it did. */
      kind: L.kind || M.kind || 'TRANSPORT',
      name: M.name,
      stage: L.stage,
      dir: L.dir,
      fromMP: L.fromMP, toMP: L.toMP,
      fromFrac: L.fromFrac, toFrac: L.toFrac,
      dest: L.dest || M.dest,
      brief: L.brief || M.brief,
      bound: L.bound || M.bound,
      vip: M.vip,
      horror: M.horror,
      crossing: M.crossing,
      radio: L.radio,
      entryFrac: L.entryFrac, entryMp: L.entryMp, entryDir: L.entryDir,
      fromScene: false,
      toScene: false,
      /* 2026-09-18: a leg may be short on purpose (Wells Creek Road, 0.9 km
       * of switchbacks) and may carry the call scene at its start */
      shortLegOk: !!(L.shortLegOk || M.shortLegOk),
      sceneAtStart: !!L.sceneAtStart,
      legs: M.legs,
      ultimateDest: M.dest
    };
  }

  /**
   * THE KIND THAT GOVERNS RIGHT NOW (v6.70).
   *
   * `G.mission` is always the TOP-LEVEL mission — startRun sets it before it
   * narrows to leg 0 — so `G.mission.kind` answers "what sort of run is
   * this", never "what is this leg". Once a chain may mix a flown leg with
   * driven ones those are different questions, and every consumer of AIR
   * (flight arming, the arrival cutscene, the rotor bed, the coda) wants the
   * leg's answer.
   *
   * Derived, not stored: G.mission and G.legIndex are both already
   * maintained, so there is no third piece of state to keep in step.
   */
  function activeKind() {
    var M = G.mission;
    if (!M) return 'TRANSPORT';
    if (M.legs && M.legs.length) {
      var i = Math.max(0, Math.min(M.legs.length - 1, G.legIndex | 0));
      return M.legs[i].kind || M.kind || 'TRANSPORT';
    }
    return M.kind || 'TRANSPORT';
  }

  /** Every mission the player may actually be offered, in table order. */
  function availableMissions() {
    var out = [];
    for (var k in MISSION) {
      if (missionAvailable(MISSION[k])) out.push(MISSION[k]);
    }
    return out;
  }

  /** Every mission the player may CHOOSE, in a stable order.
   *
   * Douglas, after v2.20: he has never driven to Harborview the whole way, and
   * has "yet to do any Canada driving at all." The reason is not the routes --
   * they are built and dressed. It is that `rollMission()` draws from ROLLABLE,
   * which is five Mount Baker runs, and NOTHING ELSE COULD EVER BE SELECTED.
   * The Harborview and Canada missions have been sitting in the table with no
   * code path leading to them.
   *
   * An old comment claimed the Canada runs were "chosen deliberately from the
   * mission selector"; that selector was never built. This is it. */
  function chooseable() {
    /* Ordered the way a dispatcher would read them: the mountain, then the
     * valley hospitals, then the long hauls, then Canada -- and each block's
     * RETURN leg immediately after the outbound one it reverses, because the
     * pairing is the whole point of the return legs existing. */
    var order = ['transport_glacier', 'response_glacier', 'air_glacier',
                 'air_glacier_harborview',
                 'transport_stjoe',
                 'falls_parking_stjoe', 'falls_parking_glacier',
                 'hannegan_high_sumas', 'hannegan_high_lynden',
                 'flood_nooksack_vgh', 'flood_skagit_harbor', 'flood_grid_stjoe',
                 'storm_glacier_cutoff', 'storm_prairie_abby',
                 'storm_columbus', 'storm_i5_slide', 'storm_point_roberts',
                 'united_sr9', 'united_response', 'sr9_return',
                 'united_sr20', 'skagit_valley_sr20', 'whidbey_sr20',
                 'chuckanut_stjoe', 'whatcom_lakes_stjoe',
                 'skagit_valley_i5', 'skagit_valley_return',
                 'harborview_north', 'harborview_south', 'harborview_return',
                 'vip_peacearch', 'peacearch_return',
                 'vip_point_roberts', 'air_point_roberts',
                 'vip_point_roberts_stjoe',
                 'vip_whistler', 'whistler_squamish', 'whistler_return',
                 'vip_fraser', 'fraser_return',
                 'vip_transcanada', 'transcanada_return',
                 'vip_northshore', 'northshore_return',
                 'vip_lynden', 'lynden_vgh_return',
                 'vip_guide_direct',
                 'vip_sumas_kendall', 'vip_sumas_polerd',
                 'vip_everson_north', 'everson_return',
                 'vip_sumas_north', 'sumas_return',
                 'vip_lynden_west', 'lynden_west_return',
                 'vip_pacific', 'pacific_return',
                 'vip_axton_i5', 'axton_return',
                 'vip_polerd_i5', 'polerd_return',
                 'vip_i5_peacearch', 'i5_south_return'];
    var out = [];
    for (var i = 0; i < order.length; i++) {
      var m = MISSION[order[i]];
      if (m && missionAvailable(m)) out.push(m);
    }
    return out;
  }

  /** The Canada runs that are genuinely playable right now. */
  function availableCanada() {
    var out = [];
    for (var k in CANADA) {
      if (missionAvailable(CANADA[k])) out.push(CANADA[k]);
    }
    return out;
  }

  /* Which missions a seed can roll. Douglas: some runs should start already at
   * the scene, some should make you drive up to it — randomly. The Canada runs
   * are chosen deliberately from the mission selector rather than rolled, so a
   * routine aid call never turns into an international transfer by surprise. */
  /* Douglas: "be sure that the random picker does randomly have capability to
   * shuffle to Vancouver and Harborview."
   *
   * It could not: this list was five Mount Baker runs, so a rolled call never
   * left the valley. The long-haul and international runs are now in the pool
   * -- weighted DOWN by repeating the local ones, because a routine aid call
   * turning into a ninety-mile interstate transfer or a border crossing should
   * be an event, not the norm. Roughly: local 8 in 11, Harborview 2 in 11,
   * across the line 1 in 11.
   *
   * Anything whose stage is not built is filtered out by rollMission(), so an
   * entry here is a statement of intent rather than a promise. */
  /* The Skagit hospitals and the return legs join the pool at the same low
   * weight the long hauls carry: a routine aid call turning into a return
   * transfer from Vancouver should be an event, not the norm. Roughly local
   * 8 in 16, Skagit 3 in 16, Harborview 2 in 16, across the line 1 in 16, a
   * return leg 2 in 16. */
  var ROLLABLE = ['transport_glacier', 'transport_glacier', 'transport_glacier',
                  'response_glacier', 'response_glacier',
                  'air_glacier', 'transport_stjoe', 'transport_stjoe',
                  'united_sr9', 'skagit_valley_i5', 'united_response',
                  'whidbey_sr20',
                  'chuckanut_stjoe', 'whatcom_lakes_stjoe',
                  'harborview_north', 'harborview_south',
                  'harborview_return', 'sr9_return',
                  'vip_peacearch'];

  /* A mission that genuinely belongs on this stage.
   *
   * Preference order: something explicitly bound to the stage, then anything
   * with no stage at all (those live on the Mount Baker highway by default),
   * and only then the safe fallback. Used when a mission arrives attached to
   * a track that is not loaded -- see the note in startRun. */
  /* ---- THE DEGENERATE-LEG LOG ---------------------------------------------
   *
   * Douglas: "useful dump-data for the next Claude Code post-jam session that
   * feeds you a dump txt in the directory. The player only sees, in the blink
   * of an eye, that you picked a different R-key random result ... but then
   * you quietly are fixing it later for true."
   *
   * That is the right split, and it is worth naming what each half is for.
   *
   * The SILENT RE-ROLL is a shipping decision: at the dispatch screen nothing
   * has been promised to the player, so quietly choosing a different call
   * costs them nothing and spares them a broken run during the jam.
   *
   * THIS is the other half, and it is the half that matters afterwards. Every
   * substitution is recorded with the full state that produced it -- mission,
   * stage, direction, both endpoints, the scene milepost, the track length and
   * its scale. That is everything needed to reproduce the fault offline
   * without a browser, which is precisely what I did not have this session and
   * had to reason my way around instead.
   *
   * Kept in memory and offered two ways: printed to the console as one dense
   * line each, and available as a text blob via AidGame.legLog() so it can be
   * copied straight out of the page into a file next to this one. A silent
   * fallback with no evidence behind it is how a bug becomes permanent.
   */
  /* NOTE TO THE NEXT SESSION: this is a general instrument, not a zero-length
   * instrument. It happens to have been built to catch degenerate legs, but
   * what it really is is "dump the full resolving state at the moment
   * something looked wrong" -- and that shape suits plenty of other faults
   * worth chasing later: legs that resolve fine but time out impossibly,
   * checkpoints landing outside their stage, forks that never fire, handoffs
   * that pick a destination nobody can reach. Add a `kind` and call
   * logDegenerate() from wherever the next mystery lives; the format and the
   * F6 export already work. Repurpose it freely. */
  var LEG_LOG = [];

  function logDegenerate(kind, M, stageId, track, sceneM, d, g) {
    var rec = {
      when: new Date().toISOString(),
      kind: kind,
      mission: (M && M.id) || '?',
      missionStage: (M && M.stage) || '(unbound)',
      loadedStage: stageId,
      dir: (M && M.dir) || 0,
      fromMP: (M && M.fromMP), toMP: (M && M.toMP),
      fromFrac: (M && M.fromFrac), toFrac: (M && M.toFrac),
      fromScene: !!(M && M.fromScene), toScene: !!(M && M.toScene),
      start: Math.round(d), goal: Math.round(g),
      leg: Math.round(Math.abs(g - d)),
      sceneM: Math.round(sceneM),
      callMp: G.call ? Math.round(G.call.mp * 100) / 100 : null,
      trackLen: track ? Math.round(track.length) : 0,
      mpStart: track ? track.mpStart : null,
      mpDir: track ? track.mpDir : null,
      mpUnit: track ? track.mpUnit : null,
      seed: G.seed, month: G.month,
      era: G.era ? G.era.year : null
    };
    LEG_LOG.push(rec);
    if (LEG_LOG.length > 200) LEG_LOG.shift();
    console.error('[LEGLOG] ' + JSON.stringify(rec));
    return rec;
  }

  /** The whole log as text, ready to be pasted into a file for the next session. */
  function legLog() {
    var out = ['# GLACIER AID CALL - degenerate leg log',
               '# Every line is a mission whose leg resolved too short to drive.',
               '# Paste this next to game.js as LEGLOG.txt for the post-jam fix.',
               '# fields: mission | missionStage | loadedStage | dir | start | goal |' +
               ' leg | sceneM | callMp | trackLen | mpStart/mpDir/mpUnit | seed',
               ''];
    for (var i = 0; i < LEG_LOG.length; i++) {
      var r = LEG_LOG[i];
      out.push([r.when, r.kind, r.mission, r.missionStage, r.loadedStage,
                'dir=' + r.dir, 'start=' + r.start, 'goal=' + r.goal,
                'leg=' + r.leg, 'scene=' + r.sceneM, 'mp=' + r.callMp,
                'len=' + r.trackLen,
                r.mpStart + '/' + r.mpDir + '/' + r.mpUnit,
                'seed=' + r.seed].join(' | '));
    }
    if (!LEG_LOG.length) out.push('(nothing recorded - no degenerate legs this session)');
    return out.join('\n');
  }

  function missionForStage(stageId) {
    return missionForStagePrefer(stageId, null);
  }

  /** Pick a mission that belongs on this stage — never a random RETURN first.
   *
   * The old first-match walk returned whatever key order put first. On
   * peacearch_vgh that was often peacearch_return (south to St Joe) while the
   * player was mid VIP north to VGH — exactly the "ski area call dumped me at
   * Peace Arch going the wrong way" family of shenanigans.
   *
   * Preference: same dest as prefer → same kind outbound → any non-return
   * TRANSPORT on stage → any mission on stage → baker unbound fallback. */
  function missionForStagePrefer(stageId, prefer) {
    var k, m, sameDest = null, sameKind = null, outbound = null, any = null;
    var preferDest = prefer && prefer.dest;
    var preferKind = prefer && prefer.kind;
    for (k in MISSION) {
      m = MISSION[k];
      if (!m || !m.id) continue;
      if (m.stage && m.stage !== stageId) continue;
      if (!m.stage) {
        if (stageId === 'baker_stjoe' && !any) any = m;
        continue;
      }
      if (!any) any = m;
      if (m.isReturn) continue;
      if (!outbound) outbound = m;
      if (preferDest && m.dest === preferDest && !sameDest) sameDest = m;
      if (preferKind && m.kind === preferKind && !sameKind) sameKind = m;
    }
    return sameDest || sameKind || outbound || any || null;
  }

  /** True when this mission is a real Mount Baker wreck call (scene MP 44–55). */
  function isBakerSceneMission(m) {
    if (!m) return false;
    var st = m.stage || 'baker_stjoe';
    if (st !== 'baker_stjoe') return false;
    return !!(m.fromScene || m.toScene ||
              m.id === 'transport_stjoe' || m.id === 'transport_glacier' ||
              m.id === 'air_glacier' || m.id === 'response_glacier' ||
              m.id === 'response_stjoe');
  }

  /** True when this stage is a valid place to complete the current mission. */
  function stageServesMission(stageId, M) {
    if (!M) return true;
    /* multi-leg horror chains: any stage still ahead (or current) is on-route */
    if (M.legs && M.legs.length) {
      var i0 = G.legIndex | 0;
      for (var i = Math.max(0, i0 - 1); i < M.legs.length; i++) {
        if (M.legs[i].stage === stageId) return true;
      }
      if (G.careDest && STAGES[stageId] &&
          STAGES[stageId].dest === G.careDest) return true;
      /* mid-stage divert campus (Skagit on harborview_i5, etc.) */
      if (G.carrying && G.careDest && G.track && stageId === G.track.id &&
          careCampusMetres(G.careDest, G.track) != null) return true;
      return false;
    }
    var home = M.stage || G.missionHomeStage || 'baker_stjoe';
    if (!stageId || stageId === home) {
      /* Loaded finish is only honest at careDest campus — home stage alone
       * is not enough when radio diverted (Harborview home ≠ Skagit order). */
      if (G.carrying && G.careDest && G.track && stageId === G.track.id) {
        return careCampusMetres(G.careDest, G.track) != null ||
               (STAGES[stageId] && STAGES[stageId].dest === G.careDest);
      }
      return true;
    }
    /* carrying to a care facility that this stage claims as dest */
    if (G.carrying && G.careDest && STAGES[stageId] &&
        STAGES[stageId].dest === G.careDest) return true;
    /* carrying to a mid-stage campus hosted on this centreline */
    if (G.carrying && G.careDest && G.track && stageId === G.track.id &&
        careCampusMetres(G.careDest, G.track) != null) return true;
    /* RESPONSE: scene lives on home stage only */
    if (M.kind === 'RESPONSE') return false;
    return false;
  }

  /** True when this call is a flood/storm horror module (path blocks, detours). */
  function isHorrorRun() {
    return !!(G.mission && G.mission.horror);
  }

  /**
   * HORROR INTENSITY — continuous 0..1 sub-scale, then snapped to a display
   * multiplier (2X..12X) for the minimap badge and score bonuses.
   *
   * Douglas: intensity of the horror gives a multiplier next to the skull
   * ("6X" "8X"), colour-cycling like the DPS copyright. That mult multiplies
   * distance-driven score, every car pass, and extra for fireball pass-through.
   *
   * Sub-intensity is the fractional remainder inside the current X band —
   * used to micro-scale pass/fireball lumps so two "6X" moments still differ.
   */
  function horrorIntensity() {
    if (!isHorrorRun()) return 0;
    var slip = 0;
    try { slip = horrorSlipFactor(); } catch (e) { slip = 0; }
    var wx = G.wx || {};
    var inten = wx.intensity || 0;
    var kind = wx.kind || '';
    var M = G.mission;
    var nLegs = (M && M.legs && M.legs.length) || 1;
    var leg = Math.max(0, G.legIndex | 0);
    var legFrac = nLegs > 1 ? Math.min(1, leg / (nLegs - 1)) : 0.25;
    var miasma = Math.min(1, G.miasmaFog || 0);
    var inFb = G._inFireball ? 1 : 0;
    /* nearby road blasts raise the pressure */
    var blastN = 0;
    var live = global.AidRender && global.AidRender.live;
    var rb = live && live.roadBlasts;
    if (rb && rb.count) {
      try { blastN = rb.count() | 0; } catch (e2) { blastN = 0; }
    }
    if (!blastN && G.pendingBlasts) blastN = G.pendingBlasts.length;
    var splash = G.splashing ? 0.12 : 0;
    var passes = Math.min(1, (G.legClosePasses || 0) * 0.08);
    var raw =
      0.18 +
      Math.min(0.34, slip * 0.30) +
      inten * 0.16 +
      (kind === 'snow' || kind === 'ice' || kind === 'flood' ? 0.08 : 0) +
      legFrac * 0.14 +
      Math.min(0.12, blastN * 0.035) +
      miasma * 0.10 +
      inFb * 0.16 +
      splash +
      passes * 0.06;
    return Math.max(0, Math.min(1, raw));
  }

  /** Integer score / badge multiplier: 1 off-horror, else 2..12. */
  function horrorScoreMult() {
    var i = horrorIntensity();
    if (i <= 0) return 1;
    /* 2X floor so every horror call pays; 12X ceiling when hell is open */
    return Math.max(2, Math.min(12, 2 + Math.floor(i * 10.999)));
  }

  /** 0..1 inside the current mult band (sub-intensity for bonus micro-scale). */
  function horrorSubIntensity() {
    var i = horrorIntensity();
    if (i <= 0) return 0;
    var band = i * 11;
    return band - Math.floor(band);
  }

  /** Effective bonus scale: discrete mult × soft sub-tier (0.85..1.20). */
  function horrorBonusScale() {
    var mult = horrorScoreMult();
    if (mult <= 1) return 1;
    var sub = horrorSubIntensity();
    return mult * (0.85 + sub * 0.35);
  }

  /** Publish intensity fields on G for the HUD (call once per sim frame). */
  function updateHorrorScoreState() {
    if (!isHorrorRun()) {
      G.horrorIntensity = 0;
      G.horrorMult = 1;
      G.horrorSub = 0;
      G.horrorPeakMult = G.horrorPeakMult || 1;
      return;
    }
    G.horrorIntensity = horrorIntensity();
    G.horrorMult = horrorScoreMult();
    G.horrorSub = horrorSubIntensity();
    if ((G.horrorMult || 1) > (G.horrorPeakMult || 1)) {
      G.horrorPeakMult = G.horrorMult;
    }
  }

  /**
   * Dispatcher's sympathy when the road itself is the enemy.
   * Douglas: if you're stuck in a horror story they would be sympathetic —
   * so anger cools instead of climbing. 0 = no mercy, 1 = full cooldown.
   */
  function dispatchSympathy() {
    if (!isHorrorRun()) return 0;
    var slip = 0;
    try { slip = horrorSlipFactor(); } catch (e) { slip = 0; }
    /* base sympathy on any horror call; more when ice/flood/snow is fighting you */
    return Math.min(1, 0.58 + Math.min(0.42, slip * 0.55));
  }

  /** Gentle off-path radio. ROOKIE: never. Others: rare soft lines only.
   * Horror runs: longer fuse + cooldown + sympathetic voice (not anger). */
  function maybeRoamRadio(dt) {
    var D = G.difficulty || DIFFICULTY[1];
    if (!D || D.id === 'rookie') return;          /* full free roam, no intercept */
    if (G.sideRoad) return;
    var sym = dispatchSympathy();
    /* COOLDOWN: on a horror call, dispatch forgets how mad they were.
     * Drain accumulated "you wandered" metres and step the warning ladder
     * back down so a long flooded crawl does not escalate to angry radio. */
    if (sym > 0.15) {
      var drain = (14 + sym * 48) * dt;           /* ~14–62 m/s forgotten */
      G.roamMetres = Math.max(0, (G.roamMetres || 0) - drain);
      G._roamCoolT = (G._roamCoolT || 0) + dt;
      /* every ~18–36 s of misery, drop one anger beat */
      var coolEvery = 36 - sym * 18;
      if (G._roamCoolT >= coolEvery) {
        G._roamCoolT = 0;
        if ((G._roamWarned || 0) > 0) G._roamWarned -= 1;
      }
    }
    var metres = G.roamMetres || 0;
    var tier = D.id === 'arcade' ? 2 : (D.id === 'veteran' ? 1 : 0);
    /* NORMAL: one mild after ~2.5 km. VETERAN: firmer after 1.5. ARCADE: angry
     * after 1 km — still no forced hand-off for stage forks (only side roads).
     * Horror: stretch the fuse (up to ~3×) so detours are not "mad dispatch". */
    var fuse = 1 + sym * 2.2;
    var thresholds = tier === 2 ? [800, 1600, 2800]
                   : tier === 1 ? [1500, 3000, 0]
                   :              [2500, 0, 0];
    if (fuse > 1.01) {
      for (var ti = 0; ti < thresholds.length; ti++) {
        if (thresholds[ti]) thresholds[ti] = Math.round(thresholds[ti] * fuse);
      }
    }
    var linesAngry = [
      'DISPATCH - CONFIRM YOU ARE STILL ON THE CALL',
      'DISPATCH - THAT IS NOT THE SHORTEST ROUTE',
      'DISPATCH - GET BACK ON THE ASSIGNED ROUTE WHEN YOU CAN'
    ];
    /* Same beats, softer voice — they know you are in a horror story. */
    var linesSoft = [
      'DISPATCH - COPY YOUR DELAY - ROAD CONDITIONS NOTED',
      'DISPATCH - TAKE THE TIME YOU NEED - WE KNOW THE ROADS',
      'DISPATCH - HOLD SAFE - WORKING THE REROUTE WITH YOU'
    ];
    var lines = sym > 0.35 ? linesSoft : linesAngry;
    for (var i = 0; i < 3; i++) {
      if (!thresholds[i] || metres < thresholds[i]) continue;
      if ((G._roamWarned || 0) > i) continue;
      G._roamWarned = i + 1;
      say(lines[i], 3.0);
      if (global.AidSfx && !G.attract && global.AidSfx.squelch) {
        /* softer squelch when sympathetic — not the angry ladder tone */
        var sq = (sym > 0.35 ? 0.28 : 0.4) + i * (sym > 0.35 ? 0.05 : 0.1);
        global.AidSfx.squelch((G.era && G.era.decade) || 1980, sq);
      }
    }
  }

  function rollMission(seed, year) {
    var k = api();
    var s = k.ac_mix((seed ^ 0x5eed1234) >>> 0);
    var mo = (G && G.month) || 1;
    /* Weighted pool: flood/storm horror modules count multiple times in
     * their peak months (monthWeight). Off-season filtered by months[]. */
    var pool = [];
    for (var ri = 0; ri < ROLLABLE.length; ri++) {
      var mid = ROLLABLE[ri];
      var mm = MISSION[mid];
      if (!missionAvailable(mm)) continue;
      var w = Math.max(1, Math.round(missionMonthWeight(mm, mo) * 2));
      for (var wi = 0; wi < w; wi++) pool.push(mid);
    }
    if (!pool.length) pool = ['transport_glacier'];
    var pick = pool[(s >>> 5) % pool.length];
    var m = MISSION[pick];
    // the landing zone was built over; no air transfers in the later eras
    if (m.maxYear && year > m.maxYear) m = MISSION.transport_glacier;
    return m;
  }

  var G = {
    /* MANUAL HELICOPTER FLIGHT -- false unless the player turns it on in the
     * mission selector. Douglas wanted a fundamental switch so the shippable
     * jam build is ground-only while the flight model can still be
     * experimented with. THE CONTRACT: anything that enters flight must check
     * this flag. */
    airEnabled: false,
    phase: PHASE.BOOT,
    track: null,
    stage: null,
    era: null,
    eraIndex: 5,
    month: 1,
    seed: 1,
    units: 'mph',
    /* WHAT TIME IT IS. Until v3.20 the game had no time of day at all: `night`
     * was faked from the MONTH, so an October run was "night" at noon. See
     * daylight.js. Default 14:00 -- an afternoon call, which is what the
     * dispatch fiction has always implied. */
    hour: 14,
    lightLevel: 1,
    distance: 0,
    lateral: 0,
    speed: 0,
    yaw: 0,
    drift: 0,
    curv: 0,
    wx: null,
    gust: 0,
    splashing: false,
    patient: 1,
    time: 0,
    elapsed: 0,
    score: 0,
    gear: 0,
    checkpointsHit: 0,
    nextCp: 0,
    sceneM: null,
    forksTaken: null,
    redispatched: false,
    needReverse: false,
    rerouteFrom: null,
    rerouteDx: null,
    dxNow: null,
    dxToast: 0,
    forkPromptIdx: -1,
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

  /* AC_MAX_TRAFFIC in the kernel. Asking for more than this is silently
   * clamped there, but asking for it here would be a lie in the source. */
  var TRAFFIC_MAX = 48;

  /** How many other vehicles this road should carry. */
  function trafficCount() {
    var t = G.track;
    if (G.stage && G.stage.connector) return 0;
    if (!t || !t.divided) return 22;
    var DIVR = global.AidRender && global.AidRender.DIV;
    if (!DIVR) return 34;
    var mp = t.milepostAt(G.distance || 0);
    var nl = DIVR.lanesAt(t.id, mp);
    /* both carriageways are populated -- the far one is scenery but an empty
     * opposing roadway is the most conspicuous thing about a fake freeway */
    return Math.max(22, Math.min(TRAFFIC_MAX, 8 + nl * 6));
  }

  // ---- time formatting, Pole Position style: M'SS"hh -----------------------
  function fmtTime(ms) {
    if (ms < 0) ms = 0;
    var m = Math.floor(ms / 60000);
    var s = Math.floor((ms % 60000) / 1000);
    var h = Math.floor((ms % 1000) / 10);
    return m + "'" + (s < 10 ? '0' : '') + s + '"' + (h < 10 ? '0' : '') + h;
  }

  // ---- dispatch ------------------------------------------------------------
  /* ---- CORRIDOR IDENTITY (same quality off 542 as on it) -----------------
   *
   * Douglas: non–SR-542 missions must not feel like second-class copies of
   * the Baker wreck ticket. Each corridor has its own agency line, route
   * label, call kinds, and trauma ladder for redispatch.
   *
   * Priority / descending polish order matches the road network:
   *   baker → skagit/sr9 → harborview/i5 → peacearch → fraser/lynden/sumas
   */
  function corridorOf(mOrStage) {
    var st = (mOrStage && mOrStage.stage) || mOrStage || 'baker_stjoe';
    var id = (mOrStage && mOrStage.id) || '';
    if (typeof st !== 'string') st = 'baker_stjoe';
    if (st === 'baker_stjoe') return 'baker';
    if (st === 'nooksack_sr9' || st === 'skagit_sr20' || st === 'everson_north' ||
        st === 'sumas_north') return 'skagit';
    if (st === 'harborview_i5' || st === 'i5_north_peacearch' || st === 'kincaid_st') return 'i5';
    /* Point Roberts exclave is peripheral but first-class — not a Peace Arch
     * I-5 ticket with a different name. */
    if (st === 'point_roberts_vgh' || /point_roberts/i.test(id)) return 'point_roberts';
    if (st === 'whistler_vgh' || /whistler/i.test(id)) return 'whistler';
    if (st === 'peacearch_vgh') return 'peacearch';
    if (st === 'fraser_vgh' || st === 'lynden_vgh' || st === 'sumas_abbotsford' ||
        st === 'lynden_west' || st === 'axton_west' || st === 'polerd_west' ||
        st === 'pacific_hwy15' || st === 'transcanada_vgh' || st === 'eighth_ave' ||
        st === 'hwy1_northshore')
      return 'fraser';
    return 'baker';
  }

  var CORRIDOR = {
    baker: {
      id: 'baker',
      agency: 'WHATCOM COUNTY FIRE DISTRICT 14',
      unit: 'GLACIER FIRE & RESCUE',
      route: 'SR-542',
      /* redispatch ladders: worse → up capability, better → nearer care */
      up: ['PEACEHEALTH ST JOSEPH', 'SKAGIT VALLEY HOSPITAL',
           'HARBORVIEW MEDICAL CENTER'],
      down: ['GLACIER FIRE HALL', 'PEACEHEALTH ST JOSEPH', 'UNITED GENERAL'],
      kinds: ['SINGLE VEHICLE, ICE', 'TWO VEHICLE, HEAD-ON',
              'VEHICLE OFF ROADWAY', 'ROLLOVER', 'PEDESTRIAN STRUCK',
              'CARDIAC, LODGE'],
      bakerScene: true
    },
    skagit: {
      id: 'skagit',
      agency: 'WHATCOM / SKAGIT COUNTY EMS',
      unit: 'VALLEY AMBULANCE',
      route: 'SR-9 / SR-20',
      up: ['UNITED GENERAL', 'SKAGIT VALLEY HOSPITAL',
           'PEACEHEALTH ST JOSEPH', 'HARBORVIEW MEDICAL CENTER'],
      down: ['UNITED GENERAL', 'SKAGIT VALLEY HOSPITAL', 'PEACEHEALTH ST JOSEPH'],
      kinds: ['TWO VEHICLE, VALLEY ROAD', 'ROLLOVER, COUNTY ROAD',
              'AGRICULTURAL INCIDENT', 'CARDIAC, RESIDENCE',
              'PEDESTRIAN STRUCK', 'MOTORCYCLE DOWN']
    },
    i5: {
      id: 'i5',
      agency: 'WHATCOM / SNOHOMISH / KING EMS',
      unit: 'INTERFACILITY / TRAUMA DESK',
      route: 'I-5',
      up: ['SKAGIT VALLEY HOSPITAL', 'HARBORVIEW MEDICAL CENTER',
           'PEACEHEALTH ST JOSEPH'],
      down: ['PEACEHEALTH ST JOSEPH', 'SKAGIT VALLEY HOSPITAL',
             'HARBORVIEW MEDICAL CENTER'],
      kinds: ['MULTI-VEHICLE, FREEWAY', 'SEMI VS AUTO',
              'ROLLOVER, MEDIAN', 'PEDESTRIAN ON FREEWAY',
              'MAJOR TRAUMA TRANSFER', 'CARDIAC, INTERFACILITY']
    },
    peacearch: {
      id: 'peacearch',
      agency: 'WHATCOM EMS / BCAS CROSS-BORDER',
      unit: 'BORDER CORRIDOR UNIT',
      route: 'I-5 / BC-99',
      up: ['VANCOUVER GENERAL', 'ABBOTSFORD REGIONAL',
           'PEACEHEALTH ST JOSEPH'],
      down: ['PEACEHEALTH ST JOSEPH', 'ABBOTSFORD REGIONAL',
             'VANCOUVER GENERAL'],
      kinds: ['INTERFACILITY TRANSFER', 'MVC, BORDER APPROACH',
              'CARDIAC, EN ROUTE', 'TRAUMA, HIGHWAY 99',
              'CROSS-BORDER ESCORT', 'MEDICAL, RICHMOND']
    },
    /* Peripheral but full quality: US exclave → one Canadian land crossing
     * (Tsawwassen) → Richmond → Oak → VGH. No hospital on the peninsula. */
    point_roberts: {
      id: 'point_roberts',
      agency: 'WHATCOM EMS / BCAS (EXCLAVE)',
      unit: 'POINT ROBERTS / TSAWWASSEN UNIT',
      route: 'PT ROBERTS → TSAWWASSEN → RICHMOND → OAK',
      up: ['VANCOUVER GENERAL', 'ABBOTSFORD REGIONAL',
           'PEACEHEALTH ST JOSEPH'],
      down: ['VANCOUVER GENERAL', 'ABBOTSFORD REGIONAL',
             'PEACEHEALTH ST JOSEPH'],
      kinds: ['EXCLAVE MEDICAL', 'MVC, TYEE DRIVE',
              'CARDIAC, POINT ROBERTS', 'INTERFACILITY, NO LOCAL ER',
              'FERRY QUEUE MEDICAL', 'TRAUMA, HWY 17']
    },
    fraser: {
      id: 'fraser',
      agency: 'BCAS / FRASER HEALTH / WHATCOM EMS',
      unit: 'VALLEY / GUIDE UNIT',
      route: 'HWY 1 / GUIDE / CROSSINGS',
      up: ['ABBOTSFORD REGIONAL', 'VANCOUVER GENERAL',
           'PEACEHEALTH ST JOSEPH'],
      down: ['ABBOTSFORD REGIONAL', 'PEACEHEALTH ST JOSEPH',
             'VANCOUVER GENERAL'],
      kinds: ['INTERFACILITY TRANSFER', 'MVC, TRANS-CANADA',
              'CARDIAC, VALLEY', 'TRAUMA, HIGHWAY',
              'FARM INCIDENT', 'CROSSING DELAY, MEDICAL']
    },
    /* The ski-area corridor. Same ticket quality as Baker: the patient comes
     * off the mountain with ski patrol and the run is the Sea-to-Sky south. */
    whistler: {
      id: 'whistler',
      agency: 'BC AMBULANCE SERVICE / WHISTLER SKI PATROL',
      unit: 'SEA-TO-SKY UNIT',
      route: 'BC-99 SEA-TO-SKY',
      up: ['VANCOUVER GENERAL', 'SQUAMISH GENERAL'],
      down: ['SQUAMISH GENERAL', 'WHISTLER VILLAGE PATROL', 'VANCOUVER GENERAL'],
      kinds: ['SKIER VS TREE', 'LIFT EVACUATION, HYPOTHERMIA',
              'SNOWBOARDER, HEAD INJURY', 'AVALANCHE, PARTIAL BURIAL',
              'CARDIAC, ALPINE LODGE', 'MVC, SEA-TO-SKY']
    }
  };

  /* Where the call is, and what the weather is doing there.
   *
   * Baker: ice from MP 44, ski area at 55 — Douglas's original.
   * Other corridors: same *quality* of ticket (agency, route, kinds, grip)
   * without lying that every call is a Mount Baker wreck. Optional `mission`
   * picks the corridor; omit it and you get Baker (legacy callers). */
  function rollCall(seed, month, mission) {
    var k = api();
    var s = k.ac_mix(seed ^ (month * 7919));
    var r = ((s >>> 8) & 0xffff) / 65536;
    var corrId = corridorOf(mission || null);
    var C = CORRIDOR[corrId] || CORRIDOR.baker;
    var mp, grip, kinds;
    if (C.bakerScene) {
      mp = 44 + r * 11;                       // MP 44..55
      grip = k.ac_surface_grip(mp, month, seed);
      kinds = C.kinds;
    } else {
      /* corridor "reference" post for weather — not a Baker ski-area MP */
      mp = 10 + r * 40;
      grip = k.ac_surface_grip(30 + r * 20, month, seed);
      kinds = C.kinds;
    }
    var kind = kinds[(s >>> 3) % kinds.length];
    return {
      mp: mp,
      grip: grip,
      kind: kind,
      snow: grip < 0.72,
      severity: grip < 0.55 ? 'PRIORITY 1' : 'PRIORITY 2',
      corridor: C.id,
      agency: C.agency,
      unit: C.unit,
      route: C.route,
      bakerScene: !!C.bakerScene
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
    G._pendingLeg = null;
    G._legTransfer = null;
    G._careTransfer = null;
    G._choiceTransfer = null;
    G._circleResume = null;
    G.track = track;
    G.stage = STAGES[stageId];
    G.eraIndex = eraIndex;
    G.era = global.AidEra.byIndex(eraIndex);
    G.month = month;
    G.seed = seed >>> 0 || 1;
    G.call = rollCall(G.seed, G.month);

    var v = k.ac_era_vehicle(eraIndex);
    k.ac_set_vehicle(v.power, v.brake, v.grip, v.topSpeed, v.mass);
    var surf0 = stageRoadSurface(G.stage && G.stage.id);
    k.ac_set_surface(surf0 ? surf0.rough
                           : (G.era.year < 1975 ? 0.30 : 0.16));
    G.roadRough = surf0 ? surf0.rough : (G.era.year < 1975 ? 0.30 : 0.16);
    G.roadDirt = !!(surf0 && surf0.dirt);
    G.roadShake = 0;
    // the sliding scale, applied before the reset so it survives it
    var D0 = G.difficulty || DIFFICULTY[1];
    if (k.ac_set_patient_frailty) {
      k.ac_set_patient_frailty(D0.frailty, D0.cornerFloor);
    }
    k.ac_sim_reset(12);

    /* ---- THE ROOT CAUSE OF THE ZERO-LENGTH MISSIONS ----------------------
     *
     * FOUND. A mission may be resolved against the WRONG TRACK.
     *
     * rollMission() can return `vip_peacearch`, whose stage is peacearch_vgh.
     * main.js then calls requestStage() to load that track -- but the load is
     * ASYNCHRONOUS, and startRun() does not wait for it. So the leg gets
     * resolved against whichever track happens to still be in hand, normally
     * baker_stjoe.
     *
     * On the wrong track the arithmetic goes quietly bad. vip_peacearch states
     * `fromMP: null, toMP: null` -- "the whole stage" -- so its start falls
     * back to 3% along and its goal becomes the SCENE milepost. On
     * peacearch_vgh that is 44-55 km into an 83.7 km road and the run is a
     * proper fifty kilometres. On baker_stjoe the same numbers give a start at
     * 2,786 m and a goal anywhere from 2,881 m upward -- and when the call
     * rolls near MP 55, a NINETY-FIVE METRE LEG.
     *
     * rollCall() spreads MP 44-55 evenly, so this was not a rare corner: it
     * was roughly one seed in ten on one mission in eleven, which is exactly
     * the frequency Douglas kept meeting it at.
     *
     * The fix is to refuse the premise. A mission that names a stage may only
     * be resolved against that stage. If the track in hand is the wrong one,
     * the mission is swapped for one that genuinely belongs here rather than
     * being forced onto a road it was never measured for. */
    var M = G.mission || MISSION.transport_glacier;
    if (M.stage && stageId && M.stage !== stageId) {
      /* Track/mission mismatch: never force a Canada VIP onto baker geometry
       * (or the reverse). Prefer a stage-local mission that keeps the same
       * care destination when possible — not the first RETURN in key order. */
      var wrongId = M.id;
      var keep = M;
      M = missionForStagePrefer(stageId, keep) ||
          (stageId === 'baker_stjoe' ? MISSION.transport_glacier : null) ||
          keep;
      logDegenerate('wrong-stage', keep, stageId, track, 0, 0, 0);
      console.error('[MISSION] ' + wrongId + ' belongs to stage ' +
                    (keep.stage) + ' but the loaded track is ' + stageId +
                    ' - substituted ' + (M && M.id) +
                    ' (stage load race or fork; prefer same dest)');
    }
    G.mission = M;
    /* multi-leg horror / chain: start at leg 0 */
    var horrorRadio = null;
    if (M.legs && M.legs.length) {
      G.legIndex = 0;
      G.carrying = true;   /* already have patient — this is a transport ordeal */
      G.careDest = M.dest;
      horrorRadio = M.legs[0].radio || null;
      M = activeLegSpec(M, 0) || M;
    } else {
      G.legIndex = 0;
    }
    G.dir = M.dir;
    /* THE INSTANT WIN, and it is this block.
     *
     * The long-haul missions -- Harborview, and every Vancouver run -- are
     * declared `fromMP: null, toMP: null`, which was meant to read "the whole
     * stage". Those stages carry fractional scales rather than WSDOT
     * mileposts, so there was no milepost to give. Nothing here was ever
     * taught that convention: metresAtMilepost(null) is not a number, both
     * ends of the leg collapsed to zero, the leg was ZERO METRES LONG, and the
     * patient was therefore delivered on the first frame. The player was
     * thrown to the score table before the rig moved.
     *
     * Worse, it was silent -- an instant delivery looks like a win.
     *
     * So every endpoint now resolves through one function that knows all three
     * ways a leg end can be written, and a leg that still comes out too short
     * to drive is pushed to the far end of the stage rather than shipped. */
    function legEnd(mp, frac, fallbackFrac) {
      if (mp !== null && mp !== undefined && isFinite(mp)) {
        var m = track.metresAtMilepost(mp);
        if (isFinite(m)) return m;
      }
      if (frac !== null && frac !== undefined && isFinite(frac)) {
        return track.length * frac;
      }
      return track.length * fallbackFrac;
    }

    /* The scene milepost is rolled on the Mount Baker scale (MP 44-55). On a
     * stage that has no such milepost it resolves to nothing, so fall back to
     * a point near the head of the stage. */
    var sceneM = track.metresAtMilepost(G.call.mp);
    if (!isFinite(sceneM)) sceneM = track.length * 0.03;
    sceneM = Math.max(0, sceneM);
    /* Published on the run state so the renderer can lay the flare taper at
     * the scene without re-deriving where the scene is. */
    G.sceneM = sceneM;
    /* THE SCENE HAS A ROAD (2026-09-18). Douglas, 8.07 playtest: a "flaming
     * rectangular door" on SR-547 northbound and on South Pass Road when he
     * had roamed off the mission -- the fire engine and its flare taper,
     * placed at the scene's METRES on whatever road the rig was on, because
     * the metres carried no memory of which road they belonged to. The
     * renderer now lays the scene only on this stage. */
    G.sceneStage = stageId;

    /* AN EXPLICIT ENDPOINT ALWAYS WINS, ON EITHER END.
     *
     * The second round of instant wins came from this block. `fromScene:false`
     * used to hard-assign `G.goal = sceneM` and never look at `toMP`/`toFrac`
     * at all -- so the six long-haul missions, every one of which declares
     * `toFrac: 0.97`, had their goal silently replaced by the scene milepost.
     *
     * And the scene milepost is rolled on the MOUNT BAKER scale, MP 44-55.
     * On SR-9 north (which counts UP from 80) that is behind the start of the
     * road, so it clamped to zero: goal 0, start 2% along, and the run was
     * over in a few hundred metres. Not literally zero-length, which is why
     * the old floor did not catch it -- just short enough to be an auto-win.
     *
     * THE SCENE IS ONLY FOR fromScene / toScene. A VIP or whole-corridor
     * transport that never mentions a wreck must NOT inherit Baker call MP
     * as its goal (that made Peace Arch / Fraser / Lynden runs open mid-stage
     * or on nonsense kilometre posts). Unstated ends mean the whole stage,
     * in the mission's direction of travel. */
    function stated(mp, frac) {
      return (mp !== null && mp !== undefined && isFinite(mp)) ||
             (frac !== null && frac !== undefined && isFinite(frac));
    }
    /** Place both ends of the leg for mission M onto this track. */
    function placeLeg(MM) {
      var hf = stated(MM.fromMP, MM.fromFrac);
      var ht = stated(MM.toMP, MM.toFrac);
      var head = track.length * 0.03;
      var tail = track.length * 0.97;
      /* along dir: start near "beginning of travel", goal near "end" */
      var startDefault = MM.dir > 0 ? head : tail;
      var goalDefault = MM.dir > 0 ? tail : head;
      var d, g;
      if (MM.fromScene) {
        d = hf ? legEnd(MM.fromMP, MM.fromFrac, 0) : sceneM;
        g = ht ? legEnd(MM.toMP, MM.toFrac, 0.97) : goalDefault;
      } else if (MM.toScene) {
        /* RESPONSE: station/hall → Baker scene. Scene is the only fallthrough. */
        d = hf ? legEnd(MM.fromMP, MM.fromFrac, startDefault / track.length)
               : startDefault;
        g = ht ? legEnd(MM.toMP, MM.toFrac, 0.97) : sceneM;
      } else {
        /* TRANSPORT / AIR / VIP / RETURN: stated ends, else whole stage.
         * Never Baker sceneM. */
        d = hf ? legEnd(MM.fromMP, MM.fromFrac, startDefault / track.length)
               : startDefault;
        g = ht ? legEnd(MM.toMP, MM.toFrac, goalDefault / track.length)
               : goalDefault;
      }
      if (!isFinite(d)) d = startDefault;
      if (!isFinite(g)) g = goalDefault;
      d = Math.max(0, Math.min(track.length - 60, d));
      g = Math.max(0, Math.min(track.length - 40, g));
      return { d: d, g: g };
    }
    var placed = placeLeg(M);
    G.distance = placed.d;
    G.goal = placed.g;

    /* THE LEG MUST RUN THE WAY THE RIG IS POINTED.
     *
     * This is the round of instant wins Douglas hit on the very first random
     * mission in v2.47, and it is a whole FAMILY of them rather than one bad
     * row in a table.
     *
     * Arrival is a directional test:
     *     dir > 0 ? distance >= goal - 30 : distance <= goal + 30
     * Nothing ever checked that the leg actually runs that way. Resolve a
     * mission whose goal lands BEHIND its start relative to `dir` and the test
     * is satisfied on frame one -- the run is over before the rig moves, and it
     * reads to the player as a zero-length mission.
     *
     * Two ways it happened. A stage whose milepost scale counts the opposite
     * way to the mission's `dir` resolves its ends in the wrong order. And the
     * MIN_LEG rescue below used to place the start at 2% and the goal at 97%
     * of the stage REGARDLESS of direction -- so every dir:-1 mission it
     * rescued became an instant win, which is the worst possible behaviour for
     * a guard whose entire job is to prevent instant wins.
     *
     * Swapping the ends is the right repair rather than flipping `dir`: the
     * direction is a property of the MISSION -- which way the ambulance faces,
     * which way the signs read, which way the traffic runs -- while the two
     * endpoints are merely data that came out in an inconvenient order. */
    if ((G.goal - G.distance) * G.dir < 0) {
      var swapTmp = G.goal;
      G.goal = G.distance;
      G.distance = swapTmp;
      if (!G._warnedDir) {
        G._warnedDir = true;
        console.error('[MISSION] ' + (M.id || '?') + ' on ' + stageId +
                      ' resolved its leg against dir ' + G.dir +
                      ' - ends swapped so the run is drivable');
      }
    }

    /* ---- THE SILENT RE-ROLL ---------------------------------------------
     *
     * Douglas: "one possible solution is to internally record it but never let
     * the player see, but you can pick a multi km mission before they notice.
     * You can hide it but console log it as data for yourself."
     *
     * Exactly right, and it is the correct shape for a guard of last resort.
     * The player is at the dispatch screen; nothing has been shown to them and
     * nothing has been promised. If the leg we just resolved is too short to
     * be a run, we are still free to quietly choose a different call and
     * resolve again -- and they will never know there was a first attempt.
     *
     * Bounded to a few tries so it can never spin, and every substitution is
     * written to the console with the numbers that caused it, because the
     * whole value of a silent fallback is the evidence it leaves behind. */
    var reroll = 0;
    while (!M.shortLegOk && Math.abs(G.goal - G.distance) < 1500 && reroll < 6) {
      var badId = M.id, badLen = Math.round(Math.abs(G.goal - G.distance));
      var alt = missionForStage(stageId);
      /* walk the table for a DIFFERENT one that suits this stage */
      for (var mk in MISSION) {
        var cand = MISSION[mk];
        if (!cand || !cand.id || cand.id === badId) continue;
        if (cand.stage && cand.stage !== stageId) continue;
        if (cand.maxYear && G.era && G.era.year > cand.maxYear) continue;
        alt = cand;
        if (reroll > 0) break;          // take the first on a retry
      }
      if (!alt || alt.id === badId) break;
      M = alt;
      G.mission = M;
      G.dir = M.dir;
      placed = placeLeg(M);
      G.distance = placed.d;
      G.goal = placed.g;
      if ((G.goal - G.distance) * G.dir < 0) {
        var rt = G.goal; G.goal = G.distance; G.distance = rt;
      }
      logDegenerate('reroll', MISSION[badId], stageId, track, sceneM,
                    G.distance, G.goal);
      console.error('[MISSION] ' + badId + ' on ' + stageId +
                    ' resolved to ' + badLen + ' m - silently substituted ' +
                    M.id + ' (' + Math.round(Math.abs(G.goal - G.distance)) +
                    ' m). The player was never shown the first one.');
      reroll++;
    }

    /* THE FLOOR. No run may be shorter than this, whatever the data said.
     *
     * Raised from 400 m to 1500 m after the second round of instant wins. A
     * four-hundred-metre leg is an auto-win in all but name -- at 60 mph it is
     * fifteen seconds, which is over before the player has finished reading
     * the dispatch. The floor exists to catch content faults, so it has to sit
     * at the length below which a run STOPS BEING A RUN, not merely above
     * zero. Anything under it is reported loudly and extended to the stage. */
    var MIN_LEG = 1500;
    if (!M.shortLegOk && Math.abs(G.goal - G.distance) < MIN_LEG) {
      console.error('[MISSION] ' + (M.id || '?') + ' on ' + stageId +
                    ' resolved to a ' + Math.round(Math.abs(G.goal - G.distance)) +
                    ' m leg - extending to the length of the stage');
      /* Direction first, position second. A rescued leg that runs against the
       * rig is not a rescue, it is the same instant win wearing a hat. */
      var lo = Math.max(0, track.length * 0.02);
      var hi = Math.min(track.length - 60, track.length * 0.97);
      if (G.dir > 0) { G.distance = lo; G.goal = hi; }
      else { G.distance = hi; G.goal = lo; }
    }
    G.distance = objectiveStation(track, G.distance, G.dir);
    G.goal = objectiveStation(track, G.goal, G.dir);
    if (M.toScene) G.sceneM = G.goal;
    else if (M.fromScene || M.sceneAtStart) G.sceneM = G.distance;
    if (M.toScene || M.fromScene || M.sceneAtStart) G.sceneStage = stageId;
    G.legLength = Math.abs(G.goal - G.distance);
    G.startDistance = G.distance;
    G.lateral = 0;
    G.patient = M.kind === 'RESPONSE' ? 1 : 1;   // nobody aboard on a response
    G.carrying = M.kind !== 'RESPONSE';
    /* Home stage for free-roam: forks may leave it; mission identity sticks. */
    G.missionHomeStage = (M.stage || stageId || 'baker_stjoe');
    G.roaming = false;
    G.roamMetres = 0;
    G._roamWarned = 0;
    G._roamCoolT = 0;
    /* Issued destination at dispatch: TRANSPORT/AIR already know the care
     * facility; RESPONSE only learns it after hand-off (returnDest / stage). */
    G.careDest = G.carrying
      ? careDestination(M, G.stage && G.stage.dest)
      : null;
    G.difficulty = G.difficulty || DIFFICULTY[1];
    G.elapsed = 0;
    /* IS THERE ANYONE IN THE BACK?
     *
     * Douglas: "when driving up to pick up the patient in a mission starting
     * at MP 33 going up to the ski lodge, the patient should not be in the
     * ambulance yet -- therefore its condition shouldn't be in the HUD and its
     * loss-condition shouldn't be an issue until they pick up the patient."
     *
     * Exactly right, and the old behaviour was incoherent: a RESPONSE run is
     * you driving an EMPTY rig uphill to a scene, and it was scoring you on
     * the stability of a person who was still lying in the snow four miles
     * away. You could fail a response call for hurting nobody.
     *
     * A RESPONSE mission therefore starts empty. The monitor is off, the loss
     * condition is disarmed, and every corner is free -- which is also the
     * correct GAME answer, because the way up should be about raw speed and
     * the way down about carrying someone. The two halves finally feel
     * different from each other.
     *
     * TRANSPORT and AIR runs start loaded, because the fiction is that you
     * are already at the scene with them aboard.
     *
     * `G.carrying` already existed for exactly this and nothing ever read
     * it -- the flag was right, the consumers were missing. Consolidated here
     * rather than adding a second one. */
    G.score = 0;
    G._scoreAcc = 0;
    G.horrorIntensity = 0;
    G.horrorMult = 1;
    G.horrorSub = 0;
    G.horrorPeakMult = 1;
    G._passScoreFlash = 0;
    G._fireScoreFlash = 0;
    G.priorMetres = 0;
    G.hits = 0;
    G.checkpointsHit = 0;
    G.nextCp = 0;
    /* a new leg is a new chance for the radio to change its mind */
    G.redispatched = false;
    G.needReverse = false;
    G.rerouteFrom = null;
    G.rerouteDx = null;
    G.redispatchVoice = null;
    G.dxToast = 0;
    G.junction = null;
    /* a new leg is a new road: the last mile has to be re-armed, and the
     * carriageway width goes back to whatever the stage says */
    G.approach = null;
    G.exiting = null;
    G.baying = null;
    G._bayArrived = false;
    G.onramp = null;
    G.turn = null;
    G.deer = null;
    G._deerBucket = undefined;
    G.event = null;
    /* HANNEGAN RUN state is per run (combat.js) */
    if (global.AidCombat) global.AidCombat.reset(G);
    G._eventBucket = undefined;
    G.pendingBlasts = [];
    G._blastCool = 0;
    G._inFireball = false;
    G.miasmaFog = 0;
    G.miasmaKind = null;
    G.hazmatLabel = null;
    G._weighBypassDone = false;
    G._roadHalf = undefined;
    G._roadSh = undefined;
    /* Do NOT ac_set_roadway(0,0) here on freeways — that restores the 4.6 m
     * two-lane default and gravel-kills I-5 until the first frame that
     * happens to re-push. syncRoadwayWidth sets the real half immediately. */
    if (G.track && G.track.divided) {
      var mp0 = G.track.milepostAt ? G.track.milepostAt(G.distance || 0) : 0;
      syncRoadwayWidth(G.track, k, mp0);
    } else if (k.ac_set_roadway) {
      k.ac_set_roadway(0, 0);
    }
    G.splitMs = 0;
    G._handoffPlayed = false;
    G._pulsed = false;
    /* side-road diversions (silly forks) reset every run */
    G.sideRoad = null;
    G.sideRoadOffer = null;
    G.sideRoadTaken = {};
    G._sideRoadSaid = undefined;
    G.diverted = false;
    G.divertRoad = null;
    G.sceneEnd = null;
    G.stopZone = null;
    G.stopCars = [];
    G._stopSpawnT = 0;
    G.forksTaken = {};
    G.forkPromptIdx = -1;
    G.forkPrompt = null;
    G.forkTaken = false;
    /* Skip checkpoints already behind the scene. A call at MP 48 starts below
     * AUSTIN PASS, so that checkpoint is not on the run. Direction-aware --
     * see the long note above cpStep(). */
    armCheckpoints();
    var cps = cpDistances();

    /* Opening clock: at least the first checkpoint OR the first leg goal —
     * whichever is longer. Multi-leg / horror used to bank only ~1 mi to the
     * next CP (e.g. Austin Pass) while the real goal was Hannegan at MP 46.5
     * four miles west — clock ran out before the fork. */
    var firstD = !cpExhausted(cps)
      ? Math.abs(cps[G.nextCp] - G.distance)
      : Math.abs(G.goal - G.distance);
    var legD = Math.abs(G.goal - G.distance);
    if (legD > firstD) firstD = legD;
    var tMul = missionTimeMul(G.mission);
    /* Floor so a short first CP never starts a mountain FS mission on a cliff */
    G.time = Math.max(45, Math.round(secondsFor(firstD, G.difficulty, tMul)));

    // the kernel works in a monotonic coordinate; on a climb that is -distance
    /* HOW MANY OTHER CARS. Douglas: "we need the appropriate other-car traffic
     * on all the lanes."
     *
     * Twenty-two is a reasonable population for a two-lane mountain road and
     * it is thin to the point of eerie spread over twelve lanes of interstate.
     * The kernel's pool is 48 (AC_MAX_TRAFFIC), so a divided stage takes as
     * much of it as the lane count justifies. */
    k.ac_traffic_reset(G.seed, eraIndex, G.distance * G.dir, trafficCount());
    /* a return leg begins at a hospital and has to get onto the freeway the
     * way anybody does: through the streets and up the ramp */
    G.onramp = null;
    armOnRamp();
    setPhase(PHASE.PLAYING);
    say('GO', 1.6);
    /* multi-leg horror: open with the road-closed dispatch */
    if (horrorRadio) {
      setTimeout(function () {
        if (G.phase === PHASE.PLAYING) say(horrorRadio, 4.5);
      }, 2200);
    } else if (G.mission && G.mission.horror && G.mission.brief) {
      setTimeout(function () {
        if (G.phase === PHASE.PLAYING) say(G.mission.brief, 3.8);
      }, 1800);
    }
  }

  /** Fraction of the leg completed, 0..1. */
  function progress() {
    if (!G.legLength) return 0;
    return Math.min(1, Math.abs(G.distance - G.startDistance) / G.legLength);
  }

  function cpDistances() {
    var t = G.track, out = [];
    /* A stage with no table is a content bug, not a reason to take the game
     * down mid-run. Report it once and run the leg as a single dash to the
     * goal -- which is exactly what a stage with no checkpoints IS. */
    var st = G.stage;
    if (!st || !st.checkpoints) {
      if (!G._warnedCp) {
        G._warnedCp = true;
        console.error('[STAGE] no checkpoint table for ' +
                      (st && st.id ? st.id : String(st)) + ' - running goal-only');
      }
      return out;
    }
    var cps = st.checkpoints;
    for (var i = 0; i < cps.length; i++) {
      out.push(cps[i].frac ? t.length * cps[i].mp : t.metresAtMilepost(cps[i].mp));
    }
    return out;
  }

  /** What checkpoint `i` awards.
   *
   * The leg AHEAD, not the leg behind. Awarding for the section just completed
   * looks reasonable and is quietly fatal: you arrive at a checkpoint holding
   * exactly enough time for the stretch you have already driven, and then face
   * a new one with whatever is left over. On a road whose legs vary from two
   * miles to thirteen that guarantees a wall. A checkpoint buys you the NEXT
   * section — which is what OutRun's always did. */
  function cpBonus(i) {
    var cps = cpDistances();
    var here = cps[i];
    /* THE NEXT CHECKPOINT IS THE NEXT ONE ALONG THE DIRECTION OF TRAVEL.
     * Climbing, that is i - 1, because the table is written in increasing
     * distance and a climb walks it backwards. Reading i + 1 on a climb
     * awarded the leg BEHIND the driver, which on the long legs of SR-542 is
     * a wildly wrong number in either direction. */
    var step = cpStep();
    var j = i + step;
    var next = (j >= 0 && j < cps.length) ? cps[j] : G.goal;
    return Math.max(8, Math.round(secondsFor(Math.abs(next - here),
                                             G.difficulty,
                                             missionTimeMul(G.mission))));
  }

  /* ---- CHECKPOINTS, IN WHICHEVER DIRECTION THE RIG IS POINTED -------------
   *
   * Douglas asked for the freedom to run these roads BOTH WAYS. This is what
   * stood in the way, and it is worth setting out because the bug was total
   * rather than partial.
   *
   * `cpDistances()` returns the table in the order it is written, which is
   * increasing distance along the stored polyline -- for SR-542 that is
   * Artist Point first and Bellingham last. The cursor `G.nextCp` only ever
   * moved FORWARD through that array, and the trigger was
   *
   *     if (G.nextCp < cps.length && G.distance >= cps[G.nextCp])
   *
   * with no reference to `dir` at all.
   *
   * On a descent that is right. On a CLIMB -- every RESPONSE mission, and the
   * whole second half of every hand-off -- it is catastrophic in a way that
   * looks like a feature. The arming loop leaves the cursor at index 0, which
   * is the checkpoint at the FAR END of the climb; `G.distance >= cps[0]` is
   * therefore true on the very first frame; it fires, advances the cursor to
   * index 1, which is still behind, and fires again. Every checkpoint below
   * the start of the run is collected in one frame, with all of its bonus
   * seconds, before the rig has moved a metre.
   *
   * So the cursor now carries a DIRECTION as well as a position. It starts at
   * the end of the table the rig is coming from, walks the way the rig is
   * going, and the trigger asks whether the checkpoint has been passed along
   * the direction of travel rather than whether one number exceeds another.
   */
  function cpStep() { return (G.dir || 1) > 0 ? 1 : -1; }

  /** Point the checkpoint cursor at the first one genuinely AHEAD. */
  function armCheckpoints() {
    var cps = cpDistances();
    var d = G.distance;
    if (cpStep() > 0) {
      G.nextCp = 0;
      while (G.nextCp < cps.length && cps[G.nextCp] <= d) G.nextCp++;
    } else {
      G.nextCp = cps.length - 1;
      while (G.nextCp >= 0 && cps[G.nextCp] >= d) G.nextCp--;
    }
  }

  /** Has the cursor run off the end of the table in the direction of travel? */
  function cpExhausted(cps) {
    return cpStep() > 0 ? (G.nextCp >= cps.length) : (G.nextCp < 0);
  }

  /** Has the rig reached the checkpoint the cursor is pointing at? */
  function cpReached(cps) {
    if (cpExhausted(cps)) return false;
    return cpStep() > 0 ? (G.distance >= cps[G.nextCp])
                        : (G.distance <= cps[G.nextCp]);
  }

  function say(msg, secs) { G.message = msg; G.messageT = secs || 2; }

  /* Phases where the attract autopilot may legitimately be driving. Anywhere
   * else, it is not -- and the flag has to come down. */
  var TITLE_PHASES = { BOOT: 1, SPLASH: 1, ATTRACT: 1, HOWTO: 1, CREDITS: 1,
                       HISCORE: 1, TALLY: 1 };

  function setPhase(p) {
    G.phase = p;
    /* THE LOST ENGINE AND SIREN.
     *
     * G.attract silences every sound the game makes -- engine, siren, monitor,
     * crash, checkpoint -- so the title screen's autopilot can drive behind
     * the logo without making a racket. It was set true by attract.step() on
     * every SPLASH frame and cleared in exactly ONE place: pressing confirm
     * straight off the title.
     *
     * So any other way out of the title left it stuck true. Press X, H, C or S
     * to look at the screens first, then start a run, and the whole game is
     * silent for the rest of the session. Douglas: "it felt like we lost the
     * engine hum and the siren as soon as we added music" -- the music was
     * innocent; it was simply the only thing still audible.
     *
     * Cleared here, at the single point every phase change passes through,
     * rather than at each of the ways out of the title. */
    if (!TITLE_PHASES[p]) G.attract = false;
    /* The run is over at the score table — kill the engine and road beds
     * there, whether the player earned a place and typed initials or dropped
     * straight through. */
    if ((p === PHASE.HISCORE || p === PHASE.SPLASH) && global.AidSfx) {
      global.AidSfx.silence();
    }
    if (global.AidUI) global.AidUI.onPhase(p);
  }

  // ---- the step ------------------------------------------------------------
  function step(dt, input) {
    /* The view-change confirmation fades on the wall clock rather than the
     * mission clock, so it still works with the F9 playtest freeze on. */
    if (G.viewToast > 0) G.viewToast = Math.max(0, G.viewToast - dt);
    /* FLIGHT is a different vehicle with a different model; it does not share
     * one line of the road stepper below. Gated on airEnabled at the point of
     * ENTRY (startFlight) as well as here, so neither guard alone is load
     * bearing -- see the contract on G.airEnabled. */
    if (G.phase === PHASE.FLIGHT) {
      if (!G.airEnabled) { setPhase(PHASE.PLAYING); return; }
      stepFlight(dt, input);
      return;
    }
    if (G.phase !== PHASE.PLAYING && G.phase !== PHASE.JUNCTION) return;
    var k = api(), t = G.track;
    normalizeObjective();
    stepConnector();
    stepChoiceTransfer(input);
    stepMissionTransfer(input);
    stepCareTransfer(input);
    stepRoundabout(input);

    var road = t.sample(G.distance);
    var mp = road.mp;
    var dir = G.dir || 1;

    /* Driving the polyline backwards flips what the road does to you: a left
     * bend becomes a right one, a descent becomes a climb, and the banking
     * works against you instead of for you. One sign carries all three. */
    var curvNow = road.curv * dir;
    var gradeNow = road.grade * dir;
    var bankNow = road.bank * dir;

    // surface: winter grip from the kernel, by milepost and month.
    // High FS spurs (Hannegan Pass Rd / Church Mtn) use crest-class weather
    // MPs so ice/snow grip matches elevation, not along-road 0..5 mi posts.
    var gripMp = mp;
    if (G.stage && global.AidWeather && global.AidWeather.isHighFs &&
        global.AidWeather.isHighFs(G.stage.id) &&
        global.AidWeather.mountainClassMp && G.track && G.track.roadZ) {
      var gsi = Math.max(0, Math.min(G.track.count - 1,
                         Math.round(G.distance / G.track.step)));
      gripMp = global.AidWeather.mountainClassMp(
        G.stage.id, G.track.roadZ[gsi], mp);
      /* VETERAN+ : push further into the ice ramp on these roads */
      var gdi = DIFFICULTY.indexOf(G.difficulty);
      if (gdi < 0 && G.difficulty && G.difficulty.id) {
        for (var gii = 0; gii < DIFFICULTY.length; gii++) {
          if (DIFFICULTY[gii].id === G.difficulty.id) { gdi = gii; break; }
        }
      }
      if (gdi >= 2) gripMp += 1.5 + (gdi - 1) * 2.0;
    }
    var grip = k.ac_surface_grip(gripMp, G.month, G.seed);
    /* oil / diesel slick under the tires while a spill is active nearby */
    if ((G.miasmaFog || 0) > 0.15 &&
        (G.miasmaKind === 'oil' || G.miasmaKind === 'diesel' ||
         G.miasmaKind === 'gasoline')) {
      grip *= (1 - Math.min(0.28, G.miasmaFog * 0.35));
    }
    /* ACCUMULATED SNOW PACK (partial) + fresh fall.
     * Kernel ice model is seasonal/static; pack builds while it is snowing
     * (weather.tickSnowPack) and takes a progressive bite of grip. */
    var wxGrip = G.wx || {};
    var snowPack = wxGrip.snowCover != null ? wxGrip.snowCover
                 : (wxGrip.snowPack || 0);
    if (snowPack > 0.04) {
      var falling = (wxGrip.kind === 'snow') ? (wxGrip.intensity || 0) : 0;
      /* packed snow + greasy fresh flakes while still coming down */
      grip *= (1 - Math.min(0.58, snowPack * 0.40 + falling * 0.14));
      G.snowPack = snowPack;
    } else {
      G.snowPack = 0;
    }
    /* ---- DIRT / FS SURFACE (Hannegan Pass Rd, Church Mtn, county gravel) --
     *
     * Douglas: Hannegan should usher in crummy dirt roads — rough, treacherous,
     * screen shake, bounce the vehicle. Kernel roughness = drag + patient
     * insult; washboard steer kicks + roadShake drive camera/rig bounce. */
    var surf = stageRoadSurface(G.stage && G.stage.id);
    if (surf) {
      var rough = surf.rough;
      /* ---- SNOW ON AN UNPLOWED DIRT ROAD ---------------------------------
       *
       * Douglas wanted Hannegan to get the new accumulation too, and
       * unpleasantly. Unpleasant is not "the same snow, elsewhere" -- it is
       * that snow and dirt are worse TOGETHER than either is alone:
       *
       *   NOTHING TO BITE.  Packed snow over asphalt still has a hard, flat
       *   thing underneath it. Packed snow over loose gravel has gravel
       *   underneath it, which is already the reason grip is at 0.78 here.
       *   The two multiply, and that is the extra cut below.
       *
       *   THE ROAD STOPS WARNING YOU.  This is the nasty part. The washboard
       *   is what tells you, through the wheel and the seat, that you are on
       *   a bad surface -- and snow FILLS the corrugations. So the shake
       *   fades exactly as the grip goes, and the road gets quiet at the
       *   moment it becomes most dangerous. That is a real thing about
       *   driving a snowed-in forest road and it is the honest way to make
       *   this hurt without simply subtracting more grip.
       *
       *   AND THE RUTS PULL.  What is left is the pair of ruts the last
       *   vehicle up cut. They are the only bare ground on the road, so they
       *   steer for you -- see the tramline pull below the washboard block. */
      var wxDirt = G.wx || {};
      var packHere = wxDirt.snowCover != null ? wxDirt.snowCover
                   : (wxDirt.snowPack || 0);
      if (packHere < 0.04) packHere = 0;
      G.roadSnowDirt = surf.dirt ? packHere : 0;
      if (surf.dirt && packHere > 0) {
        /* corrugation filling in: drag falls with the shake */
        rough *= 1 - Math.min(0.55, packHere * 0.62);
      }
      if (k.ac_set_surface) k.ac_set_surface(rough);
      G.roadRough = rough;
      G.roadDirt = !!surf.dirt;
      if (surf.dirt) {
        grip *= 0.78;                /* loose surface, less bite */
        /* and snow on top of loose is worse than snow on top of hard */
        if (packHere > 0) grip *= 1 - Math.min(0.26, packHere * 0.30);
      }
      /* ---- AND THEN THE THREE PLACES THAT ARE WORSE ---------------------
       * See FS_HAZARDS. The width half of this is applied in
       * syncRoadwayWidth, which is the one place allowed to set the
       * cross-section -- the same contract the freeway fix established. */
      var hz = fsHazardAt(G.track);
      G.fsHazard = hz ? hz.id : null;
      if (hz) {
        /* the chute is only bad when there is something in it */
        var wintery = packHere > 0.12 ||
                      (G.month >= 11 || G.month <= 4);
        var hg = (wintery && hz.winterGrip != null) ? hz.winterGrip : hz.grip;
        var hr = (wintery && hz.winterRough != null) ? hz.winterRough
                                                     : hz.rough;
        if (hg) grip *= hg;
        if (hr) {
          G.roadRough = Math.min(1, G.roadRough * hr);
          if (k.ac_set_surface) k.ac_set_surface(G.roadRough);
        }
        /* announce it ONCE on entry, not every frame */
        if (G._fsHazSaid !== hz.id) {
          G._fsHazSaid = hz.id;
          if (!G.attract && hz.say) say(hz.say, 2.2);
        }
      } else {
        G._fsHazSaid = null;
      }
    } else {
      G.roadSnowDirt = 0;
      G.fsHazard = null;
      G._fsHazSaid = null;
      if (k.ac_set_surface) {
        k.ac_set_surface(G.era && G.era.year < 1975 ? 0.30 : 0.16);
      }
      G.roadRough = G.era && G.era.year < 1975 ? 0.30 : 0.16;
      G.roadDirt = false;
      G.roadShake = 0;
    }
    G.grip = grip;

    /* ---- HOW WIDE IS THE ROAD RIGHT HERE ---------------------------------
     *
     * Douglas: on the widened freeway "we need that widened latitude to
     * drive" -- the driver must not be hemmed into the middle lanes of six by
     * a sim that still thinks it is on a mountain two-lane.
     *
     * THROWBACK 2-LANE KILL (quashed): the kernel default is ROAD_HALF 4.6 m
     * (mountain two-lane). On I-5 that is the third lane of six. Lane changes
     * and phantom curves shove lateral past 4.6 → gravel drag
     * `offAmt*(6+v*0.25)` → zero speed. Feel: "for a moment it was a 2-lane."
     * startRun even called ac_set_roadway(0,0) which RESTORES that default.
     * Old code only re-pushed width when the number changed, so any frame
     * that still held 4.6 (or a desync) was lethal.
     *
     * Contract: every frame on a divided stage (except city approach/bay)
     * force the real carriageway half. Never leave freeway physics on 4.6. */
    syncRoadwayWidth(t, k, mp);

    var steer = input.steer;

    /* THE TURNAROUND, if one is running. On rails for the same reason the
     * forks are, and it OVERRIDES the driver's input for its duration -- you
     * are being taken off at the ramp, over the crossroad and back on, and
     * fighting the wheel through that is not a skill test, it is a way to end
     * up in the ditch at an interchange. See armTurnaround(). */
    /* THE EXIT, on rails for the same reason the forks are. It overrides the
     * driver for its duration: you are being taken down a ramp, and fighting
     * the wheel through that is not a skill test. */
    /* JOINING a freeway is the mirror of leaving one, and it runs first
     * because a leg can only ever be doing one of the two. */
    if (G.onramp) {
      input = stepOnRamp(dt, input);
      steer = input.steer;
    }

    if (G.exiting) {
      input = stepExit(dt, input);
      steer = input.steer;
    }

    /* CITY STREETS after the exit — player drives; we only name the path */
    if (G.approach) stepApproach(dt);

    /* Last little bit under the canopy — on rails into the bay */
    if (G.baying) {
      input = stepBay(dt, input);
      steer = input.steer;
    }

    /* SIDE-ROAD DIVERSION — on rails while peeling off, then free-ish along
     * the spur until dispatch ends the run. */
    if (G.sideRoad) {
      input = stepSideRoad(dt, input);
      steer = input.steer;
      if (!G.sideRoad) {
        /* stepSideRoad just finished the run */
        return;
      }
    }

    /* 4-WAY / hanging signal: force the rig to hold, and queue local traffic */
    input = stepStopZone(dt, input);
    steer = input.steer;

    if (G.turn) {
      input = stepTurnaround(dt, input);
      steer = input.steer;
      if (G.turn && G.turn.leg === 1) {
        /* on the crossroad the freeway station is HELD: the rig is not on the
         * freeway, it is on the road that crosses it */
        G.distance = G.turn.atM;
      }
      // The crossroad can reverse travel inside this step. Arrival, forks
      // and physics below must use that new direction immediately; retaining
      // the old sign falsely completed the return leg at the turning apron.
      if (dir !== G.dir) {
        dir = G.dir;
        curvNow = road.curv * dir;
        gradeNow = road.grade * dir;
        bankNow = road.bank * dir;
      }
    }

    /* The on-rails junction handler. Douglas wanted OutRun's simplicity: the
     * rig takes the right ramp for you. During the window the player's steer
     * input is overridden and the lateral is driven to the chosen side, so
     * the exit is never missed and never has to be threaded. */
    if (G.junction) {
      var J = G.junction;
      if (J.loading) return;
      /* SPACE commits the choice in advance; the rig still has to DRIVE to
       * its source junction before beginning the on-rails turn. */
      var approachingJunction = isFinite(J.atM) &&
        (J.atM - G.distance) * G.dir > 40;
      if (!approachingJunction) {
      J.t += dt;
      var want = J.dir * 3.2;
      steer = Math.max(-1, Math.min(1, (want - G.lateral) * 0.5));
      if (J.t > J.dur && (!isFinite(J.atM) ||
          Math.abs(J.atM - G.distance) < 0.001)) {
        if (J.target) {
          J.loading = true;
          global.AidGame.requestStage(J.target, {
            fromStage: J.fromStage || (G.stage && G.stage.id),
            entry: J.entry || null,
            careAway: !!J.careAway,
            missionTransfer: !!J.missionTransfer, careTransfer: !!J.careTransfer, choiceTransfer: !!J.choiceTransfer
          });
          return;
        }
        G.junction = null;
        setPhase(PHASE.PLAYING);
        say(J.label, 1.4);
      }
      }
    }

    /* WHAT THE WEATHER DOES TO THE RIG.
     *
     * Two effects Douglas asked for, both applied here rather than in the
     * kernel -- the kernel ships as prebuilt wasm and there is no compiler on
     * this machine, so anything new has to ride on the inputs the kernel
     * already takes. Both do, and honestly:
     *
     *   THE SPLASH. Standing water on the valley floor is drag, and it is
     *   sudden. Fed in as brake, because that is exactly what water across a
     *   carriageway does to a heavy vehicle -- it takes speed away whether you
     *   asked it to or not. You feel it as a shove in the chest.
     *
     *   THE SQUALL. Douglas: "the physics-deflection on the ambulance when it
     *   rains so bad that it SQUALLS is a good idea." A box ambulance is a
     *   sail, and a gust across an exposed valley or a freeway bridge shoves
     *   it bodily sideways. Fed in as steer, so it fights the driver's hands
     *   the way a real crosswind does -- and it is a GUST, not a constant, so
     *   it comes in slow waves the player has to keep correcting.
     *
     * Both scale with speed: neither does much at walking pace. */
    var wxNow = G.wx || null;
    if (wxNow && !G.attract) {
      var wI = wxNow.intensity || 0;
      if (wxNow.kind === 'flood' && wI > 0.05) {
        /* through the water: drag that rises with how deep and how fast */
        var splash = Math.min(0.85, wI * 0.55 * Math.min(1, G.speed / 18));
        input = Object.assign({}, input, {brake: Math.max(input.brake || 0, splash), steer: steer});
        G.splashing = splash > 0.12;
      } else {
        G.splashing = false;
      }
      if (wxNow.kind === 'rain' && wI > 0.62) {
        /* the squall: slow gusts, two incommensurable periods so the rhythm
         * never becomes something the player can simply learn and pre-empt */
        var sq = (wI - 0.62) / 0.38;
        var gust = Math.sin(G.elapsed * 0.47) * 0.7 + Math.sin(G.elapsed * 1.13) * 0.3;
        G.gust = gust * sq * 0.42 * Math.min(1, G.speed / 20);
        steer += G.gust;
        if (steer > 1) steer = 1; else if (steer < -1) steer = -1;
      } else {
        G.gust = 0;
      }
    }

    /* City last mile: soft urban pace — freeways do 60+; streets should not
     * keep full freeway throttle feel after the ramp. Cap ~30 mph soft. */
    if ((G.approach || G.baying) && !G.attract) {
      var cityCap = 13.5; /* ~30 mph */
      if (G.speed > cityCap) {
        input = Object.assign({}, input, {
          throttle: Math.min(input.throttle || 0, 0.35),
          brake: Math.max(input.brake || 0, Math.min(0.55, (G.speed - cityCap) * 0.12)),
          steer: steer
        });
        steer = input.steer;
      }
    }

    /* DIRT WASHOARD — shove the wheel and kick the chassis before integrate.
     * High-frequency sin on distance (corrugation) + occasional rock hits. */
    if (surf && surf.dirt && G.speed > 1.2 && !G.attract &&
        !G.junction && !G.turn && !G.exiting && !G.onramp) {
      var vN = Math.min(1.15, G.speed / 11);
      var washK = (surf.wash != null ? surf.wash : 1) * surf.rough * vN;
      /* SNOW FILLS THE CORRUGATIONS. The rougher road goes quiet under pack;
       * see the surface block above for why that is the unpleasant part. */
      var packDirt = G.roadSnowDirt || 0;
      if (packDirt > 0) washK *= 1 - Math.min(0.68, packDirt * 0.76);
      var te = G.elapsed || 0;
      var sd = G.distance || 0;
      var wash = Math.sin(te * 24.5 + sd * 0.62) * 0.48
               + Math.sin(te * 49.0 + sd * 1.41) * 0.32
               + Math.sin(te * 13.1 + sd * 0.21) * 0.22;
      /* rock / pothole: sharp spikes along the road */
      var rock = Math.sin(sd * 3.15) * Math.sin(te * 2.7 + sd * 0.08);
      if (Math.abs(rock) > 0.82) {
        wash += (rock > 0 ? 1 : -1) * (0.65 + Math.abs(rock) * 0.4);
      }
      /* ---- THE DRIVER KEEPS THE WHEEL -----------------------------------
       *
       * WHAT THIS IS NOT. Douglas reported "no left right arrow lateral
       * control" on v6.57 and this line was the prime suspect: it was
       * `steer + wash * washK * 0.92` clamped to ±1, and on Hannegan the
       * corrugation term alone reaches ±0.83 with rock spikes on top, which
       * looks exactly like a saturated channel that eats the player's input.
       *
       * IT IS NOT THE CAUSE, AND THE MEASUREMENT SAYS SO. harness_control
       * drives the old code at full lock and gets mean applied lock 0.81-0.93
       * in the commanded direction with the wheel going the wrong way on
       * 0.6-2.0% of frames. That is a rough road, not a lost one. The
       * reported fault has NOT been explained by this line and the comment
       * is left saying so rather than claiming a fix that was not made --
       * see the ROADMAP entry for what was and was not reproduced.
       *
       * WHY THE CHANGE STAYS ANYWAY. The old form was still wrong in
       * principle: it let a surface effect consume the whole steering range,
       * so the amount of authority left to the driver was an accident of how
       * the sines happened to land rather than anything anyone had decided.
       * A washboard SHAKES the wheel in your hands; it does not steer the
       * vehicle for you, which is the entire reason a forest road is
       * drivable at all.
       *
       * So the kick is bounded to a share of full lock and applied to the
       * REMAINING range on the side the driver is already asking for: a
       * deliberate input can no longer be cancelled or overrun, and full
       * lock still means full lock. Measured effect on Hannegan is small
       * (authority 0.81 -> 0.85 right, wrong-way 2.0% -> 0.0%) because the
       * old numbers were already mostly fine. The road still fights you --
       * hands off, it throws the rig 7.3 m against the highway's 0.7 m. */
      var kick = wash * washK * 0.92;
      var KICK_MAX = 0.55;                 /* never more than half of lock */
      if (kick > KICK_MAX) kick = KICK_MAX;
      else if (kick < -KICK_MAX) kick = -KICK_MAX;
      var want = steer;
      var room = kick > 0 ? (1 - Math.max(0, want)) : (1 + Math.min(0, want));
      steer = Math.max(-1, Math.min(1, want + kick * Math.max(0, room)));
      /* corrugation steals a little speed as brake pulses */
      var brkPulse = 0;
      if (Math.abs(Math.sin(te * 33 + sd * 0.95)) > 0.72) {
        brkPulse = washK * 0.14;
      }
      if (brkPulse > 0.02) {
        input = Object.assign({}, input, {
          throttle: input.throttle,
          brake: Math.max(input.brake || 0, brkPulse),
          steer: steer
        });
      }
      /* Screen / rig shake intensity for the renderer (sustained, not a blast) */
      G.roadShake = Math.min(1.35,
        washK * (0.50 + Math.min(1, Math.abs(wash) * 0.85)));
      if (Math.abs(rock) > 0.82) {
        G.roadShake = Math.min(1.45, G.roadShake + 0.35);
      }
      /* ---- THE TRAMLINE ---------------------------------------------------
       * Once the pack is deep the only bare ground left is the pair of ruts
       * the last vehicle up cut, and a rut is a rail: it holds you while you
       * are in it and it FIGHTS you when you try to leave. So the wheel is
       * pulled toward the nearer rut, and hardest when you are on its wall.
       * The renderer draws these same two ruts -- one road, one truth. */
      if (packDirt > 0.30) {
        var rutHalf = 2.4;
        var lat0 = G.lateral || 0;
        var near = lat0 < 0 ? -rutHalf : rutHalf;
        var off = lat0 - near;                       /* how far out of it */
        var wall = Math.min(1, Math.abs(off) / 1.15);
        var pullK = (packDirt - 0.30) / 0.70;        /* 0..1 with the pack */
        var pull = -Math.sign(off) * wall * (1 - wall * 0.45) * pullK * 0.55;
        steer = Math.max(-1, Math.min(1, steer + pull));
        /* and it shoves the rig sideways as the tyre climbs the rut wall */
        G.roadShake = Math.min(1.45, G.roadShake + wall * pullK * 0.30);
      }
    } else if (!(surf && surf.dirt)) {
      G.roadShake = 0;
    }

    /* What the wheel is ACTUALLY doing, after the surface, the rails and the
     * washboard have all had their say. Published because "the player has
     * lost lateral control" is a claim about this number and about nothing
     * else -- net drift over a few seconds averages the corrugation out and
     * looks fine even when every individual frame is being overruled, which
     * is exactly how the v6.57 saturation hid from the first harness written
     * for it. `steerCmd` is what the driver asked for, so the two can be
     * compared frame by frame. See harness_control.mjs section 1. */
    G.steerCmd = input.steer || 0;
    G.steerApplied = steer;

    k.ac_sim_step(dt, input.throttle, input.brake, steer,
                  curvNow, gradeNow, bankNow, grip);

    G.speed = k.ac_get_speed();
    G.lateral = k.ac_get_lateral();
    G.yaw = k.ac_get_yaw();
    /* Published for the tyre squeal: drift is how far sideways the rig has
     * actually let go, and curvNow is what the road is asking of it. Together
     * they are the lateral load, which is what makes a tyre sing. */
    G.drift = k.ac_get_drift ? k.ac_get_drift() : 0;
    G.curv = curvNow;
    G.patient = k.ac_get_patient();
    G.strain = k.ac_get_strain();

    /* FREEWAY STUCK RECOVERY (Exit 173 + throwback 2-lane belt).
     *
     * If width sync ever lags or a spike still shoves the rig into gravel,
     * dead-in-shoulder + full throttle re-centres so Slew is not required.
     * Also re-push roadway half before reset so the next frames are not 4.6. */
    if (t.divided && !G.exiting && !G.turn && !G.onramp && !G.approach &&
        !G.baying && !G.stopZone && !G.sideRoad && G.phase === PHASE.PLAYING) {
      syncRoadwayWidth(t, k, mp);
      var halfR = (k.ac_road_half && k.ac_road_half()) || (G._roadHalf || 10);
      var offAmt = Math.abs(G.lateral) - halfR;
      if (input.throttle > 0.55 && input.brake < 0.1 &&
          G.speed < 1.2 && offAmt > 0.25 && k.ac_sim_reset) {
        k.ac_sim_reset(Math.max(G.speed, 7.5));
        G.speed = k.ac_get_speed();
        G.lateral = k.ac_get_lateral();
        G.drift = k.ac_get_drift ? k.ac_get_drift() : 0;
        G.yaw = k.ac_get_yaw ? k.ac_get_yaw() : 0;
        syncRoadwayWidth(t, k, mp);
        if (!G._freewayStuckSaid) {
          G._freewayStuckSaid = true;
          say('BACK ON THE CARRIAGEWAY', 1.8);
        }
      } else if (G.speed > 8) {
        G._freewayStuckSaid = false;
      }
    }

    /* fireball pass-through: G-load-style insult while inside a road blast */
    applyFireballPatient(dt);
    G.distance += G.speed * dt * dir;
    /* Finish a committed road handoff AT its source junction. The turn
     * timer must not carry the rig beyond it and then jump it backwards. */
    if (G.junction && isFinite(G.junction.atM) &&
        (G.distance - G.junction.atM) * dir > 0) {
      G.distance = G.junction.atM;
    }
    /* SIDE ROAD owns placement while diverted — kernel clamps lateral to the
     * highway shoulder and the distance step is along the stage axis, neither
     * of which is the spur. Re-apply every frame so the rig stays on the
     * county road the player chose. */
    if (G.sideRoad) applySideRoadPose(G.sideRoad);
    G.elapsed += dt;
    if (G.dxToast > 0) G.dxToast -= dt;

    /* LIVE SCORE, the way the cabinet did it.
     *
     * Douglas: "the user doesn't understand why the score in the upper left
     * corner is zero until their entire mission is over -- it should increment
     * by 10s per the speed as the player progresses, just like Pole Position."
     *
     * He is right, and the old behaviour was indefensible: ac_score() was only
     * ever called from finish(), so the 1UP readout sat at 0000000 for the
     * whole run and then snapped to a final figure. A score you cannot watch
     * is not a score, it is a receipt.
     *
     * Pole Position pays for DISTANCE COVERED, weighted by speed, in round
     * tens. So does this: every metre of progress is worth a base amount, and
     * going faster pays proportionally more, which is what makes the player
     * feel the theme of the jam. Quantised to 10 so the digits roll the way an
     * arcade score rolls rather than flickering through units.
     *
     * HORROR: distance pay is multiplied by the live intensity mult (2X–12X)
     * so crawling through a path-block still scores like a speed run should.
     * Car-pass and fireball lumps use the same scale (see below).
     *
     * The finish still calls ac_score() for the AUTHORITATIVE total -- the
     * kernel owns the number that reaches the high-score table, including the
     * patient and checkpoint terms this running tally cannot know yet. This is
     * the readout during the run; that is the result. */
    updateHorrorScoreState();
    var distPay = G.speed * dt * (1.0 + G.speed / 24.0);
    if (isHorrorRun()) distPay *= horrorBonusScale();
    G._scoreAcc = (G._scoreAcc || 0) + distPay;
    G.score = Math.floor(G._scoreAcc / 10) * 10;
    if (G._passScoreFlash > 0) G._passScoreFlash -= dt;
    if (G._fireScoreFlash > 0) G._fireScoreFlash -= dt;

    /* ---- WHERE THE OTHER CARS ACTUALLY ARE --------------------------------
     *
     * THE INVISIBLE COLLISION, and this is the half of the fix that lives in
     * the game rather than in the kernel.
     *
     * Douglas hit collisions with nothing on the freeways, both sides of the
     * line. The cause is set out at length above ac_traffic_set_lat in
     * aid_kernel.c: the kernel's traffic model is written for a two-lane road
     * and puts opposing cars at +/-2.4 m, while the renderer drew them across
     * the median where they belong -- so the car you collided with was thirty
     * metres from the car you could see.
     *
     * So the lane assignment happens HERE, before the collision test, and it
     * is written back into the kernel. There is now exactly one lateral per
     * car: this one. The renderer draws it verbatim and relocates nothing.
     *
     * Done every frame rather than at spawn because the carriageway width
     * changes with the lane bands -- a car that was in lane 5 of six has to
     * be somewhere sensible when the road narrows to three. */
    /* FREEWAY TRAFFIC. Two bugs made interstates behave like a two-lane SR:
     *
     *   1. ac_traffic_set_lat was never exported from the wasm wrapper, so
     *      over http the multi-lane placement never ran.
     *   2. ac_traffic_step's two-lane lateral AI then pulled every car back
     *      to +/-2.4 m, so "oncoming" traffic sat in the player's half and
     *      faced them -- Douglas: facing traffic on a full freeway.
     *
     * Fix: declare the road divided, place each car on a real lane of the
     * correct carriageway, then step. The kernel skips lateral AI when
     * divided, so these laterals stick. Behaviour (not speed sign) decides
     * the half: ONCOMING = far carriageway, everyone else = yours. Every car
     * on a half goes the same way. */
    /* City last mile: NEVER freeway traffic layout. Approach = undivided
     * two-lane + parking, not six-and-six median AI. */
    var cityDrive = !!(G.approach || G.baying);
    if (k.ac_traffic_set_divided) {
      k.ac_traffic_set_divided((t.divided && !cityDrive) ? 1 : 0);
    }
    if (t.divided && !cityDrive && k.ac_traffic_set_lat) {
      var DIVL = global.AidRender && global.AidRender.DIV;
      if (DIVL) {
        var nLanes = DIVL.lanesAt(t.id, mp);
        var cwLane = DIVL.lane * nLanes / 2;
        var nCars = k.ac_traffic_count();
        /* far-carriageway centre, TRAVEL frame. Kernel: +lateral = left of
         * travel. Opposing half is LEFT of a right-hand driver (northbound
         * when you are southbound on I-5). Matches two-lane oncoming at
         * +AC_LANE and the rebuildRoad dual cross-section. */
        var farCentre = +(cwLane + DIVL.sh + DIVL.med + DIVL.sh + cwLane);
        for (var ci = 0; ci < nCars; ci++) {
          /* Half assignment: behaviour is primary (AC_BEH_ONCOMING === 4).
           * Speed sign is the backup -- a car still streaming negative on a
           * divided road is face-on traffic and must never sit in the
           * player's half, even if behaviour briefly misreads. */
          var beh = k.ac_traffic_behaviour(ci);
          var spd = k.ac_traffic_speed ? k.ac_traffic_speed(ci) : 0;
          /* UNIFORM FLOW WITHIN EACH HALF (v6.94).
           *
           * Douglas: "there shouldn't be any oncoming on the 6-lane freeways
           * (either US or Canada) in either the half of the freeway where the
           * player is, nor on the other half either, their flow should be
           * uniform within each half for all the lanes."
           *
           * The half used to be decided by BEHAVIOUR first and direction only
           * as a backup: `(beh !== 4) && !(spd < -1.0)`. Behaviour and travel
           * direction are not the same thing, and when they disagreed a car
           * could be filed into one carriageway while actually travelling the
           * other way -- a wrong-way car inside an otherwise uniform half,
           * which on a six-lane freeway is exactly the thing he is seeing.
           *
           * DIRECTION OF TRAVEL IS THE ONLY HONEST TEST. A car moving with us
           * belongs in our carriageway; a car moving against us belongs in
           * the far one. Decided on the speed sign alone, every lane of a
           * half necessarily flows the same way, because that is now the
           * definition of the half rather than a consequence of it.
           *
           * This is the divided/freeway path only -- genuine two-lane
           * oncoming is untouched below and on undivided roads. */
          var withUs = !(spd < -1.0);
          var laneIx = (k.ac_mix((ci * 2654435761) >>> 0) >>> 7) % nLanes;
          var newLat;
          if (withUs) {
            newLat = -cwLane + DIVL.lane * (laneIx + 0.5);
            /* MOVE OVER (v6.65). The kernel's yield rule is two-lane only
             * (its lateral AI is rightly skipped when divided), and this
             * block used to pin every freeway car to its lane forever --
             * so on I-5 nobody ever yielded to the rig. Same contract as
             * the kernel's own rule: same-direction cars ahead within
             * 130 m ease to the right lane edge, harder as the ambulance
             * closes; inside 20 m they are already there. RECKLESS never
             * yields -- that is the point of them. One lateral per car,
             * still: this is the only place it is written. */
            if (beh !== 3) {
              var gapS = k.ac_traffic_s(ci) * dir - G.distance;
              /* THE YIELD MUST NOT LET GO WHILE YOU ARE ALONGSIDE (v6.72).
               *
               * Douglas, on Peace Arch -> VGH: cars "that obediently pull
               * over are SNAPPING to the LEFT INTO ME for collision AS THEY
               * REACH ME, unerringly".
               *
               * The pull-over was right; the RELEASE was the bug. The window
               * was `gapS > 0`, so the frame the rig drew level the whole
               * clause stopped applying and newLat reverted to the assigned
               * lane centre WITH NO INTERPOLATION -- a one-frame jump of a
               * lane plus shoulder, always leftward (every lane centre is
               * left of the right edge), delivered exactly when the car was
               * beside the player. Not random: triggered by the pass itself,
               * which is why it never missed.
               *
               * So the band now extends BEHIND the rig and the yield fades
               * out over it instead of ending. A car holds the shoulder
               * until it is well clear astern, then eases back. RELEASE_M is
               * comfortably longer than rig + car so nothing moves laterally
               * while any part of the two are level. */
              var RELEASE_M = 55;
              if (gapS > -RELEASE_M && gapS < 130) {
                /* 1 at the rig, falling to 0 at either end of the band */
                var uYield = gapS >= 0 ? (1 - gapS / 130)
                                       : (1 + gapS / RELEASE_M);
                var rightEdge = -cwLane + DIVL.lane * 0.5 -
                                DIVL.sh * 0.55 * uYield;
                var pull = Math.min(1, uYield * 1.35);
                if (gapS < 20 && gapS >= 0) pull = 1;
                newLat = newLat + (rightEdge - newLat) * pull;
              }
            }
          } else {
            newLat = farCentre - cwLane + DIVL.lane * (laneIx + 0.5);
          }
          k.ac_traffic_set_lat(ci, newLat);
        }
      }
    }

    k.ac_traffic_step(dt, G.distance * dir, G.lateral, curvNow, grip);

    /* Count what the player is actually threading. A close pass is a vehicle
     * that goes by within a car's width; a "maniac" is a RECKLESS driver
     * survived at close quarters, which is the hardest thing the road asks.
     * Both feed the checkpoint rally. On horror runs each pass also pays a
     * score lump × intensity mult (same badge as the minimap). */
    var nT = k.ac_traffic_count();
    for (var ti = 0; ti < nT; ti++) {
      var ds = Math.abs(k.ac_traffic_s(ti) * dir - G.distance);
      if (ds > 7) continue;
      var dl = Math.abs(k.ac_traffic_lat(ti) - G.lateral);
      if (dl > 3.2) continue;
      if (!G._near) G._near = {};
      if (G._near[ti]) continue;          // count each encounter once
      G._near[ti] = 1;
      G.legClosePasses = (G.legClosePasses || 0) + 1;
      var behPass = k.ac_traffic_behaviour(ti);
      if (behPass === 3) {
        G.legManiacs = (G.legManiacs || 0) + 1;
      }
      if (isHorrorRun() && !G.attract) {
        /* base pass pay; maniac / oncoming dodge worth more */
        var passBase = 90;
        if (behPass === 3) passBase = 200;          /* reckless */
        else if (behPass === 4) passBase = 140;     /* oncoming scrape */
        var passPts = passBase * horrorBonusScale();
        G._scoreAcc = (G._scoreAcc || 0) + passPts;
        G.score = Math.floor(G._scoreAcc / 10) * 10;
        G._passScoreFlash = 0.55;
        G._lastPassPts = Math.round(passPts / 10) * 10;
      }
    }
    // release the latch once they are well clear
    if (G._near) {
      for (var tk in G._near) {
        if (Math.abs(k.ac_traffic_s(tk | 0) * dir - G.distance) > 40) {
          delete G._near[tk];
        }
      }
    }
    var hit = k.ac_traffic_take_hit();
    if (hit >= 0) {
      G.hits++;
      G.patient = k.ac_get_patient();
      G.speed = k.ac_get_speed();
      say('COLLISION', 1.1);
      /* SILENT IN ATTRACT. Douglas: "make sure nothing obnoxious in that
       * background replay layer behind the title screen distracts from the
       * title -- I don't want the engine hum yet." The autopilot runs the real
       * sim, so it would otherwise trigger every sound the player's own drive
       * makes: collisions, checkpoints, the siren, the monitor. The title
       * screen keeps the music and nothing else. */
      if (global.AidSfx && !G.attract) global.AidSfx.crash(hit);
      /* hard player shunts can light the other car / open a placarded load */
      var hitInfo = nearestTrafficInfo();
      maybeHorrorBlast({
        s: G.distance,
        lat: G.lateral + (G.lateral >= 0 ? -2.2 : 2.2),
        speed: hit,
        player: true,
        kind: hitInfo.kind,
        cargoId: hitInfo.cargoId
      });
    }
    /* car-on-car pile-ups → roadside blast / UN-matched hazmat spill */
    if (k.ac_traffic_take_crash) {
      var cSpd = k.ac_traffic_take_crash();
      if (cSpd >= 0) {
        var cS = k.ac_traffic_crash_s ? k.ac_traffic_crash_s() : G.distance;
        var cLat = k.ac_traffic_crash_lat ? k.ac_traffic_crash_lat() : 0;
        var cK = k.ac_traffic_crash_kind ? k.ac_traffic_crash_kind() : 0;
        var cInfo = nearestTrafficInfo(cS, cLat);
        maybeHorrorBlast({
          s: cS, lat: cLat, speed: cSpd, player: false,
          kind: cK || cInfo.kind,
          cargoId: cInfo.cargoId
        });
      }
    }

    G.gear = k.ac_gear_for_speed(G.eraIndex, G.speed);
    G.rev = k.ac_gear_rev(G.eraIndex, G.gear, G.speed);
    /* On the last mile the posted limit is a CITY limit, and it must be the
     * one the HUD shows -- a 25 mph street reading 60 because the stage is a
     * freeway is the same class of lie as a mission announcing the wrong
     * hospital. */
    G.limit = approachLimit() ||
              global.AidFurniture.postedLimit(t, G.era, G.distance);

    // clock — F9 freezes it so every route and cutscene can be walked through
    if (!G.freezeClock) G.time -= dt;
    if (G.messageT > 0) G.messageT -= dt;

    // checkpoints, along the direction of travel
    var cps = cpDistances();
    if (cpReached(cps)) {
      var cp = (G.stage && G.stage.checkpoints)
             ? G.stage.checkpoints[G.nextCp] : null;
      if (!cp) return;
      var bonus = cpBonus(G.nextCp);
      G.time += bonus;
      G.checkpointsHit++;
      G.nextCp += cpStep();
      say('CHECKPOINT  ' + cp.name + '  +' + bonus, 2.2);

      /* THE RALLY. On the harder settings a patient in real trouble gets a
       * chance of a chunk back, and the odds and the size both improve with
       * how hard the leg was.
       *
       * `pressure` is what the player actually fought through since the last
       * checkpoint: close passes, and — weighted heaviest — surviving a
       * reckless driver. Threading a maniac at speed is the single hardest
       * thing this road asks of you, so it is the thing most worth rewarding. */
      var diffIdx = DIFFICULTY.indexOf(G.difficulty);
      var pressure = Math.min(1,
        (G.legClosePasses || 0) * 0.10 +
        (G.legManiacs || 0) * 0.34 +
        (G.hits - (G.legHitsAtCp || 0)) * 0.12);
      var gained = k.ac_checkpoint_rally
        ? k.ac_checkpoint_rally(G.nextCp, diffIdx, pressure, G.seed) : 0;
      if (gained > 0) {
        G.patient = k.ac_get_patient();
        say('PATIENT RALLYING  +' + Math.round(gained * 100) + '%', 2.6);
      }
      G.legClosePasses = 0;
      G.legManiacs = 0;
      G.legHitsAtCp = G.hits;
      /* own SFX — Namco triple-beep (once per checkpoint only) */
      if (global.AidSfx && !G.attract) global.AidSfx.checkpoint();
    }

    /* THE RADIO. Checked every frame; it decides once per leg and then never
     * again, so this is a boolean test in the common case. */
    tryRedispatch();

    /* DEER. Armed from the seed a few hundred metres ahead, then simulated --
     * they walk, and you can hit them. See deer.js. */
    armDeer();
    if (G.deer) stepDeer(dt);

    /* HANNEGAN RUN (2026-09-18). Skull-tier road combat on the arena roads,
     * 1980 on; combat.js decides whether it is live and does nothing at all
     * otherwise. Impacts come back through ac_impact like every other hit. */
    if (global.AidCombat) {
      global.AidCombat.step(G, k, dt, input, {
        say: say,
        sfx: (global.AidSfx && !G.attract) ? global.AidSfx : null
      });
    }

    /* SOMEBODY ELSE'S CALL. A pursuit overtaking, or another agency's
     * incident on the verge. Neither is yours. */
    armEvent();
    if (G.event) stepEvent(dt);

    /* LEAVING THE FREEWAY. Armed like a fork, driven like the turnaround: the
     * sign goes up, the rig is taken down the ramp, it stops at the terminal,
     * and only then do the city streets begin. On a road with no ramp this is
     * a signed deceleration into a signal, which is what actually happens
     * there. See armExit(). */
    armExit();
    /* Cowden ready-mix corridor — slow cement mixers west of Nugent's */
    updateMixerBoost();
    /* and, for anything with no exit spec at all, the last mile still arms
     * directly -- a stage can gain a hospital before it gains an interchange */
    armApproach();

    /* ---- THE PLAYER MAY TURN AROUND -------------------------------------
     *
     * Douglas: "would they commit PRIOR with the u-turn key then they execute
     * their offramp kind of on-rails so they dont have to really drive it it
     * just takes them around over the bridge or in the case of an SR they
     * patiently use the turnaround dugout to go the other way" -- and then,
     * confirming the shape of it: "but in the foregoing, kind of an autopilot?"
     *
     * Yes, and that settles the whole design. A turnaround is NOT a driving
     * challenge; it is a DECISION followed by a short cinematic. So the key is
     * a commit, and everything after it plays itself -- which is exactly what
     * armTurnaround/stepTurnaround already do for the freeway case.
     *
     * The prompt is deliberately in the same language as the fork prompts,
     * because it is the same kind of moment: the road is offering you a choice
     * and you have a short window to take it.
     *
     * AND THE RESTRICTION IS REAL. Most of these bays are signed NO U-TURN
     * EXCEPT AUTHORIZED VEHICLES -- and an ambulance on a call is an
     * authorized vehicle, which is worth saying out loud. */
    if (!G.turn && !G.junction && G.phase === PHASE.PLAYING) {
      /* Freeways offer reverse at INTERCHANGES (over the crossroad), not only
       * at two-lane TURNAROUNDS. Old path used turnaroundAhead alone, so
       * harborview_i5 never prompted — playtest: redispatch to Kincaid with
       * no over-the-bridge reverse offered. */
      var ta2 = reverseOfferAhead(t, G.distance, G.dir);
      /* When dispatch ordered a reverse, open the window wider and keep the
       * prompt sticky until the manoeuvre commits. */
      var offerWin = G.needReverse ? 14000 : 900;
      if (ta2 && ta2.ahead < offerWin) {
        var pName = ta2.name;
        if (G.uturnPrompt !== pName || G.needReverse) {
          G.uturnPrompt = pName;
          if (G.needReverse) {
            say('DISPATCH ORDERS REVERSE — ' + pName + ' - PRESS T', 3.2);
          } else {
            say('U-TURN AVAILABLE AT ' + pName + ' - PRESS T', 3.0);
          }
        }
        if (input.uturnEdge) {
          if (armTurnaround('DRIVER')) {
            G.uturnPrompt = null;
            say('AUTHORIZED VEHICLES ONLY - BRINGING HER AROUND', 3.0);
          }
        }
        /* Auto-commit near the gore when radio already ordered reverse —
         * same feel as handOff arming the manoeuvre for you. */
        if (G.needReverse && ta2.ahead < 420 && !G.turn) {
          if (armTurnaround('REDISPATCH')) G.uturnPrompt = null;
        }
      } else if (G.uturnPrompt && !G.needReverse) {
        G.uturnPrompt = null;
      }
    }

    /* THE FORKS. Plural, now.
     *
     * Douglas asked for "choices-matter OutRun/Rad Racer style" splits at the
     * real decision points -- Nugent's Corner, Pole Road, the Sumas-versus-
     * Lynden crossing -- and a stage can only have had ONE fork, so SR-542
     * could offer the SR-9 turn at Deming and nothing else for thirty miles.
     *
     * `forks` is an array; the old single `fork` still works and is treated as
     * an array of one, so nothing that already existed had to be rewritten.
     * Each is taken at most once, tracked by index rather than by a single
     * flag -- with one flag, taking the first fork made every later one
     * silently unreachable. */
    /* ======================================================================
     * WHICH SIDE IS THE TURN ON
     * ======================================================================
     *
     * Douglas: at Kendall "my left key choice incorrectly put me teleported
     * immediately on SR-9 going north from Nugents to Everson, rather than
     * continuing me westbound from Kendall ... fix this bug and all pathing
     * bugs of the same class, everywhere."
     *
     * There were two faults and the second is the general one.
     *
     * THE SHALLOW FAULT: I typed the Kendall SR-547 turn as `left`. Driving
     * WESTBOUND on SR-542, north is on your RIGHT. So was the Nugent's Corner
     * turn to SR-9 north. Both simply wrong-handed.
     *
     * THE REAL FAULT: A FORK'S SIDE CANNOT BE A CONSTANT. Every one of these
     * stages can be driven in both directions -- that is the whole point of
     * the return legs -- and the same physical junction is on your left going
     * one way and your right coming back. Typing `left:` bakes in one
     * direction and is guaranteed to be wrong half the time. It is the same
     * class of error as the bound-direction bug: a fact that depends on travel
     * was being stored as though it were a fact about the road.
     *
     * So a fork now declares WHERE THE TURN GOES -- `turn: 'N'|'S'|'E'|'W'` --
     * and the side is worked out at the moment it is offered, from the
     * direction the player is actually travelling. Drive it the other way and
     * the prompt swaps itself, because the junction has not moved but you have.
     */
    function headingNow() {
      if (t.bearingAt) {
        var measured = t.bearingAt(G.distance, dir);
        if (isFinite(measured)) return measured;
      }
      var rises = global.AidTrack && global.AidTrack.risesToward
        ? global.AidTrack.risesToward(t.id) : null;
      if (!rises) return null;
      /* the milepost rises as we travel when our direction and the scale's
       * sign agree -- the same arithmetic the bound harness uses */
      var rising = (dir * (t.mpDir || 1)) > 0;
      var OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
      return rising ? rises : OPP[rises];
    }
    /* left and right of a given heading */
    var LEFT_OF = { N: 'W', W: 'S', S: 'E', E: 'N' };
    var RIGHT_OF = { N: 'E', E: 'S', S: 'W', W: 'N' };

    /* Resolve a fork into { near, far, nearLabel, farLabel } where `near` is
     * what the LEFT key does and `far` what the RIGHT key does. */
    function sidesFor(fork) {
      return resolveForkSides(fork, headingNow());
    }

    var forks = G.stage.forks || (G.stage.fork ? [G.stage.fork] : []);
    if (!G.forksTaken) G.forksTaken = {};
    var nearestFork = nextForkIndex(G.stage, t, G.distance, dir, G.forksTaken, G.prevStage, G.forkGraceM);
    for (var fi = 0; fi < forks.length && !G.junction; fi++) {
      var fork = forks[fi];
      if (G.forksTaken[fi] || fork.automatic || (fork.fromDir && fork.fromDir !== dir)) continue;
      /* Grace after a stage change: suppress forks that only lead back to the
       * road we just came from (and all forks for a short clear distance). */
      if (G.forkGraceM != null && G.forkGraceM > 0) {
        var backOnly = (fork.left === G.prevStage || fork.left == null) &&
                       (fork.right === G.prevStage || fork.right == null);
        if (backOnly || G.forkGraceM > 80) continue;
      }
      /* a fork is placed either on the route's own milepost scale or as a
       * fraction along it, exactly like a checkpoint -- the borrowed-geometry
       * stages have no WSDOT scale of their own to quote */
      var fd = forkMetres(t, fork);
      if (!isFinite(fd)) { G.forksTaken[fi] = 1; continue; }
      /* the window is measured along the direction of travel, so a fork works
       * the same climbing as descending. FS spurs (Hannegan) get a longer
       * arm window — mountain approach is slower and the jct is easy to miss. */
      var forkWin = forkWindowM(fork, G.speed);
      var toFork = (fd - G.distance) * dir;
      if (toFork < forkWin && toFork > 0) {
        if (fi !== nearestFork) continue;
        if (G.forkPromptIdx !== fi) {
          G.forkPromptIdx = fi;
          G.forkArm = null;   /* left | right | null — armed by A/D, not committed */
          say((fork.prompt || 'FORK AHEAD') + ' - A/D ARM, SPACE TAKE', 3.2);
        }
        var SD0 = sidesFor(fork);
        /* Arm with steer edges (lane-change taps only PREVIEW the choice).
         * Commit with SPACE only — never stage-change on A/D alone. */
        if (input.forkLeft) G.forkArm = 'left';
        if (input.forkRight) G.forkArm = 'right';
        G.forkPrompt = {
          leftLabel: SD0.leftLabel || 'LEFT',
          rightLabel: SD0.rightLabel || 'RIGHT',
          arm: G.forkArm,
          /* O = care-away override (nonsensical); default join faces hospital */
          hint: input.careAway
            ? 'O+SPACE  WRONG WAY (AWAY FROM CARE)'
            : 'SPACE TAKE (TOWARD CARE)  ·  HOLD O = AWAY  ·  DRIVE PAST = STAY'
        };
        /* CRITICAL (v5.58): stage forks used to COMMIT on steer edges —
         * same class of bug as the v5.11 side-road yank. Lane changes near a
         * junction teleported you onto another highway (SR-9 Van Zandt →
         * ski area on 542). SPACE commits; drive past = stay. */
        if (input.confirmEdge) {
          var goLeft = G.forkArm === 'left';
          var goRight = G.forkArm === 'right';
          G.forksTaken[fi] = 1;
          G.forkTaken = true;
          G.forkPrompt = null;
          G.forkArm = null;
          if (!goLeft && !goRight) {
            cancelRoadChoice();
            say(SD0.rightLabel || 'STAY ON ROAD', 1.4);
          } else {
            var SD = sidesFor(fork);
            var tgt = goLeft ? SD.left : SD.right;
            /* a null target means "stay on this road", which is a real choice
             * and must not be treated as a stage change */
            var fromId = G.stage && G.stage.id;
            if (tgt && tgt === fromId) {
              cancelRoadChoice();
              /* same-stage fork is a no-op (illogical self-edge) */
              say(goLeft ? (SD.leftLabel || 'STAY')
                         : (SD.rightLabel || 'STAY'), 1.4);
            } else if (tgt && !STAGES[tgt]) {
              console.warn('[FORK] unknown stage target ' + tgt);
              say('NO ROAD THAT WAY', 1.6);
            } else if (tgt) {
              var entryKey = goLeft ? SD.leftEntry : SD.rightEntry;
              /* O held = care-away override (nonsensical: leave hospital behind) */
              var away = !!(input.careAway);
              if (!fork.junctionNode && beginRoadChoice(tgt, away, entryKey)) {
                // The destination is retained; reaching it requires its actual roads.
                break;
              }
              G._choiceTransfer = null;
              G.junction = {
                t: 0, dur: 2.2, dir: goLeft ? 1 : -1,
                atM: fd,
                target: tgt,
                fromStage: fromId,
                entry: entryKey || null,
                careAway: away,
                label: goLeft ? SD.leftLabel : SD.rightLabel
              };
              if (away) {
                say('WRONG WAY OVERRIDE — AWAY FROM CARE', 1.8);
              }
              setPhase(PHASE.JUNCTION);
            } else {
              cancelRoadChoice();
              say(goLeft ? (SD.leftLabel || fork.leftLabel)
                         : (SD.rightLabel || fork.rightLabel), 1.8);
            }
          }
        }
      } else if (toFork <= 0) {
        if (G._choiceTransfer && G._choiceTransfer.exit &&
            G._choiceTransfer.exit.fork === fork) cancelRoadChoice();
        G.forksTaken[fi] = 1;                  // straight on by default
        if (G.forkPromptIdx === fi) G.forkPrompt = null;
      }
    }

    /* Grace after a stage change: do not re-offer a fork back to the road we
     * just left (stops Deming ping-pong). */
    if (G.forkGraceM != null && G.forkGraceM > 0) {
      G.forkGraceM -= Math.abs(G.speed) * dt;
      if (G.forkGraceM < 0) G.forkGraceM = 0;
    }

    /* ---- SIDE ROADS (intentional only — see trySideRoadPrompt) ----------
     * Must NOT use steer edges; those are lane changes. SPACE commits. */
    if (!G.junction && !G.sideRoad && !G.exiting && !G.turn && !G.onramp) {
      var stageForkLive = G.forkPromptIdx >= 0 && G.forksTaken &&
                          !G.forksTaken[G.forkPromptIdx] &&
                          G.forkPrompt && G.forkPrompt.leftLabel &&
                          !G.forkPrompt._side &&
                          !G.sideRoadOffer;
      if (!stageForkLive) trySideRoadPrompt(t, dir, input);
    }

    /* diversion owns the ending — no arrival / timeout cut while off-mission */
    if (G.sideRoad) return;

    // arrival / timeout — measured against the leg's goal, not the end of the
    // road, so a response run finishes at the wreck and an air transfer at the
    // meadow rather than both being dragged to Bellingham
    /* THE BACKSTOP. A run may not end until the rig has actually MOVED.
     *
     * Douglas hit another instant win on the first random mission of v2.47,
     * and the leg battery could not reproduce it even with its own direction
     * guard switched off -- which means the fault is somewhere in the
     * resolution path that a stub track does not reproduce, and I have not
     * found it. Chasing it further with the jam deadline this close is the
     * wrong trade.
     *
     * So the guarantee moves to the place it can be made unconditionally. No
     * matter how the endpoints were resolved, by whichever of the several
     * paths that set them, the ambulance has to cover REAL GROUND before the
     * arrival test is allowed to pass. Fifty metres is nothing to a legitimate
     * run of several kilometres and fatal to a leg that was never there.
     *
     * This does not excuse the underlying bug and it is not a substitute for
     * finding it -- it is the difference between a player meeting a mission
     * that ends instantly and a player never being able to. It is logged when
     * it fires so the real fault still has a voice. */
    /* A CROSS-STAGE LEG HAND-OFF IS ASYNC, AND THE ARRIVAL TEST DID NOT KNOW
     * THAT (found v6.70; latent since the legs machinery landed).
     *
     * advanceMissionLeg() parks the next leg in `G._pendingLeg` and asks
     * main.js to load the track; `loadStage(...).then(...)` resolves a frame
     * or more later. Until it does, nothing the arrival test reads has
     * changed -- G.distance still sits on the old goal and G.startDistance
     * still belongs to the leg that just ended -- so `travelled` is still
     * large, `arrived` is still true, and the next frame arrives AGAIN and
     * advances AGAIN.
     *
     * Measured rather than reasoned: driving hannegan_high_sumas (6 legs)
     * and storm_i5_slide (7 legs) to their leg-0 goal advanced BOTH to
     * legIndex 3 inside one load window, still on baker_stjoe -- the pass
     * road legs those missions exist for were never played. Same-stage legs
     * were never affected, because applyLegOnCurrentTrack is synchronous and
     * rebases startDistance itself.
     *
     * Sits above `travelled` so the degenerate-leg logger below does not
     * report the load window as a zero-length leg. One leg per arrival. */
    if (G._pendingLeg || G._careTransfer || G._choiceTransfer || (G.stage && G.stage.connector) || G.junction) {
      // Travelling between scripted roads still spends time and carries a
      // vulnerable patient. Only arrival/leg advancement waits for the load.
      if (G.time <= 0) { G.time = 0; finish(false); }
      else if (G.carrying && G.patient <= 0) finish(false, true);
      return;
    }
    var travelled = Math.abs(G.distance - (G.startDistance || 0));
    var geometricallyThere = dir > 0 ? (G.distance >= G.goal - 30)
                                     : (G.distance <= G.goal + 30);
    if (geometricallyThere && travelled < 50 && !G._warnedNoMove && !G.roaming && !G.needReverse) {
      G._warnedNoMove = true;
      console.error('[MISSION] ' + ((G.mission && G.mission.id) || '?') +
                    ' on ' + ((G.stage && G.stage.id) || '?') +
                    ' would have arrived after ' + Math.round(travelled) +
                    ' m - leg start ' + Math.round(G.startDistance) +
                    ' goal ' + Math.round(G.goal) + ' dir ' + dir +
                    ' - HELD until the rig moves');
    }
    /* FREE ROAM / INTEROPERABILITY: if the player forked off the mission's
     * home stage (e.g. United RESPONSE climbing 9 then Nugent's → Everson →
     * 547 → Glacier), do NOT auto-finish at the dead end of the wrong road.
     * ROOKIE never intercepts. Harder tiers may radio gently; only ARCADE
     * side-road still has a short fuse. Stage forks stay driveable. */
    if (G.roaming) {
      /* Horror: accumulate "off route" metres slowly — long forced detours
       * are the call, not freelancing. Sympathy drains them in maybeRoamRadio. */
      var roamRate = isHorrorRun() ? (0.28 + (1 - dispatchSympathy()) * 0.35) : 1;
      G.roamMetres = (G.roamMetres || 0) + Math.abs(G.speed || 0) * dt * roamRate;
      maybeRoamRadio(dt);
      geometricallyThere = false;   /* open road until back on a valid stage */
    }
    /* Bay pull-in finished under the canopy — that IS arrival. */
    if (G._bayArrived) {
      G._bayArrived = false;
      geometricallyThere = true;
    }
    /* While on city streets or rolling into the bay, do not score at the
     * geometric goal — the bay sequence is the honest finish. */
    if ((G.approach || G.baying) && !geometricallyThere) {
      /* still approaching */
    } else if (G.approach || G.baying) {
      geometricallyThere = false;
    }
    var arrived = geometricallyThere && travelled >= 50;
    if (arrived) {
      /* WRONG HOUSE. Loaded + careDest set + goal/campus mismatch (or we
       * hit a different hospital campus): wave through, do not score. */
      if (!intermediateMissionLeg() && G.carrying && G.careDest && !isAtCorrectCare()) {
        if (bounceWrongCare()) return;
      }
      if (G.needReverse) {
        /* still ordered to reverse — do not finish at whatever is ahead */
        return;
      }
      G.distance = G.goal;
      /* THE HAND-OFF. Reaching the scene on a RESPONSE run is not a finish.
       *
       * Douglas, after playtesting v2.16: "we need to hand off to the next leg
       * and CONTINUE THE GAME, and not send them to initials-entry when an
       * empty ambulance is taking in a patient -- unless it's the rare case
       * that the game decided the entire mission ended there, and usually it
       * should not."
       *
       * `finish(true)` fired the moment the patient got in, so everything the
       * game is actually about happened after the score screen and therefore
       * never happened at all.
       *
       * DELIBERATELY SURGICAL: this touches the arrival branch and nothing
       * else. No new phase, no stage transfer, no checkpoint rework -- those
       * are the harder pieces and they are still queued. What this does is
       * turn the empty run around and let play continue. */
      if (handOff()) return;
      /* AN AIR TRANSFER DOES NOT END AT THE MEADOW -- it ends at the
       * hospital, and with flight armed the player is the one who takes it
       * there. Disarmed, startFlight() declines and this finishes on the
       * ground exactly as it always has.
       *
       * ORDERING (v6.70): this now sits BEFORE the chain advance. It used to
       * sit after, which meant a mission with `legs` could never fly —
       * advanceMissionLeg() always won and the AIR test was unreachable for
       * any chained run. Unchained AIR missions are unaffected either way
       * (they have no legs, so the advance returns false), and no chain
       * written before v6.70 declares a leg kind, so for every mission that
       * existed before this line moved the outcome is identical. */
      if (activeKind() === 'AIR' && G.airEnabled) {
        if (startFlight(G.distance, G.mission.dest)) return;
      }
      /* multi-leg chain (horror_hannegan_* etc.): advance, do not score yet */
      if (advanceMissionLeg()) return;
      finish(true);
    } else if (!G.roaming && dir > 0 && G.distance >= t.length - 40 &&
               travelled >= 50) {
      /* same backstop as the goal test — never "arrive" at the polyline end
       * because the leg started already near station N. Skipped while roaming
       * so Nugent's → Everson → 547 is free drive, not a false finish.
       * ALSO: loaded unit at the wrong terminus (Harborview while ordered to
       * Skagit) must bounce, not win. */
      if (G.carrying && G.careDest && !isAtCorrectCare()) {
        if (bounceWrongCare()) return;
      }
      if (G.needReverse) return;
      finish(true);
    } else if (!G.roaming && dir < 0 && G.distance <= 40 && travelled >= 50) {
      if (G.carrying && G.careDest && !isAtCorrectCare()) {
        if (bounceWrongCare()) return;
      }
      if (G.needReverse) return;
      finish(true);
    } else if (G.time <= 0) {
      G.time = 0;
      finish(false);
    } else if (G.carrying && G.patient <= 0) {
      finish(false, true);
    }
  }

  /* Turn an empty ambulance around at the scene and carry on.
   *
   * Returns true if the run CONTINUED, false if it should genuinely end here.
   *
   * The rare legitimate end -- patient not transported, call cancelled, or the
   * patient already taken by another unit -- is kept to about one run in ten
   * and is DETERMINISTIC on the seed, so a given call always resolves the same
   * way. Douglas: it must be rare, and "usually it should not" end there.
   */
  /* --- THE DISPATCHER'S SANITY CHECK ---------------------------------------
   *
   * Douglas: "make sure the dispatcher gets a sanity check that it always
   * tries to get the patient to ULTIMATELY CARE, and never back to the scene
   * or something weird."
   *
   * This is the invariant the whole game rests on: once someone is in the
   * back, the run ends where they can be treated. A destination is legitimate
   * only if it is a PLACE OF CARE -- a hospital, an aid station, or a landing
   * zone where an aircraft takes over. "THE SCENE" is where you FOUND them and
   * can never be where you leave them.
   *
   * Returns a safe destination, and says so in the console if it had to
   * substitute -- a silent correction would hide a real routing bug. */
  /* SKAGIT VALLEY HOSPITAL, 1415 E Kincaid Street, Mount Vernon.
   *
   * Douglas asked for it by address, as "a possible divert for the
   * dispatcher", and it is exactly the right shape for one. The divert logic
   * below had a hole in it: the only things between the Glacier fire hall and
   * Harborview were St Joseph and, across the line, VGH and Abbotsford. So a
   * patient deteriorating on the Skagit flats -- fifty miles from Bellingham
   * and eighty from Seattle -- was re-routed either backwards or to the far
   * end of the state, when there is a hospital at the next exit.
   *
   * It sits at I-5 exit 226, which is why it is reachable from the Harborview
   * corridor and from SR-20 west without either of them going out of its way,
   * and it is what makes `harborview_north` a leg that ARRIVES somewhere
   * rather than a leg that merely stops. */
  var CARE = {
    'PEACEHEALTH ST JOSEPH': 1, 'UNITED GENERAL': 1,
    'SKAGIT VALLEY HOSPITAL': 1,
    'HARBORVIEW MEDICAL CENTER': 1, 'VANCOUVER GENERAL': 1,
    'ABBOTSFORD REGIONAL': 1,
    /* Sea-to-Sky (2026-09-17): the community hospital at Squamish is a real
     * divert on the Whistler run; the village patrol handoff is an aid
     * station in the Glacier fire hall sense -- a place to hand over. */
    'SQUAMISH GENERAL': 1,
    'WHISTLER VILLAGE PATROL': 1,
    'NAS WHIDBEY': 1,               // base gate / aid station handoff
    'GLACIER FIRE HALL': 1,          // aid station: a real place to hand over
    'GLACIER L.Z.': 1,               // the aircraft takes them from here
    'POINT ROBERTS L.Z.': 1,
    'POINT ROBERTS STATION': 1
  };

  function isCare(dest) {
    return !!(dest && CARE[dest]);
  }

  /** The destination a loaded ambulance should actually be driving to. */
  function careDestination(m, fallback) {
    if (m && isCare(m.dest)) return m.dest;
    /* RESPONSE: after hand-off, go back where the unit came FROM — the hall
     * that toned out, not the stage's default hospital label. response_glacier
     * used to label ST JOSEPH while the goal was the Glacier fire hall. */
    if (m && m.returnDest && isCare(m.returnDest)) return m.returnDest;
    /* A RESPONSE run states "THE SCENE" as its outbound goal, which is correct
     * for the first leg and nonsense for the second. Once the patient is
     * aboard the destination must become somewhere that treats them. */
    var stg = G.stage;
    if (stg && isCare(stg.dest)) return stg.dest;
    return fallback || 'PEACEHEALTH ST JOSEPH';
  }

  /* ========================================================================
   * CARE CAMPUS GEOMETRY — redispatch / exit / finish all share this
   * ========================================================================
   *
   * Douglas playtest (arcade, Harborview southbound, redispatch to Skagit
   * Valley / Kincaid): three failures of the SAME class —
   *
   *   1. No over-the-crossroad turnaround offered to go back I-5 North
   *   2. EXIT 226 KINCAID flashed near Seattle (~exit 170) — the hospital's
   *      exit number was glued to the OLD goal (Harborview) instead of the
   *      campus's real milepost on the centreline
   *   3. Arriving at Harborview still finished the run instead of waving
   *      the unit through ("full") and sending them back north
   *
   * Root: tryRedispatch only rewrote careDest. Goal, dir, exit arming and
   * finish all kept serving the previous hospital. Fix the class: every
   * care change retargets goal to campus metres; freeways offer reverse at
   * real interchanges; exits arm only at the campus; wrong campus bounces.
   */

  /**
   * Metres along `t` of a care campus, or null if this track does not host it.
   *
   * Authority (order matters — exit.no is NOT campus):
   *   1) HOSPITALS.campusMp / campusFrac  (hospital FACE after city streets)
   *   2) HELI_PAD name match
   *   3) Dual-care known MPs (Skagit 226 etc.)
   *   4) Stage hosts this dest → near terminus
   *
   * Exit gore is separate (exitMetres). Pinning campus to exit.no made the
   * "city approach" a dressed freeway ending at the gore with nothing to drive.
   */
  function careCampusMetres(dest, t) {
    if (!dest || !t) return null;
    if ((STAGES[t.id] && STAGES[t.id].connector) || !stagesHostingCare(dest)[t.id]) return null;

    var spec = global.AidCity && global.AidCity.HOSPITALS[dest];

    /* 1) Explicit campus on the HOSPITALS table — preferred */
    if (spec) {
      if (spec.stage === t.id && spec.campusMp != null && t.metresAtMilepost) {
        var cm = t.metresAtMilepost(spec.campusMp);
        if (isFinite(cm) && cm >= -400 && cm <= t.length + 800) {
          return Math.max(0, Math.min(t.length - 40, cm));
        }
      }
      if (spec.campusFrac != null &&
          (spec.stage === t.id ||
           (STAGES[t.id] && STAGES[t.id].dest === dest) ||
           dest === 'VANCOUVER GENERAL')) {
        var cf = +spec.campusFrac;
        if (isFinite(cf)) {
          return Math.max(0, Math.min(t.length - 40, t.length * cf));
        }
      }
    }

    /* 2) HELI_PAD names (same strings as CARE keys on dual-care stages) */
    var pads = HELI_PAD[t.id];
    if (pads) {
      for (var i = 0; i < pads.length; i++) {
        if (pads[i].name === dest) {
          var pm = (pads[i].frac !== undefined)
            ? t.length * pads[i].frac
            : (t.metresAtMilepost ? t.metresAtMilepost(pads[i].mp) : NaN);
          if (isFinite(pm)) {
            return Math.max(0, Math.min(t.length - 40, pm));
          }
        }
      }
    }

    /* 3) Dual-care known MPs */
    if (t.id === 'harborview_i5' && t.metresAtMilepost) {
      if (dest === 'SKAGIT VALLEY HOSPITAL') {
        var sm = t.metresAtMilepost(226);
        if (isFinite(sm)) return Math.max(0, Math.min(t.length - 40, sm));
      }
      if (dest === 'HARBORVIEW MEDICAL CENTER') {
        /* First Hill face near stage end — past exit 164A */
        var hm = t.metresAtMilepost(165.05);
        if (isFinite(hm)) return Math.max(0, Math.min(t.length - 40, hm));
        return Math.max(0, Math.min(t.length - 40, t.length * 0.985));
      }
    }

    if (spec && (spec.stage === t.id ||
                 (STAGES[t.id] && STAGES[t.id].dest === dest))) {
      return Math.max(0, Math.min(t.length - 40, t.length * 0.985));
    }
    if (STAGES[t.id] && STAGES[t.id].dest === dest) {
      return Math.max(0, Math.min(t.length - 40, t.length * 0.985));
    }
    return null;
  }

  /**
   * Metres of the EXIT GORE / landing for `dest` on track `t`.
   * City streets run from here to the campus — not from here as a finish.
   */
  function exitMetres(dest, t) {
    if (!dest || !t) return null;
    if (careCampusMetres(dest, t) == null) return null;
    var spec = global.AidCity && global.AidCity.HOSPITALS[dest];
    if (!spec || !spec.exit) return null;
    var X = spec.exit;
    if (X.mp != null && t.metresAtMilepost) {
      var xm = t.metresAtMilepost(X.mp);
      if (isFinite(xm)) return Math.max(0, Math.min(t.length - 40, xm));
    }
    if (X.frac != null) {
      var xf = +X.frac;
      if (isFinite(xf)) return Math.max(0, Math.min(t.length - 40, t.length * xf));
    }
    /* Fallback: exit.no as WA interstate milepost (gore only — not campus) */
    if (X.no != null && t.metresAtMilepost) {
      var raw = parseFloat(String(X.no).replace(/[A-Za-z]+/g, ''));
      if (isFinite(raw)) {
        var em = t.metresAtMilepost(raw);
        if (isFinite(em)) return Math.max(0, Math.min(t.length - 40, em));
      }
    }
    /* Last resort: approachM before campus */
    var campus = careCampusMetres(dest, t);
    if (campus == null) return null;
    var reach = spec.approachM || 1400;
    return Math.max(0, Math.min(t.length - 40, campus - (G.dir || 1) * reach));
  }

  /** Nearest named care campus on this track within `radiusM`, or null. */
  function careNearMetres(t, atM, radiusM) {
    if (!t) return null;
    var r = radiusM == null ? 900 : radiusM;
    var best = null, bestD = Infinity;
    var pads = HELI_PAD[t.id];
    if (pads) {
      for (var i = 0; i < pads.length; i++) {
        var m = (pads[i].frac !== undefined)
          ? t.length * pads[i].frac
          : (t.metresAtMilepost ? t.metresAtMilepost(pads[i].mp) : NaN);
        if (!isFinite(m)) continue;
        var d = Math.abs(m - atM);
        if (d < r && d < bestD) {
          bestD = d;
          best = { name: pads[i].name, m: m, dist: d };
        }
      }
    }
    /* stage terminus hospital if not already listed */
    var stDest = STAGES[t.id] && STAGES[t.id].dest;
    if (stDest && isCare(stDest)) {
      var tm = careCampusMetres(stDest, t);
      if (tm != null) {
        var d2 = Math.abs(tm - atM);
        if (d2 < r && d2 < bestD) {
          best = { name: stDest, m: tm, dist: d2 };
        }
      }
    }
    return best;
  }

  /**
   * Point G.goal at the care campus for `dest` on the current track.
   * Sets G.needReverse when the campus is behind the rig relative to G.dir.
   */
  function retargetCareGoal(dest) {
    var t = G.track;
    if (!t || !dest) return { ok: false };
    var campus = careCampusMetres(dest, t);
    if (campus == null) {
      console.warn('[CARE] no campus metres for ' + dest + ' on ' + t.id +
                   ' — goal left; exit/finish must not invent one');
      G.needReverse = false;
      return { ok: false, campus: null, reverse: false };
    }
    G.goal = campus;
    G.legLength = Math.abs(G.goal - G.distance);
    var ahead = (G.goal - G.distance) * G.dir;
    /* >200 m behind ⇒ reverse; small overhangs are noise near the ramp */
    if (ahead < -200) {
      G.needReverse = true;
      return { ok: true, campus: campus, reverse: true, ahead: ahead };
    }
    G.needReverse = false;
    try { armCheckpoints(); } catch (e) { /* ok mid-manoeuvre */ }
    return { ok: true, campus: campus, reverse: false, ahead: ahead };
  }

  /** True when a loaded unit is geometrically at its careDest campus. */
  function isAtCorrectCare() {
    if (!G.carrying || !G.careDest || !G.track) return true;
    var campus = careCampusMetres(G.careDest, G.track);
    if (campus == null) return !isCare(G.careDest);
    return Math.abs(G.distance - campus) < 700;
  }

  function intermediateMissionLeg() {
    var M = G.mission, index = G.legIndex | 0;
    return M && M.legs && index + 1 < M.legs.length ? M.legs[index] : null;
  }

  // Access streets belong to a real care stop. Passing a campus during a
  // scripted detour cannot replace the rendezvous with the final bay run.
  // Explicit intermediate hospital visits retain their own approach.
  function careStopDestination() {
    var L = intermediateMissionLeg();
    if (L) {
      if (!L.dest || !isCare(L.dest)) return null;
      var campus = careCampusMetres(L.dest, G.track);
      return campus != null && Math.abs(G.goal - campus) < 700 ? L.dest : null;
    }
    return G.careDest || (G.mission && G.mission.dest);
  }

  /**
   * Arrived at a place of care that is NOT careDest (Harborview while ordered
   * to Kincaid, VGH while ordered to Abbotsford, etc.). Wave through: hospital
   * is full / not your house; keep the patient; reverse and re-aim.
   */
  function bounceWrongCare() {
    if (!G.carrying || !G.careDest || !G.track) return false;
    if (isAtCorrectCare()) return false;

    G.approach = null;
    G.exiting = null;
    G.baying = null;
    G._bayArrived = false;

    var near = careNearMetres(G.track, G.distance, 2500);
    var here = (near && near.name) ||
               (STAGES[G.track.id] && STAGES[G.track.id].dest) ||
               'THIS FACILITY';
    if (here === G.careDest) return false;

    /* clear any exit / last-mile that was arming for the wrong house */
    G.exiting = null;
    G.approach = null;
    G._roadHalf = undefined;

    var ret = retargetCareGoal(G.careDest);
    say(here + ' IS FULL — WAVE THROUGH — ' + G.careDest +
        (ret.reverse ? ' — TURN AROUND' : ''), 4.8);
    G.redispatchVoice = G.redispatchVoice || 'DISPATCH';

    if (ret.reverse || G.needReverse) {
      if (!G.turn) {
        if (!armTurnaround('DIVERT')) G.needReverse = true;
      }
    }

    /* clock: longer remaining haul buys time, same rate as redispatch-worse */
    var D = G.difficulty || DIFFICULTY[1];
    var extra = Math.round(secondsFor(Math.max(800, G.legLength || 0) * 0.30, D));
    if (extra > 0) G.time += extra;

    if (global.AidSfx && !G.attract && global.AidSfx.squelch) {
      global.AidSfx.squelch((G.era && G.era.decade) || 1980, 0.7);
    }
    return true;
  }

  /* ---- REDISPATCH: PATIENT WORSE / BETTER → DIFFERENT HOSPITAL ------------
   *
   * Douglas: dispatcher OR the medics in the back (decade-era allowing, for
   * the communication methods) note the patient worsening or bettering and
   * need a different hospital. Also bed/divert from dispatch alone.
   *
   *   "WRHSERSERPZZP squelch ... Radio saying 'We changed our mind...'"
   *   "or your Paramedics ... INTERCOM that they changed their mind"
   *   "ICD-10 diagnosis Change where the DX code gets more SPECIFIC"
   *   "LESS SERIOUS ones also"
   *   "allow a decent chance if the driver is orthodox ... never-needed"
   *
   * RULES:
   *   1. ONLY WITH A PATIENT ABOARD.
   *   2. ONCE PER LEG.
   *   3. NEVER BACK TO THE SCENE (care only).
   *   4. CLOCK: longer haul buys time; shorter does not claw time back.
   *   5. MID-LEG only, after real time and metres (not a start yank).
   *   6. VOICE IS ERA-GATED — who can speak, and how, depends on the decade.
   */
  /* Dispatch / system reasons (bed, divert) — always radio when the era has one. */
  var REDISPATCH_RADIO = [
    'DISPATCH: DISREGARD LAST. NEW DESTINATION',
    'DISPATCH: THEY ARE ON DIVERT. GO INSTEAD TO',
    'DISPATCH: BED IS GONE. REROUTE TO',
    'DISPATCH: TRAUMA BAY IS FULL. TAKE THEM TO',
    'DISPATCH: CHANGE OF PLAN. RECEIVING IS NOW',
    'DISPATCH: WE CHANGED OUR MIND. MAKE FOR'
  ];
  /* Clinical — patient worse / better. Channel label depends on decade. */
  var REDISPATCH_CREW_WORSE = [
    'HE IS WORSE BACK HERE. WE NEED',
    'THIS IS NOT WHAT WE CALLED IT IN. GO TO',
    'I WANT A SURGEON. TAKE US TO',
    'PRESSURE IS TANKING. MAKE FOR'
  ];
  var REDISPATCH_CREW_BETTER = [
    'SHE IS STABLE NOW. WE CAN MAKE',
    'PRESSURE IS COMING UP. CLOSER IS FINE -',
    'LOOKS LESS THAN WE THOUGHT. TAKE US TO',
    'HE IS HOLDING. WE CAN DIVERT TO'
  ];
  /* Plain-language DX for pre-ICD decades; codes for modern eras. */
  var DX_PROGRESSION = [
    { from: 'R07.9  CHEST PAIN, UNSPECIFIED',
      to: 'I21.09 STEMI, ANTERIOR WALL',
      fromPlain: 'CHEST PAIN', toPlain: 'HEART ATTACK - STEMI', worse: 1 },
    { from: 'R55    SYNCOPE AND COLLAPSE',
      to: 'I63.9  CEREBRAL INFARCTION',
      fromPlain: 'FAINTED / COLLAPSED', toPlain: 'STROKE', worse: 1 },
    { from: 'S06.0  CONCUSSION',
      to: 'S06.5  TRAUMATIC SUBDURAL HAEMORRHAGE',
      fromPlain: 'CONCUSSION', toPlain: 'HEAD BLEED - SUBDURAL', worse: 1 },
    { from: 'R06.02 SHORTNESS OF BREATH',
      to: 'J81.0  ACUTE PULMONARY OEDEMA',
      fromPlain: 'SHORT OF BREATH', toPlain: 'FLUID ON THE LUNGS', worse: 1 },
    { from: 'T14.90 INJURY, UNSPECIFIED',
      to: 'S72.001 FRACTURE OF FEMUR, LEFT',
      fromPlain: 'INJURY - UNSURE', toPlain: 'BROKEN FEMUR', worse: 1 },
    { from: 'R07.9  CHEST PAIN, UNSPECIFIED',
      to: 'R07.89 CHEST WALL PAIN, MUSCULAR',
      fromPlain: 'CHEST PAIN', toPlain: 'MUSCLE WALL PAIN', worse: 0 },
    { from: 'R42    DIZZINESS',
      to: 'H81.13 BENIGN POSITIONAL VERTIGO',
      fromPlain: 'DIZZY', toPlain: 'INNER-EAR VERTIGO', worse: 0 }
  ];

  /** How the crew talk to the cab in this decade. */
  function crewChannel(decade) {
    var d = decade || 1980;
    /* No bulkhead intercom yet — shout through the pass-through / window. */
    if (d < 1970) return { tag: 'CREW', sfx: 'shout', canCrew: true };
    /* Dedicated crew↔cab intercom common on Type II/III boxes. */
    if (d < 2000) return { tag: 'INTERCOM', sfx: 'intercom', canCrew: true };
    /* Headset / multiplex in the cab. */
    return { tag: 'MEDIC', sfx: 'intercom', canCrew: true };
  }

  /** Dispatch radio voice for the decade (always available on a running unit). */
  function radioChannel(decade) {
    var d = decade || 1980;
    if (d < 1960) return { tag: 'RADIO', sfx: 'squelch' };   /* AM / early VHF */
    if (d < 1990) return { tag: 'DISPATCH', sfx: 'squelch' };
    if (d < 2010) return { tag: 'DISPATCH', sfx: 'squelch' };
    return { tag: 'DISPATCH', sfx: 'squelch' };             /* trunked / clean */
  }

  function dxLabels(dx, decade) {
    var modern = (decade || 1980) >= 1980;
    return {
      from: modern ? dx.from : (dx.fromPlain || dx.from),
      to: modern ? dx.to : (dx.toPlain || dx.to),
      worse: dx.worse
    };
  }

  /** Where a re-route sends you. Never the scene; never where you already are.
   * Ladder is corridor-specific so a Peace Arch VIP is not sent to Glacier
   * Fire Hall and a Baker run is not randomly ordered to Abbotsford. */
  function rerouteTarget(current, worse) {
    var corr = CORRIDOR[corridorOf(G.mission)] || CORRIDOR.baker;
    var list = worse ? (corr.up || CORRIDOR.baker.up)
                     : (corr.down || CORRIDOR.baker.down);
    for (var i = 0; i < list.length; i++) {
      if (list[i] !== current && isCare(list[i])) {
        if (((G.seed >>> (i + 3)) & 3) !== 0 || i === list.length - 1) {
          return list[i];
        }
      }
    }
    return current;
  }

  function tryRedispatch() {
    if (G.redispatched) return false;
    if (!G.carrying) return false;                  // nothing to re-route
    if (G.phase !== PHASE.PLAYING) return false;
    var D = G.difficulty || DIFFICULTY[1];
    var p = D.redispatch || 0;
    if (p <= 0) return false;                       // ROOKIE is left alone

    /* mid-leg only — never in the opening stretch. Also require real metres
     * and wall time so a short leg cannot re-route after a few hundred feet. */
    var f = progress();
    if (f < 0.45 || f > 0.75) return false;
    if ((G.elapsed || 0) < 45) return false;
    if (Math.abs(G.distance - (G.startDistance || 0)) < 1200) return false;

    /* one roll, at a fixed point, from the seed -- so it is repeatable and
     * cannot be re-rolled by loitering */
    G.redispatched = true;                          // rolled, win or lose
    var k = api();
    var roll = ((k.ac_mix((G.seed ^ 0x5EED1F) >>> 0) >>> 9) & 0xffff) / 65536;
    if (roll > p) return false;                     // dispatch solved it

    /* pick the story: does the patient get worse, or better? */
    var dxRoll = (k.ac_mix((G.seed ^ 0x0D1A6E05) >>> 0) >>> 7) % DX_PROGRESSION.length;
    var dx = DX_PROGRESSION[dxRoll];
    var decade = (G.era && G.era.decade) || 1980;
    var labels = dxLabels(dx, decade);
    var target = rerouteTarget(G.careDest, dx.worse);
    if (target === G.careDest) return false;

    var fromDest = G.careDest;
    G.careDest = target;
    G.rerouteFrom = fromDest;
    G.rerouteDx = {
      from: labels.from, to: labels.to, worse: dx.worse
    };
    G.dxNow = labels.to;

    /* GEOMETRY FIRST. Retarget goal to the new campus on this centreline.
     * Without this, armExit still used the old goal and painted the NEW
     * hospital's exit number (e.g. 226 KINCAID) on top of Seattle, and the
     * run could still finish at the old house. */
    var ret = retargetCareGoal(target);

    /* THE CLOCK. A longer haul buys time at the same rate every other leg is
     * measured at. A shorter one keeps what it had -- standing down early is
     * a relief and should feel like one. Use post-retarget leg length. */
    var haul = (ret.ok && G.legLength) ? G.legLength : (G.legLength || 0);
    var extra = dx.worse ? Math.round(secondsFor(haul * 0.35, D)) : 0;
    if (extra > 0) G.time += extra;
    /* reverse haul is always longer wall-time even on a "better" clinical */
    if (ret.reverse) {
      var revExtra = Math.round(secondsFor(Math.max(haul, 2000) * 0.20, D));
      if (revExtra > 0) G.time += revExtra;
    }

    /* WHO SPEAKS — era allowing.
     *
     * Clinical change (worse/better) can come from the crew when the decade
     * has a path to the cab: bulkhead shout (pre-1970) → intercom → headset.
     * System / bed / divert news stays on dispatch radio. ~half of clinical
     * rolls use crew when allowed so both voices show up in play. */
    var crewCh = crewChannel(decade);
    var radioCh = radioChannel(decade);
    var voicePick = (k.ac_mix((G.seed ^ 0xC0FFEE) >>> 0) >>> 11) & 1;
    var crewNews = !!(crewCh.canCrew && voicePick === 0);

    var lead;
    if (crewNews) {
      var crewLines = dx.worse ? REDISPATCH_CREW_WORSE : REDISPATCH_CREW_BETTER;
      lead = crewCh.tag + ': ' +
             crewLines[(dxRoll + (G.seed & 3)) % crewLines.length];
    } else {
      lead = REDISPATCH_RADIO[(dxRoll + (G.seed & 7)) % REDISPATCH_RADIO.length];
      if (decade < 1960) lead = lead.replace(/^DISPATCH:/, 'RADIO:');
    }

    if (global.AidSfx && !G.attract) {
      if (!crewNews && global.AidSfx.squelch) {
        global.AidSfx.squelch(decade, 0.7);
      } else if (crewNews && global.AidSfx.menu) {
        /* short cab tone — stand-in for intercom click / bulkhead shout */
        global.AidSfx.menu();
      }
    }

    /* REVERSE WHEN THE NEW HOUSE IS BEHIND YOU.
     * Freeway: arm the over-the-crossroad interchange manoeuvre (exit →
     * bridge → on-ramp the other way). Two-lane: named shoulder turnaround.
     * Same contract as handOff on a divided stage. */
    var reverseTag = '';
    if (ret.reverse) {
      reverseTag = ' — TURN AROUND';
      if (!G.turn) {
        if (!armTurnaround('REDISPATCH')) {
          G.needReverse = true;
          reverseTag = ' — FIND A U-TURN / INTERCHANGE';
        }
      }
    }

    say(lead + ' ' + target + reverseTag, 4.5);
    G.dxToast = 3.5;
    G.redispatchVoice = crewNews ? crewCh.tag : radioCh.tag;
    return true;
  }

  /* ========================================================================
   * THE TURNAROUND — how you get back the other way on a freeway
   * ========================================================================
   *
   * Douglas, more than once and with visible patience:
   *
   *   "we still havent seen that thing i asked for where the player when
   *    requested to go backwards up the other way on I-5 or any other freeway
   *    is to get off the exit ramp and go around the bridge over that same
   *    freeway exit number and get on the onramp to go back up"
   *
   * He is asking for the manoeuvre to be DRIVEN rather than asserted. Up to
   * now the only way this game reversed direction was `G.dir = -G.dir` in
   * handOff() -- one statement, no elapsed time, no ground covered, and on a
   * divided highway it is a physical impossibility: the opposing carriageway
   * is fifteen metres of grass away and there is no gap in between. Flipping
   * the sign teleports the ambulance across the median.
   *
   * So a reversal on a divided stage now costs what it costs in reality:
   *
   *   1. EXIT       you are signed off at a numbered interchange, you take
   *                 the deceleration lane and the off-ramp, and you lose the
   *                 speed the ramp geometry makes you lose.
   *   2. CROSSROAD  you are on the road that crosses the freeway -- over it,
   *                 in the ordinary diamond case -- and you drive across.
   *   3. ON-RAMP    you come back down the opposite on-ramp and merge.
   *
   * Only then does `dir` change, and lateral 0 becomes the centre of what was
   * the far carriageway. The exit NUMBER is announced at every step, because
   * that is what a driver actually navigates by and because the number is a
   * real one -- these come from tools/geo/exits.json, and in Washington an
   * interstate exit number IS its milepost.
   *
   * On an undivided state route the same three beats play out much shorter:
   * there is no ramp and no overpass, so it is a signed turnaround in a
   * pull-out, and it takes about six seconds instead of twenty.
   *
   * ---- WHAT THE PLAYER SEES ----------------------------------------------
   *
   * Douglas again: "you'll have to give the simulated impression that that
   * road that goes over the freeway continues off into the distance even if
   * the player's sole reason for seeing it is just to get back on the freeway
   * on the other ramp."
   *
   * Right, and it is the difference between an interchange and a prop. The
   * renderer reads G.turn and builds the crossroad as a real road running
   * away to the horizon in BOTH directions, with its own centreline, verges
   * and a bridge deck over the freeway. See Renderer.rebuildInterchange.
   */

  /* Interchanges you may turn around at, per stage.
   *
   * Numbers and legends are the real ones from tools/geo/exits.json -- in
   * Washington the exit number is the milepost, which is why an entry needs
   * only the number and the crossroad it carries. BC numbers its exits in
   * kilometres from the start of the highway, and for BC-99 that origin is
   * the border itself. */
  var INTERCHANGES = {
    harborview_i5: [
      [274, 'PEACE PORTAL DR'], [270, 'BIRCH BAY-LYNDEN RD'],
      [266, 'GRANDVIEW RD'], [263, 'PORTAL WAY'], [262, 'MAIN ST / AXTON RD'],
      [260, 'SLATER RD'], [258, 'BAKERVIEW RD'], [256, 'GUIDE MERIDIAN'],
      [255, 'SR-542 / MT BAKER HIGHWAY'], [253, 'LAKEWAY DR'],
      [252, 'SAMISH WAY'], [250, 'OLD FAIRHAVEN PKWY'], [246, 'LAKE SAMISH'],
      [240, 'ALGER'], [236, 'BOW HILL RD'], [232, 'COOK RD'],
      [230, 'SR-20 / BURLINGTON'], [227, 'GEORGE HOPPER RD'],
      [226, 'KINCAID ST / MOUNT VERNON'], [225, 'ANDERSON RD'],
      [221, 'CONWAY'], [215, 'STANWOOD'], [208, 'ARLINGTON'],
      [199, 'MARYSVILLE'], [194, 'EVERETT MALL WAY'], [189, 'LYNNWOOD'],
      [181, 'NE 145TH ST'], [177, 'NE 65TH ST'], [172, 'MERCER ST'],
      [167, 'JAMES ST'], [165, 'DEARBORN ST']
    ],
    i5_north_peacearch: [
      [262, 'MAIN ST / AXTON RD'], [263, 'PORTAL WAY'], [266, 'GRANDVIEW RD'],
      [270, 'BIRCH BAY-LYNDEN RD'], [274, 'PEACE PORTAL DR'],
      [275, 'SR-543 / PACIFIC HIGHWAY']
    ],
    peacearch_vgh: [
      [2, 'BEACH RD'], [10, 'KING GEORGE BLVD'], [20, 'HIGHWAY 91'],
      [22, 'RIVER RD'], [28, 'STEVESTON HWY'], [32, 'WESTMINSTER HWY'],
      [36, 'BRIDGEPORT RD'], [39, 'SW MARINE DR'], [41, 'W 70TH AVE'],
      [43, 'W 41ST AVE'], [46, 'W 16TH AVE']
    ],
    fraser_vgh: [
      [20, 'MT LEHMAN RD'], [40, '264TH ST'], [55, '200TH ST'],
      [70, 'PORT MANN'], [85, 'BRUNETTE AVE'], [95, 'BOUNDARY RD'],
      [105, 'GRANDVIEW HWY']
    ],
    lynden_vgh: [
      [16, 'FRASER HWY'], [42, '200TH ST'], [60, 'HIGHWAY 1'],
      [80, 'PORT MANN'], [96, 'BOUNDARY RD'], [108, 'GRANVILLE ST']
    ]
  };

  /**
   * The nearest interchange ahead of `d`, travelling `dir`.
   * `opts.minM` / `opts.maxM` override the default signing window
   * (700–14000 m). Redispatch reverse uses a lower floor so the offer
   * stays live until the gore, not only while still 700 m out.
   */
  function interchangeAhead(t, d, dir, opts) {
    var list = INTERCHANGES[t.id];
    if (!list) return null;
    var minM = (opts && opts.minM != null) ? opts.minM : 700;
    var maxM = (opts && opts.maxM != null) ? opts.maxM : 14000;
    var best = null, bestGap = Infinity;
    for (var i = 0; i < list.length; i++) {
      var m = t.metresAtMilepost(list[i][0]);
      if (!isFinite(m) || m < 0 || m > t.length) continue;
      /* far enough ahead to be signed and braked for, near enough to be the
       * one a dispatcher would actually name */
      var gap = (m - d) * dir;
      if (gap < minM || gap > maxM) continue;
      if (gap < bestGap) { bestGap = gap; best = { no: list[i][0],
                                                   name: list[i][1], m: m }; }
    }
    return best;
  }

  /* How long each leg of the manoeuvre takes, seconds. A diamond interchange
   * at 60 mph really is about twenty seconds from the gore to the merge. */
  var TURN_LEGS = { exit: 6.5, cross: 8.0, ramp: 6.5 };
  var TURN_LEGS_ROAD = { exit: 2.0, cross: 2.4, ramp: 2.0 };

  /* ---- WHERE YOU CAN ACTUALLY TURN A RIG AROUND --------------------------
   *
   * Douglas: "since the dispatch could change their mind any time we should
   * have turnarounds on the S.R.'s and the lesser canadian roads too ... like
   * being told to turn around at wickersham."
   *
   * On a divided road the answer is an interchange and the game already finds
   * one. On a two-lane it is a SHOULDER TURNAROUND -- the widened gravel or
   * paved bay WSDOT builds where there is room, usually on the inside of a
   * bend or at a wide spot, long enough to swing a long vehicle without
   * blocking the lane. They are not everywhere, and that is the point: being
   * told to turn around means being told to turn around SOMEWHERE.
   *
   * NAMED, REAL PLACES. Wickersham is Douglas's own example and it is on SR-9;
   * the rest are the wide spots and junction aprons a driver on these roads
   * would actually use. Where the game has a surveyed junction or a pull-out
   * already, the turnaround is put there rather than invented alongside it.
   *
   * AND THE AMBULANCE MAY LEGALLY USE IT. Most of these carry a NO U-TURN
   * EXCEPT AUTHORIZED VEHICLES restriction -- and an ambulance on a call IS an
   * authorized vehicle, which is a genuinely nice thing to be able to say in
   * the prompt. */
  var TURNAROUNDS = {
    baker_stjoe: [
      { mp: 56.8, name: 'ARTIST POINT' },
      { mp: 54.1, name: 'PICTURE LAKE' },
      /* 2026-09-18 (Douglas missed Hannegan Pass Road westbound, turned at
       * the highway department, and had nowhere to turn back before the
       * ski area): the real wide spots between MP 46 and 56, from the OSM
       * survey of the corridor (tools/geo/cache/osm_542_upper_turnarounds.json)
       * in the game's own mileposts -- parking lots and side-road mouths
       * within 100 m of the centreline. */
      { mp: 56.06, name: 'ARTIST POINT LOT' },
      { mp: 55.08, name: 'AUSTIN PASS PICNIC AREA' },
      { mp: 54.48, name: 'OVERFLOW LOT' },
      { mp: 53.97, name: 'HEATHER MEADOWS LOT' },
      { mp: 52.9, name: 'SKI AREA LOWER LOT' },
      { mp: 51.97, name: 'WHITE SALMON LODGE RD' },
      { mp: 50.64, name: 'FR 080 PULLOUT' },
      { mp: 49.43, name: 'GRAVEL PULLOUT' },
      { mp: 46.79, name: 'FR 3070 / TWIN LAKES' },
      { mp: 46.57, name: 'SHUKSAN PICNIC AREA' },
      { mp: 46.5, name: 'HANNEGAN PASS RD / SALMON RIDGE' },
      { mp: 46.2, name: 'HIGHWAY DEPT' },
      /* and east of Glacier down to the highway department, same survey
       * (osm_542_glacier_to_46.json): every side-road mouth and lot */
      { mp: 43.9, name: 'GRAVEL PULLOUT' },
      { mp: 41.06, name: 'EXCELSIOR PASS TRAILHEAD' },
      { mp: 39.99, name: 'EXCELSIOR RD / POWERHOUSE' },
      { mp: 38.78, name: 'CHURCH MOUNTAIN RD' },
      { mp: 38.4, name: 'FR 3035' },
      { mp: 37.27, name: 'HORSESHOE BEND ACCESS' },
      { mp: 37.09, name: 'FR 061' },
      { mp: 35.54, name: 'CANYON CREEK RD' },
      { mp: 35.4, name: 'GLACIER EAST LOT' },
      { mp: 40.7, name: 'WELLS CREEK' },
      { mp: 34.82, name: 'SNOWATER' },
      { mp: 34.77, name: 'CHAIR 9' },
      { mp: 34.74, name: 'SNOWLINE' },
      { mp: 34.15, name: 'MT BAKER RIM' },
      { mp: 33.6, name: 'GLACIER' },
      { mp: 31.0, name: 'WARNICK' },
      { mp: 30.50, name: 'GLACIER SPRINGS' },
      { mp: 25.8, name: 'MAPLE FALLS' },
      { mp: 22.91, name: 'KENDALL / 547' },
      { mp: 21.25, name: 'HATCHERY RD' },
      { mp: 14.97, name: "NUGENT'S" },
      { mp: 13.6, name: 'DEMING' },
      { mp: 10.0, name: 'NOOKSACK BR' },
      { mp: 7.1, name: 'ROME' },
      { mp: 3.55, name: 'NOON RD' },
      { mp: 0.9, name: 'HANNEGAN' }
    ],
    nooksack_sr9: [
      { mp: 76.0, name: 'VAN ZANDT' },
      { mp: 70.4, name: 'ACME' },
      { mp: 64.8, name: 'WICKERSHAM' },
      { mp: 59.2, name: 'SOUTH FORK' }
    ],
    skagit_sr20: [
      { mp: 60.2, name: 'SEDRO-WOOLLEY' },
      { mp: 57.4, name: 'SKAGIT FLATS' }
    ],
    lynden_west:   [{ frac: 0.35, name: 'THE FLATS' },
                    { frac: 0.70, name: 'LYNDEN' }],
    polerd_west:   [{ frac: 0.40, name: 'CUSTER' }],
    guide_sr539:   [{ frac: 0.20, name: 'CORDATA' },
                    { frac: 0.50, name: 'DAIRY FLATS' },
                    { frac: 0.75, name: 'LYNDEN' }],
    axton_west:    [{ frac: 0.45, name: 'AXTON' }],
    everson_north: [{ frac: 0.35, name: 'EVERSON' },
                    { frac: 0.72, name: 'NOOKSACK' }],
    sumas_north:   [{ frac: 0.50, name: 'SUMAS PRAIRIE' }],
    /* the Canadian secondaries: BC uses the same idea and calls it a pull-out */
    peacearch_vgh: [{ frac: 0.22, name: 'THE DELTA' }],
    fraser_vgh:    [{ frac: 0.30, name: 'ABBOTSFORD' }],
    lynden_vgh:    [{ frac: 0.30, name: 'LANGLEY' }]
  };

  /** The nearest usable turnaround ahead, or null. */
  function turnaroundAhead(t, fromM, dir) {
    if (STAGES[t.id] && STAGES[t.id].oneWay) return null;
    var list = (TURNAROUNDS[t.id] || []).slice();
    // Calibrated intersection aprons and the represented road ends give
    // short spurs a driven return path too. Previously Hannegan/Church had
    // no named turnout table at all, so every return leg could get stuck.
    if (G.needReverse && !t.divided) {
      var stage = STAGES[t.id];
      (stage && stage.forks || []).forEach(function (f) {
        if (f.junctionNode) list.push({ metres: forkMetres(t, f), name: 'JUNCTION APRON' });
      });
      list.push({ metres: 20, name: 'ROAD-END TURNING APRON' });
      list.push({ metres: t.length - 20, name: 'ROAD-END TURNING APRON' });
    }
    var best = null;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      var m = e.metres != null ? e.metres : (e.frac !== undefined) ? t.length * e.frac
                                     : t.metresAtMilepost(e.mp);
      if (!isFinite(m)) continue;
      var ahead = (m - fromM) * dir;
      /* far enough to be reachable, near enough to be the one you would use */
      if (ahead < (G.needReverse ? 0 : 120) || ahead > 4000) continue;
      if (!best || ahead < best.ahead) {
        best = { m: m, name: e.name, ahead: ahead };
      }
    }
    return best;
  }

  /**
   * What the player is offered for reverse: interchange on a divided road
   * (exit → overpass → opposite on-ramp), shoulder bay on a two-lane.
   * This is the prompt path; armTurnaround still owns execution.
   */
  function reverseOfferAhead(t, fromM, dir) {
    if (!t) return null;
    if (STAGES[t.id] && STAGES[t.id].oneWay) return null;
    if (t.divided) {
      /* needReverse keeps offers live down to the gore (min 40 m) */
      var ic = interchangeAhead(t, fromM, dir,
        G.needReverse ? { minM: 40, maxM: 16000 } : { minM: 200, maxM: 14000 });
      if (!ic) return null;
      var gap = (ic.m - fromM) * dir;
      return {
        m: ic.m,
        name: 'EXIT ' + ic.no + '  ' + ic.name,
        ahead: gap,
        exitNo: ic.no,
        divided: true
      };
    }
    var ta = turnaroundAhead(t, fromM, dir);
    if (!ta) return null;
    ta.divided = false;
    return ta;
  }

  /** Begin the manoeuvre. Returns false if there is nowhere to do it. */
  function armTurnaround(why) {
    var t = G.track;
    if (!t || G.turn) return false;
    if (STAGES[t.id] && STAGES[t.id].oneWay) return false;
    if (G.phase !== PHASE.PLAYING) return false;

    if (t.divided) {
      /* Redispatch / divert reverse: accept a nearer gore so we do not lose
       * the manoeuvre inside the last 700 m of the signing window. */
      var ic = interchangeAhead(t, G.distance, G.dir,
        (why === 'REDISPATCH' || why === 'DIVERT' || G.needReverse)
          ? { minM: 40, maxM: 16000 } : null);
      if (!ic) return false;
      G.turn = {
        leg: -1, t: 0, why: why || 'REVERSE',
        exitNo: ic.no, exitName: ic.name, atM: ic.m,
        cross: 0, lat: 0, legs: TURN_LEGS, divided: true
      };
      say('EXIT ' + ic.no + '  ' + ic.name + ' - TAKE THE RAMP', 4.0);
    } else {
      /* A TWO-LANE ROAD TURNS AROUND AT A REAL PLACE, not at an arbitrary
       * six hundred metres. See TURNAROUNDS above -- these are the wide spots
       * and junction aprons a driver on these roads would actually use, and
       * being sent to a named one is most of what makes it feel like dispatch
       * rather than a game mechanic. */
      var ta = turnaroundAhead(t, G.distance, G.dir);
      if (!ta) return false;
      G.turn = {
        leg: -1, t: 0, why: why || 'REVERSE',
        exitNo: 0, exitName: ta.name,
        atM: ta.m,
        cross: 0, lat: 0, legs: TURN_LEGS_ROAD, divided: false
      };
      say('TURN AROUND AT ' + ta.name, 3.6);
    }
    if (global.AidSfx && !G.attract && global.AidSfx.squelch) {
      global.AidSfx.squelch((G.era && G.era.decade) || 1980, 0.5);
    }
    return true;
  }

  /* One step of the manoeuvre. Returns the input the sim should actually be
   * given -- the whole thing is on rails, exactly as the forks are, because
   * Douglas's standing instruction is that the rig takes the correct ramp for
   * you rather than making you thread it at speed. */
  function stepTurnaround(dt, input) {
    var Tn = G.turn, t = G.track;
    var toGore = (Tn.atM - G.distance) * G.dir;

    /* leg -1: still approaching. Ordinary driving, but the sign is up. */
    if (Tn.leg < 0) {
      if (toGore <= 40) {
        Tn.leg = 0; Tn.t = 0;
        say(Tn.divided ? ('EXIT ' + Tn.exitNo + ' - OFF-RAMP')
                       : 'PULL OFF', 2.4);
      }
      return input;
    }

    Tn.t += dt;
    var L = Tn.legs;
    var out = { throttle: 0, brake: 0, steer: 0,
                upEdge: 0, downEdge: 0, leftEdge: 0, rightEdge: 0,
                confirmEdge: input.confirmEdge, backEdge: 0 };

    if (Tn.leg === 0) {
      /* --- THE OFF-RAMP. Decelerate and swing right off the carriageway.
       * The ramp advisory on a diamond is 25-40 mph and the rig has to be at
       * it by the top, which is the cost of the manoeuvre. */
      var f = Math.min(1, Tn.t / L.exit);
      Tn.lat = f * (Tn.divided ? 42 : 11);
      out.throttle = G.speed > 13 ? 0 : 0.35;
      out.brake = G.speed > 13 ? 0.55 : 0;
      out.steer = 0.35;
      if (f >= 1) {
        Tn.leg = 1; Tn.t = 0;
        say(Tn.divided ? ('OVER THE FREEWAY - ' + Tn.exitName)
                       : 'ROUND SHE GOES', 2.6);
      }
      return out;
    }

    if (Tn.leg === 1) {
      /* --- THE CROSSROAD. Across the overpass. `cross` is metres along the
       * road that bridges the freeway, and the renderer places the rig from
       * it -- the freeway station is HELD, because you are no longer on the
       * freeway. */
      var g2 = Math.min(1, Tn.t / L.cross);
      Tn.cross = g2 * (Tn.divided ? 150 : 26);
      out.throttle = G.speed < 11 ? 0.55 : 0.2;
      if (g2 >= 1) {
        Tn.leg = 2; Tn.t = 0;
        /* ---- THE REVERSAL ITSELF, and this is the only place it happens.
         * By now the rig is physically on the other side of the freeway,
         * which is what earns the sign change. Lateral 0 is the centre of
         * YOUR carriageway by definition, so the far carriageway simply
         * becomes yours and the lateral resets. */
        G.dir = -G.dir;
        G.lateral = 0;
        G.forksTaken = {};
        /* After reverse, if care campus is now ahead, clear the sticky order */
        if (G._legTransfer || (G.mission && G.mission.legs && Tn.why === 'NEXT LEG')) {
          G.needReverse = (G.goal - G.distance) * G.dir < -30;
        } else if (G.careDest) {
          var camp = careCampusMetres(G.careDest, t);
          if (camp != null && (camp - G.distance) * G.dir > 0) {
            G.needReverse = false;
            G.goal = camp;
            G.legLength = Math.abs(G.goal - G.distance);
          }
        } else {
          G.needReverse = false;
        }
        var kk = api();
        if (kk.ac_sim_reset) {
          /* keep the speed; the ramp speed is what you merge at */
          var keep = G.speed;
          kk.ac_sim_reset(keep);
        }
        armCheckpoints();
        try {
          kk.ac_traffic_reset(G.seed, G.eraIndex, G.distance * G.dir,
                              trafficCount());
        } catch (e) { /* traffic is scenery; the turn still completes */ }
        say(Tn.divided
              ? ('ON-RAMP - ' + (G.stage ? travelName(G.stage) : 'THE FREEWAY') +
                 ' THE OTHER WAY')
              : 'BACK ON THE ROAD', 3.0);
      }
      return out;
    }

    /* --- THE ON-RAMP. Accelerate back down to the carriageway and merge. */
    var h = Math.min(1, Tn.t / L.ramp);
    Tn.cross = (1 - h) * (Tn.divided ? 150 : 26);
    Tn.lat = (1 - h) * (Tn.divided ? 42 : 11);
    out.throttle = 1;
    out.steer = -0.30;
    if (h >= 1) {
      G.turn = null;
      G.lateral = 0;
      say('MERGED', 1.8);
      if (global.AidSfx && !G.attract) global.AidSfx.confirm();
    }
    return out;
  }

  /* ========================================================================
   * FLIGHT — the second half of an air transfer, flown rather than watched
   * ========================================================================
   *
   * The kernel has carried a complete rotary-wing model since Douglas asked
   * for "the rudimentary helicopter flying capability": airframe envelopes per
   * era, one-axis cyclic through the hover into rearward flight, collective,
   * pedal authority that falls off with speed, a service ceiling that a 1950s
   * piston genuinely struggles against at Artist Point, and vortex ring state.
   * It is twinned line-for-line in kernel.js and the parity harness checks it.
   *
   * NOTHING HAS EVER CALLED IT. Not one code path entered flight, which is why
   * `air_glacier` ends with the ambulance stopping in a meadow and a cartoon
   * helicopter crossing the score screen. The model was built and the door was
   * never cut.
   *
   * This is the door, and it is behind the switch Douglas asked for:
   *
   *   THE CONTRACT: anything that enters flight MUST check G.airEnabled.
   *
   * That flag defaults false and the selector shows GROUND ONLY, so every zip
   * that leaves this project is still a ground game unless somebody
   * deliberately arms it. With it armed, arriving at the Glacier L.Z. no
   * longer ends the run -- you become the aircrew and fly the patient out.
   *
   * ---- HOW A FREE-FLYING AIRCRAFT LIVES IN A ROAD RENDERER ----------------
   *
   * The world is drawn along a corridor: a station index and a lateral offset.
   * An aircraft is free in the plane and has no station. Rather than build a
   * second renderer, the flight is mapped onto the corridor it is actually
   * flying down -- which for every air transfer in this game is the valley the
   * road is in, because that is where the hospital is and because a helicopter
   * in the Cascades follows the valley for the same reasons the highway does.
   *
   *   heli z  ->  metres along the route
   *   heli x  ->  metres lateral from the centreline
   *   heli alt ->  height above it
   *
   * So the trees, the poles, the bridges and the river all render underneath,
   * and the mapping is honest about what it is: this is a VALLEY flight, not
   * free flight over the San Juans. The kernel's world-space state is
   * untouched and stays available for whatever comes next.
   */
  var HELI_PAD = {
    /* where an aircraft can put down, on the stage's own milepost / fraction */
    baker_stjoe: [
      { mp: 33.28, name: 'GLACIER L.Z.' },
      { mp: STJOE_MP, name: 'PEACEHEALTH ST JOSEPH' }
    ],
    harborview_i5: [
      /* Exit 226 Kincaid — WA interstate MP, not a guessed centreline frac */
      { mp: 226, name: 'SKAGIT VALLEY HOSPITAL' },
      { mp: 164, name: 'HARBORVIEW MEDICAL CENTER' }
    ],
    peacearch_vgh: [
      { frac: 0.46, name: 'PEACE ARCH STAGING' },
      { frac: 0.99, name: 'VANCOUVER GENERAL' }
    ],
    point_roberts_vgh: [
      { frac: 0.04, name: 'POINT ROBERTS L.Z.' },
      { frac: 0.99, name: 'VANCOUVER GENERAL' }
    ],
    /* Squamish General (38140 Behrner Drive) projects onto the centreline at
     * km 56.7; the village patrol handoff is the run's own start. */
    whistler_vgh: [
      { frac: 0.0025, name: 'WHISTLER VILLAGE PATROL' },
      { frac: 0.4565, name: 'SQUAMISH GENERAL' },
      { frac: 0.995, name: 'VANCOUVER GENERAL' }
    ],
    fraser_vgh: [
      { frac: 0.08, name: 'ABBOTSFORD REGIONAL' },
      { frac: 0.99, name: 'VANCOUVER GENERAL' }
    ],
    lynden_vgh: [
      { frac: 0.05, name: 'GUIDE / ST JOE SIDE' },
      { frac: 0.99, name: 'VANCOUVER GENERAL' }
    ],
    skagit_sr20: [
      { frac: 0.05, name: 'SEDRO FIELD' },
      { frac: 0.95, name: 'UNITED GENERAL' }
    ]
  };

  /** Era archetype index for the airframe. Matches ac_heli_set() / AidChoppers. */
  function airframeFor(year, canadian) {
    if (global.AidChoppers && global.AidChoppers.forYear) {
      return global.AidChoppers.forYear(year, !!canadian);
    }
    if (year < 1965) return 0;          // piston
    if (year < 1978) return 1;          // turbine single
    if (year < 1990) return 2;          // twin EMS
    if (year < 2005) return 3;          // modern light twin
    return 3;
  }

  function stageIsCanadian(stageId) {
    return /vgh|fraser|lynden_vgh|peacearch|point_roberts|sumas_abbotsford/
      .test(stageId || '');
  }

  /**
   * Begin the flight leg. Returns false if flight is not armed or there is
   * nowhere to fly to -- in which case the caller finishes on the ground, so
   * a disarmed build behaves exactly as it did before this existed.
   */
  function startFlight(fromM, padName) {
    if (!G.airEnabled) return false;        // THE CONTRACT
    var t = G.track, k = api();
    if (!t || !k.ac_heli_reset) return false;

    var pads = HELI_PAD[t.id];
    if (!pads || !pads.length) return false;
    /* the pad we are flying TO: the last one on the stage that is not the one
     * we are standing on */
    var target = null;
    for (var i = pads.length - 1; i >= 0; i--) {
      var m = (pads[i].frac !== undefined)
        ? t.length * pads[i].frac : t.metresAtMilepost(pads[i].mp);
      if (!isFinite(m)) continue;
      if (Math.abs(m - fromM) < 3000) continue;      // that is where we are
      target = { m: m, name: pads[i].name };
      break;
    }
    if (!target) return false;

    var year = (G.era && G.era.year) || 2020;
    var can = stageIsCanadian(t.id);
    var af = airframeFor(year, can);
    k.ac_heli_set(af);
    /* z is metres along the route, x is lateral, alt is above the road.
     * Heading starts pointed down the valley toward the pad. Lift off a few
     * metres so the first frame is already airborne. */
    var toward = target.m > fromM ? 1 : -1;
    var ground0 = t.roadZ
      ? t.roadZ[Math.max(0, Math.min(t.n - 1, Math.round(fromM / t.step)))]
      : 0;
    k.ac_heli_reset(0, fromM, ground0 + 2.5, 0, toward);

    G.flight = {
      from: fromM, to: target.m, pad: target.name,
      dir: toward, airframe: af, canadian: can,
      t: 0, landed: false, warn: 0, best: Infinity
    };
    G.alt = 2.5;
    G.dir = toward;
    setPhase(PHASE.FLIGHT);
    say('YOU HAVE THE AIRCRAFT - ' + target.name, 3.6);
    if (global.AidSfx && !G.attract) global.AidSfx.setRotor(true, 1, 0.55);
    return true;
  }

  /* One step of flight. Mirrors step() in shape: read the inputs, hand them
   * to the kernel, read the state back, then test the ending conditions. */
  function stepFlight(dt, input) {
    var F = G.flight, k = api(), t = G.track;
    if (!F || !t) return;
    F.t += dt;

    /* Douglas's control mapping, exactly as specified:
     *   UP / DOWN     one continuous cyclic axis, forward through the hover
     *                 into genuine rearward flight. There is no brake.
     *   LEFT / RIGHT  pedal
     *   W / S         collective */
    var cyclic = input.cyclic !== undefined
      ? input.cyclic : (input.throttle - input.brake);
    var collective = input.collective || 0;
    var yaw = input.yaw !== undefined ? input.yaw : input.steer;

    /* the ground beneath: the road's own elevation at the station we are over,
     * which is what keeps the aircraft from flying through the valley floor */
    var z = k.ac_heli_z();
    var stn = Math.max(0, Math.min(t.n - 1, Math.round(z / t.step)));
    var groundAlt = t.roadZ ? t.roadZ[stn] : 0;

    k.ac_heli_step(dt, cyclic, collective, yaw, groundAlt);

    var alt = k.ac_heli_alt();
    var spd = k.ac_heli_speed();
    var climb = k.ac_heli_climb();
    G.alt = alt - groundAlt;
    G.speed = Math.abs(spd);
    G.climb = climb;
    G.heliBank = k.ac_heli_bank();
    G.vrs = k.ac_heli_vrs() > 0.5;

    /* map the aircraft back onto the corridor so the world draws under it */
    G.distance = Math.max(0, Math.min(t.length - 40, k.ac_heli_z()));
    G.lateral = Math.max(-140, Math.min(140, k.ac_heli_x()));
    G.elapsed += dt;

    /* the rotor bed follows the machine rather than sitting at one volume */
    if (global.AidSfx && !G.attract && global.AidSfx.setRotor) {
      var load = Math.min(1, 0.35 + Math.abs(collective) * 0.35 +
                             Math.abs(spd) / 70 * 0.30);
      global.AidSfx.setRotor(true, 1, load);
    }

    /* VORTEX RING STATE. The kernel raises it; this is the warning and the
     * cost. It is the one hazard this control scheme offers that has a real,
     * teachable escape -- fly FORWARD out of it -- so it is called out loudly
     * rather than left as an unexplained sink. */
    if (G.vrs) {
      F.warn += dt;
      if (F.warn > 0.6) {
        F.warn = 0;
        say('SETTLING WITH POWER - FLY FORWARD', 1.8);
      }
      /* the patient feels it, exactly as they feel a hard corner on the road */
      G.patient = Math.max(0, G.patient - dt * 0.045);
    }

    if (!G.freezeClock) G.time -= dt;
    if (G.messageT > 0) G.messageT -= dt;

    /* ---- THE APPROACH AND THE LANDING ---------------------------------
     * A landing is not "arriving at a coordinate". It is arriving there SLOW
     * and DESCENDING GENTLY, which is the whole skill the model teaches and
     * the only thing that distinguishes a landing from an arrival. */
    var toPad = Math.abs(F.to - k.ac_heli_z());
    var lateralOff = Math.abs(k.ac_heli_x());
    F.best = Math.min(F.best, toPad);
    G.toPad = toPad;

    var overPad = toPad < 70 && lateralOff < 55;
    var lowEnough = G.alt < 6.0;
    var gentle = Math.abs(climb) < 2.2 && Math.abs(spd) < 5.0;

    if (overPad && lowEnough) {
      if (gentle) {
        F.landed = true;
        /* A staging landing changes vehicles, not the dispatcher's order.
         * Only a terminal landing becomes the delivered destination. */
        var moreLegs = G.mission && G.mission.legs &&
          (G.legIndex | 0) + 1 < G.mission.legs.length;
        if (!moreLegs) G.careDest = F.pad;
        say('DOWN AT ' + F.pad, 2.6);
        if (global.AidSfx && global.AidSfx.setRotor) {
          global.AidSfx.setRotor(false, 0, 0);
        }
        /* A FLOWN LEG INSIDE A CHAIN HANDS BACK TO THE ROAD (v6.70).
         * The landing is the end of the FLIGHT, not necessarily the end of
         * the run: if the mission has another leg, put the player back in
         * the rig and keep going. advanceMissionLeg() restores PHASE.PLAYING
         * by way of the stage load / leg placement, exactly as it does for a
         * driven leg. Unchained AIR missions have no next leg, so this
         * returns false and the landing finishes the run as it always did. */
        if (advanceMissionLeg()) {
          G.flight = null;
          G.alt = 0;
          setPhase(PHASE.PLAYING);
          return;
        }
        finish(true);
        return;
      }
      /* arriving hot: the aircraft survives, the patient does not enjoy it */
      if (Math.abs(climb) > 3.5) {
        G.patient = Math.max(0, G.patient - 0.06);
        say('HEAVY - EASE IT DOWN', 1.6);
      }
    }

    if (G.time <= 0) { G.time = 0; finish(false); return; }
    if (G.carrying && G.patient <= 0) { finish(false, true); return; }
  }

  /* ========================================================================
   * THE LAST MILE — city street driving into the ambulance entrance
   * ========================================================================
   *
   * Douglas: "the street-driving of the final approaches of the last mile to
   * the hospital need to be genuine city-street-driving for the last bit to
   * the ambulance entrance in the medical facilities" -- and then the
   * correction that made it actionable: "you had partially done it but only
   * for St Joe's."
   *
   * Exactly so. `fetch_bellingham.py` pulled Bellingham's named street network
   * and extended SR-542 to within 22 m of St Joseph's address. Good work, done
   * once. Every other run in the game -- Harborview, Vancouver General, Skagit
   * Valley, United General, Abbotsford -- still finished at a milepost in open
   * ground with a caption over it.
   *
   * This arms an APPROACH over the final stretch of whatever stage the mission
   * ends on, and it changes three things that together are what makes a street
   * feel like a street rather than a road:
   *
   *   1. THE ROAD NARROWS, and the sim is told. A city street is a lane each
   *      way plus a parking lane, not a six-lane carriageway, and
   *      ac_set_roadway() means the rig genuinely feels the kerbs.
   *   2. THE LIMIT DROPS. 25 mph, and the posted-limit readout says so.
   *   3. THE FABRIC APPEARS. Kerbs, footways, signals with era-correct mast
   *      arms or span wires, crosswalks, streetlights, parked cars -- and at
   *      the end the canopy over the ambulance bay. All in city.js.
   *
   * Deliberately general rather than per-hospital. Six bespoke street extracts
   * would be six Overpass pulls, six DEM drapes, six chances of one being
   * subtly wrong -- and it would still leave the seventh hospital undressed
   * the day somebody adds one.
   */
  var APPROACH_LIMIT_MPH = 25;

  /**
   * COWDEN CEMENT MIXERS — corridor spawn boost.
   *
   * Douglas: irritating slow ready-mix trucks, especially turning onto SR-542
   * just west of the bridge west of Nugent's as you climb to Smith Rd, and
   * prominent from there west out to I-5. Home base is on Hannegan between
   * Bakerview and 542 (furniture). Kernel base weight is low; this boosts
   * only on the right road and mileposts.
   *
   *   bridge west of Nugent's ≈ MP 9.74 (Nooksack cantilever)
   *   Smith / Allison         ≈ MP 8.86
   *   I-5 / Bellingham edge   ≈ MP 0.2–2.5
   */
  function updateMixerBoost() {
    var k = api();
    if (!k || !k.ac_traffic_set_mixer_boost) return;
    var boost = 0;
    var t = G.track;
    if (t && t.id === 'baker_stjoe' && t.milepostAt) {
      var mp = t.milepostAt(G.distance);
      if (isFinite(mp) && mp >= 0.15 && mp <= 10.05) {
        /* whole Cowden haul corridor: Nugent's west to I-5 */
        boost = 0.20;
        /* THE CLIMB: just west of the Nugent's bridge → Smith Rd hill */
        if (mp >= 8.70 && mp <= 9.85) boost = 0.48;
        /* Hannegan / Woburn band near the yard (~MP 0.9–1.6) */
        else if (mp >= 0.70 && mp <= 1.70) boost = 0.32;
      }
    } else if (t && t.id === 'smith_rd') {
      /* Smith carries mixers between 542 and the Hannegan area */
      boost = 0.14;
    }
    k.ac_traffic_set_mixer_boost(boost);
  }

  /**
   * Tell the kernel how wide THIS carriageway is. Default AC_ROAD_HALF is
   * 4.6 m (SR-542 class). On I-5 that is throwback two-lane gravel kill.
   *
   * Call every frame while on a divided stage (not during city approach/bay).
   * Always push — do not only-on-change — so startRun / desync cannot leave
   * the sim on the mountain default for even one frame of throttle.
   */
  function syncRoadwayWidth(t, k, mp) {
    if (!t || !k || !k.ac_set_roadway) return;
    /* City last-mile owns width; armApproach / armBay set ~7 m streets. */
    if (G.approach || G.baying) return;

    if (t.divided) {
      var DIVR = global.AidRender && global.AidRender.DIV;
      var lane = (DIVR && DIVR.lane) || 3.66;
      var nl = 3;
      if (DIVR && DIVR.lanesAt) {
        nl = DIVR.lanesAt(t.id, mp);
        /* THE LANE DROP (2026-09-17). Douglas, I-5 northbound from Seattle
         * in the 7.72 EXE: "making me slow down in the middle of the freeway
         * suddenly as if I was going off a 2-lane road onto heavy shoulder
         * resistance". Reproduced at source (_out/repro_i5_northbound.mjs):
         * the LANE_BANDS step 6 -> 5 -> 4 -> 3 -> 2 as the mileposts rise,
         * so NORTHBOUND the carriageway loses a lane in one frame at MP 180,
         * 200, 232 and 258 and a rig in the outer lane is on the shoulder
         * without having moved. Southbound the road only ever widens, which
         * is why no one had felt it. A real lane drop is a taper with a sign
         * a half mile out; here the kernel keeps the WIDER count until the
         * rig is a taper length past the band, and the HUD calls the merge. */
        var taper = t.milepostAt ? (t.mpUnit === 'km' ? 0.6 : 0.4) : 0;
        /* which way the POSTS run as you drive: I-5's count down with the
         * stored track, so northbound (dir -1) they rise */
        var mpStep = taper ? (t.milepostAt(G.distance + (G.dir || 1) * 100) >= mp ? 1 : -1) : 1;
        var behind = taper ? DIVR.lanesAt(t.id, mp - mpStep * taper) : nl;
        var ahead = taper ? DIVR.lanesAt(t.id, mp + mpStep * taper) : nl;
        if (behind > nl) nl = behind;
        if (ahead < nl && G._laneDropSaid !== (t.id + ':' + ahead)) {
          G._laneDropSaid = t.id + ':' + ahead;
          say((nl - ahead > 1 ? 'LANES END' : 'LANE ENDS') + ' - MERGE ' +
              'LEFT' + ' - ' + ahead + ' LANES AHEAD', 3.0);
        }
      }
      if (!(nl >= 2 && nl <= 8)) nl = 3;
      /* Centre of YOUR half → outer edge of outermost travel lane.
       * +0.75 m so the fog line / outer stripe is still "on asphalt", not
       * the first centimetre of gravel drag. */
      var halfW = lane * nl * 0.5 + 0.75;
      /* Floor: never thinner than ~1.5 lanes from centre. Raw 2-lane I-5
       * (nl=2) is only 3.66 m half — WORSE than the 4.6 m default and
       * reintroduces outer-lane kill on Peace Arch. */
      if (halfW < 6.5) halfW = 6.5;
      var shW = 3.6; /* full freeway shoulder, not mountain 2.2 m */
      G._roadHalf = halfW;
      G._roadSh = shW;
      k.ac_set_roadway(halfW, shW);
    } else {
      /* ---- THE FS PINCH ---------------------------------------------------
       *
       * A forest road is not a mountain two-lane everywhere along it. The
       * bypass bench around the Ruth Creek washout is ONE LANE, and the shelf
       * sections have no shoulder at all -- there is nothing beside the
       * travelled way but the drop to the creek.
       *
       * This goes here and nowhere else. The contract established when the
       * freeway width bug was fixed is that syncRoadwayWidth is the only
       * thing in the game that sets the cross-section, and a second caller
       * "just for Hannegan" is exactly how the 4.6 m default got to fight the
       * six-lane freeway for a dozen versions. */
      var hz2 = fsHazardAt(t);
      if (hz2 && hz2.half) {
        if (G._roadHalf !== hz2.half || G._roadSh !== hz2.sh) {
          G._roadHalf = hz2.half;
          G._roadSh = hz2.sh;
        }
        /* re-pushed every frame, for the same reason the freeway is */
        k.ac_set_roadway(hz2.half, hz2.sh);
        return;
      }
      /* Two-lane mountain / county: restore kernel defaults once. */
      if (G._roadHalf !== 0) {
        G._roadHalf = 0;
        G._roadSh = 0;
        k.ac_set_roadway(0, 0);
      }
    }
  }

  /* ---- THE EXIT ------------------------------------------------------------
   *
   * The transition Douglas asked for, and it is deliberately built in the same
   * idiom as the forks and the turnaround because that is the feel he named:
   * a sign, a decision point, and then the rig is taken off the road on rails
   * so the ramp never has to be threaded at speed.
   *
   * WHERE IT IS ARMED. Far enough out that the sign is up before anything
   * happens -- 1,100 m, which at seventy is eleven seconds of warning, the
   * same order as the real advance signing.
   *
   * WHAT IT DOES, per leg:
   *   -1  SIGNED    the exit is announced. Ordinary driving; the player can
   *                 see the gore coming.
   *    0  RAMP      the rig peels onto the ramp and decelerates. `curve` runs
   *                 0 -> 1 and the renderer bends the pavement by it, so a
   *                 loop genuinely wraps and a directional ramp genuinely
   *                 sweeps. This is the "appropriately curved instead of
   *                 straight" part.
   *    1  TERMINAL  the signal or stop at the bottom, held for a beat.
   *    2  done      armApproach() takes over and the city streets begin.
   *
   * `arterial` and `bridge_landing` skip the ramp legs entirely -- there is no
   * ramp on those roads and inventing one would be worse than having none.
   * They still get the deceleration and the announcement, because the
   * TRANSITION is real even where the ramp is not.
   */
  var EXIT_ARM_M = 1100;
  var EXIT_LEGS = { ramp: 7.0, terminal: 2.6 };
  /* ramp advisory speeds, m/s. A loop really is slower than a directional. */
  var RAMP_MPS = { loop_right: 9, diamond_right: 13, directional_left: 16,
                   bridge_landing: 18, arterial: 15 };

  /* ---- THE ON-RAMP ---------------------------------------------------------
   *
   * Douglas: "likewise in reverse when they get on freeways they should go
   * down the on-ramp."
   *
   * The mirror image, and it matters most on the RETURN legs added in v2.75 --
   * a run that starts at a hospital and gets on a freeway northbound should
   * begin on city streets, meter onto the ramp and merge, not simply appear at
   * seventy in lane three.
   *
   * Fires at the START of a leg rather than near the goal, so it is armed by
   * startRun() through `G._wantOnRamp` and runs down as the rig accelerates.
   * The ramp curves the opposite way to the off-ramp it mirrors, and the
   * merge is where the carriageway goes back to full width.
   */
  var ONRAMP_LEGS = { street: 3.0, ramp: 6.0 };

  function armOnRamp() {
    var t = G.track, M = G.mission;
    if (!t || !M || G.onramp || G.exiting) return false;
    if (!global.AidCity) return false;
    if (!t.divided) return false;                 // no ramp onto a two-lane
    /* only a leg that BEGINS at a place of care joins the freeway from a
     * street -- a run already on the freeway is already on it */
    var from = M.isReturn ? (M.dest || '') : '';
    if (!from) return false;
    var spec = global.AidCity.HOSPITALS[from];

    G.onramp = {
      leg: 0, t: 0,
      name: (spec && spec.street) || 'THE ON-RAMP',
      city: (spec && spec.city) || '',
      hand: 1, curve: 0, lat: 34
    };
    /* it starts on the street, so the carriageway starts narrow */
    var k = api();
    if (k.ac_set_roadway) k.ac_set_roadway(7.0, 1.2);
    G._roadHalf = 7.0;
    say('OUT OF ' + G.onramp.city + ' - MAKE FOR THE RAMP', 3.4);
    return true;
  }

  function stepOnRamp(dt, input) {
    var O = G.onramp;
    O.t += dt;
    var out = { throttle: 0.55, brake: 0, steer: 0,
                upEdge: 0, downEdge: 0, leftEdge: 0, rightEdge: 0,
                confirmEdge: input.confirmEdge, backEdge: 0 };

    if (O.leg === 0) {
      /* the city block before the ramp: slow, kerbed, signalled */
      if (O.t >= ONRAMP_LEGS.street) {
        O.leg = 1; O.t = 0;
        say('ON-RAMP - GET UP TO SPEED', 2.6);
      }
      return out;
    }

    /* THE RAMP. Lateral closes from the ramp back to the carriageway and the
     * rig accelerates -- a merge is an acceleration lane, and the whole feel
     * of one is that you are getting up to speed while running out of road. */
    var f = Math.min(1, O.t / ONRAMP_LEGS.ramp);
    O.curve = 1 - f;
    O.lat = 34 * (1 - f);
    out.throttle = 1;
    out.steer = -0.26 * (1 - f);
    if (f >= 1) {
      G.onramp = null;
      G._roadHalf = undefined;                  // the lane bands take over
      say('MERGED - ' + (G.stage ? travelName(G.stage) : 'THE FREEWAY'), 2.2);
      if (global.AidSfx && !G.attract) global.AidSfx.confirm();
    }
    return out;
  }

  function armExit() {
    if (G.stage && G.stage.connector) return false;
    if (G._pendingLeg || G._choiceTransfer) return false;
    var t = G.track, M = G.mission;
    if (!t || !M || G.exiting || G.approach || G.baying) return false;
    if (G.phase !== PHASE.PLAYING) return false;
    if (!global.AidCity) return false;
    /* reverse order: do not paint the NEW hospital's exit on the road you
     * are still fleeing south on — wait until turned around */
    if (G.needReverse || G.turn) return false;

    var dest = careStopDestination();
    if (!dest) return false;
    var spec = global.AidCity.HOSPITALS[dest];
    if (!spec || !spec.exit) return false;

    /* GORE from exitMetres (exit.mp / exit.frac / exit.no) — NOT campus.
     * Campus sits approachM further on so city streets exist to drive. */
    var campus = careCampusMetres(dest, t);
    var gore = exitMetres(dest, t);
    if (campus == null && STAGES[t.id] && STAGES[t.id].dest !== dest) {
      return false; /* never invent an exit for a foreign hospital */
    }
    if (campus != null && (campus - G.distance) * G.dir < 0) return false;
    if (gore == null) {
      /* synthesise gore one approach before campus */
      if (campus == null) return false;
      gore = campus - G.dir * (spec.approachM || 1400);
    }
    var toGore = (gore - G.distance) * G.dir;
    if (toGore > EXIT_ARM_M || toGore < -40) return false;

    var X = spec.exit;
    G.exiting = {
      leg: -1, t: 0, spec: spec, dest: dest,
      form: X.form, hand: X.hand || 1, radiusM: X.radiusM || 0,
      climbM: X.climbM || 0, no: X.no || null, name: X.name || spec.street,
      atM: gore,
      lat: 0, curve: 0, lift: 0
    };
    /* Goal stays at CAMPUS (hospital face), not the gore */
    if (campus != null) {
      G.goal = campus;
      G.legLength = Math.abs(G.goal - G.distance);
    }
    var lead = X.no ? ('EXIT ' + X.no + '  ') : '';
    say(lead + (X.name || spec.street) + ' - ' + (spec.city || ''), 4.0);
    if (global.AidSfx && !G.attract && global.AidSfx.squelch) {
      global.AidSfx.squelch((G.era && G.era.decade) || 1980, 0.45);
    }
    return true;
  }

  /* One step of the exit. Returns the input the sim should actually be given.
   *
   * FREEWAY ramps (directional / diamond / loop): short on-rails peel, then
   * terminal, then FULL manual city streets.
   * ARTERIAL / BRIDGE LANDING: almost no takeover — decel assist only, player
   * keeps the wheel into the named streets. */
  function stepExit(dt, input) {
    var X = G.exiting;
    var toGore = (X.atM - G.distance) * G.dir;
    var ramped = (X.form !== 'arterial' && X.form !== 'bridge_landing');
    var want = RAMP_MPS[X.form] || 14;
    /* arterial / bridge: brief city-limit beat, not a 7s fake ramp */
    var rampDur = ramped ? EXIT_LEGS.ramp : 2.2;
    var termDur = ramped ? EXIT_LEGS.terminal : 1.1;

    if (X.leg < 0) {
      if (toGore <= 30) {
        X.leg = 0; X.t = 0;
        say(ramped ? 'TAKE THE RAMP' : 'CITY LIMITS - STREETS AHEAD', 2.4);
      }
      return input;
    }

    X.t += dt;
    var out = { throttle: 0, brake: 0, steer: 0,
                upEdge: 0, downEdge: 0, leftEdge: 0, rightEdge: 0,
                confirmEdge: input.confirmEdge, backEdge: 0 };

    if (X.leg === 0) {
      var f = Math.min(1, X.t / rampDur);
      if (ramped) {
        var sweep = X.form === 'loop_right' ? 62 : 40;
        X.lat = X.hand * sweep * f;
        X.curve = f;
        X.lift = (X.climbM || 0) * f;
        out.steer = X.hand * 0.42;
        out.brake = G.speed > want ? 0.62 : 0;
        out.throttle = G.speed < want * 0.8 ? 0.4 : 0;
      } else {
        /* arterial / bridge_landing — PLAYER KEEPS CONTROL.
         * Light speed assist only if still at freeway pace; steer free. */
        X.lat = 0; X.curve = 0;
        out.steer = input.steer || 0;
        out.throttle = input.throttle || 0;
        out.brake = input.brake || 0;
        if (G.speed > want * 1.35) out.brake = Math.max(out.brake, 0.35);
        out.upEdge = input.upEdge; out.downEdge = input.downEdge;
        out.leftEdge = input.leftEdge; out.rightEdge = input.rightEdge;
      }
      if (f >= 1) {
        X.leg = 1; X.t = 0;
        say(ramped ? 'RAMP TERMINAL - STOP' : 'INTO THE STREETS', 2.0);
      }
      return out;
    }

    if (X.leg === 1) {
      if (ramped) {
        out.brake = G.speed > 1.5 ? 1.0 : 0;
      } else {
        /* brief hold only if still rolling fast; else open the streets */
        out.steer = input.steer || 0;
        out.throttle = input.throttle || 0;
        out.brake = input.brake || 0;
        if (G.speed > 8) out.brake = Math.max(out.brake, 0.45);
      }
      if (X.t >= termDur || (!ramped && G.speed < 12 && X.t >= 0.4)) {
        X.leg = 2;
        G.exiting = null;
        armApproach(true);
        return { throttle: input.throttle || 0.45, brake: 0,
                 steer: input.steer || 0, upEdge: 0, downEdge: 0,
                 leftEdge: 0, rightEdge: 0, confirmEdge: 0, backEdge: 0 };
      }
      return out;
    }
    return input;
  }

  function armApproach(fromExit) {
    if (G.stage && G.stage.connector) return;
    if (G._pendingLeg || G._choiceTransfer) return;
    var t = G.track, M = G.mission;
    if (!t || !M || G.approach || G.baying) return;
    if (G.phase !== PHASE.PLAYING) return;
    if (!global.AidCity) return;
    if (G.needReverse || G.turn) return;

    var dest = careStopDestination();
    if (!dest) return;
    var spec = global.AidCity.HOSPITALS[dest];
    if (!spec) return;

    /* Freeway hospitals enter only via the exit. Arterial / bridge still
     * prefer fromExit but may arm when already past the gore (rejoin). */
    if (spec.exit && !fromExit) {
      var form = spec.exit.form;
      var soft = (form === 'arterial' || form === 'bridge_landing');
      if (!soft) return;
      /* soft path: only if we are already inside approach reach of campus */
    }

    var campus = careCampusMetres(dest, t);
    var reach = spec.approachM || 1400;
    // A mission goal on another road is not a hospital driveway. In
    // particular, an I-5 endpoint must not become St Joe's ambulance bay.
    if (campus == null) return;
    var toGoal = (campus != null)
      ? (campus - G.distance) * G.dir
      : (G.goal - G.distance) * G.dir;
    if (toGoal > reach + 400 || toGoal < 0) return;
    if (campus != null) {
      G.goal = campus;
      G.legLength = Math.abs(G.goal - G.distance);
    }

    var path = spec.streetPath || null;
    /* NAMES FROM THE SURVEY, NOT THE FRACTION TABLE (2026-09-17). Where the
     * track carries OSM way names, the approach's stations are the actual
     * street changes between here and the campus: the corner is where the
     * name changes, and the HUD says ELLIS STREET when the rig is on Ellis.
     * The authored table is kept as the fallback and for its final BAY row. */
    if (G.track && G.track.streetChanges) {
      var changes = G.track.streetChanges(G.distance, G.goal);
      var span0 = Math.abs(G.goal - G.distance) || 1;
      if (changes.length >= 2) {
        var surveyed = [];
        for (var ci = 0; ci < changes.length; ci++) {
          surveyed.push({ name: String(changes[ci].name).toUpperCase(),
                          at: Math.abs(changes[ci].metres - G.distance) / span0,
                          surveyed: true });
        }
        if (path) {
          for (var pi = 0; pi < path.length; pi++) {
            if (/BAY|ENTRANCE|DOORS/i.test(path[pi].name || '')) surveyed.push(path[pi]);
          }
        }
        surveyed.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
        path = surveyed;
      }
    }
    /* Flavor: metro majors get narrower urban half; district hospitals keep
     * a bit more arterial width. Never freeway 11 m half. */
    var major = spec.campus === 'major';
    /* ---- THE DRIVEWAY ARRIVAL -----------------------------------------
     *
     * United General is not in a town and must not be arrived at like one.
     * See the long note on its entry in city.js: the road stays a highway
     * right up to the turn, and the "approach" is the driveway, not a last
     * mile of streets.
     *
     * So a driveway spec keeps the RURAL TWO-LANE cross-section -- the
     * kernel's own default, which is what the rest of SR-20 is already
     * using -- instead of being squeezed to a 5.2 m city street a
     * kilometre out. Squeezing it was most of why the arrival felt like
     * Vancouver: the kerbs arrive before the buildings do, and the player
     * feels a town that is not there. */
    var driveway = spec.form === 'driveway';
    var halfW = driveway ? 4.6 : (major ? 5.6 : 5.2);
    var shW = driveway ? 2.2 : (major ? 1.35 : 1.15);
    G.approach = {
      spec: spec, dest: dest,
      fromM: G.distance, goalM: G.goal, dir: G.dir,
      halfW: halfW, shW: shW,
      t: 0,
      streetPath: path,
      streetIdx: 0,
      streetName: (path && path[0] && path[0].name) || spec.street || 'CITY STREETS',
      bayM: (spec.bayM != null) ? spec.bayM : (major ? 110 : 85),
      driveway: driveway,
      turnHand: spec.turnHand || 1,
      flavor: driveway ? 'driveway'
        : major
          ? (/SEATTLE/i.test(spec.city || '') ? 'seattle'
             : /VANCOUVER/i.test(spec.city || '') ? 'vancouver' : 'metro')
          : 'district'
    };
    var k = api();
    if (k.ac_set_roadway) k.ac_set_roadway(halfW, shW);
    if (k.ac_traffic_set_divided) k.ac_traffic_set_divided(0);
    G._roadHalf = halfW;
    G._roadSh = shW;
    /* A driveway arrival is announced as what it is: you are still on the
     * highway, and the thing to do is watch for the turn. Saying "INTO
     * SEDRO-WOOLLEY · 25 MPH" here was telling the player they had arrived
     * in a town they had in fact left a mile and a half earlier. */
    if (driveway) {
      say('UNITED GENERAL AHEAD — HOSPITAL DRIVE ON THE ' +
          (G.approach.turnHand > 0 ? 'RIGHT' : 'LEFT'), 3.6);
    } else {
      say('INTO ' + (spec.city || 'TOWN') + ' - ' + G.approach.streetName +
          '  ·  25 MPH', 3.6);
    }
    if (global.AidSfx && !G.attract && global.AidSfx.confirm) {
      global.AidSfx.confirm();
    }
    return true;
  }

  /**
   * Advance named street stations along the approach (HUD + radio).
   * Player still drives — this only names the path.
   * Every frame: re-assert city roadway so freeway width cannot return.
   */
  function stepApproach(dt) {
    var A = G.approach;
    if (!A) return;
    A.t += dt;
    /* Keep kernel on city half — never re-widen to I-5 under our feet. */
    var k = api();
    if (k.ac_set_roadway) {
      k.ac_set_roadway(A.halfW || 5.6, A.shW != null ? A.shW : 1.3);
    }
    if (k.ac_traffic_set_divided) k.ac_traffic_set_divided(0);
    G._roadHalf = A.halfW || 5.6;

    var span = Math.abs((A.goalM - A.fromM)) || 1;
    var prog = Math.min(1, Math.max(0,
      ((G.distance - A.fromM) * A.dir) / span));
    var path = A.streetPath;
    if (path && path.length) {
      var i, best = 0;
      for (i = 0; i < path.length; i++) {
        if (prog + 0.02 >= (path[i].at || 0)) best = i;
      }
      if (best !== A.streetIdx) {
        A.streetIdx = best;
        A.streetName = path[best].name || A.streetName;
        if (path[best].name && path[best].name.indexOf('BAY') < 0) {
          say(path[best].name, 2.0);
        }
      }
    }
    /* THE TURN IS CALLED (2026-09-17): a street corner ahead (track.corners,
     * gathered from the survey) is announced 140 m out with its hand, the
     * way a partner reads the route -- "RIGHT ONTO ELLIS STREET". */
    var corners = (G.track && G.track.corners) || [];
    for (var ci = 0; ci < corners.length; ci++) {
      var cn = corners[ci], ahead = (cn.metres - G.distance) * A.dir;
      if (ahead < 40 || ahead > 140) continue;
      var key = 'corner:' + Math.round(cn.metres);
      if (A.calledCorner === key) continue;
      A.calledCorner = key;
      var hand = (cn.turnRad * A.dir < 0) ? 'RIGHT' : 'LEFT';
      var onto = (A.dir > 0 ? cn.to : cn.from) || 'THE NEXT STREET';
      say(hand + ' ONTO ' + String(onto).toUpperCase() + ' - ' + Math.round(ahead / 10) * 10 + ' M', 2.4);
    }
    /* Soft city drag: if still freeway-paced, bleed speed (not a hard wall). */
    if (G.speed > 16) { /* ~36 mph */
      /* applied next frame via gentle brake bias in step if needed — limit
       * is already 25; this is the feel of blocks and traffic, not a trap */
    }
    /* Last little bit: hand to bay pull-in (on-rails under the canopy). */
    var toCampus = (A.goalM - G.distance) * A.dir;
    var bayM = A.bayM || 100;
    if (toCampus <= bayM && toCampus >= -20 && !G.baying) {
      armBay();
    }
  }

  /**
   * THE BAY — only the last little bit into the ambulance entrance is on rails.
   * Douglas: "manually city-drive all but the last little bit into the entrance"
   */
  var BAY_LEGS = { roll: 3.2, stop: 1.4 };

  function armBay() {
    if (G.baying || !G.approach) return false;
    var A = G.approach;
    G.baying = {
      t: 0, leg: 0,
      dest: A.dest,
      name: (A.spec && A.spec.street) || 'EMERGENCY',
      city: (A.spec && A.spec.city) || '',
      goalM: A.goalM
    };
    G.approach = null; /* streets done — under the canopy now */
    say('EMERGENCY BAY - EASE IN', 2.6);
    if (global.AidSfx && !G.attract && global.AidSfx.squelch) {
      global.AidSfx.squelch((G.era && G.era.decade) || 1980, 0.35);
    }
    return true;
  }

  function stepBay(dt, input) {
    var B = G.baying;
    if (!B) return input;
    B.t += dt;
    var out = { throttle: 0, brake: 0, steer: 0,
                upEdge: 0, downEdge: 0, leftEdge: 0, rightEdge: 0,
                confirmEdge: 0, backEdge: 0 };
    if (B.leg === 0) {
      /* slow roll under the canopy toward the doors */
      var want = 4.5;
      if (G.speed > want) out.brake = 0.55;
      else out.throttle = 0.28;
      /* ease lateral toward apron centre */
      out.steer = (G.lat || 0) * -0.08;
      if (B.t >= BAY_LEGS.roll ||
          Math.abs(G.distance - B.goalM) < 18) {
        B.leg = 1; B.t = 0;
        say('ON THE APRON - STOP', 1.8);
      }
      return out;
    }
    /* hard stop under the fascia */
    out.brake = G.speed > 0.6 ? 1.0 : 0;
    if (B.t >= BAY_LEGS.stop || G.speed < 0.4) {
      G.distance = B.goalM;
      G.baying = null;
      G._bayArrived = true; /* finish branch treats as arrived */
    }
    return out;
  }

  /** The posted limit on the last mile, which is a city limit.
   *
   * EXCEPT ON A DRIVEWAY ARRIVAL. SR-20 past the Sedro strip is a 50-55 mph
   * rural highway and it is posted as one right up to the hospital turn --
   * dropping the player to 25 for four hundred metres of open road was part
   * of what made United General feel like a downtown. The limit applies once
   * the rig is actually in the driveway (`G.baying`), which is correct: a
   * hospital drive really is a walking-pace lot road. */
  function approachLimit() {
    if (G.approach && G.approach.driveway && !G.baying) return null;
    return (G.approach || G.baying) ? APPROACH_LIMIT_MPH : null;
  }

  /* ========================================================================
   * DEER
   * ========================================================================
   *
   * A deer crossing is armed from the seed and the milepost -- see deer.js for
   * where they live and why -- and then it is SIMULATED here, because it can
   * be hit and anything that can be hit belongs in the game logic rather than
   * in the renderer. The renderer reads this state and draws it; it does not
   * decide any of it. Same split as the traffic.
   *
   * The animals walk from one verge to the other, each at its own pace and
   * each starting a moment after the one in front, and then they are gone. If
   * you are level with one when it is on the carriageway, you hit it.
   */
  var DEER_LOOK = 460;         // how far ahead a crossing is armed, metres

  function armDeer() {
    var t = G.track;
    if (!t || !global.AidDeer || G.deer) return;
    if (G.phase !== PHASE.PLAYING) return;
    /* look one bucket ahead along the direction of travel */
    var aheadM = G.distance + G.dir * DEER_LOOK;
    var B = global.AidDeer.BUCKET_M;
    var bucket = Math.floor(aheadM / B);
    if (bucket === G._deerBucket) return;
    G._deerBucket = bucket;

    var atM = bucket * B + B * 0.5;
    var mp = t.milepostAt(atM);
    var X = global.AidDeer.crossingAt(t.id, G.seed, bucket, mp, G.month);
    if (!X) return;

    G.deer = {
      m: atM, t: 0, side: X.side, hit: 0,
      members: X.members.map(function (mem) {
        return {
          kind: mem.kind, size: mem.size,
          family: mem.family || 'cervid', dawdle: mem.dawdle || 0,
          along: mem.along, lead: mem.lead, pace: mem.pace,
          side: mem.side,
          /* lateral, in the TRAVEL frame: starts off one verge, ends off the
           * other. 14 m each way clears the shoulder comfortably. */
          lat: mem.side * 14, gone: 0, struck: 0
        };
      })
    };
    /* how long the slowest member needs to walk 28 m, plus its head start */
    var win = 14;
    for (var wi = 0; wi < G.deer.members.length; wi++) {
      var wm = G.deer.members[wi];
      var need = wm.lead + 28 / Math.max(1.2, wm.pace) +
                 (wm.dawdle ? 1.4 : 0) + 2.5;
      if (need > win) win = need;
    }
    G.deer.window = win;
  }

  function stepDeer(dt) {
    var D = G.deer, t = G.track, k = api();
    if (!D) return;
    D.t += dt;

    var live = 0;
    for (var i = 0; i < D.members.length; i++) {
      var a = D.members[i];
      if (a.gone) continue;
      live++;
      if (D.t < a.lead) continue;
      /* ---- HOW IT CROSSES, and every family does it differently ----------
       *
       *   CERVID  stots -- all four feet at once, which is what an alarmed
       *           blacktail actually does. The renderer reads `bounce`.
       *   BEAR    does not bounce at all. It walks, flat-footed and
       *           unhurried, and the fact that it will not hurry out of your
       *           way is the whole problem with meeting one.
       *   CAT     one long low run and it is gone. No vertical.
       *   CANID   trots -- a small quick rise and fall, nothing like a stot.
       *
       *   AND THE COYOTE STOPS IN THE ROAD. Half of them do. It is the
       *   behaviour that gets them killed and it belongs in the model, not
       *   in a comment: `dawdle` holds one on the centreline for a beat,
       *   looking at you, in the exact place you cannot afford it. */
      var fam = a.family || 'cervid';
      var step = a.pace;
      if (a.dawdle && !a.dawdled && Math.abs(a.lat) < 2.6) {
        a.stall = (a.stall || 0) + dt;
        step = 0;
        if (a.stall > 1.15) { a.dawdled = 1; step = a.pace * 1.4; }
      }
      a.lat -= a.side * step * dt;
      a.bounce = fam === 'bear' ? 0
               : fam === 'cat' ? 0
               : fam === 'canid' ? Math.abs(Math.sin(D.t * 9.6 + i)) * 0.35
               : Math.abs(Math.sin(D.t * 7.4 + i));
      if (a.side > 0 ? a.lat < -14 : a.lat > 14) { a.gone = 1; continue; }

      /* ---- THE COLLISION -------------------------------------------------
       * Level with it along the road, and overlapping it across the road.
       * 2.4 m of combined half-width is a deer plus the width of the rig's
       * front, which is generous to the player without being a free pass. */
      if (a.struck) continue;
      var ds = Math.abs((D.m + a.along) - G.distance);
      if (ds > 5.5) continue;
      /* a bear is half again the width of a deer across the road, and a
       * coyote is narrower -- the box should be the animal's, not a constant */
      var halfW = 2.4 * (fam === 'bear' ? 1.18
                       : fam === 'canid' ? 0.86 : 1.0);
      if (Math.abs(a.lat - G.lateral) > halfW) continue;

      a.struck = 1;
      a.gone = 1;
      D.hit++;
      G.hits++;
      /* ONE definition of what an impact does, shared with the traffic shunt
       * -- see ac_impact in aid_kernel.c. A deer is lighter than a car and
       * goes over the bonnet rather than stopping you, so the severity is
       * scaled by the animal as well as by the speed.
       *
       * WHAT THE ANIMAL WEIGHS IS THE POINT, and it is a fact about the
       * animal rather than a number tuned here -- deer.js declares real
       * masses and impactFactor() turns them into this multiplier, including
       * the extra for a low, dense animal that goes UNDER the front instead
       * of over it. Douglas asked that hitting these things mess the patient
       * up, and that is exactly what ac_impact does: it is the same call the
       * traffic shunt makes, so a bear strike costs patient stability on the
       * same scale a collision does. A black bear at speed is roughly twice
       * a doe; a coyote is a third of one. */
      var af = (global.AidDeer && global.AidDeer.impactFactor)
             ? global.AidDeer.impactFactor(a.kind)
             : (0.45 + a.size * 0.45) / 0.90;
      var sev = Math.min(1, (G.speed / 26) * 0.90 * af);
      if (k.ac_impact) k.ac_impact(sev);
      G.patient = k.ac_get_patient();
      G.speed = k.ac_get_speed();
      /* say what it actually was -- "DEER STRIKE" after hitting a bear is
       * the kind of small lie that makes a whole system read as a reskin */
      var AK = global.AidDeer && global.AidDeer.kindById
             ? global.AidDeer.kindById(a.kind) : null;
      var fam = (AK && AK.family) || 'cervid';
      say(fam === 'bear' ? 'BEAR STRIKE'
        : fam === 'cat' ? ((AK && AK.id === 'cougar')
                            ? 'COUGAR STRIKE' : 'BOBCAT STRIKE')
        : fam === 'canid' ? 'COYOTE STRIKE'
        : 'DEER STRIKE', 1.8);
      if (global.AidSfx && !G.attract) global.AidSfx.crash(sev * 22);
    }

    /* The bunch is done: clear it so the next bucket can arm.
     *
     * The window used to be a flat 14 s, which was right for deer and wrong
     * the moment a bear existed: a sow ambling at 2.2 m/s, starting a second
     * and a half behind her cubs, needs the better part of twenty seconds to
     * clear twenty-eight metres of road. At 14 s she was deleted mid-crossing
     * -- she vanished off the carriageway in front of the player. The window
     * is the slowest thing in the group, not a constant. */
    if (!live || D.t > (D.window || 14)) G.deer = null;
  }

  /* ========================================================================
   * HORROR ROAD BLASTS — cars blow up on ice (scene kaboom reused live)
   * ========================================================================
   *
   * Douglas: on horror missions, cars should sometimes explode when they
   * crash into each other in slippery snow/ice, reusing the at-the-scene
   * explosion (fire cluster, crack/body/debris SFX, whoa, gentle shake).
   *
   * Kernel reports car-on-car shunts via ac_traffic_take_crash; player shunts
   * via take_hit. Chance scales with low grip + snow/ice weather + impact
   * energy. Never in attract. Queues onto G.pendingBlasts for render3d.
   */
  function horrorSlipFactor() {
    var grip = (G.grip != null && isFinite(G.grip)) ? G.grip : 1;
    var slip = 0;
    if (grip < 0.92) slip += (0.92 - grip) * 1.35;
    var wx = G.wx || {};
    var kind = wx.kind || '';
    var inten = wx.intensity || 0;
    if (kind === 'snow' || kind === 'ice') slip += 0.22 + inten * 0.40;
    else if (kind === 'rain' && inten > 0.55) slip += 0.08 + (inten - 0.55) * 0.25;
    if (wx.flood || (kind === 'flood')) slip += 0.12;
    /* black/sheet ice from kernel flags on the call or live assess */
    if (G.iceAt || (G.call && G.call.snow)) slip += 0.18;
    return Math.max(0, Math.min(1.35, slip));
  }

  /* Vehicle kind → spill class. Tanker/hazmat almost always spill; others
   * may dump oil/coolant/freight. Rare explosives/miasmas on a second roll.
   * Kinds match AC_KIND_* (tanker=15, hazmat=16). */
  var K_TANKER = 15, K_HAZMAT = 16, K_SEMI = 6, K_BOX = 5, K_DUMP = 13;

  /* Plausible corridor rares: construction ANFO, farm ammonia / ammonium
   * nitrate, welding acetylene, oilfield H2S, spray truck pesticide, etc. */
  var RARE_SPILLS = [
    'anfo', 'dynamite', 'acetylene', 'ammonium', 'fireworks', 'blackpowder',
    'ammonia', 'h2s', 'pesticide', 'sewage', 'propane', 'udmh'
  ];

  function spillForKind(vKind, h, horror, cargoId) {
    /* Prefer the actual UN-placarded cargo on the truck */
    if (cargoId != null && cargoId >= 0 && global.AidHazmat) {
      return global.AidHazmat.byId(cargoId).spill;
    }
    var r = ((h >>> 11) & 0xffff) / 65536;
    var rareRoll = ((h >>> 19) & 0xffff) / 65536;
    var rareGate = horror ? 0.16 : 0.035;
    if (vKind === K_HAZMAT) rareGate = horror ? 0.28 : 0.07;
    else if (vKind === K_SEMI || vKind === K_TANKER) rareGate = horror ? 0.12 : 0.04;
    else if (vKind === K_BOX || vKind === K_DUMP) rareGate = horror ? 0.10 : 0.03;
    else rareGate = horror ? 0.04 : 0.008;

    if (rareRoll < rareGate) {
      var ri = (h >>> 3) % RARE_SPILLS.length;
      return RARE_SPILLS[ri];
    }

    if (vKind === K_TANKER) {
      return r < 0.68 ? 'gasoline' : (r < 0.88 ? 'diesel' : 'lpg');
    }
    if (vKind === K_HAZMAT) {
      if (r < 0.16) return 'chlorine';
      if (r < 0.30) return 'corrosive';
      if (r < 0.44) return 'toxic';
      if (r < 0.58) return 'oxidizer';
      if (r < 0.72) return 'lpg';
      if (r < 0.86) return 'gasoline';
      return 'freight';
    }
    if (vKind === K_SEMI || vKind === K_BOX || vKind === K_DUMP) {
      if (r < 0.35) return 'freight';
      if (r < 0.55) return 'oil';
      if (r < 0.68) return 'diesel';
      return 'coolant';
    }
    if (r < 0.55) return 'oil';
    if (r < 0.85) return 'coolant';
    return 'gasoline';
  }

  function spillToast(spill, cargoId) {
    if (cargoId != null && cargoId >= 0 && global.AidHazmat) {
      var m = global.AidHazmat.byId(cargoId);
      return 'UN ' + m.un + ' ' + m.name + ' — ' +
        (m.spill === 'ammonia' || m.spill === 'chlorine' || m.spill === 'h2s'
          ? 'HAZMAT RELEASE' : 'HAZMAT INCIDENT');
    }
    var cat = global.AidFlares && global.AidFlares.SPILL_VIS;
    if (!cat && global.AidFlares && global.AidFlares.RoadBlasts)
      cat = global.AidFlares.RoadBlasts.SPILL_VIS;
    if (cat && cat[spill] && cat[spill].toast) return cat[spill].toast;
    return 'HAZMAT SPILL';
  }

  function nearestTrafficKind() {
    return nearestTrafficInfo().kind;
  }

  /** Closest traffic vehicle to (s,lat) or player — includes HAZMAT cargo id. */
  function nearestTrafficInfo(atS, atLat) {
    var k = api();
    var out = { kind: 0, cargoId: -1, slot: -1, spill: null, un: null };
    if (!k.ac_traffic_count) return out;
    var n = k.ac_traffic_count();
    var dir = G.dir || 1;
    var s0 = atS != null ? atS : G.distance;
    var lat0 = atLat != null ? atLat : G.lateral;
    var bestD = 14;
    var live = global.AidRender && global.AidRender.live;
    for (var i = 0; i < n; i++) {
      var ts = k.ac_traffic_s(i);
      /* traffic s is in travel-frame; convert like other traffic queries */
      var ds = Math.abs(ts * dir - s0);
      if (ds > bestD + 2) continue;
      var dl = Math.abs(k.ac_traffic_lat(i) - lat0);
      var d = ds + dl * 0.5;
      if (d < bestD) {
        bestD = d;
        out.kind = k.ac_traffic_kind ? k.ac_traffic_kind(i) : 0;
        out.slot = i;
        if (live && live.carCargo && live.carCargo[i] != null)
          out.cargoId = live.carCargo[i];
        else if (live && live.cars && live.cars[i] && live.cars[i].userData)
          out.cargoId = live.cars[i].userData.hazmatId != null
            ? live.cars[i].userData.hazmatId : -1;
      }
    }
    if (out.cargoId >= 0 && global.AidHazmat) {
      var mat = global.AidHazmat.byId(out.cargoId);
      out.spill = mat.spill;
      out.un = mat.un;
    }
    return out;
  }

  /**
   * Patient condition while driving THROUGH a roadside fireball.
   *
   * Douglas: same class of insult as hard G / cornering load — continuous
   * while the rig is inside the ball (thermal + blast pressure + chassis
   * kick), frailty-scaled via ac_patient_insult. Core of a gasoline boom is
   * worse than a hairpin; the edge is a shove you can survive.
   */
  function applyFireballPatient(dt) {
    if (G.attract || !(dt > 0)) return;
    var live = global.AidRender && global.AidRender.live;
    var rb = live && live.roadBlasts;
    if (!rb) {
      if (G.miasmaFog > 0) G.miasmaFog = Math.max(0, G.miasmaFog - dt * 0.35);
      return;
    }
    var eff = rb.patientEffectAt
      ? rb.patientEffectAt(G.distance, G.lateral)
      : { insult: rb.patientInsultAt
            ? rb.patientInsultAt(G.distance, G.lateral) : 0,
          vision: 0, kind: 'thermal', spill: null };
    var insult = eff.insult || 0;
    /* miasma fog for the driver always; lingers a beat after leaving */
    if (eff.vision > 0.05) {
      G.miasmaFog = Math.max(G.miasmaFog || 0, eff.vision);
      G.miasmaKind = eff.spill || G.miasmaKind;
    } else if (G.miasmaFog > 0) {
      G.miasmaFog = Math.max(0, G.miasmaFog - dt * 0.35);
    }

    if (!(insult > 0.04)) {
      G._inFireball = false;
      if (G.hazmatLabel) {
        G.hazmatLabel.hold = Math.max(0, (G.hazmatLabel.hold || 0) - dt);
        if (G.hazmatLabel.hold <= 0) G.hazmatLabel = null;
      }
      return;
    }
    var k = api();
    /* ---- HUD LABEL while inside a hazmat ball ----------------------------
     * Every spill/fireball gets a text plate. UDMH gets special chrome
     * (chroma cycle + green border) drawn in ui.js. */
    var spillKey = eff.spill || G.miasmaKind || 'gasoline';
    var matName = null, matUn = null, matId = -1;
    if (eff.cargoId >= 0 && global.AidHazmat) {
      var mm0 = global.AidHazmat.byId(eff.cargoId);
      if (mm0) {
        matName = mm0.name;
        matUn = mm0.un;
        matId = mm0.id;
      }
    }
    var toast = null;
    var cat = global.AidFlares && global.AidFlares.SPILL_VIS;
    if (cat && cat[spillKey] && cat[spillKey].toast) toast = cat[spillKey].toast;
    var isUdmh = spillKey === 'udmh' || matId === 24 ||
                 (matName && /UDMH|HYDRAZINE/i.test(matName));
    G.hazmatLabel = {
      title: toast || (isUdmh ? 'UDMH — GREEN ROCKET-FUEL CLOUD' : 'HAZMAT'),
      line2: matUn
        ? ('UN ' + matUn + (matName ? '  ·  ' + matName : ''))
        : (matName || String(spillKey).toUpperCase()),
      kind: eff.kind || 'thermal',
      spill: spillKey,
      special: !!isUdmh,
      patientRate: eff.patientRate || 1,
      scoreBonus: eff.scoreBonus || 1,
      hold: 0.55                            /* linger after exit */
    };

    /* SCORE: driving through fire / miasma pays. Loaded = full bonus;
     * empty car (RESPONSE, no patient) = half. Patient insult stays
     * carry-only. */
    if (!G.attract) {
      var fireScale;
      if (isHorrorRun()) {
        fireScale = horrorBonusScale() * 2.4;
        if (eff.kind === 'blast' || eff.kind === 'shock') fireScale *= 1.35;
        else if (eff.kind === 'miasma') fireScale *= 1.15;
      } else {
        /* ordinary runs: modest pay so empty RESPONSE still gets a taste */
        fireScale = 1.0;
        if (eff.kind === 'blast' || eff.kind === 'shock') fireScale *= 1.2;
        else if (eff.kind === 'miasma') fireScale *= 1.05;
      }
      /* Material score bonus — UDMH tops the ladder (4.5×) */
      var matScore = (eff.scoreBonus != null && isFinite(eff.scoreBonus))
        ? eff.scoreBonus : 1;
      fireScale *= matScore;
      /* EMPTY RIG = half the fireball / miasma bonus */
      if (!G.carrying) fireScale *= 0.5;
      /* continuous while inside the ball */
      G._scoreAcc = (G._scoreAcc || 0) + insult * 55 * fireScale * dt;
      if (!G._inFireball) {
        /* entry lump — bigger for hard detonations / rocket-fuel cloud */
        var entry = 180 * fireScale * Math.min(1.8, 0.5 + insult);
        G._scoreAcc += entry;
        G._fireScoreFlash = 0.7;
        G._lastFirePts = Math.round(entry / 10) * 10;
      }
      G.score = Math.floor(G._scoreAcc / 10) * 10;
    }
    if (!G.carrying) {
      if (!G._inFireball) {
        G._inFireball = true;
        if (isUdmh) say('UDMH CLOUD — HOLD YOUR BREATH', 1.8);
        else if (eff.kind === 'miasma') say('HAZMAT CLOUD', 1.4);
        else say('FIREBALL', 1.2);
      } else {
        G._inFireball = true;
      }
      return;
    }
    /* explosives: one-time shock spike on entry (harder than sustained alone) */
    if (!G._inFireball && (eff.kind === 'blast' || eff.kind === 'shock') &&
        insult > 0.7 && k.ac_impact) {
      k.ac_impact(Math.min(0.55, 0.18 + insult * 0.22));
    }
    if (k.ac_patient_insult) k.ac_patient_insult(insult, dt);
    else if (k.ac_impact) k.ac_impact(Math.min(0.85, insult * dt * 0.45));
    G.patient = k.ac_get_patient();
    if (k.ac_get_strain) G.strain = k.ac_get_strain();
    if (!G._inFireball) {
      G._inFireball = true;
      var msg = 'PATIENT — BLAST WAVE';
      var rate = (eff.patientRate != null) ? eff.patientRate : 1;
      if (eff.kind === 'miasma') {
        /* rate-of-worsening is material-specific — say so on the radio */
        if (isUdmh || rate >= 2.2)
          msg = 'PATIENT — ROCKET-FUEL CLOUD';
        else if (rate >= 1.7) msg = 'PATIENT — DEADLY MIASMA';
        else if (rate >= 1.3) msg = 'PATIENT — TOXIC AIR';
        else if (rate >= 0.9) msg = 'PATIENT — HAZMAT VAPOR';
        else msg = 'PATIENT — FOUL AIR';
        if (matName) msg += ' · ' + matName;
      } else if (eff.kind === 'thermal' && insult > 0.85) {
        msg = 'PATIENT — FIREBALL G-LOAD';
        if (matName) msg += ' · ' + matName;
      } else if (eff.kind === 'blast' && insult > 1.0) {
        msg = 'PATIENT — DETONATION SHOCK';
      } else if (eff.kind === 'shock') {
        msg = 'PATIENT — OVERPRESSURE';
      }
      say(msg, 1.6);
      if (global.AidSfx && global.AidSfx.whoa && insult > 0.7) {
        try { global.AidSfx.whoa(2, 0.08); } catch (e) {}
      }
    }
  }

  /**
   * Roadside fire / spill / rare detonation after a traffic crash.
   * Horror missions: common under ice/snow. Ordinary missions: still possible
   * but rare (and rare materials even rarer).
   */
  function maybeHorrorBlast(ev) {
    if (!ev || G.attract) return;
    var M = G.mission;
    var horror = !!(M && M.horror);
    /* cooldown so one multi-car mess is one event, not five */
    var now = G.elapsed || 0;
    if (G._blastCool && now < G._blastCool) return;

    var slip = horrorSlipFactor();
    var vKind = (ev.kind != null) ? ev.kind : 0;
    var cargoId = (ev.cargoId != null) ? ev.cargoId : -1;
    var isHaz = (vKind === K_TANKER || vKind === K_HAZMAT || cargoId >= 0);
    /* dry ordinary runs: only player shunts or hazmat contact can light */
    if (!horror && slip < 0.08 && !ev.player && !isHaz) return;
    if (horror && slip < 0.12 && !ev.player && !isHaz) return;

    var speed = Math.max(0, ev.speed || 0);
    var sev = Math.min(1.4, speed / 18);
    var hazMul = isHaz ? 2.4 : (vKind === K_SEMI || vKind === K_BOX ? 1.35 : 1);
    var chance = Math.min(0.78,
      ((ev.player ? 0.06 : 0.10) + slip * 0.42) * hazMul) *
      (0.45 + sev * 0.55);
    if (isHaz) chance = Math.max(chance, 0.42 + slip * 0.25);
    if (chance < 0.04) chance = 0.04;
    /* non-horror: much rarer — about 1/8 the horror rate, floor very low */
    if (!horror) {
      chance *= 0.12;
      if (chance < 0.012) chance = 0.012;
      if (chance > 0.14) chance = 0.14;
    }

    var h = api().ac_mix((((G.seed || 1) ^ 0xB1A57) +
      Math.round((ev.s || 0) * 4) + G.hits * 17 + vKind * 31 +
      (cargoId + 1) * 97) >>> 0);
    var roll = ((h >>> 8) & 0xffff) / 65536;
    if (roll > chance) return;

    var spill = spillForKind(vKind, h, horror, cargoId);
    if (!G.pendingBlasts) G.pendingBlasts = [];
    var size = Math.min(1, 0.35 + sev * 0.4 + slip * 0.25 + (isHaz ? 0.22 : 0));
    if (/anfo|dynamite|ammonium|acetylene|blackpowder/.test(spill))
      size = Math.min(1, size + 0.2);
    var pRate = 1, sBonus = 1;
    if (cargoId >= 0 && global.AidHazmat) {
      var hm = global.AidHazmat.byId(cargoId);
      if (hm) {
        if (hm.patientRate != null) pRate = hm.patientRate;
        if (hm.scoreBonus != null) sBonus = hm.scoreBonus;
      }
    } else if (global.AidFlares && global.AidFlares.SPILL_VIS &&
               global.AidFlares.SPILL_VIS[spill] &&
               global.AidFlares.SPILL_VIS[spill].scoreBonus != null) {
      sBonus = global.AidFlares.SPILL_VIS[spill].scoreBonus;
    }
    G.pendingBlasts.push({
      s: ev.s,
      lat: ev.lat != null ? ev.lat : 0,
      size: size,
      spill: spill,
      kind: vKind,
      cargoId: cargoId,
      patientRate: pRate,
      scoreBonus: sBonus
    });
    G._blastCool = now + (isHaz ? 3.4 : (ev.player ? 2.8 : 1.6));
    if (!G.attract) say(spillToast(spill, cargoId), 2.0);
  }

  /* ========================================================================
   * SOMEBODY ELSE'S CALL
   * ========================================================================
   *
   * Douglas: "have events where police are chasing someone for unrelated (to
   * the call) reasons and other aid calls in process with firetrucks. you
   * seemed to partially already have wrecks with flares that werent part of
   * the calls."
   *
   * He is right that the wrecks exist -- flares.js has had scene apparatus
   * since it was written -- and right that the road needs more than that. The
   * point of these is that they are NOT YOURS: you do not stop, you are not
   * dispatched, and the only thing they change is that the road ahead is
   * briefly somebody else's problem.
   *
   * TWO EVENTS, both deterministic on the seed and the milepost exactly as the
   * deer are, so a given run always has the same ones in the same places:
   *
   *   PURSUIT   a patrol car overtaking at a speed nothing else on the road
   *             is doing, with the car it is after ahead of it. It comes up
   *             behind you, goes past, and is gone.
   *   INCIDENT  another agency's aid call already in progress on the verge --
   *             apparatus parked, bar going, flares out, one lane blocked.
   *             You go past it slowly and it has nothing to do with you.
   *
   * POLICE TOP SPEED IS ERA-GATED, because Douglas asked for both halves:
   * "the police cars are capable of going quite fast like 150 mph" and
   * "obviously subject to the top speed of police cars by decade too." A 1955
   * cruiser will not do 150 and a 2020 one will.
   */
  var PURSUIT_MPH = {
    1950: 100, 1960: 122, 1970: 108, 1980: 125,
    1990: 136, 2000: 140, 2010: 150, 2020: 155
  };

  function pursuitTopMps(decade) {
    var d = Math.max(1950, Math.min(2020, Math.round(decade / 10) * 10));
    return (PURSUIT_MPH[d] || 130) * 0.44704;
  }

  var EVENT_BUCKET = 900;          // metres; events are rarer than deer

  /* ---- SR-9 WEIGH-STATION BYPASS STOP ------------------------------------
   *
   * Douglas: like the unrelated police pursuits, but specifically on SR-9 —
   * US police pull over Canadian semis "slightly south of Prairie Rd at that
   * turnoff on the shoulder, for them bypassing weigh stations."
   *
   * Prairie Road is surveyed on the nooksack_sr9 furniture at s≈28484 m
   * (MP 61.70). South of it is further toward Sedro-Woolley on this stage
   * (s increases southbound). Fixed place, not a lottery; era-gated because
   * I-5 commercial scales and the diversion game only read as a pattern once
   * the freeway scale network is in place (~mid-1960s). Light-bar eras still
   * come from AidCars.buildPolice.
   */
  var WEIGH_BYPASS = {
    id: 'prairie_rd_sr9',
    /* stages whose geometry IS the Deming→Sedro SR-9 (borrowers share it) */
    stages: { nooksack_sr9: 1 },
    sM: 28740,              // ~250 m south of Prairie Rd junction
    side: -1,               // same side as the Prairie Road turnoff
    since: 1965,            // I-5 scale network era; not a 1955 story
    conf: 'douglas'
  };

  function onSr9WeighGeometry(t) {
    if (!t) return false;
    if (WEIGH_BYPASS.stages[t.id]) return true;
    if (t.borrowedFrom && WEIGH_BYPASS.stages[t.borrowedFrom]) return true;
    return false;
  }

  function armWeighBypassStop() {
    var t = G.track;
    if (!t || G.event || G._weighBypassDone) return false;
    if (G.phase !== PHASE.PLAYING) return false;
    if (!onSr9WeighGeometry(t)) return false;
    var year = (G.era && (G.era.year || G.era.decade)) || 1990;
    if (year < WEIGH_BYPASS.since) return false;
    /* pin to the surveyed station; skip if this leg never reaches it */
    var atM = WEIGH_BYPASS.sM;
    if (atM < 80 || atM > t.length - 80) return false;
    var to = (atM - G.distance) * G.dir;
    /* arm when the stop is coming up ahead, same window as other events */
    if (to > 950 || to < 180) return false;

    G.event = {
      kind: 'weigh_stop',
      t: 0,
      atM: atM,
      side: WEIGH_BYPASS.side,
      said: 0,
      id: WEIGH_BYPASS.id
    };
    return true;
  }

  function armEvent() {
    var t = G.track;
    if (!t || G.event) return;
    if (G.phase !== PHASE.PLAYING) return;

    /* fixed place first — Prairie Rd is a landmark event, not a random draw */
    if (armWeighBypassStop()) return;

    var aheadM = G.distance + G.dir * 700;
    var b = Math.floor(aheadM / EVENT_BUCKET);
    if (b === G._eventBucket) return;
    G._eventBucket = b;

    var k = api();
    var h = k.ac_mix(((G.seed ^ 0x5A17E1) + b * 2654435761) >>> 0);
    var r = ((h >>> 9) & 0xffff) / 65536;
    /* about one stretch in nine carries something. Often enough that the road
     * feels used; rare enough that it is still an event. */
    if (r > 0.11) return;

    var isPursuit = (((h >>> 3) & 1) === 0);
    var atM = b * EVENT_BUCKET + EVENT_BUCKET * 0.5;

    if (isPursuit) {
      /* ONCOMING PURSUITS, ON TWO-LANE ROADS ONLY (v6.94).
       *
       * Douglas: "add police pursuits -oncoming- on the 2-lane roads."
       *
       * Until now a pursuit could only ever come up BEHIND you and overtake.
       * On a two-lane highway the far more alarming version is the one that
       * comes AT you in the opposing lane -- which is also the realistic one,
       * because a pursuit on SR-542 or SR-9 is running whichever way the car
       * it is chasing went, and that is a coin toss.
       *
       * Restricted to undivided roads on purpose. On a divided freeway the
       * opposing carriageway is across a median and a pursuit over there is
       * not an event you can meet, and putting one in the player's own half
       * facing backwards is exactly the wrong-way car the half-assignment
       * fix above exists to prevent.
       *
       * `dirSign` is +1 with us, -1 against. An oncoming one starts AHEAD and
       * closes at the SUM of the two speeds, so the meeting is quick -- which
       * is the whole character of it. It sits in the opposing lane (+lateral,
       * the two-lane oncoming side) rather than in ours. */
      var divided = !!(G.track && G.track.divided);
      var onc = !divided && (((h >>> 7) & 1) === 0);
      G.event = {
        kind: 'pursuit', t: 0, atM: atM,
        dirSign: onc ? -1 : 1,
        s: onc ? (G.distance + G.dir * 700) : (G.distance - G.dir * 320),
        v: pursuitTopMps((G.era && G.era.decade) || 1990) * (0.62 + r * 2),
        lat: onc ? 3.0 : -3.0, said: 0
      };
    } else {
      G.event = {
        kind: 'incident', t: 0, atM: atM,
        side: ((h >>> 5) & 1) ? 1 : -1, said: 0
      };
    }
  }

  function stepEvent(dt) {
    var E = G.event, t = G.track;
    if (!E || !t) return;
    E.t += dt;

    if (E.kind === 'pursuit') {
      /* runs at its own speed along the route; dirSign -1 is the oncoming
       * one, which closes on us instead of overtaking */
      var ds = (E.dirSign === -1) ? -1 : 1;
      E.s += G.dir * ds * E.v * dt;
      var gap = (E.s - G.distance) * G.dir;
      if (!E.said && gap > -140 && gap < (ds < 0 ? 260 : 60)) {
        E.said = 1;
        /* a different warning, because it is a different problem: you do not
         * hold your lane for an overtake, you get right for a closing one */
        say(ds < 0 ? 'PURSUIT ONCOMING - GET RIGHT'
                   : 'PURSUIT PASSING - HOLD YOUR LANE', 2.6);
        if (global.AidSfx && !G.attract && global.AidSfx.squelch) {
          global.AidSfx.squelch((G.era && G.era.decade) || 1980, 0.55);
        }
      }
      /* gone once it is well clear ahead, or it has dropped a long way back */
      if (gap > 900 || gap < -900 || E.t > 40) G.event = null;
      return;
    }

    if (E.kind === 'weigh_stop') {
      /* static on the shoulder: Canadian semi, US patrol car, not your call */
      var tw = (E.atM - G.distance) * G.dir;
      if (!E.said && tw < 420 && tw > 0) {
        E.said = 1;
        say('CV STOP ON SHOULDER - HOLD YOUR LANE', 2.9);
        if (global.AidSfx && !G.attract && global.AidSfx.squelch) {
          global.AidSfx.squelch((G.era && G.era.decade) || 1980, 0.5);
        }
      }
      if (tw < -260 || E.t > 90) {
        G._weighBypassDone = true;
        G.event = null;
      }
      return;
    }

    /* an incident is static: it is passed rather than followed */
    var to = (E.atM - G.distance) * G.dir;
    if (!E.said && to < 420 && to > 0) {
      E.said = 1;
      say('AID CALL IN PROGRESS - ONE LANE', 2.8);
    }
    if (to < -260 || E.t > 90) G.event = null;
  }

  /**
   * Advance a multi-leg mission to the next leg. Returns true if the run
   * CONTINUES (possibly after an async stage load).
   */
  function advanceMissionLeg() {
    if (G._pendingLeg) return true;
    var M = G.mission;
    if (!M || !M.legs || !M.legs.length) return false;
    var next = (G.legIndex | 0) + 1;
    if (next >= M.legs.length) return false;

    G.priorMetres = (G.priorMetres || 0) + Math.abs(G.distance -
      (G.startDistance != null && isFinite(G.startDistance) ? G.startDistance : G.distance));
    G.legIndex = next;
    G.carrying = true;
    /* A new scripted leg cannot cancel a dispatcher-issued destination. */
    if (!G.careDest) G.careDest = M.dest;
    G.forksTaken = {};
    G.forkPrompt = null;
    G.forkArm = null;
    G.junction = null;

    var L = M.legs[next];
    var spec = activeLegSpec(M, next);
    if (L.radio) say(L.radio, 4.2);
    else if (L.brief) say(L.brief, 3.4);
    else say('NEXT LEG - ' + (L.dest || M.dest), 3.0);

    var curId = G.stage && G.stage.id;
    if (L.stage && L.stage !== curId) {
      // A briefing's origin is not an entrance to another road. Drive the
      // connecting roads and their actual forks before applying that leg.
      G._pendingLeg = L;
      G._legTransfer = { mission: M, legIndex: next, target: L.stage };
      planMissionTransfer();
      return true;
    }

    /* Same pavement: keep the rig where it actually completed the last leg. */
    applyLegOnCurrentTrack(spec || L, true);
    return true;
  }

  function legGoalMetres(L, t) {
    var g = L.toMP != null && isFinite(L.toMP) && t.metresAtMilepost
      ? t.metresAtMilepost(L.toMP) : NaN;
    if (!isFinite(g)) g = t.length * (L.toFrac != null && isFinite(L.toFrac)
      ? L.toFrac : L.dir > 0 ? 0.97 : 0.03);
    return Math.max(0, Math.min(t.length - 40, g));
  }

  function stepConnector() {
    if (!G.stage || !G.stage.connector || G.junction || G.turn || G.phase !== PHASE.PLAYING) return false;
    var fork = G.stage.forks.find(function(f){return !f.fromDir || f.fromDir===G.dir;});
    if (!fork) return false;
    var at = forkMetres(G.track, fork);
    if ((at - G.distance) * G.dir > 35) return false;
    G.junction = { t: 0, dur: 0.3, dir: 0, atM: at,
      target: fork.left, fromStage: G.stage.id, entry: fork.leftEntry,
      careAway: !!G.connectorAway, missionTransfer: !!G._legTransfer, careTransfer: !!G._careTransfer, choiceTransfer: !!G._choiceTransfer,
      label: fork.leftLabel };
    G.forkPrompt = null;
    setPhase(PHASE.JUNCTION);
    return true;
  }

  /* A mission can name a station on an older chord through a modern circle.
   * Put its roadside scene just beyond the circulating pavement. Junction
   * entry pins never use this adjustment; a moving ambulance never respawns. */
  function objectiveStation(t, metres, dir) {
    if (!t || !isFinite(metres) || (STAGES[t.id] && STAGES[t.id].connector)) return metres;
    for (var i=0;i<RAMP_CONNECTIONS.length;i++) {
      var r=RAMP_CONNECTIONS[i];
      if (!r.roundabout || !r.automatic || r.from!==t.id || r.to!==t.id || r.fromDir!==dir) continue;
      if (metres>=Math.min(r.fromM,r.toM) && metres<=Math.max(r.fromM,r.toM)) {
        metres=Math.max(40,Math.min(t.length-40,r.toM+dir*40));
      }
    }
    // Smith's original first samples enter the island. Its mapped approach
    // now joins at the legal road outside the circle, in either direction.
    if (t.id==='smith_rd') {
      var entry=RAMP_CONNECTIONS.find(function(r){return r.id==='smith_542_west_to_smith_rd';});
      if (entry && metres<entry.toM+40) metres=entry.toM+40;
    }
    return metres;
  }

  function normalizeObjective() {
    if (!G.track || !G.stage || G.stage.connector || intermediateMissionLeg() || G._choiceTransfer ||
        G._careTransfer || G._legTransfer || G._pendingLeg) return;
    if (G._objectiveTrack===G.track && G._objectiveValue===G.goal && G._objectiveDir===G.dir) return;
    var old=G.goal;
    G.goal=objectiveStation(G.track,old,G.dir);
    if (G.goal!==old) {
      if (G.sceneM===old) { G.sceneM=G.goal; G.sceneStage=(G.stage&&G.stage.id)||G.sceneStage; }
      G.legLength=Math.abs(G.goal-G.startDistance);
    }
    G._objectiveTrack=G.track;G._objectiveValue=G.goal;G._objectiveDir=G.dir;
  }

  function stepRoundabout(input) {
    if (!G.stage || G.stage.connector || G.junction || G.turn || G.phase !== PHASE.PLAYING) return false;
    // A last-moment explicit exit selection still owns the junction.
    if (input && input.confirmEdge && G.forkArm) return false;
    var forks = G.stage.forks || [], dir = G.dir || 1;
    for (var i=0;i<forks.length;i++) {
      var f=forks[i];
      if (!f.roundabout || !f.automatic || f.fromDir!==dir) continue;
      var remaining=(f.metres-G.distance)*dir;
      if (remaining>1 || remaining < -Math.max(3,(G.speed||0)*.3)) continue;
      var movement=RAMP_CONNECTIONS.find(function(r){return r.id===f.left;});
      var next=G.mission && G.mission.legs && G.mission.legs[(G.legIndex|0)+1];
      if (movement && next && next.stage && next.stage!==G.stage.id &&
          !G._pendingLeg && !G._choiceTransfer && !G.forkArm &&
          G.goal>=Math.min(movement.fromM,movement.toM) &&
          G.goal<=Math.max(movement.fromM,movement.toM)) {
        // A scripted junction is reached at its actual approach. Taking the
        // through lane first would miss the intended exit and force a return.
        advanceMissionLeg();
        if (stepMissionTransfer(input)) return true;
      }
      G._circleResume={stage:G.stage.id,mission:G.mission,goal:G.goal,
        startDistance:G.startDistance,legLength:G.legLength,roaming:G.roaming,
        forksTaken:G.forksTaken,dir:dir};
      G.junction={t:0,dur:.3,dir:0,atM:f.metres,target:f.left,
        fromStage:G.stage.id,entry:f.leftEntry,careAway:false,
        missionTransfer:!!G._legTransfer,careTransfer:!!G._careTransfer,
        choiceTransfer:!!G._choiceTransfer,label:f.leftLabel};
      G.forkPrompt=null;setPhase(PHASE.JUNCTION);return true;
    }
    return false;
  }

  function restoreCircleObjective() {
    var r=G._circleResume;
    if (!r || r.mission!==G.mission) { G._circleResume=null;return false; }
    if (G.stage.connector) { G.roaming=r.roaming;return false; }
    G._circleResume=null;
    if (r.stage!==G.stage.id) return false;
    // A through movement is still the same mission leg. Loading its short
    // pavement must not move a pickup, grant time, or mark a return as done.
    G.goal=intermediateMissionLeg()?r.goal:objectiveStation(G.track,r.goal,r.dir);G.startDistance=r.startDistance;
    G.legLength=G.goal===r.goal?r.legLength:Math.abs(G.goal-G.startDistance);
    G.roaming=r.roaming;G.forksTaken=r.forksTaken||{};
    return true;
  }

  function planMissionTransfer() {
    var route = G._legTransfer, L = G._pendingLeg, t = G.track;
    if (!route || !L || !t || route.mission !== G.mission || route.legIndex !== G.legIndex) return false;
    route.track = t;
    route.exit = stageRouteExit(G.stage.id, t, G.distance, route.target);
    G.startDistance = G.distance;
    G.roaming = false;
    if (!route.exit) {
      say('DISPATCH: ROUTE UNAVAILABLE - HOLD POSITION', 4);
      return false;
    }
    G.goal = route.exit.metres;
    G.legLength = Math.abs(G.goal - G.distance);
    G.time = Math.max(G.time || 0, secondsFor(G.legLength, G.difficulty, missionTimeMul(G.mission)));
    G.needReverse = (G.goal - G.distance) * G.dir < -30 ||
      !!(route.exit.approachDir && route.exit.approachDir !== G.dir);
    if (G.needReverse && !G.turn) armTurnaround('NEXT LEG');
    armCheckpoints();
    return true;
  }

  function stepMissionTransfer(input) {
    if (G._choiceTransfer) return false;
    var route = G._legTransfer;
    if (!route || !G._pendingLeg) return false;
    if (route.mission !== G.mission || route.legIndex !== G.legIndex) {
      G._pendingLeg = null; G._legTransfer = null;
      return false;
    }
    if (route.track !== G.track && !planMissionTransfer()) return false;
    return stepPlannedTransfer(route, input, true);
  }

  function stepPlannedTransfer(route, input, missionTransfer) {
    if (!route.exit || G.turn || G.junction || G.phase !== PHASE.PLAYING) return false;
    var exit = route.exit, ahead = (exit.metres - G.distance) * G.dir;
    if (ahead < -30 || (exit.approachDir && exit.approachDir !== G.dir)) {
      G.needReverse = true;
      armTurnaround(route === G._choiceTransfer ? 'CONNECTING ROAD' : (missionTransfer ? 'NEXT LEG' : 'CARE CONNECTION'));
      return false;
    }
    // Player-armed choices retain priority. Otherwise the assigned connection
    // uses the same on-rails turn as a manually committed OutRun junction.
    if (ahead < -0.01 || ahead > 80 || G.needReverse || G.forkArm ||
        (G.forksTaken && G.forksTaken[exit.forkIndex]) ||
        (input && (input.confirmEdge || input.forkLeft || input.forkRight))) return false;
    var bearing = G.track.bearingAt ? G.track.bearingAt(G.distance, G.dir) : 0;
    var arms = resolveForkSides(exit.fork, bearing);
    var side = arms.left === exit.target ? 'left' : 'right';
    if (arms.left === arms.right) side = arms.leftEntry === exit.fork[exit.side + 'Entry'] ? 'left' : 'right';
    G.junction = { t: 0, dur: 2.2, dir: side === 'left' ? 1 : -1,
      atM: exit.metres, target: exit.target, fromStage: G.stage.id,
      entry: arms[side + 'Entry'] || null, careAway: route === G._choiceTransfer && exit.target === route.target ? !!route.careAway : false,
      missionTransfer: !!missionTransfer, careTransfer: !missionTransfer && route !== G._choiceTransfer,
      choiceTransfer: route === G._choiceTransfer,
      label: arms[side + 'Label'] };
    G.forkPrompt = null;
    setPhase(PHASE.JUNCTION);
    return true;
  }

  // A hospital label on an onward road is an itinerary, never a campus.
  // Reuse the same driven-fork command as scripted legs; retain radio orders.
  function planCareTransfer() {
    var route = G._careTransfer, t = G.track;
    if (!route || !t) return false;
    route.track = t;
    route.exit = careRouteExit(G.stage.id, t, G.distance, G.careDest);
    if (!route.exit) {
      say('DISPATCH: CONNECTING ROUTE UNAVAILABLE - HOLD POSITION', 4);
      return false;
    }
    G.goal = route.exit.metres;
    G.legLength = Math.abs(G.goal - G.distance);
    G.roaming = false;
    G.time = Math.max(G.time || 0, secondsFor(G.legLength, G.difficulty, missionTimeMul(G.mission)));
    G.needReverse = (G.goal - G.distance) * G.dir < -30 ||
      !!(route.exit.approachDir && route.exit.approachDir !== G.dir);
    if (G.needReverse && !G.turn) armTurnaround('CARE CONNECTION');
    armCheckpoints();
    return true;
  }

  function stepCareTransfer(input) {
    if (!G.track || !G.mission || G._choiceTransfer) return false;
    var route = G._careTransfer;
    if (route && (route.mission !== G.mission || route.dest !== G.careDest ||
        route.legIndex !== G.legIndex)) G._careTransfer = route = null;
    if (G._pendingLeg || intermediateMissionLeg() || !G.carrying ||
        !isCare(G.careDest) || activeKind() === 'AIR') {
      G._careTransfer = null;
      return false;
    }
    if (careCampusMetres(G.careDest, G.track) != null) {
      if (route) { G._careTransfer = null; retargetCareGoal(G.careDest); }
      return false;
    }
    if (!route) {
      // Explicit player detours remain free drive, including O's away choice.
      if (G.roaming || G.junction || G.turn || (G.goal - G.distance) * G.dir > 200) return false;
      route = G._careTransfer = {mission:G.mission, dest:G.careDest, legIndex:G.legIndex};
    }
    if (route.track !== G.track && !planCareTransfer()) return false;
    return stepPlannedTransfer(route, input, false);
  }

  function applyCareTransferAfterStageLoad() {
    var route = G._careTransfer;
    if (!route || route.mission !== G.mission || route.dest !== G.careDest) return false;
    if (careCampusMetres(G.careDest, G.track) != null) {
      G._careTransfer = null;
      retargetCareGoal(G.careDest);
      return true;
    }
    planCareTransfer();
    return true; // an unavailable connection must not score a false arrival
  }

  function planChoiceTransfer() {
    var route = G._choiceTransfer, t = G.track;
    if (!route || !t) return false;
    var hosts = {}; hosts[route.target] = 1;
    route.track = t;
    route.exit = physicalRouteExit(G.stage.id, t, G.distance, hosts);
    if (!route.exit) return false;
    G.goal = route.exit.metres;
    G.legLength = Math.abs(G.goal - G.distance);
    G.time = Math.max(G.time || 0, secondsFor(G.legLength, G.difficulty));
    G.needReverse = (G.goal - G.distance) * G.dir < -30 ||
      !!(route.exit.approachDir && route.exit.approachDir !== G.dir);
    if (G.needReverse && !G.turn) armTurnaround('CONNECTING ROAD');
    armCheckpoints();
    return true;
  }

  function beginRoadChoice(target, careAway, selectedEntry) {
    if (!G.track || !STAGES[target] || target === G.stage.id) return false;
    var hosts = {}; hosts[target] = 1;
    if (!physicalRouteExit(G.stage.id, G.track, G.distance, hosts)) return false;
    var resume=G._choiceTransfer && G._choiceTransfer.resume;
    if (!resume) resume={stage:G.stage.id,goal:G.goal,startDistance:G.startDistance,
      legLength:G.legLength,roaming:G.roaming};
    G._careTransfer = null;
    G._choiceTransfer = {target:target, mission:G.mission, careAway:!!careAway,
      resume:resume,
      finalDir:selectedEntry && selectedEntry.forceDir ? selectedEntry.dir : null};
    planChoiceTransfer();
    // A previously passed prompt is eligible again after a driven reversal.
    G.forksTaken = {};
    G.forkPrompt = null; G.forkPromptIdx = -1; G.forkArm = null;
    say('TO ' + STAGES[target].name + ' VIA ' + STAGES[G._choiceTransfer.exit.target].name, 4);
    return true;
  }

  function cancelRoadChoice() {
    var route=G._choiceTransfer;
    if (!route) return false;
    G._choiceTransfer=null;
    var r=route.resume;
    if (r && route.mission===G.mission && r.stage===G.stage.id) {
      G.goal=r.goal;G.startDistance=r.startDistance;G.legLength=r.legLength;G.roaming=r.roaming;
    } else {
      // Already on another road: continue driving here, with the call and
      // dispatcher order intact. An old road's station cannot be reused here.
      G.roaming=true;
      G.goal=G.dir>0?G.track.length-40:40;
      G.legLength=Math.abs(G.goal-G.startDistance);
    }
    if (G.turn && G.turn.why==='CONNECTING ROAD') G.turn=null;
    G.needReverse=!G.roaming && (G.goal-G.distance)*G.dir < -30;
    armCheckpoints();
    return true;
  }

  function stepChoiceTransfer(input) {
    var route = G._choiceTransfer;
    if (!route) return false;
    if (route.mission !== G.mission) { G._choiceTransfer = null; return false; }
    if (route.track !== G.track && !planChoiceTransfer()) return false;
    return stepPlannedTransfer(route, input, false);
  }

  function applyChoiceTransferAfterStageLoad() {
    var route = G._choiceTransfer;
    if (!route || route.mission !== G.mission) return false;
    if (G.stage.id === route.target) { G._choiceTransfer = null; return false; }
    planChoiceTransfer();
    return true;
  }

  function applyLegOnCurrentTrack(L, keepPosition) {
    var t = G.track;
    if (!t || !L) return;
    if (!keepPosition) G.dir = L.dir;
    function endOf(mp, frac, fb) {
      if (mp != null && isFinite(mp) && t.metresAtMilepost) {
        var m = t.metresAtMilepost(mp);
        if (isFinite(m)) return m;
      }
      if (frac != null && isFinite(frac)) return t.length * frac;
      return t.length * fb;
    }
    var d = endOf(L.fromMP, L.fromFrac, L.dir > 0 ? 0.03 : 0.97);
    var g = endOf(L.toMP, L.toFrac, L.dir > 0 ? 0.97 : 0.03);
    d = keepPosition ? G.distance : Math.max(0, Math.min(t.length - 60, d));
    g = Math.max(0, Math.min(t.length - 40, g));
    if (!keepPosition && (g - d) * G.dir < 0) { var tmp = d; d = g; g = tmp; }
    if (!keepPosition) d=objectiveStation(t,d,G.dir);
    if (!intermediateMissionLeg()) g=objectiveStation(t,g,G.dir);
    G.distance = d;
    G.goal = g;
    G.startDistance = d;
    G.legLength = Math.abs(g - d);
    if (keepPosition) {
      G.needReverse = (g - d) * G.dir < -30;
      if (G.needReverse && !G.turn) armTurnaround('NEXT LEG');
    }
    G.time = Math.max(G.time || 0,
      secondsFor(G.legLength, G.difficulty, missionTimeMul(G.mission)));
    if (L.dest) {
      /* intermediate legs keep ultimate careDest; toast shows leg dest */
      G._legDest = L.dest;
    }
    armCheckpoints();
    if (global.AidKernel && global.AidKernel.api &&
        global.AidKernel.api.ac_traffic_reset) {
      global.AidKernel.api.ac_traffic_reset(G.seed, G.eraIndex || 5,
                                            G.distance * G.dir, 22);
    }
  }

  /** Called from main.js after requestStage loads a track for a multi-leg. */
  function applyPendingLegAfterStageLoad(track) {
    var L = G._pendingLeg;
    if (!L || !track || track !== G.track) return false;
    if (L.stage && (!G.stage || L.stage !== G.stage.id)) {
      return G._legTransfer ? planMissionTransfer() : false;
    }
    G._pendingLeg = null;
    G._legTransfer = null;
    var M = G.mission;
    var spec = activeLegSpec(M, G.legIndex | 0) || L;
    /* The junction already placed the rig. A leg's briefing origin must not
     * teleport it a second time or flip its direction on the new pavement. */
    applyLegOnCurrentTrack(spec, true);
    return true;
  }

  function handOff() {
    var M = G.mission;
    if (!M || M.kind !== 'RESPONSE') return false;   // only empty runs turn
    if (G.carrying) return false;                    // already handed off once
    var t = G.track;
    if (!t) return false;

    var k = api();
    /* one in ten, on the seed -- the same call always resolves the same way */
    var roll = (k.ac_mix((G.seed ^ 0x5cef1e5d) >>> 0) >>> 7) % 100;
    if (roll < 10) {
      /* the genuine scene end. Say WHY -- a silent cut to the score screen is
       * the thing Douglas objected to, and an announced outcome is not that. */
      G.sceneEnd = ['PATIENT NOT TRANSPORTED',
                    'CALL CANCELLED ON SCENE',
                    'PATIENT ALREADY TRANSPORTED'][roll % 3];
      say(G.sceneEnd, 2.6);
      return false;
    }

    /* --- the turn ------------------------------------------------------- */
    G.carrying = true;                 // the monitor comes alive

    // A pickup is already visible gameplay. Never swap the scene with the
    // return goal or extend a short trip by moving the ambulance. Preserve a
    // radio reassignment, then use the same physical care routing as transport.
    G.careDest = isCare(G.careDest) ? G.careDest : careDestination(M, G.stage && G.stage.dest);
    G.legIndex = (G.legIndex || 1) + 1;
    G.roaming = false;
    var campus = careCampusMetres(G.careDest,t);
    var careExit = campus == null ? careRouteExit(G.stage.id,t,G.distance,G.careDest) : null;
    G._careTransfer = careExit ? {mission:M,dest:G.careDest,legIndex:G.legIndex,
      track:t,exit:careExit} : null;
    var declared = G.legGoal;
    if (M.fromMP != null && isFinite(M.fromMP)) declared=t.metresAtMilepost(M.fromMP);
    else if (M.fromFrac != null && isFinite(M.fromFrac)) declared=t.length*M.fromFrac;
    G.goal = campus != null ? campus : careExit ? careExit.metres :
      isFinite(declared) ? Math.max(0,Math.min(t.length-40,declared)) :
      (G.dir>0 ? 40 : t.length-40);
    if (!careExit) G.goal=objectiveStation(t,G.goal,(G.goal>=G.distance?1:-1));
    var wantedDir=careExit && careExit.approachDir ? careExit.approachDir :
      (G.goal>=G.distance?1:-1);
    G.needReverse=wantedDir!==G.dir;
    var turned=false;
    if (G.needReverse) {
      if (t.divided) {
        // Keep the current carriageway until the actual interchange turn.
        // No interchange in range is not permission to jump the median.
        turned=armTurnaround('HANDOFF');
      } else {
        // The stopped scene provides the existing two-lane loading turnaround.
        G.dir=wantedDir;G.needReverse=false;
      }
    }

    /* re-arm the clock for the leg AHEAD, or a slow response makes the
     * transport unwinnable through no further fault */
    /* KEEP THE SCORE FROM THE LEG JUST DRIVEN. Douglas: "don't forget to keep
     * their score from the prior legs."
     *
     * The LIVE score already carries -- `_scoreAcc` is only zeroed at run
     * start and handOff() never touches it. But finish() computes the
     * authoritative total from `distance - startDistance`, and startDistance
     * is about to be moved to the scene. Bank the metres already driven so the
     * final figure counts the whole run rather than only the transport half. */
    G.priorMetres = (G.priorMetres || 0) + Math.abs(G.distance - G.startDistance);

    G.legLength = Math.abs(G.goal - G.distance);
    G.startDistance = G.distance;
    G.time = Math.max(G.time, secondsFor(G.legLength, G.difficulty));

    /* Checkpoints, re-armed for the new direction of travel.
     *
     * This is the site that made the fault unavoidable rather than merely
     * possible: a hand-off ALWAYS reverses dir, so every successful RESPONSE
     * run entered its transport half with the cursor pointing the wrong way
     * and collected the whole remaining table on the next frame.
     *
     * Skipped while a turnaround is running: `dir` has not changed yet, so
     * arming here would point the cursor the way we are still driving. The
     * manoeuvre re-arms it at the moment it flips the sign. */
    if (!turned) armCheckpoints();

    G.handedOff = true;
    say('PATIENT ABOARD - ' + G.careDest, 2.4);
    return true;
  }

  function finish(arrived, lost) {
    var k = api();
    G.arrived = arrived;
    G.lostPatient = !!lost;
    G.progress = progress();
    var frac = arrived ? 1 : 0;
    /* The kernel owns the authoritative total, but it must never come in
     * BELOW the running tally the player has been watching climb -- a score
     * that goes backwards at the finish line reads as a bug even when the
     * arithmetic is right. */
    G.score = Math.max(G.score,
                       k.ac_score(G.time, G.patient,
                                  Math.abs(G.distance - G.startDistance) +
                                    (G.priorMetres || 0),
                                  G.checkpointsHit));
    G.rank = k.ac_rank(G.time, G.patient, frac);
    G.finalMs = Math.round(G.elapsed * 1000);
    /* THE BIRD CONTINUES (v6.66, roadmap bling). A run that ends in a
     * helicopter hand-off does not end the helicopter's story: while the
     * player reads the score and enters initials, the bird lifts out of
     * the L.Z. and flies the corridor to ITS destination at speed. Set
     * here, drawn by render3d.rebuildHeliOff, cleared on phase change.
     * Two ways a run earns it: an AIR mission that finished on the ground
     * (flight disarmed -- the crew you met takes the patient), or a flown
     * leg that put down at an L.Z. pad rather than a hospital. */
    /* activeKind() rather than G.mission.kind (v6.70): on a mixed chain the
     * bird's story is already told if the FINAL leg was driven — the coda
     * belongs to a run that ENDED in a hand-off, not to one that merely
     * contained a flight somewhere in the middle. */
    var wasAir = arrived && activeKind() === 'AIR';
    var flewToLZ = arrived && G.flight && G.flight.landed &&
                   / L\.Z\.| STAGING/.test(G.flight.pad || '');
    if (wasAir || flewToLZ) {
      G.heliOff = {
        t: 0,
        fromM: G.distance,
        dir: (G.dir || 1),
        year: (G.era && G.era.year) || 1990,
        canadian: /vgh|fraser|peacearch|point_roberts|sumas/
          .test((G.stage && G.stage.id) || '')
      };
    } else {
      G.heliOff = null;
    }
    setPhase(arrived ? PHASE.ARRIVED : PHASE.GAMEOVER);
  }

  /* ========================================================================
   * SIDE ROADS — intentional diversions only (v5.11)
   * ========================================================================
   *
   * Douglas wanted non-stage roads drivable if you are deliberately silly,
   * with dispatch getting mad. That shipped in v5.06 but used forkLeft/Right
   * which ARE THE STEER KEY EDGES (A/D/arrows). So every lane-change tap near
   * a named crossroad was a "fork choice", and 140 m later dispatch ended the
   * run. On NORMAL+ that felt like "dispatch is yanking me off the mission
   * the moment I start." v5.01 had none of this — free to drive.
   *
   * Rules now:
   *   1. NEVER commit a side road with steer edges. SPACE/confirm only.
   *   2. Drive past = stay. No accidental take.
   *   3. U-turn (or confirm again) returns you to the highway on the call.
   *   4. Dispatch slowly gets angry that you are not on the shortest route;
   *      patience is difficulty-scaled. Forced hand-off only on ARCADE —
   *      and even ARCADE is not the old 140 m yank: full ladder + floors.
   */
  var SIDE_ROAD_OFFER_M = 220;     /* how far out the choice is offered */
  var SIDE_ROAD_PEEL_S = 1.6;      /* rails onto the spur */
  /* Absolute floors so no difficulty can recreate "pulled before I went
   * anywhere." The old bug was ~140 m; these sit well above that. */
  var OFF_MISSION_ABORT_FLOOR_M = 700;
  var OFF_MISSION_ABORT_FLOOR_S = 28;   /* free-drive seconds after the peel */
  var OFF_MISSION_DEFAULT = {
    mild: 220, firm: 480, angry: 850, softRejoin: 1200, abort: 0
  };
  var OFF_MISSION_RADIO = [
    'DISPATCH - CONFIRM YOU ARE STILL EN ROUTE',
    'DISPATCH - THAT IS NOT THE SHORTEST ROUTE',
    'DISPATCH - WHERE ARE YOU GOING - TURN AROUND (U)',
    'HAND-OFF - TOO FAR OFF THE CALL.'
  ];
  /* Same ladder, sympathetic voice — horror path-blocks, not joyrides. */
  var OFF_MISSION_RADIO_SOFT = [
    'DISPATCH - COPY - CONDITIONS ARE A MESS OUT THERE',
    'DISPATCH - WE KNOW YOU ARE MOVING WHEN YOU CAN',
    'DISPATCH - WHEN YOU CAN TURN AROUND (U) - NO RUSH ON OUR END',
    'HAND-OFF - TOO FAR OFF THE CALL.'
  ];

  function offMissionPlan() {
    var D = G.difficulty || DIFFICULTY[1];
    var plan = D.offMission || OFF_MISSION_DEFAULT;
    /* Horror: stretch every beat so anger does not climb while you crawl. */
    var sym = dispatchSympathy();
    if (sym < 0.15) return plan;
    var fuse = 1 + sym * 2.0;
    var out = {};
    for (var k in plan) {
      if (!Object.prototype.hasOwnProperty.call(plan, k)) continue;
      var v = plan[k];
      out[k] = (typeof v === 'number' && v > 0) ? Math.round(v * fuse) : v;
    }
    return out;
  }

  /** Place the rig on the spur using the same frame rebuildSideRoads uses. */
  function applySideRoadPose(S) {
    if (!S) return;
    var cr = Math.cos(S.brg), sr = Math.sin(S.brg);
    var mouth = (S.clear || 8.2) + 0.6;
    G.distance = S.s0 + S.dist * cr;
    G.lateral = S.side * mouth + S.dist * sr;
  }

  /** Snap back onto the mission road at the junction that diverted us. */
  function rejoinFromSideRoad(S) {
    if (!S) return;
    G.distance = S.s0;
    G.lateral = 0;
    G.sideRoad = null;
    G.sideRoadOffer = null;
    if (G.forkPrompt && G.forkPrompt._side) G.forkPrompt = null;
    say('BACK ON THE CALL', 2.2);
    if (global.AidSfx && !G.attract && global.AidSfx.menu) {
      global.AidSfx.menu();
    }
  }

  /* OFF by default — restores v5.01 freedom to drive. The diversion feature
   * (even with SPACE-only commit) still fought the player: residual confirm
   * edges from scramble/menu, gamepad A held through GO, and crossroads
   * within the first hundred metres of several stages. Re-enable only when
   * the commit path is proven clean in playtest. */
  var SIDE_ROADS_ENABLED = false;

  /* ========================================================================
   * HANGING 4-WAY STOP — Everson-Goshen × E. Smith class
   * ========================================================================
   *
   * Douglas: the annoying hanging stoplight with 4-way stops. Ambulance must
   * actually wait; other cars come up, stop, take their turn.
   *
   * Mechanism (no kernel change):
   *   1. Zones listed by stage + track fraction.
   *   2. Player: forced brake to a stop, hold 2.8–4.5 s, then clear when the
   *      box is free of stop-queue cars.
   *   3. Local AI cars (G.stopCars) approach on four legs, stop at the bar,
   *      wait, proceed — drawn by render3d, not kernel traffic.
   */
  var STOP_ZONES = [
    {
      id: 'smith_everson_goshen',
      stage: 'smith_rd',
      f: 0.30,
      name: 'EVERSON-GOSHEN',
      holdMin: 2.8,
      holdMax: 4.6,
      armM: 55,
      stopM: 7.5
    }
  ];

  function stopZoneOnStage() {
    var sid = G.stage && G.stage.id;
    var t = G.track;
    if (!sid || !t || !t.lengthM) return null;
    for (var i = 0; i < STOP_ZONES.length; i++) {
      var Z = STOP_ZONES[i];
      if (Z.stage !== sid) continue;
      var s = (Z.s != null) ? Z.s : (Z.f * t.lengthM);
      return {
        id: Z.id, name: Z.name, s: s,
        holdMin: Z.holdMin, holdMax: Z.holdMax,
        armM: Z.armM || 55, stopM: Z.stopM || 7.5
      };
    }
    return null;
  }

  /** True if a queued car still occupies the junction box. */
  function stopBoxBusy() {
    var cars = G.stopCars || [];
    for (var i = 0; i < cars.length; i++) {
      var C = cars[i];
      if (C.phase === 'go' && C.progress < 0.55) return true;
      if (C.phase === 'hold' && C.waitLeft < 0.4) return true;
    }
    return false;
  }

  function spawnStopCar(z, now) {
    if (!G.stopCars) G.stopCars = [];
    if (G.stopCars.length >= 5) return;
    /* 0,1 = along track (±); 2,3 = cross (±lat) */
    var leg = (Math.floor((now * 7 + (G.seed || 1)) % 4) + G.stopCars.length) % 4;
    var kind = ((G.seed || 1) + G.stopCars.length * 3) % 5; /* car families */
    var dist0 = 38 + ((G.seed + G.stopCars.length * 17) % 55);
    G.stopCars.push({
      leg: leg,
      kind: kind,
      dist: dist0,           /* m from stop line (approach) */
      phase: 'approach',     /* approach | hold | go | done */
      waitLeft: 0,
      progress: 0,           /* 0..1 through the box when going */
      speed: 9 + (kind % 3) * 2,
      t: 0
    });
  }

  function stepStopCars(dt, z) {
    if (!G.stopCars) G.stopCars = [];
    G._stopSpawnT = (G._stopSpawnT || 0) + dt;
    /* occasional arrivals — not a traffic jam, but never empty forever */
    if (G._stopSpawnT > 3.2 + (G.stopCars.length * 1.4)) {
      G._stopSpawnT = 0;
      if (G.stopCars.length < 4 && Math.random() < 0.72) spawnStopCar(z, G.elapsed || 0);
    }
    var next = [];
    for (var i = 0; i < G.stopCars.length; i++) {
      var C = G.stopCars[i];
      C.t += dt;
      if (C.phase === 'approach') {
        C.dist -= C.speed * dt;
        if (C.dist <= 0) {
          C.dist = 0;
          C.phase = 'hold';
          /* local pickup waits 1.2–3.5 s — the annoyance */
          C.waitLeft = 1.2 + ((i * 0.7 + (G.seed & 7) * 0.15) % 2.3);
        }
      } else if (C.phase === 'hold') {
        C.waitLeft -= dt;
        /* only one car claims the box at a time */
        if (C.waitLeft <= 0 && !stopBoxBusy()) {
          C.phase = 'go';
          C.progress = 0;
        }
      } else if (C.phase === 'go') {
        C.progress += dt * 0.55;     /* ~1.8 s through the cross */
        if (C.progress >= 1) C.phase = 'done';
      }
      if (C.phase !== 'done') next.push(C);
    }
    G.stopCars = next;
  }

  /**
   * Player stop discipline + local traffic at hanging 4-ways.
   * Must come to a stop under the hanging red; then SPACE (confirm) = PROCEED.
   * Returns (possibly overridden) input.
   */
  function stepStopZone(dt, input) {
    var z = stopZoneOnStage();
    if (!z || G.attract || G.junction || G.turn || G.exiting || G.sideRoad) {
      if (G.stopZone && (!z || G.stopZone.id !== (z && z.id))) {
        G.stopZone = null;
        G.stopCars = [];
      }
      return input;
    }
    stepStopCars(dt, z);

    var dir = G.dir > 0 ? 1 : -1;
    var ahead = (z.s - G.distance) * dir;   /* + = still approaching */
    var out = input;
    function forceStop(brakeAmt) {
      return Object.assign({}, input, {
        throttle: 0,
        brake: Math.max(input.brake || 0, brakeAmt),
        steer: input.steer * 0.35,
        upEdge: 0, downEdge: 0, leftEdge: input.leftEdge, rightEdge: input.rightEdge,
        /* keep confirmEdge so SPACE can PROCEED while held at the bar */
        confirmEdge: input.confirmEdge, backEdge: input.backEdge,
        uturnEdge: input.uturnEdge
      });
    }

    if (!G.stopZone || G.stopZone.id !== z.id) {
      /* arm when we enter the approach window */
      if (ahead > 0 && ahead < z.armM) {
        G.stopZone = {
          id: z.id, name: z.name, s: z.s,
          phase: 'approach', t: 0,
          prompt: null
        };
        say('4-WAY STOP — ' + z.name + ' — SPACE TO PROCEED', 2.6);
        /* seed a couple of locals already waiting so the cross is never empty */
        G.stopCars = [];
        G._stopSpawnT = 0;
        spawnStopCar(z, G.elapsed || 0);
        spawnStopCar(z, (G.elapsed || 0) + 1);
        if (G.stopCars[0]) { G.stopCars[0].dist = 0; G.stopCars[0].phase = 'hold'; G.stopCars[0].waitLeft = 1.5; }
        if (G.stopCars[1]) { G.stopCars[1].dist = 12; G.stopCars[1].phase = 'approach'; }
      } else {
        return input;
      }
    }
    var S = G.stopZone;
    S.t += dt;
    S.prompt = null;

    if (S.phase === 'approach') {
      if (ahead < z.armM && ahead > z.stopM) {
        /* scrub speed on the way in */
        var need = Math.min(1, 0.35 + (1 - ahead / z.armM) * 0.75);
        out = forceStop(need);
      }
      if (ahead <= z.stopM && ahead > -4) {
        if ((G.speed || 0) < 1.4) {
          S.phase = 'hold';
          S.t = 0;
          S.prompt = 'SPACE  PROCEED';
          say('STOPPED — SPACE TO PROCEED', 2.2);
        } else {
          out = forceStop(1.0);        /* still rolling — plant it */
        }
      }
      /* blew through without a real stop */
      if (ahead < -12) {
        G.stopZone = null;
      }
    } else if (S.phase === 'hold') {
      out = forceStop(1.0);
      S.prompt = 'SPACE  PROCEED';
      /* brief settle so you cannot SPACE while still scrubbing speed */
      var settled = S.t >= 0.45 && (G.speed || 0) < 1.2;
      if (settled && input.confirmEdge) {
        if (stopBoxBusy()) {
          /* box occupied — refuse, keep holding */
          if (!S._busySaid || S.t - (S._busySaid || 0) > 1.8) {
            S._busySaid = S.t;
            say('HOLD — TRAFFIC IN THE BOX', 1.6);
          }
          S.prompt = 'WAIT — TRAFFIC';
        } else {
          S.phase = 'clear';
          S.t = 0;
          S.prompt = null;
          say('PROCEED — ' + z.name, 1.6);
          /* eat the edge so it does not also fire menus / forks */
          out = forceStop(0);
          out.confirmEdge = 0;
          out.throttle = Math.max(0.35, input.throttle || 0);
          out.brake = 0;
        }
      }
    } else if (S.phase === 'clear') {
      /* free to go; dismiss once past the box */
      if (ahead < -25 || S.t > 10) {
        G.stopZone = null;
      }
    }
    return out;
  }

  function trySideRoadPrompt(t, dir, input) {
    if (!SIDE_ROADS_ENABLED) return;
    /* grace after GO — never divert in the opening stretch */
    if ((G.elapsed || 0) < 4.0) return;
    if (Math.abs(G.distance - (G.startDistance || 0)) < 400) return;
    var FD = global.AidFurniture && global.AidFurniture.data;
    if (!FD || !FD.crossroads || !FD.crossroads.length) return;
    if (G.sideRoadTaken === undefined) G.sideRoadTaken = {};

    /* nearest named crossroad still ahead that we have not already resolved */
    var best = null, bestGap = Infinity;
    for (var i = 0; i < FD.crossroads.length; i++) {
      var C = FD.crossroads[i];
      if (!C || !C.name) continue;
      if (G.sideRoadTaken[C.s + '|' + C.name]) continue;
      var gap = (C.s - G.distance) * dir;
      if (gap < 50 || gap > SIDE_ROAD_OFFER_M) continue;
      if (gap < bestGap) { bestGap = gap; best = C; }
    }
    if (!best) {
      /* drove past the junction without SPACE — stay on the call, no re-offer */
      if (G.sideRoadOffer) {
        var passed = G.sideRoadOffer;
        G.sideRoadTaken[passed.s + '|' + passed.name] = 1;
        G.sideRoadOffer = null;
        if (G.forkPrompt && G.forkPrompt._side) G.forkPrompt = null;
      }
      return;
    }

    var side = best.side || 1;
    var roadName = String(best.name).toUpperCase();
    if (roadName.length > 16) roadName = roadName.slice(0, 14) + '..';
    G.sideRoadOffer = best;
    /* labels are informational only — steer does NOT choose. SPACE takes. */
    G.forkPrompt = {
      leftLabel: 'DRIVE PAST',
      rightLabel: 'SPACE: ' + roadName,
      _side: 1
    };
    if (G._sideRoadSaid !== best.s) {
      G._sideRoadSaid = best.s;
      say(roadName + ' - SPACE TO TAKE / DRIVE PAST TO STAY', 2.8);
    }

    /* INTENTIONAL ONLY. Steer edges used to commit this and ended runs. */
    if (!input.confirmEdge) return;

    G.sideRoadTaken[best.s + '|' + best.name] = 1;
    G.forkPrompt = null;
    G.sideRoadOffer = null;

    var brg = (best.brg !== undefined && best.brg !== 0 && isFinite(best.brg))
      ? best.brg
      : (side * Math.PI / 2);
    G.sideRoad = {
      name: best.name,
      s0: best.s,
      side: side,
      brg: brg,
      t: 0,
      dist: 0,
      leg: 0,
      clear: (t.CLEAR_M || 8.2),
      anger: 0
    };
    G.forkTaken = true;
    applySideRoadPose(G.sideRoad);
    say('TURNING ONTO ' + String(best.name).toUpperCase() + ' - U TO RETURN', 2.6);
    if (global.AidSfx && !G.attract && global.AidSfx.squelch) {
      global.AidSfx.squelch((G.era && G.era.decade) || 1980, 0.4);
    }
  }

  function stepSideRoad(dt, input) {
    var S = G.sideRoad;
    if (!S) return input;
    S.t += dt;
    var out = { throttle: 0.55, brake: 0, steer: 0,
                upEdge: 0, downEdge: 0, leftEdge: 0, rightEdge: 0,
                confirmEdge: input.confirmEdge, backEdge: 0,
                uturnEdge: input.uturnEdge };

    /* U or SPACE returns to the highway — the freedom v5.01 had, with a
     * silly spur as optional colour rather than a trap. */
    if (S.leg >= 1 && (input.uturnEdge || input.confirmEdge)) {
      rejoinFromSideRoad(S);
      return input;
    }

    if (S.leg === 0) {
      var f = Math.min(1, S.t / SIDE_ROAD_PEEL_S);
      S.dist = f * 14;
      applySideRoadPose(S);
      out.steer = S.side * 0.55 * (1 - f);
      out.brake = G.speed > 14 ? 0.45 : 0;
      out.throttle = G.speed < 10 ? 0.4 : 0.15;
      if (f >= 1) {
        S.leg = 1; S.t = 0;
        say('SIDE ROAD - U OR SPACE TO GET BACK ON THE CALL', 2.8);
      }
      return out;
    }

    if (S.leg === 1) {
      var speed = Math.max(3.5, G.speed);
      S.dist += speed * dt;
      applySideRoadPose(S);
      out.steer = input.steer * 0.35 + S.side * 0.08;
      /* free throttle — do not force gas; player may slow and turn back */
      out.throttle = Math.max(0, input.throttle);
      out.brake = input.brake;

      var plan = offMissionPlan();
      var sym = dispatchSympathy();
      /* COOLDOWN on horror: anger steps back down if you are still out there
       * because the grid is drowned, not because you joyrode. */
      if (sym > 0.15 && (S.anger || 0) > 0) {
        S._angerCoolT = (S._angerCoolT || 0) + dt;
        var coolEvery = 32 - sym * 14;            /* ~18–32 s per step down */
        if (S._angerCoolT >= coolEvery) {
          S._angerCoolT = 0;
          S.anger = Math.max(0, (S.anger || 0) - 1);
        }
      }
      var radio = sym > 0.35 ? OFF_MISSION_RADIO_SOFT : OFF_MISSION_RADIO;
      var beats = [
        { at: plan.mild,  msg: radio[0], anger: 1 },
        { at: plan.firm,  msg: radio[1], anger: 2 },
        { at: plan.angry, msg: radio[2], anger: 3 }
      ];
      for (var bi = 0; bi < beats.length; bi++) {
        var beat = beats[bi];
        if (!beat.at || S.dist < beat.at) continue;
        if ((S.anger || 0) >= beat.anger) continue;
        S.anger = beat.anger;
        S._angerCoolT = 0;                        /* fresh peak → restart cool */
        say(beat.msg, 3.2);
        if (global.AidSfx && !G.attract && global.AidSfx.squelch) {
          var sqA = (sym > 0.35 ? 0.28 : 0.35) + beat.anger * (sym > 0.35 ? 0.06 : 0.12);
          global.AidSfx.squelch((G.era && G.era.decade) || 1980, sqA);
        }
      }

      /* ROOKIE / NORMAL / VETERAN: never force hand-off. Soft rejoin after
       * the full warning ladder so the radio has time to get angry first.
       * Horror: never soft-yank either — they know you are stuck. */
      if (plan.softRejoin > 0 && S.dist >= plan.softRejoin && sym < 0.35) {
        if (!S.softRejoinSaid) {
          S.softRejoinSaid = 1;
          say('ENOUGH - PUTTING YOU BACK ON THE CALL', 2.6);
        }
        rejoinFromSideRoad(S);
        return input;
      }

      /* ARCADE only: forced hand-off after a REAL deliberate wander.
       * Never the bugged "mad after a few hundred feet" path:
       *   - full three-beat radio ladder already fired (anger >= 3)
       *   - distance past the plan abort AND a hard floor >> 140 m
       *   - enough free-drive time that the player could have turned back
       *   - NOT on a horror module (dispatch is sympathetic there)
       * U/SPACE still works the whole way. */
      if (plan.abort > 0 &&
          sym < 0.35 &&
          (S.anger || 0) >= 3 &&
          S.dist >= Math.max(plan.abort, OFF_MISSION_ABORT_FLOOR_M) &&
          S.t >= OFF_MISSION_ABORT_FLOOR_S) {
        S.leg = 2; S.t = 0;
      }
      return out;
    }

    if (S.leg === 2) {
      /* ARCADE only: deliberate long wander ends the run — not a start yank */
      applySideRoadPose(S);
      out.brake = 0.8;
      out.throttle = 0;
      if (S.t < 0.15) {
        G.diverted = true;
        G.divertRoad = S.name;
        G.sceneEnd = 'DISPATCH PULLED YOU OFF - ' +
                     String(S.name).toUpperCase();
        say(OFF_MISSION_RADIO[3], 4.0);
      }
      if (S.t >= 2.4) {
        G.sideRoad = null;
        finish(false);
        return out;
      }
      return out;
    }

    G.sideRoad = null;
    return input;
  }

  /* ---- SLEW: the playtest fast-forward -----------------------------------
   *
   * Douglas asked for a debug key to jump five miles down the road at a time,
   * so a ninety-mile Harborview run can be inspected without driving all of
   * it. Bound to ` and / .
   *
   * The whole trick is that this must not leave the run in a state the sim
   * cannot recover from, so it moves the SAME things a legitimate drive moves:
   *
   *   - distance, along the direction of travel, clamped so it can never
   *     overshoot the goal (arriving is the game's job, not the debug key's)
   *   - the checkpoint cursor, wound forward past everything skipped. Without
   *     this the next checkpoint is behind you and the clock never tops up.
   *   - the traffic pool, reset around the new position -- the kernel spawns
   *     cars relative to where you were, so jumping without this leaves you in
   *     an empty world with a herd of vehicles eight kilometres back.
   *
   * No time is awarded for the skipped ground: the clock is left exactly as
   * it was. Free distance with no free seconds means a slewed run can only
   * ever be worse than a driven one, which is the honest way round.
   *
   * G.cheated is set, exactly as F9 does, so a slewed run is marked and its
   * score is never presented as a clean one. */
  function slew(miles) {
    if (G.phase !== PHASE.PLAYING) return false;
    var k = api(), t = G.track;
    if (!t) return false;
    var step = (miles || 5) * 1609.344 * G.dir;
    var want = G.distance + step;

    /* NEVER PAST THE GOAL -- AND NEVER ONTO IT EITHER.
     *
     * This clamped `want` to G.goal exactly, which meant a slew inside the
     * last five miles landed the rig precisely on the finish line and the
     * arrival test fired on the same frame. Douglas hit it on the Peace Arch
     * run: one press and he was delivered at VGH without having driven the
     * end of the route, or been through the Massey Tunnel on the way.
     *
     * A debug jump may skip ROAD. It may not skip the ARRIVAL -- that is the
     * mission, and the player has to drive across the line themselves. So the
     * clamp stops a quarter of a kilometre short, comfortably outside the 30 m
     * arrival window, and says so. */
    /* A SLEW MAY NOT JUMP A FORK.
     *
     * Douglas: "if you're slewing on any mission and 5 miles is the other side
     * of the next fork, taper the distance to exactly the fork and let them
     * choose."
     *
     * Right, and it is the difference between a debug aid and a cheat. The
     * forks are the choices-matter part of the game -- SR-9 at Deming,
     * Nugent's Corner, Axton Road, Pole Road, the I-5 on-ramp -- and a key
     * that skates over one has silently made the decision for the player and
     * put them on a road they never picked. Skipping ROAD is fine. Skipping a
     * DECISION is not, for the same reason slew must not skip the arrival.
     *
     * So the jump is cut short at the nearest unfired fork ahead. It lands 180
     * m before it, which is inside the 320 m window where the prompt is
     * already armed -- so the player arrives with the sign in view and the
     * call in their ear, exactly as if they had driven there. */
    var forksAhead = G.stage && (G.stage.forks ||
                                 (G.stage.fork ? [G.stage.fork] : []));
    if (forksAhead && forksAhead.length) {
      var bestFd = null;
      for (var sf = 0; sf < forksAhead.length; sf++) {
        if (G.forksTaken && G.forksTaken[sf]) continue;
        var sfk = forksAhead[sf];
        var sfd = forkMetres(t, sfk);
        if (!isFinite(sfd)) continue;
        /* ahead of us, and on the far side of where this jump would land */
        if ((sfd - G.distance) * G.dir <= 0) continue;
        if ((want - sfd) * G.dir <= 0) continue;
        if (bestFd === null || (sfd - bestFd) * G.dir < 0) bestFd = sfd;
      }
      if (bestFd !== null) {
        want = bestFd - G.dir * 180;
        say('FORK AHEAD - YOUR CALL', 2.4);
      }
    }

    var SHORT_OF_GOAL = 250;
    if (G.dir > 0) {
      if (want > G.goal - SHORT_OF_GOAL) want = G.goal - SHORT_OF_GOAL;
    } else {
      if (want < G.goal + SHORT_OF_GOAL) want = G.goal + SHORT_OF_GOAL;
    }
    want = Math.max(0, Math.min(t.length - 60, want));
    /* HOW FAR THE JUMP ACTUALLY GETS US, ALONG THE DIRECTION OF TRAVEL.
     *
     * This read `Math.abs(want - G.distance) * G.dir`, which is wrong in a way
     * that only shows on half the missions: Math.abs() is never negative, so
     * multiplying it by dir gives a negative number for EVERY dir:-1 run. The
     * test was therefore always true and slew always refused.
     *
     * dir:-1 is the RESPONSE missions -- climbing to the scene with the back
     * empty -- which is exactly the case Douglas found dead. The loaded runs
     * come back down at dir:+1 and worked fine, which is why it looked like
     * the key was disabled only when there was no patient aboard.
     *
     * The signed progress is what was meant: positive means the jump moves us
     * forward along the way we are pointed, whichever way that is. */
    if ((want - G.distance) * G.dir < 1) {
      say('DRIVE THE LAST OF IT', 1.6);
      return false;
    }

    G.distance = want;
    G.lateral = 0;

    /* wind the checkpoint cursor past anything now behind us */
    armCheckpoints();

    /* respawn traffic around the new position, in the kernel's monotonic frame */
    try {
      k.ac_traffic_reset(G.seed, G.eraIndex, G.distance * G.dir, trafficCount());
    } catch (e) {}

    G.cheated = true;
    say('SLEW  ' + (miles || 5) + ' MI', 1.2);
    return true;
  }


  global.AidGame = {
    travelName: travelName,
    PHASE: PHASE,
    STAGES: STAGES,
    VERIFIED_JUNCTIONS: VERIFIED_JUNCTIONS,
    RAMP_CONNECTIONS: RAMP_CONNECTIONS,
    stepConnector: stepConnector,
    stepRoundabout: stepRoundabout,
    restoreCircleObjective: restoreCircleObjective,
    nextForkIndex: nextForkIndex,
    forkMetres: forkMetres,
    /* exported for harness_control.mjs: the pinch widths are handed straight
     * to ac_set_roadway and read back by the renderer, so they are testable
     * data rather than private tuning */
    FS_HAZARDS: FS_HAZARDS,
    state: G,
    get track() { return G.track; },
    startRun: startRun,
    step: step,
    setPhase: setPhase,
    say: say,
    slew: slew,
    fmtTime: fmtTime,
    rollCall: rollCall,
    MISSION: MISSION,
    CANADA: CANADA,
    DIFFICULTY: DIFFICULTY,
    secondsFor: secondsFor,
    cpBonus: cpBonus,
    cpDistances: cpDistances,
    rollMission: rollMission,
    missionAvailable: missionAvailable,
    missionMonthWeight: missionMonthWeight,
    isCare: isCare,
    careDestination: careDestination,
    syncRoadwayWidth: syncRoadwayWidth,
    careCampusMetres: careCampusMetres,
    careNearMetres: careNearMetres,
    retargetCareGoal: retargetCareGoal,
    bounceWrongCare: bounceWrongCare,
    isAtCorrectCare: isAtCorrectCare,
    reverseOfferAhead: reverseOfferAhead,
    missionForStage: missionForStage,
    missionForStagePrefer: missionForStagePrefer,
    isBakerSceneMission: isBakerSceneMission,
    stageServesMission: stageServesMission,
    corridorOf: corridorOf,
    CORRIDOR: CORRIDOR,
    legLog: legLog,
    tryRedispatch: tryRedispatch,
    DX_PROGRESSION: DX_PROGRESSION,
    CARE: CARE,
    availableMissions: availableMissions,
    availableCanada: availableCanada,
    chooseable: chooseable,
    stageBuilt: stageBuilt,
    progress: progress,
    seasonName: seasonName,
    finish: finish,
    /* the turnaround, exposed so the renderer can build the interchange and
     * the harnesses can drive it without a browser */
    armTurnaround: armTurnaround,
    interchangeAhead: interchangeAhead,
    /* flight, all of it behind G.airEnabled */
    armDeer: armDeer,
    stepDeer: stepDeer,
    armEvent: armEvent,
    stepEvent: stepEvent,
    pursuitTopMps: pursuitTopMps,
    PURSUIT_MPH: PURSUIT_MPH,
    armApproach: armApproach,
    armExit: armExit,
    stepExit: stepExit,
    stepApproach: stepApproach,
    armBay: armBay,
    stepBay: stepBay,
    exitMetres: exitMetres,
    armOnRamp: armOnRamp,
    stepOnRamp: stepOnRamp,
    approachLimit: approachLimit,
    APPROACH_LIMIT_MPH: APPROACH_LIMIT_MPH,
    STOP_ZONES: STOP_ZONES,
    stepStopZone: stepStopZone,
    startFlight: startFlight,
    stepFlight: stepFlight,
    airframeFor: airframeFor,
    HELI_PAD: HELI_PAD,
    INTERCHANGES: INTERCHANGES,
    RETURNS: RETURNS,
    armCheckpoints: armCheckpoints,
    cpStep: cpStep,
    trafficCount: trafficCount,
    requestStage: function () {},      // main.js installs the real one
    STAGE_ENTRY: STAGE_ENTRY,
    careHopDistances: careHopDistances,
    careRouteExit: careRouteExit,
    stageRouteExit: stageRouteExit,
    stepMissionTransfer: stepMissionTransfer,
    stepCareTransfer: stepCareTransfer,
    beginRoadChoice: beginRoadChoice,
    stepChoiceTransfer: stepChoiceTransfer,
    applyChoiceTransferAfterStageLoad: applyChoiceTransferAfterStageLoad,
    applyCareTransferAfterStageLoad: applyCareTransferAfterStageLoad,
    resolveForkSides: resolveForkSides,
    resolveStageEntry: resolveStageEntry,
    advanceMissionLeg: advanceMissionLeg,
    applyPendingLegAfterStageLoad: applyPendingLegAfterStageLoad,
    activeLegSpec: activeLegSpec,
    activeKind: activeKind,
    isHorrorRun: isHorrorRun,
    horrorIntensity: horrorIntensity,
    horrorScoreMult: horrorScoreMult,
    horrorSubIntensity: horrorSubIntensity,
    horrorBonusScale: horrorBonusScale
  };
})(window);
