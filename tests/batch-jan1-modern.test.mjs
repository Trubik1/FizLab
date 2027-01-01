import test from 'node:test';
import assert from 'node:assert/strict';
import {computeEclipse} from '../src/physics/eclipses.ts';

const geometry = (phaseDeg, offsetDeg, moonRadiusDeg = .28) =>
  computeEclipse({phaseDeg, offsetDeg, moonRadiusDeg, sunRadiusDeg:.266});
const near = (actual, expected, tolerance = 1e-10) =>
  assert.ok(Math.abs(actual-expected) < tolerance, `${actual} ≠ ${expected}`);

test('solar and lunar sightlines have a spherical separation even far from conjunction', () => {
  for (const latitude of [0, .2, .4, .6]) {
    near(geometry(0,latitude).centerSeparationDeg,latitude);
    near(geometry(90,latitude).centerSeparationDeg,90);
    near(geometry(180,latitude).centerSeparationDeg,180-latitude);
  }
  for (let phase=0; phase<=360; phase+=5) {
    const r=geometry(phase,.4);
    assert.ok(r.centerSeparationDeg>=0 && r.centerSeparationDeg<=180);
    near(r.illuminatedFraction,(1-Math.cos(r.centerSeparationDeg*Math.PI/180))/2);
  }
});

test('observer aperture matches the numerical separation and mirrors across conjunction', () => {
  for (const longitude of [0,.01,.22,.4,.545,.8]) {
    for (const latitude of [0,.05,.4,.6]) {
      const a=geometry(longitude, latitude), b=geometry(360-longitude, latitude);
      near(Math.hypot(a.diskOffset.eastDeg,a.diskOffset.northDeg),a.centerSeparationDeg);
      near(a.diskOffset.eastDeg,-b.diskOffset.eastDeg);
      near(a.diskOffset.northDeg,b.diskOffset.northDeg);
      assert.equal(a.eclipseType,b.eclipseType);
    }
  }
});

test('rounded external and internal contacts are continuous on either side of zero degrees', () => {
  for (const moon of [.28,.24]) {
    const inner=Math.abs(moon-.266), outer=moon+.266;
    for (const phase of [inner, 360-inner]) {
      assert.equal(geometry(phase,0,moon).eclipseType,moon>.266?'total':'annular');
    }
    for (const phase of [outer, 360-outer]) {
      assert.equal(geometry(phase,0,moon).eclipseType,'none');
    }
    assert.equal(geometry(0,outer,moon).eclipseType,'none');
    assert.equal(geometry(outer-1e-6,0,moon).eclipseType,'partial');
  }
});
