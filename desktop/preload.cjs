'use strict';
const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('AidDesktop', Object.freeze({
  readScores: () => ipcRenderer.sendSync('gac:scores:read'),
  writeScores: raw => ipcRenderer.sendSync('gac:scores:write', raw),
  toggleFullscreen: () => ipcRenderer.send('gac:fullscreen'),
  quit: () => ipcRenderer.send('gac:quit')
}));
