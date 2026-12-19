'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { validateLibrary } = require('../desktop/library.cjs');
require('../dist/model.js');

// Use the actual offline file, including its embedded artwork and sample.
const html = fs.readFileSync(path.join(__dirname, '../share/Curio-Share.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
const core = script.slice(0, script.indexOf('const $=id=>'));
const share = vm.runInNewContext(core + '\n({ SAMPLE, readBackup, sharedData, asCurio, reader, htmlFile, safeLink, droppedUrl })', { URL });
const options = { title: 'Three studies', author: 'Sam', intro: '', notes: false, images: false };
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgMBApTnhakAAAAASUVORK5CYII=';

test('a shared file passes desktop validation and imports into the current collection format', () => {
  const sample = share.sharedData(share.SAMPLE, new Set([1, 0]), { ...options, notes: true });
  const backup = validateLibrary(JSON.parse(JSON.stringify(share.asCurio(sample))));
  const empty = { version: 1, collections: [], items: [], settings: {} };
  const { library, added } = CurioModel.mergeLibraries(empty, backup);
  assert.equal(added, 2);
  assert.equal(library.collections[0].name, options.title);
  assert.equal(library.items[0].url, share.SAMPLE[1].url);
  assert.equal(library.items[0].notes, share.SAMPLE[1].body);
  assert.equal(CurioModel.mergeLibraries(library, backup).skipped, 2);
});

test('both exports contain only selected cards, and text and images require separate choices', () => {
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
    for (const output of [share.htmlFile(data, ''), JSON.stringify(share.asCurio(data))]) {
      assert.doesNotMatch(output, /Unselected title|Hidden collection|private-filename|Unshared tag/);
      assert.equal(output.includes('Personal thoughts'), notes);
      assert.equal(output.includes('Personal motivation'), notes);
      assert.equal(output.includes(image), images);
    }
  }
  entries[0].showText = false;
  const redacted = share.sharedData(entries, new Set([0]), { ...options, notes: true });
  assert.doesNotMatch(JSON.stringify(share.asCurio(redacted)), /Personal thoughts|Personal motivation/);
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
  for (const format of ['json', 'html']) {
    const shared = exportShare(format, library.items.slice(0, 1), {title: 'Weekend reading'});
    assert.match(shared, /A good find/);
    assert.match(shared, /Weekend reading/);
    assert.doesNotMatch(shared, /private|1700045678999|iVBORw0|hve-core|agents|favorite|demo/i);
    assert.ok(shared.includes(format === 'html' ? card.url.replace('&', '&amp;') : card.url));
  }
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
    assert.match(links[0], />Get Mimati on GitHub ↗<\/a>/);
    assert.match(footer, /Made with curiosity by Artlabs/);
    assert.ok(footer.includes('Open source. Runs locally. No login. No nonsense.'));
    assert.ok(page.includes(logo), 'The offline reader should include the current Mimati mark');
    assert.doesNotMatch(page, /<script|<link |<img [^>]*src="https?:/i);
  }
  assert.ok(!exportShare('json', [card]).includes(repo));
  assert.ok(!JSON.stringify(share.asCurio(sample)).includes(repo));
});

test('both readers apply only supported themes to HTML and never add a theme to shared JSON', () => {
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
    assert.equal(render('json', [card]), exportShare('json', [card]));
    assert.deepEqual(share.asCurio(sample(theme), 1234), share.asCurio(sample(), 1234));
  }
});

test('a signed page shows one credit and a personal message, even when sharing just one card', () => {
  const signature = {author: '  Fern & Finn  ', message: 'For you.\nEnjoy every page!'};
  for (const rows of [[card], [card, M.createDemo().items[1]]]) {
    const page = exportShare('html', rows, signature);
    assert.equal(page.match(/Curated by/g)?.length, 1);
    assert.match(page, /Curated by <bdi>Fern &amp; Finn<\/bdi>/);
    assert.ok(page.includes(signature.message));
    assert.ok(page.indexOf('Curated by') < page.indexOf('<article>'));
    assert.equal(exportShare('json', rows, signature), exportShare('json', rows));
  }
});

