'use strict';
// Run on Mac or Windows after publishing the first release. Exercise the
// normal public download and integrity checks without launching an installer.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {createSource} = require('../desktop/update-source.cjs');
const {createUpdater} = require('../desktop/updater.cjs');

async function main() {
  assert.ok(['win32','darwin'].includes(process.platform), 'Use a supported desktop platform');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'curio-release-check-'));
  try {
    const source = createSource();
    let verified;
    const updater = createUpdater({source, directory, version: '0.0.0',
      openPath: async file => { verified = file; return ''; }});
    const state = await updater.enable();
    assert.equal(state.status, 'ready', 'Release download failed: ' + state.error);
    if (process.platform === 'darwin') await updater.openMac();
    const onQuit = await updater.prepareQuit();
    if (process.platform === 'win32') verified = onQuit;
    else assert.equal(onQuit, null);
    assert.ok(verified && (await fs.stat(verified)).size > 0);
    console.log('Verified public release ' + state.available + ' on ' + process.platform);
  } finally { await fs.rm(directory, {recursive: true, force: true}); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
