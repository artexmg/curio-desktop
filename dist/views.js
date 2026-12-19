// View preferences are local to this device. Filters and sort order survive a view change.
'use strict';
const CurioViews = (() => {
  const modes = [
    ['grid', 'Large cards', 'grid'],
    ['compact', 'Small thumbnails', 'compact'],
    ['list', 'Detailed list', 'details'],
    ['text', 'Text only', 'list']
  ];
  const key = 'curio.library.layout';
  function read() {
    try {
      const mode = localStorage.getItem(key);
      if (modes.some(([id]) => id === mode)) return mode;
    } catch {}
    return 'grid';
  }
  function change(mode) {
    if (!modes.some(([id]) => id === mode)) return;
    current.layout = mode;
    try { localStorage.setItem(key, mode); } catch {}
    render();
    app.querySelector('[data-layout="' + mode + '"]')?.focus({preventScroll:true});
  }
  function controls() {
    return `<div class="layout-switch" role="group" aria-label="View as">
      ${modes.map(([id, title, glyph]) => `<button class="icon-button ${current.layout===id?'selected':''}"
        data-layout="${id}" title="${title}" aria-label="${title}" aria-pressed="${current.layout===id}">${icon(glyph)}</button>`).join('')}
    </div>`;
  }
  function tags(item, limit) {
    const more = item.tags.length - limit;
    const tag = t => `<button class="tag" title="${esc(t)}" data-tag="${esc(t)}">${esc(t)}</button>`;
    return `<div class="tag-row">${item.tags.slice(0,limit).map(tag).join('')}${more>0 ?
      `<button class="tag tag-count" data-expand-tags aria-expanded="false" aria-label="Show ${more} more tags">+${more}</button>
      <span class="extra-tags" hidden>${item.tags.slice(limit).map(tag).join('')}</span>` : ''}</div>`;
  }
  function expand(button) {
    const row = button.closest('.tag-row');
    const extra = row.querySelector('.extra-tags');
    const count = extra.childElementCount;
    extra.hidden = !extra.hidden;
    button.setAttribute('aria-expanded', String(!extra.hidden));
    button.setAttribute('aria-label', extra.hidden ? 'Show ' + count + ' more tags' : 'Show fewer tags');
    button.textContent = extra.hidden ? '+' + count : 'Less';
  }
  const day = new Intl.DateTimeFormat(undefined, {year:'numeric', month:'short', day:'numeric'});
  const stamp = new Intl.DateTimeFormat(undefined, {dateStyle:'medium', timeStyle:'short'});
  function dates(item, detail = false) {
    function time(value, label) {
      const date = new Date(value);
      if (!Number.isFinite(date.getTime())) return '';
      const full = esc(label + ' ' + stamp.format(date));
      return `<time datetime="${date.toISOString()}" title="${full}" aria-label="${full}">${detail ? full : esc(day.format(date))}</time>`;
    }
    const saved = time(item.createdAt, 'Saved');
    const edited = time(M.lastChanged(item), 'Last edited') || saved;
    return detail ? saved + edited : edited;
  }
  function card(item) {
    const id = esc(item.id), title = esc(item.title), domain = esc(M.domain(item.url));
    const col = library.collections.find(c => c.id === item.collectionId);
    const type = M.typeList(library).find(t => t.id === item.type);
    const label = esc(type?.label || 'Link');
    const favorite = `<button class="favorite-button ${item.favorite?'is-favorite':''}" data-favorite="${id}" title="${item.favorite?'Remove from':'Add to'} favorites" aria-label="${item.favorite?'Remove from':'Add to'} favorites — ${title}" aria-pressed="${item.favorite}">${icon('star')}</button>`;
    const start = `<article class="save-card" data-item="${id}" title="Open ${domain} in your browser">${current.sort==='manual' ? MimatiOrder.handle(item) : ''}`;
    const link = `<h2><a class="card-link" href="${esc(M.safeUrl(item.url))}" target="_blank" rel="noopener noreferrer" title="${title}" aria-label="Open ${title} in your browser">${title}</a></h2>`;
    const collection = `<span class="card-collection" title="${esc(col?.name || 'Unsorted')}"><i style="background:${col?.color || '#b3baaa'}"></i><span>${esc(col?.name || 'Unsorted')}</span></span>`;
    const actions = `<div class="card-actions">
      <button type="button" class="edit-note" data-share-item="${id}" title="Share card" aria-label="Share card — ${title}">${icon('share')}<span>Share</span></button>
      <button type="button" class="edit-note" data-edit-item="${id}" title="Edit note" aria-label="Edit note — ${title}">${icon('edit')}<span>Edit</span></button>
      <button type="button" class="edit-note delete-save" data-delete-item="${id}" title="Delete save" aria-label="Delete save — ${title}">${icon('trash')}</button>
    </div>`;
    // Build a real text-only row so large collections don't request remote covers.
    if (current.layout === 'text') {
      return `${start}${favorite}<div class="row-info">${link}
        <div class="row-source"><span>${domain}</span><span>${label}</span>${item.demo?'<span>Example</span>':''}${dates(item)}</div>
        </div>${tags(item,4)}${collection}${actions}</article>`;
    }
    const artwork = {video:'film',repository:'code',recipe:'recipe',report:'research',image:'design',article:'research'};
    const cover = item.cover || 'assets/' + (artwork[item.type] || 'design') + '.svg';
    const compact = current.layout === 'compact';
    return `${start}
      <div class="card-cover type-${esc(item.type)}">
        <img src="${esc(cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">
        <span class="type-badge" title="${label}">${icon(item.type)}<span>${label}</span></span>${favorite}
        ${item.type==='video'?'<span class="play-icon">'+icon('video')+'</span>':''}
        ${item.demo?'<span class="example-label">EXAMPLE</span>':''}
      </div>
      <div class="card-body">
        <div class="card-source"><span>${domain}${icon('arrow')}</span>${item.images.length?'<span>'+icon('image')+item.images.length+'</span>':''}${dates(item)}</div>
        ${link}
        ${compact?'':'<p class="why-preview">'+esc(M.noteText(item)||item.description||'Add a little context. What caught your eye?')+'</p>'}
        ${tags(item,compact?2:3)}
        <div class="card-bottom">${collection}${actions}</div>
      </div></article>`;
  }
  return {read,change,controls,card,expand,dates};
})();
