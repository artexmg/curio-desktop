'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {PassThrough} = require('node:stream');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {createSharing, validateShareFile} = require('./share-system.cjs');

const win = {isDestroyed: () => false};
const page = '<!doctype html><title>Selected collection</title>';
const json = '{"version":1,"collections":[],"items":[]}';

async function fixture(t, options = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'mimati-handoff-'));
  const menus = [], drafts = [];
  class ShareMenu {
    constructor(item) { this.item = item; }
    popup({window, callback}) {
      assert.equal(window, win);
      this.closePopup = callback;
      menus.push(this);
    }
  }
  const shell = {openExternal: async url => drafts.push(url)};
  const share = createSharing({directory, platform:'darwin', ShareMenu, shell, ...options});
  t.after(async () => {
    await share.dispose();
    await fs.rm(directory, {recursive:true, force:true});
  });
  return {share, menus, drafts, directory};
}

test('Mac picker passes links as URLs and message drafts as text, never renderer-provided paths', async t => {
  const {share, menus, drafts} = await fixture(t);
  const url = 'https://example.org/watch?x=y&clip=3#poster';
  assert.deepEqual(await share.native(win, {format:'url', content:url, filePaths:['secret']}), {opened:true});
  assert.deepEqual(menus[0].item, {urls:[url]});
  await assert.rejects(share.native(win, {format:'url', content:url}));
  menus[0].closePopup();
  await share.compose(win, {service:'sms', text:url});
  assert.deepEqual(menus[1].item, {texts:[url]});
  assert.deepEqual(drafts, []);
});

test('temporary files contain only chosen bytes and linger for the destination, then disappear on quit', async t => {
  const {share, menus, directory} = await fixture(t);
  for (const [format, content] of [['html',page], ['json',json]]) {
    await share.native(win, {format, content, path:'/etc/passwd'});
    const menu = menus.at(-1);
    menu.closePopup();
    const [file] = menu.item.filePaths;
    assert.equal(path.dirname(path.dirname(file)), path.join(directory, 'share-drafts'));
    assert.equal(path.basename(file), 'Mimati-share.' + format);
    assert.equal(await fs.readFile(file,'utf8'), content);
    if (process.platform !== 'win32') assert.equal((await fs.stat(file)).mode & 0o077, 0);
  }
  await share.dispose();
  assert.deepEqual(await fs.readdir(path.join(directory, 'share-drafts')), []);
});

test('invalid URLs, file types and oversized text never open a menu', async t => {
  const {share, menus} = await fixture(t);
  for (const [format, content] of [
    ['url','file:///secret'], ['url','https://user:pass@example.org'], ['url','javascript:alert(1)'],
    ['file','private.txt'], ['../html',page], ['json','{}'], ['html',''], ['text','x\0y'],
    ['text','é'.repeat(524289)]
  ]) await assert.rejects(share.native(win, {format, content}));
  assert.deepEqual(menus, []);
  assert.throws(() => validateShareFile('json', '{}'));
  assert.throws(() => validateShareFile('html', '<script>run()</script>'));
});

test('composers only open recipient-free, encoded drafts and reject oversized text without truncation', async t => {
  const {share, drafts} = await fixture(t);
  const text = 'Café\nhttps://example.org/share/?x=1&bcc=person#id';
  for (const service of ['mail','whatsapp']) {
    await share.compose(win, {service, text, to:'ignored@example.org'});
  }
  for (const service of ['file','mailto','https','__proto__']) {
    await assert.rejects(share.compose(win, {service, text}));
  }
  await assert.rejects(share.compose(win, {service:'mail', text:'%'.repeat(601)}));
  assert.deepEqual(drafts, ['mailto:?body=', 'whatsapp://send?text='].map(prefix => prefix + encodeURIComponent(text)));
});

function fakeHelper(launches, response) {
  return (file, args, options) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stdin = new PassThrough();
    child.kill = () => { child.killed = true; child.emit('close', 1); };
    child.stdin.once('data', chunk => {
      launches.push({file, args, options, payload:chunk.toString()});
      response(child);
    });
    return child;
  };
}

test('Windows helper only gets a mode on the command line and must signal presentation before success', async t => {
  const launches = [], children = [];
  const launch = fakeHelper(launches, child => {
    children.push(child);
    child.stdout.write('op');
    child.stdout.write('ened\r\n');
  });
  const helper = path.join(os.tmpdir(), 'MimatiShare.exe');
  const {share} = await fixture(t, {platform:'win32', helper, launch});
  for (const [format, content] of [['text','Private ñ & "$"'], ['url','https://example.org/'], ['html',page]]) {
    assert.deepEqual(await share.native(win, {format, content}), {opened:true});
    const job = launches.at(-1);
    assert.equal(job.file,helper);
    assert.equal(job.options.shell,false);
    assert.deepEqual(job.args, [format === 'html' ? '--file' : '--' + format]);
    if (format === 'html') assert.equal(await fs.readFile(job.payload, 'utf8'), content);
    else assert.equal(job.payload, content);
    children.at(-1).emit('close', 0);
  }
});

test('failed Windows starts clean private copies immediately and never include sensitive details in errors', async t => {
  const launches = [];
  const launch = fakeHelper(launches, child => child.emit('close', 1));
  const {share} = await fixture(t, {platform:'win32', launch});
  await assert.rejects(share.native(win, {format:'html', content:page}), /Sharing is unavailable/);
  await assert.rejects(fs.stat(launches[0].payload), {code:'ENOENT'});
  const missing = await fixture(t, {platform:'win32', helper:path.join(launches[0].payload, 'unavailable.exe')});
  await assert.rejects(missing.share.native(win, {format:'text', content:'Sample'}), /Sharing is unavailable/);
});
