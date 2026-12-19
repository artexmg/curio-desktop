'use strict';
// Run from the repository root with npx electron scripts/readme-screens.cjs.
// Captures the shipped desktop UI with sample data in an isolated profile.
const {app, BrowserWindow} = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('../dist/model.js');
require('../dist/share-art.js');
require('../dist/share.js');

const output = path.resolve(__dirname, '../docs/images');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'curio-readme-'));
app.setPath('userData', profile);
app.setPath('sessionData', profile);
const demo = globalThis.CurioModel.createDemo();
demo.settings.demoDismissed = true;
const examples = {
  cinema: {
    url: 'https://www.blackmagicdesign.com/products/davinciresolve/color',
    type: 'article',
    why: 'I want the last shot to feel like the first five minutes after sunset.',
    notes: 'Try a cool blue grade. Keep the kitchen window warm.',
    tags: ['Short film', 'Color']
  },
  agents: {
    title: 'A toolkit for building with agents',
    why: 'Try the code review workflow on my next side project.'
  },
  supper: {
    title: 'Something delicious for Sunday',
    why: 'Find a new way to cook the tomatoes from the garden.'
  },
  guitar: {
    title: 'Classical guitar lessons',
    why: 'Start each practice session with five minutes of fingerpicking.'
  },
  research: {
    title: 'The National Screening Room',
    url: 'https://www.loc.gov/collections/national-screening-room/',
    type: 'article', collectionId: 'film', tags: ['Archive', 'History'],
    why: 'Look at how early filmmakers framed a busy street.'
  },
  design: {
    title: 'Building a scene in Blender',
    url: 'https://docs.blender.org/manual/en/latest/render/lights/light_object.html',
    tags: ['Short film', 'Lighting'],
    why: 'Block out the kitchen before we set up the lights.',
    notes: 'Test a single lamp in the window. Leave the rest in shadow.'
  }
};
demo.items.forEach((card, i) => {
  const date = Date.UTC(2026, 8, 16 - i, 12);
  Object.assign(card, examples[card.id], {demo: false, createdAt: date, updatedAt: date});
});
fs.writeFileSync(path.join(profile, 'curio-library.json'), JSON.stringify(demo));
fs.mkdirSync(output, {recursive: true});
const page = globalThis.CurioShare.exportShare('html',
  demo.items.filter(i => i.tags.includes('Short film')),
  {title: 'Light after dusk', author:'Studio Finch', message:'For your curiosity.', notes: true, tags: true});
const examplesDir = path.resolve(__dirname, '../docs/examples');
fs.mkdirSync(examplesDir, {recursive: true});
fs.writeFileSync(path.join(examplesDir, 'light-after-dusk.html'), page.replace(/ +$/gm, '') + '\n');

