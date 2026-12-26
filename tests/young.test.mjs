import test from 'node:test';
import assert from 'node:assert/strict';
import { computeYoung, youngIntensity, youngBrightPeak, youngOrderPositionMm, estimateYoungWavelengthNm } from '../src/physics/young.ts';
const approx=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,`${a} ≈ ${b}`);
test('Young model central maximum, dark half-orders, symmetry, finite-slit envelope and exact order angle',()=>{
  for(const wavelengthNm of [380,532,700])for(const separationMm of [.15,.25,.50])for(const distanceM of [.5,1.2,2]){
    const p={wavelengthNm,separationMm,distanceM},r=computeYoung(p);
    approx(r.spacingMm,wavelengthNm*distanceM/separationMm/1000);
    approx(youngIntensity(p,0),1);
    approx(youngIntensity(p,youngOrderPositionMm(p,.5)),0);
    approx(youngIntensity(p,youngOrderPositionMm(p,-1.5)),0);
    approx(youngIntensity(p,r.envelopeFirstMinimumMm),0);
    for(const x of [.3,1,7,20,30])approx(youngIntensity(p,x),youngIntensity(p,-x));
    for(const order of [-3,-1,1,3]){
      const x=youngOrderPositionMm(p,order);
      const rad=Math.atan(x/1000/distanceM);
      approx(Math.sin(rad),order*wavelengthNm*1e-6/separationMm);
      const peak=youngBrightPeak(p,order);
      assert.ok(peak.intensity>=youngIntensity(p,x)-1e-10);
      assert.ok(peak.xMm>=youngOrderPositionMm(p,order-.5)&&peak.xMm<=youngOrderPositionMm(p,order+.5));
      assert.ok(youngIntensity(p,peak.xMm-.001)<=peak.intensity+1e-8&&youngIntensity(p,peak.xMm+.001)<=peak.intensity+1e-8);
    }
  }
});
test('period scales with lambda and L, inversely with slit separation',()=>{
  const p={wavelengthNm:450,separationMm:.20,distanceM:.8};
  const d=computeYoung(p).spacingMm;
  approx(computeYoung({...p,wavelengthNm:675}).spacingMm,1.5*d);
  approx(computeYoung({...p,distanceM:1.6}).spacingMm,2*d);
  approx(computeYoung({...p,separationMm:.4}).spacingMm,.5*d);
});
test('unknown wavelength can be recovered from rounded observed bright peaks several periods apart',()=>{
  const p={wavelengthNm:546.1,separationMm:.25,distanceM:1.2};
  const a={order:-2,xMm:Number(youngBrightPeak(p,-2).xMm.toFixed(2))};
  const b={order:2,xMm:Number(youngBrightPeak(p,2).xMm.toFixed(2))};
  assert.ok(Math.abs(estimateYoungWavelengthNm(a,b,p.separationMm,p.distanceM)-p.wavelengthNm)/p.wavelengthNm<.02);
  assert.equal(estimateYoungWavelengthNm(a,a,p.separationMm,p.distanceM),null);
});
