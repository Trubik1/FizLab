import test from 'node:test';
import assert from 'node:assert/strict';
import { generatorAcquisitionKey, evaluateGeneratorAtAngle } from '../src/physics/generator.ts';
import { observedGeneratorPeak } from '../src/physics/electrothermoMeasurements.ts';
import { switchTapGesture } from '../src/labs/electrical/switchTap.ts';

test('generator acquisition identity follows restored frequency and mode even when no local reset callback ran',()=>{
 const key=(mode,f,rev=0)=>generatorAcquisitionKey(mode,f,rev);
 assert.notEqual(key('labwork',1),key('labwork',2));
 assert.notEqual(key('labwork',2),key('labwork',2,1));
 assert.notEqual(key('labwork',2),key('free',2));
 // A free experiment intentionally displays the actual changing waveform;
 // reversing or changing frequency does not reset its whole history.
 assert.equal(key('free',1),key('free',2));
 assert.notEqual(key('labwork',0),key('labwork',.5));
});

test('each new acquisition obtains a peak after a complete period of its own frequency, including boundary values',()=>{
 const params={turns:100,magneticFieldT:.2,areaCm2:100,frequencyHz:1,resistanceOhm:10,direction:1};
 for(const f of [.5,1,1.5,2,5]){
   const n=Math.ceil(1/f/.01);
   const p={...params,frequencyHz:f};
   const samples=Array.from({length:n+1},(_,i)=>({time:i*.01,emf:evaluateGeneratorAtAngle(p,2*Math.PI*f*i*.01).emfV}));
   assert.equal(observedGeneratorPeak(samples.slice(0,-1),f),null);
   const reported=observedGeneratorPeak(samples,f),expected=evaluateGeneratorAtAngle(p,Math.PI/2).peakEmfV;
   assert.ok(Math.abs(reported-expected)<.012);
 }
 assert.equal(observedGeneratorPeak([{time:0,emf:0},{time:10,emf:10}],0),null);
});

test('cancelling an apparatus contact invalidates its delayed release without blocking a new valid tap',()=>{
 const gesture=switchTapGesture(),contact={pointerId:1,isPrimary:true,button:0,clientX:40,clientY:20};
 gesture.down(contact,true);
 gesture.cancel();
 assert.equal(gesture.up(contact,true),false);
 gesture.down(contact,true);
 assert.equal(gesture.up(contact,true),true);
 assert.equal(gesture.up(contact,true),false);
});
