import assert from 'node:assert/strict';
import test from 'node:test';
import { computeGasState, gasProcessCurve, snapGasSetting, GAS_VOLUME_RANGE, GAS_TEMPERATURE_RANGE, R_GAS } from '../src/physics/gasLaws.ts';
import { advanceMolecule } from '../src/labs/gasLaws/moleculeMotion.ts';

const base = { process: 'isothermal', moles: 0.04, volumeL: 1, temperatureK: 300, fixedPressureKpa: 100 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('free Boyle diagram covers the usable piston stroke even before the first measurement', () => {
  const points = gasProcessCurve(base);
  assert.equal(points[0].x, 0.25);
  assert.equal(points.at(-1).x, 3);
  assert.deepEqual(points, gasProcessCurve({ ...base, volumeL: 2.4 }));
  for (const [i, { x, y }] of points.entries()) {
    near(x * y, base.moles * R_GAS * base.temperatureK);
    if (i) assert.ok(x > points[i - 1].x && y < points[i - 1].y);
  }
});

test('isobars and isochores show only states reached between 250 and 600 K', () => {
  for (const process of ['isobaric', 'isochoric']) {
    const params = { ...base, process };
    const points = gasProcessCurve(params);
    for (const [i, temperatureK] of [250, 600].entries()) {
      const { volumeL, pressureKpa } = computeGasState({ ...params, temperatureK });
      assert.deepEqual(points[i], { x: volumeL, y: pressureKpa });
    }
    assert.deepEqual(points, gasProcessCurve({ ...params, temperatureK: 550 }));
  }
});

const particle = () => ({ x: 0, y: .25, z: 0, vx: 0, vy: 1, vz: 0 });
test('isothermal compression preserves axial speed and shortens the time between piston impacts', () => {
  const tall = particle(), short = particle();
  advanceMolecule(tall, 0.1, 1);
  advanceMolecule(short, 0.1, 0.5);
  near(tall.y - .25, (short.y - .25) * .5);
  // Same simulated time, but only the particle in the shorter chamber has returned.
  advanceMolecule(tall, 1.4, 1);
  advanceMolecule(short, 1.4, 0.5);
  assert.equal(tall.vy, 1);
  assert.equal(short.vy, -1);
});

test('axial reflection conserves residual travel even across several walls in one time step', () => {
  for (const velocity of [-1, 1]) {
    const a = { ...particle(), vy: velocity }, b = { ...a };
    advanceMolecule(a, 1.7, 1 / 12);
    for (let i = 0; i < 17; i++) advanceMolecule(b, .1, 1 / 12);
    assert.ok(a.y >= 0 && a.y <= 1);
    near(a.y, b.y);
    assert.equal(a.vy, b.vy);
  }
});

test('typed and dragged setpoints stay on the same instrument divisions and within range', () => {
  assert.equal(snapGasSetting(.536, GAS_VOLUME_RANGE), .55);
  assert.equal(snapGasSetting(-1, GAS_VOLUME_RANGE), .25);
  assert.equal(snapGasSetting(4, GAS_VOLUME_RANGE), 3);
  assert.equal(snapGasSetting(449, GAS_TEMPERATURE_RANGE), 450);
  assert.equal(snapGasSetting(700, GAS_TEMPERATURE_RANGE), 600);
});
