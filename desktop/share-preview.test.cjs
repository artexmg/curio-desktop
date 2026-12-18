'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {getSharePreview} = require('./metadata.cjs');

test('embedding a saved cover requests just the image, never the linked page', async () => {
  const calls = [];
  const response = async (url, kind, signal) => {
    calls.push([url, kind, signal instanceof AbortSignal]);
    return {mime:'image/png', data:Buffer.from('test')};
  };
  const saved = 'https://i.ytimg.com/vi/example1234/hqdefault.jpg';
  assert.equal(await getSharePreview('https://example.org/', saved, response), 'data:image/png;base64,dGVzdA==');
  assert.deepEqual(calls, [[saved, 'image', true]]);
  const img = 'https://example.org/page.webp?x=2';
  await getSharePreview(img, '', response);
  assert.deepEqual(calls[1], [img, 'image', true]);
});

test('finding a missing preview only returns the image and resolves relative metadata against the response', async () => {
  const calls = [];
  const result = await getSharePreview('https://example.org/', '', async (url, kind) => {
    calls.push([url,kind]);
    if (kind === 'html') return {url:'https://example.org/path/a', data:Buffer.from('<title>Unwanted text</title><meta property="og:image" content="cover.webp">')};
    return {mime:'image/webp',data:Buffer.from('test')};
  });
  assert.equal(result, 'data:image/webp;base64,dGVzdA==');
  assert.deepEqual(calls,[['https://example.org/','html'],['https://example.org/path/cover.webp','image']]);
  assert.equal(await getSharePreview('https://example.org/', '', async url => ({url,data:Buffer.from('<html></html>')})), '');
});

test('share preview requests reject unsafe page and image addresses before connecting', async () => {
  for (const raw of ['file:///test','javascript:alert(1)','https://secret@example.org/','http://127.0.0.1/','http://[::1]/','https://192.168.0.1/a.jpg']) {
    await assert.rejects(getSharePreview(raw, ''));
  }
  for (const cover of ['file:///test','data:image/svg+xml;base64,AA==','https://user@example.org/test.jpg','https://10.0.0.1/','https://[::1]/']) {
    await assert.rejects(getSharePreview('https://example.org/', cover));
  }
});
