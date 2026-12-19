'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../dist/model.js');
require('../dist/drop.js');
const { canAccept, parseText, read } = globalThis.CurioDrop;
const url = 'https://example.org/watch?v=abc%2B1&next=x#t=45';
function transfer(data, files = []) {
  return { types: Object.keys(data).concat(files.length ? ['Files'] : []), files, getData: type => data[type] || '' };
}

test('drag feedback relies on type information while data is protected', () => {
  for (const type of ['text/uri-list', 'text/x-moz-url', 'text/plain', 'text/html', 'Files']) {
    assert.ok(canAccept({types: [type], getData() { throw Error('not yet readable'); }}));
  }
  assert.equal(canAccept(null), false);
  assert.equal(canAccept({types: ['Files'], items: [{type: 'image/png'}]}), false);
  assert.equal(canAccept(transfer({'application/json': '{}'})), false);
});

test('a browser link preserves query and fragment and takes priority over unrelated text', async () => {
  const dt = transfer({'text/uri-list': '# comment\r\n' + url + '\r\n', 'text/plain': 'https://second.example/'});
  const result = read(dt);
  dt.getData = () => ''; // The browser revokes access after dispatch.
  assert.deepEqual(await result, {url, title: ''});
  assert.deepEqual(await read(transfer({'text/plain': '  ' + url + '\n'})), {url, title: ''});
  assert.deepEqual(await read(transfer({'text/plain': 'example.org/news#one'})), {url: 'https://example.org/news#one', title: ''});
});

test('plain text input needs one complete link with a valid host and bounded encoded length', () => {
  assert.equal(parseText('  www.example.org:8080/read?page=2#book  '), 'https://www.example.org:8080/read?page=2#book');
  assert.equal(parseText('http://localhost:5000'), 'http://localhost:5000/');
  for (const raw of [null, 'https://..', 'https://exa\tmple.org', 'https://example.org/a\u202eb',
    'ftp://example.org', 'https://example.org/' + 'é'.repeat(3000)]) {
    assert.equal(parseText(raw), '');
  }
});

test('Firefox URL and title pairs retain a matching plain text title', async () => {
  const moz = url + '\r\n  La   Bohème 🎻  \r\n';
  assert.deepEqual(await read(transfer({'text/x-moz-url': moz})), {url, title: 'La Bohème 🎻'});
  assert.deepEqual(await read(transfer({'text/uri-list': url, 'text/x-moz-url': moz})), {url, title: 'La Bohème 🎻'});
  const result = await read(transfer({'text/uri-list': 'https://other.example/', 'text/x-moz-url': moz}));
  assert.equal(result.title, '');
});

test('a single shared page is accepted as a file and never falls through to the link editor', async () => {
  for (const name of ['Boleros.html', 'Film.HTM', 'My saves.HTML']) {
    const file = new File(['<!doctype html>'], name);
    const dt = transfer({'text/uri-list':url}, [file]);
    assert.ok(canAccept(dt));
    assert.ok(CurioDrop.isPage(file));
    assert.equal(await read(dt), null);
    assert.equal(canAccept(transfer({}, [file, file])), false);
  }
  assert.equal(CurioDrop.isPage(new File([], 'Boleros.html.txt')), false);
});

test('Windows internet shortcuts use the URL from the correct section and ignore unrelated paths', async () => {
  const source = '\ufeff[Other]\r\nURL=https://wrong.example/\r\n[InternetShortcut]\r\nURL=' + url + '\r\nIconFile=ignored';
  for (const encoding of ['utf8', 'utf16le']) {
    const dt = transfer({'text/uri-list':'file:///C:/Music.URL'}, [new File([Buffer.from(source, encoding)], 'Music.URL')]);
    assert.ok(canAccept(dt));
    assert.deepEqual(await read(dt), {url, title: 'Music'});
  }
});

test('invalid, ambiguous and unsafe drops do not create drafts', async () => {
  for (const raw of ['not a URL', 'see ' + url, 'file:///etc/hosts', 'javascript:alert(1)', 'data:text/html,raw',
    'https://user:pw@example.org/', 'https://example.org/' + 'a'.repeat(16000), 'https://badhost', url + '\n' + url]) {
    for (const type of ['text/uri-list', 'text/plain']) assert.equal(await read(transfer({[type]: raw})), null);
  }
  const link = new File(['[InternetShortcut]\nURL=' + url], 'music.url');
  for (const files of [[link, link], [new File([link], 'music.lnk')], [new File(['[Other]\nURL=' + url], 'bad.url')],
    [new File(['[InternetShortcut]\nURL=file:///C:/bad.exe'], 'bad.url')], [new File([link, 'a'.repeat(65536)], 'big.url')]]) {
    assert.equal(await read(transfer({}, files)), null);
  }
});
