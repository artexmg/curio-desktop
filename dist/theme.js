'use strict';
// Resolve both device preferences before loading styles to avoid a flash of light.
const MimatiTheme = (() => {
  const key = 'mimati.theme';
  const appearanceKey = 'mimati.appearance';
  const choices = [
    {id: 'colibri', label: 'Colibrí', colors: 'Teal & mint', icon: 'assets/icon.svg', light: '#f5faf9', dark: '#0c1a1c'},
    {id: 'amate', label: 'Amate', colors: 'Clay & cream', icon: 'assets/icon-amate.svg', light: '#fbf8f0', dark: '#1c1b17'}
  ];
  const appearances = [
    {id: 'light', label: 'Light', glyph: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'},
    {id: 'dark', label: 'Dark', glyph: '<path d="M20.6 14.6A9 9 0 0 1 9.4 3.4a9 9 0 1 0 11.2 11.2Z"/>'},
    {id: 'system', label: 'System', glyph: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M12 17v3m-4 0h8"/>'}
  ];
  const lookup = id => choices.find(theme => theme.id === id);
  const validAppearance = id => appearances.some(mode => mode.id === id);
  const system = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  let active, appearance = 'light';
  function applyAppearance() {
    const dark = appearance === 'dark' || (appearance === 'system' && system?.matches);
    const resolved = dark ? 'dark' : 'light';
    document.documentElement.dataset.appearance = resolved;
    document.querySelector('meta[name="theme-color"]').content = active[resolved];
  }
  function apply(theme) {
    active = theme;
    document.documentElement.dataset.theme = theme.id;
    applyAppearance();
    document.querySelector('link[rel="icon"]').href = theme.icon;
    for (const image of document.querySelectorAll('img[data-theme-icon]')) image.src = theme.icon;
  }
  let saved;
  try {
    saved = localStorage.getItem(key);
    const mode = localStorage.getItem(appearanceKey);
    if (validAppearance(mode)) appearance = mode;
  } catch {}
  apply(lookup(saved) || choices[0]);
  system?.addEventListener('change', () => {
    if (appearance === 'system') applyAppearance();
  });

  function select(id) {
    const theme = lookup(id);
    if (!theme) return false;
    apply(theme);
    try { localStorage.setItem(key, id); return true; }
    catch { return false; } // Still usable for this session.
  }
  function setAppearance(id) {
    if (!validAppearance(id)) return false;
    appearance = id;
    applyAppearance();
    try { localStorage.setItem(appearanceKey, id); return true; }
    catch { return false; }
  }
  function picker() {
    return `<fieldset class="appearance-picker">
      <legend>Appearance</legend>
      <div class="appearance-options">${appearances.map(mode => `
        <label>
          <input type="radio" name="appearance" value="${mode.id}" ${appearance === mode.id ? 'checked' : ''}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${mode.glyph}</svg>
          ${mode.label}
        </label>`).join('')}
      </div>
      <small role="status">Applies to this device only.</small>
    </fieldset>
    <fieldset class="theme-picker">
      <legend>Theme</legend>
      <div class="theme-options">${choices.map(theme => `
        <label>
          <img src="${theme.icon}" width="35" height="35" alt="">
          <span>${theme.label}<small>${theme.colors}</small></span>
          <input type="radio" name="theme" value="${theme.id}" ${active === theme ? 'checked' : ''}>
        </label>`).join('')}
      </div>
      <small role="status">Applies to this device and HTML pages you share.</small>
    </fieldset>`;
  }
  return {select, setAppearance, picker, get icon() { return active.icon; }};
})();
