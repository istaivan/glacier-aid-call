/* weather.js — rain, snow, fog and February flood, in real time.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas: "we did want to see the actual animated rain and snow and fog
 * conditions, and the flooding. We're eager to see all this as features in
 * realtime effects."
 *
 * The ARITHMETIC of weather has been in the kernel for a long time —
 * ac_fog_density(), ac_fog_visibility(), ac_fog_grip_penalty() and
 * ac_surface_grip() have been deciding how slippery the road is and how far
 * you can see since v1.4. What has never existed is anything you can LOOK at.
 * The player has been driving through a snowstorm that only the physics knew
 * about. This is the missing half.
 *
 * Nothing here invents weather. Every value is pulled from the kernel so the
 * thing you see and the thing that is gripping your tyres are the same thing.
 * If it looks like it is snowing, ac_surface_grip() agrees.
 *
 * WHAT FALLS, AND WHERE
 *
 *   RAIN     the default of a Whatcom winter. Long vertical streaks, sheared
 *            by speed so they rake back past the screen — at 70 mph rain does
 *            not fall, it arrives.
 *   SNOW     above the snow line, which climbs and falls with the month. Small,
 *            slow, and drifting sideways; it does not rake, it swirls.
 *   FOG      the Nooksack valley radiation fog, MP 26 down to 15, October and
 *            November. The kernel already models it as the INVERSE of the snow
 *            model — it pools in the valley bottom rather than on the summit.
 *   FLOOD    February. Whatcom County floods, the Nooksack comes over its
 *            banks, and the low ground either side of the highway goes under.
 *            Sheets of standing water, not falling weather.
 *
 * COST. Everything is InstancedMesh in a box that follows the camera, so the
 * particle count is fixed regardless of how far you have driven and the whole
 * storm is one draw call per type. Particles wrap around the player rather
 * than being spawned and destroyed — there is no allocation in the frame loop.
 */
