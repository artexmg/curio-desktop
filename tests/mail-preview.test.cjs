'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../dist/model.js');
require('../dist/mail-preview.js');
const { preview } = MimatiMail;

const items = ['Sol', 'Luna', 'Mar', 'Nube'].map(title => ({title, url:'https://www.example.org/' + title}));
const data = {title:'Boleros de domingo', author:'Art', message:'For you.\r\nCon cariño 🧡', items};

test('email and text show the same ordered sample, credits and attachment instructions', () => {
  const {html, text} = preview(data);
  assert.deepEqual(preview({...data, items:items.slice(0, 3), total:4}), {html, text});
  for (const body of [html, text]) {
    assert.match(body, /Boleros de domingo/);
    assert.match(body, /Curated by /);
    assert.match(body, /4 finds/);
    assert.match(body, /01[\s\S]*Sol[\s\S]*02[\s\S]*Luna[\s\S]*03[\s\S]*Mar/);
    assert.doesNotMatch(body, /Nube/);
    assert.match(body, /Plus 1 more/);
    assert.match(body, /attached HTML file in a browser or drag it into Mimati/);
  }
  assert.match(html, /For you\.<br>Con cariño 🧡/);
  assert.match(html, />example\.org</);
  assert.match(text, /For you\.\nCon cariño 🧡/);
  assert.match(text, /01  Sol\nhttps:\/\/www\.example\.org\/Sol/);
  assert.deepEqual([...html.matchAll(/href="([^"]*)"/g)].map(m => m[1]), [
    ...items.slice(0, 3).map(i => i.url), CurioModel.PROJECT_URL
  ]);
});

test('one find needs no author, note or dedication and exposes no extra library data', () => {
  const item = {url:'http://www.example.org/', why:'private', description:'private',
    id:'private', cover:'https://private.example/image.jpg', images:[{data:'private'}]};
  const {html, text} = preview({items:[item]});
  for (const body of [html, text]) {
    assert.match(body, /1 find\b/);
    assert.match(body, /Shared collection/);
    assert.doesNotMatch(body, /private|Curated by|Plus \d|undefined|null/);
  }
  assert.match(html, />example\.org<\/a>/);
  assert.match(html, />mimati</);
  assert.match(html, /role="presentation"/);
  assert.doesNotMatch(html, /<(?:html|head|body|script|style|link|img|svg|iframe)\b/i);
});

test('escape all selected text and encode link attributes, retaining readable plain text', () => {
  const title = 'A & B <img src=x> "\'';
  const url = 'https://example.org/watch?x=1&y=2';
  const item = {url, title, notes:'<script>alert(1)</script>\0', tags:['one', 'dos', '<svg>', 'extra']};
  const {html, text} = preview({title, author:title, message:title, items:[item]});
  assert.equal(html.match(/A &amp; B &lt;img src=x&gt; &quot;&#39;/g).length, 4);
  assert.match(html, /href="https:\/\/example\.org\/watch\?x=1&amp;y=2"/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /one · dos · &lt;svg&gt;/);
  assert.doesNotMatch(html, /<img|<script|<svg|\0|extra/);
  assert.ok(text.includes(title));
  assert.ok(text.includes(url));
  assert.match(text, /one · dos · <svg>/);
});

test('only two static palettes are used and long text is clipped without broken Unicode', () => {
  const item = {...items[0], notes:'x'.repeat(158) + '🧡'.repeat(20) + 'tail', tags:['y'.repeat(60) + 'tail']};
  const sample = {title:'z'.repeat(100) + 'tail', message:'m'.repeat(300) + 'tail', items:[item]};
  const colibri = preview({...sample, theme:'colibri'});
  const amate = preview({...sample, theme:'amate'});
  assert.deepEqual(preview({...sample, theme:'<script>'}), colibri);
  assert.notEqual(colibri.html, amate.html);
  assert.equal(colibri.text, amate.text);
  assert.match(amate.text, /x{158}…/);
  for (const body of [amate.html, amate.text]) assert.doesNotMatch(body, /tail|[\ud800-\udfff]/u);
});

test('reject unsafe links and incomplete or excessive samples', () => {
  for (const url of ['', undefined, 'example.org', 'https://name@host.example/', 'data:text/html,x',
    'javascript:alert(1)', 'file:///private', 'https://example.org/\na', 'https://example.org/' + 'a'.repeat(16000)]) {
    assert.throws(() => preview({items:[{url}]}), /web links/);
  }
  for (const sample of [null, {}, {items:[]}, {items, total:2}, {items, total:20001}, {items:[items[0]], total:5}]) {
    assert.throws(() => preview(sample), /selected cards/);
  }
});
