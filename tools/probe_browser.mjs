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
import { spawn, spawnSync } from 'node:child_process';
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
const PORT = Number(arg('port', '0'));
const QUIET = flag('quiet');
if (arg('mission') !== undefined && !Number.isFinite(Number(arg('mission')))) {
  throw new Error('--mission must be the numeric chooseable() index used by main.js');
}

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!CHROME) {
  console.error('probe: no Chrome/Edge found. Set CHROME_PATH. Verification failed.');
  process.exit(1);
}
if (!fs.existsSync(path.join(LIVE, 'index.html'))) {
  console.log(`probe: no index.html under ${LIVE} — SKIPPED`);
  process.exit(1);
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
await new Promise((resolve,reject) => {
  server.once('error',reject);
  server.listen(PORT,'127.0.0.1',resolve);
});
const serverPort=server.address().port;

// QUIET-HARNESS RULE (AGENTIC_SESSION_HYGIENE_PLAYBOOK): a probe may use the
// machine but must not be perceptible on it. chrome.exe is a launcher that
// re-execs, so child.kill() alone orphans the real browser tree; kill by the
// unique --user-data-dir signature as well, at startup AND at teardown.
const PROBE_SIG = 'gac_probe_';
function sweepOrphans() {
  if (process.platform !== 'win32') return;
  try {
    const ps = "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -like '*" + PROBE_SIG + "*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }";
    spawnSync('powershell', ['-NoProfile', '-Command', ps], { stdio: 'ignore', windowsHide: true, timeout: 20000 });
  } catch (e) { /* best effort */ }
}
function killTree(child) {
  if (!child || !child.pid) return;
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/F', '/T', '/PID', String(child.pid)], { stdio: 'ignore', windowsHide: true });
    else process.kill(-child.pid, 'SIGKILL');
  } catch (e) {}
  try { child.kill('SIGKILL'); } catch (e) {}
}
sweepOrphans();
const profile = fs.mkdtempSync(path.join(process.env.TEMP || '/tmp', PROBE_SIG + PORT + '_'));
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=0',
  '--user-data-dir=' + profile, '--no-first-run',
  '--no-default-browser-check', '--use-gl=swiftshader',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
  '--enable-unsafe-swiftshader', '--window-size=1280,720', '--mute-audio', '--disable-audio-output',
  '--autoplay-policy=no-user-gesture-required', 'about:blank'
], { stdio: 'ignore', windowsHide: true });

async function bail(code, msg) {
  if (msg) console.log(msg);
  try {
    if (!flag('keep') && ws.readyState === 1) {
      await Promise.race([call('Browser.close'), new Promise(r => setTimeout(r, 2000))]);
    }
  } catch (e) { /* early launch failures may precede the debugger connection */ }
  if (!flag('keep')) {
    killTree(chrome);
    sweepOrphans();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
  try { server.close(); } catch (e) {}
  process.exit(code);
}
process.on('uncaughtException', (e) => bail(1, 'probe crashed: ' + e.message));
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => bail(130, 'probe interrupted: ' + sig));

