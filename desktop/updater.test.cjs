'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {createHash} = require('node:crypto');
const {createUpdater, selectAsset} = require('./updater.cjs');

const windows = 'Curio-Windows-x64.zip';
const mac = 'Curio-Mac-Apple-Silicon.dmg';
const bot = {id: 41898282, login: 'github-actions[bot]'};
const bytes = Buffer.from('example-release-contents');
const digest = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const release = (tag = 'v0.1.10') => ({
  tag_name: tag, prerelease: false, draft: false, author: bot,
  assets: [windows, mac].map((name, i) => ({id: 17 + i, name, uploader: bot, state: 'uploaded', size: bytes.length, digest}))
});

async function setup(t, options = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'curio-updates-'));
  t.after(() => fs.rm(directory, {recursive:true, force:true}));
  const calls = {downloads: 0, observed: [], opened: []};
  const source = {
    async latest() { return release(); },
    async download(asset, file) { calls.downloads++; await fs.writeFile(file, bytes, {flag:'wx'}); }
  };
  function make() {
    return createUpdater({version: '0.1.3', platform: 'win32', arch: 'x64', directory, source,
      changed(state) { calls.observed.push(state.status); },
      openPath: async file => { calls.opened.push(file); return ''; },
      mark: async file => { calls.lastFile = file; },
      ...options});
  }
  const updater = make();
  await updater.start();
  t.after(() => updater.prepareQuit());
  return {directory, updater, source, calls, make};
}

test('numeric stable versions select the matching platform and never downgrade', () => {
  assert.equal(selectAsset(release(), '0.1.9', windows).id, 17);
  assert.equal(selectAsset(release(), '0.1.9', mac).id, 18);
  assert.equal(selectAsset(release(), '0.1.10', windows), null);
  assert.equal(selectAsset(release(), '0.2.0', windows), null);
  assert.equal(selectAsset(release('v1.0.0'), '0.99.99', windows).tag, 'v1.0.0');
  for (const tag of ['v1.0.0-rc.1', '1.0.0', 'v00.1.20', 'v1/../x', 'v9.0']) {
    assert.throws(() => selectAsset(release(tag), '0.1.3', windows), {code:'INVALID'});
  }
});

test('release policy rejects unexpected publishers, names, sizes and missing digests', () => {
  for (const mutate of [
    r => r.draft = true, r => r.prerelease = true, r => r.author = {id: 22},
    r => r.assets[0].uploader = {login: bot.login, id: 0}, r => r.assets.push(r.assets[0]),
    r => r.assets[0].name = '../Curio-Windows-x64.zip', r => r.assets[0].size = 2**30,
    r => r.assets[0].id = '17', r => r.assets[0].state = 'new', r => delete r.assets[0].digest
  ]) {
    const r = release();
    mutate(r);
    assert.throws(() => selectAsset(r, '0.1.3', windows), {code:'INVALID'});
  }
});

test('no network until opt-in, one in-flight download, cached content revalidated and scoped to the updater', async t => {
  const {directory, updater, source, calls, make} = await setup(t, {platform:'darwin', arch:'arm64'});
  const library = path.join(directory, 'curio-library.json');
  await fs.writeFile(library, 'private notes');
  assert.equal((await updater.check()).status, 'disabled');
  assert.equal(calls.downloads, 0);
  const [first, second] = await Promise.all([updater.enable(), updater.check()]);
  assert.deepEqual(first, second);
  assert.equal(first.status, 'ready');
  assert.equal(first.available, '0.1.10');
  assert.equal(calls.downloads, 1);
  assert.deepEqual(calls.observed, ['checking','checking','downloading','ready']);
  assert.ok(!JSON.stringify(first).includes(directory));
  assert.equal(updater.prepareQuit(), null);
  const again = make();
  await again.start();
  assert.equal(again.state().enabled, true);
  assert.equal((await again.check()).status, 'ready');
  assert.equal(calls.downloads, 1);
  await again.disable();
  assert.equal(again.state().enabled, false);
  await assert.rejects(fs.stat(path.join(directory,'update-source.json')), {code:'ENOENT'});
  assert.equal(await again.prepareQuit(), null);
  assert.deepEqual(await fs.readdir(path.join(directory, 'installer-cache')), []);
  assert.equal(await fs.readFile(library, 'utf8'), 'private notes');
});

test('same version, offline service or wrong bytes cannot stage an installer', async t => {
  const {updater, source, directory} = await setup(t, {platform:'darwin', arch:'arm64'});
  source.latest = async () => release('v0.1.3');
  assert.equal((await updater.enable()).status, 'current');
  source.latest = async () => { throw Error('private provider details'); };
  assert.equal((await updater.check()).error, 'RETRY');
  assert.ok(!JSON.stringify(updater.state()).includes('private provider details'));
  source.latest = async () => release();
  source.download = async (asset, file) => fs.writeFile(file, Buffer.alloc(asset.size));
  assert.equal((await updater.enable()).error, 'INTEGRITY');
  assert.deepEqual(await fs.readdir(path.join(directory, 'installer-cache')), []);
  assert.equal(await updater.prepareQuit(), null);
});

