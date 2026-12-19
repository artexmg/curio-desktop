'use strict';
const { createHash } = require('node:crypto');
const { isDeepStrictEqual: equal } = require('node:util');
const { validateLibrary, httpUrl, MAX_LIBRARY_BYTES } = require('./library.cjs');
require('../dist/model.js');
const { normalizeLibrary, normalizeTypes, typeList, typeOrDefault, createDemo, uniqueCollectionName } = globalThis.CurioModel;

const kinds = ['collections', 'items'];
const starter = normalizeLibrary(createDemo());
const prefix = '[Conflict copy] ';
const devicePattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const validDevice = id => typeof id === 'string' && devicePattern.test(id);
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const dot = head => head.device + ':' + head.seq;
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const empty = () => ({ version: 1, demoDismissed: false, collections: [], items: [] });
const shape = (value, keys) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
function check(condition) {
  if (!condition) throw new Error('Invalid sync data. Your local library was left in place.');
}
function bounded(snapshot) {
  if (snapshot.items.length > 100000 || snapshot.collections.length > 10000 ||
      Buffer.byteLength(JSON.stringify(snapshot)) > MAX_LIBRARY_BYTES) {
    throw new Error('Sync history exceeds the supported size. Your local library was left in place.');
  }
  return snapshot;
}
function canonical(snapshot) {
  for (const kind of kinds) {
    snapshot[kind].sort((a, b) => a.order - b.order || compare(a.id, b.id));
    for (const row of snapshot[kind]) {
      row.clock = Object.fromEntries(Object.entries(row.clock).sort(([a], [b]) => compare(a, b)));
      row.heads.sort((a, b) => compare(a.device, b.device) || a.seq - b.seq);
    }
  }
  return bounded(snapshot);
}
function starterValue(row, kind, value) {
  const seed = starter[kind].find(v => v.id === row.id);
  return seed && (kind === 'items'
    ? { ...seed, createdAt: value.createdAt, updatedAt: value.updatedAt }
    : seed);
}

// Validate every branch, including hidden concurrent edits. A deleted collection
// can still be referenced by an offline card, so check the reference separately.
function validatedValue(kind, id, value, hasTypes) {
  check(value && value.id === id);
  const input = empty();
  input[kind] = [value];
  if (kind === 'items') {
    httpUrl(value.url);
    check(Number.isFinite(value.createdAt) && Number.isFinite(value.updatedAt) &&
      typeof value.collectionId === 'string' && value.collectionId.length <= 150 &&
      typeof value.cover === 'string' && value.cover.length <= 30000000 &&
      Array.isArray(value.images) && value.images.length <= 30 &&
      value.images.every(image => typeof image?.id === 'string' && image.id.length > 0 && image.id.length <= 200));
    if (value.collectionId) input.collections.push({ id: value.collectionId, name: 'Reference' });
  }
  // A card edited offline can still refer to a removed type. Check its ID
  // here, then resolve it against the winning catalog when projecting.
  const normalized = normalizeLibrary(input, { isolated: hasTypes })[kind][0];
  check(equal(value, normalized));
  return normalized;
}
function validateSnapshot(raw) {
  const hasTypes = Object.hasOwn(raw || {}, 'types');
  check(shape(raw, ['version', 'demoDismissed', ...kinds, ...(hasTypes ? ['types'] : [])]) && raw.version === 1 &&
    typeof raw.demoDismissed === 'boolean' && kinds.every(kind => Array.isArray(raw[kind])));
  bounded(raw);
  const result = empty();
  result.demoDismissed = raw.demoDismissed;
  if (hasTypes) {
    check(shape(raw.types, ['device', 'seq', 'value']));
    const { device, seq, value } = raw.types;
    check(validDevice(device) && Number.isSafeInteger(seq) && seq > 0 && seq < Number.MAX_SAFE_INTEGER);
    const types = normalizeTypes(value);
    check(equal(value, types));
    result.types = { device, seq, value: types };
  }
  for (const kind of kinds) {
    const seen = new Set();
    for (const row of raw[kind]) {
      check(shape(row, ['id', 'order', 'clock', 'heads']) && typeof row.id === 'string' && row.id.length > 0 &&
        Number.isInteger(row.order) && row.order >= 0 && row.order <= 100000 &&
        row.id.length <= 150 && !seen.has(row.id) && Array.isArray(row.heads) && row.heads.length <= 256 &&
        row.clock && typeof row.clock === 'object' && !Array.isArray(row.clock));
      seen.add(row.id);
      const entries = Object.entries(row.clock);
      check(entries.length > 0 && entries.length <= 256);
      for (const [device, seq] of entries) {
        check((validDevice(device) || (device === 'starter' && seq === 1 && starter[kind].some(v => v.id === row.id))) &&
          Number.isSafeInteger(seq) && seq > 0 && seq < Number.MAX_SAFE_INTEGER);
      }
      const dots = new Set();
      const heads = row.heads.map(head => {
        check(shape(head, ['device', 'seq', 'value']) && (validDevice(head.device) || head.device === 'starter') &&
          Number.isSafeInteger(head.seq) && head.seq > 0 && head.seq <= row.clock[head.device] && !dots.has(dot(head)));
        dots.add(dot(head));
        const value = validatedValue(kind, row.id, head.value, hasTypes);
        if (head.device === 'starter') check(equal(starterValue(row, kind, value), value));
        return { device: head.device, seq: head.seq, value };
      });
      result[kind].push({ id: row.id, order: row.order, clock: { ...row.clock }, heads });
    }
  }
  return canonical(result);
}

