import test from 'node:test';
import assert from 'node:assert/strict';
import { instrumentReading, circuitMeasuredSeries, capacitorReadingPf, gasMeasuredConstant, observedGeneratorPeak, dewCrossing, measuredCycleEfficiency } from '../src/physics/electrothermoMeasurements.ts';
import {computeCircuit} from '../src/physics/circuits.ts';

const row=(rOhm,isClosed=true)=>{
  const m=computeCircuit({emfV:9,internalResistanceOhm:1.5,loadResistanceOhm:rOhm,isClosed});
  return {rOhm,isClosed,currentA:instrumentReading(m.currentA,3),voltageV:instrumentReading(m.terminalVoltageV,3)};
};
test('instrument resolution distinguishes small voltage changes and crowded circuit rows do not complete work',()=>{
  const uniform=[row(10,false),row(84.5),row(85),row(85.5)];
  assert.equal(circuitMeasuredSeries(uniform).distinct,1);
  assert.equal(circuitMeasuredSeries(uniform).reference,null);
  assert.equal(new Set(uniform.map(r=>r.voltageV)).size,4);
  const result=circuitMeasuredSeries([row(10,false),row(3),row(10),row(25)]);
  assert.equal(result.distinct,3);
  assert.ok(Math.abs(result.reference-1.5)<.004);
  assert.equal(circuitMeasuredSeries([row(3),row(10),row(25)]).reference,null);
});
test('capacitance and gas answer references derived from displayed measurements, not hidden exact model',()=>{
  const cap=[{gapMm:.5,voltage:12,charge:4.25},{gapMm:1,voltage:12,charge:2.126},{gapMm:2,voltage:12,charge:1.063}];
  assert.equal(capacitorReadingPf(cap),1000*1.063/12);
  assert.equal(capacitorReadingPf(cap.slice(0,2)),null);
  const gas=[{vL:.5,pKpa:199.5},{vL:1,pKpa:99.8},{vL:1.5,pKpa:66.5}];
  assert.equal(gasMeasuredConstant(gas),(99.75+99.8+99.75)/3);
  assert.equal(gasMeasuredConstant([gas[0],gas[0],gas[1]]),null);
});
test('peak detector requires a full observed period, never returns analytical amplitude from frequency alone',()=>{
  const samples=Array.from({length:101},(_,i)=>({time:i*.01,emf:1.256*Math.sin(i*.01*2*Math.PI)}));
  assert.equal(observedGeneratorPeak(samples.slice(0,50),1),null);
  assert.equal(observedGeneratorPeak(samples,1),1.26);
  assert.equal(observedGeneratorPeak(samples,0),null);
});
test('only an adjacent cooling transition can produce a dew reading',()=>{
  assert.equal(dewCrossing(25,10,false,true),null);
  assert.equal(dewCrossing(16.5,16,true,true),null);
  assert.equal(dewCrossing(16.5,17,true,false),null);
  assert.deepEqual(dewCrossing(17,16.5,false,true),{dryC:17,wetC:16.5});
});
test('heat engine efficiency requires four unique measured corner states',()=>{
 const rows=[{number:1,p:100,v:1},{number:2,p:200,v:1},{number:3,p:200,v:2},{number:4,p:100,v:2}];
 assert.equal(measuredCycleEfficiency(rows.slice(0,3)),null);
 assert.equal(measuredCycleEfficiency([...rows.slice(0,3),rows[0]]),null);
 assert.equal(measuredCycleEfficiency(rows),10000/650);
});
