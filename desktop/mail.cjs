'use strict';

const {spawn} = require('node:child_process');
const path = require('node:path');
require('../dist/model.js');
require('../dist/mail-preview.js');

const unavailable = () => Error('Could not open an email draft.');

function subjectFor(title) {
  const value = typeof title === 'string' ? title.slice(0, 80) : '';
  return value.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/gu, ' ')
    .replace(/\s+/g, ' ').trim() || 'Shared collection';
}

function handoff(helper, payload, launch) {
  return new Promise((resolve, reject) => {
    // No private paths, URLs or note text in command arguments or logs.
    const child = launch(helper, ['--draft'], {
      shell:false, windowsHide:true, stdio:['pipe', 'ignore', 'ignore']
    });
    let finished = false;
    function finish(opened, stop = false) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (opened) resolve({opened:true});
      else reject(unavailable());
      if (stop && !child.killed) {
        try { child.kill('SIGKILL'); } catch { /* Already gone. */ }
      }
    }
    const fail = () => finish(false, true);
    const timer = setTimeout(fail, 30000).unref();
    child.on('error', fail);
    child.once('close', (code, signal) => finish(code === 0 && !signal));
    try {
      child.stdin.on('error', fail);
      child.stdin.end(payload, 'utf8');
    } catch { fail(); }
  });
}

function createMailer({platform, helper, launch = spawn}) {
  const paths = platform === 'win32' ? path.win32 : path.posix;
  let active = false;
  return async (file, preview) => {
    if (active || !['darwin', 'win32'].includes(platform)) throw unavailable();
    active = true;
    try {
      if (!paths.isAbsolute(helper) || !paths.isAbsolute(file) ||
          paths.extname(file) !== '.html' || file.includes('\0')) throw unavailable();
      // Only the main process supplies the attachment path and renders the
      // escaped email body. Never pass renderer-provided markup or headers.
      const {html, text} = globalThis.MimatiMail.preview(preview);
      const payload = JSON.stringify({subject:subjectFor(preview.title), html, text, file});
      return await handoff(helper, payload, launch);
    } catch {
      throw unavailable();
    } finally {
      active = false;
    }
  };
}

module.exports = {createMailer};
