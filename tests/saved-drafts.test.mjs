import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeDraft, decodeDraft, validDraft, draftKey } from '../src/utils/savedLabStorage.ts';
const schema={object:{free:{array:{object:{angle:{number:[0,180]},i:{number:[0,100]},id:'number'}}},labwork:{array:{object:{angle:{number:[0,180]},i:{number:[0,100]},id:'number'}}}}};
test('measurement drafts roundtrip with exact values and mode partition',()=>{
 const records={free:[],labwork:[{angle:90,i:0,id:1},{angle:60,i:12.5,id:2}]};
 assert.deepEqual(decodeDraft(encodeDraft(records,schema),schema),records);
 assert.notEqual(draftKey('a','mode'),draftKey('b','mode'));
});
test('malformed, legacy, missing, wrong-shape, nonfinite and unbounded values fail closed',()=>{
 for(const raw of ['',null,'not json','{"version":0,"data":{}}','{"version":1,"data":{"free":[]}}','{"version":1,"data":{"free":[],"labwork":[{"angle":1e999,"i":4,"id":1}]}}','{"version":1,"data":{"free":[],"labwork":[{"angle":400,"i":4,"id":1}]}}'])assert.equal(decodeDraft(raw,schema),undefined);
 for(const n of [NaN,Infinity,-Infinity])assert.equal(encodeDraft(n,'number'),undefined);
 assert.equal(encodeDraft({free:[],labwork:[{angle:0,i:'4',id:1}]},schema),undefined);
 assert.equal(encodeDraft({free:[],labwork:[],proof:'correct'},schema),undefined);
});
test('checklists support only bounded numeric keys and actual booleans; optional properties checked',()=>{
 assert.equal(validDraft({'0':true,'2':false},{dictionary:'boolean'}),true);
 assert.equal(validDraft(JSON.parse('{"__proto__":true}'),{dictionary:'boolean'}),false);
 assert.equal(validDraft({'1':'true'},{dictionary:'boolean'}),false);
 assert.equal(validDraft({free:{a:1}},{object:{free:{object:{a:'number'}},labwork:{object:{a:'number'}}},optional:['free','labwork']}),true);
});

import { createDraftField, getDraftStorageProblem, subscribeDraftStorageProblem } from '../src/utils/savedLabStorage.ts';
function memoryStorage(){
 const values=new Map();let writes=0,blocked=false,quota=false;
 return {
  getItem:key=>{if(blocked)throw new Error('denied');return values.get(key)??null;},
  setItem:(key,value)=>{if(blocked||quota)throw new Error('denied or full');writes++;values.set(key,value);},
  removeItem:(key)=>values.delete(key),
  writes:()=>writes,
  setBlocked:v=>{blocked=v;},
  setQuota:v=>{quota=v;},
 };
}
test('Activity re-subscription reads newer draft instead of writing old rows',()=>{
 const storage=memoryStorage();
 const key='rows',schema={array:'number'};
 const a=createDraftField(()=>storage,key,()=>[],schema);
 a.set([1,2]);const unsubscribe=a.subscribe(()=>{});
 unsubscribe(); // hidden Activity
 const b=createDraftField(()=>storage,key,()=>[],schema);
 b.set(prev=>[...prev,3]);
 assert.deepEqual(a.getSnapshot(),[1,2]);
 const writes=storage.writes();
 a.subscribe(()=>{});
 assert.deepEqual(a.getSnapshot(),[1,2,3]);assert.equal(storage.writes(),writes);
 assert.deepEqual(decodeDraft(storage.getItem(key),schema),[1,2,3]);
});
test('functional edit rebases on latest stored rows before delayed storage event; direct reset is intentional',()=>{
 const storage=memoryStorage(),schema={array:'number'},key='rows';
 const a=createDraftField(()=>storage,key,()=>[],schema), b=createDraftField(()=>storage,key,()=>[],schema);
 a.set(prev=>[...prev,1]);b.set(prev=>[...prev,2]);a.set(prev=>[...prev,3]);
 b.refresh();assert.deepEqual(b.getSnapshot(),[1,2,3]);
 b.set([]);a.refresh();assert.deepEqual(a.getSnapshot(),[]);
});
test('blocked storage, quota failure and invalid external input preserve session; explicit deletion resets known storage',()=>{
 const storage=memoryStorage(),key='field',schema='number';
 storage.setBlocked(true);
 const a=createDraftField(()=>storage,key,()=>0,schema);a.set(7);
 storage.setBlocked(false);a.refresh();assert.equal(a.getSnapshot(),7);
 a.set(8);storage.setQuota(true);a.set(9);a.refresh();assert.equal(a.getSnapshot(),9);
 storage.setQuota(false);storage.setItem(key,'bad');a.refresh();assert.equal(a.getSnapshot(),9);
 storage.setItem(key,encodeDraft(10,schema));a.refresh();assert.equal(a.getSnapshot(),10);
 storage.removeItem(key);a.refresh();assert.equal(a.getSnapshot(),0);
});


test('storage problem warning distinguishes blocked reads, unsaved writes and recovery per field',async()=>{
 const blocked=memoryStorage();blocked.setBlocked(true);
 const statuses=[];const off=subscribeDraftStorageProblem(()=>statuses.push(getDraftStorageProblem()));
 const rows=createDraftField(()=>blocked,'warning:rows',()=>[],{array:'number'});
 assert.equal(getDraftStorageProblem(),'unavailable');
 rows.set([1]);assert.equal(getDraftStorageProblem(),'unsaved');
 const available=memoryStorage(), parameter=createDraftField(()=>available,'warning:parameter',()=>0,'number');
 parameter.set(2);assert.equal(getDraftStorageProblem(),'unsaved');
 await Promise.resolve();assert.ok(statuses.includes('unsaved'));
 blocked.setBlocked(false);rows.refresh();assert.deepEqual(rows.getSnapshot(),[1]);assert.equal(getDraftStorageProblem(),'unsaved');
 rows.set(prev=>prev);assert.equal(getDraftStorageProblem(),null);assert.deepEqual(decodeDraft(blocked.getItem('warning:rows'),{array:'number'}),[1]);
 available.setQuota(true);parameter.set(3);assert.equal(getDraftStorageProblem(),'unsaved');assert.equal(parameter.getSnapshot(),3);
 available.setQuota(false);parameter.set(3);assert.equal(getDraftStorageProblem(),null);assert.equal(decodeDraft(available.getItem('warning:parameter'),'number'),3);
 off();
});
test('silently dropped writes and unencodable measurements show unsaved status',()=>{
 let raw=null;let ignore=true;const local={getItem:()=>raw,setItem:(_key,value)=>{if(!ignore)raw=value;}};
 const field=createDraftField(()=>local,'warning:ignored',()=>0,'number');
 field.set(2);assert.equal(getDraftStorageProblem(),'unsaved');
 ignore=false;field.set(2);assert.equal(getDraftStorageProblem(),null);
 field.set(Infinity);assert.equal(getDraftStorageProblem(),'unsaved');
 field.set(4);assert.equal(getDraftStorageProblem(),null);
});
