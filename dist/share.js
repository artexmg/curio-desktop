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
          notes: options.notes === true ? String(item.notes || '').slice(0, 100000) : '',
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

  const readerStyle = `
    .curio-paper{container-type:inline-size;max-width:1050px;margin:auto;color:#2c4035;
      font:15px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;overflow-wrap:anywhere}
    .curio-paper header,.curio-paper footer{display:flex;justify-content:space-between;
      align-items:center;border-bottom:1px solid #d7dbcd;padding-bottom:12px;gap:10px}
    .curio-paper header strong{display:flex;align-items:center;gap:5px;font:700 32px/1 Georgia,serif;letter-spacing:-1.5px}
    .curio-paper header b{color:#b76345}
    .curio-paper header small{font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#6c7967}
    .curio-paper .paper-intro{margin:clamp(24px,5cqi,56px) 0}
    .curio-paper h1{font:normal clamp(34px,7cqi,76px)/1.08 Georgia,serif;letter-spacing:-.035em;
      text-wrap:balance;margin:0;color:#334733}
    .curio-paper section{display:grid;gap:20px;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr))}
    .curio-paper article{border:1px solid #e1e4d8;border-radius:14px;background:#fffefa;
      overflow:hidden;padding:0 22px 22px;box-shadow:0 4px 14px #243d2706;min-width:0}
    .curio-paper a{display:block;color:inherit;text-decoration:none}
    .curio-paper p a{display:inline;text-decoration:underline;text-underline-offset:.16em}
    .curio-paper a:hover h2,.curio-paper a:focus h2{text-decoration:underline;text-underline-offset:.15em}
    .curio-paper .card-visual{display:block;margin:0 -22px;aspect-ratio:16/9;overflow:hidden;background:#e4eadc}
    .curio-paper .card-visual>img,.curio-paper .card-visual>svg{display:block;width:100%;height:100%;
      margin:0;border-radius:0;object-fit:cover}
    .curio-paper .print{display:flex;align-items:center;justify-content:space-between;
      padding:12px 0 10px;color:#6a785e;font:italic 19px Georgia,serif}
    .curio-paper .print:first-child{margin:0 -22px 18px;padding-inline:22px;background:#e4eadc}
    .curio-paper article:nth-child(3n+2) .print:first-child{background:#f6e6dc;color:#924e30}
    .curio-paper article:nth-child(3n) .print:first-child{background:#eee9d5;color:#716233}
    .curio-paper .print span{font:500 13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;margin-right:14px}
    .curio-paper h2{font:normal 26px/1.2 Georgia,serif;letter-spacing:-.4px;margin:0}
    .curio-paper h2 span{font:18px sans-serif;white-space:nowrap;color:#ad5536}
    .curio-paper p{white-space:pre-wrap;margin:14px 0 0;color:#455a4b}
    .curio-paper .signature:not(:empty){border-left:3px solid #c87550;padding-left:15px;
      margin-top:clamp(16px,2.5cqi,26px);max-width:68ch}
    .curio-paper .byline{margin:0;font-size:14px;color:#61715a}
    .curio-paper .byline bdi{font-weight:600;color:#334733}
    .curio-paper .dedication{margin:0;font:italic clamp(19px,2.3cqi,24px)/1.4 Georgia,serif;color:#8f4f34}
    .curio-paper .byline+.dedication{margin-top:4px}
    .curio-paper .thought{font:italic 18px/1.5 Georgia,serif;color:#8f4f34}
    .curio-paper .topics{display:flex;gap:6px;flex-wrap:wrap;margin-top:18px}
    .curio-paper .topics span{background:#eef1e7;border-radius:30px;padding:3px 10px;font-size:12px;color:#55634c}
    .curio-paper img{display:block;width:100%;height:auto;margin-top:16px;border-radius:7px}
    .curio-paper footer{border-bottom:0;border-top:1px solid #d7dbcd;margin-top:32px;padding:16px 0;
      flex-wrap:wrap;color:#64735c;font:italic 17px Georgia,serif}
    .curio-paper footer a{color:#93482c;font:600 14px/1.8 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
      text-decoration:underline;text-underline-offset:.22em}
    .curio-paper footer a:hover{color:#334733}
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
        ${item.why ? `<p class="thought">${noteText(item.why)}</p>` : ''}
        ${item.notes ? `<p>${noteText(item.notes)}</p>` : ''}
        ${item.tags.length ? `<div class="topics">${item.tags.map(t => `<span>${escape(t)}</span>`).join('')}</div>` : ''}
        ${item.images.map((img, i) => `<img loading="lazy" alt="Clipping ${i + 1}" src="${img.data}">`).join('')}
      </article>`).join('');
    return `<div class="curio-paper">
      ${art.definitions(drawings)}
      <header><strong><svg width="30" height="30" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <path d="M10 8a4 4 0 0 1 4-4h20a4 4 0 0 1 4 4v36L24 35 10 44Z" fill="#C87550"/>
        <path d="M24 28c-10 0-13-12-4-15 5-2 10 0 10 5 0 4-4 7-10 7" stroke="#FAF3E5" stroke-width="3.5" stroke-linecap="round"/>
      </svg><span>curio<b>.</b></span></strong><small>${total} ${total === 1 ? 'find' : 'finds'}</small></header>
      <div class="paper-intro">
        <h1>${escape(data.collections[0].name)}</h1>
        <div class="signature">${signature(config)}</div>
      </div>
      <section>${cards}</section>
      <footer>
        <span>Collected with Curio.</span>
        <a data-curio-project href="${model.PROJECT_URL}" target="_blank" rel="noopener noreferrer">Get Curio on GitHub ↗</a>
      </footer></div>`;
  }

  function exportShare(format, items, options) {
    const data = selection(items, options);
    if (format === 'json') return JSON.stringify(data);
    if (format !== 'html') throw Error('Unknown share format.');
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escape(data.collections[0].name)} · Curio</title>
<style>body{margin:0;padding:clamp(20px,5vw,70px);background:#f7f7f1}${readerStyle}</style>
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
    context.fillStyle = '#f7f7f1';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const scale = Math.max(canvas.width / width, canvas.height / height);
    context.drawImage(image, (canvas.width - width * scale) / 2, (canvas.height - height * scale) / 2,
      width * scale, height * scale);
    return canvas.toDataURL('image/jpeg', 0.84);
  }

  async function save(format, content) {
    if (root.curioDesktop) return root.curioDesktop.saveShare({format, content});
    const link = document.createElement('a');
    link.download = 'Curio-share.' + format;
    const type = format === 'html' ? 'text/html' : 'application/json';
    link.href = URL.createObjectURL(new Blob([content], {type}));
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    return {canceled: false};
  }

  function open({items, title}) {
    if (document.getElementById('share-dialog')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'share-dialog';
    dialog.setAttribute('aria-labelledby', 'share-heading');
    const fields = {why: 'Why I saved this', notes: 'My notes', tags: 'Tags', images: 'Image clippings'};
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
            <small id="share-name-hint">Curio remembers your name on this device. Clear it to omit the byline.</small>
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
            <small>Includes thumbnails of your card covers, even ones you uploaded. Missing covers use Curio illustrations.</small>
            <button id="share-fetch" class="text-button" hidden>Find website previews</button>
            <small id="cover-progress" role="status"></small>
          </div>
          <fieldset><legend>Also include</legend>
            ${Object.entries(fields).map(([name, text]) => `<label><input type="checkbox" name="${name}">${text}</label>`).join('')}
          </fieldset>
          <p id="share-image-warning" hidden>Clippings keep their metadata. Curio JSON also includes original saved covers with this option.</p>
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
        <button class="secondary-button" data-format="json">Save Curio JSON</button>
        <button class="primary-button" data-format="html">Save HTML page</button>
      </div>`;
    const find = selector => dialog.querySelector(selector);
    const all = find('#share-all'), status = find('#share-status'), preview = find('#share-preview');
    const cards = Array.from(dialog.querySelectorAll('input[name=card]'));
    const buttons = dialog.querySelectorAll('button[data-format]');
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

    function update(keepScroll = false) {
      const count = chosen.length;
      all.checked = count > 0 && count === cards.length;
      all.indeterminate = count > 0 && count < cards.length;
      all.disabled = !cards.length;
      find('#share-count').textContent = count + ' of ' + cards.length + ' selected';
      buttons.forEach(button => { button.disabled = !count || (!!job && button.dataset.format === 'html'); });
      const config = options();
      find('#share-image-warning').hidden = !config.images;
      status.textContent = 'Send the saved file to a friend. HTML opens in a browser. JSON imports into Curio.';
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
            : 'Your file is ready to send. Your friend can choose Import a collection in Curio.';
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

  root.CurioShare = {open, exportShare};
})(globalThis);
