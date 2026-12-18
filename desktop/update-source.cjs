'use strict';
// The main process requests public releases from a fixed repository. The
// renderer never provides a download URL or receives a signed CDN URL.
const fs = require('node:fs/promises');
const path = require('node:path');

const api = 'https://api.github.com/repos/artexmg/curio-desktop/releases/';
const assets = new Set(['Curio-Windows-x64-Setup.exe', 'Curio-Mac-Apple-Silicon.dmg']);
const cdn = new Set(['release-assets.githubusercontent.com', 'objects.githubusercontent.com', 'github-releases.githubusercontent.com']);
class SourceError extends Error {
  constructor(code) { super('Curio update source: ' + code); this.code = code; }
}
function fail(code) { throw new SourceError(code); }
async function guard(code, fn) {
  try { return await fn(); } catch (e) { if (e instanceof SourceError) throw e; fail(code); }
}

function createSource({request = globalThis.fetch} = {}) {
  async function read(id, signal, consume) {
    return guard('OFFLINE', async () => {
      signal?.throwIfAborted();
      const options = {redirect: 'manual', credentials: 'omit', signal};
      const endpoint = id ? 'assets/' + id : 'latest';
      let response = await request(api + endpoint, {...options, headers: {
        Accept: id ? 'application/octet-stream' : 'application/vnd.github+json',
        'User-Agent': 'Curio-Desktop'
      }});
      if (id && response.status === 302) {
        await response.body?.cancel();
        const location = new URL(response.headers.get('location'));
        if (location.protocol !== 'https:' || !cdn.has(location.hostname) ||
            location.port || location.username || location.password) fail('OFFLINE');
        response = await request(location.href, options);
      }
      if (response.status !== 200) {
        await response.body?.cancel();
        if (response.headers.has('retry-after') || response.headers.get('x-ratelimit-remaining') === '0') fail('THROTTLED');
        fail('OFFLINE');
      }
      return consume(response.body);
    });
  }

  function latest(signal) {
    return read(null, signal, async stream => {
      const chunks = [];
      let size = 0;
      for await (const chunk of stream) {
        size += chunk.length;
        if (size > 2 * 1024 * 1024) fail('OFFLINE');
        chunks.push(chunk);
      }
      const release = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (typeof release?.tag_name !== 'string' || !Array.isArray(release.assets)) fail('OFFLINE');
      return release;
    });
  }

  async function download(asset, destination, signal) {
    const {id, name, tag, size} = asset;
    if (!assets.has(name) || !/^v\d+\.\d+\.\d+$/.test(tag) || !Number.isSafeInteger(id) || id <= 0 ||
        !Number.isSafeInteger(size) || size <= 0 || size > 512 * 1024 ** 2 || !path.isAbsolute(destination)) fail('OFFLINE');
    const handle = await guard('STORAGE', () => fs.open(destination, 'wx', 0o600));
    let received = 0;
    try {
      await read(id, signal, async stream => {
        for await (const chunk of stream) {
          received += chunk.length;
          if (received > size || signal?.aborted) fail('OFFLINE');
          await guard('STORAGE', () => handle.writeFile(chunk));
        }
      });
      if (received !== size || signal?.aborted) fail('OFFLINE');
      await guard('STORAGE', () => handle.close());
    } catch (e) {
      await handle.close().catch(() => {});
      await fs.unlink(destination).catch(() => {});
      throw e;
    }
  }
  return {download, latest};
}

module.exports = {createSource};
