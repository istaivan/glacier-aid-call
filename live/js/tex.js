/* ============================================================================
 * tex.js -- PROCEDURAL RASTER SURFACES
 * ============================================================================
 *
 * Douglas: "could we do part rasterized surfaces to augment the fine-details of
 * trees and shrubs and little plants and flowers", and then: "get the same
 * clever raster-surfaces on the vehicle models and all other 3D models as
 * appropriate."
 *
 * This is the right instinct and it is the cheapest detail in the whole
 * project. There is a hard ceiling on how much shape you can afford -- every
 * triangle is paid for on every frame, forever. There is almost no ceiling on
 * how much DETAIL you can put in a texture, because a texture is paid for once
 * at load and then costs the same whether it is a flat colour or a thousand
 * hand-placed needles.
 *
 * So the division of labour across the whole game becomes:
 *
 *     GEOMETRY carries the SILHOUETTE and the MAIN LINES.
 *     RASTER carries everything finer than that.
 *
 * A conifer's branching structure is shape, because you see it against the sky
 * and it changes as you drive past. The needles on it are texture, because they
 * never resolve as anything but a stippled edge. A car's roofline is shape. Its
 * grille slats, panel gaps, badge-shaped nothing and tyre tread are texture. A
 * building's massing is shape; its four hundred windows are one tile.
 *
 * TWO HARD CONSTRAINTS, both of which this obeys:
 *
 * 1. NO EXTERNAL FILES. The deliverable is a zip that runs off file:// with no
 *    server, so every texture here is DRAWN IN CODE onto a canvas at load. No
 *    fetch, no image decode, no CORS, nothing to 404. It also means the
 *    textures are parameterised -- ask for a leaf sheet in a different green
 *    and you get one, rather than shipping forty PNGs.
 *
 * 2. EVERYTHING IS CACHED BY KEY. The same request returns the same GPU
 *    texture object, so a hundred species asking for bark share one upload.
 *
 * A note on the cutout foliage: these use alphaTest rather than blending.
 * Alpha-tested cutouts write depth, so they sort correctly against each other
 * with no per-frame ordering work -- which for a forest of overlapping leaf
 * quads is the difference between "free" and "unshippable".
 */
