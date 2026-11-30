/* warkit.js -- the HANNEGAN RUN vehicle roster: forty original bandit and
 * interdiction designs, drawn from the whole dystopian road-movie idiom of
 * each decade and built as voxel kits. 2026-09-18.
 *
 * AID CALL - Micro Jam 062 (SPEED) - (c) 2026 Douglas P. Stoothoff
 *
 * Douglas: "criminals are up there driving kind of mad max style vehicles
 * ... a diverse at least 40 different vehicles", and today: the look of each
 * era's machines should nod to that decade's screen futurism, in the
 * dialogue between the dystopian road movie and the 8-bit road-combat game.
 *
 * Nothing here is a make, a model, a film prop or a game sprite. Each design
 * is a family resemblance only -- a body class, a set of scavenged
 * accessories and a palette -- named originally. The decade a design first
 * appears is the decade whose idiom it wears:
 *   1980s  leather-and-chrome scavenger V8s, neon trim, bolted plate
 *   1990s  circuit-etched scrap, cyber-grey, cable bundles, antenna masts
 *   2000s  desert-militarised, sand and rust, welded cages
 *   2010s  chrome-and-fire war rigs, crow's nests, oil-black
 *   2020s  machine-mind: matte black, sensor bars, strobing status lights
 * A 1985 sitting sees the 1980s hulks only; a 2026 sitting sees them all.
 * Pre-1980 there is no roster: the fiction is post-1979 by construction. */
