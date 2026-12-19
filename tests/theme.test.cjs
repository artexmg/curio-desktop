'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function open(storage) {
  const icon = {}, meta = {}, images = [{}, {}], root = {dataset: {}};
  const document = {
    documentElement: root,
    querySelector: selector => selector === 'link[rel="icon"]' ? icon : meta,
    querySelectorAll: selector => selector === 'img[data-theme-icon]' ? images : []
  };
  const source = fs.readFileSync(path.join(__dirname, '..', 'dist/theme.js'), 'utf8');
  const theme = vm.runInNewContext(source + '\nMimatiTheme;', {document, localStorage: storage});
  return {theme, root, icon, meta, images};
}

test('the selected theme survives reopening without changing existing device preferences', () => {
  const saved = new Map([['curio.library.layout','compact'], ['curio.share.author','Studio Finch']]);
  const storage = {getItem: key=>saved.get(key), setItem: (key,value)=>saved.set(key,value)};
  const {theme, root, icon, images, meta} = open(storage);
  assert.equal(root.dataset.theme, 'colibri');
  const teal = meta.content;
  assert.equal(icon.href, 'assets/icon.svg');
  assert.equal(theme.select('amate'), true);
  assert.notEqual(meta.content, teal);
  assert.equal(icon.href, 'assets/icon-amate.svg');
  assert.ok(images.every(img => img.src === icon.href));
  const next = open(storage);
  assert.equal(next.root.dataset.theme, 'amate');
  assert.match(next.theme.picker(), /value="amate" checked/);
  assert.equal(next.theme.select('unknown'), false);
  assert.equal(next.root.dataset.theme, 'amate');
  assert.equal(next.theme.select('colibri'), true);
  assert.equal(open(storage).root.dataset.theme, 'colibri');
  assert.deepEqual([...saved], [['curio.library.layout','compact'], ['curio.share.author','Studio Finch'], ['mimati.theme','colibri']]);
});

test('unavailable storage or invalid saved values fall back to Colibrí and allow a session change', () => {
  const fail = () => { throw Error('Storage disabled'); };
  for (const getItem of [fail, () => 'constructor', () => '<script>', () => null]) {
    const {theme, root} = open({getItem, setItem: fail});
    assert.equal(root.dataset.theme, 'colibri');
    assert.equal(theme.select('amate'), false);
    assert.equal(root.dataset.theme, 'amate');
    assert.equal(theme.icon, 'assets/icon-amate.svg');
  }
});
