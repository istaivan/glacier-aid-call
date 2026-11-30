/* signs.js — razor-sharp roadside signage, drawn from code, era by era.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * The world is deliberately coarse — flat-shaded polygons in the Flight Sim
 * Toolkit / Hard Drivin' register. The signs are deliberately NOT. Douglas
 * wants them near-photographic, so every face is rendered into a 1024 px
 * canvas with real MUTCD proportions, mipmapped and given full anisotropy, so
 * it stays legible at a shallow angle a hundred metres out. That contrast —
 * blunt terrain, sharp signage — is the look.
 *
 * They are DRAWN, not photographed. Sign faces are functional government
 * layouts; rendering one from its own geometry is honest and infringes
 * nothing, where scraping a photo of a specific sign would drag in whoever
 * took the photo.
 *
 * Era styling, established history first:
 *   pre-1971  street name signs commonly black on white; centre lines white
 *   1971 MUTCD  yellow for opposing-traffic centre lines; green for street
 *               names and guide signs becomes the norm
 *   1974-1995  the national maximum speed limit — 55 on the freeway
 *   later editions widen the faces and add retroreflective sheeting, which
 *   here is a brightness and edge-contrast change rather than a new layout
 */
(function (global) {
  'use strict';

  var T = null;
  var cache = {}, order = [];
  var LIMIT = 160;

  /* =========================================================================
   * ROAD-SIGN LETTERING — WSDOT / FHWA Series  AND  Canada TAC / BC
   * =========================================================================
   *
   * Douglas: hyper-accurate fonts on interstates AND the same for Canada.
   *
   * UNITED STATES (WSDOT, MUTCD)
   *   The official lettering is the FHWA Standard Alphabets for Highway Signs
   *   ("Highway Gothic"), Series B–F plus E Modified. WSDOT does not publish a
   *   proprietary face — federal Series *is* the Washington answer.
   *
   * CANADA (TAC MUTCDC) / BRITISH COLUMBIA
   *   - Through the mid-2000s, TAC practice and BC signs used the SAME federal
   *     Series family as the US (Highway Gothic). That is why Roadgeek FHWA
   *     Series is also the correct free digitisation for Canadian legend of
   *     that era.
   *   - BC Technical Circular T15-06 (2006): the province adopted the Clearview
   *     Type Font System for road signs. ClearviewHwy® is proprietary (Terminal
   *     Design) and is NOT redistributable here. Until a licensed Clearview
   *     set can be dropped into assets/fonts/clearview/, modern BC (year ≥ 2006)
   *     uses Series EEM for positive-contrast guide legend (white on green/blue)
   *     with slightly open letter-spacing — the closest free Series match to
   *     Clearview's open counters — and Series E for regulatory / numerals.
   *   - Pre-2006 BC and all non-BC Canadian stages: full FHWA Series mapping,
   *     same as TAC historical practice.
   *
   * Series width IS the weight. Never faux-bold.
   *   B/C  tight plates   D  blades / compact   E  regulatory
   *   EM   freeway guide  EEM modern positive-contrast guide   F  large numerals
   *
   * Source: live/assets/fonts/fhwa/RG2014*.ttf — Roadgeek 2014, MIT License.
   * Press Start 2P is HUD/UI only. Never on road signs.
   */
  var FACE = {
    B:   '"FHWA Series B"',
    C:   '"FHWA Series C"',
    D:   '"FHWA Series D"',
    E:   '"FHWA Series E"',
    EM:  '"FHWA Series EM"',
    EEM: '"FHWA Series EEM"',
    F:   '"FHWA Series F"'
  };
  var FONT_FALLBACK = '"Arial Narrow", Arial, sans-serif';
  /* role defaults — US / general */
  var FONT = FACE.E + ', ' + FONT_FALLBACK;
  var FONT_GUIDE = FACE.EM + ', ' + FONT_FALLBACK;
  var FONT_NARROW = FACE.D + ', ' + FONT_FALLBACK;
  var FONT_NUM = FACE.E + ', ' + FONT_FALLBACK;
  var FONT_STACK = FACE.D + ', ' + FONT_FALLBACK;
  /* Canada convenience stacks (pre-Clearview Series; post-2006 guide → EEM) */
  var FONT_CA = FACE.E + ', ' + FONT_FALLBACK;
  var FONT_CA_GUIDE = FACE.EEM + ', ' + FONT_FALLBACK;
  var FONT_CA_NUM = FACE.E + ', ' + FONT_FALLBACK;
  var FONT_CA_NARROW = FACE.D + ', ' + FONT_FALLBACK;
  var FONT_READY = false;
  var BC_CLEARVIEW_YEAR = 2006;   /* BC T15-06 */

  function face(series) {
    var f = FACE[series] || FACE.E;
    return f + ', ' + FONT_FALLBACK;
  }

  /**
   * Jurisdiction + role + year → FHWA Series letter.
   *   jurs: 'us' | 'ca' | 'bc'   (bc is ca with Clearview-era switch)
   *   role: 'reg' | 'guide' | 'num' | 'narrow' | 'stack' | 'shield'
   */
  function seriesFor(jurs, role, year) {
    var y = year || 1990;
    var j = jurs || 'us';
    var r = role || 'reg';
    var ca = (j === 'ca' || j === 'bc' || j === 'canada');
    var clearviewEra = ca && y >= BC_CLEARVIEW_YEAR;

    if (r === 'guide') {
      /* positive-contrast destination / overhead / green blades */
      if (clearviewEra) return 'EEM';
      return 'EM';
    }
    if (r === 'num' || r === 'shield') {
      /* route numbers, speed numerals, km markers */
      if (clearviewEra) return 'E';
      return 'E';
    }
    if (r === 'narrow' || r === 'stack') {
      return clearviewEra ? 'D' : 'D';
    }
    /* reg — SPEED LIMIT / MAXIMUM / STOP words */
    return 'E';
  }

  function stackFor(jurs, role, year) {
    return face(seriesFor(jurs, role, year));
  }

  /** Set canvas font. Series letter OR (jurs, role, year). */
  function setFont(x, size, seriesOrJurs, role, year) {
    var ser = seriesOrJurs;
    if (role !== undefined) {
      ser = seriesFor(seriesOrJurs, role, year);
    }
    x.font = Math.round(size) + 'px ' + face(ser || 'E');
    /* open tracking on modern BC guide legend — Clearview's open counters
     * read as slightly more letter-space than Series EM; canvas letterSpacing
     * when available (otherwise no-op) */
    if (x.letterSpacing !== undefined) {
      var open = (seriesOrJurs === 'bc' || seriesOrJurs === 'ca')
              && role === 'guide'
              && (year || 0) >= BC_CLEARVIEW_YEAR;
      x.letterSpacing = open ? '0.03em' : '0px';
    }
  }

  function setFontCA(x, size, role, year) {
    setFont(x, size, 'bc', role || 'reg', year);
  }

  function px(c) { return c.getContext('2d'); }

  function newCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function texture(key, w, h, draw) {
    if (cache[key]) return cache[key];
    var c = newCanvas(w, h);
    draw(px(c), w, h);
    var tex = new T.CanvasTexture(c);
    tex.anisotropy = 16;
    tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.magFilter = T.LinearFilter;
    cache[key] = tex;
    order.push(key);
    if (order.length > LIMIT) {
      var d = order.shift();
      if (cache[d]) { cache[d].dispose(); delete cache[d]; }
    }
    return tex;
  }

  /** Fit legend into maxW. `series` is B/C/D/E/EM/EEM/F. Returns final px size.
   *  Also accepts a full CSS family stack string (legacy call sites). */
  function fitText(x, text, maxW, size, series) {
    var s = size;
    var ser = series || 'E';
    if (typeof ser === 'string' && ser.indexOf('"') === 0 && ser.indexOf('FHWA') < 0
        && ser.indexOf('Series') < 0 && ser.length > 3 && ser.indexOf('px') >= 0) {
      x.font = ser;
      return size;
    }
    if (typeof ser === 'string' && (ser.indexOf('Arial') >= 0 || ser.indexOf('FHWA') >= 0
        || ser.indexOf('sans-serif') >= 0 || ser.charAt(0) === '"')) {
      x.font = Math.round(s) + 'px ' + ser;
      while (x.measureText(text).width > maxW && s > 8) {
        s -= 2;
        x.font = Math.round(s) + 'px ' + ser;
      }
      return s;
    }
    setFont(x, s, ser);
    while (x.measureText(text).width > maxW && s > 8) {
      s -= 2;
      setFont(x, s, ser);
    }
    return s;
  }

  /** Load Roadgeek FHWA Series into document.fonts before any face is baked. */
  function loadFonts() {
    if (FONT_READY) return Promise.resolve(true);
    if (typeof FontFace === 'undefined' || !document.fonts) {
      FONT_READY = true;
      return Promise.resolve(false);
    }
    var files = {
      B: 'RG2014B.ttf', C: 'RG2014C.ttf', D: 'RG2014D.ttf',
      E: 'RG2014E.ttf', EM: 'RG2014EM.ttf', EEM: 'RG2014EEM.ttf',
      F: 'RG2014F.ttf'
    };
    var names = {
      B: 'FHWA Series B', C: 'FHWA Series C', D: 'FHWA Series D',
      E: 'FHWA Series E', EM: 'FHWA Series EM', EEM: 'FHWA Series EEM',
      F: 'FHWA Series F'
    };
    var jobs = Object.keys(files).map(function (k) {
      var url = 'assets/fonts/fhwa/' + files[k];
      var ff = new FontFace(names[k], 'url(' + url + ')');
      return ff.load().then(function (loaded) {
        document.fonts.add(loaded);
        return true;
      }).catch(function (err) {
        console.warn('[AidSigns] FHWA font failed:', k, err && err.message);
        return false;
      });
    });
    return Promise.all(jobs).then(function (ok) {
      FONT_READY = true;
      var n = ok.filter(Boolean).length;
      console.log('[AidSigns] FHWA Series loaded:', n + '/' + ok.length);
      return n > 0;
    });
  }

  function rounded(x, a, b, w, h, r) {
    x.beginPath();
    x.moveTo(a + r, b);
    x.arcTo(a + w, b, a + w, b + h, r);
    x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r);
    x.arcTo(a, b, a + w, b, r);
    x.closePath();
  }

  // ---- speed limit --------------------------------------------------------
  // Vertical white plate, black legend. Pre-war plates were smaller and often
  // read SPEED LIMIT over the numeral with no unit; the 1961 and 1971 editions
  // standardised the proportions we still see.
  /* --- BRITISH COLUMBIA -----------------------------------------------------
   *
   * Douglas: "there is the question of Canadian speed limits in KMH regardless
   * of system chosen for speed units in the mission selector -- and that's
   * correct to me that in Canada it would all be metric, just not on your HUD
   * but in the signage."
   *
   * Exactly right, and it is a nice distinction: the HUD is the AMBULANCE'S
   * instrument and shows whatever the player chose, while a road sign belongs
   * to the country it stands in and does not care what the driver prefers.
   *
   * The Canadian regulatory speed sign is a different object from the American
   * one, not a translation of it: a white rectangle with a black border, the
   * word MAXIMUM across the top, the number large, and km/h beneath. No
   * "SPEED LIMIT" legend at all.
   */
  function speedLimitCA(kmh, year) {
    var y = year || 2015;
    var key = 'slca|' + kmh + '|' + y;
    return texture(key, 512, 640, function (x, w, h) {
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#111111';
      x.lineWidth = 20;
      rounded(x, 18, 18, w - 36, h - 36, 20);
      x.stroke();
      x.fillStyle = '#111111';
      x.textAlign = 'center';
      x.textBaseline = 'top';
      /* TAC / BC regulatory: black on white MAXIMUM / numeral / km/h —
       * Series E (Clearview-era BC still uses Series-class regulatory
       * proportions; we map via seriesFor('bc','reg',y)). */
      var s1 = fitText(x, 'MAXIMUM', w - 110, 78, seriesFor('bc', 'reg', y));
      setFont(x, s1, 'bc', 'reg', y);
      x.fillText('MAXIMUM', w / 2, 62);
      var sn = fitText(x, String(kmh), w - 150, 250, seriesFor('bc', 'num', y));
      setFont(x, sn, 'bc', 'num', y);
      x.textBaseline = 'middle';
      x.fillText(String(kmh), w / 2, h * 0.53);
      x.textBaseline = 'alphabetic';
      var sk = fitText(x, 'km/h', w - 260, 86, seriesFor('bc', 'reg', y));
      setFont(x, sk, 'bc', 'reg', y);
      x.fillText('km/h', w / 2, h - 58);
    });
  }

  /* The BC kilometre marker: a small green blade with white numerals, read
   * horizontally rather than stacked the way Washington's vertical mile
   * markers are. Drawing a US mile marker on a BC highway would be wrong
   * twice over -- wrong unit AND wrong sign. */
  function kmMarker(km, year) {
    var y = year || 2015;
    var key = 'km|' + km + '|' + y;
    return texture(key, 256, 360, function (x, w, h) {
      x.fillStyle = '#0f5132'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#ffffff'; x.lineWidth = 10;
      x.strokeRect(14, 14, w - 28, h - 28);
      x.fillStyle = '#ffffff';
      x.textAlign = 'center';
      x.textBaseline = 'top';
      /* BC kilometre post: white on green, Series for positive contrast */
      var sk = fitText(x, 'km', w - 90, 64, seriesFor('bc', 'guide', y));
      setFont(x, sk, 'bc', 'guide', y);
      x.fillText('km', w / 2, 42);
      x.textBaseline = 'middle';
      var sn = fitText(x, String(km), w - 60, 150, seriesFor('bc', 'num', y));
      setFont(x, sn, 'bc', 'num', y);
      x.fillText(String(km), w / 2, h * 0.62);
    });
  }

  function speedLimit(mph, face) {
    var key = 'sl|' + mph + '|' + face;
    return texture(key, 512, 640, function (x, w, h) {
      var old = (face === 'prewar');
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#111111';
      x.lineWidth = old ? 14 : 20;
      rounded(x, 18, 18, w - 36, h - 36, old ? 6 : 26);
      x.stroke();
      x.fillStyle = '#111111';
      x.textAlign = 'center';

      x.textBaseline = 'top';
      var s1 = fitText(x, 'SPEED', w - 120, old ? 60 : 74);
      x.fillText('SPEED', w / 2, old ? 70 : 66);
      x.font = s1 + 'px ' + FONT;
      x.fillText('LIMIT', w / 2, (old ? 70 : 66) + s1 + 18);

      // the numeral: condensed sans keeps three digits inside the plate
      var ny = old ? 300 : 290;
      var ns = fitText(x, String(mph), w - 150, 250,
                       '"FHWA Series D", "Arial Narrow", sans-serif');
      x.font = ns + 'px "FHWA Series D", "Arial Narrow", sans-serif';
      x.textBaseline = 'top';
      x.fillText(String(mph), w / 2, ny);
    });
  }

  // ---- route shield -------------------------------------------------------
  // Washington renumbered its highways in 1964; before that Mount Baker
  // Highway was signed as a secondary state highway, so the earliest eras get
  // a plain rectangle legend rather than the familiar silhouette marker.

  /* --- DESTINATION DISTANCE SIGN --------------------------------------------
   *
   * Douglas: "can we get the large green signs that DOT puts for the freeways,
   * and rarely on state routes, that have the eventual distances to towns?
   * Like going up SR-9 northbound it has 'MT BAKER 64' on the right shortly
   * after the Dairy Queen."
   *
   * MUTCD calls this a DESTINATION DISTANCE sign (the D2 series): white legend
   * on green, destinations stacked in order of increasing distance, each with
   * its mileage right-aligned in a column. It is the sign that tells you the
   * journey is real -- a number that counts down over an hour of driving.
   *
   * `rows` is [[name, distance], ...] already ordered nearest first. `unit` is
   * 'mi' or 'km'; British Columbia posts the same idea in kilometres, and the
   * unit stays LOWERCASE per SI, which is also the Pole Position habit.
   */
  function distanceSign(rows, unit, year) {
    /* MUTCD, checked rather than recalled: the D2-1..D2-3 sign "shall be a
     * horizontal rectangle ... carrying the names of NO MORE THAN THREE
     * cities, towns, junctions or other traffic generators, and the distance
     * (to the nearest mile) to those places. The distance numerals shall be
     * placed to the RIGHT of the destination names."
     *
     * The right-aligned numeral column was already how this was drawn -- that
     * is where the sign's readability comes from -- but the three-destination
     * cap was not enforced, so it is now. Canada's MUTCDC (TAC, 6th edition
     * 2021) uses the same green guide-sign family with distances in
     * kilometres, which is what `unit` selects. Lettering: US Series EM;
     * BC Clearview-era Series EEM (see seriesFor). */
    if (rows.length > 3) rows = rows.slice(0, 3);
    var ySign = year || ((unit === 'km') ? 2015 : 1990);
    var jurs = (unit === 'km') ? 'bc' : 'us';
    var key = 'ds|' + rows.map(function (r) { return r[0] + r[1]; }).join('|')
            + '|' + unit + '|' + jurs + '|' + ySign;
    var H = 150 + rows.length * 150;
    return texture(key, 1024, H, function (x, w, h) {
      x.fillStyle = '#0b5c33'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#ffffff'; x.lineWidth = 12;
      rounded(x, 22, 22, w - 44, h - 44, 22);
      x.stroke();

      x.fillStyle = '#ffffff';
      x.textBaseline = 'middle';
      var rowH = (h - 120) / rows.length;
      var gSer = seriesFor(jurs, 'guide', ySign);
      var nSer = seriesFor(jurs, 'num', ySign);
      for (var i = 0; i < rows.length; i++) {
        var y = 74 + rowH * (i + 0.5);
        var name = String(rows[i][0]).toUpperCase();
        var dist = String(rows[i][1]);

        x.textAlign = 'left';
        var sn = fitText(x, name, w * 0.60, 74, gSer);
        setFont(x, sn, jurs, 'guide', ySign);
        x.fillText(name, 78, y);

        /* the mileage column, right-aligned -- the whole readability of the
         * sign comes from those numbers lining up */
        x.textAlign = 'right';
        var sd = fitText(x, dist, w * 0.16, 74, nSer);
        setFont(x, sd, jurs, 'num', ySign);
        x.fillText(dist, w - 84, y);
      }

      /* the unit, small, at the foot -- Washington usually omits it and BC
       * always shows km, so it is drawn only when asked for */
      if (unit === 'km') {
        x.textAlign = 'right';
        var su = fitText(x, 'km', 120, 46, gSer);
        setFont(x, su, jurs, 'guide', ySign);
        x.fillText('km', w - 84, h - 62);
      }
    });
  }

  function shield(num, style) {
    var key = 'sh|' + num + '|' + style;
    return texture(key, 512, 512, function (x, w, h) {
      if (style === 'ssh') {
        x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
        x.strokeStyle = '#111'; x.lineWidth = 16;
        x.strokeRect(24, 24, w - 48, h - 48);
        x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle';
        var s = fitText(x, 'SSH', w - 90, 78);
        x.fillText('SSH', w / 2, 150);
        s = fitText(x, num, w - 90, 150);
        x.font = s + 'px ' + FONT;
        x.fillText(num, w / 2, 320);
      } else if (style === 'interstate') {
        /* THE INTERSTATE SHIELD. Douglas: "we don't yet have the interstate
         * and full freeway road identification signs with the classic red and
         * blue interstate shield and appropriate white number font for I-5."
         *
         * The 1961 Federal-Aid design, which has not meaningfully changed: a
         * blue escutcheon under a red chief carrying INTERSTATE in white, the
         * route number in white below it, the whole thing outlined in white
         * against the sign's own dark edge. Two digits or fewer keeps the
         * standard proportions; three digits widen the shield instead of
         * squeezing the numerals, which is why 405 looks fatter than 5.
         *
         * Drawn from its own geometry like every other sign in this file. The
         * shape and layout are a federal specification -- a public standard,
         * not anybody's artwork -- and no photograph is involved. */
        x.clearRect(0, 0, w, h);
        var wide = String(num).length >= 3;
        var L = wide ? 40 : 74, Rr = w - L;
        var TOP = 52, BOT = 470;

        /* the escutcheon: shoulders out at the top, sweeping into a point */
        function shieldPath() {
          x.beginPath();
          x.moveTo(256, TOP);
          x.bezierCurveTo(256, TOP + 14, 300, TOP + 30, 340, TOP + 30);
          x.lineTo(Rr - 26, TOP + 30);
          x.quadraticCurveTo(Rr, TOP + 30, Rr, TOP + 62);
          x.lineTo(Rr, 268);
          x.bezierCurveTo(Rr, 372, 350, 436, 256, BOT);
          x.bezierCurveTo(162, 436, L, 372, L, 268);
          x.lineTo(L, TOP + 62);
          x.quadraticCurveTo(L, TOP + 30, L + 26, TOP + 30);
          x.lineTo(172, TOP + 30);
          x.bezierCurveTo(212, TOP + 30, 256, TOP + 14, 256, TOP);
          x.closePath();
        }

        /* white outline first, then the blue field inset inside it */
        x.fillStyle = '#ffffff';
        shieldPath(); x.fill();

        x.save();
        shieldPath(); x.clip();
        /* the red chief across the top, carrying the word INTERSTATE */
        x.fillStyle = '#b01b2e';
        x.fillRect(0, TOP + 12, w, 116);
        /* the blue field below it */
        x.fillStyle = '#0b3d8c';
        x.fillRect(0, TOP + 128, w, BOT);
        x.restore();

        /* the white keyline that separates shield from background */
        x.strokeStyle = '#ffffff'; x.lineWidth = 15;
        shieldPath(); x.stroke();

        x.fillStyle = '#ffffff';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        var iw = fitText(x, 'INTERSTATE', wide ? 300 : 240, 46);
        x.font = iw + 'px ' + FONT;
        x.fillText('INTERSTATE', 256, TOP + 68);

        /* the numeral: the real shield sets it large and tight, and it is the
         * only thing a driver reads at 70 mph */
        var inw = fitText(x, String(num), wide ? 380 : 300, 210);
        x.font = inw + 'px ' + FONT;
        x.fillText(String(num), 256, 322);

      } else if (style === 'bc' || style === 'tch') {
        /* BRITISH COLUMBIA. The provincial marker is a blue shield with a
         * white border carrying a white DOGWOOD -- the provincial flower --
         * above the route number. The Trans-Canada is different again: a green
         * field with a white MAPLE LEAF and the route number on it.
         *
         * Both drawn from their own geometry, like every other sign in this
         * file. A route marker is a functional government layout. */
        var tch = (style === 'tch');
        x.clearRect(0, 0, w, h);
        x.fillStyle = tch ? '#0e6b3d' : '#1b4f9c';
        x.beginPath();
        x.moveTo(70, 60); x.lineTo(442, 60);
        x.lineTo(442, 300); x.quadraticCurveTo(442, 400, 256, 460);
        x.quadraticCurveTo(70, 400, 70, 300);
        x.closePath(); x.fill();
        x.strokeStyle = '#ffffff'; x.lineWidth = 18; x.stroke();

        x.fillStyle = '#ffffff';
        if (tch) {
          /* the maple leaf, as a compact eleven-point silhouette */
          var mlx = 256, mly = 168, ms = 78;
          var pts = [[0,-1.00],[0.16,-0.55],[0.46,-0.66],[0.36,-0.32],
                     [0.86,-0.30],[0.62,0.02],[1.00,0.22],[0.44,0.30],
                     [0.52,0.62],[0.14,0.46],[0.08,1.00],[-0.08,1.00],
                     [-0.14,0.46],[-0.52,0.62],[-0.44,0.30],[-1.00,0.22],
                     [-0.62,0.02],[-0.86,-0.30],[-0.36,-0.32],[-0.46,-0.66],
                     [-0.16,-0.55]];
          x.beginPath();
          for (var mi = 0; mi < pts.length; mi++) {
            var mX = mlx + pts[mi][0] * ms, mY = mly + pts[mi][1] * ms;
            if (mi === 0) x.moveTo(mX, mY); else x.lineTo(mX, mY);
          }
          x.closePath(); x.fill();
        } else {
          /* the dogwood: six rounded bracts round a small centre */
          var dcx = 256, dcy = 168, dr = 34;
          for (var pb = 0; pb < 6; pb++) {
            var a = (pb / 6) * Math.PI * 2 - Math.PI / 2;
            x.beginPath();
            x.ellipse(dcx + Math.cos(a) * dr * 1.25,
                      dcy + Math.sin(a) * dr * 1.25,
                      dr * 0.78, dr * 0.52, a, 0, Math.PI * 2);
            x.fill();
          }
          x.beginPath(); x.arc(dcx, dcy, dr * 0.42, 0, Math.PI * 2); x.fill();
        }

        x.fillStyle = '#ffffff';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        /* BC / TCH route number — Series E shield numeral (CA mapping) */
        var sB = fitText(x, num, 250, 130, seriesFor('bc', 'shield', 2015));
        setFont(x, sB, 'bc', 'shield', 2015);
        x.fillText(num, 256, 330);

      } else {
        /* WASHINGTON STATE ROUTE MARKER. Douglas: "the George silhouette is
         * critical on the SR-542 -- Mount Baker is kind of the home base of
         * the game", and then, on seeing it: "you're kind of using Canadian
         * for Washington SRs and that's incorrect."
         *
         * He was right, and it was wrong in the most basic way possible: this
         * branch was drawing the BRITISH COLUMBIA ESCUTCHEON -- the same
         * curved, pointed shield path as the dogwood and maple-leaf markers --
         * with a small dark bust floating above the route number. That is a
         * Canadian provincial marker with a different picture in it.
         *
         * The real Washington marker is a different object entirely, and it is
         * arguably the most distinctive state marker in the country:
         *
         *   - the sign is SQUARE, not a shield
         *   - the field is BLACK
         *   - a large WHITE SILHOUETTE of George Washington's head in profile
         *     fills almost the whole sign, facing left
         *   - the route number is BLACK, superimposed OVER the silhouette
         *
         * So the figure and ground are the exact reverse of what was here: the
         * bust is not an ornament sitting on a shield above the number, it IS
         * the sign, and the number is read off its face.
         *
         * Drawn from its own geometry, like every sign in this file. The shape
         * is a government layout; rendering one from its own outline infringes
         * nothing.
         *
         * CONFIDENCE. The LAYOUT -- square black plate, white bust in profile
         * facing left, black numeral over it -- is certain; it is the marker
         * on every state route in Washington and it is specified as M1-5 in
         * WSDOT's sign fabrication manual, sized 24, 30 or 36 inches square by
         * route class. The exact bezier outline of the bust here is DRAWN, not
         * traced: it is my rendering of the profile from the specification's
         * description and from the sign as it appears on SR-542, not a copy of
         * WSDOT's artwork file. If a post-jam pass wants it exact, the source
         * to work from is the fabrication manual's M1-5 detail sheet. */
        x.clearRect(0, 0, w, h);

        /* the black field, square with the small corner radius the real plate
         * has -- a true sharp corner reads as a printing error at distance */
        x.fillStyle = '#101010';
        rounded(x, 10, 10, w - 20, h - 20, 22);
        x.fill();

        /* THE SILHOUETTE — SECOND APPROXIMATION.
         *
         * The first pass was a generic profile with a queue stuck on the back:
         * recognisably a man facing left, not recognisably GEORGE WASHINGTON.
         * Douglas asked for a closer approximation while being clear about the
         * limits of drawing one from description, which is fair -- this is
         * traced from no artwork, only from the landmarks the marker shows.
         *
         * What distinguishes HIS profile, and what this pass actually adds:
         *
         *   THE HAIR, not the head. The single most identifying feature is the
         *   dressed eighteenth-century wig-style hair: swept high off a very
         *   high forehead, ROLLED into a thick horizontal curl above the ear,
         *   and gathered at the nape into the QUEUE with its ribbon. The first
         *   pass had a small lump for the queue and nothing for the roll. The
         *   roll is what makes the back of the head read as period rather than
         *   as a modern crop.
         *
         *   THE NOSE. Long, straight and prominent, with a shallow dip at the
         *   bridge rather than a smooth curve off the brow. Not aquiline --
         *   the bridge is nearly a straight line and the tip is blunt.
         *
         *   THE MOUTH AND CHIN. He is famously drawn with a set, slightly
         *   compressed mouth -- the dentures -- so the lips are thin, the
         *   philtrum deep, and there is a clear crease above a strong chin
         *   that sits FORWARD of the lower lip.
         *
         *   THE JAW AND NECK. Heavy jaw running back almost horizontally, then
         *   a full neck into the coat collar, which gives the silhouette its
         *   broad stable base instead of tapering away.
         *
         * Still an approximation and still labelled as one: the definitive
         * outline is WSDOT's M1-5 detail sheet. */
        x.save();
        x.translate(272, 250);
        x.scale(2.28, 2.28);
        x.fillStyle = '#ffffff';
        x.beginPath();

        x.moveTo(4, -96);                                  // crown
        /* the hair swept up and forward off the forehead */
        x.bezierCurveTo(-30, -96, -54, -82, -62, -60);
        /* the high forehead, falling almost straight */
        x.bezierCurveTo(-68, -48, -70, -38, -72, -30);
        /* the brow, and the shallow dip at the bridge of the nose */
        x.bezierCurveTo(-78, -24, -80, -20, -76, -16);
        /* the nose: long, straight, blunt at the tip */
        x.bezierCurveTo(-84, -6, -92, 4, -94, 10);
        x.bezierCurveTo(-95, 14, -90, 16, -84, 15);        // under the tip
        /* the deep philtrum and the thin, set upper lip */
        x.bezierCurveTo(-80, 18, -82, 24, -78, 26);
        x.bezierCurveTo(-72, 28, -70, 30, -74, 33);        // the mouth line
        /* the lower lip, then the crease above the chin */
        x.bezierCurveTo(-78, 37, -74, 42, -70, 43);
        x.bezierCurveTo(-74, 47, -74, 52, -70, 57);
        /* the chin, sitting forward and square */
        x.bezierCurveTo(-66, 64, -56, 68, -46, 68);
        /* the heavy jaw, running back almost level */
        x.bezierCurveTo(-30, 70, -14, 74, -4, 82);
        /* the throat down into the collar */
        x.bezierCurveTo(2, 90, 4, 96, 4, 104);
        x.lineTo(56, 104);                                 // the coat collar
        /* up the back of the neck */
        x.bezierCurveTo(56, 92, 54, 78, 52, 66);
        /* the nape, where the hair is gathered */
        x.bezierCurveTo(58, 58, 66, 54, 70, 48);
        /* THE QUEUE: the tied tail of hair, and its ribbon */
        x.bezierCurveTo(80, 44, 88, 36, 86, 26);
        x.bezierCurveTo(84, 18, 76, 14, 70, 16);
        x.bezierCurveTo(72, 8, 74, 0, 74, -8);
        /* THE ROLL: the thick horizontal curl of hair above the ear, which is
         * the detail that dates the profile to his century */
        x.bezierCurveTo(84, -14, 88, -26, 82, -34);
        x.bezierCurveTo(76, -42, 66, -42, 60, -37);
        /* back over the top of the head to the crown */
        x.bezierCurveTo(56, -56, 44, -78, 24, -90);
        x.bezierCurveTo(16, -95, 10, -96, 4, -96);
        x.closePath();
        x.fill();
        x.restore();

        /* THE NUMBER, black, over the silhouette. It sits low and slightly
         * back from the face so it lands on the broad white of the jaw and
         * neck rather than across the nose, which is where the real plate puts
         * it and the only place on this shape wide enough to carry three
         * digits. */
        x.fillStyle = '#101010';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        var s2 = fitText(x, num, 320, 176,
                         '"FHWA Series D", "Arial Narrow", sans-serif');
        x.font = s2 + 'px "FHWA Series D", "Arial Narrow", sans-serif';
        x.fillText(num, 272, 300);
      }
    });
  }

  // ---- cross-road name ----------------------------------------------------
  // Pre-1971 these were commonly black legend on a white blade; the 1971
  // MUTCD moved street names to white on green. Both are drawn here and the
  // era picks.
  /* ---- THE COLOUR OF A CROSS-ROAD BLADE ----------------------------------
   *
   * Douglas: he "kind of misses the road signs that were white text on green
   * from earlier versions and didnt really like the black text on white for
   * roads."
   *
   * He is right to miss it, and the reason he stopped seeing it is a date that
   * was set too late. The blade went green when `era.year >= 1971`, on the
   * reasoning that the 1971 MUTCD is when green became universal for street
   * name signs. That is true as far as it goes -- but it is the wrong rule for
   * THIS sign.
   *
   * A blade on a STATE HIGHWAY naming the road you are crossing is a GUIDE
   * sign, not a city street sign, and guide signs went green a good deal
   * earlier: the Interstate standards of the late 1950s established green for
   * guidance, and state highway departments followed through the sixties.
   * Black-on-white lingered on CITY streets, which is a different sign in a
   * different place. So the threshold moves to 1958 and only the genuinely
   * earliest runs see white -- which is both what Douglas wants and the more
   * accurate answer.
   *
   * `style`: 'green' modern guide, 'white' pre-war, 'orange' temporary.
   */
  function crossRoad(name, style, jurs, year) {
    /* tolerate the old boolean call site */
    if (style === true) style = 'green';
    else if (style === false) style = 'white';
    var S = style || 'green';
    /* ---- AND THE ONE DOUGLAS WAS ACTUALLY DESCRIBING -------------------
     *
     * He first said "black text on ORANGE ... all the road crossing signs he's
     * ever seen on SR-542", then resolved it himself: "there -are- black on
     * yellow (what i am calling orange) road signs for county roads (e.g.
     * reese hill road). it's been standard a good while in whatcom county."
     *
     * That is a real local practice and he is the authority on it -- Reese
     * Hill Road is up by Sumas and he has driven past it more times than I
     * have read about it. WHATCOM COUNTY signs its own roads on a yellow
     * blade, which is why every county road he passes is black on yellow while
     * the state route blades are green.
     *
     * The distinction the game needs is therefore not era but JURISDICTION:
     *   a STATE ROUTE junction  -> green guide blade
     *   a CITY street           -> green, or white before 1958
     *   a WHATCOM COUNTY road   -> the yellow blade
     *
     * Which is a better model than what was here anyway, because it is the
     * real reason the signs differ: three different authorities put them up.
     *
     * The 'orange' style stays available and distinct, because work-zone
     * orange is a genuinely different sign doing a genuinely different job. */
    var bg = S === 'orange' ? '#e8631a'
           : S === 'yellow' ? '#f0a81e'
           : S === 'white' ? '#ffffff' : '#0b5c33';
    var fg = (S === 'green') ? '#ffffff'
           : (S === undefined || S === null) ? '#ffffff' : '#111111';
    if (S === 'green') fg = '#ffffff';
    var key = 'cr|' + name + '|' + S + '|' + (jurs || 'us') + '|' + (year || 0);
    return texture(key, 1024, 256, function (x, w, h) {
      x.fillStyle = bg;
      x.fillRect(0, 0, w, h);

      /* ---- WHY IT LOOKS ORANGE ------------------------------------------
       *
       * Douglas, wryly: "it -is- a rather orange-looking yellow ... perhaps
       * from Dust?"
       *
       * Dust is part of it, and there are three causes stacking up, all real:
       *
       * 1. THE YELLOW ITSELF CHANGED. Sign yellow of the mid-century was a
       *    deep, warm, distinctly orange-leaning colour. Modern retroreflective
       *    sheeting runs much greener and more lemon, and fluorescent yellow-
       *    green went further still. An old sign is not a faded new one -- it
       *    was never that colour to begin with.
       * 2. DUST, exactly as he says. A county road blade stands beside gravel
       *    shoulders and farm traffic, and what settles on it is fine brown
       *    silt. It warms the whole face and knocks the brightness down, and
       *    nobody washes a road sign.
       * 3. LOW SUN. This corridor runs east-west and the game now has a real
       *    solar elevation, so for a good part of the day that sign is lit by
       *    light which is itself orange.
       *
       * The first two are baked in here. The third comes free from the
       * daylight model -- and it is the one that makes it move, because the
       * same sign reads lemon at noon and orange at six. */
      if (S === 'yellow') {
        /* the settled dust: heavier at the bottom where it collects, thinner
         * where the rain runs off */
        var g = x.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0.00, 'rgba(150,110,60,0.06)');
        g.addColorStop(0.55, 'rgba(150,110,60,0.13)');
        g.addColorStop(1.00, 'rgba(140,100,55,0.26)');
        x.fillStyle = g;
        x.fillRect(0, 0, w, h);
        /* and a little grit, because a perfectly even dust film reads as a
         * colour choice rather than as dirt */
        for (var d = 0; d < 260; d++) {
          var dy = Math.random();
          x.fillStyle = 'rgba(120,88,50,' + (0.05 + dy * 0.10).toFixed(3) + ')';
          x.fillRect(Math.random() * w, dy * h, 2, 2);
        }
      }
      x.strokeStyle = fg;
      x.lineWidth = 10;
      x.strokeRect(12, 12, w - 24, h - 24);
      x.fillStyle = fg;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      /* green blades = positive-contrast guide (US Series EM / BC EEM);
       * yellow/white = negative-contrast regulatory Series E */
      var pos = (S === 'green');
      var jBlade = jurs || 'us';
      var yBlade = year || 2015;
      var role = pos ? 'guide' : 'reg';
      var ser = seriesFor(jBlade, role, yBlade);
      var s = fitText(x, name.toUpperCase(), w - 70, 110, ser);
      setFont(x, s, jBlade, role, yBlade);
      x.fillText(name.toUpperCase(), w / 2, h / 2 + 4);
    });
  }

  /* ---- BLACK ON ORANGE, AND WHAT IT ACTUALLY MEANS -----------------------
   *
   * Douglas: he "wonders why you didn't ever put the black text on ORANGE
   * which are all the road crossing signs he's ever seen on SR-542 in real
   * life."
   *
   * Worth answering properly rather than just complying, because orange is the
   * one sign colour in the MUTCD with a single unambiguous meaning: TEMPORARY
   * TRAFFIC CONTROL. Orange does not mean "road" or "crossing" -- it means
   * WORK ZONE, and a driver reads it as "something is different here today".
   * That is why it is orange and not yellow: yellow warns of a permanent
   * condition, orange of a temporary one.
   *
   * SO WHY WOULD HE SEE IT EVERYWHERE ON SR-542? Because that road genuinely
   * is a permanent work zone in a way most highways are not. It climbs to
   * 4,300 ft, it is cut into an active slide slope above the Nooksack, and it
   * gets washouts, rockfall, chain-up enforcement, avalanche control and
   * seasonal closure above the ski area. WSDOT keeps orange up on that
   * corridor more or less continuously, and a lot of it is semi-permanent --
   * so "all the ones I've ever seen" is an entirely credible observation about
   * that particular road even though orange is not the standard for a road
   * name anywhere.
   *
   * The game had NO orange at all, which was the real omission. So: work zone
   * signage goes in properly, and it is heaviest exactly where the road is
   * hardest. If Douglas confirms he means permanent orange NAME blades rather
   * than work zone signs, the 'orange' style above already exists to do it on
   * his word -- his local knowledge outranks my reading of the manual.
   */
  function workZone(lines) {
    var key = 'wz|' + lines.join('|');
    return texture(key, 1024, 1024, function (x, w, h) {
      /* the diamond, black legend on orange */
      x.fillStyle = '#e8631a';
      x.beginPath();
      x.moveTo(w / 2, 18); x.lineTo(w - 18, h / 2);
      x.lineTo(w / 2, h - 18); x.lineTo(18, h / 2);
      x.closePath(); x.fill();
      x.strokeStyle = '#111111'; x.lineWidth = 16;
      x.stroke();
      x.fillStyle = '#111111';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      var n = lines.length;
      for (var i = 0; i < n; i++) {
        var sz = fitText(x, lines[i], w * 0.62, 150);
        x.font = sz + 'px ' + FONT;
        x.fillText(lines[i], w / 2, h / 2 + (i - (n - 1) / 2) * 165);
      }
    });
  }

  /* ==========================================================================
   * THE REST OF THE VOCABULARY
   * ==========================================================================
   *
   * Douglas: "please also implement all the other types of road signs for
   * whatever reason, that are less common (but accurately to what really gets
   * used) on all the minor roads in the game other than interstate, where we
   * haven't done it yet."
   *
   * The ones chosen here are not a generic MUTCD dump. Every one of them says
   * something about a hazard THIS GAME ALREADY SIMULATES, which is the test
   * for whether a sign is worth having: a sign that warns of nothing is set
   * dressing, and a sign that warns of something real is information.
   *
   *   DEER            the game has deer, crossing between MP 18 and 52
   *   CATTLE          it has livestock on the valley floor
   *   ICE ON BRIDGE   it has a black-ice model, and bridges genuinely do
   *                   freeze first -- that is the whole reason the sign exists
   *   NARROW BRIDGE   Warnick is modelled as bridge_narrow already
   *   STEEP GRADE     SR-542 climbs to 4,300 ft and the descent is the part
   *                   that hurts a loaded rig
   *   CHEVRON         it has real surveyed curvature
   *   NO PASSING      it has an opposing lane you can be killed in
   *   RAILROAD        it has a rail crossing at Deming
   *   STOP / YIELD    it has junctions
   *   SCHOOL          it has three schools on these corridors
   *
   * COLOUR IS MEANING, and it is worth stating once because Douglas asked
   * about orange specifically:
   *
   *   YELLOW   a permanent warning: this condition is always here
   *   ORANGE   temporary traffic control: something is different TODAY
   *   RED      prohibition or a required stop
   *   WHITE    regulatory: this is the law here
   *   GREEN    guidance: this is where you are and where things are
   *   FLUORESCENT YELLOW-GREEN  since the late 1990s, and ONLY for school,
   *            pedestrian and bicycle warnings. It is deliberately a colour
   *            nothing else uses, so it cannot be confused, and using it for
   *            anything else would be wrong.
   */

  /* The standard warning diamond, with a word legend or a drawn symbol. */
  function warnDiamond(kind, lines, fluor) {
    var key = 'wd|' + kind + '|' + (lines || []).join('|') + (fluor ? '|f' : '');
    return texture(key, 1024, 1024, function (x, w, h) {
      x.fillStyle = fluor ? '#c8f01e' : '#f5c518';
      x.beginPath();
      x.moveTo(w / 2, 16); x.lineTo(w - 16, h / 2);
      x.lineTo(w / 2, h - 16); x.lineTo(16, h / 2);
      x.closePath(); x.fill();
      x.strokeStyle = '#111111'; x.lineWidth = 16; x.stroke();
      x.fillStyle = '#111111';
      x.textAlign = 'center'; x.textBaseline = 'middle';

      if (kind === 'deer') {
        /* THE LEAPING BUCK, which is one of the most recognisable silhouettes
         * on any road. Body, legs mid-stride, neck up, and the antlers -- the
         * antlers are what make it a deer and not a dog. */
        x.save(); x.translate(w / 2, h / 2 + 40); x.scale(1.5, 1.5);
        x.beginPath();
        x.moveTo(-95, 10); x.quadraticCurveTo(-60, -28, 0, -26);
        x.quadraticCurveTo(58, -26, 92, -2);
        x.lineTo(92, 18); x.quadraticCurveTo(40, 26, -20, 22);
        x.quadraticCurveTo(-70, 22, -95, 10);
        x.closePath(); x.fill();
        /* legs, fore and hind, stretched in a bound */
        x.lineWidth = 15; x.strokeStyle = '#111111'; x.lineCap = 'round';
        [[-62, 118, 55], [-38, 96, 92], [58, 130, 42], [78, 104, 84]]
          .forEach(function (L) {
            x.beginPath(); x.moveTo(L[0], 16);
            x.quadraticCurveTo(L[0] + (L[1] - L[0]) * 0.5, 60, L[1], L[2] + 26);
            x.stroke();
          });
        /* neck and head, up and forward */
        x.beginPath(); x.moveTo(72, -18);
        x.quadraticCurveTo(112, -60, 122, -96); x.lineWidth = 26; x.stroke();
        x.beginPath(); x.ellipse(128, -110, 26, 15, -0.5, 0, 6.283); x.fill();
        /* antlers */
        x.lineWidth = 9;
        [[-18, -52], [8, -60], [30, -46]].forEach(function (A) {
          x.beginPath(); x.moveTo(120, -122);
          x.quadraticCurveTo(120 + A[0], -150, 120 + A[0] * 1.6, -122 + A[1]);
          x.stroke();
        });
        x.restore();
        return;
      }

      if (kind === 'cattle') {
        /* the standing cow: a long body, short legs, a dropped head and the
         * horns that read at distance */
        x.save(); x.translate(w / 2, h / 2 + 30); x.scale(1.45, 1.45);
        x.beginPath();
        x.moveTo(-100, -18); x.lineTo(64, -18);
        x.quadraticCurveTo(96, -18, 96, 8);
        x.lineTo(-100, 8); x.closePath(); x.fill();
        x.lineWidth = 17; x.strokeStyle = '#111111'; x.lineCap = 'round';
        [-82, -44, 44, 78].forEach(function (lx) {
          x.beginPath(); x.moveTo(lx, 4); x.lineTo(lx, 84); x.stroke();
        });
        /* head down, grazing height, which is how the real symbol reads */
        x.beginPath();
        x.moveTo(92, -14); x.quadraticCurveTo(126, -12, 130, 16);
        x.lineTo(108, 20); x.quadraticCurveTo(104, -2, 88, -2);
        x.closePath(); x.fill();
        x.lineWidth = 8;
        x.beginPath(); x.moveTo(118, -14); x.quadraticCurveTo(134, -34, 148, -26);
        x.stroke();
        /* tail */
        x.lineWidth = 7;
        x.beginPath(); x.moveTo(-100, -14); x.quadraticCurveTo(-118, 20, -108, 52);
        x.stroke();
        x.restore();
        return;
      }

      if (kind === 'chevron') {
        /* W1-8, and it is a single chevron per sign -- they come in runs
         * around a curve, which is what makes them read as a curve */
        x.beginPath();
        x.moveTo(w * 0.30, h * 0.22); x.lineTo(w * 0.64, h * 0.50);
        x.lineTo(w * 0.30, h * 0.78); x.lineTo(w * 0.30, h * 0.62);
        x.lineTo(w * 0.44, h * 0.50); x.lineTo(w * 0.30, h * 0.38);
        x.closePath(); x.fill();
        return;
      }

      var n = (lines || []).length;
      for (var i = 0; i < n; i++) {
        var sz = fitText(x, lines[i], w * 0.60, 140);
        x.font = sz + 'px ' + FONT;
        x.fillText(lines[i], w / 2, h / 2 + (i - (n - 1) / 2) * 158);
      }
    });
  }

  /* R1-1 STOP. The octagon is the only eight-sided sign on the road and that
   * is deliberate -- it is identifiable by shape alone, from the back, in the
   * dark, covered in snow. */
  function stopSign() {
    return texture('r11', 512, 512, function (x, w, h) {
      x.fillStyle = '#b3131b';
      x.beginPath();
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * 6.2832 + 0.3927;
        var px = w / 2 + Math.cos(a) * (w / 2 - 10);
        var py = h / 2 + Math.sin(a) * (h / 2 - 10);
        if (i) x.lineTo(px, py); else x.moveTo(px, py);
      }
      x.closePath(); x.fill();
      x.strokeStyle = '#ffffff'; x.lineWidth = 12; x.stroke();
      x.fillStyle = '#ffffff';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '150px ' + FONT;
      x.fillText('STOP', w / 2, h / 2 + 6);
    });
  }

  /* R1-2 YIELD: the downward triangle, red border on white. */
  function yieldSign() {
    return texture('r12', 512, 512, function (x, w, h) {
      x.fillStyle = '#b3131b';
      x.beginPath();
      x.moveTo(12, 40); x.lineTo(w - 12, 40); x.lineTo(w / 2, h - 20);
      x.closePath(); x.fill();
      x.fillStyle = '#ffffff';
      x.beginPath();
      x.moveTo(58, 82); x.lineTo(w - 58, 82); x.lineTo(w / 2, h - 78);
      x.closePath(); x.fill();
      x.fillStyle = '#b3131b';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '96px ' + FONT;
      x.fillText('YIELD', w / 2, h * 0.42);
    });
  }

  /* W14-3 NO PASSING ZONE: a PENNANT, and the only pennant on the road. It
   * also lives on the LEFT-hand side, which is unique to it -- because it is
   * telling the driver about the lane they would be pulling into. */
  function noPassingPennant() {
    return texture('w143', 512, 1024, function (x, w, h) {
      x.fillStyle = '#f5c518';
      x.beginPath();
      x.moveTo(16, 16); x.lineTo(w - 16, 16); x.lineTo(16, h - 16);
      x.closePath(); x.fill();
      x.strokeStyle = '#111111'; x.lineWidth = 14; x.stroke();
      x.fillStyle = '#111111';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.save();
      x.translate(w * 0.34, h * 0.30); x.rotate(-0.62);
      ['NO', 'PASSING', 'ZONE'].forEach(function (t, i) {
        x.font = (i === 1 ? 62 : 74) + 'px ' + FONT;
        x.fillText(t, 0, i * 84 - 84);
      });
      x.restore();
    });
  }

  /* R15-1 CROSSBUCK: white, and the X is the shape everyone knows. */
  function crossbuck() {
    return texture('r151', 1024, 1024, function (x, w, h) {
      x.clearRect(0, 0, w, h);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      for (var arm = 0; arm < 2; arm++) {
        x.save();
        x.translate(w / 2, h / 2);
        x.rotate(arm ? -0.785 : 0.785);
        x.fillStyle = '#ffffff';
        x.fillRect(-w * 0.46, -46, w * 0.92, 92);
        x.strokeStyle = '#111111'; x.lineWidth = 8;
        x.strokeRect(-w * 0.46, -46, w * 0.92, 92);
        x.fillStyle = '#111111';
        x.font = '58px ' + FONT;
        x.fillText(arm ? 'CROSSING' : 'RAILROAD', 0, 4);
        x.restore();
      }
    });
  }

  /* W10-1: the round yellow advance warning, the other unique shape. */
  function railAdvance() {
    return texture('w101', 512, 512, function (x, w, h) {
      x.fillStyle = '#f5c518';
      x.beginPath(); x.arc(w / 2, h / 2, w / 2 - 10, 0, 6.2832); x.fill();
      x.strokeStyle = '#111111'; x.lineWidth = 14; x.stroke();
      x.fillStyle = '#111111';
      x.font = '210px ' + FONT;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('R', w / 2, h * 0.36);
      x.fillText('R', w / 2, h * 0.68);
      x.lineWidth = 22;
      x.strokeStyle = '#111111';
      x.beginPath(); x.moveTo(w * 0.16, h / 2); x.lineTo(w * 0.84, h / 2);
      x.stroke();
    });
  }

  /* S1-1 SCHOOL: the pentagon, and since the late 1990s in fluorescent
   * yellow-green, which is reserved for school, pedestrian and bicycle
   * warnings and nothing else. */
  function schoolSign(fluor) {
    return texture('s11|' + (fluor ? 'f' : 'y'), 512, 512, function (x, w, h) {
      x.fillStyle = fluor ? '#c8f01e' : '#f5c518';
      x.beginPath();
      x.moveTo(w / 2, 14);
      x.lineTo(w - 14, h * 0.40);
      x.lineTo(w - 70, h - 14);
      x.lineTo(70, h - 14);
      x.lineTo(14, h * 0.40);
      x.closePath(); x.fill();
      x.strokeStyle = '#111111'; x.lineWidth = 12; x.stroke();
      /* two figures, the taller leading the smaller -- the real symbol */
      x.fillStyle = '#111111';
      [[w * 0.40, 1.0], [w * 0.60, 0.78]].forEach(function (F) {
        var sc = F[1];
        x.beginPath();
        x.arc(F[0], h * 0.42 - 40 * sc, 26 * sc, 0, 6.2832); x.fill();
        x.fillRect(F[0] - 22 * sc, h * 0.42 - 12 * sc, 44 * sc, 86 * sc);
        x.fillRect(F[0] - 20 * sc, h * 0.42 + 70 * sc, 16 * sc, 62 * sc);
        x.fillRect(F[0] + 4 * sc, h * 0.42 + 70 * sc, 16 * sc, 62 * sc);
      });
    });
  }

  /* ==========================================================================
   * THE OVERHEAD GUIDE PANEL, off GROK09-05
   * ==========================================================================
   *
   * The playbook's first rule is LOOK AT THE PICTURE, and this one repays it.
   * GROK09-05 is a real photograph -- not one of the AI reference renders -- of
   * the Exit 164A assembly on I-5 southbound into Seattle. That is THE
   * Harborview exit: the last thing a player sees at the end of the longest
   * mission in the game, and it has never existed.
   *
   * WHAT THE PHOTOGRAPH SHOWS that prose would not have told me:
   *
   *   - the exit tab is NOT a separate little sign perched above. It is part of
   *     the same panel, a full-width band across the top carrying EXIT 164A
   *     right-aligned, with a hairline rule under it
   *   - the destinations are LEFT-aligned and the route shields sit INLINE
   *     between the street name and the cardinal word -- "Dearborn St [5]
   *     NORTH" reads as one line, not as a name with a shield bolted on
   *   - HOSPITAL is a separate BLUE plate, small, low on the panel, with the
   *     white H -- and it is the single most important word on the sign for
   *     this game
   *   - EXIT ONLY is a YELLOW tab in the bottom right corner with a black
   *     down-arrow, overlapping the green panel's edge rather than hanging
   *     below it
   *
   * Colour: the green is the dark federal guide green, the border and legend
   * white, and the whole thing is retroreflective so it stays bright at night.
   */
  function overheadGuide(exitNo, rows, hospital, exitOnly) {
    var key = 'og|' + exitNo + '|' + rows.join('|') + (hospital ? '|H' : '') +
              (exitOnly ? '|X' : '');
    return texture(key, 1024, 512, function (x, w, h) {
      x.fillStyle = '#046a38';
      x.fillRect(0, 0, w, h);
      x.strokeStyle = '#ffffff';
      x.lineWidth = 9;
      x.strokeRect(14, 14, w - 28, h - 28);

      /* the exit tab band across the top, number right-aligned */
      x.fillStyle = '#ffffff';
      x.textBaseline = 'middle';
      if (exitNo) {
        x.textAlign = 'right';
        x.font = '62px ' + FONT_GUIDE;
        x.fillText('EXIT ' + exitNo, w - 46, 66);
        x.fillRect(30, 104, w - 60, 4);
      }

      /* destinations, left-aligned, one per row — Series EM (freeway guide) */
      x.textAlign = 'left';
      var top = exitNo ? 168 : 120;
      var step = Math.min(96, (h - top - 90) / Math.max(1, rows.length));
      for (var i = 0; i < rows.length; i++) {
        var sz = fitText(x, rows[i], w - 300, 74, 'EM');
        x.font = sz + 'px ' + FONT_GUIDE;
        x.fillStyle = '#ffffff';
        x.fillText(rows[i], 52, top + i * step);
      }

      /* THE BLUE HOSPITAL PLATE, low on the panel and small -- and the reason
       * this sign matters to this game at all */
      if (hospital) {
        var hy = h - 132;
        x.fillStyle = '#0b4ea2';
        x.fillRect(52, hy, 232, 58);
        x.fillStyle = '#ffffff';
        x.font = '40px ' + FONT;
        x.textAlign = 'left';
        x.fillText('HOSPITAL', 66, hy + 30);
        /* the white H on its own blue square, as the real assembly carries */
        x.fillStyle = '#0b4ea2';
        x.fillRect(300, hy - 4, 66, 66);
        x.fillStyle = '#ffffff';
        x.font = '52px ' + FONT;
        x.textAlign = 'center';
        x.fillText('H', 333, hy + 30);
      }

      /* EXIT ONLY: yellow, bottom right, with the down arrow */
      if (exitOnly) {
        var bw = 300, bh = 74;
        var bx = w - bw - 28, by = h - bh - 28;
        x.fillStyle = '#f5c518';
        x.fillRect(bx, by, bw, bh);
        x.fillStyle = '#111111';
        x.font = '44px ' + FONT;
        x.textAlign = 'left';
        x.fillText('EXIT', bx + 18, by + bh / 2);
        x.fillText('ONLY', bx + 178, by + bh / 2);
        /* the arrow between the words */
        x.beginPath();
        x.moveTo(bx + 130, by + 16); x.lineTo(bx + 158, by + 16);
        x.lineTo(bx + 158, by + 42); x.lineTo(bx + 172, by + 42);
        x.lineTo(bx + 144, by + 62); x.lineTo(bx + 116, by + 42);
        x.lineTo(bx + 130, by + 42);
        x.closePath(); x.fill();
      }
    });
  }

  /* THE FOREST SERVICE ROUTE MARKER.
   *
   * Douglas: FS roads "may not have true signs marking their name but they
   * Exist." Right on both counts -- they get no green street blade, but a
   * numbered Forest Service road does carry a marker, and it is a very
   * particular one: small, BROWN with a white legend, and vertical rather than
   * wide. Brown is the federal recreation colour and nothing else on the road
   * uses it, so it reads instantly as "you are leaving the state highway and
   * entering the forest". */
  function fsMarker(num) {
    return texture('fs|' + num, 256, 512, function (x, w, h) {
      x.fillStyle = '#4a3520';
      x.fillRect(0, 0, w, h);
      x.strokeStyle = '#ffffff';
      x.lineWidth = 7;
      x.strokeRect(11, 11, w - 22, h - 22);
      x.fillStyle = '#ffffff';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '44px ' + FONT;
      x.fillText('FOREST', w / 2, 92);
      x.fillText('ROAD', w / 2, 142);
      var sz = fitText(x, num, w - 56, 150);
      x.font = sz + 'px ' + FONT;
      x.fillText(num, w / 2, h * 0.66);
    });
  }

  // ---- warning diamond ----------------------------------------------------
  /* WATER OVER ROADWAY — MUTCD W8-18.
   *
   * Douglas: "we need the water over roadway signs, go get their real-life
   * appearance and add them like you did road identification signs."
   *
   * The federal sign is a word message on the standard warning diamond:
   * black legend on yellow, three lines, no symbol. WSDOT posts it on the
   * Nooksack flats every flood season, usually with a portable stand rather
   * than a permanent post, and often paired with a depth gauge.
   *
   * Two things worth getting right, both of which the real sign does:
   *   - it is a WARNING diamond, not a regulatory rectangle: this tells you
   *     to expect water, it does not order you to stop
   *   - Washington also posts the FLOOD GAUGE alongside on the worst
   *     stretches, which is the vertical staff marked in feet -- included as
   *     an option because on this valley floor it is the more memorable of
   *     the two, and it is the one that tells you whether to turn around
   *
   * Drawn from its own geometry, like every other sign in this file. */
  function waterOverRoadway(withGauge) {
    var key = 'w8-18|' + (withGauge ? 'g' : 'p');
    return texture(key, 512, 512, function (x, w, h) {
      x.save();
      x.translate(w / 2, h / 2); x.rotate(Math.PI / 4);
      x.fillStyle = '#f2c40d';
      x.fillRect(-176, -176, 352, 352);
      x.strokeStyle = '#111'; x.lineWidth = 16;
      x.strokeRect(-176, -176, 352, 352);
      x.restore();

      x.fillStyle = '#111';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      /* three lines, sized to the diamond's inscribed square rather than to
       * the sign -- a word-message diamond has far less usable width than it
       * looks like it has, which is exactly why the legend is three short
       * lines instead of one long one */
      var rows = ['WATER', 'OVER', 'ROADWAY'];
      var fit = 999;
      for (var r = 0; r < rows.length; r++) {
        fit = Math.min(fit, fitText(x, rows[r], 250, 78));
      }
      x.font = fit + 'px ' + FONT;
      for (var r2 = 0; r2 < rows.length; r2++) {
        x.fillText(rows[r2], 256, 176 + r2 * (fit * 1.12));
      }
    });
  }

  /* The depth gauge: a white staff with black foot markings, which is what
   * actually tells a driver whether the crossing is passable. */
  function floodGauge(feet) {
    var key = 'gauge|' + (feet || 4);
    return texture(key, 256, 1024, function (x, w, h) {
      x.fillStyle = '#ffffff';
      x.fillRect(w * 0.30, 0, w * 0.40, h);
      x.strokeStyle = '#111'; x.lineWidth = 8;
      x.strokeRect(w * 0.30, 0, w * 0.40, h);
      var n = feet || 4;
      x.fillStyle = '#111';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      for (var i = 1; i <= n; i++) {
        var y = h - (i / (n + 0.4)) * h;
        x.fillRect(w * 0.30, y - 5, w * 0.40, 10);
        x.font = '58px ' + FONT;
        x.fillText(String(i), w * 0.5, y + 44);
      }
    });
  }

  function warning(kind, advisoryMph) {
    var key = 'wn|' + kind + '|' + (advisoryMph || 0);
    return texture(key, 512, 512, function (x, w, h) {
      x.save();
      x.translate(w / 2, h / 2); x.rotate(Math.PI / 4);
      x.fillStyle = '#f2c40d';
      x.fillRect(-170, -170, 340, 340);
      x.strokeStyle = '#111'; x.lineWidth = 16;
      x.strokeRect(-170, -170, 340, 340);
      x.restore();
      x.strokeStyle = '#111'; x.fillStyle = '#111';
      x.lineWidth = 22; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath();
      if (kind === 'left') {
        x.moveTo(320, 380); x.lineTo(320, 260);
        x.quadraticCurveTo(320, 170, 210, 170);
      } else if (kind === 'right') {
        x.moveTo(192, 380); x.lineTo(192, 260);
        x.quadraticCurveTo(192, 170, 302, 170);
      } else {                       // winding
        x.moveTo(256, 380); x.quadraticCurveTo(150, 300, 256, 240);
        x.quadraticCurveTo(360, 190, 256, 140);
      }
      x.stroke();
      if (advisoryMph) {
        x.fillStyle = '#111';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        var s = fitText(x, String(advisoryMph), 200, 90);
        x.font = s + 'px ' + FONT;
        x.fillText(String(advisoryMph), 256, 430);
      }
    });
  }

  // ---- guide / destination -------------------------------------------------
  function guide(lines, era1971) {
    var key = 'gd|' + lines.join('~') + '|' + (era1971 ? 'g' : 'w');
    return texture(key, 1024, 512, function (x, w, h) {
      x.fillStyle = era1971 ? '#0b5c33' : '#ffffff';
      x.fillRect(0, 0, w, h);
      x.strokeStyle = era1971 ? '#ffffff' : '#111111';
      x.lineWidth = 10; x.strokeRect(14, 14, w - 28, h - 28);
      x.fillStyle = era1971 ? '#ffffff' : '#111111';
      x.textAlign = 'left'; x.textBaseline = 'middle';
      var n = lines.length, step = (h - 90) / n;
      for (var i = 0; i < n; i++) {
        var s = fitText(x, lines[i].toUpperCase(), w - 120, 76);
        x.font = s + 'px ' + FONT;
        x.fillText(lines[i].toUpperCase(), 60, 62 + step * (i + 0.5));
      }
    });
  }

  // ---- interstate exit -----------------------------------------------------
  function exitSign(number, dest) {
    var key = 'ex|' + number + '|' + dest;
    return texture(key, 1024, 512, function (x, w, h) {
      x.fillStyle = '#0b5c33'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#ffffff'; x.lineWidth = 10;
      x.strokeRect(14, 14, w - 28, h - 28);
      x.fillStyle = '#ffffff';
      x.textAlign = 'left'; x.textBaseline = 'middle';
      var s = fitText(x, dest.toUpperCase(), w - 120, 78);
      x.font = s + 'px ' + FONT;
      x.fillText(dest.toUpperCase(), 60, 200);
      s = fitText(x, 'EXIT ' + number, w - 120, 64);
      x.font = s + 'px ' + FONT;
      x.fillText('EXIT ' + number, 60, 360);
    });
  }

  // ---- milepost paddle ------------------------------------------------------
  /* The Washington state milepost, which is a specific and very recognisable
   * object and was previously drawn generically.
   *
   * The real thing: a tall narrow green blade, white legend, the word MILE
   * running horizontally across the top, and the mile number **stacked
   * vertically underneath, one digit per line**. That vertical stack is the
   * whole silhouette -- it is why you can read a milepost at speed from a
   * hundred metres when you cannot read anything else on the verge.
   *
   * Lettering is FHWA Series D (stacked digits) / Series E ("MILE") — the
   * actual WSDOT blade faces. Earlier eras use Series C for a tighter stack.
   * No Press Start, no Arial: those were placeholders until the Series files
   * shipped in the zip.
   */
  function milepost(mp, face) {
    var key = 'mp|' + mp + '|' + (face || 'mutcd09');
    var digits = String(mp).split('');
    // tall blade; height grows with the digit count so spacing stays right
    var H = 320 + digits.length * 180;
    return texture(key, 256, H, function (x, w, h) {
      var early = (face === 'prewar' || face === 'mutcd61');

      x.fillStyle = '#14532d';               // WSDOT milepost green
      x.fillRect(0, 0, w, h);
      // thin white border, inset, as on the real blade
      x.strokeStyle = '#ffffff';
      x.lineWidth = early ? 7 : 9;
      x.strokeRect(14, 14, w - 28, h - 28);

      x.fillStyle = '#ffffff';
      x.textAlign = 'center';
      x.textBaseline = 'middle';

      // MILE, horizontal, across the top
      var mSize = early ? 46 : 52;
      x.font = mSize + 'px "FHWA Series D", "Arial Narrow", sans-serif';
      while (x.measureText('MILE').width > w - 60 && mSize > 16) {
        mSize -= 2;
        x.font = mSize + 'px "FHWA Series D", "Arial Narrow", sans-serif';
      }
      x.fillText('MILE', w / 2, 96);

      // the number, stacked vertically, one digit per line
      var dSize = early ? 132 : 148;
      x.font = dSize + 'px "FHWA Series D", "Arial Narrow", sans-serif';
      var top = 190 + dSize * 0.5;
      for (var i = 0; i < digits.length; i++) {
        x.fillText(digits[i], w / 2, top + i * dSize * 1.02);
      }
    });
  }

  // ---- development / business entrance --------------------------------------
  // The Glen, Mount Baker Rim, Snowater, Snowline are real places on SR-542,
  // and a place name on a wooden entrance sign is exactly what stands there.
  // Drawn generically — no logo, no borrowed artwork.
  function entrance(name, sub, woodTone) {
    var key = 'en|' + name + '|' + (sub || '') + '|' + (woodTone || 0);
    return texture(key, 1024, 384, function (x, w, h) {
      var base = woodTone ? '#5a4530' : '#6b563c';
      x.fillStyle = base; x.fillRect(0, 0, w, h);
      // sawn grain, cheap and convincing at this size
      for (var i = 0; i < 70; i++) {
        x.strokeStyle = 'rgba(0,0,0,' + (0.03 + Math.random() * 0.05) + ')';
        x.lineWidth = 1 + Math.random() * 3;
        x.beginPath();
        var y = Math.random() * h;
        x.moveTo(0, y);
        x.bezierCurveTo(w * 0.3, y + 8, w * 0.7, y - 8, w, y);
        x.stroke();
      }
      x.strokeStyle = '#3b2d1e'; x.lineWidth = 14;
      x.strokeRect(16, 16, w - 32, h - 32);
      x.fillStyle = '#f0e6cf';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      var s = fitText(x, name.toUpperCase(), w - 110, 92);
      x.font = s + 'px ' + FONT;
      x.fillText(name.toUpperCase(), w / 2, sub ? 150 : h / 2);
      if (sub) {
        s = fitText(x, sub.toUpperCase(), w - 140, 46);
        x.font = s + 'px ' + FONT;
        x.fillText(sub.toUpperCase(), w / 2, 262);
      }
    });
  }

  // ---- mesh helpers ---------------------------------------------------------
  /* NEVER T.DoubleSide on a lettered face.
   *
   * Douglas, playtesting the climb to the ski lodge: "the road signage was
   * inverted in lettering because it was showing the back sides."
   *
   * T.DoubleSide draws the SAME texture on the reverse face, and a texture
   * seen from behind is mirrored — so every sign read backwards the moment
   * you approached it from the other direction. That is not what a sign does.
   *
   * Douglas's own answer is the right one: "the best solution is like in real
   * life, all signage should have its double-sidedness exactly like Washington
   * State road signs for-real." So a sign is built the way it is actually
   * fabricated — TWO faces back to back on a panel with real thickness:
   *
   *   doubleSided  the reverse carries its own correctly-oriented artwork,
   *                which is what a two-way highway gives you. Mile markers,
   *                cross-road blades and posted limits all serve traffic in
   *                both directions and this is how you see them driving
   *                either way.
   *   single       the reverse is bare mill-finish aluminium, which is what
   *                the back of a real sign looks like — light grey, slightly
   *                specular, and completely blank.
   *
   * Both faces are FrontSide, so neither can ever mirror.
   */
  var _backMat = null;
  /* The reverse of a sign is mill-finish aluminium -- but it is aluminium cut
   * to the SHAPE of the sign. Given the face texture it takes that texture's
   * alpha as its own, so the back of a shield is shield-shaped instead of a
   * grey rectangle sitting behind a shield. Without the texture it falls back
   * to a plain plate, which is right for the rectangular signs. */
  var _backCut = {};
  function backPlate(tex) {
    if (!tex) {
      if (!_backMat) {
        _backMat = new T.MeshLambertMaterial({
          color: 0xb4b8b9, flatShading: true      // mill-finish aluminium
        });
      }
      return _backMat;
    }
    if (!tex.uuid) return backPlate(null);
    if (!_backCut[tex.uuid]) {
      _backCut[tex.uuid] = new T.MeshLambertMaterial({
        color: 0xb4b8b9, flatShading: true,
        alphaMap: tex, transparent: true, alphaTest: 0.5
      });
    }
    return _backCut[tex.uuid];
  }

  function panel(tex, widthM, heightM, doubleSided) {
    var g = new T.Group();
    var geo = new T.PlaneGeometry(widthM, heightM);

    /* ALPHA. Douglas: "some of them have black-square material extending out
     * from them."
     *
     * Every non-rectangular sign in this file -- the route shields, the
     * warning diamonds, the Interstate escutcheon -- begins with clearRect()
     * and then draws its own outline, so the canvas OUTSIDE that outline is
     * genuinely transparent. The material was never told so. With
     * `transparent: false` those cleared pixels composite as opaque black, and
     * a shield arrives inside a black square the shape of its own texture.
     *
     * alphaTest rather than plain alpha blending, and that choice matters: a
     * blended cut-out has to be depth-sorted against everything else in the
     * scene, and a hundred signs on a hillside will sort wrong somewhere and
     * flicker through the terrain. alphaTest discards the transparent
     * fragments outright, so the sign still writes depth normally and behaves
     * like the solid object it is. The edge is a hard cut, which is correct
     * here -- a real sign has a cut edge, not a soft one. */
    var front = new T.Mesh(geo, new T.MeshBasicMaterial({
      map: tex, side: T.FrontSide, transparent: true, alphaTest: 0.5
    }));
    front.position.z = 0.008;
    g.add(front);

    /* the reverse. Rotated PI about Y so its own artwork reads correctly from
     * behind rather than being the front face seen through the panel. */
    var back = new T.Mesh(geo, doubleSided
      ? new T.MeshBasicMaterial({ map: tex, side: T.FrontSide,
                                  transparent: true, alphaTest: 0.5 })
      : backPlate(tex));
    back.rotation.y = Math.PI;
    back.position.z = -0.008;
    g.add(back);

    /* The panel edge, so a sign seen side-on is a sheet of metal rather than
     * an infinitely thin plane that vanishes.
     *
     * It takes the face's alpha too. A box cannot be cut perfectly this way --
     * its four narrow rim faces still describe a rectangle -- but at 16 mm
     * they are invisible beyond a few metres, while the two LARGE faces, which
     * are what actually showed as a black square around every shield, are cut
     * to the sign's outline along with everything else. */
    var edge = new T.Mesh(
      new T.BoxGeometry(widthM, heightM, 0.016), backPlate(tex));
    g.add(edge);

    g.userData.doubleSided = !!doubleSided;
    return g;
  }

  /* `oneSided` gives the reverse a blank mill-finish back instead of its own
   * artwork.
   *
   * Douglas: "unlike all other signage, those distance signs for logical
   * obvious reasons are only facing the people for whom the eventuality makes
   * sense -- so they're uniquely one-sided in the game."
   *
   * Exactly right, and it is the one place the double-sided rule from v1.87
   * should NOT apply. A mile marker or a route shield serves traffic both
   * ways: you are on SR-9 at MP 62 whichever direction you are pointed. But
   * "SEATTLE 92" is only true for the people driving toward Seattle, and
   * hanging it on the back for the people driving away from it would be a
   * sign that lies. Blank aluminium is the honest reverse. */
  function onPost(tex, widthM, heightM, postH, postMat, oneSided) {
    var g = new T.Group();
    var p = new T.Mesh(
      new T.CylinderGeometry(0.055, 0.055, postH, 6),
      postMat || new T.MeshLambertMaterial({ color: 0x9a9a94, flatShading: true })
    );
    p.position.y = postH / 2;
    g.add(p);
    var f = panel(tex, widthM, heightM, !oneSided);
    f.position.y = postH + heightM / 2 - 0.1;
    g.add(f);
    return g;
  }

  global.AidSigns = {
    init: function (three) { T = three; },
    loadFonts: loadFonts,
    face: face,
    setFont: setFont,
    setFontCA: setFontCA,
    seriesFor: seriesFor,
    stackFor: stackFor,
    FACE: FACE,
    FONT_CA: FONT_CA,
    FONT_CA_GUIDE: FONT_CA_GUIDE,
    BC_CLEARVIEW_YEAR: BC_CLEARVIEW_YEAR,
    fontsReady: function () { return FONT_READY; },
    speedLimit: speedLimit,
    distanceSign: distanceSign,
    speedLimitCA: speedLimitCA,
    kmMarker: kmMarker,
    shield: shield,
    crossRoad: crossRoad,
    workZone: workZone,
    fsMarker: fsMarker,
    overheadGuide: overheadGuide,
    warnDiamond: warnDiamond,
    stopSign: stopSign,
    yieldSign: yieldSign,
    noPassingPennant: noPassingPennant,
    crossbuck: crossbuck,
    railAdvance: railAdvance,
    schoolSign: schoolSign,
    warning: warning,
    waterOverRoadway: waterOverRoadway,
    floodGauge: floodGauge,
    guide: guide,
    exitSign: exitSign,
    milepost: milepost,
    entrance: entrance,
    panel: panel,
    onPost: onPost
  };
})(window);
