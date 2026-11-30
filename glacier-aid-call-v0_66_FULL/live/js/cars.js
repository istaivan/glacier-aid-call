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
    }
    return CACHE[k];
  }

  function box(T, w, h, d, m, x, y, z) {
    var b = new T.Mesh(new T.BoxGeometry(w, h, d), m);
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
    var geo = new T.CylinderGeometry(r, r, 0.26, 10);
    for (var i = 0; i < 4; i++) {
      var w = new T.Mesh(geo, m);
      w.rotation.z = Math.PI / 2;
      w.position.set((i % 2 ? 1 : -1) * track / 2, r,
                     (i < 2 ? 1 : -1) * wheelbase / 2);
      g.add(w);
    }
  }

  /* ---- traffic bodies ---------------------------------------------------- */
  function build(T, kind, era) {
    var g = new T.Group();
    var d = era.decade;
    var paint = paintFor(era, kind);
    var body = mat(T, 'body', paint);
    var glass = mat(T, 'glass', 0x2a3840, { transparent: true, opacity: 0.72 });
    var chrome = mat(T, 'chrome', 0xc8ccd0);

    // decade proportion knobs
    var early = d <= 1960, mid = d >= 1970 && d <= 1989, modern = d >= 2000;
    var len, wid, hgt, roofH, hoodFrac;
    if (early)      { len = 5.5; wid = 2.02; hgt = 0.72; roofH = 0.58; hoodFrac = 0.34; }
    else if (mid)   { len = 5.2; wid = 1.95; hgt = 0.76; roofH = 0.62; hoodFrac = 0.30; }
    else if (modern){ len = 4.7; wid = 1.86; hgt = 0.80; roofH = 0.72; hoodFrac = 0.24; }
    else            { len = 4.9; wid = 1.90; hgt = 0.78; roofH = 0.66; hoodFrac = 0.27; }

    switch (kind) {
      case 1:  len += 0.5; roofH += 0.10; break;      // wagon
      case 2:  len += 0.4; hgt += 0.22; break;        // pickup
      case 3:  len += 0.3; roofH += 0.55; hgt += 0.16; break; // van
      case 4:  hgt += 0.26; roofH += 0.22; break;     // utility
      case 5:  len += 1.8; hgt += 0.40; roofH += 0.55; break; // truck
      default: break;
    }

    var ride = modern ? 0.24 : 0.28;
    g.add(box(T, wid, hgt, len, body, 0, ride + hgt / 2, 0));

    // cabin: early cars carry a long hood and a small greenhouse; modern ones
    // push the cabin forward and stand it up
    var cabLen = len * (kind === 3 || kind === 5 ? 0.62 : (early ? 0.42 : 0.50));
    var cabZ = len * (hoodFrac - 0.5) + cabLen * 0.5;
    g.add(box(T, wid * 0.90, roofH, cabLen, body,
              0, ride + hgt + roofH / 2, cabZ));
    g.add(box(T, wid * 0.92, roofH * 0.62, cabLen * 0.92, glass,
              0, ride + hgt + roofH * 0.42, cabZ));

    if (early) {
      // tail fins, the single most decade-legible shape on the note
      for (var s = -1; s <= 1; s += 2) {
        var fin = new T.Mesh(new T.BoxGeometry(0.10, 0.34, 1.0), body);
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
    g.userData.kind = kind;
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

  /* A coarse voxel shell: the body is assembled from a lattice of small boxes
   * rather than a few big slabs, so the silhouette has real corner steps and
   * reads as voxel work at any distance, while the side panels carry the
   * high-resolution raster livery. */
  function voxelSlab(T, opts) {
    var g = new T.Group();
    var nx = opts.nx, ny = opts.ny, nz = opts.nz;
    var sx = opts.w / nx, sy = opts.h / ny, sz = opts.d / nz;
    var geo = new T.BoxGeometry(sx * 1.02, sy * 1.02, sz * 1.02);
    var mesh = new T.InstancedMesh(geo, opts.mat, nx * ny * nz);
    var dummy = new T.Object3D();
    var n = 0;
    for (var i = 0; i < nx; i++) {
      for (var j = 0; j < ny; j++) {
        for (var k = 0; k < nz; k++) {
          // hollow: only the shell, which is what you can see anyway
          var edge = (i === 0 || i === nx - 1 || j === 0 || j === ny - 1 ||
                      k === 0 || k === nz - 1);
          if (!edge) continue;
          if (opts.carve && opts.carve(i / (nx - 1 || 1), j / (ny - 1 || 1),
                                       k / (nz - 1 || 1))) continue;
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
    g.add(mesh);
    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    return g;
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

    if (rig.body === 'sedan') {
      // the professional car: long, low, one continuous body, high roof aft
      var L = 6.3, W = 2.05;
      g.add(voxelSlab(T, { w: W, h: 0.82, d: L, nx: 5, ny: 3, nz: 14,
                           mat: paint, y: 0.66 }));
      g.add(voxelSlab(T, { w: W * 0.94, h: 0.94, d: L * 0.52,
                           nx: 5, ny: 3, nz: 7, mat: paint, y: 1.52, z: -0.55 }));
      g.add(box(T, W * 0.96, 0.55, L * 0.24, glass, 0, 1.40, 1.35));
      for (var s = -1; s <= 1; s += 2) {
        g.add(box(T, 0.06, 0.44, L * 0.44, glass, s * W * 0.48, 1.62, -0.55));
      }
      g.add(box(T, W * 0.98, 0.18, 0.18, chrome, 0, 0.42, L / 2));
      panelSides(L * 0.50, W, 0.70, 1.50, -0.55);
      wheels(T, g, L * 0.58, W * 0.86, 0.38);
    } else if (rig.body === 'van') {
      var L2 = 5.7, W2 = 2.10;
      g.add(voxelSlab(T, { w: W2, h: 1.92, d: L2, nx: 5, ny: 6, nz: 13,
                           mat: paint, y: 1.10 }));
      g.add(box(T, W2 * 0.96, 0.62, 1.5, glass, 0, 1.62, L2 * 0.34));
      panelSides(L2 * 0.60, W2, 1.10, 1.14, -0.7);
      wheels(T, g, L2 * 0.56, W2 * 0.84, 0.38);
    } else {
      // Type I: a chassis cab with a square module bolted on the back
      var L3 = 7.0, W3 = 2.35;
      g.add(voxelSlab(T, { w: W3 * 0.88, h: 1.42, d: 2.3,
                           nx: 5, ny: 4, nz: 6, mat: paint, y: 1.00,
                           z: L3 * 0.30 }));
      g.add(box(T, W3 * 0.84, 0.66, 1.5, glass, 0, 1.62, L3 * 0.34));
      g.add(voxelSlab(T, { w: W3, h: 2.06, d: 4.1, nx: 6, ny: 6, nz: 10,
                           mat: paint, y: 1.35, z: -L3 * 0.18 }));
      panelSides(4.0, W3, 1.85, 1.35, -L3 * 0.18);
      wheels(T, g, L3 * 0.56, W3 * 0.82, 0.44);
    }

    // beacon: gumball, bar, or LED, by era
    var beaconY = rig.body === 'sedan' ? 2.02 : (rig.body === 'van' ? 2.12 : 2.44);
    if (rig.beacon === 'gumball_red') {
      var dome = new T.Mesh(new T.SphereGeometry(0.22, 10, 8),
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

  global.AidCars = { build: build, buildAmbulance: buildAmbulance };
})(window);