async function page() {
  for (let i = 0; i < 90; i++) {
    try {
      // Read the port from THIS unique profile. A fixed port can silently
      // attach to an older probe's browser and report unrelated failures.
      const debugPort=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);
      const j = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
      const p = j.find((x) => x.type === 'page');
      if (p) return p;
    } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  await bail(1, 'probe: chrome never came up — verification failed');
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
  // swiftshader software-GL performance chatter; absent on real hardware
  /GL Driver Message/i,
  /Autoplay is only allowed/i
];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const request=pending.get(m.id);pending.delete(m.id);clearTimeout(request.timer);
    if(m.error)request.reject(new Error(m.error.message));else request.resolve(m.result);
  }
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
    note('LOG    ' + m.params.entry.text + (u ? '  <' + u.split('/').pop() + '> URL=' + u : ''));
  } else if (m.method === 'Runtime.consoleAPICalled' &&
             (m.params.type === 'error' || m.params.type === 'assert')) {
    note('CONSOLE ' + (m.params.args || []).map((a) =>
      a.value !== undefined ? String(a.value) : (a.description || '')).join(' '));
  }
};
const call = (M, P) => new Promise((resolve,reject) => {
  const i = ++id;
  const timer=setTimeout(()=>{pending.delete(i);reject(new Error('CDP timeout: '+M));},60000);
  pending.set(i, {resolve,reject,timer});
  ws.send(JSON.stringify({ id: i, method: M, params: P || {} }));
});
const ev = async (x) => {
  const result=await call('Runtime.evaluate',
    { expression: x, returnByValue: true, awaitPromise: true });
  if (result?.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result?.result?.value;
};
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
const url = `http://127.0.0.1:${serverPort}/index.html` +
            `?seed=${SEED}&stage=${STAGE}&era=${ERA}&month=${MONTH}` +
            `&diff=${arg('diff', '1')}&hour=${arg('hour', '14')}` +
            (arg('mission') !== undefined ? `&mission=${arg('mission')}` : '');
if (!QUIET) console.log(`probe: ${path.basename(LIVE)}  ${url}`);
await call('Page.navigate', { url });
await new Promise((r) => setTimeout(r, 13000));
await ev(`(function(){
  var old=AidRender.Renderer.prototype.update;
  AidRender.Renderer.prototype.update=function(state,dt){
    window.__probeRenderer=this;return old.call(this,state,dt);
  };
})()`);

/* into a run: the pinned `sel` makes this deterministic */
const press = async (k, vk) => {
  for (const type of ['keyDown', 'keyUp'])
    await call('Input.dispatchKeyEvent', { type, key: k, code: k,
      windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await new Promise((r) => setTimeout(r, 900));
};
if (flag('tally-smoke')) {
  const expected = await ev('AidUI.howToPages + AidUI.creditPages + 2');
  for (let i = 0; i < expected; i++) {
    for (const type of ['keyDown', 'keyUp']) {
      await call('Input.dispatchKeyEvent', {type, key:'x', code:'KeyX', windowsVirtualKeyCode:88});
    }
  }
  if (await ev('AidGame.state.phase') !== 'TALLY') throw new Error('Full X tour did not end at tally');
  if (!(await ev('AidSourceTally.sourceLines > 0 && AidSourceTally.rows.length > 0'))) {
    throw new Error('Tally figures missing');
  }
  await new Promise(r => setTimeout(r, 500));
  if (arg('tally-screenshot')) {
    const shot = await call('Page.captureScreenshot', {format:'png'});
    fs.writeFileSync(path.resolve(arg('tally-screenshot')), Buffer.from(shot.data,'base64'));
  }
  await press('KeyX', 88);
  if (await ev('AidGame.state.phase') !== 'SPLASH') throw new Error('Tally did not wrap to title');
  console.log('Tally OK: full existing X tour, generated counts, final page, wrap to title');
}
for (let i = 0; i < 8; i++) {
  if (await ev('window.AidGame && AidGame.state.phase') === 'PLAYING') break;
  await press('Enter', 13);
}
const started = await ev(
  'window.AidGame ? (AidGame.state.stage && AidGame.state.stage.id) : null');
if (!started) await bail(1, 'probe: never reached a run — the build does not boot');
if (await ev('AidGame.state.phase') !== 'PLAYING') await bail(1,'probe: did not reach PLAYING');
/* Named fixtures use the real startRun API after boot. Selector indices vary
 * with era availability; silently running another mission invalidates a probe. */
if (arg('mission-id')) {
  const missionId=JSON.stringify(arg('mission-id'));
  await ev(`(function(){
    var G=AidGame.state,M=AidGame.MISSION[${missionId}];
    if(!M)throw new Error('Unknown mission fixture');
    if((M.stage||'baker_stjoe')!==G.track.id)throw new Error('Named mission fixture needs its loaded stage');
    G.mission=M;G.call=AidGame.rollCall(${Number(SEED)},${Number(MONTH)},M);
    AidGame.startRun(G.track,G.track.id,${Number(ERA)},${Number(MONTH)},${Number(SEED)});
    G.hour=${Number(arg('hour','14'))};
  })()`);
}
/* --debug-flags a,b,c (2026-09-17): sets window.__aidDebug[a]=true before the
 * soak, for A/B isolation of a render feature in the real runtime. */
if (arg('debug-flags')) {
  await ev(`window.__aidDebug=${JSON.stringify(Object.fromEntries(arg('debug-flags').split(',').map(k=>[k,true])))};if(window.__probeRenderer){__probeRenderer.baseStation=-99999;}`);
}
/* --go-stage <id> (2026-09-18): a stage is always the MISSION's home stage
 * (main.js pins `sel.stage` from the mission), so `--stage` alone cannot
 * show a road that is only a leg or a fork target -- SR-547, South Pass,
 * the connectors. This asks the game's own requestStage() for it once the
 * run is PLAYING, the same call a fork makes, then waits for the track to
 * change. --at-mp afterwards is on the new track. */
if (arg('go-stage')) {
  const want = arg('go-stage');
  await ev(`AidGame.requestStage(${JSON.stringify(want)})`);
  for (let w = 0; w < 40; w++) {
    await new Promise(r => setTimeout(r, 500));
    if (await ev('AidGame.state.track && AidGame.state.track.id') === want) break;
  }
  const got = await ev('AidGame.state.track && AidGame.state.track.id');
  if (got !== want) await bail(1, `probe: --go-stage ${want} not honoured (on ${got})`);
  await ev(`(function(){if(window.__probeRenderer){__probeRenderer.baseStation=-99999;if(__probeRenderer.snapCamera)__probeRenderer.snapCamera();}})()`);
  await new Promise(r => setTimeout(r, 1500));
}
if (arg('at-mp') !== undefined) {
  const mp=Number(arg('at-mp'));
  if (!Number.isFinite(mp)) await bail(1,'probe: --at-mp must be finite');
  await ev(`(function(){
    AidGame.state.distance=AidGame.state.track.metresAtMilepost(${mp});
    if(window.__probeRenderer){__probeRenderer.baseStation=-99999;__probeRenderer.snapCamera();}
  })()`);
  await new Promise(r=>setTimeout(r,1200));
}
/* --dir 1|-1 (2026-09-18): the travel direction after --go-stage / --at-mp.
 * A requestStage() arrival keeps the junction's heading, which on a spur can
 * point at the road's start; the arena smoke drove 530 m past it. */
if (arg('dir') !== undefined) {
  const d = Number(arg('dir')) < 0 ? -1 : 1;
  await ev(`(function(){var G=AidGame.state;G.dir=${d};if(window.__probeRenderer&&__probeRenderer.snapCamera){__probeRenderer.baseStation=-99999;__probeRenderer.snapCamera();}})()`);
  await new Promise(r=>setTimeout(r,600));
}
if (!QUIET) console.log(`probe: driving ${started} for ${SOAK}s`);

/* hold the throttle so the world streams and everything gets rebuilt */
await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowUp',
  code: 'ArrowUp', windowsVirtualKeyCode: 38, nativeVirtualKeyCode: 38 });
/* --trace-roadway (2026-09-17): one row per second of what the kernel is
 * being told about the carriageway and what the game has armed, plus every
 * HUD message. Written to the report as `roadwayTrace`. Added for Douglas's
 * I-5 northbound report (sudden mid-freeway drag, 2-lane rails, wrong
 * direction label) so the fault is measured in the real runtime, not
 * inferred from a source read. */
const roadwayTrace = [];
let lastMessage = null;
/* --combat-smoke (2026-09-18, HANNEGAN RUN): forces the arena on whatever
 * road is loaded (window.__aidDebug.combatAnywhere), then plays the shoot-'em-up
 * keys through real Chrome key events every second -- Z fire, X select,
 * C drop, H siren shove -- and afterwards reads the combat state back:
 * bandits seen and destroyed, pickups taken and fired, renderer pool alive,
 * no console error. It is a smoke of the whole chain (input -> combat ->
 * kernel impact -> renderer -> HUD), not a balance measure. */
const combatKeys = async (k, vk) => {
  for (const type of ['keyDown', 'keyUp'])
    await call('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
};
if (flag('combat-smoke')) {
  await ev(`window.__aidDebug=Object.assign(window.__aidDebug||{},{combatAnywhere:true});`);
}
const combatTrace = [];
const SIM_BOOST = Number(arg('sim-boost', '0')) | 0;
for (let s = 0; s < SOAK; s++) {
  await new Promise((r) => setTimeout(r, 1000));
  if (SIM_BOOST > 0) {
    await ev(`(function(){var G=AidGame.state,R=window.__probeRenderer;if(G.phase!=='PLAYING')return;
      window.__aidDebug=window.__aidDebug||{};var was=window.__aidDebug.skipDraw;window.__aidDebug.skipDraw=true;
      try{for(var i=0;i<${SIM_BOOST};i++){var inp=AidInput.sample();inp.throttle=1;
        /* the ramps driver's lane-hold, so a drift from an impact is corrected
         * the way a player would rather than measured as a ditch */
        if(!G.junction){var t=G.track,idx=Math.max(0,Math.min(t.count-1,Math.round(G.distance/t.step))),c=0;
          for(var q=0;q<=3;q++){var j=Math.max(0,Math.min(t.count-1,idx+G.dir*q));c=Math.max(c,Math.abs(t.curv[j]||0));}
          var safe=Math.sqrt(0.30*9.81/Math.max(c,1e-4));if(G.speed>safe*1.05){inp.throttle=0;inp.brake=0.6;}
          var aim=-1.6,C=G.combat;
          if(C&&C.pickups){for(var pi=0;pi<C.pickups.length;pi++){var rel=(C.pickups[pi].s-G.distance)*G.dir;if(rel>0&&rel<180){aim=C.pickups[pi].lat;break;}}}
          inp.steer=Math.max(-1,Math.min(1,(aim-G.lateral)*0.35));}
        AidGame.step(1/30,inp);if(R){R.update(G,1/30);G.wx=R.wx||null;}}}
      finally{window.__aidDebug.skipDraw=was;}})()`);
  }
  if (flag('combat-smoke')) {
    if (s % 2 === 0) await combatKeys('KeyZ', 90);
    if (s % 5 === 3) await combatKeys('KeyX', 88);
    if (s % 7 === 5) await combatKeys('KeyC', 67);
    if (s % 9 === 4) await combatKeys('KeyH', 72);
    const row = JSON.parse(await ev(`(function(){var G=AidGame.state,C=G.combat;if(!C)return '{"live":false}';
      return JSON.stringify({live:!!(window.AidCombat&&AidCombat.active(G)),s:${s + 1},bandits:C.bandits.length,seen:C.seen?Object.keys(C.seen).length:null,
        destroyed:C.stats.destroyed,rams:C.stats.rams,used:C.stats.pickupsUsed,
        slots:C.slots.slice(),active:C.active,pickups:C.pickups.length,tracers:C.tracers.length,fx:C.fx.length,debris:C.debris.length,
        patient:+(G.patient==null?1:G.patient).toFixed(2),spd:+(G.speed*3.6).toFixed(0),msg:G.message||null});})()`));
    combatTrace.push(row);
    if (!QUIET && (s + 1) % 10 === 0) console.log(`  combat t+${s + 1}s ${JSON.stringify(row)}`);
  }
  if (flag('trace-roadway')) {
    const row = JSON.parse(await ev(`(function(){var G=AidGame.state,t=G.track,k=AidKernel.api;
      var mp=t&&t.milepostAt?t.milepostAt(G.distance):null;
      var lanes=(window.AidRender&&AidRender.DIV&&AidRender.DIV.lanesAt&&t)?AidRender.DIV.lanesAt(t.id,mp):null;
      return JSON.stringify({s:${s + 1},dist:Math.round(G.distance),mp:mp==null?null:+mp.toFixed(2),dir:G.dir,
        spd:+(G.speed*3.6).toFixed(0),lat:+(G.lateral||0).toFixed(2),
        kHalf:k.ac_road_half?k.ac_road_half():null,gHalf:G._roadHalf,gSh:G._roadSh,lanes:lanes,
        divided:!!(t&&t.divided),approach:!!G.approach,exiting:!!G.exiting,onramp:!!G.onramp,
        baying:!!G.baying,turn:!!G.turn,junction:!!G.junction,stopZone:!!G.stopZone,sideRoad:!!G.sideRoad,
        phase:G.phase,msg:G.message||null,rough:G.roadRough});})()`));
    if (row.msg && row.msg !== lastMessage) { lastMessage = row.msg; }
    roadwayTrace.push(row);
  }
  if (!QUIET && (s + 1) % 10 === 0) {
    const st = await ev(`(function(){var G=AidGame.state;return JSON.stringify({
      f:(G.track?G.distance/(G.track.count*G.track.step):0).toFixed(3),
      lat:(G.lateral||0).toFixed(2), spd:(G.speed||0).toFixed(1)});})()`);
    console.log(`  t+${s + 1}s ${st}  nan=${(await ev('(window.__nan||[]).length'))}` +
                `  errors=${errors.length}`);
  }
}
await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowUp',
  code: 'ArrowUp', windowsVirtualKeyCode: 38, nativeVirtualKeyCode: 38 });

