import test from 'node:test';
import assert from 'node:assert/strict';
import {comparisonSeries,emptyRealProtocol,readRealProtocol,saveRealProtocol,mergeRealProtocol,readRealValue,saveRealValue} from '../src/components/common/realComparison.ts';

const table={title:'Журнал',headers:['d, мм','q, нКл'],context:'S = 200 см²; U = 12 В',rows:[['0.5','4.250'],['1','2.125']],rowIds:['100','200']};
const snapshot={meta:{id:'capacitor'},mode:'labwork',tables:[table],readings:[]};
const charge=t=>comparisonSeries({...snapshot,tables:[t]}).find(s=>s.label.endsWith('q, нКл'));
const storage=()=>{const map=new Map();return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),map}};
const notesA={apparatus:'Прибор A',resolution:'0,01 нКл',uncertainty:''};
const notesB={apparatus:'Прибор B',resolution:'0,02 нКл',uncertainty:'0,04 нКл'};

test('disjoint attempts in the same model context cannot overwrite each other’s real apparatus notes',()=>{
  const local=storage(),original=charge(table),next=charge({...table,rowIds:['300','400']});
  assert.equal(original.id,next.id); // same apparatus model, distinct recorded attempts
  assert.ok(saveRealProtocol(original,notesA,local));assert.deepEqual(readRealProtocol(next,local),emptyRealProtocol());
  assert.ok(saveRealProtocol(next,notesB,local));
  assert.deepEqual(readRealProtocol(original,local),notesA);assert.deepEqual(readRealProtocol(next,local),notesB);
  assert.ok(saveRealProtocol(original,{...notesA,apparatus:'Старый отчёт исправлен'},local));
  assert.deepEqual(readRealProtocol(next,local),notesB);
});

test('pending note edits merge only their fields and never overwrite unread saved notes',()=>{
  const local=storage(),s=charge(table);
  // Seed the exact legacy format; no write on read.
  assert.ok(saveRealProtocol(s,notesA,local));const stale=readRealProtocol(s,local);
  assert.ok(saveRealProtocol(s,{...notesA,uncertainty:'0,03 нКл'},local));
  let deny=true,writes=0;
  const flaky={getItem:k=>{if(deny){deny=false;throw Error('denied')}return local.getItem(k)},setItem:(k,v)=>{writes++;local.setItem(k,v)}};
  const changes={resolution:'0,05 нКл'};
  const failed=mergeRealProtocol(s,stale,changes,flaky);
  assert.equal(failed.saved,false);assert.equal(writes,0);assert.deepEqual(failed.notes,{...stale,...changes});
  const retry=mergeRealProtocol(s,failed.notes,changes,flaky);
  assert.equal(retry.saved,true);assert.deepEqual(retry.notes,{...notesA,...changes,uncertainty:'0,03 нКл'});
  assert.deepEqual(readRealProtocol(s,local),retry.notes);
});

test('appending and editing an older subset retains notes for the newer rows without adopting a disjoint attempt',()=>{
  const local=storage(),initial=charge(table),extra=charge({...table,rows:[...table.rows,['2','1.063']],rowIds:['100','200','300']});
  assert.ok(saveRealProtocol(initial,notesA,local));
  assert.deepEqual(readRealProtocol(extra,local),notesA);assert.ok(saveRealProtocol(extra,{...notesA,uncertainty:'0,01'},local));
  const result=mergeRealProtocol(initial,notesA,{apparatus:'Уточнённые условия A'},local);
  assert.equal(result.saved,true);assert.equal(result.notes.uncertainty,'0,01');
  const remaining=charge({...table,rows:[['2','1.063']],rowIds:['300']});
  assert.deepEqual(readRealProtocol(remaining,local),result.notes);
  const disjoint=charge({...table,rowIds:['400','500']});assert.deepEqual(readRealProtocol(disjoint,local),emptyRealProtocol());
});

test('a refresh read failure cannot erase a previously displayed real measurement, but an intentional clear can',()=>{
  const local=storage(),point=charge(table).points[0];
  assert.ok(saveRealValue(point,'4,1',local));
  const fallback=readRealValue(point,local);
  assert.equal(readRealValue(point,{getItem(){throw Error('denied')}},fallback),'4,1');
  local.map.clear();assert.equal(readRealValue(point,local,fallback),'');
});

