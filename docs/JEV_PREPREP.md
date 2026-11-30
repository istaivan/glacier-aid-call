# JEV PREPREP — glacier-aid-call

*2026-09-19 18:47 · 41 files, 61,616 lines under the web root · model claude-sonnet-5 · cap $5.00 a sweep · ZERO spent (this is analysis)*

A slice is one function, one bounded question, one JSON answer, one additive file with a deterministic
twin. Ranked by how decision-shaped the code is (branches, listed options, rolls). The PROMPT under each
is the form polyjev will put to Jev at sweep time; STATE and OPTIONS are filled from the running game then.

## What the ROADMAP already promised

- L13521: 30% workflow innovation: move validation to bounded journey commands and one shared registry of physical nodes, so many mission/difficulty/dispatch combinations reuse the same transition evidence. The
- L13541: Desktop gate now PASSED: actual unpacked and portable v7.31.0 executables both exited0, loaded WASM731, drove in PLAYING, saved native scores, retained renderer isolation and captured zero errors. Rep
- L13727: Status: SOON. Pure roadmap; no code, asset or mission exists for this yet. Douglas: "roadmap a fictional Mach Rider shooting battle between U.S. border patrol people and bandits on Hannegan Pass Road 
- L13729: WHERE IT LIVES. Only in missions flagged skull-and-crossbones (the highest difficulty tier), only on hannegan_rd (and, later, church_mtn_rd as a spur), and weighted toward bad weather: blizzard, freez
- L13773: - FAKED CITY DEPTH. Douglas: when the rig comes off the freeway into Seattle or Vancouver, "hints of the nearby stuff that at least goes a quarter or a half mile of faking the actual city" -- streets 
- L13840: Next: the 100% push, in value order: folded-terrain shared world surface (Astra's _out/world_surface_candidate.js; SR-542 WB MP 55-49 is the test); Oak Street Bridge deck + water on fraser/lynden and 
- L13875: 5. HANNEGAN RUN -- IN SOURCE. live/js/combat.js (sim, road frame), live/js/warkit.js (40 original bandit designs + 2 patrol, palette per decade), renderer `drawCombat` (pooled groups, muzzle / sparks 

## The slices

### 1. `decide:deer.pickFrom` — score 3.55 · worst $0.0123

- **where:** `live/js/deer.js` line 499, `pickFrom` · 3 branches, 0 listed options, 0 rolls
- **why Jev:** the code decides for a non-player and a policy could weigh more than it does
- **the ask:** Given this state, which of the listed options should this actor take, and why in one sentence?
- **answer shape:** `{"choice": "<one of the option ids>", "confidence": 0.0, "reason": "<one sentence>"}`
- **prompt:** ~461 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js
  function pickFrom(pool, r) {
    var total = 0, i;
    if (!pool || !pool.length) return KINDS[0];
    for (i = 0; i < pool.length; i++) total += pool[i].share;
    if (total <= 0) return KINDS[0];
    var x = r * total;
    for (i = 0; i < pool.length; i++) {
      x -= pool[i].share;
      if (x <= 0) return kindById(pool[i].id);
    }
    return kindById(pool[pool.length - 1].id);
  }
```

</details>

### 2. `decide:game.planCareTransfer` — score 3.55 · worst $0.0129

- **where:** `live/js/game.js` line 11718, `planCareTransfer` · 3 branches, 0 listed options, 0 rolls
- **why Jev:** the code decides for a non-player and a policy could weigh more than it does
- **the ask:** Given this state, which of the listed options should this actor take, and why in one sentence?
- **answer shape:** `{"choice": "<one of the option ids>", "confidence": 0.0, "reason": "<one sentence>"}`
- **prompt:** ~588 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js
  function planCareTransfer() {
    var route = G._careTransfer, t = G.track;
    if (!route || !t) return false;
    route.track = t;
    route.exit = careRouteExit(G.stage.id, t, G.distance, G.careDest);
    if (!route.exit) {
      say('DISPATCH: CONNECTING ROUTE UNAVAILABLE - HOLD POSITION', 4);
      return false;
    }
    G.goal = route.exit.metres;
    G.legLength = Math.abs(G.goal - G.distance);
    G.roaming = false;
    G.time = Math.max(G.time || 0, secondsFor(G.legLength, G.difficulty, missionTimeMul(G.mission)));
    G.needReverse = (G.goal - G.distance) * G.dir < -30 ||
      !!(route.exit.approachDir && route.exit.approachDir !== G.dir);
    if (G.needReverse && !G.turn) armTurnaround('CARE CONNECTION');
    armCheckpoints();
    return true;
  }
```

</details>

### 3. `decide:game.planChoiceTransfer` — score 3.55 · worst $0.0128

- **where:** `live/js/game.js` line 11772, `planChoiceTransfer` · 3 branches, 0 listed options, 0 rolls
- **why Jev:** the code decides for a non-player and a policy could weigh more than it does
- **the ask:** Given this state, which of the listed options should this actor take, and why in one sentence?
- **answer shape:** `{"choice": "<one of the option ids>", "confidence": 0.0, "reason": "<one sentence>"}`
- **prompt:** ~560 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js

  function planChoiceTransfer() {
    var route = G._choiceTransfer, t = G.track;
    if (!route || !t) return false;
    var hosts = {}; hosts[route.target] = 1;
    route.track = t;
    route.exit = physicalRouteExit(G.stage.id, t, G.distance, hosts);
    if (!route.exit) return false;
    G.goal = route.exit.metres;
    G.legLength = Math.abs(G.goal - G.distance);
    G.time = Math.max(G.time || 0, secondsFor(G.legLength, G.difficulty));
    G.needReverse = (G.goal - G.distance) * G.dir < -30 ||
      !!(route.exit.approachDir && route.exit.approachDir !== G.dir);
    if (G.needReverse && !G.turn) armTurnaround('CONNECTING ROAD');
    armCheckpoints();
    return true;
  }
```

</details>

### 4. `decide:game.planMissionTransfer` — score 3.55 · worst $0.0131

- **where:** `live/js/game.js` line 11654, `planMissionTransfer` · 3 branches, 0 listed options, 0 rolls
- **why Jev:** the code decides for a non-player and a policy could weigh more than it does
- **the ask:** Given this state, which of the listed options should this actor take, and why in one sentence?
- **answer shape:** `{"choice": "<one of the option ids>", "confidence": 0.0, "reason": "<one sentence>"}`
- **prompt:** ~626 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js

  function planMissionTransfer() {
    var route = G._legTransfer, L = G._pendingLeg, t = G.track;
    if (!route || !L || !t || route.mission !== G.mission || route.legIndex !== G.legIndex) return false;
    route.track = t;
    route.exit = stageRouteExit(G.stage.id, t, G.distance, route.target);
    G.startDistance = G.distance;
    G.roaming = false;
    if (!route.exit) {
      say('DISPATCH: ROUTE UNAVAILABLE - HOLD POSITION', 4);
      return false;
    }
    G.goal = route.exit.metres;
    G.legLength = Math.abs(G.goal - G.distance);
    G.time = Math.max(G.time || 0, secondsFor(G.legLength, G.difficulty, missionTimeMul(G.mission)));
    G.needReverse = (G.goal - G.distance) * G.dir < -30 ||
      !!(route.exit.approachDir && route.exit.approachDir !== G.dir);
    if (G.needReverse && !G.turn) armTurnaround('NEXT LEG');
    armCheckpoints();
    return true;
  }
```

</details>

### 5. `speak:ui.drawDispatch` — score 3.25 · worst $0.0139

- **where:** `live/js/ui.js` line 3259, `drawDispatch` · 5 branches, 0 listed options, 0 rolls
- **why Jev:** the code puts words in a mouth; Jev could choose among the house's own lines by situation
- **the ask:** From this house's own line table, pick the line that fits this situation, or say none fits.
- **answer shape:** `{"lineId": "<id or none>", "reason": "<one sentence>"}`
- **prompt:** ~787 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js

  function drawDispatch(G, t) {
    var scale = panel('DISPATCH', G.era.label + '  ·  ' +
                      global.AidGame.seasonName(G.month));
    var call = G.call || {};
    var M = G.mission;
    var stg = G.stage;
    var baker = !!(call.bakerScene || (global.AidGame.isBakerSceneMission &&
                  global.AidGame.isBakerSceneMission(M)));
    /* Same ticket quality every corridor: agency, unit, route, severity,
     * kind, road condition, destination. Baker still owns the ski-area MP. */
    var agency = call.agency || 'WHATCOM COUNTY FIRE DISTRICT 14';
    var unit = call.unit || 'GLACIER FIRE & RESCUE';
    var route = call.route || ((stg && stg.name) || (M && M.stage) || 'ROUTE');
    var destLine = (M && M.kind === 'RESPONSE' ? 'RESPOND TO ' : 'TRANSPORT TO ') +
      ((M && (M.returnDest && M.kind === 'RESPONSE' ? 'THE SCENE' : M.dest)) ||
       (stg && stg.dest) || '-');
    var lines;
    if (baker) {
      lines = [
        agency, unit, '',
        'AID CALL  ' + (call.severity || ''),
        'SR-542  MILEPOST ' + (call.mp != null ? call.mp.toFixed(1) : '—'),
        call.kind || '',
        '',
        call.snow ? 'ROADWAY: SNOW AND ICE' : 'ROADWAY: BARE AND WET',
        'SURFACE GRIP ' + ((call.grip || 0) * 100).toFixed(0) + '%',
        '',
        destLine
      ];
    } else {
      lines = [
        agency, unit, '',
        'AID CALL  ' +
  …
```

</details>

### 6. `decide:poles.designName` — score 3.0 · worst $0.0121

- **where:** `live/js/poles.js` line 1716, `designName` · 0 branches, 1 listed options, 0 rolls
- **why Jev:** the code decides for a non-player and a policy could weigh more than it does
- **the ask:** Given this state, which of the listed options should this actor take, and why in one sentence?
- **answer shape:** `{"choice": "<one of the option ids>", "confidence": 0.0, "reason": "<one sentence>"}`
- **prompt:** ~427 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js

  function designName(i) {
    return ['crossarm_pin_4', 'crossarm_pin_4_tall', 'crossarm_pin_4_double',
            'crossarm_post_low', 'crossarm_susp_v', 'armless_retrofit',
            'davit_vertical', 'davit_wide_avian', 'composite_vertical',
            'crossarm_pin_E'][i] || '?';
  }
```

</details>

### 7. `speak:ui.drawDispatchTree` — score 2.9 · worst $0.0139

- **where:** `live/js/ui.js` line 1404, `drawDispatchTree` · 4 branches, 0 listed options, 0 rolls
- **why Jev:** the code puts words in a mouth; Jev could choose among the house's own lines by situation
- **the ask:** From this house's own line table, pick the line that fits this situation, or say none fits.
- **answer shape:** `{"lineId": "<id or none>", "reason": "<one sentence>"}`
- **prompt:** ~789 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js
  function drawDispatchTree(G, scale) {
    var M = G.mission;
    if (!M) {
      _dispatchTreeLayout = null;
      positionMusicMini();
      return;
    }
    if (G.phase === 'FLIGHT') {
      _dispatchTreeLayout = null;
      positionMusicMini();
      return;
    }

    var plan = diagramLegs(G);
    var legs = plan.legs;
    var cur = plan.cur;
    if (!legs || !legs.length) {
      _dispatchTreeLayout = null;
      positionMusicMini();
      return;
    }
    var n = legs.length;
    /* hospital terminal — planned care, never "THE SCENE" */
    var hospital = plannedCareName(G, M);
    var nNodes = n + 1;   /* shown legs + hospital terminal */

    var slabH = 20 * scale;
    var titleH = 32 * scale;
    var footH = 10 * scale;
    var boxW = Math.min(236 * scale, W * 0.30);
    var boxH = titleH + footH + nNodes * (slabH + 9 * scale) + 16 * scale;
    /* keep on screen above tach */
    var maxH = H - 150 * scale;
    if (boxH > maxH) {
      slabH = Math.max(14 * scale, (maxH - titleH - footH - 16 * scale) / nNodes - 9 * scale);
      boxH = titleH + footH + nNodes * (slabH + 9 * scale) + 16 * scale;
    }
    var bx = W - boxW - 10 * scale;
    var by = Math.max(68 * scale, Math.min(H * 0.14, H - boxH - 120 * scale));

    X.fillStyle = 'rgba(0,0,0,0.82)';
    X.fillRect(bx, by, boxW, boxH);
    X.strokeStyle = AMBER;
    X.lineWidth = Math.max(2, 2 * scale);
    X.st
  …
```

</details>

### 8. `speak:ui.initialDispatchPlan` — score 2.9 · worst $0.0127

- **where:** `live/js/ui.js` line 1156, `initialDispatchPlan` · 4 branches, 0 listed options, 0 rolls
- **why Jev:** the code puts words in a mouth; Jev could choose among the house's own lines by situation
- **the ask:** From this house's own line table, pick the line that fits this situation, or say none fits.
- **answer shape:** `{"lineId": "<id or none>", "reason": "<one sentence>"}`
- **prompt:** ~534 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js
  function initialDispatchPlan(all, M, G) {
    if ((!all || !all.length) && M && (M.kind === 'RESPONSE' || M.toScene)) {
      return [syntheticEmptyLeg(M, G)];
    }
    if (!all || !all.length) return [];
    var split = careSplitIndex(all);
    /* hard cap: exactly one empty pre-scene leg, never a multi-leg empty tour */
    var prefix = split > 0 ? [all[0]] : [];
    var care = all.slice(split);
    var mode = initialCareMode(M);
    var careLin = singularCarePlan(care, mode);
    if (!careLin.length && !prefix.length && all.length) {
      careLin = singularCarePlan(all, mode);
    }
    return prefix.concat(careLin);
  }
```

</details>

### 9. `advise:bridges.guideStones` — score 2.85 · worst $0.0141

- **where:** `live/js/bridges.js` line 1101, `guideStones` · 3 branches, 0 listed options, 0 rolls
- **why Jev:** the code already tells the player something; Jev could tell them the right thing
- **the ask:** Given this player's state and these candidate lines, which single line helps most right now, or write a better one under 140 characters?
- **answer shape:** `{"line": "<≤140 chars>", "picked": "<candidate id or new>", "reason": "<one sentence>"}`
- **prompt:** ~822 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js

  function guideStones(B, at, b0, b1, stepM, opts) {
    opts = opts || {};
    /* Jepperson: ~18 ft nominal, deliberately non-uniform */
    var nom = opts.spacingM || BOLLARD_SPACING_M;
    var approachM = opts.approachM != null ? opts.approachM : 80.0;
    var s0 = b0 * stepM;
    var s1 = b1 * stepM;
    /* outside the shoulder — frames the carriageway through the park */
    var half = HALF + 0.55;

    function placeLine(run0, run1) {
      var stations = [];
      var m = run0;
      var i = 0;
      while (m <= run1 + 0.05) {
        /* non-uniform spacing ±12% (features 6 & 10) */
        var jitter = 1.0 + (((i * 17 + 3) % 7) - 3) * 0.04;
        stations.push(m);
        m += nom * jitter;
        i++;
      }
      if (stations[stations.length - 1] < run1 - 0.5) stations.push(run1);

      for (var side = -1; side <= 1; side += 2) {
        var lat = side * half;
        for (var bi = 0; bi < stations.length; bi++) {
          var st = stations[bi] / stepM;
          cccStoneBollard(B, at, st, lat, bi * 13 + (side + 1) * 7);
          /* intermediate pipe post halfway to next bollard */
          if (bi < stations.length - 1) {
            var midM = 0.5 * (stations[bi] + stations[bi + 1]);
            interPipePost(B, at, midM / stepM, lat);
            /* log rail: discontinuous at bollard centers (feature 7) —
             * span from just past this bollard to j
  …
```

</details>

### 10. `decide:hazmat.pickCargo` — score 2.85 · worst $0.0124

- **where:** `live/js/hazmat.js` line 123, `pickCargo` · 1 branches, 0 listed options, 0 rolls
- **why Jev:** the code decides for a non-player and a policy could weigh more than it does
- **the ask:** Given this state, which of the listed options should this actor take, and why in one sentence?
- **answer shape:** `{"choice": "<one of the option ids>", "confidence": 0.0, "reason": "<one sentence>"}`
- **prompt:** ~480 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js
  function pickCargo(seed) {
    var s = (seed >>> 0) || 1;
    s = (s ^ 0x9E3779B9) >>> 0;
    s = Math.imul(s ^ (s >>> 16), 0x85ebca6b) >>> 0;
    s = Math.imul(s ^ (s >>> 13), 0xc2b2ae35) >>> 0;
    s = (s ^ (s >>> 16)) >>> 0;
    var r = (s >>> 8) / 16777216 * TOTAL_W;
    var acc = 0;
    for (var i = 0; i < MATERIALS.length; i++) {
      acc += MATERIALS[i].weight;
      if (r <= acc) return MATERIALS[i];
    }
    return MATERIALS[0];
  }
```

</details>

### 11. `advise:hazmat.tipInk` — score 2.5 · worst $0.0121

- **where:** `live/js/hazmat.js` line 55, `tipInk` · 2 branches, 0 listed options, 0 rolls
- **why Jev:** the code already tells the player something; Jev could tell them the right thing
- **the ask:** Given this player's state and these candidate lines, which single line helps most right now, or write a better one under 140 characters?
- **answer shape:** `{"line": "<≤140 chars>", "picked": "<candidate id or new>", "reason": "<one sentence>"}`
- **prompt:** ~430 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js

  function tipInk(cls) {
    if (cls === '8') return '#FFFFFF';
    if (cls === '2.2' || cls === '2.1' || cls === '3' ||
        cls.indexOf('1.') === 0 || cls === '1.1' || cls === '1.4' ||
        cls === '1.5') return '#FFFFFF';
    return '#111111';
  }
```

</details>

### 12. `tune:cars.eraCarves` — score 2.2 · worst $0.0127

- **where:** `live/js/cars.js` line 2257, `eraCarves` · 2 branches, 0 listed options, 0 rolls
- **why Jev:** a number the designer set by hand could be set by the situation
- **the ask:** Given these readings, propose one value within the stated bounds and the single reason.
- **answer shape:** `{"value": 0, "bounds": [0, 0], "reason": "<one sentence>"}`
- **prompt:** ~531 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js
  function eraCarves(decade, extra) {
    var E = bodyEra(decade);
    var list = [];
    function add(fn) { if (fn) list.push(fn); }
    add(tumblehome(E.tumble));
    add(crownTop(E.crown));
    add(cokeBottle(E.coke));
    add(wedgeLine(E.wedge));
    add(chamferCorners(E.chamfer));
    add(aeroPlan(E.aero));
    add(shoulderCrease(E.crease));
    add(pontoonWaist(E.fender));
    /* fast was in BODY_ERA forever but never applied — modern rooflines
     * were staying square because of that miss */
    add(fastback(E.fast));
    if (extra) for (var i = 0; i < extra.length; i++) add(extra[i]);
    return anyOf(list);
  }
```

</details>

### 13. `tune:kernel.eraClamp` — score 2.2 · worst $0.0117

- **where:** `live/js/kernel.js` line 28, `eraClamp` · 2 branches, 0 listed options, 0 rolls
- **why Jev:** a number the designer set by hand could be set by the situation
- **the ask:** Given these readings, propose one value within the stated bounds and the single reason.
- **answer shape:** `{"value": 0, "bounds": [0, 0], "reason": "<one sentence>"}`
- **prompt:** ~339 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js
  function eraClamp(e) { return e < 0 ? 0 : (e > 7 ? 7 : e | 0); }
```

</details>

### 14. `speak:game.dispatchSympathy` — score 1.85 · worst $0.0121

- **where:** `live/js/game.js` line 6696, `dispatchSympathy` · 1 branches, 0 listed options, 0 rolls
- **why Jev:** the code puts words in a mouth; Jev could choose among the house's own lines by situation
- **the ask:** From this house's own line table, pick the line that fits this situation, or say none fits.
- **answer shape:** `{"lineId": "<id or none>", "reason": "<one sentence>"}`
- **prompt:** ~418 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js
  function dispatchSympathy() {
    if (!isHorrorRun()) return 0;
    var slip = 0;
    try { slip = horrorSlipFactor(); } catch (e) { slip = 0; }
    /* base sympathy on any horror call; more when ice/flood/snow is fighting you */
    return Math.min(1, 0.58 + Math.min(0.42, slip * 0.55));
  }
```

</details>

### 15. `advise:poles.braceTip` — score 1.8 · worst $0.0123

- **where:** `live/js/poles.js` line 280, `braceTip` · 0 branches, 0 listed options, 0 rolls
- **why Jev:** the code already tells the player something; Jev could tell them the right thing
- **the ask:** Given this player's state and these candidate lines, which single line helps most right now, or write a better one under 140 characters?
- **answer shape:** `{"line": "<≤140 chars>", "picked": "<candidate id or new>", "reason": "<one sentence>"}`
- **prompt:** ~466 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js
  function braceTip(width, y, braceSide, rise) {
    var half = width / 2;
    var len = Math.sqrt(half * half + rise * rise) || 1;
    var ux = -braceSide * half / len, uy = rise / len;   // foot -> tip
    var total = len + BRACE_OVER;
    return {
      x: braceSide * half + ux * total,
      y: y + uy * total,
      len: total
    };
  }
```

</details>

### 16. `tune:track.scaleFor` — score 1.5 · worst $0.0118

- **where:** `live/js/track.js` line 1312, `scaleFor` · 0 branches, 0 listed options, 0 rolls
- **why Jev:** a number the designer set by hand could be set by the situation
- **the ask:** Given these readings, propose one value within the stated bounds and the single reason.
- **answer shape:** `{"value": 0, "bounds": [0, 0], "reason": "<one sentence>"}`
- **prompt:** ~356 tokens in, 400 out max

<details><summary>the code as Jev would see it</summary>

```js

  function scaleFor(id) {
    return MP_SCALE[id] ||
           { start: 0, dir: 1, unit: 'mi', conf: 'along' };
  }
```

</details>

## Learnings for polyjev (recursive — read back before the next game)

- 16 candidate places across 41 files: advise 3, decide 6, speak 4, tune 3
- worst case per question at claude-sonnet-5: $0.0117–$0.0141; a $5 sweep buys 354+ questions of the dearest shape
- the ROADMAP names 7 deferred decision/advice promises — read them before the code; a promised advisor is a better slice than a found rng
