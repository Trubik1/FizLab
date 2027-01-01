import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshotLabReport,suggestedCalculation} from '../src/components/common/labReport.ts';
import {loadReportDraft,saveReportDraft} from '../src/components/common/reportDraft.ts';

const diffractionMeta={id:'diffraction',title:'Дифракция',subtitle:'Длина световой волны'};
const diffractionTable={title:'Таблица измерений',headers:['L, см','m / край','x₋, см','x₊, см','x̄, см'],context:'N = 100 штр/мм; d = 10000 нм',rows:Array.from({length:31},(_,i)=>i+20).flatMap(L=>['ф.','кр.'].map((edge,i)=>[String(L),'1 / '+edge,'-'+(L*(i?.075:.04)).toFixed(2),'+'+(L*(i?.075:.04)).toFixed(2),(L*(i?.075:.04)).toFixed(2)]))};
const snapshot={meta:diffractionMeta,mode:'labwork',accepted:true,recordedCount:62,missing:[],tables:[diffractionTable],readings:[],answers:[{label:'фиолетовая',value:'400',verification:'accepted'},{label:'красная',value:'750',verification:'accepted'}]};
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}};
test('all 62 allowed diffraction rows have a compact calculated example and both exact series means; the resulting default draft can be edited and saved',()=>{
  const text=suggestedCalculation(snapshot);
  assert.ok(text.length<=3000,`Generated calculation too long to save: ${text.length}`);
  for(const [_color,x] of [['ф.',.04],['кр.',.075]]){
    const mean=10000*x/Math.hypot(1,x);
    const value=mean.toLocaleString('ru-RU',{useGrouping:false,maximumFractionDigits:1});
    assert.ok(text.includes(value+' нм'));
    assert.ok(text.includes('31'));
  }
  const store=memory(),draft={...loadReportDraft(snapshot,store),name:'Тестовый ученик',conclusion:'Тестовый вывод'};
  assert.ok(saveReportDraft(snapshot,draft,store));assert.deepEqual(loadReportDraft(snapshot,store),draft);
});

function reportRoot(violet,red,measurementsGood){
  const field=(value,status,label)=>({value,dataset:{reportVerification:status},closest:()=>({textContent:label})});
  const fields=[field(violet.value,violet.status,'Фиолетовая граница'),field(red.value,red.status,'Красная граница')];
  const result={textContent:measurementsGood?'Фиолетовая граница: верно. Проверьте расчёт красной границы.':'Фиолетовая граница: верно. Красная граница: верно. Уточните оба отсчёта.'};
  const form={querySelector:s=>s==='[role="status"]'?result:null,querySelectorAll:s=>s==='input[data-diffraction-answer]'||s==='input[type="text"]'?fields:[]};
  const heading={textContent:'Лабораторная работа',closest:()=>({querySelector:()=>form})};
  const node={dataset:{experimentMode:'labwork'},querySelector:s=>s==='[data-report-missing]'&&!measurementsGood?{textContent:'Уточните оба отсчёта'}:null,querySelectorAll:s=>s==='h3'?[heading]:[]};
  return node;
}
test('report keeps the violet result accepted when the red calculation fails; reticle errors separately block overall completion',()=>{
  const violet={value:'405',status:'ok'},red={value:'100',status:'error'};
  const partial=snapshotLabReport(reportRoot(violet,red,true),diffractionMeta);
  assert.deepEqual(partial.answers.map(a=>a.verification),['accepted','incorrect']);
  assert.equal(partial.accepted,false);
  const badMeasurement=snapshotLabReport(reportRoot(violet,{value:'750',status:'ok'},false),diffractionMeta);
  assert.deepEqual(badMeasurement.answers.map(a=>a.verification),['accepted','accepted']);
  assert.ok(badMeasurement.missing.some(x=>x.includes('Уточните')));assert.equal(badMeasurement.accepted,false);
  const missingRed=snapshotLabReport(reportRoot(violet,{value:'',status:'invalid'},true),diffractionMeta);
  assert.equal(missingRed.answers.length,1);assert.equal(missingRed.accepted,false);assert.ok(missingRed.missing.some(x=>x.includes('не проверен')));
});

