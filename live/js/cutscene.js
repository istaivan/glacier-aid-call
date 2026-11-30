/* cutscene.js — the scramble, the load, and the handoff.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas: the crew get up from their desks and run to the rig, the way a
 * flight crew runs to an aircraft in every scramble scene ever shot — and the
 * way a Darius-lineage cabinet launches you before it lets you fly.
 *
 * What makes those sequences work is not detail, it is BEATS. The alarm lands
 * first and nothing moves. Then everything moves at once. Then a door. Then
 * you are already going. So this is a beat machine, not an animation: each
 * scene is a list of timed beats, and the draw code asks "how far into which
 * beat am I" and renders that. Skippable at any point, because a cutscene you
 * cannot skip is a cutscene you come to hate.
 *
 * Everything is drawn from code into the 2D overlay in side elevation —
 * silhouettes, one strong key light, the beacon doing the colour work. That
 * reads as arcade rather than as cheap 3D, and it costs nothing.
 */
(function (global) {
  'use strict';

  var AMBER = '#f2b21c', RED = '#e8331f', BLUE = '#4d6ee0',
      WHITE = '#ffffff', CYAN = '#4de0e0', DIM = '#7a7a72';

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function ease(t) { return t * t * (3 - 2 * t); }

  // ---- scene definitions ----------------------------------------------------
  /* Each beat: { t: seconds, id }. `t` is the beat's DURATION. */
  var SCENES = {
    scramble_stjoe: {
      title: 'SCRAMBLE',
      sub: 'PEACEHEALTH ST JOSEPH',
      building: 'hospital',
      beats: [
        { t: 1.5, id: 'quiet' },
        { t: 1.2, id: 'alarm' },
        { t: 2.2, id: 'run' },
        { t: 1.0, id: 'board' },
        { t: 1.2, id: 'doors' },
        { t: 1.6, id: 'roll' }
      ]
    },
    scramble_glacier: {
      title: 'TONED OUT',
      sub: 'WHATCOM CO. FIRE DIST. 14 — GLACIER',
      building: 'firehall',
      beats: [
        { t: 1.3, id: 'quiet' },
        { t: 1.1, id: 'alarm' },
        { t: 2.0, id: 'run' },
        { t: 0.9, id: 'board' },
        { t: 1.3, id: 'doors' },
        { t: 1.5, id: 'roll' }
      ]
    },
    load_scene: {
      title: 'ON SCENE',
      sub: 'LOADING',
      building: 'wreck',
      beats: [
        { t: 1.4, id: 'arrive' },
        { t: 2.0, id: 'carry' },
        { t: 1.4, id: 'load' },
        { t: 1.2, id: 'doors' },
        { t: 1.2, id: 'roll' }
      ]
    },
    handoff_hospital: {
      title: 'ARRIVED',
      sub: 'HANDOFF',
      building: 'hospital',
      beats: [
        { t: 1.2, id: 'arrive' },
        { t: 1.4, id: 'doors' },
        { t: 2.0, id: 'carry' },
        { t: 1.8, id: 'inside' }
      ]
    },
    handoff_air: {
      title: 'AIR TRANSFER',
      sub: 'GLACIER L.Z.',
      building: 'meadow',
      beats: [
        { t: 1.4, id: 'arrive' },
        { t: 1.6, id: 'inbound' },
        { t: 1.6, id: 'doors' },
        { t: 2.2, id: 'carry' },
        { t: 2.0, id: 'lift' }
      ]
    }
  };

  // ---- the runner -----------------------------------------------------------
  function Cutscene(kind, era, opts) {
    this.def = SCENES[kind] || SCENES.scramble_glacier;
    this.kind = kind;
    this.era = era;
    this.opts = opts || {};
    this.t = 0;
    this.total = 0;
    for (var i = 0; i < this.def.beats.length; i++) this.total += this.def.beats[i].t;
    this.done = false;
    this.skipped = false;

    /* ---- WHO ELSE IS ON THIS SCENE ------------------------------------
     * Rolled ONCE, here, so the cast cannot change between frames. See the
     * note above worker(). "Sometimes" is the specification, so most of these
     * are coin flips rather than certainties, and the explosion is one scene
     * in twelve. */
    var r = (this.opts.seed || ((Math.random() * 0xffffff) | 0)) >>> 0;
    function roll() {
      r = (r * 1664525 + 1013904223) >>> 0;
      return ((r >>> 8) & 0xffff) / 65536;
    }
    this.cast = {
      flagger:   roll() < 0.60,
      flareCrew: roll() < 0.55,
      radio:     roll() < 0.45,
      copper:    roll() < 0.50,      /* a deputy rather than a medic */
      flares:    (roll() * 4) | 0,
      /* ONE IN TWELVE regular car blow-up -- whole value is rarity. */
      blast:     roll() < 0.083,
      /* ~1% hazmat secondary: green UDMH cloud class, placarded truck in the
       * simplified wreck. Separate roll so it stays rarer than a car fire. */
      hazmat:    roll() < 0.010,
      blastAt:   1.2 + roll() * 1.6,
      cargo:     null,
      spill:     null
    };
    if (this.cast.hazmat) {
      this.cast.blast = true;            /* always detonate when hazmat is in */
      if (global.AidHazmat && global.AidHazmat.pickCargo) {
        this.cast.cargo = global.AidHazmat.pickCargo(
          ((this.opts.seed || r) ^ 0x11631163) >>> 0);
        this.cast.spill = this.cast.cargo.spill || 'toxic';
      } else {
        this.cast.spill = 'udmh';
        this.cast.cargo = { un: '1163', name: 'UDMH', spill: 'udmh',
                            patientRate: 2.35, scoreBonus: 4.5 };
      }
    }
    this._blown = false;
  }

  Cutscene.prototype.update = function (dt) {
    this.t += dt;
    if (this.t >= this.total) { this.t = this.total; this.done = true; }
  };

  Cutscene.prototype.skip = function () { this.skipped = true; this.done = true; };

  /** -> { id, u } where u is 0..1 within the current beat. */
  Cutscene.prototype.beat = function () {
    var acc = 0, b = this.def.beats;
    for (var i = 0; i < b.length; i++) {
      if (this.t < acc + b[i].t) {
        return { id: b[i].id, u: (this.t - acc) / b[i].t, index: i };
      }
      acc += b[i].t;
    }
    return { id: b[b.length - 1].id, u: 1, index: b.length - 1 };
  };

  /** True once we are at or past a named beat — for things that latch on. */
  Cutscene.prototype.past = function (id) {
    var acc = 0, b = this.def.beats;
    for (var i = 0; i < b.length; i++) {
      if (b[i].id === id) return this.t >= acc;
      acc += b[i].t;
    }
    return false;
  };

  // ---- drawing --------------------------------------------------------------

  /* A running figure. Two-segment legs on a counter-phase cycle with an arm
   * swing and a vertical bob is the whole trick — at silhouette scale that is
   * indistinguishable from real running, and anything more is wasted. */
  function figure(x, ctx, px, py, h, phase, running, carrying) {
    var c = ctx;
    var head = h * 0.16, torso = h * 0.38, leg = h * 0.46;
    var bob = running ? Math.sin(phase * 2) * h * 0.025 : 0;
    var y = py + bob;

    c.lineWidth = Math.max(2, h * 0.085);
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // legs
    var swing = running ? Math.sin(phase) * 0.85 : 0.12;
    var swing2 = running ? Math.sin(phase + Math.PI) * 0.85 : -0.12;
    var hipY = y - leg;
    [swing, swing2].forEach(function (s) {
      var kneeX = px + Math.sin(s) * leg * 0.45;
      var kneeY = hipY + Math.cos(s * 0.6) * leg * 0.5;
      var footX = px + Math.sin(s) * leg * 0.85;
      var footY = y - Math.max(0, Math.sin(s * 2) * h * 0.06);
      c.beginPath();
      c.moveTo(px, hipY); c.lineTo(kneeX, kneeY); c.lineTo(footX, footY);
      c.stroke();
    });

    // torso
    var shoulderY = hipY - torso;
    c.beginPath();
    c.moveTo(px, hipY);
    c.lineTo(px + (running ? Math.sin(phase) * h * 0.03 : 0), shoulderY);
    c.stroke();

    // arms
    if (carrying) {
      // both arms forward, holding the rail of a cot
      c.beginPath();
      c.moveTo(px, shoulderY + h * 0.04);
      c.lineTo(px + h * 0.26, shoulderY + h * 0.10);
      c.stroke();
    } else {
      var a1 = running ? Math.sin(phase + Math.PI) * 0.9 : 0.2;
      var a2 = running ? Math.sin(phase) * 0.9 : -0.2;
      [a1, a2].forEach(function (a) {
        var ex = px + Math.sin(a) * h * 0.22;
        var ey = shoulderY + h * 0.16 + Math.cos(a) * h * 0.06;
        c.beginPath();
        c.moveTo(px, shoulderY + h * 0.03); c.lineTo(ex, ey); c.stroke();
      });
    }

    // head
    c.beginPath();
    c.arc(px + (running ? Math.sin(phase) * h * 0.02 : 0),
          shoulderY - head * 0.7, head * 0.55, 0, Math.PI * 2);
    c.fill();
  }

  /* ==========================================================================
   * THE SCENE IS NOT EMPTY
   * ==========================================================================
   *
   * Douglas: "if the still shot in question is at the SCENE sometimes it should
   * be and in this case have an EMT person or a cop walking around doing stuff
   * and waving people through or putting the flares down. maybe once in a while
   * the rare explosion and the WHOA sound."
   *
   * He is right that this is the shot that most needed it. Every other cutscene
   * has people in it because people are the SUBJECT -- the crew running to the
   * rig, the cot going through the doors. ON SCENE had the wreck, the rig, and
   * the two crew carrying the cot, and everyone else on a real incident scene
   * was missing: the deputy standing in the road turning traffic, the second
   * unit's medic walking the shoulder dropping flares, somebody on a radio.
   * That is most of what an incident scene LOOKS like from a passing car, and
   * it is why the shot read as a diorama.
   *
   * SOMETIMES, not always. He said "sometimes" and that is doing real work: an
   * incident with a full cast every single time is a set. Some scenes get a
   * flagger, some get a flare crew, some get both, some get neither and are
   * just a wreck and a rig, which is also true to life.
   *
   * The whole cast is drawn in the same side-elevation silhouette as everything
   * else in this file. No new drawing technique, no new cost.
   */

  /* A working figure: standing, walking, waving traffic through, or bent over
   * placing a flare. `figure()` above handles running and carrying; this is its
   * counterpart for people who are not going anywhere in a hurry.
   *
   * The arm is the whole performance. A flagger's arm is a slow, wide, repeated
   * sweep across the body -- it is the most legible human gesture there is at
   * silhouette scale, which is exactly why it is the gesture used to direct
   * traffic in the first place. */
  function worker(c, px, py, h, t, action, tone, hiVis) {
    var head = h * 0.16, torso = h * 0.38, leg = h * 0.46;
    var hipY = py - leg, shoulderY = hipY - torso;

    /* a bend at the waist, for the one who is putting flares down */
    var bend = 0;
    if (action === 'flare') {
      /* down, place, up, pause -- a four-second cycle with a hold at the
       * bottom, because the hold is what makes it read as PLACING something
       * rather than as bobbing */
      var ph = (t % 4) / 4;
      bend = ph < 0.30 ? ease(ph / 0.30)
           : ph < 0.45 ? 1
           : ph < 0.70 ? 1 - ease((ph - 0.45) / 0.25) : 0;
    }
    var lean = bend * 0.85;

    c.strokeStyle = tone;
    c.fillStyle = tone;
    c.lineWidth = Math.max(2, h * 0.085);
    c.lineCap = 'round';
    c.lineJoin = 'round';

    /* legs -- a shallow stance, one foot forward, or a slow walk cycle */
    var walk = (action === 'walk') ? Math.sin(t * 3.4) * 0.55 : 0.14;
    [walk, -walk].forEach(function (s) {
      var kneeX = px + Math.sin(s) * leg * 0.45;
      var kneeY = hipY + Math.cos(s * 0.6) * leg * 0.5;
      c.beginPath();
      c.moveTo(px, hipY);
      c.lineTo(kneeX, kneeY);
      c.lineTo(px + Math.sin(s) * leg * 0.8, py);
      c.stroke();
    });

    /* torso, folded forward when bending */
    var sx = px + Math.sin(lean) * torso * 0.9;
    var sy = hipY - Math.cos(lean) * torso;
    c.beginPath();
    c.moveTo(px, hipY); c.lineTo(sx, sy); c.stroke();

    /* arms */
    if (action === 'wave') {
      /* THE SWEEP. Across the body and back, about one pass a second, with the
       * far arm held out low as the "stop" side -- which is what a deputy
       * turning traffic past a scene actually does with their hands. */
      var sweep = Math.sin(t * 3.1);
      var ax = sx + sweep * h * 0.34;
      var ay = sy + h * 0.06 - Math.abs(sweep) * h * 0.10;
      c.beginPath();
      c.moveTo(sx, sy + h * 0.03); c.lineTo(ax, ay); c.stroke();
      c.beginPath();
      c.moveTo(sx, sy + h * 0.03);
      c.lineTo(sx - h * 0.26, sy + h * 0.20);
      c.stroke();
    } else if (action === 'flare') {
      /* one arm down to the road surface, holding the flare */
      var fx = sx + Math.sin(lean + 0.5) * h * 0.28;
      var fy = sy + h * 0.10 + bend * h * 0.30;
      c.beginPath();
      c.moveTo(sx, sy + h * 0.03); c.lineTo(fx, fy); c.stroke();
      c.beginPath();
      c.moveTo(sx, sy + h * 0.03);
      c.lineTo(sx - h * 0.14, sy + h * 0.22);
      c.stroke();
    } else if (action === 'radio') {
      /* one hand up at the shoulder -- the lapel mic, universally readable */
      c.beginPath();
      c.moveTo(sx, sy + h * 0.03);
      c.lineTo(sx + h * 0.10, sy - h * 0.02);
      c.stroke();
      c.beginPath();
      c.moveTo(sx, sy + h * 0.03);
      c.lineTo(sx - h * 0.18, sy + h * 0.24);
      c.stroke();
    } else {
      c.beginPath();
      c.moveTo(sx, sy + h * 0.03);
      c.lineTo(sx + h * 0.16, sy + h * 0.24);
      c.stroke();
      c.beginPath();
      c.moveTo(sx, sy + h * 0.03);
      c.lineTo(sx - h * 0.16, sy + h * 0.24);
      c.stroke();
    }

    /* head */
    c.beginPath();
    c.arc(sx + Math.sin(lean) * head * 0.6, sy - Math.cos(lean) * head * 0.7,
          head * 0.55, 0, Math.PI * 2);
    c.fill();

    /* THE VEST. A band across the chest in retroreflective yellow-green is the
     * single detail that turns a silhouette into an emergency worker, and it
     * is one rectangle. Worth more than everything above it put together. */
    if (hiVis) {
      c.save();
      c.strokeStyle = hiVis;
      c.lineWidth = Math.max(2, h * 0.10);
      c.beginPath();
      c.moveTo(sx - Math.cos(lean) * h * 0.02, sy + h * 0.07);
      c.lineTo(sx + Math.sin(lean) * h * 0.14, sy + h * 0.20);
      c.stroke();
      c.restore();
    }
  }

  /* A burning flare on the road: the point of light, the glow it throws on the
   * surface, and the little column of smoke off the top. */
  function flareOnRoad(c, x, y, t, seed) {
    var flick = 0.72 + 0.28 * Math.sin(t * 17 + seed * 3.3) *
                       Math.sin(t * 6.1 + seed);
    var r = 26 * flick;
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0.00, 'rgba(255,236,206,' + (0.95 * flick) + ')');
    g.addColorStop(0.22, 'rgba(255,120,40,' + (0.62 * flick) + ')');
    g.addColorStop(1.00, 'rgba(255,60,20,0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    /* the wash on the road surface, which is flatter and wider than the flame */
    var g2 = c.createRadialGradient(x, y, 0, x, y, r * 2.4);
    g2.addColorStop(0, 'rgba(255,90,30,0.20)');
    g2.addColorStop(1, 'rgba(255,90,30,0)');
    c.save();
    c.translate(x, y); c.scale(1, 0.28); c.translate(-x, -y);
    c.fillStyle = g2;
    c.beginPath(); c.arc(x, y, r * 2.4, 0, Math.PI * 2); c.fill();
    c.restore();
    /* smoke */
    c.fillStyle = 'rgba(190,180,170,0.10)';
    for (var i = 0; i < 4; i++) {
      var u = ((t * 0.6 + i * 0.25 + seed) % 1);
      c.beginPath();
      c.arc(x + Math.sin(u * 5 + seed) * 7, y - u * 46,
            3 + u * 9, 0, Math.PI * 2);
      c.fill();
    }
  }

  /* ---- THE RARE ONE -------------------------------------------------------
   *
   * Douglas: "maybe once in a while the rare explosion and the WHOA sound."
   *
   * ONCE IN A WHILE IS THE SPECIFICATION. This fires on roughly one on-scene
   * cutscene in twelve, and it has to stay that way -- the entire value of it
   * is that you have watched the attract loop a dozen times and then something
   * happens. Make it common and it is a firework; keep it rare and it is a
   * moment. The roll is off the scene's own seed so a given attract cycle
   * either has one or does not, and it cannot flicker.
   *
   * The sound is AidSfx.explosion() followed by AidSfx.whoa() -- both already
   * built, neither ever called from here. The crowd reaction lands a beat AFTER
   * the flash, because that is how it works: the bang, then the flinch, then
   * the noise people make. */
  /** Hex 0xRRGGBB → 'r,g,b' for rgba() strings. */
  function hexRgb(hex) {
    hex = (hex >>> 0) || 0xffaa40;
    return ((hex >> 16) & 255) + ',' + ((hex >> 8) & 255) + ',' + (hex & 255);
  }

  /**
   * Fireball / miasma flash. `vis` optional SPILL_VIS-like colours for hazmat
   * (UDMH green cloud, chlorine, etc.).
   */
  function fireball(c, W, H, x, y, u, vis) {
    /* u is 0..1 across the life of the blast */
    var R = W * (0.05 + 0.30 * ease(Math.min(1, u * 1.5)));
    var fade = 1 - ease(Math.max(0, (u - 0.35) / 0.65));
    var core = hexRgb(vis && vis.flameCore != null ? vis.flameCore : 0xfffae1);
    var outer = hexRgb(vis && vis.flameOuter != null ? vis.flameOuter : 0xe25618);
    var mist = hexRgb(vis && vis.mist != null ? vis.mist : 0xffbe46);
    var smok = hexRgb(vis && vis.smoke != null ? vis.smoke : 0x28221e);
    var miasma = !!(vis && vis.insultKind === 'miasma');

    /* the flash: a full-frame white-out for the first few frames only */
    if (u < 0.10) {
      c.save();
      c.globalAlpha = (1 - u / 0.10) * (miasma ? 0.55 : 0.85);
      c.fillStyle = miasma ? ('rgb(' + mist + ')') : '#fff6e2';
      c.fillRect(0, 0, W, H);
      c.restore();
    }

    var g = c.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0.00, 'rgba(' + core + ',' + (0.95 * fade) + ')');
    g.addColorStop(0.28, 'rgba(' + mist + ',' + (0.90 * fade) + ')');
    g.addColorStop(0.62, 'rgba(' + outer + ',' + (0.70 * fade) + ')');
    g.addColorStop(1.00, 'rgba(60,30,20,0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, R * (miasma ? 1.25 : 1), 0, Math.PI * 2); c.fill();

    /* the smoke / vapor head, rising and slowing */
    var sy = y - R * 0.55 * ease(u);
    c.fillStyle = 'rgba(' + smok + ',' + ((miasma ? 0.55 : 0.42) * fade) + ')';
    for (var k = 0; k < 7; k++) {
      var a = k * 0.9 + u * 1.2;
      c.beginPath();
      c.arc(x + Math.cos(a) * R * 0.42, sy + Math.sin(a) * R * 0.24,
            R * (0.20 + 0.10 * Math.abs(Math.sin(k * 2.1))), 0, Math.PI * 2);
      c.fill();
    }

    /* debris, on ballistic arcs — skip for pure miasma clouds */
    if (!miasma || (vis && vis.fire > 0.2)) {
      c.fillStyle = 'rgba(' + mist + ',' + fade + ')';
      for (var d = 0; d < 12; d++) {
        var ang = -0.35 - (d / 12) * 2.4;
        var sp = W * (0.22 + 0.20 * ((d * 37 % 11) / 11));
        var px = x + Math.cos(ang) * sp * u;
        var py = y + Math.sin(ang) * sp * u + H * 0.9 * u * u;
        if (py > H) continue;
        c.fillRect(px, py, 4, 4);
      }
    }
  }

  /**
   * Simplified hazmat tanker silhouette for ON SCENE when cast.hazmat.
   * Pressure-bullet tank + cab + diamond placard block (class colour).
   */
  function hazmatTruckSilhouette(c, x, groundY, W, H, cargo) {
    var L = W * 0.22, h = H * 0.07;
    var tankHex = cargo && cargo.tank != null ? cargo.tank : 0x3a5a38;
    var diamHex = cargo && cargo.diamond != null ? cargo.diamond : 0xf0f0f0;
    var tank = '#' + ('000000' + (tankHex >>> 0).toString(16)).slice(-6);
    var diam = '#' + ('000000' + (diamHex >>> 0).toString(16)).slice(-6);
    c.save();
    c.translate(x, groundY - H * 0.02);
    c.rotate(-0.18);                      /* nosed into the ditch, not inverted */
    /* cab */
    c.fillStyle = '#d0d4cc';
    c.fillRect(-L * 0.48, -h * 1.6, L * 0.32, h * 1.35);
    c.fillStyle = 'rgba(40,50,60,0.55)';
    c.fillRect(-L * 0.44, -h * 1.45, L * 0.18, h * 0.45);
    /* pressure tank (bullet) — scaled arcs (no ellipse() dependency) */
    c.fillStyle = tank;
    c.fillRect(-L * 0.12, -h * 1.55, L * 0.48, h * 1.2);
    c.beginPath();
    c.save();
    c.translate(L * 0.12, -h * 0.95);
    c.scale(L * 0.42 / (h * 0.72), 1);
    c.arc(0, 0, h * 0.72, 0, Math.PI * 2);
    c.restore();
    c.fill();
    c.beginPath();
    c.arc(L * 0.36, -h * 0.95, h * 0.72, -Math.PI / 2, Math.PI / 2);
    c.fill();
    /* placard diamond — full DOT face when AidHazmat is available */
    c.save();
    var pS = Math.max(18, h * 0.95);
    var px = L * 0.08 - pS * 0.5;
    var py = -h * 0.95 - pS * 0.5;
    if (cargo && global.AidHazmat && global.AidHazmat.drawPlacardFace) {
      c.translate(px, py);
      /* draw into a tiny offscreen then blit — face expects origin 0,0 size S */
      var oc = (typeof document !== 'undefined')
        ? document.createElement('canvas') : null;
      if (oc) {
        oc.width = 128; oc.height = 128;
        var ox = oc.getContext('2d');
        global.AidHazmat.drawPlacardFace(ox, 128, cargo);
        c.drawImage(oc, 0, 0, pS, pS);
      } else {
        c.rotate(Math.PI / 4);
        c.fillStyle = diam;
        c.fillRect(-h * 0.28, -h * 0.28, h * 0.56, h * 0.56);
      }
    } else {
      c.translate(L * 0.08, -h * 0.95);
      c.rotate(Math.PI / 4);
      c.fillStyle = diam;
      c.fillRect(-h * 0.28, -h * 0.28, h * 0.56, h * 0.56);
    }
    c.restore();
    /* wheels */
    c.fillStyle = '#141414';
    c.beginPath(); c.arc(-L * 0.32, 0, h * 0.35, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(L * 0.22, 0, h * 0.35, 0, Math.PI * 2); c.fill();
    c.restore();
    /* UN tag under the truck — DOT Alpine/Alternate Gothic when loaded */
    if (cargo && cargo.un) {
      c.fillStyle = 'rgba(242,178,28,0.85)';
      var face = (global.AidHazmat && global.AidHazmat.FONT_ID)
        ? global.AidHazmat.FONT_ID
        : '"DOT Alpine Gothic", "League Gothic Condensed", sans-serif';
      c.font = Math.max(10, H * 0.022) + 'px ' + face;
      c.textAlign = 'center';
      c.fillText(String(cargo.un), x, groundY + H * 0.025);
      if (cargo.name) {
        c.fillStyle = 'rgba(200,220,160,0.75)';
        c.fillText(String(cargo.name).slice(0, 14), x, groundY + H * 0.048);
      }
    }
  }

  /* The cot, carried between two crew. */
  function cot(c, x1, x2, y, tone) {
    c.strokeStyle = tone;
    c.lineWidth = Math.max(2, (x2 - x1) * 0.035);
    c.beginPath();
    c.moveTo(x1, y); c.lineTo(x2, y); c.stroke();
    // the patient: a shape under a blanket, not a person. Restraint reads
    // better here than detail does.
    c.fillStyle = tone;
    c.beginPath();
    c.moveTo(x1 + (x2 - x1) * 0.12, y);
    c.lineTo(x1 + (x2 - x1) * 0.20, y - (x2 - x1) * 0.10);
    c.lineTo(x1 + (x2 - x1) * 0.80, y - (x2 - x1) * 0.10);
    c.lineTo(x1 + (x2 - x1) * 0.88, y);
    c.closePath();
    c.fill();
  }

  /* Side-elevation rig, era-shaped. Matches the body families in cars.js. */
  function rigSilhouette(c, x, groundY, len, body, paint, trim, beaconLit) {
    var h = len * 0.34;
    var wheelR = len * 0.075;
    c.fillStyle = paint;

    if (body === 'sedan') {
      c.fillRect(x, groundY - h * 0.72, len, h * 0.52);
      c.fillRect(x + len * 0.30, groundY - h * 1.20, len * 0.62, h * 0.50);
    } else if (body === 'van') {
      c.fillRect(x, groundY - h * 1.25, len, h * 1.05);
      c.fillRect(x + len * 0.02, groundY - h * 1.42, len * 0.55, h * 0.24);
    } else {
      c.fillRect(x + len * 0.44, groundY - h * 1.55, len * 0.56, h * 1.35);
      c.fillRect(x, groundY - h * 1.05, len * 0.46, h * 0.85);
      c.fillRect(x + len * 0.04, groundY - h * 1.24, len * 0.34, h * 0.26);
    }

    // belt stripe
    c.fillStyle = trim;
    c.fillRect(x, groundY - h * 0.60, len, h * 0.13);

    // wheels
    c.fillStyle = '#141414';
    [0.18, 0.80].forEach(function (f) {
      c.beginPath();
      c.arc(x + len * f, groundY - wheelR, wheelR, 0, Math.PI * 2);
      c.fill();
    });

    // beacon
    var by = body === 'sedan' ? groundY - h * 1.24
           : (body === 'van' ? groundY - h * 1.50 : groundY - h * 1.62);
    if (beaconLit) {
      c.fillStyle = beaconLit;
      c.fillRect(x + len * 0.36, by - h * 0.14, len * 0.28, h * 0.14);
      c.globalAlpha = 0.28;
      c.beginPath();
      c.arc(x + len * 0.5, by - h * 0.07, len * 0.34, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    }
  }

  function building(c, kind, x, groundY, w, h, era, lit) {
    var wall = kind === 'firehall' ? '#3a2624'
             : kind === 'hospital' ? '#2a3038'
             : '#232a26';
    c.fillStyle = wall;
    c.fillRect(x, groundY - h, w, h);
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.fillRect(x, groundY - h, w, h * 0.06);

    if (kind === 'firehall') {
      // apparatus bays: the door is the drama, so it gets its own beat
      var bw = w * 0.34;
      for (var i = 0; i < 2; i++) {
        var bx = x + w * 0.08 + i * (bw + w * 0.10);
        c.fillStyle = '#12100f';
        c.fillRect(bx, groundY - h * 0.72, bw, h * 0.72);
        c.fillStyle = lit ? 'rgba(242,178,28,0.30)' : 'rgba(242,178,28,0.06)';
        c.fillRect(bx, groundY - h * 0.72, bw, h * 0.72);
      }
    } else if (kind === 'hospital') {
      // windows; a couple stay lit at night because someone is always up
      var cols = 6, rows = 4;
      for (var r = 0; r < rows; r++) {
        for (var q = 0; q < cols; q++) {
          var on = ((r * 7 + q * 3) % 5) < 2 || lit;
          c.fillStyle = on ? 'rgba(242,224,160,0.55)' : 'rgba(120,140,160,0.10)';
          c.fillRect(x + w * (0.08 + q * 0.145), groundY - h * (0.86 - r * 0.17),
                     w * 0.09, h * 0.10);
        }
      }
      // the canopy over the ambulance bay
      c.fillStyle = '#1d232a';
      c.fillRect(x + w * 0.62, groundY - h * 0.34, w * 0.52, h * 0.05);
    }
  }

  function skyline(c, W, H, groundY, era, night) {
    // ridge line: the mountain is always there, even in a cutscene
    c.fillStyle = night ? '#0d1420' : '#26333f';
    c.beginPath();
    c.moveTo(0, groundY);
    var peaks = 7;
    for (var i = 0; i <= peaks; i++) {
      var px = (W / peaks) * i;
      var py = groundY - H * (0.16 + 0.20 * Math.abs(Math.sin(i * 2.3)));
      c.lineTo(px, py);
    }
    c.lineTo(W, groundY);
    c.closePath();
    c.fill();
  }

  Cutscene.prototype.draw = function (c, W, H, opts) {
    var b = this.beat();
    var era = this.era;
    var scale = Math.min(W / 960, H / 600);
    var groundY = H * 0.78;
    var night = this.opts.night !== false;

    // --- backdrop ----------------------------------------------------------
    var g = c.createLinearGradient(0, 0, 0, groundY);
    if (night) { g.addColorStop(0, '#050a16'); g.addColorStop(1, '#16202e'); }
    else { g.addColorStop(0, '#7f9ec0'); g.addColorStop(1, '#c9c6b6'); }
    c.fillStyle = g;
    c.fillRect(0, 0, W, groundY);
    skyline(c, W, H, groundY, era, night);
    c.fillStyle = night ? '#0a0d12' : '#3a3d38';
    c.fillRect(0, groundY, W, H - groundY);

    // --- beacon pulse drives the whole palette ------------------------------
    var alarmOn = this.past('alarm') || this.past('arrive') || this.past('inbound');
    var pulse = alarmOn ? (Math.sin(this.t * 11) > 0 ? RED : BLUE) : null;
    if (alarmOn) {
      c.save();
      c.globalAlpha = 0.09 + 0.05 * Math.abs(Math.sin(this.t * 11));
      c.fillStyle = pulse;
      c.fillRect(0, 0, W, H);
      c.restore();
    }

    // --- set ---------------------------------------------------------------
    var kind = this.def.building;
    var bw = W * 0.40, bh = H * 0.40;
    var bx = W * 0.03;
    if (kind === 'hospital' || kind === 'firehall') {
      building(c, kind, bx, groundY, bw, bh, era, alarmOn);
    } else if (kind === 'meadow') {
      // treeline instead of a building
      c.fillStyle = night ? '#0e1a16' : '#1e3226';
      for (var t2 = 0; t2 < 14; t2++) {
        var tx = W * 0.02 + t2 * W * 0.035;
        var th = H * (0.14 + 0.06 * Math.abs(Math.sin(t2 * 1.7)));
        c.beginPath();
        c.moveTo(tx, groundY);
        c.lineTo(tx + W * 0.014, groundY - th);
        c.lineTo(tx + W * 0.028, groundY);
        c.closePath(); c.fill();
      }
    } else if (kind === 'wreck') {
      // the other vehicle — car rolled, or hazmat tanker involved (~1%)
      if (this.cast.hazmat && this.cast.cargo) {
        hazmatTruckSilhouette(c, W * 0.17, groundY, W, H, this.cast.cargo);
      } else {
        c.save();
        c.translate(W * 0.16, groundY - H * 0.03);
        c.rotate(-0.42);
        c.fillStyle = '#3b3f44';
        c.fillRect(-W * 0.07, -H * 0.06, W * 0.14, H * 0.055);
        c.fillRect(-W * 0.04, -H * 0.10, W * 0.08, H * 0.04);
        c.restore();
      }
      c.fillStyle = 'rgba(200,200,200,0.10)';
      for (var s2 = 0; s2 < 22; s2++) {
        c.fillRect(W * (0.10 + Math.sin(s2 * 3.1) * 0.06),
                   groundY - H * 0.02 * Math.abs(Math.cos(s2)), 3, 3);
      }

      /* ---- EVERYONE ELSE WHO IS ALREADY HERE --------------------------
       * See the note above worker(). The cast is rolled once per scene from
       * this.castRoll so it cannot flicker frame to frame, and it is only
       * SOMETIMES a full house. */
      var R = this.cast;
      var GY = groundY;

      /* flares already burning on the shoulder, laid before we arrived */
      for (var fi = 0; fi < R.flares; fi++) {
        flareOnRoad(c, W * (0.22 + fi * 0.055), GY - H * 0.006,
                    this.t, fi * 1.7);
      }

      /* THE FLAGGER, out in the roadway turning traffic past the scene. Stood
       * well clear of the wreck and on the traffic side, because that is where
       * they stand and standing anywhere else would read as wrong to anyone
       * who has driven past one. */
      if (R.flagger) {
        worker(c, W * 0.355, GY, H * 0.135, this.t, 'wave',
               night ? '#0c1016' : '#22262c', R.copper ? '#d8e83a' : '#e8f04a');
      }

      /* THE FLARE CREW, walking the shoulder laying more of them out. The
       * newest flare lights as the figure straightens up from placing it. */
      if (R.flareCrew) {
        var fx = W * (0.20 + 0.10 * (0.5 + 0.5 * Math.sin(this.t * 0.55)));
        worker(c, fx, GY, H * 0.128, this.t, 'flare',
               night ? '#0c1016' : '#22262c', '#e8f04a');
        flareOnRoad(c, fx + W * 0.035, GY - H * 0.006, this.t, 9);
      }

      /* somebody on the radio by the wreck -- the quietest and most constant
       * figure on any scene */
      if (R.radio) {
        worker(c, W * 0.115, GY, H * 0.125, this.t, 'radio',
               night ? '#0c1016' : '#22262c', null);
      }
    }

    // --- the rig ------------------------------------------------------------
    var rig = (era.rigs && era.rigs[this.opts.rigIndex | 0]) || era.rig;
    var rigLen = W * 0.24;
    var rigX = W * 0.52;

    // roll-out slides it off frame; arrival slides it in
    var rollU = 0;
    if (b.id === 'roll') rollU = ease(b.u);
    else if (this.past('roll')) rollU = 1;
    var arriveU = (b.id === 'arrive') ? ease(b.u) : (this.past('arrive') ? 1 : 0);
    if (this.kind.indexOf('handoff') === 0 || this.kind === 'load_scene') {
      rigX = lerp(W * 1.05, W * 0.50, arriveU);
    }
    rigX += rollU * W * 0.75;

    var paint = '#' + ('000000' + rig.paint.toString(16)).slice(-6);
    var trimC = '#' + ('000000' + rig.trim.toString(16)).slice(-6);
    rigSilhouette(c, rigX, groundY, rigLen, rig.body, paint, trimC,
                  alarmOn ? pulse : null);

    // rear doors, open on the door beat
    var doorU = (b.id === 'doors') ? ease(b.u) : (this.past('doors') ? 1 : 0);
    if (doorU > 0 && rig.body !== 'sedan') {
      c.save();
      c.strokeStyle = paint;
      c.lineWidth = Math.max(3, rigLen * 0.03);
      var dh = rigLen * 0.30;
      c.beginPath();
      c.moveTo(rigX, groundY - dh * 1.5);
      c.lineTo(rigX - Math.sin(doorU * 1.3) * dh, groundY - dh * 1.5 - Math.cos(doorU * 1.3) * dh * 0.2);
      c.stroke();
      c.restore();
    }

    // --- the crew -----------------------------------------------------------
    var figH = H * 0.115;
    c.fillStyle = '#0b0f14';
    c.strokeStyle = '#0b0f14';

    var runU = (b.id === 'run') ? b.u : (this.past('run') ? 1 : 0);
    var carryU = (b.id === 'carry') ? b.u : (this.past('carry') ? 1 : 0);

    if (this.kind.indexOf('scramble') === 0) {
      // two crew: up from the desk, then a flat sprint to the rig
      var startX = bx + bw * 0.55;
      var endX = rigX - rigLen * 0.10;
      for (var i = 0; i < 2; i++) {
        var lag = i * 0.14;
        var u = clamp((runU - lag) / (1 - lag || 1), 0, 1);
        var boarded = this.past('board') && u >= 1;
        if (boarded) continue;         // they are inside now
        var fx = lerp(startX + i * figH * 0.9, endX - i * figH * 1.1, ease(u));
        var running = runU > 0 && u < 1;
        figure(null, c, fx, groundY, figH, this.t * 15 + i * 2.1, running, false);
      }
      if (b.id === 'quiet') {
        c.fillStyle = DIM;
        c.font = 'bold ' + (11 * scale) + 'px "Press Start 2P", monospace';
        c.textAlign = 'center';
        c.fillText('...', W * 0.22, groundY - bh * 0.9);
      }
    } else if (this.kind === 'load_scene' || this.kind.indexOf('handoff') === 0) {
      // two crew carrying the cot between them
      var fromX = (this.kind === 'load_scene') ? W * 0.20 : rigX - rigLen * 0.05;
      var toX = (this.kind === 'load_scene') ? rigX - rigLen * 0.02 : W * 0.22;
      if (carryU > 0) {
        var cx1 = lerp(fromX, toX, ease(carryU));
        var cx2 = cx1 + figH * 1.5;
        figure(null, c, cx1, groundY, figH, this.t * 11, carryU < 1, true);
        figure(null, c, cx2, groundY, figH, this.t * 11 + Math.PI, carryU < 1, true);
        cot(c, cx1, cx2, groundY - figH * 0.62, '#c9c4b4');
      }
    }

    // --- the helicopter -----------------------------------------------------
    if (this.kind === 'handoff_air') {
      var inU = (b.id === 'inbound') ? ease(b.u) : (this.past('inbound') ? 1 : 0);
      var liftU = (b.id === 'lift') ? ease(b.u) : 0;
      if (inU > 0) {
        var hx = lerp(-W * 0.2, W * 0.20, inU);
        var hy = lerp(H * 0.12, groundY - H * 0.09, inU) - liftU * H * 0.5;
        c.save();
        c.translate(hx, hy);
        c.fillStyle = '#1c242c';
        c.fillRect(-W * 0.05, -H * 0.03, W * 0.10, H * 0.045);
        c.fillRect(W * 0.04, -H * 0.018, W * 0.07, H * 0.012);
        // rotor: a blurred bar, because a spinning rotor is a bar
        c.fillStyle = 'rgba(200,210,220,0.35)';
        var span = W * 0.16 * (0.7 + 0.3 * Math.abs(Math.sin(this.t * 40)));
        c.fillRect(-span, -H * 0.038, span * 2, H * 0.006);
        c.restore();
      }
    }

    // --- chrome -------------------------------------------------------------
    var n = 26 * scale;
    for (var q2 = 0; q2 * n < W; q2++) {
      c.fillStyle = (q2 % 2) ? '#e8e8e8' : '#1a1a1a';
      c.fillRect(q2 * n, 0, n, n * 0.55);
      c.fillRect(q2 * n, H - n * 0.55, n, n * 0.55);
    }

    c.textAlign = 'center';
    c.font = 'bold ' + (26 * scale) + 'px "Press Start 2P", monospace';
    c.fillStyle = 'rgba(0,0,0,0.7)';
    c.fillText(this.def.title, W / 2 + 2, H * 0.17 + 2);
    c.fillStyle = alarmOn && Math.sin(this.t * 11) > 0 ? AMBER : WHITE;
    c.fillText(this.def.title, W / 2, H * 0.17);

    c.font = 'bold ' + (10 * scale) + 'px "Press Start 2P", monospace';
    c.fillStyle = CYAN;
    c.fillText(this.def.sub, W / 2, H * 0.17 + 26 * scale);

    if (this.opts.brief) {
      c.fillStyle = WHITE;
      c.font = 'bold ' + (11 * scale) + 'px "Press Start 2P", monospace';
      c.fillText(this.opts.brief, W / 2, H * 0.90);
    }

    if (this.t > 0.7) {
      c.fillStyle = DIM;
      c.font = 'bold ' + (9 * scale) + 'px "Press Start 2P", monospace';
      c.fillText('SPACE  SKIP', W / 2, H - 22 * scale);
    }

    /* ---- THE RARE ONE, OVER THE TOP OF EVERYTHING ----------------------
     * Drawn last because a fireball is in front of the scene, the titles and
     * the skip prompt alike. Regular car: ~1/12. Hazmat: ~1% with tanker. */
    if (this.def.building === 'wreck' && this.cast.blast) {
      var bu = (this.t - this.cast.blastAt) / 1.8;
      if (bu >= 0 && bu <= 1) {
        if (!this._blown) {
          this._blown = true;
          /* THE ONE SOUND THAT PLAYS OVER THE TITLE SCREEN.
           *
           * Every other sound checks G.attract and stays quiet, which is right
           * -- a title screen that makes noise at you is a title screen you
           * mute. This one is deliberately exempt, because it fires on about
           * one scene in twelve and being startled by it is the entire point.
           * The crowd lands a beat AFTER the flash: the bang, then the flinch,
           * then the noise people make. */
          if (global.AidSfx && global.AidSfx.ready) {
            var sfxKind = 'fuel';
            var vis0 = null;
            if (this.cast.hazmat && this.cast.spill &&
                global.AidFlares && global.AidFlares.SPILL_VIS) {
              vis0 = global.AidFlares.SPILL_VIS[this.cast.spill];
              if (vis0 && vis0.sfx) sfxKind = vis0.sfx;
            }
            if (sfxKind === 'hiss' && global.AidSfx.miasmaHiss) {
              global.AidSfx.miasmaHiss(0.7, 0.85);
            } else if (global.AidSfx.explosion) {
              global.AidSfx.explosion(0.85, 0.7, sfxKind);
            }
            var later = global.AidSfx;
            setTimeout(function () { later.whoa(); }, 620);
          }
        }
        /* the whole frame kicks -- a shake sells a blast better than the
         * fireball does, and it costs one translate */
        var kick = (1 - bu) * (1 - bu) * 14 * Math.sin(this.t * 47);
        var vis = null;
        if (this.cast.hazmat && this.cast.spill &&
            global.AidFlares && global.AidFlares.SPILL_VIS) {
          vis = global.AidFlares.SPILL_VIS[this.cast.spill] || null;
        }
        c.save();
        c.translate(kick, kick * 0.6);
        fireball(c, W, H, W * 0.17, groundY - H * 0.05, bu, vis);
        c.restore();
      }
    }
  };

  function forMission(mission, era, opts) {
    var kind;
    if (mission.kind === 'RESPONSE') {
      kind = (mission.id === 'response_stjoe') ? 'scramble_stjoe' : 'scramble_glacier';
    } else if (mission.kind === 'AIR') {
      kind = 'load_scene';
    } else {
      kind = 'load_scene';
    }
    return new Cutscene(kind, era, opts);
  }

  function arrivalFor(mission, era, opts) {
    /* opts.kind is the ACTIVE LEG's kind (v6.70). A mixed chain can fly one
     * leg and finish on the road, so what the arrival shows must follow the
     * leg that actually ended the run, not the mission header. Absent —
     * every caller before v6.70 — this is mission.kind exactly as before. */
    var mk = (opts && opts.kind) || mission.kind;
    var kind = (mk === 'AIR') ? 'handoff_air'
             : (mk === 'RESPONSE') ? 'load_scene'
             : 'handoff_hospital';
    return new Cutscene(kind, era, opts);
  }

  global.AidCutscene = {
    Cutscene: Cutscene,
    SCENES: SCENES,
    forMission: forMission,
    arrivalFor: arrivalFor
  };
})(window);
