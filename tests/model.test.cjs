'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const context = { URL, crypto: webcrypto, structuredClone, Date };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../dist/model.js'), 'utf8'), context);
const M = context.CurioModel;
const plain = value => JSON.parse(JSON.stringify(value));
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==';

function item(overrides = {}) {
  return {
    id: 'item-1', url: 'https://example.com/article', title: 'A useful article',
    description: 'Source description', why: 'Try this right hand technique', notes: 'Compare the exercise at 6:40 with my teacher.',
    type: 'article', collectionId: 'music', tags: ['Guitar', 'Practice'], cover: image,
    images: [{ id: 'clip-1', name: 'Right hand.png', data: image }],
    favorite: true, archived: false, demo: false, createdAt: 1730000000000, updatedAt: 1730000001000,
    ...overrides
  };
}

function library(overrides = {}) {
  return {
    version: 1,
    collections: [{ id: 'music', name: 'Guitar & music', color: '#b49759' }],
    items: [item()], settings: { demoDismissed: true }, ...overrides
  };
}

test('one note presents legacy fields in order without modifying the stored record', () => {
  const original = Object.freeze(item({why: 'Revisit mañana 🌇', notes: 'Line one\nLine two'}));
  assert.equal(M.noteText(original), 'Revisit mañana 🌇\n\nLine one\nLine two');
  assert.equal(M.noteText({why: 'Just a reason'}), 'Just a reason');
  assert.equal(M.noteText({why: '', notes: 'Any notes\n'}), 'Any notes\n');
  assert.equal(M.noteText({}), '');
  const restored = M.normalizeLibrary(library({items: [original]})).items[0];
  assert.deepEqual(plain(restored), original);
});

test('both legacy fields at their limits still fit after editing and restoring the single note', () => {
  const legacy = item({why: 'a'.repeat(10000), notes: 'b'.repeat(100000)});
  const combined = M.noteText(legacy);
  assert.equal(combined.length, M.NOTE_LIMIT);
  const changed = {...legacy, why: '', notes: combined.slice(0, -1) + '!'};
  const restored = M.normalizeLibrary(library({items: [changed]})).items[0];
  assert.equal(M.noteText(restored), changed.notes);
  assert.equal(M.filterItems([restored], {query: 'bbb!'}).length, 1);
});

test('manual order survives filters and other sorts, with missing edit dates falling back to creation', () => {
  const items = [
    item({id: 'first', createdAt: 10, updatedAt: 90}),
    item({id: 'skip', collectionId: '', createdAt: 45, updatedAt: 50}),
    item({id: 'second', createdAt: 20, updatedAt: 25}),
    item({id: 'third', createdAt: 40, updatedAt: undefined}),
    item({id: 'tie', createdAt: 5, updatedAt: 40})
  ];
  const ids = sort => M.filterItems(items, {sort, view: 'collection', collection: 'music'}).map(row => row.id);
  assert.deepEqual(ids('updated'), ['first', 'third', 'tie', 'second']);
  assert.deepEqual(ids('newest'), ['third', 'second', 'first', 'tie']);
  assert.deepEqual(ids('manual'), ['first', 'second', 'third', 'tie']);
  assert.deepEqual(items.map(row => row.id), ['first', 'skip', 'second', 'third', 'tie']);
  assert.equal(M.normalizeLibrary(library({items})).items[3].updatedAt, 40);
});

test('search combines why, personal notes, and tags across one save', () => {
  const items = [item(), item({ id: 'other', url: 'https://example.com/other', why: 'Film lighting', notes: 'Blue hour', tags: ['Film'] })];
  assert.deepEqual(plain(M.filterItems(items, { query: 'RIGHT 6:40 practice' }).map(i => i.id)), ['item-1']);
  assert.equal(M.filterItems(items, { query: 'RIGHT missing' }).length, 0);
  assert.equal(M.filterItems(items, { query: 'EXAMPLE.COM/article' }).length, 1);
});

test('favorites, archive, collection, type and tags compose without changing input order', () => {
  const items = [
    item({ id: 'old', createdAt: 10 }),
    item({ id: 'new', createdAt: 20, type: 'video' }),
    item({ id: 'archived', createdAt: 30, archived: true }),
    item({ id: 'different', collectionId: 'film', favorite: false, tags: ['Film'] })
  ];
  assert.deepEqual(plain(M.filterItems(items, { view: 'collection', collection: 'music', type: 'video', tag: 'Practice' }).map(i => i.id)), ['new']);
  assert.deepEqual(plain(M.filterItems(items, { view: 'archive' }).map(i => i.id)), ['archived']);
  assert.deepEqual(plain(M.filterItems(items, { view: 'favorites', sort: 'oldest' }).map(i => i.id)), ['old', 'new']);
  assert.deepEqual(items.map(i => i.id), ['old', 'new', 'archived', 'different']);
});

