/* livestock.js — the Nooksack valley herds.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas: "3D models of cattle milling around in the fields. Predominantly
 * Holstein markings but find the proportions that would be Simmental as well,
 * and Hereford and Charolais and Guernsey. And mark in the relatively few
 * Simbrah cattle as applicable."
 *
 * ------------------------------------------------------------------------
 * TWO HONEST CORRECTIONS TO THE BREED LIST, because getting this wrong would
 * be exactly the milepost problem again in another costume.
 *
 * 1. JERSEY is missing from the list and it should not be. Whatcom County is
 *    one of the top dairy counties in Washington and the national dairy herd
 *    runs roughly 85-90% Holstein with JERSEY a clear and rising second at
 *    around 8-10%. Guernsey, by contrast, has collapsed nationally to well
 *    under 1% of registered dairy cattle — it was a common sight in Whatcom
 *    in the 1950s and 60s and is a rarity today. So Guernsey is in, as asked,
 *    but it is ERA-WEIGHTED: common early, scarce late. Jersey is added, and
 *    it moves the other way.
 *
 * 2. SIMBRAH is a Simmental x Brahman composite developed for the Gulf Coast,
 *    where the Brahman content buys heat and insect tolerance. That is not a
 *    trait anyone in a maritime climate at 48.9 degrees north is selecting
 *    for, and Simbrah is close to absent in western Washington. Douglas said
 *    "relatively few", which is right — it is in at a token rate of about one
 *    animal in three hundred, so a player can find one, and it never reads as
 *    a Whatcom County norm.
 *
 * Simmental, Hereford, Charolais and Angus are BEEF breeds. They are real in
 * Whatcom but they are not what is standing in a Lynden dairy field, so they
 * cluster on the beef pastures rather than the milking herds.
 * ------------------------------------------------------------------------
 *
 * Markings are the whole job. At chase speed you never see a cow's head —
 * you see a black-and-white blotched rectangle, or a solid red one with a
 * white face. So each breed is defined by a body colour, a patch colour, and
 * a PATCH RULE, and the rule is what makes a Holstein read as a Holstein.
 */
