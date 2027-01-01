import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archimedesReadingSettled, computeArchimedesForces, computeImmersion, stepArchimedes } from '../src/physics/archimedes.ts';
import { gripPendulum, draggedPendulumAngle } from '../src/labs/pendulum/pendulumDrag.ts';
import { MAX_RELEASE_ANGLE_DEG } from '../src/physics/pendulumMeasurement.ts';

const cork = {
  bodyDensityKgM3: 240, bodyVolumeCm3: 150, liquidDensityKgM3: 1000,
  liquidViscosity: 3.2, isSuspended: false, targetSubmergedFraction: 1,
};
function canRecord(state, params) {
  const { fraction } = computeImmersion(state.yNorm, params.bodyVolumeCm3);
  return archimedesReadingSettled(state, params, computeArchimedesForces(fraction, params));
}

test('free Archimedes experiment: release in air, fully submerged bob at a turning point, and fast equilibrium crossing cannot be recorded as settled', () => {
  for (const yNorm of [.24, .78]) assert.equal(canRecord({ yNorm, velocityNorm: 0 }, cork), false);
  const iron = { ...cork, bodyDensityKgM3: 7800 };
  assert.equal(canRecord({ yNorm: .24, velocityNorm: 0 }, iron), false);
  const equilibriumCenter = .65 - .17 + .24 * (.34 - 150 * .35 / 400);
  assert.equal(canRecord({ yNorm: equilibriumCenter, velocityNorm: .1 }, cork), false);
  assert.equal(canRecord({ yNorm: equilibriumCenter, velocityNorm: 0 }, cork), true);
});

test('real numerical runs still unlock the journal for flotation, a dense body on the bottom, neutral buoyancy and a taut or slack suspension', () => {
  for (const params of [cork, { ...cork, bodyDensityKgM3: 7800 }, { ...cork, bodyDensityKgM3: 1000 },
    { ...cork, isSuspended: true }, { ...cork, isSuspended: true, targetSubmergedFraction: .1 }]) {
    let state = { yNorm: .24, velocityNorm: 0 };
    for (let i = 0; i < 3600; i++) state = stepArchimedes(state, params, 1 / 60).nextState;
    assert.equal(canRecord(state, params), true, JSON.stringify(params));
  }
});

test('pendulum: grabbing off-centre from either side does not jump, and drag follows the expected direction and release limits', () => {
  const pivot = { x: 180, y: 65 };
  const limit = MAX_RELEASE_ANGLE_DEG * Math.PI / 180;
  for (const radius of [78, 160, 288]) for (const deg of [-55, -17, 0, 24, 55]) {
    const a = deg * Math.PI / 180;
    const bob = { x: pivot.x + radius * Math.sin(a), y: pivot.y + radius * Math.cos(a) };
    for (const offset of [-18, 0, 13]) {
      const finger = { x: bob.x + offset, y: bob.y - 8 };
      const grip = gripPendulum(1, finger, bob);
      assert.ok(Math.abs(draggedPendulumAngle(grip, finger, pivot) - a) < 1e-12);
      assert.ok(draggedPendulumAngle(grip, { ...finger, x: finger.x + 10 }, pivot) >= a - 1e-12);
      assert.equal(draggedPendulumAngle(grip, { x: 1e5, y: -1000 }, pivot), limit);
      assert.equal(draggedPendulumAngle(grip, { x: -1e5, y: -1000 }, pivot), -limit);
    }
  }
});