import {archivedReportTexts,reportEvidence,reportDraftKey} from '../src/components/common/reportDraft.ts';
import {comparisonSeries,saveRealValue,readRealValue,readLegacyRealValue} from '../src/components/common/realComparison.ts';
import {workEvidence} from '../src/components/common/workEvidence.ts';
const archiveStorage=()=>{const map=new Map();return {get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),map}};
const manualDraft={name:'Учебный пример',calculation:'Собственные вычисления',conclusion:'Текст первой попытки'};
const baseline={meta:{id:'spectra'},mode:'labwork',tables:[],readings:[{label:'Линия водорода (спектроскоп)',value:'≈ 655 нм'}],answers:[],missing:[],recordedCount:1,accepted:false};
const withReadingId=id=>({...baseline,readings:baseline.readings.map(r=>({...r,id}))});
test('identical repeated observations do not adopt previous report text or manual comparison; old formats remain readable in archive',()=>{
  const local=archiveStorage(),legacy=baseline,first=withReadingId('first'),second=withReadingId('second');
  assert.equal(reportEvidence(first),reportEvidence(second));
  assert.notEqual(reportDraftKey(first),reportDraftKey(second));
  assert.ok(saveReportDraft(legacy,{...manualDraft,conclusion:'Текст без ID'},local));
  assert.equal(loadReportDraft(first,local).name,'');
  const old=archivedReportTexts(first,local);assert.equal(old.length,1);assert.match(old[0].summary,/Старый формат/);
  const former=comparisonSeries(legacy)[0],p1=comparisonSeries(first)[0],p2=comparisonSeries(second)[0];
  assert.ok(saveRealValue(former.points[0],'650',local));
  assert.equal(readRealValue(p1.points[0],local),'');assert.equal(readLegacyRealValue(p1.points[0],local),'650');
  assert.ok(saveRealValue(p1.points[0],'652',local));assert.ok(saveReportDraft(first,manualDraft,local));
  assert.equal(readRealValue(p2.points[0],local),'');assert.equal(loadReportDraft(second,local).name,'');
  assert.notDeepEqual(workEvidence('spectra',[],first.readings),workEvidence('spectra',[],second.readings));
  assert.deepEqual(loadReportDraft(first,local),manualDraft);assert.equal(readRealValue(p1.points[0],local),'652');
  assert.deepEqual(archivedReportTexts(second,local).map(e=>e.draft.conclusion).sort(),['Текст без ID','Текст первой попытки'].sort());
  assert.equal(archivedReportTexts(first,local).length,1);
});
test('re-recording exactly the same table values with new row IDs starts a new report; previous v3 remains accessible',()=>{
  const local=archiveStorage();
  const base={...baseline,meta:{id:'young'},readings:[],tables:[{title:'Журнал',headers:['m','x, мм'],rows:[['1','1,5']]}]};
  const a={...base,tables:[{...base.tables[0],rowIds:['old']}]},b={...base,tables:[{...base.tables[0],rowIds:['new']}]};
  assert.ok(saveReportDraft(a,manualDraft,local));assert.equal(loadReportDraft(b,local).conclusion,'');
  assert.deepEqual(archivedReportTexts(b,local)[0].draft,manualDraft);
  assert.ok(saveReportDraft(b,{...manualDraft,conclusion:'Новая попытка'},local));
  assert.deepEqual(loadReportDraft(a,local),manualDraft);
});
test('2500 ordinary electrical readings with stable UUIDs still fit report-draft storage, preserving every exact row ID and text',()=>{
  const n=2500,rows=Array.from({length:n},(_,i)=>['Замкн.','12,0','0,75','9,00',(i/1000).toFixed(3)]);
  const snapshot={...baseline,meta:{id:'circuits'},tables:[{title:'Таблица замеров',context:'ЭДС 12 В',headers:['Ключ','R, Ом','I, А','U, В','P нагрузки, Вт'],rows,rowIds:rows.map((_,i)=>'12345678-0000-4000-8000-'+String(i).padStart(12,'0'))}],readings:[],recordedCount:n};
  const storage=archiveStorage();assert.ok(saveReportDraft(snapshot,manualDraft,storage));
  assert.deepEqual(loadReportDraft(snapshot,storage),manualDraft);
  const key=reportDraftKey(snapshot);assert.match(key,/12345678-0000-4000-8000-000000002499/);
  console.log('2500 row v3 stored JSON chars:',storage.map.get(key).length);
});
test('comparison for Young and dispersion previews the actually measured coordinate/angle before fixed order or wavelength',()=>{
  for(const [id,headers,row,label] of [['young',['m','x, мм','I'],['1','0,5','0,9'],'x, мм'],['dispersion',['Цвет','λ, нм','δ, °'],['Фиолетовый','405','40'],'δ, °']]){
    const s={...baseline,meta:{id},readings:[],tables:[{title:'Журнал',headers,rows:[row]}]};
    assert.ok(comparisonSeries(s).find(item=>item.preferred)?.label.endsWith(label));
  }
});
