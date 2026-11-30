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

  var FONT = '"Press Start 2P", monospace';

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

  /* Highway lettering: the real faces use Highway Gothic. Press Start 2P is
   * the jam's chosen face and reads as arcade signage; for the big numerals
   * we fall back to a condensed sans so a 3-digit limit still fits the plate. */
  function fitText(x, text, maxW, size, font) {
    var s = size;
    x.font = 'bold ' + s + 'px ' + (font || FONT);
    while (x.measureText(text).width > maxW && s > 8) {
      s -= 2;
      x.font = 'bold ' + s + 'px ' + (font || FONT);
    }
    return s;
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
      x.font = 'bold ' + s1 + 'px ' + FONT;
      x.fillText('LIMIT', w / 2, (old ? 70 : 66) + s1 + 18);

      // the numeral: condensed sans keeps three digits inside the plate
      var ny = old ? 300 : 290;
      var ns = fitText(x, String(mph), w - 150, 250,
                       '"Arial Narrow", Impact, sans-serif');
      x.font = 'bold ' + ns + 'px "Arial Narrow", Impact, sans-serif';
      x.textBaseline = 'top';
      x.fillText(String(mph), w / 2, ny);
    });
  }

  // ---- route shield -------------------------------------------------------
  // Washington renumbered its highways in 1964; before that Mount Baker
  // Highway was signed as a secondary state highway, so the earliest eras get
  // a plain rectangle legend rather than the familiar silhouette marker.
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
        x.font = 'bold ' + s + 'px ' + FONT;
        x.fillText(num, w / 2, 320);
      } else {
        // the state marker: a white field cut to the state's outline, read
        // here as a rounded shield so it stays crisp at distance
        x.fillStyle = '#111111'; x.fillRect(0, 0, w, h);
        x.fillStyle = '#ffffff';
        x.beginPath();
        x.moveTo(60, 90); x.lineTo(452, 70); x.lineTo(462, 300);
        x.lineTo(300, 452); x.lineTo(90, 330);
        x.closePath(); x.fill();
        x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle';
        var s2 = fitText(x, num, 300, 150);
        x.font = 'bold ' + s2 + 'px ' + FONT;
        x.fillText(num, 262, 250);
      }
    });
  }

  // ---- cross-road name ----------------------------------------------------
  // Pre-1971 these were commonly black legend on a white blade; the 1971
  // MUTCD moved street names to white on green. Both are drawn here and the
  // era picks.
  function crossRoad(name, era1971) {
    var key = 'cr|' + name + '|' + (era1971 ? 'g' : 'w');
    return texture(key, 1024, 256, function (x, w, h) {
      x.fillStyle = era1971 ? '#0b5c33' : '#ffffff';
      x.fillRect(0, 0, w, h);
      x.strokeStyle = era1971 ? '#ffffff' : '#111111';
      x.lineWidth = 10;
      x.strokeRect(12, 12, w - 24, h - 24);
      x.fillStyle = era1971 ? '#ffffff' : '#111111';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      var s = fitText(x, name.toUpperCase(), w - 70, 110);
      x.font = 'bold ' + s + 'px ' + FONT;
      x.fillText(name.toUpperCase(), w / 2, h / 2 + 4);
    });
  }

  // ---- warning diamond ----------------------------------------------------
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
        x.font = 'bold ' + s + 'px ' + FONT;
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
        x.font = 'bold ' + s + 'px ' + FONT;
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
      x.font = 'bold ' + s + 'px ' + FONT;
      x.fillText(dest.toUpperCase(), 60, 200);
      s = fitText(x, 'EXIT ' + number, w - 120, 64);
      x.font = 'bold ' + s + 'px ' + FONT;
      x.fillText('EXIT ' + number, 60, 360);
    });
  }

  // ---- milepost paddle ------------------------------------------------------
  function milepost(mp) {
    var key = 'mp|' + mp;
    return texture(key, 256, 512, function (x, w, h) {
      x.fillStyle = '#0b5c33'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#ffffff';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = 'bold 40px ' + FONT;
      x.fillText('MILE', w / 2, 150);
      var s = fitText(x, String(mp), w - 50, 120);
      x.font = 'bold ' + s + 'px ' + FONT;
      x.fillText(String(mp), w / 2, 320);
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
      x.font = 'bold ' + s + 'px ' + FONT;
      x.fillText(name.toUpperCase(), w / 2, sub ? 150 : h / 2);
      if (sub) {
        s = fitText(x, sub.toUpperCase(), w - 140, 46);
        x.font = 'bold ' + s + 'px ' + FONT;
        x.fillText(sub.toUpperCase(), w / 2, 262);
      }
    });
  }

  // ---- mesh helpers ---------------------------------------------------------
  function panel(tex, widthM, heightM, doubleSided) {
    var m = new T.Mesh(
      new T.PlaneGeometry(widthM, heightM),
      new T.MeshBasicMaterial({
        map: tex, side: doubleSided ? T.DoubleSide : T.FrontSide,
        transparent: false
      })
    );
    return m;
  }

  function onPost(tex, widthM, heightM, postH, postMat) {
    var g = new T.Group();
    var p = new T.Mesh(
      new T.CylinderGeometry(0.055, 0.055, postH, 6),
      postMat || new T.MeshLambertMaterial({ color: 0x9a9a94, flatShading: true })
    );
    p.position.y = postH / 2;
    g.add(p);
    var f = panel(tex, widthM, heightM, true);
    f.position.y = postH + heightM / 2 - 0.1;
    g.add(f);
    return g;
  }

  global.AidSigns = {
    init: function (three) { T = three; },
    speedLimit: speedLimit,
    shield: shield,
    crossRoad: crossRoad,
    warning: warning,
    guide: guide,
    exitSign: exitSign,
    milepost: milepost,
    entrance: entrance,
    panel: panel,
    onPost: onPost
  };
})(window);
