import test from 'node:test';
import assert from 'node:assert/strict';
import {computeOptics, meanMeasuredFocus} from '../src/physics/optics.ts';
import {evaluateKeplerOrbit, computeOrbitSummary, observedMarkerCrossing} from '../src/physics/astronomy.ts';
import {observedStoppingVoltage} from '../src/physics/photoelectric.ts';
import {measuredContact, computeEclipse} from '../src/physics/eclipses.ts';
import {generateDecayTimes} from '../src/physics/radioactiveDecay.ts';
import {evaluateAnswer} from '../src/physics/answerValidation.ts';

test('accepted focus readings are assessed by their own table, even when systematic deviation exceeds 6%',()=>{
 const rows=[{dCm:130,bCm:24},{dCm:140,bCm:23.7},{dCm:150,bCm:23.4}];
 for(const row of rows)assert.ok(computeOptics({lensType:'converging',focalLengthAbsCm:22,objectHeightCm:5,objectDistanceCm:row.dCm,screenDistanceCm:row.bCm}).isFocusedOnScreen);
 const measured=meanMeasuredFocus(rows);
 assert.ok(Math.abs(measured-20.256913)<1e-5);
 assert.equal(evaluateAnswer('20,26',measured,{absolute:.15}).status,'ok');
 assert.notEqual(evaluateAnswer('22',measured,{absolute:.15}).status,'ok');
 assert.equal(meanMeasuredFocus([rows[0],rows[0],rows[1]]),null);
});
test('positive-x marker clock observes the trajectory; not apocentre or stationary samples',()=>{
 assert.equal(observedMarkerCrossing({xAu:-1,yAu:-1,timeYears:1},{xAu:-1,yAu:1,timeYears:2}),null);
 assert.equal(observedMarkerCrossing({xAu:1,yAu:1,timeYears:1},{xAu:1,yAu:-1,timeYears:2}),null);
 assert.equal(observedMarkerCrossing({xAu:1,yAu:0,timeYears:0},{xAu:1,yAu:0,timeYears:1}),null);
 for(const a of [.2,1,1.6,2])for(const e of [0,.6,.9]){
   const p={semiMajorAu:a,eccentricity:e,starMassSolar:1},T=computeOrbitSummary(p).periodYears;
   let prev={...evaluateKeplerOrbit(p,0),timeYears:0},observed=null;
   const dt=T/741.3;
   for(let j=1;j<=750;j++){
     const t=j*dt,next={...evaluateKeplerOrbit(p,t),timeYears:t};
     const crossing=observedMarkerCrossing(prev,next);
     if(crossing!==null){observed=crossing;break;}
     prev=next;
   }
   assert.ok(observed!==null&&Math.abs(observed-T)<T*.001,`a=${a} e=${e} T=${T} measured=${observed}`);
 }
});
test('eclipse measurement only resolves a close ordered bracket',()=>{
 const p={phaseDeg:0,moonRadiusDeg:.28,sunRadiusDeg:.266,offsetDeg:.544};
 assert.equal(computeEclipse(p).eclipseType,'partial');
 assert.equal(computeEclipse({...p,offsetDeg:.548}).eclipseType,'none');
 assert.equal(measuredContact(.3,.6),null);
 assert.equal(measuredContact(.548,.544),null);
 assert.equal(measuredContact(null,.548),null);
 assert.ok(Math.abs(measuredContact(.544,.548)-.546)<1e-10);
});
test('photoelectric midpoint is measured with adjacent visible current readings',()=>{
 assert.equal(observedStoppingVoltage([{voltageV:-2,currentMa:0},{voltageV:-1,currentMa:1}]),null);
 assert.ok(Math.abs(observedStoppingVoltage([{voltageV:-1.1,currentMa:0},{voltageV:-1,currentMa:.11}])-1.05)<1e-10);
});
test('a valid sample half-time can differ from theoretical median by over 10 percent',()=>{
 const t=[...generateDecayTimes(1024,6,95)].sort((a,b)=>a-b)[511];
 const displayed=Math.ceil(t*10)/10;
 assert.equal(evaluateAnswer(String(displayed),displayed,{absolute:.15}).status,'ok');
 assert.notEqual(evaluateAnswer(String(displayed),6,{relativePercent:10}).status,'ok');
});
