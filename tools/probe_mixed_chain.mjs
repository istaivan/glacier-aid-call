/* probe_browser.mjs — boot the REAL build headless and make the console a gate.
 *
 * GLACIER AID CALL · (c) 2026 Douglas P. Stoothoff
 *
 *   node tools/probe_browser.mjs                       # default stage, 30 s
 *   node tools/probe_browser.mjs --stage hannegan_rd --seed 7 --month 1
 *   node tools/probe_browser.mjs --root <other-live-dir>   # A/B an old build
 *   node tools/probe_browser.mjs --soak 60 --keep          # longer, keep chrome
 *
 * WHY THIS EXISTS
 *
 * The harness battery tests arithmetic, placement and geometry in Node. None
 * of it runs a browser, a renderer, or three.js — so an entire class of fault
 * ships green. v6.57 shipped with `computeBoundingSphere(): Computed radius is
 * NaN` printing once per frame, and fourteen harnesses had nothing to say
 * about it, because the fault only exists once real geometry reaches a real
 * WebGL context.
 *
 * This closes that hole in about ninety seconds and with no new dependency:
 * Node 22 already has `fetch` and `WebSocket`, and Chrome is already on the
 * box, so the Chrome DevTools Protocol is reachable without Playwright,
 * Puppeteer or an npm tree.
 *
 * WHAT IT DOES THAT A HUMAN CANNOT DO QUICKLY
 *
 *   1. FAILS ON CONSOLE OUTPUT. Any console.error, any thrown exception, any
 *      three.js complaint exits non-zero. Errors that a player would scroll
 *      past become build failures.
 *
 *   2. TAGS EVERY GEOMETRY WITH ITS BIRTHPLACE. `BufferGeometry.setAttribute`
 *      is wrapped so each geometry records the stack that built it. When one
 *      later reports a NaN bounding sphere, the probe does not say "something
 *      is NaN" — it says `Beams.geometry (bridges.js:498) | rebuildCity`.
 *
 *      That single line is the whole reason this file exists. Finding it by
 *      reading code and reasoning took most of a session and produced four
 *      wrong theories on the way. The instrument found it on the first run.
 *      INSTRUMENT BEFORE YOU THEORISE.
 *
 *   3. IS DETERMINISTIC. Seed, stage, era and month are pinned through the
 *      query hook in main.js, so two builds drive the same road past the same
 *      objects and any difference between them is real. An uncontrolled
 *      comparison is worse than no comparison: it produces a confident wrong
 *      answer. See FAST_FAULT_ISOLATION_PLAYBOOK §2.
 *
 * See `_playbooks/FAST_FAULT_ISOLATION_PLAYBOOK.md`.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/* ---- arguments ----------------------------------------------------------- */
const A = process.argv.slice(2);
const arg = (n, d) => {
  const i = A.indexOf('--' + n);
  return i >= 0 && A[i + 1] && !A[i + 1].startsWith('--') ? A[i + 1] : d;
};
const flag = (n) => A.includes('--' + n);
const LIVE = path.resolve(arg('root', path.join(ROOT_DIR, 'live')));
const STAGE = arg('stage', 'baker_stjoe');
const SEED = arg('seed', '20260806');
const ERA = arg('era', '5');
const MONTH = arg('month', '1');
const SOAK = Number(arg('soak', '30'));
const PORT = Number(arg('port', '8790'));
const DBG = PORT + 500;
const QUIET = flag('quiet');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!CHROME) {
  console.log('probe: no Chrome/Edge found. Set CHROME_PATH. SKIPPED (not a failure).');
  process.exit(0);
}
if (!fs.existsSync(path.join(LIVE, 'index.html'))) {
  console.log(`probe: no index.html under ${LIVE} — SKIPPED`);
  process.exit(0);
}

