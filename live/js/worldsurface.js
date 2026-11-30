/* ONE GROUND, IN WORLD COORDINATES (2026-09-18).
 *
 * Astra's candidate (_out/world_surface_candidate.js, 2026-09-18 04:23),
 * installed by Claude Code with a fixed-capacity buffer, numeric cache keys
 * and window-bounded pruning. The algorithm is Astra's.
 *
 * The corridor terrain was a RIBBON: fifteen lateral lanes (out to 1200 m)
 * sampled along each station's normal. Inside any bend tighter than the
 * lane reach the normals cross, so two stations claimed the same patch of
 * ground at two different heights -- on SR-542's switchbacks the lower leg's
 * 90-320 m lanes swept OVER the upper leg's carriageway (Astra's audit:
 * 22 of 25 samples on WB MP 55-49 had terrain above the road, up to 179 m).
 * Every prop sampled the same folded ribbon, so trees and poles disagreed
 * with the drawn ground exactly where it folded.
 *
 * This is a regular grid in world X/Z. Each grid vertex asks: which road
 * segment is nearest, how far to its side am I, and what does the corridor
 * say the ground is THERE -- one answer per point, so nothing can fold.
 * Every road within `clear` of the point also imposes a CEILING just under
 * its own deck, so the lower arm of a hairpin can never stand above the
 * upper one. The same field serves the terrain mesh and Track.groundAt(),
 * so props and ground agree by construction.
 *
 * A/B: window.__aidDebug.ribbonTerrain = true restores the ribbon. */
