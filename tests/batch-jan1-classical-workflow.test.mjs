import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readInstrumentNumber } from '../src/labs/classical/instrumentNumber.ts';
import { gasSeriesKey, readGasSeriesKey, computeGasState, GAS_VOLUME_RANGE } from '../src/physics/gasLaws.ts';
import { freshObservationId } from '../src/labs/classical/observationId.ts';

test('instrument input accepts Russian comma or dot, rejects empty or malformed drafts and snaps on commit only',()=>{
  const length={min:.15,max:2.5,step:.01};
  for(const raw of ['','  ','-','x1.2','1,2,3','NaN','Infinity','1e309']){
    assert.equal(readInstrumentNumber(raw,length),null,raw);
  }
  assert.equal(readInstrumentNumber('1,35',length),1.35);
  assert.equal(readInstrumentNumber('1,',length),1);
  assert.equal(readInstrumentNumber('1.35',length),1.35);
  assert.equal(readInstrumentNumber('2,9',length),2.5);
  assert.equal(readInstrumentNumber('0',length),.15);
  assert.equal(readInstrumentNumber('0,53',GAS_VOLUME_RANGE),.55);
  assert.equal(readInstrumentNumber('0,5',GAS_VOLUME_RANGE),.5);
  assert.equal(readInstrumentNumber(' 12,5 ',{min:0,max:25,step:.5}),12.5);
  assert.equal(readInstrumentNumber('0',{min:0,max:25,step:.5}),0);
  assert.equal(readInstrumentNumber('',{min:0,max:25,step:.5}),null);
  assert.equal(readInstrumentNumber('340',{min:50,max:1200,step:25}),350);
});

test('gas series identity separates each independent changing condition and never changes while measuring variable point',()=>{
  const base={process:'isothermal',moles:.04,volumeL:.5,temperatureK:300,fixedPressureKpa:100};
  assert.equal(gasSeriesKey(base),gasSeriesKey({...base,volumeL:1.5,fixedPressureKpa:250}));
  assert.notEqual(gasSeriesKey(base),gasSeriesKey({...base,temperatureK:450}));
  assert.notEqual(gasSeriesKey(base),gasSeriesKey({...base,moles:.05}));
  for(const process of ['isobaric','isochoric']){
    const p={...base,process};
    assert.equal(gasSeriesKey(p),gasSeriesKey({...p,temperatureK:450}));
    const changed=process==='isobaric'?{...p,fixedPressureKpa:160}:{...p,volumeL:2};
    assert.notEqual(gasSeriesKey(p),gasSeriesKey(changed));
    assert.notEqual(gasSeriesKey(base),gasSeriesKey(p));
    const reading1=computeGasState(p), reading2=computeGasState({...p,temperatureK:450});
    assert.notEqual(reading1.pvProductJ,reading2.pvProductJ);
  }
  for(const process of ['isothermal','isobaric','isochoric']){
    const series=readGasSeriesKey(gasSeriesKey({...base,process}));
    assert.equal(series.process,process);
    assert.equal(series.moles,.04);
    assert.equal(series.fixed,process==='isothermal'?300:process==='isobaric'?100:.5);
  }
  for(const bad of ['garbage','[]','["invalid",0.04,300]','["isochoric",0.04,0]','["isothermal",0.04,601]','["isobaric",0,100]']){
    assert.equal(readGasSeriesKey(bad),null,bad);
  }
});

test('new observations have unique IDs independent of identical physical readings or table positions',()=>{
  const ids=new Set(Array.from({length:100},freshObservationId));
  assert.equal(ids.size,100);
  assert.ok([...ids].every(id=>typeof id==='string'&&id.length>5));
  for (const [path,pattern] of [
    ['lever/LeverLab.tsx',/data-measurement-id=\{r.id\}/],
    ['heatEngine/HeatEngineLab.tsx',/data-measurement-id=\{st.id\}/],
  ]){
    const source=readFileSync(new URL('../src/labs/'+path,import.meta.url),'utf8');
    assert.match(source,pattern);
    assert.match(source,/optional:\['id'\]/);
    assert.match(source,/freshObservationId\(\)/);
  }
});