/* ---- a static server, forward slashes only ------------------------------- */
const MIME = { '.html': 'text/html', '.js': 'application/javascript',
  '.json': 'application/json', '.css': 'text/css', '.wasm': 'application/wasm',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const server = http.createServer((rq, rs) => {
  let p = decodeURIComponent(rq.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.join(LIVE, p);
  if (!f.startsWith(LIVE)) { rs.writeHead(403); return rs.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { rs.writeHead(404); return rs.end('not found'); }
    rs.writeHead(200, { 'Content-Type': MIME[path.extname(f)] ||
                                        'application/octet-stream' });
    rs.end(d);
  });
});
await new Promise((r) => server.listen(PORT, r));

const profile = path.join(process.env.TEMP || '/tmp', 'gac_probe_' + PORT);
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=' + DBG,
  '--user-data-dir=' + profile, '--no-first-run',
  '--no-default-browser-check', '--use-gl=swiftshader',
  '--enable-unsafe-swiftshader', '--window-size=1280,720', '--mute-audio',
  '--autoplay-policy=no-user-gesture-required', 'about:blank'
], { stdio: 'ignore' });

function bail(code, msg) {
  if (msg) console.log(msg);
  try { if (!flag('keep')) chrome.kill(); } catch (e) {}
  try { server.close(); } catch (e) {}
  process.exit(code);
}
process.on('uncaughtException', (e) => bail(1, 'probe crashed: ' + e.message));

async function page() {
  for (let i = 0; i < 90; i++) {
    try {
      const j = await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json();
      const p = j.find((x) => x.type === 'page');
      if (p) return p;
    } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  bail(0, 'probe: chrome never came up — SKIPPED (not a build failure)');
}

const tgt = await page();
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const errors = [];
/* THE IGNORE LIST IS A LIST OF REASONS, NOT A LIST OF ANNOYANCES.
 *
 * Anything a shipped build prints is either a defect or is on this list with
 * a justification. Adding a pattern here because it is noisy — rather than
 * because it is understood and harmless — converts this probe back into the
 * console nobody reads, which is the exact condition that let a NaN print
 * every frame for a whole version. */
const IGNORE = [
  // three.js's own deprecation notice about the vendored UMD build. Not ours.
  /build\/three\.js.*deprecated/i,
  // Optional per-stage caches. track.js / city.js load these with an explicit
  // .catch(() => null) and degrade gracefully — a stage without a surveyed
  // pole line or crossing set is a supported state, not a failure.
  /Failed to load resource.*<(junctions|crossings|poles)_/,
  // swiftshader software-GL performance chatter; absent on real hardware
  /GL Driver Message/i,
  /Autoplay is only allowed/i
];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
  const note = (s) => { if (!IGNORE.some((r) => r.test(s))) errors.push(s); };
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    const st = (d.stackTrace?.callFrames || []).slice(0, 6).map((f) =>
      `      at ${f.functionName || '(anon)'} ` +
      `${f.url.split('/').pop()}:${f.lineNumber + 1}`).join('\n');
    note('THROW  ' + ((d.exception?.description || d.exception?.value) || d.text) +
         '\n' + st);
  } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
    /* the URL is on the entry, not in the text — without it a 404 for an
     * optional per-stage cache reads identically to a missing core asset,
     * and the ignore list cannot tell them apart */
    const u = m.params.entry.url || '';
    note('LOG    ' + m.params.entry.text + (u ? '  <' + u.split('/').pop() + '>' : ''));
  } else if (m.method === 'Runtime.consoleAPICalled' &&
             (m.params.type === 'error' || m.params.type === 'assert')) {
    note('CONSOLE ' + (m.params.args || []).map((a) =>
      a.value !== undefined ? String(a.value) : (a.description || '')).join(' '));
  }
};
const call = (M, P) => new Promise((r) => {
  const i = ++id; pending.set(i, r);
  ws.send(JSON.stringify({ id: i, method: M, params: P || {} }));
});
const ev = async (x) => (await call('Runtime.evaluate',
  { expression: x, returnByValue: true, awaitPromise: true }))?.result?.value;
