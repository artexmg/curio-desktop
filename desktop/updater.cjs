'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { createReadStream } = require('node:fs');
const { createHash, randomUUID } = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');

const FILES = { 'win32-x64': 'Curio-Windows-x64-Setup.exe', 'darwin-arm64': 'Curio-Mac-Apple-Silicon.dmg' };
const ACTIONS_BOT = 41898282;
const CACHE_NAME = /^[0-9a-f]{64}\.(exe|dmg)(\.[a-f0-9-]{36}\.partial)?$/;
const failure = code => Object.assign(new Error('Update failed'), {code});
const isBot = user => user?.id === ACTIONS_BOT && user.login === 'github-actions[bot]';

function versionParts(version) {
  if (typeof version !== 'string' || !/^(0|[1-9]\d{0,8})(\.(0|[1-9]\d{0,8})){2}$/.test(version)) throw failure('INVALID');
  return version.split('.').map(Number);
}

// Only the stable installer published by Curio's GitHub Actions account is eligible.
// No asset URL, install path or command line is taken from the release description.
function selectAsset(release, current, name) {
  if (!release || release.draft !== false || release.prerelease !== false ||
      !isBot(release.author) || typeof release.tag_name !== 'string' ||
      !release.tag_name.startsWith('v')) throw failure('INVALID');
  const tag = release.tag_name;
  const next = versionParts(tag.slice(1));
  const installed = versionParts(current);
  const difference = next.findIndex((part, i) => part !== installed[i]);
  if (difference < 0 || next[difference] < installed[difference]) return null;
  if (!Array.isArray(release.assets)) throw failure('INVALID');
  const matches = release.assets.filter(asset => asset?.name === name);
  const asset = matches[0];
  if (matches.length !== 1 || !isBot(asset.uploader) || asset.state !== 'uploaded' ||
      !Number.isSafeInteger(asset.id) || asset.id < 1 ||
      !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > 512 * 1024 ** 2 ||
      typeof asset.digest !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(asset.digest)) throw failure('INVALID');
  return {tag, name, id: asset.id, size: asset.size, hash: asset.digest.slice(7)};
}

async function matchesFile(file, asset) {
  try {
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.size !== asset.size || stat.nlink !== 1) return false;
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    return hash.digest('hex') === asset.hash;
  } catch { return false; }
}

async function markDownload(file, platform) {
  // Keep system download protections in place for files fetched outside a browser.
  if (platform === 'darwin') {
    const stamp = Math.floor(Date.now() / 1000).toString(16);
    await promisify(execFile)('/usr/bin/xattr', ['-w', 'com.apple.quarantine',
      '0081;' + stamp + ';Curio;' + randomUUID(), file], { timeout: 5000 });
  } else if (platform === 'win32') {
    await fs.writeFile(file + ':Zone.Identifier', '[ZoneTransfer]\r\nZoneId=3\r\n');
  }
}

function launchWindows(file, restart, spawnImpl = spawn) {
  const args = ['--updated', '/S'];
  if (restart) args.push('--force-run');
  const child = spawnImpl(file, args, {
    cwd: path.dirname(file), detached: true, stdio: 'ignore', windowsHide: true, shell: false
  });
  child.once('error', () => console.error('Curio could not launch the update. Retry on the next launch.'));
  child.unref();
}

