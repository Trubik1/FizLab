import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {alignedRow,assessSchoolAnswers} from '../src/labs/diffraction/schoolAssessment.ts';
import {apparentSpectralPositionCm,meanSchoolEdgeWavelength} from '../src/physics/diffraction.ts';

function roundedRows(distances){
  return distances.flatMap(distanceCm=>[['violet',400],['red',760]].map(([edge,wavelength])=>{
    const ideal=apparentSpectralPositionCm(wavelength,50,distanceCm,1);
    const x=Math.round(ideal*10)/10;
    return {edge,distanceCm,linesPerMm:50,order:1,leftCm:-x,rightCm:x};
  }));
}

for(const [distances,direction] of [[[22,27],-1],[[23,28],1]]){
  test('nearest 1 mm marks rounded '+(direction<0?'down':'up')+' can produce a correct pupil result over 7% from the nominal violet edge',()=>{
    const rows=roundedRows(distances),v=meanSchoolEdgeWavelength(rows,'violet'),r=meanSchoolEdgeWavelength(rows,'red');
    assert.ok(direction*(v-400)>28);
    assert.ok(rows.every(alignedRow));
    const result=assessSchoolAnswers(rows,v.toFixed(1),r.toFixed(1));
    assert.equal(result.violet.status,'ok');assert.equal(result.red.status,'ok');assert.equal(result.measurementsGood,true);
    assert.notEqual(assessSchoolAnswers(rows,'250',r.toFixed(1)).violet.status,'ok');
  });
}
test('correct arithmetic cannot certify misplaced opposing reticles, blanks, or an incomplete series',()=>{
  const rows=roundedRows([22,27]),v=meanSchoolEdgeWavelength(rows,'violet'),r=meanSchoolEdgeWavelength(rows,'red');
  const misplaced=rows.map((row,i)=>i===0?{...row,leftCm:row.leftCm+.2,rightCm:row.rightCm+.2}:row);
  assert.equal(assessSchoolAnswers(misplaced,v.toFixed(1),r.toFixed(1)).violet.status,'ok');
  assert.equal(assessSchoolAnswers(misplaced,v.toFixed(1),r.toFixed(1)).measurementsGood,false);
  assert.equal(assessSchoolAnswers(rows,'',r.toFixed(1)).violet.status,'invalid');
  assert.equal(assessSchoolAnswers(rows.slice(0,2),'400','760').measurementsGood,false);
  assert.equal(assessSchoolAnswers([],'400','760').red.status,'invalid');
});
test('diffraction reset protection includes hidden gratings of the mode being reset',()=>{
  const source=readFileSync(new URL('../src/labs/diffraction/DiffractionLab.tsx',import.meta.url),'utf8');
  assert.match(source,/data-retained-measurements=\{recordsByMode\[mode\]\.length>0\}/);
});