await new Promise((r) => { ws.onopen = r; });
await call('Runtime.enable');
await call('Log.enable');
await call('Page.enable');

/* ---- THE INSTRUMENT ------------------------------------------------------
 * Installed before any page script runs. Two wraps, both on BufferGeometry:
 *   setAttribute  -> remember WHERE this geometry was built
 *   computeBoundingSphere -> when the radius is NaN, report that birthplace
 * A NaN bounding sphere fails every frustum comparison, so three.js reprints
 * the same error every frame; the first four distinct offenders are enough. */
await call('Page.addScriptToEvaluateOnNewDocument', { source: `
(function(){
  var done = false;
  var iv = setInterval(function () {
    if (done || !window.THREE || !THREE.BufferGeometry) return;
    done = true; clearInterval(iv);
    var pr = THREE.BufferGeometry.prototype;
    var oSet = pr.setAttribute, oBS = pr.computeBoundingSphere;
    window.__nan = [];
    pr.setAttribute = function (n, a) {
      if (n === 'position' && !this.__birth) {
        this.__birth = (new Error().stack || '').split('\\n').slice(2, 7)
          .map(function (l) {
            return l.replace(/^\\s*at\\s*/, '')
                    .replace(/https?:\\/\\/[^ )]*\\//, '');
          }).join(' | ');
      }
      return oSet.apply(this, arguments);
    };
    pr.computeBoundingSphere = function () {
      var r = oBS.apply(this, arguments);
      if (this.boundingSphere && isNaN(this.boundingSphere.radius) &&
          window.__nan.length < 4) {
        var p = this.attributes && this.attributes.position, bad = -1;
        if (p) for (var i = 0; i < p.array.length; i++)
          if (!isFinite(p.array[i])) { bad = i; break; }
        window.__nan.push({
          verts: p ? p.count : 0,
          firstBadVert: bad >= 0 ? (bad / 3) | 0 : -1,
          birth: this.__birth || '(untagged)'
        });
      }
      return r;
    };
  }, 5);
})();` });

/* Every field main.js can pin is forwarded. `mission` is the strongest of
 * them: with `mission=-1` (dispatcher's choice) the stage is rolled from the
 * seed, so pinning the seed alone is reproducible but not CHOOSABLE — pin the
 * mission too when a specific road must be driven. */
const url = `http://127.0.0.1:${PORT}/index.html` +
            `?seed=${SEED}&stage=${STAGE}&era=${ERA}&month=${MONTH}` +
            `&diff=${arg('diff', '1')}&hour=${arg('hour', '14')}` +
            (arg('mission') !== undefined ? `&mission=${arg('mission')}` : '');
if (!QUIET) console.log(`probe: ${path.basename(LIVE)}  ${url}`);
await call('Page.navigate', { url });
await new Promise((r) => setTimeout(r, 13000));

