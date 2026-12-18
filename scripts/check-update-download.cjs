'use strict';
// Exercise the shipped updater without starting a program. The Windows app
// only requests metadata. This test also verifies the ZIP separately.
const fs = require('node:fs/promises');
const {createReadStream} = require('node:fs');
const {createHash} = require('node:crypto');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {createSource} = require('../desktop/update-source.cjs');
const {createUpdater, selectAsset} = require('../desktop/updater.cjs');
const {version} = require('../package.json');

async function main() {
  assert.ok(['win32','darwin'].includes(process.platform), 'Use a supported desktop platform');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'curio-release-check-'));
  try {
    const source = createSource();
    let verified, release, downloads = 0;
    const updater = createUpdater({source:{
      latest: async signal => (release = await source.latest(signal)),
      download: (...args) => { downloads++; return source.download(...args); }
    }, directory, version: '0.0.0',
      openPath: async file => { verified = file; return ''; }});
    const state = await updater.enable();
    assert.equal(state.status, process.platform === 'win32' ? 'available' : 'ready', 'Release check failed: ' + state.error);
    assert.equal(state.available, version);
    assert.ok(!release.assets.some(asset => /\.exe$/i.test(asset.name)), 'Older Windows versions must never be offered a setup executable');
    if (process.platform === 'darwin') {
      await updater.openMac();
      assert.equal(downloads, 1);
      assert.ok(verified && (await fs.stat(verified)).size > 0);
    } else {
      assert.equal(downloads, 0);
      assert.deepEqual(await fs.readdir(directory), ['update-source.json']);
      const asset = selectAsset(release, '0.0.0', 'Curio-Windows-x64.zip');
      const file = path.join(directory, asset.name);
      await source.download(asset, file, AbortSignal.timeout(180000));
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(file)) hash.update(chunk);
      assert.equal(hash.digest('hex'), asset.hash);
    }
    assert.equal(updater.prepareQuit(), null);
    console.log('Verified public release ' + state.available + ' on ' + process.platform);
  } finally { await fs.rm(directory, {recursive: true, force: true}); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
