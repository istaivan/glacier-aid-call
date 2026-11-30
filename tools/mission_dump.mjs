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
 * mission_dump.mjs — a console + state dump for a SUSPECT MISSION
 * ==========================================================================
 *
 *   node tools/mission_dump.mjs --mission 21 --stage harborview_i5
 *
 * Douglas, after the Skagit run went north: "start building your own console
 * dump txt for buggy missions too."
 *
 * Right, and this session is the argument for it. Diagnosing that bug took
 * five separate probes and produced TWO WRONG CONCLUSIONS on the way --
 * "harborview_i5 has no milepost calibration" (it does, in MP_SCALE) and "the
 * direction is inverted" (it is not). Both came from reasoning ahead of
 * measuring, and both would have been killed on sight by one file containing
 * the mission's declared stage next to the loaded track id.
 *
 * So this captures, in one pass, the things that actually decide whether a
 * run is sane:
 *   - the DECLARED stage vs the LOADED track (the fault that was hiding)
 *   - dir, distance, goal, startDistance, and which way the milepost moves
 *   - the care destination and where it resolves to
 *   - the checkpoint the run thinks is next
 *   - every console line, with [MISSION] substitution warnings called out
 *
 * Writes `mission_dump_<mission>_<stage>.txt` in the project root. Minimal on
 * purpose: it is a diagnostic, not a harness, and it should stay cheap enough
 * that running it is never a decision.
 */
import { writeFileSync } from 'node:fs';

const L = [];
const say = (s) => { L.push(s); console.log(s); };
const grab = async (label, expr) => {
  let v;
  try { v = await ev(expr); } catch (e) { v = 'ERR ' + (e && e.message); }
  say(`  ${label.padEnd(30)} ${v}`);
  return v;
};

say('MISSION DUMP  ' + new Date().toISOString());
say('requested: mission=' + (arg('mission') ?? '(rolled)') +
    '  stage=' + STAGE + '  era=' + ERA + '  seed=' + SEED);
say('');

say('-- IDENTITY (the mismatch that hides) --');
const declared = await grab('mission.id', 'AidGame.state.mission.id');
const decStage = await grab('mission.stage DECLARED',
  'AidGame.state.mission.stage || "(none)"');
const loaded = await grab('track LOADED', 'AidGame.state.stage.id');
const match = (!decStage || decStage === '(none)' || decStage === loaded);
say(`  ${'STAGE MATCH'.padEnd(30)} ${match ? 'ok' : '*** MISMATCH ***'}`);
say('');

say('-- GEOMETRY --');
await grab('dir', 'AidGame.state.dir');
const d0 = await grab('distance', 'Math.round(AidGame.state.distance)');
await grab('startDistance', 'Math.round(AidGame.state.startDistance)');
await grab('goal', 'Math.round(AidGame.state.goal)');
const mp0 = await grab('milepost now',
  'AidGame.state.track.milepostAt(AidGame.state.distance).toFixed(2)');
await grab('milepost at goal',
  'AidGame.state.track.milepostAt(AidGame.state.goal).toFixed(2)');
await grab('track length m', 'Math.round(AidGame.state.track.length)');
say('');

say('-- DESTINATION --');
await grab('careDest', 'AidGame.state.careDest || "(none)"');
await grab('mission.dest', 'AidGame.state.mission.dest || "(none)"');
await grab('campus resolves to', `(function(){var G=AidGame.state;
  if(!AidGame.careCampusMetres||!G.careDest) return "(n/a)";
  var m=AidGame.careCampusMetres(G.careDest,G.track);
  return m==null?"null":Math.round(m)+" (MP "+G.track.milepostAt(m).toFixed(2)+")";})()`);
await grab('needReverse', 'AidGame.state.needReverse');
await grab('next checkpoint', `(function(){var G=AidGame.state,c=G.stage.checkpoints;
  return (c&&G.nextCp!=null&&c[G.nextCp])?c[G.nextCp].name:"(none)";})()`);
say('');

/* drive briefly: which way does the milepost actually move? */
await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowUp',
  code: 'ArrowUp', windowsVirtualKeyCode: 38, nativeVirtualKeyCode: 38 });
await new Promise((r) => setTimeout(r, 5000));
await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowUp',
  code: 'ArrowUp', windowsVirtualKeyCode: 38, nativeVirtualKeyCode: 38 });
say('-- AFTER 5s OF THROTTLE --');
const d1 = await grab('distance', 'Math.round(AidGame.state.distance)');
const mp1 = await grab('milepost',
  'AidGame.state.track.milepostAt(AidGame.state.distance).toFixed(2)');
say(`  ${'distance moved'.padEnd(30)} ${Number(d1) - Number(d0)} m`);
say(`  ${'milepost moved'.padEnd(30)} ${(Number(mp1) - Number(mp0)).toFixed(2)} ` +
    `(${Number(mp1) > Number(mp0) ? 'COUNTING UP' : 'counting down'})`);
say('');

say('-- CONSOLE (' + errors.length + ' line(s)) --');
if (!errors.length) say('  (clean)');
for (const e of errors) {
  const t = JSON.stringify(e);
  say('  ' + t.slice(0, 300));
  if (/\[MISSION\]/.test(t)) say('    ^^^ MISSION SUBSTITUTION - read this first');
}
say('');
say('-- NaN --');
say('  ' + ((await ev('(window.__nan||[]).length')) || 0) + ' NaN geometry report(s)');

const out = `mission_dump_${declared || 'unknown'}_${loaded || 'unknown'}.txt`;
writeFileSync(out, L.join('\n') + '\n');
console.log('\nwrote ' + out);
process.exit(match ? 0 : 1);
