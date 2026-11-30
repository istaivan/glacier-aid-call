/* harness_scenes.mjs — the cutscene beat machine and the phase graph.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 * Douglas could not tell whether he was still in a cutscene. The fix was to
 * make SCRAMBLE and HANDOFF their own phases — which means the phase graph is
 * now something that can be wrong, so it is something that gets tested.
 *
 * The drawing needs a canvas and is not tested here; the SEQUENCING is pure
 * arithmetic and is exactly the part that strands a player in a scene that
 * never ends. Every scene is run to completion at several frame rates, and
 * every beat is asserted reachable.
 *
 *   node tools/harness_scenes.mjs
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

// The modules are browser globals; give them a window and evaluate them.
const win = { performance: { now: () => 0 } };
globalThis.window = win;

async function load(file) {
  const src = await readFile(join(ROOT, 'live', 'js', file), 'utf8');
  // eslint-disable-next-line no-new-func
  new Function('window', src)(win);
}

await load('cutscene.js');
const { Cutscene, SCENES, forMission, arrivalFor } = win.AidCutscene;

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else { fail++; failures.push(`${name} — ${detail}`); console.log(`  FAIL ${name}\n         ${detail}`); }
}

const ERA = {
  id: 'e2000', label: '2000s', year: 2006,
  rig: { body: 'box', paint: 0xf9f9f7, trim: 0xc8111a },
  rigs: [{ body: 'box', paint: 0xf9f9f7, trim: 0xc8111a }],
};

console.log('GLACIER AID CALL — cutscene harness\n');

// --- every scene completes, at every plausible frame rate ------------------
console.log('[completion] every scene ends, at 15/30/60/144 Hz');
for (const kind of Object.keys(SCENES)) {
  for (const hz of [15, 30, 60, 144]) {
    const s = new Cutscene(kind, ERA, {});
    const dt = 1 / hz;
    let n = 0;
    // 60 s of wall clock is far beyond any scene; if it has not ended by then
    // the player is stranded
    while (!s.done && n < 60 * hz) { s.update(dt); n++; }
    check(`${kind} @${hz}Hz completes`, s.done,
          `still running after ${(n * dt).toFixed(1)} s`);
    const drift = Math.abs(s.t - s.total);
    check(`${kind} @${hz}Hz ends on its total`, drift < 1e-6,
          `t=${s.t} total=${s.total}`);
  }
}

// --- every beat is actually reachable --------------------------------------
console.log('[beats] every declared beat is visited');
for (const [kind, def] of Object.entries(SCENES)) {
  const s = new Cutscene(kind, ERA, {});
  const seen = new Set();
  const dt = 1 / 120;
  while (!s.done) { seen.add(s.beat().id); s.update(dt); }
  seen.add(s.beat().id);
  for (const b of def.beats) {
    check(`${kind}: beat "${b.id}" reachable`, seen.has(b.id),
          `never entered; visited ${[...seen].join(', ')}`);
  }
  // beat u must stay in range or the eased draw values go wild
  const s2 = new Cutscene(kind, ERA, {});
  let bad = null;
  while (!s2.done) {
    const b = s2.beat();
    if (!(b.u >= 0 && b.u <= 1)) { bad = `${b.id} u=${b.u}`; break; }
    s2.update(dt);
  }
  check(`${kind}: beat progress stays in 0..1`, !bad, bad || '');
  check(`${kind}: total duration is sane (2-12 s)`,
        s.total >= 2 && s.total <= 12, `${s.total.toFixed(1)} s`);
}

// --- skip must always work -------------------------------------------------
console.log('[skip] a scene can always be skipped');
for (const kind of Object.keys(SCENES)) {
  const s = new Cutscene(kind, ERA, {});
  s.update(0.2);
  s.skip();
  check(`${kind}: skip ends it`, s.done && s.skipped, 'skip did not end the scene');
}

// --- past() must latch, never flicker --------------------------------------
console.log('[latching] past() is monotonic');
for (const [kind, def] of Object.entries(SCENES)) {
  const s = new Cutscene(kind, ERA, {});
  const latched = {};
  let broke = null;
  while (!s.done) {
    for (const b of def.beats) {
      const p = s.past(b.id);
      if (latched[b.id] && !p) { broke = `${b.id} un-latched at t=${s.t.toFixed(2)}`; }
      if (p) latched[b.id] = true;
    }
    if (broke) break;
    s.update(1 / 120);
  }
  check(`${kind}: past() never goes back to false`, !broke, broke || '');
}

// --- the right scene for the right mission ---------------------------------
console.log('[routing] missions map to the correct scenes');
{
  const cases = [
    [{ kind: 'RESPONSE', id: 'response_stjoe' }, 'scramble_stjoe', 'handoff-> load_scene'],
    [{ kind: 'RESPONSE', id: 'response_glacier' }, 'scramble_glacier', ''],
    [{ kind: 'TRANSPORT', id: 'transport_glacier' }, 'load_scene', ''],
    [{ kind: 'AIR', id: 'air_glacier' }, 'load_scene', ''],
  ];
  for (const [m, expectOpen] of cases) {
    const open = forMission(m, ERA, {});
    check(`${m.id}: opening scene is ${expectOpen}`, open.kind === expectOpen,
          `got ${open.kind}`);
  }
  check('AIR mission ends at the helicopter',
        arrivalFor({ kind: 'AIR', id: 'air_glacier' }, ERA, {}).kind === 'handoff_air',
        'wrong arrival scene');
  check('TRANSPORT mission ends at the hospital',
        arrivalFor({ kind: 'TRANSPORT', id: 'transport_glacier' }, ERA, {}).kind
          === 'handoff_hospital', 'wrong arrival scene');
  check('RESPONSE mission ends by loading the patient',
        arrivalFor({ kind: 'RESPONSE', id: 'response_glacier' }, ERA, {}).kind
          === 'load_scene', 'wrong arrival scene');
}

// --- the phase graph -------------------------------------------------------
console.log('[phases] no phase is a dead end');
{
  // Declared reachability, mirroring main.js's router. A phase that nothing
  // leads to, or that leads nowhere, is how a player gets stuck on a screen.
  const graph = {
    // X cycles SPLASH -> HOWTO -> CREDITS -> HISCORE -> SPLASH, so every
    // attract screen is reachable by one key and the loop closes
    SPLASH: ['SELECT', 'HOWTO', 'HISCORE', 'CREDITS'],
    HOWTO: ['SPLASH', 'CREDITS'],
    CREDITS: ['SPLASH', 'HISCORE'],
    HISCORE: ['SPLASH'],
    SELECT: ['DISPATCH', 'SPLASH'],
    DISPATCH: ['SCRAMBLE'],
    SCRAMBLE: ['PLAYING', 'DISPATCH'],
    PLAYING: ['JUNCTION', 'ARRIVED', 'GAMEOVER'],
    JUNCTION: ['PLAYING', 'ARRIVED', 'GAMEOVER'],
    ARRIVED: ['HANDOFF', 'ENTRY', 'HISCORE'],
    GAMEOVER: ['ENTRY', 'HISCORE'],
    HANDOFF: ['ARRIVED', 'GAMEOVER'],
    ENTRY: ['HISCORE'],
  };
  for (const [p, outs] of Object.entries(graph)) {
    check(`${p} has an exit`, outs.length > 0, 'dead end');
    for (const o of outs) {
      check(`${p} -> ${o} targets a real phase`, graph[o] !== undefined,
            `${o} is not in the graph`);
    }
  }
  // everything must be reachable from SPLASH
  const seen = new Set(['SPLASH']);
  const stack = ['SPLASH'];
  while (stack.length) {
    const p = stack.pop();
    for (const o of graph[p] || []) if (!seen.has(o)) { seen.add(o); stack.push(o); }
  }
  for (const p of Object.keys(graph)) {
    check(`${p} is reachable from SPLASH`, seen.has(p), 'orphaned phase');
  }
}

// ===========================================================================
// INITIALS ENTRY
//
// Douglas asked for the full character set and warned about the classic bugs:
// the selector skipping characters, running in a weird order, or one position
// going dead. Those all come from doing arithmetic on character CODES, which
// the old code did. It is index arithmetic now, and this proves it.
// ===========================================================================
console.log('\n[initials] the selector cannot skip, wrap wrong, or go dead');
{
  const scoreSrc = await readFile(join(ROOT, 'live', 'js', 'scores.js'), 'utf8');
  const w2 = {};
  globalThis.window = w2;
  // eslint-disable-next-line no-new-func
  new Function('window', scoreSrc)(w2);
  const S = w2.AidScores;
  const N = S.ALPHABET.length;

  check('alphabet is non-trivial', N > 40, `only ${N} characters`);
  check('alphabet has no duplicates',
        new Set(S.ALPHABET).size === N,
        `${N - new Set(S.ALPHABET).size} repeated`);
  check('alphabet starts at A', S.ALPHABET[0] === 'A', `starts ${S.ALPHABET[0]}`);
  check('alphabet contains digits', S.ALPHABET.includes('7'), 'no digits');
  check('alphabet contains punctuation', S.ALPHABET.includes('!'), 'no symbols');
  check('space is reachable', S.ALPHABET.includes(' '), 'no space');

  // cycling up N times must return to the start, visiting every glyph once
  for (const start of [0, 1, 13, N - 1]) {
    const seen = new Set();
    let i = start;
    for (let k = 0; k < N; k++) { seen.add(i); i = S.cycle(i, 1); }
    check(`up-cycle from ${start} visits all ${N} once`, seen.size === N,
          `only ${seen.size} distinct`);
    check(`up-cycle from ${start} returns home`, i === start, `ended at ${i}`);
  }
  for (const start of [0, 1, 13, N - 1]) {
    let i = start;
    for (let k = 0; k < N; k++) i = S.cycle(i, -1);
    check(`down-cycle from ${start} returns home`, i === start, `ended at ${i}`);
  }

  // up then down is identity, everywhere — the classic off-by-one killer
  let asym = null;
  for (let i = 0; i < N; i++) {
    if (S.cycle(S.cycle(i, 1), -1) !== i) { asym = i; break; }
  }
  check('up-then-down is identity at every index', asym === null,
        `broke at index ${asym}`);

  // no index can ever escape the array, whatever it is fed
  let escaped = null;
  for (const step of [-999, -N - 1, -1, 0, 1, N, N + 1, 5000]) {
    for (const i of [0, 7, N - 1]) {
      const r = S.cycle(i, step);
      if (!(r >= 0 && r < N && Number.isInteger(r))) escaped = `${i}+${step}=${r}`;
    }
  }
  check('cycle never leaves the array', escaped === null, escaped || '');
  check('charAt is defined for every index',
        S.ALPHABET.every((_, i) => typeof S.charAt(i) === 'string'),
        'a glyph came back undefined');

  // every one of the three positions must be independently live
  const idx = [0, 0, 0];
  for (let p = 0; p < S.NAME_LEN; p++) {
    const before = idx.slice();
    idx[p] = S.cycle(idx[p], 5);
    const moved = idx.filter((v, k) => v !== before[k]).length;
    check(`position ${p} moves, and moves alone`,
          moved === 1 && idx[p] !== before[p],
          `${moved} positions changed`);
  }
  check('all three positions ended distinct from start',
        idx.every((v) => v === 5), `got ${idx.join(',')}`);
}

/* --- THE DEDICATION SHIPS ------------------------------------------------
 *
 * Douglas: "make it critical, like it gets shipped, this sequence -- the
 * dedication splash."
 *
 * So it is asserted rather than assumed. This is the one screen in the game
 * that is not about the game, and it must not be able to fall out of the
 * rotation through a refactor, a page-count change, or a reworded line. */
