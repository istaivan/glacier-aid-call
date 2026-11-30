/* combat.js -- HANNEGAN RUN: road combat on the skull-tier missions.
 * 2026-09-18. AID CALL - Micro Jam 062 (SPEED) - (c) 2026 Douglas P. Stoothoff
 *
 * PREMISE (ROADMAP 2026-09-17, amended 2026-09-18). The upper Hannegan Pass
 * Road in the worst weather is bandit country: smugglers in home-built,
 * armoured, scavenged vehicles, and an interdiction team working the same
 * road. The ambulance is caught between them on a call. Fictional and
 * post-apocalyptic-styled by construction; no real agency, incident or
 * person; no third-party name, logo or line.
 *
 * WHERE IT LIVES. Only on missions flagged skull-and-crossbones (`horror`),
 * only on the arena roads (hannegan_rd; church_mtn_rd as a spur), only from
 * 1980 on, never in attract. A player who never picks the skull tier never
 * sees it. Weighted toward bad weather and night.
 *
 * THE MODEL, in the spirit of 8-bit road combat and nothing lifted from it:
 *   - the rig itself has no gun. It has the ROAD: the siren SHOVE (H), the
 *     gravel WAKE behind it at speed, and the SHELF -- bandits that follow
 *     onto the no-shoulder sections can be put off the creek side.
 *   - the interdiction vehicles do the shooting: tracer lines, 8-bit style,
 *     no gore. They never hit the rig.
 *   - what the rig CAN pick up is fictional weaponry, and it is era-laddered
 *     (Douglas, 2026-09-18): each decade adds its own set in the vocabulary of
 *     that decade's screen futurism -- neon and lasers in the 80s, chrome and
 *     circuitry in the 90s, slow-motion in the 2000s, drones and holograms in
 *     the 2010s, the machine mind in the 2020s -- and the ladder is
 *     cumulative. One slot; F fires it.
 *   - bandits ram. A ram is an impact through the SAME call a collision or a
 *     bear strike makes (ac_impact), so the patient model is the damage
 *     model. Destroyed bandits leave ROAD DEBRIS the rig must avoid.
 *   - lose condition unchanged: the patient. Win condition unchanged: care.
 *
 * FRAME. Everything is simulated in the road frame -- s metres along the
 * track, lat metres across it (the same frame the kernel's traffic and the
 * wildlife use) -- so nothing here can leave the pavement's coordinate
 * system by accident, and the renderer places it with posAtMetres like every
 * other vehicle. Debris collision is tested on the rig's swept station, so a
 * fast rig cannot tunnel through a piece it should have hit. */
