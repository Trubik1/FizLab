import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {comparisonSeries,realValueStorageKey,readLegacyRealValue,readRealValue} from '../src/components/common/realComparison.ts';
import {young,dispersion} from '../src/utils/generatedDraftSchemas.ts';
import {encodeDraft,decodeDraft} from '../src/utils/savedLabStorage.ts';

const source=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');

test('Young and dispersion journals accept old rows without IDs and write new distinct observation IDs',()=>{
  const youngRow={object:{...young.recordsByMode.object.free.array.object,id:'string'},optional:['id']};
  const angleRow={object:{...dispersion.records.array.object,id:'string'},optional:['id']};
  for(const [row,schema] of [[{order:0,xMm:0,intensity:1},youngRow],[{target:'red',angle:40,context:'free:BK7|60|50'},angleRow]]){
    assert.deepEqual(decodeDraft(encodeDraft(row,schema),schema),row);
    assert.deepEqual(decodeDraft(encodeDraft({...row,id:'fresh-id'},schema),schema),{...row,id:'fresh-id'});
  }
  const y=source('labs/young/YoungLab.tsx'),d=source('labs/dispersion/DispersionLab.tsx');
  assert.match(y,/id:freshObservationId\(\),order,xMm,intensity:I/);
  assert.match(y,/data-measurement-id=\{row.id\}/);
  assert.match(d,/id:freshObservationId\(\),target,angle:/);
  assert.match(d,/data-measurement-id=\{row\?\.id\}/);
});

test('equal-value replacement cannot adopt another optical observation’s physical reading',()=>{
  const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  for(const [id,headers,row] of [['young',['m','x, мм','I/I₀'],['0','0.00','1.000']],['dispersion',['Цвет','λ, нм','δ, °'],['Красный','650','40.0']]]){
    const point=(rowIds)=>comparisonSeries({meta:{id},mode:'free',tables:[{title:'Таблица измерений',headers,rows:[row],rowIds}],readings:[]}).at(-1).points[0];
    const old=point(undefined);
    storage.setItem(realValueStorageKey(old),'12,34');
    const fresh=point(['new-1']);
    assert.equal(readRealValue(fresh,storage),'');
    assert.equal(readLegacyRealValue(fresh,storage),'12,34');
    storage.setItem(realValueStorageKey(fresh),'15,01');
    const replaced=point(['new-2']);
    assert.equal(readRealValue(replaced,storage),'');
    assert.equal(readRealValue(fresh,storage),'15,01');
    assert.notEqual(fresh.key,replaced.key);
  }
});

test('polarization cancels stale pointer capture on setup changes and persists only committed rotation',()=>{
  const s=source('labs/polarization/PolarizationLab.tsx'),c=source('labs/polarization/PolarizationBench.tsx');
  assert.match(s,/const angle=rotating\?animatedAngle:savedAngle;/);
  assert.match(s,/setInterval\(\(\)=>setAnimatedAngle\(/);
  assert.doesNotMatch(s,/setInterval\(\(\)=>setAngle\(/);
  assert.match(s,/if\(rotating\)\{setAngle\(animatedAngle\);setRotating\(false\);\}/);
  assert.match(s,/onReset=\{\(\)=>\{cancelBenchDrag\(\)/);
  assert.match(s,/<PolarizationBench key=\{\x60\$\{mode\}:\$\{flipped\}:\$\{setupRevision\}\x60\}/);
  assert.match(c,/onLostPointerCapture=\{finishDrag\}/);
  assert.match(c,/if\(e.button!==0\|\|!e.isPrimary\|\|drag.current!==null/);
});
