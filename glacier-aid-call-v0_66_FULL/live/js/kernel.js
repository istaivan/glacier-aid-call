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
    airborne: 0, odo: 0, roughness: 0,
    power: 6, brake: 7, grip: 0.7, topSpeed: 45, mass: 3000
  };
  var ROAD_HALF = 4.6, SHOULDER = 2.2;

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

  // traffic state — mirror of T[] / T_n / T_seed
  var LANE = 2.4;
  var Tcars = [], Tn = 0, TEra = 0, TSeed = 1, THit = 0, THitSpeed = 0;

  /** one xorshift32 draw from an already-avalanched state, as ac_randf does */
  function rnd(state) {
    var s = state || 0x9E3779B9;
    s = (s ^ (s << 13)) >>> 0;
    s = (s ^ (s >>> 17)) >>> 0;
    s = (s ^ (s << 5)) >>> 0;
    return (s >>> 8) / 16777216;
  }

  function spawn(i, s, oncoming) {
    var st = twin.ac_mix(
      ((TSeed ^ (Math.imul(i, 2654435761) >>> 0)) >>> 0) ^ ((s * 8) >>> 0));
    var r1 = rnd(st);
    var r2 = rnd(st ^ 0x9e3779b9);
    var r3 = rnd(st ^ 0x85ebca6b);
    var top = twin.ac_era_vehicle(TEra).topSpeed;
    var c = Tcars[i] || (Tcars[i] = {});
    c.s = s; c.live = 1; c.phase = r3 * 6;
    c.kind = ((r2 * 6) | 0) % 6;
    if (oncoming) {
      c.beh = 4; c.lat = LANE; c.want = LANE;
      c.cruise = -(top * (0.42 + r1 * 0.20));
    } else {
      if (r1 < 0.18) c.beh = 3;
      else if (r1 < 0.48) c.beh = 1;
      else if (r1 < 0.74) c.beh = 0;
      else c.beh = 2;
      c.lat = -LANE; c.want = -LANE;
      if (c.beh === 1) c.cruise = top * (0.26 + r2 * 0.12);
      else if (c.beh === 0) c.cruise = top * (0.40 + r2 * 0.12);
      else if (c.beh === 2) c.cruise = top * (0.52 + r2 * 0.14);
      else c.cruise = top * (0.55 + r2 * 0.22);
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

      var latG = Math.abs(accelLat) / g;
      var brakeG = slow / g;
      var insult = 0;
      if (latG > 0.35) insult += (latG - 0.35) * 1.60;
      if (brakeG > 0.45) insult += (brakeG - 0.45) * 0.85;
      insult += offAmt * 0.55;
      insult += slip * 0.40;
      insult += G.roughness * 0.10;

      G.strain += (insult - G.strain) * Math.min(1, 3 * dt);
      G.patient -= insult * dt * 0.055;
      if (G.patient < 0) G.patient = 0;
      if (insult < 0.05 && G.patient < 1) G.patient = Math.min(1, G.patient + dt * 0.006);

      G.speed = v;
      G.odo += v * dt;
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
    ac_version: function () { return 50; },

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
    ac_pole_design_at: function (year, milepostX10) {
      var base = twin.ac_pole_design(year);
      if (base <= 2 && milepostX10 >= 250 && milepostX10 <= 283) return 9;
      return base;
    },

    ac_era_vehicle: function (i) {
      var P = [5.4, 6.1, 6.8, 6.2, 6.6, 7.2, 7.8, 8.1];
      var B = [5.8, 6.4, 7.0, 7.6, 8.6, 9.4, 10.2, 10.8];
      var Gr = [0.62, 0.66, 0.70, 0.74, 0.80, 0.86, 0.90, 0.93];
      var T = [38, 42, 45, 40, 42, 44, 46, 47];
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
      Tcars.length = 0;
      for (var i = 0; i < Tn; i++) {
        var st = twin.ac_mix((TSeed ^ Math.imul(i, 7919)) >>> 0);
        Tcars.push({});
        spawn(i, playerS + 120 + rnd(st) * 2400, (i & 1) ? 1 : 0);
      }
    },

    ac_traffic_step: function (dt, playerS, playerLat, curv, gripMul) {
      if (dt <= 0) return;
      if (dt > 0.05) dt = 0.05;
      for (var i = 0; i < Tn; i++) {
        var c = Tcars[i];
        if (!c || !c.live) continue;
        c.phase += dt;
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
        c.lat += (c.want - c.lat) * Math.min(1, 1.8 * dt);

        var corner = Math.abs(curv) * (c.cruise * c.cruise);
        var ease = 1 - Math.min(0.55, corner * 0.030);
        if (c.beh === 1) ease *= 0.86;
        if (c.beh === 3) ease = 1 - Math.min(0.30, corner * 0.016);
        var target = c.cruise * ease * clamp(gripMul, 0.4, 1);
        c.v += (target - c.v) * Math.min(1, 1.2 * dt);

        var gap = c.s - playerS;
        if (c.beh !== 4 && c.beh !== 3 && gap > 0 && gap < 90) {
          c.want = -LANE - 1.7 * (1 - gap / 90);
        }
        c.s += c.v * dt;

        var ds = c.s - playerS;
        if (ds > -5 && ds < 5 && Math.abs(c.lat - playerLat) < 2.05) {
          THit = 1;
          THitSpeed = Math.abs(c.v - G.speed);
          c.lat += (c.lat > playerLat) ? 2.6 : -2.6;
          c.want = c.lat;
        }
        if (ds < -260 || ds > 3200) {
          var st2 = twin.ac_mix((TSeed ^ Math.imul(i, 104729) ^ ((playerS * 2) >>> 0)) >>> 0);
          spawn(i, playerS + 700 + rnd(st2) * 2200, rnd(st2 ^ 0x5bf03635) < 0.45 ? 1 : 0);
        }
      }
    },

    ac_traffic_count: function () { return Tn; },
    ac_traffic_s: function (i) { return Tcars[i] ? Tcars[i].s : 0; },
    ac_traffic_lat: function (i) { return Tcars[i] ? Tcars[i].lat : 0; },
    ac_traffic_speed: function (i) { return Tcars[i] ? Tcars[i].v : 0; },
    ac_traffic_kind: function (i) { return Tcars[i] ? Tcars[i].kind : 0; },
    ac_traffic_behaviour: function (i) { return Tcars[i] ? Tcars[i].beh : 0; },

    ac_traffic_take_hit: function () {
      if (!THit) return -1;
      THit = 0;
      var sev = clamp(THitSpeed / 22, 0.05, 1);
      G.patient -= sev * 0.11;
      if (G.patient < 0) G.patient = 0;
      G.drift += (G.drift >= 0 ? 1 : -1) * sev * 3.5;
      G.speed *= (1 - sev * 0.35);
      return THitSpeed;
    },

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
      return clamp(1 - ice * 0.72, 0.24, 1);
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
    'ac_era_limit_mph', 'ac_pole_design', 'ac_pole_design_at', 'ac_era_vehicle',
    'ac_gear_count', 'ac_gear_top_mps', 'ac_gear_for_speed', 'ac_gear_rev',
    'ac_traffic_reset', 'ac_traffic_step', 'ac_traffic_count', 'ac_traffic_s',
    'ac_traffic_lat', 'ac_traffic_speed', 'ac_traffic_kind',
    'ac_traffic_behaviour', 'ac_traffic_take_hit',
    'ac_score', 'ac_rank', 'ac_mix', 'ac_surface_grip'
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
      ac_gear_count: e.ac_gear_count,
      ac_gear_top_mps: e.ac_gear_top_mps,
      ac_gear_for_speed: e.ac_gear_for_speed,
      ac_gear_rev: e.ac_gear_rev,
      ac_traffic_reset: e.ac_traffic_reset,
      ac_traffic_step: e.ac_traffic_step,
      ac_traffic_count: e.ac_traffic_count,
      ac_traffic_s: e.ac_traffic_s,
      ac_traffic_lat: e.ac_traffic_lat,
      ac_traffic_speed: e.ac_traffic_speed,
      ac_traffic_kind: e.ac_traffic_kind,
      ac_traffic_behaviour: e.ac_traffic_behaviour,
      ac_traffic_take_hit: e.ac_traffic_take_hit,
      ac_score: e.ac_score,
      ac_rank: e.ac_rank,
      ac_mix: e.ac_mix,
      ac_surface_grip: e.ac_surface_grip,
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
