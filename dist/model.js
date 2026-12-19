(function(root){
'use strict';
const TYPES=['article','video','recipe','repository','report','image','other'];
const DEFAULT_TYPES=TYPES.map((id,i)=>({id,label:['Article','Video','Recipe','Repository','Report','Image','Link'][i]}));
const TYPE_LIMIT=8;
// Curio stored a 10k reason and a 100k note separately. Reading either
// format must leave backups and sync records intact until the note is edited.
const NOTE_LIMIT=10000+2+100000;
function noteText(item){return [item.why,item.notes].filter(Boolean).join('\n\n');}
function shareFilename(title){
 const base=(typeof title==='string'?title:'').slice(0,80).normalize('NFC')
   .replace(/[<>:"/\\|?*\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/gu,' ')
   .replace(/\s+/g,' ').trim().replace(/\.html?$/i,'').replace(/^[. ]+|[. ]+$/g,'');
 return (!base||/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(\.|$)/i.test(base)?'Mimati-share':base)+'.html';
}
function timestamp(value, fallback) {
 const n = typeof value === 'string' ? Date.parse(value) : value;
 return Number.isFinite(n) && Math.abs(n) <= 8640000000000000 ? n : fallback;
}
function lastChanged(item){return timestamp(item.updatedAt,item.createdAt);}
function isTypeId(id){
 return typeof id==='string' && (TYPES.includes(id) || /^custom-[a-z0-9-]{1,60}$/.test(id));
}
function normalizeTypes(types){
 if(!Array.isArray(types)||!types.length||types.length>TYPE_LIMIT)throw Error('Choose between one and eight types.');
 const ids=new Set(), names=new Set(['everything']);
 const result=types.map(type=>{
   const id=type?.id, label=typeof type?.label==='string'?type.label.trim().replace(/\s+/g,' '):'';
   if(!isTypeId(id)||ids.has(id))throw Error('Invalid or duplicate type ID.');
   if(!label||label.length>28||/[\x00-\x1f\x7f]/.test(label))throw Error('Use 1–28 characters for each type name.');
   const key=label.normalize('NFC').toLowerCase();
   if(names.has(key))throw Error('Each type needs a different name. “Everything” is reserved.');
   ids.add(id);names.add(key);
   return {id,label};
 });
 if(!ids.has('other'))throw Error('Keep a default type for uncategorized links.');
 return result;
}
function typeList(library){return library?.settings?.types??DEFAULT_TYPES;}
function typeOrDefault(id,types){return types.some(t=>t.id===id)?id:'other';}
function withTypes(library,proposed){
 const types=normalizeTypes(proposed);
 const next=structuredClone(library);
 next.settings.types=types;
 for(const item of next.items)item.type=typeOrDefault(item.type,types);
 return next;
}
const uid=()=>globalThis.crypto?.randomUUID?.()||'c-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
function safeUrl(raw){
  let s=String(raw||'').trim(); if(!s) return '';
  if(!/^[a-z][a-z0-9+.-]*:/i.test(s)) s='https://'+s;
  try{const u=new URL(s); if(!['http:','https:'].includes(u.protocol)||u.username||u.password||!u.hostname.includes('.')&&u.hostname!=='localhost')return '';return u.href;}catch{return '';}
}
function domain(url){try{return new URL(url).hostname.replace(/^www\./,'');}catch{return '';}}
function inferType(url){const d=domain(url);if(/(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/.test(d))return 'video';if(/(^|\.)(github\.com|gitlab\.com)$/.test(d))return 'repository';if(/\.pdf(?:[?#]|$)/i.test(url))return 'report';if(/\.((png)|(jpe?g)|(webp)|(gif))(?:[?#]|$)/i.test(url))return 'image';if(/recipe|cooking|food|allrecipes|seriouseats/i.test(url))return 'recipe';return 'article';}
function youtubeId(url){try{const u=new URL(url);if(u.hostname==='youtu.be')return /^[\w-]{11}$/.test(u.pathname.slice(1))?u.pathname.slice(1):'';if(!/(^|\.)youtube\.com$/.test(u.hostname))return '';const id=u.searchParams.get('v')||u.pathname.split('/').filter(Boolean)[1];return /^[\w-]{11}$/.test(id||'')?id:'';}catch{return '';}}
function defaultTitle(url){try{const u=new URL(url);const last=u.pathname.split('/').filter(Boolean).pop();return last?decodeURIComponent(last).replace(/[-_]/g,' ').replace(/\.[a-z]{2,5}$/i,''):domain(url);}catch{return 'Untitled save';}}
function tags(raw){return [...new Set((Array.isArray(raw)?raw:String(raw||'').split(',')).map(x=>String(x).trim().replace(/^#/, '').slice(0,50)).filter(Boolean))].slice(0,30);}
function validImage(v){return typeof v==='string' && /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v);}
function validCover(v){return validImage(v)||typeof v==='string'&&(/^assets\/[a-z-]+\.svg$/.test(v)||/^https:\/\//.test(v)&&!!safeUrl(v));}
function normalizeShared(shared){
 if(!shared || typeof shared!=='object' || Array.isArray(shared) || Object.keys(shared).length!==3 ||
    typeof shared.fingerprint!=='string' || !/^[a-f0-9]{64}$/.test(shared.fingerprint) ||
    typeof shared.author!=='string' || shared.author.length>80 ||
    typeof shared.message!=='string' || shared.message.length>280) {
   throw Error('The shared collection details are invalid.');
 }
 return {fingerprint:shared.fingerprint,author:shared.author,message:shared.message};
}
function uniqueCollectionName(title,collections){
 const key=name=>name.normalize('NFC').toLowerCase();
 const taken=new Set(collections.map(c=>key(c.name)));
 const base=title.trim().slice(0,80).trimEnd();
 let name=base;
 for(let n=2;taken.has(key(name));n++){
   const suffix=' ('+n+')';
   name=base.slice(0,80-suffix.length).replace(/[\ud800-\udbff]$/,'').trimEnd()+suffix;
 }
 return name;
}
function normalizeLibrary(input,{isolated=false}={}){
 if(!input||input.version!==1||!Array.isArray(input.items)||!Array.isArray(input.collections))throw Error('Choose a Mimati or Curio backup (version 1).');
 if(input.items.length>20000||input.collections.length>500)throw Error('This backup exceeds the supported library size.');
 const settings={demoDismissed:!!input.settings?.demoDismissed};
 if(input.settings?.types!==undefined)settings.types=normalizeTypes(input.settings.types);
 const types=settings.types??DEFAULT_TYPES;
 function itemType(item){
   const id=isTypeId(item.type)?item.type:inferType(item.url);
   return isolated?id:typeOrDefault(id,types);
 }
 const collectionIds=new Set(), fingerprints=new Set();
 const collections=input.collections.map(c=>{
   if(!c||typeof c.id!=='string'||!c.id||c.id.length>150||collectionIds.has(c.id)||typeof c.name!=='string'||!c.name.trim())throw Error('The backup contains an invalid collection.');
   collectionIds.add(c.id);
   const collection={id:c.id,name:c.name.trim().slice(0,80),color:/^#[a-f\d]{6}$/i.test(c.color)?c.color:'#d17751'};
   if(c.shared!==undefined){
     collection.shared=normalizeShared(c.shared);
     if(fingerprints.has(collection.shared.fingerprint))throw Error('The backup repeats a shared collection.');
     fingerprints.add(collection.shared.fingerprint);
   }
   return collection;
 });
 const itemIds=new Set();
 const items=input.items.map(i=>{if(!i||typeof i.id!=='string'||!i.id||i.id.length>150||itemIds.has(i.id)||!safeUrl(i.url))throw Error('The backup contains an invalid saved link.');itemIds.add(i.id);const createdAt=timestamp(i.createdAt,Date.now());return{id:i.id.slice(0,150),url:safeUrl(i.url),title:String(i.title||defaultTitle(i.url)).slice(0,500),description:String(i.description||'').slice(0,10000),why:String(i.why||'').slice(0,10000),notes:String(i.notes||'').slice(0,NOTE_LIMIT),type:itemType(i),collectionId:collectionIds.has(i.collectionId)?i.collectionId:'',tags:tags(i.tags),cover:validCover(i.cover)?i.cover:'',images:(Array.isArray(i.images)?i.images:[]).filter(x=>x&&validImage(x.data)).slice(0,30).map(x=>({id:String(x.id||uid()),name:String(x.name||'Image clipping').slice(0,200),data:x.data})),favorite:!!i.favorite,archived:!!i.archived,demo:!!i.demo,createdAt,updatedAt:timestamp(i.updatedAt,createdAt)};});
 return {version:1,collections,items,settings};
}
function checkLibrarySize(items,collections){
 if(items>20000||collections>500)throw Error('Adding this collection would exceed the library limit of 20,000 saves or 500 collections.');
}
// Received cards are independent copies. Matching URLs in the recipient's
// library must keep their notes, flags and original collection membership.
function addSharedCollection(current,shared,fingerprint){
 const details=normalizeShared({fingerprint,author:shared.author,message:shared.message});
 const existing=current.collections.find(c=>c.shared?.fingerprint===fingerprint);
 if(existing)return {library:current,collection:existing,duplicate:true};
 if(!Array.isArray(shared.items)||!shared.items.length)throw Error('This collection contains no saves.');
 checkLibrarySize(current.items.length+shared.items.length,current.collections.length+1);
 const id=uid(), now=Date.now();
 const name=uniqueCollectionName(shared.title,current.collections);
 const received=normalizeLibrary({
   version:1,settings:current.settings,collections:[{id,name,color:'#bb6646',shared:details}],
   items:shared.items.map((card,index)=>({
     id:uid(),collectionId:id,url:card.url,title:card.title,notes:card.notes,tags:card.tags,
     cover:card.cover,images:card.images.map(image=>({id:uid(),data:image.data})),
     // The library and a new manual order both sort by creation time.
     createdAt:now-index,updatedAt:now-index
   }))
 });
 const collection=received.collections[0];
 const library={...current,collections:[...current.collections,collection],items:current.items.concat(received.items)};
 return {library,collection,duplicate:false};
}
function mergeLibraries(current,incoming){
 const other=normalizeLibrary(incoming),result=structuredClone(current),cm=new Map();
 for(const c of other.collections){
   let existing=result.collections.find(e=>c.shared
     ? e.shared?.fingerprint===c.shared.fingerprint
     : !e.shared && e.name.toLowerCase()===c.name.toLowerCase());
   if(!existing){
     existing={...c,id:uid(),name:uniqueCollectionName(c.name,result.collections)};
     result.collections.push(existing);
   }
   cm.set(c.id,existing.id);
 }
 // Ordinary backup imports still skip duplicate URLs. Each received page
 // has its own copies and may itself contain repeated links with distinct notes.
 const urls=new Set(), receivedUrls=new Map();
 for(const c of result.collections)if(c.shared)receivedUrls.set(c.id,new Set());
 for(const card of result.items)(receivedUrls.get(card.collectionId)??urls).add(card.url);
 let added=0,skipped=0,remapped=0;
 // A restore into a new library can adopt the full catalog, including unused
 // types. A merge into an established one must leave existing saves alone.
 if(other.settings.types && !result.settings.types && result.items.every(i=>i.demo)){
   result.settings.types=other.settings.types;
   for(const item of result.items)item.type=typeOrDefault(item.type,result.settings.types);
 }
 const catalog=typeList(result).slice();
 const imported=new Map(typeList(other).map(t=>[t.id,t]));
 for(const i of other.items){
   const collectionId=cm.get(i.collectionId)||'';
   const received=receivedUrls.get(collectionId);
   if((received??urls).has(i.url)){skipped++;continue;}
   const from=imported.get(i.type);
   let target=catalog.find(t=>t.id===i.type) || catalog.find(t=>t.label.normalize('NFC').toLowerCase()===from.label.normalize('NFC').toLowerCase());
   if(!target&&other.settings.types&&catalog.length<TYPE_LIMIT){
     catalog.push(from);
     result.settings.types=catalog;
     target=from;
   }
   if(!target)remapped++;
   result.items.push({...i,id:uid(),type:target?.id||'other',collectionId,demo:false});
   if(!received)urls.add(i.url);
   added++;
 }
 checkLibrarySize(result.items.length,result.collections.length);
 return {library:result,added,skipped,remapped};
}
function filterItems(items,{view='all',collection='',type='all',query='',sort='newest',tag=''}={}){
 let out=items.filter(i=>view==='archive'?i.archived:!i.archived);
 if(view==='favorites')out=out.filter(i=>i.favorite);
 if(view==='collection')out=out.filter(i=>i.collectionId===collection);
 if(type!=='all')out=out.filter(i=>i.type===type);
 if(tag)out=out.filter(i=>i.tags.includes(tag));
 const terms=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
 if(terms.length)out=out.filter(i=>{const hay=[i.title,i.url,i.description,i.why,i.notes,...i.tags].join(' ').toLowerCase();return terms.every(t=>hay.includes(t));});
 if(sort==='manual')return out;
 if(sort==='updated')return out.sort((a,b)=>lastChanged(b)-lastChanged(a));
 return out.sort(sort==='title'?(a,b)=>a.title.localeCompare(b.title):sort==='oldest'?(a,b)=>a.createdAt-b.createdAt:(a,b)=>b.createdAt-a.createdAt);
}
function createDemo(){
 const now=Date.now();
 const collections=[{id:'film',name:'Film & visual storytelling',color:'#d17a54'},{id:'ai',name:'AI & code',color:'#748b7c'},{id:'music',name:'Guitar & music',color:'#b49759'},{id:'food',name:'At the table',color:'#879362'},{id:'ideas',name:'Ideas & research',color:'#8b82a6'}];
 const rows=[
 ['cinema','The art of cinematic color','https://www.blackmagicdesign.com/products/davinciresolve/training','video','film','film','A reference for the look and mood of my next short film.',['Color','To watch'],true,'Explore the official Resolve training. Save a screenshot of a palette I want to try.'],
 ['agents','A new way to build with agents','https://github.com/microsoft/hve-core','repository','ai','code','Explore this framework for a future AI experiment.',['Agents','To explore'],true,'Look at the architecture, examples, and setup requirements before trying it.'],
 ['supper','Something delicious for later','https://www.seriouseats.com/recipes','recipe','food','recipe','Find a simple seasonal recipe for a relaxed weekend dinner.',['Weekend','To try'],false,'Add the recipe link, ingredients, and a photo of the finished dish here.'],
 ['guitar','Small practice. Beautiful progress.','https://www.thisisclassicalguitar.com/lessons/','article','music','music','Keep useful classical guitar lessons close to my practice notes.',['Technique','Practice'],false,'Focus on a relaxed right hand. Note the lesson timestamp that explains it best.'],
 ['research','Keep the ideas worth returning to','https://arxiv.org/list/cs.AI/recent','report','ideas','research','A place to collect papers and the questions they spark.',['Reading','AI'],true,'For a specific paper, save its own URL and write a brief takeaway.'],
 ['design','Objects, details & inspiration','https://www.blender.org/features/','article','film','design','Visual references and tools for the next thing I want to make.',['3D','Inspiration'],false,'Clip a detail that makes this useful: shape, material, lighting, or composition.']
 ];
 return {version:1,collections,items:rows.map((r,n)=>({id:r[0],title:r[1],url:r[2],type:r[3],collectionId:r[4],cover:'assets/'+r[5]+'.svg',why:r[6],tags:r[7],favorite:r[8],notes:r[9],description:'',images:[],demo:true,archived:false,createdAt:now-n*86400000,updatedAt:now-n*86400000})),settings:{demoDismissed:false}};
}
root.CurioModel={
 PROJECT_URL:'https://github.com/artexmg/mimati',
 TYPES,DEFAULT_TYPES,TYPE_LIMIT,NOTE_LIMIT,noteText,lastChanged,normalizeTypes,typeList,typeOrDefault,withTypes,uid,safeUrl,domain,inferType,youtubeId,defaultTitle,tags,validImage,validCover,normalizeLibrary,mergeLibraries,filterItems,createDemo,
 normalizeShared,uniqueCollectionName,addSharedCollection,shareFilename};
})(globalThis);
