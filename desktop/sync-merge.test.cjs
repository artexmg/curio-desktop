'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { recordChanges, mergeSnapshots, validateSnapshot, materialize } = require('./sync-merge.cjs');
const { normalizeLibrary, createDemo } = globalThis.CurioModel;
const [A, B, C] = Array.from({ length: 3 }, () => randomUUID());
const fixture = () => normalizeLibrary({
  version: 1,
  collections: [{ id: 'c', name: 'Tech', color: '#a0a0a0' }],
  items: [{ id: 'x', url: 'https://example.com/intro', title: 'Intro', notes: 'Original', collectionId: 'c',
    images: [{ id: 'clip-1', name: 'clip.png', data: 'data:image/png;base64,dGVzdA==' }],
    createdAt: 10, updatedAt: 20 }]
});
const save = (previous, device, edit) => {
  const library = materialize(previous);
  edit(library);
  return recordChanges(previous, library, device);
};
const edit = (snapshot, device, notes) => save(snapshot, device, lib => { lib.items[0].notes = notes; });
const remove = (snapshot, device) => save(snapshot, device, lib => { lib.items.length = 0; });

test('only changed records advance, and clocks survive serialization', () => {
  const original = fixture();
  const initial = recordChanges(null, original, A);
  assert.deepEqual(materialize(initial), original);
  assert.deepEqual(recordChanges(initial, original, B), initial);
  const edited = edit(initial, B, 'A new note');
  assert.deepEqual(edited.collections, initial.collections);
  assert.deepEqual(edited.items.find(r => r.id === 'x').clock, { [A]: 1, [B]: 1 });
  assert.deepEqual(validateSnapshot(JSON.parse(JSON.stringify(edited))), edited);
  assert.deepEqual(materialize(initial), original);
  assert.deepEqual(mergeSnapshots([initial, edited, initial]), edited);
});

test('deletion survives stale snapshots but a concurrent edit survives deletion', () => {
  const initial = recordChanges(null, fixture(), A);
  const deleted = remove(initial, A);
  assert.deepEqual(mergeSnapshots([initial, deleted]), deleted);
  const edited = edit(initial, B, 'Offline edit');
  const merged = mergeSnapshots([initial, deleted, edited]);
  assert.equal(materialize(merged).items[0].notes, 'Offline edit');
  const final = remove(merged, B);
  assert.deepEqual(materialize(mergeSnapshots([initial, edited, final, merged, deleted])).items, []);
});

test('three offline edits converge across merge orders, independently editable and deletable', () => {
  const initial = recordChanges(null, fixture(), A);
  const a = edit(initial, A, 'One'), b = edit(initial, B, 'Two'), c = edit(initial, C, 'Three');
  const complete = mergeSnapshots([a, b, c]);
  const partial = mergeSnapshots([mergeSnapshots([b, c]), mergeSnapshots([c, a]), initial]);
  assert.deepEqual(partial, complete);
  assert.deepEqual(mergeSnapshots([complete, b, c, a, complete]), complete);
  const view = materialize(complete);
  assert.deepEqual(view.items.map(i => i.notes).sort(), ['One', 'Three', 'Two']);
  assert.equal(view.items.filter(i => i.title.startsWith('[Conflict copy] ')).length, 2);
  assert.deepEqual(recordChanges(complete, view, A), complete);
  view.items[1].notes = 'Keep this';
  view.items.splice(2, 1);
  view.items[0].notes = 'And this';
  const changed = recordChanges(complete, view, C);
  const results = mergeSnapshots([partial, c, b, changed, a]);
  assert.deepEqual(results, changed);
  assert.deepEqual(materialize(results).items.map(i => i.notes).sort(), ['And this', 'Keep this']);
  const resolved = save(results, A, lib => lib.items.shift());
  const remaining = materialize(mergeSnapshots([complete, changed, resolved]));
  assert.equal(remaining.items.length, 1);
  assert.equal(remaining.items[0].title, 'Intro');
  assert.equal(remaining.items[0].id, 'x');
});

