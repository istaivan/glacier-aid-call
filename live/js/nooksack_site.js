/* nooksack_site.js — THE NOOKSACK FALLS HYDROELECTRIC SITE, surveyed.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas, 2026-09-18, with the cover art of his "Tailrace Medley" (two
 * HAER-style photographs: the powerhouse from the river with the tailrace
 * pouring out of the arched outlet under it, and the employee road running
 * up to the front doors past the substation): build the plant at its real
 * coordinates down by the river, not by the road; the employee road out of
 * its front doors west past the substation to the road bank; the
 * three-pole crossbeam structures rising north-west from the substation so
 * one stands on the cliff before the line comes back to the roadside poles
 * at MP 39.5; the wooden penstock from the intake above the falls, past the
 * informal parking on Wells Creek Road where it runs behind the wire fence,
 * into the east end of the plant.
 *
 * WHAT IS SURVEYED (OpenStreetMap, 3DEP, HAER WA-227 via LOC / historic-
 * structures.com, checked 2026-09-18):
 *   powerhouse footprint  way 182274989 "Nooksack Power Plant" 48.90776-88 N,
 *                         121.81417-43 W: 19 x 13.5 m, long axis E-W, on the
 *                         NORTH bank, floor ~412 m, river ~405 m
 *   HAER                  40 x 60 x 29 ft; three concrete walls, the WEST
 *                         wall corrugated iron on frame; round-arched wood
 *                         windows two storeys tall, multi-pane; plank roof,
 *                         tar and gravel, steel Howe trusses; 1906 wood-stave
 *                         44" penstock (iron bands) + 47" steel, through four
 *                         tunnels; 1931: 60" welded steel above grade on a
 *                         new line; head 176 ft (206 after 1931); the 1906
 *                         transformers 150 ft above the powerhouse; 55 kV,
 *                         47 miles to Bellingham
 *   shed / house          ways 1026186653 (10 x 15 m) and 1026186654
 *   substation            transformer node 12989127652 at 48.90783 -121.81528,
 *                         poles 12989127651 / 650 west of it, the line way
 *                         1413421512 into the plant
 *   employee road         ways 1026186655 (the loop at the doors, "private
 *                         driveway"), 955497663, 182277668 west to a
 *                         turnaround at 48.9068 -121.8241; Excelsior Road (way
 *                         5252040) climbs from that bend to SR-542 at MP 39.99,
 *                         the game's PUGET POWER ACCESS sign
 *   falls / parking       waterfall node 1919608290 48.90536 -121.80894; Wells
 *                         Creek Road ends at the parking 48.90547 -121.80839
 *                         (70 m east of the falls, north bank)
 *   elevations (3DEP)     plant 411.9, tailrace 405.4, substation 410.9, shed
 *                         425.6, parking ~470, cliff N of MP 40.0 483.9, road
 *                         MP 40.5 492.5 / 40.0 436.5 / 39.5 405.0
 *
 * WHAT IS INFERRED (and says so): the exact penstock alignment between the
 * intake and the plant (north bank, terrain-following, tunnels where the
 * ground rises over the grade); the intake 25 m above the falls crest (HAER:
 * "about 80 feet above Nooksack Falls"); the corridor structure positions
 * between the substation poles and the roadside at MP 39.5; the fence and
 * parking outline. Nothing here is a real person or a real company mark.
 *
 * Everything is in one module so the renderer's old invented diagonal
 * (render3d `_phGroup`) can step aside when this is loaded: see
 * Renderer.prototype.powerhouseCorridor -> AidNooksackSite.update().
 */
