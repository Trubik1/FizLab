import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { journalHasRoom, recordModernMeasurement, MODERN_MEASUREMENT_LIMIT } from '../src/labs/modernMeasurements.ts';
import { recordedKeplerRatios } from '../src/physics/astronomy.ts';
import { validDraft } from '../src/utils/savedLabStorage.ts';
import { astronomy, radioactiveDecay } from '../src/utils/generatedDraftSchemas.ts';

test('modern observations retain the complete journal up to the explicit capacity; replacement remains possible',()=>{
  let records=[];
  for(let i=0;i<MODERN_MEASUREMENT_LIMIT;i++){
    records=recordModernMeasurement(records,{timeS:i,remaining:1024-i,expected:1024-i},undefined,10);
  }
  assert.equal(records.length,MODERN_MEASUREMENT_LIMIT);
  assert.equal(records.at(-1).timeS,0);
  assert.equal(new Set(records.map(r=>r.id)).size,records.length);
  assert.equal(journalHasRoom(records),false);
  assert.strictEqual(recordModernMeasurement(records,{timeS:201,remaining:5,expected:5}),records);
  const replace=r=>r.timeS===0;
  assert.ok(journalHasRoom(records,replace));
  const updated=recordModernMeasurement(records,{timeS:0,remaining:1024,expected:1024},replace,10);
  assert.equal(updated.length,records.length);
  assert.equal(updated[0].id,records[0].id+1);
  assert.equal(updated[0].timeS,0);
  assert.ok(validDraft(records,radioactiveDecay.records));
});

test('three assigned Kepler ratios are graded from visible periods and axes, excluding extras and wrong star masses',()=>{
  const rows=[
    {massSolar:1,aAu:0.2,periodYr:.999},
    {massSolar:2,aAu:1,periodYr:.708},
    {massSolar:1,aAu:1.6,periodYr:2.02386},
    {massSolar:1,aAu:1,periodYr:1.000},
    {massSolar:1,aAu:2,periodYr:2.828427},
    {massSolar:1,aAu:1.6,periodYr:2.500},
  ];
  const ratios=recordedKeplerRatios(rows);
  assert.deepEqual(ratios,[1,2.024**2/(1.6*1.6*1.6),2.828**2/8]);
  assert.equal(recordedKeplerRatios(rows.slice(0,4)).length,2);
  assert.ok(validDraft(rows.slice(2).map((r,id)=>({...r,id,e:.017,t2:r.periodYr**2,a3:r.aAu**3})),astronomy.records));
});
test('retapping a currently selected spectrum level does not destroy a recorded reading',()=>{
  const source=readFileSync(new URL('../src/labs/spectra/SpectraLab.tsx',import.meta.url),'utf8');
  assert.match(source,/if\(n===nFrom\)return;\s*labAudio\.playClick\(\);\s*setNFrom\(n\);setObserved\(null\)/);
  assert.match(source,/if\(n===nTo\)return;\s*labAudio\.playClick\(\);\s*setNTo\(n\);setObserved\(null\)/);
});