(function (global) {
  'use strict';
  var CELL = 30;          // metres per grid cell
  var BIN = 160;          // metres per segment bin
  var CAPACITY_CELLS = 36000;
  var K = 100000;         // numeric cache key stride

  function WorldSurface(renderer) {
    this.renderer = renderer;
    this.track = renderer.track;
    var t = this.track;
    /* the corridor's own analytic ground (the ribbon, evaluated at ONE
     * station/lateral), never the delegating groundAt -- no recursion */
    this.corridorGround = function (s, lat) { return t.ribbonGroundAt(s, lat); };
    this.bins = new Map();
    this.vertices = new Map();
    this.segments = [];
    var a = renderer.centreAt(0, {});
    for (var i = 1; i < t.n; i++) {
      var b = renderer.centreAt(i * t.step, {});
      var seg = { ax: a.x, az: a.z, ay: a.y, bx: b.x, bz: b.z, by: b.y, i: i - 1 };
      seg.dx = b.x - a.x; seg.dz = b.z - a.z; seg.d2 = seg.dx * seg.dx + seg.dz * seg.dz;
      var id = this.segments.length; this.segments.push(seg);
      for (var x = Math.floor(Math.min(a.x, b.x) / BIN); x <= Math.floor(Math.max(a.x, b.x) / BIN); x++)
        for (var z = Math.floor(Math.min(a.z, b.z) / BIN); z <= Math.floor(Math.max(a.z, b.z) / BIN); z++) {
          var key = (x + 50000) * K + (z + 50000), list = this.bins.get(key);
          if (!list) this.bins.set(key, list = []);
          list.push(id);
        }
      a = b;
    }
    this.clear = CELL * Math.SQRT2 + (t.divided ? 42 : 12);
  }

  /* nearest road segment to a world point, the lateral to it, and the
   * ceiling every nearby road imposes */
  WorldSurface.prototype.query = function (x, z) {
    var bx = Math.floor(x / BIN), bz = Math.floor(z / BIN), best = null;
    var ceiling = Infinity, clear = this.clear, clear2 = clear * clear;
    var seen = {};
    for (var ring = 0; ring < 32; ring++) {
      for (var ix = bx - ring; ix <= bx + ring; ix++) for (var iz = bz - ring; iz <= bz + ring; iz++) {
        if (ring && ix > bx - ring && ix < bx + ring && iz > bz - ring && iz < bz + ring) continue;
        var ids = this.bins.get((ix + 50000) * K + (iz + 50000));
        if (!ids) continue;
        for (var k = 0; k < ids.length; k++) {
          var id = ids[k]; if (seen[id]) continue; seen[id] = 1;
          var s = this.segments[id];
          var u = s.d2 ? ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.d2 : 0;
          if (u < 0) u = 0; else if (u > 1) u = 1;
          var dx = x - s.ax - u * s.dx, dz = z - s.az - u * s.dz;
          var d2 = dx * dx + dz * dz, roadY = s.ay + (s.by - s.ay) * u;
          /* Every nearby road, including the lower arm of a switchback,
           * caps the ground just under its deck. */
          if (d2 < clear2) { var cap = Math.min(s.ay, s.by) - 0.25; if (cap < ceiling) ceiling = cap; }
          if (!best || d2 < best.d2) {
            best = { d2: d2, roadY: roadY, s: s.i + u,
                     lat: s.d2 ? (dx * s.dz - dz * s.dx) / Math.sqrt(s.d2) : 0 };
          }
        }
      }
      var outside = Math.min(x - (bx - ring) * BIN, (bx + ring + 1) * BIN - x,
                             z - (bz - ring) * BIN, (bz + ring + 1) * BIN - z);
      if (best && outside > Math.max(clear, Math.sqrt(best.d2))) break;
    }
    if (!best) throw new Error('World surface has no road reference');
    var t = this.track;
    var bank = t.bank[Math.min(t.n - 1, Math.max(0, Math.round(best.s)))] || 0;
    var y = best.roadY + bank * best.lat + this.corridorGround(best.s, best.lat);
    best.y = y < ceiling ? y : ceiling;
    return best;
  };

  WorldSurface.prototype.vertex = function (ix, iz) {
    var key = (ix + 50000) * K + (iz + 50000), v = this.vertices.get(key);
    if (v === undefined) { v = this.query(ix * CELL, iz * CELL).y; this.vertices.set(key, v); }
    return v;
  };

  /* height of the ground at a world point: the same two triangles the mesh
   * draws (split on the a-d diagonal) */
  WorldSurface.prototype.height = function (x, z) {
    var ix = Math.floor(x / CELL), iz = Math.floor(z / CELL), u = x / CELL - ix, v = z / CELL - iz;
    var a = this.vertex(ix, iz), b = this.vertex(ix + 1, iz), c = this.vertex(ix, iz + 1), d = this.vertex(ix + 1, iz + 1);
    return u >= v ? a + u * (b - a) + v * (d - b) : a + v * (c - a) + u * (d - c);
  };

  /* the value Track.groundAt() hands out: ground relative to the (single
   * banked) road surface at that station and lateral, so every existing
   * consumer keeps its `worldAtF(st, lat, dz)` contract */
  WorldSurface.prototype.offset = function (st, lat) {
    var p = this.renderer.posAtMetres(st * this.track.step, lat, {});
    return this.height(p.x, p.z) - p.y;
  };

  WorldSurface.prototype.ensureBuffers = function (cells) {
    var r = this.renderer, need = cells * 18;
    if (r.terrPos && r.terrPos.length >= need && r._worldTerrain) return;
    var size = Math.max(need, CAPACITY_CELLS * 18);
    r.terrPos = new Float32Array(size); r.terrCol = new Float32Array(size);
    r.terrain.geometry.setAttribute('position', new global.THREE.BufferAttribute(r.terrPos, 3));
    r.terrain.geometry.setAttribute('color', new global.THREE.BufferAttribute(r.terrCol, 3));
    r._worldTerrain = true;
  };

  WorldSurface.prototype.mesh = function (start, rows) {
    var r = this.renderer, t = this.track;
    var reach = Math.max(Math.abs(t.offsets[0]), Math.abs(t.offsets[t.offsets.length - 1]));
    var minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    /* never throw inside a frame: a window off the end of the track (a probe
     * positioned past the last station, a stage handoff mid-rebuild) clamps
     * to the last station, and a window too wide for the budget narrows its
     * reach rather than faulting the renderer (2026-09-18, peacearch probe) */
    if (!(start >= 0)) start = 0;
    if (start > t.n - 1) start = t.n - 1;
    var end = Math.max(start + 1, Math.min(t.n, start + rows));
    for (var i = start; i < end; i++) {
      if (t.x[i] < minX) minX = t.x[i]; if (t.x[i] > maxX) maxX = t.x[i];
      if (t.y[i] < minZ) minZ = t.y[i]; if (t.y[i] > maxZ) maxZ = t.y[i];
    }
    var x0, x1, z0, z1, cells;
    for (var tries = 0; tries < 6; tries++) {
      x0 = Math.floor((minX - reach) / CELL); x1 = Math.ceil((maxX + reach) / CELL);
      z0 = Math.floor((minZ - reach) / CELL); z1 = Math.ceil((maxZ + reach) / CELL);
      cells = (x1 - x0) * (z1 - z0);
      if (cells > 0 && cells <= CAPACITY_CELLS * 4) break;
      reach *= 0.7;
    }
    if (!(cells > 0)) { r.terrain.geometry.setDrawRange(0, 0); return 0; }
    this.ensureBuffers(cells);
    var P = r.terrPos, C = r.terrCol, p = 0, col = [0, 0, 0];
    function put(x, y, z) { P[p] = x; P[p + 1] = y; P[p + 2] = z; C[p] = col[0]; C[p + 1] = col[1]; C[p + 2] = col[2]; p += 3; }
    for (var x = x0; x < x1; x++) for (var z = z0; z < z1; z++) {
      var a = this.vertex(x, z), b = this.vertex(x + 1, z), c = this.vertex(x, z + 1), d = this.vertex(x + 1, z + 1);
      var lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
      r.groundColour((a + b + c + d) * 0.25, hi - lo, col);
      put(x * CELL, a, z * CELL); put((x + 1) * CELL, d, (z + 1) * CELL); put((x + 1) * CELL, b, z * CELL);
      put(x * CELL, a, z * CELL); put(x * CELL, c, (z + 1) * CELL); put((x + 1) * CELL, d, (z + 1) * CELL);
    }
    r.terrain.geometry.setDrawRange(0, p / 3);
    r.terrain.geometry.attributes.position.needsUpdate = true;
    r.terrain.geometry.attributes.color.needsUpdate = true;
    r.terrain.geometry.computeVertexNormals();
    /* deterministic in world coordinates, so pruning cannot change the
     * surface between windows or travel directions; keep the cache to the
     * neighbourhood of this window */
    if (this.vertices.size > 120000) {
      var keepX0 = x0 - 100, keepX1 = x1 + 100, keepZ0 = z0 - 100, keepZ1 = z1 + 100;
      var self = this;
      this.vertices.forEach(function (v, key) {
        var ix = Math.floor(key / K) - 50000, iz = (key % K) - 50000;
        if (ix < keepX0 || ix > keepX1 || iz < keepZ0 || iz > keepZ1) self.vertices.delete(key);
      });
    }
    return cells;
  };

  global.AidWorldSurface = { WorldSurface: WorldSurface, cell: CELL, bin: BIN };
})(typeof window !== 'undefined' ? window : globalThis);
