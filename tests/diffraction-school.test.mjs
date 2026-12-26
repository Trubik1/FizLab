import assert from 'node:assert/strict';
import test from 'node:test';
import {
  apparentSpectralPositionCm, completedSchoolDistances, measuredSchoolWavelengthNm,
  meanBilateralDisplacementCm, schoolGratingPeriodNm, wavelengthFromSchoolReadingNm,
  SCHOOL_RED_NM, SCHOOL_VIOLET_NM,
} from '../src/physics/diffraction.ts';
const near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<t,`${a} ≠ ${b}`);

test('school apparent diffraction images are symmetric and correctly ordered for each actual ruler setting',()=>{
  near(schoolGratingPeriodNm(100),10000);
  for(const L of [20,30,40,50])for(const N of [50,100,150])for(const k of [1,2]){
    const v=apparentSpectralPositionCm(SCHOOL_VIOLET_NM,N,L,k),r=apparentSpectralPositionCm(SCHOOL_RED_NM,N,L,k);
    assert.ok(v>0&&r>v);
    near(apparentSpectralPositionCm(SCHOOL_RED_NM,N,L,-k),-r);
    near(apparentSpectralPositionCm(SCHOOL_VIOLET_NM,N,L,-k),-v);
    near(apparentSpectralPositionCm(SCHOOL_RED_NM,N,L,0),0);
    near(wavelengthFromSchoolReadingNm(v,L,N,k),SCHOOL_VIOLET_NM);
    near(wavelengthFromSchoolReadingNm(r,L,N,k),SCHOOL_RED_NM);
  }
  const v=apparentSpectralPositionCm(400,100,50,1),r=apparentSpectralPositionCm(760,100,50,1);
  assert.ok(v>2&&v<2.01&&r>3.81&&r<3.82);
  assert.equal(apparentSpectralPositionCm(10000,100,50,1),null);
  assert.equal(apparentSpectralPositionCm(400,100,0,1),null);
});
test('bilateral ruler readings average the signed sides; exact inverse uses actual L and grating period',()=>{
  near(meanBilateralDisplacementCm(-2.0,2.2),2.1);
  const record={edge:'violet',distanceCm:50,linesPerMm:100,order:1,leftCm:-2,rightCm:2};
  near(measuredSchoolWavelengthNm(record),10000*2/Math.hypot(50,2));
  assert.ok(Math.abs(measuredSchoolWavelengthNm(record)-400)<.5);
  assert.equal(measuredSchoolWavelengthNm({...record,leftCm:2}),null);
  assert.equal(wavelengthFromSchoolReadingNm(2,50,100,0),null);
});
test('work requires two different ruler distances and both boundaries at each with matching grating',()=>{
  const row=(edge,L,N=100)=>({edge,distanceCm:L,linesPerMm:N,order:1,leftCm:-2,rightCm:2});
  assert.deepEqual(completedSchoolDistances([row('violet',50),row('red',40)]),[]);
  assert.deepEqual(completedSchoolDistances([row('violet',50),row('red',50,150)]),[]);
  assert.deepEqual(completedSchoolDistances([row('violet',50),row('red',50),row('violet',40)]),[50]);
  assert.deepEqual(completedSchoolDistances([row('violet',50),row('red',50),row('violet',40),row('red',40)]),[50,40]);
});