async function photograph(web) {
  const run = code => web.executeJavaScript(code, true);
  const command = (method, params) => web.debugger.sendCommand(method, params);
  web.debugger.attach('1.3');
  // Use a fixed CSS viewport even on Retina displays and small CI desktops.
  async function resize(width, height) {
    await command('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: false
    });
    await command('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 2, y: 2});
  }
  async function capture(name, selector) {
    const clip = await run(`(async () => {
      document.activeElement?.blur();
      await document.fonts.ready;
      await Promise.all([...document.images].filter(img => img.getClientRects().length)
        .map(img => img.decode()));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!${JSON.stringify(selector || '')}) return {x:0, y:0, width:innerWidth, height:innerHeight};
      const r = document.querySelector(${JSON.stringify(selector || 'body')}).getBoundingClientRect();
      return {x:Math.floor(r.x) - 30, y:Math.floor(r.y) - 30,
        width:Math.ceil(r.width) + 60, height:Math.ceil(r.height) + 60};
    })()`);
    assert.ok(clip.x >= 0 && clip.y >= 0);
    if (name === 'theme') assert.ok(clip.width > 440 && clip.height > 500);
    else if (name === 'email') assert.ok(clip.width > 600 && clip.height > 560);
    else if (name === 'receive') assert.ok(clip.width > 400 && clip.height > 370);
    else if (name === 'about') assert.ok(clip.width > 380 && clip.height > 360);
    else assert.ok(clip.width > 800 && clip.height > 500);
    const {data} = await command('Page.captureScreenshot', {
      format: 'png', clip: {...clip, scale: 1}, captureBeyondViewport: true, fromSurface: true
    });
    const image = Buffer.from(data, 'base64');
    assert.ok(image.length > 12000, 'Unexpectedly small screenshot');
    fs.writeFileSync(path.join(output, name + '.png'), image);
    console.log(name, image.readUInt32BE(16), image.readUInt32BE(20), image.length, 'bytes');
  }
  const click = selector => run(`document.querySelector(${JSON.stringify(selector)}).click()`);
  await resize(1480, 1450);
  await run(`(async () => {
    while (!document.querySelector('[data-edit-item="cinema"]')) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    if (document.querySelectorAll('#cards article').length !== 6) throw Error('Unexpected library');
    await document.fonts.ready;
  })()`);
  const height = await run('Math.ceil(document.querySelector("main").getBoundingClientRect().bottom)');
  await resize(1480, height);
  await capture('library');
  await click('.device-button');
  await click('.appearance-picker [value="dark"]');
  await click('#small-dialog [data-small="close"]');
  const sort = value => run(`(() => {
    const control = document.querySelector('#sort');
    control.value = '${value}';
    control.dispatchEvent(new Event('change', {bubbles:true}));
  })()`);
  await sort('manual');
  await capture('dark');
  await sort('newest');
  await click('.device-button');
  await click('.appearance-picker [value="light"]');
  await click('#small-dialog [data-small="close"]');
  await click('.device-button');
  await click('[data-action="about"]');
  await capture('about', '#about-dialog[open]');
  await click('#about-dialog button');
  await click('.theme-picker [value="amate"]');
  await capture('theme', '#small-dialog[open]');
  await click('#small-dialog [data-small="close"]');
  await capture('amate');
  await click('.device-button');
  await click('.theme-picker [value="colibri"]');
  await click('#small-dialog [data-small="close"]');
  await resize(1260, 920);
  await click('[data-layout="compact"]');
  await capture('thumbnails');
  await click('[data-layout="text"]');
  await resize(1260, 865);
  assert.equal(await run('document.querySelectorAll("#cards img").length'), 0);
  await capture('text-list');
  await click('.library-toolbar [data-action="manage-types"]');
  await click('#add-type');
  await run(`(() => {
    const input = document.querySelector('.type-row:last-child input');
    input.value = 'Podcast';
    input.dispatchEvent(new Event('input', {bubbles:true}));
  })()`);
  await capture('types');
  await click('#type-form [data-small="close"]');
  await click('[data-layout="grid"]');
  await resize(1480, height);
  await click('[data-edit-item="cinema"]');
  await capture('editor', '#editor[open]');
  await click('#editor [data-editor="close"]');
  await resize(1280, 840);
  await click('[data-collection="film"]');
  await click('[data-topic="Short film"]');
  await click('[data-layout="list"]');
  assert.equal(await run('document.querySelectorAll("#cards article").length'), 2);
  await capture('collection');
  await resize(1280, 930);
  await click('[data-action="share-collection"]');
  await run(`(() => {
    const title = document.querySelector('#share-title');
    title.value = 'Light after dusk';
    title.dispatchEvent(new Event('input', {bubbles:true}));
    for(const [id, value] of [['share-author','Studio Finch'],['share-message','For your curiosity.']]){
      const input = document.getElementById(id);
      input.value=value;
      input.dispatchEvent(new Event('input', {bubbles:true}));
    }
  })()`);
  await click('#share-dialog input[name=notes]');
  await click('#share-dialog input[name=tags]');
  assert.equal(await run('document.querySelectorAll("#share-preview article").length'), 2);
  await run(`(async () => {
    for (let i = 0; i < 80 && !document.querySelector('#share-drag').draggable; i++) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    if (!document.querySelector('#share-drag').draggable) throw Error('Missing collection drag');
  })()`);
  await capture('sharing', '#share-dialog[open]');
  await resize(1280, 1100);
  await click('#share-email');
  assert.equal(await run('document.querySelectorAll("#email-preview a").length'), 3);
  await capture('email', '#email-dialog[open]');
  await click('#email-close');
  await resize(1280, 930);
  await click('#share-close');
  await run(`(async () => {
    while (document.getElementById('share-dialog')) await new Promise(resolve => setTimeout(resolve, 30));
    const transfer = new DataTransfer();
    transfer.items.add(new File([${JSON.stringify(page)}], 'Light after dusk.html', {type:'text/html'}));
    document.querySelector('#app').dispatchEvent(new DragEvent('drop', {dataTransfer:transfer, bubbles:true, cancelable:true}));
    for (let i=0; i<80 && !document.querySelector('#receive-add'); i++) {
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    if (!document.querySelector('#receive-add')) throw Error(document.querySelector('#toasts').textContent || 'Missing import preview');
  })()`);
  await capture('receive', '#small-dialog[open]');
  await click('#receive-preview [data-small="close"]');
  web.debugger.detach();

  // Verify what a friend sees by reopening the actual file in an isolated
  // browser window with no app bridge and no network.
  const reader = new BrowserWindow({width:1080, height:840, show:false,
    webPreferences:{offscreen:true, backgroundThrottling:false, sandbox:true, nodeIntegration:false, contextIsolation:true, partition:'readme-export'}});
  web = reader.webContents;
  web.session.enableNetworkEmulation({offline:true});
  await reader.loadFile(path.join(examplesDir, 'light-after-dusk.html'));
  web.debugger.attach('1.3');
  await resize(1080, 660);
  assert.equal(await run('document.querySelectorAll(".card-visual svg").length'), 2);
  assert.equal(await run('document.querySelector("footer a").href'), 'https://github.com/artexmg/mimati');
  await resize(1080, await run('Math.ceil(document.body.getBoundingClientRect().height)'));
  await capture('reader');
  web.debugger.detach();
  reader.destroy();
}

const timeout = setTimeout(() => {
  console.error('Screenshot capture timed out');
  app.exit(1);
}, 60000);
app.once('browser-window-created', (_event, window) => {
  window.webContents.once('did-finish-load', async () => {
    try {
      await photograph(window.webContents);
      clearTimeout(timeout);
      app.exit(0);
    } catch (error) {
      console.error(error);
      app.exit(1);
    }
  });
});
require('../desktop/main.cjs');
