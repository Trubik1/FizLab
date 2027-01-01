import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computePhotoelectric } from '../src/physics/photoelectric.ts';
import { computeHydrogenTransition, prominentBalmerLines } from '../src/physics/spectra.ts';
import { decayConstant, expectedRemaining, expectedActivity, generateDecayTimes } from '../src/physics/radioactiveDecay.ts';
import { computeOrbitSummary, evaluateKeplerOrbit } from '../src/physics/astronomy.ts';
import { computeEclipse } from '../src/physics/eclipses.ts';

const approx = (actual, expected, tol = 1e-8) => assert.ok(Math.abs(actual - expected) <= tol, `${actual} != ${expected}`);

test('photoelectric energy, cutoff, collection fraction and source switch', () => {
  const p = { wavelengthNm: 400, workFunctionEv: 2.3, intensityPct: 80, voltageV: -.4 };
  const r = computePhotoelectric(p);
  approx(r.maxKineticEv, .799605);
  approx(r.frequencyThz, 749.481145);
  assert.ok(r.currentMa > 0 && r.collectionFraction > 0 && r.collectionFraction < 1);
  approx(r.currentMa, 9.6 * r.collectionFraction);
  const cutoff = computePhotoelectric({...p, voltageV: -.8});
  assert.equal(cutoff.currentMa, 0);
  assert.equal(cutoff.collectionFraction, 0);
  const saturated = computePhotoelectric({...p, voltageV: 5});
  approx(saturated.currentMa, 9.6);
  assert.equal(saturated.collectionFraction, 1);
  assert.equal(computePhotoelectric({...p, intensityPct: 0}).hasEmission, false);
  assert.equal(computePhotoelectric({...p, wavelengthNm: 650}).hasEmission, false);
});

test('all hydrogen series are named by lower level; upward transitions absorb', () => {
  const names = ['Лаймана', 'Бальмера', 'Пашена', 'Брэккета', 'Пфунда'];
  for(let n=2;n<=6;n++) for(let m=1;m<n;m++) {
    const down = computeHydrogenTransition(n,m), up = computeHydrogenTransition(m,n);
    assert.ok(down.seriesName.includes(names[m-1]));
    assert.equal(down.seriesName, up.seriesName);
    assert.equal(down.process, 'emission');
    assert.equal(up.process, 'absorption');
    approx(down.wavelengthNm, up.wavelengthNm);
    approx(down.wavelengthNm, 1239.842 / (13.6 * (1/m**2 - 1/n**2)));
  }
  assert.equal(computeHydrogenTransition(3,3).process, 'none');
});

test('radioactive decay is reproducible and mean remaining at half-life is N0/2', () => {
  approx(decayConstant(4), Math.LN2/4);
  approx(expectedRemaining(1024,4,4),512);
  approx(expectedActivity(1024,4,4),512*Math.LN2/4);
  const first = generateDecayTimes(1024,4,42);
  assert.deepEqual(first, generateDecayTimes(1024,4,42));
  let sum = 0;
  for (let i=1;i<=128;i++) sum += generateDecayTimes(4096,4,i).filter(x => x>4).length;
  approx(sum/128,2048,10);
});

test('Kepler period, orbital radius and angular momentum over UI ranges', () => {
  for(const e of [0,.017,.6,.85,.9]) for(const a of [.2,1,1.6,2.5,3]) for(const M of [.5,1,3]) {
    const p={starMassSolar:M,semiMajorAu:a,eccentricity:e}, s=computeOrbitSummary(p), T=s.periodYears;
    approx(T*T,a**3/M);
    approx(evaluateKeplerOrbit(p,0).rAu,a*(1-e));
    approx(evaluateKeplerOrbit(p,T/2).rAu,a*(1+e));
    for(let j=0;j<64;j++) {
      const r=evaluateKeplerOrbit(p,T*j/64);
      approx(r.speedAuYr**2,s.mu*(2/r.rAu-1/a),1e-7);
      approx(.5*(r.xAu*r.vyAuYr-r.yAu*r.vxAuYr),s.arealVelocityAu2Yr,1e-9);
    }
  }
});

test('solar overlap uses BOTH phase and transverse offset; period wrap is continuous', () => {
  const p = { phaseDeg: 0, moonRadiusDeg: .28, sunRadiusDeg: .266, offsetDeg: 0 };
  assert.equal(computeEclipse(p).eclipseType,'total');
  assert.equal(computeEclipse({...p,moonRadiusDeg:.24}).eclipseType,'annular');
  assert.equal(computeEclipse({...p,phaseDeg:15}).eclipseType,'none');
  assert.equal(computeEclipse({...p,phaseDeg:.54}).eclipseType,'partial');
  assert.equal(computeEclipse({...p,phaseDeg:.56}).eclipseType,'none');
  assert.equal(computeEclipse({...p,offsetDeg:.4,phaseDeg:.4}).eclipseType,'none');
  assert.equal(computeEclipse({...p,offsetDeg:.54}).eclipseType,'partial');
  assert.equal(computeEclipse({...p,offsetDeg:.56}).eclipseType,'none');
  assert.equal(computeEclipse({...p,phaseDeg:359.99}).eclipseType,'total');
  approx(computeEclipse({...p,phaseDeg:90}).illuminatedFraction,.5);
  approx(computeEclipse({...p,phaseDeg:180}).illuminatedFraction,1);
});

test('school hydrogen lamp preview uses four computed prominent visible Balmer lines',()=>{
 const lines=prominentBalmerLines();
 assert.deepEqual(lines.map(l=>l.nUpper),[6,5,4,3]);
 assert.ok(lines.every(l=>l.nLower===2 && l.process==='emission'));
 for(const [i,nm] of [410,434,486,656].entries()) approx(lines[i].wavelengthNm,nm,1);
});
