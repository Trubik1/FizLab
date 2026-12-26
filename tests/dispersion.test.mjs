import test from 'node:test';
import assert from 'node:assert/strict';
import {refractiveIndex,tracePrism,prismGeometry,screenForRays,DISPERSION_LINES,angularSpread,RED_NM,VIOLET_NM,dot2,sub2} from '../src/physics/dispersion.ts';
const rad=d=>d*Math.PI/180;
const approx=(x,y,t=1e-8)=>assert.ok(Math.abs(x-y)<t,`${x} != ${y}`);
test('Sellmeier glass indices match manufacturer spectral line values',()=>{
 approx(refractiveIndex('BK7',656.3),1.51432,0.00002);
 approx(refractiveIndex('BK7',480),1.52283,.00002);
 approx(refractiveIndex('F2',480),1.63310,.00003);
 assert.ok(refractiveIndex('BK7',405)>refractiveIndex('BK7',650));
 assert.ok(refractiveIndex('F2',405)>refractiveIndex('F2',650));
});
test('all UI angle combinations obey Snell, ray geometry and critical angle',()=>{
 for(const glass of ['BK7','F2'])for(let A=40;A<=65;A++)for(let i=0;i<=80;i++)for(const wavelength of [405,550,650]){
   const p={glass,apexDeg:A,incidenceDeg:i},r=tracePrism(p,wavelength);
   approx(Math.sin(rad(i)),r.n*Math.sin(rad(r.r1Deg)));
   approx(r.r1Deg+r.r2Deg,A);
   assert.notEqual(r.status,'other-face');
   const g=prismGeometry(A);
   // each hit belongs to the actual exit segment (not an extrapolation)
   approx(r.exitPoint.x,g.right.x*(1-r.exitPoint.y));
   assert.ok(r.exitPoint.y>=0 && r.exitPoint.y<=1);
   if(r.status==='tir'){
     assert.ok(Math.abs(r.n*Math.sin(rad(r.r2Deg)))>1);
     assert.equal(r.emergentDirection,null);assert.equal(r.deviationDeg,null);
     assert.ok(r.reflectedUntil);
     approx(dot2(r.internalDirection,g.exitNormal),-dot2(r.reflectedDirection,g.exitNormal));
   }else{
     approx(r.n*Math.sin(rad(r.r2Deg)),Math.sin(rad(r.exitAngleDeg)));
     approx(r.deviationDeg,i+r.exitAngleDeg-A);
     const actual=Math.atan2(r.incidentDirection.y,r.incidentDirection.x)-Math.atan2(r.emergentDirection.y,r.emergentDirection.x);
     approx(actual,rad(r.deviationDeg));
   }
 }
});
test('violet deviates further than red; flint has greater dispersion; mixed and full TIR are explicit',()=>{
 const p={glass:'BK7',apexDeg:60,incidenceDeg:50};
 const red=tracePrism(p,RED_NM),violet=tracePrism(p,VIOLET_NM);
 assert.ok(violet.deviationDeg>red.deviationDeg);
 approx(angularSpread(red,violet),1.377,0.015);
 assert.ok(angularSpread(tracePrism({...p,glass:'F2'},RED_NM),tracePrism({...p,glass:'F2'},VIOLET_NM))>angularSpread(red,violet));
 assert.equal(tracePrism({...p,incidenceDeg:30},RED_NM).status,'transmitted');
 assert.equal(tracePrism({...p,incidenceDeg:30},VIOLET_NM).status,'tir');
 assert.equal(screenForRays(DISPERSION_LINES.map(w=>tracePrism({...p,incidenceDeg:20},w)),2.6),null);
});
test('screen hits are true ray-plane intersections and receiver center follows reference ray',()=>{
 const rays=DISPERSION_LINES.map(w=>tracePrism({glass:'BK7',apexDeg:60,incidenceDeg:50},w));
 const s=screenForRays(rays,2.6);
 assert.ok(s);assert.equal(s.hits.length,rays.length);
 for(const hit of s.hits){
   approx(dot2(sub2(hit.point,s.center),s.normal),0);
   const v=sub2(hit.point,hit.ray.exitPoint),d=hit.ray.emergentDirection;
   approx(v.x*d.y-v.y*d.x,0);
   assert.ok(dot2(v,d)>0);
   assert.equal(hit.onScreen,Math.abs(hit.lateral)<=s.halfWidth);
 }
});
