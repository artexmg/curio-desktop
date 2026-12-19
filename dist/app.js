'use strict';
const M=CurioModel, app=document.querySelector('#app'), editor=document.querySelector('#editor'), small=document.querySelector('#small-dialog');
const paths={
 compact:'M3 3h4v4H3zM10 3h4v4h-4zM17 3h4v4h-4zM3 10h4v4H3zM10 10h4v4h-4zM17 10h4v4h-4zM3 17h4v4H3zM10 17h4v4h-4zM17 17h4v4h-4z',
 details:'M3 4h6v6H3zM3 14h6v6H3zM12 5h9m-9 4h6m-6 6h9m-9 4h6',
 share:'M12 16V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2',sync:'M20 7a9 9 0 0 0-16 2M20 3v5h-5M4 17a9 9 0 0 0 16-2M4 21v-5h5',edit:'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z',search:'m21 21-4.7-4.7 M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0',plus:'M12 5v14M5 12h14',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',star:'m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z',archive:'M4 8h16v12H4zM3 3h18v5H3zM9 12h6',shuffle:'m3 5 4 0 10 14h4M17 15l4 4-4 4M3 19h4l10-14h4M17 1l4 4-4 4',folder:'M3 6h6l2 2h10v12H3z',arrow:'M7 17 17 7M7 7h10v10',close:'m6 6 12 12M6 18 18 6',dots:'M5 12h.01M12 12h.01M19 12h.01',check:'m5 12 4 4L19 6',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',upload:'M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',link:'m10 14 4-4M9 16l-2 2a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0M15 8l2-2a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0',video:'m9 7 8 5-8 5zM3 4h18v16H3z',article:'M6 3h9l4 4v14H6zM9 11h7M9 15h7M9 7h3',repository:'m8 7-5 5 5 5m8-10 5 5-5 5m-3-14-2 18',recipe:'M5 3v6a3 3 0 0 0 6 0V3M8 3v18M18 3v18m0-18c-4 3-4 9 0 9',report:'M4 3h16v18H4zM8 17v-5m4 5V7m4 10v-8',image:'M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M8 7h.01',list:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',chevron:'m9 5 7 7-7 7',sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',menu:'M4 6h16M4 12h16M4 18h16',heart:'M20 5c-3-3-6-1-8 1-2-2-5-4-8-1-4 4 0 8 8 15 8-7 12-11 8-15',restore:'M3 5v6h6M3 11a9 9 0 1 1 2 7'};
