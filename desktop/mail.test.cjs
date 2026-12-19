'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {PassThrough} = require('node:stream');
const {createMailer} = require('./mail.cjs');

const mac = {platform:'darwin', helper:'/Applications/Mimati.app/Contents/Resources/MimatiMail'};
const file = '/Users/Art/Mimati/share-drafts/draft-123ABC/Colibrí & Arte.html';
const preview = {
  title:'Colibrí & Arte', author:'Art', message:'Para ti 🎶', theme:'amate', total:7,
  items:[1, 2, 3].map(n => ({url:'https://example.org/' + n, title:'Song ' + n, notes:'<tag>', tags:['Music']}))
};
const unavailable = {message:'Could not open an email draft.'};

function fixture(options = mac) {
  const calls = [];
  const launch = (helper, args, config) => {
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.kill = () => { child.killed = true; child.emit('close', null, 'SIGKILL'); };
    const call = {helper, args, config, child, payload:''};
    calls.push(call);
    child.stdin.on('data', chunk => { call.payload += chunk.toString('utf8'); });
    return child;
  };
  return {compose:createMailer({...options, launch}), calls};
}

test('Mac and Windows receive one private JSON payload with regenerated preview and a named attachment', async () => {
  for (const [options, attachment] of [
    [mac, file],
    [{platform:'win32', helper:'C:\\Program Files\\Mimati\\MimatiMail.exe'}, 'C:' + file.replaceAll('/', '\\')]
  ]) {
    const {compose, calls} = fixture(options);
    const result = compose(attachment, {
      ...preview, html:'<script>private()</script>', text:'private', file:'private.txt',
      subject:'private', to:'private', helper:'private', args:['private']
    });
    const [{child, helper, args, config, payload}] = calls;
    assert.equal(helper, options.helper);
    assert.deepEqual(args, ['--draft']);
    assert.deepEqual(config, {shell:false, windowsHide:true, stdio:['pipe', 'ignore', 'ignore']});
    const draft = JSON.parse(payload);
    assert.deepEqual(draft, {
      subject:preview.title, file:attachment, ...globalThis.MimatiMail.preview(preview)
    });
    assert.match(payload, /Para ti 🎶/);
    assert.match(draft.html, /&lt;tag&gt;/);
    assert.doesNotMatch(draft.html, /<tag>/);
    assert.match(draft.text, /<tag>/);
    assert.doesNotMatch(payload, /private/);
    child.emit('close', 0);
    assert.deepEqual(await result, {opened:true});
  }
});

test('subjects are single-line, bounded and safe to pass to a native composer', async () => {
  const {compose, calls} = fixture();
  for (const [title, expected] of [
    [' Colibrí\r\n\t &\0 \u202eArte\u2028 ', 'Colibrí & Arte'],
    ['x'.repeat(79) + '🎶', 'x'.repeat(79)],
    ['\r\n\0', 'Shared collection']
  ]) {
    const result = compose(file, {...preview, title});
    const {payload, child} = calls.at(-1);
    assert.equal(JSON.parse(payload).subject, expected);
    child.emit('close', 0);
    await result;
  }
});

test('unsupported platforms, invalid paths and unsafe previews never launch a process', async () => {
  for (const [options, path, data] of [
    [{...mac, platform:'linux'}, file, preview],
    [{...mac, helper:'MimatiMail'}, file, preview],
    [mac, 'relative.html', preview],
    [mac, file + '.json', preview],
    [mac, file, {html:'<table>private</table>'}],
    [mac, file, {items:[{url:'javascript:private()'}]}]
  ]) {
    const {compose, calls} = fixture(options);
    await assert.rejects(compose(path, data), unavailable);
    assert.equal(calls.length, 0);
  }
});

test('launch, pipe, exit and signal failures never disclose the draft or leave the composer busy', async () => {
  const error = Error('private ' + file);
  const missing = createMailer({...mac, launch() { throw error; }});
  await assert.rejects(missing(file, preview), unavailable);
  const {compose, calls} = fixture();
  for (const fail of [
    child => child.emit('error', error),
    child => child.stdin.emit('error', error),
    child => child.emit('close', 2),
    child => child.emit('close', null, 'SIGTERM')
  ]) {
    const result = compose(file, preview);
    fail(calls.at(-1).child);
    await assert.rejects(result, unavailable);
  }
  assert.equal(calls.length, 4);
});

test('an active draft blocks overlapping attempts and times out after 30 seconds', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const {compose, calls} = fixture();
  const pending = compose(file, preview);
  t.mock.timers.tick(29999);
  await assert.rejects(compose(file, preview), unavailable);
  assert.equal(calls.length, 1);
  assert.ok(!calls[0].child.killed);
  t.mock.timers.tick(1);
  await assert.rejects(pending, unavailable);
  assert.ok(calls[0].child.killed);
  const retry = compose(file, preview);
  calls[1].child.emit('close', 0);
  assert.deepEqual(await retry, {opened:true});
});
