'use strict';
// Launch the actual app on a disposable Electron profile. Record the URL at
// the OS handoff so tests never launch the runner's default browser.
const {app, BrowserWindow, dialog, shell, Menu} = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {validateSnapshot, materialize} = require('../desktop/sync-merge.cjs');
const {validateLibrary} = require('../desktop/library.cjs');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'curio-links-'));
const cloud = fs.mkdtempSync(path.join(os.tmpdir(), 'curio-cloud-'));
app.setPath('userData', profile);
app.setPath('sessionData', profile);
const opened = [];
const projectUrl = 'https://github.com/artexmg/mimati';
shell.openExternal = async url => { opened.push(url); };
// Keep the real IPC, thumbnail generation and export paths. Stub the network
// before main.cjs imports it, and never open a native picker during the test.
const previewRequests = [];
const cover = fs.readFileSync(path.join(__dirname, '../dist/assets/icon.png')).toString('base64');
require('../desktop/metadata.cjs').getSharePreview = async url => {
  previewRequests.push(url);
  return url.startsWith('https://example.org/curio-demo') ? 'data:image/png;base64,' + cover : '';
};
const shared = format => path.join(profile, 'Shared.' + format);
dialog.showSaveDialog = async (_win, options) => {
  const format = options.filters[0].extensions[0];
  assert.ok(['html', 'json'].includes(format));
  return {canceled: false, filePath: shared(format)};
};
dialog.showOpenDialog = async (_win, options) => {
  assert.ok(options.properties.includes('openDirectory'));
  return {canceled: false, filePaths: [cloud]};
};
let confirmations = 0;
dialog.showMessageBox = async (_win, options) => {
  assert.match([options.title, options.message, options.detail].join(' '), /sync/i);
  confirmations++;
  return {response: 0};
};

// Run in both the share dialog and the separately reopened file. Measuring
// the SVG geometry catches missing sprite targets even if the frame has size.
async function readVisuals(container) {
  const cards = Array.from(container.querySelectorAll('article'));
  return Promise.all(cards.map(async card => {
    const link = card.querySelector('a[href]');
    const visual = card.querySelector('.card-visual img, .card-visual svg');
    if (!link || !visual) throw Error('Missing card destination or visual');
    const box = visual.getBoundingClientRect();
    if (!(box.width > 0 && box.height > 0)) throw Error('Invisible card visual');
    if (visual instanceof HTMLImageElement) {
      visual.loading = 'eager';
      await visual.decode();
      if (!visual.src.startsWith('data:image/') || !visual.naturalWidth) throw Error('Missing embedded cover');
      return {url:link.href, kind:'thumbnail', width:visual.naturalWidth, height:visual.naturalHeight};
    }
    const drawing = visual.getBBox();
    if (!(drawing.width > 0 && drawing.height > 0)) throw Error('Empty illustration');
    return {url:link.href, kind:'illustration', target:visual.querySelector('use')?.getAttribute('href')};
  }));
}

async function verifySavedPage(url, expected) {
  const reader = new BrowserWindow({
    show:false, width:1200, height:900,
    webPreferences:{partition:'curio-reader-test', sandbox:true, contextIsolation:true, nodeIntegration:false}
  });
  const contacted = [];
  const destinations = [];
  const web = reader.webContents;
  web.session.enableNetworkEmulation({offline:true});
  web.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']}, (details, done) => {
    contacted.push(details.url);
    done({cancel:true});
  });
  web.setWindowOpenHandler(({url}) => { destinations.push(url); return {action:'deny'}; });
  try {
    await reader.loadFile(shared('html'));
    const actual = await web.executeJavaScript('(' + readVisuals.toString() + ')(document)');
    assert.deepEqual(actual, expected, 'Offline HTML and the preview should show the same cards');
    assert.equal(actual.filter(card => card.kind === 'illustration').length, 2);
    assert.equal(actual.find(card => card.url === url)?.kind, 'thumbnail');
    await web.executeJavaScript("document.querySelector('article .card-visual img').click()", true);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.deepEqual(destinations, [url], 'Clicking the preview should open the original page');
    await web.executeJavaScript("document.querySelector('footer a[data-curio-project]').click()", true);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.deepEqual(destinations, [url, projectUrl], 'The footer should open the official repository');
    assert.deepEqual(contacted, [], 'The reader must be independent of network requests');
  } finally { reader.destroy(); }
}

