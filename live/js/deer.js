/* deer.js — the thing that comes out of the trees.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * ---------------------------------------------------------------------------
 * Douglas: "re-use the cow 3D models but change them to look like deer for the
 * rare case deer cross the road on SR-542 at any point milepost 18 up to about
 * milepost 52. let it be possible to collide with the deer for a collision.
 * remember deer cross in bunches (not all the time but sometimes) and also
 * have smaller does/fawns."
 *
 * And then: "perhaps some lesser chances on SR-9 and SR-20 for deer. figure
 * out where they would appropriately appear in Canada side too."
 *
 * ---------------------------------------------------------------------------
 * WHAT ANIMAL THIS ACTUALLY IS
 *
 * Columbian black-tailed deer, Odocoileus hemionus columbianus. It is the deer
 * of the whole west side of the Cascades and it is what you hit on SR-542. It
 * matters that it is not a white-tailed deer, because the two look different
 * in the one moment you ever see one: a blacktail is stockier, its ears are
 * much larger for its head, its tail is a small BLACK triangle rather than a
 * broad white flag, and when it is alarmed it does not run, it STOTS -- all
 * four feet at once, which is unmistakable and is why the crossing animation
 * bounces rather than sprints.
 *
 * Higher up, above about MP 45 in summer, the same species grades into animals
 * with the mule-deer character of the interior: bigger still, ears bigger
 * again. Both are drawn.
 *
 * ---------------------------------------------------------------------------
 * REUSING THE COW, HONESTLY
 *
 * The livestock builder is the right skeleton -- barrel, neck, head, four
 * legs, tail, all boxes -- and Douglas asked for it to be reused. But a deer
 * is not a small cow and scaling one down produces a calf, not a doe. The
 * proportions that actually differ, and all of them are changed here:
 *
 *   LEGS      far longer relative to the body, and much thinner. A deer is
 *             mostly legs; a cow is mostly barrel. This is the single biggest
 *             silhouette cue and it is the one a scaled cow gets wrong.
 *   BODY      shorter, shallower, and it TAPERS -- deep at the shoulder,
 *             tucked at the flank. A cow's barrel is a slab.
 *   NECK      long, thin and carried HIGH and forward, not level.
 *   HEAD      small and wedge-shaped, with the big ears out sideways.
 *   RUMP      higher than the shoulder on a young animal, and carrying the
 *             pale patch that is the last thing you see of one.
 *   TAIL      short, held down, black on top.
 *   ANTLERS   bucks only, and only in season -- see `antlerMonths`.
 *
 * Nothing here is a scaled cow. It is the same PRIMITIVES and the same
 * material cache, rebuilt to the right proportions, which is what "re-use the
 * model with good effort" ought to mean.
 */
