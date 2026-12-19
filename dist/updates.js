(function () {
  'use strict';
  const desktop = window.curioDesktop;
  if (!desktop?.updates) return;

  const dialog = document.querySelector('#small-dialog');
  let state = {version: desktop.version, status: 'unsupported'};
  const errors = {
    STORAGE: 'Mimati could not save the update or preference. Check free space and file permissions.',
    THROTTLED: 'GitHub is temporarily limiting requests. Mimati will try again later.',
    INVALID: 'This release did not pass the publisher or version checks. Nothing was installed.',
    INTEGRITY: 'The download failed its checksum check. Nothing was installed. Please try again.',
    OFFLINE: 'Could not reach the release. Check your connection and try again.',
    RETRY: 'The update could not finish. Try again or open the release page.'
  };
  const releases = window.CurioModel.PROJECT_URL + '/releases/latest';
  const isMac = () => state.platform === 'darwin';
  const isWindows = () => state.platform === 'win32';
  const busy = () => state.status === 'checking' || (isMac() && state.status === 'downloading');
  const canInstall = () => isMac() && state.status === 'ready';
  const available = () => isWindows() && state.status === 'available';
  function label() {
    if (available()) return 'Update available · ' + state.available;
    if (canInstall()) return 'Update ready · ' + state.available;
    if (isMac() && state.status === 'downloading') return 'Downloading ' + state.available + '…';
    if (state.status === 'checking') return 'Checking for updates…';
    if (state.status === 'error') return 'Update needs attention';
    if (state.status === 'unsupported') return 'Manual updates';
    if (!state.enabled) return isWindows() ? 'Set up update notifications' : 'Set up automatic updates';
    return 'Backups & updates';
  }
  function message() {
    if (state.status === 'error') return errors[state.error] || errors.RETRY;
    if (available()) return 'Mimati ' + state.available + ' is available. Visit GitHub for the Windows ZIP and instructions.';
    if (canInstall()) return 'Mimati ' + state.available + ' is ready. Open the disk image, quit Mimati, then drag the new copy into Applications.';
    if (state.status === 'unsupported') return 'Install updates from the release page on this computer.';
    if (state.status === 'current') return 'You’re up to date.';
    if (busy()) return label();
    if (isWindows()) return state.enabled ? 'Update notifications are on.' : 'Turn on notifications to check GitHub for new versions. No account needed.';
    return state.enabled ? 'Automatic updates are on.' : 'Turn on updates to check GitHub for new versions. No account needed.';
  }
  function summary() {
    const hint = document.querySelector('.device-button small');
    if (hint) hint.textContent = label();
    const status = dialog.querySelector('[data-update-status]');
    if (status) status.textContent = label() === 'Backups & updates'
      ? (isWindows() ? 'Notifications on' : 'On') + ' · Version ' + state.version : label();
    if (dialog.open && dialog.querySelector('.updates-panel')) paint();
  }
  function paint() {
    const panel = dialog.querySelector('.updates-panel');
    if (!panel) return;
    const enabled = state.enabled;
    const supported = (isWindows() || isMac()) && state.status !== 'unsupported';
    panel.innerHTML = `
      <div class="small-title"><h2>${isWindows() ? 'Update notifications' : isMac() ? 'Automatic updates' : 'Updates'}</h2>
        <button class="icon-button" data-small="close" aria-label="Close updates">×</button>
      </div>
      <div class="update-info" role="status">
        <strong></strong><div></div><small></small>
      </div>
      ${supported ? `<p>When enabled, Mimati checks at launch and every six hours while running. ${isMac()
        ? 'New versions download automatically. You finish the install in Applications.'
        : 'On Windows, Mimati only checks for updates. You choose when to download and open the ZIP.'}</p>` : ''}
      ${isWindows() ? '<p>If your security software flags a file, stop and review the alert. Leave protection on and any blocked file in quarantine.</p>' : ''}
      <div class="update-actions">
        ${supported && !enabled ? '<button type="button" class="primary-button" data-update="enable" ' + (busy() ? 'disabled' : '') + '>' + (isWindows() ? 'Turn on notifications' : 'Turn on automatic updates') + '</button>' : ''}
        ${canInstall() ? '<button type="button" class="primary-button" data-update="install">Open installer</button>' : ''}
        ${enabled && !canInstall() ? '<button type="button" class="primary-button" data-update="check" ' + (busy() ? 'disabled' : '') + '>Check now</button>' : ''}
        ${enabled ? '<button type="button" class="secondary-button" data-update="disable">' + (isWindows() ? 'Turn off notifications' : 'Turn off updates') + '</button>' : ''}
      </div>
      <div class="update-nav"><button type="button" data-update="back">← Settings</button>
        <a target="_blank" rel="noopener noreferrer" href="${releases}">${isWindows() ? 'Windows ZIP &amp; instructions' : 'View releases'} ↗</a></div>`;
    const info = panel.querySelector('.update-info');
    info.classList.toggle('update-error', state.status === 'error');
    info.querySelector('strong').textContent = 'Mimati ' + state.version + (supported ? (enabled ? ' · On' : ' · Off') : '');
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
    if (action === 'install' && !canInstall()) return;
    button.disabled = true;
    void request(action);
  });
  window.CurioUpdates = {summary};
  desktop.onUpdate(receive);
  void request('state');
})();
