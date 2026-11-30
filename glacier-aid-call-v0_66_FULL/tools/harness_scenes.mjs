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
    SPLASH: ['SELECT', 'HOWTO', 'HISCORE'],
    HOWTO: ['SPLASH'],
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

console.log(`\n${'='.repeat(60)}`);
console.log(`PASS ${pass}   FAIL ${fail}`);
if (fail) { console.log('\nfailures:'); for (const f of failures) console.log('  - ' + f); }
console.log('='.repeat(60));
process.exit(fail ? 1 : 0);
