import { WEB_APP, makeCapture, desktopCaptureUrl, webCaptureUrl } from './capture.mjs';

const form = document.querySelector('#capture-form');
const status = document.querySelector('#status');
const selectionButton = document.querySelector('#capture-selection');
const desktopButton = document.querySelector('#desktop');
const webButton = document.querySelector('#web');
webButton.hidden = !WEB_APP;
let sourceTabId;

function showStatus(message, error = false) {
  status.textContent = message;
  status.dataset.error = String(error);
}

async function initialize() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/^https?:\/\//i.test(tab.url || '')) {
      selectionButton.disabled = true;
      showStatus('Open a website to clip it. Browser settings and other internal pages cannot be saved.', true);
      return;
    }
    sourceTabId = tab.id;
    form.elements.url.value = tab.url;
    form.elements.title.value = (tab.title || '').slice(0, 300);
    form.elements.notes.focus();
  } catch {
    showStatus('Could not read this tab. You can paste a page address above.', true);
  }
}

selectionButton.addEventListener('click', async () => {
  if (!sourceTabId) return;
  selectionButton.disabled = true;
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: sourceTabId },
      func: () => window.getSelection()?.toString().slice(0, 6000) || ''
    });
    const selected = String(results?.[0]?.result || '').trim();
    if (!selected) {
      showStatus('Select a passage on the page, then reopen the clipper and add it.');
      return;
    }
    const current = form.elements.notes.value.trim();
    const combined = [current, selected].filter(Boolean).join('\n\n');
    form.elements.notes.value = combined.slice(0, 6000);
    showStatus(combined.length > 6000 ? 'Selected text added. Notes were limited to 6,000 characters.' : 'Selected text added to your notes.');
  } catch {
    showStatus('This page does not allow text capture. Copy and paste the passage into Notes instead.', true);
  } finally {
    selectionButton.disabled = false;
  }
});

async function openCapture(destination) {
  if (!form.reportValidity()) return;
  desktopButton.disabled = true;
  webButton.disabled = true;
  try {
    const capture = makeCapture(Object.fromEntries(new FormData(form)));
    const url = destination === 'desktop' ? desktopCaptureUrl(capture) : webCaptureUrl(capture);
    await chrome.tabs.create({ url });
    showStatus(destination === 'desktop'
      ? 'Opening Mimati. If your browser asks, allow it to open the desktop app.'
      : 'Opening the clipping in Mimati. Review it there, then save.');
  } catch (error) {
    showStatus(error?.message || 'Could not open Mimati. Check that the app is installed.', true);
  } finally {
    desktopButton.disabled = false;
    webButton.disabled = false;
  }
}

form.addEventListener('submit', event => { event.preventDefault(); openCapture('desktop'); });
webButton.addEventListener('click', () => openCapture('web'));
initialize();
