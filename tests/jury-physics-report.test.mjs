import test from 'node:test';
import assert from 'node:assert/strict';
import {reportFormula,reportDataKind,snapshotLabReport} from '../src/components/common/labReport.ts';
import {computeArchimedesForces,archimedesSupportForce,BODY_HEIGHT_NORM} from '../src/physics/archimedes.ts';
import {measurementCsv} from '../src/components/common/measurementCsv.ts';
import {readFileSync} from 'node:fs';

test('free gas report follows the selected physical process, even without records',()=>{
  assert.match(reportFormula('gas-laws','free','isothermal'),/p·V = const/);
  assert.match(reportFormula('gas-laws','free','isobaric'),/V\/T = const/);
  assert.doesNotMatch(reportFormula('gas-laws','free','isobaric'),/p·V = const/);
  assert.match(reportFormula('gas-laws','free','isochoric'),/p\/T = const/);
  assert.match(reportFormula('gas-laws','free'),/p·V = νRT/);
  assert.match(reportFormula('gas-laws','labwork'),/p·V = const/);
  const root={dataset:{experimentMode:'free'},querySelector:()=>null,querySelectorAll:selector=>selector==='table[data-report-table="recorded"]'?[{dataset:{reportGasProcess:'isochoric'},tHead:null}]:[]};
  const snap=snapshotLabReport(root,{id:'gas-laws',title:'Изопроцессы',grade:'10',category:'МКТ',subtitle:'Изопроцессы'});
  assert.equal(snap.recordedCount,0);
  assert.match(snap.formula,/p\/T = const/);
});
test('free formula states the general model rather than a special guided task',()=>{
  assert.match(reportFormula('optics','free'),/F < 0/);
  assert.match(reportFormula('polarization','free'),/cos²φ/);
  assert.match(reportFormula('spectra','free'),/\|Eнач − Eкон\|/);
  assert.match(reportFormula('generator','free'),/NBSω/);
  assert.match(reportFormula('photoelectric','free'),/если фотоэффекта нет, запирающее напряжение не определяют/);
  assert.match(reportFormula('eclipses','free'),/кольцеобразное/);
});
test('free astronomy period is a calculation; guided orbit period is measured with a clock',()=>{
  assert.equal(reportDataKind('astronomy','free'),'calculated');
  assert.equal(reportDataKind('astronomy','labwork'),'measured');
  assert.match(reportFormula('astronomy','free'),/T рассчитан/);
  assert.match(reportFormula('astronomy','labwork'),/измеренный период/);
  const source=readFileSync(new URL('../src/labs/astronomy/AstronomyLab.tsx',import.meta.url),'utf8');
  assert.match(source,/const records = recordsByMode\[mode\]/);
  assert.match(source,/legacyRecords\] = useSavedLabState.*'records'/);
  assert.match(source,/dataKind="legacy" includeInReport=\{false\}/);
});
test('refraction CSV includes known medium and does not provide the unknown lab answer',()=>{
  const freeContext='Первая среда n₁ = 1.50; вторая среда n₂ = 1.00';
  const labContext='Первая среда: n₁ = 1.00; n₂ требуется определить';
  assert.match(measurementCsv(['α, °','β, °'],[['30','48.59']],freeContext),/n₁ = 1.50; вторая среда n₂ = 1.00/);
  assert.match(measurementCsv(['α, °','β, °'],[['40','25.02']],labContext),/n₂ требуется определить/);
  assert.doesNotMatch(measurementCsv(['α, °','β, °'],[['40','25.02']],labContext),/1.52/);
});
test('support force balances gravity and buoyancy in a hanging or bottom-resting heavy body, never pushes a floating body',()=>{
  const base={liquidDensityKgM3:1000,liquidViscosity:1,bodyDensityKgM3:7800,bodyVolumeCm3:100,isSuspended:true,targetSubmergedFraction:1};
  const state={yNorm:1-BODY_HEIGHT_NORM/2,velocityNorm:0};
  const heavy=computeArchimedesForces(1,base);
  const tension=archimedesSupportForce(state,base,heavy);
  assert.equal(tension.kind,'tension');
  assert.ok(Math.abs(tension.newtons + heavy.buoyancyN-heavy.gravityN)<1e-10);
  const released={...base,isSuspended:false};
  const normal=archimedesSupportForce(state,released,heavy);
  assert.equal(normal.kind,'normal');
  assert.ok(Math.abs(normal.newtons + heavy.buoyancyN-heavy.gravityN)<1e-10);
  assert.equal(archimedesSupportForce({...state,yNorm:.7,velocityNorm:.1},released,heavy),null);
  const cork={...base,bodyDensityKgM3:240};
  assert.equal(archimedesSupportForce(state,cork,computeArchimedesForces(1,cork)),null);
});
