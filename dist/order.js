'use strict';
// One device-local order for the whole library. Moving an item must never
// change its edit date, touch the sync journal, or move a hidden result.
const MimatiOrder = (() => {
  const sortKey = 'mimati.library.sort';
  const orderKey = 'mimati.library.order';
  const choices = ['newest','oldest','title','updated','manual'];
  let ids = [], mode = 'newest', source, target;
  try {
    const saved = localStorage.getItem(sortKey);
    if (choices.includes(saved)) mode = saved;
    const order = JSON.parse(localStorage.getItem(orderKey));
    if (Array.isArray(order) && order.every(id => typeof id === 'string')) ids = order;
  } catch { /* Private window or invalid preference. */ }

  function save(key, value) {
    try { localStorage.setItem(key, value); }
    catch { toast('Storage unavailable. Your order will last until you close the app.', true); }
  }
  function remember(sort) {
    if (!choices.includes(sort)) return;
    mode = sort;
    save(sortKey, sort);
  }

  function arrange(items) {
    const remaining = new Map(items.map(item => [item.id, item]));
    const ranked = [];
    for (const id of ids) {
      if (!remaining.has(id)) continue;
      ranked.push(remaining.get(id));
      remaining.delete(id);
    }
    // On first use and for newly added cards, keep the usual newest-first order.
    return [...remaining.values()].sort((a,b) => b.createdAt - a.createdAt).concat(ranked);
  }

  function move(items, visible, from, to) {
    const ordered = visible.map(item => item.id);
    const at = ordered.indexOf(from);
    if (at < 0 || !Number.isInteger(to) || to < 0 || to >= ordered.length || at === to) return false;
    ordered.splice(at, 1);
    ordered.splice(to, 0, from);
    const shown = new Set(ordered);
    let index = 0;
    ids = arrange(items).map(item => shown.has(item.id) ? ordered[index++] : item.id);
    save(orderKey, JSON.stringify(ids));
    return true;
  }

  function handle(item) {
    return `<button type="button" draggable="true" class="move-handle" data-move-item="${esc(item.id)}"
      title="Drag to reorder, click to choose a position, or use the arrow keys"
      aria-label="Move ${esc(item.title)}. Use arrow keys or choose a position." aria-haspopup="dialog">
      <svg width="16" height="18" viewBox="0 0 16 18" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="3" r="1.6"/><circle cx="11" cy="3" r="1.6"/>
        <circle cx="5" cy="9" r="1.6"/><circle cx="11" cy="9" r="1.6"/>
        <circle cx="5" cy="15" r="1.6"/><circle cx="11" cy="15" r="1.6"/>
      </svg>
    </button>`;
  }

  function position(id, to, visible = currentItems()) {
    if (current.sort !== 'manual' || libraryBusy) return;
    const cards = document.getElementById('cards').children;
    const from = visible.findIndex(item => item.id === id);
    const card = cards[from], destination = cards[to];
    if (!card || !destination) return;
    if (!move(library.items, visible, id, to)) return;
    // Preserve the existing DOM, loaded artwork and expanded tags on every move.
    if (from < to) destination.after(card);
    else destination.before(card);
    card.querySelector('[data-move-item]').focus({preventScroll:true});
    card.scrollIntoView({block:'nearest'});
    document.querySelector('#move-status').textContent = 'Moved to position ' + (to + 1) + ' of ' + visible.length + '.';
  }

  function choose(id) {
    const visible = currentItems();
    const index = visible.findIndex(item => item.id === id);
    if (index < 0 || libraryBusy) return;
    small.innerHTML = `<form class="small-dialog-content move-dialog">
      <h2>Move to position</h2>
      <p>${esc(visible[index].title)}</p>
      <label>Position among the ${visible.length} visible ${visible.length === 1 ? 'save' : 'saves'}
        <input type="number" name="position" min="1" max="${visible.length}" required value="${index + 1}" autofocus>
      </label>
      <div class="dialog-actions"><button type="button" class="secondary-button" data-small="close">Cancel</button>
      <button type="submit" class="primary-button">Move</button></div>
    </form>`;
    small.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      const to = event.target.elements.position.valueAsNumber - 1;
      small.close();
      position(id, to);
    });
    small.showModal();
    small.querySelector('input').select();
  }

  function highlight(card) {
    if (target === card) return;
    if (target) delete target.dataset.insert;
    target = card;
    if (!card) return;
    const later = source.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING;
    card.dataset.insert = later ? 'after' : 'before';
  }
  function clear() {
    highlight(null);
    source?.classList.remove('moving');
    source = null;
  }
  function dragging() {
    if (source && !source.isConnected) clear();
    return !!source;
  }

  function bind(root) {
    root.insertAdjacentHTML('afterend','<div id="move-status" role="status" aria-live="polite"></div>');
    root.addEventListener('click', event => {
      const button = event.target.closest('[data-move-item]');
      if (button) choose(button.dataset.moveItem);
    });
    root.addEventListener('keydown', event => {
      const button = event.target.closest('[data-move-item]');
      if (!button || event.ctrlKey || event.metaKey || event.altKey) return;
      const id = button.dataset.moveItem;
      const visible = currentItems();
      const i = visible.findIndex(item => item.id === id);
      const to = {ArrowLeft:i-1, ArrowUp:i-1, ArrowRight:i+1, ArrowDown:i+1, Home:0, End:visible.length-1}[event.key];
      if (to === undefined) return;
      event.preventDefault();
      position(id, to, visible);
    });
    root.addEventListener('dragstart', event => {
      clear();
      const button = event.target.closest('[data-move-item]');
      if (!button || !event.dataTransfer || libraryBusy) return;
      source = button.closest('.save-card');
      // Avoid text/URL payloads so other applications cannot receive note data.
      event.dataTransfer.setData('application/x-mimati-move', '1');
      event.dataTransfer.effectAllowed = 'move';
      source.classList.add('moving');
    });
    document.addEventListener('dragover', event => {
      if (!dragging()) return;
      event.preventDefault();
      const card = event.target.closest?.('#cards .save-card');
      highlight(card && card !== source ? card : null);
      event.dataTransfer.dropEffect = target ? 'move' : 'none';
    });
    document.addEventListener('dragleave', event => {
      if (!event.relatedTarget) highlight(null);
    });
    document.addEventListener('drop', event => {
      if (!dragging()) return;
      event.preventDefault();
      const id = source.dataset.item;
      const card = event.target.closest?.('#cards .save-card');
      clear();
      if (card) {
        const visible = currentItems();
        position(id, visible.findIndex(item => item.id === card.dataset.item), visible);
      }
    });
    window.addEventListener('dragend', clear);
    window.addEventListener('blur', clear);
  }
  return {sort: () => mode, remember, arrange, move, handle, bind, dragging};
})();