// Per-record observed-remove register. A missing edit is a deletion only when
// the other device has seen its sequence number. Preserve independent edits
// until the user edits or removes those specific versions in the UI.
function join(left, right) {
  const heads = new Map(right.heads.map(h => [dot(h), h]));
  for (const h of left.heads) {
    const matching = heads.get(dot(h));
    if (matching) {
      if (h.device === 'starter') {
        // Every install creates the same example with a different local date.
        if (h.value.createdAt < matching.value.createdAt ||
            (h.value.createdAt === matching.value.createdAt && h.value.updatedAt < matching.value.updatedAt)) heads.set(dot(h), h);
      } else check(equal(h.value, matching.value));
    } else if (h.seq > (right.clock[h.device] || 0)) heads.set(dot(h), h);
  }
  const live = new Set(left.heads.map(dot));
  for (const h of right.heads) {
    if (!live.has(dot(h)) && h.seq <= (left.clock[h.device] || 0)) heads.delete(dot(h));
  }
  const clock = { ...left.clock };
  for (const [device, seq] of Object.entries(right.clock)) clock[device] = Math.max(seq, clock[device] || 0);
  check(Object.keys(clock).length <= 256 && heads.size <= 256);
  return { id: left.id, order: Math.min(left.order, right.order), clock, heads: [...heads.values()] };
}

// Arguments are validated files or previously returned snapshots. Do not
// re-validate large image attachments for each pair of devices.
function mergeSnapshots(snapshots) {
  const result = empty();
  result.demoDismissed = snapshots.some(s => s.demoDismissed);
  // Commit the catalog as a unit so concurrent edits cannot produce duplicate
  // labels or exceed eight types. Only catalog changes advance its logical
  // clock. Ties between offline devices have the same winner in either order.
  for (const { types } of snapshots) {
    if (!types) continue;
    const prev = result.types;
    if (prev && dot(prev) === dot(types)) check(equal(prev.value, types.value));
    if (!prev || types.seq > prev.seq || (types.seq === prev.seq && types.device > prev.device)) {
      result.types = types;
    }
  }
  for (const kind of kinds) {
    const rows = new Map();
    for (const snapshot of snapshots) {
      for (const row of snapshot[kind]) {
        const prev = rows.get(row.id);
        rows.set(row.id, prev ? join(prev, row) : { ...row, clock: { ...row.clock }, heads: [...row.heads] });
      }
    }
    result[kind] = [...rows.values()];
  }
  return canonical(result);
}

// Collapse equivalent imports only in the view. Keep their underlying IDs so
// a later offline edit on any originating machine remains recoverable.
function project(snapshot) {
  const collections = new Map(), items = new Map(), groups = new Map(), aliases = new Map();
  const types = snapshot.types?.value || typeList(starter);
  for (const row of snapshot.collections) {
    if (!row.heads.length) continue;
    const value = row.heads[0].value;
    // Two devices may import the same page under different names, or two
    // different pages with the same title, before their next sync.
    const key = value.shared ? 'page:' + value.shared.fingerprint : 'name:' + value.name.toLowerCase();
    const entry = groups.get(key) || { value, sources: new Map() };
    groups.set(key, entry);
    aliases.set(row.id, entry.value.id);
    entry.sources.set(row.id, row.heads);
    collections.set(entry.value.id, entry);
  }
  const reserved = [...collections.values()].map(e => e.value).filter(c => !c.shared);
  for (const entry of collections.values()) {
    if (!entry.value.shared) continue;
    const name = uniqueCollectionName(entry.value.name, reserved);
    entry.value = { ...entry.value, name };
    reserved.push(entry.value);
  }
  const occupied = new Set(snapshot.items.map(row => row.id));
  const seen = new Map(), urls = new Set(), occurrences = new Map();
  for (const row of snapshot.items) {
    for (const h of row.heads) {
      const card = { ...h.value, collectionId: aliases.get(h.value.collectionId) || '' };
      card.type = typeOrDefault(card.type, types);
      const { id, createdAt, updatedAt, demo, images, ...content } = card;
      let key = digest([content, images.map(({ name, data }) => [name, data])]);
      const received = collections.get(card.collectionId)?.value.shared;
      if (received) {
        // Preserve repeated cards inside a page. Only coalesce corresponding
        // occurrences from other devices' copies of that same page.
        const source = h.value.collectionId + ':' + key;
        const last = occurrences.get(source);
        if (last?.id !== id) occurrences.set(source, { id, n: (last?.n || 0) + 1 });
        key += ':' + occurrences.get(source).n;
      }
      let entry = seen.get(key);
      if (!entry) {
        const copy = items.has(id) || (!received && urls.has(card.url));
        if (items.has(id)) {
          card.id = 'conflict-' + digest([id, dot(h)]);
          check(!occupied.has(card.id));
          occupied.add(card.id);
        }
        if (copy) card.title = (prefix + card.title).slice(0, 500);
        if (!received) urls.add(card.url);
        entry = { value: card, sources: new Map(), copy };
        seen.set(key, entry);
        items.set(card.id, entry);
      } else {
        if (!demo) entry.value.demo = false;
        if (received && h.value.collectionId === card.collectionId) {
          // Use one import's clock throughout, even when rows from concurrent
          // imports interleave during the merge.
          entry.value.createdAt = createdAt;
          entry.value.updatedAt = updatedAt;
        }
      }
      if (!entry.sources.has(id)) entry.sources.set(id, []);
      entry.sources.get(id).push(h);
    }
  }
  return { collections, items };
}
function materialize(snapshot) {
  const view = project(snapshot || empty());
  const library = normalizeLibrary({
    version: 1,
    collections: [...view.collections.values()].map(e => e.value),
    items: [...view.items.values()].map(e => e.value),
    settings: { demoDismissed: !!snapshot?.demoDismissed, ...(snapshot?.types ? { types: snapshot.types.value } : {}) }
  });
  if (Buffer.byteLength(JSON.stringify(library)) > 180 * 1024 * 1024) throw new Error('The combined library exceeds 180 MB.');
  return library;
}

