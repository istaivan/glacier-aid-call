/* flares.js — the fusee taper at the scene, and the crew who set it out.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas: "the little incendiary flares that are like roman candles but for
 * serious EMS work, the stick flares that are put on the side of the road."
 *
 * Those are FUSEES: a cardboard tube of pyrotechnic composition on a spike or
 * a wire stand, burning fifteen, twenty or thirty minutes depending on the
 * stick. They are the oldest piece of scene equipment in the trade and they
 * have not meaningfully changed since before the 1950s, so unlike almost
 * everything else in this game they need NO ERA GATING AT ALL.
 *
 * WHEN THEY APPEAR — the two ends of the same scene, and never in between:
 *
 *   RESPONDING, back empty. The taper begins a few hundred feet out and runs
 *   in. This is the arrival cue: ten minutes of dark, and then a line of
 *   burning light ahead of you. It should land before the HUD says anything.
 *
 *   DEPARTING, patient aboard. The flares are already lit and already burning
 *   down, sitting behind you as you pull out. That is what leaving a scene
 *   actually looks like.
 *
 * THE COLOUR. Douglas asked for "strongly bright and iridescent pink and
 * purple", on the grounds that the upper valley is grey and snowy and they
 * should stick out. He is right, and the physics agrees: highway fusees burn
 * on STRONTIUM NITRATE, whose emission is a deep crimson-to-magenta. Genuinely
 * pink, not orange — the orange people remember is the guttering low end of
 * the burn. Against blue-white snow at dusk, simultaneous contrast pushes it
 * further toward violet, and the bloom in cold damp air throws a real
 * pink-to-purple halo.
 *
 * So: hot white core, saturated magenta flame, violet halo, and warm orange
 * only at the base and in the burn-down. Pushed a little past documentary,
 * deliberately — up there it is the one thing in the frame with any colour.
 *
 * COST. A fixed pool built once: no allocation per frame, no lights, no
 * shadows, no textures. Each flare is three camera-facing quads on an additive
 * material plus one flat disc on the ground. The flicker is arithmetic.
 */
