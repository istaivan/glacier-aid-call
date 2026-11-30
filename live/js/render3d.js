/* render3d.js — Mount Baker Highway, drawn.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * The look Douglas asked for: Flight Sim Toolkit / Hard Drivin' flat-shaded
 * polygons for the world, razor-sharp signage on top of it. So the terrain is
 * a genuinely low-poly ribbon — but every vertex in it is a real USGS 3DEP
 * elevation sample, and the ribbon follows the real OSM centreline. The
 * blockiness is a rendering choice, not a shortcut around the data.
 *
 * The corridor is rebuilt only when the player crosses a 20 m station, not
 * every frame; between rebuilds the camera simply moves through it.
 */
(function (global) {
  'use strict';

  var T = global.THREE;

  var AHEAD = 150;      // stations drawn ahead (150 x 20 m = 3 km)
  var BEHIND = 10;

  /* --- the view rig --------------------------------------------------------
   *
   * Douglas: "sort of like a flight simulator — you could give me chase views
   * and a rear view and such, but you need to make me new keys for it and
   * explain it in the command reference."
   *
   * Every field is expressed in the road's own frame, so a view is correct
   * whichever way the mission runs. `look` is the one that matters most: +1
   * looks the way you are travelling, -1 looks back down the road. It is
   * multiplied by `dir` further down, so REAR means rear-of-travel on a climb
   * exactly as it does on a descent.
   *
   *   back   metres behind the rig (negative = in front of it)
   *   bspd   extra metres of trail per m/s of speed
   *   h      camera height above the road
   *   hspd   extra height per m/s — the camera rises as you wind it on
   *   latK   how much of the player's lateral position the camera tracks
   *   yawK   how far it leans out of the corner
   *   laK    look-ahead distance multiplier
   *   side   fixed lateral offset, for the trackside camera
   *
   * CHASE is the OutRun/Rad Racer default and its numbers are unchanged from
   * the tuned original — adding the system must not retune the game.
   */
  var VIEWS = [
    { name: 'CHASE', back: 8.6, bspd: 0.14, h: 3.15, hspd: 0.03,
      latK: 0.90, yawK: 0.85, look: 1, laK: 1.00, fov: 66 },
    { name: 'CHASE FAR', back: 17.0, bspd: 0.22, h: 5.60, hspd: 0.05,
      latK: 0.75, yawK: 0.60, look: 1, laK: 1.15, fov: 60 },
    { name: 'BUMPER', back: -2.30, bspd: 0.0, h: 0.95, hspd: 0.0,
      latK: 1.00, yawK: 0.15, look: 1, laK: 0.90, fov: 74, hideRig: true },
    { name: 'COCKPIT', back: 0.55, bspd: 0.0, h: 1.85, hspd: 0.0,
      latK: 1.00, yawK: 0.25, look: 1, laK: 0.95, fov: 70, hideRig: true },
    { name: 'REAR', back: 0.20, bspd: 0.0, h: 2.45, hspd: 0.0,
      latK: 1.00, yawK: 0.30, look: -1, laK: 0.65, fov: 70 },
    { name: 'TRACKSIDE', back: 13.0, bspd: 0.10, h: 6.20, hspd: 0.02,
      latK: 0.15, yawK: 0.0, look: 1, laK: 0.55, fov: 52, side: 11.0 }
  ];

  function Renderer(canvas, track, era, rigIndex) {
    this.track = track;
    this.era = era;
    this.rigIndex = rigIndex || 0;
    this.baseStation = -99999;
    this.viewMode = 0;      // CHASE — the OutRun default, always the boot state
    this.mirror = false;

    var r = new T.WebGLRenderer({
      canvas: canvas, antialias: true, powerPreference: 'high-performance'
    });
    r.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    this.gl = r;

    var scene = new T.Scene();
    this.scene = scene;
    /* far 10000 — was 6000 and culled the entire ambient-aircraft catalogue
     * (jets spawned at R≈9000). Terrain skyline + airliners need the headroom. */
    this.camera = new T.PerspectiveCamera(66, 16 / 9, 0.6, 10000);

    this.sun = new T.DirectionalLight(0xffffff, 1.25);
    this.sun.position.set(-0.4, 1, 0.55);
    scene.add(this.sun);
    this.amb = new T.HemisphereLight(0xcfe0ee, 0x40402f, 0.85);
    scene.add(this.amb);

    this.buildSky();
    this.buildCorridor();
    this.buildRoad();
    this.poolPoles();
    this.poolSigns();
    this.poolCars();
    this.buildRig();
    // the forest, banded by real elevation
    if (global.AidTrees) {
      global.AidTrees.init(T);
      this.forest = new global.AidTrees.Forest(track);
      this.scene.add(this.forest.root);
    }
    /* The Nooksack. Douglas: "accurately model the curve of the Nooksack River
     * all through there." Every bend is the real bend -- build_river.py
     * projects the OSM waterway onto this same centreline, so the river sits
     * at its true offset and its true bed elevation. That is what makes the
     * Devil's Eyebrow overlook work: there is genuinely something down there.
     * Built once for the whole stage rather than per window, because a river
     * does not move and 660 points is nothing. */
    this.buildRiver();
    this._worldTrack = track;
    this.buildMist();
    this.buildHov();
    /* the SkyTrain as envisaged (skytrain.js): pooled like the HOV marks */
    if (global.AidSkyTrain) global.AidSkyTrain.build(this);

    /* Real-time weather. The kernel has been deciding grip and visibility for
     * a dozen versions; this is the half you can see. */
    if (global.AidWeather) {
      global.AidWeather.init(T);
      this.weather = new global.AidWeather.Weather(scene, T);
    }
    /* THE FLARE TAPER. Built once, laid when the scene or the carry state
     * changes, flickered per frame. See flares.js for why it is only ever
     * visible at the two ends of a scene. */
    if (global.AidFlares) {
      global.AidFlares.init(T);
      this.flares = new global.AidFlares.Flares(scene, T);
      /* apparatus and fire live with the flares because they ARE the scene --
       * same two windows, same trigger, same hide */
      this.sceneKit = new global.AidFlares.Scene(scene, T);
      /* live roadway blasts — same fire/kaboom grammar, not pinned to sceneM */
      if (global.AidFlares.RoadBlasts) {
        this.roadBlasts = new global.AidFlares.RoadBlasts(scene, T);
      }
      this.wx = { kind: 'clear', intensity: 0, fog: 0 };
    }

    this.applyEra(era);
  }

  // ---- sky ------------------------------------------------------------------
  Renderer.prototype.buildSky = function () {
    /* ---- WHY THE SKY WAS DRAB -------------------------------------------
     *
     * Douglas: "do something about the colors in the game being kind of drab
     * but keep it realistic to real-life driving and scenery. give us nice
     * sunsets and the occasionally really nice sky colors."
     *
     * The old dome was TWO COLOURS, both constants off the era table, lerped
     * top to bottom and then uniformly darkened by the light level. Three
     * things were wrong with that and they compound:
     *
     *   - A real sky is not a two-stop ramp. The band just above the horizon
     *     is a different hue from the zenith, not an interpolation of it --
     *     that is the whole visual signature of atmosphere.
     *   - The sunset was EVERYWHERE. A colour ramp with no direction in it
     *     puts the same orange behind you as in front, which reads as a filter
     *     rather than as a sunset, and the brain rejects it instantly.
     *   - Darkening a daylight colour is not what night looks like. Night is a
     *     different HUE -- blue-violet -- not a dimmer beige.
     *
     * So: three stops, plus a DIRECTIONAL warm band keyed to where the sun
     * actually is. When you are westbound on SR-542 at dusk the glow is ahead
     * of you through the windscreen, and in the mirror it is not. That single
     * property is most of what sells it.
     *
     * The palette itself comes from AidDaylight.sky(), which drives it off the
     * real solar elevation and the weather -- see daylight.js for the colours
     * and for what is being aimed at. */
    var g = new T.SphereGeometry(4200, 24, 16);
    var m = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false,
      uniforms: {
        top:     { value: new T.Color(0x4f7fc4) },
        mid:     { value: new T.Color(0x8fa9be) },
        bot:     { value: new T.Color(0xd8d2c0) },
        glowC:   { value: new T.Color(0xff9b45) },
        glowAmt: { value: 0.0 },
        sunDir:  { value: new T.Vector3(-0.4, 0.4, 0.55) }
      },
      vertexShader:
        'varying vec3 vDir; void main(){ vDir = position;' +
        'gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'uniform vec3 top; uniform vec3 mid; uniform vec3 bot;',
        'uniform vec3 glowC; uniform float glowAmt; uniform vec3 sunDir;',
        'varying vec3 vDir;',
        'void main(){',
        '  vec3 d = normalize(vDir);',
        '  float t = clamp(d.y * 1.5 + 0.28, 0.0, 1.0);',
        /* two segments, so the horizon band keeps its own hue */
        '  vec3 c = t < 0.5 ? mix(bot, mid, t * 2.0)',
        '                   : mix(mid, top, (t - 0.5) * 2.0);',
        /* THE DIRECTIONAL BAND. Azimuth agreement with the sun, tightened by a
         * cube, times a falloff away from the horizon -- which is the shape a
         * real sunset actually has. */
        '  vec2 dh = normalize(vec2(d.x, d.z) + vec2(1e-5));',
        '  vec2 sh = normalize(vec2(sunDir.x, sunDir.z) + vec2(1e-5));',
        '  float az = max(0.0, dot(dh, sh));',
        '  float band = pow(az, 3.0) * pow(max(0.0, 1.0 - abs(d.y) * 2.4), 2.0);',
        '  c = mix(c, glowC, clamp(band * glowAmt, 0.0, 1.0));',
        '  gl_FragColor = vec4(c, 1.0);',
        '}'
      ].join('\n')
    });
    this.sky = new T.Mesh(g, m);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  };

  /* Subdivision. The stations are 20 m apart, which at the tight corners is a
   * visible facet as well as a heading kink. Splitting each station into SUB
   * spline samples costs vertices and buys smoothness; the geometry still
   * passes through every surveyed point. */
  var SUB = 3;

  // ---- terrain corridor -----------------------------------------------------
  Renderer.prototype.buildCorridor = function () {
    var lanes = this.track.offsets.length;
    var rows = AHEAD + BEHIND;
    var quads = (rows - 1) * SUB * (lanes - 1);
    var verts = quads * 6;                       // non-indexed => flat shading
    var g = new T.BufferGeometry();
    this.terrPos = new Float32Array(verts * 3);
    this.terrCol = new Float32Array(verts * 3);
    g.setAttribute('position', new T.BufferAttribute(this.terrPos, 3));
    g.setAttribute('color', new T.BufferAttribute(this.terrCol, 3));
    var m = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.terrain = new T.Mesh(g, m);
    this.terrain.frustumCulled = false;
    this.scene.add(this.terrain);
  };

  /* THE DIVIDED CROSS-SECTION, in one place.
   * rebuildRoad draws it and the traffic loop has to place cars into it;
   * when the two held their own copies of these numbers they disagreed,
   * and cars ended up in the median. */
  /* ---- HOW MANY LANES, AND WHERE ------------------------------------------
   *
   * Douglas: "we still have not properly made the freeways like six lanes
   * going one way and six lanes going the other way with the appropriate
   * median in the middle."
   *
   * NL was a single constant of 3, so every mile of every divided stage was
   * three lanes each way -- the Skagit flats and downtown Seattle drawn
   * identically. That is both less than he asked for and less than the real
   * road: I-5 genuinely widens from two each way at the Canadian line to six
   * or more each way through the Seattle core once the express lanes and the
   * collector-distributor roadways are counted, and BC-99 does the same thing
   * through Richmond.
   *
   * So the lane count is now a function of WHERE YOU ARE, and it delivers the
   * six-and-six he asked for in the places a freeway actually has it. The
   * bands are on each stage's own milepost scale, widest first:
   *
   *   I-5 south of Everett      6 each way   the metropolitan core
   *   I-5 Everett - Marysville  5
   *   I-5 Skagit - Bellingham   3
   *   I-5 north of Bellingham   2            the run up to the Peace Arch
   *   BC-99 Richmond - Oak St   6            through the city
   *   BC-99 Delta - Richmond    4
   *   BC-1 Trans-Canada         5
   *
   * `NL` remains as the DEFAULT so nothing that reads it statically breaks;
   * lanesAt() is what the road builder and the traffic placer both call. */
  var DIV = { lane: 3.66, NL: 3, NLMAX: 6, med: 15.0, sh: 1.9 };
  DIV.W = DIV.lane * DIV.NL;
  DIV.cw = DIV.W / 2;

  /* [ milepost at or beyond which..., lanes each way ] -- descending, so the
   * first row whose test passes wins. `dir` in MP_SCALE decides whether a
   * milepost counts up or down, so these are written as literal windows. */
  var LANE_BANDS = {
    /* Washington interstate mileposts count UP from Oregon, so downtown
     * Seattle is the LOW numbers and the Canadian border is the high ones. */
    harborview_i5: [
      { below: 180, lanes: 6 },      // Everett south into the city
      { below: 200, lanes: 5 },      // Marysville - Everett
      { below: 232, lanes: 4 },      // the Skagit valley
      { below: 258, lanes: 3 },      // Mount Vernon - Bellingham
      { below: 999, lanes: 2 }       // north of Bellingham
    ],
    i5_north_peacearch: [
      { below: 258, lanes: 3 },
      { below: 999, lanes: 2 }       // Ferndale to the line is two each way
    ],
    /* BC-99 is measured in kilometres FROM the border, so it counts the other
     * way: the city is the high numbers. */
    peacearch_vgh: [
      { above: 64, lanes: 6 },       // Oak Street Bridge and the run-in
      { above: 40, lanes: 4 },       // Richmond and the tunnel approach
      { above: -1, lanes: 3 }        // Delta and the White Rock end
    ],
    lynden_vgh: [
      { above: 96, lanes: 6 },
      { above: 60, lanes: 5 },
      { above: -1, lanes: 3 }
    ],
    fraser_vgh: [
      { above: 92, lanes: 6 },       // Vancouver
      { above: 55, lanes: 5 },       // Port Mann and the Surrey approach
      { above: -1, lanes: 4 }        // the valley
    ]
  };

  /** Lanes each way at this milepost. Two is the floor; NLMAX the ceiling. */
  function lanesAt(stageId, mp) {
    var bands = LANE_BANDS[stageId];
    if (!bands) return DIV.NL;
    for (var i = 0; i < bands.length; i++) {
      var b = bands[i];
      if (b.below !== undefined && mp < b.below) return b.lanes;
      if (b.above !== undefined && mp > b.above) return b.lanes;
    }
    return DIV.NL;
  }
  DIV.lanesAt = lanesAt;
  /* ---- HOV LANES (v6.96) --------------------------------------------------
   *
   * Douglas asked for the leftmost lanes to be HOV "as appropriate to truly
   * which stretches of freeway in real-life, in US and Canada both".
   *
   * THE RESEARCH CHANGED THE SCOPE, and that is the useful part. WSDOT's
   * I-5 HOV lanes have their NORTHERN TERMINUS at SR-529 by Marysville --
   * the 2024 northbound extension runs Marine View Drive (MP 195) to the
   * SR-529 bridge and stops. Every mile of I-5 north of there, which is the
   * whole Whatcom and Skagit corridor this game spends most of its time on,
   * HAS NO HOV LANE AT ALL. So this is a narrow, sourced band list rather
   * than "the left lane is HOV on freeways", which would have been wrong for
   * most of the road.
   *
   * CANADA IS DELIBERATELY EMPTY. BC Highway 99 through Richmond carries BUS
   * SHOULDERS rather than diamond HOV lanes, and the Oak Street Bridge is
   * four lanes. Highway 1 has HOV in Metro Vancouver but the game's Vancouver
   * runs use 99 and Oak. Nothing here is confirmed well enough to draw a
   * diamond on, and an invented HOV lane is worse than an absent one -- see
   * GEODATA_PROVENANCE. Add entries when a source turns up, not before.
   *
   * Bands are stage fractions, which is how harborview_i5 is addressed
   * elsewhere. MP 195 (Everett) to MP 164 (Harborview) is roughly the
   * southern third of that stage as it is laid out. */
  var HOV_BANDS = {
    /* Bellingham -> Seattle. HOV only once you are south of Marysville. */
    harborview_i5: [{ from: 0.62, to: 1.00, note: 'Everett/SR-529 south' }]
    /* i5_north_peacearch: none -- north of the HOV terminus entirely.
     * peacearch_vgh / point_roberts_vgh / fraser_vgh: see the note above. */
  };
  function hovAt(stageId, frac) {
    var b = HOV_BANDS[stageId];
    if (!b) return false;
    for (var i = 0; i < b.length; i++) {
      if (frac >= b[i].from && frac <= b[i].to) return true;
    }
    return false;
  }
  DIV.HOV_BANDS = HOV_BANDS;
  DIV.hovAt = hovAt;

  DIV.LANE_BANDS = LANE_BANDS;

  // ---- road ribbon ----------------------------------------------------------
  Renderer.prototype.buildRoad = function () {
    var rows = AHEAD + BEHIND;
    /* An undivided two-lane uses 4 strips (shoulder, lane, lane, shoulder).
     * A DIVIDED freeway at NLMAX lanes each way uses
     *
     *     outer shoulder + NLMAX opposing lanes + inner shoulder
     *   + MEDIAN
     *   + inner shoulder + NLMAX of your lanes + outer shoulder
     *
     * = 2 * NLMAX + 5. At six each way that is SEVENTEEN, which is why this is
     * derived rather than typed: it was 8 when the freeway went from four
     * lanes to six and had to be found by hand, and it would have been wrong
     * again now. Allocated for the maximum so a stage can change class -- or a
     * single stage can widen from two lanes to six as it enters the city --
     * without reallocating a buffer mid-run.
     *
     * The harness asserts this expression against the longest `kinds` array
     * rebuildRoad can produce, because the failure mode is silent: a road with
     * the far carriageway simply missing off the end of the buffer. */
    var strips = 2 * DIV.NLMAX + 5;
    this.maxStrips = strips;
    var verts = (rows - 1) * SUB * strips * 6;
    var g = new T.BufferGeometry();
    this.roadPos = new Float32Array(verts * 3);
    this.roadCol = new Float32Array(verts * 3);
    g.setAttribute('position', new T.BufferAttribute(this.roadPos, 3));
    g.setAttribute('color', new T.BufferAttribute(this.roadCol, 3));
    var m = new T.MeshLambertMaterial({
      vertexColors: true, flatShading: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    this.road = new T.Mesh(g, m);
    this.road.frustumCulled = false;
    this.scene.add(this.road);

    /* Centre line, drawn as its own thin ribbon so striping can change per era.
     *
     * Sized for the WIDEST case, which is no longer two stripes. A divided
     * carriageway at NLMAX lanes carries NLMAX-1 lane lines plus two edge
     * lines, on each of two carriageways: 2 * (NLMAX + 1). A six-lane freeway
     * with no lane markings at all is the single most obvious way to draw an
     * unconvincing interstate, and until now that is exactly what this drew --
     * one dashed centreline down the middle of the driver's own lanes, which
     * is a two-lane road's marking scheme applied to a motorway. */
    this.maxStripes = 2 * (DIV.NLMAX + 1);
    var lv = (rows - 1) * SUB * this.maxStripes * 6;
    var lg = new T.BufferGeometry();
    this.linePos = new Float32Array(lv * 3);
    this.lineCol = new Float32Array(lv * 3);
    this.lineAlpha = new Float32Array(lv);
    lg.setAttribute('position', new T.BufferAttribute(this.linePos, 3));
    lg.setAttribute('color', new T.BufferAttribute(this.lineCol, 3));
    lg.setAttribute('alpha', new T.BufferAttribute(this.lineAlpha, 1));
    var lm = new T.ShaderMaterial({
      transparent: true,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader:
        'attribute float alpha; attribute vec3 color; varying vec3 vC;' +
        'varying float vA; void main(){ vC = color; vA = alpha;' +
        'gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader:
        'varying vec3 vC; varying float vA; void main(){' +
        'if (vA < 0.5) discard; gl_FragColor = vec4(vC, 1.0); }'
    });
    this.line = new T.Mesh(lg, lm);
    this.line.frustumCulled = false;
    this.scene.add(this.line);
  };

  /* --- the river ----------------------------------------------------------
   * A flat ribbon following the projected polyline, laid at the bed elevation
   * the projection measured. Pale grey-green: the North Fork is a braided
   * glacial gravel-bed river carrying rock flour, not a blue canal, and that
   * milky colour is one of the most recognisable things about it.
   *
   * GLISTEN: Phong with a hard specular catches the real DirectionalLight
   * (the sun). FLOOD: weather.kind === 'flood' muddies the colour — same
   * February / atmospheric-river months that raise the Nooksack. */
  Renderer.prototype.buildRiver = function () {
    var self = this;
    if (this.riverGroup) {
      this.scene.remove(this.riverGroup);
      this.riverGroup.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
    }
    (this._riverMats || []).forEach(function (m) { m.dispose(); });
    this.riverGroup = new T.Group();
    this.scene.add(this.riverGroup);
    this._riverMats = [];
    var riverTrack = this.track, riverGroup = this.riverGroup;
    var id = riverTrack && riverTrack.id;
    if (!id) return;
    global.AidTrack.optionalJSON('data/river_' + id + '.json').then(function (d) {
      if (self.track !== riverTrack || self.riverGroup !== riverGroup) return;
      if (!d || !d.rivers) return;
      /* glacial flour base — MeshPhong so the sun can glisten off the surface */
      var mat = new T.MeshPhongMaterial({
        color: 0x7f9294,
        specular: 0xdde8ea,
        shininess: 72,
        flatShading: true,
        transparent: true,
        opacity: 0.94
      });
      self._riverMats.push(mat);
      /* THE RIVER WAS IN MIDAIR, AND IT WAS THIS CONSTANT (v6.83).
       *
       * Douglas: "we also notice the nooksack river is in midair, if i'm not
       * mistaking it for fog ... get the rivers down in the base of the
       * ravines and not in midair."
       *
       * The bed was pinned at a FIXED -3.0 m below the ROAD, everywhere. On
       * flat valley floor that reads fine, which is why it survived. But the
       * road climbs banks, crosses on decks and runs shelves above the water
       * -- and the river dutifully climbed with it, hanging three metres
       * under the carriageway with the real ravine floor tens of metres
       * below. A constant offset from the ROAD cannot describe a river,
       * because a river is a property of the GROUND.
       *
       * `groundAt(stationF, lateral)` is the terrain surface at that point,
       * already expressed relative to the road (the same reference putTerrain
       * uses for footings). Seating the water on it puts the Nooksack in the
       * bottom of its own ravine at every station, and it costs nothing at a
       * bridge because the terrain is genuinely down there. Falls back to the
       * old constant if a stage has no DEM band at that lateral. */
      var trk = riverTrack;
      function bedDz(stF, lat) {
        var g = trk.groundAt ? trk.groundAt(stF, lat) : NaN;
        if (!isFinite(g)) return -3.0;
        /* water surface sits just under the bank it has cut */
        return g - 0.6;
      }
      for (var i = 0; i < d.rivers.length; i++) {
        var riv = d.rivers[i], pts = riv.pts, hw = riv.widthM / 2;
        if (pts.length < 2) continue;
        var v = [];
        for (var j = 0; j < pts.length - 1; j++) {
          var a = pts[j], b = pts[j + 1];
          var afS = a[0] / trk.step, bfS = b[0] / trk.step;
          /* ONE water level across the section: sample the channel centre and
           * use it for both banks, or the surface tilts with the bank slope
           * and reads as a ramp rather than as water. */
          var aDz = bedDz(afS, a[1]), bDz = bedDz(bfS, b[1]);
          var wa0 = self.worldAtF(afS, a[1] - hw, aDz, {});
          var wa1 = self.worldAtF(afS, a[1] + hw, aDz, {});
          var wb0 = self.worldAtF(bfS, b[1] - hw, bDz, {});
          var wb1 = self.worldAtF(bfS, b[1] + hw, bDz, {});
          v.push(wa0.x, wa0.y, wa0.z, wb0.x, wb0.y, wb0.z, wb1.x, wb1.y, wb1.z);
          v.push(wa0.x, wa0.y, wa0.z, wb1.x, wb1.y, wb1.z, wa1.x, wa1.y, wa1.z);
        }
        if (!v.length) continue;
        var g = new T.BufferGeometry();
        g.setAttribute('position',
          new T.Float32BufferAttribute(new Float32Array(v), 3));
        g.computeVertexNormals();
        var mesh = new T.Mesh(g, mat);
        mesh.frustumCulled = false;
        self.riverGroup.add(mesh);
      }
    }).catch(function () { /* file:// or missing data: no river, no crash */ });
  };

  /* per-frame: muddy in flood, sharper glisten in bright low sun */
  Renderer.prototype.updateRiverLook = function () {
    if (!this._riverMats || !this._riverMats.length) return;
    var wx = this.wx || {};
    var flood = wx.kind === 'flood';
    var I = flood ? (wx.intensity || 0.6) : 0;
    var L = this.lightLevel === undefined ? 1 : this.lightLevel;
    /* glacial flour (clear) vs silty chocolate (flood crest) */
    var clear = 0x7f9294, mud = 0x6a5340;
    var col = flood ? mud : clear;
    /* specular hardens when the sun is low and bright — real glisten */
    var shin = flood ? 18 : (28 + 60 * Math.min(1, L));
    var spec = flood ? 0x6a6058 : 0xdde8ea;
    for (var i = 0; i < this._riverMats.length; i++) {
      var m = this._riverMats[i];
      if (m.color) m.color.setHex(col);
      if (m.specular) m.specular.setHex(spec);
      m.shininess = shin;
      m.opacity = flood ? (0.88 + 0.08 * I) : 0.94;
    }
  };

  // ---- pooled props ---------------------------------------------------------
  Renderer.prototype.poolPoles = function () {
    this.polePool = [];
    this.poleGroup = new T.Group();
    this.scene.add(this.poleGroup);
  };

  Renderer.prototype.poolSigns = function () {
    this.signGroup = new T.Group();
    this.scene.add(this.signGroup);
    this.signPool = [];
  };

  Renderer.prototype.poolCars = function () {
    this.carGroup = new T.Group();
    this.scene.add(this.carGroup);
    this.cars = [];
    for (var i = 0; i < 48; i++) {
      /* Bootstrap placeholders only — real kind comes from the kernel on the
       * first syncCarKind() (log trucks, exotics, hazmat, etc.). i%6 is NOT
       * the mix; do not treat it as the road population. */
      var c = global.AidCars.build(T, 0, this.era);
      c.visible = false;
      this.cars.push(c);
      this.carGroup.add(c);
    }
    this.carKind = [];
    this.carCargo = [];
  };

  Renderer.prototype.buildRig = function () {
    if (this.rig) this.scene.remove(this.rig);
    this.rig = global.AidCars.buildAmbulance(T, this.era, this.rigIndex || 0);
    this.scene.add(this.rig);
    this._rigIsHeli = false;
    this._heliAirframe = -1;
  };

  /**
   * Swap the hero mesh between the ambulance and an era-correct helicopter.
   * Called from update() when state.alt / phase FLIGHT is active. Cheap when
   * the airframe index has not changed.
   */
  Renderer.prototype.ensureFlightRig = function (flying, airframe) {
    var wantHeli = !!flying && global.AidChoppers;
    var af = (airframe === undefined || airframe === null) ? 3 : (airframe | 0);
    if (wantHeli) {
      if (this._rigIsHeli && this._heliAirframe === af) return;
      if (this.rig) this.scene.remove(this.rig);
      this.rig = global.AidChoppers.build(T, af);
      this.scene.add(this.rig);
      this._rigIsHeli = true;
      this._heliAirframe = af;
    } else if (this._rigIsHeli) {
      this.buildRig();
    }
  };

  // ---- era ------------------------------------------------------------------
  Renderer.prototype.applyEra = function (era) {
    this.era = era;
    this.scene.fog = new T.Fog(era.fog, era.fogNear, era.fogFar);
    this.gl.setClearColor(era.fog, 1);
    /* The era supplies an OPENING colour only; from the first frame onward the
     * palette comes from the sun -- see the sky block in update(). The middle
     * stop is seeded halfway so a frame drawn before the first update() still
     * has a sane three-stop ramp rather than an undefined uniform. */
    this.sky.material.uniforms.top.value.setHex(era.sky);
    this.sky.material.uniforms.mid.value.setHex(
      global.AidDaylight && global.AidDaylight.lerpHex
        ? global.AidDaylight.lerpHex(era.sky, era.horizon, 0.5) : era.sky);
    this.sky.material.uniforms.bot.value.setHex(era.horizon);
    this.amb.color.setHex(era.sky);
    this.buildRig();
    for (var i = 0; i < this.cars.length; i++) {
      this.carGroup.remove(this.cars[i]);
      /* Force rebuild on next syncCarKind — do not re-seed i%6 silhouettes. */
      this.cars[i] = global.AidCars.build(T, 0, era);
      this.cars[i].visible = false;
      this.carGroup.add(this.cars[i]);
      if (this.carKind) this.carKind[i] = -1;
      if (this.carCargo) this.carCargo[i] = -1;
    }
    /* THE SEASON REACHES THE FOREST.
     *
     * Forest.setSeason() has existed since the trees did and NOTHING EVER
     * CALLED IT -- the seventh time in this project that the feature was
     * written and the wiring was not. So the alder and the maple stayed
     * summer green in every month of every era, the winter bare-branch colour
     * was unreachable, and the Vancouver cherries could not bloom.
     *
     * This is the one place that knows both the renderer's era and its month,
     * which is why it belongs here rather than in the frame loop. */
    if (this.forest && this.forest.setSeason) {
      this.forest.setSeason(era.month || this.month || 7);
    }
    this.baseStation = -99999;      // force a corridor rebuild with new colours
    this.propBase = undefined;      // and the props, which are era-dated
    this._poleTpl = null;           // pole templates are era-specific designs
    this._polePool = [];
  };

  // ---- world position helpers -----------------------------------------------
  /* Fractional-station lookup on the SAME spline the rig rides. If the mesh
   * used chords while the rig used the spline they would part company by the
   * sagitta — 1.9 m at the 27 m hairpin — and the ambulance would visibly cut
   * outside its own road. */
  /* Writes into `out`. Allocating a fresh {x,y,z} per vertex would mean about
   * forty thousand short-lived objects per rebuild — which is the very thing
   * that was causing the stutter, so the fix must not reintroduce it. */
  var _w = {}, _q0 = {}, _q1 = {}, _q2 = {}, _q3 = {};
  Renderer.prototype.worldAtF = function (stationF, lateral, dz, out) {
    var t = this.track;
    var p = this.posAtMetres(stationF * t.step, lateral, _w);
    out.x = p.x;
    out.y = p.y + (dz || 0);
    out.z = p.z;
    return out;
  };

  Renderer.prototype.worldAt = function (i, lateral, dz) {
    return this.worldAtF(i, lateral, dz, {});
  };

  // Terrain colour from altitude and slope: forest low, meadow mid, rock and
  // snow high. The tree line on Baker really is a hard edge and this reads it
  // straight off the DEM rather than painting it by hand.
  Renderer.prototype.groundColour = function (z, rel, out) {
    var e = this.era;
    var snowLine = 1250, rockLine = 1050, meadowLine = 780;
    var c;
    if (z > snowLine) c = e.snow;
    else if (z > rockLine) c = e.rock;
    else if (z > meadowLine) c = e.meadow;
    else c = e.forest;
    var r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
    // steep ground reads as rock regardless of height
    var steep = Math.min(1, Math.abs(rel) / 90);
    var rr = ((e.rock >> 16) & 255) / 255, rg = ((e.rock >> 8) & 255) / 255,
        rb = (e.rock & 255) / 255;
    out[0] = r + (rr - r) * steep;
    out[1] = g + (rg - g) * steep;
    out[2] = b + (rb - b) * steep;
  };

  /* WATER IS NOT LAND (2026-09-18, Oak Street Bridge). The city plot grid,
   * the last-mile pads and the forest all sample the ground and know nothing
   * of the water catalogue, so Vancouver's towers stood in the North Arm
   * beside the bridge. The same TRACK_WATER rows that draw the water now
   * mask placement: a disc around each body's centre, a little larger than
   * the drawn slabs. Built per rebuild for the window in view. */
  Renderer.prototype.buildWaterMask = function (start, rows) {
    var t = this.track, C = global.AidCity, out = [];
    var wat = C && C.TRACK_WATER && C.TRACK_WATER[t.id];
    this._waterMask = out;
    if (!wat || !wat.length) return;
    var here = (start + rows * 0.5) * t.step, reach = rows * t.step + 3000;
    var dirW = this.dirNow || 1;
    for (var i = 0; i < wat.length; i++) {
      var W = wat[i];
      if (W.kind !== 'water') continue;
      var wM = NaN;
      if (W.at != null && isFinite(W.at)) wM = t.length * W.at;
      else if (W.frac != null && isFinite(W.frac)) wM = t.length * W.frac;
      else if (W.mp != null && t.metresAtMilepost) wM = t.metresAtMilepost(W.mp);
      else if (W.km != null && isFinite(W.km)) wM = W.km * 1000;
      if (!isFinite(wM) || Math.abs(wM - here) > reach) continue;
      var p = this.posAtMetres(wM, (W.lat != null ? W.lat : -900) * dirW, {});
      var w = Math.min(W.w || 360, 400), d = Math.min(W.d || 440, 520);
      out.push({ x: p.x, z: p.z, r2: Math.pow(Math.max(w, d) * 0.55, 2) });
    }
  };
  Renderer.prototype.inWater = function (x, z) {
    var m = this._waterMask;
    if (!m) return false;
    for (var i = 0; i < m.length; i++) {
      var dx = x - m[i].x, dz = z - m[i].z;
      if (dx * dx + dz * dz < m[i].r2) return true;
    }
    return false;
  };

  // ---- the rebuild ----------------------------------------------------------
  Renderer.prototype.rebuild = function (station) {
    var t = this.track, off = t.offsets, lanes = off.length;
    var start = Math.max(0, station - (this.dirNow === -1 ? AHEAD - 1 : BEHIND));
    var rows = Math.min(AHEAD + BEHIND, t.n - start);
    this.baseStation = station;
    this.rowStart = start;
    this.rows = rows;

    var P = this.terrPos, C = this.terrCol, p = 0;
    var col = [0, 0, 0];
    var i, L, a, b;

    /* Keep the mountain out of the road.
     *
     * The corridor's innermost samples sit at 0 and +/-18 m. A 1 m lidar DEM
     * at 18 m off the centreline is frequently already up the cut bank — so
     * the quad spanning 0 to 18 interpolated linearly from road level to
     * several metres up, and that slope crossed straight over the asphalt.
     * That is the mountainside lying on the carriageway.
     *
     * The road is about 7 m wide, so ground within 20 m of the centreline is
     * held down near road level and only then allowed to climb, at a slope a
     * real cut can plausibly manage. The terrain still comes from the DEM;
     * it is only forbidden from doing so on top of the highway. */
    /* STILL NOT ENOUGH, v2.00. Douglas: "we still to this moment have the
     * mountain going over the roadway like it blocks view of the vehicle
     * during gameplay -- it's not an issue lower down near the towns and
     * cities, but clearly we still have that problem."
     *
     * "Not an issue lower down" is the diagnostic. Down the valley the ground
     * either side is nearly flat, so the old 0.6 slope never bit. Up the
     * mountain the DEM climbs hard the moment it leaves the shoulder, and a
     * 0.6 rise-over-run is a 31 degree wall starting only 20 m out -- 24 m
     * tall by the time it is 60 m off the centreline. On the inside of a
     * switchback that wall stands between the chase camera and the ambulance.
     *
     * Three changes, all of them about sight lines rather than about terrain:
     *   - the protected corridor widens 20 m -> 30 m, so the cut face starts
     *     beyond where the camera swings on a hairpin
     *   - the slope softens 0.6 -> 0.38, a ~21 degree cut, which is still a
     *     steep mountain cut and no longer a parapet
     *   - a NEAR CEILING: within 55 m of the centreline nothing may rise above
     *     6 m, which is above the ambulance and below the camera's sight line.
     *     Past that the DEM is free to be a mountain again.
     *
     * The terrain still comes from real 3DEP lidar. It is only forbidden from
     * standing between the player and their own vehicle. */
    function clampNearRoad(h, off) { return t.clampNearRoad(h, off); }

    /* ONE GROUND (2026-09-18): the world-coordinate heightfield replaces
     * the ribbon unless the A/B flag asks for the ribbon. Built once per
     * track; attached to the track so groundAt() reads the same field. */
    var useWorld = !!(global.AidWorldSurface) &&
                   !(global.__aidDebug && global.__aidDebug.ribbonTerrain);
    if (useWorld) {
      if (!this.worldSurface || this.worldSurface.track !== t) {
        this.worldSurface = new global.AidWorldSurface.WorldSurface(this);
      }
      t.worldSurface = this.worldSurface;
      this.worldSurface.mesh(start, rows);
      this.buildWaterMask(start, rows);
      this.rebuildRoad(start, rows);
      this.rebuildProps(start, rows);
      if (this.forest) this.forest.rebuild(this, start, rows);
      return;
    }
    if (t.worldSurface) t.worldSurface = null;
    if (this._worldTerrain) {
      /* back to the ribbon: restore its own buffers */
      this._worldTerrain = false;
      var lanesR = t.offsets.length, quadsR = (AHEAD + BEHIND - 1) * SUB * (lanesR - 1);
      this.terrPos = new Float32Array(quadsR * 18); this.terrCol = new Float32Array(quadsR * 18);
      this.terrain.geometry.setAttribute('position', new T.BufferAttribute(this.terrPos, 3));
      this.terrain.geometry.setAttribute('color', new T.BufferAttribute(this.terrCol, 3));
      this.terrain.geometry.setDrawRange(0, Infinity);
      P = this.terrPos; C = this.terrCol;
    }

    function push(v, c) {
      P[p] = v.x; P[p + 1] = v.y; P[p + 2] = v.z;
      C[p] = c[0]; C[p + 1] = c[1]; C[p + 2] = c[2];
      p += 3;
    }

    // corridor height at a fractional station, so subdivision has data
    function hAt(L, sf) {
      var a = sf | 0, fr = sf - a, b = Math.min(a + 1, t.n - 1);
      return t.corridor[L][a] + (t.corridor[L][b] - t.corridor[L][a]) * fr;
    }

    for (i = 0; i < rows - 1; i++) {
      for (var s = 0; s < SUB; s++) {
        var f0 = start + i + s / SUB;
        var f1 = start + i + (s + 1) / SUB;
        for (L = 0; L < lanes - 1; L++) {
          var oA = off[L], oB = off[L + 1];
          var hA0 = clampNearRoad(hAt(L, f0), oA);
          var hB0 = clampNearRoad(hAt(L + 1, f0), oB);
          var hA1 = clampNearRoad(hAt(L, f1), oA);
          var hB1 = clampNearRoad(hAt(L + 1, f1), oB);
          var v00 = this.worldAtF(f0, oA, hA0, _q0);
          var v01 = this.worldAtF(f0, oB, hB0, _q1);
          var v10 = this.worldAtF(f1, oA, hA1, _q2);
          var v11 = this.worldAtF(f1, oB, hB1, _q3);
          // one colour per quad keeps the facets honest and the look flat
          var mz = (v00.y + v11.y) * 0.5;
          var rel = (hA0 + hB0 + hA1 + hB1) * 0.25;
          this.groundColour(mz, rel, col);
          push(v00, col); push(v10, col); push(v11, col);
          push(v00, col); push(v11, col); push(v01, col);
        }
      }
    }
    while (p < P.length) { P[p] = 0; C[p] = 0; p++; }
    this.terrain.geometry.attributes.position.needsUpdate = true;
    this.terrain.geometry.attributes.color.needsUpdate = true;
    this.terrain.geometry.computeVertexNormals();

    this.buildWaterMask(start, rows);
    this.rebuildRoad(start, rows);
    this.rebuildProps(start, rows);
    if (this.forest) this.forest.rebuild(this, start, rows);
  };

  Renderer.prototype.rebuildRoad = function (start, rows) {
    var t = this.track, e = this.era;
    /* --- ROAD CLASS ---------------------------------------------------------
     *
     * Douglas: "your I-5 is going to need to be a much wider road apparatus,
     * much of which doesn't directly concern the ambulance yet MUST exist,
     * with the median" -- and then: "so will the appropriate Canadian freeways
     * too, both south of Vancouver and east of it."
     *
     * So this is a property of the STAGE, not of I-5, and BC-99 south of
     * Vancouver, Highway 91, Highway 17 and the Trans-Canada east of it all
     * inherit it the moment their stages exist.
     *
     * THE KEY DECISION: lateral 0 stays the centre of YOUR carriageway. It is
     * NOT the centre of the whole right-of-way. That keeps the kernel, the
     * physics, the patient model and every existing placement untouched -- a
     * divided road grows a median and an opposing carriageway on the +lateral
     * (LEFT of travel) side, matching two-lane oncoming at +AC_LANE and RHT
     * geography: when you are southbound the northbound half is to your left.
     * Had lateral 0 been the median centre instead, the ambulance would have
     * driven down the grass.
     *
     * The far carriageway is scenery. The player never touches it, but a
     * freeway that does not have one does not read as a freeway at all. */
    /* CITY LAST MILE: not a dressed freeway. When the approach is armed the
     * road mesh must be a single undivided street (lane each way + parking),
     * not six-and-six with a median. Playtest (v5.59): Harborview off-ramp
     * dropped into streets that still looked and felt like I-5. */
    var gs = this._gs || null;
    /* a driveway arrival is not a city street — it keeps the highway
     * cross-section and its kerbless gravel shoulder right up to the turn */
    var onCityStreet = !!(this.approach && this.approach.spec &&
                          !this.approach.driveway);
    var divided = !onCityStreet && !!(t.divided || (e && e.divided));
    var half = e.roadWidth / 2, sh = 1.9;
    if (onCityStreet) {
      half = (this.approach.halfW != null) ? this.approach.halfW : 5.8;
      sh = 1.4; /* parking / gutter, not freeway shoulder */
    } else if (gs && gs.fsHazard && gs._roadHalf > 0) {
      /* THE FS PINCH, DRAWN.
       *
       * game.js has just narrowed the carriageway the kernel is driving on
       * -- one lane over the Ruth Creek washout bypass, no shoulder on the
       * creek shelf. The road the player SEES has to be that road. A pinch
       * the physics knows about and the mesh does not is the same class of
       * fault as the traffic that was drawn thirty metres from where it
       * collided: two truths about one road.
       *
       * So the width comes from the number game.js handed the kernel, not
       * from a second copy of the table. */
      half = gs._roadHalf;
      sh = gs._roadSh || 0.15;
    }
    var edges, kinds;
    if (divided) {
      /* SIX LANES, THREE EACH WAY. Douglas: "there should fully be four or six
       * lanes of cars on these big freeways (also in Canada)", and "the entire
       * half of the freeway that is separate on the other side of the median
       * going the opposite direction, is totally missing."
       *
       * Two each way was never enough to read as an interstate. I-5 carries
       * three or more each way for most of the Bellingham-Seattle run, and
       * BC-99 through Richmond is the same. Three is also the width at which
       * the median stops looking like a wide shoulder and starts looking like
       * what it is -- the gap between two separate roads.
       *
       * Lane widths are the real ones: 12 ft travelled way, 10 ft outer
       * shoulder. The median at 15 m is the depressed grass section WSDOT uses
       * through the Skagit flats rather than the narrow barrier section found
       * in the urban core. */
      var med = DIV.med;              // depressed grass median
      var lane = DIV.lane;            // 12 ft, the standard travelled lane
      /* LANES ARE A PROPERTY OF THE PLACE, not of the class. See LANE_BANDS:
       * this is what makes the Seattle core six each way and the run up to
       * the Peace Arch two, on the same stage, without a seam. */
      var NL = lanesAt(t.id, t.milepostAt((start + rows * 0.4) * t.step));
      var W = lane * NL;
      /* LATERAL 0 IS THE CENTRE OF YOUR CARRIAGEWAY. This is the fix for the
       * fault Douglas hit on I-5: "it was telling me i was on the shoulder
       * when i was just trying to go from like 4th-left-lane to 2nd-left-lane,
       * so it was thinking it needed to do outrun/radracer appropriate
       * speed-killing to stop me going offroad."
       *
       * It was not a width problem, it was an ORIGIN problem. The carriageway
       * used to be laid out from lateral 0 OUTWARD, so with three lanes the
       * middle one sat at +5.5 m. The kernel measures the roadway as +/-4.6 m
       * about lateral 0 (AC_ROAD_HALF, sized for a genuine two-lane), so the
       * player was 0.9 m 'off the shoulder' while sitting square in the
       * middle lane of an interstate, eating the gravel drag the whole way.
       *
       * Centring the carriageway on 0 puts all three lanes inside the band:
       * lane centres land at -3.66, 0 and +3.66, comfortably within 4.6, and
       * the outer edges at +/-5.5 still read as the shoulder they are. The
       * median and the far carriageway simply move further left.
       *
       * Done here rather than in the kernel deliberately. The kernel ships as
       * prebuilt wasm and there is no compiler on this machine, so changing
       * AC_ROAD_HALF would desync the wasm from its JavaScript twin. The
       * renderer is the right place anyway: this is where the road's geometry
       * is decided, and the kernel's opinion of the roadway has not changed. */
      /* THE CROSS-SECTION, GENERATED RATHER THAN TYPED.
       *
       * Kernel / travel frame: +lateral = LEFT of travel (same as two-lane
       * oncoming at +AC_LANE). Right-hand traffic means:
       *
       *   YOUR half sits around lateral 0 (right half of the whole ROW)
       *   MEDIAN is to your LEFT (+side)
       *   OPPOSING half is further LEFT (+side) -- northbound when you go south
       *
       * Laid out from your outer verge (right / −) through the median to the
       * far outer verge (left / +):
       *
       *   your outer shoulder | NL of your lanes | your inner shoulder
       *   | MEDIAN |
       *   far inner shoulder | NL opposing lanes | far outer shoulder
       *
       * 2*NL + 5 strips. Lateral 0 remains the centre of YOUR carriageway. */
      var cw = W / 2;
      DIV.cwNow = cw;                 // the traffic placer needs today's width
      DIV.NLNow = NL;
      edges = [];
      kinds = [];
      var x = -(cw + sh);
      edges.push(x);
      x += sh; edges.push(x); kinds.push(0);          // your outer shoulder
      for (var yl = 0; yl < NL; yl++) {               // your lanes
        x += lane; edges.push(x); kinds.push(1);
      }
      x += sh; edges.push(x); kinds.push(0);          // your inner shoulder
      x += med; edges.push(x); kinds.push(2);         // THE MEDIAN
      x += sh; edges.push(x); kinds.push(0);          // far inner shoulder
      for (var fl = 0; fl < NL; fl++) {               // the opposing lanes
        x += lane; edges.push(x); kinds.push(1);
      }
      x += sh; edges.push(x); kinds.push(0);          // far outer shoulder

      /* ---- TRAVEL FRAME → TRACK FRAME ---------------------------------
       *
       * Edges above are TRAVEL laterals. The mesh consumes TRACK laterals
       * (left of increasing station), and the rig is drawn at
       * `state.lateral * dir`. Against the polyline (dir < 0) the world
       * mirrors: without this conversion the opposing half jumps to the
       * driver's right on every return / northbound leg.
       *
       * Negate + reverse so strip order stays left→right in track space. */
      if ((this.dirNow || 1) < 0) {
        var mEdges = [], mKinds = [];
        for (var mi2 = edges.length - 1; mi2 >= 0; mi2--) mEdges.push(-edges[mi2]);
        for (var mk2 = kinds.length - 1; mk2 >= 0; mk2--) mKinds.push(kinds[mk2]);
        edges = mEdges; kinds = mKinds;
      }
    } else {
      edges = [-half - sh, -half, 0, half, half + sh];
      kinds = [0, 1, 1, 0];
    }
    var nStrips = kinds.length;
    var P = this.roadPos, C = this.roadCol, p = 0;
    var asC = [((e.asphalt >> 16) & 255) / 255, ((e.asphalt >> 8) & 255) / 255,
               (e.asphalt & 255) / 255];
    var shC = [((e.shoulder >> 16) & 255) / 255, ((e.shoulder >> 8) & 255) / 255,
               (e.shoulder & 255) / 255];
    /* FS dirt spurs: carriageway reads as brown gravel, not blacktop */
    if (t.id === 'hannegan_rd' || t.id === 'church_mtn_rd' || t.id === 'wellscreek_rd') {
      asC = [0.42, 0.38, 0.32];
      shC = [0.48, 0.44, 0.36];
    } else if (t.id === 'southpass_rd' || t.id === 'silverlake_rd') {
      asC = [asC[0] * 0.55 + 0.38, asC[1] * 0.55 + 0.35, asC[2] * 0.55 + 0.30];
      shC = [shC[0] * 0.5 + 0.40, shC[1] * 0.5 + 0.37, shC[2] * 0.5 + 0.32];
    }
    /* the median is grass, and it is the single strongest cue that this is an
     * interstate rather than a mountain two-lane */
    var medHex = (e.grassMedian !== undefined) ? e.grassMedian : 0x5e6b40;
    var medC = [((medHex >> 16) & 255) / 255, ((medHex >> 8) & 255) / 255,
                (medHex & 255) / 255];
    var i, s;

    /* ICE ON THE ROAD SURFACE.
     *
     * ac_ice_kind() has existed in the kernel and in the JS twin since the
     * two-ice model went in -- 0 dry, 1 BLACK ICE, 2 SHEET ICE, keyed to the
     * milepost, the month and the seed. Nothing has ever drawn it. The
     * physics has been taking grip away on stretches the player could not see,
     * which is the least fair thing a driving game can do.
     *
     * The two read completely differently, and they should:
     *
     *   SHEET ICE  mid-winter, up high. Opaque, pale, blue-white. You can SEE
     *              it coming, and that is its whole character -- it is honest.
     *   BLACK ICE  the shoulder seasons, down in the fog belt. It is called
     *              black because it is the ROAD you are seeing, through a
     *              film. So it goes DARKER and glossier than dry asphalt,
     *              never lighter. That is exactly why it kills people.
     *
     * Evaluated once per station and folded into the vertex colour that is
     * being written anyway, so it costs one kernel call per 20 m and not a
     * single extra triangle, texture or draw call. */
    var iceOn = !!(e && e.month !== undefined) || true;
    var kIce = global.AidKernel && global.AidKernel.api;
    var iceMonth = this.month || (e && e.month) || 1;
    var iceSeed = (this.seed || 1) >>> 0;
    function iceAt(stationF) {
      if (!kIce || !kIce.ac_ice_kind) return 0;
      var mp = t.milepostAt(stationF * t.step);
      /* Hannegan / Church: map elev → crest-class MP so sheet ice shows */
      if (global.AidWeather && global.AidWeather.mountainClassMp &&
          global.AidWeather.isHighFs && global.AidWeather.isHighFs(t.id) &&
          t.roadZ) {
        var si = Math.max(0, Math.min(t.count - 1, Math.round(stationF)));
        mp = global.AidWeather.mountainClassMp(t.id, t.roadZ[si], mp);
      }
      return kIce.ac_ice_kind(mp, iceMonth, iceSeed);
    }
    /* mix a colour toward a target, in place on a scratch triple */
    var _ic = [0, 0, 0];
    function iced(base, kind) {
      if (!kind) return base;
      if (kind === 2) {
        /* sheet: pale blue-white, mostly hiding the asphalt */
        _ic[0] = base[0] * 0.30 + 0.72;
        _ic[1] = base[1] * 0.30 + 0.76;
        _ic[2] = base[2] * 0.30 + 0.80;
      } else {
        /* black ice: the road, darkened and cooled. Never brighter. */
        _ic[0] = base[0] * 0.52;
        _ic[1] = base[1] * 0.56;
        _ic[2] = base[2] * 0.66;
      }
      return _ic;
    }

    /* Partial accumulated snow on the road (not the same as sheet ice).
     * cover 0..1; patchy via station hash so it reads as packed lanes / berms
     * rather than a uniform paint job. Active snowfall raises cover further. */
    function snowed(base, cover, stationF) {
      if (cover < 0.03) return base;
      var h = Math.abs(Math.sin(stationF * 12.9898 + (iceSeed % 97) * 0.17));
      var patch = 0.40 + h * 0.60;           /* some strips stay darker longer */
      var c = Math.min(1, cover * patch);
      /* Fresh fall (high cover + active snow) goes brighter / more opaque */
      var white = 0.82 + c * 0.12;
      _ic[0] = base[0] * (1 - c * 0.88) + white * c;
      _ic[1] = base[1] * (1 - c * 0.88) + (white + 0.02) * c;
      _ic[2] = base[2] * (1 - c * 0.88) + (white + 0.04) * c;
      return _ic;
    }
    var snowPackNow = (this.wx && (this.wx.snowCover != null
                      ? this.wx.snowCover : this.wx.snowPack)) || 0;
    var snowFalling = (this.wx && this.wx.kind === 'snow')
                    ? (this.wx.intensity || 0) : 0;
    /* UNPLOWED: nobody has scraped this road, so the shoulders are not berms
     * either side of black lanes -- the whole prism is under, and the only
     * bare thing on it is the pair of ruts the last vehicle up left. That
     * reads completely differently from a plowed highway and it is the cue
     * that tells the player which kind of road they are on. */
    var snowUnplowed = !!(this.wx && this.wx.snowUnplowed);
    /* half-width of the travelled way, for locating those ruts */
    var rutOff = (typeof half === 'number' && isFinite(half) && half > 0.5)
               ? half * 0.52 : 2.4;

    /* ---- THE VERTEX FENCE ---------------------------------------------
     *
     * `THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN.
     * The "position" attribute is likely to have NaN values.`
     *
     * One non-finite vertex anywhere in this buffer poisons the WHOLE
     * geometry: the bounding sphere goes NaN, every frustum comparison
     * against it is false, and three.js prints that error once per frame
     * forever. The road is the largest single buffer in the game and it is
     * rewritten continuously, so it is both the likeliest place for one bad
     * number to land and the worst place to tolerate one.
     *
     * The width inputs are checked ONCE, up front, because `half` and `sh`
     * are the only values that can make an entire strip non-finite --
     * checking them here keeps the per-vertex path to a single comparison.
     * Anything that still slips through is pinned to the last good vertex,
     * which draws a degenerate (invisible) triangle instead of destroying
     * the buffer and blanking the frame.
     *
     * This is a FENCE, not a fix. If it fires, something upstream is wrong
     * and `_roadNaN` records what. It exists because a renderer that
     * silently blanks the screen is a failure mode this file has already
     * been bitten by twice — see the 4 Hz flicker note above. */
    if (!isFinite(half) || half <= 0) { half = 4.6; this._roadNaN = 'half'; }
    if (!isFinite(sh) || sh < 0) { sh = 1.9; this._roadNaN = 'sh'; }
    for (var ei = 0; ei < edges.length; ei++) {
      if (!isFinite(edges[ei])) {
        edges[ei] = ei ? edges[ei - 1] : 0;
        this._roadNaN = 'edge' + ei;
      }
    }
    var _lx = 0, _ly = 0, _lz = 0, self0 = this;
    function push(v, c) {
      var x = v.x, y = v.y, z = v.z;
      if (!(isFinite(x) && isFinite(y) && isFinite(z))) {
        x = _lx; y = _ly; z = _lz;
        self0._roadNaN = 'vertex';
      } else { _lx = x; _ly = y; _lz = z; }
      P[p] = x; P[p + 1] = y; P[p + 2] = z;
      C[p] = c[0]; C[p + 1] = c[1]; C[p + 2] = c[2];
      p += 3;
    }

    function bankAt(sf) {
      var a = sf | 0, fr = sf - a, b = Math.min(a + 1, t.n - 1);
      return t.bank[a] + (t.bank[b] - t.bank[a]) * fr;
    }

    for (i = 0; i < rows - 1; i++) {
      for (var sub = 0; sub < SUB; sub++) {
        var f0 = start + i + sub / SUB;
        var f1 = start + i + (sub + 1) / SUB;
        var k0 = bankAt(f0), k1 = bankAt(f1);
        /* one kernel call per station, shared by every strip across it */
        var ik = iceAt(f0);
        for (s = 0; s < nStrips; s++) {
          var c = kinds[s] === 0 ? shC : (kinds[s] === 2 ? medC : asC);
          /* the median is grass; grass does not glaze or hold snow pack */
          if (kinds[s] !== 2) {
            if (ik) c = iced(c, ik);
            /* Accumulated partial snow on top of asphalt / over ice.
             * Shoulders pick up more berm snow than the travelled lanes. */
            if (snowPackNow > 0.03) {
              var laneK = kinds[s] === 0 ? 1.15 : 0.92;
              if (snowUnplowed) {
                /* everything is under; the shoulder is not a berm, it is
                 * simply the part nobody has driven on */
                laneK = kinds[s] === 0 ? 1.22 : 1.10;
                /* two ruts, and only once something has been up here. They
                 * scour back toward the dirt underneath, so the deeper the
                 * pack the less of the road they clear. */
                var mid = (edges[s] + edges[s + 1]) * 0.5;
                var dRut = Math.abs(Math.abs(mid) - rutOff);
                if (kinds[s] !== 0 && dRut < 1.25) {
                  laneK *= 0.34 + 0.42 * Math.min(1, dRut / 1.25)
                         + snowPackNow * 0.30;
                }
              }
              var cover = Math.min(1, snowPackNow * laneK + snowFalling * 0.12);
              c = snowed(c, cover, f0 + s * 0.07);
            }
          }
          var oA = edges[s], oB = edges[s + 1];
          // superelevation: the road surface tilts, the shoulders follow
          /* ONE SUPERELEVATION, NOT TWO (2026-09-18). posAtMetres() already
           * tilts every point by bank * lateral -- the rig, the traffic, the
           * props and the terrain skirt all stand on that surface. The slab
           * added bank * lateral AGAIN here, so the pavement was drawn at
           * twice the cross slope of everything on it: on an 8 % freeway
           * curve the far carriageway sat ~3 m below the terrain plane
           * (Douglas: "green terrain overlapping onto the pavement ...
           * especially freeways"). k0/k1 stay computed for the readers
           * below; the slab's own offset is the crown only. */
          var v00 = this.worldAtF(f0, oA, 0.06, _q0);
          var v01 = this.worldAtF(f0, oB, 0.06, _q1);
          var v10 = this.worldAtF(f1, oA, 0.06, _q2);
          var v11 = this.worldAtF(f1, oB, 0.06, _q3);
          push(v00, c); push(v10, c); push(v11, c);
          push(v00, c); push(v11, c); push(v01, c);
        }
      }
    }
    while (p < P.length) { P[p] = 0; C[p] = 0; p++; }
    this.road.geometry.attributes.position.needsUpdate = true;
    this.road.geometry.attributes.color.needsUpdate = true;
    this.road.geometry.computeVertexNormals();

    this.rebuildCentreLine(start, rows);
  };

  /* Centre line. Douglas's note: the old road was far more dotted and far
   * less double-yellow. AidStriping decides, per 20 m station, whether this
   * stretch is a passing zone — from real sight distance over the real
   * terrain — and the era decides the colour and whether a barrier line is
   * even drawn. Pre-1971 that means a broken white line almost everywhere. */
  Renderer.prototype.rebuildCentreLine = function (start, rows) {
    var t = this.track, e = this.era;
    var P = this.linePos, C = this.lineCol, A = this.lineAlpha;
    var p = 0, ai = 0;
    var stripe = e.stripe;
    var sc = [((stripe >> 16) & 255) / 255, ((stripe >> 8) & 255) / 255,
              (stripe & 255) / 255];
    var yellow = (e.stripeStyle === 'yellow');
    /* ---- THE TRANSITION NOBODY MODELS -----------------------------------
     *
     * Douglas: "there seemed to be white dotted lines rather than yellow on a
     * later decade than actually used them. check for a bug."
     *
     * There was one, and it is a subtler date than it first looks. The 1971
     * MUTCD is when the CENTRE LINE went yellow nationally, and the era table
     * has that right -- a 1965 run genuinely should show a broken WHITE line
     * down the middle, which is not the bug.
     *
     * But the NO-PASSING BARRIER LINE went yellow a decade earlier, with the
     * 1961 MUTCD. Through the sixties the standard American two-lane looked
     * like this: broken white down the centre, and where you could not pass, a
     * YELLOW barrier line beside it. Two colours doing two jobs at once, and
     * it is a very distinctive look that vanished the moment everything went
     * yellow.
     *
     * The old code tied the barrier line's colour to the centre line's --
     * `barrier && yellow` -- so in a sixties run the no-passing zones came out
     * white, which is what Douglas was seeing. They are now their own colour
     * on their own date. */
    var barrierYellow = e.year >= 1961;
    var bstripe = barrierYellow ? 0xe8c53a : stripe;
    var bc = [((bstripe >> 16) & 255) / 255, ((bstripe >> 8) & 255) / 255,
              (bstripe & 255) / 255];
    var W = 0.14, GAP = 0.12;
    var i;

    function push(v, c, alpha) {
      P[p] = v.x; P[p + 1] = v.y; P[p + 2] = v.z;
      C[p] = c[0]; C[p + 1] = c[1]; C[p + 2] = c[2];
      A[ai] = alpha;
      p += 3; ai += 1;
    }

    /* --- WHICH STRIPES THIS ROAD CARRIES -------------------------------
     *
     * A two-lane road has ONE marking down the middle -- broken, or a double
     * yellow barrier where the sight distance says so. A FREEWAY has none
     * there at all: it has a broken white line between each pair of lanes and
     * a solid white edge line at each side, on both carriageways.
     *
     * Each entry is { lat, dashed, solid, colour } and the loop below simply
     * paints them. `stripes` is rebuilt only when the layout changes, which on
     * a stage with LANE_BANDS is a handful of times in a hundred miles. */
    var divided = !!t.divided;
    var stripes = [];
    var white = [0.92, 0.92, 0.88];
    if (divided) {
      var lane = DIV.lane, shD = DIV.sh, med = DIV.med;
      var NL = lanesAt(t.id, t.milepostAt((start + rows * 0.4) * t.step));
      var cwD = lane * NL / 2;
      /* your carriageway: lane lines between the lanes, solid at both edges */
      for (var q = 1; q < NL; q++) {
        stripes.push({ lat: -cwD + lane * q, dashed: true, col: white });
      }
      stripes.push({ lat: -cwD + 0.12, dashed: false, col: white });
      stripes.push({ lat: cwD - 0.12, dashed: false, col: white });
      /* opposing half is to the LEFT of travel (+lateral). Same markings so
       * the far slab reads as a road, not a car park. */
      var farC = +(cwD + shD + med + shD + cwD);
      for (var q2 = 1; q2 < NL; q2++) {
        stripes.push({ lat: farC - cwD + lane * q2, dashed: true, col: white });
      }
      stripes.push({ lat: farC - cwD + 0.12, dashed: false, col: white });
      stripes.push({ lat: farC + cwD - 0.12, dashed: false, col: white });
    }

    /* the markings are laid out in the travel frame too, so they take the same
     * conversion the carriageway does -- see the note in rebuildRoad */
    if ((this.dirNow || 1) < 0) {
      for (var fs = 0; fs < stripes.length; fs++) stripes[fs].lat *= -1;
    }

    for (i = 0; i < rows - 1; i++) {
      var i0 = start + i;
      var barrier = global.AidStriping.barrierAt(t, i0, e.year);
      /* THREE ERAS, THREE DIFFERENT MARKINGS, and the middle one is the one
       * that was wrong.
       *
       *   before 1961  a barrier zone is ONE SOLID WHITE line. Yellow is not
       *                in the vocabulary yet.
       *   1961-1970    the transition: the broken WHITE centre line stays, and
       *                a solid YELLOW barrier line is added BESIDE it. Two
       *                lines, two colours, two jobs -- and the yellow belongs
       *                to the direction it restricts, which is why it sits to
       *                the right of centre from your side.
       *   1971 on      double solid YELLOW, both lines the same.
       *
       * My first pass at Douglas's report simply recoloured the single centre
       * line yellow in the sixties, which is closer than white but still not
       * the marking that was on the road. This draws what was actually there. */
      var lanesOut = barrier ? 2 : 1;
      for (var sub = 0; sub < SUB; sub++) {
        var f0 = i0 + sub / SUB, f1 = i0 + (sub + 1) / SUB;
        // a broken line paints roughly 3 m in every 12; subdivision gives us
        // enough resolution to actually dash it rather than fake it per station
        var seg = i0 * SUB + sub;
        var on = barrier ? 1 : ((seg % 2 === 0) ? 1 : 0);
        var b0 = t.bank[i0], b1 = t.bank[Math.min(i0 + 1, t.n - 1)];

        if (divided) {
          for (var si = 0; si < stripes.length && si < this.maxStripes; si++) {
            var S = stripes[si];
            var vis = S.dashed ? ((seg % 2 === 0) ? 1 : 0) : 1;
            var sA = S.lat - W / 2, sB = S.lat + W / 2;
            /* markings ride the single-banked slab (see the slab note) */
            var w00 = this.worldAtF(f0, sA, 0.09, _q0);
            var w01 = this.worldAtF(f0, sB, 0.09, _q1);
            var w10 = this.worldAtF(f1, sA, 0.09, _q2);
            var w11 = this.worldAtF(f1, sB, 0.09, _q3);
            push(w00, S.col, vis); push(w10, S.col, vis); push(w11, S.col, vis);
            push(w00, S.col, vis); push(w11, S.col, vis); push(w01, S.col, vis);
          }
          continue;
        }

        for (var k = 0; k < 2; k++) {
          /* k=0 is the centre line, k=1 the barrier line beside it */
          var visible;
          if (lanesOut === 1) visible = (k === 0) ? on : 0;
          else if (yellow) visible = 1;                 /* double yellow */
          else if (barrierYellow) visible = (k === 0) ? on : 1;
          else visible = (k === 0) ? 1 : 0;             /* pre-61: one solid */
          // A circulating connector has no opposing traffic centreline.
          // Its mapped island kerb/apron defines the inside lane boundary.
          if (t.worldFromGeography && t.oneWay) visible = 0;
          /* a gravel road has no paint (2026-09-18: Wells Creek Road drew a
           * double yellow down its switchbacks; the FS spurs had too) */
          if (t.id === 'wellscreek_rd' || t.id === 'hannegan_rd' || t.id === 'church_mtn_rd') visible = 0;
          var mid = (k === 0) ? -(W + GAP) / 2 : (W + GAP) / 2;
          if (lanesOut === 1 || (!yellow && !barrierYellow)) mid = 0;
          var oA = mid - W / 2, oB = mid + W / 2;
          var v00 = this.worldAtF(f0, oA, 0.09, _q0);
          var v01 = this.worldAtF(f0, oB, 0.09, _q1);
          var v10 = this.worldAtF(f1, oA, 0.09, _q2);
          var v11 = this.worldAtF(f1, oB, 0.09, _q3);
          /* THE TWO LINES CAN BE DIFFERENT COLOURS, which is the whole point
           * of the sixties transition: white centre, yellow barrier. */
          var col;
          if (!barrier) col = sc;
          else if (yellow) col = bc;                    /* both yellow */
          else if (barrierYellow) col = (k === 0) ? sc : bc;
          else col = sc;                                /* pre-61: white */
          push(v00, col, visible); push(v10, col, visible);
          push(v11, col, visible);
          push(v00, col, visible); push(v11, col, visible);
          push(v01, col, visible);
        }
      }
    }
    while (p < P.length) { P[p] = 0; C[p] = 0; A[ai++] = 0; p += 3; }
    this.line.geometry.attributes.position.needsUpdate = true;
    this.line.geometry.attributes.color.needsUpdate = true;
    this.line.geometry.attributes.alpha.needsUpdate = true;
  };

  // ---- poles and signs ------------------------------------------------------
  /* THE STUTTER.
   *
   * Douglas: "it does seem to pulse-stutter every about five or six seconds."
   *
   * Props were rebuilt on EVERY station change — every 20 m, which at 27 m/s
   * is about every three quarters of a second. Each rebuild discarded and
   * re-created up to ninety pole Groups, every one of them allocating fresh
   * geometries, materials and a CanvasTexture for its number plate, plus all
   * the signage with its own 1024 px canvases. That is megabytes of garbage
   * per second, and the pulse was the collector catching up.
   *
   * Three changes, in order of how much they matter:
   *   1. rebuild props on a 500 m stride, not a 20 m one. There are 3 km of
   *      props ahead, so 500 m of hysteresis costs nothing visually.
   *   2. build ONE template per pole design and clone it. Three.js clones
   *      share geometry and material, so a clone is a handful of objects
   *      rather than a mesh build.
   *   3. pool the clones and reuse them, so a steady state allocates nothing.
   */
  var PROP_STRIDE = 25;          // stations between prop rebuilds (500 m)
  var PLATE_RANGE = 420;         // metres within which a pole gets its number

  Renderer.prototype.poleTemplate = function (design, composite, xfmr) {
    if (!this._poleTpl) this._poleTpl = {};
    var key = design + (composite ? 'c' : '') + (xfmr ? 'x' + xfmr : '');
    if (!this._poleTpl[key]) {
      // a nominal height; instances rescale, which keeps one template per design
      this._poleTpl[key] = global.AidPoles.build(design, 12, null, composite,
                                                 xfmr);
    }
    return this._poleTpl[key];
  };

  /* ---- WHICH POLE CARRIES A TRANSFORMER ----------------------------------
   *
   * Douglas: "not on every pole just what is it like every 5-7 poles. use real
   * power company doctrine which ones get transformers and -only- emplace to
   * that proportion."
   *
   * The doctrine is in poles.js above transformerBank() and it comes down to
   * one thing: a transformer serves a CUSTOMER. So this asks what is nearby
   * rather than how many poles have gone past. The rate that falls out is
   * close to Douglas's own estimate through the inhabited valley, but the
   * empty stretches above Glacier correctly get almost none and the cluster at
   * Maple Falls correctly gets several together -- which a fixed count could
   * not do.
   *
   * Returns 0 (none), or the number of cans in the bank. */
  Renderer.prototype.transformerAt = function (sM, seed) {
    var FD = global.AidFurniture && global.AidFurniture.data;
    if (!FD) return 0;
    var year = this.era ? this.era.year : 1990;

    /* the nearest thing that consumes power, and what kind it is */
    var best = 1e9, heavy = 0, q;
    var pl = FD.places || [];
    for (q = 0; q < pl.length; q++) {
      var P = pl[q];
      if (year < P.open || year > P.close) continue;
      /* a substation is fed BY the line, it is not a customer of it */
      if (P.archetype === 'substation') continue;
      var d = Math.abs(P.s - sM);
      if (d < best) {
        best = d;
        /* THREE-PHASE LOAD gets a bank rather than a single can: a dairy with
         * pumps and a vacuum plant, a mill, a school, a speedway. */
        heavy = /dairy|mill|speedway|cattle_auction|school|fieldhouse|winery|powerhouse|casino|market|store|auction/
                  .test(P.archetype || '') ? 1 : 0;
      }
    }
    var dv = FD.developments || [];
    for (q = 0; q < dv.length; q++) {
      if (year < dv[q].open || year > dv[q].close) continue;
      var d2 = Math.abs(dv[q].s - sM);
      /* a whole development is a real block of load */
      if (d2 < best) { best = d2; heavy = 1; }
    }

    var h = global.AidCity ? global.AidCity.hash01(Math.round(sM), 7, 61)
                           : 0.5;
    /* AT THE SERVICE DROP: within a short distance of the building, this is
     * the pole the drop comes off, so it is the pole with the can on it. */
    if (best < 55) return heavy ? (h < 0.45 ? 3 : 2) : 1;
    /* just up the road from it, still plausibly the serving pole */
    if (best < 130) return h < 0.55 ? 1 : 0;
    /* ---- AND THE RESIDENTIAL LOAD ------------------------------------
     *
     * The named places above are businesses and landmarks; the HOUSES are
     * what actually loads a rural distribution line, and they come from
     * dwellingDensity(). Reading the same function the houses are placed
     * from is the whole point of Douglas's inversion -- the cans cannot
     * disagree with the dwellings because they are the same number.
     *
     * Standard practice is one single-phase can per one to four rural
     * services and four to eight suburban, so the spacing falls out of the
     * density instead of being chosen: six dwellings per kilometre wants a
     * can about every two hundred metres, and none wants none. */
    if (global.AidCity && global.AidCity.dwellingDensity) {
      var perKm = global.AidCity.dwellingDensity(
        this.track.id, this.track.milepostAt(sM), year);
      if (perKm > 0.2) {
        /* services per can: rural lines carry fewer per transformer because
         * the houses are further apart and the secondary cannot reach */
        var perCan = perKm > 18 ? 6.5 : (perKm > 6 ? 4.0 : 2.5);
        var canPerKm = perKm / perCan;
        /* poles are about 45 m apart, so this is the chance for THIS pole */
        var pr2 = Math.min(0.85, canPerKm * 0.045);
        if (h < pr2) return (perKm > 18 && h < pr2 * 0.25) ? 2 : 1;
      }
    }

    /* BACKBONE. Out between customers a utility still hangs the occasional can
     * for a single remote service or a field pump, but it is sparse and it is
     * the only case that is really a rate rather than a reason. */
    if (best < 900) return h < 0.05 ? 1 : 0;
    return 0;
  };

  /* One nominal short pole, cloned per instance and rescaled, exactly like the
   * 55 kV template. No plate: the cream mile/pole numbers belong to the North
   * line, and hanging them on the distribution poles would multiply every
   * number by four. */
  Renderer.prototype.distTemplate = function () {
    if (!this._distTpl) this._distTpl = global.AidPoles.buildDistribution(9, null);
    return this._distTpl;
  };

  /* --- the conductors ------------------------------------------------------
   *
   * Douglas: "right now at this juncture I want you to get those curved
   * powerlines that droop and hook to the insulators correctly for the entire
   * run from Powerhouse Hill at MP 40 all the way down to Sunset Drive."
   *
   * So: a real catenary per phase, landing on the tie point of the actual
   * insulator the pole is wearing in the era being viewed — which is why the
   * tie points are collected by traversal in poles.js rather than guessed at
   * a nominal height. Rewind to 1950 and the wires move onto the braced-4
   * arms; roll forward to 2020 and they move out onto the davits, without a
   * line of code here knowing which head is which.
   *
   * Sag is proportional to span, which is what a catenary does at fixed
   * tension: about 2.2% of span, so a 62 m subtransmission span drops ~1.4 m
   * in the middle and a 15 m distribution span drops ~0.34 m. Drawn as a
   * parabola, which is indistinguishable from the true catenary at these
   * ratios and costs no transcendentals per vertex.
   *
   * Everything goes into ONE LineSegments buffer for the whole window: a
   * thousand spans is one draw call. Building a Line per span is what would
   * bring back the pulse-stutter that took the props system three passes to
   * get rid of.
   *
   * MP 40 is the ceiling. The North line comes out of the Nooksack
   * powerhouse and does not climb past Powerhouse Hill, so above MP 40 there
   * are poles for the road's sake but no 55 kV on them.
   *
   * ---------------------------------------------------------------------
   * AND THAT CEILING USED TO SKIP THE WHOLE SPAN, ON EVERY ROAD.
   *
   * Douglas, v6.59: "on SR-9 the power poles were there, but with no
   * transmission lines on either the upper part of the pole nor down on the
   * lower crossbar either at telephone-wire height."
   *
   * Exactly right, and the cause is one line. `LINE_TOP_MP` was a module
   * constant of 40.5 tested as `if (A.mp > LINE_TOP_MP) continue;` — so it
   * did not mean "no 55 kV up here", it meant "NO WIRE AT ALL up here". On
   * SR-542 that was nearly harmless because the band above MP 40 is short.
   * On every other route it was total: SR-9 runs MP 58-80, SR-20 runs MP
   * 35-65, so **every span on those roads failed the test** and the poles
   * stood bare from end to end. Lines of naked poles marching down a highway
   * is one of the most obviously wrong things the game could show, and it
   * shipped on every corridor except the one the constant was written for.
   *
   * This is `ROADMAP` deferred item A, which predicted the fix precisely:
   * *"it needs only the per-route LINE_TOP_MP equivalent lifted out of the
   * module constant into the stage data — a constant becoming a field."*
   *
   * Two changes, and the second is the more honest one:
   *
   *   1. THE BAND IS PER ROUTE. `LINE_BAND` below. A stage that declares
   *      nothing gets wire along its whole length, because that is what a
   *      highway looks like — the exception is a line that stops, not a line
   *      that exists.
   *
   *   2. ABOVE THE HV CEILING THE DISTRIBUTION STAYS UP. Douglas's original
   *      note says it itself: above MP 40 "there are poles for the road's
   *      sake". A pole standing for the road's sake still carries the
   *      13.8 kV and the telephone-height underbuild — that is WHY it is
   *      there. Only the 55 kV stops at Powerhouse Hill. So the ceiling now
   *      drops the HV phases and keeps the LV, instead of blanking both.
   */
  var LINE_TOP_MP = 40.5;

  /** Per-route conductor band, in that route's own mileposts.
   *
   *  hvTop / hvBot  the extent of the HIGH-VOLTAGE circuit (55 kV class)
   *  lvTop / lvBot  the extent of the DISTRIBUTION underbuild
   *
   *  Absent means "the whole stage", which is the ordinary case. Only a line
   *  that genuinely stops needs an entry here, and it must say why. */
  var LINE_BAND = {
    /* SR-542. The 55 kV comes out of the Nooksack powerhouse and turns back
     * at Powerhouse Hill; distribution continues up to the ski area because
     * the ski area is on the grid. */
    baker_stjoe: { hvTop: 40.5 }
  };

  function lineBandFor(stageId) {
    return (stageId && LINE_BAND[stageId]) || null;
  }
  var SAG_RATIO = 0.022;
  var HV_SEGS = 7, LV_SEGS = 4;
  var DIST_PER_SPAN = 3;      // Douglas: "like 3 or 4 of these for every 55 kV"

  Renderer.prototype.stringLine = function (g, t, poles, takeDist) {
    if (poles.length < 2) return;
    var T3 = T;
    var verts = [];
    var self = this;

    /* a tie point carried from pole-local into world. The pole is rotated
     * about Y and scaled in Y only, so this is the whole transform. */
    function tie(p, pt) {
      var c = Math.cos(p.ry), s = Math.sin(p.ry);
      return {
        x: p.px + pt.x * c,
        y: p.py + pt.y * p.sy,
        z: p.pz - pt.x * s
      };
    }

    function span(a, b, sag, segs) {
      for (var i = 0; i < segs; i++) {
        for (var k = 0; k < 2; k++) {
          var u = (i + k) / segs;
          var d = 4 * u * (1 - u) * sag;
          verts.push(a.x + (b.x - a.x) * u,
                     a.y + (b.y - a.y) * u - d,
                     a.z + (b.z - a.z) * u);
        }
      }
    }

    var distPlaced = 0;
    var band = lineBandFor(t && t.id);
    /* Absent band = wire the whole route. See the note on LINE_BAND: bare
     * poles are the exception that must be declared, not the default. */
    function inBand(mp, top, bot) {
      if (top != null && mp > top) return false;
      if (bot != null && mp < bot) return false;
      return true;
    }
    for (var i = 0; i < poles.length - 1; i++) {
      var A = poles[i], B = poles[i + 1];
      /* HV may stop while LV carries on; only skip the span when NEITHER
       * circuit reaches it. */
      var hvOn = !band ||
        (inBand(A.mp, band.hvTop, band.hvBot) &&
         inBand(B.mp, band.hvTop, band.hvBot));
      var lvOn = !band ||
        (inBand(A.mp, band.lvTop, band.lvBot) &&
         inBand(B.mp, band.lvTop, band.lvBot));
      if (!hvOn && !lvOn) continue;
      var len = Math.abs(B.s - A.s);
      /* a gap this big is not a span, it is a stretch where the line left the
       * highway or a pole was skipped for the era — do not draw a wire across
       * half a mile of nothing */
      if (len < 4 || len > 160) continue;
      var sag = len * SAG_RATIO;

      // --- 55 kV, phase for phase (only where the HV circuit reaches) ---
      if (hvOn) {
        var ah = A.ud.hv || [], bh = B.ud.hv || [];
        var nh = Math.min(ah.length, bh.length);
        for (var p = 0; p < nh; p++) span(tie(A, ah[p]), tie(B, bh[p]), sag, HV_SEGS);
      }

      // --- 13.8 kV underbuild, and the short poles that carry it ---
      if (!lvOn) continue;
      var al = A.ud.lv || [], bl = B.ud.lv || [];
      var nl = Math.min(al.length, bl.length);
      if (!nl) continue;

      /* Stand the short poles first so the distribution wire can be strung
       * from tall -> short -> short -> short -> tall and actually land on
       * their arms, which is what "hook seamlessly" means. If we cannot get
       * one from the pool, fall through to a single straight span so the
       * circuit is never left visibly broken. */
      var chain = [A];
      var dir = B.s > A.s ? 1 : -1;
      for (var d2 = 1; d2 <= DIST_PER_SPAN && distPlaced < 130; d2++) {
        var u = d2 / (DIST_PER_SPAN + 1);
        var sM = A.s + dir * len * u;
        var lat = A.lat + (B.lat - A.lat) * u;
        var w = self.posAtMetres(sM, lat, {});
        lat = t.offRoad(lat);
        var w2 = self.posAtMetres(sM, lat, {});
        w = w2;
        var groundY = w.y + (t.propFooting
          ? t.propFooting(sM / t.step, lat, 'pole')
          : t.propBase(sM / t.step, lat));
        /* cut the pole so its arm lands on the line the tall poles set */
        var wantY = (tie(A, al[0]).y + tie(B, bl[0]).y) * 0.5;
        var hh = Math.max(6.5, Math.min(11.5, wantY - groundY + 0.22));
        var dp = takeDist();
        dp.scale.set(1, hh / 9, 1);
        dp.position.set(w.x, groundY, w.z);
        dp.rotation.y = w.head + (lat > 0 ? Math.PI : 0);
        g.add(dp);
        distPlaced++;
        chain.push({
          s: sM, lat: lat, mp: A.mp, sy: hh / 9,
          px: dp.position.x, py: dp.position.y, pz: dp.position.z,
          ry: dp.rotation.y, ud: dp.userData
        });
      }
      chain.push(B);

      var subSag = (len / (chain.length - 1)) * SAG_RATIO;
      for (var c = 0; c < chain.length - 1; c++) {
        var X = chain[c], Y = chain[c + 1];
        var xl = X.ud.lv || [], yl = Y.ud.lv || [];
        var n2 = Math.min(xl.length, yl.length, nl);
        for (var q = 0; q < n2; q++) {
          span(tie(X, xl[q]), tie(Y, yl[q]), subSag, LV_SEGS);
        }
      }
    }

    if (!verts.length) return;
    var geo = new T3.BufferGeometry();
    geo.setAttribute('position', new T3.Float32BufferAttribute(verts, 3));
    if (!this._wireMat) {
      this._wireMat = new T3.LineBasicMaterial({ color: 0x2b2b2c });
    }
    var mesh = new T3.LineSegments(geo, this._wireMat);
    mesh.userData.wire = true;
    mesh.frustumCulled = false;
    g.add(mesh);
  };

  /* --- the land either side of the road ------------------------------------
   *
   * Below Kendall the valley is farmed and there are cattle in it; above Maple
   * Falls it is forest and the verge carries wildflowers instead. Both are
   * rebuilt with the same 500 m prop window as everything else, and both are
   * template-cloned from a small pool — a herd is nine animals and there can
   * be several herds in view, so building a cow from scratch per frame is the
   * pulse-stutter all over again.
   *
   * Everything is seeded off the milepost, so the same field carries the same
   * herd and the same crop on every machine and every run.
   */
  var LAND_STEP = 46.0;          // metres between candidate field entries
  var HERD_CAP = 90;             // animals in view at once
  var PLANT_CAP = 260;           // wildflower and crop instances in view
  var SHRUB_CAP = 150;           // shrubs in view
  /* THE GROUND LAYER. Grass is placed on its own much finer stride, because
   * the whole point of it is to be continuous -- a sward sampled every 46 m is
   * not a sward, it is a series of isolated tufts, which is exactly what made
   * the wildflowers look enormous: there was no ground texture to measure them
   * against. Instanced, so the cost of the stride is one matrix per tuft. */
  var GRASS_STEP = 6.0;          // metres between grass clumps along the road
  var GRASS_CAP = 2600;          // tufts in view, across all species

  Renderer.prototype.landTemplate = function (kind, id, month) {
    if (!this._landTpl) this._landTpl = {};
    var key = kind + '|' + id + '|' + (kind === 'cow' ? 0 : month);
    if (!this._landTpl[key]) {
      if (kind === 'cow') {
        this._landTpl[key] = global.AidLivestock.build(id, 0.37);
      } else if (kind === 'crop') {
        this._landTpl[key] = global.AidFlora.buildCrop(id, month);
      } else if (kind === 'shrub') {
        this._landTpl[key] = global.AidFlora.buildShrub(id, month);
      } else {
        this._landTpl[key] = global.AidFlora.buildWild(id, month);
      }
    }
    return this._landTpl[key];
  };

  Renderer.prototype.rebuildLand = function (start, rows) {
    if (!global.AidLivestock || !global.AidFlora) return;
    var t = this.track, e = this.era;
    if (!this.landGroup) {
      this.landGroup = new T.Group();
      this.scene.add(this.landGroup);
      global.AidLivestock.init(T);
      global.AidFlora.init(T);
    }
    var g = this.landGroup;
    while (g.children.length) g.remove(g.children[0]);

    var s0 = start * t.step, s1 = (start + rows) * t.step;
    var month = (e.month || this.month || 7);
    var decade = e.decade;
    var seed = (this.seed || 1) >>> 0;
    var cows = 0, plants = 0, shrubs = 0;
    var self = this;

    /* the instanced sward, built once and refilled every window */
    if (!this.ground && global.AidFlora.GroundCover) {
      this.ground = new global.AidFlora.GroundCover();
      this.scene.add(this.ground.root);
      this._groundMonth = -1;
    }
    var GC = this.ground;
    if (GC) {
      if (this._groundMonth !== month) {
        GC.setSeason(month);
        this._groundMonth = month;
      }
      GC.begin();
    }

    function place(kind, id, sM, lat, yaw, scale) {
      var tpl = self.landTemplate(kind, id, month);
      var o = tpl.clone();
      /* cattle, crops and wildflowers all stand on the ground and
       * none of them belong on the tarmac */
      lat = t.offRoad(lat);
      var w = self.posAtMetres(sM, lat, {});
      /* v6.48: plants/stock follow mesh both sides — not the old 150 m shelf */
      var isVeg = (kind === 'shrub' || kind === 'wild' || kind === 'crop' ||
                   kind === 'cow' || kind === 'stock');
      var foot = isVeg
        ? (t.vegFooting ? t.vegFooting(sM / t.step, lat)
                        : t.propFooting(sM / t.step, lat, 'veg'))
        : (t.propFooting ? t.propFooting(sM / t.step, lat, 'stand')
                         : t.propBase(sM / t.step, lat));
      o.position.set(w.x, w.y + foot, w.z);
      o.rotation.y = w.head + (yaw || 0);
      /* scale may be a NUMBER (uniform, as it always was) or a VECTOR
       * {x,y,z} for the colony chains' aspect-ratio stretch -- see
       * colonyChain() in flora.js. Uniform stays the default so every
       * existing caller is untouched. */
      if (scale && typeof scale === 'object') {
        o.scale.set(scale.x || 1, scale.y || 1, scale.z || 1);
      } else if (scale && scale !== 1) {
        o.scale.setScalar(scale);
      }
      g.add(o);
      return o;
    }

    for (var sM = s0; sM < s1; sM += LAND_STEP) {
      var mp = t.milepostAt(sM);
      var st = (seed ^ Math.round(sM * 13)) >>> 0;
      function rnd() {
        st = (st * 1664525 + 1013904223) >>> 0;
        return (st >>> 8) / 16777216;
      }

      var band = global.AidLivestock.bandAt(mp);
      if (band) {
        /* --- farmed ground -------------------------------------------------
         * A field on one side or the other, set back from the shoulder past
         * the fence line. Cattle mill: each animal gets its own offset and
         * its own heading, because a herd all facing one way reads as a
         * cardboard cutout. */
        var side = rnd() < 0.5 ? -1 : 1;
        var edge = 26 + rnd() * 30;

        if (rnd() < 0.42 && cows < HERD_CAP) {
          var ids = global.AidLivestock.herd(mp, decade, seed, 9);
          for (var c = 0; c < ids.length && cows < HERD_CAP; c++) {
            var cs = sM + (rnd() - 0.5) * 62;
            var cl = side * (edge + rnd() * 34);
            /* cattle stand every which way, and a fair number are lying down
             * or head-down grazing -- a whole herd upright and parallel is
             * the single thing that makes stock look like scenery */
            place('cow', ids[c], cs, cl, rnd() * Math.PI * 2,
                  0.92 + rnd() * 0.16);
            cows++;
          }
        } else if (plants < PLANT_CAP) {
          /* --- a crop plot, in rows ---------------------------------------
           * Rows across the field (berry strobe at speed). Month biases to
           * harvest-visible crops (strawberries in June, corn in Sept…). */
          var crop = global.AidFlora.cropFor(mp, decade, seed, month);
          var harvestMul = (global.AidFlora.inHarvest &&
                            global.AidFlora.inHarvest(crop, month)) ? 1.55 : 1;
          var rowsN = crop.row > 0 ? Math.round(5 * harvestMul) : 3;
          var deepN = crop.row > 0 ? Math.round(4 * harvestMul) : 3;
          for (var r = 0; r < rowsN && plants < PLANT_CAP; r++) {
            for (var q = 0; q < deepN && plants < PLANT_CAP; q++) {
              var ps = sM + (r - rowsN / 2) * (crop.row > 0 ? crop.row * 2.2 : 7);
              var pl = side * (edge + q * 7.5 + rnd() * 2.0);
              place('crop', crop, ps, pl, 0, 0.9 + rnd() * 0.3);
              plants++;
            }
          }
        }
      } else if (mp >= global.AidFlora.WILD_BASE_MP) {
        /* --- the wild verge ------------------------------------------------
         * Above the farms. Species are chosen by the REAL elevation of this
         * station, the same way the forest bands are, so the heather does not
         * appear until the road is genuinely in Heather Meadows. */
        var stn = Math.max(0, Math.min(t.count - 1, Math.round(sM / t.step)));
        var elev = t.roadZ ? t.roadZ[stn] : 400;
        var here = global.AidFlora.wildAt(mp, elev, month);
        if (!here.length) continue;
        for (var k = 0; k < 7 && plants < PLANT_CAP; k++) {
          var sp = here[(rnd() * here.length) | 0];
          var ws = sM + (rnd() - 0.5) * LAND_STEP;
          /* hard against the shoulder, where the light gets in -- that is
           * exactly why a road verge is the flowery part of a forest */
          /* verge only — never in the travel lanes (CLEAR_M ~8.2) */
          var wl = (rnd() < 0.5 ? -1 : 1) *
                   ((t.CLEAR_M || 8.2) + 0.5 + rnd() * 5.5);
          place('wild', sp, ws, wl, rnd() * Math.PI * 2, 0.8 + rnd() * 0.5);
          plants++;
        }
      }

      /* --- THE SHRUB LAYER ------------------------------------------------
       * Between the grass and the trees. Without it the forest edge is a wall
       * of trunks standing straight out of a lawn, which is the one thing a
       * real second-growth roadside never looks like. */
      if (shrubs < SHRUB_CAP && global.AidFlora.shrubsAt) {
        var sStn = Math.max(0, Math.min(t.count - 1, Math.round(sM / t.step)));
        var sElev = t.roadZ ? t.roadZ[sStn] : 400;
        var pool = global.AidFlora.shrubsAt(mp, sElev, e.year || 2020);
        for (var b = 0; b < 4 && shrubs < SHRUB_CAP; b++) {
          if (!pool.length) break;
          var sh = pool[(rnd() * pool.length) | 0];
          var bs = sM + (rnd() - 0.5) * LAND_STEP;
          var bl = (rnd() < 0.5 ? -1 : 1) *
                   ((t.CLEAR_M || 8.2) + 2 + rnd() * 16);
          /* COLONY CHAINS (v6.99). The clonal spreaders go down as a running
           * colony rather than as one plant -- which is what they are. Every
           * other shrub stays a single individual, because a sword fern is
           * not a rhizome running down a ditch. The chain costs no extra
           * TEMPLATE: it is the same instanced mesh placed a few times with
           * its own aspect ratio, so the draw-call count does not move. */
          var clonal = /blackberry|broom|snowberry|hardhack/.test(sh.id);
          if (clonal && global.AidFlora.colonyChain) {
            var chain = global.AidFlora.colonyChain(
              (seed ^ Math.round(bs * 31) ^ sh.id.length) >>> 0,
              { step: 0.9 + (sh.spread || 1) * 0.6, max: 12 });
            for (var cc = 0; cc < chain.length && shrubs < SHRUB_CAP; cc++) {
              var lk = chain[cc];
              place('shrub', sh, bs + lk.dx, bl + lk.dz, lk.yaw,
                    { x: lk.sx, y: lk.sy, z: lk.sz });
              shrubs++;
            }
          } else {
            place('shrub', sh, bs, bl, rnd() * Math.PI * 2,
                  0.85 + rnd() * 0.35);
            shrubs++;
          }
        }
      }
    }

    /* --- THE SWARD ---------------------------------------------------------
     *
     * Its own much finer stride, both sides, from the edge of the shoulder out
     * to where the trees begin. Which grasses appear is decided by the same
     * three facts the rest of the land layer uses -- is this farmed, is it
     * wet, how high is it -- so a dairy ley, a highway verge, a ditch line and
     * the Heather Meadows turf are visibly four different swards.
     *
     * Instanced, so 2,600 tufts cost fifteen draw calls. */
    if (GC && global.AidFlora.grassesFor) {
      var tufts = 0;
      for (var gm = s0; gm < s1 && tufts < GRASS_CAP; gm += GRASS_STEP) {
        var gmp = t.milepostAt(gm);
        var gst = Math.max(0, Math.min(t.count - 1, Math.round(gm / t.step)));
        var gelev = t.roadZ ? t.roadZ[gst] : 400;
        var farmed = !!(global.AidLivestock && global.AidLivestock.bandAt(gmp));
        /* ground that has fallen away hard beside the road is the ditch */
        var wet = t.groundAt(gst, 14) < -1.6;
        var comm = global.AidFlora.communityFor(gmp, gelev, farmed, wet);
        var list = global.AidFlora.grassesFor(comm);
        if (!list.length) continue;

        var gs = (seed ^ Math.round(gm * 7919)) >>> 0;
        function grnd() {
          gs = (gs * 1664525 + 1013904223) >>> 0;
          return (gs >>> 8) / 16777216;
        }
        for (var q2 = 0; q2 < 9 && tufts < GRASS_CAP; q2++) {
          var gside = q2 % 2 ? 1 : -1;
          /* from just outside the shoulder out to the tree line */
          var glat = gside * (t.CLEAR_M + grnd() * 26);
          var gsm = gm + (grnd() - 0.5) * GRASS_STEP;
          var w2 = self.posAtMetres(gsm, glat, {});
          /* both verges: follow mesh (fill side used to float on propBase shelf) */
          var gy = w2.y + (t.vegFooting
            ? t.vegFooting(gsm / t.step, glat)
            : t.propFooting(gsm / t.step, glat, 'veg'));
          GC.add(list[(grnd() * list.length) | 0], w2.x, gy, w2.z,
                 grnd() * 6.283, 0.75 + grnd() * 0.5, 0.8 + grnd() * 0.6);
          tufts++;
        }
      }
      GC.end();
    }
  };

  /* --- BRIDGE STRUCTURE ----------------------------------------------------
   *
   * Douglas, playtesting v2.26: "I drove correctly over where the Nooksack was
   * and THE ROAD DIPPED DOWN INTO THE RIVER without bridge trussing of any
   * kind -- not at Warnick Bridge, not at Nugent's long span, nor anywhere
   * else." And: "what could be more critical about the VGH run than Oak Street
   * Bridge into Vancouver?"
   *
   * Two faults, both now addressed. The DECK was the data one: elevation is
   * draped from the DEM, and the DEM under a bridge is the WATER, so the
   * carriageway dutifully followed the riverbed down and back up again.
   * build_track.py now reads the OSM `bridge` tag -- which edge_tags has
   * carried all along and nothing ever looked at -- and levels the deck across
   * every span. 19 on Mount Baker, 4 on SR-9, 58 on I-5, 15 on the Peace Arch
   * run.
   *
   * This is the other half: the STRUCTURE. Railing and girder along both deck
   * edges, cross-bracing beneath, piers dropped to the ground below, and on a
   * long span a through-truss so a big crossing reads as a big crossing.
   * Driven entirely off the same flags, so every bridge in the game gets one
   * without anybody maintaining a list.
   */
  /* ---- TUNNELS -------------------------------------------------------------
   *
   * Douglas drove Peace Arch to Vancouver and arrived at VGH without ever
   * going through the George Massey Tunnel -- because it existed only as a
   * checkpoint NAME. You drove over open ground where a tunnel should be.
   *
   * THE GEORGE MASSEY TUNNEL is not a bored tunnel. It is an IMMERSED TUBE:
   * six reinforced-concrete sections were cast in a dry dock, floated down the
   * Fraser, sunk into a dredged trench and covered over. That is why it is
   * rectangular rather than round, why the roadway DIPS to pass under the
   * river rather than climbing to clear it, and why the portals sit low in
   * flat delta farmland with no hillside anywhere near them. Getting that
   * shape right matters more than any amount of detail: a round bore in the
   * Fraser delta would be wrong in a way anyone from Richmond would spot.
   *
   * Cheap by construction: a box ceiling, two side walls, a rib every twenty
   * metres and a portal slab at each end. No lights, no textures. The dark is
   * done with fog, which the weather system already owns.
   *
   * TUNNELS is a table so the Cassiar and any BC-99 work can join it later
   * without touching this code.
   */
  var TUNNELS = {
    peacearch_vgh: [
      { at: 0.54, lenM: 630, name: 'GEORGE MASSEY', immersed: true }
    ],
    /* Corrected 2026-09-17: fraser_vgh / lynden_vgh cross the Fraser in the
     * George Massey Tunnel (km 96.6 / 101.0 of their built centrelines), not
     * the Cassiar; neither track runs Highway 1 through Burnaby. */
    fraser_vgh: [
      { at: 0.847, lenM: 630, name: 'GEORGE MASSEY', immersed: true }
    ],
    lynden_vgh: [
      { at: 0.852, lenM: 630, name: 'GEORGE MASSEY', immersed: true }
    ]
  };

  Renderer.prototype.rebuildTunnels = function (start, rows) {
    var t = this.track, T2 = T;
    if (!this.tunnelGroup) {
      this.tunnelGroup = new T2.Group();
      this.scene.add(this.tunnelGroup);
    }
    var g = this.tunnelGroup;
    while (g.children.length) g.remove(g.children[0]);
    this.inTunnel = false;

    var list = TUNNELS[t.id];
    if (!list) return;

    var s0 = start * t.step, s1 = (start + rows) * t.step;
    var conc = new T2.MeshLambertMaterial({ color: 0x6d6f6a });
    var dark = new T2.MeshLambertMaterial({ color: 0x2b2d2c });

    for (var i = 0; i < list.length; i++) {
      var tn = list[i];
      var a = t.length * tn.at, b = a + tn.lenM;
      if (b < s0 - 200 || a > s1 + 200) continue;

      /* am I inside it? the weather system uses this to kill the sky */
      var d = this.lastDistance || 0;
      if (d > a + 8 && d < b - 8) this.inTunnel = true;

      var HALF = 11.5;          // wide enough for the carriageway plus a walk
      var HEIGHT = 5.2;         // low: an immersed tube has no headroom to spare
      var STEP = 20;

      for (var m = Math.max(a, s0 - 100); m < Math.min(b, s1 + 100); m += STEP) {
        var w = this.posAtMetres(m, 0, {});
        var yaw = w.head;
        /* the ceiling slab */
        var ceil = new T2.Mesh(new T2.BoxGeometry(HALF * 2, 0.9, STEP), dark);
        ceil.position.set(w.x, w.y + HEIGHT, w.z);
        ceil.rotation.y = yaw;
        g.add(ceil);
        /* the two walls */
        for (var sgn = -1; sgn <= 1; sgn += 2) {
          var wl = this.posAtMetres(m, sgn * HALF, {});
          var wall = new T2.Mesh(new T2.BoxGeometry(0.8, HEIGHT, STEP), conc);
          wall.position.set(wl.x, wl.y + HEIGHT / 2, wl.z);
          wall.rotation.y = yaw;
          g.add(wall);
        }
      }

      /* THE PORTALS. A low rectangular headwall at each end, which is the
       * single most recognisable thing about an immersed tube from the road. */
      for (var e2 = 0; e2 < 2; e2++) {
        var pm = e2 ? b : a;
        if (pm < s0 - 200 || pm > s1 + 200) continue;
        var pw = this.posAtMetres(pm, 0, {});
        var port = new T2.Mesh(
          new T2.BoxGeometry(HALF * 2 + 3.4, 2.2, 1.6), conc);
        port.position.set(pw.x, pw.y + HEIGHT + 1.0, pw.z);
        port.rotation.y = pw.head;
        g.add(port);
        /* the wing walls that hold the delta back on either side */
        for (var sg2 = -1; sg2 <= 1; sg2 += 2) {
          var ww = this.posAtMetres(pm, sg2 * (HALF + 1.4), {});
          var wing = new T2.Mesh(new T2.BoxGeometry(1.4, HEIGHT + 2.2, 3.0), conc);
          wing.position.set(ww.x, ww.y + (HEIGHT + 2.2) / 2, ww.z);
          wing.rotation.y = pw.head;
          g.add(wing);
        }
      }
    }
  };

  /* THE STRUCTURE ITSELF lives in bridges.js now: a type per crossing, and a
   * real Pratt through truss with portal frames and sway bracing for the
   * river spans Douglas named. This function's job is to walk the flags, ask
   * what kind of bridge each run is, and hand the accumulators over.
   *
   * `truss = lenM > 90` used to be the entire type system. It is kept as a
   * variable purely so it can be reported to the console alongside the real
   * answer when they disagree, which is a useful thing to see while the
   * CROSSINGS table is still being filled in. */
  Renderer.prototype.rebuildBridges = function (start, rows) {
    var t = this.track;
    if (!t || !t.bridge || !global.AidBridges) return;
    global.AidBridges.init(T);
    if (!this.bridgeGroup) {
      this.bridgeGroup = new T.Group();
      this.scene.add(this.bridgeGroup);
    }
    var g = this.bridgeGroup;
    for (var r = g.children.length - 1; r >= 0; r--) {
      var kid = g.children[r];
      g.remove(kid);
      if (kid.geometry) kid.geometry.dispose();
    }
    if (!this._brMat) {
      this._brMat = {
        rail:  new T.MeshLambertMaterial({ color: 0x9aa0a2, flatShading: true }),
        steel: new T.MeshLambertMaterial({ color: 0x6f7d84, flatShading: true }),
        conc:  new T.MeshLambertMaterial({ color: 0x8d8a82, flatShading: true })
      };
    }
    var M = this._brMat;
    var self = this;
    function at(st, lat, dz) { return self.worldAtF(st, lat, dz, {}); }

    var Beams = global.AidBridges.Beams;
    var B = { steel: new Beams(), conc: new Beams(), rail: new Beams() };

    /* THE BOUND THAT WAS NaN. `t.count` was never set by the Track
     * constructor -- see the long note in track.js -- so this read
     * `Math.min(undefined - 2, ...)`, the while condition was false on its
     * first test, and no bridge was ever built in any version of this game.
     * Both names are published now; `n` is used here because it is the one
     * the constructor has always definitely had. */
    var a0 = Math.max(1, start);
    var a1 = Math.min((t.count !== undefined ? t.count : t.n) - 2, start + rows);
    var i = a0;
    this.bridgesInView = [];
    while (i <= a1) {
      if (!t.bridge[i]) { i++; continue; }
      var b0 = i;
      while (i <= a1 && t.bridge[i]) i++;
      var b1 = i - 1;
      if ((b1 - b0 + 1) * t.step < 8) continue;

      /* how deep the ground is under the middle of the span. This is the
       * water test: a river crossing is incised, an overpass is not. */
      var mk = (b0 + b1) >> 1;
      var drop = -t.groundAt(mk, 0);

      var info = global.AidBridges.typeFor(t, b0, b1, drop);
      global.AidBridges.buildCrossing(B, at, t, b0, b1, info);
      this.bridgesInView.push(info);
    }

    /* one merged mesh per material for every bridge in the window */
    var kinds = ['steel', 'conc', 'rail'];
    for (var q = 0; q < kinds.length; q++) {
      var geo = B[kinds[q]].geometry();
      if (!geo) continue;
      g.add(new T.Mesh(geo, M[kinds[q] === 'conc' ? 'conc' : kinds[q]]));
    }
  };

  /* ---- THE BUILT ENVIRONMENT -------------------------------------------------
   *
   * Skylines, the roadside strips, and the last mile into the ambulance
   * entrance. The shapes all live in city.js; this places them along the
   * route and merges them into one mesh per material.
   *
   * Rebuilt on the same stride as the props rather than per frame -- a city is
   * static, and rebuilding a skyline at 60 Hz would be the stutter of v1.x all
   * over again.
   */
  var CITY_STRIDE = 24;          // stations between rebuilds
  /* Default skyline draw distance for real tower cities. Ridge towns and
   * foothills use shorter defaults (see reachFor below). Seattle overrides
   * with reach ~24 km so the Needle still reads north of Northgate. */
  var CITY_REACH = 16000;
  var RIDGE_REACH = 7000;     /* low-rise towns: visible, not a horizon wall */
  var FOOTHILL_REACH = 11000; /* lesser mountains — not statewide */
  var ALPINE_REACH = 20000;   /* Church → Skyline → Shuksan → Baker wall */

  Renderer.prototype.rebuildCity = function (start, rows, force) {
    if (!global.AidCity || !global.AidBridges) return;
    var t = this.track, e = this.era || {};
    var year = e.year || 2020;
    if (!force && this._cityBase !== undefined &&
        Math.abs(start - this._cityBase) < CITY_STRIDE) return;
    this._cityBase = start;

    global.AidCity.init(T);
    global.AidBridges.init(T);
    if (!this.cityGroup) {
      this.cityGroup = new T.Group();
      this.scene.add(this.cityGroup);
    }
    var g = this.cityGroup;
    for (var r = g.children.length - 1; r >= 0; r--) {
      var kid = g.children[r];
      g.remove(kid);
      if (kid.geometry) kid.geometry.dispose();
    }

    var C = global.AidCity;
    var Beams = global.AidBridges.Beams;
    var B = {};
    for (var mi = 0; mi < C.MATERIALS.length; mi++) B[C.MATERIALS[mi]] = new Beams();

    var self = this;
    var here = start * t.step;

    /* A building's world position. `off` runs ALONG the route from the
     * anchor, `lat` across it -- so a skyline follows the road's curve
     * instead of standing on a grid the road drives through diagonally.
     *
     * It ALSO sets the accumulators' ground level, which is what lets the
     * archetypes in city.js be written from zero upward. `propBase()` is the
     * same footing every pole, sign and cow in the game stands on, so a
     * building beside the road sits at exactly the height everything else
     * beside the road sits at -- and on a fill embankment it follows. */
    function put(anchorM, off, lat) {
      var p = self.posAtMetres(anchorM + off, lat, {});
      var base = p.y + t.propBase((anchorM + off) / t.step, lat);
      for (var bi = 0; bi < C.MATERIALS.length; bi++) {
        B[C.MATERIALS[bi]].setBase(base);
      }
      return p;
    }

    /* Foothill / terrain mass basing — follow the drawn mesh on both sides
     * (v6.49). Never the old 150 m shoulder shelf that floated green slabs. */
    function putTerrain(anchorM, off, lat) {
      var p = self.posAtMetres(anchorM + off, lat, {});
      var stF = (anchorM + off) / t.step;
      var rel = t.vegFooting ? t.vegFooting(stF, lat)
              : (t.groundAt ? t.groundAt(stF, lat) - 0.1
                            : t.propBase(stF, lat));
      var base = p.y + rel;
      for (var bi = 0; bi < C.MATERIALS.length; bi++) {
        B[C.MATERIALS[bi]].setBase(base);
      }
      return p;
    }

    /* ---- ROAD-PROXIMITY GUARD (v6.79) --------------------------------------
     * Douglas, longstanding: mountains covering the roadway MP 46-55, high on
     * 542 near the ski area.
     *
     * The old clearance was LATERAL-ONLY, and it was not wrong locally --
     * every alpine mound sat >=1620 m from ITS OWN station. The Artist Point
     * switchbacks fold the road back on itself, and measuring the centreline
     * against itself shows it passing within TWO METRES at points five to
     * eight miles apart along track (MP 48.43 <-> 55.90, MP 54.99 <-> 46.85,
     * MP 51.26 <-> 55.30). So a mass placed 1800 m out from one switchback
     * lands squarely on another, and no lateral rule can ever see it.
     *
     * The bound has to be in WORLD SPACE against the WHOLE polyline. Sampled
     * every 120 m and cached per track: ~750 points on this corridor, a few
     * tens of thousands of compares per rebuild, which is nothing beside the
     * geometry it is guarding. */
    var _roadPts = null, _roadPtsFor = null;
    function roadPoints() {
      if (_roadPts && _roadPtsFor === t) return _roadPts;
      /* 40 m, not 120 (2026-09-17): the city plots below are held off the
       * road by this, and a 120 m sample let a 40 m box sit on a corner */
      var pts = [], SAMP = 40;
      var len = ((t.count || t.n || 0) * t.step) || 0;
      for (var m = 0; m < len; m += SAMP) {
        var q = self.posAtMetres(m, 0, {});
        if (q && isFinite(q.x) && isFinite(q.z)) { pts.push(q.x, q.z); }
      }
      _roadPts = pts; _roadPtsFor = t;
      return pts;
    }
    /** Metres from (x,z) to the NEAREST point of the road, any station. */
    function roadGap(x, z) {
      var pts = roadPoints(), best = Infinity;
      if (!pts.length || !isFinite(x) || !isFinite(z)) return Infinity;
      for (var i = 0; i < pts.length; i += 2) {
        var dx = pts[i] - x, dz = pts[i + 1] - z;
        var d2 = dx * dx + dz * dz;
        if (d2 < best) best = d2;
      }
      return Math.sqrt(best);
    }

    /* Water / islands / ships must sit at a SEA LINE, not on mountain-road
     * propBase. put() at large lateral still samples elevated DEM shelves and
     * produced midair teal/green slabs that looked like hallucination clouds.
     * Returns null when the road is alpine (no Puget Sound from Artist Point). */
    var SEA_KINDS = {
      water: 1, island: 1, freighter: 1, ferry: 1, carrier: 1,
      submarine: 1, destroyer: 1, frigate: 1, pier: 1, marina: 1
    };
    function putSea(anchorM, lat) {
      var road = self.posAtMetres(anchorM, 0, {});
      var roadZ = road.y || 0;
      /* Cascades / alpine bench — never invent a floating sound below */
      if (roadZ > 380) return null;
      var p = self.posAtMetres(anchorM, lat, {});
      var ground = p.y + t.propBase(anchorM / t.step, lat);
      /* Water is below the road: clamp basing to a sea shelf under the deck.
       * A RIVER UNDER A DECK (2026-09-18, Oak Street Bridge): when the
       * ground is already well below the road (>= 4 m) it IS the water
       * surface the DEM sampled -- forcing it 14 m down buried the North Arm
       * under the terrain beneath a 10 m deck. The 14 m floor stays for
       * ground at or near road level (the midair-shelf case). */
      var seaBase = ground <= roadZ - 4 ? ground : Math.min(ground, roadZ - 14);
      /* If ground sample is still sky-high (bad DEM shelf), force a low shelf */
      if (seaBase > roadZ - 6) seaBase = roadZ - 18;
      if (seaBase < roadZ - 120) seaBase = roadZ - 40;
      /* Absolute reject: if we still basing hundreds of metres above the road,
       * this is a mountain DEM shelf, not a sound — skip (no teal midair slab). */
      if (seaBase > roadZ + 40) return null;
      for (var bi = 0; bi < C.MATERIALS.length; bi++) {
        B[C.MATERIALS[bi]].setBase(seaBase);
      }
      return p;
    }

    /* Common-sense reach: tower cities keep long ambulance sightlines;
     * ridge towns stay local; foothills are terrain, not skyline walls. */
    function reachFor(city) {
      if (city.reach != null) return city.reach;
      if (city.kind === 'alpine_ridge') return ALPINE_REACH;
      if (city.kind === 'foothill') return FOOTHILL_REACH;
      var prof = city.profile || 'ridge';
      if (prof === 'ridge' || (city.peak || 0) < 55) return RIDGE_REACH;
      return CITY_REACH;
    }

    /* ---- 1. THE SKYLINES (+ FOOTHILL RIDGES) ---------------------------- */
    var cities = C.CITIES[t.id] || [];
    for (var ci = 0; ci < cities.length; ci++) {
      var city = cities[ci];
      var cm = C.cityMetres(t, city);
      /* city.lat = metres LATERAL of the whole core from the centreline.
       * Oak Harbor sits west of I-5 for helo views out of NAS Whidbey —
       * not geographic scale, but the island-town massing is off the road. */
      var cityLat = city.lat || 0;
      var along = Math.abs(cm - here);
      var reachDist = Math.hypot(along, cityLat);
      var reach = reachFor(city) + city.radius;
      if (reachDist > reach) continue;
      /* At long range, skip the dense plot grid and keep only landmarks —
       * Space Needle / tower peeks without building the whole metro.
       * Ridge towns never get the long-range tower treatment: beyond farM
       * they simply drop out rather than becoming fake white skyscrapers. */
      var farCut = city.farM != null ? city.farM
                 : (city.profile === 'ridge' || (city.peak || 0) < 55) ? 4500
                 : 9000;
      var landmarksOnly = !!city.landmarksOnly || (reachDist > farCut);
      if (landmarksOnly && (city.profile === 'ridge' || (city.peak || 0) < 55) &&
          city.kind !== 'foothill' && city.kind !== 'alpine_ridge') {
        /* Low-rise character cities: no far silhouette wall of towers. */
        if (reachDist > farCut) continue;
      }

      /* ---- ALPINE RIDGE WALL (Church → Skyline → Shuksan → Baker) ---------
       *
       * v6.51 (Douglas): mountain wall east of Church Mountain around to
       * Skyline Ridge, connecting to Shuksan and Mount Baker proper.
       *
       * NOT green foothill slabs (those still skip above MP 36). This is a
       * rock/snow multi-tier ridge chain, putTerrain-based, far lateral, long
       * reach — so the high country reads as a continuous massif, not empty
       * sky or floating warehouses. */
      if (city.kind === 'alpine_ridge') {
        var Rar = city.radius;
        var handA = city.side || (cityLat >= 0 ? 1 : -1);
        var baseLatA = cityLat || (handA * (city.offset || 2400));
        var nLobA = city.lobes || 6;
        var reliefA = city.relief != null ? city.relief
                    : Math.min(220, Math.max(90, (city.peak || 1600) * 0.08));
        /* Far peaks (Baker / Shuksan): taller silhouette, farther out */
        var farPeak = !!city.farPeak;
        if (farPeak) {
          reliefA = Math.min(reliefA, 260);
          baseLatA = handA * Math.max(Math.abs(baseLatA), 4200);
        } else {
          reliefA = Math.min(reliefA, 180);
          baseLatA = handA * Math.max(Math.abs(baseLatA), 1800);
        }
        var snowMat = B.snow || B.stone;
        var rockMatA = B.rock || B.stone;
        var forestA = B.forest || B.wall;
        var wantSnow = !!(city.snowCap || farPeak || (city.peak || 0) > 1800);
        for (var ai = 0; ai < nLobA; ai++) {
          var ar = C.hash01(cm, ai, ci + 11);
          var aAlong = (ai - (nLobA - 1) * 0.5) * (Rar * (farPeak ? 0.38 : 0.32));
          var aLat = baseLatA + (ar - 0.5) * (farPeak ? 520 : 360);
          /* never park a massif over the road */
          if (Math.abs(aLat) < 1400) aLat = handA * (1400 + ar * 400);
          var aPeak = reliefA * (0.50 + ar * 0.48);
          var aFade = 1 - Math.abs(ai - (nLobA - 1) * 0.5) / (nLobA * 0.55);
          aPeak *= Math.max(0.42, aFade);
          if (aPeak < 28) continue;
          /* Ridge aspect: tall relative to footprint — never warehouse slabs */
          var aW = Math.min(farPeak ? 130 : 100, 28 + aPeak * 0.55);
          var aD = Math.min(farPeak ? 110 : 88, 24 + aPeak * 0.48);
          var ap = putTerrain(cm, aAlong, aLat);
          /* NOW CHECK IT AGAINST EVERY SWITCHBACK, NOT JUST THIS ONE (v6.79).
           * Clearance is the mound's own half-footprint plus a margin, so a
           * wide massif is held further off than a small one. Walk it
           * outward rather than deleting it -- the massif should still be
           * there, just not on the carriageway -- and only drop it if even
           * ~2.5 km out it still cannot find room. */
          var CLEAR_M = 150 + aW;
          for (var apTry = 0; apTry < 6 &&
               roadGap(ap.x, ap.z) < CLEAR_M; apTry++) {
            aLat += handA * 420;
            ap = putTerrain(cm, aAlong, aLat);
          }
          if (roadGap(ap.x, ap.z) < CLEAR_M) continue;
          /* 4-tier ridge: forest foothill (if any) → rock → rock → snow cap */
          var aTiers = farPeak ? 4 : 3;
          for (var at = 0; at < aTiers; at++) {
            var au = at / Math.max(1, aTiers - 0.2);
            var ay0 = aPeak * au * 0.30;
            var ath = aPeak * (0.48 - au * 0.12);
            var atw = aW * (1 - au * 0.42);
            var atd = aD * (1 - au * 0.42);
            if (ath < 8 || atw < 12) continue;
            var aMat = rockMatA;
            if (at === 0 && !farPeak && forestA) aMat = forestA;
            if (wantSnow && at >= aTiers - 1 && snowMat) aMat = snowMat;
            else if (at >= 1) aMat = rockMatA;
            aMat.box(ap.x, ay0, ap.z, ap.x, ay0 + ath, ap.z, atw, atd);
          }
          /* sharp snow fin on the highest far peaks */
          if (wantSnow && snowMat && aPeak > 100) {
            snowMat.box(ap.x, aPeak * 0.72, ap.z,
                        ap.x, aPeak * 0.98, ap.z, aW * 0.28, aD * 0.24);
          }
        }
        continue;
      }

      /* FOOTHILLS — lesser mountains (Sumas, Chuckanut, Kendall, SR-9…).
       *
       * NOT cities. Dark green is forest material on these masses.
       *
       * v6.45: old 300–700 m flat-bottom forest PRISMS read as suspended
       * dark-green buildings from Artist Point. Remodeled to multi-tier mounds.
       *
       * v6.46: on true alpine 542 the DEM is the local ground — valley green
       * foothills still skip up there. The alpine_ridge wall (above) carries
       * Church → Baker instead. */
      if (city.kind === 'foothill') {
        var mpHere = t.milepostAt ? t.milepostAt(here) : 0;
        var road0 = self.posAtMetres(here, 0, {});
        var roadZ0 = road0.y || 0;
        /* Artist Point / Heather / Picture Lake / high alpine bench:
         * no green foothill boxes — alpine_ridge owns the high wall. */
        var alpineHi = (t.id === 'baker_stjoe' && mpHere > 36) || roadZ0 > 850;
        if (alpineHi) continue;

        var Rfh = city.radius;
        var hand = city.side || (cityLat >= 0 ? 1 : -1);
        var baseLat = cityLat || (hand * (city.offset || 900));
        var nLobes = city.lobes || 5;
        var relief = city.relief != null ? city.relief
                   : Math.min(180, Math.max(40, city.peak * 0.22));
        /* Mid-elevation Baker (Glacier band): still modest, never warehouse. */
        var alpineMid = (t.id === 'baker_stjoe' && mpHere > 30);
        /* Kendall / 547 / South Pass / Silver Lake / SR-9 Mud Cut — same system */
        var valleyHills = /kendall_sr547|southpass_rd|silverlake_rd|nooksack_sr9/.test(t.id);
        if (alpineMid) {
          relief = Math.min(relief, 90);
          baseLat = hand * Math.max(Math.abs(baseLat), 1200);
          nLobes = Math.min(nLobes, 4);
        }
        if (valleyHills) {
          /* Keep the road itself readable; mounds sit further out. */
          relief = Math.min(relief, 120);
          baseLat = hand * Math.max(Math.abs(baseLat), 620);
        }
        /* Cap absolute relief so a catalogue typo cannot spawn a 500 m slab. */
        relief = Math.min(relief, alpineMid ? 90 : 140);
        var bodyMat = B.forest || B.wall;
        var rockMat = B.rock || B.stone;
        var rockier = !!city.rockier;
        for (var fi = 0; fi < nLobes; fi++) {
          var fr = C.hash01(cm, fi, ci + 3);
          var spanK = alpineMid ? 0.30 : (valleyHills ? 0.32 : 0.34);
          var fAlong = (fi - (nLobes - 1) * 0.5) * (Rfh * spanK);
          var fLat = baseLat + (fr - 0.5) * (alpineMid ? 300 : (valleyHills ? 280 : 340));
          /* never park a mass over the carriageway / near verge */
          var minLat = valleyHills ? 420 : 560;
          if (Math.abs(fLat) < minLat) fLat = hand * (minLat + fr * 180);
          var fPeak = relief * (0.48 + fr * 0.40);
          var endFade = 1 - Math.abs(fi - (nLobes - 1) * 0.5) / (nLobes * 0.55);
          fPeak *= Math.max(0.45, endFade);
          if (fPeak < 14) continue;
          /* Hill aspect: footprint tracks height — not building-scale slabs */
          var fW = Math.min(alpineMid ? 78 : (valleyHills ? 88 : 96),
                            18 + fPeak * 1.05);
          var fD = Math.min(alpineMid ? 70 : (valleyHills ? 80 : 88),
                            16 + fPeak * 0.95);
          /* putTerrain = veg footing both sides (fixed system) */
          var fp = putTerrain(cm, fAlong, fLat);
          if (!bodyMat) continue;
          /* 3-tier mound: soft silhouette, not one vertical warehouse */
          var tiers = alpineMid ? 2 : 3;
          for (var ti = 0; ti < tiers; ti++) {
            var u = ti / Math.max(1, tiers - 0.15);
            var y0 = fPeak * u * 0.34;
            var th = fPeak * (0.52 - u * 0.20);
            var tw = fW * (1 - u * 0.40);
            var td = fD * (1 - u * 0.40);
            if (th < 5 || tw < 9) continue;
            /* quarry/rockier hills: lower tier rock, upper forest */
            var mat = (rockier && ti === 0 && rockMat) ? rockMat : bodyMat;
            mat.box(fp.x, y0, fp.z, fp.x, y0 + th, fp.z, tw, td);
          }
          /* small rock cap only when the mound is big enough to need it */
          if (rockMat && (fPeak > 58 || rockier) && !alpineMid) {
            rockMat.box(fp.x, fPeak * 0.55, fp.z,
                        fp.x, fPeak * 0.86, fp.z, fW * 0.36, fD * 0.36);
          }
        }
        continue;
      }

      /* a grid of plots out to the core radius, thinned by density.
       * Landmarks-only at range: needle / towers still read; mid-rise fabric
       * waits until you are closer.
       *
       * LAST-MILE HARMONY (v6.40): while a hospital approach is armed, the
       * city plot grid is landmarks-only. The random 22–48 m tower boxes were
       * the jumbled mass jutting into Sunset/Ellis/Oak/James — the streetwall
       * owns the last mile, not this skyline filler. */
      var appLive = this.approach && this.approach.spec;
      var onApproachCity = false;
      if (appLive) {
        var a0 = Math.min(this.approach.fromM, this.approach.goalM) - 400;
        var a1 = Math.max(this.approach.fromM, this.approach.goalM) + 400;
        onApproachCity = (cm >= a0 && cm <= a1);
      }
      if (!landmarksOnly && !onApproachCity) {
        var R = city.radius;
        /* coarser grid for distant off-corridor towns — cheaper at range */
        var STEP = cityLat ? 96 : 74;
        for (var ox = -R; ox <= R; ox += STEP) {
          for (var oy = -R; oy <= R; oy += STEP) {
            /* CARRIAGEWAY CLEAR — lateral is oy + cityLat (put() frame).
             * Half-footprint (~24) + half-road (~7) + margin → ≥72 m on
             * approach-adjacent cities (was 58; still spilled on curves). */
            var latPlot = oy + cityLat;
            if (Math.abs(latPlot) < 72) continue;
            var dist = Math.sqrt(ox * ox + oy * oy);
            if (dist > R) continue;
            var rr = C.hash01(cm + ox, oy, ci);
            if (rr > city.density) continue;
            var h = C.heightAt(city, dist / R, C.hash01(ox, oy, ci + 91));
            if (!C.standingIn(city, year, h, C.hash01(ox, oy, ci + 57))) {
              /* before its era: a low building stands on the plot instead, so
               * the block is not an empty lot */
              h = 9 + C.hash01(ox, oy, ci + 23) * 12;
            }
            var w = 22 + C.hash01(ox, oy, ci + 7) * 26;
            var d = 22 + C.hash01(ox, oy, ci + 13) * 26;
            /* put() sets the accumulators' ground level for this plot, so the
             * archetype can be written from its own footing upward */
            var p = put(cm, ox, oy + cityLat);
            if (this.inWater(p.x, p.z)) continue;   /* not in the river */
            /* THE ROAD BENDS (2026-09-17). The lateral guard above clears the
             * carriageway at the plot's OWN station only; where the road
             * turns a street corner the region "300 m beside Sunset" is Ellis
             * Street, and with real corners drawn a tower stood on the road
             * (the dark mass over East Sunset Drive). Same rule the alpine
             * massifs use: no plot within its half-footprint of ANY station. */
            if (roadGap(p.x, p.z) < Math.max(w, d) * 0.5 + 7 + 12) continue;
            C.tower(B, p.x, p.z, w, d, h, C.hash01(ox, oy, ci + 41), year);
          }
        }
      }

      /* the landmarks: the shapes that say WHICH city this is — always drawn
       * when the city is in reach, including at ambulance long range.
       * Tower-class landmarks (observation / point / gothic) only for cities
       * that actually have a skyline character — ridge towns keep steeples,
       * water towers, hospitals, etc. */
      var marks = C.LANDMARKS[city.id] || [];
      var towerCity = city.profile === 'twin' || city.profile === 'spike' ||
                      city.profile === 'plateau' || (city.peak || 0) >= 80;
      for (var li = 0; li < marks.length; li++) {
        var L = marks[li];
        /* far-only landmarks skip once you are close (optional) */
        if (L.farOnly && !landmarksOnly) continue;
        if (L.nearOnly && landmarksOnly) continue;
        if (!towerCity && (L.kind === 'observation' || L.kind === 'point' ||
                           L.kind === 'gothic')) continue;
        /* v6.46: freighters/ferries/piers/marinas in LANDMARKS used put() and
         * floated on elevated DEM shelves like midair halls. Sea kinds only. */
        var markLat = (L.lat || 0) + cityLat;
        var isSeaMark = !!(L.kind && SEA_KINDS[L.kind]);
        var lp = isSeaMark
          ? putSea(cm + (L.off || 0), markLat)
          : put(cm, L.off || 0, markLat);
        if (!lp) continue;
        C.landmark(B, L, lp.x, lp.z, year);
      }
    }

    /* ---- 1b. TRACK-ANCHORED SKYLINE (station-by-station offsets) ---------
     * Assets deployed at milepost → station along the centreline with a
     * lateral offset. Water/island/ship kinds use putSea (never alpine float). */
    var sky = C.TRACK_SKYLINE && C.TRACK_SKYLINE[t.id];
    if (sky && sky.length) {
      var skyReach = 14000;
      for (var si = 0; si < sky.length; si++) {
        var S = sky[si];
        if (S.since && year < S.since) continue;
        if (S.until && year >= S.until) continue;
        var sM = NaN;
        if (S.at != null && isFinite(S.at)) sM = t.length * S.at;
        else if (S.frac != null && isFinite(S.frac)) sM = t.length * S.frac;
        else if (S.mp != null && t.metresAtMilepost) sM = t.metresAtMilepost(S.mp);
        if (!isFinite(sM)) continue;
        if (sM < here - skyReach || sM > here + skyReach) continue;
        var latS = S.lat || 0;
        var dirSky = this.dirNow || 1;
        var isSeaKind = !!(S.kind && SEA_KINDS[S.kind]);
        var sp = isSeaKind ? putSea(sM, latS * dirSky)
                           : put(sM, 0, latS * dirSky);
        if (!sp) continue;
        C.landmark(B, S, sp.x, sp.z, year);
      }
    }

    /* ---- 1c. PUGET SOUND / BOUNDARY BAY / FRASER / POINT ROBERTS --------
     * Water catalogue — putSea only (v6.46: no midair teal slabs). */
    var wat = C.TRACK_WATER && C.TRACK_WATER[t.id];
    if (wat && wat.length) {
      var inFlight = !!(this._isFlight || (global.AidGame && global.AidGame.state &&
                        global.AidGame.state.phase === 'FLIGHT'));
      var wReach = inFlight ? 42000 : 22000;
      for (var wi = 0; wi < wat.length; wi++) {
        var W = wat[wi];
        if (W.since && year < W.since) continue;
        if (W.until && year >= W.until) continue;
        var wM = NaN;
        if (W.at != null && isFinite(W.at)) wM = t.length * W.at;
        else if (W.frac != null && isFinite(W.frac)) wM = t.length * W.frac;
        else if (W.mp != null && t.metresAtMilepost) wM = t.metresAtMilepost(W.mp);
        else if (W.km != null && isFinite(W.km)) wM = W.km * 1000;
        if (!isFinite(wM)) continue;
        if (wM < here - wReach || wM > here + wReach) continue;
        var dirW = this.dirNow || 1;
        var wLat = (W.lat != null ? W.lat : -900) * dirW;
        var wp = putSea(wM, wLat);
        if (!wp) continue;
        C.landmark(B, W, wp.x, wp.z, year);
      }
    }

    /* ---- 2. THE ROADSIDE STRIPS ----------------------------------------- */
    var s0 = here - 400, s1 = here + rows * t.step;
    /* When a last-mile approach is armed, strip lottery is suppressed on that
     * window — curated furniture + road-frame streetwall own the story.
     * Stacking lottery pads on the St Joe approach put buildings in the lanes. */
    /* ...but a DRIVEWAY arrival keeps its roadside. The suppression exists so
     * lottery pads do not stack on top of a curated city streetwall; a
     * driveway has no streetwall, so suppressing here would strip the verge
     * bare for four hundred metres on the one approach that is supposed to
     * look like ordinary highway. */
    var appStrip = (this.approach && this.approach.driveway) ? null
                 : this.approach;
    var appS0 = appStrip && appStrip.fromM != null
      ? Math.min(appStrip.fromM, appStrip.goalM) - 80 : null;
    var appS1 = appStrip && appStrip.fromM != null
      ? Math.max(appStrip.fromM, appStrip.goalM) + 120 : null;
    var FDp = (global.AidFurniture && global.AidFurniture.data &&
               global.AidFurniture.data.places) || null;
    for (var sm = s0; sm < s1; sm += 92) {
      if (sm < 0 || sm > t.length) continue;
      if (appS0 != null && sm >= appS0 && sm <= appS1) continue;
      var mp = t.milepostAt(sm);
      /* I-5 Exit 255 deck on baker — no strip pads on the bridge */
      if (t.id === 'baker_stjoe' && mp > -0.06 && mp < 0.10) continue;
      var strip = C.stripAt(t.id, mp);
      if (!strip || year < strip.since) continue;
      var sr = C.hash01(Math.round(sm), 0, 5);
      if (sr > strip.density) continue;
      /* RANK 1 FIRST. If a named, dated, sourced place already stands here,
       * the strip lottery yields -- it does not get to invent a fuel pad on
       * top of Jerns or St Sophia or the K-Mart box. See the precedence
       * ladder in city.js; 304 of 8,425 cadence points were exposed to this
       * before the check existed. The named place is drawn by the furniture
       * pass either way, so yielding here removes a building, it does not
       * leave a hole. */
      if (C.namedClaimAt && FDp && C.namedClaimAt(FDp, sm, year)) continue;
      /* RANK 2 then RANK 3 -- banded if the strip declares bands, otherwise
       * the same flat draw from the same hash as before. */
      var pick = C.roadsideKindAt(strip, mp, sm);
      var kind = pick.kind;
      var side = C.hash01(Math.round(sm), 2, 17) < 0.5 ? -1 : 1;
      /* SET BACK BY THE THING'S OWN SIZE, not by a constant. See FOOTPRINT
       * in city.js -- a fixed 16 m centred a hundred-metre dairy half on the
       * carriageway, which is what Douglas hit on Pole Road. Measuring to the
       * near edge keeps the fruit stand close and the farm clear. */
      /* near edge of footprint beyond clear zone — never centred on the lanes */
      var sp = put(sm, 0, side * (t.CLEAR_M + 12 + C.footprintOf(kind)));
      if (this.inWater(sp.x, sp.z)) continue;   /* strips stay off the water */
      C.roadside(B, kind, sp.x, sp.z, C.hash01(Math.round(sm), 3, 29), year);
    }

    /* ---- 2b. WEIGH STATIONS — fixed commercial-vehicle compounds ----------
     *
     * Douglas: the scale houses for semis, and they should read a little like
     * Cold War border checkpoints (long canopy, booths, striped booms, lights).
     * Placed by named milepost, not by strip lottery — only where enforcement
     * really sits on these freeways. */
    if (C.weighSitesFor && t.metresAtMilepost) {
      var sites = C.weighSitesFor(t.id);
      for (var wi = 0; wi < sites.length; wi++) {
        var W = sites[wi];
        if (year < (W.since || 0)) continue;
        var wm = t.metresAtMilepost(W.mp);
        if (wm === undefined || wm === null || isNaN(wm)) continue;
        /* longer view window: the ramps stick out past the pad */
        if (wm < s0 - 140 || wm > s1 + 140) continue;
        var wside = W.side || 1;
        /* freeways: push the compound OUT and UP — hill sites sit farther
         * off the travelled way so the raised ramp reads from the cab.
         * Douglas: "up the hill off the freeways frequently." */
        var hillK = W.hill || 1;
        var wLat = wside * (t.CLEAR_M + 28 + C.footprintOf('weigh_station')) * hillK;
        if (t.divided) {
          wLat = wside * (22 + 15 + 28 + C.footprintOf('weigh_station')) * hillK;
        }
        var wp = put(wm, 0, wLat);
        /* pass year + pad lift into the archetype so Mount Vernon-class
         * sites get the taller embankment */
        C.roadside(B, 'weigh_station', wp.x, wp.z,
                   C.hash01(Math.round(wm), wi, 71),
                   { year: year, lift: W.lift || 3.4 });
      }
    }

    /* ---- 2a. THE DWELLINGS ------------------------------------------------
     *
     * Placed from dwellingDensity() rather than sprinkled -- see the long note
     * above DWELL in city.js. Douglas asked for the houses to be derived from
     * real county population density and from what the utilities' own
     * transformer-per-customer practice implies, and this is where that lands:
     * the same function drives the houses AND the cans on the poles, so the
     * two agree by construction.
     *
     * Driveway mouths are recorded as they go down, because the residential
     * traffic needs to know where a car can legitimately come out of. */
    this.driveways = this.driveways || [];
    this.driveways.length = 0;
    if (C.dwellingDensity) {
      /* one candidate site every 40 m, accepted at the local rate */
      for (var hm = s0; hm < s1; hm += 40) {
        if (hm < 0 || hm > t.length) continue;
        /* last-mile approach owns its fabric — no procedural house stack */
        if (appS0 != null && hm >= appS0 && hm <= appS1) continue;
        var hmp = t.milepostAt(hm);
        /* no houses on the I-5 overpass deck */
        if (t.id === 'baker_stjoe' && hmp > -0.06 && hmp < 0.10) continue;
        var perKm = C.dwellingDensity(t.id, hmp, year);
        if (perKm <= 0) continue;
        /* dwellings per km -> probability that this 40 m slot holds one, and
         * a slot can hold at most one, which caps the densest town blocks at
         * 25/km. That is about right for highway frontage. */
        var pr = Math.min(0.92, perKm * 0.040);
        var hr = C.hash01(Math.round(hm), 11, 71);
        if (hr > pr) continue;
        var hside = C.hash01(Math.round(hm), 12, 83) < 0.5 ? -1 : 1;
        var hr2 = C.hash01(Math.round(hm), 13, 97);
        /* FULL setback in the ROAD frame via put(). Old path put at lat=8 m
         * then house() added side*back in WORLD Z — fine on E–W Sunset,
         * deadly on the Ellis/Squalicum north bend (houses in the lanes). */
        var hBack = 20 + hr2 * 18;
        var hp = put(hm, 0, hside * ((t.CLEAR_M || 8.2) + hBack));
        if (this.inWater(hp.x, hp.z)) continue;   /* no house on the water */
        var info = C.house(B, hp.x, hp.z, hside, year, hr2, 0);
        /* remember the mouth in ROAD coordinates -- station and side -- which
         * is what the traffic layer can actually use */
        this.driveways.push({ s: hm, side: hside, kind: info.kind });
      }
    }

    /* ---- 2b. THE OFF-RAMP -------------------------------------------------
     *
     * Douglas: the ramps "should be appropriately curved instead of straight
     * at the exact locations where this is true of-them, in real-life as close
     * as possible."
     *
     * So the ramp is a genuine arc, and its handedness and radius come from
     * the interchange's own entry in HOSPITALS: a loop wraps at 45-60 m and
     * throws you most of the way round, a directional flyover sweeps at
     * 200-400 m and barely feels like a corner, and a diamond is between the
     * two. Drawn as a pavement ribbon that leaves the carriageway at the gore
     * and lands at the terminal, with the painted gore triangle at the top and
     * a barrier along the outside of the curve.
     *
     * `arterial` and `bridge_landing` draw NO ramp, because there is not one.
     */
    var EXr = this.exiting;
    if (EXr && EXr.radiusM > 0) {
      var gore = EXr.atM;
      var hand = EXr.hand;
      var RL = EXr.form === 'loop_right' ? 300 : 240;    // ramp length, metres
      var SW = EXr.form === 'loop_right' ? 62 : 40;      // total lateral sweep
      var prev = null;
      for (var rf = 0; rf <= 1.0001; rf += 0.05) {
        /* the arc: lateral grows as a smooth S, and on a loop it keeps going
         * round past ninety degrees, which is what makes a loop a loop */
        var ease = rf * rf * (3 - 2 * rf);
        var rlat = hand * SW * ease;
        var rm = gore + EXr.dirSign * RL * rf;
        var rlift = (EXr.climbM || 0) * ease;
        var rp = self.posAtMetres(rm, rlat, {});
        rp.y += rlift;
        if (prev) {
          /* the pavement: a slab between consecutive arc points */
          B.asphalt.box(prev.x, prev.y + 0.04, prev.z,
                        rp.x, rp.y + 0.04, rp.z, 8.4, 0.30);
          /* the barrier on the OUTSIDE of the curve, which is the thing you
           * actually see out of the side window on a ramp */
          var bo = hand * 5.2;
          var b0 = self.posAtMetres(rm - EXr.dirSign * RL * 0.05,
                                    rlat + bo, {});
          B.trim.box(b0.x, b0.y + rlift + 0.35, b0.z,
                     rp.x + (bo - rlat) * 0, rp.y + 0.9, rp.z, 0.30, 0.85);
        }
        prev = rp;
      }
      /* THE GORE: the painted triangle where the ramp splits off, and the
       * exit sign standing in it */
      var gp = self.posAtMetres(gore, hand * 5.0, {});
      B.roof.box(gp.x, gp.y + 0.05, gp.z, gp.x, gp.y + 0.08, gp.z, 5.0, 22);
      B.trim.box(gp.x, gp.y, gp.z, gp.x, gp.y + 3.2, gp.z, 0.28, 0.28);
      B.wall.box(gp.x, gp.y + 3.2, gp.z, gp.x, gp.y + 5.0, gp.z, 0.2, 4.2);
    }

    /* ---- 2c. PEDESTRIAN CROSSINGS ---------------------------------------
     * Mapped data only. Where the survey is silent this loop simply has
     * nothing to iterate, which is the whole point. */
    if (C.crossingsFor) {
      var xs = C.crossingsFor(t.id);
      var isBC = /vgh|abbotsford/.test(t.id);
      for (var xi = 0; xi < xs.length; xi++) {
        var X = xs[xi];
        if (Math.abs(X.s - here) > 700) continue;
        if (year < (X.since || 1935)) continue;
        var xp = put(X.s, 0, 0);
        /* a crossing sits on whatever road it is on: the city street width
         * inside the last mile, the carriageway width outside it */
        var xw = (app && app.halfW) ? app.halfW : (t.divided ? 11 : 5.2);
        C.crossing(B, xp.x, xp.z, xw, X, year, isBC);
      }
    }

    /* ---- 3. THE LAST MILE -----------------------------------------------
     *
     * Hospital approaches must read as a STREET, not a lottery of pads.
     *
     * Harmony rules (v6.40, Douglas: "far far more harmonious… not jumbled
     * buildings jutting into the street"):
     *   1. put(s, 0, roadLat) only — never world-X streetwall
     *   2. NEAR-EDGE setback: half + sidewalk + footprintOf(kind)
     *      (old half+depth put the *centre* at the kerb → mass in the lanes)
     *   3. Streetwall kinds only (walkup / townhouse / shop / medical / midrise)
     *      — no strip_mall, fastfood, bigbox, suburban_office sprawl
     *   4. BLOCK COHERENCE: same kind for ~90 m (both sides match)
     *   5. Fixed facade line (no random +0…5 m jitter)
     *   6. City skyline plot grid off on the approach (see §1 above)
     *   7. Kerbs put-to-put; lamps from rebuildLamps only
     */
    var app = this.approach;
    /* A DRIVEWAY ARRIVAL GROWS NO STREETWALL.
     *
     * This block builds continuous city facade along the approach window,
     * which is right for St Joseph, Harborview and VGH and wrong for United
     * General — there is no downtown at MP 63.36, there is a highway with a
     * hospital sign on the verge. Growing blocks there is literally what
     * Douglas saw and called "too simplistically a city-ending like Vancouver
     * BC". The hospital itself is furniture (`hospital_drive`), the strip
     * either side is the ordinary roadside lottery, and both are already
     * correct without any of this. */
    if (app && app.spec && app.driveway) app = null;
    if (app && app.spec) {
      var half = app.halfW || 7.0;
      var cityName = app.spec.city || '';
      var avenues = app.spec.avenues || null;
      var blockM = app.spec.blocks || 100;
      var isBel = /BELLINGHAM/i.test(cityName);
      var isSea = /SEATTLE|FIRST/i.test(cityName);
      var isVan = /VANCOUVER/i.test(cityName);
      var isMv = /MOUNT VERNON|SKAGIT/i.test(cityName);
      var isSedro = /SEDRO/i.test(cityName);
      var isAbby = /ABBOTSFORD/i.test(cityName);
      var isMajor = isBel || isSea || isVan;
      /* sidewalk between kerb and building front — continuous street edge */
      var SIDEWALK = 3.8;
      var SW_STEP = 42;   /* wider than 30 m — fewer, calmer masses */
      var BLOCK_M = 90;   /* same kind for this many metres */
      var appSpan = Math.abs((app.goalM || 0) - (app.fromM || 0)) || 1;

      /* THE STREET DECIDES THE BUILDINGS (2026-09-17). Douglas: "variations
       * instead of those weird identical stretch-buildings with only the
       * type with the wheelchair ramp switchbacks" -- fictional variety in
       * the spirit of the real housing and commercial stock of each
       * approach, never a real address. Where the track knows its street
       * name the block's vocabulary comes from that street; a residential
       * street gets houses from the house kit instead of a facade ribbon. */
      var STREET_MIX = {
        'EAST SUNSET DRIVE': ['shop_cluster', 'fastfood', 'burger', 'espresso', 'auto_shop', 'strip_mall', 'pharmacy', 'supermarket', 'tire_center', 'walkup_row'],
        'SUNSET DRIVE': ['shop_cluster', 'fastfood', 'burger', 'espresso', 'auto_shop', 'strip_mall', 'pharmacy', 'supermarket', 'tire_center', 'walkup_row'],
        'ELLIS STREET': 'houses',
        'SQUALICUM PARKWAY': ['medical_block', 'suburban_office', 'walkup_row', 'midrise_apt', 'pharmacy', 'medical_block'],
        'OAK STREET': ['midrise_apt', 'townhouse_row', 'walkup_row', 'medical_block', 'shop_cluster', 'pharmacy', 'espresso', 'midrise_apt'],
        'WEST 12TH AVENUE': ['townhouse_row', 'walkup_row', 'midrise_apt', 'shop_cluster', 'espresso', 'medical_block'],
        'GRANVILLE STREET': ['shop_cluster', 'walkup_row', 'midrise_apt', 'espresso', 'pharmacy', 'townhouse_row'],
        'JAMES STREET': ['midrise_apt', 'walkup_row', 'medical_block', 'podium_tower', 'townhouse_row', 'shop_cluster'],
        'EAST KINCAID STREET': ['shop_cluster', 'strip_mall', 'fastfood', 'pharmacy', 'medical_block', 'walkup_row', 'auto_shop'],
        'MAMQUAM ROAD': ['strip_mall', 'fuel', 'shop_cluster', 'medical_block']
      };
      function streetMixKind(bm, blockR) {
        var nm = (t.wayNameAt && t.wayNameAt(bm)) || '';
        var mix = STREET_MIX[String(nm).toUpperCase()];
        if (!mix) return null;
        if (mix === 'houses') return 'houses';
        return mix[Math.floor(blockR * mix.length) % mix.length];
      }
      /** Streetwall vocabulary only — continuous facade energy, not pads. */
      function lastMileKind(prog, bmp, blockR, isJunc) {
        var r = blockR;
        var byStreet = (global.__aidDebug && global.__aidDebug.noMix) ? null : streetMixKind(bm, blockR);
        if (byStreet) return byStreet;
        /* St Joe by real MP story */
        if (isBel && t.id === 'baker_stjoe') {
          if (bmp > 0.08) {
            /* E Sunset strip — shops, not big-box */
            return r < 0.55 ? 'shop_cluster' : 'walkup_row';
          }
          if (bmp > -0.38) {
            return r < 0.50 ? 'townhouse_row'
                 : r < 0.80 ? 'walkup_row' : 'shop_cluster';
          }
          if (bmp > -0.56) {
            return r < 0.55 ? 'medical_block' : 'walkup_row';
          }
          return r < 0.65 ? 'medical_block' : 'midrise_apt';
        }
        if (isSea) {
          if (prog < 0.30) return r < 0.55 ? 'shop_cluster' : 'walkup_row';
          if (prog < 0.60) return r < 0.50 ? 'walkup_row' : 'medical_block';
          if (prog < 0.85) return r < 0.55 ? 'medical_block' : 'midrise_apt';
          return r < 0.70 ? 'medical_block' : 'midrise_apt';
        }
        if (isVan) {
          if (prog < 0.35) return r < 0.50 ? 'shop_cluster' : 'midrise_apt';
          if (prog < 0.65) return r < 0.45 ? 'townhouse_row' : 'midrise_apt';
          if (prog < 0.88) return r < 0.55 ? 'medical_block' : 'midrise_apt';
          return r < 0.70 ? 'medical_block' : 'midrise_apt';
        }
        if (isMv || isSedro || isAbby) {
          if (prog < 0.50) return r < 0.55 ? 'shop_cluster' : 'townhouse_row';
          return r < 0.60 ? 'medical_block' : 'walkup_row';
        }
        if (isJunc) return r < 0.5 ? 'shop_cluster' : 'walkup_row';
        return r < 0.5 ? 'shop_cluster' : 'townhouse_row';
      }

      for (var bm = app.fromM; bm !== undefined &&
           ((app.dir > 0) ? bm < app.goalM + 60 : bm > app.goalM - 60);
           bm += app.dir * SW_STEP) {
        if (Math.abs(bm - here) > 900) continue;
        var bmp = t.milepostAt(bm);
        var onBridge = (t.id === 'baker_stjoe' && bmp > -0.06 && bmp < 0.10);
        var blockI = Math.round(Math.abs(bm - app.fromM) / 30);
        var isJ = (blockI % Math.max(2, Math.round(blockM / 30))) === 0;
        var prog = Math.abs(bm - app.fromM) / appSpan;
        if (prog > 1) prog = 1;
        /* coherent block id — same kind for ~BLOCK_M metres */
        var blockId = Math.floor(Math.abs(bm - app.fromM) / BLOCK_M);
        var blockR = C.hash01(blockId, 17, 53);

        /* ROAD-FRAME kerbs + continuous sidewalk ribbon */
        if (!onBridge) {
          for (var ks = -1; ks <= 1; ks += 2) {
            var kA = put(bm - SW_STEP * 0.48, 0, ks * half);
            var kB = put(bm + SW_STEP * 0.48, 0, ks * half);
            B.trim.box(kA.x, 0, kA.z, kB.x, 0.14, kB.z, 0.28, 0.14);
            var fA = put(bm - SW_STEP * 0.48, 0, ks * (half + 1.6));
            var fB = put(bm + SW_STEP * 0.48, 0, ks * (half + 1.6));
            B.trim.box(fA.x, 0.04, fA.z, fB.x, 0.11, fB.z, 2.4, 0.12);
          }
        }
        if (isJ && !onBridge) {
          for (var cw = -1; cw <= 1; cw += 0.5) {
            var cL = put(bm + cw * 1.2, 0, -half * 0.92);
            var cR = put(bm + cw * 1.2, 0, half * 0.92);
            B.roof.box(cL.x, 0.03, cL.z, cR.x, 0.05, cR.z, 0.42, 0.42);
          }
          /* THE CROSS STREET GOES SOMEWHERE (2026-09-17). Douglas: the
           * streets should "appear to go off into the distance ... hints of
           * the nearby stuff" when the rig comes off the freeway into a city.
           * Every block boundary now carries a cross street running a block
           * and a half out on both sides -- pavement, kerbs, a centre line --
           * so the grid reads as a grid instead of a corridor with a wall.
           * Kept to the near fabric (no far grid); the roadmap carries the
           * quarter/half-mile faked city that would extend it. */
          for (var xs = -1; xs <= 1; xs += 2) {
            if (global.__aidDebug && global.__aidDebug.noCross) break;
            /* A DIVIDED HIGHWAY IS GRADE-SEPARATED (2026-09-18): the slab
             * of a divided track is drawn as the full freeway section for
             * its whole length, so a block-boundary cross street here would
             * lie across the median and both carriageways (seen on I-5 at
             * Bellingham, MP 253). Its crossings are the interchanges. */
            if (t.divided) break;
            var reach = isMajor ? 190 : 120;
            /* each end on ITS OWN ground: put() sets the accumulators' base
             * to the last point sampled, and a slab from the kerb to 190 m
             * out on a hillside would otherwise float at the far end's
             * height over the road (seen: a dark deck over Sunset Drive) */
            var xa = put(bm, 0, xs * (half + 0.4)), baseA = B.asphalt.baseY;
            var xb = put(bm, 0, xs * (half + reach)), baseB = B.asphalt.baseY;
            B.asphalt.setBase(0); B.trim.setBase(0); B.roof.setBase(0);
            B.asphalt.box(xa.x, baseA + 0.0, xa.z, xb.x, baseB + 0.06, xb.z, 7.2, 0.06);
            B.trim.box(xa.x, baseA + 0.0, xa.z, xb.x, baseB + 0.14, xb.z, 7.6, 0.14);
            B.roof.box(xa.x, baseA + 0.07, xa.z, xb.x, baseB + 0.09, xb.z, 0.3, 0.02);
          }
        }
        if (onBridge) continue;

        var kind = lastMileKind(prog, bmp, blockR, isJ);
        if (kind === 'medical_block' && year < 1958) kind = 'walkup_row';
        if (kind === 'midrise_apt' && year < 1965) kind = 'walkup_row';
        if (kind === 'townhouse_row' && year < 1994) kind = 'walkup_row';

        var fp = C.footprintOf(kind) || 14;
        /* A PAD IS NOT A STREETWALL (2026-09-17). The street mixes above admit
         * the roadside pads of a commercial strip -- a supermarket, a strip
         * mall, a burger stand -- and a pad sits behind its own parking at
         * its full footprint, with no facade ribbon on the kerb; only the
         * streetwall kinds keep the ribbon and the 16 m cap. Capping a 46 m
         * supermarket to 16 m put its mass in the lanes. */
        var STREETWALL = { walkup_row: 1, townhouse_row: 1, shop_cluster: 1,
                           medical_block: 1, midrise_apt: 1, podium_tower: 1,
                           suburban_office: 1, pharmacy: 1, espresso: 1 };
        var isPad = !STREETWALL[kind];
        /* Cap sprawling footprints — medical_block FOOTPRINT is 24; keep the
         * facade line calm by treating deep kinds as 16 m half-depth max. */
        if (!isPad && fp > 16) fp = 16;
        if (isPad) fp = Math.max(fp, 18) + 12;   /* the pad's own parking apron */
        /* NEAR EDGE of footprint at half + SIDEWALK; put is the centre. */
        var wallLatAbs = half + SIDEWALK + fp;
        /* Facade ribbon height — continuous street edge that FOLLOWS the road
         * (put-to-put), so curves don't show world-axis boxes eating the lane. */
        var facH = (kind === 'midrise_apt') ? 14
                 : (kind === 'medical_block') ? 10
                 : (kind === 'walkup_row' || kind === 'townhouse_row') ? 9 : 7.5;

        if (kind === 'houses') {
          /* a residential block: three houses a side from the house kit
           * (era-correct forms), set back behind a lawn, no facade wall */
          for (var hs = -1; hs <= 1; hs += 2) {
            for (var hk = 0; hk < 3; hk++) {
              var hr = C.hash01(blockId * 7 + hk, hs + 63, 29);
              if (hr < 0.12) continue;
              var hpx = put(bm - SW_STEP * 0.36 + hk * (SW_STEP * 0.36), 0, hs * (half + SIDEWALK + 9 + hr * 5));
              if (this.inWater(hpx.x, hpx.z)) continue;
              C.house(B, hpx.x, hpx.z, hs, year, hr, 0);
            }
          }
          continue;
        }
        for (var sw = -1; sw <= 1; sw += 2) {
          var rr = C.hash01(blockId, sw + 41, 19);
          if (rr < 0.04) continue;

          /* 1) Continuous facade plane on the sidewalk edge — road-frame
           *    (a pad has an apron here instead, drawn flat) */
          var facLat = sw * (half + SIDEWALK + 1.1);
          var f0 = put(bm - SW_STEP * 0.46, 0, facLat);
          var f1 = put(bm + SW_STEP * 0.46, 0, facLat);
          if (isPad) {
            var a0 = put(bm - SW_STEP * 0.46, 0, sw * (half + SIDEWALK + 1));
            var a1 = put(bm + SW_STEP * 0.46, 0, sw * (half + SIDEWALK + 1));
            B.asphalt.box(a0.x, 0.02, a0.z, a1.x, 0.05, a1.z, 22, 0.04);
          } else {
            B.wall.box(f0.x, 0, f0.z, f1.x, facH * 0.92, f1.z, 2.2, 2.2);
            B.glass.box(f0.x, 1.2, f0.z, f1.x, facH * 0.55, f1.z, 1.6, 1.6);
            B.roof.box(f0.x, facH * 0.92, f0.z, f1.x, facH, f1.z, 2.6, 2.6);
          }

          /* 2) Building mass set behind the facade (centre = near-edge + fp) */
          var wallLat = sw * wallLatAbs;
          var wp = put(bm, 0, wallLat);
          if (this.inWater(wp.x, wp.z)) continue;   /* no pad on the water */
          C.roadside(B, kind, wp.x, wp.z, 0.35 + rr * 0.25, year);
        }

        if (isJ && avenues && avenues.length) {
          var avI = Math.floor(blockI / Math.max(2, Math.round(blockM / 30)));
          var label = avenues[Math.min(avI, avenues.length - 1)];
          for (var avs = -1; avs <= 1; avs += 2) {
            var avp = put(bm, 0, avs * (half + 2.6));
            B.trim.box(avp.x, 0, avp.z, avp.x, 3.0, avp.z, 0.14, 0.14);
            B.wall.box(avp.x, 2.5, avp.z, avp.x, 3.1, avp.z,
                       0.08, Math.min(4.2, 1.0 + (label || '').length * 0.16));
          }
        }
      }
      /* STREET CORNERS ARE INTERSECTIONS (2026-09-17). Where the track turns
       * from one named street onto another (track.corners, gathered from the
       * survey in track.js), the street you were on keeps going straight and
       * the street you turned onto continues the other way: two stubs of
       * pavement with kerbs, a centre line, and a signal head on each corner.
       * Douglas: the Sunset-onto-Ellis turn "without a physical change in
       * direction" -- now the direction changes AND the corner is drawn. */
      var corners = (global.__aidDebug && global.__aidDebug.noCorners) ? [] : (t.corners || []);
      for (var cix = 0; cix < corners.length; cix++) {
        var cn = corners[cix], cm = cn.metres;
        if (cm < Math.min(app.fromM, app.goalM) - 60 || cm > Math.max(app.fromM, app.goalM) + 60) continue;
        if (Math.abs(cm - here) > 1100) continue;
        var pb0 = put(cm - 70, 0, 0), pb1 = put(cm - 30, 0, 0);
        var pa0 = put(cm + 30, 0, 0), pa1 = put(cm + 70, 0, 0);
        var anchor = put(cm, 0, 0);
        var bdx = pb1.x - pb0.x, bdz = pb1.z - pb0.z, bl = Math.hypot(bdx, bdz) || 1;
        var adx = pa1.x - pa0.x, adz = pa1.z - pa0.z, al = Math.hypot(adx, adz) || 1;
        var stubs = [[bdx / bl, bdz / bl], [-adx / al, -adz / al]];
        for (var si = 0; si < 2; si++) {
          var ux = stubs[si][0], uz = stubs[si][1], len = isMajor ? 220 : 150;
          var ex = anchor.x + ux * len, ez = anchor.z + uz * len;
          B.asphalt.box(anchor.x, 0.0, anchor.z, ex, 0.06, ez, 7.4, 0.06);
          B.trim.box(anchor.x, 0.0, anchor.z, ex, 0.14, ez, 7.8, 0.14);
          B.roof.box(anchor.x + ux * 12, 0.07, anchor.z + uz * 12, ex, 0.09, ez, 0.3, 0.02);
        }
        /* signal heads on two corners, mast arm over the road */
        for (var sg = -1; sg <= 1; sg += 2) {
          var sp = put(cm - 9, 0, sg * (half + 1.4));
          B.trim.box(sp.x, 0, sp.z, sp.x, 5.6, sp.z, 0.22, 0.22);
          var hp = put(cm - 9, 0, sg * (half + 1.4) * 0.35);
          B.trim.box(sp.x, 5.4, sp.z, hp.x, 5.5, hp.z, 0.16, 0.16);
          B.roof.box(hp.x, 4.6, hp.z, hp.x, 5.4, hp.z, 0.36, 0.8);
        }
      }
      /* Campus well off the streetwall line */
      if (Math.abs(app.goalM - here) < 1400) {
        var hLat = half + SIDEWALK + (isMajor ? 56 : 42);
        var hp = put(app.goalM, 0, hLat);
        C.hospital(B, hp.x, hp.z, app.spec, year);
      }
    }

    /* ---- merge ----------------------------------------------------------- */
    if (!this._cityMat) {
      this._cityMat = {
        stone:   new T.MeshLambertMaterial({ color: 0x9c9a94, flatShading: true }),
        glass:   new T.MeshLambertMaterial({ color: 0x6f8496, flatShading: true }),
        wall:    new T.MeshLambertMaterial({ color: 0xa8a096, flatShading: true }),
        roof:    new T.MeshLambertMaterial({ color: 0x5b5f5c, flatShading: true }),
        trim:    new T.MeshLambertMaterial({ color: 0x7d7f7c, flatShading: true }),
        metal:   new T.MeshLambertMaterial({ color: 0x8d9298, flatShading: true }),
        asphalt: new T.MeshLambertMaterial({ color: 0x3c3a38, flatShading: true }),
        /* Foothill ridges only — never city towers. Forest canopy + rock. */
        forest:  new T.MeshLambertMaterial({ color: 0x3a4a32, flatShading: true }),
        rock:    new T.MeshLambertMaterial({ color: 0x5c5854, flatShading: true }),
        /* Alpine ridge snow caps (Church → Skyline → Shuksan → Baker) */
        snow:    new T.MeshLambertMaterial({ color: 0xe8eef2, flatShading: true }),
        /* Puget Sound / Boundary Bay / Fraser — not building glass */
        water:   new T.MeshLambertMaterial({
                   color: 0x3a6a7a, flatShading: true,
                   transparent: true, opacity: 0.88 }),
        shoal:   new T.MeshLambertMaterial({
                   color: 0x5a9aaa, flatShading: true,
                   transparent: true, opacity: 0.82 })
      };

      /* ==================================================================
       * THE CITY TURNS ON
       * ==================================================================
       *
       * The roadmap has called this "the single biggest visual return left in
       * the project" since v3.20, and it has been one wiring away the whole
       * time: city.js already accumulates every tower, hospital and roadside
       * building's glazing into a `glass` accumulator, and tex.js already
       * draws a window grid whose lit cells CLUSTER BY FLOOR the way a real
       * office block does. Neither had ever met the other.
       *
       * A LIT WINDOW IS NOT A BRIGHT WINDOW. The mistake here is to raise the
       * colour, which just makes a pale blue block. What a window does at
       * night is EMIT -- it is lit from inside and does not care what the sun
       * is doing -- so this is an emissive map, and the emissive intensity is
       * what rides the light level. By day the glass reflects sky and the
       * emission is off; after dark the reflection is gone and the emission is
       * all that is left, which is exactly the real transition.
       *
       * One texture, one material, no per-building state, no extra draw call:
       * the whole skyline still merges into a single glass mesh. */
      if (global.AidTex) {
        var wt = global.AidTex.windows(0x2a3138, 0xffe6b0, 0.55, 3);
        if (wt) {
          wt.repeat.set(2.2, 3.4);
          var gm = this._cityMat.glass;
          gm.map = wt;
          gm.emissiveMap = wt;
          gm.emissive = new T.Color(0xffd9a0);
          gm.emissiveIntensity = 0;      /* set every frame from the sun */
          gm.needsUpdate = true;
        }
      }
    }
    for (var k2 = 0; k2 < C.MATERIALS.length; k2++) {
      var key = C.MATERIALS[k2];
      var geo = B[key].geometry();
      if (!geo) continue;
      var mesh = new T.Mesh(geo, this._cityMat[key]);
      mesh.frustumCulled = false;
      g.add(mesh);
    }
  };

  /* ---- SOMEBODY ELSE'S CALL --------------------------------------------------
   *
   * game.js owns whether an event is running and where it is; this draws it.
   * Same split as the deer and the traffic -- the renderer decides nothing.
   *
   * The light bars flash on RUN TIME rather than frame count, so they keep
   * their rhythm regardless of frame rate, and the pattern is era-correct:
   * a rotating beacon sweeps, a 1970s bar alternates, modern strobes fire in
   * fast doubles out of phase along the bar. */
  Renderer.prototype.rebuildEvent = function (state, dt) {
    if (!global.AidCars.buildPolice) return;
    if (!this.eventGroup) {
      this.eventGroup = new T.Group();
      this.scene.add(this.eventGroup);
      this._evT = 0;
    }
    var g = this.eventGroup;
    var E = state.event;
    if (!E) {
      if (g.children.length) {
        while (g.children.length) g.remove(g.children[0]);
        this._evKind = null;
      }
      return;
    }
    this._evT = (this._evT || 0) + (dt || 0.016);
    var era = this.era || { decade: 1990 };
    var t = this.track, dir = state.dir || 1;

    /* build once per event rather than per frame */
    if (this._evKind !== E.kind) {
      while (g.children.length) g.remove(g.children[0]);
      this._evKind = E.kind;
      if (E.kind === 'pursuit') {
        this._evRunner = global.AidCars.build(T, 0, era);
        this._evCop = global.AidCars.buildPolice(T, era, (this.seed || 1) & 7);
        g.add(this._evRunner);
        g.add(this._evCop);
      } else if (E.kind === 'weigh_stop') {
        /* Canadian semi on the shoulder, US patrol car behind it — Douglas:
         * SR-9 just south of Prairie Rd, trucks that bypassed the freeway
         * scales. Kind 6 is SEMI in AidCars. */
        this._evTruck = global.AidCars.build(T, 6, era);
        this._evCop = global.AidCars.buildPolice(T, era, ((this.seed || 1) >>> 3) & 7);
        g.add(this._evTruck);
        g.add(this._evCop);
      } else {
        this._evEngine = global.AidCars.buildFireEngine(T, era);
        this._evAid = global.AidCars.buildPolice(T, era, ((this.seed || 1) >>> 6) & 7);
        g.add(this._evEngine);
        g.add(this._evAid);
      }
    }

    var self = this;
    function place(obj, sM, latM, face) {
      if (!obj) return;
      var w = self.posAtMetres(sM, latM * dir, {});
      obj.position.set(w.x, w.y + t.propBase(sM / t.step, latM * dir) + 0.05,
                       w.z);
      obj.rotation.y = w.head + (dir < 0 ? Math.PI : 0) + (face || 0);
      obj.visible = true;
    }

    if (E.kind === 'pursuit') {
      /* the one being chased runs ahead of the patrol car, both in the
       * overtaking lane, and both are moving far faster than you are */
      place(this._evRunner, E.s + dir * 34, E.lat - 0.6);
      place(this._evCop, E.s, E.lat);
      global.AidCars.flashBar(this._evCop, this._evT, era);
    } else if (E.kind === 'weigh_stop') {
      /* truck nose-in along the shoulder; patrol car behind, angled slightly
       * into the lane the way a real traffic stop sits */
      var side = E.side || -1;
      place(this._evTruck, E.atM, side * 6.4, 0.04);
      place(this._evCop, E.atM - dir * 16, side * 7.1, -0.22);
      global.AidCars.flashBar(this._evCop, this._evT, era);
    } else {
      /* apparatus parked on the verge, angled into the lane as it would be --
       * a pumper blocks the lane it is protecting, which is the whole reason
       * the traffic slows */
      place(this._evEngine, E.atM, E.side * 5.6, 0.28);
      place(this._evAid, E.atM - dir * 26, E.side * 7.2, -0.16);
      global.AidCars.flashBar(this._evEngine, this._evT, era);
      global.AidCars.flashBar(this._evAid, this._evT + 0.4, era);
    }
  };

  /* ---- DEER ------------------------------------------------------------------
   *
   * game.js owns where they are and whether you have hit one; this only draws
   * what it is told, exactly as the traffic works. A small pool of clones per
   * kind, because a crossing is at most seven animals and they last a few
   * seconds.
   *
   * The one thing worth doing properly here is the STOT: a black-tailed deer
   * alarmed on a road does not run, it bounces on all four feet at once, and
   * that motion is more identifying than any amount of geometry. `bounce` is
   * raised by the stepper and lifts the whole animal. */
  /* Give slot `c` a body of the kind the kernel says it is.
   *
   * Rebuilt only when the kind CHANGES, which happens when a car recycles --
   * a handful of times a minute across the whole pool, not per frame. Without
   * this the fifteen families in the kernel would be drawn as the same six
   * bodies forever, which is exactly what happened for every version until
   * the pool was widened. */
  Renderer.prototype.syncCarKind = function (c) {
    var k = global.AidKernel.api.ac_traffic_kind(c);
    /* HAZMAT cargo id is deterministic on slot+seed so the same UN diamond
     * rides that traffic car until it recycles. */
    var cargoId = -1;
    if ((k === 15 || k === 16) && global.AidHazmat) {
      var cargo = global.AidHazmat.pickCargo(
        ((this.seed || 1) ^ Math.imul(c + 1, 2654435761)) >>> 0);
      cargoId = cargo.id;
    }
    if (!this.carKind) this.carKind = [];
    if (!this.carCargo) this.carCargo = [];
    if (this.carKind[c] === k && this.carCargo[c] === cargoId) return;
    this.carKind[c] = k;
    this.carCargo[c] = cargoId;
    var old = this.cars[c];
    if (old) this.carGroup.remove(old);
    /* THE CAMEO. A chocolate-brown Dasher on FFC-239, only on SR-542 and only
     * in the decades it was on that road. Deterministic on the slot and the
     * run seed, so a given run always has the same one in the same place --
     * it is a memento, not a lottery. */
    var made;
    /* the lemon-yellow utility pickup cameo, weighted to the substations and
     * hard around the powerhouse at MP 40 (v7.04) */
    var upMp = this.track && this.track.milepostAt
      ? this.track.milepostAt(this.lastDistance || 0) : null;
    if (k === 2 && global.AidCars.utilityPickupHere &&
        global.AidCars.utilityPickupRateAt &&
        global.AidCars.utilityPickupRateAt(this.track && this.track.id, upMp) > 0 &&
        global.AidCars.utilityPickupHere(this.track && this.track.id,
                                         this.era || {}, c, this.seed)) {
      made = global.AidCars.buildUtilityPickup(T, this.era || {});
    } else if (k === 0 && global.AidCars.dasherHere &&
        global.AidCars.dasherHere(this.track && this.track.id,
                                  this.era || {}, c, this.seed)) {
      made = global.AidCars.buildDasher(T, this.era || {});
    } else if ((k === 15 || k === 16) && global.AidCars.buildHazmat && cargoId >= 0) {
      made = global.AidCars.buildHazmat(T, cargoId, this.era || {});
    } else {
      /* per-slot VARIANT (v7.01): 16 proportion spreads per kind per era, so
       * the traffic is not sixteen copies of one silhouette. Deterministic on
       * the slot and the run seed -- a car keeps its shape when it leaves
       * view and comes back, which it must. */
      var vSeed = ((this.seed || 1) ^ ((c + 1) * 2654435761)) >>> 0;
      made = global.AidCars.build(T, k, this.era || {}, null,
                                  (vSeed >>> 9) % 16);
    }
    made.visible = false;
    this.cars[c] = made;
    this.carGroup.add(made);
  };

  /** Cargo id for traffic slot c, or -1. */
  Renderer.prototype.trafficCargoId = function (c) {
    return (this.carCargo && this.carCargo[c] != null) ? this.carCargo[c] : -1;
  };

  /* ==========================================================================
   * THE CAR AT THE END OF THE DRIVEWAY
   * ==========================================================================
   *
   * Douglas: "cars should sometimes pull out of them as we drive, or be waiting
   * to do so. build all that residential-car AI."
   *
   * This is genuinely new behaviour. Every vehicle in the game until now is
   * either traffic already running on the carriageway -- which the kernel
   * steps, and which never stops, never turns and never joins -- or a static
   * prop. A car coming out of a driveway does something none of those do: it
   * STARTS FROM REST, OFF THE ROAD, AND HAS TO GET ON.
   *
   * WHY IT IS WORTH HAVING. It is the one hazard on a rural highway that a
   * driver genuinely has to read ahead for. You see a car nosed out at the end
   * of a drive and you cover the brake, because you do not yet know whether
   * they have seen you. That moment of doubt is the whole value, and it is
   * exactly what an ambulance run at speed should be full of.
   *
   * THE STATES, which are the real ones a driver goes through:
   *
   *   WAITING   sat at the apron, nose at the edge, engine running. It can sit
   *             here indefinitely and most of them do -- you drive past.
   *   CREEPING  edged forward far enough to see, which is also far enough to
   *             worry you. Still yielding.
   *   PULLING   committed. Accelerating hard from a standstill across the near
   *             lane and into its own.
   *   JOINED    up to something like road speed, and it becomes ordinary
   *             traffic.
   *
   * THE GAP DECISION IS THE INTERESTING PART. A real driver pulls out when the
   * gap to the oncoming vehicle is big enough IN TIME, not in distance -- which
   * is why they will pull out in front of you when you are far away but fast,
   * and misjudge it. So the test is time-to-arrival against the gap this
   * particular driver needs, and drivers differ: `nerve` is drawn per car, so
   * some wait for a huge hole and some pull out in front of an ambulance. The
   * timid ones are not more realistic than the bold ones; both are on this
   * road.
   *
   * AND THEY DO NOT ALL SEE YOU. A car that has already committed does not
   * un-commit -- once PULLING it keeps going, which is the correct and
   * frightening behaviour, and is why the player has to brake rather than
   * expecting the AI to solve it for them.
   *
   * COLLIDABLE, and deliberately. It is placed through the same traffic
   * lateral the kernel already knows about, so hitting one is a real
   * collision rather than a decoration you drive through -- the invisible-
   * collision bug of v2.57 was the opposite mistake and is not repeated here.
   */
  var DW_WAITING = 0, DW_CREEPING = 1, DW_PULLING = 2, DW_JOINED = 3;

  Renderer.prototype.rebuildDriveways = function (state, dt) {
    if (!global.AidCars || !this.driveways) return;
    var t = this.track;
    if (!t) return;
    if (!this._dwGroup) {
      this._dwGroup = new T.Group();
      this.scene.add(this._dwGroup);
      this._dwCars = [];
      this._dwLive = [];
    }
    var era = this.era || {};
    var year = era.year || 1990;
    var here = state.distance || 0;
    var dir = state.dir || 1;

    /* ---- retire anything behind us or long gone ------------------------- */
    var i;
    for (i = this._dwLive.length - 1; i >= 0; i--) {
      var L = this._dwLive[i];
      var rel = (L.s - here) * dir;
      if (rel < -140 || rel > 900) {
        if (L.mesh) L.mesh.visible = false;
        this._dwLive.splice(i, 1);
      }
    }

    /* ---- arm the driveways ahead ---------------------------------------- */
    for (i = 0; i < this.driveways.length; i++) {
      var D = this.driveways[i];
      var ahead = (D.s - here) * dir;
      if (ahead < 30 || ahead > 700) continue;
      var already = false;
      for (var q = 0; q < this._dwLive.length; q++) {
        if (this._dwLive[q].key === D.s) { already = true; break; }
      }
      if (already) continue;

      /* NOT EVERY DRIVEWAY HAS A CAR IN IT, and most do not. A rural road with
       * a car waiting at every house would be absurd; the point is that it
       * happens occasionally and you cannot predict which. Seeded off the
       * driveway's own station so it is stable while you approach it. */
      var h = global.AidCity.hash01(Math.round(D.s), 21, 131);
      if (h > 0.16) continue;

      var h2 = global.AidCity.hash01(Math.round(D.s), 22, 149);
      this._dwLive.push({
        key: D.s, s: D.s, side: D.side,
        state: DW_WAITING,
        /* how much room this driver wants, in SECONDS of approach time. Four
         * is assertive, nine is very cautious -- both are real. */
        nerve: 4.0 + h2 * 5.0,
        creepT: 0.6 + h2 * 2.4,
        t: 0,
        lat: D.side * 9.5,
        speed: 0,
        kind: Math.floor(global.AidCity.hash01(Math.round(D.s), 23, 167) * 6),
        mesh: null
      });
    }

    /* ---- step them ------------------------------------------------------ */
    var pSpeed = Math.max(4, state.speed || 0);
    for (i = 0; i < this._dwLive.length; i++) {
      var C2 = this._dwLive[i];
      C2.t += dt;
      var gap = (C2.s - here) * dir;          /* metres until we reach them */
      var tta = gap / pSpeed;                 /* seconds until we arrive */

      if (C2.state === DW_WAITING) {
        /* creep forward after a moment, which is what puts the nose where you
         * can see it and start worrying */
        if (C2.t > C2.creepT) { C2.state = DW_CREEPING; C2.t = 0; }
      } else if (C2.state === DW_CREEPING) {
        C2.lat += (C2.side * 7.2 - C2.lat) * Math.min(1, dt * 0.9);
        /* THE DECISION. Enough time, or we are already past and it is safe
         * behind us. */
        if (tta > C2.nerve || gap < -6) { C2.state = DW_PULLING; C2.t = 0; }
      } else if (C2.state === DW_PULLING) {
        /* committed: accelerate from rest and swing into the lane. It does NOT
         * change its mind -- see the note above. */
        C2.speed = Math.min(pSpeed * 0.8, C2.speed + dt * 3.4);
        C2.s += C2.speed * dt * dir;
        var want = C2.side * 2.4;
        C2.lat += (want - C2.lat) * Math.min(1, dt * 0.8);
        if (Math.abs(C2.lat - want) < 0.6) { C2.state = DW_JOINED; }
      } else {
        C2.speed = Math.min(pSpeed * 0.95, C2.speed + dt * 1.6);
        C2.s += C2.speed * dt * dir;
      }

      /* ---- draw it ------------------------------------------------------ */
      if (!C2.mesh) {
        if (!this._dwCars[C2.kind]) {
          this._dwCars[C2.kind] = global.AidCars.build(T, C2.kind, era);
          this._dwGroup.add(this._dwCars[C2.kind]);
        }
        C2.mesh = this._dwCars[C2.kind];
      }
      var m = C2.mesh;
      if (!m) continue;
      m.visible = true;
      var w = this.posAtMetres(C2.s, C2.lat, {});
      m.position.set(w.x, w.y + t.propBase(C2.s / t.step, C2.lat), w.z);
      /* nosed at the road while waiting, straightening as it joins */
      var turn = (C2.state <= DW_CREEPING) ? C2.side * 1.35
               : (C2.state === DW_PULLING ? C2.side * 0.55 : 0);
      m.rotation.y = w.head + (dir < 0 ? Math.PI : 0) + turn;

      /* ---- COLLIDABLE WITHOUT A KERNEL TRAFFIC SLOT (v6.33) ------------
       *
       * Still stepped in the renderer (so we do not fight ac_traffic_step
       * for position). Collision is a PLAYER-SIDE test against G.distance /
       * G.lateral — same pattern as deer strike — then one ac_impact call.
       * The car is not registered as kernel traffic. */
      C2.collidable = true;
      if (!C2.struck && state && !state.attract) {
        var pLat = state.lateral || 0;
        var dsDw = Math.abs(C2.s - here);
        var dLatDw = Math.abs(C2.lat - pLat);
        /* Combined half-width: car ~1.0 m + rig ~1.1 m while joining the lane */
        if (dsDw < 5.0 && dLatDw < 2.6) {
          C2.struck = 1;
          var sevDw = Math.min(1, ((state.speed || 0) / 24) *
            (C2.state >= DW_PULLING ? 0.85 : 0.55));
          var kDw = global.AidKernel && global.AidKernel.api;
          if (kDw && kDw.ac_impact) {
            kDw.ac_impact(sevDw);
            if (kDw.ac_get_patient) state.patient = kDw.ac_get_patient();
            if (kDw.ac_get_speed) state.speed = kDw.ac_get_speed();
          }
          if (state.hits != null) state.hits = (state.hits | 0) + 1;
          if (global.AidGame && global.AidGame.say)
            global.AidGame.say('DRIVEWAY CAR', 1.6);
          if (global.AidSfx && global.AidSfx.crash)
            global.AidSfx.crash(sevDw * 20);
          /* shove the car out of the box so we do not re-hit every frame */
          C2.lat += C2.side * 2.2;
          C2.state = DW_JOINED;
        }
      }
    }
  };

  /**
   * Local 4-way stop traffic (G.stopCars from game.js).
   * Approaches: 0/1 along track, 2/3 cross-lateral. Not kernel-collidable.
   */
  Renderer.prototype.updateStopCars = function (state, dt) {
    if (!global.AidCars || !state) return;
    var list = state.stopCars || [];
    var z = state.stopZone;
    var t = this.track;
    if (!t || !list.length || !z || z.s == null) {
      if (this._stopMeshes) {
        for (var h = 0; h < this._stopMeshes.length; h++) {
          if (this._stopMeshes[h]) this._stopMeshes[h].visible = false;
        }
      }
      return;
    }
    if (!this._stopGroup) {
      this._stopGroup = new T.Group();
      this.scene.add(this._stopGroup);
      this._stopMeshes = [];
      this._stopKinds = {};
    }
    var dir = state.dir > 0 ? 1 : -1;
    var zs = z.s;
    while (this._stopMeshes.length < list.length) {
      var k0 = list[this._stopMeshes.length].kind % 5;
      if (!this._stopKinds[k0]) {
        this._stopKinds[k0] = global.AidCars.build(T, k0, this.era || {});
        this._stopGroup.add(this._stopKinds[k0]);
      }
      /* clone via separate builds so two cars can share a kind */
      var mesh = global.AidCars.build(T, k0, this.era || {});
      this._stopGroup.add(mesh);
      this._stopMeshes.push(mesh);
    }
    for (var i = 0; i < this._stopMeshes.length; i++) {
      var m = this._stopMeshes[i];
      if (i >= list.length) { m.visible = false; continue; }
      var C = list[i];
      var s, lat, yawExtra = 0;
      if (C.leg === 0 || C.leg === 1) {
        /* along the track */
        var sign = C.leg === 0 ? -dir : dir;
        if (C.phase === 'approach' || C.phase === 'hold') {
          s = zs + sign * (C.dist + 2);
          lat = (C.leg === 0 ? -1 : 1) * 2.2;
        } else {
          /* go through: advance past the box */
          s = zs + sign * (-8 + C.progress * 36);
          lat = (C.leg === 0 ? -1 : 1) * 2.2 * (1 - C.progress * 0.3);
        }
        yawExtra = (sign * dir < 0) ? Math.PI : 0;
      } else {
        /* cross traffic */
        var side = C.leg === 2 ? 1 : -1;
        s = zs;
        if (C.phase === 'approach' || C.phase === 'hold') {
          lat = side * (C.dist + 4);
          yawExtra = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        } else {
          lat = side * (4 - C.progress * 28);
          yawExtra = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        }
      }
      var w = this.posAtMetres(s, lat, {});
      m.visible = true;
      m.position.set(w.x, w.y + t.propBase(s / t.step, lat), w.z);
      m.rotation.y = w.head + (dir < 0 ? Math.PI : 0) + yawExtra;
    }
  };

  /* ---- STREET LIGHTING ---------------------------------------------------
   *
   * Where a road is actually lit, which is not everywhere and never was: towns,
   * the approaches to a junction, and the interchanges on a freeway. A rural
   * two-lane between villages has no lighting at all and putting it there
   * would be the same mistake as putting farms in the roadway -- plausible
   * furniture in an implausible place.
   *
   * See streetLamp() in poles.js for the era model and for why the pool grows
   * in fog. */
  Renderer.prototype.rebuildLamps = function (state) {
    if (!global.AidPoles || !global.AidPoles.streetLamp) return;
    var t = this.track, C = global.AidCity;
    if (!t || !C) return;
    var era = this.era || {};
    var year = era.year || 1990;
    if (!this._lampGroup) {
      this._lampGroup = new T.Group();
      this.scene.add(this._lampGroup);
      this._lamps = [];
      this._lampTpl = {};
    }
    if (!this._poolGroup) {
      this._poolGroup = new T.Group();
      this.scene.add(this._poolGroup);
      this._pools = [];
    }
    var here = state.distance || 0;
    var s0 = here - 300, s1 = here + 900;
    var n = 0, i;

    var onCity = !!(this.approach && this.approach.spec);
    var clearM = t.CLEAR_M || 8.2;
    /* City last-mile half-width is the street, not freeway clear */
    if (onCity) clearM = Math.max(clearM, (this.approach.halfW || 5.8) + 0.6);

    for (var sm = Math.floor(s0 / 40) * 40; sm < s1; sm += 40) {
      if (sm < 0 || sm > t.length) continue;
      var mp = t.milepostAt(sm);
      /* IS THIS STRETCH LIT? Density of dwellings is a fair proxy for "town",
       * and it is the same number the houses and transformers already use. */
      var perKm = C.dwellingDensity ? C.dwellingDensity(t.id, mp, year) : 0;
      var lit = perKm >= 9;                    /* village frontage and denser */
      var high = false;
      if (t.divided && !onCity) {
        /* a freeway is lit at its interchanges, not along its length.
         * Never high-mast on a last-mile city street (tall thin poles in lane). */
        var nearRamp = this.exiting &&
                       Math.abs(this.exiting.atM - sm) < 420;
        lit = !!nearRamp;
        high = !!nearRamp;
      }
      /* Always light an armed last-mile approach (city street) */
      if (onCity) lit = true;
      if (!lit) continue;
      /* spacing: about 55 m in town, wider on the high-mast approaches */
      if ((Math.round(sm) % (high ? 160 : 80)) !== 0) continue;

      var side = ((Math.round(sm / 80) % 2) === 0) ? -1 : 1;   /* staggered */
      /* |v2 forces rebuild after arm-toward-road fix (cached templates) */
      var key = year + '|' + side + '|' + (high ? 'h' : 'l') + '|v2';
      if (!this._lampTpl[key]) {
        this._lampTpl[key] = global.AidPoles.streetLamp(year, side, high);
      }
      var L = this._lamps[n];
      if (!L) {
        L = { mesh: this._lampTpl[key].clone(), key: key, sm: sm, side: side };
        this._lampGroup.add(L.mesh);
        this._lamps[n] = L;
      } else if (L.key !== key) {
        this._lampGroup.remove(L.mesh);
        L.mesh = this._lampTpl[key].clone();
        L.key = key;
        this._lampGroup.add(L.mesh);
      }
      L.sm = sm; L.side = side; L.high = high;
      /* Pole on the SHOULDER, never in the travelled way.
       * High mast sits well outside the ROW edge (interchange apron).
       * Cobra: just past clear so the toward-road arm covers the lane. */
      var lat = high
        ? side * (clearM + 14)
        : side * (clearM + 1.8);
      var w = this.posAtMetres(sm, lat, {});
      L.mesh.position.set(w.x, w.y + t.propBase(sm / t.step, lat), w.z);
      L.mesh.rotation.y = w.head;
      L.mesh.visible = true;

      /* ---- THE POOL ON THE ROAD -----------------------------------------
       * lampPool() has existed since the lamp system; nothing called it.
       * Disc sits under the travelled way (not the pole), grows in fog
       * because you are seeing lit AIR, and dies when the lamp is out. */
      var P = this._pools[n];
      if (!P) {
        var E0 = global.AidPoles.lampEra(year);
        P = { mesh: global.AidPoles.lampPool(E0), key: key };
        this._poolGroup.add(P.mesh);
        this._pools[n] = P;
      } else if (P.key !== key) {
        this._poolGroup.remove(P.mesh);
        P.mesh = global.AidPoles.lampPool(global.AidPoles.lampEra(year));
        P.key = key;
        this._poolGroup.add(P.mesh);
      }
      /* pool under the lane the mast serves (toward centreline from pole) */
      var poolLat = high ? side * (clearM * 0.55) : side * Math.min(3.2, clearM * 0.35);
      var wp = this.posAtMetres(sm, poolLat, {});
      P.mesh.position.set(wp.x, wp.y + 0.06, wp.z);
      P.mesh.rotation.y = wp.head;
      P.mesh.visible = true;
      P.high = high;

      n++;
      if (n >= 40) break;
    }
    for (i = n; i < this._lamps.length; i++) {
      if (this._lamps[i]) this._lamps[i].mesh.visible = false;
    }
    for (i = n; i < this._pools.length; i++) {
      if (this._pools[i]) this._pools[i].mesh.visible = false;
    }

    /* ---- ARE THEY ON? --------------------------------------------------
     * Gated by the real light level, exactly as the headlamps are, and the
     * lens brightens rather than the lamp merely existing. */
    var L2 = this.lightLevel === undefined ? 1 : this.lightLevel;
    var fog = (this.wx && this.wx.fog) || 0;
    var dark = 1 - Math.min(1, L2 / 0.40);
    var on = dark > 0.25 || fog > 0.45;
    var E = global.AidPoles.lampEra(year);
    var glow = on ? (0.35 + 0.65 * dark) * E.lit : 0;
    if (this._lampGlow !== glow) {
      this._lampGlow = glow;
      this._lampGroup.traverse(function (o) {
        if (o.userData && o.userData.lampLens && o.material) {
          /* dark grey when out, full colour when lit -- a cold lens by day is
           * most of what makes an unlit lamp read as unlit */
          var col = glow > 0.01 ? E.colour : 0x55585c;
          o.material.color.setHex(col);
          if (glow > 0.01) {
            o.material.color.multiplyScalar(0.45 + 0.55 * glow);
          }
        }
      });
    }
    /* pool size / opacity — fog softens and widens the lit air */
    var baseR = 11;
    var scale = baseR * (1 + fog * 1.8) * (1 + 0.35 * dark);
    var opac = glow > 0.01 ? (0.10 + 0.22 * glow) * (1 + fog * 0.9) : 0;
    for (i = 0; i < n; i++) {
      var pool = this._pools[i];
      if (!pool || !pool.mesh) continue;
      var s = scale * (pool.high ? 1.7 : 1);
      pool.mesh.scale.set(s, 1, s * 1.15);
      if (pool.mesh.material) {
        pool.mesh.material.opacity = opac * (pool.high ? 0.85 : 1);
        if (glow > 0.01) pool.mesh.material.color.setHex(E.colour);
      }
      pool.mesh.visible = opac > 0.01;
    }
  };

  /* ---- POWERHOUSE HILL (MP 40.0) — THE 55 kV CLIMB ----------------------
   *
   * Douglas (2026-08): the attack path of the Whidbey A-6s is drawn
   * IMPLICITLY by this corridor — 55 kV rising from the Nooksack power
   * plant, across exactly MP 40.0 of SR-542, up a steep cliff. Double-post
   * H-frames only (sketches "powerhouse hill pole A" braced + "pole B"
   * tangent). Sole pole type coming up out WESTWARD on the RIGHT side of
   * SR-542 as one drives westbound. No ordnance; the jets are practice.
   *
   * Structure doctrine from the two sketches:
   *   bottom (plant)   BRACED A — leaves the station, starts the climb
   *   up the slope     TANGENT B — plain H-frames, OGW peaks, no knee braces
   *   top (MP 40 cliff) BRACED A — takes the vertical angle, then horizontal
   *
   * baker_stjoe: increasing s = westbound (MP falling). Right-of-travel
   * westbound ⇒ negative lateral. Top of climb is pinned to metresAtMilepost(40).
   */
  Renderer.prototype.rebuildPowerhouse = function (state) {
    var t = this.track, P = global.AidPoles;
    if (!t || !P || !P.hFrame || (t.id !== 'baker_stjoe' && t.id !== 'wellscreek_rd')) return;
    /* THE SURVEYED SITE (2026-09-18): nooksack_site.js builds the plant at
     * its real coordinates, the employee road, the substation, the penstock
     * from the intake, and the three-pole corridor. When it is loaded the
     * invented diagonal below stands aside; it is kept, not pruned. */
    if (global.AidNooksackSite) {
      var siteYear = (this.era && this.era.year) || 1990;
      if (global.AidNooksackSite.update(this, state, t, siteYear)) {
        if (this._phGroup) this._phGroup.visible = false;
        return;
      }
    }
    if (t.id !== 'baker_stjoe') return;   /* the invented diagonal was only ever SR-542's */
    var FD = global.AidFurniture && global.AidFurniture.data;
    if (!FD || !FD.places) return;
    var era = this.era || {};
    var year = era.year || 1990;
    var plant = null, i;
    for (i = 0; i < FD.places.length; i++) {
      if (FD.places[i].archetype === 'powerhouse') { plant = FD.places[i]; break; }
    }
    if (!plant || year < plant.open) return;

    /* Top of the climb: exactly WSDOT Powerhouse Hill MP 40.0 */
    var sTop = t.metresAtMilepost ? t.metresAtMilepost(40.0) : (plant.s + 1609);
    if (!isFinite(sTop)) sTop = plant.s + 1609;
    var sBot = plant.s;
    /* corridor length ~1 mi of road; keep both ends in draw range */
    var here = state.distance || 0;
    var near = Math.min(Math.abs(sBot - here), Math.abs(sTop - here),
                        Math.abs((sBot + sTop) * 0.5 - here));
    if (near > 2800) {
      if (this._phGroup) this._phGroup.visible = false;
      return;
    }
    if (!this._phGroup) {
      this._phGroup = new T.Group();
      this.scene.add(this._phGroup);
      this._phBuilt = 0;
      this._phCorridor = null;
    }
    this._phGroup.visible = true;
    /* rebuild when year or corridor revision changes */
    var phRev = 2;   /* v6.29: MP 40.0 cliff + westbound-right sole H-frames */
    if (this._phBuilt === year && this._phRev === phRev && this._phCorridor) return;
    this._phBuilt = year;
    this._phRev = phRev;
    while (this._phGroup.children.length) {
      this._phGroup.remove(this._phGroup.children[0]);
    }

    /* N frames along the road westward; ends braced (A), mid tangent (B).
     * More structures than before so the diagonal reads as a real climb. */
    var N = 11;
    var plantSide = plant.side || 1;
    /* Right side westbound on baker (s↑ = west): negative lateral. */
    var cliffSide = -1;
    var ties = [];
    var frames = [];
    for (i = 0; i < N; i++) {
      var u = i / (N - 1);                  /* 0 = plant, 1 = MP 40 cliff */
      var sM = sBot + u * (sTop - sBot);
      /* Start deep on the plant's canyon side; finish high on westbound-right
       * cliff. Lateral eases across so the corridor swings over the road
       * verge and climbs the bank. */
      var latPlant = plantSide * (70 + (1 - u) * 40);   /* deep early */
      var latCliff = cliffSide * (48 + u * 95);         /* out onto the cliff */
      /* blend: plant side early, cliff side late — u^1.35 holds the swing late */
      var blend = Math.pow(u, 1.15);
      var lat = latPlant * (1 - blend) + latCliff * blend;
      /* A = braced (ends + one mid grade-break); B = tangent otherwise */
      var braced = (i === 0 || i === N - 1 || i === Math.floor(N * 0.45));
      /* taller frames mid-slope for ground clearance on the diagonal */
      var h = braced
        ? (i === N - 1 ? 19.0 : 17.5)
        : (13.5 + u * 4.5);
      /* slope rake: pitch the frame with the local grade of the climb */
      var slant = 0;
      if (i > 0 && i < N - 1) slant = -0.18 - u * 0.12;
      else if (i === 0) slant = -0.28;
      else slant = -0.06;
      var g = P.hFrame(h, year < 1930 ? 0 : 1, braced, slant);
      var w = this.posAtMetres(sM, lat, {});
      /* Bottom sits down toward the river; top sits on the high bank. */
      var drop = (1 - u) * -32;
      var ground = w.y + t.propBase(sM / t.step, lat) + drop;
      g.position.set(w.x, ground, w.z);
      /* Face the corridor: along the climb (road heading), not square to it. */
      g.rotation.y = w.head;
      /* mild bank with the hillside so double posts read upright to the slope */
      g.rotation.z = cliffSide * (0.04 + u * 0.10);
      this._phGroup.add(g);
      var armY = braced ? h * 0.70 : h * 0.62;
      ties.push({
        x: g.position.x, y: g.position.y + armY, z: g.position.z,
        s: sM, lat: lat, h: h, braced: braced
      });
      frames.push({ s: sM, lat: lat, braced: braced });
    }

    /* Conductors — three phases. Sag hangs lower on the downhill (plant) end
     * of each slant span, which is what a real catenary does on a climb. */
    var wire = new T.MeshBasicMaterial({ color: 0x3a3a38 });
    for (i = 0; i < ties.length - 1; i++) {
      var a = ties[i], b = ties[i + 1];
      var spanLen = Math.sqrt(
        (b.x - a.x) * (b.x - a.x) +
        (b.y - a.y) * (b.y - a.y) +
        (b.z - a.z) * (b.z - a.z)) || 1;
      var baseSag = Math.min(3.2, spanLen * 0.028);
      for (var ph = -1; ph <= 1; ph++) {
        var off = ph * 2.55;
        var SEG = 6, prev = null;
        for (var q = 0; q <= SEG; q++) {
          var v = q / SEG;
          /* asymmetric sag: more weight on the lower (plant) half of the span */
          var sag = -baseSag * Math.sin(Math.PI * v) * (1.15 - 0.35 * v);
          var px = a.x + (b.x - a.x) * v;
          var py = a.y + (b.y - a.y) * v + sag;
          var pz = a.z + (b.z - a.z) * v + off;
          if (prev) {
            var dx = px - prev.x, dy = py - prev.y, dz = pz - prev.z;
            var L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.01;
            var seg = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, L, 4),
                                 wire);
            seg.position.set((px + prev.x) / 2, (py + prev.y) / 2,
                             (pz + prev.z) / 2);
            seg.quaternion.setFromUnitVectors(
              new T.Vector3(0, 1, 0),
              new T.Vector3(dx / L, dy / L, dz / L));
            this._phGroup.add(seg);
          }
          prev = { x: px, y: py, z: pz };
        }
      }
    }

    /* Stash corridor endpoints so A-6 practice runs can aim along the line
     * (no ordnance — the path is the visual). */
    var bot = ties[0], top = ties[ties.length - 1];
    this._phCorridor = {
      sBot: sBot, sTop: sTop,
      bot: { x: bot.x, y: bot.y, z: bot.z },
      top: { x: top.x, y: top.y, z: top.z },
      mid: {
        x: (bot.x + top.x) * 0.5,
        y: (bot.y + top.y) * 0.5,
        z: (bot.z + top.z) * 0.5
      }
    };
  };

  /* ==========================================================================
   * SIDE ROADS THAT ARE ACTUALLY ROADS
   * ==========================================================================
   *
   * Douglas: "their actual road models leading off as true intersections on the
   * roads visually ALSO, please!" and "that means making their camber and
   * direction as they leave the main road should align with their real-world
   * behavior, without omission."
   *
   * Until now a cross road was A NAME ON A POST WITH NO ROAD UNDER IT. A
   * hundred and twenty-one of them on SR-542 alone, every one a sign standing
   * beside an empty verge. It was probably the largest single believability gap
   * left in the game, and the data to fix it was already on disk.
   *
   * DIRECTION, which he asked for specifically. The departure bearing is in the
   * OSM geometry and the builder was throwing it away; `brg` now carries the
   * SIGNED ANGLE between the side road and our centreline at the junction. A
   * road that leaves at sixty degrees is drawn leaving at sixty degrees. 116 of
   * the 121 have a real measured bearing; the handful without are drawn square
   * and are the ones whose geometry was too short to take a direction from.
   *
   * A THROUGH ROAD LEAVES IN BOTH DIRECTIONS and which end OSM lists first is
   * arbitrary, so half of them initially came out pointing across the highway
   * at the side they are not on. The builder now takes the branch that agrees
   * with `side`.
   *
   * CAMBER, which he also asked for. A road leaving a highway is not a flat
   * ribbon: it climbs or drops away from the crown, and it banks into its own
   * curve. Both come from the corridor the game already has -- groundAt() knows
   * what the land does out there, so the spur simply follows it rather than
   * being drawn level and floating.
   *
   * CLASS DECIDES EVERYTHING ELSE. A `secondary` county road is paved, wide,
   * and gets a centre line and a stop bar. An `unclassified` mountain spur is
   * gravel, narrow, and gets neither. Drawing them all the same would replace
   * one wrong answer with another.
   *
   * COST: this is the abstraction rule again. Full geometry only for the
   * junctions genuinely near the player, a receding ribbon beyond, and nothing
   * at all past the window -- exactly as the forest is handled.
   */
  var SIDEROAD = {
    /*             width  paved  centreline  stopbar  through? */
    motorway:     { w: 11.0, paved: 1, cl: 1, bar: 0, thru: 0 },
    trunk:        { w: 9.2,  paved: 1, cl: 1, bar: 0, thru: 1 },
    primary:      { w: 8.4,  paved: 1, cl: 1, bar: 1, thru: 1 },
    secondary:    { w: 7.4,  paved: 1, cl: 1, bar: 1, thru: 1 },
    tertiary:     { w: 6.6,  paved: 1, cl: 0, bar: 1, thru: 1 },
    residential:  { w: 5.8,  paved: 1, cl: 0, bar: 1, thru: 1 },
    unclassified: { w: 5.0,  paved: 0, cl: 0, bar: 0, thru: 0 },
    service:      { w: 4.0,  paved: 0, cl: 0, bar: 0, thru: 0 },
    rest_area:    { w: 6.0,  paved: 1, cl: 0, bar: 0, thru: 0 }
  };
  function sideRoadSpec(kind) {
    if (!kind) return SIDEROAD.residential;
    /* the _link classes are ramps and behave like their parent */
    var k = String(kind).replace('_link', '');
    return SIDEROAD[k] || SIDEROAD.residential;
  }

  /* Deterministic 0..1 from a name+station so missing bearings do not all
   * leave the highway at a perfect right angle. */
  function srHash01(s, name) {
    var h = (Math.round(s) * 2654435761) >>> 0;
    var str = String(name || '');
    for (var i = 0; i < str.length; i++) {
      h = (Math.imul(h ^ str.charCodeAt(i), 1597334677)) >>> 0;
    }
    return (h >>> 8) / 16777216;
  }

  /** Departure bearing for a crossroad arm. Measured brg when present;
   * otherwise a perpendicular with a small name-seeded skew so a row of
   * county roads does not read as a CAD drawing. */
  function sideRoadBrg(C, side) {
    if (C.brg !== undefined && C.brg !== 0 && isFinite(C.brg)) return C.brg;
    var base = side * Math.PI / 2;
    var skew = (srHash01(C.s, C.name) - 0.5) * 0.55;   /* ±~15° */
    return base + skew;
  }

  /**
   * Build one spur arm into `group`. Length is deliberately past typical
   * visual range for roadside detail (~280–320 m) so the road appears to
   * continue into the world rather than ending at a signpost.
   *
   * Douglas (v5.x): "convincing pretend-intersections where those minor roads
   * appear to go off in the required directions slightly beyond visual range
   * for the player driving the ambulance as they pass these."
   */
  function buildSpurArm(self, t, group, mats, C, side, brg, spec) {
    var mat = spec.paved ? mats.asphalt : mats.gravel;
    /* Past fog-near / roadside-detail range. 90 m was a driveway; 300 m is a
     * road that still has a vanishing point when you look down it at speed. */
    var LEN = spec.thru ? 320 : 260;
    var SEG = 18;
    var rails = [];
    var r2, fr, dr, wr, cr2, sr2, aS, lS, e3, px2, py2, gg, ww, pair;
    for (r2 = 0; r2 <= SEG; r2++) {
      fr = r2 / SEG;
      dr = fr * LEN;
      /* mouth flaring: ~15 m of apron, then full side-road width; slight
       * taper at the far end so the ribbon dies into the terrain/fog */
      var mouth = Math.max(0, 1 - dr / 16);
      var tip = Math.max(0, (dr - LEN * 0.72) / (LEN * 0.28));
      wr = spec.w * (1 + 1.35 * mouth) * (1 - 0.22 * tip);
      cr2 = Math.cos(brg); sr2 = Math.sin(brg);
      /* advance mostly in the lateral (side-road) direction; the along
       * component is brg's cos relative to the highway frame used below */
      aS = t.CLEAR_M + 0.6 + dr * cr2;
      lS = side * (t.CLEAR_M + 0.6) + dr * sr2;
      pair = [];
      for (e3 = -1; e3 <= 1; e3 += 2) {
        px2 = aS - e3 * sr2 * wr / 2;
        py2 = lS + e3 * cr2 * wr / 2;
        gg = t.groundAt((C.s + px2) / t.step, py2);
        ww = self.posAtMetres(C.s + px2, py2, {});
        pair.push({ x: ww.x, y: ww.y + gg + 0.06, z: ww.z });
      }
      rails.push(pair);
    }
    var tri = [];
    for (var k2 = 0; k2 < rails.length - 1; k2++) {
      var a0 = rails[k2][0], b0 = rails[k2][1];
      var a1 = rails[k2 + 1][0], b1 = rails[k2 + 1][1];
      tri.push(a0.x, a0.y, a0.z, a1.x, a1.y, a1.z, b1.x, b1.y, b1.z);
      tri.push(a0.x, a0.y, a0.z, b1.x, b1.y, b1.z, b0.x, b0.y, b0.z);
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position',
      new T.BufferAttribute(new Float32Array(tri), 3));
    geo.computeVertexNormals();
    var mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false;
    group.add(mesh);

    /* dashed centre line on paved through-roads — free and very legible */
    if (spec.cl && spec.paved) {
      var clTri = [];
      for (r2 = 1; r2 < SEG; r2 += 2) {
        var p0 = rails[r2][0], p1 = rails[r2][1];
        var q0 = rails[Math.min(r2 + 1, SEG)][0], q1 = rails[Math.min(r2 + 1, SEG)][1];
        var m0x = (p0.x + p1.x) * 0.5, m0y = (p0.y + p1.y) * 0.5 + 0.03, m0z = (p0.z + p1.z) * 0.5;
        var m1x = (q0.x + q1.x) * 0.5, m1y = (q0.y + q1.y) * 0.5 + 0.03, m1z = (q0.z + q1.z) * 0.5;
        /* thin strip as two triangles */
        var dx = m1x - m0x, dz = m1z - m0z, len = Math.sqrt(dx * dx + dz * dz) || 1;
        var nx = -dz / len * 0.08, nz = dx / len * 0.08;
        clTri.push(m0x - nx, m0y, m0z - nz, m1x - nx, m1y, m1z - nz, m1x + nx, m1y, m1z + nz);
        clTri.push(m0x - nx, m0y, m0z - nz, m1x + nx, m1y, m1z + nz, m0x + nx, m0y, m0z + nz);
      }
      if (clTri.length) {
        var cgeo = new T.BufferGeometry();
        cgeo.setAttribute('position',
          new T.BufferAttribute(new Float32Array(clTri), 3));
        cgeo.computeVertexNormals();
        var cm = new T.Mesh(cgeo, mats.paint);
        cm.frustumCulled = false;
        group.add(cm);
      }
    }

    /* stop bar on the side road, facing the highway */
    if (spec.bar) {
      var bd = 11;
      var cb = Math.cos(brg), sb = Math.sin(brg);
      var bA = t.CLEAR_M + 0.6 + bd * cb;
      var bL = side * (t.CLEAR_M + 0.6) + bd * sb;
      var bp = [];
      for (var e4 = -1; e4 <= 1; e4 += 2) {
        for (var f4 = 0; f4 < 2; f4++) {
          var bx2 = bA - e4 * sb * spec.w * 0.42 + (f4 ? cb : 0) * 0.5;
          var by2 = bL + e4 * cb * spec.w * 0.42 + (f4 ? sb : 0) * 0.5;
          var bg2 = t.groundAt((C.s + bx2) / t.step, by2);
          var bw2 = self.posAtMetres(C.s + bx2, by2, {});
          bp.push({ x: bw2.x, y: bw2.y + bg2 + 0.08, z: bw2.z });
        }
      }
      if (bp.length === 4) {
        var bt = [];
        bt.push(bp[0].x, bp[0].y, bp[0].z, bp[1].x, bp[1].y, bp[1].z,
                bp[3].x, bp[3].y, bp[3].z);
        bt.push(bp[0].x, bp[0].y, bp[0].z, bp[3].x, bp[3].y, bp[3].z,
                bp[2].x, bp[2].y, bp[2].z);
        var bgeo = new T.BufferGeometry();
        bgeo.setAttribute('position',
          new T.BufferAttribute(new Float32Array(bt), 3));
        bgeo.computeVertexNormals();
        var bm = new T.Mesh(bgeo, mats.paint);
        bm.frustumCulled = false;
        group.add(bm);
      }

      /* R1-1 STOP — built in signs.js since early, never planted. Highway has
       * priority; the minor leg that owns the stop bar also owns the octagon
       * on the right-hand approach (US default). Face aims back up the spur
       * so traffic leaving the side road reads STOP before the highway. */
      if (global.AidSigns && global.AidSigns.stopSign) {
        var sd = 13.5;
        var sA = t.CLEAR_M + 0.6 + sd * cb;
        /* right-hand post when looking toward the highway along -brg */
        var sL = side * (t.CLEAR_M + 0.6) + sd * sb
               + (side >= 0 ? 1 : -1) * (spec.w * 0.55 + 1.1);
        var sg2 = t.groundAt((C.s + sA) / t.step, sL);
        var sw2 = self.posAtMetres(C.s + sA, sL, {});
        var sgrp = global.AidSigns.onPost(
          global.AidSigns.stopSign(), 0.78, 0.78, 2.15);
        sgrp.position.set(sw2.x, sw2.y + sg2, sw2.z);
        /* face toward oncoming side-road traffic (look back along spur) */
        sgrp.rotation.y = sw2.head + brg + Math.PI;
        group.add(sgrp);
      }
    }
  }

  Renderer.prototype.rebuildSideRoads = function (state) {
    var t = this.track;
    if (!t || !global.AidFurniture) return;
    var FD = global.AidFurniture.data;
    if (!FD || !FD.crossroads) return;
    if (!this._srGroup) {
      this._srGroup = new T.Group();
      this.scene.add(this._srGroup);
      this._srMat = {
        asphalt: new T.MeshLambertMaterial({ color: 0x3c3a38 }),
        gravel: new T.MeshLambertMaterial({ color: 0x6d6558 }),
        paint: new T.MeshBasicMaterial({ color: 0xe8e4d6 })
      };
      if (global.AidTex) {
        var ax = global.AidTex.asphalt(0x3c3a38);
        if (ax) { ax.repeat.set(1, 6); this._srMat.asphalt.map = ax; }
      }
      this._srPool = [];
    }
    var here = state.distance || 0;
    /* wide enough that a dense grid of county roads still has spurs for every
     * crossing you can see, including the ones you are looking sideways at */
    var s0 = here - 420, s1 = here + 1100;
    var used = 0, i;
    var CAP = 48;   /* was 16 — Canadian arterials and I-5 frontage need more */

    for (i = 0; i < FD.crossroads.length; i++) {
      var C = FD.crossroads[i];
      if (C.s < s0 || C.s > s1) continue;
      var spec = sideRoadSpec(C.kind);
      var side = C.side || 1;
      var brg = sideRoadBrg(C, side);

      /* ---- primary arm (the named side) -------------------------------- */
      var node = this._srPool[used];
      if (!node) {
        node = { group: new T.Group(), meshes: [] };
        this._srGroup.add(node.group);
        this._srPool[used] = node;
      }
      var key = C.s + '|' + C.kind + '|' + side + '|' + (C.brg || 0).toFixed(2)
              + '|L';
      if (node.key !== key) {
        node.key = key;
        while (node.group.children.length) {
          node.group.remove(node.group.children[0]);
        }
        buildSpurArm(this, t, node.group, this._srMat, C, side, brg, spec);
      }
      node.group.visible = true;
      used++;
      if (used >= CAP) break;

      /* ---- THROUGH-ROAD OPPOSITE ARM -----------------------------------
       *
       * A county road that crosses an SR leaves in BOTH directions. The
       * furniture file only stores one blade side, so without this the far
       * arm was empty and the junction read as a T even when it is a +.
       * Opposite side, bearing flipped 180° along the same line. */
      if (spec.thru && used < CAP) {
        var side2 = -side;
        var brg2 = brg > 0 ? brg - Math.PI : brg + Math.PI;
        var node2 = this._srPool[used];
        if (!node2) {
          node2 = { group: new T.Group(), meshes: [] };
          this._srGroup.add(node2.group);
          this._srPool[used] = node2;
        }
        var key2 = C.s + '|' + C.kind + '|' + side2 + '|' + brg2.toFixed(2) + '|R';
        if (node2.key !== key2) {
          node2.key = key2;
          while (node2.group.children.length) {
            node2.group.remove(node2.group.children[0]);
          }
          /* opposite arm: same class, no second stop bar (the one on the
           * named side is enough; doubling them looks like a speed hump) */
          var spec2 = {
            w: spec.w, paved: spec.paved, cl: spec.cl, bar: 0, thru: 1
          };
          buildSpurArm(this, t, node2.group, this._srMat, C, side2, brg2, spec2);
        }
        node2.group.visible = true;
        used++;
      }
      if (used >= CAP) break;
    }
    /* ---- AND THE FOREST SERVICE ROADS --------------------------------
     *
     * Same spur geometry, different vocabulary. An FS road is gravel, narrow,
     * has no stop bar and no street blade -- what it has is a GATE or a cattle
     * guard at the highway and a small brown marker with its number. Above
     * Glacier this is the entire side-road network, which is why leaving them
     * out made the upper mountain feel emptier than it is. */
    var FS = FD.fsroads || [];
    for (i = 0; i < FS.length && used < CAP + 12; i++) {
      var F = FS[i];
      if (F.s < s0 || F.s > s1) continue;
      var fside = F.side || 1;
      var fbrg = (F.brg !== undefined && F.brg !== 0)
        ? F.brg
        : (fside * Math.PI / 2 + (srHash01(F.s, F.num) - 0.5) * 0.4);
      var fnode = this._srPool[used];
      if (!fnode) {
        fnode = { group: new T.Group(), meshes: [] };
        this._srGroup.add(fnode.group);
        this._srPool[used] = fnode;
      }
      var fkey = 'FS' + F.s + '|' + F.num + '|L260';
      if (fnode.key !== fkey) {
        fnode.key = fkey;
        while (fnode.group.children.length) {
          fnode.group.remove(fnode.group.children[0]);
        }
        /* FS spurs also past visual range — the forest road keeps going */
        var fw = 4.4, FLEN = 260, FSEG = 14;
        var frails = [];
        for (var fr2 = 0; fr2 <= FSEG; fr2++) {
          var fd2 = (fr2 / FSEG) * FLEN;
          var fwid = fw * (1 + 1.1 * Math.max(0, 1 - fd2 / 12));
          var fc = Math.cos(fbrg), fs2 = Math.sin(fbrg);
          var fA = t.CLEAR_M + 1.0 + fd2 * fc;
          var fL = fside * (t.CLEAR_M + 1.0) + fd2 * fs2;
          var fpair = [];
          for (var fe = -1; fe <= 1; fe += 2) {
            var fx2 = fA - fe * fs2 * fwid / 2;
            var fy2 = fL + fe * fc * fwid / 2;
            var fg2 = t.groundAt((F.s + fx2) / t.step, fy2);
            var fww = this.posAtMetres(F.s + fx2, fy2, {});
            fpair.push({ x: fww.x, y: fww.y + fg2 + 0.05, z: fww.z });
          }
          frails.push(fpair);
        }
        var ftri = [];
        for (var fk = 0; fk < frails.length - 1; fk++) {
          var fa0 = frails[fk][0], fb0 = frails[fk][1];
          var fa1 = frails[fk + 1][0], fb1 = frails[fk + 1][1];
          ftri.push(fa0.x, fa0.y, fa0.z, fa1.x, fa1.y, fa1.z, fb1.x, fb1.y, fb1.z);
          ftri.push(fa0.x, fa0.y, fa0.z, fb1.x, fb1.y, fb1.z, fb0.x, fb0.y, fb0.z);
        }
        var fgeo = new T.BufferGeometry();
        fgeo.setAttribute('position',
          new T.BufferAttribute(new Float32Array(ftri), 3));
        fgeo.computeVertexNormals();
        var fmesh = new T.Mesh(fgeo, this._srMat.gravel);
        fmesh.frustumCulled = false;
        fnode.group.add(fmesh);

        /* THE GATE. A swing gate on one post, left open -- which is how they
         * mostly stand outside of fire season and closure. */
        if (F.gate) {
          var gd = 16;
          var gc = Math.cos(fbrg), gs = Math.sin(fbrg);
          var gA = t.CLEAR_M + 1.0 + gd * gc;
          var gL = fside * (t.CLEAR_M + 1.0) + gd * gs;
          var gg3 = t.groundAt((F.s + gA) / t.step, gL);
          var gw3 = this.posAtMetres(F.s + gA, gL, {});
          var gmat = new T.MeshLambertMaterial({ color: 0xc9a227 });
          var post = new T.Mesh(new T.BoxGeometry(0.14, 1.4, 0.14), gmat);
          post.position.set(gw3.x, gw3.y + gg3 + 0.7, gw3.z);
          fnode.group.add(post);
          /* the arm, swung back parallel to the road */
          var arm = new T.Mesh(new T.BoxGeometry(0.10, 0.10, 3.6), gmat);
          arm.position.set(gw3.x, gw3.y + gg3 + 1.0, gw3.z);
          arm.rotation.y = fbrg;
          fnode.group.add(arm);
        }

        /* the brown marker, at the mouth on the near side */
        if (global.AidSigns && global.AidSigns.fsMarker) {
          var mtex = global.AidSigns.fsMarker(F.num);
          if (mtex) {
            var mA = t.CLEAR_M + 2.5;
            var mL = fside * (t.CLEAR_M + 4.5);
            var mg = t.groundAt((F.s + mA) / t.step, mL);
            var mw = this.posAtMetres(F.s + mA, mL, {});
            var mgrp = global.AidSigns.onPost(mtex, 0.52, 1.04, 1.75);
            mgrp.position.set(mw.x, mw.y + mg, mw.z);
            mgrp.rotation.y = mw.head;
            fnode.group.add(mgrp);
          }
        }
      }
      fnode.group.visible = true;
      used++;
    }

    for (i = used; i < this._srPool.length; i++) {
      if (this._srPool[i]) this._srPool[i].group.visible = false;
    }
  };

  /* ---- WHAT IS OVERHEAD --------------------------------------------------
   *
   * See aircraft.js for the types, the altitudes and why the frequencies are
   * what they are. This is the flying part.
   *
   * ORPHAN FIX (v6.26): the catalogue and rebuildAircraft existed, but almost
   * nothing was ever visible —
   *   1) camera.far was 6000 m while high jets spawned at R=9000 → culled
   *   2) altitude was absolute ASL, so GA/ultralights spawned UNDER the road
   *      on Mount Baker (roadZ ~1500 m, ultralight alt 260 m)
   * Both fixed: spawn inside the far plane, height relative to the camera so
   * the sky is always ABOVE the rig. Seed the sky on first clear frame so the
   * player is not waiting minutes for Poisson to fire.
   */
  /* ---- THE BIRD CONTINUES (v6.66) ----------------------------------
   *
   * After an AIR hand-off the score panel overlays a live 3D scene, and
   * the helicopter the player just met should be IN it: lifting out of
   * the L.Z., nose down, accelerating along the corridor toward the
   * hospital that the ticket named. Era-correct airframe (AidChoppers),
   * rotor animating, nav lights by night. Purely visual -- no sim, no
   * kernel, camera untouched. Gone past 4 km, or the moment the phase
   * leaves the score screens.
   */
  Renderer.prototype.rebuildHeliOff = function (state, dt) {
    var off = state.heliOff;
    var onScore = state.phase === 'ARRIVED' || state.phase === 'GAMEOVER' ||
                  state.phase === 'HISCORE' || state.phase === 'ENTRY';
    if (!off || !onScore || !global.AidChoppers || !this.posAtMetres) {
      if (this._heliOff) {
        if (this._heliOff.mesh && this._heliOff.mesh.parent) {
          this._heliOff.mesh.parent.remove(this._heliOff.mesh);
        }
        this._heliOff = null;
      }
      return;
    }
    if (!this._heliOff || this._heliOff.src !== off) {
      if (this._heliOff && this._heliOff.mesh &&
          this._heliOff.mesh.parent) {
        this._heliOff.mesh.parent.remove(this._heliOff.mesh);
      }
      var af = global.AidChoppers.forYear
        ? global.AidChoppers.forYear(off.year, !!off.canadian) : 3;
      var m = global.AidChoppers.build(T, af);
      this.scene.add(m);
      this._heliOff = {
        src: off, mesh: m, s: off.fromM, alt: 3, v: 6, t: 0,
        dir: off.dir >= 0 ? 1 : -1
      };
    }
    var H = this._heliOff;
    H.t += dt;
    /* climb-out profile: up hard first, then nose over and RUN */
    H.v = Math.min(65, 6 + H.t * 9);
    H.alt = Math.min(120, 3 + H.t * (H.t < 3 ? 9 : 14));
    H.s += H.v * dt * H.dir;
    var p = this.posAtMetres(H.s, 0, {});
    if (p) {
      H.mesh.position.set(p.x, p.y + H.alt, p.z);
      /* face down-corridor: heading from two samples */
      var p2 = this.posAtMetres(H.s + 30 * H.dir, 0, {});
      if (p2) {
        H.mesh.rotation.y = Math.atan2(p.x - p2.x, p.z - p2.z) + Math.PI;
      }
      H.mesh.rotation.x = -0.14 * Math.min(1, H.t / 3);   /* nose down */
    }
    if (global.AidChoppers.animate) {
      global.AidChoppers.animate(H.mesh, Math.min(0.05, dt || 0.016), 0.8);
    }
    /* nav lights by night, same convention as the ambient traffic */
    var nightA = 0;
    if (this.lightLevel !== undefined) {
      nightA = Math.max(0, Math.min(1, (0.42 - this.lightLevel) / 0.42));
    }
    var tt = H.t;
    H.mesh.traverse(function (ch) {
      if (ch.userData && ch.userData.nav && ch.material) {
        ch.material.opacity = nightA *
          (ch.userData.nav === 'strobe'
            ? (Math.sin(tt * 7.5) > 0.82 ? 1 : 0.08) : 0.9);
        ch.visible = nightA > 0.04;
      }
    });
    /* rotor wash fades with range; the sky bed carries the sound */
    if (global.AidSfx && global.AidSfx.setOverhead) {
      var range = Math.abs(H.s - (state.distance || H.s)) + H.alt;
      global.AidSfx.setOverhead('helo', Math.max(0, 1 - range / 1600));
    }
    if (Math.abs(H.s - (state.distance || 0)) > 4000) {
      if (H.mesh.parent) H.mesh.parent.remove(H.mesh);
      this._heliOff = null;
    }
  };

  Renderer.prototype.rebuildAircraft = function (state, dt) {
    var A = global.AidAircraft;
    if (!A || !this.camera) return;
    if (!this._acGroup) {
      this._acGroup = new T.Group();
      this.scene.add(this._acGroup);
      this._acLive = [];
      this._acTpl = {};
      this._acT = 0;
      this._acSeeded = false;
    }
    var era = this.era || {};
    var year = era.year || 1990;
    var month = state.month || this.month || 7;
    var wx = this.wx || {};
    /* CLOUD AND FOG HIDE THEM */
    var vis = 1 - Math.min(1, ((wx.fog || 0) * 1.4 + (wx.intensity || 0) * 0.9));
    var cam = this.camera.position;
    var far = this.camera.far || 6000;
    /* keep the sky inside the frustum with a little margin */
    var farUse = Math.max(2500, far * 0.88);
    var i;

    /* ---- height ABOVE the camera, not absolute ASL --------------------
     * Y.alt is still the "honest" cruise altitude used for speed/size
     * scaling, but world Y must sit above the road. Map design alts to a
     * visual band above the rig so mountain and flats both work. */
    function skyY(typeAlt) {
      var above;
      if (typeAlt >= 8000) above = 2800 + Math.random() * 900;      /* cruise jet */
      else if (typeAlt >= 4000) above = 1600 + Math.random() * 500; /* mid */
      else if (typeAlt >= 2000) above = 900 + Math.random() * 400;  /* approach */
      else if (typeAlt >= 800) above = 350 + Math.random() * 250;   /* GA / turboprop */
      else if (typeAlt >= 400) above = 180 + Math.random() * 120;   /* helo / float */
      else above = 60 + Math.random() * 80;                         /* ultralight / ag */
      return cam.y + above;
    }

    function spawnRange(typeAlt) {
      /* always inside far plane so WebGL does not cull them */
      if (typeAlt >= 8000) return Math.min(farUse * 0.95, 5200);
      if (typeAlt >= 2000) return Math.min(farUse * 0.85, 3800);
      return Math.min(farUse * 0.70, 2200);
    }

    /* Powerhouse Hill 55 kV corridor (plant → MP 40.0 cliff). A-6 practice
     * runs aim along this line — no ordnance; the corridor draws the path. */
    function plantTarget() {
      var tr = this.track;
      if (!tr || tr.id !== 'baker_stjoe' || !this.posAtMetres) return null;
      /* Prefer live corridor endpoints from rebuildPowerhouse when present */
      if (this._phCorridor && this._phCorridor.top) {
        var C = this._phCorridor;
        return {
          s: C.sTop,
          x: C.top.x, y: C.top.y, z: C.top.z,
          bot: C.bot, mid: C.mid, sBot: C.sBot, sTop: C.sTop,
          corridor: 1
        };
      }
      var plantS = null, plantSide = 1;
      var FD = global.AidFurniture && global.AidFurniture.data;
      if (FD && FD.places) {
        for (var pi = 0; pi < FD.places.length; pi++) {
          if (FD.places[pi].archetype === 'powerhouse') {
            plantS = FD.places[pi].s;
            plantSide = FD.places[pi].side || 1;
            break;
          }
        }
      }
      if (plantS == null && tr.metresAtMilepost) {
        plantS = tr.metresAtMilepost(41.0);
      }
      if (plantS == null || !isFinite(plantS)) return null;
      var sTop = tr.metresAtMilepost ? tr.metresAtMilepost(40.0) : plantS + 1609;
      /* Fallback aim: cliff top at MP 40 westbound-right */
      var pp = this.posAtMetres(sTop, -1 * 90, {});
      var pb = this.posAtMetres(plantS, plantSide * 70, {});
      return {
        s: sTop, x: pp.x, y: pp.y + 40, z: pp.z,
        bot: { x: pb.x, y: pb.y, z: pb.z },
        sBot: plantS, sTop: sTop, corridor: 0
      };
    }

    function spawnOne(Y, force) {
      if (!force) {
        if (year < Y.from || year > Y.to) return false;
        if (Y.months && Y.months.indexOf(month) < 0) return false;
        if (Y.calm) {
          var L2 = this.lightLevel === undefined ? 1 : this.lightLevel;
          if (L2 < 0.10 || L2 > 0.72) return false;
          if ((wx.wind || 0) > 0.35) return false;
        }
        if (Y.lowland && this.track && this.track.roadZ) {
          var zi = Math.max(0, Math.min(this.track.n - 1,
            Math.round((state.distance || 0) / this.track.step)));
          if (this.track.roadZ[zi] > 180) return false;
        }
        /* Attack runs: inland set piece on baker near the powerhouse. */
        if (Y.attack_run) {
          var tidA = (this.track && this.track.id) || '';
          if (tidA !== 'baker_stjoe') return false;
          var ptGate = plantTarget.call(this);
          if (!ptGate) return false;
          if (Math.abs(ptGate.s - (state.distance || 0)) > 7000) return false;
          var nAtk = 0;
          for (var ai = 0; ai < this._acLive.length; ai++) {
            if (this._acLive[ai].attack) nAtk++;
          }
          if (nAtk >= 3) return false;
        } else if (Y.sar || Y.mountain) {
          /* Lost-hiker SAR: Cascades + BC mountain / border corridors */
          var tidM = (this.track && this.track.id) || '';
          if (!/baker_stjoe|hannegan|church_mtn|southpass|silverlake|nooksack|skagit_sr20|kendall|sumas|lynden_vgh|fraser_vgh|peacearch|everson|guide_sr539/.test(tidM)) {
            return false;
          }
          var nSar = 0;
          for (var si = 0; si < this._acLive.length; si++) {
            if (this._acLive[si].sar) nSar++;
          }
          if (nSar >= 2) return false;
        } else if (Y.mil_helo) {
          /* Military helos: coast + inland corridors (not jet-only coastal) */
          var tidH = (this.track && this.track.id) || '';
          if (!/skagit_sr20|chuckanut|peacearch|point_roberts|harborview|i5_north|fraser|lynden_vgh|baker_stjoe|nooksack|sumas|kendall|guide_sr539|hannegan/.test(tidH)) {
            return false;
          }
        } else if (Y.coastal || Y.military) {
          var tid = (this.track && this.track.id) || '';
          if (!/skagit_sr20|chuckanut_sr11|peacearch|point_roberts|harborview|i5_north|fraser|lynden_vgh/.test(tid)) {
            return false;
          }
        }
      } else {
        /* seed path: still respect era years */
        if (year < Y.from || year > Y.to) return false;
        if (Y.attack_run) {
          var tidS = (this.track && this.track.id) || '';
          if (tidS !== 'baker_stjoe') return false;
        }
      }
      if (!this._acTpl[Y.id]) {
        this._acTpl[Y.id] = A.build(Y.form, Y.span);
        this._acTpl[Y.id].visible = false;
        this._acGroup.add(this._acTpl[Y.id]);
      }
      var mesh = this._acTpl[Y.id].clone(true);
      this._acGroup.add(mesh);

      var head = Math.random() * 6.2832;
      var spd = Y.kts * 0.5144;
      var R = spawnRange(Y.alt);
      var entry = head + Math.PI + (Math.random() - 0.5) * 1.2;
      var live = {
        x: cam.x + Math.cos(entry) * R,
        z: cam.z + Math.sin(entry) * R,
        y: skyY(Y.alt),
        vx: Math.cos(head) * spd,
        vz: Math.sin(head) * spd,
        vy: 0,
        gone: R * 1.45,
        mesh: mesh,
        id: Y.id
      };

      /* ---- PRACTICE ATTACK RUN along the Powerhouse Hill 55 kV corridor
       * NO ORDNANCE. Whidbey A-6s ran this constantly (Vietnam era / 60s–70s);
       * the attack path is the rising H-frame line itself (plant → MP 40 cliff).
       * Aim at the cliff-top frame; approach roughly along the corridor axis. */
      if (Y.attack_run) {
        var pt = plantTarget.call(this);
        if (!pt) {
          if (mesh.parent) mesh.parent.remove(mesh);
          return false;
        }
        var aimX = pt.x, aimY = pt.y + 20, aimZ = pt.z;
        var approach;
        if (pt.bot) {
          /* RUN DIRECTION CORRECTED (v7.06). Douglas: "the A-6 intruder runs
           * on the power plant follow the lines rising out, so actually from
           * NORTHWEST on the cliff above DOWNSLOPE along the path of the
           * lines to the plant, to the SOUTHEAST, then they pull up to higher
           * altitude again."
           *
           * It was flying the corridor BACKWARDS -- plant to cliff, climbing.
           * A practice run on a target follows the wire DOWN onto it: you
           * come over the high ground with the terrain falling away, track
           * the line to the plant, and pull off. Diving at a target is the
           * whole point; climbing away from one is the exit, not the run.
           *
           * So the axis is now cliff -> plant, and the aim point is the PLANT
           * rather than the cliff-top frame. `attackPull` marks the climb-out
           * after passing it. */
          var cdx = pt.bot.x - aimX, cdz = pt.bot.z - aimZ;
          approach = Math.atan2(cdz, cdx) + (Math.random() - 0.5) * 0.35;
          /* start BEHIND the cliff top, high, and run downslope at the plant */
          R = 1000 + Math.random() * 1200;
          live.x = aimX - Math.cos(approach) * R;
          live.z = aimZ - Math.sin(approach) * R;
          live.y = Math.max(cam.y + 90, aimY + 150 + Math.random() * 70);
          /* the target of the dive and the height to level at */
          live.atkTargetX = pt.bot.x;
          live.atkTargetZ = pt.bot.z;
          live.atkFloor = (pt.bot.y || aimY) + 55;
          live.attackPull = 0;
        } else {
          approach = Math.atan2(aimZ - cam.z, aimX - cam.x) +
                     (Math.random() - 0.5) * 0.8 + Math.PI;
          R = 1600 + Math.random() * 1200;
          live.x = aimX + Math.cos(approach + Math.PI) * R;
          live.z = aimZ + Math.sin(approach + Math.PI) * R;
          live.y = Math.max(cam.y + 90, aimY + 120);
        }
        live.vx = Math.cos(approach) * spd;
        live.vz = Math.sin(approach) * spd;
        live.vy = -10 - Math.random() * 12;   /* shallow dive — practice only */
        live.gone = R * 2.0;
        live.attack = 1;
        /* THE TARGET IS THE PLANT, not the cliff frame (v7.06). The dive and
         * pull-up below aim at tx/tz, so inverting the run direction without
         * moving the target would have left it starting behind the cliff and
         * then diving back at the cliff -- a half-done inversion. The run
         * ends over the plant, which is where the pull-up belongs. */
        if (live.atkTargetX != null) {
          live.tx = live.atkTargetX;
          live.ty = live.atkFloor;
          live.tz = live.atkTargetZ;
        } else {
          live.tx = aimX;
          live.ty = aimY;
          live.tz = aimZ;
        }
        live.phase = 'run';
        live.pitch = -0.10;
        head = approach;
      }

      /* ---- LOST-HIKER SAR: slow search orbit over the mountains ------------
       * Somebody else's call — not your dispatch. Grid / orbit at low speed. */
      if (Y.sar) {
        live.sar = 1;
        live.orbitR = 380 + Math.random() * 720;
        live.orbitAng = Math.random() * 6.2832;
        live.orbitRate = 0.12 + Math.random() * 0.14;   /* rad/s — slow */
        live.orbitCx = cam.x + (Math.random() - 0.5) * 900;
        live.orbitCz = cam.z + (Math.random() - 0.5) * 900;
        live.y = cam.y + 140 + Math.random() * 160;
        live.x = live.orbitCx + Math.cos(live.orbitAng) * live.orbitR;
        live.z = live.orbitCz + Math.sin(live.orbitAng) * live.orbitR;
        live.vx = 0; live.vz = 0; live.vy = 0;
        live.gone = live.orbitR * 2.8 + 1200;
        live.said = 0;
        live.hoverT = 4 + Math.random() * 8;
        head = live.orbitAng + Math.PI / 2;
      }

      mesh.position.set(live.x, live.y, live.z);
      mesh.rotation.y = -head;
      mesh.visible = true;
      /* high traffic drawn larger than life or the sky reads empty */
      var boost = Y.alt > 5000 ? 4.5 : (Y.alt > 2000 ? 2.2 : (Y.alt > 800 ? 1.4 : 1.15));
      if (Y.military) boost *= 1.15;
      if (Y.attack_run) boost *= 1.35;   /* low attack runs must read clearly */
      mesh.scale.setScalar(boost);
      /* contrail streak for high jets — thin white box behind the airframe */
      if (Y.trail) {
        var trail = new T.Mesh(
          new T.BoxGeometry(Y.span * 2.8, Y.span * 0.04, Y.span * 0.04),
          new T.MeshBasicMaterial({ color: 0xe8eef4, transparent: true,
                                    opacity: 0.55 }));
        trail.position.set(-Y.span * 1.6, 0, 0);
        mesh.add(trail);
      }
      /* Night nav / anti-collision lights (deferred catalogue note).
       * Red left / green right wingtips, white tail, white belly strobe.
       * Additive points — invisible by day, the whole sky-read at dusk/night. */
      (function attachNavLights(m, span, form) {
        function bulb(hex, r) {
          return new T.Mesh(
            new T.SphereGeometry(r, 6, 6),
            new T.MeshBasicMaterial({
              color: hex, transparent: true, opacity: 0.0,
              blending: T.AdditiveBlending, depthWrite: false
            }));
        }
        var half = span * 0.48;
        var red = bulb(0xff2040, span * 0.045);
        red.position.set(0, 0, half);
        red.userData.nav = 'red';
        m.add(red);
        var grn = bulb(0x20ff60, span * 0.045);
        grn.position.set(0, 0, -half);
        grn.userData.nav = 'green';
        m.add(grn);
        var tail = bulb(0xffffff, span * 0.04);
        tail.position.set(-span * 0.55, 0, 0);
        tail.userData.nav = 'tail';
        m.add(tail);
        var strobe = bulb(0xffffff, span * 0.055);
        strobe.position.set(0, span * 0.12, 0);
        strobe.userData.nav = 'strobe';
        m.add(strobe);
        /* helos get a second slow red beacon on the cabin */
        if (form && form.indexOf('helo') === 0) {
          var beac = bulb(0xff3030, span * 0.05);
          beac.position.set(0, span * 0.18, 0);
          beac.userData.nav = 'beacon';
          m.add(beac);
        }
      })(mesh, Y.span, Y.form);
      live.span = Y.span;
      this._acLive.push(live);
      return true;
    }

    /* retire anything that has flown out of range; drive attack / SAR */
    for (i = this._acLive.length - 1; i >= 0; i--) {
      var L = this._acLive[i];
      if (L.attack) {
        var tdx = L.tx - L.x, tdz = L.tz - L.z;
        var tdist = Math.sqrt(tdx * tdx + tdz * tdz);
        if (L.phase === 'run') {
          /* hold aim on the plant; steepen slightly on final */
          if (tdist > 40) {
            var aim = Math.atan2(tdz, tdx);
            var curSpd = Math.sqrt(L.vx * L.vx + L.vz * L.vz) || (340 * 0.5144);
            var blend = Math.min(1, dt * 1.8);
            var curH = Math.atan2(L.vz, L.vx);
            var dh = aim - curH;
            while (dh > Math.PI) dh -= 6.2832;
            while (dh < -Math.PI) dh += 6.2832;
            var nh = curH + dh * blend;
            L.vx = Math.cos(nh) * curSpd;
            L.vz = Math.sin(nh) * curSpd;
          }
          if (tdist < 1100) {
            L.vy = -18 - (1 - tdist / 1100) * 22;
            L.pitch = -0.10 - (1 - tdist / 1100) * 0.18;
          }
          /* pull up over the plant */
          if (tdist < 200) {
            L.phase = 'pullup';
            L.vy = 55 + Math.random() * 25;
            L.pitch = 0.22;
            var bank = (Math.random() < 0.5 ? 1 : -1) * (0.55 + Math.random() * 0.4);
            var spd2 = Math.sqrt(L.vx * L.vx + L.vz * L.vz) * 1.06;
            var h2 = Math.atan2(L.vz, L.vx) + bank;
            L.vx = Math.cos(h2) * spd2;
            L.vz = Math.sin(h2) * spd2;
          }
        } else if (L.phase === 'pullup') {
          L.vy += 12 * dt;
          if (L.pitch < 0.35) L.pitch += 0.25 * dt;
          /* after climb, flatten and egress */
          if (L.y > cam.y + 520) {
            L.phase = 'egress';
            L.vy = 8;
            L.pitch = 0.05;
          }
        } else {
          /* egress — climb out toward Whidbey / the flats */
          if (L.vy > 4) L.vy -= 6 * dt;
          if (L.pitch > 0) L.pitch -= 0.08 * dt;
        }
        L.x += L.vx * dt;
        L.z += L.vz * dt;
        L.y += (L.vy || 0) * dt;
        L.mesh.rotation.y = -Math.atan2(L.vz, L.vx);
        L.mesh.rotation.x = L.pitch || 0;
      } else if (L.sar) {
        /* Slow search orbit; occasional hover / leg shift like a real grid */
        L.hoverT = (L.hoverT || 0) - dt;
        if (L.hoverT > 0) {
          /* brief hover over a draw / ridge */
          L.y += Math.sin((this._acT || 0) * 3) * 0.4;
        } else {
          L.orbitAng += L.orbitRate * dt;
          L.x = L.orbitCx + Math.cos(L.orbitAng) * L.orbitR;
          L.z = L.orbitCz + Math.sin(L.orbitAng) * L.orbitR;
          L.y += Math.sin(L.orbitAng * 2.2) * 6 * dt;
          /* after a full circle, shift the search centre a little */
          if (L.orbitAng > 6.3) {
            L.orbitAng -= 6.2832;
            L.orbitCx += (Math.random() - 0.5) * 280;
            L.orbitCz += (Math.random() - 0.5) * 280;
            L.orbitR = Math.max(280, Math.min(1100,
              L.orbitR + (Math.random() - 0.5) * 120));
            L.hoverT = 3 + Math.random() * 6;
          }
        }
        L.mesh.rotation.y = -(L.orbitAng + Math.PI / 2);
        L.mesh.rotation.x = 0.04;
        /* toast once when close — same spirit as PURSUIT PASSING */
        if (!L.said) {
          var sdx = L.x - cam.x, sdz = L.z - cam.z;
          if (sdx * sdx + sdz * sdz < 700 * 700) {
            L.said = 1;
            if (global.AidGame && global.AidGame.say &&
                !(global.AidGame.state && global.AidGame.state.attract)) {
              global.AidGame.say('SAR TRAFFIC - LOST HIKER SEARCH', 2.8);
            }
          }
        }
      } else {
        L.x += L.vx * dt; L.z += L.vz * dt;
      }
      /* spin rotor discs on helos; pulse nav lights by night */
      var nightAmt = 0;
      if (this.lightLevel !== undefined) {
        nightAmt = Math.max(0, Math.min(1, (0.42 - this.lightLevel) / 0.42));
      }
      var acT = this._acT || 0;
      if (L.mesh && L.mesh.traverse) {
        L.mesh.traverse(function (ch) {
          if (!ch.userData) return;
          if (ch.userData.rotor) {
            ch.rotation.z = (ch.rotation.z || 0) +
              dt * 14 * (ch.userData.rotorSign || 1);
          }
          if (ch.userData.tailRotor) {
            ch.rotation.x = (ch.rotation.x || 0) + dt * 22;
          }
          if (ch.userData.nav && ch.material) {
            var base = nightAmt * 0.92;
            var kind = ch.userData.nav;
            var op = base;
            if (kind === 'strobe') {
              /* sharp white flash ~1.2 Hz */
              op = base * (Math.sin(acT * 7.5) > 0.82 ? 1.0 : 0.08);
            } else if (kind === 'beacon') {
              /* slower red rotating-beacon energy */
              op = base * (0.25 + 0.75 * Math.max(0, Math.sin(acT * 3.2)));
            }
            ch.material.opacity = op;
            ch.visible = nightAmt > 0.04;
          }
        });
      }
      var dx = L.x - cam.x, dz = L.z - cam.z;
      if (dx * dx + dz * dz > L.gone * L.gone) {
        if (L.mesh.parent) L.mesh.parent.remove(L.mesh);
        L.mesh.visible = false;
        this._acLive.splice(i, 1);
        continue;
      }
      L.mesh.position.set(L.x, L.y, L.z);
    }

    /* ---- THE SKY'S VOICE (v6.64) ------------------------------------
     * The nearest LOW aircraft speaks. Cruise jets are seven miles up and
     * say nothing. Voice picked from the live list every frame; closeness
     * is geometric (range vs its own audible radius), so the flyover
     * swells and fades exactly as the aircraft passes. Attract mode and
     * the player's own FLIGHT rotor both mute it (the rotor bed owns the
     * mix there). */
    if (global.AidSfx && global.AidSfx.setOverhead) {
      var bestKind = null, bestC = 0;
      var inFlight = global.AidGame && global.AidGame.state &&
                     global.AidGame.state.phase === 'FLIGHT';
      var attract = global.AidGame && global.AidGame.state &&
                    global.AidGame.state.attract;
      if (!inFlight && !attract) {
        for (i = 0; i < this._acLive.length; i++) {
          var Lv = this._acLive[i];
          var ddx = Lv.x - cam.x, ddz = Lv.z - cam.z;
          var ddy = Lv.y - cam.y;
          var range = Math.sqrt(ddx * ddx + ddz * ddz + ddy * ddy);
          var kind = null, audR = 0;
          if (/helo|sar/.test(Lv.id)) { kind = 'helo'; audR = 1400; }
          else if (/ga_|ultral|ag_|turboprop|float/.test(Lv.id)) {
            kind = 'prop'; audR = 1100;
          } else if (/a6|mil|jet_approach/.test(Lv.id)) {
            kind = 'jet'; audR = 2600;
          }
          /* jet_cruise and anything else high: silent, honestly */
          if (!kind || ddy > 1800) continue;
          var c = Math.max(0, 1 - range / audR);
          if (c > bestC) { bestC = c; bestKind = kind; }
        }
      }
      this._ovKind = bestKind; this._ovC = bestC;
      global.AidSfx.setOverhead(bestKind, bestC);
    }
    this._acT = (this._acT || 0) + dt;

    /* seed the sky once on a clear frame so the catalogue is not a dead file */
    if (!this._acSeeded && vis >= 0.35) {
      this._acSeeded = true;
      var seeds = ['jet_cruise', 'jet_approach', 'ga_single', 'turboprop'];
      var tidSeed = (this.track && this.track.id) || '';
      /* 60s/70s near Powerhouse Hill: seed an Intruder attack run */
      if (year >= 1960 && year <= 1979 && tidSeed === 'baker_stjoe') {
        var ptSeed = plantTarget.call(this);
        if (ptSeed && Math.abs(ptSeed.s - (state.distance || 0)) < 7000) {
          seeds.push('a6_intruder');
        }
      }
      /* Mountain corridors: seed a SAR bird so lost-hiker traffic is present */
      if (/baker_stjoe|hannegan|church_mtn|southpass|silverlake|nooksack|skagit_sr20|kendall|sumas|lynden_vgh|fraser_vgh/.test(tidSeed)) {
        seeds.push('helo_sar');
      }
      /* Coast / inland corridors: seed a military utility helo */
      if (/skagit_sr20|chuckanut|peacearch|harborview|i5_north|baker_stjoe|nooksack/.test(tidSeed) &&
          year >= 1958) {
        seeds.push('helo_mil_utility');
      }
      for (i = 0; i < seeds.length; i++) {
        var Sy = null;
        for (var t = 0; t < A.TYPES.length; t++) {
          if (A.TYPES[t].id === seeds[i]) { Sy = A.TYPES[t]; break; }
        }
        if (Sy) spawnOne.call(this, Sy, true);
      }
    }
    /* re-seed if the sky went empty for a while (all retired) */
    if (this._acSeeded && this._acLive.length === 0 && vis >= 0.4) {
      this._acSeeded = false;
    }

    /* ---- Poisson spawn -------------------------------------------------- */
    this._acT += dt;
    if (this._acT < 0.35) return;
    var slice = this._acT;
    this._acT = 0;
    if (vis < 0.22) return;

    var acCap = 10;
    var tid2 = (this.track && this.track.id) || '';
    if (/skagit_sr20|peacearch|point_roberts|harborview/.test(tid2)) acCap = 16;
    if (tid2 === 'baker_stjoe' && year >= 1960 && year <= 1979) acCap = 14;
    if (/baker_stjoe|hannegan|nooksack|sumas|fraser|lynden_vgh/.test(tid2)) acCap = Math.max(acCap, 13);

    for (i = 0; i < A.TYPES.length; i++) {
      var Y = A.TYPES[i];
      if (this._acLive.length >= acCap) break;
      var chance = (Y.per / 60) * slice * vis;
      if (Y.military && /skagit_sr20|peacearch|point_roberts/.test(tid2)) {
        chance *= 1.45;
      }
      if (Y.mil_helo) chance *= 1.25;
      /* Intruder practice was constant on that corridor in the Vietnam years */
      if (Y.attack_run && tid2 === 'baker_stjoe') chance *= 1.6;
      /* SAR is a regular mountain presence, not a once-a-day event */
      if (Y.sar && /baker_stjoe|hannegan|nooksack|sumas|fraser|lynden_vgh|skagit/.test(tid2)) {
        chance *= 1.4;
      }
      /* civilian baseline was so sparse it felt orphaned — gentle floor */
      if (!Y.military && !Y.sar && Y.per >= 0.10) chance *= 1.35;
      if (Math.random() > chance) continue;
      spawnOne.call(this, Y, false);
    }
  };

  Renderer.prototype.rebuildDeer = function (state) {
    if (!global.AidDeer) return;
    if (!this.deerGroup) {
      this.deerGroup = new T.Group();
      this.scene.add(this.deerGroup);
      global.AidDeer.init(T);
      this._deerTpl = {};
    }
    var g = this.deerGroup;
    var D = state.deer;
    if (!D) {
      if (g.children.length) {
        for (var c = g.children.length - 1; c >= 0; c--) g.remove(g.children[c]);
      }
      return;
    }
    while (g.children.length) g.remove(g.children[0]);

    var t = this.track;
    var dir = state.dir || 1;
    var month = (this.era && this.era.month) || this.month || 7;
    var self = this;
    function tpl(kind) {
      var key = kind + '|' + month;
      if (!self._deerTpl[key]) {
        self._deerTpl[key] = global.AidDeer.build(kind, month, 0.37);
      }
      return self._deerTpl[key];
    }

    for (var i = 0; i < D.members.length; i++) {
      var a = D.members[i];
      if (a.gone) continue;
      var sM = D.m + a.along;
      /* the lateral is in the TRAVEL frame, like the rig's -- so it takes the
       * same dir multiply everything else in this renderer takes */
      var lat = a.lat * dir;
      var w = self.posAtMetres(sM, lat, {});
      var o = tpl(a.kind).clone();
      var lift = (a.bounce || 0) * 0.34 * a.size;
      o.position.set(w.x, w.y + t.propBase(sM / t.step, lat) + lift, w.z);
      /* facing the way it is walking, which is across the road */
      o.rotation.y = w.head + (a.side > 0 ? -Math.PI / 2 : Math.PI / 2);
      /* nose down a little at the bottom of each bound */
      o.rotation.x = -(a.bounce || 0) * 0.18;
      g.add(o);
    }
  };

  /* ---- THE INTERCHANGE ------------------------------------------------------
   *
   * Built only while a turnaround is armed or running, and torn down after.
   *
   * Douglas: "you'll have to give the simulated impression that that road that
   * goes over the freeway continues off into the distance even if the player's
   * sole reason for seeing it is just to get back on the freeway on the other
   * ramp."
   *
   * That is the whole specification and it is a good one. An overpass that
   * stops thirty metres past the shoulder is a stage prop and reads as one
   * immediately. So the crossroad is built as a genuine road: nine hundred
   * metres each way, with its own centreline, gravel verges, a guardrail over
   * the freeway and a file of utility poles marching away on one side. It ends
   * in the fog rather than in mid-air, which at this draw distance is
   * indistinguishable from ending in Ferndale.
   *
   * Everything is merged into the bridge accumulator's Beams, so the whole
   * interchange -- ramps, deck, crossroad, rails, poles -- is four draw calls.
   */
  var XROAD_REACH = 900;        // how far the crossroad runs, each way
  var XROAD_HALF = 5.4;         // a two-lane county road

  Renderer.prototype.rebuildInterchange = function (state) {
    var TU = state && state.turn;
    if (!this.xroadGroup) {
      this.xroadGroup = new T.Group();
      this.scene.add(this.xroadGroup);
    }
    var g = this.xroadGroup;
    /* nothing to build, and nothing left over */
    if (!TU || !global.AidBridges) {
      if (g.children.length) {
        for (var c = g.children.length - 1; c >= 0; c--) {
          var kid = g.children[c];
          g.remove(kid);
          if (kid.geometry) kid.geometry.dispose();
        }
        this._xroadAt = null;
      }
      return;
    }
    /* rebuilt only when the interchange itself changes, not per frame */
    if (this._xroadAt === TU.atM) return;
    this._xroadAt = TU.atM;
    for (var r = g.children.length - 1; r >= 0; r--) {
      var k2 = g.children[r];
      g.remove(k2);
      if (k2.geometry) k2.geometry.dispose();
    }

    global.AidBridges.init(T);
    var Beams = global.AidBridges.Beams;
    var B = { steel: new Beams(), conc: new Beams(), rail: new Beams() };
    if (!this._xrMat) {
      this._xrMat = {
        rail:  new T.MeshLambertMaterial({ color: 0x9aa0a2, flatShading: true }),
        steel: new T.MeshLambertMaterial({ color: 0x6f7d84, flatShading: true }),
        conc:  new T.MeshLambertMaterial({ color: 0x51524e, flatShading: true })
      };
    }

    var t = this.track;
    var st = TU.atM / t.step;
    var self = this;
    /* a point `cross` metres along the crossroad and `off` metres to the side
     * of IT, at height `h` above the freeway's own surface */
    function X(cross, off, h) {
      var base = self.posAtMetres(TU.atM + off, 0, {});
      var head = base.head;
      var lift = TU.divided
        ? Math.sin(Math.min(1, Math.abs(cross) / 150) * Math.PI) * 5.4 : 0;
      /* past the deck the crossroad comes back down to the ground it crosses */
      if (Math.abs(cross) > 150) lift = 0;
      return {
        x: base.x - Math.sin(head) * cross,
        y: base.y + lift + (h || 0),
        z: base.z - Math.cos(head) * cross
      };
    }

    var REACH = TU.divided ? XROAD_REACH : 120;
    var SEG = 30;

    /* --- the crossroad surface, running away both ways ------------------- */
    for (var s = -REACH; s < REACH; s += SEG) {
      for (var sg = -1; sg <= 1; sg += 2) {
        var e0 = X(s, sg * XROAD_HALF, 0.02);
        var e1 = X(s + SEG, sg * XROAD_HALF, 0.02);
        /* the carriageway drawn as a flat slab, edge to edge */
        B.conc.box(e0.x, e0.y, e0.z, e1.x, e1.y, e1.z, XROAD_HALF * 2, 0.24);
        /* gravel verge outside it */
        var v0 = X(s, sg * (XROAD_HALF + 1.7), -0.06);
        var v1 = X(s + SEG, sg * (XROAD_HALF + 1.7), -0.06);
        B.conc.box(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, 3.0, 0.16);
      }
      /* the broken centreline, so it reads as a road and not a causeway */
      if (((s / SEG) | 0) % 2 === 0) {
        var m0 = X(s, 0, 0.16), m1 = X(s + SEG * 0.45, 0, 0.16);
        B.rail.box(m0.x, m0.y, m0.z, m1.x, m1.y, m1.z, 0.15, 0.06);
      }
      /* --- and the thing that actually sells the distance ---------------
       * A file of utility poles on one side, at the ordinary 45 m spacing,
       * marching away until the fog takes them. A road with no furniture
       * beside it reads as a ribbon; a road with a receding pole line reads
       * as somewhere that goes somewhere. */
      if (Math.abs(s) > 60 && ((s / SEG) | 0) % 2 === 0) {
        var pb = X(s, XROAD_HALF + 4.5, 0);
        B.steel.box(pb.x, pb.y, pb.z, pb.x, pb.y + 9.5, pb.z, 0.30, 0.30);
        var pc = X(s, XROAD_HALF + 4.5, 8.6);
        B.steel.box(pc.x - 1.1, pc.y, pc.z, pc.x + 1.1, pc.y, pc.z, 0.16, 0.16);
      }
    }

    if (TU.divided) {
      /* --- THE OVERPASS ITSELF --------------------------------------------
       * A short concrete girder span carrying the crossroad over the freeway,
       * with a guardrail on both sides. This is the bridge Douglas asks the
       * player to "go around" -- so it is a real one, built out of the same
       * primitives every other bridge in the game is. */
      var SPAN = 150;
      for (var d = -SPAN; d < SPAN; d += 15) {
        for (var rs = -1; rs <= 1; rs += 2) {
          var r0 = X(d, rs * (XROAD_HALF + 0.4), 1.05);
          var r1 = X(d + 15, rs * (XROAD_HALF + 0.4), 1.05);
          B.rail.box(r0.x, r0.y, r0.z, r1.x, r1.y, r1.z, 0.22, 0.55);
          /* the girder under the deck edge */
          var q0 = X(d, rs * XROAD_HALF, -1.30);
          var q1 = X(d + 15, rs * XROAD_HALF, -1.30);
          B.conc.box(q0.x, q0.y, q0.z, q1.x, q1.y, q1.z, 0.60, 1.60);
        }
      }
      /* the two pier bents, standing in the median of the freeway below */
      for (var pi2 = -1; pi2 <= 1; pi2 += 2) {
        var pt = X(pi2 * 46, 0, -1.8);
        B.conc.box(pt.x, pt.y - 9.0, pt.z, pt.x, pt.y, pt.z, 2.2, 2.2);
        var cl2 = X(pi2 * 46, -XROAD_HALF, -1.6);
        var cr2 = X(pi2 * 46, XROAD_HALF, -1.6);
        B.conc.box(cl2.x, cl2.y, cl2.z, cr2.x, cr2.y, cr2.z, 1.6, 1.2);
      }

      /* --- THE RAMPS ------------------------------------------------------
       * A diamond: an off-ramp peeling away on the near side and an on-ramp
       * dropping back in on the far side. Drawn as a tapering slab so it
       * genuinely leaves the carriageway rather than appearing beside it. */
      for (var rampSide = 0; rampSide < 2; rampSide++) {
        var sign = rampSide ? 1 : -1;      // before the crossroad, and after
        for (var f = 0; f < 1; f += 0.08) {
          var aM = sign * (1 - f) * 320;
          var aL = f * 42;
          var bM = sign * (1 - (f + 0.08)) * 320;
          var bL = (f + 0.08) * 42;
          var g0 = self.posAtMetres(TU.atM + aM, aL, {});
          var g1 = self.posAtMetres(TU.atM + bM, bL, {});
          var liftA = Math.sin(Math.min(1, aL / 42) * 1.2) * 3.4;
          var liftB = Math.sin(Math.min(1, bL / 42) * 1.2) * 3.4;
          B.conc.box(g0.x, g0.y + liftA + 0.03, g0.z,
                     g1.x, g1.y + liftB + 0.03, g1.z, 7.6, 0.22);
        }
      }
    }

    var kinds2 = ['steel', 'conc', 'rail'];
    for (var q2 = 0; q2 < kinds2.length; q2++) {
      var geo2 = B[kinds2[q2]].geometry();
      if (!geo2) continue;
      g.add(new T.Mesh(geo2, this._xrMat[kinds2[q2]]));
    }
  };

  Renderer.prototype.rebuildProps = function (start, rows, force) {
    var t = this.track, e = this.era;
    if (!force && this.propBase !== undefined &&
        Math.abs(start - this.propBase) < PROP_STRIDE) return;
    this.propBase = start;

    var s0 = start * t.step, s1 = (start + rows) * t.step;
    var g = this.poleGroup;
    if (!this._polePool) this._polePool = [];
    if (!this._distPool) this._distPool = [];

    // return everything to the pool rather than destroying it
    for (var r = g.children.length - 1; r >= 0; r--) {
      var used = g.children[r];
      g.remove(used);
      /* three kinds of child live in here now: 55 kV poles, the short 13.8 kV
       * poles between them, and the conductor mesh. They pool separately —
       * mixing them is how a distribution pole would end up standing in for a
       * transmission pole and the whole line would go ragged. The wire mesh
       * is rebuilt from scratch each window, so its buffers are released. */
      if (used.userData && used.userData.wire) {
        if (used.geometry) used.geometry.dispose();
        continue;
      }
      if (used.userData && used.userData.design === -1) this._distPool.push(used);
      else this._polePool.push(used);
    }

    var self = this;
    function takePole(design, composite) {
      var key = design + (composite ? 'c' : '');
      for (var i = 0; i < self._polePool.length; i++) {
        if (self._polePool[i].userData.key === key) {
          return self._polePool.splice(i, 1)[0];
        }
      }
      /* the can, if this pole serves anything -- see transformerAt() */
      var xf = (design <= 2 || design === 11 || design === 12 ||
                design === 15 || design === 16 || design === 17 ||
                design === 18)
        ? self.transformerAt(sM) : 0;
      var clone = self.poleTemplate(design, composite, xf).clone();
      clone.userData.key = key;
      return clone;
    }

    function takeDist() {
      if (self._distPool.length) return self._distPool.pop();
      return self.distTemplate().clone();
    }

    if (t.poles) {
      var idxs = t.polesBetween(s0, s1);
      var placed = 0;
      /* every pole we actually stood up, in route order, with its conductor
       * tie points already carried into world space — the wire stringing
       * below walks this rather than re-deriving any geometry */
      var strung = [];
      for (var a = 0; a < idxs.length && placed < 110; a++) {
        var pi = idxs[a];
        var rebuilt = t.poles.rebuilt[pi];
        if (!global.AidEra.poleStandingAt(rebuilt, e.year)) continue;
        var sM = t.poles.s[pi], lat = t.poles.lat[pi], hh = t.poles.h[pi];
        var st = sM / t.step;
        var mp = t.milepostAt(sM);
        var design = global.AidEra.poleDesignAt(rebuilt, e.year, mp, t.id);

        /* ---- THE POWERHOUSE CORRIDOR, MP 37 -> 40.0 (v6.92) --------------
         *
         * Douglas: the powerhouse-style corridor "cross[es] back up where
         * there are '4' poles right up by the roadway and actually on a
         * higher slope above the road on the left as one goes eastbound, for
         * miles 37-38 and i think goes higher up that hill and then becomes
         * powerhouse-A and B poles way up on that cliff", with "a
         * powerhouse-A pole sharply descending the lines high above into the
         * descending slope toward the powerhouse substation right at 40.0."
         *
         * THE SURVEY ALREADY AGREES WITH HIM, which is why this is only a
         * design rule and not a placement one. Measured on the shipped data:
         * negative lateral is the RISING side here (+62 m at -90, +93 m at
         * -170, +402 m at -320 by MP 38.5) while positive lateral drops into
         * the river ravine -- and the poles through MP 37-40 are already
         * 23/25, 26/26 and 25/27 on that rising side, reaching 112-122 m
         * out. Negative lateral is north, which is the LEFT hand eastbound,
         * exactly as he described. The line climbs the hill in the data; it
         * simply was not changing character as it did.
         *
         * So the head follows HOW FAR UP THE SLOPE the structure stands:
         *   near the road   the braced "4" the kernel already chose
         *   high on the cliff  the twin-pole H-frame (powerhouse A / B)
         *   at the substation  a dead-end, for the sharp drop into it
         *
         * Renderer-side on purpose: the kernel owns the STANDARD (which head
         * a utility built on a road in a decade); which role ONE structure
         * plays is a property of surveyed geometry sitting in the pole
         * arrays, and that is this file's job. No kernel change, so parity
         * is untouched by construction. */
        if (t.id === 'baker_stjoe' && mp >= 37.0 && mp <= 40.2 &&
            e.year >= 1906) {
          var upSlope = -lat;                 /* metres up the north bank */
          if (mp >= 39.8) {
            /* the sharp descent into the powerhouse substation at 40.0 */
            design = (hh > 13) ? 16 : 15;     /* relay_4 dead-end + jumpers */
          } else if (upSlope > 55) {
            /* way up on the cliff: powerhouse A and B, the twin pole */
            design = (hh > 13) ? 20 : 19;     /* hframe braced / tangent   */
          }
          /* below 55 m up, the "4" by the roadway is left exactly as the
           * kernel assigned it -- Douglas says both are mixed in there */
        }

        /* ---- DEVIL'S EYEBROW, DOWN IN THE RAVINE (v6.95) ----------------
         * Douglas: "there are one or two powerhouse-a or powerhouse-b style
         * poles right along devil's eyebrow" -- and, correcting himself,
         * "down by the river in the ravine."
         *
         * Devil's Eyebrow is MP 30.2. Positive lateral is the RIVER side
         * here (it falls away; negative is the rising bank), so the twin
         * poles are the ones standing out over the drop rather than the ones
         * against the cutbank. One or two, per him -- the >22 m gate keeps it
         * to the structures genuinely out in the ravine.
         *
         * This is also the first place the v6.83 river-seating fix pays off
         * visibly: the water now sits on the ravine floor instead of 3 m
         * under the road, so a pole down there reads as being IN the ravine
         * rather than floating beside the carriageway. */
        /* "ONE OR TWO", and he means it: the first pass took a 0.35 mile
         * band and converted TEN poles, which reads as a corridor rather
         * than the odd structure he actually remembers. Narrowed to ~100 m
         * either side of the Eyebrow itself. */
        if (t.id === 'baker_stjoe' && mp >= 30.20 && mp <= 30.24 &&
            e.year >= 1906 && lat > 22) {
          design = (hh > 13) ? 20 : 19;       /* powerhouse A / B twin pole */
        }

        /* ---- IS THIS STRUCTURE A CORNER? ---------------------------------
         *
         * Douglas: use the corner-tension "4" "when they are swapping which
         * side of the road to be on" -- and then, correcting my first reading,
         * "there were other reasons to do it, i mean than just switching
         * sides." He is right; see the doctrine note above cornerHead() in
         * poles.js for the six cases. All six are decidable from what we have
         * already surveyed, so all six are here.
         *
         * WHY THIS LIVES IN THE RENDERER AND NOT THE KERNEL, since that is a
         * fair question given the dual-path rule. The kernel decides the
         * STANDARD -- which head a given utility built on a given road in a
         * given decade -- and that is arithmetic both paths must agree on. Any
         * ONE structure's role, tangent or strain, is a property of the
         * surveyed line geometry sitting in the pole arrays: where it stands,
         * which side it is on, how hard the line bends there. That is data, it
         * is identical for both paths because both read the same file, and
         * pushing the pole array through the kernel to re-derive it would buy
         * nothing. */
        /* the crossings this stage actually has: transmission spans from the
         * furniture pull, plus the bridges, which is where a utility flanks a
         * river span with dead-ends. Gathered once per rebuild, not per pole. */
        if (this._xingS === undefined || this._xingKey !== t.id) {
          this._xingKey = t.id;
          this._xingS = [];
          var FD = global.AidFurniture && global.AidFurniture.data;
          if (FD && FD.crossings) {
            for (var cq = 0; cq < FD.crossings.length; cq++) {
              this._xingS.push(FD.crossings[cq].s);
            }
          }
          if (t.spans) {
            for (var sq = 0; sq < t.spans.length; sq++) {
              if (t.spans[sq].s !== undefined) this._xingS.push(t.spans[sq].s);
            }
          }
        }

        var corner = 0;
        if (design <= 2 || design === 11 || design === 12) {
          var prevLat = (a > 0) ? t.poles.lat[idxs[a - 1]] : lat;
          var kAbs = Math.abs(t.curv[Math.max(0, Math.min(t.n - 1, st | 0))] || 0);
          /* 1 + 2. the line changes sides, or bends hard enough that the pull
           * no longer cancels */
          if ((prevLat < 0) !== (lat < 0)) corner = 1;
          else if (Math.abs(lat - prevLat) > 9) corner = 1;
          else if (kAbs > 1 / 220) corner = 1;
          /* 3. flanking a major crossing -- river, railway or another line */
          var nearXing = 0;
          if (this._xingS) {
            for (var xq = 0; xq < this._xingS.length; xq++) {
              if (Math.abs(this._xingS[xq] - sM) < 90) { nearXing = 1; break; }
            }
          }
          if (!corner && nearXing) corner = 1;
          /* 6. an abrupt grade change, where the up-pull has to be taken */
          if (!corner) {
            var g0 = t.grade[Math.max(0, (st | 0) - 6)] || 0;
            var g1 = t.grade[Math.min(t.n - 1, (st | 0) + 6)] || 0;
            if (Math.abs(g1 - g0) > 0.045) corner = 1;
          }
          /* 4. ANTI-CASCADE. Even on dead-straight line a utility dead-ends
           * every so often so one failure cannot unzip the whole run. Keyed
           * off the pole's own station so it is stable frame to frame. */
          if (!corner && ((Math.round(sM / 10) % 41) === 0)) corner = 1;

          /* ---- WHEN THE LINE IS BROKEN RATHER THAN MERELY BENT ---------
           *
           * Douglas: "use actual puget sound energy doctrine for when you
           * would use the relay style poles."
           *
           * WHAT I CAN STAND BEHIND, and what I cannot. The utility here is
           * PSE, and for most of this game's span it was PUGET SOUND POWER &
           * LIGHT -- the Puget Sound Energy name dates from the 1997 merger
           * with Washington Energy, so a 1955 or 1980 run is looking at Puget
           * Power's line. The Nooksack Falls plant that this 55 kV line exists
           * to serve is Puget's from 1906. That much is solid.
           *
           * PSE's actual construction standards book is NOT something I have,
           * and I am not going to invent clause numbers for it. What IS
           * dependable is that PSE, like every US utility, builds to the
           * NATIONAL ELECTRICAL SAFETY CODE, and the NESC is what actually
           * drives this decision: it requires that a line be able to take the
           * unbalanced longitudinal load at any structure where the conductor
           * is not continuous, and it requires crossings over roads, railways
           * and other lines to be built to a heavier grade of construction.
           * Dead-ending is how both get satisfied. The distinction below --
           * ANGLE the line for a moderate deviation, BREAK it for a severe
           * one or at a crossing or a section end -- is common practice across
           * the industry rather than one company's proprietary rule, and that
           * is the honest basis for it.
           *
           * So: the six corner cases stand, and the severe subset of them
           * becomes a relay pole instead of a corner pole.
           */
          var relay = 0;
          if (corner) {
            /* a hard angle -- past a moderate deviation you stop angling the
             * line and start breaking it */
            if (kAbs > 1 / 90) relay = 1;
            /* a crossing: NESC wants the heavier construction either side, so
             * both flanking structures are dead-ended */
            else if (nearXing) relay = 1;
            /* the line changing sides of the road is a dead-end at each end of
             * the crossing span, which is Douglas's original case */
            else if ((prevLat < 0) !== (lat < 0)) relay = 1;
            /* SECTIONALISING. Every so often on a long run, so a fault can be
             * isolated and a crew can work a section dead. Much rarer than the
             * anti-cascade corner, and on its own cycle so the two do not land
             * on the same structure. */
            else if ((Math.round(sM / 10) % 173) === 0) relay = 1;
          }

          if (relay) {
            design = (design === 11 || design === 12)
              ? (design === 12 ? 18 : 17)
              : (design === 1 || design === 2 ? 16 : 15);
          } else if (corner) {
            design = (design === 12 || design === 1) ? 14 : 13;
          }
        }

        /* ABOVE POWERHOUSE HILL THERE IS NOTHING TO TRANSMIT.
         *
         * The 55 kV line serves the Nooksack Falls powerhouse and runs DOWN
         * the valley from it. Above MP 40 the only thing on the poles is local
         * distribution to the ski area, so the tall braced-arm designs have no
         * business up there -- it is short poles all the way to the top, and
         * the tall ones begin at Powerhouse Hill and continue down through
         * Glacier toward Bellingham.
         *
         * SR-542 ONLY. Douglas was explicit that this touches nothing else in
         * the game, and it should not: it is a fact about one power line on
         * one mountain, not a rule about poles. */
        var poleH = hh;
        if (t.id === 'baker_stjoe' && mp > 40.0) {
          design = 10;                    // distribution only
          if (poleH > 9.5) poleH = 9.5;   // and a short class with it
        }
        /* POWERHOUSE HILL CLIMB (MP 40.0 ← plant): sole pole type on the
         * westbound-right verge is the double-post H-frame corridor drawn by
         * rebuildPowerhouse (pole A braced / pole B tangent). Skip ordinary
         * single-shaft poles on that bank so nothing else shares the climb. */
        if (t.id === 'baker_stjoe' && mp >= 39.95 && mp <= 41.15 && lat < 0) {
          continue;
        }
        var pole = takePole(design, design >= 8);
        pole.scale.set(1, poleH / 12, 1);
        /* Every pole gets ITS OWN number, every rebuild. The plate cannot live
         * on the shared template -- that is how the numbers vanished entirely
         * when template-cloning was introduced. N <mile>/<index within mile>,
         * calibrated to Douglas's N 32/15 between the Glacier post office and
         * the fire hall. */
        /* THE PLATE WAS BEING DRAWN WITH THE WRONG NUMBER (v6.86).
         *
         * numberFor() used floor(HIGHWAY milepost) as the mile and hardcoded
         * an 'N' prefix. At the Glacier Fire Hall (MP 33.29) that renders
         * `N 33/...` when Douglas's own tag there is `32/15` -- and every
         * route off SR-542 wore an 'N' it has no right to. Line miles are
         * not highway miles: the line runs ~6% longer through the bends, so
         * the map needs an origin AND a scale, which is what tagFor() has
         * and this never did.
         *
         * tagFor() round-trips both of his anchors exactly (harness_poles
         * pins them) and returns null for any route with no known prefix, so
         * an unsurveyed road now shows NO plate rather than a wrong one.
         * setPlate(pole, null) also clears the plate off a pooled pole,
         * which matters because poles are recycled across rebuilds. */
        var poleRoute = global.AidEra.poleRouteId
          ? global.AidEra.poleRouteId(t.id) : 0;
        /* THE PLATE BELONGS TO THE 55 kV POLE, NOT THE SHORT ONE (v6.88).
         *
         * Douglas: the mile/position plate goes "on the actual 55kV poles
         * with the upper heads, not on the telephone-height-only poles"
         * -- with one rare exception he actually saw: a pole Puget Power had
         * DECAPITATED for some one-off need, left at telephone height but
         * still wearing its number because the number belongs to the line's
         * structure list, not to the timber.
         *
         * Design 10 is `distribution_only`, the SHORT pole. It is the only
         * head in BUILDERS that carries no upper crossarm, so it is the only
         * one excluded. The decapitation is reproduced at roughly one in
         * forty, deterministic on the pole's own station so a given pole
         * keeps its plate rather than flickering as you drive past it. */
        /* WHICH POLES WEAR A PLATE (v6.91).
         *
         * Gating on `design !== 10` alone left the Glacier stretch with 52
         * short poles and 3 plates -- the N line effectively vanished, which
         * is no good for a playtest and is not what Douglas sees on 542.
         *
         * The tag index is now the authority: it thins each mile to the
         * 16/17 scheme and numbers ONLY the structures that carry the line.
         * A pole the index numbered IS a line structure by definition, so it
         * wears its plate; everything between is intermediate timber and
         * wears none. That gives a continuous N line at ~330 ft spacing the
         * whole length of 542 without plating every stick.
         *
         * The short-pole rule still holds where the index has no opinion
         * (an unnumbered pole), and Douglas's rare decapitated pole -- one
         * Puget Power cut down for a one-off but which kept its number --
         * survives naturally: if the index numbered it, it keeps the plate
         * whatever its head. */
        var hasUpperHead = true;
        /* POSITION IS COUNTED ALONG THE REAL POLE ARRAY (v6.90), not derived
         * from a fraction of a milepost -- see tagIndexFor() in poles.js.
         * That is what lets a mile print a 17th, or skip a number, the way a
         * crew renumbering around a slide or a driveway actually would.
         * Falls back to the computed tag if a stage has no pole array. */
        var tagIdx = global.AidPoles.tagIndexFor(t, poleRoute);
        var poleTag = (tagIdx && tagIdx[pi] !== undefined)
          ? tagIdx[pi]
          : global.AidPoles.tagFor(poleRoute, mp, t.id);
        global.AidPoles.setPlate(pole, hasUpperHead ? poleTag : null);
        /* nothing but a vehicle may stand on the carriageway */
        lat = t.offRoad(lat);
        var w = this.posAtMetres(sM, lat, {});
        /* pole footing: shoulder-only floor, then follow fill (v6.48) */
        var pFoot = t.propFooting ? t.propFooting(st, lat, 'pole')
                                  : t.propBase(st, lat);
        pole.position.set(w.x, w.y + pFoot, w.z);
        pole.rotation.y = w.head + (lat > 0 ? Math.PI : 0);
        g.add(pole);
        placed++;
        strung.push({
          s: sM, lat: lat, mp: mp, sy: hh / 12,
          px: pole.position.x, py: pole.position.y, pz: pole.position.z,
          ry: pole.rotation.y, ud: pole.userData
        });
      }
      // anything still pooled and unused gets dropped once the pool is fat
      if (this._polePool.length > 160) this._polePool.length = 160;
      this.stringLine(g, t, strung, takeDist);
      if (this._distPool.length > 150) this._distPool.length = 150;
    }

    // signage
    var sg = this.signGroup;
    while (sg.children.length) sg.remove(sg.children[0]);
    var furniture = global.AidFurniture.between(t, e, s0, s1, this.month || 1);
    for (var f = 0; f < furniture.length; f++) {
      var item = furniture[f];
      var stn = item.s / t.step;
      var obj = item.build(T, e);
      if (!obj) continue;
      var ilat = item.roadSurface ? item.lat : t.offRoad(item.lat);
      var wp = this.posAtMetres(item.s, ilat, {});
      /* signs/furniture: pole-class footing (shoulder only, then mesh) */
      var iFoot = item.roadSurface ? 0 : (t.propFooting ? t.propFooting(stn, ilat, 'sign')
                                : t.propBase(stn, ilat));
      obj.position.set(wp.x, wp.y + iFoot, wp.z);
      obj.rotation.y = wp.head + (item.roadSurface ? 0 : Math.PI) + (item.yaw || 0);
      sg.add(obj);
    }

    /* the fields and the verge, on the same window as everything else */
    this.rebuildLand(start, rows);
    /* and the structures carrying the road over the rivers */
    this.rebuildBridges(start, rows);
    this.rebuildTunnels(start, rows);
  };

  /* Continuous position anywhere along the route, in metres rather than
   * stations.
   *
   * The camera used to index the spline with INTEGER station numbers — the
   * base at `i - round(back/20)` and the look target at `i + 9`. Both snap, so
   * at 27 m/s the camera teleported up to 20 m about 1.4 times a second, every
   * second, for the whole run. That was the erraticism: not the physics, the
   * view. Everything the camera touches now interpolates. */
  /* Catmull-Rom, the standard centripetal-ish form.
   *
   * Linear interpolation between 20 m stations makes the road a chain of
   * chords, and at the 27 m hairpin near Artist Point that is a 42-degree KINK
   * in a single station. A kink has no well-defined heading, so the rig could
   * not be oriented correctly there by any means — and it is visible as
   * faceting besides. A spline through the same stations is smooth, has a
   * continuous tangent everywhere, and passes through every original point, so
   * none of the surveyed geometry is lost. */
  function cr(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) +
                  (-p0 + p2) * t +
                  (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
                  (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }

  /** Centreline point only, no heading work. */
  Renderer.prototype.centreAt = function (metres, out) {
    var t = this.track;
    var f = metres / t.step;
    if (f < 0) f = 0;
    if (f > t.n - 1.001) f = t.n - 1.001;
    var i = f | 0, fr = f - i;
    var n = t.n;
    var i0 = i > 0 ? i - 1 : 0;
    var i1 = i;
    var i2 = i + 1 < n ? i + 1 : n - 1;
    var i3 = i + 2 < n ? i + 2 : n - 1;
    out = out || {};
    out.x = cr(t.x[i0], t.x[i1], t.x[i2], t.x[i3], fr);
    out.z = cr(t.y[i0], t.y[i1], t.y[i2], t.y[i3], fr);
    out.y = cr(t.roadZ[i0], t.roadZ[i1], t.roadZ[i2], t.roadZ[i3], fr);
    out.bank = t.bank[i1] + (t.bank[i2] - t.bank[i1]) * fr;
    return out;
  };

  var _h0 = {}, _h1 = {};

  Renderer.prototype.posAtMetres = function (metres, lateral, out) {
    var c = this.centreAt(metres, out || {});

    /* HEADING FROM THE GEOMETRY, NOT FROM THE TABLE.
     *
     * The stored head array is the ANALYTIC heading of the road. The drawn
     * road is not analytic — it is straight chords between 20 m stations. On
     * gentle curves those agree; at the 27 m hairpin near Artist Point the
     * road turns 42 degrees in one station, and the chord's direction differs
     * from the interpolated heading by up to that much. The rig was oriented
     * from the table while sitting on the chord, so it visibly pointed off the
     * road exactly where the road was hardest.
     *
     * A centred difference of the actual drawn positions is, by construction,
     * "which way is the road I am standing on going". Two extra lerps, and the
     * nose can no longer disagree with the geometry. */
    var d = 1.0;
    var a = this.centreAt(metres - d, _h0);
    var b = this.centreAt(metres + d, _h1);
    var head = Math.atan2(b.x - a.x, b.z - a.z);

    var lat = lateral || 0;
    c.head = head;
    c.x += Math.cos(head) * lat;
    c.z -= Math.sin(head) * lat;
    c.y += c.bank * lat;
    return c;
  };

  // ---- per-frame ------------------------------------------------------------
  /* ---- HANNEGAN RUN drawing (2026-09-18) ------------------------------------
   * One pooled THREE group per live entity id, built from the war kit for
   * vehicles and from plain boxes for debris / pickups / tracers / patches;
   * removed the frame the entity is gone. Nothing here touches the sim. */
  Renderer.prototype.drawCombat = function (state, facing) {
    var C = state.combat, T = global.THREE, K = global.AidWarKit;
    if (!this._cbGroup) { this._cbGroup = new T.Group(); this.scene.add(this._cbGroup); this._cbPool = {}; }
    var pool = this._cbPool, seen = {}, year = (state.era && state.era.year) || 2020;
    if (!C || !K) {
      for (var id0 in pool) { this._cbGroup.remove(pool[id0]); delete pool[id0]; }
      return;
    }
    var self = this, geo = this._cbBox || (this._cbBox = new T.BoxGeometry(1, 1, 1));
    var mats = this._cbMats || (this._cbMats = {});
    function mat(c, emis) {
      var key = c + '|' + (emis ? 1 : 0);
      if (!mats[key]) mats[key] = emis ? new T.MeshBasicMaterial({ color: c }) : new T.MeshLambertMaterial({ color: c, flatShading: true });
      return mats[key];
    }
    function boxGroup(parts) {
      var g = new T.Group();
      for (var i = 0; i < parts.length; i++) {
        var pp = parts[i], m = new T.Mesh(geo, mat(pp.c, pp.e));
        m.position.set(pp.x, pp.y, pp.z); m.scale.set(pp.w, pp.h, pp.d); g.add(m);
      }
      return g;
    }
    function place(key, build, s, lat, dy, headOffset) {
      var g = pool[key];
      if (!g) { g = build(); pool[key] = g; self._cbGroup.add(g); }
      seen[key] = 1;
      var w = self.posAtMetres(s, lat, {});
      g.position.set(w.x, w.y + (dy || 0), w.z);
      g.rotation.y = w.head + facing + (headOffset || 0);
      return g;
    }
    var dec = C.decade, P = K.PAL[dec], neon = P ? P.neon : 0x35f0ff;
    var now = performance.now() / 1000;
    var i, e;
    for (i = 0; i < C.bandits.length; i++) {
      e = C.bandits[i]; if (!e.alive) continue;
      (function (e) {
        var g = place('b' + e.id, function () { return K.build(T, K.byId(e.design), year); }, e.s, e.lat, 0.02, 0);
        g.rotation.z = e.flinch > 0 ? 0.08 * Math.sin(e.flinch * 20) : 0;
      })(e);
    }
    for (i = 0; i < C.patrols.length; i++) {
      e = C.patrols[i];
      (function (e) {
        var g = place('p' + e.id, function () { return K.build(T, K.byId(e.design), year); }, e.s, e.lat, 0.02, 0);
        var on = (Math.floor(now * 8) % 2) === 0;
        for (var ci = 0; ci < g.children.length; ci++) {
          var mm = g.children[ci], hex = mm.material && mm.material.color ? mm.material.color.getHex() : -1;
          if (hex === 0xff2020) mm.visible = on; else if (hex === 0x2040ff) mm.visible = !on;
        }
      })(e);
    }
    for (i = 0; i < C.debris.length; i++) {
      e = C.debris[i];
      (function (e) {
        place('d' + e.id, function () { return boxGroup([{ w: e.size, h: e.size * 0.55, d: e.size * 1.3, x: 0, y: e.size * 0.27, z: 0, c: 0x3a3330 }, { w: e.size * 0.5, h: e.size * 0.4, d: e.size * 0.5, x: e.size * 0.2, y: e.size * 0.7, z: -e.size * 0.2, c: 0x6a5a48 }]); }, e.s, e.lat, 0.02, (e.id % 7) * 0.4);
      })(e);
    }
    for (i = 0; i < C.pickups.length; i++) {
      e = C.pickups[i];
      (function (e) {
        place('k' + e.id, function () { return boxGroup([{ w: 1.1, h: 1.1, d: 1.1, x: 0, y: 0.9, z: 0, c: neon, e: 1 }, { w: 1.4, h: 0.12, d: 1.4, x: 0, y: 0.35, z: 0, c: 0xffffff, e: 1 }]); }, e.s, e.lat, 0.15 + 0.12 * Math.sin(now * 3 + e.id), now * 1.7);
      })(e);
    }
    for (i = 0; i < C.tracers.length; i++) {
      e = C.tracers[i];
      (function (e) {
        place('t' + e.id, function () { return boxGroup([{ w: 0.12, h: 0.12, d: 7, x: 0, y: 1.0, z: 0, c: 0xfff1a0, e: 1 }]); }, e.s, e.lat, 0, 0);
      })(e);
    }
    for (i = 0; i < C.patches.length; i++) {
      e = C.patches[i];
      (function (e) {
        var col = e.kind === 'spike' ? 0x8a8a8a : e.kind === 'slick' ? 0x101418 : 0x5a2aff;
        place('h' + e.id, function () { return boxGroup([{ w: e.r * 2, h: 0.06, d: e.r * 2, x: 0, y: 0.04, z: 0, c: col, e: e.kind === 'drag' }]); }, e.s, e.lat, 0, 0);
      })(e);
    }
    for (i = 0; i < C.fx.length; i++) {
      e = C.fx[i];
      (function (e) {
        /* a bandit breaking up gets the game's own fire and smoke (the
         * road-blast grammar), once, the frame it happens */
        if (e.kind === 'blast' && e.fresh) {
          e.fresh = false;
          if (self.roadBlasts && self.roadBlasts.spawn) { try { self.roadBlasts.spawn(self, e.s, e.lat, { size: 0.3 + 0.12 * (e.size || 1), spill: 'wreck', patientRate: 0.15 }); } catch (err) {} }
        }
        var col = e.kind === 'fall' ? 0x9ac8ff : e.kind === 'muzzle' ? 0xfff6c0 : e.kind === 'sparks' ? 0xffd070 : e.kind === 'take' ? 0xffffff : (e.kind.indexOf('fire_') === 0 ? neon : 0xffa030);
        var h0 = e.kind === 'muzzle' ? 1.3 : e.kind === 'sparks' ? 0.8 : 1.2;
        var g = place('f' + e.id, function () { return boxGroup([{ w: 1, h: 1, d: 1, x: 0, y: h0, z: 0, c: col, e: 1 }]); }, e.s, e.lat, 0, 0);
        var life = e.kind === 'muzzle' ? 0.12 : e.kind === 'sparks' ? 0.5 : e.kind === 'take' ? 0.6 : 0.9;
        var age = life - e.t;
        var k2 = e.kind === 'muzzle' ? 0.9 + age * 6 : e.kind === 'sparks' ? 0.4 + age * 5 : e.kind === 'take' ? 1 + age * 4 : 1 + age * 6;
        g.scale.set(k2, e.kind === 'take' ? k2 * 2.5 : k2 * 0.8, e.kind === 'sparks' ? k2 * 0.3 : k2);
        g.rotation.y += age * (e.kind === 'sparks' ? 9 : 2);
      })(e);
    }
    if (C.decoy > 0) {
      place('decoy', function () { return boxGroup([{ w: 2.2, h: 2.4, d: 6.0, x: 0, y: 1.4, z: 0, c: 0x9fe8ff, e: 1 }]); }, state.distance - (state.dir || 1) * 12, C.decoyLat, 0.3, 0);
    }
    if (C.curtain > 0) {
      place('curtain', function () { return boxGroup([{ w: 9, h: 3.2, d: 0.2, x: 0, y: 1.6, z: 0, c: 0xff4a9a, e: 1 }]); }, C.curtainS, 0, 0, 0);
    }
    for (var key in pool) if (!seen[key]) { this._cbGroup.remove(pool[key]); delete pool[key]; }
  };

  var _p = {}, _c = {}, _a = {}, _t = {};
  var WHITE_C = null;   // built on first use; THREE is not loaded at parse time

  /* ========================================================================
   * GROUND MIST  (v6.83)
   * ========================================================================
   *
   * Douglas: "change the fog to a true subtle mist effect thing (like the
   * mist in the 90's X-Com series when walking around) instead of a polygon
   * sheet in midair."
   *
   * WHAT WAS ACTUALLY WRONG, stated plainly because it changes the fix: the
   * FOG was never a polygon sheet. `scene.fog` is real linear distance fog
   * and weather.applyFog drives it properly. The sheet hanging in midair was
   * the RIVER, seated at a constant -3 m under the road (fixed above) -- so
   * "the Nooksack in midair, if I'm not mistaking it for fog" was one object
   * read as two problems.
   *
   * That leaves the real request: distance fog alone greys the far field but
   * gives no sense of air NEAR you. This adds that, and the whole trick is
   * that it must not be one plane:
   *
   *   * SEVERAL THIN LAYERS at different heights, each drifting at its own
   *     speed. The parallax between them is what reads as volume; a single
   *     sheet at any height reads as a lid, which is the thing being
   *     complained about.
   *   * PATCHES, not a continuous surface, scattered along and across the
   *     road so the edges break up and nothing has a visible rim.
   *   * SEATED ON THE GROUND via groundAt, so it pours over the terrain and
   *     lies in the dips instead of floating flat across a valley.
   *   * Lowest layer is the densest and the highest is nearly nothing, which
   *     is how radiation fog actually stacks at dawn in this valley.
   *
   * Cheap by construction: 5 shared materials, 45 quads, no texture, no
   * shader, opacity 0 and `visible=false` whenever there is no fog to draw.
   */
  Renderer.prototype.buildMist = function () {
    var LAYERS = 5, PER = 9;
    if (this.mistGroup) { this.scene.remove(this.mistGroup); }
    this.mistGroup = new T.Group();
    this.mistGroup.frustumCulled = false;
    this.mistGroup.visible = false;
    this._mist = [];
    this._mistMats = [];
    var g = new T.PlaneGeometry(150, 150);
    for (var L = 0; L < LAYERS; L++) {
      var m = new T.MeshBasicMaterial({
        color: 0xd9dddb, transparent: true, opacity: 0,
        depthWrite: false, side: T.DoubleSide
      });
      this._mistMats.push(m);
      for (var p = 0; p < PER; p++) {
        var mesh = new T.Mesh(g, m);
        mesh.rotation.x = -Math.PI / 2;
        mesh.frustumCulled = false;
        this.mistGroup.add(mesh);
        this._mist.push({ mesh: mesh, L: L, p: p });
      }
    }
    this.scene.add(this.mistGroup);
  };

  /* ---- HOV DIAMONDS AND SIGNS (v6.96) ------------------------------------
   *
   * The diamond is painted in the LEFTMOST lane of each carriageway -- the
   * one against the median, which in the travel frame is the +lateral edge
   * of your own half. Repeated periodically, as on the real road, rather
   * than once at the start: the marking is a reminder, not an announcement.
   *
   * Signs at the BEGIN and END of each band, and a continuation sign
   * mid-band, which is the three states Douglas asked for. Kept as flat
   * white blades on a post so they cost almost nothing.
   *
   * Pooled and repositioned per frame like the mist, because a band is tens
   * of kilometres and only a handful are ever in view. */
  var HOV_SPACING = 220;          /* metres between diamonds */

  Renderer.prototype.buildHov = function () {
    if (this.hovGroup) { this.scene.remove(this.hovGroup); }
    this.hovGroup = new T.Group();
    this.hovGroup.frustumCulled = false;
    this.hovGroup.visible = false;
    this._hovMarks = [];
    var mat = new T.MeshBasicMaterial({
      color: 0xf0efe6, transparent: true, opacity: 0.92,
      depthWrite: false, side: T.DoubleSide
    });
    this._hovMat = mat;
    /* a diamond is a square rotated 45 degrees, laid flat on the pavement */
    var g = new T.PlaneGeometry(1.15, 2.6);
    for (var i = 0; i < 14; i++) {
      var m = new T.Mesh(g, mat);
      m.rotation.x = -Math.PI / 2;
      m.frustumCulled = false;
      m.visible = false;
      this.hovGroup.add(m);
      this._hovMarks.push(m);
    }
    /* THE SIGNS: begin, continue, end -- the three states Douglas named.
     * A white blade on a post at the median edge, which is where an HOV
     * sign stands because it belongs to the lane beside it, not the
     * shoulder. Flat quads: they are read as a shape at speed. */
    this._hovSigns = [];
    var smat = new T.MeshBasicMaterial({
      color: 0xf4f4ee, side: T.DoubleSide
    });
    var pmat = new T.MeshLambertMaterial({ color: 0x8b8b84, flatShading: true });
    var bg = new T.PlaneGeometry(1.5, 2.0);
    var pg = new T.CylinderGeometry(0.07, 0.08, 2.6, 6);
    for (var k = 0; k < 4; k++) {
      var grp = new T.Group();
      var blade = new T.Mesh(bg, smat);
      blade.position.y = 3.1;
      grp.add(blade);
      var post = new T.Mesh(pg, pmat);
      post.position.y = 1.3;
      grp.add(post);
      grp.visible = false;
      grp.frustumCulled = false;
      this.hovGroup.add(grp);
      this._hovSigns.push(grp);
    }
    this.scene.add(this.hovGroup);
  };

  Renderer.prototype.updateHov = function (state) {
    if (!this._hovMarks || !this.track) return;
    var t = this.track, D = global.AidRender.DIV;
    if (!t.divided || !D || !D.hovAt) { this.hovGroup.visible = false; return; }
    var base = state.distance || 0, dir = state.dir || 1;
    var any = false;
    for (var i = 0; i < this._hovMarks.length; i++) {
      var m = this._hovMarks[i];
      /* march the marks up the road on a fixed grid so they sit still in the
       * world rather than sliding along with the camera */
      var sM = (Math.floor(base / HOV_SPACING) + i - 2) * HOV_SPACING;
      if (sM < 0 || sM > t.length - 20) { m.visible = false; continue; }
      var frac = sM / t.length;
      if (!D.hovAt(t.id, frac)) { m.visible = false; continue; }
      var nL = D.lanesAt(t.id, t.milepostAt(sM));
      var cw = D.lane * nL / 2;
      /* leftmost lane of our own carriageway = against the median = +lateral */
      var lat = cw - D.lane * 0.5;
      if (dir < 0) lat = -lat;
      var st = sM / t.step;
      var w = this.posAtMetres(sM, lat, {});
      var lift = t.propBase ? t.propBase(st, lat) : 0;
      m.position.set(w.x, w.y + lift + 0.02, w.z);
      m.rotation.z = (w.head || 0);
      m.visible = true;
      any = true;
    }
    /* the three sign states, placed at the band edges and mid-band */
    var bands = D.HOV_BANDS[t.id] || [];
    var si = 0;
    for (var b = 0; b < bands.length && si < this._hovSigns.length; b++) {
      var marks = [bands[b].from, (bands[b].from + bands[b].to) * 0.5,
                   bands[b].to];
      for (var q = 0; q < marks.length && si < this._hovSigns.length; q++) {
        var ss = marks[q] * t.length;
        if (Math.abs(ss - base) > 900) continue;   /* only what is in view */
        var nL2 = D.lanesAt(t.id, t.milepostAt(ss));
        var cw2 = D.lane * nL2 / 2 + 1.2;          /* just past the median edge */
        if (dir < 0) cw2 = -cw2;
        var w2 = this.posAtMetres(ss, cw2, {});
        var st2 = ss / t.step;
        var lift2 = t.propBase ? t.propBase(st2, cw2) : 0;
        var sg2 = this._hovSigns[si++];
        sg2.position.set(w2.x, w2.y + lift2, w2.z);
        sg2.rotation.y = (w2.head || 0) + Math.PI;
        sg2.visible = true;
        any = true;
      }
    }
    for (; si < this._hovSigns.length; si++) this._hovSigns[si].visible = false;
    this.hovGroup.visible = any;
  };

  Renderer.prototype.updateMist = function (state, dt) {
    if (!this._mist || !this.track) return;
    var wx = this.wx || {};
    var f = wx.fog || 0;
    /* a squall carries its own murk near the ground, but less than true fog */
    var squall = (wx.kind === 'snow' || wx.kind === 'rain')
               ? (wx.intensity || 0) * 0.35 : 0;
    var amt = Math.max(0, Math.min(1, Math.max(f, squall)));
    this.mistGroup.visible = amt > 0.05;
    if (!this.mistGroup.visible) return;

    this._mistT = (this._mistT || 0) + (dt || 0);
    var t = this.track, base = state.distance || 0, dir = state.dir || 1;
    for (var i = 0; i < this._mist.length; i++) {
      var e = this._mist[i], L = e.L, p = e.p;
      /* spread the patches ahead of the rig; each layer offset so they do
       * not stack into a wall */
      var along = base + dir * (30 + p * 105 + L * 26);
      var stF = along / t.step;
      if (stF < 0 || stF > t.count - 2) { e.mesh.visible = false; continue; }
      e.mesh.visible = true;
      /* lateral drift: each layer slides at its own rate, so passing through
       * them shears rather than translating as one block */
      var drift = Math.sin(this._mistT * (0.045 + L * 0.021) + p * 1.7 + L)
                * (46 + L * 14);
      var lat = ((p * 53 + L * 37) % 130) - 65 + drift;
      var gz = t.groundAt ? t.groundAt(stF, lat) : 0;
      if (!isFinite(gz)) gz = 0;
      /* hug the ground: 0.6 m for the bottom sheet, stepping up gently */
      var dz = gz + 0.6 + L * 1.9 +
               Math.sin(this._mistT * 0.3 + p * 2.1) * 0.35;
      var w = this.worldAtF(stF, lat, dz, {});
      e.mesh.position.set(w.x, w.y, w.z);
      e.mesh.rotation.z = (p * 0.7 + L * 1.1);
    }
    /* densest at the bottom, almost nothing up top */
    for (var L2 = 0; L2 < this._mistMats.length; L2++) {
      this._mistMats[L2].opacity = amt * (0.115 - L2 * 0.019);
    }
  };

  Renderer.prototype.syncTrackWorld = function () {
    if (this._worldTrack === this.track) return;
    this._worldTrack = this.track;
    this.baseStation = -99999;
    this.propBase = undefined;
    this._cityBase = undefined;
    this._xroadAt = undefined;
    if (this.forest) this.forest.track = this.track;
    if (this._phGroup) this._phGroup.visible = false;
    this.buildRiver();
  };

  Renderer.prototype.update = function (state, dt) {
    // All track assignments (junctions, new runs and attract) bind scenery to
    // the same road. Forest previously kept the original Baker DEM forever.
    this.syncTrackWorld();
    var t = this.track;
    /* Belt-and-braces: if the track object/id changed without snapCamera
     * (any missed call site), cut the lerp this frame so we never again
     * blend chase across two ENU frames (v6.29 Nugent/redispatch bug). */
    var tid = t && t.id;
    if (tid !== this._camTrackId) {
      this._camTrackId = tid;
      this.snapCamera();
    }
    /* the tunnel builder needs to know where the rig is to decide whether
     * the player is currently inside one */
    this.lastDistance = state.distance;
    /* ground mist follows the rig every frame (the weather assessment behind
     * it only re-runs on a 0.25 s timer, which is why this is not in there) */
    this.updateMist(state, dt);
    this.updateHov(state);
    if (global.AidSkyTrain) global.AidSkyTrain.update(this, state, dt);
    /* The month and the seed decide where ice is, and rebuildRoad needs them
     * without having the run state in hand. Carried onto the renderer BEFORE
     * the rebuild test below, or the first corridor is built for the wrong
     * month and stays that way until the player drives 20 m. */
    var wantMonth = state.month || this.month || 1;
    var wantSeed = (state.seed || this.seed || 1) >>> 0;
    if (wantMonth !== this.month || wantSeed !== this.seed) {
      this.month = wantMonth;
      this.seed = wantSeed;
      this.baseStation = -99999;      // the ice moved; rebuild the corridor
    }
    /* ---- WHAT TIME IT IS -------------------------------------------------
     *
     * One number, computed once, read by the sun, the sky, the fog, every
     * headlamp on the road and every flare on the shoulder. Before this the
     * game had no time of day at all and `night` was faked from the month.
     * See daylight.js. */
    if (global.AidDaylight) {
      var hr = state.hour === undefined ? 14 : state.hour;
      var mo = state.month || this.month || 7;
      this.lightLevel = global.AidDaylight.levelFor(hr, mo);
      this.dayPhase = global.AidDaylight.phaseName(hr, mo);
      this.lamps = global.AidDaylight.lamps(this.lightLevel, this.wx);
      state.lightLevel = this.lightLevel;
      state.dayPhase = this.dayPhase;

      /* THE SUN ITSELF. Its height follows the real elevation, so at dusk it
       * rakes along the road and at night it is gone -- and the ambient falls
       * with it rather than the world simply going grey. */
      var el = global.AidDaylight.elevation(hr, mo);
      var L = this.lightLevel;
      this.sun.intensity = 0.10 + 1.15 * L;
      this.sun.position.set(-0.4, Math.max(0.06, Math.sin(el * Math.PI / 180)),
                            0.55);
      /* a low sun is orange; a high one is white; night is a cold moon */
      var warm = L > 0.02 && el < 12;
      this.sun.color.setHex(warm ? 0xffc98a : (L < 0.02 ? 0x9fb0d8 : 0xffffff));
      this.amb.intensity = 0.14 + 0.72 * L;

      /* ---- THE SKY AND WHAT IT PUTS ON THE GROUND -----------------------
       *
       * The palette is decided in daylight.js; this is where it is spent. The
       * important part is that the FOG TAKES THE HORIZON COLOUR rather than a
       * darkened era constant. Distant terrain fades into whatever the sky is
       * doing at the horizon, which is what atmosphere physically does, and it
       * is the difference between hills that recede and hills that look
       * pasted onto a backdrop. */
      if (global.AidDaylight.sky) {
        var day = Math.floor((state.distance || 0) / 40000) + (mo * 31) +
                  Math.floor(hr);
        var P = global.AidDaylight.sky(hr, mo, this.wx, day);
        this.skyPal = P;
        var U = this.sky.material.uniforms;
        U.top.value.setHex(P.top);
        U.mid.value.setHex(P.mid);
        U.bot.value.setHex(P.bot);
        U.glowC.value.setHex(P.glow);
        U.glowAmt.value = P.glowAmt;
        U.sunDir.value.copy(this.sun.position).normalize();

        if (this.scene.fog) {
          this.scene.fog.color.setHex(P.bot);
          /* and the fog is pulled a little toward the glow, because the haze
           * ahead of you at sunset genuinely is that colour */
          if (P.glowAmt > 0.2) {
            this._glowC = this._glowC || new T.Color();
            this._glowC.setHex(P.glow);
            this.scene.fog.color.lerp(this._glowC, P.glowAmt * 0.30);
          }
          this.gl.setClearColor(this.scene.fog.color, 1);
        }

        /* ALPENGLOW. The sun is under the horizon for the road but still on
         * the summits, so the only light left is bounced and it is pink. The
         * sun lamp is kept barely alive and turned that colour, which lights
         * the high terrain and leaves the valley in blue shadow -- exactly
         * because the valley geometry is below the ridge and shadowed by it. */
        if (P.alpenglow > 0.02) {
          this.sun.color.setHex(
            global.AidDaylight.lerpHex(0xffc98a, 0xff8f9e, P.alpenglow));
          this.sun.intensity = Math.max(this.sun.intensity,
                                        0.22 + 0.40 * P.alpenglow);
          this.sun.position.set(-0.55, 0.10 + 0.05 * P.alpenglow, 0.62);
        }

        /* THE WINDOWS COME ON. Emission is zero in daylight and full after
         * dusk, with the crossover through twilight rather than a switch --
         * because a real city lights up gradually as the offices notice.
         * Fog makes the glow BLOOM rather than hiding it, which is what a lit
         * building genuinely does in murk and is most of why a foggy city
         * reads as a city at all. */
        if (this._cityMat && this._cityMat.glass) {
          var wxf = (this.wx && this.wx.fog) || 0;
          var dark = 1 - Math.min(1, L / 0.42);
          this._cityMat.glass.emissiveIntensity =
            dark * (0.85 + wxf * 0.45);
        }

        /* OVERCAST IS BRIGHT -- see the note in daylight.js. A flat white deck
         * scatters from the whole hemisphere, so the ambient goes UP under
         * cloud even though the sun goes down, and the world stops being drab
         * on exactly the days it used to be drabbest. */
        if (P.overcast > 0.05 && L > 0.10) {
          this.amb.intensity += 0.34 * P.overcast * L;
          this.sun.intensity *= (1 - 0.55 * P.overcast);
        }
      }
    }

    /* THE CROSS-SECTION IS BUILT IN THE TRAVEL FRAME, so the road builder has
     * to know which way we are pointed BEFORE it runs. See rebuildRoad. */
    var dirNow = state.dir || 1;
    if (dirNow !== this.dirNow) { this.dirNow = dirNow; this.baseStation = -99999; }

    var station = Math.floor(state.distance / t.step);
    if (station !== this.baseStation) this.rebuild(station);
    dt = dt || 0.016;

    /* the interchange exists only while a turnaround does; it is cheap to ask
     * and it tears itself down the moment the manoeuvre completes */
    this.rebuildInterchange(state);
    /* and the deer, which exist only while a crossing does */
    this.rebuildDeer(state);
    this.rebuildDriveways(state, dt);
    this.updateStopCars(state, dt);
    this.rebuildLamps(state);
    this.updateRiverLook();
    this.rebuildSideRoads(state);
    this.rebuildAircraft(state, dt);
    this.rebuildHeliOff(state, dt);
    this.rebuildPowerhouse(state);
    /* and somebody else's call, which exists only while one is running */
    this.rebuildEvent(state, dt);
    /* the last mile is a property of the RUN, not of the road, so it is
     * carried onto the renderer before the city is built from it */
    this.approach = state.approach || null;
    /* Flight flag before rebuildCity so TRACK_WATER uses helo reach (42 km). */
    this._isFlight = !!(state.phase === 'FLIGHT') || !!(state.flight) ||
                     !!(state.alt && state.alt > 2);
    /* the ramp is carried the same way, with the direction of travel baked in
     * so the arc runs the way the rig is going */
    this.exiting = state.exiting || null;
    if (this.exiting) this.exiting.dirSign = state.dir || 1;
    /* rebuildRoad needs the width game.js just handed the kernel, and it is
     * called from two places that do not both have `state` in scope */
    this._gs = state;
    var wantForce = (this._approachWas !== !!state.approach) ||
                    (this._exitWas !== !!state.exiting) ||
                    (this._flightWas !== this._isFlight) ||
                    /* the FS pinch begins and ends mid-stage, so the mesh has
                     * to be rebuilt at the boundary or the drawn road keeps
                     * the width it had when the last station ticked */
                    (this._fsHazWas !== (state.fsHazard || null));
    this._fsHazWas = state.fsHazard || null;
    this._flightWas = this._isFlight;
    /* Entering/leaving city last mile must rebuild the ROAD MESH too —
     * otherwise you keep driving six-lane I-5 asphalt under street furniture. */
    if (wantForce) {
      try { this.rebuildRoad(this.rowStart, this.rows); } catch (eR) {}
    }
    this.rebuildCity(station, AHEAD, wantForce);
    this._approachWas = !!state.approach;
    this._exitWas = !!state.exiting;

    /* Direction of travel. Everything below has to respect it or the game
     * looks at itself: climbing, "behind" is the other way round. */
    var dir = state.dir || 1;
    var facing = dir < 0 ? Math.PI : 0;

    /* TRAVEL FRAME -> TRACK FRAME. This is the missing sign, and it is the
     * root cause of BOTH of Douglas's playtest faults on the climb to the ski
     * lodge: "the road signage was inverted in lettering because it was
     * showing the back sides", and "critically the player's input with left
     * and right arrows was inverted".
     *
     * The kernel works in the frame of the DRIVER: lateral + means left of
     * travel, steer + means steer left. The renderer places things against
     * the track's left normal, which is defined by INCREASING station. Those
     * two frames agree when descending and are mirror images when climbing.
     *
     * game.js already flips curvature, grade and bank by dir for exactly this
     * reason -- "one sign carries all three" -- but lateral was never flipped,
     * so on every uphill mission the ambulance sat on the wrong side of the
     * road, steered the wrong way, and drove past the backs of the signs.
     *
     * One multiply fixes the lot. Everything below uses `lat`, never
     * state.lateral, so the conversion cannot be half-applied again. */
    var lat = state.lateral * dir;

    /* ---- THE TURNAROUND -----------------------------------------------
     *
     * While the manoeuvre is running the rig is not on the freeway: it is on
     * the ramp, or on the road that crosses it. `G.turn.lat` is how far out
     * along the ramp it has swung and `G.turn.cross` is how far it has driven
     * along the crossroad, and both are added to the ordinary placement so
     * the camera, the shadow and the sound all follow it without any of them
     * needing to know a manoeuvre exists.
     *
     * The crossroad axis is the road's own left normal at the exit station,
     * which is by construction perpendicular to the freeway -- so "across the
     * overpass" really is across it. */
    var TU = state.turn;
    var effLat = lat;
    if (TU && TU.leg >= 0) effLat = lat + TU.lat * dir;

    /* ---- DOWN THE OFF-RAMP ------------------------------------------------
     * The exit sweeps the rig off the carriageway and, on a ramp that
     * genuinely curves, lifts it as well -- First Hill is well above the
     * freeway it is reached from. `curve` is what the ramp pavement below is
     * bent by, so the rig and its road stay together. */
    var EX = state.exiting;
    var exLift = 0;
    if (EX && EX.leg >= 0) {
      effLat += EX.lat * dir;
      exLift = EX.lift || 0;
    }
    /* and the mirror: joining a freeway, the rig starts out on the ramp and
     * closes onto the carriageway as it accelerates */
    var ON = state.onramp;
    if (ON) effLat += ON.lat * dir;

    var p = this.posAtMetres(state.distance, effLat, _p);
    if (TU && TU.leg >= 0 && TU.cross) {
      /* forward along the crossroad = the freeway's own left normal */
      p.x += Math.cos(p.head) * 0 - Math.sin(p.head) * TU.cross;
      p.z += -Math.cos(p.head) * TU.cross;
      /* and up onto the deck: an overpass clears the freeway by about 5 m */
      var lift = Math.sin(Math.min(1, TU.cross / 150) * Math.PI) * 5.4;
      p.y += TU.divided ? lift : 0;
    }
    /* ---- IN THE AIR --------------------------------------------------------
     * A flight leg maps the aircraft onto the corridor it is flying down (see
     * the long note in game.js), so the placement above is already correct in
     * plan -- what is missing is the height. `state.alt` is metres above the
     * road, straight out of the kernel's model. */
    if (state.alt) p.y += state.alt;
    if (exLift) p.y += exLift;

    /* THE RIG'S OWN LAMPS. It is the one vehicle whose lights the player is
     * looking down, so it takes the same model as everybody else rather than
     * a special case -- and on a night run down the mountain the beam in the
     * fog IS the game. */
    if (global.AidCars.setLights && this.rig) {
      global.AidCars.setLights(this.rig, this.lightLevel === undefined
                                          ? 1 : this.lightLevel, this.wx);
    }

    /* FLIGHT RIG — swap ambulance for chopper while airborne. */
    var flyingNow = !!(state.alt && state.alt > 0.4) ||
                    !!(state.phase === 'FLIGHT') || !!(state.flight);
    var afIdx = (state.flight && state.flight.airframe !== undefined)
      ? state.flight.airframe
      : (global.AidChoppers
         ? global.AidChoppers.forYear((this.era && this.era.year) || 2020, false)
         : 3);
    this.ensureFlightRig(flyingNow, afIdx);

    this.rig.position.set(p.x, p.y + 0.05, p.z);
    this.turnState = TU || null;
    this.flying = flyingNow;
    /* THE SIGN.
     *
     * track.x/y are integrated as x += sin(ang)*step, y += cos(ang)*step, so
     * forward is (sin ang, cos ang). Three.js rotation.y = t sends local +Z to
     * (sin t, cos t), and the meshes are built nose-on-+Z. So rotation.y must
     * be +head. It was -head, which the render harness measures at 161 degrees
     * of error — the rig was pointing very nearly backwards, and since the
     * heading accumulates across the whole 349-degree sweep of the road the
     * error grew as you descended. That is Douglas's "running sideways". */
    this.rig.rotation.y = p.head + facing + state.yaw * 0.35 * dir;
    /* helicopter bank from the kernel; road rig uses surface bank */
    if (this._rigIsHeli) {
      var hBank = (state.heliBank !== undefined) ? state.heliBank : 0;
      this.rig.rotation.z = -hBank * 1.1 - state.yaw * 0.08;
      this.rig.rotation.x = Math.max(-0.35, Math.min(0.35,
        -((state.climb || 0) * 0.04) + ((state.speed || 0) > 0 ? 0.04 : -0.02)));
      if (global.AidChoppers && global.AidChoppers.animate) {
        var load = Math.min(1, 0.4 + Math.abs(state.climb || 0) * 0.08 +
                             Math.abs(state.speed || 0) / 60 * 0.4);
        global.AidChoppers.animate(this.rig, Math.min(0.05, dt || 0.016), load);
      }
    } else {
      this.rig.rotation.z = -p.bank * 1.2 * dir - state.yaw * 0.10;
    }

    /* THE RIG ROCKS ON ITS SUSPENSION. Douglas: "does the shake mean the
     * ambulance very slightly wobbles on its tires?"
     *
     * It should, and it must NOT use the camera's numbers. A blast wave hits
     * the chassis as an impulse, and what you then watch is the SPRINGS
     * answering it -- which is a much slower, softer motion than the jolt
     * through the camera mount. A tall box ambulance on soft springs rolls at
     * something like 1.5 Hz, so this runs at a fraction of the camera's rate
     * and lags behind it.
     *
     * Roll dominates, pitch is about half, and the whole thing is tiny -- a
     * couple of degrees at the very most. The rig settles a moment AFTER the
     * camera has stopped, which is the detail that makes it read as a vehicle
     * on springs rather than as the whole scene vibrating.
     *
     * DIRT / FS (Hannegan): sustained washboard bounce — bigger pitch and
     * vertical hop so the box reads as being thrown around on corrugation. */
    var blastShake = (this.sceneKit && this.sceneKit.shake > 0)
      ? this.sceneKit.shake : 0;
    if (this.roadBlasts) {
      var rb = this.roadBlasts.maxShake();
      if (rb > blastShake) blastShake = rb;
    }
    var dirtShake = Math.min(1.4, state.roadShake || 0);
    if (blastShake > 0 || dirtShake > 0.04) {
      var rk = blastShake;
      var rt = (this._shakeT || 0);
      /* squared for the fast fall-off, then eased so the springs keep going
       * a little after the overpressure has passed */
      var rAmp = 0.055 * rk * Math.sqrt(rk + 0.15);
      /* dirt: continuous high-frequency chassis thrash (not blast decay) */
      var dAmp = 0.07 * dirtShake * (0.55 + dirtShake * 0.45);
      var dt2 = (this._dirtShakeT = (this._dirtShakeT || 0) + (dt || 0.016)) * 28;
      this.rig.rotation.z += Math.sin(rt * 9.4) * rAmp
                           + Math.sin(dt2 * 1.1) * dAmp * 1.15;
      this.rig.rotation.x = Math.sin(rt * 7.1 + 0.9) * rAmp * 0.5
                          + Math.sin(dt2 * 1.35 + 0.7) * dAmp * 1.4;
      /* and it squats / hops on the washboard */
      this.rig.position.y += Math.sin(rt * 8.2 + 2.0) * rAmp * 0.30
                           + Math.abs(Math.sin(dt2 * 1.55)) * dAmp * 0.55;
    } else if (this.rig.rotation.x) {
      this.rig.rotation.x = 0;
    }

    // OutRun camera: low, behind, leaning out of the corner a little. Sampled
    // continuously, then lagged so it trails the rig instead of being welded
    // to it — the lag is what makes a corner read as a corner.
    /* The rig has to read as YOU, not as a vehicle you are following.
     *
     * The camera used to track only 55% of the player's lateral position, so
     * whenever you moved across the road the ambulance slid sideways out from
     * under the camera by the other 45% — up to about three metres of drift,
     * which is exactly the "sliding away from me instead of being me" feeling.
     * OutRun keeps the car near the centre of the screen and slides the ROAD.
     * Track nearly all of the lateral, and let a small yaw term supply the
     * lean without stealing the anchor. */
    var V = VIEWS[this.viewMode % VIEWS.length];
    /* Cockpit and bumper sit inside or in front of the bodywork, so the rig
     * would fill the lens. Everywhere else you should see your own ambulance —
     * including the rear view, where seeing it is the whole point. */
    this.rig.visible = !V.hideRig;
    if (this.camera.fov !== V.fov) {
      this.camera.fov = V.fov;
      this.camera.updateProjectionMatrix();
    }

    var camLat = lat * V.latK - state.yaw * V.yawK + (V.side || 0) * dir;
    var back = V.back + Math.min(6.0, state.speed * V.bspd);
    /* Behind is behind THE RIG, not behind the milepost. On a climb the
     * player travels toward decreasing distance, so subtracting `back`
     * put the camera up the road in front, staring back down at the
     * ambulance as it drove at the lens. Multiply by the direction and the
     * chase view is a chase view whichever way the road runs — which is the
     * whole point of OutRun's camera. */
    var c = this.posAtMetres(state.distance - back * dir, camLat, _c);

    /* STRAIGHTEN THE CAMERA BEHIND THE RIG ON A TIGHT RADIUS.
     *
     * This is the real cause of Douglas's "we would radically camera out so
     * hard that I didn't see the vehicle anymore" on the switchbacks above
     * MP 46. Placing the camera `back` metres ALONG THE ROAD is correct on
     * anything straight, and wrong on a hairpin: 8-15 m of road up there turns
     * through most of a right angle, so the camera ends up round the PREVIOUS
     * bend, looking across the inside of the corner with the ambulance off to
     * one side. Shortening the look target cannot rescue that — measured on
     * the 40 tightest stations of the real track, the rig still ended up 83
     * degrees off axis.
     *
     * So on tight radii, slide the camera off the road's arc and onto a
     * straight line directly behind the rig's own heading, which is what a
     * real chase camera does. Blended by how much the road actually bends over
     * the trail distance, so straight road is completely unaffected and the
     * OutRun feel is untouched.
     *
     * Measured over the same 40 stations: 83 degrees worst case becomes 56,
     * and with the framing guard below the rig never leaves the frame. */
    var camBend = p.head - c.head;
    while (camBend > Math.PI) camBend -= 2 * Math.PI;
    while (camBend < -Math.PI) camBend += 2 * Math.PI;
    var straighten = Math.min(1, Math.abs(camBend) / 0.50);
    if (straighten > 0) {
      var fwd = p.head + facing;
      c.x += (p.x - Math.sin(fwd) * back - c.x) * straighten;
      c.z += (p.z - Math.cos(fwd) * back - c.z) * straighten;
    }

    var camY = c.y + V.h + Math.min(1.4, state.speed * V.hspd);
    /* In the air the camera rides with the aircraft — chase from slightly
     * above and behind the disc, not stuck on the road surface. */
    if (state.alt) camY += state.alt + (this._rigIsHeli ? 4.5 : 0);
    /* The v1.93 hairpin straightening slides the camera OFF the road's arc on
     * tight radii, which on a switchback can put it inside the inside bank.
     * Keep it above whatever the ground is doing where it actually ended up. */
    var camGround = c.y + t.groundAt(
      Math.max(0, Math.min(t.count - 1, (state.distance - back * dir) / t.step)),
      camLat);
    if (state.alt) camGround += state.alt;
    if (camY < camGround + 1.2) camY = camGround + 1.2;

    /* ---- THE SIGHTLINE ------------------------------------------------------
     *
     * Douglas, still: "above milepost 46 we still have the problem where the
     * mountainside goes over the top of the ambulance and obscures view of the
     * road ... I would believe you if you told me you partially have fixed it
     * several times but it's still a nuisance moderately."
     *
     * He is right on both counts, and the reason the earlier fixes only got
     * part of it is that they were all aimed at the wrong point. The bench and
     * the cut lower the ground BESIDE the road. The clamp above lifts the
     * camera when the camera itself is buried. Neither of them looks at the
     * ground BETWEEN the camera and the rig -- and that is the ground that
     * actually does the obscuring.
     *
     * On a descending switchback the camera sits back and above; the inside
     * bank of the corner rises between the two, and the ambulance disappears
     * behind a hillside that is nowhere near either endpoint. Lowering the
     * terrain further would fix it by flattening the mountain, which is the
     * thing Douglas explicitly did not want.
     *
     * So sample the ground along the sightline and lift the camera over the
     * worst of it. Four samples is enough -- the terrain is a 20 m polyline
     * and cannot hide a spike between them -- and it costs four lookups a
     * frame against a rebuild that costs thousands.
     *
     * The lift is capped. A camera that climbs without limit to clear a cliff
     * ends up looking down at the roof of the ambulance, which trades one bad
     * shot for another; past the cap the hillside simply wins that corner, as
     * it would if you were sitting in a helicopter behind a real ambulance on
     * a real switchback. */
    var SIGHT_SAMPLES = 4;
    var SIGHT_CLEAR = 1.6;          // metres of daylight over the ridge
    var SIGHT_MAX_LIFT = 9.0;       // never crane so high we stare at the roof
    var sightLift = 0;
    for (var sg = 1; sg <= SIGHT_SAMPLES; sg++) {
      var f2 = sg / (SIGHT_SAMPLES + 1);
      /* walk from the camera's station toward the rig's */
      var sSt = (state.distance - back * dir * (1 - f2)) / t.step;
      sSt = Math.max(0, Math.min(t.count - 1, sSt));
      var sLat = camLat * (1 - f2) + lat * f2;
      var sGround = t.groundAt(sSt, sLat);
      /* the height of the road at that station, plus how far the ground sits
       * above it -- the same frame the camera height is measured in */
      var need = c.y + sGround + SIGHT_CLEAR;
      if (need > camY + sightLift) sightLift = need - camY;
    }
    if (sightLift > 0) {
      if (sightLift > SIGHT_MAX_LIFT) sightLift = SIGHT_MAX_LIFT;
      camY += sightLift;
    }

    if (!this._camInit) {
      this.camera.position.set(c.x, camY, c.z);
      this._camInit = true;
    } else {
      // frame-rate independent exponential follow
      var k = 1 - Math.exp(-12 * dt);
      this.camera.position.x += (c.x - this.camera.position.x) * k;
      this.camera.position.y += (camY - this.camera.position.y) * k;
      this.camera.position.z += (c.z - this.camera.position.z) * k;
    }

    var lookAhead = (46 + Math.min(70, state.speed * 2.1)) * (V.laK || 1);
    /* AND THE SAME SIGN AGAIN, on the look target.
     *
     * The camera POSITION was corrected for direction of travel; this line was
     * not, and it is the other half of the same fact. Climbing, the player
     * moves toward DECREASING distance, so "ahead" is `distance - lookAhead`.
     * Adding it unconditionally put the look target up the road behind the
     * ambulance — so on every uphill mission the camera sat correctly behind
     * the rig and then turned round and stared back down the mountain. That is
     * Douglas's "it is incorrectly giving a rear view as I drive" from
     * Glacier fire hall at MP 34 upward.
     *
     * Multiplying by dir is the whole fix, and harness_render.mjs now asserts
     * that the look target leads the rig in BOTH directions of travel so this
     * cannot be half-fixed a third time. */
    var a = this.posAtMetres(state.distance + lookAhead * dir * V.look,
                             lat * 0.25, _a);

    /* KEEP THE VEHICLE IN FRAME.
     *
     * Douglas: "in very tight turning up near the ski area we would radically
     * camera out so hard that I didn't see the vehicle anymore."
     *
     * Two things cause that, and both only bite on a genuine hairpin:
     *
     *  1. The look target is 46-116 m up the road. On the switchbacks above
     *     MP 46 the road turns through most of a right angle in that distance,
     *     so the camera aims at a piece of road that is nowhere near the
     *     direction the ambulance is pointing, and the ambulance leaves the
     *     side of the frame.
     *  2. The camera sits `back` metres along the road behind the rig. On a
     *     tight enough radius that puts it round the PREVIOUS bend.
     *
     * Fix (1) by measuring how far the road actually turns between here and
     * the target and pulling the target in until the bend is bearable. This is
     * what a real chase camera does — you look into the corner, not through
     * the mountain. */
    var bend = a.head - p.head;
    while (bend > Math.PI) bend -= 2 * Math.PI;
    while (bend < -Math.PI) bend += 2 * Math.PI;
    var BEND_MAX = 0.45;                     // ~26 degrees of road per look
    if (Math.abs(bend) > BEND_MAX) {
      var shrunk = Math.max(14, lookAhead * (BEND_MAX / Math.abs(bend)));
      a = this.posAtMetres(state.distance + shrunk * dir * V.look,
                           lat * 0.25, _a);
    }

    /* Fix (2) with a hard guarantee rather than a tuning value: if the angle
     * between "camera to look target" and "camera to the ambulance" opens past
     * FRAME_MAX, swing the target back toward the ambulance until it does not.
     * The vertical FOV is 66 degrees in CHASE, so half of it is 33; holding
     * the rig inside 24 degrees of the axis keeps it comfortably on screen at
     * any aspect ratio the player's window happens to be.
     *
     * This runs in every view, so no future camera can lose the vehicle. */
    if (!V.hideRig) {
      var cx = this.camera.position.x, cz = this.camera.position.z;
      var rx = p.x - cx, rz = p.z - cz;
      var lx = a.x - cx, lz = a.z - cz;
      var rl = Math.sqrt(rx * rx + rz * rz) || 1;
      var ll = Math.sqrt(lx * lx + lz * lz) || 1;
      var dot = (rx * lx + rz * lz) / (rl * ll);
      var FRAME_MAX = 0.9135;                // cos(24 degrees)
      if (dot < FRAME_MAX) {
        /* blend the target toward the bearing of the rig; continuous, so it
         * settles within a couple of frames instead of snapping */
        var bl = Math.min(0.85, (FRAME_MAX - dot) * 1.6);
        a.x += (cx + (rx / rl) * ll - a.x) * bl;
        a.z += (cz + (rz / rl) * ll - a.z) * bl;
      }
    }
    if (!this._look) this._look = { x: a.x, y: a.y + 1.5, z: a.z };
    var lk = 1 - Math.exp(-9 * dt);
    this._look.x += (a.x - this._look.x) * lk;
    this._look.y += ((a.y + 1.5) - this._look.y) * lk;
    this._look.z += (a.z - this._look.z) * lk;
    /* THE BLAST SHAKE. Applied AFTER the camera is placed and aimed, as a
     * small offset on the camera itself rather than on the rig -- the world
     * did not move, the observer did.
     *
     * Deliberately gentle and deliberately short. Capped at a few centimetres
     * and decayed inside half a second: a violent jolt is disorienting, it is
     * unkind to anyone motion-sensitive, and it hides the road at precisely
     * the moment the player has to drive past a burning car. Two
     * incommensurable frequencies so it reads as a thump passing through the
     * chassis rather than as a vibrating cartoon. */
    var camShake = (this.sceneKit && this.sceneKit.shake > 0)
      ? this.sceneKit.shake : 0;
    if (this.roadBlasts) {
      var rbs = this.roadBlasts.maxShake();
      if (rbs > camShake) camShake = rbs;
    }
    if (camShake > 0) {
      var sk = camShake;
      var st2 = (this._shakeT = (this._shakeT || 0) + dt) * 46;
      var amp = 0.16 * sk * sk;          // squared: it falls away fast
      this.camera.position.x += Math.sin(st2) * amp;
      this.camera.position.y += Math.sin(st2 * 1.63 + 1.1) * amp * 0.8;
      this.camera.position.z += Math.cos(st2 * 0.87) * amp * 0.5;
    }
    /* DIRT ROAD SHAKE (Hannegan / FS) — sustained screen thrash while rolling.
     * Stronger vertical component so washboard reads as bouncing, not a side
     * vibration. Caps keep it playable (not vomit-inducing). */
    var dirtCam = Math.min(1.35, state.roadShake || 0);
    if (dirtCam > 0.05) {
      var st3 = (this._dirtShakeT || 0) * 42;
      var damp = 0.20 * dirtCam;          // linear, not squared — stays on
      this.camera.position.x += Math.sin(st3) * damp * 0.85;
      this.camera.position.y += Math.sin(st3 * 1.71 + 0.4) * damp * 1.25;
      this.camera.position.z += Math.cos(st3 * 0.91) * damp * 0.55;
      /* look target wobbles slightly so the horizon judders with the cab */
      if (this._look) {
        this._look.y += Math.sin(st3 * 1.3 + 1.2) * damp * 0.35;
      }
    }
    this.camera.lookAt(this._look.x, this._look.y, this._look.z);

    this.sky.position.copy(this.camera.position);

    // traffic
    var k = global.AidKernel.api;
    var n = k.ac_traffic_count();
    for (var c = 0; c < this.cars.length; c++) {
      this.syncCarKind(c);
      var car = this.cars[c];
      /* lamps follow the light and the weather, not the clock: a vehicle in
       * fog runs its lights at noon, which is most of what fog looks like */
      if (car && global.AidCars.setLights) {
        global.AidCars.setLights(car, this.lightLevel === undefined
                                        ? 1 : this.lightLevel, this.wx);
      }
      if (c >= n) { car.visible = false; continue; }
      // the kernel works in a signed coordinate (distance * dir); map back
      var cs = k.ac_traffic_s(c) * dir;
      /* traffic lateral is in the same travel frame as the rig's */
      var clat = k.ac_traffic_lat(c) * dir;

      /* A FREEWAY HAS NO ONCOMING TRAFFIC IN YOUR CARRIAGEWAY.
       *
       * Douglas on the Vancouver run: "the cars were incorrectly oncoming
       * traffic on the left when in a full freeway they would all be going the
       * same direction on all 4-6 lanes."
       *
       * Exactly right, and the kernel cannot know it -- the traffic model is
       * built for a two-lane road, it ships as prebuilt wasm, and there is no
       * compiler here. So the correction is made where the cars are PLACED:
       * anything the kernel marked as opposing is moved bodily across the
       * median onto the far carriageway, where it belongs and where it makes
       * the divided road look occupied instead of derelict. Your own side then
       * carries only same-direction traffic, spread across its three lanes.
       *
       * Nothing about the collision model changes: the kernel still owns the
       * lateral it gave these cars, and it never puts an opposing car in your
       * lane on a road it thinks is two lanes wide. */
      /* ---- NOTHING IS RELOCATED HERE ANY MORE -----------------------------
       *
       * This block used to move opposing cars bodily across the median for
       * DISPLAY ONLY, and left the kernel colliding against the position it
       * had given them. That is the invisible collision Douglas reported on
       * the freeways: the car you hit and the car you could see were thirty
       * metres apart, and neither of them was wrong on its own terms.
       *
       * The lane assignment now happens in game.js BEFORE the collision test
       * and is written back through ac_traffic_set_lat, so `clat` above is
       * already the real, collided, single-source position. This function
       * draws what it is given. `farSide` survives only as a readout for the
       * headlight and taillight logic below. */
      var farSide = false;
      if (t.divided) {
        /* ONCOMING (beh 4) OR clearly negative speed = far carriageway.
         * Must agree with game.js lane placement so lamps face correctly. */
        var withPl = k.ac_traffic_behaviour(c) !== 4 &&
                     !(k.ac_traffic_speed(c) < -1.0);
        farSide = !withPl;
      }
      /* ---- NOTHING COLLIDABLE MAY BE INVISIBLE ---------------------------
       *
       * The other half of Douglas's invisible-collision report, and the half
       * that reaches the state routes as well as the freeways.
       *
       * The kernel collides with any car within 4.2 m along the road. These
       * two tests hid cars for reasons that have nothing to do with that: one
       * culls anything more than 60 m behind or past the draw distance, the
       * other culls anything whose station falls off either end of the
       * polyline. Near the ends of a stage -- the Artist Point hairpins, the
       * hospital approach, the border plaza -- the second one fires on cars
       * that are RIGHT BESIDE YOU, and the kernel goes on colliding with
       * them. You are shunted by a car that was culled for being at station
       * -3 while you sit at station 4.
       *
       * So the cull now has a floor: anything inside the collision window is
       * drawn no matter what either test thinks. If the game can hit it, the
       * player can see it. */
      var d = (cs - state.distance) * dir;
      var COLLIDABLE = 12;          // comfortably outside the kernel's 4.2 m
      var hittable = Math.abs(cs - state.distance) < COLLIDABLE;
      if (!hittable && (d < -60 || d > AHEAD * t.step)) {
        car.visible = false; continue;
      }
      if (!hittable && (cs < 0 || cs > t.length)) {
        car.visible = false; continue;
      }
      // continuous, like the camera — rounding these to a station made every
      // vehicle on the road stutter in 20 m jumps
      var w = this.posAtMetres(cs, clat, _t);
      car.visible = true;
      car.position.set(w.x, w.y + 0.05, w.z);
      /* WHICH WAY IS FORWARD -- and the two builders did not agree.
       *
       * AidCars.buildAmbulance puts the rig's REAR at -Z, so the hero vehicle
       * points +Z. AidCars.build lays a traffic car out hood-first from -Z, so
       * a traffic car points -Z. Nobody reconciled them, which means every
       * civilian vehicle in the game has been driving backwards since the
       * fleet was written -- Douglas spotted it in the player's own lane,
       * where a car pacing you nose-to-tail is unmistakable. In the oncoming
       * lane it reads as "a blocky car approaching" either way, which is
       * exactly why it survived this long.
       *
       * NOSE_FIX reconciles the model axes ONCE, here, rather than sprinkling
       * a bare Math.PI through the orientation maths where the next person
       * would have to re-derive what it was for.
       *
       * `facing` is the rig's own travel-frame term. A car moving WITH the
       * player takes it unchanged; one moving against it takes a half turn. */
      /* NOSE_FIX WAS MY MISTAKE, AND THIS IS THE CORRECTION.
       *
       * I concluded the two vehicle builders disagreed about which way is
       * forward, reasoning from where each puts its cab along the depth axis.
       * That was the wrong evidence. BOTH builders carve their front with
       * rakeNose(), which acts on the same end of that axis -- so the rig and
       * the traffic cars have always agreed, and the half-turn I added to
       * "fix" them is what turned every car on the road around.
       *
       * Left as a named constant of zero rather than deleted, because the
       * question "do these two builders share a nose axis?" is a real one that
       * will be asked again, and the answer belongs next to the code that
       * depends on it. If a future rig is ever modelled nose-first the other
       * way, this is where that gets reconciled -- once, here. */
      var NOSE_FIX = 0;
      /* Face with the player unless ONCOMING (beh 4). On a freeway every car
       * in your half shares your direction; the far half faces the other way. */
      var withPlayer = k.ac_traffic_behaviour
        ? (k.ac_traffic_behaviour(c) !== 4)
        : (k.ac_traffic_speed(c) >= 0);
      car.rotation.y = w.head + facing + NOSE_FIX + (withPlayer ? 0 : Math.PI);
    }

    /* HANNEGAN RUN (2026-09-18): the bandits, the interdiction vehicles, the
     * tracers, the debris and the pickups live in the road frame in
     * combat.js; they are posed here exactly as the traffic is. */
    if (global.AidCombat) this.drawCombat(state, facing);

    /* --- weather ----------------------------------------------------------
     * Assessed on the milepost the player is actually at, so the storm
     * changes as you descend -- snow at Austin Pass becoming rain by Maple
     * Falls is a real thing this road does on a single run, and now you can
     * watch it happen. Re-assessed a few times a second rather than per frame;
     * weather does not need 60 Hz. */
    if (this.weather) {
      /* FORCE THE FIRST ASSESSMENT. The timer below only fires after a quarter
       * second, so for the first dozen frames this.wx was undefined -- and
       * Weather.update() reads w.kind straight off it. That threw, on top of
       * the undeclared `e` on the same line, which is the second reason rain
       * and snow have never once appeared in this game. */
      this._wxT = (this._wxT || 0) + dt;
      if (!this.wx) this._wxT = 1.0;
      if (this._wxT > 0.25) {
        this._wxT = 0;
        /* THE FLICKER, and it was this line for want of a `var`.
         *
         * `e` was never declared in this function. Reading an undeclared name
         * throws a ReferenceError, and this block runs on a 0.25 s timer, so
         * the renderer threw FOUR TIMES A SECOND. main.js clears the 2D canvas
         * at the top of every frame and then draws the phase; the throw
         * unwound the frame in between, leaving the screen wiped. That is a
         * 4 Hz full-screen black flash -- right in the middle of the
         * photosensitive-seizure band, and present from the moment the title
         * screen loaded.
         *
         * The era is on the renderer, and it is set before any frame runs. */
        var e = this.era || {};
        var wmp = t.milepostAt(state.distance);
        var wst = Math.max(0, Math.min(t.count - 1,
                           Math.round(state.distance / t.step)));
        var welev = t.roadZ ? t.roadZ[wst] : 400;
        /* Difficulty index for high-FS storm/snow scaling (Hannegan / Church) */
        var diffIdx = 1;
        if (state.difficulty && global.AidGame && global.AidGame.DIFFICULTY) {
          var DD = global.AidGame.DIFFICULTY;
          for (var di = 0; di < DD.length; di++) {
            if (DD[di] === state.difficulty ||
                (state.difficulty.id && DD[di].id === state.difficulty.id)) {
              diffIdx = di; break;
            }
          }
        }
        /* Kept on the renderer because the snow-pack tick below runs EVERY
         * frame while this block only runs on a 0.25 s timer -- a `var`
         * declared in here is undefined on the frames in between. */
        this._diffIdx = diffIdx;
        this.wx = this.weather.assess(
          wmp, e.month || this.month || 1, welev, state.seed || 1,
          { stageId: t.id, diffIdx: diffIdx });
        this.weather.applyFog(this.scene, e, this.wx);
      }
      /* Snow pack accumulates every frame; when pack changes enough, rebuild
       * the road mesh so partial snow coverage shows up under the tires. */
      if (this.wx && this.weather.tickSnowPack) {
        var wst2 = Math.max(0, Math.min(t.count - 1,
                            Math.round(state.distance / t.step)));
        var welev2 = t.roadZ ? t.roadZ[wst2] : 400;
        var prevPack = this._lastSnowPack || 0;
        /* stageId + diffIdx so the pack agrees with the snow line assess()
         * used, and so an unplowed FS spur keeps what falls on it. */
        this.weather.tickSnowPack(dt, this.wx, welev2,
                                  this.month || (this.era && this.era.month) || 1,
                                  { stageId: t.id,
                                    diffIdx: this._diffIdx != null
                                           ? this._diffIdx : 1 });
        var packNow = this.wx.snowCover != null ? this.wx.snowCover
                    : (this.wx.snowPack || 0);
        /* ---- THE REBUILD STORM, AND WHY THIS IS RATE-LIMITED NOW ---------
         *
         * This used to rebuild the whole corridor whenever the pack moved by
         * 0.07, with no floor on how often. That was survivable while the
         * only roads that accumulated were ploughed highways, where the pack
         * crawls: the threshold was crossed every few seconds at worst.
         *
         * v6.57 made unplowed forest roads build pack about twice as fast
         * and gave them a residual floor, and on Hannegan that puts 0.07 of
         * pack on the road in a fraction of a second. So this fired
         * essentially EVERY FRAME: a full corridor rebuild plus a full prop
         * rebuild, sixty times a second, on the one road in the game that
         * also has the most furniture per kilometre.
         *
         * A rebuild several times a second is never correct at any pack
         * rate, so the fix is not "make Hannegan accumulate slower" -- that
         * would be tuning a symptom and would undo the feature. It is a
         * minimum interval plus hysteresis, which is what this always should
         * have had. Snow coverage is a visual; it does not need 60 Hz, for
         * exactly the reason the weather assessment above it does not. */
        this._packT = (this._packT || 0) + dt;
        if (Math.abs(packNow - prevPack) > 0.10 && this._packT > 0.75) {
          this._packT = 0;
          this._lastSnowPack = packNow;
          /* force corridor/road rebuild on next station tick */
          this.baseStation = -99999;
          if (this.propBase !== undefined) this.propBase = undefined;
        }
      }
      /* HAZMAT / miasma cloud — temporary vision bite on top of weather fog */
      var mf = state.miasmaFog || 0;
      if (mf > 0.04 && this.scene.fog) {
        var far0 = this.scene.fog.far;
        this.scene.fog.far = Math.max(40, far0 * (1 - mf * 0.62));
        this.scene.fog.near = Math.min(this.scene.fog.near, this.scene.fog.far * 0.25);
        /* tint by cloud class */
        var tint = 0xa0b080;
        var mk = state.miasmaKind || '';
        if (mk === 'udmh') tint = 0x8fd84a;           /* rocket-fuel green */
        else if (mk === 'chlorine' || mk === 'pesticide') tint = 0xb8e060;
        else if (mk === 'ammonia') tint = 0xe8f0f4;
        else if (mk === 'h2s') tint = 0xc8c060;
        else if (mk === 'oil' || mk === 'diesel') tint = 0x2a2820;
        else if (mk === 'corrosive') tint = 0xd0d040;
        else if (mk === 'toxic') tint = 0x60a860;
        var fc = this.scene.fog.color;
        fc.r = fc.r * (1 - mf * 0.55) + ((tint >> 16) & 255) / 255 * mf * 0.55;
        fc.g = fc.g * (1 - mf * 0.55) + ((tint >> 8) & 255) / 255 * mf * 0.55;
        fc.b = fc.b * (1 - mf * 0.55) + (tint & 255) / 255 * mf * 0.55;
      }
      this.weather.update(dt, this.camera.position, state.speed,
                          p.head + facing, this.wx);

      /* THE FLASH. Applied to the fog and the sky rather than as an overlay
       * quad: lightning lights the WORLD, so brightening the two things that
       * define the world's colour reads far better than a white sheet over
       * the top of it -- and costs two colour writes instead of a draw call.
       *
       * Capped at 0.55 of the way to white. A full-white frame is exactly the
       * hazard this project already shipped once. */
      if (!WHITE_C) WHITE_C = new T.Color(0xffffff);
      var fl = this.weather.lightningStep(
        dt, this.wx, this.month || 1,
        (this.wx && this.wx.weatherMp != null)
          ? this.wx.weatherMp
          : t.milepostAt(state.distance),
        (this.month < 4 || this.month > 9));
      if (fl > 0.001) {
        var k2 = Math.min(0.55, fl * 0.55);
        if (this.scene.fog) {
          this._fogBase = this._fogBase || this.scene.fog.color.clone();
          this.scene.fog.color.copy(this._fogBase).lerp(WHITE_C, k2);
        }
        /* THE SKY IS A ShaderMaterial AND HAS NO .color.
         *
         * This read `this.sky.material.color.clone()`, and on a ShaderMaterial
         * that property does not exist -- so the first lightning strike of any
         * thunderstorm threw a TypeError out of the frame. It has been latent
         * since the sky became a shader; nothing hit it because the storm
         * class is rare and the throw looked like the 4 Hz flicker bug above.
         *
         * Flash the UNIFORMS instead. No base needs saving: the palette block
         * in update() rewrites all three stops from scratch every frame, so
         * the next frame restores them for free. */
        if (this.sky && this.sky.material.uniforms) {
          var SU = this.sky.material.uniforms;
          SU.top.value.lerp(WHITE_C, k2);
          SU.mid.value.lerp(WHITE_C, k2);
          SU.bot.value.lerp(WHITE_C, k2);
        }
      } else if (this._fogBase) {
        if (this.scene.fog) this.scene.fog.color.copy(this._fogBase);
        this._fogBase = null;
      }
    }

    /* THE FLARE TAPER.
     *
     * Laid only when something about the scene changes -- the milepost, the
     * direction, or whether there is anybody in the back -- and then merely
     * flickered per frame. A key string is compared rather than the parts, so
     * the common case is one string compare and no work at all.
     *
     * The two windows are the two ends of a scene and nothing between them:
     * driving up to it empty, or pulling away from it loaded. On any other
     * kind of run there is no scene on this road and no flares on it either. */
    if (this.flares) {
      var scM = state.sceneM;
      /* only on the scene's own road (2026-09-18, the roaming "flaming door") */
      var hasScene = (scM !== undefined && scM !== null && isFinite(scM)) &&
                     (!state.sceneStage || state.sceneStage === (t && t.id));
      if (hasScene) {
        var key = (scM | 0) + '|' + dir + '|' + (state.carrying ? 1 : 0) +
                  '|' + (t.id || '');
        if (key !== this.flares._key) {
          this.flares._key = key;
          this.flares.place(this, scM, dir, !!state.carrying,
                            t.roadClassAt ? t.roadClassAt(state.distance) : 0);
          if (this.sceneKit) {
            this.sceneKit.place(this, scM, dir, state.seed || 1,
                                (state.call && state.call.kind) || '');
          }
        }
        /* darkness is what makes them matter. Winter months up here are dark
         * at both ends of a shift, and the weather closes the rest in. */
        var mnth = this.month || 1;
        var dark = (mnth < 4 || mnth > 9) ||
                   (this.wx && this.wx.intensity > 0.45);
        /* THE FLARES, in the conditions they are actually burning in.
         * `dark` used to be derived from the MONTH. It is now the real light
         * level, and the weather goes with it -- a flare in fog has a huge
         * halo and almost no reach, which is the inversion that makes them
         * read correctly. See AidDaylight.flare(). */
        var fl = global.AidDaylight
          ? global.AidDaylight.flare(this.lightLevel === undefined
                                       ? 1 : this.lightLevel, this.wx)
          : null;
        this.flares.update(dt, this.camera.position,
                           this.lightLevel === undefined
                             ? dark : (1 - this.lightLevel), fl);
        if (this.sceneKit) this.sceneKit.update(dt, this.camera.position, dark);
      } else if (this.flares.active) {
        this.flares.hide();
        if (this.sceneKit) this.sceneKit.hide();
        this.flares._key = '';
      }
    }

    /* ROAD BLASTS — horror pile-ups / ice shunts on the live carriageway.
     * game.js queues into state.pendingBlasts; we spawn with the same fire
     * cluster + kaboom path as the scene kit secondary boom. */
    if (this.roadBlasts) {
      var pending = state.pendingBlasts;
      if (pending && pending.length) {
        for (var pbi = 0; pbi < pending.length; pbi++) {
          var pb = pending[pbi];
          if (!pb) continue;
          this.roadBlasts.spawn(this, pb.s, pb.lat, {
            size: pb.size,
            spill: pb.spill || 'gasoline',
            cargoId: pb.cargoId,
            patientRate: pb.patientRate,
            scoreBonus: pb.scoreBonus
          });
        }
        pending.length = 0;
      }
      var darkRoad = (this.lightLevel === undefined)
        ? ((this.month || 1) < 4 || (this.month || 1) > 9)
        : (1 - this.lightLevel) > 0.45;
      this.roadBlasts.update(dt, this.camera.position, darkRoad);
      /* published so game.step can insult the patient when the rig is inside
       * a fireball (G-force-like continuous load). */
      global.AidRender.live = this;
    }

    /* __aidDebug.skipDraw (2026-09-18): the probe's sim-boost steps the
     * world (streaming, blasts, combat pools) without paying swiftshader for
     * a raster of each sub-step. Never set by the game itself. */
    if (global.__aidDebug && global.__aidDebug.skipDraw) return;
    this.gl.render(this.scene, this.camera);

    /* --- the rear-view mirror ---------------------------------------------
     * An inset at the top of the screen, rendered from a second camera facing
     * back down the road. It is a rear CAMERA rather than a true mirror: a
     * real mirror flips left-for-right, and flipping the projection matrix
     * also reverses triangle winding, which would make every front-facing
     * surface in the scene disappear. Honest inset, no lie about the optics.
     *
     * Suppressed in REAR view, where it would show you the same thing twice.
     */
    if (this.mirror && V.look > 0) {
      var gl = this.gl;
      if (!this._vp) this._vp = new T.Vector2();
      gl.getSize(this._vp);
      var sw = this._vp.x, sh = this._vp.y;
      var mw = Math.round(Math.min(sw * 0.30, 420));
      var mh = Math.round(mw * 0.30);
      var mx = Math.round((sw - mw) / 2);
      var my = Math.round(sh - mh - Math.round(sh * 0.045));

      if (!this.mirrorCam) {
        this.mirrorCam = new T.PerspectiveCamera(62, mw / mh, 0.6, 2200);
      }
      this.mirrorCam.aspect = mw / mh;
      this.mirrorCam.updateProjectionMatrix();
      var mc = this.posAtMetres(state.distance + 1.2 * dir,
                                lat * 0.9, _c);
      this.mirrorCam.position.set(mc.x, mc.y + 2.5, mc.z);
      var mt = this.posAtMetres(state.distance - 70 * dir,
                                lat * 0.4, _a);
      this.mirrorCam.lookAt(mt.x, mt.y + 1.6, mt.z);

      /* WebGL's viewport origin is bottom-left, hence sh - mh - inset above.
       * autoClear off + an explicit depth clear keeps the main frame intact
       * while giving the inset its own depth range. */
      gl.autoClear = false;
      gl.setScissorTest(true);
      gl.setScissor(mx, my, mw, mh);
      gl.setViewport(mx, my, mw, mh);
      gl.clearDepth();
      gl.render(this.scene, this.mirrorCam);
      gl.setScissorTest(false);
      gl.setViewport(0, 0, sw, sh);
      gl.autoClear = true;
    }
  };

  /* HARD CUT when the world frame changes.
   *
   * Douglas playtest v6.29: after Nugent's north + redispatch (Skagit then
   * Vancouver) on Arcade/horror, chase camera sat overhead / sideways —
   * "all the views totally wrong". Root cause: stage change swaps the track's
   * ENU origin (posAtMetres world coords jump kilometres) but _camInit stayed
   * true and _look kept the previous look target, so the camera and aim lerped
   * for seconds across two different coordinate systems. cycleView already
   * snapped; requestStage did not. Call snapCamera on every track assign. */
  Renderer.prototype.snapCamera = function () {
    this._camInit = false;
    this._look = null;
  };

  /* Cycling wraps both ways so the player can back out of a view they did not
   * want without touring the whole list. */
  Renderer.prototype.cycleView = function (step) {
    var n = VIEWS.length;
    this.viewMode = (((this.viewMode || 0) + (step || 1)) % n + n) % n;
    this.snapCamera();      // do not lerp across a cut; snap to the new rig
    return VIEWS[this.viewMode].name;
  };

  Renderer.prototype.setView = function (i) {
    this.viewMode = ((i | 0) % VIEWS.length + VIEWS.length) % VIEWS.length;
    this.snapCamera();
    return VIEWS[this.viewMode].name;
  };

  Renderer.prototype.viewName = function () {
    return VIEWS[(this.viewMode || 0) % VIEWS.length].name;
  };

  Renderer.prototype.toggleMirror = function () {
    this.mirror = !this.mirror;
    return this.mirror;
  };

  Renderer.prototype.resize = function (w, h) {
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  /* DIV is published so game.js can tell the KERNEL how wide the road it just
   * drew actually is. One source of truth for the cross-section: the module
   * that lays the lanes out. */
  global.AidRender = { Renderer: Renderer, AHEAD: AHEAD, VIEWS: VIEWS,
                       DIV: DIV, lanesAt: lanesAt };
})(window);

