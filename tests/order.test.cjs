'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const fs = require('node:fs');
const source = fs.readFileSync(path.join(__dirname,'../dist/order.js'),'utf8');
const ids = items => Array.from(items, item => item.id);
const cards = ['a','b','c','d','e'].map((id,i) => Object.freeze({id,createdAt:100-i,updatedAt:110-i}));
Object.freeze(cards);

function load(prefs = new Map()) {
  const errors = [];
  const context = vm.createContext({
    localStorage: {getItem:key=>prefs.get(key) ?? null, setItem:(key,val)=>prefs.set(key,val)},
    toast:(message,error)=>{ if (error) errors.push(message); }
  });
  const order = vm.runInContext(source + '\nMimatiOrder;',context);
  return {order,prefs,errors};
}

test('manual sort persists across launches, independently of the current sort and library order', () => {
  const {order,prefs} = load();
  assert.equal(order.sort(), 'newest');
  order.remember('manual');
  assert.equal(order.move(cards,cards,'a',3), true);
  const reopened = load(prefs).order;
  assert.equal(reopened.sort(), 'manual');
  assert.deepEqual(ids(reopened.arrange([...cards].reverse())), ['b','c','d','a','e']);
  reopened.remember('updated');
  const switched = load(prefs).order;
  assert.equal(switched.sort(), 'updated');
  assert.deepEqual(ids(switched.arrange(cards)), ['b','c','d','a','e']);
  assert.deepEqual(ids(cards), ['a','b','c','d','e']);
});

test('only visible slots move, including when filtered results are already in a custom order', () => {
  const {order} = load();
  const filtered = () => order.arrange(cards).filter(item => !['b','d'].includes(item.id));
  order.move(cards,filtered(),'e',0);
  assert.deepEqual(ids(order.arrange(cards)), ['e','b','a','d','c']);
  order.move(cards,filtered(),'e',1);
  assert.deepEqual(ids(order.arrange(cards)), ['a','b','e','d','c']);
  for (const [id,to] of [['a',0],['b',2],['a',3],['a',-1],['a',1.5]]) {
    assert.equal(order.move(cards,filtered(),id,to), false);
  }
  assert.deepEqual(ids(order.arrange(cards)), ['a','b','e','d','c']);
});

test('new and synced saves appear first and deleted IDs cannot create duplicates', () => {
  const {order} = load();
  order.move(cards,cards,'d',0);
  const incoming = [{id:'old',createdAt:1}, ...cards.slice(1), {id:'fresh',createdAt:300}];
  assert.deepEqual(ids(order.arrange(incoming)), ['fresh','old','d','b','c','e']);
  const prefs = new Map([['mimati.library.order','["a","stale","a","e"]']]);
  assert.deepEqual(ids(load(prefs).order.arrange(cards)), ['b','c','d','a','e']);
});

test('an invalid or unwritable preference never blocks reading or moving saves', () => {
  const {order,errors} = load({get:()=>'{', set:()=>{throw Error('storage full');}});
  assert.equal(order.sort(),'newest');
  order.remember('manual');
  order.move(cards,cards,'b',0);
  assert.equal(order.sort(),'manual');
  assert.deepEqual(ids(order.arrange(cards)), ['b','a','c','d','e']);
  assert.match(errors.at(-1), /Storage unavailable/);
});
