'use strict';
// Run before loading the stylesheets so an Amate library opens in its own colors.
const MimatiTheme = (() => {
  const key = 'mimati.theme';
  const choices = [
    {id: 'colibri', label: 'Colibrí', colors: 'Teal & mint', icon: 'assets/icon.svg', chrome: '#f5faf9'},
    {id: 'amate', label: 'Amate', colors: 'Clay & cream', icon: 'assets/icon-amate.svg', chrome: '#fbf8f0'}
  ];
  const lookup = id => choices.find(theme => theme.id === id);
  let active;
  function apply(theme) {
    active = theme;
    document.documentElement.dataset.theme = theme.id;
    document.querySelector('meta[name="theme-color"]').content = theme.chrome;
    document.querySelector('link[rel="icon"]').href = theme.icon;
    for (const image of document.querySelectorAll('img[data-theme-icon]')) image.src = theme.icon;
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  apply(lookup(saved) || choices[0]);

  function select(id) {
    const theme = lookup(id);
    if (!theme) return false;
    apply(theme);
    try { localStorage.setItem(key, id); return true; }
    catch { return false; } // Still usable for this session.
  }
  function picker() {
    return `<fieldset class="theme-picker">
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
  return {select, picker, get icon() { return active.icon; }};
})();
