import test from 'node:test';
import assert from 'node:assert/strict';
import {projector,norm,dot} from '../src/labs/astronomy/planetarium.ts';
const bounds=[[-1,-1,0],[-1,1,0],[1,-1,0],[1,1,0]];
const frame={width:500,height:430,centerX:250,centerY:215,paddingX:40,paddingY:60};
const approx=(x,y,t=1e-9)=>assert.ok(Math.abs(x-y)<t,`${x} != ${y}`);
test('orthographic orbit view preserves calibrated planar distances and areas',()=>{
  const p=projector({yaw:125,elevation:23,zoom:1,top:true},bounds,frame);
  const a=p.project([0,0,0]),b=p.project([1,0,0]),c=p.project([0,1,0]);
  approx(Math.hypot(a.x-b.x,a.y-b.y),p.pxPerUnit);
  approx(Math.hypot(a.x-c.x,a.y-c.y),p.pxPerUnit);
  approx((b.x-a.x)*(c.x-a.x)+(b.y-a.y)*(c.y-a.y),0,1e-7);
  const area=(v,w)=>Math.abs((v.x-a.x)*(w.y-a.y)-(v.y-a.y)*(w.x-a.x))/2;
  approx(area(b,c),area(p.project([-.5,0,0]),p.project([0,-2,0])),1e-7);
});
test('3D camera has orthonormal basis; perspective depth changes scale',()=>{
  const p=projector({yaw:35,elevation:40,zoom:1,top:false},bounds,frame);
  approx(dot(p.right,p.up),0);approx(dot(p.right,p.forward),0);approx(dot(p.up,p.forward),0);
  approx(Math.hypot(...p.right),1);approx(Math.hypot(...p.up),1);approx(Math.hypot(...p.forward),1);
  const near=p.project(p.forward),far=p.project(p.forward.map(v=>-v));
  assert.ok(near.depth>far.depth);
  assert.ok(near.magnification>far.magnification);
  const v=norm([1,2,3]);approx(Math.hypot(...p.viewVector(v)),1);
});
