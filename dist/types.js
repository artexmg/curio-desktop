// Labels can change without breaking saved type IDs or automatic URL detection.
'use strict';
const CurioTypes = (() => {
  function filters() {
    const button = (id,label) => `<button class="filter ${current.type===id?'selected':''}" data-type="${esc(id)}" aria-pressed="${current.type===id}">${esc(label)}</button>`;
    return `<div class="type-filters" role="group" aria-label="Filter by type">
      ${button('all','Everything')}
      ${M.typeList(library).map(({id,label})=>{
        const standard = M.DEFAULT_TYPES.some(t=>t.id===id && t.label===label);
        return button(id, standard ? (id==='repository'?'Repositories':label+'s') : label);
      }).join('')}
      <button class="manage-types" data-action="manage-types" title="Manage types" aria-label="Manage types">${icon('edit')} Types</button>
    </div>`;
  }
  function options(selected) {
    return M.typeList(library).map(t=>`<option value="${esc(t.id)}" ${t.id===selected?'selected':''}>${esc(t.label)}</option>`).join('');
  }
  function manage(){
    const types=structuredClone(M.typeList(library));
    const counts=new Map();
    for(const item of library.items)counts.set(item.type,(counts.get(item.type)||0)+1);
    small.innerHTML=`<form class="small-dialog-content" id="type-form">
      <div class="small-title"><h2>Manage types</h2><button class="icon-button" type="button" data-small="close" aria-label="Cancel changes">${icon('close')}</button></div>
      <p>Rename a type across your library or add one of your own. The default catches links without a matching type.</p>
      <div id="type-rows"></div>
      <div class="type-add"><button type="button" class="text-button" id="add-type">${icon('plus')} Add type</button><span id="type-count"></span></div>
      <div id="type-warning" role="status"></div><div id="type-error" role="alert"></div>
      <div class="dialog-actions"><button type="button" class="secondary-button" data-small="close">Cancel</button><button class="primary-button" type="submit">Save types</button></div>
    </form>`;
    const form=small.querySelector('#type-form'), rows=form.querySelector('#type-rows');
    const add=form.querySelector('#add-type'), submit=form.querySelector('button[type=submit]');
    const error=form.querySelector('#type-error');
    const missing=()=>M.typeList(library).filter(t=>!types.some(x=>x.id===t.id));
    function update(){
      error.textContent='';
      const moved=missing().reduce((n,t)=>n+(counts.get(t.id)||0),0);
      const fallback=types.find(t=>t.id==='other').label.trim() || 'the default type';
      form.querySelector('#type-warning').textContent=moved?
        `Saving will move ${moved} ${moved===1?'card':'cards'} to “${fallback}”. Your notes and tags will stay intact.`:'';
    }
    function draw(){
      rows.innerHTML=types.map(({id,label},i)=>`<div class="type-row">
        ${icon(id)}<input class="type-name" aria-label="Type ${i+1} name" required maxlength="28" placeholder="e.g. Podcast" value="${esc(label)}">
        <span>${id==='other'?'Default':(counts.get(id)||0)+' saved'}</span>
        ${id==='other'?'<span></span>':`<button type="button" data-remove-type="${i}" title="Remove type" aria-label="Remove ${esc(label||'new type')}" class="icon-button">${icon('close')}</button>`}
      </div>`).join('');
      const full=types.length>=M.TYPE_LIMIT;
      add.disabled=full;
      form.querySelector('#type-count').textContent=full?'8 of 8 · Remove one to add another':types.length+' of '+M.TYPE_LIMIT;
      update();
    }
    add.onclick=()=>{
      if(types.length>=M.TYPE_LIMIT)return;
      types.push({id:'custom-'+M.uid(),label:''});
      draw();
      rows.lastElementChild.querySelector('input').focus();
    };
    rows.oninput=event=>{
      if(!event.target.matches('input'))return;
      const index=Array.from(rows.children).indexOf(event.target.closest('.type-row'));
      types[index].label=event.target.value;
      update();
    };
    rows.onclick=event=>{
      const button=event.target.closest('[data-remove-type]');
      if(!button)return;
      types.splice(Number(button.dataset.removeType),1);
      draw();
      add.focus({preventScroll:true});
    };
    form.onsubmit=async event=>{
      event.preventDefault();
      if(libraryBusy || submit.disabled)return;
      try{
        // Restore automatic detection if a previously removed built-in is re-added.
        const proposed=types.map(t=>{
          const original=M.DEFAULT_TYPES.find(x=>x.label.toLowerCase()===t.label.trim().toLowerCase());
          return original && t.id.startsWith('custom-') && !types.some(x=>x.id===original.id) ? {...t,id:original.id} : t;
        });
        const next=M.withTypes(library,proposed);
        submit.disabled=true;
        form.inert=true;
        const saved=await commit(next,'Types updated.');
        if(!saved){error.textContent='Could not save types. Your library is unchanged.';return;}
        if(editor.open){
          const field=editor.querySelector('#item-type');
          field.innerHTML=options(M.typeOrDefault(field.value,M.typeList(library)));
        }
        small.close();
      }catch(e){error.textContent=e.message;}
      finally{form.inert=false;submit.disabled=false;}
    };
    draw();
    if(!small.open)small.showModal();
    small.scrollTop=0;
    rows.querySelector('input').focus();
  }
  return {filters,options,manage};
})();
