/* main.js — boot, phase router, frame loop.
 *
 * GLACIER AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 */
(function (global) {
  'use strict';

  var VERSION = '0.66';

  var canvas3d, canvas2d, renderer, track, loaded = {};
  var last = 0, splashT = 0, howToPage = 0, scene = null;
  var G = global.AidGame.state;
  var PHASE = global.AidGame.PHASE;

  var sel = {
    era: 5, rig: 0, month: 1, seed: (Date.now() >>> 0) || 1,
    units: 'mph', stage: 'baker_stjoe'
  };
  var entry = { name: 'AAA', pos: 0, place: -1 };

  function setStatus(msg) {
    var el = document.getElementById('boot-status');
    if (el) el.textContent = msg;
  }

  // ---- stage loading --------------------------------------------------------
  function loadStage(id) {
    if (loaded[id]) {
      return global.AidFurniture.load(id).then(function () { return loaded[id]; });
    }
    setStatus('LOADING ' + id.toUpperCase().replace('_', ' ') + ' ...');
    return global.AidTrack.load(id).then(function (t) {
      loaded[id] = t;
      return global.AidFurniture.load(id).then(function () { return t; });
    });
  }

  global.AidGame.requestStage = function (id, mp) {
    loadStage(id).then(function (t) {
      track = t;
      G.track = t;
      G.stage = global.AidGame.STAGES[id];
      G.distance = 0;
      G.nextCp = 0;
      G.junction = null;
      G.forkTaken = true;
      G.forkPrompt = false;
      renderer.track = t;
      renderer.baseStation = -99999;
      global.AidKernel.api.ac_traffic_reset(G.seed, sel.era, 0, 22);
      global.AidGame.setPhase(PHASE.PLAYING);
      global.AidGame.say(G.stage.name, 2.0);
    });
  };

  // ---- boot -----------------------------------------------------------------
  function boot() {
    canvas3d = document.getElementById('view3d');
    canvas2d = document.getElementById('hud');

    global.AidPoles.init(global.THREE);
    global.AidSigns.init(global.THREE);
    global.AidUI.init(canvas2d);
    global.AidInput.bind();
    global.AidInput.bindTouch(document.getElementById('touch'));

    setStatus('STARTING KERNEL ...');
    global.AidKernel.boot().then(function (info) {
      var k = document.getElementById('kernel-note');
      if (k) {
        k.textContent = 'KERNEL ' + info.source.toUpperCase() +
                        ' v' + (info.version / 100).toFixed(2);
      }
      setStatus('LOADING ROAD DATA ...');
      return loadStage('baker_stjoe');
    }).then(function (t) {
      track = t;
      G.track = t;
      G.units = sel.units;
      setStatus('BUILDING WORLD ...');
      renderer = new global.AidRender.Renderer(
        canvas3d, t, global.AidEra.byIndex(sel.era));
      renderer.rigIndex = sel.rig;
      resize();
      global.addEventListener('resize', resize);
      var b = document.getElementById('boot');
      if (b) b.style.display = 'none';
      global.AidGame.setPhase(PHASE.SPLASH);
      requestAnimationFrame(frame);
    }).catch(function (err) {
      setStatus('FAILED: ' + err.message);
      console.error(err);
    });
  }

  function resize() {
    var w = global.innerWidth, h = global.innerHeight;
    canvas3d.style.width = w + 'px';
    canvas3d.style.height = h + 'px';
    canvas2d.style.width = w + 'px';
    canvas2d.style.height = h + 'px';
    if (renderer) renderer.resize(w, h);
    global.AidUI.resize();
  }

  // ---- phase handling --------------------------------------------------------
  function firstGesture() {
    global.AidSfx.init();
    global.AidSfx.unlock();
    if (global.GlacierMusic && global.GlacierMusic.resumeCurrent) {
      global.GlacierMusic.resumeCurrent();
    }
  }

  var gestured = false;
  function gesture() {
    if (gestured) return;
    gestured = true;
    firstGesture();
  }
  global.addEventListener('keydown', gesture, { once: false });
  global.addEventListener('pointerdown', gesture, { once: false });

  function applyEra() {
    var era = global.AidEra.byIndex(sel.era);
    renderer.rigIndex = sel.rig;
    renderer.applyEra(era);
  }

  function menuKeys(inp) {
    var moved = false;
    if (inp.upEdge) { sel.era = (sel.era + 1) % 8; moved = true; }
    if (inp.downEdge) { sel.era = (sel.era + 7) % 8; moved = true; }
    if (inp.rightEdge) { sel.rig = (sel.rig + 1) % 3; moved = true; }
    if (inp.leftEdge) { sel.rig = (sel.rig + 2) % 3; moved = true; }
    if (moved) { global.AidSfx.menu(); applyEra(); }
    return moved;
  }

  global.addEventListener('aid-key', function (e) {
    var code = e.detail;
    if (G.phase === PHASE.SELECT) {
      if (code === 'KeyM') { sel.month = (sel.month % 12) + 1; global.AidSfx.menu(); }
      if (code === 'KeyU') {
        sel.units = sel.units === 'mph' ? 'kmh' : 'mph';
        G.units = sel.units;
        global.AidSfx.menu();
      }
      if (code === 'KeyR') { sel.seed = (Date.now() >>> 0) || 1; global.AidSfx.menu(); }
    }
    if (G.phase === PHASE.SPLASH) {
      if (code === 'KeyH') { howToPage = 0; global.AidGame.setPhase(PHASE.HOWTO); }
      if (code === 'KeyS') global.AidGame.setPhase(PHASE.HISCORE);
    }
    if (G.phase === PHASE.PLAYING || G.phase === PHASE.JUNCTION) {
      if (code === 'KeyU') {
        sel.units = sel.units === 'mph' ? 'kmh' : 'mph';
        G.units = sel.units;
      }
    }
  });

  // ---- frame -----------------------------------------------------------------
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    splashT += dt;

    var inp = global.AidInput.sample();
    var UI = global.AidUI;
    UI.clear();

    switch (G.phase) {
      case PHASE.SPLASH:
        if (inp.confirmEdge) {
          global.AidGame.setPhase(PHASE.SELECT);
          global.AidSfx.confirm();
        }
        UI.drawSplash(splashT);
        break;

      case PHASE.HOWTO:
        if (inp.rightEdge) howToPage = (howToPage + 1) % UI.howToPages;
        if (inp.leftEdge) howToPage = (howToPage + UI.howToPages - 1) % UI.howToPages;
        if (inp.confirmEdge || inp.backEdge) global.AidGame.setPhase(PHASE.SPLASH);
        UI.drawHowTo(howToPage);
        break;

      case PHASE.HISCORE:
        if (inp.confirmEdge || inp.backEdge) global.AidGame.setPhase(PHASE.SPLASH);
        UI.drawScores(0);
        break;

      case PHASE.SELECT:
        menuKeys(inp);
        if (inp.backEdge) global.AidGame.setPhase(PHASE.SPLASH);
        if (inp.confirmEdge) {
          G.era = global.AidEra.byIndex(sel.era);
          G.eraIndex = sel.era;
          G.month = sel.month;
          G.seed = sel.seed;
          G.stage = global.AidGame.STAGES[sel.stage];
          G.call = global.AidGame.rollCall(sel.seed, sel.month);
          // some runs start you at the scene, some make you drive up to it
          G.mission = global.AidGame.rollMission(
            sel.seed, global.AidEra.byIndex(sel.era).year);
          global.AidGame.setPhase(PHASE.DISPATCH);
          global.AidSfx.confirm();
          if (global.AidCopyright) global.AidCopyright.pulseAll('dispatch');
        }
        UI.drawSelect(sel);
        break;

      case PHASE.DISPATCH:
        if (inp.confirmEdge) {
          // the scramble runs BEFORE the sim starts, so the crew reaching the
          // rig is what hands you the wheel
          scene = global.AidCutscene.forMission(
            G.mission, global.AidEra.byIndex(sel.era),
            { rigIndex: sel.rig, brief: G.mission.brief, night: sel.month < 4 || sel.month > 9 });
          global.AidGame.setPhase(PHASE.SCRAMBLE);
          global.AidSfx.confirm();
        }
        UI.drawDispatch(G, splashT);
        break;

      case PHASE.SCRAMBLE:
        if (scene) {
          scene.update(dt);
          scene.draw(UI.ctx, UI.width, UI.height);
          if (inp.confirmEdge) scene.skip();
          if (scene.done) {
            scene = null;
            var env = global.AidEra.envelopeFor(sel.era, sel.rig);
            global.AidGame.startRun(track, sel.stage, sel.era, sel.month, sel.seed);
            global.AidKernel.api.ac_set_vehicle(env.power, env.brake, env.grip,
                                                env.topSpeed, env.mass);
            G.units = sel.units;
            G.forkTaken = false;
            G.forkPrompt = false;
            global.AidSfx.setSiren(true);
          }
        } else {
          global.AidGame.setPhase(PHASE.DISPATCH);
        }
        break;

      case PHASE.HANDOFF:
        if (scene) {
          scene.update(dt);
          scene.draw(UI.ctx, UI.width, UI.height);
          if (inp.confirmEdge) scene.skip();
          if (scene.done) {
            scene = null;
            global.AidGame.setPhase(G.arrived ? PHASE.ARRIVED : PHASE.GAMEOVER);
          }
        } else {
          global.AidGame.setPhase(PHASE.ARRIVED);
        }
        break;

      case PHASE.PLAYING:
      case PHASE.JUNCTION:
        global.AidGame.step(dt, inp);
        renderer.update(G, dt);
        global.AidSfx.drive(G.speed, G.rev || 0, G.gear || 0,
                            Math.abs(G.lateral) > 4.6, G.strain || 0);
        if ((now | 0) % 900 < 20) global.AidSfx.monitor(G.patient);
        UI.drawHUD(G);
        break;

      case PHASE.ARRIVED:
      case PHASE.GAMEOVER:
        global.AidSfx.setSiren(false);
        // the handoff plays once, on a successful arrival, before the results
        if (G.arrived && !G._handoffPlayed) {
          G._handoffPlayed = true;
          scene = global.AidCutscene.arrivalFor(
            G.mission, global.AidEra.byIndex(sel.era),
            { rigIndex: sel.rig,
              brief: G.mission.kind === 'AIR' ? 'BIRD HAS THE PATIENT'
                                              : 'PATIENT DELIVERED',
              night: sel.month < 4 || sel.month > 9 });
          global.AidGame.setPhase(PHASE.HANDOFF);
          break;
        }
        renderer.update(G, dt);
        UI.drawResult(G);
        if (inp.confirmEdge) {
          var place = global.AidScores.placeFor(G.score);
          if (place >= 0) {
            entry = { name: 'AAA', pos: 0, place: place };
            global.AidGame.setPhase(PHASE.ENTRY);
          } else {
            global.AidGame.setPhase(PHASE.HISCORE);
          }
        }
        if (G.phase === PHASE.ARRIVED && global.AidCopyright && !G._pulsed) {
          G._pulsed = true;
          global.AidCopyright.pulseAll('arrive');
        }
        break;

      case PHASE.ENTRY:
        var chars = entry.name.split('');
        if (inp.upEdge) {
          chars[entry.pos] = String.fromCharCode(
            ((chars[entry.pos].charCodeAt(0) - 65 + 1) % 26) + 65);
          entry.name = chars.join('');
          global.AidSfx.menu();
        }
        if (inp.downEdge) {
          chars[entry.pos] = String.fromCharCode(
            ((chars[entry.pos].charCodeAt(0) - 65 + 25) % 26) + 65);
          entry.name = chars.join('');
          global.AidSfx.menu();
        }
        if (inp.rightEdge) entry.pos = Math.min(2, entry.pos + 1);
        if (inp.leftEdge) entry.pos = Math.max(0, entry.pos - 1);
        if (inp.confirmEdge) {
          global.AidScores.insert(entry.place, entry.name, G.score, G.finalMs,
                                  G.era.label.toUpperCase(), G.stage.id);
          G._pulsed = false;
          global.AidGame.setPhase(PHASE.HISCORE);
        }
        UI.drawEntry(entry);
        break;

      default:
        break;
    }
  }

  global.GLACIER_AID_CALL = {
    VERSION: VERSION,
    /** Music System bridge: SPLASH | PLAYING | GAMEOVER | PAUSED */
    getState: function () {
      switch (G.phase) {
        case PHASE.PLAYING:
        case PHASE.JUNCTION:
          return 'PLAYING';
        case PHASE.ARRIVED:
        case PHASE.GAMEOVER:
        case PHASE.ENTRY:
        case PHASE.HISCORE:
        case PHASE.HANDOFF:
          return 'GAMEOVER';
        case PHASE.SCRAMBLE:
          return 'PAUSED';        // hold the title bed under the scramble
        default:
          return 'SPLASH';
      }
    },
    setSfxVolume: function (v) { global.AidSfx.setVolume(v); },
    unlock: function () { global.AidSfx.init(); global.AidSfx.unlock(); },
    get state() { return G; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);

