import test from 'node:test';
import assert from 'node:assert/strict';
import {comparisonNumber,comparisonSeries,comparisonDifference,comparisonSummary,readRealValue,readLegacyRealValue,saveRealValue,comparisonCsv} from '../src/components/common/realComparison.ts';
const base={meta:{id:'pendulum'},mode:'labwork',tables:[{title:'Таблица замеров',headers:['l, м','N','t, с','T, с'],rows:[['0.80','10','17.9','—'],['0.90','10','19,03','—']],context:'Угол 10°'}],readings:[],answers:[],goal:'',formula:''};
const time=s=>comparisonSeries(s).find(s=>s.label.endsWith('t, с'));
const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
test('real comparison uses recorded numeric data and does not invent a calculated guided period',()=>{
 const s=time(base);assert.ok(s.preferred);assert.deepEqual(s.points.map(p=>p.reference),[17.9,19.03]);assert.ok(s.points[0].condition.includes('l, м = 0.80'));assert.equal(comparisonSeries(base).some(s=>s.label.endsWith('T, с')),false);
 assert.equal(comparisonSeries({...base,tables:[]}).length,0);
});
test('locale input and scientific notation are read, blanks and compound values never become zero',()=>{
 for(const [text,n] of [['−1,25',-1.25],['1e-4',.0001],['0',0],[',5',.5],['1.5',1.5]])assert.equal(comparisonNumber(text),n);
 for(const text of ['','—','10 Н','≈ 10','12x','NaN','1,2.3','Infinity','1e400'])assert.equal(comparisonNumber(text),null);
});
test('absolute and relative differences use model magnitude; zero has no relative difference',()=>{
 assert.deepEqual(comparisonDifference(-10,'−12'),{real:-12,absolute:2,relative:20});
 assert.deepEqual(comparisonDifference(0,'0'),{real:0,absolute:0,relative:null});
 assert.equal(comparisonDifference(1,''),null);
 assert.deepEqual(comparisonSummary([comparisonDifference(10,'12'),comparisonDifference(0,'2'),null]),{count:2,relativeCount:1,meanAbsolute:2,meanRelative:20});
});
test('real entries stable when new rows or answers are added, isolated when conditions change',()=>{
 const s=time(base),storage=store();assert.equal(saveRealValue(s.points[0],'18,1',storage),true);
 assert.equal(readRealValue(time({...base,answers:[{value:'x'}]}).points[0],storage),'18,1');
 const added={...base,tables:[{...base.tables[0],rows:[...base.tables[0].rows,['1','10','20','—']]}]};
 assert.equal(readRealValue(time(added).points[0],storage),'18,1');
 const changed={...base,tables:[{...base.tables[0],context:'Угол 15°'}]};assert.equal(readRealValue(time(changed).points[0],storage),'');
 assert.equal(readRealValue(time({...base,mode:'free'}).points[0],storage),'');
 assert.equal(saveRealValue(s.points[1],'19,4',storage),true);assert.equal(readRealValue(s.points[0],storage),'18,1');
});
test('identical repeated rows remain separate, missing or rejected storage never claims saved',()=>{
 const changed={...base,tables:[{...base.tables[0],rows:[base.tables[0].rows[0],base.tables[0].rows[0]]}]};
 const s=time(changed),storage=store();assert.notEqual(s.points[0].key,s.points[1].key);
 saveRealValue(s.points[0],'18.2',storage);assert.equal(readRealValue(s.points[1],storage),'');
 assert.equal(saveRealValue(s.points[0],'18',{setItem(){},getItem(){return null}}),false);
 assert.equal(saveRealValue(s.points[0],'18',{setItem(){throw Error()},getItem(){throw Error()}}),false);
});
test('CSV only exports complete pairs and includes source and exact conditions',()=>{
 const s=time(base);assert.equal(comparisonCsv(s,{}),null);
 const csv=comparisonCsv(s,{[s.points[0].key]:'18,1'});
 assert.equal(csv.split('\r\n').length,2);assert.match(csv,/17,9/);assert.match(csv,/18,1/);assert.match(csv,/Угол 10°/);assert.match(csv,/Введено пользователем/);assert.doesNotMatch(csv,/19,03/);
});
test('simple recorded observations supported, composite strings ignored',()=>{
 const s={...base,tables:[],readings:[{label:'Линия',value:'≈ 434 нм'},{label:'Условия',value:'5 → 2'},{label:'Пара',value:'A = 2; D = 4'}]};
 const series=comparisonSeries(s);assert.equal(series.length,1);assert.equal(series[0].points[0].reference,434);assert.match(series[0].context,/5 → 2/);
});

test('stable record identities prevent a school measurement moving to another identical row',()=>{
 const row=base.tables[0].rows[0], table={...base.tables[0],rows:[row,row],rowIds:['100','200']};
 const first=time({...base,tables:[table]}),storage=store();
 assert.notEqual(first.points[0].key,first.points[1].key);
 saveRealValue(first.points[0],'18.1',storage);saveRealValue(first.points[1],'18.2',storage);
 const afterDelete=time({...base,tables:[{...table,rows:[row],rowIds:['200']}]});
 assert.equal(readRealValue(afterDelete.points[0],storage),'18.2');
 const appended=time({...base,tables:[{...table,rows:[row,row],rowIds:['300','200']}]});
 assert.equal(readRealValue(appended.points[0],storage),'');
 assert.equal(readRealValue(appended.points[1],storage),'18.2');
 const changed=time({...base,tables:[{...table,rows:[['0.81','10','17.9','—'],row],rowIds:['100','200']}]});
 assert.equal(readRealValue(changed.points[0],storage),'');
});
test('legacy positional comparisons are shown as suggestions, never copied into new rows automatically',()=>{
 const old=time(base),storage=store();saveRealValue(old.points[0],'18.1',storage);
 const current=time({...base,tables:[{...base.tables[0],rowIds:['100','200']}]});
 assert.equal(readRealValue(current.points[0],storage),'');
 assert.equal(readLegacyRealValue(current.points[0],storage),'18.1');
 assert.equal(comparisonCsv(current,{}),null);
 saveRealValue(current.points[0],'',storage);
 assert.equal(readLegacyRealValue(current.points[0],storage),'');
});