(function (global) {
  'use strict';

  /* ---- the survey ------------------------------------------------------ */
  var FALLS = { lat: 48.90536, lon: -121.80894 };
  var PLANT = { c: { lat: 48.90783, lon: -121.81430 }, len: 19.0, wid: 13.5, floorZ: 411.9, riverZ: 405.4, wallH: 8.8 };
  var SHED  = { c: { lat: 48.90816, lon: -121.81453 }, len: 15.0, wid: 6.5, z: 425.6 };
  var HOUSE = { c: { lat: 48.90830, lon: -121.81429 }, len: 11.0, wid: 8.0, z: 428.0 };
  var SUB   = { c: { lat: 48.90783, lon: -121.81528 }, z: 410.9, w: 24, d: 18 };
  var EMPLOYEE_ROAD = [
    /* the loop at the doors (way 1026186655), then west (955497663, 182277668) */
    [48.908283, -121.81455], [48.908239, -121.814692], [48.90812, -121.814954], [48.908089, -121.814539],
    [48.908114, -121.814419], [48.908172, -121.814373], [48.90822, -121.814386], [48.908276, -121.814451],
    [48.908283, -121.81455], [48.908239, -121.814692], [48.90812, -121.814954], [48.908141, -121.815234],
    [48.908199, -121.815451], [48.908208, -121.815677], [48.908167, -121.815926], [48.90798, -121.816763],
    [48.907996, -121.816564], [48.907987, -121.816369], [48.907976, -121.816103], [48.907934, -121.815518],
    [48.907838, -121.814581]
  ];
  var EMPLOYEE_ROAD_WEST = [
    [48.907838, -121.814581], [48.907934, -121.815518], [48.907976, -121.816103], [48.907996, -121.816564],
    [48.90798, -121.816763], [48.907944, -121.817004], [48.907871, -121.817517], [48.907837, -121.817865],
    [48.907843, -121.818254], [48.907841, -121.818619], [48.907833, -121.818876], [48.907839, -121.819078],
    [48.907871, -121.819233], [48.907935, -121.819388], [48.907793, -121.819426], [48.907682, -121.819491],
    [48.90759, -121.819595], [48.907514, -121.819716], [48.907444, -121.819856], [48.907391, -121.81996],
    [48.907337, -121.820019], [48.90728, -121.820062], [48.907213, -121.820078], [48.907141, -121.820076],
    [48.90699, -121.81999], [48.906837, -121.819919], [48.906713, -121.819898], [48.906608, -121.819933],
    [48.906526, -121.820025], [48.906423, -121.820212], [48.906397, -121.820312], [48.906408, -121.82043],
    [48.906441, -121.820572], [48.90646, -121.820695], [48.906452, -121.820773], [48.9064, -121.820886],
    [48.906346, -121.821057], [48.906349, -121.821194], [48.906379, -121.821366], [48.906472, -121.821752],
    [48.906583, -121.82236], [48.90665, -121.822943], [48.906809, -121.823494]
  ];
  /* EXCELSIOR ROAD (OSM way 5252040): from the bend west of the yard it
   * climbs north-west to SR-542 at MP 39.99 -- the game's own "PUGET POWER
   * ACCESS" side-road sign at MP 40.02. THIS is the employee road's way out;
   * the branch above (182277668) is the old road down toward the bridge site. */
  var EXCELSIOR_ROAD = [
    [48.907935, -121.819388], [48.908015, -121.819512], [48.908092, -121.819669], [48.908211, -121.819943],
    [48.908281, -121.820106], [48.908306, -121.820235], [48.908323, -121.820401], [48.908347, -121.820574],
    [48.908386, -121.820723], [48.908454, -121.820887], [48.908563, -121.821111], [48.90862, -121.82128],
    [48.908655, -121.821497], [48.908675, -121.821717], [48.908716, -121.821836], [48.908777, -121.821948],
    [48.908847, -121.822025], [48.908962, -121.822067]
  ];
  /* the penstock: intake above the falls, north bank, past the parking fence,
   * west and north-west along the bench to the plant's east end. INFERRED
   * alignment between surveyed ends; grade linear from intake to plant. */
  var PENSTOCK = [
    [48.905290, -121.808400], [48.905330, -121.808620], [48.905400, -121.808900], [48.905480, -121.809250],
    [48.905650, -121.809700], [48.905900, -121.810200], [48.906250, -121.810800], [48.906600, -121.811500],
    [48.906950, -121.812300], [48.907350, -121.813200], [48.907650, -121.813900], [48.907820, -121.814180]
  ];
  var INTAKE = { dam: [[48.905230, -121.808330], [48.905420, -121.808460]], gate: { lat: 48.905290, lon: -121.808400 }, z: 474.0 };
  var PARKING = { c: { lat: 48.905520, lon: -121.808380 }, w: 26, d: 18, z: 470.0 };
  var FENCE = [[48.905330, -121.808700], [48.905380, -121.808950], [48.905470, -121.809150], [48.905560, -121.809220]];
  /* three-pole crossbeam structures: substation -> the surveyed poles -> up
   * the north bank -> the MP 40.0 cliff -> down to the roadside at MP 39.5 */
  var CORRIDOR = [
    { lat: 48.907900, lon: -121.815320, h: 14, braced: true },   /* pole 12989127651, at the yard */
    { lat: 48.908030, lon: -121.816180, h: 15, braced: false },  /* pole 12989127650 */
    { lat: 48.908450, lon: -121.817500, h: 17, braced: false },
    { lat: 48.908900, lon: -121.819000, h: 18, braced: true },
    { lat: 48.909400, lon: -121.820600, h: 18, braced: false },
    { lat: 48.909800, lon: -121.822200, h: 19, braced: true },   /* the cliff, north of MP 40.0 */
    { lat: 48.909500, lon: -121.824200, h: 17, braced: false },
    { lat: 48.908600, lon: -121.826300, h: 16, braced: false },
    { lat: 48.907500, lon: -121.828300, h: 15, braced: false },
    { lat: 48.906300, lon: -121.829900, h: 14, braced: true },   /* back beside the road, MP ~39.55, westbound-right */
    { lat: 48.905650, lon: -121.830600, h: 13, braced: false }
  ];

  var T = null;
  var mats = {};
  function mat(key, color, opts) {
    if (mats[key]) return mats[key];
    var o = Object.assign({ color: color, flatShading: true }, opts || {});
    mats[key] = (opts && opts.basic) ? new T.MeshBasicMaterial({ color: color, transparent: !!opts.transparent, opacity: opts.opacity == null ? 1 : opts.opacity, side: T.DoubleSide })
                                     : new T.MeshLambertMaterial(o);
    return mats[key];
  }
  var _box = null;
  function box(w, h, d, m, x, y, z) {
    if (!_box) _box = new T.BoxGeometry(1, 1, 1);
    var b = new T.Mesh(_box, m); b.scale.set(w, h, d); b.position.set(x || 0, y || 0, z || 0); return b;
  }
  function cyl(rt, rb, h, seg, m) { return new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 10), m); }

  /* ---- geography -> world --------------------------------------------- */
  /* The world is ENU from the track's origin (worldFromGeography), possibly
   * mirrored. Rather than assume which, fit a 2x2 map from two stations that
   * bracket the site: exact for a rigid ENU frame, and it says so if not. */
  function makeGeo(R, t) {
    /* PROJECT ONTO THE TRACK, do not fit a plane. A track's world x/y are
     * integrated from its heading, not read from geography (only connectors
     * are worldFromGeography), so a lat/lon -> world affine drifts by tens of
     * metres along the road. Every other placer works in (station, lateral)
     * and so does this: nearest station on the track's own geographic
     * polyline, signed lateral (+ = left of travel, the convention of
     * build_furniture and posAtMetres), then the renderer's posAtMetres.
     * Heights: an absolute 3DEP elevation is placed against the road's own
     * elevation at that station; otherwise the world surface's height. */
    var onBaker = t.id === 'baker_stjoe';
    var lo = onBaker ? 24400 : 0, hi = onBaker ? 28600 : t.length;
    var ref = t.geographicAt((lo + hi) / 2); if (!ref) return null;
    var kx = 111320 * Math.cos(ref.lat * Math.PI / 180), ky = 111320;
    var P = [];
    for (var sM = lo; sM <= hi; sM += t.step) {
      var gg = t.geographicAt(sM); if (!gg) continue;
      P.push({ s: sM, e: (gg.lon - ref.lon) * kx, n: (gg.lat - ref.lat) * ky });
    }
    if (P.length < 3) return null;
    var ws = t.worldSurface;
    function project(lat, lon) {
      var e = (lon - ref.lon) * kx, n = (lat - ref.lat) * ky, best = null, bd = Infinity;
      for (var i = 0; i < P.length - 1; i++) {
        var a = P[i], b = P[i + 1], dx = b.e - a.e, dy = b.n - a.n, L2 = dx * dx + dy * dy || 1e-9;
        var u = Math.max(0, Math.min(1, ((e - a.e) * dx + (n - a.n) * dy) / L2));
        var px = a.e + u * dx, py = a.n + u * dy, d2 = (e - px) * (e - px) + (n - py) * (n - py);
        if (d2 < bd) {
          bd = d2;
          var L = Math.sqrt(L2), tx = dx / L, ty = dy / L;
          /* left of travel = travel rotated 90 deg CCW = (-ty, tx) */
          var left = (e - px) * (-ty) + (n - py) * tx;
          best = { s: a.s + u * (b.s - a.s), lat: left };
        }
      }
      return best;
    }
    function roadZAt(sM) { var i = Math.max(0, Math.min(t.n - 1, Math.round(sM / t.step))); return t.roadZ[i]; }
    return {
      world: function (lat, lon, z) {
        var pr = project(lat, lon);
        var w = R.posAtMetres(pr.s, pr.lat, {});
        var y = (z != null) ? (w.y + (z - roadZAt(pr.s))) : (ws ? ws.height(w.x, w.z) : w.y);
        return { x: w.x, y: y, z: w.z, s: pr.s, lat: pr.lat };
      },
      ground: function (x, z) { return ws ? ws.height(x, z) : 0; },
      /* compass bearing -> world yaw: the road's own heading at the site is
       * the reference; posAtMetres head is atan2(dx, dz) of travel */
      yaw: function (bearingDeg) {
        var sMid = (lo + hi) / 2, b = t.bearingAt(sMid, 1);
        var w = R.posAtMetres(sMid, 0, {});
        if (b == null) return 0;
        /* world yaw increases the same way bearing does if the frame is not
         * mirrored; the game world mirrors x, so it decreases */
        return w.head - (bearingDeg - b) * Math.PI / 180;
      }
    };
  }

  /* ---- pieces ----------------------------------------------------------- */
  function archedWindow(w, h, sill, dark, frame) {
    var g = new T.Group();
    g.add(box(w, h, 0.12, dark, 0, sill + h / 2, 0));
    var cap = cyl(w / 2, w / 2, 0.12, 12, dark); cap.rotation.x = Math.PI / 2; cap.position.set(0, sill + h, 0); g.add(cap);
    /* muntins: two verticals and four horizontals, white */
    for (var i = -1; i <= 1; i += 2) g.add(box(0.06, h, 0.14, frame, i * w / 6, sill + h / 2, 0));
    for (var j = 1; j <= 4; j++) g.add(box(w, 0.06, 0.14, frame, 0, sill + (h * j) / 5, 0));
    g.add(box(w + 0.3, 0.16, 0.2, frame, 0, sill - 0.02, 0));
    return g;
  }
  function powerhouse(year) {
    var g = new T.Group();
    var stucco = mat('ph_wall', 0xd9d3c6), conc = mat('ph_conc', 0x9d9890), dark = mat('ph_glass', 0x1e2a30),
        white = mat('ph_white', 0xf1efe8), roof = mat('ph_roof', 0x3b3a36), iron = mat('ph_iron', 0x8b8f92),
        water = mat('ph_water', 0xdfeff6, { basic: true, transparent: true, opacity: 0.85 });
    var L = PLANT.len, W = PLANT.wid, H = PLANT.wallH, base = PLANT.floorZ - PLANT.riverZ;   /* 6.5 m of substructure */
    /* substructure down to the tailrace, with the arched outlet on the river (south, -z) face */
    g.add(box(L, base, W, conc, 0, base / 2, 0));
    g.add(box(4.2, 3.4, 0.3, mat('ph_arch', 0x101418), -L * 0.18, 1.7, -W / 2 - 0.05));
    var arch = cyl(2.1, 2.1, 0.3, 14, mat('ph_arch', 0x101418)); arch.rotation.x = Math.PI / 2; arch.position.set(-L * 0.18, 3.4, -W / 2 - 0.05); g.add(arch);
    /* the tailrace: white water out of the arch, down the rock to the river */
    for (var k = 0; k < 6; k++) {
      var plume = box(3.6 + k * 0.6, 0.8, 2.2, water, -L * 0.18, 1.2 - k * 0.55, -W / 2 - 1.2 - k * 1.6);
      plume.rotation.x = -0.35; g.add(plume);
    }
    /* the hall */
    var y0 = base;
    g.add(box(L, H, W, stucco, 0, y0 + H / 2, 0));
    /* west wall: corrugated iron on frame (HAER) -- the doors end */
    g.add(box(0.2, H, W + 0.1, iron, -L / 2 - 0.05, y0 + H / 2, 0));
    /* five round-arched two-storey windows on each long wall */
    for (var i = 0; i < 5; i++) {
      var x = -L / 2 + L * (i + 0.5) / 5;
      var ws = archedWindow(2.0, 5.2, y0 + 1.6, dark, white); ws.position.set(x, 0, -W / 2 - 0.02); ws.rotation.y = 0; g.add(ws);
      var wn = archedWindow(2.0, 5.2, y0 + 1.6, dark, white); wn.position.set(x, 0, W / 2 + 0.02); wn.rotation.y = Math.PI; g.add(wn);
    }
    /* east gable: one big arched window; west gable (the front, at the road): door pair under an arched transom + a window */
    var e1 = archedWindow(3.0, 5.6, y0 + 1.8, dark, white); e1.position.set(L / 2 + 0.02, 0, 0); e1.rotation.y = Math.PI / 2; g.add(e1);
    var doors = new T.Group();
    doors.add(box(3.2, 4.6, 0.16, mat('ph_door', 0x5a4a3a), 0, y0 + 2.3, 0));
    doors.add(box(0.08, 4.6, 0.2, white, 0, y0 + 2.3, 0));
    var tr = archedWindow(3.2, 1.2, y0 + 4.6, dark, white); doors.add(tr);
    doors.position.set(-L / 2 - 0.1, 0, -W * 0.2); doors.rotation.y = -Math.PI / 2; g.add(doors);
    var w2 = archedWindow(2.0, 5.0, y0 + 1.6, dark, white); w2.position.set(-L / 2 - 0.1, 0, W * 0.22); w2.rotation.y = -Math.PI / 2; g.add(w2);
    /* cornice band and the low gable roof (plank, tar and gravel) */
    g.add(box(L + 0.6, 0.35, W + 0.6, white, 0, y0 + H - 0.1, 0));
    var pitch = 0.22, half = W / 2 + 0.5, rise = half * pitch;
    var slab = Math.sqrt(half * half + rise * rise);
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      var r = box(L + 0.9, 0.3, slab, roof, 0, y0 + H + rise / 2 + 0.05, sgn * half / 2);
      r.rotation.x = -sgn * Math.atan2(rise, half); g.add(r);
    }
    /* gable infill */
    for (var q = -1; q <= 1; q += 2) {
      var gab = box(0.3, rise, W * 0.6, stucco, q * (L / 2 - 0.1), y0 + H + rise / 2 - 0.15, 0); g.add(gab);
    }
    /* the penstock enters the north wall at the east end, partly below grade */
    var stub = cyl(0.62, 0.62, 3.0, 12, mat('ph_steel', 0x4a4f55)); stub.rotation.x = Math.PI / 2; stub.position.set(L / 2 - 2.4, y0 + 0.9, W / 2 + 1.2); g.add(stub);
    /* chain-link fence along the river edge (the photo) */
    for (var f = -3; f <= 3; f++) g.add(box(0.08, 2.0, 0.08, iron, f * 3.2, 1.0 + base, -W / 2 - 4.5));
    g.add(box(20, 1.8, 0.03, mat('ph_link', 0x9aa0a4, { transparent: true, opacity: 0.35 }), 0, 1.1 + base, -W / 2 - 4.5));
    return g;
  }
  function gableShed(len, wid, h, wallM, roofM) {
    var g = new T.Group();
    g.add(box(len, h, wid, wallM, 0, h / 2, 0));
    var half = wid / 2 + 0.3, rise = half * 0.55, slab = Math.sqrt(half * half + rise * rise);
    for (var s = -1; s <= 1; s += 2) { var r = box(len + 0.6, 0.18, slab, roofM, 0, h + rise / 2, s * half / 2); r.rotation.x = -s * Math.atan2(rise, half); g.add(r); }
    return g;
  }
  function latticeTower(h, steel) {
    var g = new T.Group();
    for (var s = -1; s <= 1; s += 2) {
      g.add(box(0.18, h, 0.18, steel, s * 1.4, h / 2, 0));
      for (var k = 1; k < 6; k++) { var d = box(0.06, 2.4, 0.06, steel, s * 1.4, h * k / 6, 0); d.rotation.z = s * 0.55; g.add(d); }
    }
    g.add(box(3.4, 0.22, 0.22, steel, 0, h - 0.4, 0));
    g.add(box(3.4, 0.16, 0.16, steel, 0, h * 0.72, 0));
    for (var p = -1; p <= 1; p++) { var ins = cyl(0.14, 0.14, 0.9, 8, mat('ins', 0xe8e4d8)); ins.position.set(p * 1.2, h + 0.2, 0); g.add(ins); }
    return g;
  }
  function substation(year) {
    var g = new T.Group();
    var steel = mat('sub_steel', 0x8e9296), grey = mat('sub_can', 0x6f7478), gravel = mat('sub_gravel', 0x8d8579), link = mat('ph_link', 0x9aa0a4, { transparent: true, opacity: 0.35 });
    g.add(box(SUB.w, 0.12, SUB.d, gravel, 0, 0.06, 0));
    /* the 1906 transformer structure was a concrete house; the yard after */
    if (year < 1960) g.add(box(7.3, 5.2, 6.7, mat('ph_conc', 0x9d9890), -6, 2.6, 0));
    else for (var i = -1; i <= 1; i++) { var can = cyl(1.0, 1.0, 2.6, 12, grey); can.position.set(-6 + i * 3.0, 1.3, 0); g.add(can); }
    var t1 = latticeTower(9.5, steel); t1.position.set(4, 0, -4); g.add(t1);
    var t2 = latticeTower(8.0, steel); t2.position.set(4, 0, 4); g.add(t2);
    /* disconnect switches on a low structure */
    g.add(box(6, 0.16, 0.16, steel, -1, 4.2, 0));
    for (var s = -2; s <= 2; s += 2) g.add(box(0.14, 4.2, 0.14, steel, -1 + s * 2.4, 2.1, 0));
    /* fence */
    var posts = [];
    for (var x = -SUB.w / 2; x <= SUB.w / 2; x += 4) posts.push([x, -SUB.d / 2], [x, SUB.d / 2]);
    for (var z = -SUB.d / 2; z <= SUB.d / 2; z += 4) posts.push([-SUB.w / 2, z], [SUB.w / 2, z]);
    posts.forEach(function (p) { g.add(box(0.08, 2.4, 0.08, steel, p[0], 1.2, p[1])); });
    g.add(box(SUB.w, 2.2, 0.03, link, 0, 1.2, -SUB.d / 2)); g.add(box(SUB.w, 2.2, 0.03, link, 0, 1.2, SUB.d / 2));
    g.add(box(0.03, 2.2, SUB.d, link, -SUB.w / 2, 1.2, 0)); g.add(box(0.03, 2.2, SUB.d, link, SUB.w / 2, 1.2, 0));
    /* the tall pole with the crossarm and the yard light at the loop (the photo) */
    var pole = cyl(0.14, 0.18, 13, 8, mat('wood', 0x6b5238)); pole.position.set(-SUB.w / 2 - 3, 6.5, SUB.d / 2 + 2); g.add(pole);
    g.add(box(2.6, 0.14, 0.14, mat('wood', 0x6b5238), -SUB.w / 2 - 3, 11.4, SUB.d / 2 + 2));
    g.add(box(0.9, 0.12, 0.3, steel, -SUB.w / 2 - 2.4, 8.6, SUB.d / 2 + 2));
    return g;
  }
  function threePoleFrame(h, braced) {
    var g = new T.Group();
    var wood = mat('wood', 0x6b5238), dark = mat('wood_dark', 0x4e3a28), ins = mat('ins', 0xe8e4d8);
    for (var i = -1; i <= 1; i++) { var pole = cyl(0.15, 0.20, h, 8, wood); pole.position.set(i * 3.2, h / 2, 0); g.add(pole); }
    /* two crossbeams; the upper carries the phases */
    g.add(box(8.4, 0.28, 0.28, dark, 0, h - 1.0, 0));
    g.add(box(8.4, 0.24, 0.24, dark, 0, h - 3.2, 0));
    for (var p = -1; p <= 1; p++) { var s = cyl(0.13, 0.13, 0.9, 8, ins); s.position.set(p * 2.7, h - 0.45, 0); g.add(s); }
    if (braced) for (var q = -1; q <= 1; q += 2) { var b = box(0.12, 3.6, 0.12, dark, q * 1.6, h - 2.6, 0); b.rotation.z = q * 0.7; g.add(b); }
    g.userData.armY = h - 0.9;
    return g;
  }

  /* ---- polylines --------------------------------------------------------- */
  function ribbon(geo, pts, width, m, lift, zAt) {
    var pos = [], col = null;
    var W = [];
    for (var i = 0; i < pts.length; i++) W.push(geo.world(pts[i][0], pts[i][1], zAt ? zAt(i) : null));
    var gm = new T.BufferGeometry(), arr = [];
    for (var j = 0; j < W.length - 1; j++) {
      var a = W[j], b = W[j + 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
      var nx = -dz / L * width / 2, nz = dx / L * width / 2;
      var ay = a.y + lift, by = b.y + lift;
      arr.push(a.x + nx, ay, a.z + nz, b.x + nx, by, b.z + nz, b.x - nx, by, b.z - nz,
               a.x + nx, ay, a.z + nz, b.x - nx, by, b.z - nz, a.x - nx, ay, a.z - nz);
    }
    gm.setAttribute('position', new T.BufferAttribute(new Float32Array(arr), 3));
    gm.computeVertexNormals();
    return new T.Mesh(gm, m);
  }
  function penstock(geo, year) {
    var g = new T.Group();
    var wood = mat('ps_wood', 0x7a5c3c), band = mat('ps_band', 0x2b2b2b), steel = mat('ps_steel', 0x4a4f55), rock = mat('ps_rock', 0x55524c), timber = mat('wood_dark', 0x4e3a28);
    var steelEra = year >= 1931;
    var r = steelEra ? 0.76 : 0.56;   /* 60" welded steel after 1931; 44" wood stave before */
    var n = PENSTOCK.length;
    /* linear grade from the intake to the plant floor */
    var pts = [];
    for (var i = 0; i < n; i++) {
      var u = i / (n - 1), zAbs = INTAKE.z + (PLANT.floorZ + 1.0 - INTAKE.z) * u;
      var w = geo.world(PENSTOCK[i][0], PENSTOCK[i][1], zAbs);
      w.ground = geo.ground(w.x, w.z);
      pts.push(w);
    }
    for (var j = 0; j < n - 1; j++) {
      var a = pts[j], b = pts[j + 1];
      var dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var buried = (a.ground - a.y > 2.5) && (b.ground - b.y > 2.5);
      if (buried) {
        /* in one of the tunnels: portals at each end where the pipe meets rock */
        var pa = box(3.2, 3.6, 1.2, rock, 0, 1.8, 0); pa.position.set(a.x, a.y - 0.6, a.z); pa.lookAt(b.x, a.y - 0.6, b.z); g.add(pa);
        continue;
      }
      var seg = cyl(r, r, L, 12, steelEra ? steel : wood);
      seg.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + r, (a.z + b.z) / 2);
      seg.lookAt(b.x, b.y + r, b.z); seg.rotateX(Math.PI / 2);
      g.add(seg);
      /* iron bands on the wood; cradles under either */
      var count = Math.max(1, Math.floor(L / 6));
      for (var k = 0; k < count; k++) {
        var v = (k + 0.5) / count, cx = a.x + dx * v, cy = a.y + dy * v, cz = a.z + dz * v;
        var gy = geo.ground(cx, cz);
        var cradle = box(2.0, Math.max(0.4, cy - gy + 0.2), 0.5, timber, 0, 0, 0);
        cradle.position.set(cx, (cy + gy) / 2 + 0.1, cz); cradle.lookAt(b.x, (cy + gy) / 2 + 0.1, b.z); g.add(cradle);
        if (!steelEra) {
          for (var bnd = 0; bnd < 3; bnd++) {
            var vv = (k + (bnd + 0.5) / 3) / count;
            var ring = cyl(r + 0.05, r + 0.05, 0.08, 12, band);
            ring.position.set(a.x + dx * vv, a.y + dy * vv + r, a.z + dz * vv); ring.lookAt(b.x, b.y + r, b.z); ring.rotateX(Math.PI / 2); g.add(ring);
          }
        }
      }
    }
    /* the wood-stave relic beside the parking, still there in the HAER photographs of the 1980s */
    if (steelEra) {
      var ra = pts[2], rb = pts[3];
      var relic = cyl(0.56, 0.56, 14, 12, wood); relic.position.set((ra.x + rb.x) / 2 + 2.5, ra.ground + 0.6, (ra.z + rb.z) / 2 + 1.5); relic.lookAt(rb.x + 2.5, ra.ground + 0.6, rb.z + 1.5); relic.rotateX(Math.PI / 2); g.add(relic);
    }
    return g;
  }
  function intakeAndFalls(geo, year) {
    var g = new T.Group();
    var wood = mat('ps_wood', 0x7a5c3c), conc = mat('ph_conc', 0x9d9890), water = mat('ph_water', 0xdfeff6, { basic: true, transparent: true, opacity: 0.85 }),
        wire = mat('fence_wire', 0x777777), gravel = mat('sub_gravel', 0x8d8579), post = mat('wood_dark', 0x4e3a28);
    /* the log dam across the river, 25 m above the crest, on concrete piers */
    var a = geo.world(INTAKE.dam[0][0], INTAKE.dam[0][1], INTAKE.z - 0.4), b = geo.world(INTAKE.dam[1][0], INTAKE.dam[1][1], INTAKE.z - 0.4);
    var L = Math.hypot(b.x - a.x, b.z - a.z);
    var log = cyl(0.6, 0.6, L, 10, wood); log.position.set((a.x + b.x) / 2, a.y, (a.z + b.z) / 2); log.lookAt(b.x, a.y, b.z); log.rotateX(Math.PI / 2); g.add(log);
    var pierA = box(1.6, 3.0, 1.6, conc, 0, 0, 0); pierA.position.set(a.x, a.y - 0.6, a.z); g.add(pierA);
    var pierB = box(1.6, 3.0, 1.6, conc, 0, 0, 0); pierB.position.set(b.x, b.y - 0.6, b.z); g.add(pierB);
    /* the intake: two gates in rock behind concrete wing walls on the north bank */
    var gt = geo.world(INTAKE.gate.lat, INTAKE.gate.lon, INTAKE.z); var gate = box(4.0, 3.2, 3.0, conc, 0, 0, 0); gate.position.set(gt.x, gt.y + 1.0, gt.z); g.add(gate);
    /* the falls: a white curtain from the crest down to the pool */
    var fc = geo.world(FALLS.lat, FALLS.lon, INTAKE.z - 3); var fall = box(9, 26, 2.2, water, 0, 0, 0); fall.position.set(fc.x, fc.y - 13, fc.z); g.add(fall);
    var mist = box(16, 6, 8, mat('mist', 0xffffff, { basic: true, transparent: true, opacity: 0.35 }), 0, 0, 0); mist.position.set(fc.x, fc.y - 26, fc.z); g.add(mist);
    /* the informal parking on Wells Creek Road and the wire fence on the falls side */
    var pc = geo.world(PARKING.c.lat, PARKING.c.lon, PARKING.z); var pad = box(PARKING.w, 0.15, PARKING.d, gravel, 0, 0, 0); pad.position.set(pc.x, pc.y + 0.05, pc.z); g.add(pad);
    for (var i = 0; i < FENCE.length; i++) {
      var p = geo.world(FENCE[i][0], FENCE[i][1]); var fp = box(0.1, 1.5, 0.1, post, 0, 0, 0); fp.position.set(p.x, p.y + 0.75, p.z); g.add(fp);
      if (i < FENCE.length - 1) {
        var q = geo.world(FENCE[i + 1][0], FENCE[i + 1][1]), d = Math.hypot(q.x - p.x, q.z - p.z);
        for (var w = 0; w < 3; w++) { var s = box(0.02, 0.02, d, wire, 0, 0, 0); s.position.set((p.x + q.x) / 2, (p.y + q.y) / 2 + 0.5 + w * 0.45, (p.z + q.z) / 2); s.lookAt(q.x, (p.y + q.y) / 2 + 0.5 + w * 0.45, q.z); g.add(s); }
      }
    }
    /* a warning board at the fence, era-blank (no agency mark) */
    var sb = geo.world(FENCE[1][0], FENCE[1][1]); var board = box(0.9, 0.6, 0.05, mat('sign_y', year < 1980 ? 0xe8d9a0 : 0xf2d24b), 0, 0, 0); board.position.set(sb.x, sb.y + 1.7, sb.z); g.add(board);
    return g;
  }
  function parkedCars(geo, year) {
    var g = new T.Group();
    if (!global.AidCars || !global.AidEra) return g;
    var era = global.AidEra.list ? null : null;
    var E = { year: year, decade: Math.floor(year / 10) * 10 };
    var spots = [[48.908150, -121.814520, 300], [48.908240, -121.814760, 300], [48.908090, -121.814980, 20]];
    for (var i = 0; i < spots.length; i++) {
      try {
        var car = global.AidCars.build(T, i === 2 ? 2 : 0, E, null, i + 3);
        var w = geo.world(spots[i][0], spots[i][1]);
        car.position.set(w.x, w.y + 0.05, w.z); car.rotation.y = geo.yaw(spots[i][2]); g.add(car);
      } catch (e) { /* a car is decoration; never a fault */ }
    }
    return g;
  }
  function corridor(geo, year) {
    var g = new T.Group();
    var ties = [];
    for (var i = 0; i < CORRIDOR.length; i++) {
      var c = CORRIDOR[i], w = geo.world(c.lat, c.lon), h = c.h;
      var f = threePoleFrame(h, c.braced);
      f.position.set(w.x, w.y, w.z);
      /* face along the line: toward the next structure */
      var nx = CORRIDOR[Math.min(CORRIDOR.length - 1, i + 1)], px = CORRIDOR[Math.max(0, i - 1)];
      var wn = geo.world(nx.lat, nx.lon), wp = geo.world(px.lat, px.lon);
      f.rotation.y = Math.atan2(wn.x - wp.x, wn.z - wp.z) + Math.PI / 2;
      g.add(f);
      ties.push({ x: w.x, y: w.y + f.userData.armY, z: w.z, yaw: f.rotation.y });
    }
    var wire = mat('wire', 0x3a3a38, { basic: true });
    for (var j = 0; j < ties.length - 1; j++) {
      var a = ties[j], b = ties[j + 1];
      var span = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1, sag = Math.min(3.5, span * 0.03);
      for (var ph = -1; ph <= 1; ph++) {
        var ox = Math.cos(a.yaw) * ph * 2.7, oz = -Math.sin(a.yaw) * ph * 2.7;
        var pts = [];
        for (var q = 0; q <= 6; q++) { var v = q / 6; pts.push(new T.Vector3(a.x + (b.x - a.x) * v + ox, a.y + (b.y - a.y) * v - sag * 4 * v * (1 - v), a.z + (b.z - a.z) * v + oz)); }
        g.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x3a3a38 })));
      }
    }
    return g;
  }

  /* ---- assembly --------------------------------------------------------- */
  function buildSite(R, t, year) {
    T = global.THREE;
    var geo = makeGeo(R, t);
    if (!geo) return null;
    global.AidNooksackSite._geo = geo;   /* for the probe's --eval */
    var g = new T.Group();
    g.name = 'nooksack_site';
    /* the powerhouse, long axis east-west (OSM), doors at the west end */
    var ph = powerhouse(year); var pw = geo.world(PLANT.c.lat, PLANT.c.lon, PLANT.riverZ); ph.position.set(pw.x, pw.y, pw.z); ph.rotation.y = geo.yaw(90); g.add(ph);
    var sh = gableShed(SHED.len, SHED.wid, 3.2, mat('shed_wall', 0xf1efe8), mat('ph_roof', 0x3b3a36)); var sw = geo.world(SHED.c.lat, SHED.c.lon, SHED.z); sh.position.set(sw.x, sw.y, sw.z); sh.rotation.y = geo.yaw(90); g.add(sh);
    if (year >= 1906) { var ho = gableShed(HOUSE.len, HOUSE.wid, 3.0, mat('house_wall', 0xd6cfbe), mat('house_roof', 0x4a3a2c)); var hw = geo.world(HOUSE.c.lat, HOUSE.c.lon, HOUSE.z); ho.position.set(hw.x, hw.y, hw.z); ho.rotation.y = geo.yaw(45); g.add(ho); }
    var su = substation(year); var suw = geo.world(SUB.c.lat, SUB.c.lon, SUB.z); su.position.set(suw.x, suw.y, suw.z); su.rotation.y = geo.yaw(90); g.add(su);
    /* the employee road: the loop at the doors and the climb west, gravel */
    var gravel = mat('road_gravel', 0x8a8172);
    g.add(ribbon(geo, EMPLOYEE_ROAD, 4.2, gravel, 0.06));
    g.add(ribbon(geo, EMPLOYEE_ROAD_WEST, 3.8, gravel, 0.06));
    g.add(ribbon(geo, EXCELSIOR_ROAD, 4.0, gravel, 0.06));
    g.add(parkedCars(geo, year));
    g.add(penstock(geo, year));
    g.add(intakeAndFalls(geo, year));
    g.add(corridor(geo, year));
    return g;
  }

  /* called by the renderer where the invented diagonal used to be built */
  function update(R, state, t, year) {
    if (!t || (t.id !== 'baker_stjoe' && t.id !== 'wellscreek_rd') || !t.worldSurface) { if (R._nsGroup) R._nsGroup.visible = false; return false; }
    var here = state.distance || 0, centre = 26400;
    if (t.id === 'baker_stjoe' && Math.abs(here - centre) > 3600) { if (R._nsGroup) R._nsGroup.visible = false; return true; }
    if (!R._nsGroup || R._nsYear !== year || R._nsTrack !== t) {
      if (R._nsGroup) { R.scene.remove(R._nsGroup); }
      var g = buildSite(R, t, year);
      if (!g) return false;
      R.scene.add(g); R._nsGroup = g; R._nsYear = year; R._nsTrack = t;
    }
    R._nsGroup.visible = true;
    return true;
  }

  global.AidNooksackSite = { update: update, SURVEY: { PLANT: PLANT, SUB: SUB, FALLS: FALLS, INTAKE: INTAKE, PARKING: PARKING, CORRIDOR: CORRIDOR, PENSTOCK: PENSTOCK } };
})(window);
