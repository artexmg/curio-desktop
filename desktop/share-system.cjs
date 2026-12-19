'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {randomUUID} = require('node:crypto');
require('../dist/model.js');

function validateShareFile(format, content) {
  if (format !== 'html' || typeof content !== 'string' || !content.startsWith('<!doctype html>') ||
      Buffer.byteLength(content) > 250 * 1024 * 1024) throw Error('Invalid share page.');
}

const unavailable = () => Error('Sharing is unavailable. Save a copy to send instead.');

// Only a fixed, local executable and a known mode enter the command line.
// Keep URLs, selected notes and temporary paths off it, even on errors.
function openWindows(helper, payload, launch, session, onClose) {
  return new Promise((resolve, reject) => {
    const child = launch(helper, ['--file'], {shell:false, stdio:['pipe', 'pipe', 'ignore']});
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
  const files = await fs.readdir(directory, {withFileTypes:true}).catch(() => []);
  for (const file of files) {
    // Older releases could also leave a JSON attachment after an abrupt quit.
    if (file.isFile() && (file.name.endsWith('.html') || file.name === 'Mimati-share.json')) {
      await fs.unlink(path.join(directory, file.name)).catch(() => {});
    }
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

function createSharing({directory, platform, ShareMenu, helper, dragIcon, launch = spawn}) {
  const root = path.join(directory, 'share-drafts');
  const ready = clearStale(root).catch(() => {});
  const drafts = new Set();
  const drags = new Map();
  let active, closed = false;

  // Revoke the renderer token immediately, even if a write is still pending.
  function unbind(session) {
    if (!session.win) return;
    if (drags.get(session.win) === session) drags.delete(session.win);
    session.win.removeListener?.('closed', session.release);
    delete session.win;
    delete session.release;
  }

  function discard(session) {
    if (session.cleanup) return session.cleanup;
    unbind(session);
    clearTimeout(session.timer);
    session.cleanup = (async () => {
      await session.write?.catch(() => {});
      if (session.folder) await removeDraft(session.folder);
      drafts.delete(session);
    })();
    return session.cleanup;
  }

  function expire(session) {
    clearTimeout(session.timer);
    session.timer = setTimeout(() => discard(session), 5 * 60 * 1000).unref();
  }

  async function createDraft(session, title, content) {
    await ready;
    if (closed || session.cleanup) throw unavailable();
    await fs.mkdir(root, {mode:0o700, recursive:true});
    if (!(await fs.lstat(root)).isDirectory()) throw unavailable();
    session.folder = await fs.mkdtemp(path.join(root, 'draft-'));
    if (closed || session.cleanup) throw unavailable();
    const file = path.join(session.folder, globalThis.CurioModel.shareFilename(title));
    await fs.writeFile(file, content, {flag:'wx', mode:0o600});
    return file;
  }

  function stage(session, {format, content, title}) {
    validateShareFile(format, content);
    drafts.add(session);
    session.write = createDraft(session, title, content);
    return session.write;
  }

  function cancelDrag(win, token) {
    const session = drags.get(win);
    if (!session || session.token !== token) return false;
    unbind(session);
    // After a drop, another app may still be copying the attachment.
    if (!session.used) void discard(session);
    return true;
  }

  // The file must already exist when the native drag gesture starts. Keep a
  // single immutable snapshot per window, identified by an opaque token.
  async function prepareDrag(win, output) {
    const previous = drags.get(win);
    if (previous) cancelDrag(win, previous.token);
    if (closed || win.isDestroyed() || !dragIcon || dragIcon.isEmpty?.()) throw unavailable();
    const session = {win, token:randomUUID()};
    session.release = () => cancelDrag(win, session.token);
    drags.set(win, session);
    win.once?.('closed', session.release);
    try {
      session.file = await stage(session, output);
      if (closed || win.isDestroyed() || drags.get(win) !== session) throw unavailable();
      expire(session);
      return session.token;
    } catch {
      await discard(session);
      throw unavailable();
    }
  }

  function startDrag(win, token) {
    const session = drags.get(win);
    if (closed || !session?.file || session.token !== token || win.isDestroyed()) return false;
    // The native drag can pump window events before startDrag returns.
    const previouslyUsed = session.used;
    session.used = true;
    expire(session);
    try {
      win.webContents.startDrag({file:session.file, icon:dragIcon});
      return true;
    } catch {
      session.used = previouslyUsed;
      cancelDrag(win, token);
      return false;
    }
  }

  // Only trusted main-process code receives the path. The compose callback
  // opens an unsent draft and returns its status to the caller.
  async function withAttachment(win, output, compose) {
    if (closed || win.isDestroyed()) throw unavailable();
    const session = {};
    try {
      const file = await stage(session, output);
      if (closed || win.isDestroyed()) throw unavailable();
      const result = await compose(file);
      if (!closed) expire(session);
      return result;
    } catch {
      await discard(session);
      throw unavailable();
    }
  }

  async function native(win, output) {
    if (closed || active || !['darwin', 'win32'].includes(platform)) throw unavailable();
    const session = active = {};
    const onClose = () => {
      if (active !== session) return;
      active = null;
      if (session.folder && !closed) expire(session);
    };
    try {
      const file = await stage(session, output);
      if (closed || win.isDestroyed()) throw unavailable();
      if (platform === 'win32') {
        await openWindows(helper, file, launch, session, onClose);
      } else {
        const menu = new ShareMenu({filePaths:[file]});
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

  async function dispose() {
    closed = true;
    const session = active;
    try { session?.close?.(); } catch {}
    await Promise.all([...drafts].map(discard));
  }
  return {native, prepareDrag, startDrag, cancelDrag, withAttachment, dispose};
}

module.exports = {createSharing, validateShareFile};
