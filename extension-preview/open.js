const byId = id => document.getElementById(id);
byId('close').addEventListener('click', () => window.close());

async function openDraft() {
  const ticket = location.hash.slice(1);
  const draft = ticket && await chrome.runtime.sendMessage({ type: 'draft', ticket });
  history.replaceState(null, '', location.pathname);
  if (!draft || draft.error) {
    byId('headline').textContent = 'Try clipping again';
    byId('detail').textContent = draft?.error || 'This draft expired. Return to your page and click the Mimati icon again.';
    return;
  }

  byId('headline').textContent = 'Review your draft in Mimati';
  byId('domain').textContent = draft.domain;
  byId('title').textContent = draft.title;
  byId('source').hidden = false;
  byId('detail').textContent = 'If your browser asks, allow it to open Mimati. Choose Save in the app to keep this clipping.';
  const open = byId('open');
  open.href = draft.deepLink;
  open.hidden = false;
  byId('help').hidden = false;
  // A browser can require another gesture to launch a custom protocol.
  // Leave the real link available even when automatic launch is blocked.
  open.click();
}
openDraft().catch(() => {
  byId('headline').textContent = 'Couldn’t open your draft';
  byId('detail').textContent = 'Launch the desktop app and try clipping the page again.';
});