test('matching imports coalesce, rename together and delete without stale resurrection', () => {
  const one = fixture(), two = fixture();
  two.collections[0].id = 'z';
  two.collections[0].name = 'TECH';
  Object.assign(two.items[0], { id: 'y', collectionId: 'z', createdAt: 50, updatedAt: 60 });
  two.items[0].images[0].id = 'clip-2';
  const a = recordChanges(null, one, A), b = recordChanges(null, two, B);
  const merged = mergeSnapshots([a, b]);
  assert.deepEqual(materialize(merged), one);
  const changed = save(merged, A, lib => { lib.collections[0].name = 'Coding'; lib.items[0].notes = 'Merged'; });
  const combined = materialize(mergeSnapshots([a, b, changed]));
  assert.equal(combined.collections.length, 1);
  assert.equal(combined.collections[0].name, 'Coding');
  assert.equal(combined.items[0].collectionId, combined.collections[0].id);
  assert.deepEqual(combined.items.map(i => i.notes), ['Merged']);
  const gone = remove(merged, C);
  assert.deepEqual(materialize(mergeSnapshots([a, b, gone])).items, []);
  const divergent = edit(b, B, 'Different notes in an imported copy');
  const copies = materialize(mergeSnapshots([divergent, a])).items;
  assert.deepEqual(copies.map(i => i.title), ['Intro', '[Conflict copy] Intro']);
});

test('deleting a collection preserves new offline cards as unsorted', () => {
  const initial = recordChanges(null, fixture(), A);
  const deleted = save(initial, A, lib => { lib.collections = []; lib.items[0].collectionId = ''; });
  const added = save(initial, B, lib => lib.items.push({ ...lib.items[0], id: 'new', url: 'https://example.org/' }));
  const merged = mergeSnapshots([deleted, added]);
  assert.deepEqual(materialize(merged).collections, []);
  assert.deepEqual(materialize(merged).items.map(v => v.collectionId), ['', '']);
  assert.deepEqual(recordChanges(merged, materialize(merged), A), merged);
});

test('a fresh install does not restore removed examples or undo edited examples', () => {
  const first = createDemo(), second = createDemo();
  for (const i of second.items) { i.createdAt += 5000; i.updatedAt += 5000; }
  const initial = recordChanges(null, first, A), fresh = recordChanges(null, second, B);
  assert.deepEqual(mergeSnapshots([initial, fresh]), initial);
  const cleared = { ...first, items: [], settings: { demoDismissed: true } };
  const merged = mergeSnapshots([fresh, recordChanges(null, cleared, A)]);
  assert.deepEqual(materialize(merged).items, []);
  assert.equal(materialize(merged).settings.demoDismissed, true);
  first.items[0].demo = false;
  first.items[0].notes = 'Personal version';
  const edited = recordChanges(null, first, A);
  const final = materialize(mergeSnapshots([merged, edited, fresh]));
  assert.deepEqual(final.items.map(i => i.notes), ['Personal version']);
  assert.deepEqual(validateSnapshot(fresh), fresh);
});

test('corrupt or unsafe data fails before becoming a sync input', () => {
  const initial = recordChanges(null, fixture(), A);
  const bad = mutate => {
    const snapshot = structuredClone(initial);
    const row = snapshot.items.find(r => r.id === 'x');
    mutate(row, row.heads[0].value, snapshot);
    assert.throws(() => validateSnapshot(snapshot));
  };
  bad((r, item) => { item.url = 'file:///some/path'; });
  bad((r, item) => { item.images[0].data = 'data:image/svg+xml;base64,abcd'; });
  bad((r, item) => { item.extra = 'secret'; });
  bad(r => { r.clock[A] = 0; });
  bad(r => { r.clock.bad = 1; });
  bad(r => { r.heads[0].seq += 1; });
  bad(r => { r.heads.push(r.heads[0]); });
  bad((r, item, snap) => { snap.items.push(r); });
  bad((r, item, snap) => { snap.collections.find(v => v.id === 'c').heads[0].value.color = 'red;hidden'; });
  assert.throws(() => recordChanges(null, fixture(), '__proto__'));
  assert.throws(() => mergeSnapshots([edit(initial, C, 'A'), edit(initial, C, 'B')]));
});

test('initial sync preserves user order and legacy v1 dates without wall-clock defaults', () => {
  const original = createDemo();
  original.collections.unshift({ id: 'zzz', name: 'First', color: '#aabbcc' });
  original.items.push(...fixture().items.map(v => ({ ...v, collectionId: 'zzz' })));
  const saved = recordChanges(null, original, A);
  assert.deepEqual(materialize(saved), original);
  assert.equal(JSON.stringify(validateSnapshot(saved)), JSON.stringify(saved));
  const legacy = fixture();
  legacy.items[0].createdAt = '2026-12-01T00:00:00.000Z';
  delete legacy.items[0].updatedAt;
  delete legacy.items[0].images[0].id;
  const first = recordChanges(null, legacy, A);
  assert.deepEqual(recordChanges(first, legacy, A), first);
  assert.deepEqual(validateSnapshot(first), first);
  assert.equal(materialize(first).items[0].createdAt, Date.parse(legacy.items[0].createdAt));
});