if (flag('junction-smoke')) {
  // Exercise the actual asynchronous loader and renderer in both directions.
  // Exact station invariants live in harness_junction_entries; allow a short
  // amount of ordinary coasting while this browser observation is scheduled.
  for (const target of ['hannegan_rd', 'church_mtn_rd', 'smith_rd']) {
    for (const returning of [false, true]) {
      const destination = returning ? 'baker_stjoe' : target;
      const wanted = await ev(`(function(){
        var A=AidGame,G=A.state,j=A.VERIFIED_JUNCTIONS.find(j=>j.a==='baker_stjoe'&&j.b===${JSON.stringify(target)});
        var from=${JSON.stringify(returning ? target : 'baker_stjoe')},to=${JSON.stringify(destination)};
        if(G.stage.id!==from)throw new Error('Junction fixture source mismatch');
        var f=A.STAGES[from].forks.find(f=>f.left===to||f.right===to),side=f.left===to?'left':'right';
        G.phase=A.PHASE.PAUSED;G.distance=${returning ? 'j.bM' : 'j.aM'};
        A.requestStage(to,{fromStage:from,entry:f[side+'Entry']});
        return ${returning ? 'j.aM' : 'j.bM'};
      })()`);
      let arrival;
      for (let i=0;i<100;i++) {
        await new Promise(r=>setTimeout(r,100));
        arrival=await ev('({stage:AidGame.state.stage.id,metres:AidGame.state.distance,phase:AidGame.state.phase})');
        if(arrival.stage===destination&&arrival.phase==='PLAYING')break;
      }
      if(arrival.stage!==destination||Math.abs(arrival.metres-wanted)>20) {
        throw new Error('Junction load/arrival failed: '+JSON.stringify({destination,wanted,arrival}));
      }
      console.log('Junction loader OK: '+destination+' arrival error '+Math.abs(arrival.metres-wanted).toFixed(2)+'m');
    }
  }
}