import {suggestedCalculation} from '../src/components/common/labReport.ts';
test('the Kepler report uses only the newest row for each required M=1 axis and the same measured periods as the guided check',()=>{
  const base={meta:{id:'astronomy'},mode:'labwork',accepted:true,missing:[],recordedCount:6,tables:[{rows:[
    ['1.0','1.00','1.020'],['1.0','1.60','2.020'],['1.0','2.00','2.830'],
    ['1.0','1.00','9.999'],['2.0','1.60','99.999'],['1.0','3.00','99.001']
  ]}],readings:[],answers:[]};
  const calc=suggestedCalculation(base);
  assert.match(calc,/1,02²/);assert.match(calc,/2,02²/);assert.match(calc,/2,83²/);
  assert.doesNotMatch(calc,/9,999|99,999|99,001/);
  const mean=(1.02**2+2.02**2/1.6**3+2.83**2/2**3)/3;
  const display=mean.toLocaleString('ru-RU',{useGrouping:false,maximumFractionDigits:4});
  assert.ok(calc.includes('Среднее по трём заданным орбитам')&&calc.includes(display+' год²/а.е.³'));
  const incomplete=suggestedCalculation({...base,tables:[{rows:base.tables[0].rows.slice(0,2)}]});
  assert.doesNotMatch(incomplete,/Среднее/);assert.match(incomplete,/2,02²/);
});

import {createDraftField,decodeDraft,encodeDraft} from '../src/utils/savedLabStorage.ts';
test('a transient read failure before a functional journal edit cannot erase the newly saved remote observations',()=>{
  const local=storage(),key='journal:read-before-edit',schema={array:'number'};
  const a=createDraftField(()=>local,key,()=>[],schema);
  a.set([1]);local.setItem(key,encodeDraft([1,2],schema));
  let deny=true;
  const flaky={...local,getItem:k=>{if(deny){deny=false;throw Error('temporary read failure')}return local.getItem(k)}};
  let active=local;
  const b=createDraftField(()=>active,key,()=>[],schema);b.set([1,2]);local.setItem(key,encodeDraft([1,2,3],schema));
  active=flaky;
  b.set(rows=>[...rows,4]);
  assert.deepEqual(decodeDraft(local.getItem(key),schema),[1,2,3,4]);
});
test('a failed restore transformation is not marked as read; retry uses the latest valid data',()=>{
  const local=storage(),key='journal:restore-before-edit',schema={array:'number'};
  local.setItem(key,encodeDraft([1,2],schema));let denial=true;
  const field=createDraftField(()=>local,key,()=>[],schema,v=>{if(denial){denial=false;throw Error('temporary restore failure')}return v});
  assert.deepEqual(field.getSnapshot(),[]);
  field.set(rows=>[...rows,3]);
  assert.deepEqual(decodeDraft(local.getItem(key),schema),[1,2,3]);
});

test('persistent read denial keeps the local pending journal and the independently saved version instead of silently choosing one',()=>{
  const local=storage(),key='journal:denied-conflict',schema={array:'number'};
  const a=createDraftField(()=>local,key,()=>[],schema);a.set([1]);
  let deny=false;
  const shim={...local,getItem:k=>{if(deny)throw Error('denied');return local.getItem(k)}};
  const b=createDraftField(()=>shim,key,()=>[],schema);
  local.setItem(key,encodeDraft([1,2],schema));deny=true;
  b.set(rows=>[...rows,3]);assert.deepEqual(b.getSnapshot(),[1,3]);
  deny=false;b.refresh();assert.deepEqual(b.getSnapshot(),[1,3]);
  b.set(rows=>[...rows,4]);assert.deepEqual(b.getSnapshot(),[1,3,4]);
  assert.deepEqual(decodeDraft(local.getItem(key),schema),[1,2]);
  // User's earlier version remains independently readable. Re-establishing
  // the exactly known base allows an explicit retry of the pending changes.
  local.setItem(key,encodeDraft([1],schema));b.set(v=>v);
  assert.deepEqual(decodeDraft(local.getItem(key),schema),[1,3,4]);
});
test('a late read detects a changed durable field and retains both versions',()=>{
  const local=storage(),key='journal:before-write',schema={array:'number'};
  local.setItem(key,encodeDraft([1],schema));let armed=false;
  const shim={...local,getItem:k=>{if(armed){armed=false;local.setItem(key,encodeDraft([1,2],schema));}return local.getItem(k)}};
  const field=createDraftField(()=>shim,key,()=>[],schema);
  field.set(rows=>{armed=true;return [...rows,3]});
  assert.deepEqual(field.getSnapshot(),[1,3]);assert.deepEqual(decodeDraft(local.getItem(key),schema),[1,2]);
  field.refresh();assert.deepEqual(field.getSnapshot(),[1,3]);
});
