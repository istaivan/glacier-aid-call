/* poles.js — the North line, head by head, decade by decade.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas described the two ends of the ladder from memory of the road, and
 * those descriptions are the spec:
 *
 *   OLD — "a backward 4 numeral appearance with the insulators". A wood pole,
 *   one wood crossarm through it, and a diagonal knee brace running from the
 *   pole up to the arm. Pole + arm + brace really does read as a mirrored 4.
 *   The insulators stand UPRIGHT on top of the arm on short pins, so the
 *   energised parts sit at exactly perch height with barely a wingspan
 *   between them — which is precisely the geometry that electrocuted raptors
 *   and is why these heads were eventually rebuilt.
 *
 *   NEW — "a left bracket ] with a hyphen sticking out of halfway up". A bare
 *   vertical shaft with short arms at top and bottom and one more halfway,
 *   all on the same side: davit-arm vertical construction. The phases are
 *   stacked with real separation and nothing energised sits above a perch.
 *
 * The seven rungs between them are a documented best guess at how a Puget
 * country 55 kV line actually aged, not a claim of record. docs/POLE_LINE.md
 * states which is which.
 *
 * Each pole also carries its cream mile/pole plate — see numberFor().
 */
(function (global) {
  'use strict';

  var T = null;   // THREE, injected at init

  var WOOD = 0x6b5a44, WOOD_OLD = 0x5d4f3c, XARM = 0x7a6950;
  var PORC = 0xd8d2c4, GLASS = 0x9fc4c8, GREY = 0x9a9a96, STEEL = 0x8e9296;

  var MATS = {};
  function mat(key, color, opts) {
    if (!MATS[key]) {
      var o = { color: color, flatShading: true };
      if (opts) for (var k in opts) o[k] = opts[k];
      MATS[key] = new T.MeshLambertMaterial(o);
    }
    return MATS[key];
  }

  function box(w, h, d, m) { return new T.Mesh(new T.BoxGeometry(w, h, d), m); }
  function cyl(r1, r2, h, seg, m) {
    return new T.Mesh(new T.CylinderGeometry(r1, r2, h, seg || 6), m);
  }

  /* --- insulator families -------------------------------------------------
   * pin      short porcelain/glass bell standing UP on the arm (the hazard)
   * post     stubby porcelain post, still upright but taller and wider spaced
   * susp     a string of discs hanging BELOW the arm
   * polymer  slim grey composite rod, horizontal off a davit
   */
  function insulatorPin(era) {
    var g = new T.Group();
    var colour = era < 2 ? GLASS : PORC;
    var bell = cyl(0.085, 0.11, 0.22, 8, mat('ins_pin' + (era < 2 ? 'g' : 'p'), colour));
    bell.position.y = 0.11;
    var pin = cyl(0.03, 0.03, 0.14, 5, mat('pin', 0x55524c));
    pin.position.y = -0.02;
    g.add(pin, bell);
    return g;
  }

  function insulatorPost() {
    var g = new T.Group();
    var body = cyl(0.075, 0.09, 0.42, 8, mat('ins_post', PORC));
    body.position.y = 0.21;
    for (var i = 0; i < 3; i++) {
      var sk = cyl(0.14, 0.14, 0.03, 8, mat('ins_skirt', PORC));
      sk.position.y = 0.09 + i * 0.13;
      g.add(sk);
    }
    g.add(body);
    return g;
  }

  function insulatorSusp(discs) {
    var g = new T.Group();
    for (var i = 0; i < discs; i++) {
      var d = cyl(0.11, 0.11, 0.035, 8, mat('ins_disc', PORC));
      d.position.y = -0.12 - i * 0.11;
      g.add(d);
    }
    return g;
  }

  function insulatorPolymer(len) {
    var g = new T.Group();
    var rod = cyl(0.035, 0.035, len, 6, mat('ins_poly', 0x8a8f8c));
    rod.rotation.z = Math.PI / 2;
    rod.position.x = len / 2;
    g.add(rod);
    var cap = cyl(0.07, 0.07, 0.05, 8, mat('ins_cap', 0x6d7270));
    cap.rotation.z = Math.PI / 2;
    cap.position.x = len;
    g.add(cap);
    return g;
  }

  /* --- the backward 4 -----------------------------------------------------
   * The whole silhouette Douglas named: crossarm through the shaft, diagonal
   * knee brace beneath it on ONE side. Mirrored, it is a 4.
   */
  function crossarm(width, y, braceSide, thick) {
    var g = new T.Group();
    var arm = box(width, 0.13, 0.11, mat('xarm', XARM));
    arm.position.y = y;
    g.add(arm);
    // the diagonal that makes the numeral
    var len = 0.95, brace = box(0.07, len, 0.07, mat('brace', XARM));
    brace.position.set(braceSide * 0.34, y - 0.42, 0.10);
    brace.rotation.z = braceSide * 0.72;
    g.add(brace);
    if (thick) {
      var b2 = brace.clone();
      b2.position.z = -0.10;
      g.add(b2);
    }
    return g;
  }

  function pinsOnArm(group, width, y, count, era) {
    var span = width * 0.86;
    for (var i = 0; i < count; i++) {
      var t = count === 1 ? 0.5 : i / (count - 1);
      var ins = insulatorPin(era);
      ins.position.set(-span / 2 + span * t, y + 0.07, 0);
      group.add(ins);
    }
  }

  /* --- the nine heads ----------------------------------------------------- */
  var BUILDERS = [
    // 0 · crossarm_pin_4 — the raptor-hazard original
    function (h) {
      var g = new T.Group();
      g.add(crossarm(1.9, h - 0.35, 1, false));
      pinsOnArm(g, 1.9, h - 0.35, 3, 0);
      return g;
    },
    // 1 · crossarm_pin_4_tall — same head, taller class, neutral bracket
    function (h) {
      var g = new T.Group();
      g.add(crossarm(2.0, h - 0.35, 1, false));
      pinsOnArm(g, 2.0, h - 0.35, 3, 1);
      var nb = box(0.5, 0.08, 0.08, mat('xarm', XARM));
      nb.position.set(0.25, h - 1.55, 0);
      g.add(nb);
      var n = insulatorPin(1);
      n.position.set(0.45, h - 1.5, 0);
      g.add(n);
      return g;
    },
    // 2 · crossarm_pin_4_double — buck arm where the line picks up a tap
    function (h) {
      var g = new T.Group();
      g.add(crossarm(2.0, h - 0.35, 1, true));
      pinsOnArm(g, 2.0, h - 0.35, 3, 2);
      g.add(crossarm(1.7, h - 1.25, -1, false));
      pinsOnArm(g, 1.7, h - 1.25, 3, 2);
      return g;
    },
    // 3 · crossarm_post_low — porcelain posts, arm still braced
    function (h) {
      var g = new T.Group();
      g.add(crossarm(2.2, h - 0.4, 1, false));
      var span = 2.2 * 0.88;
      for (var i = 0; i < 3; i++) {
        var ins = insulatorPost();
        ins.position.set(-span / 2 + span * (i / 2), h - 0.33, 0);
        g.add(ins);
      }
      return g;
    },
    // 4 · crossarm_susp_v — strings hung BELOW the arm; nothing on top
    function (h) {
      var g = new T.Group();
      g.add(crossarm(2.6, h - 0.3, 1, true));
      var span = 2.6 * 0.9;
      for (var i = 0; i < 3; i++) {
        var s = insulatorSusp(4);
        s.position.set(-span / 2 + span * (i / 2), h - 0.36, 0);
        g.add(s);
      }
      return g;
    },
    // 5 · armless_retrofit — first raptor work: covers and wider spacing
    function (h) {
      var g = new T.Group();
      g.add(crossarm(3.0, h - 0.3, 1, true));
      var span = 3.0 * 0.92;
      for (var i = 0; i < 3; i++) {
        var s = insulatorSusp(4);
        s.position.set(-span / 2 + span * (i / 2), h - 0.36, 0);
        g.add(s);
        // the bright covers that went on in the retrofit programme
        var cov = cyl(0.16, 0.16, 0.30, 8, mat('cover', 0x4a5a6a));
        cov.position.set(-span / 2 + span * (i / 2), h - 0.20, 0);
        g.add(cov);
      }
      return g;
    },
    // 6 · davit_vertical — "]" with a hyphen halfway up
    function (h) {
      var g = new T.Group();
      var ys = [h - 0.25, h - 1.35, h - 2.45];
      for (var i = 0; i < 3; i++) {
        var arm = box(1.15, 0.10, 0.10, mat('davit', STEEL));
        arm.position.set(0.57, ys[i], 0);
        g.add(arm);
        var ins = insulatorPolymer(0.55);
        ins.position.set(1.10, ys[i], 0);
        g.add(ins);
      }
      return g;
    },
    // 7 · davit_wide_avian — wider davits, perch discouragers on the cap
    function (h) {
      var g = new T.Group();
      var ys = [h - 0.3, h - 1.6, h - 2.9];
      for (var i = 0; i < 3; i++) {
        var arm = box(1.5, 0.10, 0.10, mat('davit', STEEL));
        arm.position.set(0.75, ys[i], 0);
        g.add(arm);
        var ins = insulatorPolymer(0.7);
        ins.position.set(1.45, ys[i], 0);
        g.add(ins);
      }
      for (var k = 0; k < 5; k++) {
        var sp = cyl(0.012, 0.012, 0.34, 4, mat('spike', 0x6f7472));
        sp.position.set((k - 2) * 0.09, h + 0.17, 0);
        sp.rotation.z = (k - 2) * 0.13;
        g.add(sp);
      }
      return g;
    },
    // 8 · composite_vertical — grey shaft, wide vertical, flight diverters
    function (h) {
      var g = new T.Group();
      var ys = [h - 0.3, h - 1.7, h - 3.1];
      for (var i = 0; i < 3; i++) {
        var arm = box(1.5, 0.11, 0.11, mat('davit_c', 0x77807e));
        arm.position.set(0.75, ys[i], 0);
        g.add(arm);
        var ins = insulatorPolymer(0.75);
        ins.position.set(1.45, ys[i], 0);
        g.add(ins);
      }
      for (var k = 0; k < 5; k++) {
        var sp = cyl(0.012, 0.012, 0.34, 4, mat('spike', 0x6f7472));
        sp.position.set((k - 2) * 0.09, h + 0.17, 0);
        g.add(sp);
      }
      return g;
    },
    /* 9 · crossarm_pin_E — the local variant on the Maple Falls to Kendall
     * straight, toward Al Leavitt's gravel pit. Douglas describes it as an E
     * lying on its side with the tines going straight up: the crossarm is the
     * spine, and three TALL upright pins are the tines. No knee brace, which
     * is what makes it read as an E rather than the braced 4 that runs the
     * rest of the line. */
    function (h) {
      var g = new T.Group();
      var y = h - 0.30, W = 2.05;
      var arm = box(W, 0.14, 0.12, mat('xarm', XARM));
      arm.position.y = y;
      g.add(arm);
      // a second, shorter spine below — the E's middle stroke as it sits
      var arm2 = box(W * 0.52, 0.12, 0.11, mat('xarm', XARM));
      arm2.position.set(0, y - 0.62, 0);
      g.add(arm2);
      var span = W * 0.88;
      for (var i = 0; i < 3; i++) {
        var x = -span / 2 + span * (i / 2);
        // the tine: a tall steel pin standing straight up off the arm
        var pin = cyl(0.035, 0.045, 0.62, 6, mat('tine', 0x55524c));
        pin.position.set(x, y + 0.38, 0);
        g.add(pin);
        var ins = insulatorPin(0);
        ins.position.set(x, y + 0.66, 0);
        ins.scale.set(1.15, 1.25, 1.15);
        g.add(ins);
      }
      return g;
    }
  ];

  /* --- cream mile/pole plate ----------------------------------------------
   * Douglas's anchor: the pole between the Glacier post office and the fire
   * hall, about house number 9950 on SR-542, reads N 32/15 — so the North
   * line numbers by highway mile, with a sequential pole index inside each
   * mile, on a small cream plate. calibrate() pins the sequence to that
   * observation and every other pole is counted from it.
   */
  var ANCHOR = { mp: 32.0, index: 15 };
  var plateCache = {}, plateOrder = [];

  function numberFor(milepost, indexInMile) {
    var mile = Math.max(0, Math.floor(milepost));
    return 'N ' + mile + '/' + indexInMile;
  }

  function plateTexture(text) {
    if (plateCache[text]) return plateCache[text];
    var c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    var x = c.getContext('2d');
    x.fillStyle = '#e9e0c2';                 // cream
    x.fillRect(0, 0, 256, 128);
    x.strokeStyle = '#b9ad88'; x.lineWidth = 6;
    x.strokeRect(3, 3, 250, 122);
    x.fillStyle = '#20201c';
    x.font = 'bold 54px "Press Start 2P", monospace';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 128, 68);
    var tex = new T.CanvasTexture(c);
    tex.anisotropy = 8;
    plateCache[text] = tex;
    plateOrder.push(text);
    if (plateOrder.length > 140) {
      var drop = plateOrder.shift();
      if (plateCache[drop]) { plateCache[drop].dispose(); delete plateCache[drop]; }
    }
    return tex;
  }

  function makePlate(text) {
    var m = new T.Mesh(
      new T.PlaneGeometry(0.44, 0.22),
      new T.MeshBasicMaterial({ map: plateTexture(text), transparent: false })
    );
    return m;
  }

  /* --- assembly ------------------------------------------------------------ */

  /** Build one complete pole for a design index and height. */
  function build(design, height, plateText, composite) {
    var g = new T.Group();
    var d = Math.max(0, Math.min(9, design | 0));
    var oldWood = (d <= 2 || d === 9);
    var shaftMat = composite
      ? mat('shaft_comp', GREY)
      : mat(oldWood ? 'shaft_old' : 'shaft', oldWood ? WOOD_OLD : WOOD);
    var shaft = cyl(0.11, 0.16, height, 7, shaftMat);
    shaft.position.y = height / 2;
    g.add(shaft);
    g.add(BUILDERS[d](height));
    if (plateText) {
      var p = makePlate(plateText);
      p.position.set(0, 2.15, 0.17);
      g.add(p);
    }
    g.userData.design = d;
    return g;
  }

  function designName(i) {
    return ['crossarm_pin_4', 'crossarm_pin_4_tall', 'crossarm_pin_4_double',
            'crossarm_post_low', 'crossarm_susp_v', 'armless_retrofit',
            'davit_vertical', 'davit_wide_avian', 'composite_vertical',
            'crossarm_pin_E'][i] || '?';
  }

  global.AidPoles = {
    init: function (three) { T = three; },
    build: build,
    numberFor: numberFor,
    designName: designName,
    ANCHOR: ANCHOR,
    count: 10
  };
})(window);
