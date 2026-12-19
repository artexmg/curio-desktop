'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {PassThrough} = require('node:stream');
const {setTimeout:delay} = require('node:timers/promises');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {createSharing, validateShareFile} = require('./share-system.cjs');

const win = {isDestroyed: () => false};
const page = '<!doctype html><title>Selected collection</title>';
const json = '{"version":1,"collections":[],"items":[]}';
const dragIcon = {isEmpty: () => false};
const output = {format:'html', content:page, title:'Boleros'};

async function fixture(t, options = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'mimati-handoff-'));
  const menus = [];
  class ShareMenu {
    constructor(item) { this.item = item; }
    popup({window, callback}) {
      assert.equal(window, win);
      this.closePopup = callback;
      menus.push(this);
    }
  }
  const share = createSharing({directory, platform:'darwin', ShareMenu, ...options});
  t.after(async () => {
    await share.dispose();
    await fs.rm(directory, {recursive:true, force:true});
  });
  return {share, menus, directory};
}

test('Mac receives one named HTML attachment and no accompanying links or text', async t => {
  const {share, menus, directory} = await fixture(t);
  const output = {format:'html', content:page, title:'Boleros for a Rainy Sunday', filePaths:['secret']};
  assert.deepEqual(await share.native(win, output), {opened:true});
  const [file] = menus[0].item.filePaths;
  assert.deepEqual(menus[0].item, {filePaths:[file]});
  assert.equal(path.dirname(path.dirname(file)), path.join(directory, 'share-drafts'));
  assert.equal(path.basename(file), 'Boleros for a Rainy Sunday.html');
  assert.equal(await fs.readFile(file,'utf8'), page);
  if (process.platform !== 'win32') assert.equal((await fs.stat(file)).mode & 0o077, 0);
  await assert.rejects(share.native(win, output));
  menus[0].closePopup();
  // Apps sometimes read the file only after the picker has dismissed.
  assert.equal(await fs.readFile(file,'utf8'), page);
  await share.native(win, output);
  assert.notEqual(menus[1].item.filePaths[0], file);
  await share.dispose();
  assert.deepEqual(await fs.readdir(path.join(directory, 'share-drafts')), []);
});

test('collection titles cannot supply paths, hidden names or reserved Windows filenames', async t => {
  const {share, menus, directory} = await fixture(t);
  for (const [title, filename] of [
    ['../..\\Boleros: ¿Sí?*', 'Boleros ¿Sí.html'],
    ['Colibrí.HTML', 'Colibrí.html'],
    ['.aux.txt', 'Mimati-share.html'],
    ['CON', 'Mimati-share.html'],
    ['.\u202e\u0000..', 'Mimati-share.html'],
    ['日'.repeat(250), '日'.repeat(80) + '.html'],
    [null, 'Mimati-share.html']
  ]) {
    await share.native(win, {format:'html', content:page, title});
    const menu = menus.at(-1);
    const [file] = menu.item.filePaths;
    assert.equal(path.dirname(path.dirname(file)), path.join(directory, 'share-drafts'));
    assert.equal(path.basename(file), filename);
    menu.closePopup();
  }
});

test('a restart cleans named pages and legacy attachments left in the private draft directory', async t => {
  const {share, directory} = await fixture(t);
  await share.native(win, {format:'html', content:page, title:'Colibrí'});
  const drafts = path.join(directory, 'share-drafts');
  const legacy = path.join(drafts, 'draft-123ABC');
  await fs.mkdir(legacy);
  await fs.writeFile(path.join(legacy, 'Mimati-share.json'), json);
  await fs.writeFile(path.join(drafts, 'personal.html'), 'unrelated');
  const restarted = createSharing({directory, platform:'darwin', ShareMenu:class {
    popup({callback}) { callback(); }
  }});
  await restarted.native(win, {format:'html', content:page, title:'Later'});
  await restarted.dispose();
  assert.deepEqual(await fs.readdir(drafts), ['personal.html']);
});

