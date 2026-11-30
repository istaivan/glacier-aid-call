/* bridges.js — the crossings, each built as the kind of bridge it really is.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS ITS OWN MODULE NOW
 *
 * Douglas, twice, and increasingly plainly:
 *
 *   "the bridges over all the rivers for SR's and the freeways both, are
 *    continuing to fail to live up to the expectation that their visual
 *    appearance should be equally as impressive as when the Massey Tunnel was
 *    added ... full truss-bridge modeling similar to how they actually appear
 *    in real life where appropriate at every crossing of the Nooksack River
 *    (any fork)"
 *
 *   "in the cases of lesser bridges that should NOT be truss, build the less
 *    impressive bridge but the problem was there are NO bridges. get the type
 *    correctly on every one of them"
 *
 * He was right on the literal reading: there were no bridges. Not thin ones,
 * not wrong ones -- NONE, on any route, in any version since the structure
 * code was written. The cause is documented at the top of track.js and it is a
 * single missing field: the Track constructor stored the station count as `n`
 * and rebuildBridges() read it as `count`, so its loop bound was NaN and the
 * `while` never ran once. Every bridge in the game had been silently skipped.
 *
 * With that fixed the old builder would have drawn something -- but the same
 * something everywhere, because it had exactly two behaviours: a deck, and a
 * deck plus a token truss if the span happened to exceed 90 m. That is not
 * "the type correctly on every one of them"; that is one bridge and a coin
 * toss. So the structure moved here and grew a TYPE SYSTEM.
 *
 * ---------------------------------------------------------------------------
 * THE TYPES, and what actually distinguishes them from a driving seat
 *
 *   culvert          under 18 m. You do not see a bridge at all -- a parapet
 *                    either side and a headwall. Most "bridges" in the OSM
 *                    extract are these and drawing a truss on one would be
 *                    sillier than drawing nothing.
 *   slab             18-35 m. Concrete slab on two abutments, solid parapet.
 *                    Every small creek on SR-542.
 *   concrete_girder  35-70 m. Precast I-girders under the deck, one pier bent
 *                    in the water, open steel railing. The default modern
 *                    American short span and the shape of every freeway
 *                    overpass in Bellingham.
 *   steel_girder     70-120 m. Deep welded plate girders, pier bents with a
 *                    cap beam. Reads as heavy and low.
 *   through_truss    the set piece, and the one Douglas is asking for. The
 *                    carriageway runs BETWEEN the trusses and UNDER the
 *                    overhead bracing, so you drive through a steel tunnel.
 *                    That is the whole visual experience of a Nooksack
 *                    crossing and nothing else in this file substitutes for
 *                    it. Portal frame at each end, panel points every ~8 m,
 *                    Pratt diagonals, sway bracing overhead, gusset plates,
 *                    floor beams under the deck.
 *   deck_truss       the truss is BELOW the deck; from the road you see an
 *                    open railing and a canyon. Canyon Creek, and the lower
 *                    deck of anything double-decked.
 *   cantilever_truss the long river crossings: deck truss on the approaches
 *                    rising into a raised through-truss centre span. Oak
 *                    Street into Vancouver and the Ship Canal Bridge are both
 *                    this shape and neither is a plain Pratt.
 *   viaduct          long, tall, divided -- continuous box girder on columns,
 *                    with NOTHING overhead. Marysville, the Everett approach,
 *                    the downtown express lanes. Putting a truss on one of
 *                    these would be as wrong as leaving it off the Nooksack.
 *
 * ---------------------------------------------------------------------------
 * HOW THE TYPE IS DECIDED
 *
 * A named crossing wins outright -- CROSSINGS below carries the ones Douglas
 * named and the ones that are genuinely landmarks, each labelled with where
 * the claim comes from, per the standing rule. Everything else is typed by a
 * rule from span length, whether the highway is divided, and whether the
 * crossing is over WATER, which is the fact that decides truss-or-not for a
 * mid-length span: a 100 m span over a river is a truss and a 100 m span over
 * a railway is a girder.
 *
 * ---------------------------------------------------------------------------
 * HOW IT IS DRAWN
 *
 * Every member is a box between two world-space points, appended into ONE
 * merged BufferGeometry per material. A through truss is about five hundred
 * members and building it as five hundred Mesh objects -- which is what the
 * old code did for its handful -- would cost five hundred draw calls for one
 * bridge. Merged, the entire set of bridges in view is four draw calls.
 */