(function (global) {
  'use strict';

  var T = null;

  /* Volume the weather occupies around the camera, metres. Deep enough ahead
   * that particles are already falling when they enter the view rather than
   * popping into existence at the near plane. */
  var BOX_W = 90, BOX_H = 46, BOX_D = 190;

  var RAIN_N = 1400, SNOW_N = 1800;

  function Weather(scene, three) {
    T = three || T;
    this.scene = scene;
    this.kind = 'clear';
    this.intensity = 0;
    /* Accumulated snow ON THE ROAD (0..1). Builds while snow falls, melts
     * when clear/rain/warm. Partial coverage is the point — not instant white. */
    this.snowPack = 0;
    this.t = 0;

    this.rain = this._makeRain();
    this.snow = this._makeSnow();
    this.flood = this._makeFlood();
    scene.add(this.rain, this.snow, this.flood);
    this.rain.visible = this.snow.visible = this.flood.visible = false;

    /* per-particle position and fall rate, kept in plain arrays so the update
     * touches no objects and allocates nothing */
    this._rp = new Float32Array(RAIN_N * 4);   // x, y, z, speed
    this._sp = new Float32Array(SNOW_N * 5);   // x, y, z, speed, phase
    this._seed = 1;
    var i;
    for (i = 0; i < RAIN_N; i++) {
      this._rp[i * 4] = (this._r() - 0.5) * BOX_W;
      this._rp[i * 4 + 1] = this._r() * BOX_H;
      this._rp[i * 4 + 2] = (this._r() - 0.5) * BOX_D;
      this._rp[i * 4 + 3] = 26 + this._r() * 10;
    }
    for (i = 0; i < SNOW_N; i++) {
      this._sp[i * 5] = (this._r() - 0.5) * BOX_W;
      this._sp[i * 5 + 1] = this._r() * BOX_H;
      this._sp[i * 5 + 2] = (this._r() - 0.5) * BOX_D;
      this._sp[i * 5 + 3] = 1.1 + this._r() * 1.5;
      this._sp[i * 5 + 4] = this._r() * 6.283;
    }
    this._m = new T.Object3D();
  }

  Weather.prototype._r = function () {
    this._seed = (this._seed * 1664525 + 1013904223) >>> 0;
    return (this._seed >>> 8) / 16777216;
  };

  Weather.prototype._makeRain = function () {
    /* A raindrop at speed is a streak, not a sphere. Thin, long, and the
     * geometry is stretched rather than the particle being motion-blurred. */
    var g = new T.BoxGeometry(0.022, 1.0, 0.022);
    var m = new T.MeshBasicMaterial({
      color: 0xaebecc, transparent: true, opacity: 0.42, depthWrite: false
    });
    var mesh = new T.InstancedMesh(g, m, RAIN_N);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    return mesh;
  };

  Weather.prototype._makeSnow = function () {
    var g = new T.BoxGeometry(0.075, 0.075, 0.075);
    var m = new T.MeshBasicMaterial({
      color: 0xf4f7fa, transparent: true, opacity: 0.88, depthWrite: false
    });
    var mesh = new T.InstancedMesh(g, m, SNOW_N);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    return mesh;
  };

  Weather.prototype._makeFlood = function () {
    /* Standing water either side of the road. Two long sheets rather than
     * particles — a flood is a surface, and what sells it is the flat
     * horizontal reflectance against ground that is anything but flat. */
    var g = new T.PlaneGeometry(46, 300);
    var m = new T.MeshLambertMaterial({
      color: 0x5c6a70, transparent: true, opacity: 0.80,
      flatShading: true, depthWrite: false
    });
    var grp = new T.Group();
    for (var s = -1; s <= 1; s += 2) {
      var p = new T.Mesh(g, m);
      p.rotation.x = -Math.PI / 2;
      p.position.x = s * 34;
      grp.add(p);
    }
    grp.frustumCulled = false;
    return grp;
  };

  /* What is happening at this milepost, this month, this seed.
   *
   * Snow line: about 1500 m in September, dropping to roughly 600 m at the
   * turn of the year and climbing back through the spring. Below it the same
   * weather system delivers rain. That single number is why a January run and
   * an August run up the same road are different games. */
  function snowLineM(month) {
    var phase = Math.cos((month - 1) / 12 * 6.283);   // peak winter at month 1
    return 1050 - phase * 450;
  }

  /* High FS spurs — along-road "mileposts" are 0..5, which Baker storm/ice
   * models would treat as valley floor. Map elevation to crest-class weather
   * MP so Hannegan Pass Rd / Church Mountain feel like high country. */
  var HIGH_FS = {
    hannegan_rd:   { baseMp: 46.5, elev0: 580, elev1: 980 },
    church_mtn_rd: { baseMp: 38.8, elev0: 360, elev1: 520 }
  };

  function isHighFs(stageId) {
    return !!(stageId && HIGH_FS[stageId]);
  }

  /* PLOW CLASS — who scrapes this road, and how often.
   *
   * Douglas: Hannegan Pass Road should get the new accumulated snow too, and
   * unpleasantly. The reason it is worse there is not that more snow falls on
   * it -- it is that NOBODY CLEARS IT. SR-542 is a WSDOT winter route: plowed,
   * sanded, and driven often enough that the travelled lanes come back to
   * black between squalls. FR-32 is a Forest Service spur. It gets a gate in
   * November and nothing else until the melt. So the same storm that leaves
   * the highway wet leaves the spur packed, and what is on it in March is what
   * fell in December with a crust on it.
   *
   * build  how much faster pack accumulates than on a plowed highway
   * melt   how much of the highway's melt/scrape rate survives (< 1 = keeps it)
   * floor  residual packed-snow floor coefficient — the stuff that never leaves
   * cap    the most pack this road will ever carry (1.0 = buried)
   */
  var PLOW_CLASS = {
    hannegan_rd:   { build: 2.05, melt: 0.38, floor: 0.62, cap: 1.00 },
    church_mtn_rd: { build: 1.75, melt: 0.46, floor: 0.50, cap: 1.00 },
    southpass_rd:  { build: 1.30, melt: 0.70, floor: 0.26, cap: 0.85 },
    silverlake_rd: { build: 1.22, melt: 0.75, floor: 0.22, cap: 0.82 }
  };

  /** null for a plowed state highway; the unplowed profile for an FS spur. */
  function plowClass(stageId) {
    return (stageId && PLOW_CLASS[stageId]) || null;
  }

  function mountainClassMp(stageId, elevM, alongMp) {
    var cfg = HIGH_FS[stageId];
    if (!cfg) return alongMp;
    var t = (elevM - cfg.elev0) / (cfg.elev1 - cfg.elev0);
    if (t < 0) t = 0;
    if (t > 1) t = 1;
    return cfg.baseMp + t * 8.0;
  }

  /* Difficulty 0 ROOKIE .. 3 ARCADE — high-FS only multipliers. */
  function highFsStormMul(diffIdx) {
    return [0.75, 1.35, 2.55, 3.80][diffIdx | 0] || 1.35;
  }
  function highFsSnowMul(diffIdx) {
    return [0.90, 1.25, 2.05, 3.10][diffIdx | 0] || 1.25;
  }

  Weather.prototype.assess = function (mp, month, elevM, seed, opts) {
    opts = opts || {};
    var stageId = opts.stageId || null;
    var diffIdx = opts.diffIdx != null ? opts.diffIdx : 1;
    var high = isHighFs(stageId);
    var wmp = mountainClassMp(stageId, elevM, mp);

    var k = global.AidKernel && global.AidKernel.api;
    var out = {
      kind: 'clear', intensity: 0, fog: 0,
      weatherMp: wmp, highFs: high,
      stormMul: high ? highFsStormMul(diffIdx) : 1
    };

    if (k && k.ac_fog_density) {
      out.fog = k.ac_fog_density(high ? wmp : mp, month, 0, seed) || 0;
      if (high && diffIdx >= 2)
        out.fog = Math.min(1, out.fog * (1.15 + diffIdx * 0.12));
    }

    /* Winter flood season — valley only, not Hannegan. */
    var floodSeason = { 11: 0.95, 12: 0.60, 1: 0.55, 2: 1.00 }[month] || 0;
    if (!high && floodSeason > 0 && mp < 22.0 && elevM < 140) {
      var fs = ((seed >>> 0) ^ Math.round(mp * 17) ^ (month * 104729)) >>> 0;
      fs = (fs * 1103515245 + 12345) >>> 0;
      if ((fs >>> 8) / 16777216 < floodSeason * 0.62) {
        out.kind = 'flood';
        out.intensity = (0.40 + 0.50 * Math.max(0, 1 - elevM / 140)) * floodSeason;
        return out;
      }
    }

    /* Wet months. High FS + VETERAN/ARCADE: almost always storming. */
    var wet = [0, 0.72, 0.66, 0.58, 0.42, 0.30, 0.20, 0.14, 0.16, 0.30,
               0.55, 0.74, 0.78][month] || 0.3;
    if (high) {
      wet = Math.min(0.98, wet * highFsSnowMul(diffIdx) + 0.10 * diffIdx);
      if (month >= 5 && month <= 9 && diffIdx >= 2)
        wet = Math.min(0.97, Math.max(wet, 0.55 + 0.12 * (diffIdx - 1)));
    }
    var st = ((seed >>> 0) ^ Math.round((high ? wmp : mp) * 31) ^ (month * 7919)) >>> 0;
    st = (st * 1664525 + 1013904223) >>> 0;
    var roll = (st >>> 8) / 16777216;
    if (roll > wet) {
      if (high && diffIdx >= 3 && roll < wet + 0.18) {
        out.kind = 'rain';
        out.intensity = 0.35 + 0.25 * (diffIdx / 3);
        return out;
      }
      return out;
    }

    out.intensity = Math.min(1, 0.35 + (wet - roll) * 1.4);
    if (high && diffIdx >= 2)
      out.intensity = Math.min(1, out.intensity * (1.05 + 0.12 * diffIdx));

    var sline = snowLineM(month);
    if (high) sline -= 120 + diffIdx * 140;
    out.kind = (elevM >= sline) ? 'snow' : 'rain';
    return out;
  };

  /* LIGHTNING — and the first honest thing to say is that western Washington
   * barely gets any.
   *
   * Douglas asked what seasons this happens in, which is the right question.
   * The Puget Sound lowlands average roughly five to ten THUNDER DAYS A YEAR
   * -- among the lowest counts in the United States, an order of magnitude
   * below Florida. A thunderstorm here is an event people remember and talk
   * about, not weather. Modelling it as common would be the single most
   * unrealistic thing in this game.
   *
   * But it does happen, in two distinct regimes, and they are different
   * enough to be worth separating:
   *
   *   LATE SPRING AND SUMMER, UP HIGH. Afternoon and early-evening convection
   *   over the Cascades -- orographic lift building cells over the high
   *   country while the lowlands stay clear. This is the Mount Baker case, it
   *   favours the upper mileposts, and it dies away after dark.
   *
   *   LATE AUTUMN AND EARLY WINTER, ANYWHERE. Post-frontal convective cells
   *   embedded in the same systems that bring the rain -- often with graupel
   *   or small hail, frequently at night, and these are the ones that make
   *   the news. Rarer, but they can happen at any hour.
   *
   * Everything else in the year is essentially nil, and February -- the flood
   * month -- is the quietest of all for thunder.
   *
   * SAFETY. This is a light that fills the screen, so it is bounded hard:
   * a minimum interval between flashes, a capped brightness, and a ramp rather
   * than a switch. At most one restrike, never a train. After what a 4 Hz
   * blank did to this project, nothing here is allowed to approach the
   * photosensitive band -- the guard is MIN_GAP below and it is not optional. */
  var MIN_GAP = 9.0;          // seconds; a hard floor, never tuned down

  /* Douglas counter-argued the mountain case, and he is right: "it's pretty
   * spectacular thunder if it's close to Mount Baker or high on the
   * mountains." That is not sentiment, it is orography. The lowland
   * thunder-day count is the statistic everyone quotes, but the CASCADE CREST
   * runs several times higher -- summer heating drives air up a
   * three-thousand-metre wall and it builds cells the valley floor never
   * sees. Anyone who has been at Artist Point on a July afternoon has watched
   * it happen below them.
   *
   * And up there it is spectacular for a second reason that matters more than
   * frequency: you are INSIDE it. At 1,500 m the cloud base is not overhead,
   * it is around you, so strikes are close, the flash fills everything and the
   * thunder cracks instead of rolls. Distance is therefore biased hard toward
   * close with milepost, which is what makes the high country feel different
   * rather than merely more frequent.
   *
   * BRITISH COLUMBIA, which Douglas also asked about, follows the same
   * physics with the same split: the Lower Mainland and the Fraser Valley are
   * as quiet as the Puget lowlands -- Vancouver averages a handful of thunder
   * days a year -- while the Coast Mountains behind them build summer
   * convection exactly the way the Cascades do. Since the BC stages in this
   * game all run across the valley floor and the urban core, they get the
   * lowland rate, which is the honest answer for where those roads actually
   * go. */
  function stormChance(month, mp, night) {
    /* summer convection over the high country, afternoon into evening */
    if (month >= 5 && month <= 8) {
      var high = mp >= 40 ? 3.4              // the crest: Baker itself
               : mp >= 30 ? 2.0              // Glacier up to the ski area
               : mp >= 20 ? 0.60
               : 0.18;                       // the valley floor, genuinely rare
      return (night ? 0.30 : 1.0) * high * 0.030;
    }
    /* post-frontal cells, late autumn into early winter, any hour */
    if (month === 10 || month === 11 || month === 12) {
      return (night ? 1.0 : 0.8) * 0.022 * (mp >= 30 ? 1.5 : 1.0);
    }
    if (month === 4 || month === 9) return 0.010 * (mp >= 30 ? 1.8 : 1.0);
    /* Jan-Mar: nil on the lowlands; high country can still fire cells when
     * weatherMp is crest-class (Hannegan / Church on hard difficulty). */
    if (mp >= 38) return (night ? 0.55 : 0.35) * 0.014;
    return 0.0;
  }

  /* How close it feels. High on the mountain you are in the cloud, so strikes
   * are near: a crack and a flash that fills the windscreen. Down the valley
   * the same storm is something happening over there. */
  function strikeDistance(mp) {
    var r = Math.random();
    if (mp >= 40) return r * r * 0.35;        // right on top of you
    if (mp >= 30) return r * 0.55;
    if (mp >= 20) return 0.25 + r * 0.55;
    return 0.40 + r * 0.60;                   // a rumble across the fields
  }

  Weather.prototype.lightningStep = function (dt, w, month, mp, night) {
    if (this.flash === undefined) { this.flash = 0; this.since = MIN_GAP; this.restrike = 0; }
    this.since += dt;

    /* decay whatever is lit */
    if (this.flash > 0) {
      this.flash -= dt * 5.2;
      if (this.flash < 0) this.flash = 0;
      /* a single restrike, and only one */
      if (this.restrike > 0 && this.flash < 0.25) {
        this.restrike = 0;
        this.flash = 0.72;
      }
    }

    /* Strike needs a storm. High FS + snow can still flash (graupel cells /
     * orographic convection around Baker) — Douglas: spectacular thunder
     * close to the mountain. Lowland snow stays quiet. */
    if (!w) return this.flash;
    var stormy = (w.kind === 'rain' || w.kind === 'flood' ||
                  (w.highFs && (w.kind === 'snow' || w.kind === 'rain')));
    if (!stormy) return this.flash;
    if (this.since < MIN_GAP) return this.flash;

    var wmp = (w.weatherMp != null) ? w.weatherMp : mp;
    var mul = (w.stormMul != null) ? w.stormMul : 1;
    var p = stormChance(month, wmp, night) * (w.intensity || 0) * mul * dt;
    if (Math.random() < p) {
      this.since = 0;
      this.flash = 1.0;
      this.restrike = Math.random() < (w.highFs ? 0.62 : 0.45) ? 1 : 0;
      this.lastDist = strikeDistance(wmp);      // 0 close .. 1 far
      if (global.AidSfx && global.AidSfx.thunder) {
        /* the gap is the point: three seconds to the kilometre. Delayed for
         * real rather than played with the flash, because the delay IS how a
         * storm tells you how far away it is. */
        var d = this.lastDist;
        var delay = 0.25 + d * 9.0;
        var fn = global.AidSfx.thunder;
        setTimeout(function () { try { fn(d); } catch (e) {} }, delay * 1000);
      }
    }
    return this.flash;
  };

  /**
   * Road snow pack: partial accumulation that worsens while snow is falling.
   *
   * Douglas: we have ice but not accumulated partial snow on roads yet —
   * implement that; when snow is currently falling it gets worse.
   *
   * `pack` 0..1 is how much of the road is snow-covered (not ice kind).
   * Falls build pack; rain washes it; clear/warm melt it slowly. High winter
   * at elevation keeps a residual floor even between squalls.
   *
   * `opts.stageId` matters for two separate reasons and they are worth keeping
   * apart:
   *
   *   THE SNOW LINE MUST AGREE WITH assess(). On a high FS spur assess() drops
   *   the snow line by 120 + 140·diffIdx metres, because along-road mileposts
   *   0..5 are not what the weather up there is keyed to. This function did
   *   not know that, so it was gating accumulation on the UNLOWERED line: the
   *   game would put you in falling snow on Hannegan and then refuse to let a
   *   single flake stick. Snow fell through the road. The two snow lines are
   *   now the same number.
   *
   *   NOBODY PLOWS IT. See PLOW_CLASS above. This is the part the player feels.
   */
  Weather.prototype.tickSnowPack = function (dt, w, elevM, month, opts) {
    if (!w) w = { kind: 'clear', intensity: 0 };
    if (dt <= 0) dt = 0.016;
    if (dt > 0.1) dt = 0.1;
    elevM = elevM != null ? elevM : 400;
    month = month || 1;
    opts = opts || {};
    var stageId = opts.stageId || null;
    var diffIdx = opts.diffIdx != null ? opts.diffIdx : 1;
    var high = isHighFs(stageId);
    var pc = plowClass(stageId);
    var pack = this.snowPack || 0;
    var I = w.intensity || 0;
    var sline = snowLineM(month);
    if (high) sline -= 120 + diffIdx * 140;      /* same line assess() used */
    /* How wintery / high is this place? */
    var winter = [1, 0.95, 0.8, 0.55, 0.25, 0.05, 0, 0, 0.1, 0.4, 0.75, 0.95]
                 [(month < 1 ? 1 : month > 12 ? 12 : month) - 1];
    var aboveSnow = elevM >= sline - 80;
    var altK = Math.max(0, Math.min(1, (elevM - 250) / 900));
    /* A high FS spur's road elevation understates the country it is in --
     * the same lift mountainClassMp() gives the storm model. */
    if (high) altK = Math.min(1, altK + 0.30);
    var cap = pc ? pc.cap : 1;

    if (w.kind === 'snow' && I > 0.02 && aboveSnow) {
      /* Falling snow: pack rises faster the harder it falls.
       * Base rate ~full pack in ~45–90 s of heavy snow at elevation. */
      var build = 0.014 * I * (0.55 + I * 0.65) * (0.7 + altK * 0.55);
      /* Already-packed road still gains a greasy fresh layer (slightly slower) */
      build *= 1.0 - pack * 0.25;
      if (pc) build *= pc.build;                 /* unplowed: it just piles up */
      pack = Math.min(cap, pack + build * dt);
    } else if (w.kind === 'rain' || w.kind === 'flood') {
      /* Rain/flood washes snow off quickly */
      var wash = 0.10 * Math.max(0.25, I) * (1.1 - altK * 0.4);
      /* On an unplowed spur rain cuts the surface but the pack under the
       * timber survives it -- it goes to rotten wet snow, not to bare road. */
      if (pc) wash *= 0.55 + pc.melt * 0.45;
      pack = Math.max(0, pack - wash * dt);
    } else {
      /* Clear: melt. Fast in summer / low elev; slow in midwinter high. */
      var melt = 0.008 * (1.0 - winter * 0.75) * (1.3 - altK * 0.7);
      if (elevM < sline - 200) melt *= 1.9;
      if (month >= 5 && month <= 9) melt *= 2.4;
      if (pc) melt *= pc.melt;                   /* no plow, no sand, no traffic */
      pack = Math.max(0, pack - melt * dt);
    }

    /* Seasonal residual floor: deep winter + high elev keeps partial pack
     * even between storms (packed snow / old plow berms). */
    var floor = 0;
    if (winter > 0.35 && elevM >= sline - 150) {
      floor = winter * altK * altK * 0.32;
      if (w.kind === 'snow') floor = Math.max(floor, I * 0.12);
    }
    /* UNPLOWED FLOOR. The road is not scraped, so the floor is far higher and
     * it starts in the shoulder seasons rather than waiting for deep winter --
     * an October storm is still on FR-32 in November. */
    if (pc && winter > 0.05 && elevM >= sline - 260) {
      var uf = winter * pc.floor * (0.45 + altK * 0.55);
      if (w.kind === 'snow') uf = Math.max(uf, I * 0.22);
      if (uf > floor) floor = uf;
    }
    if (pack < floor) pack = floor;
    if (pack > cap) pack = cap;
    if (pack < 0.001) pack = 0;

    this.snowPack = pack;
    w.snowPack = pack;
    /* Effective cover for grip/visual while flakes are still landing harder */
    var falling = (w.kind === 'snow') ? I : 0;
    w.snowCover = Math.min(1, pack * 0.92 + falling * 0.18);
    /* Published so the renderer draws an unplowed road as an unplowed road
     * (buried shoulders, two dirty ruts) instead of plowed lanes. */
    w.snowUnplowed = !!pc;
    return pack;
  };

  /* Called every frame. `cam` is the camera position, `speed` m/s, `head` the
   * direction of travel so rain can rake the right way. */
  Weather.prototype.update = function (dt, cam, speed, head, w) {
    this.t += dt;
    /* Never trust the caller for this. An undefined report used to throw here
     * every frame, and because the renderer clears the overlay canvas before
     * drawing, a throw at this point wiped the screen. Clear weather is the
     * correct answer to "I do not know yet". */
    if (!w) w = { kind: 'clear', intensity: 0 };
    var kind = w.kind, I = w.intensity || 0;

    this.rain.visible = kind === 'rain' && I > 0.02;
    this.snow.visible = kind === 'snow' && I > 0.02;
    this.flood.visible = kind === 'flood';

    if (this.flood.visible) {
      this.flood.position.set(cam.x, cam.y - 1.4, cam.z);
      this.flood.rotation.y = head;
      this.flood.children[0].material.opacity = 0.55 + 0.3 * I;
    }

    var m = this._m, i, n, x, y, z;
    /* the rake: forward component of the streak grows with speed, so at a
     * standstill rain falls vertically and at 80 mph it comes at the screen */
    var rake = Math.min(1.5, speed / 30);

    if (this.rain.visible) {
      n = Math.floor(RAIN_N * I);
      for (i = 0; i < RAIN_N; i++) {
        var o = i * 4;
        this._rp[o + 1] -= this._rp[o + 3] * dt;
        if (this._rp[o + 1] < 0) {
          this._rp[o + 1] += BOX_H;
          this._rp[o] = (this._r() - 0.5) * BOX_W;
          this._rp[o + 2] = (this._r() - 0.5) * BOX_D;
        }
        if (i >= n) { m.scale.set(0, 0, 0); m.position.set(0, -999, 0); }
        else {
          x = cam.x + this._rp[o];
          y = cam.y + this._rp[o + 1] - BOX_H * 0.45;
          z = cam.z + this._rp[o + 2];
          m.position.set(x, y, z);
          m.rotation.set(rake * 0.55, head, 0);
          m.scale.set(1, 1 + rake * 1.9, 1);
        }
        m.updateMatrix();
        this.rain.setMatrixAt(i, m.matrix);
      }
      this.rain.instanceMatrix.needsUpdate = true;
    }

    if (this.snow.visible) {
      n = Math.floor(SNOW_N * I);
      for (i = 0; i < SNOW_N; i++) {
        var q = i * 5;
        this._sp[q + 1] -= this._sp[q + 3] * dt;
        /* snow drifts. The lateral wander is what makes it read as snow and
         * not as white rain, and it costs one sine per flake. */
        this._sp[q] += Math.sin(this.t * 0.8 + this._sp[q + 4]) * dt * 1.3;
        if (this._sp[q + 1] < 0) {
          this._sp[q + 1] += BOX_H;
          this._sp[q] = (this._r() - 0.5) * BOX_W;
          this._sp[q + 2] = (this._r() - 0.5) * BOX_D;
        }
        if (i >= n) { m.scale.set(0, 0, 0); m.position.set(0, -999, 0); }
        else {
          m.position.set(cam.x + this._sp[q],
                        cam.y + this._sp[q + 1] - BOX_H * 0.45,
                        cam.z + this._sp[q + 2]);
          m.rotation.set(this.t + this._sp[q + 4], this.t * 0.6, 0);
          m.scale.set(1, 1, 1);
        }
        m.updateMatrix();
        this.snow.setMatrixAt(i, m.matrix);
      }
      this.snow.instanceMatrix.needsUpdate = true;
    }
  };

  /* Fog is not a particle system — it is the scene's own fog, pulled in and
   * pushed out. The kernel decides how thick; this decides what colour, which
   * is the difference between a valley fog (flat, bright, blinding) and a
   * snow squall (grey and close). */
  Weather.prototype.applyFog = function (scene, era, w) {
    if (!scene.fog) return;
    var base = era.fogFar || 900;
    var f = Math.max(0, Math.min(1, w.fog || 0));
    var squall = (w.kind === 'snow' || w.kind === 'rain') ? w.intensity * 0.55 : 0;
    var close = Math.max(f, squall);
    scene.fog.far = base * (1 - close * 0.82) + 60 * close;
    scene.fog.near = Math.min(scene.fog.far * 0.35, era.fogNear || 60);
    if (f > 0.05) {
      /* radiation fog is BRIGHT -- it is lit from above and it is the
       * whiteout, not the darkness, that makes it dangerous */
      scene.fog.color.setHex(0xd8dcd8);
    } else if (squall > 0.05) {
      scene.fog.color.setHex(w.kind === 'snow' ? 0xc6ccd2 : 0x9aa4ac);
    } else {
      scene.fog.color.setHex(era.fog);
    }
  };

  global.AidWeather = {
    init: function (three) { T = three; },
    Weather: Weather,
    snowLineM: snowLineM,
    isHighFs: isHighFs,
    mountainClassMp: mountainClassMp,
    plowClass: plowClass
  };
})(window);