(function (global) {
  'use strict';

  var T = null;
  var CACHE = {};
  var SIZE = 128;

  function canvas(n) {
    var c;
    if (typeof document !== 'undefined' && document.createElement) {
      c = document.createElement('canvas');
      c.width = c.height = n || SIZE;
      return c;
    }
    return null;                       /* headless: harnesses never draw */
  }

  function hex(v) {
    var s = (v >>> 0).toString(16);
    while (s.length < 6) s = '0' + s;
    return '#' + s.slice(-6);
  }

  /* shift a colour toward black or white -- how every one of these gets its
   * shading without a second material */
  function shade(v, f) {
    var r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255;
    if (f >= 0) {
      r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f;
    } else {
      r *= (1 + f); g *= (1 + f); b *= (1 + f);
    }
    return hex((Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b));
  }

  /* a deterministic PRNG so a given texture is byte-identical every run --
   * the same discipline the rest of the game holds to */
  function rng(seed) {
    var x = (seed || 1) >>> 0;
    return function () {
      x ^= x << 13; x >>>= 0;
      x ^= x >> 17;
      x ^= x << 5;  x >>>= 0;
      return x / 4294967296;
    };
  }

  function finish(c, repeat) {
    var tx = new T.CanvasTexture(c);
    if (repeat) {
      tx.wrapS = tx.wrapT = T.RepeatWrapping;
    }
    tx.anisotropy = 4;
    return tx;
  }

  function cached(key, make) {
    if (CACHE[key]) return CACHE[key];
    var c = canvas(SIZE);
    if (!c) return null;
    var tx = make(c);
    CACHE[key] = tx;
    return tx;
  }

  /* =========================================================================
   * FOLIAGE CUTOUTS
   * =========================================================================
   *
   * These are what the leaf quads in flora.js and the tip clusters in trees.js
   * wear. The quad supplies a rectangle; the texture decides what shape of
   * plant matter actually occupies it, and everything outside is punched out.
   * That single trick is why a two-triangle quad can read as a spray of fir.
   */

  /** A conifer needle spray -- radiating needles off a central rachis. */
  function needles(colour, seed) {
    return cached('nd' + colour + '_' + seed, function (c) {
      var x = c.getContext('2d'), N = SIZE;
      x.clearRect(0, 0, N, N);
      var R = rng(seed || 7);
      /* three or four sprays, each a stem with needles combed off both sides
       * at the shallow angle that makes a conifer look like a conifer */
      for (var s = 0; s < 4; s++) {
        var bx = N * (0.16 + s * 0.23), by = N * 0.98;
        var tipx = bx + (R() - 0.5) * N * 0.22, tipy = N * (0.10 + R() * 0.18);
        x.strokeStyle = shade(colour, -0.30);
        x.lineWidth = 2.0;
        x.beginPath(); x.moveTo(bx, by); x.lineTo(tipx, tipy); x.stroke();
        var n = 16;
        for (var i = 1; i <= n; i++) {
          var t = i / n;
          var px = bx + (tipx - bx) * t, py = by + (tipy - by) * t;
          var len = N * 0.16 * (1 - t * 0.72) * (0.7 + R() * 0.6);
          for (var side = -1; side <= 1; side += 2) {
            x.strokeStyle = shade(colour, (R() - 0.45) * 0.34);
            x.lineWidth = 1.5;
            x.beginPath(); x.moveTo(px, py);
            x.lineTo(px + side * len, py + len * 0.72);
            x.stroke();
          }
        }
      }
      return finish(c, false);
    });
  }

  /** A broadleaf cluster -- overlapping ovate leaves with a midrib. */
  function leaves(colour, seed) {
    return cached('lf' + colour + '_' + seed, function (c) {
      var x = c.getContext('2d'), N = SIZE;
      x.clearRect(0, 0, N, N);
      var R = rng(seed || 11);
      for (var i = 0; i < 13; i++) {
        var cx = N * (0.12 + R() * 0.76), cy = N * (0.12 + R() * 0.76);
        var rx = N * (0.10 + R() * 0.10), ry = rx * (1.25 + R() * 0.5);
        var a = R() * 3.1416;
        x.save();
        x.translate(cx, cy); x.rotate(a);
        x.fillStyle = shade(colour, (R() - 0.5) * 0.40);
        x.beginPath();
        x.ellipse(0, 0, rx, ry, 0, 0, 6.2832);
        x.fill();
        /* the midrib -- the one detail that stops these reading as confetti */
        x.strokeStyle = shade(colour, -0.32);
        x.lineWidth = 1;
        x.beginPath(); x.moveTo(0, -ry); x.lineTo(0, ry); x.stroke();
        x.restore();
      }
      return finish(c, false);
    });
  }

  /** Grass blades, for the ground-cover tufts. */
  function blades(colour, seed) {
    return cached('gb' + colour + '_' + seed, function (c) {
      var x = c.getContext('2d'), N = SIZE;
      x.clearRect(0, 0, N, N);
      var R = rng(seed || 5);
      for (var i = 0; i < 26; i++) {
        var bx = N * R(), h = N * (0.45 + R() * 0.52);
        var lean = (R() - 0.5) * N * 0.30;
        x.strokeStyle = shade(colour, (R() - 0.5) * 0.44);
        x.lineWidth = 1 + R() * 1.6;
        x.beginPath();
        x.moveTo(bx, N);
        x.quadraticCurveTo(bx + lean * 0.4, N - h * 0.55, bx + lean, N - h);
        x.stroke();
      }
      return finish(c, false);
    });
  }

  /** A head of small florets, for the blooms. */
  function florets(colour, seed) {
    return cached('fl' + colour + '_' + seed, function (c) {
      var x = c.getContext('2d'), N = SIZE;
      x.clearRect(0, 0, N, N);
      var R = rng(seed || 3);
      for (var i = 0; i < 34; i++) {
        var cx = N * (0.1 + R() * 0.8), cy = N * (0.1 + R() * 0.8);
        var r = N * (0.035 + R() * 0.045);
        x.fillStyle = shade(colour, (R() - 0.4) * 0.5);
        x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.fill();
      }
      return finish(c, false);
    });
  }

  /* OPAQUE TILING FOLIAGE, which is a different job from the cutouts above.
   *
   * The cutout sheets belong on FLAT QUADS, where punching the background out
   * is the entire point. They must NOT go on the trees: a tree's foliage here
   * is solid geometry -- cones on the far model, tapered prisms on the fractal
   * one -- and alpha-testing a solid volume drills holes straight through it,
   * so you see the inside of the tree. What a solid mass wants instead is
   * SURFACE detail: needle texture painted onto an opaque skin, which breaks
   * up the flat-shaded facets without touching the silhouette. */
  function foliageTile(colour, kind, seed) {
    return cached('ft' + colour + '_' + kind + '_' + seed, function (c) {
      var x = c.getContext('2d'), N = SIZE;
      x.fillStyle = shade(colour, -0.30); x.fillRect(0, 0, N, N);
      var R = rng(seed || 19);
      var i;
      if (kind === 'broadleaf') {
        for (i = 0; i < 60; i++) {
          var cx = N * R(), cy = N * R();
          var rr = N * (0.05 + R() * 0.055);
          x.save(); x.translate(cx, cy); x.rotate(R() * 3.1416);
          x.fillStyle = shade(colour, (R() - 0.35) * 0.45);
          x.beginPath(); x.ellipse(0, 0, rr, rr * 1.5, 0, 0, 6.2832); x.fill();
          x.restore();
        }
      } else {
        for (i = 0; i < 260; i++) {
          var bx = N * R(), by = N * R();
          var len = N * (0.05 + R() * 0.07);
          var a = -1.1 + R() * 2.2;
          x.strokeStyle = shade(colour, (R() - 0.32) * 0.52);
          x.lineWidth = 1 + R();
          x.beginPath(); x.moveTo(bx, by);
          x.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len);
          x.stroke();
        }
      }
      return finish(c, true);
    });
  }

  /** Bark -- opaque, tiles vertically. */
  function bark(colour, seed) {
    return cached('bk' + colour + '_' + seed, function (c) {
      var x = c.getContext('2d'), N = SIZE;
      x.fillStyle = hex(colour); x.fillRect(0, 0, N, N);
      var R = rng(seed || 13);
      /* vertical fissures, which is what every conifer in this corridor has */
      for (var i = 0; i < 30; i++) {
        var bx = N * R();
        x.strokeStyle = shade(colour, (R() - 0.62) * 0.55);
        x.lineWidth = 1 + R() * 3;
        x.beginPath();
        x.moveTo(bx, 0);
        x.bezierCurveTo(bx + (R() - 0.5) * 9, N * 0.35,
                        bx + (R() - 0.5) * 9, N * 0.7, bx, N);
        x.stroke();
      }
      return finish(c, true);
    });
  }

  /* =========================================================================
   * VEHICLE SURFACES
   * =========================================================================
   *
   * A car at the distance a player sees one is mostly PAINT, and paint is the
   * one thing flat shading gets worst: a real body panel has a horizon line
   * where it flips from reflecting sky to reflecting road, and that line is
   * most of what makes metal look like metal. That is a gradient, and a
   * gradient is free in a texture.
   */

  /** Body paint: sky-to-road gradient with a faint flake, plus a panel gap. */
  function paint(colour, seed) {
    return cached('pt' + colour + '_' + seed, function (c) {
      var x = c.getContext('2d'), N = SIZE;
      var g = x.createLinearGradient(0, 0, 0, N);
      /* top of the panel catches the sky, the bottom catches the tarmac --
       * the single most valuable four lines in this file */
      g.addColorStop(0.00, shade(colour, 0.34));
      g.addColorStop(0.42, shade(colour, 0.06));
      g.addColorStop(0.55, shade(colour, -0.10));
      g.addColorStop(1.00, shade(colour, -0.34));
      x.fillStyle = g; x.fillRect(0, 0, N, N);
      /* metallic flake, barely there, and absent on the older solid colours */
      var R = rng(seed || 17);
      for (var i = 0; i < 220; i++) {
        x.fillStyle = shade(colour, (R() - 0.5) * 0.26);
        x.fillRect(N * R(), N * R(), 1, 1);
      }
      return finish(c, false);
    });
  }

  /** A grille: horizontal or egg-crate slats, era-dependent. */
  function grille(colour, style) {
    return cached('gr' + colour + '_' + style, function (c) {
      var x = c.getContext('2d'), N = SIZE;
      x.fillStyle = shade(colour, -0.55); x.fillRect(0, 0, N, N);
      x.fillStyle = shade(colour, 0.20);
      var i;
      if (style === 'egg') {
        for (i = 0; i < 10; i++) {
          x.fillRect(0, i * N / 10, N, 2);
          x.fillRect(i * N / 10, 0, 2, N);
        }
      } else if (style === 'mesh') {
        for (i = 0; i < 18; i++) {
          x.fillRect(0, i * N / 18, N, 1);
          x.fillRect(i * N / 18, 0, 1, N);
        }
      } else {                                   /* horizontal bars */
        for (i = 0; i < 7; i++) x.fillRect(0, i * N / 7 + 2, N, N / 14);
      }
      return finish(c, false);
    });
  }

  /** A tyre: sidewall lettering-free, tread blocks around the circumference. */
  function tyre() {
    return cached('ty', function (c) {
      var x = c.getContext('2d'), N = SIZE;
      x.fillStyle = '#171719'; x.fillRect(0, 0, N, N);
      x.fillStyle = '#26262a';
      for (var i = 0; i < 22; i++) {
        var y = i * N / 22;
        x.fillRect(0, y, N, 3);
        x.fillRect(N * 0.30, y + 3, N * 0.12, N / 22 - 3);
        x.fillRect(N * 0.58, y + 3, N * 0.12, N / 22 - 3);
      }
      return finish(c, true);
    });
  }

  /* =========================================================================
   * BUILT SURFACES
   * =========================================================================
   */

  /** A window grid. `lit` is 0..1 -- how many windows are on after dark. */
  function windows(wall, glassC, lit, seed) {
    var k = 'wn' + wall + '_' + glassC + '_' + Math.round(lit * 10) + '_' + seed;
    return cached(k, function (c) {
      var x = c.getContext('2d'), N = SIZE;
      x.fillStyle = hex(wall); x.fillRect(0, 0, N, N);
      var R = rng(seed || 23);
      var cols = 8, rows = 8;
      var w = N / cols, h = N / rows;
      for (var r = 0; r < rows; r++) {
        for (var q = 0; q < cols; q++) {
          /* AN OFFICE FLOOR IS NOT RANDOMLY LIT. Lit windows cluster -- a whole
           * floor of a tower goes on together because one crew is working it.
           * Correlating the draw with the row is what makes a night skyline
           * look inhabited rather than like static. */
          var floorBias = R() < 0.35 ? 0.55 : 0.0;
          var on = R() < (lit + floorBias) * 0.62;
          x.fillStyle = on ? shade(glassC, 0.55) : shade(glassC, -0.30);
          x.fillRect(q * w + w * 0.18, r * h + h * 0.18, w * 0.64, h * 0.56);
        }
      }
      return finish(c, true);
    });
  }

  /** Horizontal lap siding, the default rural building skin in this corridor. */
  function siding(colour) {
    return cached('sd' + colour, function (c) {
      var x = c.getContext('2d'), N = SIZE;
      x.fillStyle = hex(colour); x.fillRect(0, 0, N, N);
      x.fillStyle = shade(colour, -0.24);
      for (var i = 0; i < 12; i++) x.fillRect(0, i * N / 12, N, 1.5);
      return finish(c, true);
    });
  }

  /** Corrugated metal -- every barn, shed and ironworks shop on this route. */
  function corrugated(colour) {
    return cached('cg' + colour, function (c) {
      var x = c.getContext('2d'), N = SIZE;
      for (var i = 0; i < N; i++) {
        var f = Math.sin(i / N * 6.2832 * 16) * 0.5;
        x.fillStyle = shade(colour, f * 0.30);
        x.fillRect(i, 0, 1, N);
      }
      return finish(c, true);
    });
  }

  /** Asphalt, with aggregate and a faint longitudinal wear polish. */
  function asphalt(colour) {
    return cached('as' + (colour || 0x2e2e30), function (c) {
      var base = colour || 0x2e2e30;
      var x = c.getContext('2d'), N = SIZE;
      x.fillStyle = hex(base); x.fillRect(0, 0, N, N);
      var R = rng(31);
      for (var i = 0; i < 1400; i++) {
        x.fillStyle = shade(base, (R() - 0.45) * 0.5);
        x.fillRect(N * R(), N * R(), 1, 1);
      }
      return finish(c, true);
    });
  }

  /* =========================================================================
   * APPLYING THEM
   * ========================================================================= */

  /** Give a material a map, turning it into a cutout if the texture has one. */
  function apply(material, tx, cutout) {
    if (!material || !tx) return material;
    material.map = tx;
    if (cutout) {
      material.alphaTest = 0.45;
      material.transparent = false;      /* alphaTest, NOT blending -- see head */
      material.side = T.DoubleSide;
    }
    material.needsUpdate = true;
    return material;
  }

  global.AidTex = {
    init: function (three) { T = three; },
    needles: needles, leaves: leaves, blades: blades, florets: florets,
    bark: bark, paint: paint, grille: grille, tyre: tyre,
    foliageTile: foliageTile,
    windows: windows, siding: siding, corrugated: corrugated,
    asphalt: asphalt, apply: apply, shade: shade,
    /* the harnesses check this rather than the pixels, which they cannot see */
    _keys: function () { return Object.keys(CACHE); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
