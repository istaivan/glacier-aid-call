/* furniture.js — signs, buildings, substations and towers, placed and dated.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * data/furniture_<stage>.json comes out of tools/geo/build_furniture.py and
 * carries real cross-road names intersected against the real centreline, the
 * real WSDOT posted limits, the real transmission-line crossings, and
 * Douglas's own account of which businesses stood in which years.
 *
 * This module turns a window of that into objects. Every item is dated: the
 * era's year decides whether it exists at all, what its sign face looks like,
 * and — for the businesses that burned down and were rebuilt — which of the
 * several buildings that shared a site is the one standing.
 */
(function (global) {
  'use strict';

  var DATA = null;

  function load(stage) {
    return fetch('data/furniture_' + stage + '.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { DATA = j; return j; })
      .catch(function () { DATA = null; return null; });
  }

  function era1971(era) { return era.year >= 1971; }

  /** The posted limit here, for this era. WSDOT gives today's number exactly;
   *  the kernel's ladder carries it back through the decades, which is how
   *  the mountain section reads 45 in the sixties and 25 today, and how the
   *  freeway wears the national 55 between 1974 and 1987. */
  function postedLimit(track, era, s) {
    var api = global.AidKernel.api;
    var cls = track.roadClassAt(s);
    var modern = 0;
    if (DATA && DATA.limits && DATA.limits.length) {
      var mp = track.milepostAt(s);
      for (var i = 0; i < DATA.limits.length; i++) {
        var L = DATA.limits[i];
        if (mp >= L.mp0 && mp <= L.mp1) { modern = L.mph; break; }
      }
    }
    if (era.year >= 2006 && modern) return modern;
    var ladder = api.ac_era_limit_mph(era.year, cls);
    if (!modern) return ladder;
    // keep the shape of the real profile, shifted by the era's ladder
    var todayLadder = api.ac_era_limit_mph(2025, cls);
    var shift = ladder - todayLadder;
    var v = modern + shift;
    return Math.max(15, Math.round(v / 5) * 5);
  }

  // ---- builders -------------------------------------------------------------
  function buildingMesh(T, archetype, era, name) {
    var g = new T.Group();
    var S = global.AidSigns;
    function m(c) { return new T.MeshLambertMaterial({ color: c, flatShading: true }); }
    var wall = m(archetype === 'log_tavern' ? 0x6a5335
                 : archetype === 'bavarian' ? 0xe8dfc8
                 : archetype === 'firehall' ? 0xb03028
                 : archetype === 'powerhouse' ? 0x8a8478
                 : 0xd6cfbe);
    var roof = m(archetype === 'aframe' ? 0x4a3a2c : 0x3f4a45);

    function box(w, h, d, mm, x, y, z) {
      var b = new T.Mesh(new T.BoxGeometry(w, h, d), mm);
      b.position.set(x || 0, y || 0, z || 0);
      return b;
    }

    if (archetype === 'lake') {
      // A marker, deliberately not a building. Real water — the Picture Lake
      // set piece with its reflection — is ROADMAP v0.58 and needs a
      // natural=water polygon and a planar reflection pass. Rendering a box
      // here would be worse than rendering nothing.
      return g;
    }

    if (archetype === 'substation') {
      // fenced yard, steel structure, transformer bank — no building at all
      var fence = m(0x8a8f92);
      for (var s = -1; s <= 1; s += 2) {
        g.add(box(0.1, 2.2, 12, fence, s * 7, 1.1, 0));
        g.add(box(14, 2.2, 0.1, fence, 0, 1.1, s * 6));
      }
      var steel = m(0x9aa0a4);
      for (var k = -1; k <= 1; k++) {
        g.add(box(0.24, 6.5, 0.24, steel, k * 4, 3.25, 2));
      }
      g.add(box(9, 0.3, 0.3, steel, 0, 6.4, 2));
      var tank = new T.Mesh(new T.CylinderGeometry(1.05, 1.05, 2.4, 10),
                            m(0x6f7a72));
      tank.position.set(-2.2, 1.2, -1.5);
      g.add(tank);
      var tank2 = tank.clone(); tank2.position.x = 1.6; g.add(tank2);
      return g;
    }

    if (archetype === 'aframe') {
      var a = new T.Mesh(new T.ConeGeometry(5.2, 8.0, 4), roof);
      a.rotation.y = Math.PI / 4;
      a.position.y = 4.0;
      g.add(a);
      g.add(box(6.5, 2.4, 0.2, m(0x2a3840), 0, 1.4, 3.4));
    } else if (archetype === 'powerhouse') {
      g.add(box(11, 6.5, 7, wall, 0, 3.25, 0));
      g.add(box(11.6, 0.5, 7.6, roof, 0, 6.7, 0));
      var pen = new T.Mesh(new T.CylinderGeometry(0.85, 0.85, 16, 8), m(0x5a5f5c));
      pen.rotation.x = 1.05; pen.position.set(-7, 6, -7);
      g.add(pen);
    } else if (archetype === 'firehall') {
      g.add(box(13, 5.2, 9, wall, 0, 2.6, 0));
      g.add(box(13.6, 0.4, 9.6, roof, 0, 5.4, 0));
      for (var b2 = -1; b2 <= 1; b2 += 2) {
        g.add(box(4.0, 3.6, 0.2, m(0xe8e4d8), b2 * 2.6, 1.8, 4.6));
      }
    } else if (archetype === 'motel') {
      g.add(box(20, 3.2, 7, wall, 0, 1.6, 0));
      g.add(box(20.6, 0.35, 7.6, roof, 0, 3.4, 0));
    } else if (archetype === 'bavarian') {
      g.add(box(10, 5.0, 8, wall, 0, 2.5, 0));
      var gr = new T.Mesh(new T.CylinderGeometry(0.01, 6.4, 4.2, 4), roof);
      gr.rotation.y = Math.PI / 4; gr.position.y = 7.0;
      g.add(gr);
      for (var t2 = 0; t2 < 4; t2++) {
        g.add(box(0.16, 5.0, 0.16, m(0x5a4530), -3.6 + t2 * 2.4, 2.5, 4.05));
      }
    } else {
      var W = archetype === 'cabin' ? 6 : archetype === 'diner' ? 9 : 12;
      var H = archetype === 'cabin' ? 3.0 : 4.2;
      var D = archetype === 'cabin' ? 5 : 8;
      g.add(box(W, H, D, wall, 0, H / 2, 0));
      g.add(box(W + 0.8, 0.4, D + 0.8, roof, 0, H + 0.2, 0));
      if (archetype === 'diner' || archetype === 'store' || archetype === 'roadhouse') {
        g.add(box(W * 0.86, 1.9, 0.15, m(0x2a3840), 0, H * 0.52, D / 2 + 0.1));
        // porch across the front
        g.add(box(W + 1.2, 0.22, 2.2, roof, 0, H * 0.78, D / 2 + 1.1));
        for (var pp = -1; pp <= 1; pp += 2) {
          g.add(box(0.16, H * 0.78, 0.16, m(0x6b563c),
                    pp * (W / 2 - 0.4), H * 0.39, D / 2 + 2.0));
        }
      }
      if (archetype === 'gas' || archetype === 'garage') {
        g.add(box(9, 0.35, 6, roof, 0, 4.4, D / 2 + 3.2));
        for (var c2 = -1; c2 <= 1; c2 += 2) {
          g.add(box(0.22, 4.2, 0.22, m(0x9a9a94), c2 * 3.6, 2.1, D / 2 + 3.2));
        }
      }
    }

    // the business's own sign, on the pole out front
    if (name) {
      var sign = S.onPost(S.entrance(name, null, era.year < 1975 ? 1 : 0),
                          4.2, 1.6, 2.6);
      sign.position.set(0, 0, 7.5);
      g.add(sign);
    }
    return g;
  }

  function towerMesh(T, kv) {
    var g = new T.Group();
    var steel = new T.MeshLambertMaterial({ color: 0x9aa0a4, flatShading: true });
    var h = kv >= 500 ? 42 : kv >= 230 ? 34 : 26;
    var wSpread = kv >= 500 ? 9 : kv >= 230 ? 7 : 5;
    for (var s = -1; s <= 1; s += 2) {
      var leg = new T.Mesh(new T.BoxGeometry(0.32, h, 0.32), steel);
      leg.position.set(s * wSpread * 0.28, h / 2, 0);
      leg.rotation.z = -s * 0.06;
      g.add(leg);
    }
    var arms = kv >= 500 ? 3 : 2;
    for (var a = 0; a < arms; a++) {
      var y = h * (0.62 + a * 0.16);
      var arm = new T.Mesh(new T.BoxGeometry(wSpread * 2, 0.3, 0.3), steel);
      arm.position.y = y;
      g.add(arm);
      for (var q = -1; q <= 1; q += 2) {
        var str = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 2.2, 6),
                             new T.MeshLambertMaterial({ color: 0xd8d2c4 }));
        str.position.set(q * wSpread, y - 1.2, 0);
        g.add(str);
      }
    }
    return g;
  }

  // ---- the window -----------------------------------------------------------
  function between(track, era, s0, s1) {
    var out = [];
    if (!DATA) return out;
    var S = global.AidSigns;
    var y = era.year;
    var g1971 = era1971(era);

    function add(s, lat, yaw, build) {
      out.push({ s: s, lat: lat, yaw: yaw || 0, build: build });
    }

    // cross-road name blades
    var cr = DATA.crossroads || [];
    for (var i = 0; i < cr.length; i++) {
      var c = cr[i];
      if (c.s < s0 || c.s > s1) continue;
      (function (c) {
        add(c.s, c.side * 7.5, 0, function (T, e) {
          return S.onPost(S.crossRoad(c.name, g1971), 3.4, 0.85, 2.4);
        });
      })(c);
    }

    // posted speed limit, at each change and at intervals
    var lastLimit = -1;
    for (var m = Math.floor(s0 / 500) * 500; m <= s1; m += 500) {
      if (m < s0) continue;
      var lim = postedLimit(track, era, m);
      if (lim === lastLimit && (m % 2500) !== 0) continue;
      lastLimit = lim;
      (function (lim) {
        add(m, -6.8, 0, function (T, e) {
          return S.onPost(S.speedLimit(lim, e.signFace), 1.5, 1.9, 1.9);
        });
      })(lim);
    }

    // curve warnings where the geometry genuinely warrants one
    for (var st = Math.max(0, Math.floor(s0 / track.step));
         st < Math.min(track.n, Math.floor(s1 / track.step)); st += 4) {
      var k = track.curv[st];
      if (Math.abs(k) < 1 / 140) continue;
      var adv = Math.round(Math.sqrt(Math.abs(1 / k) * 0.30) * 2.237 / 5) * 5;
      (function (k, adv) {
        add(st * track.step, -7.0, 0, function (T, e) {
          return S.onPost(S.warning(k > 0 ? 'left' : 'right',
                                    Math.max(10, Math.min(55, adv))),
                          1.5, 1.5, 1.9);
        });
      })(k, adv);
      st += 12;
    }

    // milepost paddles
    var mps = DATA.mileposts || [];
    for (var p = 0; p < mps.length; p++) {
      if (mps[p].s < s0 || mps[p].s > s1) continue;
      (function (mp) {
        add(mp.s, -6.2, 0, function (T, e) {
          return S.onPost(S.milepost(mp.mp), 0.5, 1.0, 1.3);
        });
      })(mps[p]);
    }

    // Douglas's businesses, each one dated
    var pl = DATA.places || [];
    for (var q = 0; q < pl.length; q++) {
      var P = pl[q];
      if (P.s < s0 || P.s > s1) continue;
      if (y < P.open || y > P.close) continue;      // burned, or not built yet
      (function (P) {
        add(P.s, P.side * 22, 0, function (T, e) {
          return buildingMesh(T, P.archetype, e,
                              P.archetype === 'substation' ? null : P.name);
        });
      })(P);
    }

    // the developments
    var dv = DATA.developments || [];
    for (var d = 0; d < dv.length; d++) {
      var D = dv[d];
      if (D.s < s0 || D.s > s1) continue;
      if (y < D.open || y > D.close) continue;
      (function (D) {
        add(D.s, D.side * 9, 0, function (T, e) {
          return S.onPost(S.entrance(D.name, 'ENTRANCE', e.year < 1990 ? 1 : 0),
                          5.2, 1.9, 2.2);
        });
      })(D);
    }

    // state route junctions
    var jc = DATA.junctions || [];
    for (var j = 0; j < jc.length; j++) {
      var J = jc[j];
      if (J.s < s0 || J.s > s1) continue;
      (function (J) {
        var num = J.route.replace(/[^0-9]/g, '');
        add(J.s, J.side * 8.5, 0, function (T, e) {
          var grp = new T.Group();
          grp.add(S.onPost(S.shield(num, e.shieldStyle), 1.5, 1.5, 2.6));
          var gd = S.onPost(S.guide([J.name], g1971), 3.6, 1.1, 1.2);
          grp.add(gd);
          return grp;
        });
      })(J);
    }

    // transmission crossings — the 115 kV and 230 kV spans over the highway
    var xs = DATA.crossings || [];
    for (var x = 0; x < xs.length; x++) {
      var X = xs[x];
      if (X.s < s0 || X.s > s1) continue;
      if (!X.kv || X.kv < 100) continue;
      (function (X) {
        for (var side = -1; side <= 1; side += 2) {
          (function (side) {
            add(X.s, side * 48, 0, function (T, e) {
              return towerMesh(T, X.kv);
            });
          })(side);
        }
      })(X);
    }

    return out;
  }

  global.AidFurniture = {
    load: load,
    between: between,
    postedLimit: postedLimit,
    get data() { return DATA; }
  };
})(window);
