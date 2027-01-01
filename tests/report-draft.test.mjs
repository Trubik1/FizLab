import test from 'node:test';
import assert from 'node:assert/strict';
import { archivedReportTexts,loadReportDraft,mergeReportDraft,saveReportDraft,reportEvidence,reportDraftKey } from '../src/components/common/reportDraft.ts';
import { modeChangeMayDiscard, presetMayDiscard, hasRecordedWork, isClearMeasurementsAction, shouldConfirmMeasurementClear } from '../src/components/common/protectMeasurements.ts';
const snapshot={meta:{id:'lever'},mode:'labwork',goal:'Равновесие',formula:'M=mgl',tables:[{rows:[['3','0,4','Равновесие']]}],readings:[],answers:[],recordedCount:1,accepted:false};
const storage=()=>{const state=new Map();return {getItem:key=>state.get(key)??null,setItem:(key,value)=>state.set(key,value),removeItem:key=>state.delete(key)}};
test('draft survives closing/reopening with identical data, never carries to changed measurements or another mode',()=>{
 const local=storage(),draft={name:'Ученик',calculation:'Мой расчёт',conclusion:'Мой вывод'};
 assert.equal(saveReportDraft(snapshot,draft,local),true);
 assert.deepEqual(loadReportDraft({...snapshot,createdAt:'другой день'},local),draft);
 assert.equal(loadReportDraft({...snapshot,tables:[{rows:[['4','0,4','Равновесие']]}]},local).conclusion,'');
 assert.equal(loadReportDraft({...snapshot,mode:'free'},local).name,'');
 assert.equal(loadReportDraft({...snapshot,answers:[{label:'Ответ',value:'9',verification:'incorrect'}]},local).calculation,'');
});
test('storage failures and invalid drafts never break the report',()=>{
 const bad={getItem:()=>{throw new Error('blocked')},setItem:()=>{throw new Error('quota')}};
 assert.equal(saveReportDraft(snapshot,{name:'',calculation:'',conclusion:''},bad),false);
 assert.equal(loadReportDraft(snapshot,bad).name,'');
 assert.equal(saveReportDraft(snapshot,{name:'x'.repeat(101),calculation:'',conclusion:''},storage()),false);
});
test('destructive mode changes protect shared journals, not independent ones',()=>{
 assert.equal(modeChangeMayDiscard('lever'),true);
 assert.equal(modeChangeMayDiscard('spectra'),true);
 assert.equal(modeChangeMayDiscard('polarization'),false);
 assert.equal(presetMayDiscard('radioactive-decay'),true);
 assert.equal(presetMayDiscard('incline'),false);
 const root={closest:()=>({dataset:{lab:'lever'}}),querySelector:()=>({}),querySelectorAll:()=>[]};
 assert.equal(hasRecordedWork(root,'labwork'),true);
 assert.equal(hasRecordedWork({...root,querySelector:()=>null},'labwork'),false);
});

import { readFileSync } from 'node:fs';
test('route marker is outside suspended Activity and report addresses exact active lab',()=>{
 const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
 const report=readFileSync(new URL('../src/components/common/LabReport.tsx',import.meta.url),'utf8');
 assert.match(app,/<div key=\{id\} data-lab=\{id\} data-active=\{activeLabId===id\} hidden=\{activeLabId!==id\}>\s*<Activity/);
 assert.ok(report.includes('[data-lab="${meta.id}"][data-active="true"]'));
});

test('two report tabs merge only changed fields of the exact evidence',()=>{
 const local=storage(),a=loadReportDraft(snapshot,local),b=loadReportDraft(snapshot,local);
 assert.equal(mergeReportDraft(snapshot,b,{conclusion:'Вывод вкладки B'},local).saved,true);
 const edited=mergeReportDraft(snapshot,a,{name:'Имя вкладки A'},local);
 assert.deepEqual(edited.draft,{name:'Имя вкладки A',calculation:'',conclusion:'Вывод вкладки B'});
 assert.deepEqual(loadReportDraft(snapshot,local),edited.draft);
 const changed={...snapshot,tables:[{rows:[['2','0,3','Равновесие']]}]};
 assert.deepEqual(mergeReportDraft(changed,loadReportDraft(changed,local),{name:'Новый опыт'},local).draft,{name:'Новый опыт',calculation:'',conclusion:''});
});
test('failed storage merges preserve unsaved local edits and allow retrying those fields',()=>{
 const unavailable={getItem:()=>{throw new Error('blocked')},setItem:()=>{throw new Error('blocked')}};
 const first=mergeReportDraft(snapshot,{name:'Локальный ученик',calculation:'',conclusion:'Мой вывод'},{calculation:'Новое'},unavailable);
 assert.deepEqual(first,{draft:{name:'Локальный ученик',calculation:'Новое',conclusion:'Мой вывод'},saved:false});
 const local=storage();saveReportDraft(snapshot,{name:'Другой ученик',calculation:'',conclusion:'Новый вывод'},local);
 const retry=mergeReportDraft(snapshot,first.draft,{calculation:'Новое',name:'Локальный ученик'},local);
 assert.deepEqual(retry.draft,{name:'Локальный ученик',calculation:'Новое',conclusion:'Новый вывод'});
});


