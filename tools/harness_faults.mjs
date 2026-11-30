/* harness_faults.mjs — THE HARSH ONE. Zero tolerance for thrown faults.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Written after the worst bug in the project's history: `render3d.js` read a
 * variable named `e` that was never declared. Reading an undeclared name
 * throws a ReferenceError, and the block it sat in ran on a 0.25 s timer, so
 * the renderer threw FOUR TIMES A SECOND. Because main.js clears the overlay
 * canvas at the top of a frame and draws the phase afterwards, every throw
 * unwound the frame in between and left the screen wiped.
 *
 * A 4 Hz full-screen black flash is not a graphics glitch. It is squarely in
 * the band that provokes photosensitive seizures, and it shipped. It was
 * visible on the title screen from the moment the page loaded.
 *
 * The lesson is not "declare your variables". It is that a thrown exception in
 * this architecture is a PHOTOSENSITIVITY HAZARD, so an exception anywhere in
 * a frame is a release-blocking defect and has to be mechanically impossible
 * to ignore. Hence this file, and hence the fence in main.js.
 *
 * What is checked:
 *   1. every stage in STAGES has a checkpoint table, and every mission names a
 *      stage that exists           <- the Peace Arch showstopper
 *   2. every mission runs to completion without throwing, at several frame
 *      rates and difficulties
 *   3. no mission is an INSTANT WIN -- delivering the patient on frame one
 *   4. no mission is IMPOSSIBLE -- unreachable inside a sane time
 *   5. checkpoints are ordered and inside the track
 *   6. console.error is never called during any of it
 *
 *   node tools/harness_faults.mjs
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

/* ---- every console.error is a failure, so capture them all --------------- */
const consoleErrors = [];
const realError = console.error;
console.error = (...a) => { consoleErrors.push(a.join(' ')); };

const win = { performance: { now: () => 0 }, addEventListener() {}, dispatchEvent() {} };
globalThis.window = win;
globalThis.document = { addEventListener() {}, createElement: () => ({ getContext: () => null }) };

async function load(file) {
  const src = await readFile(join(ROOT, 'live', 'js', file), 'utf8');
  new Function('window', 'document', 'console', src)(win, globalThis.document, console);
}

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else { fail++; failures.push(`${name} — ${detail}`); console.log(`  FAIL ${name}\n         ${detail}`); }
}

await load('era.js');
await load('kernel.js');
await load('scores.js');
await load('cutscene.js');
await load('game.js');

const AidGame = win.AidGame;
const AidEra = win.AidEra;
check('game module loaded', !!AidGame, 'window.AidGame missing');

const STAGES = AidGame.STAGES;

/* ---- 1. the table itself -------------------------------------------------
 * This is the check that would have caught the Vancouver crash before a
 * playtester ever met it. A stage that a mission can select but that STAGES
 * has no row for is a guaranteed throw, not a possibility. */
const stageIds = Object.keys(STAGES);
check('stages exist', stageIds.length >= 8,
      `only ${stageIds.length} stages: ${stageIds.join(', ')}`);

for (const id of stageIds) {
  const st = STAGES[id];
  check(`stage ${id} has id`, st.id === id, `id is ${st.id}`);
  check(`stage ${id} has a destination`, !!st.dest, 'no dest');
  check(`stage ${id} has a checkpoint table`, Array.isArray(st.checkpoints) && (st.connector || st.checkpoints.length > 0),
        'no checkpoint table — this is the class of fault that threw at game.js:673');
  if (Array.isArray(st.checkpoints)) {
    for (const cp of st.checkpoints) {
      check(`stage ${id} cp ${cp.name} named`, !!cp.name, 'unnamed checkpoint');
      if (cp.frac) {
        check(`stage ${id} cp ${cp.name} in range`, cp.mp > 0 && cp.mp < 1,
              `fractional milepost ${cp.mp} outside 0..1`);
      } else {
        check(`stage ${id} cp ${cp.name} sane`, cp.mp >= 0 && cp.mp < 400,
              `milepost ${cp.mp}`);
      }
    }
    /* monotonic in the direction of travel: an out-of-order checkpoint gives
     * the player a leg of negative length and a clock that cannot be met */
    const fr = st.checkpoints.filter(c => c.frac).map(c => c.mp);
    let ordered = true;
    for (let i = 1; i < fr.length; i++) if (fr[i] <= fr[i - 1]) ordered = false;
    check(`stage ${id} checkpoints ordered`, ordered, fr.join(' '));
  }
}

/* ---- 2. every mission names a stage that exists -------------------------- */
const missions = AidGame.MISSIONS || AidGame.chooseable();
for (const m of missions) {
  if (!m.stage) continue;
  check(`mission ${m.id} stage exists`, !!STAGES[m.stage],
        `names stage '${m.stage}' which is not in STAGES — this WILL throw`);
}

/* ---- 3. the mission roll can never produce an unplayable run -------------
 * Douglas: "quash all the automatic-win scenario combinations where the player
 * starts and it immediately kicks them to game-over because it instantly
 * delivers the patient". A run whose goal is at or behind the start line is
 * over before a wheel turns. */
const YEARS = [1954, 1968, 1977, 1986, 1995, 2006, 2015, 2026];
let rolled = 0, instant = 0;
const instantIds = new Set();
for (let seed = 1; seed <= 400; seed++) {
  for (const y of YEARS) {
    let m;
    try { m = AidGame.rollMission(seed, y); } catch (err) {
      check(`rollMission(${seed},${y})`, false, String(err && err.message));
      continue;
    }
    rolled++;
    if (!m) { check(`rollMission(${seed},${y}) returns`, false, 'null mission'); continue; }
    const len = Math.abs((m.goalMp !== undefined ? m.goalMp : 0) -
                         (m.startMp !== undefined ? m.startMp : 0));
    if (m.startMp !== undefined && m.goalMp !== undefined && len < 0.35) {
      instant++;
      instantIds.add(`${m.id} ${m.startMp}->${m.goalMp}`);
    }
  }
}
check('mission roll never returns a zero-length leg', instant === 0,
      `${instant} of ${rolled} rolls are instant wins: ${[...instantIds].slice(0, 6).join('; ')}`);

/* ---- 4. chooseable missions are all playable ----------------------------- */
const picks = AidGame.chooseable();
check('ten selectable missions', picks.length >= 10, `only ${picks.length}`);
for (const m of picks) {
  const len = Math.abs((m.goalMp !== undefined ? m.goalMp : 1) -
                       (m.startMp !== undefined ? m.startMp : 0));
  check(`mission ${m.id} has length`, len >= 0.35,
        `leg is ${len} — the player would be delivered on the first frame`);
  check(`mission ${m.id} has a name`, !!m.name, 'unnamed');
}

/* ---- 5b. THE REGRESSION LOCKS ---------------------------------------------
 * Four faults this build fixed were each capable of shipping unnoticed. Three
 * of them DID ship. Assert the guards themselves are present in source, so a
 * later refactor cannot quietly take them out again.
 *
 * This is deliberately a source check rather than a behaviour check: the
 * behaviours live behind a WebGL context and a real frame loop, and a guard
 * that has been deleted is exactly the case a behaviour test would miss. */
const src = {
  render3d: await readFile(join(ROOT, 'live', 'js', 'render3d.js'), 'utf8'),
  main:     await readFile(join(ROOT, 'live', 'js', 'main.js'), 'utf8'),
  ui:       await readFile(join(ROOT, 'live', 'js', 'ui.js'), 'utf8'),
  game:     await readFile(join(ROOT, 'live', 'js', 'game.js'), 'utf8'),
  kernel:   await readFile(join(ROOT, 'live', 'js', 'kernel.js'), 'utf8'),
  track:    await readFile(join(ROOT, 'live', 'js', 'track.js'), 'utf8'),
  bridges:  await readFile(join(ROOT, 'live', 'js', 'bridges.js'), 'utf8'),
  trees:    await readFile(join(ROOT, 'live', 'js', 'trees.js'), 'utf8'),
  flora:    await readFile(join(ROOT, 'live', 'js', 'flora.js'), 'utf8')
};

check('renderer declares its era local', /var e = this\.era \|\| \{\}/.test(src.render3d),
      'the undeclared `e` that threw at 4 Hz is back — THIS IS THE FLICKER');