async function exerciseLibrary(visuals, repo) {
  const el = selector => document.querySelector(selector);
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const pause = () => new Promise(resolve => setTimeout(resolve, 50));
  const until = async (ready, message) => {
    for (let i = 0; i < 100; i++) {
      if (ready()) return;
      await pause();
    }
    throw Error(message);
  };
  const drop = async (target, entries, file) => {
    const dt = new DataTransfer();
    for (const [type, value] of Object.entries(entries)) dt.setData(type, value);
    if (file) dt.items.add(file);
    for (const type of ['dragover', 'drop']) {
      const allowed = target.dispatchEvent(new DragEvent(type, {dataTransfer: dt, bubbles: true, cancelable: true}));
      check(!allowed, 'Default navigation was not suppressed on ' + type);
    }
    await pause();
  };
  const url = 'https://example.org/curio-demo?item=1&view=2#section';
  const fill = (field, text) => {
    field.value = text;
    field.dispatchEvent(new Event('input', {bubbles:true}));
  };
  const count = selector => document.querySelectorAll(selector).length;
  const notes = () => el('#editor [name="notes"]');
  const editor = el('#editor');
  await until(() => el('[data-item]'), 'Library failed to load');
  const originalCount = count('#cards a.card-link');
  const coverHeight = () => el('#cards .card-cover img').getBoundingClientRect().height;
  const largeHeight = coverHeight();
  el('[data-layout="compact"]').click();
  check(coverHeight() > 0 && coverHeight() < largeHeight, 'Expected smaller thumbnails');
  el('[data-layout="text"]').click();
  check(!el('#cards img') && count('#cards a.card-link') === originalCount, 'Text view should keep links without covers');
  check(el('#cards [data-tag]') && el('#cards [data-edit-item]') && el('#cards [data-share-item]'),
    'Text view lost tags or card actions');
  const sort = value => {
    el('#sort').value = value;
    el('#sort').dispatchEvent(new Event('change', {bubbles:true}));
  };
  const ids = () => Array.from(document.querySelectorAll('#cards [data-item]'), card => card.dataset.item);
  const before = ids();
  const firstDate = el('#cards time').dateTime;
  sort('manual');
  const dt = new DataTransfer();
  const drag = (target, name) => target.dispatchEvent(new DragEvent(name, {dataTransfer:dt, bubbles:true, cancelable:true}));
  drag(el('#cards [data-move-item]'), 'dragstart');
  const destination = el('#cards .save-card:nth-child(3)');
  check(!drag(destination, 'dragover') && destination.dataset.insert === 'after', 'Missing manual drop target');
  check(el('#link-drop-hint').hidden, 'Internal move was mistaken for a URL');
  check(!drag(destination, 'drop') && !editor.open && ids()[2] === before[0], 'Drop did not move the card');
  el('[data-layout="grid"]').click();
  check(coverHeight() === largeHeight, 'Grid view did not restore covers');
  check(ids()[2] === before[0], 'Changing layouts lost the custom order');
  el('#cards .save-card:nth-child(3) [data-move-item]').dispatchEvent(
    new KeyboardEvent('keydown', {key:'ArrowUp', bubbles:true, cancelable:true}));
  check(ids()[1] === before[0] && document.activeElement.dataset.moveItem === before[0], 'Keyboard move or focus failed');
  document.activeElement.click();
  fill(el('.move-dialog input'), '1');
  el('.move-dialog [type="submit"]').click();
  check(ids().join() === before.join() && el('#cards time').dateTime === firstDate, 'Moving changed the edit date or lost a card');
  sort('newest');

  const stored = async id => (await window.curioDesktop.loadLibrary()).items.find(item => item.id === id);
  const legacy = await stored('guitar');
  const combined = legacy.why + '\n\n' + legacy.notes;
  const guitar = () => el('#cards [data-item="guitar"]');
  guitar().querySelector('[data-edit-item]').click();
  check(legacy.why && legacy.notes && count('#editor textarea') === 1 && !el('#editor [name=why]') &&
    notes().value === combined, 'Both parts of a legacy note must appear in one field');
  check(count('#editor .saved-date time') === 2 && el('#editor .saved-date time:last-child').dateTime ===
    new Date(legacy.updatedAt).toISOString(), 'Original edit date missing from editor');
  fill(notes(), combined + '\nPractice this evening.');
  el('#submit-save').click();
  await until(() => !editor.open, 'Could not save a combined note');
  const edited = await stored('guitar');
  check(!edited.why && edited.notes === combined + '\nPractice this evening.', 'Editing lost or duplicated prior text');
  check(edited.createdAt === legacy.createdAt && edited.updatedAt > legacy.updatedAt &&
    guitar().querySelector('time').dateTime === new Date(edited.updatedAt).toISOString(), 'Edit date did not update');
  sort('updated');
  check(ids()[0] === 'guitar', 'Last edited sort ignored the change');
  sort('newest');

  const disposable = 'https://example.org/mimati-delete-test';
  await drop(el('#cards'), {'text/uri-list':disposable});
  fill(el('#item-title'), 'Disposable test save');
  el('#submit-save').click();
  await until(() => !editor.open, 'Could not create the disposable save');
  const temporaryCard = () => el('a.card-link[href="' + disposable + '"]')?.closest('[data-item]');
  const disposableId = temporaryCard().dataset.item;
  temporaryCard().querySelector('[data-delete-item]').click();
  check(!editor.open && el('#small-dialog[open] p').textContent.includes('Disposable test save'),
    'Direct deletion should confirm the chosen save without opening the editor');
  el('#small-dialog [data-small=close]').click();
  check(temporaryCard() && await stored(disposableId), 'Cancel removed the save');
  temporaryCard().querySelector('[data-delete-item]').click();
  el('#confirm-action').click();
  await until(() => !temporaryCard(), 'Confirmed deletion did not update the library');
  check(!editor.open && !await stored(disposableId) && count('#cards [data-item]') === originalCount,
    'Direct delete changed the wrong save or left the deleted note on disk');

  el('.device-button').click();
  const theme = () => document.documentElement.dataset.theme;
  const appearance = () => document.documentElement.dataset.appearance;
  check(theme() === 'colibri', 'New profiles should open in Colibrí');
  const light = getComputedStyle(document.body).backgroundColor;
  el('.appearance-picker [value=dark]').click();
  check(appearance() === 'dark' && localStorage.getItem('mimati.appearance') === 'dark' &&
    getComputedStyle(document.body).backgroundColor !== light, 'Dark mode did not apply and persist');
  el('.theme-picker [value=amate]').click();
  check(theme() === 'amate' && localStorage.getItem('mimati.theme') === 'amate', 'Amate did not persist');
  check(appearance() === 'dark', 'Changing the palette reset dark mode');
  el('.appearance-picker [value=system]').click();
  check(appearance() === (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'), 'System appearance ignored the OS');
  el('.appearance-picker [value=light]').click();
  check(appearance() === 'light' && theme() === 'amate', 'Light mode did not keep Amate');
  check(el('.brand img').src.endsWith('/icon-amate.svg'), 'Amate sidebar icon missing');
  check(el('#about-dialog img').src === el('.brand img').src, 'About and sidebar disagree');
  el('.theme-picker [value=colibri]').click();
  check(theme() === 'colibri' && el('.brand img').src.endsWith('/icon.svg'), 'Colibrí not restored');
  el('[data-action="about"]').click();
  check(el('#about-dialog[open] strong')?.textContent === 'Artlabs', 'Author missing from About');
  check(el('#about-version').textContent === 'Version ' + window.curioDesktop.version, 'Wrong version in About');
  check(el('#about-license').href === repo + '#license', 'Wrong license link');
  check(el('.about-promise').textContent === 'Open source. Runs locally. No login. No nonsense.', 'Missing About message');
  check(el('#about-guide').href === repo + '/blob/main/docs/guide.md', 'Wrong guide link');
  check(el('#about-download').href === repo + '/releases/latest', 'Wrong release link');
  el('#about-project').click();
  await pause();
  el('#about-dialog button').click();
  check(!el('#about-dialog').open && el('#small-dialog').open, 'Closing About should return to settings');
  el('[data-update="show"]').click();
  await until(() => el('.updates-panel a')?.href === repo + '/releases/latest',
    'Public release link is missing');
  check(!el('.updates-panel input, .updates-panel [data-update="token"]'), 'Unexpected credential setup');
  check(el('.updates-panel').textContent.includes(window.curioDesktop.version), 'Wrong installed version in settings');
  const updater = await window.curioDesktop.updates('state');
  check(updater.status === 'unsupported' && !updater.enabled, 'Source builds must never install updates');
  el('[data-update="back"]').click();
  el('#small-dialog [data-small="close"]').click();
  await drop(el('#app'), {'text/uri-list': 'javascript:alert(1)'});
  check(!editor.open, 'Unsafe URL opened the editor');
  const group = el('[data-collection="film"]');
  const collectionId = group.dataset.collection;
  group.click();
  const closeShare = async () => {
    el('#share-close').click();
    await until(() => !el('#share-dialog'), 'Share dialog did not close');
  };
  const saveShare = async format => {
    check(el('#share-dialog[open]'), 'Share dialog did not open');
    check(!el('#share-dialog fieldset input:checked'), 'Private fields must be opt-in');
    check(!el('#share-preview').textContent.includes('My original notes'), 'Preview exposed private notes');
    el('#share-dialog [data-format="' + format + '"]').click();
    await until(() => !el('#share-dialog').inert, 'Share export did not finish');
    await closeShare();
  };
  check(!el('[data-topic="Technique"]'), 'Tag filters must stay within the collection');
  el('[data-topic="Color"]').click();
  check(count('#cards [data-item]') === 1 && el('[data-item="cinema"]'), 'Tag filter did not narrow the collection');
  el('[data-action="share-collection"]').click();
  check(count('#share-dialog input[name=card]:checked') === 1, 'Sharing ignored the active filter');
  await closeShare();
  el('[data-topic=""]').click();
  check(count('#cards [data-item]') === 2, 'Clearing the tag did not restore the collection');
  await drop(el('#cards'), {'text/uri-list': url, 'text/plain': url,
    'text/html': '<a href="https://example.org/curio-demo?item=1&amp;view=2#section">A test link</a>'});
  check(editor.open && el('#item-url').value === url, 'Dropped link missing from draft');
  check(el('#item-title').value === 'A test link', 'Dropped link lost its label');
  check(el('#editor [name="collectionId"]').value === collectionId, 'Current collection was lost');
  notes().value = 'My original notes';
  await drop(notes(), {'text/plain': 'https://example.com/reference'});
  check(notes().value === 'My original notes\nhttps://example.com/reference', 'Additional link overwrote notes');
  check(el('#item-url').value === url, 'Additional link replaced the destination');
  el('#submit-save').click();
  await until(() => !editor.open, 'Could not save link');
  const card = () => el('a.card-link[href="' + url + '"]')?.closest('[data-item]');
  check(card(), 'Saved card missing');
  el('[data-action="share-collection"]').click();
  check(count('#share-dialog input[name=card]:checked') === 3, 'Wrong cards in the collection share');
  await until(() => count('#share-preview article .card-visual') === 3 && el('#share-fetch:enabled'),
    'Cards need offline previews before fetching');
  el('#share-fetch').click();
  await until(() => {
    const img = el('#share-preview article .card-visual img');
    return img?.complete && img.naturalWidth && el('#share-dialog [data-format=html]:enabled');
  }, 'The website thumbnail did not load');
  const previews = await visuals(el('#share-preview'));
  check(previews.length === 3, 'Expected three preview cards');
  check(!el('#share-author').value, 'The first share should not infer a personal name');
  fill(el('#share-author'), 'Studio Finch');
  fill(el('#share-message'), 'Enjoy the screening.');
  const preview = el('#share-preview').textContent;
  check(preview.includes('Curated by Studio Finch') && preview.includes('Enjoy the screening.'),
    'The live preview missed the signature');
  check(el('#share-preview footer a[data-curio-project]')?.href === repo, 'Missing project link in preview');
  const bookmarks = parseBookmarks(el('#share-preview').innerHTML).items;
  check(bookmarks.length === 3 && !bookmarks.some(item => item.url === repo), 'Footer imported as a bookmark');
  check(parseBookmarks('<a href="' + repo + '">My own bookmark</a>').items.length === 1,
    'A deliberately saved link to Curio should still import');
  await saveShare('html');
  card().querySelector('button[data-share-item]').click();
  check(count('#share-dialog input[name=card]:checked') === 1, 'Single-card share included other cards');
  check(el('#share-author').value === 'Studio Finch' && !el('#share-message').value,
    'Only the last exported name should carry over');
  fill(el('#share-message'), 'A private greeting.');
  check(!el('#share-dialog input[name=why]'), 'Share should have a single Notes control');
  const includeNotes = el('#share-dialog input[name=notes]');
  includeNotes.click();
  check(el('#share-preview').textContent.includes('My original notes'), 'Opted-in notes missing');
  el('#share-send').click();
  check(el('#send-dialog[open] [data-send=copy]'), 'Link sharing choices missing');
  if (['darwin','win32'].includes(window.curioDesktop.platform)) {
    check(el('#send-dialog [data-send=links]') && el('#send-dialog [data-send=html]') &&
      el('#send-dialog [data-send=json]'), 'Native share options missing');
  }
  // shell.openExternal is intercepted above. Never call a real messaging app.
  for (const target of ['whatsapp','mail']) {
    el('#send-dialog [data-send=' + target + ']').click();
    await until(() => !el('#send-dialog').inert, 'Message draft did not return');
    check(el('#send-feedback').textContent.includes('recipient'), 'Message draft failed');
  }
  el('#send-dialog [data-dismiss]').click();
  await until(() => !el('#send-dialog'), 'Share choices did not dismiss');
  includeNotes.click();
  await saveShare('json');

  const showSync = () => el('.sidebar [data-sync="show"]').click();
  const syncButton = name => el('#small-dialog .sync-panel [data-sync="' + name + '"]:enabled');
  const closeSync = () => el('#small-dialog [data-small="close"]').click();
  showSync();
  await until(() => syncButton('connect'), 'Sync must be opt-in');
  syncButton('connect').click();
  await until(() => syncButton('check') && syncButton('disconnect'), 'Could not connect a private sync folder');
  closeSync();
  card().querySelector('.favorite-button').click();
  await until(() => card()?.querySelector('[aria-pressed="true"]'), 'Favorite control failed');
  showSync();
  await until(() => syncButton('check'), 'Sync now unavailable after editing a card');
  syncButton('check').click();
  await until(() => syncButton('disconnect') && syncButton('check'), 'Sync did not finish');
  syncButton('disconnect').click();
  await until(() => syncButton('connect'), 'Sync did not disconnect');
  closeSync();
  card().querySelector('[data-edit-item]').click();
  check(editor.open && notes().value.includes('My original notes'), 'Edit control failed');
  el('#editor [data-editor="close"]').click();
  card().querySelector('.card-cover').click();
  check(!editor.open, 'Card click opened the editor');
  await pause();
  el('[data-layout="list"]').click();
  card().querySelector('a.card-link').click();
  check(!editor.open, 'Title click opened the editor');
  await drop(el('#cards'), {'text/plain': url});
  check(editor.open && notes().value.includes('My original notes'), 'Duplicate should find existing note');
  el('#editor [data-editor="close"]').click();
  el('.library-toolbar [data-action="manage-types"]').click();
  el('#add-type').click();
  const names = Array.from(document.querySelectorAll('#type-form .type-name'));
  check(names.length === 8, 'Expected a new eighth type');
  fill(names.at(-1), 'Screening');
  el('#type-form [type="submit"]').click();
  await until(() => !el('#small-dialog').open, 'Could not save the new type');
  el('.add-save').click();
  check([...el('#item-type').options].some(option => option.text === 'Screening'), 'New type missing in the editor');
  await drop(el('#item-url'), {'text/html': '<a href="https://example.org/hello">Hello</a>'});
  check(el('#item-url').value === 'https://example.org/hello', 'HTML-only drop failed');
  const shortcut = new File(['[InternetShortcut]\r\nURL=https://example.org/shortcut#ok'], 'Example.url');
  await drop(editor, {}, shortcut);
  check(notes().value === 'https://example.org/shortcut#ok', 'Shortcut failed');
  return {url, previews};
}

const timer = setTimeout(() => { console.error('Link interaction check timed out'); app.exit(1); }, 45000);
app.once('browser-window-created', (_event, win) => {
  win.webContents.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},
    (_details, done) => done({cancel:true}));
  win.webContents.once('did-finish-load', async () => {
    try {
      const {url, previews} = await win.webContents.executeJavaScript(
        '(' + exerciseLibrary.toString() + ')(' + readVisuals.toString() + ',' + JSON.stringify(projectUrl) + ')', true);
      assert.deepEqual(opened, [projectUrl, 'whatsapp://send?text=' + encodeURIComponent(url),
        'mailto:?body=' + encodeURIComponent(url), url, url]);
      const item = Menu.getApplicationMenu().getMenuItemById('about-curio');
      assert.equal(item.label, 'About Mimati');
      item.click();
      await win.webContents.executeJavaScript(`(async () => {
        const about = document.querySelector('#about-dialog');
        for (let i = 0; i < 60 && !about.open; i++) await new Promise(resolve => setTimeout(resolve, 50));
        if (!about.open) throw Error('Native menu did not open About');
        about.querySelector('button').click();
        const note = document.querySelector('#editor[open] [name=notes]');
        if (note?.value !== 'https://example.org/shortcut#ok') throw Error('About disrupted the draft');
      })()`);
      console.log('About opens from settings and the native menu, links to GitHub and preserves the draft.');
      const data = JSON.parse(fs.readFileSync(path.join(profile, 'curio-library.json'), 'utf8'));
      assert.equal(data.items.filter(item => item.url === url).length, 1);
      assert.ok(data.items.find(item => item.url === url).favorite);
      const page = fs.readFileSync(shared('html'), 'utf8');
      assert.match(page, /<!doctype html>/i);
      assert.equal((page.match(/<article>/g) || []).length, 3);
      assert.ok(page.includes(url.replace('&', '&amp;')));
      assert.ok(page.includes('Studio Finch') && page.includes('Enjoy the screening.'), 'Missing byline or message in HTML');
      assert.doesNotMatch(page, /<script|My original notes|example\.com\/reference|Explore the official Resolve|github\.com\/microsoft/i);
      assert.ok(previewRequests.includes(url), 'The selected link did not reach the preview service');
      await verifySavedPage(url, previews);
      console.log('Reopened the HTML offline and checked the thumbnail, illustrations, original link and GitHub footer.');
      const packet = validateLibrary(JSON.parse(fs.readFileSync(shared('json'), 'utf8')));
      assert.doesNotMatch(JSON.stringify(packet), /Studio Finch|Enjoy the screening|A private greeting/);
      assert.deepEqual(packet.items.map(item => item.url), [url]);
      assert.equal(packet.items[0].notes, '');
      assert.equal(packet.collections.length, 1);
      assert.ok(confirmations > 0, 'Sync requires confirmation');
      const folder = path.join(cloud, 'Curio Sync');
      const snapshots = fs.readdirSync(folder).filter(name => /^device-[a-f0-9-]+\.json$/.test(name));
      assert.equal(snapshots.length, 1, 'Expected one copy in the folder after disconnect');
      const synced = materialize(validateSnapshot(JSON.parse(fs.readFileSync(path.join(folder, snapshots[0]), 'utf8'))));
      assert.ok(synced.items.find(item => item.url === url)?.favorite, 'Sync missed a new favorite');
      fs.rmSync(cloud, {recursive: true, force: true});
      console.log('Electron passed collection filtering, private HTML/JSON sharing, folder sync and disconnect.');
      console.log('Electron passed manual ordering, merged notes, edit dates, direct deletion and appearance changes.');
      console.log('Electron passed URL drops, save, edit, favorites and two external browser handoffs.');
      clearTimeout(timer);
      app.exit(0);
    } catch (error) {
      console.error(error);
      app.exit(1);
    }
  });
});
require('../desktop/main.cjs');
