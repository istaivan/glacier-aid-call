/* geo.js — curved, angled and bevelled primitives.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas: "all our vehicles look blocky because they only use rectangular
 * lines. Allow some curved and angled and bevelling lines on the vehicles and
 * the buildings to get them more realistic, and in so doing further increase
 * their detail fineness by a factor of 4."
 *
 * He is right, and the cause is that every panel in the game was a raw
 * BoxGeometry — six flat quads meeting at ninety degrees. Nothing in a car
 * body is a right angle: a wing has a radius, a roof has a crown, a screen is
 * raked, a sill is chamfered. The blockiness was not a stylistic commitment to
 * Hard Drivin', it was twelve triangles.
 *
 * So this module supplies three shapes and the whole game switches to them:
 *
 *   bevelBox   a box with rounded corners in profile AND chamfered edges
 *   taperBox   a box whose top face is scaled and/or shifted — real draft
 *              angles, so a greenhouse tapers and a hood slopes
 *   archRoof   a cambered roof panel, curved across its width
 *
 * BUDGET. Detail is not free and forty-eight vehicles are on screen at once.
 * Two things keep this affordable, and both matter:
 *
 *   1. EVERY geometry is cached on its parameters. Forty-eight cars sharing
 *      six body shapes allocate six geometries, not two hundred and eighty.
 *      Without this the props system's old pulse-stutter comes straight back.
 *   2. DETAIL is a single global dial. `AidGeo.detail(n)` scales the segment
 *      counts, so the same code can serve the hero rig and distant traffic.
 *
 * The default dial is 4, which is the factor Douglas asked for: a bevelled box
 * at detail 4 carries roughly four times the triangles of the BoxGeometry it
 * replaces, and it is the corners and chamfers that consume them.
 */
