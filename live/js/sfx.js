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
  var engine = null, siren = null, road = null, rain = null, squeal = null;
  var rotor = null, fire = null;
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

  /* RAIN ON THE GLASS. Douglas: "add the audio of super hard rain patter on
   * the windshield in the heavy rain settings."
   *
   * Two layers, because heavy rain is two sounds: a broad hiss of water
   * sheeting off the road and the screen, and a harder, higher PATTER of
   * individual drops hitting glass. The patter is the one that makes it feel
   * like it is landing on YOU rather than happening outside, so it gets its
   * own band and a slow tremolo that stands in for the gusts.
   *
   * Both ride the same master gain as everything else, so the SFX slider owns
   * them exactly like the engine and the siren. */
  function buildRain() {
    rain = { src: ctx.createBufferSource(), gain: ctx.createGain(),
             filt: ctx.createBiquadFilter(),
             pSrc: ctx.createBufferSource(), pGain: ctx.createGain(),
             pFilt: ctx.createBiquadFilter(),
             lfo: ctx.createOscillator(), lfoG: ctx.createGain() };
    /* the sheet: low, broad, continuous */
    rain.src.buffer = noiseBuffer(3);
    rain.src.loop = true;
    rain.filt.type = 'lowpass';
    rain.filt.frequency.value = 2200;
    rain.gain.gain.value = 0;
    rain.src.connect(rain.filt); rain.filt.connect(rain.gain);
    rain.gain.connect(master);
    rain.src.start();

    /* the patter: bright, hard, on the windscreen */
    rain.pSrc.buffer = noiseBuffer(3);
    rain.pSrc.loop = true;
    rain.pFilt.type = 'bandpass';
    rain.pFilt.frequency.value = 5200;
    rain.pFilt.Q.value = 0.9;
    rain.pGain.gain.value = 0;
    rain.pSrc.connect(rain.pFilt); rain.pFilt.connect(rain.pGain);
    rain.pGain.connect(master);
    rain.pSrc.start();

    /* the gusts: a slow wobble on the patter so it never sits still */
    rain.lfo.frequency.value = 0.23;
    rain.lfoG.gain.value = 0.05;
    rain.lfo.connect(rain.lfoG);
    rain.lfoG.connect(rain.pGain.gain);
    rain.lfo.start();
  }

  /** intensity 0..1, and whether it is snow (which is nearly silent). */
  function setRain(intensity, isSnow) {
    if (!ready) return;
    if (!rain) buildRain();
    var I = Math.max(0, Math.min(1, intensity || 0));
    /* snow makes almost no sound on glass -- that is its whole character, and
     * the silence is worth keeping */
    if (isSnow) I *= 0.12;
    /* the patter only really arrives when it is genuinely heavy: below about
     * half intensity you get the hiss and little else */
    var patter = Math.max(0, (I - 0.45) / 0.55);
    rain.gain.gain.setTargetAtTime(0.16 * I, ctx.currentTime, 0.5);
    rain.pGain.gain.setTargetAtTime(0.20 * patter * patter, ctx.currentTime, 0.4);
    rain.pFilt.frequency.setTargetAtTime(4200 + 2000 * patter, ctx.currentTime, 0.5);
  }

  /* THE TYRE SQUEAL. Douglas: "we need tire squeaking SFX on radical hairpin
   * at high g-force and other such like freeway radical janking ... use Pole
   * Position squeak sound as guide."
   *
   * Pole Position's squeal is not a recording of a tyre. It is a narrow, high,
   * slightly detuned tone that wobbles -- close to a whistle -- and that is
   * precisely why it reads at 8-bit and why everyone remembers it. So this is
   * built the same way rather than from filtered noise: two sawtooths a few
   * cents apart through a tight bandpass, with a vibrato on top.
   *
   * Driven by LATERAL LOAD, not by steering input. That matters: a hard corner
   * held at speed squeals, and so does a violent lane change on a freeway
   * straight, which is exactly the "radical janking" case. Turning the wheel
   * slowly at 20 mph does not. */
  function buildSqueal() {
    squeal = { a: ctx.createOscillator(), b: ctx.createOscillator(),
               filt: ctx.createBiquadFilter(), gain: ctx.createGain(),
               vib: ctx.createOscillator(), vibG: ctx.createGain() };
    squeal.a.type = 'sawtooth'; squeal.a.frequency.value = 1180;
    squeal.b.type = 'sawtooth'; squeal.b.frequency.value = 1196;  // the beat
    squeal.filt.type = 'bandpass';
    squeal.filt.frequency.value = 1250;
    squeal.filt.Q.value = 7.5;                 // narrow: a whistle, not a hiss
    squeal.gain.gain.value = 0;
    squeal.a.connect(squeal.filt); squeal.b.connect(squeal.filt);
    squeal.filt.connect(squeal.gain); squeal.gain.connect(master);
    /* the wobble that makes it a squeal rather than a test tone */
    squeal.vib.frequency.value = 7.3;
    squeal.vibG.gain.value = 34;
    squeal.vib.connect(squeal.vibG);
    squeal.vibG.connect(squeal.a.frequency);
    squeal.vibG.connect(squeal.b.frequency);
    squeal.a.start(); squeal.b.start(); squeal.vib.start();
  }

  /** load 0..1 — how hard the tyres are being asked to work sideways. */
  function setSqueal(load, speed) {
    if (!ready) return;
    if (!squeal) buildSqueal();
    var L = Math.max(0, Math.min(1, load || 0));
    /* a stationary car does not squeal however hard you saw at the wheel */
    var v = Math.min(1, (speed || 0) / 22);
    var amt = L * L * v;
    squeal.gain.gain.setTargetAtTime(0.13 * amt, ctx.currentTime, 0.06);
    /* it rises as it lets go -- the pitch climbing is the warning */
    var f = 1050 + 520 * L + (speed || 0) * 3.5;
    squeal.filt.frequency.setTargetAtTime(f, ctx.currentTime, 0.08);
    squeal.a.frequency.setTargetAtTime(f * 0.94, ctx.currentTime, 0.08);
    squeal.b.frequency.setTargetAtTime(f * 0.95, ctx.currentTime, 0.08);
  }

  /* THE ROTOR. Douglas: "let's get the chopper's rotor spinning sound SFX on
   * the air transport pickups. We will use it again later when we add proper
   * flying of the choppers."
   *
   * A helicopter is not a whine, it is a BEAT. What you hear from the ground
   * is blade-passage: each blade slapping the air the previous one disturbed,
   * at rotor rpm times blade count. A four-blade head turning near 300 rpm
   * puts that around 20 Hz -- low enough to feel as a thud rather than hear as
   * a pitch, which is why a helicopter announces itself long before you can
   * see it. So the bed is broadband noise AMPLITUDE-GATED at blade-passage
   * frequency, over a low turbine whine, rather than any kind of tone.
   *
   * NOTE FOR THE FLIGHT MODEL, when the real air missions are built:
   * everything audible about a rotor changes with what the aircraft is doing,
   * and this is deliberately parameterised for that day rather than fixed.
   *
   *   - blade-passage frequency rises and falls with ROTOR RPM, which the
   *     governor holds nearly constant in normal flight -- so most of the
   *     variation is not pitch at all
   *   - the SLAP gets far harder under high blade loading: a heavy collective
   *     pull, a hard flare, or a descent into its own downwash. That last one
   *     is vortex ring state, which the kernel already models, and it should
   *     be audible before it is visible
   *   - forward flight adds advancing-blade thump on one side; the classic
   *     "wop-wop" of a Huey is blade-vortex interaction in descending turns
   *   - Doppler when it passes, once the flight model gives it a position
   *
   * setRotor takes rpmFrac and load precisely so those can be driven properly
   * later without rebuilding any of this. */
  function buildRotor() {
    rotor = { src: ctx.createBufferSource(), filt: ctx.createBiquadFilter(),
              slapG: ctx.createGain(), gain: ctx.createGain(),
              blade: ctx.createOscillator(), bladeG: ctx.createGain(),
              turb: ctx.createOscillator(), turbG: ctx.createGain() };
    rotor.src.buffer = noiseBuffer(3);
    rotor.src.loop = true;
    rotor.filt.type = 'lowpass';
    rotor.filt.frequency.value = 620;
    rotor.src.connect(rotor.filt);
    rotor.filt.connect(rotor.slapG);
    rotor.slapG.gain.value = 0.5;

    /* THE BLADE SLAP: a sine driving the gain, so the noise is chopped at
     * blade-passage rate. This single connection is what makes it a
     * helicopter instead of wind. */
    rotor.blade.frequency.value = 19.5;
    rotor.bladeG.gain.value = 0.5;
    rotor.blade.connect(rotor.bladeG);
    rotor.bladeG.connect(rotor.slapG.gain);
    rotor.slapG.connect(rotor.gain);

    /* the turbine behind it -- high, thin, and steady */
    rotor.turb.type = 'sawtooth';
    rotor.turb.frequency.value = 780;
    rotor.turbG.gain.value = 0.012;
    rotor.turb.connect(rotor.turbG);
    rotor.turbG.connect(rotor.gain);

    rotor.gain.gain.value = 0;
    rotor.gain.connect(master);
    rotor.src.start(); rotor.blade.start(); rotor.turb.start();
  }

  /** on/off, plus rpmFrac and blade load for the flight model to drive later. */
  function setRotor(on, rpmFrac, load) {
    if (!ready) return;
    if (!rotor) buildRotor();
    var r = rpmFrac === undefined ? 1 : rpmFrac;
    var L = load === undefined ? 0.35 : load;
    rotor.gain.gain.setTargetAtTime(on ? 0.20 : 0, ctx.currentTime, on ? 0.7 : 0.9);
    rotor.blade.frequency.setTargetAtTime(19.5 * r, ctx.currentTime, 0.4);
    rotor.turb.frequency.setTargetAtTime(780 * (0.75 + 0.25 * r), ctx.currentTime, 0.4);
    /* harder loading = deeper modulation = more slap */
    rotor.bladeG.gain.setTargetAtTime(0.34 + 0.46 * L, ctx.currentTime, 0.3);
    rotor.filt.frequency.setTargetAtTime(520 + 420 * L, ctx.currentTime, 0.3);
  }

  /* THE SKY'S VOICE (v6.64). One quiet bed for whatever is overhead.
   *
   * aircraft.js has put honest traffic up for thirty versions and the sky
   * never made a sound. One shared voice, three timbres, and the rule that
   * keeps it from becoming a flight-sim demo: ONLY THE NEAREST LOW AIRCRAFT
   * SPEAKS, quietly, and cruise-altitude jets say nothing at all -- from
   * seven miles up they are a speck, not a noise.
   *
   *   'jet'   low filtered-noise rumble (approach/military, never cruise)
   *   'prop'  blade-buzz saw through a bandpass (GA single / turboprop / ag)
   *   'helo'  slow slap: noise gated at blade-pass rate (SAR / mil helo)
   *
   * closeness 0..1 scales gain; the caller computes it from range so the
   * fade is the geometry's, not an envelope guess. */
  var overhead = null;
  function buildOverhead() {
    overhead = {
      src: ctx.createBufferSource(), filt: ctx.createBiquadFilter(),
      gate: ctx.createGain(), lfo: ctx.createOscillator(),
      lfoG: ctx.createGain(), buzz: ctx.createOscillator(),
      buzzF: ctx.createBiquadFilter(), buzzG: ctx.createGain(),
      gain: ctx.createGain()
    };
    overhead.src.buffer = noiseBuffer(3);
    overhead.src.loop = true;
    overhead.filt.type = 'lowpass';
    overhead.filt.frequency.value = 300;
    overhead.src.connect(overhead.filt);
    overhead.filt.connect(overhead.gate);
    overhead.gate.gain.value = 1.0;
    /* helo slap: LFO into the gate gain, silent unless engaged */
    overhead.lfo.type = 'sine';
    overhead.lfo.frequency.value = 13;
    overhead.lfoG.gain.value = 0.0;
    overhead.lfo.connect(overhead.lfoG);
    overhead.lfoG.connect(overhead.gate.gain);
    overhead.gate.connect(overhead.gain);
    /* prop buzz: saw through a bandpass, its own gain */
    overhead.buzz.type = 'sawtooth';
    overhead.buzz.frequency.value = 92;
    overhead.buzzF.type = 'bandpass';
    overhead.buzzF.frequency.value = 240;
    overhead.buzzF.Q.value = 1.4;
    overhead.buzzG.gain.value = 0.0;
    overhead.buzz.connect(overhead.buzzF);
    overhead.buzzF.connect(overhead.buzzG);
    overhead.buzzG.connect(overhead.gain);
    overhead.gain.gain.value = 0;
    overhead.gain.connect(master);
    overhead.src.start(); overhead.lfo.start(); overhead.buzz.start();
  }
  function setOverhead(kind, closeness) {
    if (!ready) return;
    if (!overhead) buildOverhead();
    var c = Math.max(0, Math.min(1, closeness || 0));
    var t = ctx.currentTime;
    if (!kind || c <= 0.01) {
      overhead.gain.gain.setTargetAtTime(0, t, 0.8);
      return;
    }
    if (kind === 'helo') {
      overhead.filt.frequency.setTargetAtTime(480, t, 0.4);
      overhead.lfoG.gain.setTargetAtTime(0.45, t, 0.4);
      overhead.lfo.frequency.setTargetAtTime(11 + 4 * c, t, 0.4);
      overhead.buzzG.gain.setTargetAtTime(0.0, t, 0.4);
      overhead.gain.gain.setTargetAtTime(0.05 * c, t, 0.6);
    } else if (kind === 'prop') {
      overhead.filt.frequency.setTargetAtTime(260, t, 0.4);
      overhead.lfoG.gain.setTargetAtTime(0.0, t, 0.4);
      overhead.buzzF.frequency.setTargetAtTime(200 + 160 * c, t, 0.4);
      overhead.buzzG.gain.setTargetAtTime(0.028 * c, t, 0.5);
      overhead.gain.gain.setTargetAtTime(0.035 * c, t, 0.6);
    } else {   /* 'jet' */
      overhead.filt.frequency.setTargetAtTime(200 + 240 * c, t, 0.5);
      overhead.lfoG.gain.setTargetAtTime(0.0, t, 0.4);
      overhead.buzzG.gain.setTargetAtTime(0.0, t, 0.4);
      overhead.gain.gain.setTargetAtTime(0.055 * c, t, 0.7);
    }
  }

  /* THUNDER. A one-shot, and it is mostly about the ENVELOPE.
   *
   * A close strike is a crack: near-instant attack, bright, short. A distant
   * one is a roll: slow swell, no transient at all, and long. `dist` 0..1
   * moves between them, and it also decides the delay -- because the whole
   * reason thunder is atmospheric is that it arrives AFTER the flash, and the
   * gap is how you know how far away the storm is. Three seconds to the
   * kilometre, which the caller uses to set the delay honestly. */
  function thunder(dist) {
    if (!ready) return;
    var d = Math.max(0, Math.min(1, dist === undefined ? 0.5 : dist));
    var now = ctx.currentTime;
    var len = 1.4 + d * 4.2;

    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer(len + 0.4);
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    /* distance eats the high end -- that is the whole difference between a
     * crack and a rumble, and it is genuine physics, not taste */
    lp.frequency.value = 1800 - 1500 * d;
    lp.Q.value = 0.5;
    var g = ctx.createGain();
    var peak = 0.42 - 0.24 * d;

    if (d < 0.35) {
      /* close: the crack */
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(peak, now + 0.012);
      g.gain.exponentialRampToValueAtTime(peak * 0.30, now + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, now + len);
    } else {
      /* far: the roll, swelling in with no transient */
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(peak, now + 0.5 + d);
      g.gain.exponentialRampToValueAtTime(0.0001, now + len);
    }
    /* the low-frequency body you feel rather than hear */
    var sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(48 - 18 * d, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + len);
    var sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.exponentialRampToValueAtTime(peak * 0.55, now + 0.08 + d * 0.6);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + len);

    src.connect(lp); lp.connect(g); g.connect(master);
    sub.connect(sg); sg.connect(master);
    src.start(now); src.stop(now + len + 0.3);
    sub.start(now); sub.stop(now + len + 0.3);
  }

  /* FIRE, CRACKLING. Douglas: "we need crackling fire sfx on the rare fire
   * scenes."
   *
   * A fire is two sounds and they are not the same sound at different volumes:
   *
   *   THE ROAR is broadband and continuous -- combustion drawing air. Low,
   *   steady, and it is what you hear from a distance.
   *   THE CRACKLE is a train of sharp transients as material fails: sap
   *   boiling out of wood, plastic splitting, glass going. It is irregular
   *   and it is the half that makes it read as FIRE rather than as wind.
   *
   * So the roar is a filtered noise bed, and the crackle is genuine random
   * pops scheduled a few at a time. Building the crackle as filtered noise
   * with an LFO would give a pulsing hiss -- a crackle has to actually be
   * discrete events or the ear does not buy it.
   *
   * Distance rolls off the high end first, which is why a fire two hundred
   * metres away is a rumble and the same fire at ten metres is spitting. */
  function buildFire() {
    fire = { src: ctx.createBufferSource(), filt: ctx.createBiquadFilter(),
             gain: ctx.createGain(), crack: ctx.createGain(), next: 0 };
    fire.src.buffer = noiseBuffer(4);
    fire.src.loop = true;
    fire.filt.type = 'lowpass';
    fire.filt.frequency.value = 900;
    fire.filt.Q.value = 0.4;
    fire.gain.gain.value = 0;
    fire.src.connect(fire.filt);
    fire.filt.connect(fire.gain);
    fire.gain.connect(master);
    fire.crack.gain.value = 0;
    fire.crack.connect(master);
    fire.src.start();
  }

  /** on 0..1 (how big), near 0..1 (1 = right beside you). */
  function setFire(on, near) {
    if (!ready) return;
    if (!fire) buildFire();
    var I = Math.max(0, Math.min(1, on || 0));
    var N = Math.max(0, Math.min(1, near === undefined ? 0.5 : near));
    fire.gain.gain.setTargetAtTime(0.16 * I * (0.25 + 0.75 * N),
                                   ctx.currentTime, 0.35);
    /* distance eats the top: close fire spits, far fire rumbles */
    fire.filt.frequency.setTargetAtTime(420 + 1800 * N, ctx.currentTime, 0.4);
    fire.crack.gain.value = 0.5 * I * N * N;

    /* schedule a short burst of pops. Rate rises steeply as you close, so
     * the crackle arrives late and then all at once, which is how it happens. */
    var now = ctx.currentTime;
    if (I > 0.05 && now > fire.next) {
      var pops = 2 + ((Math.random() * 4) | 0);
      for (var i = 0; i < pops; i++) {
        var at = now + Math.random() * 0.5;
        var o = ctx.createBufferSource();
        o.buffer = noiseBuffer(0.09);
        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        /* each pop picks its own pitch -- a fire never ticks twice the same */
        bp.frequency.value = 900 + Math.random() * 3600 * (0.3 + N);
        bp.Q.value = 3 + Math.random() * 7;
        var g = ctx.createGain();
        var amp = fire.crack.gain.value * (0.25 + Math.random() * 0.75);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp), at + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05 + Math.random() * 0.09);
        o.connect(bp); bp.connect(g); g.connect(master);
        o.start(at); o.stop(at + 0.2);
      }
      fire.next = now + 0.35 + Math.random() * 0.5;
    }
  }

  /* THE KABOOM. Douglas: "the KABOOM of the car blowing up and stuff (and
   * variations)."
   *
   * Deliberately NOT the thunder envelope, which is what the fire scene was
   * borrowing. A fuel tank letting go and a lightning strike sound nothing
   * alike, and the difference is structural:
   *
   *   1. THE CRACK   the pressure front. Microseconds of attack, very bright,
   *                  and it is what makes you flinch.
   *   2. THE BODY    a low sub that drops in pitch as the fireball expands.
   *                  This is the part you feel.
   *   3. THE DEBRIS  a long ragged tail of things landing and burning, which
   *                  thunder does not have at all and which is most of what
   *                  says CAR rather than SKY.
   *
   * `size` 0..1 scales all three and moves the balance: a small one is mostly
   * crack, a big one is mostly body. Every parameter is redrawn per call, so
   * no two are the same -- same principle as the dispatch squelch. */
  /**
   * Kaboom with flavour variants.
   * flavor: fuel (default) | anfo | crack | whoosh | multi
   */
  /* the debris tail — high-band noise after the blast body, the tell that
   * says CAR rather than SKY (harness + ear both require it). */
  function explosion(size, near, flavor) {
    if (!ready) return;
    var S = Math.max(0, Math.min(1, size === undefined ? 0.6 : size));
    var N = Math.max(0.05, Math.min(1, near === undefined ? 0.8 : near));
    var fl = flavor || 'fuel';
    var now = ctx.currentTime;
    var vol = (0.30 + 0.40 * S) * N;

    var crackHi = 700, crackMul = 1.0, bodyF0 = 96, bodyMul = 1.0,
        debrisHi = 2600, debrisMul = 1.0, bodyLen = 0.9 + S * 1.1;
    if (fl === 'anfo') {
      crackHi = 400; crackMul = 0.85; bodyF0 = 70; bodyMul = 1.35;
      debrisHi = 1800; debrisMul = 1.4; bodyLen = 1.4 + S * 1.3;
    } else if (fl === 'crack') {
      crackHi = 1400; crackMul = 1.45; bodyF0 = 120; bodyMul = 0.55;
      debrisHi = 3200; debrisMul = 0.5; bodyLen = 0.45 + S * 0.4;
    } else if (fl === 'whoosh') {
      crackHi = 900; crackMul = 0.7; bodyF0 = 110; bodyMul = 0.9;
      debrisHi = 4000; debrisMul = 0.35; bodyLen = 0.7 + S * 0.5;
    } else if (fl === 'multi') {
      crackHi = 1100; crackMul = 0.6; bodyF0 = 100; bodyMul = 0.5;
      debrisHi = 2800; debrisMul = 0.7; bodyLen = 0.6;
    }

    var c = ctx.createBufferSource();
    c.buffer = noiseBuffer(0.5);
    var chp = ctx.createBiquadFilter();
    chp.type = 'highpass';
    chp.frequency.value = crackHi + Math.random() * 900 - S * 400;
    var cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.exponentialRampToValueAtTime(
      vol * (1.1 - 0.4 * S) * crackMul, now + 0.004);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16 + S * 0.2);
    c.connect(chp); chp.connect(cg); cg.connect(master);
    c.start(now); c.stop(now + 0.8);

    var b = ctx.createOscillator();
    b.type = 'sine';
    var f0 = bodyF0 - 40 * S + Math.random() * 26;
    b.frequency.setValueAtTime(f0, now);
    b.frequency.exponentialRampToValueAtTime(Math.max(18, f0 * 0.28),
                                             now + 0.5 + S * 0.7);
    var bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.exponentialRampToValueAtTime(vol * (0.6 + 0.7 * S) * bodyMul, now + 0.03);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + bodyLen);
    b.connect(bg); bg.connect(master);
    b.start(now); b.stop(now + bodyLen + 0.5);

    var d = ctx.createBufferSource();
    d.buffer = noiseBuffer(2.2);
    var dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.setValueAtTime(debrisHi, now);
    dlp.frequency.exponentialRampToValueAtTime(320, now + 1.6 + S);
    var dg = ctx.createGain();
    dg.gain.setValueAtTime(0.0001, now + 0.05);
    dg.gain.exponentialRampToValueAtTime(vol * 0.42 * debrisMul, now + 0.14);
    dg.gain.exponentialRampToValueAtTime(0.0001, now + 1.5 + S * 1.2);
    d.connect(dlp); dlp.connect(dg); dg.connect(master);
    d.start(now); d.stop(now + 3.0);

    if (fl === 'whoosh') {
      var wh = ctx.createBufferSource();
      wh.buffer = noiseBuffer(1.2);
      var whbp = ctx.createBiquadFilter();
      whbp.type = 'bandpass';
      whbp.frequency.setValueAtTime(1800, now);
      whbp.frequency.exponentialRampToValueAtTime(400, now + 0.8);
      whbp.Q.value = 0.7;
      var whg = ctx.createGain();
      whg.gain.setValueAtTime(0.0001, now);
      whg.gain.exponentialRampToValueAtTime(vol * 0.55, now + 0.04);
      whg.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      wh.connect(whbp); whbp.connect(whg); whg.connect(master);
      wh.start(now); wh.stop(now + 1.1);
    }

    if (fl === 'multi') {
      for (var pi = 0; pi < 4 + ((Math.random() * 4) | 0); pi++) {
        var at = now + 0.12 + pi * (0.08 + Math.random() * 0.14);
        var pc = ctx.createBufferSource();
        pc.buffer = noiseBuffer(0.15);
        var php = ctx.createBiquadFilter();
        php.type = 'highpass';
        php.frequency.value = 1200 + Math.random() * 2400;
        var pg = ctx.createGain();
        var pamp = vol * (0.25 + Math.random() * 0.45);
        pg.gain.setValueAtTime(0.0001, at);
        pg.gain.exponentialRampToValueAtTime(pamp, at + 0.003);
        pg.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
        pc.connect(php); php.connect(pg); pg.connect(master);
        pc.start(at); pc.stop(at + 0.15);
      }
    }
  }

  /* Gas cloud release — long pressure hiss + soft valve thump, no kaboom body. */
  function miasmaHiss(size, near) {
    if (!ready) return;
    var S = Math.max(0, Math.min(1, size === undefined ? 0.5 : size));
    var N = Math.max(0.05, Math.min(1, near === undefined ? 0.7 : near));
    var now = ctx.currentTime;
    var vol = (0.18 + 0.28 * S) * N;
    var h = ctx.createBufferSource();
    h.buffer = noiseBuffer(2.8);
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900 + Math.random() * 400, now);
    bp.frequency.exponentialRampToValueAtTime(280, now + 1.8);
    bp.Q.value = 0.55;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.08);
    g.gain.exponentialRampToValueAtTime(vol * 0.55, now + 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
    h.connect(bp); bp.connect(g); g.connect(master);
    h.start(now); h.stop(now + 2.8);
    var o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(55, now);
    o.frequency.exponentialRampToValueAtTime(28, now + 0.5);
    var og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.exponentialRampToValueAtTime(vol * 0.4, now + 0.02);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    o.connect(og); og.connect(master);
    o.start(now); o.stop(now + 0.7);
  }

  /* "WHOA" — the bystanders, in several voices at once.
   *
   * Douglas: "maybe a digitized human speech WHOA in multiple parallel voices
   * on the KABOOM."
   *
   * There is no room in the zip for voice samples and no microphone in this
   * pipeline, so it is SYNTHESISED the way speech synthesisers did it before
   * sampling was affordable: a buzzing glottal source pushed through a small
   * bank of resonant filters set to the formants of the vowel you want. That
   * is the whole trick behind every 1980s speech chip, and it is why they all
   * sound slightly like they are shouting through a tube -- which is exactly
   * the register this wants.
   *
   * "WHOA" is a DIPHTHONG: it starts near /w-o/ and glides to /a/, so the
   * formants have to MOVE. Holding them still gives a flat "aww" that reads as
   * a groan. The glide is the word.
   *
   *   F1 climbs   ~320 -> ~700 Hz   (the mouth opening)
   *   F2 climbs   ~640 -> ~1120 Hz  (the tongue coming forward)
   *   F3 sits     ~2500 Hz          (roughly fixed, gives it a throat)
   *
   * Several voices at once, each with its own pitch, its own start delay and
   * its own rate of glide -- because a crowd is never in unison, and the
   * slight disagreement is the entire reason it sounds like PEOPLE rather
   * than a chord. Male and female ranges are both represented by scaling the
   * whole formant set, which is close enough to how vocal-tract length
   * actually works to be convincing.
   */
  function whoa(voices, gain) {
    if (!ready) return;
    var n = voices || (3 + ((Math.random() * 3) | 0));
    var vol = (gain === undefined ? 0.11 : gain);
    var now = ctx.currentTime;

    for (var v = 0; v < n; v++) {
      /* each voice: its own body size, pitch, entrance and pace */
      var femaleish = Math.random() < 0.45;
      var scale = femaleish ? 1.16 + Math.random() * 0.12
                            : 0.90 + Math.random() * 0.12;
      var f0 = (femaleish ? 168 : 104) * (0.9 + Math.random() * 0.25);
      var t0 = now + Math.random() * 0.22;         // nobody starts together
      var len = 0.52 + Math.random() * 0.34;
      var glide = 0.32 + Math.random() * 0.22;     // where the vowel turns

      /* the glottal source: a sawtooth is a fair stand-in for a vocal fold,
       * and it carries the harmonics the formants need something to filter */
      var src = ctx.createOscillator();
      src.type = 'sawtooth';
      src.frequency.setValueAtTime(f0 * 0.92, t0);
      src.frequency.linearRampToValueAtTime(f0 * 1.06, t0 + glide);
      /* the fall at the end is what makes it an exclamation rather than a
       * note -- pitch drops as breath runs out */
      src.frequency.linearRampToValueAtTime(f0 * 0.74, t0 + len);

      var out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, t0);
      out.gain.exponentialRampToValueAtTime(vol, t0 + 0.07);
      out.gain.setValueAtTime(vol, t0 + len * 0.55);
      out.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      out.connect(master);

      /* THE FORMANT BANK. Three resonances, and the first two move. */
      var F = [[320, 700, 11], [640, 1120, 9], [2500, 2500, 7]];
      for (var k = 0; k < F.length; k++) {
        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = F[k][2];
        bp.frequency.setValueAtTime(F[k][0] * scale, t0);
        bp.frequency.linearRampToValueAtTime(F[k][1] * scale, t0 + glide);
        bp.frequency.setValueAtTime(F[k][1] * scale, t0 + glide);
        var fg = ctx.createGain();
        /* upper formants carry less energy, as they do in a real tract */
        fg.gain.value = k === 0 ? 1.0 : (k === 1 ? 0.62 : 0.28);
        src.connect(bp); bp.connect(fg); fg.connect(out);
      }

      /* a breath of noise on the leading W, which is what stops it sounding
       * like an organ note */
      var br = ctx.createBufferSource();
      br.buffer = noiseBuffer(0.3);
      var bhp = ctx.createBiquadFilter();
      bhp.type = 'bandpass';
      bhp.frequency.value = 900 * scale;
      bhp.Q.value = 1.2;
      var bg2 = ctx.createGain();
      bg2.gain.setValueAtTime(0.0001, t0);
      bg2.gain.exponentialRampToValueAtTime(vol * 0.5, t0 + 0.03);
      bg2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
      br.connect(bhp); bhp.connect(bg2); bg2.connect(master);
      br.start(t0); br.stop(t0 + 0.3);

      src.start(t0);
      src.stop(t0 + len + 0.1);
    }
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

  /**
   * CHECKPOINT — the Namco triple beep.
   *
   * Real arcade count (period racing cabinets):
   *   • Pole Position / Final Lap family: the iconic cabinet beeps people
   *     remember are a TRIPLE pulse (beep · beep · beep). Attract / start
   *     cadence is three shorts then a hold; mid-run time-extend cues in
   *     the same Namco lineage read as three discrete hits — not one,
   *     not two.
   *   • OutRun’s stage-end “TIME EXTENDED” is a longer multi-blip flourish
   *     (often written “beep beep beep beep beep”); too long for dense
   *     milepost checkpoints, so we take the Namco triple, not the Sega five.
   *
   * Synth: layered partials (square + triangle octave + detuned sine), a
   * bandpass body that slides, a metallic ring, and a soft noise tick.
   * Three equal-spaced ascending notes, panned L → C → R, with a very
   * light stereo slap so the count stays clearly three (no phantom echo
   * fourth). Entirely WebAudio, no samples.
   */
  function checkpoint() {
    if (!ready) return;
    var t0 = ctx.currentTime;
    var hasPan = !!ctx.createStereoPanner;
    var hasDelay = !!ctx.createDelay;

    /* dry-led bus + thin cabinet width — wet stays low so echoes never
     * register as extra beeps (the earlier slap made a 2-note cue read muddy) */
    var bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(master);
    if (hasDelay) {
      var dL = ctx.createDelay(0.05), dR = ctx.createDelay(0.05);
      dL.delayTime.value = 0.011;
      dR.delayTime.value = 0.016;
      var gL = ctx.createGain(), gR = ctx.createGain();
      gL.gain.value = 0.10; gR.gain.value = 0.08;
      var pL = ctx.createStereoPanner(), pR = ctx.createStereoPanner();
      pL.pan.value = -0.75; pR.pan.value = 0.75;
      bus.connect(dL); dL.connect(gL); gL.connect(pL); pL.connect(master);
      bus.connect(dR); dR.connect(gR); gR.connect(pR); pR.connect(master);
    }

    function namcoBeep(t, freq, dur, pan) {
      var dest = bus;
      if (hasPan) {
        var panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(pan, t);
        panner.connect(bus);
        dest = panner;
      }

      /* body filter — resonant band that drops a little (digital “snap”) */
      var filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.Q.value = 5.2;
      filt.frequency.setValueAtTime(freq * 1.85, t);
      filt.frequency.exponentialRampToValueAtTime(freq * 1.05, t + dur * 0.85);

      var g = ctx.createGain();
      /* hard arcade attack, short sustain, clean decay */
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.28, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.14, t + 0.032);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      /* partial 1: square fundamental (the Namco “digital” edge) */
      var o1 = ctx.createOscillator();
      o1.type = 'square';
      o1.frequency.setValueAtTime(freq, t);
      var g1 = ctx.createGain(); g1.gain.value = 0.48;
      o1.connect(g1); g1.connect(filt);

      /* partial 2: triangle octave — body without harshness */
      var o2 = ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(freq * 2.0, t);
      var g2 = ctx.createGain(); g2.gain.value = 0.32;
      o2.connect(g2); g2.connect(filt);

      /* partial 3: slightly detuned sine — thickness even mono */
      var o3 = ctx.createOscillator();
      o3.type = 'sine';
      o3.frequency.setValueAtTime(freq * 1.004, t);
      var g3 = ctx.createGain(); g3.gain.value = 0.22;
      o3.connect(g3); g3.connect(filt);

      /* partial 4: fifth (arcade colour without full FM graph) */
      var o4 = ctx.createOscillator();
      o4.type = 'sine';
      o4.frequency.setValueAtTime(freq * 1.498, t);
      var g4 = ctx.createGain(); g4.gain.value = 0.12;
      o4.connect(g4); g4.connect(filt);

      filt.connect(g);

      /* metallic ring — short high sine, cabinet-speaker snap */
      var ring = ctx.createOscillator();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(freq * 4.05, t);
      ring.frequency.exponentialRampToValueAtTime(freq * 3.2, t + 0.05);
      var rg = ctx.createGain();
      rg.gain.setValueAtTime(0.0001, t);
      rg.gain.exponentialRampToValueAtTime(0.09, t + 0.004);
      rg.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      ring.connect(rg); rg.connect(dest);

      /* soft noise tick on the attack */
      var ns = ctx.createBufferSource();
      ns.buffer = noiseBuffer(0.04);
      var nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = 3200;
      nf.Q.value = 1.4;
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.055, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
      ns.connect(nf); nf.connect(ng); ng.connect(dest);

      g.connect(dest);

      o1.start(t); o2.start(t); o3.start(t); o4.start(t);
      ring.start(t); ns.start(t);
      var stopAt = t + dur + 0.03;
      o1.stop(stopAt); o2.stop(stopAt); o3.stop(stopAt); o4.stop(stopAt);
      ring.stop(stopAt); ns.stop(stopAt);
    }

    /* beep · beep · beep — three equal hits, ascending (Namco triple).
     * Interval ~110 ms so each is counted cleanly at speed. */
    var gap = 0.110;
    var hit = 0.088;
    namcoBeep(t0,             880.0,  hit,       -0.48);  /* A5  */
    namcoBeep(t0 + gap,      1108.7,  hit,        0.00);  /* C#6 */
    namcoBeep(t0 + gap * 2,  1318.5,  hit + 0.02, 0.48);  /* E6  slightly longer */
  }
  /* ---- HANNEGAN RUN (2026-09-18): the road-combat sound set --------------
   * Original WebAudio synthesis in the game's own 8-bit-adjacent grammar; no
   * samples, nothing lifted. Each is short and sits under the engine bed.
   *   combatTracer   the interdiction team's tracer: a falling square zip
   *   combatRam      a bandit ram: low thud + metal ring, sized by severity
   *   combatWreck    a bandit breaking up: the game's explosion() grammar
   *   combatPickup   a pickup taken: rising three-note chime
   *   combatFire     a pickup fired, voiced by its kind (shove/emp/lance...)
   *   combatShove    the siren pulse: two-tone sweep with a chorus edge
   *   combatShelf    a bandit going over the creek side: whoosh + fading knock */
  function combatTracer(near) {
    if (!ready) return;
    var t0 = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(1900, t0); o.frequency.exponentialRampToValueAtTime(420, t0 + 0.09);
    g.gain.setValueAtTime(0.06 * (near == null ? 1 : near), t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.13);
  }
  function combatRam(sev) {
    if (!ready) return;
    var S = Math.max(0.1, Math.min(1, sev || 0.4)), t0 = ctx.currentTime;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(90, t0); o.frequency.exponentialRampToValueAtTime(38, t0 + 0.25);
    g.gain.setValueAtTime(0.22 * S, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.32);
    var r = ctx.createOscillator(), rg = ctx.createGain();
    r.type = 'square'; r.frequency.setValueAtTime(1320, t0 + 0.01); r.frequency.exponentialRampToValueAtTime(880, t0 + 0.4);
    rg.gain.setValueAtTime(0.05 * S, t0 + 0.01); rg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
    r.connect(rg); rg.connect(master); r.start(t0 + 0.01); r.stop(t0 + 0.47);
    var n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.2); var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.12 * S, t0); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
    n.connect(ng); ng.connect(master); n.start(t0); n.stop(t0 + 0.2);
  }
  function combatWreck(size) { explosion(Math.min(1, 0.35 + (size || 1) * 0.15), 0.85, 'crack'); }
  function combatPickup() {
    if (!ready) return;
    var t0 = ctx.currentTime, f = [784, 1046, 1568];
    for (var i = 0; i < 3; i++) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i === 2 ? 'triangle' : 'square'; o.frequency.value = f[i];
      g.gain.setValueAtTime(0.0001, t0 + i * 0.07); g.gain.exponentialRampToValueAtTime(0.09, t0 + i * 0.07 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.07 + 0.11);
      o.connect(g); g.connect(master); o.start(t0 + i * 0.07); o.stop(t0 + i * 0.07 + 0.13);
    }
  }
  function combatFire(kind) {
    if (!ready) return;
    var t0 = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    var f0 = 300, f1 = 80, type = 'sawtooth', dur = 0.35, vol = 0.12;
    switch (kind) {
      case 'shove':   f0 = 520; f1 = 700; type = 'square'; dur = 0.5; vol = 0.10; break;
      case 'patch':   f0 = 240; f1 = 60; type = 'triangle'; dur = 0.25; break;
      case 'flare':   f0 = 1800; f1 = 2600; type = 'sine'; dur = 0.6; vol = 0.08; break;
      case 'stall':   f0 = 60; f1 = 2400; type = 'sawtooth'; dur = 0.45; vol = 0.10; break;
      case 'net':     f0 = 900; f1 = 140; type = 'square'; dur = 0.3; break;
      case 'shield':  f0 = 440; f1 = 880; type = 'triangle'; dur = 0.8; vol = 0.09; break;
      case 'dilate':  f0 = 660; f1 = 110; type = 'sine'; dur = 1.2; vol = 0.10; break;
      case 'lance':   f0 = 2200; f1 = 300; type = 'sawtooth'; dur = 0.4; vol = 0.11; break;
      case 'swarm':   f0 = 180; f1 = 260; type = 'square'; dur = 0.9; vol = 0.06; break;
      case 'decoy':   f0 = 1200; f1 = 1200; type = 'sine'; dur = 0.7; vol = 0.07; break;
      case 'predict': f0 = 3000; f1 = 400; type = 'square'; dur = 0.5; vol = 0.07; break;
      case 'wake':    f0 = 70; f1 = 40; type = 'triangle'; dur = 1.0; vol = 0.14; break;
      case 'curtain': f0 = 160; f1 = 1600; type = 'sawtooth'; dur = 0.9; vol = 0.10; break;
    }
    o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function combatShove() {
    if (!ready) return;
    var t0 = ctx.currentTime;
    for (var i = 0; i < 2; i++) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(i ? 620 : 466, t0); o.frequency.linearRampToValueAtTime(i ? 740 : 560, t0 + 0.35);
      o.detune.value = i ? 8 : -8;
      g.gain.setValueAtTime(0.07, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.42);
    }
  }
  function combatShelf() {
    if (!ready) return;
    var t0 = ctx.currentTime, n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.7);
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(1800, t0); f.frequency.exponentialRampToValueAtTime(200, t0 + 0.7);
    var g = ctx.createGain(); g.gain.setValueAtTime(0.14, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
    n.connect(f); f.connect(g); g.connect(master); n.start(t0); n.stop(t0 + 0.72);
    blip(140, 0.18, 'triangle', 0.08);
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

  /* Cut the engine and road beds.
   *
   * drive() sets its gains with setTargetAtTime, so the last value simply
   * holds when the frame loop stops calling it — the engine kept idling under
   * the results and the score table forever. Douglas wanted it gone once the
   * run is genuinely over; this is the off switch. The siren has its own. */
  function silence() {
    if (fire) { fire.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
                fire.crack.gain.value = 0; }
    if (rotor) rotor.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    if (overhead) overhead.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
    if (rain) {
      rain.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      rain.pGain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    }
    if (squeal) squeal.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    if (!ready) return;
    engine.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    road.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    setSiren(false);
  }

  function setVolume(v) { if (master) master.gain.value = v; }
  function unlock() { if (ctx && ctx.state === 'suspended') ctx.resume(); }

  /* --- the squelch ---------------------------------------------------------
   *
   * Douglas: "a generic WRHSERSERPZZP squelch digitized static noise, and
   * let's give it decent pitch variation so it's almost never the same
   * sounding."
   *
   * A real squelch tail is the noise floor of an FM receiver briefly let
   * through as the carrier drops -- a hard burst of band-limited hiss that
   * dies almost instantly. It is not white noise: the radio's own IF filter
   * shapes it, which is why every set has its own voice.
   *
   * So this is filtered noise through a bandpass with a resonant peak, and
   * EVERY parameter is drawn fresh per call:
   *
   *   centre     900-3200 Hz     which "radio" it sounds like
   *   Q          1.6-7.5         how nasal and how peaked
   *   sweep      +/- 45%         the peak slides during the burst, which is
   *                              the single thing that stops repeats sounding
   *                              identical -- a static burst on a fixed filter
   *                              is instantly recognisable as the same sample
   *   length     70-190 ms
   *   crackle    0-2 extra micro-bursts, so some are WRSH and some WRHSERSERPZZP
   *
   * `era` band-limits it further: a 1950s AM set is narrow and hissy, a modern
   * trunked digital system is clean with almost no tail at all.
   */
  function squelch(era, gain) {
    if (!init()) return;
    var t = ctx.currentTime;
    var vol = (gain === undefined ? 0.5 : gain);

    /* older radios are narrower and noisier; the 2020s barely hiss */
    var age = era === undefined ? 0.5
            : Math.max(0, Math.min(1, (2020 - era) / 70));

    var bursts = 1 + ((Math.random() * 2.2) | 0);      // 1..3
    var at = 0;

    for (var i = 0; i < bursts; i++) {
      var len = (0.07 + Math.random() * 0.12) * (i ? 0.45 : 1.0);
      var centre = 900 + Math.random() * 2300 - age * 500;
      var q = 1.6 + Math.random() * 5.9 + age * 2.0;
      var sweep = 1 + (Math.random() - 0.5) * 0.9;     // +/-45%

      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer(len + 0.02);

      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(Math.max(180, centre), t + at);
      bp.frequency.exponentialRampToValueAtTime(
        Math.max(180, centre * sweep), t + at + len);
      bp.Q.value = q;

      /* a second, gentler stage: real receivers roll off hard up top and this
       * is what keeps it sounding like a speaker rather than like noise */
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 4200 - age * 2100;

      var g = ctx.createGain();
      /* hard attack, fast decay -- the shape of the thing */
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.exponentialRampToValueAtTime(
        vol * (0.55 + Math.random() * 0.45) * (i ? 0.6 : 1.0), t + at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + len);

      src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(master);
      src.start(t + at);
      src.stop(t + at + len + 0.02);

      /* the gap between bursts is what makes WRHSERSERPZZP rather than a hiss */
      at += len + 0.012 + Math.random() * 0.045;
    }

    /* modern trunked radios open with a short two-tone alert instead of a
     * tail; period sets just crackle */
    if (age < 0.25) {
      for (var k = 0; k < 2; k++) {
        var o = ctx.createOscillator(), og = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = k ? 1050 : 800;
        og.gain.setValueAtTime(0.0001, t + k * 0.09);
        og.gain.exponentialRampToValueAtTime(vol * 0.22, t + k * 0.09 + 0.01);
        og.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.09 + 0.085);
        o.connect(og); og.connect(master);
        o.start(t + k * 0.09); o.stop(t + k * 0.09 + 0.10);
      }
    }
  }

  global.AidSfx = {
    setRain: setRain, setSqueal: setSqueal, setRotor: setRotor, setOverhead: setOverhead,
    setFire: setFire, explosion: explosion, miasmaHiss: miasmaHiss, whoa: whoa,
    thunder: thunder,
    init: init, drive: drive, setSiren: setSiren, checkpoint: checkpoint,
    menu: menu, confirm: confirm, crash: crash, monitor: monitor,
    combatTracer: combatTracer, combatRam: combatRam, combatWreck: combatWreck, combatPickup: combatPickup,
    combatFire: combatFire, combatShove: combatShove, combatShelf: combatShelf,
    silence: silence, setVolume: setVolume, unlock: unlock,
    squelch: squelch,
    get ready() { return ready; }
  };
})(window);
