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

  /* Colours read off GROK12-01, the photograph Douglas supplied of the real
   * thing. The shaft is NOT the chocolate brown a creosote pole is usually
   * drawn as — it is weathered silver-grey cedar with a warm olive cast where
   * the sun has not bleached it, and it is striped hard with vertical grain.
   * The insulators are not white porcelain either: they are dark oxblood
   * brown, three flared skirts each, and they glint. */
  var WOOD = 0x8a8172, WOOD_OLD = 0x776f61, XARM = 0x8d8474;
  var OXBLOOD = 0x5c2b26, PORC = 0xd8d2c4, GLASS = 0x9fc4c8;
  var GREY = 0x9a9a96, STEEL = 0x8e9296;

  var MATS = {};
  function mat(key, color, opts) {
    if (!MATS[key]) {
      var o = { color: color, flatShading: true };
      if (opts) for (var k in opts) o[k] = opts[k];
      MATS[key] = new T.MeshLambertMaterial(o);
    }
    return MATS[key];
  }

  /* --- the woodgrain off GROK12-01 ----------------------------------------
   * Douglas: "take the woodgrain texture feel of GROK12-01 and apply that
   * portion of it, like the way the pole's wood looks, to all the other pole
   * designs". So one texture, generated once, wrapped down every shaft and
   * every crossarm on all ten heads — the 2020s composite shafts included,
   * because those are the only ones that legitimately are not wood.
   *
   * The photograph's shaft is: pale silver-grey ground, tight vertical grain
   * lines a shade darker, a handful of much darker weather checks running the
   * full length, and a slow lightness drift around the circumference from the
   * sun side to the shade side. Drawn at 64x256 and repeated. */
  var _woodTex = null;
  function woodTexture() {
    if (_woodTex) return _woodTex;
    var c = document.createElement('canvas');
    c.width = 64; c.height = 256;
    var x = c.getContext('2d');

    x.fillStyle = '#8a8172';
    x.fillRect(0, 0, 64, 256);

    /* the circumferential drift: sun-bleached on one side, damp on the other */
    var grad = x.createLinearGradient(0, 0, 64, 0);
    grad.addColorStop(0.00, 'rgba(60,56,48,0.30)');
    grad.addColorStop(0.30, 'rgba(255,252,240,0.16)');
    grad.addColorStop(0.62, 'rgba(255,252,240,0.05)');
    grad.addColorStop(1.00, 'rgba(52,49,42,0.34)');
    x.fillStyle = grad;
    x.fillRect(0, 0, 64, 256);

    /* tight vertical grain — deterministic, so every build looks the same */
    var seed = 20260801;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) & 0xFFFFFFFF;
      return (seed >>> 8) / 16777216;
    }
    for (var i = 0; i < 150; i++) {
      var gx = rnd() * 64;
      var dark = rnd() < 0.5;
      x.strokeStyle = dark
        ? 'rgba(74,68,57,' + (0.10 + rnd() * 0.22).toFixed(3) + ')'
        : 'rgba(196,190,172,' + (0.06 + rnd() * 0.16).toFixed(3) + ')';
      x.lineWidth = 0.5 + rnd() * 1.3;
      x.beginPath();
      x.moveTo(gx, 0);
      /* grain wanders a little instead of ruling straight */
      for (var yy = 0; yy <= 256; yy += 32) {
        x.lineTo(gx + Math.sin((yy + gx) * 0.021) * 1.9, yy);
      }
      x.stroke();
    }

    /* the deep weather checks — few, dark, full length */
    for (var k = 0; k < 5; k++) {
      var cx = rnd() * 64;
      x.strokeStyle = 'rgba(38,34,28,' + (0.34 + rnd() * 0.26).toFixed(3) + ')';
      x.lineWidth = 0.8 + rnd() * 1.6;
      x.beginPath();
      x.moveTo(cx, 0);
      for (var y2 = 0; y2 <= 256; y2 += 24) {
        x.lineTo(cx + Math.sin(y2 * 0.036 + k) * 2.6, y2);
      }
      x.stroke();
    }

    var t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    _woodTex = t;
    return t;
  }

  /* Wood material with the grain mapped on. `repY` scales the grain down the
   * length so a 12 m shaft does not get one absurdly stretched tile. */
  function woodMat(key, colour, repY) {
    var k2 = key + '|' + repY;
    if (!MATS[k2]) {
      var t = woodTexture().clone();
      t.needsUpdate = true;
      t.repeat.set(1, repY);
      MATS[k2] = new T.MeshLambertMaterial({
        color: colour, map: t, flatShading: false
      });
    }
    return MATS[k2];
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
  /* The glaze. Douglas: the insulator look off GROK12-01 goes on all of them
   * too. A fired porcelain insulator is not matte — it is glazed, and on a
   * bright day it throws a hard highlight off every skirt. Lambert cannot do
   * that, so the insulators (and only the insulators) get Phong. */
  function glazeMat(key, colour, opts) {
    if (!MATS[key]) {
      var o = {
        color: colour, specular: 0xffffff, shininess: 78, flatShading: true
      };
      if (opts) for (var k in opts) o[k] = opts[k];
      MATS[key] = new T.MeshPhongMaterial(o);
    }
    return MATS[key];
  }

  /* One skirt stack, built to the proportions in the photograph: three flared
   * petticoats, widest at the bottom, each overhanging the one above, on a
   * short galvanised pin. This silhouette is now shared by every family so
   * that the whole line reads as one utility's stock, which is what it was. */
  function skirtStack(colour, key, skirts, scale) {
    var g = new T.Group();
    var s = scale || 1.0;
    var n = skirts || 3;
    var m = glazeMat(key, colour, colour === GLASS
      ? { transparent: true, opacity: 0.82 } : null);
    for (var i = 0; i < n; i++) {
      /* widest skirt at the bottom, tapering up — cone frustum each */
      var f = 1 - i / (n + 1.6);
      var sk = cyl(0.070 * s * f, 0.115 * s * f, 0.085 * s, 8, m);
      sk.position.y = (0.055 + i * 0.078) * s;
      g.add(sk);
    }
    /* the cap the conductor is tied to */
    var cap = cyl(0.050 * s, 0.058 * s, 0.045 * s, 8, m);
    cap.position.y = (0.055 + n * 0.078) * s;
    g.add(cap);
    return g;
  }

  function insulatorPin(era) {
    var g = new T.Group();
    /* Oxblood porcelain is the standard unit on this line. The genuinely old
     * glass units survive here and there on the oldest heads. */
    var glass = era < 1;
    g.add(skirtStack(glass ? GLASS : OXBLOOD,
                     glass ? 'ins_glass' : 'ins_ox', 3, 1.0));
    var pin = cyl(0.028, 0.032, 0.15, 5, mat('pin', 0x55524c));
    pin.position.y = -0.03;
    g.add(pin);
    g.userData.tie = { kind: 'hv', dy: 0.34 };
    return g;
  }

  function insulatorPost() {
    var g = new T.Group();
    var body = cyl(0.062, 0.072, 0.42, 8, glazeMat('ins_ox', OXBLOOD));
    body.position.y = 0.21;
    g.add(body);
    for (var i = 0; i < 4; i++) {
      var f = 1 - i * 0.10;
      var sk = cyl(0.108 * f, 0.128 * f, 0.030, 8, glazeMat('ins_ox', OXBLOOD));
      sk.position.y = 0.075 + i * 0.105;
      g.add(sk);
    }
    g.userData.tie = { kind: 'hv', dy: 0.46 };
    return g;
  }

  function insulatorSusp(discs) {
    var g = new T.Group();
    var m = glazeMat('ins_ox', OXBLOOD);
    for (var i = 0; i < discs; i++) {
      var d = cyl(0.088, 0.112, 0.042, 8, m);
      d.position.y = -0.12 - i * 0.105;
      g.add(d);
      var neck = cyl(0.026, 0.026, 0.065, 5, mat('ins_neck', 0x6a6660));
      neck.position.y = -0.12 - i * 0.105 - 0.052;
      g.add(neck);
    }
    g.userData.tie = { kind: 'hv', dy: -0.12 - discs * 0.105 };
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
    g.userData.tie = { kind: 'hv', dy: 0.0, dx: len };
    return g;
  }

  /* --- the backward 4 -----------------------------------------------------
   * The whole silhouette Douglas named: crossarm through the shaft, diagonal
   * knee brace beneath it on ONE side. Mirrored, it is a 4.
   */
  /* GROK12-01 corrects the geometry I had. The knee brace is not a stub
   * hanging under the arm — it runs from the OUTBOARD END of the crossarm all
   * the way up to the pole well ABOVE the arm, and the triangle it encloses
   * with the arm and the shaft is the numeral. A stub encloses nothing, which
   * is why the old head never actually read as a 4.
   *
   * `rise` is how far up the shaft the diagonal lands. 0 keeps the old stub
   * for the later heads, where the brace really is just a brace. */
  /* THE DIAGONAL OVERSHOOTS THE POLE, and its tip carries the top phase.
   *
   * Douglas, v2.13: "the diagonal of the 4 needs to extend beyond the vertical
   * pole slightly. The terminal tip of THAT extension beyond the main pole,
   * going upward on the other side of it a short distance, is where the top
   * insulator should sit."
   *
   * Going back to GROK12-01 with that in mind, it is plainly what the
   * photograph shows: the brace rises from the arm's outboard end, CROSSES the
   * shaft near the top, and carries on a short way past it -- and the third
   * insulator is standing on that overhang, on the far side of the pole from
   * the brace's foot. I had the diagonal terminating at the shaft and the
   * insulator sitting on a separate pole-top pin, which is a different piece of
   * hardware entirely.
   *
   * BRACE_OVER is how far the timber projects past the shaft. Everything is
   * derived from the same unit vector so the tip is exactly on the brace's
   * centreline however the arm width or rise are tuned. */
  var BRACE_OVER = 0.62;

  /* Where the diagonal's tip ends up, in the pole's local frame. */
  function braceTip(width, y, braceSide, rise) {
    var half = width / 2;
    var len = Math.sqrt(half * half + rise * rise) || 1;
    var ux = -braceSide * half / len, uy = rise / len;   // foot -> tip
    var total = len + BRACE_OVER;
    return {
      x: braceSide * half + ux * total,
      y: y + uy * total,
      len: total
    };
  }

  function crossarm(width, y, braceSide, thick, rise) {
    var g = new T.Group();
    var arm = box(width, 0.13, 0.11, woodMat('xarm', XARM, 1));
    arm.position.y = y;
    g.add(arm);

    var brace, len;
    if (rise) {
      var half = width / 2;
      var tip = braceTip(width, y, braceSide, rise);
      len = tip.len;
      brace = box(0.075, len, 0.075, woodMat('brace', XARM, 2));
      /* centred on the midpoint of foot->tip, so the timber runs past the
       * shaft rather than stopping at it */
      brace.position.set((braceSide * half + tip.x) * 0.5,
                         (y + tip.y) * 0.5, 0.085);
      brace.rotation.z = braceSide * Math.atan2(half, rise);
    } else {
      len = 0.95;
      brace = box(0.07, len, 0.07, woodMat('brace', XARM, 2));
      brace.position.set(braceSide * 0.34, y - 0.42, 0.10);
      brace.rotation.z = braceSide * 0.72;
    }
    g.add(brace);
    if (thick) {
      var b2 = brace.clone();
      b2.position.z = -(rise ? 0.085 : 0.10);
      g.add(b2);
    }
    return g;
  }

  /* The distribution underbuild the photograph shows well down the shaft: a
   * shorter arm carrying four small pin insulators, with a service box slung
   * beneath it. It is what tells you the pole is doing two jobs at once. */
  function underbuild(g, y, width) {
    var w = width || 1.35;
    var arm = box(w, 0.10, 0.09, woodMat('xarm', XARM, 1));
    arm.position.y = y;
    g.add(arm);
    for (var i = 0; i < 4; i++) {
      var t = [-0.46, -0.30, 0.30, 0.46][i];
      var ins = skirtStack(OXBLOOD, 'ins_ox', 2, 0.52);
      ins.position.set(w * t, y + 0.05, 0);
      ins.userData.tie = { kind: 'lv', dy: 0.19 };
      g.add(ins);
    }
    var boxm = box(0.42, 0.40, 0.30, mat('svcbox', 0x5d6360));
    boxm.position.set(0, y - 0.30, 0);
    g.add(boxm);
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

  /* The "4" head's real phase layout, off GROK12-01 and off Douglas's own
   * sketch of it: TWO phases on the ends of the crossarm and the THIRD up at
   * the pole top, where the diagonal lands. Not three evenly spaced along one
   * arm, which is what I had and which is a different structure entirely.
   * The flat-triangular spacing is also the historically right one — the 1903
   * Electron practice GROK12 describes. */
  /* ---- THEY HANG. THEY DO NOT STAND. ---------------------------------
   *
   * Douglas: "notice 4-poles insulators incorrectly stick upwards they should
   * droop downward from the wooden members including downward from the
   * diagonal strut."
   *
   * He is right and it is a real misreading of the hardware. What was drawn
   * was a PIN insulator -- the little glass or porcelain bell that screws onto
   * a steel pin standing on top of a crossarm, skirts opening downward, cap
   * uppermost. That is a genuine and very common fitting, but it is not what
   * this pole carries.
   *
   * These are SUSPENSION units. They are bolted to the UNDERSIDE of the timber
   * and hang below it, and the conductor is carried at the BOTTOM of the
   * string rather than the top. On a braced head the third phase hangs from
   * the diagonal strut itself, which is exactly what Douglas describes and is
   * the detail that makes this head recognisable.
   *
   * So the whole assembly is inverted -- flipped through pi about x, which
   * turns the skirt taper the right way up as well -- and hung a little clear
   * of the timber it is bolted to. The tie point moves to the bottom with it,
   * or the conductors would leave from the wrong end. */
  function insulatorHung(era) {
    var g = new T.Group();
    /* BUILT INVERTED, not wrapped around insulatorPin() and flipped.
     *
     * Wrapping was the obvious move and it was wrong: insulatorPin() sets its
     * OWN userData.tie, so every hung unit contributed two conductor
     * attachment points instead of one and the phase geometry came out
     * nonsense. A fitting that hangs is a different fitting; it gets its own
     * builder and exactly one tie. */
    var glass = era < 1;
    var stack = skirtStack(glass ? GLASS : OXBLOOD,
                           glass ? 'ins_glass' : 'ins_ox', 3, 1.0);
    stack.rotation.x = Math.PI;          /* skirts open downward when hung */
    stack.position.y = -0.06;
    g.add(stack);
    /* the bolt up through the timber it hangs from */
    var yoke = cyl(0.020, 0.020, 0.12, 5, mat('pin', 0x55524c));
    yoke.position.y = 0.03;
    g.add(yoke);
    /* the conductor leaves from the BOTTOM of the string */
    g.userData.tie = { kind: 'hv', dy: -0.34 };
    return g;
  }

  function fourHead(g, width, y, rise, braceSide, era, style) {
    var half = width / 2;
    /* hung UNDER the arm, not stood on top of it -- see insulatorHung().
     * `style` picks tangent, strain or relay; every head takes it, which is
     * how the relay fitting reaches all of them rather than just one. */
    var a = phaseUnit(era, style);
    a.position.set(-half * 0.94, y - 0.06, 0);
    var b = phaseUnit(era, style);
    b.position.set(half * 0.94, y - 0.06, 0);
    /* THE TOP PHASE STANDS ON THE BRACE'S TIP -- not on a separate pole-top
     * pin. The diagonal overshoots the shaft and the insulator rides the
     * overhang, on the far side of the pole from the brace's foot, exactly as
     * GROK12-01 shows. Derived from braceTip() so it cannot drift out of
     * alignment with the timber it is bolted to. */
    var tip = braceTip(width, y, braceSide, rise);
    /* AND THE THIRD HANGS OFF THE DIAGONAL, which Douglas called out by name.
     * Below the strut's tip, not perched on it. */
    var c = phaseUnit(era, style);
    c.position.set(tip.x, tip.y - 0.06, 0.085);
    g.add(a, b, c);
    return g;
  }

  /* ==========================================================================
   * THE LYNDEN POLE
   * ==========================================================================
   *
   * Douglas supplied lynden-pole.jpg as a companion to the "4" sketch, with:
   * "give it the same wood tone and 3D treatment model as 4-pole and place them
   * all across SR 544, SR 546 especially west of lynden but generally around
   * Lynden and Everson and Nooksack as well. use it as a utility pole model
   * there but it almost never was used on SR 542. possibly a bunch on SR 547
   * though."
   *
   * WHAT THE SKETCH SHOWS, read carefully, because it is a different structure
   * from the "4" rather than a variation on it:
   *
   *   - a SINGLE LONG CROSSARM, level, with no rake to it
   *   - a V-TRUSS beneath that arm: two diagonals running from well out along
   *     each side of the arm down to a common point on the shaft. Not the "4"
   *     pole's single asymmetric brace -- this is a symmetric pair, and it is
   *     the whole visual signature of the design
   *   - THREE PHASES in a flat triangle again, but arranged differently: one
   *     hung at each END of the arm, and the third at the POLE TOP, on the
   *     shaft itself well above the arm. On the "4" the third phase rides the
   *     overshooting brace tip; here the shaft simply continues up and carries
   *     it
   *   - a SHORT SECONDARY ARM much further down, with two small units
   *
   * That difference matters and is why this is its own builder: the "4" gets
   * its third phase from a brace that overshoots the pole, and the Lynden gets
   * its from a pole that overshoots the arm. Same flat triangle, opposite
   * construction.
   *
   * THE INSULATORS HANG, on the arm ends and on the secondary, for the reason
   * set out above insulatorHung(). The pole-top unit is the exception and
   * genuinely stands, because there is nothing above it to hang from -- which
   * is exactly what the sketch shows.
   *
   * Wood tone and timber treatment are the shared WOOD / XARM / woodMat used
   * by every other head in this file, as Douglas asked -- no new palette.
   */
  function lyndenTruss(g, width, y, dropV) {
    var half = width / 2;
    /* the two diagonals of the V, meeting on the shaft below the arm */
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      /* they spring from about 55% out along the arm, not from its very tip --
       * that is what the sketch shows and it is also how a truss is built */
      var x0 = sgn * half * 0.55;
      var len = Math.sqrt(x0 * x0 + dropV * dropV) || 1;
      var d = box(0.075, len, 0.075, woodMat('xarm', XARM, 1));
      d.position.set(x0 / 2, y - dropV / 2, 0);
      d.rotation.z = Math.atan2(x0, dropV);
      g.add(d);
    }
    /* the bolt plate where they meet the shaft */
    var pl = box(0.16, 0.18, 0.16, mat('plate', 0x5f5c56));
    pl.position.set(0, y - dropV, 0);
    g.add(pl);
    return g;
  }

  /* The Lynden head: level arm, symmetric V-truss, phase on the pole top. */
  function lyndenHead(h, era, tall, style) {
    var g = new T.Group();
    var width = tall ? 2.3 : 2.05;
    var y = h - (tall ? 1.55 : 1.40);

    /* the arm itself -- level, no rake, unlike the "4" */
    var arm = box(width, 0.11, 0.11, woodMat('xarm', XARM, 1));
    arm.position.y = y;
    g.add(arm);
    lyndenTruss(g, width, y, tall ? 0.92 : 0.80);

    /* the two outer phases, hung under the arm ends */
    var half = width / 2;
    var a = phaseUnit(era, style);
    a.position.set(-half * 0.93, y - 0.06, 0);
    var b = phaseUnit(era, style);
    b.position.set(half * 0.93, y - 0.06, 0);
    g.add(a, b);

    /* THE POLE TOP PHASE. It stands, because nothing is above it to hang
     * from -- the one standing insulator on this pole, and the sketch is
     * explicit about it. */
    var c = (style === PHASE_RELAY) ? insulatorRelay(era, 0.42)
                                    : insulatorPin(era);
    c.position.set(0, h - 0.05, 0);
    g.add(c);

    /* the short secondary, well down the shaft, two small units */
    var sy = h - (tall ? 3.30 : 3.00);
    var sa = box(1.15, 0.09, 0.085, woodMat('xarm', XARM, 1));
    sa.position.y = sy;
    g.add(sa);
    for (var i = 0; i < 2; i++) {
      var t = i ? 0.34 : -0.34;
      var lv = skirtStack(OXBLOOD, 'ins_ox', 2, 0.50);
      lv.rotation.x = Math.PI;
      lv.position.set(1.15 * t, sy - 0.05, 0);
      lv.userData.tie = { kind: 'lv', dy: -0.17 };
      g.add(lv);
    }
    return g;
  }

  /* ==========================================================================
   * THE CORNER-TENSION "4"
   * ==========================================================================
   *
   * Douglas supplied "4-style pole corner-tension JPEG.jpg" and said: "use it
   * when they are swapping which side of the road to be on, and check power
   * company doctrine on when you would use the poles in that manner" -- then,
   * importantly: "there were other reasons to do it, i mean than just
   * switching sides."
   *
   * WHAT THE SKETCH SHOWS. Same "4" -- same crossarm, same diagonal
   * overshooting the shaft -- but every insulator is CANTED, all three raked
   * the same way at roughly forty-odd degrees instead of hanging plumb.
   *
   * That is the entire difference between TANGENT and STRAIN construction, and
   * it is not a stylistic choice, it is what the hardware is doing:
   *
   *   TANGENT (the plain "4"): the line runs straight through. The conductor's
   *   pull is equal and opposite either side, so it cancels, and the insulator
   *   only carries the conductor's WEIGHT. It hangs vertically.
   *
   *   STRAIN (this one): the pull does NOT cancel, so the insulator aligns
   *   itself with the RESULTANT of the two tensions and lies over at an angle.
   *   The conductor is dead-ended onto the string rather than run past it.
   *
   * So the cant IS the load path made visible, and drawing it plumb at a
   * corner would be drawing a pole that cannot hold the line up.
   *
   * WHEN A UTILITY ACTUALLY DEAD-ENDS. Douglas is right that swapping sides is
   * only one case. Standard distribution practice puts strain construction at:
   *
   *   1. LINE ANGLES. Past a modest deviation -- the threshold varies by
   *      utility but the principle does not -- the side pull is too much for a
   *      pin or a plumb suspension and the structure is dead-ended both ways.
   *   2. CROSSING TO THE OTHER SIDE OF THE ROAD, which is Douglas's case, and
   *      it is really case 1 twice over: you dead-end, cross, and dead-end
   *      again on the far side.
   *   3. MAJOR CROSSINGS -- a river, a railway, another line, a highway. Both
   *      structures flanking the span are dead-ended so a dropped conductor
   *      cannot be dragged down by the span beyond it.
   *   4. ANTI-CASCADE. On a long tangent run, every so many structures is
   *      dead-ended anyway, precisely so that one failure unzips a few spans
   *      instead of the whole line.
   *   5. TAPS, SWITCHES AND TERMINATIONS -- anywhere the line ends, branches,
   *      or carries equipment that wants slack either side of it.
   *   6. ABRUPT GRADE CHANGE, where the up-pull or down-pull from a steep
   *      span has to be taken rather than passed along.
   *
   * All six are detectable from what this game already surveys, and all six
   * are wired -- see cornerReason() in render3d.js.
   *
   * WHY THE DOWN GUY. A dead-end structure has an unbalanced pull on it by
   * definition, so it is guyed back against that pull. A corner pole without a
   * guy is the other half of the same mistake as a plumb insulator at a
   * corner: the load has nowhere to go.
   */
  function insulatorStrain(era, cant) {
    var g = new T.Group();
    var glass = era < 1;
    var stack = skirtStack(glass ? GLASS : OXBLOOD,
                           glass ? 'ins_glass' : 'ins_ox', 3, 1.0);
    /* hung, then laid over toward the pull -- see the note above */
    stack.rotation.x = Math.PI;
    stack.position.y = -0.06;
    g.add(stack);
    var yoke = cyl(0.020, 0.020, 0.12, 5, mat('pin', 0x55524c));
    yoke.position.y = 0.03;
    g.add(yoke);
    g.rotation.z = cant;
    /* the tie follows the string, so the conductor leaves along the pull
     * rather than straight down */
    g.userData.tie = { kind: 'hv', dy: -0.34 * Math.cos(cant),
                       dx: 0.34 * Math.sin(cant) };
    return g;
  }

  /** The "4" head in strain construction: canted strings and a down guy. */
  function cornerHead(h, era, tall) {
    var g = new T.Group();
    var width = tall ? 2.0 : 1.9;
    var y = h - (tall ? 1.05 : 0.95);
    var rise = tall ? 1.10 : 1.00;
    g.add(crossarm(width, y, -1, false, rise));

    /* the cant, all three the same way, because they are all resisting the
     * same resultant */
    var cant = 0.72;
    var half = width / 2;
    var a = insulatorStrain(era, cant);
    a.position.set(-half * 0.94, y - 0.06, 0);
    var b = insulatorStrain(era, cant);
    b.position.set(half * 0.94, y - 0.06, 0);
    var tip = braceTip(width, y, -1, rise);
    var c = insulatorStrain(era, cant);
    c.position.set(tip.x, tip.y - 0.06, 0.085);
    g.add(a, b, c);

    /* THE DOWN GUY, back against the pull. Anchor rod, guy wire and the
     * yellow guard the utility puts on it at head height. */
    var gy = y - 0.25;
    var glen = Math.sqrt(gy * gy + 3.1 * 3.1);
    var guy = cyl(0.018, 0.018, glen, 4, mat('guy', 0x6e6f6a));
    guy.position.set(1.55, gy / 2, 0);
    guy.rotation.z = -Math.atan2(3.1, gy);
    g.add(guy);
    var guard = cyl(0.055, 0.055, 1.5, 6, mat('guyguard', 0xc9b23a));
    guard.position.set(2.55, 0.85, 0);
    guard.rotation.z = -Math.atan2(3.1, gy);
    g.add(guard);

    underbuild(g, h - (tall ? 3.25 : 3.05), 1.35);
    return g;
  }

  /* ==========================================================================
   * THE DOUBLE DEAD-END, OR AS DOUGLAS DREW IT, THE "RELAY" POLE
   * ==========================================================================
   *
   * Douglas: "instead of the insulators dropping down they are a double
   * insulator where they are horizontal sticking toward the viewer out of the
   * page of the jpeg file and then a second one sticks into the page, and then
   * the transmission line droops a loop downward from the forward insulator to
   * the rear insulator, and that's for all 3 hardpoints ... i tried to draw
   * that in 3D and im not that good an artist."
   *
   * The drawing was not needed -- the description is exact, and what it
   * describes is a real and very specific structure: a DOUBLE DEAD-END WITH
   * JUMPER LOOPS. It is the thing I listed as still-open at the end of v3.80,
   * so this is the right next piece.
   *
   * WHY THE STRINGS GO HORIZONTAL. This is the same reasoning as the corner
   * pole, taken to its limit. An insulator string always lies along the pull
   * it is resisting. Running tangent, the pull cancels and only weight is
   * left, so the string hangs straight down. At a corner the pull is partly
   * unbalanced and the string lies over at an angle. At a DEAD-END the whole
   * conductor tension is taken by that one string, and the conductor runs
   * along the road -- so the string points along the road too, horizontal,
   * fore and aft. That is precisely "out of the page" and "into the page" in a
   * side elevation. The hardware follows the load, always.
   *
   * WHY THERE ARE TWO PER PHASE. Because the line does not stop here. It
   * arrives from behind, is dead-ended onto the REAR string, and a fresh
   * conductor leaves forward off the FRONT string. Mechanically the line is
   * BROKEN at this structure -- that is the entire point, it is what stops a
   * failure propagating and what lets the line be worked on in sections.
   *
   * WHY THE LOOP. Broken mechanically, the line still has to be continuous
   * ELECTRICALLY. So a short slack conductor -- the JUMPER -- is bolted from
   * the rear string's end round to the front string's end, and because it
   * carries no tension it simply hangs in its own weight. That drooping loop
   * below the crossarm is the most recognisable feature of a dead-end
   * structure anywhere, and it is exactly what Douglas describes.
   *
   * Real use: sectionalising points, either side of a major crossing, at
   * switches and reclosers, at line termination, and as anti-cascade breaks on
   * long runs -- the same doctrine list as the corner pole, but for the cases
   * severe enough to warrant breaking the line rather than merely angling it.
   *
   * GENERAL, NOT PER-DESIGN. Douglas: "these relay-style poles would exist for
   * lynden-pole and all the other pole types." So the phase fitting is chosen
   * by a STYLE argument threaded through every head builder rather than being
   * written into one of them -- see PHASE_TANGENT / PHASE_STRAIN / PHASE_RELAY.
   * Adding a head from now on means picking a style, not re-solving this.
   */
  var PHASE_TANGENT = 0, PHASE_STRAIN = 1, PHASE_RELAY = 2;

  /* One horizontal dead-end string, pointing fore (+1) or aft (-1). */
  function deadEndString(era, dir) {
    var g = new T.Group();
    var glass = era < 1;
    var stack = skirtStack(glass ? GLASS : OXBLOOD,
                           glass ? 'ins_glass' : 'ins_ox', 3, 0.92);
    /* laid on its side: the skirts face along the line, not down */
    stack.rotation.x = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(stack);
    /* the clevis and the dead-end shoe the conductor is gripped in */
    var shoe = cyl(0.030, 0.022, 0.20, 5, mat('pin', 0x55524c));
    shoe.rotation.x = Math.PI / 2;
    shoe.position.z = dir * 0.44;
    g.add(shoe);
    return g;
  }

  /* The pair, plus the jumper that loops between them. `reach` is how far each
   * string stands off the pole along the line. */
  function insulatorRelay(era, reach) {
    var g = new T.Group();
    var R = reach || 0.42;
    var front = deadEndString(era, 1);
    front.position.z = R * 0.5;
    var rear = deadEndString(era, -1);
    rear.position.z = -R * 0.5;
    g.add(front, rear);

    /* THE JUMPER. It carries no tension, so it takes the shape a slack cable
     * takes under its own weight -- a catenary, drawn low enough to read as
     * obviously loose. From the rear shoe, down, and back up to the front. */
    var z0 = -R * 0.5 - 0.44, z1 = R * 0.5 + 0.44;
    var drop = 0.52, SEG = 8, prev = null;
    for (var i = 0; i <= SEG; i++) {
      var u = i / SEG;
      var z = z0 + (z1 - z0) * u;
      /* cosh is the honest curve and is barely dearer than a parabola */
      var y = -drop * (1 - Math.cosh((u - 0.5) * 2.6) / Math.cosh(1.3));
      var pt = { z: z, y: y - drop };
      if (prev) {
        var dz = pt.z - prev.z, dy = pt.y - prev.y;
        var len = Math.sqrt(dz * dz + dy * dy) || 0.01;
        var seg = cyl(0.013, 0.013, len, 4, mat('jumper', 0x6b5f4e));
        seg.position.set(0, (pt.y + prev.y) / 2, (pt.z + prev.z) / 2);
        seg.rotation.x = Math.atan2(dz, dy);
        g.add(seg);
      }
      prev = pt;
    }
    /* the line is BROKEN here, so the conductor leaves along the road at the
     * height of the strings rather than below them */
    g.userData.tie = { kind: 'hv', dy: 0 };
    return g;
  }

  /* The one place a head builder asks for a phase fitting. Every head goes
   * through this, which is what makes the relay style available to all of
   * them rather than to one. */
  function phaseUnit(era, style, cant) {
    if (style === PHASE_RELAY) return insulatorRelay(era, 0.42);
    if (style === PHASE_STRAIN) return insulatorStrain(era, cant || 0.72);
    return insulatorHung(era);
  }

  /* ==========================================================================
   * DISTRIBUTION TRANSFORMERS
   * ==========================================================================
   *
   * Douglas: "put the gray cylindrical transformer things, at the lower 13.8kV
   * lines down at the same height as telephone pole height (the low-down cross
   * strut that already exists), i believe that's the correct height on the
   * pole? ... not on every pole just what is it like every 5-7 poles. use real
   * power company doctrine which ones get transformers and -only- emplace to
   * that proportion."
   *
   * HIS HEIGHT GUESS IS RIGHT, and for the right reason. A distribution
   * transformer taps the PRIMARY and feeds the SECONDARY, so it lives between
   * them: bolted to the shaft just below the primary underbuild it is fed
   * from, and above the service rack it feeds. That is the low crossarm he is
   * pointing at. Hung any higher it could not clear the primary; any lower and
   * the HV lead would have to climb back up to reach it.
   *
   * WHICH POLES GET ONE, which is the part he actually cares about. The answer
   * is not a spacing at all -- it is LOAD. A transformer exists to serve a
   * customer, so it stands where a customer is, and a pole in the middle of
   * nowhere gets nothing however many poles have passed since the last one.
   * Standard practice, and it is common across US utilities rather than
   * proprietary to any one of them:
   *
   *   - one transformer serves a small group of services. Rural, where the
   *     houses are far apart, that is often one or two customers each; in town
   *     one can carry four to eight
   *   - it goes at or near the SERVICE DROP, so it is beside the driveway, not
   *     halfway down the field
   *   - a BANK of two or three appears where there is three-phase load -- a
   *     dairy with a big irrigation or vacuum-pump motor, a mill, a shop
   *   - taps and line ends get one, because that is usually why the tap exists
   *
   * The result on a road like this comes out near Douglas's own estimate --
   * roughly every fifth to seventh pole through inhabited valley -- but it
   * arrives there by serving the buildings rather than by counting, which
   * means the empty stretches above Glacier correctly get almost none and the
   * cluster at Maple Falls correctly gets several close together.
   *
   * `n` is how many cans: 1 for a single-phase service, 2 or 3 for a bank.
   */
  function transformerBank(y, n) {
    var g = new T.Group();
    var cans = Math.max(1, Math.min(3, n || 1));
    /* the mounting bracket the cans hang off */
    var brk = box(0.10, 0.10, 0.62, mat('xfmr_brk', 0x6a6c68));
    brk.position.set(0.16, y + 0.30, 0);
    g.add(brk);

    for (var i = 0; i < cans; i++) {
      /* a bank hangs side by side across the pole, not stacked */
      var off = cans === 1 ? 0 : (i - (cans - 1) / 2) * 0.62;
      var body = cyl(0.27, 0.27, 0.86, 10, mat('xfmr', 0x9aa0a2));
      body.position.set(0.34, y, off);
      g.add(body);
      /* the lid and the rolled rim that make it read as a can rather than a
       * pipe -- the single most recognisable object on a distribution pole */
      var lid = cyl(0.29, 0.29, 0.07, 10, mat('xfmr_lid', 0x8a9092));
      lid.position.set(0.34, y + 0.46, off);
      g.add(lid);
      /* HV bushing on top, reaching up to the primary it taps */
      var hv = cyl(0.05, 0.06, 0.30, 6, glazeMat('ins_ox', OXBLOOD));
      hv.position.set(0.34, y + 0.63, off);
      g.add(hv);
      /* the cutout fuse on its own bracket, which every one of these has */
      var cut = cyl(0.035, 0.035, 0.44, 5, glazeMat('ins_ox', OXBLOOD));
      cut.position.set(0.10, y + 0.86, off - 0.16);
      cut.rotation.z = 0.30;
      g.add(cut);
      /* two LV bushings on the side, feeding the service rack below */
      for (var b = 0; b < 2; b++) {
        var lv = cyl(0.028, 0.034, 0.16, 5, glazeMat('ins_ox', OXBLOOD));
        lv.position.set(0.55, y + 0.18, off + (b ? 0.10 : -0.10));
        lv.rotation.z = Math.PI / 2;
        g.add(lv);
      }
    }
    return g;
  }

  /* ==========================================================================
   * BEND-MAST STREET LIGHTING
   * ==========================================================================
   *
   * Douglas: "get me realistic bend-lamps for streetlamps on all the roads and
   * especially freeways, have their light abilities be somewhat like the
   * headlights on the cars in the times of day with less light and proper
   * interaction with weather."
   *
   * THE COBRA HEAD is the most recognisable piece of highway furniture there
   * is, and the game had none. Its shape is not decorative: the mast sweeps
   * out over the carriageway so the luminaire sits above the traffic lane
   * rather than above the verge, and it curves rather than elbows because a
   * swept tube is stiffer against wind loading than a bracket of the same
   * weight. Draw it as a straight arm and it reads instantly as wrong.
   *
   * THE LIGHT SOURCE DATES IT, and this is the good part, because it changed
   * twice inside the span this game covers and each change was visible from a
   * mile away:
   *
   *   to ~1950s  INCANDESCENT, and before that gas. Warm, weak, yellow-white,
   *              hung on a simple pendant rather than a swept mast.
   *   1950s-60s  MERCURY VAPOUR. The first really bright street light, and a
   *              cold blue-green that everybody who remembers it remembers as
   *              making everything look slightly dead.
   *   1970s-90s  HIGH PRESSURE SODIUM -- the deep amber that IS a 1980s
   *              freeway at night. If one thing dates a night scene, it is
   *              this colour.
   *   2010s on   LED. White, hard-edged, and much better controlled: it throws
   *              a rectangle onto the road instead of a soft pool, which is
   *              genuinely how you can tell a relit corridor at a glance.
   *
   * HOW IT LIGHTS. Same discipline as the headlamps in daylight.js: the lamp
   * is not simply "on at night". It is gated by the real light level, so it
   * strikes at dusk and drops out at dawn; and the POOL grows and softens in
   * weather, because in fog what you see is not the road being lit, it is the
   * air between you and the lamp being lit. That is why a foggy street looks
   * like a row of glowing balls with no road under them, and it is drawn that
   * way here.
   */
  var LAMP_ERA = [
    { from: 0,    to: 1949, id: 'incandescent', colour: 0xffd9a0, warm: 1.0,
      lit: 0.55, mast: 0.30, h: 7.2 },
    { from: 1950, to: 1969, id: 'mercury',      colour: 0xcfe4e8, warm: 0.10,
      lit: 0.85, mast: 1.35, h: 8.6 },
    { from: 1970, to: 2009, id: 'sodium',       colour: 0xffb14a, warm: 0.95,
      lit: 1.00, mast: 1.85, h: 9.4 },
    { from: 2010, to: 3000, id: 'led',          colour: 0xf2f6ff, warm: 0.05,
      lit: 1.10, mast: 1.70, h: 9.8 }
  ];

  function lampEra(year) {
    for (var i = 0; i < LAMP_ERA.length; i++) {
      if (year >= LAMP_ERA[i].from && year <= LAMP_ERA[i].to) return LAMP_ERA[i];
    }
    return LAMP_ERA[2];
  }

  /* One standard. `reach` is how far the mast sweeps over the carriageway,
   * `side` which way it leans. Built once per era and instanced by the caller. */
  function streetLamp(year, side, high) {
    var E = lampEra(year);
    var g = new T.Group();
    var H = high ? E.h * 2.9 : E.h;          /* high mast at interchanges */
    var reach = high ? 0 : E.mast;

    var shaft = cyl(0.09, 0.15, H, 8, mat('lamp_shaft', 0x8f9498));
    shaft.position.y = H / 2;
    g.add(shaft);
    /* the base casting, which is squat and obvious and always overlooked */
    var base = cyl(0.20, 0.24, 0.55, 8, mat('lamp_base', 0x76797c));
    base.position.y = 0.27;
    g.add(base);

    if (reach > 0.5) {
      /* THE SWEEP, as an arc of short segments -- a curve, not an elbow.
       *
       * REACH DIRECTION (v6.37): local +X after rotation.y = road heading is
       * the +lateral direction (see posAtMetres). The pole sits on the
       * shoulder at side * CLEAR; the mast must sweep TOWARD the carriageway
       * (opposite the side offset), not further into the verge. Was +side,
       * which pointed every cobra head away from the road. */
      var toward = -side;
      var SEG = 7, prev = null;
      for (var i = 0; i <= SEG; i++) {
        var u = i / SEG;
        /* rises as it goes out, flattening at the tip, which is the real
         * profile of a cobra mast */
        var ax = toward * reach * u;
        var ay = H + 1.05 * Math.sin(u * 1.35);
        if (prev) {
          var dx = ax - prev.x, dy = ay - prev.y;
          var L = Math.sqrt(dx * dx + dy * dy) || 0.01;
          var seg = cyl(0.062, 0.068, L, 6, mat('lamp_shaft', 0x8f9498));
          seg.position.set((ax + prev.x) / 2, (ay + prev.y) / 2, 0);
          seg.rotation.z = -Math.atan2(dx, dy);
          g.add(seg);
        }
        prev = { x: ax, y: ay };
      }
      /* the luminaire: the flat teardrop everyone pictures */
      var head = box(1.15, 0.16, 0.52, mat('lamp_head', 0x9aa0a4));
      head.position.set(prev.x + toward * 0.42, prev.y - 0.10, 0);
      g.add(head);
      var lens = box(0.92, 0.07, 0.40,
                     new T.MeshBasicMaterial({ color: E.colour }));
      lens.position.set(prev.x + toward * 0.42, prev.y - 0.21, 0);
      lens.userData.lampLens = 1;
      g.add(lens);
    } else if (high) {
      /* HIGH MAST: a ring of floods on top, which is what an interchange gets
       * instead of a line of cobra heads. */
      var ring = cyl(0.9, 0.9, 0.16, 10, mat('lamp_head', 0x9aa0a4));
      ring.position.y = H;
      g.add(ring);
      for (var k = 0; k < 5; k++) {
        var a = (k / 5) * 6.2832;
        var fl = box(0.42, 0.16, 0.30,
                     new T.MeshBasicMaterial({ color: E.colour }));
        fl.position.set(Math.cos(a) * 0.72, H - 0.14, Math.sin(a) * 0.72);
        fl.rotation.y = -a;
        fl.userData.lampLens = 1;
        g.add(fl);
      }
    } else {
      /* the early pendant: no mast at all, just a lamp on a short hook.
       * Hook also leans toward the carriageway. */
      var towardP = -side;
      var hook = box(0.5, 0.07, 0.07, mat('lamp_shaft', 0x8f9498));
      hook.position.set(towardP * 0.25, H, 0);
      g.add(hook);
      var bulb = cyl(0.16, 0.10, 0.30, 8,
                     new T.MeshBasicMaterial({ color: E.colour }));
      bulb.position.set(towardP * 0.45, H - 0.18, 0);
      bulb.userData.lampLens = 1;
      g.add(bulb);
    }

    g.userData.lampEra = E;
    return g;
  }

  /* THE POOL ON THE ROAD. A flat disc under the lamp, brightened and widened
   * by weather for the reason in the note above -- in fog you are seeing lit
   * AIR, not lit tarmac, so the pool grows as the road disappears. */
  function lampPool(E) {
    var geo = new T.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    var m = new T.MeshBasicMaterial({
      color: E.colour, transparent: true, opacity: 0.0,
      depthWrite: false, blending: T.AdditiveBlending
    });
    var mesh = new T.Mesh(geo, m);
    mesh.userData.lampPool = 1;
    return mesh;
  }

  /* ==========================================================================
   * POWERHOUSE HILL: THE H-FRAMES
   * ==========================================================================
   *
   * Douglas supplied "powerhouse hill pole A.jpg" and "powerhouse hill pole
   * B.jpg" and asked for them "especially at MP40 where the nooksack power
   * plant has the rising corridor and really these style poles are through
   * that corridor rising on a high diagonal slant transmission line to one of
   * these guys being at the top where it then goes horizontal."
   *
   * THE TWO SKETCHES ARE NOT DECORATION, THEY ARE A PAIR, and the difference
   * between them is the whole doctrine:
   *
   *   B  TANGENT H-FRAME. Two shafts, one long crossarm, three strings hung
   *      beneath it, and NO braces. The shafts run well above the arm --
   *      that height is not spare timber, it carries the OVERHEAD GROUND
   *      WIRE, the earthed conductor strung above everything to take
   *      lightning instead of letting it hit the phases. On a line climbing
   *      an exposed hillside in the Cascades that is not optional.
   *
   *   A  BRACED H-FRAME. The same frame with KNEE BRACES from the shaft heads
   *      down to the crossarm ends, and the shafts stopping at the brace
   *      apex. The braces make the frame stiff IN ITS OWN PLANE, which is
   *      what you need when the load stops being straight down.
   *
   * SO WHERE EACH ONE GOES, which is Douglas's question. A tangent frame is
   * fine while the line runs straight and the pull cancels. The braced frame
   * goes where the line CHANGES GRADE OR DIRECTION, because there the tension
   * has a resultant the plain frame cannot take:
   *
   *   - at the BOTTOM, leaving the powerhouse, where the line starts climbing
   *   - at any break in the slope on the way up
   *   - at the TOP, where the steep diagonal becomes horizontal -- and this is
   *     exactly the structure Douglas describes as "one of these guys being at
   *     the top where it then goes horizontal". It takes the whole vertical
   *     angle, and the pull on it is enormous and permanently upward on the
   *     downhill side, which is why a hilltop structure is also the one you
   *     see guyed back into the slope.
   *
   * THE HISTORY, and the honest limits of it. The Nooksack Falls plant went in
   * in 1906 on the North Fork, and the 55 kV line in this game exists to carry
   * its output down the valley -- the game has said so since v1.x and the pole
   * designs above Powerhouse Hill are already gated on it. Long-distance
   * transmission of that date is wood-frame: steel towers were rare and
   * expensive and a timber H-frame was what a western utility actually built,
   * which is why the structure survived into the Puget Sound Power & Light era
   * essentially unchanged. That much is well attested.
   *
   * What I do NOT have is Puget's own drawings for this specific line, and I
   * have not invented dimensions from them. The proportions here come from
   * general wood H-frame practice of the period; the ARRANGEMENT comes from
   * Douglas's two sketches, which are the better source anyway because he has
   * looked at the real ones.
   *
   * ERA. The frame barely changes across the game's span, and that is true to
   * life -- these things last sixty years and get re-insulated rather than
   * rebuilt. What changes is the insulator: glass on the oldest, oxblood
   * porcelain later, which insulatorHung() already handles off `era`.
   */
  function hFrame(h, era, braced, slant) {
    var g = new T.Group();
    var GAP = 2.6;                    /* between the two shafts */
    var armY = braced ? h * 0.70 : h * 0.62;
    var armW = GAP + 3.4;             /* it overhangs both shafts */

    /* the two shafts. On a tangent frame they run on above the arm to carry
     * the overhead ground wire; on a braced one they stop at the brace apex. */
    var shaftTop = braced ? armY + 1.9 : h;
    for (var sI = -1; sI <= 1; sI += 2) {
      var sh = cyl(0.13, 0.19, shaftTop, 9,
                   woodMat('shaft_old', WOOD_OLD, Math.max(2, (h / 3) | 0)));
      sh.position.set(sI * GAP / 2, shaftTop / 2, 0);
      g.add(sh);
      /* the low cross strut both sketches show -- the step/climbing brace */
      var st = box(1.5, 0.10, 0.10, woodMat('xarm', XARM, 1));
      st.position.set(sI * GAP / 2, h * 0.26, 0);
      g.add(st);
    }

    /* the crossarm, spanning and overhanging */
    var arm = box(armW, 0.20, 0.18, woodMat('xarm', XARM, 1));
    arm.position.y = armY;
    g.add(arm);

    if (braced) {
      /* THE KNEE BRACES, shaft head out and down to the arm ends. This is what
       * makes the frame able to take a change of grade -- see the note. */
      for (var b = -1; b <= 1; b += 2) {
        var x0 = b * GAP / 2, y0 = shaftTop;
        var x1 = b * armW / 2, y1 = armY;
        var dx = x1 - x0, dy = y1 - y0;
        var len = Math.sqrt(dx * dx + dy * dy) || 1;
        var br = box(0.12, len, 0.12, woodMat('xarm', XARM, 1));
        br.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0);
        br.rotation.z = -Math.atan2(dx, dy);
        g.add(br);
      }
    } else {
      /* THE OVERHEAD GROUND WIRE on its peak, above the phases where it can
       * intercept a strike. Only the tangent frame carries it up here. */
      var ogw = box(GAP + 0.4, 0.09, 0.09, woodMat('xarm', XARM, 1));
      ogw.position.y = h - 0.25;
      g.add(ogw);
      for (var q = -1; q <= 1; q += 2) {
        var pin = cyl(0.022, 0.022, 0.22, 4, mat('pin', 0x55524c));
        pin.position.set(q * (GAP / 2), h - 0.12, 0);
        g.add(pin);
      }
    }

    /* THREE PHASES, hung beneath the arm: one at each overhanging end and one
     * in the middle between the shafts, exactly as both sketches show. On a
     * slant structure they hang PLUMB regardless of the frame's rake, because
     * gravity does not care how the frame is set -- and getting that wrong is
     * the most obvious possible error on a hillside line. */
    var xs = [-armW / 2 + 0.28, 0, armW / 2 - 0.28];
    for (var p = 0; p < 3; p++) {
      var ins = insulatorHung(era);
      ins.position.set(xs[p], armY - 0.10, 0);
      if (slant) ins.rotation.z = -slant;      /* undo the frame's rake */
      g.add(ins);
    }
    return g;
  }

  /* --- the heads ---------------------------------------------------------- */
  var BUILDERS = [
    // 0 · crossarm_pin_4 — the raptor-hazard original, rebuilt from the photo
    function (h) {
      var g = new T.Group();
      var y = h - 0.95;
      g.add(crossarm(1.9, y, -1, false, 1.00));
      fourHead(g, 1.9, y, 1.00, -1, 0);
      underbuild(g, h - 3.05, 1.35);
      return g;
    },
    // 1 · crossarm_pin_4_tall — same head, taller class, neutral bracket
    function (h) {
      var g = new T.Group();
      var y = h - 1.05;
      g.add(crossarm(2.0, y, -1, false, 1.10));
      fourHead(g, 2.0, y, 1.10, -1, 1);
      var nb = box(0.5, 0.08, 0.08, woodMat('xarm', XARM, 1));
      nb.position.set(0.25, h - 2.35, 0);
      g.add(nb);
      var n = insulatorPin(1);
      n.position.set(0.45, h - 2.30, 0);
      g.add(n);
      underbuild(g, h - 3.45, 1.35);
      return g;
    },
    // 2 · crossarm_pin_4_double — buck arm where the line picks up a tap
    function (h) {
      var g = new T.Group();
      var y = h - 1.05;
      g.add(crossarm(2.0, y, -1, true, 1.10));
      fourHead(g, 2.0, y, 1.10, -1, 2);
      g.add(crossarm(1.7, h - 2.15, 1, false));
      pinsOnArm(g, 1.7, h - 2.15, 3, 2);
      underbuild(g, h - 3.75, 1.35);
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
      var arm = box(W, 0.14, 0.12, woodMat('xarm', XARM, 1));
      arm.position.y = y;
      g.add(arm);
      // a second, shorter spine below — the E's middle stroke as it sits
      var arm2 = box(W * 0.52, 0.12, 0.11, woodMat('xarm', XARM, 1));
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
    }    ,
    /* 10 · distribution_only — the SHORT pole, and above the powerhouse it is
     * the ONLY pole.
     *
     * Douglas: "any pole closer to the ski area with a milepost greater than
     * Powerhouse Hill (MP 40.0) should only be telegraph / the shorter pole
     * size, not the '4' poles but the lower segment on its own."
     *
     * That is the real electrical geography of this road and it is worth
     * saying plainly: the 55 kV transmission line EXISTS TO SERVE THE
     * POWERHOUSE. It runs from Nooksack Falls down the valley toward
     * Bellingham, so below MP 40 you get the tall braced-arm poles carrying
     * transmission with a distribution underbuild slung beneath them. ABOVE
     * MP 40 there is no transmission to carry -- there is only local
     * distribution up to the ski area, and local distribution rides a short
     * pole with one crossarm near its top and nothing above it.
     *
     * So this is the underbuild head, promoted to the top of a short shaft:
     * the same arm and the same four small pin insulators that hang halfway
     * up a transmission pole, here standing alone as the whole pole. */
    function (h) {
      var g = new T.Group();
      underbuild(g, h - 0.75, 1.35);
      return g;
    },
    // 11 · lynden_truss — the V-trussed arm of the Nooksack dairy flats
    function (h) { return lyndenHead(h, 1, false); },
    // 12 · lynden_truss_tall — the same head on a taller class
    function (h) { return lyndenHead(h, 1, true); },
    // 13 · corner_tension — the "4" dead-ended, canted strings and a down guy
    function (h) { return cornerHead(h, 1, false); },
    // 14 · corner_tension_tall — same, taller class
    function (h) { return cornerHead(h, 1, true); },
    // 15 · relay_4 — the "4" as a double dead-end with jumper loops
    function (h) {
      var g = new T.Group();
      var y = h - 0.95;
      g.add(crossarm(1.9, y, -1, false, 1.00));
      fourHead(g, 1.9, y, 1.00, -1, 1, PHASE_RELAY);
      underbuild(g, h - 3.05, 1.35);
      return g;
    },
    // 16 · relay_4_tall
    function (h) {
      var g = new T.Group();
      var y = h - 1.05;
      g.add(crossarm(2.0, y, -1, false, 1.10));
      fourHead(g, 2.0, y, 1.10, -1, 1, PHASE_RELAY);
      underbuild(g, h - 3.25, 1.35);
      return g;
    },
    // 17 · relay_lynden — the Lynden truss, double dead-ended
    function (h) { return lyndenHead(h, 1, false, PHASE_RELAY); },
    // 18 · relay_lynden_tall
    function (h) { return lyndenHead(h, 1, true, PHASE_RELAY); },
    /* 19 · hframe_tangent — sketch B: the plain frame that carries the run,
     * shafts up above the arm for the overhead ground wire */
    function (h) { return hFrame(h, 1, false, 0); },
    /* 20 · hframe_braced — sketch A: knee-braced, for a change of grade or
     * direction. This is the one at the top of Powerhouse Hill. */
    function (h) { return hFrame(h, 1, true, 0); },
    /* 21 · lynden_flats — DRAWN BY DOUGLAS (lynden-pole.jpg), v6.84.
     *
     * "did we properly put lynden-pole.jpg into the game because i sure
     * didnt see any as 3D models. get those up and running west of lynden
     * and all along the north of whatcom county south of Canada" -- and
     * "remember to use the same wood style as the '4' poles and the
     * insulator colors and stuff and junk", which is why every material
     * here is the shared XARM / OXBLOOD / woodMat set rather than anything
     * new. It has to look like the same utility built it.
     *
     * Read straight off the sketch, top to bottom:
     *   1. a VERTICAL STACK OF THREE on the pole top itself -- the mast
     *      position, above everything, which is the design's signature
     *   2. a main crossarm with the V-BRACE underneath, and a stack of
     *      three at EACH end
     *   3. a shorter secondary arm lower down carrying TWO small two-unit
     *      stacks, inboard of the ends
     *
     * Note this is NOT designs 17/18 (`lyndenHead`), which are the
     * double-dead-ended relay truss. Same town, different pole: this is the
     * running tangent that carries the line across the flats. Appended at
     * the END of BUILDERS deliberately -- the poles_*.json data addresses
     * designs BY INDEX, so inserting one anywhere else silently renumbers
     * every pole already placed on every route. */
    function (h) {
      var g = new T.Group();
      var armY = h - 1.35;
      /* 1 · the three-stack on the pole top */
      var topStack = skirtStack(OXBLOOD, 'ins_ox', 3, 1.0);
      topStack.position.set(0, h + 0.16, 0);
      topStack.userData.tie = { kind: 'hv', dy: 0.34 };
      g.add(topStack);
      var topPin = cyl(0.03, 0.034, 0.16, 5, mat('pin', 0x55524c));
      topPin.position.set(0, h + 0.02, 0);
      g.add(topPin);
      /* 2 · main arm, V-braced, a three-stack at each end */
      g.add(crossarm(2.1, armY, -1, false, 1.05));
      for (var sIx = -1; sIx <= 1; sIx += 2) {
        var st = skirtStack(OXBLOOD, 'ins_ox', 3, 1.0);
        st.position.set(sIx * 0.98, armY + 0.22, 0);
        st.userData.tie = { kind: 'hv', dy: 0.34 };
        g.add(st);
        var pn = cyl(0.028, 0.032, 0.15, 5, mat('pin', 0x55524c));
        pn.position.set(sIx * 0.98, armY + 0.08, 0);
        g.add(pn);
      }
      /* 3 · the lower short arm with two small two-unit stacks */
      var loY = h - 3.15;
      var loArm = box(1.30, 0.11, 0.10, woodMat('xarm', XARM, 1));
      loArm.position.y = loY;
      g.add(loArm);
      for (var lIx = -1; lIx <= 1; lIx += 2) {
        var ls = skirtStack(OXBLOOD, 'ins_ox', 2, 0.60);
        ls.position.set(lIx * 0.42, loY + 0.14, 0);
        ls.userData.tie = { kind: 'lv', dy: 0.20 };
        g.add(ls);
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

  /* SUPERSEDED by tagFor() (v6.86), kept because callers may still hold it.
   *
   * This used floor(HIGHWAY milepost) as the mile and hardcoded the 'N'
   * prefix. Both are wrong and the second is wrong everywhere off SR-542:
   * at the Glacier Fire Hall (MP 33.29) it renders `N 33/...` when Douglas's
   * own tag there is `32/15`. Line miles are not highway miles -- see
   * tagFor() for the origin+scale that actually lands his anchors. */
  function numberFor(milepost, indexInMile) {
    var mile = Math.max(0, Math.floor(milepost));
    return 'N ' + mile + '/' + indexInMile;
  }

  /* THE PLATE FACE (v6.87).
   *
   * Douglas, on colour: "they are a yellow tending to kind of a drab-tan but
   * decently close to yellow" on the N poles of SR-542 -- so NOT cream, which
   * is what this drew before.
   *
   * On layout: "the 'N' comes above the (for example) 32 then the horizontal
   * bar then below it the 15". Stacked, and ALL UPPER CASE.
   *
   * On the face: he supplied DistressedTypewriterFont.jpg and asked for the
   * open equivalent. That specimen is a commercial OTF and is NOT used; this
   * is Special Elite (SIL OFL, vendored under assets/fonts/typewriter) --
   * slab-serif typewriter with ink-bleed and eaten edges, the same character.
   *
   * ON THE BLACK RECTANGLES, which is the real bug he is describing: the
   * canvas used to be filled edge to edge and the material ran with
   * `transparent: false`, so the plate was a hard opaque quad. Now only the
   * plate BODY is painted and the surround is left fully transparent, with
   * alphaTest on the material to cut the fringe rather than blending it --
   * blending alone leaves a dark halo on a texture this small. */
  var PLATE_BODY = '#d6c069';        /* drab yellow-tan, per Douglas */
  var PLATE_EDGE = '#a8935080';
  var PLATE_INK  = '#241f16';

  /* A CSS @font-face IS LAZY, AND CANVAS NEVER WAKES IT.
   *
   * Declaring the face in style.css is not enough: the browser only fetches a
   * webfont when rendered TEXT needs it, and `ctx.font = '...Special Elite'`
   * on a canvas does not count. Left alone, plateFontReady() stays false
   * forever and every plate silently draws in the Georgia fallback -- caught
   * here only because the cache guard refused to store a fallback plate and
   * the probe reported `Special Elite loaded: false`.
   *
   * So ask for it explicitly, once. Harmless if it fails: plateFontReady()
   * keeps returning false and the fallback face is used uncached, exactly as
   * before. */
  var _plateFontAsked = false;
  function plateFontReady() {
    try {
      if (!document.fonts) return false;
      if (!_plateFontAsked) {
        _plateFontAsked = true;
        document.fonts.load('40px "Special Elite"', '0123456789NLSHW/');
      }
      return !!document.fonts.check('40px "Special Elite"');
    } catch (e) { return false; }
  }

  function plateTexture(text) {
    if (plateCache[text]) return plateCache[text];
    var c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    var x = c.getContext('2d');
    x.clearRect(0, 0, 256, 128);            /* TRANSPARENT surround */

    /* the plate body only -- slightly inset, soft corners */
    var R = 10, X0 = 10, Y0 = 6, W = 236, H = 116;
    x.beginPath();
    x.moveTo(X0 + R, Y0);
    x.arcTo(X0 + W, Y0, X0 + W, Y0 + H, R);
    x.arcTo(X0 + W, Y0 + H, X0, Y0 + H, R);
    x.arcTo(X0, Y0 + H, X0, Y0, R);
    x.arcTo(X0, Y0, X0 + W, Y0, R);
    x.closePath();
    x.fillStyle = PLATE_BODY; x.fill();
    x.strokeStyle = PLATE_EDGE; x.lineWidth = 4; x.stroke();

    var face = plateFontReady()
      ? '"Special Elite", Georgia, serif' : 'Georgia, serif';
    x.fillStyle = PLATE_INK;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    var up = String(text || '').toUpperCase();
    var mm = /^(\S+)\s+(\d+)\/(\d+)$/.exec(up);
    if (mm) {
      x.font = '26px ' + face;
      x.fillText(mm[1], 128, 26);                 /* designation on top   */
      x.font = '38px ' + face;
      x.fillText(mm[2], 128, 58);                 /* the mile             */
      x.fillRect(62, 78, 132, 5);                 /* the horizontal bar   */
      x.font = '38px ' + face;
      x.fillText(mm[3], 128, 103);                /* the position number  */
    } else {
      x.font = '44px ' + face;
      x.fillText(up, 128, 66);
    }
    var tex = new T.CanvasTexture(c);
    tex.anisotropy = 8;
    /* Do NOT cache a plate drawn in the fallback face. font-display:block
     * means Special Elite may still be loading on the first rebuild, and a
     * cached fallback would keep every plate in Georgia for the whole
     * session -- the texture cache would make a transient miss permanent. */
    if (plateFontReady()) {
      plateCache[text] = tex;
      plateOrder.push(text);
      if (plateOrder.length > 140) {
        var drop = plateOrder.shift();
        if (plateCache[drop]) { plateCache[drop].dispose(); delete plateCache[drop]; }
      }
    }
    return tex;
  }

  /* The cream mile/pole plate, facing the ROAD.
   *
   * Two faults fixed here at once:
   *
   *  1. When pole templates were introduced to cure the rebuild stutter, they
   *     were built with plateText = null -- so from that version onward NO
   *     pole carried a number at all. The plate has to be attached per
   *     instance, because every pole's number is different; it can never live
   *     on a shared template.
   *
   *  2. The plate used to face the pole's local +Z, which after the pole is
   *     rotated to the road's heading points ALONG the highway. A number you
   *     can only read from directly up or down the road is no use. Local +X is
   *     the lateral direction -- toward the centreline from either side, given
   *     how the pole's yaw is set -- so a quarter turn puts the plate where a
   *     lineman would actually nail it: facing the traffic.
   */
  function makePlate(text) {
    var m = new T.Mesh(
      new T.PlaneGeometry(0.46, 0.23),
      new T.MeshBasicMaterial({
        map: plateTexture(text),
        /* transparent + alphaTest: the surround is genuinely empty now, and
         * alphaTest cuts it rather than blending, which is what stops the
         * dark halo/rectangle at this texture size and distance. */
        transparent: true, alphaTest: 0.42, depthWrite: true,
        side: T.DoubleSide
      })
    );
    m.rotation.y = Math.PI / 2;      // face the road, not along it
    /* Tag height: utility pole tags sit around eight feet, high enough to be
     * clear of a snowbank and low enough to read from a truck. 2.15 m was
     * under that; 2.5 m is the mark. Scaled with the shaft by the caller. */
    m.position.set(0.17, 2.50, 0);
    m.userData.isPlate = true;
    return m;
  }

  /** Attach (or replace) the number plate on an already-built pole. */
  function setPlate(pole, text) {
    for (var i = pole.children.length - 1; i >= 0; i--) {
      if (pole.children[i].userData && pole.children[i].userData.isPlate) {
        pole.remove(pole.children[i]);
      }
    }
    if (text) pole.add(makePlate(text));
    return pole;
  }

  /* --- assembly ------------------------------------------------------------ */

  /** Build one complete pole for a design index and height. */
  function build(design, height, plateText, composite, xfmr) {
    var g = new T.Group();
    var d = Math.max(0, Math.min(BUILDERS.length - 1, design | 0));
    var oldWood = (d <= 2 || d === 9);
    /* The grain repeats about once every three metres of shaft, which is what
     * makes a 14 m class pole read as 14 m rather than as a stretched 4 m one.
     * Composite shafts stay smooth — they are the one head that genuinely is
     * not wood, so giving them grain would be a lie about the material. */
    var shaftMat = composite
      ? mat('shaft_comp', GREY)
      : woodMat(oldWood ? 'shaft_old' : 'shaft',
                oldWood ? WOOD_OLD : WOOD,
                Math.max(2, Math.round(height / 3)));
    var shaft = cyl(0.11, 0.16, height, 9, shaftMat);
    shaft.position.y = height / 2;
    g.add(shaft);
    g.add(BUILDERS[d](height));
    /* the can goes on AFTER the head, at the underbuild's own height -- see
     * the note above transformerBank(). Poles with no underbuild have no
     * primary down there to tap, so they never carry one. */
    if (xfmr) {
      var ubY = underbuildHeight(g);
      if (ubY !== null) g.add(transformerBank(ubY - 0.55, xfmr));
    }
    if (plateText) {
      var p = makePlate(plateText);
      p.position.set(0, 2.15, 0.17);
      g.add(p);
    }
    g.userData.design = d;
    collectTies(g);
    return g;
  }

  /* --- where the wire actually lands --------------------------------------
   * Douglas wants the conductors themselves drawn, drooping into the
   * insulators, the whole way from Powerhouse Hill down to Sunset Drive. That
   * only looks right if the wire ends exactly on the hardware rather than at
   * some nominal height, so each insulator family tags itself with the point
   * the conductor is tied off at and this walks the finished pole to collect
   * them in the pole's own local frame. Doing it by traversal rather than by
   * a per-design table means a head added later is strung automatically, and
   * it picks up the scaling the sideways-E applies to its units.
   *
   * hv[] is the 55 kV circuit, lv[] the 13.8 kV underbuild. Both are sorted
   * left to right so span N's third phase joins span N+1's third phase and
   * the wires do not cross.
   */
  var _tv = null;
  function collectTies(root) {
    if (!_tv) _tv = new T.Vector3();
    root.updateMatrixWorld(true);
    var hv = [], lv = [];
    root.traverse(function (n) {
      var tie = n.userData && n.userData.tie;
      if (!tie) return;
      n.getWorldPosition(_tv);
      /* the world matrix here IS the pole-local matrix: nothing has been
       * positioned or rotated into the scene yet at build time */
      var sc = n.getWorldScale(new T.Vector3()).y || 1;
      var pt = {
        x: _tv.x + (tie.dx || 0),
        y: _tv.y + (tie.dy || 0) * sc,
        z: _tv.z
      };
      (tie.kind === 'lv' ? lv : hv).push(pt);
    });
    /* The through 55 kV circuit is the three HIGHEST ties. Design 1 also
     * carries a neutral on a bracket and design 2 a buck arm where the line
     * picks up a tap — both are real hardware, neither is a through phase,
     * and counting them handed the stringer six "phases" to pair up, which
     * would have drawn the tap straight through to the next pole. Anything
     * below the top three goes to extra[] and is left unstrung. */
    hv.sort(function (a, b) { return b.y - a.y; });
    var extra = hv.slice(3);
    hv = hv.slice(0, 3);
    hv.sort(function (a, b) { return a.x - b.x; });
    lv.sort(function (a, b) { return a.x - b.x; });
    root.userData.hv = hv;
    root.userData.lv = lv;
    root.userData.extra = extra;
    return root;
  }

  /* --- the 13.8 kV line pole ----------------------------------------------
   * Douglas: "all along 542 there would be shorter poles with the same
   * woodgrain as GROK12-01 where the 13.8 kV lower strut is the highest pole
   * height IN BETWEEN the 55 kV poles, like 3 or 4 of these for every 55 kV,
   * and their lower power lines would hook seamlessly with the 55 kV taller
   * poles."
   *
   * That is exactly how a joint-use corridor is built: the subtransmission
   * line sets the span, and the distribution circuit underneath needs a pole
   * every fifteen metres or so, so the utility drops short poles between the
   * tall ones and lands the same crossarm on top of them. The arm here is the
   * SAME underbuild() the tall poles carry, at the SAME height, which is what
   * makes the wire run through unbroken.
   */
  function buildDistribution(height, plateText) {
    var g = new T.Group();
    var shaftMat = woodMat('shaft_old', WOOD_OLD,
                           Math.max(2, Math.round(height / 3)));
    var shaft = cyl(0.10, 0.145, height, 8, shaftMat);
    shaft.position.y = height / 2;
    g.add(shaft);
    /* the strut sits AT the top of the shaft — that is the whole point of the
     * shorter pole: its highest timber is the 55 kV pole's lowest one */
    /* height is the point the CONDUCTOR must reach, which is 0.22 below the
     * top of the shaft; underbuild() puts its ties 0.24 above the arm it is
     * given, so the arm goes 0.46 down. Landing the arm here instead of the
     * tie left the distribution wire a clean 24 cm above the tall poles'. */
    underbuild(g, height - 0.46, 1.35);
    if (plateText) {
      var p = makePlate(plateText);
      p.position.set(0, 2.15, 0.16);
      g.add(p);
    }
    g.userData.design = -1;
    collectTies(g);
    return g;
  }

  /* The height at which the 13.8 kV strut rides on a full-height 55 kV pole,
   * so the short poles between can be cut to land their arm on the same line.
   * Read off the built pole rather than hard-coded, because the underbuild
   * height differs between the braced-4 heads. */
  function underbuildHeight(pole) {
    var lv = pole.userData && pole.userData.lv;
    if (!lv || !lv.length) return null;
    var y = 0;
    for (var i = 0; i < lv.length; i++) y += lv[i].y;
    return y / lv.length;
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
    buildDistribution: buildDistribution,
    underbuildHeight: underbuildHeight,
    collectTies: collectTies,
    setPlate: setPlate,
    /* ---- POLE NUMBERING (v6.85) ------------------------------------
     * Douglas asked for the Whatcom pole/mile index and for it to be USED.
     *
     * FORMAT, for the local distribution lines: `<PREFIX> <mile>/<pole>`,
     * pole number resetting each mile.
     *
     * SPACING is his, and it is the good kind of datum -- a childhood
     * observation that turns out to be a standard: "along SR 542 they almost
     * always were 16 poles to a mile, and rarely a 17th". 5280/16 = exactly
     * 330 ft, a textbook distribution span. The occasional 17th is what a
     * real line does when a span has to be shortened for a bend or a
     * driveway, so it is reproduced rather than smoothed away.
     *
     * FITTED AGAINST HIS TWO ANCHORS:
     *   N 40/1  = the pole at Powerhouse Hill, near the Nooksack Falls
     *             hydro plant                          -> highway MP 40.0
     *   32/15   = in Glacier, at the Glacier Fire Hall -> highway MP 33.29
     * At 16/mile those tags are 39.06 and 31.94 LINE miles, a separation of
     * 7.12 against 6.71 highway miles: the line runs ~6% longer than the
     * road through the bends, which is the expected sign and size. MILE_C
     * below is the offset that lands both anchors.
     *
     * NOTE ON CONVENTION, because it differs by operator and that matters:
     * BPA's own documents number POLE/MILE ("structure 1/5"; the published
     * description is "2/34 = the second pole in the 34th mile from the
     * source"). Fitting Douglas's anchors that way gives about one pole per
     * mile, which is absurd -- so the N line is NOT on BPA's scheme. That is
     * consistent rather than contradictory: N / NL / SH-W are local
     * distribution (Puget Power, later PSE) and BPA-1 is BPA transmission.
     * Two operators, two systems, which is why he saw different prefixes.
     *
     * CONFIDENCE: the 16/mile spacing is Douglas direct. The mile/pole order
     * and the offset are FITTED FROM TWO POINTS and land within ~110 m, but
     * two points cannot validate a model -- a third tag would confirm it. */
    POLES_PER_MILE: 16,
    /* EACH LINE GETS ITS OWN ZERO (v6.89).
     *
     * Douglas: "make a real mile and position system for each fake
     * designation, that increments logically, but give each a fake mile zero
     * that they raise from" -- fake it coherently until testimony corrects
     * it, exactly as the mission segments were handled.
     *
     * That also fixes a real defect: every prefix was previously borrowing
     * N's origin and scale, which are fitted to SR-542 anchors and mean
     * nothing on another road. A line starts at its SOURCE and counts
     * outward, so each entry names where its mile zero physically is.
     *
     *   A = highway milepost of the line's mile zero
     *   K = line miles per highway mile (>1 where the line runs longer than
     *       the road through bends)
     *
     * ONLY `N` IS SURVEYED. Its A and K are solved from Douglas's two real
     * tags and are pinned by harness_poles. Everything else is an HONEST
     * INVENTION: internally consistent, incrementing correctly from a stated
     * source, and flagged here so a real tag can replace it without anyone
     * having to guess what was measured and what was made up. */
    LINE: {
      /* SR-542, the north line. SURVEYED: fitted to N 40/1 at Powerhouse
       * Hill and N 32/15 at the Glacier Fire Hall. Do not retune. */
      0: { pre: 'N',    A: 3.24, K: 1.0617, real: true,
           zero: 'fitted to the two surveyed SR-542 anchors' },
      /* SR-547. Douglas: "we know NL goes north up SR-547 from Kendall, so a
       * notional NL that starts at the Kendall substation near the Texaco
       * then increments north to Holy Smoke makes sense." Mile zero at the
       * substation, which is the stage's own south end. INVENTED scale. */
      5: { pre: 'NL',   A: 0.0,  K: 1.0, real: false,
           zero: 'Kendall substation, by the Texaco; counts north to Holy Smoke' },
      /* The Lynden flats group. Mile zero at each stage's south/east end;
       * INVENTED until a real SH-W tag turns up. Douglas has seen `SH-W-3`,
       * so the suffix is probably a line number within the group -- not yet
       * decoded, and deliberately not faked. */
      3: { pre: 'SH-W', A: 0.0,  K: 1.0, real: false, zero: 'SR-544 Pole Road, west end' },
      4: { pre: 'SH-W', A: 0.0,  K: 1.0, real: false, zero: 'the Lynden run, south end' },
      6: { pre: 'SH-W', A: 0.0,  K: 1.0, real: false, zero: 'the Guide, south end' }
    },
    /* kept for callers that still read PREFIX */
    PREFIX: { 0: 'N', 5: 'NL', 3: 'SH-W', 4: 'SH-W', 6: 'SH-W' },

    /* ---- PLATES ON EVERY LINE THROUGH THE SWEEP (2026-09-18) --------------
     *
     * Douglas: "the plates need to be on there ... you may have to mostly
     * fake that and that's ok but better than bare poles", after asking for
     * the real 1950s-to-now labelling systems of BPA and the rest.
     *
     * WHAT IS KNOWN (public record, checked today):
     *   BPA      numbers every structure LINE-MILE / STRUCTURE-IN-MILE and
     *            writes it exactly that way in its own documents ("164/4",
     *            "Structure 53/3 through 66/3"). The line itself is named by
     *            its two ends ("Custer-Monroe No. 1"). That is the same
     *            mile-over-pole grammar as Douglas's N 32/15 on SR-542, and
     *            the trade calls it the standard transmission scheme (tower
     *            68-2 = second tower in the 68th mile).
     *   PSE      transmission is 55-230 kV; the utility was Puget Sound Power
     *            & Light ("Puget Power") until the 1997 merger. The N line's
     *            two surveyed tags are Douglas's; nothing public gives the
     *            other line letters.
     *   BC Hydro names CIRCUITS by voltage class + L + number (5L = 500 kV,
     *            2L = 230 kV, 1L = 138 kV, 60L = 60 kV: 2L309, 60L12 ...)
     *            and numbers structures SEQUENTIALLY along the circuit, not
     *            by mile. Plates read circuit / structure.
     *
     * WHAT IS INVENTED (flagged real:false, dated, consistent, replaceable):
     *   the letters of every PSE line but N; which SH-W section is which
     *   road (Douglas has seen SH-W-3 but not where -- the Guide is the
     *   guess, Pole Road 1, the Lynden run 2); the BC circuit numbers
     *   (fictionalised in the real grammar, none is a real circuit); a
     *   mile-zero for every invented scale. A real tag replaces any of it in
     *   one line here and harness_poles will pin it.
     *
     * A stage entry wins over its route entry. `seq: true` is the BC Hydro
     * scheme: PRE/NNN counted along the stage from its own start. */
    LINE_STAGE: {
      /* SR-544 Pole Road, SR-546 the Lynden run, SR-539 the Guide: the three
       * SH-W sections Douglas remembers ("SH-W-3 or similar ... SH-W-2 and
       * SH-W-1 or whatever they were"). Which is which is the guess. */
      polerd_west:   { pre: 'SH-W-1', A: 0.0, K: 1.0, real: false, zero: 'SR-544 Pole Road, west end (section guess)' },
      axton_west:    { pre: 'SH-W-1', A: 0.0, K: 1.0, real: false, zero: 'Axton Road as the Pole Road section (guess)' },
      lynden_west:   { pre: 'SH-W-2', A: 0.0, K: 1.0, real: false, zero: 'the Lynden run, south end (section guess)' },
      guide_sr539:   { pre: 'SH-W-3', A: 0.0, K: 1.0, real: false, zero: 'the Guide, south end (Douglas has seen SH-W-3; placed here by guess)' },
      /* SR-9: the public record names one PSE 115 kV line on this side of
       * the county, Sedro-Woolley - Bellingham #4; SR-9 itself carries
       * distribution (see aid_kernel.c). The plate letters are invented. */
      nooksack_sr9:  { pre: 'SW-B4', A: 0.0, K: 1.0, real: false, zero: 'Sedro-Woolley end (line letters invented)' },
      everson_north: { pre: 'SW-B4', A: 0.0, K: 1.0, real: false, zero: 'sr9_north, south end (line letters invented)' },
      sumas_north:   { pre: 'SW-B4', A: 0.0, K: 1.0, real: false, zero: 'sr9_north, south end (line letters invented)' },
      /* SR-20 up the Skagit is Seattle City Light's road to its own dams. */
      skagit_sr20:   { pre: 'SCL', A: 0.0, K: 1.0, real: false, zero: 'Burlington end (Seattle City Light grammar, numbers invented)' },
      /* the interstate: BPA's Custer corridor. BPA's own mile/structure. */
      harborview_i5:      { pre: 'BPA', A: 0.0, K: 1.0, real: false, zero: 'Bellingham end (BPA mile/structure grammar; line-miles invented)' },
      i5_north_peacearch: { pre: 'BPA', A: 0.0, K: 1.0, real: false, zero: 'Bellingham end (Custer substation is BPA; line-miles invented)' },
      chuckanut_sr11: { pre: 'PSE', A: 0.0, K: 1.0, real: false, zero: 'Fairhaven end (distribution; letters invented)' },
      kincaid_st:     { pre: 'PSE', A: 0.0, K: 1.0, real: false, zero: 'Kincaid, west end (distribution; letters invented)' },
      whatcom_lakes:  { pre: 'PSE', A: 0.0, K: 1.0, real: false, zero: 'Britton end (distribution; letters invented)' },
      /* the county roads: PSE distribution, plated in the same grammar so a
       * playtest never meets a bare pole; letters by road, all invented.
       * Hannegan here is the farm-country road north from Bakerview past
       * Hemmi toward Lynden (Douglas), not Hannegan Pass. */
      southpass_rd: { pre: 'SP', A: 0.0, K: 1.0, real: false, zero: 'South Pass Road, SR-547 end' },
      silverlake_rd: { pre: 'SL', A: 0.0, K: 1.0, real: false, zero: 'Silver Lake Road, SR-542 end' },
      hannegan_rd:  { pre: 'HN', A: 0.0, K: 1.0, real: false, zero: 'Hannegan Road, Bakerview end' },
      church_mtn_rd:{ pre: 'CM', A: 0.0, K: 1.0, real: false, zero: 'Church Mountain Road, SR-542 end' },
      smith_rd:     { pre: 'SM', A: 0.0, K: 1.0, real: false, zero: 'Smith Road, west end' },
      noon_rd:      { pre: 'NO', A: 0.0, K: 1.0, real: false, zero: 'Noon Road, south end' },
      kelly_rd:     { pre: 'KY', A: 0.0, K: 1.0, real: false, zero: 'Kelly Road, south end' },
      kline_rd:     { pre: 'KL', A: 0.0, K: 1.0, real: false, zero: 'Kline Road, south end' },
      vanwyck_rd:   { pre: 'VW', A: 0.0, K: 1.0, real: false, zero: 'Van Wyck Road, west end' },
      dewey_rd:     { pre: 'DW', A: 0.0, K: 1.0, real: false, zero: 'Dewey Road, west end' },
      hemmi_rd:     { pre: 'HM', A: 0.0, K: 1.0, real: false, zero: 'Hemmi Road, west end' },
      /* the Bellingham-north grid (2026-09-18). Douglas: ordinary Hannegan
       * "is indeed a road that bears transmission lines"; the public record
       * names a Bellingham - Lynden 115 kV line into the Lynden substation,
       * so the plate carries that line's ends in the BPA end-to-end grammar
       * with mile/structure. The miles are measured from Woburn, invented. */
      hannegan_lynden: { pre: 'BEL-LYN', A: 0.0, K: 1.0, real: false, zero: 'Woburn / SR-542 end (line name from the public record; miles invented)' },
      bakerview_rd:    { pre: 'PSE', A: 0.0, K: 1.0, real: false, zero: 'the Guide end (distribution; letters invented)' },
      division_st:     { pre: 'PSE', A: 0.0, K: 1.0, real: false, zero: 'Hannegan end (distribution)' },
      irongate_rd:     { pre: 'PSE', A: 0.0, K: 1.0, real: false, zero: 'south end (distribution)' },
      midway_ln:       { pre: 'PSE', A: 0.0, K: 1.0, real: false, zero: 'west end (distribution)' },
      bakerview_spur:  { pre: 'PSE', A: 0.0, K: 1.0, real: false, zero: 'Division end (distribution)' },
      wellscreek_rd:   { pre: 'PSE', A: 0.0, K: 1.0, real: false, zero: 'SR-542 end (the falls spur; distribution)' },
      /* BRITISH COLUMBIA -- BC Hydro's circuit/structure plates, sequential
       * along the circuit. Fictionalised circuit numbers in the real
       * grammar: 2L = 230 kV class along the freeways, 60L = 60 kV on the
       * border and Point Roberts roads. */
      fraser_vgh:       { pre: '2L46', seq: true, real: false, zero: 'Abbotsford end (fictional circuit number)' },
      lynden_vgh:       { pre: '2L47', seq: true, real: false, zero: 'Aldergrove crossing end (fictional circuit number)' },
      peacearch_vgh:    { pre: '2L45', seq: true, real: false, zero: 'Peace Arch end (fictional circuit number)' },
      transcanada_vgh:  { pre: '2L48', seq: true, real: false, zero: '264 Street end (fictional circuit number)' },
      hwy1_northshore:  { pre: '2L44', seq: true, real: false, zero: 'Grandview end (fictional circuit number)' },
      whistler_vgh:     { pre: '2L51', seq: true, real: false, zero: 'Taylor Way end (fictional circuit number)' },
      sumas_abbotsford: { pre: '60L14', seq: true, real: false, zero: 'Kendall end; plates begin at the line (fictional)' },
      pacific_hwy15:    { pre: '60L15', seq: true, real: false, zero: 'Pacific crossing end (fictional circuit number)' },
      eighth_ave:       { pre: '60L16', seq: true, real: false, zero: 'Highway 99 end (fictional circuit number)' },
      point_roberts_vgh:{ pre: '60L12', seq: true, real: false, zero: 'Point Roberts end (fictional circuit number)' },
      bc99_point_roberts_south:  { pre: '60L12', seq: true, real: false, zero: 'connector, shares the Point Roberts circuit' },
      point_roberts_bc99_north:  { pre: '60L12', seq: true, real: false, zero: 'connector, shares the Point Roberts circuit' },
      britton_approach:   { pre: 'PSE', A: 0.0, K: 1.0, real: false, zero: 'Britton Road approach (distribution; letters invented)' },
      silverlake_approach:{ pre: 'SL', A: 0.0, K: 1.0, real: false, zero: 'Silver Lake approach (shares the SL letters)' },
      peacearch_i5_south: { pre: 'BPA', A: 0.0, K: 1.0, real: false, zero: 'connector; BPA grammar (invented miles)' }
    },
    /* every other stage with poles and a route falls to LINE[route]; a stage
     * with neither still gets a plate so no pole is bare: 'PSE' by mile */
    LINE_DEFAULT: { pre: 'PSE', A: 0.0, K: 1.0, real: false, zero: 'stage start (default plate; letters invented)' },
    lineFor: function (track, route) {
      var id = track && track.id;
      if (id && this.LINE_STAGE[id]) return this.LINE_STAGE[id];
      if (this.LINE[route]) return this.LINE[route];
      return this.LINE_DEFAULT;
    },

    /* ---- SEQUENTIAL NUMBERING ALONG THE REAL LINE (v6.90) -------------
     *
     * tagFor() derives the POSITION from a fraction of a milepost, and that
     * failed three of Douglas's four anchors -- 25/7, 40/9 and 25/17 -- while
     * getting the MILE right every time. The reason is structural, not a bad
     * constant: a fraction-of-a-mile formula can never emit a 17th, can never
     * skip a number, and can never carry a bespoke insert. Retuning it again
     * would have been a fourth guess.
     *
     * Douglas: "just skip a pole or add a bespoke pole to make N line fit,
     * i'm not certain in real life that what i suggest right here isn't what
     * puget power actually did anyway, their needs would be on the fly to
     * real events." That is almost certainly how it really works -- a slide
     * takes a span, a driveway forces a short one, a pole gets inserted
     * between two others, and the crew renumbers around it.
     *
     * So POSITION IS NOW COUNTED, not computed. Walk the stage's actual pole
     * array in order; the MILE still comes from the fitted line-mile (which
     * has been right all along), and the position is simply how many poles
     * have been passed so far inside that mile. A mile with seventeen poles
     * genuinely prints a 17. A mile missing one genuinely skips.
     *
     * PINNED: the count is offset per mile so the pole nearest Douglas's
     * anchor milepost carries his number exactly -- the fire hall pole is
     * 15 because he says it is, and the rest of mile 32 falls where it falls
     * around that. Anchors win; arithmetic accommodates them.
     *
     * Cached per (track id, route); rebuilt only when the stage changes. */
    ANCHORS: [
      /* route, highway MP, the tag Douglas actually read off the pole */
      { route: 0, mp: 33.29, mile: 32, pos: 15 },   /* Glacier Fire Hall   */
      { route: 0, mp: 40.00, mile: 40, pos: 1 },    /* Powerhouse Hill     */
      /* Douglas, from childhood, standing behind Graham's between the
       * restaurant and the coal pit: the pole just EAST of Substation 106
       * (MP 33.54), where the N line goes behind the Forest Service station
       * and crosses Gallup and Glacier creeks. Mile 33 had no pin before
       * this, so unlike the other two it genuinely TESTS the numbering
       * rather than merely being satisfied by it. */
      { route: 0, mp: 33.58, mile: 33, pos: 4 }     /* east of Sub 106     */
    ],
    tagIndexFor: function (track, route) {
      if (!track || !track.poles || !track.poles.s) return null;
      var key = track.id + '|' + route;
      if (this._tagIdxKey === key) return this._tagIdx;
      var L = this.lineFor(track, route);
      if (!L) { this._tagIdxKey = key; this._tagIdx = null; return null; }
      var S = track.poles.s, n = S.length;
      var self = this;
      /* BC Hydro's scheme: circuit / structure, sequential along the stage.
       * Thinned to the same ~330 ft stride as the mile scheme so a plate
       * marks a line structure, not every stick of infill. */
      if (L.seq) {
        var outSeq = new Array(n), stepM = 0, num = 0;
        for (var qi = 0; qi < n; qi++) {
          if (qi === 0 || S[qi] - stepM >= 95) { stepM = S[qi]; num++; outSeq[qi] = L.pre + '/' + num; }
          else outSeq[qi] = null;
        }
        this._tagIdxKey = key; this._tagIdx = outSeq; return outSeq;
      }
      function lineMile(sM) {
        var mp = track.milepostAt ? track.milepostAt(sM) : 0;
        if (!isFinite(mp)) return null;
        return (mp - L.A) * L.K;
      }
      /* pass 1: bucket poles by mile, in route order */
      var byMile = {}, mileOf = new Array(n);
      for (var i = 0; i < n; i++) {
        var lm = lineMile(S[i]);
        if (lm === null || lm < 0) { mileOf[i] = null; continue; }
        var m = Math.floor(lm) + 1;
        mileOf[i] = m;
        (byMile[m] || (byMile[m] = [])).push(i);
      }
      /* pass 2: THIN EACH MILE TO THE 16/17 SCHEME, then number what is left.
       *
       * Counting every pole in the array gave positions up to 37 in a mile
       * against Douglas's "16 to a mile, rarely a 17th" -- the game's pole
       * array is roughly twice as dense as the real line. He asked for the
       * remedy directly: "make the 55 kV poles along 542 infrequent enough
       * that they exactly fit that 16 to 17 per mile scheme."
       *
       * So the STRUCTURES THAT CARRY THE LINE are chosen at an even stride
       * through each mile, targeting 16 and tolerating a 17th where the mile
       * divides that way. Everything between them is intermediate timber and
       * takes no number. That keeps the N line CONTINUOUS -- a plate every
       * ~330 ft the whole length of 542, which is what a playtest needs --
       * while the numbers stay in the range Douglas actually remembers. */
      var TARGET = 16;
      var out = new Array(n);
      for (var mk in byMile) {
        var all = byMile[mk];
        var keep = all;
        if (all.length > TARGET + 1) {
          var stride = all.length / TARGET;
          keep = [];
          for (var kq = 0; kq < TARGET; kq++) {
            keep.push(all[Math.min(all.length - 1, Math.round(kq * stride))]);
          }
          /* the rare 17th: a mile that genuinely runs long keeps one more */
          if (all.length >= TARGET * 2 && keep[keep.length - 1] !== all[all.length - 1]) {
            keep.push(all[all.length - 1]);
          }
        }
        var list = keep, off = 0;
        for (var a = 0; a < this.ANCHORS.length; a++) {
          var A2 = this.ANCHORS[a];
          if (A2.route !== route || String(A2.mile) !== String(mk)) continue;
          /* which listed pole is nearest the anchor milepost? */
          var best = -1, bd = Infinity;
          for (var q = 0; q < list.length; q++) {
            var mpq = track.milepostAt(S[list[q]]);
            var dq = Math.abs(mpq - A2.mp);
            if (dq < bd) { bd = dq; best = q; }
          }
          if (best >= 0) off = A2.pos - (best + 1);
        }
        /* CLAMP INTO THE SCHEME (v6.95). Sliding a whole mile to land an
         * anchor pushed the tail past the range Douglas actually sees --
         * positions ran to 29 against "16 to a mile, rarely a 17th". The
         * anchor still wins, but a pole whose number falls outside 1..17
         * after the slide is simply NOT a numbered line structure: it takes
         * no plate rather than wearing an impossible number. */
        var MAXPOS = TARGET + 1;              /* the rare 17th */
        for (var r = 0; r < list.length; r++) {
          var pos = r + 1 + off;
          out[list[r]] = (pos > 0 && pos <= MAXPOS)
            ? (L.pre + ' ' + mk + '/' + pos) : null;
        }
      }
      this._tagIdxKey = key;
      this._tagIdx = out;
      return out;
    },

    /* highway MP -> tag. Returns null when the route has no known prefix, so
     * an unsurveyed road gets no invented number. */
    tagFor: function (route, mp, stageId) {
      var L = (stageId && this.LINE_STAGE[stageId]) || this.LINE[route] || (stageId ? this.LINE_DEFAULT : null);
      if (!L || !isFinite(mp)) return null;
      if (L.seq) return null;   /* sequential plates come only from the pole array */
      var pre = L.pre;
      /* Line miles are NOT highway miles, and one offset cannot express
       * that -- the first cut used only a constant and reproduced NEITHER
       * anchor (it gave N 39/14 and N 33/3). The line runs ~6% longer than
       * the road through the bends, so the map needs an ORIGIN and a SCALE.
       * Both fall straight out of solving Douglas's two tags together:
       *   (40.00 - A) * k = 39.03   ->  N 40/1  at Powerhouse Hill
       *   (33.29 - A) * k = 31.91   ->  N 32/15 at the Glacier Fire Hall
       * giving k = 1.0617 (the 6%) and A = 3.24. Both tags now round-trip
       * exactly; `harness_poles` pins them so a later tweak cannot drift. */
      var lineMi = (mp - L.A) * L.K;
      if (lineMi < 0) return null;
      var mile = Math.floor(lineMi) + 1;
      var frac = lineMi - Math.floor(lineMi);
      var pole = Math.floor(frac * this.POLES_PER_MILE) + 1;
      /* the rare 17th: a shortened span, deterministic on the mile so one
       * pole does not flicker between 16 and 17 as you drive past it */
      if (pole > this.POLES_PER_MILE) pole = this.POLES_PER_MILE + 1;
      return pre + ' ' + mile + '/' + pole;
    },
    makePlate: makePlate,
    numberFor: numberFor,
    designName: designName,
    ANCHOR: ANCHOR,
    transformerBank: transformerBank,
    hFrame: hFrame,
    streetLamp: streetLamp,
    lampPool: lampPool,
    lampEra: lampEra,
    LAMP_ERA: LAMP_ERA,
    count: 10
  };
})(window);
