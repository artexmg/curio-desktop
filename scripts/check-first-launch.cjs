'use strict';

// Run on a fresh CI profile after opening the installed app. A valid demo
// library exercises the renderer, preload bridge and native store together.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { validateLibrary } = require('../desktop/library.cjs');
const data = validateLibrary(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
assert.ok(data.collections.length, 'Missing starter collections');
assert.ok(data.items.some(item => item.demo), 'Missing starter items');
console.log('Installed Mimati created a valid starter library.');
