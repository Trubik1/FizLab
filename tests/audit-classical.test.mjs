import test from 'node:test';
import assert from 'node:assert/strict';
import { archimedesVectorLengths, computeArchimedesForces } from '../src/physics/archimedes.ts';
import { LEVER_LAB_SETUP, leverLabProgress, leverLabReference } from '../src/physics/lever.ts';
import { snapHookeMass, measuredHookeStiffness, hookeSnapshotStable } from '../src/physics/hooke.ts';
import { completeLabPeriod, startMeasurement, registerCrossing, stopMeasurement } from '../src/physics/pendulumMeasurement.ts';

test('floating cork has two equal visible force arrows using the same scale',()=>{
  const p={liquidDensityKgM3:1000,liquidViscosity:3.2,bodyDensityKgM3:240,bodyVolumeCm3:150,isSuspended:false,targetSubmergedFraction:1};
  const f=computeArchimedesForces(.24,p);
  const arrows=archimedesVectorLengths(f.gravityN,f.buoyancyN,60);
  assert.ok(arrows.gravityPx>50 && Math.abs(arrows.gravityPx-arrows.buoyancyPx)<1e-8);
  const unequal=archimedesVectorLengths(1,.2,65);
  assert.equal(unequal.gravityPx/unequal.buoyancyPx,5);
  assert.equal(archimedesVectorLengths(1,0,40).buoyancyPx,0);
});
test('lever work rejects untouched baseline, duplicate or wrong observations and accepts the full guided work',()=>{
  const start={...LEVER_LAB_SETUP};const equilibrium={...start,l2M:.4};
  const records=[{...start,state:'left'},{...equilibrium,state:'balance'},{...start,l2M:.5,state:'right'}];
  assert.equal(leverLabReference([],start),null);
  assert.equal(leverLabReference([records[1],records[1],records[1]],equilibrium),null);
  assert.equal(leverLabReference(records,{...equilibrium,m1Kg:1}),null);
  assert.equal(leverLabReference(records,start),null);
  assert.ok(Math.abs(leverLabReference(records,equilibrium)-11.772)<1e-9);
});
test('lever step progress follows valid recorded observations and live balance',()=>{
  const start={...LEVER_LAB_SETUP}, equilibrium={...start,l2M:.4}, right={...start,l2M:.5};
  const records=[{...start,state:'left'},{...equilibrium,state:'balance'},{...right,state:'right'}];
  assert.deepEqual(leverLabProgress([],start),[true,false,false]);
  assert.deepEqual(leverLabProgress(records.slice(0,2),equilibrium),[true,false,false]);
  assert.deepEqual(leverLabProgress(records,right),[true,true,false]);
  assert.deepEqual(leverLabProgress(records,equilibrium),[true,true,true]);
  assert.deepEqual(leverLabProgress([records[0],records[1],{...records[2],state:'left'}],equilibrium),[true,false,false]);
  assert.deepEqual(leverLabProgress(records,{...equilibrium,m1Kg:1}),[false,false,false]);
  assert.deepEqual(leverLabProgress([],equilibrium),[true,false,false]);
});
test('Hooke mass controls agree, stiffness comes from three distinct visible readings',()=>{
  assert.equal(snapHookeMass(1),50);assert.equal(snapHookeMass(76),75);assert.equal(snapHookeMass(3000),1200);
  const a={massGrams:200,forceN:1.9619,extensionCm:4.7};const b={massGrams:400,forceN:3.924,extensionCm:9.33};const c={massGrams:600,forceN:5.886,extensionCm:14.01};
  assert.equal(measuredHookeStiffness([a,a,b]),null);
  const expected=(1.96*100/4.7+3.92*100/9.33+5.89*100/14.01)/3;
  assert.ok(Math.abs(measuredHookeStiffness([a,b,c])-expected)<1e-10);
});
test('one period and a manual stop cannot complete the prescribed ten-period measurement',()=>{
  let m=registerCrossing(startMeasurement(),1);m=registerCrossing(m,2.8);
  assert.equal(completeLabPeriod(stopMeasurement(m)),null);
  for(let i=2;i<=10;i++)m=registerCrossing(m,1+i*1.8);
  assert.equal(m.cycles,10);assert.ok(Math.abs(completeLabPeriod(m)-1.8)<1e-9);
});

test('measurement can remain enabled after settling rather than flashing near crossing',()=>{
 const mass=.6,k=42,F=mass*9.81,eq=F*100/k;
 assert.equal(hookeSnapshotStable(F,eq,.02,k,mass),false);
 assert.equal(hookeSnapshotStable(F,eq+.16,.012,k,mass),false);
 assert.equal(hookeSnapshotStable(F,eq+.01,.001,k,mass),true);
});
