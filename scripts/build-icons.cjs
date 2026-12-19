'use strict';
// Run node scripts/build-icons.cjs with Inkscape on PATH after changing icon.svg.
// The application and clippers use the primary Colibrí mark even if the reader uses Amate.
const {execFileSync} = require('node:child_process');
const {writeFileSync} = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const write = (name, data) => writeFileSync(path.join(root, name), data);
const raster = new Map();
const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
for (const size of sizes) {
  const png = execFileSync('inkscape', [
    path.join(root, 'dist/assets/icon.svg'), '--export-type=png',
    '--export-filename=-', '--export-width=' + size,
  ], {stdio: ['ignore', 'pipe', 'pipe']});
  if (png.toString('ascii', 1, 4) !== 'PNG' || png.readUInt32BE(16) !== size || png.readUInt32BE(20) !== size) {
    throw new Error('Invalid PNG rendition for ' + size);
  }
  raster.set(size, png);
}

for (const size of sizes.filter(s => s <= 128)) write('extension-preview/icons/' + size + '.png', raster.get(size));
write('extension/icon.png', raster.get(128));
write('dist/assets/icon.png', raster.get(512));

// Windows ICO. Each directory entry points to a PNG payload. A zero dimension means 256.
const windows = sizes.filter(s => s <= 256);
const directory = Buffer.alloc(6 + windows.length * 16);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(windows.length, 4);
let offset = directory.length;
windows.forEach((size, i) => {
  const start = 6 + 16 * i;
  directory[start] = directory[start + 1] = size % 256;
  directory.writeUInt16LE(1, start + 4);
  directory.writeUInt16LE(32, start + 6);
  directory.writeUInt32LE(raster.get(size).length, start + 8);
  directory.writeUInt32LE(offset, start + 12);
  offset += raster.get(size).length;
});
write('desktop/icon.ico', Buffer.concat([directory, ...windows.map(size => raster.get(size))]));

// macOS ICNS. Retain the existing regular and Retina representations and table of contents.
function chunk(type, data) {
  const header = Buffer.alloc(8);
  header.write(type);
  header.writeUInt32BE(data.length + 8, 4);
  return Buffer.concat([header, data]);
}
const mac = {ic07: 128, ic08: 256, ic09: 512, ic10: 1024, ic11: 32, ic12: 64, ic13: 256, ic14: 512};
const icons = Object.entries(mac).map(([type, size]) => chunk(type, raster.get(size)));
const toc = chunk('TOC ', Buffer.concat(icons.map(icon => icon.subarray(0, 8))));
write('desktop/icon.icns', chunk('icns', Buffer.concat([toc, ...icons])));
