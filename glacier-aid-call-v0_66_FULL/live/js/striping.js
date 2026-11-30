/* striping.js — where the centre line is broken and where it is a barrier.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas's observation: Mount Baker Highway's centre line used to be far
 * more dotted and far less double-yellow than it is now. That is true of
 * essentially every American two-lane, and there is no dataset of historical
 * striping to look it up in — so this derives it the same way the striping
 * crew derives it, from SIGHT DISTANCE over the real geometry.
 *
 *   available sight distance < the standard for the design speed
 *       => no-passing zone => barrier line
 *
 * Both limits are computed from data already in the track:
 *
 *   vertical   the USGS road profile. March forward from the driver's eye at
 *              1.08 m toward an oncoming vehicle at 1.33 m; the first station
 *              whose crest breaks that line ends the sight.
 *   horizontal the OSM curvature plus the DEM cut slope. On a curve the sight
 *              line is cut by whatever stands on the inside; the corridor
 *              ribbon says how far off the centreline the ground rises, and
 *              the standard middle-ordinate relation turns that clearance
 *              into an available distance.
 *
 * The era then decides what gets PAINTED, which is where the real change is:
 * before the 1971 MUTCD the practice was a single broken white line with
 * barrier striping used sparingly, so the same road reads as far more open.
 * Later editions stripe every deficiency, in yellow, doubled.
 */
