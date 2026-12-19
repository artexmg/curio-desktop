'use strict';
const {spawnSync} = require('node:child_process');
const {mkdirSync} = require('node:fs');
const {join} = require('node:path');

if (process.platform !== 'darwin') throw Error('Build Mimati Mail on an Apple silicon Mac.');
const helper = join(__dirname, 'out', 'MimatiMail');
mkdirSync(join(__dirname, 'out'), {recursive:true});

function run(command, args, timeout = 120000) {
  const result = spawnSync(command, args, {cwd:__dirname, stdio:'inherit', timeout});
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`Mimati Mail build or test failed at ${command}.`);
}

run('xcrun', ['--sdk', 'macosx', 'swiftc', '-swift-version', '5', '-parse-as-library',
  '-target', 'arm64-apple-macos13.0', '-O', '-framework', 'AppKit', 'MimatiMail.swift', '-o', helper]);
run('codesign', ['--force', '--sign', '-', '--options', 'runtime', '--timestamp=none', helper]);
run(helper, ['--self-test'], 20000);
console.log('Verified Mac email formatting, links and attachment without launching a mail client.');
