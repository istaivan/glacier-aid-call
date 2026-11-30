/* kernel.js — loads aid_kernel.wasm, or falls back to the JS twin.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * The C in tools/wasm/aid_kernel.c is the single arithmetic authority. This
 * file prefers the compiled WebAssembly; the twin below exists only so the
 * game still boots from a file:// URL or a host that will not serve
 * application/wasm. The twin is a line-for-line mirror — if you change one,
 * change both, then run tools/wasm/parity.mjs against the native battery.
 */
(function (global) {
  'use strict';

  // ---- the twin ------------------------------------------------------------
  var G = {
    speed: 0, lateral: 0, drift: 0, yaw: 0, patient: 1, strain: 0,
    airborne: 0, odo: 0, roughness: 0, frailty: 1, cornerFloor: 0.35,
    power: 6, brake: 7, grip: 0.7, topSpeed: 45, mass: 3000
  };
  /* MIRRORS AC_ROAD_HALF / AC_SHOULDER in aid_kernel.c, including the fact
   * that they are now STATE rather than constants -- see the long note there.
   * A six-lane carriageway is 11 m half-width and the driver has to be free
   * across all of it; a two-lane mountain road is 4.6 and they are not. */
  var ROAD_HALF_DEFAULT = 4.6, SHOULDER_DEFAULT = 2.2;
  var ROAD_HALF = ROAD_HALF_DEFAULT, SHOULDER = SHOULDER_DEFAULT;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function eraClamp(e) { return e < 0 ? 0 : (e > 7 ? 7 : e | 0); }

  // gearbox tables — mirror of AC_GEAR_N / AC_GEAR_TOP
  var GEAR_N = [4, 3, 3, 4, 4, 5, 6, 10];
  var GEAR_TOP = [
    [0.22, 0.42, 0.68, 1.00],
    [0.30, 0.62, 1.00],
    [0.30, 0.62, 1.00],
    [0.26, 0.48, 0.74, 1.00],
    [0.25, 0.47, 0.73, 1.00],
    [0.20, 0.38, 0.58, 0.79, 1.00],
    [0.17, 0.32, 0.48, 0.64, 0.82, 1.00],
    [0.12, 0.21, 0.30, 0.40, 0.50, 0.60, 0.71, 0.82, 0.91, 1.00]
  ];

  // traffic state — mirror of T[] / T_n / T_seed / T_divided
  var LANE = 2.4;
  var Tcars = [], Tn = 0, TEra = 0, TSeed = 1, THit = 0, THitSpeed = 0;
  /* Car-on-car crash report (mirrors T_crash_* in aid_kernel.c). Consumed by
   * ac_traffic_take_crash so horror missions can light roadside blasts. */
  var TCrash = 0, TCrashSpeed = 0, TCrashS = 0, TCrashLat = 0, TCrashKind = 0;
  /* FREEWAY MODE — mirrors T_divided in aid_kernel.c. When set, lateral AI
   * is owned by the game (ac_traffic_set_lat) and must not be overwritten. */
  var TDivided = 0;

  /* MIRRORS AC_KIND_* and AC_KIND_SPEED in aid_kernel.c. Eighteen silhouette
   * families, each with the pace it actually runs at as a fraction of the
   * era's car top speed -- a farm tractor at 0.22 is about 20 mph, and a
   * loaded log truck does not climb SR-542 at seventy. Tanker + hazmat for
   * horror spill blasts; tow/wrecker tows a compact from the car families. */
  var KIND_N = 19;
  var KIND_SPEED = [1.00, 0.97, 0.95, 0.92, 0.90, 0.80, 0.74, 0.66,
                    0.88, 1.08, 0.62, 0.22, 0.72, 0.70, 1.26,
                    0.70, 0.72, 0.68, 0.42];
  var KIND_W = [0.178, 0.086, 0.135, 0.056, 0.039, 0.047, 0.045, 0.042,
                0.049, 0.034, 0.024, 0.024, 0.039, 0.022, 0.010,
                0.050, 0.044, 0.048, 0.018];
  var K_SEMI = 6, K_LOG = 7, K_MOTO = 9, K_BUS = 10, K_TRACTOR = 11,
      K_RV = 12, K_DUMP = 13, K_TANKER = 15, K_HAZMAT = 16, K_TOW = 17,
      K_MIXER = 18;
  var TMixerBoost = 0;

  /* Mirrors ac_rand / ac_randf: mutable state, sequential draws.
   * The old rnd(st ^ salt) form produced independent samples that did not
   * match the C stream, so cruise speeds diverged the moment wasm was
   * current enough for the parity harness to stop SKIPping. */
  function randState(seed) { return { s: (seed || 0x9E3779B9) >>> 0 }; }
  function randu(st) {
    var x = st.s ? st.s : 0x9E3779B9;
    x = (x ^ (x << 13)) >>> 0;
    x = (x ^ (x >>> 17)) >>> 0;
    x = (x ^ (x << 5)) >>> 0;
    st.s = x;
    return x;
  }
  function randf(st) { return (randu(st) >>> 8) / 16777216; }
  /** @deprecated single-shot helper for non-stream call sites */
  function rnd(state) { return randf(randState(state)); }

  function spawn(i, s, oncoming) {
    var st = randState(twin.ac_mix(
      ((TSeed ^ (Math.imul(i, 2654435761) >>> 0)) >>> 0) ^ ((s * 8) >>> 0)));
    var r1 = randf(st);
    var r2 = randf(st);
    var r3 = randf(st);
    var top = twin.ac_era_vehicle(TEra).topSpeed;
    var c = Tcars[i] || (Tcars[i] = {});
    c.s = s; c.live = 1; c.phase = r3 * 6; c.cool = 0;
    /* the weighted family draw, mirroring the KW table in ac_spawn() —
     * rk is the FOURTH sequential draw after r1,r2,r3, matching C. */
    var rk = randf(st);
    var acc = 0, k = KIND_N - 1;
    for (var q = 0; q < KIND_N; q++) {
      acc += KIND_W[q];
      if (rk <= acc) { k = q; break; }
    }
    /* Cowden corridor boost — force cement mixer when game sets TMixerBoost */
    if (TMixerBoost > 0 && randf(st) < TMixerBoost) k = K_MIXER;
    c.kind = k;
    var kf = KIND_SPEED[k];

    if (oncoming) {
      c.beh = 4; c.lat = LANE; c.want = LANE;
      c.cruise = -(top * (0.42 + r1 * 0.20) * kf);
    } else {
      /* the family gets a vote on recklessness: nobody overtakes blind in a
       * loaded log truck, and a motorcycle is the most likely thing on the
       * road to be ridden hard */
      var heavy = (k === K_SEMI || k === K_LOG || k === K_BUS ||
                   k === K_TRACTOR || k === K_RV || k === K_DUMP ||
                   k === K_TANKER || k === K_HAZMAT || k === K_TOW ||
                   k === K_MIXER);
      var recklessCut = heavy ? 0.02 : 0.18;
      if (k === K_MOTO) recklessCut = 0.34;
      if (k === K_MIXER) r1 = 0.30; /* always SLOW */

      if (r1 < recklessCut) c.beh = 3;
      else if (r1 < 0.48) c.beh = 1;
      else if (r1 < 0.74) c.beh = 0;
      else c.beh = 2;
      if (k === K_TRACTOR) c.beh = 1;
      c.lat = -LANE; c.want = -LANE;
      if (c.beh === 1) c.cruise = top * (0.26 + r2 * 0.12);
      else if (c.beh === 0) c.cruise = top * (0.40 + r2 * 0.12);
      else if (c.beh === 2) c.cruise = top * (0.52 + r2 * 0.14);
      else c.cruise = top * (0.55 + r2 * 0.22);
      c.cruise *= kf;
    }
    c.v = c.cruise;
  }

  var twin = {
    ac_sim_reset: function (s) {
      G.speed = s; G.lateral = 0; G.drift = 0; G.yaw = 0;
      G.patient = 1; G.strain = 0; G.airborne = 0; G.odo = 0;
    },
    ac_set_vehicle: function (p, b, g, t, m) {
      G.power = p; G.brake = b; G.grip = g; G.topSpeed = t; G.mass = m;
    },
    ac_set_surface: function (r) { G.roughness = clamp(r, 0, 1); },

    /* mirrors ac_set_roadway in aid_kernel.c. Zero or negative restores the
     * two-lane default, so "an ordinary road" never needs a magic number. */
    ac_set_roadway: function (halfWidth, shoulder) {
      ROAD_HALF = halfWidth > 0.5 ? halfWidth : ROAD_HALF_DEFAULT;
      SHOULDER = shoulder > 0.2 ? shoulder : SHOULDER_DEFAULT;
    },
    ac_road_half: function () { return ROAD_HALF; },
    ac_road_shoulder: function () { return SHOULDER; },

    // mirrors ac_set_patient_frailty in aid_kernel.c
    ac_set_patient_frailty: function (frailty, cornerFloor) {
      G.frailty = clamp(frailty, 0.05, 3);
      G.cornerFloor = clamp(cornerFloor, 0.15, 1.20);
    },

    ac_sim_step: function (dt, throttle, brake, steer, curvature, grade, bank, gripMul) {
      if (dt <= 0) return;
      if (dt > 0.05) dt = 0.05;
      var g = 9.81;
      var grip = Math.max(0.05, G.grip * clamp(gripMul, 0.05, 1.2));

      var v = G.speed;
      var drive = throttle * G.power * (1 - v / (G.topSpeed * 1.35));
      if (drive < 0) drive = 0;
      var slow = brake * G.brake * grip;
      var drag = 0.0016 * v * v + 0.35;
      var hill = -grade * g;
      var rough = G.roughness * 1.4;

      var off = Math.abs(G.lateral) - ROAD_HALF;
      var offAmt = off > 0 ? Math.min(1, off / SHOULDER) : 0;
      drag += offAmt * (6 + v * 0.25);

      v += (drive - slow - drag + hill - rough) * dt;
      if (v < 0) v = 0;
      if (v > G.topSpeed * 1.35) v = G.topSpeed * 1.35;

      var centri = v * v * curvature;
      var bankHelp = bank * g * 1.15;
      var netLat = centri - bankHelp;

      var steerAuth = grip * (13 / (1 + v * 0.055));
      var commanded = steer * steerAuth * (v > 0.4 ? 1 : v * 2.5);

      var accelLat = commanded - netLat;
      var limit = grip * g;
      var slip = 0;
      if (Math.abs(accelLat) > limit) {
        slip = (Math.abs(accelLat) - limit) / limit;
        accelLat = accelLat > 0 ? limit : -limit;
      }

      G.drift += accelLat * dt;
      G.drift *= (1 - Math.min(0.85, (5.5 * grip) * dt));
      G.lateral += G.drift * dt;
      G.yaw = clamp(G.drift * 0.11 + steer * 0.16, -0.9, 0.9);

      var bound = ROAD_HALF + SHOULDER + 3;
      if (G.lateral > bound) { G.lateral = bound; G.drift *= -0.25; }
      if (G.lateral < -bound) { G.lateral = -bound; G.drift *= -0.25; }

      /* THE LOAD, NOT THE RESIDUAL — mirror of the v0.60 fix in aid_kernel.c.
       *
       * This line said Math.abs(accelLat) for six versions after the C was
       * corrected, which meant anyone running from a file:// URL got the
       * hollow patient model: hold a line perfectly through a fast bend and
       * the net is near zero, so the patient felt nothing. The whole design
       * argument of the game was absent on that path and nothing said so.
       * harness_parity.mjs found it on its first run. */
      /* Mirrors the v1.40 cornering rebalance in aid_kernel.c. Sustained
       * cornering used to cost more than a full-severity collision; the
       * coefficient is cut roughly threefold and the free-cornering floor is
       * now a per-difficulty value. */
      var latG = Math.abs(netLat) / g;
      var brakeG = slow / g;
      var floorG = G.cornerFloor > 0 ? G.cornerFloor : 0.35;
      var insult = 0;
      if (latG > floorG) insult += (latG - floorG) * 1.00;
      if (brakeG > 0.45) insult += (brakeG - 0.45) * 0.55;
      insult += offAmt * 0.55;
      insult += slip * 0.40;
      insult += G.roughness * 0.10;

      G.strain += (insult - G.strain) * Math.min(1, 3 * dt);
      G.patient -= insult * dt * 0.055 * (G.frailty > 0 ? G.frailty : 1);
      if (G.patient < 0) G.patient = 0;
      if (insult < 0.05 && G.patient < 1) G.patient = Math.min(1, G.patient + dt * 0.006);

      G.speed = v;
      G.odo += v * dt;
    },

    // mirrors ac_checkpoint_rally in aid_kernel.c
    ac_checkpoint_rally: function (cpIndex, difficulty, pressure, seed) {
      if (difficulty < 2) return 0;
      var p = G.patient;
      var threshold = 0.45;
      if (p >= threshold || p <= 0) return 0;
      var desperation = clamp((threshold - p) / threshold, 0, 1);
      var press = clamp(pressure, 0, 1);
      var st = twin.ac_mix(
        ((seed ^ (Math.imul(cpIndex >>> 0, 2654435761) >>> 0)) >>> 0)
        ^ ((p * 1000) >>> 0));
      st = st || 0x9E3779B9;
      st = (st ^ (st << 13)) >>> 0; st = (st ^ (st >>> 17)) >>> 0;
      st = (st ^ (st << 5)) >>> 0;
      var roll = (st >>> 8) / 16777216;
      var chance = 0.25 + desperation * 0.30 + press * 0.15;
      if (roll > chance) return 0;
      var gain = 0.12 + desperation * 0.13 + press * 0.08;
      if (gain > 0.3333) gain = 0.3333;
      if (p + gain > 1) gain = 1 - p;
      G.patient += gain;
      return gain;
    },

    ac_land: function (air) {
      var hit = clamp(air, 0, 2);
      G.patient -= hit * hit * 0.035;
      if (G.patient < 0) G.patient = 0;
      G.drift *= 0.5;
    },

    ac_get_speed: function () { return G.speed; },
    ac_get_lateral: function () { return G.lateral; },
    ac_get_drift: function () { return G.drift; },
    ac_get_yaw: function () { return G.yaw; },
    ac_get_patient: function () { return G.patient; },
    ac_get_strain: function () { return G.strain; },
    ac_get_odo: function () { return G.odo; },
    // mirrors AC_VERSION in aid_kernel.c; the packager checks both against
    // live/js/main.js so they cannot drift apart again
    ac_version: function () { return 817; },

    ac_era_limit_mph: function (year, cls) {
      var base;
      if (year < 1956) base = 50;
      else if (year < 1966) base = 60;
      else if (year < 1974) base = 60;
      else if (year < 1987) base = 55;
      else if (year < 1996) base = 55;
      else if (year < 2006) base = 60;
      else base = 60;
      switch (cls) {
        case 0: return base - 15;
        case 1: return base - 5;
        case 2: return year < 1966 ? 30 : 25;
        case 3:
          if (year < 1974) return 70;
          if (year < 1987) return 55;
          if (year < 1996) return 65;
          return 70;
        default: return base;
      }
    },

    ac_pole_design: function (year) {
      var since = [1900, 1935, 1958, 1972, 1986, 1996, 2004, 2014, 2021], k = 0;
      for (var i = 0; i < 9; i++) if (year >= since[i]) k = i;
      return k;
    },

    // design 9 is the local sideways-E head between Maple Falls and Kendall
    /* MUST mirror ac_pole_design_at() in aid_kernel.c exactly, including the
     * mix and the modulo — harness_parity.mjs compares them milepost by
     * milepost across every era, which is how the era-vehicle table and the
     * patient model were both caught diverging. Note the >>> 0 on the
     * multiply: JS would otherwise carry it into the float range and the two
     * implementations would pick different survivors. */
    ac_pole_design_at: function (year, milepostX10) {
      var base = twin.ac_pole_design(year);
      var h = twin.ac_mix((Math.imul(milepostX10, 2654435761) ^ 0x9E3779B9) >>> 0);
      var roll = (h >>> 0) % 100;

      if (milepostX10 >= 229 && milepostX10 <= 272) {
        if (base <= 2) return 9;
        return roll < 80 ? 9 : base;
      }
      if (base >= 3) {
        var keep = [0, 0, 0, 34, 24, 16, 10, 6, 3];
        if (roll < keep[base]) return 0;
      }
      return base;
    },

    /* MUST mirror ac_pole_design_route() in aid_kernel.c exactly. Same
     * discipline as the function above: the multiply is forced back to uint32
     * with >>> 0 before it can reach the float range, because that is the
     * precise way the twin and the wasm have diverged before.
     *
     * Douglas gave the distribution by road: the Lynden truss belongs on
     * SR-544 and SR-546, a good number on SR-547, some on the Guide and on
     * SR-9 around Everson and Nooksack, and it "almost never was used on
     * SR 542" -- almost, which is why 542 keeps a 2% tail rather than zero. */
    ac_pole_design_route: function (year, milepostX10, route) {
      var base = twin.ac_pole_design_at(year, milepostX10);
      var h = twin.ac_mix((Math.imul(milepostX10, 40503) ^
                           Math.imul(route, 2246822519)) >>> 0);
      var roll = (h >>> 0) % 100;

      if (year < 1948) return base;

      switch (route) {
        /* design 21 = lynden-pole.jpg tangent; see aid_kernel.c for the
         * reasoning. These three lines MUST mirror it exactly. */
        case 3: return roll < 72 ? (roll < 22 ? 12 : (roll < 47 ? 21 : 11)) : base;
        case 4: return roll < 78 ? (roll < 26 ? 12 : (roll < 52 ? 21 : 11)) : base;
        case 5: return roll < 46 ? 11 : base;
        case 6: return roll < 34 ? (roll < 16 ? 21 : 11) : base;
        /* SR-9 carries DISTRIBUTION south of the Mud Cut, not transmission.
         * Mirrors the long note in aid_kernel.c: the OSM power extract shows
         * SEVEN lines running along SR-542 and ZERO along SR-9 — all six
         * lines near SR-9 merely cross it. So the braced 4 is suppressed
         * except near a surveyed crossing, plus a 4% survivor tail because
         * Douglas said "there might be some though". */
        case 1: {
          if (milepostX10 >= 775) {
            return (milepostX10 >= 780 && roll < 30) ? 11 : base;
          }
          if (base <= 2) {
            var CROSS = [792, 664, 657, 647, 576, 568];
            for (var ci = 0; ci < CROSS.length; ci++) {
              if (Math.abs(milepostX10 - CROSS[ci]) <= 3) return base;
            }
            if (roll < 4) return base;
            return (year < 1986) ? 3 : 6;
          }
          return base;
        }
        case 0: return roll < 2 ? 11 : base;
        default: return base;
      }
    },

    ac_era_vehicle: function (i) {
      var P = [5.4, 6.1, 6.8, 6.2, 6.6, 7.2, 7.8, 8.1];
      var B = [5.8, 6.4, 7.0, 7.6, 8.6, 9.4, 10.2, 10.8];
      var Gr = [0.62, 0.66, 0.70, 0.74, 0.80, 0.86, 0.90, 0.93];
      // Real chassis tops + Douglas's ~8 mph of district hot-rodding.
      // MUST mirror AC_ERA_VEHICLE's T[] in aid_kernel.c — this array silently
      // held the pre-v0.50 values for six versions because nothing compared
      // the twin against the wasm. harness_parity.mjs now does.
      var T = [45.6, 48.6, 41.6, 41.6, 37.6, 38.6, 39.6, 39.6];
      var M = [2600, 2750, 2900, 3100, 3900, 4400, 4900, 5200];
      i = i < 0 ? 0 : (i > 7 ? 7 : i);
      return { power: P[i], brake: B[i], grip: Gr[i], topSpeed: T[i], mass: M[i] };
    },

    // ---- gearboxes (mirrors the AC_GEAR_* tables) --------------------------
    ac_gear_count: function (era) { return GEAR_N[eraClamp(era)]; },

    ac_gear_top_mps: function (era, gear) {
      var e = eraClamp(era), n = GEAR_N[e];
      if (gear < 0) gear = 0;
      if (gear >= n) gear = n - 1;
      return GEAR_TOP[e][gear] * twin.ac_era_vehicle(e).topSpeed;
    },

    ac_gear_for_speed: function (era, v) {
      var e = eraClamp(era), n = GEAR_N[e];
      for (var g = 0; g < n; g++) if (v <= twin.ac_gear_top_mps(e, g)) return g;
      return n - 1;
    },

    ac_gear_rev: function (era, gear, v) {
      var e = eraClamp(era);
      var lo = gear <= 0 ? 0 : twin.ac_gear_top_mps(e, gear - 1);
      var hi = twin.ac_gear_top_mps(e, gear);
      if (hi <= lo) return 0;
      return clamp(0.18 + 0.82 * (v - lo) / (hi - lo), 0, 1);
    },

    // ---- traffic (mirrors ACCar / ac_traffic_*) -----------------------------
    ac_traffic_reset: function (seed, era, playerS, count) {
      TSeed = twin.ac_mix(seed >>> 0);
      TEra = eraClamp(era);
      Tn = Math.max(0, Math.min(48, count | 0));
      THit = 0; THitSpeed = 0;
      TCrash = 0; TCrashSpeed = 0; TCrashS = 0; TCrashLat = 0; TCrashKind = 0;
      Tcars.length = 0;
      for (var i = 0; i < Tn; i++) {
        var stR = randState(twin.ac_mix((TSeed ^ Math.imul(i, 7919)) >>> 0));
        Tcars.push({});
        spawn(i, playerS + 120 + randf(stR) * 2400, (i & 1) ? 1 : 0);
      }
    },

    ac_traffic_step: function (dt, playerS, playerLat, curv, gripMul) {
      if (dt <= 0) return;
      if (dt > 0.05) dt = 0.05;
      for (var i = 0; i < Tn; i++) {
        var c = Tcars[i];
        if (!c || !c.live) continue;
        c.phase += dt;
        /* FREEWAY: laterals are owned by the game. Skip two-lane want/lerp
         * or oncoming cars drift back into the player's half. Mirrors C. */
        if (!TDivided) {
          if (c.beh === 3) {
            var blind = Math.abs(curv) * 260;
            if (c.phase > 2.2) {
              var r = rnd(twin.ac_mix(((c.s * 4) >>> 0) ^ i));
              c.want = (r < 0.35 + blind * 0.25) ? LANE * 0.75 : -LANE;
              c.phase = 0;
            }
          } else if (c.beh === 1) {
            if (c.phase > 3.5) {
              c.want = -LANE + (rnd(twin.ac_mix(((c.s * 2) >>> 0) ^ Math.imul(i, 31))) - 0.5) * 1.6;
              c.phase = 0;
            }
          } else if (c.beh === 2) {
            c.want = -LANE + curv * 130;
          } else if (c.beh === 4) {
            c.want = LANE - curv * 60;
          }

          /* yield BEFORE the lateral lerp — see aid_kernel.c ac_traffic_step.
           * Writing want after the lerp was the silent 170-hit/descent bug. */
          var gap = c.s - playerS;
          var yielding = 0;
          if (c.beh !== 4 && c.beh !== 3 && gap > 0 && gap < 130) {
            c.want = -LANE - 2.6 * (1 - gap / 130);
            yielding = 1;
            if (gap < 20) c.lat = c.want;
          }
          var latRate = yielding ? 5.5 : 1.8;
          c.lat += (c.want - c.lat) * Math.min(1, latRate * dt);
        }

        var corner = Math.abs(curv) * (c.cruise * c.cruise);
        var ease = 1 - Math.min(0.55, corner * 0.030);
        if (c.beh === 1) ease *= 0.86;
        if (c.beh === 3) ease = 1 - Math.min(0.30, corner * 0.016);
        var target = c.cruise * ease * clamp(gripMul, 0.4, 1);
        c.v += (target - c.v) * Math.min(1, 1.2 * dt);
        /* ---- CAR ON CAR ------------------------------------------------
         * MUST mirror the block of the same name in ac_traffic_step() in
         * aid_kernel.c, including the per-behaviour headway numbers -- those
         * ARE the driver personalities Douglas asked for ("a few maniacs but
         * mostly sensible") and a divergence would mean the two paths disagree
         * about who brakes. harness_parity.mjs walks the traffic and compares.
         *
         * THE CONSTANTS ARE 0 CRUISE, 1 SLOW, 2 LOCAL, 3 RECKLESS, 4 ONCOMING.
         * Writing this mirror I used the wrong numbers for all five and had
         * oncoming cars following each other while the tourists tailgated --
         * which is exactly the class of silent divergence the dual-path rule
         * exists to catch. Read them off AC_BEH_* in the C, never from
         * memory. */
        var lead_gap = 1e9, lead_v = 0, j;
        for (j = 0; j < Tn; j++) {
          var o = Tcars[j];
          if (j === i || !o || !o.live) continue;
          if ((o.beh === 4) !== (c.beh === 4)) continue;
          var d = o.s - c.s;
          if (c.beh === 4) d = -d;
          if (d <= 0 || d > 90) continue;
          if (Math.abs(o.lat - c.lat) > 1.9) continue;
          if (d < lead_gap) { lead_gap = d; lead_v = o.v; }
        }
        if (lead_gap < 90) {
          var head = 2.0;
          if (c.beh === 3) head = 1.0;            /* reckless: on the bumper */
          else if (c.beh === 1) head = 3.1;       /* slow: a yawning gap */
          else if (c.beh === 2) head = 1.7;       /* local */
          var want_gap = 5.5 + c.v * head;
          if (lead_gap < want_gap) {
            var urgency = 1 - (lead_gap / want_gap);
            var bite = (c.beh === 3) ? 8.0 : 6.0;
            var rate = (c.beh === 3) ? 4.4 : 3.2;
            var slow = lead_v - urgency * bite;
            if (slow < 0) slow = 0;
            if (slow < c.v) c.v += (slow - c.v) * Math.min(1, rate * dt);
          }
          if (lead_gap < 4.2 && c.cool <= 0) {
            for (j = 0; j < Tn; j++) {
              var o2 = Tcars[j];
              if (j === i || !o2 || !o2.live) continue;
              if ((o2.beh === 4) !== (c.beh === 4)) continue;
              var d2 = o2.s - c.s;
              if (c.beh === 4) d2 = -d2;
              if (d2 <= 0 || d2 > 4.2) continue;
              if (Math.abs(o2.lat - c.lat) > 1.8) continue;
              var mid = (c.v + o2.v) * 0.5;
              var rel = Math.abs(c.v - o2.v);
              c.v = mid * 0.82;
              o2.v = mid * 1.06;
              c.s -= (c.beh === 4) ? -0.9 : 0.9;
              c.cool = 1.1;
              o2.cool = 1.1;
              c.lat -= 0.35;
              o2.lat += 0.35;
              /* report once — later pairs this step do not overwrite a harder hit */
              if (!TCrash || rel + mid * 0.25 > TCrashSpeed) {
                TCrash = 1;
                TCrashSpeed = rel + mid * 0.25;
                TCrashS = (c.s + o2.s) * 0.5;
                TCrashLat = (c.lat + o2.lat) * 0.5;
                var ka = c.kind, kb = o2.kind, pk = ka;
                if (kb === K_TANKER || kb === K_HAZMAT) pk = kb;
                else if (ka !== K_TANKER && ka !== K_HAZMAT &&
                         (kb === K_SEMI || kb === 5 || kb === K_DUMP))
                  pk = kb;
                TCrashKind = pk;
              }
              break;
            }
          }
        }

        if (c.cool > 0) c.cool -= dt;
        c.s += c.v * dt;

        var ds = c.s - playerS;
        /* mirrors C: half-pair 1.80 m, cool gate, 2.5 s immunity */
        if (c.cool <= 0 && ds > -4.2 && ds < 4.2
            && Math.abs(c.lat - playerLat) < 1.80) {
          THit = 1;
          THitSpeed = Math.abs(c.v - G.speed);
          c.lat += (c.lat > playerLat) ? 3.0 : -3.0;
          c.want = c.lat;
          c.cool = 2.5;
        }
        if (ds < -260 || ds > 3200) {
          var st2 = randState(twin.ac_mix(
            (TSeed ^ Math.imul(i, 104729) ^ ((playerS * 2) >>> 0)) >>> 0));
          var ahead = 700 + randf(st2) * 2200;
          spawn(i, playerS + ahead, randf(st2) < 0.45 ? 1 : 0);
        }
      }
    },

    ac_traffic_count: function () { return Tn; },
    ac_traffic_s: function (i) { return Tcars[i] ? Tcars[i].s : 0; },
    ac_traffic_lat: function (i) { return Tcars[i] ? Tcars[i].lat : 0; },
    /* mirrors ac_traffic_set_lat -- ONE lateral per car, so the position that
     * is drawn is the position that collides. See the long note in the C. */
    ac_traffic_set_lat: function (i, lat) {
      if (!Tcars[i]) return;
      Tcars[i].lat = lat;
      Tcars[i].want = lat;
    },
    /* mirrors ac_traffic_set_divided -- freeze two-lane lateral AI on freeways */
    ac_traffic_set_divided: function (divided) {
      TDivided = divided ? 1 : 0;
    },
    ac_traffic_divided: function () { return TDivided; },
    ac_traffic_set_mixer_boost: function (w) {
      if (w == null || w < 0) w = 0;
      if (w > 0.55) w = 0.55;
      TMixerBoost = w;
    },
    ac_traffic_mixer_boost: function () { return TMixerBoost; },
    ac_traffic_speed: function (i) { return Tcars[i] ? Tcars[i].v : 0; },
    ac_traffic_kind: function (i) { return Tcars[i] ? Tcars[i].kind : 0; },
    /* mirrors ac_kind_speed / ac_kind_count */
    ac_kind_speed: function (k) {
      return (k >= 0 && k < KIND_N) ? KIND_SPEED[k] : 1;
    },
    ac_kind_count: function () { return KIND_N; },
    ac_traffic_behaviour: function (i) { return Tcars[i] ? Tcars[i].beh : 0; },

    /* mirrors ac_impact in aid_kernel.c -- ONE definition of what an impact
     * does, used by the traffic shunt and by a deer strike alike, so the two
     * can never drift apart */
    ac_impact: function (severity) {
      var sev = clamp(severity, 0, 1);
      G.patient -= sev * 0.11;
      if (G.patient < 0) G.patient = 0;
      G.drift += (G.drift >= 0 ? 1 : -1) * sev * 3.5;
      G.speed *= (1 - sev * 0.35);
    },

    /* Continuous insult (same arithmetic as cornering G-load on the patient).
     * Used when the ambulance drives through a roadside fireball: blast +
     * thermal shove read as a sustained lateral-style load, frailty-scaled. */
    ac_patient_insult: function (insult, dt) {
      if (!(insult > 0) || !(dt > 0)) return;
      if (dt > 0.05) dt = 0.05;
      var fr = G.frailty > 0 ? G.frailty : 1;
      G.strain += (insult - G.strain) * Math.min(1, 3 * dt);
      G.patient -= insult * dt * 0.055 * fr;
      if (G.patient < 0) G.patient = 0;
    },

    ac_traffic_take_hit: function () {
      if (!THit) return -1;
      THit = 0;
      twin.ac_impact(THitSpeed / 22 > 0.05 ? THitSpeed / 22 : 0.05);
      return THitSpeed;
    },

    /* Car-on-car pile-up report. Returns closing energy proxy (>=0) or -1.
     * Position via ac_traffic_crash_s / _lat. Does not hurt the patient —
     * that is the player's problem only when THEY hit. */
    ac_traffic_take_crash: function () {
      if (!TCrash) return -1;
      TCrash = 0;
      return TCrashSpeed;
    },
    ac_traffic_crash_s: function () { return TCrashS; },
    ac_traffic_crash_lat: function () { return TCrashLat; },
    ac_traffic_crash_kind: function () { return TCrashKind; },

    ac_score: function (t, patient, dist, checkpoints) {
      t = Math.max(0, t);
      var base = dist * 0.55 + t * 240 + checkpoints * 1500;
      var mult = 0.25 + patient * patient * 1.75;
      return Math.floor(base * mult);
    },

    ac_rank: function (t, patient, frac) {
      if (frac < 0.999) return 0;
      var q = patient * 0.68 + Math.min(1, t / 90) * 0.32;
      if (q > 0.94) return 4;
      if (q > 0.84) return 3;
      if (q > 0.70) return 2;
      if (q > 0.52) return 1;
      return 0;
    },

    ac_mix: function (x) {
      x = (x + 0x9E3779B9) >>> 0;
      x = (x ^ (x >>> 16)) >>> 0; x = Math.imul(x, 0x7FEB352D) >>> 0;
      x = (x ^ (x >>> 15)) >>> 0; x = Math.imul(x, 0x846CA68B) >>> 0;
      x = (x ^ (x >>> 16)) >>> 0;
      return x || 0x9E3779B9;
    },

    /* Valley fog — the inverse of the snow model. Snow needs altitude; fog
     * pools in the Nooksack bottom around Kendall to Nugent's Corner in
     * October and November. Mirrors ac_fog_density in aid_kernel.c. */
    ac_fog_density: function (milepost, month, route, seed) {
      var season = [0.30, 0.22, 0.14, 0.07, 0.03, 0.02,
                    0.02, 0.05, 0.35, 0.85, 1.00, 0.55];
      var m = month < 1 ? 0 : (month > 12 ? 11 : month - 1);
      var s = season[m];
      if (s <= 0) return 0;

      var band = 0;
      if (route === 1) {
        band = (milepost > 78 && milepost < 100) ? 0.85 : 0.45;
      } else if (route === 0) {
        if (milepost <= 28 && milepost >= 13) {
          if (milepost <= 26 && milepost >= 21) band = 1;
          else if (milepost > 26) band = 1 - (milepost - 26) / 2;
          else band = 1 - (21 - milepost) / 8;
        }
      } else {
        band = 0.25;
      }
      if (band <= 0) return 0;
      band = clamp(band, 0, 1);

      var st = twin.ac_mix(
        ((seed ^ (Math.imul((milepost * 2) >>> 0, 2654435761) >>> 0)) >>> 0)
        ^ (Math.imul(month >>> 0, 7919) >>> 0));
      st = st || 0x9E3779B9;
      st = (st ^ (st << 13)) >>> 0; st = (st ^ (st >>> 17)) >>> 0;
      st = (st ^ (st << 5)) >>> 0;
      var r = (st >>> 8) / 16777216;
      var day = r * r;
      return clamp(s * band * (0.35 + day * 0.85), 0, 1);
    },

    ac_fog_visibility: function (density, clearMetres) {
      var d = clamp(density, 0, 1);
      if (d < 0.02) return clearMetres;
      var worst = 60;
      return worst + (clearMetres - worst) * (1 - d) * (1 - d);
    },

    ac_fog_grip_penalty: function (density) {
      return 1 - clamp(density, 0, 1) * 0.12;
    },


    /* ---- rotary wing ------------------------------------------------------
     * MUST mirror the ACHeli block in aid_kernel.c exactly. Free flight is
     * world-space, not road-relative, so none of the road state applies -- see
     * the long note in the C. Kept here so the game still flies from a file://
     * URL where fetch() cannot read the .wasm. */
    _heli: {
      x: 0, z: 0, alt: 0, hx: 0, hz: 1,
      speed: 0, climb: 0, bank: 0, vrs: 0,
      power: 10.5, vne: 72, climbRate: 9
    },

    ac_heli_set: function (era_idx) {
      var VNE = [38.6, 56.6, 69.5, 72.0, 74.6, 77.2];
      var POW = [4.0, 7.0, 9.5, 10.5, 15.0, 16.0];
      var CLB = [4.0, 6.5, 8.0, 9.0, 11.0, 12.0];
      var i = era_idx < 0 ? 0 : (era_idx > 5 ? 5 : era_idx | 0);
      var H = twin._heli;
      H.vne = VNE[i]; H.power = POW[i]; H.climbRate = CLB[i];
    },

    ac_heli_reset: function (x, z, alt, hx, hz) {
      var H = twin._heli;
      H.x = x; H.z = z; H.alt = alt; H.hx = hx; H.hz = hz;
      H.speed = 0; H.climb = 0; H.bank = 0; H.vrs = 0;
      if (H.vne <= 0) twin.ac_heli_set(3);
    },

    ac_heli_step: function (dt, cyclic, collective, yaw, groundAlt) {
      if (dt <= 0) return;
      if (dt > 0.05) dt = 0.05;
      var H = twin._heli;
      cyclic = clamp(cyclic, -1, 1);
      collective = clamp(collective, -1, 1);
      yaw = clamp(yaw, -1, 1);

      /* ONE AXIS: forward through the hover into rearward flight, capped near
       * 35 kt where tail-rotor authority runs out. There is no brake. */
      var want = cyclic > 0 ? cyclic * H.vne : cyclic * 18.0;
      var dv = want - H.speed;
      var step = H.power * (dv > 0 ? 1.0 : 1.35) * dt;
      if (dv > step) dv = step;
      if (dv < -step) dv = -step;
      H.speed += dv;

      var wantClimb = collective * H.climbRate;
      H.climb += (wantClimb - H.climb) * Math.min(1, 3 * dt);

      /* vortex ring state: fast descent, low airspeed, power applied */
      var fwd = H.speed > 0 ? H.speed : -H.speed;
      if (H.climb < -2.5 && fwd < 10 && collective > 0) {
        H.climb -= 6 * dt;
        H.vrs = 1;
      } else {
        H.vrs = 0;
      }

      var rate = 1.15 / (1 + fwd * 0.045);
      var a = yaw * rate * dt;
      var nhx = H.hx - a * H.hz;
      var nhz = H.hz + a * H.hx;
      var m = Math.sqrt(nhx * nhx + nhz * nhz);
      if (m > 0.0001) { H.hx = nhx / m; H.hz = nhz / m; }
      H.bank += (-yaw * 0.42 - H.bank) * Math.min(1, 4 * dt);

      H.x += H.hx * H.speed * dt;
      H.z += H.hz * H.speed * dt;
      H.alt += H.climb * dt;

      var floorAlt = groundAlt + 0.9;
      if (H.alt < floorAlt) { H.alt = floorAlt; if (H.climb < 0) H.climb = 0; }
      var ceiling = 1800 + H.vne * 45;
      if (H.alt > ceiling) { H.alt = ceiling; if (H.climb > 0) H.climb = 0; }
    },

    ac_heli_x: function () { return twin._heli.x; },
    ac_heli_z: function () { return twin._heli.z; },
    ac_heli_alt: function () { return twin._heli.alt; },
    ac_heli_hx: function () { return twin._heli.hx; },
    ac_heli_hz: function () { return twin._heli.hz; },
    ac_heli_speed: function () { return twin._heli.speed; },
    ac_heli_climb: function () { return twin._heli.climb; },
    ac_heli_bank: function () { return twin._heli.bank; },
    ac_heli_vrs: function () { return twin._heli.vrs; },

    ac_surface_grip: function (milepost, month, seed) {
      var s = twin.ac_mix(
        ((seed ^ (Math.imul((milepost * 4) >>> 0, 2654435761) >>> 0)) >>> 0)
        ^ (Math.imul(month >>> 0, 40503) >>> 0));
      // one xorshift32 draw, exactly as ac_randf does
      s = s || 0x9E3779B9;
      s = (s ^ (s << 13)) >>> 0; s = (s ^ (s >>> 17)) >>> 0; s = (s ^ (s << 5)) >>> 0;
      var r = (s >>> 8) / 16777216;
      var sev = [1.00, 0.95, 0.80, 0.55, 0.25, 0.05, 0.00, 0.00, 0.10, 0.40, 0.75, 0.95];
      var m = month < 1 ? 0 : (month > 12 ? 11 : month - 1);
      var winter = sev[m];
      var alt = clamp((milepost - 33) / 22, 0, 1);
      var ice = winter * alt * alt * (0.65 + r * 0.35);
      var grip = clamp(1 - ice * 0.72, 0.24, 1);
      var bi = twin.ac_black_ice(milepost, month, seed);
      return clamp(grip - bi * 0.40, 0.16, 1);
    },

    /* MUST mirror ac_black_ice() in aid_kernel.c. Two kinds of ice with
     * different geography: sheet ice is high winter high on the mountain and
     * you can SEE it; black ice is the shoulder seasons down in the valley
     * bottom and you cannot. See the long note in the C. */
    ac_black_ice: function (milepost, month, seed) {
      var season;
      if (month === 11) season = 1.00;
      else if (month === 10) season = 0.55;
      else if (month === 2) season = 0.85;
      else if (month === 3) season = 0.45;
      else if (month === 12) season = 0.35;
      else if (month === 1) season = 0.30;
      else return 0;

      var low;
      if (milepost <= 8) low = 0.45;
      else if (milepost <= 26) low = 1.00;
      else if (milepost <= 34) low = 0.55;
      else low = Math.max(0, 0.30 - (milepost - 34) * 0.02);

      var s = twin.ac_mix(
        ((seed ^ (Math.imul((milepost * 8) >>> 0, 2654435761) >>> 0)) >>> 0)
        ^ (Math.imul(month >>> 0, 2654435761) >>> 0));
      s = s || 0x9E3779B9;
      s = (s ^ (s << 13)) >>> 0; s = (s ^ (s >>> 17)) >>> 0; s = (s ^ (s << 5)) >>> 0;
      var r = (s >>> 8) / 16777216;
      var patchy = 0.35 + r * 0.65;
      return clamp(season * low * patchy, 0, 1);
    },

    /* 0 = dry/wet, 1 = black ice (invisible), 2 = sheet ice (visible) */
    ac_ice_kind: function (milepost, month, seed) {
      var black = twin.ac_black_ice(milepost, month, seed);
      var grip = twin.ac_surface_grip(milepost, month, seed);
      var sheet = 1 - grip - black * 0.40;
      if (sheet > 0.18 && sheet > black * 0.40) return 2;
      if (black > 0.30) return 1;
      return 0;
    }
  };

  // ---- wasm ----------------------------------------------------------------
  var API = null, SOURCE = 'twin', scratch = 0, mem = null;

  /* Every kernel entry point the game actually calls.
   *
   * This list exists because of a real showstopper: the traffic and gearbox
   * functions were added to the .c and to the twin, but the wasm wrapper was
   * never taught to re-export them. Over http the wasm path wins, so
   * ac_traffic_reset was undefined and the run died the instant the player
   * pressed SPACE at dispatch — with the twin, which had them, sitting right
   * there unused.
   *
   * A missing name is now caught at boot and demotes the whole instance to
   * the twin, loudly, instead of exploding three screens later. */
  var REQUIRED = [
    'ac_sim_reset', 'ac_set_vehicle', 'ac_set_surface', 'ac_sim_step', 'ac_land',
    'ac_get_speed', 'ac_get_lateral', 'ac_get_drift', 'ac_get_yaw',
    'ac_get_patient', 'ac_get_strain', 'ac_get_odo', 'ac_version',
    'ac_era_limit_mph', 'ac_pole_design', 'ac_pole_design_at', 'ac_pole_design_route', 'ac_era_vehicle',
    'ac_gear_count', 'ac_gear_top_mps', 'ac_gear_for_speed', 'ac_gear_rev',
    'ac_traffic_reset', 'ac_traffic_step', 'ac_traffic_count', 'ac_traffic_s',
    'ac_traffic_lat', 'ac_traffic_set_lat', 'ac_traffic_set_divided',
    'ac_traffic_speed', 'ac_traffic_kind',
    'ac_traffic_behaviour', 'ac_traffic_take_hit',
    'ac_score', 'ac_rank', 'ac_mix', 'ac_surface_grip',
    'ac_black_ice', 'ac_ice_kind',
    'ac_heli_set', 'ac_heli_reset', 'ac_heli_step',
    'ac_heli_x', 'ac_heli_z', 'ac_heli_alt', 'ac_heli_hx', 'ac_heli_hz',
    'ac_heli_speed', 'ac_heli_climb', 'ac_heli_bank'
  ];

  function missingFrom(obj) {
    var out = [];
    for (var i = 0; i < REQUIRED.length; i++) {
      if (typeof obj[REQUIRED[i]] !== 'function') out.push(REQUIRED[i]);
    }
    return out;
  }

  function wrapWasm(inst) {
    var e = inst.exports;
    mem = e.memory;
    scratch = (e.__heap_base ? e.__heap_base.value : 0) || 1024;
    var f32 = function () { return new Float32Array(mem.buffer); };
    return {
      ac_sim_reset: e.ac_sim_reset,
      ac_set_vehicle: e.ac_set_vehicle,
      ac_set_surface: e.ac_set_surface,
      ac_sim_step: e.ac_sim_step,
      ac_land: e.ac_land,
      ac_get_speed: e.ac_get_speed,
      ac_get_lateral: e.ac_get_lateral,
      ac_get_drift: e.ac_get_drift,
      ac_get_yaw: e.ac_get_yaw,
      ac_get_patient: e.ac_get_patient,
      ac_get_strain: e.ac_get_strain,
      ac_get_odo: e.ac_get_odo,
      ac_version: e.ac_version,
      ac_era_limit_mph: e.ac_era_limit_mph,
      ac_pole_design: e.ac_pole_design,
      ac_pole_design_at: e.ac_pole_design_at,
      /* ---- A FUNCTION THE COMPILED KERNEL DOES NOT HAVE YET -------------
       *
       * ac_pole_design_route() is in aid_kernel.c and in the twin above, but
       * aid_kernel.wasm was compiled before it existed and this machine has no
       * clang to rebuild it. Bound naively, the wasm path would simply lack
       * the export, the renderer's `if (k.ac_pole_design_route)` guard would
       * fail quietly, and the Lynden poles would be missing from the shipped
       * build with nothing to say so. A silent feature-miss is the worst of
       * the available outcomes.
       *
       * So the twin fills in until the wasm catches up. This does NOT weaken
       * the dual-path rule -- the arithmetic still exists once in C and once
       * in JS, written to be identical, and harness_parity.mjs compares them
       * across every year, milepost and route the moment the export appears.
       * What it avoids is shipping a build where the two paths disagree about
       * what the world contains.
       *
       * REBUILD THE WASM (tools/build_wasm.ps1) and this line becomes a
       * no-op. It is recorded in ROADMAP.md so it is not discovered later. */
      ac_pole_design_route: e.ac_pole_design_route || twin.ac_pole_design_route,
      ac_gear_count: e.ac_gear_count,
      ac_gear_top_mps: e.ac_gear_top_mps,
      ac_gear_for_speed: e.ac_gear_for_speed,
      ac_gear_rev: e.ac_gear_rev,
      ac_traffic_reset: e.ac_traffic_reset,
      ac_traffic_step: e.ac_traffic_step,
      ac_traffic_count: e.ac_traffic_count,
      ac_traffic_s: e.ac_traffic_s,
      ac_traffic_lat: e.ac_traffic_lat,
      /* freeways die without these: wrapWasm used to omit set_lat, so the wasm
       * path never placed cars on multi-lane carriageways and oncoming traffic
       * sat in the player's half at +/-2.4 m. Twin-fill until wasm is rebuilt. */
      ac_traffic_set_lat: e.ac_traffic_set_lat || twin.ac_traffic_set_lat,
      ac_traffic_set_divided: e.ac_traffic_set_divided || twin.ac_traffic_set_divided,
      ac_traffic_divided: e.ac_traffic_divided || twin.ac_traffic_divided,
      ac_traffic_set_mixer_boost:
        e.ac_traffic_set_mixer_boost || twin.ac_traffic_set_mixer_boost,
      ac_traffic_mixer_boost:
        e.ac_traffic_mixer_boost || twin.ac_traffic_mixer_boost,
      ac_traffic_speed: e.ac_traffic_speed,
      ac_traffic_kind: e.ac_traffic_kind,
      ac_traffic_behaviour: e.ac_traffic_behaviour,
      ac_traffic_take_hit: e.ac_traffic_take_hit,
      /* car-on-car crash report — twin-fill until wasm rebuild exports these */
      ac_traffic_take_crash: e.ac_traffic_take_crash || twin.ac_traffic_take_crash,
      ac_traffic_crash_s: e.ac_traffic_crash_s || twin.ac_traffic_crash_s,
      ac_traffic_crash_lat: e.ac_traffic_crash_lat || twin.ac_traffic_crash_lat,
      ac_traffic_crash_kind: e.ac_traffic_crash_kind || twin.ac_traffic_crash_kind,
      ac_patient_insult: e.ac_patient_insult || twin.ac_patient_insult,
      ac_score: e.ac_score,
      ac_rank: e.ac_rank,
      ac_mix: e.ac_mix,
      ac_surface_grip: e.ac_surface_grip,
      ac_black_ice: e.ac_black_ice,
      ac_ice_kind: e.ac_ice_kind,
      ac_heli_set: e.ac_heli_set,
      ac_heli_reset: e.ac_heli_reset,
      ac_heli_step: e.ac_heli_step,
      ac_heli_x: e.ac_heli_x, ac_heli_z: e.ac_heli_z,
      ac_heli_alt: e.ac_heli_alt,
      ac_heli_hx: e.ac_heli_hx, ac_heli_hz: e.ac_heli_hz,
      ac_heli_speed: e.ac_heli_speed,
      ac_heli_climb: e.ac_heli_climb,
      ac_heli_bank: e.ac_heli_bank,
      ac_heli_vrs: e.ac_heli_vrs,
      // the C signature writes through five float* — hand it scratch memory
      ac_era_vehicle: function (i) {
        var p = scratch;
        e.ac_era_vehicle(i, p, p + 4, p + 8, p + 12, p + 16);
        var a = f32(), o = p >> 2;
        return {
          power: a[o], brake: a[o + 1], grip: a[o + 2],
          topSpeed: a[o + 3], mass: a[o + 4]
        };
      }
    };
  }

  function boot() {
    API = twin;
    SOURCE = 'twin';
    if (typeof WebAssembly === 'undefined' || typeof fetch === 'undefined') {
      return Promise.resolve({ source: SOURCE, version: API.ac_version() });
    }
    return fetch('aid_kernel.wasm')
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.arrayBuffer();
      })
      .then(function (buf) { return WebAssembly.instantiate(buf, {}); })
      .then(function (res) {
        var wrapped = wrapWasm(res.instance);
        var missing = missingFrom(wrapped);
        if (missing.length) {
          // the .c, the export list in tools/build_wasm.ps1 and wrapWasm have
          // drifted apart; the twin is complete, so use it and say why
          console.warn('[AID CALL] wasm instance is incomplete, falling back ' +
                       'to the JS twin. Missing: ' + missing.join(', '));
          API = twin;
          SOURCE = 'twin (wasm incomplete)';
          return { source: SOURCE, version: API.ac_version(), missing: missing };
        }
        API = wrapped;
        SOURCE = 'wasm';
        return { source: SOURCE, version: API.ac_version() };
      })
      .catch(function (err) {
        // file:// and mis-typed hosts land here; the twin keeps the game alive
        console.info('[AID CALL] wasm unavailable (' + err.message +
                     '), using the JS twin');
        API = twin;
        SOURCE = 'twin';
        return { source: SOURCE, version: API.ac_version() };
      });
  }

  global.AidKernel = {
    boot: boot,
    get api() { return API || twin; },
    get source() { return SOURCE; },
    twin: twin
  };
})(window);
