/* ============================================================================
 * aircraft.js -- what is overhead, and why it is there
 * ============================================================================
 *
 * Douglas: "give us ambient commercial airliners flying around at the
 * appropriate frequencies and aircraft models for the eras at the proper
 * heights with proper performance characteristics, and other aircraft types
 * right on down to people flying around in little Ultralights."
 *
 * THE SKY OVER THIS CORRIDOR IS GENUINELY BUSY, and that is the justification
 * for the whole file. Whatcom County sits under the approach and departure
 * structure for two international airports -- Vancouver to the north and
 * Seattle to the south -- with Bellingham's own field in the middle of the
 * map, Abbotsford just over the line, and a floatplane harbour on the bay. On
 * a clear day you can stand on the Mount Baker Highway and see all of it at
 * once: a contrail at altitude, a regional turboprop letting down, and
 * somebody's Cessna doing circuits.
 *
 * FREQUENCY IS THE HARD PART AND IT IS WHERE THIS KIND OF THING USUALLY GOES
 * WRONG. Put a visible aircraft up every ten seconds and the sky reads as a
 * flight-sim demo. The right answer is that airliners are almost always there
 * but almost never noticeable, and the low, slow, interesting stuff is rare
 * and worth looking up for. So each type carries its own rate, and the rates
 * differ by two orders of magnitude between an airliner at cruise and an
 * ultralight.
 *
 * EVERY TYPE IS AN ARCHETYPE. No liveries, no registrations, no operator
 * marks -- the same rule the road vehicles hold to.
 *
 * PERFORMANCE IS REAL, because it is what makes them read correctly: a jet at
 * cruise crosses the window slowly despite doing 500 mph, because it is seven
 * miles up; an ultralight at 300 feet doing 45 mph crosses it fast. Getting
 * that relationship right is most of the effect, and it comes free if the
 * altitudes and speeds are honest.
 */
