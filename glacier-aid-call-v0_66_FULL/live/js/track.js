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

  function Track(json, poles) {
    this.raw = json;
    this.id = json.id;
    this.title = json.title;
    this.n = json.count;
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
    for (i = 0; i < n; i++) {
      this.roadZ[i] = json.roadZ[i] / 4;
      this.curv[i] = json.curv[i] / 100000;
      this.grade[i] = json.grade[i] / 10000;
      this.bank[i] = json.bank[i] / 10000;
      this.limitNow[i] = (json.limitNow && json.limitNow[i]) || 0;
    }
    // corridor[lane][i] = height relative to the road at that station
    this.corridor = [];
    for (var L = 0; L < json.corridor.length; L++) {
      var lane = new Float32Array(n);
      for (i = 0; i < n; i++) lane[i] = json.corridor[L][i] / 4;
      this.corridor.push(lane);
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
    this.mpStart = 57.2;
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

  Track.prototype.milepostAt = function (metres) {
    var mp = this.mpStart - metres / MI;
    return mp < 0 ? 0 : mp;
  };

  Track.prototype.metresAtMilepost = function (mp) {
    return (this.mpStart - mp) * MI;
  };

  /** Ground height relative to the road at a lateral offset, in metres. */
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
    var mp = this.milepostAt(metres);
    if (mp > 33) return 0;          // mountain two-lane above Glacier
    if (mp > 8) return 1;           // valley two-lane
    return 2;                       // town
  };

  function load(stage) {
    var t = fetch('data/track_' + stage + '.json').then(function (r) {
      if (!r.ok) throw new Error('track_' + stage + '.json ' + r.status);
      return r.json();
    });
    var p = fetch('data/poles_' + stage + '.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    return Promise.all([t, p]).then(function (res) {
      return new Track(res[0], res[1]);
    });
  }

  global.AidTrack = { load: load, Track: Track, MI: MI };
})(window);
