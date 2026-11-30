/* choppers.js — era-gated rotary-wing meshes for the PLAYER aircraft.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * Ambient traffic helos live in aircraft.js. THIS file is what you FLY when
 * G.airEnabled and an AIR mission hands you the bird at an L.Z.
 *
 * Archetypes only — no operator liveries, no registrations. Envelopes match
 * ac_heli_set() / the ROTARY WING DATA splash page:
 *   0 piston bubble   1 turbine single   2 twin EMS clamshell
 *   3 modern light    4 navy SAR medium  5 Canadian SAR heavy / tandem
 */
(function (global) {
  'use strict';

  var CACHE = {};

  function mat(T, c, opts) {
    var o = { color: c, flatShading: true };
    if (opts) for (var k in opts) o[k] = opts[k];
    return new T.MeshLambertMaterial(o);
  }

  function box(T, w, h, d, m, x, y, z) {
    var b = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    b.position.set(x || 0, y || 0, z || 0);
    return b;
  }

  /**
   * Build (or reuse) a flyable helo for airframe index 0..5.
   * Returns a THREE.Group with userData.rotor / .tailRotor for spin.
   */
  function build(T, airframe) {
    var idx = Math.max(0, Math.min(5, airframe | 0));
    var key = 'heli|' + idx;
    if (CACHE[key]) return CACHE[key].clone();

    var g = new T.Group();
    var body = mat(T, 0xc8ccd0);
    var dark = mat(T, 0x3a4048);
    var glass = mat(T, 0x6a90b8, { transparent: true, opacity: 0.55 });
    var red = mat(T, 0xb02820);
    var skid = mat(T, 0x2a2c30);
    var discM = new T.MeshBasicMaterial({
      color: 0xaab0b6, transparent: true, opacity: 0.28, side: T.DoubleSide
    });

    var rotor = null;
    var tailRotor = null;

    if (idx === 0) {
      /* 1950s piston light / bubble — lattice boom, teetering two-blade look */
      var bubble = new T.Mesh(new T.SphereGeometry(1.35, 10, 8), glass);
      bubble.scale.set(1.1, 0.95, 1.25);
      bubble.position.set(0.4, 1.5, 0);
      g.add(bubble);
      g.add(box(T, 1.6, 1.1, 2.2, body, -0.6, 1.15, 0));
      /* exposed lattice boom */
      for (var i = 0; i < 6; i++) {
        var bz = -1.4 - i * 0.55;
        g.add(box(T, 0.12, 0.12, 0.55, dark, -0.9 - i * 0.08, 1.3, bz));
        g.add(box(T, 0.08, 0.55, 0.08, dark, -0.9 - i * 0.08, 1.05, bz));
      }
      g.add(box(T, 0.35, 0.9, 0.2, dark, -4.0, 1.5, 0));
      /* skids */
      g.add(box(T, 0.12, 0.12, 3.4, skid, 0, 0.25, -0.85));
      g.add(box(T, 0.12, 0.12, 3.4, skid, 0, 0.25, 0.85));
      g.add(box(T, 0.1, 0.9, 0.1, skid, 0.9, 0.7, -0.85));
      g.add(box(T, 0.1, 0.9, 0.1, skid, 0.9, 0.7, 0.85));
      g.add(box(T, 0.1, 0.9, 0.1, skid, -0.9, 0.7, -0.85));
      g.add(box(T, 0.1, 0.9, 0.1, skid, -0.9, 0.7, 0.85));
      /* external litter panniers */
      g.add(box(T, 1.8, 0.55, 0.7, red, 0.2, 0.85, -1.35));
      g.add(box(T, 1.8, 0.55, 0.7, red, 0.2, 0.85, 1.35));
      rotor = new T.Mesh(new T.CircleGeometry(4.2, 16), discM);
      rotor.rotation.x = -Math.PI / 2;
      rotor.position.set(0, 2.55, 0);
      g.add(rotor);
      g.add(box(T, 0.18, 0.55, 0.18, dark, 0, 2.35, 0));
      tailRotor = new T.Mesh(new T.CircleGeometry(0.55, 10), discM);
      tailRotor.position.set(-4.05, 1.55, 0.35);
      g.add(tailRotor);

    } else if (idx === 1) {
      /* 1970s turbine single — longer cabin, high skids, exhaust stub */
      g.add(box(T, 2.2, 1.6, 4.4, body, 0, 1.4, 0));
      g.add(box(T, 1.6, 1.0, 1.4, glass, 1.6, 1.5, 0));
      g.add(box(T, 0.9, 0.7, 0.9, dark, -0.2, 2.35, 0)); /* intake */
      g.add(box(T, 0.5, 0.4, 1.6, dark, -2.4, 1.9, 0));
      for (var s = -1; s <= 1; s += 2) {
        g.add(box(T, 0.12, 0.12, 3.8, skid, 0, 0.2, s * 1.0));
        g.add(box(T, 0.1, 1.1, 0.1, skid, 1.2, 0.75, s * 1.0));
        g.add(box(T, 0.1, 1.1, 0.1, skid, -1.2, 0.75, s * 1.0));
      }
      g.add(box(T, 0.55, 0.55, 3.2, body, -3.6, 1.55, 0));
      g.add(box(T, 0.25, 1.1, 0.5, dark, -5.1, 1.9, 0));
      rotor = new T.Mesh(new T.CircleGeometry(5.0, 18), discM);
      rotor.rotation.x = -Math.PI / 2;
      rotor.position.set(0, 2.75, 0);
      g.add(rotor);
      g.add(box(T, 0.2, 0.5, 0.2, dark, 0, 2.55, 0));
      tailRotor = new T.Mesh(new T.CircleGeometry(0.7, 10), discM);
      tailRotor.position.set(-5.15, 2.0, 0.4);
      g.add(tailRotor);

    } else if (idx === 2) {
      /* 1980s twin EMS / clamshell rear — boxy cabin, dual engines */
      g.add(box(T, 2.6, 2.0, 5.2, body, 0, 1.6, 0));
      g.add(box(T, 2.0, 1.1, 1.6, glass, 2.0, 1.7, 0));
      /* clamshell rear doors */
      g.add(box(T, 0.15, 1.6, 1.1, dark, -2.7, 1.4, -0.7));
      g.add(box(T, 0.15, 1.6, 1.1, dark, -2.7, 1.4, 0.7));
      for (var e = -1; e <= 1; e += 2) {
        g.add(box(T, 1.4, 0.7, 0.7, dark, 0.3, 2.7, e * 1.05));
      }
      for (var s2 = -1; s2 <= 1; s2 += 2) {
        g.add(box(T, 0.14, 0.14, 4.2, skid, 0, 0.22, s2 * 1.15));
        g.add(box(T, 0.12, 1.2, 0.12, skid, 1.4, 0.8, s2 * 1.15));
        g.add(box(T, 0.12, 1.2, 0.12, skid, -1.4, 0.8, s2 * 1.15));
      }
      g.add(box(T, 0.6, 0.6, 3.6, body, -4.0, 1.7, 0));
      g.add(box(T, 0.3, 1.2, 0.55, dark, -5.7, 2.1, 0));
      /* red EMS stripe */
      g.add(box(T, 2.65, 0.35, 5.25, red, 0, 1.1, 0));
      rotor = new T.Mesh(new T.CircleGeometry(5.6, 20), discM);
      rotor.rotation.x = -Math.PI / 2;
      rotor.position.set(0, 3.2, 0);
      g.add(rotor);
      g.add(box(T, 0.22, 0.55, 0.22, dark, 0, 2.95, 0));
      tailRotor = new T.Mesh(new T.CircleGeometry(0.75, 10), discM);
      tailRotor.position.set(-5.75, 2.2, 0.45);
      g.add(tailRotor);

    } else if (idx === 5) {
      /* Canadian tandem-rotor SAR (Labrador-class) — two big discs, no tail */
      g.add(box(T, 2.8, 2.2, 8.5, body, 0, 1.8, 0));
      g.add(box(T, 2.2, 1.2, 2.0, glass, 3.6, 1.9, 0));
      g.add(box(T, 2.4, 1.6, 1.8, dark, -3.8, 1.6, 0)); /* rear ramp mass */
      for (var s3 = -1; s3 <= 1; s3 += 2) {
        g.add(box(T, 0.16, 0.16, 5.5, skid, 0.5, 0.25, s3 * 1.3));
        g.add(box(T, 0.14, 1.3, 0.14, skid, 2.5, 0.9, s3 * 1.3));
        g.add(box(T, 0.14, 1.3, 0.14, skid, -2.0, 0.9, s3 * 1.3));
      }
      var r1 = new T.Mesh(new T.CircleGeometry(5.2, 18), discM);
      r1.rotation.x = -Math.PI / 2;
      r1.position.set(2.4, 3.3, 0);
      g.add(r1);
      var r2 = new T.Mesh(new T.CircleGeometry(5.2, 18), discM);
      r2.rotation.x = -Math.PI / 2;
      r2.position.set(-2.8, 3.3, 0);
      g.add(r2);
      g.add(box(T, 0.25, 0.6, 0.25, dark, 2.4, 3.0, 0));
      g.add(box(T, 0.25, 0.6, 0.25, dark, -2.8, 3.0, 0));
      rotor = r1;
      tailRotor = r2; /* second main — spin opposite in animate() */

    } else {
      /* 2000s modern light twin / fenestron, or navy SAR medium (idx 3/4) */
      var big = idx === 4;
      var scale = big ? 1.25 : 1.0;
      g.add(box(T, 2.5 * scale, 1.9 * scale, 5.0 * scale, body, 0, 1.55 * scale, 0));
      g.add(box(T, 1.9 * scale, 1.0 * scale, 1.5 * scale, glass, 1.9 * scale, 1.65 * scale, 0));
      for (var e2 = -1; e2 <= 1; e2 += 2) {
        g.add(box(T, 1.2 * scale, 0.65 * scale, 0.65 * scale, dark,
                  0.2 * scale, 2.65 * scale, e2 * 1.0 * scale));
      }
      for (var s4 = -1; s4 <= 1; s4 += 2) {
        g.add(box(T, 0.14, 0.14, 4.0 * scale, skid, 0, 0.22, s4 * 1.1 * scale));
        g.add(box(T, 0.12, 1.15 * scale, 0.12, skid, 1.3 * scale, 0.78 * scale, s4 * 1.1 * scale));
        g.add(box(T, 0.12, 1.15 * scale, 0.12, skid, -1.3 * scale, 0.78 * scale, s4 * 1.1 * scale));
      }
      g.add(box(T, 0.55 * scale, 0.55 * scale, 3.4 * scale, body, -3.8 * scale, 1.65 * scale, 0));
      /* fenestron shroud */
      var fen = new T.Mesh(new T.TorusGeometry(0.7 * scale, 0.12 * scale, 6, 14), dark);
      fen.position.set(-5.4 * scale, 1.75 * scale, 0);
      g.add(fen);
      if (big) g.add(box(T, 0.4 * scale, 0.4 * scale, 1.8 * scale, red, 0, 0.9 * scale, 0));
      else g.add(box(T, 2.55 * scale, 0.3 * scale, 5.05 * scale, red, 0, 1.0 * scale, 0));
      rotor = new T.Mesh(new T.CircleGeometry(5.4 * scale, 20), discM);
      rotor.rotation.x = -Math.PI / 2;
      rotor.position.set(0, 3.1 * scale, 0);
      g.add(rotor);
      g.add(box(T, 0.22, 0.55 * scale, 0.22, dark, 0, 2.85 * scale, 0));
      tailRotor = new T.Mesh(new T.CircleGeometry(0.55 * scale, 10), discM);
      tailRotor.position.set(-5.4 * scale, 1.75 * scale, 0);
      g.add(tailRotor);
    }

    if (rotor) rotor.name = 'mainRotor';
    if (tailRotor) tailRotor.name = 'tailRotor';
    g.userData.airframe = idx;
    g.userData.isHeli = true;

    CACHE[key] = g;
    var out = g.clone(true);
    out.userData.airframe = idx;
    out.userData.isHeli = true;
    return out;
  }

  function findNamed(group, name) {
    if (!group) return null;
    if (group.name === name) return group;
    var kids = group.children || [];
    for (var i = 0; i < kids.length; i++) {
      var f = findNamed(kids[i], name);
      if (f) return f;
    }
    return null;
  }

  /** Spin rotors; call every frame while airborne. */
  function animate(group, dt, load) {
    if (!group) return;
    var spd = 18 + (load || 0.5) * 22;
    var r = findNamed(group, 'mainRotor');
    var t = findNamed(group, 'tailRotor');
    if (r) r.rotation.z += spd * dt;
    if (t) {
      /* tandem: second disc opposite; fenestron/tail: spin about local Y-ish */
      if ((group.userData && group.userData.airframe) === 5) t.rotation.z -= spd * dt;
      else t.rotation.y += spd * 1.6 * dt;
    }
  }

  /** Map calendar year → airframe index (same as game.airframeFor + SAR). */
  function forYear(year, canadian) {
    if (canadian) {
      if (year < 2002) return 5; /* tandem Labrador era */
      return 3;                 /* modern heavy still uses light-twin massing */
    }
    if (year < 1965) return 0;
    if (year < 1978) return 1;
    if (year < 1990) return 2;
    if (year < 2005) return 3;
    return 3;
  }

  global.AidChoppers = {
    build: build,
    animate: animate,
    forYear: forYear
  };
})(typeof window !== 'undefined' ? window : globalThis);
