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
    return (name ? `<p class="byline">Curated by <bdi data-mimati-author>${escape(name)}</bdi></p>` : '') +
      (text ? `<p class="dedication" data-mimati-message dir="auto">${escape(text)}</p>` : '');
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

  // Preview and export use the same allowlist. Mark the visible fields
  // directly so there is no second copy of the data hidden in the page.
  function selection(items, options = {}) {
    if (!items.length) throw Error('Choose at least one card.');
    return {
      version: 1,
      title: cleanTitle(options.title),
      items: items.map(item => {
        const url = model.safeUrl(item.url);
        if (!url || url.length > 16000 || !/^https?:\/\//i.test(item.url)) {
          throw Error('Check the selected web links.');
        }
        const pictures = options.images === true && Array.isArray(item.images)
          ? item.images.filter(image => isImage(image?.data)).slice(0, 30) : [];
        const notes = options.notes === true ? model.noteText(item) : '';
        if (notes.length > model.NOTE_LIMIT) throw Error('A selected note is too long.');
        return {
          url,
          title: String(item.title || model.domain(url)).slice(0, 500),
          notes,
          tags: options.tags === true ? model.tags(item.tags) : [],
          images: pictures.map(({data}) => data)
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
    .curio-paper h2 [aria-hidden]{font:18px sans-serif;font-variant-emoji:text;white-space:nowrap;color:var(--link)}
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
    .curio-paper footer{border-bottom:0;border-top:1px solid var(--rule);margin-top:32px;padding:24px 0 0;
      flex-wrap:wrap;gap:16px;color:var(--label);font-size:14px}
    .curio-paper footer strong{display:block;color:var(--heading);font:normal 24px/1.25 Georgia,serif}
    .curio-paper footer small{display:block;margin-top:4px;text-wrap:balance;font-size:13px}
    .curio-paper footer a{display:inline-block;border-radius:8px;padding:10px 17px;color:#fff;
      background:var(--link);font-weight:600;font-variant-emoji:text}
    .curio-paper footer a:hover{background:var(--heading)}
    .curio-paper .reader-credit{width:100%;display:flex;justify-content:space-between;gap:8px 16px;
      flex-wrap:wrap;border-top:1px solid var(--rule);padding-top:14px;font-size:13px}
    .curio-paper .reader-credit em{font:italic 16px Georgia,serif}
    @container (max-width:570px){.curio-paper footer{align-items:start;flex-direction:column}}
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
        return `<span class="card-visual"><img data-mimati-cover alt="" loading="lazy" src="${thumbnail}"></span>`;
      }
      const key = art.key(source);
      drawings.add(key);
      return `<span class="card-visual" data-mimati-art="${key}">${art.draw(key)}</span>`;
    }
    const cards = data.items.map((item, index) => `
      <article data-mimati-card>
        <a data-mimati-link href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">
          ${visual(originals[index])}
          <div class="print"><span>${escape(model.domain(item.url))}</span>${String(index + offset + 1).padStart(2, '0')}</div>
          <h2><span data-mimati-name>${escape(item.title)}</span><span aria-hidden="true">&nbsp;↗</span></h2>
        </a>
        ${item.notes ? `<p data-mimati-notes>${noteText(item.notes)}</p>` : ''}
        ${item.tags.length ? `<div class="topics">${item.tags.map(t => `<span data-mimati-tag>${escape(t)}</span>`).join('')}</div>` : ''}
        ${item.images.map((data, i) => `<img data-mimati-image loading="lazy" alt="Clipping ${i + 1}" src="${data}">`).join('')}
      </article>`).join('');
    return `<div class="curio-paper">
      ${art.definitions(drawings)}
      <header><strong>${readerMark}<span>m<b>i</b>mat<b>i</b></span></strong><small>${total} ${total === 1 ? 'find' : 'finds'}</small></header>
      <div class="paper-intro">
        <h1 data-mimati-title>${escape(data.title)}</h1>
        <div class="signature">${signature(config)}</div>
      </div>
      <section>${cards}</section>
      <footer>
        <div><strong>Enjoyed this collection?</strong>Create your own with Mimati.
          <small>Already have Mimati? Drag this file into your library.</small></div>
        <a data-curio-project href="${model.PROJECT_URL}" target="_blank" rel="noopener noreferrer">Get Mimati ↗</a>
        <div class="reader-credit"><span>Open source. Runs locally. No login. No nonsense.</span>
          <em>Made with curiosity by Artlabs</em></div>
      </footer></div>`;
  }

  function exportShare(format, items, options) {
    const data = selection(items, options);
    if (format !== 'html') throw Error('Unknown share format.');
    const theme = root.document?.documentElement?.dataset?.theme === 'amate' ? 'amate' : 'colibri';
    return `<!doctype html>
<html lang="en" data-theme="${theme}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escape(data.title)} · Mimati</title>
<style>body{margin:0;padding:clamp(20px,5vw,70px);background:var(--reader-page)}${readerStyle}</style>
</head><body><main data-mimati-collection="1" data-mimati-count="${data.items.length}">${reader(data, items, options)}</main></body></html>`;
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

  async function save(items, config) {
    const content = exportShare('html', items, config);
    const title = cleanTitle(config.title);
    if (root.curioDesktop) return root.curioDesktop.saveShare({format:'html', content, title});
    const link = document.createElement('a');
    link.download = model.shareFilename(title);
    link.href = URL.createObjectURL(new Blob([content], {type:'text/html;charset=utf-8'}));
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    return {canceled: false};
  }

  const unsupported = 'This device can’t share HTML files here. Save a copy to send instead.';

  // Present the file directly within the click gesture. Some browsers expose
  // Web Share but accept only text or certain attachment types.
  async function handoff(format, items, config = {}) {
    if (format !== 'html') throw Error('Only HTML pages can be shared.');
    const app = root.curioDesktop;
    if (!app?.shareNative && (!root.navigator?.share || !root.File)) return unsupported;
    const content = exportShare('html', items, config);
    const title = cleanTitle(config.title);
    if (app?.shareNative) {
      await app.shareNative({format, content, title});
      return 'Choose an app and a recipient in the share menu.';
    }
    const data = {files:[new File([content], model.shareFilename(title), {type:'text/html'})]};
    if (root.navigator.canShare && !root.navigator.canShare(data)) return unsupported;
    await root.navigator.share(data);
    return 'Share menu closed.';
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
            <label for="share-author">Curated by</label>
            <input type="text" id="share-author" placeholder="Name or nickname" maxlength="80"
              autocomplete="off" aria-describedby="share-name-hint" value="${escape(lastAuthor())}">
            <small id="share-name-hint">Saved on this device. Clear to hide the byline.</small>
            <label for="share-message">Personal message</label>
            <textarea id="share-message" placeholder="For your curiosity." rows="2" maxlength="280" autocomplete="off"></textarea>
          </div>
          <label class="share-all"><input type="checkbox" id="share-all">Select all<span id="share-count" aria-live="polite"></span></label>
          <div class="share-list">${items.map((item, i) => `
            <label><input type="checkbox" checked name="card" value="${i}">
              <span>${escape(item.title)}<small>${escape(item.url)}</small></span>
            </label>`).join('')}</div>
          <p>Check titles and full URLs for private details.</p>
          <fieldset><legend>Also include</legend>
            ${Object.entries(fields).map(([name, text]) => `<label><input type="checkbox" name="${name}">${text}</label>`).join('')}
          </fieldset>
          <p id="share-image-warning" hidden>Image clippings may include private metadata, such as location.</p>
          <div class="cover-options">
            <label><input type="checkbox" name="covers" checked>Cover previews</label>
            <small>Includes thumbnails of uploaded covers. Missing covers use illustrations.</small>
            <button id="share-fetch" class="text-button" hidden>Find website previews</button>
            <small id="cover-progress" role="status"></small>
          </div>
        </div>
        <div class="share-reader">
          <div class="share-preview-bar">
            <div id="share-drag" hidden>
              <svg aria-hidden="true" width="16" height="20" viewBox="0 0 16 20" fill="currentColor">
                <circle cx="5" cy="4" r="1.65"/><circle cx="11" cy="4" r="1.65"/>
                <circle cx="5" cy="10" r="1.65"/><circle cx="11" cy="10" r="1.65"/>
                <circle cx="5" cy="16" r="1.65"/><circle cx="11" cy="16" r="1.65"/>
              </svg>
              <strong>Drag to share</strong><span></span>
            </div>
            <span id="share-reader-label">Reader preview</span>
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
        <button class="secondary-button" data-format="html">Save a copy</button>
        <button class="secondary-button" id="share-email">
          <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="2" y="4.5" width="20" height="15" rx="2.5"/><path d="m3 6 9 7 9-7"/></svg>
          Email
        </button>
        <button class="primary-button" id="share-send">
          <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m-4 4 4-4 4 4M6 10H4v11h16V10h-2"/></svg>
          Share…
        </button>
      </div>`;
    const find = selector => dialog.querySelector(selector);
    const all = find('#share-all'), status = find('#share-status'), preview = find('#share-preview');
    const cards = Array.from(dialog.querySelectorAll('input[name=card]'));
    const copy = find('[data-format=html]');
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
      ...Object.fromEntries(Object.keys(fields).map(name => [name, find('input[name=' + name + ']').checked]))
    });
    const delivery = root.MimatiDelivery.attach({
      dialog,
      file() {
        const config = options();
        return {format:'html', title:cleanTitle(config.title), content:exportShare('html', chosen, config)};
      },
      mail() {
        const config = options();
        const data = selection(chosen.slice(0, 3), config);
        return {
          title:data.title, total:chosen.length, theme:document.documentElement.dataset.theme,
          author:cleanAuthor(config.author), message:config.message,
          items:data.items.map(({url, title, notes, tags}) => ({url, title, notes, tags}))
        };
      },
      remember:() => rememberAuthor(author.value),
      save:() => save(chosen, options())
    });

    function update(keepScroll = false, pageOnly = false) {
      const count = chosen.length;
      all.checked = count > 0 && count === cards.length;
      all.indeterminate = count > 0 && count < cards.length;
      all.disabled = !cards.length;
      find('#share-count').textContent = count + ' of ' + cards.length + ' selected';
      copy.disabled = send.disabled = !count || !!job;
      if (!pageOnly) delivery.refresh(!copy.disabled);
      const config = options();
      find('#share-image-warning').hidden = !config.images;
      status.textContent = job ? 'Preparing your page…'
        : count ? 'One HTML file to open in a browser or drop into Mimati.'
        : 'Select at least one card to share.';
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
        copy.disabled = send.disabled = true;
        delivery.refresh(false);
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
      delivery.refresh(!copy.disabled);
      const heading = preview.querySelector('h1');
      if (heading) heading.textContent = cleanTitle(find('#share-title').value);
    };
    author.oninput = message.oninput = () => {
      delivery.refresh(!copy.disabled);
      // Leave the preview images in place while the sender types.
      const credit = preview.querySelector('.signature');
      if (credit) credit.innerHTML = signature(options());
    };
    pages.onclick = event => {
      const button = event.target.closest('button[data-page]');
      if (!button) return;
      offset += Number(button.dataset.page) * pageSize;
      update(false, true);
    };
    async function deliver(button) {
      if (busy || job || !chosen.length || button.disabled) return;
      busy = true;
      dialog.inert = true;
      status.textContent = 'Preparing your page…';
      try {
        const config = options();
        if (button === send) {
          const result = await handoff('html', chosen, config);
          if (result !== unsupported) rememberAuthor(config.author);
          status.textContent = result;
        } else {
          const result = await save(chosen, config);
          if (!result.canceled) rememberAuthor(config.author);
          status.textContent = result.canceled ? 'Save canceled.' : 'Your HTML page is ready to send.';
        }
      } catch (err) {
        status.textContent = err.name === 'AbortError' ? 'Sharing canceled.'
          : button === send ? 'Couldn’t open the share menu. Save a copy to send instead.'
          : 'Couldn’t save the page. Check your links, file size and destination.';
      } finally {
        dialog.inert = false;
        busy = false;
        button.focus();
      }
    }
    send.onclick = () => deliver(send);
    copy.onclick = () => deliver(copy);
    dialog.onkeydown = event => event.stopPropagation();
    dialog.oncancel = event => { if (busy) event.preventDefault(); };
    find('#share-close').onclick = () => dialog.close();
    dialog.onclose = () => { job = null; delivery.dispose(); previews.clear(); dialog.remove(); };
    document.body.append(dialog);
    select();
    dialog.showModal();
  }

  root.CurioShare = {open, exportShare, handoff};
})(globalThis);
