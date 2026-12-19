'use strict';
// Build on Windows with the MSVC desktop workload and Windows SDK. Nothing is
// compiled on the user's machine, and the helper needs no Node native ABI.
const {spawnSync} = require('node:child_process');
const {join} = require('node:path');
const {mkdirSync} = require('node:fs');

if (process.platform !== 'win32') throw Error('Build Windows Share on a Windows x64 runner.');
const vswhere = join(process.env['ProgramFiles(x86)'], 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
const vs = spawnSync(vswhere, ['-latest', '-products', '*', '-requires',
  'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath', '-utf8'], {encoding:'utf8'});
if (vs.status !== 0 || !vs.stdout.trim()) throw Error('Install Visual Studio Desktop development with C++ including the Windows SDK.');

mkdirSync(join(__dirname, 'out'), {recursive:true});
const devShell = join(vs.stdout.trim(), 'Common7', 'Tools', 'VsDevCmd.bat');
const compile = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c',
  'call "%MIMATI_VS_CMD%" -no_logo -arch=x64 -host_arch=x64 && ' +
  'cl.exe /nologo /std:c++20 /EHsc /utf-8 /MT /O1 /W4 /Foout\\share.obj /Feout\\MimatiShare.exe share.cpp ' +
  '/link /SUBSYSTEM:WINDOWS windowsapp.lib user32.lib gdi32.lib ole32.lib'
], {
  cwd:__dirname, env:{...process.env, MIMATI_VS_CMD:devShell},
  stdio:'inherit', windowsVerbatimArguments:true
});
if (compile.status !== 0) throw Error('Windows Share build failed.');
const test = spawnSync(join(__dirname, 'out', 'MimatiShare.exe'), ['--self-test'], {timeout:20000, stdio:'inherit'});
if (test.status !== 0) throw Error('Windows Share self-test failed.');
console.log('Verified Windows Share payload handling without opening the share sheet.');