(function (global) {
  'use strict';

  var T = null;

  /* ---- crossing table -----------------------------------------------------
   *
   * `mp` is on the stage's OWN milepost scale (see MP_SCALE in track.js); the
   * builder matches a stamped bridge run to the nearest entry within `tol`.
   *
   * `conf` is labelled exactly as local_knowledge.json labels it:
   *   douglas   he named this crossing himself
   *   record    a matter of public engineering record
   *   derived   our own reading of the geometry, and said to be
   */
  var CROSSINGS = {
    baker_stjoe: [
      /* THE NOOKSACK CROSSINGS. Douglas named Warnick and "Nugent's long
       * span" in the same breath as the complaint that neither existed. */
      /* THE NUGENT'S CORNER CROSSING -- the big one, and it was missing.
       *
       * Douglas: "the bridge immediately west of nugents should be just as
       * impressive as in real life as one goes west across it to get to
       * near-Cedarville on SR 542 westbound."
       *
       * The track's own bridge flags carry a 260 METRE DECK running MP 9.82
       * down to 9.66 -- by a wide margin the longest structure on this
       * highway, immediately west of the Nugent's Corner roundabout at 9.98.
       * It had no entry here at all: the nearest was the MP 16.30 Nooksack
       * crossing six miles east, well outside its 1.2 mile tolerance, so the
       * longest span in the game was being drawn as bare levelled deck with no
       * superstructure whatsoever.
       *
       * A quarter-kilometre river crossing is a cantilever job: deck truss on
       * the approaches rising into a raised through-truss over the channel,
       * which is what makes it read as impressive from the road rather than as
       * a long flat bit. `tol` is tight because the deck position is measured
       * rather than remembered. */
      { mp: 9.74, tol: 0.35, type: 'cantilever_truss', water: true,
        name: 'NOOKSACK RIVER  NUGENTS CORNER', conf: 'douglas' },
      /* snapped to surveyed deck (was 16.30 — no OSM bridge flag there;
       * nearest real deck on the 542 centreline is ~MP 21.94) */
      { mp: 21.94, tol: 0.8, type: 'through_truss', water: true,
        name: 'NOOKSACK RIVER', conf: 'derived' },
      { mp: 31.00, tol: 0.6, type: 'through_truss', water: true,
        name: 'WARNICK  NORTH FORK NOOKSACK', conf: 'douglas' },
      /* the upper North Fork crossings: real bridges, but short steel spans
       * on concrete abutments rather than trusses */
      { mp: 46.61, tol: 0.6, type: 'steel_girder', water: true,
        name: 'NORTH FORK NOOKSACK  SHUKSAN', conf: 'derived' },
      { mp: 33.53, tol: 0.5, type: 'steel_girder', water: true,
        name: 'NORTH FORK NOOKSACK  GLACIER', conf: 'derived' },
      /* Eastbound from Graham's (33.59): few hundred feet → Gallup, few
       * hundred more → Glacier Creek, then FS station. Not a mile toward
       * Snowline. Twin short spans on the alluvial fan.
       * tol is wide enough to land on the measured North-Fork/Glacier deck
       * cluster at ~33.51 / 33.41 (track bridge flags) without sliding the
       * named signs a mile out toward Snowline. */
      { mp: 33.67, tol: 0.45, type: 'steel_girder', water: true,
        name: 'GALLUP CREEK', conf: 'douglas' },
      { mp: 33.74, tol: 0.45, type: 'steel_girder', water: true,
        name: 'GLACIER CREEK', conf: 'douglas' },
      { mp: 35.54, tol: 0.6, type: 'deck_truss', water: true,
        name: 'CANYON CREEK', conf: 'osm' },
      { mp: 31.40, tol: 0.6, type: 'concrete_girder', water: true,
        name: 'CORNELL CREEK', conf: 'osm' },
      { mp: 30.91, tol: 0.5, type: 'concrete_girder', water: true,
        name: 'BOULDER CREEK', conf: 'derived' },
      /* the Bellingham end is freeway ramp structure, not river crossing */
      { mp: 3.46, tol: 0.6, type: 'concrete_girder', water: false,
        name: 'SUNSET INTERCHANGE', conf: 'derived' },
      /* I-5 / SR-542: RIGHT BEFORE St Joe. Westbound succession is
       * Barkley south-side strip (car wash / home centre / drive-thrus) →
       * this deck → hospital district. Track bridge flags stamp MP 0.03–0.00.
       * Wider tol so the interchange never falls through to a culvert. */
      { mp: 0.03, tol: 0.85, type: 'concrete_girder', water: false,
        name: 'I-5 INTERCHANGE', conf: 'wsdot' }
    ],
    nooksack_sr9: [
      /* Van Zandt is the main South Fork deck on SR-9 (~78.2). A prior entry
       * at 76.10 had no deck within a mile and is retired as a phantom. */
      { mp: 78.21, tol: 0.8, type: 'through_truss', water: true,
        name: 'SOUTH FORK NOOKSACK  VAN ZANDT', conf: 'douglas' },
      { mp: 71.74, tol: 1.0, type: 'through_truss', water: true,
        name: 'SOUTH FORK NOOKSACK  ACME', conf: 'douglas' }
    ],
    harborview_i5: [
      /* ---- SKAGIT RIVER: the two big I-5 bridges between Burlington and
       * Mount Vernon. Dual parallel NB/SB structures in life; on our single
       * centreline they land as two long water decks ~1.3 mi apart. Both are
       * through-truss set pieces (2013 over-height collapse was on this
       * river). Snapped to surveyed decks on harborview_i5. */
      { mp: 228.20, tol: 0.8, type: 'through_truss', water: true,
        name: 'SKAGIT RIVER  NORTH', conf: 'record' },
      { mp: 226.88, tol: 0.6, type: 'through_truss', water: true,
        name: 'SKAGIT RIVER  SOUTH', conf: 'record' },
      { mp: 230.00, tol: 0.8, type: 'concrete_girder', water: true,
        name: 'COOK ROAD', conf: 'derived' },
      { mp: 209.23, tol: 1.0, type: 'through_truss', water: true,
        name: 'STILLAGUAMISH RIVER', conf: 'derived' },
      { mp: 203.99, tol: 1.0, type: 'steel_girder', water: true,
        name: 'ARLINGTON', conf: 'derived' },
      /* QUIL CEDA (Exit 200) — the big elevated structure just south of
       * Marysville / Tulalip. Long multi-span viaduct over Quilceda Creek and
       * the wetlands; NOT a truss (putting a Pratt here would read wrong).
       * Snapped to the 220 m deck at ~MP 199.91. */
      { mp: 199.91, tol: 0.8, type: 'viaduct', water: true,
        name: 'QUIL CEDA', conf: 'douglas' },
      /* Ebey / Steamboat / Snohomish delta — the long low column runs */
      { mp: 198.49, tol: 1.2, type: 'viaduct', water: true,
        name: 'EBEY SLOUGH', conf: 'derived' },
      { mp: 197.80, tol: 1.0, type: 'viaduct', water: true,
        name: 'SNOHOMISH RIVER', conf: 'derived' },
      { mp: 194.75, tol: 1.5, type: 'viaduct', water: true,
        name: 'EVERETT APPROACH', conf: 'derived' },
      /* ---- WSDOT WSBIS State Bridge Structures (On) — I-5 Seattle --------
       * Mileposts and names from the official inventory (RouteNumber 00005).
       * Long “VIADUCT” / “LAKEVIEW V” runs are continuous elevated freeway;
       * Ship Canal is the named navigation truss. conf: 'record'. */
      { mp: 168.34, tol: 1.0, type: 'cantilever_truss', water: true,
        name: 'LAKE WASHINGTON SHIP CANAL', conf: 'record' },
      { mp: 166.36, tol: 1.2, type: 'viaduct', water: false,
        name: 'DENNY WAY-LAKEVIEW VIADUCT', conf: 'record' },
      { mp: 167.35, tol: 0.8, type: 'viaduct', water: false,
        name: 'GALER-LAKEVIEW VIADUCT', conf: 'record' },
      { mp: 167.36, tol: 0.8, type: 'viaduct', water: false,
        name: 'EXP GALER-LAKEVIEW VIADUCT', conf: 'record' },
      { mp: 166.91, tol: 0.6, type: 'viaduct', water: false,
        name: 'NB LANES VIADUCT', conf: 'record' },
      { mp: 165.32, tol: 1.0, type: 'viaduct', water: false,
        name: 'NB VIADUCT STA 2195', conf: 'record' },
      { mp: 165.31, tol: 0.8, type: 'viaduct', water: false,
        name: 'SB VIADUCT STA 2195', conf: 'record' },
      { mp: 170.25, tol: 0.6, type: 'viaduct', water: false,
        name: 'I-5 OVER RAVENNA BLVD', conf: 'record' },
      { mp: 169.38, tol: 0.6, type: 'viaduct', water: false,
        name: 'EXP OVER RAVENNA BLVD', conf: 'record' },
      { mp: 172.76, tol: 0.5, type: 'concrete_girder', water: false,
        name: 'I-5 OVER NORTHGATE WAY', conf: 'record' },
      { mp: 164.80, tol: 0.5, type: 'viaduct', water: false,
        name: 'I-5 OVER KING-JACKSON ST', conf: 'record' },
      { mp: 164.62, tol: 0.4, type: 'concrete_girder', water: false,
        name: 'I-5 OVER DEARBORN ST', conf: 'record' }
    ],
    /* BC-99 into Vancouver. The Oak Street Bridge over the Fraser's north arm
     * is a steel truss and Douglas named it as the set piece of the run. */
    /* ---- RESCALED AFTER THE SPAN FIX ---------------------------------
     *
     * These mileposts were typed when peacearch_vgh ran on its raw 84 km of
     * borrowed centreline. v3.40 gave the stage a SPAN -- BC-99 is numbered in
     * kilometres from the border and the border to VGH is about 50 -- and
     * every entry beyond km 50 quietly became unreachable. Three of the four
     * here have been pointing off the end of the road ever since, so the game
     * has been crossing the North Arm on an anonymous viaduct.
     *
     * Nothing reported it because a crossing that never matches simply does
     * nothing. That is the whole reason the bridge census in harness_land now
     * counts them out loud every run.
     *
     * Rescaled by the same 50/84 ratio the span applied, then snapped to the
     * decks the builder actually flagged. The 1,840 m structure near the end
     * IS the Oak Street Bridge -- BC-99 crosses the Fraser's North Arm into
     * Vancouver on it, and there is nothing else on this route that long. */
    peacearch_vgh: [
      { mp: 47.5, tol: 2.5, type: 'cantilever_truss', water: true,
        name: 'OAK STREET BRIDGE', conf: 'douglas' },
      { mp: 39.1, tol: 3.0, type: 'viaduct', water: true,
        name: 'NORTH ARM APPROACH', conf: 'derived' },
      { mp: 27.0, tol: 3.0, type: 'steel_girder', water: true,
        name: 'DELTA SLOUGH', conf: 'derived' },
      { mp: 20.1, tol: 2.5, type: 'viaduct', water: false,
        name: 'KING GEORGE', conf: 'derived' }
    ],
    fraser_vgh: [
      /* PORT MANN. The old one was a steel arch, the current one is
       * cable-stayed; either way it is a long tall river crossing and not a
       * Pratt truss. Drawn as a viaduct with the centre span raised. */
      { mp: 71.36, tol: 4.0, type: 'cantilever_truss', water: true,
        name: 'PORT MANN BRIDGE', conf: 'record' },
      { mp: 105.92, tol: 6.0, type: 'cantilever_truss', water: true,
        name: 'OAK STREET BRIDGE', conf: 'douglas' },
      { mp: 54.38, tol: 3.0, type: 'viaduct', water: true,
        name: 'FRASER APPROACH', conf: 'derived' }
    ],
    lynden_vgh: [
      { mp: 75.78, tol: 4.0, type: 'cantilever_truss', water: true,
        name: 'PORT MANN BRIDGE', conf: 'record' },
      { mp: 110.34, tol: 6.0, type: 'cantilever_truss', water: true,
        name: 'OAK STREET BRIDGE', conf: 'douglas' },
      { mp: 58.78, tol: 3.0, type: 'viaduct', water: true,
        name: 'FRASER APPROACH', conf: 'derived' }
    ],
    i5_north_peacearch: [
      { mp: 274.5, tol: 2.0, type: 'concrete_girder', water: true,
        name: 'DAKOTA CREEK', conf: 'derived' },
      { mp: 266.0, tol: 2.0, type: 'concrete_girder', water: true,
        name: 'CALIFORNIA CREEK', conf: 'derived' }
    ],
    /* ---- SR-20 west: Sedro-Woolley → Deception Pass → NAS Whidbey --------
     *
     * WSDOT WSBIS State Bridge Structures (On), RouteNumber 00020:
     *   DECEPTION PASS  20/204  MP 41.81  length 976 ft  max span 550 ft
     *                           deck height 180 ft  year 1935
     *   CANOE PASS      20/207  MP 42.04  length 511 ft  max span 350 ft
     *                           deck height 180 ft  year 1935
     *   SR 20 OVER STATE PARK RD  20/116  MP 41.58  21 ft  year 1935
     *   SWINOMISH-D BERENTSON BR  20/211  MP 50.84  ~3545 ft  year 1981
     *
     * Twin steel arches open 31 July 1935 — the set piece of the Whidbey run.
     *
     * GUIDE STONES / CCC BOLLARD + LOG RAIL — authority is Omar W. Jepperson
     * et al., WSDOT, "Deception Pass Log Rail" (TRB 2005 / Nov 2004), plus
     * WSDOT Research Report 642.1. Douglas: Omar worked these for DOT; family
     * cub scouts at the Pass. Character-defining features from that paper:
     *   1) rock-and-mortar bollards  2) batter + shoulders  3) see over/under
     *   4) wood log rails  5) spacing ~18 ft  6) hand-crafted non-uniform
     *   7) log discontinuous at bollard centers  8) log on bollard shoulders
     *   9) log taper  10) non-uniform spacing
     * Replacement crashworthy design: log top 27", 12" Douglas fir, bollards
     * max 18 ft, intermediate pipe posts. Structure dims still WSDOT WSBIS. */
    skagit_sr20: [
      { mp: 41.81, tol: 0.35, type: 'steel_arch', water: true,
        name: 'DECEPTION PASS', conf: 'record',
        heightFt: 180, lengthFt: 976, maxSpanFt: 550, year: 1935,
        guideStones: true, stoneSpacingM: 5.49 },
      { mp: 42.04, tol: 0.30, type: 'steel_arch', water: true,
        name: 'CANOE PASS', conf: 'record',
        heightFt: 180, lengthFt: 511, maxSpanFt: 350, year: 1935,
        guideStones: true, stoneSpacingM: 5.49 },
      { mp: 41.58, tol: 0.20, type: 'slab', water: false,
        name: 'SR 20 OVER STATE PARK RD', conf: 'record' },
      { mp: 50.85, tol: 0.60, type: 'viaduct', water: true,
        name: 'SWINOMISH  D BERENTSON', conf: 'record' },
      { mp: 44.71, tol: 0.40, type: 'steel_girder', water: true,
        name: 'MEADOW CREEK', conf: 'record' },
      { mp: 49.86, tol: 0.40, type: 'concrete_girder', water: false,
        name: 'SR 20 OVER ABANDONED RR', conf: 'record' }
    ]
  };

  /* ---- typing rule --------------------------------------------------------
   *
   * Used when a span is not in the table -- which is most of them, because the
   * extract carries far more culverts and overpasses than landmarks.
   *
   * The WATER test is what separates a truss from a girder in the middle
   * lengths, and we can make it honestly: a bridge whose ground falls a long
   * way below the deck over a short lateral distance is crossing something
   * incised, which on this coast is a river. A freeway overpass sits barely
   * above the road it crosses. */
  function ruleType(lenM, divided, water, drop) {
    if (lenM < 18) return 'culvert';
    if (lenM < 35) return 'slab';
    if (divided) {
      /* Freeway elevated runs are viaducts (columns + box girder), not Pratts.
       * ≥90 m so continuous Seattle 170s/160s structure is one viaduct. */
      if (lenM >= 90) return 'viaduct';
      if (lenM >= 70) return 'steel_girder';
      return 'concrete_girder';
    }
    if (lenM >= 200) return 'cantilever_truss';
    if (lenM >= 90) return 'through_truss';
    /* the middle band: a river gets a truss, a road crossing gets a girder */
    if (lenM >= 55 && water) return 'through_truss';
    if (lenM >= 60) return 'steel_girder';
    if (drop > 14 && lenM >= 45) return 'deck_truss';
    return 'concrete_girder';
  }

  /** Resolve the crossing at [b0,b1] on this track to a type and a name. */
  function typeFor(track, b0, b1, drop) {
    var lenM = (b1 - b0 + 1) * track.step;
    var mp = track.milepostAt(b0 * track.step);
    var list = CROSSINGS[track.id];
    if (list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        /* ---- A LONG DECK'S CENTRE IS NOT ITS TYPED MILEPOST -----------
         *
         * The tolerance was compared against the deck's midpoint alone, so a
         * very long structure could sit entirely inside its own crossing and
         * still fail to match. Port Mann is the case: the measured deck is
         * 1,820 m centred at MP 66.38, the typed entry says 71.36 with a 4.0
         * mile tolerance, and it missed by about a mile -- so the longest
         * bridge in the game fell through to the generic rule and was drawn as
         * an anonymous viaduct.
         *
         * The typed milepost is DERIVED; the deck is MEASURED. So the window
         * is widened by half the deck's own length, which is the distance its
         * centre can legitimately sit from a point named on the approach. A
         * 40 m culvert gains 12 metres of slack; a 1.8 km river crossing gains
         * half a mile, which is exactly right because that is how far its
         * middle really is from either end. */
        var slack = (c.tol || 1.0) + (lenM / 1609.344) * 0.5;
        if (Math.abs(mp - c.mp) <= slack) {
          return {
            type: c.type, name: c.name, conf: c.conf,
            named: true, lenM: lenM, water: !!c.water,
            /* WSDOT extras (Deception Pass arch + guide stones, etc.) */
            heightFt: c.heightFt, lengthFt: c.lengthFt,
            maxSpanFt: c.maxSpanFt, year: c.year,
            guideStones: c.guideStones,
            stoneSpacingM: c.stoneSpacingM
          };
        }
      }
    }
    /* incised ground either side is the water test */
    var water = drop > 8;
    return { type: ruleType(lenM, !!track.divided, water, drop),
             name: null, conf: 'derived', named: false,
             lenM: lenM, water: water };
  }

  /* ---- the beam accumulator ----------------------------------------------
   *
   * One box between two world points, appended into a shared array. This is
   * the only primitive the whole file uses: a chord, a vertical, a diagonal, a
   * railing, a pier and a floor beam are all boxes between two points, and
   * building them from one routine is what keeps a five-hundred-member truss
   * to a single draw call.
   *
   * The frame is built from the member's own direction, so a diagonal is a
   * genuinely rotated box rather than a stretched axis-aligned one. */
  function Beams() {
    this.pos = [];
    /* GROUND LEVEL FOR WHATEVER IS BEING BUILT RIGHT NOW.
     *
     * A bridge is placed from world points that already carry their own
     * height, so it leaves this at zero. A BUILDING is not: it is naturally
     * described from its own footing upward -- "a 40 m tower" means 40 m above
     * the ground it stands on, not above sea level -- and threading a base
     * height through every parameter of every archetype in city.js would put
     * the same addition in a hundred places and get it wrong in one.
     *
     * So the base is state on the accumulator: set it to the ground height at
     * the plot, build the thing from zero, and every vertex lands where it
     * should. Without this a skyline sits at absolute zero and the whole city
     * is buried in, or floating over, the terrain. */
    this.baseY = 0;
  }

  /** Ground level for subsequent boxes. Returns the accumulator for chaining. */
  Beams.prototype.setBase = function (y) {
    this.baseY = y || 0;
    return this;
  };

  var _d = [0, 0, 0], _r = [0, 0, 0], _u = [0, 0, 0];

  /* How many members were refused for being non-finite. Read by the harness;
   * left on the instance so a future defect is visible rather than silent. */
  Beams.rejected = 0;

  Beams.prototype.box = function (x0, y0, z0, x1, y1, z1, w, h) {
    /* THE CORNER FORM (2026-09-17). city.js's house kit and a few older
     * archetypes call box(x0,y0,z0, x1,y1,z1) with two opposite CORNERS and
     * no section, the way an axis-aligned box accumulator would take it.
     * Here that arrived as w = h = undefined, failed the finiteness guard
     * below and drew NOTHING -- every dwelling on every road, silently.
     * A six-argument call is now built as the axis-aligned box it means:
     * a member along the box's longest horizontal axis with the other two
     * extents as its section. */
    if (w === undefined && h === undefined) {
      var ax = Math.abs(x1 - x0), az = Math.abs(z1 - z0), ay = Math.abs(y1 - y0);
      var cy = (y0 + y1) * 0.5;
      if (ax >= az) return this.box(Math.min(x0, x1), cy, (z0 + z1) * 0.5,
                                    Math.max(x0, x1), cy, (z0 + z1) * 0.5, az, ay);
      return this.box((x0 + x1) * 0.5, cy, Math.min(z0, z1),
                      (x0 + x1) * 0.5, cy, Math.max(z0, z1), ax, ay);
    }
    y0 += this.baseY;
    y1 += this.baseY;
    var dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    var L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    /* ---- `L < 1e-4` WAS THE BUG, AND IT IS THE PROJECT'S OWN FIELD NOTE --
     *
     * `THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN.
     * The "position" attribute is likely to have NaN values.`
     *
     * Traced to here: every one of the four poisoned geometries in a session
     * was built by Beams.geometry() out of this accumulator.
     *
     * If ANY of the eight arguments arrives non-finite, L is NaN — and
     * `NaN < 1e-4` is FALSE, so the degenerate-member guard did not fire. The
     * member was built anyway: `_d = NaN / NaN`, and thirty-six NaN vertices
     * went into the shared position array. One bad member is enough to take
     * the WHOLE bridge with it, because they all accumulate into one buffer,
     * and a NaN bounding sphere fails every frustum comparison — so three.js
     * printed that error once per frame for the rest of the session.
     *
     * This is exactly the failure NATIVE_WASM_3D_PLAYBOOK already wrote down
     * after the `Track.n` / `Track.count` incident: *"in JS a missing property
     * is not an error, it is a slow leak of NaN into every guard written with
     * `<` or `>`."* The guard was written with `<`. It has been written that
     * way here since bridges existed, so this predates v6.57 — a v6.56 build
     * produces the same four NaN geometries at the same place on SR-542.
     *
     * The fix is the inverted comparison, which is TRUE for NaN, plus an
     * explicit finiteness test on the inputs so the reason is named rather
     * than inferred. A refused member draws nothing; a poisoned one destroys
     * a bridge. */
    if (!(L >= 1e-4) ||
        !(isFinite(x0) && isFinite(y0) && isFinite(z0) &&
          isFinite(x1) && isFinite(y1) && isFinite(z1) &&
          isFinite(w) && isFinite(h))) {
      if (!isFinite(L)) Beams.rejected++;
      return;
    }
    _d[0] = dx / L; _d[1] = dy / L; _d[2] = dz / L;

    /* a reference up that is never parallel to the member */
    var ux = 0, uy = 1, uz = 0;
    if (Math.abs(_d[1]) > 0.985) { ux = 0; uy = 0; uz = 1; }
    /* right = d x up */
    _r[0] = _d[1] * uz - _d[2] * uy;
    _r[1] = _d[2] * ux - _d[0] * uz;
    _r[2] = _d[0] * uy - _d[1] * ux;
    var rl = Math.sqrt(_r[0] * _r[0] + _r[1] * _r[1] + _r[2] * _r[2]) || 1;
    _r[0] /= rl; _r[1] /= rl; _r[2] /= rl;
    /* up2 = right x d */
    _u[0] = _r[1] * _d[2] - _r[2] * _d[1];
    _u[1] = _r[2] * _d[0] - _r[0] * _d[2];
    _u[2] = _r[0] * _d[1] - _r[1] * _d[0];

    var hw = w * 0.5, hh = h * 0.5;
    var c = new Array(24);
    var n = 0;
    for (var e = 0; e < 2; e++) {
      var bx = e ? x1 : x0, by = e ? y1 : y0, bz = e ? z1 : z0;
      for (var s = -1; s <= 1; s += 2) {
        for (var t2 = -1; t2 <= 1; t2 += 2) {
          c[n++] = bx + _r[0] * hw * s + _u[0] * hh * t2;
          c[n++] = by + _r[1] * hw * s + _u[1] * hh * t2;
          c[n++] = bz + _r[2] * hw * s + _u[2] * hh * t2;
        }
      }
    }
    /* corner index layout: 0..3 at p0 (s,t = --,-+,+-,++), 4..7 at p1 */
    var F = Beams.FACES;
    var P = this.pos;
    for (var f = 0; f < F.length; f += 3) {
      for (var v = 0; v < 3; v++) {
        var ci = F[f + v] * 3;
        P.push(c[ci], c[ci + 1], c[ci + 2]);
      }
    }
  };

  /* twelve triangles of a box, wound outward */
  Beams.FACES = [
    0, 1, 3, 0, 3, 2,        // p0 cap
    4, 7, 5, 4, 6, 7,        // p1 cap
    0, 4, 5, 0, 5, 1,        // s=-1 side
    2, 3, 7, 2, 7, 6,        // s=+1 side
    0, 2, 6, 0, 6, 4,        // t=-1 side
    1, 5, 7, 1, 7, 3         // t=+1 side
  ];

  Beams.prototype.geometry = function () {
    if (!this.pos.length) return null;
    /* SECOND FENCE. box() now refuses non-finite members, so nothing should
     * reach here — but this buffer is the thing three.js actually complained
     * about, and a bridge that silently disappears is a far smaller fault
     * than one that blanks the frustum test for every object in the scene.
     * Cheap: one pass over an array that is about to be copied anyway. */
    var p = this.pos;
    for (var i = 0; i < p.length; i++) {
      if (!isFinite(p[i])) { Beams.rejected++; return null; }
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position',
      new T.BufferAttribute(new Float32Array(p), 3));
    g.computeVertexNormals();
    return g;
  };

  /* ---- the builders -------------------------------------------------------
   *
   * `at(stationF, lateral, dz)` returns a world point on the same spline the
   * rig rides, so a bridge cannot part company with its own road.
   *
   * `B` is a bundle of accumulators, one per material:
   *   B.steel  the structural steel: chords, verticals, diagonals, girders
   *   B.conc   concrete: piers, abutments, parapets, pier caps
   *   B.rail   railing and light standards
   */
  var HALF_TWO_LANE = 6.2; // deck half width, outside the shoulders (two-lane)
  var HALF = HALF_TWO_LANE;
  /* THE DECK IS AS WIDE AS THE ROAD IT CARRIES (2026-09-17). Douglas, I-5
   * northbound out of Seattle in the 7.72 EXE: "rails and other objects on
   * the freeway that shouldn't be, as if it was a 2-lane road". Every deck
   * and railing here was laid at the two-lane HALF, so on six lanes each
   * way the parapet stood in the second lane. On a divided stage the half
   * now comes from the carriageway the renderer draws -- the LANE_BANDS
   * lane count at the span, plus the freeway shoulder -- and nothing else
   * in this file changed: HALF is set per crossing before it is built and
   * restored after, so every span type inherits the width. */
  function deckHalfFor(track, b0, b1) {
    if (!track || !track.divided) return HALF_TWO_LANE;
    var R = global.AidRender, D = R && R.DIV;
    var lane = (D && D.lane) || 3.66, nl = 3;
    if (D && D.lanesAt && track.milepostAt) {
      var mp = track.milepostAt(((b0 + b1) / 2) * track.step);
      nl = D.lanesAt(track.id, mp);
      if (!(nl >= 2 && nl <= 8)) nl = 3;
    }
    /* your carriageway: lanes each way about lateral 0, plus the 3.6 m
     * shoulder the kernel is told about, plus the parapet's own stand-off */
    return Math.max(HALF_TWO_LANE, lane * nl * 0.5 + 3.6 + 0.6);
  }

  /* Deck edge girders and railing, which every type has. `deep` is the girder
   * depth: a slab is shallow, a plate-girder span is a metre and a half. */
  function deckAndRail(B, at, b0, b1, deep, solidParapet) {
    for (var k = b0; k < b1; k++) {
      for (var sgn = -1; sgn <= 1; sgn += 2) {
        var p0 = at(k, sgn * HALF, -0.28);
        var p1 = at(k + 1, sgn * HALF, -0.28);

        if (solidParapet) {
          /* a concrete parapet: a solid wall, which is what a slab bridge or
           * a culvert has instead of an open railing */
          B.conc.box(p0.x, p0.y + 0.42, p0.z, p1.x, p1.y + 0.42, p1.z,
                     0.34, 0.90);
        } else {
          B.rail.box(p0.x, p0.y + 1.02, p0.z, p1.x, p1.y + 1.02, p1.z,
                     0.12, 0.14);
          B.rail.box(p0.x, p0.y + 0.60, p0.z, p1.x, p1.y + 0.60, p1.z,
                     0.09, 0.09);
          if ((k - b0) % 2 === 0) {
            B.rail.box(p0.x, p0.y + 0.10, p0.z, p0.x, p0.y + 1.06, p0.z,
                       0.11, 0.11);
          }
        }
        /* the edge girder: what makes the deck read as CARRIED rather than as
         * a road that happens to be in the air */
        if (deep > 0) {
          B.steel.box(p0.x, p0.y - deep * 0.5 - 0.30, p0.z,
                      p1.x, p1.y - deep * 0.5 - 0.30, p1.z, 0.42, deep);
        }
      }
      /* floor beam across, at every other station */
      if ((k - b0) % 2 === 0 && deep > 0) {
        var cl = at(k, -HALF, -0.30 - deep * 0.55);
        var cr = at(k, HALF, -0.30 - deep * 0.55);
        B.steel.box(cl.x, cl.y, cl.z, cr.x, cr.y, cr.z, 0.30, 0.34);
      }
    }
  }

  /** Abutments: the concrete the deck lands on at each bank. */
  function abutments(B, at, b0, b1) {
    for (var e = 0; e < 2; e++) {
      var k = e ? b1 : b0;
      for (var sgn = -1; sgn <= 1; sgn += 2) {
        var p = at(k, sgn * (HALF + 0.9), -0.4);
        B.conc.box(p.x, p.y - 3.2, p.z, p.x, p.y + 0.4, p.z, 1.5, 6.8);
      }
      var c = at(k, 0, -1.5);
      B.conc.box(c.x, c.y - 2.4, c.z, c.x, c.y, c.z, HALF * 2 + 1.4, 5.0);
    }
  }

  /** Piers dropped to whatever is beneath, with a cap beam across them. */
  function piers(B, at, track, b0, b1, everyM, columnR, capped) {
    var every = Math.max(1, Math.round(everyM / track.step));
    for (var pk = b0 + every; pk < b1; pk += every) {
      var mid = at(pk, 0, -1.6);
      var gnd = track.groundAt(pk, 0);
      /* how far down to the ground under the deck, with a floor so a culvert
       * still gets a stub rather than nothing */
      var drop = Math.max(3.0, -gnd + 3.2);
      for (var ps = -1; ps <= 1; ps += 2) {
        var lat = ps * (HALF - 1.8);
        var top = at(pk, lat, -1.9);
        B.conc.box(top.x, top.y - drop, top.z, top.x, top.y, top.z,
                   columnR * 2, columnR * 2);
      }
      if (capped) {
        var cl = at(pk, -(HALF - 0.4), -1.7);
        var cr = at(pk, HALF - 0.4, -1.7);
        B.conc.box(cl.x, cl.y, cl.z, cr.x, cr.y, cr.z, 1.2, 1.1);
      }
      /* a waterline plinth, so a pier in a river looks founded */
      B.conc.box(mid.x, mid.y - drop, mid.z, mid.x, mid.y - drop + 1.1, mid.z,
                 HALF * 1.4, 1.1);
    }
  }

  /* --- THE THROUGH TRUSS ---------------------------------------------------
   *
   * The set piece, and the one thing this whole rewrite exists to deliver.
   *
   * A Pratt through truss, which is what almost every steel river crossing in
   * Washington built between 1910 and 1960 is:
   *
   *   - the carriageway runs between the two trusses, at BOTTOM CHORD level
   *   - verticals at each panel point, in compression, drawn heavier
   *   - diagonals sloping DOWN TOWARD THE CENTRE, in tension, drawn lighter.
   *     That direction is the definition of a Pratt and it is the difference
   *     a person who knows bridges will notice immediately.
   *   - a top chord tying the panel heads together
   *   - SWAY BRACING overhead: an X between the top chords at every panel, so
   *     you drive through a lattice ceiling. This is the single most
   *     characteristic thing about being on a through truss.
   *   - a PORTAL FRAME at each end -- a deeper inclined member across the top
   *     with knee braces down to the end posts. It is the gateway you drive
   *     through, and it is what makes the crossing an event.
   *   - gusset plates at every panel point
   *
   * Truss depth is span/6, capped, which is the ordinary proportion.
   */
  function throughTruss(B, at, track, b0, b1, opts) {
    opts = opts || {};
    var lenM = (b1 - b0 + 1) * track.step;
    var depth = Math.max(6.0, Math.min(opts.depth || 22.0, lenM / 6.0));
    var panelM = Math.max(6.0, Math.min(10.0, lenM / 8));
    var panel = Math.max(1, Math.round(panelM / track.step));
    var lat = HALF - 0.35;

    /* panel points along the span */
    var nodes = [];
    for (var k = b0; k <= b1; k += panel) nodes.push(k);
    if (nodes[nodes.length - 1] !== b1) nodes.push(b1);
    var N = nodes.length;
    if (N < 3) return;
    var mid = (N - 1) / 2;

    for (var s = -1; s <= 1; s += 2) {
      for (var i = 0; i < N; i++) {
        var k0 = nodes[i];
        var lo0 = at(k0, s * lat, -0.10);
        /* CAMBER: the top chord of a real truss is not flat -- it rises
         * toward mid-span. A Parker truss makes that explicit and even a
         * parallel-chord Pratt is cambered. One multiply, and it is the
         * difference between a bridge and a scaffold. */
        var camber = opts.parallel ? 1.0
          : (0.62 + 0.38 * Math.sin(Math.PI * (i / (N - 1))));
        var hi0 = at(k0, s * lat, -0.10 + depth * camber);

        /* vertical post -- heavier, it is in compression */
        var isEnd = (i === 0 || i === N - 1);
        B.steel.box(lo0.x, lo0.y, lo0.z, hi0.x, hi0.y, hi0.z,
                    isEnd ? 0.52 : 0.34, isEnd ? 0.52 : 0.34);
        /* gusset plate at the panel point */
        B.steel.box(lo0.x, lo0.y - 0.1, lo0.z, lo0.x, lo0.y + 0.7, lo0.z,
                    0.60, 0.62);

        if (i === N - 1) continue;
        var k1 = nodes[i + 1];
        var lo1 = at(k1, s * lat, -0.10);
        var camber1 = opts.parallel ? 1.0
          : (0.62 + 0.38 * Math.sin(Math.PI * ((i + 1) / (N - 1))));
        var hi1 = at(k1, s * lat, -0.10 + depth * camber1);

        /* bottom chord: heavy, it carries the deck */
        B.steel.box(lo0.x, lo0.y, lo0.z, lo1.x, lo1.y, lo1.z, 0.44, 0.52);
        /* top chord */
        B.steel.box(hi0.x, hi0.y, hi0.z, hi1.x, hi1.y, hi1.z, 0.42, 0.46);

        /* THE PRATT DIAGONAL. In each half of the span it slopes down toward
         * mid-span: on the left half from the top of the near panel point to
         * the bottom of the far one, and mirrored on the right half. Get this
         * backwards and you have drawn a Howe truss instead. */
        if (i < mid) {
          B.steel.box(hi0.x, hi0.y, hi0.z, lo1.x, lo1.y, lo1.z, 0.26, 0.30);
        } else {
          B.steel.box(lo0.x, lo0.y, lo0.z, hi1.x, hi1.y, hi1.z, 0.26, 0.30);
        }
      }
    }

    /* --- overhead sway bracing, every panel ----------------------------- */
    for (var j = 0; j < N - 1; j++) {
      var ka = nodes[j], kb = nodes[j + 1];
      var ca = opts.parallel ? 1.0
        : (0.62 + 0.38 * Math.sin(Math.PI * (j / (N - 1))));
      var cb = opts.parallel ? 1.0
        : (0.62 + 0.38 * Math.sin(Math.PI * ((j + 1) / (N - 1))));
      var al = at(ka, -lat, -0.10 + depth * ca);
      var ar = at(ka, lat, -0.10 + depth * ca);
      var bl = at(kb, -lat, -0.10 + depth * cb);
      var br = at(kb, lat, -0.10 + depth * cb);
      /* the strut across */
      B.steel.box(al.x, al.y, al.z, ar.x, ar.y, ar.z, 0.30, 0.32);
      /* and the X between this panel and the next */
      B.steel.box(al.x, al.y, al.z, br.x, br.y, br.z, 0.17, 0.19);
      B.steel.box(ar.x, ar.y, ar.z, bl.x, bl.y, bl.z, 0.17, 0.19);
    }

    /* --- THE PORTAL FRAMES ---------------------------------------------- */
    for (var e2 = 0; e2 < 2; e2++) {
      var ke = e2 ? b1 : b0;
      var cE = opts.parallel ? 1.0 : 0.62;
      var pl = at(ke, -lat, -0.10 + depth * cE);
      var pr = at(ke, lat, -0.10 + depth * cE);
      /* the deep portal strut -- the thing you actually drive under */
      B.steel.box(pl.x, pl.y - 0.30, pl.z, pr.x, pr.y - 0.30, pr.z, 0.55, 1.30);
      /* knee braces down the end posts, at 45 degrees */
      var kneeD = Math.min(3.4, depth * 0.30);
      var kl = at(ke, -lat, -0.10 + depth * cE - kneeD);
      var kr = at(ke, lat, -0.10 + depth * cE - kneeD);
      var il = at(ke, -lat + 2.1, -0.10 + depth * cE - 0.4);
      var ir = at(ke, lat - 2.1, -0.10 + depth * cE - 0.4);
      B.steel.box(kl.x, kl.y, kl.z, il.x, il.y, il.z, 0.28, 0.34);
      B.steel.box(kr.x, kr.y, kr.z, ir.x, ir.y, ir.z, 0.28, 0.34);
      /* the name plate boss over the centre of the portal */
      var pc = at(ke, 0, -0.10 + depth * cE + 0.55);
      B.steel.box(pc.x, pc.y, pc.z, pc.x, pc.y + 0.75, pc.z, 2.6, 0.75);
    }
  }

  /* --- DECK TRUSS: the same lattice, hung BELOW the carriageway ----------- */
  function deckTruss(B, at, track, b0, b1) {
    var lenM = (b1 - b0 + 1) * track.step;
    var depth = Math.max(4.0, Math.min(16.0, lenM / 7.0));
    var panel = Math.max(1, Math.round(Math.min(9.0, lenM / 7) / track.step));
    var lat = HALF - 0.6;
    var nodes = [];
    for (var k = b0; k <= b1; k += panel) nodes.push(k);
    if (nodes[nodes.length - 1] !== b1) nodes.push(b1);
    var N = nodes.length;
    if (N < 3) return;
    var mid = (N - 1) / 2;

    for (var s = -1; s <= 1; s += 2) {
      for (var i = 0; i < N; i++) {
        var k0 = nodes[i];
        var up0 = at(k0, s * lat, -0.9);
        var dn0 = at(k0, s * (lat - 1.0), -0.9 - depth);
        B.steel.box(up0.x, up0.y, up0.z, dn0.x, dn0.y, dn0.z, 0.30, 0.32);
        if (i === N - 1) continue;
        var k1 = nodes[i + 1];
        var up1 = at(k1, s * lat, -0.9);
        var dn1 = at(k1, s * (lat - 1.0), -0.9 - depth);
        B.steel.box(up0.x, up0.y, up0.z, up1.x, up1.y, up1.z, 0.40, 0.44);
        B.steel.box(dn0.x, dn0.y, dn0.z, dn1.x, dn1.y, dn1.z, 0.40, 0.46);
        if (i < mid) {
          B.steel.box(up0.x, up0.y, up0.z, dn1.x, dn1.y, dn1.z, 0.24, 0.26);
        } else {
          B.steel.box(dn0.x, dn0.y, dn0.z, up1.x, up1.y, up1.z, 0.24, 0.26);
        }
      }
    }
    /* lateral bracing across the bottom, which is what you see from the bank */
    for (var j = 0; j < N - 1; j++) {
      var la = at(nodes[j], -(lat - 1.0), -0.9 - depth);
      var ra = at(nodes[j], lat - 1.0, -0.9 - depth);
      var lb = at(nodes[j + 1], -(lat - 1.0), -0.9 - depth);
      var rb = at(nodes[j + 1], lat - 1.0, -0.9 - depth);
      B.steel.box(la.x, la.y, la.z, ra.x, ra.y, ra.z, 0.26, 0.28);
      B.steel.box(la.x, la.y, la.z, rb.x, rb.y, rb.z, 0.15, 0.17);
      B.steel.box(ra.x, ra.y, ra.z, lb.x, lb.y, lb.z, 0.15, 0.17);
    }
  }

  /* --- VIADUCT: tall columns, continuous box girder, nothing overhead -----
   *
   * This is the continuous elevated freeway Douglas wants through the Seattle
   * 170s/160s: not a through-truss, not a short overpass — a long concrete
   * box on hammerhead bents, the road high above the streets. On a DIVIDED
   * stage the bent is a pair of columns (one under each carriageway half)
   * with a continuous cap, which is how real multi-lane elevated I-5 reads. */
  function viaduct(B, at, track, b0, b1) {
    var divided = !!(track && track.divided);
    var every = Math.max(2, Math.round((divided ? 32 : 38) / track.step));
    var halfW = divided ? HALF * 1.15 : HALF;
    for (var pk = b0 + every; pk < b1; pk += every) {
      var gnd = track.groundAt(pk, 0);
      /* drop from deck to street / ground under the structure */
      var drop = Math.max(5.0, -gnd + 6.0);
      if (drop > 55) drop = 55;   /* cap absurd Ship Canal pier heights in mesh */

      if (divided) {
        /* dual columns under each half + continuous hammerhead */
        for (var s = -1; s <= 1; s += 2) {
          var colLat = s * (halfW * 0.42);
          var topC = at(pk, colLat, -2.8);
          B.conc.box(topC.x, topC.y - drop, topC.z,
                     topC.x, topC.y, topC.z, 2.0, 2.0);
          /* flared base on the ground */
          B.conc.box(topC.x, topC.y - drop, topC.z,
                     topC.x, topC.y - drop + 1.6, topC.z, 3.2, 2.4);
        }
        var cl = at(pk, -halfW + 0.4, -2.2);
        var cr = at(pk, halfW - 0.4, -2.2);
        B.conc.box(cl.x, cl.y, cl.z, cr.x, cr.y, cr.z, 2.4, 1.8);
      } else {
        var top = at(pk, 0, -2.6);
        B.conc.box(top.x, top.y - drop, top.z, top.x, top.y, top.z, 2.3, 2.3);
        var cl2 = at(pk, -(HALF - 0.5), -2.2);
        var cr2 = at(pk, HALF - 0.5, -2.2);
        B.conc.box(cl2.x, cl2.y, cl2.z, cr2.x, cr2.y, cr2.z, 2.0, 1.5);
        B.conc.box(top.x, top.y - drop, top.z, top.x, top.y - drop + 1.4, top.z,
                   4.4, 1.4);
      }
    }
    /* continuous box girder under the deck — the long elevated "bridge" tell */
    var girderW = divided ? halfW * 1.7 : HALF * 1.5;
    var girderD = divided ? 3.2 : 2.6;
    for (var k = b0; k < b1; k++) {
      var p0 = at(k, 0, -2.4);
      var p1 = at(k + 1, 0, -2.4);
      B.conc.box(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, girderW, girderD);
      /* edge beams so the deck reads thick from the street below */
      if (divided) {
        for (var e = -1; e <= 1; e += 2) {
          var e0 = at(k, e * (halfW - 0.6), -1.6);
          var e1 = at(k + 1, e * (halfW - 0.6), -1.6);
          B.conc.box(e0.x, e0.y, e0.z, e1.x, e1.y, e1.z, 1.1, 1.4);
        }
      }
    }
  }

  /* --- CANTILEVER TRUSS: deck truss approaches, through truss centre ------ */
  function cantileverTruss(B, at, track, b0, b1) {
    var n = b1 - b0;
    var a = b0 + Math.round(n * 0.34);
    var b = b0 + Math.round(n * 0.66);
    /* the approaches ride on a deck truss, so the road is open to the sky */
    deckTruss(B, at, track, b0, a);
    deckTruss(B, at, track, b, b1);
    /* and the navigation span rises into a full through truss */
    throughTruss(B, at, track, a, b, { depth: 26.0 });
    /* the two main towers where the cantilevers meet the anchor arms */
    for (var e = 0; e < 2; e++) {
      var k = e ? b : a;
      for (var s = -1; s <= 1; s += 2) {
        var lo = at(k, s * (HALF - 0.35), -1.2);
        var hi = at(k, s * (HALF - 0.35), 30.0);
        B.steel.box(lo.x, lo.y, lo.z, hi.x, hi.y, hi.z, 0.85, 0.85);
      }
      var tl = at(k, -(HALF - 0.35), 29.0);
      var tr = at(k, HALF - 0.35, 29.0);
      B.steel.box(tl.x, tl.y, tl.z, tr.x, tr.y, tr.z, 0.60, 0.70);
    }
  }

  /* --- STEEL ARCH: Deception Pass / Canoe Pass -----------------------------
   *
   * Two separate historic spans on SR-20 (WSDOT 20/204 + 20/207, 1935):
   * a deep steel arch under the deck with hangers, heavy edge girders, and
   * the stone-faced concrete pylons that bookend each arch. Deck is ~180 ft
   * above the Pass. Not a through-truss: you drive ON TOP of the arch with
   * open sky, which is the whole experience of crossing Deception Pass.
   *
   * `opts.heightM` defaults from WSDOT MaxBridgeHeightFeet (180 ft → 55 m)
   * when available; otherwise span-derived. */
  function steelArch(B, at, track, b0, b1, opts) {
    opts = opts || {};
    var lenM = (b1 - b0 + 1) * track.step;
    /* Rise of the arch BELOW the deck — the Pass drops ~50+ m to water. */
    var rise = opts.heightM || Math.max(28.0, Math.min(58.0, lenM * 0.18));
    var lat = HALF - 0.45;
    var N = Math.max(10, Math.min(36, Math.round(lenM / 8)));
    var nodes = [];
    for (var i = 0; i <= N; i++) {
      nodes.push(b0 + Math.round((b1 - b0) * (i / N)));
    }
    if (nodes[nodes.length - 1] !== b1) nodes[nodes.length - 1] = b1;

    /* Dual arch ribs (one each side of the roadway). Equation: y = -rise * sin(π t)
     * relative to deck, so midspan hangs deepest into the canyon. */
    for (var s = -1; s <= 1; s += 2) {
      for (var j = 0; j < nodes.length - 1; j++) {
        var t0 = j / (nodes.length - 1);
        var t1 = (j + 1) / (nodes.length - 1);
        var y0 = -rise * Math.sin(Math.PI * t0);
        var y1 = -rise * Math.sin(Math.PI * t1);
        var a0 = at(nodes[j], s * lat, y0 - 0.4);
        var a1 = at(nodes[j + 1], s * lat, y1 - 0.4);
        /* main rib — heavy box, the silhouette from the water */
        B.steel.box(a0.x, a0.y, a0.z, a1.x, a1.y, a1.z, 0.72, 0.95);
        /* upper chord / spandrel rail at deck level */
        var u0 = at(nodes[j], s * lat, -0.55);
        var u1 = at(nodes[j + 1], s * lat, -0.55);
        B.steel.box(u0.x, u0.y, u0.z, u1.x, u1.y, u1.z, 0.38, 0.48);
        /* hangers from deck to arch (skip near abutments where arch is shallow) */
        if (t0 > 0.06 && t0 < 0.94 && (j % 1 === 0)) {
          B.steel.box(u0.x, u0.y, u0.z, a0.x, a0.y, a0.z, 0.16, 0.16);
        }
      }
      /* cross-bracing between ribs at a few stations under the deck */
    }
    for (var c = 2; c < nodes.length - 2; c += 2) {
      var tc = c / (nodes.length - 1);
      var yc = -rise * Math.sin(Math.PI * tc);
      var cl = at(nodes[c], -lat, yc - 0.4);
      var cr = at(nodes[c], lat, yc - 0.4);
      B.steel.box(cl.x, cl.y, cl.z, cr.x, cr.y, cr.z, 0.28, 0.32);
      /* X brace one bay forward when room */
      if (c + 1 < nodes.length - 1) {
        var t2 = (c + 1) / (nodes.length - 1);
        var y2 = -rise * Math.sin(Math.PI * t2);
        var nl = at(nodes[c + 1], -lat, y2 - 0.4);
        var nr = at(nodes[c + 1], lat, y2 - 0.4);
        B.steel.box(cl.x, cl.y, cl.z, nr.x, nr.y, nr.z, 0.14, 0.14);
        B.steel.box(cr.x, cr.y, cr.z, nl.x, nl.y, nl.z, 0.14, 0.14);
      }
    }

    /* Stone-faced concrete pylons at each abutment — the "towers" that make
     * the Pass read as a monument, not just a deck. */
    for (var e = 0; e < 2; e++) {
      var k = e ? b1 : b0;
      for (var ps = -1; ps <= 1; ps += 2) {
        var base = at(k, ps * (HALF + 1.1), -0.5);
        var gnd = track.groundAt(k, ps * (HALF + 1.1));
        var drop = Math.max(8.0, Math.min(rise + 6.0, -gnd + 4.0));
        /* tapered pier: wide foot, tall shaft, cap at deck */
        B.conc.box(base.x, base.y - drop, base.z,
                   base.x, base.y + 1.6, base.z, 2.4, 2.6);
        B.conc.box(base.x, base.y + 0.2, base.z,
                   base.x, base.y + 3.4, base.z, 1.6, 1.8);
        /* cap / entablature */
        B.conc.box(base.x, base.y + 3.2, base.z,
                   base.x, base.y + 4.2, base.z, 2.2, 2.0);
      }
      /* abutment wall under the deck seat */
      var mid = at(k, 0, -1.8);
      var g0 = track.groundAt(k, 0);
      var d0 = Math.max(6.0, Math.min(rise * 0.55, -g0 + 3.0));
      B.conc.box(mid.x, mid.y - d0, mid.z, mid.x, mid.y + 0.6, mid.z,
                 HALF * 2.4, 5.0);
    }
  }

  /* --- CCC STONE BOLLARD + LOG RAIL (Deception Pass) ---------------------
   *
   * Authority: Omar W. Jepperson, W. Williams, R. Albin, D.L. Bullard Jr.,
   * "Deception Pass Log Rail", WSDOT / Texas Transportation Institute,
   * November 2004 (TRB 2005). Also WSDOT Research Report 642.1.
   * Cached: tools/geo/cache/wsdot_docs/DeceptionPass_LogRail_Jepperson_2004.pdf
   *
   * Douglas: Omar worked these for DOT; cub scouts at the Pass. These are the
   * roadside "guide stones" — rock-and-mortar bollards with wood log rails
   * that CCC built along SR-20 through the park in the mid-1930s, not thin
   * concrete balusters on the steel arch deck.
   *
   * Character-defining features (Jepperson et al., listed as 1–10):
   *   rock-and-mortar bollards; batter + shoulders; see over & under rail;
   *   wood log rails; spacing ~18 ft; hand-crafted non-uniformity; log
   *   discontinuous at bollard centers; log sits on shoulders; log taper;
   *   non-uniform spacing.
   *
   * Crashworthy replacement dims from the same paper:
   *   top of log 27" (0.686 m); 12" diameter Douglas fir; bollards max 18 ft
   *   with intermediate pipe post; stone fascia over concrete core.
   */
  var FT_M = 0.3048;
  var BOLLARD_SPACING_M = 18.0 * FT_M;   /* ~5.49 m — Jepperson feature 5 */
  var LOG_TOP_M = 27.0 * FT_M;           /* 0.686 m — replacement design */
  var LOG_DIA_M = 12.0 * FT_M;           /* 0.305 m */

  /** One CCC-style stone bollard: battered shaft, shoulders for the log seat. */
  function cccStoneBollard(B, at, st, lat, seed) {
    /* non-uniform hand-crafted look: seed perturbs width slightly */
    var j = ((seed * 1103515245 + 12345) >>> 0) / 4294967296;
    var baseW = 0.62 + j * 0.10;
    var topW = 0.42 + j * 0.06;
    var shoulderY = LOG_TOP_M - LOG_DIA_M * 0.55;  /* log sits on shoulders */
    var p = at(st, lat, 0.02);
    /* foundation plinth */
    B.conc.box(p.x, p.y - 0.15, p.z,
               p.x, p.y + 0.12, p.z, baseW * 1.15, baseW * 1.15);
    /* battered shaft — three stacked boxes (rock-and-mortar mass) */
    var y0 = p.y + 0.08;
    B.conc.box(p.x, y0, p.z,
               p.x, y0 + shoulderY * 0.40, p.z, baseW, baseW);
    B.conc.box(p.x, y0 + shoulderY * 0.35, p.z,
               p.x, y0 + shoulderY * 0.72, p.z,
               (baseW + topW) * 0.5, (baseW + topW) * 0.5);
    B.conc.box(p.x, y0 + shoulderY * 0.65, p.z,
               p.x, y0 + shoulderY, p.z, topW, topW);
    /* shoulders — the seat the log rests on (character feature 2 & 8) */
    var shW = topW + 0.22;
    var shH = 0.14;
    B.conc.box(p.x, y0 + shoulderY - 0.02, p.z,
               p.x, y0 + shoulderY + shH, p.z, shW, shW);
    /* low cap above the log cradle */
    B.conc.box(p.x, y0 + shoulderY + shH, p.z,
               p.x, y0 + shoulderY + shH + 0.12, p.z,
               topW * 0.9, topW * 0.9);
  }

  /** Thin intermediate pipe post (replacement design) between bollards. */
  function interPipePost(B, at, st, lat) {
    var p = at(st, lat, 0.02);
    var h = LOG_TOP_M - 0.08;
    /* 6" pipe in the final Jepperson design */
    B.steel.box(p.x, p.y, p.z, p.x, p.y + h, p.z, 0.15, 0.15);
  }

  /**
   * Log rail segment between two stations. Wood is drawn as concrete-warm
   * steel-backed timber (we only have steel/conc/rail materials); use steel
   * for the log mass so it reads darker than the stone bollards.
   */
  function logRailSpan(B, at, st0, st1, lat) {
    var logR = LOG_DIA_M * 0.5;
    var y = LOG_TOP_M - logR;
    /* slight taper: far end a touch thinner (character feature 9) */
    var a = at(st0, lat, y);
    var b = at(st1, lat, y);
    B.steel.box(a.x, a.y, a.z, b.x, b.y, b.z, logR * 2.0, logR * 1.85);
    /* steel back-plate hint — thin plate behind the log face */
    var a2 = at(st0, lat - 0.02 * (lat > 0 ? 1 : -1), y);
    var b2 = at(st1, lat - 0.02 * (lat > 0 ? 1 : -1), y);
    B.rail.box(a2.x, a2.y, a2.z, b2.x, b2.y, b2.z, 0.04, logR * 1.2);
  }

  function guideStones(B, at, b0, b1, stepM, opts) {
    opts = opts || {};
    /* Jepperson: ~18 ft nominal, deliberately non-uniform */
    var nom = opts.spacingM || BOLLARD_SPACING_M;
    var approachM = opts.approachM != null ? opts.approachM : 80.0;
    var s0 = b0 * stepM;
    var s1 = b1 * stepM;
    /* outside the shoulder — frames the carriageway through the park */
    var half = HALF + 0.55;

    function placeLine(run0, run1) {
      var stations = [];
      var m = run0;
      var i = 0;
      while (m <= run1 + 0.05) {
        /* non-uniform spacing ±12% (features 6 & 10) */
        var jitter = 1.0 + (((i * 17 + 3) % 7) - 3) * 0.04;
        stations.push(m);
        m += nom * jitter;
        i++;
      }
      if (stations[stations.length - 1] < run1 - 0.5) stations.push(run1);

      for (var side = -1; side <= 1; side += 2) {
        var lat = side * half;
        for (var bi = 0; bi < stations.length; bi++) {
          var st = stations[bi] / stepM;
          cccStoneBollard(B, at, st, lat, bi * 13 + (side + 1) * 7);
          /* intermediate pipe post halfway to next bollard */
          if (bi < stations.length - 1) {
            var midM = 0.5 * (stations[bi] + stations[bi + 1]);
            interPipePost(B, at, midM / stepM, lat);
            /* log rail: discontinuous at bollard centers (feature 7) —
             * span from just past this bollard to just before the next */
            var gap = 0.22;
            var aM = stations[bi] + gap;
            var bM = stations[bi + 1] - gap;
            if (bM > aM + 0.4) {
              logRailSpan(B, at, aM / stepM, bM / stepM, lat);
            }
          }
        }
      }
    }

    /* deck + abutments */
    placeLine(s0, s1);
    /* approaches — the park corridor you meet before the arch (cub-scout walk) */
    placeLine(s0 - approachM, s0);
    placeLine(s1, s1 + approachM);
  }

  /* Edge girders + floor beams only — no thin rail posts. Used when guide
   * stones own the railing language of the span. */
  function deckEdgeOnly(B, at, b0, b1, deep) {
    for (var k = b0; k < b1; k++) {
      for (var sgn = -1; sgn <= 1; sgn += 2) {
        var p0 = at(k, sgn * HALF, -0.28);
        var p1 = at(k + 1, sgn * HALF, -0.28);
        if (deep > 0) {
          B.steel.box(p0.x, p0.y - deep * 0.5 - 0.30, p0.z,
                      p1.x, p1.y - deep * 0.5 - 0.30, p1.z, 0.42, deep);
        }
      }
      if ((k - b0) % 2 === 0 && deep > 0) {
        var cl = at(k, -HALF, -0.30 - deep * 0.55);
        var cr = at(k, HALF, -0.30 - deep * 0.55);
        B.steel.box(cl.x, cl.y, cl.z, cr.x, cr.y, cr.z, 0.30, 0.34);
      }
    }
  }

  /** Build one crossing of the given type into the accumulators. */
  function buildCrossing(B, at, track, b0, b1, info) {
    var keepHalf = HALF;
    HALF = deckHalfFor(track, b0, b1);
    try { buildCrossingAt(B, at, track, b0, b1, info); }
    finally { HALF = keepHalf; }
  }
  function buildCrossingAt(B, at, track, b0, b1, info) {
    switch (info.type) {
      case 'culvert':
        deckAndRail(B, at, b0, b1, 0.55, true);
        abutments(B, at, b0, b1);
        break;
      case 'slab':
        deckAndRail(B, at, b0, b1, 0.85, true);
        abutments(B, at, b0, b1);
        piers(B, at, track, b0, b1, 26, 0.55, false);
        break;
      case 'concrete_girder':
        deckAndRail(B, at, b0, b1, 1.45, false);
        abutments(B, at, b0, b1);
        piers(B, at, track, b0, b1, 30, 0.70, true);
        break;
      case 'steel_girder':
        deckAndRail(B, at, b0, b1, 2.35, false);
        abutments(B, at, b0, b1);
        piers(B, at, track, b0, b1, 40, 0.85, true);
        break;
      case 'deck_truss':
        deckAndRail(B, at, b0, b1, 0.0, false);
        abutments(B, at, b0, b1);
        deckTruss(B, at, track, b0, b1);
        break;
      case 'viaduct':
        deckAndRail(B, at, b0, b1, 0.0, false);
        abutments(B, at, b0, b1);
        viaduct(B, at, track, b0, b1);
        break;
      case 'cantilever_truss':
        deckAndRail(B, at, b0, b1, 0.0, false);
        abutments(B, at, b0, b1);
        cantileverTruss(B, at, track, b0, b1);
        break;
      case 'steel_arch': {
        /* Edge girders only on the steel arch; CCC bollard+log owns the
         * roadside language (Jepperson 2004). */
        deckEdgeOnly(B, at, b0, b1, 1.85);
        var hFt = (info && info.heightFt) || 180;
        var hM = hFt * 0.3048;
        steelArch(B, at, track, b0, b1, { heightM: Math.min(52.0, hM * 0.55) });
        if (!info || info.guideStones !== false) {
          guideStones(B, at, b0, b1, track.step, {
            /* 18 ft nominal (Jepperson character feature 5) */
            spacingM: (info && info.stoneSpacingM) || BOLLARD_SPACING_M,
            approachM: 90.0
          });
        }
        break;
      }
      case 'through_truss':
      default:
        deckAndRail(B, at, b0, b1, 1.10, false);
        abutments(B, at, b0, b1);
        piers(B, at, track, b0, b1, 60, 1.10, false);
        throughTruss(B, at, track, b0, b1, {});
        break;
    }
  }

  global.AidBridges = {
    init: function (three) { T = three; },
    CROSSINGS: CROSSINGS,
    deckHalfFor: deckHalfFor,
    TYPES: ['culvert', 'slab', 'concrete_girder', 'steel_girder',
            'deck_truss', 'through_truss', 'cantilever_truss', 'viaduct',
            'steel_arch'],
    ruleType: ruleType,
    typeFor: typeFor,
    Beams: Beams,
    buildCrossing: buildCrossing,
    HALF: HALF
  };
})(window);
