import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDraft } from '../extension-preview/capture.mjs';
import { parseCapture } from '../desktop/library.cjs';

const page = { url: 'https://example.org/watch?x=1&y=2#t=33', title: 'La Bohème — 🎻' };
const read = name => readFileSync(new URL('../extension-preview/' + name, import.meta.url));

test('the actual desktop parser receives the original address, title and selected text', () => {
  const selectionText = 'Mercè! 🎶\nA + B = C & x < 5 #2';
  assert.deepEqual(parseCapture(makeDraft(page).deepLink), { ...page, why: '', notes: '' });
  const quote = makeDraft(page, {menuItemId: 'selection', selectionText});
  assert.deepEqual(parseCapture(quote.deepLink), { ...page, why: '', notes: selectionText });
  const link = makeDraft(page, {menuItemId: 'link', linkUrl: 'https://other.org/page'});
  assert.deepEqual(parseCapture(link.deepLink), {
    url: 'https://other.org/page', title:'other.org', why:'', notes: ''
  });
});

test('bad schemes, missing data, credentials, and long clippings cannot open a draft', () => {
  for (const url of ['file:///secret', 'chrome://settings', 'edge://extensions', 'javascript:1',
                    'https://user:secret@domain.test', '', undefined]) {
    assert.throws(() => makeDraft({url}));
    assert.throws(() => makeDraft(page, {menuItemId:'link', linkUrl:url}));
  }
  for (const selectionText of ['', 'a'.repeat(6100), '🎶'.repeat(2300)]) {
    assert.throws(() => makeDraft(page, {menuItemId:'selection', selectionText}));
  }
});

test('registered action, menus, temporary handoff, desktop launch and failure recovery', async () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.deepEqual(manifest.permissions, ['activeTab', 'contextMenus']);
  assert.equal(manifest.action.default_popup, undefined);
  assert.ok(manifest.commands._execute_action);
  for (const [size, icon] of Object.entries({...manifest.icons, ...manifest.action.default_icon})) {
    assert.equal(read(icon).readUInt32BE(16), Number(size));
  }
  const events = {}, menus = [], calls = [], badges = [];
  const on = key => ({addListener: fn => {events[key] = fn;}});
  globalThis.chrome = {
    runtime: {id: 'curio', getURL: p => 'chrome-extension://curio/' + p,
      onInstalled: on('install'), onMessage: on('message')},
    contextMenus: {removeAll: cb => cb(), create: m => menus.push(m), onClicked: on('right')},
    action: {onClicked: on('click'), setBadgeText: ({text}) => badges.push(text), setTitle: () => {}},
    tabs: {create: async settings => calls.push(settings)}
  };
  await import('../extension-preview/worker.js');
  events.install();
  assert.deepEqual(menus.map(m => m.id), ['page', 'link', 'selection']);
  await events.click(page);
  await events.right({menuItemId:'selection', selectionText:'a private quote'}, page);
  assert.equal(calls.length, 2);
  assert.notEqual(calls[0].url, calls[1].url);
  assert.ok(calls.every(c => /^chrome-extension:\/\/curio\/open\.html#[a-f0-9-]+$/.test(c.url)));
  const {url} = calls[1];
  const message = {type:'draft', ticket: new URL(url).hash.slice(1)};
  const sender = {id: 'curio', url, frameId:0};
  events.message(message, {...sender,id:'not-curio'}, () => assert.fail('untrusted access'));
  events.message(message, {...sender,url:'https://example.org/'}, () => assert.fail('external access'));
  const elements = new Map();
  let opened;
  globalThis.document = {getElementById(id) {
    if (!elements.has(id)) elements.set(id,{ addEventListener() {}, click() {opened = this.href;} });
    return elements.get(id);
  }};
  globalThis.history = {replaceState() {}};
  globalThis.location = new URL(url);
  chrome.runtime.sendMessage = data => new Promise(resolve => events.message(data, sender, resolve));
  await import('../extension-preview/open.js');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(parseCapture(opened).notes, 'a private quote');
  assert.equal(await chrome.runtime.sendMessage(message), null);
  chrome.tabs.create = async () => { throw new Error('no windows'); };
  await events.click(page);
  assert.equal(badges.at(-1), '!');
});
