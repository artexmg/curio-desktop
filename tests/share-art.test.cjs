'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {bundle} = require('../scripts/build-share-art.cjs');
require('../dist/model.js');
require('../dist/share-art.js');
const {key, definitions, draw} = globalThis.CurioShareArt;
const names = ['code', 'design', 'film', 'music', 'recipe', 'research'];

test('shared illustrations match the app assets and keep the artwork from each demo card', () => {
  const script = fs.readFileSync(require.resolve('../dist/share-art.js'), 'utf8').replaceAll('\r\n', '\n');
  assert.equal(script, bundle(), 'Run node scripts/build-share-art.cjs to refresh share covers');
  for (const item of globalThis.CurioModel.createDemo().items) {
    assert.equal('assets/' + key(item) + '.svg', item.cover);
    assert.ok(draw(key(item)));
  }
});

test('local references resolve in one self-contained sprite, including gradients and clipping', () => {
  const sprite = definitions([...names, ...names]);
  assert.equal(sprite, definitions(new Set(names)));
  const page = sprite + names.map(draw).join('');
  const ids = Array.from(page.matchAll(/\bid="([^"]+)"/g), m => m[1]);
  assert.equal(ids.length, new Set(ids).size);
  assert.ok(ids.includes('curio-share-art-film-frame'));
  assert.ok(ids.includes('curio-share-art-design-arch'));
  for (const [,id] of page.matchAll(/(?:href="#|url\(#)([\w-]+)/g)) {
    assert.ok(ids.includes(id), id + ' is unresolved');
  }
  assert.equal((page.match(/<use href=/g) || []).length, names.length);
  assert.doesNotMatch(page, /href="(?!#)|url\((?!#)|<script|<img|<image|<style|\bon\w+=|assets\//i);
  assert.doesNotMatch(definitions(['film', 'film']), /curio-share-art-design/);
  assert.equal(definitions([]), '');
});

test('untrusted strings never become markup or external image requests', () => {
  for (const invalid of ['__proto__','toString','constructor','film"><script>x</script>', 'https://example.org/film.svg', ['film']]) {
    assert.equal(draw(invalid), '');
    assert.equal(definitions([invalid]), '');
    const cover = typeof invalid === 'string' ? 'assets/' + invalid + '.svg' : invalid;
    assert.equal(key({cover, type:'recipe'}), 'recipe');
  }
});

test('other links get type-aware art that is independent of private notes, clippings and tags', () => {
  for (const [type, name] of Object.entries({repository:'code', video:'film', recipe:'recipe', report:'research', image:'design'})) {
    assert.equal(key({type}), name);
  }
  assert.equal(key({url:'https://github.com/example/demo'}), 'code');
  assert.equal(key({type:'article', title:'A guitar lesson'}), 'music');
  const link = {type:'article', url:'https://example.org/home'};
  assert.equal(key({...link, cover:'https://private.invalid/recipe', notes:'Music', tags:['film'], why:'Code'}), key(link));
  assert.equal(new Set(Array.from({length:10}, (_, n) => key({...link,url:link.url+n}))).size, 2);
});
