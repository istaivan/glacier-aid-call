/* daylight.js — what time it is, and what that does to everything.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * ---------------------------------------------------------------------------
 * Douglas: "add headlights for evening early morning and dead of night times
 * of day", and then "modify the headlight behavior as it interacts with the
 * weather especially fog", and "create proper lighting interactions with the
 * flares in all the weather conditions and in dim light."
 *
 * All three need the same missing thing, and the game did not have it: A TIME.
 *
 * Until now `night` was faked from the MONTH -- `sel.month < 4 || sel.month > 9`
 * -- which is not a time of day at all, it is a season standing in for one. It
 * meant every October run was "night" at noon and every July run was daylight
 * at three in the morning, and it is why the flare code has had a `night`
 * parameter since it was written that never once meant what it says.
 *
 * ---------------------------------------------------------------------------
 * THE SUN, WITHOUT AN EPHEMERIS
 *
 * This is 48.9 degrees north, which is far enough up that the daylight swing
 * across the year is enormous and is itself part of the setting: a December
 * call on Mount Baker is in the dark by half past four, and a June one still
 * has light at ten. Getting that right matters more than getting the azimuth
 * right to a degree, so this models the thing that shows and skips the thing
 * that does not.
 *
 * Sunrise and sunset are computed from the latitude and the day of the year by
 * the standard declination approximation, which is accurate to a few minutes
 * at this latitude -- far inside the resolution of a game that picks a MONTH
 * rather than a date. Civil twilight is taken as the sun 6 degrees below the
 * horizon, which is the real definition and is almost exactly the moment
 * headlights become necessary.
 *
 * `level` is the one number everything else reads: 1 in full daylight, 0 in
 * full dark, with a smooth twilight between. Nothing downstream has to know
 * about declination.
 */