test('a full JSON backup round-trip keeps all personal context and image bytes', () => {
  const original = library();
  const exported = JSON.stringify(original);
  const restored = plain(M.normalizeLibrary(JSON.parse(exported)));
  assert.deepEqual(restored, original);
  assert.equal(restored.items[0].images[0].data, image);
  assert.equal(restored.items[0].cover, image);
  assert.equal(restored.settings.demoDismissed, true);
});

test('normalization rejects active-content image formats and dangerous cover URLs', () => {
  const restored = M.normalizeLibrary(library({ items: [item({
    cover: 'javascript:alert(1)',
    images: [
      { id: 'safe', name: 'Screenshot.png', data: image },
      { id: 'svg', name: 'bad.svg', data: 'data:image/svg+xml;base64,PHN2Zz4=' },
      { id: 'html', name: 'bad.html', data: 'data:text/html;base64,PHNjcmlwdD4=' },
      { id: 'url', name: 'remote.png', data: 'https://example.com/image.png' }
    ]
  })] }));
  assert.equal(restored.items[0].cover, '');
  assert.deepEqual(plain(restored.items[0].images.map(i => i.id)), ['safe']);
  assert.equal(M.validCover('assets/../../script.svg'), false);
});

test('merge keeps duplicate links and their existing context unchanged', () => {
  const current = library();
  const before = structuredClone(current);
  const incoming = library({ items: [
    item({ id: 'duplicate', title: 'Overwrite attempt', notes: 'Different notes', why: '', images: [], tags: [] }),
    item({ id: 'new', url: 'https://example.com/new', title: 'New find' })
  ] });
  const merged = M.mergeLibraries(current, incoming);
  assert.equal(merged.added, 1);
  assert.equal(merged.skipped, 1);
  assert.deepEqual(plain(merged.library.items[0]), before.items[0]);
  assert.deepEqual(current, before);
  assert.equal(merged.library.items[1].collectionId, 'music');
  assert.equal(merged.library.items[1].images[0].data, image);
  assert.notEqual(merged.library.items[1].id, 'new');
});

test('merge remaps newly imported collections and de-duplicates within the import', () => {
  const incoming = library({ collections: [{ id: 'research', name: 'Research', color: '#8b82a6' }], items: [
    item({ id: 'one', url: 'https://example.com/new', collectionId: 'research', demo: true }),
    item({ id: 'two', url: 'https://example.com/new', collectionId: 'research' })
  ] });
  const result = M.mergeLibraries(library(), incoming);
  assert.equal(result.added, 1);
  assert.equal(result.skipped, 1);
  const collection = result.library.collections.find(c => c.name === 'Research');
  const added = result.library.items.find(i => i.url === 'https://example.com/new');
  assert.equal(added.collectionId, collection.id);
  assert.equal(added.demo, false);
  assert.notEqual(collection.id, 'research');
});

test('unsafe link schemes and embedded credentials are rejected', () => {
  for (const url of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'file:///tmp/file', 'ftp://example.com/x', 'https://me:secret@example.com', 'https://']) {
    assert.equal(M.safeUrl(url), '', url);
    assert.throws(() => M.normalizeLibrary(library({ items: [item({ url })] })), /invalid saved link/);
  }
  assert.equal(M.safeUrl('example.com/path?a=1&b=2'), 'https://example.com/path?a=1&b=2');
});

test('unsupported versions, malformed structures and duplicate IDs fail before import', () => {
  for (const invalid of [null, {}, { version: 2, collections: [], items: [] }, { version: 1, collections: [], items: {} }]) {
    assert.throws(() => M.normalizeLibrary(invalid), /Curio backup/);
  }
  assert.throws(() => M.normalizeLibrary(library({ items: [item(), item()] })), /invalid saved link/);
  assert.throws(() => M.normalizeLibrary(library({ collections: [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }] })), /invalid collection/);
  assert.throws(() => M.normalizeLibrary(library({ collections: [{ id: 'a', name: '   ' }] })), /invalid collection/);
});

