'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs/promises');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {createLibraryStore} = require('./library.cjs');
const {createSync, syncFolder} = require('./sync.cjs');
const {normalizeLibrary} = globalThis.CurioModel;

const card = (id, notes) => ({id, url:'https://example.org/' + id, title:id, notes, createdAt:1, updatedAt:2});
async function setup(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'curio-sync-test-'));
  t.after(() => fs.rm(root, {recursive:true, force:true}));
  const folder = syncFolder(root);
  const profile = name => path.join(root, name);
  async function device(name, items) {
    const directory = profile(name);
    const store = createLibraryStore(path.join(directory, 'curio-library.json'));
    const sync = createSync({directory, store});
    const loaded = await sync.load();
    if (!loaded) await sync.save(normalizeLibrary({version:1, items, collections:[]}));
    return sync;
  }
  return {folder, profile, device};
}
async function check(sync, force = true) {
  const scan = await sync.scan(force);
  if (!scan.ready) return scan;
  const result = await sync.apply();
  assert.ok(!result.retry);
  return sync.publish();
}
async function edit(sync, mutate) {
  const library = await sync.load();
  mutate(library.items);
  await sync.save(library);
}

test('sync is opt-in, maintains a private backup, survives restart and merges across three profiles', async t => {
  const {folder, device, profile} = await setup(t);
  const mac = await device('mac', [card('a','Mac')]);
  const pc = await device('pc', [card('b','PC')]);
  assert.deepEqual(await check(mac), {enabled:false});
  await assert.rejects(fs.stat(folder), {code:'ENOENT'});
  await mac.connect(folder);
  assert.equal((await check(mac)).files,1);
  assert.equal(syncFolder(folder), folder);
  await pc.connect(folder);
  assert.equal((await check(pc)).files,2);
  const backup = (await fs.readdir(profile('pc'))).find(name => name.startsWith('curio-before-sync-'));
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(profile('pc'), backup))).items.map(i=>i.notes), ['PC']);
  assert.equal((await check(mac, false)).files,2);
  const third = await device('third', []);
  await third.connect(folder);
  assert.equal((await check(third)).files,3);
  const data = await mac.load();
  assert.deepEqual(data.items.map(i=>i.notes).sort(), ['Mac','PC']);
  assert.deepEqual(data, await pc.load());
  assert.deepEqual(data, await third.load());
  assert.ok(!('_sync' in data));
  const restarted = await device('mac');
  assert.equal((await restarted.state()).enabled, true);
  assert.equal((await check(restarted)).files,3);
  assert.ok(!(await restarted.scan()).ready);
  for (const name of await fs.readdir(folder)) {
    const text = await fs.readFile(path.join(folder, name), 'utf8');
    assert.doesNotMatch(text,/update-source|curio-before-sync|_sync|github_pat_/);
  }
});
test('a simultaneous edit cannot race a prepared change, and concurrent notes survive on both devices', async t => {
  const {folder,device} = await setup(t);
  const a = await device('a',[card('a','Before')]), b = await device('b',[]);
  await a.connect(folder);
  await check(a);
  await b.connect(folder);
  await check(b);
  const stale = await b.load();
  await edit(a,items=>{items[0].notes='A';});
  await check(a);
  assert.ok((await b.scan()).ready);
  stale.items[0].notes='B';
  await b.save(stale);
  assert.ok((await b.apply()).retry);
  await check(b);
  await check(a);
  assert.deepEqual((await a.load()).items.map(i=>i.notes).sort(),['A','B']);
  assert.deepEqual(await a.load(),await b.load());
  await edit(b,items=>items.splice(0,1));
  await check(b);
  await check(a);
  assert.equal((await a.load()).items.length,1);
});
test('temporary folder outage, disconnected edits and a missing upload do not replace the local library', async t => {
  const {folder,device} = await setup(t);
  let a = await device('a',[card('a','Before')]);
  await a.connect(folder);
  await check(a);
  await edit(a,items=>items.push(card('b','Offline')));
  await a.scan();
  await a.apply();
  await fs.rename(folder, folder+'-unavailable');
  await assert.rejects(a.publish());
  a = await device('a');
  await assert.rejects(a.scan());
  await edit(a,items=>items.shift());
  await fs.rename(folder+'-unavailable', folder);
  await check(a);
  assert.deepEqual((await a.load()).items.map(i=>i.notes), ['Offline']);
  await a.disconnect();
  await edit(a,items=>{items[0].notes='Disconnected';});
  assert.deepEqual(await check(a),{enabled:false});
  const b = await device('b',[]);
  await b.connect(folder);
  await check(b);
  assert.equal((await b.load()).items[0].notes,'Offline');
  await a.connect(folder);
  assert.equal((await check(a)).files,2);
  await check(b);
  assert.equal((await b.load()).items[0].notes,'Disconnected');
});
test('ignore unrelated files, reject corrupt device files, and avoid replacing good data', async t=>{
  const {folder, device} = await setup(t);
  const a = await device('a',[card('a','Before')]);
  await a.connect(folder);
  await fs.writeFile(path.join(folder,'bookmarks.json'), 'unrelated');
  await check(a);
  const original = await a.load();
  const bad = path.join(folder, 'device-'+randomUUID()+'.json');
  await fs.writeFile(bad,'{}');
  await assert.rejects(a.scan());
  assert.deepEqual(await a.load(),original);
  await fs.unlink(bad);
  if (process.platform !== 'win32') {
    await fs.symlink(path.join(folder,'bookmarks.json'), bad);
    await assert.rejects(a.scan());
    assert.deepEqual(await a.load(),original);
  }
});

test('last-window flush publishes recent changes without touching a reopened editor', async t => {
  const {folder,device} = await setup(t);
  const a = await device('a',[card('a','Before')]);
  await a.connect(folder);
  await check(a);
  const b = await device('b',[]);
  await b.connect(folder);
  await check(b);
  await edit(a,items=>{items[0].notes='Window closed';});
  let closed = true;
  await a.flush(()=>{const result=closed; closed=false; return result;});
  await check(b);
  assert.equal((await b.load()).items[0].notes,'Before');
  await a.flush(()=>true);
  await check(b);
  assert.equal((await b.load()).items[0].notes,'Window closed');
});

test('custom type names and card assignments persist through a second device and restart', async t => {
  const {folder,device} = await setup(t);
  const mac = await device('mac',[card('episode','Original')]);
  const pc = await device('pc',[]);
  await mac.connect(folder);
  await check(mac);
  await pc.connect(folder);
  await check(pc);
  const data = await mac.load();
  const id = 'custom-' + randomUUID();
  data.settings.types = [{id, label:'Podcast'}, {id:'other', label:'Link'}];
  data.items[0].type = id;
  await mac.save(data);
  await check(mac);
  await check(pc);
  const received = await pc.load();
  assert.deepEqual(received, data);
  received.settings.types[0].label = 'Radio';
  await pc.save(received);
  await check(pc);
  await check(mac);
  const restarted = await device('mac');
  assert.deepEqual(await restarted.load(), received);
  assert.ok(!(await restarted.scan(true)).ready);
  assert.throws(() => restarted.save({...received, settings:{types:[]}}));
  assert.deepEqual(await restarted.load(), received);
});
