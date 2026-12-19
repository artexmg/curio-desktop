'use strict';
const path = require('node:path');
const {name: packageName} = require('../package.json');

// electron-builder strips build.productName from the packaged manifest.
// Electron may already have cached paths under either name before our code runs.
function claimProfile(app) {
  app.setName('Curio');
  const base = app.getPath('appData');
  const defaults = [path.join(base, 'Mimati'), path.join(base, packageName)];
  const curio = path.join(base, 'Curio');
  const explicit = app.commandLine.hasSwitch('user-data-dir');
  const legacy = directory => !explicit && defaults.includes(directory) ? curio : directory;
  const userData = legacy(app.getPath('userData'));
  const sessionData = legacy(app.getPath('sessionData'));
  app.setPath('userData', userData);
  app.setPath('sessionData', sessionData);
  // Keep the existing lock identity when an older copy is still running.
  const primary = app.requestSingleInstanceLock();
  app.setName('Mimati');
  return primary;
}

module.exports = {claimProfile};
