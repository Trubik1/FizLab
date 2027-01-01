import assert from 'node:assert/strict';
import test from 'node:test';
import {loadReportDraft,mergeReportDraft,refreshReportDraft,reportDraftKey,reportEvidence,saveReportDraft} from '../src/components/common/reportDraft.ts';

const snapshot={meta:{id:'lever'},mode:'labwork',goal:'Равновесие',tables:[],readings:[],answers:[],missing:[],recordedCount:0,accepted:false};
const blank={name:'',calculation:'',conclusion:''};
const first={name:'Учебный пример',calculation:'Шаг A',conclusion:'Вывод A'};
const store=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),clear:()=>map.clear()};};

// A read denied just once must not downgrade an edit into a blind overwrite.
test('an unreadable report is not overwritten; retry merges pending text with a newer durable draft',()=>{
  const local=store();
  saveReportDraft(snapshot,{...first,conclusion:'Новый вывод B'},local);
  let deny=true,writes=0;
  const flaky={getItem:k=>{if(deny){deny=false;throw Error('temporarily blocked')}return local.getItem(k)},setItem:(k,v)=>{writes++;local.setItem(k,v)}};
  const edits={calculation:'Новый расчёт A'};
  const failed=mergeReportDraft(snapshot,first,edits,flaky);
  assert.equal(failed.saved,false);assert.equal(writes,0);
  assert.deepEqual(failed.draft,{...first,...edits});
  const retry=mergeReportDraft(snapshot,failed.draft,edits,flaky);
  assert.equal(retry.saved,true);assert.equal(retry.draft.conclusion,'Новый вывод B');assert.equal(retry.draft.calculation,edits.calculation);
});
test('clearing storage in another tab cannot resurrect the former student name or text on the next single-field edit',()=>{
  const local=store(); saveReportDraft(snapshot,first,local);
  const stale=loadReportDraft(snapshot,local);local.clear();
  const changed=mergeReportDraft(snapshot,stale,{conclusion:'После очистки'},local);
  assert.equal(changed.saved,true);assert.deepEqual(loadReportDraft(snapshot,local),{...blank,conclusion:'После очистки'});
});
test('damaged v2 reads an exact-evidence legacy backup without changing it on read; a valid empty v2 still wins',()=>{
  const local=store(),legacy='fizlab:report:1:lever:labwork';
  const raw=JSON.stringify({evidence:reportEvidence(snapshot),draft:first});local.setItem(legacy,raw);
  local.setItem(reportDraftKey(snapshot),'truncated');assert.deepEqual(loadReportDraft(snapshot,local),first);
  assert.equal(local.getItem(legacy),raw);assert.equal(local.getItem(reportDraftKey(snapshot)),'truncated');
  assert.deepEqual(loadReportDraft({...snapshot,goal:'Другая серия'},local),blank);
  saveReportDraft(snapshot,blank,local);local.setItem(legacy,raw);
  assert.deepEqual(loadReportDraft(snapshot,local),blank);
});

test('a refresh never writes or erases pending text; lost access keeps the last good session snapshot',()=>{
  const local=store();saveReportDraft(snapshot,{...first,conclusion:'Вторая вкладка'},local);
  const readOnly={getItem:local.getItem,setItem:()=>assert.fail('refresh must not write')};
  const pending={calculation:'Не сохранилось'};
  assert.deepEqual(refreshReportDraft(snapshot,first,pending,readOnly),{...first,...pending,conclusion:'Вторая вкладка'});
  local.clear();assert.deepEqual(refreshReportDraft(snapshot,first,pending,readOnly),{...blank,...pending});
  local.setItem(reportDraftKey(snapshot),'truncated');
  assert.deepEqual(refreshReportDraft(snapshot,first,pending,readOnly),{...first,...pending});
  assert.deepEqual(refreshReportDraft(snapshot,first,pending,{getItem(){throw Error('denied')}}),{...first,...pending});
});