const routeIntent=[];
if (flag('network-smoke') || flag('ramps-smoke') || flag('choices-smoke') || flag('intent-smoke')) {
  // Explicit command stepping isolates load/drive assertions from wall-clock
  // coasting. Rendering and all real asynchronous dataset loads keep running.
  await ev('window.__probeStep=AidGame.step;AidGame.step=function(){}');
  // Command/route coverage does not need a software-rendered frame between
  // every simulated tick. Keep genuine WebGL updates, immediately on each
  // new track and at a bounded cadence while physics commands advance.
  const hz=Number(arg('command-render-hz','4'));
  if(!(hz>=1&&hz<=60))throw Error('command-render-hz must be between 1 and 60');
  await ev(`(()=>{
    window.__probeRenderUpdate=AidRender.Renderer.prototype.update;
    window.__probeRenderStats={hz:${hz},calls:0,skipped:0,milliseconds:0};
    AidRender.Renderer.prototype.update=function(){
      const now=performance.now(),stats=__probeRenderStats;
      if(this._probeRenderTrack===this.track&&now-(this._probeRenderAt||0)<1000/stats.hz){stats.skipped++;return;}
      this._probeRenderTrack=this.track;
      const result=__probeRenderUpdate.apply(this,arguments);
      stats.calls++;stats.milliseconds+=performance.now()-now;this._probeRenderAt=performance.now();return result;
    };
  })()`);
  if(flag('fork-trace')){
    await call('Debugger.enable');
    const lines=fs.readFileSync(path.join(LIVE,'js/game.js'),'utf8').split('\n');
    for(const [needle,label] of [['var nearestFork = nextForkIndex','route'],['if (input.confirmEdge) {','confirm']]){
      const line=lines.findIndex((s,i)=>i>4900&&s.includes(needle));
      await call('Debugger.setBreakpointByUrl',{urlRegex:'/js/game\\.js$',lineNumber:line,
        condition:`(window.__forkTrace=window.__forkTrace||[],window.__forkTrace.push({point:${JSON.stringify(label)},confirm:input.confirmEdge,arm:G.forkArm,dir:G.dir}),false)`});
    }
  }
}
if (flag('network-smoke')) {
  const links=await ev('AidGame.VERIFIED_JUNCTIONS.map(j=>({a:j.a,b:j.b,aM:j.aM,bM:j.bM,node:j.node,aToB:j.aToB,bToA:j.bToA}))');
  const used=new Set(),tours=[];
  function walk(from,tour){
    for(let i=0;i<links.length;i++){
      const j=links[i];
      if(used.has(i)||j.aToB===false||j.bToA===false||(j.a!==from&&j.b!==from))continue;
      used.add(i);
      const forward=j.a===from,to=forward?j.b:j.a;
      const aM=forward?j.aM:j.bM,bM=forward?j.bM:j.aM;
      tour.push({from,to,aM,bM,node:j.node});walk(to,tour);
      tour.push({from:to,to:from,aM:bM,bM:aM,node:j.node});
    }
  }
  for(const root of ['harborview_i5','baker_stjoe',...links.map(j=>j.a)]){
    const tour=[];walk(root,tour);if(tour.length)tours.push({root,tour});
  }
  // Directed edges are forward trails. An off-ramp never gets a fabricated
  // reciprocal test/load just to make the old depth-first tour come home.
  for(let i=0;i<links.length;i++)if(!used.has(i)){
    const root=links[i].aToB===false?links[i].b:links[i].a,tour=[];let from=root;
    while(true){
      const index=links.findIndex((j,k)=>!used.has(k)&&((j.a===from&&j.aToB!==false)||(j.b===from&&j.bToA!==false)));
      if(index<0)break;
      const j=links[index],forward=j.a===from,to=forward?j.b:j.a;used.add(index);
      tour.push({from,to,aM:forward?j.aM:j.bM,bM:forward?j.bM:j.aM,node:j.node});from=to;
    }
    tours.push({root,tour});
  }
  async function loaded(id,wanted){
    let state;
    for(let n=0;n<120;n++){
      await new Promise(r=>setTimeout(r,100));
      state=await ev('({stage:AidGame.state.stage.id,metres:AidGame.state.distance,phase:AidGame.state.phase})');
      if(state.stage===id&&state.phase==='PLAYING')break;
    }
    if(state.stage!==id||state.phase!=='PLAYING'||Math.abs(state.metres-wanted)>3)
      throw new Error('Network load failed: '+JSON.stringify({id,wanted,state}));
    return state;
  }
  /* ---- THE RESUMABLE, FORENSIC TOUR (2026-09-18) ---------------------------
   * Every arrival is written to --tour-checkpoint the moment it lands; a
   * restart skips what is done and re-seats the rig before the first undone
   * step with the same fixture reset a component root gets. A failed step is
   * recorded and the tour moves on. --tour-chunk N ends the run cleanly after
   * N fresh arrivals so a Chrome never lives long enough to be worth killing;
   * tools/run_network_tour.py relaunches until the checkpoint is complete.
   * Each run leaves a runs[] row; a row without `ended` was killed, and the
   * step it died after is forensic evidence, not a mystery. */
  const CK=arg('tour-checkpoint')?path.resolve(arg('tour-checkpoint')):null;
  const CHUNK=Number(arg('tour-chunk','0'))|0;
  const allSteps=tours.reduce((n,t)=>n+t.tour.length,0);
  let ck={version:1,links:links.length,steps:allSteps,done:{},failures:[],runs:[],errors:[]};
  if(CK&&fs.existsSync(CK)){
    try{const prev=JSON.parse(fs.readFileSync(CK,'utf8'));
      if(prev.links===links.length&&prev.steps===allSteps)ck=prev;
      else{
        /* INCREMENTAL (2026-09-18): the tree grew (a road and its junctions
         * landed) or shrank. A proven pair is proven by its key
         * from>to@node; keep every done key that still exists in this tree,
         * drop the rest, and tour only what is new. The report records how
         * many were carried over so nothing pretends to be re-driven. */
        const keys=new Set();for(const {tour} of tours)for(const st of tour)keys.add(st.from+'>'+st.to+'@'+st.node);
        const kept={};let dropped=0;for(const k in (prev.done||{})){if(keys.has(k))kept[k]=prev.done[k];else dropped++;}
        ck=Object.assign({},prev,{links:links.length,steps:allSteps,done:kept,
          failures:(prev.failures||[]).filter(f=>keys.has(f.key)),carriedOver:Object.keys(kept).length,droppedFromOldTree:dropped,
          previousTree:{links:prev.links,steps:prev.steps}});
        console.log('Tour checkpoint is from a tree of '+prev.links+' pairs / '+prev.steps+' steps; this tree has '+links.length+' / '+allSteps+
          ' -- carrying over '+Object.keys(kept).length+' proven pairs, dropping '+dropped+', touring the rest');
      }
    }catch(e){console.log('Tour checkpoint unreadable; starting fresh');}
  }
  for(const r of ck.runs)if(!r.ended){r.ended=null;r.endReason='killed';}
  const run={id:ck.runs.length+1,started:new Date().toISOString(),pid:process.pid,loads:0,lastKey:null,lastHeapMB:null,ended:null,endReason:null};
  ck.runs.push(run);
  const save=()=>{if(!CK)return;fs.mkdirSync(path.dirname(CK),{recursive:true});fs.writeFileSync(CK+'.tmp',JSON.stringify(ck));fs.renameSync(CK+'.tmp',CK);};
  save();
  try{await call('Performance.enable');}catch(e){}
  async function heapMB(){
    try{const m=await call('Performance.getMetrics');const h=m.metrics.find(x=>x.name==='JSHeapUsedSize');
      const d=m.metrics.find(x=>x.name==='Documents'),n=m.metrics.find(x=>x.name==='Nodes');
      return {heapMB:h?+(h.value/1048576).toFixed(1):null,nodes:n?n.value:null,documents:d?d.value:null};}catch(e){return {heapMB:null};}
  }
  async function reseat(stage,metres,node){
    await ev(`(function(){var A=AidGame,G=A.state;G.phase=A.PHASE.PAUSED;
      G._pendingLeg=null;G._legTransfer=null;G.turn=null;G.junction=null;
      AidKernel.api.ac_sim_reset(0);
      A.requestStage(${JSON.stringify(stage)},{entry:{metres:${metres},dir:1,junctionNode:${node}}});})()`);
    await loaded(stage,metres);
  }
  let count=Object.keys(ck.done).length,fresh=0,partial=false,skipped=0;
  outer:
  for(const {root,tour} of tours){
    for(let si=0;si<tour.length;si++){
      const step=tour[si],key=step.from+'>'+step.to+'@'+step.node;
      if(ck.done[key]){skipped++;continue;}
      const t0=Date.now();
      try{
        // Independent components need a fixture at their root, and a resumed
        // tour needs one before its first undone step. Neither is reported as
        // a driven connection.
        const source=await ev('AidGame.state.stage.id');
        if(source!==step.from)await reseat(step.from,step.aM,step.node);
        await ev(`(function(){var A=AidGame,G=A.state,s=${JSON.stringify(step)};
          if(G.stage.id!==s.from)throw new Error('Network fixture source mismatch');
          var f=A.STAGES[s.from].forks.find(f=>f.junctionNode===s.node&&(f.left===s.to||f.right===s.to));
          if(!f)throw new Error('Network fork missing');
          var side=f.left===s.to?'left':'right';
          G.phase=A.PHASE.PAUSED;G.distance=s.aM;G.turn=null;G.junction=null;
          G.needReverse=false;G.approach=null;G.exiting=null;G.baying=null;G.onramp=null;
          G._pendingLeg=null;G._legTransfer=null;G._bayArrived=false;G.time=1800;
          AidKernel.api.ac_sim_reset(0);
          A.requestStage(s.to,{fromStage:s.from,entry:f[side+'Entry']});
        })()`);
        const arrival=await loaded(step.to,step.bM);
        const err=Math.abs(arrival.metres-step.bM),mem=await heapMB();
        ck.done[key]={from:step.from,to:step.to,node:step.node,error:+err.toFixed(3),ms:Date.now()-t0,run:run.id,at:new Date().toISOString(),heapMB:mem.heapMB,nodes:mem.nodes,consoleErrors:errors.length};
        count++;fresh++;run.loads++;run.lastKey=key;run.lastHeapMB=mem.heapMB;save();
        console.log('Network junction OK: '+step.from+' > '+step.to+' error '+err.toFixed(2)+'m'+(QUIET?'':'  ('+(Date.now()-t0)+' ms, heap '+mem.heapMB+' MB)'));
      }catch(e){
        const mem=await heapMB();
        ck.failures.push({key,from:step.from,to:step.to,node:step.node,message:String(e&&e.message||e),ms:Date.now()-t0,run:run.id,at:new Date().toISOString(),heapMB:mem.heapMB,consoleErrorsAt:errors.slice(-3)});
        run.lastKey=key;save();
        console.log('Network junction FAILED: '+step.from+' > '+step.to+' -- '+String(e&&e.message||e));
        errors.push('network tour: '+key+' -- '+String(e&&e.message||e));
        // the chain is broken; the next step re-seats itself
      }
      if(CHUNK&&fresh>=CHUNK&&count+ck.failures.length<allSteps){partial=true;break outer;}
    }
  }
  run.ended=new Date().toISOString();run.endReason=partial?'chunk':'complete';
  ck.errors=Array.from(new Set(ck.errors.concat(errors)));save();
  // the verdict is over the WHOLE tour, not this run: earlier runs' failures
  // and console errors count
  for(const f of ck.failures)if(!errors.some(x=>x.includes(f.key)))errors.push('network tour: '+f.key+' -- '+f.message);
  for(const x of ck.errors)if(!errors.includes(x))errors.push(x);
  global.__tourSummary={done:count,failed:ck.failures.length,steps:allSteps,skipped,fresh,partial,runs:ck.runs.length,checkpoint:CK,
    carriedOver:ck.carriedOver||0,previousTree:ck.previousTree||null};
  console.log('Network smoke: '+count+' real loads across '+links.length+' calibrated pairs'+(ck.failures.length?' ('+ck.failures.length+' FAILED)':'')+
    (partial?'  PARTIAL: '+fresh+' this run, '+(allSteps-count-ck.failures.length)+' to go -- resume with the same --tour-checkpoint':(skipped?'  ('+skipped+' from earlier runs)':'')));
}