// Treat the six original examples as a common ancestor. A new installation
// cannot bring back examples removed on another device.
function initial(library) {
  const result = empty();
  for (const kind of kinds) {
    for (const value of starter[kind]) {
      const index = library[kind].findIndex(v => v.id === value.id);
      const local = library[kind][index];
      result[kind].push({ id: value.id, order: index < 0 ? 100000 : index, clock: { starter: 1 }, heads: local ?
        [{ device: 'starter', seq: 1, value: starterValue(value, kind, local) }] : [] });
    }
  }
  return canonical(result);
}
function recordChanges(previous, library, device) {
  check(validDevice(device));
  const data = validateLibrary(library);
  // Older v1 backups allowed ISO dates and omitted some identifiers. Avoid
  // the renderer's random/time defaults when calculating repeatable diffs.
  for (const card of data.items) {
    for (const key of ['createdAt', 'updatedAt']) {
      if (typeof card[key] === 'string') card[key] = Date.parse(card[key]);
      card[key] ??= 0;
    }
    card.images?.forEach((img, index) => { if (!img.id) img.id = 'clip-' + index; });
  }
  // Older saves omit the catalog. A deliberate reset includes the full
  // default list, so absence alone must never supersede a previous edit.
  if (previous?.types && data.settings?.types === undefined) {
    data.settings = { ...data.settings, types: previous.types.value };
  }
  const local = normalizeLibrary(data);
  const base = previous || initial(local);
  const view = project(base);
  const result = empty();
  result.demoDismissed = local.settings.demoDismissed || base.demoDismissed;
  if (local.settings.types) {
    const value = local.settings.types;
    if (equal(value, base.types?.value)) result.types = base.types;
    else {
      const seq = (base.types?.seq || 0) + 1;
      check(seq < Number.MAX_SAFE_INTEGER);
      result.types = { device, seq, value };
    }
  }
  for (const kind of kinds) {
    const rows = new Map(base[kind].map(r => [r.id, { ...r, clock: { ...r.clock }, heads: [...r.heads] }]));
    const positions = new Map(local[kind].map((v, index) => [v.id, index]));
    const incoming = new Map(local[kind].map(v => [v.id, v]));
    function write(id, removed, value) {
      const row = rows.get(id) || { id, order: positions.get(id), clock: {}, heads: [] };
      const seq = (row.clock[device] || 0) + 1;
      check(seq < Number.MAX_SAFE_INTEGER);
      row.clock[device] = seq;
      row.heads = row.heads.filter(h => !removed.includes(h));
      if (value) row.heads.push({ device, seq, value: { ...value, id } });
      check(Object.keys(row.clock).length <= 256 && row.heads.length <= 256);
      rows.set(id, row);
    }
    for (const [id, entry] of view[kind]) {
      let value = incoming.get(id);
      incoming.delete(id);
      if (equal(value, entry.value)) continue;
      if (value && entry.copy && value.title.startsWith(prefix)) {
        const original = entry.sources.values().next().value[0].value;
        value = { ...value, title: value.title === entry.value.title ? original.title :
          value.title.slice(prefix.length) || original.title };
      }
      for (const [sourceId, removed] of entry.sources) {
        write(sourceId, removed, value);
        // Rename all coalesced collections so references keep working.
        // A changed card needs only one live branch going forward.
        if (kind === 'items') value = null;
      }
    }
    for (const [id, value] of incoming) write(id, [], value);
    result[kind] = [...rows.values()];
  }
  return canonical(result);
}

module.exports = { recordChanges, mergeSnapshots, validateSnapshot, materialize };
