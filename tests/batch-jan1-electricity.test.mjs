import test from 'node:test';
import assert from 'node:assert/strict';
import { switchTapGesture } from '../src/labs/electrical/switchTap.ts';
import { advanceGeneratorAngle, evaluateGeneratorAtAngle } from '../src/physics/generator.ts';
import { observedGeneratorPeak } from '../src/physics/electrothermoMeasurements.ts';
import { computeCapacitor } from '../src/physics/capacitor.ts';
import { computeCircuit } from '../src/physics/circuits.ts';

import { generatorRecordSchema, recordGeneratorPeak } from '../src/labs/generator/observations.ts';
import { decodeDraft, encodeDraft } from '../src/utils/savedLabStorage.ts';

test('generator journal loads pre-ID measurements; repeats replace the row with a fresh persistent identity',()=>{
  const raw=JSON.stringify({version:1,data:[{frequency:1,amplitude:1.26}]});
  const legacy=decodeDraft(raw,generatorRecordSchema);
  assert.deepEqual(legacy,[{frequency:1,amplitude:1.26}]);
  const first=recordGeneratorPeak(legacy,2,2.51,1000);
  const second=recordGeneratorPeak(first,2,2.51,1000);
  assert.equal(first[0].id,1000);assert.equal(second[0].id,1001);
  assert.equal(second.length,2);assert.deepEqual(second[1],legacy[0]);
  assert.deepEqual(decodeDraft(encodeDraft(second,generatorRecordSchema),generatorRecordSchema),second);
});

const contact=(clientX=100,clientY=120,extra={})=>({pointerId:1,isPrimary:true,button:0,clientX,clientY,...extra});
test('switches commit on deliberate release only; a scroll, returning drag, secondary press or cancelled contact never changes the experiment',()=>{
  const g=switchTapGesture(),start=contact();
  g.down(start,true);g.move(contact(101,122));assert.equal(g.up(contact(101,122),true),true);
  assert.equal(g.up(start,true),false);
  g.down(start,true);g.move(contact(100,140));g.move(start);assert.equal(g.up(start,true),false);
  g.down(start,true);g.cancel();assert.equal(g.up(start,true),false);
  g.down(start,true);assert.equal(g.up(contact(120,120),true),false);
  g.down(start,true);assert.equal(g.up(start,false),false);
  g.down(start,false);assert.equal(g.up(start,true),false);
  g.down(contact(100,120,{button:2}),true);assert.equal(g.up(start,true),false);
  g.down(start,true);g.down(contact(102,119,{pointerId:2,isPrimary:false}),true);assert.equal(g.up(start,true),false);
});

const generator={turns:100,magneticFieldT:.2,areaCm2:100,frequencyHz:0,resistanceOhm:10,direction:1};
test('stationary rotor retains angle and finite magnetic flux but yields neither period nor measured AC peak',()=>{
  const phase=Math.PI/3;
  assert.equal(advanceGeneratorAngle(phase,generator,12),phase);
  const stop=evaluateGeneratorAtAngle(generator,phase);
  assert.equal(stop.periodS,null);
  assert.ok(Math.abs(stop.fluxMwb-1)<1e-12);
  assert.equal(stop.emfV,0);assert.equal(stop.rmsCurrentA,0);
  assert.equal(observedGeneratorPeak([{time:0,emf:0},{time:4,emf:0}],0),null);
  const run=evaluateGeneratorAtAngle({...generator,frequencyHz:2},phase);
  assert.equal(run.periodS,.5);assert.equal(run.fluxMwb,stop.fluxMwb);assert.ok(run.emfV>0);
});
test('doubling the visible coil area doubles the peak at a fixed frequency, not the period',()=>{
  const at=areaCm2=>evaluateGeneratorAtAngle({...generator,areaCm2,frequencyHz:2},Math.PI/2);
  const small=at(100),big=at(200);
  assert.equal(big.periodS,small.periodS);assert.equal(big.peakEmfV,2*small.peakEmfV);
});

test('open-circuit power and charge/spacing measurements agree with the journal units',()=>{
  const p={emfV:9,internalResistanceOhm:1.5,loadResistanceOhm:4.5};
  const open=computeCircuit({...p,isClosed:false}),closed=computeCircuit({...p,isClosed:true});
  assert.equal(open.terminalVoltageV,9);assert.equal(open.loadPowerW,0);assert.equal(closed.loadPowerW,closed.currentA*closed.terminalVoltageV);
  const gaps=[.5,1,2];
  assert.deepEqual(gaps.map(d=>1/d),[2,1,.5]);
  const readings=gaps.map(gapMm=>computeCapacitor({areaCm2:200,gapMm,epsilonR:1,isConnected:true,sourceVoltageV:12,isolatedChargeNc:0}).chargeNc.toFixed(3));
  assert.deepEqual(readings,['4.250','2.125','1.063']);
});
