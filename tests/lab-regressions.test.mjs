import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMeasurement, evaluateAnswer } from '../src/physics/answerValidation.ts';
import { emptyMeasurement, startMeasurement, registerCrossing, tickMeasurement, stopMeasurement, measuredPeriod, pendulumRecordsCsv } from '../src/physics/pendulumMeasurement.ts';
import { stepPendulum, computePendulumMetrics } from '../src/physics/pendulum.ts';

const tol = { relativePercent: 5, zeroAbsolute: 0.01 };

test('Russian decimal, negative, zero and scientific notation', () => {
  assert.equal(parseMeasurement(' −2,5 '), -2.5);
  assert.equal(parseMeasurement('0'), 0);
  assert.equal(parseMeasurement('1,2e-3'), 0.0012);
});

test('malformed, non-finite and empty answers are rejected', () => {
  for (const invalid of ['', ' ', 'Infinity', 'NaN', '0x10', '1,2,3', '2 м', '1e999']) {
    assert.equal(parseMeasurement(invalid), null);
    assert.equal(evaluateAnswer(invalid, 1, tol).status, 'invalid');
  }
});

test('negative momentum uses magnitude for relative error, respects sign', () => {
  assert.equal(evaluateAnswer('-2', -2, tol).status, 'ok');
  assert.equal(evaluateAnswer('2', -2, tol).status, 'error');
  const result = evaluateAnswer('-1.9', -2, tol);
  assert.equal(result.status, 'ok');
  assert.ok(Math.abs(result.relativeError - 5) < 1e-9);
});

test('zero momentum is not replaced with a fake value and has no relative error', () => {
  const zero = evaluateAnswer('0', -4e-16, tol);
  assert.equal(zero.status, 'ok');
  assert.equal(zero.relativeError, null);
  assert.equal(evaluateAnswer('5', 0, tol).status, 'error');
  assert.equal(evaluateAnswer('0,015', 0, tol).status, 'close');
});

test('dew point uses absolute Celsius tolerance', () => {
  const temperature = { relativePercent: 5, absolute: 0.5 };
  assert.equal(evaluateAnswer('-8,5', -8.9, temperature).status, 'ok');
  assert.equal(evaluateAnswer('8,9', -8.9, temperature).status, 'error');
  assert.equal(evaluateAnswer('0,2', 0, temperature).relativeError, null);
});

test('cannot save theoretical value before measuring', () => {
  assert.equal(measuredPeriod(emptyMeasurement()), null);
  assert.equal(measuredPeriod(stopMeasurement(startMeasurement())), null);
  assert.equal(registerCrossing(emptyMeasurement(), 1).cycles, 0);
});

test('same-direction crossing anchors stopwatch and measures whole cycles', () => {
  let m = startMeasurement();
  m = registerCrossing(m, 3.2);
  assert.equal(m.cycles, 0);
  m = registerCrossing(m, 5.2);
  m = tickMeasurement(m, 6.1);
  assert.equal(m.cycles, 1);
  assert.ok(m.elapsedS > 2.8);
  m = stopMeasurement(m);
  assert.ok(Math.abs(measuredPeriod(m) - 2) < 1e-9);
  assert.equal(registerCrossing(m, 7.2), m);
});

test('automatically stops on the tenth actual simulated cycle', () => {
  let m = startMeasurement();
  const params = {lengthM: .8, massKg: .2, damping: .004};
  let state = {angleRad: Math.PI/18, angularVelRadS: 0, timeS: 0};
  for (let i = 0; i < 3500 && m.phase !== 'stopped'; i++) {
    const before = state;
    const step = stepPendulum(state, params, 1/120);
    state = step.nextState;
    if (step.completedFullCycle) {
      const fraction = -before.angleRad / (state.angleRad-before.angleRad);
      m = registerCrossing(m, before.timeS + fraction * (state.timeS-before.timeS));
    }
    m = tickMeasurement(m, state.timeS);
  }
  assert.equal(m.phase, 'stopped');
  assert.equal(m.cycles, 10);
  assert.ok(Math.abs(measuredPeriod(m) - computePendulumMetrics(state, params).periodTheoreticalS) < .02);
});

test('CSV has Russian decimal commas and all recorded measurements', () => {
  const csv = pendulumRecordsCsv([{id:1,lengthM:.8,massGrams:200,cycles:10,elapsedS:18.045,measuredPeriodS:1.8045}]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('0,80;200;10;18,045;1,804'));
});
