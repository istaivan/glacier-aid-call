/* track.js — the real road, in a form the frame loop can afford.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * data/track_<stage>.json comes out of tools/geo/build_track.py: an OSM
 * centreline resampled every 20 m, draped on USGS 3DEP, with curvature,
 * grade and superelevation already differentiated so the runtime never has
 * to. Values arrive quantised as integers; this module is the only place
 * that knows the scale factors.
 *
 * Mileposts: WSDOT measures SR-542 upward from Bellingham, so the run counts
 * DOWN from Artist Point. Douglas's aid calls sit between MP 44 (ice) and
 * MP 55 (the ski area), which is why the milepost is a first-class lookup
 * and not a cosmetic readout.
 */
(function (global) {
  'use strict';

  var MI = 1609.344;

  /* MUST equal SUB in render3d.js. The terrain mesh subdivides every station
   * into this many sub-quads and triangulates each separately, so anything
   * that wants to stand ON that mesh has to know the same number. */
  var TERRAIN_SUB = 3;

  /* The stages that are genuinely dual carriageway. Declared here because
   * the Track constructor needs it to decide whether the alignment is
   * engineered or draped. */
  var DIVIDED = ['harborview_i5', 'peacearch_vgh', 'fraser_vgh', 'lynden_vgh',
                 'point_roberts_vgh', 'i5_north_peacearch'];

  /* Binomial (1 2 1) low-pass, in place, endpoints held. Cheap, symmetric and
   * phase-preserving -- a moving average would shift the alignment sideways,
   * which on a road is the one thing a filter must not do. */
  function smoothPass(a, times) {
    var n = a.length, tmp = new Float32Array(n), i, t;
    for (t = 0; t < times; t++) {
      tmp[0] = a[0];
      tmp[n - 1] = a[n - 1];
      for (i = 1; i < n - 1; i++) tmp[i] = (a[i - 1] + 2 * a[i] + a[i + 1]) * 0.25;
      a.set(tmp);
    }
  }

  /**
   * Kill single-sample survey spikes before binomial smooth.
   * Smooth alone turns a R=27 m digitising hairpin into a R=200 m "corner"
   * plateau that still brakes the rig to a stop (Exit 173 class, still live
   * on the 5.59 ship after the first engineering pass). If |a[i]| exceeds
   * `hard` and is much larger than the local median, replace with the median.
   */
  function killSpikes(a, hard) {
    var n = a.length, i, j, win, med, tmp = new Float32Array(n);
    tmp.set(a);
    for (i = 2; i < n - 2; i++) {
      if (Math.abs(tmp[i]) < hard) continue;
      win = [tmp[i - 2], tmp[i - 1], tmp[i], tmp[i + 1], tmp[i + 2]];
      win.sort(function (x, y) { return x - y; });
      med = win[2];
      if (Math.abs(tmp[i]) > Math.abs(med) * 2.2 + hard * 0.25) {
        a[i] = med;
      }
    }
  }

  /**
   * Freeway elevation cliffs from 3DEP / elevated-deck layering (raw |ΔZ| of
   * 50–80 m in one 20 m step near MP 170–171). Recompute grade from a short
   * chord so the physics never sees a wall, then re-integrate roadZ later.
   */
  function flattenGradeCliffs(grade, roadZ, step, maxG) {
    var n = grade.length, i, dz, g;
    for (i = 1; i < n; i++) {
      dz = roadZ[i] - roadZ[i - 1];
      g = dz / step;
      if (g > maxG || g < -maxG) {
        /* pull toward neighbours rather than invent flat — keeps real hills */
        var lo = grade[Math.max(0, i - 3)];
        var hi = grade[Math.min(n - 1, i + 2)];
        grade[i] = Math.max(-maxG, Math.min(maxG, (lo + hi) * 0.5));
      } else if (Math.abs(grade[i]) > maxG * 1.5) {
        grade[i] = Math.max(-maxG, Math.min(maxG, grade[i]));
      }
    }
  }

  function Track(json, poles) {
    this.raw = json;
    this.id = json.id;
    this.title = json.title;
    this.n = json.count;
    /* --- THE MISSING FIELD, AND WHAT IT COST -----------------------------
     *
     * Douglas, repeatedly and across several versions: there are NO BRIDGES.
     * Not a wrong bridge, not a thin bridge -- none, anywhere, on any route,
     * including the crossings he named by hand.
     *
     * The cause is this one line, and it is worth spelling out because the
     * failure mode is the nastiest kind JavaScript has. The constructor stored
     * the station count as `n`. FIVE call sites in render3d.js read it as
     * `count`. `undefined - 2` is NaN, every comparison against NaN is false,
     * and so:
     *
     *   rebuildBridges()  `while (i <= NaN)` never ran a single iteration.
     *                     Every bridge in the game, silently, since v2.27.
     *   the sightline     `Math.min(NaN, ...)` -> the camera crane that exists
     *                     to lift the view over the mountainside above MP 46
     *                     computed NaN and never lifted. Douglas reported that
     *                     symptom too and it was read as a tuning problem.
     *   the camera floor  clamped against NaN, so it never clamped.
     *   the wild verge    read roadZ[NaN] -> undefined elevation, so the
     *                     heather bands were chosen from nothing.
     *   the weather       assessed at an undefined elevation.
     *
     * Not one of those threw. NaN propagates quietly and every guard built to
     * catch a bad value tests with `<` or `>`, which NaN answers false to. The
     * frame-fault fence in main.js never fired because nothing ever faulted.
     *
     * Both names are published from here on, and `count` is the one the JSON
     * itself uses, so the renderer was reading the more obvious of the two. */
    this.count = json.count;
    this.step = json.stepM;
    this.length = json.lengthM;
    this.offsets = json.offsets;
    this.source = json.source;

    // de-quantise once, into typed arrays the loop can index hot
    var n = this.n, i;
    this.roadZ = new Float32Array(n);
    this.curv = new Float32Array(n);
    this.grade = new Float32Array(n);
    this.bank = new Float32Array(n);
    this.limitNow = new Int16Array(n);
    this.bridge = new Uint8Array(n);
    for (i = 0; i < n; i++) {
      this.roadZ[i] = json.roadZ[i] / 4;
      this.curv[i] = json.curv[i] / 100000;
      this.grade[i] = json.grade[i] / 10000;
      this.bank[i] = json.bank[i] / 10000;
      this.limitNow[i] = (json.limitNow && json.limitNow[i]) || 0;
    /* 1 where the carriageway is on a structure -- the renderer builds the
     * deck, railings and piers from these runs. Without it a bridge was only
     * furniture beside a road that dipped into the river. */
    this.bridge[i] = (json.bridge && json.bridge[i]) ? 1 : 0;
    }
    /* how far the road falls within a window either side -- drives the cut */
    this.roadFloor = buildRoadFloor(this);

    // corridor[lane][i] = height relative to the road at that station
    this.corridor = [];
    for (var L = 0; L < json.corridor.length; L++) {
      var lane = new Float32Array(n);
      for (i = 0; i < n; i++) lane[i] = json.corridor[L][i] / 4;
      this.corridor.push(lane);
    }

    /* THE FREEWAY IS ENGINEERED, NOT DRAPED.
     *
     * Douglas, from playtest: "the camber and angle of a true interstate
     * wouldn't just surrender to the terrain's shape", and "the ambulance was
     * forced to go to zero speed at one point".
     *
     * Both are the same fault. Curvature and grade here are DIFFERENTIATED
     * FROM AN OSM CENTRELINE -- a polyline digitised from imagery, with
     * vertices every few metres and no guarantee of smoothness. Differentiate
     * that twice and single-vertex jitter becomes enormous instantaneous
     * curvature. On a two-lane mountain road it hides inside real corners. On
     * a straight interstate it appears as a phantom hairpin, and the sim does
     * the correct thing with a hairpin: it brakes to a stop. There was never a
     * corner there. It was a survey artefact.
     *
     * A real interstate cannot contain one, because it is BUILT TO A DESIGN
     * SPEED -- cut, filled and graded until the geometry obeys the standard.
     * So the divided stages get the same treatment in software:
     *
     *   RADIUS   AASHTO minimum for a 70 mph design speed at e=8% is about
     *            1,630 ft (~500 m). Curvature is capped at 1/450 to leave a
     *            little headroom for genuinely tight ramps.
     *   GRADE    AASHTO rural interstate: 3% level, 4% rolling, 6% mountainous.
     *            Capped at 6%, which the Bellingham-to-Seattle corridor never
     *            legitimately reaches anyway.
     *   CAMBER   Superelevation maxes at 8% in Washington; a freeway does not
     *            roll with the hillside underneath it.
     *
     * Smoothed BEFORE clamping, because a clamp alone leaves the spike as a
     * plateau -- still a corner, just a wider one. Three passes of a binomial
     * kernel over 20 m samples is a 60 m window, which is well under the
     * length of any real interstate curve and well over the wavelength of
     * digitising noise.
     *
     * Two-lane stages are left completely alone. SR-542 really does surrender
     * to the terrain -- that is the whole character of the road, and the
     * reason the game is set on it. */
    if (DIVIDED.indexOf(this.id) >= 0) {
      /* FREEWAY ENGINEERING (Exit 173 class — still on the 5.59 ship).
       *
       * Douglas playtest southbound Harborview: zero speed near MP ~173,
       * had to Slew past. v5.40 added 5-pass smooth + MAX_CURV 1/550; that
       * was not enough. Raw track still carries:
       *   - curvature spikes to R≈27 m at MP ~165 (digitising hairpins)
       *   - |ΔZ| cliffs of 50–80 m / 20 m near MP 170–171 (elevated/cut)
       *   - bank sign flips ±8% in one sample
       * A smooth-only pass turns a spike into a plateau that still demands
       * a full stop. Order is now: kill spikes → flatten cliffs → longer
       * smooth → tighter clamp → re-integrate profile. */
      var MAX_CURV = 1 / 750;      // ~70 mph mainline, tighter than v5.40
      var MAX_GRADE = 0.05;        // rural I-5 corridor; 6% was still wall-ish
      var MAX_BANK = 0.08;         // WSDOT maximum superelevation
      /* Spikes no mainline interstate can contain */
      killSpikes(this.curv, 1 / 280);
      killSpikes(this.grade, 0.09);
      killSpikes(this.bank, 0.12);
      flattenGradeCliffs(this.grade, this.roadZ, this.step, 0.07);
      /* ~140 m window on 20 m samples — under real curve lengths */
      smoothPass(this.curv, 8);
      smoothPass(this.grade, 6);
      smoothPass(this.bank, 6);
      for (i = 0; i < n; i++) {
        if (this.curv[i] > MAX_CURV) this.curv[i] = MAX_CURV;
        else if (this.curv[i] < -MAX_CURV) this.curv[i] = -MAX_CURV;
        if (this.grade[i] > MAX_GRADE) this.grade[i] = MAX_GRADE;
        else if (this.grade[i] < -MAX_GRADE) this.grade[i] = -MAX_GRADE;
        if (this.bank[i] > MAX_BANK) this.bank[i] = MAX_BANK;
        else if (this.bank[i] < -MAX_BANK) this.bank[i] = -MAX_BANK;
      }
      /* Second spike pass after smooth: plateaus at the clamp edge that are
       * still narrower than a real interchange curve get pulled down. */
      killSpikes(this.curv, MAX_CURV * 0.92);
      smoothPass(this.curv, 2);
      for (i = 0; i < n; i++) {
        if (this.curv[i] > MAX_CURV) this.curv[i] = MAX_CURV;
        else if (this.curv[i] < -MAX_CURV) this.curv[i] = -MAX_CURV;
      }
      /* The profile has to be re-integrated from the clamped grade, or the
       * road surface still follows the raw lidar it was draped on and the
       * clamp only changes what the physics believes. A freeway sits on its
       * own alignment; the ground is what got moved to meet it. */
      for (i = 1; i < n; i++) {
        this.roadZ[i] = this.roadZ[i - 1] + this.grade[i - 1] * this.step;
      }
      this.engineered = true;
    }

    // world-space centreline, integrated from heading so the mesh is smooth
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.head = new Float32Array(n);
    var ang = 0;
    this.x[0] = 0; this.y[0] = 0; this.head[0] = 0;
    for (i = 1; i < n; i++) {
      ang += this.curv[i - 1] * this.step;
      this.head[i] = ang;
      this.x[i] = this.x[i - 1] + Math.sin(ang) * this.step;
      this.y[i] = this.y[i - 1] + Math.cos(ang) * this.step;
    }

    // Artist Point sits near MP 57.2; the run descends toward MP 0.
    /* set from MP_SCALE at load; 56.79 is only SR-542's figure */
    this.mpStart = 56.79;
    this.mpDir = -1;
    this.mpUnit = 'mi';
    this.mpConf = 'wsdot';
    this.poles = poles || null;
    if (this.poles) this.indexPoles();
  }

  Track.prototype.indexPoles = function () {
    // bucket poles by 200 m so the renderer can pull a window in O(window)
    var p = this.poles, b = {};
    for (var i = 0; i < p.s.length; i++) {
      var k = (p.s[i] / 200) | 0;
      (b[k] || (b[k] = [])).push(i);
    }
    this.poleBuckets = b;
  };

  Track.prototype.polesBetween = function (s0, s1) {
    if (!this.poleBuckets) return [];
    var out = [], k0 = (s0 / 200) | 0, k1 = (s1 / 200) | 0;
    for (var k = k0; k <= k1; k++) {
      var bucket = this.poleBuckets[k];
      if (!bucket) continue;
      for (var j = 0; j < bucket.length; j++) {
        var idx = bucket[j], s = this.poles.s[idx];
        if (s >= s0 && s <= s1) out.push(idx);
      }
    }
    return out;
  };

  /** Fractional station index for a distance in metres. */
  Track.prototype.stationAt = function (metres) {
    var f = metres / this.step;
    return f < 0 ? 0 : (f > this.n - 1.001 ? this.n - 1.001 : f);
  };

  /** Linearly sampled road properties at a distance in metres. */
  Track.prototype.sample = function (metres, out) {
    out = out || {};
    var f = this.stationAt(metres), i = f | 0, t = f - i, j = i + 1;
    if (j > this.n - 1) j = this.n - 1;
    out.i = i;
    out.curv = this.curv[i] + (this.curv[j] - this.curv[i]) * t;
    out.grade = this.grade[i] + (this.grade[j] - this.grade[i]) * t;
    out.bank = this.bank[i] + (this.bank[j] - this.bank[i]) * t;
    out.z = this.roadZ[i] + (this.roadZ[j] - this.roadZ[i]) * t;
    out.x = this.x[i] + (this.x[j] - this.x[i]) * t;
    out.y = this.y[i] + (this.y[j] - this.y[i]) * t;
    out.head = this.head[i] + (this.head[j] - this.head[i]) * t;
    out.limit = this.limitNow[i];
    out.mp = this.milepostAt(metres);
    return out;
  };

  /* ---- WHEN THE GEOMETRY IS BORROWED, THE MILEPOST MUST NOT BE ------------
   *
   * Douglas, after a playtest: "it wrongly put me southbound I-5 trying to go
   * harborview to st joes", and then "do a harness check of any freeways it
   * puts me backwards on or on the wrong bound-direction OF that freeway."
   *
   * The harness that went in for that found something worse than a backwards
   * leg. FOUR STAGES WERE REPORTING MILEPOSTS THAT DO NOT EXIST:
   *
   *   i5_north_peacearch   MP 262 -> 352   (I-5 in Washington ENDS at 276)
   *   sumas_north          MP  91 -> 115   (SR-9 ends at the border, ~98)
   *   everson_north        MP  80 -> 104   (same route, same ceiling)
   *   peacearch_vgh        km   0 ->  84   (the border to Vancouver is ~50)
   *
   * All four are BORROWED-GEOMETRY stages (see TRACK_ALIAS below). They run on
   * a much longer track than the leg they represent -- i5_north_peacearch is
   * fourteen real miles of freeway riding on ninety miles of surveyed I-5 --
   * and the old scale simply counted miles off the borrowed centreline. So the
   * numbers marched straight past the end of the real highway, and a player
   * watching the milepost climb through 300 on I-5 was being told a fiction.
   *
   * THE FIX IS A SPAN. Where a scale declares one, the milepost is stretched
   * so the WHOLE borrowed track maps onto the leg's TRUE extent: you start at
   * the real number, you finish at the real number, and the ticks in between
   * are evenly spaced across what you actually drive. The mile marks are then
   * slightly further apart than a mile, which is the honest trade -- the
   * alternative is either a correct spacing that runs off the end of the state
   * or a truncated route that never reaches its destination.
   *
   * Stages with their own surveyed geometry declare no span and are untouched;
   * for them a mile is a mile, as it has always been. */
  Track.prototype.milepostAt = function (metres) {
    var mp;
    if (this.mpSpan && this.length) {
      var f = metres / this.length;
      if (f < 0) f = 0; else if (f > 1) f = 1;
      mp = this.mpStart + this.mpDir * this.mpSpan * f;
    } else {
      var per = this.mpUnit === 'km' ? 1000 : MI;
      mp = this.mpStart + this.mpDir * (metres / per);
    }
    return mp < 0 ? 0 : mp;
  };

  Track.prototype.metresAtMilepost = function (mp) {
    if (this.mpSpan && this.length) {
      return ((mp - this.mpStart) / (this.mpDir * this.mpSpan)) * this.length;
    }
    var per2 = this.mpUnit === 'km' ? 1000 : MI;
    return ((mp - this.mpStart) / this.mpDir) * per2;
  };

  /** Ground height relative to the road at a lateral offset, in metres. */
  /* THE ONE CLAMP.
   *
   * Douglas: "shrubbery and utility power poles and stuff are kind of having
   * their base coordinate in midair -- get them all touching the ground."
   *
   * The cause was two different ideas of where the ground is. The TERRAIN MESH
   * is drawn through a clamp that holds the DEM down near the carriageway, so
   * the mountainside cannot lie across the road. ENTITY PLACEMENT used the raw
   * corridor height and never saw that clamp. Anything standing within the
   * clamped band was therefore planted at the height the lidar says and drawn
   * above ground that had been flattened underneath it -- floating, by exactly
   * the amount the clamp removed.
   *
   * Widening the clamp in v2.02 (20 m -> 30 m, with a 6 m ceiling inside 55 m)
   * fixed the occlusion Douglas reported and made the floating strictly worse,
   * because more ground was being lowered out from under more props.
   *
   * So the clamp lives HERE, once, and both callers use it. If it ever changes
   * again, everything that stands on the ground moves with the ground. */
  /* THE CUT. Douglas, v2.18:
   *
   *   "I would rather that assertion be made that CONSTRUCTION CREWS CUT THE
   *    MOUNTAINSIDE WHEN THEY MADE THE ROAD, SO THE ROAD ALWAYS SHOWS."
   *
   * That is the right mental model and it replaces the one this function had.
   * The old rule was a fixed batter off the shoulder -- 0.38 rise over run
   * past 30 m -- which is a reasonable CUT PROFILE and a completely inadequate
   * SIGHT-LINE guarantee. Measured on the real corridor between MP 48 and
   * MP 55 it was producing its own limit at every sample: 6 m of bank at 45 m
   * out, 23 m at 90 m, 53 m at 170 m. A twenty-three metre wall ninety metres
   * away is a wall, and on the switchbacks above the ski area it stands
   * squarely between the driver and the next leg of road.
   *
   * The fix is to make the cut follow the ROAD rather than the station. A real
   * excavation on a mountainside is a notch that the highway runs through, and
   * where the road doubles back on itself the crews cut the spur BETWEEN the
   * two legs down to something near the lower one -- otherwise the upper leg
   * would be invisible from the lower, which is exactly what Douglas is
   * looking at.
   *
   * So the limit at any point is the LOWEST the road gets anywhere nearby,
   * plus the batter. `roadFloor` is precomputed once at load: a running
   * minimum of road elevation over a window either side, which is cheap and
   * captures the doubling-back case because a hairpin brings distant stations
   * physically close.
   *
   * Beyond CUT_REACH the mountain is a mountain again and may do as it likes.
   */
  var CUT_BATTER = 0.30;      // rise over run of the excavated face
  var CUT_REACH  = 340.0;     // how far out the cut is maintained, metres
  var CUT_BENCH  = 150.0;     // the shelf: ground held to road level this far out

  Track.prototype.clampNearRoad = function (h, lateral, station) {
    /* Douglas, clarifying: "the road shouldn't unrealistically cut like a
     * GROOVE -- rather the mountain's slope should just neatly not have that be
     * an issue, because it will ALWAYS SLOPE UNDER THE ROAD."
     *
     * That is a better shape than the notch I first built, and simpler. A
     * mountain highway is a BENCH: the carriageway sits on a shelf, the ground
     * beside it is at or below road level, and the hillside falls away
     * underneath. Nothing near the road stands above it, so nothing near the
     * road can hide it -- and because the near ground is level with the
     * carriageway rather than dug out below it, there is no trench either.
     *
     * So the batter does not start at the shoulder any more. Out to CUT_BENCH
     * the ground is held to road level; only past that does the mountain start
     * climbing, by which point it is far enough out to be scenery instead of a
     * wall. */
    var a = Math.abs(lateral);
    var lim = 0.15 + Math.max(0, a - CUT_BENCH) * CUT_BATTER;

    /* the cut follows the road: hold the ground down to the lowest the
     * carriageway gets nearby, so a spur between two legs of a switchback is
     * excavated rather than left standing in the way */
    if (a < CUT_REACH && this.roadFloor && station !== undefined) {
      var i = station | 0;
      if (i >= 0 && i < this.roadFloor.length) {
        var drop = this.roadFloor[i];          // metres BELOW this station
        if (drop > 0) lim = Math.min(lim, 0.15 + Math.max(0, a - CUT_BENCH) * CUT_BATTER - drop);
      }
    }
    return h > lim ? lim : h;
  };

  /* Precomputed once: how far the road descends within a window either side of
   * each station. On a switchback this is large, and it is what pulls the cut
   * down between the legs. */
  function buildRoadFloor(tr) {
    var n = tr.n, z = tr.roadZ;
    if (!z) return null;
    var W = Math.max(4, Math.round(CUT_REACH / tr.step));
    var out = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var lo = z[i];
      var a = Math.max(0, i - W), b = Math.min(n - 1, i + W);
      for (var j = a; j <= b; j++) if (z[j] < lo) lo = z[j];
      out[i] = z[i] - lo;                      // always >= 0
    }
    return out;
  }

  /* Ground height for anything that STANDS on the terrain. Always use this to
   * place a prop; groundOffset() alone is the unclamped DEM and will float. */
  /* ---- THE SURFACE THE TERRAIN IS ACTUALLY DRAWN ON -----------------------
   *
   * Douglas, across many versions: "you still to this day have shrubs and
   * plants and trees and poles somewhat in midair, not as bad as before but
   * you really need to work on mountainslope terrain conformation."
   *
   * Every previous attempt at this adjusted the CLAMP -- the bench, the
   * batter, propBase's floor. The clamp was never the problem. Props and
   * terrain were evaluating TWO DIFFERENT SURFACES, and they disagreed in
   * three separate ways:
   *
   *   1. INTERPOLATION. rebuildTerrain draws each corridor quad as two
   *      triangles split on the v00-v11 diagonal. groundOffset() interpolated
   *      the same quad BILINEARLY. Those agree at the four corners and
   *      diverge everywhere else -- and the corridor is sampled at only
   *      fifteen lateral offsets, logarithmically spaced, so the quads out
   *      where the trees live (90-170 m, 170-320 m) are EIGHTY AND A HUNDRED
   *      AND FIFTY METRES WIDE. On a mountainside a chord across that is
   *      metres away from the triangle beside it.
   *
   *   2. CLAMP ORDER. The mesh clamps each CORNER and then interpolates.
   *      groundAt() interpolated and then clamped. Those are not the same
   *      operation wherever the clamp actually bites, which is precisely on
   *      the cut face.
   *
   *   3. CLAMP ARGUMENTS, and on a switchback this is the largest of the
   *      three. The mesh calls `clampNearRoad(h, off)` with NO STATION, so
   *      the roadFloor branch -- the excavation that pulls the spur between
   *      two legs of a hairpin down to the lower one -- is skipped for
   *      terrain. groundAt() passed `Math.round(stationF)`, so it applied a
   *      drop of several metres that the drawn ground never had. That is why
   *      it was always worst on the mountain.
   *
   * This reproduces the mesh EXACTLY: same sub-band, same triangle, same
   * corner clamps, same two-argument call. It is not an approximation of the
   * terrain -- it IS the terrain, evaluated analytically.
   */
  Track.prototype.groundAt = function (stationF, lateral) {
    var off = this.offsets, L = off.length;

    /* the lateral band, exactly as the mesh indexes it */
    var k = 0;
    while (k < L - 2 && off[k + 1] < lateral) k++;
    var oA = off[k], oB = off[k + 1];
    var vv = (oB === oA) ? 0 : (lateral - oA) / (oB - oA);
    if (vv < 0) vv = 0; else if (vv > 1) vv = 1;

    /* the SUB-BAND. The mesh splits every station into TERRAIN_SUB sub-quads
     * and triangulates each one separately, so the diagonal recurs three
     * times per station and the sub-band has to be found or the wrong
     * triangle is used. */
    var a = stationF | 0;
    if (a < 0) a = 0;
    if (a > this.n - 2) a = this.n - 2;
    var fr = stationF - a;
    if (fr < 0) fr = 0; else if (fr > 1) fr = 1;
    var sub = Math.floor(fr * TERRAIN_SUB);
    if (sub > TERRAIN_SUB - 1) sub = TERRAIN_SUB - 1;
    var f0 = a + sub / TERRAIN_SUB;
    var f1 = a + (sub + 1) / TERRAIN_SUB;
    var uu = fr * TERRAIN_SUB - sub;
    if (uu < 0) uu = 0; else if (uu > 1) uu = 1;

    /* corner heights, CLAMPED FIRST and with the same two arguments the mesh
     * uses -- no station, so no roadFloor drop */
    var hA0 = this.clampNearRoad(this.laneAt(k, f0), oA);
    var hB0 = this.clampNearRoad(this.laneAt(k + 1, f0), oB);
    var hA1 = this.clampNearRoad(this.laneAt(k, f1), oA);
    var hB1 = this.clampNearRoad(this.laneAt(k + 1, f1), oB);

    /* THE TRIANGLE. The mesh emits (v00,v10,v11) then (v00,v11,v01), so the
     * split runs corner-to-corner across u == v: at or below that line you
     * are on the first triangle, above it the second. Plane interpolation on
     * whichever one you are standing on. */
    if (uu >= vv) {
      return hA0 + uu * (hA1 - hA0) + vv * (hB1 - hA1);
    }
    return hA0 + vv * (hB0 - hA0) + uu * (hB1 - hB0);
  };

  /** Corridor height for one lane at a fractional station. Mirrors hAt() in
   *  rebuildTerrain; both must read the same array the same way. */
  Track.prototype.laneAt = function (L, sf) {
    var a = sf | 0, fr = sf - a, b = Math.min(a + 1, this.n - 1);
    if (a < 0) { a = 0; b = 0; fr = 0; }
    var lane = this.corridor[Math.max(0, Math.min(this.corridor.length - 1, L))];
    return lane[a] + (lane[b] - lane[a]) * fr;
  };

  /** THE SLOPE under a prop, as a lateral and longitudinal gradient.
   *
   * Douglas: "please have trees subtly at slight other angles than straight
   * up and the plants and shrubs likewise."
   *
   * A tree on a mountainside does lean, and it leans DOWNSLOPE -- so the tilt
   * is not random, it is read off the ground the tree is standing on. Two
   * extra samples, and it also disguises whatever placement error survives,
   * so the lean and the fix above reinforce each other. */
  Track.prototype.slopeAt = function (stationF, lateral, d) {
    d = d || 4;
    var h0 = this.groundAt(stationF, lateral);
    var hL = this.groundAt(stationF, lateral + d);
    var hS = this.groundAt(stationF + d / this.step, lateral);
    return { lat: (hL - h0) / d, along: (hS - h0) / d, h: h0 };
  };

  /* WHERE A PROP'S FEET GO
   *
   * v6.48 (Douglas, upper Baker westbound): "one side of the road licked,
   * the other midair vegetation and trees — and it swaps sides."
   *
   * Root: propBase used a 150 m "bench floor" (CUT_BENCH) that lifted every
   * prop to road level whenever the DEM fell away. On a mountain bench the
   * CUT side is already clamped flat (looks planted). The FILL side drops
   * 20–90 m; floor=0 held trees/shrubs/poles in midair over the real mesh.
   * Which side is fill flips every switchback — so the bug swapped sides.
   *
   * Rules now:
   *   • Vegetation / trees: follow groundAt (the drawn mesh). Slight sink.
   *   • Poles / signs: shoulder floor ONLY within ~16 m of CL; beyond that
   *     follow the mesh so the line walks down a fill embankment.
   *   • Bridges / deep ravines: always trust DEM (never fill clearance).
   *
   * Terrain still uses groundAt(). Use propFooting(mode) for placement. */
  Track.prototype.propFooting = function (stationF, lateral, mode) {
    mode = mode || 'stand';
    var g = this.groundAt(stationF, lateral);
    var a = Math.abs(lateral);
    var i = stationF | 0;

    /* BRIDGE / elevated freeway — DEM is riverbed or streets; never haul up. */
    if (this.bridge && i >= 0 && i < this.bridge.length && this.bridge[i]) {
      return (mode === 'ground' || mode === 'tree' || mode === 'veg')
        ? g - 0.06 : g;
    }
    /* Deep drop already far from the road — trust it. */
    if (g < -10.0 && a > 28) {
      return (mode === 'ground' || mode === 'tree' || mode === 'veg')
        ? g - 0.08 : g;
    }

    /* Vegetation always rides the drawn surface (both cut and fill). */
    if (mode === 'ground' || mode === 'tree' || mode === 'veg') {
      return g - 0.10;
    }

    /* Poles / signs / general stand: shoulder only, not a 150 m shelf. */
    var shoulder = this.divided ? 14.0 : 16.0;
    if (a <= shoulder) {
      /* real shoulder — crew can plant a pole here at road grade */
      if (g < 0) return 0;
      return g;
    }
    /* Beyond the shoulder: FOLLOW the fill / cut. A soft floor only stops a
     * pole vanishing into a 1 m ditch; it must never lift a mountain fill. */
    var softFloor = -(0.5 + (a - shoulder) * 0.06);
    if (softFloor < -3.5) softFloor = -3.5;
    if (g < softFloor && g > -5.5) return softFloor;
    return g;
  };

  /** Backward-compatible default footing (poles / furniture / buildings). */
  Track.prototype.propBase = function (stationF, lateral) {
    return this.propFooting(stationF, lateral, 'stand');
  };

  /**
   * Ground under a plant on a steep mountainside.
   * Primary sample matches the terrain triangle; on steep spans also sample
   * neighbors and bias slightly low so a trunk never stands on a ridge of
   * the coarse corridor while the eye reads the lower hillside face.
   */
  Track.prototype.vegFooting = function (stationF, lateral) {
    var g0 = this.groundAt(stationF, lateral);
    var g1 = this.groundAt(stationF, lateral + 2.2);
    var g2 = this.groundAt(stationF, lateral - 2.2);
    var g3 = this.groundAt(stationF + 0.12, lateral);
    var g4 = this.groundAt(stationF - 0.12, lateral);
    var lo = Math.min(g0, g1, g2, g3, g4);
    var hi = Math.max(g0, g1, g2, g3, g4);
    var g;
    if (hi - lo > 2.4) {
      /* steep corridor cell — plant near the lower envelope of the mesh */
      g = lo * 0.65 + g0 * 0.35;
    } else {
      g = g0;
    }
    return g - 0.12;
  };

  /* KEEP IT OFF THE CARRIAGEWAY.
   *
   * Douglas: "do a quality sweep to make sure no signs or other non-vehicle
   * entities are in the middle of the roadway, ever."
   *
   * Nothing that is not a vehicle may stand inside the travelled way or its
   * shoulders. Returns a lateral pushed clear, preserving which side it was
   * on. A prop given lateral 0 has no side, so it goes right -- which is where
   * signage belongs in a right-hand-drive country anyway. */
  var CARRIAGEWAY = 4.6;      // AC_ROAD_HALF in the kernel
  var SHOULDER = 2.2;         // AC_SHOULDER
  var VERGE = 1.4;            // clear of the shoulder edge, not on it
  Track.prototype.CLEAR_M = CARRIAGEWAY + SHOULDER + VERGE;   // 8.2 m

  Track.prototype.offRoad = function (lateral) {
    var clear = this.CLEAR_M;
    if (Math.abs(lateral) >= clear) return lateral;
    return (lateral < 0 ? -1 : 1) * clear;
  };

  Track.prototype.groundOffset = function (stationF, lateral) {
    var off = this.offsets, L = off.length, k = 0;
    while (k < L - 2 && off[k + 1] < lateral) k++;
    var a = off[k], b = off[k + 1], t = b === a ? 0 : (lateral - a) / (b - a);
    if (t < 0) t = 0; if (t > 1) t = 1;
    var i = stationF | 0, ft = stationF - i, j = Math.min(i + 1, this.n - 1);
    var la = this.corridor[k], lb = this.corridor[Math.min(k + 1, L - 1)];
    var ha = la[i] + (la[j] - la[i]) * ft;
    var hb = lb[i] + (lb[j] - lb[i]) * ft;
    return ha + (hb - ha) * t;
  };

  /** Road class for the posted-limit sign at this station. */
  Track.prototype.roadClassAt = function (metres) {
    /* CLASS 3 IS THE FREEWAY, and nothing ever returned it.
     *
     * The kernel's ac_era_limit_mph() has carried a freeway class -- including
     * Douglas's specifically-requested 55 mph national maximum speed limit for
     * 1974-1987 -- since v1.x. This function decided the class, and it only
     * ever returned 0, 1 or 2 because it was written against SR-542 mileposts
     * when SR-542 was the only stage. So I-5 and the BC freeways have been
     * posted with MOUNTAIN TWO-LANE limits.
     *
     * A divided stage is a freeway for its whole length by definition. The
     * two-lane mileposts below still decide the class on SR-542, SR-9 and
     * SR-20, where they are correct. */
    if (this.divided) return 3;

    /* The bands below are SR-542's geography -- mountain above Glacier, valley
     * below, town at the bottom. They are meaningless on any other road, and
     * applying them to SR-9 classed a flat valley highway as mountain
     * two-lane for its entire length and posted it at the slowest limit in
     * the game. Other two-lane stages are valley roads. */
    if (this.id !== 'baker_stjoe') return 1;

    var mp = this.milepostAt(metres);
    if (mp > 33) return 0;          // mountain two-lane above Glacier
    if (mp > 8) return 1;           // valley two-lane
    return 2;                       // town
  };

  function isDivided(id) { return DIVIDED.indexOf(id) >= 0; }

  function load(stage) {
    /* a stage may borrow another's surveyed geometry -- see TRACK_ALIAS */
    var file = TRACK_ALIAS[stage] || stage;
    var t = fetch('data/track_' + file + '.json').then(function (r) {
      if (!r.ok) throw new Error('track_' + file + '.json ' + r.status);
      return r.json();
    });
    var p = fetch('data/poles_' + file + '.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    return Promise.all([t, p]).then(function (res) {
      var tr = new Track(res[0], res[1]);
      /* the borrowed json carries the DONOR's id; this stage keeps its own,
       * or every lookup keyed on track.id -- route shields, milepost scale,
       * road class -- would answer for the wrong road */
      tr.id = stage;
      tr.borrowedFrom = (TRACK_ALIAS[stage] || null);
      tr.divided = isDivided(stage);
      var sc = scaleFor(stage);
      tr.mpStart = sc.start; tr.mpDir = sc.dir;
      tr.mpUnit = sc.unit;   tr.mpConf = sc.conf;
      tr.mpSpan = sc.span || 0;
      /* AFTER the scale, not before: a span may now be placed on the stage's
       * own milepost, and metresAtMilepost() answers with SR-542's numbers
       * until scaleFor() has been applied. Stamping first put the Nooksack
       * crossing on SR-9 forty miles from the river. */
      stampSpans(tr);
      return tr;
    });
  }

  /* WHICH STAGES ARE ACTUALLY BUILT.
   *
   * This list is the single source of truth for what data ships, and
   * game.js filters the mission table against it -- so a mission whose track
   * has never been built is never offered, and one that HAS been built lights
   * up without anyone remembering to un-hide it.
   *
   * Generated by tools/package_zips.py at delivery time and asserted by
   * tools/harness_missions.mjs, so it cannot drift from live/data/. */
  /* DIVIDED HIGHWAYS. Douglas: I-5 needs "a much wider road apparatus ... with
   * the median", and "so will the appropriate Canadian freeways too, both
   * south of Vancouver and east of it."
   *
   * South of Vancouver is BC-99 from the border, plus 91 and 17 toward the
   * ferry; east of it is the Trans-Canada. All are genuine divided freeways
   * and all should get the median the moment their stages exist -- which is
   * why this is a list of stage ids rather than a flag buried in one of them.
   *
   * SR-542, SR-9 and SR-20 are NOT here. They are two-lane roads and drawing
   * them with a median would be a lie about the road. */
  /* declared above the constructor -- see the design-standards block */

  /* --- EVERY ROUTE HAS ITS OWN MILEPOST SCALE -----------------------------
   *
   * Douglas: "the internal milepost indicators and road signage should be
   * internal to THAT state route and Canadian route and highway, not only of
   * 542's" -- and then, after playtesting SR-9: "going south on Highway 9 felt
   * like it took twice as long as really going 83 mph was taking."
   *
   * He diagnosed it himself: `mpStart` was 56.79 UNCONDITIONALLY, which is
   * SR-542's scale measured from Artist Point. On SR-9 that made the HUD count
   * down from MP 56.8 to MP 32.9 -- and, far worse, `roadClassAt()` reads that
   * number, so every mile of a flat valley road was classed MOUNTAIN TWO-LANE
   * and posted at the lowest speed in the game. The road really was slower
   * than it should have been.
   *
   *   start   the milepost at station 0
   *   dir     -1 if the milepost DECREASES as the stage runs, +1 if it rises
   *   unit    'mi' for Washington, 'km' for British Columbia -- BC highways
   *           are marked in KILOMETRES and a green mile marker there is wrong
   *           twice over
   *   conf    'wsdot'   calibrated against the published log
   *           'derived' our own best figure, and labelled as such
   *           'along'   NOT a highway milepost at all: distance travelled
   *                     along this stage. Honest, and better than borrowing
   *                     another road's numbers.
   */
  var MP_SCALE = {
    /* calibrated in v1.87 against the WSDOT State Highway Log; the four mapped
     * roundabouts land within 0.02 mi of their logged positions */
    baker_stjoe:   { start: 56.79, dir: -1, unit: 'mi', conf: 'wsdot' },

    /* I-5 mileposts ARE the exit numbers in Washington. The stage runs from
     * Bellingham (exit 255) to the Harborview exit (164A), and its built
     * length is 90.0 miles against 255-164 = 91. That agreement is a strong
     * check that both the scale and the route are right. */
    /* CONFIRMED. Washington interstate exit numbers ARE mileposts, counted from
     * the Oregon line. Bellingham's SR-542 tie is exit 255; Old Fairhaven is
     * 250; the Peace Arch is the final US exit at 276; Harborview is reached
     * from exit 164A. Our built length puts the far end at MP 165.0 against a
     * real 164A -- within a mile, from geometry alone. */
    harborview_i5: { start: 255.0, dir: -1, unit: 'mi', conf: 'wsdot' },

    /* SR-9 runs south to north, MP 0 near Woodinville to the border. The stage
     * runs Deming down to Sedro-Woolley, so the milepost DECREASES. Start
     * derived, not read from the log -- but the stage's own length (23.9 mi)
     * matches the gap between the two towns on that scale, which is a decent
     * consistency check. VERIFY against the published log before it is quoted
     * as record. */
    /* SOURCED. WSDOT's own corridor sheet for SR-9 "SR 20 Jct (Sedro-Woolley)
     * to SR 542 Jct (Deming)" puts the SR-542 junction at MP 79.4 and Bassett
     * Road north of Sedro-Woolley at MP 58.4, over a 21-mile segment. Our
     * derived 79.0 was within 0.4 mi; corrected to the published figure.
     * Bassett Road is also the road Douglas named in his very first pass over
     * this corridor, which is a pleasing independent check. */
    nooksack_sr9:  { start: 79.4, dir: -1, unit: 'mi', conf: 'wsdot' },

    /* SR-20 westbound: Sedro-Woolley → Deception Pass → NAS Whidbey.
     * Scale from WSDOT All State Route Points (SRMP) projected onto the
     * 48.01 km centreline (tools/geo/calibrate_sr20_mileposts.py):
     *   start 65.07 @ track s=0  (sample MP 65.05, d=4 m)
     *   end   35.14 @ track end  (Ault Field Rd vicinity — WSDOT MP 35.0
     *         is "north of Ault Field Road"; MAE 29 m over 2998 SRMPs)
     * Landmarks: Deception 41.81, Canoe 42.04, Swinomish 50.85, UG ~58.5. */
    skagit_sr20:   { start: 65.07, dir: -1, unit: 'mi', conf: 'wsdot' },

    /* BRITISH COLUMBIA IS IN KILOMETRES. No claim is made that these match any
     * official BC km post -- they are distance along the stage, which is
     * honest. Marked 'along' so nothing later mistakes them for record. */
    /* BC MOTI: "exit numbers represent the distance the exit is in kilometres
     * from the start of the highway", and for HIGHWAY 99 specifically they are
     * "the number of kilometres from the U.S. border." So BC-99 km 0 IS the
     * Peace Arch, which is exactly where this stage crosses.
     *
     * STILL 'along' RATHER THAN 'moti', deliberately: this stage runs I-5 in
     * MILES up to the line and BC-99 in KILOMETRES beyond it, and the scale
     * must SWITCH AT THE BORDER to be right. That is a real and rather lovely
     * detail -- the mile markers become kilometre markers as you cross -- and
     * it is not built yet. It also cannot be calibrated while the route is
     * 348 km long instead of ~90; see the MEASURED STATE note in ROADMAP.md. */
    /* SPANNED. BC MOTI numbers Highway 99 in kilometres from the U.S.
     * border, and the border to Vancouver General is about 50 km. The stage
     * runs on 84 km of track, so the raw count reached km 84 -- which on
     * Highway 99's own numbering is most of the way up Howe Sound toward
     * Squamish, an hour past the hospital. */
    peacearch_vgh: { start: 0, dir: 1, unit: 'km', conf: 'along', span: 50.0 },
    /* Point Roberts exclave run: Canadian half reuses Peace Arch–Oak geometry
     * until a dedicated PR → Hwy 17 extract lands. Scale is along-travel km. */
    /* Own surveyed centreline ~37.6 km; km along the road is honest. */
    point_roberts_vgh: { start: 0, dir: 1, unit: 'km', conf: 'along' },
    /* Highway 1 exit numbers are kilometres EAST of Horseshoe Bay, so a real
     * scale exists for this one too -- Abbotsford sits around km 90. Left as
     * 'along' until the route length is verified. */
    fraser_vgh:    { start: 0, dir: 1, unit: 'km', conf: 'along' },
    lynden_vgh:    { start: 0, dir: 1, unit: 'km', conf: 'along' },
    sumas_abbotsford: { start: 0, dir: 1, unit: 'km', conf: 'along' },
    /* SR-9 north of the SR-542 junction climbs in milepost as it runs toward
     * the border -- Nugent's Corner is near MP 80 and Sumas is the north end
     * of the route, so this counts UP where the southern leg counts down.
     * Confidence 'derived': the junction figure is WSDOT's, the far end is
     * interpolated along the borrowed centreline. */
    /* SPANNED. Nugent's Corner is about MP 80 and the border at Sumas is the
     * north end of SR-9 at about MP 98, so this leg is EIGHTEEN miles -- but
     * it borrows the 23.9-mile SR-9 track. Without the span it counted to 104,
     * six miles past the end of the highway and well into Canada. */
    /* ---- SR-547, AND IT IS REAL NOW ---------------------------------
     * WSDOT numbers SR-547 from 0 at the SR-542 junction in Kendall to about
     * 10.79 at SR-9 in Sumas, and the built track runs exactly that way -- so
     * this needs no span and no borrowing. It is the first of the northern
     * routes to get a scale of its own rather than a stretched stand-in. */
    kendall_sr547: { start: 0.0, dir: 1, unit: 'mi', conf: 'wsdot' },
    /* the two county connectors have no state milepost at all; distance along
     * the road is the honest answer and is labelled as such */
    southpass_rd:  { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    silverlake_rd: { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    /* Bellingham-east county detours — along-road distance, no WSDOT MPs */
    smith_rd:      { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    noon_rd:       { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    kelly_rd:      { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    kline_rd:      { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    vanwyck_rd:    { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    dewey_rd:      { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    hemmi_rd:      { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    hannegan_rd:   { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    church_mtn_rd: { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    /* SR-11 Chuckanut — Bow→Lakeway. Along-road until WSDOT SRMP pin. */
    chuckanut_sr11: { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    /* Lake Padden / Whatcom shoreline → Britton → 542 */
    whatcom_lakes: { start: 0.0, dir: 1, unit: 'mi', conf: 'along' },
    everson_north: { start: 80.0, dir: 1, unit: 'mi', conf: 'derived',
                     span: 18.0 },
    /* SPANNED. The Sumas leg is the last seven miles of SR-9, MP 91 to the
     * border crossing at about 98, on the same borrowed 23.9-mile track. */
    sumas_north:   { start: 91.0, dir: 1, unit: 'mi', conf: 'derived',
                     span: 7.0 },
    /* SR-546 runs east-west across the dairy flats to the Lynden crossing;
     * it is a short route and its own scale starts at zero. */
    lynden_west:   { start: 0.0,  dir: 1, unit: 'mi', conf: 'derived' },
    /* the Ferndale connectors run west, on their own short county scales */
    axton_west:    { start: 0.0,  dir: 1, unit: 'mi', conf: 'derived' },
    polerd_west:   { start: 0.0,  dir: 1, unit: 'mi', conf: 'derived' },
    /* Guide Meridian SR-539 — Bellingham north to the border (24.1 km surveyed).
     * Own geometry, own WSDOT-class scale counting up from the south end. */
    guide_sr539:   { start: 0.0,  dir: 1, unit: 'mi', conf: 'along' },
    /* I-5 NORTHBOUND. Washington interstate exit numbers ARE mileposts, and
     * they count UP toward the border -- Ferndale in the low 260s, Blaine at
     * 274, the Peace Arch at the end of the road. So this counts up where the
     * Harborview run counts down. Exit figures are Douglas's from local
     * knowledge; confidence 'derived' until checked against the WSDOT log. */
    /* Own track Bellingham→Peace Arch (~34 km / ~14 mi of I-5). Exit numbers
     * count up toward the border (Ferndale ~262, Blaine ~274, Arch ~276). */
    i5_north_peacearch: { start: 262.0, dir: 1, unit: 'mi', conf: 'derived',
                          span: 14.0 }
  };

  /* ---- WHICH COMPASS DIRECTION THE MILEPOST RISES TOWARD ------------------
   *
   * This is the fact that makes a bound-direction check possible at all.
   *
   * A milepost is a signed distance along a polyline, and on its own it says
   * nothing about north or south. But every route in this build has a fixed
   * answer to "if the number is going up, which way am I pointed?" -- WSDOT
   * numbers I-5 upward toward Canada, SR-542 upward toward Artist Point, BC
   * numbers Highway 99 upward from the border. Once that is written down, the
   * bound a mission CLAIMS can be checked against the direction it actually
   * travels, with no name-guessing anywhere:
   *
   *     the milepost rises  <=>  dir * mpDir > 0
   *     rising means RISES  ;  falling means the opposite compass point
   *
   * Douglas asked for this after "it wrongly put me southbound I-5 trying to
   * go harborview to st joes", and the first version of the check read the
   * bound off the mission's NAME. That was a mistake and it produced nine
   * false alarms immediately -- "RETURN - VGH SOUTH TO THE PEACE ARCH" is a
   * southbound leg that contains the words "PEACE ARCH", and any regex looking
   * for northbound landmarks calls it northbound. A leg's direction is a fact
   * the author knows; it has to be DECLARED, not inferred from prose. So each
   * mission now carries an explicit `bound`, and this is what it is checked
   * against. */
  var MP_RISES = {
    baker_stjoe: 'E',            /* SR-542 climbs east toward Artist Point   */
    harborview_i5: 'N',          /* WA interstate mileposts count up to Canada */
    i5_north_peacearch: 'N',
    nooksack_sr9: 'N',           /* SR-9 counts up from Woodinville to Sumas */
    everson_north: 'N',
    sumas_north: 'N',
    skagit_sr20: 'E',            /* SR-20 counts up eastward from Keystone   */
    /* the short county connectors are measured from their east end, so their
     * own scale counts up as you drive WEST toward I-5 */
    lynden_west: 'W',
    axton_west: 'W',
    polerd_west: 'W',
    guide_sr539: 'N',            /* Guide Meridian counts up toward the border */
    /* BC-99 is numbered in kilometres NORTH from the border, which is real
     * MOTI numbering rather than an invention */
    peacearch_vgh: 'N',
    point_roberts_vgh: 'N',
    lynden_vgh: 'N',
    sumas_abbotsford: 'N',
    /* SR-547 climbs from Kendall northward to Sumas, so its milepost rises N */
    kendall_sr547: 'N',
    /* both connectors are measured from their east end and run west */
    southpass_rd: 'W',
    silverlake_rd: 'N',
    /* Bellingham-east county detours: E→W toward I-5 (or N→S on Noon/Dewey) */
    smith_rd: 'W',
    kelly_rd: 'W',
    kline_rd: 'W',
    vanwyck_rd: 'W',
    noon_rd: 'S',
    dewey_rd: 'S',
    hemmi_rd: 'W',
    hannegan_rd: 'E',
    church_mtn_rd: 'N',
    /* Chuckanut SR-11 counted from Bow north into Bellingham */
    chuckanut_sr11: 'N',
    /* Padden south → Britton / 542 north */
    whatcom_lakes: 'N',
    /* the Fraser Valley stage is measured along travel, Abbotsford to
     * Vancouver, so its count rises westward -- flagged here precisely because
     * it is the one that breaks the pattern */
    fraser_vgh: 'W'
  };

  function risesToward(id) { return MP_RISES[id] || null; }

  /* ---- WHICH ALIASES ARE STAND-INS, AND WHICH ARE JUST NAMES -------------
   *
   * TRACK_ALIAS conflates two completely different situations and the census
   * was counting them as one:
   *
   *   A STAND-IN: the stage runs on a DIFFERENT ROAD's geometry because its own
   *   has never been built. `axton_west` on SR-20's Skagit flats is this. It is
   *   a lie about the world and it is the thing to eliminate.
   *
   *   A NAME INDIRECTION: the stage runs on ITS OWN road, under a track id that
   *   happens to differ from the stage id. `lynden_west` on `lynden_sr546` is
   *   this, and so is `everson_north` on `nooksack_sr9` -- that IS SR-9, merely
   *   a different stretch of it, exactly as `i5_north_peacearch` IS I-5.
   *
   * Only the first kind is a bug. Declaring the difference explicitly rather
   * than inferring it from name similarity keeps the census honest as roads
   * land -- and pattern-matching stage ids to decide it would be precisely the
   * mistake ADDITIVE_IDENTITY_PLAYBOOK.md was written about. */
  var OWN_ROAD = {
    lynden_west: 1,        /* SR-546, built v4.85 */
    polerd_west: 1,        /* SR-544, built v4.85 */
    axton_west: 1,         /* Axton Road, built v4.95 -- the last stand-in */
    everson_north: 1,      /* SR-9 north of the SR-542 junction */
    sumas_north: 1,        /* SR-9 to the border */
    i5_north_peacearch: 1, /* I-5, different miles */
    /* Canadian half of the exclave run on BC-99/17–Oak corridor geometry */
    point_roberts_vgh: 1,
    smith_rd: 1, noon_rd: 1, kelly_rd: 1, kline_rd: 1,
    vanwyck_rd: 1, dewey_rd: 1, hemmi_rd: 1,
    hannegan_rd: 1, church_mtn_rd: 1,
    chuckanut_sr11: 1,  /* SR-11 Chuckanut, built v6.27 */
    whatcom_lakes: 1,   /* Padden / Whatcom / Britton, built v6.33 */
    whatcom_lakes: 1    /* Padden / Whatcom / Britton, built v6.31 */
  };

  function scaleFor(id) {
    return MP_SCALE[id] ||
           { start: 0, dir: 1, unit: 'mi', conf: 'along' };
  }

  /* THE NORTHERN ROUTES, BUILT BY REUSE.
   *
   * Douglas: "do fake-reuse of assets to give me a choices-matter
   * OutRun/Rad Racer style select ... make sure even if a rather bland run
   * because no scenery exists yet, that they CAN run that way if going to
   * VGH. Build the skeletal of that and make sure it's in the game AND
   * stable even if it's boring."
   *
   * So these three stages are REAL as far as the game is concerned -- own
   * name, own milepost scale, own checkpoints, own route shields, own forks --
   * but they borrow another stage's surveyed geometry rather than waiting for
   * their own Overpass pull and 3DEP drape.
   *
   * The borrowing is chosen to be defensible rather than arbitrary. The two
   * SR-9 legs reuse the SR-9 track, which IS the same road: the game already
   * ships SR-9 south from Deming, and these run SR-9 north from Nugent's
   * Corner. Same highway, same era of construction, same valley floor, same
   * two-lane cross-section. The Lynden leg borrows SR-20's Skagit-flats
   * geometry, which is the closest thing in the build to the dead-flat
   * dairy-country grid west of Everson.
   *
   * This is honestly a stand-in and it is labelled as one in the roadmap. It
   * is NOT a stand-in for the choice: the forks, the destinations, the
   * distances and the border crossings are all real, and the player genuinely
   * arrives at Sumas or at Lynden depending on what they pick. */
  var TRACK_ALIAS = {
    /* True Nugents Corner → Everson → Nooksack → Sumas (track_sr9_north).
     * Was nooksack_sr9 (Deming→Sedro south) — wrong direction and wrong miles. */
    everson_north: 'sr9_north',
    sumas_north:   'sr9_north',
    /* ---- NO LONGER A BORROW ------------------------------------------
     *
     * These two stood on SR-20's Skagit-flats centreline because their own
     * roads had never been built. Both are built now -- SR-546 the Badger to
     * Lynden at 12.9 km, SR-544 Pole Road at 13.0 km, each surveyed, draped
     * and furnished with its real crossroads.
     *
     * The entry stays, but it means something completely different: it is now
     * a NAME INDIRECTION from a stage id to its own road's track id, not a
     * stand-in for a different highway. `lynden_west` runs on SR-546. That is
     * the thing it always claimed to be.
     *
     * The mission ids are unchanged deliberately -- renaming a stage would
     * churn every mission, every fork target and every saved score for no gain
     * the player can see. */
    lynden_west:   'lynden_sr546',
    /* The east-west county connectors across the Ferndale flats. Both borrow
     * SR-20's Skagit geometry for the same reason lynden_west does: it is the
     * flattest surveyed road in the build and this is the flattest country in
     * the county. */
    axton_west:    'axton_rd',
    polerd_west:   'polerd_sr544',
    /* i5_north_peacearch has its OWN track (Bellingham → Peace Arch, ~34 km).
     * It used to alias harborview_i5 (southbound to Seattle), which put every
     * "Peace Arch" landing near Seattle or Bellingham start — catastrophically
     * wrong. File: live/data/track_i5_north_peacearch.json. */
    /* point_roberts_vgh has its OWN track (Point Roberts → Tyee border →
     * Tsawwassen → Hwy 17 → Richmond → Oak → VGH, ~37.6 km). Was peacearch_vgh. */
  };

  /* The last three borrow their geometry -- see TRACK_ALIAS above. They are
   * genuinely playable, so they belong in BUILT; they simply have no track
   * file of their own on disk. */
  /* ---- NAMED SPANS ---------------------------------------------------------
   *
   * Douglas: "make sure Oak Street bridge over the water into southern
   * Vancouver is fully there."
   *
   * The renderer already builds a complete bridge -- deck, railings, girders,
   * cross-bracing, piers, and a through-truss over 90 m -- from `track.bridge`,
   * a per-station flag that comes out of the OSM `bridge` tag. The trouble is
   * that the flag is only as good as the extract: on the BC stages the big
   * river crossings did not survive the pull, so the road simply ran across
   * the Fraser at ground level.
   *
   * Rather than special-case them in the renderer, the flags are STAMPED here
   * at load. That way the named crossings go through exactly the same geometry
   * as every other bridge in the game -- one bridge builder, no second code
   * path to keep in step -- and when a better extract lands, these entries can
   * simply be deleted.
   *
   * Lengths are the real ones. The Oak Street Bridge is about 700 m of steel
   * over the Fraser's north arm into Marpole; anything over 90 m gets the
   * through-truss, which is correct for it. */
  /* A span may be placed as a FRACTION along the stage (`at`) or on the
   * stage's own milepost scale (`mp`). The milepost form is the honest one
   * wherever a scale exists, because it survives the route being rebuilt at a
   * different length -- a fraction does not. `conf` is labelled per the
   * standing rule: `douglas` where he named the crossing himself, `derived`
   * where the position came off our own geometry. */
  var SPANS = {
    peacearch_vgh: [
      { at: 0.845, lenM: 700, name: 'OAK STREET BRIDGE', conf: 'douglas' },
      { at: 0.640, lenM: 300, name: 'NORTH ARM APPROACH', conf: 'derived' }
    ],
    fraser_vgh: [
      { at: 0.665, lenM: 610, name: 'PORT MANN BRIDGE', conf: 'derived' }
    ],
    lynden_vgh: [
      { at: 0.760, lenM: 610, name: 'PORT MANN BRIDGE', conf: 'derived' }
    ],
    /* --- THE NOOKSACK, WHICH THE EXTRACT LOST ----------------------------
     *
     * Douglas: the bridges over the rivers "are continuing to fail to live up
     * to" the Massey Tunnel, and specifically at "every crossing of the
     * Nooksack River (any fork)".
     *
     * Two separate faults were hiding under that one complaint. The first was
     * the `count` bug at the top of this file, which meant NO bridge anywhere
     * was ever built. The second is this: the SR-542 extract carries bridge
     * flags at nineteen places and NONE of them is between MP 21.96 and
     * MP 10.58 -- so the main-stem Nooksack crossing at Nugent's Corner, the
     * one the checkpoint table calls NOOKSACK BRIDGE, is simply not in the
     * OSM pull. The road ran across the river at ground level.
     *
     * Same remedy as the Fraser crossings above: stamp the flag here so the
     * crossing goes through the ONE bridge builder rather than acquiring a
     * second code path, and delete the entry when a better extract lands.
     *
     * That the crossing EXISTS is Douglas's own knowledge -- he grew up on
     * this road and named both it and Warnick. The exact length is ours, off
     * the geometry, and is marked as such. */
    baker_stjoe: [
      { mp: 16.30, lenM: 210, name: 'NOOKSACK RIVER  NUGENTS CORNER',
        conf: 'douglas' }
    ],
    /* SR-9 crosses the SOUTH FORK twice on this leg and both survived the
     * pull (MP 78.24 and MP 71.74). What did not is the crossing of the main
     * stem below the SR-542 junction. */
    nooksack_sr9: [
      { mp: 76.10, lenM: 120, name: 'NOOKSACK RIVER  SOUTH FORK',
        conf: 'derived' }
    ],
    /* I-5: reinforce the two Skagit trusses and the Quil Ceda viaduct so a
     * thin extract cannot drop them. Lengths match surveyed decks. */
    harborview_i5: [
      { mp: 228.20, lenM: 360, name: 'SKAGIT RIVER  NORTH', conf: 'record' },
      { mp: 226.88, lenM: 140, name: 'SKAGIT RIVER  SOUTH', conf: 'record' },
      { mp: 199.91, lenM: 220, name: 'QUIL CEDA', conf: 'douglas' }
    ]
  };

  /* Where a span sits, in metres, however it was written. */
  function spanMetres(tr, sp) {
    if (sp.mp !== undefined && sp.mp !== null && isFinite(sp.mp)) {
      var m = tr.metresAtMilepost(sp.mp);
      if (isFinite(m)) return m;
    }
    return tr.length * (sp.at || 0);
  }

  function stampSpans(tr) {
    var list = SPANS[tr.id];
    if (!list || !tr.bridge) return;
    for (var i = 0; i < list.length; i++) {
      var m0 = spanMetres(tr, list[i]);
      var a = Math.round(m0 / tr.step);
      var b = a + Math.round(list[i].lenM / tr.step);
      for (var k = Math.max(0, a); k < Math.min(tr.n, b); k++) tr.bridge[k] = 1;
    }
  }

  /* kendall / southpass / silverlake ship their own track files */
  /* Bellingham-east county detours (smith/noon/kelly/…) ship their own files. */
  var BUILT = ['baker_stjoe', 'nooksack_sr9', 'skagit_sr20', 'peacearch_vgh',
               'harborview_i5', 'fraser_vgh', 'lynden_vgh', 'sumas_abbotsford',
               'everson_north', 'sumas_north', 'lynden_west',
               'axton_west', 'polerd_west', 'i5_north_peacearch',
               'point_roberts_vgh',
               'kendall_sr547', 'southpass_rd', 'silverlake_rd',
               'guide_sr539',
               'smith_rd', 'noon_rd', 'kelly_rd', 'kline_rd',
               'vanwyck_rd', 'dewey_rd', 'hemmi_rd',
               'hannegan_rd', 'church_mtn_rd',
               'chuckanut_sr11', 'whatcom_lakes'];

  function available() { return BUILT.slice(); }

  global.AidTrack = {
    risesToward: risesToward,
    OWN_ROAD: OWN_ROAD,
    MP_RISES: MP_RISES,
    load: load, Track: Track, MI: MI,
    available: available, BUILT: BUILT,
    MP_SCALE: MP_SCALE, scaleFor: scaleFor,
    DIVIDED: DIVIDED, isDivided: isDivided,
    TERRAIN_SUB: TERRAIN_SUB,
    SPANS: SPANS, TRACK_ALIAS: TRACK_ALIAS
  };
})(window);
