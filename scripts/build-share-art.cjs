'use strict';
// Run node scripts/build-share-art.cjs after changing a built-in cover.
const fs = require('node:fs');
const path = require('node:path');
const dist = path.resolve(__dirname, '../dist');
const output = path.join(dist, 'share-art.js');
const names = ['code', 'design', 'film', 'music', 'recipe', 'research'];

function bundle() {
  const rows = names.map(name => {
    const svg = fs.readFileSync(path.join(dist, 'assets', name + '.svg'), 'utf8').trim();
    const body = svg.match(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 900 540" fill="none">([\s\S]*)<\/svg>$/)?.[1];
    if (!body || /<(?!\/?(?:defs|g|linearGradient|stop|clipPath|rect|circle|path|ellipse)\b)|\b(?:href|style|on\w+)\s*=|url\((?!#[a-z]+\))/i.test(body)) {
      throw Error('Check the artwork before embedding ' + name);
    }
    const markup = body.trim().replace(/>\s+</g, '><');
    return '    ' + name + ': ' + JSON.stringify(markup) + ',';
  });
  const script = fs.readFileSync(output, 'utf8').replaceAll('\r\n', '\n');
  return script.replace(/(\/\/ BEGIN bundled artwork\n)[\s\S]*?(    \/\/ END bundled artwork)/,
    (_, start, end) => start + rows.join('\n') + '\n' + end);
}
if (require.main === module) fs.writeFileSync(output, bundle());
module.exports = {bundle};
