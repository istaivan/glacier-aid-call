/* flora.js — the crops, the grasses and the roadside wildflowers.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * Two jobs, split at Maple Falls, because that is where the valley stops
 * being farmed and starts being forest.
 *
 * BELOW Maple Falls — agricultural plots. Douglas: "we'll need grasses and
 * plants and agricultural plots for the farms", and "maybe the raspberry and
 * strawberry fields. Think Kurt Maberry's stuff that the Mount Baker school
 * students used to go pick their strawberries for scant wages."
 *
 *   That is a real and specific piece of Whatcom County. The county grows the
 *   large majority of the United States red raspberry crop — it is the single
 *   most concentrated berry district in the country — and the summer picking
 *   job, school-age kids in the rows on a flat rate, ran from mid-century into
 *   the eighties before machine harvest and labour law between them ended it.
 *
 *   So the berries are ERA-GATED, and the gating is the history:
 *     STRAWBERRY  large acreage in the fifties and sixties, hand-picked, then
 *                 a steep decline. By the 2000s it is a small crop here.
 *     RASPBERRY   strong throughout and rising; the crop the county is known
 *                 for. Trellised on wire, which is its silhouette.
 *     BLUEBERRY   almost nothing before the nineties, then a large expansion.
 *   Drive 1955 and you pass strawberry rows with people in them. Drive 2020
 *   and the same ground is raspberry trellis and blueberry bushes.
 *
 * ABOVE Maple Falls — the wild roadside. Douglas: "up east of Maple Falls
 * through Glacier and higher up we will need the analogous wild plants and
 * flowers along the road."
 *
 *   Banded by elevation, the way the trees already are: the foxglove and
 *   fireweed verge of the lower highway, the thimbleberry and bracken of the
 *   forest, then heather, lupine and paintbrush once the road climbs into
 *   Heather Meadows. These are the actual roadside species of SR-542 and they
 *   are what makes the upper highway look like the upper highway.
 *
 * Everything here is InstancedMesh, one draw call per species per window.
 */
