(function () {
  'use strict';
  const desktop = window.curioDesktop;
  if (!desktop?.updates) return;

  const dialog = document.querySelector('#small-dialog');
  let state = {version: desktop.version, status: 'disabled'};
  const errors = {
    STORAGE: 'Curio could not save the update or preference. Check free space and file permissions.',
    THROTTLED: 'GitHub is temporarily limiting requests. Curio will try again later.',
    INVALID: 'This release did not pass the publisher or version checks. Nothing was installed.',
    INTEGRITY: 'The download failed its checksum check. Nothing was installed. Please try again.',
    OFFLINE: 'Could not reach the release. Check your connection and try again.',
    RETRY: 'The update could not finish. Try again or open the release page.'
  };
  const releases = 'https://github.com/artexmg/curio-desktop/releases/latest';
  const busy = () => ['checking','downloading'].includes(state.status);
  const isMac = () => state.platform === 'darwin';
  function label() {
    if (state.status === 'ready') return 'Update ready · ' + state.available;
    if (state.status === 'downloading') return 'Downloading ' + state.available + '…';
    if (state.status === 'checking') return 'Checking for updates…';
    if (state.status === 'error') return 'Update needs attention';
    if (state.status === 'unsupported') return 'Manual updates';
    if (!state.enabled) return 'Set up automatic updates';
    return 'Backups & updates';
  }
  function message() {
    if (state.status === 'error') return errors[state.error] || errors.RETRY;
    if (state.status === 'ready') return isMac()
      ? 'Curio ' + state.available + ' is ready. Open the disk image, quit Curio, then drag the new copy into Applications.'
      : 'Curio ' + state.available + ' is ready. It will install when you quit, or you can restart now.';
    if (state.status === 'unsupported') return 'Install updates from the release page on this computer.';
    if (state.status === 'current') return 'You’re up to date.';
    if (busy()) return label();
    return state.enabled ? 'Automatic updates are on.' : 'Turn on updates to check GitHub for new versions. No account needed.';
  }
  function summary() {
    const hint = document.querySelector('.device-button small');
    if (hint) hint.textContent = label();
    const status = dialog.querySelector('[data-update-status]');
    if (status) status.textContent = label() === 'Backups & updates' ? 'On · Version ' + state.version : label();
    if (dialog.open && dialog.querySelector('.updates-panel')) paint();
  }
  function paint() {
    const panel = dialog.querySelector('.updates-panel');
    if (!panel) return;
    const enabled = state.enabled;
    const supported = state.status !== 'unsupported';
    panel.innerHTML = `
      <div class="small-title"><h2>Automatic updates</h2>
        <button class="icon-button" data-small="close" aria-label="Close updates">×</button>
      </div>
      <div class="update-info" role="status">
        <strong></strong><div></div><small></small>
      </div>
      ${supported ? `<p>Curio checks at launch and every six hours while running. ${isMac()
        ? 'New versions download automatically. You finish the install in Applications.'
        : 'New versions download in the background and install when you quit. Curio won’t restart while you’re working.'}</p>` : ''}
      <div class="update-actions">
        ${supported && !enabled ? '<button type="button" class="primary-button" data-update="enable" ' + (busy() ? 'disabled' : '') + '>Turn on automatic updates</button>' : ''}
        ${state.status === 'ready' ? '<button type="button" class="primary-button" data-update="install">' + (isMac() ? 'Open installer' : 'Restart and install') + '</button>' : ''}
        ${enabled && state.status !== 'ready' ? '<button type="button" class="primary-button" data-update="check" ' + (busy() ? 'disabled' : '') + '>Check now</button>' : ''}
        ${enabled ? '<button type="button" class="secondary-button" data-update="disable">Turn off updates</button>' : ''}
      </div>
      <div class="update-nav"><button type="button" data-update="back">← Settings</button>
        <a target="_blank" rel="noopener noreferrer" href="${releases}">View releases ↗</a></div>`;
    const info = panel.querySelector('.update-info');
    info.classList.toggle('update-error', state.status === 'error');
    info.querySelector('strong').textContent = 'Curio ' + state.version + (supported ? (enabled ? ' · On' : ' · Off') : '');
    info.querySelector('div').textContent = message();
    info.querySelector('small').textContent = state.lastChecked
      ? 'Last checked ' + new Date(state.lastChecked).toLocaleString() : '';
  }
  function receive(value) { state = value; summary(); }
  async function request(action) {
    try { receive(await desktop.updates(action)); }
    catch { receive({...state, status: 'error', error: 'RETRY'}); }
  }
  dialog.addEventListener('click', event => {
    const button = event.target.closest('[data-update]');
    if (!button) return;
    const action = button.dataset.update;
    if (action === 'back') { settings(); return; }
    if (action === 'show') {
      dialog.innerHTML = '<div class="small-dialog-content updates-panel"></div>';
      paint();
      dialog.scrollTop = 0;
      dialog.querySelector('h2').setAttribute('tabindex', '-1');
      dialog.querySelector('h2').focus();
      return;
    }
    button.disabled = true;
    void request(action);
  });
  window.CurioUpdates = {summary};
  desktop.onUpdate(receive);
  void request('state');
})();
