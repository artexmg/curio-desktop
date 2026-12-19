'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {claimProfile} = require('./profile.cjs');
const {build} = require('../package.json');

// Model Electron's name-based defaults and explicit path overrides without
// reading from or writing to the user's actual profile.
function fakeApp(paths, primary = true) {
  return {
    name: build.productName,
    commandLine: {hasSwitch: () => false},
    setName(value) { this.name = value; },
    getPath(key) {
      if (key === 'appData') return 'appData';
      if (key === 'sessionData') return paths.sessionData || this.getPath('userData');
      assert.equal(key, 'userData');
      return paths.userData || path.join('appData', this.name);
    },
    setPath(key, value) { paths[key] = value; },
    requestSingleInstanceLock() {
      this.lock = {name: this.name, ...paths};
      return primary;
    }
  };
}

test('Mimati acquires the legacy lock and keeps the Curio profile after the display name changes', () => {
  const app = fakeApp({});
  const directory = path.join('appData', 'Curio');
  assert.equal(claimProfile(app), true);
  assert.deepEqual(app.lock, {name: 'Curio', userData: directory, sessionData: directory});
  assert.equal(app.name, 'Mimati');
  assert.equal(app.getPath('userData'), directory);
  assert.equal(app.getPath('sessionData'), directory);
  assert.equal(build.productName, 'Mimati');
  assert.equal(build.win.executableName, 'Curio');
  assert.equal(build.appId, 'io.github.artexmg.curio');
  assert.ok(build.protocols.some(protocol => protocol.schemes.includes('curio')));
});

test('a second instance respects an existing lock and never redirects an isolated profile', () => {
  for (const sessionData of [undefined, 'separate-session']) {
    const app = fakeApp({userData:'temporary-profile', sessionData}, false);
    assert.equal(claimProfile(app), false);
    assert.equal(app.lock.userData, 'temporary-profile');
    assert.equal(app.getPath('userData'), 'temporary-profile');
    assert.equal(app.getPath('sessionData'), sessionData || 'temporary-profile');
  }
});

test('pre-resolved product paths use the same library unless explicitly requested', () => {
  const product = path.join('appData', 'Mimati');
  for (const explicit of [true, false]) {
    const app = fakeApp({userData: product, sessionData: product});
    app.commandLine.hasSwitch = name => explicit && name === 'user-data-dir';
    claimProfile(app);
    const expected = explicit ? product : path.join('appData', 'Curio');
    assert.equal(app.getPath('userData'), expected);
    assert.equal(app.getPath('sessionData'), expected);
  }
});