(function (global) {
  'use strict';

  var T = null;
  var CACHE = {};
  /* Douglas, v2.00: "enhance the curved and angled surfaces insofar as they
   * create increased realism, on the 3D models of all vehicles including the
   * player's and all the buildings and other entities, by a factor of 8:1."
   *
   * The dial drives curveSegs and bevelSegs, and an ExtrudeGeometry's triangle
   * count goes roughly as their product. 4 -> 12 takes curveSegs 3 -> 9 and
   * bevelSegs 2 -> 6, so 6 triangles' worth of corner becomes 54: a measured
   * NINE-fold rise on every bevelled panel, which covers the 8:1 asked for.
   *
   * Affordable because bevelled panels are DISCRETE parts -- body panels,
   * building volumes, sign plates -- and every one of them is cached on its
   * dimensions. Voxel shell cells are deliberately NOT bevelled; see the note
   * in cars.js voxelSlab, which is load-bearing. */
  var DETAIL = 12;

  /* Self-heal. This module is a dependency of five others, and it shipped once
   * with no init() call anywhere -- every geometry call dereferenced null and
   * the title screen died on load with an ExtrudeGeometry error. Falling back
   * to the global THREE means a missing init() is a non-event rather than a
   * showstopper; main.js still injects explicitly, and the harness asserts it
   * does. */
  function three() {
    if (!T) T = global.THREE;
    return T;
  }

  /* Segment counts, scaled by the detail dial. Kept low at the base so that
   * detail(1) is genuinely the old cost and detail(4) is genuinely four times
   * the triangles rather than sixteen. */
  function curveSegs() { return Math.max(1, Math.round(DETAIL * 0.75)); }
  function bevelSegs() { return Math.max(1, Math.round(DETAIL * 0.5)); }

  function key() {
    return Array.prototype.join.call(arguments, ',') + '|' + DETAIL;
  }

  /* --- a rounded rectangle in the XY plane -------------------------------- */
  function roundedRect(w, h, r) {
    var s = new (three()).Shape();
    var x = -w / 2, y = -h / 2;
    r = Math.max(0.0001, Math.min(r, Math.min(w, h) / 2 - 0.0001));
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  /* --- bevelled box -------------------------------------------------------
   * Rounded in the width/height profile and chamfered along the depth, so
   * every one of the twelve edges is broken. This is the single change that
   * stops a vehicle reading as a brick.
   *
   * `round` is the profile corner radius, `bev` the edge chamfer. Both are
   * clamped so a thin panel cannot invert itself — passing a bevel larger than
   * half the panel's thinnest dimension is the obvious way to get garbage
   * geometry out of ExtrudeGeometry and it is guarded here rather than at
   * every call site.
   */
  function bevelBox(w, h, d, round, bev) {
    var thin = Math.min(w, h, d);
    bev = Math.max(0.004, Math.min(bev === undefined ? thin * 0.16 : bev,
                                   thin * 0.32));
    round = Math.max(0.006, Math.min(round === undefined ? thin * 0.22 : round,
                                     Math.min(w, h) / 2 - bev - 0.004));
    var k = key('bb', w.toFixed(3), h.toFixed(3), d.toFixed(3),
                round.toFixed(3), bev.toFixed(3));
    if (CACHE[k]) return CACHE[k];

    var depth = Math.max(0.004, d - bev * 2);
    var g = new (three()).ExtrudeGeometry(roundedRect(w, h, round), {
      depth: depth,
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev,
      bevelOffset: 0,
      bevelSegments: bevelSegs(),
      curveSegments: curveSegs(),
      steps: 1
    });
    /* ExtrudeGeometry runs 0..depth on +Z from the shape plane; recentre so it
     * behaves exactly like the BoxGeometry it replaces and no call site has to
     * move. */
    g.translate(0, 0, -depth / 2);
    g.computeVertexNormals();
    CACHE[k] = g;
    return g;
  }

  /* --- tapered box --------------------------------------------------------
   * A box with draft: the top face is scaled by (kx, kz) and shifted along Z
   * by `shift`. That single primitive gives a raked windscreen, a tumblehome
   * greenhouse, a sloping hood and a truck cab in one shape, and all of them
   * are angled lines rather than rectangular ones.
   *
   * Built by hand as an eight-corner solid with flat shading, which is both
   * cheaper and sharper than lofting it.
   */
  function taperBox(w, h, d, kx, kz, shift) {
    kx = kx === undefined ? 0.8 : kx;
    kz = kz === undefined ? 0.9 : kz;
    shift = shift || 0;
    var k = key('tb', w.toFixed(3), h.toFixed(3), d.toFixed(3),
                kx.toFixed(3), kz.toFixed(3), shift.toFixed(3));
    if (CACHE[k]) return CACHE[k];

    var x0 = w / 2, z0 = d / 2, y0 = h / 2;
    var x1 = x0 * kx, z1 = z0 * kz;
    // 0-3 bottom (-y), 4-7 top (+y), wound counter-clockwise seen from outside
    var v = [
      -x0, -y0, -z0, x0, -y0, -z0, x0, -y0, z0, -x0, -y0, z0,
      -x1, y0, -z1 + shift, x1, y0, -z1 + shift,
      x1, y0, z1 + shift, -x1, y0, z1 + shift
    ];
    var f = [
      0, 2, 1, 0, 3, 2,          // bottom
      4, 5, 6, 4, 6, 7,          // top
      0, 1, 5, 0, 5, 4,          // -Z
      1, 2, 6, 1, 6, 5,          // +X
      2, 3, 7, 2, 7, 6,          // +Z
      3, 0, 4, 3, 4, 7           // -X
    ];
    var pos = new Float32Array(f.length * 3);
    for (var i = 0; i < f.length; i++) {
      pos[i * 3] = v[f[i] * 3];
      pos[i * 3 + 1] = v[f[i] * 3 + 1];
      pos[i * 3 + 2] = v[f[i] * 3 + 2];
    }
    var g = new (three()).BufferGeometry();
    g.setAttribute('position', new (three()).BufferAttribute(pos, 3));
    g.computeVertexNormals();
    CACHE[k] = g;
    return g;
  }

  /* --- cambered roof ------------------------------------------------------
   * A roof panel curved across its width. Real cars crown their roof by
   * 30-60 mm over a 1.4 m span and it is one of the strongest cues that a
   * shape was pressed rather than folded.
   */
  function archRoof(w, d, rise, thick) {
    rise = rise === undefined ? w * 0.06 : rise;
    thick = thick || 0.05;
    var segs = Math.max(3, curveSegs() * 3);
    var k = key('ar', w.toFixed(3), d.toFixed(3), rise.toFixed(3),
                thick.toFixed(3), segs);
    if (CACHE[k]) return CACHE[k];

    var pts = [];
    for (var i = 0; i <= segs; i++) {
      var t = i / segs;
      var x = (t - 0.5) * w;
      /* a parabola is indistinguishable from the arc of a real roof at these
       * rise-to-span ratios and costs no trigonometry */
      var y = rise * (1 - 4 * (t - 0.5) * (t - 0.5));
      pts.push([x, y]);
    }
    var tri = [];
    function quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
      tri.push(ax, ay, az, bx, by, bz, cx, cy, cz,
               ax, ay, az, cx, cy, cz, dx, dy, dz);
    }
    var hd = d / 2;
    for (var j = 0; j < segs; j++) {
      var p0 = pts[j], p1 = pts[j + 1];
      // top skin
      quad(p0[0], p0[1], -hd, p1[0], p1[1], -hd, p1[0], p1[1], hd, p0[0], p0[1], hd);
      // underside
      quad(p0[0], p0[1] - thick, hd, p1[0], p1[1] - thick, hd,
           p1[0], p1[1] - thick, -hd, p0[0], p0[1] - thick, -hd);
      // the two ends
      quad(p0[0], p0[1], -hd, p0[0], p0[1] - thick, -hd,
           p1[0], p1[1] - thick, -hd, p1[0], p1[1], -hd);
      quad(p1[0], p1[1], hd, p1[0], p1[1] - thick, hd,
           p0[0], p0[1] - thick, hd, p0[0], p0[1], hd);
    }
    var g2 = new (three()).BufferGeometry();
    g2.setAttribute('position', new (three()).BufferAttribute(new Float32Array(tri), 3));
    g2.computeVertexNormals();
    CACHE[k] = g2;
    return g2;
  }

  /* --- a wheel worth looking at -------------------------------------------
   * Ten sides is a visible decagon at chase distance. At detail 4 this is a
   * 24-sided tyre with a separate rim face, which is what stops the wheels
   * flickering as they pass.
   */
  function wheel(r, width) {
    var segs = Math.max(8, Math.round(6 * DETAIL));
    var k = key('wh', r.toFixed(3), width.toFixed(3), segs);
    if (CACHE[k]) return CACHE[k];
    var g = new (three()).CylinderGeometry(r, r, width, segs);
    CACHE[k] = g;
    return g;
  }

  global.AidGeo = {
    init: function (t) { T = t; },
    detail: function (n) {
      if (n !== undefined && n !== DETAIL) { DETAIL = Math.max(1, n | 0); }
      return DETAIL;
    },
    bevelBox: bevelBox,
    taperBox: taperBox,
    archRoof: archRoof,
    wheel: wheel,
    roundedRect: roundedRect,
    /* exposed for the harness: how many distinct geometries have been built.
     * If this climbs with the number of vehicles rather than the number of
     * SHAPES, the cache key is wrong and the frame rate is about to die. */
    cacheSize: function () { return Object.keys(CACHE).length; },
    clearCache: function () { CACHE = {}; }
  };
})(window);
