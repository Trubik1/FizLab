import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeOptics } from '../src/physics/optics.ts';
import { computeRefraction, measuredIndexRatio } from '../src/physics/refraction.ts';
import { computeDiffraction } from '../src/physics/diffraction.ts';

const near = (a, b, eps = 1e-8) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const optics = (d, f = 20, screen = 60) => computeOptics({
  lensType: f > 0 ? 'converging' : 'diverging',
  objectDistanceCm: d, focalLengthAbsCm: Math.abs(f),
  objectHeightCm: 5, screenDistanceCm: screen,
});

test('thin lenses retain signs and finite near-focus distances', () => {
  near(optics(30).imageDistanceCm, 60);
  near(optics(15).imageDistanceCm, -60);
  near(optics(30).magnification, -2);
  near(optics(15).magnification, 4);
  near(optics(20, -20).imageDistanceCm, -10);
  near(optics(20, -20).opticalPowerD, -5);
  assert.equal(optics(20).imageDistanceCm, null);
  near(optics(20.1).imageDistanceCm, 4020);
  near(optics(19.9).imageDistanceCm, -3980);
});

test('thin lens screen position distinguishes blur from focus in lab', () => {
  assert.equal(optics(36, 22, 45).isFocusedOnScreen, false);
  assert.equal(optics(36, 22, 57).isFocusedOnScreen, true);
  assert.equal(optics(15, 20).isFocusedOnScreen, false);
});

test('Snell law resolves the critical grazing ray and rejects TIR above it', () => {
  const n1 = 1.5, n2 = 1, critical = Math.asin(n2 / n1) * 180 / Math.PI;
  const at = computeRefraction({ n1, n2, incidentDeg: critical });
  near(at.refractedDeg, 90, 1e-5);
  assert.equal(at.isTotalInternalReflection, false);
  const below = computeRefraction({ n1, n2, incidentDeg: critical - .001 });
  assert.ok(below.refractedDeg < 90);
  const above = computeRefraction({ n1, n2, incidentDeg: critical + .001 });
  assert.equal(above.isTotalInternalReflection, true);
  assert.equal(above.refractedDeg, null);
  near(computeRefraction({ n1: 1.5, n2: 1.5, incidentDeg: 45 }).refractedDeg, 45);
});

test('normal incidence and poorly-resolved small angles cannot produce fake n=0', () => {
  assert.equal(measuredIndexRatio(0, 0), null);
  assert.equal(measuredIndexRatio(.5, .25), null);
  near(measuredIndexRatio(45, Math.asin(Math.sin(Math.PI / 4) / 1.52) * 180 / Math.PI), 1.52);
});

test('all physically propagating non-grazing diffraction orders are returned', () => {
  const r = computeDiffraction({ wavelengthNm: 400, linesPerMm: 100, screenDistanceM: .2 });
  assert.equal(r.maxOrder, 25);
  assert.equal(r.orders.length, 49);
  const tenth = r.orders.find((o) => o.order === 10);
  assert.ok(tenth);
  near(tenth.positionCm, 20 * Math.tan(Math.asin(.4)));
  near(r.orders.find((o) => o.order === -10).positionCm, -tenth.positionCm);
  assert.equal(r.orders.some((o) => Math.abs(o.order) === 25), false);
});

test('doubling screen distance doubles displacement, not diffraction angle', () => {
  const a = computeDiffraction({ wavelengthNm: 650, linesPerMm: 500, screenDistanceM: .5 }).orders.find((o) => o.order === 1);
  const b = computeDiffraction({ wavelengthNm: 650, linesPerMm: 500, screenDistanceM: 1 }).orders.find((o) => o.order === 1);
  near(b.thetaDeg, a.thetaDeg);
  near(b.positionCm, 2 * a.positionCm);
});
