'use strict';
const fs = require('node:fs');
const path = require('node:path');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run(win, output, app) {
  const errors = [], wc = win.webContents;
  let state = null;
  const report = {packaged: app.isPackaged, appVersion: app.getVersion(), step: 'create renderer', errors};
  const publish = () => {
    if (output) {
      const file = path.resolve(output);
      fs.mkdirSync(path.dirname(file), {recursive: true});
      fs.writeFileSync(file, JSON.stringify(report, null, 2) + '\n');
    }
  };
  const deadline = setTimeout(() => {
    errors.push('Probe timed out at: ' + report.step);
    report.ok = false; publish(); app.exit(1);
  }, 120000);
  const record = text => {
    // These surveyed overlays are explicitly optional in the web game too.
    if (/Failed to load resource.*(?:junctions|crossings|poles)_/.test(text)) return;
    if (!errors.includes(text)) errors.push(text);
  };
  try {
    // A hidden, never-navigated WebContents may have no renderer yet. Waiting
    // for Runtime.enable before its first navigation would wait indefinitely.
    await wc.loadURL('about:blank');
    wc.debugger.attach('1.3');
    wc.debugger.on('message', (_event, method, p) => {
      if (method === 'Runtime.exceptionThrown') record(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
      if (method === 'Runtime.consoleAPICalled' && p.type === 'error') record(p.args.map(a => a.value || a.description || '').join(' '));
      if (method === 'Log.entryAdded' && p.entry.level === 'error') record(p.entry.text + ' <' + (p.entry.url || '') + '>');
    });
    wc.on('render-process-gone', (_event, detail) => record('Renderer stopped: ' + detail.reason));
    await wc.debugger.sendCommand('Runtime.enable');
    await wc.debugger.sendCommand('Log.enable');
    report.step = 'load game';
    await wc.loadURL('gac://game/index.html?seed=20260806&stage=baker_stjoe&era=3&month=7&diff=1&hour=14&mission=3');
    const evaluate = expression => wc.executeJavaScript(expression, true);
    const key = (type, name, code) => wc.debugger.sendCommand('Input.dispatchKeyEvent', {
      type, key: name, code: name, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code
    });
    for (let i = 0; i < 90; i++) {
      if (await evaluate('!!(window.AidGame && window.AidKernel && AidKernel.api && AidKernel.api.ac_version)')) break;
      await delay(500);
    }
    report.step = 'menus';
    // CDP input works with the hidden diagnostic window; OS input needs focus.
    await delay(6000);
    for (let i = 0; i < 12; i++) {
      if (await evaluate('window.AidGame && AidGame.state.phase') === 'PLAYING') break;
      await key('keyDown', 'Enter', 13);
      await key('keyUp', 'Enter', 13);
      await delay(1000);
    }
    if (await evaluate('AidGame.state.phase') !== 'PLAYING') throw new Error('Executable did not enter PLAYING');
    report.step = 'kernel and saves';
    report.origin = await evaluate('location.origin');
    report.kernelVersion = await evaluate('AidKernel.api.ac_version()');
    report.kernelSource = await evaluate('AidKernel.source');
    if (report.kernelSource !== 'wasm') throw new Error('Executable unexpectedly fell back from WASM');
    if (report.kernelVersion !== Math.round(Number(app.getVersion().split('.').slice(0, 2).join('.')) * 100)) throw new Error('Kernel/app version mismatch');
    report.wasm = await evaluate("fetch('aid_kernel.wasm').then(async r=>({status:r.status,type:r.headers.get('content-type'),valid:WebAssembly.validate(await r.arrayBuffer())}))");
    if (report.wasm.status !== 200 || report.wasm.type !== 'application/wasm' || !report.wasm.valid) throw new Error('Packaged WASM fetch failed');
    report.scoreRows = await evaluate('AidScores.table().length');
    report.desRows = await evaluate("AidScores.table().filter(r=>r.name==='DES').length");
    if (report.scoreRows !== 50 || report.desRows < 6) throw new Error('Historic score table missing');
    const saved = path.join(app.getPath('userData'), 'saves', 'scores.json');
    report.fileSave = fs.existsSync(saved) && JSON.parse(fs.readFileSync(saved, 'utf8')).length === 50;
    if (!report.fileSave) throw new Error('Atomic desktop score twin did not save');
    report.rendererIsolation = await evaluate("typeof require==='undefined' && typeof process==='undefined' && !!window.AidDesktop");
    if (!report.rendererIsolation) throw new Error('Desktop bridge isolation failed');
    report.step = 'driving';
    const startDistance = await evaluate('AidGame.state.distance');
    await key('keyDown', 'ArrowUp', 38);
    await delay(12000);
    await key('keyUp', 'ArrowUp', 38);
    state = await evaluate(`(function(){var G=AidGame.state;return {
      phase:G.phase,mission:G.mission.id,stage:G.stage.id,distance:G.distance,speed:G.speed,
      finite:['distance','speed','patient','lateral','yaw'].every(k=>Number.isFinite(G[k]))
    };})()`);
    if (state.phase !== 'PLAYING' || !state.finite) throw new Error('Executable driving state invalid');
    if (Math.abs(state.distance - startDistance) < 1) throw new Error('Executable never moved under throttle');
    report.step = 'complete';
  } catch (error) { record(error.stack || error.message); }
  report.state = state;
  report.ok = errors.length === 0;
  clearTimeout(deadline);
  publish();
  console.log(JSON.stringify(report));
  wc.session.flushStorageData();
  app.exit(report.ok ? 0 : 1);
}
module.exports = {run};
