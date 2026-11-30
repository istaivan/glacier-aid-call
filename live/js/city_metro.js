/* city_metro.js — last-mile city-street fabric (not full metro rebuilds).
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * SCOPE (Douglas): Seattle and Vancouver are ginormous. Dense street fabric
 * lives only on the true approaches:
 *   Harborview — Exit 164A → James St → Ninth / First Hill
 *   VGH        — Oak Street Bridge → Oak north to 12th
 *   St Joe     — Sunset → Ellis → Squalicum
 * Freeway miles get exit silhouettes + distant skyline only. Do not go nuts.
 *
 * Extends AidCity after city.js with urban archetypes (walk-ups, medical
 * blocks, mid-rise) and last-mile strips. Archetypes only — no trade dress.
 */
(function (global) {
  'use strict';

  var C = global.AidCity;
  if (!C || !C.RS || !C.STRIPS) {
    console.warn('[city_metro] AidCity not ready — load after city.js');
    return;
  }

  var RS = C.RS;
  var STRIPS = C.STRIPS;
  var CITIES = C.CITIES;
  var LANDMARKS = C.LANDMARKS;
  var FOOTPRINT = C.FOOTPRINT;
  var HOSPITALS = C.HOSPITALS;
  var DWELL = null; /* dwellingDensity is a function; bands are closed */

  /* =========================================================================
   * NEW URBAN ARCHETYPES — city street forms, not strip pads
   * =========================================================================
   *
   * These are the building types of Oak Street, Broadway / 12th, First Hill,
   * and the Richmond / Surrey arterial frontages. Each is a public massing
   * form of the Pacific Northwest city, not a brand.
   */

  /* VANCOUVER MID-RISE: 4–8 storey wood or concrete walk-up with a small
   * setback garden and a continuous streetwall. The thing Oak Street is
   * made of between Marpole and Broadway. */
  RS.midrise_apt = function (B, x, z, r, era) {
    var storeys = (era || 2020) >= 2000 ? (5 + Math.floor(r * 4))
                : (era || 2020) >= 1980 ? (4 + Math.floor(r * 2))
                : 3;
    var h = storeys * 3.05;
    var w = 18 + r * 10, d = 14 + r * 8;
    B.wall.box(x, 0, z, x, h, z, w, d);
    B.glass.box(x, 0.9, z - d * 0.5, x, h * 0.92, z - d * 0.5, w * 0.88, 0.2);
    /* balconies: shallow trays on the road face, every other floor after 1965 */
    if ((era || 2020) >= 1965) {
      for (var fl = 1; fl < storeys; fl += 2) {
        B.trim.box(x, fl * 3.05 + 0.6, z - d * 0.5 - 0.9,
                   x, fl * 3.05 + 0.85, z - d * 0.5 - 0.9, w * 0.72, 1.4);
      }
    }
    B.roof.box(x, h, z, x, h + 0.8, z, w * 1.04, d * 1.04);
    /* the setback hedge / planting strip that is half of Vancouverism */
    B.wall.box(x, 0, z - d * 0.5 - 3.2, x, 0.9, z - d * 0.5 - 3.2, w * 0.9, 1.2);
  };

  /* FIRST HILL / SEATTLE BRICK WALK-UP: older, denser, no setback garden —
   * the hospital district form. Stepped cornice, fire escape silhouette. */
  RS.walkup_row = function (B, x, z, r, era) {
    var storeys = 4 + Math.floor(r * 3);
    var h = storeys * 3.2;
    var w = 12 + r * 8, d = 16 + r * 6;
    B.wall.box(x, 0, z, x, h, z, w, d);
    /* shopfront base on the ground floor after 1920s mixed use */
    B.glass.box(x, 0.4, z - d * 0.5, x, 3.4, z - d * 0.5, w * 0.9, 0.18);
    B.stone.box(x, 3.4, z - d * 0.5, x, 3.7, z - d * 0.5, w * 0.95, 0.25);
    /* window grid as punched recesses — darker wall bands */
    for (var fl = 1; fl < storeys; fl++) {
      for (var wi = -1; wi <= 1; wi++) {
        B.glass.box(x + wi * (w * 0.28), fl * 3.2 + 0.7, z - d * 0.5,
                    x + wi * (w * 0.28), fl * 3.2 + 2.4, z - d * 0.5,
                    w * 0.18, 0.12);
      }
    }
    /* cornice */
    B.stone.box(x, h, z, x, h + 1.1, z, w * 1.08, d * 1.04);
    /* fire-escape cage on one end — the First Hill tell */
    if (r > 0.35) {
      B.metal.box(x + w * 0.48, 3.0, z - d * 0.2,
                  x + w * 0.48, h - 1.0, z - d * 0.2, 1.6, 3.2);
    }
  };

  /* CORNER SHOP CLUSTER: low retail holding a cross-street corner. Oak Street
   * character is shop clusters AT the avenues, not continuous retail. */
  RS.shop_cluster = function (B, x, z, r, era) {
    var n = 2 + Math.floor(r * 2);
    var unitW = 8.5;
    var total = n * unitW;
    for (var i = 0; i < n; i++) {
      var ux = x - total * 0.5 + unitW * (i + 0.5);
      var uh = 4.2 + (i % 2) * 1.6;
      B.wall.box(ux, 0, z, ux, uh, z, unitW - 0.4, 12);
      B.glass.box(ux, 0.5, z - 6.1, ux, 3.2, z - 6.1, unitW * 0.78, 0.15);
      B.roof.box(ux, uh, z, ux, uh + 0.55, z, unitW, 12.4);
      /* awning */
      if ((era || 2020) >= 1955) {
        B.roof.box(ux, 3.0, z - 7.2, ux, 3.25, z - 7.2, unitW * 0.9, 2.4);
      }
    }
    B.asphalt.box(x, -0.04, z - 14, x, 0.02, z - 14, total + 6, 10);
  };

  /* MEDICAL-DISTRICT LOW BLOCK: clinic / lab / parking annex. First Hill and
   * the St Joseph medical strip. Flat roof, ribbon windows, canopy entry. */
  RS.medical_block = function (B, x, z, r, era) {
    if ((era || 2020) < 1958) return;
    var w = 28 + r * 16, d = 22 + r * 10, h = 9 + r * 6;
    B.wall.box(x, 0, z, x, h, z, w, d);
    B.glass.box(x, 1.2, z - d * 0.5, x, h - 1.4, z - d * 0.5, w * 0.86, 0.2);
    /* ribbon band every floor */
    for (var y = 3.4; y < h - 1; y += 3.2) {
      B.glass.box(x, y, z - d * 0.5, x, y + 1.6, z - d * 0.5, w * 0.9, 0.15);
    }
    B.roof.box(x, h, z, x, h + 0.7, z, w * 1.02, d * 1.02);
    B.roof.box(x - w * 0.2, 3.6, z - d * 0.5 - 2.4,
               x - w * 0.2, 3.9, z - d * 0.5 - 2.4, 10, 4.0);
    B.asphalt.box(x + w * 0.4, -0.04, z + d * 0.3,
                  x + w * 0.4, 0.02, z + d * 0.3, 18, 22);
  };

  /* TOWNHOUSE PODIUM ROW: 2–3 storey townhouse base that Vancouver puts under
   * (or instead of) towers. Continuous street edge, individual stoops. */
  RS.townhouse_row = function (B, x, z, r, era) {
    if ((era || 2020) < 1994) {
      /* older eras: just a low duplex pair */
      B.wall.box(x, 0, z, x, 7.2, z, 16, 11);
      B.roof.box(x, 7.2, z, x, 9.0, z, 16.6, 11.6);
      B.glass.box(x - 4, 1.0, z - 5.6, x - 4, 2.6, z - 5.6, 2.0, 0.15);
      B.glass.box(x + 4, 1.0, z - 5.6, x + 4, 2.6, z - 5.6, 2.0, 0.15);
      return;
    }
    var units = 4;
    for (var i = 0; i < units; i++) {
      var ux = x - 14 + i * 7.2;
      B.wall.box(ux, 0, z, ux, 9.0, z, 6.6, 10);
      B.glass.box(ux, 0.8, z - 5.1, ux, 2.6, z - 5.1, 2.2, 0.12);
      B.glass.box(ux, 4.0, z - 5.1, ux, 5.8, z - 5.1, 2.4, 0.12);
      B.roof.box(ux, 9.0, z, ux, 9.5, z, 6.9, 10.4);
      /* stoop */
      B.stone.box(ux, 0, z - 6.2, ux, 0.7, z - 6.2, 2.4, 2.0);
    }
  };

  /* HIGH-RISE PODIUM POINT — strip-scale version of Vancouverism for Richmond
   * and Burnaby frontages that read from the freeway. */
  RS.podium_tower = function (B, x, z, r, era) {
    if ((era || 2020) < 1998) {
      RS.midrise_apt(B, x, z, r, era);
      return;
    }
    var podH = 8 + r * 4;
    var th = 40 + r * 90;
    B.stone.box(x, 0, z, x, podH, z, 28, 24);
    B.glass.box(x, 0.8, z, x, podH - 0.8, z, 28.4, 24.4);
    var tw = 11 + r * 4;
    B.glass.box(x, podH, z, x, podH + th, z, tw, tw * 0.88);
    B.stone.box(x, podH + th, z, x, podH + th + 3.5, z, tw * 0.55, tw * 0.5);
  };

  /* BORDER PLAZA: duty-free / customs / truck staging massing. Sumas and
   * Peace Arch read as a plaza of low roofs and canopy lanes, not a town. */
  RS.border_plaza = function (B, x, z, r, era) {
    /* main processing hall */
    B.wall.box(x, 0, z, x, 6.5, z, 36, 22);
    B.roof.box(x, 6.5, z, x, 7.4, z, 38, 24);
    B.glass.box(x, 1.0, z - 11.2, x, 4.5, z - 11.2, 30, 0.2);
    /* canopy lanes — the thing that says "border" from a car */
    for (var lane = -2; lane <= 2; lane++) {
      var lz = z + 18 + lane * 5.5;
      B.roof.box(x, 4.2, lz, x, 4.6, lz, 42, 4.0);
      for (var p = -1; p <= 1; p += 2) {
        B.trim.box(x + p * 18, 0, lz, x + p * 18, 4.2, lz, 0.35, 0.35);
      }
    }
    /* booths under the canopy */
    for (var b = -2; b <= 2; b++) {
      B.wall.box(x + b * 7, 0, z + 18, x + b * 7, 2.8, z + 18, 2.4, 2.4);
      B.glass.box(x + b * 7, 0.9, z + 16.8, x + b * 7, 2.4, z + 16.8, 1.8, 0.12);
    }
    B.asphalt.box(x, -0.04, z + 10, x, 0.02, z + 10, 50, 55);
  };

  /* PEACE ARCH MASSING — masonry arch over the median, not a gantry.
   * Public monument form; no inscription board (archetype rule). */
  RS.peace_arch = function (B, x, z, r, era) {
    if ((era || 2020) < 1921) return;
    /* two piers and a semicircular arch as stepped boxes */
    for (var s = -1; s <= 1; s += 2) {
      B.stone.box(x + s * 7.5, 0, z, x + s * 7.5, 14, z, 4.2, 4.2);
    }
    /* the arch ring — stacked courses narrowing upward */
    for (var i = 0; i < 5; i++) {
      var f = i / 5;
      var y0 = 10 + f * 6;
      var half = 9.5 * Math.sqrt(Math.max(0.05, 1 - f * f));
      B.stone.box(x, y0, z, x, y0 + 1.3, z, half * 2, 3.6);
    }
    /* the flat entablature crown */
    B.stone.box(x, 16.2, z, x, 18.0, z, 20, 5.0);
    B.stone.box(x, 18.0, z, x, 19.2, z, 14, 3.6);
  };

  /* RICHMOND / DELTA BIG-BOX ARTERIAL: huge low pad, deep setback, sea of
   * parking. Different from small-town supermarket — scale is the tell. */
  RS.bigbox = function (B, x, z, r, era) {
    if ((era || 2020) < 1988) {
      RS.supermarket(B, x, z, r, era);
      return;
    }
    var w = 70 + r * 30, d = 50 + r * 20, h = 9.5;
    B.wall.box(x, 0, z, x, h, z, w, d);
    B.roof.box(x, h, z, x, h + 1.0, z, w + 1, d + 1);
    B.glass.box(x, 0.5, z - d * 0.5, x, 5.5, z - d * 0.5, w * 0.55, 0.25);
    B.roof.box(x, 5.8, z - d * 0.5 - 4, x, 6.2, z - d * 0.5 - 4, w * 0.6, 8);
    /* ocean of parking */
    B.asphalt.box(x, -0.04, z - d * 0.5 - 40, x, 0.02, z - d * 0.5 - 40,
                  w + 40, 70);
    for (var lp = -2; lp <= 2; lp++) {
      B.trim.box(x + lp * 22, 0, z - d * 0.5 - 30,
                 x + lp * 22, 9, z - d * 0.5 - 30, 0.28, 0.28);
    }
  };

  /* SURREY / LANGLEY SUBURBAN OFFICE: 3–5 storey tilt-up with surface parking.
   * The Fraser Highway frontage form. */
  RS.suburban_office = function (B, x, z, r, era) {
    if ((era || 2020) < 1975) return;
    var storeys = 3 + Math.floor(r * 2);
    var h = storeys * 3.4;
    var w = 24 + r * 14, d = 18 + r * 10;
    B.wall.box(x, 0, z, x, h, z, w, d);
    for (var fl = 0; fl < storeys; fl++) {
      B.glass.box(x, fl * 3.4 + 0.8, z - d * 0.5,
                  x, fl * 3.4 + 2.8, z - d * 0.5, w * 0.88, 0.15);
    }
    B.roof.box(x, h, z, x, h + 0.6, z, w * 1.02, d * 1.02);
    B.asphalt.box(x, -0.04, z - d * 0.5 - 18, x, 0.02, z - d * 0.5 - 18,
                  w + 20, 28);
  };

  /* CHINESE-CANADIAN / MULTICULTURAL STRIP MALL — Richmond and south Vancouver
   * character without any signage: multi-unit one-storey with deep canopy and
   * many small storefronts. */
  RS.strip_mall = function (B, x, z, r, era) {
    if ((era || 2020) < 1970) return;
    var n = 5 + Math.floor(r * 4);
    var unitW = 7.2;
    var total = n * unitW;
    B.wall.box(x, 0, z, x, 4.8, z, total, 14);
    B.roof.box(x, 4.8, z, x, 5.4, z, total + 0.6, 14.6);
    B.roof.box(x, 3.6, z - 9, x, 3.95, z - 9, total + 2, 5.5);
    for (var i = 0; i < n; i++) {
      var ux = x - total * 0.5 + unitW * (i + 0.5);
      B.glass.box(ux, 0.5, z - 7.1, ux, 3.2, z - 7.1, unitW * 0.75, 0.12);
      B.trim.box(ux - unitW * 0.48, 0, z - 7.1,
                 ux - unitW * 0.48, 4.6, z - 7.1, 0.12, 0.12);
    }
    B.asphalt.box(x, -0.04, z - 22, x, 0.02, z - 22, total + 16, 28);
  };

  /* FOOTPRINTS — near-edge setback, same rule as the dairy fix */
  FOOTPRINT.midrise_apt = 14;
  FOOTPRINT.walkup_row = 12;
  FOOTPRINT.shop_cluster = 16;
  FOOTPRINT.medical_block = 24;
  FOOTPRINT.townhouse_row = 14;
  FOOTPRINT.podium_tower = 20;
  FOOTPRINT.border_plaza = 32;
  FOOTPRINT.peace_arch = 14;
  FOOTPRINT.bigbox = 55;
  FOOTPRINT.suburban_office = 22;
  FOOTPRINT.strip_mall = 28;
  FOOTPRINT.outdoor_box = 72;   /* mega outfitter + parking field */
  FOOTPRINT.casino_resort = 48;

  /* =========================================================================
   * STRIPS — Canadian corridors and Seattle urban frontages
   * =========================================================================
   *
   * peacearch / fraser / lynden use kilometre scales (0 at start of stage).
   * harborview_i5 uses WSDOT mileposts counting down toward Seattle.
   */

  /* ---- BC-99 PEACE ARCH → OAK STREET -----------------------------------
   *
   * SCOPE: Vancouver is ginormous. Freeway miles = light exit silhouettes.
   * Dense city-street fabric ONLY on Oak Bridge landing → Oak → VGH (~last
   * 1–2 km of city driving). Do not rebuild Richmond / Surrey / the peninsula.
   */
  STRIPS.peacearch_vgh = [
    { id: 'peace_arch_plaza', name: 'PEACE ARCH CROSSING',
      lo: 0.0, hi: 3.5, since: 1921, density: 0.55,
      mix: ['peace_arch', 'border_plaza', 'fuel', 'motel_strip', 'duty_free_placeholder'] },
    { id: 'bc99_suburban', name: 'BC-99 SUBURBAN',
      lo: 3.5, hi: 34.0, since: 1970, density: 0.48,
      mix: ['fuel', 'fastfood', 'motel_strip', 'espresso', 'car_dealer'] },
    { id: 'richmond_99_view', name: 'RICHMOND 99 VIEW',
      lo: 34.0, hi: 44.0, since: 1990, density: 0.55,
      mix: ['fuel', 'fastfood', 'espresso', 'car_dealer', 'strip_mall'] },
    /* THE ONLY dense Vancouver band — Oak Street city driving to VGH */
    { id: 'oak_bridge_landing', name: 'OAK STREET BRIDGE',
      lo: 44.0, hi: 47.0, since: 1957, density: 0.75,
      mix: ['midrise_apt', 'shop_cluster', 'espresso', 'pharmacy', 'walkup_row'] },
    { id: 'oak_street', name: 'OAK STREET TO VGH',
      lo: 47.0, hi: 52.0, since: 1950, density: 1.15,
      mix: ['midrise_apt', 'medical_block', 'medical_block', 'townhouse_row',
            'shop_cluster', 'walkup_row', 'pharmacy', 'espresso', 'medical_block'] }
  ];

  /* Point Roberts path — same rule: light until Oak last mile */
  STRIPS.point_roberts_vgh = [
    { id: 'point_roberts_village', name: 'POINT ROBERTS',
      lo: 0.0, hi: 6.0, since: 1950, density: 0.48,
      mix: ['fuel', 'motel_strip', 'espresso', 'farm_stand'] },
    { id: 'pr_freeway', name: '17 / RICHMOND VIEW',
      lo: 6.0, hi: 40.0, since: 1980, density: 0.50,
      mix: ['fuel', 'fastfood', 'espresso', 'motel_strip'] },
    { id: 'oak_pr', name: 'OAK STREET TO VGH',
      lo: 40.0, hi: 50.0, since: 1950, density: 1.15,
      mix: ['midrise_apt', 'medical_block', 'medical_block', 'townhouse_row',
            'shop_cluster', 'walkup_row', 'pharmacy', 'espresso'] }
  ];

  /* ---- HIGHWAY 1 FRASER VALLEY → VANCOUVER -----------------------------
   * Exit silhouettes along Hwy 1; dense fabric only on VGH tail. */
  STRIPS.fraser_vgh = [
    { id: 'abbotsford_city', name: 'ABBOTSFORD',
      lo: 0.0, hi: 12.0, since: 1965, density: 0.55,
      mix: ['strip_mall', 'fuel', 'fastfood', 'espresso', 'motel_strip'] },
    { id: 'hwy1_corridor', name: 'HWY 1 CORRIDOR',
      lo: 12.0, hi: 100.0, since: 1975, density: 0.48,
      mix: ['fuel', 'fastfood', 'espresso', 'motel_strip', 'car_dealer'] },
    { id: 'burnaby_view', name: 'BURNABY VIEW',
      lo: 100.0, hi: 108.0, since: 1985, density: 0.55,
      mix: ['fuel', 'espresso', 'strip_mall'] },
    { id: 'oak_from_east', name: 'VGH LAST MILE',
      lo: 108.0, hi: 120.0, since: 1950, density: 1.15,
      mix: ['midrise_apt', 'medical_block', 'medical_block', 'townhouse_row',
            'shop_cluster', 'walkup_row', 'pharmacy', 'espresso'] }
  ];

  /* ---- LYNDEN / ALDERGROVE → VGH --------------------------------------- */
  STRIPS.lynden_vgh = [
    { id: 'aldergrove_border', name: 'ALDERGROVE CROSSING',
      lo: 0.0, hi: 12.0, since: 1955, density: 0.55,
      mix: ['border_plaza', 'fuel', 'farm_stand', 'espresso'] },
    { id: 'lynden_metro_view', name: 'METRO FREEWAY VIEW',
      lo: 12.0, hi: 105.0, since: 1975, density: 0.48,
      mix: ['fuel', 'fastfood', 'espresso', 'motel_strip'] },
    { id: 'oak_lynden_end', name: 'VGH LAST MILE',
      lo: 105.0, hi: 125.0, since: 1950, density: 1.15,
      mix: ['midrise_apt', 'medical_block', 'medical_block', 'townhouse_row',
            'shop_cluster', 'walkup_row', 'pharmacy', 'espresso'] }
  ];

  /* ---- SUMAS / HUNTINGDON → ABBOTSFORD ---------------------------------
   * Chilliwack is not on this centreline (it sits SE on Hwy 1), but the
   * valley-town fabric Douglas means — light urban, low towers, strip pads —
   * is exactly what Abbotsford should read as coming in from the border. */
  STRIPS.sumas_abbotsford = [
    { id: 'sumas_crossing', name: 'SUMAS / HUNTINGDON',
      lo: 0.0, hi: 3.5, since: 1950, density: 0.74,
      mix: ['border_plaza', 'fuel', 'motel_strip', 'espresso', 'feed_store',
            'shop_cluster'] },
    { id: 'huntingdon_road', name: 'HUNTINGDON ROAD',
      lo: 3.5, hi: 11.0, since: 1955, density: 0.55,
      mix: ['dairy_farm', 'farm_stand', 'fuel', 'berry_farm', 'feed_store',
            'motel_strip'] },
    /* valley light-urban belt — Chilliwack-class massing as Abbotsford grows */
    { id: 'valley_light_urban', name: 'FRASER VALLEY TOWNS',
      lo: 11.0, hi: 18.0, since: 1965, density: 0.78,
      mix: ['strip_mall', 'suburban_office', 'midrise_apt', 'shop_cluster',
            'supermarket', 'fuel', 'fastfood', 'motel_strip', 'pharmacy',
            'townhouse_row'] },
    { id: 'abbotsford_approach', name: 'ABBOTSFORD',
      lo: 18.0, hi: 28.0, since: 1965, density: 0.92,
      mix: ['strip_mall', 'strip_mall', 'midrise_apt', 'shop_cluster',
            'suburban_office', 'supermarket', 'pharmacy', 'medical_block',
            'medical_block', 'fastfood', 'fuel', 'car_dealer', 'bigbox',
            'motel_strip', 'townhouse_row', 'walkup_row', 'espresso'] }
  ];

  /* ---- I-5 SOUTH: BELLINGHAM → HARBORVIEW ------------------------------ */
  /* SCOPE: Seattle is ginormous — do NOT append multi-mile downtown strips.
   * Dense fabric only on the true city-driving approach (James / First Hill).
   * Exit frontages mid-corridor stay light silhouettes. */
  (function appendHarborview() {
    var hv = STRIPS.harborview_i5 || (STRIPS.harborview_i5 = []);
    var more = [
      { id: 'bellingham_i5', name: 'BELLINGHAM I-5 FRONTAGE',
        lo: 252.0, hi: 255.0, since: 1965, density: 0.70,
        mix: ['fuel', 'fastfood', 'motel_strip', 'espresso'] },
      /* true Harborview last mile only — Exit 164A → James → Ninth.
       * id first_hill is harness-locked. */
      { id: 'first_hill', name: 'JAMES ST / FIRST HILL',
        lo: 164.0, hi: 165.8, since: 1930, density: 1.20,
        mix: ['walkup_row', 'medical_block', 'medical_block', 'shop_cluster',
              'midrise_apt', 'pharmacy', 'espresso', 'townhouse_row'] }
    ];
    for (var i = 0; i < more.length; i++) {
      if (!hv.some(function (s) { return s.id === more[i].id; })) hv.push(more[i]);
    }
    /* strip any legacy multi-mile Seattle/Northgate densifiers if present */
    var ban = { northgate: 1, seattle_core_i5: 1,
                everett_frontage: 1, lynnwood_frontage: 1 };
    for (var j = hv.length - 1; j >= 0; j--) {
      if (ban[hv[j].id]) hv.splice(j, 1);
    }
  })();

  /* I-5 NORTH toward Peace Arch — same Bellingham fabric mirrored */
  STRIPS.i5_north_peacearch = [
    { id: 'bellingham_north', name: 'BELLINGHAM NORTH',
      lo: 252.0, hi: 262.0, since: 1965, density: 0.80,
      mix: ['fuel', 'fastfood', 'motel_strip', 'strip_mall', 'car_dealer',
            'suburban_office', 'pharmacy'] },
    { id: 'ferndale_i5', name: 'FERNDALE EXIT 263',
      lo: 262.0, hi: 268.0, since: 1968, density: 0.70,
      mix: ['fuel', 'fastfood', 'espresso', 'motel_strip', 'mini_storage'] },
    { id: 'blaine_approach', name: 'BLAINE / PEACE ARCH APPROACH',
      lo: 270.0, hi: 276.5, since: 1960, density: 0.74,
      mix: ['fuel', 'motel_strip', 'border_plaza', 'fastfood', 'espresso',
            'duty_free_placeholder'] }
  ];
  /* duty_free is an alias intent — map to border_plaza if missing */
  RS.duty_free_placeholder = RS.border_plaza;
  FOOTPRINT.duty_free_placeholder = FOOTPRINT.border_plaza;

  /* denser Bellingham last mile — Ellis / Squalicum only, not whole Sunset */
  (function appendBaker() {
    var bk = STRIPS.baker_stjoe || (STRIPS.baker_stjoe = []);
    var med = {
      id: 'medical_district', name: 'ST JOSEPH MEDICAL DISTRICT',
      lo: -0.72, hi: -0.38, since: 1955, density: 1.05,
      mix: ['medical_block', 'medical_block', 'walkup_row', 'shop_cluster',
            'midrise_apt', 'pharmacy', 'espresso', 'suburban_office']
    };
    if (!bk.some(function (s) { return s.id === med.id; })) bk.push(med);
  })();

  /* Canadian-side town centres on northern US stages that cross into BC
   * conceptually — Sumas denser, Lynden already has creamery */
  (function densifyNorthern() {
    var su = STRIPS.sumas_north;
    if (su) {
      for (var i = 0; i < su.length; i++) {
        if (su[i].id === 'sumas') {
          su[i].density = 0.78;
          su[i].mix = ['fuel', 'espresso', 'auto_shop', 'motel_strip',
                       'feed_store', 'border_plaza', 'shop_cluster',
                       'supermarket', 'pharmacy'];
        }
      }
    }
    var ly = STRIPS.lynden_west;
    if (ly) {
      for (var j = 0; j < ly.length; j++) {
        if (ly[j].id === 'lynden') {
          ly[j].density = 0.88;
          ly[j].mix = ['creamery', 'feed_store', 'produce_shed', 'espresso',
                       'fuel', 'burger', 'auto_shop', 'farm_stand',
                       'shop_cluster', 'supermarket', 'pharmacy',
                       'strip_mall', 'walkup_row'];
        }
      }
    }
  })();

  /* =========================================================================
   * CITIES — more cores, denser Vancouver / Seattle character
   * ========================================================================= */

  /* delta on peacearch — light silhouette only (Vancouver scope = Oak last mile) */
  (function expandCities() {
    var pa = CITIES.peacearch_vgh;
    if (pa && !pa.some(function (c) { return c.id === 'delta'; })) {
      pa.splice(2, 0, {
        id: 'delta', name: 'DELTA', at: 0.52, radius: 600,
        peak: 40, profile: 'ridge', builtBy: 1990, density: 0.35
      });
    }
    /* First Hill as its own twin peak — hospital hill silhouette from I-5,
     * not a full neighbourhood rebuild. Street density is the James strip. */
    var hv = CITIES.harborview_i5;
    if (hv && !hv.some(function (c) { return c.id === 'firsthill'; })) {
      hv.push({
        id: 'firsthill', name: 'FIRST HILL', mp: 165.2, radius: 550,
        peak: 95, profile: 'spike', builtBy: 1975, density: 0.55,
        note: 'hospital hill silhouette — last-mile streets are James / Ninth'
      });
    }
    /* clamp any legacy high-density Seattle/Vancouver cores */
    function clampCore(list, id, maxR, maxD) {
      if (!list) return;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          if (list[i].radius > maxR) list[i].radius = maxR;
          if (list[i].density > maxD) list[i].density = maxD;
        }
      }
    }
    /* Ambulance long-range skyline: keep Seattle large enough to read from
     * well north of Northgate; fabric still last-mile only. */
    clampCore(hv, 'seattle', 1800, 0.55);
    if (hv) {
      for (var si = 0; si < hv.length; si++) {
        if (hv[si].id === 'seattle') {
          hv[si].reach = Math.max(hv[si].reach || 0, 24000);
          hv[si].farM = hv[si].farM || 8500;
          hv[si].peak = Math.max(hv[si].peak || 0, 310);
        }
      }
    }
    clampCore(pa, 'vancouver', 1100, 0.50);
    clampCore(pa, 'richmond', 900, 0.42);
    if (CITIES.fraser_vgh) {
      clampCore(CITIES.fraser_vgh, 'vancouver', 1100, 0.50);
      clampCore(CITIES.fraser_vgh, 'surrey', 900, 0.45);
    }
    if (CITIES.lynden_vgh) {
      clampCore(CITIES.lynden_vgh, 'vancouver', 1100, 0.50);
    }

    /* ---- FRASER VALLEY / EASTERN METRO — Sumas & Lynden paths ------------
     * Replace thin cores with the real sequence of light-to-dense urban. */
    function upsertCity(list, city) {
      if (!list) return;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === city.id) {
          list[i] = Object.assign({}, list[i], city);
          return;
        }
      }
      list.push(city);
      list.sort(function (a, b) {
        return (a.at || 0) - (b.at || 0);
      });
    }

    /* Abbotsford: LIGHT URBAN — ridge profile, modest peak, real density */
    upsertCity(CITIES.fraser_vgh, {
      id: 'abbotsford', name: 'ABBOTSFORD', at: 0.08, radius: 1100,
      peak: 52, profile: 'ridge', builtBy: 1995, density: 0.72,
      note: 'valley city: strip and mid-rise, not a tower plateau'
    });
    upsertCity(CITIES.fraser_vgh, {
      id: 'langley', name: 'LANGLEY', at: 0.32, radius: 900,
      peak: 55, profile: 'ridge', builtBy: 2000, density: 0.62
    });
    upsertCity(CITIES.fraser_vgh, {
      id: 'surrey', name: 'SURREY CENTRE', at: 0.56, radius: 1300,
      peak: 140, profile: 'spike', builtBy: 2010, density: 0.78,
      note: '2010s tower cluster — the newest skyline on the run'
    });
    /* COQUITLAM — was a checkpoint with no skyline; that is the hole */
    upsertCity(CITIES.fraser_vgh, {
      id: 'coquitlam', name: 'COQUITLAM', at: 0.76, radius: 1200,
      peak: 95, profile: 'plateau', builtBy: 2005, density: 0.82,
      note: 'eastern Metro mid-rise plateau; lower than Burnaby / Vancouver'
    });
    upsertCity(CITIES.fraser_vgh, {
      id: 'burnaby', name: 'BURNABY', at: 0.86, radius: 1400,
      peak: 155, profile: 'plateau', builtBy: 2005, density: 0.88
    });
    upsertCity(CITIES.fraser_vgh, {
      id: 'vancouver', name: 'VANCOUVER', at: 0.95, radius: 2400,
      peak: 200, profile: 'plateau', builtBy: 2000, density: 0.97
    });

    /* Lynden path: same eastern Metro finish, Langley earlier */
    upsertCity(CITIES.lynden_vgh, {
      id: 'langley', name: 'LANGLEY', at: 0.38, radius: 950,
      peak: 55, profile: 'ridge', builtBy: 2000, density: 0.64
    });
    upsertCity(CITIES.lynden_vgh, {
      id: 'surrey', name: 'SURREY CENTRE', at: 0.64, radius: 1300,
      peak: 140, profile: 'spike', builtBy: 2010, density: 0.78
    });
    upsertCity(CITIES.lynden_vgh, {
      id: 'coquitlam', name: 'COQUITLAM', at: 0.82, radius: 1200,
      peak: 95, profile: 'plateau', builtBy: 2005, density: 0.82
    });
    upsertCity(CITIES.lynden_vgh, {
      id: 'burnaby', name: 'BURNABY', at: 0.88, radius: 1400,
      peak: 155, profile: 'plateau', builtBy: 2005, density: 0.88
    });
    upsertCity(CITIES.lynden_vgh, {
      id: 'vancouver', name: 'VANCOUVER', at: 0.96, radius: 2400,
      peak: 200, profile: 'plateau', builtBy: 2000, density: 0.97
    });

    /* Sumas → Abbotsford: border town + light urban Abbotsford.
     * Chilliwack is SE of this centreline; its valley-town massing is what
     * "light urban" means here and is the fabric applied to Abbotsford. */
    CITIES.sumas_abbotsford = [
      { id: 'sumas_bc', name: 'SUMAS', at: 0.06, radius: 550,
        peak: 24, profile: 'ridge', builtBy: 1950, density: 0.48 },
      { id: 'chilliwack', name: 'VALLEY TOWN', at: 0.45, radius: 700,
        peak: 38, profile: 'ridge', builtBy: 1985, density: 0.58,
        note: 'Chilliwack-class light urban: low ridge, strip commercial — ' +
              'the valley fabric Douglas asked for, not a tower city' },
      { id: 'abbotsford', name: 'ABBOTSFORD', at: 0.88, radius: 1200,
        peak: 52, profile: 'ridge', builtBy: 1995, density: 0.74,
        note: 'light urban hospital city — mid-rise, medical, strip pads' }
    ];

    /* ---- PEACE ARCH / POINT ROBERTS CORRIDOR --------------------------- */
    upsertCity(CITIES.peacearch_vgh, {
      id: 'whiterock', name: 'WHITE ROCK', at: 0.18, radius: 700,
      peak: 42, profile: 'ridge', builtBy: 1975, density: 0.55
    });
    upsertCity(CITIES.peacearch_vgh, {
      id: 'delta', name: 'DELTA', at: 0.42, radius: 1000,
      peak: 48, profile: 'ridge', builtBy: 1990, density: 0.60
    });
    /* TSAWWASSEN — ferry / Hwy 17 / Point Roberts gateway, low and flat */
    upsertCity(CITIES.peacearch_vgh, {
      id: 'tsawwassen', name: 'TSAWWASSEN', at: 0.50, radius: 900,
      peak: 45, profile: 'ridge', builtBy: 1985, density: 0.68,
      note: 'ferry terminal town + Point Roberts approach; arterial not towers'
    });
    /* RICHMOND — late skyline, dense podium field, the city on the flats */
    upsertCity(CITIES.peacearch_vgh, {
      id: 'richmond', name: 'RICHMOND', at: 0.66, radius: 1800,
      peak: 130, profile: 'plateau', builtBy: 2005, density: 0.92,
      note: 'farmland and bog into the 1980s; then a podium plateau on the delta'
    });
    upsertCity(CITIES.peacearch_vgh, {
      id: 'bridgeport', name: 'BRIDGEPORT', at: 0.76, radius: 800,
      peak: 90, profile: 'spike', builtBy: 2000, density: 0.80,
      note: 'last commercial spike before the Oak Street Bridge'
    });
    upsertCity(CITIES.peacearch_vgh, {
      id: 'vancouver', name: 'VANCOUVER', at: 0.93, radius: 2400,
      peak: 200, profile: 'plateau', builtBy: 2000, density: 0.97
    });

    /* Point Roberts stage cities (when track/furniture load under that id) */
    CITIES.point_roberts_vgh = [
      { id: 'pointroberts', name: 'POINT ROBERTS', at: 0.08, radius: 600,
        peak: 22, profile: 'ridge', builtBy: 1960, density: 0.42,
        note: 'US exclave village — low, sparse, no hospital' },
      { id: 'tsawwassen', name: 'TSAWWASSEN', at: 0.28, radius: 900,
        peak: 45, profile: 'ridge', builtBy: 1985, density: 0.68 },
      { id: 'richmond', name: 'RICHMOND', at: 0.62, radius: 1800,
        peak: 130, profile: 'plateau', builtBy: 2005, density: 0.92 },
      { id: 'vancouver', name: 'VANCOUVER', at: 0.94, radius: 2400,
        peak: 200, profile: 'plateau', builtBy: 2000, density: 0.97 }
    ];

    /* denser Vancouver peak slightly higher for modern era plateaus */
    [CITIES.peacearch_vgh, CITIES.fraser_vgh, CITIES.lynden_vgh,
     CITIES.point_roberts_vgh].forEach(function (list) {
      if (!list) return;
      list.forEach(function (c) {
        if (c.id === 'vancouver') {
          c.density = Math.max(c.density, 0.97);
          c.radius = Math.max(c.radius, 2400);
        }
        if (c.id === 'burnaby') {
          c.density = Math.max(c.density || 0, 0.88);
          c.peak = Math.max(c.peak || 0, 155);
        }
        if (c.id === 'richmond') {
          c.density = Math.max(c.density || 0, 0.92);
          c.peak = Math.max(c.peak || 0, 130);
          c.radius = Math.max(c.radius || 0, 1800);
        }
      });
    });
  })();

  /* dwelling density: valley cities are lived-in, not empty km of grass */
  (function densifyDwell() {
    if (!C.dwellingDensity) return;
    /* AidCity exposes dwellingDensity(stage, mp, year) reading private DWELL —
     * we cannot rewrite the closed table from outside. Instead the strip
     * density and city cores carry the urban read. House counts stay as-is. */
  })();

  /* =========================================================================
   * LANDMARKS — First Hill, Oak corridor, border
   * ========================================================================= */
  LANDMARKS.firsthill = [
    { kind: 'carpark', off: 80, lat: 120, w: 50, d: 70, levels: 8, since: 1970 },
    { kind: 'point', off: -60, lat: 200, w: 14, d: 12, h: 72, since: 1985 },
    { kind: 'point', off: 140, lat: -160, w: 12, d: 11, h: 58, since: 1992 }
  ];
  LANDMARKS.delta = [
    { kind: 'crane', off: 400, lat: -600, h: 48, reach: 40, facing: 1, since: 1975 }
  ];
  /* Coquitlam — mid-rise plateau, mall-era pads, nothing that claims Vancouver */
  LANDMARKS.coquitlam = [
    { kind: 'point', off: 180, lat: -220, w: 11, d: 10, h: 78, since: 2004 },
    { kind: 'point', off: -140, lat: 200, w: 10, d: 10, h: 64, since: 2008 },
    { kind: 'carpark', off: 60, lat: 140, w: 44, d: 56, levels: 5, since: 1992 },
    { kind: 'point', off: 320, lat: 160, w: 12, d: 11, h: 88, since: 2014 }
  ];
  /* Chilliwack-class / valley town — water tower + low grain, no towers */
  LANDMARKS.chilliwack = [
    { kind: 'watertower', off: 160, lat: 180, h: 30, r: 5.5, since: 1955 },
    { kind: 'elevator', off: -200, lat: -160, h: 26, n: 4, since: 1950 },
    { kind: 'carpark', off: 40, lat: 100, w: 32, d: 40, levels: 3, since: 1988 }
  ];
  if (LANDMARKS.burnaby) {
    LANDMARKS.burnaby.push(
      { kind: 'point', off: 280, lat: -200, w: 12, d: 11, h: 148, since: 2008 },
      { kind: 'point', off: -240, lat: 220, w: 11, d: 10, h: 132, since: 2012 },
      { kind: 'carpark', off: 80, lat: 160, w: 48, d: 60, levels: 6, since: 1995 }
    );
  }
  if (LANDMARKS.abbotsford) {
    LANDMARKS.abbotsford.push(
      { kind: 'point', off: 120, lat: -140, w: 10, d: 9, h: 42, since: 2006 },
      { kind: 'carpark', off: -40, lat: 120, w: 40, d: 52, levels: 4, since: 1998 },
      { kind: 'watertower', off: 280, lat: 200, h: 28, r: 5, since: 1960 }
    );
  }
  if (LANDMARKS.langley) {
    /* may not exist yet */
  } else {
    LANDMARKS.langley = [
      { kind: 'point', off: 100, lat: -120, w: 10, d: 9, h: 48, since: 2005 },
      { kind: 'carpark', off: 40, lat: 100, w: 36, d: 44, levels: 3, since: 1995 }
    ];
  }
  /* Richmond — dense late podium field on the flats; no single branded tower */
  if (LANDMARKS.richmond) {
    LANDMARKS.richmond.push(
      { kind: 'point', off: 200, lat: -260, w: 12, d: 11, h: 110, since: 2006 },
      { kind: 'point', off: -180, lat: 240, w: 11, d: 10, h: 96, since: 2009 },
      { kind: 'point', off: 360, lat: 180, w: 12, d: 11, h: 124, since: 2014 },
      { kind: 'point', off: -320, lat: -200, w: 11, d: 10, h: 88, since: 2011 },
      { kind: 'carpark', off: 40, lat: 160, w: 52, d: 64, levels: 6, since: 1998 },
      { kind: 'carpark', off: -100, lat: -140, w: 44, d: 56, levels: 5, since: 2002 }
    );
  } else {
    LANDMARKS.richmond = [
      { kind: 'point', off: 200, lat: -260, w: 12, d: 11, h: 110, since: 2006 },
      { kind: 'point', off: -180, lat: 240, w: 11, d: 10, h: 96, since: 2009 },
      { kind: 'point', off: 360, lat: 180, w: 12, d: 11, h: 124, since: 2014 },
      { kind: 'carpark', off: 40, lat: 160, w: 52, d: 64, levels: 6, since: 1998 }
    ];
  }
  LANDMARKS.tsawwassen = [
    { kind: 'carpark', off: 120, lat: 200, w: 40, d: 50, levels: 3, since: 1990 },
    { kind: 'point', off: -80, lat: -140, w: 10, d: 9, h: 36, since: 2005 },
    { kind: 'watertower', off: 220, lat: 160, h: 28, r: 5, since: 1965 }
  ];
  LANDMARKS.bridgeport = [
    { kind: 'point', off: 100, lat: -160, w: 11, d: 10, h: 72, since: 2004 },
    { kind: 'carpark', off: 40, lat: 120, w: 40, d: 48, levels: 4, since: 1995 }
  ];
  LANDMARKS.pointroberts = [
    { kind: 'watertower', off: 80, lat: 100, h: 24, r: 4.5, since: 1960 }
  ];
  /* more Vancouver podium points along Oak */
  if (LANDMARKS.vancouver) {
    LANDMARKS.vancouver.push(
      { kind: 'point', off: 520, lat: -180, w: 11, d: 10, h: 124, since: 2006 },
      { kind: 'point', off: 640, lat: 160, w: 10, d: 10, h: 98, since: 2012 },
      { kind: 'point', off: -320, lat: -280, w: 12, d: 11, h: 156, since: 2015 },
      { kind: 'carpark', off: 40, lat: 220, w: 48, d: 64, levels: 7, since: 1978 }
    );
  }
  if (LANDMARKS.seattle) {
    LANDMARKS.seattle.push(
      /* more downtown wall peeks for ambulance long-range */
      { kind: 'point', off: -120, lat: -300, w: 15, d: 13, h: 195, since: 1982 },
      { kind: 'point', off: 200, lat: -180, w: 14, d: 12, h: 210, since: 1992 },
      { kind: 'point', off: -300, lat: -420, w: 17, d: 15, h: 245, since: 2005 },
      { kind: 'point', off: 60, lat: -260, w: 13, d: 12, h: 175, since: 1973 },
      { kind: 'point', off: 380, lat: 120, w: 11, d: 11, h: 140, since: 1965,
        text: 'First Hill / Capitol mid-tower band' },
      { kind: 'carpark', off: -40, lat: 90, w: 52, d: 68, levels: 9, since: 1972,
        nearOnly: 1 }
    );
  }
  if (LANDMARKS.bellingham) {
    LANDMARKS.bellingham.push(
      { kind: 'carpark', off: -80, lat: 140, w: 40, d: 50, levels: 5, since: 1980 },
      { kind: 'point', off: 200, lat: -180, w: 10, d: 9, h: 48, since: 2008 }
    );
  }
  if (LANDMARKS.abbotsford) {
    LANDMARKS.abbotsford.push(
      { kind: 'carpark', off: 60, lat: 100, w: 36, d: 48, levels: 4, since: 1995 }
    );
  }
  LANDMARKS.sumas_bc = [
    { kind: 'watertower', off: 80, lat: 120, h: 26, r: 4.5, since: 1955 }
  ];

  /* =========================================================================
   * HOSPITALS — multi-stage VGH, longer Oak approach, First Hill detail
   * ========================================================================= */
  if (HOSPITALS['VANCOUVER GENERAL']) {
    var vgh = HOSPITALS['VANCOUVER GENERAL'];
    vgh.approachM = 1900;
    vgh.blocks = 100;
    vgh.street = 'OAK STREET AT 12TH AVENUE';
    vgh.avenues = [
      '70TH AVE', '57TH AVE', '49TH AVE', '41ST AVE', '33RD AVE',
      '25TH AVE', '16TH AVE', '12TH AVE'
    ];
    vgh.note = 'BC-99 becomes Oak Street at the north end of the bridge; ' +
               'numbered east-west avenues cross every few blocks to 12th';
  }
  if (HOSPITALS['HARBORVIEW MEDICAL CENTER']) {
    var hvH = HOSPITALS['HARBORVIEW MEDICAL CENTER'];
    hvH.approachM = 1600;
    hvH.blocks = 90;
    hvH.street = 'JAMES STREET TO NINTH AVENUE';
    hvH.avenues = [
      '6TH AVE', '7TH AVE', '8TH AVE', '9TH AVE', 'TERRY AVE', 'BROADWAY'
    ];
  }
  if (HOSPITALS['PEACEHEALTH ST JOSEPH']) {
    HOSPITALS['PEACEHEALTH ST JOSEPH'].approachM = 1600;
    HOSPITALS['PEACEHEALTH ST JOSEPH'].blocks = 110;
    HOSPITALS['PEACEHEALTH ST JOSEPH'].avenues = [
      'ELLIS ST', 'ELECTRIC AVE', 'SQUALICUM PKWY'
    ];
  }
  if (HOSPITALS['ABBOTSFORD REGIONAL']) {
    HOSPITALS['ABBOTSFORD REGIONAL'].approachM = 1200;
    HOSPITALS['ABBOTSFORD REGIONAL'].avenues = [
      'MARSHALL RD', 'MCCALLUM RD', 'GLADWIN RD'
    ];
  }

  /* =========================================================================
   * LAST-MILE STREETWALL + AVENUE BLADES
   * =========================================================================
   *
   * city.js's last mile drew kerbs, signals and parked cars — but not the
   * buildings that MAKE a city street. approachStreetwall() places a dense
   * wall of urban archetypes either side of the approach, and avenueBlade()
   * plants the numbered cross-street signs that say Vancouver or Seattle.
   */

  function approachStreetwall(B, x, z, halfW, year, isJunction, r, cityName) {
    /* kerbs and signals still come from streetBlock */
    C.streetBlock(B, x, z, halfW, year, isJunction, r);

    var isVan = /VANCOUVER/i.test(cityName || '');
    var isRich = /RICHMOND|BRIDGEPORT|TSAWWASSEN/i.test(cityName || '');
    var isBurn = /BURNABY|COQUITLAM/i.test(cityName || '');
    var isValley = /ABBOTSFORD|CHILLIWACK|LANGLEY|SURREY/i.test(cityName || '');
    var isSea = /SEATTLE|FIRST/i.test(cityName || '');
    var isBel = /BELLINGHAM/i.test(cityName || '');
    var isMv = /MOUNT VERNON|SKAGIT/i.test(cityName || '');
    var isSedro = /SEDRO/i.test(cityName || '');
    /* Metro majors denser wall; district hospitals sparser small-town fabric */
    var vacant = isSea || isVan ? 0.06 : (isBel ? 0.10 : 0.18);
    var depth = isSea || isVan ? 11 : (isBel ? 12 : 15);

    for (var s = -1; s <= 1; s += 2) {
      var rr = C.hash01(x | 0, z | 0, s + 41);
      if (rr < vacant) continue;                  // occasional vacant lot
      var cx = x + s * (halfW + depth + rr * 6);
      var kind;
      if (isJunction) {
        kind = (isSea || isVan) ? (rr < 0.5 ? 'shop_cluster' : 'medical_block')
                                : 'shop_cluster';
      } else if (isVan) {
        /* Oak → Broadway → 12th: mid-rise wall, podium towers, shops */
        kind = rr < 0.38 ? 'midrise_apt'
             : rr < 0.58 ? 'townhouse_row'
             : rr < 0.74 ? 'shop_cluster'
             : rr < 0.88 ? 'podium_tower' : 'medical_block';
      } else if (isRich) {
        kind = rr < 0.35 ? 'podium_tower'
             : rr < 0.55 ? 'midrise_apt'
             : rr < 0.72 ? 'strip_mall'
             : rr < 0.88 ? 'shop_cluster' : 'suburban_office';
      } else if (isBurn) {
        kind = rr < 0.40 ? 'midrise_apt'
             : rr < 0.65 ? 'podium_tower'
             : rr < 0.82 ? 'townhouse_row' : 'shop_cluster';
      } else if (isValley) {
        kind = rr < 0.35 ? 'midrise_apt'
             : rr < 0.55 ? 'shop_cluster'
             : rr < 0.72 ? 'suburban_office'
             : rr < 0.88 ? 'townhouse_row' : 'medical_block';
      } else if (isSea) {
        /* First Hill: brick walkups, medical, shops — NOT freeway pads */
        kind = rr < 0.42 ? 'walkup_row'
             : rr < 0.68 ? 'medical_block'
             : rr < 0.84 ? 'shop_cluster'
             : rr < 0.94 ? 'midrise_apt' : 'townhouse_row';
      } else if (isBel) {
        kind = rr < 0.40 ? 'medical_block'
             : rr < 0.70 ? 'walkup_row'
             : rr < 0.88 ? 'shop_cluster' : 'suburban_office';
      } else if (isMv || isSedro) {
        /* district: low commercial + medical, not towers */
        kind = rr < 0.40 ? 'shop_cluster'
             : rr < 0.65 ? 'medical_block'
             : rr < 0.82 ? 'suburban_office' : 'townhouse_row';
      } else {
        kind = rr < 0.50 ? 'shop_cluster' : 'suburban_office';
      }
      /* era gate: podium towers and late medical blocks */
      if (kind === 'podium_tower' && year < 1998) kind = 'midrise_apt';
      if (kind === 'medical_block' && year < 1958) kind = 'walkup_row';
      if (kind === 'strip_mall' && year < 1975) kind = 'shop_cluster';
      C.roadside(B, kind, cx, z, rr, year);
    }
  }

  /** Blade street sign on a post — MUTCD/BC green/blue board, no logos. */
  function avenueBlade(B, x, z, halfW, label, isBC) {
    var px = x + halfW + 2.2;
    B.trim.box(px, 0, z, px, 3.1, z, 0.16, 0.16);
    /* the blade itself: blank colour mass; the name is for the data layer /
     * future text path — geometry is the green rectangle */
    B.wall.box(px, 2.6, z, px, 3.2, z, 0.08, Math.min(4.8, 1.2 + (label || '').length * 0.18));
    /* secondary post on the far side */
    var px2 = x - halfW - 2.2;
    B.trim.box(px2, 0, z, px2, 3.1, z, 0.16, 0.16);
    B.wall.box(px2, 2.6, z, px2, 3.2, z, 0.08, Math.min(4.8, 1.2 + (label || '').length * 0.18));
    /* painted crosswalk already from streetBlock at junctions */
  }

  C.approachStreetwall = approachStreetwall;
  C.avenueBlade = avenueBlade;
  C.RS = RS;
  C.STRIPS = STRIPS;
  C.CITIES = CITIES;
  C.LANDMARKS = LANDMARKS;
  C.FOOTPRINT = FOOTPRINT;
  C.HOSPITALS = HOSPITALS;

  /* stamp for diagnostics */
  C.METRO = {
    version: 3,
    note: 'Richmond densified on Peace Arch; Tsawwassen + Point Roberts exclave ' +
          'path; Eastern Metro Coquitlam/Burnaby — v5.04'
  };

  console.log('[city_metro] urban fabric online — strips:',
              Object.keys(STRIPS).length,
              'RS kinds:', Object.keys(RS).length);
})(window);
