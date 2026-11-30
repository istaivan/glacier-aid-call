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

  function Renderer(canvas, track, era, rigIndex) {
    this.track = track;
    this.era = era;
    this.rigIndex = rigIndex || 0;
    this.baseStation = -99999;

    var r = new T.WebGLRenderer({
      canvas: canvas, antialias: true, powerPreference: 'high-performance'
    });
    r.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    this.gl = r;

    var scene = new T.Scene();
    this.scene = scene;
    this.camera = new T.PerspectiveCamera(66, 16 / 9, 0.6, 6000);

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
    this.applyEra(era);
  }

  // ---- sky ------------------------------------------------------------------
  Renderer.prototype.buildSky = function () {
    var g = new T.SphereGeometry(4200, 20, 12);
    var m = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false,
      uniforms: {
        top: { value: new T.Color(0x8fa9be) },
        bot: { value: new T.Color(0xd8d2c0) }
      },
      vertexShader:
        'varying float vY; void main(){ vY = normalize(position).y;' +
        'gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader:
        'uniform vec3 top; uniform vec3 bot; varying float vY;' +
        'void main(){ float t = clamp(vY*1.5+0.28, 0.0, 1.0);' +
        'gl_FragColor = vec4(mix(bot, top, t), 1.0); }'
    });
    this.sky = new T.Mesh(g, m);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  };

  // ---- terrain corridor -----------------------------------------------------
  Renderer.prototype.buildCorridor = function () {
    var lanes = this.track.offsets.length;
    var rows = AHEAD + BEHIND;
    var quads = (rows - 1) * (lanes - 1);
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

  // ---- road ribbon ----------------------------------------------------------
  Renderer.prototype.buildRoad = function () {
    var rows = AHEAD + BEHIND;
    // 4 strips: left shoulder, left lane, right lane, right shoulder
    var strips = 4;
    var verts = (rows - 1) * strips * 6;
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

    // centre line, drawn as its own thin ribbon so striping can change per era
    var lv = (rows - 1) * 2 * 6;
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
      var c = global.AidCars.build(T, i % 6, this.era);
      c.visible = false;
      this.cars.push(c);
      this.carGroup.add(c);
    }
  };

  Renderer.prototype.buildRig = function () {
    if (this.rig) this.scene.remove(this.rig);
    this.rig = global.AidCars.buildAmbulance(T, this.era, this.rigIndex || 0);
    this.scene.add(this.rig);
  };

  // ---- era ------------------------------------------------------------------
  Renderer.prototype.applyEra = function (era) {
    this.era = era;
    this.scene.fog = new T.Fog(era.fog, era.fogNear, era.fogFar);
    this.gl.setClearColor(era.fog, 1);
    this.sky.material.uniforms.top.value.setHex(era.sky);
    this.sky.material.uniforms.bot.value.setHex(era.horizon);
    this.amb.color.setHex(era.sky);
    this.buildRig();
    for (var i = 0; i < this.cars.length; i++) {
      this.carGroup.remove(this.cars[i]);
      this.cars[i] = global.AidCars.build(T, i % 6, era);
      this.cars[i].visible = false;
      this.carGroup.add(this.cars[i]);
    }
    this.baseStation = -99999;      // force a corridor rebuild with new colours
  };

  // ---- world position helpers -----------------------------------------------
  Renderer.prototype.worldAt = function (i, lateral, dz) {
    var t = this.track;
    var n = t.n, k = i < 0 ? 0 : (i > n - 1 ? n - 1 : i);
    var h = t.head[k];
    var nx = Math.cos(h), nz = -Math.sin(h);     // left normal in world XZ
    return {
      x: t.x[k] + nx * lateral,
      y: t.roadZ[k] + (dz || 0),
      z: t.y[k] + nz * lateral
    };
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

  // ---- the rebuild ----------------------------------------------------------
  Renderer.prototype.rebuild = function (station) {
    var t = this.track, off = t.offsets, lanes = off.length;
    var start = Math.max(0, station - BEHIND);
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
    function clampNearRoad(h, off) {
      var a = Math.abs(off);
      var lim = 0.15 + Math.max(0, a - 20) * 0.6;
      return h > lim ? lim : h;
    }

    function push(v, c) {
      P[p] = v.x; P[p + 1] = v.y; P[p + 2] = v.z;
      C[p] = c[0]; C[p + 1] = c[1]; C[p + 2] = c[2];
      p += 3;
    }

    for (i = 0; i < rows - 1; i++) {
      var i0 = start + i, i1 = i0 + 1;
      for (L = 0; L < lanes - 1; L++) {
        var oA = off[L], oB = off[L + 1];
        var hA0 = clampNearRoad(t.corridor[L][i0], oA);
        var hB0 = clampNearRoad(t.corridor[L + 1][i0], oB);
        var hA1 = clampNearRoad(t.corridor[L][i1], oA);
        var hB1 = clampNearRoad(t.corridor[L + 1][i1], oB);
        var v00 = this.worldAt(i0, oA, hA0);
        var v01 = this.worldAt(i0, oB, hB0);
        var v10 = this.worldAt(i1, oA, hA1);
        var v11 = this.worldAt(i1, oB, hB1);
        // one colour per quad keeps the facets honest and the look flat
        var mz = (v00.y + v11.y) * 0.5;
        var rel = (hA0 + hB0 + hA1 + hB1) * 0.25;
        this.groundColour(mz, rel, col);
        push(v00, col); push(v10, col); push(v11, col);
        push(v00, col); push(v11, col); push(v01, col);
      }
    }
    while (p < P.length) { P[p] = 0; C[p] = 0; p++; }
    this.terrain.geometry.attributes.position.needsUpdate = true;
    this.terrain.geometry.attributes.color.needsUpdate = true;
    this.terrain.geometry.computeVertexNormals();

    this.rebuildRoad(start, rows);
    this.rebuildProps(start, rows);
  };

  Renderer.prototype.rebuildRoad = function (start, rows) {
    var t = this.track, e = this.era;
    var half = e.roadWidth / 2, sh = 1.9;
    var edges = [-half - sh, -half, 0, half, half + sh];
    var P = this.roadPos, C = this.roadCol, p = 0;
    var asC = [((e.asphalt >> 16) & 255) / 255, ((e.asphalt >> 8) & 255) / 255,
               (e.asphalt & 255) / 255];
    var shC = [((e.shoulder >> 16) & 255) / 255, ((e.shoulder >> 8) & 255) / 255,
               (e.shoulder & 255) / 255];
    var i, s;

    function push(v, c) {
      P[p] = v.x; P[p + 1] = v.y; P[p + 2] = v.z;
      C[p] = c[0]; C[p + 1] = c[1]; C[p + 2] = c[2];
      p += 3;
    }

    for (i = 0; i < rows - 1; i++) {
      var i0 = start + i, i1 = i0 + 1;
      for (s = 0; s < 4; s++) {
        var c = (s === 0 || s === 3) ? shC : asC;
        var oA = edges[s], oB = edges[s + 1];
        // superelevation: the road surface tilts, the shoulders follow
        var bA = t.bank[i0] * oA, bB = t.bank[i0] * oB;
        var bA1 = t.bank[i1] * oA, bB1 = t.bank[i1] * oB;
        var v00 = this.worldAt(i0, oA, bA + 0.06);
        var v01 = this.worldAt(i0, oB, bB + 0.06);
        var v10 = this.worldAt(i1, oA, bA1 + 0.06);
        var v11 = this.worldAt(i1, oB, bB1 + 0.06);
        push(v00, c); push(v10, c); push(v11, c);
        push(v00, c); push(v11, c); push(v01, c);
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
    var W = 0.14, GAP = 0.12;
    var i;

    function push(v, c, alpha) {
      P[p] = v.x; P[p + 1] = v.y; P[p + 2] = v.z;
      C[p] = c[0]; C[p + 1] = c[1]; C[p + 2] = c[2];
      A[ai] = alpha;
      p += 3; ai += 1;
    }

    for (i = 0; i < rows - 1; i++) {
      var i0 = start + i, i1 = i0 + 1;
      var barrier = global.AidStriping.barrierAt(t, i0, e.year);
      // a broken line is on for 3 m in every 12 — at 20 m stations that reads
      // as a dash pattern without needing per-metre geometry
      var on = barrier ? 1 : ((i0 % 2 === 0) ? 1 : 0);
      var lanesOut = barrier && yellow ? 2 : 1;
      for (var k = 0; k < 2; k++) {
        var visible = (k === 0) ? on : (lanesOut === 2 ? 1 : 0);
        var mid = (k === 0) ? -(W + GAP) / 2 : (W + GAP) / 2;
        if (lanesOut === 1) mid = (k === 0) ? 0 : 0;
        var oA = mid - W / 2, oB = mid + W / 2;
        var v00 = this.worldAt(i0, oA, t.bank[i0] * oA + 0.09);
        var v01 = this.worldAt(i0, oB, t.bank[i0] * oB + 0.09);
        var v10 = this.worldAt(i1, oA, t.bank[i1] * oA + 0.09);
        var v11 = this.worldAt(i1, oB, t.bank[i1] * oB + 0.09);
        push(v00, sc, visible); push(v10, sc, visible); push(v11, sc, visible);
        push(v00, sc, visible); push(v11, sc, visible); push(v01, sc, visible);
      }
    }
    while (p < P.length) { P[p] = 0; C[p] = 0; A[ai++] = 0; p += 3; }
    this.line.geometry.attributes.position.needsUpdate = true;
    this.line.geometry.attributes.color.needsUpdate = true;
    this.line.geometry.attributes.alpha.needsUpdate = true;
  };

  // ---- poles and signs ------------------------------------------------------
  Renderer.prototype.rebuildProps = function (start, rows) {
    var t = this.track, e = this.era;
    var s0 = start * t.step, s1 = (start + rows) * t.step;

    // poles
    var g = this.poleGroup;
    while (g.children.length) g.remove(g.children[0]);
    if (t.poles) {
      var idxs = t.polesBetween(s0, s1);
      for (var a = 0; a < idxs.length && a < 90; a++) {
        var pi = idxs[a];
        var rebuilt = t.poles.rebuilt[pi];
        if (!global.AidEra.poleStandingAt(rebuilt, e.year)) continue;
        var sM = t.poles.s[pi], lat = t.poles.lat[pi], hh = t.poles.h[pi];
        var st = sM / t.step;
        var mp = t.milepostAt(sM);
        var design = global.AidEra.poleDesignAt(rebuilt, e.year, mp);
        var plate = global.AidPoles.numberFor(mp, global.AidStriping.poleIndex(pi, mp));
        var pole = global.AidPoles.build(design, hh, plate, design >= 8);
        var w = this.worldAt(Math.round(st), lat,
                             t.groundOffset(st, lat));
        pole.position.set(w.x, w.y, w.z);
        pole.rotation.y = -t.head[Math.min(t.n - 1, Math.round(st))]
                          + (lat > 0 ? Math.PI : 0);
        g.add(pole);
      }
    }

    // signage
    var sg = this.signGroup;
    while (sg.children.length) sg.remove(sg.children[0]);
    var furniture = global.AidFurniture.between(t, e, s0, s1);
    for (var f = 0; f < furniture.length; f++) {
      var item = furniture[f];
      var stn = item.s / t.step;
      var obj = item.build(T, e);
      if (!obj) continue;
      var wp = this.worldAt(Math.round(stn), item.lat,
                            t.groundOffset(stn, item.lat));
      obj.position.set(wp.x, wp.y, wp.z);
      obj.rotation.y = -t.head[Math.min(t.n - 1, Math.round(stn))] + Math.PI
                       + (item.yaw || 0);
      sg.add(obj);
    }
  };

  /* Continuous position anywhere along the route, in metres rather than
   * stations.
   *
   * The camera used to index the spline with INTEGER station numbers — the
   * base at `i - round(back/20)` and the look target at `i + 9`. Both snap, so
   * at 27 m/s the camera teleported up to 20 m about 1.4 times a second, every
   * second, for the whole run. That was the erraticism: not the physics, the
   * view. Everything the camera touches now interpolates. */
  Renderer.prototype.posAtMetres = function (metres, lateral, out) {
    var t = this.track;
    var f = metres / t.step;
    if (f < 0) f = 0;
    if (f > t.n - 1.001) f = t.n - 1.001;
    var i = f | 0, fr = f - i, j = Math.min(i + 1, t.n - 1);
    var head = t.head[i] + (t.head[j] - t.head[i]) * fr;
    var x = t.x[i] + (t.x[j] - t.x[i]) * fr;
    var z = t.y[i] + (t.y[j] - t.y[i]) * fr;
    var y = t.roadZ[i] + (t.roadZ[j] - t.roadZ[i]) * fr;
    var bank = t.bank[i] + (t.bank[j] - t.bank[i]) * fr;
    out = out || {};
    var lat = lateral || 0;
    out.x = x + Math.cos(head) * lat;
    out.z = z - Math.sin(head) * lat;
    out.y = y + bank * lat;
    out.head = head;
    out.bank = bank;
    return out;
  };

  // ---- per-frame ------------------------------------------------------------
  var _p = {}, _c = {}, _a = {}, _t = {};

  Renderer.prototype.update = function (state, dt) {
    var t = this.track;
    var station = Math.floor(state.distance / t.step);
    if (station !== this.baseStation) this.rebuild(station);
    dt = dt || 0.016;

    var p = this.posAtMetres(state.distance, state.lateral, _p);
    this.rig.position.set(p.x, p.y + 0.05, p.z);
    this.rig.rotation.y = -p.head + state.yaw * 0.35;
    this.rig.rotation.z = -p.bank * 1.2 - state.yaw * 0.10;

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
    var camLat = state.lateral * 0.90 - state.yaw * 0.85;
    var back = 8.6 + Math.min(6.0, state.speed * 0.14);
    var c = this.posAtMetres(state.distance - back, camLat, _c);
    var camY = c.y + 3.15 + Math.min(1.4, state.speed * 0.03);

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

    var lookAhead = 46 + Math.min(70, state.speed * 2.1);
    var a = this.posAtMetres(state.distance + lookAhead, state.lateral * 0.25, _a);
    if (!this._look) this._look = { x: a.x, y: a.y + 1.5, z: a.z };
    var lk = 1 - Math.exp(-9 * dt);
    this._look.x += (a.x - this._look.x) * lk;
    this._look.y += ((a.y + 1.5) - this._look.y) * lk;
    this._look.z += (a.z - this._look.z) * lk;
    this.camera.lookAt(this._look.x, this._look.y, this._look.z);

    this.sky.position.copy(this.camera.position);

    // traffic
    var k = global.AidKernel.api;
    var n = k.ac_traffic_count();
    for (var c = 0; c < this.cars.length; c++) {
      var car = this.cars[c];
      if (c >= n) { car.visible = false; continue; }
      var cs = k.ac_traffic_s(c), clat = k.ac_traffic_lat(c);
      var d = cs - state.distance;
      if (d < -60 || d > AHEAD * t.step) { car.visible = false; continue; }
      if (cs < 0 || cs > t.length) { car.visible = false; continue; }
      // continuous, like the camera — rounding these to a station made every
      // vehicle on the road stutter in 20 m jumps
      var w = this.posAtMetres(cs, clat, _t);
      car.visible = true;
      car.position.set(w.x, w.y + 0.05, w.z);
      var oncoming = k.ac_traffic_speed(c) < 0;
      car.rotation.y = -w.head + (oncoming ? 0 : Math.PI);
    }

    this.gl.render(this.scene, this.camera);
  };

  Renderer.prototype.resize = function (w, h) {
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  global.AidRender = { Renderer: Renderer, AHEAD: AHEAD };
})(window);