function createUpdater({source, directory, version, platform = process.platform, arch = process.arch,
  changed = () => {}, openPath, mark = markDownload}) {
  const name = FILES[platform + '-' + arch];
  const cache = path.join(directory, 'installer-cache');
  const preference = path.join(directory, 'update-source.json');
  let state = {version, platform, status: name ? 'disabled' : 'unsupported',
    enabled: false, lastChecked: null, available: null, error: null};
  let staged = null;
  let active = null;
  let abort;
  let stopped = false;
  let disabling = false;
  let startup, interval, loading;

  function publish(patch) {
    state = {...state, ...patch};
    if (!stopped) changed({...state});
    return {...state};
  }
  async function clean(keep) {
    for (const file of await fs.readdir(cache).catch(() => [])) {
      if (CACHE_NAME.test(file) && file !== keep) await fs.unlink(path.join(cache, file)).catch(() => {});
    }
  }
  async function prepare(asset, signal) {
    await fs.mkdir(cache, {recursive: true, mode: 0o700});
    if (!(await fs.lstat(cache)).isDirectory()) throw failure('INVALID');
    const filename = asset.hash + path.extname(name);
    const file = path.join(cache, filename);
    await clean(filename);
    if (!await matchesFile(file, asset)) {
      const temporary = file + '.' + randomUUID() + '.partial';
      try {
        signal.throwIfAborted();
        await source.download(asset, temporary, signal);
        if (!await matchesFile(temporary, asset)) throw failure('INTEGRITY');
        signal.throwIfAborted();
        await fs.rename(temporary, file);
      } finally { await fs.unlink(temporary).catch(() => {}); }
    }
    await mark(file, platform);
    signal.throwIfAborted();
    return {file, asset};
  }

  async function optIn() {
    const tmp = preference + '.' + randomUUID();
    try {
      await fs.mkdir(directory, {recursive:true, mode:0o700});
      await fs.writeFile(tmp, JSON.stringify({enabled:true}), {flag:'wx', mode:0o600});
      await fs.rename(tmp, preference);
    } catch { throw failure('STORAGE'); }
    finally { await fs.unlink(tmp).catch(() => {}); }
  }

  async function run(enabling, signal) {
    staged = null;
    publish({status: 'checking', available: null, error: null});
    try {
      if (enabling) {
        await optIn();
        signal.throwIfAborted();
        publish({enabled: true});
      }
      const checkSignal = AbortSignal.any([signal, AbortSignal.timeout(30000)]);
      const info = await source.latest(checkSignal);
      signal.throwIfAborted();
      const asset = selectAsset(info, version, name);
      const values = {lastChecked: Date.now()};
      if (!asset) {
        await clean();
        return publish({...values, status: 'current'});
      }
      publish({...values, status: 'downloading', available: asset.tag.slice(1)});
      staged = await prepare(asset, AbortSignal.any([signal, AbortSignal.timeout(10 * 60 * 1000)]));
      return publish({status: 'ready'});
    } catch (err) {
      const code = ['STORAGE','THROTTLED','INTEGRITY','INVALID','OFFLINE'].includes(err.code) ? err.code : 'RETRY';
      return publish({status: 'error', error: code});
    }
  }
  function begin(enabling) {
    if (active) return active;
    if (!name || stopped || disabling || (!enabling && !state.enabled)) return Promise.resolve({...state});
    abort = new AbortController();
    active = run(enabling && !state.enabled, abort.signal).finally(() => { active = null; });
    return active;
  }
  async function initialize() {
    if (!name) return;
    try {
      // Earlier versions used a different opt-in. Only an explicit public
      // update preference enables downloads from this release channel.
      const record = JSON.parse(await fs.readFile(preference, 'utf8'));
      if (record?.enabled === true) publish({enabled: true, status: 'idle'});
    } catch (error) {
      if (error.code !== 'ENOENT') publish({status: 'error', error: 'STORAGE'});
    }
    if (stopped) return;
    const automatic = () => {
      if (state.enabled && !staged && !stopped) void begin(false);
    };
    startup = setTimeout(automatic, 12000);
    interval = setInterval(automatic, 6 * 60 * 60 * 1000);
    startup.unref();
    interval.unref();
  }
  function start() { return loading ??= initialize(); }
  async function enable() { await start(); return begin(true); }
  async function check() { await start(); return begin(false); }
  async function disable() {
    await start();
    if (!name || stopped || disabling) return {...state};
    disabling = true;
    abort?.abort();
    staged = null;
    try {
      await active;
      await fs.rm(preference, {force:true});
      await clean();
      return publish({status: 'disabled', lastChecked: null, enabled: false, available: null, error: null});
    } catch { return publish({status: 'error', error: 'STORAGE', available: null}); }
    finally { disabling = false; }
  }

  async function verifiedFile() {
    const item = staged;
    if (!item || state.status !== 'ready') return null;
    const ok = await matchesFile(item.file, item.asset);
    if (item !== staged || disabling) return null;
    if (ok) return item.file;
    staged = null;
    publish({status: 'error', error: 'INTEGRITY', available: null});
    return null;
  }
  async function openMac() {
    if (platform !== 'darwin') return;
    const file = await verifiedFile();
    if (file && await openPath(file)) publish({status: 'error', error: 'RETRY'});
  }
  async function prepareQuit() {
    stopped = true;
    clearTimeout(startup);
    clearInterval(interval);
    abort?.abort();
    return platform === 'win32' ? verifiedFile() : null;
  }
  return {start, check, enable, disable, openMac, prepareQuit, state: () => ({...state})};
}

module.exports = {createUpdater, selectAsset, launchWindows};
