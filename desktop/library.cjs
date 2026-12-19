'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
require('../dist/model.js');

const MAX_LIBRARY_BYTES = 200 * 1024 * 1024;
function assertString(value, field, limit = 1000000) {
  if (value !== undefined && (typeof value !== 'string' || value.length > limit)) {
    throw new Error(`Invalid ${field}.`);
  }
}
function httpUrl(value) {
  if (typeof value !== 'string' || value.length > 16000) throw new Error('Enter a valid website URL.');
  const parsed = new URL(value);
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error('Only HTTP and HTTPS links without credentials are supported.');
  }
  return parsed;
}
function validateLibrary(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.version !== 1 ||
      !Array.isArray(value.collections) || !Array.isArray(value.items)) {
    throw new Error('This is not a version 1 Mimati or Curio library.');
  }
  if (value.items.length > 100000 || value.collections.length > 10000) throw new Error('This library is too large.');
  if (value.settings?.types !== undefined) globalThis.CurioModel.normalizeTypes(value.settings.types);
  const collectionIds = new Set();
  const fingerprints = new Set();
  for (const collection of value.collections) {
    if (!collection || typeof collection.id !== 'string' || !collection.id || collectionIds.has(collection.id)) throw new Error('Collection IDs must be unique.');
    collectionIds.add(collection.id);
    assertString(collection.id, 'collection ID', 200);
    assertString(collection.name, 'collection name', 500);
    assertString(collection.color, 'collection color', 100);
    if (collection.shared !== undefined) {
      const { fingerprint } = globalThis.CurioModel.normalizeShared(collection.shared);
      if (fingerprints.has(fingerprint)) throw new Error('Duplicate shared collection.');
      fingerprints.add(fingerprint);
    }
  }
  const itemIds = new Set();
  for (const item of value.items) {
    if (!item || typeof item.id !== 'string' || !item.id || itemIds.has(item.id)) throw new Error('Item IDs must be unique.');
    itemIds.add(item.id);
    assertString(item.id, 'item ID', 200);
    if (item.url) httpUrl(item.url);
    for (const key of ['title', 'description', 'why', 'notes', 'type', 'collectionId']) assertString(item[key], key);
    for (const key of ['createdAt', 'updatedAt']) {
      if (item[key] !== undefined && !(typeof item[key] === 'number' && Number.isFinite(item[key])) && !(typeof item[key] === 'string' && item[key].length < 100 && Number.isFinite(Date.parse(item[key])))) throw new Error(`Invalid ${key}.`);
    }
    assertString(item.cover, 'cover', 30000000);
    if (item.tags !== undefined && (!Array.isArray(item.tags) || item.tags.length > 1000 || item.tags.some(tag => typeof tag !== 'string' || tag.length > 500))) throw new Error('Invalid tags.');
    if (item.images !== undefined) {
      if (!Array.isArray(item.images) || item.images.length > 1000) throw new Error('Invalid image attachments.');
      for (const image of item.images) {
        if (!image || typeof image.data !== 'string' || !/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(image.data)) throw new Error('Only PNG, JPEG, WebP and GIF image attachments are supported.');
        assertString(image.id, 'image ID', 200);
        assertString(image.name, 'image name', 1000);
      }
    }
  }
  const text = JSON.stringify(value);
  if (Buffer.byteLength(text) > MAX_LIBRARY_BYTES) throw new Error('The library exceeds the 200 MB desktop limit. Export and split large collections.');
  return JSON.parse(text);
}
async function readLibrary(file) {
  try {
    const stat = await fs.stat(file);
    if (stat.size > MAX_LIBRARY_BYTES) throw new Error('Library file is too large.');
    return validateLibrary(JSON.parse(await fs.readFile(file, 'utf8')));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}
function createLibraryStore(file) {
  let pending = Promise.resolve();
  return {
    load: () => pending.then(() => readLibrary(file)),
    save(value) {
      const library = validateLibrary(value);
      const write = pending.catch(() => {}).then(async () => {
        await fs.mkdir(path.dirname(file), { recursive: true });
        const temporary = `${file}.${crypto.randomBytes(6).toString('hex')}.tmp`;
        let handle;
        try {
          handle = await fs.open(temporary, 'wx', 0o600);
          await handle.writeFile(JSON.stringify(library), 'utf8');
          await handle.sync();
          await handle.close();
          handle = null;
          await fs.rename(temporary, file);
        } finally {
          if (handle) await handle.close().catch(() => {});
          await fs.unlink(temporary).catch(() => {});
        }
        return { ok: true, saved: true, savedAt: new Date().toISOString() };
      });
      pending = write;
      return write;
    },
    wait: () => pending.catch(() => {})
  };
}
function parseCapture(raw) {
  if (typeof raw !== 'string' || raw.length > 100000) return null;
  try {
    const deepLink = new URL(raw);
    if (deepLink.protocol !== 'curio:' || deepLink.hostname !== 'save') return null;
    const url = httpUrl(deepLink.searchParams.get('url')).href;
    return { url, title: (deepLink.searchParams.get('title') || '').slice(0, 500), why: (deepLink.searchParams.get('why') || '').slice(0, 10000), notes: (deepLink.searchParams.get('notes') || '').slice(0, 50000) };
  } catch { return null; }
}
module.exports = { MAX_LIBRARY_BYTES, validateLibrary, readLibrary, createLibraryStore, httpUrl, parseCapture };
