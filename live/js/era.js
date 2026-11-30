/* era.js — what Mount Baker Highway looked like, decade by decade.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * Eight eras, 1950s..2020s. Selecting one rewrites the rig, the livery, the
 * pole heads, the paint on the road, the sign faces, the guardrail, the colour
 * grade, and which businesses are standing. Numbers that the kernel owns
 * (posted limits, vehicle envelopes, pole design index) are READ from it here
 * rather than duplicated — this file is presentation, aid_kernel.c is truth.
 *
 * Confidence is not uniform and docs/ERA_RESEARCH.md says which is which.
 * Well-established: the 1971 MUTCD move to yellow centrelines for opposing
 * traffic, the 1974–1995 national 55, Washington's 1964 renumbering (Mount
 * Baker Highway was signed as a secondary state highway before it became 542).
 * Best guess, marked as such: exact pole rebuild vintages, individual business
 * open/close years, and the precise decade a given chicane was eased.
 */
(function (global) {
  'use strict';

  var ERAS = [
    {
      id: 'e1950', label: '1950s', year: 1955, decade: 1950,
      blurb: 'Two lanes of oiled macadam, white centre line, wood guardrail.',
      sky: 0x9fb6c8, horizon: 0xd8d2c0, fog: 0xc2c8c6, fogNear: 260, fogFar: 1500,
      asphalt: 0x4a4744, shoulder: 0x6b6355, stripe: 0xf2efe4, stripeStyle: 'white',
      forest: 0x2f4a2c, meadow: 0x6b7a45, rock: 0x6e6a63, snow: 0xe8eef2,
      grade: { sat: 0.62, contrast: 1.10, warm: 0.16, vignette: 0.34, grain: 0.20 },
      rig: {
        name: 'Cadillac-type ambulance', body: 'sedan',
        paint: 0xf2f2ef, trim: 0x9a1f1f, beacon: 'gumball_red',
        marking: 'GLACIER FIRE & RESCUE', district: 'FIRE DISTRICT 14'
      },
      guardrail: 'wood_post', shieldStyle: 'ssh', signFace: 'prewar',
      roadWidth: 6.4, poleTarget: 1
    },
    {
      id: 'e1960', label: '1960s', year: 1965, decade: 1960,
      blurb: 'Renumbered to 542. Wider shoulders, the first steel W-beam.',
      sky: 0x93b0c6, horizon: 0xd2cebe, fog: 0xbcc4c3, fogNear: 280, fogFar: 1650,
      asphalt: 0x474441, shoulder: 0x6a6355, stripe: 0xf4f1e6, stripeStyle: 'white',
      forest: 0x2d4a2a, meadow: 0x6d7d46, rock: 0x6c6862, snow: 0xe9eff3,
      grade: { sat: 0.70, contrast: 1.08, warm: 0.13, vignette: 0.30, grain: 0.16 },
      rig: {
        name: 'Pontiac-type ambulance', body: 'sedan',
        paint: 0xf4f4f0, trim: 0xa62222, beacon: 'gumball_red',
        marking: 'GLACIER FIRE & RESCUE', district: 'FIRE DISTRICT 14'
      },
      guardrail: 'wbeam_wood_post', shieldStyle: 'wa', signFace: 'mutcd61',
      roadWidth: 6.7, poleTarget: 2
    },
    {
      id: 'e1970', label: '1970s', year: 1976, decade: 1970,
      blurb: 'Yellow centre line. Federal 55 on every sign in the county.',
      sky: 0x8fa9be, horizon: 0xcdc6b4, fog: 0xb6bdba, fogNear: 260, fogFar: 1550,
      asphalt: 0x454340, shoulder: 0x685f52, stripe: 0xe8c53a, stripeStyle: 'yellow',
      forest: 0x2b472a, meadow: 0x6b7a45, rock: 0x6a665f, snow: 0xe7edf1,
      grade: { sat: 0.78, contrast: 1.05, warm: 0.20, vignette: 0.28, grain: 0.14 },
      rig: {
        name: 'Modular van ambulance', body: 'van',
        paint: 0xf6f6f2, trim: 0xd8541c, beacon: 'bar_red',
        marking: 'GLACIER FIRE & RESCUE', district: 'FIRE DISTRICT 14'
      },
      guardrail: 'wbeam', shieldStyle: 'wa', signFace: 'mutcd71',
      roadWidth: 6.7, poleTarget: 3
    },
    {
      id: 'e1980', label: '1980s', year: 1986, decade: 1980,
      blurb: 'Type II vans, orange stripe, reflective sheeting on everything.',
      sky: 0x8ba7c0, horizon: 0xc9c3b3, fog: 0xb2bab8, fogNear: 300, fogFar: 1750,
      asphalt: 0x434140, shoulder: 0x675f53, stripe: 0xe9c63c, stripeStyle: 'yellow',
      forest: 0x2a4529, meadow: 0x6a7944, rock: 0x69655e, snow: 0xe8eef2,
      grade: { sat: 0.88, contrast: 1.04, warm: 0.10, vignette: 0.24, grain: 0.10 },
      rig: {
        name: 'Type II van', body: 'van',
        paint: 0xf7f7f4, trim: 0xe0621f, beacon: 'bar_red',
        marking: 'GLACIER FIRE & RESCUE', district: 'FIRE DISTRICT 14'
      },
      guardrail: 'wbeam', shieldStyle: 'wa', signFace: 'mutcd71',
      roadWidth: 6.9, poleTarget: 4
    },
    {
      id: 'e1990', label: '1990s', year: 1996, decade: 1990,
      blurb: 'Type I box on a chassis cab. The 55 comes off the freeway.',
      sky: 0x88a5c2, horizon: 0xc6c1b3, fog: 0xafb8b7, fogNear: 320, fogFar: 1900,
      asphalt: 0x424140, shoulder: 0x665e52, stripe: 0xeac83e, stripeStyle: 'yellow',
      forest: 0x29442a, meadow: 0x697843, rock: 0x68645d, snow: 0xe9eff3,
      grade: { sat: 0.95, contrast: 1.02, warm: 0.05, vignette: 0.20, grain: 0.07 },
      rig: {
        name: 'Type I modular', body: 'box',
        paint: 0xf8f8f6, trim: 0xd4141c, beacon: 'lightbar',
        marking: 'GLACIER FIRE & RESCUE', district: 'WHATCOM CO. FIRE DIST. 14'
      },
      guardrail: 'wbeam', shieldStyle: 'wa', signFace: 'mutcd88',
      roadWidth: 7.0, poleTarget: 5
    },
    {
      id: 'e2000', label: '2000s', year: 2006, decade: 2000,
      blurb: 'Raptor-safe rebuild: the arms come off, the phases go vertical.',
      sky: 0x86a4c4, horizon: 0xc4bfb2, fog: 0xadb6b6, fogNear: 340, fogFar: 2050,
      asphalt: 0x414040, shoulder: 0x655d51, stripe: 0xebc940, stripeStyle: 'yellow',
      forest: 0x28432a, meadow: 0x687742, rock: 0x67635c, snow: 0xeaf0f4,
      grade: { sat: 1.00, contrast: 1.00, warm: 0.00, vignette: 0.16, grain: 0.05 },
      rig: {
        name: 'Type I modular, diesel', body: 'box',
        paint: 0xf9f9f7, trim: 0xc8111a, beacon: 'lightbar',
        marking: 'GLACIER FIRE & RESCUE', district: 'WHATCOM CO. FIRE DIST. 14'
      },
      guardrail: 'wbeam', shieldStyle: 'wa', signFace: 'mutcd03',
      roadWidth: 7.0, poleTarget: 6
    },
    {
      id: 'e2010', label: '2010s', year: 2016, decade: 2010,
      blurb: 'Chevron battenburg, LED bar, avian diverters on the long spans.',
      sky: 0x85a3c5, horizon: 0xc3beb1, fog: 0xacb5b5, fogNear: 360, fogFar: 2200,
      asphalt: 0x403f3f, shoulder: 0x645c50, stripe: 0xecca42, stripeStyle: 'yellow',
      forest: 0x27422a, meadow: 0x677641, rock: 0x66625b, snow: 0xebf1f5,
      grade: { sat: 1.04, contrast: 0.99, warm: -0.03, vignette: 0.13, grain: 0.03 },
      rig: {
        name: 'Type I, battenburg', body: 'box',
        paint: 0xfafaf8, trim: 0xbf0f18, beacon: 'led_bar',
        marking: 'GLACIER FIRE & RESCUE', district: 'WHATCOM CO. FIRE DIST. 14'
      },
      guardrail: 'wbeam_cable', shieldStyle: 'wa', signFace: 'mutcd09',
      roadWidth: 7.2, poleTarget: 7
    },
    {
      id: 'e2020', label: '2020s', year: 2025, decade: 2020,
      blurb: 'Composite poles through the burn scars. Everything is brighter.',
      sky: 0x84a2c6, horizon: 0xc2bdb0, fog: 0xabb4b4, fogNear: 380, fogFar: 2350,
      asphalt: 0x3f3e3e, shoulder: 0x635b4f, stripe: 0xedcb44, stripeStyle: 'yellow',
      forest: 0x26412a, meadow: 0x667540, rock: 0x65615a, snow: 0xecf2f6,
      grade: { sat: 1.08, contrast: 0.98, warm: -0.05, vignette: 0.11, grain: 0.02 },
      rig: {
        name: 'Type I, current', body: 'box',
        paint: 0xfbfbf9, trim: 0xb70d16, beacon: 'led_bar',
        marking: 'GLACIER FIRE & RESCUE', district: 'WHATCOM CO. FIRE DIST. 14'
      },
      guardrail: 'wbeam_cable', shieldStyle: 'wa', signFace: 'mutcd09',
      roadWidth: 7.2, poleTarget: 8
    }
  ];

  /* Roadside businesses along SR-542, gated by era. `mp` is the milepost the
   * place is placed at; `open`/`close` bracket the years it stands. Places
   * Douglas named are marked source:'douglas'; the rest are the generic
   * roadside furniture a two-lane mountain highway carries, and are marked
   * source:'generic' so nobody mistakes them for a claim about a real firm.
   * See docs/ERA_RESEARCH.md. */
  var PLACES = [
    { id: 'carols_coffee_cup', name: "CAROL'S COFFEE CUP", mp: 22.5, side: -1,
      open: 1948, close: 1996, kind: 'diner', source: 'douglas' },
    /* THE HIGHWAY DEPARTMENT STATION, MP 46. Douglas: "please immediately add
     * those buildings so they appear on the right-side of the road as you go
     * towards Bellingham, right at mile 46."
     *
     * Side 1 is the north side, which IS the right-hand side descending -- the
     * same side the powerhouse sits on at 41. This is the WSDOT maintenance
     * yard that keeps the upper highway open: the shop where the plows live,
     * and the sand and chain-up shed beside it. It is also the checkpoint the
     * game already names at MP 46, so until now the player passed a checkpoint
     * called HIGHWAY DEPT with nothing there to see. */
    { id: 'wsdot_shop', name: 'HIGHWAY DEPT SHOP', mp: 46.05, side: 1,
      open: 1930, close: 2100, kind: 'maintenance', source: 'douglas' },
    { id: 'wsdot_sandshed', name: 'SAND SHED', mp: 45.92, side: 1,
      open: 1930, close: 2100, kind: 'shed', source: 'douglas' },
    { id: 'nooksack_powerhouse', name: 'NOOKSACK FALLS POWERHOUSE', mp: 41.0, side: 1,
      open: 1906, close: 2100, kind: 'powerhouse', source: 'osm' },
    /* Glacier landmarks are authored in local_knowledge (Graham's, ski shop,
     * North Fork, FS Public Service Center at MP 34 left-westbound, Gallup /
     * Glacier creeks). Keep only sparse era fallbacks that do not fight them. */
    { id: 'maple_falls_garage', name: 'MAPLE FALLS GARAGE', mp: 27.5, side: 1,
      open: 1950, close: 2100, kind: 'garage', source: 'generic' },
    { id: 'kendall_motel', name: 'MOTEL', mp: 25.0, side: -1,
      open: 1955, close: 2004, kind: 'motel', source: 'generic' },
    { id: 'deming_tavern', name: 'TAVERN', mp: 21.0, side: 1,
      open: 1950, close: 2100, kind: 'tavern', source: 'generic' },
    { id: 'nugents_corner', name: "NUGENT'S CORNER", mp: 15.5, side: -1,
      open: 1950, close: 2100, kind: 'store', source: 'generic' },
    { id: 'gas_stop_1960', name: 'SERVICE', mp: 29.0, side: 1,
      open: 1952, close: 1988, kind: 'gas', source: 'generic' },
    { id: 'ski_lodge', name: 'MT BAKER SKI AREA', mp: 52.0, side: -1,
      open: 1950, close: 2100, kind: 'lodge', source: 'generic' },
    { id: 'heather_meadows', name: 'HEATHER MEADOWS', mp: 54.0, side: 1,
      open: 1950, close: 2100, kind: 'lodge', source: 'generic' }
  ];

  /* Three rigs per decade — the types a rural fire district genuinely had a
   * choice between in that decade, named by what they ARE rather than by who
   * built them. The industry's own vocabulary is functional (Type I, Type II,
   * Type III, professional car, combination coach), which is convenient: it
   * describes the vehicle exactly and names nobody's product.
   *
   * The Road & Track-style numbers are FICTIONAL and the spec card says so on
   * its face. They are tuned to sit in the right neighbourhood for the
   * chassis family and to make the era tradeoff legible: the old professional
   * cars are quick and appalling in a corner, the modern boxes are heavy,
   * planted, and kind to the patient.
   *
   * `k` scales the kernel envelope for that rig: power, brake, grip, top,
   * mass. The kernel still owns the ladder; this is a per-rig trim on it. */
  var RIGS = [
    [ // 1950s
      { id: 'r50a', name: 'PROFESSIONAL CAR', sub: 'LONG-ROOF AMBULANCE',
        body: 'sedan', hp: 230, torque: 340, zeroSixty: 13.2, curb: 2600,
        box: '4-SPEED HYDRA-MATIC', k: [1.00, 1.00, 1.00, 1.00, 1.00] },
      { id: 'r50b', name: 'COMBINATION COACH', sub: 'AMBULANCE / HEARSE',
        body: 'sedan', hp: 210, torque: 330, zeroSixty: 14.6, curb: 2750,
        box: '4-SPEED HYDRA-MATIC', k: [0.94, 1.04, 1.03, 0.95, 1.06] },
      { id: 'r50c', name: 'PANEL CARRYALL', sub: 'LIGHT TRUCK CHASSIS',
        body: 'van', hp: 150, torque: 300, zeroSixty: 19.0, curb: 2400,
        box: '3-SPEED MANUAL', k: [0.82, 1.02, 0.96, 0.80, 0.92] }
    ],
    [ // 1960s
      { id: 'r60a', name: 'PROFESSIONAL CAR', sub: 'HIGH-HEADROOM',
        body: 'sedan', hp: 325, torque: 430, zeroSixty: 11.0, curb: 2750,
        box: '3-SPEED TURBO HYDRA-MATIC', k: [1.00, 1.00, 1.00, 1.00, 1.00] },
      { id: 'r60b', name: 'LANDAU COMBINATION', sub: 'LOW-ROOF',
        body: 'sedan', hp: 300, torque: 410, zeroSixty: 11.8, curb: 2820,
        box: '3-SPEED TURBO HYDRA-MATIC', k: [0.96, 1.03, 1.02, 0.97, 1.03] },
      { id: 'r60c', name: 'SUBURBAN WAGON', sub: 'PANEL CONVERSION',
        body: 'van', hp: 195, torque: 340, zeroSixty: 16.4, curb: 2500,
        box: '3-SPEED AUTOMATIC', k: [0.84, 1.02, 0.97, 0.84, 0.91] }
    ],
    [ // 1970s
      { id: 'r70a', name: 'TYPE II VAN', sub: 'RAISED-ROOF CONVERSION',
        body: 'van', hp: 200, torque: 320, zeroSixty: 16.8, curb: 2900,
        box: '3-SPEED TORQUEFLITE', k: [1.00, 1.00, 1.00, 1.00, 1.00] },
      { id: 'r70b', name: 'TYPE I MODULAR', sub: 'LIGHT TRUCK CHASSIS',
        body: 'box', hp: 215, torque: 360, zeroSixty: 18.9, curb: 3400,
        box: '3-SPEED AUTOMATIC', k: [0.97, 1.06, 1.03, 0.92, 1.17] },
      { id: 'r70c', name: 'PROFESSIONAL CAR', sub: 'THE LAST OF THEM',
        body: 'sedan', hp: 250, torque: 380, zeroSixty: 13.4, curb: 2900,
        box: '3-SPEED AUTOMATIC', k: [1.06, 0.94, 0.96, 1.10, 1.00] }
    ],
    [ // 1980s
      { id: 'r80a', name: 'TYPE II VAN', sub: 'HIGH-TOP',
        body: 'van', hp: 190, torque: 300, zeroSixty: 17.5, curb: 3100,
        box: '4-SPEED AUTOMATIC O/D', k: [1.00, 1.00, 1.00, 1.00, 1.00] },
      { id: 'r80b', name: 'TYPE III VAN-CAB', sub: 'MODULE ON VAN CAB',
        body: 'box', hp: 210, torque: 345, zeroSixty: 19.8, curb: 3700,
        box: '4-SPEED AUTOMATIC O/D', k: [0.98, 1.05, 1.03, 0.94, 1.19] },
      { id: 'r80c', name: 'TYPE I MODULAR', sub: 'CHASSIS CAB',
        body: 'box', hp: 225, torque: 380, zeroSixty: 20.6, curb: 4000,
        box: '4-SPEED AUTOMATIC O/D', k: [0.99, 1.08, 1.05, 0.92, 1.29] }
    ],
    [ // 1990s
      { id: 'r90a', name: 'TYPE I MODULAR', sub: 'DIESEL CHASSIS CAB',
        body: 'box', hp: 215, torque: 450, zeroSixty: 19.4, curb: 3900,
        box: '4-SPEED ELECTRONIC O/D', k: [1.00, 1.00, 1.00, 1.00, 1.00] },
      { id: 'r90b', name: 'TYPE III VAN-CAB', sub: 'DIESEL',
        body: 'box', hp: 190, torque: 420, zeroSixty: 20.8, curb: 3750,
        box: '4-SPEED ELECTRONIC O/D', k: [0.95, 0.98, 1.01, 0.97, 0.96] },
      { id: 'r90c', name: 'TYPE II HIGH-TOP', sub: 'VAN CONVERSION',
        body: 'van', hp: 200, torque: 380, zeroSixty: 17.2, curb: 3300,
        box: '4-SPEED ELECTRONIC O/D', k: [1.02, 0.94, 0.97, 1.06, 0.85] }
    ],
    [ // 2000s
      { id: 'r00a', name: 'TYPE I MODULAR', sub: 'HEAVY DIESEL',
        body: 'box', hp: 325, torque: 570, zeroSixty: 15.6, curb: 4400,
        box: '5-SPEED TORQUE-CONVERTER', k: [1.00, 1.00, 1.00, 1.00, 1.00] },
      { id: 'r00b', name: 'TYPE III VAN-CAB', sub: 'DIESEL MODULE',
        body: 'box', hp: 250, torque: 480, zeroSixty: 17.4, curb: 4100,
        box: '5-SPEED TORQUE-CONVERTER', k: [0.94, 0.98, 1.01, 0.97, 0.93] },
      { id: 'r00c', name: 'TYPE II HIGH-ROOF', sub: 'TALL VAN',
        body: 'van', hp: 154, torque: 330, zeroSixty: 19.8, curb: 3600,
        box: '5-SPEED AUTOMATIC', k: [0.88, 0.96, 1.03, 0.94, 0.82] }
    ],
    [ // 2010s
      { id: 'r10a', name: 'TYPE I HEAVY', sub: 'MODULAR, BATTENBURG',
        body: 'box', hp: 330, torque: 660, zeroSixty: 14.8, curb: 4900,
        box: '6-SPEED TORQUE-CONVERTER', k: [1.00, 1.00, 1.00, 1.00, 1.00] },
      { id: 'r10b', name: 'TYPE III VAN-CAB', sub: 'REMOUNTED MODULE',
        body: 'box', hp: 280, torque: 540, zeroSixty: 16.2, curb: 4500,
        box: '6-SPEED TORQUE-CONVERTER', k: [0.95, 0.98, 1.01, 0.97, 0.92] },
      { id: 'r10c', name: 'TYPE II HIGH-ROOF', sub: 'LONG-WHEELBASE VAN',
        body: 'van', hp: 188, torque: 325, zeroSixty: 18.6, curb: 3900,
        box: '7-SPEED AUTOMATIC', k: [0.90, 0.97, 1.04, 0.96, 0.80] }
    ],
    [ // 2020s
      { id: 'r20a', name: 'TYPE I HEAVY', sub: 'CURRENT MODULAR',
        body: 'box', hp: 350, torque: 700, zeroSixty: 14.2, curb: 5200,
        box: '10-SPEED AUTOMATIC', k: [1.00, 1.00, 1.00, 1.00, 1.00] },
      { id: 'r20b', name: 'TYPE III REMOUNT', sub: 'MODULE ON NEW CHASSIS',
        body: 'box', hp: 300, torque: 580, zeroSixty: 15.6, curb: 4800,
        box: '10-SPEED AUTOMATIC', k: [0.96, 0.99, 1.01, 0.97, 0.92] },
      { id: 'r20c', name: 'TYPE II HIGH-ROOF', sub: 'CURRENT TALL VAN',
        body: 'van', hp: 208, torque: 350, zeroSixty: 17.8, curb: 4100,
        box: '9-SPEED AUTOMATIC', k: [0.92, 0.98, 1.04, 0.96, 0.79] }
    ]
  ];

  // graft the shared livery onto each rig so the renderer needs one shape
  for (var ei = 0; ei < ERAS.length; ei++) {
    var base = ERAS[ei].rig;
    ERAS[ei].rigs = RIGS[ei].map(function (r) {
      return {
        id: r.id, name: r.name, sub: r.sub, body: r.body,
        hp: r.hp, torque: r.torque, zeroSixty: r.zeroSixty, curb: r.curb,
        box: r.box, k: r.k,
        paint: base.paint, trim: base.trim, beacon: base.beacon,
        marking: base.marking, district: base.district
      };
    });
  }

  function byIndex(i) { return ERAS[Math.max(0, Math.min(ERAS.length - 1, i | 0))]; }

  /* AERODYNAMICS, PLAYED COMPLETELY STRAIGHT.
   *
   * Douglas wanted the spec panel done as Road & Track would do a Vector W8 —
   * every comparative figure, deadpan, for an ambulance. The joke only works
   * if the numbers are real, so they are.
   *
   * The honest headline is that a modern Type I has roughly THREE AND A HALF
   * TIMES the drag area of a 1950s professional car. The old rig is quicker
   * flat out not because it has more power but because it is a passenger
   * chassis punching a much smaller hole in the air. A box on a chassis cab is
   * aerodynamically a wardrobe.
   *
   * Cd figures are representative of the body class; frontal area is width x
   * height x a 0.85 fill factor, which is how it is actually estimated. */
  var AERO = {
    sedan: { cd: 0.52, w: 2.05, h: 1.72 },
    van:   { cd: 0.46, w: 2.10, h: 2.36 },
    box:   { cd: 0.71, w: 2.35, h: 2.90 }
  };

  var MPS_MPH = 2.2369363;

  /** The full comparative sheet, derived — never typed.
   *
   * `metric` follows the HUD's own mph/km-h toggle, so a player who picks
   * km/h gets a spec panel that speaks the same language everywhere: km/h,
   * newton-metres, kilograms per kilowatt, metres of braking. Half a data
   * page in the other system would be worse than none. */
  function specSheet(eraIndex, rigIndex, metric) {
    var k = global.AidKernel.api;
    var era = byIndex(eraIndex);
    var rig = era.rigs[Math.max(0, Math.min(2, rigIndex | 0))];
    var env = envelopeFor(eraIndex, rigIndex);
    var a = AERO[rig.body] || AERO.box;

    var area = a.w * a.h * 0.85;
    var cda = a.cd * area;

    // the kernel's grip IS the skidpad number; its brake x grip is the
    // deceleration, so 60-0 falls straight out of v^2 / 2a
    var g = 9.81;
    var decel = env.brake * env.grip;
    var v60 = 26.8224;
    var ft = (v60 * v60) / (2 * Math.max(0.5, decel)) * 3.28084;

    var topMph = env.topSpeed * MPS_MPH;
    var gears = k.ac_gear_count(eraIndex);

    // power-to-weight in the magazine's units: lb per bhp
    var lbPerBhp = (env.mass * 2.20462) / Math.max(1, rig.hp);

    // a standing quarter, estimated the way the back page does it
    var quarter = 6.290 * Math.pow(env.mass * 2.20462 / rig.hp, 1 / 3);

    var topKmh = env.topSpeed * 3.6;
    var kW = rig.hp * 0.7457;
    var nm = rig.torque * 1.35582;
    var kgPerKw = env.mass / Math.max(1, kW);
    var metres = ft / 3.28084;
    // 0-100 km/h runs about 5% longer than 0-60 mph
    var zeroHundred = rig.zeroSixty * 1.05;

    var rows = metric ? [
      ['TOP SPEED', topKmh.toFixed(0) + ' KM/H'],
      ['0-100 KM/H', zeroHundred.toFixed(1) + ' SEC'],
      ['STANDING 400M', (quarter * 1.005).toFixed(1) + ' SEC'],
      ['OUTPUT', Math.round(kW) + ' KW'],
      ['TORQUE', Math.round(nm) + ' NM'],
      ['CURB WEIGHT', Math.round(env.mass) + ' KG'],
      ['KG PER KW', kgPerKw.toFixed(1)],
      ['DRAG COEFF Cd', a.cd.toFixed(2)],
      ['FRONTAL AREA', area.toFixed(2) + ' M2'],
      ['DRAG AREA CdA', cda.toFixed(2) + ' M2'],
      ['SKIDPAD', env.grip.toFixed(2) + ' G'],
      ['BRAKING 100-0', Math.round(metres * 2.78) + ' M'],
      ['GEARBOX', gears + '-SPEED'],
      ['TRANSMISSION', rig.box]
    ] : [
      ['TOP SPEED', topMph.toFixed(0) + ' MPH'],
      ['0-60 MPH', rig.zeroSixty.toFixed(1) + ' SEC'],
      ['STANDING 1/4', quarter.toFixed(1) + ' SEC'],
      ['OUTPUT', rig.hp + ' BHP'],
      ['TORQUE', rig.torque + ' LB-FT'],
      ['CURB WEIGHT', Math.round(env.mass * 2.20462) + ' LB'],
      ['LB PER BHP', lbPerBhp.toFixed(1)],
      ['DRAG COEFF Cd', a.cd.toFixed(2)],
      ['FRONTAL AREA', (area * 10.7639).toFixed(1) + ' SQ FT'],
      ['DRAG AREA CdA', cda.toFixed(2) + ' M2'],
      ['SKIDPAD', env.grip.toFixed(2) + ' G'],
      ['BRAKING 60-0', Math.round(ft) + ' FT'],
      ['GEARBOX', gears + '-SPEED'],
      ['TRANSMISSION', rig.box]
    ];

    return {
      name: rig.name, sub: rig.sub, body: rig.body, metric: !!metric,
      rows: rows,
      topMph: topMph, topKmh: topKmh,
      cda: cda, cd: a.cd, area: area,
      skidpad: env.grip, brakeFt: ft, brakeM: metres,
      lbPerBhp: lbPerBhp, kgPerKw: kgPerKw
    };
  }

  /** Every rig in every era, for the comparative page. */
  function allSpecs(metric) {
    var out = [];
    for (var e = 0; e < ERAS.length; e++) {
      for (var r = 0; r < 3; r++) {
        var s = specSheet(e, r, metric);
        s.era = ERAS[e].label;
        out.push(s);
      }
    }
    return out;
  }

  /** Apply a rig's trim to the era's kernel envelope. */
  function envelopeFor(eraIndex, rigIndex) {
    var k = global.AidKernel.api;
    var v = k.ac_era_vehicle(eraIndex);
    var era = byIndex(eraIndex);
    var rig = era.rigs[Math.max(0, Math.min(2, rigIndex | 0))];
    return {
      power: v.power * rig.k[0], brake: v.brake * rig.k[1],
      grip: v.grip * rig.k[2], topSpeed: v.topSpeed * rig.k[3],
      mass: v.mass * rig.k[4], rig: rig
    };
  }

  function placesFor(year) {
    return PLACES.filter(function (p) { return year >= p.open && year <= p.close; });
  }

  /* Which pole head a given pole wears in a given year: it cannot wear a
   * design newer than the year being viewed, so an era rewind puts the old
   * arms back. Falls through to the kernel for the design ladder itself. */
  /* THE ROUTE IS PART OF THE ANSWER, because a utility's construction standard
   * is a fact about a ROAD as much as about a year. Douglas gave the Lynden
   * truss's distribution road by road; the enum has to agree with the one in
   * aid_kernel.c and its twin, so it is written down once here. */
  var POLE_ROUTE = {
    baker_stjoe: 0, nooksack_sr9: 1, everson_north: 1, sumas_north: 1,
    skagit_sr20: 2, polerd_west: 3, axton_west: 3,
    lynden_west: 4, harborview_i5: 7, i5_north_peacearch: 7,
    chuckanut_sr11: 2,  /* coastal secondary — share SR-20 pole family */
    kincaid_st: 2,      /* Mount Vernon arterial / hill streets — secondary poles */
    whatcom_lakes: 2,   /* city shoreline / Britton — secondary poles */
    /* 2026-09-18: SR-547 had route 5 in the kernel and the NL line in
     * poles.js from the start, but the stage was never entered here (it fell
     * to 8, "other") and no poles_kendall_sr547.json was ever built -- which
     * is the whole answer to Douglas's "what happened to the NL-series
     * poles on SR-547": there never were any to lose. Built now from the
     * border power extract: 66 mapped poles, 264 on mapped conductor. */
    kendall_sr547: 5,
    guide_sr539: 6      /* the Guide: route 6 existed in the kernel, never entered here */
  };
  function poleRouteId(stageId) {
    var r = POLE_ROUTE[stageId];
    return r === undefined ? 8 : r;
  }

  function poleDesignAt(rebuiltYear, viewYear, milepost, stageId) {
    var k = global.AidKernel.api;
    var y = Math.min(rebuiltYear, viewYear);
    if (milepost !== undefined && stageId !== undefined &&
        k.ac_pole_design_route) {
      return k.ac_pole_design_route(y, Math.round(milepost * 10),
                                    poleRouteId(stageId));
    }
    if (milepost !== undefined && k.ac_pole_design_at) {
      return k.ac_pole_design_at(y, Math.round(milepost * 10));
    }
    return k.ac_pole_design(y);
  }

  /* Was this pole even standing yet? The line reached the upper highway with
   * the powerhouse; below Glacier it is older. */
  function poleStandingAt(rebuiltYear, viewYear) {
    return viewYear >= 1906 && rebuiltYear - 30 <= viewYear;
  }

  global.AidEra = {
    list: ERAS,
    byIndex: byIndex,
    count: ERAS.length,
    places: PLACES,
    placesFor: placesFor,
    poleDesignAt: poleDesignAt,
    poleRouteId: poleRouteId,
    POLE_ROUTE: POLE_ROUTE,
    poleStandingAt: poleStandingAt,
    envelopeFor: envelopeFor,
    specSheet: specSheet,
    allSpecs: allSpecs,
    AERO: AERO
  };
})(window);
