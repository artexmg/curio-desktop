'use strict';
const dns = require('node:dns/promises');
const net = require('node:net');
const http = require('node:http');
const https = require('node:https');
const { httpUrl } = require('./library.cjs');

function publicAddress(address) {
  const clean = address.replace(/^\[|\]$/g, '');
  const family = net.isIP(clean);
  if (family === 4) {
    const [a, b, c] = clean.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 192 && b === 0) || (a === 192 && b === 88 && c === 99) || (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113));
  }
  if (family === 6) {
    const lower = clean.toLowerCase();
    // Only global unicast. Excludes loopback, mapped IPv4, local, multicast and transition ranges.
    const segments = lower.split(':');
    return /^[23][0-9a-f]{3}:/.test(lower) && !(segments[0] === '2001' && (parseInt(segments[1] || '0', 16) < 0x200 || parseInt(segments[1], 16) === 0xdb8)) && !lower.startsWith('2002:') && !lower.startsWith('3fff:');
  }
  return false;
}
function withSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}
async function publicTarget(raw, signal) {
  const url = httpUrl(raw);
  if (url.port && !['80', '443'].includes(url.port)) throw new Error('Metadata previews support standard web ports only.');
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) throw new Error('Local network addresses are not supported for previews.');
  const records = net.isIP(hostname) ? [{ address: hostname, family: net.isIP(hostname) }] : await withSignal(dns.lookup(hostname, { all: true, verbatim: true }), signal);
  if (!records.length || records.some(record => !publicAddress(record.address))) throw new Error('Private or reserved network addresses are not supported for previews.');
  return { url, records };
}
async function fetchResource(raw, kind, signal, redirects = 0) {
  if (redirects > 4) throw new Error('Too many redirects.');
  const { url, records } = await publicTarget(raw, signal);
  const transport = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = transport.request(url, {
      method: 'GET', agent: false, signal,
      headers: { 'User-Agent': 'Mimati/0.1 (personal bookmark preview)', Accept: kind === 'image' ? 'image/png,image/jpeg,image/webp,image/gif' : 'text/html,application/xhtml+xml', 'Accept-Encoding': 'identity' },
      lookup(hostname, options, callback) {
        const record = records.find(record => !options.family || record.family === options.family) || records[0];
        if (options.all) callback(null, [record]); else callback(null, record.address, record.family);
      }
    }, response => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location) {
        response.destroy();
        let destination;
        try { destination = new URL(response.headers.location, url).href; } catch (error) { reject(error); return; }
        fetchResource(destination, kind, signal, redirects + 1).then(resolve, reject);
        return;
      }
      if (response.statusCode < 200 || response.statusCode >= 300) { response.destroy(); reject(new Error('This site did not allow a preview.')); return; }
      const mime = (response.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const allowedMime = kind === 'image' ? /^image\/(?:png|jpeg|webp|gif)$/ : /^(?:text\/html|application\/xhtml\+xml)$/;
      if (!allowedMime.test(mime)) { response.destroy(); reject(new Error('This link is not a supported preview type.')); return; }
      const chunks = [];
      let total = 0;
      response.on('data', chunk => {
        total += chunk.length;
        if (total > (kind === 'image' ? 6 : 2) * 1024 * 1024) { req.destroy(new Error('Content is too large for a preview.')); return; }
        chunks.push(chunk);
      });
      response.on('end', () => resolve({ data: Buffer.concat(chunks), mime, url: url.href }));
      response.on('error', reject);
    });
    req.setTimeout(10000, () => req.destroy(new Error('The website took too long to respond.')));
    req.on('error', reject);
    req.end();
  });
}
function decode(value) {
  return String(value || '').replace(/&#(x[0-9a-f]+|[0-9]+);|&(amp|quot|apos|lt|gt|nbsp);/gi, (match, numeric, named) => {
    if (numeric) { const number = numeric[0].toLowerCase() === 'x' ? parseInt(numeric.slice(1), 16) : Number(numeric); return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : ''; }
    return { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' }[named.toLowerCase()];
  }).replace(/\s+/g, ' ').trim();
}
function parseMetadata(html, source) {
  const metadata = new Map();
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attributes = {};
    for (const attr of match[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) attributes[attr[1].toLowerCase()] = decode(attr[2] ?? attr[3] ?? attr[4]);
    const key = (attributes.property || attributes.name || '').toLowerCase();
    if (key && attributes.content && !metadata.has(key)) metadata.set(key, attributes.content);
  }
  const url = httpUrl(source);
  let cover = '';
  try {
    const value = metadata.get('og:image') || metadata.get('twitter:image');
    if (value) cover = httpUrl(new URL(value, url).href).href;
  } catch { /* No usable preview image. */ }
  return {
    url: url.href,
    title: (metadata.get('og:title') || metadata.get('twitter:title') || decode(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]) || url.hostname).slice(0, 500),
    description: (metadata.get('og:description') || metadata.get('description') || metadata.get('twitter:description') || '').slice(0, 5000),
    siteName: (metadata.get('og:site_name') || url.hostname).slice(0, 500),
    cover, image: cover
  };
}
function imageData(cover) {
  return `data:${cover.mime};base64,${cover.data.toString('base64')}`;
}
async function pageMetadata(raw, signal, fetch = fetchResource) {
  const response = await fetch(raw, 'html', signal);
  const result = parseMetadata(response.data.toString('utf8'), response.url);
  if (result.cover) {
    try {
      result.cover = imageData(await fetch(result.cover, 'image', signal));
      result.image = result.cover;
    } catch { result.cover = ''; result.image = ''; }
  }
  return result;
}
async function getMetadata(raw) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error('The preview request timed out.')), 15000);
  timeout.unref();
  try {
    return await pageMetadata(raw, controller.signal);
  } finally {
    clearTimeout(timeout);
  }
}
// A saved online cover needs just the image. Looking up a page without a
// saved cover is a separate, explicit action in the share dialog.
async function getSharePreview(raw, cover, fetch = fetchResource) {
  const signal = AbortSignal.timeout(9000);
  const page = httpUrl(raw);
  if (cover) {
    const url = httpUrl(cover);
    if (url.protocol !== 'https:') throw Error('Use an HTTPS cover.');
    return imageData(await fetch(url.href, 'image', signal));
  }
  if (/\.(?:png|jpe?g|webp|gif)$/i.test(page.pathname)) {
    return imageData(await fetch(page.href, 'image', signal));
  }
  return (await pageMetadata(page.href, signal, fetch)).cover;
}
module.exports = { publicAddress, publicTarget, parseMetadata, getMetadata, getSharePreview, withSignal };