(function (global) {
  'use strict';

  var T = null;

  /* Breed table.
   *
   *   dairy   share of a DAIRY herd, per mille
   *   beef    share of a BEEF herd, per mille
   *   era     optional [startDecade, endDecade] weighting multiplier pair
   *
   * Shares are per mille so the Simbrah rate (3 per mille of beef herds,
   * which lands near one animal in three hundred overall) can be expressed
   * without fractions.
   */
  var BREEDS = [
    {
      id: 'holstein', name: 'HOLSTEIN', dairy: 720, beef: 20,
      hide: 0xf2f0ea, patch: 0x1a1a1c, rule: 'blotch', patches: 7,
      size: 1.00, horns: false,
      note: 'the black-and-white of every Whatcom dairy field'
    },
    {
      id: 'jersey', name: 'JERSEY', dairy: 110, beef: 5,
      hide: 0xa9834e, patch: 0x8a6438, rule: 'solid_dark_points',
      size: 0.86, horns: false, eraLate: 1.6, eraEarly: 0.5,
      note: 'small, fawn, dark points. Second dairy breed nationally and rising'
    },
    {
      id: 'guernsey', name: 'GUERNSEY', dairy: 55, beef: 3,
      hide: 0xc98f4e, patch: 0xf4efe4, rule: 'blotch', patches: 5,
      size: 0.94, horns: false, eraEarly: 3.2, eraLate: 0.25,
      note: 'fawn-and-white. Common here mid-century, a rarity by the 2000s'
    },
    {
      id: 'brownswiss', name: 'BROWN SWISS', dairy: 45, beef: 8,
      hide: 0x8d7a63, patch: 0x8d7a63, rule: 'solid',
      size: 1.02, horns: false,
      note: 'solid grey-brown, the biggest of the dairy breeds'
    },
    {
      id: 'holjer', name: 'HOLSTEIN X', dairy: 70, beef: 10,
      hide: 0x6b5344, patch: 0x24211f, rule: 'blotch', patches: 4,
      size: 0.93, horns: false,
      note: 'the crossbred cows every working dairy actually has'
    },
    {
      id: 'angus', name: 'ANGUS', dairy: 0, beef: 380,
      hide: 0x1c1a19, patch: 0x1c1a19, rule: 'solid',
      size: 0.95, horns: false,
      note: 'solid black, polled. The default beef animal in the US'
    },
    {
      id: 'hereford', name: 'HEREFORD', dairy: 0, beef: 230,
      hide: 0x8a3f26, patch: 0xf2ece2, rule: 'whiteface',
      size: 0.97, horns: true,
      note: 'red body, white face, white underline and stockings'
    },
    {
      id: 'simmental', name: 'SIMMENTAL', dairy: 0, beef: 190,
      hide: 0xc07a44, patch: 0xf4efe6, rule: 'whiteface',
      size: 1.06, horns: false,
      note: 'gold-red and white, notably big'
    },
    {
      id: 'charolais', name: 'CHAROLAIS', dairy: 0, beef: 120,
      hide: 0xeee8da, patch: 0xeee8da, rule: 'solid',
      size: 1.08, horns: false,
      note: 'solid cream-white, heavy muscled'
    },
    {
      id: 'simbrah', name: 'SIMBRAH', dairy: 0, beef: 3,
      hide: 0x9a5f38, patch: 0xd9c9b4, rule: 'hump',
      size: 1.02, horns: false,
      note: 'Simmental x Brahman. A Gulf Coast composite; near-absent here, ' +
            'which is why it is 3 per mille and carries a visible hump'
    }
  ];

  function byId(id) {
    for (var i = 0; i < BREEDS.length; i++) if (BREEDS[i].id === id) return BREEDS[i];
    return BREEDS[0];
  }

  /* Era weighting. Guernsey was everywhere in the fifties and is a rarity now;
   * Jersey went the other way. `decade` is the era's decade, 1950..2020. */
  function weightFor(b, kind, decade) {
    var w = kind === 'beef' ? b.beef : b.dairy;
    if (!w) return 0;
    var t = Math.max(0, Math.min(1, (decade - 1950) / 70));
    if (b.eraEarly) w *= b.eraEarly + (1 - b.eraEarly) * t;
    if (b.eraLate) w *= 1 + (b.eraLate - 1) * t;
    return Math.max(0, w);
  }

  /* Deterministic breed draw. Same field, same herd, every build. */
  function pick(kind, decade, r) {
    var total = 0, i;
    for (i = 0; i < BREEDS.length; i++) total += weightFor(BREEDS[i], kind, decade);
    if (total <= 0) return BREEDS[0];
    var x = r * total;
    for (i = 0; i < BREEDS.length; i++) {
      x -= weightFor(BREEDS[i], kind, decade);
      if (x <= 0) return BREEDS[i];
    }
    return BREEDS[0];
  }

  var MATS = {};
  function mat(colour) {
    if (!MATS[colour]) {
      MATS[colour] = new T.MeshLambertMaterial({
        color: colour, flatShading: true
      });
    }
    return MATS[colour];
  }

  function bx(w, h, d) {
    var G = global.AidGeo;
    return G ? G.bevelBox(w, h, d) : new T.BoxGeometry(w, h, d);
  }

  /* One animal.
   *
   * A cow is about 2.4 m nose to tail, 1.5 m at the shoulder, 0.75 m across.
   * Built as barrel + head + four legs + tail, all bevelled, then the markings
   * are laid on as thin slabs sitting proud of the barrel — which is far
   * cheaper than texturing and reads correctly at the distance a driver at
   * 70 mph ever sees them.
   */
  function build(breed, seedR) {
    var b = typeof breed === 'string' ? byId(breed) : breed;
    var s = b.size;
    var g = new T.Group();
    var hide = mat(b.hide);

    var bodyL = 1.42 * s, bodyH = 0.76 * s, bodyW = 0.66 * s;
    var legH = 0.62 * s;

    var barrel = new T.Mesh(bx(bodyW, bodyH, bodyL), hide);
    barrel.position.y = legH + bodyH / 2;
    g.add(barrel);

    /* the Brahman-derived shoulder hump: the one silhouette cue that makes a
     * Simbrah identifiable at a glance, and the reason it is worth including
     * a breed that is this rare */
    if (b.rule === 'hump') {
      var hump = new T.Mesh(bx(bodyW * 0.62, 0.26 * s, 0.44 * s), hide);
      hump.position.set(0, legH + bodyH + 0.09 * s, bodyL * 0.22);
      g.add(hump);
    }

    var neck = new T.Mesh(bx(bodyW * 0.56, 0.42 * s, 0.34 * s), hide);
    neck.position.set(0, legH + bodyH * 0.82, bodyL * 0.52);
    g.add(neck);

    /* Hereford and Simmental carry a white face, and it is the single most
     * recognisable marking on any beef animal — so the head takes the patch
     * colour rather than the hide colour for those two. */
    var headMat = (b.rule === 'whiteface') ? mat(b.patch) : hide;
    var head = new T.Mesh(bx(bodyW * 0.46, 0.34 * s, 0.46 * s), headMat);
    head.position.set(0, legH + bodyH * 0.70, bodyL * 0.76);
    g.add(head);

    if (b.horns) {
      for (var hs = -1; hs <= 1; hs += 2) {
        var horn = new T.Mesh(bx(0.05 * s, 0.05 * s, 0.20 * s), mat(0xd8cdb4));
        horn.position.set(hs * bodyW * 0.22, legH + bodyH * 0.88, bodyL * 0.74);
        horn.rotation.z = hs * 0.5;
        g.add(horn);
      }
    }

    var legMat = (b.rule === 'whiteface') ? mat(b.patch) : hide;
    for (var i = 0; i < 4; i++) {
      var leg = new T.Mesh(bx(0.13 * s, legH, 0.13 * s), legMat);
      leg.position.set((i % 2 ? 1 : -1) * bodyW * 0.34, legH / 2,
                       (i < 2 ? 1 : -1) * bodyL * 0.33);
      g.add(leg);
    }

    var tail = new T.Mesh(bx(0.07 * s, 0.50 * s, 0.07 * s), hide);
    tail.position.set(0, legH + bodyH * 0.55, -bodyL * 0.52);
    tail.rotation.x = 0.22;
    g.add(tail);

    /* --- the markings ---------------------------------------------------- */
    var patch = mat(b.patch);
    var r = seedR || 0.5;
    function rnd() { r = (r * 9301 + 49297) % 233280 / 233280; return r; }

    if (b.rule === 'blotch') {
      /* Holstein and Guernsey. Irregular patches over the barrel, laid on
       * both flanks and the back. Patch count and placement are seeded, so no
       * two animals in a field carry the same pattern — which is what stops a
       * herd looking like a row of identical props. */
      var n = b.patches || 6;
      for (var p = 0; p < n; p++) {
        var pw = (0.16 + rnd() * 0.26) * s;
        var ph = (0.14 + rnd() * 0.24) * s;
        var side = rnd() < 0.5 ? -1 : 1;
        var onBack = rnd() < 0.28;
        var blob = new T.Mesh(
          bx(onBack ? pw : 0.03 * s, onBack ? 0.03 * s : ph,
             (0.20 + rnd() * 0.34) * s), patch);
        var zz = (rnd() - 0.5) * bodyL * 0.86;
        if (onBack) {
          blob.position.set((rnd() - 0.5) * bodyW * 0.5,
                            legH + bodyH + 0.005, zz);
        } else {
          blob.position.set(side * (bodyW / 2 + 0.005),
                            legH + bodyH * (0.30 + rnd() * 0.52), zz);
        }
        g.add(blob);
      }
    } else if (b.rule === 'whiteface') {
      // white underline and stockings, the Hereford signature
      var belly = new T.Mesh(bx(bodyW * 1.01, 0.10 * s, bodyL * 0.72), patch);
      belly.position.set(0, legH + 0.05 * s, 0);
      g.add(belly);
    } else if (b.rule === 'solid_dark_points') {
      // Jersey: darker muzzle, shoulders and hocks on a fawn body
      var pts = new T.Mesh(bx(bodyW * 1.01, 0.26 * s, 0.30 * s), patch);
      pts.position.set(0, legH + bodyH * 0.72, bodyL * 0.30);
      g.add(pts);
    }
    // 'solid' and 'hump' need nothing further

    g.userData.breed = b.id;
    return g;
  }

  /* --- where the cattle are ------------------------------------------------
   *
   * Douglas: "farming down near Noon Road and Van Wyck and around just west of
   * Kendall down to Deming and just generally all points west of Kendall to
   * Chance Road."
   *
   * Against the WSDOT log that is a continuous agricultural corridor from
   * Chance Rd (MP 2.46) to Kendall (MP 22.89), which is exactly the stretch
   * where SR-542 runs the Nooksack valley floor. Above Kendall the valley
   * narrows and the timber closes in, and there is no more pasture worth the
   * name. Below Chance Rd you are into Bellingham.
   *
   * Dairy dominates the flats around Everson-Goshen, Noon and Van Wyck; the
   * beef pastures are the rougher ground up toward Deming and Kendall.
   */
  var BANDS = [
    { mp0: 2.46, mp1: 6.20, kind: 'dairy', density: 0.85,
      note: 'Chance Rd to Squalicum Lake Rd -- Noon Rd and the Van Wyck wye' },
    { mp0: 6.20, mp1: 9.98, kind: 'dairy', density: 1.00,
      note: 'Kelly and Smith Rd flats down to Nugent\'s Corner -- the best of it' },
    { mp0: 9.98, mp1: 14.57, kind: 'dairy', density: 0.80,
      note: 'the SR-9 overlap, Nugent\'s to Deming' },
    { mp0: 14.57, mp1: 18.50, kind: 'beef', density: 0.55,
      note: 'Deming east -- rougher ground, beef rather than milking herds' },
    { mp0: 18.50, mp1: 22.89, kind: 'beef', density: 0.35,
      note: 'up to Kendall, where the valley closes and the pasture runs out' }
  ];

  function bandAt(mp) {
    for (var i = 0; i < BANDS.length; i++) {
      if (mp >= BANDS[i].mp0 && mp < BANDS[i].mp1) return BANDS[i];
    }
    return null;
  }

  /* A deterministic herd for a given field. Returns an array of breed ids. */
  function herd(mp, decade, seed, count) {
    var band = bandAt(mp);
    if (!band) return [];
    var out = [];
    var st = (seed ^ Math.round(mp * 1000)) >>> 0;
    function rnd() {
      st = (st * 1664525 + 1013904223) >>> 0;
      return (st >>> 8) / 16777216;
    }
    var n = Math.max(1, Math.round((count || 9) * band.density));
    for (var i = 0; i < n; i++) out.push(pick(band.kind, decade, rnd()).id);
    return out;
  }

  global.AidLivestock = {
    init: function (three) { T = three; },
    BREEDS: BREEDS,
    BANDS: BANDS,
    byId: byId,
    build: build,
    herd: herd,
    bandAt: bandAt,
    pick: pick,
    weightFor: weightFor
  };
})(window);