test('changing a Mac installer after download prevents opening it', async t => {
  const {updater, calls} = await setup(t, {platform:'darwin', arch:'arm64'});
  await updater.enable();
  await fs.writeFile(calls.lastFile, Buffer.alloc(bytes.length));
  await updater.openMac();
  assert.deepEqual(calls.opened, []);
  assert.equal(updater.state().error, 'INTEGRITY');
});

test('turning off updates cancels an active check and leaves no staged update', async t => {
  const {updater, source} = await setup(t, {platform:'darwin', arch:'arm64'});
  const started = Promise.withResolvers();
  source.download = async (_asset, _file, signal) => {
    started.resolve();
    await new Promise((_, reject) => signal.addEventListener('abort', () => reject(Error('aborted')), {once:true}));
  };
  const check = updater.enable();
  await started.promise;
  await updater.disable();
  await check;
  assert.equal(updater.state().status, 'disabled');
  assert.equal(await updater.prepareQuit(), null);
});

test('Mac only opens the verified DMG by request, unsupported targets do nothing', async t => {
  const {updater, calls} = await setup(t, {platform: 'darwin', arch: 'arm64'});
  await updater.enable();
  assert.deepEqual(calls.opened, []);
  await updater.openMac();
  assert.match(calls.opened[0], /\.dmg$/);
  assert.equal(await updater.prepareQuit(), null);
  const other = await setup(t, {platform:'linux'});
  assert.equal((await other.updater.enable()).status, 'unsupported');
  assert.equal(other.calls.downloads, 0);
});

test('Windows only notifies, even with a previous opt-in and a cached setup file', async t => {
  const {directory, make, calls, source} = await setup(t);
  const cache = path.join(directory, 'installer-cache');
  const stale = path.join(cache, 'a'.repeat(64) + '.exe');
  await fs.mkdir(cache);
  await fs.writeFile(stale, 'blocked setup');
  await fs.writeFile(path.join(directory,'update-source.json'), '{"enabled":true}');
  const update = make();
  await update.start();
  assert.equal(update.state().enabled, true);
  const next = await update.check();
  assert.equal(next.status, 'available');
  assert.equal(next.available, '0.1.10');
  assert.equal(calls.downloads, 0);
  assert.equal(calls.lastFile, undefined);
  await update.openMac();
  assert.deepEqual(calls.opened, []);
  assert.equal(update.prepareQuit(), null);
  const again = make();
  await again.start();
  source.latest = async () => release('v0.1.3');
  assert.equal((await again.check()).status, 'current');
  await again.disable();
  assert.equal(again.prepareQuit(), null);
  assert.equal(await fs.readFile(stale, 'utf8'), 'blocked setup');
  assert.equal(calls.downloads, 0);
});

test('Windows rejects a setup-only release and stops a pending check on quit', async t => {
  const {updater, source, calls} = await setup(t);
  const previous = release();
  previous.assets[0].name = 'Curio-Windows-x64-Setup.exe';
  source.latest = async () => previous;
  assert.equal((await updater.enable()).error, 'INVALID');
  assert.throws(() => selectAsset(release(), '0.1.6', previous.assets[0].name), {code:'INVALID'});
  const started = Promise.withResolvers();
  const waiting = Promise.withResolvers();
  source.latest = async signal => { started.resolve(signal); return waiting.promise; };
  const check = updater.check();
  const signal = await started.promise;
  assert.equal(updater.prepareQuit(), null);
  assert.ok(signal.aborted);
  waiting.resolve(release());
  await check;
  assert.equal(calls.downloads, 0);
  assert.deepEqual(calls.opened, []);
});

test('only a public opt-in persists and no network request is made on legacy settings', async t => {
  const {directory, make, source} = await setup(t);
  const config = path.join(directory, 'update-source.json');
  const oldSettings = {method:'legacy', encrypted:'old value'};
  await fs.writeFile(config, JSON.stringify(oldSettings));
  const updater = make();
  let checks = 0;
  source.latest = async () => { checks++; throw Error('offline'); };
  await updater.start();
  assert.equal((await updater.check()).status, 'disabled');
  assert.equal(checks, 0);
  assert.deepEqual(JSON.parse(await fs.readFile(config, 'utf8')), oldSettings);
  assert.equal((await updater.enable()).status, 'error');
  assert.equal(checks, 1);
  assert.deepEqual(JSON.parse(await fs.readFile(config, 'utf8')), {enabled:true});
  source.latest = async () => release('v0.1.3');
  assert.equal((await updater.check()).status, 'current');
  await updater.disable();
  assert.equal(await updater.prepareQuit(), null);
});