if (flag('ramps-smoke')) {
  const ramps=(await ev(`AidGame.RAMP_CONNECTIONS.concat(Object.values(AidGame.STAGES)
    .filter(s=>s.twoWayConnector).flatMap(s=>{var r=s.streetConnection;return [
      {id:r.id,from:'baker_stjoe',to:r.host,fromM:r.bakerM,toM:r.hostM,startNode:r.bakerNode,
        fromDir:1,driveDir:1,length:r.length,twoWay:true},
      {id:r.id,from:r.host,to:'baker_stjoe',fromM:r.hostM,toM:r.bakerM,startNode:r.hostNode,
        fromDir:-r.hostDir,driveDir:-1,length:r.length,twoWay:true}
    ];}))`)).filter(r=>!arg('ramp-id')||arg('ramp-id').split(',').includes(r.id));
  if(!ramps.length)throw Error('Unknown ramp fixture');
  for(const r of ramps){
    let captured=false;
    const fromDir=r.fromDir||1,metres=r.fromM-fromDir*20;
    await ev(`(function(){var A=AidGame,G=A.state;G.phase=A.PHASE.PAUSED;
      G._pendingLeg=null;G._legTransfer=null;G._careTransfer=null;G._choiceTransfer=null;G._circleResume=null;G.turn=null;G.junction=null;
      A.requestStage(${JSON.stringify(r.from)},{entry:{metres:${metres},dir:${fromDir},lockDir:true,junctionNode:${r.startNode}}});})()`);
    let state;
    for(let wait=0;wait<120;wait++){
      await new Promise(resolve=>setTimeout(resolve,100));
      state=await ev('({stage:AidGame.state.stage.id,phase:AidGame.state.phase})');
      if(state.stage===r.from&&state.phase==='PLAYING')break;
    }
    if(state.stage!==r.from||state.phase!=='PLAYING')throw Error('Ramp fixture load failed '+r.id);
    await ev(`(function(){var A=AidGame,G=A.state,r=${JSON.stringify(r)};
      G.distance=${metres};G.dir=${fromDir};G.needReverse=false;G.turn=null;G.junction=null;
      G.approach=null;G.exiting=null;G.baying=null;G.onramp=null;G.forkGraceM=0;
      G.forksTaken={};G.forkPromptIdx=-1;G.time=1800;G.redispatched=true;
      G.goal=G.dir>0?G.track.length:0;G.roaming=true;
      AidKernel.api.ac_sim_reset(12);G.speed=12;
      if(!r.automatic){
      var index=A.nextForkIndex(G.stage,G.track,G.distance,G.dir,{},null,0),f=G.stage.forks[index];
      if(!f||(f.left!==r.id&&f.right!==r.id))throw Error('Nearest physical ramp choice missing '+r.id);
      var heading=G.track.bearingAt(G.distance,G.dir);
      var arms=A.resolveForkSides(f,heading),left=arms.left===r.id;
      __probeStep(.01,{throttle:1,brake:0,steer:0,forkLeft:left,forkRight:!left});
      var armed={arm:G.forkArm,prompt:G.forkPrompt,phase:G.phase,dir:G.dir,distance:G.distance,heading:heading,arms:arms};
      __probeStep(.01,{throttle:1,brake:0,steer:0,confirmEdge:true});
      if(!G.junction||G.junction.target!==r.id)throw Error('Player ramp commitment failed '+r.id+' '+JSON.stringify({trace:window.__forkTrace,armed:armed,phase:G.phase,turn:G.turn,junction:G.junction,prompt:G.forkPrompt,metres:G.distance,dir:G.dir,taken:G.forksTaken,grace:G.forkGraceM,next:A.nextForkIndex(G.stage,G.track,G.distance,G.dir,G.forksTaken,G.prevStage,G.forkGraceM),cp:G.nextCp,stop:G.stopZone,approach:G.approach,exiting:G.exiting,onramp:G.onramp,sideRoad:G.sideRoad}));
      }
      window.__rampDriven=0;window.__rampSeen=false;
    })()`);
    for(let chunk=0;chunk<240;chunk++){
      state=await ev(`(function(){var A=AidGame,G=A.state,r=${JSON.stringify(r)};
        for(var i=0;i<36;i++){
          if(G.stage.id===r.id)__rampSeen=true;
          if(__rampSeen&&G.stage.id===r.to)break;
          if(G.junction&&G.junction.loading)break;
          var before=G.distance,onRamp=G.stage.id===r.id;
          // COMPETENT RAMP ROBOT (2026-09-17). The kernel's own design note
          // says a clean line is the optimal play: below ~0.35 g nothing
          // accumulates on the patient, only slowing down spares them. A robot
          // pinned at full throttle with no steering leaves a 27 m loop ramp
          // and grinds the patient to zero on the shoulder, which measures the
          // robot, not the ramp. Hold lane centre and brake to a
          // curvature-safe speed; raw full-throttle stays behind --ramps-raw.
          var input={throttle:1,brake:0,steer:0,uturnEdge:onRamp&&!r.twoWay,careAway:!r.twoWay};
          if(!${flag('ramps-raw')}&&!G.junction){
            var t=G.track,idx=Math.max(0,Math.min(t.count-1,Math.round(G.distance/t.step))),c=0;
            for(var k=0;k<=3;k++){var j=Math.max(0,Math.min(t.count-1,idx+G.dir*k));c=Math.max(c,Math.abs(t.curv[j]||0));}
            var safe=Math.sqrt(0.30*9.81/Math.max(c,1e-4));
            if(G.speed>safe*1.05){input.throttle=0;input.brake=0.6;}
            input.steer=Math.max(-1,Math.min(1,(0-G.lateral)*0.35));
          }
          __probeStep(.1,input);
          if(onRamp&&G.stage.id===r.id){
            var expectedDir=r.driveDir||1;
            if(G.dir!==expectedDir)throw Error('Connector turned wrong way '+r.id);
            __rampDriven+=Math.max(0,(G.distance-before)*expectedDir);
          }
        }
        return {stage:G.stage.id,phase:G.phase,seen:__rampSeen,driven:__rampDriven,distance:G.distance,patient:G.patient};
      })()`);
      if(!captured && arg('ramp-screenshots') && r.roundabout && r.automatic &&
          state.stage===r.id && state.driven>r.length*.4){
        const dir=path.resolve(arg('ramp-screenshots'));fs.mkdirSync(dir,{recursive:true});
        const shot=await call('Page.captureScreenshot',{format:'png'});
        fs.writeFileSync(path.join(dir,r.id+'-driver.png'),Buffer.from(shot.data,'base64'));
        await ev(`(()=>{
          const r=__probeRenderer,objects=[];
          r.signGroup.traverse(o=>{if(o.userData.aidRoundabout)objects.push(o);});
          if(!objects.length)throw Error('No roundabout model while driving circulating lane');
          const c=new THREE.Box3().setFromObject(objects[0]).getCenter(new THREE.Vector3());
          window.__savedViewUpdate=AidRender.Renderer.prototype.update;
          AidRender.Renderer.prototype.update=function(){
            this.camera.position.set(c.x+25,c.y+100,c.z+65);this.camera.lookAt(c);
            this.gl.render(this.scene,this.camera);
          };
          document.getElementById('hud').style.visibility='hidden';
          document.getElementById('music-mini').style.visibility='hidden';
        })()`);
        await new Promise(resolve=>setTimeout(resolve,300));
        const top=await call('Page.captureScreenshot',{format:'png'});
        fs.writeFileSync(path.join(dir,r.id+'-inspection.png'),Buffer.from(top.data,'base64'));
        await ev(`AidRender.Renderer.prototype.update=__savedViewUpdate;
          document.getElementById('hud').style.visibility='';document.getElementById('music-mini').style.visibility='';
          __probeRenderer.snapCamera();`);
        captured=true;
      }
      if(state.seen&&state.stage===r.to)break;
      if(!['PLAYING','JUNCTION'].includes(state.phase))throw Error('Ramp journey interrupted '+JSON.stringify(state));
      await new Promise(resolve=>setTimeout(resolve,40));
    }
    if(!state.seen||state.stage!==r.to||state.driven<r.length-3||Math.abs(state.distance-r.toM)>3)
      throw Error('Ramp was not driven continuously '+r.id+' '+JSON.stringify(state));
    console.log('Driven ramp OK: '+r.id+' '+state.driven.toFixed(1)+'m, correct destination pin');
  }
}
if (flag('choices-smoke')) {
  // Bounded command fixtures stand in for the intervening highway miles.
  // Each junction itself is driven, rendered, and loaded by the actual game.
  await ev(`(function(){var A=AidGame,G=A.state;G._pendingLeg=null;G._legTransfer=null;
    G._careTransfer=null;G._choiceTransfer=null;G.turn=null;G.junction=null;
    A.requestStage('kline_rd',{entry:{metres:2870,dir:1,lockDir:true,junctionNode:37110728}});})()`);
  let state;
  for(let wait=0;wait<120;wait++){
    state=await ev('({stage:AidGame.state.stage.id,phase:AidGame.state.phase})');
    if(state.stage==='kline_rd'&&state.phase==='PLAYING')break;
    await new Promise(r=>setTimeout(r,100));
  }
  if(state.stage!=='kline_rd')throw Error('Choice fixture failed to load');
  await ev(`(function(){var A=AidGame,G=A.state;
    G.dir=1;G.needReverse=false;G.turn=null;G.junction=null;G.time=1800;G.redispatched=true;
    G.approach=null;G.exiting=null;G.baying=null;G.onramp=null;G.forkGraceM=0;
    G.forksTaken={};G.forkPromptIdx=-1;G.roaming=true;G.goal=G.track.length;
    var f=G.stage.forks.find(f=>f.left==='smith_rd');G.distance=A.forkMetres(G.track,f)-20;
    AidKernel.api.ac_sim_reset(8);G.speed=8;
    var arms=A.resolveForkSides(f,G.track.bearingAt(G.distance,1)),left=arms.left==='smith_rd';
    __probeStep(.01,{throttle:1,brake:0,steer:0,forkLeft:left,forkRight:!left});
    __probeStep(.01,{throttle:1,brake:0,steer:0,confirmEdge:true});
    if(G.stage.id!=='kline_rd'||G.junction||!G._choiceTransfer||G._choiceTransfer.target!=='smith_rd')
      throw Error('Remote road choice jumped or failed to start its itinerary');
  })()`);
  for(let hop=0;hop<8;hop++){
    const planned=await ev(`(function(){var A=AidGame,G=A.state,r=G._choiceTransfer;
      if(!r)return null;var e=r.exit;if(!e||!e.physical)throw Error('Unverified choice connection');
      var d=e.approachDir||(e.metres>G.distance?1:-1);
      G.distance=e.metres-d*20;G.dir=d;G.needReverse=false;G.turn=null;G.junction=null;
      G.forksTaken={};G.forkArm=null;G.phase=A.PHASE.PLAYING;
      AidKernel.api.ac_sim_reset(8);G.speed=8;
      return {from:G.stage.id,to:e.target,at:e.metres,entry:e.fork[e.side+'Entry'].metres};
    })()`);
    if(!planned)break;
    for(let chunk=0;chunk<80;chunk++){
      state=await ev(`(function(){var G=AidGame.state;
        for(var n=0;n<8&&G.stage.id===${JSON.stringify(planned.from)}&&!(G.junction&&G.junction.loading);n++)
          __probeStep(.1,{throttle:1,brake:0,steer:0});
        return {stage:G.stage.id,phase:G.phase,distance:G.distance,choice:!!G._choiceTransfer};})()`);
      if(state.stage===planned.to&&state.phase==='PLAYING')break;
      await new Promise(r=>setTimeout(r,40));
    }
    if(state.stage!==planned.to||Math.abs(state.distance-planned.entry)>3)
      throw Error('Driven choice junction failed '+JSON.stringify({planned,state}));
    console.log('Road-choice junction OK: '+planned.from+' > '+state.stage+' exact arrival');
  }
  state=await ev('({stage:AidGame.state.stage.id,choice:!!AidGame.state._choiceTransfer})');
  if(state.stage!=='smith_rd'||state.choice)throw Error('Choice itinerary failed '+JSON.stringify(state));
  console.log('Distant choice OK: Kline to Smith via driven Guide junctions; intervening miles use command fixtures');
}
if (flag('intent-smoke')) {
  async function intentLoaded(id){
    for(let n=0;n<120;n++){
      if(await ev(`AidGame.state.stage.id===${JSON.stringify(id)}&&AidGame.state.phase==='PLAYING'`))return;
      await new Promise(r=>setTimeout(r,100));
    }
    throw Error('Intent fixture failed to load '+id);
  }
  await ev(`(()=>{const A=AidGame,G=A.state;G.phase=A.PHASE.PAUSED;
    G._pendingLeg=null;G._legTransfer=null;G._careTransfer=null;G._choiceTransfer=null;G._circleResume=null;
    G.turn=null;G.junction=null;A.requestStage('baker_stjoe',{entry:{metres:16000,dir:1,lockDir:true}});})()`);
  await intentLoaded('baker_stjoe');
  routeIntent.push(await ev(`(()=>{
    const A=AidGame,G=A.state,t=G.track,idle={throttle:0,brake:0,steer:0};
    for(const explicit of [false,true]){
      G.mission=A.MISSION.transport_stjoe;A.startRun(t,t.id,7,7,12345);
      const f=A.STAGES.baker_stjoe.forks.find(f=>f.left==='hannegan_rd'||f.right==='hannegan_rd');
      const goal=t.length-100;
      Object.assign(G,{phase:A.PHASE.PLAYING,distance:A.forkMetres(t,f)-20,dir:1,goal,
        roaming:true,redispatched:true,turn:null,junction:null,needReverse:false,forkGraceM:0,forksTaken:{},forkPromptIdx:-1});
      AidKernel.api.ac_sim_reset(6);G._lastOdo=0;
      A.beginRoadChoice('harborview_i5',false);G.turn=null;G.needReverse=false;
      const arms=A.resolveForkSides(f,t.bearingAt(G.distance,1)),before=G.distance;
      __probeStep(.01,explicit?{...idle,[!arms.left?'forkLeft':'forkRight']:true}:idle);
      __probeStep(.01,{...idle,confirmEdge:true});
      if(G._choiceTransfer||G.goal!==goal||G.junction||G.phase!==A.PHASE.PLAYING||Math.abs(G.distance-before)>1)
        throw Error('STAY did not cancel the prior route');
    }
    G.mission=A.MISSION.transport_stjoe;A.startRun(t,t.id,7,7,12345);
    let seed=0;while(((AidKernel.api.ac_mix((seed^0x5cef1e5d)>>>0)>>>7)%100)<10)seed++;
    const m=40000,M={id:'probe-scene-handoff',stage:t.id,kind:'RESPONSE',dir:1,fromFrac:(m-500)/t.length,dest:'THE SCENE'};
    Object.assign(G,{mission:M,distance:m,startDistance:m-2500,goal:m,dir:1,carrying:false,
      careDest:'HARBORVIEW MEDICAL CENTER',seed,phase:A.PHASE.PLAYING,roaming:false,redispatched:true,
      turn:null,junction:null,needReverse:false,legIndex:1,priorMetres:1000,
      _choiceTransfer:null,_careTransfer:null,_pendingLeg:null,_legTransfer:null});
    AidKernel.api.ac_sim_reset(0);G._lastOdo=0;__probeStep(.01,idle);
    if(G.distance!==m||!G.carrying||!G.handedOff||G.careDest!=='HARBORVIEW MEDICAL CENTER'||G.priorMetres!==3500)
      throw Error('Scene handoff relocated ambulance or lost dispatcher order');
    return {stayCases:2,handoffMetres:G.distance,careDest:G.careDest};
  })()`));
  const circle=await ev(`(()=>{
    const A=AidGame,G=A.state,t=G.track,r=A.RAMP_CONNECTIONS.find(r=>r.id==='kendall_542_wb_through');
    const middle=(r.fromM+r.toM)/2;
    G.mission={id:'probe-circle-pickup',stage:t.id,kind:'RESPONSE',dir:1,fromFrac:(middle-2500)/t.length,toFrac:middle/t.length,dest:'THE SCENE'};
    A.startRun(t,t.id,7,7,12345);
    Object.assign(G,{distance:r.fromM,phase:A.PHASE.PLAYING,redispatched:true,turn:null,junction:null,needReverse:false,
      _choiceTransfer:null,_careTransfer:null,_pendingLeg:null,_legTransfer:null});
    if(G.goal-r.toM<35)throw Error('Pickup is still on obsolete circle chord');
    window.__intentGoal=G.goal;A.stepRoundabout({});
    const j=G.junction;if(!j||j.target!==r.id)throw Error('Circle objective skipped circulating lane');
    A.requestStage(j.target,{fromStage:j.fromStage,entry:j.entry});return r;
  })()`);
  await intentLoaded(circle.id);
  await ev(`(()=>{const A=AidGame,G=A.state;G.distance=G.track.length-10;A.stepConnector();
    const j=G.junction;if(!j)throw Error('Circle exit missing');G.distance=j.atM;
    A.requestStage(j.target,{fromStage:j.fromStage,entry:j.entry});})()`);
  await intentLoaded(circle.from);
  routeIntent.push(await ev(`(()=>{const G=AidGame.state;
    if(G.goal!==__intentGoal||(G.goal-G.distance)*G.dir<35||G.carrying)throw Error('Circle exit lost reachable pickup');
    return {circle:G.stage.id,goal:G.goal,exit:G.distance,remainingM:(G.goal-G.distance)*G.dir};})()`));
  console.log('Route intent OK: '+JSON.stringify(routeIntent));
}
if (flag('network-smoke') || flag('ramps-smoke') || flag('choices-smoke') || flag('intent-smoke')) {
  if(flag('itinerary-smoke')){
    await ev(`(function(){var A=AidGame,G=A.state;G._pendingLeg=null;G._legTransfer=null;G.turn=null;G.junction=null;
      A.requestStage('baker_stjoe',{entry:{metres:16000,dir:1,junctionNode:3438475848}});})()`);
    for(let n=0;n<120;n++){if(await ev("AidGame.state.stage.id==='baker_stjoe'&&AidGame.state.phase==='PLAYING'"))break;await new Promise(r=>setTimeout(r,100));}
  }
  await ev('AidGame.step=window.__probeStep;delete window.__probeStep;AidRender.Renderer.prototype.update=window.__probeRenderUpdate;delete window.__probeRenderUpdate');
}

