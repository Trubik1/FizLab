import test from 'node:test';
import assert from 'node:assert/strict';
import { measureInterference, classifyReading, challengeKey, recordFinding, completedFindings, moveProbe, START_PROBE } from '../src/labs/waves/waveChallenge.ts';
import { basinLayout, nextSurfaceTier, surfaceResolution, screenToProbe, worldToScreen } from '../src/labs/waves/waveRenderer.ts';
const p={mode:'double',wavelength:18,sources:[{x:44,y:43},{x:44,y:97}],opening:20};
test('near-node and antinode readings qualify from distinct points, intermediate guesses do not',()=>{
 const a=measureInterference(p,{x:44,y:70}),b=measureInterference(p,{x:44,y:74.5}),other=measureInterference(p,{x:44,y:72.25});
 assert.equal(classifyReading(a),'enhancement');assert.equal(classifyReading(b),'cancellation');assert.equal(classifyReading(other),null);
 assert.ok(Math.abs(a.amplitude-2)<1e-10);assert.ok(b.amplitude<1e-10);assert.ok(Math.abs(b.delta-9)<1e-10);
 const first=recordFinding({},a);
 assert.equal(completedFindings(first),false);
 assert.equal(completedFindings(recordFinding(first,a)),false);
 assert.strictEqual(recordFinding(first,other),first);
 assert.equal(completedFindings(recordFinding(first,b)),true);
 assert.equal(measureInterference({...p,mode:'slit'},a.point),null);
 assert.equal(measureInterference(p,{x:-1,y:15}),null);
});
test('settings invalidate attempts (wavelength, speed, source moves and mode)',()=>{
 const key=challengeKey(p,24);
 assert.notEqual(challengeKey({...p,wavelength:20},24),key);
 assert.notEqual(challengeKey(p,30),key);
 assert.notEqual(challengeKey({...p,sources:[{x:45,y:43},p.sources[1]]},24),key);
 assert.notEqual(challengeKey({...p,mode:'single'},24),key);
});
test('probe keyboard follows screen axes and is constrained to water in either orientation',()=>{
 assert.deepEqual(moveProbe(null,'ArrowRight',true,1),{x:START_PROBE.x,y:START_PROBE.y+1});
 assert.deepEqual(moveProbe(null,'ArrowRight',false,5),{x:START_PROBE.x+5,y:START_PROBE.y});
 assert.deepEqual(moveProbe({x:239,y:139},'ArrowDown',true,5),{x:240,y:139});
 assert.deepEqual(moveProbe({x:0,y:0},'ArrowLeft',true,5),{x:0,y:0});
});
test('adaptive surface keeps desktop detail on fast frames and lowers sustained slow raster',()=>{
 const l=basinLayout(1000,600,false),mobile=basinLayout(356,488,true);
 assert.equal(nextSurfaceTier(0,7,500,500),0);
 assert.equal(nextSurfaceTier(0,8,400,320),1);
 assert.equal(nextSurfaceTier(1,30,480,100),1);
 assert.equal(nextSurfaceTier(1,90,1440,500),0);
 assert.equal(nextSurfaceTier(4,8,400,320),4);
 assert.ok(surfaceResolution(p,l,2,false,0)>=900);
 assert.ok(surfaceResolution(p,mobile,1.5,false,0)<=460);
 assert.ok(surfaceResolution(p,l,2,false,2)<surfaceResolution(p,l,2,false,0)*.6);
 assert.ok(surfaceResolution({...p,wavelength:8},mobile,1.5,false,4)>=120);
});

test('captured probe drags follow both physical axes and remain inside basin at edges',()=>{
 for(const portrait of [false,true]){
  const l=basinLayout(portrait?320:820,portrait?365:480,portrait);
  const point={x:82.37,y:111.26};
  assert.deepEqual(screenToProbe(l,worldToScreen(l,point)),{x:82.4,y:111.3});
  assert.deepEqual(screenToProbe(l,worldToScreen(l,{x:-20,y:190})),{x:0,y:140});
  assert.deepEqual(screenToProbe(l,worldToScreen(l,{x:260,y:-10})),{x:240,y:0});
 }
});