(function (global) {
  'use strict';

  var ARENAS = {
    hannegan_rd:   { lo: 0.05, hi: 0.97, gravel: true,  half: 3.6 },
    church_mtn_rd: { lo: 0.10, hi: 0.95, gravel: true,  half: 3.4 }
  };

  /* THE PICKUP LADDER. `since` is the first decade; the set is cumulative.
   * kind drives the effect; the flavour line is the decade's idiom. */
  var PICKUPS = [
    { id: 'siren_pulse',   name: 'SIREN PULSE MK II',      since: 1980, kind: 'shove',    r: 45, flavour: 'NEON-LIT CHROME. A SHOVE YOU CAN HEAR.' },
    { id: 'chain_spikes',  name: 'CHAIN-SPIKE DROP',       since: 1980, kind: 'patch',    effect: 'spike', life: 20, flavour: 'BOLTED IRON ON A BIKE CHAIN.' },
    { id: 'slick_drop',    name: 'SLICK DROP',             since: 1980, kind: 'patch',    effect: 'slick', life: 18, flavour: 'THE OLD ONE. IT STILL WORKS.' },
    { id: 'flare_salvo',   name: 'FLARE SALVO',            since: 1980, kind: 'flare',    r: 70, flavour: 'MAGNESIUM WHITE. THEY FALL BACK.' },
    { id: 'emp_burst',     name: 'EMP BURST',              since: 1990, kind: 'stall',    r: 55, t: 2.6, flavour: 'CIRCUIT-ETCHED. EVERYTHING WITH A CHIP GOES DARK.' },
    { id: 'net_launcher',  name: 'NET LAUNCHER',           since: 1990, kind: 'net',      r: 90, t: 5.0, flavour: 'CABLE AND CARBON. THE NEAREST ONE STOPS.' },
    { id: 'strobe_shield', name: 'STROBE SHIELD',          since: 1990, kind: 'shield',   t: 6.0, flavour: 'A WALL OF LIGHT. NOTHING GETS CLOSE.' },
    { id: 'time_strobe',   name: 'TIME-DILATION STROBE',   since: 2000, kind: 'dilate',   t: 4.0, k: 0.45, flavour: 'THE WORLD SLOWS. YOU DO NOT.' },
    { id: 'grav_anchor',   name: 'GRAVITY ANCHOR',         since: 2000, kind: 'patch',    effect: 'drag', life: 12, flavour: 'A WEIGHT IN THE ROAD BEHIND YOU.' },
    { id: 'thermal_lance', name: 'THERMAL LANCE',          since: 2000, kind: 'lance',    r: 120, dmg: 2, flavour: 'HEAT IN A LINE. THE NEAREST ONE BURNS.' },
    { id: 'drone_swarm',   name: 'DRONE SWARM',            since: 2010, kind: 'swarm',    t: 8.0, flavour: 'LIT FROM ABOVE. THEY PICK THE CLOSEST.' },
    { id: 'holo_decoy',    name: 'HOLO-DECOY',             since: 2010, kind: 'decoy',    t: 6.0, flavour: 'A SECOND AMBULANCE, MADE OF LIGHT, ON THE CREEK SIDE.' },
    { id: 'rail_spike',    name: 'KINETIC RAIL SPIKE',     since: 2010, kind: 'lance',    r: 160, dmg: 9, flavour: 'ONE SHOT. THE NEAREST ONE IS DEBRIS.' },
    { id: 'predictive',    name: 'PREDICTIVE INTERDICT',   since: 2020, kind: 'predict',  t: 8.0, flavour: 'THE MACHINE MIND CALLS THE SHOTS FOR THE INTERDICTION TEAM.' },
    { id: 'grav_wake',     name: 'GRAV-WAKE',              since: 2020, kind: 'wake',     t: 10.0, flavour: 'YOUR OWN WAKE, WEAPONISED.' },
    { id: 'plasma_curtain',name: 'PLASMA CURTAIN',         since: 2020, kind: 'curtain',  t: 6.0, flavour: 'A CURTAIN BEHIND YOU. NOTHING CROSSES IT.' }
  ];
  var DECADE_LINE = { 80: 'NEON DECADE', 90: 'CHROME AND CIRCUITRY', 0: 'SLOW MOTION', 10: 'DRONES AND HOLOGRAMS', 20: 'THE MACHINE MIND' };

  function pickupsFor(year) { return PICKUPS.filter(function (p) { return p.since <= year; }); }
  function decadeOf(year) { return year >= 2020 ? 20 : year >= 2010 ? 10 : year >= 2000 ? 0 : year >= 1990 ? 90 : 80; }

  /* deterministic per-run RNG (seeded from the call), so a harness can replay */
  function rng(seed) {
    /* xorshift32 on a hashed seed: consecutive call seeds must not give
     * correlated first draws (the LCG did, and a census of the roster
     * missed two designs in 400 sittings) */
    var s = (seed >>> 0) || 1;
    s = Math.imul(s ^ 0x9e3779b9, 0x85ebca6b) >>> 0; s ^= s >>> 13; s = Math.imul(s, 0xc2b2ae35) >>> 0; s ^= s >>> 16; s = s || 0x1234567;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }

  function active(G) {
    if (!G || G.attract) return false;
    var dbg = global.__aidDebug || {};
    if (dbg.combatOff) return false;
    var year = (G.era && G.era.year) || 2020;
    if (year < 1980) return false;
    var M = G.mission, st = G.stage && G.stage.id;
    if (dbg.combatAnywhere) return true;
    if (!M || !M.horror) return false;
    if (M.combat === false) return false;
    return !!(ARENAS[st] || M.combat === true);
  }

  function intensity(G) {
    var D = (G.difficulty && G.difficulty.id) || 'normal';
    var base = D === 'rookie' ? 0.5 : D === 'normal' ? 0.8 : D === 'veteran' ? 1.0 : 1.3;
    var wx = G.wx || {}, kind = wx.kind || '', inten = wx.intensity || 0;
    var w = 0.7;
    if (/snow|blizzard|ice|freez/i.test(kind)) w = 1.3;
    else if (/rain|storm|flood|fog/i.test(kind)) w = 1.0;
    w += inten * 0.2;
    var hour = G.hour != null ? G.hour : 14;
    if (hour < 6 || hour >= 20) w += 0.2;
    return base * w;
  }

  function fresh(G) {
    var seed = (G.call && G.call.seed) || G.seed || 20260918;
    return { bandits: [], patrols: [], tracers: [], debris: [], pickups: [], patches: [], fx: [],
             slot: null, slots: [], active: 0, slotT: 0, waveT: 3, pickupT: 8, fireT: 0, nextId: 1, rand: rng(seed),
             dilate: 0, shield: 0, swarm: 0, decoy: 0, predict: 0, wakeBoost: 0, curtain: 0,
             stats: { destroyed: 0, byPatrol: 0, byShelf: 0, byWake: 0, byPickup: 0, rams: 0, debrisHits: 0, pickupsUsed: 0, spawned: 0 },
             decade: decadeOf((G.era && G.era.year) || 2020), announced: false };
  }

  function reset(G) { G.combat = null; }

  /* which FS hazard section (shelf) the station is on, if any */
  function shelfAt(G, sFrac) {
    var FS = global.AidGame && global.AidGame.FS_HAZARDS && global.AidGame.FS_HAZARDS[G.stage && G.stage.id];
    if (!FS) return null;
    var year = (G.era && G.era.year) || 2020;
    for (var i = 0; i < FS.length; i++) {
      var h = FS[i];
      if (sFrac >= h.lo && sFrac <= h.hi && !(h.since && year < h.since)) return h;
    }
    return null;
  }

  function roadHalf(G, s) {
    var t = G.track, arena = ARENAS[G.stage && G.stage.id] || { half: 3.6 };
    var h = shelfAt(G, t && t.length ? s / t.length : 0);
    return h ? h.half : arena.half;
  }

  function spawnBandit(C, G, year, ahead) {
    var K = global.AidWarKit; if (!K) return null;
    var wx = G.wx || {}, winter = /snow|blizzard|ice|freez/i.test(wx.kind || '') || (G.month != null && (G.month <= 2 || G.month >= 12));
    var pool = K.rosterFor(year, { winter: winter });
    if (!pool.length) return null;
    /* the roster rotates: designs not yet seen this run come first, so a
     * sitting shows the era's whole garage before it repeats */
    C.seen = C.seen || {};
    var unseen = pool.filter(function (x) { return !C.seen[x.id]; });
    var pick = unseen.length ? unseen : pool;
    var d = pick[Math.floor(C.rand() * pick.length)];
    C.seen[d.id] = 1;
    var dir = G.dir || 1, s0 = G.distance;
    var s = ahead ? s0 + dir * (160 + C.rand() * 120) : s0 - dir * (90 + C.rand() * 90);
    var lat = (C.rand() - 0.5) * 2 * Math.max(0.5, roadHalf(G, s) - 1.2);
    var kit = K.kitFor(d, year);
    var b = { id: C.nextId++, design: d.id, name: d.name, s: s, lat: lat, v: (ahead ? 0.6 : 1.1) * (G.speed || 12) + 4,
              top: Math.max(14, 26 * d.spd), spd: d.spd, hp: d.hp, mass: kit.mass, L: kit.L, W: kit.W, stall: 0, net: 0,
              ramT: 1.5 + C.rand() * 2, alive: true, flinch: 0, back: 0 };
    C.bandits.push(b); C.stats.spawned++;
    return b;
  }

  function spawnPatrol(C, G, year) {
    var K = global.AidWarKit; if (!K) return null;
    var pool = K.patrolFor(year); if (!pool.length) return null;
    var d = pool[Math.floor(C.rand() * pool.length)], dir = G.dir || 1;
    var kit = K.kitFor(d, year);
    var p = { id: C.nextId++, design: d.id, name: d.name, s: G.distance - dir * (140 + C.rand() * 60), lat: (C.rand() < 0.5 ? -1 : 1) * 1.6,
              v: (G.speed || 12), top: 30, hp: 99, L: kit.L, W: kit.W, fireT: 1.2 + C.rand(), alive: true, patrol: true };
    C.patrols.push(p);
    return p;
  }

  function spawnPickup(C, G, year) {
    var list = pickupsFor(year); if (!list.length) return;
    var dir = G.dir || 1;
    /* weight the newest decade a little: the era's own toys turn up more */
    var dec = decadeOf(year), newest = list.filter(function (p) { return decadeOf(p.since) === dec; });
    var pick = (newest.length && C.rand() < 0.45) ? newest[Math.floor(C.rand() * newest.length)] : list[Math.floor(C.rand() * list.length)];
    var s = G.distance + dir * (150 + C.rand() * 150);
    C.pickups.push({ id: C.nextId++, kind: pick.id, s: s, lat: (C.rand() - 0.5) * 2 * Math.max(0.5, roadHalf(G, s) - 1.4), life: 90 });
  }

  function destroyBandit(C, G, b, how, hooks) {
    if (!b.alive) return;
    b.alive = false; C.stats.destroyed++;
    if (how === 'patrol') C.stats.byPatrol++; else if (how === 'shelf') C.stats.byShelf++; else if (how === 'wake') C.stats.byWake++; else if (how === 'pickup') C.stats.byPickup++;
    if (how !== 'shelf') {
      /* debris: one or two pieces where it died, never off the pavement */
      var half = roadHalf(G, b.s), n = b.mass >= 3 ? 2 : 1;
      for (var i = 0; i < n; i++) {
        var lat = Math.max(-half + 0.6, Math.min(half - 0.6, b.lat + (C.rand() - 0.5) * 2.4));
        C.debris.push({ id: C.nextId++, s: b.s + (C.rand() - 0.5) * 4, lat: lat, size: 0.9 + C.rand() * (b.mass >= 3 ? 1.4 : 0.6), hit: 0, from: b.design });
      }
    }
    C.fx.push({ id: C.nextId++, kind: how === 'shelf' ? 'fall' : 'blast', s: b.s, lat: b.lat, t: 0.9, size: b.mass, fresh: true });
    if (hooks && hooks.sfx) { try { if (how === 'shelf' && hooks.sfx.combatShelf) hooks.sfx.combatShelf(); else if (hooks.sfx.combatWreck) hooks.sfx.combatWreck(b.mass); else if (hooks.sfx.crash) hooks.sfx.crash(12); } catch (e) {} }
  }

  function damageBandit(C, G, b, dmg, how, hooks) {
    b.hp -= dmg;
    if (b.hp <= 0) destroyBandit(C, G, b, how, hooks);
  }

  function nearestBandit(C, G, maxR, aheadOnly) {
    var dir = G.dir || 1, best = null, bd = Infinity;
    for (var i = 0; i < C.bandits.length; i++) {
      var b = C.bandits[i]; if (!b.alive) continue;
      var rel = (b.s - G.distance) * dir;
      if (aheadOnly && rel < 0) continue;
      var d = Math.abs(rel);
      if (d < bd && d <= maxR) { bd = d; best = b; }
    }
    return best;
  }

  function pickupById(id) { for (var i = 0; i < PICKUPS.length; i++) if (PICKUPS[i].id === id) return PICKUPS[i]; return null; }
  function syncSlot(C) { if (C.active >= C.slots.length) C.active = 0; C.slot = C.slots.length ? C.slots[C.active] : null; }
  var REAR_KINDS = { patch: 1, curtain: 1, wake: 1 };

  function fire(C, G, k, hooks, which) {
    /* `which`: undefined = the active slot; 'rear' = the first rear-type
     * pickup held (spikes / slick / anchor / curtain / wake) */
    var idx = C.active;
    if (which === 'rear') {
      idx = -1;
      for (var r0 = 0; r0 < C.slots.length; r0++) { var PR = pickupById(C.slots[r0]); if (PR && REAR_KINDS[PR.kind]) { idx = r0; break; } }
      if (idx < 0) { if (hooks && hooks.say) hooks.say('NO REAR PICKUP', 1.0); return false; }
    }
    if (!C.slots.length || idx >= C.slots.length) return false;
    var P = pickupById(C.slots[idx]);
    if (!P) { C.slots.splice(idx, 1); syncSlot(C); return false; }
    var dir = G.dir || 1, used = true;
    switch (P.kind) {
      case 'shove':
        for (var s1 = 0; s1 < C.bandits.length; s1++) { var b1 = C.bandits[s1]; if (!b1.alive) continue;
          if (Math.abs(b1.s - G.distance) <= P.r) { b1.flinch = 1.2; b1.lat += (b1.lat >= G.lateral ? 1 : -1) * 1.6; b1.v *= 0.6; } }
        break;
      case 'patch':
        C.patches.push({ id: C.nextId++, kind: P.effect, s: G.distance - dir * 6, lat: G.lateral, r: 3.2, life: P.life });
        break;
      case 'flare':
        for (var f1 = 0; f1 < C.bandits.length; f1++) { var bf = C.bandits[f1]; if (!bf.alive) continue;
          if (Math.abs(bf.s - G.distance) <= P.r) { bf.back = 4.0; bf.v *= 0.5; } }
        break;
      case 'stall':
        for (var e1 = 0; e1 < C.bandits.length; e1++) { var be = C.bandits[e1]; if (!be.alive) continue;
          if (Math.abs(be.s - G.distance) <= P.r) be.stall = Math.max(be.stall, P.t); }
        break;
      case 'net': { var bn = nearestBandit(C, G, P.r, false); if (bn) { bn.net = P.t; bn.v = 0; } else used = false; break; }
      case 'shield': C.shield = P.t; break;
      case 'dilate': C.dilate = P.t; C.dilateK = P.k; break;
      case 'lance': { var bl = nearestBandit(C, G, P.r, false); if (bl) damageBandit(C, G, bl, P.dmg, 'pickup', hooks); else used = false; break; }
      case 'swarm': C.swarm = P.t; C.swarmT = 0; break;
      case 'decoy': C.decoy = P.t; C.decoyLat = (G.lateral >= 0 ? -1 : 1) * (roadHalf(G, G.distance) + 2.5); break;
      case 'predict': C.predict = P.t; break;
      case 'wake': C.wakeBoost = P.t; break;
      case 'curtain': C.curtain = P.t; C.curtainS = G.distance; break;
    }
    if (used) {
      C.stats.pickupsUsed++;
      if (hooks && hooks.say) hooks.say(P.name + ' — ' + P.flavour, 2.4);
      if (hooks && hooks.sfx) { try { if (hooks.sfx.combatFire) hooks.sfx.combatFire(P.kind); else if (hooks.sfx.confirm) hooks.sfx.confirm(); } catch (e) {} }
      C.fx.push({ id: C.nextId++, kind: 'fire_' + P.kind, s: G.distance, lat: G.lateral, t: 0.8 });
      C.slots.splice(idx, 1); syncSlot(C);
    } else if (hooks && hooks.say) hooks.say('NO TARGET', 1.0);
    return used;
  }

  /* ---- the frame ------------------------------------------------------- */
  function step(G, k, dt, input, hooks) {
    if (!active(G)) { if (G.combat) G.combat = null; return; }
    var t = G.track; if (!t || !t.length) return;
    var C = G.combat || (G.combat = fresh(G));
    var year = (G.era && G.era.year) || 2020, dir = G.dir || 1, I = intensity(G);
    var arena = ARENAS[G.stage && G.stage.id] || { lo: 0.02, hi: 0.98, gravel: true, half: 3.6 };
    var frac = G.distance / t.length, inArena = frac >= arena.lo && frac <= arena.hi;
    var dtB = dt * (C.dilate > 0 ? C.dilateK : 1);   // time dilation slows THEM
    var half = roadHalf(G, G.distance);
    var rigSpeed = G.speed || 0, sPrev = C.sPrev != null ? C.sPrev : G.distance;

    if (!C.announced && inArena) { C.announced = true; if (hooks && hooks.say) hooks.say('BANDIT COUNTRY — ' + DECADE_LINE[C.decade], 3.0); }

    /* timers */
    var TIMERS = ['dilate', 'shield', 'swarm', 'decoy', 'predict', 'wakeBoost', 'curtain'];
    for (var ti = 0; ti < TIMERS.length; ti++) if (C[TIMERS[ti]] > 0) C[TIMERS[ti]] = Math.max(0, C[TIMERS[ti]] - dt);

    /* waves */
    var maxB = Math.round(2 + 3 * I), maxP = I >= 1 ? 2 : 1;
    C.waveT -= dt;
    var alive = C.bandits.filter(function (b) { return b.alive; }).length;
    if (inArena && C.waveT <= 0 && alive < maxB) { spawnBandit(C, G, year, C.rand() < 0.35); C.waveT = Math.max(2.5, 7 / I); }
    if (inArena && C.patrols.length < maxP && C.rand() < dt * 0.25) spawnPatrol(C, G, year);
    C.pickupT -= dt;
    if (inArena && C.slots.length < 3 && C.pickupT <= 0 && C.pickups.length < 2) { spawnPickup(C, G, year); C.pickupT = 14 + C.rand() * 12; }

    /* pickups: collect on overlap; expire */
    for (var pi = C.pickups.length - 1; pi >= 0; pi--) {
      var pk = C.pickups[pi]; pk.life -= dt;
      var swept = (G.distance - pk.s) * (sPrev - pk.s) <= 0 || Math.abs(G.distance - pk.s) < 4;
      if (swept && Math.abs(G.lateral - pk.lat) < 2.4 && C.slots.length < 3) {
        C.slots.push(pk.kind); if (C.slots.length === 1) C.active = 0; syncSlot(C); C.slotT = 0; C.pickups.splice(pi, 1);
        var PP = pickupById(pk.kind);
        if (hooks && hooks.say) hooks.say('PICKUP — ' + (PP ? PP.name : pk.kind) + '  [Z FIRE  X SELECT]', 2.2);
        if (hooks && hooks.sfx) { try { if (hooks.sfx.combatPickup) hooks.sfx.combatPickup(); else if (hooks.sfx.checkpoint) hooks.sfx.checkpoint(); } catch (e) {} }
        C.fx.push({ id: C.nextId++, kind: 'take', s: pk.s, lat: pk.lat, t: 0.6 });
        continue;
      }
      if (pk.life <= 0 || (pk.s - G.distance) * dir < -200) C.pickups.splice(pi, 1);
    }
    if (C.slot) C.slotT += dt;
    if (input && input.weaponNextEdge && C.slots.length > 1) {
      C.active = (C.active + 1) % C.slots.length; syncSlot(C);
      var PS = pickupById(C.slot); if (hooks && hooks.say) hooks.say('SELECT — ' + (PS ? PS.name : ''), 1.2);
      if (hooks && hooks.sfx && hooks.sfx.menu) { try { hooks.sfx.menu(); } catch (e) {} }
    }
    if (input && (input.fireEdge || input.fire && !C._fireHeld)) fire(C, G, k, hooks);
    if (input && input.dropEdge) fire(C, G, k, hooks, 'rear');
    C._fireHeld = !!(input && input.fire);
    var shove = !!(input && input.horn);
    if (shove && !C._shoveHeld && hooks && hooks.sfx && hooks.sfx.combatShove) { try { hooks.sfx.combatShove(); } catch (e) {} }
    C._shoveHeld = shove;

    /* patches age */
    for (var pa = C.patches.length - 1; pa >= 0; pa--) { C.patches[pa].life -= dt; if (C.patches[pa].life <= 0) C.patches.splice(pa, 1); }

    /* bandits */
    var wakeR = (C.wakeBoost > 0 ? 3 : 1) * 14, wakeDmg = (C.wakeBoost > 0 ? 4 : 1) * 0.35;
    for (var i = 0; i < C.bandits.length; i++) {
      var b = C.bandits[i]; if (!b.alive) continue;
      var rel = (b.s - G.distance) * dir;         // + ahead of the rig
      /* motion */
      if (b.net > 0) { b.net -= dt; b.v = 0; if (b.net <= 0) destroyBandit(C, G, b, 'pickup', hooks); }
      else if (b.stall > 0) { b.stall -= dt; b.v = Math.max(0, b.v - 12 * dtB); }
      else {
        var targetLat = C.decoy > 0 ? C.decoyLat : G.lateral;
        /* the road-combat rule (2026-09-18): a bandit is always a little
         * faster than the rig on the straight -- the fixed `top` is its own
         * ceiling when the rig is slow, but at 130 km/h a 26 m/s truck
         * would trail forever and the run would never start. Fast designs
         * (spd 1.2) get ~1.2x the rig; the heavy ones ~1.05x. */
        var topNow = Math.max(b.top, rigSpeed * (0.87 + 0.27 * (b.spd || 1)));
        var want;
        if (b.back > 0) { b.back -= dt; want = rigSpeed * 0.6; }
        else if (rel > 6) want = rigSpeed * 0.85;             // ahead: let the rig catch up, then ram from the front quarter
        else if (rel < -8) want = Math.min(topNow, rigSpeed + 6 + rigSpeed * 0.12); // behind: close in
        else want = rigSpeed + (b.ramT <= 0 ? 4 : 0);        // alongside: hold, then ram
        b.v += Math.max(-9, Math.min(6 + rigSpeed * 0.1, want - b.v)) * dtB;
        b.v = Math.max(0, Math.min(topNow, b.v));
        var dl = targetLat - b.lat;
        b.lat += Math.max(-2.2, Math.min(2.2, dl * 1.4)) * dtB * (b.flinch > 0 ? -0.5 : 1);
        b.ramT -= dtB;
      }
      if (b.flinch > 0) b.flinch -= dt;
      b.s += dir * b.v * dtB;
      /* patches under it */
      for (var pj = 0; pj < C.patches.length; pj++) {
        var P2 = C.patches[pj];
        if (Math.abs(b.s - P2.s) < P2.r + b.L * 0.5 && Math.abs(b.lat - P2.lat) < P2.r) {
          if (P2.kind === 'spike') { b.stall = Math.max(b.stall, 3); damageBandit(C, G, b, 1, 'pickup', hooks); P2.life = 0; }
          else if (P2.kind === 'slick') { b.lat += (C.rand() - 0.5) * 3.0; b.v *= 0.7; }
          else if (P2.kind === 'drag') { b.v *= (1 - 0.6 * dtB); }
        }
      }
      if (!b.alive) continue;
      /* the curtain */
      if (C.curtain > 0 && (b.s - C.curtainS) * (b.s - dir * b.v * dtB - C.curtainS) <= 0) { destroyBandit(C, G, b, 'pickup', hooks); continue; }
      /* the siren shove */
      if (shove && rel > 0 && rel < 28 && Math.abs(b.lat - G.lateral) < 3.5) { b.flinch = 0.8; b.lat += (b.lat >= G.lateral ? 1 : -1) * 1.2 * dt * 3; b.v = Math.max(0, b.v - 4 * dt); }
      /* the wake: gravel thrown at whatever follows close */
      if (arena.gravel && rel < 0 && -rel < wakeR && rigSpeed > 15 && Math.abs(b.lat - G.lateral) < 3.0 && b.mass <= 2) {
        b.wake = (b.wake || 0) + wakeDmg * dt;
        if (b.wake >= 1) { b.wake = 0; damageBandit(C, G, b, 1, 'wake', hooks); if (!b.alive) continue; }
      }
      /* the shelf: over the creek side */
      var bh = roadHalf(G, b.s), sh = shelfAt(G, b.s / t.length);
      if (sh && Math.abs(b.lat) > bh + 0.4) { destroyBandit(C, G, b, 'shelf', hooks); continue; }
      if (!sh && Math.abs(b.lat) > bh + 2.5) b.lat = (b.lat > 0 ? 1 : -1) * (bh + 2.5);
      /* the ram */
      var along = Math.abs(b.s - G.distance), across = Math.abs(b.lat - G.lateral);
      if (along < (b.L + 5.2) * 0.5 && across < (b.W + 2.4) * 0.5) {
        if (C.shield > 0) { b.lat += (b.lat >= G.lateral ? 1 : -1) * 2.0; b.v *= 0.5; b.flinch = 1; }
        else if (b.ramT <= 0) {
          var relV = Math.abs(b.v - rigSpeed), sev = Math.min(0.85, 0.12 + 0.05 * b.mass + relV / 40);
          if (k && k.ac_impact) k.ac_impact(sev);
          if (k && k.ac_get_patient) G.patient = k.ac_get_patient();
          if (k && k.ac_get_speed) G.speed = k.ac_get_speed();
          C.stats.rams++;
          b.ramT = 2.2 + C.rand() * 2.5; b.lat += (b.lat >= G.lateral ? 1 : -1) * 1.8; b.v *= 0.75;
          C.fx.push({ id: C.nextId++, kind: 'sparks', s: (b.s + G.distance) * 0.5, lat: (b.lat + G.lateral) * 0.5, t: 0.5 });
          damageBandit(C, G, b, 1, 'ram', hooks);
          if (hooks && hooks.say) hooks.say('RAMMED — ' + b.name, 1.6);
          if (hooks && hooks.sfx) { try { if (hooks.sfx.combatRam) hooks.sfx.combatRam(sev); else if (hooks.sfx.crash) hooks.sfx.crash(sev * 22); } catch (e) {} }
        }
      }
      /* too far: gone */
      if (Math.abs(rel) > 420) b.alive = false;
    }
    /* the swarm */
    if (C.swarm > 0) { C.swarmT = (C.swarmT || 0) + dt; if (C.swarmT >= 1) { C.swarmT = 0; var sb = nearestBandit(C, G, 120, false); if (sb) damageBandit(C, G, sb, 1, 'pickup', hooks); } }

    /* patrols: trail, and shoot the nearest bandit ahead of them */
    var fireMul = C.predict > 0 ? 3 : 1;
    for (var p = 0; p < C.patrols.length; p++) {
      var pt = C.patrols[p];
      var prel = (pt.s - G.distance) * dir, pwant = prel < -60 ? Math.min(pt.top, rigSpeed + 8) : prel > -25 ? rigSpeed * 0.9 : rigSpeed;
      pt.v += Math.max(-8, Math.min(6, pwant - pt.v)) * dt; pt.v = Math.max(0, Math.min(pt.top, pt.v));
      pt.s += dir * pt.v * dt;
      pt.fireT -= dt * fireMul;
      if (pt.fireT <= 0) {
        pt.fireT = 1.4 + C.rand() * 1.6;
        var tgt = null, td = Infinity;
        for (var bi = 0; bi < C.bandits.length; bi++) { var bb = C.bandits[bi]; if (!bb.alive) continue; var r2 = (bb.s - pt.s) * dir; if (r2 > 4 && r2 < 140 && r2 < td) { td = r2; tgt = bb; } }
        if (tgt) {
          C.tracers.push({ id: C.nextId++, s: pt.s + dir * pt.L * 0.5, lat: pt.lat, v: 240, target: tgt.id, life: 1.2, dir: dir, tlat: tgt.lat });
          C.fx.push({ id: C.nextId++, kind: 'muzzle', s: pt.s + dir * (pt.L * 0.5 + 0.6), lat: pt.lat, t: 0.12 });
          if (hooks && hooks.sfx && hooks.sfx.combatTracer) { try { hooks.sfx.combatTracer(Math.max(0.2, 1 - Math.abs(pt.s - G.distance) / 250)); } catch (e) {} }
        }
      }
      if (Math.abs(prel) > 500) { pt.s = G.distance - dir * 150; }
    }
    /* tracers */
    for (var tr = C.tracers.length - 1; tr >= 0; tr--) {
      var T2 = C.tracers[tr]; T2.life -= dt; var s0 = T2.s; T2.s += T2.dir * T2.v * dt;
      T2.lat += (T2.tlat - T2.lat) * Math.min(1, dt * 6);
      var hitB = null;
      for (var bj = 0; bj < C.bandits.length; bj++) { var b3 = C.bandits[bj]; if (!b3.alive || b3.id !== T2.target) continue; if ((b3.s - s0) * (b3.s - T2.s) <= 0 && Math.abs(b3.lat - T2.lat) < b3.W * 0.5 + 0.6) hitB = b3; }
      if (hitB) { damageBandit(C, G, hitB, 1, 'patrol', hooks); C.tracers.splice(tr, 1); continue; }
      if (T2.life <= 0) C.tracers.splice(tr, 1);
    }
    /* debris: the rig's swept station, so speed cannot tunnel it */
    for (var di = C.debris.length - 1; di >= 0; di--) {
      var D2 = C.debris[di];
      var crossed = (G.distance - D2.s) * (sPrev - D2.s) <= 0 || Math.abs(G.distance - D2.s) < D2.size * 0.5 + 2.6;
      if (!D2.hit && crossed && Math.abs(G.lateral - D2.lat) < D2.size * 0.5 + 1.2) {
        D2.hit = 1; C.stats.debrisHits++;
        var dsev = Math.min(0.6, 0.15 + 0.12 * D2.size + rigSpeed / 90);
        if (k && k.ac_impact) k.ac_impact(dsev);
        if (k && k.ac_get_patient) G.patient = k.ac_get_patient();
        if (k && k.ac_get_speed) G.speed = k.ac_get_speed();
        if (hooks && hooks.say) hooks.say('DEBRIS', 1.2);
        C.fx.push({ id: C.nextId++, kind: 'sparks', s: D2.s, lat: D2.lat, t: 0.5 });
        if (hooks && hooks.sfx) { try { if (hooks.sfx.combatRam) hooks.sfx.combatRam(dsev); else if (hooks.sfx.crash) hooks.sfx.crash(dsev * 22); } catch (e) {} }
        /* the piece is knocked to the verge */
        D2.lat = (D2.lat >= 0 ? 1 : -1) * (roadHalf(G, D2.s) + 1.6);
      }
      if ((D2.s - G.distance) * dir < -400) C.debris.splice(di, 1);
    }
    /* effects age; dead bandits leave the list once far behind */
    for (var fi = C.fx.length - 1; fi >= 0; fi--) { C.fx[fi].t -= dt; if (C.fx[fi].t <= 0) C.fx.splice(fi, 1); }
    C.bandits = C.bandits.filter(function (b) { return b.alive || Math.abs(b.s - G.distance) < 60; });
    C.sPrev = G.distance;
  }

  global.AidCombat = { ARENAS: ARENAS, PICKUPS: PICKUPS, DECADE_LINE: DECADE_LINE, pickupsFor: pickupsFor, decadeOf: decadeOf,
                       active: active, intensity: intensity, step: step, reset: reset, REAR_KINDS: REAR_KINDS,
                       fire: function (G, k, hooks, which) { return G.combat ? fire(G.combat, G, k, hooks, which) : false; } };
})(typeof window !== 'undefined' ? window : globalThis);
