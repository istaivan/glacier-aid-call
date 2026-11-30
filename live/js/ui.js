/* ui.js - the Pole Position HUD, the attract screens, and the table of fifty.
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
 * which is vendored locally - no font CDN, per the ship rules.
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

  /**
   * Tiny skull-and-crossbones — HAZMAT class-6 energy, not a "HORROR" label.
   * Used as an indirect mission-selector cue when the rolled call is a
   * flood/storm path-block module. Drawn in geometry so Press Start 2P is
   * not required to carry a unicode glyph.
   */
  function drawSkullMark(cx, cy, s, col) {
    if (!X || !(s > 0)) return;
    X.save();
    X.translate(cx, cy);
    X.strokeStyle = col;
    X.fillStyle = col;
    X.lineWidth = Math.max(1, s * 0.10);
    X.lineCap = 'round';
    X.lineJoin = 'round';
    /* crossed bones under the skull */
    function bone(ang) {
      X.save();
      X.rotate(ang);
      X.beginPath();
      X.moveTo(-s * 0.50, s * 0.20);
      X.lineTo(s * 0.50, s * 0.20);
      X.stroke();
      X.beginPath();
      X.arc(-s * 0.50, s * 0.20, s * 0.09, 0, Math.PI * 2);
      X.arc(s * 0.50, s * 0.20, s * 0.09, 0, Math.PI * 2);
      X.fill();
      X.restore();
    }
    bone(-0.58);
    bone(0.58);
    /* cranium + jaw block */
    X.beginPath();
    X.arc(0, -s * 0.10, s * 0.30, Math.PI * 0.12, Math.PI - Math.PI * 0.12, true);
    X.lineTo(-s * 0.20, s * 0.18);
    X.quadraticCurveTo(0, s * 0.26, s * 0.20, s * 0.18);
    X.closePath();
    X.fill();
    /* eye sockets cut from the panel wash, then glowing red pinpoints */
    X.fillStyle = 'rgba(4,8,20,0.92)';
    X.beginPath();
    X.arc(-s * 0.11, -s * 0.12, s * 0.085, 0, Math.PI * 2);
    X.arc(s * 0.11, -s * 0.12, s * 0.085, 0, Math.PI * 2);
    X.fill();
    /* nasal notch */
    X.beginPath();
    X.moveTo(0, -s * 0.02);
    X.lineTo(-s * 0.055, s * 0.08);
    X.lineTo(s * 0.055, s * 0.08);
    X.closePath();
    X.fill();
    /* glowing red eyeballs — soft halo + bright pin (all contexts).
     * Brightness breathes: dim → bright on a slow sine cycle (~1.6 s),
     * slight left/right phase so they don't blink in lockstep. */
    var tEye = (typeof performance !== 'undefined' && performance.now)
      ? performance.now() * 0.001 : 0;
    var breathHz = 0.62;                              /* ~1.6 s period */
    function glowingEye(ex, ey, phase) {
      var wave = 0.5 + 0.5 * Math.sin(tEye * Math.PI * 2 * breathHz + phase);
      /* dim floor so they never go dead; bright peak is a hot ember */
      var br = 0.28 + wave * 0.72;
      var glowR = Math.max(1.2, s * 0.11) * (0.85 + wave * 0.35);
      var pinR = Math.max(0.7, s * 0.045) * (0.75 + wave * 0.40);
      var grd = X.createRadialGradient(ex, ey, 0, ex, ey, glowR);
      grd.addColorStop(0, 'rgba(255, 100, 80, ' + (0.55 + br * 0.45).toFixed(3) + ')');
      grd.addColorStop(0.35, 'rgba(232, 40, 28, ' + (0.25 + br * 0.55).toFixed(3) + ')');
      grd.addColorStop(0.7, 'rgba(180, 10, 10, ' + (0.06 + br * 0.28).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(120, 0, 0, 0)');
      X.fillStyle = grd;
      X.beginPath();
      X.arc(ex, ey, glowR, 0, Math.PI * 2);
      X.fill();
      X.fillStyle = 'rgba(255, 58, 40, ' + (0.40 + br * 0.60).toFixed(3) + ')';
      X.beginPath();
      X.arc(ex, ey, pinR, 0, Math.PI * 2);
      X.fill();
      /* hot white core — brightest at peak of the breath */
      X.fillStyle = 'rgba(255, 235, 225, ' + (0.20 + br * 0.80).toFixed(3) + ')';
      X.beginPath();
      X.arc(ex - pinR * 0.15, ey - pinR * 0.15,
            Math.max(0.35, pinR * 0.45), 0, Math.PI * 2);
      X.fill();
    }
    glowingEye(-s * 0.11, -s * 0.12, 0);
    glowingEye(s * 0.11, -s * 0.12, 0.55);            /* slight lag on the right */
    /* teeth bar */
    X.strokeStyle = 'rgba(4,8,20,0.92)';
    X.lineWidth = Math.max(1, s * 0.055);
    X.beginPath();
    X.moveTo(-s * 0.13, s * 0.12);
    X.lineTo(s * 0.13, s * 0.12);
    X.moveTo(-s * 0.04, s * 0.08);
    X.lineTo(-s * 0.04, s * 0.16);
    X.moveTo(s * 0.04, s * 0.08);
    X.lineTo(s * 0.04, s * 0.16);
    X.stroke();
    X.restore();
  }

  /**
   * Copyright-style chroma for one character: red → blue → amber → red
   * (matches aid-chroma in style.css). phase offsets the crawl per glyph.
   * mode: 'bar' (default lightbar) | 'udmh' (rocket-fuel green cycle).
   */
  function copyrightCycleColour(tSec, phase, mode) {
    var u = ((tSec * 0.1923) + (phase || 0)) % 1;   /* ~5.2 s period */
    if (u < 0) u += 1;
    var stops = (mode === 'udmh')
      ? [ /* greenish hydrazine cloud: lime → yellow-green → toxic amber → lime */
          [0.00, 100, 220, 48],
          [0.28, 180, 240, 70],
          [0.55, 242, 210, 40],
          [0.78, 60, 160, 40],
          [1.00, 100, 220, 48]
        ]
      : [
          [0.00, 232, 51, 31],
          [0.33, 77, 110, 224],
          [0.66, 242, 178, 28],
          [1.00, 232, 51, 31]
        ];
    var a = stops[0], b = stops[1];
    for (var i = 0; i < stops.length - 1; i++) {
      if (u >= stops[i][0] && u <= stops[i + 1][0]) {
        a = stops[i]; b = stops[i + 1];
        break;
      }
    }
    var span = b[0] - a[0] || 1;
    var f = (u - a[0]) / span;
    var r = Math.round(a[1] + (b[1] - a[1]) * f);
    var g = Math.round(a[2] + (b[2] - a[2]) * f);
    var bl = Math.round(a[3] + (b[3] - a[3]) * f);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  /**
   * Press Start 2P text with per-glyph copyright colour cycle + soft shadow.
   * Used for horror "6X" / "8X" intensity badges and UDMH hazmat labels.
   * mode: 'bar' | 'udmh'
   */
  function shadowCycleText(s, x, y, size, align, mode) {
    if (!s) return;
    X.font = f(size);
    X.textBaseline = 'alphabetic';
    var tSec = (typeof performance !== 'undefined' && performance.now)
      ? performance.now() * 0.001 : 0;
    var total = 0;
    var i;
    for (i = 0; i < s.length; i++) total += X.measureText(s[i]).width;
    var pen = x;
    if (align === 'center') pen = x - total / 2;
    else if (align === 'right') pen = x - total;
    X.textAlign = 'left';
    for (i = 0; i < s.length; i++) {
      var ch = s[i];
      var col = copyrightCycleColour(tSec, i * 0.095, mode);
      X.fillStyle = 'rgba(0,0,0,0.70)';
      X.fillText(ch, pen + 2, y + 2);
      X.fillStyle = col;
      X.fillText(ch, pen, y);
      pen += X.measureText(ch).width;
    }
  }

  /**
   * On-screen plate while the rig is inside a hazmat fireball / miasma.
   * Ordinary spills: amber border + toast + UN line.
   * UDMH: green chroma text + double cycling green border (special).
   */
  function drawHazmatLabel(G, scale) {
    var L = G.hazmatLabel;
    if (!L || !L.title) return;
    var special = !!L.special;
    var tSec = (typeof performance !== 'undefined' && performance.now)
      ? performance.now() * 0.001 : 0;
    var title = String(L.title).toUpperCase();
    var line2 = L.line2 ? String(L.line2).toUpperCase() : '';
    var titleSize = special ? 13 * scale : 11 * scale;
    var subSize = special ? 10 * scale : 8.5 * scale;
    X.font = f(titleSize);
    var tw = X.measureText(title).width;
    if (line2) {
      X.font = f(subSize);
      tw = Math.max(tw, X.measureText(line2).width);
    }
    var padX = 14 * scale, padY = 12 * scale;
    var boxW = tw + padX * 2;
    var boxH = (line2 ? 44 : 28) * scale;
    var bx = W / 2 - boxW / 2;
    var by = H * 0.22 - boxH / 2;
    /* panel wash */
    X.fillStyle = special
      ? 'rgba(8, 18, 6, 0.82)'
      : 'rgba(12, 8, 4, 0.78)';
    X.fillRect(bx, by, boxW, boxH);
    /* border — UDMH: double stroke, cycling green */
    if (special) {
      var b1 = copyrightCycleColour(tSec, 0, 'udmh');
      var b2 = copyrightCycleColour(tSec, 0.33, 'udmh');
      X.strokeStyle = b1;
      X.lineWidth = Math.max(2, 3 * scale);
      X.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);
      X.strokeStyle = b2;
      X.lineWidth = Math.max(1, 1.5 * scale);
      X.strokeRect(bx + 5 * scale, by + 5 * scale,
                   boxW - 10 * scale, boxH - 10 * scale);
      /* corner ticks */
      var tick = 8 * scale;
      X.strokeStyle = b1;
      X.lineWidth = Math.max(2, 2.5 * scale);
      X.beginPath();
      X.moveTo(bx, by + tick); X.lineTo(bx, by); X.lineTo(bx + tick, by);
      X.moveTo(bx + boxW - tick, by); X.lineTo(bx + boxW, by);
      X.lineTo(bx + boxW, by + tick);
      X.moveTo(bx + boxW, by + boxH - tick); X.lineTo(bx + boxW, by + boxH);
      X.lineTo(bx + boxW - tick, by + boxH);
      X.moveTo(bx + tick, by + boxH); X.lineTo(bx, by + boxH);
      X.lineTo(bx, by + boxH - tick);
      X.stroke();
    } else {
      var kindCol = L.kind === 'miasma' ? 'rgba(160, 200, 80, 0.95)'
                  : (L.kind === 'blast' || L.kind === 'shock')
                    ? 'rgba(232, 80, 40, 0.95)'
                    : 'rgba(242, 178, 28, 0.95)';
      X.strokeStyle = kindCol;
      X.lineWidth = Math.max(1.5, 2 * scale);
      X.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);
    }
    var ty = by + (line2 ? 18 : 19) * scale;
    if (special) {
      shadowCycleText(title, W / 2, ty, titleSize, 'center', 'udmh');
      if (line2) {
        shadowCycleText(line2, W / 2, ty + 16 * scale, subSize, 'center', 'udmh');
      }
    } else {
      shadowText(title, W / 2, ty, titleSize, AMBER, 'center');
      if (line2) {
        shadowText(line2, W / 2, ty + 15 * scale, subSize, WHITE, 'center');
      }
    }
  }

  /**
   * Skull + colour-cycling intensity mult ("6X") for live horror HUD.
   * cx/cy = skull centre. Mult draws to the right of the skull.
   */
  function drawHorrorBadge(cx, cy, skullS, mult, scale) {
    if (!(mult > 1)) {
      drawSkullMark(cx, cy, skullS, 'rgba(232, 51, 31, 0.88)');
      return;
    }
    drawSkullMark(cx, cy, skullS, 'rgba(232, 51, 31, 0.90)');
    var label = String(mult | 0) + 'X';
    var tx = cx + skullS * 0.95 + 4 * (scale || 1);
    shadowCycleText(label, tx, cy + skullS * 0.28, Math.max(9, skullS * 1.05));
  }

  // ---- the HUD --------------------------------------------------------------
  /* A brief confirmation of the view you just selected. Six views on one key
   * is a rotation the player has to be able to feel their way around, and a
   * silent camera cut is indistinguishable from a glitch — which is exactly
   * how the uphill camera bug read before it was diagnosed. Sits low and
   * centred so it never fights the Pole Position strip along the top. */
  function drawViewToast(G, scale) {
    if (!G.viewToast || G.viewToast <= 0 || !G.viewName) return;
    var a = Math.min(1, G.viewToast / 0.45);        // fade out over the last 0.45 s
    X.save();
    X.globalAlpha = a;
    shadowText(G.viewName, W / 2, H - 30 * scale, 13 * scale, WHITE, 'center');
    drawNav(G, scale);
    X.restore();
  }

  /* ==========================================================================
   * THE NAVIGATION SET — and when a rural ambulance actually got one
   * ==========================================================================
   *
   * Douglas: "in 2010's and 2020's does the ambulance have a GPS minimap? i
   * think it does!" -- and then exactly the right instinct: "because im a
   * civilian i dont really know how earlier than 2010's the earliest ambulance
   * would have one. appropriately add it back earlier then if you find the
   * truth."
   *
   * The truth is more interesting than a yes/no and it makes three era tells
   * instead of one. The dates are public record about the TECHNOLOGY; the
   * judgement about when a RURAL WHATCOM COUNTY district would have had it is
   * stated as a judgement rather than smuggled in as a fact.
   *
   *   GPS itself   the constellation was complete in 1995 -- but SELECTIVE
   *                AVAILABILITY deliberately degraded the civilian fix to
   *                about a hundred metres until it was switched off in MAY
   *                2000. A hundred-metre error is useless on a two-lane road:
   *                you cannot tell which side of the river you are on. That
   *                one date is why an early moving map was not worth fitting.
   *   MDT          mobile data terminals reached ambulances through the late
   *                1980s and 1990s. These are TEXT -- the call, the address,
   *                status buttons. No map at all, which is the thing people
   *                misremember.
   *   AVL          automatic vehicle location arrived in large urban EMS in
   *                the mid 1990s. A rural district is years behind a city
   *                system on anything needing a dispatch centre to talk to.
   *   MOVING MAP   ordinary in cars through the 2000s once SA was off.
   *
   * So, for THIS service -- a rural county ambulance, not a city system:
   *
   *   before 1996  NOTHING. A map book and local knowledge, which on this
   *                road is genuinely better than either.
   *   1996 - 2004  an MDT: text, the call, a coarse bearing. No map.
   *   2005 - 2012  a laptop CAD with a crude moving map. See below -- its
   *                limitations are the point of it.
   *   2013 on      an integrated moving map with the route drawn.
   *
   * Douglas was right that the modern rigs have one, and right to doubt the
   * earlier ones: they had something, just not a map.
   */
  var NAV_NONE = 0, NAV_STRIP = 1, NAV_MDT = 2, NAV_COARSE = 3, NAV_MAP = 4;

  /* Douglas: "devise a tasteful way for the MDT's equivalence to be in the hud
   * from the 80's onward, but elegantly so it doesnt conflict."
   *
   * Right on the date -- the first mobile data terminals reached ambulances in
   * the mid 1980s -- and right about the risk, because this HUD is already
   * busy and a second box in the corner would fight it.
   *
   * So the 1980s tier is not a box. It is a SLIM STRIP: one line, low
   * contrast, tucked under the existing readouts, carrying exactly what one of
   * those first terminals carried -- the call type, where you are taking them,
   * and how far. It reads as part of the dash rather than as a panel bolted
   * over the game, and it grows into the full amber terminal in 1996 and into
   * a map in 2005. */
  function navTier(year) {
    if (year < 1984) return NAV_NONE;
    if (year < 1996) return NAV_STRIP;
    if (year < 2005) return NAV_MDT;
    if (year < 2013) return NAV_COARSE;
    return NAV_MAP;
  }

  /* THE 2000s UNIT IS DELIBERATELY BAD, and Douglas asked for exactly that:
   * "make the 2000's one appropriately primitive with its limitations."
   *
   * What one of these was actually like, and every item is drawn:
   *   - it REFRESHED IN STEPS. A one-hertz fix on a laptop meant the little
   *     arrow jumped rather than flowed, and at sixty miles an hour it jumped
   *     nearly thirty metres at a time. This is the single most characteristic
   *     thing about them and it is one modulo.
   *   - it LAGGED. What you saw was where you were a second ago, so it always
   *     showed you slightly before the turn you were already taking.
   *   - NO ROUTE LINE. It showed the road; working out which way to go was
   *     still the crew's job.
   *   - NO ETA.
   *   - IT LOST THE FIX. Under the canopy above Glacier and down in the
   *     canyon it simply stopped knowing, and said so.
   *   - monochrome green, because it was a cheap transflective panel.
   */
  /* ---- WHAT THE DISPATCHER SENDS -------------------------------------------
   *
   * Douglas: "if appropriate put data from the dispatcher? do i understand
   * then that it had crude text bulletins" -- yes, and that is very nearly the
   * whole of what an early MDT was. It was a screen for RECEIVING TEXT from
   * dispatch and a row of buttons for sending a status back. No map, no
   * routing, no voice: a teleprinter with a keyboard.
   *
   * And then: "put the successor MDT's thru the 2020's whatever status text
   * things" -- which is right too, because the text never went away. The
   * modern rig has a moving map AND the same status traffic beside it; the map
   * was added to the terminal rather than replacing it.
   *
   * THE STATUS CODES ARE THE REAL ONES and they are the same everywhere in US
   * EMS, because they are how a unit tells dispatch where it is in the call
   * without saying a word on the radio:
   *
   *   ENROUTE      rolling to the scene
   *   ON SCENE     arrived
   *   TRANSPORTING patient aboard, moving to hospital
   *   AT FACILITY  arrived at the receiving hospital
   *
   * The BULLETINS are the other half -- the short all-units traffic that
   * scrolls past whether or not it concerns you, which is exactly the texture
   * Douglas is describing. Era-gated in TONE as well as content: an 1980s
   * terminal is upper-case, abbreviated and telegraphic because it was
   * charged by the character over a slow radio link; a modern one is not.
   */
  /* ---- THE ACTUAL LANGUAGE -------------------------------------------------
   *
   * Douglas: "use their true language and argot/jargon for the EMS services in
   * WA/BC true to the times."
   *
   * Two services, and they do not talk the same way -- which is itself worth
   * having, because a run that crosses the line changes vocabulary halfway.
   *
   * WASHINGTON, and the pivot is real: US public safety ran TEN-CODES for
   * decades, and NIMS pushed agencies to PLAIN LANGUAGE from about 2005-2006
   * because the codes were not common between agencies at a mutual-aid scene.
   * So an 1980s terminal says 10-8 and a modern one says IN SERVICE, and that
   * is a genuine date rather than a stylistic choice.
   *
   *   10-8  in service      10-7  out of service    10-97  arrived
   *   10-23 standing by     10-4  acknowledged
   *   CODE 3               lights and siren; CODE 1 is routine
   *   BLS / ALS            basic and advanced life support
   *   TONED OUT            dispatch alerting a volunteer district
   *   MPDS determinant     the dispatch card, e.g. 26-A-1 or 10-D-4 --
   *                        Medical Priority Dispatch, in use from the 1980s
   *                        and on the screen from the 1990s
   *
   * The fire districts named are real Whatcom County numbers -- District 14 is
   * the Kendall and Maple Falls end of this road -- and Whatcom Medic One is
   * the county paramedic service. Public facts about public agencies, and no
   * individual is named.
   *
   * BRITISH COLUMBIA is a single provincial service rather than a patchwork of
   * districts, and its argot reflects that: BC Ambulance Service until it
   * became BC Emergency Health Services in 2013, cars lettered by capability
   * -- ALPHA for basic transfer, CHARLIE for advanced -- and dispatch out of a
   * provincial centre rather than a county one.
   */
  var STATUS_WA_OLD = ['10-8 ENRT', '10-97 ON SCENE', '10-8 TRANSPORTING',
                       '10-97 AT FACILITY'];
  var STATUS_WA_NEW = ['ENROUTE', 'ON SCENE', 'TRANSPORTING', 'AT FACILITY'];
  var STATUS_BC_OLD = ['ENRT', 'AT SCENE', 'TRANSPORTING', 'AT HOSPITAL'];
  var STATUS_BC_NEW = ['ENROUTE', 'AT SCENE', 'TRANSPORTING', 'AT HOSPITAL'];

  var MDT_STATUS = STATUS_WA_NEW;      // kept for anything reading the old name

  /* Ten-code era: terse, abbreviated and UPPER CASE, because it was charged by
   * the character over a slow radio link. */
  /* ---- THE FULL RANGE OF WHAT A CAD PUSHES AT YOU --------------------------
   *
   * Douglas: "in a stale inventory of 'the full range of events that an MDT
   * would tell you about' add the classes of events FROM that inventory, that
   * i forgot to ask for, if they would be stuff i would visually see on the
   * road, without any omissions."
   *
   * So this is the enumeration, filtered by his test: would a driver on this
   * road SEE it. A bed-status message or a payroll notice would not, and is
   * left out; everything below leaves a mark on the carriageway.
   *
   * TWENTY-FOUR CLASSES, and several are specific to this corridor in a way a
   * generic list would miss -- avalanche control above the ski area, chain-up
   * enforcement, pilot cars on a logging road, and border wait times, which
   * matter enormously on a run to Canada.
   *
   *   COLLISION        MVC, debris field, flares, apparatus       [drawn]
   *   POLICE           pursuit, traffic stop on the shoulder      [drawn]
   *   AID CALL         another agency's scene, engine on it       [drawn]
   *   WILDLIFE         deer and elk on or beside the roadway      [drawn]
   *   VEHICLE FIRE     smoke column, engine, lane taken
   *   STRUCTURE FIRE   smoke column, hose across the road
   *   BRUSH FIRE       smoke, brush units, summer only
   *   WIRES DOWN       utility crew, cones, road closed
   *   TREE DOWN        DOT truck and a saw crew, winter storms
   *   ROCKSLIDE        the mountain end, and it closes the road
   *   AVALANCHE        control work above the ski area -- gates shut
   *   CHAIN UP         enforcement at the chain-up area, winter
   *   SNOW / PLOW      plough and sander working, winter
   *   FLOODING         water over the roadway on the valley floor
   *   CONSTRUCTION     flagger, one lane, PILOT CAR
   *   OVERSIZE LOAD    pilot cars fore and aft -- logging and modulars
   *   DISABLED VEH     hazards on, on the shoulder
   *   LIVESTOCK        cattle out of a field, dairy country
   *   PEDESTRIAN       on the roadway, or a cyclist
   *   SCHOOL BUS       stopped, reds flashing, traffic held
   *   RAIL             crossing activated, train working
   *   SIGNAL OUT       dark signal, treat as four-way stop
   *   HAZMAT           spill, road closed, foam down
   *   LZ ESTABLISHED   air ambulance landing on the road itself
   *   BORDER WAIT      the crossings, and it changes which one you pick
   *
   * MARKED [drawn] ARE VISUALLY REALISED TODAY. The rest are on the terminal
   * and not yet on the road, and that is stated rather than implied -- the
   * text is honest about being ahead of the geometry, which is the right way
   * round for a to-do list you can read while driving.
   */
  var BULLETIN_WA_OLD = [
    'ALL UNITS 10-23 RDWY ICE MP 44-52',
    'DIST 14 TONED OUT - AID RESP',
    'MEDIC ONE ENRT CODE 3',
    'ENG 61 10-97 SCENE - VEH FIRE',
    'WSP RPTS DEBRIS RDWY EB',
    'A-2 10-8 CLR ST JOE',
    'DET 10-4 CALL UPGRADED CODE 3',
    'MPDS 26-A-1 BLS RESP',
    'BURN BAN CO WIDE 10-4',
    'PUD WIRES DOWN - RDWY CLSD',
    'TREE DOWN MP 31 - DOT ENRT',
    'ROCK ON RDWY MP 47 CAUTION',
    'CHAINS REQD MP 46 AND ABOVE',
    'PLOW WORKING MP 40-52',
    'HIGH WATER NUGENTS - 10-23',
    'FLAGGER MP 24 ONE LANE',
    'OVERSIZE LOAD W/B PILOT CARS',
    'DISABLED VEH SHLDR MP 18',
    'CATTLE OUT VAN WYCK RD',
    'SCH BUS LOADING - HOLD',
    'RR XING ACTIVATED',
    'SIGNAL DARK SUNSET/ELLIS 4WAY',
    'HAZMAT SPILL - RDWY CLSD',
    'LZ ESTAB GLACIER MEADOW'
  ];
  var BULLETIN_WA_NEW = [
    'ALL UNITS: ROADWAY ICE REPORTED MP 44-52',
    'DISTRICT 14 RESPONDING - SEPARATE INCIDENT',
    'WHATCOM MEDIC ONE ENROUTE, EMERGENT',
    'MPDS 10-D-4 - ALS RESPONSE',
    'TRAUMA SYSTEM ENTRY - RECEIVING NOTIFIED',
    'AIR AMBULANCE GROUNDED - WEATHER',
    'WSP: DEBRIS IN ROADWAY, EASTBOUND',
    'BASE CONTACT REQUESTED ON ARRIVAL',
    'CAD: CALL UPGRADED - PRIORITY 1',
    'VEHICLE FIRE MP 29 - ONE LANE BLOCKED',
    'STRUCTURE FIRE DEMING - HOSE ACROSS ROADWAY',
    'BRUSH FIRE MP 22 - BRUSH UNITS WORKING',
    'POWER LINES DOWN - ROADWAY CLOSED',
    'TREE DOWN MP 31 - WSDOT ENROUTE',
    'ROCKSLIDE MP 47 - EXPECT DELAY',
    'AVALANCHE CONTROL - GATES CLOSED ABOVE MP 46',
    'CHAINS REQUIRED MP 46 AND ABOVE',
    'PLOW AND SANDER WORKING MP 40-52',
    'HIGH WATER OVER ROADWAY - NUGENTS CORNER',
    'FLAGGER OPERATION MP 24 - PILOT CAR',
    'OVERSIZE LOAD WESTBOUND WITH PILOT CARS',
    'DISABLED VEHICLE ON SHOULDER MP 18',
    'LIVESTOCK IN ROADWAY - VAN WYCK ROAD',
    'PEDESTRIAN ON ROADWAY REPORTED',
    'SCHOOL BUS LOADING - TRAFFIC HELD',
    'RAIL CROSSING ACTIVATED - BURLINGTON',
    'SIGNAL OUT SUNSET AND ELLIS - FOUR-WAY STOP',
    'HAZMAT SPILL - ROADWAY CLOSED',
    'LANDING ZONE ESTABLISHED - GLACIER MEADOW'
  ];
  var BULLETIN_BC_OLD = [
    'BCAS DISP: ALL CARS RD COND POOR',
    'CHARLIE CAR ENRT CODE 3',
    'ALPHA 1 CLR VGH',
    'PTN TRANSFER PENDING',
    'MPDS 26-C-1 CHARLIE RESP',
    'RCMP ADVISES LANE CLOSURE',
    'MOTI CREW - TREE DOWN HWY 1',
    'BORDER WAIT PEACE ARCH 45 MIN',
    'FLAGGER OAK ST ONE LANE',
    'DISABLED VEH SHLDR MASSEY',
    'SIGNAL DARK 41ST AND OAK'
  ];
  var BULLETIN_BC_NEW = [
    'BCEHS DISPATCH: ROAD CONDITIONS POOR',
    'CHARLIE CAR ENROUTE, CODE 3',
    'ALPHA CAR CLEAR VGH',
    'PATIENT TRANSFER NETWORK - BED CONFIRMED',
    'MPDS 26-C-1 - ADVANCED CARE RESPONSE',
    'RCMP ADVISES LANE CLOSURE, OAK ST',
    'MOTI CREW - TREE DOWN, HIGHWAY 1',
    'BORDER WAIT: PEACE ARCH 45 MIN, PACIFIC 20',
    'FLAGGER OPERATION - OAK STREET, ONE LANE',
    'DISABLED VEHICLE - MASSEY TUNNEL APPROACH',
    'SIGNAL OUT 41ST AND OAK - FOUR-WAY STOP',
    'MASSEY TUNNEL COUNTERFLOW IN EFFECT'
  ];

  /** Where the run is, in the words a terminal would use. */
  function inBC(G) {
    var id = (G.stage && G.stage.id) || '';
    return /vgh|abbotsford/.test(id);
  }

  /* Plain language arrives with NIMS, about 2005 in Washington. */
  function plainLanguage(G) {
    return ((G.era && G.era.year) || 2020) >= 2005;
  }

  function mdtStatus(G) {
    var bc = inBC(G), modern = plainLanguage(G);
    var set = bc ? (modern ? STATUS_BC_NEW : STATUS_BC_OLD)
                 : (modern ? STATUS_WA_NEW : STATUS_WA_OLD);
    if (G.phase === 'ARRIVED') return set[3];
    if (G.carrying) return set[2];
    if (G.mission && G.mission.kind === 'RESPONSE') return set[0];
    return set[2];
  }

  /* One bulletin at a time, changing every eight seconds or so. Deterministic
   * on the seed so a given run always gets the same traffic -- the same rule
   * the deer and the events follow. */
  function mdtBulletin(G) {
    var bc = inBC(G), modern = plainLanguage(G);
    var list = bc ? (modern ? BULLETIN_BC_NEW : BULLETIN_BC_OLD)
                  : (modern ? BULLETIN_WA_NEW : BULLETIN_WA_OLD);
    var i = Math.floor((G.elapsed || 0) / 8 + ((G.seed || 1) % 7));
    return list[Math.abs(i) % list.length];
  }

  var NAV_FIX_HZ = 1.0;

  function drawNav(G, scale) {
    var era = G.era || {};
    var tier = navTier(era.year || 2020);
    if (tier === NAV_NONE) return;
    var t = G.track;
    if (!t || !t.x) return;

    /* ---- THE 1980s STRIP -------------------------------------------------
     * One line, no frame, low contrast, along the bottom above the touch
     * area. It never overlaps the speed, the clock or the monitor, which is
     * what "elegantly so it doesn't conflict" has to mean on a HUD this
     * dense. */
    var horrorRun = !!(G.mission && G.mission.horror);

    if (tier === NAV_STRIP) {
      var sy = H - 52 * scale;
      /* the status first, because that is what the crew actually pressed,
       * then the destination, the distance, and the dispatcher traffic that
       * scrolls past whether or not it concerns you */
      var txt = mdtStatus(G) + '  ·  ' +
                String(G.careDest || (G.mission && G.mission.dest) || '') +
                '  ·  ' +
                (Math.abs((G.goal || 0) - G.distance) / 1609.344).toFixed(1) +
                ' MI  ·  ' + mdtBulletin(G);
      /* a single dim rule above it, which is all the framing it needs */
      X.fillStyle = 'rgba(210,150,40,0.22)';
      X.fillRect(18 * scale, sy - 11 * scale, W - 36 * scale,
                 Math.max(1, 1 * scale));
      shadowText(txt, 18 * scale, sy, 8.5 * scale, 'rgba(226,168,64,0.72)');
      /* horror condition + intensity mult on the strip */
      if (horrorRun) {
        drawHorrorBadge(W - 42 * scale, sy - 3 * scale, 9 * scale,
                        G.horrorMult || 2, scale);
      }
      return;
    }

    var w = 148 * scale, h = 148 * scale;
    var x0 = W - w - 18 * scale;
    var y0 = H - h - 84 * scale;
    var amber = (tier === NAV_MDT);
    var green = (tier === NAV_COARSE);

    X.fillStyle = amber ? 'rgba(18,14,4,0.86)'
                        : (green ? 'rgba(6,14,8,0.86)' : 'rgba(6,10,14,0.82)');
    X.fillRect(x0, y0, w, h);
    /* horror: faint red frame so the box itself reads as a condition flag */
    X.strokeStyle = horrorRun ? 'rgba(232,51,31,0.62)'
                  : (amber ? 'rgba(210,150,40,0.55)'
                          : (green ? 'rgba(90,190,110,0.45)'
                                   : 'rgba(120,160,190,0.40)'));
    X.lineWidth = Math.max(1, 1.5 * scale);
    X.strokeRect(x0, y0, w, h);

    var cx = x0 + w / 2, cy = y0 + h * 0.60;
    var dir = G.dir || 1;
    var ink = amber ? 'rgba(232,176,64,' : (green ? 'rgba(120,230,140,'
                                                 : 'rgba(150,210,255,');

    if (tier === NAV_MDT) {
      shadowText('MDT', x0 + 8 * scale, y0 + 16 * scale, 10 * scale, ink + '0.95)');
      if (horrorRun) {
        drawHorrorBadge(x0 + w - 36 * scale, y0 + 12 * scale, 9 * scale,
                        G.horrorMult || 2, scale);
      }
      /* the status the crew last pressed, in reverse video the way these
       * terminals highlighted the active one */
      X.fillStyle = ink + '0.20)';
      X.fillRect(x0 + 6 * scale, y0 + 24 * scale, w - 12 * scale, 13 * scale);
      shadowText(mdtStatus(G), x0 + 9 * scale, y0 + 34 * scale, 8 * scale,
                 ink + '0.98)');
      shadowText(((G.call && G.call.kind) || 'AID CALL').slice(0, 20),
                 x0 + 8 * scale, y0 + 48 * scale, 7.5 * scale, ink + '0.80)');
      shadowText(String(G.careDest || (G.mission && G.mission.dest) || '')
                   .slice(0, 20),
                 x0 + 8 * scale, y0 + 60 * scale, 7.5 * scale, ink + '0.80)');
      /* THE BULLETIN. Crude, abbreviated, upper case -- charged by the
       * character over a slow radio link, which is why they read like that. */
      var bl = mdtBulletin(G);
      shadowText(bl.slice(0, 22), x0 + 8 * scale, y0 + h - 24 * scale,
                 6.5 * scale, ink + '0.62)');
      if (bl.length > 22) {
        shadowText(bl.slice(22, 44), x0 + 8 * scale, y0 + h - 15 * scale,
                   6.5 * scale, ink + '0.62)');
      }
      shadowText((Math.abs((G.goal || 0) - G.distance) / 1609.344).toFixed(1) +
                 ' MI', x0 + 8 * scale, y0 + 76 * scale, 13 * scale, ink + '0.95)');
      X.save();
      X.translate(cx, y0 + h * 0.78);
      X.fillStyle = ink + '0.9)';
      X.beginPath();
      X.moveTo(0, -13 * scale); X.lineTo(8 * scale, 9 * scale);
      X.lineTo(0, 4 * scale); X.lineTo(-8 * scale, 9 * scale);
      X.closePath(); X.fill();
      X.restore();
      if ((era.year || 2020) < 2000) {
        /* SELECTIVE AVAILABILITY, and saying so is the point of the tier */
        shadowText('POSN +/- 100M', x0 + 8 * scale, y0 + h - 9 * scale,
                   7 * scale, ink + '0.75)');
      }
      return;
    }

    /* ---- THE MOVING MAP ------------------------------------------------- */

    /* THE STEPPED FIX. The coarse unit updates once a second and shows you
     * where you WERE, which is what made them so unnerving to follow. */
    var shownDist = G.distance;
    if (tier === NAV_COARSE) {
      var per = G.speed / NAV_FIX_HZ;
      shownDist = G.distance - dir * (((G.distance * dir) % Math.max(1, per)));
      shownDist -= dir * Math.min(28, G.speed * 0.9);      // the lag
    }

    /* AND IT LOSES THE FIX under the canopy and in the canyon. Deterministic
     * on the milepost so the same stretch always drops out. */
    var lost = false;
    if (tier === NAV_COARSE) {
      var mp = t.milepostAt(G.distance);
      lost = (Math.floor(mp * 1.7) % 11) === 0;
    }

    if (lost) {
      shadowText('ACQUIRING', cx, cy, 12 * scale, ink + '0.8)', 'center');
      shadowText('NO FIX', x0 + 8 * scale, y0 + 15 * scale, 9 * scale,
                 ink + '0.9)');
      if (horrorRun) {
        drawHorrorBadge(x0 + w - 36 * scale, y0 + 12 * scale, 9 * scale,
                        G.horrorMult || 2, scale);
      }
      return;
    }

    X.save();
    X.beginPath();
    X.rect(x0 + 2, y0 + 2, w - 4, h - 4);
    X.clip();

    var mpp = (tier === NAV_COARSE ? 5.4 : 3.4) / scale;
    var idx = Math.max(0, Math.min(t.n - 1, Math.round(shownDist / t.step)));
    var hx = t.x[idx], hy = t.y[idx];
    var hd = t.head ? t.head[idx] : 0;
    var rot = -hd + (dir < 0 ? Math.PI : 0);
    var csr = Math.cos(rot), snr = Math.sin(rot);

    function toScreen(i) {
      var dx = t.x[i] - hx, dy = t.y[i] - hy;
      return [cx + (dx * csr - dy * snr) / mpp,
              cy - (dx * snr + dy * csr) / mpp];
    }

    X.strokeStyle = ink + (tier === NAV_COARSE ? '0.70)' : '0.85)');
    X.lineWidth = Math.max(2, (tier === NAV_COARSE ? 2.4 : 3.2) * scale);
    X.beginPath();
    var lo = Math.max(0, idx - 40), hi = Math.min(t.n - 1, idx + 220);
    for (var i = lo; i <= hi; i++) {
      var pt = toScreen(i);
      if (i === lo) X.moveTo(pt[0], pt[1]); else X.lineTo(pt[0], pt[1]);
    }
    X.stroke();

    /* THE ROUTE LINE is the modern unit's, and only its. The 2000s box showed
     * you the road and left the navigating to you. */
    if (tier === NAV_MAP) {
      X.strokeStyle = 'rgba(90,240,140,0.9)';
      X.lineWidth = Math.max(2, 2.0 * scale);
      X.beginPath();
      var g1 = Math.round((G.goal || 0) / t.step);
      var a = Math.max(0, Math.min(idx, g1)), b = Math.min(t.n - 1, Math.max(idx, g1));
      if (b - a > 400) b = a + 400;
      for (var j = a; j <= b; j++) {
        var q = toScreen(j);
        if (j === a) X.moveTo(q[0], q[1]); else X.lineTo(q[0], q[1]);
      }
      X.stroke();
    }

    X.fillStyle = tier === NAV_COARSE ? ink + '0.95)' : 'rgba(255,240,220,0.95)';
    X.beginPath();
    X.moveTo(cx, cy - 7 * scale);
    X.lineTo(cx + 5 * scale, cy + 6 * scale);
    X.lineTo(cx - 5 * scale, cy + 6 * scale);
    X.closePath(); X.fill();
    X.restore();

    var mi = Math.abs((G.goal || 0) - G.distance) / 1609.344;
    shadowText(tier === NAV_MAP ? 'NAV' : 'CAD', x0 + 8 * scale,
               y0 + 15 * scale, 9 * scale, ink + '0.9)');
    /* Horror condition + cycling intensity mult — top-right of the map */
    if (horrorRun) {
      drawHorrorBadge(x0 + w - 40 * scale, y0 + 12 * scale, 9 * scale,
                      G.horrorMult || 2, scale);
      shadowText(mi.toFixed(1) + ' MI', x0 + w - 8 * scale, y0 + 28 * scale,
                 9 * scale, ink + '0.90)', 'right');
    } else {
      shadowText(mi.toFixed(1) + ' MI', x0 + w - 8 * scale, y0 + 15 * scale,
                 10 * scale, ink + '0.95)', 'right');
    }
    /* AN ETA WAS A MODERN LUXURY. The laptop gave you a distance and that was
     * all it gave you. */
    if (tier === NAV_MAP && G.speed > 3) {
      var eta = (mi * 1609.344) / Math.max(3, G.speed);
      shadowText('ETA ' + Math.round(eta / 60) + ' MIN', x0 + 8 * scale,
                 y0 + h - 9 * scale, 8 * scale, ink + '0.8)');
    } else if (tier === NAV_COARSE) {
      shadowText('1 HZ FIX', x0 + 8 * scale, y0 + h - 9 * scale, 7 * scale,
                 ink + '0.65)');
    }

    /* THE TEXT NEVER WENT AWAY. Douglas: "put the successor MDT's thru the
     * 2020's whatever status text things." Right -- the map was ADDED to the
     * terminal rather than replacing it, so the status and the dispatcher
     * traffic still run under it on every modern rig. Kept to two dim lines
     * below the box so it cannot fight the map above it. */
    var sy2 = y0 + h + 12 * scale;
    shadowText(mdtStatus(G), x0, sy2, 7.5 * scale, ink + '0.85)');
    shadowText(mdtBulletin(G).slice(0, 34), x0, sy2 + 10 * scale,
               6.5 * scale, ink + '0.55)');
  }

  /* Short stage tags for the OutRun-style route map (debug-readable). */
  var STAGE_MAP_TAG = {
    baker_stjoe: '542',
    hannegan_rd: 'NF32',
    church_mtn_rd: 'NF3040',
    kendall_sr547: '547',
    sumas_abbotsford: 'SUMAS',
    everson_north: 'SR9N',
    sumas_north: 'SR9N',
    lynden_west: '546',
    lynden_vgh: 'VGH',
    guide_sr539: '539',
    nooksack_sr9: 'SR9S',
    skagit_sr20: 'SR20',
    harborview_i5: 'I5S',
    i5_north_peacearch: 'I5N',
    peacearch_vgh: 'BC99',
    point_roberts_vgh: 'PR',
    whistler_vgh: 'S2S',
    pacific_hwy15: 'PAC',
    fraser_vgh: 'HWY1',
    transcanada_vgh: 'TCH1',
    eighth_ave: '8AVE',
    hwy1_northshore: 'HWY1N',
    smith_rd: 'SMITH',
    noon_rd: 'NOON',
    kelly_rd: 'KELLY',
    kline_rd: 'KLINE',
    vanwyck_rd: 'VWYCK',
    dewey_rd: 'DEWEY',
    hemmi_rd: 'HEMMI',
    /* Formal road is Hannegan Pass Road; minimap uses short HIGH / module HANNEGAN HIGH */
    hannegan_rd: 'HIGH',
    church_mtn_rd: 'CHMTN',
    southpass_rd: 'SPASS',
    silverlake_rd: 'SLAKE',
    axton_west: 'AXTON',
    polerd_west: 'POLE'
  };

  function stageMapTag(id) {
    if (!id) return '?';
    return STAGE_MAP_TAG[id] || String(id).replace(/_rd$/, '').slice(0, 6).toUpperCase();
  }

  /* Last layout of the OutRun route map (CSS-pixel canvas space). The
   * understated music-mini row sits BELOW this box so it never overlaps the
   * diagram mid-stack on multi-leg missions. */
  var _dispatchTreeLayout = null;

  /**
   * Place #music-mini under the diagram bottom (or fall back to CSS top).
   * Canvas W/H are client CSS pixels, so layout.bottom maps 1:1 to style.top.
   */
  function positionMusicMini() {
    var el = (typeof document !== 'undefined')
      ? document.getElementById('music-mini') : null;
    if (!el) return;
    if (_dispatchTreeLayout && isFinite(_dispatchTreeLayout.bottom)) {
      var gap = 10;
      var y = _dispatchTreeLayout.bottom + gap;
      /* stay above the tachometer band (bottom-right instruments).
       * v6.39: 2× type + taller sliders — row is ~40–44 px, not 28. */
      var tachTop = H - 168;
      /* row (~44) plus the always-on now-playing line beneath it (~24):
       * the readout is absolutely positioned under the row, so its height
       * must be reserved here or it would sit on the tachometer band */
      var miniH = 68;
      if (y + miniH > tachTop) y = Math.max(68, tachTop - miniH - 4);
      el.style.top = Math.round(y) + 'px';
      el.style.right = '12px';
      el.style.bottom = 'auto';
    } else {
      /* UNDER THE CLOCKS, ABOVE THE PROMPT BAND (2026-09-17). The CSS default
       * (top: 250px) let the row and its now-playing line sit inside the
       * fork prompt band ("< CONTINUE ... I-5 SOUTH SEATTLE >" drew straight
       * through MUSIC VOL at 1254x620). The HUD scales with the canvas, so
       * the row is anchored just below the BEST clock in HUD units: TIME
       * block at 84*scale, BEST value at +60, glyphs 13 high. */
      var sc = Math.min(W / 960, H / 600);
      /* below the prompt band (labels at H*0.46, hint at +18*scale) and the
       * checkpoint banner above it; the tachometer band starts at H-168 and
       * the row plus its readout is ~68 px, which fits at every size */
      el.style.top = Math.round(H * 0.46 + 36 * sc) + 'px';
      el.style.right = '12px';
      el.style.bottom = 'auto';
    }
  }

  /**
   * Legs the route map is allowed to show.
   *
   * Opening plan shape (v6.47 / v6.53, Douglas):
   *
   *   [ optional ONE empty leg → scene ]  +  singular care → hospital
   *
   * Empty pre-scene is legal. Care path must Make Sense:
   *   • no reverse doubles (A east then A west)
   *   • no box-loops (A→B→C→A)
   *
   * Horror with foreknown blockage may be SERPENTINE (A→B→C→D detour) —
   * not forced to a single straight corridor — but still singular: no reverse,
   * no circuit. Progressive aborts still rewrite the map when they happen.
   */
  function isReverseDouble(prev, next) {
    if (!prev || !next) return false;
    if (prev.stage !== next.stage) return false;
    if (prev.dir == null || next.dir == null) return false;
    return prev.dir === -next.dir;
  }

  function sameStageDirFlip(prev, next) {
    if (!prev || !next) return false;
    if (prev.stage !== next.stage) return false;
    if (prev.dir == null || next.dir == null) return false;
    return prev.dir !== next.dir;
  }

  /** True when a leg is the empty scramble TO the scene (not a care leg). */
  function isEmptyToSceneLeg(L) {
    if (!L) return false;
    if (L.toScene || L.empty) return true;
    if (L.dest === 'THE SCENE' || L.dest === 'SCENE') return true;
    if (L.kind === 'RESPONSE') return true;
    var lab = (L.mapLabel || '').toUpperCase();
    if (lab.indexOf('→ SCENE') >= 0 || lab.indexOf('TO SCENE') >= 0) return true;
    if (lab.indexOf('SCENE') >= 0 && lab.indexOf('EMPTY') >= 0) return true;
    return false;
  }

  /**
   * Drop reverse-double pairs (outbound + reverse). If a prior slab only
   * exists to feed that spur (different stage) and the corridor continues
   * on the prior stage after the pair, drop that lead-in too.
   */
  function stripReversePairs(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (i < list.length - 1 && isReverseDouble(list[i], list[i + 1])) {
        var after = (i + 2 < list.length) ? list[i + 2] : null;
        if (out.length && out[out.length - 1].stage !== list[i].stage &&
            after && after.stage === out[out.length - 1].stage) {
          out.pop();
        }
        i++;
        continue;
      }
      out.push(list[i]);
    }
    return out;
  }

  /**
   * After the last same-stage direction flip, keep the suffix (real house
   * run after a failed opposite-direction push).
   */
  function linearSuffix(list) {
    if (!list || !list.length) return [];
    var lastFlip = -1;
    for (var i = 1; i < list.length; i++) {
      if (sameStageDirFlip(list[i - 1], list[i])) lastFlip = i;
    }
    return lastFlip > 0 ? list.slice(lastFlip) : list.slice();
  }

  /**
   * Box-loops: any path that re-enters a stage it already left is not a
   * sensible opening plan (A→B→C→A→care). Keep the longest suffix with
   * unique stages so the map is a simple progressive corridor.
   */
  function stripBoxLoops(list) {
    if (!list || !list.length) return [];
    var start;
    for (start = 0; start < list.length; start++) {
      var seen = Object.create(null);
      var ok = true;
      var j;
      for (j = start; j < list.length; j++) {
        var st = list[j].stage || ('_' + j);
        if (seen[st]) { ok = false; break; }
        seen[st] = true;
      }
      if (ok) return list.slice(start);
    }
    return list.slice(-1);
  }

  /**
   * Singular care path (post-scene).
   *
   * Always: strip reverse doubles + strip box-loops.
   * mode 'linear' (default): also linearSuffix (drop failed opposite-dir prefix).
   * mode 'serpentine': keep the full progressive multi-stage detour after
   *   reverse/box strip — horror with a known blockage (542 west closed,
   *   flood grid, etc.) so the open map is winding but still one-way sense.
   */
  function singularCarePlan(all, mode) {
    if (!all || !all.length) return [];
    var base = stripReversePairs(all);
    if (mode !== 'serpentine') {
      base = linearSuffix(base);
    }
    var lin = stripBoxLoops(base);
    if (!lin.length && all.length) {
      lin = [all[all.length - 1]];
    }
    return lin;
  }

  /** @deprecated name — callers should use singularCarePlan */
  function linearCarePlan(all) {
    return singularCarePlan(all, 'linear');
  }

  /**
   * Horror tickets that open with at least one known blockage: serpentine
   * singular plan (not a reverse/box goose chase).
   */
  function initialCareMode(M) {
    if (!M) return 'linear';
    if (M.horror || M.module || M.knownBlock || M.blockage) {
      return 'serpentine';
    }
    return 'linear';
  }

  /** Planned care facility for the map terminal (never "THE SCENE"). */
  function plannedCareName(G, M) {
    if (G.careDest && G.careDest !== 'THE SCENE') return G.careDest;
    if (M && M.returnDest) return M.returnDest;
    if (M && M.dest && M.dest !== 'THE SCENE' && M.dest !== 'SCENE') {
      return M.dest;
    }
    if (G.stage && G.stage.dest) return G.stage.dest;
    return 'HOSPITAL';
  }

  /** One empty scramble slab for RESPONSE missions that have no legs[]. */
  function syntheticEmptyLeg(M, G) {
    var st = (M && M.stage) || (G.track && G.track.id) || 'baker_stjoe';
    var fromTag = '';
    if (M && M.returnDest) {
      if (M.returnDest.indexOf('GLACIER') >= 0) fromTag = 'HALL → SCENE';
      else if (M.returnDest.indexOf('ST JOSEPH') >= 0) fromTag = 'ST JOE → SCENE';
      else if (M.returnDest.indexOf('UNITED') >= 0) fromTag = 'UNITED → SCENE';
      else fromTag = 'EMPTY → SCENE';
    } else {
      fromTag = 'EMPTY → SCENE';
    }
    return {
      stage: st,
      dir: M && M.dir != null ? M.dir : -1,
      mapLabel: fromTag,
      dest: 'THE SCENE',
      toScene: true,
      empty: true,
      fromMP: M && M.fromMP,
      fromFrac: M && M.fromFrac,
      _synthetic: true
    };
  }

  /**
   * Index where CARE begins in a leg list.
   * At most ONE empty-to-scene leg may precede the scene; everything after
   * is linearized as the house run.
   */
  function careSplitIndex(all) {
    if (!all || !all.length) return 0;
    /* Only the first leg may be empty-to-scene prefix. */
    if (isEmptyToSceneLeg(all[0])) return 1;
    return 0;
  }

  /**
   * Initial dispatch plan:
   *   [0..1 empty → scene] + singularCarePlan(rest)
   * Empty RESPONSE prefix is kept. Horror: serpentine singular (no reverse /
   * box-loop). Ordinary: linear singular.
   */
  function initialDispatchPlan(all, M, G) {
    if ((!all || !all.length) && M && (M.kind === 'RESPONSE' || M.toScene)) {
      return [syntheticEmptyLeg(M, G)];
    }
    if (!all || !all.length) return [];
    var split = careSplitIndex(all);
    /* hard cap: exactly one empty pre-scene leg, never a multi-leg empty tour */
    var prefix = split > 0 ? [all[0]] : [];
    var care = all.slice(split);
    var mode = initialCareMode(M);
    var careLin = singularCarePlan(care, mode);
    if (!careLin.length && !prefix.length && all.length) {
      careLin = singularCarePlan(all, mode);
    }
    return prefix.concat(careLin);
  }

  function diagramLegs(G) {
    var M = G.mission;
    if (!M) return { legs: [], cur: 0 };

    /* RESPONSE (and any toScene scramble) with no multi-leg table still
     * gets a map: empty → scene, hospital = planned care (returnDest). */
    var all = (M.legs && M.legs.length) ? M.legs : null;
    var syntheticResponse = !all && (M.kind === 'RESPONSE' || M.toScene);
    if (!all && !syntheticResponse) return { legs: [], cur: 0 };

    if (syntheticResponse) {
      var empty0 = syntheticEmptyLeg(M, G);
      var handed = !!(G.carrying || G.handedOff);
      if (!handed) {
        return { legs: [empty0], cur: 0 };
      }
      /* After hand-off: empty done, synthetic care leg as current */
      var careLeg = {
        stage: empty0.stage,
        dir: empty0.dir != null ? -empty0.dir : 1,
        mapLabel: '→ CARE',
        dest: plannedCareName(G, M),
        _synthetic: true
      };
      return { legs: [empty0, careLeg], cur: 1 };
    }

    var rawCur = Math.max(0, Math.min(all.length - 1, G.legIndex | 0));
    /* RESPONSE hand-off bumps legIndex without a multi-leg table — handled above.
     * Multi-leg: also treat empty RESPONSE prefix as "before care". */
    var incidental = !!(G.redispatched || G.needReverse ||
      (G.turn && G.turn.kind === 'REDISPATCH'));

    /* ---- INITIAL PLAN: empty→scene (optional) + singular care ---- */
    if (!incidental && rawCur === 0 && !G.carrying) {
      /* still empty (RESPONSE multi-leg or pure empty first leg) */
      var planEmpty = initialDispatchPlan(all, M, G);
      return { legs: planEmpty, cur: 0 };
    }
    if (!incidental && rawCur === 0 && G.carrying) {
      /* Horror / transport: loaded at scene — singular care (serpentine if horror) */
      var planCare = singularCarePlan(all, initialCareMode(M));
      return { legs: planCare, cur: 0 };
    }

    /* ---- TRUTH MODE: history + current, honest future without pre-goose ---- */
    var pairs = [];
    for (var pi = 0; pi < all.length - 1; pi++) {
      if (isReverseDouble(all[pi], all[pi + 1])) pairs.push(pi);
    }
    function hideFutureGoose(j) {
      if (j <= rawCur) return false;
      for (var p = 0; p < pairs.length; p++) {
        var o = pairs[p];
        if (rawCur < o && (j === o || j === o + 1)) return true;
        if (rawCur === o && j === o + 1) return true;
      }
      return false;
    }

    var out = [];
    var i;
    for (i = 0; i < all.length; i++) {
      if (hideFutureGoose(i)) continue;
      if (out.length && i > rawCur &&
          isReverseDouble(out[out.length - 1], all[i])) {
        break;
      }
      out.push(all[i]);
    }

    var cur = 0;
    for (i = 0; i < out.length; i++) {
      for (var k = 0; k <= rawCur; k++) {
        if (out[i] === all[k]) cur = i;
      }
    }

    /* Future after current: singular care of remaining script (linear mid-run
     * so progressive aborts do not pre-print the whole flood rewrite). */
    if (!incidental && cur < out.length - 1) {
      var head = out.slice(0, cur + 1);
      var tail = singularCarePlan(all.slice(rawCur + 1), 'linear');
      /* drop tail legs already implied / reverse of head */
      var merged = head.slice();
      for (i = 0; i < tail.length; i++) {
        var T = tail[i];
        var P = merged[merged.length - 1];
        if (P && isReverseDouble(P, T)) continue;
        if (P && T && P.stage === T.stage && P.dir === T.dir &&
            P.mapLabel === T.mapLabel) continue;
        merged.push(T);
      }
      out = merged;
    }

    if ((G.needReverse || (G.turn && G.turn.kind === 'REDISPATCH')) &&
        out.length && out[cur]) {
      var here = out[cur];
      var flip = {
        stage: here.stage,
        dir: here.dir != null ? -here.dir : -1,
        mapLabel: 'TURN AROUND',
        dest: plannedCareName(G, M),
        _synthetic: true
      };
      var nxt = out[cur + 1];
      if (!nxt || nxt.mapLabel !== 'TURN AROUND') {
        out.splice(cur + 1, 0, flip);
      }
    }

    /* ---- ONE HOSPITAL, ONCE (v7.00) --------------------------------------
     *
     * Douglas: the destination hospital was showing up MULTIPLE TIMES in the
     * diagram -- and his standing rule, "dispatch is not sadistic, it would
     * not run you back and forth unless EMERGENTLY doing so without
     * foreknowledge."
     *
     * The merge above only ever compares a leg with the one IMMEDIATELY
     * BEFORE it (`merged[merged.length - 1]`), so it collapses A,A but not
     * A,B,A. A chain that touches its care destination, goes elsewhere, and
     * comes back therefore printed the hospital twice -- and a plan showing
     * the same hospital twice reads exactly like being sent back and forth,
     * which is the thing dispatch is not doing.
     *
     * So on a PLANNED route each care destination appears once, at its LAST
     * occurrence, which is the arrival that actually ends the run. The
     * earlier mention is the one that is wrong: it promises an arrival that
     * does not happen there.
     *
     * INCIDENTAL ROUTES ARE EXEMPT, deliberately. When the radio genuinely
     * turns you around mid-run -- redispatch, ordered reverse -- the repeat
     * is TRUE and the player must see it. That is the "emergently, without
     * foreknowledge" case, and suppressing it would hide a real event. The
     * current leg is never removed either, whatever it says. */
    if (!incidental && out.length > 2) {
      /* CARE DESTINATIONS ONLY. Narrowed after measuring: the only repeats
       * in the shipped leg tables are WAYPOINTS -- flood_nooksack_vgh passes
       * NUGENT'S twice, flood_grid_stjoe touches SR-542 twice -- and passing
       * a junction twice on a flood detour is honest routing, not sadism.
       * Collapsing those would erase real geography. It is the HOSPITAL
       * appearing twice that reads as being bounced, which is what Douglas
       * described, so that is all this removes. */
      var isCareName = (global.AidGame && global.AidGame.isCare)
        ? global.AidGame.isCare : function () { return false; };
      var lastAt = {};
      for (var di = 0; di < out.length; di++) {
        var dn = out[di] && out[di].dest;
        if (dn && isCareName(dn)) lastAt[dn] = di;
      }
      var kept = [];
      for (var dj = 0; dj < out.length; dj++) {
        var leg = out[dj], dd = leg && leg.dest;
        var dupe = dd && lastAt[dd] !== undefined && lastAt[dd] !== dj;
        if (dupe && dj !== cur) {
          if (dj < cur) cur--;          /* keep the cursor on the same leg */
          continue;
        }
        kept.push(leg);
      }
      if (kept.length >= 2) out = kept;
      if (cur > out.length - 1) cur = out.length - 1;
      if (cur < 0) cur = 0;

      /* ---- AND THE SAME RULE FOR ROAD SEGMENTS (v7.00) -----------------
       *
       * Douglas: extend it "to multiple stretches of redundant back and
       * forth non-hospital road segments too where the path is nonsensical
       * and is a box-loop" -- with the test that settles every case: "how
       * would i get the patient directly to care if i didnt know floods
       * would happen etc."
       *
       * That is the whole principle. A PLANNED route is what a dispatcher
       * would say with no foreknowledge, and nobody plans a there-and-back.
       * So on an unplanned-yet route, a stage that is entered, left, and
       * ENTERED AGAIN IN THE SAME DIRECTION is a box loop: the middle
       * excursion is not something anyone would have asked for, so the two
       * visits collapse into the one continuous run they should have been.
       *
       * Two guards keep this from eating real routing. A revisit in the
       * OPPOSITE direction is a genuine out-and-back (up Hannegan Pass Road
       * and down it again is the mission, not a mistake), so direction must
       * match before anything is collapsed. And the whole block is already
       * inside `!incidental` -- once the radio has actually turned you
       * round, the doubling back is TRUE and the player must see it. That is
       * the flood case, and it is exactly the foreknowledge Douglas means. */
      var seenSD = {}, trimmed = [], removed = 0;
      for (var bi = 0; bi < out.length; bi++) {
        var lg = out[bi];
        /* AIR AND GROUND ARE NOT THE SAME VISIT (v7.00).
         *
         * Douglas asked for this rule to cover "any air-transport mix with
         * ground, or pure air missions". The danger in a mixed chain is the
         * opposite of a box loop: air_glacier_harborview FLIES a leg and then
         * DRIVES one, and a flown leg and a driven leg can share a stage and
         * a direction while being completely different journeys. Keying on
         * stage+dir alone would collapse them into one and delete the flight
         * from the diagram -- so the leg KIND is part of the identity.
         *
         * With that in, the box-loop rule works on air exactly as it does on
         * road: two FLOWN legs over the same stage in the same direction is
         * still nobody's plan, and still collapses. */
        var k2 = lg && lg.stage
          ? (lg.stage + '|' + (lg.dir > 0 ? 'f' : 'b') + '|' +
             ((lg.kind || (M && M.kind) || 'T') === 'AIR' ? 'air' : 'gnd'))
          : null;
        if (k2 && seenSD[k2] !== undefined && bi !== cur &&
            (bi - seenSD[k2]) > 1) {
          if (bi < cur) cur--;
          removed++;
          continue;                  /* the loop back onto a stage already run */
        }
        if (k2) seenSD[k2] = trimmed.length;
        trimmed.push(lg);
      }
      if (removed && trimmed.length >= 2) {
        out = trimmed;
        if (cur > out.length - 1) cur = out.length - 1;
        if (cur < 0) cur = 0;
      }
    }

    return { legs: out, cur: cur };
  }

  /**
   * OutRun-style route map.
   * Opening: optional empty → scene, then linear care → hospital.
   * Incidentals rewrite the map when they happen.
   */
  function drawDispatchTree(G, scale) {
    var M = G.mission;
    if (!M) {
      _dispatchTreeLayout = null;
      positionMusicMini();
      return;
    }
    if (G.phase === 'FLIGHT') {
      _dispatchTreeLayout = null;
      positionMusicMini();
      return;
    }

    var plan = diagramLegs(G);
    var legs = plan.legs;
    var cur = plan.cur;
    if (!legs || !legs.length) {
      _dispatchTreeLayout = null;
      positionMusicMini();
      return;
    }
    var n = legs.length;
    /* hospital terminal — planned care, never "THE SCENE" */
    var hospital = plannedCareName(G, M);
    var nNodes = n + 1;   /* shown legs + hospital terminal */

    var slabH = 20 * scale;
    var titleH = 32 * scale;
    var footH = 10 * scale;
    var boxW = Math.min(236 * scale, W * 0.30);
    var boxH = titleH + footH + nNodes * (slabH + 9 * scale) + 16 * scale;
    /* keep on screen above tach */
    var maxH = H - 150 * scale;
    if (boxH > maxH) {
      slabH = Math.max(14 * scale, (maxH - titleH - footH - 16 * scale) / nNodes - 9 * scale);
      boxH = titleH + footH + nNodes * (slabH + 9 * scale) + 16 * scale;
    }
    var bx = W - boxW - 10 * scale;
    var by = Math.max(68 * scale, Math.min(H * 0.14, H - boxH - 120 * scale));

    X.fillStyle = 'rgba(0,0,0,0.82)';
    X.fillRect(bx, by, boxW, boxH);
    X.strokeStyle = AMBER;
    X.lineWidth = Math.max(2, 2 * scale);
    X.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);

    var mod = M.module || 'DISPATCH';
    shadowText(mod, bx + boxW / 2, by + 13 * scale, 9 * scale, AMBER, 'center');
    /* Horror condition + intensity mult on the OutRun route map */
    if (M.horror) {
      drawHorrorBadge(bx + boxW - 38 * scale, by + 11 * scale, 10 * scale,
                      G.horrorMult || 2, scale);
      X.strokeStyle = 'rgba(232,51,31,0.45)';
      X.lineWidth = Math.max(1, 1.5 * scale);
      X.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);
    }
    /* always name the hospital dispatch is aiming at */
    var hospLine = hospital.length > 22 ? hospital.slice(0, 21) + '…' : hospital;
    shadowText('TO  ' + hospLine, bx + boxW / 2, by + 25 * scale, 7 * scale,
               GREEN, 'center');

    var stackTop = by + titleH + 2 * scale;
    var stackBot = by + boxH - footH - 2 * scale;
    var step = (stackBot - stackTop) / nNodes;
    var midX = bx + boxW / 2;

    /* index 0 = first leg (bottom); index n = hospital (top) */
    function nodeY(iFromBottom) {
      return stackBot - (iFromBottom + 0.5) * step;
    }

    function illogical(i) {
      if (i < 0 || i >= n) return false;
      var L = legs[i];
      if (!L || !L.stage) return true;
      if (!L.dest && !L.mapLabel) return true;
      if (i > 0) {
        var P = legs[i - 1];
        if (P.stage === L.stage && P.dir === L.dir) {
          if (P.toFrac != null && L.fromFrac != null &&
              Math.abs(P.toFrac - L.fromFrac) > 0.15) return true;
          if (P.toMP != null && L.fromMP != null &&
              Math.abs(P.toMP - L.fromMP) > 2) return true;
        }
      }
      return false;
    }

    /* spine connectors: every hop from start through hospital */
    for (var c = 0; c < nNodes - 1; c++) {
      var yA = nodeY(c), yB = nodeY(c + 1);
      var badHop = (c + 1 < n) && illogical(c + 1);
      var past = c < cur;
      var ahead = c >= cur;
      X.strokeStyle = badHop ? RED
                    : past ? GREEN
                    : 'rgba(77,224,224,0.75)';   /* future path = cyan, readable */
      X.lineWidth = Math.max(2.5, 2.5 * scale);
      X.beginPath();
      X.moveTo(midX, yA - slabH * 0.38);
      X.lineTo(midX, yB + slabH * 0.38);
      X.stroke();
      /* up-arrow toward hospital */
      X.fillStyle = X.strokeStyle;
      X.beginPath();
      X.moveTo(midX, yB + slabH * 0.38);
      X.lineTo(midX - 4.5 * scale, yB + slabH * 0.38 + 7 * scale);
      X.lineTo(midX + 4.5 * scale, yB + slabH * 0.38 + 7 * scale);
      X.closePath();
      X.fill();
    }

    /* road slabs for each leg + hospital terminal */
    for (var i = 0; i < nNodes; i++) {
      var isHosp = (i === n);
      var L = isHosp ? null : legs[i];
      var cy = nodeY(i);
      var done = !isHosp && i < cur;
      var active = !isHosp && i === cur;
      var future = !isHosp && i > cur;
      var bad = !isHosp && illogical(i);

      var col, fill;
      if (isHosp) {
        col = GREEN;
        fill = 'rgba(55,210,74,0.30)';
      } else if (bad) {
        col = RED;
        fill = 'rgba(232,51,31,0.28)';
      } else if (active) {
        col = AMBER;
        fill = 'rgba(242,178,28,0.32)';
      } else if (done) {
        col = GREEN;
        fill = 'rgba(55,210,74,0.16)';
      } else {
        /* FUTURE — keep bright so the full path to hospital is obvious */
        col = WHITE;
        fill = 'rgba(77,224,224,0.14)';
      }

      var halfBot = boxW * (isHosp ? 0.42 : 0.40);
      var halfTop = boxW * (isHosp ? 0.34 : 0.30);
      var top = cy - slabH * 0.40;
      var bot = cy + slabH * 0.40;

      X.fillStyle = fill;
      X.strokeStyle = col;
      X.lineWidth = (active || isHosp)
        ? Math.max(2.5, 2.5 * scale) : Math.max(1.5, 1.5 * scale);
      X.beginPath();
      X.moveTo(midX - halfBot, bot);
      X.lineTo(midX + halfBot, bot);
      X.lineTo(midX + halfTop, top);
      X.lineTo(midX - halfTop, top);
      X.closePath();
      X.fill();
      X.stroke();

      if (active || done || isHosp) {
        X.strokeStyle = isHosp ? 'rgba(55,210,74,0.7)'
                      : active ? 'rgba(242,178,28,0.75)'
                      : 'rgba(55,210,74,0.4)';
        X.lineWidth = Math.max(1, scale);
        X.setLineDash([3 * scale, 2.5 * scale]);
        X.beginPath();
        X.moveTo(midX, bot - 1 * scale);
        X.lineTo(midX, top + 1 * scale);
        X.stroke();
        X.setLineDash([]);
      }

      if (active) {
        shadowText('YOU', midX, top - 2 * scale, 7 * scale, AMBER, 'center');
        if (G.legLength > 0 && isFinite(G.distance) && isFinite(G.startDistance)) {
          var prog = Math.max(0, Math.min(1,
            Math.abs(G.distance - G.startDistance) / G.legLength));
          var ph = (bot - top) * prog;
          X.fillStyle = 'rgba(242,178,28,0.40)';
          X.fillRect(midX - halfBot * 0.88, bot - ph, halfBot * 1.76, ph);
        }
      }

      if (isHosp) {
        /* hospital end node — careDest (redispatch retargets this live) */
        shadowText('H', midX - halfBot + 8 * scale, cy + 4 * scale, 10 * scale, GREEN);
        var hTag = hospital;
        if (hTag.indexOf('ABBOTSFORD') >= 0) hTag = 'ABBY REGIONAL';
        else if (hTag.indexOf('VANCOUVER') >= 0) hTag = 'VGH';
        else if (hTag.indexOf('ST JOSEPH') >= 0) hTag = 'ST JOE';
        else if (hTag.indexOf('HARBORVIEW') >= 0) hTag = 'HARBORVIEW';
        else if (hTag.length > 14) hTag = hTag.slice(0, 13) + '…';
        shadowText('HOSPITAL', midX, cy - 3 * scale, 7 * scale, GREEN, 'center');
        shadowText(hTag, midX, cy + 9 * scale, 7.5 * scale, WHITE, 'center');
        if (G.redispatched && G.rerouteFrom) {
          shadowText('UPDATED', midX, top - 2 * scale, 6 * scale, AMBER, 'center');
        }
      } else {
        var tag = L._synthetic ? 'U-TURN' : stageMapTag(L.stage);
        var lab = L.mapLabel || L.dest || tag;
        if (lab.length > 15) lab = lab.slice(0, 14) + '…';
        shadowText(String(i + 1), midX - halfBot + 5 * scale, cy + 3 * scale,
                   8 * scale, col);
        shadowText(tag, midX, cy - 3 * scale, 8 * scale, WHITE, 'center');
        shadowText(lab, midX, cy + 9 * scale, 6.5 * scale,
                   future ? CYAN : col, 'center');
        if (bad) {
          shadowText('!!', midX + halfBot - 11 * scale, cy + 3 * scale,
                     10 * scale, RED);
        }
      }
    }

    shadowText('NOW', bx + 6 * scale, stackBot + 1 * scale, 6 * scale, AMBER);
    shadowText('CARE', bx + boxW - 6 * scale, stackTop + 2 * scale, 6 * scale,
               GREEN, 'right');

    /* Publish box so #music-mini can sit under the bottom-most segment/footer
     * rather than overlapping mid-diagram on tall multi-leg missions. */
    _dispatchTreeLayout = {
      left: bx, top: by, right: bx + boxW, bottom: by + boxH,
      width: boxW, height: boxH
    };
    positionMusicMini();
  }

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
    /* Horror pass / fireball lump flashes under the 1UP score */
    if (G.horrorMult > 1) {
      if (G._passScoreFlash > 0 && G._lastPassPts) {
        var pa = Math.min(1, G._passScoreFlash / 0.55);
        X.save();
        X.globalAlpha = pa;
        shadowCycleText('+' + G._lastPassPts + ' PASS',
                        pad + 118 * scale, 46 * scale, 9 * scale);
        X.restore();
      } else if (G._fireScoreFlash > 0 && G._lastFirePts) {
        var fa = Math.min(1, G._fireScoreFlash / 0.7);
        X.save();
        X.globalAlpha = fa;
        shadowCycleText('+' + G._lastFirePts + ' FIRE',
                        pad + 118 * scale, 46 * scale, 9 * scale);
        X.restore();
      }
    }

    /* THE HI-SCORE ROLLS LIVE, the way a cabinet does it.
     *
     * Douglas: "just like in 80s arcade games, the HIGH SCORE amount would
     * simultaneously update if the player's upper-left corner score was
     * exceeding the current high score."
     *
     * That is exactly right and it is one of the great small pleasures of the
     * form -- the moment your 1UP passes the record, the record starts moving
     * with you and you are watching yourself take it. Every Namco and Sega
     * cabinet of the era did this.
     *
     * The stored table is NOT written here; it is still only committed at the
     * end of the run. This is the readout following the live score, and it
     * turns amber the moment you own it so the takeover is unmissable. */
    var stored = hi ? hi.best() : 0;
    var live = Math.max(stored, G.score || 0);
    var taken = (G.score || 0) > stored && stored > 0;
    shadowText('HI-SCORE', W / 2, 24 * scale, 11 * scale, RED, 'center');
    shadowText(String(live).padStart(7, '0'), W / 2, 46 * scale, 15 * scale,
               taken ? AMBER : WHITE, 'center');

    shadowText('TIME', W - pad, 24 * scale, 11 * scale, AMBER, 'right');
    shadowText(G.freezeClock ? '---' : String(Math.ceil(G.time)).padStart(3, '0'),
               W - pad, 48 * scale, 20 * scale,
               G.freezeClock ? CYAN : (G.time < 10 ? RED : WHITE), 'right');
    if (G.freezeClock) {
      shadowText('F9 FROZEN', W - pad, 62 * scale, 8 * scale, CYAN, 'right');
    }

    // dual time readout - Pole Position's current-and-best pair, to hundredths
    var ty = 84 * scale;
    shadowText('TIME', W - pad, ty, 10 * scale, CYAN, 'right');
    shadowText(global.AidGame.fmtTime(G.elapsed * 1000), W - pad, ty + 18 * scale,
               13 * scale, WHITE, 'right');
    shadowText('BEST', W - pad, ty + 42 * scale, 10 * scale, CYAN, 'right');
    var bt = hi ? hi.bestTime(G.stage ? G.stage.id : '') : 0;
    shadowText(bt ? global.AidGame.fmtTime(bt) : "-'--\"--",
               W - pad, ty + 60 * scale, 13 * scale, DIM, 'right');

    // milepost + posted limit, top-left under the score
    // FLIGHT HUD: altitude, climb, pad distance, VRS — replaces road limit
    if (G.phase === 'FLIGHT' || (G.flight && G.alt > 0.5)) {
      var altM = G.alt || 0;
      var altStr = (G.units === 'kmh')
        ? Math.round(altM) + ' m'
        : Math.round(altM * 3.28084) + ' ft';
      var climb = G.climb || 0;
      var climbStr = (climb >= 0 ? '+' : '') + climb.toFixed(1) + ' m/s';
      var kts = Math.round((G.speed || 0) * 1.94384);
      shadowText('ALT ' + altStr, pad, 84 * scale, 12 * scale, CYAN);
      shadowText('V/S ' + climbStr, pad, 102 * scale, 11 * scale,
                 Math.abs(climb) > 2.5 ? AMBER : DIM);
      shadowText(kts + ' kt', pad, 120 * scale, 11 * scale, WHITE);
      if (G.toPad !== undefined && isFinite(G.toPad)) {
        var padD = G.toPad;
        var padStr = padD > 1000
          ? (padD / 1000).toFixed(1) + ' km'
          : Math.round(padD) + ' m';
        shadowText('PAD ' + padStr, pad, 138 * scale, 11 * scale, AMBER);
      }
      if (G.flight && G.flight.pad) {
        shadowText(G.flight.pad, pad, 156 * scale, 10 * scale, WHITE);
      }
      if (G.vrs) {
        shadowText('SETTLING WITH POWER', pad, 174 * scale, 12 * scale, RED);
      }
    } else {
      var road = G.track ? G.track.sample(G.distance) : null;
      if (road) {
        shadowText('MP ' + road.mp.toFixed(1), pad, 84 * scale, 11 * scale, AMBER);
        shadowText('LIMIT ' + (G.limit || 0), pad, 102 * scale, 10 * scale, DIM);
        /* ---- NAV STRIP (v6.80) -------------------------------------------
         * Douglas: distance to the next objective on the same U units key,
         * the bound of the immediate segment, a compass that actually
         * follows the road (and a U-turn), plus clock and in-universe date.
         * Deliberately one dim line each, under the existing MP/LIMIT pair —
         * the HUD is already heavy and this is reference, not drama.
         *
         * BEARING comes from surveyed coordinates. The renderer integrates
         * curvature starting at zero on EVERY road, so road.head has no
         * geographic north. Track.bearingAt applies reverse travel once. */
        var kmh = G.units === 'kmh';
        var toGo = Math.abs((G.goal || 0) - G.distance);
        var dStr = kmh ? (toGo / 1000).toFixed(2) + ' km'
                       : (toGo / 1609.344).toFixed(2) + ' mi';
        shadowText('TO GO  ' + dStr, pad, 212 * scale, 10 * scale, DIM);

        var deg = G.track.bearingAt ? G.track.bearingAt(G.distance, G.dir) : null;
        var CARD = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
        var card = CARD[Math.round(deg / 45) % 8];
        /* "bound" is the cardinal a highway sign would post: the nearest of
         * the four, not the eight, so a NE-trending 542 still reads EAST. */
        var BOUND = ['NORTH', 'EAST', 'SOUTH', 'WEST'];
        var bound = BOUND[Math.round(deg / 90) % 4];
        shadowText(deg == null ? 'BOUND --' : bound + 'BOUND',
                   pad, 230 * scale, 10 * scale, DIM);
        shadowText(deg == null ? 'HDG ---' :
                   'HDG ' + String(Math.round(deg) % 360).padStart(3, '0') +
                   '° ' + card, pad, 248 * scale, 10 * scale, DIM);

        /* Clock runs from the selected start hour plus elapsed real seconds.
         * Date is the era year with the selected month; the day is drawn
         * from the seed so one run keeps one date instead of flickering. */
        var hr0 = (G.startHour != null ? G.startHour : (G.hour != null ? G.hour : 14));
        var mins = hr0 * 60 + (G.elapsed || 0) / 60;
        var hh = Math.floor(mins / 60) % 24, mm = Math.floor(mins % 60);
        var MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
                   'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
        var mo = MON[Math.max(0, Math.min(11, (G.month || 1) - 1))];
        var day = 1 + (((G.seed || 1) >>> 4) % 28);
        var yr = (G.era && G.era.year) || 1990;
        shadowText(String(hh).padStart(2, '0') + ':' +
                   String(mm).padStart(2, '0') + '  ' +
                   day + ' ' + mo + ' ' + yr,
                   pad, 266 * scale, 10 * scale, DIM);
      }
    }

    /* WHERE AM I GOING, AND WHAT IS NEXT.
     *
     * Douglas: "add to the mission selector the display of the destination,
     * and also the ultimate destination and the immediate waypoint to the HUD
     * while in gameplay."
     *
     * Both, because they answer different questions. The DESTINATION is the
     * whole point of the run and the player should never have to remember it
     * -- especially once responses go multi-leg and the same pickup can end at
     * the Meadow, St Joseph, United General, Harborview or Vancouver General.
     * The WAYPOINT is what the next chunk of clock depends on, so it is the
     * thing you are actually driving at right now.
     *
     * Sits under the milepost on the left, clear of the Pole Position strip
     * and clear of the patient monitor. */
    var cps = G.stage && G.stage.checkpoints;
    var nextName = '';
    if (cps && G.nextCp >= 0 && G.nextCp < cps.length) {
      nextName = cps[G.nextCp].name || '';
    }
    /* Once the hand-off has happened the mission's own `dest` is stale -- a
     * RESPONSE run says "THE SCENE", which is where the patient was found and
     * never where they are going. `careDest` is the dispatcher's checked
     * answer and it wins whenever it exists.
     * In FLIGHT the pad line above already carries the destination. */
    var dest = G.careDest || (G.mission && G.mission.dest) ||
               (G.stage && G.stage.dest) || '';
    if (dest && !(G.phase === 'FLIGHT' || (G.flight && G.alt > 0.5))) {
      /* A RE-ROUTED destination is flagged, and it stays flagged for the rest
       * of the run. A player who took their eyes off the road for two seconds
       * and missed the call must still be able to find out why they are being
       * sent somewhere they did not agree to -- and the strikethrough of the
       * old destination says it faster than any wording. */
      var rr = !!G.rerouteFrom;
      shadowText(rr ? 'DEST  *REROUTED' : 'DEST', pad, 126 * scale, 9 * scale,
                 rr ? AMBER : CYAN);
      shadowText(dest, pad, 142 * scale, 10 * scale, rr ? AMBER : WHITE);
      if (rr) {
        /* the old one, struck through, small */
        var oy = 154 * scale;
        shadowText(G.rerouteFrom, pad, oy, 7 * scale, DIM);
        X.strokeStyle = DIM;
        X.lineWidth = Math.max(1, scale);
        X.beginPath();
        X.moveTo(pad, oy - 2 * scale);
        X.lineTo(pad + X.measureText(G.rerouteFrom).width, oy - 2 * scale);
        X.stroke();
      }
    }

    /* THE DIAGNOSIS, briefly, when it changes. The crew have worked out what
     * they actually have, and on a re-route that is usually the REASON for it.
     * Shown low and centre so it does not fight the destination block. */
    if (G.dxToast > 0 && G.rerouteDx) {
      var dxA = Math.min(1, G.dxToast);
      X.globalAlpha = dxA;
      var voice = G.redispatchVoice ? (G.redispatchVoice + '  ·  ') : '';
      shadowText(voice + (G.rerouteDx.worse ? 'DIAGNOSIS UPGRADED'
                                            : 'DIAGNOSIS REVISED'),
                 W / 2, H * 0.30, 9 * scale,
                 G.rerouteDx.worse ? RED : GREEN, 'center');
      shadowText(G.rerouteDx.to, W / 2, H * 0.30 + 16 * scale, 10 * scale,
                 WHITE, 'center');
      if (G.careDest) {
        shadowText('NOW TO  ' + G.careDest, W / 2, H * 0.30 + 32 * scale,
                   9 * scale, AMBER, 'center');
      }
      X.globalAlpha = 1;
    }
    if (nextName) {
      shadowText('NEXT', pad, 164 * scale, 9 * scale, CYAN);
      shadowText(nextName, pad, 180 * scale, 11 * scale, AMBER);
    } else if (dest) {
      /* past the last checkpoint the destination IS the next waypoint, and
       * saying so is better than leaving the slot blank */
      shadowText('NEXT', pad, 164 * scale, 9 * scale, CYAN);
      shadowText('ARRIVAL', pad, 180 * scale, 11 * scale, GREEN);
    }

    /* DISPATCH SEGMENT TREE — multi-leg modules (short tags e.g. HANNEGAN HIGH
     * for Hannegan Pass Road). Decade-neutral: amber/cyan/dim, no era chrome.
     * Shows the whole tree dispatch wants, with the active leg lit. */
    drawDispatchTree(G, scale);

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
    /* No monitor when the rig is empty. Douglas: on a RESPONSE run up to the
     * scene "the patient should not be in the ambulance yet, therefore its
     * condition shouldn't be in the HUD". Showing a vital sign for someone who
     * is still lying in the snow four miles away is worse than showing
     * nothing -- it tells the player they are hurting a person they have not
     * met. The slot carries the mission's purpose instead. */
    if (!G.carrying) {
      shadowText('NO PATIENT ABOARD', bx, by - 8 * scale, 11 * scale, CYAN);
      shadowText('RESPONDING', bx, by + 12 * scale, 14 * scale, AMBER);
      if (G.hits) {
        shadowText('CONTACT x' + G.hits, bx, H - 20 * scale, 10 * scale, RED);
      }
      drawViewToast(G, scale);
      return;
    }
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

    /* HAZMAT / fireball plate — while driving through a spill cloud.
     * UDMH: copyright-style chroma + green cycling border (Vandenberg cloud). */
    drawHazmatLabel(G, scale);

    /* HANNEGAN RUN slot (2026-09-18): the pickup in hand and the count of
     * bandits put down, skull tier only -- G.combat exists only when live */
    if (G.combat && global.AidGame.PHASE && G.phase === global.AidGame.PHASE.PLAYING) {
      /* below the music readout (it sat on the track-name line in the arena probe) */
      var CB = G.combat, cbY = H * 0.635;
      var names = {};
      if (global.AidCombat) for (var ci = 0; ci < global.AidCombat.PICKUPS.length; ci++) names[global.AidCombat.PICKUPS[ci].id] = global.AidCombat.PICKUPS[ci].name;
      var slots = CB.slots || [];
      if (!slots.length) shadowText('NO PICKUP  (Z FIRE  X SELECT  C DROP  H SIREN)', W - 14 * scale, cbY, 8 * scale, 'rgba(200,200,200,0.7)', 'right');
      for (var si = 0; si < slots.length; si++) {
        var isA = si === CB.active;
        shadowText((isA ? '> ' : '  ') + (si + 1) + ' ' + (names[slots[si]] || slots[si]), W - 14 * scale, cbY + si * 12 * scale, isA ? 9.5 * scale : 8 * scale, isA ? AMBER : 'rgba(220,200,140,0.75)', 'right');
      }
      shadowText('BANDITS ' + CB.stats.destroyed + '  RAMS ' + CB.stats.rams, W - 14 * scale, cbY + Math.max(1, slots.length) * 12 * scale + 4 * scale, 9 * scale, RED, 'right');
    }

    // fork prompt — stage forks OR side-road diversions (G.forkPrompt object)
    if (G.phase === global.AidGame.PHASE.PLAYING && G.forkPrompt && !G.forkTaken) {
      var fk = G.forkPrompt;
      if (!fk.leftLabel && G.stage && G.stage.fork) fk = G.stage.fork;
      if (fk && fk.leftLabel) {
        /* Arm highlight: A/D only previews; SPACE commits (v5.58 — no teleport
         * on lane-change taps). */
        var Lcol = (fk.arm === 'left') ? AMBER : CYAN;
        var Rcol = (fk.arm === 'right') ? AMBER : CYAN;
        shadowText('< ' + fk.leftLabel, W * 0.28, H * 0.46, 14 * scale, Lcol, 'center');
        shadowText(fk.rightLabel + ' >', W * 0.72, H * 0.46, 14 * scale, Rcol, 'center');
        shadowText(fk.hint || 'A/D ARM  ·  SPACE TAKE  ·  DRIVE PAST TO STAY',
                   W / 2, H * 0.46 + 18 * scale, 9 * scale, DIM, 'center');
      }
    }

    /* CITY-STREET APPROACH — named path after the exit (manual drive) */
    if (G.phase === global.AidGame.PHASE.PLAYING && G.approach) {
      var apY = H * 0.14;
      var st = String(G.approach.streetName || G.approach.spec &&
                      G.approach.spec.street || 'CITY STREETS').toUpperCase();
      var city = (G.approach.spec && G.approach.spec.city) || '';
      shadowText(city ? (city + '  ·  ' + st) : st,
                 W / 2, apY, 12 * scale, CYAN, 'center');
      shadowText('CITY DRIVE — BAY AHEAD',
                 W / 2, apY + 16 * scale, 8 * scale, DIM, 'center');
    }
    if (G.phase === global.AidGame.PHASE.PLAYING && G.baying) {
      shadowText('EMERGENCY BAY',
                 W / 2, H * 0.14, 13 * scale, AMBER, 'center');
      shadowText('EASE UNDER THE CANOPY',
                 W / 2, H * 0.14 + 16 * scale, 9 * scale, DIM, 'center');
    }

    /* side-road diversion HUD — make it obvious you left the call */
    if (G.phase === global.AidGame.PHASE.PLAYING && G.sideRoad) {
      var ang = G.sideRoad.anger || 0;
      var offCol = ang >= 3 ? RED : (ang >= 2 ? AMBER : CYAN);
      shadowText('OFF MISSION - ' + String(G.sideRoad.name || '').toUpperCase(),
                 W / 2, H * 0.18, 13 * scale, offCol, 'center');
      shadowText(ang >= 2 ? 'U / SPACE  RETURN TO CALL' : 'U OR SPACE TO REJOIN',
                 W / 2, H * 0.18 + 16 * scale, 9 * scale, DIM, 'center');
    }

    /* 4-WAY / hanging red — SPACE to PROCEED once stopped */
    if (G.phase === global.AidGame.PHASE.PLAYING && G.stopZone) {
      var SZ = G.stopZone;
      var szY = H * 0.20;
      if (SZ.phase === 'hold' || SZ.prompt) {
        shadowText(String(SZ.name || '4-WAY') + '  ·  ALL WAY',
                   W / 2, szY, 12 * scale, RED, 'center');
        var blinkP = ((typeof performance !== 'undefined' && performance.now)
          ? performance.now() : 0) * 0.004;
        if (Math.sin(blinkP) > -0.2) {
          shadowText(SZ.prompt || 'SPACE  PROCEED',
                     W / 2, szY + 18 * scale, 14 * scale, AMBER, 'center');
        }
      } else if (SZ.phase === 'approach') {
        shadowText('4-WAY STOP — ' + String(SZ.name || ''),
                   W / 2, szY, 11 * scale, AMBER, 'center');
      }
    }

    drawViewToast(G, scale);
  }

  // ---- screens ---------------------------------------------------------------
  /* `veil` lets a screen sit OVER the live 3D world instead of hiding it.
   * Douglas wants the title screen backed by real gameplay -- Supreme
   * Commander's battle behind the logo -- so the backdrop thins to a wash
   * rather than a wall, and a vignette keeps the centre readable where the
   * title sits. Everything else in the game still calls panel() with no
   * argument and gets the solid backdrop it always had. */
  function panel(title, sub, veil) {
    if (veil) {
      /* a dark wash, heavier at the edges, so the road shows through the
       * middle distance but never fights the text */
      X.fillStyle = 'rgba(4,8,20,0.46)';
      X.fillRect(0, 0, W, H);
      var vg = X.createRadialGradient(W / 2, H * 0.52, H * 0.12,
                                      W / 2, H * 0.52, H * 0.78);
      vg.addColorStop(0, 'rgba(4,8,20,0.30)');
      vg.addColorStop(1, 'rgba(4,8,20,0.86)');
      X.fillStyle = vg;
      X.fillRect(0, 0, W, H);
    } else {
      X.fillStyle = 'rgba(4,8,20,0.92)';
      X.fillRect(0, 0, W, H);
    }
    checkerBand(0, 0, W, 26);
    checkerBand(0, H - 26, W, 26);
    var scale = Math.min(W / 960, H / 600);
    shadowText(title, W / 2, 92 * scale, 26 * scale, AMBER, 'center');
    if (sub) shadowText(sub, W / 2, 122 * scale, 11 * scale, CYAN, 'center');
    return scale;
  }

  /* The chequer band is the one Pole Position visual everyone remembers, and
   * a chequerboard is not anybody's property - it is the flag. */
  function checkerBand(x, y, w, h) {
    var n = Math.ceil(w / h);
    for (var i = 0; i < n; i++) {
      X.fillStyle = (i % 2) ? '#e8e8e8' : '#1a1a1a';
      X.fillRect(x + i * h, y, h, h);
    }
  }

  function drawSplash(t, veil) {
    var scale = panel('GLACIER AID CALL', 'MOUNT BAKER HIGHWAY  ·  SR-542', veil);
    shadowText('MICRO JAM 062  ·  SPEED', W / 2, 176 * scale, 12 * scale, WHITE, 'center');
    // the build, on the glass, read from the one VERSION variable
    var ver = (global.GLACIER_AID_CALL && global.GLACIER_AID_CALL.VERSION) || '?';
    shadowText('v' + ver, W / 2, 196 * scale, 9 * scale, DIM, 'center');
    shadowText('PREPARE TO RESPOND', W / 2, H * 0.52,
               20 * scale, (t * 2 % 2 < 1.2) ? RED : AMBER, 'center');
    shadowText('PRESS  SPACE  TO START', W / 2, H * 0.68, 13 * scale, WHITE, 'center');
    shadowText('H  HOW TO PLAY     C  CREDITS     S  SCORES', W / 2, H * 0.76,
               9 * scale, DIM, 'center');
    shadowText('X  CYCLE SCREENS', W / 2, H * 0.815, 9 * scale, AMBER, 'center');
    shadowText('© 2026 DOUGLAS P. STOOTHOFF', W / 2, H - 46 * scale,
               9 * scale, DIM, 'center');
    shadowText('ORIGINAL CODE, ART & MUSIC  ·  THREE.JS (MIT)', W / 2, H - 32 * scale,
               8 * scale, DIM, 'center');
  }

  /* Glacier's final attract page: its own alpine palette, with the cabinet's
   * existing arcade typeface. The build supplies the figures, never this UI. */
  function drawSourceTally() {
    var tally = global.AidSourceTally;
    var s = Math.min(W / 960, H / 600);
    var ox = (W - 960 * s) / 2, oy = (H - 600 * s) / 2;
    var ice = '#9eeaff', snow = '#eaf7fb', rescue = '#ffc365', mist = '#9ab9ca';
    X.fillStyle = '#071c2b'; X.fillRect(0, 0, W, H);
    X.fillStyle = '#12394c'; X.fillRect(0, oy + 26 * s, W, 7 * s);
    X.fillStyle = ice; X.fillRect(ox + 72 * s, oy + 26 * s, 116 * s, 7 * s);
    X.fillStyle = rescue; X.fillRect(ox + 188 * s, oy + 26 * s, 32 * s, 7 * s);
    function label(value, x, y, size, color, align) {
      text(value, ox + x * s, oy + y * s, size * s, color, align);
    }
    function number(value) { return Number(value || 0).toLocaleString('en-US'); }
    label('THE CODE BEHIND THE CALL', 480, 80, 22, ice, 'center');
    label('GLACIER AID CALL  /  v' + (tally ? tally.version : '?'),
          480, 110, 10, snow, 'center');
    if (!tally) {
      label('SOURCE TALLY UNAVAILABLE', 480, 280, 13, rescue, 'center');
    } else {
      label('LANGUAGE', 100, 156, 11, mist);
      label('LINES', 695, 156, 11, mist, 'right');
      label('FILES', 854, 156, 11, mist, 'right');
      var rowH = Math.min(27, 270 / Math.max(1, tally.rows.length));
      tally.rows.forEach(function (row, i) {
        var y = 188 + i * rowH;
        if (!(i % 2)) {
          X.fillStyle = '#0e2b3d';
          X.fillRect(ox + 85 * s, oy + (y - 16) * s, 790 * s, rowH * s);
        }
        label(row.language, 100, y, 12, snow);
        label(number(row.lines), 695, y, 13, ice, 'right');
        label(number(row.files), 854, y, 11, mist, 'right');
      });
      label('TOTAL SOURCE', 100, 474, 14, rescue);
      label(number(tally.sourceLines), 695, 474, 16, rescue, 'right');
      label(number(tally.files), 854, 474, 12, rescue, 'right');
      label('GAME, DESKTOP, UE SOURCE & BUILD TOOLS', 480, 505, 9, snow, 'center');
      label('Physical lines, including comments and blanks.', 480, 524, 8, mist, 'center');
      label('HTML/CSS shown separately; vendors and copied kernel excluded.',
            480, 541, 8, mist, 'center');
    }
    label('X  TITLE     SPACE / ESC  RETURN', 480, 578, 10, ice, 'center');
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
      'T .............. U-TURN (COMMIT)',
      'O .............. FORK: HOLD = AWAY FROM CARE',
      'U .............. UNITS (MENUS)',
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
      'THE RIG ALL CHANGE WITH IT.',
      '',
      'THIRTEEN STAGES RUN: MOUNT BAKER,',
      'SR-9 BOTH WAYS, SR-20, I-5 NORTH',
      'AND SOUTH, THE FERNDALE CONNECTORS,',
      'AND FOUR CANADIAN RUNS.'
    ] },
    { t: 'THE DISPATCH', l: [
      'AT SELECT, C CYCLES THE CALL.',
      '',
      "  DISPATCHER'S CHOICE  ROLLED FROM THE SEED.",
      '  OR PICK ONE OF TEN RUNS BY HAND.',
      '',
      'THE SAME SEED ALWAYS ROLLS THE SAME CALL,',
      'SO A RUN CAN BE REPEATED EXACTLY.',
      '',
      'WHERE THEY GO',
      '  ST JOSEPH ......... BELLINGHAM',
      '  UNITED GENERAL .... SEDRO-WOOLLEY',
      '  HARBORVIEW ........ SEATTLE, 90 MILES',
      '  VANCOUVER GENERAL . ACROSS THE LINE',
      '  THE GLACIER L.Z. .. THE HELICOPTER TAKES THEM',
      '',
      'MOST CALLS STAY IN THE VALLEY. A FEW',
      'BECOME LONG HAULS. RARELY, ONE CROSSES',
      'THE BORDER. HOW YOU GET THERE IS YOURS -',
      'EVERY GROUND ROUTE IS OPEN, AND THE',
      'FORKS DECIDE WHICH ONE.'
    ] },
    { t: 'RESPOND, THEN CARRY', l: [
      'SOME CALLS START WITH AN EMPTY RIG.',
      '',
      'YOU DRIVE UP TO THE SCENE WITH NOBODY',
      'IN THE BACK. THERE IS NO MONITOR AND NO',
      'PATIENT TO LOSE, SO THE CORNERS ARE FREE.',
      'DRIVE IT LIKE YOU STOLE IT.',
      '',
      'AT THE SCENE THE RUN DOES NOT END.',
      '',
      '  THE PATIENT COMES ABOARD',
      '  YOU TURN AROUND',
      '  THE CLOCK RE-ARMS FOR THE WAY BACK',
      '  THE MONITOR COMES ALIVE',
      '',
      'AND NOW EVERY CORNER COSTS SOMETHING.',
      'THAT TURN IS THE WHOLE GAME.',
      '',
      'RARELY THE CALL ENDS AT THE SCENE -',
      'NOT TRANSPORTED, CANCELLED, OR TAKEN BY',
      'ANOTHER UNIT. THE RADIO WILL SAY WHY.'
    ] },
    { t: 'THE RADIO LIES', l: [
      'DISPATCH CHANGES ITS MIND.',
      '',
      'MID-RUN, WITH A PATIENT ABOARD, THE',
      'DESTINATION CAN CHANGE. A BED CLOSES,',
      'A TRAUMA BAY FILLS, OR THE CREW WORK',
      'OUT THAT IT IS WORSE THAN THEY CALLED',
      'IT IN AS.',
      '',
      'THE DIAGNOSIS MOVES WITH IT. YOU LEAVE',
      'THE SCENE WITH A SYMPTOM AND ARRIVE',
      'WITH A DIAGNOSIS - AND A WORSE ONE',
      'SENDS YOU FURTHER UP THE CHAIN.',
      '',
      'A LONGER HAUL BUYS YOU THE TIME FOR IT.',
      'A SHORTER ONE IS SIMPLY GOOD NEWS.',
      '',
      'THE DEST PANEL FLAGS IT AND STRIKES',
      'OUT WHERE YOU WERE GOING.'
    ] },
    { t: 'HOW OFTEN IT LIES', l: [
      'THAT DEPENDS ENTIRELY ON THE',
      'DIFFICULTY, BECAUSE THE RADIO IS PART',
      'OF THE REALISM AND NOT PART OF THE',
      'PUNISHMENT.',
      '',
      '  ROOKIE .... NEVER. LEARN THE ROAD.',
      '  NORMAL .... ABOUT ONE RUN IN SEVEN',
      '  VETERAN ... ABOUT ONE IN THREE',
      '  ARCADE .... MOST RUNS',
      '',
      'NEVER MORE THAN ONCE PER LEG. BEING',
      'REDIRECTED TWICE IS NOT A DECISION,',
      'IT IS NOISE.',
      '',
      'AND IT WILL NEVER SEND A PATIENT BACK',
      'TO THE SCENE. THAT RULE IS ABSOLUTE.'
    ] },
    { t: 'FORKS', l: [
      'THE ROAD SPLITS SEVEN TIMES.',
      '',
      'A SIGN AND A CALL WARN YOU ABOUT',
      '300 M OUT. TAP LEFT OR RIGHT.',
      'DO NOTHING AND YOU CARRY STRAIGHT ON,',
      'WHICH IS ALSO A CHOICE.',
      '',
      'ON SR-542, WESTBOUND',
      '  MP 21  SR-9 SOUTH  UNITED GENERAL',
      '         OR STAY WEST FOR ST JOSEPH',
      "  MP 15  NUGENT'S CORNER",
      '         SR-9 NORTH FOR CANADA,',
      '         OR STAY WEST FOR BELLINGHAM'
    ] },
    { t: 'FORKS  2', l: [
      'ON SR-9 NORTHBOUND, THREE MORE',
      '',
      '  AXTON ROAD ... WEST TO I-5',
      '  SR-546 ....... WEST TO LYNDEN',
      '  POLE ROAD .... WEST TO I-5,',
      '                 OR NORTH TO SUMAS',
      '',
      'AND AT EITHER I-5 ON-RAMP',
      '',
      '  NORTH ........ CANADA, PEACE ARCH,',
      '                 MASSEY TUNNEL, VGH',
      '  SOUTH ........ SEATTLE, HARBORVIEW',
      '',
      'THAT LAST ONE IS 90 MILES EITHER WAY.',
      'CHOOSE IT ON PURPOSE.'
    ] },
    { t: 'TWO WAYS TO CANADA', l: [
      'THE BORDER CAN BE REACHED FOUR WAYS,',
      'AND THE DISPATCHER DOES NOT MIND',
      'WHICH ONE YOU PICK.',
      '',
      '  SUMAS ........ SR-9 ALL THE WAY',
      '                 NORTH. OPEN 24 HOURS.',
      '  LYNDEN ....... SR-546 WEST ACROSS',
      '                 THE DAIRY FLATS.',
      '                 NOT OPEN ALL NIGHT.',
      '  PEACE ARCH ... WEST TO I-5, THEN',
      '                 NORTH. THE FAST ONE.',
      '  I-5 SOUTH .... THE WRONG WAY, IF',
      '                 SEATTLE IS THE CALL.',
      '',
      'ALL OF THEM ARE DRIVABLE NOW.'
    ] }
  ];

  function drawHowTo(page) {
    var scale = panel('HOW TO PLAY',
                      'PAGE ' + (page + 1) + ' OF ' + HOWTO_PAGES.length);
    var P = HOWTO_PAGES[page % HOWTO_PAGES.length];
    shadowText(P.t, W / 2, 172 * scale, 16 * scale, WHITE, 'center');
    /* Sized so the LONGEST page still clears the key hint along the bottom.
     * harness_text.mjs measures every string's box; at 20 px of leading from
     * y=210 the new RESPOND THEN CARRY page ran into it by 8 px. Same
     * treatment the credits pages got. */
    var y = 198 * scale;
    for (var i = 0; i < P.l.length; i++) {
      shadowText(P.l[i], W * 0.18, y, 10 * scale, P.l[i] ? CYAN : DIM);
      y += 17 * scale;
    }
    shadowText('LEFT / RIGHT  PAGE      SPACE  BACK', W / 2, H - 52 * scale,
               10 * scale, DIM, 'center');
  }

  /* CREDITS / TECH pages.
   *
   * SPLASH_AND_CREDITS_PLAYBOOK forbids methodology on the glass, and that
   * rule stands - no influence shopping lists, no "remounted / design energy /
   * non-infringing" language, none of it.
   *
   * These pages are a different thing and are allowed for a concrete reason:
   * the road geometry is OpenStreetMap, and **ODbL requires attribution**.
   * USGS and WSDOT are public data that should be credited as a matter of
   * plain honesty. And a jam showrunner has a legitimate interest in knowing
   * what was built versus what was fetched.
   *
   * So: facts, sources, licences and a toolchain line. Dry. No adjectives
   * about our own cleverness.
   */
  var CREDIT_PAGES = [
    { t: 'CREDITS', l: [
      'GLACIER AID CALL',
      'MADE FOR MICRO JAM 062 - SPEED',
      '',
      'DESIGN, CODE, ART, MUSIC',
      '   DOUGLAS P. STOOTHOFF',
      '',
      'TITLE THEME',
      '   SEMPITERNAL SKID CANTICLE',
      '',
      '(C) 2026 DOUGLAS P. STOOTHOFF',
      'ORIGINAL WORK FOR THIS JAM.'
    ] },
    { t: 'DATA SOURCES', l: [
      'THE ROAD IS NOT INVENTED.',
      '',
      'ROAD CENTRELINE',
      '   (C) OPENSTREETMAP CONTRIBUTORS',
      '   OPEN DATABASE LICENCE (ODbL)',
      '',
      'TERRAIN, UNITED STATES',
      '   USGS 3DEP LIDAR VIA',
      '   THE NATIONAL MAP - PUBLIC DOMAIN',
      '',
      'POSTED SPEED LIMITS',
      '   WSDOT PUBLIC GIS',
      '',
      'SR-542 ARTIST POINT TO BELLINGHAM',
      '   92.86 KM · 1533 M TO 31 M',
      '   TIGHTEST BEND 27 M RADIUS'
    ] },
    { t: 'AT THE SCENE', l: [
      'YOU WILL SEE IT BEFORE THE HUD',
      'TELLS YOU ANYTHING.',
      '',
      'FUSEES - THE STICK FLARES - ARE LAID',
      'IN A TAPER LEADING TRAFFIC AWAY. THEY',
      'BURN MAGENTA, WHICH IS WHAT STRONTIUM',
      'ACTUALLY BURNS, AND ON SNOW THEY POOL',
      'PINK ON WHITE.',
      '',
      'A CREW IS SETTING THEM OUT.',
      '',
      'AN ENGINE IS USUALLY ALREADY THERE,',
      'PARKED ACROSS THE LANE AS A BLOCKER.',
      'UP HERE THE VOLUNTEERS LIVE MINUTES',
      'AWAY AND YOU ARE HALF AN HOUR DOWN',
      'THE VALLEY. THEY BEAT YOU.',
      '',
      'FIRE IS RARE. UNDER ONE CALL IN TEN.'
    ] },
    { t: 'THE WEATHER BITES', l: [
      'IT IS NOT SCENERY. IT IS PHYSICS.',
      '',
      'RAIN ...... HISS, THEN HARD PATTER ON',
      '            THE GLASS. HEAVY RAIN',
      '            SQUALLS SHOVE THE BOX',
      '            SIDEWAYS. HOLD IT.',
      'SNOW ...... ABOVE THE SNOW LINE, WHICH',
      '            MOVES WITH THE MONTH.',
      'FLOOD ..... NOV TO FEB, BELOW MP 22.',
      '            THE WATER TAKES YOUR SPEED',
      '            WHETHER YOU ASKED OR NOT.',
      'CUTOFF .... 542 MAPLE FALLS / GLACIER.',
      'PRAIRIE ... SUMAS OVERFLOW INTO ABBY.',
      'BLOW ...... OCTOBER TIMBER, NOT WATER.',
      'SLIDE ..... I-5 SOUTH OF BELLINGHAM.',
      'PR CUTOFF . EXCLAVE LINE DEAD - HOLD.',
      'BLACK ICE . THE SHOULDER SEASONS, LOW',
      '            DOWN. DARKER THAN THE ROAD.',
      'SHEET ICE . MID-WINTER, UP HIGH.',
      '            PALE. YOU CAN SEE IT.',
      '',
      'THUNDER IS RARE HERE - BUT NOT ON',
      'THE MOUNTAIN IN SUMMER.'
    ] },
    { t: 'CROSSING THE 49TH', l: [
      'USGS LIDAR STOPS AT THE BORDER.',
      'THE VANCOUVER RUNS CROSS IT.',
      '',
      'SO NORTH OF THE LINE THE GROUND',
      'COMES FROM CANADA\'S OWN SURVEY:',
      '',
      '   CDEM - CANADIAN DIGITAL',
      '   ELEVATION MODEL',
      '   NATURAL RESOURCES CANADA',
      '',
      'NOT A SUBSTITUTE. NOT INVENTED.',
      'THE SAME NATIONAL PUBLIC-DOMAIN',
      'DATA, DELIVERED AS TILES.',
      '',
      'EVERY QUERY IS SPLIT AT 48.997 N',
      'AND SENT TO THE BETTER SOURCE.',
      '',
      'WHERE THEY OVERLAP THEY AGREE:',
      '   ARTIST POINT  1528.5 / 1530.2 M',
      '   BELLINGHAM      22.2 /   22.3 M',
      '',
      'TWO NATIONAL SURVEYS, UNDER 2 M.'
    ] },
    { t: 'HOW IT RUNS', l: [
      'THE ARITHMETIC IS ONE C FILE.',
      '',
      'AID_KERNEL.C COMPILES FOUR WAYS:',
      '   CLANG   -> WEBASSEMBLY  (THIS PAGE)',
      '   CLANG   -> NATIVE RENDERER',
      '   MSVC    -> UNREAL ENGINE 5',
      '   GCC     -> PARITY BATTERY',
      '',
      'IT OWNS THE HANDLING, THE PATIENT',
      'MODEL, THE GEARBOXES, THE TRAFFIC',
      'AND THE SCORING. ONE TRUTH.',
      '',
      'RUNTIME   THREE.JS (MIT)',
      'TYPEFACE  PRESS START 2P (OFL)',
      'BOTH SHIP LOCALLY. NO CDN.'
    ] },
    /* Standing rule from here on: every debug key is listed here. A hidden
     * cheat a jam runner stumbles onto looks like a bug; a documented one
     * looks like a tool. */
    { t: 'THE MUSIC', l: [
      'EVERY TRACK IS DOUGLAS P. STOOTHOFF.',
      'SIXTY-NINE OF THEM SHIP INSIDE THIS GAME.',
      '',
      'TITLE THEME',
      '   SEMPITERNAL SKID CANTICLE',
      '',
      'IN GAMEPLAY',
      '   THE NOTE BUTTON, LOWER RIGHT ... SHUFFLE',
      '   THE TWO SLIDERS BESIDE IT ..... MUSIC / SFX',
      '   THE TRACK NAME APPEARS BRIEFLY',
      '   AFTER EACH SHUFFLE, WITH LINKS',
      '',
      'THE FULL JUKEBOX',
      '   J .............. OPEN / CLOSE',
      '   [  ] ........... PREVIOUS / NEXT',
      '   THE LIST IS BROWSABLE - ALL 65',
      '   CATALOGUE TRACKS BY TITLE AND ALBUM',
      '',
      'NOTHING STREAMS. NOTHING PHONES HOME.',
      'THE WHOLE CATALOGUE IS IN THE ZIP.'
    ] },
    { t: 'HOW THIS WAS MADE', l: [
      'FOR THE JAM SHOWRUNNERS.',
      '',
      'THE ROAD IS NOT DRAWN. IT IS SURVEYED.',
      '',
      'TERRAIN',
      '  USGS 3DEP LIDAR, SAMPLED PER STATION',
      '  NRCAN CDEM NORTH OF THE BORDER',
      '  108,660 POINTS ON THE I-5 RUN ALONE',
      '',
      'GEOMETRY',
      '  OPENSTREETMAP CENTRELINES (ODbL)',
      '  DIJKSTRA OVER THE REAL NODE GRAPH',
      '  BRIDGES FROM THE OSM BRIDGE TAG',
      '',
      'SIGNAGE AND LIMITS',
      '  WSDOT STATE HIGHWAY LOG - MILEPOSTS',
      '  WSDOT INTERSTATE EXIT NUMBERS',
      '  BC MOTI - KILOMETRE EXIT NUMBERING',
      '  MUTCD AND TAC MUTCDC FOR SIGN FORM'
    ] },
    { t: 'HOW THIS WAS MADE  2', l: [
      'EVERY SIGN IS DRAWN FROM ITS OWN',
      'GEOMETRY - NEVER PHOTOGRAPHED. A SIGN',
      'FACE IS A GOVERNMENT LAYOUT; RENDERING',
      'ONE FROM ITS SHAPE INFRINGES NOTHING.',
      '',
      'NO BUSINESS IS NAMED OR BRANDED.',
      'PLACES APPEAR AS ARCHETYPES ONLY.',
      '',
      'ALL MUSIC IS THE AUTHOR OWN WORK.',
      '',
      'ONE C KERNEL RUNS THE ARITHMETIC AND',
      'COMPILES FOUR WAYS - WASM, NATIVE, UE5,',
      'AND A SELF-TEST. A JAVASCRIPT TWIN IS',
      'CHECKED AGAINST IT EVERY BUILD.',
      '',
      'NINE TEST HARNESSES, OVER A THOUSAND',
      'ASSERTIONS, MUST PASS BEFORE A ZIP IS',
      'ALLOWED TO EXIST.',
      '',
      'CONFIDENCE IS LABELLED THROUGHOUT.',
      'NOTHING INVENTED IS SHOWN AS RECORD.'
    ] },
    { t: 'WHAT IS BORROWED', l: [
      'AN HONEST NOTE, FOR THE SHOWRUNNERS',
      'AND FOR THE AUTHOR IN A MONTH.',
      '',
      'MOST OF THIS GAME IS SURVEYED. SIX',
      'STAGES ARE NOT - THEY RUN ON ANOTHER',
      "ROAD'S GEOMETRY WHILE THEIR OWN IS",
      'BUILT.',
      '',
      '  EVERSON NORTH ..... RUNS ON SR-9',
      '  SUMAS NORTH ....... RUNS ON SR-9',
      '  LYNDEN WEST ....... RUNS ON SR-20',
      '  AXTON ROAD WEST ... RUNS ON SR-20',
      '  POLE ROAD WEST .... RUNS ON SR-20',
      '  I-5 NORTH ......... RUNS ON I-5',
      '',
      'THE ROUTES, THE PLACES, THE FORKS AND',
      'THE TWO BORDER CROSSINGS ARE REAL.',
      'THE CURVES UNDER THEM ARE NOT.'
    ] },
    { t: 'WHAT IS BORROWED  2', l: [
      'THESE STAGES HAVE NO SCENERY YET.',
      'NO EVERSON, NO BORDER STATION, NO',
      'DAIRY GRID, NO FERNDALE. THEY WILL',
      'FEEL BARE, AND THAT IS WHY THIS PAGE',
      'EXISTS RATHER THAN A QUIET HOPE THAT',
      'NOBODY NOTICES.',
      '',
      'TO FLESH THEM OUT, IN ORDER',
      '  1  OVERPASS PULL FOR SR-9 NORTH,',
      '     SR-544, SR-546, SR-539',
      '  2  3DEP DRAPE, SAME PIPELINE',
      '  3  DROP THE ALIAS ENTRIES',
      '  4  THEN THE SCENERY',
      '',
      'THE DEBT IS ONE TABLE IN TRACK.JS.',
      'A TEST ASSERTS EVERY BORROWED STAGE',
      'STILL POINTS AT A ROAD THAT EXISTS.'
    ] },
    { t: 'COMMAND REFERENCE', l: [
      'DRIVING',
      '   UP / W ......... THROTTLE',
      '   DOWN / S ....... BRAKE',
      '   LEFT / RIGHT ... STEER',
      '   U .............. mph / km/h',
      '   P  OR  ESC ..... PAUSE  /  RESUME',
      '',
      'MUSIC',
      '   J .............. JUKEBOX PANEL',
      '   [  ] ........... PREV / NEXT TRACK',
      '   SHIFT + M ...... SHUFFLE',
      '',
      'VIEWS - LIKE A FLIGHT SIM',
      '   V .............. NEXT VIEW',
      '   SHIFT + V ...... PREVIOUS VIEW',
      '   R .............. REAR-VIEW INSET',
      '   1 .............. CHASE   (DEFAULT)',
      '   2 .............. CHASE FAR',
      '   3 .............. BUMPER',
      '   4 .............. COCKPIT',
      '   5 .............. REAR',
      '   6 .............. TRACKSIDE'
    ] },
    { t: 'COMMAND REFERENCE  2', l: [
      'ATTRACT',
      '   X .............. CYCLE SCREENS',
      '   H .............. HOW TO PLAY',
      '   C .............. CREDITS',
      '   S .............. SCORES',
      '',
      'SELECT',
      '   UP/DOWN ........ DECADE',
      '   LEFT/RIGHT ..... RIG',
      '   M .............. SEASON',
      '   C .............. CHOOSE THE CALL',
      '   D .............. DIFFICULTY',
      '   T .............. TIME OF DAY (3 HR STEPS)',
      '   A .............. MANUAL FLIGHT ON / OFF',
      '   R .............. RE-ROLL CALL',
      '',
      'INITIALS',
      '   UP/DOWN ........ CHARACTER',
      '   LEFT/RIGHT ..... POSITION',
      '   FULL SET: A-Z 0-9 SYMBOLS SPACE',
      ''
    ] },
    /* A key the player cannot discover may as well not exist -- the standing
     * rule for this project. The flight controls are Douglas's own spec and
     * the cyclic being ONE axis through the hover is the part that needs
     * saying out loud, because there is no brake on a helicopter. */
    { t: 'COMMAND REFERENCE  4', l: [
      'FLIGHT - ARMED WITH A ON SELECT',
      '   UP ............. CYCLIC FORWARD',
      '   DOWN ........... CYCLIC AFT',
      '   LEFT/RIGHT ..... PEDAL / YAW',
      '   W .............. COLLECTIVE UP - CLIMB',
      '   S .............. COLLECTIVE DOWN - DESCEND',
      '   P OR ESC ....... PAUSE',
      '',
      'ONE CYCLIC AXIS. FORWARD THROUGH THE',
      'HOVER INTO REARWARD FLIGHT. THERE IS',
      'NO BRAKE ON A HELICOPTER.',
      '',
      'DESCENDING FAST AND SLOW AT THE SAME',
      'TIME PUTS YOU IN YOUR OWN DOWNWASH.',
      'MORE COLLECTIVE MAKES IT WORSE.',
      'FLY FORWARD OUT OF IT.',
      '',
      'PUT IT DOWN UNDER 2 M/S AND UNDER',
      '10 KNOTS OR THE PATIENT FEELS IT.'
    ] },
    { t: 'THE LAST MILE', l: [
      'A HOSPITAL IS NOT ON A FREEWAY.',
      '',
      'THE RUN IN IS SHEPHERDED OFF THE',
      'ROAD YOU ARE ON AND INTO THE CITY:',
      '',
      '   THE EXIT ...... SIGNED, THEN TAKEN',
      '                   FOR YOU ON RAILS',
      '   THE RAMP ...... CURVED AS THE REAL',
      '                   ONE IS. A LOOP IS',
      '                   TIGHTER THAN A',
      '                   FLYOVER AND FEELS IT',
      '   THE TERMINAL .. A STOP AT THE BOTTOM',
      '   THE STREETS ... 25 MPH. KERBS,',
      '                   SIGNALS, CROSSWALKS,',
      '                   PARKED CARS',
      '   THE ENTRANCE .. UNDER THE CANOPY',
      '',
      'WHERE A ROAD HAS NO RAMP IT SAYS SO',
      'AND SIMPLY STEPS DOWN TO CITY SPEED.',
      '',
      'JOINING A FREEWAY RUNS THE SAME WAY',
      'IN REVERSE, UP THE ON-RAMP.'
    ] },
    { t: 'COMMAND REFERENCE  3', l: [
      'DEBUG - NOT USED FOR SCORING',
      '   F6 ............. WRITE LEG LOG',
      '   F7 ............. DISPATCH SQUELCH (ERA)',
      '   F8 ............. RESET HIGH SCORES',
      '   F9 ............. FREEZE CLOCK',
      '   F10 ............ CYCLE DIFFICULTY',
      '   ` OR / ......... SLEW 5 MILES AHEAD',
      '',
      'SLEW JUMPS YOU FIVE MILES DOWN THE',
      'ROAD WITHOUT ADVANCING THE CLOCK, SO A',
      'NINETY-MILE RUN CAN BE INSPECTED WITHOUT',
      'DRIVING ALL OF IT. IT STOPS AT THE GOAL.',
      'ANY RUN THAT USES IT IS MARKED.'
    ] },
    { t: 'THE ERAS', l: [
      'PICK A DECADE AND THE WORLD',
      'CHANGES WITH IT.',
      '',
      'POLE HEADS      10 DESIGNS',
      'AMBULANCES      3 PER DECADE',
      'GEARBOXES       4 TO 10 SPEEDS',
      'CENTRE LINE     WHITE BEFORE 1971',
      'POSTED LIMITS   INCL. THE 55',
      '',
      'THE POLE NUMBERS ARE CALIBRATED',
      'TO N 32/15, THE POLE BETWEEN THE',
      'GLACIER POST OFFICE AND THE HALL.'
    ] }
  ];

  /* The comparative table - twenty-four rigs, the way a road test annual runs
   * its data pages. The point it makes is real: a modern Type I has about
   * three and a half times the drag area of a 1950s professional car, which is
   * why the old rig is faster flat out despite having less of everything else. */
  /* --- THE ROTARY-WING PAGE ------------------------------------------------
   *
   * Douglas: "make a splash page that just for fun lists all the choppers'
   * Road & Track stats -- except like Jane's Aircraft, but for the SAR
   * choppers of both USA and Canadian makes, so the player knows the top
   * speeds they can go when flying them."
   *
   * Air missions are not selectable yet, so this is the shop window for a
   * feature the player cannot reach -- which is exactly the right time to show
   * it. Archetype names only, no operator liveries.
   *
   * FIGURES ARE APPROXIMATE and the page says so on its face. Douglas cannot
   * check these himself, so they must not be dressed up as certified. Cruise
   * is in knots because that is the unit these machines are actually flown in;
   * the metric column converts to km/h for the players who chose it.
   */
  var AIRCRAFT = [
    // era, service, type, cruise kt, shp, crew note
    ['1950s', 'US', 'PISTON LIGHT / BUBBLE',      75,  '1 x 260',  'LATTICE TAIL, LITTER PANNIERS'],
    ['1970s', 'US', 'TURBINE SINGLE',            110,  '1 x 420',  'THE TURBINE ERA BEGINS'],
    ['1980s', 'US', 'TWIN EMS / CLAMSHELL',      135,  '2 x 570',  'REAR DOORS - LITTER LOADS STRAIGHT IN'],
    ['2000s', 'US', 'LIGHT TWIN / FENESTRON',    135,  '2 x 630',  'SHROUDED TAIL FAN, GLASS COCKPIT'],
    ['2000s', 'USN', 'NAVY SAR MEDIUM',          145,  '2 x 1900', 'HOIST ~600 LB - NAS WHIDBEY'],
    ['2000s', 'USCG', 'COAST GUARD SAR',         120,  '2 x 730',  'FENESTRON - AS PORT ANGELES'],
    ['1960s', 'CAN', 'TANDEM ROTOR SAR',         130,  '2 x 1500', 'NO TAIL ROTOR - TWO BIG DISCS'],
    ['2000s', 'CAN', 'THREE-ENGINE SAR HEAVY',   150,  '3 x 2000', 'REAR RAMP, LONG RANGE - CFB COMOX'],
    ['1970s', 'CAN', 'UTILITY TWIN',             100,  '2 x 900',  'THE BC MOUNTAIN WORKHORSE'],
    ['1980s', 'CAN', 'MEDIUM TWIN AIR AMB',      145,  '2 x 960',  'LONGLINE / HETS CAPABLE']
  ];

  function drawAirTable(metric) {
    var scale = panel('ROTARY WING DATA',
      metric ? 'SAR AND AIR AMBULANCE - METRIC' : 'SAR AND AIR AMBULANCE - KNOTS');
    /* Pole Position keeps the unit lowercase even in an all-caps header --
     * Douglas: "kmh and km/h are always lowercase". */
    var hdr = ['ERA', 'SVC', 'TYPE', metric ? 'km/h' : 'CRUISE', 'SHP'];
    var cols = [0.05, 0.13, 0.21, 0.56, 0.68];
    var y = 162 * scale;
    for (var h = 0; h < hdr.length; h++) {
      shadowText(hdr[h], W * cols[h], y, 8 * scale, AMBER);
    }
    y += 14 * scale;
    for (var i = 0; i < AIRCRAFT.length; i++) {
      var a = AIRCRAFT[i];
      var spd = metric ? Math.round(a[3] * 1.852) : a[3];
      shadowText(a[0], W * cols[0], y, 7 * scale, CYAN);
      shadowText(a[1], W * cols[1], y, 7 * scale,
                 a[1] === 'CAN' ? GREEN : WHITE);
      shadowText(a[2], W * cols[2], y, 7 * scale, WHITE);
      shadowText(String(spd), W * cols[3], y, 7 * scale, AMBER);
      shadowText(a[4], W * cols[4], y, 7 * scale, DIM);
      y += 11 * scale;
      shadowText(a[5], W * cols[2], y, 6 * scale, DIM);
      y += 13 * scale;
    }
    y += 6 * scale;
    shadowText('FIGURES APPROXIMATE. TYPES ARE ARCHETYPES, NOT MODELS -',
               W * 0.05, y, 7 * scale, DIM);
    shadowText('NO OPERATOR NAMES, LIVERIES OR REGISTRATIONS.',
               W * 0.05, y + 11 * scale, 7 * scale, DIM);
    shadowText('CIVILIAN HELICOPTER EMS DID NOT REACH THIS VALLEY',
               W * 0.05, y + 26 * scale, 7 * scale, RED);
    shadowText('UNTIL ABOUT 1980. THE EARLY ERAS DRIVE.',
               W * 0.05, y + 37 * scale, 7 * scale, RED);
    shadowText('X / LEFT / RIGHT  PAGE      SPACE  BACK',
               W / 2, H - 46 * scale, 9 * scale, DIM, 'center');
  }

  function drawSpecTable(metric) {
    var scale = panel('ROAD TEST DATA', (metric ? 'EVERY RIG, EVERY DECADE - METRIC' : 'EVERY RIG, EVERY DECADE - IMPERIAL'));
    var specs = global.AidEra.allSpecs(metric);
    var hdr = ['DECADE', 'RIG', metric ? 'km/h' : 'TOP', 'CdA', 'SKID', metric ? '100-0' : '60-0'];
    var cols = [0.05, 0.15, 0.44, 0.55, 0.68, 0.80];
    var y = 168 * scale;
    for (var h = 0; h < hdr.length; h++) {
      shadowText(hdr[h], W * cols[h], y, 8 * scale, AMBER);
    }
    y += 14 * scale;
    var best = null, worst = null;
    for (var i = 0; i < specs.length; i++) {
      var s = specs[i];
      if (!best || s.cda < best.cda) best = s;
      if (!worst || s.cda > worst.cda) worst = s;
      var c = (i % 3 === 0) ? WHITE : DIM;
      shadowText(i % 3 === 0 ? s.era : '', W * cols[0], y, 7.5 * scale, CYAN);
      shadowText(s.name.slice(0, 16), W * cols[1], y, 7.5 * scale, c);
      shadowText((metric ? s.topKmh : s.topMph).toFixed(0), W * cols[2], y, 7.5 * scale, c);
      shadowText(s.cda.toFixed(2), W * cols[3], y, 7.5 * scale, c);
      shadowText(s.skidpad.toFixed(2), W * cols[4], y, 7.5 * scale, c);
      shadowText(metric ? (Math.round(s.brakeM * 2.78) + 'M') : (Math.round(s.brakeFt) + 'FT'), W * cols[5], y, 7.5 * scale, c);
      y += 11.5 * scale;
    }
    if (best && worst) {
      shadowText('LOWEST DRAG AREA  ' + best.era + ' ' + best.name +
                 '  ' + best.cda.toFixed(2) + ' M2',
                 W * 0.05, y + 14 * scale, 7.5 * scale, CYAN);
      shadowText('HIGHEST           ' + worst.era + ' ' + worst.name +
                 '  ' + worst.cda.toFixed(2) + ' M2',
                 W * 0.05, y + 25 * scale, 7.5 * scale, CYAN);
      shadowText('A MODERN BOX PUNCHES A HOLE ' +
                 (worst.cda / best.cda).toFixed(1) + 'x THE SIZE.',
                 W * 0.05, y + 38 * scale, 8 * scale, AMBER);
    }
    shadowText('X / LEFT / RIGHT  PAGE      SPACE  BACK',
               W / 2, H - 30 * scale, 9 * scale, DIM, 'center');
  }

  /* THE DEDICATION.
   *
   * Douglas: "put a splash screen in at the end of the sequence right before
   * you get back to the title screen -- DEDICATED TO THE BRAVE MEN AND WOMEN
   * OF THE EMS/FIRE/POLICE/SEARCH & RESCUE SERVICES OF WASHINGTON STATE AND
   * BRITISH COLUMBIA."
   *
   * Last page of the rotation, and deliberately unlike every other screen in
   * the game: no panel chrome, no checkerboard, no page counter, no key hints.
   * Just the words on black, centred, held. It is the last thing before the
   * title comes back and it should feel like the last thing.
   *
   * This game is about carrying someone down a mountain in the dark. The
   * people who do that for real get a page to themselves with nothing else on
   * it. */
  /* --- THE DEDICATION -------------------------------------------------------
   *
   * Last page of the attract rotation, immediately before the title returns.
   * Deliberately unlike every other screen: no panel chrome, no checkerboard,
   * no page counter, no key hints. Large letters on black.
   *
   * Douglas also asked for "the animation of loading the patient into the
   * helicopter nicely in there repeating, and other loading scenes into
   * vehicles in a random cycling."
   *
   * So beneath the words a small silhouette vignette plays: two crew carry a
   * loaded stretcher to a waiting vehicle and load it, then the scene changes.
   * Drawn as flat black-on-amber shapes -- the same register as the rest of
   * the game's signage, and it keeps all the weight on the text above it.
   *
   * This game is about carrying someone down a mountain in the dark. The
   * people who do that for real get the last screen, and they get it big.
   */
  function dedicationScene(cx, cy, sc, kind, ph) {
    /* ph runs 0..1: the crew walk in, load, and the vehicle departs */
    var walk = Math.min(1, ph / 0.55);
    var load = Math.max(0, Math.min(1, (ph - 0.55) / 0.25));
    var away = Math.max(0, (ph - 0.86) / 0.14);

    X.save();
    X.translate(cx, cy);
    X.scale(sc, sc);
    X.fillStyle = 'rgba(242,178,28,0.42)';
    X.strokeStyle = 'rgba(242,178,28,0.42)';
    X.lineWidth = 2.6;

    /* the vehicle, drifting off at the end */
    X.save();
    X.translate(66 + away * 150, -away * (kind === 0 ? 60 : 0));
    if (kind === 0) {
      /* helicopter: cabin, boom, skids, and a rotor disc that turns */
      X.fillRect(-30, -20, 46, 24);
      X.fillRect(14, -14, 40, 7);
      X.fillRect(48, -26, 5, 16);
      X.fillRect(-32, 6, 54, 3);
      X.beginPath(); X.moveTo(-24, 4); X.lineTo(-28, 6); X.stroke();
      X.beginPath(); X.moveTo(10, 4); X.lineTo(14, 6); X.stroke();
      var rot = ph * 34;
      X.beginPath();
      X.ellipse(-6, -24, 52, 5 + 4 * Math.abs(Math.cos(rot)), 0, 0, Math.PI * 2);
      X.stroke();
      X.fillRect(-8, -26, 4, 6);
    } else if (kind === 1) {
      /* box ambulance, rear doors open */
      X.fillRect(-34, -26, 62, 30);
      X.fillRect(26, -16, 22, 20);
      X.beginPath(); X.arc(-16, 8, 6, 0, Math.PI * 2); X.fill();
      X.beginPath(); X.arc(30, 8, 6, 0, Math.PI * 2); X.fill();
      X.fillRect(-40, -24, 5, 22);
    } else {
      /* the older professional car: long, low, a light on the roof */
      X.fillRect(-40, -18, 78, 20);
      X.fillRect(-16, -28, 34, 11);
      X.fillRect(-2, -34, 8, 6);
      X.beginPath(); X.arc(-22, 6, 6, 0, Math.PI * 2); X.fill();
      X.beginPath(); X.arc(24, 6, 6, 0, Math.PI * 2); X.fill();
      X.fillRect(-46, -16, 5, 16);
    }
    X.restore();

    /* the crew and the stretcher, walking in then lifting */
    var sx = -104 + walk * 96;
    var lift = load * 12;
    X.save();
    X.translate(sx, -lift);
    /* the stretcher */
    X.fillRect(-26, -6, 54, 4);
    /* the patient on it */
    X.fillRect(-18, -12, 38, 6);
    /* two crew, fore and aft, legs alternating as they walk */
    var step = Math.sin(ph * 30) * 5 * (1 - load);
    for (var c = 0; c < 2; c++) {
      var bx = c ? 30 : -30;
      X.fillRect(bx - 4, -26, 8, 20);            /* torso */
      X.beginPath(); X.arc(bx, -30, 5, 0, Math.PI * 2); X.fill();
      X.beginPath();
      X.moveTo(bx - 2, -6); X.lineTo(bx - 4 - step, 12); X.stroke();
      X.beginPath();
      X.moveTo(bx + 2, -6); X.lineTo(bx + 4 + step, 12); X.stroke();
      /* the arm holding the stretcher */
      X.beginPath();
      X.moveTo(bx + (c ? -4 : 4), -20);
      X.lineTo(bx + (c ? -8 : 8) * -1, -6);
      X.stroke();
    }
    X.restore();

    /* the ground they are standing on */
    X.beginPath();
    X.moveTo(-150, 12); X.lineTo(150, 12);
    X.strokeStyle = 'rgba(242,178,28,0.22)';
    X.stroke();
    X.restore();
  }

  function drawDedication(t) {
    var scale = Math.min(W / 960, H / 600);
    X.fillStyle = '#000000';
    X.fillRect(0, 0, W, H);

    /* Douglas's own wording, in full and in large letters. */
    var y = H * 0.16;
    shadowText('DEDICATED TO THE BRAVE MEN AND WOMEN',
               W / 2, y, 15 * scale, WHITE, 'center');
    y += 34 * scale;
    shadowText('OF THE EMS, FIRE, POLICE AND',
               W / 2, y, 15 * scale, WHITE, 'center');
    y += 28 * scale;
    shadowText('SEARCH & RESCUE SERVICES',
               W / 2, y, 15 * scale, WHITE, 'center');
    y += 40 * scale;
    shadowText('WASHINGTON STATE', W / 2, y, 19 * scale, AMBER, 'center');
    y += 30 * scale;
    shadowText('AND BRITISH COLUMBIA', W / 2, y, 19 * scale, AMBER, 'center');

    X.strokeStyle = 'rgba(242,178,28,0.45)';
    X.lineWidth = Math.max(1, 1.5 * scale);
    X.beginPath();
    X.moveTo(W * 0.28, y + 26 * scale);
    X.lineTo(W * 0.72, y + 26 * scale);
    X.stroke();

    /* the loading scene, cycling. Each takes about nine seconds and the next
     * vehicle is chosen from the one before, so it never repeats twice. */
    var tt = t || 0;
    var CYCLE = 9.0;
    var idx = Math.floor(tt / CYCLE);
    var ph = (tt % CYCLE) / CYCLE;
    var kind = ((idx * 7 + 3) % 3);
    dedicationScene(W / 2, H * 0.80, scale * 1.15, kind, ph);
  }

  /* ========================================================================
   * WHEN THE MAP LIES — horror-module splash (attract rotation)
   *
   * Douglas: catchy splash describing the horror missions, mysterious and
   * indirect. Fiction only — no "horror mode" label, no design notes.
   * The skull with pulsing eyes is the only tell that matches the in-game
   * ticket mark. Intensity mult cycles as atmosphere, not a tutorial.
   * ======================================================================== */
  function drawHorrorSplash(t) {
    var scale = Math.min(W / 960, H / 600);
    var tt = t || 0;
    /* black with a slow red breath at the edges */
    X.fillStyle = '#04060c';
    X.fillRect(0, 0, W, H);
    var breath = 0.5 + 0.5 * Math.sin(tt * 1.1);
    var vg = X.createRadialGradient(W / 2, H * 0.42, H * 0.08,
                                    W / 2, H * 0.48, H * 0.72);
    vg.addColorStop(0, 'rgba(40, 6, 8, ' + (0.10 + breath * 0.12).toFixed(3) + ')');
    vg.addColorStop(0.55, 'rgba(12, 4, 8, 0.55)');
    vg.addColorStop(1, 'rgba(0, 0, 0, 0.96)');
    X.fillStyle = vg;
    X.fillRect(0, 0, W, H);

    /* the mark — large, watching */
    drawSkullMark(W / 2, H * 0.22, 28 * scale, 'rgba(200, 48, 36, 0.92)');

    /* title crawls the copyright chroma */
    shadowCycleText('WHEN THE MAP LIES', W / 2, H * 0.36, 18 * scale, 'center');

    var lines = [
      'SOME CALLS NEVER USE THE ROAD YOU WERE GIVEN.',
      '',
      'WATER TAKES A BRIDGE.  TIMBER TAKES A LANE.',
      'ABOVE GLACIER THE HIGHWAY GOES QUIET.',
      '',
      'DISPATCH STOPS YELLING.',
      'THEN THEY HAND YOU ANOTHER WAY.',
      '',
      'LOOK FOR THE MARK ON THE TICKET.',
      'IF THE EYES ARE OPEN — YOU ARE ALREADY ON IT.',
      '',
      'THE HARDER THE NIGHT, THE BRIGHTER THE NUMBER.',
      'DISTANCE PAYS.  PASSING PAYS.  FIRE PAYS MORE.',
      '',
      'FINISH ONE.  THE TABLE REMEMBERS.'
    ];
    var y = H * 0.42;
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i];
      if (!L) { y += 10 * scale; continue; }
      var hot = L.indexOf('EYES') >= 0 || L.indexOf('NUMBER') >= 0 ||
                L.indexOf('FIRE') >= 0 || L.indexOf('REMEMBERS') >= 0;
      if (hot) {
        shadowCycleText(L, W / 2, y, 10 * scale, 'center');
      } else {
        shadowText(L, W / 2, y, 10 * scale,
                   L.indexOf('DISPATCH') >= 0 ? AMBER : CYAN, 'center');
      }
      y += 16 * scale;
    }

    /* floating intensity ghosts — atmospheric, not a chart */
    var mults = [4, 6, 8, 10, 12];
    var mi = mults[Math.floor(tt * 0.55) % mults.length];
    X.globalAlpha = 0.55 + breath * 0.35;
    shadowCycleText(mi + 'X', W / 2, H * 0.30, 14 * scale, 'center');
    X.globalAlpha = 1;

    shadowText('X / LEFT / RIGHT  PAGE      SPACE  BACK',
               W / 2, H - 36 * scale, 9 * scale, DIM, 'center');
  }

  /* a wall clock for the dedication vignette + horror splash breath;
   * other credits pages are static and take no time argument */
  var dedT = 0;
  function creditTick(dt) { dedT += dt; }

  function drawCredits(page, metric) {
    var total = CREDIT_PAGES.length + 4;
    if (page === CREDIT_PAGES.length + 3) { drawDedication(dedT); return; }
    if (page === CREDIT_PAGES.length + 2) { drawHorrorSplash(dedT); return; }
    if (page === CREDIT_PAGES.length + 1) { drawAirTable(metric); return; }
    if (page === CREDIT_PAGES.length) { drawSpecTable(metric); return; }
    var scale = panel('CREDITS', 'PAGE ' + (page + 1) + ' OF ' + total);
    var P = CREDIT_PAGES[page % CREDIT_PAGES.length];
    shadowText(P.t, W / 2, 170 * scale, 15 * scale, WHITE, 'center');
    /* Line metrics sized so the LONGEST page still clears the key hint along
     * the bottom. harness_text.mjs measures every string's box, and at 17 px
     * of leading from y=206 a 22-row page ran into it. Starting a little
     * higher and tightening the leading fits every page with room to spare,
     * and 15 px of leading on a 9 px face is still comfortably readable. */
    var y = 196 * scale;
    for (var i = 0; i < P.l.length; i++) {
      var line = P.l[i];
      var colour = !line ? DIM
                 : (line.charAt(0) === ' ' ? WHITE : CYAN);
      shadowText(line, W * 0.20, y, 9 * scale, colour);
      y += 15 * scale;
    }
    shadowText('X / LEFT / RIGHT  PAGE      SPACE  BACK',
               W / 2, H - 46 * scale, 9 * scale, DIM, 'center');
  }

  function drawScores(page) {
    var scale = panel('BEST TIMES', 'FIFTY PLACES  ·  M\'SS"HH', _coda.on);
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
      var line = rank + ' ' + name + ' ' + sc + ' ' + tm + ' ' + era;
      shadowText(line, x, y0 + row * dy, 9 * scale, c);
      /* Badge of honor: finished a horror path-block and still placed. */
      if (r && r.horror) {
        X.font = f(9 * scale);
        var tw = X.measureText(line).width;
        drawSkullMark(x + tw + 9 * scale, y0 + row * dy - 3 * scale, 7.5 * scale,
                      i < 3 ? AMBER : 'rgba(232, 51, 31, 0.88)');
      }
    }
    shadowText('SPACE  BACK', W / 2, H - 40 * scale, 10 * scale, DIM, 'center');
    /* The reset key, ON the screen it affects, in smaller type.
     *
     * F8 was documented on COMMAND REFERENCE 3 and nowhere near the table it
     * wipes. A destructive key the player has to go and look up in a different
     * screen is a key they will either never find or hit by accident -- and
     * this is the one piece of state in the game that survives the session, so
     * it is the one that is worth being told about in place. Deliberately
     * quieter than the SPACE prompt: it is information, not an invitation. */
    shadowText('F8  RESET THE TABLE', W / 2, H - 24 * scale, 7 * scale,
               DIM, 'center');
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

    /* The full comparative sheet, in two columns, the way the back page of a
     * road test runs it. Everything here is derived from the kernel envelope
     * and the body's aerodynamics - nothing is typed for effect. */
    var sheet = global.AidEra.specSheet(sel.era, sel.rig, sel.units === 'kmh');
    var sy = cy + 44 * scale;
    var half = Math.ceil(sheet.rows.length / 2);
    for (var s = 0; s < sheet.rows.length; s++) {
      var col = s < half ? 0 : 1;
      var row = s % half;
      var lx = col ? W * 0.50 : W * 0.08;
      var vx = col ? W * 0.68 : W * 0.26;
      shadowText(sheet.rows[s][0], lx, sy + row * 16 * scale, 8 * scale, DIM);
      shadowText(sheet.rows[s][1], vx, sy + row * 16 * scale, 8 * scale, WHITE);
    }
    var afterSheet = sy + half * 16 * scale;
    shadowText('OUTPUT AND WEIGHT ARE NOTIONAL. Cd, DRAG AREA, SKIDPAD',
               W * 0.08, afterSheet + 12 * scale, 7 * scale, DIM);
    shadowText('AND BRAKING ARE DERIVED FROM THE SIMULATION.',
               W * 0.08, afterSheet + 22 * scale, 7 * scale, DIM);

    // season
    /* TWO COLUMNS BELOW THE SPEC SHEET.
     *
     * This block stacked single-column and ran out of page: v2.03 added
     * "TAKING THEM TO" at my+56 without moving DIFFICULTY off my+58, so they
     * were drawn two pixels apart. harness_text.mjs measures every string's
     * box and found 17 collisions here.
     *
     * The fix is layout, not nudging: SEASON and the destination share a row,
     * the call detail runs under the left column, and DIFFICULTY gets clear
     * air beneath both. */
    var my = afterSheet + 34 * scale;
    var colL = W * 0.08, colR = W * 0.52;
    shadowText('SEASON', colL, my, 11 * scale, AMBER);
    shadowText(global.AidGame.seasonName(sel.month), colL + 92 * scale, my,
               11 * scale, WHITE);
    /* THE CALL. Until v2.21 this only ever showed what rollMission() had drawn,
     * because that was the only thing that could ever be run. C now cycles
     * through every mission whose stage data exists -- which is how Harborview
     * and the Canada routes become reachable at all. */
    var selEra = global.AidEra.byIndex(sel.era);
    var picks = global.AidGame.chooseable();
    var chosen = (sel.mission >= 0 && sel.mission < picks.length)
      ? picks[sel.mission] : null;
    var selM = chosen || global.AidGame.rollMission(sel.seed, selEra.decade);
    var bakerSel = global.AidGame.isBakerSceneMission
      ? global.AidGame.isBakerSceneMission(selM)
      : !!(selM && (!selM.stage || selM.stage === 'baker_stjoe'));

    /* Corridor-matched ticket preview (same rollCall as dispatch). */
    var callPrev = global.AidGame.rollCall(sel.seed, sel.month, selM);
    if (bakerSel || callPrev.bakerScene) {
      shadowText('CALL  MP ' + callPrev.mp.toFixed(1) + '   ' + callPrev.kind,
                 W * 0.08, my + 20 * scale, 9 * scale, CYAN);
      shadowText(callPrev.severity + (callPrev.snow ? '   SNOW / ICE' : '   ROAD BARE'),
                 W * 0.08, my + 36 * scale, 9 * scale, callPrev.snow ? RED : GREEN);
    } else {
      shadowText((callPrev.route || 'ROUTE') + '  ·  ' + (callPrev.kind || ''),
                 W * 0.08, my + 20 * scale, 8 * scale, CYAN);
      shadowText((selM && selM.crossing) ? selM.crossing
                 : (callPrev.unit || 'CORRIDOR UNIT'),
                 W * 0.08, my + 36 * scale, 8 * scale, DIM);
    }

    shadowText('CALL  (C)', colR, my, 9 * scale, AMBER);
    shadowText(chosen ? ((sel.mission + 1) + ' / ' + picks.length)
                      : "DISPATCHER'S CHOICE",
               colR, my + 15 * scale, 9 * scale, chosen ? WHITE : DIM);
    if (selM) {
      var nm = selM.name || '';
      shadowText(nm.length > 30 ? nm.slice(0, 30) : nm,
                 colR, my + 30 * scale, 8 * scale, CYAN);
      shadowText(selM.dest || '-', colR, my + 44 * scale, 9 * scale, WHITE);
      /* Indirect horror cue: one quiet skull-and-crossbones on the ticket —
       * no "HORROR" word, no module banner. HAZMAT class-6 energy only. */
      if (selM.horror) {
        drawSkullMark(colR + 112 * scale, my - 1 * scale, 11 * scale,
                      'rgba(232, 51, 31, 0.70)');
      }
    }

    // difficulty - the thing that decides whether the clock is a race or a drive
    var D = global.AidGame.DIFFICULTY;
    var dy = my + 56 * scale;
    shadowText('DIFFICULTY', W * 0.08, dy, 11 * scale, AMBER);
    for (var d = 0; d < D.length; d++) {
      var onD = d === sel.diff;
      shadowText(D[d].label, W * 0.24 + d * 92 * scale, dy, 10 * scale,
                 onD ? WHITE : DIM);
      if (onD) {
        X.fillStyle = AMBER;
        X.fillRect(W * 0.24 + d * 92 * scale, dy + 6 * scale, 74 * scale, 2 * scale);
      }
    }
    shadowText(D[sel.diff].blurb, W * 0.08, dy + 20 * scale, 9 * scale, CYAN);

    /* UNITS moves into the right column beside the destination. It had its own
     * row under the difficulty blurb, which pushed the block into the key
     * hints along the bottom of the panel. */
    shadowText('UNITS  ' + (sel.units === 'kmh' ? 'km/h' : 'mph'),
               W * 0.80, dy, 9 * scale, DIM);

    /* MANUAL FLIGHT, and it says plainly which it is.
     *
     * Off is the shippable state and the default -- Douglas wants the jam
     * build ground-only, with flight available to experiment behind a
     * deliberate switch. Drawn in AMBER when armed so it can never be on
     * without the player having seen it. */
    /* On the difficulty row, between the last label and UNITS -- the only
     * gap on the panel that clears both the ARCADE label and the key hints.
     * harness_text.mjs found both collisions on the way to here. */
    shadowText('FLIGHT (A)', W * 0.645, dy, 9 * scale,
               sel.air ? AMBER : DIM);
    shadowText(sel.air ? 'MANUAL' : 'GROUND ONLY',
               W * 0.645, dy + 14 * scale, 9 * scale,
               sel.air ? AMBER : GREEN);

    shadowText('UP/DOWN DECADE  LEFT/RIGHT RIG  C CALL  D DIFF  M SEASON  U UNITS  A FLIGHT',
               W / 2, H - 58 * scale, 9 * scale, DIM, 'center');
    shadowText('SPACE  DISPATCH', W / 2, H - 38 * scale, 12 * scale, AMBER, 'center');
  }

  function drawDispatch(G, t) {
    var scale = panel('DISPATCH', G.era.label + '  ·  ' +
                      global.AidGame.seasonName(G.month));
    var call = G.call || {};
    var M = G.mission;
    var stg = G.stage;
    var baker = !!(call.bakerScene || (global.AidGame.isBakerSceneMission &&
                  global.AidGame.isBakerSceneMission(M)));
    /* Same ticket quality every corridor: agency, unit, route, severity,
     * kind, road condition, destination. Baker still owns the ski-area MP. */
    var agency = call.agency || 'WHATCOM COUNTY FIRE DISTRICT 14';
    var unit = call.unit || 'GLACIER FIRE & RESCUE';
    var route = call.route || ((stg && stg.name) || (M && M.stage) || 'ROUTE');
    var destLine = (M && M.kind === 'RESPONSE' ? 'RESPOND TO ' : 'TRANSPORT TO ') +
      ((M && (M.returnDest && M.kind === 'RESPONSE' ? 'THE SCENE' : M.dest)) ||
       (stg && stg.dest) || '-');
    var lines;
    if (baker) {
      lines = [
        agency, unit, '',
        'AID CALL  ' + (call.severity || ''),
        'SR-542  MILEPOST ' + (call.mp != null ? call.mp.toFixed(1) : '—'),
        call.kind || '',
        '',
        call.snow ? 'ROADWAY: SNOW AND ICE' : 'ROADWAY: BARE AND WET',
        'SURFACE GRIP ' + ((call.grip || 0) * 100).toFixed(0) + '%',
        '',
        destLine
      ];
    } else {
      lines = [
        agency, unit, '',
        'AID CALL  ' + (call.severity || 'PRIORITY'),
        'ROUTE  ' + route,
        (M && M.crossing) ? ('VIA  ' + M.crossing) : '',
        call.kind || '',
        '',
        (M && M.name) ? String(M.name) : '',
        (M && M.brief) ? String(M.brief) : '',
        call.snow ? 'ROADWAY: WET / WINTER' : 'ROADWAY: CLEAR TO WET',
        'SURFACE GRIP ' + ((call.grip || 0) * 100).toFixed(0) + '%',
        '',
        destLine
      ].filter(function (s) { return s !== ''; });
    }
    var y = 170 * scale;
    for (var i = 0; i < lines.length; i++) {
      var hot = lines[i].indexOf('TRANSPORT TO') === 0 ||
                lines[i].indexOf('RESPOND TO') === 0 ||
                lines[i].indexOf('AID CALL') === 0;
      shadowText(lines[i], W * 0.18, y, 10 * scale,
                 hot ? RED : (lines[i] ? WHITE : DIM));
      y += 20 * scale;
    }
    if (t * 2 % 2 < 1.3) {
      shadowText('PRESS SPACE TO ROLL', W / 2, H - 70 * scale, 14 * scale,
                 AMBER, 'center');
    }
  }

  function drawResult(G) {
    var won = G.phase === global.AidGame.PHASE.ARRIVED;
    var title = won ? 'ARRIVED'
              : (G.lostPatient ? 'PATIENT LOST'
              : (G.diverted ? 'HAND-OFF' : 'TIME UP'));
    var sub = G.diverted
      ? (G.sceneEnd || ('DISPATCH PULLED YOU OFF' +
                        (G.divertRoad ? ' - ' + String(G.divertRoad).toUpperCase() : '')))
      : ((G.mission && G.mission.dest) || (G.stage && G.stage.dest) || '');
    var scale = panel(title, sub);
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
    if (G.diverted) {
      shadowText('STAY ON THE MISSION NEXT TIME',
                 W / 2, y + 18 * scale, 11 * scale, AMBER, 'center');
      y += 22 * scale;
    }
    shadowText('RANK  ' + ranks[G.rank], W / 2, y + 34 * scale, 26 * scale,
               G.rank >= 3 ? AMBER : WHITE, 'center');
    shadowText('SPACE  CONTINUE', W / 2, H - 46 * scale, 12 * scale, DIM, 'center');
  }

  /* ---- THE PAUSE MENU ------------------------------------------------------
   *
   * Deliberately spare. A pause screen is read for one second and then left,
   * so it says only what the player needs: where they are, what they have
   * banked, and the two ways out.
   *
   * The RESIGN line is the one that matters. Escape from here ends the run,
   * and a player is entitled to know BEFORE they press it whether their score
   * still counts -- so the panel says outright whether what they are holding
   * would place on the table. Losing a ranking to a keypress you did not
   * understand is the kind of thing a player never forgives.
   *
   * The world stays visible behind this, frozen. */
  function drawPause(G) {
    var scale = panel('PAUSED', (G.mission && G.mission.dest) || (G.stage && G.stage.dest) || '');
    var place = -1;
    try { place = global.AidScores.placeFor(G.score); } catch (e) { place = -1; }

    var lines = [
      ['ELAPSED', global.AidGame.fmtTime(G.elapsed * 1000)],
      ['CHECKPOINTS', String(G.checkpointsHit)],
      ['PATIENT', (G.patient * 100).toFixed(0) + '%'],
      ['SCORE', String(G.score)]
    ];
    var y = 210 * scale;
    for (var i = 0; i < lines.length; i++) {
      shadowText(lines[i][0], W * 0.28, y, 12 * scale, DIM);
      shadowText(lines[i][1], W * 0.62, y, 12 * scale, WHITE);
      y += 28 * scale;
    }

    y += 26 * scale;
    shadowText('P  OR  SPACE ......... RESUME THE RUN',
               W / 2, y, 12 * scale, WHITE, 'center');
    y += 30 * scale;
    shadowText('ESC .................. RESIGN',
               W / 2, y, 12 * scale, AMBER, 'center');

    y += 34 * scale;
    if (place >= 0) {
      shadowText('RESIGNING NOW STILL RANKS YOU  #' + (place + 1),
                 W / 2, y, 11 * scale, AMBER, 'center');
    } else {
      shadowText('RESIGNING NOW DOES NOT PLACE',
                 W / 2, y, 11 * scale, DIM, 'center');
    }

    shadowText('THE CLOCK IS STOPPED', W / 2, H - 46 * scale, 10 * scale,
               DIM, 'center');
  }

  /* ---- THE AIR CODA -------------------------------------------------------
   *
   * Douglas: "on any mission ending in an air transfer we wanted to see the
   * chopper continuing on its way ... a cute notional visual to play 'the
   * chopper is continuing to the hospital' kind of stuff that is just fluff
   * while the player is still on the high score screen or entering their
   * initials, for those 2 screens, then transitions back to the regular splash
   * view behaviour."
   *
   * So this is DELIBERATELY NOT a simulation. The player is not flying yet and
   * this makes no claim to be a replay: it is a departure shot. You handed the
   * patient over at the L.Z., and while you sit there with your initials the
   * aircraft is somewhere over the foothills doing the rest of the job. That
   * is the whole idea, and it is worth having precisely because the run ended
   * with the ambulance standing still.
   *
   * It runs BEHIND the score panel on the same 2D canvas -- no WebGL, no
   * models, no third scene to keep alive. A ridgeline, a moving aircraft, a
   * rotor disc and a beacon. Everything is arithmetic.
   *
   * Two screens only, ENTRY and HISCORE, and then the title takes over again.
   */
  var _coda = { t: 0, on: false, mode: 'air', v: 0 };

  function airCodaTick(dt) { if (_coda.on) _coda.t += dt; }
  /* mode 'air' = the aircraft leaving; 'ground' = the staff taking over.
   * `v` picks the variation, and it is passed in from the run seed so a
   * given run always plays the same one. */
  function airCodaStart(mode, v) {
    _coda.on = true; _coda.t = 0;
    _coda.mode = mode || 'air';
    _coda.v = (v || 0) >>> 0;
  }
  function airCodaStop() { _coda.on = false; }
  function airCodaOn() { return _coda.on; }

  /* the ridgelines: two layers, drawn from a fixed sine sum so they are the
   * same hills every time rather than noise that reshuffles per frame */
  function codaRidge(yBase, amp, phase, hex, alpha) {
    X.save();
    X.globalAlpha = alpha;
    X.fillStyle = hex;
    X.beginPath();
    X.moveTo(0, H);
    for (var x = 0; x <= W; x += 12) {
      var u = x / W * 6.283 + phase;
      var y = yBase
            - Math.sin(u * 0.9) * amp
            - Math.sin(u * 2.3 + 1.1) * amp * 0.42
            - Math.sin(u * 4.7 + 0.4) * amp * 0.18;
      X.lineTo(x, y);
    }
    X.lineTo(W, H);
    X.closePath();
    X.fill();
    X.restore();
  }

  function drawAirCoda() {
    if (!_coda.on) return;
    /* one entry point, two scenes -- the caller does not need to know
     * which kind of arrival this was */
    if (_coda.mode === 'ground') { drawGroundCoda(); return; }
    if (_coda.mode === 'ambulance') { drawAmbulanceCoda(); return; }
    var t = _coda.t;
    var scale = Math.min(W / 960, H / 600);

    /* a cold dusk sky: this is the valley twenty minutes after you left it */
    var g = X.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#101c2e');
    g.addColorStop(0.55, '#1d2c3f');
    g.addColorStop(1, '#0a0e16');
    X.fillStyle = g;
    X.fillRect(0, 0, W, H);

    /* the ridges, far one paler and higher */
    codaRidge(H * 0.62, 34 * scale, 0.0, '#2a3949', 0.85);
    codaRidge(H * 0.74, 46 * scale, 2.1, '#18222e', 0.95);

    /* THE AIRCRAFT. Crosses left to right over about twenty seconds, drifting
     * gently on two periods so it is never quite level -- a helicopter in the
     * cruise is always working slightly. It loops, because the player may sit
     * on this screen for a while. */
    var span = 22.0;
    var f = (t % span) / span;
    var hx = -80 * scale + f * (W + 160 * scale);
    var hy = H * 0.33
           + Math.sin(t * 0.7) * 9 * scale
           + Math.sin(t * 0.31) * 5 * scale;
    var tilt = -0.06 + Math.sin(t * 0.7) * 0.03;

    X.save();
    X.translate(hx, hy);
    X.rotate(tilt);
    X.scale(scale, scale);

    /* silhouette: the register the whole game uses for its people and rigs */
    X.fillStyle = '#0b0f16';
    X.strokeStyle = '#0b0f16';
    X.lineWidth = 3;
    /* cabin */
    X.beginPath();
    X.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
    X.fill();
    /* tail boom and fin */
    X.fillRect(18, -4, 40, 5);
    X.fillRect(54, -18, 4, 15);
    /* horizontal stabiliser */
    X.fillRect(48, -6, 14, 3);
    /* skids */
    X.fillRect(-16, 12, 34, 2);
    X.beginPath(); X.moveTo(-10, 10); X.lineTo(-13, 12); X.stroke();
    X.beginPath(); X.moveTo(10, 10); X.lineTo(13, 12); X.stroke();

    /* THE ROTOR DISC. A real rotor at cruise is a translucent disc with a
     * blade or two visible at the edge, not a spinning cross -- drawing it as
     * a disc is both cheaper and more truthful. */
    X.save();
    X.globalAlpha = 0.30;
    X.beginPath();
    X.ellipse(-2, -15, 46, 4.5, 0, 0, Math.PI * 2);
    X.fill();
    X.restore();
    X.fillRect(-4, -17, 5, 8);          // the mast
    /* the tail rotor, blurred the same way */
    X.save();
    X.globalAlpha = 0.30;
    X.beginPath();
    X.ellipse(57, -11, 3.5, 9, 0, 0, Math.PI * 2);
    X.fill();
    X.restore();

    /* the anti-collision beacon: slow, red, once a second and a bit. A real
     * one is about 45 flashes a minute, which is deliberately nowhere near
     * anything that could bother a photosensitive player. */
    var beat = (t * 0.78) % 1;
    if (beat < 0.10) {
      X.save();
      X.globalAlpha = 0.85 - beat * 4;
      X.fillStyle = '#ff3524';
      X.beginPath(); X.arc(0, 12, 4.5, 0, Math.PI * 2); X.fill();
      X.globalAlpha = 0.22;
      X.beginPath(); X.arc(0, 12, 11, 0, Math.PI * 2); X.fill();
      X.restore();
    }
    X.restore();

    /* the legend, low and quiet -- it says what you are looking at without
     * pretending it is telemetry */
    X.save();
    X.globalAlpha = 0.55;
    shadowText('THE BIRD HAS THE PATIENT', W / 2, H - 30 * scale,
               9 * scale, DIM, 'center');
    X.restore();
  }

  /* ---- THE GROUND ARRIVAL -------------------------------------------------
   *
   * The terrestrial half of the coda. Douglas: "have them go around a corner
   * or two and an elevator then the O.R. with several variations."
   *
   * You stopped at the door. They did not. This plays behind the score screens
   * for exactly the same reason the aircraft does — the run ended with your
   * vehicle standing still and the story still moving.
   *
   * FIVE BEATS on a loop, and the whole thing is a SIDE-ON SILHOUETTE with the
   * corridor sliding past behind the figures. That single decision is what
   * makes it cheap: the crew stay put in the middle of the frame and the world
   * scrolls, so there is no camera, no perspective and no path to follow.
   *
   *   0  THROUGH THE DOORS   they come in off the ambulance bay
   *   1  THE CORRIDOR        wall panels and doors going by
   *   2  THE CORNER          a wall edge sweeps through and the run turns
   *   3  THE ELEVATOR        doors close, the floor indicator climbs
   *   4  THE O.R.            double doors, the round window, the lamp
   *
   * The DOCTOR is the one with the head mirror — the same reflector
   * silhouette the hand-off cutscene established, and one bright dot on the
   * forehead is enough to say it at this size.
   *
   * The quips are the comedy of DEPARTING, deliberately not the comedy of
   * arriving: these are the lines staff throw over their shoulder going down
   * the corridor without you. Nothing about the patient is a punchline.
   */
  /* ========================================================================
   * THE AMBULANCE CONTINUES  (v6.70)
   * ========================================================================
   *
   * Douglas: "the cutscenes where the mission chain ends on an air transfer
   * handoff to a ground vehicle and player is the chopper where the stick
   * figures come get the patient and stick it in THEIR ambulance and it
   * drives off ... a variant of THE BIRD CONTINUES where THE AMBULANCE
   * CONTINUES behind the high scores ... the player is ONLY air and is no
   * longer involved and goes to hi score initials."
   *
   * Exactly the inverse of the air coda. There, you stopped and the aircraft
   * carried on; here you ARE the aircraft, you are down, and the thing that
   * carries on is somebody else's rig. You are out of the story either way,
   * which is why both play under the score panel rather than in front of it.
   *
   * Four beats on the same clock the corridor coda uses: the bird down and
   * winding, the carry, the load, the drive-off. It loops, because the
   * player may sit on the initials screen for a while.
   */
  var AMB_QUIPS = [
    ['GROUND UNIT HAS THEM.',            'NICE FLYING.'],
    ['ROTOR RUNNING OR SHUTTING DOWN?',  'RUNNING. WE MAY GO AGAIN.'],
    ['ROAD FROM HERE.',                  'TWELVE MINUTES. GO.'],
    ['THAT IS OUR THIRD TONIGHT.',       'AND THE WEATHER IS TURNING.'],
    ['YOU BROUGHT THEM A LONG WAY.',     'THE VALLEY DID THE HARD PART.']
  ];

  function drawAmbulanceCoda() {
    var t = _coda.t;
    var scale = Math.min(W / 960, H / 600);
    var BEATS = 4, BEAT = 4.6;
    var beat = Math.floor(t / BEAT) % BEATS;
    var bf = (t % BEAT) / BEAT;
    var night = ((_coda.v >>> 5) & 1) === 1;

    /* the L.Z. at dusk — same palette family as the air coda so the two read
     * as two shots from one evening rather than two different games */
    var g = X.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, night ? '#0a1120' : '#101c2e');
    g.addColorStop(0.55, night ? '#141d2c' : '#1d2c3f');
    g.addColorStop(1, '#080c13');
    X.fillStyle = g;
    X.fillRect(0, 0, W, H);

    codaRidge(H * 0.60, 32 * scale, 0.6, '#2a3949', 0.80);
    codaRidge(H * 0.72, 44 * scale, 2.6, '#18222e', 0.95);

    var ground = H * 0.80;
    X.fillStyle = '#0d1219';
    X.fillRect(0, ground, W, H - ground);
    X.strokeStyle = 'rgba(150,175,168,0.22)';
    X.lineWidth = Math.max(1, 1.2 * scale);
    X.beginPath(); X.moveTo(0, ground); X.lineTo(W, ground); X.stroke();

    /* ---- THE BIRD, DOWN AND WINDING ------------------------------------ */
    var hx = W * 0.24, hy = ground - 26 * scale;
    /* rotor slows across the whole loop rather than per beat: it is one
     * continuous shutdown, which is the only thing on screen that says time
     * is passing while the figures work */
    var rpm = Math.max(0.18, 1 - (t % (BEAT * BEATS)) / (BEAT * BEATS) * 0.75);
    X.save();
    X.translate(hx, hy);
    X.scale(scale, scale);
    X.strokeStyle = '#c8d6e4';
    X.lineWidth = 2.0;
    X.fillStyle = '#26313f';
    /* body, boom, skids */
    X.beginPath(); X.ellipse(0, 0, 26, 13, 0, 0, Math.PI * 2); X.fill(); X.stroke();
    X.beginPath(); X.moveTo(20, -3); X.lineTo(62, -7); X.lineTo(62, 1);
    X.lineTo(20, 4); X.closePath(); X.fill(); X.stroke();
    X.beginPath(); X.moveTo(62, -7); X.lineTo(70, -20); X.stroke();
    X.beginPath(); X.moveTo(-20, 13); X.lineTo(-20, 22); X.stroke();
    X.beginPath(); X.moveTo(14, 13); X.lineTo(14, 22); X.stroke();
    X.beginPath(); X.moveTo(-30, 22); X.lineTo(26, 22); X.stroke();
    /* mast + disc, foreshortened and turning */
    X.beginPath(); X.moveTo(-2, -13); X.lineTo(-2, -21); X.stroke();
    var spin = t * rpm * 7.5;
    X.globalAlpha = 0.5 + 0.3 * rpm;
    for (var b = 0; b < 2; b++) {
      var a = spin + b * Math.PI;
      X.beginPath();
      X.moveTo(-2 - Math.cos(a) * 44, -21 - Math.sin(a) * 5);
      X.lineTo(-2 + Math.cos(a) * 44, -21 + Math.sin(a) * 5);
      X.stroke();
    }
    X.globalAlpha = 1;
    if (night) {
      X.fillStyle = ((t * 2.2) % 1) < 0.5 ? '#ff4436' : '#3a1512';
      X.beginPath(); X.arc(-26, -4, 2.6, 0, Math.PI * 2); X.fill();
    }
    X.restore();

    /* ---- THEIR AMBULANCE ------------------------------------------------ */
    /* parked right of frame for three beats, then leaves on the fourth */
    var ax = W * 0.66;
    if (beat === 3) ax += bf * bf * (W * 0.75);
    var ay = ground - 20 * scale;
    X.save();
    X.translate(ax, ay);
    X.scale(scale, scale);
    X.fillStyle = '#e8ecef';
    X.strokeStyle = '#7d8894';
    X.lineWidth = 1.6;
    /* box body + cab, facing right (the way it will leave) */
    X.fillRect(-34, -26, 46, 26); X.strokeRect(-34, -26, 46, 26);
    X.beginPath();
    X.moveTo(12, -26); X.lineTo(30, -16); X.lineTo(30, 0); X.lineTo(12, 0);
    X.closePath(); X.fill(); X.stroke();
    X.fillStyle = '#16324a';
    X.fillRect(15, -22, 12, 8);
    /* the orange stripe, the thing that makes it read as an ambulance */
    X.fillStyle = '#e2762a';
    X.fillRect(-34, -13, 64, 4);
    /* wheels */
    X.fillStyle = '#12171c';
    X.beginPath(); X.arc(-22, 2, 6, 0, Math.PI * 2); X.fill();
    X.beginPath(); X.arc(18, 2, 6, 0, Math.PI * 2); X.fill();
    /* lightbar, always working */
    var lb = ((t * 3.1) % 1) < 0.5;
    X.fillStyle = lb ? '#ff3b30' : '#3b1210';
    X.fillRect(-30, -31, 16, 5);
    X.fillStyle = lb ? '#2a1a10' : '#ffd25a';
    X.fillRect(-12, -31, 16, 5);
    X.restore();

    /* ---- THE FIGURES AND THE STRETCHER ---------------------------------- */
    /* beat 0 they are at the bird; 1 they carry; 2 they load; 3 they are gone
     * with it. Two figures, a stretcher between them, walking right. */
    var carry = (beat === 1) ? bf : (beat === 2 ? 1 : (beat === 0 ? 0 : -1));
    if (carry >= 0) {
      var fx0 = hx + 34 * scale, fx1 = W * 0.60;
      var fx = fx0 + (fx1 - fx0) * carry;
      var walking = beat === 1;
      var stride = walking ? Math.sin(t * 7.5) * 7 : 0;
      X.save();
      X.translate(fx, ground);
      X.scale(scale, scale);
      X.strokeStyle = '#dfe7ee';
      X.fillStyle = '#dfe7ee';
      X.lineWidth = 2.4;
      /* the stretcher: a bar with the patient on it, between the two */
      /* carried at waist, not at the shoulder: -20 puts the bar level with
       * the bearers' hands. On the load beat it settles to deck height. */
      var lift = (beat === 2) ? -8 - (1 - bf) * 12 : -20;
      X.fillStyle = '#b9c6d2';
      X.fillRect(-26, lift, 52, 4);
      X.fillStyle = '#8d9dab';
      X.fillRect(-20, lift - 6, 40, 6);          /* the patient, blanketed */
      X.fillStyle = '#dfe7ee';
      /* two bearers, fore and aft */
      [-30, 30].forEach(function (bx, i) {
        var sd = i === 0 ? stride : -stride;
        X.fillRect(bx - 4, -30, 8, 22);
        X.beginPath(); X.arc(bx, -35, 5.2, 0, Math.PI * 2); X.fill();
        X.beginPath(); X.moveTo(bx - 2, -8); X.lineTo(bx - 4 - sd, 0); X.stroke();
        X.beginPath(); X.moveTo(bx + 2, -8); X.lineTo(bx + 4 + sd, 0); X.stroke();
        /* the inboard arm holds the stretcher */
        X.beginPath();
        X.moveTo(bx + (i === 0 ? 4 : -4), -26);
        X.lineTo(bx + (i === 0 ? 18 : -18), lift + 2);
        X.stroke();
      });
      X.restore();
    }

    /* ---- the quip -------------------------------------------------------- */
    var aq = AMB_QUIPS[_coda.v % AMB_QUIPS.length];
    var aline = (beat % 2 === 0) ? aq[0] : aq[1];
    var aa = bf < 0.14 ? bf / 0.14 : (bf > 0.86 ? (1 - bf) / 0.14 : 1);
    X.save();
    X.globalAlpha = 0.75 * aa;
    shadowText(aline, W / 2, H - 30 * scale, 9 * scale,
               (beat % 2 === 0) ? DIM : AMBER, 'center');
    X.restore();
  }

  var CODA_QUIPS = [
    ['THEATRE TWO. TELL THEM NOW, NOT SOON.',      'I HAVE THE HEAD. GO.'],
    ['WHO DROVE THAT?',                            'GOOD. TELL THEM SO.'],
    ['PAGE THE ANAESTHETIST.',                     'ALREADY DID. HOLD THE LIFT.'],
    ['THIRD ONE TONIGHT.',                         'LONG WINTER.'],
    ['SIX MINUTES FROM THE VALLEY.',               'THEN LET US NOT WASTE THEM.'],
    ['MIND THE CORNER.',                           'MIND IT YOURSELF, DOCTOR.']
  ];

  /* one wall segment: a panel, sometimes a door, sometimes a window band */
  function codaWall(x, y0, y1, kind, hex) {
    X.fillStyle = hex;
    if (kind === 0) {
      X.fillRect(x, y0, 3, y1 - y0);                     // a joint
    } else if (kind === 1) {
      X.fillRect(x, y1 - (y1 - y0) * 0.62, 46, (y1 - y0) * 0.62);  // a door
      X.fillStyle = '#0a0e16';
      X.fillRect(x + 6, y1 - (y1 - y0) * 0.50, 34, (y1 - y0) * 0.22);
    } else {
      X.fillRect(x, y0 + (y1 - y0) * 0.18, 62, (y1 - y0) * 0.20);  // a window
    }
  }

  function drawGroundCoda() {
    var t = _coda.t;
    var scale = Math.min(W / 960, H / 600);
    var BEATS = 5, BEAT = 4.4;
    var beat = Math.floor(t / BEAT) % BEATS;
    var bf = (t % BEAT) / BEAT;                 // 0..1 within the beat

    /* the corridor: institutional green low, pale above. Era shifts the tint,
     * because a 1950s corridor and a modern one are different rooms. */
    var eraTint = ['#20302c', '#20302c', '#22322e', '#243430',
                   '#26322f', '#243231', '#222f31', '#1f2c30'];
    var lo = eraTint[(_coda.v >>> 3) % eraTint.length];
    var g = X.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0c1216');
    g.addColorStop(0.42, '#16201f');
    g.addColorStop(0.62, lo);
    g.addColorStop(1, '#090d11');
    X.fillStyle = g;
    X.fillRect(0, 0, W, H);

    var ceil = H * 0.22, floor = H * 0.78;

    /* THE WALL, sliding. Speed drops to nothing in the elevator, which is the
     * cheapest possible way to say "we have stopped moving forward". */
    var moving = (beat !== 3);
    var speed = moving ? 210 : 0;
    var off = (t * speed) % 150;
    X.save();
    X.globalAlpha = 0.55;
    for (var wx = -150; wx < W + 150; wx += 150) {
      var x = wx - off;
      codaWall(x, ceil, floor, 0, '#3c4f49');
      codaWall(x + 40, ceil, floor, ((x | 0) / 150 | 0) % 3 === 0 ? 1 : 2,
               '#33443f');
    }
    X.restore();

    /* floor and ceiling lines */
    X.strokeStyle = 'rgba(150,175,168,0.30)';
    X.lineWidth = Math.max(1, 1.4 * scale);
    X.beginPath(); X.moveTo(0, floor); X.lineTo(W, floor); X.stroke();
    X.beginPath(); X.moveTo(0, ceil); X.lineTo(W, ceil); X.stroke();

    /* the strip lights overhead, going by */
    X.save();
    X.globalAlpha = 0.5;
    X.fillStyle = '#cfe6df';
    for (var lx = -220; lx < W + 220; lx += 220) {
      X.fillRect(lx - (t * speed * 1.0) % 220, ceil + 6 * scale, 90 * scale, 4 * scale);
    }
    X.restore();

    /* ---- beat set pieces ------------------------------------------------ */
    if (beat === 0) {
      /* the bay doors swinging shut behind them */
      var sw = Math.min(1, bf * 2.2);
      X.fillStyle = '#0d1418';
      X.fillRect(0, ceil, (W * 0.16) * (1 - sw * 0.75), floor - ceil);
    } else if (beat === 2) {
      /* THE CORNER: a wall edge sweeps across and the corridor turns. */
      var cx = W * 1.15 - bf * W * 1.5;
      X.fillStyle = '#101a1c';
      X.fillRect(cx, ceil - 8 * scale, W, floor - ceil + 16 * scale);
      X.strokeStyle = 'rgba(170,200,192,0.45)';
      X.beginPath(); X.moveTo(cx, ceil - 8 * scale);
      X.lineTo(cx, floor + 8 * scale); X.stroke();
    } else if (beat === 3) {
      /* THE ELEVATOR: doors close over the frame, indicator climbs. */
      var cl = Math.min(1, bf * 1.7);
      var opn = bf > 0.82 ? (bf - 0.82) / 0.18 : 0;
      var half = (W * 0.5) * (cl - opn);
      X.fillStyle = '#2b3a3a';
      X.fillRect(0, ceil, half, floor - ceil);
      X.fillRect(W - half, ceil, half, floor - ceil);
      X.strokeStyle = 'rgba(190,215,208,0.5)';
      X.beginPath(); X.moveTo(half, ceil); X.lineTo(half, floor); X.stroke();
      X.beginPath(); X.moveTo(W - half, ceil); X.lineTo(W - half, floor); X.stroke();
      /* the floor indicator, counting up */
      var fl = 1 + Math.floor(bf * 4);
      shadowText('\u25b2  ' + fl, W / 2, ceil - 14 * scale, 12 * scale,
                 AMBER, 'center');
    } else if (beat === 4) {
      /* THE O.R.: double doors with the round windows, and the lamp. */
      var dx = W * 0.62 - bf * W * 0.28;
      X.fillStyle = '#243a3c';
      X.fillRect(dx, ceil, W - dx, floor - ceil);
      X.strokeStyle = 'rgba(200,225,218,0.55)';
      X.beginPath(); X.moveTo(dx + (W - dx) / 2, ceil);
      X.lineTo(dx + (W - dx) / 2, floor); X.stroke();
      X.fillStyle = '#0a0e12';
      X.beginPath();
      X.arc(dx + (W - dx) * 0.26, ceil + (floor - ceil) * 0.34, 22 * scale,
            0, Math.PI * 2);
      X.fill();
      X.beginPath();
      X.arc(dx + (W - dx) * 0.74, ceil + (floor - ceil) * 0.34, 22 * scale,
            0, Math.PI * 2);
      X.fill();
      /* the theatre lamp glowing through */
      X.save();
      X.globalAlpha = 0.20 + 0.06 * Math.sin(t * 2.0);
      X.fillStyle = '#e8f4ef';
      X.beginPath();
      X.arc(dx + (W - dx) * 0.5, ceil + (floor - ceil) * 0.30, 70 * scale,
            0, Math.PI * 2);
      X.fill();
      X.restore();
      shadowText('OPERATING', dx + (W - dx) * 0.5, ceil - 14 * scale,
                 10 * scale, GREEN, 'center');
    }

    /* ---- the party: gurney, patient, doctor, two nurses ------------------ */
    var gx = W * 0.46, gy = floor;
    var bob = moving ? Math.sin(t * 7.4) * 1.6 * scale : 0;

    X.save();
    X.translate(gx, gy + bob);
    X.scale(scale, scale);
    X.fillStyle = '#05080c';
    X.strokeStyle = '#05080c';
    X.lineWidth = 3;

    /* the trolley */
    X.fillRect(-62, -46, 130, 6);
    X.fillRect(-58, -40, 4, 34);
    X.fillRect(60, -40, 4, 34);
    X.beginPath(); X.arc(-54, -4, 5, 0, Math.PI * 2); X.fill();
    X.beginPath(); X.arc(60, -4, 5, 0, Math.PI * 2); X.fill();
    /* the patient, covered, head slightly raised */
    X.fillRect(-46, -56, 104, 10);
    X.beginPath(); X.arc(-46, -58, 8, 0, Math.PI * 2); X.fill();
    /* the drip stand, which is the one silhouette that says HOSPITAL */
    X.fillRect(56, -104, 3, 60);
    X.fillRect(48, -108, 20, 5);
    X.fillRect(58, -100, 9, 14);

    /* THE DOCTOR at the head, with the reflector. */
    var stride = moving ? Math.sin(t * 7.4) * 6 : 0;
    (function (bx, mirror) {
      X.fillRect(bx - 5, -92, 11, 30);                     // torso
      X.beginPath(); X.arc(bx, -98, 7, 0, Math.PI * 2); X.fill();
      X.beginPath(); X.moveTo(bx - 2, -62); X.lineTo(bx - 4 - stride, -6); X.stroke();
      X.beginPath(); X.moveTo(bx + 2, -62); X.lineTo(bx + 4 + stride, -6); X.stroke();
      X.beginPath(); X.moveTo(bx + 4, -86); X.lineTo(bx + 16, -50); X.stroke();
      if (mirror) {
        /* THE HEAD MIRROR. One bright dot is enough at this size, and it is
         * the whole reason this character is recognisable. */
        X.save();
        X.fillStyle = '#e9f3ee';
        X.beginPath(); X.arc(bx + 4, -101, 3.4, 0, Math.PI * 2); X.fill();
        X.globalAlpha = 0.35;
        X.beginPath(); X.arc(bx + 4, -101, 7, 0, Math.PI * 2); X.fill();
        X.restore();
        X.fillStyle = '#05080c';
      }
    })(-74, true);

    /* the nurses, pushing */
    (function (bx) {
      X.fillRect(bx - 5, -90, 10, 28);
      X.beginPath(); X.arc(bx, -96, 6.5, 0, Math.PI * 2); X.fill();
      X.beginPath(); X.moveTo(bx - 2, -62); X.lineTo(bx - 4 + stride, -6); X.stroke();
      X.beginPath(); X.moveTo(bx + 2, -62); X.lineTo(bx + 4 - stride, -6); X.stroke();
      X.beginPath(); X.moveTo(bx - 4, -84); X.lineTo(bx - 16, -50); X.stroke();
    })(78);
    (function (bx) {
      X.fillRect(bx - 5, -88, 10, 27);
      X.beginPath(); X.arc(bx, -94, 6.2, 0, Math.PI * 2); X.fill();
      X.beginPath(); X.moveTo(bx - 2, -61); X.lineTo(bx - 5 - stride, -6); X.stroke();
      X.beginPath(); X.moveTo(bx + 2, -61); X.lineTo(bx + 5 + stride, -6); X.stroke();
      X.beginPath(); X.moveTo(bx - 4, -82); X.lineTo(bx - 18, -52); X.stroke();
    })(96);
    X.restore();

    /* ---- the quip -------------------------------------------------------- */
    var qs = CODA_QUIPS[_coda.v % CODA_QUIPS.length];
    var line = (beat % 2 === 0) ? qs[0] : qs[1];
    var qa = bf < 0.14 ? bf / 0.14 : (bf > 0.86 ? (1 - bf) / 0.14 : 1);
    X.save();
    X.globalAlpha = 0.75 * qa;
    shadowText(line, W / 2, H - 30 * scale, 9 * scale,
               (beat % 2 === 0) ? DIM : AMBER, 'center');
    X.restore();
  }

  function drawEntry(entry) {
    /* the veil, when the coda is running: the same dark wash the attract
     * title uses over the road, so the aircraft reads as a scene playing
     * BEHIND the text rather than as a picture the text is sitting on */
    var scale = panel('RANKED  ' + (entry.place + 1), 'ENTER YOUR INITIALS',
                      _coda.on);
    var S = global.AidScores;
    for (var i = 0; i < S.NAME_LEN; i++) {
      var on = i === entry.pos;
      shadowText(S.charAt(entry.idx[i]), W / 2 + (i - 1) * 60 * scale, H * 0.5,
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

  /* THE ANTI-STROBE BUFFER.
   *
   * Before wiping the overlay we keep the pixels. If the frame that was about
   * to be drawn throws, main.js puts these back rather than leaving the screen
   * blank -- so a recurring fault shows as a frozen picture, never a flash.
   *
   * Copied at device resolution into an offscreen canvas; one blit per frame
   * and no allocation after the first. */
  var _keep = null, _keepOk = false;
  function clear() {
    try {
      if (!_keep) _keep = document.createElement('canvas');
      if (_keep.width !== C.width || _keep.height !== C.height) {
        _keep.width = C.width; _keep.height = C.height;
      }
      var kx = _keep.getContext('2d');
      kx.clearRect(0, 0, _keep.width, _keep.height);
      kx.drawImage(C, 0, 0);
      _keepOk = true;
    } catch (e) { _keepOk = false; }
    X.clearRect(0, 0, W, H);
  }

  function restoreLastFrame() {
    if (!_keepOk || !_keep) return;
    X.save();
    X.setTransform(1, 0, 0, 1, 0, 0);
    X.clearRect(0, 0, C.width, C.height);
    X.drawImage(_keep, 0, 0);
    X.restore();
  }

  global.AidUI = {
    init: init, resize: resize, clear: clear,
    restoreLastFrame: restoreLastFrame,
    drawHUD: drawHUD, drawNav: drawNav, navTier: navTier, drawSplash: drawSplash, drawHowTo: drawHowTo,
    drawScores: drawScores, drawSelect: drawSelect, drawDispatch: drawDispatch,
    drawSourceTally: drawSourceTally,
    drawResult: drawResult, drawPause: drawPause,
    drawAirCoda: drawAirCoda, airCodaTick: airCodaTick,
    airCodaStart: airCodaStart, airCodaStop: airCodaStop,
    airCodaOn: airCodaOn,
    drawEntry: drawEntry, drawCredits: drawCredits,
    drawDedication: drawDedication,
    drawHorrorSplash: drawHorrorSplash,
    creditTick: creditTick,
    drawAirTable: drawAirTable,
    positionMusicMini: positionMusicMini,
    get dispatchTreeLayout() { return _dispatchTreeLayout; },
    howToPages: HOWTO_PAGES.length,
    /* + road-test, air table, WHEN THE MAP LIES, dedication (always last) */
    creditPages: CREDIT_PAGES.length + 4,
    onPhase: function () {},
    get ctx() { return X; },
    get width() { return W; },
    get height() { return H; }
  };
})(window);



