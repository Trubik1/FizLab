import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {schoolAttemptEvidence,schoolAttemptMatches} from '../src/labs/diffraction/schoolAssessment.ts';
import {encodeDraft,decodeDraft} from '../src/utils/savedLabStorage.ts';
import {readInstrumentNumber} from '../src/labs/classical/instrumentNumber.ts';
const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');

test('a full diffraction journal fits draft limits, remains exact and restores legacy short checks',()=>{
  const rows=Array.from({length:31},(_,i)=>20+i).flatMap(distanceCm=>['violet','red'].map((edge,i)=>({
    id:`check-${distanceCm}-${edge}`,edge,distanceCm,linesPerMm:100,order:1,leftCm:-2-i,rightCm:2+i,
  })));
  const old=JSON.stringify([rows,'400','760']);
  const schema={anyOf:['null','string',{array:'string'}]};
  assert.equal(encodeDraft(old,'string'),undefined);
  const proof=schoolAttemptEvidence(rows,'400','760');
  assert.ok(proof.length>2);
  assert.ok(proof.every(chunk=>chunk.length<=1000));
  const persisted=encodeDraft(proof,schema);assert.ok(persisted);
  assert.equal(schoolAttemptMatches(decodeDraft(persisted,schema),proof),true);
  assert.equal(schoolAttemptMatches(proof,schoolAttemptEvidence(rows,'400,1','760')),false);
  assert.equal(schoolAttemptMatches(proof,schoolAttemptEvidence(rows.map((r,i)=>i===0?{...r,leftCm:-2.1}:r),'400','760')),false);
  assert.equal(schoolAttemptMatches(JSON.stringify([rows.slice(0,4),'400','760']),schoolAttemptEvidence(rows.slice(0,4),'400','760')),true);
  assert.equal(schoolAttemptMatches(null,proof),false);
  const lab=read('labs/diffraction/DiffractionLab.tsx');
  assert.match(lab,/schoolAttemptEvidence\(records,violetAnswer,redAnswer\)/);
  assert.match(lab,/schoolAttemptMatches\(checkedAttempt,attempt\)/);
});
test('optics and Snell instruments use stable locale-aware commits, not empty to zero or direct coercion',()=>{
  for(const name of ['optics/OpticsLab','refraction/RefractionLab']){
    const s=read('labs/'+name+'.tsx');assert.doesNotMatch(s,/type="number"/);assert.match(s,/<InstrumentNumber/);
  }
  assert.equal(readInstrumentNumber('',{min:0,max:89.9,step:.1}),null);
  assert.equal(readInstrumentNumber('32,5',{min:0,max:89.9,step:.1}),32.5);
  assert.equal(readInstrumentNumber('20,05',{min:5,max:150,step:.1}),20.1);
});
test('direct optical parameter changes protect journals, and same-prism reselect is harmless',()=>{
  const y=read('labs/young/YoungLab.tsx'),d=read('labs/dispersion/DispersionLab.tsx');
  assert.match(y,/if\(records.length&&!window.confirm\([\s\S]*?blockedSlider.current=slider;return;\s*\}\s*setFree\(next\);clear\(\)/);
  assert.match(y,/if\(blockedSlider.current===slider\)return;/);
  assert.match(d,/if\(!confirmed&&next.glass===params.glass&&next.apexDeg===params.apexDeg&&next.incidenceDeg===params.incidenceDeg\)return;/);
  assert.match(d,/!confirmed&&records.some\([\s\S]*?!window.confirm/);
  assert.match(d,/data-retained-measurements=\{records.some/);
});
test('optical drag handlers invalidate capture on reset, edge, mode and view',()=>{
  const d=read('labs/diffraction/DiffractionLab.tsx'),r=read('labs/refraction/RefractionLab.tsx'),c=read('labs/refraction/RefractionCanvas.tsx');
  assert.match(d,/const reset=\(\)=>\{\s*stopDrag\(\);/);
  assert.match(d,/if\(e!==edge\)stopDrag\(\);setEdge\(e\)/);
  assert.match(r,/<RefractionCanvas key=\{`\$\{mode\}:\$\{spatial\}:\$\{effectiveN1\}:\$\{effectiveN2\}:\$\{setupRevision\}`\}/);
  assert.match(c,/onLostPointerCapture=\{finishDrag\}/);
  assert.match(c,/if\(e.button!==0\|\|!e.isPrimary\|\|dragRef.current.active\)return;/);
});