console.log('\n[dedication] the last screen ships, and it is theirs');
{
  const u = await readFile(join(ROOT, 'live', 'js', 'ui.js'), 'utf8');
  check('the dedication page exists', /function drawDedication/.test(u),
        'missing entirely');
  check('it is the LAST page of the rotation',
        /CREDIT_PAGES\.length \+ 3\) \{ drawDedication/.test(u),
        'it is no longer the final screen before the title returns');
  for (const line of ['DEDICATED TO THE BRAVE MEN AND WOMEN',
                      'OF THE EMS, FIRE, POLICE AND',
                      'SEARCH & RESCUE SERVICES',
                      'WASHINGTON STATE',
                      'AND BRITISH COLUMBIA']) {
    check(`it still says "${line}"`, u.indexOf(line) >= 0,
          'the wording was changed or lost');
  }
  check('the loading vignette is drawn', /function dedicationScene/.test(u),
        'no animation behind the words');
  check('the vignette cycles between vehicles', /var kind = \(\(idx \* 7/.test(u),
        'it would show one scene forever');
  check('it is animated from a clock', /function creditTick/.test(u),
        'the scene would be frozen');
  const m = await readFile(join(ROOT, 'live', 'js', 'main.js'), 'utf8');
  check('the frame loop ticks that clock', /UI\.creditTick\(dt\)/.test(m),
        'nothing advances the animation');
}

console.log(`\n${'='.repeat(60)}`);
console.log(`PASS ${pass}   FAIL ${fail}`);
if (fail) { console.log('\nfailures:'); for (const f of failures) console.log('  - ' + f); }
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
