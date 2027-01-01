import test from 'node:test';
import assert from 'node:assert/strict';
import {photoSeriesKey,readPhotoSeriesKey,migratePhotoRecords,recordPhotoMeasurement,PHOTO_RECORD_LIMIT} from '../src/labs/photoelectric/observations.ts';
import {validDraft} from '../src/utils/savedLabStorage.ts';
import {photoSeriesSchema} from '../src/labs/photoelectric/observations.ts';

const key=photoSeriesKey('free',400,2.3,70);
const other=photoSeriesKey('free',400,2.3,80);
const guided=photoSeriesKey('labwork',400,2.3,70);
const reading={lambdaNm:400,voltageV:-1,currentMa:.2};

test('photoelectric readings from different source settings and modes are independent',()=>{
  let records=recordPhotoMeasurement([],key,reading,100);
  records=recordPhotoMeasurement(records,other,{...reading,currentMa:.5},100);
  records=recordPhotoMeasurement(records,guided,reading,100);
  assert.deepEqual(records.map(row=>row.id),[102,101,100]);
  const next=recordPhotoMeasurement(records,key,{...reading,currentMa:.25},100);
  assert.deepEqual(next.map(row=>row.id),[103,102,101]);
  assert.equal(next.find(row=>row.series===other).currentMa,.5);
  assert.equal(next.find(row=>row.series===guided).currentMa,.2);
  assert.equal(next.find(row=>row.series===key).currentMa,.25);
  assert.ok(validDraft(next,photoSeriesSchema));
});
test('prior rows migrate only when known saved context matches the recorded wavelength',()=>{
  const legacy=[{id:7,...reading},{id:8,...reading,lambdaNm:360}];
  const migrated=migratePhotoRecords('free','400|2.3|70',legacy);
  assert.deepEqual(migrated,[{...legacy[0],series:key}]);
  assert.equal(readPhotoSeriesKey('labwork|400|2.3|70').mode,'labwork');
  assert.equal(readPhotoSeriesKey('free|400|2.3|bad'),null);
  assert.deepEqual(migratePhotoRecords('free','',legacy),[]);
});
test('journal at capacity does not silently discard previous source conditions',()=>{
  const full=Array.from({length:PHOTO_RECORD_LIMIT},(_,i)=>({id:i+10,...reading,series:key+i}));
  assert.deepEqual(recordPhotoMeasurement(full,key,reading,1),full);
  const replaced=recordPhotoMeasurement(full,key+'0',{...reading,currentMa:.1},1);
  assert.equal(replaced.length,full.length);
  assert.equal(replaced[0].series,key+'0');
  assert.equal(replaced[0].currentMa,.1);
});
