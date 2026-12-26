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