(function (global) {
  'use strict';

  var T = null;
  var MATS = {};

  function mat(colour) {
    if (!MATS[colour]) {
      MATS[colour] = new T.MeshLambertMaterial({ color: colour,
                                                 flatShading: true });
    }
    return MATS[colour];
  }

  function bx(w, h, d) {
    var G = global.AidGeo;
    return G ? G.bevelBox(w, h, d) : new T.BoxGeometry(w, h, d);
  }

  /* ---- the animals --------------------------------------------------------
   *
   * `size` is a straight scale on a 1.0 doe. Real figures: a Columbian
   * blacktail doe stands about 0.85 m at the shoulder and weighs 45-60 kg; a
   * mature buck is half again as heavy and noticeably taller; a fawn at the
   * age you see them beside the road in July is barely knee height.
   *
   * `share` is per mille within a crossing group. A bunch is overwhelmingly
   * does and fawns -- bucks are solitary outside the rut -- which is why the
   * buck share is low and why a group with a buck in it feels like an event.
   */
  /* `family` decides which builder draws it and how it moves. `mass` is real
   * kilogrammes and it is the ONLY thing the collision consults, because what
   * an animal does to an ambulance is a question about its mass and its ride
   * height, not about how it is drawn. See MASS_REF below. */
  var KINDS = [
    { id: 'doe', name: 'BLACKTAIL DOE', family: 'cervid', size: 1.00,
      share: 460, mass: 55,
      hide: 0x7d6a52, belly: 0xd8cbb2, rump: 0xcfc0a4, antlers: 0,
      note: 'the ordinary animal. Grey-brown in winter, redder in summer' },
    { id: 'yearling', name: 'YEARLING', family: 'cervid', size: 0.82,
      share: 240, mass: 35,
      hide: 0x836f55, belly: 0xd4c7ae, rump: 0xcabb9f, antlers: 0,
      note: 'last year\'s fawn, still with its mother' },
    { id: 'fawn', name: 'FAWN', family: 'cervid', size: 0.55,
      share: 190, mass: 15,
      hide: 0x8a7358, belly: 0xd8cdb6, rump: 0xcdbfa4, antlers: 0,
      spots: true,
      note: 'spotted into its first autumn. Always with a doe, never alone' },
    { id: 'buck', name: 'BLACKTAIL BUCK', family: 'cervid', size: 1.22,
      share: 80, mass: 90,
      hide: 0x6f5d47, belly: 0xcabda4, rump: 0xc3b498, antlers: 3,
      note: 'heavier, thicker necked in the rut, and the one carrying antlers' },
    { id: 'muley', name: 'MULE DEER', family: 'cervid', size: 1.30,
      share: 30, mass: 100,
      hide: 0x8a7860, belly: 0xd6c9b0, rump: 0xe4dcc6, antlers: 2,
      ears: 1.45,
      note: 'higher up and drier. Bigger ears again, and a white rump you can ' +
            'see from a long way off' },

    /* ---- UP THE MOUNTAIN ---------------------------------------------------
     *
     * Douglas: bears, cougars, deer, coyotes, up on Hannegan -- and "a fair
     * amount even above milepost 35 up to the ski area on SR-542 too."
     *
     * Both are right, and the second one is the more interesting claim,
     * because it is where the animals actually are. Above Glacier the highway
     * runs inside the Mt Baker-Snoqualmie: unbroken timber on both sides, a
     * river in the bottom, no fences and no farmland. That is bear country in
     * a way the Nooksack valley floor is not.
     *
     * WHAT LIVES HERE, honestly:
     *
     *   BLACK BEAR   Ursus americanus altifrontalis, the coastal subspecies.
     *                Washington has one of the largest populations in the
     *                country and the west-side Cascades are the heart of it.
     *                Almost always black on this side of the mountains --
     *                the cinnamon phase is an interior animal -- so the
     *                brown one here is rare and worth the surprise when it
     *                happens. A sow travels with cubs; a boar is alone.
     *
     *   COUGAR       Puma concolor. Present in real density, seen almost
     *                never, and that asymmetry is the whole character of the
     *                animal. Always alone, always crossing FAST, and gone.
     *                It should be the rarest thing in the game that is not
     *                scripted.
     *
     *   COYOTE       everywhere, at every elevation, and the one you will
     *                actually meet. Trots rather than bolts, often stops in
     *                the road to look at you, which is exactly the behaviour
     *                that gets them hit.
     *
     *   BOBCAT       common but tiny and nocturnal-ish. Included because it
     *                belongs, weighted low.
     */
    { id: 'bear', name: 'BLACK BEAR', family: 'bear', size: 1.00,
      share: 0, mass: 115, solid: true,
      hide: 0x1d1a18, belly: 0x24201d, muzzle: 0x6a5540,
      note: 'boar. Coastal black bear -- black, heavy, low, and it does not ' +
            'go over the bonnet' },
    { id: 'sow', name: 'BLACK BEAR SOW', family: 'bear', size: 0.90,
      share: 0, mass: 85, solid: true,
      hide: 0x201c19, belly: 0x272320, muzzle: 0x6f5a44,
      note: 'with cubs, and she crosses last -- behind them, never in front' },
    { id: 'cub', name: 'BEAR CUB', family: 'bear', size: 0.46,
      share: 0, mass: 20,
      hide: 0x241f1b, belly: 0x2b2622, muzzle: 0x6f5a44,
      note: 'never alone. Two is the usual litter here, three happens' },
    { id: 'cinnamon', name: 'CINNAMON BEAR', family: 'bear', size: 0.96,
      share: 0, mass: 105, solid: true,
      hide: 0x6b3a1e, belly: 0x7a462a, muzzle: 0x9a7550,
      note: 'the brown colour phase. Rare west of the crest -- a real event' },
    { id: 'cougar', name: 'COUGAR', family: 'cat', size: 1.00,
      share: 0, mass: 62, solitary: true,
      hide: 0xa08055, belly: 0xd8caae, muzzle: 0xe8e0cc, tailTip: 0x2a231c,
      note: 'always alone, always fast, and you will not get a second look' },
    { id: 'bobcat', name: 'BOBCAT', family: 'cat', size: 0.46,
      share: 0, mass: 10, solitary: true,
      hide: 0x9a8560, belly: 0xd6c8ac, muzzle: 0xe0d6bc, tailTip: 0x2a231c,
      bob: true,
      note: 'half the length, a stub tail, and barred legs' },
    { id: 'coyote', name: 'COYOTE', family: 'canid', size: 0.72,
      share: 0, mass: 13,
      hide: 0x8b7a5e, belly: 0xcfc2a6, muzzle: 0x6e5f47,
      note: 'the one you will actually meet. Trots, and stops to look at you' }
  ];

  /* A blacktail doe is the reference animal for the collision, because she is
   * what the impact model was written against. Everything else is scaled off
   * her real mass. */
  var MASS_REF = 55;

  /* Antlers are grown in spring, hard by late August, carried through the rut
   * and cast between January and March. A buck in April has none. */
  var ANTLER_MONTHS = [8, 9, 10, 11, 12, 1];

  function kindById(id) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].id === id) return KINDS[i];
    return KINDS[0];
  }

  /* ---- where deer are ------------------------------------------------------
   *
   * `rate` is the chance that any given kilometre of road carries a crossing,
   * before the seed is consulted. These are deliberately LOW: Douglas said
   * "not all the time but sometimes", and a hazard you meet every mile stops
   * being a hazard and becomes traffic.
   *
   * SR-542 is the headline and gets the widest window and the highest rate --
   * MP 18 to MP 52 is exactly what he asked for, and it is right: below 18 the
   * valley is farmed and fenced, above 52 the road is in rock and snow.
   *
   * The others are reasoned rather than asserted:
   *
   *   SR-9    the Van Zandt-Acme-Wickersham stretch runs against forested
   *           hillside on one side and river bottom on the other for its whole
   *           length, which is the classic crossing geometry. Rate below 542
   *           only because the road is straighter and better sighted.
   *   SR-20   the Sedro-Woolley end is wooded; the Burlington flats are not.
   *   I-5     deer are struck on the Chuckanut and Lake Samish stretch every
   *           year -- it is forested, steep-sided and fenced only in places.
   *           Nothing south of Everett and nothing on the Skagit flats.
   *   CANADA  the Fraser Valley uplands east of Langley carry blacktail in the
   *           same numbers the Nooksack does; Aldergrove and the Abbotsford
   *           benchlands especially. The Richmond and Delta bog is farmland
   *           and dyke and gets a token rate, not zero -- there are genuinely
   *           deer in Delta -- and the city end gets none.
   */
  /* ---- WHICH ANIMALS, WHERE ------------------------------------------------
   *
   * A pool is a list of `{ id, share }`. A stage or a band that names no pool
   * gets the deer pool, which is built from the `share` already on KINDS --
   * so every entry that existed before this table did still means exactly
   * what it meant, and nothing had to be rewritten to add bears.
   * (`ADDITIVE_IDENTITY_PLAYBOOK`: declare what is true, and let absence mean
   * the default rather than inventing a `kind: 'deer-only'` field.)
   *
   * Shares are per mille within the pool and they are meant to be read as a
   * statement about the country, not as difficulty tuning:
   *
   *   MOUNTAIN_542 -- above Glacier. Deer still dominate because deer are
   *   still the animal you see. Coyotes next. Bear is a real but occasional
   *   sighting, cougar is nearly never, and the cinnamon phase is nearly
   *   never within that.
   *
   *   HANNEGAN -- five miles of one-lane forest road up a creek valley with
   *   no houses, no traffic and a wilderness boundary at the top of it. The
   *   proportions invert: this is the one place in the game where a bear is
   *   an ordinary thing to meet and the deer are the minority.
   */
  var POOLS = {
    mountain_542: [
      { id: 'doe', share: 300 }, { id: 'yearling', share: 155 },
      { id: 'fawn', share: 120 }, { id: 'buck', share: 75 },
      { id: 'muley', share: 40 },
      { id: 'coyote', share: 175 },
      { id: 'bear', share: 62 }, { id: 'sow', share: 38 },
      { id: 'cinnamon', share: 8 },
      { id: 'bobcat', share: 20 }, { id: 'cougar', share: 7 }
    ],
    hannegan: [
      { id: 'doe', share: 150 }, { id: 'yearling', share: 70 },
      { id: 'fawn', share: 55 }, { id: 'buck', share: 45 },
      { id: 'muley', share: 30 },
      { id: 'coyote', share: 175 },
      { id: 'bear', share: 210 }, { id: 'sow', share: 140 },
      { id: 'cinnamon', share: 25 },
      { id: 'bobcat', share: 65 }, { id: 'cougar', share: 35 }
    ]
  };

  /** The implicit pool: whatever KINDS declares a `share` for. */
  var DEER_POOL = null;
  function deerPool() {
    if (!DEER_POOL) {
      DEER_POOL = [];
      for (var i = 0; i < KINDS.length; i++) {
        if (KINDS[i].share > 0) {
          DEER_POOL.push({ id: KINDS[i].id, share: KINDS[i].share });
        }
      }
    }
    return DEER_POOL;
  }

  function poolByName(name) {
    if (!name) return deerPool();
    return POOLS[name] || deerPool();
  }

  var RANGE = {
    /* Two bands, because the road is two different countries. Below Glacier
     * it is farmed valley with fences and it is deer. Above MP 35 it is
     * unbroken national forest to the ski area, and Douglas is right that it
     * should carry a fair amount of everything. The old single band is the
     * lower one, unchanged in extent and rate. */
    baker_stjoe:        { lo: 18, hi: 52, rate: 0.115, unit: 'mi',
                          bands: [
                            { lo: 18, hi: 35, rate: 0.115 },
                            { lo: 35, hi: 52, rate: 0.150,
                              pool: 'mountain_542' }
                          ] },
    nooksack_sr9:       { lo: 58, hi: 80, rate: 0.070, unit: 'mi' },
    /* Full WSDOT band Sedro (MP 65) → Ault Field (MP 35); flats densest mid. */
    skagit_sr20:        { lo: 34, hi: 66, rate: 0.040, unit: 'mi' },
    everson_north:      { lo: 80, hi: 92, rate: 0.040, unit: 'mi' },
    sumas_north:        { lo: 88, hi: 99, rate: 0.045, unit: 'mi' },
    /* I-5: the forested Chuckanut / Lake Samish corridor only */
    harborview_i5:      { lo: 240, hi: 252, rate: 0.030, unit: 'mi' },
    i5_north_peacearch: { lo: 258, hi: 268, rate: 0.020, unit: 'mi' },
    lynden_west:        { lo: 0,  hi: 12,  rate: 0.020, unit: 'mi' },
    axton_west:         { lo: 0,  hi: 12,  rate: 0.018, unit: 'mi' },
    polerd_west:        { lo: 0,  hi: 12,  rate: 0.018, unit: 'mi' },
    /* British Columbia. Kilometre scales, so the windows are in km. */
    fraser_vgh:         { lo: 0,  hi: 60,  rate: 0.045, unit: 'km' },
    lynden_vgh:         { lo: 0,  hi: 55,  rate: 0.050, unit: 'km' },
    peacearch_vgh:      { lo: 4,  hi: 34,  rate: 0.012, unit: 'km' },
    sumas_abbotsford:   { lo: 0,  hi: 20,  rate: 0.045, unit: 'km' },

    /* ---- THE FOREST SERVICE SPURS -----------------------------------------
     *
     * These carry along-road mileposts 0..5, not SR-542's scale, so the band
     * is the whole road. The rate is far and away the highest in the game and
     * that is not a difficulty decision -- it is five miles of single-lane
     * gravel up a creek valley inside a national forest, with a wilderness
     * boundary at the end of it and no through traffic to keep anything off
     * the road. You are the only vehicle up here. The animals know that. */
    hannegan_rd:        { lo: 0,  hi: 6,   rate: 0.62, unit: 'mi',
                          pool: 'hannegan' },
    church_mtn_rd:      { lo: 0,  hi: 5,   rate: 0.44, unit: 'mi',
                          pool: 'hannegan' },
    /* lower, closer to the valley, so the mix is the highway's rather than
     * the wilderness one */
    southpass_rd:       { lo: 0,  hi: 6,   rate: 0.26, unit: 'mi',
                          pool: 'mountain_542' },
    silverlake_rd:      { lo: 0,  hi: 5,   rate: 0.24, unit: 'mi',
                          pool: 'mountain_542' }
  };

  /** Which band of a stage covers this milepost. A stage with no `bands` is
   *  its own single band -- again, absence means the obvious thing. */
  function bandFor(R, mp) {
    if (R.bands) {
      for (var i = 0; i < R.bands.length; i++) {
        var b = R.bands[i];
        if (mp >= b.lo && mp <= b.hi) return b;
      }
      return null;
    }
    if (mp < R.lo || mp > R.hi) return null;
    return R;
  }

  /** Deterministic 0..1 from a stage, a milepost bucket and the run seed.
   *
   * THE SALT HAS TO BE AVALANCHED, NOT XORED IN AT THE END.
   *
   * The first cut of this XORed the salt into the accumulator immediately
   * before a single xorshift32, which is far too little mixing to decorrelate
   * two draws that differ only in the salt. The consequence was invisible in
   * the source and obvious in the harness: the crossing GATE draws on salt 1
   * and the group SIZE draws on salt 2, so once the gate had selected the
   * rare buckets where draw-1 lands under 0.046, draw-2 was confined to a
   * narrow band of its own range -- and a group of four or more became
   * impossible. The harness measured 267 crossings and never once saw a
   * bunch bigger than three.
   *
   * Douglas asked for bunches. A distribution that can only ever produce one,
   * two or three is not the distribution that was written down; it is the
   * distribution the mixer happened to allow.
   *
   * Each term is now avalanched on the way in, which is what ac_mix does in
   * the kernel and for exactly this reason. */
  function mix32(x) {
    x = (x ^ (x >>> 16)) >>> 0;
    x = Math.imul(x, 0x7feb352d) >>> 0;
    x = (x ^ (x >>> 15)) >>> 0;
    x = Math.imul(x, 0x846ca68b) >>> 0;
    return (x ^ (x >>> 16)) >>> 0;
  }

  function hash01(seed, bucket, salt) {
    var h = mix32((seed ^ 0x9E3779B9) >>> 0);
    h = mix32((h ^ Math.imul(bucket | 0, 2654435761)) >>> 0);
    h = mix32((h ^ Math.imul((salt | 0) + 1, 2246822519)) >>> 0);
    return (h >>> 8) / 16777216;
  }

  /* A crossing is placed on a bucket of road rather than at a coordinate, so
   * the same seed always puts the same bunch in the same place, on every
   * machine, and it cannot be re-rolled by driving back and forth. */
  var BUCKET_M = 400;

  /**
   * Is there a crossing in this bucket, and what is in it?
   * Returns null, or { members: [...], mp } .
   */
  function crossingAt(stageId, seed, bucket, mp, month) {
    var R = RANGE[stageId];
    if (!R) return null;
    var band = bandFor(R, mp);
    if (!band) return null;
    var pool = poolByName(band.pool || R.pool);

    /* the bucket is 400 m, so the per-kilometre rate is scaled down to it */
    var per = band.rate * (BUCKET_M / 1000);
    if (hash01(seed, bucket, 1) > per) return null;

    /* ---- HOW MANY, AND WHICH ------------------------------------------
     * Douglas: "deer cross in bunches (not all the time but sometimes)".
     * Right, and the distribution is not uniform -- a single animal is the
     * commonest sighting and a group of five or six is what makes you brake.
     * Weighted so singles and pairs dominate and a big bunch is rare. */
    var rN = hash01(seed, bucket, 2);
    var n = rN < 0.34 ? 1 : (rN < 0.62 ? 2 : (rN < 0.82 ? 3 :
            (rN < 0.93 ? 4 : (rN < 0.98 ? 5 : 7))));

    /* THE LEAD ANIMAL DECIDES WHAT THE GROUP IS.
     *
     * The first cut let every member draw independently from the pool, and it
     * produced a bear walking across the road with two deer and a coyote,
     * which is not a thing that happens and read instantly as a random
     * generator rather than as animals. So the first draw picks the species,
     * and the rest of the group is whatever THAT species travels with:
     *
     *   cougar / bobcat  alone. Always. `solitary`.
     *   bear (boar)      alone.
     *   sow              with cubs, and she is LAST across -- the cubs go
     *                    first and she stands in the road behind them, which
     *                    is the single most dangerous animal arrangement on
     *                    a mountain road and the reason this is modelled.
     *   coyote           one, occasionally a pair.
     *   deer             the bunch behaviour that was already here.
     */
    var lead = pickFrom(pool, hash01(seed, bucket, 10));
    var members = [];
    var side = hash01(seed, bucket, 3) < 0.5 ? -1 : 1;

    function push(kind, i, opts) {
      opts = opts || {};
      var base = kind.family === 'bear' ? 2.2
               : kind.family === 'cat' ? 6.8
               : kind.family === 'canid' ? 4.2 : 3.4;
      var spread = kind.family === 'bear' ? 1.1
                 : kind.family === 'cat' ? 2.6 : 2.8;
      members.push({
        kind: kind.id,
        size: kind.size,
        mass: kind.mass,
        family: kind.family,
        solid: !!kind.solid,
        /* each animal starts its walk at a slightly different moment and
         * moves at its own pace -- a bunch crossing in lockstep is the thing
         * that would make them read as a prop */
        lead: opts.lead != null ? opts.lead
                                : hash01(seed, bucket, 30 + i) * 1.5,
        pace: base + hash01(seed, bucket, 50 + i) * spread,
        along: (hash01(seed, bucket, 70 + i) - 0.5) * 16,
        /* a coyote stops in the road and looks at you; nothing else does */
        dawdle: kind.id === 'coyote' &&
                hash01(seed, bucket, 90 + i) < 0.45 ? 1 : 0,
        side: side
      });
    }

    if (lead.solitary || lead.id === 'bear' || lead.id === 'cinnamon') {
      push(lead, 0);
    } else if (lead.id === 'sow') {
      /* two cubs usually, three sometimes, one occasionally */
      var rc = hash01(seed, bucket, 4);
      var cubs = rc < 0.18 ? 1 : (rc < 0.80 ? 2 : 3);
      var cub = kindById('cub');
      for (var ci = 0; ci < cubs; ci++) push(cub, ci);
      /* SHE CROSSES LAST, behind them. The lead offset is what puts her in
       * the road at the moment you have already decided the road is clear.
       *
       * And "last" has to be true rather than usually true. The first cut
       * drew her lead from 1.1-2.5 s while a cub's ordinary lead is 0-1.5 s,
       * so the ranges overlapped and about one sow in sixteen crossed AHEAD
       * of one of her cubs -- which is the one thing a bear sow does not do,
       * and the harness caught it in 2818 groups. Her start is now strictly
       * after the latest possible cub. */
      push(lead, cubs, { lead: 1.7 + hash01(seed, bucket, 5) * 1.3 });
    } else if (lead.family === 'canid') {
      var pair = hash01(seed, bucket, 4) < 0.30 ? 2 : 1;
      for (var yi = 0; yi < pair; yi++) push(lead, yi);
    } else {
      /* deer: the original bunch, drawn from the CERVID part of this pool so
       * a mountain group is still a group of deer */
      var cervids = filterFamily(pool, 'cervid');
      var hasDoe = false;
      for (var i = 0; i < n; i++) {
        var kind = i === 0 ? lead
                 : pickFrom(cervids, hash01(seed, bucket, 10 + i));
        /* A FAWN IS NEVER ALONE. It is the one rule about deer groups that a
         * player would notice being broken, and it costs one test. */
        if (kind.id === 'fawn' && !hasDoe) kind = kindById('doe');
        if (kind.id === 'doe' || kind.id === 'yearling') hasDoe = true;
        push(kind, i);
      }
    }
    return { members: members, side: side, lead: lead.id };
  }

  /** Draw a kind from a pool of `{ id, share }` by share. */
  function pickFrom(pool, r) {
    var total = 0, i;
    if (!pool || !pool.length) return KINDS[0];
    for (i = 0; i < pool.length; i++) total += pool[i].share;
    if (total <= 0) return KINDS[0];
    var x = r * total;
    for (i = 0; i < pool.length; i++) {
      x -= pool[i].share;
      if (x <= 0) return kindById(pool[i].id);
    }
    return kindById(pool[pool.length - 1].id);
  }

  /** The subset of a pool belonging to one family, shares preserved. */
  function filterFamily(pool, family) {
    var out = [];
    for (var i = 0; i < pool.length; i++) {
      var k = kindById(pool[i].id);
      if ((k.family || 'cervid') === family) out.push(pool[i]);
    }
    return out.length ? out : deerPool();
  }

  /** What a strike by this animal does, relative to a blacktail doe.
   *
   * Two separate facts, and they are not the same fact:
   *
   *   MASS      obvious, and it scales sub-linearly because past a point the
   *             rig is going to stop regardless.
   *   RIDE      a deer is tall and light: legs break, the body comes over the
   *             bonnet and into the screen. A bear is low and dense and does
   *             not go over anything -- it goes UNDER the front and stops
   *             you. That is worse for a patient on a cot in the back than
   *             the deer is, at the same speed, and `solid` is what says so.
   */
  function impactFactor(kindId) {
    var k = kindById(kindId);
    var m = (k.mass || MASS_REF) / MASS_REF;
    var f = Math.pow(m, 0.62);
    if (k.solid) f *= 1.45;
    return f;
  }

  /* ---- geometry -----------------------------------------------------------
   *
   * The livestock skeleton, re-proportioned. Every figure below is a real
   * ratio off a blacktail rather than a cow number nudged: shoulder height
   * 0.85 m, body length 1.30 m, and legs that are half the standing height.
   */
  /** One entry point; the family decides the skeleton. Same primitives and
   *  the same material cache throughout -- a bear is not a deer with a
   *  different colour, and drawing it as one would be the exact mistake the
   *  header of this file warns about with the cow. */
  function build(kindId, month, seedR) {
    var k = kindById(kindId);
    switch (k.family) {
      case 'bear':  return buildBear(k, seedR);
      case 'cat':   return buildCat(k, seedR);
      case 'canid': return buildCanid(k, seedR);
      default:      return buildCervid(kindId, month, seedR);
    }
  }

  function buildCervid(kindId, month, seedR) {
    var k = kindById(kindId);
    var s = k.size;
    var g = new T.Group();
    var hide = mat(k.hide);
    var pale = mat(k.belly);

    /* A DEER IS MOSTLY LEGS. This one ratio is the whole difference between
     * this and a small cow: legH is 0.50 of standing height here against 0.45
     * on the cow, and the body is far shallower. */
    var legH = 0.50 * s;
    var bodyL = 0.94 * s;
    var bodyH = 0.34 * s;          // shallow: a cow's is 0.76
    var bodyW = 0.30 * s;          // narrow: a cow's is 0.66

    /* the barrel, TAPERED -- deep at the shoulder, tucked at the flank */
    var chest = new T.Mesh(bx(bodyW, bodyH * 1.14, bodyL * 0.46), hide);
    chest.position.set(0, legH + bodyH * 0.55, bodyL * 0.22);
    g.add(chest);
    var flank = new T.Mesh(bx(bodyW * 0.88, bodyH * 0.86, bodyL * 0.56), hide);
    flank.position.set(0, legH + bodyH * 0.50, -bodyL * 0.20);
    g.add(flank);

    /* the pale underline, which is what you see when one is lit from below by
     * your own headlamps */
    var belly = new T.Mesh(bx(bodyW * 0.94, 0.07 * s, bodyL * 0.78), pale);
    belly.position.set(0, legH + 0.05 * s, 0);
    g.add(belly);

    /* THE RUMP PATCH. On a mule deer it is a white dinner plate; on a
     * blacktail it is a smaller buff one. Either way it is the last thing you
     * see of a deer leaving the road. */
    var rump = new T.Mesh(bx(bodyW * 0.92, bodyH * 0.62, 0.10 * s),
                          mat(k.rump));
    rump.position.set(0, legH + bodyH * 0.62, -bodyL * 0.47);
    g.add(rump);

    /* NECK: long, thin, carried HIGH and raked forward. A cow's neck is a
     * short level block; this is the pose that reads as an alert deer. */
    var neck = new T.Mesh(bx(bodyW * 0.42, 0.52 * s, 0.20 * s), hide);
    neck.position.set(0, legH + bodyH * 1.05 + 0.16 * s, bodyL * 0.42);
    neck.rotation.x = -0.42;
    g.add(neck);

    /* HEAD: small and wedge-shaped, muzzle darker */
    var head = new T.Mesh(bx(bodyW * 0.40, 0.20 * s, 0.34 * s), hide);
    head.position.set(0, legH + bodyH * 1.05 + 0.42 * s, bodyL * 0.58);
    head.rotation.x = 0.25;
    g.add(head);
    var muzzle = new T.Mesh(bx(bodyW * 0.26, 0.11 * s, 0.16 * s),
                            mat(0x3a2f26));
    muzzle.position.set(0, legH + bodyH * 1.05 + 0.36 * s, bodyL * 0.72);
    g.add(muzzle);
    /* the white throat patch and the pale eye rings -- small, but they are
     * what a headlamp actually picks out */
    var throat = new T.Mesh(bx(bodyW * 0.30, 0.07 * s, 0.12 * s), pale);
    throat.position.set(0, legH + bodyH * 1.05 + 0.30 * s, bodyL * 0.66);
    g.add(throat);

    /* THE EARS. Enormous, and held out sideways rather than forward. On a
     * blacktail they are about two thirds the length of the head; on a mule
     * deer they are as long as it. This is the cue that separates them from
     * every other animal in the game at a glance. */
    var earL = 0.20 * s * (k.ears || 1.0);
    for (var es = -1; es <= 1; es += 2) {
      var ear = new T.Mesh(bx(0.05 * s, 0.13 * s, earL), hide);
      ear.position.set(es * bodyW * 0.30,
                       legH + bodyH * 1.05 + 0.50 * s, bodyL * 0.54);
      ear.rotation.z = es * 0.55;
      ear.rotation.y = es * 0.55;
      g.add(ear);
    }

    /* ANTLERS. Bucks only, and only when they have them -- a buck in April
     * has cast them, which is a genuine era-of-the-year tell and costs one
     * array lookup. Blacktail antlers FORK rather than branching off a main
     * beam, which is drawn: a beam, a fork, and points on each tine. */
    if (k.antlers && ANTLER_MONTHS.indexOf(month || 9) >= 0) {
      for (var as = -1; as <= 1; as += 2) {
        var bone = mat(0x8f7c5c);
        var beam = new T.Mesh(bx(0.045 * s, 0.30 * s, 0.045 * s), bone);
        beam.position.set(as * bodyW * 0.26,
                          legH + bodyH * 1.05 + 0.66 * s, bodyL * 0.52);
        beam.rotation.z = as * 0.34;
        g.add(beam);
        for (var tine = 0; tine < k.antlers; tine++) {
          var tp = new T.Mesh(bx(0.035 * s, 0.20 * s, 0.035 * s), bone);
          tp.position.set(as * (bodyW * 0.34 + tine * 0.06 * s),
                          legH + bodyH * 1.05 + 0.84 * s,
                          bodyL * (0.52 - tine * 0.10));
          tp.rotation.z = as * 0.20;
          g.add(tp);
        }
      }
    }

    /* LEGS: long and thin, with a visible hock break on the hind pair. Four
     * boxes on a cow; eight here, because the joint is most of what makes a
     * deer's leg look like a deer's leg. */
    for (var i = 0; i < 4; i++) {
      var front = i < 2;
      var lx = (i % 2 ? 1 : -1) * bodyW * 0.32;
      var lz = front ? bodyL * 0.30 : -bodyL * 0.32;
      var upper = new T.Mesh(bx(0.055 * s, legH * 0.55, 0.075 * s), hide);
      upper.position.set(lx, legH * 0.72, lz);
      if (!front) upper.rotation.x = -0.22;
      g.add(upper);
      var lower = new T.Mesh(bx(0.042 * s, legH * 0.52, 0.048 * s), hide);
      lower.position.set(lx, legH * 0.26, lz + (front ? 0 : 0.06 * s));
      if (!front) lower.rotation.x = 0.16;
      g.add(lower);
      /* the black hoof, which is the only truly dark thing on the animal */
      var hoof = new T.Mesh(bx(0.05 * s, 0.05 * s, 0.07 * s), mat(0x241f1b));
      hoof.position.set(lx, 0.03 * s, lz + (front ? 0 : 0.07 * s));
      g.add(hoof);
    }

    /* TAIL: short, held DOWN, black on top. Not a white flag -- that is the
     * whitetail, which does not live here. */
    var tail = new T.Mesh(bx(0.07 * s, 0.16 * s, 0.05 * s), mat(0x2b241d));
    tail.position.set(0, legH + bodyH * 0.52, -bodyL * 0.52);
    tail.rotation.x = -0.30;
    g.add(tail);

    /* FAWN SPOTS, which are gone by about October of their first year. */
    if (k.spots && (month === undefined || (month >= 5 && month <= 9))) {
      var r = seedR || 0.5;
      function rnd() { r = (r * 9301 + 49297) % 233280 / 233280; return r; }
      for (var sp = 0; sp < 9; sp++) {
        var dot = new T.Mesh(bx(0.03 * s, 0.03 * s, 0.05 * s), mat(0xe6ddc8));
        dot.position.set((rnd() < 0.5 ? -1 : 1) * (bodyW * 0.46),
                         legH + bodyH * (0.30 + rnd() * 0.70),
                         (rnd() - 0.5) * bodyL * 0.80);
        g.add(dot);
      }
    }

    g.userData.deer = k.id;
    return g;
  }

  /* ---- BLACK BEAR ----------------------------------------------------------
   *
   * The deer skeleton inverted at every joint, and that is the point: whatever
   * a deer is, a bear is the opposite of, and the silhouette has to say so
   * from a long way off in bad light.
   *
   *   LEGS      SHORT and thick. A black bear stands about 0.9 m at the
   *             shoulder and most of that is body, not leg -- the reverse of
   *             the deer, whose legs are half its standing height. This one
   *             ratio does nearly all the work.
   *   BODY      long, deep and BARREL-round. No taper, no tuck.
   *   RUMP      HIGHER than the shoulder, which is the classic black-bear
   *             read and the thing that distinguishes it from a grizzly --
   *             a grizzly has the shoulder hump and there are none here.
   *   HEAD      straight profile, tall pointed ears set high and ROUND, and
   *             a pale tan muzzle that is often the only thing you see.
   *   TAIL      barely there.
   *   GAIT      flat-footed. It plants the whole foot, so no hoof blocks.
   */
  function buildBear(k, seedR) {
    var s = k.size;
    var g = new T.Group();
    var hide = mat(k.hide);
    var pale = mat(k.belly);
    var snout = mat(k.muzzle || 0x6a5540);

    var legH = 0.30 * s;            /* deer is 0.50 -- this is the whole cue */
    var bodyL = 1.28 * s;
    var bodyH = 0.56 * s;
    var bodyW = 0.52 * s;

    /* barrel: three segments, deepest at the HIP rather than the shoulder */
    var chest = new T.Mesh(bx(bodyW * 0.96, bodyH * 0.94, bodyL * 0.40), hide);
    chest.position.set(0, legH + bodyH * 0.50, bodyL * 0.26);
    g.add(chest);

    var flank = new T.Mesh(bx(bodyW, bodyH, bodyL * 0.52), hide);
    flank.position.set(0, legH + bodyH * 0.52, -bodyL * 0.06);
    g.add(flank);

    /* the rump stands PROUD of the shoulder */
    var rump = new T.Mesh(bx(bodyW * 0.94, bodyH * 1.04, bodyL * 0.30), hide);
    rump.position.set(0, legH + bodyH * 0.60, -bodyL * 0.34);
    g.add(rump);

    var belly = new T.Mesh(bx(bodyW * 0.90, 0.09 * s, bodyL * 0.80), pale);
    belly.position.set(0, legH + 0.05 * s, 0);
    g.add(belly);

    /* neck is short, thick and carried LOW -- the head is below the rump */
    var neck = new T.Mesh(bx(bodyW * 0.62, 0.24 * s, 0.30 * s), hide);
    neck.position.set(0, legH + bodyH * 0.72, bodyL * 0.46);
    g.add(neck);

    var head = new T.Mesh(bx(bodyW * 0.52, 0.28 * s, 0.34 * s), hide);
    head.position.set(0, legH + bodyH * 0.66, bodyL * 0.64);
    g.add(head);

    /* the tan muzzle: often the only part of a black bear you can see */
    var muz = new T.Mesh(bx(bodyW * 0.34, 0.17 * s, 0.22 * s), snout);
    muz.position.set(0, legH + bodyH * 0.58, bodyL * 0.80);
    g.add(muz);

    var nose = new T.Mesh(bx(bodyW * 0.16, 0.07 * s, 0.05 * s), mat(0x120f0d));
    nose.position.set(0, legH + bodyH * 0.60, bodyL * 0.90);
    g.add(nose);

    /* ROUND ears, set high and wide -- a deer's are long blades on the side */
    for (var e = 0; e < 2; e++) {
      var ear = new T.Mesh(bx(0.05 * s, 0.15 * s, 0.14 * s), hide);
      ear.position.set((e ? 1 : -1) * bodyW * 0.26,
                       legH + bodyH * 0.90, bodyL * 0.58);
      g.add(ear);
    }

    /* four short pillars, flat-footed, no hoof */
    for (var i = 0; i < 4; i++) {
      var front = i < 2;
      var lx = (i % 2 ? 1 : -1) * bodyW * 0.34;
      var lz = front ? bodyL * 0.30 : -bodyL * 0.32;
      var leg = new T.Mesh(bx(0.13 * s, legH, 0.15 * s), hide);
      leg.position.set(lx, legH * 0.50, lz);
      g.add(leg);
      /* the plantigrade foot -- the thing that makes it not a deer */
      var paw = new T.Mesh(bx(0.15 * s, 0.06 * s, 0.24 * s), hide);
      paw.position.set(lx, 0.03 * s, lz + 0.03 * s);
      g.add(paw);
    }

    var tail = new T.Mesh(bx(0.08 * s, 0.08 * s, 0.06 * s), hide);
    tail.position.set(0, legH + bodyH * 0.68, -bodyL * 0.50);
    g.add(tail);

    g.userData.deer = k.id;
    return g;
  }

  /* ---- CAT (cougar, bobcat) ------------------------------------------------
   *
   * Long, low and LEVEL. A cougar is nearly two metres of body and tail on
   * legs that keep the spine flat, and the tail is a third of the animal --
   * heavy, dropped, and with the dark tip that is the identification. That
   * tail is the entire silhouette: without it this is a large dog.
   *
   * The bobcat is the same skeleton at half scale with the tail cut to a stub
   * and the ears tufted, which is exactly how the two differ in life.
   */
  function buildCat(k, seedR) {
    var s = k.size;
    var g = new T.Group();
    var hide = mat(k.hide);
    var pale = mat(k.belly);
    var face = mat(k.muzzle || 0xe8e0cc);

    var legH = 0.40 * s;
    var bodyL = 1.05 * s;
    var bodyH = 0.26 * s;           /* SHALLOW: the cat is a tube, not a barrel */
    var bodyW = 0.26 * s;

    var chest = new T.Mesh(bx(bodyW, bodyH * 1.06, bodyL * 0.42), hide);
    chest.position.set(0, legH + bodyH * 0.50, bodyL * 0.24);
    g.add(chest);

    var loin = new T.Mesh(bx(bodyW * 0.92, bodyH, bodyL * 0.56), hide);
    loin.position.set(0, legH + bodyH * 0.50, -bodyL * 0.14);
    g.add(loin);

    var belly = new T.Mesh(bx(bodyW * 0.86, 0.06 * s, bodyL * 0.76), pale);
    belly.position.set(0, legH + 0.04 * s, 0);
    g.add(belly);

    /* neck level with the spine -- the head does not go up */
    var neck = new T.Mesh(bx(bodyW * 0.60, 0.16 * s, 0.20 * s), hide);
    neck.position.set(0, legH + bodyH * 0.62, bodyL * 0.46);
    g.add(neck);

    var head = new T.Mesh(bx(bodyW * 0.68, 0.19 * s, 0.22 * s), hide);
    head.position.set(0, legH + bodyH * 0.66, bodyL * 0.60);
    g.add(head);

    var muz = new T.Mesh(bx(bodyW * 0.40, 0.09 * s, 0.10 * s), face);
    muz.position.set(0, legH + bodyH * 0.54, bodyL * 0.70);
    g.add(muz);

    for (var e = 0; e < 2; e++) {
      var ear = new T.Mesh(bx(0.045 * s, 0.10 * s, 0.045 * s), hide);
      ear.position.set((e ? 1 : -1) * bodyW * 0.22,
                       legH + bodyH * 0.86, bodyL * 0.58);
      g.add(ear);
      if (k.bob) {                    /* the bobcat's ear tufts */
        var tuft = new T.Mesh(bx(0.02 * s, 0.07 * s, 0.02 * s),
                              mat(0x2a231c));
        tuft.position.set((e ? 1 : -1) * bodyW * 0.22,
                          legH + bodyH * 0.86 + 0.08 * s, bodyL * 0.58);
        g.add(tuft);
      }
    }

    for (var i = 0; i < 4; i++) {
      var front = i < 2;
      var lx = (i % 2 ? 1 : -1) * bodyW * 0.32;
      var lz = front ? bodyL * 0.28 : -bodyL * 0.30;
      var upper = new T.Mesh(bx(0.075 * s, legH * 0.56, 0.10 * s), hide);
      upper.position.set(lx, legH * 0.72, lz);
      g.add(upper);
      var lower = new T.Mesh(bx(0.058 * s, legH * 0.50, 0.070 * s), hide);
      lower.position.set(lx, legH * 0.25, lz);
      g.add(lower);
      var paw = new T.Mesh(bx(0.085 * s, 0.05 * s, 0.11 * s), hide);
      paw.position.set(lx, 0.025 * s, lz + 0.02 * s);
      g.add(paw);
    }

    /* THE TAIL. On a cougar this is a third of the animal, it hangs, and it
     * ends in black. On a bobcat it is a stub with a white underside. */
    if (k.bob) {
      var stub = new T.Mesh(bx(0.07 * s, 0.07 * s, 0.13 * s), hide);
      stub.position.set(0, legH + bodyH * 0.44, -bodyL * 0.48);
      g.add(stub);
      var tip0 = new T.Mesh(bx(0.072 * s, 0.072 * s, 0.05 * s),
                            mat(k.tailTip || 0x2a231c));
      tip0.position.set(0, legH + bodyH * 0.44, -bodyL * 0.56);
      g.add(tip0);
    } else {
      var segs = 4;
      for (var ti = 0; ti < segs; ti++) {
        var f = ti / (segs - 1);
        var seg = new T.Mesh(bx(0.075 * s - f * 0.015 * s,
                                0.075 * s - f * 0.015 * s, 0.20 * s),
                             ti === segs - 1
                               ? mat(k.tailTip || 0x2a231c) : hide);
        /* level out of the rump, then dropping */
        seg.position.set(0,
          legH + bodyH * 0.46 - f * f * 0.30 * s,
          -bodyL * 0.44 - ti * 0.19 * s);
        seg.rotation.x = f * 0.55;
        g.add(seg);
      }
    }

    g.userData.deer = k.id;
    return g;
  }

  /* ---- COYOTE --------------------------------------------------------------
   *
   * Between the two. Deer-ish leg length, cat-ish level back, and the two
   * things that are unmistakably coyote: the tail is carried DOWN (a dog
   * carries it up, and that is how you tell at distance), and the head is a
   * narrow wedge with big erect triangular ears.
   */
  function buildCanid(k, seedR) {
    var s = k.size;
    var g = new T.Group();
    var hide = mat(k.hide);
    var pale = mat(k.belly);
    var face = mat(k.muzzle || 0x6e5f47);

    var legH = 0.46 * s;
    var bodyL = 1.00 * s;
    var bodyH = 0.28 * s;
    var bodyW = 0.24 * s;

    var chest = new T.Mesh(bx(bodyW, bodyH * 1.10, bodyL * 0.40), hide);
    chest.position.set(0, legH + bodyH * 0.52, bodyL * 0.24);
    g.add(chest);

    var loin = new T.Mesh(bx(bodyW * 0.88, bodyH * 0.92, bodyL * 0.54), hide);
    loin.position.set(0, legH + bodyH * 0.50, -bodyL * 0.14);
    g.add(loin);

    var belly = new T.Mesh(bx(bodyW * 0.84, 0.06 * s, bodyL * 0.72), pale);
    belly.position.set(0, legH + 0.04 * s, 0);
    g.add(belly);

    var neck = new T.Mesh(bx(bodyW * 0.56, 0.22 * s, 0.18 * s), hide);
    neck.position.set(0, legH + bodyH * 0.78, bodyL * 0.44);
    g.add(neck);

    var head = new T.Mesh(bx(bodyW * 0.50, 0.16 * s, 0.20 * s), hide);
    head.position.set(0, legH + bodyH * 0.92, bodyL * 0.56);
    g.add(head);

    /* the long narrow muzzle */
    var muz = new T.Mesh(bx(bodyW * 0.26, 0.08 * s, 0.17 * s), face);
    muz.position.set(0, legH + bodyH * 0.84, bodyL * 0.72);
    g.add(muz);

    for (var e = 0; e < 2; e++) {
      var ear = new T.Mesh(bx(0.04 * s, 0.13 * s, 0.05 * s), hide);
      ear.position.set((e ? 1 : -1) * bodyW * 0.18,
                       legH + bodyH * 1.12, bodyL * 0.52);
      g.add(ear);
    }

    for (var i = 0; i < 4; i++) {
      var front = i < 2;
      var lx = (i % 2 ? 1 : -1) * bodyW * 0.32;
      var lz = front ? bodyL * 0.28 : -bodyL * 0.30;
      var upper = new T.Mesh(bx(0.062 * s, legH * 0.54, 0.085 * s), hide);
      upper.position.set(lx, legH * 0.73, lz);
      g.add(upper);
      var lower = new T.Mesh(bx(0.048 * s, legH * 0.52, 0.055 * s), hide);
      lower.position.set(lx, legH * 0.26, lz);
      g.add(lower);
      var paw = new T.Mesh(bx(0.06 * s, 0.045 * s, 0.085 * s), mat(0x2b241d));
      paw.position.set(lx, 0.022 * s, lz + 0.015 * s);
      g.add(paw);
    }

    /* THE TAIL GOES DOWN. This is the identification and it is one rotation. */
    var brush = new T.Mesh(bx(0.10 * s, 0.10 * s, 0.34 * s), hide);
    brush.position.set(0, legH + bodyH * 0.10, -bodyL * 0.54);
    brush.rotation.x = 0.95;
    g.add(brush);
    var btip = new T.Mesh(bx(0.09 * s, 0.09 * s, 0.07 * s), mat(0x2a231c));
    btip.position.set(0, legH - 0.10 * s, -bodyL * 0.66);
    g.add(btip);

    g.userData.deer = k.id;
    return g;
  }

  global.AidDeer = {
    init: function (three) { T = three; },
    KINDS: KINDS,
    RANGE: RANGE,
    POOLS: POOLS,
    MASS_REF: MASS_REF,
    ANTLER_MONTHS: ANTLER_MONTHS,
    BUCKET_M: BUCKET_M,
    kindById: kindById,
    crossingAt: crossingAt,
    impactFactor: impactFactor,
    bandFor: bandFor,
    hash01: hash01,
    build: build
  };
})(window);