test('different report evidence stays independently saved despite edits and reset in older tab',()=>{
 const local=storage(), changed={...snapshot,tables:[{rows:[['3','0,3','Наклон'],['3','0,4','Равновесие']]}]};
 const old=mergeReportDraft(snapshot,loadReportDraft(snapshot,local),{name:'Старый отчёт'},local);
 const fresh=mergeReportDraft(changed,loadReportDraft(changed,local),{name:'Новый отчёт',conclusion:'Новый вывод'},local);
 assert.notEqual(reportDraftKey(snapshot),reportDraftKey(changed));
 assert.equal(fresh.saved,true);
 assert.equal(mergeReportDraft(snapshot,old.draft,{calculation:'Старый расчёт'},local).saved,true);
 assert.deepEqual(loadReportDraft(changed,local),fresh.draft);
 assert.equal(loadReportDraft(snapshot,local).calculation,'Старый расчёт');
 assert.equal(saveReportDraft(snapshot,{name:'',calculation:'',conclusion:''},local),true);
 assert.deepEqual(loadReportDraft(changed,local),fresh.draft);
});
test('v1 report text is migrated only on matching evidence, not discarded on failed save or revived after reset',()=>{
 const local=storage(), original={name:'Имя из v1',calculation:'Расчёт v1',conclusion:'Вывод v1'};
 const oldKey='fizlab:report:1:lever:labwork';
 local.setItem(oldKey,JSON.stringify({evidence:reportEvidence(snapshot),draft:original}));
 const changed={...snapshot,tables:[{rows:[['3','0,5','Наклон']]}]};
 assert.deepEqual(loadReportDraft(snapshot,local),original);
 assert.equal(loadReportDraft(changed,local).name,'');
 const full={...local,setItem(){throw new Error('quota')}};
 assert.equal(mergeReportDraft(snapshot,original,{calculation:'Новое'},full).saved,false);
 assert.deepEqual(loadReportDraft(snapshot,local),original);
 assert.equal(mergeReportDraft(snapshot,original,{calculation:'Новое'},local).saved,true);
 assert.equal(loadReportDraft(snapshot,local).calculation,'Новое');
 assert.equal(local.getItem(oldKey),null);
 // A legacy entry for other evidence must not be discarded.
 local.setItem(oldKey,JSON.stringify({evidence:reportEvidence(changed),draft:original}));
 assert.equal(saveReportDraft(snapshot,{name:'',calculation:'',conclusion:''},local),true);
 assert.deepEqual(loadReportDraft(snapshot,local),{name:'',calculation:'',conclusion:''});
 assert.deepEqual(loadReportDraft(changed,local),original);
});
test('a silently ignored report write is not reported as saved',()=>{
 const local={getItem:()=>null,setItem:()=>{}};
 assert.equal(saveReportDraft(snapshot,{name:'Несохранённое имя',calculation:'',conclusion:''},local),false);
});

test('explicit clear-table buttons require confirmation only for a nonempty recorded journal',()=>{
 for(const label of ['Очистить таблицу','Очистить таблицу замеров','Очистить таблицу измерений','Очистить замеры','Очистить измерения','Очистить текущие измерения','Очистить измерения текущей серии','Очистить текущую серию','Очистить показания','Очистить журнал','Очистить журнал замеров','Очистить журнал измерений'])
   assert.equal(isClearMeasurementsAction(label),true,label);
 for(const label of ['Удалить замер','Сбросить','Скачать CSV','В таблицу','Очистить поиск','Очистить ответ'])
   assert.equal(isClearMeasurementsAction(label),false,label);
 assert.equal(shouldConfirmMeasurementClear({querySelector:()=>({})},'Очистить таблицу'),true);
 assert.equal(shouldConfirmMeasurementClear({querySelector:()=>null},'Очистить таблицу'),false);
 assert.equal(shouldConfirmMeasurementClear({querySelector:()=>({})},'Удалить замер'),false);
});
test('adding record IDs preserves earlier report text as an unverified archive, not a new attached attempt',()=>{
 const map=new Map(),local={get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},draft={name:'Ученик',calculation:'Расчёт',conclusion:'Вывод'};
 assert.equal(saveReportDraft(snapshot,draft,local),true);
 const withIds={...snapshot,tables:[{...snapshot.tables[0],rowIds:['100']}]};
 assert.equal(reportEvidence(withIds),reportEvidence(snapshot));
 assert.notEqual(reportDraftKey(withIds),reportDraftKey(snapshot));
 assert.equal(loadReportDraft(withIds,local).name,'');
 const archived=archivedReportTexts(withIds,local);assert.equal(archived.length,1);assert.deepEqual(archived[0].draft,draft);
 assert.match(archived[0].summary,/идентификатор попытки не записан/);
});
