(function (root) {
  'use strict';
  const model = root.CurioModel;
  const art = root.CurioShareArt;
  const escape = value => String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const cleanTitle = title => String(title || '').trim().slice(0, 80) || 'Shared collection';
  const isImage = data => model.validImage(data) && data.length <= 30000000;
  const authorKey = 'curio.share.author';
  const cleanAuthor = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 80) : '';

  // A chosen nickname belongs to this device, outside the synced library.
  // Never guess it from an account, an imported file or a previous message.
  function lastAuthor() {
    try { return cleanAuthor(root.localStorage.getItem(authorKey)); }
    catch { return ''; }
  }
  function rememberAuthor(value) {
    try {
      const author = cleanAuthor(value);
      if (author) root.localStorage.setItem(authorKey, author);
      else root.localStorage.removeItem(authorKey);
    } catch { /* A blocked or full local store must not prevent sharing. */ }
  }
  function signature({author, message}) {
    const name = cleanAuthor(author);
    const text = typeof message === 'string' ? message.trim().slice(0, 280) : '';
    return (name ? `<p class="byline">Curated by <bdi>${escape(name)}</bdi></p>` : '') +
      (text ? `<p class="dedication" dir="auto">${escape(text)}</p>` : '');
  }

  // References dropped into the note stay clickable in the offline page.
  function noteText(text) {
    return text.split(/(https?:\/\/[^\s<>"']+)/gi).map((part, index) => {
      if (index % 2 === 0) return escape(part);
      let end = part.length;
      while (/[.,;!?]/.test(part[end - 1])) end--;
      const label = part.slice(0, end);
      const url = model.safeUrl(label);
      if (!url || url.length > 16000) return escape(part);
      return `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>${escape(part.slice(label.length))}`;
    }).join('');
  }

  // Both formats and the preview use the same allowlist. Never serialize or
  // spread a source record, even when every optional field is checked.
  function selection(items, options = {}) {
    if (!items.length) throw Error('Choose at least one card.');
    return {
      version: 1,
      collections: [{id: 'shared', name: cleanTitle(options.title), color: '#bb6646'}],
      items: items.map((item, index) => {
        const url = model.safeUrl(item.url);
        if (!url || url.length > 16000 || !/^https?:\/\//i.test(item.url)) {
          throw Error('Check the selected web links.');
        }
        const pictures = options.images === true && Array.isArray(item.images)
          ? item.images.filter(image => isImage(image?.data)).slice(0, 30) : [];
        return {
          id: 'card-' + (index + 1), collectionId: 'shared', url,
          title: String(item.title || model.domain(url)).slice(0, 500),
          why: options.why === true ? String(item.why || '').slice(0, 10000) : '',
          notes: options.notes === true ? String(item.notes || '').slice(0, model.NOTE_LIMIT) : '',
          tags: options.tags === true ? model.tags(item.tags) : [],
          cover: options.images === true && isImage(item.cover) ? item.cover : '',
          images: pictures.map(({data}, i) => ({
            id: 'clip-' + (i + 1),
            name: 'Clipping-' + (i + 1) + '.' + data.slice(11, data.indexOf(';')),
            data
          }))
        };
      })
    };
  }

  // Keep the offline mark in sync with assets/logo.svg and the standalone share tool.
  const readerMark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 448" width="32" height="32" aria-hidden="true"><rect width="448" height="448" rx="121" fill="var(--tile,#005c5c)"/><path fill="var(--paper,#fff9ec)" d="M145 405V308Q145 258 176 239L257 257V405L201 362Z"/><path fill="var(--paper,#fff9ec)" d="M147 150Q109 37 144 49Q222 72 260 149L250 192Z"/><path fill="var(--throat,#ff781e)" d="M257 304C284 266 326 265 356 169Q361 148 380 134L287 145L247 216Z"/><path fill="var(--paper,#fff9ec)" d="M226 204L260 147Q290 90 347 120C372 137 424 115 419 126Q310 147 280 243Z"/><circle cx="319" cy="141" r="10" fill="var(--tile,#005c5c)"/><path fill="var(--wing,#c1e9dc)" d="M49 110Q48 95 68 101Q168 124 248 173Q311 212 257 304C257 241 65 251 49 110Z"/></svg>`;
  const readerStyle = `
    :root{--reader-page:#f1faf7}
    :root[data-theme="amate"]{--reader-page:#fcf6e9}
    #share-preview{background:var(--reader-page)}
    .curio-paper{--heading:#003b3d;--copy:#264f50;--label:#416663;--link:#006765;--emphasis:#006461;
      --rule:#c9e2dc;--card:#fff;--wash:#def4ec;
      --paper:#fff9ec;--tile:#005c5c;--wing:#c1e9dc;--throat:#ff781e}
    :root[data-theme="amate"] .curio-paper{--heading:#263d29;--copy:#455a4b;--label:#58674f;--link:#93482c;
      --emphasis:#8f4f34;--rule:#e0dac8;--card:#fffefa;--wash:#eef1e7;
      --paper:#fff4db;--tile:#b74f28;--wing:#ffdbb2;--throat:#f47739}
    .curio-paper{container-type:inline-size;max-width:1050px;margin:auto;color:var(--heading);
      font:15px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;overflow-wrap:anywhere}
    .curio-paper header,.curio-paper footer{display:flex;justify-content:space-between;
      align-items:center;border-bottom:1px solid var(--rule);padding-bottom:12px;gap:10px}
    .curio-paper header strong{display:flex;align-items:center;gap:9px;font:700 32px/1 Georgia,serif;letter-spacing:-1.5px}
    @media screen and (forced-colors:none){
      @supports (background-clip:text){
        .curio-paper header b{background:linear-gradient(var(--throat) 33%,var(--heading) 33%);
          background-clip:text;color:transparent}
      }
    }
    .curio-paper header small{font-size:10px;letter-spacing:2px;text-transform:uppercase;color:var(--label)}
    .curio-paper .paper-intro{margin:clamp(24px,5cqi,56px) 0}
    .curio-paper h1{font:normal clamp(34px,7cqi,76px)/1.08 Georgia,serif;letter-spacing:-.035em;
      text-wrap:balance;margin:0;color:var(--heading)}
    .curio-paper section{display:grid;gap:20px;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr))}
    .curio-paper article{border:1px solid var(--rule);border-radius:14px;background:var(--card);
      overflow:hidden;padding:0 22px 22px;box-shadow:0 4px 14px #243d2706;min-width:0}
    .curio-paper a{display:block;color:inherit;text-decoration:none}
    .curio-paper p a{display:inline;text-decoration:underline;text-underline-offset:.16em}
    .curio-paper a:hover h2,.curio-paper a:focus h2{text-decoration:underline;text-underline-offset:.15em}
    .curio-paper .card-visual{display:block;margin:0 -22px;aspect-ratio:16/9;overflow:hidden;background:var(--wash)}
    .curio-paper .card-visual>img,.curio-paper .card-visual>svg{display:block;width:100%;height:100%;
      margin:0;border-radius:0;object-fit:cover}
    .curio-paper .print{display:flex;align-items:center;justify-content:space-between;
      padding:12px 0 10px;color:var(--label);font:italic 19px Georgia,serif}
    .curio-paper .print:first-child{margin:0 -22px 18px;padding-inline:22px;background:var(--wash)}
    .curio-paper article:nth-child(3n+2) .print:first-child{background:#f6e6dc;color:#924e30}
    .curio-paper article:nth-child(3n) .print:first-child{background:#eee9d5;color:#716233}
    .curio-paper .print span{font:500 13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;margin-right:14px}
    .curio-paper h2{font:normal 26px/1.2 Georgia,serif;letter-spacing:-.4px;margin:0}
    .curio-paper h2 span{font:18px sans-serif;font-variant-emoji:text;white-space:nowrap;color:var(--link)}
    .curio-paper p{white-space:pre-wrap;margin:14px 0 0;color:var(--copy)}
    .curio-paper .signature:not(:empty){border-left:3px solid var(--throat);padding-left:15px;
      margin-top:clamp(16px,2.5cqi,26px);max-width:68ch}
    .curio-paper .byline{margin:0;font-size:14px;color:var(--label)}
    .curio-paper .byline bdi{font-weight:600;color:var(--heading)}
    .curio-paper .dedication{margin:0;font:italic clamp(19px,2.3cqi,24px)/1.4 Georgia,serif;color:var(--emphasis)}
    .curio-paper .byline+.dedication{margin-top:4px}
    .curio-paper .thought{font:italic 18px/1.5 Georgia,serif;color:var(--emphasis)}
    .curio-paper .topics{display:flex;gap:6px;flex-wrap:wrap;margin-top:18px}
    .curio-paper .topics span{background:var(--wash);border-radius:30px;padding:3px 10px;font-size:12px;color:var(--copy)}
    .curio-paper img{display:block;width:100%;height:auto;margin-top:16px;border-radius:7px}
    .curio-paper footer{border-bottom:0;border-top:1px solid var(--rule);margin-top:32px;padding:16px 0;
      flex-wrap:wrap;color:var(--label);font:italic 17px Georgia,serif}
    .curio-paper footer small{display:block;margin-top:5px;text-wrap:balance;font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    .curio-paper footer a{color:var(--link);font:600 14px/1.8 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-variant-emoji:text;
      text-decoration:underline;text-underline-offset:.22em}
    .curio-paper footer a:hover{color:var(--heading)}
    @media print{.curio-paper section{display:block}.curio-paper article{break-inside:avoid;margin-bottom:16px}
      .curio-paper article>a:after{content:attr(href);font-size:11px}}
  `;

  function reader(data, originals, config = {}, offset = 0, total = data.items.length) {
    // Only embedded, resized thumbnails or the bundled artwork can cross
    // into the reader. Never send an origin URL, identifier or attachment
    // as a substitute for a missing cover.
    const drawings = new Set();
    function visual(source) {
      if (config.covers === false) return '';
      const thumbnail = config.previews?.get(source);
      if (isImage(thumbnail)) {
        return `<span class="card-visual"><img alt="" loading="lazy" src="${thumbnail}"></span>`;
      }
      const key = art.key(source);
      drawings.add(key);
      return `<span class="card-visual">${art.draw(key)}</span>`;
    }
    const cards = data.items.map((item, index) => `
      <article>
        <a href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">
          ${visual(originals[index])}
          <div class="print"><span>${escape(model.domain(item.url))}</span>${String(index + offset + 1).padStart(2, '0')}</div>
          <h2>${escape(item.title)}<span aria-hidden="true">&nbsp;↗</span></h2>
        </a>
        ${item.why || item.notes ? `<p>${noteText(model.noteText(item))}</p>` : ''}
        ${item.tags.length ? `<div class="topics">${item.tags.map(t => `<span>${escape(t)}</span>`).join('')}</div>` : ''}
        ${item.images.map((img, i) => `<img loading="lazy" alt="Clipping ${i + 1}" src="${img.data}">`).join('')}
      </article>`).join('');
    return `<div class="curio-paper">
      ${art.definitions(drawings)}
      <header><strong>${readerMark}<span>m<b>i</b>mat<b>i</b></span></strong><small>${total} ${total === 1 ? 'find' : 'finds'}</small></header>
      <div class="paper-intro">
        <h1>${escape(data.collections[0].name)}</h1>
        <div class="signature">${signature(config)}</div>
      </div>
      <section>${cards}</section>
      <footer>
        <span>Mimati · Made with curiosity by Artlabs<small>Open source. Runs locally. No login. No nonsense.</small></span>
        <a data-curio-project href="${model.PROJECT_URL}" target="_blank" rel="noopener noreferrer">Get Mimati on GitHub ↗</a>
      </footer></div>`;
  }

  function exportShare(format, items, options) {
    const data = selection(items, options);
    if (format === 'json') return JSON.stringify(data);
    if (format !== 'html') throw Error('Unknown share format.');
    const theme = root.document?.documentElement?.dataset?.theme === 'amate' ? 'amate' : 'colibri';
    return `<!doctype html>
<html lang="en" data-theme="${theme}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escape(data.collections[0].name)} · Mimati</title>
<style>body{margin:0;padding:clamp(20px,5vw,70px);background:var(--reader-page)}${readerStyle}</style>
</head><body><main>${reader(data, items, options)}</main></body></html>`;
  }

  // Re-encode visible pixels. The original file, its name and embedded
  // metadata are not needed for a cover in a self-contained HTML page.
  async function thumbnail(data) {
    if (!isImage(data)) return '';
    const image = new Image();
    image.src = data;
    await image.decode();
    const width = image.naturalWidth, height = image.naturalHeight;
    if (width < 2 || height < 2) return '';
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(720, width);
    canvas.height = Math.max(1, Math.round(canvas.width * 9 / 16));
    const context = canvas.getContext('2d', {alpha:false});
    context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--reader-page') || '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const scale = Math.max(canvas.width / width, canvas.height / height);
    context.drawImage(image, (canvas.width - width * scale) / 2, (canvas.height - height * scale) / 2,
      width * scale, height * scale);
    return canvas.toDataURL('image/jpeg', 0.84);
  }

  async function save(format, content) {
    if (root.curioDesktop) return root.curioDesktop.saveShare({format, content});
    const link = document.createElement('a');
    link.download = 'Mimati-share.' + format;
    const type = format === 'html' ? 'text/html' : 'application/json';
    link.href = URL.createObjectURL(new Blob([content], {type}));
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    return {canceled: false};
  }

  // Link shortcuts deliberately bypass the document options. Only selected,
  // validated destinations can reach the clipboard or a message draft.
  function linkText(items) {
    return selection(items).items.map(item => item.url).join('\n');
  }

  async function handoff(action, items, config = {}) {
    const app = root.curioDesktop;
    const file = action === 'html' || action === 'json';
    const content = file ? exportShare(action, items, config) : linkText(items);
    if (action === 'copy') {
      await root.navigator.clipboard.writeText(content);
      return 'Links copied.';
    }
    if (action === 'mail' || action === 'whatsapp') {
      if (encodeURIComponent(content).length > 1800) return 'Too many links for a draft. Copy them or share the page instead.';
      await app.composeShare({service:action, text:content});
      return 'Choose a recipient in the app to finish.';
    }
    if (!file && action !== 'links') throw Error('Unknown sharing action.');
    const format = file ? action : items.length === 1 ? 'url' : 'text';
    if (app?.shareNative) {
      await app.shareNative({format, content});
      return 'Choose an app and a recipient to finish sharing.';
    }
    const data = file
      ? {files:[new File([content], 'Mimati-share.' + format, {type:format === 'html' ? 'text/html' : 'application/json'})]}
      : {[format]:content};
    if (!root.navigator?.share || (root.navigator.canShare && !root.navigator.canShare(data))) {
      return 'Your device cannot share this format here. Copy links or save the file instead.';
    }
    await root.navigator.share(data);
    return 'Share menu closed.';
  }

  function sendOptions(parent, items, config, preparing) {
    const sheet = document.createElement('dialog');
    sheet.id = 'send-dialog';
    sheet.setAttribute('aria-labelledby', 'send-title');
    const canShare = !!(root.curioDesktop?.shareNative || root.navigator?.share);
    const canCompose = !!root.curioDesktop?.composeShare;
    const single = items.length === 1;
    const links = single ? 'link' : 'links';
    const symbol = (name, path) => `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>${name}`;
    sheet.innerHTML = `
      <div class="small-dialog-content">
        <div class="small-title"><h2 id="send-title">Share ${items.length} ${single ? 'save' : 'saves'}</h2>
          <button class="icon-button" data-dismiss aria-label="Back to preview">×</button></div>
        <p>Only the selected ${links} will go into a message. Your notes and images stay private.</p>
        ${canShare ? `<button class="primary-button share-wide" data-send="links" autofocus>
          ${symbol('Share ' + links + '…', 'M12 16V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2')}</button>
          <small>Choose Messages or another app from your device’s share menu, if available.</small>` : ''}
        <div class="send-actions">
          ${canCompose ? `<button data-send="whatsapp">${symbol('WhatsApp','M21 11.7a9 9 0 0 1-13 8.1L3 21l1.3-4.7A9 9 0 1 1 21 11.7ZM9 8l1.1 2-1 1a10 10 0 0 0 4 4l1-1 2 1c0 3-4 2-7-1s-4-6-1-7Z')}</button>
            <button data-send="mail">${symbol('Mail','M3 5h18v14H3zM3 6l9 7 9-7')}</button>` : ''}
          <button data-send="copy">${symbol('Copy ' + links,'M9 9h12v12H9zM15 6V3H3v12h3')}</button>
        </div>
        ${canShare ? `<div class="send-file"><h3>Share a file</h3>
          <p>Use the preview and privacy choices from the previous screen.</p>
          <div class="send-actions">
            <button data-send="html" ${preparing?'disabled':''}>${symbol('HTML page','M4 4h16v16H4zM4 9h16M8 13h8M8 16h5')}</button>
            <button data-send="json">${symbol('Mimati JSON','M9 3H7v7l-3 2 3 2v7h2M15 3h2v7l3 2-3 2v7h-2')}</button>
          </div></div>` : ''}
        <div role="status" id="send-feedback">${preparing ? 'Preparing page covers…' : ''}</div>
      </div>`;
    let sending = false;
    sheet.onkeydown = event => event.stopPropagation();
    sheet.oncancel = event => { if (sending) event.preventDefault(); };
    sheet.onclose = () => { sheet.remove(); parent.querySelector('#share-send').focus(); };
    sheet.onclick = async event => {
      const button = event.target.closest('button');
      if (sending || !button) return;
      if (button.hasAttribute('data-dismiss')) return sheet.close();
      const feedback = sheet.querySelector('#send-feedback');
      const action = button.dataset.send;
      try {
        sending = true;
        sheet.inert = true;
        feedback.textContent = 'Preparing…';
        feedback.textContent = await handoff(action, items, config);
      } catch (err) {
        feedback.textContent = err.name === 'AbortError' ? 'Sharing canceled.' :
          action === 'copy' ? 'Couldn’t copy the links. Save a file from the preview instead.' :
          'Couldn’t open this option. Check the app is installed, copy the links or save a file.';
      } finally {
        sending = false;
        sheet.inert = false;
        button.focus();
      }
    };
    parent.append(sheet);
    sheet.showModal();
  }

  function open({items, title}) {
    if (document.getElementById('share-dialog')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'share-dialog';
    dialog.setAttribute('aria-labelledby', 'share-heading');
    const fields = {notes: 'Notes', tags: 'Tags', images: 'Image clippings'};
    dialog.innerHTML = `
      <style>${readerStyle}</style>
      <div class="dialog-top">
        <h2 id="share-heading">${items.length === 1 ? 'Share a card' : 'Share a collection'}</h2>
        <button id="share-close" class="icon-button" aria-label="Close sharing">×</button>
      </div>
      <div class="share-body">
        <div class="share-options">
          <label for="share-title">Collection title</label>
          <input type="text" id="share-title" maxlength="80" value="${escape(cleanTitle(title))}" autofocus>
          <div class="share-signature">
            <label for="share-author">Curated by <small>HTML only</small></label>
            <input type="text" id="share-author" placeholder="Name or nickname" maxlength="80"
              autocomplete="off" aria-describedby="share-name-hint" value="${escape(lastAuthor())}">
            <small id="share-name-hint">Mimati remembers your name on this device. Clear it to omit the byline.</small>
            <label for="share-message">Personal message <small>HTML only</small></label>
            <textarea id="share-message" placeholder="For your curiosity." rows="2" maxlength="280" autocomplete="off"></textarea>
          </div>
          <label class="share-all"><input type="checkbox" id="share-all">Select all<span id="share-count" aria-live="polite"></span></label>
          <div class="share-list">${items.map((item, i) => `
            <label><input type="checkbox" checked name="card" value="${i}">
              <span>${escape(item.title)}<small>${escape(item.url)}</small></span>
            </label>`).join('')}</div>
          <p>Titles and full URLs are always included. Check for private links before sending.</p>
          <div class="cover-options">
            <label><input type="checkbox" name="covers" checked>HTML cover previews</label>
            <small>Includes thumbnails of your card covers, even ones you uploaded. Missing covers use Mimati illustrations.</small>
            <button id="share-fetch" class="text-button" hidden>Find website previews</button>
            <small id="cover-progress" role="status"></small>
          </div>
          <fieldset><legend>Also include</legend>
            ${Object.entries(fields).map(([name, text]) => `<label><input type="checkbox" name="${name}">${text}</label>`).join('')}
          </fieldset>
          <p id="share-image-warning" hidden>Clippings keep their metadata. Mimati JSON also includes original saved covers with this option.</p>
        </div>
        <div class="share-reader">
          <div class="share-preview-bar">Reader preview
            <div id="share-pages" hidden>
              <button class="icon-button" data-page="-1" aria-label="Previous preview page">←</button>
              <span></span>
              <button class="icon-button" data-page="1" aria-label="Next preview page">→</button>
            </div>
          </div>
          <div id="share-preview" tabindex="0" aria-label="Reader preview"></div>
        </div>
      </div>
      <div class="dialog-footer">
        <span id="share-status" role="status"></span>
        <button class="secondary-button" data-format="json">Save Mimati JSON</button>
        <button class="secondary-button" data-format="html">Save HTML page</button>
        <button class="primary-button" id="share-send" aria-haspopup="dialog">Share…</button>
      </div>`;
    const find = selector => dialog.querySelector(selector);
    const all = find('#share-all'), status = find('#share-status'), preview = find('#share-preview');
    const cards = Array.from(dialog.querySelectorAll('input[name=card]'));
    const buttons = dialog.querySelectorAll('button[data-format]');
    const send = find('#share-send');
    const pages = find('#share-pages');
    const pageSize = 12;
    const covers = find('[name=covers]'), fetchButton = find('#share-fetch');
    const progress = find('#cover-progress');
    const lookup = root.curioDesktop?.getSharePreview;
    const previews = new Map(), attempted = new Set();
    let chosen = [], offset = 0, busy = false, job = null, bytes = 0;
    const author = find('#share-author'), message = find('#share-message');
    const options = () => ({
      title: find('#share-title').value, covers: covers.checked, previews,
      author: author.value, message: message.value,
      // One opt-in covers the two legacy storage fields.
      why: find('input[name=notes]').checked,
      ...Object.fromEntries(Object.keys(fields).map(name => [name, find('input[name=' + name + ']').checked]))
    });

    function update(keepScroll = false) {
      const count = chosen.length;
      all.checked = count > 0 && count === cards.length;
      all.indeterminate = count > 0 && count < cards.length;
      all.disabled = !cards.length;
      find('#share-count').textContent = count + ' of ' + cards.length + ' selected';
      buttons.forEach(button => { button.disabled = !count || (!!job && button.dataset.format === 'html'); });
      send.disabled = !count;
      const html = find('#send-dialog [data-send="html"]');
      if (html && !job && html.disabled) {
        html.disabled = false;
        const feedback = find('#send-feedback');
        if (feedback.textContent === 'Preparing page covers…') feedback.textContent = '';
      }
      const config = options();
      find('#share-image-warning').hidden = !config.images;
      status.textContent = 'Share links or a file. HTML opens in a browser. JSON imports into Mimati.';
      pages.hidden = count <= pageSize;
      pages.querySelector('span').textContent = (offset + 1) + '–' + Math.min(count, offset + pageSize);
      find('[data-page="-1"]').disabled = offset === 0;
      find('[data-page="1"]').disabled = offset + pageSize >= count;
      const scroll = keepScroll ? preview.scrollTop : 0;
      const missing = chosen.filter(item => !previews.has(item)).length;
      fetchButton.hidden = !config.covers || !count || (!job && (!lookup || !missing));
      fetchButton.textContent = job ? 'Stop loading' : 'Find website previews';
      progress.textContent = !count || !config.covers ? '' : job
        ? `Preparing covers · ${job.done} of ${job.total}`
        : bytes >= maxBytes ? 'Preview size limit reached. The remaining cards use illustrations.'
        : missing && lookup ? `Contacts the sites for ${missing} selected ${missing === 1 ? 'link' : 'links'} missing a cover.`
        : '';
      if (!job && bytes >= maxBytes) fetchButton.hidden = true;
      if (!count) {
        preview.textContent = items.length ? 'Choose a card to see what your friend will receive.' : 'There are no cards to share.';
        return;
      }
      try {
        const page = chosen.slice(offset, offset + pageSize);
        preview.innerHTML = reader(selection(page, config), page, config, offset, count);
        preview.scrollTop = scroll;
      } catch {
        preview.textContent = 'Check the selected web links.';
        send.disabled = true;
        buttons.forEach(button => { button.disabled = true; });
      }
    }

    // Bound both network concurrency and the space added to large shares.
    // Already displayed online covers can be embedded without loading the
    // linked page. Visiting pages for missing covers always takes a click.
    const maxBytes = 32 * 1024 * 1024;
    const remoteCover = item => /^https:\/\//i.test(item.cover) && model.safeUrl(item.cover);
    async function prepare(findMissing = false) {
      job = null;
      const queue = covers.checked ? chosen.filter(item => !previews.has(item) &&
        (findMissing || (!attempted.has(item) && (isImage(item.cover) || (lookup && remoteCover(item)))))) : [];
      if (!queue.length || bytes >= maxBytes) return update();
      const task = job = {total:queue.length, done:0};
      let cursor = 0;
      update(true);
      async function worker() {
        while (job === task && cursor < queue.length && bytes < maxBytes) {
          const item = queue[cursor++];
          let thumb = '';
          try {
            const cover = remoteCover(item) || '';
            const videoId = !cover && model.youtubeId(item.url);
            const data = !findMissing && isImage(item.cover) ? item.cover :
              await lookup(item.url, findMissing && attempted.has(item) ? '' :
                cover || (videoId ? 'https://i.ytimg.com/vi/' + videoId + '/hqdefault.jpg' : ''));
            if (job !== task) return;
            thumb = await thumbnail(data);
          } catch { /* Missing or blocked artwork gets a local illustration. */ }
          if (job !== task) return;
          attempted.add(item);
          if (thumb) {
            bytes += thumb.length;
            if (bytes <= maxBytes) previews.set(item, thumb);
          }
          task.done++;
          progress.textContent = `Preparing covers · ${task.done} of ${task.total}`;
          if (cursor < queue.length && chosen.slice(offset, offset + pageSize).includes(item)) update(true);
        }
      }
      await Promise.all(Array.from({length:Math.min(3, queue.length)}, worker));
      if (job === task) {
        job = null;
        update(true);
        if (findMissing && bytes < maxBytes) {
          const count = chosen.filter(item => previews.has(item)).length;
          progress.textContent = `${count} of ${chosen.length} covers loaded.` +
            (count < chosen.length ? ' The rest use illustrations.' : '');
        }
      }
    }

    fetchButton.onclick = () => {
      if (job) { job = null; update(true); }
      else void prepare(true);
    };

    function select() {
      chosen = items.filter((_, i) => cards[i].checked);
      offset = 0;
      void prepare();
    }

    dialog.addEventListener('change', event => {
      if (event.target === all) cards.forEach(box => { box.checked = all.checked; });
      if (event.target === all || event.target.name === 'card') select();
      else if (event.target === covers) void prepare();
      else if (event.target.type === 'checkbox') update();
    });
    find('#share-title').oninput = () => {
      const heading = preview.querySelector('h1');
      if (heading) heading.textContent = cleanTitle(find('#share-title').value);
    };
    author.oninput = message.oninput = () => {
      // Leave the preview images in place while the sender types.
      const credit = preview.querySelector('.signature');
      if (credit) credit.innerHTML = signature(options());
    };
    pages.onclick = event => {
      const button = event.target.closest('button[data-page]');
      if (!button) return;
      offset += Number(button.dataset.page) * pageSize;
      update();
    };
    send.onclick = () => {
      if (!busy && chosen.length) sendOptions(dialog, chosen.slice(), options(), !!job);
    };
    buttons.forEach(button => {
      button.onclick = async () => {
        if (busy || !chosen.length) return;
        busy = true;
        dialog.inert = true;
        status.textContent = 'Preparing your file…';
        const format = button.dataset.format;
        try {
          const config = options();
          const result = await save(format, exportShare(format, chosen, config));
          if (format === 'html' && !result.canceled) rememberAuthor(config.author);
          status.textContent = result.canceled ? 'Save canceled.' : format === 'html'
            ? 'Your page is ready to send. Your friend can open it in any browser.'
            : 'Your file is ready to send. Your friend can choose Import a collection in Mimati.';
        } catch {
          status.textContent = 'Couldn’t save the file. Check your links, file size and destination.';
        } finally {
          dialog.inert = false;
          busy = false;
          button.focus();
        }
      };
    });
    dialog.onkeydown = event => event.stopPropagation();
    dialog.oncancel = event => { if (busy) event.preventDefault(); };
    find('#share-close').onclick = () => dialog.close();
    dialog.onclose = () => { job = null; previews.clear(); dialog.remove(); };
    document.body.append(dialog);
    select();
    dialog.showModal();
  }

  root.CurioShare = {open, exportShare, handoff};
})(globalThis);
