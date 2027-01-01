import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { releaseAmplitudeDeg, knownPendulumAmplitude, guidedPendulumReference, validMeasurementSetup, recordMatchesPendulumSetup, pendulumRecordsCsv } from '../src/physics/pendulumMeasurement.ts';
import { stepPendulum } from '../src/physics/pendulum.ts';
import { startMeasurement, registerCrossing, completeLabPeriod } from '../src/physics/pendulumMeasurement.ts';

const setup={lengthM:.8,massGrams:200,initialAngleDeg:15};
const base={id:1,lengthM:.8,massGrams:200,cycles:10,elapsedS:18,measuredPeriodS:1.8};

test('drag amplitude reads magnitude at tenth-degree resolution, including the actual 55° limit',()=>{
  assert.equal(releaseAmplitudeDeg(-Math.PI/4),45);
  assert.equal(releaseAmplitudeDeg(13.46*Math.PI/180),13.5);
  assert.equal(releaseAmplitudeDeg(55*Math.PI/180),55);
  assert.equal(releaseAmplitudeDeg(0),0);
});
test('guided small-angle comparison cannot reuse unknown, wrong-angle, or incomplete observations',()=>{
  assert.equal(guidedPendulumReference([base],setup),null);
  assert.equal(guidedPendulumReference([{...base,initialAngleDeg:45}],setup),null);
  assert.equal(guidedPendulumReference([{...base,initialAngleDeg:15,cycles:9}],setup),null);
  assert.ok(validMeasurementSetup(setup,true));
  assert.ok(!validMeasurementSetup({...setup,initialAngleDeg:45},true));
  assert.ok(validMeasurementSetup({...setup,initialAngleDeg:45},false));
  assert.ok(!validMeasurementSetup({...setup,initialAngleDeg:0},false));
  assert.equal(guidedPendulumReference([{...base,initialAngleDeg:15}],setup),1.8);
  assert.equal(guidedPendulumReference([{...base,initialAngleDeg:15}],{...setup,initialAngleDeg:3}),null);
  assert.ok(recordMatchesPendulumSetup({...base,initialAngleDeg:15},setup));
});
test('nonlinear pendulum has measurably different periods for high and small release angles',()=>{
  function measure(deg){let state={angleRad:deg*Math.PI/180,angularVelRadS:0,timeS:0},m=startMeasurement(); const p={lengthM:.8,massKg:.2,damping:.004};while(m.phase!=='stopped'&&state.timeS<60){const a=stepPendulum(state,p,.001);if(a.completedFullCycle)m=registerCrossing(m,state.timeS+(-state.angleRad)/(a.nextState.angleRad-state.angleRad)*.001);state=a.nextState;}return completeLabPeriod(m);}
  assert.ok(measure(45)/measure(3)>1.03);
});
test('CSV preserves the difference between recorded release amplitude and unknown legacy angle',()=>{
  assert.ok(!knownPendulumAmplitude(base));
  const csv=pendulumRecordsCsv([base,{...base,id:2,initialAngleDeg:15}]);
  assert.match(csv,/Начальная амплитуда/);assert.match(csv,/Не записан/);assert.match(csv,/;15,0\r\n/);
});
test('pendulum UI keeps old rows archived and exports current amplitude in report, free reports name experiment conditions',()=>{
  const pendulum=readFileSync(new URL('../src/labs/pendulum/PendulumLab.tsx',import.meta.url),'utf8');
  assert.match(pendulum,/onReleaseAmplitude=\{angleRad=>\{setInitialAngleDeg\(releaseAmplitudeDeg\(angleRad\)\)/);
  assert.match(pendulum,/optional:\['initialAngleDeg'\]/);
  assert.match(pendulum,/labId="pendulum-legacy".*includeInReport=\{false\}/);
  assert.match(pendulum,/α₀, °/);
  const photo=readFileSync(new URL('../src/labs/photoelectric/PhotoelectricLab.tsx',import.meta.url),'utf8');
  assert.match(photo,/contextLabel=\{mode==='free'.*работа выхода катода A =.*эффектив|contextLabel=\{mode==='free'.*работа выхода катода A =.*effectiveWork.*работа выхода катода неизвестна/);
  const capacitor=readFileSync(new URL('../src/labs/capacitor/CapacitorLab.tsx',import.meta.url),'utf8');
  assert.match(capacitor,/contextLabel=\{`Площадь пластин S = \$\{areaCm2\} см²; относительная диэлектрическая проницаемость εᵣ = \$\{epsilonR\}`\}/);
});
