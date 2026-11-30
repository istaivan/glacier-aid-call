/* trees.js — the forest, at the size it really is, species by species.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * ---------------------------------------------------------------------------
 * WHY THIS FILE WAS REWRITTEN
 *
 * Douglas: "there are super huge simplified trees as the only trees."
 *
 * Both halves of that were true and they had different causes.
 *
 * SUPER HUGE was arithmetic, and it is worth writing down because it is the
 * kind of mistake that looks right in the source. The old geometry was built
 * at UNIT HEIGHT (H = 1.0) with a crown radius written as a small decimal --
 * `r: 0.30` for a Douglas fir. That reads like "thirty centimetres" and it is
 * nothing of the sort: it is thirty per cent OF THE TREE'S OWN HEIGHT, because
 * the geometry it multiplies is a unit-height cone. Placement then did
 *
 *     d.scale.set(h * (0.85 + r1 * 0.3), h, h * (0.85 + r2 * 0.3));
 *
 * -- the SAME height figure on all three axes. So a 30 m Douglas fir was
 * drawn 30 m tall and, after the 1.35 tier multiplier, very nearly 25 M WIDE.
 * A real one of that height carries a crown about 6 m across. Every tree in
 * the game was roughly four times too fat, which at road speed reads as a
 * handful of enormous green blobs rather than a forest.
 *
 * The fix is to stop expressing crown size as a fraction of height at all.
 * Geometry is now normalised to unit height AND unit radius, and each species
 * carries a CROWN RADIUS IN METRES that is independent of its height. The two
 * are sampled separately, so a tall narrow hemlock and a short broad maple are
 * different shapes rather than the same shape at two sizes.
 *
 * THE ONLY TREES was the species table: nine entries, one geometry each, and
 * selection by elevation alone. So SR-542 above Glacier and the Fraser delta
 * outside Richmond were planted from the same four-species pool, and every
 * Douglas fir in the world was the identical mesh.
 *
 * Now: twenty-six species across Washington and British Columbia, each with
 * two to four distinct models, chosen by REGION as well as elevation --
 * because the thing that tells you where you are is not how high you are, it
 * is whether you are looking at a Cascade hemlock slope, a Nooksack river-bar
 * cottonwood stand, a dairy-country poplar windbreak or a Vancouver street.
 *
 * ---------------------------------------------------------------------------
 * ZONATION still does most of the work on the mountain. SR-542 climbs through
 * every Pacific Northwest band in fifty miles and the corridor carries real
 * USGS elevation for every station, so the bands come out of the data:
 *
 *   below ~600 m   LOWLAND      Douglas fir, western red cedar, grand fir,
 *                               western hemlock, with red alder, big-leaf
 *                               maple and black cottonwood in the bottoms
 *   600 - 1100 m   MONTANE      western hemlock, Pacific silver fir, western
 *                               white pine; tall, narrow, dark
 *   1100 - 1400 m  SUBALPINE    mountain hemlock, subalpine fir, Alaska yellow
 *                               cedar: short, sharply spired, standing apart
 *   above ~1400 m  TREELINE     krummholz, thinning to nothing by Artist Point
 *
 * Everything is instanced: one draw call per species VARIANT per rebuild.
 * Placement is a seeded hash, so the same forest appears every run on every
 * machine and never shimmers between frames.
 */
