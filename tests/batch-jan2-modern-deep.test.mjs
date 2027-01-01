import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeEclipse, measuredContact, observedSolarContact } from '../src/physics/eclipses.ts';

test('a contact bracket must straddle the actual disk boundary of the current apparatus',()=>{
  assert.equal(observedSolarContact(.100,.110,.28,.266),null,'both positions are partial');
  assert.equal(observedSolarContact(.552,.560,.28,.266),null,'neither position overlaps');
  assert.equal(observedSolarContact(.544,.548,.23,.266),null,'old radius is not the current apparatus');
  assert.equal(observedSolarContact(.520,.550,.28,.266),null,'too far apart');
  assert.ok(Math.abs(observedSolarContact(.544,.546,.28,.266)-.545)<1e-12,'external tangency counts as no overlap');
  assert.ok(Math.abs(observedSolarContact(.494,.496,.23,.266)-.495)<1e-12,'other radius uses its own contact');
  assert.equal(computeEclipse({phaseDeg:360,offsetDeg:.546,moonRadiusDeg:.28,sunRadiusDeg:.266}).eclipseType,'none');
});

test('invalid numerical readings cannot unlock the contact calculation',()=>{
  for(const [a,b] of [[NaN,.55],[.54,Infinity],[Infinity,Infinity],[-.003,.003],[.54,.54],[.55,.54]]){
    assert.equal(measuredContact(a,b),null);
    assert.equal(observedSolarContact(a,b,.28,.266),null);
  }
});

test('guided apparatus values are independent of separately restored free controls and clock geometry',()=>{
  const read=p=>readFileSync(new URL('../src/labs/'+p,import.meta.url),'utf8');
  assert.match(read('photoelectric/PhotoelectricLab.tsx'),/wavelengthNm=mode==='labwork'\?360:freeWavelengthNm/);
  assert.match(read('photoelectric/PhotoelectricLab.tsx'),/intensityPct=mode==='labwork'\?80:freeIntensityPct/);
  assert.match(read('radioactiveDecay/RadioactiveDecayLab.tsx'),/initialCount=mode==='labwork'\?1024:freeInitialCount/);
  assert.match(read('astronomy/AstronomyLab.tsx'),/starMassSolar=working\?1:freeStarMassSolar/);
  assert.match(read('astronomy/AstronomyLab.tsx'),/isRadialFall=!working&&freeIsRadialFall/);
  assert.match(read('astronomy/AstronomyLab.tsx'),/if\(requestedMeasurement!==resetKey\)setRequestedMeasurement\(''\)/);
});
