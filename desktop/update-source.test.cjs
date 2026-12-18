'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {createSource} = require('./update-source.cjs');

const asset = {name: 'Curio-Windows-x64-Setup.exe', tag: 'v0.1.5', id: 32, size: 3};
const metadata = {tag_name: asset.tag, assets: [asset]};
const api = 'https://api.github.com/repos/artexmg/curio-desktop/releases/';
async function setup(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'curio-connection-'));
  t.after(() => fs.rm(dir, {recursive: true, force: true}));
  const requests = [];
  let reply = () => Response.json(metadata);
  const source = createSource({
    request: async (url, options) => { requests.push([url, options]); return reply(url, options); }
  });
  return {source, requests, respond: fn => { reply = fn; }, dest: path.join(dir, 'update.exe')};
}

test('updates use only the fixed public release without sign-in or cookies', async t => {
  const f = await setup(t);
  assert.equal(f.requests.length, 0);
  assert.deepEqual(await f.source.latest(), metadata);
  assert.equal(f.requests.length, 1);
  const [url, options] = f.requests[0];
  assert.equal(url, api + 'latest');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'manual');
  assert.deepEqual(options.headers, {Accept: 'application/vnd.github+json', 'User-Agent': 'Curio-Desktop'});
});

test('malformed replies, throttling and provider exceptions give generic errors', async t => {
  const f = await setup(t);
  for (const [status, code, headers] of [[401,'OFFLINE'],[404,'OFFLINE'],
    [403,'THROTTLED',{'retry-after':'60'}],[403,'THROTTLED',{'x-ratelimit-remaining':'0'}],[503,'OFFLINE']]) {
    f.respond(() => new Response('server message', {status, headers}));
    await assert.rejects(f.source.latest(), {code});
  }
  for (const payload of ['not JSON', '{}', ' '.repeat(2 * 1024 * 1024) + JSON.stringify(metadata)]) {
    f.respond(() => new Response(payload));
    await assert.rejects(f.source.latest(), {code:'OFFLINE'});
  }
  f.respond(() => { throw Error('provider details'); });
  await assert.rejects(f.source.latest(), err => err.code === 'OFFLINE' && !err.stack.includes('provider details'));
});

test('asset downloads allow a single direct HTTPS redirect to GitHub release storage', async t => {
  const f = await setup(t);
  const signed = 'https://release-assets.githubusercontent.com/file?signature=example';
  f.respond(url => url === signed ? new Response('abc') : Response.redirect(signed, 302));
  await f.source.download(asset, f.dest);
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests[0][0], api + 'assets/32');
  assert.deepEqual(f.requests[0][1].headers, {Accept:'application/octet-stream', 'User-Agent':'Curio-Desktop'});
  assert.equal(f.requests[1][0], signed);
  assert.equal(f.requests[1][1].headers, undefined);
  for (const [, opts] of f.requests) {
    assert.equal(opts.redirect, 'manual');
    assert.equal(opts.credentials, 'omit');
  }
  await assert.rejects(f.source.download(asset, f.dest), {code: 'STORAGE'});
  assert.equal(await fs.readFile(f.dest, 'utf8'), 'abc');
});

test('bad redirects, aborted requests and size mismatches leave no partial installer', async t => {
  const f = await setup(t);
  for (const location of ['http://release-assets.githubusercontent.com/a', 'https://objects.githubusercontent.com.evil.example/',
    'https://name@release-assets.githubusercontent.com/', 'https://objects.githubusercontent.com:8080/']) {
    const calls = f.requests.length;
    f.respond(() => Response.redirect(location, 302));
    await assert.rejects(f.source.download(asset, f.dest), {code: 'OFFLINE'});
    assert.equal(f.requests.length, calls + 1);
  }
  await assert.rejects(f.source.download(asset, f.dest, AbortSignal.abort()), {code:'OFFLINE'});
  for (const body of ['ab', 'abcd']) {
    f.respond(() => new Response(body));
    await assert.rejects(f.source.download(asset, f.dest), {code:'OFFLINE'});
    await assert.rejects(fs.stat(f.dest), {code: 'ENOENT'});
  }
  f.respond(() => new Response('abc'));
  await f.source.download(asset, f.dest);
  assert.equal(await fs.readFile(f.dest, 'utf8'), 'abc');
});

test('reject invalid asset descriptors without writing or contacting GitHub', async t => {
  const f = await setup(t);
  for (const patch of [{id:0},{id:'17'},{name:'other.exe'},{tag:'../../other'},{size:2**30},{size:-1}]) {
    await assert.rejects(f.source.download({...asset,...patch}, f.dest));
  }
  await assert.rejects(f.source.download(asset, 'relative.exe'));
  assert.equal(f.requests.length, 0);
  await assert.rejects(fs.stat(f.dest), {code: 'ENOENT'});
});