function icon(name,cls=''){return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.link}"/></svg>`;}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
let library, db, saveQueue=Promise.resolve(), current={view:'all',collection:'',type:'all',query:'',sort:MimatiOrder.sort(),tag:'',layout:CurioViews.read()}, draft, editorDirty=false, formBusy=false, libraryBusy=false;
const desktop=window.curioDesktop;
const appVersion = desktop?.version || '0.4.0';
const about = document.querySelector('#about-dialog');
about.querySelector('[data-theme-icon]').src = MimatiTheme.icon;
const projectUrl = M.PROJECT_URL;
about.querySelector('#about-version').textContent = 'Version ' + appVersion;
about.querySelector('#about-project').href = projectUrl;
about.querySelector('#about-license').href = projectUrl + '#license';
about.querySelector('#about-guide').href = projectUrl + '/blob/main/docs/guide.md';
about.querySelector('#about-download').href = projectUrl + '/releases/latest';
about.querySelector('button').addEventListener('click', () => about.close());
function showAbout() {
  if (!about.open) about.showModal();
}
desktop?.onAbout?.(showAbout);
about.addEventListener('close', captureHash);
async function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open('curio-library',1);req.onupgradeneeded=()=>req.result.createObjectStore('data');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function readLibrary(){if(desktop)return desktop.loadLibrary();db=await openDB();return new Promise((resolve,reject)=>{const req=db.transaction('data').objectStore('data').get('library');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function writeLibrary(data){const snapshot=structuredClone(data);if(new Blob([JSON.stringify(snapshot)]).size>180*1024*1024)throw Error('This collection exceeds 180 MB. Use smaller images or export and remove items before adding more.');const write=async()=>{if(desktop){await desktop.saveLibrary(snapshot);return;}await new Promise((resolve,reject)=>{const tx=db.transaction('data','readwrite');tx.objectStore('data').put(snapshot,'library');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Save was interrupted.'));});};const pending=saveQueue.then(write,write);saveQueue=pending.catch(()=>{});return pending;}
async function commit(next,message){if(libraryBusy){toast('Finishing the previous save. Please try again in a moment.');return false;}libraryBusy=true;app.inert=true;try{await writeLibrary(next);library=next;render();window.CurioSync?.schedule();if(message)toast(message);return true;}catch(e){toast(e.message?.includes('180 MB')?e.message:'Could not save. Your previous collection is safe. Export a backup and try again.',true);console.error(e);return false;}finally{libraryBusy=false;app.inert=false;}}
function toast(message,error=false){const el=document.createElement('div');el.className='toast'+(error?' error':'');el.innerHTML=icon(error?'close':'check')+`<span>${esc(message)}</span>`;document.querySelector('#toasts').append(el);setTimeout(()=>el.remove(),error?9000:4200);}
const activeItems=()=>library.items.filter(i=>!i.archived);
function currentItems() {
 const items = current.sort === 'manual' ? MimatiOrder.arrange(library.items) : library.items;
 return M.filterItems(items, current);
}
function resultsLabel(count) {
 const hint = current.sort === 'manual' && count > 1
   ? '<span class="manual-hint">Drag the grip or click it to move a save on this device.</span>' : '';
 return `<span>${current.query?'SEARCH RESULTS':current.view==='archive'?'ARCHIVED':current.view==='favorites'?'FAVORITES':'THE COLLECTION'}</span>${hint}<span>${count} ${count===1?'save':'saves'}</span>`;
}
function collectionTopics() {
 if (current.view !== 'collection') return '';
 const pool = M.filterItems(library.items, {...current, tag:''});
 const counts = new Map();
 for (const item of pool) {
   for (const tag of item.tags) counts.set(tag, (counts.get(tag) || 0) + 1);
 }
 if (!counts.size && !current.tag) return '';
 if (current.tag && !counts.has(current.tag)) counts.set(current.tag, 0);
 const sorted = [...counts.keys()].sort((a,b) => counts.get(b)-counts.get(a) || a.localeCompare(b));
 const top = sorted.slice(0,['compact','text'].includes(current.layout)?12:6);
 if (current.tag && !top.includes(current.tag)) top[top.length-1] = current.tag;
 const button = (tag, label, count) => `<button type="button" class="topic" data-topic="${esc(tag)}" aria-pressed="${tag===current.tag}">${esc(label)} <span>${count}</span></button>`;
 const rest = sorted.filter(tag => !top.includes(tag)).sort((a,b) => a.localeCompare(b));
 return `<nav class="topics-bar" aria-label="Filter collection by tag">
   ${button('', 'All tags', pool.length)}
   ${top.map(tag => button(tag, tag, counts.get(tag))).join('')}
   ${rest.length ? `<select aria-label="More tags" id="more-tags"><option value="">${rest.length} more tags</option>${rest.map(tag => `<option value="${esc(tag)}">${esc(tag)} (${counts.get(tag)})</option>`).join('')}</select>` : ''}
 </nav>`;
}
function collectionShareLabel(count) {
 return current.tag || current.type !== 'all' || current.query ? 'Share results (' + count + ')' : 'Share collection';
}
function shareCards(items, title) {
 if (!items.length) return;
 CurioShare.open({items, title});
 document.getElementById('share-dialog').addEventListener('close', captureHash, {once:true});
}
function render(){
 if(current.type!=='all'&&!M.typeList(library).some(t=>t.id===current.type))current.type='all';
 const active=activeItems(),collection=library.collections.find(c=>c.id===current.collection),items=currentItems();
 const heading=current.view==='favorites'?'The ones you love.':current.view==='archive'?'Kept for another day.':current.view==='collection'?collection?.name||'Collection':'A home for your curiosity.';
 const sub=current.view==='all'?'Good finds, bright ideas, and the reasons they matter.':current.view==='favorites'?'A little closer to hand.':current.view==='archive'?'Out of the way. Always here when you need them.':'A collection of things worth coming back to.';
 const sample=library.items.some(i=>i.demo)&&!library.settings.demoDismissed;
 app.innerHTML=`<aside class="sidebar"><a class="brand" href="#" aria-label="Mimati home"><img data-theme-icon src="${MimatiTheme.icon}" alt=""><span class="wordmark">m<span>i</span>mat<span>i</span></span></a><div class="workspace"><span class="workspace-mark">A</span><div>My collection<small>A little world of your own</small></div>${icon('chevron')}</div><nav class="primary-nav" aria-label="Library"><button data-view="all" class="nav-button ${current.view==='all'?'active':''}">${icon('grid')}<span>All saves</span><em>${active.length}</em></button><button data-view="favorites" class="nav-button ${current.view==='favorites'?'active':''}">${icon('star')}<span>Favorites</span><em>${active.filter(i=>i.favorite).length}</em></button><button data-action="rediscover" class="nav-button">${icon('shuffle')}<span>Rediscover</span></button><button data-view="archive" class="nav-button ${current.view==='archive'?'active':''}">${icon('archive')}<span>Archive</span></button></nav><div class="sidebar-heading">COLLECTIONS<button class="icon-button" data-action="new-collection" aria-label="New collection">${icon('plus')}</button></div><nav class="collection-nav" aria-label="Collections">${library.collections.map(c=>`<div class="collection-row ${current.view==='collection'&&current.collection===c.id?'active':''}"><button data-collection="${esc(c.id)}"><i style="--collection:${c.color}"></i><span>${esc(c.name)}</span><em>${active.filter(i=>i.collectionId===c.id).length}</em></button><button class="collection-more" data-edit-collection="${esc(c.id)}" aria-label="Edit ${esc(c.name)}">${icon('dots')}</button></div>`).join('')}</nav><button class="new-collection" data-action="new-collection">${icon('plus')}New collection</button><div class="sidebar-bottom"><div class="little-note">Save the link.<br><em>Remember why.</em></div>${window.CurioSync?`<button class="sync-button" data-sync="show">${icon('sync')}<span>Sync devices<small data-sync-status></small></span></button>`:''}<button class="device-button" data-action="settings">${icon('settings')}<span>On this device<small>Backups & settings</small></span><i class="status-dot"></i></button></div></aside><div class="main-shell"><header class="topbar"><button class="icon-button mobile-menu" data-action="toggle-menu" aria-label="Toggle navigation">${icon('menu')}</button><div class="breadcrumb">Personal library <span>/</span> <b>${esc(current.view==='collection'?collection?.name:current.view==='favorites'?'Favorites':current.view==='archive'?'Archive':'All saves')}</b></div><div class="search-wrap">${icon('search')}<input id="search" type="search" placeholder="Find something you saved…" aria-label="Search your collection" value="${esc(current.query)}"><kbd>/</kbd></div><button class="primary-button add-save" data-action="add" title="Save a note, or drag a link anywhere onto your library">${icon('plus')}<span>Save something</span></button></header><main><section class="page-heading"><div class="eyebrow">YOUR VERY OWN CORNER OF THE INTERNET</div><div class="heading-row"><h1>${esc(heading)}</h1>${collection?`<button type="button" class="secondary-button share-collection" data-action="share-collection" ${items.length?'':'disabled'}>${icon('share')}<span>${collectionShareLabel(items.length)}</span></button>`:`<span class="saved-total">${active.length}<small>things worth keeping</small></span>`}</div>${collection?.shared && (collection.shared.author || collection.shared.message)
   ? `<div class="collection-credit">${collectionCredit(collection.shared)}</div>` : `<p>${esc(sub)}</p>`}</section>${sample?`<div class="sample-banner"><span>${icon('sun')}A few examples to make yourself at home.</span><button data-action="start-fresh">Start my collection ${icon('arrow')}</button><button class="icon-button" data-action="dismiss-demo" aria-label="Dismiss examples banner">${icon('close')}</button></div>`:''}<div class="library-toolbar">${CurioTypes.filters()}<div class="view-tools"><select id="sort" aria-label="Sort saved items"><option value="manual" ${current.sort==='manual'?'selected':''}>Manual order</option><option value="updated" ${current.sort==='updated'?'selected':''}>Last edited</option><option value="newest" ${current.sort==='newest'?'selected':''}>Recently saved</option><option value="oldest" ${current.sort==='oldest'?'selected':''}>Oldest first</option><option value="title" ${current.sort==='title'?'selected':''}>Title A–Z</option></select>${CurioViews.controls()}</div></div><div id="collection-topics">${collectionTopics()}</div>${current.tag&&current.view!=='collection'?`<div class="active-filter">Tag: <b>${esc(current.tag)}</b><button data-action="clear-tag" aria-label="Clear tag filter">${icon('close')}</button></div>`:''}<div class="results-label">${resultsLabel(items.length)}</div><section id="cards" class="cards ${current.layout}-layout" aria-label="Saved items">${items.length?items.map(card).join(''):emptyState()}</section><footer class="page-footer"><span>Collected with intention.</span><span>${icon('link')} Drop a link or a Mimati page here.</span></footer></main></div>`;
 app.querySelector('#search').addEventListener('input',e=>{current.query=e.target.value;updateResults();});
 app.querySelector('#sort').addEventListener('change',e=>{current.sort=e.target.value;MimatiOrder.remember(current.sort);updateResults();});
 attachImageErrors(app);
 window.CurioUpdates?.summary();
 window.CurioSync?.summary();
}
const card=CurioViews.card;
MimatiOrder.bind(app);
function emptyState(){const filtered=current.query||current.type!=='all'||current.tag;return `<div class="empty-state"><div class="empty-art">${icon(filtered?'search':'link')}</div><h2>${filtered?'Nothing here just yet.':'Your next good find belongs here.'}</h2><p>${filtered?'Try a different search or clear your filters.':'Save a link, add why it matters, and make this space yours.'}</p><button class="primary-button" data-action="${filtered?'clear-filters':'add'}">${icon(filtered?'restore':'plus')}${filtered?'Clear filters':'Save your first link'}</button></div>`;}
function updateResults(){const items=currentItems();
 const share = app.querySelector('.share-collection');
 if (share) {
   share.disabled = !items.length;
   share.querySelector('span').textContent = collectionShareLabel(items.length);
   document.getElementById('collection-topics').innerHTML = collectionTopics();
 }
 document.querySelector('#cards').innerHTML=items.length?items.map(card).join(''):emptyState();document.querySelector('.results-label').innerHTML=`${resultsLabel(items.length)}`;attachImageErrors(app);}
function attachImageErrors(container){container.querySelectorAll('img').forEach(img=>{img.addEventListener('error',()=>{if(img.dataset.failed)return;img.dataset.failed='true';img.src='assets/design.svg';});});}
function openEditor(item=null,prefill={}){
 draft=item?structuredClone(item):{id:M.uid(),url:'',title:'',description:'',why:'',notes:'',type:'article',collectionId:current.view==='collection'?current.collection:'',tags:[],cover:'',images:[],favorite:false,archived:false,demo:false,createdAt:Date.now(),updatedAt:Date.now(),...prefill};
 const isNew=!item;editorDirty=false;formBusy=false;
 if(isNew&&current.type!=='all')draft.type=current.type;
 draft.type=M.typeOrDefault(draft.type,M.typeList(library));
 editor.innerHTML=`<form id="save-form"><header class="dialog-top"><span class="dialog-eyebrow">${icon(isNew?'plus':'link')}${isNew?'A NEW FIND':'YOUR SAVED FIND'}</span><button type="button" class="icon-button" data-editor="close" aria-label="Close">${icon('close')}</button></header><div class="editor-columns"><div class="editor-main"><h2>${isNew?'Keep something good.':'The story behind the save.'}</h2><p class="dialog-subtitle">A link is the beginning. Your thoughts make it yours.</p><label>Link<div class="url-field">${icon('link')}<input id="item-url" name="url" type="text" inputmode="url" placeholder="Paste or drop a link here…" required value="${esc(draft.url)}"><button type="button" class="text-button" id="fetch-preview">Get details</button></div></label><p class="field-help" id="metadata-status">${desktop?'Fetch a title and cover, or add your own.':'You can customize the title and cover below.'}</p><label>Title<input name="title" aria-label="Title" id="item-title" placeholder="Give this find a name" required maxlength="500" value="${esc(draft.title)}"></label><label class="why-field"><span>${icon('sun')}Notes</span><textarea name="notes" aria-label="Notes" rows="7" maxlength="${M.NOTE_LIMIT}" placeholder="Why did you save this? Add thoughts, timestamps or another link…"></textarea></label><div class="clippings-label"><label>Image clippings <span id="clip-count">${draft.images.length}</span></label><label class="text-button file-label">${icon('plus')}Add images<input id="clip-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden></label></div><div id="clippings"></div><div id="drop-zone" class="drop-zone" tabindex="0" role="button" aria-label="Add image clippings">${icon('image')}<span>Drop an image, click to browse, or paste a screenshot<small>PNG, JPG, WebP or GIF · Up to 8 MB each</small></span></div></div><aside class="editor-side"><div class="cover-preview" id="cover-preview"><img src="${esc(draft.cover||'assets/design.svg')}" alt="Cover preview"></div><label class="secondary-button file-label">${icon('image')}Change cover<input id="cover-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label><div class="type-field"><label for="item-type">Type</label><button class="text-button" type="button" data-action="manage-types">Manage types</button></div><select name="type" aria-label="Type" id="item-type">${CurioTypes.options(draft.type)}</select><label>Collection<select name="collectionId" aria-label="Collection">${'<option value="">Unsorted</option>'}${library.collections.map(c=>`<option value="${esc(c.id)}" ${draft.collectionId===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label><label>Tags<input name="tags" placeholder="e.g. To try, Inspiration" value="${esc(draft.tags.join(', '))}"><span class="field-help">Separate tags with commas.</span></label><label class="check-label"><input type="checkbox" name="favorite" ${draft.favorite?'checked':''}>${icon('star')}Keep in favorites</label>${!isNew?`<a class="open-original" href="${esc(draft.url)}" target="_blank" rel="noopener noreferrer">Open original ${icon('arrow')}</a><div class="saved-date">${CurioViews.dates(draft, true)}</div><button type="button" class="text-button archive-item" data-editor="archive">${icon(draft.archived?'restore':'archive')}${draft.archived?'Restore to collection':'Move to archive'}</button>`:''}<div class="ownership-note">Yours to keep.<br><span>Notes and clippings are included in your Mimati backup.</span></div></aside></div><footer class="dialog-footer">${!isNew?`<button type="button" class="icon-button delete-item" data-editor="delete" aria-label="Delete saved item">${icon('trash')}</button>`:'<span></span>'}<span class="save-status" id="save-status"></span><button type="button" class="secondary-button" data-editor="close">Cancel</button><button class="primary-button" type="submit" id="submit-save">${icon('check')}${isNew?'Save to my collection':'Save changes'}</button></footer></form>`;
 editor.querySelector('textarea[name="notes"]').value=M.noteText(draft);
 renderClippings();attachImageErrors(editor);if(!editor.open)editor.showModal();
 const typeField=editor.querySelector('#item-type');
 if(!isNew||current.type!=='all')typeField.dataset.explicit='true';
 typeField.addEventListener('change',()=>{typeField.dataset.explicit='true';});
 editor.querySelector('form').addEventListener('submit',saveDraft);editor.querySelector('form').addEventListener('input',()=>{editorDirty=true;});
 editor.querySelector('#item-url').addEventListener('change',()=>updateFromUrl());editor.querySelector('#fetch-preview').addEventListener('click',()=>updateFromUrl(true));
 editor.querySelector('#clip-input').addEventListener('change',e=>addImages(e.target.files));editor.querySelector('#cover-input').addEventListener('change',async e=>{if(!e.target.files[0])return;const id=draft.id;try{const data=await fileAsImage(e.target.files[0]);if(!editor.open||draft.id!==id)return;draft.cover=data;editorDirty=true;editor.querySelector('#cover-preview img').src=draft.cover;}catch(e){toast(e.message,true);}});
 const drop=editor.querySelector('#drop-zone');drop.addEventListener('click',()=>editor.querySelector('#clip-input').click());drop.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();editor.querySelector('#clip-input').click();}});drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('dragging');});drop.addEventListener('dragleave',()=>drop.classList.remove('dragging'));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('dragging');if(e.dataTransfer.files.length)addImages(e.dataTransfer.files);});
 editor.querySelector(isNew && !prefill.url ? '#item-url' : '#item-title').focus();
}
async function updateFromUrl(fetch=false){
 const el=editor.querySelector('#item-url'),url=M.safeUrl(el.value);if(!url){editor.querySelector('#metadata-status').textContent='Enter a valid http or https link.';return;}el.value=url;const title=editor.querySelector('#item-title');if(!title.value.trim())title.value=M.defaultTitle(url).slice(0,500);const typeField=editor.querySelector('#item-type');if(!typeField.dataset.explicit)typeField.value=M.typeOrDefault(M.inferType(url),M.typeList(library));editorDirty=true;
 const yt=M.youtubeId(url);if(yt&&!draft.cover){draft.cover='https://i.ytimg.com/vi/'+yt+'/hqdefault.jpg';editor.querySelector('#cover-preview img').src=draft.cover;}
 if(fetch&&desktop){const b=editor.querySelector('#fetch-preview'),s=editor.querySelector('#metadata-status');b.disabled=true;s.textContent='Looking up this page…';const id=draft.id;try{const meta=await desktop.getMetadata(url);if(draft?.id!==id||!editor.open)return;if(M.safeUrl(el.value)!==url)return;if(meta.title)title.value=meta.title;draft.description=meta.description||'';if(M.validCover(meta.cover||meta.image)){draft.cover=meta.cover||meta.image;editor.querySelector('#cover-preview img').src=draft.cover;}s.textContent='Details added. Make them your own.';}catch{if(editor.open&&draft?.id===id)s.textContent='This page could not be read. You can still save the link and add its details.';}finally{b.disabled=false;}}
 else if(fetch)editor.querySelector('#metadata-status').textContent='Suggested title added. Automatic page details are available in the desktop app; you can edit this title and upload a cover here.';
}
async function fileAsImage(file){if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type))throw Error('Please choose a PNG, JPG, WebP or GIF image.');if(file.size>8*1024*1024)throw Error('Please choose an image smaller than 8 MB.');return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('That image could not be read.'));reader.readAsDataURL(file);});}
async function addImages(files){const id=draft.id;for(const file of files){if(draft.images.length>=30){toast('Each save can hold up to 30 image clippings.',true);break;}try{const data=await fileAsImage(file);if(!editor.open||draft.id!==id)return;draft.images.push({id:M.uid(),name:file.name||'Pasted image',data});editorDirty=true;}catch(e){toast(e.message,true);}}renderClippings();}
function renderClippings(){const target=editor.querySelector('#clippings');if(!target)return;target.innerHTML=draft.images.map(i=>`<figure><a href="${esc(i.data)}" download="${esc(i.name)}" title="Download clipping"><img src="${esc(i.data)}" alt="${esc(i.name)}"></a><figcaption>${esc(i.name)}</figcaption><button type="button" class="icon-button" data-remove-image="${esc(i.id)}" aria-label="Remove ${esc(i.name)}">${icon('close')}</button></figure>`).join('');editor.querySelector('#clip-count').textContent=draft.images.length||'';}
async function saveDraft(e, options = {}) {
 e.preventDefault();
 if (formBusy) return;
 const f = new FormData(e.target), url = M.safeUrl(f.get('url'));
 if (!url) {
   toast('Please enter a valid http or https link.', true);
   editor.querySelector('#item-url').focus();
   return;
 }
 if (draft.url !== url && library.items.some(item => item.id !== draft.id && item.url === url)) {
   toast('This link is already in your collection. Search for it to edit the existing save.', true);
   return;
 }
 const next = structuredClone(library);
 const ix = next.items.findIndex(item => item.id === draft.id);
 const original = next.items[ix];
 const text = String(f.get('notes'));
 if (text.length > M.NOTE_LIMIT) return toast('This note is too long to save.', true);
 const nextItem = {
   ...draft, archived:options.archived ?? draft.archived, url,
   title:String(f.get('title')).trim() || M.defaultTitle(url),
   type:f.get('type'), collectionId:f.get('collectionId'), tags:M.tags(f.get('tags')),
   favorite:f.has('favorite'), demo:false
 };
 // A textarea normalizes line endings. Preserve both original fields byte for
 // byte on an unrelated edit, including notes synced from older clients.
 if (!original || text !== M.noteText(original).replace(/\r\n?/g, '\n')) {
   nextItem.why = '';
   nextItem.notes = text;
 }
 const changed = !original || ['url','title','type','collectionId','description','why','notes','cover']
   .some(key => nextItem[key] !== original[key]) ||
   JSON.stringify(nextItem.tags) !== JSON.stringify(original.tags) ||
   nextItem.images.length !== original.images.length ||
   nextItem.images.some((image,i) => image.id !== original.images[i].id || image.data !== original.images[i].data);
 if (changed) nextItem.updatedAt = Date.now();
 if (ix < 0) {
   nextItem.createdAt = nextItem.updatedAt;
   next.items.unshift(nextItem);
 } else next.items[ix] = nextItem;
 formBusy = true;
 editor.querySelector('#submit-save').disabled = true;
 editor.querySelector('#save-status').textContent = 'Saving…';
 if (await commit(next,ix<0?'A good find, safely kept.':'Your changes are saved.')) {
   editorDirty = false;
   editor.close();
 }
 formBusy = false;
 editor.querySelector('#submit-save').disabled = false;
 editor.querySelector('#save-status').textContent = '';
}
function requestDelete(id, fromEditor = false) {
 const item = library.items.find(row => row.id === id);
 if (!item || formBusy || libraryBusy || small.open) return;
 confirmDialog('Delete this save?', `“${item.title}” and its notes and image clippings will be permanently deleted.`, 'Delete save', async () => {
   const next = structuredClone(library);
   next.items = next.items.filter(row => row.id !== id);
   if (await commit(next, 'Saved item deleted.') && fromEditor) {
     editorDirty = false;
     editor.close();
   }
 });
 small.querySelector('#confirm-action').classList.add('confirm-delete');
}
function closeEditor(){if(formBusy)return;if(editorDirty){confirmDialog('Keep your changes?','You have unsaved changes to this find.','Discard changes',()=>{editorDirty=false;editor.close();},'Keep editing');}else editor.close();}
function confirmDialog(title,text,label,action,cancel='Cancel'){small.innerHTML=`<div class="small-dialog-content"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="dialog-actions"><button class="secondary-button" data-small="close">${esc(cancel)}</button><button class="primary-button" id="confirm-action">${esc(label)}</button></div></div>`;small.showModal();small.querySelector('#confirm-action').addEventListener('click',()=>{small.close();action();});}
function editCollection(id){const c=library.collections.find(c=>c.id===id);small.innerHTML=`<form class="small-dialog-content" id="collection-form"><div class="small-title"><h2>${c?'Edit collection':'A new little world.'}</h2><button type="button" class="icon-button" data-small="close" aria-label="Close">${icon('close')}</button></div><p>Bring related finds together.</p><label>Collection name<input name="name" required maxlength="80" placeholder="e.g. My next film" value="${esc(c?.name||'')}"></label><label>Color<input class="color-input" type="color" name="color" value="${c?.color||'#d17a54'}"></label><div class="dialog-actions">${c?`<button type="button" class="text-button danger" id="delete-collection">Delete collection</button>`:'<span></span>'}<button class="primary-button" type="submit">${c?'Save changes':'Create collection'}</button></div></form>`;small.showModal();small.querySelector('input').focus();small.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target),name=String(f.get('name')).trim();if(!name)return;if(library.collections.some(x=>x.id!==id&&x.name.toLowerCase()===name.toLowerCase())){toast('A collection with that name already exists.',true);return;}const next=structuredClone(library);if(c){Object.assign(next.collections.find(x=>x.id===id),{name,color:f.get('color')});}else next.collections.push({id:M.uid(),name,color:f.get('color')});if(await commit(next,c?'Collection updated.':'Collection created.'))small.close();});small.querySelector('#delete-collection')?.addEventListener('click',()=>{small.close();confirmDialog('Delete this collection?','Your saved items will be kept in All saves as unsorted items.','Delete collection',async()=>{const next=structuredClone(library);next.collections=next.collections.filter(x=>x.id!==id);next.items.forEach(x=>{if(x.collectionId===id)x.collectionId='';});current.view='all';current.collection='';await commit(next,'Collection removed. Your saves are still here.');});});}
small.addEventListener('change', event => {
  if (event.target.matches('.appearance-picker input[name="appearance"]')) {
    const saved = MimatiTheme.setAppearance(event.target.value);
    small.querySelector('.appearance-picker [role="status"]').textContent = saved
      ? 'Applies to this device only.'
      : 'Storage unavailable. This appearance will last until you close the app.';
    return;
  }
  if (!event.target.matches('.theme-picker input[name="theme"]')) return;
  const saved = MimatiTheme.select(event.target.value);
  small.querySelector('.theme-picker [role="status"]').textContent = saved
    ? 'Applies to this device and HTML pages you share.'
    : 'Storage unavailable. This theme will last until you close the app.';
});
function settings() {
  small.innerHTML = `<div class="small-dialog-content settings-content">
    <div class="small-title"><h2>Yours to keep.</h2>
      <button class="about-button" data-action="about" aria-haspopup="dialog" aria-controls="about-dialog">About Mimati</button>
      <button class="icon-button" data-small="close" aria-label="Close settings">${icon('close')}</button>
    </div>
    <p>Your collection lives ${desktop?'in a local file on this computer':'in this browser on this device'}. Export a complete backup to keep it safe or move it to another computer.</p>
    ${MimatiTheme.picker()}
    <div class="settings-stat">${icon('folder')}<span><b>${library.items.length} saves · ${library.collections.length} collections</b><small>Notes, tags, covers & image clippings included</small></span></div>
    <button class="settings-action" data-action="manage-types">${icon('edit')}<span>Manage types<small>Rename or add types · ${M.typeList(library).length} of ${M.TYPE_LIMIT} in use</small></span>${icon('chevron')}</button>
    <button class="settings-action" data-action="export">${icon('download')}<span>Export my collection<small>A complete, portable Mimati JSON backup</small></span>${icon('chevron')}</button>
    <button class="settings-action" data-action="import">${icon('upload')}<span>Import a collection<small>Mimati pages, JSON backups or browser bookmarks</small></span>${icon('chevron')}</button>
    ${window.CurioSync?`<button class="settings-action" data-sync="show">${icon('sync')}<span>Sync devices<small data-sync-status></small></span>${icon('chevron')}</button>`:''}
    ${window.CurioUpdates?`<button class="settings-action" data-update="show">${icon('download')}<span>${desktop?.platform === "win32" ? "Update notifications" : "Automatic updates"}<small data-update-status></small></span>${icon('chevron')}</button>`:''}
    <p class="settings-footnote">Import keeps existing links unchanged. ${desktop?'Open a collection and choose Share collection to send a copy to a friend.':'Clearing your browser storage removes this library. Device sync is available in the desktop app.'}</p>
    <div class="settings-footer"><img data-theme-icon src="${MimatiTheme.icon}" alt=""><span>Mimati <small>Version ${esc(appVersion)} · Made with curiosity by Artlabs</small></span></div>
  </div>`;
  small.showModal();
  window.CurioUpdates?.summary();
  window.CurioSync?.summary();
}
function download(data,name,type='application/json'){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);}
async function exportLibrary(){try{if(desktop){const res=await desktop.exportLibrary(library);if(res?.canceled)return;}else download(JSON.stringify(library,null,2),'Mimati-collection-'+new Date().toISOString().slice(0,10)+'.json');toast('Your complete collection has been exported.');}catch{toast('The export could not be completed. Please try again.',true);}}
async function importLibrary(data){try{const merged=M.mergeLibraries(library,data);if(await commit(merged.library,`${merged.added} saves imported${merged.skipped?`; ${merged.skipped} existing links kept unchanged`:''}.${merged.remapped?` ${merged.remapped} assigned the default type.`:''}`)){small.close();}}catch(e){toast(e.message||'This file could not be imported.',true);}}
function parseBookmarks(source) {
 const doc = typeof source === 'string' ? MimatiPage.fragment(source) : source;
 const items = [...doc.querySelectorAll('a[href]:not([data-curio-project])')]
   .filter(a => M.safeUrl(a.getAttribute('href')))
   .map(a => ({
     id:M.uid(), url:M.safeUrl(a.getAttribute('href')), title:a.textContent.trim(),
     createdAt:Date.now(), updatedAt:Date.now(), type:M.inferType(a.getAttribute('href')), tags:[], images:[]
   }));
 if (!items.length) throw Error('No web bookmarks were found in this HTML file.');
 return {version:1, collections:[], items, settings:{}};
}

function collectionCredit({author, message}) {
 return (author ? `<span class="received-author">Curated by <bdi>${esc(author)}</bdi></span>` : '') +
   (message ? `<em class="received-message" dir="auto">${esc(message)}</em>` : '');
}

function showReceivedPage(shared, fingerprint) {
 const {title, items} = shared;
 const existing = library.collections.find(c => c.shared?.fingerprint === fingerprint);
 const name = existing?.name || M.uniqueCollectionName(title, library.collections);
 const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
 const counts = [plural(items.length, 'save'), plural(items.filter(i => i.notes.trim()).length, 'note'),
   plural(items.reduce((total, card) => total + card.images.length, 0), 'image')];
 const local = new Set(library.items.map(i => i.url));
 const overlap = items.some(i => local.has(i.url));
 const preview = items.slice(0, 3).map(card => {
   const src = card.cover || 'assets/' + CurioShareArt.key(card) + '.svg';
   return `<li><img src="${esc(src)}" alt=""><span><bdi>${esc(card.title)}</bdi>
     <small>${esc(M.domain(card.url))}</small></span></li>`;
 }).join('');
 const hint = existing ? 'Already in your library. Your edits are safe.' :
   overlap ? 'You already have some of these links. We’ll keep your notes and add separate copies here.' : '';
 small.innerHTML = `<div class="small-dialog-content received" id="receive-preview">
   <div class="received-label"><img src="${MimatiTheme.icon}" alt="" width="34" height="34">Shared collection</div>
   <h2 dir="auto">${esc(title)}</h2>
   ${collectionCredit(shared)}
   <div class="received-counts">${counts.join(' · ')}</div>
   <ol>${preview}</ol>
   ${items.length > 3 ? `<small class="received-more">+ ${items.length - 3} more</small>` : ''}
   ${name !== title ? `<p>${existing ? 'Saved' : 'Will be saved'} as <bdi>“${esc(name)}”</bdi></p>` : ''}
   ${hint ? `<p>${hint}</p>` : ''}
   <div class="dialog-actions">
     <button class="secondary-button" data-small="close">Cancel</button>
     <button class="primary-button" id="receive-add">${existing ? 'Open collection' : 'Add to my library'}</button>
   </div>
 </div>`;
 const button = small.querySelector('#receive-add');
 small.scrollTop = 0;
 button.focus({preventScroll:true});
 button.onclick = async () => {
   if (libraryBusy || button.disabled) return;
   button.disabled = true;
   try {
     const result = M.addSharedCollection(library, shared, fingerprint);
     small.close();
     if (!result.duplicate && !await commit(result.library, 'Collection added to your library.')) return;
     current = {...current, view:'collection', collection:result.collection.id, sort:'manual', query:'', tag:'', type:'all'};
     app.classList.remove('nav-open');
     render();
     app.querySelector('.collection-row.active')?.scrollIntoView({block:'nearest'});
     window.scrollTo(0, 0);
   } catch (error) {
     small.close();
     toast(error.message, true);
   }
 };
}

// Keep the modal open through file reading so sync cannot change the library
// under the preview. Escape or Cancel discards the result, even for a slow read.
async function receiveFile(file, dropped = false) {
 const html = CurioDrop.isPage(file);
 if (file.size > 250 * 1024 * 1024) return toast('Please choose a file smaller than 250 MB.', true);
 small.innerHTML = '<div class="small-dialog-content" id="receive-wait"><h2>Reading your file…</h2>' +
   '<div class="dialog-actions"><button class="secondary-button" data-small="close">Cancel</button></div></div>';
 const wait = small.firstElementChild;
 const pending = () => small.open && small.firstElementChild === wait;
 small.addEventListener('close', () => {
   if (!small.open && small.querySelector('#receive-wait, #receive-preview')) {
     small.replaceChildren();
     captureHash();
   }
 }, {once:true});
 if (!small.open) small.showModal();
 try {
   const text = await file.text();
   if (!pending()) return;
   if (html) {
     const doc = MimatiPage.fragment(text);
     const page = MimatiPage.parse(doc);
     if (page) {
       const fingerprint = await MimatiPage.fingerprint(page);
       if (pending()) showReceivedPage(page, fingerprint);
       return;
     }
     if (dropped) throw Error('Drop a Mimati collection page here. For browser bookmarks, choose Import a collection.');
     const bookmarks = parseBookmarks(doc);
     small.close();
     return importLibrary(bookmarks);
   }
   const backup = JSON.parse(text);
   small.close();
   return importLibrary(backup);
 } catch (error) {
   if (!pending()) return;
   small.close();
   toast(html && error.name === 'Error' ? error.message : 'Could not read this file. Choose a Mimati page, JSON backup or bookmarks HTML.', true);
 }
}
async function captureHash() {
 if (libraryBusy || about.open || small.querySelector('#receive-wait, #receive-preview') || document.querySelector('#share-dialog[open]') ||
     !library || !location.hash.startsWith('#capture=')) return;
 if (editor.open && editorDirty) {
   confirmDialog('Open the captured link?', 'Opening this link will discard your unsaved edits.',
     'Open captured link', () => { editorDirty=false; captureHash(); }, 'Keep editing');
   return;
 }
 try {
   const input = JSON.parse(decodeURIComponent(location.hash.slice(9)));
   const url = M.safeUrl(input.url);
   if (!url) throw Error('Invalid URL');
   const notes = M.noteText({why:String(input.why || '').slice(0,10000), notes:String(input.notes || '')});
   history.replaceState(null,'',location.pathname+location.search);
   openEditor(null,{url, title:String(input.title || M.defaultTitle(url)).slice(0,500),
     notes:notes.slice(0,M.NOTE_LIMIT), type:M.inferType(url)});
 } catch { toast('This captured link could not be opened.',true); }
}
// The browser only exposes drag contents during drop. Read them before
// yielding, and never let a dropped URL navigate the Electron window.
const linkHint = document.querySelector('#link-drop-hint');
let hintTimer;
function clearDropHint() {
  clearTimeout(hintTimer);
  linkHint.hidden = true;
  delete editor.dataset.linkTarget;
  editor.querySelector('#drop-zone')?.classList.remove('dragging');
}

function canDropLink() {
  return library && !formBusy && !libraryBusy && !small.open && !about.open && !document.querySelector('#share-dialog[open]');
}

document.addEventListener('dragover', event => {
  if (MimatiOrder.dragging()) return;
  const dt = event.dataTransfer;
  if (!dt) return;
  // A file drag with an image still belongs to the existing clipping control.
  if (event.target.closest?.('#drop-zone') && dt.types.includes('Files')) {
    clearDropHint();
    return;
  }
  if (!CurioDrop.canAccept(dt)) {
    if (dt.types.includes('Files')) event.preventDefault();
    return;
  }
  event.preventDefault();
  if (!canDropLink()) {
    dt.dropEffect = 'none';
    return;
  }
  dt.dropEffect = 'copy';
  if (editor.open) {
    editor.dataset.linkTarget = editor.querySelector('#item-url').value.trim() ? 'notes' : 'url';
  } else {
    linkHint.firstElementChild.textContent = dt.types.includes('Files')
      ? 'Drop a Mimati page or link shortcut' : 'Drop a link to create a note';
    linkHint.hidden = false;
  }
  clearTimeout(hintTimer);
  hintTimer = setTimeout(clearDropHint, 600);
}, true);
document.addEventListener('dragleave', event => {
  if (!event.relatedTarget) clearDropHint();
});
window.addEventListener('blur', clearDropHint);
window.addEventListener('dragend', clearDropHint);

document.addEventListener('drop', async event => {
  if (MimatiOrder.dragging()) return;
  clearDropHint();
  const dt = event.dataTransfer;
  if (!dt) return;
  const files = dt.files;
  if (event.target.closest?.('#drop-zone') && files.length && !CurioDrop.canAccept(dt)) return;
  // Leave ordinary text editing to the browser. Handle URL drops ourselves.
  if (event.target.matches?.('textarea, input[type="text"], input[type="search"]') &&
      !files.length && !dt.types.includes('text/uri-list') && !dt.types.includes('text/x-moz-url') &&
      !dt.types.includes('text/html') && !CurioDrop.parseText(dt.getData('text/plain'))) return;
  event.preventDefault();
  event.stopPropagation();
  if (!canDropLink()) return;

  if (files.length === 1 && CurioDrop.isPage(files[0])) {
    if (editor.open) {
      editor.querySelector('#save-status').textContent = 'Close this draft before adding a shared collection.';
      return;
    }
    return receiveFile(files[0], true);
  }
  const original = editor.open ? draft : null;
  const link = await CurioDrop.read(dt);
  if (!canDropLink() || original !== (editor.open ? draft : null)) return;
  if (!link) {
    const message = 'Drop one Mimati page, web link or Windows .url shortcut.';
    if (editor.open) editor.querySelector('#save-status').textContent = message;
    else toast(message, true);
    return;
  }

  if (!editor.open) {
    const saved = library.items.find(item => item.url === link.url);
    if (saved) {
      openEditor(saved);
      editor.querySelector('#metadata-status').textContent = 'Already saved. You can edit your existing note here.';
      return;
    }
    openEditor(null, {url: link.url, title: link.title, type: M.inferType(link.url)});
  } else {
    const field = editor.querySelector('#item-url');
    if (field.value.trim()) {
      // Keep the original destination and all edits intact.
      const notes = editor.querySelector('[name="notes"]');
      const suffix = (notes.value && !notes.value.endsWith('\n') ? '\n' : '') + link.url;
      if (notes.value.length + suffix.length > notes.maxLength) {
        editor.querySelector('#save-status').textContent = 'There isn’t room for this link in Notes.';
        return;
      }
      notes.value += suffix;
      notes.focus();
      notes.setSelectionRange(notes.value.length, notes.value.length);
      editorDirty = true;
      editor.querySelector('#save-status').textContent = 'Link added to Notes.';
      return;
    }
    field.value = link.url;
    const title = editor.querySelector('#item-title');
    if (!title.value.trim()) title.value = link.title;
    title.focus();
  }
  editor.querySelector('#save-status').textContent = '';
  updateFromUrl();
}, true);
app.addEventListener('change', e => {
 if (e.target.id==='more-tags' && e.target.value) {
   current.tag=e.target.value;
   render();
 }
});
document.addEventListener('click',async e=>{
 const b=e.target.closest('button, [data-item], a');if(!b||b.matches('a.card-link'))return;
 if(b.matches('a.brand')){e.preventDefault();current={...current,sort:MimatiOrder.sort(),view:'all',collection:'',query:'',tag:'',type:'all'};render();return;}
 if(b.dataset.small==='close'){small.close();return;}
 if(b.dataset.action==='about'){showAbout();return;}
 if(b.dataset.editor){if(b.dataset.editor==='close')closeEditor();if(b.dataset.editor==='archive'){await saveDraft({preventDefault(){},target:editor.querySelector('form')},{archived:!draft.archived});}if(b.dataset.editor==='delete')requestDelete(draft.id,true);return;}
 if (b.dataset.deleteItem) { requestDelete(b.dataset.deleteItem); return; }
 if(b.dataset.removeImage){draft.images=draft.images.filter(i=>i.id!==b.dataset.removeImage);editorDirty=true;renderClippings();return;}
 if (b.dataset.shareItem) {
   const item = library.items.find(i => i.id === b.dataset.shareItem);
   if (item) shareCards([item], 'A find for you');
   return;
 }
 if (b.dataset.action === 'share-collection') {
   const collection = library.collections.find(c => c.id === current.collection);
   if (current.view === 'collection' && collection) shareCards(currentItems(), collection.name);
   return;
 }
 if (b.hasAttribute('data-topic')) { current.tag=b.dataset.topic; render(); return; }
 if(b.dataset.favorite){const next=structuredClone(library);const i=next.items.find(x=>x.id===b.dataset.favorite);i.favorite=!i.favorite;await commit(next);return;}
 if(b.dataset.tag){current.tag=b.dataset.tag;render();return;}
 if(b.dataset.editItem){openEditor(library.items.find(i=>i.id===b.dataset.editItem));return;}
 if(b.dataset.item){b.querySelector('a.card-link').click();return;}
 if(b.dataset.view){current.sort=MimatiOrder.sort();current.view=b.dataset.view;current.collection='';current.tag='';current.type='all';render();return;}
 if(b.dataset.collection){
   const received = library.collections.find(c=>c.id===b.dataset.collection)?.shared;
   current.sort = received ? 'manual' : MimatiOrder.sort();
   if (received) current.query = '';
   current.view='collection';current.collection=b.dataset.collection;current.tag='';current.type='all';render();return;
 }
 if(b.dataset.editCollection){editCollection(b.dataset.editCollection);return;}
 if(b.dataset.type){current.type=b.dataset.type;render();return;}
 if(b.dataset.layout){CurioViews.change(b.dataset.layout);return;}
 if(b.hasAttribute('data-expand-tags')){CurioViews.expand(b);return;}
 if(b.dataset.action==='manage-types'){CurioTypes.manage();return;}
 switch(b.dataset.action){case 'add':openEditor();break;case 'toggle-menu':app.classList.toggle('nav-open');break;case 'new-collection':editCollection();break;case 'settings':settings();break;case 'export':await exportLibrary();break;case 'import':document.querySelector('#import-file').click();break;case 'rediscover':{const pool=activeItems();if(pool.length)openEditor(pool[Math.floor(Math.random()*pool.length)]);else toast('Save a few things first. There will be more to rediscover.');break;}case 'dismiss-demo':{const next=structuredClone(library);next.settings.demoDismissed=true;await commit(next);break;}case 'start-fresh':confirmDialog('Make this space yours.','Remove the example saves and keep these collections ready for your own finds. Anything you have already added or edited will stay.','Remove examples',async()=>{const next=structuredClone(library);next.items=next.items.filter(i=>!i.demo);next.settings.demoDismissed=true;await commit(next,'Ready for your own good finds.');});break;case 'clear-tag':current.tag='';render();break;case 'clear-filters':current.query='';current.type='all';current.tag='';render();break;}
});
document.addEventListener('keydown',e=>{if(libraryBusy||about.open||document.querySelector('#share-dialog[open]'))return;const typing=/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)||document.activeElement?.isContentEditable;if(e.key==='/'&&!typing&&!editor.open&&!small.open){e.preventDefault();document.querySelector('#search')?.focus();}if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&editor.open&&!small.open){e.preventDefault();editor.querySelector('form').requestSubmit();}if(!typing&&!editor.open&&!small.open&&e.key.toLowerCase()==='n'){e.preventDefault();openEditor();}});
editor.addEventListener('cancel',e=>{e.preventDefault();closeEditor();});editor.addEventListener('paste',e=>{const files=[...(e.clipboardData?.items||[])].filter(i=>i.kind==='file'&&i.type.startsWith('image/')).map(i=>i.getAsFile()).filter(Boolean);if(files.length){e.preventDefault();addImages(files);}});
document.querySelector('#import-file').addEventListener('change', event => {
 const file = event.target.files[0];
 event.target.value = '';
 if (file) void receiveFile(file);
});
window.addEventListener('hashchange',captureHash);window.addEventListener('beforeunload',e=>{if(libraryBusy || formBusy || (editor.open && editorDirty)){e.preventDefault();e.returnValue='';}});
(async()=>{try{const stored=await readLibrary();library=stored?M.normalizeLibrary(stored):M.createDemo();if(!stored)await writeLibrary(library);render();window.CurioSync?.start();captureHash();}catch(e){app.innerHTML=`<div class="load-error"><img data-theme-icon src="${MimatiTheme.icon}" alt="Mimati"><h1>Your collection could not be opened.</h1><p>We haven’t replaced or changed your saved data. Check available storage, then reload.</p><button class="primary-button" id="reload">Try again</button></div>`;document.querySelector('#reload').onclick=()=>location.reload();console.error(e);}})();
