/* skytrain.js — the Metro Vancouver SkyTrain, built out as it was envisaged.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas, 2026-09-17: "we should put the skytrain in the game as if the BC
 * skytrain actually totally got finished being made ... show it running
 * active cars on it as envisaged with the traffic frequency they thought it
 * would have ... all maximum proposed skytrain sections in BC, put them all
 * in as if they were all approved."
 *
 * So this is the network of the plans, not the network of the timetable:
 * every line that was built (Expo 1985/86, Millennium 2002, Canada 2009,
 * Evergreen 2016, the Broadway and Surrey-Langley extensions) AND every
 * corridor the region's rapid-transit plans drew and never poured -- the
 * Fraser Valley line east up the Trans-Canada, the North Shore crossing, the
 * King George / White Rock leg, the Tsawwassen ferry leg, Broadway all the
 * way to UBC. Where a plan was elevated in its ALRT-era drawings it is
 * elevated here, because a tunnel is invisible from an ambulance and the
 * point of the request is to SEE the trains. Built sections keep their real
 * form and real opening years; proposed sections carry the year the regional
 * plan of the day envisaged them opening, so a 1990s sitting sees the 1990s
 * vision and a 2020s sitting sees all of it. Nothing here claims to be the
 * real timetable: `headwaySec` is the design headway the system was sold on
 * (ICTS was marketed at 90-second peak headways), which is what "the traffic
 * frequency they thought it would have" means.
 *
 * HOW IT IS DRAWN. The same way the HOV diamonds and the mist are: pooled
 * meshes repositioned every frame from the renderer's own posAtMetres(), so
 * a 40 km guideway costs a few dozen boxes. A section is a straight offset
 * from the road (`lat`, metres, +left of travel) between two fractions of
 * the stage; the guideway is precast box girder on round columns; a train is
 * a consist of boxes the era's rolling stock length, running both ways at
 * the design headway and the line's running speed. Consists are seeded off
 * the run clock so the trains keep station between frames and two viewers
 * of the same seed see the same train at the same place.
 *
 * WHERE, BY STAGE (fractions are on the built centrelines; lateral is the
 * real separation rounded to something a driver can see; nothing is drawn
 * on a stage that the real or planned line does not actually run beside):
 *
 *   peacearch_vgh    King George leg to White Rock (planned) near exit 10;
 *                    Canada Line elevated on No. 3 Road through Richmond;
 *                    the Canada Line bridge over the north arm beside the
 *                    Oak Street Bridge; the Broadway line crossing Oak
 *                    Street two blocks before VGH (elevated, as the 1980s
 *                    Broadway-Lougheed drawings had it).
 *   point_roberts_vgh Tsawwassen ferry leg down Highway 17 (planned);
 *                    Canada Line through Richmond; the Broadway crossing.
 *   fraser_vgh       Fraser Valley line east of Langley beside the
 *                    Trans-Canada (planned); Evergreen at Cape Horn;
 *                    Millennium Line beside Lougheed through Burnaby;
 *                    the Broadway crossing.
 *   lynden_vgh       same corridor from Aldergrove west.
 *   whistler_vgh     North Shore line at Park Royal / Taylor Way and the
 *                    Burrard Inlet crossing beside the Lions Gate (planned);
 *                    the Broadway crossing on the West 12th approach.
 */