test('non-HTML formats and invalid pages never open a menu', async t => {
  const {share, menus} = await fixture(t);
  for (const [format, content] of [
    ['url','https://example.org/'], ['text','Hello'], ['json',json],
    ['file','private.txt'], ['../html',page], ['html',''], ['html',json],
    ['html',null], ['html','<script>run()</script>']
  ]) {
    await assert.rejects(share.native(win, {format, content}));
    assert.throws(() => validateShareFile(format, content));
  }
  assert.deepEqual(menus, []);
  assert.equal(share.compose, undefined);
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
  assert.deepEqual(await share.native(win, {format:'html', content:page, title:'Colibrí & Amate'}), {opened:true});
  const job = launches.at(-1);
  assert.equal(job.file,helper);
  assert.equal(job.options.shell,false);
  assert.deepEqual(job.args, ['--file']);
  assert.equal(path.basename(job.payload), 'Colibrí & Amate.html');
  assert.equal(await fs.readFile(job.payload, 'utf8'), page);
  children.at(-1).emit('close', 0);
});

test('failed Windows starts clean private copies immediately and never include sensitive details in errors', async t => {
  const launches = [];
  const launch = fakeHelper(launches, child => child.emit('close', 1));
  const {share} = await fixture(t, {platform:'win32', launch});
  await assert.rejects(share.native(win, {format:'html', content:page}), /Sharing is unavailable/);
  await assert.rejects(fs.stat(launches[0].payload), {code:'ENOENT'});
  const missing = await fixture(t, {platform:'win32', helper:path.join(launches[0].payload, 'unavailable.exe')});
  await assert.rejects(missing.share.native(win, {format:'html', content:page}), /Sharing is unavailable/);
});

function dragWindow() {
  const window = new EventEmitter();
  window.isDestroyed = () => false;
  window.drops = [];
  window.webContents = {startDrag:item => window.drops.push(item)};
  return window;
}

test('dragging hands off only the reviewed HTML in a private folder, synchronously and repeatedly', async t => {
  const {share, directory} = await fixture(t, {dragIcon});
  const owner = dragWindow(), other = dragWindow();
  const token = await share.prepareDrag(owner, {...output, title:'../Boleros', file:'secret.txt'});
  assert.equal(typeof token, 'string');
  assert.doesNotMatch(token, /[/\\]|Boleros|secret/);
  assert.equal(share.startDrag(other, token), false);
  assert.equal(share.cancelDrag(other, token), false);
  assert.equal(share.startDrag(owner, 'secret.txt'), false);
  assert.equal(share.startDrag(owner, {file:'secret.txt'}), false);
  assert.deepEqual(owner.drops, []);
  assert.equal(share.startDrag(owner, token), true);
  assert.equal(share.startDrag(owner, token), true);
  const [{file}] = owner.drops;
  assert.deepEqual(owner.drops, [{file, icon:dragIcon}, {file, icon:dragIcon}]);
  assert.equal(path.dirname(path.dirname(file)), path.join(directory, 'share-drafts'));
  assert.equal(path.basename(file), 'Boleros.html');
  assert.equal(await fs.readFile(file,'utf8'), page);
  const next = await share.prepareDrag(owner, {...output, content:page + '<p>Edited</p>'});
  assert.notEqual(next, token);
  assert.equal(share.startDrag(owner, token), false);
  assert.equal(share.cancelDrag(owner, token), false);
  assert.equal(share.startDrag(owner, next), true);
  assert.notEqual(owner.drops.at(-1).file, file);
  assert.equal(await fs.readFile(file,'utf8'), page);
  assert.equal(share.cancelDrag(owner, next), true);
  assert.equal(share.startDrag(owner, next), false);
  assert.equal(await fs.readFile(owner.drops.at(-1).file, 'utf8'), page + '<p>Edited</p>');
  assert.equal(owner.listenerCount('closed'), 0);
});

