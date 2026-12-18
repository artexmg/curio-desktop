'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
function load() {
  const prefs = new Map();
  const context = vm.createContext({
    URL, structuredClone,
    localStorage: {getItem:key=>prefs.get(key), setItem:(key,val)=>prefs.set(key,val)},
    current:{layout:'grid', type:'all', query:'film', sort:'title'},
    app:{querySelector:()=>null}, render:()=>{}
  });
  // Exercise the same escaping and icon helpers as the renderer.
  const source = name => fs.readFileSync(path.join(__dirname,'..','dist',name+'.js'),'utf8');
  const helpers = source('app').split('const paths=')[1].split('let library,')[0];
  vm.runInContext(source('model')+'\n'+source('types')+'\n'+source('views')+
    '\nconst paths='+helpers+'\nthis.M=CurioModel; this.views=CurioViews; this.types=CurioTypes;',context);
  context.library = context.M.createDemo();
  return context;
}

test('layout is a per-device preference with a safe fallback, independent of sort and search', () => {
  const {views,localStorage,current,library}=load();
  assert.equal(views.read(),'grid');
  views.change('text');
  assert.equal(views.read(),'text');
  assert.equal(current.query,'film');
  assert.equal(current.sort,'title');
  assert.equal(library.settings.layout,undefined);
  views.change('unrecognized');
  assert.equal(views.read(),'text');
  localStorage.getItem=()=>{throw Error('blocked');};
  localStorage.setItem=()=>{throw Error('blocked');};
  views.change('compact');
  assert.equal(current.layout,'compact');
  assert.equal(views.read(),'grid');
});

test('text view omits every cover while keeping original destinations, tags and actions', () => {
  const {views,library,current}=load();
  const item={...library.items[0], cover:'https://images.example.org/cover.jpg', tags:['one','two','three','four','five']};
  for(const mode of ['grid','list','compact','text']){
    current.layout=mode;
    const html=views.card(item);
    assert.equal(html.includes('<img'),mode!=='text');
    assert.equal(html.includes(item.cover),mode!=='text');
    assert.ok(html.includes(item.url));
    assert.match(html,/data-expand-tags/);
    assert.match(html,/data-tag="five"/);
    assert.match(html,/data-edit-item/);
    assert.match(html,/data-favorite/);
    assert.match(html,/data-share-item/);
  }
});

test('custom labels are plain text in filters, all card views and the editor',()=>{
  const {views,types,library,current,M}=load();
  const custom={id:'custom-podcast',label:'"<a href="#">Test</a>'};
  library.settings.types=M.normalizeTypes([...M.DEFAULT_TYPES,custom]);
  const item={...library.items[0],type:custom.id,cover:''};
  for(const mode of ['grid','list','compact','text']){
    current.layout=mode;
    for(const markup of [types.filters(),types.options(custom.id),views.card(item)]){
      assert.doesNotMatch(markup,/<a href="#"/);
      assert.match(markup,/&lt;a href=/);
      assert.doesNotMatch(markup,/undefined\.svg/);
    }
  }
  library.settings.types.at(-1).label='Videos';
  assert.equal(types.filters().match(/>Videos</g).length,1);
});