(function (global) {
  'use strict';

  var T = null;
  var MATS = {};

  /* A LEAF MATERIAL IS NOT A SHARED MATERIAL.
   *
   * mat() below caches by colour, which is right for solid parts and wrong
   * here: hanging a cutout sheet on a cached material would silently turn
   * every other user of that same green into a cutout too. So the foliage
   * gets its own cache, keyed by sheet as well as colour.
   *
   * The sheets are greyscale and tinted by material.color, so one 'needle'
   * sheet serves every conifer and one 'leaf' sheet every broadleaf, in any
   * season, from a single upload. */
  var FOLI = {};
  function foliageMat(colour, kind, seed) {
    var k = colour + '|' + kind + '|' + (seed || 0);
    if (FOLI[k]) return FOLI[k];
    var m = new T.MeshLambertMaterial({ color: colour, flatShading: true });
    var X = global.AidTex;
    if (X) {
      var tx = kind === 'bloom' ? X.florets(0xffffff, seed)
             : kind === 'blade' ? X.blades(0xffffff, seed)
             : kind === 'needle' ? X.needles(0xffffff, seed)
             : X.leaves(0xffffff, seed);
      /* cutout, not blending: alpha-tested quads write depth and therefore
       * sort against each other for free, which a forest of overlapping
       * leaf planes absolutely requires */
      if (tx) X.apply(m, tx, true);
    }
    m.side = T.DoubleSide;
    FOLI[k] = m;
    return m;
  }

  function mat(colour, opts) {
    var k = colour + '|' + (opts ? JSON.stringify(opts) : '');
    if (!MATS[k]) {
      var o = { color: colour, flatShading: true };
      if (opts) for (var p in opts) o[p] = opts[p];
      MATS[k] = new T.MeshLambertMaterial(o);
    }
    return MATS[k];
  }

  /* --- the crops ----------------------------------------------------------
   *
   *   open / close   decades the crop is worth drawing at all
   *   share          decade weight for field lottery
   *   row / h / form geometry
   *   harvest        months fruit / tassels / cut hay read from the road
   *   green          months the crop is up (not bare dirt / stubble)
   *
   * Mission month selection drives harvest colour: June strawberries, July–
   * August raspberries (Maberry / Shumway class), Sept silage corn, etc.
   */
  var CROPS = [
    {
      id: 'strawberry', name: 'STRAWBERRY', form: 'mound',
      open: 1950, close: 2029, row: 1.10, h: 0.28,
      leaf: 0x3f6b34, fruit: 0xb8201f,
      harvest: [6, 7], green: [4, 5, 6, 7, 8],
      share: { 1950: 34, 1960: 32, 1970: 24, 1980: 14, 1990: 8,
               2000: 5, 2010: 4, 2020: 3 },
      note: 'Mount Baker school kids / Maberry class. Peak June–July'
    },
    {
      id: 'raspberry', name: 'RASPBERRY', form: 'trellis',
      open: 1950, close: 2029, row: 3.00, h: 1.75,
      leaf: 0x476b32, fruit: 0x8e1f34, post: 0x6d6152,
      harvest: [7, 8, 9], green: [4, 5, 6, 7, 8, 9, 10],
      share: { 1950: 22, 1960: 26, 1970: 32, 1980: 40, 1990: 46,
               2000: 50, 2010: 52, 2020: 50 },
      note: 'Whatcom red raspberry — trellis silhouette. Curt Maberry country'
    },
    {
      id: 'blueberry', name: 'BLUEBERRY', form: 'bush',
      open: 1975, close: 2029, row: 3.20, h: 1.40,
      leaf: 0x54764a, fruit: 0x3b4a72,
      harvest: [7, 8, 9], green: [4, 5, 6, 7, 8, 9, 10],
      share: { 1950: 0, 1960: 0, 1970: 1, 1980: 3, 1990: 8,
               2000: 16, 2010: 24, 2020: 30 },
      note: 'Fraser / Whatcom expansion from the 90s; Shumway Noon Rd class'
    },
    {
      id: 'blackberry', name: 'BLACKBERRY / TAYBERRY', form: 'trellis',
      open: 1960, close: 2029, row: 2.80, h: 1.85,
      leaf: 0x3a5a32, fruit: 0x1a1020, post: 0x5a5040,
      harvest: [8, 9], green: [5, 6, 7, 8, 9],
      share: { 1950: 2, 1960: 4, 1970: 5, 1980: 5, 1990: 4,
               2000: 4, 2010: 3, 2020: 3 },
      note: 'U-pick blackberry / tayberry strips (Shumway class)'
    },
    {
      id: 'silagecorn', name: 'SILAGE CORN', form: 'stalk',
      open: 1950, close: 2029, row: 0.80, h: 2.35,
      leaf: 0x6a7a2f, fruit: 0xa8963f,
      harvest: [9, 10], green: [5, 6, 7, 8, 9, 10],
      share: { 1950: 14, 1960: 14, 1970: 16, 1980: 16, 1990: 15,
               2000: 14, 2010: 13, 2020: 12 },
      note: 'dairy silage — tall rows, tassels at harvest'
    },
    {
      id: 'fieldcorn', name: 'FIELD CORN', form: 'stalk',
      open: 1960, close: 2029, row: 0.85, h: 2.15,
      leaf: 0x5a7a32, fruit: 0xc8a838,
      harvest: [9, 10], green: [5, 6, 7, 8, 9],
      share: { 1950: 2, 1960: 4, 1970: 5, 1980: 5, 1990: 5,
               2000: 4, 2010: 4, 2020: 4 },
      note: 'Fraser / Skagit field corn — ears read at harvest'
    },
    {
      id: 'hay', name: 'HAY / GRASS', form: 'sward',
      open: 1950, close: 2029, row: 0.0, h: 0.42,
      leaf: 0x7a8a44, fruit: 0xc8b86a,
      harvest: [5, 6, 7, 8], green: [3, 4, 5, 6, 7, 8, 9, 10],
      share: { 1950: 18, 1960: 16, 1970: 15, 1980: 14, 1990: 12,
               2000: 10, 2010: 9, 2020: 9 },
      note: 'dairy leys — taller before cut; windrows in harvest months'
    },
    {
      id: 'potato', name: 'POTATO', form: 'mound',
      open: 1950, close: 2029, row: 0.95, h: 0.45,
      leaf: 0x4a6a38, fruit: 0xc8b090,
      harvest: [9, 10], green: [5, 6, 7, 8, 9],
      share: { 1950: 6, 1960: 6, 1970: 5, 1980: 4, 1990: 3,
               2000: 3, 2010: 2, 2020: 2 },
      note: 'Skagit / Fraser potato rows — low green, brown at dig'
    },
    {
      id: 'cabbage', name: 'CABBAGE / COLE', form: 'mound',
      open: 1950, close: 2029, row: 0.70, h: 0.38,
      leaf: 0x3a6a40, fruit: 0x5a8a50,
      harvest: [8, 9, 10], green: [5, 6, 7, 8, 9, 10],
      share: { 1950: 4, 1960: 4, 1970: 4, 1980: 3, 1990: 3,
               2000: 3, 2010: 3, 2020: 3 },
      note: 'cole crop heads in late summer'
    },
    {
      id: 'pumpkin', name: 'PUMPKIN / SQUASH', form: 'vine',
      open: 1970, close: 2029, row: 2.40, h: 0.35,
      leaf: 0x3a6a2a, fruit: 0xe07020,
      harvest: [9, 10], green: [6, 7, 8, 9, 10],
      share: { 1950: 0, 1960: 1, 1970: 2, 1980: 2, 1990: 2,
               2000: 3, 2010: 3, 2020: 3 },
      note: 'roadside patch colour in September–October'
    },
    {
      id: 'hops', name: 'HOPS', form: 'trellis',
      open: 1980, close: 2029, row: 2.60, h: 3.40,
      leaf: 0x3a5a28, fruit: 0xa8b850, post: 0x5a5040,
      harvest: [8, 9], green: [5, 6, 7, 8, 9],
      share: { 1950: 0, 1960: 0, 1970: 0, 1980: 1, 1990: 2,
               2000: 2, 2010: 2, 2020: 2 },
      note: 'tall poles — Yakima-class but occasional valley plots'
    },
    {
      id: 'cranberry', name: 'CRANBERRY BOG', form: 'mound',
      open: 1960, close: 2029, row: 0.0, h: 0.18,
      leaf: 0x2a4a30, fruit: 0xa82028,
      harvest: [10, 11], green: [4, 5, 6, 7, 8, 9, 10, 11],
      share: { 1950: 1, 1960: 2, 1970: 2, 1980: 2, 1990: 2,
               2000: 2, 2010: 2, 2020: 2 },
      note: 'Fraser / Richmond bog class — flat red at flood harvest'
    },
    {
      id: 'nursery', name: 'NURSERY STOCK', form: 'bush',
      open: 1980, close: 2029, row: 2.00, h: 1.10,
      leaf: 0x2a5a38, fruit: 0x4a6a48,
      harvest: [4, 5, 9, 10], green: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      share: { 1950: 0, 1960: 0, 1970: 1, 1980: 2, 1990: 3,
               2000: 3, 2010: 3, 2020: 3 },
      note: 'container / field nursery — evergreen year-round'
    }
  ];

  function decadeKey(decade) {
    var d = Math.round(decade / 10) * 10;
    return Math.max(1950, Math.min(2020, d));
  }

  function cropShare(c, decade) {
    if (decade < c.open || decade > c.close) return 0;
    return c.share[decadeKey(decade)] || 0;
  }

  function inHarvest(c, month) {
    if (!c.harvest || !c.harvest.length) return month >= 6 && month <= 9;
    return c.harvest.indexOf(month) >= 0;
  }

  function inGreen(c, month) {
    if (!c.green || !c.green.length) return true;
    return c.green.indexOf(month) >= 0;
  }

  /* Deterministic crop for a field. Optional month boosts harvest-visible crops. */
  function cropFor(mp, decade, seed, month) {
    var st = ((seed >>> 0) ^ Math.round(mp * 977)) >>> 0;
    st = (st * 1664525 + 1013904223) >>> 0;
    var r = (st >>> 8) / 16777216;
    var total = 0, i, w;
    var weights = [];
    for (i = 0; i < CROPS.length; i++) {
      w = cropShare(CROPS[i], decade);
      /* harvest month: prefer crops that are ripe / cut-visible now */
      if (month && w > 0 && inHarvest(CROPS[i], month)) w *= 2.4;
      else if (month && w > 0 && !inGreen(CROPS[i], month)) w *= 0.35;
      weights[i] = w;
      total += w;
    }
    if (total <= 0) return CROPS[CROPS.length - 1];
    var x = r * total;
    for (i = 0; i < CROPS.length; i++) {
      x -= weights[i];
      if (x <= 0) return CROPS[i];
    }
    return CROPS[CROPS.length - 1];
  }

  /* --- the wild roadside --------------------------------------------------
   *
   * Banded by elevation, which the track already carries per station, with a
   * milepost floor so nothing alpine appears on the valley floor. `months`
   * gates the bloom: fireweed in August is magenta, in October it is white
   * seed fluff, and in April it is not there at all.
   */
  var WILD = [
    {
      id: 'foxglove', name: 'FOXGLOVE', minZ: 0, maxZ: 700, mp0: 22.0,
      h: 1.25, spread: 0.18, spike: true, leaf: 0x4a6b3a, bloom: 0xb463b0,
      months: [6, 7, 8],
      note: 'introduced, and the most conspicuous thing on a PNW road verge ' +
            'in early summer. Tall magenta spires on a cut bank'
    },
    {
      id: 'fireweed', name: 'FIREWEED', minZ: 200, maxZ: 1500, mp0: 24.0,
      h: 1.35, spread: 0.22, spike: true, leaf: 0x53703c, bloom: 0xc4457e,
      months: [7, 8, 9],
      note: 'colonises anything burned, logged or bulldozed. Magenta spikes, ' +
            'then white seed fluff into the autumn'
    },
    {
      id: 'oxeye', name: 'OXEYE DAISY', minZ: 0, maxZ: 900, mp0: 22.0,
      h: 0.55, spread: 0.2, spike: false, leaf: 0x4f6b3d, bloom: 0xf4f2e6,
      months: [6, 7, 8],
      note: 'white and yellow, everywhere along the shoulder'
    },
    {
      id: 'tansy', name: 'TANSY RAGWORT', minZ: 0, maxZ: 800, mp0: 22.0,
      h: 0.75, spread: 0.3, spike: false, leaf: 0x5a6b3a, bloom: 0xe0c02c,
      months: [7, 8, 9],
      note: 'yellow, invasive, toxic to cattle -- which is why the county ' +
            'has fought it on these verges for decades'
    },
    {
      id: 'thimbleberry', name: 'THIMBLEBERRY', minZ: 100, maxZ: 1100, mp0: 24.0,
      h: 1.45, spread: 0.9, spike: false, leaf: 0x527a3e, bloom: 0xf0ece0,
      months: [5, 6, 7, 8, 9],
      note: 'big soft maple-shaped leaves, the wall of green either side of ' +
            'the road from Maple Falls up'
    },
    {
      id: 'salmonberry', name: 'SALMONBERRY', minZ: 50, maxZ: 900, mp0: 23.0,
      h: 1.70, spread: 0.85, spike: false, leaf: 0x466f36, bloom: 0xc86a9a,
      months: [4, 5, 6, 7],
      note: 'wet ditches and creek crossings; magenta flowers very early'
    },
    {
      id: 'bracken', name: 'BRACKEN FERN', minZ: 0, maxZ: 1200, mp0: 22.0,
      h: 1.05, spread: 0.7, spike: false, leaf: 0x5d7038, bloom: 0,
      months: [5, 6, 7, 8, 9, 10],
      note: 'no flower. Goes rust-brown in the autumn, which is half the ' +
            'colour of an October run'
    },
    {
      id: 'vinemaple', name: 'VINE MAPLE', minZ: 100, maxZ: 1200, mp0: 24.0,
      h: 2.60, spread: 1.6, spike: false, leaf: 0x5c7a3c, bloom: 0,
      months: [4, 5, 6, 7, 8, 9, 10],
      note: 'the understorey that turns the whole corridor scarlet in October'
    },
    {
      id: 'lupine', name: 'SUBALPINE LUPINE', minZ: 1150, maxZ: 1700, mp0: 46.0,
      h: 0.60, spread: 0.28, spike: true, leaf: 0x4f6b52, bloom: 0x6a6ec4,
      months: [7, 8],
      note: 'blue spires through the Heather Meadows parkland'
    },
    {
      id: 'paintbrush', name: 'MAGENTA PAINTBRUSH', minZ: 1200, maxZ: 1800, mp0: 48.0,
      h: 0.34, spread: 0.16, spike: true, leaf: 0x4a6448, bloom: 0xc8306a,
      months: [7, 8],
      note: 'the magenta that runs with the lupine above the ski area'
    },
    {
      id: 'redheather', name: 'RED MOUNTAIN HEATHER', minZ: 1250, maxZ: 1900, mp0: 50.0,
      h: 0.24, spread: 0.45, spike: false, leaf: 0x3f5a44, bloom: 0xc8517a,
      months: [7, 8, 9],
      note: 'the plant Heather Meadows is named for. Low mats of it either ' +
            'side of the road above the lodge'
    },
    {
      id: 'whiteheather', name: 'WHITE HEATHER', minZ: 1250, maxZ: 1900, mp0: 50.0,
      h: 0.22, spread: 0.42, spike: false, leaf: 0x40604a, bloom: 0xeef0e8,
      months: [7, 8, 9],
      note: 'Cassiope, the white one, mixed in with the red'
    },
    {
      id: 'valerian', name: 'SITKA VALERIAN', minZ: 1150, maxZ: 1750, mp0: 47.0,
      h: 0.62, spread: 0.24, spike: false, leaf: 0x4d6a4a, bloom: 0xf2eee6,
      months: [7, 8],
      note: 'the white heads standing above the heather'
    },
    {
      id: 'huckleberry', name: 'BLACK HUCKLEBERRY', minZ: 900, maxZ: 1600, mp0: 42.0,
      h: 0.55, spread: 0.4, spike: false, leaf: 0x4a6440, bloom: 0x2a2438,
      months: [7, 8, 9, 10],
      note: 'the reason half of Whatcom County drives up here in September'
    }
  ];

  function wildAt(mp, elevM, month) {
    var out = [];
    for (var i = 0; i < WILD.length; i++) {
      var w = WILD[i];
      if (mp < w.mp0) continue;
      if (elevM < w.minZ || elevM > w.maxZ) continue;
      out.push(w);
    }
    return out;
  }

  function inBloom(w, month) {
    return w.months.indexOf(month) >= 0 && w.bloom !== 0;
  }

  /* --- THE SHRUB LAYER -----------------------------------------------------
   *
   * Douglas: "fix the fact the shrubs/smaller plants are also huge."
   *
   * They were, and for a different reason from the trees. The wildflower
   * geometry drew its foliage as a CUBE of side `h * 0.55` -- so a 1.7 m
   * salmonberry became a solid green box nearly a metre on every edge,
   * standing alone on bare ground because there was nothing at grass scale
   * around it to give it a sense of size. Seven of those every forty-six
   * metres is not a verge; it is a row of wheelie bins.
   *
   * Two repairs. The plants themselves are now built from lobes at their real
   * spread -- a `spread` field in metres, quite separate from height, exactly
   * as the trees now do it. And a GROUND COVER layer goes in underneath them,
   * dense and instanced, so there is a continuous carpet for them to stand in.
   *
   * `spread` is the plant's RADIUS, metres. A foxglove is a spike 0.15 m
   * across and 1.25 m tall; a thimbleberry is 0.9 m across and 1.45 m tall.
   * Those are different plants and they used to be the same green box. */
  var SHRUBS = [
    /* ---- THE INTRODUCED RUNAWAYS (v6.98) -------------------------------
     *
     * Douglas: "did humans introduce anything that is like a mundane
     * analogue to kudzu that was a runaway growth in the grasses shrubs
     * arena around the areas of the game" -- and separately, "any excess
     * blooms".
     *
     * Yes to both, and they are the same two plants. These are the most
     * characteristic things on a western Washington verge and the game had
     * neither, which is a large omission for a road game: you drive past
     * this stuff at four metres for a hundred miles.
     *
     * SPREAD IS EXPRESSED AS ERA SUCCESSION, using the `since` gate that
     * already exists -- a modest early form and a dominant later one on the
     * same ground, so the 1955 verge and the 2015 verge genuinely differ
     * rather than being the same verge with older cars in front of it. That
     * is the K-Mart -> At Home pattern applied to weeds.
     *
     * Dates are `record`: Himalayan blackberry was imported to California in
     * 1885 by Luther Burbank and into Washington in the late 1800s; Scotch
     * broom came repeatedly from Europe from before 1900. Broom invades
     * AFTER DISTURBANCE and chemically alters the soil against competitors,
     * which is why the late form is keyed to cleared and sprayed ground. */
    /* spread is a RADIUS and harness_land caps it at 2.0 -- which is the
     * rule that exists because Douglas objected to shrubs reading as "big
     * massive futon pillows that are 8 feet in diameter". 2.6 was a five
     * metre wide bush: exactly that complaint. Height carries the mass
     * instead, which is also what a real blackberry mound does -- it piles
     * UP against a fence line rather than sprawling flat. */
    { id: 'blackberry_mound', name: 'BLACKBERRY MOUND',
      h: 2.55, spread: 1.85, leaf: 0x3a5730, bloom: 0xf0eee6, months: [6, 7],
      minZ: -20, maxZ: 520, reg: 'edge', since: 1965,
      note: 'the big impenetrable form, standing WITH the existing ' +
            'himalayan_blackberry rather than replacing it -- the species ' +
            'was already modelled and merely dated too late. This is the ' +
            'same plant four decades on, so a late verge carries both' },
    { id: 'scotch_broom', name: 'SCOTCH BROOM',
      h: 1.70, spread: 0.95, leaf: 0x4a6338, bloom: 0xf2c518, months: [4, 5],
      minZ: -20, maxZ: 780, reg: 'edge', since: 1900,
      note: 'THE excess bloom: hard yellow across every cut bank and ' +
            'shoulder in late spring. In 30 of Washington 39 counties' },
    { id: 'broom_colony', name: 'BROOM COLONY',
      h: 2.05, spread: 1.35, leaf: 0x46603a, bloom: 0xf5cb1e, months: [4, 5, 6],
      minZ: -20, maxZ: 780, reg: 'edge', since: 1980,
      note: 'Broom takes cleared ground and holds it. Keyed to 1980 on ' +
            'purpose: EPA suspended 2,4,5-T for rights-of-way in Feb 1979, ' +
            'so what comes back on the sprayed power corridor of miles ' +
            '33-40 is not forest -- it is this. Two sourced facts landing ' +
            'on the same ground, which is the whole argument for dating ' +
            'the flora at all' },
    { id: 'salal', name: 'SALAL', h: 0.85, spread: 0.70,
      leaf: 0x2f5230, bloom: 0xe8dfe0, months: [5, 6],
      minZ: -20, maxZ: 900, reg: 'forest',
      note: 'the waxy evergreen carpet under every second-growth stand on ' +
            'this coast. If a PNW forest floor is one plant it is this one' },
    { id: 'oregon_grape', name: 'TALL OREGON GRAPE', h: 1.10, spread: 0.55,
      leaf: 0x35563a, bloom: 0xd8c437, months: [4, 5],
      minZ: -20, maxZ: 800, reg: 'forest',
      note: 'holly-like, spiny, yellow flowers in April, blue fruit later' },
    { id: 'sword_fern', name: 'SWORD FERN', h: 1.00, spread: 0.75,
      leaf: 0x3d6134, bloom: 0, months: [1,2,3,4,5,6,7,8,9,10,11,12],
      minZ: -20, maxZ: 900, reg: 'forest',
      note: 'evergreen, so it is the one green thing on a February verge' },
    { id: 'snowberry', name: 'SNOWBERRY', h: 1.20, spread: 0.60,
      leaf: 0x5a7448, bloom: 0xf2f0ea, months: [8, 9, 10],
      minZ: -20, maxZ: 700, reg: 'edge',
      note: 'white berries into the winter, on bare grey twigs' },
    { id: 'ocean_spray', name: 'OCEAN SPRAY', h: 2.30, spread: 1.05,
      leaf: 0x54703c, bloom: 0xefe6cc, months: [6, 7],
      minZ: -20, maxZ: 900, reg: 'edge',
      note: 'creamy plumes on a dry cut bank in July, brown and persistent ' +
            'for the rest of the year' },
    { id: 'red_osier', name: 'RED-OSIER DOGWOOD', h: 2.10, spread: 1.10,
      leaf: 0x4f7040, bloom: 0xf0efe4, months: [5, 6],
      minZ: -20, maxZ: 600, reg: 'wet', twig: 0xa8402c,
      note: 'the red stems are the winter colour of every ditch in the valley' },
    { id: 'hardhack', name: 'HARDHACK SPIRAEA', h: 1.60, spread: 0.65,
      leaf: 0x4d6c3e, bloom: 0xd06a92, months: [7, 8],
      minZ: -20, maxZ: 500, reg: 'wet',
      note: 'pink spires in every wet field corner and beaver pond margin' },
    { id: 'nootka_rose', name: 'NOOTKA ROSE', h: 1.40, spread: 0.75,
      leaf: 0x577440, bloom: 0xe2789c, months: [5, 6, 7],
      minZ: -20, maxZ: 700, reg: 'edge',
      note: 'hedgerow rose, big pink single flowers, hips through the winter' },
    { id: 'himalayan_blackberry', name: 'BLACKBERRY THICKET', h: 1.90,
      spread: 1.60, leaf: 0x476338, bloom: 0xe8e2d4, months: [6, 7],
      minZ: -20, maxZ: 500, reg: 'edge', since: 1905,
      note: 'introduced and now the default vegetation of every neglected ' +
            'roadside from Bellingham to Burnaby. A mound, not a bush. ' +
            'DATE CORRECTED v6.98: was `since: 1950`, which is decades too ' +
            'late -- Burbank imported it to California in 1885 and it was ' +
            'in Washington by the late 1800s, so it belongs on the 1910s ' +
            'and 1920s verge too. `record`' },
    { id: 'devils_club', name: "DEVIL'S CLUB", h: 2.20, spread: 0.95,
      leaf: 0x3f6438, bloom: 0xd4453a, months: [7, 8, 9],
      minZ: 100, maxZ: 1100, reg: 'wet',
      note: 'huge maple-shaped leaves on a spined cane, in every seep and ' +
            'creek gully above Maple Falls' },
    { id: 'cattail', name: 'CATTAIL', h: 1.90, spread: 0.30,
      leaf: 0x6a7b3e, bloom: 0x5a4030, months: [6,7,8,9,10],
      minZ: -20, maxZ: 300, reg: 'wet',
      note: 'the roadside ditch of the entire Fraser and Nooksack lowland' },
    { id: 'huckleberry_bush', name: 'HUCKLEBERRY BUSH', h: 0.90, spread: 0.55,
      leaf: 0x466040, bloom: 0x8e6a8c, months: [7, 8, 9],
      minZ: 800, maxZ: 1500, reg: 'forest',
      note: 'the subalpine understorey, and scarlet in October' }
  ];

  /* --- THE GROUND LAYER ----------------------------------------------------
   *
   * Douglas: "get this proper with a wide selection of grasses etc."
   *
   * There was no grass at all. The terrain was a coloured mesh and the only
   * thing standing on it was a handful of oversized flowers, which is why the
   * flowers looked oversized: nothing gave the eye a scale reference.
   *
   * These are the actual grasses, sedges and rushes of this ground, and they
   * sort into four communities that look genuinely different from a moving
   * vehicle:
   *
   *   PASTURE   the sown dairy leys -- orchard grass, ryegrass, timothy. Even,
   *             bright, and cut. This is most of the valley floor.
   *   VERGE     the mown-then-abandoned highway shoulder -- tall fescue,
   *             bentgrass, reed canary. Coarser and taller than the pasture
   *             on the other side of the fence.
   *   WET       sedge and rush in the ditch line and the field corners.
   *   ALPINE    the sedge turf of Heather Meadows, short and tussocky.
   *
   * `h` is real height in metres and none of them is over 1.6 m. */
  var GRASSES = [
    { id: 'orchard_grass', name: 'ORCHARD GRASS', comm: 'pasture',
      h: 0.55, blade: 0x7d9048, tuft: 0.26 },
    { id: 'perennial_rye', name: 'PERENNIAL RYEGRASS', comm: 'pasture',
      h: 0.34, blade: 0x6f8c40, tuft: 0.22 },
    { id: 'timothy', name: 'TIMOTHY', comm: 'pasture',
      h: 0.78, blade: 0x86934c, tuft: 0.20, head: 0xa89a58 },
    { id: 'white_clover', name: 'WHITE CLOVER', comm: 'pasture',
      h: 0.16, blade: 0x54803e, tuft: 0.30, head: 0xe6e8dc },
    { id: 'tall_fescue', name: 'TALL FESCUE', comm: 'verge',
      h: 0.85, blade: 0x74853f, tuft: 0.26 },
    { id: 'colonial_bent', name: 'COLONIAL BENTGRASS', comm: 'verge',
      h: 0.42, blade: 0x7f9050, tuft: 0.24 },
    { id: 'reed_canary', name: 'REED CANARYGRASS', comm: 'verge',
      h: 1.55, blade: 0x8a9450, tuft: 0.34, head: 0xb9ae72,
      note: 'the tall coarse stuff that fills every unmown ditch on I-5' },
    { id: 'blue_wildrye', name: 'BLUE WILDRYE', comm: 'verge',
      h: 1.15, blade: 0x74875c, tuft: 0.28, head: 0x9aa478 },
    { id: 'velvet_grass', name: 'VELVET GRASS', comm: 'verge',
      h: 0.62, blade: 0x8d9a63, tuft: 0.25, head: 0xc2b6a0 },
    { id: 'slough_sedge', name: 'SLOUGH SEDGE', comm: 'wet',
      h: 0.95, blade: 0x64803c, tuft: 0.30 },
    { id: 'soft_rush', name: 'SOFT RUSH', comm: 'wet',
      h: 0.90, blade: 0x5d7a44, tuft: 0.20 },
    { id: 'creeping_buttercup', name: 'CREEPING BUTTERCUP', comm: 'wet',
      h: 0.20, blade: 0x4f7038, tuft: 0.32, head: 0xdcc032 },
    { id: 'green_fescue', name: 'GREEN FESCUE', comm: 'alpine',
      h: 0.24, blade: 0x69803f, tuft: 0.20 },
    { id: 'black_sedge', name: 'BLACK ALPINE SEDGE', comm: 'alpine',
      h: 0.20, blade: 0x5a6f44, tuft: 0.18 },
    { id: 'partridgefoot', name: 'PARTRIDGEFOOT', comm: 'alpine',
      h: 0.12, blade: 0x506a48, tuft: 0.24, head: 0xe4e2d2 }
  ];

  /* ==========================================================================
   * COLONY CHAINS — the shared "branch chain language" for clumping (v6.99)
   * ==========================================================================
   *
   * Douglas: "build a shrub/root system chaining and the same for grasses
   * where their subunits get aspect ratio stretching which makes them look
   * nice and natural as systems of ... a dozen of them but not overwhelmingly
   * upstaging other game elements ... a simple branch chain 'language' you
   * can back-end and utilize with rich variation" -- and then, correcting the
   * count: "rarely up to 12 but more like 2-5 most of the time."
   *
   * This is also what these plants ACTUALLY ARE. Blackberry and broom spread
   * clonally: a colony is one organism walking across the ground, not a dozen
   * individuals that happened to land together. Grass tussocks do the same.
   * So a chain is not a decoration, it is the correct model.
   *
   * THE LANGUAGE: one wandering walk. Each link steps a short distance in a
   * slowly-turning direction, and carries its own ASPECT RATIO -- independent
   * x / y / z stretch -- so no two units are the same proportion even though
   * they share one template. That is where the "rich variation" comes from
   * without a single extra mesh.
   *
   * THE COUNT is deliberately skewed: 2-5 nearly always, with a long thin
   * tail to 12 that fires about one colony in twelve. A roadside of
   * twelve-unit thickets would upstage everything else on screen, which is
   * the failure Douglas named in advance.
   *
   * Returns plain data. The caller decides what to do with it, which is what
   * makes it reusable for shrubs and grasses alike.
   */
  function colonyChain(seed, opts) {
    opts = opts || {};
    var h0 = plantHash(seed, 3);
    /* 2-5 typical; the tail to `max` is rare on purpose */
    var max = opts.max || 12;
    var n = 2 + Math.floor(plantHash(seed, 11) * 4);         /* 2..5 */
    if (h0 > 0.92) n = 6 + Math.floor(plantHash(seed, 17) * (max - 5));
    var step = opts.step || 1.15;
    var out = [];
    var ang = plantHash(seed, 23) * 6.2832;
    var dx = 0, dz = 0;
    for (var i = 0; i < n; i++) {
      var hA = plantHash(seed, i * 7 + 31);
      var hB = plantHash(seed, i * 7 + 47);
      var hC = plantHash(seed, i * 7 + 59);
      /* the walk turns gently rather than randomly -- a rhizome runs, it
       * does not scatter */
      ang += (hA - 0.5) * 1.1;
      var d = step * (0.55 + hB * 0.8);
      dx += Math.cos(ang) * d;
      dz += Math.sin(ang) * d;
      /* the founder is the biggest; the runners taper away from it */
      var age = 1 - (i / Math.max(1, n)) * 0.42;
      out.push({
        dx: dx, dz: dz,
        yaw: ang + (hC - 0.5) * 1.4,
        /* ASPECT RATIO: independent stretch per axis, so one template
         * produces wide low sprawlers and tall narrow shoots alike */
        sx: age * (0.80 + hA * 0.55),
        sy: age * (0.72 + hC * 0.70),
        sz: age * (0.80 + hB * 0.55)
      });
    }
    return out;
  }

  /** Which ground community a piece of road is standing in. */
  function communityFor(mp, elevM, farmed, wet) {
    if (elevM > 1150) return 'alpine';
    if (wet) return 'wet';
    if (farmed) return 'pasture';
    return 'verge';
  }

  function grassesFor(comm) {
    var out = [];
    for (var i = 0; i < GRASSES.length; i++) {
      if (GRASSES[i].comm === comm) out.push(GRASSES[i]);
    }
    return out;
  }

  function shrubsAt(mp, elevM, year) {
    var out = [];
    for (var i = 0; i < SHRUBS.length; i++) {
      var s = SHRUBS[i];
      if (elevM < s.minZ || elevM > s.maxZ) continue;
      if (s.since && year && year < s.since) continue;
      out.push(s);
    }
    return out;
  }

  /* --- geometry ------------------------------------------------------------ */
  function bx(w, h, d) {
    var G = global.AidGeo;
    return G ? G.bevelBox(w, h, d) : new T.BoxGeometry(w, h, d);
  }

  /* ==========================================================================
   * WHY THE SHRUBS LOOKED LIKE FURNITURE
   * ==========================================================================
   *
   * Douglas: "why is it that the shrubs look like big massive futon pillows
   * that are 8 feet in diameter rather than grasses and foxgloves and stuff."
   *
   * Because they were literally boxes. buildShrub() hung three or four bevelled
   * cubes on a stool of sticks, and a bevelled cube a metre across, lit flatly,
   * is a cushion. No amount of resizing fixes that -- an accurately-sized
   * cushion is still a cushion. The SHAPE was wrong, not the scale.
   *
   * What a shrub actually is, visually: a spray of thin twigs with LEAVES
   * hanging off the ends, and you see through it. Two properties, and the box
   * had neither. So:
   *
   *   - the twigs are RECURSIVE, the same self-similar branching the trees got,
   *     at depth 2 (a shrub is a small tree, structurally -- that is the whole
   *     point of doing this fractally);
   *   - the foliage is CROSSED PLANES at leaf scale, exactly the trick
   *     buildTuft has been using for the grass all along and which has always
   *     looked right. A pair of crossed quads reads as a leafy mass from any
   *     angle and you can see daylight through it.
   *
   * Cost: this is all BUILD TIME. Each species is built once as a template and
   * instanced by the caller, precisely as before -- the draw-call count does
   * not move. A shrub template is a couple of hundred triangles where the
   * cushion was about sixty, on a few dozen templates. That is nothing, and it
   * is bounded by the species table rather than by how many plants are drawn.
   */

  /* A thin four-sided prism between two points -- one twig segment. Appended
   * as raw triangles into `pos`. Same construction as the tree limbs. */
  function stick(pos, x0, y0, z0, x1, y1, z1, r0, r1) {
    var dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4;
    var ux = dx / len, uy = dy / len, uz = dz / len;
    var rx = 0, ry = 0, rz = 1;
    if (Math.abs(uz) > 0.9) { rx = 1; rz = 0; }
    var ax = uy * rz - uz * ry, ay = uz * rx - ux * rz, az = ux * ry - uy * rx;
    var am = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
    ax /= am; ay /= am; az /= am;
    var bx2 = uy * az - uz * ay, by2 = uz * ax - ux * az, bz2 = ux * ay - uy * ax;
    var c = [];
    for (var e = 0; e < 2; e++) {
      var px = e ? x1 : x0, py = e ? y1 : y0, pz = e ? z1 : z0, rr = e ? r1 : r0;
      for (var q = 0; q < 4; q++) {
        var s1 = (q === 0 || q === 3) ? 1 : -1;
        var s2 = (q < 2) ? 1 : -1;
        c.push(px + (ax * s1 + bx2 * s2) * rr,
               py + (ay * s1 + by2 * s2) * rr,
               pz + (az * s1 + bz2 * s2) * rr);
      }
    }
    var F = [0,1,5, 0,5,4, 1,2,6, 1,6,5, 2,3,7, 2,7,6, 3,0,4, 3,4,7];
    for (var f = 0; f < F.length; f++) {
      var ci = F[f] * 3;
      pos.push(c[ci], c[ci + 1], c[ci + 2]);
    }
  }

  /* A leaf cluster: two quads crossed at right angles, centred on a point and
   * turned to face `ang`. Sized in METRES, so a salal leaf is a salal leaf. */
  function leafQuad(pos, x, y, z, w, h, ang) {
    var ca = Math.cos(ang), sa = Math.sin(ang);
    for (var t = 0; t < 2; t++) {
      var c2 = t ? Math.cos(ang + 1.5708) : ca;
      var s2 = t ? Math.sin(ang + 1.5708) : sa;
      var hx = c2 * w * 0.5, hz = s2 * w * 0.5;
      var v = [
        x - hx, y - h * 0.5, z - hz,  x + hx, y - h * 0.5, z + hz,
        x + hx, y + h * 0.5, z + hz,
        x - hx, y - h * 0.5, z - hz,  x + hx, y + h * 0.5, z + hz,
        x - hx, y + h * 0.5, z - hz
      ];
      for (var i = 0; i < v.length; i++) pos.push(v[i]);
    }
  }

  function plantHash(a, b) {
    var x = (a * 374761393 + b * 668265263) >>> 0;
    x = (x ^ (x >>> 13)) >>> 0;
    x = Math.imul(x, 1274126177) >>> 0;
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  }

  /* The recursion. Wood goes in `wood`, leaves in `leaf`, so the two can
   * carry different materials without a second traversal. */
  function sprig(wood, leaf, x, y, z, dx, dy, dz, len, rad, depth, seed, LW, LH, cane) {
    var ex = x + dx * len, ey = y + dy * len, ez = z + dz * len;
    stick(wood, x, y, z, ex, ey, ez, rad, rad * 0.7);
    if (depth <= 0) {
      /* THE TIP CARRIES THE LEAVES -- a small rosette rather than one quad,
       * because a single crossed pair at a branch tip reads as a flag. */
      for (var j = 0; j < 2; j++) {
        var hh = plantHash(seed, j + 41);
        leafQuad(leaf, ex + (hh - 0.5) * LW * 0.6,
                 ey + LH * (0.25 + j * 0.35),
                 ez + (plantHash(seed, j + 77) - 0.5) * LW * 0.6,
                 LW, LH, hh * 3.14159);
      }
      return;
    }
    var kids = 2 + (plantHash(seed, depth) > 0.55 ? 1 : 0);
    for (var i = 0; i < kids; i++) {
      var h = plantHash(seed, i * 13 + depth * 31);
      var a = (i / kids) * 6.2832 + h * 1.6;
      var tilt = 0.62 * (0.6 + h * 0.8);
      var nx = dx + Math.cos(a) * tilt;
      /* ...and then fall over. A cane loses its upward component fast and
       * goes NEGATIVE at the tips, which is the arch. An ordinary shrub keeps
       * the old gentle upward bias. */
      var ny = cane ? (dy * 0.42 - 0.16) : (dy * 0.66 + 0.14);
      var nz = dz + Math.sin(a) * tilt;
      var m = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      var f = 0.5 + h * 0.45;
      sprig(wood, leaf, x + dx * len * f, y + dy * len * f, z + dz * len * f,
            nx / m, ny / m, nz / m, len * 0.66 * (0.85 + h * 0.3),
            rad * 0.62, depth - 1, seed + i * 7 + depth, LW, LH, cane);
    }
  }

  function geoOf(pos) {
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
    g.computeVertexNormals();
    return g;
  }

  /* One plant, built as a template and instanced by the caller.
   *
   * SPREAD IS A RADIUS IN METRES and is completely independent of height --
   * the same contract the trees hold to, and for the same reason. The old code
   * derived the foliage box from the height, which is how a tall thin spike
   * became a wide cube. */
  function buildWild(w, month) {
    var g = new T.Group();
    var spread = w.spread || Math.min(0.55, w.h * 0.28);
    var seed = w.id.length * 61 + (w.h * 100) | 0;

    /* A FORB IS NOT A BUSH. Foxglove, fireweed, lupine and paintbrush are a
     * basal clump of leaves and one vertical stalk -- so a spike gets a real
     * stalk and low leaves, and does NOT get branched into a shrub. */
    var wood = [], leaf = [];
    var stemH = w.h * (w.spike ? 0.94 : 0.62);

    if (w.spike) {
      stick(wood, 0, 0, 0, 0, stemH, 0, 0.016, 0.009);
      /* the basal rosette, at ankle height where it belongs */
      for (var i = 0; i < 5; i++) {
        var a = (i / 5) * 6.2832;
        leafQuad(leaf, Math.cos(a) * spread * 0.45, w.h * 0.10,
                 Math.sin(a) * spread * 0.45,
                 spread * 0.85, w.h * 0.20, a);
      }
      /* a few stem leaves going up the stalk */
      for (var k = 0; k < 3; k++) {
        leafQuad(leaf, 0, w.h * (0.25 + k * 0.16), 0,
                 spread * 0.55, w.h * 0.13, k * 1.1);
      }
    } else {
      /* a low branching forb: two or three sprigs off a short base */
      var basal = 3;
      for (var b = 0; b < basal; b++) {
        var ab = (b / basal) * 6.2832 + 0.5;
        sprig(wood, leaf, 0, 0, 0,
              Math.cos(ab) * 0.42, 1, Math.sin(ab) * 0.42,
              w.h * 0.40, 0.014, 1, seed + b * 5,
              Math.min(0.22, spread * 0.7), Math.min(0.16, w.h * 0.22));
      }
    }

    var wm = new T.Mesh(geoOf(wood), mat(w.twig || 0x5f6a3e));
    g.add(wm);
    g.add(new T.Mesh(geoOf(leaf), foliageMat(w.leaf, 'leaf', 2)));

    if (inBloom(w, month)) {
      if (w.spike) {
        /* THE RACEME. A spire of small florets up one side of the stalk is
         * the whole reason a foxglove reads at fifty miles an hour, and it is
         * the one part that genuinely wants to be solid rather than planar. */
        var bl = [];
        for (var f = 0; f < 7; f++) {
          var fy = w.h * (0.56 + f * 0.055);
          var fr = 0.055 * (1 - f * 0.09);
          stick(bl, 0, fy, 0, spread * 0.30, fy - 0.02, 0, fr, fr * 0.5);
        }
        g.add(new T.Mesh(geoOf(bl), mat(w.bloom)));
      } else {
        var hd = [];
        for (var q = 0; q < 4; q++) {
          var aq = (q / 4) * 6.2832;
          leafQuad(hd, Math.cos(aq) * spread * 0.5, w.h * 0.88,
                   Math.sin(aq) * spread * 0.5, spread * 0.5, 0.07, aq);
        }
        g.add(new T.Mesh(geoOf(hd), foliageMat(w.bloom, 'bloom', 4)));
      }
    }
    g.userData.species = w.id;
    return g;
  }

  /* One shrub: a stool of recursive stems with leaves on the twig tips. Bare
   * in winter for the species known for their twig colour (red-osier), which
   * is the point of having the twig structure visible at all. */
  function buildShrub(s, month) {
    var g = new T.Group();
    var bare = (month === 12 || month <= 3);
    var leafC = bare && s.twig ? s.twig : s.leaf;
    var seed = s.id.length * 97 + Math.round(s.spread * 100);

    /* LEAF SIZE IS A REAL MEASUREMENT, not a fraction of the bush. Salal and
     * Oregon grape carry a leaf around 60-90 mm; a huckleberry's is half that.
     * Deriving it from the shrub's size is exactly the mistake that produced
     * the cushions, so it is capped hard. */
    var LW = Math.min(0.13, Math.max(0.05, s.spread * 0.18));
    var LH = LW * 1.25;

    /* DEPTH IS GRADED BY MASS (v6.99).
     *
     * Douglas: "part of the futon objection was also the fact they were blunt
     * voxel polygonal cubes as much as the size ... it would be less
     * objectionable for a blackberry thing to be the size of the offending
     * futon things IF the blackberry bushes had A+++ nearly god-tier fractal
     * eye candy to them. achieve the modest amount of this which is
     * realistic."
     *
     * Exactly right, and it is the argument for spending the detail WHERE THE
     * MASS IS. A big shrub is the one that has to justify its volume; a
     * groundcover at ankle height does not, and paying the same recursion for
     * it would be waste. So depth follows size:
     *
     *   big (mound / thicket class)  depth 3, 7 stems
     *   ordinary shrub               depth 2, 5 stems   (unchanged)
     *   low groundcover              depth 2, 4 stems   (unchanged)
     *
     * Depth 3 is roughly 2.5x the segments of depth 2 -- about 25 twig
     * segments per stem against 10, with the leaf rosettes multiplying with
     * the tips. It is affordable because this is ALL BUILD TIME: one template
     * per species per month, instanced by the caller, so the draw-call count
     * does not move at all. Depth 4 was tried in the head and rejected -- the
     * silhouette stops improving and the tip count runs away.
     *
     * CANES. A bramble is not a vase, it is a fountain: long canes that rise
     * and ARCH OVER under their own weight, which is the single most
     * recognisable thing about a blackberry mound and the reason it reads as
     * a mound rather than a cube. `cane` shrubs start steeper and get a
     * downward bias applied through the recursion. */
    var wood = [], leaf = [];
    /* TRANCHE 2 (v7.03): the mid-size shrubs join the big ones at depth 3.
     * Measured cost at depth 3 was 1,700-2,400 triangles on a template that
     * is built once and instanced, against 430-590 at depth 2 -- and the
     * draw-call count did not move at all, because none of this is per-plant.
     * So the ceiling on this axis is template build time, not frame time,
     * and there is room. Groundcover stays at 2: an ankle-high plant has no
     * silhouette to spend recursion on. */
    var big = (s.spread >= 1.4 || s.h >= 2.0);
    var mid = (s.spread >= 0.9 || s.h >= 1.4);
    var depth = big ? 3 : (mid ? 3 : 2);
    var stems = big ? 7 : (mid ? 6 : (s.spread > 1.0 ? 5 : 4));
    var caney = /blackberry|broom|osier|ocean_spray/.test(s.id);
    for (var i = 0; i < stems; i++) {
      var a = (i / stems) * 6.2832 + 0.4;
      /* stems fan OUTWARD from the stool -- that vase shape is most of what
       * makes a shrub read as a shrub */
      var out = 0.34 + plantHash(seed, i) * 0.22;
      if (caney) out *= 0.55;          /* canes leave the stool tighter... */
      sprig(wood, leaf, 0, 0, 0,
            Math.cos(a) * out, 1, Math.sin(a) * out,
            s.h * (caney ? 0.58 : 0.46), 0.020, depth,
            seed + i * 11, LW, LH, caney ? 1 : 0);
    }

    var wm = new T.Mesh(geoOf(wood), mat(s.twig || 0x5a4a3a));
    g.add(wm);
    if (!bare || !s.twig) {
      g.add(new T.Mesh(geoOf(leaf), foliageMat(leafC, 'leaf', 6)));
    }

    if (s.bloom && s.months.indexOf(month) >= 0) {
      var bl = [];
      for (var k = 0; k < 6; k++) {
        var ak = (k / 6) * 6.2832;
        leafQuad(bl, Math.cos(ak) * s.spread * 0.55, s.h * (0.72 + (k % 2) * 0.12),
                 Math.sin(ak) * s.spread * 0.55, s.spread * 0.36, 0.09, ak);
      }
      g.add(new T.Mesh(geoOf(bl), foliageMat(s.bloom, 'bloom', 8)));
    }
    g.userData.shrub = s.id;
    return g;
  }

  /* ---- INSTANCED GROUND COVER ---------------------------------------------
   *
   * Grass has to be DENSE to read as grass, and dense means instanced: one
   * draw call per species per window rather than one clone per tuft. A tuft
   * is a handful of crossed blades, which at any distance a driver ever sees
   * it is entirely sufficient and is what every game has always done.
   *
   * Geometry is normalised to unit height and unit radius, the same contract
   * the trees hold, so the instance matrix is scale(tuft, h, tuft) in metres
   * and no caller can get the proportions wrong. */
  function buildTuft(gr) {
    var parts = [];
    var blades = 7;
    for (var i = 0; i < blades; i++) {
      var a = (i / blades) * 3.14159;
      var lean = ((i % 3) - 1) * 0.22;
      var b = new T.PlaneGeometry(0.30, 1.0);
      b.translate(0, 0.5, 0);
      b.rotateZ(lean);
      b.rotateY(a);
      parts.push(b);
    }
    if (gr.head) {
      var hd = new T.PlaneGeometry(0.16, 0.26);
      hd.translate(0, 0.92, 0);
      parts.push(hd);
      var hd2 = hd.clone();
      hd2.rotateY(1.57);
      parts.push(hd2);
    }
    /* Convert first, then measure — same two faults as trees.js merge(), and
     * the same fix. toNonIndexed() WARNS when there is no index (that is the
     * `already non-indexed` spam in the console), and an indexed part grows
     * when converted, so sizing the buffer from the pre-conversion counts
     * silently truncated the merge. See the note in trees.js. */
    var conv = [], total = 0, p;
    for (p = 0; p < parts.length; p++) {
      var g0 = parts[p];
      if (g0.index && g0.toNonIndexed) g0 = g0.toNonIndexed();
      conv.push(g0);
      total += g0.attributes.position.count;
    }
    var pos = new Float32Array(total * 3);
    var o = 0;
    for (var q = 0; q < conv.length; q++) {
      var gg = conv[q];
      var pa = gg.attributes.position.array;
      for (var k = 0; k < pa.length; k++) pos[o + k] = pa[k];
      o += pa.length;
    }
    var out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.computeVertexNormals();
    return out;
  }

  function GroundCover() {
    this.root = new T.Group();
    this.groups = [];
    this.maxPer = 900;
    for (var i = 0; i < GRASSES.length; i++) {
      var gr = GRASSES[i];
      var mesh = new T.InstancedMesh(
        buildTuft(gr),
        new T.MeshLambertMaterial({ color: gr.blade, flatShading: true,
                                    side: T.DoubleSide }),
        this.maxPer);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.groups.push({ gr: gr, mesh: mesh, n: 0 });
      this.root.add(mesh);
    }
    this.byId = {};
    for (var j = 0; j < this.groups.length; j++) {
      this.byId[this.groups[j].gr.id] = this.groups[j];
    }
    this._m = new T.Object3D();
  }

  GroundCover.prototype.begin = function () {
    for (var i = 0; i < this.groups.length; i++) this.groups[i].n = 0;
  };

  /** Place one tuft. `h` and `radius` are metres; scale is never derived
   *  from the other. */
  GroundCover.prototype.add = function (gr, x, y, z, yaw, scaleH, scaleR) {
    var g = this.byId[gr.id];
    if (!g || g.n >= this.maxPer) return false;
    var d = this._m;
    d.position.set(x, y, z);
    d.rotation.set(0, yaw || 0, 0);
    d.scale.set(gr.tuft * (scaleR || 1), gr.h * (scaleH || 1),
                gr.tuft * (scaleR || 1));
    d.updateMatrix();
    g.mesh.setMatrixAt(g.n++, d.matrix);
    return true;
  };

  GroundCover.prototype.end = function () {
    for (var i = 0; i < this.groups.length; i++) {
      var g = this.groups[i];
      g.mesh.count = g.n;
      g.mesh.instanceMatrix.needsUpdate = true;
    }
  };

  /** Autumn and winter take the colour out of the sward. */
  GroundCover.prototype.setSeason = function (month) {
    var winter = (month === 12 || month <= 2);
    var autumn = (month === 9 || month === 10 || month === 11);
    for (var i = 0; i < this.groups.length; i++) {
      var g = this.groups[i];
      var c = g.gr.blade;
      if (winter) c = 0x6a7250;
      else if (autumn) c = 0x8a8a50;
      g.mesh.material.color.setHex(c);
    }
  };

  /* One crop plant — fruit / ears / cut hay only in harvest months. */
  function buildCrop(c, month) {
    var g = new T.Group();
    var ripe = inHarvest(c, month);
    var green = inGreen(c, month);
    var mo = month || 7;

    if (!green && c.form !== 'trellis' && c.form !== 'nursery') {
      /* dormant: stubble / bare bed — still reads as a field */
      var stub = new T.Mesh(bx(0.9, 0.12, 0.9), mat(0x6a6048));
      stub.position.y = 0.06;
      g.add(stub);
      g.userData.crop = c.id;
      return g;
    }

    if (c.form === 'trellis') {
      var post = new T.Mesh(bx(0.09, c.h, 0.09), mat(c.post || 0x6d6152));
      post.position.y = c.h / 2;
      g.add(post);
      /* wire line read */
      g.add(new T.Mesh(bx(0.02, 0.02, 0.9), mat(0x8a8a88)));
      if (green) {
        var cane = new T.Mesh(bx(0.60, c.h * 0.70, 0.28), mat(c.leaf));
        cane.position.y = c.h * 0.58;
        g.add(cane);
      }
      if (ripe && c.fruit) {
        var berry = new T.Mesh(bx(0.52, 0.14, 0.22), mat(c.fruit));
        berry.position.y = c.h * 0.46;
        g.add(berry);
      }
    } else if (c.form === 'mound') {
      var mound = new T.Mesh(bx(0.72, c.h, 0.72), mat(c.leaf));
      mound.position.y = c.h / 2;
      g.add(mound);
      if (ripe && c.fruit) {
        var fr = new T.Mesh(bx(0.62, 0.08, 0.62), mat(c.fruit));
        fr.position.y = c.h * 0.85;
        g.add(fr);
      }
    } else if (c.form === 'bush') {
      var bush = new T.Mesh(bx(0.95, c.h, 0.95), mat(c.leaf));
      bush.position.y = c.h * 0.55;
      g.add(bush);
      if (ripe && c.fruit) {
        var bb = new T.Mesh(bx(0.85, 0.12, 0.85), mat(c.fruit));
        bb.position.y = c.h * 0.92;
        g.add(bb);
      }
    } else if (c.form === 'stalk') {
      var stalk = new T.Mesh(bx(0.16, c.h, 0.16), mat(c.leaf));
      stalk.position.y = c.h / 2;
      g.add(stalk);
      /* leaf blades */
      g.add(new T.Mesh(bx(0.55, c.h * 0.55, 0.06), mat(c.leaf)));
      if (ripe) {
        var tass = new T.Mesh(bx(0.34, 0.30, 0.34), mat(c.fruit || 0xa8963f));
        tass.position.y = c.h * 0.92;
        g.add(tass);
        /* ear */
        var ear = new T.Mesh(bx(0.12, 0.28, 0.12), mat(c.fruit || 0xc8a838));
        ear.position.set(0.12, c.h * 0.55, 0);
        g.add(ear);
      } else if (green) {
        var soft = new T.Mesh(bx(0.28, 0.18, 0.28), mat(c.leaf));
        soft.position.y = c.h * 0.9;
        g.add(soft);
      }
    } else if (c.form === 'vine') {
      /* pumpkin / squash — vine mat + fruit at harvest */
      var vine = new T.Mesh(bx(1.40, 0.12, 1.40), mat(c.leaf));
      vine.position.y = 0.08;
      g.add(vine);
      if (ripe && c.fruit) {
        var pump = new T.Mesh(bx(0.55, 0.42, 0.55), mat(c.fruit));
        pump.position.set(0.2, 0.28, 0.1);
        g.add(pump);
      }
    } else if (c.form === 'sward') {
      var hgt = c.h;
      if (ripe) hgt *= 0.55; /* cut hay is shorter / windrow colour */
      var sw = new T.Mesh(bx(1.30, hgt, 1.30), mat(ripe ? (c.fruit || 0xc8b86a) : c.leaf));
      sw.position.y = hgt / 2;
      g.add(sw);
    } else {
      var sw2 = new T.Mesh(bx(1.30, c.h, 1.30), mat(c.leaf));
      sw2.position.y = c.h / 2;
      g.add(sw2);
    }
    g.userData.crop = c.id;
    g.userData.ripe = ripe;
    return g;
  }

  global.AidFlora = {
    init: function (three) { T = three; },
    CROPS: CROPS,
    WILD: WILD,
    SHRUBS: SHRUBS,
    colonyChain: colonyChain,
    GRASSES: GRASSES,
    cropShare: cropShare,
    cropFor: cropFor,
    inHarvest: inHarvest,
    inGreen: inGreen,
    wildAt: wildAt,
    shrubsAt: shrubsAt,
    grassesFor: grassesFor,
    communityFor: communityFor,
    inBloom: inBloom,
    buildWild: buildWild,
    buildShrub: buildShrub,
    buildCrop: buildCrop,
    GroundCover: GroundCover,
    /* Maple Falls is the hinge: farmed below, wild above. */
    FARM_TOP_MP: 22.89,
    WILD_BASE_MP: 22.0
  };
})(window);