test('overlapping drag preparations cannot revive an earlier selection or leak writes after quit', async t => {
  const {share, directory} = await fixture(t, {dragIcon, platform:'win32'});
  const owner = dragWindow();
  const older = share.prepareDrag(owner, output);
  const latest = share.prepareDrag(owner, {...output, title:'New choice'});
  await assert.rejects(older);
  const token = await latest;
  assert.equal(share.startDrag(owner, token), true);
  assert.equal(path.basename(owner.drops[0].file), 'New choice.html');
  await assert.rejects(share.prepareDrag(owner, {format:'json', content:json}));
  assert.equal(share.startDrag(owner, token), false);
  const preparing = share.prepareDrag(owner, output);
  await Promise.all([assert.rejects(preparing), share.dispose()]);
  assert.deepEqual(await fs.readdir(path.join(directory, 'share-drafts')), []);
  await assert.rejects(share.prepareDrag(owner, output));
  assert.equal(owner.listenerCount('closed'), 0);
});

test('canceled, closed, expired or failed drags invalidate tokens and remove unused pages', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const {share, directory} = await fixture(t, {dragIcon});
  const owner = dragWindow();
  const canceled = await share.prepareDrag(owner, output);
  assert.equal(share.cancelDrag(owner, canceled), true);
  assert.equal(share.startDrag(owner, canceled), false);
  const closed = await share.prepareDrag(owner, output);
  owner.emit('closed');
  assert.equal(share.startDrag(owner, closed), false);
  const token = await share.prepareDrag(owner, output);
  t.mock.timers.tick(4 * 60 * 1000);
  assert.equal(share.startDrag(owner, token), true);
  t.mock.timers.tick(2 * 60 * 1000);
  assert.equal(share.startDrag(owner, token), true);
  t.mock.timers.tick(5 * 60 * 1000);
  assert.equal(share.startDrag(owner, token), false);
  const failed = await share.prepareDrag(owner, output);
  owner.webContents.startDrag = () => { throw Error('OS rejected this item'); };
  assert.equal(share.startDrag(owner, failed), false);
  assert.equal(share.cancelDrag(owner, failed), false);
  assert.equal(owner.listenerCount('closed'), 0);
  const drafts = path.join(directory, 'share-drafts');
  for (let i = 0; i < 100 && (await fs.readdir(drafts)).length; i++) await delay(10);
  assert.deepEqual(await fs.readdir(drafts), []);
});

test('mail uses its own temporary HTML while a picker and a drag are active', async t => {
  const {share, menus, directory} = await fixture(t, {dragIcon});
  const owner = dragWindow();
  const token = await share.prepareDrag(owner, output);
  await share.native(win, output);
  let email;
  const result = await share.withAttachment(win, output, async file => {
    email = file;
    assert.equal(path.basename(file), 'Boleros.html');
    assert.equal(path.dirname(path.dirname(file)), path.join(directory, 'share-drafts'));
    assert.equal(await fs.readFile(file, 'utf8'), page);
    return {opened:true};
  });
  assert.deepEqual(result, {opened:true});
  assert.equal(share.startDrag(owner, token), true);
  assert.equal(new Set([email, menus[0].item.filePaths[0], owner.drops[0].file]).size, 3);
  assert.equal(await fs.readFile(email, 'utf8'), page);
  await share.dispose();
  assert.deepEqual(await fs.readdir(path.join(directory, 'share-drafts')), []);
});

test('mail validates input, removes failed drafts and hides local paths from errors', async t => {
  const {share, directory} = await fixture(t);
  let called = false;
  await assert.rejects(share.withAttachment(win, {format:'json', content:json}, () => { called = true; }));
  assert.equal(called, false);
  let failed;
  await assert.rejects(share.withAttachment(win, output, file => {
    failed = file;
    throw Error('Failed opening ' + file);
  }), error => !error.message.includes(directory));
  assert.ok(failed);
  await assert.rejects(fs.stat(failed), {code:'ENOENT'});
});
