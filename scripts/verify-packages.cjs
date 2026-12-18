'use strict';
// Check that distributable archives include the exact final frontend and desktop code.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');

function extractAsar(archive, destination) {
  const python = process.env.CODEX_PRIMARY_RUNTIME_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  const result = spawnSync(python, ['-c', 'import zipfile,sys,re\nwith zipfile.ZipFile(sys.argv[1]) as z:\n names=[n for n in z.namelist() if re.search(r"(?:^|/)resources/app\\.asar$",n,re.I)]\n if len(names)!=1: raise ValueError("Expected exactly one app.asar")\n data=z.read(names[0])\n with open(sys.argv[2],"wb") as f: f.write(data)\n print(names[0])', archive, destination], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || result.error?.message || 'Archive extraction failed.');
  return result.stdout.trim();
}
function sourceFiles(dir) {
  const result = [];
  for (const item of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const name = dir + '/' + item.name;
    if (item.isDirectory()) result.push(...sourceFiles(name));
    else result.push(name);
  }
  return result;
}
async function sha256(file) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
(async () => {
  const asar = await import('@electron/asar');
  const artifacts = process.argv.slice(2);
  if (!artifacts.length) throw new Error('Pass one or more desktop ZIP paths.');
  const files = [...sourceFiles('dist'), ...sourceFiles('desktop').filter(name => name.endsWith('.cjs') && !name.endsWith('.test.cjs')), 'package.json'];
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'curio-package-check-'));
  try {
    const results = [];
    for (const archive of artifacts) {
      const absolute = path.resolve(archive);
      const extracted = path.join(dir, path.basename(absolute) + '.asar');
      const entry = await extractAsar(absolute, extracted);
      for (const file of files) {
        const expected = await fsp.readFile(path.join(root, file));
        // ASAR walks nested directories using the host's path separator.
        const actual = asar.extractFile(extracted, path.normalize(file));
        if (file === 'package.json') {
          // electron-builder intentionally strips development/build configuration.
          const sourcePackage = JSON.parse(expected.toString());
          const packagedPackage = JSON.parse(actual.toString());
          for (const key of ['name', 'version', 'description', 'author', 'license', 'main']) {
            if (sourcePackage[key] !== packagedPackage[key]) throw new Error(`${archive}: packaged package.json ${key} differs from source.`);
          }
        } else if (!expected.equals(actual)) throw new Error(`${archive}: packaged ${file} differs from current source.`);
      }
      results.push({ archive: absolute, bytes: (await fsp.stat(absolute)).size, sha256: await sha256(absolute), asarEntry: entry, sourceFilesMatched: files.length, frontendSha256: await sha256(path.join(root, 'dist/app.js')), desktopMainSha256: await sha256(path.join(root, 'desktop/main.cjs')), desktopMetadataSha256: await sha256(path.join(root, 'desktop/metadata.cjs')) });
    }
    console.log(JSON.stringify(results, null, 2));
  } finally { await fsp.rm(dir, { recursive: true, force: true }); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