(function (global) {
  'use strict';

  var EYE = 1.08, OBJ = 1.33;

  /* MUTCD minimum passing sight distance, metres, by design speed in mph.
   * (The published table is in feet: 400/450/500/550/600/700/800/900/1000
   * for 20..70 mph; these are those values converted.) */
  function requiredSight(mph) {
    var tbl = { 20: 122, 25: 137, 30: 152, 35: 168, 40: 183, 45: 213,
                50: 244, 55: 274, 60: 305, 65: 335, 70: 366 };
    var best = 274, bestD = 1e9;
    for (var k in tbl) {
      var d = Math.abs(k - mph);
      if (d < bestD) { bestD = d; best = tbl[k]; }
    }
    return best;
  }

  var cache = {};

  function key(track, year) { return track.id + '|' + year; }

  /** Available sight distance at station i, metres. */
  function sightAt(t, i) {
    var n = t.n, step = t.step;
    var z0 = t.roadZ[i] + EYE;
    var maxLook = Math.min(n - 1, i + Math.ceil(420 / step));

    // vertical: the first crest that breaks the eye-to-object line
    var vert = (maxLook - i) * step;
    for (var j = i + 1; j <= maxLook; j++) {
      var d = (j - i) * step;
      var target = z0 + ((t.roadZ[j] + OBJ) - z0) * 1.0;
      // the sight line to an object at j; anything between that rises above
      // the chord blocks it
      var blocked = false;
      for (var m = i + 1; m < j; m++) {
        var dm = (m - i) * step;
        var chord = z0 + (target - z0) * (dm / d);
        if (t.roadZ[m] > chord + 0.05) { blocked = true; break; }
      }
      if (blocked) { vert = d; break; }
    }

    // horizontal: curvature plus the clearance to the inside cut
    var k = Math.abs(t.curv[i]);
    var horiz = 1e9;
    if (k > 1e-5) {
      var R = 1 / k;
      // which side is the inside of this curve, and how far to the cut?
      var inside = t.curv[i] > 0 ? 1 : -1;      // + curvature bends left
      var clear = 30;
      for (var o = 0; o < t.offsets.length; o++) {
        var off = t.offsets[o];
        if (inside > 0 ? off <= 4 : off >= -4) continue;
        if (inside < 0 && off > 0) continue;
        if (inside > 0 && off < 0) continue;
        if (t.corridor[o][i] > 1.6) { clear = Math.abs(off); break; }
      }
      var m0 = Math.min(clear, R * 0.5);
      // S = 2R * acos(1 - m/R)
      var arg = 1 - m0 / R;
      if (arg < -1) arg = -1;
      horiz = 2 * R * Math.acos(arg);
    }
    return Math.min(vert, horiz);
  }

  function compute(t, year) {
    var kk = key(t, year);
    if (cache[kk]) return cache[kk];
    var n = t.n;
    var out = new Uint8Array(n);
    var api = global.AidKernel.api;

    /* Deficiency AND how bad it is. Severity is what lets the era model be
     * causal rather than arbitrary: Douglas's account is that the double
     * lines accreted over decades as crashes and the liability that follows
     * them piled up. So a zone is not simply deficient or not — it has a
     * shortfall, the worst shortfalls got painted first and never came back
     * off, and each later era admits more of the remaining ones.
     *
     * That reproduces the road he remembers (mostly open, barrier only at the
     * genuinely blind corners) without inventing a striping record, and it
     * converges on today's layout by the 2020s. */
    var sev = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var cls = t.roadClassAt(i * t.step);
      var design = api.ac_era_limit_mph(year, cls);
      var need = requiredSight(design);
      var have = sightAt(t, i);
      sev[i] = have < need ? (need - have) / need : 0;
    }

    // what fraction of the deficient length this era has got round to painting
    var admit = year < 1956 ? 0.16 : year < 1966 ? 0.28 : year < 1974 ? 0.42
              : year < 1987 ? 0.62 : year < 1996 ? 0.78 : year < 2006 ? 0.90
              : 1.00;

    var nonzero = [];
    for (var v = 0; v < n; v++) if (sev[v] > 0) nonzero.push(sev[v]);
    nonzero.sort(function (a, b) { return b - a; });
    var cut = nonzero.length
      ? nonzero[Math.min(nonzero.length - 1,
                         Math.floor(nonzero.length * admit))]
      : 1;

    var raw = new Uint8Array(n);
    for (var r2 = 0; r2 < n; r2++) raw[r2] = (sev[r2] > 0 && sev[r2] >= cut) ? 1 : 0;

    /* Before the 1971 MUTCD, barrier striping on a rural mountain two-lane was
     * also applied in longer, sparser runs — short pinches simply stayed
     * open. Minimum run length carries that. */
    var minRun = year < 1962 ? 14 : (year < 1971 ? 9 : (year < 1988 ? 5 : 3));

    var i2 = 0;
    while (i2 < n) {
      if (!raw[i2]) { i2++; continue; }
      var j2 = i2;
      while (j2 < n && raw[j2]) j2++;
      if (j2 - i2 >= minRun) for (var m2 = i2; m2 < j2; m2++) out[m2] = 1;
      i2 = j2;
    }

    // pad each zone a little, the way a real layout starts the line early
    var pad = year < 1971 ? 1 : 3;
    var padded = new Uint8Array(out);
    for (var p = 0; p < n; p++) {
      if (!out[p]) continue;
      for (var q = Math.max(0, p - pad); q < Math.min(n, p + pad); q++) padded[q] = 1;
    }

    var pct = 0;
    for (var c = 0; c < n; c++) pct += padded[c];
    padded.barrierPct = pct / n;
    cache[kk] = padded;
    return padded;
  }

  function barrierAt(track, i, year) {
    var a = compute(track, year);
    return a[Math.max(0, Math.min(a.length - 1, i))] === 1;
  }

  function barrierPercent(track, year) {
    return compute(track, year).barrierPct;
  }

  /* Pole numbering. Douglas's anchor: the pole between the Glacier post office
   * and the fire hall reads N 32/15, so the North line numbers by highway
   * mile with a sequential index inside each mile. Index counts in the
   * direction WSDOT measures the route (upward from Bellingham), which puts
   * pole 15 partway into mile 32 — matching the anchor. */
  var poleIndexCache = null, poleIndexTrack = null;

  function buildPoleIndex(track) {
    var p = track.poles, n = p.s.length;
    var order = [];
    for (var i = 0; i < n; i++) order.push(i);
    // ascending milepost = descending distance from Artist Point
    order.sort(function (a, b) { return p.s[b] - p.s[a]; });
    var idx = new Int16Array(n), perMile = {};
    for (var k = 0; k < order.length; k++) {
      var pi = order[k];
      var mile = Math.floor(track.milepostAt(p.s[pi]));
      perMile[mile] = (perMile[mile] || 0) + 1;
      idx[pi] = perMile[mile];
    }
    poleIndexCache = idx;
    poleIndexTrack = track.id;
    return idx;
  }

  function poleIndex(poleIdx, milepost) {
    // milepost is passed for callers that have it; the index is positional
    var t = global.AidGame && global.AidGame.track;
    if (!t || !t.poles) return 1;
    if (poleIndexTrack !== t.id || !poleIndexCache) buildPoleIndex(t);
    return poleIndexCache[poleIdx] || 1;
  }

  global.AidStriping = {
    barrierAt: barrierAt,
    barrierPercent: barrierPercent,
    sightAt: sightAt,
    requiredSight: requiredSight,
    poleIndex: poleIndex
  };
})(window);
