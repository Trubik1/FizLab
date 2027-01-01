import test from 'node:test';
import assert from 'node:assert/strict';
import { computeOptics, benchFocus, focalSpreadCm } from '../src/physics/optics.ts';
import { camera, corners } from '../src/labs/optical3d/project.ts';
import { graspSlitPlate } from '../src/labs/diffraction/plateDrag.ts';

const focus=(d, f=22, s=60)=>benchFocus(computeOptics({lensType:f<0?'diverging':'converging',focalLengthAbsCm:Math.abs(f),objectDistanceCm:d,objectHeightCm:5,screenDistanceCm:s}));
test('a screen adjustment is not recommended when no position on the rail can focus the image',()=>{
  assert.equal(focus(22),'infinity');
  assert.equal(focus(21),'virtual');
  assert.equal(focus(40,-22),'virtual');
  for(const s of [10,90,150])assert.equal(focus(25.1,22,s),'past-end');
  // A small part of the acceptably sharp region still intersects the end stop.
  assert.equal(focus(25.7,22,145),'adjust');
  assert.equal(focus(25.7,22,150),'sharp');
  assert.equal(focus(44,22,44),'sharp');
  assert.equal(focus(44,22,80),'adjust');
});

test('spread describes repeatability, not bias: different distances may all produce the same F',()=>{
  const readings=[{dCm:25,bCm:100},{dCm:40,bCm:40},{dCm:30,bCm:60}];
  assert.equal(focalSpreadCm(readings),0);
  assert.equal(focalSpreadCm([readings[0],readings[1],readings[1]]),null);
  const changed=[...readings.slice(0,2),{dCm:30,bCm:61}];
  assert.ok(Math.abs(focalSpreadCm(changed)-(30*61/91-20))<1e-11);
});

test('perspective drag: a grip near either edge tracks true centimetres with no jump, both end stops and no blank-canvas pickup',()=>{
  for(const [w,h] of [[290,340],[390,470],[900,490]]){
    const c=camera([-30,-72,51],[28,0,5],corners([-5,-16,-1],[66,16,14.4]),w,h,8,35);
    for(const L of [20,38,50])for(const [y,z] of [[-10,4],[0,8],[10,13]]){
      const grab=c.project([L-.19,y,z]);
      const shifted=graspSlitPlate(c,L,grab);assert.ok(shifted);
      assert.equal(shifted(0),L);
      for(const to of [15,20,29,41,50,60]){
        const dx=c.project([to-.19,y,z]).x-grab.x;
        assert.equal(shifted(dx),Math.max(20,Math.min(50,to)));
      }
    }
    assert.equal(graspSlitPlate(c,40,c.project([39.81,20,10])),null);
    assert.equal(graspSlitPlate(c,40,c.project([39.81,0,20])),null);
  }
});

import { completedSchoolDistances, meanSchoolEdgeWavelength, measuredSchoolWavelengthNm, wavelengthFromSchoolReadingNm } from '../src/physics/diffraction.ts';
test('grating worksheet and report average all recorded first-order readings of each colour, including a third setting',()=>{
  const row=(edge,L,x)=>({edge,distanceCm:L,linesPerMm:100,order:1,leftCm:-x,rightCm:x});
  const rows=[row('violet',50,2),row('red',50,3.8),row('violet',40,1.6),row('red',40,3),row('violet',30,1.3)];
  assert.deepEqual(completedSchoolDistances(rows),[50,40]);
  assert.equal(meanSchoolEdgeWavelength(rows,'violet'),(measuredSchoolWavelengthNm(rows[0])+measuredSchoolWavelengthNm(rows[2])+measuredSchoolWavelengthNm(rows[4]))/3);
  assert.equal(meanSchoolEdgeWavelength(rows,'red'),(measuredSchoolWavelengthNm(rows[1])+measuredSchoolWavelengthNm(rows[3]))/2);
  assert.equal(meanSchoolEdgeWavelength([row('red',40,2)],'violet'),null);
  assert.equal(wavelengthFromSchoolReadingNm(2,50,100,1.5),null);
});
