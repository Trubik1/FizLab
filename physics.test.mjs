// Node 24+, no browser or test dependencies required.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tracePrism, prismGeometry, MATERIALS } from './src/physics/prism.ts';
import { computeLever } from './src/physics/lever.ts';
import { computePhotoelectric } from './src/physics/photoelectric.ts';

test('Each selectable prism ray exits through the right face and obeys Snell’s law', () => {
  const rad = Math.PI / 180;
  for (const material of Object.keys(MATERIALS)) {
    for (let apex = 42; apex <= 60; apex++) {
      const {slope, half, entry} = prismGeometry(apex);
      for (let incidence = 45; incidence <= 65; incidence++) {
        let previous = Infinity;
        for (let wave = 380; wave <= 780; wave++) {
          const ray = tracePrism(apex, material, wave, incidence);
          assert.ok(ray.y > 55 && ray.y < 335);
          assert.ok(Math.abs(ray.x - 320 - (ray.y - 55)*slope) < 1e-8);
          const inside = Math.atan2(ray.y-entry.y,ray.x-entry.x);
          const outgoing = Math.atan2(ray.endY-ray.y,800-ray.x);
          assert.ok(Math.abs(Math.sin(incidence*rad) - ray.n*Math.sin(half-inside)) < 1e-8);
          assert.ok(Math.abs(Math.sin(half+outgoing) - ray.n*Math.sin(half+inside)) < 1e-8);
          assert.ok(ray.deviationDeg > 0 && ray.deviationDeg < previous);
          previous = ray.deviationDeg;
        }
      }
    }
  }
});

test('Lever balances equal moments and tilts towards the greater one', () => {
  const params = {m1Kg: 1,l1M: 1,m2Kg: 5,l2M: 0.2};
  assert.equal(computeLever(params).targetTiltDeg,0);
  assert.ok(computeLever({...params,m2Kg:20}).targetTiltDeg > 0);
  assert.ok(computeLever({...params,m1Kg:20}).targetTiltDeg < 0);
});

test('Emission and photocurrent are distinct at the stopping voltage', () => {
  const params = {intensityPct:70,wavelengthNm:400,workFunctionEv:2.3,voltageV:1.5};
  const lit = computePhotoelectric(params);
  assert.ok(lit.currentMa > 0);
  const stopped = computePhotoelectric({...params,voltageV:-lit.stoppingVoltageV});
  assert.equal(stopped.hasEmission,true);
  assert.equal(stopped.currentMa,0);
  assert.equal(computePhotoelectric({...params,intensityPct:0}).hasEmission,false);
  assert.equal(computePhotoelectric({...params,wavelengthNm:650}).hasEmission,false);
});
