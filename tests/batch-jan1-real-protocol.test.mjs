import assert from 'node:assert/strict';
import test from 'node:test';
import { comparisonSeries, comparisonNumber, comparisonDifference, comparisonCsv, comparisonAxis, formatComparisonNumber, emptyRealProtocol, hasRealProtocol, readRealProtocol, saveRealProtocol, relativeNotAvailable } from '../src/components/common/realComparison.ts';

const table={title:'Журнал',headers:['d, мм','q, нКл'],context:'S = 200 см²; U = 12 В',rows:[['0.5','4.250'],['1','2.125']],rowIds:['100','200']};
const snapshot={meta:{id:'capacitor'},mode:'labwork',tables:[table],readings:[]};
const charge=(changes={},t=table)=>comparisonSeries({...snapshot,...changes,tables:[t]}).find(s=>s.label.endsWith('q, нКл'));
const store=()=>{const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),data}};
const notes={apparatus:'Школьный прибор;\nтемпературу не измеряли',resolution:'0,01 нКл',uncertainty:'Не установлена'};

test('real apparatus notes are optional, scoped to a specific series, and survive added rows only with matching context and record lineage',()=>{
  const s=charge(),storage=store();
  assert.deepEqual(readRealProtocol(s,storage),emptyRealProtocol());
  assert.equal(hasRealProtocol(emptyRealProtocol()),false);
  assert.equal(hasRealProtocol({apparatus:'  \n',resolution:'',uncertainty:''}),false);
  assert.equal(saveRealProtocol(s,notes,storage),true);
  assert.deepEqual(readRealProtocol(s,storage),notes);
  const more=charge({}, {...table,rows:[...table.rows,['2','1.063']],rowIds:[...table.rowIds,'300']});
  assert.deepEqual(readRealProtocol(more,storage),notes);
  assert.deepEqual(readRealProtocol(charge({}, {...table,context:'S = 400 см²; U = 12 В'}),storage),emptyRealProtocol());
  assert.deepEqual(readRealProtocol(charge({mode:'free'}),storage),emptyRealProtocol());
  assert.deepEqual(readRealProtocol(comparisonSeries(snapshot).find(s=>s.label.endsWith('d, мм')),storage),emptyRealProtocol());
  assert.deepEqual(readRealProtocol(charge({}, {...table,rowIds:['400','500']}),storage),emptyRealProtocol());
  assert.deepEqual(readRealProtocol(charge({}, {...table,rows:[table.rows[1]],rowIds:['200']}),storage),notes);
});
test('failed, oversized and malformed protocol storage is never reported as saved or used',()=>{
  const s=charge(),storage=store();
  assert.equal(saveRealProtocol(s,{...notes,apparatus:'x'.repeat(401)},storage),false);
  const unavailable={getItem(){throw Error()},setItem(){throw Error()}};
  assert.equal(saveRealProtocol(s,notes,unavailable),false);
  assert.deepEqual(readRealProtocol(s,unavailable),emptyRealProtocol());
  assert.equal(saveRealProtocol(s,notes,{getItem(){return null},setItem(){}}),false);
  assert.equal(saveRealProtocol(s,notes,storage),true);
  storage.data.set([...storage.data.keys()][0],'{"notes":{"apparatus":10},"anchors":[]}');
  assert.deepEqual(readRealProtocol(s,storage),emptyRealProtocol());
  assert.equal(saveRealProtocol(s,notes,storage),true);
  assert.equal(saveRealProtocol(s,emptyRealProtocol(),storage),true);
  assert.deepEqual(readRealProtocol(s,storage),emptyRealProtocol());
});
test('comparison export includes user-only apparatus, resolution, uncertainty without inventing values or exporting incomplete pairs',()=>{
  const s=charge(),values={[s.points[0].key]:'4,1'};
  assert.equal(comparisonCsv(s,{},notes),null);
  const blank=comparisonCsv(s,values);
  assert.match(blank,/"";"";""$/);
  const csv=comparisonCsv(s,values,{...notes,apparatus:'  =HYPERLINK("example")\nпроверка;'});
  assert.match(csv,/Реальный прибор и условия \(введено пользователем\)/);
  assert.match(csv,/'=HYPERLINK\(""example""\)\nпроверка;/);
  assert.match(csv,/"0,01 нКл";"Не установлена"/);
  assert.doesNotMatch(csv,/"2,125"/);
  assert.match(csv,/Введено пользователем \(не проверено\)/);
});
test('chart and formatting preserve tiny nonzero values and extremely large finite readings without clipping-length tick labels',()=>{
  for(const nums of [[0,0],[1e100,-1e100],[1e-19,2e-19],[1e-20,1e-20],[5e-324,1e-323]]){
    const axis=comparisonAxis(nums);
    assert.ok(axis.ticks.every(Number.isFinite));
    assert.ok(nums.every(n=>axis.position(n)>=0&&axis.position(n)<=1));
    assert.ok(axis.ticks.every(n=>formatComparisonNumber(n,3).length<13));
  }
  const tiny=comparisonAxis([1e-19,2e-19]);
  assert.ok(tiny.position(2e-19)-tiny.position(1e-19)>.75);
  assert.equal(comparisonNumber('1e-999'),null);
  assert.equal(comparisonNumber('-0,02e-999'),null);
  assert.equal(comparisonNumber('0e-999'),0);
  assert.equal(comparisonNumber('1e-19'),1e-19);
  assert.equal(comparisonDifference(1,'1e-999'),null);
  const edge=comparisonDifference(5e-324,'1e100');
  assert.equal(edge.absolute,1e100);assert.equal(edge.relative,null);
  assert.notEqual(relativeNotAvailable(5e-324),relativeNotAvailable(0));
});