if (flag('itinerary-smoke')) {
  const report = await ev(`(function(){
    var A=AidGame,G=A.state;
    if(G.stage.id!=='baker_stjoe')throw new Error('Itinerary fixture requires Baker');
    G.mission=A.MISSION.hannegan_high_sumas;
    A.startRun(G.track,'baker_stjoe',3,7,20260806);A.setPhase(A.PHASE.PLAYING);
    var node=A.VERIFIED_JUNCTIONS.find(j=>j.b==='hannegan_rd');
    G.distance=node.aM-20;G.goal=G.distance;G.time=1800;G.redispatched=true;
    var from=G.distance,source=G.track;A.advanceMissionLeg();
    if(G.distance!==from||G.track!==source||G.legIndex!==1)throw new Error('Assignment relocated the rig');
    return {from:from,junction:node.aM};
  })()`);
  let state;
  for(let chunk=0;chunk<60;chunk++){
    state=await ev(`(function(){
      var A=AidGame,G=A.state;
      for(var i=0;i<8&&G.stage.id==='baker_stjoe'&&!(G.junction&&G.junction.loading);i++)
        A.step(.1,{throttle:1,brake:0,steer:0});
      return {stage:G.stage.id,leg:G.legIndex,distance:G.distance,phase:G.phase,
        pending:!!G._pendingLeg,loading:!!(G.junction&&G.junction.loading)};
    })()`);
    if(state.stage==='hannegan_rd')break;
    if(chunk%10===0)console.log('Itinerary approach: '+JSON.stringify(state));
    await new Promise(r=>setTimeout(r,100));
  }
  if(state.stage!=='hannegan_rd'||state.leg!==1||state.pending||state.distance>80)
    throw new Error('Physical handoff failed: '+JSON.stringify(state));
  report.arrival=state.distance;
  await ev(`(function(){
    var A=AidGame,G=A.state;G.distance=G.goal;G.startDistance=0;A.advanceMissionLeg();
    if(!G.turn||G.dir!==1||!G.needReverse)throw new Error('Forest-road return has no driven turnaround');
    window.__probeReturnGoal=G.goal;G.distance=G.turn.atM;
    AidKernel.api.ac_sim_reset(8);
  })()`);
  for(let chunk=0;chunk<50;chunk++){
    state=await ev(`(function(){
      var A=AidGame,G=A.state;
      for(var i=0;i<8&&G.turn;i++)A.step(.1,{throttle:.4,brake:0,steer:0});
      return {turn:!!G.turn,dir:G.dir,reverse:G.needReverse,goal:G.goal,leg:G.legIndex};
    })()`);
    if(!state.turn)break;
  }
  if(state.turn||state.dir!==-1||state.reverse||state.goal!==await ev('__probeReturnGoal'))
    throw new Error('Turnaround lost the scripted return leg: '+JSON.stringify(state));
  report.returnLeg=state.leg;report.returnDir=state.dir;
  console.log('Physical itinerary OK: '+JSON.stringify(report));
}

