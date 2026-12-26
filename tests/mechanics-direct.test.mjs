import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armFromScreenX, snapLeverArm, weightHandle, LEVER_ARMS } from '../src/labs/lever/leverDrag.ts';
import { PerspectiveCamera, bounds3 } from '../src/labs/quantumScene3d.ts';
import { computeLever } from '../src/physics/lever.ts';
import { stepHooke, computeHookeForces } from '../src/physics/hooke.ts';

// The screen positions are reprojected from the current viewpoint and actual hanging
// weight geometry — a straight px/m assumption would fail in the spatial view.
test('Lever: each projected graduation selects its exact arm at both camera angles, both sides, 320/390/900px and any tilt', () => {
 for (const width of [280,320,390,900]) for (const turn of [0,-.63]) for (const tilt of [-18,0,18]) {
  const yaw=.29+turn, a=-tilt*Math.PI/180;
  const cam=new PerspectiveCamera([4.8*Math.sin(yaw),3.05,4.8*Math.cos(yaw)],[0,1.0,0],{x:10,y:42,w:width-20,h:370-65},bounds3([-1.24,-.17,-.40],[1.24,1.97,.40]));
  for(const side of ['left','right']) for(const m of [.5,5]) {
   const sign=side==='left'?-1:1, wt=.18+.029*m;
   const centerAtArm=arm=>cam.project([sign*arm*Math.cos(a)+.07*Math.sin(a),1.52+sign*arm*Math.sin(a)-.07*Math.cos(a)-.22-wt*.5,0]);
   const center=centerAtArm(.6);
   const handle=weightHandle(side,center,[{x:center.x-10,y:center.y-8},{x:center.x+10,y:center.y+8}],centerAtArm);
   for(const arm of LEVER_ARMS)assert.equal(armFromScreenX(handle,centerAtArm(arm).x),arm);
   assert.equal(armFromScreenX(handle,centerAtArm(.2).x-sign*1000),.2);
   assert.equal(armFromScreenX(handle,centerAtArm(1).x+sign*1000),1);
   assert.ok(handle.bounds.right-handle.bounds.left>=43.999 && handle.bounds.bottom-handle.bounds.top>=43.999);
  }
 }
});
test('Lever: snapping uses only allowed arm values; a position change updates the moment, but not the mass',()=>{
 for(const value of [-1,.17,.25,.49,1.4])assert.ok(LEVER_ARMS.includes(snapLeverArm(value)));
 const a=computeLever({m1Kg:1,l1M:1,m2Kg:5,l2M:.2});
 const b=computeLever({m1Kg:1,l1M:snapLeverArm(.61),m2Kg:5,l2M:snapLeverArm(.79)});
 assert.equal(a.supportReactionN,b.supportReactionN);
 assert.equal(b.moment1Nm,9.81*.6);assert.equal(b.moment2Nm,5*9.81*.8);assert.ok(!b.isBalanced);
});
test('Hooke: held spring reaches its material limit at zero elapsed time, release uses unchanged mass and spring dynamics',()=>{
 const p={massKg:.25,stiffnessNm:35,damping:.35,elasticLimitN:8,breakingLimitN:10.8,extremeEnabled:true};
 const state={extensionM:.18,velocityMs:0,isDeformed:false,isBroken:false,plasticOffsetM:0};
 const held=stepHooke(state,p,0);assert.equal(held.nextState.extensionM,state.extensionM);
 assert.equal(held.nextState.velocityMs,0);assert.ok(!held.justBroken);
 const released=stepHooke(held.nextState,p,1/60).nextState;
 assert.ok(released.extensionM<state.extensionM && released.velocityMs<0);
 assert.equal(computeHookeForces(released,p).gravityN,.25*9.81);
 const broken=stepHooke({...state,extensionM:10.81/35},p,0);
 assert.ok(broken.justBroken&&broken.nextState.isBroken);
});
