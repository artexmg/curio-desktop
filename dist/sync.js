(function () {
  'use strict';
  const api = window.curioDesktop?.sync;
  if (!api) return;
  let state = {enabled:false}, busy = false, error = '', timer, started = false;
  const free = () => !libraryBusy && !formBusy && !editor.open &&
    !document.querySelector('#share-dialog[open]') && (!small.open || small.querySelector('.sync-panel'));

  function summary() {
    let hint = state.enabled ? 'Connected to folder' : 'Set up device sync';
    if (busy) hint = 'Checking folder…';
    else if (error) hint = 'Sync needs attention';
    else if (state.lastCheck) hint = 'Checked ' + new Date(state.lastCheck).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'});
    for (const label of document.querySelectorAll('[data-sync-status]')) {
      label.textContent = hint;
      label.classList.toggle('sync-error', !!error);
    }
  }
  function paint() {
    summary();
    const panel = small.querySelector('.sync-panel');
    if (!panel || !small.open) return;
    panel.innerHTML = `
      <div class="small-title"><h2>Sync devices</h2>
        <button class="icon-button" data-small="close" aria-label="Close sync settings">×</button>
      </div>
      <div class="update-info ${error ? 'update-error' : ''}" role="status">
        <strong>${state.enabled ? 'Connected folder' : 'Local library'}</strong>
        ${state.enabled ? '<div class="sync-path">' + esc(state.folder) + '</div>' : ''}
        <div>${esc(error || (busy ? 'Checking the folder…' : !state.enabled
          ? 'Your library stays on this computer until you connect a folder.'
          : 'Mimati checks for changes after saves, when you return and every 30 seconds.'))}</div>
        ${state.enabled && state.lastCheck ? '<small>Folder checked ' + esc(new Date(state.lastCheck).toLocaleString()) +
          ' · ' + state.files + (state.files === 1 ? ' device file' : ' device files') + '</small>' : ''}
      </div>
      ${state.enabled ? `
        <p>On each other computer, select this same <b>Curio Sync</b> folder. Keep it available offline. Your cloud app handles transfers between computers.</p>
        <p>Edits and deletions sync too. If two devices change the same card independently, look for <b>[Conflict copy]</b> and review both versions.</p>` : `
        <ol>
          <li>Choose a private folder in OneDrive or Dropbox. Mimati creates a <b>Curio Sync</b> folder there.</li>
          <li>Wait for the folder to appear on your other computer. Keep it available offline.</li>
          <li>Open <b>Sync devices</b> there and choose the same <b>Curio Sync</b> folder to merge both libraries.</li>
        </ol>
        <p>Anyone who can access the folder can read and edit your entire library. To send a few cards, use <b>Share collection</b> instead.</p>`}
      <div class="update-actions">
        ${state.enabled ? '<button class="primary-button" data-sync="check">Sync now</button><button class="secondary-button" data-sync="disconnect">Disconnect</button>'
          : '<button class="primary-button" data-sync="connect">Choose sync folder</button>'}
      </div>
      <div class="update-nav"><button data-sync="back">← Settings</button></div>`;
    for (const b of panel.querySelectorAll('.update-actions button')) b.disabled = busy;
  }
  function schedule(delay = 450) {
    clearTimeout(timer);
    if (state.enabled) timer = setTimeout(() => run('scan'), delay);
  }
  async function run(action) {
    if (busy || !free()) {
      if (state.enabled && action === 'scan') schedule(2500);
      return;
    }
    busy = true;
    error = '';
    if (action !== 'scan') paint();
    try {
      if (['connect','disconnect','state'].includes(action)) {
        state = await api(action);
        if (!state.enabled || action === 'disconnect') return;
      }
      const result = await api(action === 'scan' ? 'scan' : 'check');
      if (result.retry) return schedule(1000);
      if (!result.ready) { state = result; return; }

      // The user may have started a draft during a slow folder read. Never
      // replace what the editor is based on until the draft has closed.
      if (!free()) return schedule(2500);
      libraryBusy = true;
      app.inert = true;
      try {
        const applied = await api('apply');
        if (applied.retry) return schedule(1000);
        if (applied.library) {
          const focused = document.activeElement?.id === 'search';
          const pos = focused && document.activeElement.selectionStart;
          const incoming = M.normalizeLibrary(applied.library);
          const existing = new Set(library.items.map(item => item.id));
          const conflict = incoming.items.some(item => item.id.startsWith('conflict-') && !existing.has(item.id));
          library = incoming;
          if (current.view === 'collection' && !library.collections.some(c => c.id === current.collection)) {
            current.view = 'all';
            current.collection = current.tag = '';
          }
          render();
          if (focused) {
            app.inert = false;
            const search = app.querySelector('#search');
            search.focus({preventScroll:true});
            search.setSelectionRange(pos, pos);
          }
          if (conflict) toast('Both edits were kept. Search All saves for “Conflict copy” to review them.');
        }
      } finally {
        libraryBusy = false;
        app.inert = false;
        if (location.hash.startsWith('#capture=')) captureHash();
      }
      const done = await api('publish');
      if (done.retry) schedule(1000);
      else state = done;
    } catch (e) {
      error = /size|180 MB|200 MB|too large/i.test(e.message)
        ? 'Sync paused. The combined library is too large. Export a backup and reduce the size of your collections.'
        : 'Sync paused. Local saves still work. Check the folder, disk space and cloud app, then try again.';
    } finally {
      busy = false;
      paint();
    }
  }
  function start() {
    if (started) return;
    started = true;
    void run('state');
    setInterval(() => { if (state.enabled && !busy) void run('scan'); }, 30000);
    window.addEventListener('focus', () => { if (state.enabled && !busy) schedule(); });
    document.addEventListener('click', event => {
      const action = event.target.closest('[data-sync]')?.dataset.sync;
      if (!action) return;
      if (action === 'show') {
        small.innerHTML = '<div class="small-dialog-content sync-panel"></div>';
        small.showModal();
        paint();
        small.scrollTop = 0;
        small.querySelector('h2').tabIndex = -1;
        small.querySelector('h2').focus();
      } else if (action === 'back') settings();
      else if (!busy) void run(action);
    });
  }
  window.CurioSync = {start, summary, schedule, enabled:()=>state.enabled};
})();
