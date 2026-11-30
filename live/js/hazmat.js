/* hazmat.js — UN-numbered HAZMAT cargo catalogue + 3D placarded trucks.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * Twenty-four corridor-plausible materials with real UN IDs and DOT diamond
 * class colours. Tankers and hazmat boxes carry a cargo id so placid traffic
 * shows the diamond (e.g. 1203 = gasoline) and crashes spill the matching
 * product. Built as unique silhouettes: cylinder, pressure bullet, acid
 * stainless, tube bank, dry van, dump bulk, explosives magazine.
 *
 * PLACARD FACES — 49 CFR Part 172 Subpart F (§ 172.519–.560) + § 172.332:
 *   Drawn in code to PHMSA Chart proportions (not photographs): field colour,
 *   solid black outer edge + ~12.5 mm inner border, class pictogram in the
 *   UPPER triangle, identification number on the white centre band (Alpine /
 *   Alternate Gothic), class/division numeral in the lower tip.
 *
 *   Pictograms (GHS / HMR standard set used on US placards):
 *     1     exploding bomb          orange field
 *     2.1/3 flame                   red field
 *     2.2   gas cylinder            green field
 *     2.3/6.1 skull & crossbones    white field
 *     5.1   flame over circle       yellow field
 *     8     corrosive (tubes/hand)  white/black split
 *     9     seven vertical bars     white field, black bars top
 *
 * Numerals: League Gothic (OFL) under assets/fonts/dot/ — see that README.
 * Orange-panel IDs: Helvetica Medium → system Helvetica/Arial.
 */
