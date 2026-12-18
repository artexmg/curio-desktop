'use strict';
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
let count = 0;
for (const directory of ['desktop', 'dist']) {
  function walk(folder) {
    for (const file of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, file.name);
      if (file.isDirectory()) walk(full);
      else if (/\.(?:js|cjs|mjs)$/.test(file.name)) {
        const result = spawnSync(process.execPath, ['--check', full], { stdio: 'inherit' });
        if (result.status) process.exit(result.status);
        count++;
      }
    }
  }
  walk(path.join(root, directory));
}
if (!fs.existsSync(path.join(root, 'dist/index.html'))) throw new Error('dist/index.html is missing.');
console.log(`Syntax checked ${count} JavaScript files. Frontend entry exists.`);
