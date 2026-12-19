import { makeDraft } from './capture.mjs';

const handoff = chrome.runtime.getURL('open.html');
const pending = new Map();
const lifetime = 60_000;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    for (const [id, title] of [
      ['page', 'Clip page to Mimati'],
      ['link', 'Clip link to Mimati'],
      ['selection', 'Clip selection to Mimati']
    ]) {
      chrome.contextMenus.create({ id, title, contexts: [id],
        documentUrlPatterns: ['https://*/*', 'http://*/*'] });
    }
  });
});

async function clip(tab, info) {
  // The handoff tab gets a random ticket. Personal selections and addresses
  // are kept out of the tab's URL and are never persisted by the extension.
  const now = Date.now();
  for (const [key, item] of pending) if (item.expires <= now) pending.delete(key);
  const ticket = crypto.randomUUID();
  let payload;
  try { payload = makeDraft(tab, info); }
  catch (error) { payload = { error: error.message }; }
  pending.set(ticket, { payload, expires: now + lifetime });
  try {
    await chrome.tabs.create({ url: handoff + '#' + ticket, active: true });
    await chrome.action.setBadgeText({ text: '' });
    await chrome.action.setTitle({ title: 'Clip this page to Mimati' });
  } catch {
    pending.delete(ticket);
    await chrome.action.setBadgeText({ text: '!' });
    await chrome.action.setTitle({ title: 'Could not open a new tab. Try clipping again.' });
  }
}

chrome.action.onClicked.addListener(tab => clip(tab));
chrome.contextMenus.onClicked.addListener((info, tab) => clip(tab, info));

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== 'draft' || sender.id !== chrome.runtime.id ||
      sender.url?.split('#')[0] !== handoff || sender.frameId !== 0) return;
  const item = pending.get(message.ticket);
  pending.delete(message.ticket);
  respond(item && item.expires > Date.now() ? item.payload : null);
});
