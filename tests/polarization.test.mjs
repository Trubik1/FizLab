import test from 'node:test';
import assert from 'node:assert/strict';
import {computePolarization,measurePolarization,measuredMalusRatio} from '../src/physics/polarization.ts';

const near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`);

test('unpolarized source: first ideal linear polarizer halves intensity',()=>{
  for(const i0 of [20,65,100])for(const angle of [0,30,60,90,180]){
    const r=computePolarization(i0,angle);
    near(r.afterPolarizer,i0/2);
    assert.ok(r.afterAnalyzer>=0&&r.afterAnalyzer<=r.afterPolarizer);
    near(r.afterAnalyzer,i0/2*Math.cos(angle*Math.PI/180)**2);
  }
});
test('Malus law: alignment, crossed polarizers and 180 degree periodicity',()=>{
  const at=a=>computePolarization(100,a);
  near(at(0).afterAnalyzer,50);near(at(180).afterAnalyzer,50);
  assert.equal(at(90).afterAnalyzer,0);
  near(at(45).afterAnalyzer,25);near(at(60).afterAnalyzer,12.5);
  near(at(60).relativeToPolarizer,.25);near(at(60).relativeToSource,.125);
  for(let theta=0;theta<=360;theta+=1){
    near(at(theta).afterAnalyzer,at(theta+180).afterAnalyzer);
    near(at(theta).afterAnalyzer,at(-theta).afterAnalyzer);
  }
});
test('answer is based on all three recorded observations with same source',()=>{
  const zero=measurePolarization(100,0),sixty=measurePolarization(100,60),ninety=measurePolarization(100,90);
  assert.equal(zero.i2,50);assert.equal(sixty.i2,12.5);assert.equal(ninety.i2,0);
  assert.equal(measuredMalusRatio([zero,sixty]),null);
  assert.equal(measuredMalusRatio([zero,sixty,measurePolarization(60,90)]),null);
  assert.equal(measuredMalusRatio([zero,sixty,ninety]),.25);
  assert.equal(measuredMalusRatio([measurePolarization(0,0),measurePolarization(0,60),measurePolarization(0,90)]),null);
});
test('sensor quantizes physical intensity, ratio uses actual readings',()=>{
  const x=measurePolarization(65,30);
  assert.equal(x.i0,65);assert.equal(x.i1,32.5);assert.equal(x.i2,24.4);
  const records=[measurePolarization(65,0),measurePolarization(65,60),measurePolarization(65,90)];
  near(measuredMalusRatio(records),8.1/32.5);
});