(function (global) {
  'use strict';

  var T = null;

  var MAX = 16;            // flares in the pool
  var CREW = 2;            // stick figures

  /* Spacing widens with the posted speed, so it comes from the road class.
   * A crew lays a TAPER, not a scatter: the far flare is the warning and each
   * one after steps progressively toward the closed side. */
  function spacingFor(roadClass) {
    if (roadClass >= 3) return 46;      // freeway
    if (roadClass === 1) return 26;     // valley two-lane
    return 18;                          // mountain two-lane
  }

  function quad(size, hex, opacity) {
    var m = new T.Mesh(
      new T.PlaneGeometry(size, size),
      new T.MeshBasicMaterial({
        color: hex, transparent: true, opacity: opacity,
        blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
      }));
    return m;
  }

  function Flares(scene, three) {
    T = three;
    this.scene = scene;
    this.group = new T.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.items = [];
    for (var i = 0; i < MAX; i++) {
      var g = new T.Group();

      /* the stick itself: a stub of cardboard, unlit grey, so there is
       * something solid under the light */
      var stick = new T.Mesh(
        new T.CylinderGeometry(0.035, 0.035, 0.34, 5),
        new T.MeshLambertMaterial({ color: 0x9a9a96 }));
      stick.position.y = 0.17;
      g.add(stick);

      /* THE FLAME, three stacked quads. Smallest and whitest at the centre,
       * widest and most violet outside. Billboarded each frame. */
      var core = quad(0.42, 0xfff2ff, 0.95);
      var flame = quad(0.95, 0xff2ea8, 0.72);   // strontium magenta
      var halo = quad(2.30, 0x9b3cff, 0.26);    // the violet bloom
      core.position.y = flame.position.y = halo.position.y = 0.40;
      g.add(halo); g.add(flame); g.add(core);

      /* THE POOL OF LIGHT on the road. Flat on the ground, additive, and the
       * single most valuable part of the whole effect on a snowy stage --
       * snow is the best diffuser on the mountain, and pink pooled on white
       * is the image this feature exists for. */
      var pool = new T.Mesh(
        new T.CircleGeometry(2.6, 14),
        new T.MeshBasicMaterial({
          color: 0xff4ab0, transparent: true, opacity: 0.20,
          blending: T.AdditiveBlending, depthWrite: false
        }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.02;
      g.add(pool);

      /* smoke, drifting. One quad, cheap, and it sells the burn-down. */
      var smoke = quad(1.5, 0xb9b2bd, 0.13);
      smoke.material.blending = T.NormalBlending;
      smoke.position.y = 1.1;
      g.add(smoke);

      g.visible = false;
      g.userData = { core: core, flame: flame, halo: halo, pool: pool,
                     smoke: smoke, phase: Math.random() * 6.283, burn: 1 };
      this.group.add(g);
      this.items.push(g);
    }

    /* THE CREW. Douglas: "our stick figure guys putting the flares down."
     * Deliberately simple -- at the distance you first see them they are
     * silhouettes against their own flare light, and detail would be wasted.
     * They are placed at the near end of the taper, working. */
    this.crew = [];
    for (var c = 0; c < CREW; c++) {
      var p = new T.Group();
      var coat = new T.MeshLambertMaterial({ color: 0xe8e34a });   // hi-vis
      var body = new T.Mesh(new T.BoxGeometry(0.42, 0.72, 0.26), coat);
      body.position.y = 1.06;
      var head = new T.Mesh(new T.SphereGeometry(0.13, 6, 5),
                            new T.MeshLambertMaterial({ color: 0xd8b48c }));
      head.position.y = 1.58;
      var legs = new T.Mesh(new T.BoxGeometry(0.34, 0.72, 0.22),
                            new T.MeshLambertMaterial({ color: 0x23262c }));
      legs.position.y = 0.36;
      /* the arm that is reaching down to set the flare */
      var arm = new T.Mesh(new T.BoxGeometry(0.13, 0.56, 0.13), coat);
      arm.position.set(0.26, 0.92, 0.10);
      p.add(body); p.add(head); p.add(legs); p.add(arm);
      p.visible = false;
      p.userData = { arm: arm, phase: c * 1.7 };
      this.group.add(p);
      this.crew.push(p);
    }

    this.t = 0;
    this.active = false;
    this._key = '';
  }

  /* Lay the taper. Called when the scene, the direction or the carry state
   * changes -- not per frame. */
  Flares.prototype.place = function (renderer, sceneM, dir, carrying, roadClass) {
    var t = renderer.track;
    if (!t) { this.group.visible = false; return; }

    var gap = spacingFor(roadClass);
    var n = this.items.length;

    /* RESPONDING: the taper is laid out AHEAD of the scene, on the side the
     * traffic is coming from -- which is the side the player is approaching
     * from. DEPARTING: the same taper, now behind.
     *
     * Either way it runs from the scene back TOWARD the oncoming traffic, so
     * the geometry is identical; only which end you meet first changes. */
    var back = -dir;
    var lat0 = 5.2, lat1 = 1.6;      // steps in toward the closed side

    for (var i = 0; i < n; i++) {
      var it = this.items[i];
      var d = sceneM + back * (i * gap + 6);
      if (d < 0 || d > t.length - 20) { it.visible = false; continue; }

      var f = i / (n - 1);
      var lat = lat0 + (lat1 - lat0) * (1 - f);   // the taper
      var st = d / t.step;
      var w = renderer.posAtMetres(d, lat, {});
      it.position.set(w.x, w.y + t.propBase(st, lat), w.z);
      it.visible = true;

      /* BURN-DOWN. The far flare was lit first and has been going longest, so
       * it is shorter and smokier. On a departing scene everything is further
       * gone, because you have been there a while. */
      it.userData.burn = (carrying ? 0.45 : 0.9) - f * 0.35;
      if (it.userData.burn < 0.12) it.userData.burn = 0.12;
    }

    /* the crew work at the near end, between the scene and the first flare */
    for (var c = 0; c < this.crew.length; c++) {
      var cd = sceneM + back * (2 + c * 3.4);
      var clat = 3.4 + c * 1.4;
      var cw = renderer.posAtMetres(cd, clat, {});
      this.crew[c].position.set(cw.x, cw.y + t.propBase(cd / t.step, clat), cw.z);
      this.crew[c].rotation.y = cw.head + (dir < 0 ? Math.PI : 0);
      this.crew[c].visible = true;
    }

    this.group.visible = true;
    this.active = true;
  };

  Flares.prototype.hide = function () {
    this.group.visible = false;
    this.active = false;
  };

  /* Per frame: billboard the flames at the camera, flicker them, drift the
   * smoke, and work the crew's arms. All arithmetic, no allocation. */
  /* `night` is now a CONTINUOUS 0..1 darkness rather than a boolean, and `lit`
   * is the lighting report from AidDaylight.flare().
   *
   * Douglas: "create proper lighting interactions with the flares in all the
   * weather conditions and in dim light."
   *
   * Both halves of that were missing. The darkness was a boolean derived from
   * the MONTH -- so a flare at noon in July and a flare at noon in October
   * behaved differently and neither had anything to do with the light. And the
   * weather did not reach this file at all, which mattered most for fog: a
   * flare in fog has a HUGE halo and almost no reach, because the halo is the
   * fog being lit. That inversion is the most recognisable thing about them.
   *
   * The old call signature still works -- a boolean coerces to 0 or 1 and
   * `lit` may be absent -- so nothing that has not been updated breaks. */
  Flares.prototype.update = function (dt, camPos, night, lit) {
    if (!this.group.visible) return;
    this.t += dt;
    var dark = night ? (night === true ? 1 : Math.max(0, Math.min(1, night))) : 0;

    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      if (!it.visible) continue;
      var u = it.userData;

      /* THE FLICKER, and it is most of what sells a flare. A fusee does not
       * burn steady -- the flame gutters. Two incommensurable sines plus a
       * fast one gives something that never visibly repeats. */
      var g = 0.72
            + 0.20 * Math.sin(this.t * 11.3 + u.phase)
            + 0.10 * Math.sin(this.t * 27.7 + u.phase * 2.1)
            + 0.06 * Math.sin(this.t * 43.1 + u.phase * 0.7);
      var b = u.burn * g;
      /* darkness makes them stronger, not bigger: a flare at noon is a bright
       * spot, a flare at midnight lights the road */
      var nk = 0.55 + 0.45 * dark;

      /* the flame barely cares about the weather -- it is burning. The HALO
       * and the POOL are what the conditions act on. */
      var core = lit ? lit.core : nk;
      var halo = lit ? lit.halo : (0.26 * (0.8 + 0.6 * dark));
      var pool = lit ? lit.pool : (0.22 * (0.5 + 1.1 * dark));

      u.core.material.opacity = 0.95 * b * core;
      u.flame.material.opacity = 0.72 * b * core;
      u.halo.material.opacity = Math.min(1, b * halo);
      u.pool.material.opacity = Math.min(1, b * pool);

      var sc = 0.85 + 0.25 * g;
      /* IN FOG THE HALO GROWS. It is the fog being lit, not the flare getting
       * brighter, and it grows even as the useful range collapses. */
      var hs = sc * 1.1 * (lit ? (1 + (lit.halo - 0.3) * 0.55) : 1);
      u.flame.scale.set(sc, sc * 1.15, 1);
      u.halo.scale.set(hs, hs, 1);
      /* and on a wet road the pool stretches into a reflected streak */
      u.pool.scale.set(1 + 0.10 * g, (1 + 0.10 * g) * (lit ? 1 + lit.pool : 1), 1);

      /* billboard: flame quads face the camera, the ground pool does not */
      u.core.lookAt(camPos); u.flame.lookAt(camPos); u.halo.lookAt(camPos);

      /* smoke rises and thins as the stick burns down */
      u.smoke.lookAt(camPos);
      u.smoke.position.y = 1.0 + (1 - u.burn) * 0.9
                         + 0.25 * Math.sin(this.t * 0.9 + u.phase);
      u.smoke.material.opacity = 0.16 * (1 - u.burn) + 0.04;
      var ss = 1 + (1 - u.burn) * 1.4;
      u.smoke.scale.set(ss, ss, 1);
    }

    /* the crew: the arm goes down, sets a flare, comes back up */
    for (var c = 0; c < this.crew.length; c++) {
      var p = this.crew[c];
      if (!p.visible) continue;
      var a = Math.sin(this.t * 1.3 + p.userData.phase);
      p.userData.arm.rotation.x = 0.5 + 0.9 * a;
      p.position.y += 0;   // feet stay planted; only the arm works
    }
  };

  /* ---- THE SCENE ITSELF: APPARATUS AND FIRE -------------------------------
   *
   * Douglas: "can you cheaply get the fire trucks and the explosions with the
   * smoke?" -- and, correcting me earlier, "in a census-designated place as
   * tiny as Glacier and Mount Baker sometimes the fire truck is the nearest
   * thing even if it doesn't Rate a municipal-setting fire truck."
   *
   * That correction shapes this entirely. What arrives up here is whatever the
   * volunteer district owns and whoever was home, and small districts buy
   * USED -- a big department's twenty-year-old rig. It is often FIRST by a
   * wide margin, because volunteers live in the place while the nearest
   * ambulance is half an hour down the valley. So apparatus already on scene
   * is the ordinary case up here, not the exception, and it is why there is a
   * flare taper already burning when you come round the corner. The flares and
   * the truck are the same fact seen from two angles.
   *
   * THE FIRE IS RARE, and that is the feature, not a limitation. Most calls
   * are a car in a ditch and a cold, frightened person. A scene that is always
   * ablaze stops meaning anything. Rolled from the seed, so a given call is
   * always the same call.
   *
   * Cost: one boxy rig, a flame cluster, a six-quad smoke column. No lights,
   * no textures, no per-frame allocation.
   */
  function Scene(scene, three) {
    T = three;
    this.scene = scene;
    this.group = new T.Group();
    this.group.visible = false;
    scene.add(this.group);

    /* THE RIG. Deliberately not a city ladder truck: short wheelbase, big
     * square body, one crosslay bed. A rural engine, in a red that has been
     * in the weather a long time. */
    var g = new T.Group();
    var red = new T.MeshLambertMaterial({ color: 0x9c1b16 });
    var wht = new T.MeshLambertMaterial({ color: 0xd8d8d2 });
    var blk = new T.MeshLambertMaterial({ color: 0x1a1c20 });
    var cab = new T.Mesh(new T.BoxGeometry(2.5, 2.1, 2.6), red);
    cab.position.set(0, 1.55, 2.4);
    var body = new T.Mesh(new T.BoxGeometry(2.6, 2.3, 5.0), red);
    body.position.set(0, 1.75, -1.4);
    /* the compartment doors: most of what says FIRE ENGINE rather than TRUCK
     * at the distance you first see it */
    var comp = new T.Mesh(new T.BoxGeometry(2.72, 1.0, 4.4), wht);
    comp.position.set(0, 1.45, -1.4);
    g.add(cab); g.add(body); g.add(comp);
    for (var wI = 0; wI < 4; wI++) {
      var wh = new T.Mesh(new T.CylinderGeometry(0.52, 0.52, 0.34, 8), blk);
      wh.rotation.z = Math.PI / 2;
      wh.position.set(wI % 2 ? 1.3 : -1.3, 0.52, wI < 2 ? 2.2 : -2.2);
      g.add(wh);
    }
    var bar = new T.Mesh(new T.BoxGeometry(1.9, 0.22, 0.34),
                         new T.MeshBasicMaterial({ color: 0xe8241c }));
    bar.position.set(0, 2.72, 2.4);
    g.add(bar);
    g.userData = { bar: bar };
    g.visible = false;
    this.group.add(g);
    this.rig = g;

    /* THE FIRE: additive quads with a hot core, and a smoke column above. */
    this.fire = new T.Group();
    this.flames = [];
    for (var f = 0; f < 5; f++) {
      var fl = quad(2.6 + f * 0.5, f < 2 ? 0xffd76a : 0xff6a1e, 0.7);
      fl.position.set((f - 2) * 0.7, 1.2 + f * 0.35, 0);
      fl.userData = { ph: Math.random() * 6.28 };
      this.fire.add(fl);
      this.flames.push(fl);
    }
    this.smoke = [];
    for (var k = 0; k < 6; k++) {
      var sm = quad(4.5 + k * 1.8, 0x2b2724, 0.30);
      sm.material.blending = T.NormalBlending;
      sm.position.y = 3.5 + k * 3.4;
      sm.userData = { ph: Math.random() * 6.28 };
      this.fire.add(sm);
      this.smoke.push(sm);
    }
    this.fire.visible = false;
    this.group.add(this.fire);

    /* HAZMAT tanker involved (~1% of wreck scenes). Built lazily from
     * AidHazmat when rolled; pressure-bullet silhouette + placard. */
    this.hazmat = new T.Group();
    this.hazmat.visible = false;
    this.group.add(this.hazmat);
    this._hazmatId = -1;
    this.spill = null;
    this.cargoId = -1;

    /* ======================================================================
     * THE PEOPLE
     * ======================================================================
     *
     * Douglas: "have an EMT person or a cop walking around doing stuff and
     * waving people through or putting the flares down" -- and then, correcting
     * me when I built it into the 2D cutscene: "i thought the title screen
     * showed actual gameplay stills, just that some are when the ambulance is
     * stationary at the scene" and "can we mix some of those in, and have them
     * doing the flare thing on an actual gameplay roadway, etc."
     *
     * He is right and the correction matters. The attract loop behind the title
     * is not a slideshow -- it is the real game driving itself, so anything
     * worth seeing on the title screen has to exist in the WORLD. The scene kit
     * already had the engine, the fire and the flares; what it did not have was
     * anybody standing on the road, which is the first thing you actually see
     * approaching an incident.
     *
     * Three figures, built from boxes, animated by rotating two joints. At the
     * distance a driver ever sees them that is entirely sufficient -- the
     * readable part of a person on a roadside is the HI-VIS VEST and the ARM,
     * and both of those are here. Built once and reused, never rebuilt.
     */
    this.crew = [];
    for (var ci = 0; ci < 3; ci++) {
      var p = new T.Group();
      var skin = new T.MeshLambertMaterial({ color: 0x2a2d33 });
      var vest = new T.MeshLambertMaterial({ color: ci === 0 ? 0x1c3f8c
                                                             : 0xd8e83a });
      /* legs, torso, vest band, head */
      var legs = new T.Mesh(new T.BoxGeometry(0.42, 0.86, 0.26), skin);
      legs.position.y = 0.43;
      var tors = new T.Mesh(new T.BoxGeometry(0.50, 0.62, 0.30), skin);
      tors.position.y = 1.16;
      /* THE VEST is the whole reason a figure on a shoulder reads as a worker
       * and not as a pedestrian, and it is one box. */
      var vb = new T.Mesh(new T.BoxGeometry(0.54, 0.34, 0.34), vest);
      vb.position.y = 1.18;
      var head = new T.Mesh(new T.BoxGeometry(0.26, 0.28, 0.26), skin);
      head.position.y = 1.62;
      p.add(legs); p.add(tors); p.add(vb); p.add(head);

      /* the arm, on its own pivot at the shoulder so it can be swung */
      var arm = new T.Group();
      var seg = new T.Mesh(new T.BoxGeometry(0.14, 0.56, 0.14), skin);
      seg.position.y = -0.28;
      arm.add(seg);
      arm.position.set(0.30, 1.42, 0);
      p.add(arm);

      /* and the torso pivots at the waist, for the one bending to place a
       * flare -- which is the pose Douglas named specifically */
      var upper = new T.Group();
      upper.position.y = 0.86;
      p.userData = { arm: arm, upper: upper, role: ci };
      p.visible = false;
      this.group.add(p);
      this.crew.push(p);
    }

    this.t = 0;
    this.boom = 0;
    this.shake = 0;
    this.nextBoom = 1e9;
    this._key = '';
  }

  function hash32(a) {
    a = (a ^ 61) ^ (a >>> 16); a = a + (a << 3);
    a = a ^ (a >>> 4); a = Math.imul(a, 0x27d4eb2d);
    return (a ^ (a >>> 15)) >>> 0;
  }

  Scene.prototype.place = function (renderer, sceneM, dir, seed, kind) {
    var t = renderer.track;
    if (!t) { this.group.visible = false; return; }
    var h = hash32((seed >>> 0) ^ Math.round(sceneM));

    /* APPARATUS: usually there on a wreck. Up here the engine beats the
     * ambulance more often than not. */
    var wreck = /VEHICLE|ROLLOVER|HEAD-ON|ICE|STRUCK/i.test(kind || '');
    var hasRig = wreck ? (h % 100) < 78 : (h % 100) < 22;

    /* FIRE: rare, and rarer still when it is not a vehicle call.
     *
     * Douglas set the budget explicitly -- "the frequency of actually seeing
     * that stuff isn't that common, like a little less than 10 percent of the
     * missions." Five of the six call kinds are wrecks, so 8% on a wreck and
     * 3% otherwise lands a shade under 8% overall. That is the number.
     *
     * The SECONDARY is rarer again by a wide margin: 18% of the fires, which
     * is a bit over one mission in a hundred. A player will see a burning car
     * a few times in an evening and watch a tank let go maybe once, which is
     * exactly the weight Douglas asked for -- remembered, not scheduled.
     *
     * HAZMAT (~1% of wrecks): placarded cargo truck is the wreck, cloud/fire
     * uses that material's SPILL_VIS colours. Separate from the ordinary car
     * fire so UDMH / chlorine stay a rare "oh" moment. */
    var hasFire = wreck ? ((h >>> 7) % 100) < 8 : ((h >>> 7) % 100) < 3;
    var hasHazmat = wreck && ((h >>> 21) % 100) < 1;
    var cargo = null;
    this.spill = null;
    this.cargoId = -1;
    if (hasHazmat && global.AidHazmat && global.AidHazmat.pickCargo) {
      cargo = global.AidHazmat.pickCargo((h ^ 0x11631163) >>> 0);
      this.spill = cargo.spill;
      this.cargoId = cargo.id;
      hasFire = true;                    /* hazmat always lights / releases */
    }

    var back = -dir;
    if (hasRig) {
      /* parked as a BLOCKER: angled across the lane upstream of the wreck,
       * shielding the working area -- which is exactly why the flare taper
       * runs out in front of it */
      var rd = sceneM + back * 16;
      var rlat = 2.2;
      var w = renderer.posAtMetres(rd, rlat, {});
      this.rig.position.set(w.x, w.y + t.propBase(rd / t.step, rlat), w.z);
      this.rig.rotation.y = w.head + (dir < 0 ? Math.PI : 0) + 0.42;
      this.rig.visible = true;
    } else {
      this.rig.visible = false;
    }

    /* HAZMAT tanker as the involved vehicle */
    if (hasHazmat && cargo && global.AidHazmat && global.AidHazmat.buildTruck) {
      if (this._hazmatId !== cargo.id) {
        while (this.hazmat.children.length) {
          this.hazmat.remove(this.hazmat.children[0]);
        }
        var truck = global.AidHazmat.buildTruck(T, cargo, { decade: 1990, year: 1990 });
        truck.scale.set(1, 1, 1);
        this.hazmat.add(truck);
        this._hazmatId = cargo.id;
      }
      var hd = sceneM + back * 2;
      var hlat = -4.0;
      var hw = renderer.posAtMetres(hd, hlat, {});
      this.hazmat.position.set(hw.x, hw.y + t.propBase(hd / t.step, hlat), hw.z);
      this.hazmat.rotation.y = hw.head + (dir < 0 ? Math.PI : 0) + 0.55;
      this.hazmat.rotation.z = 0.12;     /* ditched */
      this.hazmat.visible = true;
    } else {
      this.hazmat.visible = false;
      this._hazmatId = -1;
    }

    if (hasFire) {
      var fd = sceneM + back * 3;
      var flat = -3.6;
      var fw = renderer.posAtMetres(fd, flat, {});
      this.fire.position.set(fw.x, fw.y + t.propBase(fd / t.step, flat), fw.z);
      this.fire.visible = true;
      /* tint flames / smoke for hazmat class (UDMH green cloud etc.) */
      var vis = (this.spill && global.AidFlares && global.AidFlares.SPILL_VIS)
        ? global.AidFlares.SPILL_VIS[this.spill] : null;
      if (vis) {
        for (var fi = 0; fi < this.flames.length; fi++) {
          var col = fi < 2
            ? (vis.flameCore != null ? vis.flameCore : 0xffd76a)
            : (vis.flameOuter != null ? vis.flameOuter : 0xff6a1e);
          if (this.flames[fi].material && this.flames[fi].material.color)
            this.flames[fi].material.color.setHex(col);
        }
        for (var si = 0; si < this.smoke.length; si++) {
          if (this.smoke[si].material && this.smoke[si].material.color)
            this.smoke[si].material.color.setHex(vis.smoke != null ? vis.smoke : 0x2b2724);
        }
      }
      /* secondary: ordinary fires 18%; hazmat always gets a release/boom */
      if (hasHazmat) {
        this.nextBoom = 3.2 + ((h >>> 19) % 9);
      } else {
        this.nextBoom = ((h >>> 13) % 100) < 18 ? 4 + ((h >>> 19) % 17) : 1e9;
      }
    } else {
      this.fire.visible = false;
      this.nextBoom = 1e9;
    }

    /* ---- WHO IS STANDING ON THE ROAD ------------------------------------
     *
     * SOMETIMES, which is what Douglas asked for. A scene with a full cast
     * every time is a set; a scene that is sometimes just a wreck and a rig is
     * a road. So each of the three rolls independently, and the flagger --
     * being the one you notice first and the one that most changes how the
     * scene reads -- is the likeliest.
     *
     * Positions are the real ones. The FLAGGER stands upstream of everything,
     * out where approaching traffic can see them in time to slow, on the
     * traffic side. The FLARE CREW works the taper between the flagger and the
     * blocking apparatus, which is exactly where a flare taper goes. The third
     * is at the wreck itself, on the radio. Get those three positions right and
     * the scene reads correctly without anyone having to be well modelled. */
    var roles = [
      /* role 0: the deputy, blue, out front turning traffic */
      { on: ((h >>> 3) % 100) < 62, d: sceneM + back * 46, lat: 3.4 },
      /* role 1: the medic laying the taper */
      { on: ((h >>> 9) % 100) < 55, d: sceneM + back * 27, lat: 3.9 },
      /* role 2: somebody at the wreck on the radio */
      { on: ((h >>> 17) % 100) < 48, d: sceneM + back * 5, lat: -4.2 }
    ];
    var anyCrew = false;
    for (var ri = 0; ri < 3; ri++) {
      var R = roles[ri], P = this.crew[ri];
      if (!R.on) { P.visible = false; continue; }
      var pw = renderer.posAtMetres(R.d, R.lat, {});
      P.position.set(pw.x, pw.y + t.propBase(R.d / t.step, R.lat), pw.z);
      /* facing back up the road at the traffic they are dealing with */
      P.rotation.y = pw.head + (dir < 0 ? Math.PI : 0);
      P.visible = true;
      P.userData.home = R.d;
      P.userData.lat = R.lat;
      anyCrew = true;
    }
    this._crewSeed = h;

    this.group.visible = (hasRig || hasFire || anyCrew || hasHazmat);
    /* how big this particular blast is, fixed at placement so it is part of
     * the call rather than a per-frame coin flip */
    this.sizeRoll = ((h >>> 23) % 100) / 100;
    this.near = 0;
    this.t = 0;
    this.boom = 0;
    this.shake = 0;
  };

  Scene.prototype.hide = function () { this.group.visible = false; };

  Scene.prototype.update = function (dt, camPos, night) {
    if (!this.group.visible) return;
    this.t += dt;

    /* ---- THE CREW, DOING THINGS ------------------------------------------
     * Two joints each. The arm carries the whole performance, because a
     * sweeping arm is the most legible human gesture there is at any distance
     * -- which is precisely why it is the gesture used to direct traffic. */
    for (var qi = 0; qi < this.crew.length; qi++) {
      var P = this.crew[qi];
      if (!P.visible) continue;
      var A = P.userData.arm;
      if (P.userData.role === 0) {
        /* WAVING TRAFFIC THROUGH: a wide, slow, repeated sweep across the
         * body, about one pass a second. Not a wag -- a sweep. */
        A.rotation.z = -0.5 + Math.sin(this.t * 2.6) * 1.15;
        A.rotation.x = Math.sin(this.t * 2.6) * 0.35;
        P.position.y = P.position.y;               /* planted; no bob */
      } else if (P.userData.role === 1) {
        /* PUTTING THE FLARES DOWN: bend, place, straighten, step on. The HOLD
         * at the bottom is what makes it read as placing something rather than
         * as bobbing, so the cycle is deliberately uneven. */
        var ph = (this.t * 0.25) % 1;
        var bend = ph < 0.28 ? (ph / 0.28)
                 : ph < 0.42 ? 1
                 : ph < 0.62 ? 1 - (ph - 0.42) / 0.20 : 0;
        P.rotation.x = bend * 1.15;
        A.rotation.z = -0.2 - bend * 0.7;
      } else {
        /* ON THE RADIO: hand up at the lapel mic, with the small restless
         * shift of somebody who has been stood there a while. */
        A.rotation.z = -2.05 + Math.sin(this.t * 0.9) * 0.10;
        P.rotation.y += Math.sin(this.t * 0.35) * 0.0015;
      }
    }

    if (this.rig.visible) {
      /* a slow double-flash, the way a light bar actually runs, and nowhere
       * near fast enough to be a strobe hazard */
      var ph = (this.t * 1.1) % 1;
      var on = (ph < 0.10) || (ph > 0.18 && ph < 0.28);
      this.rig.userData.bar.material.color.setHex(on ? 0xff3b2a : 0x4a1210);
    }

    if (!this.fire.visible) {
      if (global.AidSfx && global.AidSfx.setFire) global.AidSfx.setFire(0, 0);
      return;
    }

    /* HOW CLOSE THE LISTENER IS. The crackle is the half of a fire that only
     * arrives when you are nearly on top of it, so the bed is driven by actual
     * distance rather than merely switched on with the flames. */
    var dx = camPos.x - this.fire.position.x;
    var dz = camPos.z - this.fire.position.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    this.near = Math.max(0, Math.min(1, 1 - dist / 220));
    if (global.AidSfx && global.AidSfx.setFire) {
      global.AidSfx.setFire(0.55 + 0.45 * (this.sizeRoll || 0), this.near);
    }

    /* THE SECONDARY. One event: a hard bright flash and a shove of smoke, and
     * then it is over and does not come back. Douglas asked for rarity to BE
     * the feature, so this fires at most once per scene and most scenes never
     * see it at all. */
    if (this.t > this.nextBoom) {
      this.boom = 1;
      this.nextBoom = 1e9;
      /* THE GROUND SHAKE. Douglas asked for it "slight for the car blow up",
       * and slight is the correct call for more than taste: a violent camera
       * jolt is disorienting, it is bad for motion sensitivity, and it makes
       * the road unreadable at exactly the moment the player is being asked to
       * drive past a fire. Published as an amplitude for the renderer to apply
       * to the camera; scaled by how close you are, so a blast two hundred
       * metres up the road is felt only faintly. */
      this.shake = 1.0 * (0.35 + 0.65 * this.near);
      if (global.AidSfx) {
        /* a real blast, not the thunder envelope this used to borrow: crack,
         * falling body, and a debris tail. Size is drawn from the same seed
         * hash as everything else about this scene, so a given call always
         * blows up the same way. Hazmat uses SPILL_VIS sfx (hiss for UDMH). */
        var boomSz = 0.45 + (this.sizeRoll || 0) * 0.5;
        var sfxK = 'fuel';
        if (this.spill && global.AidFlares && global.AidFlares.SPILL_VIS) {
          var sv = global.AidFlares.SPILL_VIS[this.spill];
          if (sv && sv.sfx) sfxK = sv.sfx;
        }
        if (sfxK === 'hiss' && global.AidSfx.miasmaHiss) {
          global.AidSfx.miasmaHiss(boomSz, this.near);
        } else if (global.AidSfx.explosion) {
          global.AidSfx.explosion(boomSz, this.near, sfxK);
        }
      }
      /* THE BYSTANDERS. A beat late, because people react AFTER the bang --
       * firing them together reads as a sound effect, firing them a third of
       * a second behind reads as a crowd. Only worth it when you are close
       * enough to have heard people at all. */
      if (global.AidSfx && global.AidSfx.whoa && this.near > 0.35) {
        var wn = global.AidSfx.whoa, nr = this.near;
        setTimeout(function () {
          try { wn(3 + ((Math.random() * 3) | 0), 0.10 * nr); } catch (e) {}
        }, 300 + Math.random() * 220);
      }
    }
    if (this.boom > 0) { this.boom -= dt * 0.85; if (this.boom < 0) this.boom = 0; }
    /* the shake decays faster than the fireball: a real overpressure passes
     * in well under a second and then it is just a fire again */
    if (this.shake > 0) { this.shake -= dt * 2.2; if (this.shake < 0) this.shake = 0; }
    var B = this.boom;

    for (var i = 0; i < this.flames.length; i++) {
      var fl = this.flames[i];
      var u = fl.userData;
      var g = 0.7 + 0.3 * Math.sin(this.t * 6.1 + u.ph)
                  + 0.2 * Math.sin(this.t * 13.7 + u.ph * 1.7);
      fl.material.opacity = (0.34 + 0.30 * g) * (night ? 1.2 : 0.9) + B * 0.5;
      var sc = 0.9 + 0.25 * g + B * 1.6;
      fl.scale.set(sc, sc * 1.3, 1);
      fl.lookAt(camPos);
    }
    for (var k2 = 0; k2 < this.smoke.length; k2++) {
      var sm = this.smoke[k2];
      var su = sm.userData;
      /* the column drifts and widens as it rises, which is what makes it read
       * as a plume rather than a stack of discs */
      sm.position.x = Math.sin(this.t * 0.35 + su.ph) * (1.2 + k2 * 0.9);
      sm.position.z = Math.cos(this.t * 0.27 + su.ph) * (0.8 + k2 * 0.7);
      sm.material.opacity = (0.30 - k2 * 0.035) * (1 + B * 1.2);
      var ss = 1 + B * 0.8;
      sm.scale.set(ss, ss, 1);
      sm.lookAt(camPos);
    }
  };

  /* ========================================================================
   * ROAD BLASTS — scene fire/kaboom reused on the live roadway
   * ========================================================================
   *
   * Common fuel fires plus rarer explosives and miasma clouds, each with
   * its own colours / boom / patient insult / vision effect. Horror missions
   * see them often; ordinary runs still can, just rarely.
   */
  var BLAST_POOL = 4;

  /**
   * Spill / blast class catalogue.
   *
   *   fire / boom     visual + SFX weight
   *   insultMul       patient G-load multiplier inside the ball
   *   insultKind      blast | thermal | miasma | shock
   *   vision          temporary fog bite when inside (miasma)
   *   sfx             fuel | anfo | crack | hiss | multi | whoosh
   *   rare            true = only on rare roll (or horror-boosted)
   *   flameCore/Outer hex for flame quads
   *   smoke           smoke column colour
   *   mistScale       vapor size mul
   *   lifeMul         duration mul
   */
  var SPILL_VIS = {
    /* ---- common fuels / cargo ------------------------------------------- */
    gasoline:  { pool: 0x3a2808, mist: 0xffaa44, fire: 1.00, boom: 1.00,
      insultMul: 1.00, insultKind: 'thermal', vision: 0.15, sfx: 'fuel',
      flameCore: 0xffd76a, flameOuter: 0xff6a1e, smoke: 0x2b2724,
      mistScale: 1, lifeMul: 1, toast: 'GASOLINE SPILL — FIRE' },
    diesel:    { pool: 0x141410, mist: 0x665533, fire: 0.85, boom: 0.72,
      insultMul: 0.85, insultKind: 'thermal', vision: 0.20, sfx: 'fuel',
      flameCore: 0xffb84a, flameOuter: 0xc44a18, smoke: 0x1a1814,
      mistScale: 0.9, lifeMul: 1.1, toast: 'DIESEL SPILL — FIRE' },
    lpg:       { pool: 0x000000, mist: 0xe8f4ff, fire: 1.10, boom: 1.30,
      insultMul: 1.25, insultKind: 'shock', vision: 0.10, sfx: 'whoosh',
      flameCore: 0xcce8ff, flameOuter: 0x6a9cff, smoke: 0x3a4048,
      mistScale: 1.4, lifeMul: 0.85, toast: 'LPG BLEVE — FIREBALL' },
    propane:   { pool: 0x000000, mist: 0xf0f8ff, fire: 1.05, boom: 1.20,
      insultMul: 1.15, insultKind: 'shock', vision: 0.12, sfx: 'whoosh',
      flameCore: 0xe8f0ff, flameOuter: 0x8899ff, smoke: 0x404850,
      mistScale: 1.3, lifeMul: 0.9, toast: 'PROPANE TANK — BLEVE' },
    oil:       { pool: 0x0a0a08, mist: 0x222218, fire: 0.40, boom: 0.35,
      insultMul: 0.55, insultKind: 'thermal', vision: 0.35, sfx: 'fuel',
      flameCore: 0xff9040, flameOuter: 0x6a2808, smoke: 0x0c0c0a,
      mistScale: 1.6, lifeMul: 1.35, toast: 'OIL FIRE — BLACK SMOKE' },
    coolant:   { pool: 0x2a6a44, mist: 0x44aa66, fire: 0, boom: 0.06,
      insultMul: 0.20, insultKind: 'miasma', vision: 0.08, sfx: 'hiss',
      flameCore: 0x88cc88, flameOuter: 0x448844, smoke: 0x304838,
      mistScale: 0.8, lifeMul: 0.7, toast: 'FLUID SPILL' },
    freight:   { pool: 0x1a1810, mist: 0x555040, fire: 0.40, boom: 0.40,
      insultMul: 0.50, insultKind: 'blast', vision: 0.12, sfx: 'fuel',
      flameCore: 0xffc060, flameOuter: 0xaa5020, smoke: 0x2a2820,
      mistScale: 1, lifeMul: 1, toast: 'CARGO SPILL' },
    /* HANNEGAN RUN (2026-09-18): a bandit vehicle breaking up. Its own
     * small fire and a crack-then-boom through the road-blast grammar, but a
     * wreck alongside the rig must not be a patient-killer -- the insult is
     * a fraction of a fuel spill's and the burn is short. No spill pool. */
    wreck:     { pool: 0x1c1a16, mist: 0x806040, fire: 0.55, boom: 0.35,
      insultMul: 0.18, insultKind: 'blast', vision: 0.05, sfx: 'crack',
      flameCore: 0xffd070, flameOuter: 0xd85a1e, smoke: 0x262220,
      mistScale: 0.7, lifeMul: 0.45, scoreBonus: 1, toast: 'BANDIT DOWN' },
    oxidizer:  { pool: 0xd0b820, mist: 0xfff0a0, fire: 1.05, boom: 0.95,
      insultMul: 1.10, insultKind: 'thermal', vision: 0.18, sfx: 'fuel',
      flameCore: 0xffffa0, flameOuter: 0xffcc20, smoke: 0x505038,
      mistScale: 1.1, lifeMul: 0.95, toast: 'OXIDIZER — INTENSE FIRE' },

    /* ---- industrial / farm miasmas (bad air, not always a boom) ---------- */
    chlorine:  { pool: 0x6a9a30, mist: 0xb8e060, fire: 0, boom: 0.18,
      insultMul: 1.35, insultKind: 'miasma', vision: 0.72, sfx: 'hiss',
      flameCore: 0xc8e080, flameOuter: 0x88a040, smoke: 0x6a8a40,
      mistScale: 2.2, lifeMul: 1.6, toast: 'CHLORINE CLOUD — HAZMAT' },
    corrosive: { pool: 0xb8b020, mist: 0xd0d040, fire: 0, boom: 0.14,
      insultMul: 0.95, insultKind: 'miasma', vision: 0.40, sfx: 'hiss',
      flameCore: 0xe0e060, flameOuter: 0xa0a020, smoke: 0x606030,
      mistScale: 1.5, lifeMul: 1.4, toast: 'CORROSIVE MIST — HAZMAT' },
    toxic:     { pool: 0x304830, mist: 0x60a860, fire: 0, boom: 0.12,
      insultMul: 1.20, insultKind: 'miasma', vision: 0.55, sfx: 'hiss',
      flameCore: 0x80c080, flameOuter: 0x408040, smoke: 0x284028,
      mistScale: 1.9, lifeMul: 1.5, toast: 'TOXIC PLUME — HAZMAT' },
    ammonia:   { pool: 0xe8eef0, mist: 0xf4f8fa, fire: 0, boom: 0.22,
      insultMul: 1.40, insultKind: 'miasma', vision: 0.80, sfx: 'hiss',
      flameCore: 0xffffff, flameOuter: 0xd0e0f0, smoke: 0xc8d0d8,
      mistScale: 2.6, lifeMul: 1.7, rare: 1,
      toast: 'ANHYDROUS AMMONIA — WHITE CLOUD' },
    h2s:       { pool: 0x4a4830, mist: 0xc8c060, fire: 0.15, boom: 0.55,
      insultMul: 1.55, insultKind: 'miasma', vision: 0.65, sfx: 'hiss',
      flameCore: 0xe0d060, flameOuter: 0x887820, smoke: 0x3a3820,
      mistScale: 2.0, lifeMul: 1.45, rare: 1,
      toast: 'H2S RELEASE — DEADLY MIASMA' },
    pesticide: { pool: 0x3a4820, mist: 0x88a050, fire: 0, boom: 0.10,
      insultMul: 1.15, insultKind: 'miasma', vision: 0.50, sfx: 'hiss',
      flameCore: 0xa0c060, flameOuter: 0x607028, smoke: 0x3a4028,
      mistScale: 2.1, lifeMul: 1.55, rare: 1,
      toast: 'PESTICIDE DRIFT — HAZMAT' },
    sewage:    { pool: 0x3a3020, mist: 0x6a6040, fire: 0, boom: 0.08,
      insultMul: 0.70, insultKind: 'miasma', vision: 0.45, sfx: 'hiss',
      flameCore: 0x8a8060, flameOuter: 0x4a4030, smoke: 0x2a2818,
      mistScale: 1.8, lifeMul: 1.3, rare: 1,
      toast: 'VACUUM TRUCK — FOUL CLOUD' },
    /* Unsymmetrical dimethylhydrazine — 1950s rocket fuel (UN 1163).
     * Greenish vapor; poison inhalation + flammable. Highest scoreBonus. */
    udmh:      { pool: 0x2a4820, mist: 0x8fd84a, fire: 0.45, boom: 0.55,
      insultMul: 1.95, insultKind: 'miasma', vision: 0.92, sfx: 'hiss',
      flameCore: 0xc8f060, flameOuter: 0x4a9028, smoke: 0x3a5828,
      mistScale: 3.2, lifeMul: 2.0, rare: 1, scoreBonus: 4.50,
      toast: 'UDMH — GREEN ROCKET-FUEL CLOUD' },

    /* ---- rare explosives (construction, farm, industrial corridor) ------ */
    anfo:      { pool: 0x4a3818, mist: 0xffcc66, fire: 1.15, boom: 1.55,
      insultMul: 1.70, insultKind: 'blast', vision: 0.30, sfx: 'anfo',
      flameCore: 0xffe080, flameOuter: 0xff6020, smoke: 0x1a1410,
      mistScale: 1.8, lifeMul: 1.15, rare: 1, shakeMul: 1.6,
      toast: 'ANFO — CONSTRUCTION BLAST' },
    dynamite:  { pool: 0x3a2010, mist: 0xfff0c0, fire: 0.90, boom: 1.40,
      insultMul: 1.55, insultKind: 'shock', vision: 0.20, sfx: 'crack',
      flameCore: 0xffffff, flameOuter: 0xffaa40, smoke: 0x484040,
      mistScale: 1.2, lifeMul: 0.75, rare: 1, shakeMul: 1.4,
      toast: 'EXPLOSIVES MAGAZINE — DETONATION' },
    acetylene: { pool: 0x000000, mist: 0xaaccff, fire: 1.20, boom: 1.15,
      insultMul: 1.30, insultKind: 'shock', vision: 0.25, sfx: 'crack',
      flameCore: 0xa8d0ff, flameOuter: 0x4080ff, smoke: 0x303848,
      mistScale: 1.3, lifeMul: 0.7, rare: 1, shakeMul: 1.1,
      toast: 'ACETYLENE CYLINDERS — WHITE FLASH' },
    ammonium:  { pool: 0xe8e0c8, mist: 0xf8f0d8, fire: 0.95, boom: 1.45,
      insultMul: 1.60, insultKind: 'blast', vision: 0.45, sfx: 'anfo',
      flameCore: 0xfff8e0, flameOuter: 0xffc060, smoke: 0xd8d0b8,
      mistScale: 2.4, lifeMul: 1.2, rare: 1, shakeMul: 1.55,
      toast: 'AMMONIUM NITRATE — FERTILIZER BLAST' },
    fireworks: { pool: 0x201018, mist: 0xff60c0, fire: 0.75, boom: 0.85,
      insultMul: 0.90, insultKind: 'shock', vision: 0.22, sfx: 'multi',
      flameCore: 0xff60ff, flameOuter: 0x40ffc0, smoke: 0x403040,
      mistScale: 1.5, lifeMul: 1.0, rare: 1, shakeMul: 0.9,
      toast: 'FIREWORKS LOAD — AERIAL BURSTS' },
    blackpowder:{ pool: 0x2a2018, mist: 0xd0c8b0, fire: 0.55, boom: 0.70,
      insultMul: 0.85, insultKind: 'blast', vision: 0.50, sfx: 'anfo',
      flameCore: 0xffe8a0, flameOuter: 0xc07030, smoke: 0xc8c0a8,
      mistScale: 2.0, lifeMul: 1.25, rare: 1, shakeMul: 1.0,
      toast: 'BLACK POWDER — WHITE SMOKE BLAST' }
  };

  function makeFireCluster() {
    var fire = new T.Group();
    var flames = [], smoke = [];
    for (var f = 0; f < 5; f++) {
      var fl = quad(2.6 + f * 0.5, f < 2 ? 0xffd76a : 0xff6a1e, 0.7);
      fl.position.set((f - 2) * 0.7, 1.2 + f * 0.35, 0);
      fl.userData = { ph: Math.random() * 6.28 };
      fire.add(fl);
      flames.push(fl);
    }
    for (var k = 0; k < 6; k++) {
      var sm = quad(4.5 + k * 1.8, 0x2b2724, 0.30);
      sm.material.blending = T.NormalBlending;
      sm.position.y = 3.5 + k * 3.4;
      sm.userData = { ph: Math.random() * 6.28 };
      fire.add(sm);
      smoke.push(sm);
    }
    /* ground spill pool — flat disc on the carriageway */
    var pool = new T.Mesh(
      new T.CircleGeometry(3.2, 16),
      new T.MeshBasicMaterial({
        color: 0x1a1008, transparent: true, opacity: 0,
        depthWrite: false, side: T.DoubleSide
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.04;
    fire.add(pool);
    /* vapor / mist column for chlorine, toxic, LPG */
    var mist = [];
    for (var m = 0; m < 4; m++) {
      var mq = quad(3.2 + m * 1.4, 0xb8e060, 0.0);
      mq.material.blending = T.NormalBlending;
      mq.position.y = 1.2 + m * 1.8;
      mq.userData = { ph: Math.random() * 6.28 };
      fire.add(mq);
      mist.push(mq);
    }
    fire.visible = false;
    return { fire: fire, flames: flames, smoke: smoke, pool: pool, mist: mist };
  }

  function RoadBlasts(scene, three) {
    T = three;
    this.scene = scene;
    this.slots = [];
    for (var i = 0; i < BLAST_POOL; i++) {
      var cl = makeFireCluster();
      scene.add(cl.fire);
      this.slots.push({
        fire: cl.fire,
        flames: cl.flames,
        smoke: cl.smoke,
        pool: cl.pool,
        mist: cl.mist,
        active: false,
        t: 0,
        life: 0,
        boom: 0,
        shake: 0,
        near: 0,
        sizeRoll: 0.5,
        _blown: false,
        s: 0,
        lat: 0,
        spill: 'gasoline',
        cargoId: -1,
        patientRate: 1,
        scoreBonus: 1,
        fireAmt: 1,
        boomAmt: 1,
        insultMul: 1,
        insultKind: 'thermal',
        vision: 0,
        sfx: 'fuel',
        mistScale: 1,
        shakeMul: 1
      });
    }
  }

  /**
   * Place a blast. opts: { size, spill, cargoId, patientRate }
   * spill is a SPILL_VIS key. cargoId / patientRate come from the hazmat
   * catalogue so two corrosives can share a visual class but worsen the
   * patient at different rates.
   * Legacy: spawn(renderer, s, lat, size) still works.
   */
  RoadBlasts.prototype.spawn = function (renderer, s, lat, sizeOrOpts) {
    if (!renderer || !renderer.track) return null;
    var opts = (sizeOrOpts && typeof sizeOrOpts === 'object')
      ? sizeOrOpts : { size: sizeOrOpts };
    var size = opts.size;
    var spillKey = opts.spill || 'gasoline';
    var vis = SPILL_VIS[spillKey] || SPILL_VIS.gasoline;
    var t = renderer.track;
    var slot = null;
    for (var i = 0; i < this.slots.length; i++) {
      if (!this.slots[i].active) { slot = this.slots[i]; break; }
    }
    /* steal oldest if full */
    if (!slot) {
      var oldest = this.slots[0];
      for (var j = 1; j < this.slots.length; j++) {
        if (this.slots[j].t > oldest.t) oldest = this.slots[j];
      }
      slot = oldest;
    }
    var w = renderer.posAtMetres(s, lat, {});
    var y = w.y + (t.propBase ? t.propBase(s / t.step, lat) : 0);
    slot.fire.position.set(w.x, y, w.z);
    slot.fire.rotation.y = w.head || 0;
    slot.fire.visible = true;
    slot.active = true;
    slot.t = 0;
    var lifeBase = 10 + (size || 0.5) * 8 + (vis.fire ? 0 : 4);
    slot.life = lifeBase * (vis.lifeMul || 1);
    slot.boom = 0;
    slot.shake = 0;
    slot.near = 0;
    slot.sizeRoll = Math.max(0.15, Math.min(1, size === undefined ? 0.55 : size));
    slot._blown = false;
    slot.s = s;
    slot.lat = lat;
    slot.spill = spillKey;
    slot.cargoId = (opts.cargoId != null) ? (opts.cargoId | 0) : -1;
    /* Material-specific patient rate (hazmat) multiplies class insultMul.
     * Fallback 1 when no cargo id (generic gasoline/diesel pile-up). */
    var matRate = 1;
    if (opts.patientRate != null && isFinite(opts.patientRate)) {
      matRate = Math.max(0.15, Math.min(3.0, +opts.patientRate));
    } else if (slot.cargoId >= 0 && global.AidHazmat && global.AidHazmat.byId) {
      var mat = global.AidHazmat.byId(slot.cargoId);
      if (mat && mat.patientRate != null) matRate = +mat.patientRate;
    }
    slot.patientRate = matRate;
    /* horror fireball score multiplier — UDMH is the top of the ladder */
    var sBonus = 1;
    if (opts.scoreBonus != null && isFinite(opts.scoreBonus)) {
      sBonus = Math.max(0.4, Math.min(5.0, +opts.scoreBonus));
    } else if (vis.scoreBonus != null) {
      sBonus = +vis.scoreBonus;
    } else if (slot.cargoId >= 0 && global.AidHazmat && global.AidHazmat.byId) {
      var mat2 = global.AidHazmat.byId(slot.cargoId);
      if (mat2 && mat2.scoreBonus != null) sBonus = +mat2.scoreBonus;
    }
    slot.scoreBonus = sBonus;
    slot.fireAmt = vis.fire;
    slot.boomAmt = vis.boom;
    slot.insultMul = vis.insultMul != null ? vis.insultMul : 1;
    slot.insultKind = vis.insultKind || 'thermal';
    slot.vision = vis.vision || 0;
    slot.sfx = vis.sfx || 'fuel';
    slot.mistScale = vis.mistScale || 1;
    slot.shakeMul = vis.shakeMul || 1;
    /* pure miasma: delayed soft “release”; explosives: almost immediate */
    if (vis.boom > 0.55) slot.nextBoom = 0.05 + Math.random() * 0.18;
    else if (vis.boom > 0.2) slot.nextBoom = 0.08 + Math.random() * 0.28;
    else if (vis.insultKind === 'miasma') slot.nextBoom = 0.4 + Math.random() * 0.8;
    else slot.nextBoom = 1e9;
    /* pool colour + start invisible (fades in) */
    if (slot.pool && slot.pool.material) {
      slot.pool.material.color.setHex(vis.pool || 0x1a1008);
      slot.pool.material.opacity = 0;
      var pr = 2.4 + slot.sizeRoll * 3.2 * (vis.insultKind === 'miasma' ? 1.4 : 1);
      slot.pool.scale.set(pr, pr, 1);
    }
    if (slot.mist) {
      var wantMist = !!(vis.mist) && (vis.mistScale > 0.2 || vis.insultKind === 'miasma' ||
                        spillKey === 'lpg' || spillKey === 'propane');
      for (var mi = 0; mi < slot.mist.length; mi++) {
        var mm = slot.mist[mi];
        if (wantMist) {
          mm.material.color.setHex(vis.mist);
          mm.material.opacity = 0;
          mm.visible = true;
        } else {
          mm.visible = false;
          mm.material.opacity = 0;
        }
      }
    }
    /* flame / smoke colours per class */
    for (var fi = 0; fi < slot.flames.length; fi++) {
      var fl = slot.flames[fi];
      fl.visible = vis.fire > 0.05;
      if (fl.material && fl.material.color) {
        fl.material.color.setHex(fi < 2
          ? (vis.flameCore || 0xffd76a)
          : (vis.flameOuter || 0xff6a1e));
      }
    }
    for (var si = 0; si < slot.smoke.length; si++) {
      var sm = slot.smoke[si];
      if (sm.material && sm.material.color)
        sm.material.color.setHex(vis.smoke || 0x2b2724);
    }
    return slot;
  };

  RoadBlasts.prototype.maxShake = function () {
    var m = 0;
    for (var i = 0; i < this.slots.length; i++) {
      if (this.slots[i].active && this.slots[i].shake > m)
        m = this.slots[i].shake;
    }
    return m;
  };

  /**
   * Patient effect while inside a blast / miasma cloud.
   * Returns { insult, vision, kind, spill, cargoId, patientRate } for the
   * worst overlapping slot.
   *
   * Insult units match kernel cornering excess-g load. Miasma uses a larger
   * soft radius (bad air) with less shock; ANFO core is worse than a hairpin.
   *
   * Rate-of-worsening = class insultMul × material patientRate.
   * So sulfuric, HCl, and caustic (same corrosive visual) still hurt at
   * different speeds; chlorine / H2S / pesticide each have their own pace.
   */
  RoadBlasts.prototype.patientEffectAt = function (s, lat) {
    var best = { insult: 0, vision: 0, kind: 'thermal', spill: null,
                 cargoId: -1, patientRate: 1, scoreBonus: 1 };
    for (var i = 0; i < this.slots.length; i++) {
      var S = this.slots[i];
      if (!S.active) continue;
      var fAmt = (S.fireAmt != null) ? S.fireAmt : 1;
      var bAmt = (S.boomAmt != null) ? S.boomAmt : 1;
      var kind = S.insultKind || 'thermal';
      var mul = S.insultMul != null ? S.insultMul : 1;
      var rate = (S.patientRate != null && isFinite(S.patientRate))
        ? S.patientRate : 1;
      var sBon = (S.scoreBonus != null && isFinite(S.scoreBonus))
        ? S.scoreBonus : 1;
      /* pure coolant barely registers; miasma/explosives always do */
      if (fAmt < 0.08 && bAmt < 0.2 && S.boom < 0.05 && kind !== 'miasma')
        continue;

      var ds = Math.abs((S.s || 0) - s);
      var dl = Math.abs((S.lat || 0) - (lat || 0));
      var mistR = (S.mistScale || 1);
      var radius = 5.5 + (S.sizeRoll || 0.5) * 9
                 + Math.max(0, S.boom) * 6
                 + fAmt * 3
                 + (kind === 'miasma' ? 8 * mistR : 0);
      var d = Math.sqrt(ds * ds + dl * dl * 0.65);
      if (d >= radius) continue;

      var u = 1 - d / radius;
      var core = kind === 'miasma' ? u * 0.85 + u * u * 0.35 : u * u;
      var thermal = fAmt * (0.55 + (S.sizeRoll || 0.5) * 0.55);
      var shock = Math.max(S.boom, 0) * (0.9 + bAmt * 0.5);
      /* miasma load scales harder with material rate — bad air is the point */
      var miasma = (kind === 'miasma')
        ? (0.70 + (S.sizeRoll || 0.5) * 0.55) * mistR * (0.55 + 0.55 * rate)
        : 0;
      var load = core * Math.max(thermal, shock * 1.15, miasma);
      /* class mul × material rate; miasma weights rate a bit more so
       * chlorine vs sewage is obvious on the patient monitor */
      var rateW = (kind === 'miasma') ? (0.35 + 0.65 * rate) : rate;
      var insult = load * 1.25 * mul * rateW;
      var vision = core * (S.vision || 0) * (0.75 + 0.35 * Math.min(1.6, rate));
      if (insult > best.insult) {
        best.insult = insult > 3.0 ? 3.0 : insult;
        best.vision = vision;
        best.kind = kind;
        best.spill = S.spill;
        best.cargoId = (S.cargoId != null) ? S.cargoId : -1;
        best.patientRate = rate;
        best.scoreBonus = sBon;
      } else if (vision > best.vision) {
        best.vision = vision;
      }
    }
    return best;
  };

  /** @deprecated use patientEffectAt — returns insult only */
  RoadBlasts.prototype.patientInsultAt = function (s, lat) {
    return this.patientEffectAt(s, lat).insult;
  };

  RoadBlasts.prototype.hideAll = function () {
    for (var i = 0; i < this.slots.length; i++) {
      this.slots[i].active = false;
      this.slots[i].fire.visible = false;
      this.slots[i].shake = 0;
    }
    if (global.AidSfx && global.AidSfx.setFire) global.AidSfx.setFire(0, 0);
  };

  RoadBlasts.prototype.update = function (dt, camPos, night) {
    var anyNear = 0, loudest = 0;
    for (var si = 0; si < this.slots.length; si++) {
      var S = this.slots[si];
      if (!S.active) continue;
      S.t += dt;
      if (S.t > S.life) {
        S.active = false;
        S.fire.visible = false;
        S.shake = 0;
        continue;
      }

      var dx = camPos.x - S.fire.position.x;
      var dz = camPos.z - S.fire.position.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      S.near = Math.max(0, Math.min(1, 1 - dist / 220));
      var fAmt = (S.fireAmt != null) ? S.fireAmt : 1;
      var bAmt = (S.boomAmt != null) ? S.boomAmt : 1;
      var mScale = S.mistScale || 1;
      var isMiasma = S.insultKind === 'miasma';
      if (S.near > anyNear && (fAmt > 0.1 || isMiasma)) {
        anyNear = S.near;
        loudest = isMiasma
          ? (0.25 + 0.35 * S.sizeRoll) * mScale * 0.5
          : (0.55 + 0.45 * S.sizeRoll) * fAmt;
      }

      /* primary release / detonation */
      if (!S._blown && S.t > S.nextBoom) {
        S._blown = true;
        S.boom = bAmt;
        var shMul = S.shakeMul || 1;
        S.shake = (0.35 + 0.65 * Math.max(bAmt, isMiasma ? 0.35 : 0)) *
                  (0.40 + 0.60 * S.near) * shMul;
        var sfxKind = S.sfx || 'fuel';
        var boomSz = (0.40 + S.sizeRoll * 0.50) * Math.min(1.35, bAmt + 0.15);
        if (global.AidSfx) {
          if (sfxKind === 'hiss' && global.AidSfx.miasmaHiss) {
            global.AidSfx.miasmaHiss(0.45 + S.sizeRoll * 0.4, S.near);
          } else if (global.AidSfx.explosion && (bAmt > 0.12 || sfxKind === 'multi')) {
            global.AidSfx.explosion(boomSz, S.near, sfxKind);
          }
          if (global.AidSfx.whoa && S.near > 0.32 &&
              (bAmt > 0.25 || sfxKind === 'anfo' || sfxKind === 'crack')) {
            var wn = global.AidSfx.whoa, nr = S.near;
            setTimeout(function () {
              try { wn(3 + ((Math.random() * 3) | 0), 0.12 * nr); } catch (e) {}
            }, 280 + Math.random() * 240);
          }
        }
      }
      if (S.boom > 0) {
        var decay = (S.sfx === 'crack') ? 1.4 : 0.85;
        S.boom -= dt * decay; if (S.boom < 0) S.boom = 0;
      }
      if (S.shake > 0) { S.shake -= dt * 2.2; if (S.shake < 0) S.shake = 0; }

      /* fade as life ends */
      var lifeFade = S.t > S.life - 2.5
        ? Math.max(0, (S.life - S.t) / 2.5) : 1;
      var B = S.boom;
      var nightMul = night ? 1.2 : 0.9;

      /* ground spill pool grows then holds */
      if (S.pool && S.pool.material) {
        var pu = Math.min(1, S.t / 1.4);
        S.pool.material.opacity = (0.55 + 0.25 * S.sizeRoll) * pu * lifeFade;
      }
      /* vapor / miasma column — larger and denser for gas clouds */
      if (S.mist) {
        for (var mi2 = 0; mi2 < S.mist.length; mi2++) {
          var mq = S.mist[mi2];
          if (!mq.visible) continue;
          var mph = mq.userData.ph;
          var drift = isMiasma ? 1.6 : 1;
          mq.position.x = Math.sin(S.t * 0.4 + mph) * (0.8 + mi2 * 0.5) * drift;
          mq.position.z = Math.cos(S.t * 0.33 + mph) * (0.6 + mi2 * 0.4) * drift;
          mq.position.y = (1.2 + mi2 * 1.8) * (isMiasma ? 1.25 : 1);
          var mOp = isMiasma ? (0.38 - mi2 * 0.04) : (0.22 - mi2 * 0.03);
          mq.material.opacity = mOp * lifeFade * Math.min(1, S.t * 0.8) * mScale;
          var ms = (1 + mi2 * 0.15 + B * 0.3) * mScale;
          mq.scale.set(ms, ms, 1);
          mq.lookAt(camPos);
        }
      }

      for (var i = 0; i < S.flames.length; i++) {
        var fl = S.flames[i];
        if (!fl.visible) continue;
        var u = fl.userData;
        var g = 0.7 + 0.3 * Math.sin(S.t * 6.1 + u.ph)
                    + 0.2 * Math.sin(S.t * 13.7 + u.ph * 1.7);
        fl.material.opacity =
          ((0.34 + 0.30 * g) * nightMul + B * 0.5) * lifeFade * fAmt;
        var sc = 0.9 + 0.25 * g + B * 1.6;
        /* fireworks: multi-coloured flicker */
        if (S.spill === 'fireworks' && fl.material && fl.material.color) {
          var hues = [0xff40c0, 0x40ffc0, 0xffe040, 0x60a0ff, 0xff8040];
          if (((S.t * 8 + i) | 0) % 3 === 0)
            fl.material.color.setHex(hues[(i + (S.t * 5 | 0)) % hues.length]);
        }
        fl.scale.set(sc, sc * 1.3, 1);
        fl.lookAt(camPos);
      }
      for (var k2 = 0; k2 < S.smoke.length; k2++) {
        var sm = S.smoke[k2];
        var su = sm.userData;
        sm.position.x = Math.sin(S.t * 0.35 + su.ph) * (1.2 + k2 * 0.9);
        sm.position.z = Math.cos(S.t * 0.27 + su.ph) * (0.8 + k2 * 0.7);
        var smokeBase = isMiasma ? 0.42 : 0.30;
        sm.material.opacity =
          (smokeBase - k2 * 0.035) * (1 + B * 1.2) * lifeFade *
          Math.max(isMiasma ? 0.55 : 0.35, fAmt, isMiasma ? 0.7 : 0);
        var ss = (1 + B * 0.8) * (isMiasma ? 1.25 : 1);
        sm.scale.set(ss, ss, 1);
        sm.lookAt(camPos);
      }
    }
    if (global.AidSfx && global.AidSfx.setFire) {
      if (anyNear > 0.05) global.AidSfx.setFire(loudest, anyNear);
      else global.AidSfx.setFire(0, 0);
    }
  };

  RoadBlasts.SPILL_VIS = SPILL_VIS;
  RoadBlasts.SPILL_KEYS = Object.keys(SPILL_VIS);

  global.AidFlares = {
    Scene: Scene,
    RoadBlasts: RoadBlasts,
    SPILL_VIS: SPILL_VIS,
    init: function (three) { T = three; },
    Flares: Flares,
    spacingFor: spacingFor,
    MAX: MAX
  };
})(window);
