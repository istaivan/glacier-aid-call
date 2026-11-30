/* furniture.js — signs, buildings, substations and towers, placed and dated.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * data/furniture_<stage>.json comes out of tools/geo/build_furniture.py and
 * carries real cross-road names intersected against the real centreline, the
 * real WSDOT posted limits, the real transmission-line crossings, and
 * Douglas's own account of which businesses stood in which years.
 *
 * This module turns a window of that into objects. Every item is dated: the
 * era's year decides whether it exists at all, what its sign face looks like,
 * and — for the businesses that burned down and were rebuilt — which of the
 * several buildings that shared a site is the one standing.
 */
(function (global) {
  'use strict';

  /* Douglas: buildings get the same treatment as the vehicles -- "allow some
   * curved and angled and bevelling lines on the vehicles AND the buildings".
   *
   * Every BoxGeometry in this file routes through here, so a wall, a roof
   * parapet, a bleacher and a fuel canopy all pick up broken edges without
   * touching a single call site. Buildings take a TIGHTER bevel than vehicles:
   * a masonry corner has a small arris, not a car's wing radius, and over-
   * rounding a storefront makes it look inflated rather than built.
   *
   * Cached on dimensions in AidGeo, which matters more here than for the cars
   * -- a village row rebuilds dozens of near-identical volumes. */
  function BOXGEO(w, h, d) {
    var G = global.AidGeo;
    if (!G) return new global.THREE.BoxGeometry(w, h, d);
    var thin = Math.min(w, h, d);
    return G.bevelBox(w, h, d, thin * 0.10, thin * 0.07);
  }

  var DATA = null;

  var JUNCTIONS = null;

  /* Stages that share another stage's furniture file (name indirection). */
  var FURN_ALIAS = {
    /* point_roberts_vgh has its own furniture file */
    /* everson_north / sumas_north now ride the true Nugents→Sumas centreline */
    everson_north: 'sr9_north',
    sumas_north: 'sr9_north',
    polerd_west: 'polerd_sr544'
    /* i5_north_peacearch has its own track + furniture (no harborview alias) */
  };

  var loadSerial = 0, FILE_CACHE = {};
  function load(stage) {
    // Furniture uses the same centreline/name mapping as Track: Lynden and
    // Axton must not lose their already-authored roadside data to a stale alias.
    var file = (global.AidTrack && global.AidTrack.TRACK_ALIAS[stage]) || FURN_ALIAS[stage] || stage;
    var serial = ++loadSerial;
    var request = FILE_CACHE[file];
    if (!request) {
      var a = fetch('data/furniture_' + file + '.json')
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; });
      var b = global.AidTrack.optionalJSON('data/junctions_' + file + '.json');
      request = FILE_CACHE[file] = Promise.all([a, b]);
    }
    return request.then(function (res) {
      // Publish one complete roadside set, only for the latest requested road.
      // A slow previous request cannot plant its objects in the new world.
      if (serial === loadSerial) { DATA = res[0]; JUNCTIONS = res[1]; }
      if (!res[0]) delete FILE_CACHE[file]; // transient failures remain retryable
      return res[0];
    });
  }

  /* JUNCTION FORM, BY ERA.
   *
   * Douglas: Smith Road, Nugent's Corner and the SR-547 junction at Kendall
   * were not always roundabouts. The circles are recent, and before them each
   * was a priority intersection.
   *
   * The modern geometry is mapped data -- real centre, real radius, projected
   * onto our own centreline so the milepost comes from the road rather than
   * from anyone's memory. That is how Nugent's Corner turned up at MP 14.97,
   * exactly where Douglas placed it, after a guessed coordinate had found
   * nothing within three kilometres.
   *
   * Before `since`, the same junction is drawn as what it was: a splitter-less
   * T or Y, the minor leg stop-controlled, a wide gravel-shouldered apron and
   * the corner store sitting right on it. That difference is very legible from
   * the driving seat and is most of what makes an era read.
   */
  function mappedJunctionMesh(T, jn, year, track) {
    var group = new T.Group(), geo = track.geographicAt(jn.s);
    var bearing = jn.bearing, sx = 111320 * Math.cos(geo.lat * Math.PI / 180);
    // Legacy world headings integrate the ENU cross-product with the opposite
    // handedness. Match THAT drawn road; surveyed connector worlds use ENU.
    var handed = track.worldFromGeography ? 1 : -1;
    function local(p) {
      var x = (p[0] - geo.lon) * sx, z = (p[1] - geo.lat) * 111320;
      return {x: handed * (x * Math.cos(bearing) - z * Math.sin(bearing)),
              z: x * Math.sin(bearing) + z * Math.cos(bearing)};
    }
    var ring = jn.ring.map(local), centre = local(jn.centre);
    function inset(points, metres) {
      return points.map(function (p) {
        var dx = p.x - centre.x, dz = p.z - centre.z, r = Math.hypot(dx, dz);
        var f = Math.max(1.5, r - metres) / r;
        return {x:centre.x + dx*f,z:centre.z + dz*f};
      });
    }
    function slab(points, hole, bottom, height, colour, name) {
      var shape = new T.Shape(points.map(function(p){return new T.Vector2(p.x,-p.z);}));
      if (hole) shape.holes.push(new T.Path(hole.map(function(p){return new T.Vector2(p.x,-p.z);})));
      var mesh = new T.Mesh(new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,steps:1}),
        new T.MeshLambertMaterial({color:colour,flatShading:true}));
      mesh.rotation.x = -Math.PI / 2; mesh.position.y = bottom;
      mesh.name = name; group.add(mesh); return mesh;
    }
    var modern = year >= (jn.eraSince || jn.since), half = jn.carriagewayWidth / 2;
    var outer = inset(ring,-half), inner = inset(ring,half);
    if (modern) {
      slab(outer,inner,0.025,.06,0x424140,'circulating-carriageway');
      // Mountable truck apron plus a raised kerb: three separate 3D volumes,
      // not a yellow ring drawn over an undifferentiated grass cylinder.
      var planted = inset(ring,half+2.2), kerb = inset(ring,half+1.7);
      slab(inner,kerb,.075,.12,0x928879,'mountable-truck-apron');
      slab(kerb,planted,.075,.30,0xbeb9a6,'raised-island-kerb');
      slab(planted,null,.075,.33,0x62744e,'planted-island');
    } else {
      slab(inset(ring,-half-2),null,.025,.035,0x736b5c,'historic-gravel-apron');
      slab(outer,null,.065,.025,0x424140,'historic-priority-junction');
    }
    var approachCount = 0;
    (jn.approaches || []).forEach(function (a) {
      var p = local(a.point), q = local(a.toward), dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz);
      if (d < .01) return;
      dx/=d;dz/=d;
      var reach = Math.min(22,Math.max(12,d)), width = a.oneway==='yes'?3.4:5.4;
      var nx=dz*width,nz=-dx*width;
      slab([{x:p.x+nx,z:p.z+nz},{x:p.x-nx,z:p.z-nz},
            {x:p.x+dx*reach-nx,z:p.z+dz*reach-nz},{x:p.x+dx*reach+nx,z:p.z+dz*reach+nz}],
            null,.026,.055,0x424140,'mapped-approach');
      if (!modern || !a.enters) return;
      approachCount++;
      if (global.AidSigns && global.AidSigns.yieldSign && global.AidSigns.onPost) {
        var sign = global.AidSigns.onPost(global.AidSigns.yieldSign(),.95,.85,1.85);
        sign.position.set(p.x+dx*10-dz*(width+1),.08,p.z+dz*10+dx*(width+1));
        sign.rotation.y=Math.atan2(dx,dz); sign.name='approach-yield'; group.add(sign);
      }
    });
    // Follow the local road's engineering grade, instead of burying one side
    // of a flat circle in a sloping highway. Prop-footing rules do not apply.
    var st=track.stationAt(jn.s), i=Math.floor(st), grade=track.grade[i] || 0;
    group.rotation.x=-Math.atan(grade);
    var wrapper = new T.Group(); wrapper.add(group);
    wrapper.name = 'roundabout:' + jn.id;
    wrapper.userData.aidRoundabout={id:jn.id,name:jn.name,modern:modern,
      ringPoints:ring.length,approachCount:approachCount,mapped:true};
    return wrapper;
  }

  function junctionMesh(T, jn, year, track) {
    if (jn.ring && jn.ring.length >= 6) return mappedJunctionMesh(T,jn,year,track);
    var g = new T.Group();
    function m(c) {
      return new T.MeshLambertMaterial({ color: c, flatShading: true });
    }
    var asphalt = m(0x424140);
    var paint = m(0xe8c53a);
    var isCircle = year >= (jn.since || 2005);

    if (isCircle) {
      // the island, the circulating carriageway, and the splitter kerbs
      var R = jn.radius || 12;
      var ring = new T.Mesh(
        new T.RingGeometry(R * 0.55, R + 5.0, 28), asphalt);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      g.add(ring);

      var island = new T.Mesh(
        new T.CylinderGeometry(R * 0.55, R * 0.58, 0.5, 24), m(0x5f6b46));
      island.position.y = 0.25;
      g.add(island);

      // the yield ring, which is the visual signature of a modern circle
      var yield_ = new T.Mesh(new T.RingGeometry(R + 4.4, R + 5.0, 28), paint);
      yield_.rotation.x = -Math.PI / 2;
      yield_.position.y = 0.11;
      g.add(yield_);
      /* R1-2 YIELD on each approach — paint alone is not enough at dusk.
       * signs.js had yieldSign() unplaced; plant four at the circle mouth. */
      if (global.AidSigns && global.AidSigns.yieldSign && global.AidSigns.onPost) {
        var ytex = global.AidSigns.yieldSign();
        for (var yi = 0; yi < 4; yi++) {
          var ya = (yi / 4) * Math.PI * 2 + Math.PI / 4;
          var ygrp = global.AidSigns.onPost(ytex, 0.95, 0.85, 1.85);
          ygrp.position.set(Math.cos(ya) * (R + 7.2), 0,
                            Math.sin(ya) * (R + 7.2));
          ygrp.rotation.y = ya + Math.PI;
          g.add(ygrp);
        }
      }
    } else {
      /* The priority intersection. A broad apron rather than a circle, no
       * island, and the minor leg simply stops. Shoulders were gravel and
       * much wider than the modern kerbed approach. */
      var apron = new T.Mesh(new T.PlaneGeometry(26, 22), asphalt);
      apron.rotation.x = -Math.PI / 2;
      apron.position.y = 0.07;
      g.add(apron);

      var gravel = new T.Mesh(new T.PlaneGeometry(38, 30), m(0x6a6255));
      gravel.rotation.x = -Math.PI / 2;
      gravel.position.y = 0.04;
      g.add(gravel);

      // the stop bar on the minor leg
      var bar = new T.Mesh(new T.PlaneGeometry(7, 0.55), m(0xf2efe4));
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(0, 0.10, -9);
      g.add(bar);
    }
    return g;
  }

  function junctionsBetween(track, era, s0, s1) {
    var out = [];
    if (!JUNCTIONS || !JUNCTIONS.roundabouts) return out;
    var rs = JUNCTIONS.roundabouts;
    for (var i = 0; i < rs.length; i++) {
      var jn = rs[i];
      if (jn.s < s0 || jn.s > s1) continue;
      (function (jn) {
        out.push({
          s: jn.s, lat: 0, yaw: 0,
          roadSurface: !!jn.ring,
          build: function (T, e) { return junctionMesh(T, jn, e.year, track); }
        });
      })(jn);
    }
    return out;
  }

  function era1971(era) { return era.year >= 1971; }
  /* A CROSS-ROAD BLADE ON A HIGHWAY IS A GUIDE SIGN, and guide signs went
   * green well before the 1971 MUTCD made it universal for street names --
   * the late-1950s Interstate standards set green for guidance and the state
   * highway departments followed through the sixties. Black-on-white lingered
   * on CITY streets, which is a different sign in a different place. See the
   * note above crossRoad() in signs.js. */
  /* WHICH AUTHORITY PUT THIS BLADE UP -- see the note above crossRoad().
   *
   * Douglas: Whatcom County signs its county roads on a YELLOW blade and has
   * for a good while. So the colour follows jurisdiction, not just era:
   * a county road gets yellow, a city street green (white before 1958).
   *
   * OSM's highway class is a fair proxy for jurisdiction out here --
   * `tertiary` and `unclassified` are the county road network, `residential`
   * is a street inside a town. And the practice is Whatcom's: the Skagit
   * corridors keep the green blade, which is what they actually use.
   *
   * THE DATE IS A GUESS AND IS MARKED AS ONE. Rural road-name signing became
   * general with E-911 addressing in the late 1980s; before that a county road
   * often had no name blade at all. 1988 is a reasonable stand-in and wants
   * Douglas's correction -- he will know when they went up. */
  var WHATCOM_STAGES = {
    baker_stjoe: 1, nooksack_sr9: 1, everson_north: 1, sumas_north: 1,
    lynden_west: 1, polerd_west: 1, axton_west: 1
  };
  /* British Columbia / Canadian corridor stages — MUTCDC + BC Clearview era */
  var BC_STAGES = {
    peacearch_vgh: 1, point_roberts_vgh: 1, fraser_vgh: 1, lynden_vgh: 1,
    sumas_abbotsford: 1,
    whistler_vgh: 1,       /* Sea-to-Sky, 2026-09-17 */
    pacific_hwy15: 1,      /* BC 15 north of the port of entry, 2026-09-17 */
    transcanada_vgh: 1,    /* Highway 1 proper, 2026-09-18 */
    eighth_ave: 1,         /* 8 Avenue, Surrey, 2026-09-18 */
    hwy1_northshore: 1     /* Highway 1 north shore, 2026-09-18 */
  };
  function isBCStage(stage) { return !!BC_STAGES[stage]; }
  function bladeStyle(era, stage, kind) {
    var county = WHATCOM_STAGES[stage];
    var isCountyRoad = (kind === 'tertiary' || kind === 'unclassified');
    if (county && isCountyRoad && era.year >= 1988) return 'yellow';
    return era.year >= 1958 ? 'green' : 'white';
  }

  /** The posted limit here, for this era. WSDOT gives today's number exactly;
   *  the kernel's ladder carries it back through the decades, which is how
   *  the mountain section reads 45 in the sixties and 25 today, and how the
   *  freeway wears the national 55 between 1974 and 1987. */
  function postedLimit(track, era, s) {
    var api = global.AidKernel.api;
    var cls = track.roadClassAt(s);
    var modern = 0;
    if (DATA && DATA.limits && DATA.limits.length) {
      var mp = track.milepostAt(s);
      for (var i = 0; i < DATA.limits.length; i++) {
        var L = DATA.limits[i];
        if (mp >= L.mp0 && mp <= L.mp1) { modern = L.mph; break; }
      }
    }
    if (era.year >= 2006 && modern) return modern;
    var ladder = api.ac_era_limit_mph(era.year, cls);
    if (!modern) return ladder;
    // keep the shape of the real profile, shifted by the era's ladder
    var todayLadder = api.ac_era_limit_mph(2025, cls);
    var shift = ladder - todayLadder;
    var v = modern + shift;
    return Math.max(15, Math.round(v / 5) * 5);
  }

  // ---- builders -------------------------------------------------------------
  /* BUILDING VARIANTS (v7.03).
   *
   * Douglas asked for the 16:1 enrichment to cover BUILDINGS to the same
   * magnitude as trees, shrubs and vehicles. It was the last family still
   * building ONE identical mesh per archetype -- the same fault vehicles had
   * before v7.01, and more visible, because a strip of six shops that are
   * six copies of one shop reads as wallpaper.
   *
   * Same approach that worked on the cars, for the same reason: perturb the
   * PROPORTIONS rather than author new archetypes. Width, depth, height and
   * roof pitch are what the eye separates at road distance, and holding them
   * inside plausible bounds means a varied building still reads as its own
   * archetype -- a firehall stays a firehall.
   *
   * Deterministic on the variant index so a given building keeps its shape
   * across rebuilds; a shop must not change size when you drive past twice.
   * Cheap: this is build-time on a cached template, so the draw-call count
   * does not move at all. */
  function buildingKnobs(v) {
    var i = ((v | 0) % 16 + 16) % 16;
    var W = [1.00, 1.12, 0.88, 1.06, 0.94, 1.18, 0.83, 1.03,
             0.97, 1.09, 0.91, 1.15, 0.86, 1.01, 0.99, 1.07];
    var D = [1.00, 0.91, 1.14, 0.96, 1.08, 0.87, 1.19, 1.02,
             0.94, 1.11, 0.89, 1.05, 0.98, 1.16, 0.85, 1.03];
    var H = [1.00, 1.08, 0.93, 1.04, 0.96, 1.13, 0.89, 1.01,
             1.06, 0.92, 1.10, 0.95, 1.03, 0.87, 1.15, 0.98];
    return { w: W[i], d: D[i], h: H[i],
             roof: 1 + ((i % 7) - 3) * 0.045 };
  }

  function buildingMesh(T, archetype, era, name, variant) {
    var g = new T.Group();
    var BK = buildingKnobs(variant);
    var S = global.AidSigns;
    function m(c) { return new T.MeshLambertMaterial({ color: c, flatShading: true }); }
    var wall = m(archetype === 'log_tavern' ? 0x6a5335
                 : archetype === 'bavarian' ? 0xe8dfc8
                 : archetype === 'firehall' ? 0xb03028
                 : archetype === 'powerhouse' ? 0x8a8478
                 : archetype === 'maintenance' ? 0x7d8489   // steel shop
                 : archetype === 'shed' ? 0x6f6a5e          // open sand shed
                 : 0xd6cfbe);
    var roof = m(archetype === 'aframe' ? 0x4a3a2c : 0x3f4a45);

    function box(w, h, d, mm, x, y, z) {
      /* every volume in every archetype goes through this one helper, which
       * is exactly why the variant can be applied here and reach all of them
       * at once. Positions scale with the same factors so a porch stays on
       * the front of the building it belongs to. */
      w *= BK.w; d *= BK.d; h *= BK.h;
      if (x) x *= BK.w;
      if (z) z *= BK.d;
      if (y) y *= BK.h;
      var b = new T.Mesh(BOXGEO(w, h, d), mm);
      b.position.set(x || 0, y || 0, z || 0);
      return b;
    }

    if (archetype === 'lake') {
      // A marker, deliberately not a building. Real water — the Picture Lake
      // set piece with its reflection — is ROADMAP v0.58 and needs a
      // natural=water polygon and a planar reflection pass. Rendering a box
      // here would be worse than rendering nothing.
      return g;
    }

    if (archetype === 'substation') {
      /* A REAL DISTRIBUTION SUBSTATION.
       *
       * Douglas: "borrow from genuine real-world substation designs and get
       * Substation 106 in Glacier operational, with its complex transmission
       * lines and fancy looking poles and buildings, and do the same for
       * Kendall's substation just east of the Texaco near the SR-547 junction."
       *
       * The old version was a fence, three posts and two drums. This is built
       * to the actual anatomy of a 55 kV to 12.5 kV rural step-down yard, in
       * the order the power flows through it -- which is also the order you
       * see it from the road:
       *
       *   1  TAKEOFF STRUCTURE   the tall A-frame where the line dead-ends
       *   2  DISCONNECT SWITCHES a gang-operated air-break rack you can see
       *                          the blades on
       *   3  LIGHTNING ARRESTERS three short stacks ahead of the transformer
       *   4  POWER TRANSFORMER   the mass of the place: tank, radiator fins,
       *                          HV and LV bushings, conservator drum
       *   5  LOW-SIDE BUS        rigid tube on post insulators
       *   6  RECLOSERS / REGS    on a rack
       *   7  CONTROL HOUSE       small, windowless, its own little building
       *   8  STATIC MAST         the earthed spike that takes the lightning
       *
       * Plus the two things that make a substation READ as one from fifty
       * metres: a crushed-rock yard (real, and for step potential, not looks)
       * and a chain-link fence with barbed outriggers canted outward.
       *
       * No utility branding, no name board -- archetype only, per the rule. */
      var steel = m(0x9aa0a4);
      var galv  = m(0xb0b6b8);
      var fence = m(0x7f8588);
      var porc  = m(0x5c2b26);          // same oxblood as the pole insulators
      var tankM = m(0x767f78);
      var yard  = m(0x9a958a);          // crushed rock

      var HW = 11.0, HD = 8.5;          // yard half-width / half-depth

      /* the graded rock yard */
      g.add(box(HW * 2, 0.12, HD * 2, yard, 0, 0.06, 0));

      /* --- 1. TAKEOFF STRUCTURES, IN WOOD, ONE EACH SIDE ------------------
       *
       * Douglas: "use 12-01's wooden designs and insulator models and conflate
       * them a little and randomly use them in the substation design, but in a
       * logical way" -- and "take the existing power lines on either side and
       * feed them DOWNWARD into the substation, then they rise out again to
       * continue down the road on the other side."
       *
       * Both are right and they are the same observation. A rural PSE yard of
       * this vintage did not have steel gantries; it had HEAVY WOOD, the same
       * cedar and the same oxblood porcelain as the line running into it. So
       * the takeoff structures are wooden two-pole H-frames wearing the line's
       * own hardware, which is the "conflation" done logically: the same parts,
       * used the way a substation uses them.
       *
       * TWO of them, one at each end of the yard, because the line comes in
       * from one side and leaves on the other. That is what makes the
       * substation sit IN the line rather than beside it. */
      var poleW = m(0x8a8172);        // the GROK12-01 weathered cedar
      var armW  = m(0x8d8474);

      for (var end = -1; end <= 1; end += 2) {
        var ez = end * (HD - 1.2);
        /* the two shafts */
        for (var ts = -1; ts <= 1; ts += 2) {
          var shaft = new T.Mesh(
            new T.CylinderGeometry(0.17, 0.22, 8.6, 9), poleW);
          shaft.position.set(ts * 3.4, 4.3, ez);
          g.add(shaft);
        }
        /* the head beam and a lower buck arm -- the double-arm construction
         * the photograph shows */
        g.add(box(7.8, 0.26, 0.24, armW, 0, 8.2, ez));
        g.add(box(7.4, 0.20, 0.20, armW, 0, 6.7, ez));
        /* knee braces, raked the way the line's own heads are */
        for (var kb = -1; kb <= 1; kb += 2) {
          var knee = box(0.11, 2.5, 0.11, armW, kb * 2.5, 7.05, ez + 0.12);
          knee.rotation.z = kb * 0.62;
          g.add(knee);
        }
        /* three phases on multi-skirt pin insulators standing UP on the beam,
         * exactly as they stand on the line outside the fence */
        for (var ph = -1; ph <= 1; ph++) {
          for (var sk = 0; sk < 3; sk++) {
            var f = 1 - sk / 4.6;
            var ins = new T.Mesh(
              new T.CylinderGeometry(0.070 * f, 0.115 * f, 0.085, 8), porc);
            ins.position.set(ph * 3.0, 8.40 + sk * 0.078, ez);
            g.add(ins);
          }
          /* ---- THE TAKE-OFF JUMPERS, AND THEY ARE THE POINT --------------
           *
           * Douglas: "for the substations at Glacier and at Kendall the jumper
           * loop thing is really pronounced on the rare archaic multi-pole
           * utility pole constructions leading the transmission lines down
           * -into- the substation, and then back up -out- of the substation,
           * use real puget sound historical doctrine to do that."
           *
           * He is right that this is where the loops get big, and the reason
           * is structural rather than decorative. A TERMINAL STRUCTURE is the
           * hardest-worked dead-end on any line: the entire pull of the
           * incoming span stops here and nothing balances it, so the conductor
           * is strain-terminated on the beam and the line is BROKEN. Every amp
           * then has to reach the yard by a separate slack lead, and a slack
           * lead at 55 kV has to swing well clear of the timber and of itself
           * -- so the loop is deep, and much deeper than the tidy jumper on a
           * line dead-end out on the road.
           *
           * PUGET SOUND POWER & LIGHT, which is whose yard this is for nearly
           * the whole span of the game -- the Puget Sound Energy name dates
           * only from the 1997 merger. Their rural practice of this vintage is
           * wood: no steel gantry, no strung bus, just heavy cedar H-frames
           * wearing the same oxblood porcelain as the line outside the fence,
           * with the take-off leads looping down to a low rack. That is what
           * is drawn. The clearances that force the loop's depth come from the
           * NESC, which every US utility builds to; I do not have Puget's own
           * standards book and have not invented clauses from it.
           *
           * IN ON ONE SIDE, OUT ON THE OTHER, which is what makes the yard sit
           * IN the line: `end` is -1 at one structure and +1 at the other, so
           * one set of loops carries the line DOWN into the bus and the other
           * carries it back UP to the span leaving on the far side. */
          var jz0 = ez - end * 0.30;
          var jz1 = ez - end * 3.10;
          var jy0 = 8.55, jy1 = 4.30;      /* beam down to the bus rack */
          var JD = 2.35;                   /* how deep the loop swings */
          var prevJ = null;
          for (var jq = 0; jq <= 10; jq++) {
            var ju = jq / 10;
            var jz = jz0 + (jz1 - jz0) * ju;
            /* the lead leaves the beam, sags hard, and rises into the rack */
            var jy = jy0 + (jy1 - jy0) * ju -
                     JD * Math.sin(Math.PI * Math.pow(ju, 0.82));
            if (prevJ) {
              var ddz = jz - prevJ.z, ddy = jy - prevJ.y;
              var jl = Math.sqrt(ddz * ddz + ddy * ddy) || 0.01;
              var jseg = new T.Mesh(
                new T.CylinderGeometry(0.035, 0.035, jl, 5), galv);
              jseg.position.set(ph * 3.0, (jy + prevJ.y) / 2,
                                (jz + prevJ.z) / 2);
              jseg.rotation.x = Math.atan2(ddz, ddy);
              g.add(jseg);
            }
            prevJ = { z: jz, y: jy };
          }
          /* the station-class strain insulator the incoming span dead-ends on,
           * lying along the line rather than standing on the beam */
          for (var se = 0; se < 4; se++) {
            var sf = 1 - se / 6.0;
            var sins = new T.Mesh(
              new T.CylinderGeometry(0.085 * sf, 0.115 * sf, 0.10, 8), porc);
            sins.position.set(ph * 3.0, 8.30, ez + end * (0.55 + se * 0.13));
            sins.rotation.x = Math.PI / 2;
            g.add(sins);
          }
        }
      }

      /* --- 2. gang-operated disconnect switches --------------------------- */
      g.add(box(7.0, 0.18, 0.18, steel, 0, 3.5, HD - 4.0));
      for (var sw = -1; sw <= 1; sw++) {
        for (var st2 = 0; st2 < 3; st2++) {
          var stk = new T.Mesh(
            new T.CylinderGeometry(0.10, 0.12, 0.34, 8), porc);
          stk.position.set(sw * 2.6, 3.75 + st2 * 0.34, HD - 4.0);
          g.add(stk);
        }
        /* the blade, sitting open at an angle -- the detail that says switch */
        var blade = box(0.07, 1.15, 0.07, galv,
                        sw * 2.6, 5.25, HD - 4.0);
        blade.rotation.z = 0.42;
        g.add(blade);
      }
      /* the operating handle down at ground level, where a lineman reaches it */
      g.add(box(0.10, 2.0, 0.10, galv, 3.6, 1.0, HD - 4.0));

      /* --- 3. lightning arresters ---------------------------------------- */
      for (var ar = -1; ar <= 1; ar++) {
        for (var af = 0; af < 3; af++) {
          var arr = new T.Mesh(
            new T.CylinderGeometry(0.09, 0.11, 0.30, 8), porc);
          arr.position.set(ar * 1.5, 2.35 + af * 0.30, 1.4);
          g.add(arr);
        }
      }

      /* --- 4. the power transformer, the mass of the place ---------------- */
      g.add(box(3.6, 2.9, 2.6, tankM, -1.0, 1.55, -0.8));
      /* radiator fins down both flanks -- the most recognisable texture in a
       * substation and the reason a transformer is not just a box */
      for (var fin = 0; fin < 9; fin++) {
        var fz = -2.0 + fin * 0.30;
        g.add(box(0.10, 2.2, 0.55, m(0x69726c), -2.95, 1.5, fz));
        g.add(box(0.10, 2.2, 0.55, m(0x69726c), 0.95, 1.5, fz));
      }
      /* HV bushings on top, angled out, with their skirts */
      for (var bu = -1; bu <= 1; bu++) {
        for (var bs = 0; bs < 3; bs++) {
          var bush = new T.Mesh(
            new T.CylinderGeometry(0.11, 0.14, 0.26, 8), porc);
          bush.position.set(-1.0 + bu * 1.05, 3.15 + bs * 0.26, -0.2);
          g.add(bush);
        }
      }
      /* the conservator drum, slung above the tank */
      var cons = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 2.6, 10), tankM);
      cons.rotation.z = Math.PI / 2;
      cons.position.set(-1.0, 3.35, -2.0);
      g.add(cons);

      /* --- 5. low-side bus on post insulators ----------------------------- */
      for (var bp = -1; bp <= 1; bp++) {
        g.add(box(0.16, 2.4, 0.16, steel, 3.0 + bp * 2.4, 1.2, -2.6));
        var pi = new T.Mesh(new T.CylinderGeometry(0.10, 0.12, 0.42, 8), porc);
        pi.position.set(3.0 + bp * 2.4, 2.6, -2.6);
        g.add(pi);
      }
      var bus = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 5.4, 8), galv);
      bus.rotation.z = Math.PI / 2;
      bus.position.set(3.0, 2.9, -2.6);
      g.add(bus);

      /* --- 6. reclosers on their rack ------------------------------------- */
      for (var rc = 0; rc < 3; rc++) {
        g.add(box(0.45, 0.85, 0.45, tankM, 5.6, 1.35, -0.4 + rc * 0.75));
      }

      /* --- 7. the control house ------------------------------------------- */
      g.add(box(3.4, 2.6, 2.6, m(0xbdb6a6), 6.6, 1.35, 3.6));
      g.add(box(3.7, 0.22, 2.9, m(0x555f5a), 6.6, 2.72, 3.6));
      g.add(box(0.9, 1.9, 0.10, m(0x4a4f4c), 5.6, 0.95, 4.92));

      /* --- 8. static mast -------------------------------------------------- */
      g.add(box(0.18, 11.0, 0.18, galv, -HW + 1.4, 5.5, -HD + 1.4));

      /* --- the fence, with outriggers canted outward ---------------------- */
      for (var fs = -1; fs <= 1; fs += 2) {
        g.add(box(0.06, 2.5, HD * 2, fence, fs * HW, 1.25, 0));
        g.add(box(HW * 2, 2.5, 0.06, fence, 0, 1.25, fs * HD));
        for (var bw = 0; bw < 3; bw++) {
          g.add(box(0.03, 0.03, HD * 2, galv, fs * (HW + 0.22),
                    2.62 + bw * 0.16, 0));
          g.add(box(HW * 2, 0.03, 0.03, galv, 0,
                    2.62 + bw * 0.16, fs * (HD + 0.22)));
        }
      }
      /* fence posts, so it is a fence and not a sheet */
      for (var fp = -5; fp <= 5; fp++) {
        g.add(box(0.09, 2.7, 0.09, fence, fp * (HW / 5), 1.35, HD));
        g.add(box(0.09, 2.7, 0.09, fence, fp * (HW / 5), 1.35, -HD));
      }
      return g;
    }

    if (archetype === 'aframe') {
      var a = new T.Mesh(new T.ConeGeometry(5.2, 8.0, 4), roof);
      a.rotation.y = Math.PI / 4;
      a.position.y = 4.0;
      g.add(a);
      g.add(box(6.5, 2.4, 0.2, m(0x2a3840), 0, 1.4, 3.4));
    } else if (archetype === 'powerhouse') {
      g.add(box(11, 6.5, 7, wall, 0, 3.25, 0));
      g.add(box(11.6, 0.5, 7.6, roof, 0, 6.7, 0));
      var pen = new T.Mesh(new T.CylinderGeometry(0.85, 0.85, 16, 8), m(0x5a5f5c));
      pen.rotation.x = 1.05; pen.position.set(-7, 6, -7);
      g.add(pen);
    } else if (archetype === 'firehall') {
      g.add(box(13, 5.2, 9, wall, 0, 2.6, 0));
      g.add(box(13.6, 0.4, 9.6, roof, 0, 5.4, 0));
      for (var b2 = -1; b2 <= 1; b2 += 2) {
        g.add(box(4.0, 3.6, 0.2, m(0xe8e4d8), b2 * 2.6, 1.8, 4.6));
      }
    } else if (archetype === 'motel') {
      g.add(box(20, 3.2, 7, wall, 0, 1.6, 0));
      g.add(box(20.6, 0.35, 7.6, roof, 0, 3.4, 0));

    } else if (archetype === 'unit_court') {
      /* Dense multi-unit court — the left-eastbound Glacier creek-pair band:
       * a long bar of doors facing the highway with a parking apron. Reads as
       * "a lot of units" at road speed without inventing a named complex. */
      var nU = 6;
      var uSpan = nU * 7.2;
      g.add(box(uSpan + 2, 3.6, 8.5, wall, 0, 1.8, 0));
      g.add(box(uSpan + 3, 0.35, 9.5, roof, 0, 3.7, 0));
      for (var uu = 0; uu < nU; uu++) {
        var ux = (uu - (nU - 1) / 2) * 7.2;
        g.add(box(1.1, 2.2, 0.12, m(0x3a342c), ux - 1.4, 1.2, 4.3)); // door
        g.add(box(1.6, 1.4, 0.1, m(0x2a3840), ux + 1.2, 1.8, 4.3));  // window
        g.add(box(0.12, 2.4, 0.12, m(0x6b563c), ux - 3.4, 1.2, 4.5)); // post
      }
      g.add(box(uSpan + 1, 0.2, 2.2, roof, 0, 2.9, 5.2));            // walk cover
      var apronU = new T.Mesh(new T.PlaneGeometry(uSpan + 8, 12), m(0x5a564c));
      apronU.rotation.x = -Math.PI / 2;
      apronU.position.set(0, 0.04, 8);
      g.add(apronU);

    } else if (archetype === 'laundromat') {
      /* Coin-op laundry shed: low flat box, glass front, roof vents, short
       * pole sign. The former facility between Gallup & Glacier Creek. */
      g.add(box(14, 3.8, 9, m(0xc8c0b0), 0, 1.9, 0));
      g.add(box(14.8, 0.35, 9.8, m(0x4a4840), 0, 3.95, 0));
      g.add(box(12, 2.2, 0.15, m(0x2a3848), 0, 2.0, 4.55));         // glass front
      for (var lv = -1; lv <= 1; lv++) {
        g.add(box(0.55, 0.9, 0.55, m(0x6a6860), lv * 3.5, 4.5, -1)); // vents
      }
      g.add(box(0.18, 4.2, 0.18, m(0x5a5048), 8.5, 2.1, 5));         // sign pole
      g.add(box(2.4, 1.0, 0.12, m(0xd8d0c0), 8.5, 4.0, 5));
      var apronL = new T.Mesh(new T.PlaneGeometry(18, 10), m(0x5a564c));
      apronL.rotation.x = -Math.PI / 2;
      apronL.position.set(0, 0.04, 7);
      g.add(apronL);

    } else if (archetype === 'quikstop') {
      /* 1980s corner convenience (Noon Rd / 542): small box, flat canopy,
       * glass front, ice chest, gravel apron — wholesome quik-stop form. */
      g.add(box(12, 3.8, 9, m(0xe0d8c8), 0, 1.9, 0));
      g.add(box(13, 0.3, 10, m(0x4a4840), 0, 3.95, 0));
      g.add(box(10, 2.0, 0.15, m(0x2a3848), 0, 2.0, 4.55));
      /* flat canopy over a couple of spaces */
      g.add(box(10, 0.25, 5, m(0xc0b898), 0, 3.6, 6.5));
      for (var qs = -1; qs <= 1; qs += 2) {
        g.add(box(0.2, 3.5, 0.2, m(0x8a8070), qs * 4, 1.75, 6.5));
      }
      g.add(box(1.2, 1.4, 0.9, m(0x3a6a8a), 5.5, 0.8, 4.2));  // ice chest
      var apronQ = new T.Mesh(new T.PlaneGeometry(18, 12), m(0x5a564c));
      apronQ.rotation.x = -Math.PI / 2;
      apronQ.position.set(0, 0.04, 7);
      g.add(apronQ);

    } else if (archetype === 'dispensary') {
      /* Modern cannabis retail box — Green Stop–class silhouette without
       * any brand: green-tinted glass front, simple parapet, parking apron. */
      g.add(box(14, 4.4, 11, m(0xd0d8c8), 0, 2.2, 0));
      g.add(box(14.8, 0.55, 11.8, m(0x3a4840), 0, 4.6, 0));
      /* green glass storefront */
      g.add(box(11, 2.8, 0.18, m(0x3a6a48), 0, 2.2, 5.6));
      g.add(box(2.0, 2.6, 0.2, m(0x2a3a28), 0, 1.5, 5.7));
      /* low planter strips */
      g.add(box(12, 0.4, 0.8, m(0x4a4030), 0, 0.25, 6.5));
      g.add(box(11, 0.35, 0.6, m(0x2a5a28), 0, 0.55, 6.5));
      var apronD = new T.Mesh(new T.PlaneGeometry(20, 14), m(0x5a564c));
      apronD.rotation.x = -Math.PI / 2;
      apronD.position.set(0, 0.04, 8);
      g.add(apronD);

    } else if (archetype === 'grange_hall') {
      /* Rural grange / community hall (Rome Grange #226 class): long gable
       * hall, front porch on posts, flagpole, gravel lot. No lodge marks.
       * Douglas: grange defunct a few years ago, but in 2026 the building
       * still exists, repurposed — same massing; later eras drop the active
       * grange name board and read as a reused hall. */
      var grRepurposed = era && era.year >= 2022;
      var grWall = m(grRepurposed ? 0xc8c0b0 : 0xd8cfc0);
      g.add(box(18, 5.2, 28, grWall, 0, 2.6, 0));
      g.add(box(20, 0.4, 30, m(0x4a4038), 0, 5.5, 0));
      var grRoof = new T.Mesh(new T.CylinderGeometry(0.01, 12.5, 3.8, 4),
                              m(0x4a4038));
      grRoof.rotation.y = Math.PI / 4;
      grRoof.position.y = 7.5;
      g.add(grRoof);
      /* front porch toward highway */
      g.add(box(12, 0.28, 3.5, m(0x4a4038), 0, 3.4, 15.5));
      for (var gp = -1; gp <= 1; gp += 2) {
        g.add(box(0.3, 3.3, 0.3, m(0x6b563c), gp * 4.5, 1.65, 16.8));
      }
      g.add(box(2.2, 2.8, 0.2, m(0x3a2a1c), 0, 1.5, 14.1));
      /* side windows */
      for (var gw = -2; gw <= 2; gw++) {
        g.add(box(0.12, 1.8, 2.0, m(0x2a3848), 9.1, 2.6, gw * 4.5));
        g.add(box(0.12, 1.8, 2.0, m(0x2a3848), -9.1, 2.6, gw * 4.5));
      }
      /* active-era flagpole; repurposed eras keep the pole, no bright flag */
      g.add(box(0.16, 7.5, 0.16, m(0x5a5048), 10, 3.75, 12));
      if (!grRepurposed) {
        g.add(box(1.1, 0.65, 0.05, m(0xc04040), 10.5, 7.1, 12));
      }
      /* small side lean-to / storage — the “still in use” tell when repurposed */
      if (grRepurposed) {
        g.add(box(6, 3.0, 5, m(0xb0a898), 12, 1.5, 4));
        g.add(box(6.5, 0.25, 5.5, m(0x4a4038), 12, 3.2, 4));
      }
      var apronGr = new T.Mesh(new T.PlaneGeometry(26, 16), m(0x6a6255));
      apronGr.rotation.x = -Math.PI / 2;
      apronGr.position.set(0, 0.04, 18);
      g.add(apronGr);

    } else if (archetype === 'hatchery') {
      /* Full WDFW-class salmon hatchery (Kendall Creek): long rearing sheds,
       * multiple outdoor raceway ponds, headtank, chain-link, gravel yards —
       * the prominent plant on Hatchery Road, not the tiny Glacier-fan pad. */
      var padH = new T.Mesh(new T.PlaneGeometry(70, 48), m(0x9a9488));
      padH.rotation.x = -Math.PI / 2;
      padH.position.set(8, 0.03, -4);
      g.add(padH);
      /* long rearing / incubation sheds */
      g.add(box(36, 5.5, 14, m(0xa8a098), -6, 2.75, -8));
      g.add(box(38, 0.4, 16, m(0x4a4840), -6, 5.7, -8));
      g.add(box(28, 4.8, 12, m(0x9a9488), 18, 2.4, -10));
      g.add(box(30, 0.35, 14, m(0x4a4840), 18, 5.0, -10));
      /* office / scale house by the road */
      g.add(box(10, 4.0, 8, m(0xc8c0b0), -18, 2.0, 8));
      g.add(box(11, 0.3, 9, m(0x4a4840), -18, 4.2, 8));
      g.add(box(6, 2.0, 0.15, m(0x2a3848), -18, 2.0, 12.1));
      /* outdoor raceway ponds — parallel concrete channels with water */
      for (var hr = 0; hr < 5; hr++) {
        var hx = -4 + hr * 7;
        g.add(box(5.5, 0.7, 28, m(0x9a9a94), hx, 0.4, 6));
        g.add(box(4.8, 0.1, 26, m(0x3a6a8a), hx, 0.85, 6));
        g.add(box(0.25, 0.9, 28, m(0x8a8a84), hx - 2.6, 0.6, 6));
        g.add(box(0.25, 0.9, 28, m(0x8a8a84), hx + 2.6, 0.6, 6));
      }
      /* headtank / circular tank */
      var htank = new T.Mesh(new T.CylinderGeometry(3.2, 3.2, 3.5, 12),
                             m(0x6a7068));
      htank.position.set(22, 1.8, 14);
      g.add(htank);
      /* water tower silhouette */
      g.add(box(0.35, 10, 0.35, m(0x5a5048), 28, 5, -4));
      g.add(box(4.5, 2.2, 4.5, m(0x7a8478), 28, 11, -4));
      /* chain-link */
      for (var hf = -1; hf <= 1; hf += 2) {
        g.add(box(0.1, 2.2, 0.1, m(0x505850), hf * 32, 1.1, 18));
        g.add(box(0.1, 2.2, 0.1, m(0x505850), hf * 32, 1.1, -18));
      }
      g.add(box(64, 0.06, 0.06, m(0x707870), 0, 2.1, 18));
      g.add(box(64, 0.06, 0.06, m(0x707870), 0, 2.1, -18));
      /* entrance gate posts */
      g.add(box(0.3, 2.4, 0.3, m(0x5a5048), -8, 1.2, 16));
      g.add(box(0.3, 2.4, 0.3, m(0x5a5048), 8, 1.2, 16));

    } else if (archetype === 'fisheries') {
      /* Small fish-station on a sandy/rocky creek-fan pad — not a full
       * hatchery. Low shed + outdoor raceway troughs + chain-link. */
      /* gravel / sand pad (alluvial median between the twin creeks) */
      var padF = new T.Mesh(new T.PlaneGeometry(36, 28), m(0xb0a080));
      padF.rotation.x = -Math.PI / 2;
      padF.position.set(0, 0.03, -2);
      g.add(padF);
      var rockF = new T.Mesh(new T.PlaneGeometry(22, 14), m(0x8a8478));
      rockF.rotation.x = -Math.PI / 2;
      rockF.position.set(6, 0.04, -8);
      g.add(rockF);
      /* low utility shed */
      g.add(box(10, 3.4, 7, m(0x9a9080), -8, 1.7, 2));
      g.add(box(10.8, 0.3, 7.8, m(0x4a4840), -8, 3.5, 2));
      g.add(box(2.0, 2.4, 0.15, m(0x3a342c), -8, 1.3, 5.6));
      /* outdoor raceway troughs (2) — long shallow concrete channels */
      for (var rt = 0; rt < 2; rt++) {
        var rx = 4 + rt * 5.5;
        g.add(box(4.2, 0.55, 16, m(0x9a9a94), rx, 0.35, -4));       // trough body
        g.add(box(3.6, 0.08, 15, m(0x3a6a8a), rx, 0.72, -4));       // water surface
        g.add(box(0.2, 0.7, 16, m(0x8a8a84), rx - 2.0, 0.55, -4));  // side wall
        g.add(box(0.2, 0.7, 16, m(0x8a8a84), rx + 2.0, 0.55, -4));
      }
      /* chain-link silhouette */
      for (var fp = -1; fp <= 1; fp += 2) {
        g.add(box(0.1, 1.8, 0.1, m(0x505850), fp * 16, 0.9, 8));
        g.add(box(0.1, 1.8, 0.1, m(0x505850), fp * 16, 0.9, -10));
      }
      g.add(box(32, 0.06, 0.06, m(0x707870), 0, 1.7, 8));
      g.add(box(32, 0.06, 0.06, m(0x707870), 0, 1.7, -10));
      /* small water tank */
      var tank = new T.Mesh(new T.CylinderGeometry(1.4, 1.4, 2.2, 10), m(0x6a7068));
      tank.position.set(-10, 1.2, -6);
      g.add(tank);

    /* Several archetypes added recently were falling through to the generic
     * box, which made a casino, a school and a car wash all read the same.
     * The silhouette IS the recognition at road speed, so each of these gets
     * the one shape that identifies it and nothing more. */
    } else if (archetype === 'school') {
      // long two-storey block, banks of tall windows, flat roof, flagpole
      g.add(box(34, 8.0, 12, wall, 0, 4.0, 0));
      g.add(box(34.8, 0.5, 12.8, roof, 0, 8.2, 0));
      for (var wq = 0; wq < 11; wq++) {
        for (var wr = 0; wr < 2; wr++) {
          g.add(box(1.9, 2.4, 0.2, m(0x2a3840),
                    -15 + wq * 3.0, 2.4 + wr * 3.4, 6.1));
        }
      }
      var pole = new T.Mesh(new T.CylinderGeometry(0.10, 0.12, 9, 6),
                            m(0xd8d4cc));
      pole.position.set(-19, 4.5, 9);
      g.add(pole);

    } else if (archetype === 'large_house') {
      /* A private residence, modelled as the roofline a driver sees and
       * nothing more -- no name, no sign, no identifying detail. The era
       * interest is the SCREENING: conspicuous when new, then progressively
       * hidden as the planting took. */
      var screened = era.year >= 2016;
      g.add(box(22, 7.5, 15, m(0xd8cfbc), 0, 3.75, 0));
      var hip = new T.Mesh(new T.CylinderGeometry(0.01, 15.5, 4.6, 4),
                           m(0x4a4038));
      hip.rotation.y = Math.PI / 4;
      hip.position.y = 9.8;
      g.add(hip);
      g.add(box(9, 5.5, 9, m(0xd8cfbc), 12, 2.75, 3));    // wing
      var hip2 = new T.Mesh(new T.CylinderGeometry(0.01, 7.4, 3.0, 4),
                            m(0x4a4038));
      hip2.rotation.y = Math.PI / 4;
      hip2.position.set(12, 7.0, 3);
      g.add(hip2);

      // the screen. Once it is grown you catch a roofline through it at best.
      var rows = screened ? 3 : 1;
      for (var sr = 0; sr < rows; sr++) {
        for (var sc = 0; sc < 11; sc++) {
          var th = screened ? (9 + ((sc * 7 + sr * 3) % 5)) : 3.0;
          var trunk = new T.Mesh(
            new T.CylinderGeometry(0.20, 0.30, th * 0.35, 5), m(0x4a3a2c));
          trunk.position.set(-26 + sc * 5.2, th * 0.17, 15 + sr * 4.5);
          g.add(trunk);
          var crown = new T.Mesh(new T.ConeGeometry(th * 0.30, th * 0.8, 6),
                                 m(0x24401f));
          crown.position.set(-26 + sc * 5.2, th * 0.55, 15 + sr * 4.5);
          g.add(crown);
        }
      }

    } else if (archetype === 'speedway') {
      /* DEMING SPEEDWAY class — 1/6-mile banked clay oval.
       *
       * Reads from the highway by floodlight masts first, then the clay bowl
       * and open steel bleachers. Pit sheds and a low catch fence complete the
       * silhouette; the oval must stay WELL off the carriageway (setback half
       * 50 m). Clay Cup / mini-sprint country, not a paved super-speedway. */
      var clay = m(0x7a5c3a);
      var clayDark = m(0x5c442c);
      var grassInf = m(0x4a6a34);
      var steelGry = m(0x8a8f92);
      var seatGry = m(0x9a9a92);
      var padAsh = m(0x5a5852);
      /* outer apron / parking dirt */
      var apron = new T.Mesh(new T.CircleGeometry(58, 28), padAsh);
      apron.rotation.x = -Math.PI / 2;
      apron.position.y = 0.03;
      g.add(apron);
      /* banked clay racing surface (ring) + darker outer lip */
      var bowl = new T.Mesh(new T.RingGeometry(24, 42, 32), clay);
      bowl.rotation.x = -Math.PI / 2;
      bowl.position.y = 0.10;
      g.add(bowl);
      var lip = new T.Mesh(new T.RingGeometry(40, 44, 32), clayDark);
      lip.rotation.x = -Math.PI / 2;
      lip.position.y = 0.14;
      g.add(lip);
      /* slight bank cue: raised outer ring chunks */
      for (var bk = 0; bk < 16; bk++) {
        var ba = (bk / 16) * Math.PI * 2;
        g.add(box(5.5, 0.55, 2.2, clayDark,
                  Math.cos(ba) * 41, 0.45, Math.sin(ba) * 41));
      }
      var infield = new T.Mesh(new T.CircleGeometry(24, 28), grassInf);
      infield.rotation.x = -Math.PI / 2;
      infield.position.y = 0.06;
      g.add(infield);
      /* infield scoreboard / tower */
      g.add(box(1.2, 9.0, 1.2, steelGry, 0, 4.5, 0));
      g.add(box(6.5, 3.2, 0.5, m(0x1a1c20), 0, 9.2, 0));
      g.add(box(5.8, 2.4, 0.15, m(0x2a3040), 0, 9.2, 0.35));
      /* catch fence around the oval */
      for (var cf = 0; cf < 36; cf++) {
        var ca = (cf / 36) * Math.PI * 2;
        g.add(box(0.12, 2.4, 0.12, steelGry,
                  Math.cos(ca) * 44.5, 1.2, Math.sin(ca) * 44.5));
      }
      for (var cr = 0; cr < 3; cr++) {
        var fence = new T.Mesh(new T.TorusGeometry(44.5, 0.04, 4, 40), steelGry);
        fence.rotation.x = Math.PI / 2;
        fence.position.y = 0.6 + cr * 0.7;
        g.add(fence);
      }
      /* eight floodlight masts — the long-range tell */
      for (var fm = 0; fm < 8; fm++) {
        var a = fm * Math.PI / 4 + 0.2;
        var mx = Math.cos(a) * 50, mz = Math.sin(a) * 50;
        var mast = new T.Mesh(new T.CylinderGeometry(0.20, 0.32, 20, 6), steelGry);
        mast.position.set(mx, 10, mz);
        g.add(mast);
        g.add(box(4.0, 0.9, 0.55, m(0xe8e4d0), mx, 20.2, mz));
        g.add(box(3.2, 0.35, 0.35, m(0xc8c4b0), mx, 19.5, mz));
      }
      /* open steel bleachers on the near (road) side */
      for (var sb = 0; sb < 7; sb++) {
        g.add(box(38, 0.35, 1.15, seatGry, 0, 0.55 + sb * 0.72,
                  -48 - sb * 1.15));
        g.add(box(38, 0.55, 0.12, steelGry, 0, 0.35 + sb * 0.72,
                  -47.5 - sb * 1.15));
      }
      /* bleacher end frames */
      for (var be = -1; be <= 1; be += 2) {
        g.add(box(0.35, 5.5, 8.5, steelGry, be * 19.5, 2.75, -52));
      }
      /* pit sheds along the far side */
      for (var ps = -2; ps <= 2; ps++) {
        g.add(box(8.5, 3.6, 6.5, m(0x6a7068), ps * 10, 1.8, 52));
        g.add(box(9.2, 0.3, 7.2, m(0x4a5058), ps * 10, 3.75, 52));
        g.add(box(6.5, 2.6, 0.2, m(0x2a3038), ps * 10, 1.4, 55.4));
      }
      /* entry gate posts + ticket booth toward the road */
      g.add(box(4.5, 3.2, 4.0, m(0xb8b0a0), -22, 1.6, -58));
      g.add(box(5.0, 0.25, 4.5, m(0x4a4038), -22, 3.35, -58));
      g.add(box(0.45, 4.5, 0.45, steelGry, -8, 2.25, -58));
      g.add(box(0.45, 4.5, 0.45, steelGry, 8, 2.25, -58));
      g.add(box(17, 0.35, 0.35, steelGry, 0, 4.4, -58));

    } else if (archetype === 'cattle_auction') {
      /* EVERSON AUCTION MARKET class — livestock sale pavilion + corrals.
       *
       * Long low sale barn, outdoor pipe pens, loading chute, gravel truck
       * apron. The pole sign and the pen grid are what read from the road;
       * no chain trade dress. */
      var barnWall = m(0x8a7a62);
      var barnRoof = m(0x4a4540);
      var pipe = m(0x7a8084);
      var gravel = m(0x6a6558);
      var penDirt = m(0x6b5a42);
      /* gravel truck / trailer apron */
      var lot = new T.Mesh(new T.PlaneGeometry(72, 48), gravel);
      lot.rotation.x = -Math.PI / 2;
      lot.position.set(0, 0.04, 4);
      g.add(lot);
      /* main sale pavilion — long gable barn */
      g.add(box(48, 7.2, 18, barnWall, 0, 3.6, -6));
      g.add(box(50, 0.45, 20, barnRoof, 0, 7.5, -6));
      /* monitor / raised roof ridge over the sale ring */
      g.add(box(22, 2.4, 10, barnWall, 0, 8.8, -6));
      g.add(box(24, 0.35, 12, barnRoof, 0, 10.2, -6));
      /* front porch canopy over the buyer entry */
      g.add(box(20, 0.3, 5.5, barnRoof, 0, 4.6, 5.5));
      for (var pp2 = -1; pp2 <= 1; pp2 += 2) {
        g.add(box(0.28, 4.4, 0.28, m(0x5a5040), pp2 * 8, 2.2, 7.5));
      }
      /* side lean-to / scale house */
      g.add(box(12, 4.5, 10, m(0x7a7060), -28, 2.25, -4));
      g.add(box(13, 0.3, 11, barnRoof, -28, 4.7, -4));
      g.add(box(10, 3.5, 8, m(0x7a7060), 28, 1.75, -2));
      g.add(box(11, 0.28, 9, barnRoof, 28, 3.65, -2));
      /* outdoor pipe corrals — grid of pens */
      for (var pr = 0; pr < 3; pr++) {
        for (var pc = 0; pc < 4; pc++) {
          var px = -18 + pc * 12;
          var pz = 12 + pr * 9;
          var pen = new T.Mesh(new T.PlaneGeometry(10, 7.5), penDirt);
          pen.rotation.x = -Math.PI / 2;
          pen.position.set(px, 0.06, pz);
          g.add(pen);
          /* pipe rails */
          for (var pe = 0; pe < 4; pe++) {
            var along = pe < 2;
            var sign = (pe % 2) ? 1 : -1;
            if (along) {
              g.add(box(10.2, 0.12, 0.12, pipe, px, 1.1, pz + sign * 3.75));
              g.add(box(10.2, 0.12, 0.12, pipe, px, 0.55, pz + sign * 3.75));
            } else {
              g.add(box(0.12, 0.12, 7.7, pipe, px + sign * 5.1, 1.1, pz));
              g.add(box(0.12, 0.12, 7.7, pipe, px + sign * 5.1, 0.55, pz));
            }
          }
          /* corner posts */
          for (var cpx = -1; cpx <= 1; cpx += 2) {
            for (var cpz = -1; cpz <= 1; cpz += 2) {
              g.add(box(0.16, 1.4, 0.16, pipe,
                        px + cpx * 5.1, 0.7, pz + cpz * 3.75));
            }
          }
        }
      }
      /* loading chute toward the apron */
      g.add(box(2.2, 1.6, 10, m(0x6a6050), 22, 0.8, 8));
      g.add(box(0.15, 1.5, 10, pipe, 21, 1.4, 8));
      g.add(box(0.15, 1.5, 10, pipe, 23, 1.4, 8));
      g.add(box(2.4, 0.2, 2.4, pipe, 22, 1.7, 13));
      /* stock-trailer silhouettes on the apron */
      for (var st = 0; st < 3; st++) {
        g.add(box(2.4, 2.6, 7.5, m(0x4a5560), -24 + st * 8, 1.3, 28));
        g.add(box(2.6, 0.35, 2.2, m(0x2a2c30), -24 + st * 8, 0.9, 23.5));
      }
      /* water tank */
      var tank = new T.Mesh(new T.CylinderGeometry(1.8, 1.8, 3.2, 10),
                            m(0x6a8088));
      tank.position.set(30, 1.6, 14);
      g.add(tank);

    } else if (archetype === 'rail_crossing') {
      /* Crossbucks always; flashing signals and gates only from the later
       * eras, which makes the crossing itself an era tell. */
      var modern = era.year >= 1972;
      var ballast = new T.Mesh(new T.PlaneGeometry(90, 5.0), m(0x6f6a60));
      ballast.rotation.x = -Math.PI / 2;
      ballast.rotation.z = 0.35;
      ballast.position.y = 0.06;
      g.add(ballast);
      for (var rl = -1; rl <= 1; rl += 2) {
        var rail = new T.Mesh(BOXGEO(90, 0.16, 0.14), m(0x574c42));
        rail.rotation.y = 0.35;
        rail.position.set(0, 0.16, rl * 0.72);
        g.add(rail);
      }
      for (var sd = -1; sd <= 1; sd += 2) {
        var mast2 = new T.Mesh(new T.CylinderGeometry(0.11, 0.13, 3.6, 6),
                               m(0xe8e4d8));
        mast2.position.set(sd * 7.5, 1.8, 0);
        g.add(mast2);
        // the crossbuck X
        for (var xb = -1; xb <= 1; xb += 2) {
          var arm = box(1.5, 0.22, 0.08, m(0xf0ece0), sd * 7.5, 3.5, 0.1);
          arm.rotation.z = xb * 0.72;
          g.add(arm);
        }
        if (modern) {
          for (var lt = -1; lt <= 1; lt += 2) {
            g.add(box(0.34, 0.34, 0.12, m(0xd0201a),
                      sd * 7.5 + lt * 0.5, 2.9, 0.16));
          }
          var gate = box(6.5, 0.16, 0.16, m(0xf0ece0), sd * 7.5 - sd * 3.2,
                         2.0, 0.3);
          g.add(gate);
        }
      }

    } else if (archetype === 'winery') {
      /* Mount Baker Vineyards class — tasting room + long ordered vine rows.
       * The ROWS are the highway tell: regular planting reads before the
       * building does. Set well off the carriageway between Deming rail and
       * the Nugent's bend. */
      var gravelW = new T.Mesh(new T.PlaneGeometry(36, 22), m(0x6a6558));
      gravelW.rotation.x = -Math.PI / 2;
      gravelW.position.set(0, 0.04, 8);
      g.add(gravelW);
      g.add(box(22, 5.2, 14, m(0xc8bca8), 0, 2.6, 0));
      g.add(box(23.5, 0.45, 15.5, m(0x5a4030), 0, 5.4, 0));
      /* shallow gable */
      var wHip = new T.Mesh(new T.CylinderGeometry(0.01, 14, 3.2, 4),
                            m(0x5a4030));
      wHip.rotation.y = Math.PI / 4;
      wHip.position.y = 7.0;
      g.add(wHip);
      g.add(box(10, 2.4, 0.2, m(0x2a3840), 0, 2.5, 7.2));
      g.add(box(6, 0.3, 4, m(0x5a4030), 0, 3.4, 9));
      for (var wp = -1; wp <= 1; wp += 2) {
        g.add(box(0.2, 3.2, 0.2, m(0x6b563c), wp * 2.5, 1.6, 10));
      }
      /* ordered vine rows — denser and longer so they read at highway speed */
      for (var rw = 0; rw < 18; rw++) {
        var row = new T.Mesh(BOXGEO(0.45, 1.6, 58), m(0x3a5a2c));
        row.position.set(-30 + rw * 3.5, 0.95, -34);
        g.add(row);
        for (var pst = -2; pst <= 2; pst++) {
          g.add(box(0.12, 2.0, 0.12, m(0x6b563c),
                    -30 + rw * 3.5, 1.0, -34 + pst * 12));
        }
        /* cross-wires cue */
        g.add(box(0.06, 0.06, 56, m(0x8a8070),
                  -30 + rw * 3.5, 1.55, -34));
      }
      /* short roadside board (name comes from place entry when set) */
      g.add(box(0.25, 3.2, 0.25, m(0x6b563c), 14, 1.6, 14));

    } else if (archetype === 'credit_union') {
      /* Low thrift / credit-union office + drive-thru canopy (ICU Nugent's). */
      g.add(box(18, 4.4, 12, m(0xd0cdc4), 0, 2.2, 0));
      g.add(box(19, 0.35, 13, m(0x5a6068), 0, 4.5, 0));
      g.add(box(10, 2.4, 0.18, m(0x3a5068), 0, 2.4, 6.15));
      /* drive-thru canopy island */
      g.add(box(14, 0.3, 6, m(0x5a6068), 12, 3.6, 2));
      for (var cp = -1; cp <= 1; cp += 2) {
        g.add(box(0.28, 3.5, 0.28, m(0x8a8f92), 12 + cp * 5, 1.75, 2));
      }
      g.add(box(1.4, 1.8, 0.35, m(0xd8d4c8), 12, 1.4, 5.5));
      var cuLot = new T.Mesh(new T.PlaneGeometry(28, 18), m(0x4a4844));
      cuLot.rotation.x = -Math.PI / 2;
      cuLot.position.set(6, 0.04, 8);
      g.add(cuLot);

    } else if (archetype === 'hv_crossing' || archetype === 'hv_monopole') {
      /* ======================================================================
       * THE LATTICE GIANTS — steel transmission towers
       * ======================================================================
       *
       * Douglas: "we haven't really addressed the very high voltage all-metal
       * triangle-truss high lines which look like humanoid robot things that
       * are transmission line carriers. There's a bunch of that coming south
       * out of fraser valley in BC into the U.S. ... they come across Guide
       * Meridian near Smith, and something of the same corridor reaches Dewey
       * road near SR-542 just east of the east end of bellingham ... and the
       * same metal super high voltage corridor near Wickersham."
       *
       * Every one of those is confirmed by the OSM power extract measured
       * against the surveyed centrelines, and the corridor is one corridor:
       *
       *   SR-542   ALL FIVE lines cross in a single bundle at MP 3.13-3.20 —
       *            just east of Bellingham, which is Dewey Road exactly
       *   SR-9     MP 66.43 (500 kV), 65.66 (500 kV), 64.69 (230 kV double)
       *            — the Wickersham crossings
       *   Operator on every one of them: BONNEVILLE POWER ADMINISTRATION
       *
       * WHY THEY LOOK LIKE PEOPLE, which is the thing to actually get right.
       * A wood pole is a stick with an arm. A lattice suspension tower is a
       * FIGURE: four splayed legs like planted feet, a waisted body that
       * tapers in and back out, arms held straight out at shoulder height,
       * and a head above the shoulders carrying the earth wire. That
       * silhouette is why everyone reads them as marching giants, and it is
       * entirely a matter of proportion — get the waist and the shoulder line
       * right and it reads instantly at any distance.
       *
       * `hv_monopole` is the same family drawn honestly for the one place it
       * belongs: the Fraser crossing at the George Massey Tunnel, where BC
       * Hydro's line is NOT a lattice giant. See the note there.
       */
      var mono = (archetype === 'hv_monopole');
      var steel = m(0x8a9096), steelD = m(0x6e757b), ins = m(0xb8bcc0);
      var HT = mono ? 38 : 46;              /* metres — real BPA 500 kV class */
      var baseHalf = mono ? 1.0 : 7.2;      /* leg splay at the ground */
      var waistHalf = mono ? 0.9 : 2.4;     /* the narrow waist */
      var shoulderY = HT * 0.70;

      /** one lattice leg/chord as a thin box leaning from a to b */
      function chord(x0, y0, z0, x1, y1, z1, w) {
        var dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
        var L = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (!(L > 0.05)) return;
        var b = box(w, L, w, steel, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        /* aim the box along the member */
        b.rotation.z = Math.atan2(dx, dy);
        b.rotation.x = -Math.atan2(dz, Math.sqrt(dx * dx + dy * dy));
        g.add(b);
      }

      if (mono) {
        /* A TAPERED STEEL TUBE. Nothing to brace, nothing to see through. */
        var pole = new T.Mesh(
          new T.CylinderGeometry(0.55, 1.15, HT, 12), steel);
        pole.position.y = HT / 2;
        g.add(pole);
        for (var mq = -1; mq <= 1; mq += 2) {
          g.add(box(6.6, 0.34, 0.34, steelD, mq * 3.3, HT * 0.86, 0));
          g.add(box(5.0, 0.30, 0.30, steelD, mq * 2.5, HT * 0.72, 0));
          for (var mi = 0; mi < 2; mi++) {
            var mx = mq * (2.0 + mi * 3.2);
            var mstr = new T.Mesh(
              new T.CylinderGeometry(0.10, 0.10, 2.4, 6), ins);
            mstr.position.set(mx, HT * 0.86 - 1.2, 0);
            g.add(mstr);
          }
        }
      } else {
        /* ---- THE FIGURE ------------------------------------------------
         * Four chords from splayed feet, in to the waist, back out to the
         * shoulders, then a short head. Cross-bracing between them in both
         * visible faces so it reads as see-through steel and not a slab. */
        var LEV = [
          { y: 0,             h: baseHalf },
          { y: HT * 0.16,     h: baseHalf * 0.62 },
          { y: HT * 0.34,     h: waistHalf * 1.35 },
          { y: HT * 0.52,     h: waistHalf },
          { y: shoulderY,     h: waistHalf * 1.10 },
          { y: HT * 0.86,     h: waistHalf * 0.80 },
          { y: HT,            h: 0.55 }
        ];
        var CORN = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (var lv = 0; lv < LEV.length - 1; lv++) {
          var A0 = LEV[lv], B0 = LEV[lv + 1];
          var mem = lv < 2 ? 0.42 : 0.30;
          for (var cn = 0; cn < 4; cn++) {
            var c0 = CORN[cn], c1 = CORN[(cn + 1) % 4];
            /* the chord itself */
            chord(c0[0] * A0.h, A0.y, c0[1] * A0.h,
                  c0[0] * B0.h, B0.y, c0[1] * B0.h, mem);
            /* horizontal belt */
            chord(c0[0] * B0.h, B0.y, c0[1] * B0.h,
                  c1[0] * B0.h, B0.y, c1[1] * B0.h, mem * 0.62);
            /* the X, which is what makes it lattice */
            chord(c0[0] * A0.h, A0.y, c0[1] * A0.h,
                  c1[0] * B0.h, B0.y, c1[1] * B0.h, mem * 0.5);
            chord(c1[0] * A0.h, A0.y, c1[1] * A0.h,
                  c0[0] * B0.h, B0.y, c0[1] * B0.h, mem * 0.5);
          }
        }
        /* ---- THE ARMS. Straight out both sides, and they are the read. --- */
        var ARM = [
          { y: shoulderY,       len: 11.5 },
          { y: HT * 0.845,      len: 9.0 }
        ];
        for (var aq = -1; aq <= 1; aq += 2) {
          for (var ai = 0; ai < ARM.length; ai++) {
            var AR = ARM[ai], tipX = aq * AR.len;
            /* top and bottom chords of the arm, meeting at the tip */
            chord(aq * waistHalf, AR.y + 0.9, 0, tipX, AR.y + 0.25, 0, 0.26);
            chord(aq * waistHalf, AR.y - 0.9, 0, tipX, AR.y + 0.25, 0, 0.26);
            /* the arm's own web */
            for (var wj = 1; wj <= 3; wj++) {
              var u2 = wj / 4, xw = aq * waistHalf + (tipX - aq * waistHalf) * u2;
              chord(xw, AR.y + 0.9 - u2 * 0.65, 0,
                    xw, AR.y - 0.9 + u2 * 1.15, 0, 0.16);
            }
            /* THE INSULATOR STRING, hanging from the tip — the detail that
             * makes it a transmission tower rather than a pylon-shaped mast */
            var str = new T.Mesh(new T.CylinderGeometry(0.13, 0.13, 4.2, 6), ins);
            str.position.set(tipX, AR.y + 0.25 - 2.1, 0);
            g.add(str);
            for (var bd = 0; bd < 5; bd++) {
              g.add(box(0.44, 0.09, 0.44, ins, tipX,
                        AR.y + 0.25 - 0.6 - bd * 0.85, 0));
            }
          }
        }
        /* the head: two short earth-wire peaks above the shoulders */
        for (var pk = -1; pk <= 1; pk += 2) {
          chord(pk * 0.55, HT, 0, pk * 1.9, HT + 3.4, 0, 0.2);
          chord(pk * 0.55, HT * 0.86, 0, pk * 1.9, HT + 3.4, 0, 0.18);
        }
        /* the concrete footings the feet stand on */
        for (var ft = 0; ft < 4; ft++) {
          g.add(box(1.9, 1.0, 1.9, m(0xa8a49a),
                    CORN[ft][0] * baseHalf, 0.5, CORN[ft][1] * baseHalf));
        }
        /* the cleared right-of-way this corridor cuts through the timber —
         * a transmission line is a STRIPE in the forest and that stripe is
         * visible from the road long before the tower is */
        var row = new T.Mesh(new T.PlaneGeometry(34, 150), m(0x6a7546));
        row.rotation.x = -Math.PI / 2;
        row.position.set(0, 0.06, 0);
        g.add(row);
      }

      /* ---- THE CONDUCTORS, CROSSING THE ROAD ---------------------------
       * A crossing tower is only a crossing if the wire goes somewhere. Two
       * spans leave each arm, sagging away in both directions along the
       * right-of-way, so the road passes UNDER the line. */
      var wireM = new T.MeshBasicMaterial({ color: 0x2b2f33 });
      var armSet = mono
        ? [{ y: HT * 0.86, len: 3.3 }, { y: HT * 0.72, len: 2.5 }]
        : [{ y: shoulderY + 0.25, len: 11.5 }, { y: HT * 0.845 + 0.25, len: 9.0 }];
      for (var cq = -1; cq <= 1; cq += 2) {
        for (var cs = 0; cs < armSet.length; cs++) {
          for (var dz2 = -1; dz2 <= 1; dz2 += 2) {
            var pts = [];
            var y0w = armSet[cs].y - (mono ? 1.8 : 5.0);
            for (var sg = 0; sg <= 6; sg++) {
              var u3 = sg / 6;
              pts.push(new T.Vector3(
                cq * armSet[cs].len,
                y0w - 4 * u3 * (1 - u3) * 7.5 - u3 * 3.0,
                dz2 * u3 * 120));
            }
            var wg = new T.BufferGeometry().setFromPoints(pts);
            g.add(new T.Line(wg, wireM));
          }
        }
      }

    } else if (archetype === 'hospital_drive') {
      /* THE UNITED GENERAL TURN — and the whole point is what it is NOT.
       *
       * Douglas: "the way sedro-woolley ended into united general is too
       * simplistically a city-ending like Vancouver BC ... the final approach
       * is sort of a simple turning off onto a driveway/parking lot so it's
       * not quite like the freeway offramp into stuff like harborview or VGH."
       *
       * He is describing the real place. United General is not downtown
       * anything: OSM puts Hospital Drive meeting SR-20 at 48.4946 /
       * −122.2750, which is WSDOT MP 63.36 — open country a mile and three
       * quarters west of Sedro-Woolley, on the straight stretch toward
       * Burlington. There is no block grid, no kerb line, no signalised
       * downtown. There is a two-lane highway, a break in the verge, a blue
       * H sign, and a driveway climbing gently to a flat lot.
       *
       * So this archetype is deliberately austere: an apron off the shoulder,
       * a divided entry drive, the hospital sign at the mouth, a low
       * ambulance-entrance canopy set well back, and parking. The building
       * mass is kept LOW and WIDE — a critical-access hospital is two storeys
       * and spread out, not a tower. Drawing a tower here is what made it
       * read like Vancouver. */
      var hdPave = m(0x4a4a4c), hdKerb = m(0xb9b6ae), hdGrass = m(0x5e6b40);
      var hdWall = m(0xd8d4c8), hdGlass = m(0x384a54), hdTrim = m(0x8d99a2);
      /* the apron where the driveway meets the highway */
      var apron = new T.Mesh(new T.PlaneGeometry(26, 14), hdPave);
      apron.rotation.x = -Math.PI / 2;
      apron.position.set(0, 0.05, 9);
      g.add(apron);
      /* the drive itself, running back from the road */
      var drive = new T.Mesh(new T.PlaneGeometry(11, 54), hdPave);
      drive.rotation.x = -Math.PI / 2;
      drive.position.set(0, 0.05, 40);
      g.add(drive);
      /* a planted island splitting in from out, which every hospital drive has */
      var island = new T.Mesh(new T.PlaneGeometry(1.6, 34), hdGrass);
      island.rotation.x = -Math.PI / 2;
      island.position.set(0, 0.09, 44);
      g.add(island);
      for (var hk = -1; hk <= 1; hk += 2) {
        g.add(box(0.3, 0.16, 50, hdKerb, hk * 5.6, 0.08, 40));
      }
      /* THE SIGN AT THE MOUTH. A hospital entrance is signed from the highway
       * or nobody finds it: a low monument board and the blue H. */
      g.add(box(0.35, 1.5, 0.35, m(0x6a6a6c), -7.4, 0.75, 12));
      g.add(box(3.2, 1.05, 0.22, hdWall, -7.4, 2.0, 12));
      g.add(box(2.9, 0.8, 0.05, m(0x2c4f86), -7.4, 2.0, 12.15));
      /* the standalone blue H a little further out, at driver eye line */
      g.add(box(0.14, 2.2, 0.14, m(0x6e6e70), -9.6, 1.1, 2));
      g.add(box(1.0, 1.0, 0.07, m(0x2c4f86), -9.6, 2.5, 2));
      /* the parking, which is most of what you actually see */
      var lot = new T.Mesh(new T.PlaneGeometry(58, 36), hdPave);
      lot.rotation.x = -Math.PI / 2;
      lot.position.set(16, 0.05, 74);
      g.add(lot);
      for (var hr = 0; hr < 7; hr++) {
        g.add(box(52, 0.02, 0.14, m(0xe6e2d4), 16, 0.08, 60 + hr * 4.6));
      }
      /* THE BUILDING: low, wide, two storeys, long horizontal glazing. A
       * critical-access hospital, not a medical tower. */
      g.add(box(46, 8.2, 20, hdWall, 6, 4.1, 100));
      g.add(box(46.4, 1.5, 20.4, hdGlass, 6, 3.2, 100));
      g.add(box(46.4, 1.5, 20.4, hdGlass, 6, 6.4, 100));
      g.add(box(47, 0.6, 21, hdTrim, 6, 8.5, 100));
      /* a single taller wing rather than a tower — plant + lift overrun */
      g.add(box(12, 4.0, 12, hdWall, -12, 10.2, 100));
      /* THE AMBULANCE ENTRANCE — a flat canopy on posts, set back off the
       * lot, which is where the run actually ends */
      g.add(box(13, 0.5, 9.5, hdTrim, -14, 4.3, 84));
      for (var hp = 0; hp < 4; hp++) {
        g.add(box(0.4, 4.1, 0.4, hdTrim,
                  -14 + (hp % 2 ? 5.6 : -5.6), 2.05,
                  84 + (hp < 2 ? -4.0 : 4.0)));
      }
      g.add(box(4.6, 0.9, 0.12, m(0xc02a22), -14, 5.2, 79.2));  /* EMERGENCY */
      /* firs behind, because this really is open country */
      for (var hf = 0; hf < 6; hf++) {
        var hth = 13 + (hf % 3) * 2.5;
        g.add(box(0.45, hth * 0.35, 0.45, m(0x4a3a2c), -34 + hf * 13,
                  hth * 0.17, 124));
        var hcone = new T.Mesh(new T.ConeGeometry(hth * 0.3, hth * 0.74, 6),
                               m(0x1e3a1c));
        hcone.position.set(-34 + hf * 13, hth * 0.55, 124);
        g.add(hcone);
      }

    } else if (archetype === 'coffee_drive') {
      /* Small drive-thru espresso hut — Nugent's class. Square kiosk, wrap
       * lane, short pole. Name board era-gates (DRIVE THRU COFFEE → ESPRESSO). */
      g.add(box(5.5, 3.4, 5.5, m(0xc8a060), 0, 1.7, 0));
      g.add(box(6.2, 0.35, 6.2, m(0x3a3028), 0, 3.55, 0));
      g.add(box(3.2, 1.4, 0.15, m(0x2a3840), 0, 1.8, 2.85));
      /* awning over the window */
      g.add(box(4.5, 0.15, 1.8, m(0x4a4038), 0, 2.9, 3.4));
      var cLane = new T.Mesh(new T.PlaneGeometry(4.5, 16), m(0x3f3e3c));
      cLane.rotation.x = -Math.PI / 2;
      cLane.position.set(-5.5, 0.05, 0);
      g.add(cLane);
      g.add(box(1.0, 1.6, 0.25, m(0xd8d4c8), -5.5, 1.3, 5));
      /* menu board on a post */
      g.add(box(0.18, 2.4, 0.18, m(0x6b563c), -5.5, 1.2, -4));
      g.add(box(1.4, 1.6, 0.12, m(0x1a1c20), -5.5, 2.2, -4));

    } else if (archetype === 'school_small') {
      // single storey, lower and longer than the high school, play area not
      // a football field -- and it outlives the high school it sits beside
      g.add(box(28, 4.2, 11, wall, 0, 2.1, 0));
      g.add(box(28.8, 0.4, 11.8, roof, 0, 4.3, 0));
      for (var ew = 0; ew < 9; ew++) {
        g.add(box(2.0, 1.8, 0.2, m(0x2a3840), -12 + ew * 3.0, 2.4, 5.6));
      }
      var play = new T.Mesh(new T.PlaneGeometry(26, 18), m(0x6a6255));
      play.rotation.x = -Math.PI / 2;
      play.position.set(0, 0.05, -14);
      g.add(play);

    } else if (archetype === 'fieldhouse') {
      // the late-70s dome. Nothing else in the valley has this shape, which
      // is exactly why it works as a landmark.
      var shell = new T.Mesh(
        new T.SphereGeometry(13, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        m(0xcfc9ba));
      shell.scale.set(1, 0.62, 1);
      shell.position.y = 0.2;
      g.add(shell);
      g.add(box(28, 1.4, 28, m(0xb4ae9e), 0, 0.7, 0));   // ring beam
      g.add(box(5, 3.0, 0.4, m(0x2a3840), 0, 1.5, 13.6)); // entry

    } else if (archetype === 'athletic_field') {
      /* The running track is the thing you actually see first -- an oval of
       * reddish surfacing is unmistakable from the road, and it frames the
       * green. Cinder in the early decades, the familiar rubberised surface
       * from the seventies on, which is a quiet era tell in its own right. */
      var rubberised = era.year >= 1974;
      var trackCol = rubberised ? 0x9c4a34 : 0x6f5a48;   // rubber vs cinder
      var oval = new T.Mesh(new T.RingGeometry(30, 40, 32), m(trackCol));
      oval.rotation.x = -Math.PI / 2;
      oval.scale.set(1, 1.35, 1);
      oval.position.y = 0.06;
      g.add(oval);
      // lane stripes
      for (var ln = 1; ln < 6; ln++) {
        var lane = new T.Mesh(new T.RingGeometry(30 + ln * 1.6,
                                                 30 + ln * 1.6 + 0.12, 32),
                              m(0xe8e4d8));
        lane.rotation.x = -Math.PI / 2;
        lane.scale.set(1, 1.35, 1);
        lane.position.y = 0.075;
        g.add(lane);
      }

      var turf = new T.Mesh(new T.PlaneGeometry(50, 92), m(0x2f5a2a));
      turf.rotation.x = -Math.PI / 2;
      turf.position.y = 0.08;
      g.add(turf);
      // yard lines
      for (var yl = -4; yl <= 4; yl++) {
        var line = new T.Mesh(new T.PlaneGeometry(46, 0.4), m(0xe8e8e0));
        line.rotation.x = -Math.PI / 2;
        line.position.set(0, 0.10, yl * 9);
        g.add(line);
      }
      // goalposts at each end
      for (var gp = -1; gp <= 1; gp += 2) {
        var post = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 6, 6),
                              m(0xe0c020));
        post.position.set(0, 3, gp * 44);
        g.add(post);
        g.add(box(6.6, 0.2, 0.2, m(0xe0c020), 0, 6, gp * 44));
      }

      /* The main bleacher stands on the EAST side, outside the track. Raked
       * seating on a frame, which from the highway is a very distinctive
       * stepped mass -- taller and more angular than anything else on the
       * campus. */
      for (var bl = 0; bl < 8; bl++) {
        g.add(box(1.05, 0.34, 34, m(0x9a9a92),
                  46 + bl * 1.05, 0.75 + bl * 0.62, 0));
        // the frame beneath
        if (bl % 2 === 0) {
          g.add(box(0.14, 0.75 + bl * 0.62, 0.14, m(0x6f7472),
                    46 + bl * 1.05, (0.75 + bl * 0.62) * 0.5, -15));
          g.add(box(0.14, 0.75 + bl * 0.62, 0.14, m(0x6f7472),
                    46 + bl * 1.05, (0.75 + bl * 0.62) * 0.5, 15));
        }
      }
      // a smaller stand opposite
      for (var bw = 0; bw < 4; bw++) {
        g.add(box(1.0, 0.32, 22, m(0x9a9a92),
                  -46 - bw * 1.0, 0.6 + bw * 0.5, 0));
      }

    } else if (archetype === 'village_row') {
      /* A short run of small-town frontage. The point is CONTINUITY: a driver
       * should feel the buildings close in and then release again, which is
       * the difference between a village and a scattering. Early eras are
       * wooden, uneven and set on gravel; later ones gain metal roofs, a
       * paved apron and a couple of infill units. */
      var early = era.year < 1975;
      var units = early ? 3 : 5;
      var apron = new T.Mesh(new T.PlaneGeometry(units * 9 + 8, 16),
                             m(early ? 0x6a6255 : 0x424140));
      apron.rotation.x = -Math.PI / 2;
      apron.position.set(0, 0.05, 7);
      g.add(apron);
      for (var u = 0; u < units; u++) {
        var uw = 7.0 + ((u * 5) % 3);
        var uh = early ? 4.2 : 4.8;
        var tone = [0xd6cfbe, 0xc9bda6, 0xd0c8b4, 0xbfb6a2, 0xcfc4ae][u % 5];
        var x = (u - (units - 1) / 2) * 9;
        g.add(box(uw, uh, 9, m(tone), x, uh / 2, 0));
        if (early) {
          // false front, taller than the roof behind it
          g.add(box(uw + 0.4, uh * 0.32, 0.3, m(tone), x, uh * 1.12, 4.6));
          g.add(box(uw + 0.6, 0.3, 9.4, m(0x4a4038), x, uh + 0.15, 0));
        } else {
          g.add(box(uw + 0.6, 0.35, 9.6, m(0x5a6068), x, uh + 0.18, 0));
        }
        // shopfront glazing and a small awning
        g.add(box(uw * 0.7, 1.9, 0.15, m(0x2a3840), x, 1.9, 4.55));
        g.add(box(uw * 0.9, 0.15, 1.6, m(early ? 0x8a5a3a : 0x3a6a4a),
                  x, 3.1, 5.3));
      }

    } else if (archetype === 'homestead_cluster') {
      /* ZENDERVILLE-class logging / farm settlement: residential houses with
       * barns, sheds, gravel yards and firs — NOT a commercial village_row.
       * Read as "most of the houses belong to one family" without any name
       * board. Dense enough to close the corridor, loose enough to stay rural. */
      var earlyH = era.year < 1975;
      var gravel = new T.Mesh(new T.PlaneGeometry(52, 28), m(0x6a6255));
      gravel.rotation.x = -Math.PI / 2;
      gravel.position.set(0, 0.04, 2);
      g.add(gravel);
      /* house specs: [w, h, d, x, z, tone] */
      var houses = [
        [11, 5.2, 9, -16, -2, 0xd4cbb8],
        [9, 4.6, 8, -4, 1, 0xc9bda6],
        [12, 5.6, 10, 10, -3, 0xd0c8b4],
        [8, 4.2, 7, 22, 2, 0xbfb6a2]
      ];
      if (earlyH) houses = houses.slice(0, 3);
      for (var hu = 0; hu < houses.length; hu++) {
        var hs = houses[hu];
        g.add(box(hs[0], hs[1], hs[2], m(hs[5]), hs[3], hs[1] / 2, hs[4]));
        g.add(box(hs[0] + 0.8, 0.3, hs[2] + 0.8, m(0x4a4038),
                  hs[3], hs[1] + 0.15, hs[4]));
        /* porch */
        g.add(box(hs[0] * 0.55, 0.2, 2.4, m(0x4a4038),
                  hs[3], hs[1] * 0.72, hs[4] + hs[2] / 2 + 1.0));
        for (var hp2 = -1; hp2 <= 1; hp2 += 2) {
          g.add(box(0.18, hs[1] * 0.72, 0.18, m(0x6b563c),
                    hs[3] + hp2 * hs[0] * 0.22, hs[1] * 0.36,
                    hs[4] + hs[2] / 2 + 1.8));
        }
      }
      /* barns / shops — the logging-homestead tell */
      g.add(box(14, 7.5, 10, m(0x8a6a48), -8, 3.75, -14));
      g.add(box(15, 0.4, 11, m(0x5a4030), -8, 7.7, -14));
      g.add(box(0.3, 6.5, 4.5, m(0x3a3028), -8, 3.25, -9)); /* barn door */
      g.add(box(10, 5.0, 8, m(0x7a6a55), 14, 2.5, -12));
      g.add(box(11, 0.3, 9, m(0x5a6068), 14, 5.15, -12));
      /* equipment shed + wood pile suggestion */
      g.add(box(6, 3.2, 5, m(0x9a9080), 24, 1.6, -6));
      g.add(box(4, 1.4, 2.2, m(0x6b4a2a), -20, 0.7, 6));
      /* fence line along the road */
      for (var fp = 0; fp < 9; fp++) {
        g.add(box(0.12, 1.3, 0.12, m(0x6b563c), -24 + fp * 6, 0.65, 12));
      }
      g.add(box(50, 0.08, 0.08, m(0x8a8070), 0, 1.15, 12));
      /* firs at the back of the parcels */
      for (var tf = 0; tf < 7; tf++) {
        var tth = 10 + (tf % 3) * 1.8;
        var tfx = -18 + tf * 6.5;
        g.add(box(0.4, tth * 0.35, 0.4, m(0x4a3a2c), tfx, tth * 0.17, -20));
        var tcr = new T.Mesh(new T.ConeGeometry(tth * 0.28, tth * 0.75, 6),
                             m(0x1e3a1c));
        tcr.position.set(tfx, tth * 0.55, -20);
        g.add(tcr);
      }

    } else if (archetype === 'border_plaza') {
      /* Land-border booths / canopy lanes — Point Roberts Tyee / Sumas class. */
      g.add(box(28, 0.25, 40, m(0x6a6558), 0, 0.12, 0));
      for (var bp = -2; bp <= 2; bp++) {
        g.add(box(3.2, 3.4, 4.5, m(0xc8c4b8), bp * 5.5, 1.7, 0));
        g.add(box(3.4, 0.25, 4.8, m(0x4a5058), bp * 5.5, 3.55, 0));
        g.add(box(1.4, 1.2, 0.15, m(0x2a3840), bp * 5.5, 2.0, 2.3));
      }
      g.add(box(32, 0.35, 8, m(0x5a6068), 0, 4.6, 0));
      for (var bp2 = -1; bp2 <= 1; bp2 += 2) {
        g.add(box(0.35, 4.6, 0.35, m(0x8a8f92), bp2 * 15, 2.3, 0));
      }

    } else if (archetype === 'midrise_apt') {
      /* 4–6 storey Vancouver/Richmond apartment mass. */
      g.add(box(18, 18, 14, m(0xb8b0a4), 0, 9, 0));
      g.add(box(19, 0.4, 15, m(0x5a6068), 0, 18.3, 0));
      for (var fl = 0; fl < 5; fl++) {
        for (var w2 = -1; w2 <= 1; w2 += 2) {
          g.add(box(4.5, 1.4, 0.15, m(0x6a90b0), w2 * 4, 3 + fl * 3.2, 7.1));
        }
      }
      g.add(box(22, 0.1, 10, m(0x5a5548), 0, 0.05, 10));

    } else if (archetype === 'dairy_farm') {
      /* Valley dairy silhouette for stage places (not city.js massing).
       * Free-stall shed + sealed silo pair + bunker — reads as farm, not shop. */
      g.add(box(36, 5.5, 16, m(0x8a8478), 0, 2.75, 0));
      g.add(box(38, 0.4, 18, m(0x5a6068), 0, 5.7, 0));
      g.add(box(12, 1.8, 16, m(0x8a8478), 0, 6.6, 0));
      for (var ds = -1; ds <= 1; ds += 2) {
        var silo = new T.Mesh(new T.CylinderGeometry(2.8, 2.8, 18, 10),
                              m(0x2a3a58));
        silo.position.set(22, 9, ds * 6);
        g.add(silo);
        g.add(box(1.0, 16, 1.0, m(0x6a7068), 19.5, 8, ds * 6));
      }
      g.add(box(18, 2.8, 10, m(0x6a6558), -22, 1.4, 8));
      var yardD = new T.Mesh(new T.PlaneGeometry(50, 28), m(0x5a5548));
      yardD.rotation.x = -Math.PI / 2;
      yardD.position.set(0, 0.04, 12);
      g.add(yardD);

    } else if (archetype === 'homestead_barn') {
      /* Single large logging/farm homestead: 1920-class house + storybook barn
       * + shop (Zender homestead / Empyrean at 6338 Mt Baker Hwy class). */
      var yardB = new T.Mesh(new T.PlaneGeometry(40, 32), m(0x6a6255));
      yardB.rotation.x = -Math.PI / 2;
      yardB.position.set(0, 0.04, 0);
      g.add(yardB);
      /* farmhouse */
      g.add(box(14, 6.0, 11, m(0xd4cbb8), -10, 3.0, 2));
      g.add(box(15.2, 0.35, 12.2, m(0x4a4038), -10, 6.2, 2));
      g.add(box(6, 3.8, 4, m(0xd4cbb8), -10, 1.9, 9));
      g.add(box(7, 0.25, 4.5, m(0x4a4038), -10, 3.9, 9));
      /* storybook barn */
      g.add(box(16, 9.0, 12, m(0x8a6a48), 12, 4.5, -6));
      g.add(box(17.5, 0.5, 13.5, m(0x5a4030), 12, 9.3, -6));
      g.add(box(0.4, 7.5, 5.5, m(0x3a3028), 12, 3.75, 0));
      /* 40x60 shop class */
      g.add(box(18, 5.5, 12, m(0x7a7a70), 8, 2.75, 12));
      g.add(box(19, 0.35, 13, m(0x5a6068), 8, 5.7, 12));
      g.add(box(5, 4.0, 0.3, m(0x3a4048), 8, 2.0, 18));
      for (var bf = 0; bf < 5; bf++) {
        var bth = 11 + bf * 1.2;
        g.add(box(0.45, bth * 0.35, 0.45, m(0x4a3a2c),
                  -18 + bf * 4, bth * 0.17, -16));
        var bcr = new T.Mesh(new T.ConeGeometry(bth * 0.28, bth * 0.75, 6),
                             m(0x1e3a1c));
        bcr.position.set(-18 + bf * 4, bth * 0.55, -16);
        g.add(bcr);
      }

    } else if (archetype === 'helper_farm') {
      /* 1980–84 ALLEN FARM — Hemmi Rd (Douglas testimony, layout-locked).
       *
       * Bob & Frankie Allen owned / lived as residents. Douglas's family
       * RENTED the farm and ran the DAIRY operation with Harry Rodenberger
       * (Bellingham Fire battalion chief). Layout from the road, pulling in:
       *   - gravel driveway up the middle
       *   - Frankie's vegetable garden beside the driveway (one side)
       *   - house opposite the garden across the drive (Allen residence)
       *   - dairy barn / milk-house / silo / equipment further in
       *
       * Modest 80s working farm — not industrial free-stall, not storybook.
       * No name board, no personal trade dress. */
      var hfYard = new T.Mesh(new T.PlaneGeometry(56, 40), m(0x6a6255));
      hfYard.rotation.x = -Math.PI / 2;
      hfYard.position.set(0, 0.04, 2);
      g.add(hfYard);
      /* grass strip either side of the drive */
      var hfGrass = new T.Mesh(new T.PlaneGeometry(52, 14), m(0x5a6a40));
      hfGrass.rotation.x = -Math.PI / 2;
      hfGrass.position.set(0, 0.05, 10);
      g.add(hfGrass);

      /* ---- DRIVEWAY (center) — pull in from the road (+Z) ---------------- */
      g.add(box(5.5, 0.09, 28, m(0x7a7568), 0, 0.07, 6));
      /* ruts / darker center */
      g.add(box(1.2, 0.06, 26, m(0x5a5548), -1.2, 0.08, 6));
      g.add(box(1.2, 0.06, 26, m(0x5a5548), 1.2, 0.08, 6));

      /* ---- FRANKIE'S VEGETABLE GARDEN — beside the driveway (LEFT / −X) -
       * Next to the drive as you pull in; bedded rows, not a field crop. */
      g.add(box(9, 0.12, 14, m(0x5a4a38), -9, 0.08, 9));
      /* raised beds / rows parallel to the drive */
      for (var vg = 0; vg < 5; vg++) {
        var vx = -12 + vg * 1.5;
        g.add(box(1.1, 0.28, 11, m(0x3a5a28), vx, 0.22, 9));
        /* low plant mounds along each bed */
        for (var vp = 0; vp < 6; vp++) {
          g.add(box(0.55, 0.22 + (vp % 2) * 0.08, 0.55, m(0x2a6a30),
                    vx, 0.42, 4 + vp * 1.8));
        }
      }
      /* garden fence / posts along the drive edge */
      for (var gf = 0; gf < 6; gf++) {
        g.add(box(0.1, 0.9, 0.1, m(0x6b563c), -5.2, 0.45, 3 + gf * 2.4));
      }
      g.add(box(0.06, 0.06, 14, m(0x8a8070), -5.2, 0.85, 9));
      /* cold-frame / low glass box near the road end of the garden */
      g.add(box(2.4, 0.7, 1.6, m(0xa0b0b8), -9, 0.45, 15));
      g.add(box(2.5, 0.08, 1.7, m(0x6a8088), -9, 0.85, 15));

      /* ---- HOUSE — opposite the garden across the driveway (+X) ---------
       * Allen residence: they lived here; dairy ops were the tenants' work. */
      g.add(box(12, 5.0, 10, m(0xc8b8a0), 12, 2.5, 6));
      g.add(box(13, 0.32, 11, m(0x5a4a38), 12, 5.15, 6));
      /* front porch facing the driveway */
      g.add(box(6, 0.2, 3.2, m(0xb0a090), 7.5, 0.55, 6));
      g.add(box(0.18, 2.5, 0.18, m(0x6b563c), 5.5, 1.4, 7.5));
      g.add(box(0.18, 2.5, 0.18, m(0x6b563c), 5.5, 1.4, 4.5));
      g.add(box(6.2, 0.18, 3.4, m(0x5a4a38), 7.5, 2.7, 6));
      /* door toward the drive */
      g.add(box(1.3, 2.2, 0.15, m(0x4a3830), 5.9, 1.3, 6));
      /* side lean / mudroom */
      g.add(box(5, 3.0, 4, m(0xb8a898), 16, 1.5, 10));
      g.add(box(5.5, 0.22, 4.5, m(0x5a4a38), 16, 3.1, 10));
      /* simple chimney */
      g.add(box(0.9, 2.4, 0.9, m(0x6a6060), 14, 6.4, 4));

      /* ---- DAIRY WORKS — further in (−Z), ops not residence --------------
       * Working barn, milk-house, silo, equipment — the rented dairy. */
      g.add(box(18, 9.5, 14, m(0x8a4030), -4, 4.75, -10));
      g.add(box(19.5, 0.4, 15.5, m(0x3a342c), -4, 9.8, -10));
      g.add(box(14, 0.3, 11, m(0x3a342c), -4, 11.2, -10));
      /* hay hood toward the yard */
      g.add(box(4.2, 3.2, 0.25, m(0x5a3020), -4, 7.5, -2.5));
      g.add(box(4.8, 0.25, 2.6, m(0x3a342c), -4, 9.3, -1.8));
      g.add(box(5.5, 5.0, 0.2, m(0x3a2a20), -4, 2.6, -2.6));
      /* milk-house lean */
      g.add(box(7, 3.6, 6, m(0xb0a898), 8, 1.8, -6));
      g.add(box(7.6, 0.25, 6.6, m(0x4a5058), 8, 3.7, -6));
      g.add(box(1.2, 2.0, 0.12, m(0x2a3840), 8, 1.5, -2.9));
      /* ONE stave silo */
      var hfSilo = new T.Mesh(new T.CylinderGeometry(2.4, 2.5, 14, 10),
                              m(0x8a8478));
      hfSilo.position.set(10, 7, -14);
      g.add(hfSilo);
      g.add(box(2.8, 0.35, 2.8, m(0x4a5048), 10, 14.2, -14));
      g.add(box(0.9, 12, 0.9, m(0x6a7060), 8.2, 6, -14));
      /* open equipment shed */
      g.add(box(0.35, 4.2, 0.35, m(0x5a5040), -14, 2.1, -2));
      g.add(box(0.35, 4.2, 0.35, m(0x5a5040), -6, 2.1, -2));
      g.add(box(0.35, 4.2, 0.35, m(0x5a5040), 2, 2.1, -2));
      g.add(box(18, 0.3, 10, m(0x4a4038), -6, 4.3, -2));
      /* fuel drum */
      g.add(box(1.4, 1.2, 2.4, m(0x6a5040), 4, 1.0, 0));
      g.add(box(0.2, 0.8, 0.2, m(0x4a4030), 3.5, 0.4, -0.8));
      g.add(box(0.2, 0.8, 0.2, m(0x4a4030), 4.5, 0.4, 0.8));

      /* board fence along the road frontage */
      for (var ff = 0; ff < 12; ff++) {
        g.add(box(0.12, 1.2, 0.12, m(0x6b563c), -24 + ff * 4.2, 0.6, 18));
      }
      g.add(box(50, 0.08, 0.08, m(0x8a8070), 0, 1.05, 18));
      g.add(box(50, 0.08, 0.08, m(0x8a8070), 0, 0.5, 18));
      /* gate gap at the driveway */
      g.add(box(0.15, 1.4, 0.15, m(0x5a5040), -3.2, 0.7, 17.5));
      g.add(box(0.15, 1.4, 0.15, m(0x5a5040), 3.2, 0.7, 17.5));
      /* firs at the back of the parcel */
      for (var hf = 0; hf < 4; hf++) {
        var hth = 10 + hf * 1.4;
        g.add(box(0.4, hth * 0.35, 0.4, m(0x4a3a2c),
                  -16 + hf * 8, hth * 0.17, -18));
        var hcr = new T.Mesh(new T.ConeGeometry(hth * 0.28, hth * 0.72, 6),
                             m(0x1e3a1c));
        hcr.position.set(-16 + hf * 8, hth * 0.55, -18);
        g.add(hcr);
      }

    } else if (archetype === 'storefront') {
      /* Deliberately institutional rather than commercial -- plain rectangle,
       * deep-set entry, minimal glazing. That is exactly how a state liquor
       * store looked, and getting that flatness right is the whole tell. */
      g.add(box(12, 4.4, 9, m(0xcfc9bc), 0, 2.2, 0));
      g.add(box(12.6, 0.35, 9.6, m(0x5a6068), 0, 4.5, 0));
      g.add(box(2.2, 2.6, 0.3, m(0x2a3038), 0, 1.3, 4.4));
      g.add(box(1.6, 0.8, 0.2, m(0xe8e4d8), 0, 3.5, 4.5));

    } else if (archetype === 'outbuildings') {
      // back-lot fabric: sheds and a shop unit or two, gravel between
      var yard = new T.Mesh(new T.PlaneGeometry(30, 22), m(0x6a6255));
      yard.rotation.x = -Math.PI / 2;
      yard.position.y = 0.05;
      g.add(yard);
      var spec = [[8, 3.4, 6, -8, -3], [5.5, 2.8, 5, 2, 4],
                  [6.5, 3.0, 5.5, 9, -4]];
      for (var ob = 0; ob < spec.length; ob++) {
        var sp2 = spec[ob];
        g.add(box(sp2[0], sp2[1], sp2[2], m(0xb8b0a0),
                  sp2[3], sp2[1] / 2, sp2[4]));
        g.add(box(sp2[0] + 0.5, 0.25, sp2[2] + 0.5, m(0x6a625a),
                  sp2[3], sp2[1] + 0.12, sp2[4]));
      }

    } else if (archetype === 'ballfield') {
      /* The BACKSTOP is the landmark, not the diamond. Tall chain-link on a
       * steel scaffold with the angled overhang above home plate -- a shape
       * nothing else on this stretch has, and legible from the road long
       * before the infield resolves. */
      var mesh = new T.MeshLambertMaterial({
        color: 0x3a4038, flatShading: true,
        transparent: true, opacity: 0.55, side: T.DoubleSide
      });
      var frame = m(0x8a8f92);

      // the flat screen behind home plate, plus two angled wings
      g.add(box(11, 7.0, 0.12, mesh, 0, 3.5, 0));
      for (var wg = -1; wg <= 1; wg += 2) {
        var wing = box(6.5, 6.0, 0.12, mesh, wg * 7.6, 3.0, 2.6);
        wing.rotation.y = -wg * 0.62;
        g.add(wing);
      }
      // the overhang canted back over the plate
      var over = box(11, 3.0, 0.12, mesh, 0, 8.0, 1.3);
      over.rotation.x = -0.62;
      g.add(over);

      // the scaffold, which is what actually reads as structure
      for (var pz = -2; pz <= 2; pz++) {
        g.add(box(0.16, 7.6, 0.16, frame, pz * 2.7, 3.8, 0.1));
      }
      g.add(box(11.4, 0.16, 0.16, frame, 0, 7.5, 0.1));
      g.add(box(11.4, 0.16, 0.16, frame, 0, 3.8, 0.1));

      // the infield: skinned dirt arc and the outfield grass
      var grass = new T.Mesh(new T.CircleGeometry(46, 20, 0, Math.PI * 0.55),
                             m(0x3f6a2c));
      grass.rotation.x = -Math.PI / 2;
      grass.rotation.z = -Math.PI * 0.275;
      grass.position.set(0, 0.05, -3);
      g.add(grass);
      var dirt = new T.Mesh(new T.CircleGeometry(17, 16, 0, Math.PI * 0.55),
                            m(0x8a6a48));
      dirt.rotation.x = -Math.PI / 2;
      dirt.rotation.z = -Math.PI * 0.275;
      dirt.position.set(0, 0.07, -3);
      g.add(dirt);
      // the mound
      var mound = new T.Mesh(new T.CylinderGeometry(2.4, 2.8, 0.25, 12),
                             m(0x8a6a48));
      mound.position.set(0, 0.15, -18);
      g.add(mound);

    } else if (archetype === 'signal') {
      /* A SIGNALISED INTERSECTION.
       *
       * Douglas: the SR-9 junction with SR-20 east of Sedro-Woolley "is a
       * proper traffic light stop, not the way you curved me to bend without
       * me realising I changed from SR-9 to SR-20."
       *
       * That is exactly the confusion: a route change with no signal and no
       * shield reads as a bend in the same road. A mast arm over the
       * carriageway with a three-aspect head is unmistakable, and it is what
       * is actually there. Era-gated: a pedestal signal on a pole before the
       * mid-1960s, a mast arm after. */
      var mast = m(0x5f6a63);
      var modernSig = era.decade >= 1965;
      if (modernSig) {
        g.add(box(0.30, 7.0, 0.30, mast, -7.5, 3.5, 0));
        g.add(box(10.0, 0.26, 0.26, mast, -2.6, 6.7, 0));
        for (var sg = 0; sg < 2; sg++) {
          var sx = -4.0 + sg * 5.2;
          g.add(box(0.44, 1.25, 0.36, m(0x30352f), sx, 6.05, 0));
          g.add(box(0.26, 0.26, 0.10, m(0xd8342a), sx, 6.45, 0.20));
          g.add(box(0.26, 0.26, 0.10, m(0xe0a828), sx, 6.05, 0.20));
          g.add(box(0.26, 0.26, 0.10, m(0x2fbd5a), sx, 5.65, 0.20));
        }
      } else {
        g.add(box(0.26, 4.6, 0.26, mast, -7.5, 2.3, 0));
        g.add(box(0.44, 1.25, 0.36, m(0x30352f), -7.5, 4.9, 0));
        g.add(box(0.26, 0.26, 0.10, m(0xd8342a), -7.5, 5.30, 0.20));
        g.add(box(0.26, 0.26, 0.10, m(0xe0a828), -7.5, 4.90, 0.20));
        g.add(box(0.26, 0.26, 0.10, m(0x2fbd5a), -7.5, 4.50, 0.20));
      }
      /* the stop bar across the carriageway */
      g.add(box(9.2, 0.02, 0.45, m(0xe8e4d8), 0, 0.03, 3.2));

    } else if (archetype === 'hanging_4way') {
      /* THE ANNOYING RURAL JUNCTION — Everson-Goshen × E. Smith class.
       *
       * Hanging span-wire signals over a 4-way STOP. All heads red (flashing
       * red / all-way). Stop signs on every corner with ALL WAY plaques.
       * Stop bars both axes. Deliberately busy: the kind of cross that makes
       * an ambulance hold, wait for the local pickup, then go. */
      var pole = m(0x5a6058);
      var wire = m(0x8a9088);
      var head = m(0x2a2e28);
      var redL = new T.MeshLambertMaterial({
        color: 0xd8342a, emissive: 0x801810, flatShading: true
      });
      var yelL = new T.MeshLambertMaterial({
        color: 0xe0a828, emissive: 0x604808, flatShading: true
      });
      var grnL = new T.MeshLambertMaterial({
        color: 0x1a5a28, emissive: 0x061208, flatShading: true
      });
      var stopR = m(0xc41f1a);
      var stopW = m(0xf0ece4);
      var apron = m(0x5a5a55);
      /* asphalt apron of the cross */
      g.add(box(28, 0.04, 28, apron, 0, 0.02, 0));
      /* four corner poles */
      var corners = [[-9, -9], [9, -9], [9, 9], [-9, 9]];
      for (var ci = 0; ci < 4; ci++) {
        var cx = corners[ci][0], cz = corners[ci][1];
        g.add(box(0.28, 7.4, 0.28, pole, cx, 3.7, cz));
        /* stop sign facing into the approach */
        var faceZ = cz < 0 ? 1 : -1;
        var faceX = cx < 0 ? 1 : -1;
        /* post toward road */
        var sx2 = cx * 0.72, sz2 = cz * 0.72;
        g.add(box(0.12, 2.6, 0.12, pole, sx2, 1.3, sz2));
        /* octagon-ish: square plate (readable at speed) */
        g.add(box(0.85, 0.85, 0.06, stopR, sx2 + faceX * 0.08, 2.55, sz2 + faceZ * 0.08));
        g.add(box(0.55, 0.18, 0.05, stopW, sx2 + faceX * 0.10, 2.55, sz2 + faceZ * 0.12));
        /* ALL WAY plaque */
        g.add(box(0.55, 0.22, 0.05, stopW, sx2 + faceX * 0.10, 2.05, sz2 + faceZ * 0.12));
        g.add(box(0.48, 0.06, 0.04, stopR, sx2 + faceX * 0.12, 2.05, sz2 + faceZ * 0.14));
      }
      /* span wires — square ring + diagonals (the hang) */
      g.add(box(18.2, 0.05, 0.05, wire, 0, 7.1, -9));
      g.add(box(18.2, 0.05, 0.05, wire, 0, 7.1, 9));
      g.add(box(0.05, 0.05, 18.2, wire, -9, 7.1, 0));
      g.add(box(0.05, 0.05, 18.2, wire, 9, 7.1, 0));
      g.add(box(25.5, 0.04, 0.04, wire, 0, 7.15, 0)); /* diagonal-ish via length */
      /* four hanging heads, one over each approach (N S E W) */
      var heads = [[0, -5.5], [0, 5.5], [-5.5, 0], [5.5, 0]];
      for (var hi = 0; hi < 4; hi++) {
        var hx = heads[hi][0], hz = heads[hi][1];
        var alongZ = Math.abs(hz) > Math.abs(hx);
        var ox = alongZ ? 0 : (hx > 0 ? 0.22 : -0.22);
        var oz = alongZ ? (hz > 0 ? 0.22 : -0.22) : 0;
        /* drop wire */
        g.add(box(0.04, 1.1, 0.04, wire, hx, 6.55, hz));
        /* 3-aspect head — red lit (all-way flash red energy) */
        g.add(box(0.42, 1.15, 0.36, head, hx, 5.85, hz));
        g.add(box(0.24, 0.24, 0.10, redL, hx + ox, 6.20, hz + oz));
        g.add(box(0.24, 0.24, 0.10, yelL, hx + ox, 5.85, hz + oz));
        g.add(box(0.24, 0.24, 0.10, grnL, hx + ox, 5.50, hz + oz));
      }
      /* stop bars — both axes */
      g.add(box(8.5, 0.03, 0.42, m(0xe8e4d8), 0, 0.04, 6.2));
      g.add(box(8.5, 0.03, 0.42, m(0xe8e4d8), 0, 0.04, -6.2));
      g.add(box(0.42, 0.03, 8.5, m(0xe8e4d8), 6.2, 0.04, 0));
      g.add(box(0.42, 0.03, 8.5, m(0xe8e4d8), -6.2, 0.04, 0));
      /* crosswalk ladders */
      for (var cw = -3; cw <= 3; cw++) {
        g.add(box(0.45, 0.02, 2.8, m(0xe8e4d8), cw * 1.1, 0.035, 7.8));
        g.add(box(0.45, 0.02, 2.8, m(0xe8e4d8), cw * 1.1, 0.035, -7.8));
      }

    } else if (archetype === 'burgerstand') {
      /* The fast-food stand at the SR-9 / SR-20 junction. Douglas named the
       * real operator; per the standing rule it is built as a FORM and a
       * COLOUR SCHEME only -- no name, no logo, no trade dress.
       *
       * The form is the recognisable one for that chain's era: a low white
       * box with a steep red mansard roof band running right round it, big
       * glazed frontage, and a freestanding pole sign out by the road. Anyone
       * who knows the junction will know the building; nothing on it says so. */
      /* THE FORM IS ERA-GATED TOO. Douglas: "subject obviously to the decade
       * choices in Era." The steep mansard band is the seventies-through-
       * nineties look; the modern rebuild is a flatter parapet with a lighter
       * scheme, and the roof band all but disappears. Same footprint, same
       * corner, visibly a different decade. */
      var modernStand = era.decade >= 2000;
      var white = m(modernStand ? 0xe6e6e0 : 0xf0ede4);
      var red = m(modernStand ? 0x8f2a30 : 0xb8262b);
      var glass2 = m(0x35434a);
      var bandRake = modernStand ? 0.16 : 0.42;
      var bandH = modernStand ? 0.8 : 1.5;
      g.add(box(11.0, 3.1, 8.0, white, 0, 1.55, 0));
      /* the mansard band -- the single most identifying feature, and it is a
       * shape rather than a mark */
      for (var mz = -1; mz <= 1; mz += 2) {
        var band = box(11.6, bandH, 0.5, red, 0, 3.35, mz * 4.0);
        band.rotation.x = mz * bandRake;
        g.add(band);
      }
      for (var mx2 = -1; mx2 <= 1; mx2 += 2) {
        var bandS = box(0.5, bandH, 8.6, red, mx2 * 5.5, 3.35, 0);
        bandS.rotation.z = -mx2 * bandRake;
        g.add(bandS);
      }
      g.add(box(11.9, 0.24, 8.9, m(0x8d8f88), 0, 4.05, 0));
      /* glazed frontage toward the road */
      g.add(box(9.0, 1.9, 0.12, glass2, 0, 1.6, 4.05));
      /* the pole sign, blank -- a shape by the road, carrying nothing */
      g.add(box(0.34, 6.2, 0.34, m(0x9a9a94), -7.5, 3.1, 3.0));
      g.add(box(2.4, 1.6, 0.24, red, -7.5, 6.4, 3.0));
      /* the drive-through lane and a few parked cars' worth of asphalt */
      g.add(box(20.0, 0.06, 16.0, m(0x4a4a48), 0, 0.03, -2.0));

    } else if (archetype === 'tunnel') {
      /* THE GEORGE MASSEY TUNNEL.
       *
       * Douglas: "I'm super eager to see you put the Massey tunnel IN the
       * game." It is also the most heavily documented object in the whole GROK
       * corpus -- seven images across GROK11 and GROK15 -- and until now there
       * was no tunnel geometry in the game at all.
       *
       * The real thing: an immersed-tube crossing under the south arm of the
       * Fraser between Delta and Richmond, opened 1959 as the Deas Island
       * Tunnel and renamed in 1967. Four lanes, two each way, with a
       * continuous concrete centre wall and REVERSIBLE lane control -- the
       * overhead red X and green arrow gantries are the thing everyone
       * remembers. Height limit about 4.15 m.
       *
       * Built as: portal headwall, then a run of ribs and a ceiling with
       * interior lighting, the centre wall, and the lane-control signals at
       * the mouth. The player drives THROUGH it, so the geometry is a
       * corridor rather than a facade. */
      var conc = m(0x9a9892);
      var concDark = m(0x6f6d68);
      var TUN_L = 120;              // drawn length of this section
      var TUN_HW = 9.0;             // half width, four lanes plus the wall
      var TUN_H = 5.2;

      /* the portal headwall -- the big blank concrete face with the hole */
      g.add(box(TUN_HW * 2 + 7, 9.0, 1.6, conc, 0, 4.5, -TUN_L / 2));
      g.add(box(TUN_HW * 2 + 7, 3.0, 2.4, concDark, 0, TUN_H + 2.4, -TUN_L / 2));

      /* the bore: walls, ceiling, and ribs down its length */
      for (var ws = -1; ws <= 1; ws += 2) {
        g.add(box(0.7, TUN_H, TUN_L, conc, ws * TUN_HW, TUN_H / 2, 0));
      }
      g.add(box(TUN_HW * 2, 0.7, TUN_L, concDark, 0, TUN_H, 0));
      for (var rb = 0; rb < 14; rb++) {
        var rz = -TUN_L / 2 + (rb + 0.5) * (TUN_L / 14);
        g.add(box(TUN_HW * 2, 0.34, 0.34, concDark, 0, TUN_H - 0.3, rz));
        /* the interior lighting strip -- what makes a tunnel read as a tunnel */
        g.add(box(1.4, 0.14, 0.5, m(0xf4efd0), -TUN_HW * 0.5, TUN_H - 0.55, rz));
        g.add(box(1.4, 0.14, 0.5, m(0xf4efd0), TUN_HW * 0.5, TUN_H - 0.55, rz));
      }

      /* the continuous concrete centre wall -- four lanes, two each way */
      g.add(box(0.55, 1.15, TUN_L, conc, 0, 0.58, 0));

      /* lane-control gantry at the mouth: red X over one bore, green over the
       * other. This is the counterflow system and it is the tunnel's face. */
      var lc = m(0x2a2c30);
      g.add(box(TUN_HW * 2, 0.5, 0.4, lc, 0, TUN_H + 0.9, -TUN_L / 2 + 3));
      g.add(box(0.9, 0.9, 0.14, m(0xd8342a), -TUN_HW * 0.5, TUN_H + 0.9, -TUN_L / 2 + 3.2));
      g.add(box(0.9, 0.9, 0.14, m(0x2fbd5a), TUN_HW * 0.5, TUN_H + 0.9, -TUN_L / 2 + 3.2));

      /* height-limit warning on the headwall */
      g.add(box(2.2, 1.0, 0.10, m(0xe8c22a), 0, TUN_H + 3.4, -TUN_L / 2 - 0.9));

    } else if (archetype === 'gantry') {
      /* OVERHEAD SIGN GANTRY. GROK09-05 is the Exit 164A gantry reading
       * JAMES / DEARBORN / MADISON / HOSPITAL -- the last thing a player sees
       * on the longest mission in the game, and it did not exist. GROK09-01 is
       * its opposite number at Exit 255 where the mountain highway meets I-5.
       *
       * A gantry is a truss bridge over the carriageway on two legs, with the
       * green panels hung beneath it. It spans the road, so unlike every other
       * piece of furniture it is CENTRED -- side 0 -- and it is the one thing
       * that is allowed over the roadway because that is where it belongs. */
      var gsteel = m(0x8f9598);
      var SPAN = 26.0, LEGH = 7.4;
      for (var gl = -1; gl <= 1; gl += 2) {
        g.add(box(0.42, LEGH, 0.42, gsteel, gl * SPAN / 2, LEGH / 2, 0));
        g.add(box(1.4, 0.30, 1.4, gsteel, gl * SPAN / 2, 0.15, 0));
      }
      /* the truss: top and bottom chords with diagonals between */
      g.add(box(SPAN, 0.26, 0.30, gsteel, 0, LEGH + 1.20, 0));
      g.add(box(SPAN, 0.26, 0.30, gsteel, 0, LEGH + 0.10, 0));
      for (var dg = 0; dg < 12; dg++) {
        var dx = -SPAN / 2 + (dg + 0.5) * (SPAN / 12);
        var diag = box(0.13, 1.5, 0.13, gsteel, dx, LEGH + 0.65, 0);
        diag.rotation.z = (dg % 2 ? 1 : -1) * 0.72;
        g.add(diag);
      }
      /* the green panels, hung under the truss */
      var panel = m(0x1d5c34);
      g.add(box(SPAN * 0.34, 2.6, 0.10, panel, -SPAN * 0.22, LEGH - 1.3, 0.14));
      g.add(box(SPAN * 0.30, 2.2, 0.10, panel, SPAN * 0.24, LEGH - 1.5, 0.14));
      /* legend, blocked in white so it reads as text at speed */
      var lm = m(0xf2f2ee);
      for (var lr = 0; lr < 3; lr++) {
        g.add(box(SPAN * 0.26, 0.16, 0.03, lm,
                  -SPAN * 0.22, LEGH - 0.6 - lr * 0.55, 0.20));
      }
      for (var lr2 = 0; lr2 < 2; lr2++) {
        g.add(box(SPAN * 0.22, 0.16, 0.03, lm,
                  SPAN * 0.24, LEGH - 0.9 - lr2 * 0.55, 0.20));
      }
      /* the exit tab, sitting proud above the panel -- the detail that makes a
       * guide sign an EXIT sign */
      g.add(box(SPAN * 0.13, 0.7, 0.10, panel,
                -SPAN * 0.30, LEGH + 0.35, 0.14));

    } else if (archetype === 'trailhead') {
      /* USFS trailhead pad — gravel lot, log posts, vault-toilet box, kiosk.
       * Hannegan / Church Mountain / Goat Mountain class. */
      var thLot = new T.Mesh(new T.PlaneGeometry(28, 22), m(0x6a6255));
      thLot.rotation.x = -Math.PI / 2;
      thLot.position.y = 0.05;
      g.add(thLot);
      /* vault toilet */
      g.add(box(2.8, 2.6, 2.8, m(0xb8b0a0), -8, 1.3, -6));
      g.add(box(3.1, 0.25, 3.1, m(0x4a4038), -8, 2.75, -6));
      /* info kiosk */
      g.add(box(0.2, 2.4, 0.2, m(0x5a4030), 6, 1.2, 4));
      g.add(box(0.2, 2.4, 0.2, m(0x5a4030), 9, 1.2, 4));
      g.add(box(3.4, 1.4, 0.15, m(0x3a3028), 7.5, 2.0, 4));
      g.add(box(2.8, 1.0, 0.05, m(0xe8e0c8), 7.5, 2.0, 4.12));
      /* log wheel stops */
      for (var tw = -1; tw <= 1; tw += 2) {
        var tLog = new T.Mesh(new T.CylinderGeometry(0.18, 0.18, 5, 6),
                              m(0x4a3728));
        tLog.rotation.z = Math.PI / 2;
        tLog.position.set(tw * 6, 0.18, 8);
        g.add(tLog);
      }
      /* firs */
      for (var tf = 0; tf < 5; tf++) {
        var tth = 11 + tf * 1.4;
        g.add(box(0.4, tth * 0.35, 0.4, m(0x4a3a2c), -12 + tf * 6, tth * 0.17, -10));
        var tcr = new T.Mesh(new T.ConeGeometry(tth * 0.28, tth * 0.75, 6),
                             m(0x1e3a1c));
        tcr.position.set(-12 + tf * 6, tth * 0.55, -10);
        g.add(tcr);
      }

    } else if (archetype === 'campground') {
      /* Hannegan Campground class — gravel loops, tent pads, picnic tables,
       * fire rings, a few firs. Reads as forest camp, not a motel. */
      var cgLot = new T.Mesh(new T.PlaneGeometry(50, 36), m(0x5a5548));
      cgLot.rotation.x = -Math.PI / 2;
      cgLot.position.y = 0.04;
      g.add(cgLot);
      for (var cs = 0; cs < 6; cs++) {
        var cx = -16 + (cs % 3) * 14;
        var cz = (cs < 3 ? -8 : 8);
        /* tent pad */
        g.add(box(4.5, 0.12, 4.5, m(0x6a6255), cx, 0.08, cz));
        /* picnic table */
        g.add(box(2.4, 0.12, 0.9, m(0x6b563c), cx, 0.75, cz + 2.5));
        g.add(box(0.12, 0.7, 0.12, m(0x5a4030), cx - 0.9, 0.35, cz + 2.5));
        g.add(box(0.12, 0.7, 0.12, m(0x5a4030), cx + 0.9, 0.35, cz + 2.5));
        /* fire ring */
        var ring = new T.Mesh(new T.TorusGeometry(0.55, 0.1, 6, 12), m(0x4a4a48));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(cx + 2.2, 0.12, cz);
        g.add(ring);
      }
      /* vault toilet + bear box */
      g.add(box(2.6, 2.5, 2.6, m(0xb0a898), 18, 1.25, -12));
      g.add(box(2.9, 0.22, 2.9, m(0x4a4038), 18, 2.6, -12));
      g.add(box(1.4, 1.0, 0.9, m(0x5a6068), 14, 0.55, -12));
      for (var cf = 0; cf < 8; cf++) {
        var cth = 12 + (cf % 4) * 1.6;
        g.add(box(0.45, cth * 0.35, 0.45, m(0x4a3a2c),
                  -22 + cf * 6, cth * 0.17, -16));
        var ccr = new T.Mesh(new T.ConeGeometry(cth * 0.3, cth * 0.78, 6),
                             m(0x1a3218));
        ccr.position.set(-22 + cf * 6, cth * 0.55, -16);
        g.add(ccr);
      }

    } else if (archetype === 'usfs_sign') {
      /* Routed USFS log sign — brown timber plank between log posts. */
      var logM2 = m(0x4a3728);
      for (var us = -1; us <= 1; us += 2) {
        var up = new T.Mesh(new T.CylinderGeometry(0.15, 0.17, 2.4, 8), logM2);
        up.position.set(us * 1.4, 1.2, 0);
        g.add(up);
      }
      g.add(box(3.2, 0.65, 0.14, logM2, 0, 1.85, 0));
      g.add(box(2.6, 0.14, 0.04, m(0xe8d9a0), 0, 2.0, 0.1));
      g.add(box(2.0, 0.12, 0.04, m(0xe8d9a0), 0, 1.78, 0.1));

    } else if (archetype === 'alpine_meadow') {
      /* High-country opening: short alpine grass, rock scatter, a few krummholz
       * firs — Church Mountain / Hannegan meadows class. */
      var mdw = new T.Mesh(new T.PlaneGeometry(70, 50), m(0x6a7a45));
      mdw.rotation.x = -Math.PI / 2;
      mdw.position.y = 0.04;
      g.add(mdw);
      for (var rk = 0; rk < 12; rk++) {
        var rw2 = 0.8 + (rk % 4) * 0.35;
        g.add(box(rw2, rw2 * 0.55, rw2 * 0.8, m(0x7a766c),
                  -25 + rk * 4.5, rw2 * 0.28, -8 + (rk % 3) * 6));
      }
      for (var kf = 0; kf < 6; kf++) {
        var kth = 4 + (kf % 3) * 1.2;
        g.add(box(0.25, kth * 0.4, 0.25, m(0x4a3a2c),
                  -18 + kf * 7, kth * 0.2, 12));
        var kcr = new T.Mesh(new T.ConeGeometry(kth * 0.35, kth * 0.7, 5),
                             m(0x2a401f));
        kcr.position.set(-18 + kf * 7, kth * 0.55, 12);
        g.add(kcr);
      }

    } else if (archetype === 'high_forest') {
      /* Dense montane fir corridor — walls of trees off a forest road. */
      for (var hf = 0; hf < 16; hf++) {
        var hth = 14 + (hf % 5) * 2.2;
        var hx2 = -28 + (hf % 8) * 7.5;
        var hz2 = (hf < 8 ? -14 : 14);
        g.add(box(0.5, hth * 0.38, 0.5, m(0x4a3a2c), hx2, hth * 0.19, hz2));
        var hcr = new T.Mesh(new T.ConeGeometry(hth * 0.32, hth * 0.72, 6),
                             m(0x1a3018));
        hcr.position.set(hx2, hth * 0.55, hz2);
        g.add(hcr);
      }
      var hRoad = new T.Mesh(new T.PlaneGeometry(12, 40), m(0x5a5040));
      hRoad.rotation.x = -Math.PI / 2;
      hRoad.position.y = 0.03;
      g.add(hRoad);

    /* ======================================================================
     * FOREST ROAD 32 — what is actually up there
     * ======================================================================
     *
     * Douglas asked what "super primitive facilities" would exist along
     * Hannegan Pass Road, and the honest answer from the Forest Service and
     * WTA record is: almost nothing, and the almost-nothing is the point.
     * There is no power, no water, no building with a door on it, and no
     * pavement. Five miles of single-lane gravel up the Ruth Creek valley
     * with a wilderness boundary at the top.
     *
     * What the record DOES put up there, and every one of these is drawn:
     *
     *   Shuksan Picnic Area + outhouse at the SR-542 junction   (FS)
     *   a routed brown log sign at every junction                (FS)
     *   the FR-34 / Nooksack Cirque fork at ~1.4 mi              (FS)
     *   Goat Mountain trailhead at ~2.4 mi                       (FS)
     *   AVALANCHE TERRAIN above Goat Mountain                    (FS, verbatim)
     *   the Ruth Creek washout and its 2024 bypass near road end (FS project)
     *   a vault toilet, a THREE-SIDED SHELTER, and parking for
     *     thirty vehicles with room for stock trailers           (FS)
     *   no potable water                                         (FS)
     *   a winter with no plough on it                            (FS)
     *
     * Everything below is built from that list. Nothing is invented that a
     * ranger district document does not put there, and where something is
     * inferred rather than recorded the local_knowledge entry says so.
     */
    } else if (archetype === 'fs_picnic') {
      /* Shuksan Picnic Area — the last built thing before the gravel starts.
       * Gravel apron, a pit toilet, two or three tables under the firs, and
       * the fee board. This is the base of the road, at SR-542. */
      var pkPad = new T.Mesh(new T.PlaneGeometry(30, 18), m(0x6a6255));
      pkPad.rotation.x = -Math.PI / 2;
      pkPad.position.y = 0.05;
      g.add(pkPad);
      /* the outhouse: a box, a lid, and a vent stack. That is the whole
       * building programme of a national forest picnic area. */
      g.add(box(1.9, 2.3, 2.0, m(0xa8a094), -10, 1.15, -5));
      g.add(box(2.2, 0.2, 2.3, m(0x46403a), -10, 2.4, -5));
      g.add(box(0.16, 1.5, 0.16, m(0x3a3630), -9.2, 3.2, -5.7));
      g.add(box(0.7, 1.4, 0.06, m(0x3a3028), -10, 1.15, -3.95));
      for (var pt = 0; pt < 3; pt++) {
        var px = -3 + pt * 6;
        g.add(box(2.2, 0.10, 0.85, m(0x6b563c), px, 0.72, 4));
        g.add(box(2.4, 0.09, 0.32, m(0x6b563c), px, 0.44, 4.72));
        g.add(box(2.4, 0.09, 0.32, m(0x6b563c), px, 0.44, 3.28));
        g.add(box(0.10, 0.68, 0.10, m(0x5a4030), px - 0.85, 0.34, 4));
        g.add(box(0.10, 0.68, 0.10, m(0x5a4030), px + 0.85, 0.34, 4));
      }
      /* fee / recreation-pass board */
      g.add(box(0.14, 1.9, 0.14, m(0x4a3728), 11, 0.95, 2));
      g.add(box(0.9, 0.7, 0.08, m(0x3a3028), 11, 1.9, 2));
      g.add(box(0.72, 0.5, 0.03, m(0xe8e0c8), 11, 1.9, 2.07));
      for (var pf = 0; pf < 6; pf++) {
        var pth = 15 + (pf % 3) * 2.4;
        g.add(box(0.48, pth * 0.36, 0.48, m(0x4a3a2c), -16 + pf * 6.5,
                  pth * 0.18, -11));
        var pcr = new T.Mesh(new T.ConeGeometry(pth * 0.30, pth * 0.74, 6),
                             m(0x1a3018));
        pcr.position.set(-16 + pf * 6.5, pth * 0.55, -11);
        g.add(pcr);
      }

    } else if (archetype === 'sign_notresp_silver' ||
               archetype === 'sign_notresp_white') {
      /* THE NO-TRESPASSING SIGN at the mouth of the Puget Power access road,
       * MP 40.0 (v6.93).
       *
       * Douglas owns the original: it came off the post when they replaced
       * it in 1979 and he kept it. That is first-hand provenance on a swap
       * DATE, which is firmer than a document, so the pair is a hard era cut
       * at 1979 rather than an approximation.
       *
       *   before 1979   black text on a SILVER ground
       *   1979 on       the same long rectangle on PLAIN WHITE
       *
       * Long rectangle-form, per his description -- wider than it is tall by
       * a good margin, which is what distinguishes it from every other sign
       * on this road. Small, low, and on a single post: it is a warning at a
       * works entrance, not highway signage. Two archetypes rather than one
       * with a parameter because buildingMesh() receives only the archetype
       * name and the place name, and the name is "NO TRESPASSING" for both. */
      var silver = (archetype === 'sign_notresp_silver');
      var face = m(silver ? 0xc6c9cb : 0xf2f2ef);
      var edge = m(silver ? 0x8e9295 : 0xcfcfc9);
      var npost = new T.Mesh(new T.CylinderGeometry(0.055, 0.065, 2.0, 6),
                             m(0x6b6259));
      npost.position.set(0, 1.0, 0);
      g.add(npost);
      /* the blade: long rectangle, face to the road. box() is the shared
       * helper -- harness_render forbids a raw BoxGeometry in here, and it
       * is right to: every building volume goes through one path so the
       * flat-shaded look cannot drift archetype by archetype. */
      var BW = 1.30, BH = 0.42;
      g.add(box(BW + 0.05, BH + 0.05, 0.02, edge, 0, 1.72, 0.03));
      g.add(box(BW, BH, 0.035, face, 0, 1.72, 0.05));
      /* black lettering, suggested as two routed bars rather than spelled --
       * unreadable at road speed anyway, and geometry beats a texture for
       * two objects */
      var nink = m(0x151515);
      g.add(box(BW * 0.74, 0.075, 0.012, nink, 0, 1.80, 0.075));
      g.add(box(BW * 0.52, 0.065, 0.012, nink, 0, 1.66, 0.075));

    } else if (archetype === 'fs_gate') {
      /* THE GATE. A Forest Service closure is one swing pipe across the road
       * on a hinge post, a pin post on the far side, a padlock, and a brown
       * routed board. There is no booth, no barrier arm, no lights. When it
       * is open the pipe lies back along the ditch, which is what is drawn --
       * the gate the player passes is the OPEN one, and it being open is the
       * only reason the run is possible at all. */
      var gp = m(0x6e6a63);
      var hinge = new T.Mesh(new T.CylinderGeometry(0.16, 0.18, 1.5, 8),
                             m(0x4a4640));
      hinge.position.set(-4.6, 0.75, 0);
      g.add(hinge);
      var pin = new T.Mesh(new T.CylinderGeometry(0.13, 0.15, 1.3, 8),
                           m(0x4a4640));
      pin.position.set(4.6, 0.65, 0);
      g.add(pin);
      /* the pipe, swung back and lying along the verge */
      var pipe = new T.Mesh(new T.CylinderGeometry(0.10, 0.10, 8.6, 8), gp);
      pipe.rotation.z = Math.PI / 2;
      pipe.rotation.y = 1.30;
      pipe.position.set(-6.9, 0.95, -3.1);
      g.add(pipe);
      /* the reflector plate that is the only bright thing on the road */
      g.add(box(0.22, 0.22, 0.04, m(0xe8e2c0), -9.6, 1.15, -5.6));
      /* brown routed closure board on its own post */
      g.add(box(0.13, 1.9, 0.13, m(0x4a3728), -6.2, 0.95, 2.2));
      g.add(box(1.15, 0.8, 0.08, m(0x3f3222), -6.2, 1.95, 2.2));
      g.add(box(0.95, 0.14, 0.03, m(0xe8d9a0), -6.2, 2.10, 2.28));
      g.add(box(0.80, 0.11, 0.03, m(0xe8d9a0), -6.2, 1.86, 2.28));

    } else if (archetype === 'washout_bypass') {
      /* THE WASHOUT, AND THE ROAD THEY PUT AROUND IT.
       *
       * Real, recent, and the single most characterful thing on FR 32: Ruth
       * Creek took the road out near its end, and in September 2024 the
       * ranger district signed a decision to cut a bypass ABOVE the washout
       * to get public and administrative vehicles back to the trailhead.
       *
       * So what is here is not a repair. It is a raw benched cut in the
       * hillside with the old road visibly gone below it -- torn fill, a
       * scoured channel, boulders in the creek bed -- and the bypass itself
       * one lane wide with a shoulder of loose shot rock and a line of
       * timber blocks where the drop is. No guardrail. Nobody builds
       * guardrail on a forest road. */
      var rock = m(0x7d766a), raw = m(0x6b5f4e), tornM = m(0x574c3e);
      /* the scoured channel where the road used to be */
      var scour = new T.Mesh(new T.PlaneGeometry(26, 13), m(0x8a8378));
      scour.rotation.x = -Math.PI / 2;
      scour.position.set(2, -1.9, 11);
      g.add(scour);
      for (var wb = 0; wb < 11; wb++) {
        var bw = 0.9 + (wb % 4) * 0.55;
        g.add(box(bw, bw * 0.75, bw * 0.9, rock,
                  -9 + wb * 2.2, -1.6 + (wb % 3) * 0.3, 8 + (wb % 4) * 2.1));
      }
      /* the torn fill face below the new bench */
      for (var tf2 = 0; tf2 < 7; tf2++) {
        g.add(box(3.4, 1.5 + (tf2 % 3) * 0.6, 2.2, tornM,
                  -9 + tf2 * 3.1, -0.7 - (tf2 % 2) * 0.3, 5.4));
      }
      /* the raw cut bank on the uphill side -- fresh, unvegetated, and the
       * reason the bypass is one lane */
      for (var cb = 0; cb < 8; cb++) {
        g.add(box(3.6, 2.6 + (cb % 3) * 1.1, 2.4, raw,
                  -10 + cb * 3.0, 1.2 + (cb % 3) * 0.5, -6.5));
      }
      /* loose shot rock along the new shoulder */
      for (var sr = 0; sr < 14; sr++) {
        var sw = 0.28 + (sr % 5) * 0.16;
        g.add(box(sw, sw * 0.7, sw, rock, -10 + sr * 1.5, sw * 0.35,
                  -3.2 + (sr % 3) * 0.5));
      }
      /* timber blocks on the drop side, which is all the edge protection
       * there is */
      for (var tb = 0; tb < 6; tb++) {
        var tlog = new T.Mesh(new T.CylinderGeometry(0.24, 0.26, 2.6, 7),
                              m(0x4a3728));
        tlog.rotation.y = 0.06 * tb;
        tlog.rotation.z = Math.PI / 2;
        tlog.position.set(-8 + tb * 3.4, 0.26, 3.4);
        g.add(tlog);
      }
      /* an orange survey lath, which is the only bright colour up here */
      g.add(box(0.06, 1.2, 0.06, m(0xd8863a), 6.5, 0.6, 3.0));

    } else if (archetype === 'avalanche_chute') {
      /* AVALANCHE TERRAIN. The Forest Service says it plainly for the road
       * above Goat Mountain trailhead, and it is the most legible landform
       * on the drive: a bare vertical stripe running the full height of the
       * valley wall where nothing has been allowed to grow, timber snapped
       * off at the same height along both its edges, and a cone of old dirty
       * debris fanned across the ditch at the bottom of it. */
      var slabM = m(0x8d867a), dirtSnow = m(0xc4c4bc);
      /* the bare swath -- rock and slide alder, no standing timber */
      var swath = new T.Mesh(new T.PlaneGeometry(22, 62), m(0x6f6a5c));
      swath.rotation.x = -Math.PI / 2.35;
      swath.position.set(0, 12, -26);
      g.add(swath);
      for (var av = 0; av < 14; av++) {
        var aw = 1.0 + (av % 5) * 0.6;
        g.add(box(aw, aw * 0.7, aw * 0.85, slabM,
                  -9 + (av % 6) * 3.4, 1.0 + av * 1.5, -7 - av * 2.6));
      }
      /* the debris cone at the bottom, across the ditch */
      for (var dc = 0; dc < 9; dc++) {
        var dw = 2.4 - dc * 0.18;
        g.add(box(dw * 2.2, 0.5 + (dc % 3) * 0.25, dw, dirtSnow,
                  -6 + dc * 1.5, 0.3 + (dc % 3) * 0.2, -3 + dc * 0.9));
      }
      /* SNAPPED TIMBER along both edges, all broken at the same height --
       * that repeated break line is what tells you what this is */
      for (var sn = 0; sn < 10; sn++) {
        var edge = sn < 5 ? -1 : 1;
        var sx = edge * (12 + (sn % 5) * 1.2);
        var sh2 = 4.5 + (sn % 3) * 1.1;
        g.add(box(0.45, sh2, 0.45, m(0x4a3a2c), sx, sh2 * 0.5,
                  -6 - (sn % 5) * 5.5));
        /* the broken-off top, lying where it fell */
        var fall = new T.Mesh(new T.CylinderGeometry(0.28, 0.36, 7, 6),
                              m(0x5a4a38));
        fall.rotation.z = Math.PI / 2;
        fall.rotation.y = 0.5 + sn * 0.3;
        fall.position.set(sx - edge * 3, 0.35, -4 - (sn % 5) * 5.5);
        g.add(fall);
      }

    } else if (archetype === 'fs_shelter') {
      /* THE THREE-SIDED SHELTER at the Hannegan trailhead. The Forest
       * Service lists it by name and it is the only roofed thing on five
       * miles of road: three walls, an open front, a shake roof, a dirt
       * floor and a bench. This is the whole survival provision up here --
       * that and a vault toilet, and NO POTABLE WATER, which the FS also
       * says plainly and which is why the water sign below exists. */
      var shW = 4.2, shD = 3.4, shH = 2.35;
      var wood = m(0x6b563c), dark = m(0x3f3428);
      g.add(box(shW, shH, 0.16, wood, 0, shH / 2, -shD / 2));   /* back */
      g.add(box(0.16, shH, shD, wood, -shW / 2, shH / 2, 0));   /* sides */
      g.add(box(0.16, shH, shD, wood, shW / 2, shH / 2, 0));
      /* the open front is the point -- nothing is drawn there */
      /* box() rather than a raw BoxGeometry: every volume in this file is
       * bevelled, and harness_render asserts it. A shake roof has an edge. */
      var roof = box(shW + 0.9, 0.18, shD + 1.0, m(0x4a4038), 0, shH + 0.34, 0.1);
      roof.rotation.x = -0.16;
      g.add(roof);
      g.add(box(0.14, 0.5, 0.14, wood, -shW / 2 + 0.2, shH + 0.15, shD / 2));
      g.add(box(0.14, 0.5, 0.14, wood, shW / 2 - 0.2, shH + 0.15, shD / 2));
      /* dirt floor and a plank bench along the back wall */
      var flr = new T.Mesh(new T.PlaneGeometry(shW, shD), m(0x5c5344));
      flr.rotation.x = -Math.PI / 2;
      flr.position.y = 0.03;
      g.add(flr);
      g.add(box(shW - 0.5, 0.10, 0.55, wood, 0, 0.45, -shD / 2 + 0.5));
      g.add(box(0.12, 0.42, 0.12, dark, -shW / 2 + 0.6, 0.21, -shD / 2 + 0.5));
      g.add(box(0.12, 0.42, 0.12, dark, shW / 2 - 0.6, 0.21, -shD / 2 + 0.5));
      /* NO POTABLE WATER — a small routed board on a post */
      g.add(box(0.10, 1.5, 0.10, m(0x4a3728), shW / 2 + 2.4, 0.75, 1.2));
      g.add(box(0.72, 0.42, 0.05, m(0x3f3222), shW / 2 + 2.4, 1.6, 1.2));
      g.add(box(0.58, 0.09, 0.02, m(0xe8d9a0), shW / 2 + 2.4, 1.66, 1.25));
      /* a stack of split rounds, because somebody always leaves one */
      for (var wr = 0; wr < 5; wr++) {
        var rnd2 = new T.Mesh(new T.CylinderGeometry(0.17, 0.17, 0.5, 7),
                              m(0x7a6144));
        rnd2.rotation.z = Math.PI / 2;
        rnd2.position.set(-shW / 2 - 1.1, 0.17 + (wr > 2 ? 0.34 : 0),
                          -1.0 + (wr % 3) * 0.4);
        g.add(rnd2);
      }

    } else if (archetype === 'stock_lot') {
      /* Thirty vehicles with room for STOCK TRAILERS is what the Forest
       * Service says the Hannegan lot holds, and a lot built for stock is a
       * different shape from a car park: it is long, it is turned so a truck
       * and trailer can swing, and it has a hitch rail and a loading ramp at
       * one end. That detail is why this is its own archetype. */
      var slPad = new T.Mesh(new T.PlaneGeometry(46, 20), m(0x6a6255));
      slPad.rotation.x = -Math.PI / 2;
      slPad.position.y = 0.05;
      g.add(slPad);
      /* hitch rail: two posts and a top pole */
      for (var hp = -1; hp <= 1; hp += 2) {
        g.add(box(0.18, 1.4, 0.18, m(0x4a3728), hp * 4.5, 0.7, -7.5));
      }
      var hrail = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 9.3, 7),
                             m(0x5a4030));
      hrail.rotation.z = Math.PI / 2;
      hrail.position.set(0, 1.32, -7.5);
      g.add(hrail);
      /* earth loading ramp */
      var ramp = box(3.6, 0.85, 5.0, m(0x6b5f4e), -15, 0.42, -5);
      ramp.rotation.x = 0.13;
      g.add(ramp);
      /* log wheel stops down the long side */
      for (var ws = 0; ws < 6; ws++) {
        var wlog = new T.Mesh(new T.CylinderGeometry(0.18, 0.18, 4.6, 6),
                              m(0x4a3728));
        wlog.rotation.z = Math.PI / 2;
        wlog.position.set(-18 + ws * 7, 0.18, 7.6);
        g.add(wlog);
      }

    } else if (archetype === 'bp_pullout') {
      /* BORDER PATROL, and the honest version of it.
       *
       * Douglas asked whether they would have anything up here, and the
       * answer the record supports is: a vehicle, sometimes, and nothing
       * built. Hannegan Pass Trail runs to the Chilliwack drainage and the
       * boundary is a few miles beyond it, so this is a corridor the
       * Bellingham Station's area covers -- but there is no station, no
       * checkpoint and no permanent installation on FR 32, and inventing one
       * would be the kind of thing this project does not do.
       *
       * So what is drawn is a WIDE SPOT WITH A TRUCK IN IT. A white
       * full-size SUV with a green stripe, nose-out, parked where the sight
       * line down the valley is good. No markings beyond the stripe, no
       * agency lettering, no seal -- archetype, like every other vehicle in
       * this game. Era-gated: this posture is a post-9/11 northern-border
       * thing, so it does not exist on the 1972 or 1985 runs. */
      var poPad = new T.Mesh(new T.PlaneGeometry(20, 11), m(0x6a6255));
      poPad.rotation.x = -Math.PI / 2;
      poPad.position.y = 0.05;
      g.add(poPad);
      var white = m(0xe4e6e4), grn = m(0x1d5c33), glassM = m(0x2c3a3c);
      var tyre = m(0x1a1a1a);
      /* body: full-size SUV, nose out toward the road */
      g.add(box(2.02, 0.86, 5.05, white, 0, 0.92, 0));
      g.add(box(1.94, 0.66, 3.05, glassM, 0, 1.62, -0.30));
      g.add(box(2.00, 0.30, 3.15, white, 0, 2.04, -0.30));
      /* the green slash down the flank, which is the only marking */
      g.add(box(2.06, 0.24, 3.30, grn, 0, 0.95, 0.15));
      /* light bar */
      g.add(box(1.10, 0.14, 0.30, m(0x2a2a2c), 0, 2.24, -0.30));
      g.add(box(0.30, 0.11, 0.26, m(0x8a2020), -0.34, 0.00 + 2.24, -0.30));
      g.add(box(0.30, 0.11, 0.26, m(0x20408a), 0.34, 2.24, -0.30));
      /* push bar, and the aerial that is always the giveaway */
      g.add(box(1.86, 0.52, 0.14, m(0x3a3c3e), 0, 0.72, 2.62));
      g.add(box(0.05, 1.25, 0.05, m(0x2a2a2c), 0.80, 2.30, 1.05));
      for (var bw2 = 0; bw2 < 4; bw2++) {
        var bwx = (bw2 % 2 ? 1 : -1) * 0.92;
        var bwz = bw2 < 2 ? 1.62 : -1.62;
        var wh = new T.Mesh(new T.CylinderGeometry(0.44, 0.44, 0.30, 10), tyre);
        wh.rotation.z = Math.PI / 2;
        wh.position.set(bwx, 0.44, bwz);
        g.add(wh);
      }

    } else if (archetype === 'bp_sensor') {
      /* The other half of the honest answer: the northern border is watched
       * with unattended ground sensors and pole cameras far more than with
       * people, and a forest road that leads toward a drainage crossing the
       * line is exactly where one goes. What that looks like from a moving
       * vehicle is almost nothing -- a short weathered post off the shoulder
       * with a small grey box, a stub aerial and a solar panel angled south.
       * You would drive past it a hundred times and never see it, which is
       * the correct amount of presence for this to have. */
      var spost = new T.Mesh(new T.CylinderGeometry(0.09, 0.11, 3.1, 8),
                             m(0x585349));
      spost.position.y = 1.55;
      g.add(spost);
      g.add(box(0.30, 0.42, 0.22, m(0x6e7276), 0, 2.55, 0.06));   /* case */
      g.add(box(0.52, 0.05, 0.34, m(0x2a3038), 0.05, 3.02, 0.10)); /* panel */
      g.add(box(0.04, 0.55, 0.04, m(0x3a3c3e), -0.14, 3.35, 0));   /* whip */
      /* a small camera head, pointed down the road rather than at it */
      g.add(box(0.16, 0.14, 0.26, m(0x4a4e52), 0, 2.90, -0.14));
      /* the guy stake and a strip of flagging, which is how you actually
       * notice these things */
      g.add(box(0.05, 0.7, 0.05, m(0x6b5f4e), 0.9, 0.35, 0.5));
      g.add(box(0.03, 0.28, 0.09, m(0xd8863a), 0.9, 0.80, 0.5));

    } else if (archetype === 'creek_shelf') {
      /* The road for most of its length is a bench cut into the north wall
       * of the Ruth Creek valley: rock and root on one side, and on the
       * other a fall to the creek with nothing between. There is no
       * guardrail on FR 32 and there never has been. This archetype is that
       * asymmetry, which is the defining feel of the drive. */
      var bank = m(0x6b5f4e), mossy = m(0x4a5340), water = m(0x8f9aa0);
      /* cut bank, uphill side */
      for (var cs2 = 0; cs2 < 7; cs2++) {
        g.add(box(4.0, 3.0 + (cs2 % 3) * 1.4, 2.6, bank,
                  -12 + cs2 * 4.0, 1.4 + (cs2 % 3) * 0.6, -7.5));
        g.add(box(1.3, 0.5, 1.1, mossy, -11 + cs2 * 4.0,
                  2.9 + (cs2 % 3) * 1.2, -6.6));
      }
      /* the drop, and the creek at the bottom of it */
      var creek = new T.Mesh(new T.PlaneGeometry(9, 44), water);
      creek.rotation.x = -Math.PI / 2;
      creek.position.set(3, -7.2, 0);
      g.add(creek);
      for (var cr2 = 0; cr2 < 10; cr2++) {
        var crw = 0.7 + (cr2 % 4) * 0.5;
        g.add(box(crw, crw * 0.7, crw, m(0x8a8378),
                  0.5 + (cr2 % 4) * 1.6, -6.9, -18 + cr2 * 4.2));
      }
      /* the fill edge falling away -- and nothing on it */
      for (var fe = 0; fe < 6; fe++) {
        g.add(box(3.2, 2.4, 2.0, m(0x5c5344), -9 + fe * 4.2,
                  -1.3 - fe * 0.15, 5.2));
      }
      /* one leaning fir on the outside, growing out of the fill */
      var lean = new T.Mesh(new T.ConeGeometry(2.0, 8.5, 6), m(0x1a3018));
      lean.position.set(2.5, 1.2, 2.0);
      lean.rotation.z = 0.34;
      g.add(lean);

    } else if (archetype === 'rocky_beach') {
      /* Point Roberts / Georgia Strait rocky shore — cobble pad, drift logs,
       * shallow water strip. Lighthouse Marine / Monument beach class. */
      var rbShore = new T.Mesh(new T.PlaneGeometry(70, 28), m(0x8a8478));
      rbShore.rotation.x = -Math.PI / 2;
      rbShore.position.set(0, 0.04, 2);
      g.add(rbShore);
      var rbWater = new T.Mesh(new T.PlaneGeometry(70, 22), m(0x3a6a8a));
      rbWater.rotation.x = -Math.PI / 2;
      rbWater.position.set(0, 0.02, 22);
      g.add(rbWater);
      /* drift logs */
      for (var rl = 0; rl < 7; rl++) {
        var rLog = new T.Mesh(new T.CylinderGeometry(0.28, 0.35, 6 + (rl % 3), 7),
                              m(0x5a4a38));
        rLog.rotation.z = Math.PI / 2;
        rLog.rotation.y = (rl % 5) * 0.15;
        rLog.position.set(-24 + rl * 8, 0.35, 4 + (rl % 3) * 2);
        g.add(rLog);
      }
      /* cobble scatter */
      for (var rk2 = 0; rk2 < 14; rk2++) {
        var rks = 0.4 + (rk2 % 4) * 0.2;
        g.add(box(rks, rks * 0.45, rks * 0.7, m(0x7a766c),
                  -28 + rk2 * 4.2, rks * 0.22, -2 + (rk2 % 3) * 3));
      }

    } else if (archetype === 'sandy_beach') {
      /* Maple Beach / Tsawwassen Causeway sandy tideland. */
      var sbSand = new T.Mesh(new T.PlaneGeometry(80, 36), m(0xd4c9a8));
      sbSand.rotation.x = -Math.PI / 2;
      sbSand.position.set(0, 0.04, 4);
      g.add(sbSand);
      var sbWater = new T.Mesh(new T.PlaneGeometry(80, 24), m(0x4a88a8));
      sbWater.rotation.x = -Math.PI / 2;
      sbWater.position.set(0, 0.02, 28);
      g.add(sbWater);
      /* sparse drift + one picnic table */
      for (var sl = 0; sl < 4; sl++) {
        var sLog = new T.Mesh(new T.CylinderGeometry(0.22, 0.28, 5, 6),
                              m(0x6b563c));
        sLog.rotation.z = Math.PI / 2;
        sLog.position.set(-20 + sl * 12, 0.28, 2 + sl);
        g.add(sLog);
      }
      g.add(box(2.4, 0.12, 0.9, m(0x6b563c), 0, 0.75, -6));
      g.add(box(0.12, 0.7, 0.12, m(0x5a4030), -0.9, 0.35, -6));
      g.add(box(0.12, 0.7, 0.12, m(0x5a4030), 0.9, 0.35, -6));

    } else if (archetype === 'cottage_cluster') {
      /* Beach-cottage row — Marine Drive / Tsawwassen seafront houses.
       * Small weathered gables, porches toward water, firs between lots. */
      var ccPad = new T.Mesh(new T.PlaneGeometry(56, 30), m(0x6a7a55));
      ccPad.rotation.x = -Math.PI / 2;
      ccPad.position.set(0, 0.03, 0);
      g.add(ccPad);
      var cottages = [
        [7.5, 3.6, 6.5, -18, 0, 0xc8b8a0],
        [8.5, 4.0, 7.0, -4, 2, 0xd0c4b0],
        [7.0, 3.4, 6.0, 10, -1, 0xb8a890],
        [9.0, 4.2, 7.5, 22, 1, 0xc4b8a4]
      ];
      for (var ci = 0; ci < cottages.length; ci++) {
        var ct = cottages[ci];
        g.add(box(ct[0], ct[1], ct[2], m(ct[5]), ct[3], ct[1] / 2, ct[4]));
        /* shake roof */
        g.add(box(ct[0] + 0.6, 0.28, ct[2] + 0.6, m(0x4a4038),
                  ct[3], ct[1] + 0.14, ct[4]));
        /* porch toward +z (water) */
        g.add(box(ct[0] * 0.7, 0.15, 2.0, m(0x5a4a38),
                  ct[3], ct[1] * 0.55, ct[4] + ct[2] / 2 + 0.9));
        for (var cp = -1; cp <= 1; cp += 2) {
          g.add(box(0.14, ct[1] * 0.55, 0.14, m(0x6b563c),
                    ct[3] + cp * ct[0] * 0.28, ct[1] * 0.28,
                    ct[4] + ct[2] / 2 + 1.6));
        }
        /* window */
        g.add(box(ct[0] * 0.35, 1.1, 0.1, m(0x3a5060),
                  ct[3], ct[1] * 0.55, ct[4] + ct[2] / 2 + 0.05));
      }
      /* firs between parcels */
      for (var cf2 = 0; cf2 < 6; cf2++) {
        var cth2 = 9 + (cf2 % 3) * 1.5;
        var cfx = -24 + cf2 * 9;
        g.add(box(0.35, cth2 * 0.35, 0.35, m(0x4a3a2c), cfx, cth2 * 0.17, -10));
        var ccr2 = new T.Mesh(new T.ConeGeometry(cth2 * 0.28, cth2 * 0.72, 6),
                              m(0x1e3a1c));
        ccr2.position.set(cfx, cth2 * 0.55, -10);
        g.add(ccr2);
      }

    } else if (archetype === 'marine_park') {
      /* Lighthouse Marine Park class — boardwalk, picnic, rocky beach edge,
       * a few camp pads. Whatcom 811 Marine Dr silhouette. */
      var mpLot = new T.Mesh(new T.PlaneGeometry(48, 32), m(0x6a6255));
      mpLot.rotation.x = -Math.PI / 2;
      mpLot.position.set(0, 0.04, -4);
      g.add(mpLot);
      /* boardwalk toward water */
      g.add(box(4.5, 0.22, 28, m(0x8a7050), 0, 0.25, 10));
      for (var mb = 0; mb < 8; mb++) {
        g.add(box(0.18, 0.9, 0.18, m(0x5a4a38), -2.0, 0.55, -2 + mb * 3.5));
        g.add(box(0.18, 0.9, 0.18, m(0x5a4a38), 2.0, 0.55, -2 + mb * 3.5));
      }
      g.add(box(4.8, 0.12, 0.12, m(0x5a4a38), 0, 1.0, 10));
      /* rocky beach + water */
      var mpBeach = new T.Mesh(new T.PlaneGeometry(50, 16), m(0x8a8478));
      mpBeach.rotation.x = -Math.PI / 2;
      mpBeach.position.set(0, 0.03, 20);
      g.add(mpBeach);
      var mpWater = new T.Mesh(new T.PlaneGeometry(50, 18), m(0x3a6a8a));
      mpWater.rotation.x = -Math.PI / 2;
      mpWater.position.set(0, 0.02, 34);
      g.add(mpWater);
      /* drift logs */
      for (var ml = 0; ml < 4; ml++) {
        var mLog = new T.Mesh(new T.CylinderGeometry(0.25, 0.3, 5.5, 6),
                              m(0x5a4a38));
        mLog.rotation.z = Math.PI / 2;
        mLog.position.set(-16 + ml * 10, 0.3, 18);
        g.add(mLog);
      }
      /* picnic tables + tent pads */
      for (var mp = 0; mp < 3; mp++) {
        var mxp = -14 + mp * 14;
        g.add(box(2.4, 0.12, 0.9, m(0x6b563c), mxp, 0.75, -8));
        g.add(box(0.12, 0.7, 0.12, m(0x5a4030), mxp - 0.9, 0.35, -8));
        g.add(box(0.12, 0.7, 0.12, m(0x5a4030), mxp + 0.9, 0.35, -8));
        g.add(box(4.0, 0.1, 4.0, m(0x6a6255), mxp, 0.08, -14));
      }
      /* small day-use shed */
      g.add(box(5, 3.0, 4, m(0xb8b0a0), 16, 1.5, -10));
      g.add(box(5.5, 0.25, 4.5, m(0x4a4038), 16, 3.15, -10));

    } else if (archetype === 'marina_docks') {
      /* Point Roberts Marina class — breakwater finger, slips, mast stubs. */
      var mdWater = new T.Mesh(new T.PlaneGeometry(55, 40), m(0x3a6a8a));
      mdWater.rotation.x = -Math.PI / 2;
      mdWater.position.set(0, 0.02, 8);
      g.add(mdWater);
      /* breakwater / rock arm */
      g.add(box(40, 1.2, 4, m(0x6a665c), 0, 0.5, -8));
      /* main dock */
      g.add(box(6, 0.35, 28, m(0x7a6a50), 0, 0.4, 10));
      /* finger slips */
      for (var ms = 0; ms < 5; ms++) {
        g.add(box(10, 0.28, 1.2, m(0x7a6a50), 8, 0.35, 0 + ms * 5));
        g.add(box(10, 0.28, 1.2, m(0x7a6a50), -8, 0.35, 0 + ms * 5));
        /* mast stubs */
        g.add(box(0.12, 6 + (ms % 2), 0.12, m(0xc8c4b8), 5, 3.2, 1 + ms * 5));
        g.add(box(0.12, 5.5, 0.12, m(0xc8c4b8), -5, 2.9, 1 + ms * 5));
      }
      /* low clubhouse */
      g.add(box(12, 4.0, 8, m(0xc0b8a8), 0, 2.0, -14));
      g.add(box(13, 0.3, 9, m(0x4a5058), 0, 4.2, -14));
      g.add(box(6, 1.6, 0.12, m(0x2a3840), 0, 2.2, -10));

    } else if (archetype === 'ferry_terminal') {
      /* BC Ferries Tsawwassen silhouette — causeway, terminal shed, pier,
       * ferry mass on water. No carrier trade dress. */
      var ftWater = new T.Mesh(new T.PlaneGeometry(70, 45), m(0x3a6a8a));
      ftWater.rotation.x = -Math.PI / 2;
      ftWater.position.set(0, 0.02, 12);
      g.add(ftWater);
      /* causeway approach */
      g.add(box(14, 0.5, 36, m(0x6a665c), 0, 0.25, -4));
      /* terminal building */
      g.add(box(22, 7.0, 14, m(0xb8b4a8), 0, 3.5, -18));
      g.add(box(23, 0.4, 15, m(0x5a6068), 0, 7.2, -18));
      g.add(box(10, 2.5, 0.2, m(0x2a3848), 0, 3.0, -11));
      /* pier fingers */
      g.add(box(5, 0.4, 30, m(0x7a7568), -10, 0.5, 12));
      g.add(box(5, 0.4, 30, m(0x7a7568), 10, 0.5, 12));
      /* ferry mass (blocky ship silhouette) */
      g.add(box(28, 6.0, 10, m(0xd0ccc4), 0, 3.2, 28));
      g.add(box(18, 4.0, 8, m(0xc8c4bc), 0, 8.0, 28));
      g.add(box(6, 3.0, 4, m(0xb0b0a8), -6, 11.5, 28));
      /* stack */
      g.add(box(1.8, 4.5, 1.8, m(0x4a4a48), 4, 13.5, 28));

    } else if (archetype === 'boundary_monument') {
      /* Monument Park — Boundary Marker No. 1 granite obelisk, fir path,
       * Georgia Strait drop. Whatcom 49°0′5″N 123°5′19″W. */
      var bmPad = new T.Mesh(new T.PlaneGeometry(36, 28), m(0x4a5a38));
      bmPad.rotation.x = -Math.PI / 2;
      bmPad.position.set(0, 0.03, 0);
      g.add(bmPad);
      /* path */
      g.add(box(3.2, 0.1, 22, m(0x6a6255), 0, 0.08, 4));
      /* granite obelisk */
      g.add(box(1.4, 0.5, 1.4, m(0x8a8880), 0, 0.3, -4));
      g.add(box(0.9, 3.8, 0.9, m(0x9a9890), 0, 2.2, -4));
      g.add(box(0.5, 1.2, 0.5, m(0x9a9890), 0, 4.7, -4));
      g.add(box(0.15, 0.6, 0.15, m(0x8a8880), 0, 5.6, -4));
      /* giant firs */
      for (var bf = 0; bf < 8; bf++) {
        var bth = 14 + (bf % 4) * 2.0;
        var bfx = ((bf % 2) ? 1 : -1) * (8 + (bf % 4) * 2);
        var bfz = -8 + (bf % 4) * 5;
        g.add(box(0.55, bth * 0.38, 0.55, m(0x4a3a2c), bfx, bth * 0.19, bfz));
        var bcr = new T.Mesh(new T.ConeGeometry(bth * 0.3, bth * 0.72, 6),
                             m(0x1a3018));
        bcr.position.set(bfx, bth * 0.55, bfz);
        g.add(bcr);
      }
      /* beach drop + water */
      var bmBeach = new T.Mesh(new T.PlaneGeometry(30, 12), m(0x8a8478));
      bmBeach.rotation.x = -Math.PI / 2;
      bmBeach.position.set(0, 0.02, 18);
      g.add(bmBeach);
      var bmWater = new T.Mesh(new T.PlaneGeometry(30, 16), m(0x3a6a8a));
      bmWater.rotation.x = -Math.PI / 2;
      bmWater.position.set(0, 0.01, 28);
      g.add(bmWater);

    } else if (archetype === 'overlook') {
      /* DEVIL'S EYEBROW. Douglas: as the road rises east of the church camp
       * the ground south of the highway drops away sharply and the Nooksack
       * is visible below -- which is where the name comes from. There is a
       * turnaround off the road to the south with one of the routed USFS log
       * signs on it reading MOUNT BAKER VIEW.
       *
       * The Forest Service sign is a specific and very recognisable object:
       * a thick dark-brown timber plank carried between two round log posts,
       * with the lettering ROUTED INTO the wood and painted pale yellow. It
       * is nothing like a state highway sign and it should not look like one.
       *
       * The view itself is not built here -- it works because build_river.py
       * now places the real Nooksack at its real offset and bed elevation
       * below the road, so there is genuinely something down there to see. */
      var gravel = m(0x8d8578);
      g.add(box(15.0, 0.12, 26.0, gravel, 0, 0.02, 0));   // the pull-out

      var logM = m(0x4a3728);        // creosoted Forest Service brown
      for (var os = -1; os <= 1; os += 2) {
        var post = new T.Mesh(
          new T.CylinderGeometry(0.16, 0.18, 2.5, 8), logM);
        post.position.set(os * 1.55, 1.25, 0);
        g.add(post);
      }
      // the routed plank
      g.add(box(3.5, 0.72, 0.16, logM, 0, 1.95, 0));
      // the lettering, standing proud of the plank in routed pale yellow
      var letterM = m(0xe8d9a0);
      g.add(box(2.9, 0.16, 0.04, letterM, 0, 2.12, 0.10));
      g.add(box(2.2, 0.14, 0.04, letterM, 0, 1.86, 0.10));

      /* a couple of peeled-log wheel stops along the drop side, which is what
       * actually stands between a car and the precipice up there */
      for (var ws = -1; ws <= 1; ws += 2) {
        var stop = new T.Mesh(
          new T.CylinderGeometry(0.19, 0.19, 4.2, 7), logM);
        stop.rotation.z = Math.PI / 2;
        stop.position.set(ws * 4.2, 0.19, 8.0);
        g.add(stop);
      }

    } else if (archetype === 'ski_shop') {
      /* Glacier Ski Shop idiom: low commercial box + the signature SKI FENCE
       * along the front — a long run of upright skis that is the whole tell
       * of the place from the highway. */
      g.add(box(16, 5.2, 12, m(0xcfc4ae), 0, 2.6, 0));
      g.add(box(17, 0.4, 13, m(0x4a4038), 0, 5.4, 0));
      g.add(box(10, 2.4, 0.2, m(0x2a3848), 0, 2.0, 6.1));
      g.add(box(14, 0.2, 1.8, m(0x3a6a8a), 0, 3.5, 6.8));
      /* ski fence: posts + skis standing proud of the apron */
      for (var sk = -8; sk <= 8; sk++) {
        var skiM = m([0xd0d4d8, 0xe8e0d0, 0xc0c8d0, 0xb0a090][(sk + 8) % 4]);
        g.add(box(0.12, 1.7 + (Math.abs(sk) % 3) * 0.15, 0.18, skiM,
                  sk * 0.85, 0.95, 8.2));
      }
      var apronS = new T.Mesh(new T.PlaneGeometry(22, 10), m(0x6a6255));
      apronS.rotation.x = -Math.PI / 2;
      apronS.position.set(0, 0.04, 7);
      g.add(apronS);

    } else if (archetype === 'ranger_station') {
      /* Glacier Public Service Center / Ranger Station (10091 Mt Baker Hwy).
       *
       * Textual front (HAER / NRHP / USFS / local history — not a photo
       * portrait): 1938 CCC one-storey SIDE-GABLED rustic; walls of
       * random-coursed NATIVE STONE; PEELED-LOG brackets under EXPOSED
       * RAFTERS; central CHIMNEY; FRONT PORCH on log posts; multipane
       * vertical windows; flagpole; gravel apron. Exterior largely unaltered
       * since 1938 (interior remodel 1967). Optional CCC worker statue on
       * the grounds from 2018 (era-gated).
       *
       * Placement: LEFT westbound (side −1) just EAST of Glacier Creek on
       * Forest Service Hill — descending into Glacier. */
      var rsStone = m(0x8a8680);      // native fieldstone / grey-tan
      var rsStone2 = m(0x7a7468);     // darker course variation
      var rsLog = m(0x6b563c);        // peeled log / timber
      var rsRoof = m(0x3a3830);       // dark shake / composition
      var rsWin = m(0x2a3848);
      /* main stone body — long face to the highway (side-gable) */
      g.add(box(22, 4.6, 12, rsStone, 0, 2.3, 0));
      /* darker course bands — random-coursed stone read */
      g.add(box(22.1, 0.55, 12.1, rsStone2, 0, 1.1, 0));
      g.add(box(22.1, 0.4, 12.1, rsStone2, 0, 3.4, 0));
      /* side-gable roof: long eaves toward +Z (road), ridge along X */
      g.add(box(24, 0.35, 14.5, rsRoof, 0, 5.0, 0));
      /* exposed rafter tails along the front eaves */
      for (var rt = -10; rt <= 10; rt += 1.4) {
        g.add(box(0.18, 0.22, 1.1, rsLog, rt, 4.75, 6.9));
      }
      /* peeled-log knee brackets under the eaves (CCC tell) */
      for (var bk = -1; bk <= 1; bk += 2) {
        g.add(box(0.35, 0.9, 0.9, rsLog, bk * 8.5, 4.2, 6.2));
        g.add(box(0.35, 0.9, 0.9, rsLog, bk * 3.5, 4.2, 6.2));
      }
      /* central stone chimney */
      g.add(box(1.8, 3.8, 1.8, rsStone2, 0, 6.5, -1.5));
      g.add(box(2.1, 0.35, 2.1, rsStone, 0, 8.5, -1.5));
      /* front porch — log posts + timber beam + shallow roof */
      g.add(box(12, 0.3, 3.8, rsRoof, 0, 3.7, 7.6));
      g.add(box(11.5, 0.25, 0.35, rsLog, 0, 3.5, 9.2));
      for (var pp = -1; pp <= 1; pp += 2) {
        g.add(box(0.38, 3.4, 0.38, rsLog, pp * 4.8, 1.7, 9.0));
        g.add(box(0.38, 3.4, 0.38, rsLog, pp * 1.6, 1.7, 9.0));
      }
      /* entry door under porch */
      g.add(box(1.5, 2.6, 0.18, m(0x3a2a1c), 0, 1.4, 6.15));
      /* multipane vertical windows — left and right of entry */
      for (var wx = -1; wx <= 1; wx += 2) {
        if (wx === 0) continue;
        g.add(box(1.5, 2.2, 0.12, rsWin, wx * 6.5, 2.4, 6.1));
        /* muntin cross */
        g.add(box(1.5, 0.08, 0.14, rsLog, wx * 6.5, 2.4, 6.18));
        g.add(box(0.08, 2.2, 0.14, rsLog, wx * 6.5, 2.4, 6.18));
      }
      /* end-wall windows (gables) */
      g.add(box(0.12, 1.8, 1.4, rsWin, 11.1, 2.2, 0));
      g.add(box(0.12, 1.8, 1.4, rsWin, -11.1, 2.2, 0));
      /* timber water table / sill course */
      g.add(box(22.3, 0.3, 12.3, rsLog, 0, 0.2, 0));
      /* flagpole + flag */
      g.add(box(0.16, 8.5, 0.16, m(0x5a5048), 11.5, 4.25, 5));
      g.add(box(1.3, 0.75, 0.06, m(0xc04040), 12.1, 8.0, 5));
      /* gravel apron / parking */
      var apronR = new T.Mesh(new T.PlaneGeometry(32, 18), m(0x6a6255));
      apronR.rotation.x = -Math.PI / 2;
      apronR.position.set(0, 0.04, 10);
      g.add(apronR);
      /* CCC Worker Statue (bronze, dedicated 2018) — modern eras only */
      if (era && era.year >= 2018) {
        g.add(box(0.7, 1.9, 0.5, m(0x5a4828), -8.5, 1.0, 8.5));  // figure
        g.add(box(0.55, 0.45, 0.45, m(0x5a4828), -8.5, 2.15, 8.5)); // head
        g.add(box(1.4, 0.35, 1.4, m(0x6a665e), -8.5, 0.15, 8.5));  // plinth
      }

    } else if (archetype === 'park_gate') {
      /* Silver Lake (and similar) park entrance: two piers + cross-beam with
       * a routed panel — the facade you see turning off 542 at Maple Falls. */
      var pierM = m(0x7a7468);
      var beamM = m(0x4a3a2c);
      var signM = m(0xe8d9a0);
      for (var gp = -1; gp <= 1; gp += 2) {
        g.add(box(1.4, 3.6, 1.4, pierM, gp * 5.5, 1.8, 0));
        g.add(box(1.6, 0.35, 1.6, beamM, gp * 5.5, 3.7, 0));
      }
      g.add(box(12.5, 0.55, 0.7, beamM, 0, 3.5, 0));
      g.add(box(7.5, 1.1, 0.2, signM, 0, 3.55, 0.4));
      /* short wing walls / landscaping blocks */
      for (var gw = -1; gw <= 1; gw += 2) {
        g.add(box(3.2, 0.9, 0.6, pierM, gw * 8.5, 0.45, 1.2));
      }
      var apronG = new T.Mesh(new T.PlaneGeometry(18, 16), m(0x6a6255));
      apronG.rotation.x = -Math.PI / 2;
      apronG.position.set(0, 0.04, 6);
      g.add(apronG);

    } else if (archetype === 'community_gate') {
      /* Snowline (and similar) community front gate: twin stone/timber piers,
       * cross-beam with community name board, floral planter boxes flanking
       * the drive, gravel turnout. Douglas: floral decorations + sign. */
      var cgPier = m(0x8a8478);
      var cgWood = m(0x4a3a2c);
      var cgSign = m(0xe8e0c8);
      var cgSoil = m(0x5a4030);
      var cgBloom = m(0xc05060);
      var cgBloom2 = m(0xe8c040);
      var cgFoliage = m(0x2a5a28);
      for (var cgp = -1; cgp <= 1; cgp += 2) {
        g.add(box(1.6, 3.2, 1.6, cgPier, cgp * 5.8, 1.6, 0));
        g.add(box(1.9, 0.35, 1.9, cgWood, cgp * 5.8, 3.3, 0));
        /* floral planter boxes at each pier */
        g.add(box(2.4, 0.55, 1.1, cgWood, cgp * 5.8, 0.35, 2.4));
        g.add(box(2.1, 0.25, 0.9, cgSoil, cgp * 5.8, 0.7, 2.4));
        for (var fl = -1; fl <= 1; fl++) {
          g.add(box(0.35, 0.45, 0.35, (fl === 0 ? cgBloom : cgBloom2),
                    cgp * 5.8 + fl * 0.55, 1.05, 2.4));
          g.add(box(0.5, 0.25, 0.5, cgFoliage,
                    cgp * 5.8 + fl * 0.55, 0.85, 2.55));
        }
      }
      /* cross-beam + SNOWLINE-class name panel */
      g.add(box(13.2, 0.45, 0.65, cgWood, 0, 3.15, 0));
      g.add(box(8.5, 1.25, 0.22, cgSign, 0, 3.2, 0.45));
      /* low wing walls with more planters */
      for (var cgw = -1; cgw <= 1; cgw += 2) {
        g.add(box(3.5, 0.85, 0.55, cgPier, cgw * 9.2, 0.42, 1.0));
        g.add(box(2.8, 0.4, 0.9, cgWood, cgw * 9.2, 0.3, 2.2));
        g.add(box(2.5, 0.2, 0.7, cgSoil, cgw * 9.2, 0.55, 2.2));
        g.add(box(0.9, 0.35, 0.9, cgFoliage, cgw * 9.2, 0.85, 2.2));
        g.add(box(0.4, 0.5, 0.4, cgBloom, cgw * 9.2, 1.15, 2.2));
      }
      /* open gate leaves (slightly ajar) */
      g.add(box(0.12, 2.4, 2.8, m(0x505850), -2.2, 1.2, 0.8));
      g.add(box(0.12, 2.4, 2.8, m(0x505850), 2.2, 1.2, 0.8));
      var apronCg = new T.Mesh(new T.PlaneGeometry(20, 18), m(0x6a6255));
      apronCg.rotation.x = -Math.PI / 2;
      apronCg.position.set(0, 0.04, 6);
      g.add(apronCg);

    } else if (archetype === 'inn') {
      /* Highway inn / lodge (Snowline Inn class): two-storey gable mass,
       * porch across the front, parking apron — right of eastbound 542. */
      g.add(box(22, 7.2, 14, m(0xd0c4b0), 0, 3.6, 0));
      g.add(box(24, 0.4, 16, m(0x4a4038), 0, 7.4, 0));
      var innRoof = new T.Mesh(new T.CylinderGeometry(0.01, 14.5, 4.2, 4),
                               m(0x4a4038));
      innRoof.rotation.y = Math.PI / 4;
      innRoof.position.y = 9.6;
      g.add(innRoof);
      /* porch */
      g.add(box(18, 0.3, 4, m(0x4a4038), 0, 3.4, 8));
      for (var ip = -1; ip <= 1; ip += 2) {
        g.add(box(0.28, 3.3, 0.28, m(0x6b563c), ip * 7, 1.65, 9.5));
      }
      g.add(box(2.2, 2.8, 0.2, m(0x3a342c), 0, 1.5, 7.1));
      /* windows */
      for (var iw = -2; iw <= 2; iw++) {
        if (iw === 0) continue;
        g.add(box(1.6, 1.8, 0.12, m(0x2a3848), iw * 3.6, 2.2, 7.05));
        g.add(box(1.6, 1.6, 0.12, m(0x2a3848), iw * 3.6, 5.2, 7.05));
      }
      var apronI = new T.Mesh(new T.PlaneGeometry(28, 14), m(0x5a564c));
      apronI.rotation.x = -Math.PI / 2;
      apronI.position.set(0, 0.04, 10);
      g.add(apronI);

    } else if (archetype === 'waste_facility') {
      /* Warnick waste yard. Douglas: later decades fairly obscured, but the
       * dim entrance to the now-closed facility is still a little visible.
       * Operating form through ~1998; after that only the pull-off + gate
       * gap + heavy vegetation — no active yard silhouette. */
      var closedYard = era.year >= 1999;
      if (!closedYard) {
        var padW = new T.Mesh(new T.PlaneGeometry(40, 28), m(0x6a6658));
        padW.rotation.x = -Math.PI / 2;
        padW.position.set(0, 0.03, -2);
        g.add(padW);
        g.add(box(14, 2.4, 6, m(0x5a5040), -10, 1.0, -8));
        g.add(box(10, 1.8, 5, m(0x4a4840), 8, 0.8, -10));
        g.add(box(8, 1.4, 4, m(0x6a6050), 12, 0.6, 2));
        g.add(box(8, 3.2, 6, m(0x8a8478), -6, 1.6, 6));
        g.add(box(8.6, 0.3, 6.6, m(0x4a4840), -6, 3.3, 6));
        g.add(box(1.4, 2.2, 0.12, m(0x3a342c), -6, 1.2, 9.1));
        g.add(box(3.2, 1.6, 1.8, m(0x4a5058), 4, 0.9, 7));
        g.add(box(2.8, 1.4, 1.6, m(0x3a4048), 8, 0.8, 6.5));
        for (var wp = -1; wp <= 1; wp += 2) {
          g.add(box(0.1, 2.0, 0.1, m(0x505850), wp * 18, 1.0, 10));
          g.add(box(0.1, 2.0, 0.1, m(0x505850), wp * 18, 1.0, -12));
        }
        g.add(box(36, 0.06, 0.06, m(0x707870), 0, 1.9, 10));
        g.add(box(36, 0.06, 0.06, m(0x707870), 0, 1.9, -12));
        g.add(box(0.12, 2.2, 4.5, m(0x505850), 0, 1.1, 10));
        g.add(box(0.16, 4.0, 0.16, m(0x5a5048), 14, 2.0, 11));
        g.add(box(2.6, 1.0, 0.1, m(0xc8c0a8), 14, 3.8, 11));
      } else {
        /* CLOSED / later decades: gravel tongue + faint gate posts in a
         * wall of second-growth — readable as "there used to be a drive"
         * without the yard itself. */
        var dimPad = new T.Mesh(new T.PlaneGeometry(10, 14), m(0x5a5648));
        dimPad.rotation.x = -Math.PI / 2;
        dimPad.position.set(0, 0.03, 4);
        g.add(dimPad);
        /* weathered gate posts — the dim entrance */
        g.add(box(0.22, 1.6, 0.22, m(0x3a3830), -2.4, 0.8, 9.5));
        g.add(box(0.22, 1.4, 0.22, m(0x3a3830), 2.4, 0.7, 9.5));
        g.add(box(0.08, 0.08, 4.6, m(0x2a2820), 0, 1.35, 9.5));   // sagging rail
        /* low dark mass of the old shed half-lost in brush */
        g.add(box(5, 1.8, 4, m(0x3a3832), -3, 0.9, -2));
        /* vegetation screen — dense enough to obscure, not erase the gate */
        for (var vt = 0; vt < 14; vt++) {
          var vth = 5 + (vt % 5) * 1.1;
          var vx = -16 + vt * 2.5 + (vt % 3) * 0.4;
          var vz = -6 + (vt % 4) * 3.2;
          g.add(box(0.28, vth * 0.35, 0.28, m(0x3a2a1c),
                    vx, vth * 0.17, vz));
          var vcr = new T.Mesh(new T.ConeGeometry(vth * 0.32, vth * 0.8, 6),
                               m(0x1a3018));
          vcr.position.set(vx, vth * 0.55, vz);
          g.add(vcr);
        }
        /* roadside brush flanks the entrance gap */
        for (var vb = -1; vb <= 1; vb += 2) {
          for (var vb2 = 0; vb2 < 3; vb2++) {
            var bh = 2.2 + vb2 * 0.6;
            g.add(box(1.2, bh, 1.2, m(0x2a3a22),
                      vb * (4.5 + vb2 * 1.4), bh * 0.5, 8 + vb2 * 0.5));
          }
        }
      }

    } else if (archetype === 'quarry') {
      /* Rock quarry glimpse — cut face, benches, spoils, fence. Meant to be
       * read from the highway at a distance (SR-547 northbound). */
      g.add(box(40, 14, 8, m(0x8a8680), 12, 5, -18));            // rock face
      g.add(box(36, 6, 10, m(0x7a766e), 8, 2, -8));              // lower bench
      g.add(box(20, 3, 14, m(0x6a665e), -6, 1.2, -4));           // spoils
      for (var qf = -1; qf <= 1; qf++) {
        g.add(box(0.12, 2.2, 0.12, m(0x505850), qf * 10, 1.1, 6));
      }
      g.add(box(22, 0.08, 0.08, m(0x707870), 0, 2.1, 6));        // fence wire
      /* small loader silhouette */
      g.add(box(3.5, 1.6, 2.2, m(0xc0a030), -14, 1.2, 2));
      g.add(box(1.2, 2.8, 0.4, m(0xc0a030), -12.5, 2.4, 2));

    } else if (archetype === 'ready_mix') {
      /* COWDEN-CLASS ready-mix / gravel yard on Hannegan (between Bakerview
       * and 542). Silos, bins, apron, parked mixer — NO company marks. */
      g.add(box(28, 0.12, 22, m(0x6a665e), 0, 0.06, -2));          // gravel pad
      g.add(box(10, 4.2, 7, m(0xb8b0a0), -8, 2.1, 4));            // office shed
      g.add(box(11, 0.35, 8, m(0x4a4840), -8, 4.4, 4));
      /* aggregate silos / bins */
      for (var si = 0; si < 3; si++) {
        g.add(box(3.2, 11 + si * 0.8, 3.2, m(0x8a8880),
                  4 + si * 4.2, 5.5 + si * 0.4, -6));
        g.add(box(3.6, 0.4, 3.6, m(0x6a6860),
                  4 + si * 4.2, 11.2 + si * 0.8, -6));
      }
      /* stockpile berms */
      g.add(box(8, 2.4, 6, m(0x9a9080), 12, 1.2, 6));
      g.add(box(7, 1.8, 5, m(0x8a8070), -12, 0.9, -8));
      /* chain-link */
      for (var cf = -1; cf <= 1; cf += 2) {
        g.add(box(0.1, 2.4, 0.1, m(0x505850), cf * 14, 1.2, 10));
        g.add(box(0.1, 2.4, 0.1, m(0x505850), cf * 14, 1.2, -12));
      }
      g.add(box(28, 0.06, 0.06, m(0x707870), 0, 2.35, 10));
      /* parked mixer silhouette (cab + drum) */
      g.add(box(2.4, 2.0, 2.6, m(0xc8b090), -4, 1.4, 8));
      var pdrum = new T.Mesh(new T.CylinderGeometry(0.95, 1.05, 3.6, 10),
                             m(0xc4c0b4));
      pdrum.rotation.z = Math.PI / 2;
      pdrum.rotation.x = -0.2;
      pdrum.position.set(-4, 2.6, 5.2);
      g.add(pdrum);
      /* short blank pole board */
      g.add(box(0.2, 5.5, 0.2, m(0x4a4840), 10, 2.75, 12));
      g.add(box(2.8, 1.0, 0.12, m(0xd0ccc0), 10, 5.6, 12));

    } else if (archetype === 'computer_shop') {
      /* 2nd Time Computers-class — glass shop, short board, apron.
       * Opposite the ready-mix yard on Hannegan (left going north). */
      g.add(box(12, 0.1, 10, m(0x5a5850), 0, 0.05, 1));           // apron
      g.add(box(9, 4.0, 7, m(0xd8d4c8), 0, 2.0, -1));             // box
      g.add(box(9.4, 0.3, 7.4, m(0x3a4048), 0, 4.15, -1));
      g.add(box(8.2, 2.4, 0.12, m(0x2a3840), 0, 2.2, 2.5));       // glass front
      g.add(box(0.18, 4.2, 0.18, m(0x4a4840), -5.5, 2.1, 3.5));   // pole
      g.add(box(2.4, 0.9, 0.12, m(0xe8e4d8), -5.5, 4.0, 3.5));    // blank board

    } else if (archetype === 'hillside_house') {
      /* Private house on a HIGH hill with firs — Jean Clough band at Glacier
       * (10009 Mt Baker Hwy, immediately west of Gallup Creek). No name board.
       * Pad is deliberately tall so the house reads above the highway strip
       * and the village cabins, not flush with the shoulder. */
      var hillBase = 4.8;   /* metres of earth mound above grade */
      g.add(box(28, hillBase, 22, m(0x5a5548), 0, hillBase * 0.5, -4));  // broad mound
      g.add(box(22, 1.4, 16, m(0x6a665e), 0, hillBase + 0.7, -3));      // top pad
      g.add(box(14, 6.2, 11, m(0xd4cbb8), 0, hillBase + 4.5, -3));      // body
      g.add(box(16, 0.4, 13, m(0x4a4038), 0, hillBase + 7.7, -3));      // eaves
      var hipH = new T.Mesh(new T.CylinderGeometry(0.01, 11.5, 3.8, 4),
                            m(0x4a4038));
      hipH.rotation.y = Math.PI / 4;
      hipH.position.set(0, hillBase + 9.6, -3);
      g.add(hipH);
      g.add(box(5, 3.5, 4, m(0xd4cbb8), 0, hillBase + 2.7, 4.5));       // porch
      g.add(box(6, 0.25, 4.5, m(0x4a4038), 0, hillBase + 4.6, 4.5));
      for (var hp = -1; hp <= 1; hp += 2) {
        g.add(box(0.28, 4.2, 0.28, m(0x6b563c),
                  hp * 2.0, hillBase + 2.3, 6.2));
      }
      /* drive cut / retaining step down toward the highway */
      g.add(box(4.5, 1.1, 10, m(0x6a6255), 0, 1.2, 8));
      /* tall fir screen — high hill with trees from the highway */
      for (var hf = 0; hf < 11; hf++) {
        var hth = 14 + (hf % 4) * 1.6;
        var hx = -16 + hf * 3.2;
        var hz = -12 + (hf % 3) * 3.5;
        g.add(box(0.5, hth * 0.38, 0.5, m(0x4a3a2c),
                  hx, hillBase * 0.55 + hth * 0.19, hz));
        var hcr = new T.Mesh(new T.ConeGeometry(hth * 0.30, hth * 0.78, 6),
                             m(0x1e3a1c));
        hcr.position.set(hx, hillBase * 0.55 + hth * 0.58, hz);
        g.add(hcr);
      }
      /* second ring of shorter firs toward the road shoulder */
      for (var hf2 = 0; hf2 < 5; hf2++) {
        var hth2 = 9 + (hf2 % 3) * 1.2;
        var hx2 = -8 + hf2 * 4.0;
        g.add(box(0.4, hth2 * 0.32, 0.4, m(0x4a3a2c),
                  hx2, hillBase * 0.35 + hth2 * 0.16, 6));
        var hcr2 = new T.Mesh(new T.ConeGeometry(hth2 * 0.26, hth2 * 0.72, 6),
                              m(0x244422));
        hcr2.position.set(hx2, hillBase * 0.35 + hth2 * 0.52, 6);
        g.add(hcr2);
      }

    } else if (archetype === 'golf_club') {
      /* Peaceful Valley C.C. class — readable clubhouse + multi-hole course
       * glimpse from the highway. No trade dress; the fairways/greens/flags
       * are the landmark. Laid out lateral so side -1 (left NB on 547) shows
       * course depth away from the road. */
      /* main clubhouse — two storey with pro-shop wing */
      g.add(box(22, 7.2, 14, m(0xe8e0d0), 0, 3.6, 2));
      g.add(box(24, 0.4, 16, m(0x5a5048), 0, 7.5, 2));
      g.add(box(10, 4.5, 8, m(0xe0d8c8), 12, 2.25, 4));         // wing
      g.add(box(11, 0.3, 9, m(0x5a5048), 12, 4.7, 4));
      g.add(box(12, 3.2, 0.2, m(0x2a3840), 0, 2.8, 9.1));        // front glass
      g.add(box(14, 0.3, 4.5, m(0x5a5048), 0, 4.2, 10.5));       // porch
      for (var gc = -1; gc <= 1; gc += 2) {
        g.add(box(0.28, 4.0, 0.28, m(0x8a8070), gc * 5.0, 2.0, 11.5));
      }
      /* balcony rail suggestion */
      g.add(box(10, 0.8, 0.12, m(0xd8d0c0), 0, 5.5, 9.0));
      /* gravel lot + cart barn */
      var lotG = new T.Mesh(new T.PlaneGeometry(28, 18), m(0x6a6255));
      lotG.rotation.x = -Math.PI / 2;
      lotG.position.set(-6, 0.04, 14);
      g.add(lotG);
      g.add(box(10, 3.2, 6, m(0x9a9080), -14, 1.6, 12));
      g.add(box(11, 0.25, 7, m(0x5a6068), -14, 3.35, 12));
      /* practice green near the house */
      var pGreen = new T.Mesh(new T.CircleGeometry(5.5, 14), m(0x2f7a3a));
      pGreen.rotation.x = -Math.PI / 2;
      pGreen.position.set(10, 0.06, 12);
      g.add(pGreen);
      /* main fairway running away from the road */
      var fair = new T.Mesh(new T.PlaneGeometry(36, 70), m(0x3a6a32));
      fair.rotation.x = -Math.PI / 2;
      fair.position.set(8, 0.05, -28);
      g.add(fair);
      /* second fairway angle */
      var fair2 = new T.Mesh(new T.PlaneGeometry(22, 40), m(0x3d7035));
      fair2.rotation.x = -Math.PI / 2;
      fair2.rotation.z = 0.35;
      fair2.position.set(-18, 0.05, -22);
      g.add(fair2);
      /* rough / tree line edges */
      var rough = new T.Mesh(new T.PlaneGeometry(80, 90), m(0x2a5028));
      rough.rotation.x = -Math.PI / 2;
      rough.position.set(0, 0.02, -30);
      g.add(rough);
      rough.renderOrder = -1;
      /* greens with pins */
      function addGreen(gx, gz, flagSide) {
        var gr = new T.Mesh(new T.CircleGeometry(5.8, 14), m(0x2f7a3a));
        gr.rotation.x = -Math.PI / 2;
        gr.position.set(gx, 0.08, gz);
        g.add(gr);
        g.add(box(0.08, 2.8, 0.08, m(0xd8d0c0), gx, 1.4, gz));
        g.add(box(0.95, 0.55, 0.05, m(0xc04040), gx + 0.4 * flagSide, 2.6, gz));
      }
      addGreen(12, -48, 1);
      addGreen(-8, -38, -1);
      addGreen(18, -22, 1);
      /* bunkers */
      function addTrap(tx, tz, r) {
        var trp = new T.Mesh(new T.CircleGeometry(r, 10), m(0xc2b48a));
        trp.rotation.x = -Math.PI / 2;
        trp.position.set(tx, 0.07, tz);
        g.add(trp);
      }
      addTrap(6, -42, 2.6);
      addTrap(16, -46, 2.2);
      addTrap(-4, -20, 2.4);
      /* tee boxes */
      g.add(box(4, 0.15, 3, m(0x4a8a3a), -6, 0.12, 6));
      g.add(box(4, 0.15, 3, m(0x4a8a3a), 4, 0.12, 5));
      /* cart path */
      var path = new T.Mesh(new T.PlaneGeometry(2.4, 55), m(0x6a6255));
      path.rotation.x = -Math.PI / 2;
      path.position.set(-4, 0.06, -20);
      g.add(path);
      /* firs lining the far fairway */
      for (var gt = 0; gt < 12; gt++) {
        var gth = 10 + (gt % 4) * 1.5;
        var gtx = -28 + (gt % 3) * 3;
        var gtz = -10 - gt * 4.5;
        g.add(box(0.4, gth * 0.35, 0.4, m(0x4a3a2c), gtx, gth * 0.17, gtz));
        var gcr = new T.Mesh(new T.ConeGeometry(gth * 0.28, gth * 0.75, 6),
                             m(0x1e3a1c));
        gcr.position.set(gtx, gth * 0.55, gtz);
        g.add(gcr);
      }
      for (var gt2 = 0; gt2 < 8; gt2++) {
        var gth2 = 9 + (gt2 % 3) * 1.4;
        g.add(box(0.4, gth2 * 0.35, 0.4, m(0x4a3a2c),
                  22, gth2 * 0.17, -8 - gt2 * 5));
        var gcr2 = new T.Mesh(new T.ConeGeometry(gth2 * 0.26, gth2 * 0.72, 6),
                              m(0x244422));
        gcr2.position.set(22, gth2 * 0.55, -8 - gt2 * 5);
        g.add(gcr2);
      }

    } else if (archetype === 'pottery_workshop') {
      /* Cloudy Mountain Pottery class — rural junction workshop at South Pass
       * (7202 S Pass Rd). Gable studio, kiln stack, drying racks, yard.
       * Named board only if caller passes a name. */
      g.add(box(14, 5.2, 12, m(0xc8bca8), 0, 2.6, 0));
      g.add(box(15.5, 0.4, 13.5, m(0x5a4030), 0, 5.4, 0));
      var potG = new T.Mesh(new T.CylinderGeometry(0.01, 9.5, 3.6, 4),
                            m(0x5a4030));
      potG.rotation.y = Math.PI / 4;
      potG.position.y = 7.2;
      g.add(potG);
      /* gallery lean-to */
      g.add(box(8, 3.4, 6, m(0xd0c4b0), -9, 1.7, 4));
      g.add(box(9, 0.25, 7, m(0x5a4030), -9, 3.5, 4));
      /* kiln / chimney — the tall tell from the highway */
      g.add(box(3.0, 6.5, 3.0, m(0x8a6a58), 8.5, 3.25, -3));
      g.add(box(2.0, 4.0, 2.0, m(0x6a5040), 8.5, 8.2, -3));
      g.add(box(2.4, 0.4, 2.4, m(0x4a4038), 8.5, 10.3, -3));
      /* drying racks */
      for (var rk = 0; rk < 4; rk++) {
        g.add(box(0.12, 1.8, 0.12, m(0x5a5040), -8 + rk * 1.0, 0.9, 7.5));
        g.add(box(0.12, 1.8, 0.12, m(0x5a5040), -8 + rk * 1.0, 0.9, 9.5));
        g.add(box(1.0, 0.08, 2.2, m(0xb0a090), -8 + rk * 1.0, 1.5, 8.5));
      }
      g.add(box(8, 2.2, 0.15, m(0x3a4848), 0, 2.2, 6.1));        // window band
      g.add(box(2.4, 2.8, 0.2, m(0x4a4038), -2, 1.4, 6.15));     // door
      var apronP = new T.Mesh(new T.PlaneGeometry(22, 14), m(0x6a6255));
      apronP.rotation.x = -Math.PI / 2;
      apronP.position.set(0, 0.04, 8);
      g.add(apronP);
      /* a couple of firs so it reads as foothills not strip-mall */
      for (var pf = 0; pf < 3; pf++) {
        var pth = 8 + pf * 1.5;
        g.add(box(0.35, pth * 0.35, 0.35, m(0x4a3a2c),
                  -12 + pf * 2, pth * 0.17, -8));
        var pcr = new T.Mesh(new T.ConeGeometry(pth * 0.26, pth * 0.72, 6),
                             m(0x1e3a1c));
        pcr.position.set(-12 + pf * 2, pth * 0.55, -8);
        g.add(pcr);
      }

    } else if (archetype === 'bridge' || archetype === 'bridge_narrow') {
      /* A creek crossing. Douglas named Cornell, Boulder, Gallup and Glacier
       * creeks, and the WARNICK bridge at MP 30-31 with the specific
       * instruction to "model how annoyingly narrow that bridge is."
       *
       * That narrowness is a GAMEPLAY feature rather than decoration. A narrow
       * deck forces a real line through the crossing and punishes a wide
       * entry, which is exactly what the real one does to anyone who takes it
       * casually. `bridge_narrow` pulls the rails in to roughly a lane and a
       * half; a standard crossing sits comfortably wider than the carriageway.
       *
       * Bridge decks also lose heat from beneath and glaze before the road
       * either side of them -- the kernel's black-ice model already knows
       * that, and these are what make it visible. */
      var narrow = archetype === 'bridge_narrow';
      var halfW = narrow ? 4.1 : 6.4;      // metres from centreline to rail
      var span = narrow ? 17 : 26;
      var deckM = m(0x5a5a58);
      var railM = m(narrow ? 0x8a8378 : 0x9aa0a2);

      // the deck, slightly proud of the road so it reads as a structure
      g.add(box(halfW * 2, 0.34, span, deckM, 0, -0.18, 0));

      /* the rails. An older era gets timber posts and a rubbed rail; the
       * modern one gets galvanised steel. Either way they are the thing the
       * player is threading between. */
      var timber = era.decade <= 1975;
      for (var bs = -1; bs <= 1; bs += 2) {
        g.add(box(0.16, timber ? 0.62 : 0.42, span, railM,
                  bs * halfW, timber ? 0.66 : 0.78, 0));
        var posts = Math.max(3, Math.round(span / 3.2));
        for (var bp = 0; bp < posts; bp++) {
          var bz = -span / 2 + (bp + 0.5) * (span / posts);
          g.add(box(0.15, 1.05, 0.15, railM, bs * halfW, 0.35, bz));
        }
      }

      /* the abutments, so the deck is carried rather than floating */
      for (var ab = -1; ab <= 1; ab += 2) {
        g.add(box(halfW * 2 + 0.6, 1.8, 1.1, m(0x6d6a63),
                  0, -1.15, ab * (span / 2 + 0.4)));
      }

    } else if (archetype === 'side_road') {
      // the turn-off itself: a short apron of asphalt leaving the highway
      var spur = new T.Mesh(new T.PlaneGeometry(7, 30), m(0x424140));
      spur.rotation.x = -Math.PI / 2;
      spur.position.set(0, 0.07, -16);
      g.add(spur);
      var flare = new T.Mesh(new T.PlaneGeometry(16, 8), m(0x424140));
      flare.rotation.x = -Math.PI / 2;
      flare.position.set(0, 0.07, -3);
      g.add(flare);

    } else if (archetype === 'mink_ranch') {
      /* A MINK RANCH (Douglas, 2026-09-18): the long low open-sided sheds in
       * parallel rows that every fur farm in the county had -- a roof on
       * posts over a double row of cages, forty metres long, stepped back
       * from the highway across the field, with the feed house at the end.
       * Local +Z is the road side; rows run parallel to the road. */
      var mkRoof = m(0x4a4a46), mkPost = m(0x5a4a3a), mkFascia = m(0x8a8474), mkCage = m(0x6e6a60);
      for (var mr = 0; mr < 5; mr++) {
        var shed = new T.Group();
        shed.add(box(40, 0.25, 4.6, mkRoof, 0, 2.5, 0));
        shed.add(box(40, 0.6, 0.15, mkFascia, 0, 2.05, -2.2));
        shed.add(box(40, 0.6, 0.15, mkFascia, 0, 2.05, 2.2));
        for (var mpst = -18; mpst <= 18; mpst += 6) {
          shed.add(box(0.16, 2.4, 0.16, mkPost, mpst, 1.2, -2.1));
          shed.add(box(0.16, 2.4, 0.16, mkPost, mpst, 1.2, 2.1));
        }
        shed.add(box(38, 0.9, 3.4, mkCage, 0, 0.5, 0));
        shed.position.set(0, 0, -34 + mr * 9);
        g.add(shed);
      }
      g.add(box(10, 3.2, 7, m(0xd6cfbe), 26, 1.6, -12));          /* feed house */
      g.add(box(10.6, 0.3, 7.6, roof, 26, 3.35, -12));
      g.add(box(0.12, 1.4, 0.12, mkPost, -24, 0.7, 6));           /* gate posts at the field edge */
      g.add(box(0.12, 1.4, 0.12, mkPost, -20, 0.7, 6));

    } else if (archetype === 'open_field') {
      // deliberately empty. A gap in the built frontage is a landmark too.
      var mow = new T.Mesh(new T.PlaneGeometry(70, 60), m(0x53702f));
      mow.rotation.x = -Math.PI / 2;
      mow.position.y = 0.05;
      g.add(mow);

    } else if (archetype === 'parking_lot') {
      /* Highway-frontage lot (Nugent's left-westbound apron class): deep
       * asphalt, two rows of stalls, entrance curb cuts, a couple of
       * light poles — reads as parking, not empty field. */
      var pav = new T.Mesh(new T.PlaneGeometry(52, 40), m(0x3a3936));
      pav.rotation.x = -Math.PI / 2;
      pav.position.set(0, 0.05, 4);
      g.add(pav);
      /* entry throats toward the highway (local +Z = road side of place mesh) */
      for (var ent = -1; ent <= 1; ent += 2) {
        g.add(box(6.5, 0.12, 4, m(0x4a4844), ent * 14, 0.08, 22));
      }
      for (var ps = 0; ps < 14; ps++) {
        var stall = new T.Mesh(new T.PlaneGeometry(0.18, 5.2), m(0xd0ccc0));
        stall.rotation.x = -Math.PI / 2;
        stall.position.set(-20 + ps * 3.05, 0.08, -4);
        g.add(stall);
        var stall2 = stall.clone();
        stall2.position.z = 8;
        g.add(stall2);
      }
      /* aisle stripe */
      var aisle = new T.Mesh(new T.PlaneGeometry(48, 0.25), m(0xc8c4b8));
      aisle.rotation.x = -Math.PI / 2;
      aisle.position.set(0, 0.09, 2);
      g.add(aisle);
      for (var lp = -1; lp <= 1; lp += 2) {
        g.add(box(0.22, 7.5, 0.22, m(0x8a8f92), lp * 18, 3.75, 0));
        g.add(box(1.8, 0.35, 0.6, m(0xe8e4d0), lp * 18, 7.6, 0));
      }

    } else if (archetype === 'iga_store') {
      /* DODSON'S IGA ONLY — era-gated by place open/close (1955–2006).
       *
       * Do not assign this archetype to the later corner market. The full
       * frontage (canopy, glass wall, cart corral, front-wall safe) is the
       * Dodson's decade tell; after close the pad uses ordinary `store`.
       *
       * What reads from westbound 542: continuous front glass under a deep
       * cantilever canopy, wide box set BACK behind a parking apron, cart
       * corral, pole sign, and the wall safe Douglas named (robbed → closed). */
      /* front parking apron between highway and building */
      var apron = new T.Mesh(new T.PlaneGeometry(44, 22), m(0x3a3936));
      apron.rotation.x = -Math.PI / 2;
      apron.position.set(0, 0.05, 14);
      g.add(apron);
      for (var as = 0; as < 10; as++) {
        var aSt = new T.Mesh(new T.PlaneGeometry(0.16, 4.8), m(0xc8c4b8));
        aSt.rotation.x = -Math.PI / 2;
        aSt.position.set(-16 + as * 3.5, 0.08, 16);
        g.add(aSt);
      }
      /* the store box — wider and deeper than a roadside diner */
      g.add(box(28, 5.4, 16, m(0xd8d2c4), 0, 2.7, -2));
      g.add(box(29.2, 0.45, 17.2, m(0x5a6068), 0, 5.55, -2));
      /* parapet strip for the board */
      g.add(box(28.5, 1.1, 0.4, m(0xc0b8a8), 0, 6.2, 6.2));
      /* continuous front glazing */
      g.add(box(24, 2.8, 0.18, m(0x2a4058), 0, 2.6, 6.15));
      /* mullions */
      for (var mul = -3; mul <= 3; mul++) {
        g.add(box(0.12, 2.8, 0.2, m(0xb8b0a0), mul * 3.4, 2.6, 6.25));
      }
      /* deep front canopy over the walk */
      g.add(box(30, 0.28, 5.5, m(0x4a5058), 0, 4.0, 8.5));
      for (var cn = -1; cn <= 1; cn += 2) {
        g.add(box(0.28, 3.9, 0.28, m(0x8a8f92), cn * 12, 1.95, 10.2));
        g.add(box(0.28, 3.9, 0.28, m(0x8a8f92), cn * 5, 1.95, 10.2));
      }
      /* entry recess */
      g.add(box(4.5, 3.2, 0.2, m(0x1a2838), 0, 2.0, 6.3));
      g.add(box(5.2, 0.25, 2.4, m(0x4a5058), 0, 3.7, 7.4));
      /* cart corral */
      g.add(box(5.5, 1.2, 3.5, m(0x6a7068), -11, 0.6, 11));
      g.add(box(5.7, 0.12, 0.12, m(0x8a8f92), -11, 1.25, 9.3));
      g.add(box(5.7, 0.12, 0.12, m(0x8a8f92), -11, 1.25, 12.7));
      /* loading dock / back lean-to */
      g.add(box(10, 3.6, 6, m(0xb8b0a0), 12, 1.8, -10));
      g.add(box(10.5, 0.3, 6.5, m(0x5a6068), 12, 3.7, -10));
      /* FRONT-WALL SAFE — always on this archetype (Dodson's exclusive). */
      g.add(box(0.9, 1.1, 0.55, m(0x4a4e52), -8.5, 1.4, 6.5));
      g.add(box(0.7, 0.15, 0.15, m(0x2a2c30), -8.5, 1.55, 6.8));
      g.add(box(0.25, 0.25, 0.12, m(0x1a1c20), -8.5, 1.2, 6.8));
      /* light poles on the apron */
      for (var il = -1; il <= 1; il += 2) {
        g.add(box(0.2, 6.5, 0.2, m(0x8a8f92), il * 16, 3.25, 18));
        g.add(box(1.5, 0.3, 0.5, m(0xe8e4d0), il * 16, 6.6, 18));
      }

    } else if (archetype === 'casino') {
      // wide low box, deep porte-cochere, and a very large lit sign
      // (Deming-class single-storey — not a hotel tower)
      g.add(box(30, 6.5, 16, wall, 0, 3.25, 0));
      g.add(box(30.8, 0.5, 16.8, roof, 0, 6.7, 0));
      g.add(box(13, 0.6, 8, roof, 0, 5.4, 11));          // canopy
      for (var cp = -1; cp <= 1; cp += 2) {
        g.add(box(0.5, 5.1, 0.5, m(0xb0aca4), cp * 5.5, 2.55, 14));
      }
      /* neutral pylon — not chain red; Deming era board mass only */
      var pylon = box(4.5, 9, 0.6, m(0xc8b8a0), 0, 8.0, 20);
      g.add(pylon);
      g.add(box(0.9, 8, 0.9, m(0x8a8f92), 0, 4.0, 20));

    } else if (archetype === 'casino_resort') {
      /* Freeway-visible tribal casino resort (Tulalip / Skagit class).
       * What you actually see from I-5: hotel tower + low casino podium +
       * porte-cochere + parking sea + tall pylon. Archetype only — no logos,
       * no neon brand colours. */
      var cw = m(0xc4b8a4);           /* warm stone / cream body */
      var cg = m(0x2a3848);           /* glass */
      var cr = m(0x3a3830);
      var cmetal = m(0x9aa0a4);
      var casp = m(0x3c3b39);
      /* casino podium — long low gaming hall */
      g.add(box(56, 9.0, 36, cw, 0, 4.5, 0));
      g.add(box(57.2, 0.55, 37.2, cr, 0, 9.2, 0));
      g.add(box(40, 4.5, 0.35, cg, 0, 4.0, 18.2));
      /* porte-cochere toward the freeway */
      g.add(box(22, 0.5, 14, cr, 0, 7.2, 28));
      for (var ccp = -1; ccp <= 1; ccp += 2) {
        g.add(box(0.6, 7.0, 0.6, cmetal, ccp * 9, 3.5, 30));
      }
      /* hotel tower — the silhouette that reads at 70 mph */
      g.add(box(22, 42, 20, cw, -8, 21, -8));
      g.add(box(22.8, 0.6, 20.8, cr, -8, 42.3, -8));
      for (var fl = 0; fl < 10; fl++) {
        g.add(box(20, 1.8, 0.25, cg, -8, 6 + fl * 3.5, 2.1));
        g.add(box(20, 1.8, 0.25, cg, -8, 6 + fl * 3.5, -18.1));
      }
      /* mechanical crown */
      g.add(box(10, 3.5, 8, m(0x6a6860), -8, 44.5, -8));
      /* parking field between complex and freeway */
      var cLot = new T.Mesh(new T.PlaneGeometry(120, 80), casp);
      cLot.rotation.x = -Math.PI / 2;
      cLot.position.set(8, 0.04, 48);
      g.add(cLot);
      for (var clp = -2; clp <= 2; clp++) {
        g.add(box(0.28, 9.5, 0.28, cmetal, clp * 18, 4.75, 55));
        g.add(box(2.2, 0.2, 0.35, cmetal, clp * 18, 9.5, 55));
      }
      /* tall freeway pylon — cream mass, not brand red */
      g.add(box(0.8, 22, 0.8, cmetal, 28, 11, 62));
      g.add(box(7.5, 8, 0.55, m(0xd8d0c0), 28, 20, 62));
      /* secondary low wing (restaurant / events) */
      g.add(box(28, 7.0, 18, cw, 32, 3.5, -6));
      g.add(box(28.8, 0.45, 18.8, cr, 32, 7.2, -6));

    } else if (archetype === 'market') {
      /* The reduced presence Douglas asked for: a small building sitting on a
       * site that used to carry something much larger, with the old apron
       * still spread around it. The empty asphalt is the point. */
      g.add(box(13, 4.2, 9, wall, 0, 2.1, 0));
      g.add(box(13.8, 0.4, 9.8, roof, 0, 4.3, 0));
      g.add(box(11, 1.9, 0.15, m(0x2a3840), 0, 2.2, 4.6));
      var lot = new T.Mesh(new T.PlaneGeometry(34, 26), m(0x3f3e3c));
      lot.rotation.x = -Math.PI / 2;
      lot.position.set(0, 0.05, 6);
      g.add(lot);

    } else if (archetype === 'bigbox') {
      g.add(box(44, 8.5, 26, wall, 0, 4.25, 0));
      g.add(box(44.8, 0.5, 26.8, roof, 0, 8.7, 0));
      g.add(box(20, 3.0, 0.3, m(0x2a3840), 0, 3.0, 13.2));
      g.add(box(0.9, 12, 0.9, m(0x8a8f92), -24, 6, 16));
      g.add(box(5, 3.5, 0.5, m(0xd8d4c8), -24, 12.5, 16));

    } else if (archetype === 'outdoor_box') {
      /* Freeway-front outdoor mega-outfitter (Quil Ceda / Exit 200 west class).
       * Huge low warehouse + deep entry porch + flag cluster + sea of parking.
       * Archetype only — no chain colours, no board marks. */
      var ox = m(0x6a6558);           /* earthy barn/outfitter body, not brand */
      var orf = m(0x3a3830);
      var ogl = m(0x2a3840);
      var oasp = m(0x3f3e3c);
      g.add(box(72, 11.0, 42, ox, 0, 5.5, 0));
      g.add(box(73.2, 0.6, 43.2, orf, 0, 11.2, 0));
      /* deep entry porch / canopy facing the highway */
      g.add(box(28, 0.45, 12, orf, 0, 6.8, 28));
      for (var op = -1; op <= 1; op += 2) {
        g.add(box(0.55, 6.8, 0.55, m(0x8a8f92), op * 12, 3.4, 30));
      }
      g.add(box(24, 4.2, 0.35, ogl, 0, 3.8, 21.2));
      /* side loading wing */
      g.add(box(18, 8.0, 22, ox, -48, 4.0, -4));
      g.add(box(18.6, 0.45, 22.6, orf, -48, 8.2, -4));
      /* apron + parking field between store and freeway */
      var oLot = new T.Mesh(new T.PlaneGeometry(110, 70), oasp);
      oLot.rotation.x = -Math.PI / 2;
      oLot.position.set(0, 0.04, 42);
      g.add(oLot);
      /* light poles over the lot */
      for (var ol = -2; ol <= 2; ol++) {
        g.add(box(0.28, 9.0, 0.28, m(0x8a8f92), ol * 18, 4.5, 48));
        g.add(box(2.4, 0.2, 0.35, m(0x8a8f92), ol * 18, 9.0, 48));
      }
      /* flag / pole cluster at the frontage — the freeway tell */
      for (var ofl = -1; ofl <= 1; ofl++) {
        g.add(box(0.22, 14, 0.22, m(0x9aa0a4), ofl * 4.5, 7.0, 58));
      }
      g.add(box(0.7, 16, 0.7, m(0x8a8f92), -38, 8.0, 52));
      g.add(box(6.5, 4.0, 0.45, m(0xd0ccc0), -38, 14.5, 52));

    } else if (archetype === 'strip_mall') {
      /* Multi-bay power-center strip: continuous parapet, glass bays, shared apron */
      var sw = m(0xc8c2b4);
      var sr = m(0x3f4a45);
      g.add(box(52, 6.2, 16, sw, 0, 3.1, 0));
      g.add(box(53, 0.55, 17, sr, 0, 6.45, 0));
      /* bay glass fronts */
      for (var sb = -2; sb <= 2; sb++) {
        g.add(box(8.5, 3.2, 0.22, m(0x2a3840), sb * 9.5, 2.4, 8.2));
        g.add(box(0.35, 5.8, 0.35, m(0x8a8f92), sb * 9.5 + 4.5, 2.9, 8.0));
      }
      /* shared canopy */
      g.add(box(50, 0.3, 4.5, sr, 0, 4.6, 10.5));
      var sLot = new T.Mesh(new T.PlaneGeometry(64, 28), m(0x3f3e3c));
      sLot.rotation.x = -Math.PI / 2;
      sLot.position.set(0, 0.04, 20);
      g.add(sLot);
      g.add(box(0.55, 10, 0.55, m(0x8a8f92), -28, 5.0, 22));
      g.add(box(4.2, 2.8, 0.4, m(0xd8d4c8), -28, 10.5, 22));

    } else if (archetype === 'bizpark') {
      for (var bp = 0; bp < 3; bp++) {
        g.add(box(16, 5.0, 11, wall, (bp - 1) * 20, 2.5, bp * 3));
        g.add(box(16.6, 0.4, 11.6, roof, (bp - 1) * 20, 5.2, bp * 3));
      }

    } else if (archetype === 'grocery') {
      g.add(box(30, 6.0, 20, wall, 0, 3.0, 0));
      g.add(box(30.8, 0.5, 20.8, roof, 0, 6.2, 0));
      g.add(box(16, 2.6, 0.25, m(0x2a3840), 0, 2.6, 10.2));

    } else if (archetype === 'trail_stairs') {
      /* HORSESHOE BEND TRAIL, the riverbank stair (v6.84).
       *
       * Douglas named it: the walking trail directly opposite Douglas Fir
       * Campground at the bridge, MP 35.8, on the SOUTH bank -- "right hand
       * side as one travels toward the ski area" and "left side as you go
       * towards bellingham" are the same bank, which is how the siting was
       * cross-checked.
       *
       * THE SPEC IS A DURATION, WHICH IS THE USEFUL KIND. "almost 35-40
       * seconds to walk down slowly, thats how tall the wood steps are."
       * A slow, careful descent of a wet timber stair is around 0.7-0.9 m of
       * drop per second, so 35-40 s is roughly 26-34 m. DROP is set at 30 m,
       * the middle of that, and Douglas's point stands: the BRIDGE has to be
       * tall enough to accommodate it. The DEM already cuts to -115 m at
       * lateral 90 here, so there is real ravine to descend into.
       *
       * Built as flights and landings rather than one ramp, because that is
       * what makes a stair read as a stair from a moving vehicle: the eye
       * catches the horizontal landings breaking the diagonal. Timber
       * throughout with a wood guardrail on the open side, and gravel at the
       * top and on the landings, exactly as described. */
      var DROP = 30, FLIGHTS = 9;
      var risePer = DROP / FLIGHTS;         /* ~3.3 m of fall per flight */
      var runPer = 4.6;                     /* horizontal per flight      */
      var wood = m(0x6b5540), woodDk = m(0x4e3f30), rail = m(0x7a6349);
      var gravel = m(0x9a958c);
      /* gravel apron + trailhead landing at the road */
      g.add(box(7.0, 0.18, 5.5, gravel, 0, 0.09, 0));
      /* the trailhead board, low and brown, facing the road */
      g.add(box(0.22, 1.5, 0.22, woodDk, -2.0, 0.75, 2.2));
      g.add(box(0.22, 1.5, 0.22, woodDk, -0.6, 0.75, 2.2));
      g.add(box(1.9, 1.1, 0.10, m(0x5a4a34), -1.3, 1.75, 2.2));
      var yy = 0, zz = 0;
      for (var fl = 0; fl < FLIGHTS; fl++) {
        var stepsN = 7;
        var stepRise = risePer / stepsN, stepRun = runPer / stepsN;
        for (var sN = 0; sN < stepsN; sN++) {
          yy -= stepRise; zz -= stepRun;
          /* tread: a timber plank, slightly proud of the riser */
          g.add(box(2.1, 0.14, stepRun * 0.92, wood, 0, yy, zz));
          /* riser board behind it, darker, so the flight has depth */
          g.add(box(2.0, stepRise * 0.9, 0.10, woodDk,
                    0, yy + stepRise * 0.45, zz - stepRun * 0.46));
        }
        /* gravel landing between flights -- and the turn that makes it a
         * switchback trail rather than a ladder */
        zz -= 1.3;
        g.add(box(2.6, 0.16, 2.4, gravel, 0, yy - 0.02, zz));
        /* GUARDRAIL: posts every flight, top rail spanning the flight. The
         * rail is on the open/downhill side, which is the whole reason it
         * exists on a bank like this. */
        g.add(box(0.16, 1.05, 0.16, rail, 1.15, yy + 0.5, zz + 1.0));
        g.add(box(0.16, 1.05, 0.16, rail, -1.15, yy + 0.5, zz + 1.0));
        var span = new T.Mesh(BOXGEO(0.12, 0.12, runPer + 1.4), rail);
        span.position.set(1.15, yy + risePer * 0.5 + 1.0, zz + runPer * 0.5 + 1.0);
        span.rotation.x = Math.atan2(risePer, runPer);
        g.add(span);
        var span2 = span.clone(); span2.position.x = -1.15; g.add(span2);
      }
      /* the bottom: a gravel bar at the water's edge */
      g.add(box(4.2, 0.2, 3.4, gravel, 0, yy - 0.1, zz - 2.2));

    } else if (archetype === 'carwash') {
      // bay building with the long canopy and the vacuum island
      g.add(box(14, 4.0, 8, wall, 0, 2.0, 0));
      g.add(box(14.8, 0.4, 8.8, roof, 0, 4.2, 0));
      for (var bd = -1; bd <= 1; bd += 2) {
        g.add(box(3.6, 3.2, 0.2, m(0x1c2228), bd * 3.6, 1.6, 4.1));
      }
      g.add(box(9, 0.3, 5, roof, 0, 3.6, 8));
      for (var vc = -1; vc <= 1; vc += 2) {
        g.add(box(0.5, 1.6, 0.5, m(0xd0453a), vc * 3, 0.8, 9));
      }

    } else if (archetype === 'fastfood') {
      // small pad with a drive-thru lane wrapping one side
      g.add(box(12, 4.0, 10, wall, 0, 2.0, 0));
      g.add(box(12.8, 0.5, 10.8, roof, 0, 4.2, 0));
      g.add(box(9, 2.2, 0.2, m(0x2a3840), 0, 2.2, 5.1));
      var lane = new T.Mesh(new T.PlaneGeometry(5, 20), m(0x3f3e3c));
      lane.rotation.x = -Math.PI / 2;
      lane.position.set(-9, 0.05, 0);
      g.add(lane);
      g.add(box(1.2, 2.0, 0.3, m(0xd8d4c8), -9, 1.6, 6));

    } else if (archetype === 'chapel') {
      /* Country church / St Peter's form: white clapboard nave, steeper
       * gable, short steeple, entry porch, gravel lot. Reads as a church
       * from the highway without any denomination marking. */
      var naveW = 14, naveH = 6.2, naveD = 22;
      g.add(box(naveW, naveH, naveD, m(0xf0ebe0), 0, naveH / 2, 0));
      /* pitched roof as two slabs */
      g.add(box(naveW + 1.2, 0.35, naveD + 1.2, m(0x4a4038), 0, naveH + 0.1, 0));
      var gableL = new T.Mesh(BOXGEO(naveD + 0.4, 0.2, 9.5), m(0x4a4038));
      gableL.rotation.z = 0.55; gableL.rotation.y = Math.PI / 2;
      gableL.position.set(-3.2, naveH + 1.8, 0); g.add(gableL);
      var gableR = gableL.clone(); gableR.rotation.z = -0.55;
      gableR.position.x = 3.2; g.add(gableR);
      /* steeple */
      g.add(box(2.8, 3.2, 2.8, m(0xf0ebe0), 0, naveH + 2.8, -naveD * 0.15));
      g.add(box(3.2, 0.25, 3.2, m(0x4a4038), 0, naveH + 4.5, -naveD * 0.15));
      g.add(box(0.15, 2.4, 0.15, m(0x8a8070), 0, naveH + 5.8, -naveD * 0.15));
      /* entry porch */
      g.add(box(6, 0.3, 4, m(0x4a4038), 0, 3.6, naveD / 2 + 1.5));
      for (var pc = -1; pc <= 1; pc += 2) {
        g.add(box(0.35, 3.4, 0.35, m(0xe8e4d8), pc * 2.4, 1.7, naveD / 2 + 2.8));
      }
      g.add(box(2.0, 3.0, 0.25, m(0x3a342c), 0, 1.5, naveD / 2 + 0.2));
      /* side windows */
      for (var cw = 0; cw < 4; cw++) {
        g.add(box(1.6, 2.4, 0.12, m(0x2a3848),
                  naveW / 2 + 0.05, 3.0, -6 + cw * 4.2));
        g.add(box(1.6, 2.4, 0.12, m(0x2a3848),
                  -naveW / 2 - 0.05, 3.0, -6 + cw * 4.2));
      }
      var lotC = new T.Mesh(new T.PlaneGeometry(28, 18), m(0x6a6255));
      lotC.rotation.x = -Math.PI / 2;
      lotC.position.set(0, 0.04, naveD / 2 + 6);
      g.add(lotC);

    } else if (archetype === 'church_dome') {
      g.add(box(15, 5.0, 15, wall, 0, 2.5, 0));
      var dome = new T.Mesh(new T.SphereGeometry(5.2, 14, 8,
                                                 0, Math.PI * 2, 0, Math.PI / 2),
                            m(0x9a8f5e));
      dome.position.y = 5.0;
      g.add(dome);
      g.add(box(0.35, 2.2, 0.35, m(0x9a8f5e), 0, 11, 0));

    } else if (archetype === 'clinic') {
      g.add(box(22, 6.5, 14, wall, 0, 3.25, 0));
      g.add(box(22.8, 0.4, 14.8, roof, 0, 6.7, 0));
      for (var cw = 0; cw < 7; cw++) {
        g.add(box(2.0, 3.4, 0.2, m(0x2a3840), -9 + cw * 3.0, 3.4, 7.1));
      }

    } else if (archetype === 'supermarket') {
      /* Cost Cutter → Food Pavilion succession: SIZE is the era tell.
       * Early = smaller box; 1992+ = bigger pad + deeper canopy. */
      var lateG = era.year >= 1992;
      var gw = lateG ? 44 : 28, gd = lateG ? 30 : 22;
      g.add(box(gw, 7.4, gd, wall, 0, 3.7, 0));
      g.add(box(gw + 0.8, 0.6, gd + 0.8, roof, 0, 7.7, 0));
      g.add(box(gw * 0.86, 4.6, 0.25, m(0x2a3848), 0, 3.1, -gd * 0.5));
      g.add(box(gw * 0.9, 0.35, 3.4, roof, 0, 5.75, -gd * 0.5 - 1.6));
      g.add(box(4.6, 4.6, 0.3, m(0x8a8478), -gw * 0.30, 2.3, -gd * 0.5 - 0.3));
      var gapron = new T.Mesh(new T.PlaneGeometry(lateG ? 62 : 42, lateG ? 40 : 30),
                              m(0x3f3e3c));
      gapron.rotation.x = -Math.PI / 2;
      gapron.position.set(0, 0.04, -gd * 0.5 - 14);
      g.add(gapron);
      for (var gt = -1; gt <= 1; gt++) {
        g.add(box(2.6, 2.4, 5.0, m(0x8a8478), gt * 12, 1.2, -gd * 0.5 - 12));
      }

    } else if (archetype === 'realtor_aframe') {
      /* Little commercial A-frame on the SKEW — the form + 34° is the memory.
       * A.R.E. Realty class on SR-20 (Douglas). 1965+; before that bare ground.
       * No trade dress — shape and skew only. */
      if (era.year < 1965) {
        /* leave empty so early eras read bare corner */
      } else {
        var ag = new T.Group();
        var aw = 7.2, ad = 9.0, ah = 6.8;
        /* steep roof-walls meeting at the ridge */
        var aL = new T.Mesh(BOXGEO(ad, 0.28, ah * 1.15), m(0x4a3a2c));
        aL.rotation.z = 0.95; aL.rotation.y = Math.PI / 2;
        aL.position.set(-aw * 0.22, ah * 0.48, 0); ag.add(aL);
        var aR = aL.clone(); aR.rotation.z = -0.95;
        aR.position.x = aw * 0.22; ag.add(aR);
        /* glazed gable end facing the angle */
        ag.add(box(0.2, ah * 0.72, aw * 0.9, m(0x2a3848), 0, ah * 0.42, ad * 0.48));
        ag.add(box(aw * 0.7, 0.25, 1.8, roof, 0, 2.4, ad * 0.55));
        /* tiny floor pad */
        var aPad = new T.Mesh(new T.PlaneGeometry(14, 14), m(0x6a6255));
        aPad.rotation.x = -Math.PI / 2; aPad.position.y = 0.04; ag.add(aPad);
        /* THE SKEW — only building that rotates; catches the eye on a square strip */
        ag.rotation.y = 0.59;   // ~34 degrees
        g.add(ag);
      }

    } else if (archetype === 'pharmacy') {
      /* Standalone drugstore pad with drive-through corner — late-90s+ type.
       * Douglas: "recently" the pharmacy (near the Cost Cutter strip).
       * Archetype only; no chain colours. Absent before 1997. */
      if (era.year < 1997) {
        /* bare lot era — no building */
      } else {
        var pw = 26, pd = 22;
        g.add(box(pw, 6.6, pd, wall, 0, 3.3, 0));
        g.add(box(pw + 0.8, 0.6, pd + 0.8, roof, 0, 6.9, 0));
        /* raised parapet corner these pads all wear */
        g.add(box(9.0, 1.8, 9.0, wall, -pw * 0.34, 7.8, -pd * 0.34));
        g.add(box(pw * 0.62, 3.7, 0.25, m(0x2a3848), 0, 2.75, -pd * 0.5));
        /* drive-through lane + canopy on one corner */
        var pLane = new T.Mesh(new T.PlaneGeometry(4.0, pd + 10), m(0x3f3e3c));
        pLane.rotation.x = -Math.PI / 2;
        pLane.position.set(pw * 0.5 + 3.4, 0.04, 0);
        g.add(pLane);
        g.add(box(5.6, 0.35, 6.0, roof, pw * 0.5 + 3.4, 4.35, pd * 0.18));
        for (var pq = -1; pq <= 1; pq += 2) {
          g.add(box(0.3, 4.2, 0.3, m(0x8a8478),
                    pw * 0.5 + 5.6, 2.1, pd * 0.18 + pq * 2.6));
        }
        g.add(box(0.2, 1.2, 1.6, m(0x2a3848), pw * 0.5, 1.8, pd * 0.18));
        var pLot = new T.Mesh(new T.PlaneGeometry(38, 26), m(0x3f3e3c));
        pLot.rotation.x = -Math.PI / 2;
        pLot.position.set(-4, 0.04, -pd * 0.5 - 12);
        g.add(pLot);
      }

    } else if (archetype === 'tire_center') {
      /* Long bay front under a deep canopy — Les Schwab class silhouette.
       * Shape only; no trade dress. */
      var tbays = 6, tbw = 4.4, tw = tbays * tbw + 8;
      g.add(box(tw, 6.2, 18, wall, 0, 3.1, 0));
      g.add(box(tw + 0.8, 0.6, 18.6, roof, 0, 6.5, 0));
      g.add(box(tw, 0.4, 9.0, roof, 0, 5.6, -13));
      for (var tc = -1; tc <= 1; tc += 2) {
        g.add(box(0.42, 5.4, 0.42, m(0x8a8478), tc * (tw * 0.46), 2.7, -17));
      }
      for (var tb = 0; tb < tbays; tb++) {
        var tbx = -(tw - 8) * 0.5 + tbw * (tb + 0.5);
        g.add(box(tbw * 0.82, 4.3, 0.28, m(0x2a3038), tbx, 2.2, -9.0));
      }
      g.add(box(6.0, 3.1, 0.22, m(0x2a3848), tw * 0.40, 2.45, -9.1));
      for (var tst = 0; tst < 4; tst++) {
        g.add(box(1.2, 1.5, 1.2, m(0x1a1c20), -tw * 0.44 + tst * 1.5, 0.75, -16.5));
      }
      var tlot = new T.Mesh(new T.PlaneGeometry(tw + 10, 22), m(0x3f3e3c));
      tlot.rotation.x = -Math.PI / 2;
      tlot.position.set(0, 0.04, -14);
      g.add(tlot);

    } else if (archetype === 'water_works') {
      /* Rural Group A / water-association works — well-house shed + sealed
       * tank + chain-link pad. DoH Sentry membership systems (Smith Rd Water
       * Assoc, Wahl, Hemmi Rd Water Assoc, Kelly Rd Water Assoc, …). No
       * utility brand marks; silhouette only. */
      var wwPad = new T.Mesh(new T.PlaneGeometry(22, 18), m(0x5a5548));
      wwPad.rotation.x = -Math.PI / 2;
      wwPad.position.set(0, 0.04, 0);
      g.add(wwPad);
      /* chain-link corner posts */
      for (var wp = 0; wp < 8; wp++) {
        var ang = (wp / 8) * Math.PI * 2;
        g.add(box(0.12, 2.2, 0.12, m(0x8a8f92),
                  Math.cos(ang) * 9, 1.1, Math.sin(ang) * 7));
      }
      /* well-house */
      g.add(box(6.5, 3.4, 5.5, m(0xb8b0a0), -3, 1.7, 0));
      g.add(box(7.1, 0.28, 6.1, m(0x4a5058), -3, 3.55, 0));
      g.add(box(1.4, 2.0, 0.12, m(0x2a3840), -3, 1.4, 2.8));
      /* sealed storage tank */
      var tank = new T.Mesh(new T.CylinderGeometry(2.6, 2.6, 5.5, 12),
                            m(0x6a7068));
      tank.position.set(5, 2.75, 0);
      g.add(tank);
      g.add(box(0.35, 1.8, 0.35, m(0x5a6058), 5, 6.2, 0));
      /* small pump pad */
      g.add(box(2.4, 0.8, 2.4, m(0x5a6068), 0, 0.45, 5));

    } else if (archetype === 'heritage_barn') {
      /* Whatcom heritage dairy barn — Kettells–Goodall (349 Kline, c.1925) /
       * Smith Rd gambrel "old gal" class. Tall mass, cupola, hay hood, the
       * whole joke of a roadside barn you recognise before the address. */
      var hbYard = new T.Mesh(new T.PlaneGeometry(48, 32), m(0x5a5548));
      hbYard.rotation.x = -Math.PI / 2;
      hbYard.position.set(0, 0.04, 2);
      g.add(hbYard);
      /* main barn body */
      g.add(box(22, 10.0, 16, m(0x8a4030), 0, 5.0, 0));
      /* gambrel roof — stepped two-pitch read */
      g.add(box(24, 0.4, 18, m(0x3a342c), 0, 10.3, 0));
      g.add(box(18, 0.35, 14, m(0x3a342c), 0, 12.0, 0));
      g.add(box(10, 0.3, 10, m(0x3a342c), 0, 13.4, 0));
      /* cupola */
      g.add(box(3.2, 2.4, 3.2, m(0x8a4030), 0, 14.8, 0));
      g.add(box(3.8, 0.25, 3.8, m(0x3a342c), 0, 16.1, 0));
      g.add(box(0.2, 1.4, 0.2, m(0x6a6558), 0, 16.9, 0));
      /* hay hood / peak door */
      g.add(box(4.5, 3.5, 0.3, m(0x5a3020), 0, 8.5, 8.2));
      g.add(box(5.0, 0.3, 3.0, m(0x3a342c), 0, 10.4, 9.2));
      /* big sliding door */
      g.add(box(6.5, 5.5, 0.25, m(0x3a2a20), 0, 2.8, 8.15));
      /* lean-to milking wing */
      g.add(box(14, 4.5, 8, m(0x7a3828), 16, 2.25, -2));
      g.add(box(15, 0.3, 9, m(0x3a342c), 16, 4.6, -2));
      /* small silo stub */
      var hbSilo = new T.Mesh(new T.CylinderGeometry(2.2, 2.2, 14, 10),
                              m(0x6a7068));
      hbSilo.position.set(-14, 7, -4);
      g.add(hbSilo);
      g.add(box(2.6, 0.3, 2.6, m(0x4a5048), -14, 14.2, -4));

    } else if (archetype === 'farm_stand') {
      /* U-pick farm stand — Country Gardens / Kelly Rd class.
       * Open shed, berry crates, hand board, gravel pullout. */
      var fsLot = new T.Mesh(new T.PlaneGeometry(28, 20), m(0x6a6255));
      fsLot.rotation.x = -Math.PI / 2;
      fsLot.position.set(0, 0.04, 4);
      g.add(fsLot);
      /* open-front shed */
      g.add(box(12, 3.6, 8, m(0xc8b8a0), 0, 1.8, -2));
      g.add(box(13.5, 0.3, 9.5, m(0x4a4038), 0, 3.8, -2));
      /* posts holding the front eaves */
      for (var fp = -1; fp <= 1; fp += 2) {
        g.add(box(0.25, 3.4, 0.25, m(0x6b563c), fp * 5.2, 1.7, 2.5));
      }
      g.add(box(12, 0.2, 3.5, m(0x4a4038), 0, 3.5, 2.0));
      /* crate stacks */
      for (var cr = 0; cr < 5; cr++) {
        g.add(box(1.1, 0.7 + (cr % 2) * 0.4, 0.9, m(0xb08040),
                  -6 + cr * 2.8, 0.45, 3.5));
      }
      /* hand-painted board on posts */
      g.add(box(0.18, 2.8, 0.18, m(0x5a4030), 7, 1.4, 6));
      g.add(box(0.18, 2.8, 0.18, m(0x5a4030), 10, 1.4, 6));
      g.add(box(3.6, 1.2, 0.12, m(0xe8d9a0), 8.5, 2.2, 6.1));
      /* berry strip behind the stand */
      for (var br = 0; br < 8; br++) {
        g.add(box(0.08, 1.4, 0.08, m(0x6b563c), -10 + br * 2.6, 0.7, -8));
        g.add(box(0.5, 0.6, 0.5, m(0x2a5a28), -10 + br * 2.6, 1.2, -8));
      }

    } else if (archetype === 'berry_rows') {
      /* Whatcom raspberry / berry post rows — Maberry / Shumway class.
       * Ordered stakes + wire + canopy; fruit flecks when era.month is in
       * harvest (June–Sept berry season). County identity from the road. */
      var brMo = (era && era.month) || 7;
      var brRipe = (brMo >= 6 && brMo <= 9);
      var brPad = new T.Mesh(new T.PlaneGeometry(60, 36), m(0x5a6a40));
      brPad.rotation.x = -Math.PI / 2;
      brPad.position.set(0, 0.03, 0);
      g.add(brPad);
      for (var row = 0; row < 7; row++) {
        var rz = -12 + row * 4;
        for (var post = 0; post < 14; post++) {
          var px = -26 + post * 4;
          g.add(box(0.1, 1.6, 0.1, m(0x6b563c), px, 0.8, rz));
          /* canopy / foliage blob — fuller in summer */
          var fh = brRipe ? 0.85 : 0.65;
          g.add(box(1.4, fh, 0.9, m(0x2a5a28), px, 1.3 + fh * 0.15, rz));
          if (brRipe && row % 2 === 0 && post % 2 === 0) {
            /* fruit flecks denser in harvest months */
            g.add(box(0.32, 0.22, 0.28, m(0x8a2040), px, 1.15, rz + 0.28));
          } else if (row % 2 === 0 && post % 3 === 0) {
            g.add(box(0.28, 0.2, 0.26, m(0x4a6a30), px, 1.1, rz + 0.25));
          }
        }
        /* wire lines between posts */
        g.add(box(52, 0.04, 0.04, m(0x8a8a88), 0, 1.2, rz));
        g.add(box(52, 0.04, 0.04, m(0x8a8a88), 0, 0.7, rz));
      }
      /* small field shed at the end of the rows */
      g.add(box(6, 3.0, 5, m(0xb0a090), 22, 1.5, 14));
      g.add(box(6.6, 0.25, 5.6, m(0x4a4038), 22, 3.15, 14));

    } else if (archetype === 'stable_barn') {
      /* Riding-stable barn — Kelly Park Stables class. Long gable, paddock
       * fence, hitch rail. */
      var stLot = new T.Mesh(new T.PlaneGeometry(50, 34), m(0x5a6a45));
      stLot.rotation.x = -Math.PI / 2;
      stLot.position.set(0, 0.03, 2);
      g.add(stLot);
      /* main stable */
      g.add(box(28, 7.0, 12, m(0xa08060), 0, 3.5, -4));
      g.add(box(30, 0.4, 14, m(0x4a4038), 0, 7.2, -4));
      /* stall doors along the front */
      for (var sd = 0; sd < 6; sd++) {
        g.add(box(2.2, 2.8, 0.15, m(0x5a4030), -12 + sd * 4.5, 1.5, 2.1));
      }
      /* tack room lean */
      g.add(box(8, 4.0, 6, m(0x908070), 16, 2.0, 4));
      g.add(box(8.6, 0.3, 6.6, m(0x4a4038), 16, 4.15, 4));
      /* paddock fence */
      for (var pf = 0; pf < 12; pf++) {
        g.add(box(0.12, 1.3, 0.12, m(0x6b563c), -22 + pf * 4, 0.65, 12));
      }
      g.add(box(48, 0.08, 0.08, m(0x8a8070), 0, 1.15, 12));
      g.add(box(48, 0.08, 0.08, m(0x8a8070), 0, 0.55, 12));
      /* hitch rail */
      g.add(box(10, 0.12, 0.12, m(0x5a4030), -8, 1.0, 6));
      g.add(box(0.15, 1.0, 0.15, m(0x5a4030), -12.5, 0.5, 6));
      g.add(box(0.15, 1.0, 0.15, m(0x5a4030), -3.5, 0.5, 6));

    } else if (archetype === 'chair_crane') {
      /* THE BIG CHAIR CRANE — Douglas, fondly, on SR-20 south of the road,
       * a little east of the tyre centre, near the elevated N–S rail.
       *
       * From the road the yard crane reads as a chair: tall lattice back
       * (mast), horizontal seat (counterweight deck / low gantry beam), and
       * legs. End-on viewing angle is the whole joke; from any other angle it
       * is just a crane. Sibling of city.containerCrane, smaller, yard scale.
       * conf:douglas — years not invented beyond a mid-century open gate. */
      var steel = m(0x6a6e72);
      var dark = m(0x3a3e42);
      var rust = m(0x6a5040);
      /* legs — the chair feet */
      for (var cl = -1; cl <= 1; cl += 2) {
        g.add(box(1.1, 14, 1.1, steel, cl * 7.5, 7.0, 4));
        g.add(box(1.1, 14, 1.1, steel, cl * 7.5, 7.0, -4));
      }
      /* low seat / counterweight deck — the horizontal member */
      g.add(box(18, 1.4, 10, dark, 0, 14.2, 0));
      g.add(box(8, 2.4, 6, rust, 0, 12.6, 5.5));   // counterweight block
      /* tall back — lattice mast */
      g.add(box(2.2, 22, 2.2, steel, 0, 25, -2));
      /* lattice cross-bracing on the mast (reads from the road) */
      for (var lx = 0; lx < 5; lx++) {
        var ly = 16 + lx * 3.6;
        g.add(box(3.4, 0.35, 0.35, steel, 0, ly, -2));
        g.add(box(0.35, 0.35, 3.4, steel, 0, ly + 1.2, -2));
      }
      /* boom — the backrest angle, slightly raked */
      g.add(box(1.6, 1.2, 16, steel, 0, 34, -8));
      g.add(box(1.0, 0.8, 10, steel, 0, 32.5, 6));  // short counter boom
      /* cab under the seat */
      g.add(box(3.2, 2.6, 3.6, m(0x8a6a28), 3.5, 16.0, 0));
      g.add(box(2.6, 1.4, 0.15, m(0x2a3848), 3.5, 16.4, 1.9));
      /* hook block dangling — small tell */
      g.add(box(0.5, 1.8, 0.5, dark, 0, 28, -14));
      g.add(box(1.4, 0.6, 1.4, rust, 0, 26.8, -14));
      /* yard pad + scrap heaps so it is not a floating toy */
      var ypad = new T.Mesh(new T.PlaneGeometry(42, 34), m(0x4a4840));
      ypad.rotation.x = -Math.PI / 2;
      ypad.position.set(0, 0.05, 0);
      g.add(ypad);
      g.add(box(8, 2.2, 6, rust, -14, 1.1, 10));
      g.add(box(6, 1.6, 5, dark, 14, 0.8, -8));
      /* low shop shed behind the crane */
      g.add(box(16, 5.0, 10, wall, -6, 2.5, 16));
      g.add(box(16.8, 0.4, 10.8, roof, -6, 5.2, 16));

    } else if (archetype === 'rail_overpass') {
      /* Elevated N–S rail over SR-20 (BNSF Sumas Subdivision class). Deck
       * above the highway, girder sides, abutment wings. Pin for the chair
       * crane cluster. */
      var rh = 6.8;
      g.add(box(28, 1.1, 8.5, m(0x5a5a58), 0, rh, 0));
      for (var rs = -1; rs <= 1; rs += 2) {
        g.add(box(28, 1.6, 0.55, m(0x4a4e52), 0, rh + 1.1, rs * 3.6));
        g.add(box(2.4, rh, 2.4, m(0x6d6a63), rs * 11, rh / 2, 0));
      }
      /* rails on deck */
      for (var rr = -1; rr <= 1; rr += 2) {
        g.add(box(26, 0.18, 0.22, m(0x2a2c30), 0, rh + 0.7, rr * 0.72));
      }

    } else if (archetype === 'bavarian') {
      g.add(box(10, 5.0, 8, wall, 0, 2.5, 0));
      var gr = new T.Mesh(new T.CylinderGeometry(0.01, 6.4, 4.2, 4), roof);
      gr.rotation.y = Math.PI / 4; gr.position.y = 7.0;
      g.add(gr);
      for (var t2 = 0; t2 < 4; t2++) {
        g.add(box(0.16, 5.0, 0.16, m(0x5a4530), -3.6 + t2 * 2.4, 2.5, 4.05));
      }
    } else {
      var W = archetype === 'cabin' ? 6 : archetype === 'diner' ? 9 : 12;
      var H = archetype === 'cabin' ? 3.0 : 4.2;
      var D = archetype === 'cabin' ? 5 : 8;
      g.add(box(W, H, D, wall, 0, H / 2, 0));
      g.add(box(W + 0.8, 0.4, D + 0.8, roof, 0, H + 0.2, 0));
      if (archetype === 'diner' || archetype === 'store' || archetype === 'roadhouse') {
        g.add(box(W * 0.86, 1.9, 0.15, m(0x2a3840), 0, H * 0.52, D / 2 + 0.1));
        // porch across the front
        g.add(box(W + 1.2, 0.22, 2.2, roof, 0, H * 0.78, D / 2 + 1.1));
        for (var pp = -1; pp <= 1; pp += 2) {
          g.add(box(0.16, H * 0.78, 0.16, m(0x6b563c),
                    pp * (W / 2 - 0.4), H * 0.39, D / 2 + 2.0));
        }
      }
      if (archetype === 'gas' || archetype === 'garage') {
        g.add(box(9, 0.35, 6, roof, 0, 4.4, D / 2 + 3.2));
        for (var c2 = -1; c2 <= 1; c2 += 2) {
          g.add(box(0.22, 4.2, 0.22, m(0x9a9a94), c2 * 3.6, 2.1, D / 2 + 3.2));
        }
      }
    }

    // the business's own sign, on the pole out front
    if (name) {
      var sign = S.onPost(S.entrance(name, null, era.year < 1975 ? 1 : 0),
                          4.2, 1.6, 2.6);
      sign.position.set(0, 0, 7.5);
      g.add(sign);
    }
    return g;
  }

  /* THE SIGN BRIDGE ITSELF, off GROK09-05.
   *
   * The panel is only half of it. What the photograph shows is a full SIGN
   * BRIDGE: a deep open lattice beam spanning every lane, carried on a heavy
   * vertical post at each side, with the panels hung UNDER the beam and a pair
   * of floodlights standing on top of it aimed down at the face.
   *
   * The lattice matters. A solid box beam would read as a bridge; the open
   * triangulated web is what says SIGN STRUCTURE, and you see sky through it
   * as you come up on it, which is most of how it looks approaching at speed.
   */
  function signBridge(T, span, panels) {
    var g = new T.Group();
    var steel = new T.MeshLambertMaterial({ color: 0x9fa4a8, flatShading: true });
    var H = 7.6, D = 1.15;
    var half = span / 2;

    /* the two posts, and they are big -- these carry a lot of sail area */
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      var post = new T.Mesh(BOXGEO(0.52, H, 0.52), steel);
      post.position.set(sgn * half, H / 2, 0);
      g.add(post);
      var foot = new T.Mesh(BOXGEO(1.2, 0.5, 1.2), steel);
      foot.position.set(sgn * half, 0.25, 0);
      g.add(foot);
    }

    /* the chords: top and bottom, front and back -- four of them, which is
     * what makes the beam a box lattice rather than a flat truss */
    for (var ci = 0; ci < 4; ci++) {
      var cy = H + (ci < 2 ? D : 0);
      var cz = (ci % 2) ? D / 2 : -D / 2;
      var chord = new T.Mesh(BOXGEO(span, 0.16, 0.16), steel);
      chord.position.set(0, cy, cz);
      g.add(chord);
    }
    /* the web: alternating diagonals along the span, both faces */
    var bays = Math.max(6, Math.round(span / 2.4));
    for (var b = 0; b < bays; b++) {
      var x0 = -half + (b / bays) * span;
      var x1 = -half + ((b + 1) / bays) * span;
      for (var face = -1; face <= 1; face += 2) {
        var dx = x1 - x0;
        var L = Math.sqrt(dx * dx + D * D);
        var di = new T.Mesh(BOXGEO(0.09, L, 0.09), steel);
        di.position.set((x0 + x1) / 2, H + D / 2, face * D / 2);
        di.rotation.z = (b % 2 ? 1 : -1) * Math.atan2(dx, D);
        g.add(di);
        /* the verticals between bays */
        var vt = new T.Mesh(BOXGEO(0.09, D, 0.09), steel);
        vt.position.set(x1, H + D / 2, face * D / 2);
        g.add(vt);
      }
    }

    /* the panels, hung UNDER the beam at their own lateral offsets */
    for (var pi = 0; pi < panels.length; pi++) {
      var P = panels[pi];
      var pw = P.w || 6.4, ph = P.h || 3.2;
      var geo = new T.PlaneGeometry(pw, ph);
      var mat = new T.MeshBasicMaterial({ map: P.tex, side: T.DoubleSide });
      var mesh = new T.Mesh(geo, mat);
      mesh.position.set(P.x || 0, H - ph / 2 - 0.10, 0.02);
      g.add(mesh);
      /* the back of a guide panel is grey sheet with stiffener ribs */
      var back = new T.Mesh(new T.PlaneGeometry(pw, ph),
        new T.MeshLambertMaterial({ color: 0x8d9296, side: T.DoubleSide }));
      back.position.set(P.x || 0, H - ph / 2 - 0.10, -0.06);
      g.add(back);

      /* FLOODLIGHTS ON TOP, standing on the beam and aimed down at the face.
       * Two per panel in the photograph, on short stalks. */
      for (var f2 = -1; f2 <= 1; f2 += 2) {
        var stalk = new T.Mesh(BOXGEO(0.07, 0.62, 0.07), steel);
        stalk.position.set((P.x || 0) + f2 * pw * 0.26, H + D + 0.31, 0.28);
        g.add(stalk);
        var lamp = new T.Mesh(BOXGEO(0.42, 0.16, 0.26),
          new T.MeshLambertMaterial({ color: 0xb8bcc0, flatShading: true }));
        lamp.position.set((P.x || 0) + f2 * pw * 0.26, H + D + 0.58, 0.36);
        lamp.rotation.x = 0.5;
        g.add(lamp);
      }
    }
    return g;
  }

  function towerMesh(T, kv) {
    var g = new T.Group();
    var steel = new T.MeshLambertMaterial({ color: 0x9aa0a4, flatShading: true });
    var h = kv >= 500 ? 42 : kv >= 230 ? 34 : 26;
    var wSpread = kv >= 500 ? 9 : kv >= 230 ? 7 : 5;
    for (var s = -1; s <= 1; s += 2) {
      var leg = new T.Mesh(BOXGEO(0.32, h, 0.32), steel);
      leg.position.set(s * wSpread * 0.28, h / 2, 0);
      leg.rotation.z = -s * 0.06;
      g.add(leg);
    }
    var arms = kv >= 500 ? 3 : 2;
    for (var a = 0; a < arms; a++) {
      var y = h * (0.62 + a * 0.16);
      var arm = new T.Mesh(BOXGEO(wSpread * 2, 0.3, 0.3), steel);
      arm.position.y = y;
      g.add(arm);
      for (var q = -1; q <= 1; q += 2) {
        var str = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 2.2, 6),
                             new T.MeshLambertMaterial({ color: 0xd8d2c4 }));
        str.position.set(q * wSpread, y - 1.2, 0);
        g.add(str);
      }
    }
    return g;
  }

  // ---- the window -----------------------------------------------------------
  /* `month` is passed in rather than read off `era`: the era is a DECADE,
   * it has no month, and assuming otherwise is precisely the mistake that
   * threw four times a second in render3d. */
  function between(track, era, s0, s1, month) {
    var out = junctionsBetween(track, era, s0, s1);
    if (!DATA) return out;
    var S = global.AidSigns;
    var y = era.year;
    var g1971 = era1971(era);
    /* a freeway signs itself completely differently from a two-lane road */
    var divided = !!track.divided;
    /* British Columbia signs in metric. Read off the track's own scale unit so
     * there is one source of truth -- see MP_SCALE in track.js. */
    var metricSigns = (track.mpUnit === 'km');

    function add(s, lat, yaw, build, cls, kind) {
      out.push({ s: s, lat: lat, yaw: yaw || 0, build: build,
                 cls: cls || null, kind: kind || null });
    }

    /* HOW FAR OFF THE CENTRELINE A PLACE MUST SIT.
     *
     * Douglas: speedway / football track / fieldhouse / Maple Falls frontage
     * were landing IN the road — fixed lateral of 22 m was fine for a store
     * but not for a 40 m oval or a village apron. Setback is half the local
     * footprint toward the road + CLEAR, so the mesh never crosses the
     * carriageway. side 0 (bridges, rail) stays on centreline on purpose. */
    function placeSetback(arch) {
      var clear = (track.CLEAR_M || 8.2) + 2.0;
      var half = 12;   /* default store / cabin toward road */
      if (arch === 'speedway') half = 50;
      else if (arch === 'cattle_auction') half = 42; /* pavilion + pen yard */
      else if (arch === 'dairy_farm') half = 40;
      else if (arch === 'athletic_field') half = 58;  /* oval ~40m + scale */
      else if (arch === 'ballfield') half = 40;
      else if (arch === 'fieldhouse') half = 30;
      else if (arch === 'school') half = 32;
      else if (arch === 'school_small') half = 28;
      else if (arch === 'parking_lot') half = 30;
      else if (arch === 'iga_store') half = 28;   /* grocery + front apron */
      else if (arch === 'open_field') half = 40;
      else if (arch === 'large_house' || arch === 'hillside_house') half = 36;
      else if (arch === 'homestead_cluster') half = 28;
      else if (arch === 'homestead_barn') half = 34;
      else if (arch === 'village_row') half = 26; /* city house row clear of lanes */
      else if (arch === 'motel' || arch === 'unit_court') half = 26;
      else if (arch === 'casino') half = 28;
      else if (arch === 'casino_resort') half = 80; /* hotel tower + podium + lot */
      else if (arch === 'quarry') half = 42;
      else if (arch === 'ready_mix') half = 36;
      else if (arch === 'computer_shop') half = 14;
      else if (arch === 'waste_facility') half = 30;
      else if (arch === 'golf_club') half = 48;
      else if (arch === 'pottery_workshop' || arch === 'laundromat') half = 18;
      else if (arch === 'fisheries') half = 28;
      else if (arch === 'hatchery') half = 48;
      else if (arch === 'grange_hall') half = 20;
      else if (arch === 'quikstop' || arch === 'dispensary') half = 14;
      else if (arch === 'winery') half = 34;
      else if (arch === 'side_road') half = 10;
      else if (arch === 'bridge' || arch === 'bridge_narrow' ||
               arch === 'rail_crossing') half = 0;
      else if (arch === 'gas') half = 16;
      else if (arch === 'store' || arch === 'storefront' ||
               arch === 'roadhouse' || arch === 'diner' ||
               arch === 'log_tavern' || arch === 'aframe') half = 14;
      else if (arch === 'chapel' || arch === 'ranger_station') half = 18;
      else if (arch === 'trailhead') half = 22;
      else if (arch === 'campground') half = 32;
      else if (arch === 'trail_stairs') half = 12;  /* stair + rail + apron */
      else if (arch === 'sign_notresp_silver' ||
               arch === 'sign_notresp_white') half = 4;
      else if (arch === 'usfs_sign') half = 10;
      else if (arch === 'alpine_meadow') half = 40;
      else if (arch === 'high_forest') half = 28;
      else if (arch === 'hospital_drive') half = 46;
      else if (arch === 'hv_crossing') half = 30;
      else if (arch === 'hv_monopole') half = 14;
      /* FR-32 — see the block of the same name in the builder above */
      else if (arch === 'fs_picnic') half = 24;
      else if (arch === 'fs_gate') half = 12;
      else if (arch === 'washout_bypass') half = 26;
      else if (arch === 'avalanche_chute') half = 34;
      else if (arch === 'fs_shelter') half = 12;
      else if (arch === 'stock_lot') half = 30;
      else if (arch === 'mink_ranch') half = 62;   /* the sheds sit back across the field */
      else if (arch === 'bp_pullout') half = 14;
      else if (arch === 'bp_sensor') half = 6;
      else if (arch === 'creek_shelf') half = 30;
      else if (arch === 'rocky_beach' || arch === 'sandy_beach') half = 48;
      else if (arch === 'cottage_cluster') half = 30;
      else if (arch === 'marine_park') half = 42;
      else if (arch === 'marina_docks') half = 40;
      else if (arch === 'ferry_terminal') half = 55;
      else if (arch === 'boundary_monument') half = 36;
      else if (arch === 'heritage_barn') half = 32;
      else if (arch === 'farm_stand') half = 18;
      else if (arch === 'berry_rows') half = 40;
      else if (arch === 'stable_barn') half = 30;
      else if (arch === 'water_works') half = 16;
      else if (arch === 'firehall') half = 20;
      else if (arch === 'helper_farm') half = 36;
      else if (arch === 'hanging_4way' || arch === 'signal') half = 22;
      else if (arch === 'ski_shop') half = 16;
      else if (arch === 'park_gate' || arch === 'community_gate') half = 14;
      else if (arch === 'inn') half = 18;
      else if (arch === 'bigbox') half = 48;      /* warehouse box + apron */
      else if (arch === 'outdoor_box') half = 72; /* mega outfitter + parking field */
      else if (arch === 'strip_mall') half = 40;  /* multi-bay strip + apron */
      else if (arch === 'carwash') half = 22;     /* canopy + vacuum island */
      else if (arch === 'fastfood') half = 20;    /* pad + drive-thru lane */
      else if (arch === 'coffee_drive') half = 14;
      else if (arch === 'credit_union') half = 22;
      else if (arch === 'burgerstand') half = 18;
      else if (arch === 'grocery') half = 36;
      else if (arch === 'bizpark') half = 32;
      else if (arch === 'clinic') half = 40;      /* medical — clear carriageway */
      else if (arch === 'church_dome') half = 22;
      if (half <= 0) return 0;
      return clear + half;
    }

    // cross-road name blades
    var cr = DATA.crossroads || [];
    for (var i = 0; i < cr.length; i++) {
      var c = cr[i];
      if (c.s < s0 || c.s > s1) continue;
      (function (c) {
        /* ON A FREEWAY, A CROSS ROAD IS AN EXIT.
         *
         * Douglas asked for Harborview to be firmed up, and the green MUTCD
         * guide panel with its numbered tab is the single most recognisable
         * object on an interstate -- GROK16-11 shows the exact form: shield,
         * EXIT 229, GEORGE HOPPER ROAD, and TO I-5 NORTH / TO I-5 SOUTH.
         *
         * signs.js has carried exitSign() since v1.x and NOTHING has ever
         * called it. A divided stage now uses it in place of the little white
         * street blade, which is what a two-lane road gets and what an
         * interstate never does.
         *
         * Exit numbers on Washington interstates ARE mileposts, so the number
         * comes off the milepost rather than being invented -- which also
         * means it is correct without a table. */
        if (divided) {
          var exitNo = Math.max(1, Math.round(track.milepostAt(c.s)));
          add(c.s, c.side * 11.0, 0, function (T, e) {
            /* big and high: a guide sign is read at 70 mph from a long way
             * back, so it stands well clear of the shoulder and up on two
             * posts rather than one */
            return S.onPost(S.exitSign(exitNo, c.name), 6.2, 2.6, 4.4);
          }, 'exit', c.kind);
        } else {
          add(c.s, c.side * 7.5, 0, function (T, e) {
            return S.onPost(S.crossRoad(c.name, bladeStyle(e, track.id, c.kind),
                isBCStage(track.id) ? 'bc' : 'us', e.year),
                          3.4, 0.85, 2.4);
          }, 'crossroad', c.kind);
        }
      })(c);
    }

    /* --- ROUTE IDENTIFICATION MARKERS --------------------------------------
     *
     * Douglas: "you haven't put the Road Identification Signs anywhere. Add
     * those." He is right, and it caused a real confusion: he drove from SR-9
     * onto SR-20 without realising the route had changed, because nothing on
     * the roadside ever said which highway he was on.
     *
     * These are REASSURANCE MARKERS -- the route shield with a cardinal
     * direction plate under it, posted after every junction and then at
     * intervals along the road. They are the single most functional sign on
     * any highway: they answer "am I still on the right road?", which is the
     * question a driver asks most often and which this game has never once
     * answered.
     *
     * The shield style is era-gated already (`e.shieldStyle`), so a 1950s run
     * gets the pre-war form and a modern one the current outline. */
    var ROUTE_OF = {
      /* Washington: the George Washington bust marker. Douglas: "the George
       * silhouette is critical on SR-542 -- Mount Baker is kind of the home
       * base of the game." Style comes from the era so the pre-1964 secondary
       * highway plate still appears in the earliest decades. */
      baker_stjoe:   { num: '542', dir: 'WEST' },
      nooksack_sr9:  { num: '9',   dir: 'SOUTH' },
      skagit_sr20:   { num: '20',  dir: 'WEST' },
      /* I-5 is FEDERAL, not state. It never carried the George Washington
       * marker; it carries the red-and-blue Interstate shield. The flag below
       * was declared here from the start and then never read by anything, so
       * the whole Harborview run has been signed as a state route. `style` is
       * what the shield builder actually looks at. */
      harborview_i5: { num: '5',   dir: 'SOUTH', style: 'interstate',
                       interstate: true },
      /* These two cross the line partway, so they carry the Canadian marker
       * for the leg that matters most: the dogwood shield on BC-99, and the
       * maple leaf on the Trans-Canada. */
      peacearch_vgh: { num: '99',  dir: 'NORTH', style: 'bc' },
      lynden_vgh:    { num: '13',  dir: 'NORTH', style: 'bc' },
      fraser_vgh:    { num: '1',   dir: 'WEST',  style: 'tch' },
      /* the northern routes -- Washington markers, George and all, because
       * every one of them is a state route right up to the line */
      everson_north: { num: '9',   dir: 'NORTH' },
      sumas_north:   { num: '9',   dir: 'NORTH' },
      lynden_west:   { num: '546', dir: 'WEST' },
      /* the Ferndale connectors are county roads and carry no route shield of
       * their own, so they borrow the Guide's marker where they cross it */
      axton_west:    { num: '539', dir: 'WEST' },
      polerd_west:   { num: '539', dir: 'WEST' },
      /* northbound I-5 is federal, same shield as the Harborview run */
      i5_north_peacearch: { num: '5', dir: 'NORTH', style: 'interstate',
                            interstate: true }
    };
    var RID = ROUTE_OF[track.id];
    if (RID) {
      /* every 3 km, plus the standard placement just past a junction */
      /* SPACING FOLLOWS DOCTRINE, not taste.
       *
       * US MUTCD calls these CONFIRMATION / REASSURANCE ASSEMBLIES and says
       * they go just BEYOND every significant junction, and then at intervals
       * along the route so a driver who joined mid-way is told what road they
       * are on. Canada's TAC manual says the same thing in its own words.
       *
       * The published guidance is an interval on the order of a couple of
       * miles on a rural route -- close enough that you are never long in
       * doubt, far enough that they are not clutter. 3 km sits inside that
       * band and reads well at the speeds this game runs.
       *
       * Douglas: "pepper the road identification signs on all the roads at
       * long intermediate intervals, not just at junctions." That is exactly
       * what a reassurance assembly IS, and it is the reason he drove from
       * SR-9 onto SR-20 without noticing. */
      /* KEEP THEM OFF THE SPEED LIMIT SIGNS.
       *
       * Douglas: "please fix the road-identification signs NOT TO BE RIGHT ON
       * THE SPEED LIMIT SIGNS lol."
       *
       * Posted limits go up every 500 m. Reassurance markers went up every
       * 3000 m -- and 3000 is a multiple of 500, so EVERY SINGLE route marker
       * landed on a speed-limit station, 1.8 m away across the verge. Not
       * occasionally: always. Two signs on two posts occupying the same piece
       * of roadside.
       *
       * RID_PHASE puts them halfway between postings instead. 1250 is not a
       * multiple of 500, so a marker can never share a station with a limit
       * sign no matter how long the stage is. They also move further back from
       * the carriageway, because in the real world the reassurance assembly
       * sits behind the regulatory signs rather than beside them. */
      var ridStep = 3000, RID_PHASE = 1250;
      var rm0 = Math.ceil((s0 - RID_PHASE) / ridStep) * ridStep + RID_PHASE;
      for (var rm = rm0; rm <= s1; rm += ridStep) {
        if (rm < s0) continue;
        (function (rs) {
          add(rs, -10.4, 0, function (T, e) {
            var grp = new T.Group();
            /* a Canadian route keeps its own marker whatever the era.
             *
             * Douglas asked whether the Canadian side varies between the
             * lesser routes around Chilliwack, Abbotsford and Burnaby and the
             * big ones, Highway 99 and Highway 1. It does, and the split is
             * exactly the one he guessed:
             *
             *   HIGHWAY 1  is the Trans-Canada, and it carries the national
             *              marker -- green field, white maple leaf, number
             *              beneath. It is not a BC marker at all.
             *   EVERYTHING  else provincial -- 99, 11, 13, 91 -- carries the
             *   ELSE        BC shield: blue field, white border, the dogwood
             *               above the number.
             *
             * So the distinction is national-versus-provincial rather than
             * important-versus-lesser, and it is already modelled: 'tch' and
             * 'bc' are separate styles in signs.js and RID.style picks between
             * them per route. The Interstate shield joins them here for I-5,
             * which is the third case again -- federal, red and blue. */
            grp.add(S.onPost(S.shield(RID.num, RID.style || e.shieldStyle),
                             1.15, 1.15, 2.5));
            /* the cardinal plate under the shield -- this is the half that
             * tells you which WAY you are going, and it is why a driver can
             * tell SR-9 south from SR-9 north at a glance */
            var dirTex = S.guide([RID.dir], era1971(e));
            var dp = S.panel(dirTex, 1.15, 0.42, false);
            dp.position.y = 2.28;
            grp.add(dp);
            return grp;
          }, 'route');
        })(rm);
      }
    }


    /* --- THE OVERHEAD SIGN BRIDGES -----------------------------------------
     *
     * Built from GROK09-05 and GROK09-01, which are real photographs rather
     * than reference renders -- see the note above overheadGuide() in signs.js.
     * These are the two assemblies the gap analysis called critical:
     *
     *   EXIT 164A  the Harborview exit, and the panel literally reads
     *              HOSPITAL. It is the last thing a player sees at the end of
     *              the longest run in the game.
     *   EXIT 255   the SR-542 tie at Bellingham -- where the mountain highway
     *              meets I-5, and therefore the START of every Harborview and
     *              every Canadian run.
     *
     * Both are on I-5 and both were missing entirely. A sign bridge only makes
     * sense on a divided road, so the table is keyed by stage and the gate is
     * the same one the freeway cross-section uses.
     *
     * Era: the modern overhead guide panel in this form is a late-1950s
     * Interstate idea and the button-copy generation ran into the 1980s. Before
     * the freeway existed there is nothing to hang it on. */
    var GANTRY = {
      harborview_i5: [
        { mp: 164.5, exit: '164A', w: 9.2, h: 4.2, hospital: 1, only: 1,
          rows: ['Dearborn St', 'James St', 'Madison St'] },
        { mp: 255.0, exit: '255', w: 8.4, h: 3.8,
          rows: ['Sunset Dr', 'Mt Baker Hwy'] }
      ],
      i5_north_peacearch: [
        { mp: 276.0, exit: '276', w: 8.4, h: 3.8,
          rows: ['Peace Arch', 'CANADA'] }
      ]
    };
    var GN = GANTRY[track.id];
    if (GN && divided && S.overheadGuide && y >= 1958) {
      for (var gi2 = 0; gi2 < GN.length; gi2++) {
        (function (G2) {
          var at = track.metresAtMilepost(G2.mp);
          if (!isFinite(at) || at < s0 || at > s1) return;
          add(at, 0, 0, function (T, e) {
            var tex = S.overheadGuide(G2.exit, G2.rows, G2.hospital, G2.only);
            /* the panel sits over the right-hand lanes, which is where the
             * exit it serves actually is */
            return signBridge(T, 26, [{ tex: tex, w: G2.w, h: G2.h, x: 5.5 }]);
          }, 'exit');
        })(GN[gi2]);
      }
    }

    /* --- THE HAZARD SIGNS ---------------------------------------------------
     *
     * Every one of these warns of something the game actually simulates -- see
     * the note above warnDiamond() in signs.js. A sign that warns of nothing is
     * set dressing; a sign that warns of something real is information, and the
     * player learns to read them.
     */
    if (S.warnDiamond) {
      /* THE PLACES LIST, read HERE rather than relied on from further down.
       * `var pl` is declared later in this function and `var` hoists the
       * declaration without the value -- so reading it up here got `undefined`
       * and threw on .length. The harness caught it immediately, which is
       * exactly what it is for. */
      var hz = (DATA.places || []);

      /* DEER, over the stretch the deer model actually uses: SR-542 between
       * MP 18 and 52, with lesser odds on SR-9 and SR-20. The sign belongs
       * where the animals are, not scattered. */
      var DEERZONE = {
        baker_stjoe: [18, 52], nooksack_sr9: [56, 80], skagit_sr20: [55, 62]
      };
      var DZ = DEERZONE[track.id];
      if (DZ) {
        var d0 = track.metresAtMilepost(DZ[1]), d1 = track.metresAtMilepost(DZ[0]);
        var dA = Math.min(d0, d1), dB = Math.max(d0, d1);
        for (var dm = Math.ceil(Math.max(dA, s0) / 5400) * 5400;
             dm <= Math.min(dB, s1); dm += 5400) {
          if (dm < s0 || dm > s1) continue;
          (function (at) {
            add(at, -7.2, 0, function (T, e) {
              return S.onPost(S.warnDiamond('deer'), 1.45, 1.45, 2.15);
            }, 'warning');
          })(dm);
        }
      }

      /* CATTLE, on the farmed valley floor where the livestock model runs */
      if (global.AidLivestock && global.AidLivestock.bandAt) {
        for (var cm = Math.ceil(s0 / 6200) * 6200; cm <= s1; cm += 6200) {
          if (cm < 0 || cm > track.length) continue;
          if (!global.AidLivestock.bandAt(track.milepostAt(cm))) continue;
          (function (at) {
            add(at, -7.2, 0, function (T, e) {
              return S.onPost(S.warnDiamond('cattle'), 1.45, 1.45, 2.15);
            }, 'warning');
          })(cm);
        }
      }

      /* BRIDGE ICES BEFORE ROAD, at the bridges -- and it is true, which is
       * why the sign exists: a deck loses heat from underneath as well as on
       * top, so it freezes while the road either side is still wet. The game
       * models black ice, so this is a real warning. */
      for (var bq = 0; bq < hz.length; bq++) {
        var BP = hz[bq];
        if (!/bridge/.test(BP.archetype || '')) continue;
        var bs = BP.s + (track.mpDir < 0 ? 190 : -190);   /* in advance of it */
        if (bs < s0 || bs > s1) continue;
        (function (at, narrow) {
          add(at, -7.2, 0, function (T, e) {
            return S.onPost(S.warnDiamond(
              narrow ? 'w52' : 'w813',
              narrow ? ['NARROW', 'BRIDGE'] : ['BRIDGE', 'ICES', 'BEFORE ROAD']),
              1.45, 1.45, 2.15);
          }, 'warning');
        })(bs, BP.archetype === 'bridge_narrow');
      }

      /* STEEP GRADE on the descent, which is the half that hurts. Only where
       * the surveyed grade genuinely earns it. */
      for (var gm = Math.ceil(s0 / 4000) * 4000; gm <= s1; gm += 4000) {
        var gst = Math.round(gm / track.step);
        if (gst < 2 || gst > track.n - 3) continue;
        var gr = track.grade ? track.grade[gst] : 0;
        /* falling ahead of us, and steeply */
        var falling = (track.mpDir < 0) ? gr : -gr;
        if (falling > -0.055) continue;
        (function (at, pct) {
          add(at, -7.2, 0, function (T, e) {
            return S.onPost(S.warnDiamond('w71', [pct + '%', 'GRADE']),
                            1.45, 1.45, 2.15);
          }, 'warning');
        })(gm, Math.min(12, Math.round(Math.abs(falling) * 100)));
      }

      /* SCHOOL, at the schools, fluorescent from the late 1990s */
      for (var sq2 = 0; sq2 < hz.length; sq2++) {
        var SP = hz[sq2];
        if (!/school/.test(SP.archetype || '')) continue;
        if (y < SP.open || y > SP.close) continue;
        var ss2 = SP.s + (track.mpDir < 0 ? 150 : -150);
        if (ss2 < s0 || ss2 > s1) continue;
        (function (at) {
          add(at, -7.0, 0, function (T, e) {
            return S.onPost(S.schoolSign(e.year >= 1998), 1.35, 1.35, 2.1);
          }, 'warning');
        })(ss2);
      }

      /* W14-3 NO PASSING ZONE pennant — LEFT shoulder only (unique).
       * Built in signs.js for ages; deferred place note. Sparse on two-lane
       * mountain / valley stages where solid no-pass paint is normal. */
      if (S.noPassingPennant && !divided && track.metresAtMilepost) {
        var NPZ = {
          baker_stjoe: [22, 48],
          nooksack_sr9: [58, 76]
        };
        var NZ = NPZ[track.id];
        if (NZ) {
          var n0 = track.metresAtMilepost(NZ[0]);
          var n1 = track.metresAtMilepost(NZ[1]);
          var nA = Math.min(n0, n1), nB = Math.max(n0, n1);
          for (var nm = Math.ceil(Math.max(nA, s0) / 4800) * 4800;
               nm <= Math.min(nB, s1); nm += 4800) {
            if (nm < s0 || nm > s1) continue;
            (function (at) {
              /* LEFT of travel (MUTCD): positive lat on baker westbound. */
              add(at, 7.2, 0, function (T, e) {
                return S.onPost(S.noPassingPennant(), 0.72, 1.35, 1.9);
              }, 'warning');
            })(nm);
          }
        }
      }

      /* THE RAIL CROSSING at Deming: crossbuck at the tracks, round advance
       * warning back up the road. Two unique shapes, both era-correct. */
      for (var rq = 0; rq < hz.length; rq++) {
        var RP = hz[rq];
        if (RP.archetype !== 'rail_crossing') continue;
        if (RP.s >= s0 && RP.s <= s1) {
          (function (at) {
            add(at, -6.4, 0, function (T, e) {
              return S.onPost(S.crossbuck(), 1.9, 1.9, 2.6);
            }, 'junction');
          })(RP.s);
        }
        var ra = RP.s + (track.mpDir < 0 ? 210 : -210);
        if (ra >= s0 && ra <= s1) {
          (function (at) {
            add(at, -7.2, 0, function (T, e) {
              return S.onPost(S.railAdvance(), 1.45, 1.45, 2.15);
            }, 'warning');
          })(ra);
        }
      }
    }

    /* --- WORK ZONE ----------------------------------------------------------
     *
     * Douglas: black on orange is "all the road crossing signs he's ever seen
     * on SR-542 in real life." Orange in the MUTCD means one thing --
     * TEMPORARY TRAFFIC CONTROL -- and the reason he sees it constantly on
     * that road is that SR-542 genuinely is a permanent work zone: cut into an
     * active slide slope above the Nooksack, climbing to 4,300 ft, with
     * washouts, rockfall, chain-up enforcement and seasonal closure above the
     * ski area. WSDOT keeps orange up there more or less continuously.
     *
     * So the orange goes where the road is actually hard, which on this
     * corridor is most of it above Glacier, and it is sparse down on the
     * valley floor. The game had none at all, which was the real omission. */
    var WORKZONE = {
      baker_stjoe: [
        { lo: 46, hi: 57, every: 2400, lines: ['ROAD', 'WORK', 'AHEAD'] },
        { lo: 40, hi: 46, every: 3200, lines: ['FALLING', 'ROCK'] },
        { lo: 33, hi: 40, every: 4200, lines: ['SHOULDER', 'WORK'] },
        { lo: 12, hi: 33, every: 7000, lines: ['ROAD', 'WORK', 'AHEAD'] }
      ],
      nooksack_sr9:  [{ lo: 55, hi: 80, every: 6500, lines: ['ROAD', 'WORK'] }],
      skagit_sr20:   [{ lo: 55, hi: 62, every: 5200, lines: ['ROAD', 'WORK'] }]
    };
    var WZ = WORKZONE[track.id];
    if (WZ && S.workZone) {
      for (var wz = 0; wz < WZ.length; wz++) {
        (function (Z) {
          var m0 = track.metresAtMilepost(Z.hi);
          var m1 = track.metresAtMilepost(Z.lo);
          var a0 = Math.min(m0, m1), a1 = Math.max(m0, m1);
          var first = Math.ceil((Math.max(a0, s0) - 600) / Z.every) * Z.every + 600;
          for (var ws = first; ws <= Math.min(a1, s1); ws += Z.every) {
            if (ws < s0 || ws > s1 || ws < a0 || ws > a1) continue;
            (function (at) {
              add(at, -7.6, 0, function (T, e) {
                return S.onPost(S.workZone(Z.lines), 1.55, 1.55, 2.2);
              }, 'warning');
            })(ws);
          }
        })(WZ[wz]);
      }
    }

    /* --- DESTINATION DISTANCE SIGNS -----------------------------------------
     *
     * Douglas: "mostly important for I-5 and the VGH run, but you could put
     * the rare ones for the county roads too" -- which is exactly the real
     * distribution. A freeway carries them after most interchanges; a state
     * route gets one occasionally after a major junction.
     *
     * Distances are DERIVED from the stage's own milepost scale rather than
     * typed, so they count down correctly as you drive and can never disagree
     * with the road. The unit follows the stage, so British Columbia posts
     * kilometres -- see MP_SCALE in track.js.
     */
    var DEST_DIST = {
      baker_stjoe:   { at: [0.30, 0.62], rows: [['BELLINGHAM', 0.98], ['SEATTLE', 1.90]] },
      nooksack_sr9:  { at: [0.10, 0.55], rows: [['SEDRO-WOOLLEY', 1.00], ['MT BAKER', -1.20]] },
      skagit_sr20:   { at: [0.30], rows: [['BURLINGTON', 1.00], ['I-5', 1.00]] },
      harborview_i5: { at: [0.06, 0.28, 0.52, 0.78], rows: [['MOUNT VERNON', 0.42], ['EVERETT', 0.73], ['SEATTLE', 0.99]] },
      peacearch_vgh: { at: [0.10, 0.40, 0.70], rows: [['BLAINE', 0.44], ['VANCOUVER', 0.99]] },
      lynden_vgh:    { at: [0.10, 0.45, 0.75], rows: [['LYNDEN', 0.44], ['VANCOUVER', 0.99]] },
      fraser_vgh:    { at: [0.15, 0.55], rows: [['LANGLEY', 0.45], ['VANCOUVER', 0.99]] }
    };
    var DD = DEST_DIST[track.id];
    if (DD) {
      var totalM = track.length || (track.count * track.step);
      var unitDiv = (track.mpUnit === 'km') ? 1000 : 1609.344;
      for (var dq = 0; dq < DD.at.length; dq++) {
        (function (frac) {
          var ds = frac * totalM;
          if (ds < s0 || ds > s1) return;
          /* work out how far each destination actually is from HERE */
          var rows = [];
          for (var rz = 0; rz < DD.rows.length; rz++) {
            var tgt = DD.rows[rz][1];
            var tm = (tgt < 0) ? 0 : tgt * totalM;      /* negative = behind */
            var away = Math.abs(tm - ds) / unitDiv;
            if (DD.rows[rz][1] < 0) away = (ds / unitDiv) + 24;   /* back up the valley */
            if (away < 1) continue;
            rows.push([DD.rows[rz][0], Math.round(away)]);
          }
          if (!rows.length) return;
          add(ds, -10.5, 0, function (T, e) {
            /* ONE-SIDED, deliberately -- see the note on onPost(). This is
             * the only sign in the game whose reverse is blank metal.
             * Metric (km) boards use BC/TAC lettering via distanceSign. */
            return S.onPost(
              S.distanceSign(rows, metricSigns ? 'km' : 'mi', e.year),
              4.6, 1.1 + rows.length * 0.62, 2.9, null, true);
          }, 'dest');
        })(DD.at[dq]);
      }
    }

    /* --- FREEWAY EXIT ASSEMBLIES --------------------------------------------
     * The green guide panel with its numbered tab, placed from the real exit
     * sequence in tools/geo/exits.json. Each gets an ADVANCE sign about a mile
     * back and the gantry at the ramp itself, which is how a freeway actually
     * signs an exit -- you are told twice, and the first telling is the one
     * that lets you change lanes.
     *
     * One-sided, like the distance signs: an exit tab means nothing to traffic
     * going the other way. */
    var EX = DATA.exits || [];
    for (var xi = 0; xi < EX.length; xi++) {
      var xe = EX[xi];
      for (var adv = 0; adv < 2; adv++) {
        var xs = xe.s - (adv ? 1609 : 0) * (track.mpDir < 0 ? -1 : 1);
        if (xs < s0 || xs > s1) continue;
        (function (X, isAdv, at) {
          add(at, -11.5, 0, function (T, e) {
            var grp = new T.Group();
            grp.add(S.onPost(S.exitSign(X.num, X.legend),
                             6.4, 2.7, isAdv ? 4.0 : 4.6, null, true));
            return grp;
          }, 'exit');
        })(xe, adv === 1, xs);
      }
    }

    // posted speed limit, at each change and at intervals
    var lastLimit = -1;
    for (var m = Math.floor(s0 / 500) * 500; m <= s1; m += 500) {
      if (m < s0) continue;
      var lim = postedLimit(track, era, m);
      if (lim === lastLimit && (m % 2500) !== 0) continue;
      lastLimit = lim;
      (function (lim) {
        add(m, -6.8, 0, function (T, e) {
          /* A ROAD SIGN BELONGS TO THE COUNTRY IT STANDS IN.
           *
           * Douglas: "Canadian speed limits in km/h regardless of the system
           * chosen for speed units in the mission selector -- in Canada it
           * would all be metric, just not on your HUD but in the signage."
           *
           * So the unit here comes from the STAGE, never from `sel.units`.
           * The HUD is the ambulance's instrument and shows what the player
           * asked for; the sign is British Columbia's and does not care.
           *
           * Posted BC limits are round numbers in km/h -- 50 in town, 80 on a
           * rural two-lane, 90 or 100 on the freeway -- so the mph value is
           * converted and then snapped to the nearest real posting rather than
           * showing an absurd 72. */
          if (metricSigns) {
            var kmh = Math.round(lim * 1.609344);
            var POSTED = [30, 40, 50, 60, 70, 80, 90, 100, 110];
            var best = POSTED[0];
            for (var pk = 0; pk < POSTED.length; pk++) {
              if (Math.abs(POSTED[pk] - kmh) < Math.abs(best - kmh)) best = POSTED[pk];
            }
            return S.onPost(S.speedLimitCA(best, e.year), 1.5, 1.9, 1.9);
          }
          return S.onPost(S.speedLimit(lim, e.signFace), 1.5, 1.9, 1.9);
        }, 'limit');
      })(lim);
    }

    /* WATER OVER ROADWAY — MUTCD W8-18, on the ground that actually floods.
     *
     * Douglas: "flooding on the state routes in November through February are
     * a good idea too ... we need the water over roadway signs, go get their
     * real-life appearance and add them like you did road identification
     * signs."
     *
     * Posted only where it is true: the low valley floor below MP 22, which is
     * the stretch that goes under when the Nooksack tops its banks, and only
     * in the flood months. WSDOT does not leave these up in July, and neither
     * does this. Paired with the depth gauge on the worst of it, because on
     * this valley floor the gauge is the more memorable object and it is the
     * one that tells a driver whether to turn around.
     *
     * One-sided, like the destination distance signs: it faces the traffic the
     * warning is for. */
    var mNow = month || 1;
    var floodMonth = (mNow === 11 || mNow === 12 || mNow === 1 || mNow === 2);
    if (floodMonth && ROUTE_OF[track.id]) {
      var fStep = 2400;
      for (var fm = Math.ceil(s0 / fStep) * fStep; fm <= s1; fm += fStep) {
        var fmp = track.milepostAt(fm);
        if (!(fmp < 22.0)) continue;                 // only the valley floor
        (function (fs2, fmp2) {
          add(fs2, -7.4, 0, function (T, e) {
            var grp = new T.Group();
            grp.add(S.onPost(S.waterOverRoadway(false), 1.55, 1.55, 2.1));
            /* the gauge goes on the lowest ground, where it means something */
            if (fmp2 < 14.0) {
              var gTex = S.floodGauge(4);
              var gp = S.panel(gTex, 0.34, 1.45, false);
              gp.position.set(1.35, 0.95, 0);
              grp.add(gp);
            }
            return grp;
          }, 'flood');
        })(fm, fmp);
      }
    }

    // curve warnings where the geometry genuinely warrants one
    for (var st = Math.max(0, Math.floor(s0 / track.step));
         st < Math.min(track.n, Math.floor(s1 / track.step)); st += 4) {
      var k = track.curv[st];
      if (Math.abs(k) < 1 / 140) continue;
      var adv = Math.round(Math.sqrt(Math.abs(1 / k) * 0.30) * 2.237 / 5) * 5;
      (function (k, adv) {
        add(st * track.step, -7.0, 0, function (T, e) {
          return S.onPost(S.warning(k > 0 ? 'left' : 'right',
                                    Math.max(10, Math.min(55, adv))),
                          1.5, 1.5, 1.9);
        }, 'warning');
      })(k, adv);
      st += 12;
    }

    // milepost paddles
    var mps = DATA.mileposts || [];
    for (var p = 0; p < mps.length; p++) {
      if (mps[p].s < s0 || mps[p].s > s1) continue;
      (function (mp) {
        add(mp.s, -6.2, 0, function (T, e) {
          // tall narrow blade: the aspect IS the recognisability, so the panel
          // is sized from the digit count the same way the texture is
          var digits = String(mp.mp).length;
          var hM = 0.62 + digits * 0.34;
          /* Washington stacks its mile numerals vertically on a tall green
           * blade; British Columbia posts a small horizontal kilometre marker.
           * Different unit AND different sign. */
          if (metricSigns) {
            return S.onPost(S.kmMarker(Math.round(mp.mp), e.year), 0.52, 0.74, 1.05);
          }
          return S.onPost(S.milepost(mp.mp, e.signFace), 0.40, hM, 1.05);
        }, 'milepost');
      })(mps[p]);
    }

    // Douglas's businesses, each one dated — lateral from footprint setback
    var pl = DATA.places || [];
    for (var q = 0; q < pl.length; q++) {
      var P = pl[q];
      if (P.s < s0 || P.s > s1) continue;
      if (y < P.open || y > P.close) continue;      // burned, or not built yet
      /* the surveyed site draws the real powerhouse (nooksack_site.js) */
      if (P.archetype === 'powerhouse' && global.AidNooksackSite) continue;
      (function (P) {
        var sb = placeSetback(P.archetype);
        var latP = (P.side === 0 || !P.side) ? 0 : (P.side * sb);
        /* optional explicit lat in metres from centreline (rare overrides) */
        if (P.lat !== undefined && isFinite(P.lat)) latP = P.lat;
        add(P.s, latP, 0, function (T, e) {
          /* Closed waste yard: no "WASTE DISPOSAL" board in later decades —
           * only the dim entrance is meant to register.
           * Rome Grange: building still stands when repurposed (2022+), but
           * drop the active "ROME GRANGE" board. */
          var nm = P.name;
          if (P.archetype === 'waste_facility' && e.year >= 1999) nm = null;
          if (P.archetype === 'grange_hall' && e.year >= 2022) nm = null;
          /* month rides on era for harvest-gated crops (berry rows, etc.) */
          var eMo = e;
          if (month && (!e || e.month !== month)) {
            eMo = {};
            for (var ek in e) if (Object.prototype.hasOwnProperty.call(e, ek))
              eMo[ek] = e[ek];
            eMo.month = month;
          }
          /* variant from the place's own identity: stable per building, and
           * two shops of the same archetype on one strip differ */
          var bVar = (P.id ? P.id.length * 7 : 0) +
                     Math.round((P.s || 0) / 17);
          return buildingMesh(T, P.archetype, eMo,
                              P.archetype === 'substation' ? null : nm,
                              bVar);
        });
      })(P);
    }

    // the developments
    var dv = DATA.developments || [];
    for (var d = 0; d < dv.length; d++) {
      var D = dv[d];
      if (D.s < s0 || D.s > s1) continue;
      if (y < D.open || y > D.close) continue;
      (function (D) {
        add(D.s, D.side * 9, 0, function (T, e) {
          return S.onPost(S.entrance(D.name, 'ENTRANCE', e.year < 1990 ? 1 : 0),
                          5.2, 1.9, 2.2);
        }, 'entrance');
      })(D);
    }

    // state route junctions
    var jc = DATA.junctions || [];
    for (var j = 0; j < jc.length; j++) {
      var J = jc[j];
      if (J.s < s0 || J.s > s1) continue;
      (function (J) {
        var num = J.route.replace(/[^0-9]/g, '');
        add(J.s, J.side * 8.5, 0, function (T, e) {
          var grp = new T.Group();
          grp.add(S.onPost(S.shield(num, e.shieldStyle), 1.5, 1.5, 2.6));
          var gd = S.onPost(S.guide([J.name], g1971), 3.6, 1.1, 1.2);
          grp.add(gd);
          return grp;
        }, 'junction');
      })(J);
    }

    /* ======================================================================
     * NO TWO SIGNS ON THE SAME PIECE OF ROADSIDE
     * ======================================================================
     *
     * Douglas: "i think we still have different sign colocation problems, of a
     * different nature like a street-sign is stuck to a road identification
     * sign, or a milemarker is stuck to a road identification sign, check both
     * and fix all classes of sign colocation troubles."
     *
     * He is right, and the reason there are still "different" ones is that the
     * previous fix was SPECIFIC. Route markers were landing on speed-limit
     * signs because 3000 is a multiple of 500, so the cure was to offset the
     * route markers by 1250 m and break the common factor. That fixed exactly
     * that pair and nothing else -- and it could not have fixed anything else,
     * because the other classes are not on a regular interval at all:
     *
     *   MILEPOSTS   come from surveyed data at whatever station the real post
     *               stands at
     *   CROSSROADS  come from the OSM pull at the real intersection
     *   JUNCTIONS   likewise
     *
     * Those land wherever the world put them. No amount of phase-shifting the
     * REGULAR signs can guarantee they miss the IRREGULAR ones; sooner or
     * later a reassurance marker is posted at the same station as a milepost
     * and the two stand in each other's laps.
     *
     * So the fix has to be general, and it has to run LAST, after every class
     * has had its say. This is that pass.
     *
     * THE PRIORITY RULE IS THE WHOLE DESIGN. Signs divide cleanly into two
     * kinds and they are not equal:
     *
     *   FIXED     a milepost, a street blade, a junction assembly, an exit
     *             panel. These MEAN something about the exact spot they stand
     *             at. Moving a milepost thirty metres makes it wrong -- it is
     *             a measuring instrument. These never move.
     *
     *   FLEXIBLE  a reassurance marker, a speed-limit repeater, a destination
     *             distance panel, a curve warning. These are posted "along the
     *             route", and the doctrine that governs them gives an interval
     *             rather than a station. Sliding one is not merely allowed, it
     *             is what a real sign crew does when there is a culvert or a
     *             driveway where the plan said to dig.
     *
     * So flexible signs step aside for fixed ones and for each other, and a
     * flexible sign that cannot find room within a sensible distance is DROPPED
     * rather than crammed in -- one missing repeater nobody notices, two signs
     * sharing a post everybody does. */
    /* Each class declares two numbers and one flag.
     *
     *   r      the along-road radius it wants to itself, in metres. A big
     *          green guide panel is read from a long way back and anything
     *          beside it competes; a milepost paddle needs very little.
     *   reach  how far it may be SLID to find room. This is the honest part:
     *          it says outright which signs are allowed to move and by how
     *          much, instead of leaving it to whichever placer ran last.
     *   dedupe whether two of this class close together are two signs or one
     *          sign recorded twice.
     *
     * REACH IS A STATEMENT ABOUT MEANING, not about convenience:
     *
     *   0     the sign IS its position. A milepost that has moved is simply
     *         wrong -- it is a measuring instrument, and 10 m of drift is a
     *         lie about where you are. An exit panel and a junction assembly
     *         belong to a specific piece of infrastructure.
     *   ~25   a street blade is mounted at the corner, but the corner is a
     *         junction box twenty metres long and nobody can tell which end.
     *   150   a reassurance marker, a limit repeater, a distance panel. The
     *         governing doctrine gives these an INTERVAL, not a station; a
     *         real sign crew slides them past a culvert without a thought. */
    var SIGN_CLEAR = {
      milepost:  { r: 14, reach: 0,   dedupe: false },
      exit:      { r: 40, reach: 0,   dedupe: true  },
      junction:  { r: 30, reach: 0,   dedupe: true  },
      crossroad: { r: 22, reach: 26,  dedupe: false },
      entrance:  { r: 18, reach: 20,  dedupe: false },
      flood:     { r: 18, reach: 20,  dedupe: false },
      warning:   { r: 18, reach: 60,  dedupe: false },
      limit:     { r: 18, reach: 150, dedupe: false },
      route:     { r: 26, reach: 150, dedupe: false },
      dest:      { r: 34, reach: 150, dedupe: false }
    };
    /* HOW FAR APART SIDEWAYS COUNTS AS "ELSEWHERE". Signs at -6.2 and -11.5
     * are on genuinely different lines of furniture and do not read as one
     * assembly; signs within a few metres of each other do. Six metres is
     * about where a driver stops seeing two posts and starts seeing one
     * cluttered one. Opposite sides of the road never conflict. */
    var LAT_ZONE = 6.0;
    /* the OSM road classes, most significant first -- used to decide which of
     * a collapsed cluster keeps the surveyed station */
    var ROAD_RANK = { motorway: 0, trunk: 1, primary: 2, secondary: 3,
                      tertiary: 4, unclassified: 5, residential: 6,
                      service: 7 };
    function rankOf(o) {
      var r = ROAD_RANK[o.kind];
      return r === undefined ? 9 : r;
    }

    (function deconflictSigns() {
      var signs = [], k;
      for (k = 0; k < out.length; k++) {
        if (out[k].cls && SIGN_CLEAR[out[k].cls]) signs.push(out[k]);
      }
      if (signs.length < 2) return;

      function conflict(A, B) {
        if (A === B || A.dropped || B.dropped) return false;
        /* opposite sides of the carriageway are different roadsides */
        if ((A.lat < 0) !== (B.lat < 0)) return false;
        if (Math.abs(A.lat - B.lat) > LAT_ZONE) return false;
        var need = (SIGN_CLEAR[A.cls].r + SIGN_CLEAR[B.cls].r) * 0.5;
        /* a hair of slack: a sign parked at exactly the clearance is clear,
         * and floating point should not be able to argue otherwise */
        return Math.abs(A.s - B.s) < need - 1e-6;
      }

      /* ---- 1. DEDUPE ------------------------------------------------------
       *
       * An interchange is ONE interchange however many named roads meet there.
       * The Harborview run produced pairs of exit panels less than a metre
       * apart carrying the same number -- Meador Avenue and Lincoln Street at
       * the same ramp -- because the exit sign is generated per cross road and
       * a real interchange serves several. Two panels reading EXIT 253 a metre
       * apart is not a colocation to be spaced out, it is a duplicate to be
       * removed. The most significant road keeps the panel. */
      signs.sort(function (a, b) { return a.s - b.s; });
      for (k = 0; k < signs.length; k++) {
        var C = SIGN_CLEAR[signs[k].cls];
        if (!C.dedupe || signs[k].dropped) continue;
        for (var d2 = k + 1; d2 < signs.length; d2++) {
          var Q = signs[d2];
          if (Q.cls !== signs[k].cls) continue;
          if (Q.s - signs[k].s > C.r) break;
          if ((Q.lat < 0) !== (signs[k].lat < 0)) continue;
          /* keep the more significant road's panel */
          if (rankOf(Q) < rankOf(signs[k])) {
            signs[k].dropped = true;
            break;
          }
          Q.dropped = true;
        }
      }

      /* ---- 2. PLACE, TIGHTEST REACH FIRST --------------------------------
       *
       * Order matters and it must be by REACH, not by station. The signs that
       * cannot move go down first and become the fixed points; everything else
       * is then fitted around them in order of how much freedom it has. Doing
       * it in station order -- which the first draft did -- lets a reassurance
       * marker claim a spot and then force a milepost to collide with it,
       * which is precisely backwards.
       *
       * A sign that cannot find room within its reach is DROPPED, unless it
       * has no reach at all, in which case it is authoritative and stays.
       * One missing limit repeater nobody notices; two signs sharing a post
       * everybody does. */
      var order = signs.filter(function (o) { return !o.dropped; });
      order.sort(function (a, b) {
        var ra = SIGN_CLEAR[a.cls].reach, rb = SIGN_CLEAR[b.cls].reach;
        return ra !== rb ? ra - rb : a.s - b.s;
      });

      var placed = [];
      var STEP = 5;
      for (k = 0; k < order.length; k++) {
        var S1 = order[k], reach = SIGN_CLEAR[S1.cls].reach;
        var home = S1.s, found = false;

        for (var d = 0; d <= reach && !found; d += STEP) {
          for (var sgn = 1; sgn >= -1; sgn -= 2) {
            var trial = home + sgn * d;
            if (trial < s0 || trial > s1) { if (d === 0) break; continue; }
            S1.s = trial;
            var ok = true;
            for (var q = 0; q < placed.length; q++) {
              if (conflict(S1, placed[q])) { ok = false; break; }
            }
            if (ok) { found = true; break; }
            if (d === 0) break;              /* d = 0 has only one trial */
          }
        }

        if (found) {
          placed.push(S1);
        } else if (reach === 0) {
          /* AUTHORITATIVE AND IN THE WAY. It stays where the survey put it --
           * this is a milepost, an exit panel or a junction assembly, and
           * moving it would be the worse error. Anything flexible that wanted
           * this spot has already been fitted elsewhere or dropped, so in
           * practice this only fires when two authoritative signs genuinely
           * belong at the same place, which the dedupe pass above has already
           * had its chance to resolve. */
          S1.s = home;
          placed.push(S1);
        } else {
          S1.s = home;
          S1.dropped = true;
        }
      }

      for (k = out.length - 1; k >= 0; k--) {
        if (out[k].dropped) out.splice(k, 1);
      }
    })();

    // transmission crossings — the 115 kV and 230 kV spans over the highway
    var xs = DATA.crossings || [];
    for (var x = 0; x < xs.length; x++) {
      var X = xs[x];
      if (X.s < s0 || X.s > s1) continue;
      if (!X.kv || X.kv < 100) continue;
      /* ---- WHAT WAS ACTUALLY STANDING THERE, AND WHEN --------------------
       *
       * Douglas: "some of these H-frame things are used at Dewey Road at the
       * east end of bellingham near hannegan ... also at britton road."
       *
       * The data backs him up in a way worth recording: our own OSM power pull
       * puts the 500 kV crossing at s=87014 and Britton Road at s=86914 -- a
       * hundred metres apart. He is remembering a real corridor, and it
       * crosses the highway exactly where he says.
       *
       * BUT A 500 kV LINE IS NOT AN OLD THING. Bonneville's 500 kV system is a
       * mid-1960s build; before that nothing of the sort crossed here, and
       * drawing a steel 500 kV tower into a 1955 run would be a decade-scale
       * anachronism sitting right beside the road. Likewise the 115 kV
       * crossings are older, but their EARLY form is wood: a western utility
       * of the 1900s-40s built timber H-frames, and steel only became the
       * default for that class much later.
       *
       * So the crossing is era-gated in two ways at once -- whether it exists
       * yet, and what it is made of. In an early run the Dewey and Britton
       * crossings are the wood H-frames Douglas remembers; in a modern one
       * they are steel, and the 500 kV one is there at all. */
      (function (X) {
        var built = X.kv >= 500 ? 1966 : (X.kv >= 230 ? 1952 : 1912);
        if (y < built) return;                    /* not there yet */
        /* wood while wood was the practice for this class */
        var woodTill = X.kv >= 230 ? 0 : 1955;
        var asWood = y < woodTill;
        for (var side = -1; side <= 1; side += 2) {
          (function (side) {
            add(X.s, side * 48, 0, function (T, e) {
              if (asWood && global.AidPoles && global.AidPoles.hFrame) {
                /* the braced frame, because a crossing structure takes the
                 * angle and the extra clearance span -- see poles.js */
                return global.AidPoles.hFrame(16, e.year < 1930 ? 0 : 1,
                                              true, 0);
              }
              return towerMesh(T, X.kv);
            });
          })(side);
        }
      })(X);
    }

    return out;
  }

  global.AidFurniture = {
    /* exported for measurement: harness/probe counts DISTINCT BUILDING
     * VOLUMES per archetype. Without this the 16:1 building work could only
     * be asserted, not verified -- the exact failure the enrichment harness
     * exists to prevent (declared vs reachable). */
    buildingMesh: buildingMesh,
    load: load,
    between: between,
    postedLimit: postedLimit,
    junctionMesh: junctionMesh,
    junctionsBetween: junctionsBetween,
    get junctions() { return JUNCTIONS; },
    get data() { return DATA; }
  };
})(window);
