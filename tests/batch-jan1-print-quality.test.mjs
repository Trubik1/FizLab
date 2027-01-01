import test from 'node:test';
import assert from 'node:assert/strict';
import { archivedReportTexts, loadReportDraft, saveReportDraft, reportEvidence, reportDraftKey } from '../src/components/common/reportDraft.ts';
import { snapshotLabReport, suggestedCalculation, suggestedConclusion } from '../src/components/common/labReport.ts';

const meta={id:'gas-laws',title:'Изопроцессы',grade:'10 класс',category:'МКТ',subtitle:'Изотерма'};
const snapshot={meta,mode:'labwork',goal:'Изотерма',formula:'pV=const',tables:[{title:'Замеры',context:'T=300 K',headers:['V, л','p, кПа'],rows:[['1','99.8']]}],readings:[],answers:[],recordedCount:1,accepted:false,missing:[]};
const draft={name:'Учебный черновик',calculation:'Первый расчёт',conclusion:'Первый вывод'};

function storage(){
  const map=new Map();
  return {get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}

test('previous evidence text can be recovered after adding measurements, without mixing it into the new report',()=>{
  const local=storage();
  assert.equal(saveReportDraft(snapshot,draft,local),true);
  const later={...snapshot,tables:[{...snapshot.tables[0],rows:[['0.5','199.5'],...snapshot.tables[0].rows]}]};
  assert.equal(loadReportDraft(later,local).conclusion,'');
  const archived=archivedReportTexts(later,local);
  assert.equal(archived.length,1);
  assert.deepEqual(archived[0].draft,draft);
  assert.ok(Date.parse(archived[0].savedAt)>0);
  assert.match(archived[0].summary,/Строк в таблицах: 1/);
  assert.match(archived[0].summary,/T=300 K/);
  assert.equal(loadReportDraft(later,local).calculation,'');
});

test('archived text is scoped to the same lab and mode; verified v2 takes preference over legacy slot',()=>{
  const local=storage();
  assert.equal(saveReportDraft(snapshot,draft,local),true);
  assert.equal(saveReportDraft({...snapshot,mode:'free'},{...draft,conclusion:'Чужой режим'},local),true);
  assert.equal(saveReportDraft({...snapshot,meta:{...meta,id:'optics'}},{...draft,conclusion:'Другой опыт'},local),true);
  local.setItem('fizlab:report:1:gas-laws:labwork',JSON.stringify({evidence:reportEvidence(snapshot),draft:{...draft,conclusion:'Старый вариант'}}));
  const other={...snapshot,tables:[]};
  const list=archivedReportTexts(other,local);
  assert.equal(list.length,1);
  assert.deepEqual(list[0].draft,draft);
  assert.equal(archivedReportTexts(snapshot,local).length,0);
});

test('legacy archived text remains available without fabricated timestamp; malformed entries ignored',()=>{
  const local=storage(),next={...snapshot,goal:'Новая серия'};
  local.setItem('fizlab:report:1:gas-laws:labwork',JSON.stringify({evidence:reportEvidence(snapshot),draft}));
  local.setItem(reportDraftKey(next),JSON.stringify({evidence:reportEvidence(snapshot),draft:{...draft,name:'Несовпадающий ключ'}}));
  local.setItem('fizlab:report:2:gas-laws:labwork:invalid','broken JSON');
  const archived=archivedReportTexts({...snapshot,goal:'Текущая серия'},local);
  assert.equal(archived.length,1);
  assert.equal(archived[0].savedAt,null);
  assert.deepEqual(archived[0].draft,draft);
  assert.deepEqual(archivedReportTexts(snapshot,{get length(){throw Error('blocked')}}),[]);
});

test('a previously accepted answer cannot certify a report missing prerequisites',()=>{
  const incomplete={...snapshot,accepted:true,missing:['Нужно ещё два замера'],answers:[{label:'pV',value:'99.8',verification:'accepted'}]};
  assert.equal(suggestedConclusion(incomplete),'');
  assert.equal(suggestedCalculation(incomplete),'');
});

test('snapshot with answer marked ok but no observations cannot claim acceptance',()=>{
  const form={dataset:{reportVerification:'ok'},querySelector:selector=>selector.includes('student-answer')?{value:'99.8'}:{textContent:'Итоговый ответ: pV'}};
  const root={dataset:{experimentMode:'labwork'},querySelector:selector=>selector==='[data-report-answer-form]'?form:null,querySelectorAll:()=>[]};
  const report=snapshotLabReport(root,meta,new Date('2027-01-01T12:34:00Z'));
  assert.equal(report.answers[0].verification,'accepted');
  assert.equal(report.accepted,false);
  assert.equal(report.recordedCount,0);
  assert.equal(suggestedConclusion(report),'');
  assert.match(report.createdAt,/\d{2}:\d{2}/);
});
