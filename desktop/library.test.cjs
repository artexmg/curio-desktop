'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createLibraryStore, validateLibrary, httpUrl, parseCapture } = require('./library.cjs');
const { publicAddress, parseMetadata, withSignal } = require('./metadata.cjs');
const fixture = () => ({ version: 1, collections: [{ id: 'music', name: 'Guitar', color: '#4c6b54' }], items: [{ id: 'item-1', title: 'A lesson', url: 'https://example.com/lesson', collectionId: 'music', tags: ['practice'], why: 'Learn this phrase', notes: 'Start at 6:40', cover: '', images: [{ id: 'clip-1', name: 'hand.png', data: 'data:image/png;base64,aGVsbG8=' }], favorite: true, archived: false, createdAt: '2026-11-16T00:00:00.000Z', updatedAt: '2026-11-16T00:00:00.000Z' }], settings: {} });

test('round trip keeps personal context, categories, tags and clipped images', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'curio-test-'));
  try {
    const file = path.join(dir, 'library.json');
    const store = createLibraryStore(file);
    assert.equal(await store.load(), null);
    const original = fixture();
    assert.equal((await store.save(original)).ok, true);
    assert.deepEqual(await store.load(), original);
    const reopened = createLibraryStore(file);
    assert.deepEqual(await reopened.load(), original);
    // Windows uses ACLs and does not expose POSIX owner/group mode bits.
    if (process.platform !== 'win32') assert.equal((await fs.stat(file)).mode & 0o777, 0o600);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
test('frontend starter library round trip preserves numeric timestamps, demo flags and settings', async () => {
  require('../dist/model.js');
  const original = globalThis.CurioModel.createDemo();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'curio-demo-test-'));
  try {
    const store = createLibraryStore(path.join(dir, 'library.json'));
    await store.save(original);
    const loaded = await store.load();
    assert.deepEqual(loaded, original);
    assert.ok(loaded.items.every(item => item.demo === true && Number.isFinite(item.createdAt)));
    assert.equal(loaded.settings.demoDismissed, false);
    loaded.settings.demoDismissed = true;
    loaded.items = loaded.items.filter(item => !item.demo);
    await store.save(loaded);
    assert.deepEqual((await store.load()).items, []);
    assert.equal((await store.load()).settings.demoDismissed, true);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
test('rapid saves serialize and invalid import cannot overwrite a good library', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'curio-test-'));
  try {
    const store = createLibraryStore(path.join(dir, 'library.json'));
    const first = fixture();
    const second = fixture(); second.items[0].notes = 'The last edit';
    await Promise.all([store.save(first), store.save(second)]);
    assert.equal((await store.load()).items[0].notes, 'The last edit');
    assert.throws(() => store.save({ version: 1, items: 'not an array' }));
    assert.equal((await store.load()).items[0].notes, 'The last edit');
    assert.deepEqual((await fs.readdir(dir)), ['library.json']);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
test('rejects executable links, malformed attachments and duplicate identities', () => {
  for (const value of ['javascript:alert(1)', 'file:///etc/passwd', 'https://user:pass@example.com/']) assert.throws(() => httpUrl(value));
  const invalid = fixture(); invalid.items[0].images[0].data = 'data:image/svg+xml,<svg onload="alert(1)"/>';
  assert.throws(() => validateLibrary(invalid));
  const duplicates = fixture(); duplicates.items.push({ ...duplicates.items[0] });
  assert.throws(() => validateLibrary(duplicates));
});
test('deep links are decoded as data and unsupported schemes are rejected', () => {
  const deepLink = new URL('curio://save');
  deepLink.searchParams.set('url', 'https://example.com/?q=one&x=two');
  deepLink.searchParams.set('title', 'Café & música');
  deepLink.searchParams.set('notes', 'A "quoted" note');
  assert.deepEqual(parseCapture(deepLink.href), { url: 'https://example.com/?q=one&x=two', title: 'Café & música', why: '', notes: 'A "quoted" note' });
  assert.equal(parseCapture('curio://save?url=javascript%3Aalert(1)'), null);
  assert.equal(parseCapture('curio://delete?url=https%3A%2F%2Fexample.com'), null);
});
test('metadata fetch rejects private, local, mapped and reserved destinations', () => {
  for (const address of ['0.0.0.0', '127.0.0.1', '10.0.0.4', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '192.0.2.1', '198.18.0.1', '203.0.113.1', '224.0.0.1', '::1', '::ffff:127.0.0.1', 'fd00::1', 'fe80::1', '2001:db8::1', '2001:0db8::1', '2001:20::1', '2002:7f00:1::', '3fff::1']) assert.equal(publicAddress(address), false, address);
  for (const address of ['1.1.1.1', '8.8.8.8', '93.184.216.34', '2606:4700:4700::1111', '2001:4860:4860::8888']) assert.equal(publicAddress(address), true, address);
});
test('a total deadline cancels a lookup even when the underlying promise never settles', async () => {
  const controller = new AbortController();
  const pending = withSignal(new Promise(() => {}), controller.signal);
  controller.abort(new Error('deadline reached'));
  await assert.rejects(pending, /deadline reached/);
});
test('extracts metadata without executing page scripts, resolves relative image and decodes entities', () => {
  const result = parseMetadata('<title>Fallback</title><meta content="A recipe &amp; notes" property="og:title"><meta name="description" content="Easy &#x1f35d; pasta"><meta property="og:image" content="/cover.jpg"><script>throw new Error("must not run")</script>', 'https://example.com/page');
  assert.equal(result.title, 'A recipe & notes');
  assert.equal(result.description, 'Easy 🍝 pasta');
  assert.equal(result.cover, 'https://example.com/cover.jpg');
  assert.equal(parseMetadata('<title>Plain &quot;title&quot;</title>', 'https://example.com/').title, 'Plain "title"');
  assert.equal(parseMetadata('<meta property="og:image" content="javascript:alert(1)">', 'https://example.com/').cover, '');
});
