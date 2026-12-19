'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pkg = require('../package.json');
const lock = require('../package-lock.json');
const root = path.join(__dirname, '..');
const notices = ['LICENSE-MIT', 'LICENSE-APACHE', 'NOTICE'];

test('the app and lockfile agree on the choice of software license', () => {
  assert.equal(pkg.license, '(MIT OR Apache-2.0)');
  assert.equal(lock.packages[''].license, pkg.license);
  const files = pkg.build.extraResources.find(entry => entry.to === 'licenses/mimati');
  assert.equal(files.from, '.');
  assert.deepEqual(files.filter, notices);
});

test('both unpacked browser clippers include the full, current license files', () => {
  for (const file of notices) {
    const original = fs.readFileSync(path.join(root, file), 'utf8');
    assert.ok(original.trim());
    for (const folder of ['extension', 'extension-preview']) {
      assert.equal(fs.readFileSync(path.join(root, folder, file), 'utf8'), original, folder + '/' + file);
    }
  }
});
