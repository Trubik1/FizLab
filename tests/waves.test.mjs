import test from 'node:test';
import assert from 'node:assert/strict';
import {amplitudeAt,combinedAmplitude,heightAt,periodSeconds,TAU,buildField,clampSource,WALL_X} from '../src/labs/waves/wavePhysics.ts';
import {basinLayout,worldToScreen,screenToWorld} from '../src/labs/waves/waveRenderer.ts';
const base={mode:'double',wavelength:18,sources:[{x:44,y:43},{x:44,y:97}],opening:20};
const approx=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
test('two coherent point sources produce exact constructive and destructive path differences',()=>{
  // On the line between sources, Δr = 2(y−70): ±9/2 yields λ/2.
  approx(combinedAmplitude(amplitudeAt(base,44,70)),2);
  approx(combinedAmplitude(amplitudeAt(base,44,74.5)),0);
  approx(combinedAmplitude(amplitudeAt(base,44,79)),2);
  for(const x of [20,80,120,190])for(const y of [10,33,60,99,130]){
    const a=combinedAmplitude(amplitudeAt(base,x,y));
    const dr=Math.hypot(x-44,y-43)-Math.hypot(x-44,y-97);
    approx(a,2*Math.abs(Math.cos(Math.PI*dr/base.wavelength)));
  }
});
test('single wave has the selected physical wavelength and time period',()=>{
  const p={...base,mode:'single'};
  approx(heightAt(amplitudeAt(p,44+18,43),0),1);
  approx(heightAt(amplitudeAt(p,44+9,43),0),-1);
  const c=amplitudeAt(p,76,58);
  const T=periodSeconds(p.wavelength,24);
  approx(heightAt(c,0),heightAt(c,TAU*24/p.wavelength*T));
  assert.equal(T,.75);
});
test('slit diffraction is symmetric and narrow aperture has broad angular pattern',()=>{
  const narrow={...base,mode:'slit',sources:[{x:44,y:70},base.sources[1]],opening:6};
  const wide={...narrow,opening:60};
  for(const p of [narrow,wide]){
    for(const dy of [0,8,24,55]){
      approx(combinedAmplitude(amplitudeAt(p,227,70-dy)),combinedAmplitude(amplitudeAt(p,227,70+dy)));
    }
  }
  const normalized=(p)=>combinedAmplitude(amplitudeAt(p,218,122))/combinedAmplitude(amplitudeAt(p,218,70));
  assert.ok(normalized(narrow)>normalized(wide)*1.25);
  assert.ok(clampSource({x:300,y:-20},'slit').x<WALL_X);
});
test('screen transform retains physical coordinates at desktop and mobile orientations',()=>{
  for(const [w,h,portrait] of [[920,530,false],[356,488,true],[286,392,true]]){
    const l=basinLayout(w,h,portrait);
    for(const p of [{x:44,y:43},{x:210,y:125},{x:0,y:0}]){
      const q=screenToWorld(l,worldToScreen(l,p));approx(q.x,p.x);approx(q.y,p.y);
    }
    const a=worldToScreen(l,{x:10,y:15}),b=worldToScreen(l,{x:28,y:15});
    approx(Math.hypot(a.x-b.x,a.y-b.y),18*l.scale);
  }
});
test('field amplitude and sample slopes are finite over the basin',()=>{
  for(const mode of ['single','double','slit']){
    const g=buildField({...base,mode},64,37);assert.equal(g.real.length,64*37);
    for(let i=0;i<g.real.length;i++){
      assert.ok(Number.isFinite(g.slopeReal[i])&&Number.isFinite(g.slopeImag[i]));
      assert.ok(Math.hypot(g.real[i],g.imag[i])<=g.amplitudeScale+1e-5);
    }
  }
});
