'use strict';
const path = require('node:path');

// Pin both paths before Chromium opens the library. Electron can cache the
// original product name's paths before setName(), including on packaged builds.
// Keep existing explicit paths for isolated tests and command-line profiles.
function claimProfile(app) {
  const base = app.getPath('appData');
  const mimati = path.join(base, 'Mimati');
  const curio = path.join(base, 'Curio');
  const explicit = app.commandLine.hasSwitch('user-data-dir');
  const legacy = directory => !explicit && directory === mimati ? curio : directory;
  const userData = legacy(app.getPath('userData'));
  const sessionData = legacy(app.getPath('sessionData'));
  app.setPath('userData', userData);
  app.setPath('sessionData', sessionData);
  // Keep the existing lock identity when an older copy is still running.
  app.setName('Curio');
  const primary = app.requestSingleInstanceLock();
  app.setName('Mimati');
  return primary;
}

module.exports = {claimProfile};