(function (global) {
  'use strict';

  var T = null;

  /* --- REGIONS -------------------------------------------------------------
   *
   * Which flora community a piece of road is standing in. Elevation alone
   * cannot answer this: Ferndale, Richmond and Sedro-Woolley are all within
   * thirty metres of sea level and none of them looks like the others.
   *
   * A station may belong to several -- a river bar in farm country is both --
   * so these are tested as a set rather than as an enum. */
  var REG = {
    CASCADE:  1,    // the Mount Baker corridor: managed and wild conifer forest
    LOWLAND:  2,    // western Whatcom / Skagit forest and second growth
    RIPARIAN: 4,    // river bars and wet bottoms: alder, cottonwood, willow
    FARM:     8,    // dairy country -- hedgerows and planted windbreaks
    DELTA:   16,    // Fraser lowland and Richmond: peat, dyke willow, poplar
    URBAN:   32,    // Bellingham, Everett, Surrey, Vancouver street planting
    COASTAL: 64     // Chuckanut, Samish, the Salish shoreline bluffs
  };

  /* --- SPECIES -------------------------------------------------------------
   *
   * `h`      real height range, metres
   * `crown`  real crown RADIUS range, metres. Never a fraction of height.
   * `form`   which builder draws it
   * `reg`    bitmask of the regions it belongs to
   * `z`      elevation window, metres
   * `models` how many distinct geometries to generate for it
   *
   * Heights and crown widths are the ordinary mature range for these species
   * on this coast, not record specimens. A 70 m Douglas fir exists; almost
   * none of the ones beside a highway are, because the highway corridor is
   * second growth. */
  /* MODEL VARIANTS PER SPECIES -- FIRST TRANCHE OF THE 16x ENRICHMENT
   * (v6.97). Douglas asked for a 16:1 increase in vehicle, tree, plant and
   * grass variety, "and make full proper use of them so they actually appear
   * in the game". Vested in stages rather than in one jump, because the
   * second half of that sentence is the hard half.
   *
   * WHY THIS AXIS IS CHEAP, which is what makes the tranche safe: a variant
   * costs one material and one geometry, but NOT a texture. foliageTile() is
   * keyed on (colour, kind, seed) and every species passes colour 0xffffff,
   * so the tiles are SHARED across all thirty species by form and variant
   * index. Raising `models` multiplies the meshes, not the texture memory --
   * which matters on a project that ships a LOW_RAM_SHIP_PLAYBOOK.
   *
   * Tranche 2 (v7.03): x1.9 again, floor 6, ceiling 20. 231 -> 429 variants. The ceiling is
   * deliberate; going straight to 16x on every species would be ~1200 meshes
   * with no measurement in place to say whether they ever reach the road.
   * harness_land now counts DISTINCT MODELS ACTUALLY PLACED per era, so the
   * next tranche can be justified by what a player sees rather than by what
   * the table declares. */
  var SPECIES = [
    /* ---- lowland and montane conifer ----------------------------------- */
    { id: 'douglas_fir', name: 'DOUGLAS FIR', form: 'conifer',
      reg: REG.CASCADE | REG.LOWLAND | REG.COASTAL, z: [-20, 1050],
      h: [26, 48], crown: [2.6, 4.6], spire: 0.50, tiers: 4, models: 20,
      colour: 0x21361f, trunk: 0x3a2b1e, deciduous: false },
    { id: 'red_cedar', name: 'WESTERN RED CEDAR', form: 'conifer',
      reg: REG.CASCADE | REG.LOWLAND | REG.RIPARIAN, z: [-20, 900],
      h: [20, 40], crown: [3.0, 5.4], spire: 0.34, tiers: 4, models: 17,
      colour: 0x27402a, trunk: 0x4a3324, deciduous: false },
    { id: 'western_hemlock', name: 'WESTERN HEMLOCK', form: 'conifer',
      reg: REG.CASCADE | REG.LOWLAND | REG.COASTAL, z: [-20, 1150],
      h: [22, 42], crown: [2.2, 3.8], spire: 0.66, tiers: 4, models: 17,
      colour: 0x1d3220, trunk: 0x3a2b20, deciduous: false, droop: true },
    { id: 'grand_fir', name: 'GRAND FIR', form: 'conifer',
      reg: REG.LOWLAND | REG.CASCADE, z: [-20, 750],
      h: [22, 40], crown: [2.4, 4.0], spire: 0.62, tiers: 4, models: 11,
      colour: 0x24401f, trunk: 0x3d3024, deciduous: false },
    { id: 'sitka_spruce', name: 'SITKA SPRUCE', form: 'conifer',
      reg: REG.COASTAL | REG.RIPARIAN, z: [-20, 400],
      h: [26, 46], crown: [3.0, 5.0], spire: 0.58, tiers: 5, models: 11,
      colour: 0x22402c, trunk: 0x4a3a2c, deciduous: false },
    { id: 'white_pine', name: 'WESTERN WHITE PINE', form: 'conifer',
      reg: REG.CASCADE, z: [500, 1250],
      h: [20, 38], crown: [2.4, 4.2], spire: 0.48, tiers: 3, models: 11,
      colour: 0x2b4128, trunk: 0x453427, deciduous: false },
    { id: 'silver_fir', name: 'PACIFIC SILVER FIR', form: 'conifer',
      reg: REG.CASCADE, z: [600, 1300],
      h: [18, 32], crown: [1.8, 3.2], spire: 0.76, tiers: 5, models: 17,
      colour: 0x22391f, trunk: 0x3d2f22, deciduous: false },

    /* ---- subalpine ------------------------------------------------------ */
    { id: 'mountain_hemlock', name: 'MOUNTAIN HEMLOCK', form: 'conifer',
      reg: REG.CASCADE, z: [1050, 1550],
      h: [9, 22], crown: [1.3, 2.6], spire: 0.84, tiers: 4, models: 17,
      colour: 0x1b2e22, trunk: 0x382c22, deciduous: false, droop: true },
    { id: 'subalpine_fir', name: 'SUBALPINE FIR', form: 'conifer',
      reg: REG.CASCADE, z: [1050, 1650],
      h: [7, 18], crown: [0.9, 1.9], spire: 0.93, tiers: 5, models: 17,
      colour: 0x203424, trunk: 0x36291f, deciduous: false },
    { id: 'yellow_cedar', name: 'ALASKA YELLOW CEDAR', form: 'conifer',
      reg: REG.CASCADE, z: [1000, 1500],
      h: [9, 21], crown: [1.2, 2.4], spire: 0.72, tiers: 4, models: 11,
      colour: 0x2c4030, trunk: 0x4b3d2e, deciduous: false, droop: true },
    { id: 'engelmann_spruce', name: 'ENGELMANN SPRUCE', form: 'conifer',
      reg: REG.CASCADE, z: [1050, 1500],
      h: [10, 24], crown: [1.4, 2.7], spire: 0.80, tiers: 5, models: 11,
      colour: 0x24382c, trunk: 0x3e3226, deciduous: false },
    { id: 'shore_pine', name: 'LODGEPOLE / SHORE PINE', form: 'conifer',
      reg: REG.CASCADE | REG.DELTA | REG.COASTAL, z: [-20, 1400],
      h: [8, 20], crown: [1.6, 3.2], spire: 0.40, tiers: 3, models: 17,
      colour: 0x2f4526, trunk: 0x4a3a28, deciduous: false, gnarl: true },
    { id: 'krummholz', name: 'KRUMMHOLZ', form: 'krummholz',
      reg: REG.CASCADE, z: [1350, 2200],
      h: [1.2, 3.2], crown: [1.1, 2.4], spire: 0.20, tiers: 2, models: 17,
      colour: 0x2a3a28, trunk: 0x3a3128, deciduous: false },

    /* ---- broadleaf ------------------------------------------------------ */
    { id: 'red_alder', name: 'RED ALDER', form: 'broadleaf',
      reg: REG.RIPARIAN | REG.LOWLAND | REG.CASCADE, z: [-20, 800],
      h: [13, 24], crown: [2.6, 4.4], spire: 0.18, tiers: 1, models: 17,
      colour: 0x4e6b32, trunk: 0x7d7a60, deciduous: true, autumn: 0x9c8c3e },
    { id: 'bigleaf_maple', name: 'BIG-LEAF MAPLE', form: 'broadleaf',
      reg: REG.LOWLAND | REG.RIPARIAN | REG.CASCADE, z: [-20, 700],
      h: [14, 28], crown: [4.0, 7.5], spire: 0.10, tiers: 1, models: 17,
      colour: 0x577331, trunk: 0x5c4a33, deciduous: true, autumn: 0xd0a02c,
      broad: true },
    { id: 'cottonwood', name: 'BLACK COTTONWOOD', form: 'broadleaf',
      reg: REG.RIPARIAN | REG.DELTA | REG.FARM, z: [-20, 500],
      h: [22, 40], crown: [4.0, 7.5], spire: 0.30, tiers: 1, models: 17,
      colour: 0x53733a, trunk: 0x6a6252, deciduous: true, autumn: 0xc8b03a,
      narrow: true },
    { id: 'paper_birch', name: 'PAPER BIRCH', form: 'broadleaf',
      reg: REG.DELTA | REG.LOWLAND | REG.URBAN, z: [-20, 700],
      h: [11, 21], crown: [2.0, 3.6], spire: 0.24, tiers: 1, models: 11,
      colour: 0x6a8438, trunk: 0xcfcabc, deciduous: true, autumn: 0xdcc24a },
    { id: 'oregon_ash', name: 'OREGON ASH', form: 'broadleaf',
      reg: REG.RIPARIAN | REG.FARM | REG.DELTA, z: [-20, 350],
      h: [12, 22], crown: [3.2, 5.4], spire: 0.14, tiers: 1, models: 11,
      colour: 0x5b7538, trunk: 0x6c6152, deciduous: true, autumn: 0xc0b04a },
    { id: 'madrone', name: 'PACIFIC MADRONE', form: 'broadleaf',
      reg: REG.COASTAL, z: [-20, 300],
      h: [7, 17], crown: [2.2, 4.2], spire: 0.08, tiers: 1, models: 17,
      colour: 0x40632f, trunk: 0x9a4a2c, deciduous: false, lean: true },
    { id: 'bitter_cherry', name: 'BITTER CHERRY', form: 'broadleaf',
      reg: REG.LOWLAND | REG.RIPARIAN | REG.FARM, z: [-20, 700],
      h: [6, 14], crown: [1.5, 2.8], spire: 0.18, tiers: 1, models: 11,
      colour: 0x5c7a3a, trunk: 0x54413a, deciduous: true, autumn: 0xc06a3a },
    { id: 'cascara', name: 'CASCARA', form: 'broadleaf',
      reg: REG.LOWLAND | REG.RIPARIAN, z: [-20, 600],
      h: [5, 11], crown: [1.3, 2.4], spire: 0.16, tiers: 1, models: 11,
      colour: 0x4f7038, trunk: 0x5a4c3c, deciduous: true, autumn: 0xc2a83c },
    { id: 'pacific_dogwood', name: 'PACIFIC DOGWOOD', form: 'broadleaf',
      reg: REG.LOWLAND | REG.CASCADE, z: [-20, 700],
      h: [5, 12], crown: [1.6, 2.8], spire: 0.10, tiers: 1, models: 11,
      colour: 0x4c6d38, trunk: 0x5e5040, deciduous: true, autumn: 0xb8503c },
    { id: 'willow', name: 'PACIFIC WILLOW', form: 'broadleaf',
      reg: REG.RIPARIAN | REG.DELTA | REG.FARM, z: [-20, 400],
      h: [5, 13], crown: [2.0, 3.6], spire: 0.06, tiers: 1, models: 17,
      colour: 0x6a8442, trunk: 0x5f5443, deciduous: true, autumn: 0xc4bc50,
      weep: true },

    /* ---- planted: the farm and the street ------------------------------- */
    /* THE POPLAR WINDBREAK is the single most characteristic planted tree of
     * this dairy country -- a dead-straight file of Lombardy poplars along a
     * field edge, visible for miles across the Nooksack and Fraser flats.
     * Drawn as a species so the placer can put them in a LINE rather than
     * scattering them, which is the whole point of a windbreak. */
    { id: 'lombardy_poplar', name: 'LOMBARDY POPLAR', form: 'columnar',
      reg: REG.FARM | REG.DELTA, z: [-20, 300],
      h: [16, 28], crown: [1.1, 1.9], spire: 0.20, tiers: 1, models: 11,
      colour: 0x577a36, trunk: 0x6a6050, deciduous: true, autumn: 0xd2be44,
      row: true },
    { id: 'orchard_apple', name: 'ORCHARD APPLE', form: 'broadleaf',
      reg: REG.FARM, z: [-20, 250],
      h: [3.2, 5.0], crown: [1.4, 2.3], spire: 0.06, tiers: 1, models: 11,
      colour: 0x4f6d34, trunk: 0x54473a, deciduous: true, autumn: 0xb8a03c,
      row: true },
    { id: 'street_maple', name: 'STREET MAPLE', form: 'broadleaf',
      reg: REG.URBAN, z: [-20, 300],
      h: [8, 15], crown: [2.4, 3.8], spire: 0.08, tiers: 1, models: 11,
      colour: 0x4d7034, trunk: 0x50453c, deciduous: true, autumn: 0xd07a2c,
      row: true },
    /* Vancouver's ornamental cherries are a genuine landmark of the Oak Street
     * and Granville approaches, and in April they are the loudest thing on the
     * road. Bloom is handled by setSeason(). */
    { id: 'street_cherry', name: 'ORNAMENTAL CHERRY', form: 'broadleaf',
      reg: REG.URBAN, z: [-20, 300],
      h: [6, 11], crown: [2.0, 3.4], spire: 0.06, tiers: 1, models: 11,
      colour: 0x4a6a36, trunk: 0x4c3f38, deciduous: true, autumn: 0xc2683c,
      bloom: 0xe8b8cc, bloomMonths: [4], row: true },

    /* ---- dead standing --------------------------------------------------
     * A grey snag with its top gone is as much a part of this forest as any
     * living tree, and it is the cheapest possible way to break up a stand of
     * identical green cones. */
    { id: 'snag', name: 'SNAG', form: 'snag',
      reg: REG.CASCADE | REG.LOWLAND | REG.RIPARIAN, z: [-20, 1400],
      h: [6, 22], crown: [0.5, 1.3], spire: 0.30, tiers: 1, models: 17,
      colour: 0x6b6455, trunk: 0x6b6455, deciduous: false },

    /* ---- understorey saplings -------------------------------------------
     * What fills the space between the trunks. Without these a forest at
     * CORRECT scale reads as a set of poles standing in a field, because the
     * old oversized crowns were doing the job of hiding the gaps. */
    { id: 'sapling_conifer', name: 'CONIFER SAPLING', form: 'conifer',
      reg: REG.CASCADE | REG.LOWLAND | REG.COASTAL, z: [-20, 1350],
      h: [1.4, 5.0], crown: [0.25, 0.85], spire: 0.62, tiers: 3, models: 17, sapling: true,
      colour: 0x2c4526, trunk: 0x3d3024, deciduous: false },
    { id: 'sapling_broadleaf', name: 'BROADLEAF SAPLING', form: 'broadleaf',
      reg: REG.RIPARIAN | REG.LOWLAND | REG.FARM | REG.DELTA, z: [-20, 800],
      h: [1.6, 4.6], crown: [0.4, 1.1], spire: 0.10, tiers: 1, models: 17,
      colour: 0x5d7c38, trunk: 0x60543f, deciduous: true, autumn: 0xc0a840 }
  ];

  /* Band boundaries in metres, kept because the renderer and the harnesses
   * both read them. Density is trees per station per side, and it is much
   * higher than it was: a correctly-sized tree occupies about a fifth of the
   * screen area the old oversized one did, so the same visual density needs
   * several times the count. */
  var BANDS = [
    { id: 'lowland', lo: -20, hi: 600, density: 1.00 },
    { id: 'montane', lo: 600, hi: 1100, density: 0.94 },
    { id: 'subalpine', lo: 1100, hi: 1400, density: 0.52 },
    { id: 'treeline', lo: 1400, hi: 3000, density: 0.14 }
  ];

  function bandFor(elevM) {
    for (var i = 0; i < BANDS.length; i++) {
      if (elevM < BANDS[i].hi) return i;
    }
    return BANDS.length - 1;
  }

  /* --- WHICH COMMUNITY IS THIS ROAD IN? ------------------------------------
   *
   * Stage id first, because it is the strongest signal we have and it is
   * exact: the Fraser delta is not the Cascade crest and no elevation test
   * will ever tell them apart. Then milepost bands within a stage, then
   * elevation, then how far the ground has fallen beside the road -- which is
   * what marks a river bottom.
   *
   * Returns a REG bitmask. */
  function regionFor(stageId, mp, elevM, groundDrop) {
    var m = 0;
    switch (stageId) {
      case 'baker_stjoe':
        /* Artist Point down to about Maple Falls is national forest; below
         * that the valley opens into farmed bottom land, and the last few
         * miles into Bellingham are town. */
        if (mp > 22.89) m |= REG.CASCADE;
        else if (mp > 8) m |= REG.LOWLAND | REG.FARM;
        else m |= REG.URBAN | REG.LOWLAND;
        break;
      case 'nooksack_sr9':
      case 'everson_north':
      case 'sumas_north':
        m |= REG.LOWLAND | REG.FARM;
        break;
      case 'skagit_sr20':
        /* Mainland flats east of the Pass; island firs west of MP 42. */
        if (mp <= 42.2) m |= REG.COASTAL | REG.LOWLAND;
        else m |= REG.FARM | REG.LOWLAND;
        break;
      case 'lynden_west':
      case 'axton_west':
      case 'polerd_west':
        m |= REG.FARM | REG.LOWLAND;
        break;
      case 'harborview_i5':
        /* Chuckanut and Lake Samish are genuinely coastal forest; the Skagit
         * flats are farm; Everett south is continuous town. */
        if (mp > 240) m |= REG.COASTAL | REG.LOWLAND;
        else if (mp > 200) m |= REG.FARM | REG.LOWLAND;
        else m |= REG.URBAN | REG.LOWLAND;
        break;
      case 'i5_north_peacearch':
        m |= REG.FARM | REG.LOWLAND;
        break;
      case 'peacearch_vgh':
      case 'lynden_vgh':
        /* BC-99 crosses the Delta peat and the Richmond bog before it reaches
         * the city at the Oak Street Bridge. */
        m |= REG.DELTA;
        if (mp > 60) m |= REG.URBAN;
        else m |= REG.FARM;
        break;
      case 'fraser_vgh':
        m |= REG.DELTA | REG.FARM;
        if (mp > 85) m |= REG.URBAN;
        break;
      case 'sumas_abbotsford':
        m |= REG.DELTA | REG.FARM;
        break;
      default:
        m |= REG.LOWLAND;
        break;
    }
    /* Elevation overrides the stage guess where they disagree -- a road that
     * has genuinely climbed is in mountain forest whatever table said. */
    if (elevM > 550) m = (m & ~(REG.FARM | REG.URBAN | REG.DELTA)) | REG.CASCADE;
    /* Ground falling away hard beside the carriageway is a river bottom. */
    if (groundDrop !== undefined && groundDrop < -5 && elevM < 900) {
      m |= REG.RIPARIAN;
    }
    return m;
  }

  /** Deterministic 0..1. Same forest every run, on every machine. */
  function hash01(a, b, c) {
    var h = 2166136261;
    h ^= (a | 0); h = Math.imul(h, 16777619);
    h ^= (b | 0); h = Math.imul(h, 16777619);
    h ^= (c | 0); h = Math.imul(h, 16777619);
    h ^= h >>> 15;
    return ((h >>> 0) % 100000) / 100000;
  }

  /* ---- geometry -----------------------------------------------------------
   *
   * THE NORMALISATION CONTRACT, which is the whole repair:
   *
   *   every geometry built here is exactly 1.0 tall and exactly 1.0 in
   *   MAXIMUM RADIUS about the trunk axis.
   *
   * The instance matrix therefore reads scale(crownR, height, crownR) with the
   * two figures sampled independently from the species table, both in metres.
   * Nothing downstream has to know anything about the shape to size it
   * correctly, and a crown radius can never again be confused for a fraction
   * of a height. */
  function merge(parts) {
    /* ---- CONVERT FIRST, THEN MEASURE ------------------------------------
     *
     * Two faults in three lines, and the console was reporting one of them
     * two hundred times a session:
     *
     *   `THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already
     *   non-indexed.` — toNonIndexed() warns rather than no-ops when there
     *   is no index, and almost every part here is already non-indexed. It
     *   is only meaningful to call when `.index` is actually set.
     *
     *   AND THE BUFFER WAS SIZED FROM THE WRONG NUMBER. `total` was summed
     *   from the ORIGINAL position counts, but an INDEXED part expands when
     *   it is converted — the non-indexed vertex count is index.count, which
     *   is larger. So the moment any part arrived indexed, `pos` was too
     *   small and the tail of the merge was written past the end of a typed
     *   array, where the writes are silently discarded. That is a truncated
     *   tree, not a crash, which is why it was never noticed.
     *
     * Converting first and measuring the converted parts fixes both, and the
     * conversion is not repeated because the results are kept. */
    var conv = [], total = 0, p;
    for (p = 0; p < parts.length; p++) {
      var g0 = parts[p];
      if (g0.index && g0.toNonIndexed) g0 = g0.toNonIndexed();
      conv.push(g0);
      total += g0.attributes.position.count;
    }
    var pos = new Float32Array(total * 3);
    var nrm = new Float32Array(total * 3);
    var o = 0;
    for (var q = 0; q < conv.length; q++) {
      var g = conv[q];
      var pa = g.attributes.position.array;
      var na = g.attributes.normal ? g.attributes.normal.array : null;
      for (var k = 0; k < pa.length; k++) {
        pos[o + k] = pa[k];
        nrm[o + k] = na ? na[k] : 0;
      }
      o += pa.length;
    }
    var out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.BufferAttribute(nrm, 3));
    out.computeVertexNormals();
    return out;
  }

  /** Rescale a merged geometry to the unit-height, unit-radius contract. */
  function normalise(geo) {
    geo.computeBoundingBox();
    var bb = geo.boundingBox;
    var h = Math.max(1e-4, bb.max.y - bb.min.y);
    var r = Math.max(1e-4,
      Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x),
               Math.abs(bb.min.z), Math.abs(bb.max.z)));
    geo.translate(0, -bb.min.y, 0);
    geo.scale(1 / r, 1 / h, 1 / r);
    return geo;
  }

  /* A conifer: tapered trunk, stacked tiers. `v` is the variant index and it
   * changes the SHAPE rather than merely the seed -- tier count, how far the
   * crown starts up the trunk, whether the leader is broken, and how much the
   * whole thing leans. Three variants of one species read as three trees; one
   * geometry rotated three ways reads as one tree three times. */
  function buildConifer(sp, v) {
    var parts = [];
    var lean = 0;
    var tiers = sp.tiers + (v % 2 ? 1 : 0);
    var brokenTop = (v === 2 && sp.h[1] > 8);
    var bare = 0.10 + sp.spire * 0.16 + (v === 1 ? 0.12 : 0);
    if (sp.gnarl) lean = (v - 1) * 0.10;
    if (sp.lean) lean = (v - 1) * 0.13;

    var trunkH = brokenTop ? 0.80 : 1.0;
    var trunk = new T.CylinderGeometry(0.035, 0.085, trunkH, 6);
    trunk.translate(0, trunkH / 2, 0);
    parts.push(trunk);

    var top = brokenTop ? 0.78 : 1.0;
    var span = top - bare;
    for (var i = 0; i < tiers; i++) {
      var f = i / tiers;
      /* widest tier low, tapering to the leader. `spire` decides how fast. */
      var rr = (1.0 - f * (0.55 + sp.spire * 0.40));
      var hh = (span / tiers) * (1.55 - f * 0.30);
      var y = bare + f * span;
      var cone = new T.ConeGeometry(rr, hh, sp.h[1] > 15 ? 7 : 6);
      /* a hemlock's tiers droop; a fir's do not */
      if (sp.droop) cone.scale(1, 0.86, 1);
      cone.translate(0, y + hh * 0.42, 0);
      parts.push(cone);
    }
    if (brokenTop) {
      /* the snapped leader, left as a short grey spike */
      var stub = new T.ConeGeometry(0.05, 0.16, 4);
      stub.translate(0, 0.80, 0);
      parts.push(stub);
    }
    var geo = merge(parts);
    if (lean) geo.rotateZ(lean);
    return normalise(geo);
  }

  /* A broadleaf: a bole and a rounded crown, built from two or three
   * overlapping lobes so the silhouette is not a single ball. */
  function buildBroadleaf(sp, v) {
    var parts = [];
    var boleH = sp.broad ? 0.34 : (sp.narrow ? 0.46 : 0.40);
    boleH += (v % 3) * 0.04;
    var bole = new T.CylinderGeometry(0.055, 0.11, boleH, 6);
    bole.translate(0, boleH / 2, 0);
    parts.push(bole);

    /* big-leaf maple forks low and wide; a cottonwood goes up before it
     * spreads. Both are drawn with the same two primitives and read as
     * completely different trees, which is the point of the ratio. */
    var lobes = sp.broad ? 3 : (v === 1 ? 3 : 2);
    for (var i = 0; i < lobes; i++) {
      var a = (i / lobes) * 6.2832 + v * 0.7;
      var off = sp.broad ? 0.34 : 0.20;
      var lob = new T.IcosahedronGeometry(sp.broad ? 0.62 : 0.52, 0);
      var sy = sp.narrow ? 1.35 : (sp.weep ? 0.78 : 0.94);
      lob.scale(1, sy, 1);
      lob.translate(Math.cos(a) * off, boleH + 0.42 + (i % 2) * 0.14,
                    Math.sin(a) * off);
      parts.push(lob);
      /* the limb that reaches out to it, so a crown is carried rather than
       * floating above the trunk */
      var limb = new T.CylinderGeometry(0.028, 0.05, 0.44, 4);
      limb.rotateZ(Math.cos(a) * 0.55);
      limb.rotateX(Math.sin(a) * 0.55);
      limb.translate(Math.cos(a) * off * 0.5, boleH + 0.18,
                     Math.sin(a) * off * 0.5);
      parts.push(limb);
    }
    var geo = merge(parts);
    if (sp.lean) geo.rotateZ((v - 1) * 0.14);
    return normalise(geo);
  }

  /* A columnar poplar: the whole tree is one narrow flame. */
  function buildColumnar(sp, v) {
    var parts = [];
    var trunk = new T.CylinderGeometry(0.05, 0.10, 1.0, 6);
    trunk.translate(0, 0.5, 0);
    parts.push(trunk);
    var lobes = 4 + (v % 2);
    for (var i = 0; i < lobes; i++) {
      var f = i / (lobes - 1);
      var rr = 1.0 * (0.55 + Math.sin(f * 3.14159) * 0.45);
      var lob = new T.IcosahedronGeometry(rr, 0);
      lob.scale(1, 1.5, 1);
      lob.translate(0, 0.18 + f * 0.74, 0);
      parts.push(lob);
    }
    return normalise(merge(parts));
  }

  /* Krummholz: a wind-flagged mat, wider than it is tall, all the growth on
   * the lee side. Almost the only thing standing above Austin Pass. */
  function buildKrummholz(sp, v) {
    var parts = [];
    var lobes = 3 + (v % 3);
    for (var i = 0; i < lobes; i++) {
      var a = (i / lobes) * 6.2832;
      var lob = new T.IcosahedronGeometry(0.42 + (i % 2) * 0.16, 0);
      lob.scale(1.35, 0.62, 1.0);
      /* the flag: everything pushed downwind */
      lob.translate(Math.cos(a) * 0.34 + 0.22, 0.20 + (i % 2) * 0.12,
                    Math.sin(a) * 0.30);
      parts.push(lob);
    }
    return normalise(merge(parts));
  }

  /* A snag: a bare grey column, usually snapped, sometimes with one limb. */
  function buildSnag(sp, v) {
    var parts = [];
    var h = v === 0 ? 1.0 : (v === 1 ? 0.86 : 0.72);
    var col = new T.CylinderGeometry(0.055, 0.13, h, 6);
    col.translate(0, h / 2, 0);
    parts.push(col);
    if (v !== 1) {
      var limb = new T.CylinderGeometry(0.025, 0.05, 0.5, 4);
      limb.rotateZ(1.05);
      limb.translate(0.2, h * 0.72, 0);
      parts.push(limb);
    }
    /* the broken crown, jagged rather than flat */
    var tip = new T.ConeGeometry(0.06, 0.14, 4);
    tip.translate(0, h + 0.05, 0);
    parts.push(tip);
    return normalise(merge(parts));
  }

  /* ==========================================================================
   * FRACTAL LIMBS, WITHOUT PAYING FOR THEM
   * ==========================================================================
   *
   * Douglas: "for trees AND shrubs please implement full mandelbrot fractals
   * for limbs" -- and then, decisively: "don't implement it in a
   * slow-executing manner but give the user detail they would appreciate but
   * not-beyond-this. use the inspiration from the other games in the directory
   * ... where the rest of the world was abstracted rather than visually drawn
   * everywhere."
   *
   * That second note is the architecture, and it is the right one.
   *
   * TWO FACTS MAKE THIS CHEAP.
   *
   * First, the recursion runs at BUILD TIME -- once per species per variant per
   * detail level -- and produces a plain merged BufferGeometry. It never runs
   * in a frame. A tree drawn a thousand times costs exactly what it cost
   * before, because it is still one InstancedMesh and one matrix per tree: the
   * branching is baked into the geometry, not evaluated per instance.
   *
   * Second, DETAIL IS ONLY WORTH BUILDING WHERE IT CAN BE SEEN. Three levels:
   *
   *   NEAR   depth 3 -- trunk, limbs, sub-limbs, foliage hung on the tips.
   *          This is the tree you are actually driving past.
   *   MID    depth 2. The main limbs survive, the twigs do not.
   *   FAR    the stacked-cone silhouette, which at two hundred metres is
   *          indistinguishable from the fractal one and costs a fraction of
   *          the triangles.
   *
   * The forest gives NEAR only to the trees genuinely beside the road and
   * abstracts the rest, exactly as the other DPS titles abstract the world
   * outside the play area. Detail where it is appreciated, nowhere else.
   *
   * "Mandelbrot" is read as SELF-SIMILAR RECURSION rather than the set: each
   * limb is a smaller copy of the limb that bore it, rotated and shortened by
   * a fixed ratio. That is what a tree is.
   */
  var LOD_NEAR = 0, LOD_MID = 1, LOD_FAR = 2;

  /* Limb list -> geometry. Each limb is a four-sided tapered prism: eight
   * vertices, twelve triangles, which at the size these are drawn is as much
   * as any of them earns. */
  function limbsToGeometry(list) {
    var pos = [];
    var F = [0,1,5, 0,5,4, 1,2,6, 1,6,5, 2,3,7, 2,7,6, 3,0,4, 3,4,7,
             0,3,2, 0,2,1, 4,5,6, 4,6,7];
    for (var i = 0; i < list.length; i++) {
      var L = list[i];
      var dx = L.x1 - L.x0, dy = L.y1 - L.y0, dz = L.z1 - L.z0;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4;
      var ux = dx / len, uy = dy / len, uz = dz / len;
      var rx = 0, ry = 0, rz = 1;
      if (Math.abs(uz) > 0.9) { rx = 1; rz = 0; }
      var ax = uy * rz - uz * ry, ay = uz * rx - ux * rz, az = ux * ry - uy * rx;
      var am = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
      ax /= am; ay /= am; az /= am;
      var bx = uy * az - uz * ay, by = uz * ax - ux * az, bz = ux * ay - uy * ax;

      var c = [];
      for (var e = 0; e < 2; e++) {
        var px = e ? L.x1 : L.x0, py = e ? L.y1 : L.y0, pz = e ? L.z1 : L.z0;
        var rr = e ? L.r1 : L.r0;
        for (var q = 0; q < 4; q++) {
          var s1 = (q === 0 || q === 3) ? 1 : -1;
          var s2 = (q < 2) ? 1 : -1;
          c.push(px + (ax * s1 + bx * s2) * rr,
                 py + (ay * s1 + by * s2) * rr,
                 pz + (az * s1 + bz * s2) * rr);
        }
      }
      for (var f = 0; f < F.length; f++) {
        var ci = F[f] * 3;
        pos.push(c[ci], c[ci + 1], c[ci + 2]);
      }
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
    g.computeVertexNormals();
    return g;
  }

  /* ==========================================================================
   * WHY THE CONIFERS LOOKED LIKE BROCCOLI
   * ==========================================================================
   *
   * Douglas: "conifer trees kind of look like broccoli with sharp points
   * sticking up, that is to say, nice fractal trunk limbs but we need the rest
   * of the decreasing diameter fractal tiers of limbs on these and all other
   * tree types."
   *
   * Exactly right, and it is two faults with one cause: the recursion STOPPED
   * TOO EARLY and then covered its tracks with a blob.
   *
   * FAULT ONE -- THE FLORETS. At depth zero the old code stopped branching and
   * pushed a single fat cone, four and a half times the limb's own radius. So
   * every branch tip ended in a green lump. A stalk with lumps on the end of
   * it is a floret, and a tree made of florets is broccoli. The foliage has to
   * be CARRIED BY FINE BRANCHLETS, not substituted for them.
   *
   * FAULT TWO -- THE SPIKE. A conifer got a "straight leader" drawn as one
   * cone tapering to a point at r * 0.12, standing proud of the branching.
   * That is the sharp point sticking up. A real leader is not a spike above
   * the tree, it is the TRUNK CONTINUING, with branches on it all the way up
   * and needles hiding the last of it.
   *
   * AND THE ARCHITECTURE WAS A BUSH. Underneath both, the old recursion threw
   * three children in all directions at every level, which is how a shrub
   * grows, not a fir. A conifer is a CENTRAL LEADER with WHORLS of lateral
   * branches coming off it at intervals, and each lateral is a nearly
   * horizontal spray that divides in a flattened plane. Everything that makes
   * a conifer look like a conifer follows from that one arrangement --
   * including the cone silhouette, which is NOT imposed here: the laterals are
   * simply longer near the ground than near the top, and the cone emerges.
   *
   * DECREASING DIAMETER IS NOW A RULE, which is what Douglas actually asked
   * for. Every tier multiplies radius by TIER_TAPER and length by TIER_LEN,
   * all the way down to needle sprigs. So a limb is always visibly thinner
   * than the limb that bore it, at every level, which is the property that
   * makes real branching read as branching.
   *
   * THE COST IS STILL PAID ONCE. All of this runs at BUILD TIME into a merged
   * geometry, exactly as before -- see the LOD note above. A tree is still one
   * InstancedMesh and one matrix per instance, and the near pool is still
   * capped at maxNear, so the triangle bill is bounded no matter how thick the
   * forest gets.
   */
  /* THE BRANCHING FACTORS ARE A BUDGET, not a taste.
   *
   * Three tiers at four children each is 4^3 subtrees per lateral, and with
   * eight whorls of five laterals that came to roughly 3,600 segments --
   * about 44,000 triangles for ONE tree. Instanced or not, that is not
   * shippable. Three children, three tiers, six whorls and three sprigs per
   * tip lands near 1,000 segments, which reads the same at driving distance
   * and costs a quarter as much. The near pool came down with it: eight rich
   * trees beside the road beat fourteen poor ones. */
  var TIER_TAPER = 0.55;    /* each tier is this fraction of its parent's radius */
  var TIER_LEN   = 0.58;    /* ...and this fraction of its length */

  /* One limb plus every finer tier hanging off it.
   *
   * `tier` counts DOWN to zero. At zero we lay needle sprigs -- which are
   * still limbs, just very short and very thin, so the taper rule holds all
   * the way to the tip and nothing is ever a blob. */
  function branch(out, x, y, z, dx, dy, dz, len, rad, tier, seed, sp) {
    var ex = x + dx * len, ey = y + dy * len, ez = z + dz * len;
    out.push({ x0: x, y0: y, z0: z, x1: ex, y1: ey, z1: ez,
               r0: rad, r1: rad * 0.68 });

    var broad = (sp.form === 'broadleaf');

    if (tier <= 0) {
      /* THE FOLIAGE, as a splay of fine sprigs rather than one lump. Five
       * short thin members off the tip read as a needle spray at any distance
       * a driver sees them, and they keep the taper honest. */
      var n = broad ? 3 : 3;
      for (var s = 0; s < n; s++) {
        var ha = hash01(seed, s, 97);
        var aa = (s / n) * 6.2832 + ha * 1.1;
        var sl = len * (broad ? 0.42 : 0.34) * (0.7 + ha * 0.6);
        var ux = dx * 0.55 + Math.cos(aa) * 0.85;
        var uy = dy * 0.55 - (broad ? 0.10 : 0.28);   /* needles hang */
        var uz = dz * 0.55 + Math.sin(aa) * 0.85;
        var um = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
        out.push({ x0: ex, y0: ey, z0: ez,
                   x1: ex + ux / um * sl,
                   y1: ey + uy / um * sl,
                   z1: ez + uz / um * sl,
                   r0: rad * 0.62, r1: rad * (broad ? 0.9 : 0.30) });
      }
      return;
    }

    /* CHILDREN ALTERNATE ALONG THE PARENT rather than all springing from the
     * tip. That is how a branch actually carries its sub-branches, and it is
     * most of the difference between a spray and a fork. */
    var kids = 3;
    for (var i = 0; i < kids; i++) {
      var h = hash01(seed, i, tier * 37);
      /* spaced down the parent, near end first */
      var f = 0.30 + (i / kids) * 0.62 + h * 0.06;
      /* alternate left and right of the parent's own plane, which is what
       * gives a conifer lateral its flattened, feathered look */
      var side = (i % 2) ? 1 : -1;
      var swing = (broad ? 0.85 : 1.05) * (0.75 + h * 0.5);
      /* a perpendicular to the parent direction, in the horizontal plane */
      var px = -dz, pz = dx;
      var pm = Math.sqrt(px * px + pz * pz) || 1;
      px /= pm; pz /= pm;
      var nx = dx + px * side * swing;
      var ny = dy + (broad ? 0.22 : -0.16) * (0.6 + h * 0.8);
      var nz = dz + pz * side * swing;
      var m = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      branch(out, x + dx * len * f, y + dy * len * f, z + dz * len * f,
             nx / m, ny / m, nz / m,
             len * TIER_LEN * (0.8 + h * 0.4), rad * TIER_TAPER,
             tier - 1, seed + i * 13 + tier, sp);
    }
  }

  /* A CONIFER: one leader, whorls of laterals, and the cone falls out of it. */
  function buildConiferFractal(sp, v, lod, out) {
    var tiers = (lod === LOD_NEAR) ? 2 : 1;
    var seed = (sp.id.length * 131 + v * 17) >>> 0;
    var lean = (v - 1) * 0.045;
    var rBase = 0.052;

    /* THE LEADER IS THE TRUNK CONTINUING, drawn as a stack of tapering
     * sections all the way to the top -- no spike, no separate spire. */
    var WH = 6;
    var prevY = 0, px0 = 0, pz0 = 0;
    for (var w = 0; w <= WH; w++) {
      var t1 = (w + 1) / (WH + 1);
      var y1 = t1;
      var x1 = lean * t1, z1 = lean * 0.6 * t1;
      out.push({ x0: px0, y0: prevY, z0: pz0, x1: x1, y1: y1, z1: z1,
                 r0: rBase * (1 - prevY * 0.92),
                 r1: rBase * (1 - y1 * 0.92) });
      px0 = x1; prevY = y1; pz0 = z1;

      if (w === WH) break;
      /* THE WHORL. Laterals are LONGER LOW DOWN -- that single line is the
       * entire cone silhouette, arrived at honestly instead of drawn. */
      var t0 = (w + 0.4) / (WH + 1);
      var L = 0.40 * Math.pow(1 - t0, 0.75) + 0.045;
      var per = 4 + ((w % 2) ? 1 : 0);
      for (var k = 0; k < per; k++) {
        var hh = hash01(seed, w * 11 + k, 53);
        var a = (k / per) * 6.2832 + w * 0.7 + hh * 0.5;
        /* nearly horizontal, drooping a little more toward the bottom */
        var droop = -0.10 - 0.30 * (1 - t0) * (0.6 + hh * 0.6);
        var dx = Math.cos(a), dz = Math.sin(a);
        var m = Math.sqrt(dx * dx + droop * droop + dz * dz) || 1;
        branch(out, lean * t0, t0, lean * 0.6 * t0,
               dx / m, droop / m, dz / m,
               L * (0.82 + hh * 0.36), rBase * 0.42 * (1 - t0 * 0.55) + 0.004,
               tiers, seed + w * 29 + k, sp);
      }
    }
    return out;
  }

  /* A BROADLEAF: a short bole that forks, then tiers all the way down. */
  function buildBroadleafFractal(sp, v, lod, out) {
    var tiers = (lod === LOD_NEAR) ? 3 : 2;
    var seed = (sp.id.length * 197 + v * 23) >>> 0;
    var lean = (v - 1) * 0.06;
    var boleH = 0.34, rBase = 0.062;
    out.push({ x0: 0, y0: 0, z0: 0, x1: lean * boleH, y1: boleH,
               z1: lean * 0.5 * boleH, r0: rBase, r1: rBase * 0.78 });
    var forks = 3;
    for (var i = 0; i < forks; i++) {
      var h = hash01(seed, i, 71);
      var a = (i / forks) * 6.2832 + h * 0.9;
      var sp2 = 0.62 * (0.7 + h * 0.6);
      var dx = Math.cos(a) * sp2, dz = Math.sin(a) * sp2, dy = 1.0;
      var m = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      branch(out, lean * boleH, boleH, lean * 0.5 * boleH,
             dx / m, dy / m, dz / m, 0.40 * (0.85 + h * 0.3),
             rBase * 0.70, tiers, seed + i * 31, sp);
    }
    return out;
  }

  /** A fractal tree at the given detail level, normalised to the unit box. */
  function buildFractal(sp, v, lod) {
    var out = [];
    if (sp.form === 'broadleaf') buildBroadleafFractal(sp, v, lod, out);
    else buildConiferFractal(sp, v, lod, out);
    return normalise(limbsToGeometry(out));
  }
  function buildModel(sp, v, lod) {
    /* FAR keeps the cheap silhouette. At the distance it is used, the fractal
     * and the cone are the same handful of pixels. */
    if (lod === undefined || lod === LOD_FAR) return buildModelFar(sp, v);
    /* three forms are not branching structures and gain nothing from it */
    if (sp.form === 'krummholz' || sp.form === 'snag' ||
        sp.form === 'columnar') {
      return buildModelFar(sp, v);
    }
    return buildFractal(sp, v, lod);
  }

  function buildModelFar(sp, v) {
    switch (sp.form) {
      case 'columnar':  return buildColumnar(sp, v);
      case 'krummholz': return buildKrummholz(sp, v);
      case 'snag':      return buildSnag(sp, v);
      case 'broadleaf': return buildBroadleaf(sp, v);
      default:          return buildConifer(sp, v);
    }
  }

  function Forest(track) {
    this.track = track;
    this.groups = [];
    this.root = new T.Group();
    /* per VARIANT, not per species -- with 26 species at 2-4 models each this
     * is about seventy instanced meshes, and a mesh whose count is zero costs
     * nothing to have around. */
    this.maxPer = 150;
    /* the near pool is small ON PURPOSE -- see the LOD note above */
    this.maxNear = 8;
    /* how close a tree must be, in stations and in metres, to earn the
     * fractal model. Past this the silhouette is the same picture. */
    this.nearRows = 26;
    this.nearLat = 70;

    for (var i = 0; i < SPECIES.length; i++) {
      var sp = SPECIES[i];
      for (var v = 0; v < sp.models; v++) {
        var mat = new T.MeshLambertMaterial({
          color: sp.colour, flatShading: true
        });
        /* RASTER FINE DETAIL. The tile is drawn in GREYSCALE and multiplied by
         * the material colour, which is what lets one sheet serve all twenty-
         * six species AND survive setSeason() recolouring the same material to
         * autumn or bare -- a sheet baked in fir green would fight both. */
        if (global.AidTex) {
          var tx = global.AidTex.foliageTile(
            0xffffff, sp.form === 'broadleaf' ? 'broadleaf' : 'needle', v);
          if (tx) {
            tx.repeat.set(3, 3);
            mat.map = tx;
            mat.needsUpdate = true;
          }
        }
        /* FAR: the cheap silhouette, one per variant, deep pool. This is what
         * the overwhelming majority of the forest is drawn with. */
        var mesh = new T.InstancedMesh(buildModel(sp, v, LOD_FAR),
                                       mat, this.maxPer);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);

        /* NEAR: the fractal, on a DELIBERATELY SHALLOW pool. Only the trees
         * genuinely beside the road get one, so the triangle bill is bounded
         * by maxNear no matter how dense the forest gets -- which is the whole
         * reason this is affordable. It shares the material with the far mesh
         * so season changes keep applying to both with no extra bookkeeping. */
        var near = null;
        if (sp.form !== 'krummholz' && sp.form !== 'snag' &&
            sp.form !== 'columnar') {
          near = new T.InstancedMesh(buildModel(sp, v, LOD_NEAR),
                                     mat, this.maxNear);
          near.count = 0;
          near.frustumCulled = false;
          near.instanceMatrix.setUsage(T.DynamicDrawUsage);
        }

        this.groups.push({ sp: sp, spIndex: i, variant: v, mesh: mesh, n: 0,
                           near: near, nNear: 0 });
        this.root.add(mesh);
        if (near) this.root.add(near);
      }
    }
    /* variant lookup: groupOf[speciesIndex][variant] */
    this.groupOf = [];
    for (var gi = 0; gi < this.groups.length; gi++) {
      var G = this.groups[gi];
      if (!this.groupOf[G.spIndex]) this.groupOf[G.spIndex] = [];
      this.groupOf[G.spIndex][G.variant] = G;
    }
    this._m = new T.Object3D();
    this._pool = [];
  }

  /** Species indices that belong in this region at this elevation. */
  Forest.prototype.poolFor = function (regMask, elevM) {
    var key = regMask + '|' + (Math.round(elevM / 50) * 50);
    if (!this._poolCache) this._poolCache = {};
    var hit = this._poolCache[key];
    if (hit) return hit;
    var out = [];
    for (var i = 0; i < SPECIES.length; i++) {
      var sp = SPECIES[i];
      if (!(sp.reg & regMask)) continue;
      if (elevM < sp.z[0] || elevM > sp.z[1]) continue;
      out.push(i);
    }
    if (!out.length) {
      /* never leave a station bare: fall back to the commonest tree on the
       * coast rather than skipping the whole station */
      for (var j = 0; j < SPECIES.length; j++) {
        if (SPECIES[j].id === 'douglas_fir') out.push(j);
      }
    }
    this._poolCache[key] = out;
    return out;
  };

  /* Rebuild the visible forest for a window of the road.
   *
   * Trees are placed on the corridor's real ground, never on the carriageway:
   * the nearest offset is well clear of the shoulder, and a tree is skipped
   * outright if the ground there is close to road level and near the road,
   * which is how pull-outs, bridges and the river bottom stay open. */
  /* CLEARINGS (2026-09-18). Farmed ground beside the highway is not forest,
   * and until now nothing could say so: trees went wherever the ground was
   * not water or road. A clearing keeps a fraction of the stand and pushes
   * what is left out past the field edge, so the fields read as fields with
   * a hedgerow behind them. In the stage's own mileposts. */
  var CLEARINGS = {
    baker_stjoe: [
      /* the mink ranch and its fields, both sides, from the Cornell Creek
       * bridge (game MP 32.52) west into the bend at the old Innisfree */
      { lo: 32.05, hi: 32.50, keep: 0.08, edgeM: 140, note: 'mink ranch fields (Douglas)' }
    ]
  };
  function clearingAt(stageId, mp) {
    var list = CLEARINGS[stageId];
    if (!list) return null;
    for (var i = 0; i < list.length; i++) if (mp >= list[i].lo && mp <= list[i].hi) return list[i];
    return null;
  }

  Forest.prototype.rebuild = function (renderer, startStation, rows) {
    var t = this.track, i, g;
    for (i = 0; i < this.groups.length; i++) {
      this.groups[i].n = 0; this.groups[i].nNear = 0;
    }

    var stageId = t.id;
    var month = this.month || 7;

    for (var s = 0; s < rows; s += 1) {
      var st = startStation + s;
      if (st < 1 || st > t.n - 2) continue;
      var elev = t.roadZ[st];
      var bi = bandFor(elev);
      var band = BANDS[bi];
      var mp = t.milepostAt(st * t.step);

      /* how far the ground has fallen 40 m off the shoulder -- the river-bar
       * test that gives us RIPARIAN */
      var drop = t.groundAt(st, 40);
      var regMask = regionFor(stageId, mp, elev, drop);
      var pool = this.poolFor(regMask, elev);
      if (!pool.length) continue;

      /* A correctly-sized tree covers roughly a fifth of the screen the old
       * oversized one did, so the count goes up accordingly. This is what
       * turns a scatter of specimens back into a forest. */
      var want = Math.round(band.density * 16);
      var clearing = clearingAt(stageId, mp);
      if (clearing) want = Math.max(1, Math.round(want * clearing.keep));

      for (var k = 0; k < want; k++) {
        var r1 = hash01(st, k, 11);
        var r2 = hash01(st, k, 29);
        var r3 = hash01(st, k, 47);
        var r4 = hash01(st, k, 83);
        var r5 = hash01(st, k, 131);

        // NEVER on the roadway: hard clear beyond carriageway+shoulder+verge,
        // then spread outward. (Was 10 m / skip <11 — still put trunks in
        // the travel lanes on narrow SRs and under inflated crowns.)
        var side = r1 < 0.5 ? -1 : 1;
        var roadClear = (t.CLEAR_M || 8.2) + 4.5;   /* + crown safety */
        var lateral = side * (roadClear + r2 * r2 * 160);
        /* across a clearing the stand stands back at the field edge */
        if (clearing && Math.abs(lateral) < clearing.edgeM) lateral = side * (clearing.edgeM + r2 * 60);
        if (Math.abs(lateral) > 1150) continue;

        /* vegFooting() — drawn mesh + both-side conformation (v6.48).
         * Never propBase: that shelf-lifted the fill side into midair. */
        lateral = t.offRoad(lateral);
        if (Math.abs(lateral) < roadClear) {
          lateral = side * roadClear;
        }
        var ground = t.vegFooting
          ? t.vegFooting(st + r3, lateral)
          : t.groundAt(st + r3, lateral) - 0.12;
        // skip anything that would stand on the carriageway plane
        if (Math.abs(lateral) < roadClear) continue;
        // and skip water/flat river bottom right beside the road
        if (ground < -6 && Math.abs(lateral) < 40) continue;

        var si = pool[Math.floor(r4 * pool.length) % pool.length];
        var sp = SPECIES[si];

        /* THE PLANTED SPECIES GO IN LINES, NOT IN SCATTER.
         *
         * A poplar windbreak, an orchard and a street planting all share the
         * property that a human put them there in a row at a fixed spacing,
         * and that regularity is exactly what identifies them from the road.
         * Scattering them destroys the only thing that makes them readable. */
        if (sp.row) {
          if (k > 2) continue;                  // a file, not a thicket
          /* street trees outside the clear zone; windbreaks further out */
          lateral = side * (sp.id === 'street_maple' || sp.id === 'street_cherry'
                            ? Math.max(roadClear + 2, 14) : 34);
          if ((st % (sp.id === 'orchard_apple' ? 1 : 2)) !== 0) continue;
          r3 = 0.5;                             // dead straight along the line
        }

        var vN = sp.models;
        var v = Math.floor(r5 * vN) % vN;
        g = this.groupOf[si] && this.groupOf[si][v];
        if (!g || g.n >= this.maxPer) continue;

        // thin out toward the top of a band so edges are gradients, not walls
        var frac = (elev - band.lo) / Math.max(1, band.hi - band.lo);
        if (bi >= 2 && r3 < frac * 0.55) continue;

        /* HEIGHT AND CROWN ARE SAMPLED SEPARATELY, both in metres. A tree
         * that happens to be tall for its species is not therefore fat. */
        var h = sp.h[0] + (sp.h[1] - sp.h[0]) * r2;
        var cr = sp.crown[0] + (sp.crown[1] - sp.crown[0]) * r5;
        /* a little correlation, because a big tree does carry a bigger crown
         * -- but nothing like proportional */
        cr *= 0.85 + 0.30 * ((h - sp.h[0]) / Math.max(0.01, sp.h[1] - sp.h[0]));

        var w = renderer.worldAtF(st + r3, lateral, ground, {});
        /* the water catalogue is not forest floor (2026-09-18) */
        if (renderer.inWater && renderer.inWater(w.x, w.z)) continue;
        var d = this._m;
        d.position.set(w.x, w.y, w.z);

        /* ---- LEAN ------------------------------------------------------
         * Douglas: "please have trees subtly at slight other angles than
         * straight up". Two things are going on and both are real.
         *
         * A tree on a slope does NOT grow perpendicular to the hill -- it
         * grows very near vertical, because it grows toward the light. But it
         * does not grow PERFECTLY vertical either: the slope creeps, the root
         * plate tilts, the prevailing wind pushes. So the lean here is a small
         * FRACTION of the ground slope, not the slope itself, plus a little
         * per-tree noise. A quarter of the slope is about what a hillside
         * actually looks like; the full slope looks like a bomb went off. */
        var sl = t.slopeAt(st + r3, lateral, 6);
        var leanX = -sl.lat * 0.25 + (r1 - 0.5) * 0.11;
        var leanZ = -sl.along * 0.25 + (r5 - 0.5) * 0.11;
        /* nothing leans more than about twelve degrees, whatever the hill */
        var LMAX = 0.21;
        if (leanX > LMAX) leanX = LMAX; else if (leanX < -LMAX) leanX = -LMAX;
        if (leanZ > LMAX) leanZ = LMAX; else if (leanZ < -LMAX) leanZ = -LMAX;
        d.rotation.set(leanZ, r4 * 6.283, leanX);

        d.scale.set(cr, h, cr);
        d.updateMatrix();

        /* NEAR if it is close enough to be worth it AND the near pool for this
         * exact variant still has room; otherwise the silhouette. The pool
         * check is what keeps this bounded -- a fifteenth close douglas fir of
         * variant 2 is simply drawn far-style and nobody can tell. */
        if (g.near && s < this.nearRows && Math.abs(lateral) < this.nearLat &&
            g.nNear < this.maxNear) {
          g.near.setMatrixAt(g.nNear++, d.matrix);
        } else {
          g.mesh.setMatrixAt(g.n++, d.matrix);
        }
      }
    }

    for (i = 0; i < this.groups.length; i++) {
      g = this.groups[i];
      g.mesh.count = g.n;
      g.mesh.instanceMatrix.needsUpdate = true;
      if (g.near) {
        g.near.count = g.nNear;
        g.near.instanceMatrix.needsUpdate = true;
      }
    }
  };

  /** Autumn turns the broadleaves; the conifers do not care. */
  Forest.prototype.setSeason = function (month) {
    var autumn = (month === 10 || month === 11);
    var winter = (month === 12 || month <= 2);
    this.month = month;
    for (var i = 0; i < this.groups.length; i++) {
      var g = this.groups[i];
      var sp = g.sp;
      /* the Vancouver cherries, which are only worth having in April */
      if (sp.bloom && sp.bloomMonths && sp.bloomMonths.indexOf(month) >= 0) {
        g.mesh.material.color.setHex(sp.bloom);
        continue;
      }
      if (!sp.deciduous) continue;
      g.mesh.material.color.setHex(
        autumn ? (sp.autumn || 0xb87a24) : (winter ? 0x6a5a44 : sp.colour));
    }
    this.autumn = autumn;
  };

  global.AidTrees = {
    init: function (three) { T = three; },
    Forest: Forest,
    SPECIES: SPECIES,
    BANDS: BANDS,
    REG: REG,
    bandFor: bandFor,
    regionFor: regionFor
  };
})(window);
