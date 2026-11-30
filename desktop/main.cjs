'use strict';
const {app, BrowserWindow, Menu, protocol, net, ipcMain, dialog, shell} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {pathToFileURL} = require('node:url');
const {scoreStore, assetPath} = require('./storage.cjs');
const probe = process.argv.includes('--gac-probe');
const option = name => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1]; };
if (probe) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'gac-desktop-probe-'));
  app.setPath('userData', profile);
}
app.setName('Glacier Aid Call');
app.setAppUserModelId('com.stoothoff.glacieraidcall');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
protocol.registerSchemesAsPrivileged([{scheme: 'gac', privileges: {
  standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true
}}]);
const live = path.join(__dirname, '..', 'live');
const mime = {'.wasm': 'application/wasm', '.js': 'application/javascript',
  '.json': 'application/json', '.css': 'text/css', '.html': 'text/html',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav'};
const musicHosts = new Set(['open.spotify.com', 'soundcloud.com', 'hearthis.at',
  'www.tidal.com', 'tidal.com', 'listen.tidal.com', 'music.amazon.com',
  'www.amazon.com', 'geo.music.apple.com', 'music.apple.com']);
let win, store, openingLink = false;
function trusted(event) {
  return win && event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame &&
    event.senderFrame.url.startsWith('gac://game/');
}
async function external(address) {
  let url;
  try { url = new URL(address); } catch { return; }
  if (!['http:', 'https:'].includes(url.protocol) || !musicHosts.has(url.hostname) ||
      url.username || url.password || openingLink || probe) return;
  openingLink = true;
  try {
    const answer = await dialog.showMessageBox(win, {type: 'question', title: 'Listen in your browser',
      message: 'Open this music service in your browser?', detail: url.hostname,
      buttons: ['Open browser', 'Stay in game'], defaultId: 1, cancelId: 1, noLink: true});
    if (answer.response === 0) await shell.openExternal(url.href);
  } finally { openingLink = false; }
}
async function createWindow() {
  Menu.setApplicationMenu(null);
  store = scoreStore(path.join(app.getPath('userData'), 'saves'));
  protocol.handle('gac', async request => {
    try {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('', {status: 405});
      const file = assetPath(live, request.url);
      if (!file) return new Response('', {status: 403});
      if (!fs.statSync(file).isFile()) return new Response('', {status: 404});
      const range = request.headers.get('range');
      const result = await net.fetch(pathToFileURL(file).href, {
        method: request.method, headers: range ? {Range: range} : undefined
      });
      const headers = new Headers(result.headers);
      const type = mime[path.extname(file).toLowerCase()];
      if (type) headers.set('content-type', type);
      return new Response(request.method === 'HEAD' ? null : result.body,
        {status: result.status, statusText: result.statusText, headers});
    } catch { return new Response('', {status: 404}); }
  });
  win = new BrowserWindow({width: 1440, height: 900, minWidth: 960, minHeight: 600,
    title: 'Glacier Aid Call', backgroundColor: '#090c14', show: false,
    icon: path.join(__dirname, 'icon.ico'), autoHideMenuBar: true,
    webPreferences: {preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false, contextIsolation: true, sandbox: true,
      backgroundThrottling: false, spellcheck: false, devTools: !app.isPackaged || probe}});
  const session = win.webContents.session;
  session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  session.setPermissionCheckHandler(() => false);
  win.webContents.setWindowOpenHandler(({url}) => { void external(url); return {action: 'deny'}; });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('gac://game/')) { event.preventDefault(); void external(url); }
  });
  win.webContents.on('will-attach-webview', event => event.preventDefault());
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { event.preventDefault(); win.setFullScreen(!win.isFullScreen()); }
    if (input.key === 'F12' && !app.isPackaged) { event.preventDefault(); win.webContents.toggleDevTools(); }
    if ((input.control || input.meta) && input.key.toLowerCase() === 'r' && app.isPackaged) event.preventDefault();
  });
  ipcMain.on('gac:scores:read', event => { event.returnValue = trusted(event) ? store.read() : null; });
  ipcMain.on('gac:scores:write', (event, raw) => { event.returnValue = !!trusted(event) && store.write(raw); });
  ipcMain.on('gac:fullscreen', event => { if (trusted(event)) win.setFullScreen(!win.isFullScreen()); });
  ipcMain.on('gac:quit', event => { if (trusted(event)) app.quit(); });
  win.on('close', () => session.flushStorageData());
  if (probe) {
    const {run} = require('./probe.cjs');
    await run(win, option('--gac-probe-output'), app);
  } else {
    win.once('ready-to-show', () => win.show());
    win.webContents.on('render-process-gone', (_event, detail) => {
      dialog.showErrorBox('Glacier Aid Call stopped', 'The game renderer stopped (' + detail.reason + '). Your saved scores are retained. Please restart the game.');
    });
    await win.loadURL('gac://game/index.html');
  }
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
  app.whenReady().then(createWindow).catch(error => {
    if (probe) { console.error(error); app.exit(1); }
    else { dialog.showErrorBox('Glacier Aid Call could not start', error.message); app.quit(); }
  });
  app.on('window-all-closed', () => app.quit());
}