(function (global) {
  'use strict';

  var LAT = 48.9;                       // Mount Baker Highway, near enough
  var LON = 122.5;                      // degrees WEST, Bellingham
  var STD_MERIDIAN = 120;               // Pacific time
  var RAD = Math.PI / 180;

  /* ---- CLOCK TIME IS NOT SOLAR TIME ---------------------------------------
   *
   * The first cut of this file computed everything in SOLAR time and then
   * handed the answer back as if it were the time on a watch. The harness
   * caught it immediately: it put midsummer sunset at 20:00, and anyone who
   * has been outside here in June knows it is closer to quarter past nine.
   *
   * Two corrections, and both matter at this longitude:
   *
   *   LONGITUDE   Bellingham sits about 2.5 degrees west of the Pacific
   *               standard meridian, and the sun is four minutes later per
   *               degree -- so solar noon falls about ten minutes after clock
   *               noon even in winter.
   *   DAYLIGHT    an hour, roughly March to November. This is why a summer
   *   SAVING      evening here runs so late: the long day and the clock shift
   *               compound.
   *
   * Together they put midsummer sunset near 21:10 and midwinter sunset near
   * 16:10, which is what the calendar actually says for this town. Getting it
   * wrong by an hour would have made every dusk mission an hour early.
   *
   * DST is taken as months 3-10 inclusive. The real rule has moved twice --
   * it was much shorter before 1966 and was widened again in 2007 -- and the
   * game selects a MONTH rather than a date, so a finer model would be
   * precision this input cannot carry. Said out loud rather than implied. */
  function dstHours(month) {
    return (month >= 3 && month <= 10) ? 1 : 0;
  }

  /** Clock hour -> local solar hour. */
  function solarHour(hour, month) {
    var lonCorr = (STD_MERIDIAN - LON) / 15;      // hours; negative here
    return hour - dstHours(month) + lonCorr;
  }

  /** Local solar hour -> clock hour, the inverse. */
  function clockHour(solar, month) {
    var lonCorr = (STD_MERIDIAN - LON) / 15;
    return solar + dstHours(month) - lonCorr;
  }

  /* Representative day-of-year for each month, taken at the middle of it --
   * the game selects a month, not a date, so the middle is the honest choice
   * rather than the first. */
  var MONTH_DOY = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];

  /** Solar declination, degrees, from the day of the year. */
  function declination(doy) {
    return 23.44 * Math.sin(RAD * (360 / 365) * (doy - 81));
  }

  /**
   * Sunrise and sunset, in hours, for a month at this latitude.
   * Returns { rise, set, length } -- and at this latitude the length runs from
   * about 8.2 hours in December to about 16.2 in June, which is most of what
   * makes a winter call on this road feel different.
   */
  function sunTimes(month) {
    var doy = MONTH_DOY[Math.max(0, Math.min(11, (month | 0) - 1))];
    var dec = declination(doy);
    var cosH = -Math.tan(LAT * RAD) * Math.tan(dec * RAD);
    /* clamp for the polar cases; at 48.9 they never occur, but a NaN here
     * would propagate into every light in the game -- and this project has
     * learned exactly what a quiet NaN costs */
    if (cosH > 1) cosH = 1;
    if (cosH < -1) cosH = -1;
    var H = Math.acos(cosH) / RAD / 15;         // half-day length, hours
    /* returned on the CLOCK, which is what the player sets and reads */
    return { rise: clockHour(12 - H, month), set: clockHour(12 + H, month),
             length: 2 * H };
  }

  /** Sun elevation in degrees at `hour` (0..24) in `month`. */
  function elevation(hour, month) {
    var doy = MONTH_DOY[Math.max(0, Math.min(11, (month | 0) - 1))];
    var dec = declination(doy) * RAD;
    /* the hour arriving here is on the CLOCK; the geometry needs solar */
    var ha = (solarHour(hour, month) - 12) * 15 * RAD;   // hour angle
    var la = LAT * RAD;
    var s = Math.sin(la) * Math.sin(dec) +
            Math.cos(la) * Math.cos(dec) * Math.cos(ha);
    if (s > 1) s = 1; if (s < -1) s = -1;
    return Math.asin(s) / RAD;
  }

  /* ---- THE ONE NUMBER -----------------------------------------------------
   *
   * `level`: 1 in full daylight, 0 in full dark.
   *
   * The band that matters is between +6 and -6 degrees of elevation. Above +6
   * it is unambiguously day; below -6 it is civil night and genuinely dark on
   * a mountain road with no street lighting. In between is the twilight the
   * whole feature is about, and it is where headlights come on.
   */
  function levelFor(hour, month) {
    var el = elevation(hour, month);
    if (el >= 6) return 1;
    if (el <= -6) return 0;
    var t = (el + 6) / 12;
    /* smoothstep, because a linear ramp reads as a dimmer being turned and
     * the real thing is slow at the ends and quick through the middle */
    return t * t * (3 - 2 * t);
  }

  /** A name for the HUD and the dispatch screen. */
  function phaseName(hour, month) {
    var el = elevation(hour, month);
    if (el >= 12) return 'DAY';
    if (el >= 6) return hour < 12 ? 'MORNING' : 'AFTERNOON';
    if (el >= 0) return hour < 12 ? 'SUNRISE' : 'SUNSET';
    if (el >= -6) return hour < 12 ? 'DAWN' : 'DUSK';
    if (hour >= 23 || hour < 3) return 'DEAD OF NIGHT';
    return 'NIGHT';
  }

  /* ---- HEADLAMPS ----------------------------------------------------------
   *
   * Douglas asked for the weather interaction specifically, "especially fog",
   * and it is the part that is easy to get wrong in a way everybody notices.
   *
   * Three separate things, and they behave differently:
   *
   *   ON      lamps are lit. Dark enough, OR fog, OR heavy rain or snow --
   *           a vehicle in fog runs its lights at noon, and that is most of
   *           what fog looks like from inside it.
   *   BEAM    the visible SHAFT in front of the lamp. In clear air at night
   *           you see the lamp and not the shaft; the shaft needs something
   *           to scatter off, so it is driven almost entirely by the fog and
   *           precipitation term, not by darkness.
   *   HIGH    main beam. The one thing a driver must NOT do in fog is switch
   *           to high beam -- the light comes straight back at you -- so
   *           high beam is available in clear dark and suppressed in fog,
   *           which is a real rule and a nice piece of teaching.
   */
  function lamps(level, wx) {
    var fog = (wx && wx.fog) || 0;
    var precip = (wx && wx.intensity) || 0;
    var wet = (wx && (wx.kind === 'rain' || wx.kind === 'snow')) ? precip : 0;
    var dark = 1 - level;

    var on = dark > 0.30 || fog > 0.32 || wet > 0.55;
    /* scatter: what makes a beam visible in air */
    var scatter = Math.min(1, fog * 1.10 + wet * 0.55);
    /* HIGH BEAM: only in genuine dark, on an empty road, and NEVER in fog */
    var high = dark > 0.72 && fog < 0.18 && wet < 0.35;

    return {
      on: on,
      /* how bright the lens reads */
      lamp: on ? Math.min(1, 0.35 + dark * 0.85) : 0,
      /* how visible the shaft is */
      beam: on ? Math.min(1, 0.12 + scatter * 0.95) * Math.min(1, dark + 0.30) : 0,
      high: high,
      /* FOG LAMPS: low, wide and yellow, and they come on for fog rather than
       * for darkness -- which is the whole distinction */
      fogLamp: fog > 0.40,
      scatter: scatter
    };
  }

  /* ---- WHAT A FLARE DOES IN ALL OF THIS -----------------------------------
   *
   * Douglas: "create proper lighting interactions with the flares in all the
   * weather conditions and in dim light."
   *
   * A road flare is a point source of about 15,000 candela burning at
   * roughly 1,600 K -- deep orange, and much redder than anything else on the
   * road. Three things change with the conditions:
   *
   *   REACH   in clear air a flare is a bright point you see a long way off.
   *           In fog it is much closer before you see it AT ALL, and then it
   *           is enormous -- the halo is the fog lit up, so it grows with the
   *           density even as the useful range collapses. That inversion is
   *           the most recognisable thing about them and it is worth getting
   *           the right way round.
   *   POOL    the lit ground around it. Rain makes the road specular, so a
   *           flare on wet tarmac throws a much longer reflected streak than
   *           one on dry.
   *   COLOUR  snow scatters the orange back at you and everything near a
   *           flare in falling snow goes warm; fog does the same more so.
   */
  function flare(level, wx) {
    var fog = (wx && wx.fog) || 0;
    var kind = (wx && wx.kind) || 'clear';
    var precip = (wx && wx.intensity) || 0;
    var dark = 1 - level;

    var wetRoad = (kind === 'rain' || kind === 'flood') ? precip : 0;
    var snowing = kind === 'snow' ? precip : 0;

    return {
      /* the flame itself barely cares about the weather -- it is burning */
      core: 0.55 + dark * 0.45,
      /* THE HALO GROWS WITH FOG. It is the fog being lit, not the flare
       * getting brighter. */
      halo: (0.22 + dark * 0.40) * (1 + fog * 2.2 + snowing * 1.1),
      /* and the range at which it is visible COLLAPSES in the same fog */
      reach: Math.max(0.18, 1 - fog * 0.78 - precip * 0.20),
      /* the pool on the ground, longer on a wet road */
      pool: (0.18 + dark * 0.42) * (1 + wetRoad * 1.4),
      /* how much of the surroundings go warm */
      spill: dark * (0.35 + fog * 0.5 + snowing * 0.45)
    };
  }

  /* ==========================================================================
   * THE SKY PALETTE
   * ==========================================================================
   *
   * Douglas: "do something about the colors in the game being kind of drab but
   * keep it realistic to real-life driving and scenery. give us nice sunsets
   * and the occasionally really nice sky colors. take inspiration in a non
   * infringing way from Tore Ofteness's photos of the region."
   *
   * WHAT IS BORROWED AND WHAT IS NOT. Ofteness has spent decades photographing
   * Whatcom County, and what is taken from that body of work is the CHARACTER
   * OF THE LIGHT here, which is a fact about the place and not anybody's
   * property -- no image is copied, traced, sampled or reproduced. Four
   * observations about how this corridor actually looks, which are exactly the
   * four things the old sky got wrong:
   *
   *   1. OVERCAST IS BRIGHT. The default Northwest sky is not a dark grey, it
   *      is a luminous pearl -- a high sheet of cloud that scatters light from
   *      everywhere at once. Rendering "overcast" as "dim" is the single
   *      biggest reason a Northwest scene reads as drab, and it is wrong: on a
   *      flat white day the sky is the BRIGHTEST thing in the frame.
   *
   *   2. THE GREENS ARE SATURATED, not olive. Everything here is wet most of
   *      the year and wet foliage is deeply saturated, particularly under that
   *      same flat light, which removes the specular wash that would grey it
   *      out in direct sun. So low light level must not desaturate the world.
   *
   *   3. THE INTERESTING LIGHT IS AT THE ENDS OF THE DAY and it is LOW and
   *      RAKING. At this latitude in winter the sun never gets far above the
   *      hills, so it comes down the valley almost horizontally -- long light,
   *      long shadows, and a lit underside to the cloud.
   *
   *   4. ALPENGLOW. For a few minutes after the sun has left the valley floor
   *      it is still on the snow up top, and Baker and Shuksan go pink while
   *      the road below is already in blue shadow. This is the signature image
   *      of the region and the game has had the geometry for it all along --
   *      it just never had a sun low enough to produce it.
   *
   * Returns everything the renderer needs to dress a frame.
   */
  var SKY = [
    /* elevation floor, top,       mid,        bottom,     glow,      amount */
    [ 30, 0x3f74c6, 0x7ea8d2, 0xbdd0dc, 0xffd9a0, 0.00],  /* high sun    */
    [ 14, 0x4a7cc4, 0x8bb0d4, 0xcbd8dc, 0xffcf94, 0.06],  /* mid morning */
    [  6, 0x4a72b4, 0x9aacc4, 0xe0cfae, 0xffb469, 0.26],  /* low sun     */
    [  1, 0x3d5f9e, 0xa08fa6, 0xf0b276, 0xff8f40, 0.62],  /* golden hour */
    [ -2, 0x2b4076, 0x7b6386, 0xe08a58, 0xff6f34, 0.85],  /* sunset      */
    [ -6, 0x1d2c58, 0x4e4570, 0xa85a54, 0xf2552e, 0.72],  /* civil dusk  */
    [-12, 0x121b3c, 0x252745, 0x4c3a55, 0x8c3f45, 0.34],  /* nautical    */
    [-90, 0x070b1a, 0x0c1226, 0x161d30, 0x2a2c46, 0.10]   /* night       */
  ];

  function lerpHex(a, b, t) {
    var ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    var br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    return ((Math.round(ar + (br - ar) * t) << 16) |
            (Math.round(ag + (bg - ag) * t) << 8) |
             Math.round(ab + (bb - ab) * t)) >>> 0;
  }

  function sky(hour, month, wx, seed) {
    var el = elevation(hour, month);
    var i = 0;
    while (i < SKY.length - 1 && el < SKY[i][0]) i++;
    var A = SKY[Math.max(0, i - 1)], B = SKY[i];
    var span = A[0] - B[0];
    var t = span <= 0 ? 0 : (A[0] - el) / span;
    if (t < 0) t = 0; else if (t > 1) t = 1;

    var top = lerpHex(A[1], B[1], t);
    var mid = lerpHex(A[2], B[2], t);
    var bot = lerpHex(A[3], B[3], t);
    var glow = lerpHex(A[4], B[4], t);
    var amt = A[5] + (B[5] - A[5]) * t;

    /* ---- THE OCCASIONAL REALLY NICE ONE --------------------------------
     * Douglas asked for these to be OCCASIONAL, which is the important word.
     * A spectacular sky every evening is worth nothing; the reason a good one
     * lands is that most of them are ordinary. So it is seeded off the day and
     * fires about one run in seven, and when it does the band goes deeper and
     * pushes toward crimson rather than merely brighter -- which is what high
     * cloud catching light from below the horizon actually does. */
    var s = ((seed || 0) * 2654435761) >>> 0;
    s = (s ^ (s >>> 15)) >>> 0;
    var vivid = ((s % 1000) / 1000);
    var special = vivid > 0.86 ? (vivid - 0.86) / 0.14 : 0;
    if (special > 0 && el < 8 && el > -10) {
      glow = lerpHex(glow, 0xff4f5e, special * 0.55);
      mid = lerpHex(mid, 0xc07a86, special * 0.34);
      amt = Math.min(1, amt * (1 + special * 0.55));
    }

    /* ---- WEATHER ---------------------------------------------------------
     * Overcast pulls everything toward that luminous pearl and kills the
     * directional band outright -- you cannot see a sunset through a deck of
     * stratus, and pretending otherwise is what makes weather look painted on.
     * Fog does the same but tighter and lower. */
    var fog = (wx && wx.fog) || 0;
    var precip = (wx && wx.intensity) || 0;
    var over = Math.min(1, fog * 0.85 + precip * 0.60);
    if (over > 0) {
      /* the pearl is brighter at midday and goes gunmetal at night -- but it
       * is NEVER darker than the clear sky it replaces at the same hour */
      var lum = levelFor(hour, month);
      var pearl = lerpHex(0x2a3040, 0xd6dade, Math.min(1, 0.25 + lum * 0.95));
      top = lerpHex(top, pearl, over * 0.80);
      mid = lerpHex(mid, pearl, over * 0.86);
      bot = lerpHex(bot, pearl, over * 0.78);
      amt *= (1 - over * 0.92);
    }

    /* ---- ALPENGLOW -------------------------------------------------------
     * Live only in the narrow window where the sun is below the valley floor
     * but still on the summits: roughly -1 to -6 degrees. Returned as a
     * strength for the renderer to tint high ground with. */
    var alpen = 0;
    if (el < 0.5 && el > -6.5) {
      alpen = 1 - Math.abs(el + 3) / 3.5;
      if (alpen < 0) alpen = 0;
      alpen *= (1 - over * 0.9);
    }

    return {
      top: top, mid: mid, bot: bot, glow: glow, glowAmt: amt,
      elevation: el, alpenglow: alpen, overcast: over, special: special
    };
  }

  global.AidDaylight = {
    LAT: LAT,
    LON: LON,
    MONTH_DOY: MONTH_DOY,
    solarHour: solarHour,
    clockHour: clockHour,
    dstHours: dstHours,
    sunTimes: sunTimes,
    elevation: elevation,
    levelFor: levelFor,
    phaseName: phaseName,
    lamps: lamps,
    flare: flare,
    sky: sky,
    lerpHex: lerpHex
  };
})(window);
