/* city.js — the skylines, and the last mile to the ambulance entrance.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * ---------------------------------------------------------------------------
 * SCOPE (Douglas, after the St Joe / Sunset→Ellis→Squalicum pass):
 *
 *   Seattle and Vancouver are ginormous. We are NOT rebuilding those cities.
 *   We only care about the TRUE approaches down the specific city-driving
 *   streets to the ambulance bay:
 *
 *     HARBORVIEW  — I-5 Exit 164A → James St → Ninth Ave / First Hill
 *     VGH         — Oak Street Bridge landing → Oak St north to 12th
 *     ST JOE      — Sunset → Ellis → Squalicum Pkwy  (already the model)
 *
 *   Freeway miles get exit-frontage silhouettes and a distant skyline.
 *   Dense street fabric, medical blocks, walk-ups and house rows live ONLY
 *   in the last ~1–2 km of city street. Do not go super nuts mid-corridor.
 *
 * ---------------------------------------------------------------------------
 * Douglas, naming the biggest remaining deficit:
 *
 *   "the urban areas of Seattle, Everett, Vancouver, and so forth need serious
 *    building 3D model fleshing of their skylines and the street-driving of the
 *    final approaches of the last mile to the hospital need to be genuine
 *    city-street-driving for the last bit to the ambulance entrance in the
 *    medical facilities"
 *
 * and then, correctly: "you had partially done it but only for St Joe's."
 *
 * That is exactly right. `fetch_bellingham.py` pulled Bellingham's NAMED street
 * network -- Sunset, the turn at Ellis, the approach past the medical district
 * -- and extended the stage onto Squalicum Parkway where St Joseph actually is.
 * It was the right piece of work and it was done once, for one hospital, on
 * one stage. Harborview and VGH get the SAME KIND of last-mile work — not a
 * full metro rebuild. Skagit Valley, United General, etc. stay district-scale.
 *
 * This module is the general answer, and it has two halves.
 *
 * ---------------------------------------------------------------------------
 * HALF ONE: THE SKYLINE
 *
 * A city read from a freeway is MASSING, not architecture. You see a cluster
 * of towers, a shoulder of mid-rise around it, and a spread of low-rise going
 * out to the suburbs -- and what tells you WHICH city is the profile: how tall
 * the tallest thing is, how tightly it clusters, and whether the towers stand
 * on a flat delta or climb a hillside.
 *
 * So a downtown is a `core`: a centre on the stage's own scale, a radius, a
 * peak height, and a character. Buildings are placed by a seeded hash on a
 * grid, and their height falls off from the centre by a curve that is chosen
 * per city -- Seattle's First Hill and downtown are two peaks with a saddle
 * between them, Vancouver's West End is a broad plateau of slim residential
 * towers, and Everett is one small cluster on a bluff.
 *
 * ERA IS THE POINT, as everywhere else in this game. A skyline is the most
 * dated object in a landscape: drive Seattle in 1955 and the tallest thing is
 * Smith Tower, in 1965 the Space Needle stands almost alone, by 1990 Columbia
 * Center dominates, and Vancouver's downtown peninsula is essentially a
 * 1990s-2010s invention. `builtBy` gates every tower band, so the skyline
 * grows as you change decade -- which is the clearest demonstration of the era
 * system the game has, and it costs one comparison per building.
 *
 * NO BRANDING, NO NAMED BUILDINGS. Massing and dates only, per the standing
 * archetype rule. A tower reads as a tower of its decade; nothing claims to be
 * anybody's headquarters.
 *
 * ---------------------------------------------------------------------------
 * HALF TWO: THE LAST MILE
 *
 * A freeway does not go to a hospital. The last mile of every one of these
 * runs is city street, and it should drive like one: narrower lanes, a parking
 * lane, kerbs and footways, signalised intersections that actually stop you,
 * crosswalks, street trees, parked cars either side -- and, at the end, the
 * ambulance entrance itself under its canopy, which is the thing the whole run
 * has been for.
 *
 * Implemented as an APPROACH that dresses the final stretch of whatever stage
 * the mission ends on, rather than as new geometry per hospital. That choice
 * is deliberate and worth defending: bespoke street extracts for six hospitals
 * would be six Overpass pulls, six DEM drapes and six chances for one of them
 * to be subtly wrong, and it would still leave the seventh hospital undressed.
 * A general approach dresses every destination in the game, including the ones
 * added after this was written.
 *
 * The carriageway genuinely narrows -- ac_set_roadway() is told about it, so
 * the sim knows the road got tighter -- the posted limit drops, and the goal
 * becomes the canopy.
 */
(function (global) {
  'use strict';

  var T = null;

  function mat(colour, opts) {
    var key = colour + '|' + (opts || '');
    if (!MATS[key]) {
      var o = { color: colour, flatShading: true };
      if (opts === 'glass') { o.transparent = true; o.opacity = 0.82; }
      MATS[key] = new T.MeshLambertMaterial(o);
    }
    return MATS[key];
  }
  var MATS = {};

  /* ---- THE CITIES ---------------------------------------------------------
   *
   * `at` is a fraction along the stage, or `mp` on the stage's own milepost
   * scale. `radius` is metres from the core centre out to where downtown stops
   * being downtown. `peak` is the tallest building in the modern era, metres.
   *
   * `profile` decides how height falls off from the centre:
   *   spike     one tight cluster, falling away fast          (Everett)
   *   twin      two peaks with a saddle                       (Seattle)
   *   plateau   a broad field of similar towers               (Vancouver)
   *   ridge     low and long, no tower band at all            (Bellingham,
   *                                                            Mount Vernon)
   *
   * `builtBy` is the year the tower band reached roughly its present height,
   * and it is the era gate. These are matters of public record about when
   * cities acquired their skylines, not claims about any particular building.
   */
  var CITIES = {
    harborview_i5: [
      { id: 'bellingham', name: 'BELLINGHAM', mp: 253.5, radius: 1100,
        peak: 72, profile: 'ridge', builtBy: 1965, density: 0.62 },
      /* County seat on I-5 — readable from the road AND from a helo in the
       * valley. Downtown west of the freeway, hospital / College Way east. */
      { id: 'mountvernon', name: 'MOUNT VERNON', mp: 226.5, radius: 1100,
        peak: 42, profile: 'ridge', builtBy: 1965, density: 0.58,
        note: 'Skagit County seat: river downtown, hospital, College Way — ' +
              'helo-visible layout, not a full rebuild' },
      { id: 'burlington', name: 'BURLINGTON', mp: 230.0, radius: 800,
        peak: 28, profile: 'ridge', builtBy: 1965, density: 0.50,
        note: 'north of the two Skagit I-5 trusses — Exit 230 commercial ridge' },
      { id: 'marysville', name: 'MARYSVILLE', mp: 199.5, radius: 900,
        peak: 32, profile: 'ridge', builtBy: 1970, density: 0.55,
        note: 'Exit 199–200 / Quil Ceda — pie-town + freeway frontage' },
      /* Oak Harbor / NAS Whidbey — OFF the I-5 corridor (city.lat). Compressed
       * west of the road so helo intercepts from Whidbey have a navy-town
       * silhouette to fly past; not 1:1 island geography. */
      { id: 'oakharbor', name: 'OAK HARBOR', mp: 228.0, radius: 900,
        peak: 28, profile: 'ridge', builtBy: 1960, density: 0.52,
        lat: -5200,
        note: 'NAS Whidbey / Oak Harbor island town — west of I-5 for helo ' +
              'views only (compressed lateral). Hangars, marina, low ridge.' },
      { id: 'everett', name: 'EVERETT', mp: 193.5, radius: 1400,
        peak: 110, profile: 'spike', builtBy: 1970, density: 0.78,
        note: 'Boeing + naval waterfront city — urban from I-5, not a lone ' +
              'spike; NS Everett ships west of the road' },
      { id: 'lynnwood', name: 'LYNNWOOD', mp: 181.0, radius: 1200,
        peak: 85, profile: 'ridge', builtBy: 1985, density: 0.72,
        note: 'Alderwood / 196th — moderate continuous suburbia, not empty ' +
              'until Northgate' },
      /* Northgate / north Seattle — urban BEFORE Ship Canal (user: low 180s /
       * high 170s should already feel Seattle; mall is the tell at ~175). */
      { id: 'northgate', name: 'NORTHGATE', mp: 175.0, radius: 1300,
        peak: 95, profile: 'ridge', builtBy: 1965, density: 0.82,
        note: 'Northgate Mall + mid-rise north Seattle — full urban intensity ' +
              'well before Exit 168' },
      /* SEATTLE silhouette: farM shortened so fabric/urban peeks arrive by
       * mid-170s, not only at Ship Canal. Last-mile streets still James. */
      { id: 'seattle', name: 'SEATTLE', mp: 166.5, radius: 1800,
        peak: 310, profile: 'twin', builtBy: 1990, density: 0.62,
        reach: 28000, farM: 14000,
        note: 'skyline + moderate urban from Everett/Northgate south; ' +
              'last-mile city driving is James / First Hill only' },
      /* Foothills along the I-5 corridor (forest/rock ridgelines, not towers) */
      { id: 'chuckanut', name: 'CHUCKANUT', mp: 246.0, radius: 2400,
        peak: 420, relief: 140, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 1200, lobes: 6,
        note: 'Chuckanut / Blanchard mass west of I-5 south of Bellingham' },
      { id: 'cultus', name: 'CULTUS MOUNTAIN', mp: 232.0, radius: 2200,
        peak: 480, relief: 160, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 1600, lobes: 6,
        note: 'Cultus Mountain east of I-5 / Skagit valley' },
      { id: 'lake_samish_hills', name: 'LAKE SAMISH HILLS', mp: 240.0, radius: 1600,
        peak: 260, relief: 80, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 800, lobes: 4,
        note: 'Shorter hills around Lake Samish corridor' }
    ],
    /* peacearch_vgh centreline: Bellingham f=0 → Peace Arch f≈0.44 → VGH f=1.
     * City pins must track that — Blaine is NOT at f=0.04 (that is Bellingham). */
    peacearch_vgh: [
      { id: 'bellingham_n', name: 'BELLINGHAM', at: 0.03, radius: 900,
        peak: 60, profile: 'ridge', builtBy: 1965, density: 0.48,
        note: 'north edge of Bellingham as the Peace Arch run leaves town' },
      { id: 'blaine', name: 'BLAINE', at: 0.42, radius: 550,
        peak: 24, profile: 'ridge', builtBy: 1960, density: 0.42,
        note: 'US side of Peace Arch — border plaza town, not tower city' },
      { id: 'whiterock', name: 'WHITE ROCK', at: 0.49, radius: 650,
        peak: 42, profile: 'ridge', builtBy: 1980, density: 0.44,
        note: 'beach-ridge silhouette just north of the Arch on BC-99' },
      { id: 'surrey_s', name: 'SOUTH SURREY', at: 0.58, radius: 800,
        peak: 52, profile: 'ridge', builtBy: 1995, density: 0.42 },
      { id: 'delta', name: 'DELTA / LADNER', at: 0.72, radius: 700,
        peak: 48, profile: 'ridge', builtBy: 1990, density: 0.40,
        note: 'freeway silhouette toward the Oak Street approach' },
      { id: 'richmond', name: 'RICHMOND', at: 0.82, radius: 950,
        peak: 95, profile: 'plateau', builtBy: 2005, density: 0.46,
        note: 'late skyline from the freeway — city-street density starts at Oak' },
      /* VANCOUVER silhouette from Oak Street Bridge. Plateau of slim towers.
       * Dense fabric = Oak St approach to VGH only, not the whole peninsula. */
      { id: 'vancouver', name: 'VANCOUVER', at: 0.93, radius: 1200,
        peak: 200, profile: 'plateau', builtBy: 2000, density: 0.52,
        note: 'skyline wall from the bridge; street driving is Oak → 12th / VGH' }
    ],
    /* Re-pinned 2026-09-17 to the roads these tracks actually drive:
     * Fraser Highway, 176 Street, the SFPR, Hwy 17A, Hwy 99 through Richmond
     * and the Oak Street Bridge. Surrey City Centre and Burnaby are not on
     * this route; Cloverdale, North Delta and Richmond are. */
    fraser_vgh: [
      { id: 'abbotsford', name: 'ABBOTSFORD', at: 0.08, radius: 700,
        peak: 42, profile: 'ridge', builtBy: 1990, density: 0.42 },
      { id: 'aldergrove', name: 'ALDERGROVE', at: 0.235, radius: 400,
        peak: 28, profile: 'ridge', builtBy: 1985, density: 0.36 },
      { id: 'langley', name: 'LANGLEY', at: 0.38, radius: 600,
        peak: 42, profile: 'ridge', builtBy: 1995, density: 0.38 },
      { id: 'cloverdale', name: 'CLOVERDALE', at: 0.409, radius: 500,
        peak: 30, profile: 'ridge', builtBy: 1980, density: 0.40 },
      { id: 'north_delta', name: 'NORTH DELTA', at: 0.56, radius: 700,
        peak: 40, profile: 'ridge', builtBy: 1990, density: 0.36,
        note: 'seen across the river flats from the SFPR' },
      { id: 'richmond', name: 'RICHMOND', at: 0.877, radius: 950,
        peak: 95, profile: 'plateau', builtBy: 2005, density: 0.46 },
      { id: 'vancouver', name: 'VANCOUVER', at: 0.95, radius: 1100,
        peak: 200, profile: 'plateau', builtBy: 2000, density: 0.50,
        note: 'same VGH last-mile scope as peacearch_vgh' }
    ],
    /* Highway 1 on the North Shore (2026-09-18) */
    hwy1_northshore: [
      { id: 'northvan_tc', name: 'NORTH VANCOUVER', at: 0.50, radius: 1100,
        peak: 120, profile: 'plateau', builtBy: 2005, density: 0.48,
        note: 'Lonsdale towers below the Upper Levels' },
      { id: 'westvan_tc', name: 'WEST VANCOUVER', at: 0.90, radius: 800,
        peak: 60, profile: 'ridge', builtBy: 1995, density: 0.40,
        note: 'Park Royal / Ambleside seen from the Upper Levels' }
    ],
    /* the Trans-Canada proper (2026-09-18): the cities Highway 1 passes */
    transcanada_vgh: [
      { id: 'langley_tc', name: 'LANGLEY', at: 0.265, radius: 700,
        peak: 42, profile: 'ridge', builtBy: 1995, density: 0.40 },
      { id: 'portkells_tc', name: 'PORT KELLS', at: 0.386, radius: 500,
        peak: 30, profile: 'ridge', builtBy: 1990, density: 0.34,
        note: 'industrial flats at 176 Street' },
      { id: 'coquitlam_tc', name: 'COQUITLAM', at: 0.607, radius: 800,
        peak: 60, profile: 'ridge', builtBy: 2000, density: 0.44 },
      { id: 'burnaby_tc', name: 'BURNABY', at: 0.75, radius: 1100,
        peak: 140, profile: 'plateau', builtBy: 2005, density: 0.50,
        note: 'Lougheed / Brentwood towers north of the freeway' },
      { id: 'vancouver_tc', name: 'VANCOUVER', at: 0.93, radius: 1200,
        peak: 200, profile: 'plateau', builtBy: 2000, density: 0.50,
        note: 'East 12th / Mount Pleasant into the VGH last mile' }
    ],
    lynden_vgh: [
      { id: 'lynden', name: 'LYNDEN', at: 0.06, radius: 500,
        peak: 32, profile: 'ridge', builtBy: 1965, density: 0.44 },
      { id: 'aldergrove', name: 'ALDERGROVE', at: 0.263, radius: 400,
        peak: 28, profile: 'ridge', builtBy: 1985, density: 0.36 },
      { id: 'langley', name: 'LANGLEY', at: 0.38, radius: 600,
        peak: 42, profile: 'ridge', builtBy: 1995, density: 0.38 },
      { id: 'cloverdale', name: 'CLOVERDALE', at: 0.431, radius: 500,
        peak: 30, profile: 'ridge', builtBy: 1980, density: 0.40 },
      { id: 'north_delta', name: 'NORTH DELTA', at: 0.58, radius: 700,
        peak: 40, profile: 'ridge', builtBy: 1990, density: 0.36 },
      { id: 'richmond', name: 'RICHMOND', at: 0.878, radius: 950,
        peak: 95, profile: 'plateau', builtBy: 2005, density: 0.46 },
      { id: 'vancouver', name: 'VANCOUVER', at: 0.96, radius: 1100,
        peak: 200, profile: 'plateau', builtBy: 2000, density: 0.50 }
    ],
    /* the truck crossing: the port of entry plaza, Hazelmere farmland, then
     * Cloverdale before the Fraser Highway */
    pacific_hwy15: [
      { id: 'pacific_port', name: 'PACIFIC HWY PORT OF ENTRY', at: 0.09, radius: 400,
        peak: 14, profile: 'ridge', builtBy: 1975, density: 0.30,
        note: 'customs plaza and the truck queue, not a town' },
      { id: 'cloverdale_15', name: 'CLOVERDALE', at: 0.86, radius: 600,
        peak: 30, profile: 'ridge', builtBy: 1980, density: 0.42 }
    ],
    baker_stjoe: [
      /* St Joe is on Squalicum Parkway after Ellis, not the CBD peak.
       * Anchor near I-5 / Barkley so the strip + bridge sit in-town; hospital
       * landmark is offset west onto the Squalicum approach. */
      { id: 'bellingham', name: 'BELLINGHAM', mp: 0.15, radius: 1600,
        peak: 72, profile: 'ridge', builtBy: 1965, density: 0.72 },
      /* ---- FOOTHILLS (lesser mountains, not towers) ---------------------
       * Douglas: not just Table Mountain at Picture Lake — shorter formations
       * near Kendall and all the way down the valley. kind:'foothill' draws
       * forest/rock ridge lobes (green/rock materials, relative relief — never
       * city wall white towers). peak = catalogue summit cue; relief = metres
       * of visual rise above the road. */
      { id: 'galbraith', name: 'GALBRAITH / LOOKOUT', mp: 4.5, radius: 2200,
        peak: 380, relief: 110, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 1100, lobes: 6,
        note: 'Galbraith / Lookout mass south of east Bellingham' },
      /* Hilltop crest band (Deming → Kendall) — lesser hills, not towers */
      { id: 'hilltop_hills', name: 'HILLTOP HILLS', mp: 21.6, radius: 1500,
        peak: 200, relief: 55, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 750, lobes: 4,
        note: 'Lesser hills at Hilltop / St Peter crest west of Kendall' },
      { id: 'sumas_mtn', name: 'SUMAS MOUNTAIN', mp: 22.9, radius: 2600,
        peak: 520, relief: 130, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 1300, lobes: 6,
        note: 'Sumas Mountain — the big wall above Kendall / 547 country' },
      /* Hills toward 547 / South Pass / quarry from the highway */
      { id: 'kendall_547_hills', name: 'KENDALL / 547 HILLS', mp: 23.2, radius: 1600,
        peak: 260, relief: 70, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 950, lobes: 5,
        note: 'Lesser hills north of Kendall toward South Pass & quarry country' },
      { id: 'kendall_hills', name: 'KENDALL HILLS', mp: 25.5, radius: 1700,
        peak: 280, relief: 75, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 900, lobes: 5,
        note: 'Shorter hills opposite Sumas Mtn near Maple Falls approach' },
      /* ---- ALPINE MOUNTAIN WALL (v6.51) ---------------------------------
       * Douglas: east from Church Mountain around to Skyline Ridge, connecting
       * to Shuksan and Mount Baker proper — rock/snow ridge chain, grounded
       * (putTerrain), NOT green midair slabs. kind:'alpine_ridge' draws even
       * when valley foothills are skipped above MP 36.
       *
       * Lateral: westbound on 542, +lat = left ≈ south (Baker / Skyline),
       * -lat = right ≈ north (Church / Shuksan / Table). */
      { id: 'church_mtn', name: 'CHURCH MOUNTAIN', mp: 34.5, radius: 2600,
        peak: 1860, relief: 150, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'alpine_ridge', side: -1, offset: 2200, lobes: 6,
        note: 'Church Mountain — wall starts north of Glacier / Rim' },
      { id: 'nooksack_high_wall', name: 'NOOKSACK HIGH WALL', mp: 39.5, radius: 2400,
        peak: 1700, relief: 140, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'alpine_ridge', side: -1, offset: 2100, lobes: 5,
        note: 'High wall continuing east of Church toward the powerhouse band' },
      { id: 'powerhouse_wall', name: 'POWERHOUSE WALL', mp: 42.5, radius: 2500,
        peak: 1800, relief: 145, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'alpine_ridge', side: 1, offset: 2300, lobes: 5,
        note: 'Mountain wall south of the powerhouse climb' },
      { id: 'austin_pass_wall', name: 'AUSTIN PASS WALL', mp: 48.5, radius: 2400,
        peak: 1900, relief: 155, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'alpine_ridge', side: 1, offset: 2400, lobes: 5, snowCap: true,
        note: 'Wall toward Austin Pass / ski approach' },
      { id: 'heather_wall', name: 'HEATHER MEADOWS WALL', mp: 51.5, radius: 2200,
        peak: 1950, relief: 150, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'alpine_ridge', side: 1, offset: 2200, lobes: 5, snowCap: true,
        note: 'Heather Meadows ridge wall' },
      { id: 'table_mtn', name: 'TABLE MOUNTAIN', mp: 54.6, radius: 2000,
        peak: 1742, relief: 130, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'alpine_ridge', side: -1, offset: 1800, lobes: 5, snowCap: true,
        note: 'Table Mountain / Picture Lake ridgeline — rock+snow, not green boxes' },
      { id: 'skyline_ridge', name: 'SKYLINE RIDGE', mp: 53.8, radius: 2800,
        peak: 2100, relief: 175, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'alpine_ridge', side: 1, offset: 3000, lobes: 6, snowCap: true,
        note: 'Skyline Ridge / Divide — connects wall toward Baker' },
      { id: 'mt_shuksan', name: 'MOUNT SHUKSAN', mp: 55.2, radius: 3400,
        peak: 2783, relief: 210, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'alpine_ridge', side: -1, offset: 4800, lobes: 7,
        snowCap: true, farPeak: true,
        note: 'Mount Shuksan — far north-east massif from Artist Point' },
      { id: 'mt_baker', name: 'MOUNT BAKER', mp: 54.2, radius: 4000,
        peak: 3286, relief: 250, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'alpine_ridge', side: 1, offset: 5200, lobes: 8,
        snowCap: true, farPeak: true,
        note: 'Mount Baker proper — snow volcano mass south of the highway' }
    ],
    skagit_sr20: [
      { id: 'sedrowoolley', name: 'SEDRO-WOOLLEY', at: 0.12, radius: 700,
        peak: 28, profile: 'ridge', builtBy: 1950, density: 0.55,
        note: 'Metcalf / State — WSDOT MP ~61 SR-9 junction band' },
      { id: 'burlington', name: 'BURLINGTON', at: 0.27, radius: 900,
        peak: 32, profile: 'ridge', builtBy: 1965, density: 0.58,
        note: 'Exit 230 / Avon — WSDOT ~MP 57' },
      { id: 'anacortes_peek', name: 'ANACORTES', at: 0.48, radius: 700,
        peak: 24, profile: 'ridge', builtBy: 1960, density: 0.40,
        note: 'Fidalgo west of Swinomish (MP 50.85)' },
      { id: 'oakharbor', name: 'OAK HARBOR', at: 0.88, radius: 900,
        peak: 28, profile: 'ridge', builtBy: 1960, density: 0.52,
        note: 'Oak Harbor main street before Ault Field (MP 35–38)' },
      { id: 'naswhidbey', name: 'NAS WHIDBEY', at: 0.97, radius: 800,
        peak: 22, profile: 'ridge', builtBy: 1942, density: 0.48,
        note: 'Ault Field Rd — WSDOT MP 35.0 north of the gate' }
    ],
    /* Lake Padden → Alabama Hill → Whatcom shore → Britton → 542 */
    whatcom_lakes: [
      { id: 'padden', name: 'LAKE PADDEN', at: 0.06, radius: 500,
        peak: 22, profile: 'ridge', builtBy: 1965, density: 0.28,
        note: 'City park / Yew Street fringe south of town' },
      { id: 'alabama_hill', name: 'ALABAMA HILL', at: 0.58, radius: 600,
        peak: 36, profile: 'ridge', builtBy: 1960, density: 0.42,
        note: 'Electric / Alabama climb — Whatcom Falls approach' },
      { id: 'whatcom_shore', name: 'LAKE WHATCOM', at: 0.78, radius: 700,
        peak: 28, profile: 'ridge', builtBy: 1970, density: 0.30,
        note: 'North Shore Drive / Electric shoreline fabric' },
      { id: 'britton', name: 'BRITTON', at: 0.94, radius: 420,
        peak: 18, profile: 'ridge', builtBy: 1980, density: 0.32,
        note: 'Britton Road HV corridor — WSDOT MP 2.79 on 542' }
    ],
    /* Lake Padden / Whatcom / Alabama → Britton → 542 */
    whatcom_lakes: [
      { id: 'padden', name: 'LAKE PADDEN', at: 0.06, radius: 500,
        peak: 16, profile: 'ridge', builtBy: 1960, density: 0.28,
        note: 'Yew Street Road fringe at Lake Padden' },
      { id: 'alabama', name: 'ALABAMA HILL', at: 0.55, radius: 600,
        peak: 32, profile: 'ridge', builtBy: 1965, density: 0.42,
        note: 'Electric Avenue climb off Lakeway' },
      { id: 'northshore', name: 'NORTH SHORE', at: 0.78, radius: 500,
        peak: 18, profile: 'ridge', builtBy: 1970, density: 0.30,
        note: 'Lake Whatcom North Shore Drive' },
      { id: 'britton', name: 'BRITTON', at: 0.94, radius: 400,
        peak: 14, profile: 'ridge', builtBy: 1980, density: 0.25,
        note: 'Britton Road approach to SR-542 HV corridor' }
    ],
    /* SR-11 + Burlington Blvd: SR-20 Burlington → Blvd → Bow → Larrabee →
     * Fairhaven → Lakeway/Woburn (extended south by stub suture). */
    chuckanut_sr11: [
      { id: 'burlington', name: 'BURLINGTON', at: 0.04, radius: 700,
        peak: 28, profile: 'ridge', builtBy: 1955, density: 0.50,
        note: 'SR-20 × North Burlington Blvd — south end of the continuous run' },
      { id: 'bow_edison', name: 'BOW / EDISON', at: 0.30, radius: 420,
        peak: 14, profile: 'ridge', builtBy: 1950, density: 0.22,
        note: 'Skagit flats where Blvd has become SR-11 Chuckanut' },
      { id: 'larrabee', name: 'LARRABEE', at: 0.65, radius: 500,
        peak: 18, profile: 'ridge', builtBy: 1960, density: 0.18,
        note: 'State park / cliff-band cabin fringe on Chuckanut Drive' },
      { id: 'fairhaven', name: 'FAIRHAVEN', at: 0.80, radius: 700,
        peak: 36, profile: 'ridge', builtBy: 1975, density: 0.48,
        note: 'Historic Fairhaven — 12th / Harris / Old Fairhaven Parkway' },
      { id: 'bellingham', name: 'BELLINGHAM', at: 0.94, radius: 1100,
        peak: 72, profile: 'ridge', builtBy: 1965, density: 0.58,
        note: 'Lakeway corridor into town — Woburn / Exit 253 band' }
    ],
    nooksack_sr9: [
      { id: 'deming', name: 'DEMING', at: 0.03, radius: 500,
        peak: 20, profile: 'ridge', builtBy: 1950, density: 0.36 },
      { id: 'vanzandt', name: 'VAN ZANDT', at: 0.12, radius: 420,
        peak: 16, profile: 'ridge', builtBy: 1955, density: 0.28,
        note: 'valley hamlet south of Deming on SR-9' },
      { id: 'acme', name: 'ACME', at: 0.38, radius: 450,
        peak: 18, profile: 'ridge', builtBy: 1950, density: 0.30 },
      { id: 'wickersham', name: 'WICKERSHAM', at: 0.55, radius: 400,
        peak: 14, profile: 'ridge', builtBy: 1950, density: 0.22 },
      { id: 'sedrowoolley', name: 'SEDRO-WOOLLEY', at: 0.94, radius: 700,
        peak: 28, profile: 'ridge', builtBy: 1955, density: 0.52,
        note: 'Metcalf / State St mill-and-main fabric into United General' },
      /* ---- South Fork valley foothills (v6.50) — Deming → Sedro-Woolley --
       * Same fixed system as Kendall/547: multi-tier grounded mounds +
       * putTerrain/vegFooting. East side = higher Cascade-front hills;
       * west = lower rolling hills. Spaced so the whole Mud Cut reads
       * enclosed, not a flat strip of farms with floating green boxes. */
      { id: 'deming_east_hills', name: 'DEMING EAST HILLS', at: 0.06, radius: 1800,
        peak: 280, relief: 80, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 900, lobes: 5,
        note: 'Hills east of Deming / Nugent as SR-9 turns south' },
      { id: 'deming_west_hills', name: 'DEMING WEST HILLS', at: 0.08, radius: 1500,
        peak: 180, relief: 50, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 800, lobes: 4,
        note: 'Lower hills west of the Deming junction band' },
      { id: 'vanzandt_east_hills', name: 'VAN ZANDT EAST HILLS', at: 0.16, radius: 1900,
        peak: 300, relief: 85, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 950, lobes: 5,
        note: 'Cascade-front hills above Van Zandt' },
      { id: 'clipper_west_hills', name: 'CLIPPER WEST HILLS', at: 0.24, radius: 1600,
        peak: 200, relief: 55, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 850, lobes: 4,
        note: 'West hills at Clipper / mid-valley' },
      { id: 'acme_east_hills', name: 'ACME EAST HILLS', at: 0.38, radius: 2000,
        peak: 320, relief: 90, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 1000, lobes: 6,
        note: 'Hills east of Acme — Blue Mountain Grill country' },
      { id: 'acme_west_hills', name: 'ACME WEST HILLS', at: 0.40, radius: 1600,
        peak: 200, relief: 55, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 800, lobes: 4,
        note: 'West rolling hills opposite Acme' },
      { id: 'wickersham_east_hills', name: 'WICKERSHAM EAST HILLS', at: 0.55, radius: 1900,
        peak: 300, relief: 80, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 950, lobes: 5,
        note: 'Hills above Wickersham / South Fork approach' },
      { id: 'wickersham_west_hills', name: 'WICKERSHAM WEST HILLS', at: 0.58, radius: 1500,
        peak: 180, relief: 50, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 750, lobes: 4,
        note: 'West hills mid-corridor south of Acme' },
      { id: 'southfork_east_hills', name: 'SOUTH FORK EAST HILLS', at: 0.68, radius: 1800,
        peak: 280, relief: 75, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 900, lobes: 5,
        note: 'Hills at the South Fork Nooksack bridge band' },
      { id: 'skagit_line_hills', name: 'SKAGIT LINE HILLS', at: 0.82, radius: 1600,
        peak: 220, relief: 60, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 850, lobes: 4,
        note: 'Last Cascade-front hills before the Skagit flats open' },
      { id: 'sedro_north_hills', name: 'SEDRO NORTH HILLS', at: 0.88, radius: 1400,
        peak: 160, relief: 45, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 700, lobes: 4,
        note: 'Low hills north of Sedro-Woolley as the valley opens' }
    ],
    /* Own track Bellingham→Peace Arch: use `at` fracs of THIS file (not
     * harborview MPs). Ferndale ~0.37, Blaine ~0.97, Arch ~1.0. */
    i5_north_peacearch: [
      { id: 'bellingham', name: 'BELLINGHAM', at: 0.04, radius: 1200,
        peak: 72, profile: 'ridge', builtBy: 1965, density: 0.68 },
      { id: 'ferndale', name: 'FERNDALE', at: 0.37, radius: 700,
        peak: 32, profile: 'ridge', builtBy: 1975, density: 0.52,
        note: 'Main Street / I-5 exit commercial ridge' },
      { id: 'blaine', name: 'BLAINE', at: 0.96, radius: 600,
        peak: 26, profile: 'ridge', builtBy: 1960, density: 0.48,
        note: 'Peace Arch approach — border plaza + low main street' }
    ],
    /* Small Whatcom cities — ridge only; massing from municipal form, not towers */
    everson_north: [
      { id: 'everson', name: 'EVERSON', at: 0.55, radius: 420,
        peak: 18, profile: 'ridge', builtBy: 1955, density: 0.34 },
      { id: 'nooksack', name: 'NOOKSACK', at: 0.82, radius: 400,
        peak: 16, profile: 'ridge', builtBy: 1955, density: 0.28 }
    ],
    sumas_north: [
      { id: 'sumas', name: 'SUMAS', at: 0.88, radius: 400,
        peak: 20, profile: 'ridge', builtBy: 1955, density: 0.40,
        note: 'Cherry St border town — grocery, fuel, dairy, motel (City of Sumas)' }
    ],
    sumas_abbotsford: [
      { id: 'sumas', name: 'SUMAS', at: 0.08, radius: 400,
        peak: 20, profile: 'ridge', builtBy: 1955, density: 0.40 },
      { id: 'abbotsford', name: 'ABBOTSFORD', at: 0.88, radius: 900,
        peak: 48, profile: 'ridge', builtBy: 1990, density: 0.52 }
    ],
    lynden_west: [
      { id: 'lynden', name: 'LYNDEN', at: 0.45, radius: 550,
        peak: 32, profile: 'ridge', builtBy: 1965, density: 0.48,
        note: 'Dutch dairy town — creamery silos + Front St / Guide Meridian retail' }
    ],
    lynden_sr546: [
      { id: 'lynden', name: 'LYNDEN', at: 0.85, radius: 550,
        peak: 32, profile: 'ridge', builtBy: 1965, density: 0.48 }
    ],
    axton_west: [
      { id: 'ferndale', name: 'FERNDALE', at: 0.80, radius: 520,
        peak: 30, profile: 'ridge', builtBy: 1975, density: 0.44 }
    ],
    polerd_west: [
      { id: 'custer', name: 'CUSTER', at: 0.75, radius: 400,
        peak: 14, profile: 'ridge', builtBy: 1955, density: 0.22 }
    ],
    kendall_sr547: [
      { id: 'kendall', name: 'KENDALL', at: 0.02, radius: 400,
        peak: 14, profile: 'ridge', builtBy: 1955, density: 0.26 },
      { id: 'sumas', name: 'SUMAS', at: 0.95, radius: 400,
        peak: 20, profile: 'ridge', builtBy: 1955, density: 0.40 },
      /* ---- Lesser hills + Sumas wall (v6.49: fixed mound + veg footing) --
       * Douglas: South Pass / quarry / Hilltop / Kendall country must use the
       * same multi-tier grounded foothills as Baker, not floating green slabs. */
      { id: 'kendall_west_hills', name: 'KENDALL WEST HILLS', at: 0.10, radius: 1400,
        peak: 180, relief: 50, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 800, lobes: 4,
        note: 'Low hills west of 547 just north of Kendall corner' },
      { id: 'southpass_hills_547', name: 'SOUTH PASS HILLS', at: 0.28, radius: 2000,
        peak: 240, relief: 75, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 950, lobes: 5,
        note: 'Lesser hills toward South Pass Rd / Limestone / pottery band' },
      { id: 'sumas_mtn_547', name: 'SUMAS MOUNTAIN', at: 0.48, radius: 2800,
        peak: 520, relief: 125, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 1100, lobes: 7,
        note: 'Sumas Mountain from SR-547 — grounded mounds, not midair boxes' },
      { id: 'reese_quarry_hills', name: 'REESE HILL / QUARRY', at: 0.58, radius: 1500,
        peak: 320, relief: 65, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 700, lobes: 4, rockier: true,
        note: 'Quarry / Reese Hill band north of South Pass on 547' },
      { id: 'sumas_approach_hills', name: 'SUMAS APPROACH HILLS', at: 0.78, radius: 1600,
        peak: 200, relief: 55, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 850, lobes: 4,
        note: 'Rolling hills on the west as 547 nears Sumas' }
    ],
    /* South Pass Road — west off 547; lesser hills both sides of the gravel country */
    southpass_rd: [
      { id: 's_pass_east_ridge', name: 'SOUTH PASS EAST RIDGE', at: 0.25, radius: 1700,
        peak: 230, relief: 70, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 700, lobes: 5,
        note: 'Hills between South Pass Rd and 547 / Sumas Mountain' },
      { id: 's_pass_west_ridge', name: 'SOUTH PASS WEST RIDGE', at: 0.45, radius: 1800,
        peak: 220, relief: 68, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 750, lobes: 5,
        note: 'West side of South Pass Road — lesser ridge country' },
      { id: 's_pass_far_hills', name: 'SOUTH PASS FAR HILLS', at: 0.72, radius: 1500,
        peak: 200, relief: 55, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 900, lobes: 4,
        note: 'Further west toward the Nooksack valley floor' }
    ],
    /* Silver Lake Rd (Maple Falls north) — hills around the lake / north-pass country */
    silverlake_rd: [
      { id: 'silver_hills_e', name: 'SILVER LAKE EAST HILLS', at: 0.35, radius: 1500,
        peak: 280, relief: 60, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 650, lobes: 4,
        note: 'East hills along Silver Lake Road north of Maple Falls' },
      { id: 'silver_hills_w', name: 'SILVER LAKE WEST HILLS', at: 0.55, radius: 1500,
        peak: 260, relief: 55, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: -1, offset: 650, lobes: 4,
        note: 'West hills — north-pass / lake basin rim' },
      { id: 'silver_north_rim', name: 'SILVER LAKE NORTH RIM', at: 0.80, radius: 1400,
        peak: 300, relief: 65, profile: 'ridge', builtBy: 1900, density: 1,
        kind: 'foothill', side: 1, offset: 800, lobes: 4,
        note: 'North rim hills near the lake' }
    ],
    guide_sr539: [
      { id: 'bellingham_n', name: 'NORTH BELLINGHAM', at: 0.08, radius: 700,
        peak: 40, profile: 'ridge', builtBy: 1985, density: 0.50 },
      { id: 'lynden', name: 'LYNDEN', at: 0.72, radius: 550,
        peak: 32, profile: 'ridge', builtBy: 1965, density: 0.48 }
    ],
    point_roberts_vgh: [
      { id: 'pointroberts', name: 'POINT ROBERTS', at: 0.06, radius: 350,
        peak: 18, profile: 'ridge', builtBy: 1970, density: 0.30 },
      { id: 'tsawwassen', name: 'TSAWWASSEN', at: 0.28, radius: 500,
        peak: 40, profile: 'ridge', builtBy: 1990, density: 0.40 },
      { id: 'richmond', name: 'RICHMOND', at: 0.70, radius: 900,
        peak: 90, profile: 'plateau', builtBy: 2005, density: 0.42 },
      { id: 'vancouver', name: 'VANCOUVER', at: 0.95, radius: 1100,
        peak: 200, profile: 'plateau', builtBy: 2000, density: 0.50,
        note: 'skyline only — street driving is Oak → VGH' }
    ],
    /* SEA-TO-SKY (2026-09-17). Whistler Village (1980), Squamish at the head
     * of Howe Sound, Horseshoe Bay, then the West Vancouver hillside, and the
     * downtown wall seen from the Lions Gate / Georgia approach -- the one
     * corridor that enters Vancouver from the NORTH, so the skyline comes up
     * across Burrard Inlet rather than across the Fraser. */
    whistler_vgh: [
      { id: 'whistler', name: 'WHISTLER VILLAGE', at: 0.01, radius: 500,
        peak: 30, profile: 'ridge', builtBy: 1980, density: 0.46,
        note: 'pedestrian village; lodges and the gondola base' },
      { id: 'squamish', name: 'SQUAMISH', at: 0.465, radius: 800,
        peak: 36, profile: 'ridge', builtBy: 1975, density: 0.42 },
      { id: 'horseshoe_bay', name: 'HORSESHOE BAY', at: 0.809, radius: 400,
        peak: 24, profile: 'ridge', builtBy: 1965, density: 0.36,
        note: 'ferry terminal village below the Upper Levels' },
      { id: 'west_vancouver', name: 'WEST VANCOUVER', at: 0.90, radius: 900,
        peak: 60, profile: 'ridge', builtBy: 1985, density: 0.40,
        note: 'hillside; Park Royal at Taylor Way' },
      { id: 'vancouver_north', name: 'VANCOUVER', at: 0.958, radius: 1500,
        peak: 200, profile: 'plateau', builtBy: 2000, density: 0.52,
        note: 'downtown wall across Burrard Inlet from the Lions Gate; Georgia and Howe' },
      /* the Granville Bridge, Granville Street and the Fairview slopes to
       * 12th and Oak: a city all the way to the hospital, not forest */
      { id: 'fairview', name: 'FAIRVIEW / VGH', at: 0.985, radius: 2000,
        peak: 70, profile: 'plateau', builtBy: 1975, density: 0.50,
        note: 'Granville Street south of the bridge, Broadway, 12th Avenue to VGH' }
    ]
  };

  /* ---- THE HOSPITALS ------------------------------------------------------
   *
   * Where the run actually ends, and what the last mile into it is like.
   *
   * `approachM` is how much of the run is city street. A mile is Douglas's
   * word and it is about right for all of these: the freeway exit to the
   * ambulance bay at Harborview is a bit under a mile of First Hill streets,
   * and the Oak Street Bridge to VGH is a bit over.
   *
   * `blocks` is the intersection spacing. Seattle and Vancouver are both
   * roughly 100 m grids; Sedro-Woolley is not a grid at all.
   *
   * `campus` is how big the hospital reads: `major` gets a tower, a helipad
   * and a multi-storey car park, `district` gets a long low block.
   */
  /* ---- HOW YOU GET OFF THE ROAD YOU ARE ON --------------------------------
   *
   * Douglas, after driving v2.90: *"we still really aren't yet seeing the
   * final transitions off the freeways onto the city driving so -that-
   * transition needs to shepherd the player off that freeway whether BC or WA
   * in kind of the same feel-vibe as the Forking choices when leaving 542 for
   * example for 547 or SR-9 ... we want to feel the continuous transit of the
   * ambulance down the off-ramp to the city, and likewise in reverse when
   * they get on freeways they should go down the on-ramp. these off and on
   * ramps should be appropriately curved instead of straight at the exact
   * locations where this is true of-them, in real-life as close as possible."*
   *
   * He also guessed the cause exactly: *"it's orphaned but it exists (this is
   * a guess)."* Half right, and the half that matters. A driven probe over
   * five missions confirms the last mile ARMS and IS DRIVEN -- 1,498 m into
   * St Joseph, 1,499 m into Harborview, 1,699 m into VGH, 1,100 m into Skagit
   * Valley, 899 m into United General. The city streets are real and the
   * player was genuinely on them.
   *
   * What was missing is the EVENT. You were doing eighty on a freeway and the
   * road silently became a street: no ramp, no gore, no deceleration, no
   * decision, nothing with the weight of a fork. So it read as the mission
   * skipping straight to "delivered". A transition nobody notices did not
   * happen, whatever the state machine says.
   *
   * `exit` is that transition, and its `form` is the real geometry of the real
   * interchange, because a diamond and a loop feel completely different from
   * the driving seat:
   *
   *   diamond_right   a straight-ish ramp peeling right to a signal at the
   *                   top of a crossroad. The ordinary rural interchange.
   *   loop_right      a full 270-degree loop -- you turn AWAY from the road
   *                   you want and come round under it. Long and tight.
   *   directional_left a high-speed flyover on the LEFT, which is what a
   *                   left-hand exit into a downtown core actually is.
   *   arterial        no ramp at all: the freeway simply ends and becomes a
   *                   surface street at a signal. This is honest for the
   *                   routes where it is true and it must NOT be dressed as a
   *                   ramp.
   *   bridge_landing  a divided arterial coming off a bridge and stepping
   *                   down to city speed at the first cross street.
   *
   * `hand` is which way it curves (+1 right, -1 left) and `radiusM` is the
   * real ramp radius -- a loop is 45-60 m, a directional ramp 250-400 m, and
   * the difference is very legible at speed.
   */
  var HOSPITALS = {
    /* =====================================================================
     * CITY-STREET LAST MILE (Douglas: path the streets; manual drive all
     * but the last little bit into the bay)
     *
     * `exit`      = where you LEAVE the freeway / arterial (gore / landing).
     * `campusMp` / `campusFrac` = where the hospital FACE sits on the stage.
     * `approachM` = metres of MANUAL city-street between exit and campus.
     * `bayM`      = last metres under the canopy (on-rails pull-in only).
     * `streetPath`= named stations along the approach (HUD + feel of a path).
     *
     * Never pin campus to exit.no alone — that made the "city" a dressed
     * freeway ending at the gore with no streets to drive.
     * ===================================================================== */
    'PEACEHEALTH ST JOSEPH': {
      stage: 'baker_stjoe', city: 'BELLINGHAM',
      approachM: 2100, blocks: 130, campus: 'major', helipad: true,
      campusMp: -0.65,
      street: 'SQUALICUM PARKWAY',
      bayM: 95,
      streetPath: [
        { name: 'SUNSET DRIVE',       at: 0.00 },
        { name: 'ELLIS STREET',       at: 0.38 },
        { name: 'SQUALICUM PARKWAY',  at: 0.68 },
        { name: 'EMERGENCY BAY',      at: 0.93 }
      ],
      /* SR-542 is an arterial by Sunset — no freeway ramp. Player keeps
       * the wheel; we only announce the city limit then open the streets. */
      exit: { form: 'arterial', name: 'SUNSET DRIVE', hand: 1, radiusM: 0,
              mp: 0.12 },
      note: 'Sunset → Ellis → Squalicum (named path); manual until bay'
    },
    'HARBORVIEW MEDICAL CENTER': {
      stage: 'harborview_i5', city: 'SEATTLE',
      approachM: 2400, blocks: 90, campus: 'major', helipad: true,
      /* Campus is First Hill FACE near the south end of the built stage —
       * past Exit 164A. Exit gore is earlier so James / 6th / Ninth are
       * real metres of manual city driving, not a caption on the freeway. */
      campusMp: 165.05,
      street: 'JAMES STREET',
      bayM: 110,
      streetPath: [
        { name: 'EXIT 164A',     at: 0.00 },
        { name: 'JAMES STREET',  at: 0.12 },
        { name: '6TH AVENUE',    at: 0.42 },
        { name: 'NINTH AVENUE',  at: 0.68 },
        { name: 'EMERGENCY BAY', at: 0.93 }
      ],
      /* First Hill from the LEFT-hand downtown exits; ramp climbs as it curves. */
      exit: { no: '164A', form: 'directional_left', name: 'JAMES ST / 6TH AVE',
              hand: -1, radiusM: 210, climbM: 22, mp: 166.55 },
      avenues: ['JAMES ST', '6TH AVE', '9TH AVE', 'TERRY AVE'],
      note: 'SCOPE: Exit 164A → James → Sixth → Ninth / First Hill only. ' +
            'Manual city drive after the ramp; bay is the last ~110 m.'
    },
    'VANCOUVER GENERAL': {
      stage: 'peacearch_vgh', city: 'VANCOUVER',
      approachM: 2600, blocks: 100, campus: 'major', helipad: true,
      campusFrac: 0.985,
      street: 'OAK STREET',
      bayM: 105,
      streetPath: [
        { name: 'OAK STREET BRIDGE', at: 0.00 },
        { name: 'OAK STREET',       at: 0.18 },
        { name: 'BROADWAY',         at: 0.55 },
        { name: '12TH AVENUE',      at: 0.78 },
        { name: 'EMERGENCY BAY',    at: 0.93 }
      ],
      avenues: ['OAK ST', 'BROADWAY', '12TH AVE', '10TH AVE'],
      /* BC-99 BECOMES Oak Street at the bridge landing — step-down, not ramp. */
      exit: { form: 'bridge_landing', name: 'OAK STREET', hand: 1, radiusM: 0,
              frac: 0.86 },
      note: 'SCOPE: Oak Bridge landing → Oak → Broadway / 12th / VGH. ' +
            'Manual arterial after landing; bay is the last ~105 m.'
    },
    /* 2026-09-18: hosted on kincaid_st, the surveyed last mile (Kincaid ->
     * Broad Street hill -> East Broadway -> South 13th -> Hospital Parkway).
     * Until today the campus sat on the I-5 mainline at MP 226 with a
     * dressed freeway for a street; game.js keeps that MP 226 finish as the
     * secondary host. The exit block still describes exit 226 on I-5. */
    'SKAGIT VALLEY HOSPITAL': {
      stage: 'kincaid_st', city: 'MOUNT VERNON',
      approachM: 1200, blocks: 110, campus: 'district', helipad: true,
      campusFrac: 0.975,
      street: 'HOSPITAL PARKWAY',
      bayM: 80,
      streetPath: [
        { name: 'KINCAID STREET',     at: 0.00 },
        { name: 'BROAD STREET',       at: 0.30 },
        { name: 'EAST BROADWAY',      at: 0.66 },
        { name: 'SOUTH 13TH STREET',  at: 0.78 },
        { name: 'HOSPITAL PARKWAY',   at: 0.94 }
      ],
      avenues: ['KINCAID ST', 'BROAD ST', 'E BROADWAY', 'S 13TH ST', 'HOSPITAL PKWY'],
      exit: { no: '226', form: 'diamond_right', name: 'KINCAID ST',
              hand: 1, radiusM: 150, mp: 226.4 }
    },
    /* ---- UNITED GENERAL — THE ONE THAT IS NOT A CITY --------------------
     *
     * Douglas: "the way sedro-woolley ended into united general is too
     * simplistically a city-ending like vancouver BC ... you would instead
     * drive through sedro woolley a decent distance halfway to burlington
     * ... on the straight stretch west past the mcdonalds and the starbucks
     * and the cost cutter, like a mile or 2 west intermediate between sedro
     * and burlington on SR-20 and not quite to the Gull gas-station. The
     * final approach then is sort of a simple turning off onto a
     * driveway/parking lot so it's not quite like the freeway offramp into
     * stuff like harborview or VGH."
     *
     * Two separate faults, and he is right about both.
     *
     * ONE: IT WAS IN THE WRONG PLACE, BY FIVE MILES. `campusMp` was 58.5.
     * The surveyed centreline puts MP 58.5 at station 529 — 48.464 /
     * −122.363 — which is WEST of Burlington and past the I-5 interchange.
     * OSM's Hospital Drive meets SR-20 at 48.4946 / −122.2750, and that
     * projects to station 138 with a **9 metre residual**: WSDOT **MP 63.36**.
     * 1.7 miles west of downtown, exactly the "mile or 2" he describes, and
     * on the straight stretch after the strip. `campusFrac` follows.
     *
     * TWO: IT WAS THE WRONG KIND OF ARRIVAL. Everything here ran the same
     * city-street machinery as VGH and Harborview — narrow the carriageway to
     * 5.2 m, drop to 25 mph a kilometre out, and grow a streetwall of blocks
     * with named avenues (`TOWNSHIP STREET`, `FERNDALE RD`). None of that
     * exists at this place. It is a rural highway with a break in the verge.
     *
     * `form: 'driveway'` is the fix, and it is a new arrival kind rather than
     * a tweak of the old one, because the difference is categorical:
     *
     *   HARBORVIEW / VGH   freeway -> ramp -> city grid -> ambulance bay
     *   ST JOSEPH          arterial -> city street -> ambulance bay
     *   UNITED GENERAL     highway -> STAY ON IT -> turn right into a lot
     *
     * So the road never narrows to a street, the limit holds until the turn
     * is in sight, and no streetwall is grown. The strip Douglas names — the
     * steel works and the big chair crane, then the Cost Cutter, then the
     * McDonald's and the Starbucks — is ordinary roadside furniture on the
     * way past, which is what it is in life. The Gull station is further west
     * and is deliberately NOT reached: the turn comes first.
     */
    'UNITED GENERAL': {
      stage: 'skagit_sr20', city: 'SEDRO-WOOLLEY',
      /* short, because the "approach" is a driveway and not a last mile */
      approachM: 420, blocks: 140, campus: 'district', helipad: false,
      /* surveyed: OSM Hospital Drive x SR-20, 9 m residual, WSDOT MP 63.36.
       * frac = (65.07 - 63.36) * 1609.34 / 48020 */
      campusFrac: 0.0573, campusMp: 63.36,
      street: 'STATE ROUTE 20',
      bayM: 55,
      /* THE ARRIVAL KIND. See the block above. */
      form: 'driveway',
      turnHand: 1,               /* westbound: the turn is to the RIGHT */
      /* Not street names — this is a highway. These are the things actually
       * beside SR-20 westbound, in the order they are passed, and they are
       * how a driver who knows the road navigates it. */
      streetPath: [
        { name: 'SR-20 WEST',              at: 0.00 },
        { name: 'PAST THE STRIP',          at: 0.30 },
        { name: 'HOSPITAL DRIVE — RIGHT',  at: 0.72 },
        { name: 'EMERGENCY ENTRANCE',      at: 0.93 }
      ],
      avenues: null,
      exit: { form: 'arterial', name: 'HOSPITAL DRIVE', hand: 1, radiusM: 0 }
    },
    /* SQUAMISH GENERAL HOSPITAL, 38140 Behrner Drive (2026-09-17). Community
     * ER at the head of Howe Sound, the real near hospital for a Whistler
     * patient who cannot wait for the city. Off the Sea-to-Sky at Mamquam
     * Road, a driveway arrival like United General, not a city last mile. */
    'SQUAMISH GENERAL': {
      stage: 'whistler_vgh', city: 'SQUAMISH',
      /* short, like United General: Mamquam Road off the highway to the
       * Behrner Drive entrance is a turn-off, not a city last mile */
      approachM: 520, blocks: 140, campus: 'district', helipad: true,
      campusFrac: 0.4565,
      street: 'MAMQUAM ROAD',
      bayM: 55,
      form: 'driveway',
      turnHand: -1,              /* southbound: the hospital is to the LEFT */
      streetPath: [
        { name: 'SEA-TO-SKY SOUTH',        at: 0.00 },
        { name: 'MAMQUAM ROAD — LEFT',     at: 0.40 },
        { name: 'BEHRNER DRIVE',           at: 0.72 },
        { name: 'EMERGENCY ENTRANCE',      at: 0.93 }
      ],
      avenues: null,
      exit: { form: 'arterial', name: 'MAMQUAM ROAD', hand: -1, radiusM: 0 }
    },
    /* The ski-patrol handoff at the village base: an aid station in the
     * Glacier fire hall sense (a real place to hand a patient over), reached
     * by turning off BC 99 into Village Gate Boulevard -- a driveway arrival,
     * 300 m, no city fabric. The Whistler Health Care Centre proper is 600 m
     * up Lorimer Road and off this centreline. */
    'WHISTLER VILLAGE PATROL': {
      stage: 'whistler_vgh', city: 'WHISTLER',
      approachM: 320, blocks: 90, campus: 'district', helipad: true,
      campusFrac: 0.0025,
      street: 'VILLAGE GATE BOULEVARD', bayM: 40,
      form: 'driveway',
      turnHand: 1,               /* northbound: the village is to the RIGHT */
      streetPath: [
        { name: 'SEA-TO-SKY NORTH',          at: 0.00 },
        { name: 'VILLAGE GATE BLVD — RIGHT', at: 0.45 },
        { name: 'PATROL HANDOFF',            at: 0.92 }
      ],
      avenues: null,
      exit: { form: 'arterial', name: 'VILLAGE GATE BOULEVARD', hand: 1, radiusM: 0 }
    },
    /* NAS Whidbey is not a hospital — base-gate finish for the Whidbey run.
     * Treated as a light "campus" so careCampusMetres can pin the goal. */
    'NAS WHIDBEY': {
      stage: 'skagit_sr20', city: 'OAK HARBOR',
      approachM: 1200, blocks: 100, campus: 'district', helipad: true,
      campusFrac: 0.98, campusMp: 35.1,
      street: 'AULT FIELD ROAD',
      bayM: 50,
      streetPath: [
        { name: 'SR-20',           at: 0.00 },
        { name: 'AULT FIELD ROAD', at: 0.45 },
        { name: 'BASE GATE',       at: 0.92 }
      ],
      avenues: ['SR-20', 'AULT FIELD RD', 'GOLDIE RD'],
      exit: { form: 'arterial', name: 'AULT FIELD ROAD', hand: 1, radiusM: 0 }
    },
    /* Point Roberts air/storm handoff points (CARE keys, district campus). */
    'POINT ROBERTS L.Z.': {
      stage: 'point_roberts_vgh', city: 'POINT ROBERTS',
      approachM: 800, blocks: 100, campus: 'district', helipad: true,
      campusFrac: 0.08,
      street: 'TYEE DRIVE', bayM: 40,
      streetPath: [
        { name: 'TYEE DRIVE', at: 0.00 },
        { name: 'L.Z.', at: 0.92 }
      ],
      avenues: ['TYEE DR', 'APA RD'],
      exit: { form: 'arterial', name: 'TYEE DRIVE', hand: 1, radiusM: 0 }
    },
    'POINT ROBERTS STATION': {
      stage: 'point_roberts_vgh', city: 'POINT ROBERTS',
      approachM: 900, blocks: 110, campus: 'district', helipad: false,
      campusFrac: 0.10,
      street: 'TYEE DRIVE', bayM: 50,
      streetPath: [
        { name: 'TYEE DRIVE', at: 0.00 },
        { name: 'STATION', at: 0.92 }
      ],
      avenues: ['TYEE DR', 'GULF RD'],
      exit: { form: 'arterial', name: 'TYEE DRIVE', hand: 1, radiusM: 0 }
    },
    'ABBOTSFORD REGIONAL': {
      stage: 'sumas_abbotsford', city: 'ABBOTSFORD',
      approachM: 1200, blocks: 130, campus: 'district', helipad: true,
      campusFrac: 0.96,
      street: 'MARSHALL ROAD',
      bayM: 80,
      streetPath: [
        { name: 'CITY LIMITS',     at: 0.00 },
        { name: 'MARSHALL ROAD',   at: 0.30 },
        { name: 'GLADWIN ROAD',    at: 0.62 },
        { name: 'EMERGENCY BAY',   at: 0.92 }
      ],
      avenues: ['MARSHALL RD', 'MCCALLUM RD', 'GLADWIN RD'],
      exit: { form: 'arterial', name: 'MARSHALL ROAD', hand: 1, radiusM: 0 }
    }
  };

  /** Deterministic 0..1, avalanched properly -- see the note in deer.js. */
  function mix32(x) {
    x = (x ^ (x >>> 16)) >>> 0;
    x = Math.imul(x, 0x7feb352d) >>> 0;
    x = (x ^ (x >>> 15)) >>> 0;
    x = Math.imul(x, 0x846ca68b) >>> 0;
    return (x ^ (x >>> 16)) >>> 0;
  }
  function hash01(a, b, c) {
    var h = mix32((a | 0) ^ 0x9E3779B9);
    h = mix32((h ^ Math.imul(b | 0, 2654435761)) >>> 0);
    h = mix32((h ^ Math.imul((c | 0) + 1, 2246822519)) >>> 0);
    return (h >>> 8) / 16777216;
  }

  /** Where a city sits on this track, in metres. */
  function cityMetres(track, c) {
    if (c.mp !== undefined) {
      var m = track.metresAtMilepost(c.mp);
      if (isFinite(m)) return m;
    }
    return track.length * (c.at || 0.5);
  }

  /* How tall a building is, given how far it stands from the core centre and
   * which city it is in. This one function is what makes the skylines look
   * like different cities rather than one city at four sizes. */
  function heightAt(city, distFrac, r) {
    var p = city.peak;
    var f = Math.min(1, Math.max(0, distFrac));
    var h;
    switch (city.profile) {
      case 'spike':
        /* one tight cluster: cubic falloff, so the towers are all within a
         * couple of blocks and everything else is low */
        h = p * Math.pow(1 - f, 3.0);
        break;
      case 'twin':
        /* two peaks with a saddle. The second peak is First Hill, which is
         * where the hospital is, and it is genuinely lower than downtown. */
        var a = Math.pow(1 - Math.min(1, Math.abs(f - 0.15) / 0.30), 2.2);
        var b = 0.62 * Math.pow(1 - Math.min(1, Math.abs(f - 0.62) / 0.28), 2.2);
        h = p * Math.max(a, b);
        break;
      case 'plateau':
        /* a broad field of similar heights, then a cliff at the edge. This is
         * the West End, and it is why Vancouver reads as a wall rather than
         * as a pyramid. */
        h = p * (f < 0.62 ? (0.72 + 0.28 * (1 - f / 0.62))
                          : Math.pow(1 - (f - 0.62) / 0.38, 2.0) * 0.72);
        break;
      default:
        /* ridge: no tower band at all. A four-storey town. */
        h = p * (0.55 + 0.45 * (1 - f)) * 0.42;
        break;
    }
    /* every block has its own variation, or a skyline is a smooth curve and
     * looks like a graph rather than a city */
    h *= 0.42 + r * 0.86;
    /* AND `peak` MEANS PEAK. The variation multiplier tops out at 1.28, which
     * was quietly letting the tallest block exceed the declared height of the
     * city by a fifth -- the harness measured Seattle at 340 m against a
     * stated 285. A field called `peak` that the generator can overshoot is
     * the same class of lie as a mission announcing the wrong hospital. */
    return Math.max(7, Math.min(city.peak, h));
  }

  /** Has this building been built yet, in this era? */
  function standingIn(city, year, h, r) {
    /* Low-rise is always there -- a city's four-storey fabric predates its
     * towers everywhere. Only the TALL band is gated, and taller means later,
     * which is the actual history of every skyline on this route. */
    if (h < 30) return true;
    var frac = (h - 30) / Math.max(1, city.peak - 30);
    /* the tallest band arrives at builtBy; the lower towers arrive earlier */
    var arrives = city.builtBy - (1 - frac) * 45;
    /* a little scatter so a decade change does not switch a whole band on at
     * once, which reads as a light being flicked */
    arrives += (r - 0.5) * 14;
    return year >= arrives;
  }

  /* ---- geometry -----------------------------------------------------------
   *
   * A tower is a stack of boxes with setbacks, a crown and rooftop plant. That
   * is genuinely most of what a building looks like from half a mile away, and
   * the setback is the single detail that separates a pre-war tower from a
   * post-war slab. Everything is merged into the caller's Beams accumulator,
   * so a whole skyline is a handful of draw calls.
   */
  function tower(B, x, z, w, d, h, r, era) {
    var glassy = era >= 1970;
    var body = glassy ? B.glass : B.stone;
    var tiers, i;

    if (h > 90 && r < 0.45) {
      /* SETBACK TOWER. Steps in as it rises -- the pre-war zoning shape, and
       * also what most tall modern towers do to shed wind load. */
      tiers = 3;
      var hh = h / tiers, ww = w, dd = d;
      for (i = 0; i < tiers; i++) {
        var y0 = i * hh;
        body.box(x, y0, z, x, y0 + hh, z, ww, dd);
        ww *= 0.76; dd *= 0.76;
      }
      /* the crown */
      B.stone.box(x, h, z, x, h + h * 0.06, z, ww * 0.6, dd * 0.6);
      /* a mast on the tallest ones, which is what actually breaks a skyline's
       * silhouette against the sky */
      if (h > 150) B.stone.box(x, h + h * 0.06, z, x, h + h * 0.16, z, 1.2, 1.2);
    } else if (h > 40) {
      /* a plain slab or point block: one mass, a parapet, and rooftop plant */
      body.box(x, 0, z, x, h, z, w, d);
      B.stone.box(x, h, z, x, h + 1.2, z, w * 1.02, d * 1.02);   // parapet
      /* the plant room -- the lumpy grey box on top of every real building,
       * and the cheapest thing that stops a skyline looking like a bar chart */
      var pw = w * (0.28 + r * 0.22);
      B.stone.box(x + (r - 0.5) * w * 0.3, h + 1.2, z + (r - 0.5) * d * 0.3,
                  x + (r - 0.5) * w * 0.3, h + 1.2 + 3.0 + r * 3.5,
                  z + (r - 0.5) * d * 0.3, pw, pw);
    } else {
      /* low-rise streetwall: a shopfront band and floors above it */
      B.stone.box(x, 0, z, x, h, z, w, d);
      B.glass.box(x, 0.6, z, x, 4.2, z, w * 1.01, d * 1.01);
      B.stone.box(x, h, z, x, h + 0.9, z, w * 1.03, d * 1.03);
    }
  }

  /* =========================================================================
   * LANDMARK ARCHETYPES — genuinely new models, built from description
   * =========================================================================
   *
   * Douglas, on the missing Cortex: "do something adroit with reading the
   * stale internet TEXTUAL descriptions of the cities and towns and then
   * interpolate 3D models off existing models in the game if need be" -- and
   * then, generously, "if i'm wrong about that, then genuinely create new 3D
   * models."
   *
   * He is half wrong, and it is worth being exact about which half, because it
   * decides the method.
   *
   * What is genuinely unavailable here is ASSET GENERATION as a file: I cannot
   * emit an FBX, bake a texture, or photogrammetry a building. What is very
   * much available is PROCEDURAL MODELLING, and it is what this entire game
   * already is -- every tree, every deer, every pole head, every member of
   * every truss in this project is geometry written as code. So the answer to
   * "interpolate off existing models if need be" is: no need. These are new
   * models, written the same way the forest and the trusses were.
   *
   * WHAT THE TEXT IS FOR. A description is exactly the right input for
   * massing, because massing is what descriptions actually capture. "A slim
   * residential tower on a two-storey townhouse podium" is a complete
   * modelling brief. "White terracotta, stepped, with a pyramidal cap" is
   * another. Those sentences are the source for everything below, and each one
   * is written into the comment beside the model it produced, so the next
   * person can check the geometry against the claim.
   *
   * THE STANDING RULE HOLDS: archetypes, never identifications. A slim glass
   * point tower on a podium is what Vancouver is made of; it is not anybody's
   * address. A vast low assembly hall north of Everett is a real silhouette on
   * that skyline and carries no name, no livery and no logo. Where a shape is
   * so specific that it could only be one structure, it is included because
   * the SHAPE is a public fact of the landscape -- the same reasoning that put
   * the Massey Tunnel's immersed-tube profile in the game -- and it is still
   * drawn without a single letter on it.
   */

  /* VANCOUVERISM. The textual description that defines the city's fabric:
   * "a slender glass point tower rising from a two- or three-storey podium of
   * townhouses that holds the street edge." That podium is the whole reason
   * Vancouver's towers do not read as a plaza full of slabs, and it is one
   * extra box. */
  function pointTower(B, x, z, w, d, h, r) {
    var podH = 7.5 + r * 3.0;
    B.stone.box(x, 0, z, x, podH, z, w * 2.15, d * 2.15);
    B.glass.box(x, 0.8, z, x, podH - 0.9, z, w * 2.17, d * 2.17);
    /* the tower itself: slim, and slimmer than anything else in this file --
     * a floor plate of roughly 22 m square is the characteristic figure */
    var tw = Math.min(w, 11) * 2;
    B.glass.box(x, podH, z, x, h, z, tw, tw * 0.86);
    /* the thin white frame lines that break up all that glass */
    for (var s = -1; s <= 1; s += 2) {
      B.stone.box(x + s * tw * 0.5, podH, z, x + s * tw * 0.5, h, z, 0.5, tw * 0.88);
    }
    /* and the roof: a plant deck and a slim parapet blade, not a crown */
    B.stone.box(x, h, z, x, h + 2.4, z, tw * 0.55, tw * 0.5);
    B.stone.box(x, h + 2.4, z, x, h + 5.5, z, 0.7, tw * 0.55);
  }

  /* THE 1914 TERRACOTTA TOWER. Description: "white glazed terracotta, a
   * stepped shaft on a wider base, topped by a steep pyramidal cap." For
   * twenty years this was the tallest thing on the whole coast, which is why
   * it is the ONLY tower standing in the 1950s skyline here. */
  function gothicTower(B, x, z, w, h) {
    B.stone.box(x, 0, z, x, h * 0.22, z, w * 1.85, w * 1.85);   // the base
    B.stone.box(x, h * 0.22, z, x, h * 0.86, z, w, w);          // the shaft
    /* the setback course under the cap */
    B.stone.box(x, h * 0.86, z, x, h * 0.90, z, w * 1.22, w * 1.22);
    /* the pyramidal cap, as a stack of shrinking boxes -- four steps is
     * enough for the silhouette at any distance you ever see it */
    for (var i = 0; i < 4; i++) {
      var f = i / 4;
      B.stone.box(x, h * 0.90 + f * h * 0.10, z,
                  x, h * 0.90 + (f + 0.25) * h * 0.10, z,
                  w * (0.92 - f * 0.78), w * (0.92 - f * 0.78));
    }
    B.stone.box(x, h * 1.00, z, x, h * 1.06, z, 0.8, 0.8);      // the finial
  }

  /* THE 1962 OBSERVATION TOWER. Description: "three splayed legs rising to a
   * flying-saucer observation deck with a mast above." Nothing else on any of
   * these routes has that outline, and it is a 1962 arrival, so it is a
   * one-comparison era tell. */
  function observationTower(B, x, z, h) {
    var legR = 11;
    for (var i = 0; i < 3; i++) {
      var a = (i / 3) * 6.2832;
      /* splayed: wide at the ground, meeting at the waist */
      B.stone.box(x + Math.cos(a) * legR, 0, z + Math.sin(a) * legR,
                  x + Math.cos(a) * 2.4, h * 0.78, z + Math.sin(a) * 2.4,
                  2.0, 2.0);
    }
    /* the core shaft */
    B.stone.box(x, h * 0.10, z, x, h * 0.80, z, 4.2, 4.2);
    /* the saucer: two shallow discs, wide over narrow, which is the whole
     * recognisable part */
    B.stone.box(x, h * 0.80, z, x, h * 0.855, z, 28, 28);
    B.glass.box(x, h * 0.855, z, x, h * 0.895, z, 24, 24);
    B.stone.box(x, h * 0.895, z, x, h * 0.925, z, 18, 18);
    B.stone.box(x, h * 0.925, z, x, h, z, 1.3, 1.3);            // the mast
  }

  /* THE DOMED STADIUM and THE GEODESIC SPHERE. Both are described the same way
   * in every account of these two cities -- "a low white dome" and "a
   * geodesic sphere on the waterfront" -- and both are unmistakable at range.
   * Built from stacked rings, which is how you draw a dome without trig. */
  function dome(B, x, z, r, h, silver) {
    var rings = 6, mat = silver ? B.stone : B.stone;
    for (var i = 0; i < rings; i++) {
      var f = i / rings, f2 = (i + 1) / rings;
      /* a circle's profile: sqrt(1 - f^2), which needs no sine */
      var r0 = r * Math.sqrt(Math.max(0, 1 - f * f));
      var r1 = r * Math.sqrt(Math.max(0, 1 - f2 * f2));
      mat.box(x, h * f, z, x, h * f2, z, (r0 + r1), (r0 + r1));
    }
  }

  function sphere(B, x, z, r, standoff) {
    /* held clear of the ground on a short plinth, as it is */
    B.stone.box(x, 0, z, x, standoff, z, r * 0.5, r * 0.5);
    var rings = 7;
    for (var i = 0; i < rings; i++) {
      var f = (i / rings) * 2 - 1, f2 = ((i + 1) / rings) * 2 - 1;
      var r0 = r * Math.sqrt(Math.max(0, 1 - f * f));
      var r1 = r * Math.sqrt(Math.max(0, 1 - f2 * f2));
      B.glass.box(x, standoff + r + f * r, z, x, standoff + r + f2 * r, z,
                  (r0 + r1), (r0 + r1));
    }
  }

  /* THE ASSEMBLY HALL NORTH OF EVERETT. Description: "an immense low building
   * of enormous footprint and modest height, with a row of very tall vertical
   * doors along one face" -- by volume the largest building in the world, and
   * from I-5 it is a grey wall on the horizon that goes on for most of a
   * kilometre. It is a silhouette of that landscape and it carries nothing
   * written on it. */
  function assemblyHall(B, x, z, len, depth, h) {
    B.stone.box(x, 0, z, x, h, z, depth, len);
    /* the shallow barrel roof, three steps */
    for (var i = 0; i < 3; i++) {
      var f = i / 3;
      B.stone.box(x, h + f * 6, z, x, h + (f + 0.34) * 6, z,
                  depth * (1 - f * 0.30), len);
    }
    /* the great doors: tall vertical bays down the long face */
    for (var d2 = -len * 0.42; d2 < len * 0.42; d2 += len * 0.115) {
      B.glass.box(x + depth * 0.5, 1.0, z + d2,
                  x + depth * 0.5, h * 0.86, z + d2, 0.6, len * 0.085);
    }
  }

  /* CONTAINER CRANES. Described everywhere as "white gantries standing over
   * the waterfront like grazing animals" -- a portal frame on legs with a
   * boom out over the water and a counterweight behind. Seattle and Vancouver
   * both have them and they are on the skyline from the freeway. */
  function containerCrane(B, x, z, h, reach, facing) {
    var span = 26;
    for (var s = -1; s <= 1; s += 2) {
      for (var l = -1; l <= 1; l += 2) {
        B.stone.box(x + s * span * 0.5, 0, z + l * 14,
                    x + s * span * 0.5, h * 0.62, z + l * 14, 1.5, 1.5);
      }
    }
    /* the portal beam and the A-frame above it */
    B.stone.box(x - span * 0.5, h * 0.62, z, x + span * 0.5, h * 0.62, z, 2.0, 26);
    B.stone.box(x, h * 0.62, z, x, h, z, 2.2, 2.2);
    /* the boom, out over the water, and the counterweight behind */
    B.stone.box(x, h * 0.92, z, x + facing * reach, h * 0.86, z, 1.8, 4.0);
    B.stone.box(x, h * 0.92, z, x - facing * reach * 0.40, h * 0.92, z, 1.8, 5.5);
  }

  /* THE SMALL-TOWN PAIR. Every one of these valley towns is described the same
   * way -- "a low brick main street, a water tower on legs, and a grain
   * elevator by the tracks" -- and those three shapes ARE Sedro-Woolley,
   * Burlington and Everson from the road. */
  function waterTower(B, x, z, h, r) {
    for (var i = 0; i < 4; i++) {
      var a = (i / 4) * 6.2832 + 0.78;
      B.stone.box(x + Math.cos(a) * r * 0.75, 0, z + Math.sin(a) * r * 0.75,
                  x + Math.cos(a) * r * 0.30, h * 0.72,
                  z + Math.sin(a) * r * 0.30, 0.42, 0.42);
    }
    /* the tank: a squat cylinder drawn as two stacked boxes, and the conical
     * cap that every one of them wears */
    B.stone.box(x, h * 0.72, z, x, h * 0.95, z, r * 2, r * 2);
    B.stone.box(x, h * 0.95, z, x, h * 1.06, z, r * 1.3, r * 1.3);
  }

  function grainElevator(B, x, z, h, n) {
    /* a row of joined silos with a headhouse over the middle of them */
    for (var i = 0; i < n; i++) {
      var off = (i - (n - 1) / 2) * 7.2;
      B.stone.box(x, 0, z + off, x, h, z + off, 7.0, 7.0);
    }
    B.stone.box(x, h, z, x, h + h * 0.34, z, 8.5, n * 7.2 * 0.52);
  }

  /* ---- AMBULANCE-VIEW SILHOUETTES (US + Canada) --------------------------
   *
   * Things a crew sees out the windshield at road speed — not interiors,
   * not logos. Each is a public-record landscape shape. */
  function steeple(B, x, z, h, w) {
    /* white country / downtown church: nave + square tower + spire */
    var naveH = h * 0.42, naveW = w * 2.4, naveD = w * 3.2;
    B.stone.box(x, 0, z, x, naveH, z, naveW, naveD);
    B.stone.box(x, naveH, z, x, naveH + 1.2, z, naveW * 1.08, naveD * 1.08);
    B.stone.box(x, 0, z - naveD * 0.15, x, h * 0.72, z - naveD * 0.15,
                w * 0.95, w * 0.95);
    B.stone.box(x, h * 0.72, z - naveD * 0.15, x, h * 0.82, z - naveD * 0.15,
                w * 1.05, w * 1.05);
    /* spire as stacked tapering boxes */
    for (var s = 0; s < 4; s++) {
      var f = s / 4;
      B.stone.box(x, h * (0.82 + f * 0.16), z - naveD * 0.15,
                  x, h * (0.82 + (f + 0.26) * 0.16), z - naveD * 0.15,
                  w * (0.55 - f * 0.35), w * (0.55 - f * 0.35));
    }
  }

  function radioMast(B, x, z, h) {
    /* lattice radio / TV mast with a couple of dishes — every county seat */
    B.stone.box(x, 0, z, x, h, z, 1.1, 1.1);
    for (var i = 1; i <= 4; i++) {
      var y = h * (i / 5);
      B.stone.box(x - 3.5, y, z, x + 3.5, y + 0.25, z, 0.35, 0.35);
      B.stone.box(x, y, z - 3.5, x, y + 0.25, z + 3.5, 0.35, 0.35);
    }
    B.stone.box(x + 2.2, h * 0.55, z, x + 4.5, h * 0.55 + 0.4, z, 2.4, 2.4);
    B.stone.box(x - 3.5, h * 0.72, z, x - 1.2, h * 0.72 + 0.35, z, 1.8, 1.8);
  }

  function hospitalBlock(B, x, z, w, d, h, levels) {
    /* district hospital: long low ward block + taller service core + helipad
     * deck — what you see from the arterial, not the lobby. */
    B.stone.box(x, 0, z, x, h * 0.55, z, w, d);
    B.glass.box(x, h * 0.12, z + d * 0.48, x, h * 0.48, z + d * 0.48,
                w * 0.86, 0.4);
    B.stone.box(x - w * 0.28, 0, z, x - w * 0.28, h, z, w * 0.38, d * 0.55);
    /* rooftop helipad: flat deck + corner lights */
    B.stone.box(x + w * 0.22, h * 0.55, z - d * 0.05,
                x + w * 0.22, h * 0.55 + 0.4, z - d * 0.05, 18, 18);
    for (var c = -1; c <= 1; c += 2) {
      for (var c2 = -1; c2 <= 1; c2 += 2) {
        B.stone.box(x + w * 0.22 + c * 7.5, h * 0.55 + 0.4,
                    z - d * 0.05 + c2 * 7.5,
                    x + w * 0.22 + c * 7.5, h * 0.55 + 1.6,
                    z - d * 0.05 + c2 * 7.5, 0.35, 0.35);
      }
    }
    if (levels && levels > 0) carPark(B, x + w * 0.55, z + d * 0.2, 22, 28, levels);
  }

  function borderPlaza(B, x, z, w, d) {
    /* Peace Arch / Sumas / Aldergrove class: long canopy over lanes, booth
     * islands, flag poles — Cold-War-adjacent silhouette, no agency marks. */
    B.stone.box(x, 0, z, x, 0.35, z, w, d);                 // apron
    B.roof.box(x, 4.8, z, x, 5.3, z, w * 0.92, d * 0.55);   // canopy
    for (var p = -1; p <= 1; p += 2) {
      B.stone.box(x + p * w * 0.42, 0, z - d * 0.1,
                  x + p * w * 0.42, 4.8, z - d * 0.1, 0.55, 0.55);
      B.stone.box(x + p * w * 0.42, 0, z + d * 0.15,
                  x + p * w * 0.42, 4.8, z + d * 0.15, 0.55, 0.55);
    }
    /* booths on the island */
    for (var b = -2; b <= 2; b++) {
      B.stone.box(x + b * (w * 0.14), 0, z,
                  x + b * (w * 0.14), 2.6, z, 2.4, 3.2);
      B.glass.box(x + b * (w * 0.14), 1.0, z + 1.4,
                  x + b * (w * 0.14), 2.3, z + 1.4, 1.8, 0.2);
    }
    /* twin flagpoles */
    B.stone.box(x - w * 0.35, 0, z - d * 0.35, x - w * 0.35, 14, z - d * 0.35,
                0.28, 0.28);
    B.stone.box(x + w * 0.35, 0, z - d * 0.35, x + w * 0.35, 14, z - d * 0.35,
                0.28, 0.28);
  }

  function ferryTerminal(B, x, z, w, d, h) {
    /* Tsawwassen / Horseshoe Bay class: long low terminal + elevated ramp
     * fingers toward the water. Visible from Hwy 17. */
    B.stone.box(x, 0, z, x, h, z, w, d);
    B.glass.box(x, h * 0.35, z + d * 0.45, x, h * 0.85, z + d * 0.45,
                w * 0.9, 0.35);
    B.roof.box(x, h, z, x, h + 1.2, z, w * 1.05, d * 1.05);
    /* ramp fingers */
    for (var r = -1; r <= 1; r += 2) {
      B.stone.box(x + r * w * 0.28, h * 0.35, z + d * 0.5,
                  x + r * w * 0.28, h * 0.55, z + d * 0.5 + 40, 6, 8);
    }
  }

  function dutchMill(B, x, z, h) {
    /* Lynden-class Dutch mill silhouette — landscape heritage form, not a
     * named attraction portrait. Octagonal taper + four sail spars. */
    for (var i = 0; i < 5; i++) {
      var f = i / 5;
      B.stone.box(x, h * f * 0.72, z, x, h * (f + 0.22) * 0.72, z,
                  9.5 - f * 4.2, 9.5 - f * 4.2);
    }
    B.stone.box(x, h * 0.72, z, x, h * 0.82, z, 4.2, 4.2);
    /* sails as long thin arms */
    for (var a = 0; a < 4; a++) {
      var ang = (a / 4) * 6.2832 + 0.4;
      var dx = Math.cos(ang) * h * 0.42, dz = Math.sin(ang) * h * 0.42;
      B.stone.box(x, h * 0.78, z, x + dx, h * 0.78 + 0.8, z + dz, 1.1, 1.1);
    }
  }

  function stadiumLights(B, x, z, h, n) {
    /* high-school / municipal field lights — four tall masts with cross-arms.
     * Mount Baker HS, community fields, White Rock, etc. */
    n = n || 4;
    for (var i = 0; i < n; i++) {
      var ox = (i - (n - 1) / 2) * 28;
      B.stone.box(x + ox, 0, z, x + ox, h, z, 0.55, 0.55);
      B.stone.box(x + ox - 4, h - 0.4, z, x + ox + 4, h, z, 0.4, 0.4);
      for (var L = -1; L <= 1; L++) {
        B.stone.box(x + ox + L * 2.8, h - 1.2, z + 0.6,
                    x + ox + L * 2.8, h - 0.2, z + 0.6, 1.4, 0.8);
      }
    }
    /* field rectangle as a flat green-ish pad (stone placeholder) */
    B.stone.box(x, 0.05, z + 22, x, 0.25, z + 22, 55, 90);
  }

  function archMonument(B, x, z, h, w) {
    /* Peace Arch class: white rectangular arch — two piers + lintel. No
     * inscription modelled (standing rule). */
    B.stone.box(x - w * 0.5, 0, z, x - w * 0.5, h, z, 3.2, 3.2);
    B.stone.box(x + w * 0.5, 0, z, x + w * 0.5, h, z, 3.2, 3.2);
    B.stone.box(x - w * 0.5, h - 2.4, z, x + w * 0.5, h, z, 3.2, w + 3.2);
  }

  function marinaMasts(B, x, z, n, h) {
    /* White Rock / Blaine / Bellingham bay: a thicket of thin masts */
    n = n || 12;
    for (var i = 0; i < n; i++) {
      var ox = (i - (n - 1) / 2) * 3.2 + ((i % 3) - 1) * 0.6;
      var oz = ((i % 5) - 2) * 2.4;
      var hh = h * (0.55 + (i % 4) * 0.12);
      B.stone.box(x + ox, 0, z + oz, x + ox, hh, z + oz, 0.18, 0.18);
    }
    B.stone.box(x, 0, z, x, 0.5, z, n * 3.4, 14);   // pier deck
  }

  /* ---- NAVAL + SOUND WATER (Everett / Camano views from I-5) -------------
   *
   * Douglas: Everett naval should read picturesque; mothballed carriers in
   * the post-WW2 reserve-fleet decades; always some surfaced subs. Water to
   * the RIGHT (west) going south — Camano / sound when visible.
   * Silhouettes only; no hull numbers or service marks. */

  /** Aircraft carrier silhouette — long flat deck, island superstructure. */
  function aircraftCarrier(B, x, z, len, beam, h, mothball) {
    len = len || 280; beam = beam || 38; h = h || 42;
    var deckY = h * 0.42;
    /* hull — mothball greyer / duller */
    if (mothball) {
      B.stone.box(x, 0, z, x, deckY, z, beam, len);
    } else {
      B.metal.box(x, 0, z, x, deckY, z, beam, len);
    }
    /* flight deck overhang */
    B.stone.box(x, deckY, z, x, deckY + 1.2, z, beam * 1.15, len * 1.02);
    /* island superstructure starboard of centreline */
    var ix = x + beam * 0.28;
    B.stone.box(ix, deckY + 1.2, z - len * 0.05,
                ix, deckY + h * 0.55, z - len * 0.05, beam * 0.28, len * 0.18);
    B.glass.box(ix, deckY + h * 0.35, z - len * 0.05,
                ix, deckY + h * 0.50, z - len * 0.05, beam * 0.22, len * 0.12);
    /* mast / yard */
    B.metal.box(ix, deckY + h * 0.55, z - len * 0.05,
                ix, deckY + h * 0.95, z - len * 0.05, 1.2, 1.2);
    /* funnels */
    B.stone.box(ix + beam * 0.05, deckY + h * 0.40, z + len * 0.02,
                ix + beam * 0.05, deckY + h * 0.72, z + len * 0.02, 4.0, 6.0);
    /* mothball: canvas / cocoon lumps on deck */
    if (mothball) {
      for (var m2 = -3; m2 <= 3; m2++) {
        B.stone.box(x - beam * 0.15, deckY + 1.2, z + m2 * (len * 0.11),
                    x - beam * 0.15, deckY + 4.5, z + m2 * (len * 0.11),
                    beam * 0.35, len * 0.06);
      }
    }
  }

  /** Surfaced submarine — long low cigar, sail, diving planes. */
  function submarine(B, x, z, len, beam, h) {
    len = len || 90; beam = beam || 10; h = h || 12;
    /* pressure hull */
    B.metal.box(x, 0, z, x, h * 0.45, z, beam, len);
    /* rounded ends as stepped boxes */
    B.metal.box(x, 0, z + len * 0.48, x, h * 0.32, z + len * 0.48,
                beam * 0.7, len * 0.08);
    B.metal.box(x, 0, z - len * 0.48, x, h * 0.32, z - len * 0.48,
                beam * 0.7, len * 0.08);
    /* sail / conning tower */
    B.metal.box(x, h * 0.45, z + len * 0.08,
                x, h, z + len * 0.08, beam * 0.55, len * 0.12);
    B.glass.box(x, h * 0.72, z + len * 0.08,
                x, h * 0.92, z + len * 0.08, beam * 0.35, len * 0.06);
    /* diving planes */
    B.metal.box(x + beam * 0.55, h * 0.55, z + len * 0.08,
                x + beam * 0.95, h * 0.62, z + len * 0.08, beam * 0.35, 1.2);
    B.metal.box(x - beam * 0.55, h * 0.55, z + len * 0.08,
                x - beam * 0.95, h * 0.62, z + len * 0.08, beam * 0.35, 1.2);
  }

  /**
   * Destroyer / frigate silhouette — Canadian naval class for San Juans /
   * Victoria approaches. Long low hull, stepped superstructure, mast, gun
   * mount. No pennant numbers, no RCN marks — shape only.
   */
  function destroyer(B, x, z, len, beam, h) {
    len = len || 130; beam = beam || 16; h = h || 22;
    /* hull */
    B.metal.box(x, 0, z, x, h * 0.28, z, beam, len);
    /* flared bow step */
    B.metal.box(x, 0, z + len * 0.42, x, h * 0.22, z + len * 0.42,
                beam * 0.75, len * 0.12);
    /* superstructure midships */
    B.metal.box(x, h * 0.28, z - len * 0.02,
                x, h * 0.62, z - len * 0.02, beam * 0.72, len * 0.28);
    B.glass.box(x, h * 0.48, z - len * 0.02,
                x, h * 0.60, z - len * 0.02, beam * 0.55, len * 0.16);
    /* funnel */
    B.stone.box(x, h * 0.55, z - len * 0.08,
                x, h * 0.85, z - len * 0.08, beam * 0.22, len * 0.08);
    /* mast */
    B.metal.box(x, h * 0.55, z + len * 0.04,
                x, h * 1.05, z + len * 0.04, 0.8, 0.8);
    /* gun mount forward */
    B.metal.box(x, h * 0.28, z + len * 0.28,
                x, h * 0.42, z + len * 0.28, beam * 0.35, len * 0.08);
    B.metal.box(x, h * 0.38, z + len * 0.32,
                x, h * 0.42, z + len * 0.40, 1.2, len * 0.10);
    /* hangar / flight deck aft (modern frigate class) */
    B.metal.box(x, h * 0.28, z - len * 0.32,
                x, h * 0.48, z - len * 0.32, beam * 0.65, len * 0.18);
  }

  /** Long naval pier / mole. */
  function navalPier(B, x, z, len, depth, h) {
    len = len || 200; depth = depth || 18; h = h || 4;
    B.stone.box(x, 0, z, x, h, z, depth, len);
    for (var p = -2; p <= 2; p++) {
      B.metal.box(x + depth * 0.4, h, z + p * (len * 0.18),
                  x + depth * 0.4, h + 8, z + p * (len * 0.18), 0.4, 0.4);
    }
  }

  /**
   * Sound / bay water sheet — deep body + shoal shelf + far water.
   * Uses dedicated `water` / `shoal` materials (not building glass).
   * v6.46: hard size caps — basing errors must never spawn km-wide teal slabs
   * that read as midair "constructions" / false clouds.
   */
  function soundWater(B, x, z, w, d) {
    w = Math.min(w || 360, 400);
    d = Math.min(d || 440, 520);
    var W = B.water || B.glass;
    var S = B.shoal || B.glass;
    /* deep body — slightly below grade so embankments read above it */
    W.box(x, -2.8, z, x, -0.15, z, w, d);
    /* mid shelf */
    W.box(x - w * 0.08, -1.4, z, x - w * 0.08, 0.05, z, w * 0.78, d * 0.92);
    /* nearshore shoal (lighter teal) between road and deep */
    S.box(x - w * 0.32, -0.6, z, x - w * 0.32, 0.12, z, w * 0.38, d * 0.88);
    /* far band — kept narrower so it cannot dominate the horizon as a slab */
    W.box(x + w * 0.22, -3.2, z, x + w * 0.22, -0.4, z, w * 0.48, d * 0.95);
  }

  /**
   * Forested island mass in the sound (Camano / Whidbey / San Juan peeks).
   *
   * Was flat multi-box stacks up to 220×150×55 m — same failure class as the
   * Baker foothill slabs (huge dark-green midair "buildings"). v6.46: compact
   * multi-tier mound with hill aspect; tight caps so catalogue rows cannot
   * reintroduce warehouse-scale midair green.
   */
  function soundIsland(B, x, z, w, d, h) {
    w = Math.min(w || 55, 72);
    d = Math.min(d || 42, 58);
    h = Math.min(h || 18, 28);
    var R = B.rock || B.stone;
    var F = B.forest || B.stone;
    /* rock pedestal, then 2 forest tiers — soft hill, not a warehouse */
    R.box(x, -0.5, z, x, h * 0.26, z, w, d);
    F.box(x, h * 0.20, z, x, h * 0.58, z, w * 0.70, d * 0.68);
    F.box(x, h * 0.50, z, x, h * 0.90, z, w * 0.40, d * 0.38);
    if (B.shoal) {
      B.shoal.box(x, -0.7, z, x, 0.02, z, w * 1.12, d * 1.10);
    }
  }

  /** Container freighter / bulk carrier silhouette for port views. */
  function freighter(B, x, z, len, beam, h) {
    len = len || 180; beam = beam || 28; h = h || 32;
    B.metal.box(x, 0, z, x, h * 0.35, z, beam, len);
    B.stone.box(x, h * 0.35, z, x, h * 0.42, z, beam * 1.05, len * 1.02);
    /* bridge / superstructure aft */
    B.metal.box(x, h * 0.42, z - len * 0.32,
                x, h * 0.85, z - len * 0.32, beam * 0.7, len * 0.14);
    B.glass.box(x, h * 0.70, z - len * 0.32,
                x, h * 0.82, z - len * 0.32, beam * 0.55, len * 0.08);
    /* stack of containers as stepped blocks amidships */
    for (var c = -2; c <= 2; c++) {
      B.stone.box(x, h * 0.42, z + c * (len * 0.08),
                  x, h * 0.42 + 8 + (c & 1) * 3, z + c * (len * 0.08),
                  beam * 0.85, len * 0.06);
    }
    /* funnel */
    B.metal.box(x + beam * 0.15, h * 0.75, z - len * 0.30,
                x + beam * 0.15, h * 1.05, z - len * 0.30, 4, 5);
  }

  function clockTower(B, x, z, h, w) {
    /* small-city civic clock tower — Sedro, Lynden, downtown strip */
    B.stone.box(x, 0, z, x, h * 0.78, z, w, w);
    B.stone.box(x, h * 0.78, z, x, h * 0.88, z, w * 1.15, w * 1.15);
    B.glass.box(x, h * 0.82, z + w * 0.55, x, h * 0.9, z + w * 0.55,
                w * 0.55, 0.2);
    B.stone.box(x, h * 0.88, z, x, h, z, w * 0.35, w * 0.35);
  }

  /** A multi-storey car park: open decks, no glass. Every hospital has one. */
  function carPark(B, x, z, w, d, levels) {
    var lh = 3.1;
    for (var i = 0; i <= levels; i++) {
      B.stone.box(x, i * lh, z, x, i * lh + 0.35, z, w, d);     // the deck
    }
    for (var c = -1; c <= 1; c += 2) {
      B.stone.box(x + c * w * 0.5, 0, z, x + c * w * 0.5, levels * lh, z,
                  0.5, d);
      B.stone.box(x, 0, z + c * d * 0.5, x, levels * lh, z + c * d * 0.5,
                  w, 0.5);
    }
  }

  /* ---- TRACK-ANCHORED SKYLINE (station-by-station deployment) -----------
   *
   * Douglas: place city assets with station-by-station offsets — a direction
   * for asset creation and deployment, not a single city-core blob.
   *
   * Each entry is pinned to the track:
   *   mp     stage milepost (resolved via track.metresAtMilepost → station)
   *   lat    metres LEFT of travel (+ = left of increasing station)
   *   kind   landmark archetype (observation, point, crane, …)
   *   since  era gate
   *
   * As the ambulance rolls south on I-5, assets appear at real station
   * positions with progressive lateral offsets (downtown west of the trench,
   * First Hill east). Deploy new skyline art by appending rows here.
   */
  /* =========================================================================
   * PUGET SOUND + BOUNDARY BAY + FRASER — corridor water catalogue
   *
   * Built hard for road AND helo: dense station samples, large sheets,
   * named island peeks, ferries/ships. West of I-5 SB ≈ lat < 0 on
   * harborview (right of travel). Helo uses the same catalogue at long
   * reach so a flight over Everett/Camano still has water under it.
   * ========================================================================= */
  var TRACK_WATER = {
    /* ---- SR-11 Chuckanut: Samish Bay → Larrabee cliffs → Bellingham Bay --
     * West peeks of salt water for most of the coastal climb; denser at
     * Larrabee / Oyster Dome band; Fairhaven / Bellingham Bay at the north. */
    chuckanut_sr11: [
      { at: 0.08, lat: -700, kind: 'water', w: 480, d: 800, since: 1900 },
      { at: 0.16, lat: -850, kind: 'water', w: 520, d: 900, since: 1900 },
      { at: 0.24, lat: -900, kind: 'water', w: 560, d: 950, since: 1900 },
      { at: 0.32, lat: -750, kind: 'water', w: 500, d: 850, since: 1900 },
      { at: 0.40, lat: -1000, kind: 'water', w: 600, d: 1000, since: 1900 },
      { at: 0.48, lat: -650, kind: 'water', w: 420, d: 700, since: 1900 },
      { at: 0.52, lat: -900, kind: 'water', w: 550, d: 920, since: 1900 },
      { at: 0.58, lat: -800, kind: 'water', w: 500, d: 860, since: 1900 },
      { at: 0.66, lat: -700, kind: 'water', w: 460, d: 780, since: 1900 },
      { at: 0.74, lat: -900, kind: 'water', w: 520, d: 900, since: 1900 },
      { at: 0.80, lat: -1100, kind: 'water', w: 600, d: 1000, since: 1900 },
      { at: 0.86, lat: -950, kind: 'water', w: 540, d: 920, since: 1900 }
    ],

    /* ---- SR-20 west: Skagit flats → Swinomish → Deception Pass → Whidbey --
     * Continuous salt water on both sides of the Pass; Padilla Bay west of
     * the flats; Ault Field / Crescent Harbor near Oak Harbor. */
    skagit_sr20: [
      /* Padilla Bay / Skagit flats peeks (west of Burlington→Swinomish) */
      { mp: 54.0, lat: -900, kind: 'water', w: 520, d: 900, since: 1900 },
      { mp: 52.5, lat: -1100, kind: 'water', w: 580, d: 1000, since: 1900 },
      { mp: 51.5, lat: -800, kind: 'water', w: 480, d: 850, since: 1900 },
      /* Swinomish Channel under Berentson Bridge */
      { mp: 50.9, lat: -200, kind: 'water', w: 220, d: 400, since: 1900 },
      { mp: 50.8, lat: 200, kind: 'water', w: 220, d: 400, since: 1900 },
      /* Fidalgo Island forest approaches — peeks of Rosario / Burrows */
      { mp: 47.0, lat: -700, kind: 'water', w: 400, d: 700, since: 1900 },
      { mp: 45.0, lat: -900, kind: 'water', w: 450, d: 800, since: 1900 },
      { mp: 44.0, lat: 600, kind: 'water', w: 300, d: 500, since: 1900 },
      /* DECEPTION PASS — the set piece: deep water both sides of the twin arches */
      { mp: 42.2, lat: -350, kind: 'water', w: 380, d: 600, since: 1900 },
      { mp: 42.0, lat: 350, kind: 'water', w: 380, d: 600, since: 1900 },
      { mp: 41.9, lat: -500, kind: 'water', w: 520, d: 900, since: 1900 },
      { mp: 41.8, lat: 500, kind: 'water', w: 520, d: 900, since: 1900 },
      { mp: 41.7, lat: -600, kind: 'water', w: 560, d: 1000, since: 1900 },
      { mp: 41.6, lat: 600, kind: 'water', w: 560, d: 1000, since: 1900 },
      /* Pass Islands / rock peeks */
      { mp: 42.05, lat: -180, kind: 'island', w: 40, d: 30, h: 22, since: 1900 },
      { mp: 41.85, lat: 160, kind: 'island', w: 55, d: 40, h: 28, since: 1900 },
      /* Whidbey Island civilian coast — west beaches + east harbor peeks */
      { mp: 41.0, lat: -650, kind: 'water', w: 420, d: 700, since: 1900 },
      { mp: 40.5, lat: -700, kind: 'water', w: 400, d: 650, since: 1900 },
      { mp: 40.0, lat: 550, kind: 'water', w: 320, d: 500, since: 1900 },
      { mp: 39.5, lat: -750, kind: 'water', w: 440, d: 720, since: 1900 },
      { mp: 39.0, lat: -800, kind: 'water', w: 450, d: 750, since: 1900 },
      { mp: 38.5, lat: 600, kind: 'water', w: 360, d: 550, since: 1900 },
      { mp: 38.0, lat: -850, kind: 'water', w: 480, d: 800, since: 1900 },
      { mp: 37.5, lat: -900, kind: 'water', w: 500, d: 850, since: 1900 },
      { mp: 37.0, lat: 650, kind: 'water', w: 380, d: 600, since: 1900 },
      /* Oak Harbor / Crescent Harbor / Ault Field water — civilian marina side */
      { mp: 36.5, lat: 700, kind: 'water', w: 400, d: 650, since: 1900 },
      { mp: 36.0, lat: 720, kind: 'water', w: 420, d: 700, since: 1900 },
      { mp: 36.0, lat: -550, kind: 'water', w: 360, d: 580, since: 1900 },
      { mp: 35.5, lat: -600, kind: 'water', w: 480, d: 800, since: 1900 },
      { mp: 35.5, lat: 680, kind: 'marina', n: 14, h: 10, since: 1965 },
      { mp: 35.2, lat: 500, kind: 'water', w: 380, d: 600, since: 1900 },
      { mp: 35.0, lat: 520, kind: 'water', w: 400, d: 620, since: 1900 },
      { mp: 35.0, lat: -480, kind: 'water', w: 360, d: 560, since: 1900 },
      { mp: 34.8, lat: 450, kind: 'pier', len: 80, depth: 12, h: 3, since: 1960 }
    ],

    harborview_i5: [
      /* ---- Chuckanut / Samish peeks (south of Bellingham) ---------------- */
      { mp: 248.0, lat: -1100, kind: 'water', w: 420, d: 700, since: 1900 },
      { mp: 246.0, lat: -1300, kind: 'water', w: 500, d: 850, since: 1900 },
      { mp: 245.0, lat: -2200, kind: 'island', w: 120, d: 80, h: 40, since: 1900 },
      { mp: 242.0, lat: -1000, kind: 'water', w: 450, d: 750, since: 1900 },
      { mp: 240.0, lat: -1200, kind: 'water', w: 480, d: 800, since: 1900 },
      { mp: 238.0, lat: -2000, kind: 'island', w: 100, d: 70, h: 28, since: 1900 },

      /* ---- Padilla / Fidalgo peeks (Burlington–Anacortes horizon) -------- */
      { mp: 232.0, lat: -1400, kind: 'water', w: 550, d: 900, since: 1900 },
      { mp: 230.0, lat: -1600, kind: 'water', w: 600, d: 1000, since: 1900 },
      { mp: 229.0, lat: -2800, kind: 'island', w: 180, d: 120, h: 48, since: 1900 },
      { mp: 228.0, lat: -3200, kind: 'island', w: 140, d: 90, h: 36, since: 1900 },
      { mp: 226.0, lat: -1500, kind: 'water', w: 520, d: 850, since: 1900 },
      { mp: 224.0, lat: -1700, kind: 'water', w: 560, d: 900, since: 1900 },
      { mp: 223.0, lat: -2600, kind: 'island', w: 110, d: 75, h: 30, since: 1900 },

      /* ---- Skagit flats → Stanwood (still some open water west) ---------- */
      { mp: 220.0, lat: -1200, kind: 'water', w: 480, d: 800, since: 1900 },
      { mp: 218.0, lat: -1300, kind: 'water', w: 500, d: 850, since: 1900 },
      { mp: 216.0, lat: -1400, kind: 'water', w: 540, d: 900, since: 1900 },

      /* ---- Camano / Port Susan (THE big continuous water wall) ----------- */
      { mp: 214.5, lat: -1000, kind: 'water', w: 700, d: 1200, since: 1900 },
      { mp: 213.5, lat: -1200, kind: 'water', w: 750, d: 1300, since: 1900 },
      { mp: 212.5, lat: -2200, kind: 'island', w: 200, d: 140, h: 42, since: 1900 },
      { mp: 212.0, lat: -1100, kind: 'water', w: 720, d: 1250, since: 1900 },
      { mp: 211.0, lat: -1300, kind: 'water', w: 700, d: 1200, since: 1900 },
      { mp: 210.0, lat: -2500, kind: 'island', w: 160, d: 110, h: 38, since: 1900 },
      { mp: 209.0, lat: -1200, kind: 'water', w: 680, d: 1150, since: 1900 },
      { mp: 208.0, lat: -1400, kind: 'water', w: 700, d: 1200, since: 1900 },
      { mp: 207.0, lat: -2300, kind: 'island', w: 130, d: 90, h: 32, since: 1900 },
      { mp: 206.0, lat: -1100, kind: 'water', w: 650, d: 1100, since: 1900 },
      { mp: 204.0, lat: -1300, kind: 'water', w: 620, d: 1000, since: 1900 },
      { mp: 202.0, lat: -1200, kind: 'water', w: 600, d: 950, since: 1900 },
      { mp: 200.0, lat: -1400, kind: 'water', w: 580, d: 900, since: 1900 },

      /* ---- Everett / Possession Sound (dense for road + helo + navy) ---- */
      { mp: 198.0, lat: -900, kind: 'water', w: 650, d: 1100, since: 1900 },
      { mp: 196.5, lat: -1000, kind: 'water', w: 700, d: 1200, since: 1900 },
      { mp: 195.5, lat: -1100, kind: 'water', w: 720, d: 1250, since: 1900 },
      { mp: 194.5, lat: -1200, kind: 'water', w: 750, d: 1300, since: 1900 },
      { mp: 193.5, lat: -1300, kind: 'water', w: 780, d: 1400, since: 1900 },
      { mp: 192.5, lat: -1200, kind: 'water', w: 720, d: 1250, since: 1900 },
      { mp: 191.5, lat: -1100, kind: 'water', w: 700, d: 1200, since: 1900 },
      { mp: 190.5, lat: -1000, kind: 'water', w: 680, d: 1100, since: 1900 },
      { mp: 195.0, lat: -2400, kind: 'island', w: 120, d: 80, h: 26, since: 1900 },
      { mp: 193.0, lat: -2800, kind: 'island', w: 150, d: 100, h: 34, since: 1900 },
      { mp: 191.0, lat: -2600, kind: 'island', w: 110, d: 75, h: 28, since: 1900 },
      /* ferries / traffic on the sound */
      { mp: 194.0, lat: -1900, kind: 'ferry', w: 36, d: 85, h: 20, since: 1960 },
      { mp: 191.5, lat: -2100, kind: 'ferry', w: 38, d: 90, h: 22, since: 1970 },
      { mp: 192.0, lat: -2000, kind: 'freighter', len: 160, beam: 26, h: 30, since: 1965 },

      /* ---- Mukilteo / Whidbey spine (big island wall) --------------------- */
      { mp: 189.0, lat: -1000, kind: 'water', w: 650, d: 1100, since: 1900 },
      { mp: 188.0, lat: -1100, kind: 'water', w: 680, d: 1150, since: 1900 },
      { mp: 187.0, lat: -2400, kind: 'island', w: 220, d: 150, h: 55, since: 1900 },
      { mp: 186.0, lat: -1200, kind: 'water', w: 700, d: 1200, since: 1900 },
      { mp: 185.0, lat: -2600, kind: 'island', w: 200, d: 140, h: 50, since: 1900 },
      { mp: 184.0, lat: -1100, kind: 'water', w: 650, d: 1100, since: 1900 },
      { mp: 183.0, lat: -2500, kind: 'island', w: 180, d: 120, h: 46, since: 1900 },
      { mp: 182.0, lat: -1000, kind: 'water', w: 620, d: 1000, since: 1900 },
      { mp: 186.5, lat: -1800, kind: 'ferry', w: 40, d: 95, h: 22, since: 1960 },

      /* ---- Edmonds / Kingston ferry lane --------------------------------- */
      { mp: 180.0, lat: -900, kind: 'water', w: 580, d: 950, since: 1900 },
      { mp: 178.5, lat: -1000, kind: 'water', w: 600, d: 1000, since: 1900 },
      { mp: 177.0, lat: -1100, kind: 'water', w: 620, d: 1050, since: 1900 },
      { mp: 176.0, lat: -2200, kind: 'island', w: 140, d: 95, h: 36, since: 1900 },
      { mp: 175.0, lat: -1000, kind: 'water', w: 580, d: 950, since: 1900 },
      { mp: 174.0, lat: -1200, kind: 'water', w: 600, d: 1000, since: 1900 },
      { mp: 177.5, lat: -1700, kind: 'ferry', w: 38, d: 90, h: 21, since: 1960 },
      { mp: 175.5, lat: -1900, kind: 'ferry', w: 40, d: 92, h: 22, since: 1970 },

      /* ---- Shoreline / Ballard peeks into the Ship Canal approach -------- */
      { mp: 172.0, lat: -900, kind: 'water', w: 500, d: 800, since: 1900 },
      { mp: 170.5, lat: -1000, kind: 'water', w: 520, d: 850, since: 1900 },
      { mp: 169.0, lat: -1100, kind: 'water', w: 480, d: 750, since: 1900 },
      { mp: 168.5, lat: -800, kind: 'water', w: 400, d: 600, since: 1900 },
      /* Lake Union / Ship Canal class water east+west peeks near 168 */
      { mp: 168.3, lat: 600, kind: 'water', w: 280, d: 400, since: 1900 },
      { mp: 168.0, lat: -700, kind: 'water', w: 360, d: 500, since: 1900 },
      { mp: 167.5, lat: -900, kind: 'water', w: 380, d: 520, since: 1900 },
      { mp: 166.5, lat: -1000, kind: 'water', w: 420, d: 600, since: 1900 },
      { mp: 166.0, lat: 800, kind: 'water', w: 300, d: 420, since: 1900 },
      { mp: 165.5, lat: -1100, kind: 'water', w: 400, d: 550, since: 1900 }
    ],

    /* ---- Peace Arch / BC-99 → VGH: Boundary Bay + Fraser + Vancouver port
     * Stage runs N (dir+). West of road = left of travel = +lat. Dense for
     * road peeks and helo over the delta. -------------------------------- */
    peacearch_vgh: [
      /* THE NORTH ARM UNDER THE OAK STREET BRIDGE (2026-09-18): water at
       * its own level under the deck, km 76.46-77.26 */
      { at: 0.9150, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.9195, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.9230, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.9190, lat: -380, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.9190, lat: 380, kind: 'water', w: 400, d: 520, since: 1900 },
      /* Blaine / Semiahmoo / Boundary Bay — continuous water west */
      { at: 0.36, lat: 650, kind: 'water', w: 500, d: 850, since: 1900 },
      { at: 0.38, lat: 750, kind: 'water', w: 550, d: 900, since: 1900 },
      { at: 0.40, lat: 850, kind: 'water', w: 600, d: 1000, since: 1900 },
      { at: 0.42, lat: 900, kind: 'water', w: 620, d: 1050, since: 1900 },
      { at: 0.44, lat: 950, kind: 'water', w: 600, d: 1000, since: 1900 },
      { at: 0.43, lat: 1600, kind: 'island', w: 90, d: 60, h: 20, since: 1900 },
      { at: 0.41, lat: 500, kind: 'marina', n: 14, h: 13, since: 1965 },
      /* White Rock beach / Boundary Bay still open */
      { at: 0.46, lat: 800, kind: 'water', w: 580, d: 950, since: 1900 },
      { at: 0.48, lat: 850, kind: 'water', w: 560, d: 900, since: 1900 },
      { at: 0.50, lat: 900, kind: 'water', w: 540, d: 880, since: 1900 },
      { at: 0.52, lat: 850, kind: 'water', w: 520, d: 850, since: 1900 },
      { at: 0.54, lat: 800, kind: 'water', w: 500, d: 800, since: 1900 },
      { at: 0.49, lat: 1400, kind: 'island', w: 70, d: 50, h: 16, since: 1900 },
      /* South Surrey / Crescent Beach peeks */
      { at: 0.58, lat: 700, kind: 'water', w: 450, d: 700, since: 1900 },
      { at: 0.62, lat: 650, kind: 'water', w: 420, d: 650, since: 1900 },
      /* Fraser delta — bigger sheets for helo */
      { at: 0.66, lat: 700, kind: 'water', w: 500, d: 800, since: 1900 },
      { at: 0.70, lat: 800, kind: 'water', w: 550, d: 900, since: 1900 },
      { at: 0.74, lat: 850, kind: 'water', w: 580, d: 950, since: 1900 },
      { at: 0.78, lat: 800, kind: 'water', w: 550, d: 900, since: 1900 },
      /* Richmond / North Arm — port of Vancouver class */
      { at: 0.80, lat: 900, kind: 'water', w: 600, d: 1000, since: 1900 },
      { at: 0.82, lat: 1000, kind: 'water', w: 650, d: 1100, since: 1900 },
      { at: 0.84, lat: 1100, kind: 'water', w: 700, d: 1200, since: 1900 },
      { at: 0.86, lat: 1200, kind: 'water', w: 720, d: 1250, since: 1900 },
      { at: 0.88, lat: 1100, kind: 'water', w: 680, d: 1100, since: 1900 },
      { at: 0.83, lat: 1600, kind: 'freighter', len: 190, beam: 28, h: 33, since: 1960 },
      { at: 0.85, lat: 1800, kind: 'freighter', len: 210, beam: 32, h: 36, since: 1970 },
      { at: 0.87, lat: 1700, kind: 'freighter', len: 180, beam: 28, h: 32, since: 1975 },
      { at: 0.84, lat: 1400, kind: 'crane', h: 52, reach: 40, facing: 1, since: 1975 },
      { at: 0.86, lat: 1500, kind: 'crane', h: 56, reach: 42, facing: 1, since: 1980 },
      { at: 0.88, lat: 1450, kind: 'crane', h: 50, reach: 38, facing: 1, since: 1985 },
      /* Oak Street Bridge / False Creek / harbour peeks */
      { at: 0.90, lat: 600, kind: 'water', w: 400, d: 550, since: 1900 },
      { at: 0.92, lat: 700, kind: 'water', w: 450, d: 600, since: 1900 },
      { at: 0.94, lat: 800, kind: 'water', w: 480, d: 650, since: 1900 },
      { at: 0.96, lat: 750, kind: 'water', w: 420, d: 550, since: 1900 },
      { at: 0.93, lat: 1700, kind: 'freighter', len: 170, beam: 26, h: 31, since: 1965 },
      { at: 0.95, lat: 1300, kind: 'crane', h: 58, reach: 44, facing: -1, since: 1970 },
      { at: 0.94, lat: 500, kind: 'marina', n: 20, h: 16, since: 1975 }
    ],

    /* ---- Sea-to-Sky: Howe Sound fills the whole west side from Squamish to
     * Horseshoe Bay. Stage runs SOUTH, so west of road = RIGHT of travel =
     * negative lat. Burrard Inlet under the Lions Gate, both flanks. ------ */
    whistler_vgh: [
      { at: 0.50, lat: -700, kind: 'water', w: 900, d: 1400, since: 1900 },
      { at: 0.54, lat: -650, kind: 'water', w: 900, d: 1400, since: 1900 },
      { at: 0.58, lat: -600, kind: 'water', w: 950, d: 1500, since: 1900 },
      { at: 0.62, lat: -650, kind: 'water', w: 950, d: 1500, since: 1900 },
      { at: 0.66, lat: -700, kind: 'water', w: 900, d: 1400, since: 1900 },
      { at: 0.70, lat: -650, kind: 'water', w: 900, d: 1400, since: 1900 },
      { at: 0.74, lat: -600, kind: 'water', w: 950, d: 1500, since: 1900 },
      { at: 0.78, lat: -650, kind: 'water', w: 900, d: 1400, since: 1900 },
      { at: 0.60, lat: -2600, kind: 'island', w: 400, d: 260, h: 90, since: 1900 },
      { at: 0.72, lat: -3200, kind: 'island', w: 600, d: 380, h: 120, since: 1900 },
      { at: 0.80, lat: -900, kind: 'marina', n: 18, h: 14, since: 1960 },
      { at: 0.932, lat: 500, kind: 'water', w: 700, d: 900, since: 1900 },
      { at: 0.932, lat: -500, kind: 'water', w: 700, d: 900, since: 1900 },
      { at: 0.940, lat: -1800, kind: 'crane', h: 60, reach: 46, facing: 1, since: 1965 }
    ],

    /* ---- Point Roberts: water almost all around — helo-critical ---------- */
    point_roberts_vgh: [
      { at: 0.02, lat: 700, kind: 'water', w: 600, d: 1000, since: 1900 },
      { at: 0.04, lat: -650, kind: 'water', w: 580, d: 950, since: 1900 },
      { at: 0.05, lat: 750, kind: 'water', w: 620, d: 1050, since: 1900 },
      { at: 0.06, lat: -600, kind: 'water', w: 560, d: 900, since: 1900 },
      { at: 0.08, lat: 800, kind: 'water', w: 650, d: 1100, since: 1900 },
      { at: 0.10, lat: -550, kind: 'water', w: 520, d: 850, since: 1900 },
      { at: 0.05, lat: 1400, kind: 'island', w: 100, d: 70, h: 20, since: 1900 },
      { at: 0.07, lat: -1200, kind: 'island', w: 80, d: 55, h: 16, since: 1900 },
      { at: 0.09, lat: 900, kind: 'marina', n: 14, h: 13, since: 1970 },
      /* Border / causeway — water both flanks */
      { at: 0.14, lat: 700, kind: 'water', w: 500, d: 800, since: 1900 },
      { at: 0.16, lat: -550, kind: 'water', w: 480, d: 750, since: 1900 },
      { at: 0.18, lat: 750, kind: 'water', w: 520, d: 850, since: 1900 },
      { at: 0.20, lat: -500, kind: 'water', w: 450, d: 700, since: 1900 },
      { at: 0.22, lat: 700, kind: 'water', w: 500, d: 800, since: 1900 },
      /* Tsawwassen ferry — open Strait + ferry mass (helo landmark) */
      { at: 0.24, lat: 1000, kind: 'water', w: 750, d: 1300, since: 1900 },
      { at: 0.26, lat: 1200, kind: 'water', w: 800, d: 1400, since: 1900 },
      { at: 0.28, lat: 1300, kind: 'water', w: 820, d: 1450, since: 1900 },
      { at: 0.30, lat: 1200, kind: 'water', w: 780, d: 1350, since: 1900 },
      { at: 0.27, lat: 1700, kind: 'ferry', w: 42, d: 100, h: 24, since: 1960 },
      { at: 0.29, lat: 1600, kind: 'ferry', w: 40, d: 95, h: 22, since: 1970 },
      { at: 0.28, lat: 1500, kind: 'freighter', len: 180, beam: 28, h: 32, since: 1970 },
      { at: 0.30, lat: 1100, kind: 'pier', len: 180, depth: 18, h: 4, since: 1960 },
      /* Hwy 17 / Richmond — North Arm + port peeks */
      { at: 0.45, lat: 700, kind: 'water', w: 450, d: 700, since: 1900 },
      { at: 0.55, lat: 800, kind: 'water', w: 500, d: 800, since: 1900 },
      { at: 0.62, lat: 850, kind: 'water', w: 520, d: 850, since: 1900 },
      { at: 0.68, lat: 900, kind: 'water', w: 550, d: 900, since: 1900 },
      { at: 0.72, lat: 1000, kind: 'water', w: 600, d: 1000, since: 1900 },
      { at: 0.70, lat: 1400, kind: 'crane', h: 52, reach: 40, facing: 1, since: 1980 },
      { at: 0.73, lat: 1500, kind: 'freighter', len: 200, beam: 30, h: 34, since: 1975 },
      { at: 0.88, lat: 600, kind: 'water', w: 380, d: 500, since: 1900 },
      { at: 0.92, lat: 700, kind: 'water', w: 400, d: 550, since: 1900 },
      { at: 0.96, lat: 650, kind: 'water', w: 360, d: 480, since: 1900 }
    ],

    /* ---- The North Shore (2026-09-18): Burrard Inlet under the Ironworkers
     * Memorial Bridge, km 4.56-5.88 --------------------------------------- */
    hwy1_northshore: [
      { at: 0.295, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.320, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.345, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.320, lat: -430, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.320, lat: 430, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.30, lat: 800, kind: 'water', w: 520, d: 900, since: 1900 },
      { at: 0.34, lat: -800, kind: 'water', w: 520, d: 900, since: 1900 },
      /* the inlet is ~1 km wide here: fill the tile grid both sides */
      { at: 0.295, lat: -430, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.295, lat: 430, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.345, lat: -430, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.345, lat: 430, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.30, lat: -800, kind: 'water', w: 520, d: 900, since: 1900 },
      { at: 0.34, lat: 800, kind: 'water', w: 520, d: 900, since: 1900 },
      { at: 0.32, lat: -1150, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.32, lat: 1150, kind: 'water', w: 400, d: 520, since: 1900 }
    ],

    /* ---- The Trans-Canada (2026-09-18): the Fraser under the Port Mann
     * (deck ~34 m over the water at km 26.4-28.4, so the river shows) and
     * the river beside Highway 1 from Port Kells to the bridge, on the
     * south = +lateral (westbound) side. ------------------------------- */
    transcanada_vgh: [
      { at: 0.42, lat: 900, kind: 'water', w: 520, d: 900, since: 1900 },
      { at: 0.46, lat: 800, kind: 'water', w: 520, d: 900, since: 1900 },
      { at: 0.49, lat: 650, kind: 'water', w: 480, d: 800, since: 1900 },
      { at: 0.513, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.521, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.529, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.517, lat: -430, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.517, lat: 430, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.525, lat: -430, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.525, lat: 430, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.55, lat: 700, kind: 'water', w: 480, d: 800, since: 1900 }
    ],

    /* ---- I-5 north to Peace Arch: Blaine / Semiahmoo (dense) ------------- */
    i5_north_peacearch: [
      { mp: 266.0, lat: 600, kind: 'water', w: 420, d: 650, since: 1900 },
      { mp: 268.0, lat: 700, kind: 'water', w: 480, d: 750, since: 1900 },
      { mp: 269.5, lat: 750, kind: 'water', w: 520, d: 850, since: 1900 },
      { mp: 270.5, lat: 800, kind: 'water', w: 550, d: 900, since: 1900 },
      { mp: 271.5, lat: 850, kind: 'water', w: 580, d: 950, since: 1900 },
      { mp: 272.5, lat: 900, kind: 'water', w: 600, d: 1000, since: 1900 },
      { mp: 273.5, lat: 920, kind: 'water', w: 620, d: 1050, since: 1900 },
      { mp: 274.5, lat: 900, kind: 'water', w: 600, d: 1000, since: 1900 },
      { mp: 275.5, lat: 850, kind: 'water', w: 560, d: 900, since: 1900 },
      { mp: 271.0, lat: 1500, kind: 'island', w: 80, d: 55, h: 16, since: 1900 },
      { mp: 273.0, lat: 1600, kind: 'island', w: 70, d: 50, h: 14, since: 1900 },
      { mp: 272.0, lat: 550, kind: 'marina', n: 12, h: 13, since: 1965 },
      { mp: 274.0, lat: 500, kind: 'pier', len: 100, depth: 14, h: 3.2, since: 1955 }
    ],

    /* ---- Fraser Hwy 1: river + port peeks into Metro Vancouver ---------- */
    fraser_vgh: [
      /* the North Arm under the Oak Street Bridge, km 106.84-107.64 (2026-09-18) */
      { at: 0.9370, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.9403, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.9435, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.9400, lat: -380, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.9400, lat: 380, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.70, lat: 650, kind: 'water', w: 420, d: 600, since: 1900 },
      { at: 0.75, lat: 700, kind: 'water', w: 480, d: 700, since: 1900 },
      { at: 0.80, lat: 800, kind: 'water', w: 520, d: 800, since: 1900 },
      { at: 0.84, lat: 850, kind: 'water', w: 560, d: 900, since: 1900 },
      { at: 0.88, lat: 900, kind: 'water', w: 600, d: 1000, since: 1900 },
      { at: 0.92, lat: 850, kind: 'water', w: 550, d: 850, since: 1900 },
      { at: 0.96, lat: 700, kind: 'water', w: 450, d: 650, since: 1900 },
      { at: 0.82, lat: 1200, kind: 'crane', h: 50, reach: 38, facing: 1, since: 1975 },
      { at: 0.86, lat: 1300, kind: 'crane', h: 54, reach: 40, facing: 1, since: 1980 },
      { at: 0.88, lat: 1400, kind: 'freighter', len: 190, beam: 28, h: 33, since: 1970 },
      { at: 0.91, lat: 1350, kind: 'freighter', len: 170, beam: 26, h: 30, since: 1975 }
    ],
    lynden_vgh: [
      /* the North Arm under the Oak Street Bridge, km 111.26-112.06 (2026-09-18) */
      { at: 0.9392, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.9424, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.9456, lat: 0, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.9420, lat: -380, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.9420, lat: 380, kind: 'water', w: 400, d: 520, since: 1900 },
      { at: 0.78, lat: 700, kind: 'water', w: 400, d: 550, since: 1900 },
      { at: 0.85, lat: 800, kind: 'water', w: 480, d: 700, since: 1900 },
      { at: 0.90, lat: 850, kind: 'water', w: 500, d: 750, since: 1900 },
      { at: 0.94, lat: 750, kind: 'water', w: 420, d: 600, since: 1900 },
      { at: 0.88, lat: 1200, kind: 'crane', h: 48, reach: 36, facing: 1, since: 1980 },
      { at: 0.91, lat: 1300, kind: 'freighter', len: 170, beam: 26, h: 30, since: 1970 }
    ]
  };

  var TRACK_SKYLINE = {
    /* ---- SR-20 / Deception Pass / Whidbey: San Juans + Canadian naval peeks
     * Douglas: denser military traffic than peacetime — RCN frigates/destroyers
     * and surfaced subs in the strait peeks; silhouettes only. */
    skagit_sr20: [
      /* San Juan peeks west of the Pass / Fidalgo */
      { mp: 44.0, lat: -1800, kind: 'island', w: 200, d: 140, h: 48, since: 1900 },
      { mp: 43.0, lat: -2200, kind: 'island', w: 160, d: 110, h: 40, since: 1900 },
      { mp: 42.5, lat: -1600, kind: 'destroyer', len: 135, beam: 16, h: 22,
        since: 1965 },
      { mp: 42.2, lat: -1900, kind: 'frigate', len: 120, beam: 14, h: 20,
        since: 1985 },
      { mp: 41.9, lat: -2100, kind: 'submarine', len: 90, beam: 10, h: 12,
        since: 1965 },
      { mp: 41.7, lat: 1600, kind: 'destroyer', len: 130, beam: 15, h: 21,
        since: 1970 },
      { mp: 41.5, lat: 1900, kind: 'submarine', len: 85, beam: 9, h: 11,
        since: 1958 },
      /* Whidbey east water — Crescent Harbor / Saratoga Passage peeks */
      { mp: 39.0, lat: 1400, kind: 'frigate', len: 115, beam: 14, h: 19,
        since: 1990 },
      { mp: 38.0, lat: -1700, kind: 'destroyer', len: 128, beam: 15, h: 21,
        since: 1968 },
      { mp: 37.0, lat: 1500, kind: 'submarine', len: 92, beam: 10, h: 12,
        since: 1962 },
      { mp: 36.5, lat: -1600, kind: 'submarine', len: 88, beam: 10, h: 11,
        since: 2000 },
      { mp: 36.0, lat: 1300, kind: 'frigate', len: 118, beam: 14, h: 20,
        since: 1992 },
      { mp: 35.5, lat: -1500, kind: 'destroyer', len: 125, beam: 15, h: 21,
        since: 1975 },
      { mp: 35.2, lat: 1200, kind: 'submarine', len: 90, beam: 10, h: 12,
        since: 1955 },
      { mp: 35.0, lat: -1800, kind: 'frigate', len: 120, beam: 14, h: 19,
        since: 1988 }
    ],

    harborview_i5: [
      /* ---- Everett naval (TRACK_SKYLINE so ships draw independent of city
       * core radius — always visible when you pass the station) ---------- */
      { mp: 194.2, lat: -1200, kind: 'pier', len: 220, depth: 20, h: 4,
        since: 1942 },
      { mp: 194.0, lat: -1450, kind: 'carrier', len: 290, beam: 40, h: 44,
        mothball: 1, since: 1946, until: 1972 },
      { mp: 193.6, lat: -1600, kind: 'carrier', len: 270, beam: 38, h: 42,
        mothball: 1, since: 1948, until: 1968 },
      { mp: 193.3, lat: -1500, kind: 'carrier', len: 330, beam: 44, h: 50,
        mothball: 0, since: 1994 },
      { mp: 194.4, lat: -1250, kind: 'submarine', len: 95, beam: 11, h: 13,
        since: 1952 },
      { mp: 193.8, lat: -1380, kind: 'submarine', len: 88, beam: 10, h: 12,
        since: 1955 },
      { mp: 193.1, lat: -1720, kind: 'submarine', len: 100, beam: 11, h: 13,
        since: 1958 },
      { mp: 192.7, lat: -1300, kind: 'submarine', len: 85, beam: 9, h: 11,
        since: 1962 },
      { mp: 192.4, lat: -1550, kind: 'submarine', len: 92, beam: 10, h: 12,
        since: 1965 },
      /* "wandering" subs further along the waterline as you roll south */
      { mp: 191.0, lat: -1400, kind: 'submarine', len: 90, beam: 10, h: 12,
        since: 1955 },
      { mp: 189.5, lat: -1500, kind: 'submarine', len: 88, beam: 10, h: 11,
        since: 1960 },
      { mp: 187.0, lat: -1450, kind: 'submarine', len: 92, beam: 10, h: 12,
        since: 1958 },
      { mp: 185.0, lat: -1550, kind: 'submarine', len: 86, beam: 9, h: 11,
        since: 1962 },
      { mp: 182.0, lat: -1300, kind: 'submarine', len: 90, beam: 10, h: 12,
        since: 1965 },
      { mp: 194.5, lat: -900, kind: 'marina', n: 14, h: 13, since: 1965 },

      /* ---- Northgate Mall band (175s) — urban mass, not empty ------------ */
      { mp: 175.8, lat: -200, kind: 'hall', len: 200, depth: 130, h: 12,
        since: 1950 },
      { mp: 175.4, lat: -240, kind: 'hall', len: 170, depth: 110, h: 15,
        since: 1965 },
      { mp: 175.2, lat: -180, kind: 'carpark', w: 65, d: 70, levels: 3,
        since: 1975 },
      { mp: 174.9, lat: 160, kind: 'carpark', w: 55, d: 60, levels: 4,
        since: 1985 },
      { mp: 175.6, lat: -280, kind: 'hall', len: 80, depth: 45, h: 10,
        since: 1990 },

      /* ---- far north peeks (Northgate / 175s) — Needle still a pin -------- */
      { mp: 176.5, lat: -4200, kind: 'observation', h: 184, since: 1962 },
      { mp: 176.0, lat: -3800, kind: 'point', w: 20, d: 18, h: 260, since: 1985 },
      { mp: 175.5, lat: -3600, kind: 'point', w: 16, d: 14, h: 200, since: 1990 },
      { mp: 175.0, lat: -4000, kind: 'gothic', w: 14, h: 140, since: 1914 },
      { mp: 174.5, lat: -3400, kind: 'point', w: 14, d: 12, h: 180, since: 2000 },
      { mp: 174.0, lat: -3200, kind: 'radio', h: 200, since: 1950 },
      /* ---- 173–171: Northgate → Ravenna band ------------------------------ */
      { mp: 173.5, lat: -3000, kind: 'observation', h: 184, since: 1962 },
      { mp: 173.0, lat: -2800, kind: 'point', w: 22, d: 20, h: 288, since: 1985 },
      { mp: 172.8, lat: -2600, kind: 'point', w: 16, d: 14, h: 220, since: 1988 },
      { mp: 172.5, lat: -2700, kind: 'point', w: 14, d: 14, h: 200, since: 1990 },
      { mp: 172.2, lat: -2400, kind: 'point', w: 18, d: 16, h: 235, since: 2000 },
      { mp: 171.8, lat: -2500, kind: 'point', w: 14, d: 12, h: 190, since: 2006 },
      { mp: 171.5, lat: -2300, kind: 'point', w: 18, d: 16, h: 270, since: 2017 },
      { mp: 171.2, lat: 1800, kind: 'point', w: 12, d: 12, h: 150, since: 1976 },
      { mp: 171.0, lat: -2200, kind: 'observation', h: 184, since: 1962 },
      /* ---- 170–169: Ravenna / U-District approach -------------------------- */
      { mp: 170.8, lat: -2100, kind: 'point', w: 16, d: 14, h: 210, since: 1992 },
      { mp: 170.5, lat: -2000, kind: 'point', w: 20, d: 18, h: 280, since: 1985 },
      { mp: 170.3, lat: -1900, kind: 'observation', h: 184, since: 1962 },
      { mp: 170.0, lat: -1800, kind: 'gothic', w: 15, h: 148, since: 1914 },
      { mp: 169.7, lat: -1750, kind: 'point', w: 15, d: 13, h: 195, since: 1982 },
      { mp: 169.5, lat: -1700, kind: 'arch', h: 28, w: 22, since: 1962 },
      { mp: 169.5, lat: -1650, kind: 'sphere', r: 12, standoff: 4, since: 1962 },
      { mp: 169.3, lat: -1600, kind: 'point', w: 14, d: 14, h: 220, since: 1990 },
      { mp: 169.0, lat: -1550, kind: 'observation', h: 184, since: 1962 },
      /* ---- 168: Ship Canal / Lake Union band — Needle closest west -------- */
      { mp: 168.8, lat: -1400, kind: 'observation', h: 184, since: 1962 },
      { mp: 168.6, lat: -1350, kind: 'arch', h: 26, w: 20, since: 1962 },
      { mp: 168.5, lat: -1300, kind: 'point', w: 22, d: 20, h: 288, since: 1985 },
      { mp: 168.4, lat: -1250, kind: 'point', w: 16, d: 14, h: 230, since: 1988 },
      { mp: 168.2, lat: -1200, kind: 'point', w: 18, d: 16, h: 250, since: 2005 },
      { mp: 168.0, lat: -1150, kind: 'gothic', w: 15, h: 148, since: 1914 },
      /* ---- 167–166: Galer / Lakeview / downtown wall ----------------------- */
      { mp: 167.8, lat: -1100, kind: 'point', w: 20, d: 18, h: 270, since: 2017 },
      { mp: 167.6, lat: -1000, kind: 'point', w: 18, d: 16, h: 240, since: 2000 },
      { mp: 167.4, lat: -950, kind: 'observation', h: 184, since: 1962 },
      { mp: 167.2, lat: -900, kind: 'point', w: 16, d: 14, h: 210, since: 1990 },
      { mp: 167.0, lat: -850, kind: 'point', w: 22, d: 20, h: 288, since: 1985 },
      { mp: 166.8, lat: -800, kind: 'point', w: 14, d: 12, h: 190, since: 2006 },
      { mp: 166.6, lat: -750, kind: 'point', w: 16, d: 14, h: 220, since: 1988 },
      { mp: 166.5, lat: -780, kind: 'observation', h: 184, since: 1962 },
      { mp: 166.4, lat: -720, kind: 'arch', h: 28, w: 22, since: 1962 },
      { mp: 166.4, lat: -700, kind: 'sphere', r: 12, standoff: 4, since: 1962 },
      { mp: 166.3, lat: -680, kind: 'gothic', w: 15, h: 148, since: 1914 },
      { mp: 166.2, lat: 400, kind: 'hospital', w: 55, d: 40, h: 48, levels: 5,
        since: 1931 },
      { mp: 166.1, lat: -650, kind: 'point', w: 18, d: 16, h: 235, since: 2000 },
      { mp: 166.0, lat: -600, kind: 'point', w: 14, d: 14, h: 200, since: 1990 },
      /* ---- 165s: First Hill / SODO peeks from the trench ------------------- */
      { mp: 165.8, lat: 350, kind: 'hospital', w: 55, d: 40, h: 48, levels: 5,
        since: 1931 },
      { mp: 165.7, lat: -550, kind: 'point', w: 16, d: 14, h: 220, since: 1988 },
      { mp: 165.6, lat: 900, kind: 'crane', h: 62, reach: 48, facing: -1,
        since: 1965 },
      { mp: 165.5, lat: 1000, kind: 'crane', h: 62, reach: 48, facing: -1,
        since: 1972 },
      { mp: 165.5, lat: 700, kind: 'dome', r: 100, h: 44, since: 1976,
        until: 2000 },
      { mp: 165.4, lat: 750, kind: 'hall', len: 160, depth: 120, h: 28,
        since: 1999 },
      { mp: 165.4, lat: 820, kind: 'hall', len: 140, depth: 100, h: 32,
        since: 2002 },
      { mp: 165.3, lat: 780, kind: 'lights', h: 42, n: 6, since: 1999 },
      { mp: 165.3, lat: 1100, kind: 'crane', h: 58, reach: 44, facing: -1,
        since: 1988 },
      { mp: 165.2, lat: -500, kind: 'point', w: 20, d: 18, h: 260, since: 1985 },
      { mp: 165.1, lat: 300, kind: 'hospital', w: 55, d: 40, h: 48, levels: 5,
        since: 1931 },
      { mp: 165.0, lat: -450, kind: 'point', w: 16, d: 14, h: 200, since: 1990 },
      /* intermediate tower fill every ~0.15 mi so the wall does not pop */
      { mp: 175.2, lat: -3700, kind: 'point', w: 12, d: 11, h: 160, since: 1985 },
      { mp: 174.2, lat: -3300, kind: 'point', w: 12, d: 11, h: 170, since: 1995 },
      { mp: 173.2, lat: -2900, kind: 'point', w: 13, d: 12, h: 185, since: 2000 },
      { mp: 172.0, lat: -2550, kind: 'point', w: 13, d: 12, h: 195, since: 1988 },
      { mp: 171.3, lat: -2350, kind: 'point', w: 12, d: 11, h: 175, since: 1992 },
      { mp: 170.6, lat: -2050, kind: 'point', w: 14, d: 12, h: 205, since: 1985 },
      { mp: 169.8, lat: -1720, kind: 'point', w: 13, d: 12, h: 185, since: 1998 },
      { mp: 168.7, lat: -1380, kind: 'point', w: 15, d: 13, h: 215, since: 1985 },
      { mp: 167.5, lat: -980, kind: 'point', w: 16, d: 14, h: 230, since: 1990 },
      { mp: 166.7, lat: -820, kind: 'point', w: 15, d: 13, h: 210, since: 2000 },
      { mp: 165.9, lat: -580, kind: 'point', w: 14, d: 12, h: 190, since: 1988 },
      { mp: 175.8, lat: -3900, kind: 'radio', h: 180, since: 1955 },
      { mp: 172.4, lat: -2650, kind: 'radio', h: 200, since: 1950 },
      { mp: 168.9, lat: -1450, kind: 'radio', h: 190, since: 1950 },
      { mp: 166.9, lat: -880, kind: 'radio', h: 220, since: 1950 }
    ],

    /* ---- Peace Arch / BC-99: Boundary Bay → Strait peeks toward Victoria /
     * San Juans. Canadian naval traffic denser than peacetime (user ask). */
    peacearch_vgh: [
      { at: 0.38, lat: 2200, kind: 'destroyer', len: 130, beam: 16, h: 22,
        since: 1965 },
      { at: 0.42, lat: 2500, kind: 'frigate', len: 120, beam: 14, h: 20,
        since: 1985 },
      { at: 0.45, lat: 2800, kind: 'submarine', len: 90, beam: 10, h: 12,
        since: 1960 },
      { at: 0.48, lat: 2400, kind: 'destroyer', len: 128, beam: 15, h: 21,
        since: 1970 },
      { at: 0.50, lat: 3000, kind: 'submarine', len: 85, beam: 9, h: 11,
        since: 1958 },
      { at: 0.52, lat: 2600, kind: 'frigate', len: 118, beam: 14, h: 19,
        since: 1990 },
      { at: 0.55, lat: 2200, kind: 'destroyer', len: 125, beam: 15, h: 21,
        since: 1975 },
      { at: 0.58, lat: 2700, kind: 'submarine', len: 92, beam: 10, h: 12,
        since: 2000 },
      { at: 0.62, lat: 2000, kind: 'frigate', len: 115, beam: 14, h: 19,
        since: 1988 },
      { at: 0.40, lat: 3200, kind: 'island', w: 180, d: 120, h: 42, since: 1900 },
      { at: 0.47, lat: 3500, kind: 'island', w: 140, d: 90, h: 36, since: 1900 }
    ],

    /* Point Roberts exclave — Strait of Georgia / Victoria approaches west */
    point_roberts_vgh: [
      { at: 0.08, lat: -1800, kind: 'destroyer', len: 130, beam: 16, h: 22,
        since: 1965 },
      { at: 0.12, lat: -2200, kind: 'frigate', len: 120, beam: 14, h: 20,
        since: 1985 },
      { at: 0.15, lat: -2500, kind: 'submarine', len: 90, beam: 10, h: 12,
        since: 1962 },
      { at: 0.18, lat: -2000, kind: 'destroyer', len: 125, beam: 15, h: 21,
        since: 1970 },
      { at: 0.22, lat: -2400, kind: 'submarine', len: 88, beam: 10, h: 11,
        since: 1958 },
      { at: 0.25, lat: -2100, kind: 'frigate', len: 118, beam: 14, h: 19,
        since: 1992 },
      { at: 0.30, lat: -2600, kind: 'destroyer', len: 128, beam: 15, h: 21,
        since: 1975 },
      { at: 0.10, lat: -3000, kind: 'island', w: 160, d: 100, h: 38, since: 1900 },
      { at: 0.20, lat: -3200, kind: 'island', w: 200, d: 130, h: 45, since: 1900 }
    ],

    /* I-5 north Blaine — Boundary Bay / Strait peeks west */
    i5_north_peacearch: [
      { mp: 274.0, lat: -2000, kind: 'destroyer', len: 130, beam: 16, h: 22,
        since: 1965 },
      { mp: 272.0, lat: -2400, kind: 'frigate', len: 120, beam: 14, h: 20,
        since: 1985 },
      { mp: 270.0, lat: -2200, kind: 'submarine', len: 90, beam: 10, h: 12,
        since: 1960 },
      { mp: 268.0, lat: -2600, kind: 'destroyer', len: 125, beam: 15, h: 21,
        since: 1970 },
      { mp: 266.0, lat: -2300, kind: 'submarine', len: 85, beam: 9, h: 11,
        since: 2000 },
      { mp: 264.0, lat: -2500, kind: 'frigate', len: 118, beam: 14, h: 19,
        since: 1990 }
    ]
  };

  /* ---- WHERE THE LANDMARKS STAND -----------------------------------------
   *
   * `off` is metres along the route from the core centre, `lat` is metres to
   * the side. `since` is when the thing appeared, and it is the whole reason
   * a 1955 Seattle and a 2025 Seattle are different places to drive through.
   *
   * Dates are matters of public record about the landscape. Nothing here is
   * named, lettered or liveried.
   *
   * Prefer TRACK_SKYLINE for freeway silhouette deployment (station offsets).
   * LANDMARKS remains for city-core relative peeks when the core is in view.
   */
  var LANDMARKS = {
    /* ===================== UNITED STATES ===================== */
    seattle: [
      /* ---- LONG-RANGE SILHOUETTE (readable from the ambulance far north) --
       * Archetypes only. Offsets place mass west (Queen Anne / Belltown /
       * SODO) and east (First Hill / Capitol) of the I-5 trench. */
      { kind: 'gothic', off: 420, lat: 300, h: 148, w: 15, since: 1914,
        text: 'white terracotta, stepped shaft, steep pyramidal cap' },
      /* Space Needle — public landscape form, no lettering */
      { kind: 'observation', off: -900, lat: -780, h: 184, since: 1962,
        text: 'three splayed legs, saucer deck, mast — Needle massing' },
      /* Pacific Science Center class near the Needle */
      { kind: 'arch', off: -820, lat: -720, h: 28, w: 22, since: 1962,
        text: 'Science Center class courtyard arches near the Needle' },
      { kind: 'arch', off: -780, lat: -760, h: 24, w: 18, since: 1962 },
      { kind: 'sphere', off: -860, lat: -700, r: 12, standoff: 4, since: 1962,
        text: 'Science Center class sphere / pavilion volume' },
      /* Downtown tower peeks — era succession of the skyline wall */
      { kind: 'point', off: -180, lat: -320, w: 18, d: 16, h: 175, since: 1969,
        text: 'black slab tower class — late-60s downtown' },
      { kind: 'point', off: -80, lat: -280, w: 22, d: 20, h: 288, since: 1985,
        text: 'tallest dark tower class — mid-80s downtown spike' },
      { kind: 'point', off: 40, lat: -240, w: 16, d: 14, h: 220, since: 1988,
        text: 'glass office spike class' },
      { kind: 'point', off: 160, lat: -200, w: 14, d: 14, h: 200, since: 1990 },
      { kind: 'point', off: -240, lat: -360, w: 20, d: 18, h: 235, since: 2000 },
      { kind: 'point', off: 100, lat: -160, w: 18, d: 16, h: 270, since: 2017,
        text: 'late glass needle class' },
      { kind: 'point', off: -40, lat: -400, w: 14, d: 12, h: 190, since: 2006 },
      { kind: 'point', off: 280, lat: 80, w: 12, d: 12, h: 160, since: 1976,
        text: 'First Hill mid-rise tower band' },
      /* Port / stadium / SODO — south of the core, visible on approach */
      { kind: 'crane', off: 1500, lat: 1250, h: 62, reach: 48, facing: -1,
        since: 1965, text: 'white gantries over the container terminal' },
      { kind: 'crane', off: 1620, lat: 1310, h: 62, reach: 48, facing: -1,
        since: 1972 },
      { kind: 'crane', off: 1740, lat: 1180, h: 58, reach: 44, facing: -1,
        since: 1988 },
      { kind: 'crane', off: 1880, lat: 1280, h: 60, reach: 46, facing: -1,
        since: 1995 },
      { kind: 'dome', off: 1150, lat: 520, r: 100, h: 44, since: 1976,
        until: 2000, text: 'a low white concrete dome; gone by 2000' },
      { kind: 'hall', off: 1280, lat: 480, len: 160, depth: 120, h: 28,
        since: 1999, text: 'open-air stadium bowl class — south of downtown' },
      { kind: 'hall', off: 1380, lat: 560, len: 140, depth: 100, h: 32,
        since: 2002, text: 'retractable-roof stadium class mass' },
      { kind: 'lights', off: 1300, lat: 500, h: 42, n: 6, since: 1999 },
      /* Near-field fabric (not drawn at pure long-range landmarks-only) */
      { kind: 'carpark', off: -120, lat: 150, w: 46, d: 62, levels: 6,
        since: 1968, nearOnly: 1 },
      { kind: 'hospital', off: -80, lat: 220, w: 55, d: 40, h: 48, levels: 5,
        since: 1931, text: 'First Hill hospital massing above the freeway' },
      { kind: 'radio', off: 600, lat: -400, h: 220, since: 1950,
        text: 'Queen Anne / Capitol Hill mast cluster from I-5' },
      { kind: 'radio', off: -500, lat: -900, h: 180, since: 1955,
        text: 'west-side mast — long-range skyline tell' },
      { kind: 'watertower', off: 800, lat: 400, h: 36, r: 6, since: 1950 },
      { kind: 'watertower', off: -600, lat: 200, h: 32, r: 5.5, since: 1955 }
    ],
    everett: [
      { kind: 'hall', off: 2600, lat: -900, len: 900, depth: 300, h: 34,
        since: 1968, text: 'immense low assembly building west of I-5' },
      { kind: 'watertower', off: -300, lat: 260, h: 34, r: 6, since: 1950 },
      { kind: 'crane', off: 800, lat: 1100, h: 52, reach: 40, facing: 1,
        since: 1975, text: 'waterfront gantries from the freeway' },
      /* Naval Station Everett waterfront — picturesque, not industrial grit */
      { kind: 'carrier', off: 400, lat: -1400, len: 280, beam: 38, h: 42,
        since: 1946, until: 1972, mothball: 1,
        text: 'mothballed carrier reserve fleet era — post-WW2 grey silhouette' },
      { kind: 'carrier', off: 200, lat: -1550, len: 260, beam: 36, h: 40,
        since: 1948, until: 1968, mothball: 1,
        text: 'second mothballed carrier on the pier line' },
      { kind: 'carrier', off: 500, lat: -1500, len: 320, beam: 42, h: 48,
        since: 1994, mothball: 0,
        text: 'active carrier homeport silhouette (NS Everett class)' },
      { kind: 'submarine', off: 100, lat: -1200, len: 90, beam: 10, h: 12,
        since: 1952, text: 'surfaced sub at the naval pier' },
      { kind: 'submarine', off: -80, lat: -1350, len: 85, beam: 9, h: 11,
        since: 1955, text: 'second sub — always something on the water' },
      { kind: 'submarine', off: 280, lat: -1600, len: 95, beam: 11, h: 13,
        since: 1960, text: 'offshore surfaced sub silhouette' },
      { kind: 'pier', off: 350, lat: -1100, len: 200, depth: 18, h: 4,
        since: 1942, text: 'naval pier / mole' },
      { kind: 'marina', off: 600, lat: -900, n: 16, h: 14, since: 1965,
        text: 'Everett marina masts against the sound' },
      { kind: 'radio', off: -500, lat: 400, h: 140, since: 1960 }
    ],
    lynnwood: [
      { kind: 'radio', off: 200, lat: -280, h: 110, since: 1985 },
      { kind: 'hall', off: -80, lat: 220, len: 180, depth: 120, h: 14,
        since: 1979, text: 'Alderwood-class mall mass from I-5' },
      { kind: 'carpark', off: -100, lat: 200, w: 50, d: 55, levels: 4,
        since: 1995, text: 'mall-scale deck parking from I-5' },
      { kind: 'hall', off: 40, lat: 280, len: 90, depth: 50, h: 10,
        since: 1985, text: 'second mall / power-center hall' }
    ],
    northgate: [
      { kind: 'hall', off: -60, lat: -180, len: 220, depth: 140, h: 12,
        since: 1950, text: 'Northgate Mall — original open-air class long hall' },
      { kind: 'hall', off: 40, lat: -220, len: 160, depth: 100, h: 16,
        since: 1965, text: 'enclosed mall expansion mass' },
      { kind: 'carpark', off: -120, lat: -160, w: 70, d: 80, levels: 3,
        since: 1975, text: 'mall deck parking west of I-5' },
      { kind: 'carpark', off: 80, lat: 140, w: 55, d: 60, levels: 4,
        since: 1985, text: 'east-side mall parking structure' },
      { kind: 'hall', off: 100, lat: -200, len: 70, depth: 40, h: 9,
        since: 1990, text: 'power-center wing at Northgate' },
      { kind: 'radio', off: -200, lat: 100, h: 90, since: 1960 }
    ],
    mountvernon: [
      /* layout for road + helo: downtown/river WEST of I-5, medical EAST */
      { kind: 'watertower', off: 240, lat: 210, h: 30, r: 5.5, since: 1950 },
      { kind: 'elevator', off: -400, lat: -280, h: 32, n: 5, since: 1950,
        text: 'Skagit ag elevators — valley floor from the air' },
      { kind: 'elevator', off: -280, lat: -360, h: 26, n: 3, since: 1955 },
      { kind: 'hospital', off: 120, lat: 280, w: 52, d: 40, h: 30, levels: 3,
        since: 1958, text: 'Skagit Valley Hospital / Kincaid campus' },
      { kind: 'carpark', off: 160, lat: 320, w: 40, d: 50, levels: 3,
        since: 1980, text: 'hospital deck parking' },
      { kind: 'steeple', off: -220, lat: -180, h: 30, w: 6, since: 1920,
        text: 'downtown church — river side of the freeway' },
      { kind: 'clock', off: -140, lat: -120, h: 26, w: 7, since: 1930,
        text: 'courthouse / civic massing downtown' },
      { kind: 'hall', off: 320, lat: 180, len: 120, depth: 55, h: 14,
        since: 1970, text: 'Skagit Valley College class long hall' },
      { kind: 'radio', off: 80, lat: -200, h: 90, since: 1965 }
    ],
    /* NAS Whidbey / Oak Harbor — island navy town west of I-5 (city.lat).
     * Vaguely correct for helo out of Whidbey: hangars, waterfront, low core. */
    oakharbor: [
      { kind: 'hall', off: -200, lat: 100, len: 280, depth: 90, h: 18,
        since: 1942, text: 'NAS hangar row — long low bay buildings' },
      { kind: 'hall', off: 80, lat: 160, len: 200, depth: 70, h: 16,
        since: 1960, text: 'second hangar cluster / Ault Field class' },
      { kind: 'radio', off: -80, lat: -120, h: 70, since: 1955,
        text: 'base radar / comms mast' },
      { kind: 'marina', off: 280, lat: -200, n: 12, h: 12, since: 1965,
        text: 'Oak Harbor marina / waterfront' },
      { kind: 'watertower', off: 120, lat: 40, h: 28, r: 5, since: 1955 },
      { kind: 'steeple', off: 200, lat: -40, h: 22, w: 5, since: 1920,
        text: 'downtown Oak Harbor low core' },
      { kind: 'carpark', off: -40, lat: 220, w: 50, d: 60, levels: 2,
        since: 1980, text: 'exchange / commissary class pad' }
    ],
    burlington: [
      { kind: 'elevator', off: 180, lat: 220, h: 28, n: 4, since: 1950 },
      { kind: 'watertower', off: -200, lat: 160, h: 26, r: 5, since: 1955 },
      { kind: 'radio', off: 300, lat: -220, h: 90, since: 1970 },
      { kind: 'hall', off: 100, lat: 140, len: 80, depth: 45, h: 10,
        since: 1985, text: 'Exit 230 retail hall massing north of Skagit' }
    ],
    marysville: [
      { kind: 'watertower', off: 160, lat: 140, h: 26, r: 5, since: 1955 },
      { kind: 'steeple', off: -80, lat: 90, h: 24, w: 5.5, since: 1920 },
      { kind: 'hall', off: 200, lat: -160, len: 70, depth: 40, h: 9,
        since: 1975, text: 'THE PIE PLACE class freestanding diner hall' },
      { kind: 'hall', off: -120, lat: 200, len: 50, depth: 30, h: 7,
        since: 1985, text: 'I-5 exit fast-food pad row mass' },
      { kind: 'hall', off: 80, lat: 220, len: 45, depth: 28, h: 6.5,
        since: 1990, text: 'second drive-thru pad mass east outer' },
      /* WEST of I-5 / Exit 200 — casino tower + outdoor mega-box power center */
      { kind: 'hall', off: -200, lat: -320, len: 40, depth: 28, h: 48,
        since: 2004, text: 'casino resort hotel tower west Exit 200' },
      { kind: 'hall', off: -140, lat: -300, len: 70, depth: 40, h: 10,
        since: 2004, text: 'casino podium west of Exit 200' },
      { kind: 'hall', off: -80, lat: -280, len: 95, depth: 55, h: 12,
        since: 2008, text: 'outdoor mega-outfitter mass west of Exit 200' },
      { kind: 'hall', off: 40, lat: -240, len: 70, depth: 28, h: 7,
        since: 1995, text: 'power-center strip mall west outer' },
      { kind: 'hall', off: 120, lat: -260, len: 55, depth: 32, h: 8,
        since: 2005, text: 'second big-box pad west of Quil Ceda' },
      { kind: 'radio', off: -200, lat: -180, h: 80, since: 1970 }
    ],
    sedrowoolley: [
      { kind: 'watertower', off: -160, lat: 190, h: 28, r: 5, since: 1950 },
      { kind: 'elevator', off: 220, lat: -210, h: 26, n: 4, since: 1950 },
      { kind: 'hospital', off: 100, lat: 140, w: 42, d: 32, h: 22, levels: 2,
        since: 1965, text: 'United General campus from SR-20' },
      { kind: 'steeple', off: -80, lat: 100, h: 26, w: 5.5, since: 1910 },
      { kind: 'clock', off: 30, lat: -70, h: 22, w: 6.5, since: 1925 }
    ],
    bellingham: [
      { kind: 'gothic', off: 120, lat: 210, h: 52, w: 9, since: 1929,
        text: 'the one pre-war tower on a low brick downtown' },
      { kind: 'watertower', off: -420, lat: -260, h: 30, r: 5.5, since: 1950 },
      /* off west toward Ellis → Squalicum → St Joe campus (~MP -0.65) */
      { kind: 'hospital', off: -1100, lat: 180, w: 62, d: 44, h: 38, levels: 5,
        since: 1900, text: 'St Joseph on Squalicum Parkway after Ellis' },
      { kind: 'crane', off: 900, lat: 800, h: 48, reach: 36, facing: -1,
        since: 1970, text: 'Whatcom waterfront gantries from I-5' },
      { kind: 'marina', off: 700, lat: 650, n: 14, h: 18, since: 1960 },
      { kind: 'radio', off: 350, lat: -300, h: 160, since: 1955 },
      { kind: 'steeple', off: -60, lat: 90, h: 30, w: 6, since: 1910 },
      /* Bellis Fair — north Bellingham mall (opened 1988). Era succession:
       * 88–mid-90s compact mall + early south pads; late 90s restaurant row
       * densifies; 2000s+ bigger ring-road big-box; late 2010s some dining
       * pads go dark (Red Lobster-class closures). Archetype massing only. */
      { kind: 'hall', off: -600, lat: -900, len: 200, depth: 120, h: 11,
        since: 1988, until: 1999, text: 'Bellis Fair early enclosed mall volume' },
      { kind: 'hall', off: -600, lat: -900, len: 240, depth: 150, h: 13,
        since: 2000, text: 'Bellis Fair expanded enclosed mall volume' },
      { kind: 'carpark', off: -520, lat: -780, w: 80, d: 100, levels: 1,
        since: 1988, until: 1999, text: 'early surface + deck parking' },
      { kind: 'carpark', off: -520, lat: -780, w: 90, d: 110, levels: 2,
        since: 2000, text: 'mall deck parking expanded' },
      /* south-side McD-class pad (Douglas: varied by decade) */
      { kind: 'hall', off: -480, lat: -720, len: 28, depth: 22, h: 5,
        since: 1989, until: 2004, text: 'south-side early drive-thru pad' },
      { kind: 'hall', off: -480, lat: -720, len: 34, depth: 26, h: 6,
        since: 2005, text: 'south-side later drive-thru rebuild' },
      /* casual dining out-parcels */
      { kind: 'hall', off: -560, lat: -860, len: 36, depth: 28, h: 7,
        since: 1990, until: 2017, text: 'Red Lobster-class casual dining box' },
      { kind: 'hall', off: -640, lat: -940, len: 40, depth: 30, h: 8,
        since: 1996, text: 'Boston Pizza-class pitched restaurant box' },
      { kind: 'hall', off: -680, lat: -1000, len: 90, depth: 50, h: 8,
        since: 1995, until: 2010, text: '90s out-parcel restaurant row mass' },
      { kind: 'hall', off: -640, lat: -960, len: 70, depth: 40, h: 9,
        since: 2005, text: 'later big-box pad on the mall ring' }
    ],
    ferndale: [
      { kind: 'watertower', off: 160, lat: 140, h: 26, r: 5, since: 1955 },
      { kind: 'steeple', off: -100, lat: 80, h: 24, w: 5, since: 1920 },
      { kind: 'elevator', off: 220, lat: -160, h: 22, n: 3, since: 1950 }
    ],
    blaine: [
      { kind: 'arch', off: 80, lat: 40, h: 20, w: 14, since: 1921,
        text: 'Peace Arch class ceremonial arch at the border' },
      { kind: 'border', off: 40, lat: 120, w: 70, d: 45, since: 1960,
        text: 'border plaza canopy and booths' },
      { kind: 'marina', off: -300, lat: 200, n: 10, h: 14, since: 1965 },
      { kind: 'marina', off: 200, lat: 350, n: 12, h: 13, since: 1970,
        text: 'Semiahmoo / Drayton Harbor masts — water-town tell' },
      { kind: 'pier', off: 150, lat: 280, len: 90, depth: 12, h: 3, since: 1955,
        text: 'Blaine waterfront pier' },
      { kind: 'watertower', off: -180, lat: -120, h: 24, r: 4.5, since: 1950 }
    ],
    lynden: [
      { kind: 'mill', off: 200, lat: 180, h: 32, since: 1987,
        text: 'Dutch mill silhouette — dairy-town heritage form' },
      { kind: 'elevator', off: -240, lat: -160, h: 30, n: 5, since: 1940,
        text: 'creamery / co-op silos — the Lynden skyline' },
      { kind: 'elevator', off: -200, lat: -200, h: 26, n: 3, since: 1955 },
      { kind: 'steeple', off: 40, lat: 90, h: 28, w: 6, since: 1910 },
      { kind: 'clock', off: -40, lat: -60, h: 22, w: 6, since: 1930 },
      { kind: 'watertower', off: 280, lat: -140, h: 26, r: 5, since: 1955 }
    ],
    everson: [
      { kind: 'watertower', off: 120, lat: 100, h: 24, r: 4.5, since: 1950 },
      { kind: 'elevator', off: -160, lat: -120, h: 24, n: 3, since: 1950 },
      { kind: 'steeple', off: 40, lat: 70, h: 22, w: 5, since: 1915 }
    ],
    nooksack: [
      { kind: 'watertower', off: 100, lat: 90, h: 22, r: 4, since: 1955 },
      { kind: 'steeple', off: -60, lat: 50, h: 20, w: 4.5, since: 1920 }
    ],
    sumas: [
      { kind: 'border', off: 60, lat: 100, w: 55, d: 38, since: 1960,
        text: '24h Sumas–Huntingdon plaza canopy' },
      { kind: 'watertower', off: -140, lat: 80, h: 24, r: 4.5, since: 1950 },
      { kind: 'elevator', off: 180, lat: -140, h: 22, n: 3, since: 1950 },
      { kind: 'steeple', off: -40, lat: 60, h: 20, w: 5, since: 1910 }
    ],
    deming: [
      { kind: 'watertower', off: 80, lat: 70, h: 20, r: 4, since: 1955 },
      { kind: 'elevator', off: -100, lat: -80, h: 20, n: 2, since: 1950 }
    ],
    acme: [
      { kind: 'watertower', off: 60, lat: 50, h: 18, r: 3.5, since: 1955 }
    ],
    custer: [
      { kind: 'watertower', off: 50, lat: 40, h: 16, r: 3.5, since: 1960 }
    ],
    kendall: [
      { kind: 'steeple', off: 40, lat: 50, h: 18, w: 4.5, since: 1910 },
      { kind: 'watertower', off: -80, lat: 40, h: 16, r: 3.5, since: 1960 }
    ],
    pointroberts: [
      { kind: 'marina', off: 200, lat: 160, n: 8, h: 12, since: 1970 },
      { kind: 'watertower', off: -100, lat: 60, h: 18, r: 4, since: 1965 },
      { kind: 'radio', off: 80, lat: -100, h: 70, since: 1980 }
    ],

    /* ===================== CANADA ===================== */
    vancouver: [
      { kind: 'sphere', off: -1400, lat: 700, r: 26, standoff: 7, since: 1986,
        text: 'a geodesic sphere on the waterfront' },
      { kind: 'dome', off: -1250, lat: 560, r: 92, h: 40, since: 1983,
        text: 'a low white air-supported dome beside the water' },
      /* Port of Vancouver — freighters + gantries are the port-city tell */
      { kind: 'crane', off: -1800, lat: -900, h: 58, reach: 44, facing: 1,
        since: 1970 },
      { kind: 'crane', off: -1950, lat: -820, h: 54, reach: 40, facing: 1,
        since: 1985 },
      { kind: 'crane', off: -1600, lat: -1100, h: 62, reach: 48, facing: 1,
        since: 1990, text: 'inner-harbour gantry row' },
      { kind: 'freighter', off: -1700, lat: -1400, len: 200, beam: 30, h: 34,
        since: 1965, text: 'harbour freighter silhouette' },
      { kind: 'freighter', off: -1900, lat: -1600, len: 180, beam: 28, h: 32,
        since: 1975, text: 'second freighter at the berth line' },
      { kind: 'pier', off: -1500, lat: -1000, len: 180, depth: 18, h: 4,
        since: 1955, text: 'harbour pier / mole' },
      { kind: 'marina', off: -800, lat: 400, n: 18, h: 16, since: 1970,
        text: 'False Creek / yacht mast thicket' },
      { kind: 'point', off: 260, lat: -240, w: 12, d: 11, h: 168, since: 1998 },
      { kind: 'point', off: 380, lat: 210, w: 11, d: 10, h: 142, since: 2004 },
      { kind: 'point', off: -180, lat: 330, w: 12, d: 11, h: 190, since: 2009 },
      { kind: 'hospital', off: 120, lat: 80, w: 60, d: 45, h: 55, levels: 6,
        since: 1906, text: 'VGH campus massing off Oak / 12th' }, /* 1906 OK */
      { kind: 'radio', off: -600, lat: 400, h: 180, since: 1960 }
    ],
    richmond: [
      { kind: 'point', off: 200, lat: -260, w: 11, d: 10, h: 96, since: 2008 },
      { kind: 'point', off: -240, lat: 230, w: 11, d: 10, h: 84, since: 2012 },
      { kind: 'point', off: 80, lat: 180, w: 10, d: 10, h: 72, since: 2015 },
      { kind: 'crane', off: -400, lat: 600, h: 48, reach: 36, facing: 1,
        since: 1980, text: 'Fraser North Arm port peeks' },
      { kind: 'freighter', off: -500, lat: 800, len: 170, beam: 26, h: 30,
        since: 1970 },
      { kind: 'radio', off: -300, lat: -200, h: 100, since: 1990 }
    ],
    burnaby: [
      { kind: 'point', off: 150, lat: -280, w: 11, d: 10, h: 128, since: 2006 },
      { kind: 'point', off: -200, lat: 250, w: 11, d: 10, h: 112, since: 2011 },
      { kind: 'radio', off: 400, lat: -350, h: 200, since: 1970,
        text: 'Burnaby Mountain mast from the freeway' },
      { kind: 'point', off: 60, lat: 160, w: 10, d: 10, h: 90, since: 2014 }
    ],
    surrey: [
      { kind: 'point', off: 120, lat: -240, w: 11, d: 10, h: 118, since: 2012 },
      { kind: 'point', off: -160, lat: 220, w: 11, d: 10, h: 98, since: 2016 },
      { kind: 'point', off: 40, lat: 140, w: 10, d: 10, h: 88, since: 2018 },
      { kind: 'hospital', off: -80, lat: 100, w: 48, d: 36, h: 36, levels: 4,
        since: 1983, text: 'Surrey Memorial class campus from the arterial' },
      { kind: 'radio', off: 280, lat: -200, h: 120, since: 1995 }
    ],
    surrey_s: [
      { kind: 'point', off: 100, lat: -180, w: 10, d: 10, h: 55, since: 2005 },
      { kind: 'watertower', off: -200, lat: 120, h: 26, r: 5, since: 1975 }
    ],
    abbotsford: [
      { kind: 'watertower', off: 200, lat: 200, h: 28, r: 5, since: 1955 },
      { kind: 'hospital', off: 100, lat: 140, w: 50, d: 38, h: 30, levels: 3,
        since: 2008, text: 'Abbotsford Regional from Marshall Road' },
      { kind: 'elevator', off: -280, lat: -200, h: 26, n: 4, since: 1950 },
      { kind: 'radio', off: 320, lat: -180, h: 100, since: 1980 },
      { kind: 'steeple', off: -60, lat: 80, h: 24, w: 5.5, since: 1920 }
    ],
    langley: [
      { kind: 'watertower', off: 160, lat: 140, h: 26, r: 5, since: 1960 },
      { kind: 'elevator', off: -200, lat: -160, h: 24, n: 3, since: 1955 },
      { kind: 'steeple', off: 40, lat: 70, h: 22, w: 5, since: 1915 },
      { kind: 'clock', off: -40, lat: -50, h: 20, w: 6, since: 1935 }
    ],
    whiterock: [
      { kind: 'marina', off: 300, lat: 250, n: 16, h: 16, since: 1960,
        text: 'White Rock pier / mast thicket from Marine Drive' },
      { kind: 'steeple', off: -80, lat: 60, h: 22, w: 5, since: 1920 },
      { kind: 'watertower', off: 120, lat: -100, h: 22, r: 4.5, since: 1955 },
      { kind: 'clock', off: 20, lat: 40, h: 18, w: 5.5, since: 1950 }
    ],
    tsawwassen: [
      { kind: 'ferry', off: 400, lat: 300, w: 80, d: 40, h: 14, since: 1960,
        text: 'BC Ferries terminal longhouse + ramp fingers from Hwy 17' },
      { kind: 'radio', off: -150, lat: 100, h: 80, since: 1980 },
      { kind: 'watertower', off: 100, lat: -80, h: 20, r: 4, since: 1970 }
    ],
    aldergrove: [
      { kind: 'border', off: 50, lat: 90, w: 50, d: 35, since: 1975,
        text: 'Aldergrove / Lynden-Aldergrove plaza form' },
      { kind: 'watertower', off: -120, lat: 60, h: 20, r: 4, since: 1965 },
      { kind: 'elevator', off: 160, lat: -100, h: 20, n: 2, since: 1955 }
    ],
    bellingham_n: [
      { kind: 'radio', off: 200, lat: -150, h: 90, since: 1985 },
      { kind: 'watertower', off: -100, lat: 80, h: 24, r: 4.5, since: 1970 }
    ]
  };

  /* =========================================================================
   * THE ROADSIDE — the semi-urban stretches, which are most of the driving
   * =========================================================================
   *
   * Douglas: "even the more tame stretches of road that are semi-urban also
   * need an upscale, consider avon avenue (sr20) through burlington, the tame
   * stretch between sedro-wooley westbound on sr 20 going past united general
   * has 'the mcdonalds and that guy's little independent gourmet burger
   * joint' ... the 'gull' gas station, 'foxy lady's espresso' not literal
   * commercialness but you know, N&N's potato shed ... and do that for all
   * similar things in both Whatcom and Skagit on the SR's like around Lynden
   * and stuff, and Nooksack, you get the idea."
   *
   * That is the most useful note in this whole session, because it names the
   * part of the drive that is neither mountain nor city and is therefore the
   * part nothing has ever dressed. Between the forest and the downtown there
   * are forty miles of two-lane road with a particular and very consistent
   * kind of stuff beside it, and none of it existed.
   *
   * "NOT LITERAL COMMERCIALNESS BUT YOU KNOW" is exactly the standing rule,
   * and he states it better than the rule does. The BUILDING FORMS are real,
   * public and generic; the names are not used, no logo is drawn, no colour
   * scheme is anybody's. What makes a drive-through espresso hut recognisable
   * is that it is a three-by-five-metre shed with a window on each side and a
   * gravel loop around it -- not whose it is.
   *
   * The forms, each one a description turned into geometry:
   *
   *   ESPRESSO HUT   the definitive Pacific Northwest roadside object. A tiny
   *                  freestanding shed with a service window on BOTH sides so
   *                  cars can come at it either way, a wide flat canopy, a
   *                  menu board, and a gravel apron much larger than the
   *                  building. Nothing else on this coast looks like it.
   *   FUEL           a pump island under a flat lit canopy with a small shop
   *                  set back behind it and an ice cabinet by the door. The
   *                  canopy is the whole silhouette.
   *   FASTFOOD_PAD   a low box with a drive-through lane wrapping one end,
   *                  an order board out on the lane, and a big parking apron.
   *   BURGER_JOINT   the independent one: smaller, gabled, a walk-up window
   *                  under an awning, and picnic tables on a slab out front.
   *   PRODUCE_SHED   the Skagit signature -- a long low corrugated shed with
   *                  a raised loading dock, three or four truck bays, and a
   *                  conveyor gantry out of one end.
   *   FARM_STAND     open-fronted, a shallow roof on posts, bins of produce.
   *   FEED_STORE     a metal building with a fenced yard of stacked pallets.
   *   AUTO_SHOP      two roller doors and a small office, cars on the apron.
   *   MINI_STORAGE   parallel rows of roll-up doors under a shallow roof.
   *   MOTEL_STRIP    an L of ground-floor rooms round a parking court.
   *   CREAMERY       Lynden: a tall blank processing block with silos and a
   *                  tanker bay -- the thing a dairy town is actually built
   *                  around.
   */
  var RS = {};

  /* Every one of these is drawn from the centre of its plot, with `lat` the
   * side of the road it stands on. `w` runs across the road, `d` along it. */

  RS.espresso = function (B, x, z, r) {
    /* the hut: genuinely tiny, and that is the point */
    B.wall.box(x, 0, z, x, 2.9, z, 3.0, 4.6);
    B.roof.box(x, 2.9, z, x, 3.25, z, 3.4, 5.0);
    /* the canopy, wide on both sides, on four slim posts */
    B.roof.box(x, 3.5, z, x, 3.8, z, 11.0, 7.2);
    for (var s = -1; s <= 1; s += 2) {
      for (var e = -1; e <= 1; e += 2) {
        B.trim.box(x + s * 5.0, 0, z + e * 3.2, x + s * 5.0, 3.5, z + e * 3.2,
                   0.18, 0.18);
      }
      /* a service window on EACH side -- the defining feature */
      B.glass.box(x + s * 1.55, 1.1, z, x + s * 1.55, 2.1, z, 0.1, 1.5);
      /* and the menu board out on the approach */
      B.trim.box(x + s * 6.4, 0, z - 4.0, x + s * 6.4, 1.9, z - 4.0, 0.2, 0.2);
      B.wall.box(x + s * 6.4, 1.9, z - 4.0, x + s * 6.4, 3.0, z - 4.0, 0.15, 1.4);
    }
    /* the gravel loop, much bigger than the building */
    B.asphalt.box(x, -0.04, z, x, 0.02, z, 22, 17);
  };

  RS.fuel = function (B, x, z, r, era) {
    /* THE CANOPY IS THE BUILDING. Everything else is behind it. */
    B.roof.box(x, 5.0, z, x, 5.7, z, 18, 11);
    B.trim.box(x, 4.6, z, x, 5.0, z, 18.4, 11.4);
    for (var i = -1; i <= 1; i += 2) {
      B.trim.box(x + i * 6.5, 0, z, x + i * 6.5, 5.0, z, 0.55, 0.55);
      /* the pump islands under it */
      B.trim.box(x + i * 3.2, 0, z, x + i * 3.2, 0.28, z, 1.5, 7.0);
      B.wall.box(x + i * 3.2, 0.28, z - 1.6, x + i * 3.2, 1.9, z - 1.6, 0.9, 1.1);
      B.wall.box(x + i * 3.2, 0.28, z + 1.6, x + i * 3.2, 1.9, z + 1.6, 0.9, 1.1);
    }
    /* the shop, set back */
    B.wall.box(x, 0, z + 13, x, 4.0, z + 13, 13, 8.5);
    B.roof.box(x, 4.0, z + 13, x, 4.4, z + 13, 13.6, 9.1);
    B.glass.box(x, 0.9, z + 8.8, x, 3.2, z + 8.8, 11, 0.2);
    /* the ice cabinet by the door, which every one of them has */
    B.trim.box(x + 4.6, 0, z + 8.6, x + 4.6, 1.5, z + 8.6, 1.3, 0.9);
    B.asphalt.box(x, -0.04, z + 3, x, 0.02, z + 3, 34, 34);
  };

  RS.fastfood = function (B, x, z, r, era) {
    B.wall.box(x, 0, z, x, 4.3, z, 20, 14);
    B.roof.box(x, 4.3, z, x, 5.1, z, 21, 15);
    /* the mansard band that every one of these has worn since the 1970s */
    if (era >= 1970) B.trim.box(x, 3.5, z, x, 4.6, z, 20.6, 14.6);
    B.glass.box(x, 1.0, z - 7.2, x, 3.4, z - 7.2, 17, 0.2);
    /* THE DRIVE-THROUGH LANE, wrapping one end -- the thing that makes it
     * read as this and not as a shop */
    B.asphalt.box(x + 13.5, -0.03, z, x + 13.5, 0.03, z, 4.2, 26);
    B.asphalt.box(x, -0.03, z + 10, x, 0.03, z + 10, 27, 4.2);
    /* the order board and the canopy over the window */
    B.trim.box(x + 13.5, 0, z + 7, x + 13.5, 1.6, z + 7, 0.2, 0.2);
    B.wall.box(x + 13.5, 1.6, z + 7, x + 13.5, 3.1, z + 7, 0.18, 1.8);
    B.roof.box(x + 10.6, 3.0, z - 2, x + 10.6, 3.3, z - 2, 3.0, 3.4);
    B.asphalt.box(x - 6, -0.04, z - 14, x - 6, 0.02, z - 14, 30, 18);
  };

  RS.burger = function (B, x, z, r) {
    /* the independent one: smaller, gabled, and it has picnic tables */
    B.wall.box(x, 0, z, x, 3.2, z, 11, 8);
    /* a real gable, two slopes */
    for (var i = 0; i < 3; i++) {
      var f = i / 3;
      B.roof.box(x, 3.2 + f * 1.6, z, x, 3.2 + (f + 0.34) * 1.6, z,
                 11.4 * (1 - f * 0.55), 8.4);
    }
    /* the walk-up window under an awning */
    B.glass.box(x, 1.2, z - 4.1, x, 2.2, z - 4.1, 2.6, 0.15);
    B.roof.box(x, 2.6, z - 5.3, x, 2.8, z - 5.3, 5.0, 2.6);
    /* picnic tables on a slab */
    B.asphalt.box(x - 8, -0.03, z - 3, x - 8, 0.03, z - 3, 7, 9);
    for (var t2 = -1; t2 <= 1; t2 += 2) {
      B.trim.box(x - 8, 0.7, z - 3 + t2 * 2.4, x - 8, 0.78, z - 3 + t2 * 2.4,
                 1.6, 0.8);
    }
    B.asphalt.box(x + 2, -0.04, z - 12, x + 2, 0.02, z - 12, 22, 12);
  };

  /* THE POTATO SHED. Skagit County grows seed potatoes and this is what the
   * valley is built out of: a long corrugated shed sitting low and blank, a
   * raised dock down one side at truck-bed height, and a conveyor gantry
   * sticking out of one end. */
  RS.produce_shed = function (B, x, z, r) {
    var len = 44 + r * 26;
    B.metal.box(x, 0, z, x, 7.4, z, 18, len);
    /* the shallow gable */
    for (var i = 0; i < 3; i++) {
      var f = i / 3;
      B.metal.box(x, 7.4 + f * 2.2, z, x, 7.4 + (f + 0.34) * 2.2, z,
                  18 * (1 - f * 0.42), len);
    }
    /* the loading dock, at truck-bed height, with its bays */
    B.trim.box(x - 10.4, 0, z, x - 10.4, 1.25, z, 3.6, len * 0.8);
    for (var b = -2; b <= 2; b++) {
      B.wall.box(x - 9.0, 1.25, z + b * (len * 0.14),
                 x - 9.0, 5.0, z + b * (len * 0.14), 0.3, 3.4);
    }
    /* the conveyor gantry out of the end, raised on legs */
    B.metal.box(x, 8.0, z + len * 0.5, x, 9.4, z + len * 0.5 + 16, 1.6, 1.6);
    B.trim.box(x, 0, z + len * 0.5 + 15, x, 9.4, z + len * 0.5 + 15, 0.4, 0.4);
    B.asphalt.box(x - 16, -0.04, z, x - 16, 0.02, z, 22, len);
  };

  RS.farm_stand = function (B, x, z, r) {
    /* open-fronted: a roof on posts, bins under it */
    B.roof.box(x, 3.0, z, x, 3.3, z, 9.0, 6.5);
    for (var s = -1; s <= 1; s += 2) {
      for (var e = -1; e <= 1; e += 2) {
        B.trim.box(x + s * 4.2, 0, z + e * 2.9, x + s * 4.2, 3.0, z + e * 2.9,
                   0.16, 0.16);
      }
    }
    B.wall.box(x, 0, z + 3.0, x, 2.6, z + 3.0, 9.0, 0.4);      // the back wall
    for (var b2 = -1; b2 <= 1; b2++) {
      B.trim.box(x + b2 * 2.6, 0, z - 1.2, x + b2 * 2.6, 0.85, z - 1.2,
                 2.0, 1.2);
    }
    B.asphalt.box(x, -0.04, z - 7, x, 0.02, z - 7, 16, 9);
  };

  RS.feed_store = function (B, x, z, r) {
    B.metal.box(x, 0, z, x, 6.6, z, 16, 24);
    B.metal.box(x, 6.6, z, x, 7.6, z, 16.4, 24.4);
    B.wall.box(x, 0, z - 12.2, x, 4.6, z - 12.2, 5.0, 0.3);     // roller door
    /* the yard: stacked pallets behind a fence */
    for (var p = -1; p <= 1; p++) {
      B.trim.box(x + 12, 0, z + p * 6, x + 12, 1.8, z + p * 6, 4.0, 4.0);
    }
    B.asphalt.box(x, -0.04, z - 16, x, 0.02, z - 16, 26, 12);
  };

  RS.auto_shop = function (B, x, z, r) {
    B.wall.box(x, 0, z, x, 5.0, z, 14, 11);
    B.roof.box(x, 5.0, z, x, 5.4, z, 14.4, 11.4);
    for (var d2 = -1; d2 <= 1; d2 += 2) {
      B.trim.box(x + d2 * 3.4, 0, z - 5.6, x + d2 * 3.4, 4.0, z - 5.6,
                 4.2, 0.25);
    }
    B.glass.box(x - 6.0, 1.0, z - 5.6, x - 6.0, 2.6, z - 5.6, 1.8, 0.2);
    B.asphalt.box(x, -0.04, z - 11, x, 0.02, z - 11, 20, 11);
  };

  RS.mini_storage = function (B, x, z, r) {
    for (var row = -1; row <= 1; row += 2) {
      B.metal.box(x + row * 9, 0, z, x + row * 9, 3.0, z, 7.0, 34);
      B.metal.box(x + row * 9, 3.0, z, x + row * 9, 3.5, z, 7.6, 34.4);
      for (var u = -4; u <= 4; u++) {
        B.trim.box(x + row * 9 - row * 3.6, 0.1, z + u * 3.6,
                   x + row * 9 - row * 3.6, 2.5, z + u * 3.6, 0.15, 2.6);
      }
    }
    B.asphalt.box(x, -0.04, z, x, 0.02, z, 11, 36);
  };

  RS.motel_strip = function (B, x, z, r) {
    /* an L of ground-floor rooms round a parking court */
    B.wall.box(x, 0, z, x, 3.4, z, 9, 38);
    B.roof.box(x, 3.4, z, x, 3.8, z, 9.6, 38.6);
    B.wall.box(x + 12, 0, z - 17, x + 12, 3.4, z - 17, 24, 9);
    B.roof.box(x + 12, 3.4, z - 17, x + 12, 3.8, z - 17, 24.6, 9.6);
    for (var d3 = -5; d3 <= 5; d3++) {
      B.trim.box(x - 4.6, 0.05, z + d3 * 3.4, x - 4.6, 2.2, z + d3 * 3.4,
                 0.12, 1.0);
    }
    B.asphalt.box(x - 12, -0.04, z - 4, x - 12, 0.02, z - 4, 18, 40);
  };

  /* LYNDEN IS BUILT AROUND A CREAMERY. A tall blank processing block, a rank
   * of sealed silos beside it, and a tanker bay -- and the silos are the tall
   * pale things visible from every road into the town. */
  RS.creamery = function (B, x, z, r) {
    B.wall.box(x, 0, z, x, 16, z, 22, 30);
    B.metal.box(x, 16, z, x, 17.5, z, 22.6, 30.6);
    for (var s2 = -2; s2 <= 2; s2++) {
      B.metal.box(x + 16, 0, z + s2 * 6.2, x + 16, 22, z + s2 * 6.2, 5.4, 5.4);
      B.metal.box(x + 16, 22, z + s2 * 6.2, x + 16, 24, z + s2 * 6.2, 3.0, 3.0);
    }
    /* the tanker bay */
    B.roof.box(x - 15, 5.2, z, x - 15, 5.6, z, 9, 16);
    for (var q = -1; q <= 1; q += 2) {
      B.trim.box(x - 15, 0, z + q * 7, x - 15, 5.2, z + q * 7, 0.4, 0.4);
    }
    B.asphalt.box(x - 15, -0.04, z, x - 15, 0.02, z, 16, 26);
  };

  /* THE BIG-BOX / POWER-CENTER PAD.
   *
   * Freeway-front warehouse retail: lower than it is wide, deep apron, tall
   * pole. Used in strip mixes (Barkley, Quil Ceda). Archetype only. */
  RS.bigbox = function (B, x, z, r, era) {
    if ((era || 2020) < 1988) return;
    var w = 48, d = 30, h = 9.0;
    B.wall.box(x, 0, z, x, h, z, w, d);
    B.roof.box(x, h, z, x, h + 0.55, z, w + 1.0, d + 1.0);
    B.glass.box(x, 1.0, z - d * 0.5, x, 5.5, z - d * 0.5, w * 0.55, 0.3);
    B.roof.box(x, 5.8, z - d * 0.5 - 2.0, x, 6.15, z - d * 0.5 - 2.0, w * 0.7, 4.5);
    B.asphalt.box(x, -0.04, z - d * 0.5 - 28, x, 0.02, z - d * 0.5 - 28, 70, 48);
    B.trim.box(x - w * 0.42, 0, z - d * 0.5 - 36,
               x - w * 0.42, 11, z - d * 0.5 - 36, 0.4, 0.4);
    B.wall.box(x - w * 0.42, 11, z - d * 0.5 - 36,
               x - w * 0.42, 14.5, z - d * 0.5 - 36, 0.25, 4.5);
  };

  /* Multi-tenant strip: continuous parapet, bay glass, shared lot. */
  RS.strip_mall = function (B, x, z, r, era) {
    if ((era || 2020) < 1975) return;
    var w = 54, d = 16, h = 6.4;
    B.wall.box(x, 0, z, x, h, z, w, d);
    B.roof.box(x, h, z, x, h + 0.5, z, w + 0.9, d + 0.9);
    for (var b = -2; b <= 2; b++) {
      B.glass.box(x + b * 10, 0.9, z - d * 0.5,
                  x + b * 10, 4.2, z - d * 0.5, 8.2, 0.25);
    }
    B.roof.box(x, 4.5, z - d * 0.5 - 2.2, x, 4.85, z - d * 0.5 - 2.2, w * 0.95, 4.2);
    B.asphalt.box(x, -0.04, z - d * 0.5 - 18, x, 0.02, z - d * 0.5 - 18, 68, 30);
  };

  /* Small shop cluster — three narrow boxes on one pad. */
  RS.shop_cluster = function (B, x, z, r, era) {
    for (var i = -1; i <= 1; i++) {
      B.wall.box(x + i * 12, 0, z, x + i * 12, 5.2, z, 10, 12);
      B.roof.box(x + i * 12, 5.2, z, x + i * 12, 5.6, z, 10.6, 12.6);
      B.glass.box(x + i * 12, 0.8, z - 6, x + i * 12, 3.6, z - 6, 8, 0.2);
    }
    B.asphalt.box(x, -0.04, z - 16, x, 0.02, z - 16, 40, 18);
  };

  /* Outdoor mega-outfitter — Quil Ceda west / Exit 200 class (Cabela's form,
   * no trade dress). Sea of parking, flag cluster, deep porch. */
  RS.outdoor_box = function (B, x, z, r, era) {
    if ((era || 2020) < 2007) return;
    var w = 70, d = 40, h = 11;
    B.wall.box(x, 0, z, x, h, z, w, d);
    B.roof.box(x, h, z, x, h + 0.6, z, w + 1.2, d + 1.2);
    B.glass.box(x, 1.0, z - d * 0.5, x, 5.8, z - d * 0.5, 26, 0.3);
    B.roof.box(x, 6.5, z - d * 0.5 - 5, x, 6.9, z - d * 0.5 - 5, 30, 12);
    for (var p = -1; p <= 1; p += 2) {
      B.trim.box(x + p * 12, 0, z - d * 0.5 - 6,
                 x + p * 12, 6.5, z - d * 0.5 - 6, 0.5, 0.5);
    }
    B.wall.box(x - w * 0.55, 0, z, x - w * 0.55, 8, z, 16, 20);
    B.asphalt.box(x, -0.04, z - d * 0.5 - 36, x, 0.02, z - d * 0.5 - 36, 100, 64);
    for (var lp = -2; lp <= 2; lp++) {
      B.trim.box(x + lp * 16, 0, z - d * 0.5 - 40,
                 x + lp * 16, 9, z - d * 0.5 - 40, 0.28, 0.28);
    }
    for (var f = -1; f <= 1; f++) {
      B.trim.box(x + f * 4, 0, z - d * 0.5 - 52,
                 x + f * 4, 13, z - d * 0.5 - 52, 0.2, 0.2);
    }
  };

  /* THE SUPERMARKET. Douglas, on what he should have driven past in
   * Sedro-Woolley: "the cost cutter and the mcdonalds and what would these
   * days be the starbucks fast food spot, nor the les schwab etc, none of it."
   *
   * A small-town grocery is a very particular building and it is not the
   * `bigbox` archetype: lower, wider than it is deep, a fully glazed front
   * under a projecting canopy, the entry pushed to one end, and a parking
   * apron bigger than the shop. Trolley bays in it. Archetype only -- no name,
   * no colour that belongs to anybody. */
  RS.supermarket = function (B, x, z, r, era) {
    /* AN ERA SUCCESSION, not one store. Douglas: "when i say cost cutter i
     * mean also it's the food pavilion in later eras."
     *
     * That is the same shape of history the game already tells at Deming,
     * where the casino becomes the market: a small-town grocery is REBUILT
     * rather than repainted, and the later store is materially bigger with a
     * deeper canopy and more glass. Drawn as two sizes with the changeover in
     * the early nineties, which is when that generation of stores went in.
     * No name on either, per the standing rule -- the SIZE is the tell. */
    var late = (era || 2020) >= 1992;
    var w = late ? 44 : 28, d = late ? 30 : 22;
    B.wall.box(x, 0, z, x, 7.4, z, w, d);
    B.roof.box(x, 7.4, z, x, 8.0, z, w + 0.8, d + 0.8);
    /* the glazed front and the canopy over it */
    B.glass.box(x, 0.8, z - d * 0.5, x, 5.4, z - d * 0.5, w * 0.86, 0.25);
    B.roof.box(x, 5.6, z - d * 0.5 - 1.6, x, 5.9, z - d * 0.5 - 1.6, w * 0.9, 3.4);
    /* the entry, pushed to one end */
    B.trim.box(x - w * 0.30, 0, z - d * 0.5 - 0.3,
               x - w * 0.30, 4.6, z - d * 0.5 - 0.3, 4.6, 0.3);
    /* the apron, and the trolley bays standing in it */
    B.asphalt.box(x, -0.04, z - d * 0.5 - 22, x, 0.02, z - d * 0.5 - 22,
                  late ? 62 : 42, late ? 40 : 30);
    for (var t2 = -1; t2 <= 1; t2++) {
      B.trim.box(x + t2 * 12, 0, z - d * 0.5 - 16,
                 x + t2 * 12, 2.4, z - d * 0.5 - 16, 2.6, 5.0);
    }
  };

  /* THE PHARMACY. Douglas: "theres now recently the pharmacy east of it" --
   * and "recently" is the whole gate. The standalone chain drugstore on its
   * own pad, with a DRIVE-THROUGH WINDOW on one corner and a canopy over it,
   * is a late-1990s-onward building type; before that a small town's pharmacy
   * was a counter inside somebody else's store.
   *
   * The drive-through lane wrapping one corner is what identifies it, exactly
   * as it is on the fast-food pad -- and the two are otherwise similar boxes,
   * which is why it is worth drawing. */
  RS.pharmacy = function (B, x, z, r, era) {
    if ((era || 2020) < 1997) return;
    var w = 26, d = 22;
    B.wall.box(x, 0, z, x, 6.6, z, w, d);
    B.roof.box(x, 6.6, z, x, 7.2, z, w + 0.8, d + 0.8);
    /* the raised parapet corner these all wear */
    B.wall.box(x - w * 0.34, 7.2, z - d * 0.34, x - w * 0.34, 9.0, z - d * 0.34,
               9.0, 9.0);
    B.glass.box(x, 0.9, z - d * 0.5, x, 4.6, z - d * 0.5, w * 0.62, 0.25);
    /* THE DRIVE-THROUGH: a lane round one corner and a canopy over the window */
    B.asphalt.box(x + w * 0.5 + 3.4, -0.03, z, x + w * 0.5 + 3.4, 0.03, z,
                  4.0, d + 10);
    B.roof.box(x + w * 0.5 + 3.4, 4.2, z + d * 0.18,
               x + w * 0.5 + 3.4, 4.5, z + d * 0.18, 5.6, 6.0);
    for (var q3 = -1; q3 <= 1; q3 += 2) {
      B.trim.box(x + w * 0.5 + 5.6, 0, z + d * 0.18 + q3 * 2.6,
                 x + w * 0.5 + 5.6, 4.2, z + d * 0.18 + q3 * 2.6, 0.3, 0.3);
    }
    B.glass.box(x + w * 0.5, 1.2, z + d * 0.18, x + w * 0.5, 2.4, z + d * 0.18,
                0.2, 1.6);
    B.asphalt.box(x - 4, -0.04, z - d * 0.5 - 16, x - 4, 0.02, z - d * 0.5 - 16,
                  38, 26);
  };

  /* THE LITTLE A-FRAME OFFICE, SET ON THE SKEW.
   *
   * Douglas: "the little realtor A-Frame building in the angle appropriately
   * near the Cost Cutter."
   *
   * Two things to get right and the second is the whole memory.
   *
   * THE FORM. A small steep-pitched A-frame is a very particular 1960s-70s
   * commercial building -- the roof IS the walls, meeting the ground on both
   * sides, with a glazed gable end facing the road and a tiny footprint. It
   * was a cheap way to look modern, and small-town realtors, insurance offices
   * and coffee stands used it everywhere on this coast. `furniture.js` has an
   * `aframe` archetype for the mountain lodges; this is its flat-land cousin
   * and is much smaller.
   *
   * THE ANGLE. Douglas says "in the angle", and that is the thing you actually
   * remember about it: it does not sit square to the highway. A small pad on a
   * corner lot gets turned to face the junction so its gable and its sign look
   * at the traffic on BOTH roads at once. Everything else on this strip is
   * parallel to the carriageway, so the one building on the skew is the one
   * your eye catches -- which is presumably why it stuck.
   *
   * So this is the only archetype in the file that rotates, and it rotates
   * about 34 degrees off the road. No name and no board lettering, per the
   * standing rule; the SHAPE and the SKEW are what identify it.
   */
  RS.realtor_aframe = function (B, x, z, r, era) {
    /* THE ERA WINDOW. Douglas: "during the relatively modern eras that the
     * A-frame would actually be there."
     *
     * The commercial A-frame boom ran from about the late fifties to the mid
     * seventies, and a small-town realtor pad is at the later end of that --
     * these went up once the form was already fashionable rather than while
     * it was novel. So 1965, not 1955: a 1950s run should find bare ground
     * there, which is itself an era tell on a strip where almost everything
     * else predates it.
     *
     * NO `until`. A-frames of this size are cheap to keep and most of them are
     * still standing; unless Douglas says this one came down, the honest thing
     * is to leave it up rather than invent a demolition. */
    if ((era || 2020) < 1965) return;

    var ANG = 0.60;                      // ~34 degrees off the road
    var ca = Math.cos(ANG), sa = Math.sin(ANG);
    /* local (across, along) -> world, rotated on the pad */
    function P(u, v) { return [x + u * ca - v * sa, z + u * sa + v * ca]; }

    var W = 7.2, D = 9.0, Hh = 6.4;

    /* THE ROOF IS THE BUILDING. Four stacked courses, narrowing as they rise,
     * meeting the ground on both sides -- which is what an A-frame is. */
    for (var i = 0; i < 4; i++) {
      var f = i / 4, f2 = (i + 1) / 4;
      var wI = W * (1 - f * 0.92);
      var a0 = P(0, 0);
      B.roof.box(a0[0], Hh * f, a0[1], a0[0], Hh * f2, a0[1], wI, D);
    }
    /* the ridge board along the top */
    var rg = P(0, 0);
    B.trim.box(rg[0], Hh, rg[1], rg[0], Hh + 0.3, rg[1], 0.5, D + 0.5);

    /* THE GLAZED GABLE facing the road -- the whole front is glass, which is
     * the other half of why these read as offices rather than as cabins. */
    var g0 = P(0, -D * 0.5);
    B.glass.box(g0[0], 0.4, g0[1], g0[0], Hh * 0.72, g0[1], W * 0.62, 0.25);
    B.wall.box(g0[0], 0, g0[1], g0[0], 0.4, g0[1], W * 0.7, 0.35);
    /* the little entry deck and its two posts */
    var d0 = P(0, -D * 0.5 - 1.8);
    B.trim.box(d0[0], 0, d0[1], d0[0], 0.28, d0[1], W * 0.8, 3.2);
    for (var q = -1; q <= 1; q += 2) {
      var pp = P(q * W * 0.34, -D * 0.5 - 3.2);
      B.trim.box(pp[0], 0.28, pp[1], pp[0], 3.0, pp[1], 0.16, 0.16);
    }
    var cn = P(0, -D * 0.5 - 2.6);
    B.roof.box(cn[0], 3.0, cn[1], cn[0], 3.25, cn[1], W * 0.86, 3.6);

    /* the free-standing sign out at the corner, angled the same way, and
     * blank -- the board is a shape, not a name */
    var sg = P(W * 0.9, -D * 0.5 - 6.5);
    B.trim.box(sg[0], 0, sg[1], sg[0], 2.0, sg[1], 0.22, 0.22);
    B.wall.box(sg[0], 2.0, sg[1], sg[0], 3.5, sg[1], 0.14, 2.2);

    /* a small gravel apron, square to the BUILDING rather than to the road,
     * which is what makes the skew read from a moving car */
    var ap = P(0, 4.0);
    B.asphalt.box(ap[0], -0.04, ap[1], ap[0], 0.02, ap[1], W + 9, D + 6);
  };

  /* THE GUN SHOP AND INDOOR RANGE.
   *
   * Douglas: "there is some kind of gun-shop gun range building near the
   * mcdonalds at exit 230 as they loop to ascend to get on I-5."
   *
   * A very particular building, and the reason it looks the way it does is
   * structural rather than stylistic: an indoor range has to CONTAIN rounds,
   * so the range bay is a long windowless box of thick wall with a stepped
   * baffle ceiling and a bullet trap at the far end. There is no fenestration
   * anywhere along it. The retail half is bolted to the street end and is
   * ordinary shopfront -- so the building reads as a small glazed shop with a
   * long blank warehouse growing out of the back of it, which is exactly what
   * it is and is unlike anything else on a commercial strip.
   *
   * Indoor ranges attached to retail became common through the 1980s; before
   * that a gun shop was a shop and the range was out of town. Gated 1985.
   */
  RS.gun_range = function (B, x, z, r, era) {
    if ((era || 2020) < 1985) return;
    var bayL = 32, bayW = 13;

    /* THE RANGE BAY: long, blank, thick. No windows, ever. */
    B.wall.box(x, 0, z + 10, x, 6.0, z + 10, bayW, bayL);
    B.roof.box(x, 6.0, z + 10, x, 6.5, z + 10, bayW + 0.7, bayL + 0.7);
    /* the stepped baffles on the roof line, which is the giveaway from a road
     * that runs alongside it */
    for (var b = 0; b < 5; b++) {
      B.trim.box(x, 6.5, z + 10 - bayL * 0.35 + b * (bayL * 0.16),
                 x, 7.1 + b * 0.18, z + 10 - bayL * 0.35 + b * (bayL * 0.16),
                 bayW * 0.9, 0.8);
    }
    /* the bullet-trap end wall, heavier still */
    B.wall.box(x, 0, z + 10 + bayL * 0.5, x, 6.4, z + 10 + bayL * 0.5,
               bayW + 1.2, 1.6);

    /* THE SHOP, at the street end, and it is ordinary */
    B.wall.box(x, 0, z - 7, x, 5.0, z - 7, 18, 14);
    B.roof.box(x, 5.0, z - 7, x, 5.5, z - 7, 18.6, 14.6);
    B.glass.box(x, 0.9, z - 14, x, 3.8, z - 14, 15, 0.25);
    B.roof.box(x, 4.0, z - 15.4, x, 4.3, z - 15.4, 16, 3.0);
    /* a pole sign, because these always have one */
    B.trim.box(x - 11, 0, z - 18, x - 11, 3.4, z - 18, 0.24, 0.24);
    B.wall.box(x - 11, 3.4, z - 18, x - 11, 5.4, z - 18, 0.16, 2.6);
    B.asphalt.box(x, -0.04, z - 22, x, 0.02, z - 22, 34, 20);
  };

  /* THE CAR DEALERSHIP.
   *
   * Also very specific, and it is three masses rather than one:
   *   THE SHOWROOM   a fully glazed cube, taller than it needs to be, with
   *                  the corner cut or curved. From the 1960s this was glass
   *                  on a steel frame; from about 2000 the manufacturers
   *                  imposed a taller "brand cube" with a deep fascia band,
   *                  and that change is a clean era tell.
   *   THE SERVICE    a wing behind it, blank, with a row of roll doors.
   *   THE LOT        rows of stock under a grid of light poles, and it is
   *                  BIGGER THAN THE BUILDINGS -- which is the thing that
   *                  makes a dealership read as a dealership from a freeway
   *                  frontage rather than as an office.
   *
   * The stock is drawn as plain car-sized boxes in rows. At the distance a
   * frontage road ever sees them that is entirely sufficient, and it costs a
   * fraction of putting real vehicles on a lot nobody drives into.
   */
  RS.car_dealer = function (B, x, z, r, era) {
    var yr = era || 2020;
    if (yr < 1960) return;
    var modern = yr >= 2000;
    var shW = modern ? 22 : 18, shH = modern ? 11 : 7.5;

    /* THE SHOWROOM */
    B.wall.box(x, 0, z, x, shH, z, shW, 20);
    B.glass.box(x, 0.8, z, x, shH - (modern ? 2.2 : 0.9), z,
                shW + 0.4, 20.4);
    if (modern) {
      /* the deep fascia band the brand cube era brought in */
      B.wall.box(x, shH - 2.2, z, x, shH + 0.6, z, shW + 1.0, 20.8);
    }
    B.roof.box(x, shH + 0.6, z, x, shH + 1.1, z, shW + 1.2, 21);
    /* the entry canopy */
    B.roof.box(x, 4.2, z - 12.5, x, 4.5, z - 12.5, 9, 5.5);

    /* THE SERVICE WING, blank, behind */
    B.wall.box(x + shW * 0.5 + 13, 0, z + 8, x + shW * 0.5 + 13, 6.4, z + 8,
               24, 26);
    B.roof.box(x + shW * 0.5 + 13, 6.4, z + 8, x + shW * 0.5 + 13, 6.9, z + 8,
               24.6, 26.6);
    for (var d2 = -2; d2 <= 2; d2++) {
      B.trim.box(x + shW * 0.5 + 13, 0.1, z + 8 + d2 * 5.0,
                 x + shW * 0.5 + 13 - 12.2, 0.1, z + 8 + d2 * 5.0, 0.3, 4.0);
    }

    /* THE LOT -- bigger than the buildings, and that is the point */
    B.asphalt.box(x - 6, -0.04, z - 34, x - 6, 0.02, z - 34, 74, 40);
    /* rows of stock */
    for (var row = 0; row < 3; row++) {
      for (var c2 = 0; c2 < 9; c2++) {
        var cxx = x - 36 + c2 * 4.4;
        var czz = z - 46 + row * 8.0;
        B.metal.box(cxx, 0.30, czz, cxx, 1.30, czz, 1.8, 4.3);
        B.glass.box(cxx, 1.30, czz - 0.2, cxx, 1.70, czz - 0.2, 1.6, 2.0);
      }
    }
    /* the light poles over it, which is what a lot looks like at night */
    for (var lp = -1; lp <= 1; lp++) {
      var lx = x - 18 + lp * 22;
      B.trim.box(lx, 0, z - 40, lx, 9.5, z - 40, 0.30, 0.30);
      B.trim.box(lx - 1.4, 9.5, z - 40, lx + 1.4, 9.5, z - 40, 0.18, 0.5);
    }
    /* and the tall pole sign at the frontage */
    B.trim.box(x - 34, 0, z - 52, x - 34, 9.0, z - 52, 0.45, 0.45);
    B.wall.box(x - 34, 9.0, z - 52, x - 34, 13.0, z - 52, 0.25, 4.4);
  };

  /* THE TYRE AND BRAKE CENTRE. Also very specific and also not `auto_shop`: a
   * long low building whose whole front is SERVICE BAYS -- four to eight roll
   * doors in a row under a deep projecting canopy, with stacked tyres outside
   * and a small showroom at one end. The row of bays is the entire silhouette
   * and there is nothing else on a small-town strip shaped like it. */
  RS.tire_center = function (B, x, z, r) {
    var bays = 6, bw = 4.4, w = bays * bw + 8;
    B.wall.box(x, 0, z, x, 6.2, z, w, 18);
    B.roof.box(x, 6.2, z, x, 6.8, z, w + 0.8, 18.6);
    /* THE DEEP CANOPY over the bay apron -- the thing you actually see */
    B.roof.box(x, 5.4, z - 13, x, 5.8, z - 13, w, 9.0);
    for (var c2 = -1; c2 <= 1; c2 += 2) {
      B.trim.box(x + c2 * (w * 0.46), 0, z - 17,
                 x + c2 * (w * 0.46), 5.4, z - 17, 0.42, 0.42);
    }
    /* the row of roll doors */
    for (var b2 = 0; b2 < bays; b2++) {
      var bx2 = x - (w - 8) * 0.5 + bw * (b2 + 0.5) - bw * 0.5;
      B.trim.box(bx2, 0.1, z - 9.0, bx2, 4.4, z - 9.0, bw * 0.82, 0.28);
    }
    /* the showroom at one end, and the stacks of tyres outside it */
    B.glass.box(x + w * 0.40, 0.9, z - 9.1, x + w * 0.40, 4.0, z - 9.1, 6.0, 0.22);
    for (var st = 0; st < 4; st++) {
      B.trim.box(x - w * 0.44 + st * 1.5, 0, z - 16.5,
                 x - w * 0.44 + st * 1.5, 1.5, z - 16.5, 1.2, 1.2);
    }
    B.asphalt.box(x, -0.04, z - 20, x, 0.02, z - 20, w + 10, 22);
  };

  /* ---- THE WORKING FARM ---------------------------------------------------
   *
   * ROADMAP item F, and the other half of Douglas's note: the cattle and the
   * crops have been in the fields since v1.99 with NOTHING TO BELONG TO. A
   * herd standing in open grass reads as scenery; a herd standing beside a
   * free-stall barn with a bunker silo and a milking parlour reads as a dairy,
   * and this is dairy country.
   *
   * The four shapes a Whatcom or Fraser Valley dairy is made of, in the order
   * you notice them from the road:
   *
   *   SEALED SILOS   the tall dark-blue glass-lined towers. They are the
   *                  skyline of Lynden and they are visible for miles across
   *                  flat ground -- the single most identifying object in the
   *                  whole landscape.
   *   FREE-STALL     a very long open-sided barn with a low monitor roof and
   *                  curtain sides, which replaced the old closed barn from
   *                  the 1970s on.
   *   BUNKER SILO    a concrete-walled trench of silage under black plastic
   *                  weighted with old tyres. Low, wide and unmistakable.
   *   PARLOUR        a small square block attached to the barn with a tank
   *                  room and a tanker standing outside it.
   *
   * ERA MATTERS HERE TOO: before about 1970 a dairy is a gambrel-roofed
   * closed barn and a concrete stave silo; after it, a free-stall shed and
   * sealed towers. Same farm, completely different silhouette.
   */
  RS.dairy_farm = function (B, x, z, r, era) {
    var modern = era >= 1972;

    if (modern) {
      /* the free-stall barn: long, low, open-sided, monitor ridge */
      var len = 62 + r * 34;
      B.metal.box(x, 2.2, z, x, 6.2, z, 26, len);          // the roof mass
      B.metal.box(x, 6.2, z, x, 7.4, z, 9, len);           // the monitor ridge
      for (var p = -1; p <= 1; p += 2) {
        for (var q = -3; q <= 3; q++) {
          B.trim.box(x + p * 12.5, 0, z + q * (len / 7),
                     x + p * 12.5, 2.6, z + q * (len / 7), 0.35, 0.35);
        }
        /* the curtain sides, rolled halfway down */
        B.wall.box(x + p * 12.8, 3.4, z, x + p * 12.8, 5.6, z, 0.2, len);
      }
      /* THE SEALED SILOS. Dark blue, tall, on a concrete pad, with the
       * unloader chute down one side. */
      for (var s = -1; s <= 1; s += 2) {
        var sx = x + 20, sz = z + s * 7.5;
        B.glass.box(sx, 0, sz, sx, 21 + s * 2.5, sz, 6.6, 6.6);
        B.metal.box(sx, 21 + s * 2.5, sz, sx, 23.4 + s * 2.5, sz, 4.4, 4.4);
        B.trim.box(sx - 3.6, 0, sz, sx - 3.6, 21 + s * 2.5, sz, 1.0, 1.0);
      }
    } else {
      /* the old closed barn: a gambrel roof, which is two slopes each side,
       * and a single concrete stave silo beside it */
      B.wall.box(x, 0, z, x, 6.0, z, 18, 34);
      B.roof.box(x, 6.0, z, x, 9.0, z, 18.6, 34.4);
      B.roof.box(x, 9.0, z, x, 11.2, z, 12.0, 34.4);
      B.wall.box(x, 11.2, z, x, 12.0, z, 3.0, 6.0);        // the hay hood
      var vx = x + 13;
      B.stone.box(vx, 0, z + 12, vx, 17, z + 12, 5.4, 5.4);
      B.metal.box(vx, 17, z + 12, vx, 19.4, z + 12, 3.6, 3.6);
    }

    /* THE BUNKER SILO: a concrete trench of silage, sheeted and tyred. Same
     * in both eras -- it is the one thing that did not change. */
    var bx2 = x - 24;
    for (var w2 = -1; w2 <= 1; w2 += 2) {
      B.stone.box(bx2, 0, z + w2 * 6, bx2, 3.2, z + w2 * 6, 22, 0.6);
    }
    B.wall.box(bx2, 0, z, bx2, 2.8, z, 21, 11.4);
    B.roof.box(bx2, 2.8, z, bx2, 3.0, z, 21.4, 11.8);      // the black sheet

    /* THE PARLOUR and the tank room, with a tanker standing at it */
    B.wall.box(x + 6, 0, z - 26, x + 6, 4.6, z - 26, 14, 12);
    B.roof.box(x + 6, 4.6, z - 26, x + 6, 5.0, z - 26, 14.6, 12.6);
    B.metal.box(x - 4, 0.9, z - 26, x - 4, 3.1, z - 26, 2.4, 9.0);  // the tanker
    B.asphalt.box(x - 4, -0.04, z - 26, x - 4, 0.02, z - 26, 12, 18);
  };

  /* THE BERRY GROUND. Douglas named Kurt Maberry's operation as the archetype
   * and the standing rule keeps it an archetype: rows of trellis and a packing
   * shed, no signage, no name, no trade dress. Whatcom County grows the large
   * majority of the United States red raspberry crop and this is what that
   * looks like from the road. */
  /* ==========================================================================
   * THE POLE ROAD DAIRY, CUSTER
   * ==========================================================================
   *
   * Douglas: "with pole road and Custer could you therefore add Clyde Greene's
   * farm in as high detail as you can (the one that the country singer Loretta
   * Lynn worked at in the 1950's), check the stale internet data for lore on
   * Clyde and his brother Robert running that farm/dairy operation. tastefully
   * and non invasively add its farm structure on pole road at the correct
   * address in custer." And then: "the user was there as a child in the early
   * 1980's."
   *
   * WHAT I CAN AND CANNOT STAND BEHIND, said plainly.
   *
   * SUPPORTED: Loretta Lynn and her husband Oliver "Doolittle" Lynn lived in
   * Custer, Whatcom County, in the 1950s. She did farm labour in this valley
   * before any of the music happened, and her career began in the Pacific
   * Northwest -- the first record came out of Blaine and Bellingham radio, not
   * out of Nashville. That much is well attested and it is genuinely this
   * road, which is why it is worth having.
   *
   * NOT CORROBORATED: the names Clyde and Robert Greene, their running of this
   * particular dairy, and the street address. I could not confirm any of it,
   * and I am not going to dress a guess up as a record -- that is exactly what
   * the confidence vocabulary exists to prevent. It is recorded as DOUGLAS'S
   * TESTIMONY, which on this project outranks OSM anyway; he was on the place
   * as a child in the early 1980s, and that is a better source than anything I
   * could have found. The address stays open until he gives it.
   *
   * TASTEFUL AND NON-INVASIVE, which he asked for and which matters here
   * because this is a real family's working property rather than a landmark.
   * So: the BUILDINGS are modelled and nobody is named. No name board, no
   * mailbox legend, no plaque, nothing that identifies the family to a player
   * driving past. It reads as what it is -- a Whatcom County dairy of the
   * period -- and the history lives in this comment where it belongs.
   *
   * WHAT A WHATCOM DAIRY ACTUALLY LOOKS LIKE, which is the real content:
   *
   *   - the BARN, gambrel-roofed and long, the one shape everybody draws
   *   - the MILKING PARLOUR alongside it, low and flat-roofed, added later
   *     than the barn and obviously so
   *   - the BULK TANK ROOM, a small block against the parlour, because after
   *     the 1950s the milk stopped leaving in cans and started leaving in a
   *     tanker
   *   - two SILOS, stave-built, the vertical accent of every dairy skyline
   *   - the LOAFING SHED, an open-sided roof on posts where the herd stands
   *     out of the rain, which in this county is most of the year
   *   - the SILAGE BUNKER, a concrete U filled with a tarped heap and old
   *     tyres holding the tarp down -- the single most recognisable detail on
   *     a working dairy and the one nobody models
   *   - the FARMHOUSE, set apart across the yard behind a windbreak
   *   - the HERD, out on grass in the summer months
   *
   * ERA GATING. The barn and house are there from the start. The parlour and
   * bulk tank arrive with the tanker era; the second silo and the loafing shed
   * come later again. Run it in 1955 and it is Loretta Lynn's dairy; run it in
   * 1983 and it is the one Douglas remembers, with the bunker and the sheds.
   */
  RS.dairy_pole_road = function (B, x, z, r, era) {
    var y = era || 1980;
    var h1 = hash01(Math.round(x), 1, 61);

    /* ---- the barn: gambrel, and the gambrel is the whole silhouette ---- */
    var bw = 13, bl = 30;
    B.wall.box(x - bl * 0.5, 0, z - bw * 0.5, x + bl * 0.5, 6.2, z + bw * 0.5);
    /* the gambrel in two pitches -- a shallow upper and a steep lower, which
     * is what distinguishes a dairy barn from a shed with a roof on it */
    B.roof.box(x - bl * 0.5, 6.2, z - bw * 0.5, x + bl * 0.5, 8.6,
               z - bw * 0.22);
    B.roof.box(x - bl * 0.5, 6.2, z + bw * 0.22, x + bl * 0.5, 8.6,
               z + bw * 0.5);
    B.roof.box(x - bl * 0.5, 8.6, z - bw * 0.24, x + bl * 0.5, 10.4,
               z + bw * 0.24);
    /* the hay hood over the loft door on the gable end */
    B.roof.box(x + bl * 0.5, 8.2, z - 1.2, x + bl * 0.5 + 1.4, 9.4, z + 1.2);

    /* ---- the milking parlour, obviously a later addition --------------- */
    if (y >= 1955) {
      B.wall.box(x - bl * 0.36, 0, z + bw * 0.5, x + bl * 0.20, 3.5,
                 z + bw * 0.5 + 9);
      B.roof.box(x - bl * 0.36, 3.5, z + bw * 0.5, x + bl * 0.20, 3.9,
                 z + bw * 0.5 + 9);
      /* THE BULK TANK ROOM. After the tanker replaced the milk can this small
       * block appears on every dairy in the county, always where a truck can
       * back to it -- so it faces the yard, not the field. */
      if (y >= 1958) {
        B.wall.box(x + bl * 0.20, 0, z + bw * 0.5 + 1.5,
                   x + bl * 0.20 + 6, 3.2, z + bw * 0.5 + 7.5);
        B.metal.box(x + bl * 0.20 + 6, 0.4, z + bw * 0.5 + 3.0,
                    x + bl * 0.20 + 6.5, 2.6, z + bw * 0.5 + 6.0);
      }
    }

    /* ---- silos ---------------------------------------------------------- */
    var sx = x - bl * 0.5 - 5.5;
    B.stone.box(sx - 2.1, 0, z - 2.1, sx + 2.1, 15 + h1 * 3, z + 2.1);
    B.metal.box(sx - 2.3, 15 + h1 * 3, z - 2.3, sx + 2.3, 17.4 + h1 * 3,
                z + 2.3);
    if (y >= 1968) {
      B.stone.box(sx - 2.1, 0, z + 3.4, sx + 2.1, 13.5, z + 7.6);
      B.metal.box(sx - 2.3, 13.5, z + 3.2, sx + 2.3, 15.6, z + 7.8);
    }

    /* ---- loafing shed: open-sided, which is the point of it ------------- */
    if (y >= 1965) {
      var lz = z - bw * 0.5 - 16;
      for (var pI = 0; pI < 6; pI++) {
        var px = x - 14 + pI * 5.6;
        B.trim.box(px - 0.2, 0, lz - 0.2, px + 0.2, 4.0, lz + 0.2);
        B.trim.box(px - 0.2, 0, lz + 9.8, px + 0.2, 4.4, lz + 10.2);
      }
      B.roof.box(x - 15, 4.0, lz - 1, x + 16, 4.6, lz + 11);
    }

    /* ---- THE SILAGE BUNKER --------------------------------------------
     * Concrete walls in a U, a heap of silage in it, and a tarp held down by
     * rows of old tyres. Every working dairy in this county has one and it is
     * the detail that says WORKING rather than PICTURESQUE. */
    if (y >= 1972) {
      var bx0 = x + bl * 0.5 + 8, bz0 = z - 9;
      B.stone.box(bx0, 0, bz0, bx0 + 22, 2.6, bz0 + 1.0);
      B.stone.box(bx0, 0, bz0 + 17, bx0 + 22, 2.6, bz0 + 18);
      B.stone.box(bx0, 0, bz0, bx0 + 1.0, 2.6, bz0 + 18);
      B.asphalt.box(bx0 + 1, 0.1, bz0 + 1, bx0 + 21, 2.9, bz0 + 17);
      for (var ti = 0; ti < 7; ti++) {
        for (var tj = 0; tj < 3; tj++) {
          var tx2 = bx0 + 3 + ti * 2.6, tz2 = bz0 + 4 + tj * 4.4;
          B.metal.box(tx2 - 0.45, 2.9, tz2 - 0.45, tx2 + 0.45, 3.2, tz2 + 0.45);
        }
      }
    }

    /* ---- the house, set apart behind its windbreak ---------------------- */
    var hx = x + bl * 0.5 + 34;
    B.wall.box(hx - 6, 0, z + 12, hx + 6, 5.2, z + 22);
    B.roof.box(hx - 6.6, 5.2, z + 11.4, hx + 6.6, 7.6, z + 22.6);
    B.wall.box(hx - 9, 0, z + 15, hx - 6, 2.8, z + 20);      /* porch */

    /* the yard itself, which is what ties the buildings into one farm */
    B.asphalt.box(x - bl * 0.5 - 2, 0.02, z + bw * 0.5 + 1,
                  x + bl * 0.5 + 6, 0.06, z + bw * 0.5 + 14);
  };

  RS.berry_farm = function (B, x, z, r, era) {
    /* the packing shed: an insulated block with a loading dock and a cooler
     * plant on the roof */
    B.metal.box(x, 0, z, x, 8.0, z, 20, 30);
    B.metal.box(x, 8.0, z, x, 8.8, z, 20.6, 30.6);
    B.trim.box(x, 8.8, z + 6, x, 11.2, z + 6, 6.0, 5.0);   // the cooler plant
    B.trim.box(x - 11.5, 0, z, x - 11.5, 1.25, z, 3.4, 22);
    for (var b = -1; b <= 1; b++) {
      B.wall.box(x - 10.2, 1.25, z + b * 7.5, x - 10.2, 5.0, z + b * 7.5,
                 0.3, 3.4);
    }
    /* the rows: post-and-wire trellis running away from the road, which is
     * what gives you the strobe driving past one at speed */
    for (var row = 0; row < 9; row++) {
      var rx = x + 18 + row * 3.4;
      for (var pz = -3; pz <= 3; pz++) {
        B.trim.box(rx, 0, z + pz * 9, rx, 2.0, z + pz * 9, 0.14, 0.14);
      }
      B.wall.box(rx, 0.8, z, rx, 1.9, z, 0.5, 56);
    }
    B.asphalt.box(x - 16, -0.04, z, x - 16, 0.02, z, 14, 26);
  };

  /* =========================================================================
   * WEIGH STATION — commercial vehicle scale, Cold-War checkpoint silhouette
   * =========================================================================
   *
   * Douglas: put the weigh stations for commercial semis where they "kind of
   * look like East German checkpoints in the cold war" — he is amused by the
   * similarity, and the built form really does rhyme: a long inspection canopy
   * over funnelled lanes, booths on a concrete island, striped boom poles,
   * floodlight masts, chain-link compound, and a short queue of trucks waiting.
   *
   * AND THE RAMP: "the weigh station exits have that raised ramp area and they
   * tend to be up the hill off the freeways frequently" — remembering ones
   * near Mount Vernon or a little south on southbound I-5. So the compound is
   * NOT flat at road level: trucks climb a raised asphalt ramp onto an
   * embanked pad above the freeway, then drop back down the exit ramp. That
   * lifted silhouette is half of what you read from the cab.
   *
   * ARCHETYPE ONLY. No WSP / CVSE / agency name, no "PORT OF ENTRY" lettering,
   * no national colours that claim a real border. The shape does the work —
   * same standing rule as espresso huts and dairy barns.
   *
   * Era: open-air scale pads and a booth house from the 1950s; the full long
   * canopy and multi-booth island is a post-1970 commercial-enforcement look.
   *
   * Optional 5th arg / r encoding: if era is an object with .lift, use that
   * pad height; else a solid raised default (~3.2 m) so every site reads
   * "up the hill" rather than a rest-area pad.
   */
  RS.weigh_station = function (B, x, z, r, era) {
    var y = (era && era.year) ? era.year : (typeof era === 'number' ? era : 1990);
    var modern = y >= 1972;
    var wide = modern ? 52 : 36;
    var depth = modern ? 28 : 22;
    var boothN = modern ? 4 : 2;
    /* PAD HEIGHT above freeway grade — the raised ramp area. Sites can pass
     * a higher lift for the Mount Vernon-class "up the hill" memory. */
    var pad = (era && era.lift) ? era.lift
            : (3.0 + (typeof r === 'number' ? r * 1.4 : 0.6));
    if (pad < 2.2) pad = 2.2;
    if (pad > 5.5) pad = 5.5;
    var rampLen = 38;                 // metres of climb from road grade

    /* ---- EMBANKMENT under the compound (the hill) ------------------------
     * A stepped fill face toward the freeway so it reads as engineered earth,
     * not a floating deck. */
    B.stone.box(x, 0, z, x, pad * 0.55, z, wide + 22, depth + 20);
    B.stone.box(x, pad * 0.45, z, x, pad, z, wide + 16, depth + 12);
    /* retaining face on the roadward side */
    B.stone.box(x, 0, z - depth * 0.55 - 4, x, pad * 0.92,
                z - depth * 0.55 - 4, wide + 14, 1.2);

    /* ---- APPROACH RAMP (climb up from the freeway) -----------------------
     * Segmented asphalt steps so the rise is visible without true slopes. */
    for (var ri = 0; ri < 8; ri++) {
      var tR = ri / 8;
      var tR2 = (ri + 1) / 8;
      var y0 = pad * tR;
      var y1 = pad * tR2;
      var zMid = z - depth * 0.55 - 10 - rampLen * (0.5 - (tR + tR2) * 0.5);
      var segD = rampLen / 8 + 0.8;
      var segW = 11 + tR * 4;
      B.asphalt.box(x, y0, zMid, x, y1 + 0.12, zMid, segW, segD);
      /* concrete kerbs along the ramp */
      B.stone.box(x - segW * 0.52, y0, zMid, x - segW * 0.52, y1 + 0.85,
                  zMid, 0.4, segD);
      B.stone.box(x + segW * 0.52, y0, zMid, x + segW * 0.52, y1 + 0.85,
                  zMid, 0.4, segD);
    }
    /* jersey funnel at the bottom of the ramp (at grade) */
    for (var f = 0; f < 4; f++) {
      var fz = z - depth * 0.55 - 10 - rampLen - 4 - f * 5;
      var flare = 7 + f * 1.6;
      B.stone.box(x - flare, 0, fz, x - flare, 1.05, fz, 0.55, 4.0);
      B.stone.box(x + flare, 0, fz, x + flare, 1.05, fz, 0.55, 4.0);
    }

    /* ---- EXIT RAMP (drop back to the freeway) ---------------------------- */
    for (var re = 0; re < 7; re++) {
      var tE = re / 7;
      var tE2 = (re + 1) / 7;
      var ye0 = pad * (1 - tE);
      var ye1 = pad * (1 - tE2);
      var ze = z + depth * 0.55 + 8 + (rampLen * 0.85) * ((tE + tE2) * 0.5);
      B.asphalt.box(x + wide * 0.08, ye1, ze, x + wide * 0.08, ye0 + 0.12, ze,
                    10 + tE * 3, rampLen * 0.85 / 7 + 0.6);
      B.stone.box(x + wide * 0.08 - 5.6, ye1, ze,
                  x + wide * 0.08 - 5.6, ye0 + 0.7, ze, 0.35, 4.5);
      B.stone.box(x + wide * 0.08 + 5.6, ye1, ze,
                  x + wide * 0.08 + 5.6, ye0 + 0.7, ze, 0.35, 4.5);
    }

    /* ---- DECK on the pad ------------------------------------------------- */
    B.asphalt.box(x, pad - 0.06, z, x, pad + 0.04, z, wide + 14, depth + 18);

    /* SCALE PAD — raised concrete platform under the booth island */
    B.stone.box(x, pad, z, x, pad + 0.45, z, wide * 0.72, 14);
    B.trim.box(x, pad + 0.45, z, x, pad + 0.55, z, wide * 0.72, 14);

    /* THE LONG CANOPY — the thing that reads as a checkpoint from a mile out.
     * Flat, continuous, on a double row of thick posts (not a gas-station
     * pavilion). Posts stand on the PAD, not at grade. */
    var canopyH = pad + (modern ? 6.4 : 5.2);
    B.metal.box(x, canopyH, z, x, canopyH + 0.55, z, wide, 16);
    B.trim.box(x, canopyH - 0.35, z, x, canopyH, z, wide + 0.6, 16.6);
    for (var px = -2; px <= 2; px++) {
      for (var pz = -1; pz <= 1; pz += 2) {
        B.metal.box(x + px * (wide * 0.18), pad, z + pz * 5.5,
                    x + px * (wide * 0.18), canopyH, z + pz * 5.5, 0.45, 0.45);
      }
    }

    /* BOOTH ISLAND under the canopy — glass boxes with concrete bases.
     * Spaced like inspection booths, not like a shop front. */
    for (var b = 0; b < boothN; b++) {
      var bx = x - (boothN - 1) * 5.5 * 0.5 + b * 5.5;
      B.stone.box(bx, pad + 0.55, z, bx, pad + 1.15, z, 2.4, 3.2);
      B.wall.box(bx, pad + 1.15, z, bx, pad + 3.4, z, 2.2, 2.8);
      B.glass.box(bx, pad + 1.4, z - 1.35, bx, pad + 3.1, z - 1.35, 1.9, 0.12);
      B.glass.box(bx, pad + 1.4, z + 1.35, bx, pad + 3.1, z + 1.35, 1.9, 0.12);
      B.roof.box(bx, pad + 3.4, z, bx, pad + 3.7, z, 2.5, 3.1);
      /* STRIPED BOOM — the Cold-War visual: a pole hinged at the booth,
       * red/white bands as alternating trim segments, resting open at ~30°. */
      var boomLen = 7.5;
      for (var sg = 0; sg < 6; sg++) {
        var t0 = sg / 6, t1 = (sg + 1) / 6;
        var mat = (sg % 2 === 0) ? B.trim : B.wall;
        mat.box(bx + 1.2 + boomLen * t0 * 0.92, pad + 1.3 + t0 * 2.4,
                z - 2.2 - t0 * 1.1,
                bx + 1.2 + boomLen * t1 * 0.92, pad + 1.45 + t1 * 2.4,
                z - 2.2 - t1 * 1.1, 0.22, 0.22);
      }
      /* hinge post */
      B.metal.box(bx + 1.1, pad + 0.55, z - 2.0,
                  bx + 1.1, pad + 2.0, z - 2.0, 0.28, 0.28);
    }

    /* CONTROL HOUSE — flat-roofed admin block off to one side, a little
     * observation lantern on top (the "who is watching the queue" beat). */
    var hx = x + wide * 0.42;
    B.wall.box(hx, pad, z + 10, hx, pad + 4.2, z + 10, 10, 12);
    B.roof.box(hx, pad + 4.2, z + 10, hx, pad + 4.55, z + 10, 10.6, 12.6);
    B.glass.box(hx - 5.1, pad + 1.2, z + 10, hx - 5.1, pad + 3.4, z + 10, 0.12, 8);
    B.wall.box(hx, pad + 4.55, z + 10, hx, pad + 7.2, z + 10, 3.4, 3.4);
    B.glass.box(hx, pad + 5.0, z + 8.2, hx, pad + 6.8, z + 8.2, 2.8, 0.12);
    B.glass.box(hx, pad + 5.0, z + 11.8, hx, pad + 6.8, z + 11.8, 2.8, 0.12);
    B.roof.box(hx, pad + 7.2, z + 10, hx, pad + 7.5, z + 10, 3.8, 3.8);

    /* FLOODLIGHT MASTS — four corners, the night silhouette of the place */
    for (var m = 0; m < 4; m++) {
      var mx = x + ((m & 1) ? 1 : -1) * (wide * 0.42);
      var mz = z + ((m & 2) ? 1 : -1) * (depth * 0.42);
      B.metal.box(mx, pad, mz, mx, pad + 14.5, mz, 0.28, 0.28);
      B.trim.box(mx, pad + 14.5, mz, mx, pad + 15.1, mz, 1.6, 1.6);
      B.metal.box(mx - 1.8, pad + 14.2, mz, mx + 1.8, pad + 14.5, mz, 0.18, 0.18);
    }

    /* CHAIN-LINK perimeter on the PAD */
    for (var s = -1; s <= 1; s += 2) {
      for (var k = 0; k < 9; k++) {
        var kz = z - depth * 0.5 + k * (depth / 8);
        B.metal.box(x + s * (wide * 0.52), pad, kz,
                    x + s * (wide * 0.52), pad + 2.8, kz, 0.12, 0.12);
      }
      B.metal.box(x + s * (wide * 0.52), pad + 2.6, z - depth * 0.5,
                  x + s * (wide * 0.52), pad + 2.75, z + depth * 0.5,
                  0.08, depth);
    }

    /* QUEUED SEMIS on the PAD approach — not at grade */
    for (var q = 0; q < 3; q++) {
      var qx = x - 4 + (q - 1) * 9;
      var qz = z - depth * 0.35 - q * 9;
      B.wall.box(qx, pad + 0.4, qz, qx, pad + 3.2, qz, 2.6, 4.2);
      B.glass.box(qx, pad + 1.8, qz - 1.6, qx, pad + 2.9, qz - 1.6, 2.2, 0.15);
      B.trim.box(qx, pad, qz - 1.2, qx, pad + 1.0, qz - 1.2, 2.4, 1.0);
      B.metal.box(qx, pad + 0.9, qz + 8.5, qx, pad + 3.8, qz + 8.5, 2.5, 12.5);
      B.wall.box(qx, pad + 0.3, qz + 3.2, qx, pad + 1.0, qz + 3.2, 0.6, 0.8);
    }
  };

  /* ---- FIXED WEIGH SITES (not random strip mix) ---------------------------
   *
   * Douglas: needed on BOTH sides of the border, for I-5 and the freeways.
   * Every DIVIDED stage gets commercial-vehicle scale houses in BOTH
   * directions (side +1 / -1 = opposite outer shoulders of the dual ROW).
   *
   * US: WSDOT / WSP commercial vehicle enforcement form (Bow Hill is the
   * named one). Canada: CVSE-style inspection compounds — same archetype,
   * same Cold-War checkpoint silhouette, no agency lettering.
   *
   * `side` is track-lateral sign (outer shoulder of that half of the freeway).
   * Confidence labelled. Named sites use public knowledge; corridor fillers
   * are `guess` placement so every freeway run still sees the form.
   */
  var WEIGH_SITES = [
    /* ========== UNITED STATES — I-5 ===================================== */
    /* Bellingham → Harborview (mp COUNT DOWN = exit numbers).
     * `lift` = pad height above grade; `hill` pushes the compound farther
     * off the freeway. Douglas remembers the raised ramp "near Mount Vernon
     * or a little south on southbound I-5" — those get the tallest pads. */
    { id: 'bow_hill_sb', stage: 'harborview_i5', mp: 236.4, side: 1,
      since: 1958, conf: 'public', border: 'us', lift: 3.6, hill: 1,
      note: 'Bow Hill commercial vehicle scale — SB outer, raised' },
    { id: 'bow_hill_nb', stage: 'harborview_i5', mp: 237.1, side: -1,
      since: 1958, conf: 'public', border: 'us', lift: 3.4, hill: 1,
      note: 'Bow Hill — NB outer across the ROW' },
    /* Mount Vernon area — Douglas: near MV or a little south, SB I-5.
     * Exit 226 is Mount Vernon; southbound "a little south" is lower MP. */
    { id: 'mt_vernon_sb', stage: 'harborview_i5', mp: 225.2, side: 1,
      since: 1960, conf: 'douglas', border: 'us', lift: 4.4, hill: 1.35,
      note: 'Mount Vernon class SB — raised ramp off the freeway' },
    { id: 'mt_vernon_nb', stage: 'harborview_i5', mp: 226.0, side: -1,
      since: 1960, conf: 'guess', border: 'us', lift: 4.0, hill: 1.25,
      note: 'Mount Vernon class NB outer' },
    { id: 'south_of_mv_sb', stage: 'harborview_i5', mp: 221.5, side: 1,
      since: 1962, conf: 'douglas', border: 'us', lift: 4.8, hill: 1.45,
      note: 'a little south of Mount Vernon on SB I-5 — up the hill' },
    /* Smokey Point / Arlington class — mid-corridor, both bounds */
    { id: 'smokey_pt_sb', stage: 'harborview_i5', mp: 206.0, side: 1,
      since: 1962, conf: 'guess', border: 'us', lift: 3.5, hill: 1.1,
      note: 'mid-corridor SB scale (Arlington / Smokey Point class)' },
    { id: 'smokey_pt_nb', stage: 'harborview_i5', mp: 207.0, side: -1,
      since: 1962, conf: 'guess', border: 'us', lift: 3.3, hill: 1.1,
      note: 'mid-corridor NB scale' },
    /* Federal Way / metro approach — both bounds */
    { id: 'federal_way_sb', stage: 'harborview_i5', mp: 148.5, side: 1,
      since: 1965, conf: 'public', border: 'us', lift: 3.2, hill: 1,
      note: 'metro-approach commercial scale SB (Federal Way class)' },
    { id: 'federal_way_nb', stage: 'harborview_i5', mp: 149.5, side: -1,
      since: 1965, conf: 'public', border: 'us', lift: 3.0, hill: 1,
      note: 'metro-approach commercial scale NB' },

    /* I-5 north Ferndale → Peace Arch (mp COUNT UP, spanned 262–276). */
    { id: 'ferndale_nb', stage: 'i5_north_peacearch', mp: 264.5, side: 1,
      since: 1968, conf: 'guess', border: 'us', lift: 3.4, hill: 1.1,
      note: 'NB scale north of Ferndale' },
    { id: 'ferndale_sb', stage: 'i5_north_peacearch', mp: 265.2, side: -1,
      since: 1968, conf: 'guess', border: 'us', lift: 3.2, hill: 1.1,
      note: 'SB scale on the north leg (opposite outer)' },
    { id: 'blaine_nb', stage: 'i5_north_peacearch', mp: 272.0, side: 1,
      since: 1970, conf: 'guess', border: 'us', lift: 3.0, hill: 1,
      note: 'NB approach to the truck-crossing corridor at the line' },
    { id: 'blaine_sb', stage: 'i5_north_peacearch', mp: 272.8, side: -1,
      since: 1970, conf: 'guess', border: 'us', lift: 3.0, hill: 1,
      note: 'SB side of the Blaine approach compound' },

    /* ========== CANADA — BC-99 / PEACE ARCH → VGH ======================= */
    /* scale is km along from the border (span ~50). Both outers. */
    { id: 'bc99_white_rock_n', stage: 'peacearch_vgh', mp: 6.0, side: 1,
      since: 1968, conf: 'guess', border: 'ca', lift: 3.2, hill: 1.1,
      note: 'BC-99 northbound inspection just in from the line' },
    { id: 'bc99_white_rock_s', stage: 'peacearch_vgh', mp: 7.0, side: -1,
      since: 1968, conf: 'guess', border: 'ca', lift: 3.2, hill: 1.1,
      note: 'BC-99 southbound inspection (opposite outer)' },
    { id: 'bc99_delta_n', stage: 'peacearch_vgh', mp: 22.0, side: 1,
      since: 1970, conf: 'guess', border: 'ca', lift: 3.5, hill: 1.15,
      note: 'BC-99 Delta/Surrey class — northbound' },
    { id: 'bc99_delta_s', stage: 'peacearch_vgh', mp: 23.5, side: -1,
      since: 1970, conf: 'guess', border: 'ca', lift: 3.5, hill: 1.15,
      note: 'BC-99 Delta/Surrey class — southbound' },
    { id: 'bc99_richmond_n', stage: 'peacearch_vgh', mp: 36.0, side: 1,
      since: 1975, conf: 'guess', border: 'ca', lift: 3.0, hill: 1,
      note: 'BC-99 Richmond approach — northbound' },
    { id: 'bc99_richmond_s', stage: 'peacearch_vgh', mp: 37.0, side: -1,
      since: 1975, conf: 'guess', border: 'ca', lift: 3.0, hill: 1,
      note: 'BC-99 Richmond approach — southbound' },

    /* ========== CANADA — POINT ROBERTS → TSAWWASSEN → VGH ============== */
    { id: 'pr_hwy17_n', stage: 'point_roberts_vgh', mp: 12.0, side: 1,
      since: 1972, conf: 'guess', border: 'ca', lift: 3.3, hill: 1.1,
      note: 'Hwy 17 / Tsawwassen class inspection — outbound' },
    { id: 'pr_hwy17_s', stage: 'point_roberts_vgh', mp: 13.5, side: -1,
      since: 1972, conf: 'guess', border: 'ca', lift: 3.3, hill: 1.1,
      note: 'Hwy 17 class — return bound' },
    { id: 'pr_richmond_n', stage: 'point_roberts_vgh', mp: 28.0, side: 1,
      since: 1975, conf: 'guess', border: 'ca', lift: 3.0, hill: 1,
      note: 'Richmond approach on the Point Roberts path' },
    { id: 'pr_richmond_s', stage: 'point_roberts_vgh', mp: 29.0, side: -1,
      since: 1975, conf: 'guess', border: 'ca', lift: 3.0, hill: 1,
      note: 'Richmond approach return' },

    /* ========== CANADA — TRANS-CANADA (FRASER / LYNDEN PATHS) ========== */
    /* along-km from stage start; both bounds on both paths into Vancouver. */
    { id: 'hwy1_abby_e', stage: 'fraser_vgh', mp: 8.0, side: 1,
      since: 1972, conf: 'guess', border: 'ca', lift: 3.4, hill: 1.15,
      note: 'Hwy 1 valley inspection east of Abbotsford' },
    { id: 'hwy1_abby_w', stage: 'fraser_vgh', mp: 9.5, side: -1,
      since: 1972, conf: 'guess', border: 'ca', lift: 3.4, hill: 1.15,
      note: 'Hwy 1 valley inspection — opposite bound' },
    { id: 'hwy1_langley_e', stage: 'fraser_vgh', mp: 28.0, side: 1,
      since: 1974, conf: 'guess', border: 'ca', lift: 3.2, hill: 1.1,
      note: 'Hwy 1 Langley/Surrey class — eastbound-ish along stage' },
    { id: 'hwy1_langley_w', stage: 'fraser_vgh', mp: 29.5, side: -1,
      since: 1974, conf: 'guess', border: 'ca', lift: 3.2, hill: 1.1,
      note: 'Hwy 1 Langley/Surrey class — opposite outer' },

    { id: 'hwy1_lynden_e', stage: 'lynden_vgh', mp: 10.0, side: 1,
      since: 1972, conf: 'guess', border: 'ca', lift: 3.4, hill: 1.15,
      note: 'Hwy 1 on the Lynden→VGH path' },
    { id: 'hwy1_lynden_w', stage: 'lynden_vgh', mp: 11.5, side: -1,
      since: 1972, conf: 'guess', border: 'ca', lift: 3.4, hill: 1.15,
      note: 'Hwy 1 Lynden path — opposite outer' },
    { id: 'hwy1_lynden_sur_e', stage: 'lynden_vgh', mp: 32.0, side: 1,
      since: 1974, conf: 'guess', border: 'ca', lift: 3.2, hill: 1.1,
      note: 'Surrey approach on the Lynden path' },
    { id: 'hwy1_lynden_sur_w', stage: 'lynden_vgh', mp: 33.5, side: -1,
      since: 1974, conf: 'guess', border: 'ca', lift: 3.2, hill: 1.1,
      note: 'Surrey approach return' }
  ];

  function weighSitesFor(stageId) {
    var out = [];
    for (var i = 0; i < WEIGH_SITES.length; i++) {
      if (WEIGH_SITES[i].stage === stageId) out.push(WEIGH_SITES[i]);
    }
    return out;
  }

  /** Every divided freeway should have at least one +side and one -side site. */
  function weighCoverage(stageId) {
    var sites = weighSitesFor(stageId);
    var pos = 0, neg = 0;
    for (var i = 0; i < sites.length; i++) {
      if ((sites[i].side || 1) > 0) pos++;
      else neg++;
    }
    return { n: sites.length, pos: pos, neg: neg };
  }

  /* ---- WHERE THE ROADSIDE IS ---------------------------------------------
   *
   * A STRIP is a stretch of road with a mix of the above beside it. Windows
   * are on each stage's own milepost scale, `mix` is what stands there, and
   * `since` gates the whole strip -- Avon Avenue was not a commercial strip in
   * 1955 and neither was Sunset Drive.
   *
   * Douglas named the SR-20 stretches specifically, so those are first and
   * they are the fullest. The rest follow the same pattern for every town the
   * routes pass through in Whatcom and Skagit.
   */
  var STRIPS = {
    skagit_sr20: [
      { id: 'skagit_farms', name: 'THE SKAGIT FLATS', lo: 52.0, hi: 54.2,
        since: 1950, density: 0.60,
        mix: ['produce_shed', 'dairy_farm', 'farm_stand', 'berry_farm'] },
      /* AVON AVENUE through Burlington: the busiest commercial strip on the
       * whole SR-20 leg, named by Douglas. */
      { id: 'avon', name: 'AVON AVENUE', lo: 56.9, hi: 59.2, since: 1962,
        density: 1.00,
        mix: ['fastfood', 'fuel', 'espresso', 'auto_shop', 'motel_strip',
              'mini_storage', 'fastfood', 'burger', 'supermarket',
              'pharmacy', 'tire_center'] },
      /* ---- THE I-5 FRONTAGE AT EXIT 230 ---------------------------------
       * Douglas: the gun shop and range near the fast-food pad at the exit,
       * "as they loop to ascend to get on I-5", and the cluster running down
       * to the car dealership on the west side of the freeway.
       *
       * This is the densest commercial ground on the whole SR-20 leg and it
       * is a completely different KIND of strip from Avon Avenue: freeway
       * frontage rather than main street, so the lots are bigger than the
       * buildings and everything faces the interchange rather than the road.
       * Highest density in the game, deliberately. */
      { id: 'burlington_i5', name: 'GEORGE HOPPER / EXIT 230',
        lo: 56.09, hi: 56.9, since: 1968, density: 1.00,
        mix: ['car_dealer', 'gun_range', 'fastfood', 'fuel', 'supermarket',
              'tire_center', 'espresso', 'mini_storage', 'motel_strip',
              'pharmacy', 'auto_shop', 'burger'] },
      /* THE TAME STRETCH between Sedro-Woolley and Burlington, westbound past
       * United General -- the fast-food pad, the independent burger joint,
       * the fuel stop, the espresso hut and the potato shed, in his words. */
      { id: 'sw_west', name: 'SR-20 WEST OF SEDRO-WOOLLEY',
        lo: 57.6, hi: 61.0, since: 1958, density: 0.92,
        mix: ['fastfood', 'burger', 'fuel', 'espresso', 'supermarket',
              'pharmacy', 'realtor_aframe', 'tire_center', 'produce_shed',
              'feed_store', 'auto_shop', 'farm_stand'] },
      /* Fidalgo forest → park approaches (still mainland-ish / Pass) */
      { id: 'fidalgo_forest', name: 'FIDALGO TOWARD THE PASS',
        lo: 43.5, hi: 47.5, since: 1950, density: 0.28,
        mix: ['farm_stand', 'fuel', 'feed_store'] },
      /* Deception Pass State Park corridor — CCC, day-use, sparse commerce */
      { id: 'pass_park', name: 'DECEPTION PASS STATE PARK',
        lo: 41.2, hi: 43.5, since: 1935, density: 0.40,
        mix: ['motel_strip', 'fuel', 'espresso', 'farm_stand'] },
      /* North Whidbey after the Pass — forest residential, island mundane */
      { id: 'whidbey_north_forest', name: 'NORTH WHIDBEY FOREST',
        lo: 38.5, hi: 41.2, since: 1955, density: 0.42,
        mix: ['farm_stand', 'realtor_aframe', 'mini_storage', 'feed_store'] },
      /* Cranberry / North Beach class — island residential with water peeks */
      { id: 'whidbey_cranberry', name: 'CRANBERRY / NORTH BEACH',
        lo: 37.0, hi: 38.5, since: 1960, density: 0.55,
        mix: ['realtor_aframe', 'espresso', 'fuel', 'motel_strip',
              'mini_storage'] },
      /* North Oak Harbor — civilian strip before Ault Field (not Pioneer core) */
      { id: 'oak_harbor_north', name: 'OAK HARBOR NORTH',
        lo: 35.5, hi: 37.5, since: 1958, density: 0.95,
        mix: ['fastfood', 'fuel', 'supermarket', 'pharmacy', 'burger',
              'auto_shop', 'motel_strip', 'espresso', 'tire_center',
              'mini_storage', 'strip_mall', 'car_dealer'] },
      /* Base-adjacent civilian: gate traffic, visitors, contractors */
      { id: 'ault_field_civilian', name: 'AULT FIELD ROAD CIVILIAN',
        lo: 34.8, hi: 35.6, since: 1950, density: 0.85,
        mix: ['fuel', 'fastfood', 'espresso', 'motel_strip', 'auto_shop',
              'tire_center', 'mini_storage', 'burger'] }
    ],
    nooksack_sr9: [
      { id: 'sr9_farms', name: 'THE SOUTH FORK VALLEY', lo: 61.0, hi: 70.0,
        since: 1950, density: 0.46,
        mix: ['dairy_farm', 'farm_stand', 'berry_farm'] },
      /* SEDRO-WOOLLEY. The window used to stop at MP 58 -- north of where the
       * SR-20 junction actually is -- so even a run that reached the end of
       * SR-9 passed no town at all. Widened to cover the approach AND the
       * junction, and given the fabric Douglas listed: the grocery, the
       * fast-food pad, the coffee, the tyre place. */
      { id: 'sedro', name: 'SEDRO-WOOLLEY', lo: 55.2, hi: 59.8, since: 1955,
        density: 0.86,
        mix: ['supermarket', 'fastfood', 'espresso', 'tire_center', 'fuel',
              'pharmacy', 'realtor_aframe', 'burger', 'auto_shop',
              'feed_store', 'mini_storage', 'produce_shed'] },
      { id: 'acme', name: 'ACME', lo: 70.5, hi: 72.5, since: 1950,
        density: 0.34, mix: ['fuel', 'farm_stand', 'espresso'] },
      { id: 'vanzandt', name: 'VAN ZANDT', lo: 76.5, hi: 78.5, since: 1950,
        density: 0.28, mix: ['farm_stand', 'fuel'] }
    ],
    baker_stjoe: [
      { id: 'nooksack_farms', name: 'THE VALLEY FLOOR', lo: 8.0, hi: 14.2,
        since: 1950, density: 0.50,
        mix: ['dairy_farm', 'berry_farm', 'farm_stand', 'feed_store'] },
      /* Barkley / E Sunset — all the stupid strip stuff before Ellis */
      /* East Sunset out to Britton — house fabric, Dewey drop, Gundie's */
      { id: 'east_sunset_britton', name: 'EAST SUNSET → BRITTON',
        lo: 0.50, hi: 2.90, since: 1955, density: 0.72,
        mix: ['fuel', 'espresso', 'auto_shop', 'mini_storage', 'burger',
              'supermarket', 'farm_stand'] },
      { id: 'barkley_strip', name: 'BARKLEY / SUNSET STRIP', lo: 0.05, hi: 0.50,
        since: 1968, density: 1.40,
        mix: ['bigbox', 'fastfood', 'fastfood', 'fuel', 'espresso',
              'strip_mall', 'pharmacy', 'bigbox', 'auto_shop', 'shop_cluster'] },
      /* West Sunset houses between I-5 and Ellis — light density; approach
       * streetwall + furniture own the story when last-mile is armed. */
      { id: 'west_sunset', name: 'WEST SUNSET HOUSES', lo: -0.38, hi: -0.02,
        since: 1950, density: 0.35,
        mix: ['townhouse_row', 'townhouse_row', 'shop_cluster',
              'auto_shop', 'espresso'] },
      /* Ellis Street short leg into medical district */
      { id: 'ellis_street', name: 'ELLIS STREET', lo: -0.56, hi: -0.38,
        since: 1920, density: 0.30,
        mix: ['medical_block', 'medical_block', 'suburban_office',
              'walkup_row'] },
      /* Squalicum Parkway — hospital approach (stage end ~-0.65) */
      /* RANK 2 BANDED. `lo` is the hospital end here, so u=0 is at the
       * campus and u=1 is back toward Ellis. Medical frontage packs against
       * the hospital and loosens as you get away from it, which is what a
       * medical district actually looks like -- the consulting suites and
       * the labs crowd the campus because that is where their referrals
       * are, and two blocks out it is ordinary offices again.
       *
       * Every kind below is already in this strip's own mix. The band
       * changes WHERE they fall, not WHAT exists, so nothing new appears on
       * a road Douglas has driven. */
      { id: 'squalicum_stjoe', name: 'SQUALICUM / ST JOSEPH', lo: -0.72, hi: -0.56,
        since: 1960, density: 0.28,
        mix: ['medical_block', 'medical_block', 'suburban_office'],
        bands: [
          { to: 0.45, mix: ['medical_block'] },
          { to: 1.00, mix: ['medical_block', 'suburban_office',
                            'suburban_office'] }
        ] },
      /* RANK 2 BANDED. Two miles of Sunset going east, and it genuinely
       * thins: the pad businesses give out somewhere past the Square and
       * what is left is the stuff that wants cheap land and a highway
       * frontage rather than passing trade. Same kinds, graded. */
      { id: 'sunset_fringe', name: 'SUNSET FRINGE', lo: 0.50, hi: 2.5, since: 1965,
        density: 0.85,
        mix: ['fastfood', 'fuel', 'espresso', 'auto_shop', 'mini_storage',
              'motel_strip', 'burger'],
        bands: [
          { to: 0.30, mix: ['fastfood', 'fuel', 'espresso', 'burger',
                            'fastfood'] },
          { to: 0.65, mix: ['fuel', 'espresso', 'auto_shop', 'motel_strip',
                            'burger'] },
          { to: 1.00, mix: ['mini_storage', 'auto_shop', 'fuel',
                            'motel_strip'] }
        ] },
      { id: 'nugents', name: "NUGENT'S CORNER", lo: 14.2, hi: 16.2,
        since: 1955, density: 0.44,
        mix: ['fuel', 'espresso', 'farm_stand', 'auto_shop'] },
      { id: 'deming', name: 'DEMING', lo: 20.4, hi: 21.5, since: 1955,
        density: 0.55,
        mix: ['fuel', 'espresso', 'burger', 'farm_stand', 'feed_store'] },
      /* Hilltop crest + approach from Kendall — denser so St Peter's and
       * Hilltop sit in continuous frontage rather than empty forest. */
      { id: 'hilltop', name: 'HILLTOP', lo: 21.4, hi: 22.0, since: 1955,
        density: 0.58,
        mix: ['fuel', 'espresso', 'burger', 'farm_stand'] },
      /* Zenderville = Kendall Corner house fabric next to Holy Smoke */
      { id: 'kendall', name: 'KENDALL / ZENDERVILLE', lo: 22.7, hi: 23.3,
        since: 1955, density: 0.78,
        mix: ['fuel', 'espresso', 'burger', 'auto_shop', 'motel_strip',
              'farm_stand', 'feed_store'] },
      { id: 'maplefalls', name: 'MAPLE FALLS', lo: 25.5, hi: 26.5,
        since: 1958, density: 0.55,
        mix: ['fuel', 'espresso', 'burger', 'farm_stand', 'auto_shop'] },
      /* Glacier proper: denser, ski-town fabric. Named landmarks (Graham's,
       * ski shop, North Fork, FS station, creeks) live in local_knowledge;
       * the strip fills the gaps so the frontage reads continuous. */
      { id: 'glacier', name: 'GLACIER', lo: 32.6, hi: 34.0, since: 1955,
        density: 0.74,
        mix: ['fuel', 'espresso', 'burger', 'motel_strip', 'auto_shop',
              'farm_stand'] },
      /* GWD communities just east of Glacier — recreational plats, not NF */
      { id: 'rim_snowline', name: 'RIM / SNOWLINE / SNOWATER',
        lo: 34.0, hi: 35.2, since: 1968, density: 0.55,
        mix: ['motel_strip', 'espresso', 'fuel', 'farm_stand'] },
      /* denser Bellingham approach already covered by sunset; Meridian fringe */
      { id: 'bellingham_fringe', name: 'BELLINGHAM FRINGE',
        lo: 2.5, hi: 5.5, since: 1965, density: 0.78,
        mix: ['fuel', 'espresso', 'auto_shop', 'mini_storage', 'burger',
              'supermarket'] }
    ],
    everson_north: [
      { id: 'everson_farms', name: 'THE DAIRY FLATS', lo: 80.0, hi: 84.0,
        since: 1950, density: 0.58,
        mix: ['dairy_farm', 'berry_farm', 'farm_stand', 'dairy_farm'] },
      { id: 'everson', name: 'EVERSON', lo: 84.0, hi: 86.5, since: 1955,
        density: 0.55,
        mix: ['fuel', 'espresso', 'feed_store', 'produce_shed', 'auto_shop',
              'burger'] },
      { id: 'nooksackcity', name: 'NOOKSACK', lo: 87.0, hi: 88.6,
        since: 1955, density: 0.36,
        mix: ['fuel', 'farm_stand', 'espresso'] }
    ],
    sumas_north: [
      { id: 'sumas', name: 'SUMAS', lo: 95.0, hi: 98.0, since: 1955,
        density: 0.48,
        mix: ['fuel', 'espresso', 'auto_shop', 'motel_strip', 'feed_store'] }
    ],
    lynden_west: [
      /* THE DAIRY FLATS either side of the town: this is the country the
       * cattle have been standing in since v1.99 with nothing to belong to. */
      { id: 'badger_farms', name: 'BADGER ROAD', lo: 0.0, hi: 4.0,
        since: 1950, density: 0.62,
        mix: ['dairy_farm', 'dairy_farm', 'berry_farm', 'farm_stand',
              'feed_store'] },
      /* LYNDEN. A dairy town, so the creamery and its silos are the skyline,
       * and the strip is feed, produce and coffee rather than freeway food. */
      { id: 'lynden', name: 'LYNDEN', lo: 4.0, hi: 7.5, since: 1955,
        density: 0.70,
        mix: ['creamery', 'feed_store', 'produce_shed', 'espresso', 'fuel',
              'burger', 'auto_shop', 'farm_stand'] },
      { id: 'lynden_west_farms', name: 'WEST OF LYNDEN', lo: 7.5, hi: 12.0,
        since: 1950, density: 0.55,
        mix: ['dairy_farm', 'berry_farm', 'dairy_farm', 'farm_stand'] }
    ],
    axton_west: [
      { id: 'axton_farms', name: 'AXTON ROAD', lo: 0.0, hi: 7.5,
        since: 1950, density: 0.56,
        mix: ['dairy_farm', 'berry_farm', 'farm_stand', 'feed_store'] },
      { id: 'ferndale', name: 'FERNDALE', lo: 7.5, hi: 11.0, since: 1962,
        density: 0.62,
        mix: ['fastfood', 'fuel', 'espresso', 'mini_storage', 'auto_shop',
              'produce_shed'] }
    ],
    polerd_west: [
      /* ---- POLE ROAD, CUSTER ---------------------------------------
       * SR-544 across the Custer flats: dairy country, and the stretch
       * Douglas asked for by name. The Pole Road dairy sits in this mix
       * -- see the long note above RS.dairy_pole_road for what is
       * documented and what is his testimony. Density is low because
       * these farms are genuinely far apart out here.
       *
       * PLACED BY KEY, AFTER SEEKING PAST `var STRIPS = {`. The first
       * attempt at this landed in CITIES instead, because `nooksack_sr9`
       * appears in both tables and a plain search finds the wrong one.
       * That is the third time this table has been edited into the wrong
       * object; the rule in ROADMAP.md exists for exactly this. */
      { id: 'polerd_custer', name: 'THE CUSTER FLATS', lo: 0.0, hi: 12.0,
        since: 1930, density: 0.30,
        mix: ['dairy_pole_road', 'dairy_farm', 'farm_stand', 'berry_farm'] },
      { id: 'polerd_farms', name: 'POLE ROAD', lo: 0.0, hi: 8.0,
        since: 1950, density: 0.54,
        mix: ['dairy_farm', 'berry_farm', 'farm_stand'] },
      { id: 'custer', name: 'CUSTER', lo: 8.0, hi: 11.0, since: 1958,
        density: 0.40,
        mix: ['fuel', 'espresso', 'farm_stand', 'feed_store'] }
    ],
    /* ---- MUNICIPAL STRIPS (GWD-style: city form + chamber / OSM fabric) -- */
    peacearch_vgh: [
      /* Freeway / suburban frontage — light only. Dense city fabric is Oak. */
      { id: 'blaine_peacearch', name: 'BLAINE / PEACE ARCH',
        lo: 0.0, hi: 4.0, since: 1960, density: 0.45,
        mix: ['fuel', 'motel_strip', 'espresso', 'fastfood'] },
      { id: 'white_rock', name: 'WHITE ROCK',
        lo: 6.0, hi: 12.0, since: 1965, density: 0.50,
        mix: ['espresso', 'fuel', 'motel_strip', 'burger'] },
      { id: 'south_surrey', name: 'SOUTH SURREY',
        lo: 14.0, hi: 26.0, since: 1985, density: 0.48,
        mix: ['fastfood', 'fuel', 'espresso', 'mini_storage'] },
      { id: 'richmond_99', name: 'RICHMOND 99',
        lo: 34.0, hi: 44.0, since: 1990, density: 0.55,
        mix: ['fastfood', 'fuel', 'espresso', 'car_dealer'] },
      /* THE VGH APPROACH — only city-driving band for Vancouver.
       * Bridge landing ~f=0.86 → campus ~f=0.985: dense fabric for the whole
       * manual Oak → 12th drive (km posts on this stage are 'along'). */
      { id: 'oak_bridge_landing', name: 'OAK STREET BRIDGE',
        lo: 42.0, hi: 46.5, since: 1957, density: 0.78,
        mix: ['midrise_apt', 'shop_cluster', 'espresso', 'pharmacy'] },
      { id: 'oak_vgh', name: 'OAK STREET TO VGH',
        lo: 46.0, hi: 54.0, since: 1960, density: 1.22,
        mix: ['medical_block', 'medical_block', 'midrise_apt', 'shop_cluster',
              'pharmacy', 'espresso', 'townhouse_row', 'medical_block',
              'midrise_apt', 'medical_block'] }
    ],
    fraser_vgh: [
      /* Hwy 1 corridor — exit silhouettes only until the shared VGH tail */
      { id: 'abbotsford_core', name: 'ABBOTSFORD',
        lo: 0.0, hi: 12.0, since: 1970, density: 0.55,
        mix: ['fastfood', 'fuel', 'espresso', 'motel_strip'] },
      { id: 'langley_fraser', name: 'LANGLEY',
        lo: 28.0, hi: 40.0, since: 1980, density: 0.48,
        mix: ['fastfood', 'fuel', 'espresso'] },
      { id: 'surrey_fraser', name: 'SURREY',
        lo: 48.0, hi: 65.0, since: 1990, density: 0.50,
        mix: ['fastfood', 'fuel', 'espresso', 'mini_storage'] },
      { id: 'burnaby_fraser', name: 'BURNABY',
        lo: 90.0, hi: 105.0, since: 1975, density: 0.52,
        mix: ['fastfood', 'fuel', 'espresso'] },
      { id: 'fraser_vgh_tail', name: 'VGH APPROACH',
        lo: 108.0, hi: 120.0, since: 1960, density: 1.10,
        mix: ['medical_block', 'medical_block', 'midrise_apt', 'shop_cluster',
              'pharmacy', 'espresso', 'medical_block'] }
    ],
    lynden_vgh: [
      { id: 'lynden_start', name: 'LYNDEN',
        lo: 0.0, hi: 10.0, since: 1955, density: 0.68,
        mix: ['creamery', 'feed_store', 'produce_shed', 'espresso', 'fuel',
              'burger', 'farm_stand'] },
      { id: 'aldergrove', name: 'ALDERGROVE',
        lo: 12.0, hi: 22.0, since: 1975, density: 0.50,
        mix: ['fuel', 'espresso', 'farm_stand'] },
      { id: 'langley_guide', name: 'LANGLEY',
        lo: 28.0, hi: 42.0, since: 1980, density: 0.48,
        mix: ['fastfood', 'fuel', 'espresso'] },
      { id: 'surrey_guide', name: 'SURREY',
        lo: 48.0, hi: 70.0, since: 1990, density: 0.50,
        mix: ['fastfood', 'fuel', 'espresso'] },
      { id: 'lynden_vgh_tail', name: 'VGH APPROACH',
        lo: 112.0, hi: 125.0, since: 1960, density: 1.10,
        mix: ['medical_block', 'medical_block', 'midrise_apt', 'shop_cluster',
              'pharmacy', 'espresso', 'medical_block'] }
    ],
    lynden_sr546: [
      { id: 'badger_lynden', name: 'BADGER TO LYNDEN',
        lo: 0.0, hi: 8.0, since: 1950, density: 0.55,
        mix: ['dairy_farm', 'berry_farm', 'farm_stand', 'feed_store'] }
    ],
    kendall_sr547: [
      { id: 'kendall_547', name: 'KENDALL',
        lo: 0.0, hi: 1.5, since: 1955, density: 0.50,
        mix: ['fuel', 'espresso', 'farm_stand', 'motel_strip'] },
      { id: 'peaceful_valley', name: 'PEACEFUL VALLEY',
        lo: 2.0, hi: 5.0, since: 1968, density: 0.42,
        mix: ['fuel', 'espresso', 'farm_stand'] },
      { id: 'sumas_approach', name: 'SUMAS APPROACH',
        lo: 8.5, hi: 11.0, since: 1955, density: 0.55,
        mix: ['fuel', 'espresso', 'motel_strip', 'feed_store', 'auto_shop',
              'burger'] }
    ],
    sumas_abbotsford: [
      { id: 'sumas_cherry', name: 'SUMAS  CHERRY STREET',
        lo: 0.0, hi: 3.5, since: 1955, density: 0.70,
        mix: ['fuel', 'espresso', 'supermarket', 'motel_strip', 'feed_store',
              'burger', 'auto_shop'] },
      { id: 'huntingdon', name: 'HUNTINGDON',
        lo: 3.5, hi: 8.0, since: 1960, density: 0.45,
        mix: ['fuel', 'farm_stand', 'espresso'] },
      { id: 'abbotsford_marshall', name: 'ABBOTSFORD',
        lo: 12.0, hi: 16.0, since: 1975, density: 0.82,
        mix: ['fastfood', 'fuel', 'supermarket', 'pharmacy', 'espresso',
              'car_dealer', 'motel_strip', 'tire_center'] }
    ],
    guide_sr539: [
      /* Bellis Fair / Meridian south — mall out-parcels before Cordata belt */
      { id: 'guide_bellis', name: 'BELLIS FAIR',
        lo: 0.0, hi: 1.2, since: 1988, density: 0.96,
        mix: ['fastfood', 'fastfood', 'burger', 'burger', 'fuel', 'bigbox',
              'pharmacy', 'espresso', 'car_dealer'] },
      /* Cordata / Meridian big-box belt — Walmart cluster + late WinCo */
      { id: 'guide_cordata', name: 'GUIDE  CORDATA',
        lo: 1.0, hi: 4.0, since: 1990, density: 0.94,
        mix: ['fastfood', 'fastfood', 'fuel', 'supermarket', 'bigbox',
              'car_dealer', 'pharmacy', 'espresso', 'tire_center',
              'mini_storage'] },
      { id: 'guide_farms', name: 'GUIDE DAIRY',
        lo: 4.0, hi: 14.0, since: 1950, density: 0.58,
        mix: ['dairy_farm', 'berry_farm', 'farm_stand', 'feed_store',
              'produce_shed'] },
      { id: 'guide_lynden', name: 'LYNDEN  GUIDE',
        lo: 14.0, hi: 18.0, since: 1960, density: 0.72,
        mix: ['creamery', 'feed_store', 'espresso', 'fuel', 'burger',
              'supermarket', 'auto_shop'] }
    ],
    i5_north_peacearch: [
      { id: 'bham_i5n', name: 'BELLINGHAM I-5',
        lo: 250.0, hi: 258.0, since: 1965, density: 0.80,
        mix: ['fastfood', 'fuel', 'motel_strip', 'car_dealer', 'espresso',
              'tire_center'] },
      { id: 'ferndale_i5', name: 'FERNDALE',
        lo: 260.0, hi: 264.0, since: 1970, density: 0.72,
        mix: ['fastfood', 'fuel', 'supermarket', 'espresso', 'auto_shop',
              'mini_storage'] },
      { id: 'blaine_i5', name: 'BLAINE',
        lo: 272.0, hi: 276.0, since: 1960, density: 0.65,
        mix: ['fuel', 'motel_strip', 'fastfood', 'espresso', 'auto_shop'] }
    ],
    point_roberts_vgh: [
      { id: 'pt_roberts', name: 'POINT ROBERTS',
        lo: 0.0, hi: 6.0, since: 1965, density: 0.48,
        mix: ['fuel', 'espresso', 'motel_strip', 'farm_stand', 'burger'] },
      { id: 'tsawwassen', name: 'TSAWWASSEN',
        lo: 8.0, hi: 18.0, since: 1980, density: 0.70,
        mix: ['fuel', 'espresso', 'supermarket', 'pharmacy', 'fastfood'] },
      { id: 'richmond_17', name: 'RICHMOND  17',
        lo: 22.0, hi: 40.0, since: 1990, density: 0.85,
        mix: ['fastfood', 'fuel', 'supermarket', 'pharmacy', 'car_dealer',
              'espresso'] }
    ],
    silverlake_rd: [
      { id: 'silverlake', name: 'SILVER LAKE',
        lo: 0.0, hi: 5.0, since: 1960, density: 0.35,
        mix: ['farm_stand', 'espresso', 'fuel'] }
    ],
    southpass_rd: [
      { id: 'southpass', name: 'SOUTH PASS',
        lo: 0.0, hi: 8.0, since: 1955, density: 0.30,
        mix: ['farm_stand', 'fuel', 'dairy_farm'] }
    ],
    /* High FS spurs — sparse; landmark places carry the mountain tell */
    hannegan_rd: [
      /* Strip id keeps short minimap energy; formal road is Hannegan Pass Road */
      { id: 'hannegan_high', name: 'HANNEGAN HIGH',
        lo: 0.0, hi: 6.0, since: 1950, density: 0.12,
        mix: ['farm_stand'] }
    ],
    church_mtn_rd: [
      { id: 'church_high', name: 'CHURCH MTN',
        lo: 0.0, hi: 1.0, since: 1950, density: 0.10,
        mix: ['farm_stand'] }
    ],
    harborview_i5: [
      /* Exit frontages only mid-corridor — not full cities. */
      { id: 'burlington_frontage', name: 'BURLINGTON  EXIT 230',
        lo: 229.4, hi: 231.2, since: 1968, density: 0.80,
        mix: ['car_dealer', 'gun_range', 'fastfood', 'fuel', 'motel_strip',
              'espresso'] },
      /* Mount Vernon — county-seat frontage both sides of Exit 226 / 227.
       * Dense enough to read from a helo in the valley; not a full rebuild. */
      { id: 'mountvernon_i5', name: 'MOUNT VERNON  EXIT 226',
        lo: 225.0, hi: 228.0, since: 1965, density: 0.92,
        mix: ['fastfood', 'fuel', 'car_dealer', 'espresso', 'motel_strip',
              'pharmacy', 'medical_block', 'supermarket', 'strip_mall',
              'shop_cluster', 'suburban_office'] },
      { id: 'mountvernon_college', name: 'COLLEGE WAY / MV',
        lo: 226.8, hi: 228.2, since: 1970, density: 0.80,
        mix: ['medical_block', 'suburban_office', 'pharmacy', 'espresso',
              'midrise_apt', 'fuel'] },
      /* Marysville / Quil Ceda Exit 199–200 — THE PIE PLACE lives in places;
       * strip densifies every fast-food pad Douglas asked for near I-5. */
      { id: 'marysville_i5', name: 'MARYSVILLE  I-5',
        lo: 198.3, hi: 201.2, since: 1970, density: 0.98,
        mix: ['fastfood', 'fastfood', 'fastfood', 'burger', 'fuel', 'fuel',
              'espresso', 'motel_strip', 'pharmacy', 'car_dealer',
              'tire_center', 'supermarket'] },
      /* WEST side Exit 200 — power center: outdoor mega-box + strip malls +
       * outparcels (Cabela's / Quil Ceda Village class, archetype only). */
      { id: 'quil_ceda_power', name: 'QUIL CEDA  POWER CENTER W',
        lo: 199.55, hi: 201.05, since: 1995, density: 1.35,
        mix: ['outdoor_box', 'bigbox', 'strip_mall', 'strip_mall',
              'fastfood', 'fastfood', 'fuel', 'espresso', 'tire_center',
              'motel_strip', 'shop_cluster', 'car_dealer', 'pharmacy'] },
      { id: 'quil_ceda_frontage', name: 'QUIL CEDA  EXIT 200',
        lo: 199.4, hi: 200.6, since: 1990, density: 1.05,
        mix: ['fastfood', 'fastfood', 'fuel', 'bigbox', 'outdoor_box',
              'strip_mall', 'espresso', 'car_dealer', 'motel_strip'] },
      /* Bow Hill / Exit 236 — Skagit casino resort west of I-5 */
      { id: 'bow_hill_casino', name: 'BOW HILL  EXIT 236',
        lo: 235.2, hi: 237.0, since: 1995, density: 0.85,
        mix: ['outdoor_box', 'fastfood', 'fuel', 'motel_strip', 'espresso',
              'shop_cluster', 'bigbox'] },
      /* Everett through Northgate: continuous moderate→urban, not empty until 168 */
      { id: 'everett_i5', name: 'EVERETT  I-5',
        lo: 189.5, hi: 196.5, since: 1960, density: 1.05,
        mix: ['fastfood', 'fastfood', 'fuel', 'fuel', 'motel_strip', 'espresso',
              'bigbox', 'strip_mall', 'car_dealer', 'shop_cluster', 'pharmacy',
              'tire_center', 'suburban_office'] },
      { id: 'smokey_point', name: 'SMOKEY POINT / 531',
        lo: 205.0, hi: 209.5, since: 1980, density: 0.78,
        mix: ['fastfood', 'fuel', 'bigbox', 'motel_strip', 'espresso',
              'strip_mall', 'car_dealer'] },
      { id: 'lynnwood_i5', name: 'LYNNWOOD / ALDERWOOD',
        lo: 178.0, hi: 184.5, since: 1975, density: 1.08,
        mix: ['fastfood', 'fastfood', 'fuel', 'espresso', 'car_dealer',
              'bigbox', 'strip_mall', 'shop_cluster', 'pharmacy', 'motel_strip',
              'suburban_office', 'tire_center'] },
      { id: 'northgate_i5', name: 'NORTHGATE  MALL',
        lo: 172.5, hi: 177.5, since: 1950, density: 1.22,
        mix: ['bigbox', 'strip_mall', 'strip_mall', 'fastfood', 'fastfood',
              'fuel', 'espresso', 'shop_cluster', 'car_dealer', 'pharmacy',
              'midrise_apt', 'suburban_office', 'motel_strip'] },
      { id: 'north_seattle_i5', name: 'NORTH SEATTLE  URBAN',
        lo: 168.0, hi: 172.8, since: 1955, density: 1.15,
        mix: ['midrise_apt', 'shop_cluster', 'medical_block', 'walkup_row',
              'pharmacy', 'espresso', 'suburban_office', 'strip_mall'] },
      /* THE HARBORVIEW APPROACH — only city-driving band for Seattle.
       * Exit gore ~166.5 → campus ~165.0: cover the whole manual street run. */
      { id: 'first_hill', name: 'JAMES ST / FIRST HILL',
        lo: 164.7, hi: 166.7, since: 1930, density: 1.28,
        mix: ['medical_block', 'medical_block', 'midrise_apt', 'townhouse_row',
              'pharmacy', 'espresso', 'shop_cluster', 'medical_block',
              'medical_block', 'midrise_apt'] }
    ]
  };

  /** The strip covering this milepost, or null. */
  function stripAt(stageId, mp) {
    var list = STRIPS[stageId];
    if (!list) return null;
    for (var i = 0; i < list.length; i++) {
      if (mp >= list[i].lo && mp <= list[i].hi) return list[i];
    }
    return null;
  }

  /* =========================================================================
   * THE ROADSIDE PRECEDENCE LADDER  (v7.07)
   * =========================================================================
   *
   * Douglas asked for the urban layout to be "a ranked hierarchy" rather than
   * a lottery, and the reason it has to be RANKED and not merely re-weighted
   * is a collision that was already in the build.
   *
   * MEASURED, before writing any of this: the renderer walks a 92 m cadence
   * and draws a strip pad at every step that passes the density roll. Of the
   * 8,425 cadence points across every stage that has both a strip table and a
   * named-place file, 304 of them stand within 40 m of a place that is NAMED,
   * DATED AND SOURCED in local_knowledge.json. The lottery had no idea those
   * places existed. It could and did put an invented fuel pad on ground that
   * the record says is Jerns Funeral Chapel, or St Sophia, or the K-Mart.
   *
   * That is the same failure GEODATA_PROVENANCE was written to stop, just in
   * a different medium: an INFERENCE quietly overwriting a RECORD. So the fix
   * takes the same shape as the provenance ranks, deliberately, because
   * Douglas already reasons in those and a second unrelated scheme would be
   * one more thing to remember.
   *
   *   RANK 1  FIXED   a named, dated, sourced place. Surveyed ground.
   *                   NEVER displaced, and it CLAIMS a footprint the lower
   *                   ranks must yield to. This is `local_knowledge.json`
   *                   reaching the roadside, which it previously did not.
   *
   *   RANK 2  BAND    a graded gradient declared by the strip itself: what
   *                   stands at the near end differs from the far end,
   *                   because a hospital approach really does thicken into
   *                   medical frontage and a town really does thin into
   *                   farm. Deterministic on position, not on the dice.
   *
   *   RANK 3  MIX     the flat uniform draw. Still the honest answer where
   *                   nobody has said anything more specific, which is most
   *                   of the map.
   *
   * HIGHER RANK WINS OUTRIGHT. A band never overwrites a named place and the
   * mix never overwrites a band. That direction is the whole point: the more
   * evidence something has behind it, the less the dice may touch it.
   *
   * AND IT IS ADDITIVE BY CONSTRUCTION. A strip with no `bands` key behaves
   * exactly as it did -- `roadsideKindAt` falls straight through to the same
   * draw, from the same hash, with the same arguments. Nothing that stands on
   * the map today moves unless a named place was standing there already, and
   * in that case it should never have been drawn in the first place.
   */
  var ROADSIDE_RANK = { FIXED: 1, BAND: 2, MIX: 3 };

  /* RANK 1. Does a named place already own the ground at `s`, this year?
   *
   * The claim radius is the place's OWN footprint plus a margin, not a
   * constant -- the same reasoning as the setback in the placer, where a flat
   * 16 m centred a hundred-metre dairy on the carriageway. A funeral chapel
   * claims a chapel's worth of frontage; a fruit stand claims a stand's.
   *
   * Era-gated, because the ground is only claimed while the building is on
   * it: a 1955 run past the Sunset Square pads should find the lottery free to
   * put ordinary fringe there, since the shopping centre is not built yet. */
  function namedClaimAt(places, s, year) {
    if (!places) return null;
    for (var i = 0; i < places.length; i++) {
      var P = places[i];
      if (P.s == null) continue;
      if (P.open != null && year < P.open) continue;
      if (P.close != null && year > P.close) continue;
      var reach = 14 + global.AidCity.footprintOf(P.archetype || '') * 0.5;
      if (reach < 26) reach = 26;
      if (Math.abs(P.s - s) < reach) return P;
    }
    return null;
  }

  /* RANK 2 then RANK 3. The kind that stands at this milepost.
   *
   * `u` is how far through the strip window we are, 0 at `lo` and 1 at `hi`.
   * A strip may declare `bands: [{ to: 0.35, mix: [...] }, ...]`, read in
   * order, first `to` that is not yet passed wins. The strip author picks
   * which end is which, because only they know whether `lo` is the town end
   * or the country end -- inferring it from the numbers would be a guess that
   * looks like a rule.
   *
   * Same hash, same call signature as before, so a banded strip and an
   * unbanded one draw from the identical stream. */
  function roadsideKindAt(strip, mp, sm) {
    var pool = strip.mix, rank = ROADSIDE_RANK.MIX;
    if (strip.bands && strip.bands.length) {
      var span = (strip.hi - strip.lo) || 1;
      var u = (mp - strip.lo) / span;
      if (u < 0) u = 0; else if (u > 1) u = 1;
      for (var b = 0; b < strip.bands.length; b++) {
        if (u <= strip.bands[b].to || b === strip.bands.length - 1) {
          if (strip.bands[b].mix && strip.bands[b].mix.length) {
            pool = strip.bands[b].mix;
            rank = ROADSIDE_RANK.BAND;
          }
          break;
        }
      }
    }
    var d = hash01(Math.round(sm), 1, 9);
    return { kind: pool[Math.floor(d * pool.length) % pool.length], rank: rank };
  }

  /** Build one roadside archetype. Returns false if the kind is unknown. */
  function roadside(B, kind, x, z, r, era) {
    var fn = RS[kind];
    if (!fn) return false;
    /* the era reaches the archetype, because several of them are successions
     * rather than fixed buildings -- the grocery is rebuilt bigger in the
     * nineties and the pharmacy does not exist before about 1997 */
    fn(B, x, z, r, era);
    return true;
  }

  /* =========================================================================
   * THE AMBULANCE ENTRANCE
   * =========================================================================
   *
   * The end of every run in this game, and until now it was a milepost in open
   * ground with a message printed over it.
   *
   * What you are actually driving to is very specific and it is the same at
   * every hospital on this route: a canopy over a short apron off the street,
   * deep enough for two rigs nose to tail, with the doors under it and a
   * lit sign on the fascia reading EMERGENCY. You come off the public street,
   * under the canopy, and stop. That is the shape, and it is what makes an
   * arrival feel like an arrival rather than a fade to a score screen.
   *
   * Around it: the hospital itself, which for the big ones is a tower on a
   * wide podium with a helipad on the roof, and for the district ones is a
   * long low block; a multi-storey car park, because they all have one; and
   * the covered walkway between them.
   *
   * ARCHETYPE ONLY. No name board, no crest, no colour that belongs to
   * anybody. The word EMERGENCY on a canopy fascia is a regulatory
   * requirement rather than a brand, and it is the one piece of lettering the
   * standing rule has always allowed -- the same reasoning that puts speed
   * limits on the signs.
   */
  function hospital(B, x, z, spec, year) {
    var major = spec.campus === 'major';

    if (major) {
      /* the podium: wide, low, and it holds the whole block */
      B.wall.box(x + 46, 0, z + 30, x + 46, 15, z + 30, 62, 78);
      B.glass.box(x + 46, 1.2, z + 30, x + 46, 13.5, z + 30, 62.4, 78.4);
      /* the ward tower on top of it -- hospitals of this size all grew one,
       * and most of them grew it between the 1960s and the 1980s */
      if (year >= 1962) {
        var th = year >= 1985 ? 58 : 40;
        B.wall.box(x + 52, 15, z + 34, x + 52, 15 + th, z + 34, 34, 46);
        B.glass.box(x + 52, 16, z + 34, x + 52, 14 + th, z + 34, 34.4, 46.4);
        B.trim.box(x + 52, 15 + th, z + 34, x + 52, 16.4 + th, z + 34, 35, 47);
        /* THE HELIPAD, on the roof, with its perimeter lights and the big
         * circle. Only where the aircraft actually go. */
        if (spec.helipad && year >= 1975) {
          B.trim.box(x + 52, 16.4 + th, z + 34, x + 52, 17.2 + th, z + 34,
                     22, 22);
          B.roof.box(x + 52, 17.2 + th, z + 34, x + 52, 17.4 + th, z + 34,
                     17, 17);
          for (var lp = 0; lp < 8; lp++) {
            var a = (lp / 8) * 6.2832;
            B.trim.box(x + 52 + Math.cos(a) * 11, 17.2 + th,
                       z + 34 + Math.sin(a) * 11,
                       x + 52 + Math.cos(a) * 11, 17.9 + th,
                       z + 34 + Math.sin(a) * 11, 0.35, 0.35);
          }
        }
      }
      /* the car park, and the covered link across to it */
      carPark(B, x - 34, z + 26, 44, 58, 6);
      B.roof.box(x + 4, 5.4, z + 28, x + 4, 5.8, z + 28, 34, 5.0);
      for (var lk = -1; lk <= 1; lk += 2) {
        B.trim.box(x + 4 + lk * 15, 0, z + 28, x + 4 + lk * 15, 5.4, z + 28,
                   0.3, 0.3);
      }
    } else {
      /* a district hospital: a long low block, two or three storeys, and a
       * flat car park rather than a deck */
      B.wall.box(x + 34, 0, z + 22, x + 34, 11, z + 22, 40, 62);
      B.glass.box(x + 34, 1.0, z + 22, x + 34, 9.8, z + 22, 40.4, 62.4);
      B.trim.box(x + 34, 11, z + 22, x + 34, 12.0, z + 22, 41, 63);
      if (spec.helipad && year >= 1985) {
        /* a ground-level pad on the apron, which is what a small hospital has */
        B.roof.box(x + 34, 0.04, z - 26, x + 34, 0.10, z - 26, 20, 20);
      }
      B.asphalt.box(x - 20, -0.04, z + 20, x - 20, 0.02, z + 20, 40, 60);
    }

    /* ---- THE CANOPY ------------------------------------------------------
     * Off the street, deep enough for two rigs, doors underneath, EMERGENCY
     * on the fascia. This is the thing you are driving at. */
    B.roof.box(x + 12, 5.0, z, x + 12, 5.9, z, 20, 15);
    B.trim.box(x + 12, 4.4, z, x + 12, 5.0, z, 20.6, 15.6);   // the fascia
    for (var c = -1; c <= 1; c += 2) {
      for (var e2 = -1; e2 <= 1; e2 += 2) {
        B.trim.box(x + 12 + c * 8.5, 0, z + e2 * 6.4,
                   x + 12 + c * 8.5, 4.4, z + e2 * 6.4, 0.6, 0.6);
      }
    }
    /* the doors, and the glazed wall they sit in */
    B.glass.box(x + 22, 0.2, z, x + 22, 4.2, z, 0.3, 12);
    /* the apron itself, running out to the street */
    B.asphalt.box(x + 8, -0.04, z, x + 8, 0.02, z, 30, 17);
    /* the kerb that separates it from the public lane */
    B.trim.box(x - 7, 0, z + 8.6, x - 7, 0.16, z + 8.6, 2.0, 0.35);
    B.trim.box(x - 7, 0, z - 8.6, x - 7, 0.16, z - 8.6, 2.0, 0.35);
  }

  /* ---- CITY STREET FURNITURE ---------------------------------------------
   *
   * What makes the last mile read as a street rather than a road: kerbs and
   * footways either side, a signal at every intersection with its mast arm
   * over the carriageway, a painted crosswalk, streetlights, and cars parked
   * along the kerb.
   *
   * The signals are era-gated in FORM as well as presence: before about 1960
   * a signal on this coast is a small body hung on a span WIRE across the
   * junction; after it, a mast arm out over the lanes. That difference is
   * very legible from the driving seat and it is free.
   */
  function streetBlock(B, x, z, halfW, year, isJunction, r) {
    /* Kerbs / footways. NO stick streetlights — those long thin world-axis
     * arms sat in the lanes on curved last miles (v6.36). Lighting is
     * rebuildLamps() cobras only. Last-mile approaches draw kerbs via put()
     * in render3d and do not call this helper. Signals below stay for any
     * straight-axis caller + harness form check (era: span wire vs mast). */
    for (var s = -1; s <= 1; s += 2) {
      B.trim.box(x + s * halfW, 0, z, x + s * halfW, 0.16, z, 0.30, 30);
      B.trim.box(x + s * (halfW + 1.9), 0.05, z,
                 x + s * (halfW + 1.9), 0.17, z, 3.4, 30);
    }
    if (!isJunction) return;
    /* THE CROSSWALK: a ladder of bars across the carriageway */
    for (var b = -3; b <= 3; b++) {
      B.roof.box(x + b * (halfW / 3.6), 0.02, z - 6.5,
                 x + b * (halfW / 3.6), 0.05, z - 6.5, 0.45, 3.0);
    }
    /* THE SIGNAL — form is era-correct; placement is world-axis so last-mile
     * must not call this (see render3d approach loop). */
    for (var q = -1; q <= 1; q += 2) {
      var px = x + q * (halfW + 1.0);
      B.trim.box(px, 0, z + 7, px, 6.6, z + 7, 0.26, 0.26);
      if (year >= 1960) {
        /* mast arm out over the lanes, with heads hung from it */
        B.trim.box(px, 6.6, z + 7, x - q * halfW * 0.35, 6.6, z + 7,
                   0.18, 0.18);
        for (var hI = 0; hI < 2; hI++) {
          var hx = px - q * (halfW * 0.45 + hI * halfW * 0.5);
          B.wall.box(hx, 5.6, z + 7, hx, 6.5, z + 7, 0.34, 0.30);
        }
      } else {
        /* a span wire across, with one small body hanging in the middle */
        B.trim.box(px, 6.2, z + 7, x - q * (halfW + 1.0), 6.2, z + 7,
                   0.07, 0.07);
        B.wall.box(x, 5.4, z + 7, x, 6.2, z + 7, 0.30, 0.26);
      }
    }
  }

  /** Cars parked along a kerb. `n` per side, spaced like real bays. */
  function parkedCars(B, x, z, halfW, n, r) {
    for (var s = -1; s <= 1; s += 2) {
      for (var i = 0; i < n; i++) {
        var rr = hash01(x | 0, z | 0, i * 7 + (s > 0 ? 3 : 11));
        if (rr < 0.30) continue;              // gaps, or it reads as a wall
        var cz = z - 12 + i * 6.2;
        var cx = x + s * (halfW - 1.05);
        B.metal.box(cx, 0.30, cz, cx, 1.30, cz, 1.75, 4.3);
        B.glass.box(cx, 1.30, cz - 0.2, cx, 1.72, cz - 0.2, 1.60, 2.1);
      }
    }
  }

  /* =========================================================================
   * PEDESTRIAN CROSSINGS — only where they really are
   * =========================================================================
   *
   * Douglas: "we should add the fancy pedestrian crosswalks with the signaling
   * to certain SR's in wa state and the canadian analogues, but only where
   * they really really are in real life."
   *
   * That last clause decided the whole method, and it is the same one that
   * produced the roundabouts: FETCH, do not guess. tools/geo/fetch_crossings.py
   * pulls `highway=crossing` and its control tags along each corridor and
   * build_crossings.py projects them onto our own centreline.
   *
   * WHAT THE DATA ACTUALLY SAYS, and it is worth stating plainly because it is
   * not what either of us expected:
   *
   *     signalised   588        marked   427
   *     unmarked     348        RRFB       1
   *
   * across seven corridors. The rapid-flash beacons Douglas is picturing are
   * essentially NOT MAPPED on these routes -- one instance, on BC-99. So the
   * game gets exactly that one, and no others, because inventing beacons on a
   * rural state highway is the milepost mistake wearing a hi-vis vest.
   *
   * The machinery below handles more than the data currently supports,
   * deliberately. The day a corridor is resurveyed -- or Douglas names one
   * from his own knowledge, the way he named Nugent's Corner -- it appears
   * with no code change.
   *
   * THE ERA GATING is about the DEVICES and every date is public record:
   *   1960s  overhead amber flasher; the BC half-signal
   *   1997   in-pavement lights (Kirkland WA was the first city in the country)
   *   2000s  countdown pedestrian heads
   *   2008   RRFB -- FHWA interim approval
   *   2009   PHB / HAWK into the MUTCD
   *
   * An unmarked crossing is drawn as NOTHING, because that is what one is.
   */
  function crossing(B, x, z, halfW, spec, year, isBC) {
    var kind = spec.kind;
    if (kind === 'unmarked') return false;

    /* ---- THE PAINT ------------------------------------------------------
     * Two parallel lines was the standard everywhere until the high-visibility
     * ladder and continental patterns came in through the 1990s and 2000s. The
     * change is very legible from a windscreen and it costs one branch. */
    var ladder = year >= 1995;
    if (ladder) {
      for (var b = -4; b <= 4; b++) {
        B.roof.box(x + b * (halfW / 4.6), 0.02, z,
                   x + b * (halfW / 4.6), 0.05, z, 0.42, 3.2);
      }
    } else {
      for (var e = -1; e <= 1; e += 2) {
        B.roof.box(x, 0.02, z + e * 1.5, x, 0.05, z + e * 1.5,
                   halfW * 2, 0.30);
      }
    }

    /* the stop bar ahead of it, on anything controlled */
    if (kind === 'signal' || kind === 'rrfb' || kind === 'hawk') {
      B.roof.box(x, 0.02, z + 4.6, x, 0.05, z + 4.6, halfW * 2, 0.50);
    }

    /* ---- THE POSTS AND WHAT IS ON THEM ---------------------------------- */
    for (var q = -1; q <= 1; q += 2) {
      var px = x + q * (halfW + 1.0);
      var mastH = 6.4;
      B.trim.box(px, 0, z, px, mastH, z, 0.24, 0.24);

      if (kind === 'signal') {
        /* A SIGNALISED CROSSING. Before about 1960 the head hangs on a span
         * wire; after it, a mast arm reaches out over the lanes -- the same
         * distinction streetBlock() draws, and for the same reason. */
        if (year >= 1960) {
          B.trim.box(px, mastH, z, x - q * halfW * 0.35, mastH, z, 0.17, 0.17);
          B.wall.box(px - q * halfW * 0.45, mastH - 1.05, z,
                     px - q * halfW * 0.45, mastH - 0.15, z, 0.34, 0.30);
        } else {
          B.trim.box(px, 6.0, z, x - q * (halfW + 1.0), 6.0, z, 0.06, 0.06);
          if (q < 0) B.wall.box(x, 5.2, z, x, 6.0, z, 0.30, 0.26);
        }
        /* THE PEDESTRIAN HEAD, on the far post, facing the crossing. A
         * countdown head is taller than the old two-lens one -- that is the
         * 2000s tell and it is one number. */
        var pedH = year >= 2005 ? 0.62 : 0.44;
        B.wall.box(px, 2.9, z, px, 2.9 + pedH, z, 0.30, 0.26);
        /* the push button and its sign */
        if (spec.button) {
          B.trim.box(px, 1.05, z, px, 1.30, z, 0.14, 0.10);
        }
      } else if (kind === 'rrfb') {
        /* THE RRFB. A rectangular yellow bar either side of the sign, mounted
         * BELOW it, which is what distinguishes it at a glance from every
         * other beacon. Post-mounted and low, not overhead. */
        B.wall.box(px, 2.5, z, px, 3.4, z, 0.05, 0.72);      // the sign blade
        B.roof.box(px - q * 0.34, 2.25, z, px - q * 0.34, 2.45, z, 0.06, 0.34);
        B.roof.box(px + q * 0.34, 2.25, z, px + q * 0.34, 2.45, z, 0.06, 0.34);
        if (spec.button) B.trim.box(px, 1.05, z, px, 1.30, z, 0.14, 0.10);
      } else if (kind === 'hawk') {
        /* THE HAWK. Two red over one yellow in a triangle on a mast arm, and
         * DARK until it is called -- which is why it is drawn unlit. */
        B.trim.box(px, mastH, z, x, mastH, z, 0.18, 0.18);
        B.wall.box(x - q * 0.30, mastH - 1.30, z, x - q * 0.30, mastH - 0.20,
                   z, 0.32, 0.30);
      } else {
        /* A PLAIN MARKED CROSSING. The sign, and from the 1990s the
         * fluorescent yellow-green blade that replaced the yellow diamond on
         * both sides of the line. */
        B.wall.box(px, 2.2, z, px, 3.0, z, 0.05, 0.62);
        if (spec.island) {
          /* a refuge island in the middle, where one is tagged */
          B.trim.box(x, 0.02, z, x, 0.22, z, 1.8, 3.6);
        }
      }
    }

    /* THE BC HALF-SIGNAL. A pedestrian-actuated signal that controls the
     * highway but leaves the cross street uncontrolled -- genuinely a British
     * Columbia device, common since the 1960s, and it reads differently
     * because the side street has no head at all. Marked with an overhead
     * amber flasher on the approach. */
    if (isBC && kind === 'signal' && year >= 1960) {
      B.roof.box(x, 6.9, z + 9, x, 7.3, z + 9, 0.44, 0.30);
    }
    return true;
  }

  /** Build one landmark into the accumulators, if its era has arrived. */
  function landmark(B, L, x, z, year) {
    if (L.since && year < L.since) return false;
    if (L.until && year >= L.until) return false;
    switch (L.kind) {
      case 'gothic':      gothicTower(B, x, z, L.w, L.h); break;
      case 'observation': observationTower(B, x, z, L.h); break;
      case 'point':       pointTower(B, x, z, L.w, L.d, L.h, 0.5); break;
      case 'dome':        dome(B, x, z, L.r, L.h, true); break;
      case 'sphere':      sphere(B, x, z, L.r, L.standoff || 6); break;
      case 'hall':        assemblyHall(B, x, z, L.len, L.depth, L.h); break;
      case 'crane':       containerCrane(B, x, z, L.h, L.reach, L.facing); break;
      case 'watertower':  waterTower(B, x, z, L.h, L.r); break;
      case 'elevator':    grainElevator(B, x, z, L.h, L.n); break;
      case 'carpark':     carPark(B, x, z, L.w, L.d, L.levels); break;
      /* ambulance-view municipal silhouettes (US + Canada) */
      case 'steeple':     steeple(B, x, z, L.h, L.w || 6); break;
      case 'radio':       radioMast(B, x, z, L.h); break;
      case 'hospital':    hospitalBlock(B, x, z, L.w, L.d, L.h, L.levels || 0); break;
      case 'border':      borderPlaza(B, x, z, L.w, L.d); break;
      case 'ferry':       ferryTerminal(B, x, z, L.w, L.d, L.h); break;
      case 'mill':        dutchMill(B, x, z, L.h); break;
      case 'lights':      stadiumLights(B, x, z, L.h, L.n); break;
      case 'arch':        archMonument(B, x, z, L.h, L.w); break;
      case 'marina':      marinaMasts(B, x, z, L.n, L.h); break;
      case 'clock':       clockTower(B, x, z, L.h, L.w || 6); break;
      case 'carrier':     aircraftCarrier(B, x, z, L.len, L.beam, L.h,
                                          !!L.mothball); break;
      case 'submarine':   submarine(B, x, z, L.len, L.beam, L.h); break;
      case 'destroyer':   destroyer(B, x, z, L.len, L.beam, L.h); break;
      case 'frigate':     destroyer(B, x, z, L.len || 120, L.beam || 14,
                                    L.h || 20); break;
      case 'pier':        navalPier(B, x, z, L.len, L.depth, L.h); break;
      case 'water':       soundWater(B, x, z, L.w, L.d); break;
      case 'island':      soundIsland(B, x, z, L.w, L.d, L.h); break;
      case 'freighter':   freighter(B, x, z, L.len, L.beam, L.h); break;
      default: return false;
    }
    return true;
  }

  /* ---- the per-stage crossing data ---------------------------------------
   * Loaded exactly like the furniture and the poles: once per stage, cached,
   * and it FAILS OPEN. A stage with no crossing file draws no crossings, which
   * is the correct behaviour for a road nobody has surveyed rather than an
   * error -- and it is also what "only where they really are" means when the
   * data has not caught up yet. */
  var CROSS = {};

  function loadCrossings(stage) {
    if (CROSS[stage] !== undefined) return Promise.resolve(CROSS[stage]);
    return global.AidTrack.optionalJSON('data/crossings_' + stage + '.json')
      .then(function (j) {
        CROSS[stage] = (j && j.crossings) || [];
        return CROSS[stage];
      });
  }

  function crossingsFor(stage) { return CROSS[stage] || []; }

  /* ==========================================================================
   * HOW MANY HOUSES, AND WHY THAT MANY
   * ==========================================================================
   *
   * Douglas: "you could angle it backwards and rationalize how often i have
   * customers in the first place off of statistically how things already lay in
   * real life for the transformer needs as noted by the utilities, if you want
   * to work it in that direction for how many houses to put" -- and then "do it
   * to the accurate people-density of the counties and also for Canada."
   *
   * That is a better way round than what I had and it is worth saying why. I
   * was placing transformers off the buildings that happened to exist in the
   * data. But the buildings in the data are the ones Douglas has NAMED -- the
   * businesses, the schools, the landmarks -- and almost none of them are
   * houses. So the line was serving a corridor with essentially no residential
   * load on it, which is backwards: on a real rural distribution line the
   * houses ARE the load and the businesses are the exceptions.
   *
   * Inverting it means starting from how many people actually live along each
   * stretch, turning that into dwellings, and letting both the houses AND the
   * transformers fall out of the same number. Then the two cannot disagree.
   *
   * THE POPULATION FIGURES. Round numbers, and honest ones -- these are
   * well-published census totals, not precision I do not have:
   *
   *   WHATCOM COUNTY, WA   ~226,000 people over ~2,100 sq mi of land
   *   SKAGIT COUNTY, WA    ~129,000 over ~1,730 sq mi
   *   METRO VANCOUVER, BC  ~2.6 million, and dense
   *   FRASER VALLEY RD, BC ~320,000, much sparser, Abbotsford the bulk of it
   *
   * But a COUNTY AVERAGE IS USELESS HERE and using it would be the actual
   * mistake. Whatcom averages about 107 people per square mile, yet more than
   * half the county's population is inside Bellingham and most of the eastern
   * half is national forest with nobody in it at all. Averaging those together
   * would put houses on the Mount Baker Highway at milepost 45, where there is
   * nothing but trees, and strip them out of Lynden, where there is a town.
   *
   * So the density is resolved BY CORRIDOR BAND, which is what the game
   * already reasons in. Each band below is dwellings per kilometre of ROAD
   * FRONTAGE -- not per square mile -- because that is what a line actually
   * sees. Frontage density is roughly the areal density concentrated onto the
   * roads, which on this kind of settlement pattern is where the houses are.
   *
   * HOUSEHOLD SIZE is about 2.4 in Whatcom and Skagit and about 2.5 in the BC
   * corridor, so people-to-dwellings is a division by roughly two and a half
   * throughout, and that is folded into the figures below.
   *
   * AND THE TRANSFORMERS FOLLOW. Standard practice is one single-phase can per
   * one to four rural services, four to eight suburban. So a stretch carrying
   * six dwellings per kilometre wants a transformer every two hundred metres or
   * so; a stretch with none wants none. transformerAt() reads this same
   * function, which is what makes the cans and the houses agree by
   * construction rather than by coincidence.
   */
  var DWELL = {
    baker_stjoe: [
      /* non-overlapping bands east→west; first match wins in dwellingDensity */
      { lo: 40, hi: 58, d: 0.05, note: 'Mt Baker NF -- essentially nobody' },
      { lo: 35.5, hi: 40, d: 0.6,  note: 'Douglas Fir / Nooksack Falls' },
      { lo: 34.0, hi: 35.5, d: 9.0, note: 'Rim / Snowline / Snowater (GWD)' },
      { lo: 32.5, hi: 34.0, d: 7.0, note: 'Glacier village proper' },
      { lo: 31.0, hi: 32.5, d: 2.0, note: 'Warnick / Cornell sparse' },
      { lo: 29.8, hi: 31.0, d: 5.5, note: 'Glacier Springs (GSPOA) / Green' },
      { lo: 26.8, hi: 29.8, d: 1.8, note: 'Boulder / church camp sparse' },
      { lo: 25.5, hi: 26.8, d: 6.5, note: 'Maple Falls (OSM ~25.8)' },
      { lo: 23.4, hi: 25.5, d: 2.0, note: 'Silver Lake approach' },
      { lo: 22.7, hi: 23.4, d: 7.5, note: 'Kendall / Zenderville' },
      { lo: 21.4, hi: 22.7, d: 4.0, note: 'Hilltop / new St Peter' },
      { lo: 19, hi: 21.4, d: 2.6,  note: 'Hatchery / Welcome approach' },
      { lo: 12, hi: 19, d: 5.5,  note: 'Deming, Nugents, the valley floor' },
      { lo: 6,  hi: 12, d: 4.5,  note: 'Rome / Y-Hill / Mission / Squalicum flats' },
      { lo: 2,  hi: 6,  d: 9.0,  note: 'Everson-Goshen (MP 4.8) / Noon / Bellingham fringe' },
      { lo: 0.05, hi: 2, d: 14.0, note: 'Barkley / E Sunset strip + fringe' },
      /* Bridge deck itself: no dwellings (see render3d I-5 clear) */
      { lo: -0.02, hi: 0.05, d: 0.0, note: 'I-5 Exit 255 overpass — bare deck' },
      { lo: -0.38, hi: -0.02, d: 12.0, note: 'West Sunset houses to Ellis' },
      { lo: -0.56, hi: -0.38, d: 10.0, note: 'Ellis Street residential / medical' },
      { lo: -0.80, hi: -0.56, d: 8.0, note: 'Squalicum Parkway / St Joe campus' }
    ],
    nooksack_sr9: [
      { lo: 74, hi: 80, d: 5.0,  note: 'Deming and Van Zandt' },
      { lo: 66, hi: 74, d: 2.4,  note: 'the South Fork valley, sparse' },
      { lo: 60, hi: 66, d: 3.2,  note: 'Acme and Wickersham' },
      { lo: 55, hi: 60, d: 8.0,  note: 'toward Sedro-Woolley' }
    ],
    skagit_sr20: [
      { lo: 59, hi: 61, d: 9.0,  note: 'Sedro-Woolley edge' },
      { lo: 57, hi: 59, d: 2.0,  note: 'the Skagit flats -- farmed, not lived on' },
      { lo: 55, hi: 57, d: 14.0, note: 'Burlington' },
      { lo: 49, hi: 52, d: 6.0,  note: 'Swinomish / Berentson approach' },
      { lo: 43, hi: 47, d: 3.5,  note: 'Fidalgo forest toward the Pass' },
      { lo: 41.2, hi: 42.5, d: 1.2, note: 'Deception Pass deck — sparse bank' },
      /* Whidbey Island civilian (WSDOT MP 35–41 on this stage) */
      { lo: 38.5, hi: 41.2, d: 4.5, note: 'North Whidbey forest houses' },
      { lo: 37.0, hi: 38.5, d: 8.0, note: 'Cranberry / island residential' },
      { lo: 35.5, hi: 37.0, d: 16.0, note: 'North Oak Harbor civilian strip' },
      { lo: 34.8, hi: 35.5, d: 12.0, note: 'Ault Field Rd civilian / base edge' }
    ],
    /* THE GUIDE AND THE DAIRY FLATS. Whatcom's farm country is settled at a
     * genuinely regular spacing -- the quarter-section grid puts a farmstead
     * every few hundred metres and very little in between. */
    lynden_west: [{ lo: 0, hi: 12, d: 5.0, note: 'Lynden dairy flats' }],
    polerd_west: [{ lo: 0, hi: 12, d: 4.0, note: 'Custer / Pole Road' }],
    axton_west:  [{ lo: 0, hi: 12, d: 4.5, note: 'Axton Road flats' }],
    everson_north: [{ lo: 78, hi: 99, d: 5.5, note: 'Everson and Nooksack' }],
    sumas_north:   [{ lo: 88, hi: 99, d: 4.0, note: 'toward Sumas' }],
    pacific_hwy15: [
      { lo: 0,  hi: 2,  d: 6.0,  note: 'SR-543 and the port of entry' },
      { lo: 2,  hi: 12, d: 3.5,  note: 'Hazelmere farmland' },
      { lo: 12, hi: 17, d: 10.0, note: 'Cloverdale' }
    ],
    /* SEA-TO-SKY: village, then almost nothing but rock and water until
     * Squamish; light again to Horseshoe Bay; the West Van hillside; dense
     * only on the Georgia / Granville / 12th streets into VGH. */
    whistler_vgh: [
      { lo: 0,   hi: 3,   d: 9.0,  note: 'Whistler Village and Creekside' },
      { lo: 3,   hi: 54,  d: 1.5,  note: 'Cheakamus canyon; forest service' },
      { lo: 54,  hi: 62,  d: 9.0,  note: 'Squamish' },
      { lo: 62,  hi: 100, d: 3.0,  note: 'Howe Sound shore villages' },
      { lo: 100, hi: 113, d: 12.0, note: 'Horseshoe Bay / West Vancouver hillside' },
      { lo: 113, hi: 118, d: 6.0,  note: 'Lions Gate and Stanley Park' },
      { lo: 118, hi: 125, d: 36.0, note: 'downtown / Granville / 12th to VGH' }
    ],
    /* CANADA. Freeway miles stay light; DENSE dwellings only on the VGH
     * last-mile city streets (Oak / medical). Do not rebuild Metro Vancouver. */
    peacearch_vgh: [
      { lo: 0,  hi: 6,  d: 5.0,  note: 'border strip' },
      { lo: 6,  hi: 34, d: 10.0, note: 'BC-99 suburban silhouette' },
      { lo: 34, hi: 44, d: 14.0, note: 'Richmond freeway view' },
      { lo: 44, hi: 47, d: 22.0, note: 'Oak Street Bridge landing' },
      { lo: 47, hi: 52, d: 36.0, note: 'Oak St city driving → VGH only' }
    ],
    point_roberts_vgh: [
      { lo: 0,  hi: 6,  d: 8.0,  note: 'Point Roberts village' },
      { lo: 6,  hi: 40, d: 12.0, note: '17 / Richmond freeway view' },
      { lo: 40, hi: 48, d: 22.0, note: 'bridge landing' },
      { lo: 48, hi: 55, d: 36.0, note: 'Oak → VGH last mile only' }
    ],
    fraser_vgh: [
      { lo: 0,  hi: 90,  d: 10.0, note: 'Hwy 1 corridor silhouette' },
      { lo: 90,  hi: 108, d: 14.0, note: 'Burnaby freeway view' },
      { lo: 108, hi: 120, d: 36.0, note: 'VGH last-mile city streets only' }
    ],
    lynden_vgh: [
      { lo: 0,  hi: 14,  d: 8.0,  note: 'Aldergrove border flats' },
      { lo: 14, hi: 100, d: 10.0, note: 'metro freeway silhouette' },
      { lo: 100, hi: 112, d: 14.0, note: 'Burnaby freeway view' },
      { lo: 112, hi: 125, d: 36.0, note: 'VGH last-mile city streets only' }
    ],
    sumas_abbotsford: [
      { lo: 0,  hi: 5,   d: 6.0,  note: 'border plaza' },
      { lo: 5,  hi: 14,  d: 8.0,  note: 'Huntingdon / prairie' },
      { lo: 14, hi: 22,  d: 16.0, note: 'valley light urban' },
      { lo: 22, hi: 30,  d: 22.0, note: 'Abbotsford proper' }
    ]
  };

  /** Dwellings per kilometre of frontage at this milepost. */
  function dwellingDensity(stageId, mp, year) {
    var band = DWELL[stageId];
    var d = 0;
    if (band) {
      for (var i = 0; i < band.length; i++) {
        if (mp >= band[i].lo && mp < band[i].hi) { d = band[i].d; break; }
      }
    } else {
      d = 3.0;                    /* an unbanded stage: plain rural default */
    }
    /* THE VALLEY FILLED IN OVER THE GAME'S SPAN, and by a lot. Whatcom County
     * roughly trebled between 1950 and 2020, and the rural corridors took a
     * real share of that -- the 1968-72 recreational plats above Kendall are
     * in this game precisely because they are that growth. So the density is
     * scaled by era rather than being one figure for seventy years. */
    var y = year || 1990;
    var growth = y <= 1950 ? 0.42
               : y <= 1960 ? 0.52
               : y <= 1970 ? 0.64
               : y <= 1980 ? 0.76
               : y <= 1990 ? 0.86
               : y <= 2000 ? 0.93
               : y <= 2010 ? 1.00 : 1.06;
    return d * growth;
  }

  /* ==========================================================================
   * THE HOUSES, AND THEIR DRIVEWAYS
   * ==========================================================================
   *
   * Douglas: "make me a wide variety of those residential houses with
   * driveways" -- and the driveway is not a detail, it is the whole point,
   * because the residential car AI needs somewhere to come out of.
   *
   * The variety is the real vernacular of this valley, and each type carries
   * its own decade, which is what makes an era selection change the street
   * rather than just the cars on it:
   *
   *   FARMHOUSE     1900s-20s. Two storeys, steep roof, deep porch across the
   *                 front, and it faces the road because the road came later.
   *   BUNGALOW      1920s-40s. Low, gabled, porch on posts.
   *   RAMBLER       the post-war tract house that is most of this county.
   *                 Single storey, long and low, attached carport or garage.
   *   SPLIT         1960s-70s. The half-level jog is its whole signature.
   *   DAYLIGHT      1970s-80s daylight basement, which is what you build on a
   *                 slope, so it belongs on the valley walls.
   *   DOUBLEWIDE    1970s onward. Long, shallow-pitched, on a permanent
   *                 foundation with a built porch -- extremely common out here
   *                 and usually left out of games, which is a shame.
   *   BUILDER       1990s onward. Two storeys, complicated roof, garage
   *                 dominating the front elevation because that is what a
   *                 subdivision house looks like.
   *
   * THE DRIVEWAY is drawn for every one of them: an apron at the road, a run
   * back to the house, and a parking area. `houseDriveway()` returns where it
   * meets the carriageway so the traffic layer can put a car on it.
   */
  var HOUSE_KINDS = [
    { id: 'farmhouse',  from: 1890, to: 2100, w: 9,  d: 8,  h: 6.4, storeys: 2 },
    { id: 'bungalow',   from: 1915, to: 2100, w: 9,  d: 7,  h: 4.2, storeys: 1 },
    { id: 'rambler',    from: 1946, to: 2100, w: 14, d: 7,  h: 3.6, storeys: 1 },
    { id: 'split',      from: 1958, to: 2100, w: 12, d: 8,  h: 5.4, storeys: 2 },
    { id: 'daylight',   from: 1968, to: 2100, w: 11, d: 8,  h: 6.0, storeys: 2 },
    { id: 'doublewide', from: 1972, to: 2100, w: 17, d: 5,  h: 3.2, storeys: 1 },
    { id: 'builder',    from: 1992, to: 2100, w: 12, d: 9,  h: 6.8, storeys: 2 }
  ];

  function houseKindFor(year, r) {
    var ok = [];
    for (var i = 0; i < HOUSE_KINDS.length; i++) {
      var K = HOUSE_KINDS[i];
      if (year >= K.from && year <= K.to) ok.push(K);
    }
    if (!ok.length) return HOUSE_KINDS[0];
    /* WEIGHTED TOWARD WHAT WAS RECENTLY BUILT, because a street is mostly the
     * houses of the last few decades with older ones scattered through it --
     * not an even draw across everything ever built. */
    var w = [], tot = 0;
    for (var q = 0; q < ok.length; q++) {
      var age = year - ok[q].from;
      var wt = age < 30 ? 3.0 : (age < 60 ? 1.6 : 0.8);
      w.push(wt); tot += wt;
    }
    var pick = r * tot;
    for (var k = 0; k < ok.length; k++) {
      pick -= w[k];
      if (pick <= 0) return ok[k];
    }
    return ok[ok.length - 1];
  }

  /* One dwelling with its driveway. `side` is -1 or 1; `back` is how far the
   * house sits from the carriageway in WORLD Z (legacy). Prefer callers that
   * already put() the house at full road-lateral setback and pass backM === 0
   * so we do not double-offset along a wrong world axis on curved stages. */
  function house(B, x, z, side, year, r, backM) {
    var K = houseKindFor(year, r);
    var prePlaced = (backM === 0);
    var back = prePlaced ? 0 : (backM || (22 + r * 16));
    var hz = z + side * back;
    var wall = B.wall, roof = B.roof;

    /* the body */
    wall.box(x - K.w / 2, 0, hz - K.d / 2, x + K.w / 2, K.h * 0.72,
             hz + K.d / 2);
    /* the roof, and its pitch is most of the type's identity */
    var pitch = (K.id === 'farmhouse') ? 1.0
              : (K.id === 'doublewide' || K.id === 'rambler') ? 0.34 : 0.62;
    roof.box(x - K.w / 2 - 0.5, K.h * 0.72, hz - K.d / 2 - 0.5,
             x + K.w / 2 + 0.5, K.h * 0.72 + K.d * pitch * 0.30,
             hz + K.d / 2 + 0.5);

    if (K.id === 'farmhouse' || K.id === 'bungalow') {
      /* the porch across the road-facing front */
      roof.box(x - K.w / 2, K.h * 0.44, hz - side * (K.d / 2 + 2.2),
               x + K.w / 2, K.h * 0.50, hz - side * (K.d / 2));
      for (var pp = -1; pp <= 1; pp += 2) {
        B.trim.box(x + pp * (K.w / 2 - 0.6), 0, hz - side * (K.d / 2 + 2.0),
                   x + pp * (K.w / 2 - 0.4), K.h * 0.44,
                   hz - side * (K.d / 2 + 1.8));
      }
    }
    if (K.id === 'split' || K.id === 'daylight') {
      /* the half-level jog, which IS the split-level */
      wall.box(x + K.w / 2, 0, hz - K.d / 2 + 1, x + K.w / 2 + 5,
               K.h * 0.48, hz + K.d / 2 - 1);
      roof.box(x + K.w / 2 - 0.4, K.h * 0.48, hz - K.d / 2 + 0.6,
               x + K.w / 2 + 5.4, K.h * 0.55, hz + K.d / 2 - 0.6);
    }
    /* GARAGE OR CARPORT, and where it sits dates the house as much as the roof
     * does: tucked to the side before about 1980, dominating the front after */
    var gx = (K.id === 'builder')
      ? x - K.w / 2 + 3.4 : x + K.w / 2 + 2.6;
    var gz = (K.id === 'builder') ? hz - side * (K.d / 2 + 2.4) : hz;
    if (K.id !== 'doublewide' || r > 0.5) {
      wall.box(gx - 3.0, 0, gz - 3.0, gx + 3.0, 2.9, gz + 3.0);
      roof.box(gx - 3.3, 2.9, gz - 3.3, gx + 3.3, 3.3, gz + 3.3);
    }

    /* ---- THE DRIVEWAY -------------------------------------------------
     * From the carriageway edge back to the parking area beside the house.
     * Gravel out in the county, paved closer to town, which is a real and
     * very visible difference.
     *
     * When prePlaced (backM===0), the house is already at full road-lateral
     * setback — do NOT draw a long apron along world Z (that put buildings
     * in the lanes on Ellis). Short pad beside the garage only. */
    var paved = r > 0.55;
    var drive = paved ? B.asphalt : B.stone;
    var dx = gx;
    if (prePlaced) {
      drive.box(dx - 2.4, 0.02, hz - 3.0, dx + 2.4, 0.07, hz + 3.0);
    } else {
      var z0 = z + side * 5.5;              /* the apron at the road */
      var z1 = gz - side * 3.2;             /* where it reaches the house */
      var lo = Math.min(z0, z1), hi = Math.max(z0, z1);
      drive.box(dx - 2.1, 0.02, lo, dx + 2.1, 0.07, hi);
      /* the apron flares where it meets the road, as a real one does */
      drive.box(dx - 3.4, 0.02, z + side * 4.2, dx + 3.4, 0.06, z + side * 6.4);
      /* a mailbox on the far side of the apron */
      B.trim.box(dx + 3.0, 0, z + side * 4.6, dx + 3.2, 1.1, z + side * 4.8);
      B.metal.box(dx + 2.82, 1.1, z + side * 4.5, dx + 3.38, 1.42,
                  z + side * 5.0);
    }

    /* ---- THE SERVICE DROP ---------------------------------------------
     *
     * Douglas: "we need some waggly 13.8kv lines going to residential houses."
     *
     * Waggly is exactly the word, and there is a reason these sag so much more
     * than the line on the road: a SERVICE DROP is not primary at all. The
     * 13.8 kV stops at the transformer on the pole; what leaves it and crosses
     * to the house is SECONDARY, at 240/120 V, and it is TRIPLEX -- two
     * insulated conductors twisted around a bare steel messenger. It is short,
     * it is light, and it is deliberately strung slack so the messenger takes
     * the load and the house end can be pulled taut by one lineman. That
     * combination is why a service drop hangs in a deep, obvious curve while
     * the primary above it looks nearly straight.
     *
     * Drawn as a real catenary rather than a sagged straight line, because the
     * cosh is what the eye recognises -- and it costs nothing, the same code
     * the relay jumpers use.
     *
     * It lands on a WEATHERHEAD at the eave, which is the little hooked
     * conduit every house has and which nobody ever models. */
    var wx = dx - 1.4;                    /* the mast on the house corner */
    var wz = gz - side * (2.4);
    var wy = K.h * 0.78;
    var px2 = dx + 0.6, pz2 = z + side * 3.2, py2 = 6.4;  /* the pole end */
    var SEG = 7, prevS = null;
    for (var sq = 0; sq <= SEG; sq++) {
      var u = sq / SEG;
      var cx2 = px2 + (wx - px2) * u;
      var cz2 = pz2 + (wz - pz2) * u;
      /* the slack: deep, and deepest a little past the middle because the
       * house end is pulled up tighter than the pole end */
      var sag = 1.35 * (1 - Math.cosh((u - 0.46) * 2.3) / Math.cosh(1.06));
      var cy2 = py2 + (wy - py2) * u + sag;
      if (prevS) {
        B.metal.box(prevS.x, prevS.y, prevS.z, cx2, cy2, cz2, 0.07, 0.07);
      }
      prevS = { x: cx2, y: cy2, z: cz2 };
    }
    /* the weatherhead and its mast up the wall */
    B.metal.box(wx, wy - 1.8, wz, wx, wy + 0.3, wz, 0.10, 0.10);
    B.metal.box(wx, wy + 0.3, wz, wx - 0.35, wy + 0.42, wz, 0.13, 0.13);
    /* and the meter base below it, which dates the house as much as anything */
    B.metal.box(wx + 0.5, 1.4, wz, wx + 0.5, 1.9, wz, 0.34, 0.34);

    return { driveX: dx, apronZ: z + side * 5.2, kind: K.id };
  }

  global.AidCity = {
    init: function (three) { T = three; },
    CITIES: CITIES,
    HOSPITALS: HOSPITALS,
    LANDMARKS: LANDMARKS,
    TRACK_SKYLINE: TRACK_SKYLINE,
    TRACK_WATER: TRACK_WATER,
    STRIPS: STRIPS,
    WEIGH_SITES: WEIGH_SITES,
    weighSitesFor: weighSitesFor,
    weighCoverage: weighCoverage,
    RS: RS,
    stripAt: stripAt,
    ROADSIDE_RANK: ROADSIDE_RANK,
    namedClaimAt: namedClaimAt,
    roadsideKindAt: roadsideKindAt,
    roadside: roadside,
    hospital: hospital,
    crossing: crossing,
    loadCrossings: loadCrossings,
    crossingsFor: crossingsFor,
    streetBlock: streetBlock,
    parkedCars: parkedCars,
    /* the accumulator keys city.js writes into, so the renderer can make one
     * merged mesh per material without guessing */
    /* ---- HOW WIDE A ROADSIDE THING ACTUALLY IS -------------------------
     *
     * Douglas, driving Pole Road near Custer: "you have farms like right IN
     * the roadway they should be off on either side of the road and aligned
     * properly."
     *
     * The setback was a single constant -- CLEAR_M + 16 -- applied to every
     * archetype from a fruit stand to a working dairy. But that number placed
     * the archetype's CENTRE, and these archetypes draw outward from their
     * centre in both directions. A farm stand is six metres across and cleared
     * the shoulder comfortably; a dairy is a hundred metres of barns, sheds
     * and silage bunkers, so centring it sixteen metres off the shoulder put
     * the near half of the farm on the carriageway. The bigger the building,
     * the worse it was, which is why it is the FARMS he noticed.
     *
     * So each archetype declares its own half-width and the setback is
     * measured to its NEAR EDGE instead of its middle. A dairy now stands back
     * far enough for the whole yard to clear the road, and the fruit stand
     * stays close enough to still be a roadside fruit stand -- which the old
     * single constant could not do for both at once. */
    FOOTPRINT: {
      dairy_farm: 52, berry_farm: 44, produce_shed: 30, farm_stand: 9,
      supermarket: 46, car_dealer: 38, tire_center: 24, gun_range: 26,
      realtor_aframe: 12, feed_store: 26, auto_shop: 20, fuel: 22,
      espresso: 7, pharmacy: 28, storefront: 16, motel: 34, diner: 16,
      church: 20, school_small: 40, mill: 54, village_row: 30,
      /* found by the harness, not by eye: these five were live in strip
       * mixes and taking the small default, which is the exact way the
       * farms ended up in the roadway in the first place */
      fastfood: 24, burger: 18, creamery: 22, motel_strip: 40,
      mini_storage: 44,
      /* a working dairy yard is the biggest thing on any of these roads */
      dairy_pole_road: 78,
      /* long canopy + climb/exit ramps + embankment — near edge of compound */
      weigh_station: 62,
      /* yard crane + pad; half-width so near edge clears the carriageway */
      chair_crane: 28,
      tire_center: 24,
      rail_overpass: 4,
      realtor_aframe: 12,
      pharmacy: 28
    },
    footprintOf: function (kind) {
      var F = global.AidCity.FOOTPRINT;
      return (F && F[kind] !== undefined) ? F[kind] : 18;
    },
    MATERIALS: ['stone', 'glass', 'wall', 'roof', 'trim', 'metal', 'asphalt',
                'forest', 'rock', 'snow', 'water', 'shoal'],
    hash01: hash01,
    dwellingDensity: dwellingDensity,
    house: house,
    HOUSE_KINDS: HOUSE_KINDS,
    houseKindFor: houseKindFor,
    cityMetres: cityMetres,
    heightAt: heightAt,
    standingIn: standingIn,
    tower: tower,
    carPark: carPark,
    landmark: landmark,
    pointTower: pointTower,
    gothicTower: gothicTower,
    observationTower: observationTower,
    assemblyHall: assemblyHall,
    containerCrane: containerCrane,
    waterTower: waterTower,
    grainElevator: grainElevator,
    dome: dome,
    sphere: sphere,
    steeple: steeple,
    radioMast: radioMast,
    hospitalBlock: hospitalBlock,
    borderPlaza: borderPlaza,
    ferryTerminal: ferryTerminal,
    dutchMill: dutchMill,
    stadiumLights: stadiumLights,
    archMonument: archMonument,
    marinaMasts: marinaMasts,
    clockTower: clockTower,
    mat: mat
  };
})(window);