test('the two signature fields are independent, bounded, and treated as plain text', () => {
  const author = '  Taylor\n  <script>& "T" ';
  const message = ' <img src="tracker"> Here\'s a link to https://example.org/ref  ';
  const page = opt => exportShare('html', [card], opt);
  assert.equal(page({author:'  ', message:'\n'}), page());
  assert.doesNotMatch(page(), /Curated by|class="dedication"/);
  assert.match(page({author}), /Curated by <bdi>Taylor &lt;script&gt;&amp; &quot;T&quot;<\/bdi>/);
  assert.doesNotMatch(page({author}), /<script|class="dedication"/);
  assert.match(page({message}), /&lt;img src=&quot;tracker&quot;&gt; Here&#39;s a link/);
  assert.doesNotMatch(page({message}), /<img|Curated by|href="https:\/\/example.org\/ref"/);
  const long = page({author: 'A'.repeat(100), message: 'M'.repeat(500)});
  assert.match(long, /<bdi>A{80}<\/bdi>/);
  assert.match(long, />M{280}<\/p>/);
});

test('cards with custom types get a local illustration without sharing private type IDs or labels', () => {
  const item = {...card, type: 'custom-secret-type', typeLabel: 'Personal taxonomy', cover:''};
  const page = exportShare('html', [item]);
  assert.match(page, /<use href="#curio-share-art-(?:design|research)"/);
  assert.doesNotMatch(page + exportShare('json', [item]), /custom-secret-type|Personal taxonomy/);
});

test('each optional field has its own opt-in in both formats', () => {
  const options = {why: card.why, notes: card.notes, tags: card.tags[0], images: image};
  for (const name of Object.keys(options)) {
    for (const format of ['json', 'html']) {
      const shared = exportShare(format, [card], {[name]: true});
      for (const [key, value] of Object.entries(options)) assert.equal(shared.includes(value), name === key);
      assert.doesNotMatch(shared, /private-name|private-clip|private\.example|private-description/);
    }
  }
});

test('shared JSON imports as one collection in desktop Mimati, with embedded images and fresh IDs', () => {
  const options = {title: 'Films', tags: true, why: true, notes: true, images: true};
  const rows = [{...card, cover: image}, M.createDemo().items[2]];
  const library = validateLibrary(JSON.parse(exportShare('json', rows, options)));
  const {library: merged, added} = M.mergeLibraries({version: 1, items: [], collections: []}, library);
  assert.equal(added, 2);
  assert.equal(merged.collections.length, 1);
  assert.equal(merged.collections[0].name, 'Films');
  assert.ok(merged.items.every(i => i.collectionId === merged.collections[0].id && !i.favorite && !i.demo));
  const item = merged.items[0];
  assert.notEqual(item.id, card.id);
  assert.equal(item.images[0].data, image);
  assert.equal(item.images[0].name, 'Clipping-1.png');
  assert.equal(item.cover, image);
  assert.equal(item.notes, card.notes);
  assert.equal(item.why, card.why);
  assert.deepEqual(item.tags, card.tags);
  assert.equal(M.mergeLibraries(merged, library).skipped, 2);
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
  for (const format of ['json', 'html']) {
    assert.throws(() => exportShare(format, []));
    for (const url of ['javascript:alert(1)', 'file:///a', 'https://user:password@example.org', '', 'https://example.org/' + 'a'.repeat(16000)]) {
      assert.throws(() => exportShare(format, [{...card, url}]));
    }
  }
  assert.throws(() => exportShare('exe', [card]));
});

test('reader links additional web references only when the sender includes the note', () => {
  const notes = 'See https://refs.example.org/a?x=1&y=2.\nhttps://user:secret@example.org/';
  const item = {...card, notes};
  assert.doesNotMatch(exportShare('html', [item]), /refs\.example|secret/);
  const page = exportShare('html', [item], {notes: true});
  assert.ok(page.includes('href="https://refs.example.org/a?x=1&amp;y=2"'));
  assert.doesNotMatch(page, /href="https:\/\/user/);
  assert.equal(JSON.parse(exportShare('json', [item], {notes: true})).items[0].notes, notes);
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
  for (const article of html.split('<article>').slice(1)) {
    assert.match(article, /^\s*<a href="https:\/\/[^"]+" target="_blank" rel="noopener noreferrer">\s*<span class="card-visual">/);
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
  assert.doesNotMatch(exportShare('json', [card], {previews, covers:true}), /base64|private/);
  for (const bad of ['https://example.org/tracker', 'data:image/svg+xml;base64,XQ==', image+'" onerror="alert(1)']) {
    const page = exportShare('html', [card], {previews:new Map([[card, bad]])});
    assert.match(page, /<use href="#curio-share-art-/);
    assert.doesNotMatch(page, /<img|tracker|onerror/);
  }
});

test('a large selection keeps all previews beyond the first dialog page', () => {
  const cards = Array.from({length:35}, (_, i) => ({...card, url:'https://example.org/' + i}));
  const html = exportShare('html', cards, {previews:new Map([[cards.at(-1), image]])});
  assert.equal((html.match(/<article>/g) || []).length, 35);
  assert.equal((html.match(/class="card-visual"/g) || []).length, 35);
  assert.ok(html.split('<article>').at(-1).includes(image));
});

function shareClient({desktop, navigator, File} = {}) {
  const context = {CurioModel:M, CurioShareArt:globalThis.CurioShareArt,
    curioDesktop:desktop, navigator, File, URL};
  vm.runInNewContext(fs.readFileSync(require.resolve('../dist/share.js'), 'utf8'), context);
  return context.CurioShare;
}

test('message shortcuts hand off only selected URLs, even when a page includes private notes', async () => {
  const events = [];
  const record = value => events.push(JSON.parse(JSON.stringify(value)));
  const client = shareClient({desktop:{shareNative:record, composeShare:record},
    navigator:{clipboard:{writeText:record}}});
  const second = {...card, url:'https://example.org/second#start'};
  const config = {title:'Secret', author:'Anonymous', message:'Private', why:true, notes:true, images:true, tags:true};
  const links = card.url + '\n' + second.url;
  await client.handoff('links', [card], config);
  await client.handoff('links', [card,second], config);
  await client.handoff('mail', [card], config);
  await client.handoff('whatsapp', [card,second], config);
  await client.handoff('copy', [card,second], config);
  assert.deepEqual(events, [
    {format:'url',content:card.url}, {format:'text',content:links},
    {service:'mail',text:card.url}, {service:'whatsapp',text:links}, links
  ]);
  await assert.rejects(client.handoff('links', []));
  await assert.rejects(client.handoff('mail', [{url:'file:///private'}]));
  await assert.rejects(client.handoff('sms-from-untrusted-page', [card]));
  const tooLong = await client.handoff('mail', [{url:'https://example.org/'+'a'.repeat(1900)}]);
  assert.match(tooLong, /Copy/);
  assert.equal(events.length, 5);
});

test('native attachments exactly match the reviewed export and default to no notes', async () => {
  const events = [];
  const {handoff} = shareClient({desktop:{shareNative:value=>events.push(value)}});
  for (const format of ['html','json']) {
    await handoff(format, [card]);
    assert.equal(events.at(-1).format, format);
    assert.equal(events.at(-1).content, exportShare(format, [card]));
    assert.doesNotMatch(events.at(-1).content,/private-why|private-notes/);
    const chosen = {...card, notes:'a'.repeat(M.NOTE_LIMIT-5)+'final',why:''};
    await handoff(format, [chosen], {notes:true});
    assert.ok(events.at(-1).content.includes('final'));
  }
});

test('browser Web Share checks the exact payload before presenting an OS menu', async () => {
  const sent = [];
  const navigator = {canShare:data=>!data.files, share:data=>sent.push(data)};
  class File {constructor(contents, name) {this.contents=contents;this.name=name;}}
  const {handoff} = shareClient({navigator, File});
  await handoff('links', [card]);
  assert.deepEqual(Object.keys(sent[0]), ['url']);
  assert.equal(sent[0].url, card.url);
  assert.match(await handoff('html', [card]), /save the file/);
  assert.equal(sent.length, 1);
  navigator.canShare = () => true;
  await handoff('json', [card]);
  assert.equal(sent.at(-1).files[0].name,'Mimati-share.json');
  assert.equal(sent.at(-1).files[0].contents[0],exportShare('json',[card]));
});
