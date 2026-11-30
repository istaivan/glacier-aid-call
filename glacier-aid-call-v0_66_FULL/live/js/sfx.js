/* sfx.js — engine, siren, tyres, and the monitor, from WebAudio only.
 *
 * AID CALL · Micro Jam 062 (SPEED) · (c) 2026 Douglas P. Stoothoff
 *
 * No sample files: everything here is synthesised, so the itch zip stays lean
 * and the audio bank is one more thing generated from code. The engine note
 * is driven by the kernel's gear and rev, so an era with ten speeds genuinely
 * sounds busier than one with three.
 *
 * SFX volume routes through a master gain the Music System's slider owns.
 */
(function (global) {
  'use strict';

  var ctx = null, master = null, ready = false;
  var engine = null, siren = null, road = null;
  var sirenOn = false;

  function init() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    buildEngine();
    buildRoad();
    ready = true;
    return ctx;
  }

  function noiseBuffer(secs) {
    var n = Math.floor(ctx.sampleRate * secs);
    var b = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  function buildEngine() {
    // two saws a fifth apart through a lowpass reads as a big lazy V8 at low
    // rev and a strained diesel at high, which is close enough to both eras
    engine = { osc: [], gain: ctx.createGain(), filt: ctx.createBiquadFilter() };
    engine.gain.gain.value = 0;
    engine.filt.type = 'lowpass';
    engine.filt.frequency.value = 700;
    engine.filt.Q.value = 3;
    for (var i = 0; i < 3; i++) {
      var o = ctx.createOscillator();
      o.type = i === 2 ? 'square' : 'sawtooth';
      o.frequency.value = 60 * (i + 1);
      var g = ctx.createGain();
      g.gain.value = i === 0 ? 0.6 : (i === 1 ? 0.3 : 0.12);
      o.connect(g); g.connect(engine.filt);
      o.start();
      engine.osc.push(o);
    }
    engine.filt.connect(engine.gain);
    engine.gain.connect(master);
  }

  function buildRoad() {
    road = { src: ctx.createBufferSource(), gain: ctx.createGain(),
             filt: ctx.createBiquadFilter() };
    road.src.buffer = noiseBuffer(2);
    road.src.loop = true;
    road.filt.type = 'bandpass';
    road.filt.frequency.value = 900;
    road.filt.Q.value = 0.7;
    road.gain.gain.value = 0;
    road.src.connect(road.filt);
    road.filt.connect(road.gain);
    road.gain.connect(master);
    road.src.start();
  }

  /** Called every frame with the live run state. */
  function drive(speed, rev, gear, offRoad, strain) {
    if (!ready) return;
    var base = 52 + rev * 118 + gear * 4;
    for (var i = 0; i < engine.osc.length; i++) {
      engine.osc[i].frequency.setTargetAtTime(base * (i + 1), ctx.currentTime, 0.05);
    }
    engine.filt.frequency.setTargetAtTime(500 + rev * 1700, ctx.currentTime, 0.08);
    engine.gain.gain.setTargetAtTime(0.05 + Math.min(0.16, speed * 0.004),
                                     ctx.currentTime, 0.1);
    road.gain.gain.setTargetAtTime(
      Math.min(0.22, speed * 0.0035) + (offRoad ? 0.18 : 0), ctx.currentTime, 0.08);
    road.filt.frequency.setTargetAtTime(offRoad ? 420 : 900 + speed * 12,
                                        ctx.currentTime, 0.1);
  }

  function setSiren(on) {
    if (!ready || on === sirenOn) return;
    sirenOn = on;
    if (on) {
      siren = { o: ctx.createOscillator(), g: ctx.createGain(),
                lfo: ctx.createOscillator(), lg: ctx.createGain() };
      siren.o.type = 'sawtooth';
      siren.o.frequency.value = 700;
      siren.lfo.type = 'triangle';
      siren.lfo.frequency.value = 0.42;      // the slow wail
      siren.lg.gain.value = 330;
      siren.lfo.connect(siren.lg);
      siren.lg.connect(siren.o.frequency);
      siren.g.gain.value = 0.055;
      siren.o.connect(siren.g);
      siren.g.connect(master);
      siren.o.start(); siren.lfo.start();
    } else if (siren) {
      siren.g.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      var s = siren;
      setTimeout(function () { try { s.o.stop(); s.lfo.stop(); } catch (e) {} }, 400);
      siren = null;
    }
  }

  function blip(freq, dur, type, vol) {
    if (!ready) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.14, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(ctx.currentTime + dur + 0.02);
  }

  function checkpoint() {
    blip(880, 0.11); setTimeout(function () { blip(1320, 0.16); }, 110);
  }
  function menu() { blip(660, 0.05, 'square', 0.10); }
  function confirm() { blip(990, 0.09); }
  function crash(sev) {
    if (!ready) return;
    var s = ctx.createBufferSource();
    s.buffer = noiseBuffer(0.4);
    var f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1200;
    var g = ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.5, 0.14 + sev * 0.02), ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(); s.stop(ctx.currentTime + 0.5);
  }
  /** The monitor: faster and thinner as the patient deteriorates. */
  function monitor(patient) {
    blip(patient > 0.6 ? 1046 : (patient > 0.3 ? 880 : 740), 0.05, 'sine', 0.07);
  }

  function setVolume(v) { if (master) master.gain.value = v; }
  function unlock() { if (ctx && ctx.state === 'suspended') ctx.resume(); }

  global.AidSfx = {
    init: init, drive: drive, setSiren: setSiren, checkpoint: checkpoint,
    menu: menu, confirm: confirm, crash: crash, monitor: monitor,
    setVolume: setVolume, unlock: unlock,
    get ready() { return ready; }
  };
})(window);