(function (global) {
  'use strict';

  /* palettes by decade idiom */
  var PAL = {
    80: { body: 0x2a2320, trim: 0xff2fa8, plate: 0x7a6f5c, glass: 0x1a2a3a, tyre: 0x111111, neon: 0x35f0ff, chrome: 0xc9c9c9 },
    90: { body: 0x3a3f46, trim: 0x39ff70, plate: 0x6b7280, glass: 0x0e1c22, tyre: 0x0f0f0f, neon: 0x8a2be2, chrome: 0x9aa0a6 },
    0:  { body: 0x8a7a55, trim: 0xd9ad4a, plate: 0x5c4a3a, glass: 0x243027, tyre: 0x141414, neon: 0xff8c00, chrome: 0x7a7a7a },
    10: { body: 0x1b1b1b, trim: 0xd94a1e, plate: 0x4a4040, glass: 0x1a1a1a, tyre: 0x0c0c0c, neon: 0xffb000, chrome: 0xe6e6e6 },
    20: { body: 0x0f1012, trim: 0x40c4ff, plate: 0x26292e, glass: 0x08090b, tyre: 0x0a0a0a, neon: 0xff3355, chrome: 0x5c6470 }
  };
  function decadeOf(year) { return year >= 2020 ? 20 : year >= 2010 ? 10 : year >= 2000 ? 0 : year >= 1990 ? 90 : 80; }

  /* body classes: length, width, height, cab placement (0..1 from front), ride */
  var BODY = {
    buggy:    { L: 3.4, W: 1.8, H: 1.1, cab: 0.55, ride: 0.55, mass: 1 },
    coupe:    { L: 4.6, W: 1.9, H: 1.3, cab: 0.55, ride: 0.35, mass: 2 },
    sedan:    { L: 5.0, W: 1.9, H: 1.4, cab: 0.5, ride: 0.35, mass: 2 },
    wagon:    { L: 5.2, W: 1.9, H: 1.5, cab: 0.45, ride: 0.35, mass: 2 },
    pickup:   { L: 5.4, W: 2.0, H: 1.7, cab: 0.35, ride: 0.5, mass: 2 },
    van:      { L: 5.4, W: 2.0, H: 2.1, cab: 0.2, ride: 0.4, mass: 2 },
    hearse:   { L: 5.8, W: 2.0, H: 1.6, cab: 0.3, ride: 0.35, mass: 2 },
    bus:      { L: 10.5, W: 2.5, H: 2.9, cab: 0.08, ride: 0.55, mass: 4 },
    rig:      { L: 8.5, W: 2.5, H: 2.8, cab: 0.15, ride: 0.6, mass: 4 },
    tanker:   { L: 12.0, W: 2.5, H: 3.0, cab: 0.1, ride: 0.6, mass: 4 },
    halftrack:{ L: 6.2, W: 2.4, H: 2.2, cab: 0.2, ride: 0.6, mass: 3 },
    trike:    { L: 2.8, W: 1.4, H: 1.1, cab: 0.6, ride: 0.45, mass: 1 },
    bike:     { L: 2.3, W: 1.3, H: 1.1, cab: 0.5, ride: 0.45, mass: 1 },
    sled:     { L: 3.2, W: 1.2, H: 1.0, cab: 0.5, ride: 0.3, mass: 1 },
    hauler:   { L: 7.5, W: 2.5, H: 2.6, cab: 0.15, ride: 0.6, mass: 3 },
    rv:       { L: 9.0, W: 2.5, H: 3.1, cab: 0.1, ride: 0.55, mass: 3 },
    jeep:     { L: 4.0, W: 1.8, H: 1.7, cab: 0.5, ride: 0.55, mass: 2 },
    hatch:    { L: 4.0, W: 1.7, H: 1.4, cab: 0.5, ride: 0.35, mass: 1 },
    suv:      { L: 5.0, W: 2.0, H: 1.9, cab: 0.4, ride: 0.5, mass: 3 },
    truck6:   { L: 7.0, W: 2.4, H: 2.6, cab: 0.15, ride: 0.65, mass: 3 }
  };

  /* THE ROSTER. id, display name, decade idiom (first year), body, accessories,
   * hit points, top-speed multiplier vs the rig. Interdiction (patrol) designs
   * are flagged patrol:true and carry no insignia -- plain vehicles with a
   * light bar, no real agency's markings. */
  var ROSTER = [
    /* ---- 1980s: leather-and-chrome scavenger V8s ------------------------- */
    { id: 'interceptor_v8',    name: 'BLOWN V8 BLACK COUPE',      year: 1980, body: 'coupe',   acc: ['blower', 'stacks', 'plate_f'], hp: 2, spd: 1.20 },
    { id: 'pursuit_special',   name: 'YELLOW PURSUIT SEDAN',      year: 1980, body: 'sedan',   acc: ['blower', 'bullbar'], hp: 2, spd: 1.15 },
    { id: 'spike_buggy',       name: 'SPIKE BUGGY',               year: 1980, body: 'buggy',   acc: ['spikes', 'cage'], hp: 1, spd: 1.10 },
    { id: 'sidecar_pack',      name: 'SIDECAR GUNNER PACK',       year: 1980, body: 'bike',    acc: ['sidecar'], hp: 1, spd: 1.12 },
    { id: 'flame_sedan',       name: 'FLAME-NOZZLE SEDAN',        year: 1980, body: 'sedan',   acc: ['flame', 'plate_s'], hp: 2, spd: 1.00 },
    { id: 'monster_pickup',    name: 'MONSTER-TYRE PICKUP',       year: 1980, body: 'pickup',  acc: ['bigtyres', 'rollbar'], hp: 3, spd: 0.95 },
    { id: 'armoured_bus',      name: 'ARMOURED SCHOOL BUS',       year: 1980, body: 'bus',     acc: ['plate_s', 'plate_f', 'nest'], hp: 4, spd: 0.80 },
    { id: 'scrap_hearse',      name: 'SCRAP-PLATED HEARSE',       year: 1980, body: 'hearse',  acc: ['plate_s', 'spikes'], hp: 2, spd: 1.00 },
    { id: 'war_wagon',         name: 'ROOF-RACK WAR WAGON',       year: 1980, body: 'wagon',   acc: ['rack', 'nest', 'plate_f'], hp: 3, spd: 0.95 },
    { id: 'harpoon_rail',      name: 'HARPOON SANDRAIL',          year: 1980, body: 'buggy',   acc: ['cage', 'harpoon'], hp: 1, spd: 1.15 },
    { id: 'muscle_stacks',     name: 'STACK-PIPE MUSCLE CAR',     year: 1980, body: 'coupe',   acc: ['stacks', 'plate_f'], hp: 2, spd: 1.18 },
    { id: 'pole_wagon',        name: 'POLE-SPIKE STATION WAGON',  year: 1980, body: 'wagon',   acc: ['pole_spikes'], hp: 2, spd: 1.00 },
    { id: 'chopper_trike',     name: 'CHOPPER-TRIKE OUTRIDER',    year: 1980, body: 'trike',   acc: ['forks'], hp: 1, spd: 1.14 },
    { id: 'hotrod_slicks',     name: 'HOT-ROD COUPE ON SLICKS',   year: 1980, body: 'coupe',   acc: ['blower', 'slicks'], hp: 1, spd: 1.22 },
    /* ---- 1990s: circuit-etched scrap ------------------------------------ */
    { id: 'tow_rammer',        name: 'TOW-TRUCK RAMMER',          year: 1990, body: 'truck6',  acc: ['boom', 'bullbar', 'plate_f'], hp: 3, spd: 0.90 },
    { id: 'skinned_van',       name: 'SKINNED-PANEL VAN',         year: 1990, body: 'van',     acc: ['ribs', 'antenna'], hp: 2, spd: 1.00 },
    { id: 'bug_swarm',         name: 'SWARM CAR',                 year: 1990, body: 'hatch',   acc: ['antenna', 'plate_f'], hp: 1, spd: 1.08 },
    { id: 'taxi_jammer',       name: 'TAXI-CAB JAMMER',           year: 1990, body: 'sedan',   acc: ['antenna', 'dish', 'roofsign'], hp: 2, spd: 1.05 },
    { id: 'rally_hatch',       name: 'RALLY HATCHBACK',           year: 1990, body: 'hatch',   acc: ['lightpod', 'wing'], hp: 1, spd: 1.20 },
    { id: 'jacked_4x4',        name: 'JACKED 4X4',                year: 1990, body: 'suv',     acc: ['bigtyres', 'lightpod', 'bullbar'], hp: 3, spd: 1.00 },
    { id: 'winch_jeep',        name: 'WINCH-RAM JEEP',            year: 1990, body: 'jeep',    acc: ['winch', 'rollbar'], hp: 2, spd: 1.05 },
    { id: 'bandit_ambulance',  name: 'THE DARK MIRROR',           year: 1990, body: 'van',     acc: ['plate_s', 'lightbar_dark'], hp: 3, spd: 1.00 },
    /* ---- 2000s: desert-militarised ---------------------------------------- */
    { id: 'plough_truck',      name: 'SNOWPLOUGH-BLADED TRUCK',   year: 2000, body: 'truck6',  acc: ['blade', 'plate_s'], hp: 4, spd: 0.85, winter: true },
    { id: 'halftrack',         name: 'TRACKED HALF-TRACK',        year: 2000, body: 'halftrack', acc: ['tracks', 'plate_f'], hp: 4, spd: 0.80 },
    { id: 'skidder',           name: 'LOG-SKIDDER CONVERSION',    year: 2000, body: 'hauler',  acc: ['bigtyres', 'grapple'], hp: 3, spd: 0.85 },
    { id: 'farm_technical',    name: 'FARM-TRUCK TECHNICAL',      year: 2000, body: 'pickup',  acc: ['mount', 'plate_s'], hp: 2, spd: 1.00 },
    { id: 'deuce',             name: 'SURPLUS DEUCE-AND-A-HALF',  year: 2000, body: 'truck6',  acc: ['canvas', 'bullbar'], hp: 4, spd: 0.85 },
    { id: 'searchlight_rail',  name: 'SEARCHLIGHT SANDRAIL',      year: 2000, body: 'buggy',   acc: ['cage', 'searchlight'], hp: 1, spd: 1.15 },
    { id: 'crossbow_cab',      name: 'CROSSBOW CABRIOLET',        year: 2000, body: 'coupe',   acc: ['crossbow'], hp: 1, spd: 1.12 },
    { id: 'bronco_jacked',     name: 'JACKED RANCH RUNNER',       year: 2000, body: 'suv',     acc: ['bigtyres', 'rollbar', 'plate_f'], hp: 3, spd: 1.02 },
    /* ---- 2010s: chrome-and-fire war rigs ----------------------------------- */
    { id: 'tanker_war_rig',    name: 'TANKER-CAB ROAD FORT',      year: 2010, body: 'tanker',  acc: ['cowcatcher', 'plate_s', 'stacks', 'nest'], hp: 4, spd: 0.90 },
    { id: 'road_train',        name: 'CHAINED-HULK ROAD TRAIN',   year: 2010, body: 'rig',     acc: ['trailer_hulk', 'cowcatcher'], hp: 4, spd: 0.80 },
    { id: 'mixer_ram',         name: 'CEMENT-MIXER BATTERING RAM', year: 2010, body: 'hauler', acc: ['drum', 'bullbar'], hp: 4, spd: 0.82 },
    { id: 'dozer_hauler',      name: 'BULLDOZER-FRONTED HAULER',  year: 2010, body: 'hauler',  acc: ['blade', 'plate_s'], hp: 4, spd: 0.80 },
    { id: 'smithy_flatbed',    name: 'ROLLING SMITHY',            year: 2010, body: 'truck6',  acc: ['forge', 'stacks'], hp: 3, spd: 0.88 },
    { id: 'rv_fortress',       name: 'RV FORTRESS',               year: 2010, body: 'rv',      acc: ['plate_s', 'nest', 'antenna'], hp: 4, spd: 0.82 },
    { id: 'cathedral',         name: 'BUS-AND-TRAILER CATHEDRAL', year: 2010, body: 'bus',     acc: ['spire', 'trailer_hulk', 'plate_f'], hp: 4, spd: 0.75 },
    { id: 'icecream_decoy',    name: 'ICE-CREAM TRUCK DECOY',     year: 2010, body: 'van',     acc: ['roofsign', 'plate_f'], hp: 2, spd: 1.00 },
    /* ---- 2020s: machine-mind ------------------------------------------------ */
    { id: 'sled_cages',        name: 'SNOW SLED WITH CAGES',      year: 2020, body: 'sled',    acc: ['cage_tow'], hp: 1, spd: 1.05, winter: true },
    { id: 'boss_rig',          name: 'THE BOSS RIG',              year: 2020, body: 'tanker',  acc: ['cowcatcher', 'plate_s', 'plate_f', 'nest', 'sensorbar', 'stacks'], hp: 4, spd: 0.95, boss: true },
    /* ---- interdiction (patrol), no insignia -------------------------------- */
    { id: 'patrol_suv',        name: 'INTERDICTION SUV',          year: 1980, body: 'suv',     acc: ['lightbar', 'bullbar'], hp: 4, spd: 1.15, patrol: true },
    { id: 'patrol_pickup',     name: 'INTERDICTION PICKUP',       year: 1980, body: 'pickup',  acc: ['lightbar', 'mount'], hp: 4, spd: 1.12, patrol: true }
  ];

  function rosterFor(year, opts) {
    var wint = opts && opts.winter;
    return ROSTER.filter(function (d) {
      if (d.year > year) return false;
      if (d.patrol) return false;
      if (d.winter && !wint) return false;
      return true;
    });
  }
  function patrolFor(year) { return ROSTER.filter(function (d) { return d.patrol && d.year <= year; }); }
  function byId(id) { for (var i = 0; i < ROSTER.length; i++) if (ROSTER[i].id === id) return ROSTER[i]; return null; }

  /* ---- the voxel builder ---------------------------------------------------
   * A kit is a list of boxes in the vehicle's own frame: x across (+ right),
   * y up, z along (+ forward). The renderer places the group by the road
   * frame; the parts never care where they are. */
  function kitFor(design, year) {
    var B = BODY[design.body], P = PAL[decadeOf(Math.max(design.year, Math.min(year || 2026, 2026)))];
    var L = B.L, W = B.W, H = B.H, ride = B.ride, parts = [];
    function box(w, h, d, x, y, z, c) { parts.push({ w: w, h: h, d: d, x: x, y: y, z: z, c: c }); }
    var cabZ = L * (0.5 - B.cab);            // cab centre along
    /* body slab + cab */
    box(W, H * 0.55, L, 0, ride + H * 0.275, 0, P.body);
    box(W * 0.92, H * 0.5, L * 0.32, 0, ride + H * 0.55 + H * 0.25, cabZ, P.glass);
    /* wheels: four (or two for bikes/trikes/sleds) */
    var r = B.mass >= 3 ? 0.55 : 0.36, tw = W * 0.5;
    if (design.body === 'bike') { box(0.25, r * 2, r * 2, 0, r, L * 0.35, P.tyre); box(0.25, r * 2, r * 2, 0, r, -L * 0.35, P.tyre); }
    else if (design.body === 'trike') { box(0.25, r * 2, r * 2, 0, r, L * 0.4, P.tyre); box(0.3, r * 2, r * 2, -tw, r, -L * 0.3, P.tyre); box(0.3, r * 2, r * 2, tw, r, -L * 0.3, P.tyre); }
    else if (design.body === 'sled') { box(0.15, 0.1, L, -tw, 0.05, 0, P.chrome); box(0.15, 0.1, L, tw, 0.05, 0, P.chrome); }
    else {
      var ax = B.mass >= 3 ? [L * 0.36, -L * 0.36, -L * 0.12] : [L * 0.34, -L * 0.34];
      for (var i = 0; i < ax.length; i++) { box(0.3, r * 2, r * 2, -tw, r, ax[i], P.tyre); box(0.3, r * 2, r * 2, tw, r, ax[i], P.tyre); }
    }
    /* accessories */
    var acc = design.acc || [];
    for (var a = 0; a < acc.length; a++) {
      switch (acc[a]) {
        case 'blower':      box(0.6, 0.35, 0.6, 0, ride + H * 0.55 + 0.17, L * 0.3, P.chrome); break;
        case 'stacks':      box(0.18, 1.2, 0.18, -W * 0.42, ride + H * 0.55 + 0.6, cabZ - 0.2, P.chrome); box(0.18, 1.2, 0.18, W * 0.42, ride + H * 0.55 + 0.6, cabZ - 0.2, P.chrome); break;
        case 'plate_f':     box(W * 1.05, H * 0.6, 0.12, 0, ride + H * 0.3, L * 0.5 + 0.06, P.plate); break;
        case 'plate_s':     box(0.1, H * 0.7, L * 0.8, -W * 0.52, ride + H * 0.35, 0, P.plate); box(0.1, H * 0.7, L * 0.8, W * 0.52, ride + H * 0.35, 0, P.plate); break;
        case 'bullbar':     box(W * 1.1, 0.6, 0.18, 0, ride + 0.5, L * 0.5 + 0.2, P.chrome); break;
        case 'cowcatcher':  box(W * 1.2, 1.4, 0.4, 0, ride + 0.7, L * 0.5 + 0.3, P.plate); box(W * 1.2, 0.2, 0.8, 0, ride + 0.1, L * 0.5 + 0.6, P.plate); break;
        case 'spikes':      for (var s = -2; s <= 2; s++) box(0.08, 0.08, 0.7, s * W * 0.2, ride + H * 0.3, L * 0.5 + 0.35, P.chrome); break;
        case 'pole_spikes': box(0.1, 0.1, 2.4, -W * 0.45, ride + H * 0.5, L * 0.4, P.chrome); box(0.1, 0.1, 2.4, W * 0.45, ride + H * 0.5, L * 0.4, P.chrome); break;
        case 'cage':        box(W * 0.9, H * 0.9, L * 0.4, 0, ride + H * 0.55 + H * 0.45, cabZ, P.plate); break;
        case 'cage_tow':    box(1.4, 1.2, 1.6, 0, 0.7, -L * 0.5 - 1.2, P.plate); box(1.4, 1.2, 1.6, 0, 0.7, -L * 0.5 - 3.0, P.plate); break;
        case 'sidecar':     box(0.8, 0.7, 1.6, W * 0.9, ride + 0.35, -0.2, P.body); break;
        case 'flame':       box(0.25, 0.25, 1.0, W * 0.3, ride + H * 0.55 + 0.4, L * 0.35, P.chrome); box(0.5, 0.5, 0.5, 0, ride + H * 0.55 + 0.25, -L * 0.3, P.trim); break;
        case 'bigtyres':    for (var t = 0; t < 2; t++) { var zz = (t ? -1 : 1) * L * 0.33; box(0.5, 1.3, 1.3, -W * 0.55, 0.65, zz, P.tyre); box(0.5, 1.3, 1.3, W * 0.55, 0.65, zz, P.tyre); } break;
        case 'slicks':      box(0.6, 0.9, 0.9, -W * 0.5, 0.45, -L * 0.34, P.tyre); box(0.6, 0.9, 0.9, W * 0.5, 0.45, -L * 0.34, P.tyre); break;
        case 'rollbar':     box(W * 0.9, 0.12, 0.12, 0, ride + H + 0.5, cabZ - 0.6, P.chrome); box(0.12, 1.0, 0.12, -W * 0.42, ride + H, cabZ - 0.6, P.chrome); box(0.12, 1.0, 0.12, W * 0.42, ride + H, cabZ - 0.6, P.chrome); break;
        case 'rack':        box(W * 0.95, 0.25, L * 0.6, 0, ride + H + 0.15, -L * 0.1, P.plate); break;
        case 'nest':        box(1.1, 1.0, 1.1, 0, ride + H + 0.6, -L * 0.15, P.plate); box(1.3, 0.08, 1.3, 0, ride + H + 1.15, -L * 0.15, P.trim); break;
        case 'harpoon':     box(0.15, 0.15, 2.2, 0, ride + H * 0.55 + 0.7, L * 0.25, P.chrome); break;
        case 'forks':       box(0.1, 0.1, 1.6, -0.35, ride + 0.6, L * 0.35, P.chrome); box(0.1, 0.1, 1.6, 0.35, ride + 0.6, L * 0.35, P.chrome); break;
        case 'boom':        box(0.3, 0.3, 3.0, 0, ride + H + 0.6, -L * 0.25, P.plate); box(0.3, 1.4, 0.3, 0, ride + H, -L * 0.45, P.plate); break;
        case 'ribs':        for (var rb = -2; rb <= 2; rb++) box(W * 1.02, 0.12, 0.12, 0, ride + H * 0.5, rb * L * 0.18, P.chrome); break;
        case 'antenna':     box(0.06, 2.2, 0.06, W * 0.4, ride + H + 1.1, -L * 0.3, P.chrome); break;
        case 'dish':        box(0.9, 0.12, 0.9, 0, ride + H + 0.3, 0, P.chrome); break;
        case 'roofsign':    box(W * 0.8, 0.45, 0.25, 0, ride + H + 0.3, cabZ, P.trim); break;
        case 'lightpod':    box(W * 0.8, 0.22, 0.22, 0, ride + H + 0.2, L * 0.15, P.neon); break;
        case 'wing':        box(W * 1.0, 0.08, 0.35, 0, ride + H + 0.35, -L * 0.45, P.trim); break;
        case 'winch':       box(0.9, 0.35, 0.4, 0, ride + 0.6, L * 0.5 + 0.25, P.plate); break;
        case 'lightbar':    box(W * 0.8, 0.22, 0.28, 0, ride + H + 0.15, cabZ, 0xff2020); box(W * 0.4, 0.24, 0.3, W * 0.2, ride + H + 0.15, cabZ, 0x2040ff); break;
        case 'lightbar_dark': box(W * 0.8, 0.22, 0.28, 0, ride + H + 0.15, cabZ, 0x400000); break;
        case 'blade':       box(W * 1.5, 1.1, 0.3, 0, ride + 0.55, L * 0.5 + 0.45, P.plate); break;
        case 'tracks':      box(0.7, 0.9, L * 0.55, -W * 0.5, 0.45, -L * 0.2, P.tyre); box(0.7, 0.9, L * 0.55, W * 0.5, 0.45, -L * 0.2, P.tyre); break;
        case 'grapple':     box(0.3, 2.0, 0.3, 0, ride + H + 1.0, -L * 0.4, P.plate); box(1.6, 0.3, 0.3, 0, ride + H + 2.0, -L * 0.4, P.plate); break;
        case 'mount':       box(0.6, 0.6, 0.6, 0, ride + H * 0.55 + 0.3, -L * 0.2, P.plate); box(0.12, 0.12, 1.6, 0, ride + H * 0.55 + 0.7, -L * 0.1, P.chrome); break;
        case 'canvas':      box(W * 0.95, H * 0.7, L * 0.6, 0, ride + H * 0.55 + H * 0.35, -L * 0.15, 0x4a5a3a); break;
        case 'searchlight': box(0.5, 0.5, 0.5, 0, ride + H + 0.6, -L * 0.1, P.chrome); box(0.6, 0.6, 0.15, 0, ride + H + 0.6, -L * 0.1 + 0.3, P.neon); break;
        case 'crossbow':    box(1.8, 0.12, 0.2, 0, ride + H + 0.4, -L * 0.1, P.plate); box(0.12, 0.12, 1.4, 0, ride + H + 0.4, -L * 0.1, P.chrome); break;
        case 'trailer_hulk': box(W * 0.95, H * 0.7, L * 0.6, 0, ride + H * 0.35, -L * 0.5 - L * 0.35, P.plate); break;
        case 'drum':        box(1.8, 1.8, 3.2, 0, ride + H * 0.55 + 0.9, -L * 0.15, P.plate); break;
        case 'forge':       box(1.2, 0.9, 1.2, 0, ride + H * 0.55 + 0.45, -L * 0.2, P.plate); box(0.25, 1.4, 0.25, 0.4, ride + H * 0.55 + 1.4, -L * 0.2, P.trim); break;
        case 'spire':       box(0.6, 2.4, 0.6, 0, ride + H + 1.2, -L * 0.1, P.plate); box(0.12, 1.2, 0.12, 0, ride + H + 3.0, -L * 0.1, P.trim); break;
        case 'sensorbar':   box(W * 0.9, 0.15, 0.15, 0, ride + H + 0.1, cabZ + 0.4, P.neon); break;
      }
    }
    return { parts: parts, L: L, W: W, H: H, mass: B.mass, palette: P };
  }

  /* THREE group from a kit, materials cached per colour */
  var MATS = {};
  function material(T, c) {
    if (!MATS[c]) MATS[c] = new T.MeshLambertMaterial({ color: c, flatShading: true });
    return MATS[c];
  }
  var GEO = null;
  function build(T, design, year) {
    var kit = kitFor(design, year), g = new T.Group();
    if (!GEO) GEO = new T.BoxGeometry(1, 1, 1);
    for (var i = 0; i < kit.parts.length; i++) {
      var p = kit.parts[i], m = new T.Mesh(GEO, material(T, p.c));
      m.position.set(p.x, p.y, p.z); m.scale.set(p.w, p.h, p.d);
      g.add(m);
    }
    g.userData.kit = kit;
    return g;
  }

  global.AidWarKit = { ROSTER: ROSTER, BODY: BODY, PAL: PAL, decadeOf: decadeOf,
                       rosterFor: rosterFor, patrolFor: patrolFor, byId: byId, kitFor: kitFor, build: build };
})(typeof window !== 'undefined' ? window : globalThis);
