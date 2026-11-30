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
    HISCORE: 'HISCORE', ENTRY: 'ENTRY'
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
    { id: 'rookie', label: 'ROOKIE', targetMph: 38, margin: 1.45,
      frailty: 0.30, cornerFloor: 0.62, redispatch: 0.00,
      blurb: 'GENEROUS. THE ROAD, NOT THE CLOCK.' },
    { id: 'normal', label: 'NORMAL', targetMph: 52, margin: 1.20,
      frailty: 0.55, cornerFloor: 0.50, redispatch: 0.14,
      blurb: 'MOST DRIVERS REACH BELLINGHAM.' },
    { id: 'veteran', label: 'VETERAN', targetMph: 64, margin: 1.08,
      frailty: 0.85, cornerFloor: 0.42, redispatch: 0.38,
      blurb: 'NO LOITERING. DISPATCH WILL CHANGE ITS MIND.' },
    { id: 'arcade', label: 'ARCADE', targetMph: 76, margin: 1.00,
      frailty: 1.15, cornerFloor: 0.35, redispatch: 0.62,
      blurb: 'CABINET RULES. TRUST NOTHING THE RADIO SAID.' }
  ];

  var MI_ = 1609.344;

  /** Seconds a leg of `metres` is worth at this difficulty. */
  function secondsFor(metres, diff) {
    var miles = metres / MI_;
    return (miles / diff.targetMph) * 3600 * diff.margin;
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
         * Corner behind Everson-Goshen, so both had to move in the list as
         * well as on the road. A silently out-of-order list does not throw --
         * it just fires checkpoints at the wrong moment for the rest of the
         * run, which is the quietest possible way for this to go wrong. */
        { mp: 17.0, name: 'NOOKSACK BRIDGE' },
        { mp: 14.56, name: 'DEMING' },
        { mp: 11.0, name: 'EVERSON-GOSHEN' },
        { mp: 9.98, name: "NUGENT'S CORNER" },
        { mp: 7.0, name: 'HANNEGAN' },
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
        { mp: 22.88, left: 'kendall_sr547', right: null, turn: 'N',
          prompt: 'KENDALL - SR-547 CHOOSE',
          leftLabel: 'SR-547 NORTH  SUMAS',
          rightLabel: 'SR-542 WEST  BELLINGHAM' },
        { mp: 14.56, left: 'nooksack_sr9', right: null, turn: 'S',
          prompt: 'SR-9 JUNCTION - CHOOSE',
          leftLabel: 'SR-9 SOUTH', rightLabel: 'SR-542 WEST' },
        /* NUGENT'S CORNER. SR-542 crosses the Nooksack and SR-9 runs north
         * through Everson toward the border. This is the turn for anyone
         * headed to Canada without going anywhere near Bellingham or I-5. */
        { mp: 9.98, left: 'everson_north', right: null, turn: 'N',
          prompt: "NUGENT'S CORNER - CHOOSE",
          leftLabel: 'SR-9 NORTH  EVERSON', rightLabel: 'SR-542 WEST  BELLINGHAM' }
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
      fork: null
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
        /* MEASURED: audit_junctions.py puts the SR-20 junction at SR-9 MP
         * 56.3, which on this stage's 79.4 -> 55.5 scale is 0.965 along --
         * not the 0.93 that was guessed. */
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
      fork: null
    },
    skagit_sr20: {
      id: 'skagit_sr20',
      name: 'NORTH CASCADES  SR-20',
      dest: 'UNITED GENERAL',
      /* Westbound to Burlington. GROK17 names the roundabout improvements at
       * Gardner, District Line and Collins on the way. One checkpoint across a
       * whole stage was a cliff. */
      checkpoints: [
        { mp: 0.18, name: 'SEDRO-WOOLLEY', frac: true },
        { mp: 0.36, name: 'GARDNER ROAD', frac: true },
        { mp: 0.54, name: 'DISTRICT LINE', frac: true },
        { mp: 0.72, name: 'COLLINS ROAD', frac: true },
        { mp: 0.88, name: 'BURLINGTON', frac: true }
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
        { mp: 0.06, left: 'nooksack_sr9', right: null, frac: true, turn: 'N',
          prompt: 'SR-9 JUNCTION - CHOOSE',
          leftLabel: 'SR-9 NORTH  DEMING',
          rightLabel: 'SR-20 EAST  CONCRETE' }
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
    /* POINT ROBERTS EXCLAVE — US soil cut off by Boundary Bay. No hospital;
     * every serious call leaves through Canada. Track reuses peacearch_vgh
     * for the Canadian half until a dedicated extract lands; urban fabric
     * (Tsawwassen, Richmond, Oak) is fully dressed. */
    point_roberts_vgh: {
      id: 'point_roberts_vgh',
      name: 'POINT ROBERTS  EXCLAVE TO VGH',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.06, name: 'POINT ROBERTS',    frac: true },
        { mp: 0.18, name: 'PR BORDER',        frac: true },
        { mp: 0.30, name: 'TSAWWASSEN',       frac: true },
        { mp: 0.48, name: 'HWY 17',           frac: true },
        { mp: 0.62, name: 'RICHMOND',         frac: true },
        { mp: 0.74, name: 'BRIDGEPORT',       frac: true },
        { mp: 0.86, name: 'OAK ST BRIDGE',    frac: true },
        { mp: 0.97, name: 'VGH  12TH AND OAK', frac: true }
      ],
      fork: null
    },
    fraser_vgh: {
      id: 'fraser_vgh',
      name: 'FRASER VALLEY  HIGHWAY 1',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.08, name: 'ABBOTSFORD',    frac: true },
        { mp: 0.20, name: 'ALDERGROVE',    frac: true },
        { mp: 0.32, name: 'LANGLEY',       frac: true },
        { mp: 0.44, name: '200TH STREET',  frac: true },
        { mp: 0.56, name: 'SURREY',        frac: true },
        { mp: 0.66, name: 'PORT MANN',     frac: true },
        { mp: 0.76, name: 'COQUITLAM',     frac: true },
        { mp: 0.86, name: 'BURNABY',       frac: true },
        { mp: 0.94, name: 'VANCOUVER',     frac: true },
        { mp: 0.98, name: 'VGH  12TH AND OAK', frac: true }
      ],
      fork: null
    },
    lynden_vgh: {
      id: 'lynden_vgh',
      name: 'LYNDEN-ALDERGROVE  BC-13',
      dest: 'VANCOUVER GENERAL',
      checkpoints: [
        { mp: 0.10, name: 'ALDERGROVE',   frac: true },
        { mp: 0.24, name: 'FRASER HWY',   frac: true },
        { mp: 0.38, name: 'LANGLEY',      frac: true },
        { mp: 0.52, name: 'HIGHWAY 1',    frac: true },
        { mp: 0.64, name: 'SURREY',       frac: true },
        { mp: 0.76, name: 'PORT MANN',    frac: true },
        { mp: 0.84, name: 'COQUITLAM',    frac: true },
        { mp: 0.90, name: 'BURNABY',      frac: true },
        { mp: 0.96, name: 'VGH  12TH AND OAK', frac: true }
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
          turn: 'W',
          prompt: 'POLE ROAD - CHOOSE YOUR CROSSING',
          leftLabel: 'POLE RD WEST  I-5 EXIT 266',
          rightLabel: 'SR-9 NORTH  SUMAS' }
      ]
    },
    sumas_north: {
      id: 'sumas_north',
      name: 'SR-9 NORTH  SUMAS',
      dest: 'SUMAS CROSSING',
      checkpoints: [
        { mp: 0.18, name: 'CLEARBROOK',   frac: true },
        { mp: 0.42, name: 'SR-547 JCT',   frac: true },
        { mp: 0.66, name: 'SUMAS',        frac: true },
        { mp: 0.90, name: 'THE CROSSING', frac: true }
      ],
      fork: null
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
      fork: null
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
        { mp: 0.91, left: 'i5_north_peacearch', right: 'harborview_i5',
          frac: true,
          prompt: 'THE ON-RAMP - NORTH OR SOUTH',
          leftLabel: 'I-5 NORTH  CANADA',
          rightLabel: 'I-5 SOUTH  SEATTLE' }
      ]
    },
    /* I-5 NORTHBOUND TO THE LINE. A genuine divided freeway, and it borrows
     * the Harborview track, which IS Interstate 5 -- so it arrives already
     * carrying the six-lane cross-section, the median, the opposing
     * carriageway, the AASHTO smoothing and the federal shield. */
    i5_north_peacearch: {
      id: 'i5_north_peacearch',
      name: 'INTERSTATE 5 NORTH',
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
      fork: null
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
      brief: 'TONED OUT. GET UP THERE.'
    },
    response_stjoe: {
      bound: 'E',
      id: 'response_stjoe', kind: 'RESPONSE', dir: -1, stage: 'baker_stjoe',
      name: 'RESPONSE — ST JOSEPH TO THE SCENE',
      fromMP: TRACK_END_MP, toScene: true,
      dest: 'THE SCENE', marathon: true,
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
      stage: 'peacearch_vgh', fromMP: null, toMP: null,
      dest: 'VANCOUVER GENERAL', crossing: 'PEACE ARCH',
      clock: 0, vip: true,
      brief: 'I-5 NORTH. PEACE ARCH. THEN OAK STREET.'
    },
    /* POINT ROBERTS — the exclave premise. North through Tsawwassen, Richmond,
     * Oak to VGH. Crosses the border once, into Canada. */
    vip_point_roberts: {
      bound: 'N',
      id: 'vip_point_roberts', kind: 'TRANSPORT', dir: 1,
      name: 'VIP — POINT ROBERTS TO VGH',
      stage: 'point_roberts_vgh', fromMP: null, toMP: null,
      fromFrac: 0.04, toFrac: 0.98,
      dest: 'VANCOUVER GENERAL', crossing: 'POINT ROBERTS / TSAWWASSEN',
      clock: 0, vip: true,
      brief: 'EXCLAVE CALL. NORTH THROUGH TSAWWASSEN. RICHMOND. OAK STREET.'
    },
    /* Double border: out of the exclave into Canada, then south through Peace
     * Arch back into the US toward St Joseph. Skeletal until multi-stage
     * missions land; plays as Peace Arch southbound after a Tsawwassen start. */
    vip_point_roberts_stjoe: {
      bound: 'S',
      id: 'vip_point_roberts_stjoe', kind: 'TRANSPORT', dir: -1,
      name: 'VIP — POINT ROBERTS TO ST JOSEPH (DOUBLE BORDER)',
      stage: 'peacearch_vgh',
      fromFrac: 0.55, toFrac: 0.04,
      dest: 'PEACEHEALTH ST JOSEPH', crossing: 'PEACE ARCH',
      clock: 0, vip: true,
      brief: 'OUT OF THE EXCLAVE. THEN SOUTH THROUGH PEACE ARCH. TWICE ACROSS.'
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
      dest: 'VANCOUVER GENERAL',
      brief: 'NORTH THROUGH EVERSON. PICK YOUR CROSSING AT POLE ROAD.'
    },
    vip_sumas_north: {
      bound: 'N',
      id: 'vip_sumas_north', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT - SUMAS CROSSING',
      stage: 'sumas_north', fromMP: null, toMP: null,
      fromScene: false, fromFrac: 0.02, toFrac: 0.97,
      dest: 'ABBOTSFORD REGIONAL',
      brief: 'SUMAS IS OPEN AROUND THE CLOCK. RUN IT NORTH.'
    },
    vip_axton_i5: {
      bound: 'W',
      id: 'vip_axton_i5', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT - AXTON ROAD TO I-5',
      stage: 'axton_west', fromMP: null, toMP: null,
      fromScene: false, fromFrac: 0.02, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL',
      brief: 'WEST TO THE FREEWAY. NORTH OR SOUTH IS YOURS AT THE RAMP.'
    },
    vip_polerd_i5: {
      bound: 'W',
      id: 'vip_polerd_i5', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT - POLE ROAD TO I-5',
      stage: 'polerd_west', fromMP: null, toMP: null,
      fromScene: false, fromFrac: 0.02, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL',
      brief: 'POLE ROAD WEST TO EXIT 266, THEN THE FREEWAY.'
    },
    vip_i5_peacearch: {
      bound: 'N',
      id: 'vip_i5_peacearch', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT - I-5 NORTH TO THE LINE',
      stage: 'i5_north_peacearch', fromMP: null, toMP: null,
      fromScene: false, fromFrac: 0.02, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL',
      brief: 'RUN IT UP THE FREEWAY. PEACE ARCH, THEN MASSEY.'
    },
    vip_lynden_west: {
      bound: 'W',
      id: 'vip_lynden_west', kind: 'TRANSPORT', dir: 1,
      name: 'TRANSPORT - LYNDEN CROSSING',
      stage: 'lynden_west', fromMP: null, toMP: null,
      fromScene: false, fromFrac: 0.02, toFrac: 0.97,
      dest: 'VANCOUVER GENERAL',
      brief: 'WEST ACROSS THE DAIRY FLATS TO THE LYNDEN CROSSING.'
    },
    vip_lynden: {
      bound: 'N',
      id: 'vip_lynden', kind: 'TRANSPORT', dir: 1,
      name: 'VIP — LYNDEN CROSSING TO VANCOUVER GENERAL',
      stage: 'lynden_vgh',
      dest: 'VANCOUVER GENERAL', crossing: 'LYNDEN / ALDERGROVE',
      clock: 0, vip: true,
      brief: 'EXIT 256, UP THE GUIDE, THEN THE FREEWAY NORTH.'
    },
    vip_sumas_kendall: {
      bound: 'N',
      id: 'vip_sumas_kendall', kind: 'TRANSPORT', dir: 1,
      name: 'VIP — SUMAS VIA KENDALL',
      stage: 'sumas_abbotsford',
      dest: 'ABBOTSFORD REGIONAL', crossing: 'SUMAS / HUNTINGDON',
      clock: 0, vip: true,
      brief: 'NORTH AT KENDALL ON SR-547.'
    },
    vip_sumas_polerd: {
      bound: 'N',
      id: 'vip_sumas_polerd', kind: 'TRANSPORT', dir: 1,
      name: 'VIP — SUMAS VIA POLE ROAD',
      stage: 'sumas_abbotsford',
      dest: 'ABBOTSFORD REGIONAL', crossing: 'SUMAS / HUNTINGDON',
      clock: 0, vip: true,
      brief: 'NORTH AT DER STOREHAUSEN. THE SNEAKY WAY.'
    },
    vip_fraser: {
      bound: 'W',
      id: 'vip_fraser', kind: 'TRANSPORT', dir: 1,
      name: 'VIP — FRASER VALLEY TO VANCOUVER GENERAL',
      stage: 'fraser_vgh',
      dest: 'VANCOUVER GENERAL', crossing: 'TRANS-CANADA 1 WEST',
      clock: 0, vip: true,
      brief: 'HIGHWAY 1 WEST THROUGH THE VALLEY. THEN OAK STREET.'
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
    brief: 'I-5 SOUTH. CHUCKANUT, THEN THE SKAGIT FLATS.'
  };
  MISSION.harborview_south = {
    bound: 'S',
    id: 'harborview_south', kind: 'TRANSPORT', dir: 1,
    name: 'HARBORVIEW - THE CITY APPROACH',
    stage: 'harborview_i5', fromFrac: 0.42, toFrac: 1.00,
    dest: 'HARBORVIEW MEDICAL CENTER', clock: 0,
    brief: 'EVERETT, THE SHIP CANAL, THEN FIRST HILL.'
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
    brief: 'I-5 SOUTH. THEY WILL TAKE HIM AT KINCAID STREET.'
  };
  MISSION.united_sr9 = {
    bound: 'S',
    id: 'united_sr9', kind: 'TRANSPORT', dir: 1,
    name: 'UNITED GENERAL - DOWN THE VALLEY',
    stage: 'nooksack_sr9', fromFrac: 0.03, toFrac: 0.99,
    dest: 'UNITED GENERAL', clock: 0,
    /* the goal sits past the fork on purpose: you are meant to TAKE the
     * junction at 0.93 and finish on SR-20, not run to the end of SR-9 */
    brief: 'SOUTH ON NINE, THEN WEST ON TWENTY.'
  };
  MISSION.united_sr20 = {
    bound: 'E',
    id: 'united_sr20', kind: 'TRANSPORT', dir: -1,
    name: 'UNITED GENERAL - EAST FROM BURLINGTON',
    stage: 'skagit_sr20', fromFrac: 0.95, toFrac: 0.05,
    dest: 'UNITED GENERAL', clock: 0,
    brief: 'EAST ON TWENTY. GARDNER, DISTRICT LINE, FRUITDALE.'
  };
  MISSION.skagit_valley_sr20 = {
    bound: 'W',
    id: 'skagit_valley_sr20', kind: 'TRANSPORT', dir: 1,
    name: 'SKAGIT VALLEY - WEST TO BURLINGTON',
    stage: 'skagit_sr20', fromFrac: 0.05, toFrac: 0.95,
    dest: 'SKAGIT VALLEY HOSPITAL', clock: 0,
    brief: 'WEST ON TWENTY, THEN DOWN TO KINCAID STREET.'
  };
  /* the empty run the other way: United General is sending a unit UP the
   * valley to a scene, which is the only RESPONSE this corridor has ever had */
  MISSION.united_response = {
    bound: 'N',
    id: 'united_response', kind: 'RESPONSE', dir: -1,
    name: 'RESPONSE - SEDRO-WOOLLEY TO THE SCENE',
    stage: 'nooksack_sr9', fromFrac: 0.97, toFrac: 0.03,
    dest: 'THE SCENE',
    brief: 'NO UNIT CLOSER. YOU ARE COMING UP FROM THE VALLEY.'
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
    fraser_return: {
      bound: 'E',
      kind: 'TRANSPORT', stage: 'fraser_vgh',
      name: 'RETURN - HIGHWAY 1 EAST TO ABBOTSFORD',
      fromFrac: 0.96, toFrac: 0.04, dest: 'ABBOTSFORD REGIONAL',
      brief: 'EAST UP THE VALLEY. PORT MANN, THEN ABBOTSFORD.'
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
      dest: R.dest, clock: 0, isReturn: true, brief: R.brief
    };
  }

  for (var ck in CANADA) MISSION[ck] = CANADA[ck];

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
    return !!m && stageBuilt(m.stage);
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
                 'transport_stjoe',
                 'united_sr9', 'united_response', 'sr9_return',
                 'united_sr20', 'skagit_valley_sr20',
                 'skagit_valley_i5',
                 'harborview_north', 'harborview_south', 'harborview_return',
                 'vip_peacearch', 'peacearch_return',
                 'vip_point_roberts', 'vip_point_roberts_stjoe',
                 'vip_fraser', 'fraser_return',
                 'vip_lynden', 'lynden_vgh_return',
                 'vip_guide_direct',
                 'vip_sumas_kendall', 'vip_sumas_polerd',
                 'vip_everson_north', 'everson_return',
                 'vip_sumas_north', 'sumas_return',
                 'vip_lynden_west', 'lynden_west_return',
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
    var k, m, unbound = null;
    for (k in MISSION) {
      m = MISSION[k];
      if (!m || !m.id) continue;
      if (m.stage === stageId) return m;
      if (!m.stage && !unbound) unbound = m;
    }
    if (stageId === 'baker_stjoe' && unbound) return unbound;
    return unbound;
  }

  function rollMission(seed, year) {
    var k = api();
    var s = k.ac_mix((seed ^ 0x5eed1234) >>> 0);
    /* roll only among missions whose stage data exists */
    var pool = [];
    for (var ri = 0; ri < ROLLABLE.length; ri++) {
      if (missionAvailable(MISSION[ROLLABLE[ri]])) pool.push(ROLLABLE[ri]);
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
      var wrongId = M.id;
      M = missionForStage(stageId) || MISSION.transport_glacier;
      logDegenerate('wrong-stage', G.mission, stageId, track, 0, 0, 0);
      console.error('[MISSION] ' + wrongId + ' belongs to stage ' +
                    (G.mission.stage) + ' but the loaded track is ' + stageId +
                    ' - substituted ' + M.id +
                    ' (requestStage had not finished loading)');
    }
    G.mission = M;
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
     * THE SCENE IS NOW ONLY A FALLBACK. It fills whichever end of the leg the
     * mission did not state, and nothing more. A mission that says where it
     * begins and ends is believed. */
    function stated(mp, frac) {
      return (mp !== null && mp !== undefined && isFinite(mp)) ||
             (frac !== null && frac !== undefined && isFinite(frac));
    }
    var hasFrom = stated(M.fromMP, M.fromFrac);
    var hasTo = stated(M.toMP, M.toFrac);

    if (M.fromScene) {
      G.distance = hasFrom ? legEnd(M.fromMP, M.fromFrac, 0) : sceneM;
      G.goal = hasTo ? legEnd(M.toMP, M.toFrac, 0.97) : track.length * 0.97;
    } else {
      G.distance = hasFrom ? legEnd(M.fromMP, M.fromFrac, 0.03)
                           : track.length * 0.03;
      G.goal = hasTo ? legEnd(M.toMP, M.toFrac, 0.97) : sceneM;
    }
    if (!isFinite(G.distance)) G.distance = track.length * 0.03;
    if (!isFinite(G.goal)) G.goal = track.length * 0.97;

    G.distance = Math.max(0, Math.min(track.length - 60, G.distance));
    G.goal = Math.max(0, Math.min(track.length - 40, G.goal));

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
    while (Math.abs(G.goal - G.distance) < 1500 && reroll < 6) {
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
      hasFrom = stated(M.fromMP, M.fromFrac);
      hasTo = stated(M.toMP, M.toFrac);
      if (M.fromScene) {
        G.distance = hasFrom ? legEnd(M.fromMP, M.fromFrac, 0) : sceneM;
        G.goal = hasTo ? legEnd(M.toMP, M.toFrac, 0.97) : track.length * 0.97;
      } else {
        G.distance = hasFrom ? legEnd(M.fromMP, M.fromFrac, 0.03)
                             : track.length * 0.03;
        G.goal = hasTo ? legEnd(M.toMP, M.toFrac, 0.97) : sceneM;
      }
      if (!isFinite(G.distance)) G.distance = track.length * 0.03;
      if (!isFinite(G.goal)) G.goal = track.length * 0.97;
      G.distance = Math.max(0, Math.min(track.length - 60, G.distance));
      G.goal = Math.max(0, Math.min(track.length - 40, G.goal));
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
    if (Math.abs(G.goal - G.distance) < MIN_LEG) {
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
    G.legLength = Math.abs(G.goal - G.distance);
    G.startDistance = G.distance;
    G.lateral = 0;
    G.patient = M.kind === 'RESPONSE' ? 1 : 1;   // nobody aboard on a response
    G.carrying = M.kind !== 'RESPONSE';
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
    G.priorMetres = 0;
    G.hits = 0;
    G.checkpointsHit = 0;
    G.nextCp = 0;
    /* a new leg is a new chance for the radio to change its mind */
    G.redispatched = false;
    G.rerouteFrom = null;
    G.rerouteDx = null;
    G.dxToast = 0;
    G.junction = null;
    /* a new leg is a new road: the last mile has to be re-armed, and the
     * carriageway width goes back to whatever the stage says */
    G.approach = null;
    G.exiting = null;
    G.onramp = null;
    G.turn = null;
    G.deer = null;
    G._deerBucket = undefined;
    G.event = null;
    G._eventBucket = undefined;
    G._weighBypassDone = false;
    G._roadHalf = undefined;
    if (k.ac_set_roadway) k.ac_set_roadway(0, 0);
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
    G.forksTaken = {};
    G.forkPromptIdx = -1;
    G.forkPrompt = null;
    G.forkTaken = false;
    /* Skip checkpoints already behind the scene. A call at MP 48 starts below
     * AUSTIN PASS, so that checkpoint is not on the run. Direction-aware --
     * see the long note above cpStep(). */
    armCheckpoints();
    var cps = cpDistances();

    /* The opening clock is the first leg's worth of time, same derivation as
     * every bonus — so the start is never a cliff either. */
    var firstD = !cpExhausted(cps)
      ? Math.abs(cps[G.nextCp] - G.distance)
      : Math.abs(G.goal - G.distance);
    G.time = Math.max(30, Math.round(secondsFor(firstD, G.difficulty)));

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
                                             G.difficulty)));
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
                       HISCORE: 1 };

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

    /* ---- HOW WIDE IS THE ROAD RIGHT HERE ---------------------------------
     *
     * Douglas: on the widened freeway "we need that widened latitude to
     * drive" -- the driver must not be hemmed into the middle lanes of six by
     * a sim that still thinks it is on a mountain two-lane.
     *
     * The renderer decides the cross-section, so the renderer's own table is
     * what the kernel is told. Sent only when it CHANGES, which on a stage
     * with lane bands is a handful of times in a hundred miles and on every
     * other stage is exactly once. */
    var DIVR = global.AidRender && global.AidRender.DIV;
    /* ONCE THE LAST MILE IS ARMED, THE STREET OWNS THE WIDTH.
     * armApproach() narrows the carriageway to a city street; without this
     * guard the lane-band lookup would put it straight back to six lanes on
     * the next frame and the kerbs would stop existing. */
    if (DIVR && k.ac_set_roadway && !G.approach) {
      var halfW, shW;
      if (t.divided) {
        var nl = DIVR.lanesAt(t.id, mp);
        halfW = DIVR.lane * nl / 2;    // centre of your carriageway to its edge
        shW = 3.0;                     // a freeway shoulder is a full lane wide
      } else {
        halfW = 0; shW = 0;            // 0 restores the two-lane default
      }
      if (halfW !== G._roadHalf) {
        G._roadHalf = halfW;
        k.ac_set_roadway(halfW, shW);
      }
    }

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

    if (G.turn) {
      input = stepTurnaround(dt, input);
      steer = input.steer;
      if (G.turn && G.turn.leg === 1) {
        /* on the crossroad the freeway station is HELD: the rig is not on the
         * freeway, it is on the road that crosses it */
        G.distance = G.turn.atM;
      }
    }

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
        input = { throttle: input.throttle, brake: Math.max(input.brake, splash),
                  steer: steer, upEdge: input.upEdge, downEdge: input.downEdge,
                  leftEdge: input.leftEdge, rightEdge: input.rightEdge,
                  confirmEdge: input.confirmEdge, backEdge: input.backEdge };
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
    G.distance += G.speed * dt * dir;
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
     * The finish still calls ac_score() for the AUTHORITATIVE total -- the
     * kernel owns the number that reaches the high-score table, including the
     * patient and checkpoint terms this running tally cannot know yet. This is
     * the readout during the run; that is the result. */
    G._scoreAcc = (G._scoreAcc || 0) +
                  G.speed * dt * (1.0 + G.speed / 24.0);
    G.score = Math.floor(G._scoreAcc / 10) * 10;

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
    if (k.ac_traffic_set_divided) k.ac_traffic_set_divided(t.divided ? 1 : 0);
    if (t.divided && k.ac_traffic_set_lat) {
      var DIVL = global.AidRender && global.AidRender.DIV;
      if (DIVL) {
        var nLanes = DIVL.lanesAt(t.id, mp);
        var cwLane = DIVL.lane * nLanes / 2;
        var nCars = k.ac_traffic_count();
        /* far-carriageway centre, travel frame: opposing is to the LEFT of
         * a right-hand-drive driver (negative laterals; +lateral is right of
         * increasing station -- see posAtMetres). */
        var farCentre = -(cwLane + DIVL.sh + DIVL.med + DIVL.sh + cwLane);
        for (var ci = 0; ci < nCars; ci++) {
          /* AC_BEH_ONCOMING === 4. Speed sign alone is wrong after following
           * clamps briefly pin an oncoming car near zero. */
          var withUs = k.ac_traffic_behaviour(ci) !== 4;
          var laneIx = (k.ac_mix((ci * 2654435761) >>> 0) >>> 7) % nLanes;
          var newLat;
          if (withUs) {
            newLat = -cwLane + DIVL.lane * (laneIx + 0.5);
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
     * Both feed the checkpoint rally. */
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
      if (k.ac_traffic_behaviour(ti) === 3) {
        G.legManiacs = (G.legManiacs || 0) + 1;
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
        if (global.AidSfx && !G.attract) global.AidSfx.checkpoint();
      }
      G.legClosePasses = 0;
      G.legManiacs = 0;
      G.legHitsAtCp = G.hits;
      if (global.AidSfx && !G.attract) global.AidSfx.checkpoint();
    }

    /* THE RADIO. Checked every frame; it decides once per leg and then never
     * again, so this is a boolean test in the common case. */
    tryRedispatch();

    /* DEER. Armed from the seed a few hundred metres ahead, then simulated --
     * they walk, and you can hit them. See deer.js. */
    armDeer();
    if (G.deer) stepDeer(dt);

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
      var ta2 = turnaroundAhead(t, G.distance, G.dir);
      if (ta2 && ta2.ahead < 900) {
        if (G.uturnPrompt !== ta2.name) {
          G.uturnPrompt = ta2.name;
          say('U-TURN AVAILABLE AT ' + ta2.name + ' - PRESS U', 3.0);
        }
        if (input.uturnEdge) {
          if (armTurnaround('DRIVER')) {
            G.uturnPrompt = null;
            say('AUTHORIZED VEHICLES ONLY - BRINGING HER AROUND', 3.0);
          }
        }
      } else if (G.uturnPrompt) {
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
      var out = {
        left: fork.left, right: fork.right,
        leftLabel: fork.leftLabel, rightLabel: fork.rightLabel
      };
      if (!fork.turn) return out;            /* undeclared: leave as typed */
      var head = headingNow();
      if (!head) return out;
      /* the turn is on the left if it points where left points */
      var onLeft = (LEFT_OF[head] === fork.turn);
      var onRight = (RIGHT_OF[head] === fork.turn);
      if (!onLeft && !onRight) return out;   /* straight on: nothing to swap */
      /* the fork's `left` field means THE TURN; `right` means carry on. If the
       * turn is actually on our right, the two swap along with their labels. */
      if (onRight) {
        out.left = fork.right; out.right = fork.left;
        out.leftLabel = fork.rightLabel; out.rightLabel = fork.leftLabel;
      }
      return out;
    }

    var forks = G.stage.forks || (G.stage.fork ? [G.stage.fork] : []);
    if (!G.forksTaken) G.forksTaken = {};
    for (var fi = 0; fi < forks.length && !G.junction; fi++) {
      var fork = forks[fi];
      if (G.forksTaken[fi]) continue;
      /* a fork is placed either on the route's own milepost scale or as a
       * fraction along it, exactly like a checkpoint -- the borrowed-geometry
       * stages have no WSDOT scale of their own to quote */
      var fd = fork.frac ? t.length * fork.mp : t.metresAtMilepost(fork.mp);
      if (!isFinite(fd)) { G.forksTaken[fi] = 1; continue; }
      /* the window is measured along the direction of travel, so a fork works
       * the same climbing as descending */
      var toFork = (fd - G.distance) * dir;
      if (toFork < 320 && toFork > 0) {
        if (G.forkPromptIdx !== fi) {
          G.forkPromptIdx = fi;
          say((fork.prompt || 'FORK AHEAD - CHOOSE'), 3.0);
        }
        var SD0 = sidesFor(fork);
        G.forkPrompt = {
          leftLabel: SD0.leftLabel || 'LEFT',
          rightLabel: SD0.rightLabel || 'RIGHT'
        };
        if (input.forkLeft || input.forkRight) {
          G.forksTaken[fi] = 1;
          G.forkTaken = true;
          G.forkPrompt = null;
          var goLeft = !!input.forkLeft;
          var SD = sidesFor(fork);
          var tgt = goLeft ? SD.left : SD.right;
          /* a null target means "stay on this road", which is a real choice
           * and must not be treated as a stage change */
          if (tgt) {
            G.junction = {
              t: 0, dur: 2.2, dir: goLeft ? 1 : -1,
              target: tgt,
              label: goLeft ? SD.leftLabel : SD.rightLabel
            };
            setPhase(PHASE.JUNCTION);
          } else {
            say(goLeft ? fork.leftLabel : fork.rightLabel, 1.8);
          }
        }
      } else if (toFork <= 0) {
        G.forksTaken[fi] = 1;                  // straight on by default
        if (G.forkPromptIdx === fi) G.forkPrompt = null;
      }
    }

    /* ---- SIDE ROADS AS SILLY FORKS --------------------------------------
     *
     * Douglas: non-stage roads should be drivable if the player decides to be
     * silly and go on them with a fork choice — then the dispatcher gets mad
     * and forces the mission end with a hand-off.
     *
     * Every named crossroad is an optional diversion. Left/right takes the
     * spur that already exists as geometry; staying on the highway is the
     * default if they drive past. A few hundred metres down the county road
     * the radio ends the run. */
    if (!G.junction && !G.sideRoad && !G.exiting && !G.turn && !G.onramp) {
      /* never steal a live STAGE fork prompt — those are real choices */
      var stageForkLive = G.forkPromptIdx >= 0 && G.forksTaken &&
                          !G.forksTaken[G.forkPromptIdx] &&
                          G.forkPrompt && G.forkPrompt.leftLabel &&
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
    var travelled = Math.abs(G.distance - (G.startDistance || 0));
    var geometricallyThere = dir > 0 ? (G.distance >= G.goal - 30)
                                     : (G.distance <= G.goal + 30);
    if (geometricallyThere && travelled < 50 && !G._warnedNoMove) {
      G._warnedNoMove = true;
      console.error('[MISSION] ' + ((G.mission && G.mission.id) || '?') +
                    ' on ' + ((G.stage && G.stage.id) || '?') +
                    ' would have arrived after ' + Math.round(travelled) +
                    ' m - leg start ' + Math.round(G.startDistance) +
                    ' goal ' + Math.round(G.goal) + ' dir ' + dir +
                    ' - HELD until the rig moves');
    }
    var arrived = geometricallyThere && travelled >= 50;
    if (arrived) {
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
       * ground exactly as it always has. */
      if (G.mission && G.mission.kind === 'AIR' && G.airEnabled) {
        if (startFlight(G.distance, G.mission.dest)) return;
      }
      finish(true);
    } else if (dir > 0 && G.distance >= t.length - 40) {
      finish(true);
    } else if (dir < 0 && G.distance <= 40) {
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
    'GLACIER FIRE HALL': 1,          // aid station: a real place to hand over
    'GLACIER L.Z.': 1                // the aircraft takes them from here
  };

  function isCare(dest) {
    return !!(dest && CARE[dest]);
  }

  /** The destination a loaded ambulance should actually be driving to. */
  function careDestination(m, fallback) {
    if (m && isCare(m.dest)) return m.dest;
    /* A RESPONSE run states "THE SCENE" as its outbound goal, which is correct
     * for the first leg and nonsense for the second. Once the patient is
     * aboard the destination must become somewhere that treats them. */
    var stg = G.stage;
    if (stg && isCare(stg.dest)) return stg.dest;
    return fallback || 'PEACEHEALTH ST JOSEPH';
  }

  /* ---- REDISPATCH: THE RADIO CHANGES ITS MIND -----------------------------
   *
   * Douglas asked for this across several turns and it comes together here:
   *
   *   "we could have real fun with this with a generic WRHSERSERPZZP squelch
   *    digitized static noise and Radio saying 'We changed our mind...' with
   *    variations so the mission selector could LIE (rarely!)"
   *   "or your Paramedics in the ambulance could INTERCOM that they changed
   *    their mind"
   *   "in the changed their mind cases work out the ICD-10 diagnosis Change
   *    where the DX code gets more SPECIFIC"
   *   "we could decide LESS SERIOUS ones also"
   *   "dispatch does solve for it, but allow a decent chance if the driver is
   *    orthodox and goes the direct route, that it is never-needed a decent
   *    chunk of the time"
   *
   * THE RULES THAT KEEP IT HONEST:
   *
   *   1. ONLY WITH A PATIENT ABOARD. An empty rig responding to a scene has
   *      nothing to re-route.
   *   2. ONCE PER LEG. Twice is noise, not a decision.
   *   3. NEVER BACK TO THE SCENE. It goes through careDestination() like
   *      everything else, so the sanity rule holds.
   *   4. THE CLOCK IS ADJUSTED HONESTLY. A longer run buys time at the same
   *      rate every other leg is measured at, so a re-route is a change of
   *      plan and not a punishment. A SHORTER one does not claw time back --
   *      being told to stand down early is a relief, and it should feel like
   *      one.
   *   5. IT HAPPENS MID-LEG, between a quarter and two thirds of the way, so
   *      there is always road left to act on it.
   *
   * The two voices are different in kind, which is the point. DISPATCH is on
   * the radio and opens with a squelch burst. THE CREW is on the intercom,
   * two feet behind your head, and they are telling you about the PATIENT
   * rather than about a bed -- which is why the ICD reason belongs to them.
   */
  var REDISPATCH_RADIO = [
    'DISPATCH: DISREGARD LAST. NEW DESTINATION',
    'DISPATCH: THEY ARE ON DIVERT. GO INSTEAD TO',
    'DISPATCH: BED IS GONE. REROUTE TO',
    'DISPATCH: TRAUMA BAY IS FULL. TAKE THEM TO',
    'DISPATCH: CHANGE OF PLAN. RECEIVING IS NOW',
    'DISPATCH: WE CHANGED OUR MIND. MAKE FOR'
  ];
  var REDISPATCH_CREW = [
    'MEDIC: HE IS WORSE BACK HERE. WE NEED',
    'MEDIC: THIS IS NOT WHAT WE CALLED IT IN. GO TO',
    'MEDIC: I WANT A SURGEON. TAKE US TO',
    'MEDIC: SHE IS STABLE NOW. WE CAN MAKE',
    'MEDIC: PRESSURE IS COMING UP. CLOSER IS FINE -'
  ];
  /* THE DIAGNOSIS MOVES. Douglas asked for the code to get MORE SPECIFIC as
   * the crew work -- which is exactly what happens on a real run: you leave
   * the scene with a symptom and arrive with a diagnosis. A few go the other
   * way and turn out to be less than it looked, because that is also true. */
  var DX_PROGRESSION = [
    { from: 'R07.9  CHEST PAIN, UNSPECIFIED',
      to: 'I21.09 STEMI, ANTERIOR WALL', worse: 1 },
    { from: 'R55    SYNCOPE AND COLLAPSE',
      to: 'I63.9  CEREBRAL INFARCTION', worse: 1 },
    { from: 'S06.0  CONCUSSION',
      to: 'S06.5  TRAUMATIC SUBDURAL HAEMORRHAGE', worse: 1 },
    { from: 'R06.02 SHORTNESS OF BREATH',
      to: 'J81.0  ACUTE PULMONARY OEDEMA', worse: 1 },
    { from: 'T14.90 INJURY, UNSPECIFIED',
      to: 'S72.001 FRACTURE OF FEMUR, LEFT', worse: 1 },
    /* and the other way */
    { from: 'R07.9  CHEST PAIN, UNSPECIFIED',
      to: 'R07.89 CHEST WALL PAIN, MUSCULAR', worse: 0 },
    { from: 'R42    DIZZINESS',
      to: 'H81.13 BENIGN POSITIONAL VERTIGO', worse: 0 }
  ];

  /** Where a re-route sends you. Never the scene; never where you already are. */
  function rerouteTarget(current, worse) {
    /* A DETERIORATING patient goes UP the chain of capability -- that is the
     * whole logic of a trauma system, and it is why Harborview exists. One
     * who improves can be taken somewhere nearer. */
    /* Skagit Valley sits between the two community hospitals and the trauma
     * centres, which is exactly where a real transfer chain puts it: more
     * than United General can take, less than Harborview is for. */
    var up = ['PEACEHEALTH ST JOSEPH', 'SKAGIT VALLEY HOSPITAL',
              'VANCOUVER GENERAL', 'HARBORVIEW MEDICAL CENTER'];
    var down = ['GLACIER FIRE HALL', 'UNITED GENERAL',
                'SKAGIT VALLEY HOSPITAL', 'ABBOTSFORD REGIONAL',
                'PEACEHEALTH ST JOSEPH'];
    var list = worse ? up : down;
    for (var i = 0; i < list.length; i++) {
      if (list[i] !== current && isCare(list[i])) {
        /* deterministic pick from the seed so a given run always re-routes
         * the same way and can be replayed */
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

    /* mid-leg only, so there is always road left to act on it */
    var f = progress();
    if (f < 0.25 || f > 0.66) return false;

    /* one roll, at a fixed point, from the seed -- so it is repeatable and
     * cannot be re-rolled by loitering */
    G.redispatched = true;                          // rolled, win or lose
    var k = api();
    var roll = ((k.ac_mix((G.seed ^ 0x5EED1F) >>> 0) >>> 9) & 0xffff) / 65536;
    if (roll > p) return false;                     // dispatch solved it

    /* pick the story: does the patient get worse, or better? */
    var dxRoll = (k.ac_mix((G.seed ^ 0x0D1A6E05) >>> 0) >>> 7) % DX_PROGRESSION.length;
    var dx = DX_PROGRESSION[dxRoll];
    var target = rerouteTarget(G.careDest, dx.worse);
    if (target === G.careDest) return false;

    var fromDest = G.careDest;
    G.careDest = target;
    G.rerouteFrom = fromDest;
    G.rerouteDx = dx;
    G.dxNow = dx.to;

    /* THE CLOCK. A longer haul buys time at the same rate every other leg is
     * measured at. A shorter one keeps what it had -- standing down early is
     * a relief and should feel like one. */
    var extra = dx.worse ? Math.round(secondsFor(G.legLength * 0.35, D)) : 0;
    if (extra > 0) G.time += extra;

    /* THE VOICE. Dispatch is on the radio and opens with a squelch; the crew
     * are on the intercom and speak about the patient. Which one you hear
     * depends on whose news it is. */
    var crewNews = !!dx.worse && (roll * 100 % 2 < 1);
    if (global.AidSfx && !G.attract) {
      if (!crewNews && global.AidSfx.squelch) {
        global.AidSfx.squelch((G.era && G.era.decade) || 1980, 0.7);
      } else if (global.AidSfx.menu) {
        global.AidSfx.menu();
      }
    }
    var lead = crewNews
      ? REDISPATCH_CREW[(dxRoll + (G.seed & 3)) % REDISPATCH_CREW.length]
      : REDISPATCH_RADIO[(dxRoll + (G.seed & 7)) % REDISPATCH_RADIO.length];
    say(lead + ' ' + target, 4.2);
    /* the diagnosis follows a beat later, so both can be read */
    G.dxToast = 3.0;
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

  /** The nearest interchange ahead of `d`, travelling `dir`. */
  function interchangeAhead(t, d, dir) {
    var list = INTERCHANGES[t.id];
    if (!list) return null;
    var best = null, bestGap = Infinity;
    for (var i = 0; i < list.length; i++) {
      var m = t.metresAtMilepost(list[i][0]);
      if (!isFinite(m) || m < 0 || m > t.length) continue;
      /* far enough ahead to be signed and braked for, near enough to be the
       * one a dispatcher would actually name */
      var gap = (m - d) * dir;
      if (gap < 700 || gap > 14000) continue;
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
      { mp: 54.0, name: 'HIGHWAY DEPT' },
      { mp: 46.2, name: 'SNOWLINE' },
      { mp: 38.6, name: 'DOUGLAS FIR' },
      { mp: 33.4, name: 'GLACIER' },
      { mp: 27.2, name: 'MAPLE FALLS' },
      { mp: 23.2, name: 'KENDALL' },
      { mp: 17.4, name: 'NOOKSACK BRIDGE' },
      { mp: 11.6, name: 'EVERSON-GOSHEN' },
      { mp: 5.2,  name: 'HANNEGAN' }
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
    var list = TURNAROUNDS[t.id];
    if (!list) return null;
    var best = null;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      var m = (e.frac !== undefined) ? t.length * e.frac
                                     : t.metresAtMilepost(e.mp);
      if (!isFinite(m)) continue;
      var ahead = (m - fromM) * dir;
      /* far enough to be reachable, near enough to be the one you would use */
      if (ahead < 120 || ahead > 4000) continue;
      if (!best || ahead < best.ahead) {
        best = { m: m, name: e.name, ahead: ahead };
      }
    }
    return best;
  }

  /** Begin the manoeuvre. Returns false if there is nowhere to do it. */
  function armTurnaround(why) {
    var t = G.track;
    if (!t || G.turn) return false;
    if (G.phase !== PHASE.PLAYING) return false;

    if (t.divided) {
      var ic = interchangeAhead(t, G.distance, G.dir);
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
              ? ('ON-RAMP - ' + (G.stage ? G.stage.name : 'THE FREEWAY') +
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
    /* where an aircraft can put down, on the stage's own milepost scale */
    baker_stjoe: [
      { mp: 33.28, name: 'GLACIER L.Z.' },
      { mp: STJOE_MP, name: 'PEACEHEALTH ST JOSEPH' }
    ],
    harborview_i5: [
      { frac: 0.42, name: 'SKAGIT VALLEY HOSPITAL' },
      { frac: 0.99, name: 'HARBORVIEW MEDICAL CENTER' }
    ]
  };

  /** Era archetype index for the airframe. Matches ac_heli_set(). */
  function airframeFor(year) {
    if (year < 1965) return 0;          // piston
    if (year < 1978) return 1;          // turbine single
    if (year < 1990) return 2;          // twin EMS
    if (year < 2005) return 3;          // modern light twin
    return 3;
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
    k.ac_heli_set(airframeFor(year));
    /* z is metres along the route, x is lateral, alt is above the road.
     * Heading starts pointed down the valley toward the pad. */
    var toward = target.m > fromM ? 1 : -1;
    k.ac_heli_reset(0, fromM, 0, 0, toward);

    G.flight = {
      from: fromM, to: target.m, pad: target.name,
      dir: toward, airframe: airframeFor(year),
      t: 0, landed: false, warn: 0, best: Infinity
    };
    G.alt = 0;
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
        G.careDest = F.pad;
        say('DOWN AT ' + F.pad, 2.6);
        if (global.AidSfx && global.AidSfx.setRotor) {
          global.AidSfx.setRotor(false, 0, 0);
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
      say('MERGED - ' + (G.stage ? G.stage.name : 'THE FREEWAY'), 2.2);
      if (global.AidSfx && !G.attract) global.AidSfx.confirm();
    }
    return out;
  }

  function armExit() {
    var t = G.track, M = G.mission;
    if (!t || !M || G.exiting || G.approach) return false;
    if (G.phase !== PHASE.PLAYING) return false;
    if (!global.AidCity) return false;

    var dest = G.careDest || M.dest;
    var spec = global.AidCity.HOSPITALS[dest];
    if (!spec || !spec.exit) return false;

    var reach = spec.approachM || 1400;
    var toGoal = (G.goal - G.distance) * G.dir;
    /* the gore sits one approach-length before the goal, so the ramp lands
     * you at the head of the city streets rather than on top of the hospital */
    var toGore = toGoal - reach;
    if (toGore > EXIT_ARM_M || toGore < 0) return false;

    var X = spec.exit;
    G.exiting = {
      leg: -1, t: 0, spec: spec, dest: dest,
      form: X.form, hand: X.hand || 1, radiusM: X.radiusM || 0,
      climbM: X.climbM || 0, no: X.no || null, name: X.name || spec.street,
      atM: G.distance + G.dir * toGore,
      lat: 0, curve: 0, lift: 0
    };
    var lead = X.no ? ('EXIT ' + X.no + '  ') : '';
    say(lead + (X.name || spec.street) + ' - ' + (spec.city || ''), 4.0);
    if (global.AidSfx && !G.attract && global.AidSfx.squelch) {
      global.AidSfx.squelch((G.era && G.era.decade) || 1980, 0.45);
    }
    return true;
  }

  /* One step of the exit. Returns the input the sim should actually be given,
   * exactly as stepTurnaround does. */
  function stepExit(dt, input) {
    var X = G.exiting;
    var toGore = (X.atM - G.distance) * G.dir;
    var ramped = (X.form !== 'arterial' && X.form !== 'bridge_landing');
    var want = RAMP_MPS[X.form] || 14;

    if (X.leg < 0) {
      if (toGore <= 30) {
        X.leg = 0; X.t = 0;
        say(ramped ? 'TAKE THE RAMP' : 'SLOW - CITY LIMITS', 2.4);
      }
      return input;
    }

    X.t += dt;
    var out = { throttle: 0, brake: 0, steer: 0,
                upEdge: 0, downEdge: 0, leftEdge: 0, rightEdge: 0,
                confirmEdge: input.confirmEdge, backEdge: 0 };

    if (X.leg === 0) {
      var f = Math.min(1, X.t / EXIT_LEGS.ramp);
      if (ramped) {
        /* OFF THE CARRIAGEWAY AND ONTO THE RAMP. The lateral sweep is what
         * physically separates you from the freeway; `curve` is what the
         * renderer bends the ramp pavement by. A loop wraps much harder than
         * a directional ramp, which is the whole reason `radiusM` exists. */
        var sweep = X.form === 'loop_right' ? 62 : 40;
        X.lat = X.hand * sweep * f;
        X.curve = f;
        X.lift = X.climbM * f;
        /* the rig is steered onto it rather than the player threading it */
        out.steer = X.hand * 0.42;
      } else {
        /* no ramp: this is a straight deceleration into a signal, and it must
         * not pretend otherwise */
        X.lat = 0; X.curve = 0;
      }
      /* decelerate to the advisory */
      out.brake = G.speed > want ? 0.62 : 0;
      out.throttle = G.speed < want * 0.8 ? 0.4 : 0;
      if (f >= 1) {
        X.leg = 1; X.t = 0;
        say(ramped ? 'RAMP TERMINAL - STOP' : 'SIGNAL', 2.0);
      }
      return out;
    }

    if (X.leg === 1) {
      /* the signal at the bottom. A genuine stop, which is also the beat that
       * makes the change of road register as a change of road. */
      out.brake = G.speed > 1.5 ? 1.0 : 0;
      if (X.t >= EXIT_LEGS.terminal) {
        X.leg = 2;
        /* hand over to the city */
        G.exiting = null;
        armApproach(true);
        return { throttle: 0.5, brake: 0, steer: 0, upEdge: 0, downEdge: 0,
                 leftEdge: 0, rightEdge: 0, confirmEdge: 0, backEdge: 0 };
      }
      return out;
    }
    return input;
  }

  function armApproach(fromExit) {
    var t = G.track, M = G.mission;
    if (!t || !M || G.approach) return;
    if (G.phase !== PHASE.PLAYING) return;
    if (!global.AidCity) return;

    /* the destination we are ACTUALLY driving to -- careDest if the radio has
     * changed its mind, the mission's own dest otherwise */
    var dest = G.careDest || M.dest;
    var spec = global.AidCity.HOSPITALS[dest];
    if (!spec) return;                       // not a hospital: no last mile

    /* THE CITY IS ENTERED THROUGH THE EXIT, NOT INSTEAD OF IT.
     *
     * This is the orphaning Douglas diagnosed. The last mile armed itself
     * silently the moment the rig came within range of the goal, so the road
     * simply became a street underneath a driver still doing eighty -- and a
     * transition nobody notices did not happen, whatever this function
     * thought. Now a stage that HAS an exit may only reach the city through
     * it; stepExit() calls this with fromExit once the rig is off the ramp
     * and stopped at the terminal. */
    if (spec.exit && !fromExit) return;

    var reach = spec.approachM || 1400;
    var toGoal = (G.goal - G.distance) * G.dir;
    if (toGoal > reach + 200 || toGoal < 0) return;

    G.approach = {
      spec: spec, dest: dest,
      fromM: G.distance, goalM: G.goal, dir: G.dir,
      halfW: 7.0,                            // a lane each way plus parking
      t: 0
    };
    /* THE ROAD GENUINELY NARROWS. Told to the kernel, not merely drawn. */
    var k = api();
    if (k.ac_set_roadway) k.ac_set_roadway(7.0, 1.2);
    G._roadHalf = 7.0;
    say('INTO ' + (spec.city || 'TOWN') + ' - ' + (spec.street || 'THE STREETS'),
        3.2);
    return true;
  }

  /** The posted limit on the last mile, which is a city limit. */
  function approachLimit() {
    return G.approach ? APPROACH_LIMIT_MPH : null;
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
          along: mem.along, lead: mem.lead, pace: mem.pace,
          side: mem.side,
          /* lateral, in the TRAVEL frame: starts off one verge, ends off the
           * other. 14 m each way clears the shoulder comfortably. */
          lat: mem.side * 14, gone: 0, struck: 0
        };
      })
    };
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
      /* stotting across: all four feet at once, which is what a blacktail
       * actually does when it is alarmed -- the renderer reads `bounce` */
      a.lat -= a.side * a.pace * dt;
      a.bounce = Math.abs(Math.sin(D.t * 7.4 + i));
      if (a.side > 0 ? a.lat < -14 : a.lat > 14) { a.gone = 1; continue; }

      /* ---- THE COLLISION -------------------------------------------------
       * Level with it along the road, and overlapping it across the road.
       * 2.4 m of combined half-width is a deer plus the width of the rig's
       * front, which is generous to the player without being a free pass. */
      if (a.struck) continue;
      var ds = Math.abs((D.m + a.along) - G.distance);
      if (ds > 5.5) continue;
      if (Math.abs(a.lat - G.lateral) > 2.4) continue;

      a.struck = 1;
      a.gone = 1;
      D.hit++;
      G.hits++;
      /* ONE definition of what an impact does, shared with the traffic shunt
       * -- see ac_impact in aid_kernel.c. A deer is lighter than a car and
       * goes over the bonnet rather than stopping you, so the severity is
       * scaled by the animal's size as well as by the speed. */
      var sev = Math.min(1, (G.speed / 26) * (0.45 + a.size * 0.45));
      if (k.ac_impact) k.ac_impact(sev);
      G.patient = k.ac_get_patient();
      G.speed = k.ac_get_speed();
      say('DEER STRIKE', 1.8);
      if (global.AidSfx && !G.attract) global.AidSfx.crash(sev * 22);
    }

    /* the bunch is done: clear it so the next bucket can arm */
    if (!live || D.t > 14) G.deer = null;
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
      G.event = {
        kind: 'pursuit', t: 0, atM: atM,
        /* it starts BEHIND you and overtakes -- which is the only way you
         * ever actually meet one */
        s: G.distance - G.dir * 320,
        v: pursuitTopMps((G.era && G.era.decade) || 1990) * (0.62 + r * 2),
        lat: -3.0, said: 0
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
      /* it runs at its own speed along the route, in our direction */
      E.s += G.dir * E.v * dt;
      var gap = (E.s - G.distance) * G.dir;
      if (!E.said && gap > -140 && gap < 60) {
        E.said = 1;
        say('PURSUIT PASSING - HOLD YOUR LANE', 2.6);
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

    /* ON A FREEWAY YOU CANNOT SIMPLY TURN AROUND.
     *
     * This was `G.dir = -G.dir` and nothing else, which is correct on a
     * mountain two-lane -- you stop at the scene, the crew load, you turn in
     * the road -- and physically impossible on a divided highway, where the
     * opposing carriageway is across fifteen metres of median with no gap in
     * it. The statement teleported the ambulance over the grass.
     *
     * So on a divided stage the reversal is HANDED TO THE MANOEUVRE: the rig
     * carries on to the next numbered interchange, takes the ramp, crosses
     * the overpass and comes back down the other side, and `dir` changes
     * there rather than here. stepTurnaround() owns the sign from this point.
     *
     * If there is no interchange within reach -- the last few miles into a
     * terminus, say -- it falls back to the old immediate flip rather than
     * stranding the run. That is a compromise and it is stated as one. */
    var turned = false;
    if (t.divided) turned = armTurnaround('HANDOFF');
    /* THE LEG IS RESOLVED AGAINST THE DIRECTION WE WILL BE FACING, not the
     * one we are facing now. When the manoeuvre is running, `dir` does not
     * change until the rig is physically on the other carriageway -- but the
     * goal, the checkpoint cursor and the clock all have to be set up for the
     * journey back, or the leg is measured backwards and the floor below
     * "rescues" it into an instant win. */
    var newDir = -G.dir;
    if (!turned) {
      G.dir = newDir;                  // safe as of v2.02: everything
                                       // downstream respects dir correctly
    }
    G.goal = G.legGoal !== undefined ? G.legGoal
           : (newDir > 0 ? t.length - 60 : 60);
    /* the destination for the transport half. A response mission states where
     * it came FROM, and that is where it takes them back to. */
    if (M.fromMP !== undefined && M.fromMP !== null) {
      G.goal = t.metresAtMilepost(M.fromMP);
    }
    G.goal = Math.max(0, Math.min(t.length - 40, G.goal));
    /* THE SECOND LEG NEEDS THE SAME GUARDS AS THE FIRST.
     * The hand-off resolves its own endpoints and had neither the direction
     * check nor the floor -- so a turn at the scene could produce exactly the
     * instant win that startRun() is careful to prevent. */
    if ((G.goal - G.distance) * newDir < 0) {
      var hTmp = G.goal; G.goal = G.distance; G.distance = hTmp;
      console.error('[HANDOFF] leg ran against dir ' + newDir + ' - ends swapped');
    }
    if (Math.abs(G.goal - G.distance) < 1500) {
      console.error('[HANDOFF] leg was only ' +
                    Math.round(Math.abs(G.goal - G.distance)) +
                    ' m - extending to the stage');
      var hLo = Math.max(0, t.length * 0.02);
      var hHi = Math.min(t.length - 60, t.length * 0.97);
      if (newDir > 0) { G.distance = hLo; G.goal = hHi; }
      else { G.distance = hHi; G.goal = hLo; }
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

    /* THE SANITY CHECK, applied at the moment it matters. A RESPONSE mission's
     * own `dest` is "THE SCENE" -- correct on the way out, nonsense on the way
     * back. Now that someone is aboard, the destination becomes care. */
    G.careDest = careDestination(M, G.stage && G.stage.dest);
    G.legIndex = (G.legIndex || 1) + 1;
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
    setPhase(arrived ? PHASE.ARRIVED : PHASE.GAMEOVER);
  }

  /* ========================================================================
   * SIDE ROADS — driveable diversions, then dispatch ends the run
   * ========================================================================
   *
   * Douglas: non-stage roads should be drivable if the player is silly enough
   * to take them at a fork; the dispatcher then gets mad and forces mission
   * end with a hand-off.
   *
   * Crossroads already have spur geometry (render3d rebuildSideRoads). This
   * turns each named one into an optional fork: one hand takes the county
   * road, the other keeps the mission. After a short drive on the spur the
   * radio aborts the call — score stands for distance driven, no arrival.
   */
  var SIDE_ROAD_OFFER_M = 280;     /* how far out the choice is offered */
  var SIDE_ROAD_DRIVE_M = 140;     /* how far down the spur before dispatch */
  var SIDE_ROAD_PEEL_S = 1.6;      /* rails onto the spur */

  /** Place the rig on the spur using the same frame rebuildSideRoads uses. */
  function applySideRoadPose(S) {
    if (!S) return;
    var cr = Math.cos(S.brg), sr = Math.sin(S.brg);
    var mouth = (S.clear || 8.2) + 0.6;
    G.distance = S.s0 + S.dist * cr;
    G.lateral = S.side * mouth + S.dist * sr;
  }

  function trySideRoadPrompt(t, dir, input) {
    var FD = global.AidFurniture && global.AidFurniture.data;
    if (!FD || !FD.crossroads || !FD.crossroads.length) return;
    if (G.sideRoadTaken === undefined) G.sideRoadTaken = {};

    /* nearest named crossroad still ahead that we have not already refused */
    var best = null, bestGap = Infinity;
    for (var i = 0; i < FD.crossroads.length; i++) {
      var C = FD.crossroads[i];
      if (!C || !C.name) continue;
      if (G.sideRoadTaken[C.s + '|' + C.name]) continue;
      var gap = (C.s - G.distance) * dir;
      if (gap < 40 || gap > SIDE_ROAD_OFFER_M) continue;
      if (gap < bestGap) { bestGap = gap; best = C; }
    }
    if (!best) {
      if (G.sideRoadOffer) {
        G.sideRoadOffer = null;
        /* only clear a prompt we ourselves put up */
        if (G.forkPrompt && G.forkPrompt._side) G.forkPrompt = null;
      }
      return;
    }

    /* which hand is the side road? road on the right → right takes it */
    var side = best.side || 1;
    /* travel frame: dir -1 flips left/right of the world */
    var takeRight = (side * dir) > 0;
    var roadName = String(best.name).toUpperCase();
    if (roadName.length > 18) roadName = roadName.slice(0, 16) + '..';
    var takeLab = 'TAKE ' + roadName;
    var stayLab = 'STAY ON MISSION';
    G.sideRoadOffer = best;
    G.forkPrompt = takeRight
      ? { leftLabel: stayLab, rightLabel: takeLab, _side: 1 }
      : { leftLabel: takeLab, rightLabel: stayLab, _side: 1 };
    if (G._sideRoadSaid !== best.s) {
      G._sideRoadSaid = best.s;
      say(roadName + ' - FORK', 2.4);
    }

    if (!(input.forkLeft || input.forkRight)) return;

    var take = takeRight ? !!input.forkRight : !!input.forkLeft;
    G.sideRoadTaken[best.s + '|' + best.name] = 1;
    G.forkPrompt = null;
    G.sideRoadOffer = null;

    if (!take) {
      say('STAYING ON THE CALL', 1.6);
      return;
    }

    /* peel onto the spur — geometry matches rebuildSideRoads */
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
      leg: 0,                /* 0 peel, 1 drive, 2 radio */
      clear: (t.CLEAR_M || 8.2)
    };
    G.forkTaken = true;
    applySideRoadPose(G.sideRoad);
    say('TURNING ONTO ' + String(best.name).toUpperCase(), 2.0);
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
                confirmEdge: input.confirmEdge, backEdge: 0 };

    if (S.leg === 0) {
      /* rails onto the mouth of the spur */
      var f = Math.min(1, S.t / SIDE_ROAD_PEEL_S);
      S.dist = f * 14;
      applySideRoadPose(S);
      out.steer = S.side * 0.55 * (1 - f);
      out.brake = G.speed > 14 ? 0.45 : 0;
      out.throttle = G.speed < 10 ? 0.4 : 0.15;
      if (f >= 1) {
        S.leg = 1; S.t = 0;
        say('OFF THE CALL - ' + String(S.name).toUpperCase(), 2.2);
      }
      return out;
    }

    if (S.leg === 1) {
      /* free-ish drive along the spur: player throttle, locked to the road */
      var speed = Math.max(4, G.speed);
      S.dist += speed * dt;
      applySideRoadPose(S);
      /* mild assist toward the spur centreline */
      out.steer = input.steer * 0.35 + S.side * 0.08;
      out.throttle = Math.max(0.25, input.throttle);
      out.brake = input.brake;

      if (S.dist >= SIDE_ROAD_DRIVE_M * 0.45 && !S.warned) {
        S.warned = 1;
        say('DISPATCH - WHERE ARE YOU GOING', 3.0);
        if (global.AidSfx && !G.attract && global.AidSfx.squelch) {
          global.AidSfx.squelch((G.era && G.era.decade) || 1980, 0.55);
        }
      }
      if (S.dist >= SIDE_ROAD_DRIVE_M) {
        S.leg = 2; S.t = 0;
      }
      return out;
    }

    if (S.leg === 2) {
      /* dispatcher ends the run — hand-off style abort */
      applySideRoadPose(S);
      out.brake = 0.8;
      out.throttle = 0;
      if (S.t < 0.15) {
        G.diverted = true;
        G.divertRoad = S.name;
        G.sceneEnd = 'DISPATCH PULLED YOU OFF - ' +
                     String(S.name).toUpperCase();
        say('HAND-OFF - YOU ARE DONE. STAY ON THE MISSION NEXT TIME.', 4.0);
      }
      if (S.t >= 2.4) {
        G.sideRoad = null;
        /* partial credit for distance; no hospital arrival */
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
        var sfd = sfk.frac ? t.length * sfk.mp : t.metresAtMilepost(sfk.mp);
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
    PHASE: PHASE,
    STAGES: STAGES,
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
    isCare: isCare,
    careDestination: careDestination,
    missionForStage: missionForStage,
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
    armOnRamp: armOnRamp,
    stepOnRamp: stepOnRamp,
    approachLimit: approachLimit,
    APPROACH_LIMIT_MPH: APPROACH_LIMIT_MPH,
    startFlight: startFlight,
    stepFlight: stepFlight,
    airframeFor: airframeFor,
    HELI_PAD: HELI_PAD,
    INTERCHANGES: INTERCHANGES,
    RETURNS: RETURNS,
    armCheckpoints: armCheckpoints,
    cpStep: cpStep,
    trafficCount: trafficCount,
    requestStage: function () {}      // main.js installs the real one
  };
})(window);
