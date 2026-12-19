(function (root) {
  'use strict';
  const textTypes = ['text/uri-list', 'text/x-moz-url', 'text/plain', 'text/html'];
  const maxSize = 64 * 1024;

  function isPage(file) {
    return /\.html?$/i.test(file.name);
  }

  function isShortcut(file) {
    return /\.url$/i.test(file.name) && file.size <= maxSize;
  }

  // The drag data store hides content and file names until the drop event.
  function canAccept(dt) {
    if (!dt) return false;
    if (dt.files?.length) return dt.files.length === 1 && (isShortcut(dt.files[0]) || isPage(dt.files[0]));
    const types = Array.from(dt.types || []);
    if (types.some(type => textTypes.includes(type))) return true;
    return types.includes('Files') && !Array.from(dt.items || []).some(item => item.type?.startsWith('image/'));
  }

  function webUrl(raw) {
    const text = (raw || '').trim();
    if (!/^https?:\/\/[^/]/i.test(text) || text.length > 16000 || /[\s\\\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(text)) return '';
    const url = root.CurioModel.safeUrl(text);
    if (!url || url.length > 16000) return '';
    const host = new URL(url).hostname;
    return host.startsWith('.') || host.includes('..') ? '' : url;
  }

  function parseText(raw) {
    const text = typeof raw === 'string' ? raw.trim() : '';
    return webUrl(/^[\w-]+\.[\w-]/.test(text) ? 'https://' + text : text);
  }

  function draft(url, title = '') {
    if (!url) return null;
    const label = title.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
    return {url, title: label === url ? '' : label.slice(0, 500)};
  }

  function htmlLink(html) {
    if (!html || !root.document) return null;
    // Template contents stay inert. Never insert dropped markup into the page.
    const template = root.document.createElement('template');
    template.innerHTML = html;
    const links = template.content.querySelectorAll('a[href]');
    if (links.length !== 1) return null;
    const link = links[0];
    return draft(webUrl(link.getAttribute('href')), link.textContent || link.getAttribute('title') || '');
  }

  async function shortcut(file) {
    // Read only the InternetShortcut URL, never its icon path or other properties.
    const bytes = new Uint8Array(await file.arrayBuffer());
    const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' :
      bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
    const content = new TextDecoder(encoding).decode(bytes);
    let inSection = false;
    for (const line of content.split(/[\r\n]+/)) {
      if (line.trim().startsWith('[')) inSection = /^\[InternetShortcut\]$/i.test(line.trim());
      const match = inSection && line.match(/^\s*URL\s*=(.*)$/i);
      if (match) return draft(webUrl(match[1]), file.name.slice(0, -4));
    }
    return null;
  }

  async function read(dt) {
    if (!dt) return null;
    try {
      // Read the transfer synchronously before any file I/O yields to the browser.
      const file = dt.files?.[0];
      if (file && (dt.files.length !== 1 || !isShortcut(file))) return null;
      const get = type => {
        const value = dt.getData?.(type) || '';
        return value.length <= maxSize ? value.trim() : '';
      };
      const uris = get('text/uri-list').split(/[\r\n]+/).map(s => s.trim()).filter(s => s && !s.startsWith('#'));
      if (uris.length > 1) return null;
      const [moz, title] = get('text/x-moz-url').split(/\r\n?|\n/);
      const mozUrl = webUrl(moz);
      const url = webUrl(uris[0]) || mozUrl;
      const link = htmlLink(get('text/html'));
      if (url) {
        const linkTitle = link?.url === url ? link.title : '';
        return draft(url, url === mozUrl && title ? title : linkTitle);
      }
      if (file) return await shortcut(file);
      if (uris.length || moz) return null;
      const plain = parseText(get('text/plain'));
      return plain && plain !== link?.url ? draft(plain) : link;
    } catch {
      return null;
    }
  }

  root.CurioDrop = {canAccept, isPage, parseText, read};
})(globalThis);
