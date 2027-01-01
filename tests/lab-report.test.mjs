import test from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_FORMULAS, recordedReportTable, suggestedCalculation, suggestedConclusion, specificReportReadings } from '../src/components/common/labReport.ts';
const row=(values,span=1)=>({cells:values.map(textContent=>({textContent,colSpan:span}))});
function table({headers,rows,omit=true,context}){
  return {dataset:{reportOmitLastColumn:String(omit),reportContext:context},tHead:{rows:[row(headers)]},parentElement:{querySelector:()=>({textContent:'Таблица замеров'})},querySelectorAll:selector=>{assert.equal(selector,'tbody tr[data-measurement-row="true"]');return rows;}};
}
test('report copies only recorded table rows, excludes action cells and placeholders',()=>{
  const t=table({headers:['m, кг','l, м','×'],rows:[row(['3','0,4','Удалить']),row(['Нет замеров'],3),row(['','',''])],context:'m₁ = 2 кг'});
  assert.deepEqual(recordedReportTable(t),{title:'Таблица замеров',headers:['m, кг','l, м'],rows:[['3','0,4']],context:'m₁ = 2 кг'});
  assert.equal(recordedReportTable(table({headers:['x','×'],rows:[row(['—','Удалить']),row(['Нет замеров'],2)]})),null);
});
test('report retains final data column if it is not a delete control',()=>{
  const t=table({headers:['Цвет','δ, °'],rows:[row(['Красный','38,4'])],omit:false});
  assert.deepEqual(recordedReportTable(t)?.rows,[['Красный','38,4']]);
});
test('report conclusion requires recorded observations and verified student answers',()=>{
  assert.equal(Object.keys(REPORT_FORMULAS).length,24);
  const answers=[{label:'Момент',value:'11,77 Н·м',verification:'accepted'}];
  assert.equal(suggestedConclusion({recordedCount:0,accepted:true,answers}),'');
  assert.equal(suggestedConclusion({recordedCount:3,accepted:false,answers}),'');
  const conclusion=suggestedConclusion({recordedCount:3,accepted:true,answers});
  assert.match(conclusion,/11,77 Н·м/);assert.match(conclusion,/модели, а не к физической установке/);
});
test('special readings omit placeholders and never copy the theoretical half-life',()=>{
  const match=(content)=>({textContent:content,getClientRects:()=>[{}],closest:()=>null});
  const root={querySelectorAll:()=>[match('Перекрываются: 0.544° · разошлись: —'),match('Зафиксированный отсчёт этой случайной серии: 5.2 с. Теоретический период множества одинаковых образцов: 6.0 с; относительное отклонение серии 13%.')]};
  assert.deepEqual(specificReportReadings(root,'eclipses','labwork'),[{label:'Диски перекрываются',value:'0.544°'}]);
  assert.deepEqual(specificReportReadings(root,'radioactive-decay','labwork'),[{label:'Зафиксированный отсчёт полураспада',value:'5.2 с'}]);
  assert.deepEqual(specificReportReadings(root,'radioactive-decay','free'),[]);
});

test('worked example is enabled only after validation and uses the recorded arm, not a reference',()=>{
 const s={meta:{id:'lever'},accepted:true,recordedCount:1,tables:[{rows:[['2','0,75','Равновесие']]}],readings:[]};
 assert.match(suggestedCalculation(s),/2 · 9,81 · 0,75 ≈ 14,72/);
 assert.equal(suggestedCalculation({...s,accepted:false}),'');
 assert.equal(suggestedCalculation({...s,tables:[]}),'');
});
test('diffraction worked example uses d from saved table context, not a hardcoded model wavelength',()=>{
 const s={meta:{id:'diffraction'},accepted:true,recordedCount:1,tables:[{context:'N = 100 штр/мм; d = 10000 нм',rows:[['50','1 / ф.','-2','+2','2']]}],readings:[]};
 assert.match(suggestedCalculation(s),/399,7 нм/);
 assert.equal(suggestedCalculation({...s,tables:[{rows:s.tables[0].rows}]}),'');
});

