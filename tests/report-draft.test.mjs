import test from 'node:test';
import assert from 'node:assert/strict';
import { loadReportDraft,mergeReportDraft,saveReportDraft } from '../src/components/common/reportDraft.ts';
import { modeChangeMayDiscard, presetMayDiscard, hasRecordedWork } from '../src/components/common/protectMeasurements.ts';
const snapshot={meta:{id:'lever'},mode:'labwork',goal:'Равновесие',formula:'M=mgl',tables:[{rows:[['3','0,4','Равновесие']]}],readings:[],answers:[],recordedCount:1,accepted:false};
const storage=()=>{const state=new Map();return {getItem:key=>state.get(key)??null,setItem:(key,value)=>state.set(key,value)}};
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