test('orphaned collection references become unsorted without losing notes', () => {
  const restored = M.normalizeLibrary(library({ items: [item({ collectionId: 'missing' })] }));
  assert.equal(restored.items[0].collectionId, '');
  assert.equal(restored.items[0].notes, item().notes);
});

test('overlong IDs cannot collapse into duplicate IDs during normalization', () => {
  const prefix = 'a'.repeat(150);
  assert.throws(() => M.normalizeLibrary(library({ collections: [
    { id: prefix + '1', name: 'One' }, { id: prefix + '2', name: 'Two' }
  ] })), /invalid collection/);
  assert.throws(() => M.normalizeLibrary(library({ items: [
    item({ id: prefix + '1' }), item({ id: prefix + '2', url: 'https://example.com/two' })
  ] })), /invalid saved link/);
});

test('renaming and removing types keeps existing saves intact, including archived saves', () => {
  const original = library({items:[item(), item({type:'video', id:'movie', archived:true})]});
  const edited = M.withTypes(original, [
    {id:'article', label:'Essay'}, {id:'other', label:'Web link'}, {id:'custom-a', label:'Podcast'}
  ]);
  assert.equal(edited.items[0].type,'article');
  assert.equal(edited.items[1].type,'other');
  assert.deepEqual(edited.items[1], {...original.items[1], type:'other'});
  assert.equal(original.items[1].type,'video');
  assert.equal(M.typeOrDefault(M.inferType('https://youtube.com/watch?v=123'), M.typeList(edited)), 'other');
  assert.deepEqual(plain(M.normalizeLibrary(edited)), plain(edited));
});

test('custom types persist through backups and filters, including on fresh installs', () => {
  const custom = {id:'custom-123', label:'Podcast'};
  const original = M.withTypes(library(), [...M.DEFAULT_TYPES, custom]);
  original.items[0].type=custom.id;
  const result = M.mergeLibraries(M.createDemo(), JSON.parse(JSON.stringify(original)));
  assert.equal(result.remapped,0);
  assert.equal(M.typeList(result.library).at(-1).label, 'Podcast');
  assert.equal(M.filterItems(result.library.items,{type:custom.id}).length,1);
  assert.equal(M.normalizeLibrary(result.library).items.at(-1).type,custom.id);
});

test('type names and IDs must be valid, unique and limited to eight', () => {
  const extra = {id:'custom-extra',label:'Podcast'};
  const fallback = {id:'other', label:'Link'};
  for(const bad of [
    [...M.DEFAULT_TYPES,extra,{id:'custom-more',label:'Music'}],
    [extra], [fallback, extra, extra], [fallback,{...extra,label:' LINK '}],
    [fallback,{...extra,label:'EVERYTHING'}], [fallback,{...extra,label:'a'.repeat(29)}],
    [fallback,{...extra,label:'  '}], [fallback,{...extra,id:'__proto__'}],
    [fallback,{...extra,id:'custom-speed" onclick="alert(1)'}]
  ]) assert.throws(()=>M.normalizeLibrary(library({settings:{types:bad}})));
});

test('merging distinct custom types keeps the receiving catalog and counts any fallback', () => {
  const original = M.withTypes(library(), [...M.DEFAULT_TYPES,{id:'custom-a',label:'Lecture'}]);
  const incoming = M.withTypes(library(), [...M.DEFAULT_TYPES,{id:'custom-b',label:'Podcast'}]);
  Object.assign(incoming.items[0],{url:'https://example.org/later',type:'custom-b'});
  const full=M.mergeLibraries(original,incoming);
  assert.equal(full.remapped,1);
  assert.equal(full.library.items[1].type,'other');
  assert.equal(full.library.items[1].notes,incoming.items[0].notes);
  incoming.settings.types.at(-1).label='lecture';
  const match=M.mergeLibraries(original,incoming);
  assert.equal(match.remapped,0);
  assert.equal(match.library.items[1].type,'custom-a');
});

test('legacy ISO dates keep their original creation and edit times', () => {
  const createdAt = '2025-06-05T09:20:45-05:00';
  const updatedAt = '2026-02-07T20:00:00Z';
  const row = M.normalizeLibrary(library({items:[item({createdAt,updatedAt})]})).items[0];
  assert.equal(row.createdAt, Date.parse(createdAt));
  assert.equal(row.updatedAt, Date.parse(updatedAt));
  assert.equal(M.lastChanged({updatedAt:1e25, createdAt:117}),117);
});