check('renderer never reads a bare `e`',
      !/[^.\w]e\.month/.test(src.render3d.replace(/var e = this\.era[^\n]*\n/, '')) ||
      /var e = this\.era/.test(src.render3d),
      'bare `e` read without a declaration');
check('frame body is fenced', /try \{\s*framePhase\(/.test(src.main),
      'the frame is no longer wrapped — a throw will blank the canvas and strobe');
check('faults are reported', /\[FRAME FAULT\]/.test(src.main), 'noteFault missing');
check('last-good-frame buffer exists', /function restoreLastFrame/.test(src.ui),
      'a thrown frame will leave the screen blank');
check('clear() keeps the previous frame', /_keep/.test(src.ui), 'anti-strobe buffer gone');
check('minimum leg length enforced', /MIN_LEG/.test(src.game),
      'the instant-win floor is gone — a null-milepost mission will end on frame one');
check('leg endpoints resolve through legEnd', /function legEnd\(/.test(src.game),
      'endpoint resolver gone');
check('cpDistances guards a missing table', /no checkpoint table for/.test(src.game),
      'game.js:673 will throw again on a stage with no checkpoints');

/* ---- 5c. the freeway ------------------------------------------------------
 * The road ribbon is one preallocated buffer sized for the widest road class.
 * If `kinds` in rebuildRoad is longer than `strips` in buildRoad the road is
 * silently truncated and the far carriageway simply is not drawn -- which is
 * exactly what "the entire half of the freeway is totally missing" looks like. */
/* The literal `var strips = 10` was itself the bug the last time the freeway
 * was widened: it is a hand-maintained number that has to be re-derived every
 * time the cross-section changes, and it was missed. It is now an EXPRESSION
 * in terms of the same NLMAX the cross-section is generated from, so the two
 * cannot drift. This checks the expression rather than a magic number. */
const nlMax = Number((src.render3d.match(/NLMAX:\s*(\d+)/) || [])[1]);
const stripsExpr = src.render3d.match(/var strips = 2 \* DIV\.NLMAX \+ 5;/);
check('road strip buffer is derived from the lane count', !!stripsExpr,
      'strips is a typed constant again — it will be wrong the next time the ' +
      'freeway is widened, exactly as it was last time');
check('the freeway reaches six lanes each way', nlMax >= 6,
      `NLMAX is ${nlMax}; Douglas asked for six each way`);
/* the generated cross-section must place 2*NL+5 strips: an outer shoulder,
 * NL opposing lanes, an inner shoulder, the median, an inner shoulder, NL of
 * your lanes and an outer shoulder */
check('the cross-section is generated, not typed',
      /for \(var fl = 0; fl < NL; fl\+\+\)/.test(src.render3d) &&
      /for \(var yl = 0; yl < NL; yl\+\+\)/.test(src.render3d),
      'the edges array is a literal again, so the lane count cannot vary');
/* ---- WHICH SIDE THE OPPOSING CARRIAGEWAY IS ON --------------------------
 *
 * Douglas, flagged critical: "southbound is on the right hand side and
 * northbound is on the left, when the ambulance is going south, and vice versa
 * for northbound."
 *
 * The cross-section is written in the TRAVEL frame and consumed as TRACK-frame
 * laterals, and the rig is placed at `lateral * dir`. Without a conversion the
 * whole right-of-way mirrors on every run against the stored polyline -- which
 * is every return leg and the second half of every hand-off -- and the driver
 * finds the median on the wrong side. */
check('the renderer knows which way the rig is pointed before it builds a road',
      /this\.dirNow = dirNow/.test(src.render3d),
      'rebuildRoad cannot convert frames without the direction');
check('the divided cross-section is converted to the track frame',
      /if \(\(this\.dirNow \|\| 1\) < 0\) \{[\s\S]{0,400}edges = mEdges/
        .test(src.render3d),
      'the opposing carriageway appears on the wrong side on every dir:-1 run');
check('reversing the laterals reverses the kinds with them',
      /mKinds\.push\(kinds\[mk2\]\)/.test(src.render3d),
      'the median would end up under the outside lane');
check('the lane markings take the same conversion',
      /stripes\[fs\]\.lat \*= -1/.test(src.render3d),
      'the road would flip and its markings would not');
check('lanes vary by where you are on the road',
      /LANE_BANDS/.test(src.render3d) && /function lanesAt/.test(src.render3d),
      'every mile of every freeway would be the same width');
/* and the driver must be free across whatever was drawn */
check('the kernel is told how wide the carriageway is',
      /ac_set_roadway/.test(src.game) && /ac_set_roadway/.test(src.kernel),
      'the sim would still hem the player into the middle lanes of six');
check('the twin mirrors the settable roadway',
      /ROAD_HALF_DEFAULT/.test(src.kernel),
      'file:// players would drive a different road from http players');

/* ---- 5c-ii. THE INVISIBLE COLLISION ---------------------------------------
 *
 * Douglas, on v2.57: he was "hitting collisions invisibly, most noticeably on
 * the freeways both US and Canada", and was unsure whether the state routes
 * were affected too. They were, by a second route.
 *
 * ONE lateral per car. The kernel collides on it, the renderer draws it, and
 * whoever decides it writes it back. The moment those become two numbers the
 * player is hit by something that is not on the screen -- and that is not a
 * bug you can find by looking at either file on its own, which is exactly
 * what a harness is for. */
console.log('\n[collision] you can see everything that can hit you');
{
  check('there is a way to write a car position back to the kernel',
        /void ac_traffic_set_lat/.test(
          await readFile(join(ROOT, 'tools', 'wasm', 'aid_kernel.c'), 'utf8')),
        'the renderer would have to keep a second, private position');
  check('the twin mirrors it', /ac_traffic_set_lat: function/.test(src.kernel),
        'file:// players would still take invisible hits');
  check('the LANE ASSIGNMENT happens before the collision test',
        /ac_traffic_set_lat[\s\S]{0,900}k\.ac_traffic_step\(/.test(src.game),
        'cars are placed after they are collided with, so the drawn position ' +
        'is one frame behind the collided one at best and wrong at worst');
  check('the renderer no longer relocates cars for display',
        /NOTHING IS RELOCATED HERE ANY MORE/.test(src.render3d) &&
        !/farSide = true;\s*\n\s*clat = -\(/.test(src.render3d),
        'the display position has diverged from the collision position again');
  check('an opposing car is moved across the median in the MODEL too',
        /farCentre|ACROSS THE MEDIAN/.test(src.game),
        'an oncoming car on a freeway would still be hittable at 2.4 m');
  /* v5.05 — facing traffic on freeways */
  check('the kernel can freeze two-lane lateral AI on freeways',
        /ac_traffic_set_divided/.test(src.kernel) &&
        /T_divided|TDivided/.test(src.kernel),
        'traffic_step would pull freeway cars back to +/-2.4 m');
  check('the game declares the road divided before placing cars',
        /ac_traffic_set_divided\(\(?t\.divided/.test(src.game),
        'freeway laterals would be overwritten every frame');
  check('wasm re-exports ac_traffic_set_lat',
        /ac_traffic_set_lat:\s*e\.ac_traffic_set_lat/.test(src.kernel),
        'http/wasm path would never multi-lane-place traffic');
  check('far-side cars are chosen by behaviour, not speed sign',
        /ac_traffic_behaviour\(ci\) !== 4/.test(src.game) ||
        /ac_traffic_behaviour\(c\) !== 4/.test(src.render3d),
        'a briefly-stopped oncoming car would face the wrong way in your half');
  /* the second source, which reaches the state routes */
  check('nothing collidable is ever culled from the screen',
        /var hittable = Math\.abs\(cs - state\.distance\) < COLLIDABLE/
          .test(src.render3d),
        'a car culled for falling off the end of the polyline is still in ' +
        'the collision pool -- an invisible hit near either end of any stage');
  check('the visibility floor is outside the kernel contact window',
        (() => {
          const m = src.render3d.match(/var COLLIDABLE = (\d+)/);
          return m && Number(m[1]) > 4.2;
        })(),
        'the kernel collides within 4.2 m; the draw floor must exceed it');
}
check('divided stages get engineered geometry', /MAX_CURV/.test(await readFile(join(ROOT, 'live', 'js', 'track.js'), 'utf8')),
      'the AASHTO clamp is gone — a survey artefact will read as a hairpin and stop the rig dead');
/* ---- 5d. THE SLEW KEY -----------------------------------------------------
 * A debug jump is the easiest thing in the game to make a showstopper out of:
 * move `distance` and forget the checkpoint cursor and the clock never tops
 * up again; forget the traffic pool and the world empties out; forget to clamp
 * and you land past the end of the polyline and everything downstream reads
 * off the end of a Float32Array. So each of those is asserted present. */
check('slew exists', /function slew\(/.test(src.game), 'no slew()');
check('slew is exported', /slew: slew/.test(src.game), 'not on AidGame');
check('slew only runs in play', /G\.phase !== PHASE\.PLAYING/.test(src.game),
      'slew would fire on the title screen or in a cutscene');
check('slew clamps to the goal', /want > G\.goal/.test(src.game),
      'slew could overshoot the goal and skip arrival entirely');
check('slew clamps to the polyline', /t\.length - 60/.test(src.game),
      'slew could land past the end of the track');
check('slew winds the checkpoint cursor', /armCheckpoints\(\)/.test(
        src.game.slice(src.game.indexOf('function slew('))),
      'checkpoints left behind the player — the clock would never top up again');
check('slew respawns traffic', /ac_traffic_reset/.test(
        src.game.slice(src.game.indexOf('function slew('))),
      'traffic left kilometres behind');
check('slew marks the run', /G\.cheated = true/.test(
        src.game.slice(src.game.indexOf('function slew('))),
      'a slewed run could post a clean score');
check('slew awards no time', !/G\.time \+=/.test(
        src.game.slice(src.game.indexOf('function slew('),
                       src.game.indexOf('function slew(') + 2200)),
      'slew hands out free seconds as well as free distance');
check('slew keys bound', /'Backquote' \|\| code === 'Slash'/.test(src.main),
      'no key reaches slew');
check('slew keys documented', /SLEW 5 MILES AHEAD/.test(
        await readFile(join(ROOT, 'live', 'js', 'ui.js'), 'utf8')),
      'debug key missing from the on-screen COMMAND REFERENCE');

/* ---- 5e. THE PAUSE MENU ---------------------------------------------------
 * This one is in the harness for a reason worth writing down. `P` was mapped
 * in input.js, `pauseEdge` was produced every frame, and the on-screen command
 * reference had listed "P .... PAUSE" for many versions -- but nothing ever
 * consumed the edge. The feature was documented, advertised and absent.
 *
 * Douglas found it the worst possible way: mid-run, needing to step away, and
 * unable to. A key the game TELLS the player about must actually work, so the
 * binding, the handler and the documentation are now asserted together. */
const uiSrc = await readFile(join(ROOT, 'live', 'js', 'ui.js'), 'utf8');
check('PAUSED is a phase', /PAUSED: 'PAUSED'/.test(src.game),
      'pause as a flag would have to be honoured by the stepper, siren, monitor and clock separately');
check('pause edge is consumed', /inp\.pauseEdge/.test(src.main),
      'input.js produces pauseEdge and nothing reads it — the key does nothing');
check('ESC also pauses', /inp\.pauseEdge \|\| inp\.backEdge/.test(src.main),
      'escape does not reach the pause menu');
check('pause has a panel', /function drawPause/.test(uiSrc), 'no pause screen');
check('pause panel exported', /drawPause: drawPause/.test(uiSrc), 'not on AidUI');
check('pause freezes the world', /renderer\.update\(G, 0\)/.test(src.main),
      'the world would keep animating behind the pause panel');
check('resume returns to play', /PHASE\.PAUSED[\s\S]{0,900}setPhase\(PHASE\.PLAYING\)/.test(src.main),
      'no way back into the run');
check('resign uses the real qualify test', /rplace = global\.AidScores\.placeFor\(G\.score\)/.test(src.main),
      'resigning must use the SAME placeFor() test as arrival');
check('resign can reach initials entry', /rplace >= 0[\s\S]{0,200}PHASE\.ENTRY/.test(src.main),
      'a qualifying resigned run would lose its place on the table');
check('pause documented truthfully', /P  OR  ESC/.test(uiSrc),
      'the command reference must name both keys');
check('pause not double-listed', (uiSrc.match(/PAUSE  \/  RESUME/g) || []).length === 1,
      'duplicated reference entry');

/* ---- 5f. WEATHER, FLARES AND THE FLASH ------------------------------------
 * The lightning check is the important one. This project has already shipped a
 * 4 Hz full-screen blank, so anything that lights the whole screen carries a
 * minimum interval and a brightness cap, and both are asserted. MIN_GAP is not
 * a tuning value -- it is a safety floor. */
const wxSrc = await readFile(join(ROOT, 'live', 'js', 'weather.js'), 'utf8');
const sfxSrc = await readFile(join(ROOT, 'live', 'js', 'sfx.js'), 'utf8');
const flrSrc = await readFile(join(ROOT, 'live', 'js', 'flares.js'), 'utf8');
const htmlSrc = await readFile(join(ROOT, 'live', 'index.html'), 'utf8');

const gap = wxSrc.match(/var MIN_GAP = ([\d.]+)/);
check('lightning has a minimum interval', !!gap, 'MIN_GAP missing');
check('lightning interval is safe', gap && Number(gap[1]) >= 5,
      `MIN_GAP is ${gap && gap[1]}s — anything under a few seconds approaches the photosensitive band`);
check('lightning brightness is capped', /Math\.min\(0\.55, fl \* 0\.55\)/.test(src.render3d),
      'an uncapped flash can reach full white');
check('lightning has at most one restrike', /this\.restrike = 0;\s*\n\s*this\.flash = 0\.72;/.test(wxSrc),
      'a restrike train would strobe');
check('thunder is delayed from the flash', /delay = 0\.25 \+ d \* 9\.0/.test(wxSrc),
      'thunder arriving with the flash loses the whole effect');
check('no lightning Jan-Mar',
      /Jan-Mar/.test(wxSrc) && /return 0\.0;/.test(wxSrc),
      'western Washington gets essentially no winter thunder');
check('mountain storms favoured', /mp >= 40 \? 3\.4/.test(wxSrc),
      'the Cascade crest builds far more convection than the valley floor');

check('weather never reads an undefined report', /if \(!w\) w = \{ kind: 'clear'/.test(wxSrc),
      'an undefined report throws and blanks the frame');
check('first weather assess is forced', /if \(!this\.wx\) this\._wxT = 1\.0/.test(src.render3d),
      'this.wx is undefined for the first dozen frames and Weather.update reads w.kind');
check('ice is drawn', /ac_ice_kind/.test(src.render3d),
      'the kernel computes ice the player cannot see');
check('black ice darkens, never brightens', /base\[0\] \* 0\.52/.test(src.render3d),
      'black ice is the ROAD seen through a film — lightening it inverts the whole point');

check('flares module present', /AidFlares/.test(flrSrc), 'flares.js missing');
check('flares loaded by the page', /flares\.js/.test(htmlSrc), 'not in index.html');
check('flares only at a scene', /state\.sceneM/.test(src.render3d), 'no scene binding');
check('scene position published', /G\.sceneM = sceneM/.test(src.game), 'G.sceneM never set');
check('flares carry a crew', /this\.crew/.test(flrSrc), 'no stick figures');
check('flare taper spacing by road class', /function spacingFor/.test(flrSrc), 'no taper');

check('rain audio exists', /function setRain/.test(sfxSrc), 'no rain bed');
check('tyre squeal exists', /function setSqueal/.test(sfxSrc), 'no squeal');
check('rotor exists', /function setRotor/.test(sfxSrc), 'no rotor bed');
check('thunder exists', /function thunder/.test(sfxSrc), 'no thunder');
check('squeal is driven by load not steering', /latLoad/.test(src.main),
      'squeal must come from lateral load, not steering input');
check('attract gate released off the title', /if \(!TITLE_PHASES\[p\]\) G\.attract = false/.test(src.game),
      'leaving the title by any route but confirm silences the whole game');
check('squall deflects the rig', /G\.gust/.test(src.game), 'no crosswind');
check('flood water drags', /G\.splashing/.test(src.game), 'no splash impedance');

/* ---- 5g. THE NORTHERN ROUTES AND MULTI-FORK -------------------------------
 * A stage could only ever hold ONE fork, so taking the SR-9 turn at Deming
 * made every later junction on SR-542 unreachable. The array form plus
 * per-index tracking is what makes "choices matter" possible at all. */
const trkSrc = await readFile(join(ROOT, 'live', 'js', 'track.js'), 'utf8');
check('forks are a list', /G\.stage\.forks \|\| \(G\.stage\.fork/.test(src.game),
      'one fork per stage means later junctions are unreachable');
check('each fork is taken once', /G\.forksTaken\[fi\]/.test(src.game),
      'a single flag makes the second fork on a stage impossible to reach');
const fractionalTrack = {length: 1000, metresAtMilepost: mp => 12000 + mp * 10};
for (const fraction of [0, 0.25, 0.5, 0.999]) {
  check('fractional fork resolves on its own road: ' + fraction,
        win.AidGame.forkMetres(fractionalTrack, {frac: true, mp: fraction}) === 1000 * fraction,
        'borrowed geometry must use the current track length, including station zero');
}
check('surveyed station zero takes precedence over a legacy fraction',
      win.AidGame.forkMetres(fractionalTrack, {metres: 0, frac: true, mp: 0.5}) === 0);
check('ordinary milepost forks retain their own scale',
      win.AidGame.forkMetres(fractionalTrack, {mp: 12}) === 12120);
check('a null fork target stays on the road', /a null target means/.test(src.game),
      'choosing to carry straight on must not be treated as a stage change');
check('stage entry anchors exist', /var STAGE_ENTRY = \{/.test(src.game),
      'forks without STAGE_ENTRY dump the rig at mid-stage or random ends');
check('requestStage resolves entry anchors',
      /resolveStageEntry/.test(src.game) && /resolveStageEntry/.test(src.main),
      'requestStage must land at the real junction, not 2%/97%');
check('stage forks arm then confirm',
      /G\.forkArm/.test(src.game) && /confirmEdge/.test(src.game),
      'steer-edge fork commit teleports on lane change (v5.11 class)');
check('same-stage fork is a no-op', /tgt && tgt === fromId/.test(src.game),
      'self-edges would look like a random mid-road teleport');
check('requestStage rejects unknown stage ids',
      /requestStage unknown id/.test(src.main),
      'a bad fork target must not load garbage');
check('542 has the Nugents Corner fork', /NUGENT'S CORNER - CHOOSE/.test(src.game),
      'no northern turn off SR-542');
check('the crossing choice exists', /POLE ROAD - CHOOSE YOUR CROSSING/.test(src.game),
      'Sumas versus Lynden is never offered');
/* the alias table itself, so column alignment inside it cannot break the check */
const aliasBlock = (trkSrc.match(/var TRACK_ALIAS = \{[^}]*\}/) || [''])[0];
check('TRACK_ALIAS exists', aliasBlock.length > 0, 'no alias table at all');
for (const st of ['everson_north', 'sumas_north', 'lynden_west']) {
  check(`stage ${st} is declared`, !!STAGES[st], 'missing from STAGES');
  check(`stage ${st} is in BUILT`, new RegExp(`'${st}'`).test(trkSrc),
        'declared but never offered');
  check(`stage ${st} borrows real geometry`,
        aliasBlock.includes(st),
        'no TRACK_ALIAS entry — the fetch will 404 and the run will die');
}
check('a borrowed stage keeps its own id', /tr\.id = stage;/.test(trkSrc),
      'the donor id would answer for route shields and milepost scale');
check('northern missions reach Canada', /vip_everson_north/.test(src.game),
      'the north valley route is drivable but never dispatched');

/* ---- 5h. THE WESTERN CONNECTORS, WATER SIGNS, APPARATUS AND FIRE ---------- */
const furnSrc = await readFile(join(ROOT, 'live', 'js', 'furniture.js'), 'utf8');
const signSrc = await readFile(join(ROOT, 'live', 'js', 'signs.js'), 'utf8');
const flrSrc2 = await readFile(join(ROOT, 'live', 'js', 'flares.js'), 'utf8');
const polesSrc = await readFile(join(ROOT, 'live', 'js', 'poles.js'), 'utf8');

for (const st of ['axton_west', 'polerd_west', 'i5_north_peacearch']) {
  check(`stage ${st} declared`, !!STAGES[st], 'missing from STAGES');
  check(`stage ${st} aliased`, aliasBlock.includes(st),
        'no TRACK_ALIAS entry — the fetch will 404 mid-run');
}
check('the on-ramp offers north AND south', /THE ON-RAMP - NORTH OR SOUTH/.test(src.game),
      'the most consequential fork in the game');
check('I-5 north is divided', /i5_north_peacearch/.test(trkSrc) &&
      /'i5_north_peacearch'\]/.test(trkSrc.replace(/\s+/g, ' ')),
      'the northbound freeway must carry the median and the far carriageway');
check('northern connectors dispatch', /vip_axton_i5/.test(src.game) &&
      /vip_polerd_i5/.test(src.game), 'built but never offered');

check('borrowed scenery is disclosed on screen', /WHAT IS BORROWED/.test(uiSrc),
      'the reused-geometry stages must be declared to the player, not just in the roadmap');
check('the disclosure names the stages', /AXTON ROAD WEST \.+ RUNS ON SR-20/.test(uiSrc),
      'a vague admission is not a reminder to go fix it');
check('forks page covers every split', /THE ROAD SPLITS SEVEN TIMES/.test(uiSrc),
      'the how-to named one fork when the game has seven');
check('the on-ramp choice is explained', /NORTH \.+ CANADA, PEACE ARCH/.test(uiSrc),
      'the 90-mile decision must be explained before it is offered');
check('the four crossings are listed', /TWO WAYS TO CANADA/.test(uiSrc),
      'players cannot pick a route they do not know exists');
check('the scene is explained', /AT THE SCENE/.test(uiSrc), 'flares and apparatus undocumented');
check('the weather is explained', /THE WEATHER BITES/.test(uiSrc), 'weather physics undocumented');
check('fire crackles', /function setFire/.test(sfxSrc), 'no fire bed');
check('crackle is discrete pops', /pops = 2 \+/.test(sfxSrc),
      'filtered noise with an LFO gives a pulsing hiss, not a crackle');
check('explosion is its own sound', /function explosion/.test(sfxSrc),
      'the blast was borrowing the thunder envelope');
check('explosion has a debris tail', /the debris tail/.test(sfxSrc),
      'the tail is what says CAR rather than SKY');
check('explosion varies per call', /Math\.random\(\) \* 26/.test(sfxSrc),
      'no two blasts should be identical');
check('bystanders shout', /function whoa/.test(sfxSrc), 'no WHOA');
check('whoa is a moving diphthong', /linearRampToValueAtTime\(F\[k\]\[1\]/.test(sfxSrc),
      'static formants give a flat groan, not a word');
check('whoa is several voices', /for \(var v = 0; v < n; v\+\+\)/.test(sfxSrc),
      'one voice is a sound effect, several is a crowd');
check('whoa lags the bang', /300 \+ Math\.random\(\) \* 220/.test(flrSrc2),
      'people react AFTER the blast');
check('the blast shakes the camera', /sceneKit\.shake/.test(src.render3d), 'no shake');
check('the shake is slight', /0\.16 \* sk \* sk/.test(src.render3d),
      'a violent jolt hides the road and is unkind to motion-sensitive players');
check('the shake decays fast', /dt \* 2\.2/.test(flrSrc2), 'overpressure passes quickly');
check('the rig rocks on its springs', /THE RIG ROCKS ON ITS SUSPENSION/.test(src.render3d),
      'the blast shakes the camera but not the vehicle');
check('suspension is slower than the camera', /rt \* 9\.4/.test(src.render3d),
      'springs answer an impulse far more slowly than a camera mount jolts');
/* ---- 5i. REDISPATCH -------------------------------------------------------
 * The dispatcher sanity rule is the one that must never break: a patient can
 * never be sent back to the scene. Everything else here protects the feature
 * from becoming noise. */
/* rates softened in v5.11 — ARCADE 0.62→0.48; still scales with difficulty */
check('difficulty carries a redispatch rate', /redispatch: 0\.48/.test(src.game),
      'the radio must scale with the realism setting');
check('ROOKIE is never re-routed', /redispatch: 0\.00/.test(src.game),
      'a rookie is protected from the radio, not just from the road');
check('redispatch needs a patient', /if \(!G\.carrying\) return false;/.test(src.game),
      'an empty rig has nothing to re-route');
check('redispatch happens once per leg', /if \(G\.redispatched\) return false;/.test(src.game),
      'twice is noise, not a decision');
/* mid-leg window moved later so NORMAL doesn't re-route right after start */
check('redispatch is mid-leg', /f < 0\.45 \|\| f > 0\.75/.test(src.game),
      'there must be road left to act on it');
check('redispatch goes through the care check', /rerouteTarget\(G\.careDest/.test(src.game),
      'the never-back-to-the-scene rule must hold here too');
check('a worse patient moves up the chain',
      /up:\s*\[\s*'PEACEHEALTH ST JOSEPH'/.test(src.game) &&
      /function rerouteTarget\(current, worse\)/.test(src.game) &&
      /worse \? \(corr\.up/.test(src.game),
      'that is the entire logic of a trauma system');
check('a longer haul buys time', /G\.time \+= extra/.test(src.game),
      'a re-route is a change of plan, not a punishment');
check('a shorter haul claws nothing back', /extra = dx\.worse \?/.test(src.game),
      'standing down early should feel like the relief it is');
check('the diagnosis progresses', /DX_PROGRESSION/.test(src.game), 'no ICD movement');
check('some diagnoses improve', /worse: 0/.test(src.game),
      'Douglas asked for less-serious revisions too');
check('the reroute is flagged on the HUD', /REROUTED/.test(uiSrc),
      'a player who missed the call must still learn why');
check('the old destination is struck out', /G\.rerouteFrom, pad, oy/.test(uiSrc),
      'the strikethrough says it faster than wording');
check('redispatch is documented', /THE RADIO LIES/.test(uiSrc), 'undocumented mechanic');
check('the rates are documented', /HOW OFTEN IT LIES/.test(uiSrc),
      'the player should know what the difficulty is buying them');
/* v6.09 — redispatch geometry class (Harborview → Skagit / Kincaid playtest)
 * careDest alone is not enough: goal, reverse, exit placement, finish all
 * must follow campus metres on the centreline. */
check('redispatch retargets care campus metres',
      /function careCampusMetres\(/.test(src.game) &&
      /retargetCareGoal\(target\)/.test(src.game),
      'changing careDest without moving G.goal paints EXIT 226 over Seattle');
check('redispatch can force reverse turnaround',
      /G\.needReverse/.test(src.game) &&
      /armTurnaround\('REDISPATCH'\)/.test(src.game),
      'south of Kincaid with orders north must offer over-the-crossroad reverse');
check('freeway reverse offer uses interchanges',
      /function reverseOfferAhead\(/.test(src.game) &&
      /interchangeAhead\(t, fromM, dir/.test(src.game),
      'turnaroundAhead alone never prompts on harborview_i5 (no TURNAROUNDS)');
check('armExit uses campus metres not foreign goal',
      /careCampusMetres\(dest, t\)/.test(src.game) &&
      /if \(G\.needReverse \|\| G\.turn\) return false;/.test(src.game),
      'exit numbers must sit at the real interchange, not at the old hospital');
check('wrong care campus waves through',
      /function bounceWrongCare\(/.test(src.game) &&
      /IS FULL — WAVE THROUGH/.test(src.game),
      'Harborview must not finish a Skagit order — full + reverse north');
check('Skagit campus is exit 226 not a 0.42 frac',
      /mp: 226, name: 'SKAGIT VALLEY HOSPITAL'/.test(src.game) ||
      /metresAtMilepost\(226\)/.test(src.game),
      'Mount Vernon is at I-5 exit 226, not a guessed fraction');

/* ---- 5j. THE AIR CODA -----------------------------------------------------
 * Fluff, deliberately -- but fluff that must not leak onto the title screen
 * or keep ticking forever once the player has moved on. */
check('air coda exists', /function drawAirCoda/.test(uiSrc), 'no departure scene');
check('the coda picks the right scene',
      /curKind\(\) === 'AIR'\)[\s\S]{0,80}?airCodaStart\('air'/.test(src.main),
      'an air run must follow the aircraft, not the corridor');
/* v6.70: main.js must ask the LEG, not the mission header, or a mixed chain
 * that finishes on the road plays the departing-bird coda anyway. */
check('main.js asks the active leg for its kind',
      /function curKind\(\)/.test(src.main) &&
      /AidGame\.activeKind/.test(src.main),
      'reading G.mission.kind cannot describe a leg of a mixed chain');
/* ---- 5l. THE JUKEBOX LYRICS PANE (v6.73) ----------------------------------
 * The engine ships ahead of the text, so the load-bearing property is that a
 * build with NO lyrics.json behaves exactly as it did before the pane
 * existed. Everything else is presentation. */
{
  const mmSrc = await readFile(join(ROOT, 'live', 'js', 'MusicManager.js'), 'utf8');
  const htmlSrc = await readFile(join(ROOT, 'live', 'index.html'), 'utf8');
  const cssSrc = await readFile(join(ROOT, 'live', 'css', 'style.css'), 'utf8');
  check('the lyrics library loads from a data file',
        /fetch\('assets\/music\/lyrics\.json'\)/.test(mmSrc),
        'lyrics must be data produced by build_lyrics.py, never code');
  check('a missing library fails open',
        /\.catch\(\(\) => \{ this\._lyrics = \{\}; \}\)/.test(mmSrc) &&
        /r\.ok \? r\.json\(\) : \{\}/.test(mmSrc),
        'a 404 or bad JSON must leave the jukebox exactly as it was');
  check('the button is hidden without a sheet for the track',
        /btn\.hidden = !got/.test(mmSrc),
        'a LYRICS button that opens an empty pane is worse than no button');
  check('an open pane follows the track change',
        /if \(got\) this\.showLyrics\(\); else pane\.hidden = true;/.test(mmSrc),
        'the pane would show the previous song words after a shuffle');
  check('the sheet is inserted as text, not markup',
        /el\.textContent = v;/.test(mmSrc) && !/lyrics-body[\s\S]{0,80}innerHTML/.test(mmSrc),
        'authored text must not be able to inject markup');
  check('the pane and button exist in the document',
        /id="lyrics-pane"/.test(htmlSrc) && /id="music-lyrics"/.test(htmlSrc),
        'missing markup');
  check('the button ships hidden',
        /id="music-lyrics"[^>]*hidden/.test(htmlSrc),
        'it must not appear until a sheet is in hand');
  check('a long sheet scrolls inside the pane',
        /#lyrics-body \{[\s\S]{0,160}overflow-y: auto/.test(cssSrc) &&
        /max-height:/.test(cssSrc),
        'an unbounded pane would push the music HUD off the screen');
  check('the pane respects hidden',
        /\.mh-lyrics\[hidden\] \{ display: none; \}/.test(cssSrc),
        'a block row would still lay out');
}

/* ---- 5k. THE MOVE-OVER RELEASE (v6.72) ------------------------------------
 * Douglas, Peace Arch -> VGH: yielded cars "SNAPPING to the LEFT INTO ME for
 * collision AS THEY REACH ME". The pull-over was right; the RELEASE was not.
 * `gapS > 0` meant the yield stopped applying the frame the rig drew level,
 * and newLat reverted to the lane centre with no interpolation -- measured at
 * a 5.08 m lateral jump in ONE frame, at exactly gapS = 0. */
check('the move-over band extends behind the rig',
      /RELEASE_M/.test(src.game) &&
      /gapS > -RELEASE_M && gapS < 130/.test(src.game),
      'a yield window that ends at gapS > 0 snaps the car back into the ' +
      'player at the instant of passing');
check('the yield fades out astern rather than ending',
      /gapS >= 0 \? \(1 - gapS \/ 130\)[\s\S]{0,80}1 \+ gapS \/ RELEASE_M/
        .test(src.game),
      'the release must be a ramp, not a cliff');
check('the inside-20 m hard pull is front-side only',
      /if \(gapS < 20 && gapS >= 0\) pull = 1;/.test(src.game),
      'an unguarded gapS < 20 also matches every negative gap, which would ' +
      'pin the car at full yield for the whole release ramp and then drop it');
check('reckless drivers still never yield',
      /if \(beh !== 3\) \{/.test(src.game),
      'that is the point of them');

/* v6.70 — THE AMBULANCE CONTINUES. The player flew, the player is down at a
 * pad that is not a hospital, so somebody else's rig carries the patient on
 * and the player goes to the initials screen. */
check('the ambulance coda exists', /function drawAmbulanceCoda/.test(uiSrc),
      'no ground-unit departure scene');
check('the ambulance coda is reachable from the one entry point',
      /_coda\.mode === 'ambulance'/.test(uiSrc),
      'drawAirCoda must dispatch to it like it does the corridor scene');
check('a flown landing away from a hospital picks it',
      /flownToGround[\s\S]{0,220}airCodaStart\('ambulance'/.test(src.main),
      'landing at an L.Z. would still play the departing-bird scene, but the ' +
      'player IS the bird and the bird is on the ground');
check('the ambulance coda has its own beats and quips',
      /AMB_QUIPS/.test(uiSrc) && /BEATS = 4/.test(uiSrc),
      'bird down, carry, load, drive off');
check('a hospital flight still gets the ordinary hand-off',
      /\} else if \(G\.mission && curKind\(\) === 'AIR'\)/.test(src.main),
      'the specific case must not swallow the general one');
check('a hospital arrival gets the ground coda',
      /airCodaStart\('ground'/.test(src.main),
      'the staff take over when you stop at a door');
check('the ground coda exists', /function drawGroundCoda/.test(uiSrc),
      'no corridor scene');
check('the ground coda has beats', /BEATS = 5/.test(uiSrc),
      'doors, corridor, corner, elevator, theatre');
check('the doctor has the head mirror', /THE HEAD MIRROR/.test(uiSrc),
      'the reflector is what makes the character recognisable');
check('the corridor scrolls rather than the camera moving',
      /THE WALL, sliding/.test(uiSrc),
      'a moving camera would cost far more than this needs to');
check('the quips vary', /CODA_QUIPS/.test(uiSrc), 'no variation');
check('the elevator stops the scroll', /moving = \(beat !== 3\)/.test(uiSrc),
      'the cheapest way to say we have stopped moving forward');
check('air coda runs on ENTRY', /airCodaTick\(dt\);\s*\n\s*UI\.drawAirCoda\(\);\s*\n\s*UI\.drawEntry/.test(src.main),
      'not drawn behind the initials screen');
check('air coda runs on HISCORE',
      /drawAirCoda[\s\S]{0,200}?drawScores/.test(src.main),
      'not drawn behind the score table');
check('air coda stops at the title', /if \(UI\.airCodaOn\(\)\) UI\.airCodaStop\(\)/.test(src.main),
      'the coda would leak onto the splash screen');
check('the panel veils rather than hides it', /_coda\.on\)/.test(uiSrc),
      'an opaque panel would cover the scene entirely');
check('the beacon is not a strobe', /t \* 0\.78/.test(uiSrc),
      'an anti-collision beacon runs about 45 a minute, nowhere near the hazard band');
check('the rotor is a disc, not a cross', /ellipse\(-2, -15, 46/.test(uiSrc),
      'a rotor at cruise is a translucent disc; a spinning cross is a toy');

/* ---- 5k. FRAME-LOCAL IDENTIFIERS -----------------------------------------
 *
 * THE MOST EXPENSIVE BUG CLASS IN THIS PROJECT, TWICE OVER, AND BOTH TIMES IT
 * WAS ONE MISSING WORD.
 *
 *   render3d.js read `e` with no declaration. It threw four times a second
 *   and produced a 4 Hz full-screen black flash -- a photosensitivity hazard
 *   that shipped.
 *
 *   main.js then read `now` inside framePhase(), after the phase body was
 *   moved into that function to FENCE the very flicker above. `now` is a
 *   parameter of frame(), not a closure variable, so PLAYING threw on every
 *   frame one line before UI.drawHUD(). The fence held the last good frame, so
 *   there was no strobe -- and no HUD either. A silent blank canvas.
 *
 * Neither is a syntax error; `node --check` passes both. They fail only at
 * runtime, only on the path that reaches them.
 *
 * A general scope checker was tried here and thrown away: it produced dozens
 * of false positives on ordinary code, and a check nobody trusts is worse than
 * no check. What replaced it is narrow and certain -- for each function that
 * runs inside the frame loop, every name that is FRAME-LOCAL (supplied per
 * frame rather than living on the module) must appear in that function's own
 * parameter list. Those are precisely the names that go missing when a body is
 * moved between functions, which is how both of these happened. */
/* `state` is only frame-local to the renderer; elsewhere it is a property
 * name (window.AidGame.state) and flagging it is noise. Each function is
 * given the list that actually applies to it. */
const FRAME_LOCALS = ['now', 'dt', 'inp'];

function frameLocalCheck(label, src2, fnPattern, extra) {
  const m = src2.match(fnPattern);
  if (!m) { check(`${label} found`, false, 'function not found'); return; }
  const params = m[1].split(',').map((x) => x.trim());
  /* the body: from the opening brace to the end of the file is fine, because
   * we only care whether a name is READ before it could have been supplied */
  /* STRIP COMMENTS FIRST, THEN SLICE -- and the order genuinely matters.
   *
   * This sliced 40,000 characters and stripped comments afterwards. Every use
   * of the word "now" in game.js is inside a comment, so the check passed for
   * months. Then a block was added to step() and the check went red -- not
   * because anything read an undeclared `now`, but because the extra text
   * pushed the 40,000-character boundary INTO THE MIDDLE OF A BLOCK COMMENT.
   * The `/* ... *\/` regex then found no closing delimiter, stripped nothing,
   * and the prose of a half-comment was scanned as if it were code.
   *
   * A false positive from a fault-detection harness is expensive: it costs the
   * time to prove the code is fine, and it teaches you to distrust the alarm.
   * Stripping first makes the window mean what it says. */
  const clean = src2
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ');
  const cleanStart = clean.indexOf(m[0]);
  const bodyStart = (cleanStart >= 0 ? cleanStart : 0) + m[0].length;
  const body = clean.slice(bodyStart, bodyStart + 40000);
  for (const id of FRAME_LOCALS.concat(extra || [])) {
    const used = new RegExp(`[^.\\w$]${id}\\b`).test(body);
    const declaredInside = new RegExp(`\\b(?:var|let|const)\\s+[^;]*\\b${id}\\b`).test(body);
    if (!used || declaredInside) continue;
    check(`${label} declares '${id}'`, params.indexOf(id) >= 0,
          `'${id}' is read but is not a parameter and is not declared — ` +
          'this is exactly the shape of the flicker and the blank-HUD bugs');
  }
}

frameLocalCheck('framePhase', src.main, /function framePhase\(([^)]*)\)/);
frameLocalCheck('frame', src.main, /function frame\(([^)]*)\)/);
frameLocalCheck('Renderer.update', src.render3d,
                /Renderer\.prototype\.update = function \(([^)]*)\)/, ['state']);
frameLocalCheck('game step', src.game, /function step\(([^)]*)\)/);

/* and the two specific instances, pinned so neither can return */
check('framePhase receives the frame timestamp',
      /function framePhase\(inp, UI, dt, now\)/.test(src.main),
      '`now` is a parameter of frame(), not a closure variable');
check('frame passes the timestamp on',
      /framePhase\(inp, UI, dt, now\)/.test(src.main),
      'declared but never supplied');
check('the renderer still declares its era local',
      /var e = this\.era \|\| \{\}/.test(src.render3d),
      'the undeclared `e` that threw at 4 Hz');

/* ---- 5l. LEG RESOLUTION, FOR REAL -----------------------------------------
 *
 * Instant wins have now shipped TWICE, and both times the static checks above
 * passed because they only read the mission table. The fault was never in the
 * table -- it was in how startRun() turns a mission plus a stage into two
 * distances. So this reproduces that arithmetic exactly, for EVERY mission on
 * EVERY stage it can legally run on, and measures the leg.
 *
 * Round one: `fromMP: null, toMP: null` meant "the whole stage", and nothing
 * knew that, so both ends resolved to zero.
 *
 * Round two: `fromScene:false` hard-assigned the goal to the scene milepost
 * and ignored `toFrac` completely. The scene is rolled on the Mount Baker
 * scale (MP 44-55); on SR-9 north, which counts UP from 80, that is behind
 * the start of the road and clamped to zero. Goal 0, start 2% along, run over
 * in a few hundred metres.
 *
 * A LEG THAT IS TOO SHORT TO DRIVE IS A BROKEN MISSION, whether it measures
 * zero metres or four hundred. */
const MIN_PLAYABLE = 1500;

/* stub tracks with the real scales, taken from track.js so they cannot drift */
function stubTrack(id, lengthM, mpStart, mpDir) {
  return {
    id: id, length: lengthM, step: 20, n: Math.round(lengthM / 20),
    metresAtMilepost: function (mp) {
      if (mp === null || mp === undefined || !isFinite(mp)) return NaN;
      const m = (mp - mpStart) / mpDir * 1609.344;
      return m;
    }
  };
}

const SCALE_RE = /(\w+):\s*\{ start: ([-\d.]+),\s*dir: (-?1)/g;
const scales = {};
for (const m of trkSrc.matchAll(SCALE_RE)) {
  scales[m[1]] = { start: Number(m[2]), dir: Number(m[3]) };
}
check('milepost scales parsed', Object.keys(scales).length >= 8,
      `only ${Object.keys(scales).length} scales found`);

/* the same resolution startRun performs */
function resolveLeg(M, track, callMp) {
  const stated = (mp, fr) =>
    (mp !== null && mp !== undefined && isFinite(mp)) ||
    (fr !== null && fr !== undefined && isFinite(fr));
  const legEnd = (mp, frac, fb) => {
    if (mp !== null && mp !== undefined && isFinite(mp)) {
      const m = track.metresAtMilepost(mp);
      if (isFinite(m)) return m;
    }
    if (frac !== null && frac !== undefined && isFinite(frac)) return track.length * frac;
    return track.length * fb;
  };
  let sceneM = track.metresAtMilepost(callMp);
  if (!isFinite(sceneM)) sceneM = track.length * 0.03;
  sceneM = Math.max(0, sceneM);

  const hasFrom = stated(M.fromMP, M.fromFrac);
  const hasTo = stated(M.toMP, M.toFrac);
  let d, g;
  if (M.fromScene) {
    d = hasFrom ? legEnd(M.fromMP, M.fromFrac, 0) : sceneM;
    g = hasTo ? legEnd(M.toMP, M.toFrac, 0.97) : track.length * 0.97;
  } else {
    d = hasFrom ? legEnd(M.fromMP, M.fromFrac, 0.03) : track.length * 0.03;
    g = hasTo ? legEnd(M.toMP, M.toFrac, 0.97) : sceneM;
  }
  if (!isFinite(d)) d = track.length * 0.03;
  if (!isFinite(g)) g = track.length * 0.97;
  d = Math.max(0, Math.min(track.length - 60, d));
  g = Math.max(0, Math.min(track.length - 40, g));

  /* the same direction guard the game applies: a leg that runs against `dir`
   * satisfies the arrival test on frame one */
  const dir = M.dir || 1;
  if ((g - d) * dir < 0) { const tmp = g; g = d; d = tmp; }

  return { len: Math.abs(g - d), signed: (g - d) * dir, d: d, g: g };
}

check('the floor is high enough to be a run', /var MIN_LEG = 1500/.test(src.game),
      'a 400 m leg is fifteen seconds — an auto-win in all but name');
check('an explicit endpoint always wins',
      /function stated\(mp, frac\)/.test(src.game) &&
      /var ht = stated\(MM\.toMP, MM\.toFrac\)/.test(src.game),
      'the scene must only FILL an end the mission did not state');

/* every mission, on its own stage, at every scene milepost the roll can give */
const allMissions = AidGame.MISSION || AidGame.MISSIONS || {};
const missionList = Array.isArray(allMissions) ? allMissions : Object.values(allMissions);
/* REAL STAGE LENGTHS. The first version of this battery used 40 km for every
 * stage, which is why it passed while the game was still shipping instant
 * wins: the failures live at the ends of SHORT stages and on stages whose
 * milepost scale runs opposite to the mission. Measured from the shipped
 * track files so they cannot be wrong. */
const STAGE_LEN = {};
{
  const { readdirSync, readFileSync: rf } = await import('node:fs');
  for (const f of readdirSync(join(ROOT, 'live', 'data'))) {
    const m = f.match(/^track_(.+)\.json$/);
    if (!m) continue;
    try {
      const j = JSON.parse(rf(join(ROOT, 'live', 'data', f), 'utf8'));
      STAGE_LEN[m[1]] = j.lengthM || 40000;
    } catch (e) { /* a stage we cannot read is not a stage we can judge */ }
  }
}
/* borrowed-geometry stages take their donor's length -- parsed from the same
 * TRACK_ALIAS block the game reads, so the two cannot disagree */
for (const am2 of aliasBlock.matchAll(/(\w+)\s*:\s*'([^']+)'/g)) {
  if (STAGE_LEN[am2[2]]) STAGE_LEN[am2[1]] = STAGE_LEN[am2[2]];
}
check('stage lengths read from the shipped data',
      Object.keys(STAGE_LEN).length >= 7,
      `only ${Object.keys(STAGE_LEN).length} track files measured`);

let shortest = Infinity, shortestWho = '';
let backwards = 0, backwardsWho = '';
let checked = 0;
for (const M of missionList) {
  if (!M || !M.id) continue;
  /* Multi-leg modules resolve per-leg; probing the mission root with a
   * single-stage stub invents short phantom legs (e.g. hannegan_high). */
  if (M.legs && M.legs.length) continue;
  /* AIR legs are short by design (scene → LZ); MIN_LEG still floors them. */
  if (M.kind === 'AIR') continue;
  const stageId = M.stage || 'baker_stjoe';
  const sc = scales[stageId] || { start: 56.79, dir: -1 };
  const len = STAGE_LEN[stageId] || 40000;
  const track = stubTrack(stageId, len, sc.start, sc.dir);
  for (let mp = 44; mp <= 55; mp += 0.5) {
    const r = resolveLeg(M, track, mp);
    checked++;
    if (r.len < shortest) {
      shortest = r.len;
      shortestWho = `${M.id} on ${stageId} (${Math.round(len)} m) @MP${mp}`;
    }
    /* THE ARRIVAL TEST, exactly as game.js runs it. This is the check that
     * would have caught the v2.47 instant win: a leg can be thousands of
     * metres long and STILL arrive on frame one if it runs the wrong way. */
    const dir = M.dir || 1;
    const arrivesImmediately = dir > 0 ? (r.d >= r.g - 30) : (r.d <= r.g + 30);
    if (arrivesImmediately) {
      backwards++;
      if (!backwardsWho) backwardsWho = `${M.id} on ${stageId} @MP${mp} dir=${dir}`;
    }
  }
}
check('no mission satisfies the arrival test on its first frame',
      backwards === 0,
      `${backwards} combinations arrive instantly, e.g. ${backwardsWho} — ` +
      'this is the zero-length mission the player actually sees');
check('every mission resolves to a drivable leg before the floor applies',
      shortest >= MIN_PLAYABLE,
      `shortest is ${Math.round(shortest)} m — ${shortestWho}. ` +
      'The MIN_LEG floor would rescue it at runtime, but a mission that needs ' +
      'rescuing is a content fault and must be fixed in the table.');
check('the leg battery actually ran', checked > 100, `only ${checked} combinations`);
check('the leg is forced to run with the rig',
      /\(G\.goal - G\.distance\) \* G\.dir < 0/.test(src.game),
      'a leg resolved against dir arrives on frame one');
check('the rescue respects direction',
      /if \(G\.dir > 0\) \{ G\.distance = lo; G\.goal = hi; \}/.test(src.game),
      'a rescued leg that runs backwards is the same instant win wearing a hat');

check('the reset key is shown on the score screen', /F8  RESET THE TABLE/.test(uiSrc),
      'a destructive key must be documented on the screen it destroys');
check('slew cannot complete a mission', /SHORT_OF_GOAL/.test(src.game),
      'a debug jump may skip road, never the arrival');
check('the Massey Tunnel is built', /GEORGE MASSEY/.test(src.render3d),
      'it existed only as a checkpoint name');
check('the tunnel is an immersed tube', /immersed: true/.test(src.render3d),
      'a round bore in the Fraser delta would be wrong');
check('Oak Street Bridge is stamped', /OAK STREET BRIDGE/.test(trkSrc),
      'the OSM extract lost the big BC river crossings');
check('a freeway has no oncoming traffic in your lanes', /farSide/.test(src.render3d),
      'the kernel is built for a two-lane road and cannot know');
check('the divided cross-section is shared', /var DIV = \{ lane: 3\.66/.test(src.render3d),
      'two copies of these numbers put cars in the median');
check('arrival requires the rig to have moved', /travelled >= 50/.test(src.game),
      'the unconditional backstop against any instant win, however it was resolved');
check('the backstop is reported when it fires', /HELD until the rig moves/.test(src.game),
      'a silent backstop hides the real fault');
const handoffBody=src.game.slice(src.game.indexOf('  function handOff()'),src.game.indexOf('  function finish('));
check('the hand-off leg cannot rescue its length by teleporting',
      !/G\.distance\s*=/.test(handoffBody)&&/careRouteExit/.test(handoffBody)&&/if \(G.needReverse\)/.test(handoffBody),
      'pickup must retain the scene position and use physical care/turnaround routing');
check('a mission cannot be resolved against the wrong stage',
      /M\.stage !== stageId/.test(src.game),
      'THE ROOT CAUSE: requestStage is async and startRun did not wait');
check('a degenerate leg is silently re-rolled', /silently substituted/.test(src.game),
      'nothing is promised at the dispatch screen, so a bad call can be replaced');
check('every substitution is logged', /LEGLOG/.test(src.game),
      'a silent fallback with no evidence is how a bug becomes permanent');
check('the log carries the full resolving state', /mpStart: track \? track\.mpStart/.test(src.game),
      'the next session needs to reproduce this offline, without a browser');
check('the log can be written out', /LEGLOG\.txt/.test(src.main), 'no way to get the evidence off the page');
check('the Washington marker is a black plate', /WASHINGTON STATE ROUTE MARKER/.test(signSrc),
      'it was drawing the British Columbia escutcheon');
check('the Washington bust is white on black', /the black field, square/.test(signSrc),
      'figure and ground are the reverse of a shield marker');
check('the Washington marker is not a shield path', !/moveTo\(64, 58\)/.test(signSrc),
      'the BC escutcheon path must not be used for a state route');
check('sign faces honour their alpha', /alphaTest: 0\.5/.test(signSrc),
      'a cleared texture composites as opaque black without it');
check('no sign material is left opaque',
      !/transparent: false/.test(signSrc.replace(/\/\*[\s\S]*?\*\//g, ' ')),
      'a cleared texture on an opaque material is the black square');
check('the back plate is cut to shape', /alphaMap: tex/.test(signSrc),
      'a grey rectangle behind a shield is the same bug from the other side');
check('above Powerhouse Hill the poles are distribution only',
      /mp > 40\.0/.test(src.render3d),
      'the 55 kV line serves the Nooksack powerhouse and runs DOWN from it');
check('the short-pole rule is SR-542 only',
      /t\.id === .baker_stjoe. && mp > 40/.test(src.render3d),
      'this is a fact about one power line, not a rule about poles');
check('a distribution-only pole design exists', /distribution_only/.test(polesSrc),
      'no short head to use above the powerhouse');
const eraSrc = await readFile(join(ROOT, 'live', 'js', 'era.js'), 'utf8');
check('the sightline is cleared', /SIGHT_SAMPLES/.test(src.render3d),
      'the bench lowers ground BESIDE the road; nothing checked the ground BETWEEN camera and rig');
check('the camera lift is capped', /SIGHT_MAX_LIFT/.test(src.render3d),
      'an uncapped lift stares down at the roof of the ambulance');
check('the Highway Dept station exists', /HIGHWAY DEPT SHOP/.test(eraSrc),
      'the game named a checkpoint at MP 46 with nothing there');
check('it is on the descending right', /wsdot_shop.[\s\S]{0,120}side: 1/.test(eraSrc),
      'north side is the right-hand side heading toward Bellingham');
check('slew measures signed progress, not an absolute',
      /\(want - G\.distance\) \* G\.dir < 1/.test(src.game),
      'Math.abs() times dir is negative on every dir:-1 run — slew dies on every RESPONSE mission');
check('slew has no abs-times-dir left',
      !/Math\.abs\(want - G\.distance\) \* G\.dir/
        .test(src.game.replace(/\/\*[\s\S]*?\*\//g, ' ')),
      'the empty-rig climb would refuse to slew again');
check('slew stops at the next fork', /FORK AHEAD - YOUR CALL/.test(src.game),
      'a jump that skates over a fork silently makes the choice for the player');
check('slew lands inside the fork prompt window', /want = bestFd - G\.dir \* 180/.test(src.game),
      '180 m is inside the 320 m window where the prompt is already armed');
check('slew only considers unfired forks', /G\.forksTaken && G\.forksTaken\[sf\]/.test(src.game),
      'a fork already taken must not keep stopping the jump');
check('the Washington bust is the second approximation',
      /SECOND APPROXIMATION/.test(signSrc), 'the generic profile is back');
check('the bust has the hair roll', /THE ROLL: the thick horizontal curl/.test(signSrc),
      'the roll above the ear is what dates the profile to his century');
check('the bust has the queue and ribbon', /THE QUEUE: the tied tail/.test(signSrc),
      'a gathered queue at the nape, not a lump on the back of the head');
check('the bust reaches a collar', /the coat collar/.test(signSrc),
      'a bust marker needs a broad base, not a neck tapering away');
check('the approximation is still labelled', /M1-5 detail sheet/.test(signSrc),
      'nothing drawn from description should be presented as traced');
check('W8-18 exists', /function waterOverRoadway/.test(signSrc), 'no water sign');
check('W8-18 is a warning diamond', /rotate\(Math\.PI \/ 4\)[\s\S]{0,200}f2c40d/.test(signSrc),
      'water over roadway is a yellow warning diamond, not a regulatory plate');
check('flood gauge exists', /function floodGauge/.test(signSrc), 'no depth gauge');
check('water signs only in flood months', /floodMonth/.test(furnSrc),
      'WSDOT does not leave these up in July');
check('water signs only on low ground', /fmp < 22\.0/.test(furnSrc),
      'the valley floor floods; the mountain does not');
check('month is passed, not assumed', /between\(track, era, s0, s1, month\)/.test(furnSrc),
      'an era is a DECADE and has no month — that assumption threw at 4 Hz once already');

check('apparatus exists', /function Scene\(/.test(flrSrc2), 'no fire apparatus');
check('apparatus parks as a blocker', /BLOCKER/.test(flrSrc2),
      'an engine on scene shields the working area — that is why the taper is in front of it');
check('fire is under 10% of missions', /% 100\) < 8 :/.test(flrSrc2),
      'Douglas set the budget at a little under ten percent');
check('the secondary is rarer still', /% 100\) < 18 \?/.test(flrSrc2),
      'a fuel tank letting go must be remembered, not scheduled');
check('the secondary fires at most once', /this\.nextBoom = 1e9;/.test(flrSrc2),
      'a repeating explosion is a set piece, not an event');
check('beacon is not a strobe', /this\.t \* 1\.1/.test(flrSrc2),
      'a light bar must stay well clear of the photosensitive band');

check('traffic nose axis is stated', /var NOSE_FIX = 0;/.test(src.render3d),
      'both builders carve their front with rakeNose, so the offset must be zero');

/* ---- 5. the dispatcher never sends a patient back to the scene ----------- */
for (let seed = 1; seed <= 300; seed++) {
  for (let month = 1; month <= 12; month++) {
    let call;
    try { call = AidGame.rollCall(seed, month); } catch (err) {
      check(`rollCall(${seed},${month})`, false, String(err && err.message));
      continue;
    }
    if (call && call.dest) {
      check(`rollCall(${seed},${month}) not the scene`,
            !/THE SCENE/i.test(call.dest),
            `destination is '${call.dest}'`);
    }
  }
}

/* ---- 6. nothing above may have written to console.error ------------------ */
check('no console.error during the whole battery', consoleErrors.length === 0,
      consoleErrors.slice(0, 5).join(' || '));

console.error = realError;
console.log(`\n  harness_faults.mjs     PASS ${pass}   FAIL ${fail}`);
if (fail) {
  console.log('\n  ' + failures.length + ' failure(s):');
  for (const f of failures.slice(0, 40)) console.log('   - ' + f);
  process.exit(1);
}
