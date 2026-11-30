/* cars.js — traffic and the rig, period-correct and nobody's model.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas gave the exact brief: the cars around the Treasury Building on the
 * reverse of the old ten-dollar note. They are unmistakably of their decade —
 * you can date them at a glance — and they are unmistakably nobody's make or
 * model. That is the target. Proportions carry the era; no badge, no grille
 * copied from anything, no name.
 *
 * What actually dates a car at a hundred metres is its silhouette: hood
 * length against cabin, roof height, greenhouse depth, overhang, and whether
 * the shoulder line rises or runs flat. Those are the knobs here.
 *
 * Six families per era: sedan, wagon, pickup, van, utility, truck.
 */
(function (global) {
  'use strict';

  var CACHE = {};

  function mat(T, key, colour, opts) {
    var k = key + '|' + colour;
    if (!CACHE[k]) {
      var o = { color: colour, flatShading: true };
      if (opts) for (var p in opts) o[p] = opts[p];
      CACHE[k] = new T.MeshLambertMaterial(o);

      /* ---- WHY A CAR READS AS A BOX ------------------------------------
       *
       * Douglas: "we note that the game still has mostly rectangular
       * vehicles, we would like to see the -main lines- of the vehicles
       * incorporate curves and angled lines as well."
       *
       * Two separate causes, and only one of them is geometry.
       *
       * The geometry half is real and BODY_ERA already carries the vocabulary
       * for it -- crown, tumble, aero, chamfer, fast -- rising through the
       * decades exactly as he describes.
       *
       * But the other half is SHADING, and it was doing all the damage. A
       * flat-shaded panel returns one constant colour across its whole face,
       * so a subtly crowned roof and a dead flat one look identical: the
       * curvature is there and cannot be seen. What makes a real body panel
       * read as metal is the HORIZON LINE, where it stops reflecting sky and
       * starts reflecting road. That is a gradient, and no amount of extra
       * triangles supplies it.
       *
       * tex.js draws exactly that gradient -- sky at the top, tarmac at the
       * bottom, a flake in between -- and it costs one shared texture per
       * colour. Paintwork only: glass, tyres and trim are not sheet metal and
       * are left alone. */
      if (global.AidTex && (key === 'body' || key === 'paint' ||
                            key === 'panel' || key === 'shell')) {
        var px = global.AidTex.paint(0xffffff, (colour & 7));
        if (px) {
          CACHE[k].map = px;
          CACHE[k].flatShading = false;   /* the gradient IS the shading now */
          CACHE[k].needsUpdate = true;
        }
      }
    }
    return CACHE[k];
  }

  /* Every panel is now bevelled. Douglas: "all our vehicles look blocky
   * because they only use rectangular lines."
   *
   * The geometry is cached on its dimensions inside AidGeo, so the forty-eight
   * traffic vehicles share a handful of shapes between them rather than
   * allocating one apiece — which is what makes four times the triangles
   * affordable at all. AidGeo is loaded before this file; the fallback keeps
   * cars.js independently testable and degrades to the old box rather than
   * throwing. */
  /**
   * @param {number} [roundMul] multiplies default corner radius (1 = normal,
   *   1.6–2.2 = visibly softer modern panels).
   */
  function box(T, w, h, d, m, x, y, z, roundMul) {
    var G = global.AidGeo;
    var thin = Math.min(w, h, d);
    var rm = (roundMul != null && roundMul > 0) ? roundMul : 1;
    var geo = G
      ? G.bevelBox(w, h, d, thin * 0.22 * rm, thin * 0.16 * Math.min(1.4, rm))
      : new T.BoxGeometry(w, h, d);
    var b = new T.Mesh(geo, m);
    b.position.set(x || 0, y || 0, z || 0);
    return b;
  }

  /* A panel with draft — the top face scaled and slid. This is what turns a
   * greenhouse into a greenhouse instead of a shoebox with windows on it:
   * real screens are raked and real cabins taper inward toward the roof. */
  function taper(T, w, h, d, m, kx, kz, shift, x, y, z) {
    var G = global.AidGeo;
    var geo = G ? G.taperBox(w, h, d, kx, kz, shift)
                : new T.BoxGeometry(w, h, d);
    var b = new T.Mesh(geo, m);
    b.position.set(x || 0, y || 0, z || 0);
    return b;
  }

  /* A crowned roof panel. A pressed roof rises 30-60 mm across its span and
   * catching that highlight is most of what separates a car from a crate. */
  function roof(T, w, d, m, rise, x, y, z) {
    var G = global.AidGeo;
    if (!G) return box(T, w, 0.06, d, m, x, y, z);
    var b = new T.Mesh(G.archRoof(w, d, rise), m);
    b.position.set(x || 0, y || 0, z || 0);
    return b;
  }

  /* Era-plausible paint. Fifties and sixties ran pale and two-tone; the
   * seventies went earth; the eighties and nineties went grey and red; the
   * modern decades are overwhelmingly white, silver and black. */
  var PALETTE = [
    [0xd8d4c4, 0x9fb7c4, 0xc9a98c, 0xb8c0b0, 0xdedad0, 0x8fa2a8],
    [0xc9d6d8, 0xd8c9a8, 0x8fa878, 0xc2b8a8, 0xd0d4d8, 0x7d94a8],
    [0xa8813f, 0x7d6a3f, 0xc4a24a, 0x8a5a3a, 0x6f7a4a, 0xb08a5a],
    [0x9a9a9a, 0xa83a2a, 0x4a5a7a, 0xd0cdc4, 0x5a6a5a, 0x8a8a94],
    [0x8e9296, 0xb0b4b8, 0x2f4a6a, 0x7a2a2a, 0xd4d4d0, 0x4a5a4a],
    [0xc8c8c4, 0x8a8e92, 0x24303c, 0x6a2a2a, 0xdcdcd8, 0x40484c],
    [0xd8d8d4, 0x9a9ea2, 0x1e2428, 0x5a1e1e, 0xe4e4e0, 0x36404a],
    [0xe0e0dc, 0xa4a8ac, 0x181c20, 0x50181c, 0xececea, 0x2c363e]
  ];

  function paintFor(era, kind) {
    var row = PALETTE[Math.max(0, Math.min(7, era.decade / 10 - 195))] ||
              PALETTE[4];
    return row[kind % row.length];
  }

  function wheels(T, g, wheelbase, track, r, tone) {
    var m = mat(T, 'tyre', tone || 0x1c1c1e);
    var G = global.AidGeo;
    var geo = G ? G.wheel(r, 0.26) : new T.CylinderGeometry(r, r, 0.26, 10);
    /* the rim, inset and lighter — a tyre with no wheel in it reads as a
     * rubber disc, and at four times the detail the difference shows */
    var rimM = mat(T, 'rim', 0x9aa0a4);
    var rim = G ? G.wheel(r * 0.62, 0.28) : null;
    for (var i = 0; i < 4; i++) {
      var w = new T.Mesh(geo, m);
      w.rotation.z = Math.PI / 2;
      w.position.set((i % 2 ? 1 : -1) * track / 2, r,
                     (i < 2 ? 1 : -1) * wheelbase / 2);
      g.add(w);
      if (rim) {
        var rw = new T.Mesh(rim, rimM);
        rw.rotation.z = Math.PI / 2;
        rw.position.copy(w.position);
        g.add(rw);
      }
    }
  }

  /* ==========================================================================
   * THE REST OF THE TRAFFIC
   * ==========================================================================
   *
   * Douglas: "create new 3D assets for various plausible road vehicles besides
   * just 'cars' like trucks, jeeps, motorcycles, and give their AI the
   * appropriate behaviors."
   *
   * The AI half is in the kernel -- AC_KIND_SPEED, and the rule that nobody
   * overtakes blind in a loaded log truck. This is the geometry half: eight
   * families that are not cars and do not share a car's proportions, each
   * built as its own shape rather than as a stretched saloon.
   *
   * THE LOG TRUCK is the one that matters most on this road. A Kenworth with a
   * loaded bunk of second-growth fir is the single most characteristic vehicle
   * on SR-542 above Deming, and it is nothing like a semi: a short cab, a long
   * exposed frame, two bunks with the logs stacked between them, and the
   * trailer riding piggyback when it is running empty back up the hill.
   */
  var KIND = { CAR:0, WAGON:1, PICKUP:2, VAN:3, UTILITY:4, BOXTRUCK:5,
               SEMI:6, LOGTRUCK:7, JEEP:8, MOTORCYCLE:9, SCHOOLBUS:10,
               TRACTOR:11, RV:12, DUMPTRUCK:13, EXOTIC:14,
               TANKER:15, HAZMAT:16, TOW:17, MIXER:18 };

  /* a heavy vehicle is a chassis with things bolted to it, so these share one
   * frame-and-axles helper rather than each rebuilding it */
  function chassis(T, g, len, wid, m, axles, ride) {
    for (var s = -1; s <= 1; s += 2) {
      g.add(box(T, 0.16, 0.22, len, m, s * wid * 0.34, ride + 0.34, 0));
    }
    for (var a = 0; a < axles.length; a++) {
      g.add(box(T, wid * 0.92, 0.16, 0.30, m, 0, ride + 0.30, axles[a]));
    }
  }

  /* HEAVIES VARY TOO (v7.01). Douglas: "cars is loosely meant to be ALL
   * VEHICLE TYPES" -- and the first pass missed the whole heavy family,
   * because build() routes BOXTRUCK..DUMPTRUCK (and the tanker/hazmat
   * fallback) to this builder BEFORE reaching the shared body. Measured: 16
   * distinct silhouettes for sedan, wagon, pickup and van, and exactly ONE
   * for truck. A road where every lorry is the same lorry is precisely the
   * sameness this work exists to remove, and lorries are the vehicles you
   * spend longest looking at because you are stuck behind them.
   *
   * Applied to the cab and ride only. Trailer and body lengths are left
   * alone: a box van's box is a standardised object in a way a saloon's
   * roofline is not, so stretching it would read as wrong rather than as
   * varied. */
  function buildHeavy(T, kind, era, paint, variant) {
    var g = new T.Group();
    var d = era.decade;
    var HK = variantKnobs(variant);
    var body = mat(T, 'body', paint);
    var glass = mat(T, 'glass', 0x2a3840, { transparent: true, opacity: 0.72 });
    var chrome = mat(T, 'chrome', 0xc8ccd0);
    var steel = mat(T, 'steel', 0x6e747a);
    var rust = mat(T, 'rust', 0x7a5a44);
    var E = bodyEra(d);
    var ride = 0.46 * HK.ride;

    /* the cab, shared by every heavy family. A pre-1975 truck has a flat
     * upright screen and a long snout; a modern one is a raked aero cab, and
     * the difference is the clearest date on any lorry. */
    function cab(cw, ch, cd, z, coe) {
      /* the variant reads on the cab: height and depth are what separates
       * one lorry from the next at road distance */
      ch *= HK.hgt; cd *= HK.len; cw *= HK.wid;
      var cabFine = d >= 2000 ? 3.4 : (d >= 1990 ? 3.0 : (d >= 1980 ? 2.6 : 2.2));
      g.add(voxelSlab(T, {
        w: cw, h: ch, d: cd, nx: 6, ny: 5, nz: 6, fine: cabFine,
        mat: body, y: ride + ch / 2 + 0.5, z: z,
        carve: eraCarves(d, [
          rakeNose(coe ? 0.82 : 0.50, d >= 2000 ? 0.55 : (d >= 1990 ? 0.48 : 0.30)),
          roundRoof(0.12 + E.crown * 0.5 + E.aero * 0.25)
        ])
      }));
      if (d >= 1980) {
        g.add(roof(T, cw * 0.88, cd * 0.90, body,
                   0.04 + E.crown * 0.08, 0, ride + ch + 0.52, z));
      }
      g.add(box(T, cw * 0.94, ch * 0.40, 0.10, glass,
                0, ride + ch * 0.82 + 0.5, z + cd * 0.48, d >= 1990 ? 1.8 : 1.2));
      /* the stacks, on everything with a diesel in it */
      if (kind !== KIND.SCHOOLBUS && kind !== KIND.RV) {
        for (var s2 = -1; s2 <= 1; s2 += 2) {
          g.add(box(T, 0.14, ch * 1.15, 0.14, chrome,
                    s2 * cw * 0.52, ride + ch + 0.5, z - cd * 0.30));
        }
      }
    }

    switch (kind) {
      case KIND.LOGTRUCK: {
        /* THE LOG TRUCK. Short cab, long open frame, two bunks, and the load
         * stacked between them -- the load IS the silhouette. */
        var LEN = 13.5, WID = 2.5;
        chassis(T, g, LEN, WID, steel, [4.6, -2.6, -4.2], ride);
        cab(WID, 1.9, 2.4, LEN * 0.36, d >= 1985);
        /* the two bunks: uprights that hold the load in */
        for (var b = 0; b < 2; b++) {
          var bz = b ? -3.6 : 1.4;
          for (var u = -1; u <= 1; u += 2) {
            g.add(box(T, 0.16, 1.5, 0.18, steel, u * WID * 0.46,
                      ride + 1.35, bz));
          }
          g.add(box(T, WID, 0.20, 0.24, steel, 0, ride + 0.62, bz));
        }
        /* THE LOAD. Stacked logs, tapering as they rise, each a rough
         * cylinder -- and this is what you actually see on the mountain. */
        var rows = [5, 4, 3, 2];
        for (var r2 = 0; r2 < rows.length; r2++) {
          for (var c2 = 0; c2 < rows[r2]; c2++) {
            var lx = (c2 - (rows[r2] - 1) / 2) * 0.46;
            var ly = ride + 0.80 + r2 * 0.44;
            var lg = new T.Mesh(
              new T.CylinderGeometry(0.21, 0.24, 7.4, 7), rust);
            lg.rotation.x = Math.PI / 2;
            lg.position.set(lx, ly, -1.1);
            g.add(lg);
          }
        }
        break;
      }
      case KIND.SEMI: {
        var SL = 16.0, SW = 2.5;
        chassis(T, g, SL, SW, steel, [6.0, -1.0, -2.4], ride);
        cab(SW, 2.3, 2.8, SL * 0.36, d >= 1985);
        /* the box trailer: one long slab, ribbed, on a bogie at the back */
        g.add(box(T, SW, 2.9, SL * 0.56, body, 0, ride + 2.4, -SL * 0.18));
        for (var rb = -4; rb <= 4; rb++) {
          g.add(box(T, SW * 1.01, 2.7, 0.06, steel, 0, ride + 2.4,
                    -SL * 0.18 + rb * (SL * 0.052)));
        }
        break;
      }
      case KIND.BOXTRUCK: {
        var BL = 8.4, BW = 2.3;
        chassis(T, g, BL, BW, steel, [2.9, -2.2], ride);
        cab(BW, 2.0, 2.2, BL * 0.32, d >= 1990);
        g.add(box(T, BW, 2.5, BL * 0.52, body, 0, ride + 2.05, -BL * 0.14));
        g.add(box(T, BW * 0.9, 1.9, 0.10, steel, 0, ride + 1.8, -BL * 0.40));
        break;
      }
      case KIND.DUMPTRUCK: {
        var DL = 8.8, DW = 2.5;
        chassis(T, g, DL, DW, steel, [3.0, -2.0, -3.2], ride);
        cab(DW, 2.0, 2.2, DL * 0.32, false);
        /* the body: a tapered steel tub, higher at the tailgate */
        g.add(taper(T, DW, 1.5, DL * 0.48, steel, 1.12, 1.0, 0,
                    0, ride + 1.6, -DL * 0.16));
        break;
      }
      case KIND.SCHOOLBUS: {
        var UL = 11.0, UW = 2.4;
        chassis(T, g, UL, UW, steel, [4.0, -3.4], ride);
        /* a conventional bus has a bonnet; a transit-style one does not, and
         * the change happened across these decades */
        var conv = d <= 1980;
        if (conv) g.add(box(T, UW * 0.8, 1.0, 1.9, body, 0, ride + 1.0, UL * 0.40));
        g.add(voxelSlab(T, {
          w: UW, h: 2.5, d: UL * (conv ? 0.72 : 0.94), nx: 4, ny: 4, nz: 14,
          fine: 1.7, mat: body, y: ride + 1.75, z: conv ? -UL * 0.10 : 0,
          carve: anyOf([crownTop(0.20), tumblehome(0.12)])
        }));
        /* the window band, which is the whole read of a bus */
        g.add(box(T, UW * 1.01, 0.86, UL * (conv ? 0.68 : 0.88), glass,
                  0, ride + 2.30, conv ? -UL * 0.10 : 0));
        break;
      }
      case KIND.RV: {
        var RL = 9.6, RW = 2.4;
        chassis(T, g, RL, RW, steel, [3.4, -2.8], ride);
        g.add(voxelSlab(T, {
          w: RW, h: 2.8, d: RL * 0.86, nx: 4, ny: 4, nz: 12, fine: 1.7,
          mat: body, y: ride + 1.9, z: -RL * 0.04,
          carve: anyOf([crownTop(0.24), tumblehome(0.14),
                        rakeNose(0.80, 0.30)])
        }));
        /* the cab-over bunk, which is what makes an RV an RV */
        g.add(box(T, RW * 0.94, 0.9, 1.8, body, 0, ride + 3.1, RL * 0.30));
        g.add(box(T, RW * 0.96, 0.7, RL * 0.5, glass, 0, ride + 2.5, 0));
        break;
      }
      case KIND.TRACTOR: {
        /* a farm tractor: little front wheels, enormous rears, a bonnet and
         * a roll bar. Nothing else on the road has that outline. */
        var m2 = mat(T, 'ftrac', paint);
        g.add(box(T, 1.5, 0.9, 2.6, m2, 0, 0.95, 0.1));
        g.add(box(T, 1.1, 0.8, 1.1, m2, 0, 1.75, -0.7));
        g.add(box(T, 1.3, 0.10, 0.10, steel, 0, 2.6, -0.7));
        for (var rr = -1; rr <= 1; rr += 2) {
          g.add(box(T, 0.10, 0.9, 0.10, steel, rr * 0.6, 2.2, -0.7));
        }
        var G2 = global.AidGeo;
        for (var wq = -1; wq <= 1; wq += 2) {
          var big = new T.Mesh(G2 ? G2.wheel(0.85, 0.42)
            : new T.CylinderGeometry(0.85, 0.85, 0.42, 12), mat(T, 'tyre', 0x1c1c1e));
          big.rotation.z = Math.PI / 2;
          big.position.set(wq * 0.85, 0.85, -1.1);
          g.add(big);
          var sml = new T.Mesh(G2 ? G2.wheel(0.42, 0.26)
            : new T.CylinderGeometry(0.42, 0.42, 0.26, 10), mat(T, 'tyre', 0x1c1c1e));
          sml.rotation.z = Math.PI / 2;
          sml.position.set(wq * 0.66, 0.42, 1.25);
          g.add(sml);
        }
        g.userData.kind = kind;
        return g;
      }
      case KIND.TANKER: {
        /* GASOLINE / FUEL TANKER — cylindrical tank on a semi chassis.
         * Silver/white tank is the silhouette read; red diamond band says fuel. */
        var TL = 15.2, TW = 2.5;
        chassis(T, g, TL, TW, steel, [5.8, -0.8, -2.2, -4.0], ride);
        cab(TW, 2.2, 2.6, TL * 0.36, d >= 1985);
        var tankMat = mat(T, 'tank', 0xc8ccd0);
        var tank = new T.Mesh(
          new T.CylinderGeometry(1.15, 1.15, TL * 0.52, 14), tankMat);
        tank.rotation.x = Math.PI / 2;   /* along the road (Z), not upright */
        tank.position.set(0, ride + 1.95, -TL * 0.12);
        g.add(tank);
        /* end caps read as the tank ends */
        g.add(box(T, TW * 0.95, 2.1, 0.18, tankMat, 0, ride + 1.95, TL * 0.14));
        g.add(box(T, TW * 0.95, 2.1, 0.18, tankMat, 0, ride + 1.95, -TL * 0.38));
        /* red flammable band / placard diamond */
        var fuelRed = mat(T, 'fuel', 0xc41f1a);
        g.add(box(T, TW * 1.02, 0.55, TL * 0.18, fuelRed,
                  0, ride + 2.05, -TL * 0.12));
        g.add(box(T, 0.55, 0.55, 0.08, fuelRed, TW * 0.52, ride + 2.0, -TL * 0.05));
        g.userData.hazClass = 'gasoline';
        break;
      }
      case KIND.HAZMAT: {
        /* PLACARDED HAZMAT cargo — short box trailer + diamond placard.
         * Colour of the diamond is the class (rolled into paint seed). */
        var HL = 12.5, HW = 2.45;
        chassis(T, g, HL, HW, steel, [4.8, -1.2, -3.0], ride);
        cab(HW, 2.15, 2.5, HL * 0.36, d >= 1985);
        g.add(box(T, HW, 2.7, HL * 0.50, body, 0, ride + 2.25, -HL * 0.14));
        /* DOT diamond on both sides — class colour from paint hash */
        var hz = (paint >>> 0) % 6;
        var placard = [
          0xc41f1a, /* 0 flammable */
          0xe8e8e8, /* 1 toxic/poison white */
          0x1a1a1a, /* 2 corrosive black */
          0xf0d020, /* 3 oxidizer yellow */
          0xe07020, /* 4 explosives orange */
          0x2a6ab0  /* 5 misc blue */
        ][hz];
        var pm = mat(T, 'placard', placard);
        for (var ps = -1; ps <= 1; ps += 2) {
          g.add(box(T, 0.08, 0.72, 0.72, pm,
                    ps * HW * 0.52, ride + 2.35, -HL * 0.10));
        }
        g.add(box(T, 0.72, 0.72, 0.08, pm, 0, ride + 2.35, -HL * 0.39));
        g.userData.hazClass = ['flammable', 'toxic', 'corrosive',
                               'oxidizer', 'explosive', 'misc'][hz];
        break;
      }
      case KIND.TOW: {
        /* Wrecker — medium cab + boom; load is a compact from the car list.
         * Built below via buildTowTruck so the towed body can reuse car geometry. */
        return buildTowTruck(T, era, paint);
      }
      default: break;
    }

    /* wheels for everything that got a chassis */
    var wl = kind === KIND.SEMI || kind === KIND.TANKER ? 16.0
           : (kind === KIND.LOGTRUCK ? 13.5
           : (kind === KIND.HAZMAT ? 13.0 : 9.0));
    wheels(T, g, wl * 0.62, 2.36, 0.52);
    /* a lorry's lamps sit low and wide, and its beam throws further */
    fitLamps(T, g, { wid: 2.4, y: ride + 1.0, front: wl * 0.42,
                     back: -wl * 0.42, beamLen: 15, beamR: 1.5,
                     lensW: 0.42, lensH: 0.26 });
    g.userData.kind = kind;
    return g;
  }

  /* THE LIGHT OFF-ROAD FAMILY and THE MOTORCYCLE, which share nothing with a
   * saloon and are the two Douglas named by hand. */
  function buildJeep(T, era, paint) {
    var g = new T.Group();
    var d = era.decade;
    var body = mat(T, 'body', paint);
    var glass = mat(T, 'glass', 0x2a3840, { transparent: true, opacity: 0.72 });
    var steel = mat(T, 'steel', 0x5e646a);
    var ride = 0.42;                       // it sits high, and that is the read
    /* a short flat-sided tub with square arches -- almost no tumblehome and
     * no aero at all, in any decade. This is the one family the era language
     * barely touches, and that is itself period-correct. */
    g.add(voxelSlab(T, {
      w: 1.86, h: 0.92, d: 4.1, nx: 5, ny: 3, nz: 9, fine: 2.0,
      mat: body, y: ride + 0.46,
      carve: anyOf([wheelArch(0.22, 0.10, 0.52), wheelArch(0.80, 0.10, 0.52),
                    chamferCorners(0.10)])
    }));
    /* the upright screen and the roof, hard-topped from the 1980s on */
    g.add(box(T, 1.72, 0.72, 0.08, glass, 0, ride + 1.28, 0.62));
    if (d >= 1980) {
      g.add(box(T, 1.80, 0.70, 2.1, body, 0, ride + 1.30, -0.55));
      g.add(box(T, 1.82, 0.44, 1.9, glass, 0, ride + 1.34, -0.55));
    } else {
      for (var s = -1; s <= 1; s += 2) {
        g.add(box(T, 0.07, 0.80, 0.07, steel, s * 0.84, ride + 1.30, 0.58));
      }
    }
    /* the slotted grille: seven bars, and it is the whole face of the thing */
    for (var b = -3; b <= 3; b++) {
      g.add(box(T, 0.09, 0.44, 0.06, steel, b * 0.19, ride + 0.62, 2.06));
    }
    wheels(T, g, 2.5, 1.62, 0.40);
    fitLamps(T, g, { wid: 1.7, y: ride + 0.62, front: 2.1, back: -2.1,
                     lensW: 0.34, lensH: 0.34 });
    g.userData.kind = KIND.JEEP;
    return g;
  }

  function buildMotorcycle(T, era, paint) {
    var g = new T.Group();
    var d = era.decade;
    var body = mat(T, 'body', paint);
    var steel = mat(T, 'steel', 0x6e747a);
    var dark = mat(T, 'mdark', 0x24282c);
    var ride = 0.32;
    /* frame, tank and seat -- a motorcycle is read almost entirely from its
     * profile, so the side view is where the effort goes */
    g.add(box(T, 0.26, 0.34, 0.86, body, 0, ride + 0.52, 0.10));   // tank
    g.add(box(T, 0.30, 0.14, 0.62, dark, 0, ride + 0.50, -0.56));  // seat
    g.add(box(T, 0.20, 0.30, 0.50, dark, 0, ride + 0.24, 0.05));   // engine
    /* forks, raked -- a cruiser rakes far more than a sport bike, and the
     * decade decides which is on the road */
    var rake = d >= 1990 ? 0.26 : 0.40;
    var fk = new T.Mesh(global.AidGeo
      ? global.AidGeo.bevelBox(0.16, 0.90, 0.10)
      : new T.BoxGeometry(0.16, 0.90, 0.10), steel);
    fk.position.set(0, ride + 0.52, 0.78);
    fk.rotation.x = rake;
    g.add(fk);
    g.add(box(T, 0.46, 0.06, 0.10, steel, 0, ride + 0.92, 0.72));  // bars
    /* the rider, because an empty motorcycle reads as a prop */
    g.add(box(T, 0.34, 0.56, 0.28, dark, 0, ride + 0.94, -0.24));
    g.add(box(T, 0.24, 0.24, 0.24, dark, 0, ride + 1.34, -0.16));  // helmet
    var G2 = global.AidGeo;
    for (var i = 0; i < 2; i++) {
      var w = new T.Mesh(G2 ? G2.wheel(0.33, 0.14)
        : new T.CylinderGeometry(0.33, 0.33, 0.14, 12), mat(T, 'tyre', 0x1c1c1e));
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.33, i ? 0.86 : -0.82);
      g.add(w);
    }
    /* ONE lamp, centred -- which is how you know what it is at night */
    fitLamps(T, g, { wid: 0.3, y: ride + 0.72, front: 0.92, back: -0.9,
                     single: true, beamLen: 9, beamR: 0.8,
                     lensW: 0.22, lensH: 0.22 });
    g.userData.kind = KIND.MOTORCYCLE;
    return g;
  }

  /* ==========================================================================
   * THE RARE ONE
   * ==========================================================================
   *
   * Douglas: "rarely have some exotic cars like fictionalized ferarri's
   * lamborghini's, mustangs, make dozens of analogues but obviously they're
   * not common statistically, but also by decade selection."
   *
   * All three constraints taken seriously.
   *
   * RARE: the kernel weights this family at 1.2 per cent, which is about how
   * often you actually pass one on a state route. Meeting one is an event.
   *
   * DOZENS OF ANALOGUES: not dozens of hand-modelled cars -- that is the asset
   * problem this project does not have a solution for -- but dozens of
   * genuinely distinct RESULTS, from eight body forms crossed with the era
   * body language, the paint palette and per-car proportion jitter. A 1960s
   * front-engine GT in dark red and a 1980s mid-engine wedge in white are not
   * the same model twice.
   *
   * BY DECADE: each form has a window it existed in, and the windows are the
   * real ones. A mid-engine wedge in 1955 would be as wrong as a fin in 1995.
   *
   * ARCHETYPES, as everywhere else. These are the SHAPES of their decades --
   * a long bonnet and a cut-down door, a flat wedge on pop-up lamps, a short
   * deck and a long hood -- and not one of them wears a badge, a name or
   * anybody's colour.
   */
  var EXOTIC_FORMS = [
    { id: 'roadster',  from: 1950, to: 1969, len: 4.0, wid: 1.66, hgt: 0.62,
      roof: 0.00, hood: 0.44,
      text: 'long bonnet, cut-down doors, no roof, wire wheels' },
    { id: 'gt_coupe',  from: 1955, to: 1975, len: 4.4, wid: 1.72, hgt: 0.64,
      roof: 0.46, hood: 0.46, fast: 0.34,
      text: 'front engine, very long bonnet, fastback tail' },
    { id: 'pony',      from: 1964, to: 1979, len: 4.7, wid: 1.80, hgt: 0.70,
      roof: 0.50, hood: 0.42, notch: 1,
      text: 'long hood, short deck, notchback, wide track' },
    { id: 'muscle',    from: 1966, to: 1974, len: 5.0, wid: 1.92, hgt: 0.74,
      roof: 0.48, hood: 0.40, scoop: 1,
      text: 'big-block coupe, bonnet scoop, blacked-out tail panel' },
    { id: 'wedge_mid', from: 1971, to: 1992, len: 4.3, wid: 1.90, hgt: 0.56,
      roof: 0.38, hood: 0.30, wedge: 0.34, popup: 1,
      text: 'mid engine, flat wedge nose, pop-up lamps, slatted deck' },
    { id: 'homolog',   from: 1980, to: 1994, len: 4.2, wid: 1.86, hgt: 0.64,
      roof: 0.44, hood: 0.34, wing: 1, arches: 1,
      text: 'boxy homologation coupe, bolted arches, big rear wing' },
    { id: 'aero_super', from: 1990, to: 2008, len: 4.4, wid: 1.94, hgt: 0.58,
      roof: 0.40, hood: 0.30, aero: 0.40,
      text: 'rounded supercar, everything radiused, low and wide' },
    { id: 'modern_mid', from: 2005, to: 2029, len: 4.6, wid: 2.00, hgt: 0.60,
      roof: 0.40, hood: 0.28, aero: 0.30, wing: 1, arches: 1, vent: 1,
      text: 'complex surfaces, hard creases, side intakes, active wing' }
  ];

  function exoticFormsFor(year) {
    var out = [];
    for (var i = 0; i < EXOTIC_FORMS.length; i++) {
      var F = EXOTIC_FORMS[i];
      if (year >= F.from && year <= F.to) out.push(F);
    }
    /* never leave the family empty: the nearest form in time stands in */
    if (!out.length) out.push(year < 1960 ? EXOTIC_FORMS[0]
                                          : EXOTIC_FORMS[EXOTIC_FORMS.length - 1]);
    return out;
  }

  /* a deliberately loud palette -- the one place in this game where a vehicle
   * is allowed to be a colour nobody sensible paints an estate car */
  var EXOTIC_PAINT = [0xb01a14, 0xd8b21e, 0x14306e, 0xe4e2dc, 0x1a1c1e,
                      0x2f6a3a, 0xc85a14, 0x7a2a5a];

  function buildExotic(T, era, variant) {
    var year = era.year || 1990, d = era.decade;
    var forms = exoticFormsFor(year);
    var F = forms[(variant || 0) % forms.length];
    var g = new T.Group();
    var paint = EXOTIC_PAINT[(variant * 3 + d / 10) % EXOTIC_PAINT.length];
    var body = mat(T, 'body', paint);
    var glass = mat(T, 'glass', 0x2a3840, { transparent: true, opacity: 0.72 });
    var dark = mat(T, 'xdark', 0x1e2124);
    var chrome = mat(T, 'chrome', 0xc8ccd0);

    /* per-car jitter, so two of the same form are not the same car */
    var j = ((variant * 2654435761) >>> 0) / 4294967296;
    var len = F.len * (0.96 + j * 0.08);
    var wid = F.wid * (0.98 + j * 0.04);
    var hgt = F.hgt;
    var ride = 0.17;                 // they all sit on the floor

    var carves = [
      wheelArch(0.20, F.arches ? 0.11 : 0.085, 0.50),
      wheelArch(0.80, F.arches ? 0.11 : 0.085, 0.50)
    ];
    if (F.wedge) carves.push(wedgeLine(F.wedge));
    if (F.aero) carves.push(aeroPlan(F.aero));
    if (F.fast) carves.push(fastback(F.fast));
    /* a mid-engine car's nose is a knife: far more rake than any saloon */
    carves.push(rakeNose(F.wedge ? 0.34 : 0.58, F.wedge ? 0.66 : 0.44));

    g.add(voxelSlab(T, {
      w: wid, h: hgt, d: len, nx: 8, ny: 4, nz: 15, fine: 3.6,
      mat: body, y: ride + hgt / 2,
      carve: eraCarves(d, carves)
    }));

    /* the cabin, pushed back on a mid-engine car and forward on a pony car */
    if (F.roof > 0) {
      var cabLen = len * (F.wedge ? 0.30 : 0.38);
      var cabZ = len * (F.hood - 0.5) + cabLen * 0.5;
      g.add(voxelSlab(T, {
        w: wid * 0.84, h: F.roof, d: cabLen, nx: 7, ny: 4, nz: 7, fine: 3.6,
        mat: body, y: ride + hgt + F.roof / 2, z: cabZ,
        carve: anyOf([roundRoof(F.aero ? 0.55 : 0.34),
                      rakeNose(0.42, 0.80),
                      tumblehome(0.40),
                      F.notch ? null : fastback(0.55)].filter(Boolean))
      }));
      g.add(roof(T, wid * 0.78, cabLen * 0.9, body,
                 0.05 + (F.aero || 0) * 0.08, 0, ride + hgt + F.roof + 0.02, cabZ));
      g.add(taper(T, wid * 0.86, F.roof * 0.60, cabLen * 0.88, glass,
                  0.78, 0.86, 0.12, 0, ride + hgt + F.roof * 0.44, cabZ));
    } else {
      /* the roadster: an aero screen and a headrest fairing instead */
      g.add(box(T, wid * 0.62, 0.22, 0.06, glass, 0, ride + hgt + 0.14, len * 0.06));
      g.add(box(T, wid * 0.30, 0.18, 0.5, body, 0, ride + hgt + 0.10, -len * 0.20));
    }

    /* POP-UP LAMPS, and they are UP -- the single most datable detail on a
     * 1970s or 1980s exotic, and worth the two boxes. */
    if (F.popup) {
      for (var s = -1; s <= 1; s += 2) {
        g.add(box(T, 0.34, 0.16, 0.30, body,
                  s * wid * 0.28, ride + hgt + 0.08, len * 0.40));
        g.add(box(T, 0.26, 0.12, 0.06, mat(T, 'lamp', 0xf6f0d8),
                  s * wid * 0.28, ride + hgt + 0.08, len * 0.44));
      }
    }
    if (F.scoop) {
      g.add(box(T, wid * 0.34, 0.12, 0.7, dark, 0, ride + hgt + 0.05, len * 0.26));
    }
    if (F.vent) {
      for (var v2 = -1; v2 <= 1; v2 += 2) {
        g.add(box(T, 0.08, 0.24, 0.9, dark, v2 * wid * 0.50,
                  ride + hgt * 0.62, -len * 0.06));
      }
    }
    if (F.wing) {
      /* a wing on posts, standing clear of the deck */
      g.add(box(T, wid * 0.88, 0.07, 0.34, dark, 0, ride + hgt + 0.42,
                -len * 0.44));
      for (var p2 = -1; p2 <= 1; p2 += 2) {
        g.add(box(T, 0.07, 0.34, 0.10, dark, p2 * wid * 0.34,
                  ride + hgt + 0.24, -len * 0.44));
      }
    }
    if (d <= 1970) {
      g.add(box(T, wid * 0.92, 0.12, 0.12, chrome, 0, ride + 0.24, len / 2));
      g.add(box(T, wid * 0.92, 0.11, 0.11, chrome, 0, ride + 0.22, -len / 2));
    }

    wheels(T, g, len * 0.60, wid * 0.90, F.arches ? 0.36 : 0.33);

    var lamp = mat(T, 'lamp', 0xf6f0d8), tail = mat(T, 'tail', 0xd02a1e);
    for (var q = -1; q <= 1; q += 2) {
      if (!F.popup) {
        g.add(box(T, 0.24, 0.13, 0.07, lamp, q * wid * 0.31,
                  ride + hgt * 0.70, len / 2));
      }
      g.add(box(T, 0.30, 0.12, 0.07, tail, q * wid * 0.31,
                ride + hgt * 0.70, -len / 2));
    }
    fitLamps(T, g, { wid: wid, y: ride + hgt * 0.70, front: len / 2,
                     back: -len / 2, lensW: 0.30, lensH: 0.20 });
    g.userData.kind = KIND.EXOTIC;
    g.userData.form = F.id;
    return g;
  }

  /* ==========================================================================
   * THE DASHER — a cameo, and the one deliberate exception to the rule
   * ==========================================================================
   *
   * Douglas, flagged critical: "there needs to be a chocolate-brown Volkswagen
   * Dasher with accurate washington state plates of FFC-239 occasionally on
   * SR 542 in the 70's 80's and 90's era missions", and "that dasher has the
   * plates on front and back appropriately."
   *
   * THE STANDING RULE IS SET ASIDE HERE, DELIBERATELY, AND THIS IS THE ONLY
   * PLACE IT IS. Everywhere else in this project a vehicle is an archetype
   * with no make, no model and no badge, and the reason is honesty: the game
   * must not pass off an invention as a depiction of somebody's product.
   *
   * That reasoning does not reach this car. This is not a commercial vehicle
   * standing in for a marque -- it is a specific car, on a specific road, with
   * a specific plate, and it belongs to the person whose game this is. A
   * memento of your own car on the road you grew up on is a dedication, not a
   * trade-dress claim, and this project already carries a dedication screen.
   * So: no badge and no roundel are drawn -- the SHAPE does the work, which is
   * what the rest of this file believes anyway -- and the plate is the point.
   *
   * THE SHAPE. A late-1970s European compact fastback saloon, and it is a very
   * particular set of proportions: square-cut, almost no tumblehome, a long
   * flat bonnet for the class, a steeply raked screen, a fastback tail that
   * falls in one straight line from the roof to the tail panel, and big square
   * lamps. It is the shape of the decade the 1970s row in BODY_ERA describes,
   * and it uses that row unchanged.
   *
   * THE PLATE. Washington issued white-on-green ABC-123 plates through this
   * period, and the car carries FFC-239 front AND rear -- Washington required
   * two plates then and requires two now, so a single rear plate would be
   * wrong twice over.
   */
  /* WHERE IT WENT. Douglas: "on a less frequent basis the Dasher can be on I-5
   * or between Peace Arch and Vancouver (we did go up there a few times)."
   *
   * So the mountain is home and the others are trips -- which is exactly the
   * right weighting for a family car, and it is why the rates differ rather
   * than the car simply being everywhere. One in fourteen on SR-542, one in
   * forty on the freeway, one in fifty on the run up to Vancouver. */
  /* ---- THE COLOUR, AND WHERE THE NUMBER COMES FROM -------------------------
   *
   * Douglas: "it has the appropriate chocolate brown of that specific make and
   * year for the VW Dasher. and is shiny new surfaces."
   *
   * Two sources, and this project's standing rule decides between them.
   *
   *   THE RECORD.  Volkswagen's brown for 1977 and 1978 is PANAMA BROWN,
   *                code L12A, which references give as roughly #9f5a2d. The
   *                1977 chart also carries AGATE BROWN, L86Z. Panama is the
   *                commoner and it is a mid, warm, tan-leaning brown --
   *                lighter than the word "chocolate" describes.
   *
   *   THE TESTIMONY.  Douglas remembers the car. He calls it chocolate brown,
   *                twice, unprompted, across two sessions.
   *
   * The rule is that Douglas's testimony outranks scraped data when the two
   * conflict, and it is his mother's car, so the shipped colour is a
   * chocolate. But it is not an invented chocolate: it is Panama Brown's HUE
   * -- the warm red cast that makes a seventies VW brown look like a VW brown
   * rather than like mud -- taken down in value to the depth he describes.
   * Both anchors are written here so nobody has to guess later which one this
   * came from.
   *
   * `gloss` is the other half of the ask. See buildDasher: this is the only
   * car in the game with a specular highlight, and the reason is that it is
   * the only car in the game that is somebody's.
   */
  /* ---- THE UTILITY PICKUP CAMEO (v7.04) ---------------------------------
   *
   * Douglas, asking for a cameo in the same spirit as the FFC-239 dasher:
   * the power company's EMPLOYEE trucks of the 1970s through the mid
   * eighties. His corrections, both taken: not LINE trucks -- the ordinary
   * open-bed crew pickups -- and the colour was "annoyingly bright lemon
   * yellow", not a muted utility yellow. So the paint is the loud one; that
   * is the whole memory.
   *
   * A plain full-size 4x4 pickup of the period: simple slab body, open bed,
   * raised on its suspension. Built from the existing pickup archetype
   * rather than a new body, which is what keeps it era-correct for free.
   *
   * ON THE DOORS: a small plain placard, NOT a reproduction of any real
   * company mark. This project already settled that convention on the
   * agency vehicles -- "agency lettering, no seal -- archetype, like every
   * other vehicle in" the game -- and it applies here for the same reason.
   * The truck is recognisable from its colour, its shape and the decade, and
   * that is enough.
   *
   * Belongs on the roads the corridor actually runs beside: SR-542 above the
   * valley (the N line, the powerhouse, miles 33-40), and more thinly on the
   * Guide and Pole Road where the dairy-flats distribution runs. */
  var UTILPU = {
    paint: 0xF2E23A,          // lemon yellow, deliberately loud
    eras: [1970, 1980],
    where: {
      baker_stjoe: 18,        // the powerhouse corridor is its home road
      guide_sr539: 40,
      polerd_west: 40,
      lynden_west: 46
    }
  };

  function utilityPickupHere(stageId, era, slot, seed) {
    var oneIn = UTILPU.where[stageId];
    if (!oneIn) return false;
    if (UTILPU.eras.indexOf(era.decade) < 0) return false;
    /* mid-eighties is the end of it, per Douglas */
    if (era.year && era.year > 1986) return false;
    var h = ((slot * 40503) ^ ((seed || 1) * 2654435761)) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
    return (h % oneIn) === 5;
  }

  /* WHERE THEY ACTUALLY WERE (Douglas): near any substation, and above all
   * around MP 40 on SR-542 -- driving to or from the plant, waiting to pull
   * out of the Puget Power access road, or turning off onto it. So the odds
   * tighten hard near the powerhouse rather than being flat along the road.
   * `mp` is the stage milepost of the slot; callers without one get the
   * ordinary rate. */
  function utilityPickupRateAt(stageId, mp) {
    var base = UTILPU.where[stageId];
    if (!base) return 0;
    if (stageId === 'baker_stjoe' && mp != null && isFinite(mp)) {
      if (mp >= 39.4 && mp <= 41.2) return 3;    /* the plant and its road  */
      if (mp >= 33.2 && mp <= 34.0) return 8;    /* Substation 106, Glacier */
      if (mp >= 22.9 && mp <= 23.5) return 9;    /* Kendall substation      */
    }
    return base;
  }

  function buildUtilityPickup(T, era) {
    /* the period 4x4 pickup, then lifted and repainted */
    var g = buildCarBody(T, KIND.PICKUP, era, 3);
    g.scale.set(1.02, 1.12, 1.02);          // sits high on its springs
    /* REPAINT. buildCarBody picks its own colour from paintFor(), so the
     * cameo has to overwrite it afterwards -- the lemon yellow IS the
     * memory, and without this step the truck is just another pickup. Only
     * the body material is touched; glass, chrome and tyres keep theirs. */
    /* Match by COLOUR, not by material name: mat() does not set `.name`, so
     * the first attempt selected nothing and the truck stayed its stock
     * colour -- the one thing this cameo cannot get wrong. paintFor() is
     * deterministic, so asking it what the body was painted and repainting
     * exactly that is reliable where a name lookup was not. */
    var stock = paintFor(era, KIND.PICKUP);
    g.traverse(function (o) {
      if (o.material && o.material.color &&
          o.material.color.getHex() === stock) {
        o.material = o.material.clone();
        o.material.name = 'utilpu_body';
        o.material.color.setHex(UTILPU.paint);
      }
    });
    /* THE DOOR PLACARD.
     *
     * A small white panel with a blue bar across it -- utility blue on
     * white, which is the read from the road and the era, without copying
     * anybody's actual mark. This project settled that convention on the
     * agency vehicles ("agency lettering, no seal -- archetype") and it
     * holds here: the truck is identifiable from the lemon paint, the open
     * bed, the lift and the decade. It does not need a trademark to be the
     * thing Douglas remembers, and a scrambled near-copy of a real logo
     * would be a worse answer than a clean generic one. */
    var placard = mat(T, 'uputil_placard', 0xf2f2ee);
    var placardInk = mat(T, 'uputil_ink', 0x1d4f8f);   // utility blue
    for (var sd = -1; sd <= 1; sd += 2) {
      g.add(box(T, 0.04, 0.30, 0.44, placard, sd * 0.98, 1.10, 0.30));
      /* the blue bar, slightly proud so it reads at distance */
      g.add(box(T, 0.05, 0.09, 0.34, placardInk, sd * 1.00, 1.14, 0.30));
      g.add(box(T, 0.05, 0.04, 0.26, placardInk, sd * 1.00, 1.03, 0.30));
    }
    g.userData.cameo = 'utility_pickup';
    return g;
  }

  var DASHER = {
    plate: 'FFC-239',
    state: 'WASHINGTON',
    paint: 0x53341f,          // chocolate brown, and it is the whole point
    paintRef: { name: 'Panama Brown', code: 'L12A', hex: 0x9f5a2d },
    eras: [1970, 1980, 1990],
    /* stage -> one in N cars */
    where: {
      baker_stjoe: 14,        // home road
      /* Douglas: "at a 40% ratio to SR 542 the dasher can be on SR-9 and
       * SR-20" -- so 14 / 0.40 = 35, which is the honest way to express a
       * ratio in a one-in-N table rather than eyeballing a bigger number. */
      nooksack_sr9: 35,
      skagit_sr20: 35,
      harborview_i5: 40,      // down the freeway
      i5_north_peacearch: 40, // and up it
      peacearch_vgh: 50,      // the trips to Vancouver
      lynden_vgh: 60
    }
  };

  var plateTex = null;
  function plateTexture(T) {
    if (plateTex) return plateTex;
    var c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    var x = c.getContext('2d');
    /* Washington ran white characters on a green ground in this period, with
     * the state name across the top. */
    x.fillStyle = '#1d5136'; x.fillRect(0, 0, 256, 128);
    x.strokeStyle = '#f2f2ee'; x.lineWidth = 6;
    x.strokeRect(7, 7, 242, 114);
    x.fillStyle = '#f2f2ee';
    x.textAlign = 'center';
    x.font = 'bold 26px monospace';
    x.fillText(DASHER.state, 128, 38);
    x.font = 'bold 62px monospace';
    x.fillText(DASHER.plate, 128, 100);
    plateTex = new T.CanvasTexture(c);
    plateTex.anisotropy = 8;
    return plateTex;
  }

  /* ==========================================================================
   * THE 1977-78 CAR, BUILT FROM THE RECORD
   * ==========================================================================
   *
   * Douglas: "now that i have curved and angular geometry in the game, make
   * the FFC-239 Dasher super realistic to the 1977-78 Dasher models by VW...
   * that's the cameo car of my mother's car."
   *
   * So this one gets checked rather than remembered. What the record says:
   *
   *   WHAT IT IS.  The Dasher is the North American name for the Volkswagen
   *   Passat B1 -- Giugiaro's design, launched here for the 1974 model year as
   *   two- and four-door fastback saloons and a wagon.
   *
   *   THE SIZE.  Wheelbase 2,470 mm. Length 4,190 mm, width 1,600 mm, height
   *   1,360 mm -- and the US car is longer than that figure because of the
   *   bumpers. Those numbers are the reason this rebuild is SHORTER and much
   *   LOWER than what was here before: the old model stood 1.54 m tall, which
   *   is eighteen centimetres of car that never existed. A B1 is a low, wide,
   *   flat thing and getting the height wrong was making it read as a
   *   generic seventies saloon instead of as this one.
   *
   *   THE 1978 FACELIFT, and it is the whole point of the ask. Before 1978
   *   the North American car wore single DOT round headlamps. For 1978 the
   *   Dasher was brought into line with the European Passat facelift and got
   *   QUAD ROUND SEALED BEAMS, a revised grille, big polyurethane-covered
   *   bumpers, upgraded trim, and large AMBER MARKER LIGHTS ON THE FRONT
   *   FENDER TIPS. Those four round lamps in a wide flat nose are the single
   *   most recognisable thing about the car and this model now has them.
   *
   *   Both faces are built. `era.year` decides, because a 1977 car and a 1978
   *   car genuinely looked different at the front and Douglas named both
   *   years. Everything behind the A-pillar is identical between them.
   *
   *   THE SHAPE.  Giugiaro: crisp folded edges, a hard shoulder line running
   *   the length of the car, almost no tumblehome, a tall thin-pillared
   *   glasshouse, and a fastback tail that falls in ONE straight line from the
   *   back of the roof to the tail panel. The curved-and-angular vocabulary
   *   this file grew is exactly right for it -- a B1 is not a blob and it is
   *   not a box, it is folded sheet.
   *
   *   THE SHINE.  Douglas asked for shiny new surfaces, and there was a real
   *   defect in the way: mat() only applies the sky-to-tarmac paint gradient
   *   for the material keys 'body', 'paint', 'panel' and 'shell'. The Dasher
   *   asked for key 'dasher', so it was the ONE car in the game rendering as
   *   flat-shaded plastic with no horizon line on it at all -- while every
   *   anonymous traffic car had proper paintwork. It now takes the gradient
   *   like everything else AND, alone in this file, a specular highlight on
   *   top of it. A Lambert surface cannot be shiny; only a Phong one can.
   */
  function dasherPaint(T) {
    var k = 'dasherGloss|' + DASHER.paint;
    if (!CACHE[k]) {
      var o = {
        color: DASHER.paint,
        specular: 0x8a7a68,     /* warm highlight -- brown paint, not white */
        shininess: 92,          /* new clear coat; nothing else here is > 0 */
        flatShading: true
      };
      /* the same sky-to-tarmac gradient every other car gets, which this one
       * was silently missing */
      if (global.AidTex && global.AidTex.paint) {
        var px = global.AidTex.paint(0xffffff, DASHER.paint & 7);
        if (px) { o.map = px; o.flatShading = false; }
      }
      CACHE[k] = T.MeshPhongMaterial
        ? new T.MeshPhongMaterial(o)
        : new T.MeshLambertMaterial({ color: DASHER.paint, map: o.map });
    }
    return CACHE[k];
  }

  function buildDasher(T, era) {
    var g = new T.Group();
    var d = era.decade;
    /* THE YEAR MATTERS AT THE FRONT AND NOWHERE ELSE. Absent year (the
     * decade rows carry no month or year of their own on older saves) is
     * treated as the facelift, because 1978-81 is most of the car's life and
     * a car bought with quad lamps keeps them forever. */
    var year = era.year || (d === 1970 ? 1978 : d);
    var facelift = year >= 1978;

    var body = dasherPaint(T);
    var glass = mat(T, 'glass', 0x2a3840, { transparent: true, opacity: 0.72 });
    var chrome = mat(T, 'chrome', 0xc8ccd0);
    var dark = mat(T, 'ddark', 0x1e2022);
    var lamp = mat(T, 'lamp', 0xf6f0d8);
    var tail = mat(T, 'tail', 0xd02a1e);
    var amber = mat(T, 'amber', 0xe8a02a);
    var blackTrim = mat(T, 'ptrim', 0x24262a);

    /* Real B1 figures. ride + hgt + roofH = 1.36 m, which is the car. */
    var len = 4.30, wid = 1.60, hgt = 0.62, roofH = 0.55, ride = 0.19;

    /* the body: folded sheet. Giugiaro's B1 has a hard shoulder crease
     * running the whole length and essentially no tumblehome below it. */
    g.add(voxelSlab(T, {
      w: wid, h: hgt, d: len, nx: 6, ny: 3, nz: 12, fine: 2.6,
      mat: body, y: ride + hgt / 2,
      carve: anyOf([
        shoulderCrease(0.05, 0.72),
        chamferCorners(0.06),
        wheelArch(0.215, 0.082, 0.44), wheelArch(0.795, 0.082, 0.44)
      ])
    }));

    /* the cabin: tall, thin-pillared, and a fastback that falls in ONE
     * straight line from the back of the roof to the tail panel. That line is
     * the car -- it is what makes a B1 a B1 and not an Audi 80 saloon. */
    var cabLen = len * 0.46, cabZ = len * (0.30 - 0.5) + cabLen * 0.5;
    g.add(voxelSlab(T, {
      w: wid * 0.92, h: roofH, d: cabLen, nx: 6, ny: 3, nz: 8, fine: 2.6,
      mat: body, y: ride + hgt + roofH / 2, z: cabZ,
      carve: anyOf([roundRoof(0.13), rakeNose(0.50, 0.74), fastback(0.50),
                    tumblehome(0.06)])
    }));
    g.add(box(T, wid * 0.94, roofH * 0.62, cabLen * 0.92, glass,
              0, ride + hgt + roofH * 0.44, cabZ));
    /* the thin bright window surround of the period */
    g.add(box(T, wid * 0.95, 0.03, cabLen * 0.94, chrome,
              0, ride + hgt + roofH * 0.10, cabZ));

    /* ---- THE FACE -------------------------------------------------------
     * 1978 and later: FOUR round sealed beams, 5¾ inch, in one wide flat
     * nose with the grille slats running between the pairs.
     * 1977 and earlier: TWO round 7 inch DOT lamps, further outboard, and a
     * plainer grille. */
    var lampY = ride + hgt * 0.70;
    var noseZ = len / 2;
    if (facelift) {
      var r4 = 0.146;                        /* 5¾ in sealed beam */
      for (var q4 = -1; q4 <= 1; q4 += 2) {
        for (var pair = 0; pair < 2; pair++) {
          var lx = q4 * (wid * 0.20 + pair * (r4 + 0.018));
          var lc = new T.Mesh(
            new T.CylinderGeometry(r4 / 2, r4 / 2, 0.05, 12), lamp);
          lc.rotation.x = Math.PI / 2;
          lc.position.set(lx, lampY, noseZ + 0.012);
          g.add(lc);
          /* the chrome bezel each lamp sits in */
          var bz = new T.Mesh(
            new T.CylinderGeometry(r4 / 2 + 0.016, r4 / 2 + 0.016, 0.03, 12),
            chrome);
          bz.rotation.x = Math.PI / 2;
          bz.position.set(lx, lampY, noseZ - 0.004);
          g.add(bz);
        }
      }
      /* AMBER FENDER-TIP MARKERS — documented as part of this facelift and
       * they are the detail nobody puts on a generic seventies car */
      for (var qa = -1; qa <= 1; qa += 2) {
        g.add(box(T, 0.06, 0.09, 0.17, amber,
                  qa * (wid / 2 - 0.02), ride + hgt * 0.82, noseZ - 0.16));
      }
    } else {
      var r7 = 0.178;                        /* 7 in DOT round */
      for (var q7 = -1; q7 <= 1; q7 += 2) {
        var l7 = new T.Mesh(
          new T.CylinderGeometry(r7 / 2, r7 / 2, 0.05, 14), lamp);
        l7.rotation.x = Math.PI / 2;
        l7.position.set(q7 * wid * 0.30, lampY, noseZ + 0.012);
        g.add(l7);
        var bz7 = new T.Mesh(
          new T.CylinderGeometry(r7 / 2 + 0.018, r7 / 2 + 0.018, 0.03, 14),
          chrome);
        bz7.rotation.x = Math.PI / 2;
        bz7.position.set(q7 * wid * 0.30, lampY, noseZ - 0.004);
        g.add(bz7);
      }
    }

    /* ---- THE TAIL -------------------------------------------------------
     * The B1 wears WIDE HORIZONTAL clusters low on a black rear panel, not
     * the small square blocks that were here. */
    g.add(box(T, wid * 0.94, 0.20, 0.03, blackTrim,
              0, ride + hgt * 0.60, -len / 2 - 0.015));
    for (var qt = -1; qt <= 1; qt += 2) {
      g.add(box(T, 0.42, 0.145, 0.05, tail, qt * wid * 0.26,
                ride + hgt * 0.62, -len / 2 - 0.02));
      /* the amber indicator segment inboard of the red */
      g.add(box(T, 0.11, 0.145, 0.05, amber, qt * (wid * 0.26 - 0.155),
                ride + hgt * 0.62, -len / 2 - 0.022));
    }
    /* ---- THE HEADLAMPS, AND THEY WORK ---------------------------------
     * Douglas: "make sure the dasher's headlights work at night."
     *
     * Two things are needed and they are different. The LENS above is an
     * emissive-looking panel, which is all a car needs in daylight. At night
     * a headlamp has to actually throw: a soft glow at the lens so it reads
     * as a source, and a shallow cone in front of it so the beam is visible
     * in air. Both are built here and switched by AidCars.setLights(), which
     * the renderer calls with the light level -- so they are off at noon and
     * on at dusk without the model knowing what time it is. */
    var beamMat = new T.MeshBasicMaterial({
      color: 0xfff2cc, transparent: true, opacity: 0.0,
      depthWrite: false, side: T.DoubleSide
    });
    var glowMat = new T.MeshBasicMaterial({
      color: 0xfff6dd, transparent: true, opacity: 0.0, depthWrite: false
    });
    var lights = [];
    /* The glow sits ON the lamps, so where the lamps went the glow goes: two
     * wide pools on the pre-facelift car, four small ones on the quad. */
    var glowW = facelift ? 0.20 : 0.30;
    var glowXs = facelift
      ? [-(wid * 0.20 + 0.164), -wid * 0.20, wid * 0.20, wid * 0.20 + 0.164]
      : [-wid * 0.30, wid * 0.30];
    for (var gi = 0; gi < glowXs.length; gi++) {
      var glow = new T.Mesh(new T.PlaneGeometry(glowW, glowW * 0.78), glowMat);
      glow.position.set(glowXs[gi], lampY, len / 2 + 0.06);
      g.add(glow);
      lights.push(glow);
    }
    /* the beam: a flattened cone lying along +Z, widening away from the car.
     * Two of these regardless of lamp count -- four cones is four times the
     * transparent overdraw for a beam pattern the player cannot resolve. */
    for (var lq = -1; lq <= 1; lq += 2) {
      var beam = new T.Mesh(new T.ConeGeometry(1.15, 11, 10, 1, true), beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.scale.set(1, 1, 0.42);
      beam.position.set(lq * wid * 0.26, lampY - 0.02, len / 2 + 5.6);
      g.add(beam);
      lights.push(beam);
    }
    /* the tail lamps glow too, and they come on with the heads */
    for (var tq = -1; tq <= 1; tq += 2) {
      var tg = new T.Mesh(new T.PlaneGeometry(0.42, 0.15),
        new T.MeshBasicMaterial({ color: 0xff3a24, transparent: true,
                                  opacity: 0.0, depthWrite: false }));
      tg.position.set(tq * wid * 0.26, ride + hgt * 0.62, -len / 2 - 0.06);
      tg.rotation.y = Math.PI;
      g.add(tg);
      lights.push(tg);
    }
    g.userData.lights = lights;

    /* ---- THE BUMPERS ----------------------------------------------------
     * The 1978 facelift brought "big polyurethane covered bumpers", and they
     * are one of the two things that separated a US Dasher from a European
     * Passat on sight -- deep, matte black, and standing well proud of the
     * body. The pre-facelift US car already had federally-mandated bumpers,
     * but smaller. Both are drawn to their own size. */
    var bDepth = facelift ? 0.22 : 0.16;
    var bHeight = facelift ? 0.23 : 0.17;
    g.add(box(T, wid * 0.99, bHeight, bDepth, blackTrim,
              0, ride + 0.27, len / 2 + bDepth * 0.5));
    g.add(box(T, wid * 0.99, bHeight, bDepth, blackTrim,
              0, ride + 0.27, -len / 2 - bDepth * 0.5));
    /* the rubbing strip along the top face, which is what makes it read as
     * moulded polyurethane rather than as a painted bar */
    g.add(box(T, wid * 0.99, 0.03, bDepth * 0.9, mat(T, 'prub', 0x3a3d42),
              0, ride + 0.27 + bHeight * 0.5, len / 2 + bDepth * 0.5));
    g.add(box(T, wid * 0.99, 0.03, bDepth * 0.9, mat(T, 'prub', 0x3a3d42),
              0, ride + 0.27 + bHeight * 0.5, -len / 2 - bDepth * 0.5));

    /* ---- THE GRILLE -----------------------------------------------------
     * Horizontal slats across the full width between the lamp pairs, which is
     * the revised 1978 face. NO BADGE: the shape does the work, exactly as
     * the header of this section says, and a drawn roundel would be the one
     * thing here that crossed from dedication into trade dress. */
    var grW = facelift ? wid * 0.42 : wid * 0.50;
    g.add(box(T, grW, 0.155, 0.04, dark, 0, lampY, len / 2 + 0.01));
    for (var gs = -1; gs <= 1; gs++) {
      g.add(box(T, grW * 0.96, 0.018, 0.02, chrome,
                0, lampY + gs * 0.045, len / 2 + 0.028));
    }
    /* the slim air slot under the bumper line */
    g.add(box(T, wid * 0.52, 0.05, 0.03, dark, 0, ride + 0.44, len / 2 + 0.01));

    /* ---- THE PLATES, FRONT AND BACK ------------------------------------
     * Washington has required two plates throughout this car's life, so it
     * carries two. The texture is a real canvas so the characters are legible
     * from the chase camera rather than implied. */
    var pm = new T.MeshLambertMaterial({ map: plateTexture(T) });
    var pg = new T.PlaneGeometry(0.34, 0.17);
    /* on the bumper face, which is where they actually hang on this car */
    var plateZ = len / 2 + bDepth + 0.012;
    var front = new T.Mesh(pg, pm);
    front.position.set(0, ride + 0.27, plateZ);
    g.add(front);
    var rear = new T.Mesh(pg, pm);
    rear.position.set(0, ride + 0.27, -plateZ);
    rear.rotation.y = Math.PI;
    g.add(rear);

    /* ---- THE SIDE ---------------------------------------------------------
     * Two details, both period and both cheap, and together they do more for
     * the read than another thousand voxels would: the thin bright rubbing
     * strip along the shoulder crease, and the black B-pillar that makes the
     * glasshouse look thin-pillared instead of solid. */
    for (var qs = -1; qs <= 1; qs += 2) {
      g.add(box(T, 0.02, 0.035, len * 0.72, chrome,
                qs * (wid / 2 + 0.005), ride + hgt * 0.70, -len * 0.02));
      g.add(box(T, 0.03, roofH * 0.80, 0.07, blackTrim,
                qs * (wid * 0.46), ride + hgt + roofH * 0.42, cabZ - cabLen * 0.06));
    }
    /* the door mirror, one, driver's side only -- which is what a 1978
     * economy car came with */
    g.add(box(T, 0.05, 0.08, 0.12, blackTrim,
              -wid * 0.50, ride + hgt + roofH * 0.22, cabZ + cabLen * 0.36));

    /* WHEELBASE 2,470 mm, and 13-inch wheels: tyre OD about 0.58 m. Both are
     * the real figures rather than a fraction of the body length. */
    wheels(T, g, 2.47, wid * 0.86, 0.29);
    g.userData.kind = KIND.CAR;
    g.userData.cameo = 'dasher';
    g.userData.dasherYear = facelift ? 1978 : 1977;
    return g;
  }

  /* ==========================================================================
   * EMERGENCY APPARATUS — somebody else's call
   * ==========================================================================
   *
   * Douglas: "have events where police are chasing someone for unrelated (to
   * the call) reasons and other aid calls in process with firetrucks."
   *
   * Two vehicles, and both are archetypes: a marked patrol car and a pumper.
   * No agency name, no crest, no livery that belongs to anybody -- what makes
   * them read is the LIGHT BAR and the proportions, which is true of the real
   * things at any distance you ever see them.
   *
   * THE LIGHT BAR IS THE ERA TELL and it is a good one:
   *   1950s  a single rotating beacon on the roof
   *   1960s  two beacons, or one long bar with rotators inside
   *   1970s  the full-width bar arrives
   *   1990s  strobes -- the bar gets lower and much wider
   *   2010s  a low-profile LED bar, barely proud of the roof
   */
  function lightBar(T, g, wid, y, z, era, colours) {
    var d = era.decade || 1990;
    var bars = [];
    function pod(x, colour, w) {
      var m = new T.MeshBasicMaterial({ color: colour, transparent: true,
                                        opacity: 0.25, depthWrite: false });
      var q = new T.Mesh(new T.BoxGeometry(w || 0.24, 0.14, 0.20), m);
      q.position.set(x, y, z);
      g.add(q);
      bars.push(q);
    }
    if (d <= 1959) {
      g.add(box(T, 0.22, 0.10, 0.22, mat(T, 'bardk', 0x2a2c2e), 0, y - 0.09, z));
      pod(0, colours[0], 0.26);
    } else if (d <= 1969) {
      for (var i = -1; i <= 1; i += 2) pod(i * 0.28, colours[(i + 1) / 2], 0.24);
    } else if (d <= 1989) {
      g.add(box(T, wid * 0.86, 0.06, 0.26, mat(T, 'bardk', 0x2a2c2e),
                0, y - 0.09, z));
      for (var j = -2; j <= 2; j++) {
        pod(j * wid * 0.17, colours[(j + 2) % colours.length], 0.20);
      }
    } else {
      g.add(box(T, wid * 0.94, 0.05, 0.22, mat(T, 'bardk', 0x1e2022),
                0, y - 0.07, z));
      for (var k = -3; k <= 3; k++) {
        pod(k * wid * 0.13, colours[(k + 3) % colours.length], 0.15);
      }
    }
    g.userData.bar = bars;
    return bars;
  }

  /** A marked patrol car. Built on the era saloon, so it dates itself. */
  /* PATROL BODY BY ERA (v7.02).
   *
   * Douglas: "should the cop cars have their Blazer period for example."
   * Right -- buildPolice always built on the era SALOON, so a marked unit was
   * a car in every decade, and the body a patrol vehicle uses is one of the
   * loudest era tells on a rural road.
   *
   * SOURCED: the Ford Crown Victoria Police Interceptor ran 1992-2011, and
   * the move to SUVs began in earnest after its discontinuation in 2011,
   * with the Tahoe and the Ford Police Interceptor Utility becoming the
   * common patrol bodies. So 2011 is a real hinge, not a guess.
   *
   * NOT SOURCED, and marked as such: the 1970s-80s full-size 4x4 patrol
   * period Douglas remembers -- Blazer / Ramcharger class. The searches did
   * not confirm adoption dates, and a rural county running a 4x4 is a
   * different decision from a city fleet standardising on one. So it is NOT
   * made the default for those decades. It appears as a MINORITY unit,
   * which is the honest shape of the claim: sheriff and back-road units ran
   * them while the highway cars stayed saloons. Confirm the dates before
   * promoting it.
   *
   * `unit` selects the body: 0 saloon, 1 full-size 4x4, 2 modern utility.
   * Deterministic on the era and the caller's index so one run does not
   * reshuffle its patrol cars. */
  function patrolBody(era, pick) {
    var d = era.decade || 1990;
    if (d >= 2010) return 2;                 /* utility: sourced, post-2011  */
    if (d >= 1970 && d <= 1989) {
      /* the 4x4 period, as a minority -- roughly one unit in three */
      return ((pick | 0) % 3 === 0) ? 1 : 0;
    }
    return 0;                                /* saloon everywhere else       */
  }

  function buildPolice(T, era, pick) {
    var unit = patrolBody(era, pick);
    /* KIND.UTILITY carries the taller, boxier body the 4x4 and the modern
     * SUV both need; the saloon stays KIND.CAR exactly as before. */
    var g = buildCarBody(T, unit === 0 ? KIND.CAR : KIND.UTILITY, era,
                         (pick | 0) + (unit * 5));
    if (unit !== 0) {
      /* a patrol 4x4 sits higher and squarer than a civilian utility */
      g.scale.set(1.02, unit === 1 ? 1.10 : 1.05, 1.01);
    }
    /* black and white, which is what a marked car is nearly everywhere and is
     * nobody's specific scheme */
    var white = mat(T, 'pwhite', 0xe8e8e4);
    var d = era.decade;
    var len = d <= 1960 ? 5.5 : (d >= 2000 ? 4.7 : 5.0);
    var wid = d <= 1960 ? 2.02 : 1.90;
    /* the white doors */
    for (var s2 = -1; s2 <= 1; s2 += 2) {
      g.add(box(T, 0.05, 0.42, len * 0.34, white, s2 * wid * 0.50,
                0.28 + 0.40, len * 0.02));
    }
    lightBar(T, g, wid, 1.72, -len * 0.06, era, [0xff2a1e, 0x2a5cff, 0xff2a1e]);
    g.userData.emergency = 'police';
    return g;
  }

  /** A pumper. Short wheelbase, high body, ladder on the side. */
  function buildFireEngine(T, era) {
    var g = new T.Group();
    var red = mat(T, 'fire', era.decade >= 1980 ? 0xc41f1a : 0xa8181a);
    var steel = mat(T, 'fsteel', 0x9aa0a4);
    var glass = mat(T, 'glass', 0x2a3840, { transparent: true, opacity: 0.72 });
    var ride = 0.50, L = 8.6, W = 2.45;
    chassis(T, g, L, W, mat(T, 'steel', 0x6e747a), [3.0, -2.4], ride);
    /* the cab, then the body with its lockers */
    g.add(box(T, W, 2.0, 2.4, red, 0, ride + 1.5, L * 0.30));
    g.add(box(T, W * 0.94, 0.80, 0.10, glass, 0, ride + 2.1, L * 0.30 + 1.2));
    g.add(box(T, W, 2.2, L * 0.50, red, 0, ride + 1.4, -L * 0.14));
    for (var b = -1; b <= 1; b++) {
      g.add(box(T, W * 1.02, 0.9, 1.1, steel, 0, ride + 1.2, -L * 0.14 + b * 1.4));
    }
    /* the ladder down one side, and the pump panel */
    g.add(box(T, 0.16, 0.16, L * 0.62, steel, W * 0.52, ride + 2.7, -L * 0.10));
    g.add(box(T, W * 0.9, 0.7, 0.12, steel, 0, ride + 1.1, L * 0.06));
    lightBar(T, g, W, ride + 2.7, L * 0.30 - 1.0, era, [0xff2a1e, 0xffffff, 0xff2a1e]);
    wheels(T, g, L * 0.60, W * 0.88, 0.50);
    fitLamps(T, g, { wid: W, y: ride + 1.0, front: L * 0.44, back: -L * 0.44,
                     beamLen: 13, beamR: 1.3 });
    g.userData.emergency = 'fire';
    g.userData.kind = KIND.BOXTRUCK;
    return g;
  }

  /** Flash the bar. `t` is run time; the pattern differs by era. */
  function flashBar(vehicle, t, era) {
    var B = vehicle && vehicle.userData && vehicle.userData.bar;
    if (!B || !B.length) return;
    var d = (era && era.decade) || 1990;
    for (var i = 0; i < B.length; i++) {
      var o;
      if (d <= 1969) {
        /* a ROTATING beacon: a smooth sweep, not a flash */
        o = 0.20 + 0.80 * Math.pow(Math.max(0,
              Math.sin(t * 5.0 + i * 2.1)), 6);
      } else if (d <= 1989) {
        o = (Math.floor(t * 4.5 + i * 0.5) % 2) ? 0.95 : 0.12;
      } else {
        /* modern strobes: fast doubles, out of phase across the bar */
        var ph = (t * 7.0 + i * 0.37) % 1;
        o = (ph < 0.10 || (ph > 0.16 && ph < 0.24)) ? 1.0 : 0.10;
      }
      B[i].material.opacity = o;
    }
  }

  /* ---- LAMPS, FITTED TO ANYTHING -------------------------------------------
   *
   * Douglas: "add headlights for evening early morning and dead of night times
   * of day."
   *
   * The Dasher got them first because it was the car in front of me. This is
   * the same treatment as a routine any body can call, so a log truck, a
   * motorcycle and an exotic all light up rather than one cameo doing it.
   *
   * Each vehicle gets, per side: a GLOW at the lens (what you see), a BEAM
   * cone in front of it (what you see it THROUGH, in fog or rain), and a red
   * glow at the tail. AidCars.setLights() then drives all of them from one
   * light level and one fog figure -- see AidDaylight.lamps() for why the
   * beam and the lamp are separate numbers.
   *
   * A motorcycle gets ONE lamp, centred, which is most of how you identify one
   * at night on a two-lane road. */
  function fitLamps(T, g, opts) {
    var wid = opts.wid, y = opts.y, front = opts.front, back = opts.back;
    var single = !!opts.single;
    var beamLen = opts.beamLen || 11;
    var lights = [];

    function glowAt(x, z, colour, flip) {
      var m = new T.MeshBasicMaterial({ color: colour, transparent: true,
                                        opacity: 0, depthWrite: false });
      var q = new T.Mesh(new T.PlaneGeometry(opts.lensW || 0.5,
                                             opts.lensH || 0.32), m);
      q.position.set(x, y, z);
      if (flip) q.rotation.y = Math.PI;
      g.add(q);
      lights.push(q);
    }

    var xs = single ? [0] : [-wid * 0.30, wid * 0.30];
    for (var i = 0; i < xs.length; i++) {
      glowAt(xs[i], front + 0.06, 0xfff6dd, false);
      var bm = new T.MeshBasicMaterial({
        color: 0xfff2cc, transparent: true, opacity: 0,
        depthWrite: false, side: T.DoubleSide
      });
      var beam = new T.Mesh(
        new T.ConeGeometry(opts.beamR || 1.15, beamLen, 10, 1, true), bm);
      beam.rotation.x = -Math.PI / 2;
      beam.scale.set(1, 1, 0.42);
      beam.position.set(xs[i] * 0.86, y, front + beamLen * 0.5);
      g.add(beam);
      lights.push(beam);
      glowAt(xs[i], back - 0.06, 0xff3a24, true);
    }
    g.userData.lights = lights;
    return lights;
  }

  /** Is this the one? Rare, deterministic, and only where it belongs. */
  function dasherHere(stageId, era, slot, seed) {
    var oneIn = DASHER.where[stageId];
    if (!oneIn) return false;
    if (DASHER.eras.indexOf(era.decade) < 0) return false;
    var h = ((slot * 2654435761) ^ ((seed || 1) * 40503)) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0;
    /* often enough to meet, rare enough to notice -- and rarer away from the
     * road it lived on */
    return (h % oneIn) === 3;
  }

  /* ---- traffic bodies ---------------------------------------------------- */
  function build(T, kind, era, cargo, variant) {
    /* the families that are not cars go to their own builders. Everything
     * below this line is the saloon-derived set, which is what the original
     * proportion knobs were written for. */
    if (kind === KIND.JEEP) return buildJeep(T, era, paintFor(era, kind));
    if (kind === KIND.MOTORCYCLE) {
      return buildMotorcycle(T, era, paintFor(era, kind));
    }
    if (kind === KIND.EXOTIC) return buildExotic(T, era, (kind * 7 + 3) % 8);
    if (kind === KIND.TANKER || kind === KIND.HAZMAT) {
      /* UN-placarded cargo trucks — unique bodies per material (see hazmat.js) */
      if (global.AidHazmat && global.AidHazmat.buildTruck) {
        var cargo = (arguments[3] != null)
          ? global.AidHazmat.byId(arguments[3])
          : global.AidHazmat.pickCargo(
              ((era && era.year) || 1990) * 17 + (kind * 131) + 7);
        return global.AidHazmat.buildTruck(T, cargo, era);
      }
      return buildHeavy(T, kind, era, paintFor(era, kind), variant);
    }
    if (kind === KIND.TOW) {
      return buildTowTruck(T, era, paintFor(era, kind));
    }
    if (kind === KIND.MIXER) {
      return buildCementMixer(T, era, paintFor(era, kind));
    }
    if (kind >= KIND.BOXTRUCK && kind <= KIND.DUMPTRUCK) {
      return buildHeavy(T, kind, era, paintFor(era, kind), variant);
    }
    return buildCarBody(T, kind, era, variant);
  }

  /**
   * READY-MIX CEMENT MIXER — Cowden-class: short cab + rotating drum.
   * Deliberately slow (kernel 0.42×). Irritating on SR-542 west of Nugent's.
   * Archetype only — no trade dress / company marks.
   */
  function buildCementMixer(T, era, paint) {
    var g = new T.Group();
    var d = (era && era.decade) || 1990;
    var body = mat(T, 'body', paint != null ? paint : 0xc8b090);
    /* drum is always pale concrete-grey, the read of a ready-mix truck */
    var drumM = mat(T, 'drum', 0xc4c0b4);
    var steel = mat(T, 'steel', 0x5a6066);
    var chrome = mat(T, 'chrome', 0xc8ccd0);
    var glass = mat(T, 'glass', 0x2a3840, { transparent: true, opacity: 0.72 });
    var E = bodyEra(d);
    var ride = 0.48;
    var L = 8.8, W = 2.45;

    chassis(T, g, L, W, steel, [3.0, -2.6, -3.8], ride);
    /* conventional cab (not COE — local ready-mix runs conventional) */
    var ch = 2.15, cd = 2.4, cz = L * 0.34;
    g.add(voxelSlab(T, {
      w: W * 0.98, h: ch, d: cd, nx: 5, ny: 4, nz: 6,
      fine: d >= 1990 ? 2.6 : 2.1, mat: body,
      y: ride + ch / 2 + 0.42, z: cz,
      carve: eraCarves(d, [
        rakeNose(d >= 1990 ? 0.48 : 0.32, 0.28),
        roundRoof(0.08 + E.crown * 0.35)
      ])
    }));
    g.add(box(T, W * 0.92, ch * 0.36, 0.10, glass,
              0, ride + ch * 0.78 + 0.42, cz + cd * 0.48, 1.4));
    for (var s = -1; s <= 1; s += 2) {
      g.add(box(T, 0.12, ch * 0.9, 0.12, chrome,
                s * W * 0.50, ride + ch + 0.35, cz - cd * 0.25));
    }
    /* THE DRUM — fat cylinder tilted nose-up toward the cab, the silhouette
     * that makes a mixer a mixer at a hundred metres */
    var drum = new T.Mesh(
      new T.CylinderGeometry(1.05, 1.15, 4.4, 12), drumM);
    drum.rotation.z = Math.PI / 2;
    drum.rotation.y = 0.18;   /* tilt: rear higher? actually nose of drum to cab */
    drum.rotation.x = -0.22;
    drum.position.set(0, ride + 2.35, -L * 0.12);
    g.add(drum);
    /* spiral fins suggestion (raised bands) */
    for (var f = 0; f < 4; f++) {
      g.add(box(T, 2.15, 0.08, 0.18, steel,
                0, ride + 2.35 + Math.sin(f) * 0.15,
                -L * 0.12 - 1.6 + f * 0.95));
    }
    /* hopper / charge chute at the rear */
    g.add(box(T, 0.85, 0.95, 0.7, steel, 0, ride + 2.9, -L * 0.38));
    g.add(box(T, 0.35, 0.35, 1.4, steel, 0, ride + 2.1, -L * 0.42));
    /* water tank under cab-side */
    g.add(box(T, 0.55, 0.55, 1.2, chrome, W * 0.42, ride + 1.15, cz - 0.9));

    wheels(T, g, L * 0.58, 2.28, 0.50);
    /* tag axle common on loaded mixers */
    for (var ta = -1; ta <= 1; ta += 2) {
      var tw = new T.Mesh(
        (global.AidGeo ? global.AidGeo.wheel(0.48, 0.28)
          : new T.CylinderGeometry(0.48, 0.48, 0.28, 10)),
        mat(T, 'tyre', 0x1c1c1e));
      tw.rotation.z = Math.PI / 2;
      tw.position.set(ta * 1.1, 0.48, -L * 0.32);
      g.add(tw);
    }
    fitLamps(T, g, { wid: W * 0.9, y: ride + 1.0, front: L * 0.42,
                     back: -L * 0.40, beamLen: 11, beamR: 1.2,
                     lensW: 0.38, lensH: 0.24 });
    g.userData.kind = KIND.MIXER;
    g.userData.cowden = true; /* corridor class — no brand marks */
    return g;
  }

  /**
   * WRECKER / TOW TRUCK — medium-duty cab + boom.
   *
   * Load policy (Douglas): only small compact cars from the normal-car
   * list — sedan or wagon. Never log trucks, materials trucks, semis,
   * tankers, buses, RVs, or anything else nutty. Hook-and-sling: casualty
   * rides nose-up behind the boom on its rear wheels.
   */
  function buildTowTruck(T, era, paint) {
    var g = new T.Group();
    var d = (era && era.decade) || 1990;
    var body = mat(T, 'body', paint != null ? paint : paintFor(era, KIND.TOW));
    var glass = mat(T, 'glass', 0x2a3840, { transparent: true, opacity: 0.72 });
    var chrome = mat(T, 'chrome', 0xc8ccd0);
    var steel = mat(T, 'steel', 0x5a6066);
    var amber = mat(T, 'towamber', 0xe8a020, { emissive: 0x402800 });
    var E = bodyEra(d);
    var ride = 0.44;
    var L = 7.6, W = 2.35;

    chassis(T, g, L, W, steel, [2.6, -2.4], ride);
    /* conventional medium-duty cab */
    var ch = 2.05, cd = 2.35, cz = L * 0.30;
    g.add(voxelSlab(T, {
      w: W, h: ch, d: cd, nx: 5, ny: 4, nz: 6,
      fine: d >= 1990 ? 2.8 : 2.2, mat: body,
      y: ride + ch / 2 + 0.45, z: cz,
      carve: eraCarves(d, [
        rakeNose(d >= 1990 ? 0.55 : 0.40, d >= 2000 ? 0.45 : 0.28),
        roundRoof(0.10 + E.crown * 0.4)
      ])
    }));
    g.add(box(T, W * 0.94, ch * 0.38, 0.10, glass,
              0, ride + ch * 0.78 + 0.45, cz + cd * 0.48, 1.5));
    /* stacks */
    for (var s = -1; s <= 1; s += 2) {
      g.add(box(T, 0.12, ch * 0.95, 0.12, chrome,
                s * W * 0.50, ride + ch + 0.4, cz - cd * 0.28));
    }
    /* tool / bed box behind the cab */
    g.add(box(T, W * 0.96, 1.05, L * 0.28, steel,
              0, ride + 1.15, -0.35));
    /* wheel-lift boom: A-frame rising to a peak over the rear */
    g.add(box(T, 0.18, 0.18, 2.6, steel, 0, ride + 1.55, -2.4));
    for (var arm = -1; arm <= 1; arm += 2) {
      g.add(box(T, 0.14, 1.65, 0.14, steel,
                arm * 0.55, ride + 2.15, -1.55));
    }
    g.add(box(T, 1.25, 0.16, 0.16, steel, 0, ride + 2.95, -1.55));
    /* boom tip over the hitch */
    g.add(box(T, 0.14, 0.14, 1.4, steel, 0, ride + 2.55, -2.85));
    /* amber beacon on the cab roof */
    g.add(box(T, 0.95, 0.16, 0.28, amber, 0, ride + ch + 0.62, cz));
    /* hitch / sling under the boom tip */
    g.add(box(T, 0.55, 0.12, 0.55, steel, 0, ride + 1.05, -3.45));
    g.add(box(T, 0.10, 0.85, 0.10, steel, 0, ride + 1.55, -3.45));

    /* ---- THE CASUALTY: small cars only ----------------------------------
     * HARD allowlist. Only saloon / estate from the normal-car families.
     * NEVER pickup, van, utility, box, semi, log truck, dump, tanker, hazmat,
     * bus, RV, tractor, jeep, moto, exotic — a wrecker on this road does not
     * sling a logging truck or a materials box. */
    var TOWABLE = [KIND.CAR, KIND.WAGON];
    var towKind = TOWABLE[((paint >>> 3) & 1)];
    if (towKind !== KIND.CAR && towKind !== KIND.WAGON) towKind = KIND.CAR;
    /* buildCarBody only — never AidCars.build(), which can produce heavies */
    var casualty = buildCarBody(T, towKind, era || {});
    /* nose-up sling; scale keeps it reading as a compact, not a box van */
    casualty.position.set(0, 0.48, -5.35);
    casualty.rotation.x = -0.20;
    casualty.scale.set(0.86, 0.86, 0.86);
    g.add(casualty);
    /* chain / cable suggestion from boom tip to casualty nose */
    g.add(box(T, 0.05, 0.05, 1.65, chrome, 0, ride + 1.85, -4.35));

    wheels(T, g, L * 0.58, 2.20, 0.48);
    fitLamps(T, g, { wid: W * 0.92, y: ride + 0.95, front: L * 0.40,
                     back: -L * 0.38, beamLen: 12, beamR: 1.3,
                     lensW: 0.36, lensH: 0.22 });
    g.userData.kind = KIND.TOW;
    g.userData.towKind = towKind;
    g.userData.towing = true;
    return g;
  }

  /** Build a specific HAZMAT cargo truck (id 0..23). */
  function buildHazmat(T, cargoId, era) {
    if (global.AidHazmat && global.AidHazmat.buildTruck)
      return global.AidHazmat.buildTruck(T, cargoId, era || {});
    return build(T, KIND.TANKER, era || {});
  }

  /* VARIANT: more different vehicles per era, without new builders (v7.01).
   *
   * Douglas asked for "more different cars for the eras" -- and clarified
   * that "cars is loosely meant to be ALL VEHICLE TYPES". So the variation
   * goes in the SHARED body builder, which means wagons, pickups, vans,
   * utilities and trucks all inherit it rather than only the saloon.
   *
   * It perturbs the decade's own proportion knobs inside era-plausible
   * bounds: overall length, width, body height, roof height, hood fraction
   * and ride height. Those six are what the eye actually reads as "a
   * different vehicle" at road distance -- a long low one and a short tall
   * one from the same decade are unmistakably two cars, and neither stops
   * looking like its decade.
   *
   * ARCHETYPES, NOT MODELS. These are proportion ranges for a generic
   * saloon / wagon / pickup of a period, exactly as the existing knobs
   * already were. Nothing here reproduces a specific manufacturer's vehicle.
   *
   * Deterministic on the variant index, so a given traffic slot keeps its
   * shape for the whole run -- a car must not change silhouette because it
   * went out of view and came back. */
  function variantKnobs(v) {
    var i = ((v | 0) % 16 + 16) % 16;
    /* a fixed ladder rather than a hash: 16 spreads that are each distinct
     * to the eye, instead of 16 random draws that may collide */
    var LEN  = [1.00, 1.07, 0.93, 1.04, 0.96, 1.11, 0.89, 1.02,
                0.98, 1.09, 0.91, 1.05, 0.95, 1.13, 0.87, 1.01];
    var ROOF = [1.00, 0.92, 1.09, 1.04, 0.95, 1.00, 1.12, 0.88,
                1.06, 0.97, 1.02, 0.90, 1.10, 0.94, 1.05, 0.99];
    var HOOD = [1.00, 1.10, 0.90, 0.96, 1.06, 0.93, 1.13, 1.02,
                0.88, 1.04, 0.98, 1.08, 0.92, 1.00, 1.05, 0.95];
    var WID  = [1.00, 1.03, 0.97, 1.01, 0.99, 1.04, 0.96, 1.02,
                0.98, 1.05, 0.95, 1.00, 1.03, 0.97, 1.01, 0.99];
    var HGT  = [1.00, 0.95, 1.06, 1.02, 0.97, 1.09, 0.92, 1.04,
                0.99, 1.01, 0.94, 1.07, 0.96, 1.03, 0.98, 1.05];
    return { len: LEN[i], roof: ROOF[i], hood: HOOD[i],
             wid: WID[i], hgt: HGT[i],
             ride: 1 + ((i % 5) - 2) * 0.045 };
  }

  function buildCarBody(T, kind, era, variant) {
    var g = new T.Group();
    var d = era.decade;
    var VK = variantKnobs(variant);
    var paint = paintFor(era, kind);
    var body = mat(T, 'body', paint);
    var glass = mat(T, 'glass', 0x2a3840, { transparent: true, opacity: 0.72 });
    var chrome = mat(T, 'chrome', 0xc8ccd0);
    var E = bodyEra(d);

    // decade proportion knobs
    var early = d <= 1960, mid = d >= 1970 && d <= 1989, modern = d >= 2000;
    var aeroEra = d >= 1990;
    var len, wid, hgt, roofH, hoodFrac;
    if (early)      { len = 5.5; wid = 2.02; hgt = 0.72; roofH = 0.58; hoodFrac = 0.34; }
    else if (mid)   { len = 5.2; wid = 1.95; hgt = 0.76; roofH = 0.62; hoodFrac = 0.30; }
    else if (modern){ len = 4.7; wid = 1.86; hgt = 0.80; roofH = 0.72; hoodFrac = 0.24; }
    else            { len = 4.9; wid = 1.90; hgt = 0.78; roofH = 0.66; hoodFrac = 0.27; }

    /* THE MINIVAN, 1984-2005 (v7.02). Douglas: "we probably don't really have
     * minivans". Correct -- KIND.VAN built one shape in every decade, so the
     * body that genuinely defined two decades of family traffic here simply
     * could not be drawn.
     *
     * Done as an ERA-GATED BODY STYLE inside KIND.VAN rather than as a new
     * AC_KIND, deliberately: a new kind means a kernel constant, which means
     * a symmetric change to aid_kernel.c AND its JS twin or parity breaks.
     * A body style costs nothing and reaches the road immediately.
     *
     * The window is the shape's own life: the one-box people carrier arrives
     * in the mid eighties and is largely displaced by the crossover after the
     * mid two-thousands. Before and after, KIND.VAN stays the tall square
     * panel van it always was. */
    var minivanEra = (d >= 1984 && d <= 2005);
    switch (kind) {
      case 1:  len += 0.5; roofH += 0.10; break;      // wagon
      case 2:  len += 0.4; hgt += 0.22; break;        // pickup
      case 3:                                          // van
        if (minivanEra && ((variant | 0) % 2 === 0)) {
          /* one box: short, rounded, low roof, long sloped screen -- nothing
           * like the panel van it shares a kind with */
          len -= 0.35; roofH += 0.30; hgt += 0.05; hoodFrac -= 0.06;
        } else {
          len += 0.3; roofH += 0.55; hgt += 0.16;      // panel van
        }
        break;
      case 4:  hgt += 0.26; roofH += 0.22; break;     // utility
      case 5:  len += 1.8; hgt += 0.40; roofH += 0.55; break; // truck
      default: break;
    }

    /* apply the variant to the decade's knobs, after the kind modifiers so a
     * long wagon stays a wagon and a tall van stays a van */
    len *= VK.len; wid *= VK.wid; hgt *= VK.hgt;
    roofH *= VK.roof; hoodFrac *= VK.hood;

    var ride = (modern ? 0.24 : 0.28) * VK.ride;
    /* TURBO: denser lattice + full BODY_ERA carves so main lines read curved
     * / angular from the road, not only in a still render. */
    var trafFine = early ? 3.0
                  : (d <= 1979 ? 3.2
                  : (d <= 1989 ? 3.8
                  : (d <= 1999 ? 4.4 : TRAF_FINE)));
    var nxB = aeroEra ? 7 : (d >= 1980 ? 6 : 5);
    var nzB = aeroEra ? 16 : (d >= 1980 ? 14 : 12);
    var archR = modern ? 0.12 : (aeroEra ? 0.11 : (mid ? 0.09 : 0.08));
    var archH = modern ? 0.56 : (aeroEra ? 0.52 : (mid ? 0.42 : 0.38));
    var tailFrom = early ? 0.24 : (aeroEra ? 0.20 : 0.14);
    var tailAmt = early ? 0.34 : (0.12 + E.aero * 0.32 + E.chamfer * 0.14);

    g.add(voxelSlab(T, {
      w: wid, h: hgt, d: len, nx: nxB, ny: aeroEra ? 4 : 3, nz: nzB,
      fine: trafFine,
      mat: body, y: ride + hgt / 2,
      carve: eraCarves(d, [
        taperTail(tailFrom, tailAmt),
        wheelArch(0.19, archR, archH),
        wheelArch(0.81, archR, archH),
        /* extra nose drop on the lower body (bonnet shelf) */
        rakeNose(0.72 + E.wedge * 0.1, 0.18 + E.aero * 0.22 + E.wedge * 0.16)
      ])
    }));

    // cabin: early = long hood / small greenhouse; modern = cabin forward +
    // full decade carves (tumble, aero plan, fastback, crown, chamfer)
    var cabLen = len * (kind === 3 || kind === 5 ? 0.62 : (early ? 0.42 : 0.50));
    var cabZ = len * (hoodFrac - 0.5) + cabLen * 0.5;
    var roofRad = early ? 0.44
                : (d <= 1979 ? 0.18
                : (d <= 1989 ? 0.24
                : (0.30 + E.aero * 0.42 + E.crown * 0.30)));
    var rakeFrom = 0.42 + E.wedge * 0.22;
    var rakeDrop = early ? 0.54
                 : (d <= 1979 ? 0.42
                 : (0.58 + E.wedge * 0.36 + E.aero * 0.28));
    g.add(voxelSlab(T, {
      w: wid * (aeroEra ? 0.90 : 0.88), h: roofH, d: cabLen,
      nx: nxB, ny: aeroEra ? 4 : 3, nz: aeroEra ? 8 : 6, fine: trafFine,
      mat: body, y: ride + hgt + roofH / 2, z: cabZ,
      carve: eraCarves(d, [
        roundRoof(roofRad),
        rakeNose(rakeFrom, rakeDrop)
      ])
    }));
    /* discrete archRoof crown — reads at distance above voxel facets */
    if (d >= 1970 && kind !== 2) {
      g.add(roof(T, wid * (aeroEra ? 0.82 : 0.86), cabLen * 0.92, body,
                 0.045 + E.crown * 0.12 + E.aero * 0.06,
                 0, ride + hgt + roofH + 0.02, cabZ));
    }
    /* glass: draft taper from the 70s; aggressive greenhouse shrink 90s+ */
    if (d >= 1970) {
      var gk = aeroEra ? 0.76 : (d >= 1980 ? 0.84 : 0.92);
      var gz = aeroEra ? 0.84 : (d >= 1980 ? 0.90 : 0.96);
      var gshift = aeroEra ? 0.14 : (d >= 1980 ? 0.07 : 0.02);
      g.add(taper(T, wid * 0.92, roofH * 0.62, cabLen * 0.92, glass,
                  gk, gz, gshift, 0, ride + hgt + roofH * 0.42, cabZ));
    } else {
      g.add(box(T, wid * 0.92, roofH * 0.62, cabLen * 0.92, glass,
                0, ride + hgt + roofH * 0.42, cabZ, 1.4));
    }

    if (early) {
      // tail fins, the single most decade-legible shape on the note
      for (var s = -1; s <= 1; s += 2) {
        var fin = new T.Mesh(global.AidGeo
          ? global.AidGeo.bevelBox(0.10, 0.34, 1.0)
          : new T.BoxGeometry(0.10, 0.34, 1.0), body);
        fin.position.set(s * wid * 0.44, ride + hgt + 0.14, -len * 0.36);
        fin.rotation.x = -0.16;
        g.add(fin);
      }
      g.add(box(T, wid * 0.96, 0.16, 0.16, chrome, 0, ride + 0.32, len / 2));
      g.add(box(T, wid * 0.96, 0.14, 0.14, chrome, 0, ride + 0.30, -len / 2));
    }
    if (kind === 2) {          // pickup bed
      g.add(box(T, wid * 0.98, 0.44, len * 0.42, body,
                0, ride + hgt + 0.10, -len * 0.26));
    }

    wheels(T, g, len * 0.60, wid * 0.86, modern ? 0.36 : 0.34);

    // lamps read at distance and sell the direction of travel
    var lamp = mat(T, 'lamp', 0xf6f0d8);
    var tail = mat(T, 'tail', 0xd02a1e);
    for (var q = -1; q <= 1; q += 2) {
      g.add(box(T, 0.26, 0.16, 0.08, lamp, q * wid * 0.32, ride + hgt * 0.72, len / 2));
      g.add(box(T, 0.28, 0.14, 0.08, tail, q * wid * 0.32, ride + hgt * 0.72, -len / 2));
    }
    /* every vehicle carries lamps now, not just the cameo */
    fitLamps(T, g, { wid: wid, y: ride + hgt * 0.72,
                     front: len / 2, back: -len / 2 });
    g.userData.kind = kind;
    g.userData.bodyEra = d;
    return g;
  }

  /* ---- livery ------------------------------------------------------------
   * The rig is the centrepiece, so its surfaces are raster rather than flat
   * colour: a 1024 px panel per side carrying the district lettering, the
   * era's stripe treatment, and — from the era that used it — the chevron
   * battenburg on the tail. Drawn from code, mipmapped, full anisotropy, so
   * it stays sharp in the chase camera.
   */
  var liveryCache = {};

  function liveryTexture(T, era, rig, which) {
    var key = era.id + '|' + rig.id + '|' + which;
    if (liveryCache[key]) return liveryCache[key];
    var W = 1024, H = 512;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    var paint = '#' + ('000000' + rig.paint.toString(16)).slice(-6);
    var trim = '#' + ('000000' + rig.trim.toString(16)).slice(-6);
    x.fillStyle = paint; x.fillRect(0, 0, W, H);

    // panel seams — what makes a flat texture read as sheet metal
    x.strokeStyle = 'rgba(0,0,0,0.10)'; x.lineWidth = 3;
    for (var s = 1; s < 5; s++) {
      x.beginPath(); x.moveTo(W * s / 5, 0); x.lineTo(W * s / 5, H); x.stroke();
    }
    x.fillStyle = 'rgba(255,255,255,0.07)';
    x.fillRect(0, 0, W, H * 0.30);

    if (which === 'tail' && era.year >= 2008) {
      // chevron battenburg, the modern rear treatment
      x.save(); x.beginPath(); x.rect(0, H * 0.45, W, H * 0.55); x.clip();
      for (var i = -8; i < 20; i++) {
        x.fillStyle = (i % 2) ? '#f2e021' : trim;
        x.beginPath();
        x.moveTo(i * 90, H); x.lineTo(i * 90 + 60, H);
        x.lineTo(i * 90 + 160, H * 0.45); x.lineTo(i * 90 + 100, H * 0.45);
        x.closePath(); x.fill();
      }
      x.restore();
    } else {
      // the era stripe: a single belt line early, a wider band later
      var bh = era.year < 1975 ? H * 0.10 : H * 0.16;
      x.fillStyle = trim;
      x.fillRect(0, H * 0.52, W, bh);
      if (era.year >= 1990) {
        x.fillStyle = 'rgba(255,255,255,0.85)';
        x.fillRect(0, H * 0.52 + bh, W, 8);
      }
    }

    // district lettering
    x.fillStyle = era.year < 1975 ? trim : '#16181a';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    var name = rig.marking;
    var size = 62;
    x.font = 'bold ' + size + 'px "Press Start 2P", monospace';
    while (x.measureText(name).width > W - 120 && size > 14) {
      size -= 3;
      x.font = 'bold ' + size + 'px "Press Start 2P", monospace';
    }
    x.fillText(name, W / 2, H * 0.30);
    var s2 = Math.max(12, size * 0.52);
    x.font = 'bold ' + s2 + 'px "Press Start 2P", monospace';
    x.fillText(rig.district, W / 2, H * 0.30 + size * 0.95);

    // the six-barred cross, from the era it came into use
    if (era.year >= 1977) {
      x.save();
      x.translate(W * 0.87, H * 0.72);
      x.strokeStyle = '#1f52c4'; x.lineWidth = 16; x.lineCap = 'round';
      for (var a = 0; a < 6; a++) {
        var ang = a * Math.PI / 3;
        x.beginPath(); x.moveTo(0, 0);
        x.lineTo(Math.cos(ang) * 54, Math.sin(ang) * 54); x.stroke();
      }
      x.restore();
    }

    var tex = new T.CanvasTexture(c);
    tex.anisotropy = 16;
    tex.minFilter = T.LinearMipmapLinearFilter;
    liveryCache[key] = tex;
    return tex;
  }

  /* The voxel shell.
   *
   * Douglas asked for the entity models to get finer "by a further factor of
   * 32:1". Thirty-two times the voxel COUNT is about 3.2x on each axis, which
   * is what the FINE multiplier below does. But raw density on its own only
   * buys smaller cubes — what it actually unlocks is SHAPE. At 5 voxels across
   * a body you cannot round a nose or slope a windscreen; at 16 you can. So
   * every slab now takes a `carve` predicate, and the shapes below use it to
   * cut the roof radius, rake the screen, taper the tail and hollow the wheel
   * arches. That is where the fidelity is actually visible.
   *
   * The shell stays hollow — interior voxels are never emitted — and the whole
   * slab is one InstancedMesh, so a four-thousand-voxel ambulance is still a
   * single draw call. */
  /* Douglas, v1.88: "further increase their detail fineness by a factor of 4."
   *
   * The shell is hollow, so cell count -- and cost -- scales with the SURFACE
   * area of the lattice, which is fine^2 rather than fine^3. Doubling each
   * axis is therefore precisely four times the detail, and it is affordable
   * because the whole slab is still one InstancedMesh and one draw call.
   *
   * 3.2 -> 6.4 takes the rig's shell from about 2,300 cells to about 9,100.
   * At that density the carves stop being facets and start being surfaces:
   * the roof radius, the raked screen and the wheel arches all read as curves.
   */
  var FINE = 8.0;
  /* Default traffic lattice scale (era function below may step this down for
   * early decades). Harness reads this as `var TRAF_FINE = N`. */
  var TRAF_FINE = 4.8;

  function voxelSlab(T, opts) {
    var g = new T.Group();
    var nx = Math.max(2, Math.round(opts.nx * (opts.fine || FINE)));
    var ny = Math.max(2, Math.round(opts.ny * (opts.fine || FINE)));
    var nz = Math.max(2, Math.round(opts.nz * (opts.fine || FINE)));
    var sx = opts.w / nx, sy = opts.h / ny, sz = opts.d / nz;
    /* DELIBERATELY a plain box, and this is a load-bearing decision.
     *
     * Every discrete PANEL in this file is bevelled now, but a voxel cell must
     * not be. A shell at FINE 6.4 is around nine thousand cells; a bevelled
     * box is roughly two hundred triangles against a box's twelve, so
     * bevelling the cells would put a hundred-odd thousand triangles into a
     * single ambulance and about half a million into the traffic. The cells
     * are centimetres across at this density — the chamfer would be smaller
     * than a pixel and cost sixteen times the geometry to not be seen.
     *
     * The curvature the player actually sees comes from the CARVE at high
     * density, not from rounding the individual cubes. */
    var geo = new T.BoxGeometry(sx * 1.03, sy * 1.03, sz * 1.03);
    // upper bound: the shell of the lattice
    var cap = 2 * (nx * ny + nx * nz + ny * nz);
    var mesh = new T.InstancedMesh(geo, opts.mat, cap);
    var dummy = new T.Object3D();
    var carve = opts.carve;
    var n = 0;
    for (var i = 0; i < nx; i++) {
      var u = nx > 1 ? i / (nx - 1) : 0.5;
      for (var j = 0; j < ny; j++) {
        var v = ny > 1 ? j / (ny - 1) : 0.5;
        for (var k = 0; k < nz; k++) {
          var w = nz > 1 ? k / (nz - 1) : 0.5;
          if (carve && carve(u, v, w)) continue;
          /* Shell test must respect the carve: a voxel whose neighbour was
           * carved away is now a surface voxel and has to be drawn, or the
           * carved shapes come out hollow and you see straight through the
           * bodywork. */
          var surface =
            i === 0 || i === nx - 1 || j === 0 || j === ny - 1 ||
            k === 0 || k === nz - 1;
          if (!surface && carve) {
            var du = 1 / (nx - 1 || 1), dv = 1 / (ny - 1 || 1), dw = 1 / (nz - 1 || 1);
            surface = carve(u - du, v, w) || carve(u + du, v, w) ||
                      carve(u, v - dv, w) || carve(u, v + dv, w) ||
                      carve(u, v, w - dw) || carve(u, v, w + dw);
          }
          if (!surface) continue;
          if (n >= cap) break;
          dummy.position.set((i - (nx - 1) / 2) * sx,
                             (j - (ny - 1) / 2) * sy,
                             (k - (nz - 1) / 2) * sz);
          dummy.updateMatrix();
          mesh.setMatrixAt(n++, dummy.matrix);
        }
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    g.add(mesh);
    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    g.userData.voxels = n;
    return g;
  }

  /* Carve helpers. u = across (0 left, 1 right), v = up, w = along (0 tail,
   * 1 nose). Written as small readable predicates so the body shapes below
   * read as descriptions rather than as arithmetic. */
  function roundRoof(radius) {
    return function (u, v, w) {
      if (v < 1 - radius) return false;
      var dv = (v - (1 - radius)) / radius;
      var du = Math.abs(u - 0.5) * 2;
      return du * du + dv * dv > 1;
    };
  }

  function rakeNose(from, drop) {
    // slopes the front down: bonnet and windscreen rake
    return function (u, v, w) {
      if (w < from) return false;
      var t = (w - from) / (1 - from);
      return v > 1 - t * drop ? false : (v < t * drop * 0.35);
    };
  }

  function taperTail(from, amount) {
    return function (u, v, w) {
      if (w > from) return false;
      var t = (from - w) / (from || 1);
      return Math.abs(u - 0.5) * 2 > 1 - t * amount;
    };
  }

  function wheelArch(centreW, radius, height) {
    return function (u, v, w) {
      if (v > height) return false;
      var dw = (w - centreW) / radius;
      var dv = v / height;
      return dw * dw + dv * dv < 1;
    };
  }

  function anyOf(list) {
    return function (u, v, w) {
      for (var i = 0; i < list.length; i++) if (list[i](u, v, w)) return true;
      return false;
    };
  }

  /* ==========================================================================
   * ERA BODY LANGUAGE — how curved a car is, and in which direction
   * ==========================================================================
   *
   * Douglas: "fully create curved geometries for the cars as they get more
   * modern depending on decade-era selection, mixed with angled non-blocky
   * geometries as well."
   *
   * Both halves of that are right and the second half is the interesting one,
   * because CURVATURE IS NOT MONOTONIC WITH TIME. A car does not get smoothly
   * rounder from 1955 to 2025; it goes round, then flat, then sharp, then very
   * round, then round-with-creases. Drawing a straight ramp from blocky to
   * curvy would get the 1970s and the 1980s exactly backwards -- and those two
   * decades are the most instantly datable cars on the road.
   *
   * What actually happened, decade by decade, and what each one needs:
   *
   *   1950s  PONTOON. Separate bulged fenders, a high crowned roof, strong
   *          tumblehome (the sides fall inward toward the roof), and fins.
   *          Curved, but in big soft lumps rather than as one surface.
   *   1960s  COKE BOTTLE. Flatter overall, but with a pinched waist and a hip
   *          flare over the rear wheels. The crown comes down.
   *   1970s  SLAB. The LEAST curved decade there has ever been: flat sides, a
   *          hard shoulder, square corners, a flat deck. Nearly a brick, and
   *          drawing it curved is the commonest way to get a period car wrong.
   *   1980s  WEDGE. Angular but NOT flat -- a rising beltline, a dropped nose,
   *          and chamfered vertical corners. This is Douglas's "angled
   *          non-blocky" exactly: sharp, and not a box.
   *   1990s  AERO. Peak curvature. Everything radiused, the plan view oval,
   *          the corners gone entirely. The jellybean.
   *   2000s  CURVED AND CREASED. The aero surfaces stay but a hard character
   *          line is pressed down the flank.
   *   2010s+ COMPLEX. Big radii AND sharp chamfers on the same body: a strong
   *          shoulder crease, a fast falling roofline, large wheel arches, a
   *          tapered greenhouse. Curved and angular at once.
   *
   * So each decade gets a LANGUAGE -- a set of strengths, not a single knob --
   * and the carves below are written to be combined.
   */
  /* TURBO curve language — main lines must read at traffic distance.
   * 1970 is still the slabbiest decade, not a brick; 1980 is hard angles;
   * 1990–2020 are unapologetically jellybean / creased aero. */
  var BODY_ERA = {
    1950: { fender: 0.50, crown: 0.42, tumble: 0.38, coke: 0.00, wedge: 0.00,
            chamfer: 0.00, aero: 0.18, crease: 0.00, fast: 0.14, fins: 1 },
    1960: { fender: 0.24, crown: 0.34, tumble: 0.34, coke: 0.38, wedge: 0.00,
            chamfer: 0.00, aero: 0.16, crease: 0.00, fast: 0.18, fins: 0 },
    1970: { fender: 0.00, crown: 0.12, tumble: 0.14, coke: 0.16, wedge: 0.10,
            chamfer: 0.14, aero: 0.08, crease: 0.10, fast: 0.12, fins: 0 },
    1980: { fender: 0.00, crown: 0.14, tumble: 0.22, coke: 0.00, wedge: 0.42,
            chamfer: 0.38, aero: 0.16, crease: 0.18, fast: 0.30, fins: 0 },
    1990: { fender: 0.00, crown: 0.40, tumble: 0.46, coke: 0.00, wedge: 0.12,
            chamfer: 0.10, aero: 0.58, crease: 0.00, fast: 0.48, fins: 0 },
    2000: { fender: 0.00, crown: 0.38, tumble: 0.44, coke: 0.00, wedge: 0.14,
            chamfer: 0.18, aero: 0.54, crease: 0.34, fast: 0.52, fins: 0 },
    2010: { fender: 0.00, crown: 0.36, tumble: 0.44, coke: 0.00, wedge: 0.16,
            chamfer: 0.32, aero: 0.52, crease: 0.40, fast: 0.58, fins: 0 },
    2020: { fender: 0.00, crown: 0.36, tumble: 0.46, coke: 0.00, wedge: 0.16,
            chamfer: 0.34, aero: 0.56, crease: 0.44, fast: 0.62, fins: 0 }
  };

  function bodyEra(decade) {
    var d = Math.max(1950, Math.min(2020, Math.round(decade / 10) * 10));
    return BODY_ERA[d] || BODY_ERA[1990];
  }

  /* ---- the carves ---------------------------------------------------------
   * u = across (0 left, 1 right), v = up (0 sill, 1 roof), w = along
   * (0 tail, 1 nose). Each returns true for a cell to be REMOVED.
   */

  /* TUMBLEHOME. The sides fall inward as they rise -- the single most
   * universal curve on a car body and the thing whose absence makes a model
   * read as a crate. Cubic fall so the upper third really tucks in. */
  function tumblehome(amount) {
    if (amount <= 0) return null;
    var a = Math.min(0.62, amount * 1.08);
    return function (u, v) {
      var half = Math.abs(u - 0.5) * 2;
      return half > 1 - a * v * v * (0.55 + 0.45 * v);
    };
  }

  /* CROWN. The roof and deck rise across their span. A pressed roof crowns
   * 30-60 mm and catching that is most of what separates a car from a crate. */
  function crownTop(amount) {
    if (amount <= 0) return null;
    return function (u, v) {
      var half = Math.abs(u - 0.5) * 2;
      return v > 1 - amount * half * half;
    };
  }

  /* COKE BOTTLE. A pinched waist with a hip flare over the rear wheels --
   * the 1960s silhouette, and completely gone by 1980. */
  function cokeBottle(amount) {
    if (amount <= 0) return null;
    return function (u, v, w) {
      var half = Math.abs(u - 0.5) * 2;
      /* narrowest at the door, widest over the rear arch */
      var waist = Math.sin((w - 0.10) * 3.14159 * 1.6);
      return half > 1 - amount * 0.5 * (1 + waist);
    };
  }

  /* WEDGE. The beltline rises toward the tail and the nose drops. This is the
   * 1980s, and it is angular rather than curved -- a straight cut, not an
   * arc, which is exactly the "angled non-blocky" Douglas asked for. */
  function wedgeLine(amount) {
    if (amount <= 0) return null;
    return function (u, v, w) {
      return v > 1 - amount * w;
    };
  }

  /* CHAMFER. A flat 45-degree cut across each vertical corner. Sharp, planar,
   * and the other half of "angled non-blocky": it removes the box without
   * rounding anything. */
  function chamferCorners(amount) {
    if (amount <= 0) return null;
    return function (u, v, w) {
      var du = Math.abs(u - 0.5) * 2;
      var dw = Math.abs(w - 0.5) * 2;
      return (du + dw) > 2 - amount;
    };
  }

  /* AERO. The plan view goes oval: both ends drawn in on a radius rather than
   * cut off square. The 1990s jellybean, and it is a true curve.
   * Amount is amplified slightly so mid-tier values still read on the road. */
  function aeroPlan(amount) {
    if (amount <= 0) return null;
    var a = Math.min(0.72, amount * 1.12);
    return function (u, v, w) {
      var du = Math.abs(u - 0.5) * 2;
      /* how far into each end the rounding reaches */
      var endT = Math.max(0, Math.max(w - (1 - a), a - w)) / a;
      if (endT <= 0) return false;
      /* superellipse-ish (n~2.4): fuller mid-body, rounder corners than pure circle */
      var n = 2.35;
      return Math.pow(du, n) + Math.pow(endT, n) > 1;
    };
  }

  /* THE CHARACTER LINE. A hard crease pressed along the flank at door-handle
   * height. One cell deep -- it is a highlight, not a groove -- and it is what
   * makes a 2000s body read as modern rather than as a 1990s one. */
  function shoulderCrease(amount, height) {
    if (amount <= 0) return null;
    var h = height === undefined ? 0.62 : height;
    return function (u, v) {
      var half = Math.abs(u - 0.5) * 2;
      if (half < 0.86) return false;
      return Math.abs(v - h) < amount * 0.16;
    };
  }

  /* FASTBACK. The roofline falls away toward the tail. Starts earlier and
   * deeper so modern profiles read from a chase cam, not only in profile. */
  function fastback(amount) {
    if (amount <= 0) return null;
    var a = Math.min(0.78, amount * 1.15);
    return function (u, v, w) {
      if (w > 0.62) return false;
      var t = (0.62 - w) / 0.62;
      return v > 1 - a * t * t;
    };
  }

  /* SEPARATE FENDERS. The 1950s pontoon: the body is drawn IN between the
   * arches so the wings stand proud of it. Removes the waist above the sills
   * between the wheels, which is what leaves a fender either end. */
  function pontoonWaist(amount) {
    if (amount <= 0) return null;
    return function (u, v, w) {
      if (v > 0.46 || v < 0.10) return false;
      if (w > 0.30 && w < 0.70) {
        return Math.abs(u - 0.5) * 2 > 1 - amount * 0.30;
      }
      return false;
    };
  }

  /** Every carve a decade asks for, as one predicate. */
  function eraCarves(decade, extra) {
    var E = bodyEra(decade);
    var list = [];
    function add(fn) { if (fn) list.push(fn); }
    add(tumblehome(E.tumble));
    add(crownTop(E.crown));
    add(cokeBottle(E.coke));
    add(wedgeLine(E.wedge));
    add(chamferCorners(E.chamfer));
    add(aeroPlan(E.aero));
    add(shoulderCrease(E.crease));
    add(pontoonWaist(E.fender));
    /* fast was in BODY_ERA forever but never applied — modern rooflines
     * were staying square because of that miss */
    add(fastback(E.fast));
    if (extra) for (var i = 0; i < extra.length; i++) add(extra[i]);
    return anyOf(list);
  }

  function buildAmbulance(T, era, rigIndex) {
    var g = new T.Group();
    var rig = (era.rigs && era.rigs[rigIndex | 0]) || era.rig;
    var paint = mat(T, 'amb', rig.paint);
    var trim = mat(T, 'trim', rig.trim);
    var glass = mat(T, 'glass', 0x2a3840, { transparent: true, opacity: 0.7 });
    var chrome = mat(T, 'chrome', 0xc8ccd0);

    // the raster panel that carries the district markings
    var side = new T.MeshLambertMaterial({
      map: liveryTexture(T, era, rig, 'side'), flatShading: true
    });
    var tail = new T.MeshLambertMaterial({
      map: liveryTexture(T, era, rig, 'tail'), flatShading: true
    });

    function panelSides(L, W, H, y, z) {
      for (var s = -1; s <= 1; s += 2) {
        var p = new T.Mesh(new T.PlaneGeometry(L, H), side);
        p.position.set(s * (W / 2 + 0.012), y, z);
        p.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        if (s < 0) p.rotation.y = -Math.PI / 2;
        g.add(p);
      }
      var back = new T.Mesh(new T.PlaneGeometry(W, H), tail);
      back.position.set(0, y, z - L / 2 - 0.012);
      back.rotation.y = Math.PI;
      g.add(back);
    }

    /* Hero rig: full BODY_ERA + turbo fine + archRoof crowns. Type I cargo
     * module stays a working box; the cab gets decade curves. */
    var dec = (era && era.decade) || 1990;
    var Eamb = bodyEra(dec);
    var ambFine = dec >= 2000 ? 5.0 : (dec >= 1990 ? 4.6 : (dec >= 1980 ? 4.0 : 3.4));
    if (rig.body === 'sedan') {
      // the professional car: long, low, one continuous body, high roof aft
      var L = 6.3, W = 2.05;
      g.add(voxelSlab(T, {
        w: W, h: 0.82, d: L, nx: 7, ny: 4, nz: 16, fine: ambFine,
        mat: paint, y: 0.66,
        carve: eraCarves(dec, [
          taperTail(0.24, 0.34 + Eamb.aero * 0.18),
          wheelArch(0.20, 0.10, 0.48),
          wheelArch(0.80, 0.10, 0.48),
          rakeNose(0.78, 0.22 + Eamb.aero * 0.18)
        ])
      }));
      g.add(voxelSlab(T, {
        w: W * 0.92, h: 0.94, d: L * 0.52, nx: 7, ny: 4, nz: 9, fine: ambFine,
        mat: paint, y: 1.52, z: -0.55,
        carve: eraCarves(dec, [
          roundRoof(0.28 + Eamb.crown + Eamb.aero * 0.28),
          rakeNose(0.55, 0.55 + Eamb.wedge * 0.30)
        ])
      }));
      g.add(roof(T, W * 0.84, L * 0.48, paint,
                 0.055 + Eamb.crown * 0.14 + Eamb.aero * 0.06,
                 0, 1.52 + 0.52, -0.55));
      g.add(taper(T, W * 0.96, 0.55, L * 0.24, glass,
                  0.88, 0.92, 0.06, 0, 1.40, 1.35));
      for (var s = -1; s <= 1; s += 2) {
        g.add(box(T, 0.06, 0.44, L * 0.44, glass, s * W * 0.48, 1.62, -0.55, 1.6));
      }
      g.add(box(T, W * 0.98, 0.18, 0.18, chrome, 0, 0.42, L / 2, 1.5));
      panelSides(L * 0.50, W, 0.70, 1.50, -0.55);
      wheels(T, g, L * 0.58, W * 0.86, 0.38);
    } else if (rig.body === 'van') {
      var L2 = 5.7, W2 = 2.10;
      g.add(voxelSlab(T, {
        w: W2, h: 1.92, d: L2, nx: 6, ny: 7, nz: 14, fine: ambFine * 0.9,
        mat: paint, y: 1.10,
        carve: eraCarves(dec, [
          roundRoof(0.20 + Eamb.crown * 0.6),
          rakeNose(0.74, 0.60 + Eamb.wedge * 0.25),
          wheelArch(0.18, 0.085, 0.28),
          wheelArch(0.82, 0.085, 0.28)
        ])
      }));
      g.add(roof(T, W2 * 0.88, L2 * 0.58, paint,
                 0.05 + Eamb.crown * 0.10, 0, 1.10 + 1.00, -0.4));
      g.add(taper(T, W2 * 0.96, 0.62, 1.5, glass,
                  0.90, 0.94, 0.05, 0, 1.62, L2 * 0.34));
      panelSides(L2 * 0.60, W2, 1.10, 1.14, -0.7);
      wheels(T, g, L2 * 0.56, W2 * 0.84, 0.38);
    } else {
      // Type I: a chassis cab with a square module bolted on the back
      var L3 = 7.0, W3 = 2.35;
      g.add(voxelSlab(T, {
        w: W3 * 0.88, h: 1.42, d: 2.3, nx: 6, ny: 5, nz: 7, fine: ambFine * 0.9,
        mat: paint, y: 1.00, z: L3 * 0.30,
        carve: eraCarves(dec, [
          roundRoof(0.18 + Eamb.crown * 0.5 + Eamb.aero * 0.2),
          rakeNose(0.62, 0.50 + Eamb.wedge * 0.30 + Eamb.aero * 0.20),
          wheelArch(0.30, 0.18, 0.34)
        ])
      }));
      g.add(roof(T, W3 * 0.76, 2.05, paint,
                 0.04 + Eamb.crown * 0.09 + Eamb.aero * 0.04,
                 0, 1.00 + 0.76, L3 * 0.30));
      g.add(taper(T, W3 * 0.84, 0.66, 1.5, glass,
                  0.88, 0.92, 0.08, 0, 1.62, L3 * 0.34));
      // module stays a working box — soft top only
      g.add(voxelSlab(T, {
        w: W3, h: 2.06, d: 4.1, nx: 6, ny: 6, nz: 11, fine: 3.0,
        mat: paint, y: 1.35, z: -L3 * 0.18,
        carve: anyOf([roundRoof(0.12 + (dec >= 2000 ? 0.08 : 0.04)),
                      chamferCorners(0.10 + Eamb.chamfer * 0.2)])
      }));
      panelSides(4.0, W3, 1.85, 1.35, -L3 * 0.18);
      wheels(T, g, L3 * 0.56, W3 * 0.82, 0.44);
    }

    // beacon: gumball, bar, or LED, by era
    var beaconY = rig.body === 'sedan' ? 2.02 : (rig.body === 'van' ? 2.12 : 2.44);
    if (rig.beacon === 'gumball_red') {
      var dome = new T.Mesh(new T.SphereGeometry(0.22, 18, 12),
                            mat(T, 'beacon', 0xe02a1e,
                                { emissive: 0x400603 }));
      dome.position.set(0, beaconY, rig.body === 'sedan' ? 0.4 : 0.9);
      g.add(dome);
      g.userData.beacon = dome;
    } else {
      var w = rig.beacon === 'led_bar' ? 1.85 : 1.55;
      var bar = box(T, w, 0.18, 0.34,
                    mat(T, 'beacon', 0xe02a1e, { emissive: 0x400603 }),
                    0, beaconY, rig.body === 'box' ? 0.9 : 0.5);
      g.add(bar);
      g.userData.beacon = bar;
      if (rig.beacon === 'led_bar') {
        var blue = box(T, w * 0.42, 0.19, 0.35,
                       mat(T, 'beacon_b', 0x2a4ae0, { emissive: 0x050b40 }),
                       -w * 0.24, beaconY, rig.body === 'box' ? 0.9 : 0.5);
        g.add(blue);
        g.userData.beaconB = blue;
      }
    }
    g.userData.era = era.id;
    return g;
  }

    /* ---- LAMPS ON ------------------------------------------------------------
   *
   * One switch for every vehicle that carries lights, so the renderer never
   * has to know which model it is holding. `level` is 0 in full dark and 1 in
   * full daylight; `fog` 0..1 raises the glow because a lamp in fog is a halo
   * rather than a point, which is the single most recognisable thing about
   * driving in it. */
  function setLights(vehicle, level, wx) {
    var L = vehicle && vehicle.userData && vehicle.userData.lights;
    if (!L) return false;
    /* THE LAMP MODEL LIVES IN ONE PLACE. AidDaylight.lamps() decides what is
     * lit and how far a beam carries, because that decision depends on the
     * weather as much as the hour -- a vehicle in fog runs its lights at
     * noon, and its BEAM is visible precisely because the fog is there to
     * scatter it. Passing the whole weather report rather than a fog scalar
     * is what lets rain and snow count too. */
    var D = global.AidDaylight;
    var lp = D ? D.lamps(level, wx)
               : { on: level < 0.7, lamp: 0.8, beam: 0.2, high: false };
    for (var i = 0; i < L.length; i++) {
      var isBeam = !!(L[i].geometry && L[i].geometry.type === 'ConeGeometry');
      if (isBeam) {
        L[i].material.opacity = lp.beam * (lp.high ? 1.35 : 1.0) * 0.34;
        /* main beam reaches further as well as being brighter, and it is
         * suppressed in fog -- which AidDaylight already decided */
        L[i].scale.z = lp.high ? 0.60 : 0.42;
      } else {
        L[i].material.opacity = lp.lamp;
      }
    }
    return lp.on;
  }

  global.AidCars = {
    build: build, buildAmbulance: buildAmbulance,
    setLights: setLights, fitLamps: fitLamps, DASHER: DASHER,
    buildPolice: buildPolice, buildFireEngine: buildFireEngine,
    lightBar: lightBar, flashBar: flashBar, buildDasher: buildDasher,
    dasherHere: dasherHere,
    utilityPickupHere: utilityPickupHere,
    utilityPickupRateAt: utilityPickupRateAt,
    UTILPU: UTILPU,
    buildUtilityPickup: buildUtilityPickup,
    KIND: KIND, BODY_ERA: BODY_ERA, bodyEra: bodyEra,
    EXOTIC_FORMS: EXOTIC_FORMS, exoticFormsFor: exoticFormsFor,
    buildExotic: buildExotic, buildHeavy: buildHeavy,
    buildJeep: buildJeep, buildMotorcycle: buildMotorcycle,
    buildHazmat: buildHazmat, buildTowTruck: buildTowTruck,
    buildCementMixer: buildCementMixer
  };
})(window);
