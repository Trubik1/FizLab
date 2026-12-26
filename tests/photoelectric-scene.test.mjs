import test from 'node:test';
import assert from 'node:assert/strict';
import { computePhotoelectric } from '../src/physics/photoelectric.ts';
import { electronPoints } from '../src/labs/photoelectric/photoelectronMotion.ts';

test('photoelectric scene emits no electrons without illumination or threshold energy',()=>{
  for(const p of [
    {wavelengthNm:650,workFunctionEv:2.3,intensityPct:100,voltageV:6},
    {wavelengthNm:300,workFunctionEv:2.3,intensityPct:0,voltageV:6}
  ]) assert.deepEqual(electronPoints(p,computePhotoelectric(p),.31),[]);
});
test('retarding field trajectories obey the energy barrier and never touch anode when measured current is zero',()=>{
  for(let wavelengthNm=200;wavelengthNm<=750;wavelengthNm+=50)
  for(let voltageV=-6;voltageV<=6;voltageV+=.25){
    const p={wavelengthNm,workFunctionEv:2.3,intensityPct:70,voltageV};
    const r=computePhotoelectric(p);
    for(let step=0;step<20;step++){
      const particles=electronPoints(p,r,step/20);
      assert.ok(particles.every(q=>Number.isFinite(q.x+q.y+q.z)&&Math.hypot(q.y-.05,q.z)<=.611));
      if(r.currentMa===0){
        assert.ok(particles.every(q=>!q.reachesAnode&&q.x<1.14));
        if(voltageV<0)assert.ok(particles.every(q=>(q.x+1.16)/2.30<=Math.min(1,r.maxKineticEv/(-voltageV))+1e-9));
      }else{
        assert.ok(particles.some(q=>q.reachesAnode));
        assert.ok(particles.filter(q=>q.reachesAnode).every(q=>Math.hypot(q.y-.05,q.z)<.39));
      }
    }
  }
});