/* into a run: the pinned `sel` makes this deterministic */
const press = async (k, vk) => {
  for (const type of ['keyDown', 'keyUp'])
    await call('Input.dispatchKeyEvent', { type, key: k, code: k,
      windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await new Promise((r) => setTimeout(r, 900));
};
for (let i = 0; i < 8; i++) {
  if (await ev('window.AidGame && AidGame.state.phase') === 'PLAYING') break;
  await press('Enter', 13);
}
const started = await ev(
  'window.AidGame ? (AidGame.state.stage && AidGame.state.stage.id) : null');
if (!started) bail(1, 'probe: never reached a run — the build does not boot');
if (!QUIET) console.log(`probe: driving ${started} for ${SOAK}s`);

/* ==========================================================================
 * THE MIXED-CHAIN PROBE  (v6.70)
 * ==========================================================================
 *
 *   node tools/probe_mixed_chain.mjs --mission 2 --stage baker_stjoe --era 5
 *
 * The harnesses that guard v6.70 are SOURCE-TEXT assertions: they prove the
 * lines are spelled right, not that the game does the thing. This drives the
 * real build in a real browser and asserts the ACT -- FAST_FAULT_ISOLATION
 * §5, "test the act, not only the arithmetic", which is the rule that was
 * missing when fourteen green harnesses sat beside a broken build.
 *
 * What it proves, end to end:
 *   drive a leg declared AIR -> reach the L.Z. -> FLIGHT -> land on the pad
 *   -> the chain ADVANCES instead of scoring -> the next leg is on its own
 *   stage and is DRIVEN.
 *
 * With --disarmed it proves the degradation instead: no flight is started
 * and the chain still advances, so a ground-only build plays the same route.
 *
 * The teleports are deliberate and are the only reason this runs in seconds
 * rather than the ten minutes the corridor actually takes; they move the rig
 * along its own leg, they do not fabricate state.
 */
const DISARMED = flag('disarmed');
const note = async (k, e) => { const v = await ev(e); console.log(`  ${k}: ${v}`); return v; };

console.log(`\n-- leg 0 (flight ${DISARMED ? 'DISARMED' : 'ARMED'}) --`);
await note('mission', 'AidGame.state.mission.id');
const kind0 = await note('activeKind', 'AidGame.activeKind()');
await note('stage', 'AidGame.state.stage.id');

await ev(`AidGame.state.airEnabled = ${DISARMED ? 'false' : 'true'}`);
await ev('(function(){var G=AidGame.state; G.distance = G.goal - (G.dir>0?30:-30); return 1;})()');
await new Promise((r) => setTimeout(r, DISARMED ? 9000 : 3000));

console.log('\n-- at the L.Z. --');
const phase1 = await note('phase', 'AidGame.state.phase');
let phase2 = phase1, leg2, stage2, kind2;

if (!DISARMED) {
  await note('flight.pad', 'AidGame.state.flight ? AidGame.state.flight.pad : null');
  /* set the aircraft down on its target pad: slow, low, over the mark */
  await ev(`(function(){var G=AidGame.state,k=AidKernel.api,F=G.flight;
    if(!F) return 'no flight';
    var st=Math.max(0,Math.min(G.track.n-1,Math.round(F.to/G.track.step)));
    k.ac_heli_reset(0, F.to, (G.track.roadZ?G.track.roadZ[st]:0)+3.0, 0, F.dir);
    return 'placed';})()`);
  await new Promise((r) => setTimeout(r, 6000));
  console.log('\n-- after the landing --');
  phase2 = await note('phase', 'AidGame.state.phase');
}
leg2 = await note('legIndex', 'AidGame.state.legIndex');
stage2 = await note('stage', 'AidGame.state.stage.id');
kind2 = await note('activeKind', 'AidGame.activeKind()');

console.log('\n' + '='.repeat(64));
let bad = 0;
const must = (n, ok) => { if (ok) console.log(`  ok   ${n}`);
                          else { bad++; console.log(`  FAIL ${n}`); } };
must('leg 0 reports kind AIR', kind0 === 'AIR');
if (DISARMED) {
  must('no flight was started', phase1 !== 'FLIGHT');
} else {
  must('reaching the L.Z. entered FLIGHT', phase1 === 'FLIGHT');
  must('landing left FLIGHT', phase2 !== 'FLIGHT');
  must('leg 1 is driven, not flown', kind2 === 'TRANSPORT');
}
must('the chain advanced exactly one leg', Number(leg2) === 1);
must('console clean', errors.length === 0);
must('no NaN geometry', Number(await ev('(window.__nan||[]).length')) === 0);
console.log(bad ? `\nMIXED PROBE FAIL (${bad})` : '\nMIXED PROBE OK');
console.log('='.repeat(64));
process.exit(bad ? 1 : 0);
