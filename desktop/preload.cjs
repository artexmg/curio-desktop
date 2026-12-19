'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('curioDesktop', Object.freeze({
  version: process.argv.findLast(arg => arg.startsWith('--curio-version='))?.split('=')[1],
  platform: process.platform,
  onAbout: callback => { ipcRenderer.on('curio:about', () => callback()); },
  getSharePreview: (url, cover) => ipcRenderer.invoke('curio:share-preview', url, cover),
  sync: action => ipcRenderer.invoke('curio:sync', action),
  saveShare: output => ipcRenderer.invoke('curio:share', output),
  ...(['darwin', 'win32'].includes(process.platform) ? {
    shareNative: output => ipcRenderer.invoke('curio:share-native', output)
  } : {}),
  composeShare: output => ipcRenderer.invoke('curio:share-compose', output),
  updates: action => ipcRenderer.invoke('curio:updates', action),
  onUpdate: callback => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('curio:update-state', listener);
    return () => ipcRenderer.removeListener('curio:update-state', listener);
  },
  loadLibrary: () => ipcRenderer.invoke('curio:load'),
  saveLibrary: value => ipcRenderer.invoke('curio:save', value),
  getMetadata: url => ipcRenderer.invoke('curio:metadata', url),
  exportLibrary: value => ipcRenderer.invoke('curio:export', value),
  importLibrary: () => ipcRenderer.invoke('curio:import')
}));
ipcRenderer.on('curio:capture', (_event, value) => {
  window.location.hash = 'capture=' + encodeURIComponent(JSON.stringify(value));
});
