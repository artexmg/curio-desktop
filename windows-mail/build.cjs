'use strict';
const {spawnSync} = require('node:child_process');
const {mkdirSync} = require('node:fs');
const {join} = require('node:path');

if (process.platform !== 'win32') throw Error('Build Mimati Mail on a Windows x64 runner.');
// Use the in-box .NET Framework compiler. No Office install is needed to build or test.
const compiler = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
const executable = join(__dirname, 'out', 'MimatiMail.exe');
mkdirSync(join(__dirname, 'out'), {recursive:true});
const compile = spawnSync(compiler, [
  '/nologo', '/target:exe', '/platform:x64', '/optimize+', '/out:' + executable,
  '/reference:Microsoft.CSharp.dll', '/reference:System.Web.Extensions.dll', 'Mail.cs'
], {cwd:__dirname, stdio:'inherit'});
if (compile.status !== 0) throw Error('Mimati Mail build failed.');
const test = spawnSync(executable, ['--self-test'], {timeout:20000, stdio:'inherit'});
if (test.status !== 0) throw Error('Mimati Mail self-test failed.');
console.log('Verified the Mimati draft and attachment without opening Outlook.');