test('Archimedes and incline calculations use only the selected measurement series',()=>{
 const arch={meta:{id:'archimedes'},accepted:true,recordedCount:3,tables:[{context:'Жидкость: Вода; плотность тела 7800 кг/м³; объём тела 100 см³',rows:[['Вода','99.6','—','6.67'],['Вода','49.9','—','7.16'],['Вода','0','—','7.65']]}],readings:[]};
 assert.match(suggestedCalculation(arch),/7,65 − 6,67 = 0,98 Н/);
 assert.equal(suggestedCalculation({...arch,tables:[{rows:arch.tables[0].rows}]}),'');
 const incline={meta:{id:'incline'},accepted:true,recordedCount:1,tables:[{context:'Длина плоскости s = 2 м; угол 30°; тяга 7.03 Н',rows:[['1','8.50','2.12','7.03','1','Подъём']]}],readings:[]};
 assert.match(suggestedCalculation(incline),/69,77%/);
 assert.equal(suggestedCalculation({...incline,tables:[{...incline.tables[0],rows:[['1','8.50','2.12','7.03','1','Покой']]}]}),'');
});
test('collision calculation uses recorded velocities and explicitly identified masses',()=>{
 const s={meta:{id:'collisions'},accepted:true,recordedCount:2,tables:[{context:'m₁ = 2 кг; m₂ = 3 кг; u₁ = 4 м/с; u₂ = 0 м/с',rows:[['0','8','1.6','1.6','0'],['1','8','-0.8','3.2','0']]}],readings:[]};
 assert.match(suggestedCalculation(s),/2 · \(1,6\) \+ 3 · \(1,6\) ≈ 8 кг·м\/с/);
 assert.match(suggestedCalculation(s),/2 · \(-0,8\) \+ 3 · \(3,2\) ≈ 8 кг·м\/с/);
});
test('spectrum calculates the selected transition only after recording it',()=>{
 const s={meta:{id:'spectra'},accepted:true,recordedCount:1,tables:[],readings:[{label:'Линия водорода (спектроскоп)',value:'≈ 655 нм'},{label:'Переход электрона',value:'3 → 2'}]};
 assert.match(suggestedCalculation(s),/≈ 656,4 нм/);
 assert.equal(suggestedCalculation({...s,readings:s.readings.slice(0,1)}),'');
});

test('pendulum report compares an actual small-angle recorded measurement with T0, does not invent an amplitude',()=>{
 const s={meta:{id:'pendulum'},accepted:true,recordedCount:1,tables:[{rows:[['0.80','200','10','18.02','1.802','15.0']]}],readings:[]};
 assert.match(REPORT_FORMULAS.pendulum,/приближение малых углов/);
 const result=suggestedCalculation(s);
 assert.match(result,/α₀ = 15°/);
 assert.match(result,/1,802 с/);
 assert.match(result,/T₀ = 2π√\(0,8 \/ 9,81\) ≈ 1,794 с/);
 assert.equal(suggestedCalculation({...s,tables:[{rows:[s.tables[0].rows[0].slice(0,5)]}]}),'');
 assert.equal(suggestedCalculation({...s,tables:[{rows:[['0.80','200','10','18.63','1.863','45']]}]}),'');
});

test('recorded row identities remain aligned when placeholders and invalid rows are filtered',()=>{
 const t=table({headers:['x','×'],rows:[
   {...row(['5','Удалить']),dataset:{measurementId:'100'}},
   {...row(['—','Удалить']),dataset:{measurementId:'200'}},
   {...row(['6','Удалить']),dataset:{measurementId:'300'}},
 ],context:'Условия'});
 const report=recordedReportTable(t);
 assert.deepEqual(report.rows,[['5'],['6']]);
 assert.deepEqual(report.rowIds,['100','300']);
});
