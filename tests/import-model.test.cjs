'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { validateLibrary } = require('../desktop/library.cjs');
const { recordChanges, mergeSnapshots, validateSnapshot, materialize } = require('../desktop/sync-merge.cjs');
const M = globalThis.CurioModel;

const empty = () => M.normalizeLibrary({ version: 1, collections: [], items: [] });
const local = () => M.normalizeLibrary({
  version: 1, collections: [{ id: 'mine', name: 'Música' }],
  items: [{ id: 'song', url: 'https://example.org/uno', collectionId: 'mine',
    notes: 'My own private notes', title: 'My version', favorite: true }]
});
const url = 'https://example.org/uno';
const image = 'data:image/png;base64,aGVsbG8=';
const fingerprint = 'f'.repeat(64);
const page = () => ({
  title: 'Música', author: 'Aria', message: 'Una canción\npara el domingo.',
  items: [
    { url, title: 'Z', notes: 'Opening chord', tags: ['Bolero'], cover: image, images: [{ data: image }] },
    { url: 'https://example.org/dos', title: 'B', notes: 'Second song', tags: [], cover: '', images: [] },
    { url, title: 'A', notes: 'Reprise', tags: [], cover: 'assets/music.svg', images: [] }
  ]
});
const received = (library, id = library.collections.find(c => c.shared).id) =>
  M.filterItems(library.items, { view: 'collection', collection: id });

test('adding a page preserves personal notes, order, clippings and credit across a library reload', () => {
  const current = local(), original = structuredClone(current), incoming = page();
  Object.assign(incoming.items[0], { id: 'song', createdAt: 1, favorite: true, archived: true, description: 'Hidden' });
  const { library, collection, duplicate } = M.addSharedCollection(current, incoming, fingerprint);
  assert.equal(duplicate, false);
  assert.equal(collection.name, 'Música (2)');
  assert.deepEqual(collection.shared, { fingerprint, author: incoming.author, message: incoming.message });
  assert.deepEqual(current, original);
  assert.deepEqual(library.items[0], original.items[0]);
  const restored = M.normalizeLibrary(validateLibrary(library));
  assert.deepEqual(restored, library);
  const cards = received(restored);
  assert.deepEqual(cards.map(c => c.title), ['Z', 'B', 'A']);
  assert.deepEqual(cards.map(c => c.notes), ['Opening chord', 'Second song', 'Reprise']);
  assert.deepEqual(cards[0].tags, ['Bolero']);
  assert.equal(cards[0].cover, image);
  assert.equal(cards[0].images[0].data, image);
  assert.ok(cards[0].images[0].id);
  assert.ok(cards.every(c => c.id !== 'song' && c.createdAt > 1 && !c.favorite && !c.archived && !c.description));
  assert.equal(cards[2].cover, 'assets/music.svg');
});

test('reopening a page after a rename and edits returns the existing collection without rewriting it', () => {
  const { library, collection } = M.addSharedCollection(local(), page(), fingerprint);
  collection.name = 'My playlist';
  received(library)[0].notes = 'Personal edit';
  const reopened = M.addSharedCollection(library, page(), fingerprint);
  assert.equal(reopened.duplicate, true);
  assert.equal(reopened.collection.id, collection.id);
  assert.equal(reopened.library, library);
  assert.equal(received(reopened.library)[0].notes, 'Personal edit');
  const next = M.addSharedCollection(library, page(), 'b'.repeat(64));
  assert.equal(next.duplicate, false);
  assert.notEqual(next.collection.id, collection.id);
  assert.equal(next.library.collections.length, 3);
});

test('backup restore preserves independent copies regardless of item order and deduplicates a repeat restore', () => {
  const { library } = M.addSharedCollection(local(), page(), fingerprint);
  library.items.reverse();
  const result = M.mergeLibraries(empty(), JSON.parse(JSON.stringify(library)));
  assert.equal(result.added, 4);
  assert.deepEqual(received(result.library).map(c => c.title), ['Z', 'B', 'A']);
  assert.equal(result.library.items.at(-1).notes, 'My own private notes');
  const again = M.mergeLibraries(result.library, library);
  assert.equal(again.added, 0);
  assert.equal(again.skipped, 4);
  assert.deepEqual(again.library, result.library);
  assert.equal(M.addSharedCollection(again.library, page(), fingerprint).duplicate, true);
});

test('shared attribution and library limits are checked before a write', () => {
  const { library, collection } = M.addSharedCollection(local(), page(), fingerprint);
  const details = collection.shared;
  for (const invalid of [null, {}, { ...details, fingerprint: 'not a fingerprint' },
    { ...details, author: 12 }, { ...details, author: 'A'.repeat(81) },
    { ...details, message: 'x'.repeat(281) }, { ...details, extra: 'secret' }]) {
    collection.shared = invalid;
    assert.throws(() => validateLibrary(library));
    assert.throws(() => M.normalizeLibrary(library));
  }
  const full = local();
  full.collections = Array.from({ length: 500 }, (_, i) => ({ id: String(i), name: 'Collection ' + i }));
  assert.throws(() => M.addSharedCollection(full, page(), fingerprint), /500 collections/);
  assert.equal(full.collections.length, 500);
});

test('sync coalesces independent imports without losing repeated cards or labelling personal notes as conflicts', () => {
  const shared = page();
  shared.items.push(shared.items[0]);
  const baseline = recordChanges(null, local(), randomUUID());
  const copy = () => M.addSharedCollection(materialize(baseline), shared, fingerprint).library;
  const one = copy(), two = copy();
  two.collections.at(-1).name = 'An offline rename';
  for (const item of received(two)) { item.createdAt += 5000; item.updatedAt += 5000; }
  const a = recordChanges(baseline, one, randomUUID()), b = recordChanges(baseline, two, randomUUID());
  const merged = validateSnapshot(mergeSnapshots([a, b]));
  assert.deepEqual(mergeSnapshots([b, a]), merged);
  const synced = materialize(merged);
  assert.equal(synced.collections.length, 2);
  assert.deepEqual(received(synced).map(i => i.title), ['Z', 'B', 'A', 'Z']);
  assert.deepEqual(synced.items[0], one.items[0]);
  assert.equal(synced.collections.at(-1).shared.message, shared.message);
  assert.deepEqual(recordChanges(merged, synced, randomUUID()), merged);
  assert.equal(M.addSharedCollection(synced, shared, fingerprint).duplicate, true);
});

test('concurrent pages with identical names stay distinct from each other and from ordinary collections', () => {
  const a = M.addSharedCollection(empty(), page(), fingerprint);
  const b = M.addSharedCollection(empty(), page(), 'a'.repeat(64));
  const snapshots = [a.library, b.library, local()].map(lib => recordChanges(null, lib, randomUUID()));
  const merged = validateSnapshot(mergeSnapshots(snapshots));
  const synced = materialize(merged);
  assert.deepEqual(synced.collections.map(c => c.name).sort(), ['Música', 'Música (2)', 'Música (3)']);
  assert.equal(synced.collections.find(c => c.id === 'mine').name, 'Música');
  assert.deepEqual(synced.items.map(c => c.title).sort(), ['A', 'A', 'B', 'B', 'My version', 'Z', 'Z']);
  assert.deepEqual(recordChanges(merged, synced, randomUUID()), merged);
});