const musicHover = [];
if (flag('music-smoke')) {
  // Hold an actual mouse over the original hit target. Sampling layout over
  // time catches a hover/reflow loop that a single screenshot cannot detect.
  for (const width of [1280, 840, 600]) {
    await call('Emulation.setDeviceMetricsOverride', {width,height:720,deviceScaleFactor:1,mobile:false});
    await call('Input.dispatchMouseEvent', {type:'mouseMoved',x:10,y:10});
    await new Promise(r=>setTimeout(r,600));
    const before = await ev(`(()=>{const b=document.getElementById('mini-shuffle').getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height};})()`);
    await call('Input.dispatchMouseEvent', {type:'mouseMoved',x:before.x+before.w/2,y:before.y+before.h/2});
    const result = [];
    for(let sample=0;sample<12;sample++) {
      result.push(await ev(`(()=>{
        const b=document.getElementById('mini-shuffle').getBoundingClientRect();
        const p=document.getElementById('mini-nowplaying'),s=getComputedStyle(p),r=p.getBoundingClientRect();
        return {x:b.x,y:b.y,visible:s.display!=='none'&&s.visibility!=='hidden'&&r.height>0,
          left:r.left,right:r.right,bottom:r.bottom};
      })()`));
      await new Promise(r=>setTimeout(r,100));
    }
    const summary={width,before,samples:result.length,visible:result.filter(r=>r.visible).length,
      maxMovement:Math.max(...result.map(r=>Math.hypot(r.x-before.x,r.y-before.y))),
      onScreen:result.every(r=>!r.visible||(r.left>=0&&r.right<=width+.5&&r.bottom<=720))};
    if(summary.visible!==summary.samples||summary.maxMovement>.5||!summary.onScreen)
      errors.push('Music hover unstable: '+JSON.stringify(summary));
    // Move through the join between the controls and readout, then onto a
    // service link. Merely looking at the song must not change the selection.
    const link=await ev(`(()=>{const p=document.getElementById('mini-nowplaying'),a=p.querySelector('a:not([hidden])');if(!a)return null;const r=a.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    if(link){
      await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:before.x+before.w/2,y:before.y+before.h+1});
      await new Promise(r=>setTimeout(r,120));
      await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:link.x,y:link.y});
      await new Promise(r=>setTimeout(r,180));
      summary.linkReachable=await ev(`!!document.elementFromPoint(${link.x},${link.y})?.closest('.mnp-links a')`);
      if(!summary.linkReachable)errors.push('Music hover links vanish crossing to readout at '+width);
    }
    musicHover.push(summary);
  }
  await call('Emulation.clearDeviceMetricsOverride');
  console.log('Music hover: '+JSON.stringify(musicHover));
}

let roundaboutView = null;
/* --view-screenshot <png> (2026-09-17): the driver's own camera after the
 * soak, for looking at a world feature where the rig actually is (SkyTrain
 * guideways, bridge decks). --skytrain-check counts what skytrain.js has
 * visible this frame and writes it to the report as `skytrain`. */
let skytrain=null;
if(flag('skytrain-check')){
  skytrain=await ev(`(()=>{const S=window.AidSkyTrain;if(!S)return {loaded:false};
    const G=AidGame.state,r=__probeRenderer;let girders=0,trains=0,cars=0;
    r.scene.traverse(o=>{});
    const grp=r.scene.children.find(c=>c.children&&c.children.some(x=>x.cars));
    if(grp){for(const c of grp.children){if(c.cars){if(c.visible){trains++;cars+=c.cars.filter(k=>k.visible).length;}}else if(c.visible&&c.children&&c.children.length===3)girders++;}}
    return {loaded:true,stage:G.stage.id,distance:Math.round(G.distance),year:G.era.year,
      sections:(S.SECTIONS[G.stage.id]||[]).filter(x=>x.since<=G.era.year).map(x=>x.id),
      groupVisible:!!(grp&&grp.visible),girders,trains,cars};})()`);
  console.log('SkyTrain: '+JSON.stringify(skytrain));
}
/* --sky-screenshot <png> (2026-09-17): an inspection view from 160 m above
 * the rig looking down-road, for seeing terrain folds and misplaced masses
 * the driver's camera only shows as a dark shape. Not the player's camera. */
if(arg('sky-screenshot')){
  await ev(`(()=>{const r=__probeRenderer,G=AidGame.state;window.__viewStep=AidGame.step;AidGame.step=function(){};
    const p=r.posAtMetres(G.distance,0,{});const q=r.posAtMetres(G.distance+G.dir*200,0,{});
    AidRender.Renderer.prototype.update=function(){this.camera.position.set(p.x-G.dir*60,p.y+160,p.z);this.camera.lookAt(q.x,q.y,q.z);this.gl.render(this.scene,this.camera);};
    document.getElementById('hud').style.visibility='hidden';document.getElementById('music-mini').style.visibility='hidden';})()`);
  await new Promise(r=>setTimeout(r,700));
  const shot=await call('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(path.resolve(arg('sky-screenshot')),Buffer.from(shot.data,'base64'));
}
/* --eval <js> (2026-09-18): print one expression from the live page after the soak */
if(arg('eval')){
  try{console.log('EVAL: '+JSON.stringify(await ev(`(function(){try{return (${arg('eval')});}catch(e){return 'ERR '+e.message;}})()`)));}
  catch(e){console.log('EVAL failed: '+e.message);}
}
if(arg('view-screenshot')){
  await new Promise(r=>setTimeout(r,400));
  const shot=await call('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(path.resolve(arg('view-screenshot')),Buffer.from(shot.data,'base64'));
}
if(flag('roundabout-view')) {
  await ev('window.__viewStep=AidGame.step;AidGame.step=function(){}');
  roundaboutView=await ev(`(()=>{
    const r=__probeRenderer,G=AidGame.state,js=AidFurniture.junctions.roundabouts;
    const j=js.reduce((a,b)=>Math.abs(a.s-G.distance)<Math.abs(b.s-G.distance)?a:b);
    const objects=[];r.signGroup.traverse(o=>{if(o.userData.aidRoundabout)objects.push(o);});
    const obj=objects.find(o=>o.userData.aidRoundabout.id===j.id);
    if(!obj)throw Error('Mapped roundabout absent from actual scene: '+j.name);
    const box=new THREE.Box3().setFromObject(obj),centre=box.getCenter(new THREE.Vector3());
    window.__roundaboutViewCentre=centre;
    return {stage:G.stage.id,id:j.id,name:j.name,year:G.era.year,
      metadata:obj.userData.aidRoundabout,extent:box.getSize(new THREE.Vector3()).toArray()};
  })()`);
  if(arg('screenshot')){
    const shot=await call('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.resolve(arg('screenshot')).replace(/\.png$/,'-driver.png'),Buffer.from(shot.data,'base64'));
  }
  // A second, labelled inspection viewpoint reveals kerb/apron volume and
  // approach placement. It is not passed off as the normal player's camera.
  await ev(`(()=>{
    const r=__probeRenderer,c=__roundaboutViewCentre;
    AidRender.Renderer.prototype.update=function(){
      this.camera.position.set(c.x+25,c.y+100,c.z+65);this.camera.lookAt(c);
      this.gl.render(this.scene,this.camera);
    };
    document.getElementById('hud').style.visibility='hidden';
    document.getElementById('music-mini').style.visibility='hidden';
  })()`);
  await new Promise(r=>setTimeout(r,700));
  console.log('Roundabout view: '+JSON.stringify(roundaboutView));
}

/* the published state must be finite — a NaN here reaches the vertex buffer */
const stateNaN = await ev(`(function(){
  var G = AidGame.state, bad = [];
  ['speed','lateral','yaw','patient','grip','distance','roadRough',
   'roadShake','_roadHalf','_roadSh'].forEach(function(k){
     var v = G[k]; if (typeof v === 'number' && !isFinite(v)) bad.push(k); });
  return bad.join(',');
})()`);

const nan = JSON.parse(await ev('JSON.stringify(window.__nan || [])') || '[]');
const finalState=await ev('({phase:AidGame.state.phase,mission:AidGame.state.mission.id,stage:AidGame.state.stage.id,distance:AidGame.state.distance})');
console.log('Final state: '+JSON.stringify(finalState));
if (arg('at-mp') !== undefined && finalState?.phase !== 'PLAYING') errors.push('Positioned driving probe left PLAYING');
const expectedMission=flag('itinerary-smoke')?'hannegan_high_sumas':arg('mission-id');
if (expectedMission && finalState?.mission !== expectedMission) errors.push('Named mission fixture changed unexpectedly');
if (arg('screenshot')) {
  const output=path.resolve(arg('screenshot'));
  const shot=await call('Page.captureScreenshot',{format:'png'});
  if (!shot?.data) await bail(1,'probe: screenshot capture failed');
  fs.mkdirSync(path.dirname(output),{recursive:true});
  fs.writeFileSync(output,Buffer.from(shot.data,'base64'));
  console.log('Screenshot: '+output);
}

let combatSmoke = null;
if (flag('combat-smoke')) {
  const last = combatTrace[combatTrace.length - 1] || {};
  const anyLive = combatTrace.some(r => r.live);
  const maxSeen = Math.max(0, ...combatTrace.map(r => r.seen || 0));
  const maxSlots = Math.max(0, ...combatTrace.map(r => (r.slots || []).length));
  const used = last.used || 0, destroyed = last.destroyed || 0;
  const pool = JSON.parse(await ev(`(function(){var R=window.__probeRenderer;if(!R||!R._cbPool)return '{"pool":null}';
    var n=0,vis=0;for(var k in R._cbPool){n++;if(R._cbPool[k].visible)vis++;}return JSON.stringify({pool:n,visible:vis});})()`));
  combatSmoke = { anyLive, maxSeen, maxSlots, used, destroyed, rams: last.rams || 0, pool, last, trace: combatTrace };
  const fails = [];
  if (!anyLive) fails.push('combat never went live under combatAnywhere');
  if (maxSeen < 3) fails.push(`only ${maxSeen} bandit designs seen`);
  if (destroyed < 1) fails.push('no bandit destroyed');
  if (maxSlots < 1) fails.push('no pickup ever held');
  if (used < 1) fails.push('no pickup fired through the Z/C keys');
  if (pool.pool === null) fails.push('renderer combat pool never built');
  console.log(`
COMBAT SMOKE: live=${anyLive} designsSeen=${maxSeen} destroyed=${destroyed} rams=${last.rams || 0} pickupsHeldMax=${maxSlots} pickupsUsed=${used} pool=${JSON.stringify(pool)}`);
  if (fails.length) { for (const f of fails) console.log('  FAIL ' + f); errors.push('combat-smoke: ' + fails.join('; ')); }
  else console.log('  combat chain OK: keys -> combat -> impacts -> renderer -> HUD');
}

console.log('\n' + '='.repeat(64));
if (nan.length) {
  console.log(`NaN GEOMETRY: ${nan.length} (three.js will reprint every frame)`);
  for (const h of nan)
    console.log(`  ${h.verts} verts, first bad vertex ${h.firstBadVert}\n` +
                `    BUILT AT: ${h.birth}`);
}
if (stateNaN) console.log(`NaN GAME STATE: ${stateNaN}`);
if (errors.length) {
  console.log(`CONSOLE ERRORS: ${errors.length}`);
  for (const e of [...new Set(errors)].slice(0, 10)) console.log('  ' + e);
}
const ok = !nan.length && !stateNaN && !errors.length;
const tourSummary = global.__tourSummary || null;
if (arg('report')) {
  const output=path.resolve(tourSummary&&tourSummary.partial?arg('report').replace(/\.json$/,'')+'.partial.json':arg('report'));
  fs.mkdirSync(path.dirname(output),{recursive:true});
  fs.writeFileSync(output,JSON.stringify({ok,root:LIVE,errors,nanGeometry:nan.length,
    stateNaN,finalState,musicHover,roundaboutView,routeIntent,checks:{intent:flag('intent-smoke'),roundaboutView:flag('roundabout-view'),music:flag('music-smoke'),choices:flag('choices-smoke'),network:flag('network-smoke'),ramps:flag('ramps-smoke'),rampSelection:arg('ramp-id')||'all',rampDriver:flag('ramps-raw')?'raw full throttle, no steer':'lane-hold + curvature-safe braking (0.30 g)',itinerary:flag('itinerary-smoke'),
      tally:flag('tally-smoke'),junctions:flag('junction-smoke'),drivingSeconds:SOAK},
  roadwayTrace: flag('trace-roadway') ? roadwayTrace : undefined,
  skytrain: skytrain,
  combatSmoke: combatSmoke ? { ...combatSmoke, trace: undefined } : undefined,
  networkTour: tourSummary || undefined,
    kernelVersion:await ev('AidKernel.api.ac_version()')},null,2)+'\n');
}
console.log(ok ? 'PROBE OK — console clean, no NaN' : 'PROBE FAILED');
console.log('='.repeat(64));
if(!flag('keep')) {
  // Close the browser while its asset server is still available.
  await call('Browser.close');
}
await bail(ok ? 0 : 1);
