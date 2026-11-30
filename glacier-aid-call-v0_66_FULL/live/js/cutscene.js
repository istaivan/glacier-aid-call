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
      // the other vehicle, off the road and wrong-way-up
      c.save();
      c.translate(W * 0.16, groundY - H * 0.03);
      c.rotate(-0.42);
      c.fillStyle = '#3b3f44';
      c.fillRect(-W * 0.07, -H * 0.06, W * 0.14, H * 0.055);
      c.fillRect(-W * 0.04, -H * 0.10, W * 0.08, H * 0.04);
      c.restore();
      c.fillStyle = 'rgba(200,200,200,0.10)';
      for (var s2 = 0; s2 < 22; s2++) {
        c.fillRect(W * (0.10 + Math.sin(s2 * 3.1) * 0.06),
                   groundY - H * 0.02 * Math.abs(Math.cos(s2)), 3, 3);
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
    var kind = (mission.kind === 'AIR') ? 'handoff_air'
             : (mission.kind === 'RESPONSE') ? 'load_scene'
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
