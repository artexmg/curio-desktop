
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {MAX_LIBRARY_BYTES, validateLibrary, createLibraryStore} = require('./library.cjs');
const {recordChanges, mergeSnapshots, validateSnapshot, materialize} = require('./sync-merge.cjs');
require('../dist/model.js');

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const filename = id => 'device-' + id + '.json';
const syncFolder = dir => path.basename(dir).toLowerCase() === 'curio sync' ? dir : path.join(dir, 'Curio Sync');
const unsafe = () => new Error('The sync folder or its contents could not be verified.');
const validDeviceFile = name => name.startsWith('device-') && name.endsWith('.json') && uuid.test(name.slice(7, -5));

async function jsonFile(file, limit = MAX_LIBRARY_BYTES) {
  const stat = await fs.lstat(file);
  if (!stat.isFile() || stat.size > limit) throw unsafe();
  return JSON.parse(await fs.readFile(file, 'utf8'));
}
async function atomic(file, value) {
  const text = JSON.stringify(value);
  if (Buffer.byteLength(text) > MAX_LIBRARY_BYTES) throw unsafe();
  const temp = file + '.' + randomUUID() + '.tmp';
  const handle = await fs.open(temp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(text);
      await handle.sync();
    } finally { await handle.close(); }
    await fs.rename(temp, file);
  } finally { await fs.unlink(temp).catch(() => {}); }
}

async function verifyDirectory(folder) {
  if (!(await fs.lstat(folder)).isDirectory() || await fs.realpath(folder) !== folder) throw unsafe();
}

async function inventory(folder) {
  await verifyDirectory(folder);
  const names = (await fs.readdir(folder)).filter(validDeviceFile).sort();
  if (names.length > 64) throw unsafe();
  const rows = [];
  for (const name of names) {
    const stat = await fs.lstat(path.join(folder, name), {bigint:true});
    if (!stat.isFile() || stat.size > MAX_LIBRARY_BYTES) throw unsafe();
    rows.push([name, String(stat.mtimeNs), String(stat.ctimeNs), String(stat.size), String(stat.ino)]);
  }
  return {names, stamp: JSON.stringify(rows)};
}

