'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {httpUrl, validateLibrary} = require('./library.cjs');

function validateShareFile(format, content) {
  if (!['html', 'json'].includes(format) || typeof content !== 'string' ||
      !content || Buffer.byteLength(content) > 250 * 1024 * 1024) throw Error('Invalid share file.');
  if (format === 'json') validateLibrary(JSON.parse(content));
  if (format === 'html' && !content.startsWith('<!doctype html>')) throw Error('Invalid share page.');
}

function checkText(text) {
  if (typeof text !== 'string' || !text.trim() || text.includes('\0') ||
      Buffer.byteLength(text) > 1024 * 1024) throw Error('Invalid share text.');
}

// The renderer supplies only the message body. No address, arbitrary URI,
// protocol options or account identifiers can be passed to the system.
function composeUrl(service, text) {
  checkText(text);
  const encoded = encodeURIComponent(text);
  if (encoded.length > 1800) throw Error('This message is too long. Copy it instead.');
  if (service === 'mail') return 'mailto:?body=' + encoded;
  if (service === 'whatsapp') return 'whatsapp://send?text=' + encoded;
  throw Error('Unsupported sharing service.');
}

const unavailable = () => Error('Sharing is unavailable. Copy the links or save a file instead.');

// Only a fixed, local executable and a known mode enter the command line.
// Keep URLs, selected notes and temporary paths off it, even on errors.
function openWindows(helper, mode, payload, launch, session, onClose) {
  return new Promise((resolve, reject) => {
    const child = launch(helper, ['--' + mode], {shell:false, stdio:['pipe', 'pipe', 'ignore']});
    const stop = session.close = () => { if (!child.killed) child.kill(); };
    const fail = () => { reject(unavailable()); stop(); };
    let timer = setTimeout(fail, 15000).unref();
    let response = '';
    child.once('error', fail);
    child.stdin.on('error', fail);
    child.stdout.on('error', fail);
    child.once('close', () => {
      clearTimeout(timer);
      reject(unavailable()); // No effect after the share sheet opened.
      onClose();
    });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      response += chunk;
      if (response.length > 32) return fail();
      if (!response.includes('\n')) return;
      if (!/^opened\r?\n$/.test(response)) return fail();
      clearTimeout(timer);
      timer = setTimeout(stop, 180000).unref();
      resolve();
    });
    child.stdin.end(payload, 'utf8');
  });
}

// The picker can dismiss before the receiving app reads an attachment.
// Keep only generated copies, briefly, inside the private device profile.
async function removeDraft(directory) {
  for (const suffix of ['html', 'json']) {
    await fs.unlink(path.join(directory, 'Mimati-share.' + suffix)).catch(() => {});
  }
  await fs.rmdir(directory).catch(() => {});
}

async function clearStale(root) {
  if (!(await fs.lstat(root)).isDirectory()) return;
  for (const entry of await fs.readdir(root, {withFileTypes:true})) {
    if (entry.isDirectory() && /^draft-[a-zA-Z0-9]{6}$/.test(entry.name)) {
      await removeDraft(path.join(root, entry.name));
    }
  }
}

function createSharing({directory, platform, ShareMenu, shell, helper, launch = spawn}) {
  const root = path.join(directory, 'share-drafts');
  const ready = clearStale(root).catch(() => {});
  const drafts = new Set();
  let active, closed = false;

  async function discard(session) {
    clearTimeout(session.timer);
    if (session.folder) await removeDraft(session.folder);
    drafts.delete(session);
  }

  async function createDraft(session, format, content) {
    await ready;
    await fs.mkdir(root, {mode:0o700, recursive:true});
    if (!(await fs.lstat(root)).isDirectory()) throw unavailable();
    session.folder = await fs.mkdtemp(path.join(root, 'draft-'));
    drafts.add(session);
    const file = path.join(session.folder, 'Mimati-share.' + format);
    await fs.writeFile(file, content, {flag:'wx', mode:0o600});
    return file;
  }

  async function native(win, {format, content}) {
    if (closed || active || !['darwin', 'win32'].includes(platform)) throw unavailable();
    const session = active = {};
    const onClose = () => {
      if (active !== session) return;
      active = null;
      if (session.folder && !closed) {
        session.timer = setTimeout(() => discard(session), 5 * 60 * 1000).unref();
      }
    };
    try {
      let mode = format, payload = content;
      if (format === 'url') payload = httpUrl(content).href;
      else if (format === 'text') checkText(content);
      else {
        validateShareFile(format, content);
        mode = 'file';
        session.write = createDraft(session, format, content);
        payload = await session.write;
      }
      if (closed || win.isDestroyed()) throw unavailable();
      if (platform === 'win32') {
        await openWindows(helper, mode, payload, launch, session, onClose);
      } else {
        const key = {url:'urls', text:'texts', file:'filePaths'}[mode];
        const menu = new ShareMenu({[key]:[payload]});
        session.close = () => menu.closePopup(win);
        menu.popup({window:win, callback:onClose});
      }
      return {opened:true}; // The OS does not tell us whether the user sent anything.
    } catch {
      if (active === session) active = null;
      await discard(session);
      throw unavailable();
    }
  }

  async function compose(win, {service, text}) {
    // A recipient-free sms: URL cannot reliably prefill a body. Let the user
    // choose Messages or another registered text target from the system sheet.
    if (service === 'sms') return native(win, {format:'text', content:text});
    if (closed || win.isDestroyed()) throw unavailable();
    const url = composeUrl(service, text);
    try { await shell.openExternal(url); }
    catch { throw unavailable(); }
    return {opened:true};
  }

  async function dispose() {
    closed = true;
    const session = active;
    try { session?.close?.(); } catch {}
    await session?.write?.catch(() => {});
    await Promise.all([...drafts].map(discard));
  }
  return {native, compose, dispose};
}

module.exports = {createSharing, validateShareFile};
