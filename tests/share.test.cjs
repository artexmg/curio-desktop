'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
require('../dist/model.js');

// Use the actual offline file, including its embedded artwork and sample.
const html = fs.readFileSync(path.join(__dirname, '../share/Curio-Share.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
const core = script.slice(0, script.indexOf('const $=id=>'));
const share = vm.runInNewContext(core + '\n({ SAMPLE, readBackup, sharedData, reader, htmlFile, safeLink, droppedUrl, shareFilename })', { URL });
const options = { title: 'Three studies', author: 'Sam', intro: '', notes: false, images: false };
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgMBApTnhakAAAAASUVORK5CYII=';

// Keep these tests on the exported document. The preview may include editor
// actions, but the single file sent to a friend must be readable on its own.
function articles(page) {
  return page.match(/<article\b[^>]*>[\s\S]*?<\/article>/g) || [];
}

test('the offline tool marks the selected cards in reading order for Mimati', () => {
  const sample = share.sharedData(share.SAMPLE, new Set([1, 0]), {...options, notes:true, intro:'For Sunday.'});
  const page = share.htmlFile(sample, '');
  assert.match(page, /<main data-mimati-collection="1" data-mimati-count="2">/);
  assert.match(page, /<h1 data-mimati-title>Three studies<\/h1>/);
  assert.match(page, /data-mimati-author[^>]*>Sam</);
  assert.match(page, /data-mimati-message[^>]*>For Sunday\.</);
  const cards = articles(page);
  assert.equal(cards.length, 2);
  for (const [position, index] of [1, 0].entries()) {
    const source = share.SAMPLE[index];
    const article = cards[position];
    assert.match(article, /<article\b[^>]*data-mimati-card/);
    assert.match(article, /<a\b[^>]*data-mimati-link/);
    assert.ok(article.includes(source.url.replaceAll('&', '&amp;')));
    assert.ok(article.includes(source.body));
    assert.match(article, /data-mimati-name/);
    assert.match(article, /data-mimati-notes/);
    assert.match(article, /data-mimati-art=/);
  }
});

test('the offline tool includes only selected cards, with text and images individually optional', () => {
  const input = CurioModel.createDemo();
  Object.assign(input.items[0], {
    notes: 'Personal thoughts', why: 'Personal motivation', tags: ['Unshared tag'],
    cover: image, images: [{ name: 'private-filename.png', data: image }]
  });
  input.items[1].title = 'Unselected title';
  input.collections[0].name = 'Hidden collection';
  const { entries } = share.readBackup(input);
  for (const notes of [false, true]) for (const images of [false, true]) {
    const data = share.sharedData(entries, new Set([0]), { ...options, notes, images });
    const output = share.htmlFile(data, '');
    assert.doesNotMatch(output, /Unselected title|Hidden collection|private-filename|Unshared tag/);
    assert.equal(output.includes('Personal thoughts'), notes);
    assert.equal(output.includes('Personal motivation'), notes);
    assert.equal(output.includes('data-mimati-notes'), notes);
    assert.equal(output.includes(image), images);
    assert.equal(output.includes('data-mimati-cover'), images);
    assert.equal(output.includes('data-mimati-image'), images);
  }
  entries[0].showText = false;
  const redacted = share.sharedData(entries, new Set([0]), { ...options, notes: true });
  assert.doesNotMatch(share.htmlFile(redacted, ''), /Personal thoughts|Personal motivation|data-mimati-notes/);
});

test('the offline tool prevents sending a note too long for the receiving library', () => {
  const entries = [{...share.SAMPLE[0], body:'x'.repeat(CurioModel.NOTE_LIMIT + 1)}];
  const data = share.sharedData(entries, new Set([0]), {...options, notes:true});
  assert.throws(() => share.htmlFile(data, ''));
  const redacted = share.sharedData(entries, new Set([0]), options);
  assert.doesNotMatch(share.htmlFile(redacted, ''), /data-mimati-notes/);
});

test('the reader escapes markup, keeps web references clickable and omits editor controls', () => {
  const input = CurioModel.createDemo();
  input.items[0].title = '<script>alert(1)</script>';
  input.items[0].notes = '<img src=x onerror=alert(1)> https://example.org/path?a=1&b=2';
  const { entries } = share.readBackup(input);
  const page = share.htmlFile(share.sharedData(entries, new Set([0]), { ...options, notes: true }), '');
  assert.doesNotMatch(page, /<script|<img src=x|data-edit=/);
  assert.ok(page.includes('&lt;script&gt;'));
  assert.ok(page.includes('href="https://example.org/path?a=1&amp;b=2"'));
});

test('browser and plain text drops retain query and fragment and reject unsafe URLs', () => {
  const url = 'https://example.org/watch?q=art#t=9';
  assert.equal(share.droppedUrl({ getData: k => k === 'text/uri-list' ? '# link\r\n' + url : '' }), url);
  assert.equal(share.droppedUrl({ getData: k => k === 'text/plain' ? url : '' }), url);
  for (const raw of ['javascript:alert(1)', 'file:///secret', 'https://user:pw@example.com/', 'https://badhost']) {
    assert.equal(share.safeLink(raw), '');
  }
});

test('desktop and standalone sharing produce the same safe HTML attachment name', () => {
  for (const [title, expected] of [
    ['Música para el domingo 🎵', 'Música para el domingo 🎵.html'],
    ['  My collection.HTML  ', 'My collection.html'],
    ['../../Boleros: día/noche', 'Boleros día noche.html'],
    ['CON', 'Mimati-share.html'],
    ['..', 'Mimati-share.html']
  ]) {
    assert.equal(share.shareFilename(title), expected);
    assert.equal(CurioModel.shareFilename(title), expected);
  }
});

// In-app sharing uses the same private-by-default policy.
require('../dist/share-art.js');
require('../dist/share.js');
const { exportShare } = globalThis.CurioShare;
const M = globalThis.CurioModel;
const card = {
  ...M.createDemo().items[0], id: 'private-id', collectionId: 'private-source', title: 'A good find',
  why: 'private-why', notes: 'private-notes', tags: ['private-tag'], description: 'private-description',
  images: [{id: 'private-clip-id', name: 'private-name.png', data: image}], favorite: true,
  cover: 'https://private.example/track', internal: 'private-data', createdAt: 1700045678999,
  url: 'https://example.org/article?one=1&two=2#section'
};

test('default sharing strips private text, images, source IDs, flags, timestamps and other cards', () => {
  const library = M.createDemo();
  library.items[0] = card;
  const original = structuredClone(library);
  const shared = exportShare('html', library.items.slice(0, 1), {title: 'Weekend reading'});
  assert.match(shared, /A good find/);
  assert.match(shared, /Weekend reading/);
  assert.doesNotMatch(shared, /private|1700045678999|iVBORw0|hve-core|agents|favorite|demo/i);
  assert.doesNotMatch(shared, /data-mimati-(notes|tag|image|cover|author|message)\b/);
  assert.ok(shared.includes(card.url.replace('&', '&amp;')));
  assert.deepEqual(library, original);
});

test('both HTML readers link to the official project once in the footer, outside the saved cards', () => {
  const repo = 'https://github.com/artexmg/mimati';
  const logo = fs.readFileSync(path.join(__dirname, '../dist/assets/logo.svg'), 'utf8').trim().replace(/>\s+</g, '><');
  assert.equal(M.PROJECT_URL, repo);
  const sample = share.sharedData(share.SAMPLE, new Set([0, 1]), options);
  for (const page of [
    exportShare('html', [card], {covers: false}),
    exportShare('html', [card, M.createDemo().items[1]], {author: 'Sam'}),
    share.reader(sample, true), share.htmlFile(sample, ''),
    fs.readFileSync(path.join(__dirname, '../docs/examples/light-after-dusk.html'), 'utf8')
  ]) {
    const links = page.match(/<a\b[^>]*\bdata-curio-project\b[^>]*>[^<]*<\/a>/g) || [];
    assert.equal(links.length, 1);
    const footer = page.match(/<footer>([\s\S]*?)<\/footer>/)?.[1];
    assert.ok(footer?.includes(links[0]));
    assert.ok(links[0].includes(`href="${repo}"`));
    assert.match(links[0], /target="_blank"/);
    assert.match(links[0], /rel="noopener noreferrer"/);
    assert.match(links[0], />Get Mimati ↗<\/a>/);
    assert.ok(footer.includes('Enjoyed this collection?'));
    assert.ok(footer.includes('Create your own with Mimati.'));
    assert.ok(footer.includes('Already have Mimati? Drag this file into your library.'));
    assert.match(footer, /Made with curiosity by Artlabs/);
    assert.ok(footer.includes('Open source. Runs locally. No login. No nonsense.'));
    assert.ok(page.includes(logo), 'The offline reader should include the current Mimati mark');
    assert.doesNotMatch(page, /<script|<link |<img [^>]*src="https?:/i);
  }
});

test('both readers apply only supported themes to HTML', () => {
  const dataset = {};
  const context = {CurioModel: M, CurioShareArt, document: {documentElement: {dataset}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../dist/share.js'), 'utf8'), context);
  const render = context.CurioShare.exportShare;
  const sample = theme => share.sharedData(share.SAMPLE, new Set([0]), {...options, theme});
  for (const theme of [undefined, 'colibri', 'amate', '"><script>bad</script>']) {
    dataset.theme = theme;
    const selected = theme === 'amate' ? 'amate' : 'colibri';
    for (const page of [render('html', [card]), share.htmlFile(sample(theme), '')]) {
      assert.ok(page.includes(`<html lang="en" data-theme="${selected}">`));
      assert.doesNotMatch(page, /<script/);
    }
  }
});

test('a signed page shows one credit and a personal message, even when sharing just one card', () => {
  const signature = {author: '  Fern & Finn  ', message: 'For you.\nEnjoy every page!'};
  for (const rows of [[card], [card, M.createDemo().items[1]]]) {
    const page = exportShare('html', rows, signature);
    assert.equal(page.match(/Curated by/g)?.length, 1);
    assert.match(page, /Curated by <bdi data-mimati-author>Fern &amp; Finn<\/bdi>/);
    assert.ok(page.includes(signature.message));
    assert.ok(page.indexOf('Curated by') < page.indexOf('<article'));
    assert.match(page, /data-mimati-message/);
  }
});

test('the two signature fields are independent, bounded, and treated as plain text', () => {
  const author = '  Taylor\n  <script>& "T" ';
  const message = ' <img src="tracker"> Here\'s a link to https://example.org/ref  ';
  const page = opt => exportShare('html', [card], opt);
  assert.equal(page({author:'  ', message:'\n'}), page());
  assert.doesNotMatch(page(), /Curated by|class="dedication"/);
  assert.match(page({author}), /Curated by <bdi data-mimati-author>Taylor &lt;script&gt;&amp; &quot;T&quot;<\/bdi>/);
  assert.doesNotMatch(page({author}), /<script|class="dedication"/);
  assert.match(page({message}), /&lt;img src=&quot;tracker&quot;&gt; Here&#39;s a link/);
  assert.doesNotMatch(page({message}), /<img|Curated by|href="https:\/\/example.org\/ref"/);
  const long = page({author: 'A'.repeat(100), message: 'M'.repeat(500)});
  assert.match(long, /<bdi data-mimati-author>A{80}<\/bdi>/);
  assert.match(long, />M{280}<\/p>/);
});

test('cards with custom types get a local illustration without sharing private type IDs or labels', () => {
  const item = {...card, type: 'custom-secret-type', typeLabel: 'Personal taxonomy', cover:''};
  const page = exportShare('html', [item]);
  assert.match(page, /<use href="#curio-share-art-(?:design|research)"/);
  assert.doesNotMatch(page, /custom-secret-type|Personal taxonomy/);
});

test('Notes includes both legacy fields together, independently of tags and clippings', () => {
  for (const name of ['notes', 'tags', 'images', 'why']) {
    const shared = exportShare('html', [card], {[name]:true});
    assert.equal(shared.includes(card.notes), name === 'notes');
    assert.equal(shared.includes(card.why), name === 'notes');
    assert.equal(shared.includes(card.tags[0]), name === 'tags');
    assert.equal(shared.includes(image), name === 'images');
    assert.doesNotMatch(shared, /private-name|private-clip|private\.example|private-description/);
  }
});

test('the import markers describe exactly the visible cards, without embedding a second copy', () => {
  const originalCover = 'data:image/png;base64,cHJpdmF0ZQ==';
  const rows = [{...card, cover:originalCover}, M.createDemo().items[2]];
  const page = exportShare('html', rows, {title:'Films', tags:true, notes:true, images:true});
  assert.match(page, /<main data-mimati-collection="1" data-mimati-count="2">/);
  assert.match(page, /<h1 data-mimati-title>Films<\/h1>/);
  const entries = articles(page);
  assert.equal(entries.length, 2);
  assert.ok(entries.every(entry => entry.includes('data-mimati-card') && entry.includes('data-mimati-link')));
  assert.match(entries[0], /data-mimati-name[^>]*>A good find</);
  assert.match(entries[0], /data-mimati-notes[^>]*>private-why\n\nprivate-notes</);
  assert.match(entries[0], /data-mimati-tag[^>]*>private-tag</);
  assert.match(entries[0], /<img\b[^>]*data-mimati-image/);
  assert.ok(entries[1].includes(rows[1].url));
  assert.ok(!page.includes(originalCover));
  assert.equal(page.split(image).length - 1, 1);
  assert.doesNotMatch(page, /private-name|private-id|private-source|private-clip|private-description/);
});

test('standalone page escapes all text, blocks scripts and never embeds remote or executable images', () => {
  const malicious = '</title><script>alert(1)</script><img src="https://tracker.example/">';
  const item = {...card, title: malicious, tags: [malicious], notes: malicious, why: malicious,
    images: [{data: 'data:image/svg+xml;base64,abcd'}, {data: image + '" onerror="alert(1)'}]};
  const page = exportShare('html', [item], {title: malicious, notes: true, images: true, why: true, tags: true});
  assert.match(page, /default-src 'none'; img-src data:/);
  assert.match(page, /&lt;script&gt;/);
  assert.match(page, /&quot;/);
  assert.match(page, /rel="noopener noreferrer"/);
  assert.doesNotMatch(page, /<script|<img|onerror|<iframe|<link|<base|url\((?!#curio-share-art-)/i);
});

test('invalid links, unexpected formats and empty selections fail closed', () => {
  assert.throws(() => exportShare('html', []));
  for (const url of ['javascript:alert(1)', 'file:///a', 'https://user:password@example.org', '', 'https://example.org/' + 'a'.repeat(16000)]) {
    assert.throws(() => exportShare('html', [{...card, url}]));
  }
  for (const format of ['json', 'links', 'exe']) assert.throws(() => exportShare(format, [card]));
});

test('reader links additional web references only when the sender includes the note', () => {
  const notes = 'See https://refs.example.org/a?x=1&y=2.\nhttps://user:secret@example.org/';
  const item = {...card, notes};
  assert.doesNotMatch(exportShare('html', [item]), /refs\.example|secret/);
  const page = exportShare('html', [item], {notes: true});
  assert.ok(page.includes('href="https://refs.example.org/a?x=1&amp;y=2"'));
  assert.doesNotMatch(page, /href="https:\/\/user/);
  assert.equal((page.match(/\bdata-mimati-link\b/g) || []).length, 1);
  assert.match(page, /data-mimati-notes/);
});

test('HTML exports a clickable, offline cover for every chosen card and reuses illustrations', () => {
  const cards = M.createDemo().items;
  const rows = [cards[0], cards[3], {...cards[0], url:'https://example.org/other'}, card];
  const html = exportShare('html', rows, {title:'Watch and play'});
  assert.equal((html.match(/class="card-visual"/g) || []).length, 4);
  assert.equal((html.match(/id="curio-share-art-film"/g) || []).length, 1);
  assert.equal((html.match(/href="#curio-share-art-film"/g) || []).length, 3);
  assert.equal((html.match(/href="#curio-share-art-music"/g) || []).length, 1);
  assert.doesNotMatch(html, /assets\/|<script|https:\/\/private|private-tag|<img/);
  const entries = articles(html);
  assert.equal(entries.length, 4);
  for (const article of entries) {
    assert.match(article, /<a\b[^>]*href="https:\/\/[^"]+"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>\s*<span\b[^>]*class="card-visual"/);
    assert.match(article, /data-mimati-art=/);
  }
});

test('only processed thumbnails for selected cards go to HTML and can be turned off independently', () => {
  const other = M.createDemo().items[1];
  const hidden = 'data:image/png;base64,aGlkZGVu';
  const previews = new Map([[card, image], [other, hidden]]);
  const html = exportShare('html', [card], {previews, covers:true});
  assert.ok(html.includes(image));
  assert.ok(!html.includes(hidden));
  assert.doesNotMatch(html, /private|<use |<script|https:\/\/private/);
  const text = exportShare('html', [card], {previews, covers:false, notes:true});
  assert.doesNotMatch(text, /<img|class="card-visual"|<use /);
  assert.match(text, /private-notes/);
  assert.match(html, /<img\b[^>]*data-mimati-cover/);
  assert.doesNotMatch(text, /data-mimati-cover|data-mimati-art/);
  for (const bad of ['https://example.org/tracker', 'data:image/svg+xml;base64,XQ==', image+'" onerror="alert(1)']) {
    const page = exportShare('html', [card], {previews:new Map([[card, bad]])});
    assert.match(page, /<use href="#curio-share-art-/);
    assert.doesNotMatch(page, /<img|tracker|onerror/);
  }
});

test('a large selection keeps all previews beyond the first dialog page', () => {
  const cards = Array.from({length:35}, (_, i) => ({...card, url:'https://example.org/' + i}));
  const html = exportShare('html', cards, {previews:new Map([[cards.at(-1), image]])});
  assert.equal(articles(html).length, 35);
  assert.equal((html.match(/class="card-visual"/g) || []).length, 35);
  assert.ok(articles(html).at(-1).includes(image));
});

function shareClient({desktop, navigator, File} = {}) {
  const context = {CurioModel:M, CurioShareArt:globalThis.CurioShareArt,
    curioDesktop:desktop, navigator, File, URL};
  vm.runInNewContext(fs.readFileSync(require.resolve('../dist/share.js'), 'utf8'), context);
  return context.CurioShare;
}

test('the share handoff rejects link-only actions and JSON without contacting other apps', async () => {
  const events = [];
  const record = value => events.push(value);
  const client = shareClient({desktop:{shareNative:record, saveShare:record, composeShare:record},
    navigator:{share:record, clipboard:{writeText:record}}});
  for (const action of ['links','copy','mail','whatsapp','url','text','json','unknown']) {
    await assert.rejects(client.handoff(action, [card], {notes:true, images:true}));
  }
  await assert.rejects(client.handoff('html', []));
  await assert.rejects(client.handoff('html', [{url:'file:///private'}]));
  assert.equal(events.length, 0);
});

test('one native handoff attaches only the reviewed page and never opens a save dialog', async () => {
  const events = [];
  const {handoff} = shareClient({desktop:{
    shareNative:value=>events.push(value),
    saveShare:()=>assert.fail('Saving a copy must be optional')
  }});
  await handoff('html', [card]);
  assert.equal(events.length, 1);
  assert.deepEqual(Object.keys(events[0]).sort(), ['content','format','title']);
  assert.equal(events[0].format, 'html');
  assert.equal(events[0].content, exportShare('html', [card]));
  assert.doesNotMatch(events[0].content, /private-why|private-notes/);

  const config = {title:'Boleros', author:'Sam', message:'For Sunday.', notes:true, tags:true, images:true};
  const chosen = {...card, notes:'a'.repeat(M.NOTE_LIMIT-5)+'final', why:''};
  const selection = [chosen, M.createDemo().items[1]];
  await handoff('html', selection, config);
  assert.equal(events.length, 2);
  assert.equal(events[1].title, config.title);
  assert.equal(events[1].content, exportShare('html', selection, config));
  assert.ok(events[1].content.includes('final'));
  const tooLong = {...chosen, why:'one more thought'};
  await assert.rejects(handoff('html', [tooLong], config));
  assert.equal(events.length, 2);
});

test('Web Share checks the exact HTML attachment and never falls back to plain links', async () => {
  const sent = [];
  let checked;
  const navigator = {canShare:data=>{checked=data;return false;}, share:data=>sent.push(data)};
  const {handoff} = shareClient({navigator, File});
  const config = {title:'Boleros for a Rainy Sunday', author:'Sam', message:'For you.', notes:true};
  assert.match(await handoff('html', [card], config), /save a copy/i);
  assert.equal(checked.files[0].type, 'text/html');
  assert.equal(sent.length, 0);
  navigator.canShare = data => {checked=data;return true;};
  await handoff('html', [card], config);
  assert.equal(sent.length, 1);
  assert.equal(sent[0], checked);
  assert.deepEqual(Object.keys(sent[0]), ['files']);
  assert.equal(sent[0].files.length, 1);
  const [file] = sent[0].files;
  assert.equal(file.name, 'Boleros for a Rainy Sunday.html');
  assert.equal(file.type, 'text/html');
  assert.equal(await file.text(), exportShare('html', [card], config));
  assert.match(await shareClient().handoff('html', [card]), /save a copy/i);
});

test('canceling Web Share does not open another target or auto-save a copy', async () => {
  let attempts = 0;
  const navigator = {share: async () => {attempts++; throw new DOMException('Canceled', 'AbortError');}};
  const {handoff} = shareClient({navigator, File});
  await assert.rejects(handoff('html', [card]), {name:'AbortError'});
  assert.equal(attempts, 1);
});
