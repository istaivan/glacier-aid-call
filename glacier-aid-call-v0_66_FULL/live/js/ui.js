/* ui.js — the Pole Position HUD, the attract screens, and the table of fifty.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * The HUD is Pole Position's, as closely as an original layout can be: the
 * score strip across the top with 1UP and HI-SCORE, the countdown clock in
 * the centre, the dual lap-time readout (current and best, both to
 * hundredths), the tachometer arc bottom-right with the big speed numeral
 * under it, and the gear indicator beside it. The one addition is the patient
 * monitor bottom-left, because that is this game's argument.
 *
 * Everything is drawn into a 2D canvas over the 3D view, in Press Start 2P,
 * which is vendored locally — no font CDN, per the ship rules.
 */
(function (global) {
  'use strict';

  var C = null, X = null, W = 0, H = 0, DPR = 1;
  var screens = {}, current = null;
  var hi = null;

  var AMBER = '#f2b21c', WHITE = '#ffffff', RED = '#e8331f',
      CYAN = '#4de0e0', GREEN = '#37d24a', DIM = '#7a7a72';

  function init(canvas) {
    C = canvas;
    X = C.getContext('2d');
    hi = global.AidScores;
    resize();
  }

  function resize() {
    if (!C) return;
    DPR = Math.min(global.devicePixelRatio || 1, 2);
    W = C.clientWidth; H = C.clientHeight;
    C.width = Math.floor(W * DPR);
    C.height = Math.floor(H * DPR);
    X.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function f(size) { return 'bold ' + size + 'px "Press Start 2P", monospace'; }

  function text(s, x, y, size, colour, align) {
    X.font = f(size);
    X.fillStyle = colour || WHITE;
    X.textAlign = align || 'left';
    X.textBaseline = 'alphabetic';
    X.fillText(s, x, y);
  }

  /* Arcade cabinets drew this with hardware sprites; a soft shadow under the
   * glyphs is the cheapest way to keep it legible over a bright snowfield. */
  function shadowText(s, x, y, size, colour, align) {
    X.font = f(size);
    X.textAlign = align || 'left';
    X.fillStyle = 'rgba(0,0,0,0.65)';
    X.fillText(s, x + 2, y + 2);
    X.fillStyle = colour || WHITE;
    X.fillText(s, x, y);
  }

  // ---- the HUD --------------------------------------------------------------
  function drawHUD(G) {
    var u = G.units === 'kmh';
    var sp = u ? G.speed * 3.6 : G.speed * 2.23694;
    var s = Math.round(sp);
    var scale = Math.min(W / 960, H / 600);
    var pad = 18 * scale;

    // top strip
    X.fillStyle = 'rgba(0,0,0,0.55)';
    X.fillRect(0, 0, W, 62 * scale);

    shadowText('1UP', pad, 24 * scale, 11 * scale, RED);
    shadowText(String(G.score).padStart(7, '0'), pad, 46 * scale, 15 * scale, WHITE);

    shadowText('HI-SCORE', W / 2, 24 * scale, 11 * scale, RED, 'center');
    var best = hi ? hi.best() : 0;
    shadowText(String(best).padStart(7, '0'), W / 2, 46 * scale, 15 * scale,
               WHITE, 'center');

    shadowText('TIME', W - pad, 24 * scale, 11 * scale, AMBER, 'right');
    shadowText(String(Math.ceil(G.time)).padStart(3, '0'), W - pad, 48 * scale,
               20 * scale, G.time < 10 ? RED : WHITE, 'right');

    // dual time readout — Pole Position's current-and-best pair, to hundredths
    var ty = 84 * scale;
    shadowText('TIME', W - pad, ty, 10 * scale, CYAN, 'right');
    shadowText(global.AidGame.fmtTime(G.elapsed * 1000), W - pad, ty + 18 * scale,
               13 * scale, WHITE, 'right');
    shadowText('BEST', W - pad, ty + 42 * scale, 10 * scale, CYAN, 'right');
    var bt = hi ? hi.bestTime(G.stage ? G.stage.id : '') : 0;
    shadowText(bt ? global.AidGame.fmtTime(bt) : "-'--\"--",
               W - pad, ty + 60 * scale, 13 * scale, DIM, 'right');

    // milepost + posted limit, top-left under the score
    var road = G.track ? G.track.sample(G.distance) : null;
    if (road) {
      shadowText('MP ' + road.mp.toFixed(1), pad, 84 * scale, 11 * scale, AMBER);
      shadowText('LIMIT ' + (G.limit || 0), pad, 102 * scale, 10 * scale, DIM);
    }

    // ---- tachometer + speed, bottom right ---------------------------------
    var cx = W - 108 * scale, cy = H - 92 * scale, r = 62 * scale;
    X.save();
    X.lineWidth = 9 * scale;
    X.strokeStyle = 'rgba(0,0,0,0.55)';
    X.beginPath(); X.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22); X.stroke();
    var rev = G.rev || 0;
    X.strokeStyle = rev > 0.92 ? RED : AMBER;
    X.beginPath();
    X.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 0.78 + Math.PI * 1.44 * rev);
    X.stroke();
    X.restore();

    shadowText(String(s), cx, cy + 10 * scale, 34 * scale, WHITE, 'center');
    shadowText(u ? 'km/h' : 'mph', cx, cy + 30 * scale, 11 * scale, AMBER, 'center');
    shadowText('GEAR ' + (G.gear + 1), cx, cy + 56 * scale, 11 * scale, CYAN, 'center');

    // ---- patient monitor, bottom left ---------------------------------------
    var bx = pad, by = H - 92 * scale, bw = 190 * scale, bh = 20 * scale;
    shadowText('PATIENT', bx, by - 8 * scale, 11 * scale, WHITE);
    X.fillStyle = 'rgba(0,0,0,0.6)';
    X.fillRect(bx, by, bw, bh);
    var p = Math.max(0, Math.min(1, G.patient));
    X.fillStyle = p > 0.6 ? GREEN : (p > 0.3 ? AMBER : RED);
    X.fillRect(bx + 2, by + 2, (bw - 4) * p, bh - 4);
    // the trace: strain drawn as a jagged line, the way a monitor would
    X.strokeStyle = p > 0.3 ? GREEN : RED;
    X.lineWidth = 2 * scale;
    X.beginPath();
    var amp = (6 + (G.strain || 0) * 22) * scale;
    for (var i = 0; i <= 40; i++) {
      var xx = bx + (bw / 40) * i;
      var t = (global.performance.now() * 0.004 + i * 0.5);
      var yy = by + bh + 22 * scale + Math.sin(t) * Math.sin(t * 3.1) * amp;
      if (i === 0) X.moveTo(xx, yy); else X.lineTo(xx, yy);
    }
    X.stroke();

    if (G.hits) {
      shadowText('CONTACT x' + G.hits, bx, H - 20 * scale, 10 * scale, RED);
    }

    // ---- centre message -----------------------------------------------------
    if (G.messageT > 0 && G.message) {
      var blink = (G.messageT * 6) % 2 < 1.35;
      if (blink) {
        shadowText(G.message, W / 2, H * 0.34, 22 * scale, AMBER, 'center');
      }
    }

    // fork prompt
    if (G.phase === global.AidGame.PHASE.PLAYING && G.forkPrompt && !G.forkTaken) {
      var fk = G.stage.fork;
      shadowText('< ' + fk.leftLabel, W * 0.28, H * 0.46, 14 * scale, CYAN, 'center');
      shadowText(fk.rightLabel + ' >', W * 0.72, H * 0.46, 14 * scale, CYAN, 'center');
    }
  }

  // ---- screens ---------------------------------------------------------------
  function panel(title, sub) {
    X.fillStyle = 'rgba(4,8,20,0.92)';
    X.fillRect(0, 0, W, H);
    checkerBand(0, 0, W, 26);
    checkerBand(0, H - 26, W, 26);
    var scale = Math.min(W / 960, H / 600);
    shadowText(title, W / 2, 92 * scale, 26 * scale, AMBER, 'center');
    if (sub) shadowText(sub, W / 2, 122 * scale, 11 * scale, CYAN, 'center');
    return scale;
  }

  /* The chequer band is the one Pole Position visual everyone remembers, and
   * a chequerboard is not anybody's property — it is the flag. */
  function checkerBand(x, y, w, h) {
    var n = Math.ceil(w / h);
    for (var i = 0; i < n; i++) {
      X.fillStyle = (i % 2) ? '#e8e8e8' : '#1a1a1a';
      X.fillRect(x + i * h, y, h, h);
    }
  }

  function drawSplash(t) {
    var scale = panel('AID CALL', 'MOUNT BAKER HIGHWAY  ·  SR-542');
    shadowText('MICRO JAM 062  ·  SPEED', W / 2, 176 * scale, 12 * scale, WHITE, 'center');
    shadowText('PREPARE TO RESPOND', W / 2, H * 0.52,
               20 * scale, (t * 2 % 2 < 1.2) ? RED : AMBER, 'center');
    shadowText('PRESS  SPACE  TO START', W / 2, H * 0.68, 13 * scale, WHITE, 'center');
    shadowText('H  HOW TO PLAY        S  SCORES', W / 2, H * 0.76,
               10 * scale, DIM, 'center');
    shadowText('© 2026 DOUGLAS P. STOOTHOFF', W / 2, H - 46 * scale,
               9 * scale, DIM, 'center');
    shadowText('ORIGINAL CODE, ART & MUSIC  ·  THREE.JS (MIT)', W / 2, H - 32 * scale,
               8 * scale, DIM, 'center');
  }

  var HOWTO_PAGES = [
    { t: 'THE RUN', l: [
      'A CALL COMES IN ABOVE GLACIER.',
      'ICE STARTS AROUND MILEPOST 44.',
      'THE SKI AREA AT 55 IS THE FAR END.',
      '',
      'YOU LOAD THE PATIENT AT THE SCENE',
      'AND DRIVE DOWN SR-542 TO THE',
      'HOSPITAL BEFORE THE CLOCK RUNS OUT.',
      '',
      'CHECKPOINTS ADD TIME.'
    ] },
    { t: 'CONTROLS', l: [
      'UP / W ......... THROTTLE',
      'DOWN / S ....... BRAKE',
      'LEFT RIGHT ..... STEER',
      'P .............. PAUSE',
      'SHIFT .......... BRAKE (ALT)',
      '',
      'TOUCH: RIGHT PAD GAS, LEFT PAD',
      'BRAKE, ANYWHERE ABOVE TO STEER.',
      '',
      'GEARS SHIFT THEMSELVES.'
    ] },
    { t: 'THE PATIENT', l: [
      'THIS IS THE WHOLE GAME.',
      '',
      'SPEED IS FREE. VIOLENCE IS NOT.',
      '',
      'HARD CORNERING, LATE BRAKING,',
      'DROPPING A WHEEL ON THE GRAVEL,',
      'LANDING OFF A CREST AND HITTING',
      'ANYTHING ALL COST CONDITION.',
      '',
      'UNDER ABOUT 0.35 G NOTHING',
      'ACCUMULATES -- SO A CLEAN FAST',
      'LINE BEATS A SLOW ONE.',
      '',
      'ARRIVING WITH A STABLE PATIENT',
      'NEARLY DOUBLES YOUR SCORE.'
    ] },
    { t: 'THE ROAD IS REAL', l: [
      'THE CENTRELINE IS OPENSTREETMAP.',
      'THE TERRAIN IS USGS 3DEP LIDAR.',
      'THE POSTED LIMITS ARE WSDOT.',
      '',
      'ARTIST POINT TO BELLINGHAM IS',
      '92.9 KM AND DROPS 1502 METRES.',
      'THE TIGHTEST BEND IS 27 M RADIUS.',
      '',
      'PICK A DECADE AND THE POLES, THE',
      'SIGNS, THE PAINT ON THE ROAD AND',
      'THE RIG ALL CHANGE WITH IT.'
    ] },
    { t: 'FORKS', l: [
      'AT DEMING THE ROAD SPLITS.',
      '',
      'LEFT  ... SR-9 SOUTH TO',
      '          UNITED GENERAL',
      'RIGHT ... SR-542 WEST TO',
      '          ST JOSEPH',
      '',
      'TAP LEFT OR RIGHT WHEN PROMPTED.',
      'THE RIG TAKES THE RAMP FOR YOU.'
    ] }
  ];

  function drawHowTo(page) {
    var scale = panel('HOW TO PLAY',
                      'PAGE ' + (page + 1) + ' OF ' + HOWTO_PAGES.length);
    var P = HOWTO_PAGES[page % HOWTO_PAGES.length];
    shadowText(P.t, W / 2, 172 * scale, 16 * scale, WHITE, 'center');
    var y = 210 * scale;
    for (var i = 0; i < P.l.length; i++) {
      shadowText(P.l[i], W * 0.18, y, 10 * scale, P.l[i] ? CYAN : DIM);
      y += 20 * scale;
    }
    shadowText('LEFT / RIGHT  PAGE      SPACE  BACK', W / 2, H - 52 * scale,
               10 * scale, DIM, 'center');
  }

  function drawScores(page) {
    var scale = panel('BEST TIMES', 'FIFTY PLACES  ·  M\'SS"HH');
    var rows = hi ? hi.table() : [];
    var perCol = 25, y0 = 168 * scale, dy = 15 * scale;
    for (var i = 0; i < 50; i++) {
      var col = i < perCol ? 0 : 1;
      var row = i % perCol;
      var x = col ? W * 0.53 : W * 0.08;
      var r = rows[i];
      var c = i < 3 ? AMBER : (r ? WHITE : DIM);
      var rank = String(i + 1).padStart(2, ' ');
      var name = r ? r.name : '---';
      var sc = r ? String(r.score).padStart(7, '0') : '0000000';
      var tm = r ? global.AidGame.fmtTime(r.ms) : "-'--\"--";
      var era = r ? r.era : '----';
      shadowText(rank + ' ' + name + ' ' + sc + ' ' + tm + ' ' + era,
                 x, y0 + row * dy, 9 * scale, c);
    }
    shadowText('SPACE  BACK', W / 2, H - 40 * scale, 10 * scale, DIM, 'center');
  }

  function drawSelect(sel) {
    var scale = panel('SELECT', 'DECADE  ·  RIG  ·  SEASON');
    var eras = global.AidEra.list;
    var e = eras[sel.era];

    // decade row
    var y = 168 * scale;
    shadowText('DECADE', W * 0.08, y, 11 * scale, AMBER);
    for (var i = 0; i < eras.length; i++) {
      var on = i === sel.era;
      shadowText(eras[i].label, W * 0.08 + 92 * scale + i * 74 * scale, y,
                 11 * scale, on ? WHITE : DIM);
      if (on) {
        X.fillStyle = AMBER;
        X.fillRect(W * 0.08 + 92 * scale + i * 74 * scale, y + 6 * scale,
                   58 * scale, 2 * scale);
      }
    }
    shadowText(e.blurb, W * 0.08, y + 26 * scale, 9 * scale, CYAN);

    // rig row + spec card
    var ry = y + 62 * scale;
    shadowText('RIG', W * 0.08, ry, 11 * scale, AMBER);
    for (var r2 = 0; r2 < e.rigs.length; r2++) {
      var onR = r2 === sel.rig;
      shadowText(String(r2 + 1), W * 0.08 + 92 * scale + r2 * 30 * scale, ry,
                 11 * scale, onR ? WHITE : DIM);
    }
    var rig = e.rigs[sel.rig];
    var cy = ry + 30 * scale;
    shadowText(rig.name, W * 0.08, cy, 15 * scale, WHITE);
    shadowText(rig.sub, W * 0.08, cy + 20 * scale, 9 * scale, CYAN);

    var specs = [
      ['OUTPUT', rig.hp + ' BHP'],
      ['TORQUE', rig.torque + ' LB-FT'],
      ['0-60', rig.zeroSixty.toFixed(1) + ' SEC'],
      ['CURB', rig.curb + ' KG'],
      ['GEARBOX', rig.box]
    ];
    var sy = cy + 48 * scale;
    for (var s = 0; s < specs.length; s++) {
      shadowText(specs[s][0], W * 0.08, sy + s * 18 * scale, 9 * scale, DIM);
      shadowText(specs[s][1], W * 0.24, sy + s * 18 * scale, 9 * scale, WHITE);
    }
    shadowText('FIGURES ARE NOTIONAL', W * 0.08, sy + 5 * 18 * scale + 14 * scale,
               8 * scale, DIM);

    // season
    var my = sy + 5 * 18 * scale + 40 * scale;
    shadowText('SEASON', W * 0.08, my, 11 * scale, AMBER);
    shadowText(global.AidGame.seasonName(sel.month), W * 0.24, my, 11 * scale, WHITE);
    var call = global.AidGame.rollCall(sel.seed, sel.month);
    shadowText('CALL  MP ' + call.mp.toFixed(1) + '   ' + call.kind,
               W * 0.08, my + 20 * scale, 9 * scale, CYAN);
    shadowText(call.severity + (call.snow ? '   SNOW / ICE' : '   ROAD BARE'),
               W * 0.08, my + 36 * scale, 9 * scale, call.snow ? RED : GREEN);

    shadowText('UNITS  ' + (sel.units === 'kmh' ? 'KM/H' : 'MPH') + '  (U)',
               W * 0.08, my + 58 * scale, 9 * scale, DIM);

    shadowText('UP/DOWN DECADE   LEFT/RIGHT RIG   M SEASON   U UNITS',
               W / 2, H - 58 * scale, 9 * scale, DIM, 'center');
    shadowText('SPACE  DISPATCH', W / 2, H - 38 * scale, 12 * scale, AMBER, 'center');
  }

  function drawDispatch(G, t) {
    var scale = panel('DISPATCH', G.era.label + '  ·  ' +
                      global.AidGame.seasonName(G.month));
    var call = G.call;
    var lines = [
      'WHATCOM COUNTY FIRE DISTRICT 14',
      'GLACIER FIRE & RESCUE',
      '',
      'AID CALL  ' + call.severity,
      'SR-542  MILEPOST ' + call.mp.toFixed(1),
      call.kind,
      '',
      call.snow ? 'ROADWAY: SNOW AND ICE' : 'ROADWAY: BARE AND WET',
      'SURFACE GRIP ' + (call.grip * 100).toFixed(0) + '%',
      '',
      'TRANSPORT TO ' + G.stage.dest
    ];
    var y = 190 * scale;
    for (var i = 0; i < lines.length; i++) {
      shadowText(lines[i], W * 0.2, y, 11 * scale,
                 i === 3 ? RED : (lines[i] ? WHITE : DIM));
      y += 22 * scale;
    }
    if (t * 2 % 2 < 1.3) {
      shadowText('PRESS SPACE TO ROLL', W / 2, H - 70 * scale, 14 * scale,
                 AMBER, 'center');
    }
  }

  function drawResult(G) {
    var won = G.phase === global.AidGame.PHASE.ARRIVED;
    var scale = panel(won ? 'ARRIVED' : (G.lostPatient ? 'PATIENT LOST' : 'TIME UP'),
                      G.stage.dest);
    var ranks = ['D', 'C', 'B', 'A', 'S'];
    var lines = [
      ['ELAPSED', global.AidGame.fmtTime(G.finalMs)],
      ['CHECKPOINTS', String(G.checkpointsHit)],
      ['PATIENT', (G.patient * 100).toFixed(0) + '%'],
      ['CONTACTS', String(G.hits)],
      ['SCORE', String(G.score)]
    ];
    var y = 200 * scale;
    for (var i = 0; i < lines.length; i++) {
      shadowText(lines[i][0], W * 0.28, y, 12 * scale, DIM);
      shadowText(lines[i][1], W * 0.62, y, 12 * scale, WHITE);
      y += 28 * scale;
    }
    shadowText('RANK  ' + ranks[G.rank], W / 2, y + 34 * scale, 26 * scale,
               G.rank >= 3 ? AMBER : WHITE, 'center');
    shadowText('SPACE  CONTINUE', W / 2, H - 46 * scale, 12 * scale, DIM, 'center');
  }

  function drawEntry(entry) {
    var scale = panel('RANKED  ' + (entry.place + 1), 'ENTER YOUR INITIALS');
    var chars = entry.name.split('');
    for (var i = 0; i < 3; i++) {
      var on = i === entry.pos;
      shadowText(chars[i] || 'A', W / 2 + (i - 1) * 60 * scale, H * 0.5,
                 40 * scale, on ? AMBER : WHITE, 'center');
      if (on) {
        X.fillStyle = AMBER;
        X.fillRect(W / 2 + (i - 1) * 60 * scale - 22 * scale, H * 0.5 + 14 * scale,
                   44 * scale, 3 * scale);
      }
    }
    shadowText('UP/DOWN LETTER   LEFT/RIGHT MOVE   SPACE OK',
               W / 2, H - 50 * scale, 10 * scale, DIM, 'center');
  }

  function clear() { X.clearRect(0, 0, W, H); }

  global.AidUI = {
    init: init, resize: resize, clear: clear,
    drawHUD: drawHUD, drawSplash: drawSplash, drawHowTo: drawHowTo,
    drawScores: drawScores, drawSelect: drawSelect, drawDispatch: drawDispatch,
    drawResult: drawResult, drawEntry: drawEntry,
    howToPages: HOWTO_PAGES.length,
    onPhase: function () {},
    get ctx() { return X; },
    get width() { return W; },
    get height() { return H; }
  };
})(window);
