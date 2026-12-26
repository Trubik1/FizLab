import assert from 'node:assert/strict';
import test from 'node:test';
import { computeGasState, R_GAS } from '../src/physics/gasLaws.ts';
import { computeHumidity, saturationPressureKpa } from '../src/physics/humidity.ts';
import { computeHeatEngine } from '../src/physics/heatEngine.ts';

function approx(a, b, tol = 1e-9) { assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`); }

test('isobaric ideal gas obeys pV = νRT at all 6048 allowed slider settings', () => {
  for (let n = 1; n <= 8; n++) for (let p = 50; p <= 250; p += 10) for (let T = 250; T <= 600; T += 10) {
    const nu = n / 100;
    const metrics = computeGasState({ moles: nu, volumeL: 1, temperatureK: T, fixedPressureKpa: p, process: 'isobaric' });
    approx(metrics.pressureKpa, p);
    approx(metrics.volumeL, nu * R_GAS * T / p);
    approx(metrics.pvProductJ, nu * R_GAS * T);
  }
});

test('Boyle isothermal example and isochore preserve the selected constant', () => {
  const base = { moles: .04, volumeL: 1, temperatureK: 300, fixedPressureKpa: 100, process: 'isothermal' };
  const a = computeGasState(base);
  const b = computeGasState({ ...base, volumeL: .5 });
  approx(b.pressureKpa, 2 * a.pressureKpa);
  approx(b.pvProductJ, a.pvProductJ);
  const c = computeGasState({ ...base, process: 'isochoric', temperatureK: 450 });
  approx(c.pressureKpa, 1.5 * a.pressureKpa);
  approx(c.volumeL, 1);
});

test('dew point uses the original air pressure, unlike the mirror after condensation', () => {
  const room = { initialTempC: 25, initialRhPct: 60 };
  const dry = computeHumidity({ ...room, plateTempC: 17 });
  const wet = computeHumidity({ ...room, plateTempC: 16.5 });
  const cold = computeHumidity({ ...room, plateTempC: 10 });
  assert.equal(dry.hasCondensation, false);
  assert.equal(wet.hasCondensation, true);
  assert.equal(cold.hasCondensation, true);
  approx(cold.airVaporPressureKpa, saturationPressureKpa(cold.dewPointC));
  assert.ok(cold.vaporPressureKpa < cold.airVaporPressureKpa);
  assert.equal(Math.round(cold.airVaporPressureKpa * 100), 190);
  assert.equal(Math.round(cold.vaporPressureKpa * 100), 123);
  approx(cold.effectiveRhAtPlatePct, 100);
  approx(cold.dewPointC, dry.dewPointC);
});

test('all saturated room-air temperatures equal the onset threshold, and dry air may require subzero cooling', () => {
  for (let t = 5; t <= 40; t++) {
    const s = computeHumidity({ initialTempC: t, initialRhPct: 100, plateTempC: t });
    approx(s.dewPointC, t); assert.equal(s.hasCondensation, true);
  }
  const dry = computeHumidity({ initialTempC: 5, initialRhPct: 10, plateTempC: 0 });
  assert.ok(dry.dewPointC < 0); assert.equal(dry.hasCondensation, false);
});

test('rectangular monatomic gas cycle follows first law across 250 slider configurations', () => {
  let tested = 0;
  for (const p1 of [100, 150]) for (let p2 = p1; p2 <= 240; p2 += 10) for (let n = 5; n <= 14; n++) {
    const v1 = 1; const v2 = n / 5;
    const r = computeHeatEngine({ moles: .04, pMinKpa: p1, pMaxKpa: p2, vMinL: v1, vMaxL: v2 });
    const corners = [[p1,v1], [p2,v1], [p2,v2], [p1,v2], [p1,v1]];
    let sumA = 0, qIn = 0, qOut = 0;
    for (let i = 0; i < 4; i++) {
      const [p0, v0] = corners[i], [p, v] = corners[i+1];
      const A = (p+p0) * (v-v0) / 2;
      const Q = 1.5 * (p*v - p0*v0) + A;
      sumA += A;
      if (Q >= 0) qIn += Q; else qOut -= Q;
    }
    approx(r.workCycleJ, sumA); approx(r.qInJ, qIn); approx(r.qOutJ, qOut);
    approx(r.qInJ - r.qOutJ, r.workCycleJ);
    if (qIn > 0) approx(r.efficiencyPct, 100*sumA/qIn);
    else assert.equal(r.efficiencyPct, null);
    tested++;
  }
  assert.equal(tested, 250);
});