(function (global) {
  'use strict';

  /* DOT diamond field colours — PHMSA Chart 16/17 family (sRGB). */
  var DIAMOND = {
    cls1:  0xE65100,  /* orange explosives */
    cls21: 0xC62828,  /* red flammable gas */
    cls22: 0x2E7D32,  /* green non-flammable gas */
    cls23: 0xF5F5F5,  /* white poison gas */
    cls3:  0xC62828,  /* red flammable liquid */
    cls51: 0xF9A825,  /* yellow oxidizer */
    cls61: 0xF5F5F5,  /* white poison */
    cls8:  0x212121,  /* black lower (corrosive split drawn specially) */
    cls8w: 0xF5F5F5,  /* white upper corrosive */
    cls9:  0xF5F5F5   /* white miscellaneous */
  };

  /* Symbol colour on each field (white on saturated, black on light). */
  function symbolInk(cls) {
    if (cls === '2.2' || cls === '2.1' || cls === '3' ||
        cls.indexOf('1.') === 0 || cls === '1' || cls === '1.1' ||
        cls === '1.4' || cls === '1.5') return '#FFFFFF';
    if (cls === '5.1') return '#111111';
    if (cls === '8') return null; /* split: black on white / white on black */
    return '#111111'; /* 2.3, 6.1, 9 */
  }

  function tipInk(cls) {
    if (cls === '8') return '#FFFFFF';
    if (cls === '2.2' || cls === '2.1' || cls === '3' ||
        cls.indexOf('1.') === 0 || cls === '1.1' || cls === '1.4' ||
        cls === '1.5') return '#FFFFFF';
    return '#111111';
  }

  /**
   * Materials catalogue. `spill` keys match AidFlares.SPILL_VIS.
   * `body`: cyl | bullet | acid | tube | box | dump | magazine
   * `weight`: relative spawn weight among hazmat cargo picks.
   * `patientRate`: rate-of-worsening in cloud / fireball (1.0 = gasoline).
   * `scoreBonus`: horror fireball score multiplier (1.0 default; UDMH tops it).
   *
   * id 24: UDMH — unsymmetrical (nonsymmetrical) dimethylhydrazine, UN 1163.
   * Class 6.1 (+ flammable 3 / corrosive 8). 1950s rocket fuel; greenish
   * vapor cloud. Highest patientRate + highest fireball score bonus.
   */
  var MATERIALS = [
    { id: 0,  un: '1203', name: 'GASOLINE',           cls: '3',   diamond: DIAMOND.cls3,  body: 'cyl',      tank: 0xc8ccd0, spill: 'gasoline',  weight: 14, patientRate: 1.00, scoreBonus: 1.00 },
    { id: 1,  un: '1202', name: 'DIESEL FUEL',        cls: '3',   diamond: DIAMOND.cls3,  body: 'cyl',      tank: 0xa8acb0, spill: 'diesel',    weight: 12, patientRate: 0.82, scoreBonus: 0.90 },
    { id: 2,  un: '1075', name: 'LPG',                cls: '2.1', diamond: DIAMOND.cls21, body: 'bullet',   tank: 0xd0d4d8, spill: 'lpg',       weight: 8,  patientRate: 1.20, scoreBonus: 1.35 },
    { id: 3,  un: '1978', name: 'PROPANE',            cls: '2.1', diamond: DIAMOND.cls21, body: 'bullet',   tank: 0xe0e4e8, spill: 'propane',   weight: 7,  patientRate: 1.12, scoreBonus: 1.25 },
    { id: 4,  un: '1017', name: 'CHLORINE',           cls: '2.3', diamond: DIAMOND.cls23, body: 'tube',     tank: 0xf0f4f0, spill: 'chlorine',  weight: 4,  patientRate: 1.70, scoreBonus: 1.55 },
    { id: 5,  un: '1005', name: 'ANHYDROUS AMMONIA',  cls: '2.2', diamond: DIAMOND.cls22, body: 'bullet',   tank: 0xe8f0e8, spill: 'ammonia',   weight: 6,  patientRate: 1.58, scoreBonus: 1.45 },
    { id: 6,  un: '1053', name: 'HYDROGEN SULFIDE',   cls: '2.3', diamond: DIAMOND.cls23, body: 'tube',     tank: 0xe8e8d0, spill: 'h2s',       weight: 2,  patientRate: 1.95, scoreBonus: 1.80 },
    { id: 7,  un: '1830', name: 'SULFURIC ACID',      cls: '8',   diamond: DIAMOND.cls8,  body: 'acid',     tank: 0xc0c4c8, spill: 'corrosive', weight: 5,  patientRate: 1.32, scoreBonus: 1.20 },
    { id: 8,  un: '1789', name: 'HYDROCHLORIC ACID',  cls: '8',   diamond: DIAMOND.cls8,  body: 'acid',     tank: 0xb8bcc0, spill: 'corrosive', weight: 4,  patientRate: 1.18, scoreBonus: 1.10 },
    { id: 9,  un: '1824', name: 'SODIUM HYDROXIDE',   cls: '8',   diamond: DIAMOND.cls8,  body: 'acid',     tank: 0xd0d4d8, spill: 'corrosive', weight: 4,  patientRate: 1.08, scoreBonus: 1.05 },
    { id: 10, un: '1942', name: 'AMMONIUM NITRATE',   cls: '5.1', diamond: DIAMOND.cls51, body: 'dump',     tank: 0xe8e0c0, spill: 'ammonium',  weight: 5,  patientRate: 1.55, scoreBonus: 1.70 },
    { id: 11, un: '0331', name: 'ANFO',               cls: '1.5', diamond: DIAMOND.cls1,  body: 'magazine', tank: 0x6a5040, spill: 'anfo',      weight: 3,  patientRate: 1.75, scoreBonus: 1.85 },
    { id: 12, un: '1001', name: 'ACETYLENE',          cls: '2.1', diamond: DIAMOND.cls21, body: 'tube',     tank: 0x9098a0, spill: 'acetylene', weight: 3,  patientRate: 1.28, scoreBonus: 1.40 },
    { id: 13, un: '1267', name: 'PETROLEUM CRUDE',    cls: '3',   diamond: DIAMOND.cls3,  body: 'cyl',      tank: 0x2a2820, spill: 'oil',       weight: 5,  patientRate: 0.72, scoreBonus: 0.85 },
    { id: 14, un: '1863', name: 'AVIATION FUEL',      cls: '3',   diamond: DIAMOND.cls3,  body: 'cyl',      tank: 0xd8dce0, spill: 'gasoline',  weight: 4,  patientRate: 1.08, scoreBonus: 1.05 },
    { id: 15, un: '1170', name: 'ETHANOL',            cls: '3',   diamond: DIAMOND.cls3,  body: 'cyl',      tank: 0xc8d0d8, spill: 'gasoline',  weight: 4,  patientRate: 0.92, scoreBonus: 0.95 },
    { id: 16, un: '1230', name: 'METHANOL',           cls: '3',   diamond: DIAMOND.cls3,  body: 'cyl',      tank: 0xb0b8c0, spill: 'gasoline',  weight: 3,  patientRate: 1.25, scoreBonus: 1.15 },
    { id: 17, un: '2902', name: 'PESTICIDE',          cls: '6.1', diamond: DIAMOND.cls61, body: 'box',      tank: 0x6a8a40, spill: 'pesticide', weight: 4,  patientRate: 1.38, scoreBonus: 1.30 },
    { id: 18, un: '3082', name: 'ENV. HAZARDOUS',     cls: '9',   diamond: DIAMOND.cls9,  body: 'box',      tank: 0xe0e4e0, spill: 'toxic',     weight: 3,  patientRate: 1.22, scoreBonus: 1.15 },
    { id: 19, un: '0336', name: 'FIREWORKS',          cls: '1.4', diamond: DIAMOND.cls1,  body: 'box',      tank: 0x4a2030, spill: 'fireworks', weight: 2,  patientRate: 0.95, scoreBonus: 1.10 },
    { id: 20, un: '0027', name: 'BLACK POWDER',       cls: '1.1', diamond: DIAMOND.cls1,  body: 'magazine', tank: 0x3a3028, spill: 'blackpowder', weight: 1, patientRate: 1.15, scoreBonus: 1.25 },
    { id: 21, un: '1072', name: 'OXYGEN',             cls: '2.2', diamond: DIAMOND.cls22, body: 'tube',     tank: 0x40a060, spill: 'lpg',       weight: 4,  patientRate: 0.48, scoreBonus: 0.70 },
    { id: 22, un: '1013', name: 'CARBON DIOXIDE',     cls: '2.2', diamond: DIAMOND.cls22, body: 'bullet',   tank: 0xd0e0e8, spill: 'coolant',   weight: 3,  patientRate: 0.55, scoreBonus: 0.60 },
    { id: 23, un: '1993', name: 'FLAMMABLE LIQ NOS',  cls: '3',   diamond: DIAMOND.cls3,  body: 'cyl',      tank: 0xb8bcc0, spill: 'freight',   weight: 5,  patientRate: 0.88, scoreBonus: 0.90 },
    /* 1950s rocket fuel — Vandenberg parking-lot green cloud class.
     * UN 1163 · Class 6.1 (Poison Inhalation) · subsidiaries 3 + 8. */
    { id: 24, un: '1163', name: 'UDMH',               cls: '6.1', diamond: DIAMOND.cls61, body: 'bullet',   tank: 0x3a5a38, spill: 'udmh',      weight: 2,  patientRate: 2.35, scoreBonus: 4.50 }
  ];

  var TOTAL_W = 0;
  for (var wi = 0; wi < MATERIALS.length; wi++) TOTAL_W += MATERIALS[wi].weight;

  function byId(id) {
    id = id | 0;
    if (id < 0 || id >= MATERIALS.length) return MATERIALS[0];
    return MATERIALS[id];
  }

  function byUn(un) {
    un = String(un || '');
    for (var i = 0; i < MATERIALS.length; i++) {
      if (MATERIALS[i].un === un) return MATERIALS[i];
    }
    return MATERIALS[0];
  }

  /** Deterministic cargo pick from seed (slot + run). */
  function pickCargo(seed) {
    var s = (seed >>> 0) || 1;
    s = (s ^ 0x9E3779B9) >>> 0;
    s = Math.imul(s ^ (s >>> 16), 0x85ebca6b) >>> 0;
    s = Math.imul(s ^ (s >>> 13), 0xc2b2ae35) >>> 0;
    s = (s ^ (s >>> 16)) >>> 0;
    var r = (s >>> 8) / 16777216 * TOTAL_W;
    var acc = 0;
    for (var i = 0; i < MATERIALS.length; i++) {
      acc += MATERIALS[i].weight;
      if (r <= acc) return MATERIALS[i];
    }
    return MATERIALS[0];
  }

  /* ---- DOT placard lettering (49 CFR § 172.332) -------------------------
   * Alternate Gothic No. 3 / Alpine Gothic → League Gothic Condensed (OFL).
   * Helvetica Medium (orange panels) → Helvetica / Arial system stack.
   * Never Press Start 2P / monospace on a placard face.
   */
  var FONT_ID = '"DOT Alpine Gothic", "League Gothic Condensed", ' +
                '"League Gothic", "Arial Narrow", Arial, sans-serif';
  var FONT_CLS = '"DOT Alpine Gothic", "League Gothic Condensed", ' +
                 '"League Gothic", "Arial Narrow", Arial, sans-serif';
  var FONT_ORANGE = '"Helvetica Medium", Helvetica, Arial, sans-serif';
  var FONT_READY = false;
  var placardCache = {};

  function loadFonts() {
    if (FONT_READY) return Promise.resolve(true);
    if (typeof FontFace === 'undefined' || !document.fonts) {
      FONT_READY = true;
      return Promise.resolve(false);
    }
    var base = 'assets/fonts/dot/';
    var faces = [
      { name: 'League Gothic Condensed', file: 'LeagueGothic-Condensed.ttf' },
      { name: 'League Gothic',           file: 'LeagueGothic-Regular.ttf' },
      /* CSS family alias matching the CFR name — same condensed face */
      { name: 'DOT Alpine Gothic',       file: 'LeagueGothic-Condensed.ttf' }
    ];
    var jobs = faces.map(function (f) {
      var ff = new FontFace(f.name, 'url(' + base + f.file + ')');
      return ff.load().then(function (loaded) {
        document.fonts.add(loaded);
        return true;
      }).catch(function (err) {
        console.warn('[AidHazmat] font load failed:', f.name, err);
        return false;
      });
    });
    return Promise.all(jobs).then(function (ok) {
      var n = 0;
      for (var i = 0; i < ok.length; i++) if (ok[i]) n++;
      FONT_READY = true;
      /* wipe any placards baked before the face arrived */
      for (var k in placardCache) {
        if (placardCache[k] && placardCache[k].dispose) placardCache[k].dispose();
        delete placardCache[k];
      }
      console.log('[AidHazmat] DOT placard fonts loaded:', n + '/' + ok.length);
      return n > 0;
    });
  }

  /* =========================================================================
   * DOT PICTOGRAMS — vector art, unit-scaled around (x,y) with size s.
   * Proportions follow GHS/HMR pictograms on US placards (PHMSA Chart 16/17).
   * ========================================================================= */

  function pFill(ctx, col) { if (col) ctx.fillStyle = col; }

  /** Class 2.1 / 3 — flame (three tongues + hollow core). */
  function symFlame(ctx, x, y, s, col, hole) {
    pFill(ctx, col);
    ctx.beginPath();
    ctx.moveTo(x - s * 0.38, y + s * 0.42);
    ctx.quadraticCurveTo(x - s * 0.55, y + s * 0.05, x - s * 0.28, y - s * 0.35);
    ctx.quadraticCurveTo(x - s * 0.18, y - s * 0.05, x - s * 0.12, y + s * 0.20);
    ctx.lineTo(x - s * 0.06, y + s * 0.10);
    ctx.quadraticCurveTo(x - s * 0.02, y - s * 0.55, x, y - s * 0.72);
    ctx.quadraticCurveTo(x + s * 0.02, y - s * 0.55, x + s * 0.06, y + s * 0.10);
    ctx.lineTo(x + s * 0.12, y + s * 0.20);
    ctx.quadraticCurveTo(x + s * 0.18, y - s * 0.05, x + s * 0.28, y - s * 0.35);
    ctx.quadraticCurveTo(x + s * 0.55, y + s * 0.05, x + s * 0.38, y + s * 0.42);
    ctx.quadraticCurveTo(x + s * 0.10, y + s * 0.55, x, y + s * 0.48);
    ctx.quadraticCurveTo(x - s * 0.10, y + s * 0.55, x - s * 0.38, y + s * 0.42);
    ctx.closePath();
    ctx.fill();
    if (hole) {
      pFill(ctx, hole);
      ctx.beginPath();
      ctx.moveTo(x - s * 0.08, y + s * 0.28);
      ctx.quadraticCurveTo(x - s * 0.14, y + s * 0.02, x - s * 0.04, y - s * 0.22);
      ctx.quadraticCurveTo(x, y - s * 0.08, x + s * 0.04, y - s * 0.22);
      ctx.quadraticCurveTo(x + s * 0.14, y + s * 0.02, x + s * 0.08, y + s * 0.28);
      ctx.quadraticCurveTo(x, y + s * 0.36, x - s * 0.08, y + s * 0.28);
      ctx.closePath();
      ctx.fill();
    }
  }

function symCylinder(ctx, x, y, s, col, hole) {
    pFill(ctx, col);
    var bw = s * 0.38, bh = s * 0.72, rr = s * 0.12;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - bw * 0.5, y - bh * 0.35, bw, bh * 0.85, rr);
    else ctx.rect(x - bw * 0.5, y - bh * 0.35, bw, bh * 0.85);
    ctx.fill();
    ctx.fillRect(x - bw * 0.22, y - bh * 0.52, bw * 0.44, bh * 0.20);
    ctx.fillRect(x - s * 0.04, y - bh * 0.72, s * 0.08, bh * 0.22);
    ctx.beginPath();
    ctx.arc(x, y - bh * 0.78, s * 0.12, 0, Math.PI * 2);
    ctx.fill();
    if (hole) {
      pFill(ctx, hole);
      ctx.beginPath();
      ctx.arc(x, y - bh * 0.78, s * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
    pFill(ctx, col);
    ctx.fillRect(x - bw * 0.55, y + bh * 0.48, bw * 1.1, s * 0.06);
  }

function roundedBone(ctx, x, y, len, thick) {
    ctx.beginPath();
    ctx.moveTo(x - len * 0.5, y);
    ctx.lineTo(x + len * 0.5, y);
    ctx.lineWidth = thick;
    ctx.lineCap = 'round';
    ctx.strokeStyle = ctx.fillStyle;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - len * 0.5, y, thick * 0.85, 0, Math.PI * 2);
    ctx.arc(x + len * 0.5, y, thick * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Class 2.3 / 6.1 — skull and crossbones. */
  function symSkull(ctx, x, y, s, col, hole) {
    pFill(ctx, col);
    ctx.save();
    ctx.translate(x, y + s * 0.18);
    ctx.rotate(-0.55);
    roundedBone(ctx, 0, 0, s * 0.95, s * 0.14);
    ctx.rotate(1.10);
    roundedBone(ctx, 0, 0, s * 0.95, s * 0.14);
    ctx.restore();
    ctx.beginPath();
    if (ctx.ellipse) ctx.ellipse(x, y - s * 0.12, s * 0.38, s * 0.42, 0, 0, Math.PI * 2);
    else ctx.arc(x, y - s * 0.12, s * 0.40, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - s * 0.22, y + s * 0.18);
    ctx.quadraticCurveTo(x, y + s * 0.42, x + s * 0.22, y + s * 0.18);
    ctx.lineTo(x + s * 0.22, y + s * 0.08);
    ctx.lineTo(x - s * 0.22, y + s * 0.08);
    ctx.closePath();
    ctx.fill();
    if (hole) {
      pFill(ctx, hole);
      ctx.beginPath();
      ctx.arc(x - s * 0.14, y - s * 0.14, s * 0.10, 0, Math.PI * 2);
      ctx.arc(x + s * 0.14, y - s * 0.14, s * 0.10, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.02);
      ctx.lineTo(x - s * 0.07, y + s * 0.12);
      ctx.lineTo(x + s * 0.07, y + s * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(x - s * 0.14, y + s * 0.16, s * 0.04, s * 0.10);
      ctx.fillRect(x - s * 0.02, y + s * 0.16, s * 0.04, s * 0.10);
      ctx.fillRect(x + s * 0.10, y + s * 0.16, s * 0.04, s * 0.10);
    }
  }

function symBomb(ctx, x, y, s, col) {
    pFill(ctx, col);
    var i, a, r0, r1;
    ctx.beginPath();
    for (i = 0; i < 16; i++) {
      a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      r0 = (i % 2 === 0) ? s * 0.72 : s * 0.38;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
      else ctx.lineTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    }
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + s * 0.18, y - s * 0.55);
    ctx.quadraticCurveTo(x + s * 0.42, y - s * 0.78, x + s * 0.55, y - s * 0.62);
    ctx.lineWidth = s * 0.08;
    ctx.lineCap = 'round';
    ctx.strokeStyle = col;
    ctx.stroke();
    ctx.beginPath();
    for (i = 0; i < 6; i++) {
      a = (i / 6) * Math.PI * 2;
      r0 = s * 0.06; r1 = s * 0.16;
      ctx.moveTo(x + s * 0.55 + Math.cos(a) * r0, y - s * 0.62 + Math.sin(a) * r0);
      ctx.lineTo(x + s * 0.55 + Math.cos(a) * r1, y - s * 0.62 + Math.sin(a) * r1);
    }
    ctx.lineWidth = s * 0.04;
    ctx.stroke();
  }

  /** Class 5.1 — flame over circle (oxidizer). */
  function symOxidizer(ctx, x, y, s, col, hole) {
    pFill(ctx, col);
    ctx.beginPath();
    ctx.arc(x, y + s * 0.22, s * 0.36, 0, Math.PI * 2);
    ctx.fill();
    if (hole) {
      pFill(ctx, hole);
      ctx.beginPath();
      ctx.arc(x, y + s * 0.22, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    symFlame(ctx, x, y - s * 0.32, s * 0.55, col, hole);
  }

function drawTube(ctx, x, y, s, tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.fillRect(-s * 0.10, -s * 0.05, s * 0.20, s * 0.55);
    ctx.fillRect(-s * 0.14, -s * 0.12, s * 0.28, s * 0.10);
    ctx.globalAlpha = 0.85;
    ctx.fillRect(-s * 0.08, s * 0.15, s * 0.16, s * 0.30);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /** Class 8 — corrosive: tubes pouring on hand + metal bar. */
  function symCorrosive(ctx, x, y, s, colUpper, colLower) {
    pFill(ctx, colUpper || '#111111');
    drawTube(ctx, x - s * 0.28, y - s * 0.35, s * 0.55, -0.35);
    drawTube(ctx, x + s * 0.22, y - s * 0.38, s * 0.55, 0.40);
    ctx.beginPath();
    ctx.moveTo(x - s * 0.18, y - s * 0.02);
    ctx.quadraticCurveTo(x - s * 0.10, y + s * 0.12, x - s * 0.16, y + s * 0.22);
    ctx.lineTo(x - s * 0.08, y + s * 0.22);
    ctx.quadraticCurveTo(x - s * 0.02, y + s * 0.08, x - s * 0.10, y - s * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + s * 0.10, y - s * 0.05);
    ctx.quadraticCurveTo(x + s * 0.18, y + s * 0.10, x + s * 0.12, y + s * 0.22);
    ctx.lineTo(x + s * 0.20, y + s * 0.22);
    ctx.quadraticCurveTo(x + s * 0.26, y + s * 0.05, x + s * 0.18, y - s * 0.05);
    ctx.closePath();
    ctx.fill();
    pFill(ctx, colLower || '#FFFFFF');
    ctx.beginPath();
    ctx.moveTo(x - s * 0.48, y + s * 0.18);
    ctx.quadraticCurveTo(x - s * 0.50, y + s * 0.45, x - s * 0.30, y + s * 0.55);
    ctx.lineTo(x - s * 0.08, y + s * 0.50);
    ctx.quadraticCurveTo(x - s * 0.02, y + s * 0.38, x - s * 0.12, y + s * 0.28);
    ctx.lineTo(x - s * 0.18, y + s * 0.22);
    ctx.quadraticCurveTo(x - s * 0.28, y + s * 0.12, x - s * 0.48, y + s * 0.18);
    ctx.closePath();
    ctx.fill();
    /* dissolving notches read against the white upper field */
    pFill(ctx, '#F5F5F5');
    ctx.beginPath();
    ctx.arc(x - s * 0.22, y + s * 0.42, s * 0.06, 0, Math.PI * 2);
    ctx.arc(x - s * 0.12, y + s * 0.38, s * 0.05, 0, Math.PI * 2);
    ctx.fill();
    pFill(ctx, colLower || '#FFFFFF');
    ctx.fillRect(x + s * 0.02, y + s * 0.30, s * 0.46, s * 0.16);
    pFill(ctx, '#212121');
    ctx.beginPath();
    ctx.arc(x + s * 0.14, y + s * 0.38, s * 0.05, 0, Math.PI * 2);
    ctx.arc(x + s * 0.28, y + s * 0.38, s * 0.05, 0, Math.PI * 2);
    ctx.arc(x + s * 0.40, y + s * 0.38, s * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }

function symClass9Bars(ctx, cx, cy, halfDiag) {
    var topY = cy - halfDiag * 0.92;
    var botY = cy - halfDiag * 0.08;
    var barH = botY - topY;
    var n = 7;
    var span = halfDiag * 1.15;
    var barW = span / (n * 2.1);
    var gap = barW * 1.1;
    var total = n * barW + (n - 1) * gap;
    var x0 = cx - total * 0.5;
    ctx.fillStyle = '#111111';
    for (var i = 0; i < n; i++) {
      ctx.fillRect(x0 + i * (barW + gap), topY, barW, barH);
    }
  }

  function pictogramFor(cls) {
    cls = String(cls || '');
    if (cls === '8') return 'corrosive';
    if (cls === '9') return 'bars9';
    if (cls === '5.1' || cls.indexOf('5.') === 0) return 'oxidizer';
    if (cls === '2.2') return 'cylinder';
    if (cls === '2.3' || cls === '6.1' || cls.indexOf('6.') === 0) return 'skull';
    if (cls === '2.1' || cls === '3') return 'flame';
    if (cls.indexOf('1') === 0) return 'bomb';
    return 'flame';
  }

  /**
   * Draw a complete square-on-point placard into ctx (size SxS).
   * Field + pictogram + borders + ID band + class tip — 49 CFR 172.519/.332.
   */
  function drawPlacardFace(ctx, S, mat) {
    var cls = String(mat.cls || '3');
    var bg = mat.diamond != null ? mat.diamond : DIAMOND.cls3;
    var r = (bg >> 16) & 255, g = (bg >> 8) & 255, b = bg & 255;
    var half = S * 0.5;
    var hd = S * 0.48;

    ctx.clearRect(0, 0, S, S);

    function diamondPath() {
      ctx.beginPath();
      ctx.moveTo(half, half - hd);
      ctx.lineTo(half + hd, half);
      ctx.lineTo(half, half + hd);
      ctx.lineTo(half - hd, half);
      ctx.closePath();
    }

    diamondPath();
    ctx.save();
    ctx.clip();

    if (cls === '8') {
      ctx.fillStyle = '#F5F5F5';
      ctx.fillRect(0, 0, S, half);
      ctx.fillStyle = '#212121';
      ctx.fillRect(0, half, S, half);
    } else if (cls === '9') {
      ctx.fillStyle = '#F5F5F5';
      ctx.fillRect(0, 0, S, S);
      symClass9Bars(ctx, half, half, hd);
    } else {
      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.fillRect(0, 0, S, S);
    }

    var pic = pictogramFor(cls);
    var symY = half - hd * 0.38;
    var symS = hd * 0.42;
    var ink = symbolInk(cls);
    var fieldCss = (cls === '8' || cls === '9')
      ? '#F5F5F5'
      : ('rgb(' + r + ',' + g + ',' + b + ')');

    if (pic === 'flame') symFlame(ctx, half, symY, symS, ink, fieldCss);
    else if (pic === 'cylinder') symCylinder(ctx, half, symY, symS, ink, fieldCss);
    else if (pic === 'skull') symSkull(ctx, half, symY, symS * 0.95, ink, fieldCss);
    else if (pic === 'bomb') symBomb(ctx, half, symY + hd * 0.04, symS * 0.95, ink);
    else if (pic === 'oxidizer') symOxidizer(ctx, half, symY + hd * 0.06, symS * 0.95, ink, fieldCss);
    else if (pic === 'corrosive')
      symCorrosive(ctx, half, half - hd * 0.08, hd * 0.48, '#111111', '#FFFFFF');

    ctx.restore();

    /* outer edge + inner border (~12.5 mm on 250 mm placard) */
    var borderInset = hd * 0.07;
    ctx.strokeStyle = '#111111';
    ctx.lineJoin = 'miter';
    ctx.lineWidth = Math.max(2, S * 0.012);
    diamondPath();
    ctx.stroke();
    ctx.beginPath();
    var hi = hd - borderInset;
    ctx.moveTo(half, half - hi);
    ctx.lineTo(half + hi, half);
    ctx.lineTo(half, half + hi);
    ctx.lineTo(half - hi, half);
    ctx.closePath();
    ctx.lineWidth = Math.max(1.5, S * 0.008);
    ctx.stroke();

    /* ID white band + gothic numerals */
    var bandH = S * 0.195;
    var bandW = S * 0.50;
    var bandTop = half - bandH * 0.48;
    ctx.save();
    diamondPath();
    ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(half - bandW * 0.5, bandTop, bandW, bandH);
    ctx.strokeStyle = 'rgba(0,0,0,0.40)';
    ctx.lineWidth = Math.max(1, S * 0.004);
    ctx.strokeRect(half - bandW * 0.5 + 0.5, bandTop + 0.5, bandW - 1, bandH - 1);

    var unStr = String(mat.un || '0000');
    var idPx = Math.round(bandH * 0.84);
    ctx.fillStyle = '#111111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = idPx + 'px ' + FONT_ID;
    while (ctx.measureText(unStr).width > bandW * 0.92 && idPx > 10) {
      idPx -= 1;
      ctx.font = idPx + 'px ' + FONT_ID;
    }
    ctx.fillText(unStr, half, bandTop + bandH * 0.54);
    ctx.restore();

    /* class / division at lower tip */
    var clsPx = Math.round(S * 0.10);
    ctx.fillStyle = tipInk(cls);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = clsPx + 'px ' + FONT_CLS;
    ctx.fillText(cls, half, half + hd * 0.72);
  }

  /**
   * Diamond placard texture — full DOT iconography + ID numerals (512 px).
   */
  function placardTexture(T, mat) {
    var key = mat.un + '|' + mat.cls + '|' + (mat.diamond >>> 0) +
              '|ico|' + (FONT_READY ? 'f' : '0');
    if (placardCache[key]) return placardCache[key];

    var S = 512;
    var c = document.createElement('canvas');
    c.width = S; c.height = S;
    drawPlacardFace(c.getContext('2d'), S, mat);

    var tex = new T.CanvasTexture(c);
    tex.needsUpdate = true;
    tex.generateMipmaps = true;
    if (tex.minFilter !== undefined && T.LinearMipmapLinearFilter)
      tex.minFilter = T.LinearMipmapLinearFilter;
    if (tex.magFilter !== undefined && T.LinearFilter)
      tex.magFilter = T.LinearFilter;
    if (tex.anisotropy !== undefined) tex.anisotropy = 16;
    if (tex.colorSpace !== undefined && T.SRGBColorSpace)
      tex.colorSpace = T.SRGBColorSpace;
    placardCache[key] = tex;
    return tex;
  }


  /**
   * Optional orange ID panel (172.332(b)) — Helvetica Medium numerals.
   * Used when a side needs the rectangular panel rather than the diamond.
   */
  function orangePanelTexture(T, un) {
    var key = 'orange|' + un + '|' + (FONT_READY ? 'f' : '0');
    if (placardCache[key]) return placardCache[key];
    var W = 400, H = 160;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    /* orange field + black outer border (15 mm on 160 mm → ~9%) */
    ctx.fillStyle = '#e07020';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = Math.max(6, H * 0.09);
    ctx.strokeRect(ctx.lineWidth * 0.5, ctx.lineWidth * 0.5,
                   W - ctx.lineWidth, H - ctx.lineWidth);
    var unStr = String(un || '0000');
    var px = Math.round(H * 0.62);
    ctx.fillStyle = '#111111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = px + 'px ' + FONT_ORANGE;
    while (ctx.measureText(unStr).width > W * 0.88 && px > 12) {
      px -= 2;
      ctx.font = px + 'px ' + FONT_ORANGE;
    }
    ctx.fillText(unStr, W * 0.5, H * 0.52);
    var tex = new T.CanvasTexture(c);
    tex.needsUpdate = true;
    if (tex.colorSpace !== undefined && T.SRGBColorSpace)
      tex.colorSpace = T.SRGBColorSpace;
    placardCache[key] = tex;
    return tex;
  }

  function box(T, w, h, d, m, x, y, z) {
    var mesh = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    mesh.position.set(x || 0, y || 0, z || 0);
    return mesh;
  }

  function addPlacards(T, g, mat, y, zSide, zRear, halfW) {
    var tex = placardTexture(T, mat);
    var pm = new T.MeshBasicMaterial({ map: tex, transparent: true });
    var size = 0.78;
    for (var s = -1; s <= 1; s += 2) {
      var side = new T.Mesh(new T.PlaneGeometry(size, size), pm);
      side.position.set(s * (halfW + 0.02), y, zSide);
      side.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(side);
    }
    var rear = new T.Mesh(new T.PlaneGeometry(size, size), pm);
    rear.position.set(0, y, zRear);
    rear.rotation.y = Math.PI;
    g.add(rear);
  }

  /**
   * Full HAZMAT truck for cargo material `mat` (or id).
   * Shared cab/chassis language with cars.js heavies.
   */
  function buildTruck(T, matOrId, era) {
    var mat = typeof matOrId === 'object' ? matOrId : byId(matOrId);
    var g = new T.Group();
    var d = (era && era.decade) || 1990;
    var steel = new T.MeshLambertMaterial({ color: 0x6e747a });
    var chrome = new T.MeshLambertMaterial({ color: 0xc8ccd0 });
    var cabCol = new T.MeshLambertMaterial({ color: 0xc41f1a }); /* many tankers run red cab */
    if (mat.body === 'magazine' || mat.body === 'dump')
      cabCol = new T.MeshLambertMaterial({ color: 0x4a4e52 });
    if (mat.spill === 'chlorine' || mat.spill === 'ammonia')
      cabCol = new T.MeshLambertMaterial({ color: 0xe8e8e4 });
    /* hypergolic / rocket-fuel tankers often ran pale / white cabs */
    if (mat.spill === 'udmh')
      cabCol = new T.MeshLambertMaterial({ color: 0xd8dcd4 });
    var glass = new T.MeshLambertMaterial({
      color: 0x2a3840, transparent: true, opacity: 0.72
    });
    var tankM = new T.MeshLambertMaterial({ color: mat.tank || 0xc8ccd0 });
    var ride = 0.46;
    var modern = d >= 1985;
    var CW = 2.5, CH = 2.15, CD = 2.55;

    function cab(z) {
      g.add(box(T, CW, CH, CD, cabCol, 0, ride + CH / 2 + 0.5, z));
      g.add(box(T, CW * 0.94, CH * 0.40, 0.10, glass,
                0, ride + CH * 0.82 + 0.5, z + CD * 0.48));
      for (var s2 = -1; s2 <= 1; s2 += 2) {
        g.add(box(T, 0.14, CH * 1.05, 0.14, chrome,
                  s2 * CW * 0.52, ride + CH + 0.45, z - CD * 0.28));
      }
    }

    function chassisRails(len, axles) {
      for (var s = -1; s <= 1; s += 2) {
        g.add(box(T, 0.16, 0.22, len, steel, s * CW * 0.34, ride + 0.34, 0));
      }
      for (var a = 0; a < axles.length; a++) {
        g.add(box(T, CW * 0.92, 0.16, 0.30, steel, 0, ride + 0.30, axles[a]));
      }
    }

    function wheels(len) {
      var G2 = global.AidGeo;
      var tyre = new T.MeshLambertMaterial({ color: 0x1c1c1e });
      var geo = G2 ? G2.wheel(0.52, 0.34)
        : new T.CylinderGeometry(0.52, 0.52, 0.34, 10);
      var wb = len * 0.62, tr = 2.36;
      for (var i = 0; i < 4; i++) {
        var w = new T.Mesh(geo, tyre);
        w.rotation.z = Math.PI / 2;
        w.position.set((i % 2 ? 1 : -1) * tr / 2, 0.52,
                       (i < 2 ? 1 : -1) * wb / 2);
        g.add(w);
      }
      /* tag axle on long tankers */
      if (len > 13) {
        for (var j = -1; j <= 1; j += 2) {
          var w2 = new T.Mesh(geo, tyre);
          w2.rotation.z = Math.PI / 2;
          w2.position.set(j * tr / 2, 0.52, -wb / 2 - 1.4);
          g.add(w2);
        }
      }
    }

    var body = mat.body || 'cyl';
    var L = 15.0;

    if (body === 'cyl') {
      L = 15.2;
      chassisRails(L, [5.8, -0.8, -2.2, -4.0]);
      cab(L * 0.36);
      var tank = new T.Mesh(
        new T.CylinderGeometry(1.12, 1.12, L * 0.50, 14), tankM);
      tank.rotation.x = Math.PI / 2;
      tank.position.set(0, ride + 1.95, -L * 0.12);
      g.add(tank);
      g.add(box(T, CW * 0.95, 2.05, 0.16, tankM, 0, ride + 1.95, L * 0.13));
      g.add(box(T, CW * 0.95, 2.05, 0.16, tankM, 0, ride + 1.95, -L * 0.37));
      /* catwalk */
      g.add(box(T, 0.55, 0.06, L * 0.42, steel, 0, ride + 3.15, -L * 0.12));
      addPlacards(T, g, mat, ride + 2.05, -L * 0.08, -L * 0.40, CW * 0.52);
      wheels(L);
    } else if (body === 'bullet') {
      /* pressure vessel — fatter, shorter, rounded */
      L = 13.5;
      chassisRails(L, [4.8, -0.6, -2.8]);
      cab(L * 0.36);
      var bul = new T.Mesh(
        new T.CylinderGeometry(1.28, 1.28, L * 0.42, 16), tankM);
      bul.rotation.x = Math.PI / 2;
      bul.position.set(0, ride + 2.05, -L * 0.10);
      g.add(bul);
      /* hemispherical end suggestion */
      var cap = new T.Mesh(new T.SphereGeometry(1.28, 12, 8, 0, Math.PI), tankM);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(0, ride + 2.05, -L * 0.10 - L * 0.21);
      g.add(cap);
      var cap2 = cap.clone();
      cap2.rotation.z = -Math.PI / 2;
      cap2.position.z = -L * 0.10 + L * 0.21;
      g.add(cap2);
      /* dome fittings */
      g.add(box(T, 0.4, 0.35, 0.4, steel, 0, ride + 3.35, -L * 0.10));
      addPlacards(T, g, mat, ride + 2.1, -L * 0.06, -L * 0.36, CW * 0.55);
      wheels(L);
    } else if (body === 'acid') {
      /* stainless chemical tanker — walkway, bands, slightly smaller */
      L = 14.0;
      chassisRails(L, [5.0, -1.0, -3.2]);
      cab(L * 0.36);
      var acid = new T.Mesh(
        new T.CylinderGeometry(1.05, 1.05, L * 0.48, 14), tankM);
      acid.rotation.x = Math.PI / 2;
      acid.position.set(0, ride + 1.9, -L * 0.11);
      g.add(acid);
      for (var bd = -3; bd <= 3; bd++) {
        g.add(box(T, CW * 0.98, 0.08, 0.12, steel,
                  0, ride + 1.9, -L * 0.11 + bd * (L * 0.06)));
      }
      g.add(box(T, 0.5, 0.05, L * 0.4, steel, 0, ride + 3.0, -L * 0.11));
      addPlacards(T, g, mat, ride + 2.0, -L * 0.08, -L * 0.38, CW * 0.52);
      wheels(L);
    } else if (body === 'tube') {
      /* tube trailer — bank of pressure cylinders */
      L = 13.0;
      chassisRails(L, [4.6, -1.2, -3.0]);
      cab(L * 0.36);
      var rows = 2, cols = 4;
      for (var row = 0; row < rows; row++) {
        for (var col = 0; col < cols; col++) {
          var tube = new T.Mesh(
            new T.CylinderGeometry(0.28, 0.28, L * 0.46, 8), tankM);
          tube.rotation.x = Math.PI / 2;
          tube.position.set(
            (col - (cols - 1) / 2) * 0.58,
            ride + 1.15 + row * 0.58,
            -L * 0.10);
          g.add(tube);
        }
      }
      g.add(box(T, CW * 0.95, 0.12, L * 0.44, steel, 0, ride + 0.85, -L * 0.10));
      addPlacards(T, g, mat, ride + 2.0, -L * 0.05, -L * 0.35, CW * 0.52);
      wheels(L);
    } else if (body === 'dump') {
      /* bulk dump — ammonium nitrate bags/prill */
      L = 11.5;
      chassisRails(L, [3.8, -1.5, -3.0]);
      cab(L * 0.34);
      g.add(box(T, CW * 1.02, 2.1, L * 0.48, tankM, 0, ride + 1.85, -L * 0.12));
      /* dump body rake */
      g.add(box(T, CW * 1.0, 0.35, L * 0.48, steel, 0, ride + 2.95, -L * 0.12));
      addPlacards(T, g, mat, ride + 2.0, -L * 0.08, -L * 0.36, CW * 0.52);
      wheels(L);
    } else if (body === 'magazine') {
      /* explosives magazine — stout low box, few openings */
      L = 11.0;
      chassisRails(L, [3.6, -1.8, -3.2]);
      cab(L * 0.34);
      g.add(box(T, CW * 1.05, 2.4, L * 0.46, tankM, 0, ride + 1.95, -L * 0.12));
      /* reinforced corners */
      for (var cnr = -1; cnr <= 1; cnr += 2) {
        g.add(box(T, 0.18, 2.4, 0.18, steel,
                  cnr * CW * 0.48, ride + 1.95, -L * 0.12 + L * 0.20));
        g.add(box(T, 0.18, 2.4, 0.18, steel,
                  cnr * CW * 0.48, ride + 1.95, -L * 0.12 - L * 0.20));
      }
      addPlacards(T, g, mat, ride + 2.1, -L * 0.08, -L * 0.35, CW * 0.54);
      wheels(L);
    } else {
      /* dry van box */
      L = 12.5;
      chassisRails(L, [4.5, -1.2, -3.0]);
      cab(L * 0.36);
      g.add(box(T, CW, 2.7, L * 0.50, tankM, 0, ride + 2.25, -L * 0.14));
      g.add(box(T, CW * 0.9, 2.0, 0.08, steel, 0, ride + 2.0, -L * 0.39));
      addPlacards(T, g, mat, ride + 2.35, -L * 0.10, -L * 0.39, CW * 0.52);
      wheels(L);
    }

    /* headlamps */
    var lamp = new T.MeshBasicMaterial({ color: 0xfff2cc });
    for (var Lq = -1; Lq <= 1; Lq += 2) {
      g.add(box(T, 0.28, 0.18, 0.08, lamp, Lq * 0.7, ride + 1.0, L * 0.42));
    }

    g.userData.kind = mat.body === 'box' || mat.body === 'magazine' || mat.body === 'dump'
      ? 16 : 15; /* HAZMAT or TANKER */
    g.userData.hazmatId = mat.id;
    g.userData.hazmatUn = mat.un;
    g.userData.hazmatName = mat.name;
    g.userData.spill = mat.spill;
    g.userData.hazClass = mat.spill;
    g.userData.patientRate = mat.patientRate != null ? mat.patientRate : 1;
    g.userData.scoreBonus = mat.scoreBonus != null ? mat.scoreBonus : 1;
    return g;
  }

  /** Patient rate-of-worsening for a cargo id (1.0 = gasoline baseline). */
  function patientRate(id) {
    var m = byId(id);
    return (m && m.patientRate != null) ? m.patientRate : 1;
  }

  /** Horror fireball score multiplier for a cargo id. */
  function scoreBonus(id) {
    var m = byId(id);
    return (m && m.scoreBonus != null) ? m.scoreBonus : 1;
  }

  global.AidHazmat = {
    MATERIALS: MATERIALS,
    DIAMOND: DIAMOND,
    byId: byId,
    byUn: byUn,
    pickCargo: pickCargo,
    patientRate: patientRate,
    scoreBonus: scoreBonus,
    placardTexture: placardTexture,
    orangePanelTexture: orangePanelTexture,
    drawPlacardFace: drawPlacardFace,
    pictogramFor: pictogramFor,
    loadFonts: loadFonts,
    buildTruck: buildTruck,
    COUNT: MATERIALS.length,
    UDMH_ID: 24,
    FONT_ID: FONT_ID,
    FONT_ORANGE: FONT_ORANGE
  };
})(window);