const customId = 'custom-' + randomUUID();
const customTypes = () => [{ id: customId, label: 'Podcast' }, { id: 'other', label: 'Link' }];
const withPodcast = (previous, device) => save(previous, device, lib => {
  lib.settings.types = customTypes();
  lib.items[0].type = customId;
});

test('legacy snapshots keep their exact shape and later card saves do not undo a new catalog', () => {
  const old = recordChanges(null, fixture(), A);
  assert.deepEqual(Object.keys(old), ['version', 'demoDismissed', 'collections', 'items']);
  assert.deepEqual(validateSnapshot(old), old);
  const configured = withPodcast(old, A);
  const renamed = save(configured, B, lib => { lib.settings.types[0].label = 'Interview'; });
  assert.deepEqual(renamed.items, configured.items);
  assert.equal(renamed.types.seq, 2);
  const offline = save(old, C, lib => {
    lib.items.push({ ...lib.items[0], id: 'latest', url: 'https://example.com/latest', type: 'video' });
  });
  assert.equal(offline.types, undefined);
  const merged = mergeSnapshots([old, renamed, offline, configured]);
  assert.deepEqual(validateSnapshot(JSON.parse(JSON.stringify(merged))), merged);
  const data = materialize(merged);
  assert.equal(data.settings.types[0].label, 'Interview');
  assert.equal(data.items.find(card => card.id === 'x').type, customId);
  assert.equal(data.items.find(card => card.id === 'latest').type, 'other');
  assert.deepEqual(recordChanges(merged, data, C), merged);
  assert.deepEqual(edit(merged, C, 'Unrelated notes').types, renamed.types);
  delete data.settings.types;
  assert.deepEqual(recordChanges(merged, data, C), merged);
});

test('concurrent type edits converge and resetting the list supersedes older catalogs', () => {
  const initial = withPodcast(recordChanges(null, fixture(), A), A);
  const rename = (device, label) => save(initial, device, lib => { lib.settings.types[0].label = label; });
  const a = rename(A, 'Talk'), b = rename(B, 'Audio');
  const merged = mergeSnapshots([a, initial, b]);
  assert.deepEqual(merged, mergeSnapshots([b, a, b]));
  assert.equal(materialize(merged).settings.types[0].label, A > B ? 'Talk' : 'Audio');
  assert.throws(() => mergeSnapshots([a, rename(A, 'Conflicting edit')]));
  const reset = save(merged, C, lib => { lib.settings.types = globalThis.CurioModel.typeList(createDemo()); });
  const offline = save(b, B, lib => {
    lib.items.push({ ...lib.items[0], id: 'episode', url: 'https://example.com/episode' });
  });
  const result = mergeSnapshots([merged, offline, reset]);
  const data = materialize(validateSnapshot(result));
  assert.deepEqual(data.settings.types, globalThis.CurioModel.typeList(createDemo()));
  assert.deepEqual(data.items.map(i => i.type), ['other', 'other']);
  assert.deepEqual(recordChanges(result, data, A), result);
});

test('malformed type metadata and unsafe card type IDs cannot enter sync', () => {
  const original = withPodcast(recordChanges(null, fixture(), A), A);
  const bad = mutate => {
    const snapshot = structuredClone(original);
    mutate(snapshot.types, snapshot);
    assert.throws(() => validateSnapshot(snapshot));
  };
  bad(t => { t.seq = 0; });
  bad(t => { t.device = 'starter'; });
  bad(t => { t.extra = true; });
  bad(t => { t.value = null; });
  bad(t => { t.value[0].label = 'Link'; });
  bad(t => { t.value[0].id = 'custom-"><script>'; });
  bad(t => { t.value[0].extra = 'secret'; });
  bad(t => { t.value.pop(); });
  bad(t => { for (let i = 0; i < 7; i++) t.value.push({ id: 'custom-' + randomUUID(), label: 'Type ' + i }); });
  bad((t, s) => { s.items.find(row => row.id === 'x').heads[0].value.type = 'custom-" onclick="'; });
});
