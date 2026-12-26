import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeImmersion, computeSubmergedFraction, stepArchimedes } from '../src/physics/archimedes.ts';
import { stepHooke, computeHookeForces } from '../src/physics/hooke.ts';
import { computePendulumMetrics } from '../src/physics/pendulum.ts';
import { computeCollisionOutcome, stepCollision, COLLISION_CART_WIDTH_M } from '../src/physics/collisions.ts';
import { computeIncline, stepIncline } from '../src/physics/incline.ts';
import { computeLever } from '../src/physics/lever.ts';

const approx = (actual, expected, tol=1e-7) => assert.ok(Math.abs(actual-expected)<tol, `${actual} vs ${expected}`);
function arch({ volume=300, body=7800, liquid=1000, suspended=true, target=0.5 }) {
 const p = { liquidDensityKgM3:liquid, liquidViscosity:3.2, bodyDensityKgM3:body, bodyVolumeCm3:volume,
   isSuspended:suspended, targetSubmergedFraction:target };
 let s={yNorm:0.25,velocityNorm:0},r;
 for(let i=0;i<3600;i++){ r=stepArchimedes(s,p,1/60);s=r.nextState }
 approx(computeImmersion(s.yNorm,volume).fraction,computeSubmergedFraction(s.yNorm,r.surfaceYNorm));
 return r;
}
test('Archimedes: prescribed immersion corresponds to actual displaced volume and geometry', ()=>{
 for(const volume of [20,100,150,300,350])for(const target of [0,.25,.5,.75,1]) {
  const r=arch({volume,target});
  approx(r.forces.submergedVolumeCm3, volume*target, 1e-5);
  approx(r.forces.buoyancyN,1000*9.81*volume*target/1e6,1e-5);
 }
});
test('Archimedes: floating bodies balance forces; hanging thread cannot push a floating body',()=>{
 for(const [volume,body,liquid] of [[150,240,1000],[120,7800,13600],[300,650,800],[350,240,13600]]) {
  const r=arch({volume,body,liquid,suspended:false});
  approx(r.forces.submergedVolumeCm3,volume*body/liquid,0.02);
  approx(r.forces.gravityN,r.forces.buoyancyN,0.015);
  const t=arch({volume,body,liquid,suspended:true,target:1});
  approx(t.forces.gravityN,t.forces.buoyancyN,0.001);
  approx(t.forces.dynamometerN,0,0.001);
 }
});
test('Hooke: dynamic extension beyond breaking limit triggers failure even at small hanging mass',()=>{
 const p={massKg:0.25,stiffnessNm:100,damping:0.35,elasticLimitN:8,breakingLimitN:10.8,extremeEnabled:true};
 const state={extensionM:.25*9.81/100+.2,velocityMs:0,isDeformed:false,isBroken:false,plasticOffsetM:0};
 assert.ok(computeHookeForces(state,p).elasticN>10.8);
 const next=stepHooke(state,p,1/60);
 assert.ok(next.justBroken&&next.nextState.isBroken);
 approx(computeHookeForces(next.nextState,p).elasticN,0);
});
test('Hooke: a valid 500 g / 10 N/m equilibrium is 49.05 cm, not clipped by model',()=>{
 const p={massKg:.5,stiffnessNm:10,damping:.35,elasticLimitN:8,breakingLimitN:10.8,extremeEnabled:false};
 const s={extensionM:.4905,velocityMs:0,isDeformed:false,isBroken:false,plasticOffsetM:0};
 const next=stepHooke(s,p,1/60).nextState;
 approx(next.extensionM,.4905);
 approx(computeHookeForces(next,p).elasticN,4.905);
});
test('Pendulum: tension includes radial acceleration at the bottom',()=>{
 const p={lengthM:.5,massKg:.2,damping:0};
 const m=computePendulumMetrics({angleRad:0, angularVelRadS:2, timeS:0},p);
 approx(m.tensionN,.2*9.81+.2*2*2*.5);
});
test('Collision: one exact impact, cart contact preserved after inelastic impact, momentum conserved',()=>{
 for(const restitution of [0,.4,1]){
  const p={m1Kg:1,m2Kg:3,u1Ms:2,u2Ms:-1,restitution};
  let s={x1M:-1.4,x2M:.8,v1Ms:2,v2Ms:-1,collided:false};
  for(let i=0;i<120;i++)s=stepCollision(s,p,1/60);
  assert.ok(s.collided);
  assert.ok(s.x2M-s.x1M>=COLLISION_CART_WIDTH_M-1e-8);
  if(restitution===0)approx(s.x2M-s.x1M,COLLISION_CART_WIDTH_M);
  approx(s.v1Ms+3*s.v2Ms,computeCollisionOutcome(p).pBefore);
 }
 const p={m1Kg:1,m2Kg:1,u1Ms:-2,u2Ms:1,restitution:0};
 assert.equal(stepCollision({x1M:-1.4,x2M:.8,v1Ms:-2,v2Ms:1,collided:false},p,5).collided,false);
});
test('Incline: static friction balances gravity; sliding friction direction follows motion',()=>{
 const p={massKg:1,angleDeg:5,lengthM:2,muStatic:.5,muKinetic:.25,pullForceN:0};
 const metrics=computeIncline(p);
 approx(metrics.actualFrictionN,9.81*Math.sin(5*Math.PI/180));
 approx(metrics.accelerationMs2,0);assert.equal(metrics.isSliding,false);
 for(const sign of [-1,1])approx(computeIncline(p,sign).actualFrictionN,-sign*metrics.kineticFrictionN);
});
test('Incline: preset climbs with zero acceleration, while the stationary block requires static breakaway',()=>{
 const p={massKg:1,angleDeg:30,lengthM:2,muStatic:.35,muKinetic:.25,pullForceN:0};
 p.pullForceN=computeIncline(p).uniformPullN;
 assert.equal(computeIncline(p).isSliding,false);
 let s={distanceM:.3,velocityMs:.5,atEnd:false};
 for(let i=0;i<60;i++)s=stepIncline(s,p,1/60);
 approx(s.distanceM,.8);approx(s.velocityMs,.5);
 // A moving block can come to rest on a shallow plane and then remain stopped.
 const q={...p,angleDeg:5,pullForceN:0};
 s={distanceM:.7,velocityMs:.1,atEnd:false};
 for(let i=0;i<120;i++)s=stepIncline(s,q,1/60);
 approx(s.velocityMs,0); assert.ok(s.distanceM>.7);
});
test('Lever: unbalanced moments cannot equal, worked example balances',()=>{
 const bad=computeLever({m1Kg:1,l1M:1,m2Kg:5,l2M:.4});assert.equal(bad.isBalanced,false);
 const good=computeLever({m1Kg:2,l1M:.6,m2Kg:3,l2M:.4});assert.equal(good.isBalanced,true);
 approx(good.moment1Nm,good.moment2Nm);
});
