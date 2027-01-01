import assert from 'node:assert/strict';
import test from 'node:test';
import { computeOptics, screenProjection, diagramVerticalPixelsPerCm, OPTICS_SCREEN_HALF_HEIGHT_CM } from '../src/physics/optics.ts';
import { gratingMarkToDensity, isModeledGratingDensity, apparentSpectralPositionCm, measuredSchoolWavelengthNm } from '../src/physics/diffraction.ts';
import {readFileSync} from 'node:fs';

const params={lensType:'converging',focalLengthAbsCm:22,objectDistanceCm:33,objectHeightCm:10,screenDistanceCm:66};
test('sharp lens can crop an image without moving the focal plane, and the visible tip is limited by the shared screen geometry',()=>{
  const result=computeOptics(params),proj=screenProjection(params,result);
  assert.equal(result.isFocusedOnScreen,true);assert.equal(result.imageHeightCm,-20);
  assert.equal(proj.tipCm,-20);assert.equal(proj.visibleTipCm,-OPTICS_SCREEN_HALF_HEIGHT_CM);assert.equal(proj.clipped,true);
  assert.equal(proj.raySeparationCm,0);
  const lower={...params,objectHeightCm:5},r2=computeOptics(lower),p2=screenProjection(lower,r2);
  assert.equal(r2.imageDistanceCm,result.imageDistanceCm);assert.equal(p2.tipCm,-10);assert.equal(p2.clipped,false);
  assert.equal(screenProjection({...params,objectDistanceCm:20},computeOptics({...params,objectDistanceCm:20})),null);
});
test('diagram vertical scale stays physically meaningful for every object distance, even close to focus',()=>{
  for(const h of [340,370,800]) {
    const px=diagramVerticalPixelsPerCm(h);
    assert.ok(px*OPTICS_SCREEN_HALF_HEIGHT_CM<=h*.27+1e-10);
    assert.ok(px>0);
  }
  const source=readFileSync(new URL('../src/labs/optics/OpticsCanvas.tsx',import.meta.url),'utf8');
  assert.match(source,/const pxPerCmY = diagramVerticalPixelsPerCm\(height\)/);
});
test('convert both real grating mark conventions without replacing unknown or unsupported equipment with 100 lines/mm',()=>{
  assert.equal(gratingMarkToDensity(0.01,'period-mm'),100);
  assert.equal(gratingMarkToDensity(100,'lines/mm'),100);
  assert.equal(gratingMarkToDensity(0.008,'period-mm'),125);
  assert.equal(gratingMarkToDensity(0,'period-mm'),null);
  assert.equal(gratingMarkToDensity(NaN,'lines/mm'),null);
  for(const n of [0,49,151,600])assert.equal(isModeledGratingDensity(n),false);
  for(const n of [50,100,125,150])assert.equal(isModeledGratingDensity(n),true);
  const d=gratingMarkToDensity(.008,'period-mm');
  const x=apparentSpectralPositionCm(760,d,50,1);
  const measured=measuredSchoolWavelengthNm({edge:'red',distanceCm:50,linesPerMm:d,order:1,leftCm:-x,rightCm:x});
  assert.ok(Math.abs(measured-760)<1e-10);
  assert.ok(Math.abs(measuredSchoolWavelengthNm({edge:'red',distanceCm:50,linesPerMm:100,order:1,leftCm:-x,rightCm:x})-760)>100);
});
test('new spectrum rows have persistent identities, but old saved readings remain readable',()=>{
  const source=readFileSync(new URL('../src/labs/diffraction/DiffractionLab.tsx',import.meta.url),'utf8');
  assert.match(source,/optional:\['id'\]/);
  assert.match(source,/id:newMeasurementId\(\)/);
  assert.match(source,/data-measurement-id=\{r.id\}/);
});