(function (global) {
  'use strict';

  var T = null;

  /* rolling stock by the year it was in service; length per car, cars per
   * consist, livery. Designs are generic "modern light metro" boxes. */
  var STOCK = [
    { since: 1985, id: 'mk1', carM: 12.7, cars: 4, body: 0xf2f2ee, stripe: 0xc8202a },
    { since: 2002, id: 'mk2', carM: 17.0, cars: 4, body: 0xf4f4f0, stripe: 0x2456a8 },
    { since: 2009, id: 'canada', carM: 20.0, cars: 2, body: 0xd9dde3, stripe: 0x1c3f7a },
    { since: 2016, id: 'mk3', carM: 17.0, cars: 4, body: 0xf6f6f2, stripe: 0x1d5fb2 }
  ];

  /* since = opening year (built) or the year the regional plan envisaged
   * (proposed). headwaySec = design headway. speed = running speed km/h. */
  var SECTIONS = {
    peacearch_vgh: [
      { id: 'kinggeorge_whiterock', name: 'KING GEORGE LEG  WHITE ROCK', proposed: true,
        since: 1995, from: 0.40, to: 0.52, lat: 320, height: 9, headwaySec: 90, speed: 80 },
      { id: 'canada_richmond', name: 'CANADA LINE  NO. 3 ROAD', since: 2009,
        from: 0.66, to: 0.80, lat: 1600, height: 10, headwaySec: 120, speed: 70, stock: 'canada' },
      { id: 'canada_bridge', name: 'CANADA LINE  NORTH ARM BRIDGE', since: 2009,
        from: 0.822, to: 0.862, lat: 1100, height: 22, headwaySec: 120, speed: 70, stock: 'canada' },
      { id: 'broadway_oak', name: 'BROADWAY LINE  OAK STREET', proposed: true,
        since: 1990, from: 0.9985, to: 0.9995, lat: 0, height: 11, headwaySec: 90, speed: 60,
        crossing: true, span: 900 }
    ],
    point_roberts_vgh: [
      { id: 'tsawwassen_leg', name: 'TSAWWASSEN FERRY LEG', proposed: true,
        since: 2000, from: 0.20, to: 0.46, lat: 70, height: 9, headwaySec: 120, speed: 80, stock: 'canada' },
      { id: 'canada_richmond_pr', name: 'CANADA LINE  NO. 3 ROAD', since: 2009,
        from: 0.66, to: 0.78, lat: -1500, height: 10, headwaySec: 120, speed: 70, stock: 'canada' },
      { id: 'broadway_oak_pr', name: 'BROADWAY LINE  OAK STREET', proposed: true,
        since: 1990, from: 0.9985, to: 0.9995, lat: 0, height: 11, headwaySec: 90, speed: 60,
        crossing: true, span: 900 }
    ],
    /* Re-placed 2026-09-17: this corridor is Fraser Highway / 176 Street /
     * SFPR / Hwy 99, so the lines beside it are the Fraser Valley plan on the
     * Trans-Canada only to exit 73, the Surrey-Langley line along the Fraser
     * Highway (approved; built here as finished), and the Canada Line
     * through Richmond and over the north arm. */
    fraser_vgh: [
      { id: 'fraser_valley', name: 'FRASER VALLEY LINE  TRANS-CANADA', proposed: true,
        since: 1995, from: 0.04, to: 0.19, lat: 78, height: 9, headwaySec: 90, speed: 90 },
      { id: 'surrey_langley', name: 'SURREY-LANGLEY LINE  FRASER HIGHWAY', since: 2020,
        from: 0.36, to: 0.409, lat: 60, height: 10, headwaySec: 90, speed: 80, stock: 'mk3' },
      { id: 'canada_richmond_f', name: 'CANADA LINE  NO. 3 ROAD', since: 2009,
        from: 0.865, to: 0.905, lat: 1600, height: 10, headwaySec: 120, speed: 70, stock: 'canada' },
      { id: 'canada_bridge_f', name: 'CANADA LINE  NORTH ARM BRIDGE', since: 2009,
        from: 0.915, to: 0.935, lat: 1100, height: 22, headwaySec: 120, speed: 70, stock: 'canada' },
      { id: 'broadway_oak_f', name: 'BROADWAY LINE  OAK STREET', proposed: true,
        since: 1990, from: 0.9985, to: 0.9995, lat: 0, height: 11, headwaySec: 90, speed: 60,
        crossing: true, span: 900 }
    ],
    /* THE TRANS-CANADA (2026-09-18): the Millennium Line runs along the
     * Lougheed Highway, north of and parallel to Highway 1 from Brunette to
     * Boundary (westbound: north is the right-hand, negative-lateral side);
     * the Evergreen Extension crosses the freeway at Cape Horn. */
    transcanada_vgh: [
      { id: 'evergreen_capehorn', name: 'EVERGREEN EXTENSION  CAPE HORN', since: 2016,
        from: 0.585, to: 0.587, lat: 0, height: 14, headwaySec: 120, speed: 70, stock: 'mk3',
        crossing: true, span: 700 },
      { id: 'millennium_lougheed', name: 'MILLENNIUM LINE  LOUGHEED HIGHWAY', since: 2002,
        from: 0.62, to: 0.83, lat: -620, height: 12, headwaySec: 90, speed: 80, stock: 'mk2' }
    ],
    lynden_vgh: [
      { id: 'surrey_langley_l', name: 'SURREY-LANGLEY LINE  FRASER HIGHWAY', since: 2020,
        from: 0.38, to: 0.431, lat: 60, height: 10, headwaySec: 90, speed: 80, stock: 'mk3' },
      { id: 'canada_richmond_l', name: 'CANADA LINE  NO. 3 ROAD', since: 2009,
        from: 0.87, to: 0.905, lat: 1600, height: 10, headwaySec: 120, speed: 70, stock: 'canada' },
      { id: 'canada_bridge_l', name: 'CANADA LINE  NORTH ARM BRIDGE', since: 2009,
        from: 0.92, to: 0.94, lat: 1100, height: 22, headwaySec: 120, speed: 70, stock: 'canada' },
      { id: 'broadway_oak_l', name: 'BROADWAY LINE  OAK STREET', proposed: true,
        since: 1990, from: 0.9985, to: 0.9995, lat: 0, height: 11, headwaySec: 90, speed: 60,
        crossing: true, span: 900 }
    ],
    whistler_vgh: [
      { id: 'northshore_parkroyal', name: 'NORTH SHORE LINE  PARK ROYAL', proposed: true,
        since: 1995, from: 0.905, to: 0.925, lat: -260, height: 10, headwaySec: 90, speed: 70 },
      { id: 'northshore_inlet', name: 'NORTH SHORE LINE  BURRARD INLET CROSSING', proposed: true,
        since: 1995, from: 0.930, to: 0.946, lat: -420, height: 30, headwaySec: 90, speed: 70 },
      /* Broadway crosses Granville Street at km 122.95 of this run; the
       * plan's elevated line crosses over the road there, seen ahead on the
       * way down from the Granville Bridge */
      { id: 'broadway_granville', name: 'BROADWAY LINE  GRANVILLE / UBC', proposed: true,
        since: 1990, from: 0.9895, to: 0.9905, lat: 0, height: 11, headwaySec: 90, speed: 60,
        crossing: true, span: 900 }
    ]
  };

  var GIRDER_M = 30;          /* precast segment on a column pair */
  var POOL_GIRDERS = 70;      /* 2.1 km of guideway in the pool */
  var POOL_TRAINS = 6;
  var MAX_CARS = 4;

  var S = {
    group: null, girders: [], columns: [], trains: [], built: false,
    clock: 0, stageId: null
  };

  function stockFor(section, year) {
    if (section.stock) {
      for (var i = 0; i < STOCK.length; i++) if (STOCK[i].id === section.stock) return STOCK[i];
    }
    var best = STOCK[0];
    for (var j = 0; j < STOCK.length; j++) if (STOCK[j].since <= year) best = STOCK[j];
    return best;
  }

  function build(renderer) {
    T = global.THREE;
    if (!T || !renderer || !renderer.scene) return;
    if (S.group) renderer.scene.remove(S.group);
    S.group = new T.Group();
    S.group.frustumCulled = false;
    S.girders = []; S.columns = []; S.trains = [];
    var conc = new T.MeshLambertMaterial({ color: 0xb9b7b0, flatShading: true });
    var rail = new T.MeshLambertMaterial({ color: 0x6a6d70, flatShading: true });
    /* one girder = the deck box plus a low parapet each side */
    var gbox = new T.BoxGeometry(GIRDER_M, 1.9, 8.0);
    var pbox = new T.BoxGeometry(GIRDER_M, 1.0, 0.3);
    var cyl = new T.CylinderGeometry(0.9, 1.1, 1, 8);
    var i;
    for (i = 0; i < POOL_GIRDERS; i++) {
      var g = new T.Group();
      var deck = new T.Mesh(gbox, conc); deck.position.y = -0.95; g.add(deck);
      var pl = new T.Mesh(pbox, rail); pl.position.set(0, 0.5, 3.85); g.add(pl);
      var pr = new T.Mesh(pbox, rail); pr.position.set(0, 0.5, -3.85); g.add(pr);
      g.frustumCulled = false; g.visible = false;
      S.group.add(g); S.girders.push(g);
      var col = new T.Mesh(cyl, conc);
      col.frustumCulled = false; col.visible = false;
      S.group.add(col); S.columns.push(col);
    }
    for (i = 0; i < POOL_TRAINS; i++) {
      var tr = new T.Group();
      tr.cars = [];
      for (var c = 0; c < MAX_CARS; c++) {
        var body = new T.Mesh(new T.BoxGeometry(2.65, 3.4, 1),
          new T.MeshLambertMaterial({ color: 0xf2f2ee, flatShading: true }));
        var stripe = new T.Mesh(new T.BoxGeometry(2.7, 0.5, 1),
          new T.MeshLambertMaterial({ color: 0xc8202a, flatShading: true }));
        stripe.position.y = -0.9;
        var car = new T.Group();
        car.add(body); car.add(stripe);
        car.body = body; car.stripe = stripe;
        tr.add(car); tr.cars.push(car);
      }
      tr.frustumCulled = false; tr.visible = false;
      S.group.add(tr); S.trains.push(tr);
    }
    renderer.scene.add(S.group);
    S.built = true;
  }

  /* where along the section (metres from `from`) each consist is right now,
   * both directions, at the design headway and running speed */
  function consistPositions(section, lengthM, clock) {
    var v = section.speed / 3.6, gap = section.headwaySec * v, out = [];
    if (gap < 40) gap = 40;
    var n = Math.min(POOL_TRAINS / 2 | 0, Math.max(1, Math.ceil(lengthM / gap) + 1));
    for (var dir = -1; dir <= 1; dir += 2) {
      var phase = (dir > 0 ? 0 : gap * 0.5);
      for (var i = 0; i < n; i++) {
        var s = ((clock * v + phase + i * gap) % (lengthM + gap)) - gap * 0.5;
        if (dir < 0) s = lengthM - s;
        if (s < 0 || s > lengthM) continue;
        out.push({ s: s, dir: dir });
      }
    }
    return out;
  }

  function update(renderer, state, dt) {
    if (!S.built || !renderer.track) return;
    var t = renderer.track;
    var list = SECTIONS[t.id];
    if (!list) { S.group.visible = false; return; }
    var year = (renderer.era && renderer.era.year) || (state.era && state.era.year) || 1990;
    S.clock += (dt || 0);
    var base = state.distance || 0;
    var gi = 0, ti = 0, any = false;
    for (var si = 0; si < list.length; si++) {
      var sec = list[si];
      if (sec.since > year) continue;
      var lat = sec.lat;
      if ((state.dir || 1) < 0) lat = -lat;      /* +lat is left of TRAVEL */
      var m0 = sec.from * t.length, m1 = sec.to * t.length;
      if (sec.crossing) {
        /* an elevated line CROSSING the road: a short bridge across the
         * right of way, drawn as girders laid ACROSS at one station */
        var mc = (m0 + m1) * 0.5;
        if (Math.abs(mc - base) > 1600) continue;
        var w = renderer.posAtMetres(mc, 0, {});
        var half = (sec.span || 600) * 0.5, head = (w.head || 0) + Math.PI / 2;
        for (var k = -half; k < half && gi < S.girders.length; k += GIRDER_M) {
          var off = k + GIRDER_M * 0.5;
          var g = S.girders[gi], col = S.columns[gi]; gi++;
          var px = w.x + Math.cos(w.head || 0) * off, pz = w.z - Math.sin(w.head || 0) * off;
          var lift = t.propBase ? t.propBase(mc / t.step, off) : 0;
          g.position.set(px, w.y + lift + sec.height, pz);
          g.rotation.set(0, head, 0); g.visible = true;
          if (Math.abs(off) > 14) {
            col.scale.set(1, sec.height, 1);
            col.position.set(px, w.y + lift + sec.height * 0.5 - 1.9, pz);
            col.visible = true;
          } else col.visible = false;
        }
        /* trains across: run along the crossing */
        var cps = consistPositions(sec, sec.span || 600, S.clock);
        var st = stockFor(sec, year);
        for (var q = 0; q < cps.length && ti < S.trains.length; q++) {
          var tr = S.trains[ti++], along = cps[q].s - half;
          placeTrain(tr, st, w.x + Math.cos(w.head || 0) * along, w.y + (t.propBase ? t.propBase(mc / t.step, along) : 0) + sec.height + 1.9,
                     w.z - Math.sin(w.head || 0) * along, head, cps[q].dir);
        }
        any = true;
        continue;
      }
      /* a section running beside the road: guideway on a 30 m grid so the
       * girders sit still in the world while the camera moves */
      var lo = Math.max(m0, base - 300), hi = Math.min(m1, base + 2100);
      if (hi <= lo) continue;
      var start = Math.floor(lo / GIRDER_M) * GIRDER_M;
      for (var s = start; s < hi && gi < S.girders.length; s += GIRDER_M) {
        if (s < m0) continue;
        var p = renderer.posAtMetres(s + GIRDER_M * 0.5, lat, {});
        var lift2 = t.propBase ? t.propBase((s + GIRDER_M * 0.5) / t.step, lat) : 0;
        var g2 = S.girders[gi], col2 = S.columns[gi]; gi++;
        g2.position.set(p.x, p.y + lift2 + sec.height, p.z);
        g2.rotation.set(0, p.head || 0, 0); g2.visible = true;
        col2.scale.set(1, sec.height, 1);
        col2.position.set(p.x, p.y + lift2 + sec.height * 0.5 - 1.9, p.z);
        col2.visible = true;
        any = true;
      }
      var cps2 = consistPositions(sec, m1 - m0, S.clock);
      var st2 = stockFor(sec, year);
      for (var q2 = 0; q2 < cps2.length && ti < S.trains.length; q2++) {
        var sm = m0 + cps2[q2].s;
        if (sm < base - 400 || sm > base + 2200) continue;
        var tr2 = S.trains[ti++];
        /* two tracks on one guideway: each direction keeps its own side */
        var p2 = renderer.posAtMetres(sm, lat + cps2[q2].dir * 2.2, {});
        var lift3 = t.propBase ? t.propBase(sm / t.step, lat) : 0;
        placeTrain(tr2, st2, p2.x, p2.y + lift3 + sec.height + 1.9, p2.z, p2.head || 0, cps2[q2].dir);
      }
    }
    for (; gi < S.girders.length; gi++) { S.girders[gi].visible = false; S.columns[gi].visible = false; }
    for (; ti < S.trains.length; ti++) S.trains[ti].visible = false;
    S.group.visible = any;
  }

  function placeTrain(tr, st, x, y, z, head, dir) {
    tr.position.set(x, y, z);
    tr.rotation.set(0, head, 0);
    tr.visible = true;
    var total = st.cars * st.carM;
    for (var c = 0; c < tr.cars.length; c++) {
      var car = tr.cars[c];
      if (c >= st.cars) { car.visible = false; continue; }
      car.visible = true;
      /* cars are laid nose-to-tail along the local Z (the road's heading) */
      var along = (c + 0.5) * st.carM - total * 0.5;
      car.position.set(0, 0, along * dir);
      car.scale.set(1, 1, 1);
      car.body.scale.set(1, 1, st.carM - 0.6);
      car.stripe.scale.set(1, 1, st.carM - 0.7);
      car.body.material.color.setHex(st.body);
      car.stripe.material.color.setHex(st.stripe);
    }
  }

  global.AidSkyTrain = {
    SECTIONS: SECTIONS, STOCK: STOCK,
    build: build, update: update,
    consistPositions: consistPositions, stockFor: stockFor
  };
})(window);