function createSync({directory, store}) {
  const configFile = path.join(directory, 'curio-sync.json');
  const stateFile = id => path.join(directory, 'curio-sync-state-' + id + '.json');
  let config, revision, prepared, lastCheck, files, cached, generation = 0;
  let pending = Promise.resolve();
  // Only the local commit needs to serialize with saves. Slow cloud reads and
  // uploads stay outside this queue. A newer local save invalidates the scan.
  function local(fn) {
    const result = pending.then(fn);
    pending = result.catch(() => {});
    return result;
  }
  async function settings() {
    if (config) return config;
    try {
      const value = await jsonFile(configFile, 65536);
      if (!uuid.test(value.device) || !path.isAbsolute(value.folder) ||
          path.basename(value.folder).toLowerCase() !== 'curio sync' || typeof value.enabled !== 'boolean') throw unsafe();
      config = value;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      config = {enabled:false};
    }
    return config;
  }
  async function state() {
    const {enabled, folder} = await settings();
    return enabled ? {enabled, folder, lastCheck, files} : {enabled:false};
  }
  async function load() {
    generation++;
    return local(async () => {
      const data = await store.load();
      revision = data?._sync;
      if (data) delete data._sync;
      return data;
    });
  }
  function save(library) {
    const data = validateLibrary(library);
    delete data._sync;
    generation++;
    cached = null;
    return local(() => store.save({...data, _sync:revision}));
  }
  async function connect(folder) {
    if ((await settings()).enabled) throw unsafe();
    try { await fs.mkdir(folder, {mode:0o700}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    if (!(await fs.lstat(folder)).isDirectory()) throw unsafe();
    folder = await fs.realpath(folder);
    if (path.basename(folder).toLowerCase() !== 'curio sync') throw unsafe();
    const info = await inventory(folder);
    if (info.names.length >= 64 && folder !== config.folder) throw unsafe();
    const device = config.folder === folder ? config.device : randomUUID();
    return local(async () => {
      const data = await store.load();
      if (!data) throw unsafe();
      delete data._sync;
      // Keep a private recovery copy before bringing in any other library.
      const backup = path.join(directory, 'curio-before-sync-' + Date.now() + '.json');
      await createLibraryStore(backup).save(data);
      const next = {enabled:true, folder, device};
      await atomic(configFile, next);
      config = next;
      generation++;
      cached = prepared = null;
      files = lastCheck = undefined;
      return state();
    });
  }
  async function disconnect() {
    await settings();
    if (config.enabled) {
      const next = {...config, enabled:false};
      await atomic(configFile, next);
      config = next;
      generation++;
      prepared = cached = null;
    }
    return state();
  }

  async function scan(force = false) {
    prepared = null;
    const {enabled, folder, device} = await settings();
    if (!enabled) return state();
    const start = generation;
    const info = await inventory(folder);
    if (generation !== start) return {...await state(), retry:true};
    if (!force && cached === info.stamp) {
      lastCheck = Date.now();
      return state();
    }
    if (!info.names.includes(filename(device)) && info.names.length >= 64) throw unsafe();
    const data = await local(() => store.load());
    if (!data || generation !== start) return {...await state(), retry:true};
    let previous = null;
    if (revision) {
      if (!uuid.test(revision)) throw unsafe();
      const saved = await jsonFile(stateFile(revision));
      if (saved.device === device) previous = validateSnapshot(saved.snapshot);
    }
    const library = globalThis.CurioModel.normalizeLibrary(data);
    let snapshot = recordChanges(previous, data, device);
    let own;
    for (const name of info.names) {
      const peer = validateSnapshot(await jsonFile(path.join(folder, name)));
      if (name === filename(device)) own = JSON.stringify(peer);
      snapshot = mergeSnapshots([snapshot, peer]);
    }
    const merged = materialize(snapshot);
    const encoded = JSON.stringify(snapshot);
    const changed = JSON.stringify(merged) !== JSON.stringify(library);
    const publish = encoded !== own;
    const commit = changed || encoded !== JSON.stringify(previous);
    if (generation !== start) return {...await state(), retry:true};
    files = info.names.length;
    if (!publish && !commit) {
      cached = info.stamp;
      lastCheck = Date.now();
      return state();
    }
    prepared = {start, device, folder, merged, snapshot, commit, changed, publish, applied:false};
    return {...await state(), ready:true};
  }

  function apply() {
    return local(async () => {
      const job = prepared;
      if (!job || job.applied || generation !== job.start) return {retry:true};
      if (job.commit) {
        // The library's private pointer switches atomically with the visible
        // cards. An interrupted write can only leave an unreferenced file.
        const id = randomUUID();
        await atomic(stateFile(id), {device:job.device, snapshot:job.snapshot});
        try { await store.save({...job.merged, _sync:id}); }
        catch (error) {
          await fs.unlink(stateFile(id)).catch(() => {});
          throw error;
        }
        const old = revision;
        revision = id;
        if (old && uuid.test(old)) await fs.unlink(stateFile(old)).catch(() => {});
      }
      job.applied = true;
      return job.changed ? {library:job.merged} : {};
    });
  }
  async function publish() {
    const job = prepared;
    prepared = cached = null;
    if (!job?.applied || !config.enabled || job.device !== config.device) return {retry:true};
    if (job.publish) {
      await verifyDirectory(job.folder);
      const target = path.join(job.folder, filename(job.device));
      await atomic(target, job.snapshot);
    }
    // Rescan after a write. A peer may have changed during our upload.
    lastCheck = Date.now();
    files = (await inventory(job.folder)).names.length;
    return state();
  }
  async function flush(isClosed) {
    // The last window can close before the renderer's debounced check.
    // The regular startup scan retries any interrupted or offline exchange.
    if (!isClosed() || !(await settings()).enabled) return;
    const result = await scan();
    if (result.ready && isClosed() && !(await apply()).retry) await publish();
  }
  return {load, save, state, connect, disconnect, scan, apply, publish, flush,
    wait: () => pending.then(() => store.wait())};
}

module.exports = {createSync, syncFolder};