(function (global) {
  'use strict';

  var T = null;

  /* ---- THE TYPES ---------------------------------------------------------
   *
   *   alt      typical altitude overhead, metres
   *   kts      true airspeed
   *   span     wingspan, metres -- what actually sets apparent size
   *   from/to  the years the type is plausible in this sky
   *   per      expected sightings per MINUTE of driving. These are the numbers
   *            that decide whether the sky feels right, and they are
   *            deliberately small.
   */
  var TYPES = [
    /* AIRLINERS. Overhead almost continuously, but at 10-11 km they are a
     * slow-moving speck with a contrail and most people never look. The jet
     * age arrives here about 1959; before that it is piston airliners lower
     * and slower and noisier. */
    { id: 'jet_cruise', alt: 10400, kts: 470, span: 55, from: 1959, to: 2100,
      per: 0.42, form: 'jet', trail: 1 },
    { id: 'prop_liner', alt: 5200, kts: 260, span: 38, from: 1930, to: 1968,
      per: 0.30, form: 'propliner' },
    /* ARRIVALS AND DEPARTURES. Lower, and on a track -- the Vancouver and
     * Seattle flows both cross this county. Gear and flaps out, which is what
     * makes a low airliner unmistakable. */
    { id: 'jet_approach', alt: 2600, kts: 220, span: 34, from: 1962, to: 2100,
      per: 0.16, form: 'jet', gear: 1 },
    /* REGIONAL TURBOPROPS. Bellingham and Abbotsford both work them, and they
     * are lower and slower than anything jet. */
    { id: 'turboprop', alt: 3400, kts: 240, span: 27, from: 1955, to: 2100,
      per: 0.13, form: 'twinprop' },
    /* GENERAL AVIATION. The commonest thing you will actually SEE properly:
     * a high-wing single out of Bellingham on a clear afternoon. */
    { id: 'ga_single', alt: 1200, kts: 110, span: 11, from: 1930, to: 2100,
      per: 0.22, form: 'highwing' },
    /* FLOATPLANE. The harbour runs, low over the water and the flats. */
    { id: 'floatplane', alt: 700, kts: 105, span: 13, from: 1935, to: 2100,
      per: 0.06, form: 'floats' },
    /* AG AIRCRAFT. Over the Skagit and Nooksack flats, low, and only in
     * season -- which the month gate handles. */
    { id: 'ag_plane', alt: 120, kts: 120, span: 15, from: 1950, to: 2100,
      per: 0.05, form: 'agplane', lowland: 1, months: [4, 5, 6, 7, 8] },
    /* GLIDERS, on the foothill thermals on a summer afternoon. */
    { id: 'glider', alt: 1800, kts: 55, span: 16, from: 1950, to: 2100,
      per: 0.04, form: 'glider', months: [5, 6, 7, 8, 9] },
    /* ULTRALIGHTS, which Douglas asked for by name. Low, slow, and flown in
     * the calm air at the ends of the day -- which is a real constraint, not
     * a flavour note: they cannot handle wind or thermal turbulence. */
    { id: 'ultralight', alt: 260, kts: 45, span: 10, from: 1978, to: 2100,
      per: 0.05, form: 'ultralight', calm: 1 },
    /* HELICOPTERS. Not the player's -- news, medical, utility patrol. */
    { id: 'helo', alt: 500, kts: 120, span: 12, from: 1950, to: 2100,
      per: 0.07, form: 'helo' },

    /* ---- CANADIAN / PNW MILITARY (coastal stages only) --------------------
     *
     * Douglas: San Juans and Victoria waters should carry a BUNCH of military
     * traffic you would not normally see — CF-18s and earlier jets per decade,
     * plus denser than-peacetime flyovers. Silhouettes only; no roundels.
     *
     * `coastal: 1` — spawn only when the track is on the sound / strait
     * (render3d gates). Rates are intentionally high for game colour. */
    /* CF-100 era / Sabre class — early Cold War interceptors */
    { id: 'fighter_sabre', alt: 2400, kts: 380, span: 11.3, from: 1951, to: 1968,
      per: 0.22, form: 'fighter', military: 1, coastal: 1 },
    /* CF-104 Starfighter — 1960s–80s needle interceptor */
    { id: 'fighter_cf104', alt: 3600, kts: 480, span: 6.7, from: 1962, to: 1986,
      per: 0.18, form: 'fighter_needle', military: 1, coastal: 1 },
    /* CF-5 Freedom Fighter — twin-engine light fighter */
    { id: 'fighter_cf5', alt: 2800, kts: 400, span: 8.1, from: 1968, to: 1995,
      per: 0.16, form: 'fighter', military: 1, coastal: 1 },
    /* CF-18 Hornet — 1982+ primary fighter, still flying */
    { id: 'fighter_cf18', alt: 3000, kts: 450, span: 12.3, from: 1982, to: 2100,
      per: 0.28, form: 'fighter_twin', military: 1, coastal: 1 },
    /* Pair of fighters on a low practice pass — denser "military traffic" */
    { id: 'fighter_pair_low', alt: 900, kts: 360, span: 11, from: 1955, to: 2100,
      per: 0.12, form: 'fighter', military: 1, coastal: 1, low: 1 },
    /* CP-140 Aurora class maritime patrol (P-3 silhouette) */
    { id: 'patrol_aurora', alt: 1600, kts: 280, span: 30, from: 1980, to: 2100,
      per: 0.10, form: 'twinprop', military: 1, coastal: 1 },
    /* Argus / Neptune class maritime patrol earlier decades */
    { id: 'patrol_argus', alt: 1400, kts: 240, span: 34, from: 1957, to: 1982,
      per: 0.09, form: 'propliner', military: 1, coastal: 1 },
    /* Sea King / maritime helo low over the strait */
    { id: 'helo_navy', alt: 280, kts: 110, span: 16, from: 1963, to: 2018,
      per: 0.14, form: 'helo_mil', military: 1, coastal: 1, mil_helo: 1 },

    /* ---- MILITARY HELICOPTERS (coast + inland corridors) -----------------
     *
     * Douglas: various military helicopters should fly around too — not only
     * the strait. Utility and attack silhouettes, era-gated, no marks.
     * `mil_helo: 1` opens coastal + Cascades / valley stages (not coastal-only). */
    { id: 'helo_mil_utility', alt: 380, kts: 115, span: 14.5, from: 1958, to: 2100,
      per: 0.14, form: 'helo_mil', military: 1, mil_helo: 1 },
    { id: 'helo_mil_attack', alt: 320, kts: 135, span: 13.5, from: 1967, to: 2100,
      per: 0.09, form: 'helo_attack', military: 1, mil_helo: 1 },
    { id: 'helo_mil_heavy', alt: 450, kts: 130, span: 18, from: 1962, to: 2100,
      per: 0.07, form: 'helo_tandem', military: 1, mil_helo: 1 },

    /* ---- LOST-HIKER SAR (mountains WA + BC) — somebody else's call --------
     *
     * Same spirit as unrelated police pursuits: not your dispatch, not your
     * patient. County / provincial / military SAR working a lost-hiker
     * search over the Cascades and BC ranges. Slow orbit / grid search.
     * `sar: 1` + `mountain: 1` — baker / FS spurs / SR-9 / BC corridors. */
    { id: 'helo_sar', alt: 260, kts: 80, span: 14, from: 1955, to: 2100,
      per: 0.22, form: 'helo_sar', sar: 1, mountain: 1 },
    { id: 'helo_sar_tandem', alt: 300, kts: 90, span: 17, from: 1963, to: 2008,
      per: 0.12, form: 'helo_sar_tandem', sar: 1, mountain: 1 },

    /* ---- WHIDBEY A-6 INTRUDER — POWERHOUSE HILL PRACTICE (NO ORDNANCE) --
     *
     * Douglas: 1970s A-6s from NAS Whidbey ran practice attack runs on the
     * Nooksack Power Plant constantly (Vietnam era); stepfather: routine to
     * see them. Extend into the 1960s selector. They do NOT drop ordinance.
     *
     * The attack path is drawn by the 55 kV H-frame corridor (pole A/B) rising
     * from the plant across MP 40.0 up the cliff — render3d aims jets along
     * that line. Inland only (baker_stjoe). Archetype — no BuNo / marks. */
    { id: 'a6_intruder', alt: 420, kts: 340, span: 16.2, from: 1960, to: 1979,
      per: 0.55, form: 'intruder', military: 1, attack_run: 1,
      target: 'nooksack_powerhouse' }
  ];

  function mat(c) {
    return new T.MeshLambertMaterial({ color: c, flatShading: true });
  }

  /* One airframe. Deliberately simple: at the ranges these are seen, the
   * SILHOUETTE is the whole identity -- wing position, engine count, tail
   * shape -- and anything finer is invisible. A jet at 10 km subtends less
   * than a tenth of a degree. */
  function build(form, span) {
    var g = new T.Group();
    var body = mat(0xd8dade), dark = mat(0x5a6068);
    var L = span * 0.92;

    if (form === 'intruder') {
      /* A-6 Intruder archetype: fat mid-wing twin jet, side-by-side canopy
       * hump, single fin, modest sweep — all-weather attack silhouette, not
       * a skinny fighter. Navy grey, no marks. */
      var iGrey = mat(0x6a7278), iDark = mat(0x2e3438);
      var iL = span * 0.95;
      var fusI = new T.Mesh(
        new T.CylinderGeometry(span * 0.09, span * 0.055, iL, 7), iGrey);
      fusI.rotation.z = Math.PI / 2;
      g.add(fusI);
      /* bulbous side-by-side canopy */
      var can = new T.Mesh(
        new T.SphereGeometry(span * 0.11, 6, 5, 0, Math.PI * 2, 0, Math.PI * 0.55),
        iDark);
      can.position.set(iL * 0.18, span * 0.06, 0);
      can.scale.set(1.15, 0.85, 1.35);
      g.add(can);
      /* mid wing, mild sweep */
      var wingI = new T.Mesh(
        new T.BoxGeometry(span * 0.28, span * 0.022, span), iGrey);
      wingI.position.set(-iL * 0.02, -span * 0.01, 0);
      wingI.rotation.y = 0.22;
      g.add(wingI);
      /* twin under-wing root engine pods */
      for (var ie = -1; ie <= 1; ie += 2) {
        var eng = new T.Mesh(
          new T.CylinderGeometry(span * 0.055, span * 0.048, span * 0.32, 6),
          iDark);
        eng.rotation.z = Math.PI / 2;
        eng.position.set(-iL * 0.02, -span * 0.05, ie * span * 0.14);
        g.add(eng);
      }
      /* single tall fin */
      var finI = new T.Mesh(
        new T.BoxGeometry(span * 0.20, span * 0.30, span * 0.016), iGrey);
      finI.position.set(-iL * 0.40, span * 0.14, 0);
      g.add(finI);
      /* wingtip tanks — classic Intruder look from the ground */
      for (var it = -1; it <= 1; it += 2) {
        var tank = new T.Mesh(
          new T.CylinderGeometry(span * 0.03, span * 0.022, span * 0.22, 5),
          iDark);
        tank.rotation.z = Math.PI / 2;
        tank.position.set(-iL * 0.02, -span * 0.01, it * span * 0.48);
        g.add(tank);
      }
    } else if (form === 'fighter' || form === 'fighter_twin' || form === 'fighter_needle') {
      /* Fighter silhouette: slender fuse, swept or needle wing, single fin.
       * Grey-green so it reads military without roundels. */
      var fGrey = mat(0x7a8288), fDark = mat(0x3a4046);
      var fL = span * 1.05;
      var fuseR = form === 'fighter_needle' ? span * 0.055 : span * 0.07;
      var fusF = new T.Mesh(new T.CylinderGeometry(fuseR, fuseR * 0.55, fL, 6),
                            fGrey);
      fusF.rotation.z = Math.PI / 2;
      g.add(fusF);
      /* nose cone */
      var nose = new T.Mesh(new T.CylinderGeometry(fuseR * 0.35, fuseR,
                                                   span * 0.18, 6), fDark);
      nose.rotation.z = Math.PI / 2;
      nose.position.x = fL * 0.48;
      g.add(nose);
      /* wing */
      var wingSpan = form === 'fighter_needle' ? span * 0.85 : span;
      var wingSweep = form === 'fighter_needle' ? 0.55 : 0.38;
      var wingF = new T.Mesh(
        new T.BoxGeometry(span * 0.22, span * 0.018, wingSpan), fGrey);
      wingF.position.x = -fL * 0.02;
      wingF.rotation.y = wingSweep;
      g.add(wingF);
      /* twin verticals on twin-engine class; single on others */
      if (form === 'fighter_twin') {
        for (var fv = -1; fv <= 1; fv += 2) {
          var finT = new T.Mesh(
            new T.BoxGeometry(span * 0.14, span * 0.22, span * 0.012), fGrey);
          finT.position.set(-fL * 0.40, span * 0.12, fv * span * 0.12);
          g.add(finT);
        }
        /* under-fuselage intake lumps */
        for (var fe = -1; fe <= 1; fe += 2) {
          var podF = new T.Mesh(
            new T.CylinderGeometry(span * 0.04, span * 0.04, span * 0.28, 6),
            fDark);
          podF.rotation.z = Math.PI / 2;
          podF.position.set(-fL * 0.05, -span * 0.04, fe * span * 0.08);
          g.add(podF);
        }
      } else {
        var finF = new T.Mesh(
          new T.BoxGeometry(span * 0.18, span * 0.26, span * 0.014), fGrey);
        finF.position.set(-fL * 0.42, span * 0.13, 0);
        g.add(finF);
      }
      /* tip tanks / wing tanks on earlier types */
      if (form === 'fighter') {
        for (var ft = -1; ft <= 1; ft += 2) {
          var tip = new T.Mesh(
            new T.CylinderGeometry(span * 0.025, span * 0.02, span * 0.16, 5),
            fDark);
          tip.rotation.z = Math.PI / 2;
          tip.position.set(0, 0, ft * wingSpan * 0.48);
          g.add(tip);
        }
      }
    } else if (form === 'jet' || form === 'propliner') {
      var fus = new T.Mesh(new T.CylinderGeometry(span * 0.045, span * 0.030,
                                                 L, 7), body);
      fus.rotation.z = Math.PI / 2;
      g.add(fus);
      /* the wing, swept on a jet and straight on a piston liner -- which is
       * the single clearest way to tell the two eras apart from the ground */
      var wing = new T.Mesh(new T.BoxGeometry(span * 0.30, span * 0.012, span),
                            body);
      wing.position.x = -L * 0.04;
      if (form === 'jet') wing.rotation.y = 0.42;
      g.add(wing);
      var tail = new T.Mesh(new T.BoxGeometry(span * 0.16, span * 0.010,
                                              span * 0.36), body);
      tail.position.x = -L * 0.42;
      g.add(tail);
      var fin = new T.Mesh(new T.BoxGeometry(span * 0.16, span * 0.20,
                                             span * 0.012), body);
      fin.position.set(-L * 0.44, span * 0.10, 0);
      g.add(fin);
      /* engines: pods under the wing on a jet, nacelles on the wing for a
       * piston liner */
      for (var e = -1; e <= 1; e += 2) {
        for (var n = 0; n < 2; n++) {
          var off = (n ? 0.34 : 0.20) * span;
          var pod = new T.Mesh(new T.CylinderGeometry(span * 0.030,
                                 span * 0.030, span * 0.13, 6), dark);
          pod.rotation.z = Math.PI / 2;
          pod.position.set(-L * 0.02, form === 'jet' ? -span * 0.035 : 0,
                           e * off);
          g.add(pod);
        }
      }
    } else if (form === 'twinprop') {
      var f2 = new T.Mesh(new T.CylinderGeometry(span * 0.055, span * 0.035,
                                                 L, 7), body);
      f2.rotation.z = Math.PI / 2; g.add(f2);
      var w2 = new T.Mesh(new T.BoxGeometry(span * 0.24, span * 0.014, span),
                          body);
      w2.position.y = span * 0.05;          /* high wing, as most of them are */
      g.add(w2);
      var fin2 = new T.Mesh(new T.BoxGeometry(span * 0.18, span * 0.22,
                                              span * 0.014), body);
      fin2.position.set(-L * 0.42, span * 0.12, 0);
      g.add(fin2);
      for (var e2 = -1; e2 <= 1; e2 += 2) {
        var nac = new T.Mesh(new T.CylinderGeometry(span * 0.035, span * 0.028,
                               span * 0.22, 6), dark);
        nac.rotation.z = Math.PI / 2;
        nac.position.set(span * 0.02, span * 0.05, e2 * span * 0.22);
        g.add(nac);
        /* the disc: a spinning prop reads as a translucent circle */
        var disc = new T.Mesh(new T.CircleGeometry(span * 0.11, 10),
          new T.MeshBasicMaterial({ color: 0xaab0b6, transparent: true,
                                    opacity: 0.28, side: T.DoubleSide }));
        disc.rotation.y = Math.PI / 2;
        disc.position.set(span * 0.14, span * 0.05, e2 * span * 0.22);
        g.add(disc);
      }
    } else if (form === 'helo' || form === 'helo_mil' || form === 'helo_sar' ||
               form === 'helo_attack' || form === 'helo_tandem' ||
               form === 'helo_sar_tandem') {
      /* Rotary silhouettes: civilian utility, military grey/olive, SAR with a
       * red stripe, stub-wing attack, or tandem (Labrador-class). No marks. */
      var isMil = form === 'helo_mil' || form === 'helo_attack' ||
                  form === 'helo_tandem';
      var isSar = form === 'helo_sar' || form === 'helo_sar_tandem';
      var isAtk = form === 'helo_attack';
      var isTan = form === 'helo_tandem' || form === 'helo_sar_tandem';
      var hBody = isMil ? mat(0x4a5248) : body;
      var hDark = isMil ? mat(0x2a3028) : dark;
      if (isTan) {
        /* tandem dual-rotor SAR / heavy lift */
        var tCab = new T.Mesh(new T.BoxGeometry(span * 0.38, span * 0.22,
                                                span * 0.72), hBody);
        g.add(tCab);
        var tNose = new T.Mesh(new T.BoxGeometry(span * 0.22, span * 0.14,
                                                 span * 0.20),
          isSar ? mat(0x6a90b8) : hDark);
        tNose.position.x = span * 0.32;
        g.add(tNose);
        if (isSar) {
          var tStripe = new T.Mesh(
            new T.BoxGeometry(span * 0.40, span * 0.04, span * 0.74),
            mat(0xb02820));
          tStripe.position.y = -span * 0.04;
          g.add(tStripe);
        }
        for (var tr = -1; tr <= 1; tr += 2) {
          var discT = new T.Mesh(new T.CircleGeometry(span * 0.42, 14),
            new T.MeshBasicMaterial({ color: 0x9aa0a6, transparent: true,
                                      opacity: 0.24, side: T.DoubleSide }));
          discT.rotation.x = -Math.PI / 2;
          discT.position.set(tr * span * 0.22, span * 0.20, 0);
          discT.userData.rotor = 1;
          discT.userData.rotorSign = tr;
          g.add(discT);
        }
      } else {
        var cab = new T.Mesh(new T.BoxGeometry(
          span * (isAtk ? 0.28 : 0.34),
          span * (isAtk ? 0.18 : 0.24),
          span * (isAtk ? 0.22 : 0.26)), hBody);
        g.add(cab);
        if (isSar) {
          var stripe = new T.Mesh(
            new T.BoxGeometry(span * 0.36, span * 0.05, span * 0.28),
            mat(0xb02820));
          stripe.position.y = -span * 0.02;
          g.add(stripe);
        }
        var boom = new T.Mesh(new T.BoxGeometry(span * 0.62, span * 0.06,
                                                span * 0.06), hBody);
        boom.position.x = -span * 0.44;
        g.add(boom);
        /* attack stubs — short wings with tank lumps */
        if (isAtk) {
          for (var aw = -1; aw <= 1; aw += 2) {
            var stub = new T.Mesh(
              new T.BoxGeometry(span * 0.12, span * 0.025, span * 0.28), hDark);
            stub.position.set(0, -span * 0.04, aw * span * 0.22);
            g.add(stub);
            var pod = new T.Mesh(
              new T.CylinderGeometry(span * 0.035, span * 0.03, span * 0.18, 5),
              hDark);
            pod.rotation.z = Math.PI / 2;
            pod.position.set(0, -span * 0.06, aw * span * 0.30);
            g.add(pod);
          }
        }
        var rot = new T.Mesh(new T.CircleGeometry(span * 0.5, 12),
          new T.MeshBasicMaterial({ color: 0x9aa0a6, transparent: true,
                                    opacity: 0.22, side: T.DoubleSide }));
        rot.rotation.x = -Math.PI / 2;
        rot.position.y = span * 0.16;
        rot.userData.rotor = 1;
        g.add(rot);
        var tailR = new T.Mesh(new T.CircleGeometry(span * 0.10, 8),
          new T.MeshBasicMaterial({ color: 0x9aa0a6, transparent: true,
                                    opacity: 0.25, side: T.DoubleSide }));
        tailR.position.set(-span * 0.72, span * 0.10, span * 0.04);
        tailR.userData.tailRotor = 1;
        g.add(tailR);
      }
    } else if (form === 'glider') {
      /* the giveaway is the ASPECT RATIO -- a very long thin wing on a tiny
       * fuselage, and nothing else in the sky looks like it */
      var gf = new T.Mesh(new T.CylinderGeometry(span * 0.022, span * 0.012,
                                                 span * 0.44, 6), body);
      gf.rotation.z = Math.PI / 2; g.add(gf);
      var gw = new T.Mesh(new T.BoxGeometry(span * 0.075, span * 0.008, span),
                          body);
      g.add(gw);
      var gt = new T.Mesh(new T.BoxGeometry(span * 0.07, span * 0.13,
                                            span * 0.008), body);
      gt.position.set(-span * 0.20, span * 0.06, 0);
      g.add(gt);
    } else {
      /* the light singles: high wing, fixed gear, one prop. `floats` and
       * `agplane` and `ultralight` are all variations on it. */
      var lf = new T.Mesh(new T.CylinderGeometry(span * 0.06, span * 0.035,
                                                 L * 0.72, 6), body);
      lf.rotation.z = Math.PI / 2; g.add(lf);
      var lw = new T.Mesh(new T.BoxGeometry(span * 0.16, span * 0.014, span),
                          body);
      lw.position.y = form === 'ultralight' ? span * 0.10 : span * 0.06;
      g.add(lw);
      var lt = new T.Mesh(new T.BoxGeometry(span * 0.13, span * 0.16,
                                            span * 0.010), body);
      lt.position.set(-L * 0.30, span * 0.07, 0);
      g.add(lt);
      var ld = new T.Mesh(new T.CircleGeometry(span * 0.10, 10),
        new T.MeshBasicMaterial({ color: 0xaab0b6, transparent: true,
                                  opacity: 0.26, side: T.DoubleSide }));
      ld.rotation.y = Math.PI / 2;
      ld.position.x = L * 0.36;
      g.add(ld);
      if (form === 'floats') {
        for (var fl = -1; fl <= 1; fl += 2) {
          var flt = new T.Mesh(new T.BoxGeometry(L * 0.52, span * 0.035,
                                                 span * 0.05), dark);
          flt.position.set(0, -span * 0.10, fl * span * 0.10);
          g.add(flt);
        }
      }
      if (form === 'agplane') {
        /* the hopper hump ahead of the cockpit, and a low wing */
        lw.position.y = -span * 0.02;
        var hop = new T.Mesh(new T.BoxGeometry(span * 0.18, span * 0.10,
                                               span * 0.14), body);
        hop.position.set(L * 0.10, span * 0.05, 0);
        g.add(hop);
      }
      if (form === 'ultralight') {
        /* an open frame -- there is barely a fuselage, and that is the look */
        lf.visible = false;
        var seat = new T.Mesh(new T.BoxGeometry(span * 0.14, span * 0.10,
                                                span * 0.10), dark);
        g.add(seat);
      }
    }
    return g;
  }

  global.AidAircraft = {
    init: function (three) { T = three; },
    TYPES: TYPES,
    build: build
  };
})(typeof window !== 'undefined' ? window : globalThis);
