import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { webcrypto } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

// Exercise the generated production worker's actual fetch handler, not just its
// install/repair messages. Only the HTTP server and cache storage are mocked.
async function worker(t) {
  const dir=await mkdtemp(join(tmpdir(),'fizlab-fetch-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const scope='https://school.example/FizLab/', files={'index.html':'app shell','manifest.webmanifest':'{"name":"ФизЛаб"}','bundle.js':'original JS'};
  for(const [name,bytes] of Object.entries(files))await writeFile(join(dir,name),bytes);
  execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/generate-sw.mjs',import.meta.url)),dir],{stdio:'ignore'});
  const handlers={}, entries=new Map(), online={onLine:true};
  const cache={match:async url=>entries.get(url)?.clone(),put:async(url,res)=>entries.set(url,res.clone())};
  runInNewContext(await readFile(join(dir,'sw.js'),'utf8'),{
    self:{registration:{scope},navigator:online,addEventListener:(name,fn)=>handlers[name]=fn},
    caches:{open:async()=>cache},crypto:webcrypto,URL,Request,Response,Uint8Array,
    fetch:async req=>{const path=req.url.slice(scope.length);return Object.hasOwn(files,path)?new Response(files[path]):new Response(null,{status:404});},
  });
  let install;
  handlers.install({waitUntil:p=>{install=p;}});
  await install;
  const fetch=(path,mode='navigate')=>{
    let served;
    handlers.fetch({request:{method:'GET',url:scope+path,mode},respondWith:p=>{served=p;}});
    return served;
  };
  return {scope,entries,online,files,fetch};
}
test('offline navigation serves hash-router shell only at app entry; raw files are not replaced by HTML',async t=>{
  const f=await worker(t);f.online.onLine=false;
  assert.equal(await (await f.fetch('?from=school')).text(),'app shell');
  assert.equal(await (await f.fetch('index.html')).text(),'app shell');
  assert.deepEqual(await (await f.fetch('manifest.webmanifest')).json(),{name:'ФизЛаб'});
  assert.equal(f.fetch('does-not-exist'),undefined);
});
test('ordinary online requests restore evicted files for the next disconnected reload',async t=>{
  const f=await worker(t);
  for(const path of ['index.html','bundle.js'])f.entries.delete(f.scope+path);
  assert.equal(await (await f.fetch('')).text(),'app shell');
  assert.equal(await (await f.fetch('bundle.js','cors')).text(),'original JS');
  f.online.onLine=false;
  assert.equal(await (await f.fetch('')).text(),'app shell');
  assert.equal(await (await f.fetch('bundle.js','cors')).text(),'original JS');
});
test('new online document can bootstrap without poisoning the old offline release; mismatched script is not used',async t=>{
  const f=await worker(t);
  for(const path of ['index.html','bundle.js']){f.entries.delete(f.scope+path);f.files[path]='new release';}
  assert.equal(await (await f.fetch('')).text(),'new release');
  assert.equal((await f.fetch('bundle.js','cors')).type,'error');
  assert.equal(f.entries.size,1);
  f.online.onLine=false;
  assert.equal((await f.fetch('')).type,'error');
});

import { hasRecordedWork, shouldConfirmMeasurementClear } from '../src/components/common/protectMeasurements.ts';
import { comparisonSeries, readRealValue, saveRealValue, readLegacyRealValue, comparisonCsv } from '../src/components/common/realComparison.ts';
import { suggestedCalculation } from '../src/components/common/labReport.ts';
import { meanMeasuredFocus } from '../src/physics/optics.ts';

test('retained rows outside the current filtered table protect whole-experiment operations, not an empty current-table clear',()=>{
  const root={closest:()=>({dataset:{lab:'archimedes'}}),querySelector:selector=>selector.includes('[data-retained-measurements="true"]')?{}:null,querySelectorAll:()=>[]};
  assert.equal(hasRecordedWork(root,'labwork'),true);
  assert.equal(shouldConfirmMeasurementClear(root,'Очистить таблицу'),false);
});
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}};
const series=(lab,headers,rows,context,rowIds)=>comparisonSeries({meta:{id:lab},mode:'labwork',tables:[{title:'Журнал',headers,rows,context,rowIds}],readings:[]});
test('clarifying capacitor inverse-mm label preserves the same physical readings, but only inside the original context',()=>{
  const old=['d, мм','1/d','U, В','q, нКл'], now=[...old];now[1]='1/d, мм⁻¹';
  const rows=[['2.0','0.50','10','1.0']],ids=['9876'];
  const point=(headers,context)=>series('capacitor',headers,rows,context,ids)[3].points[0];
  const store=storage();assert.ok(saveRealValue(point(old,'Пластины A'),'1,04',store));
  assert.equal(readRealValue(point(now,'Пластины A'),store),'1,04');
  assert.equal(readRealValue(point(now,'Пластины B'),store),'');
  const altered=[...old];altered[1]='1/d, м⁻¹';
  assert.equal(readRealValue(point(altered,'Пластины A'),store),'');
});
test('old circuit record with unspecified source and old generator row without id are hints only, never automatically exported',()=>{
  for(const [lab,old,now,row,col,oldIds] of [
    ['circuits',['Ключ','R, Ом','I, А','U, В','P, Вт'],['Ключ','R, Ом','I, А','U, В','P нагрузки, Вт'],['Замкн.','5.0','1.000','5.000','5.00'],2,['134']],
    ['generator',['f, Гц','ℰ₀, В'],['f, Гц','ℰ₀, В'],['1.0','0.10'],1,undefined],
  ]){
    const store=storage(),p=series(lab,old,[row],undefined,oldIds)[col].points[0];
    assert.ok(saveRealValue(p,'4,25',store));
    const current=series(lab,now,[row],'Условия прибора',oldIds??['987'])[col],q=current.points[0];
    assert.equal(readLegacyRealValue(q,store),'4,25');
    assert.equal(readRealValue(q,store),'');
    assert.equal(comparisonCsv(current,{[q.key]:readRealValue(q,store)}),null);
    assert.ok(saveRealValue(q,'',store));assert.equal(readLegacyRealValue(q,store),'');
    assert.equal(readRealValue(p,store),'4,25');
  }
});
test('lens report computes the same mean as the checker from all measurements including repeats, not just the first row',()=>{
  const rows=[[40,48],[50,40],[60,35],[60,36]];
  const snap={meta:{id:'optics'},mode:'labwork',accepted:true,recordedCount:rows.length,tables:[{rows:rows.map(r=>r.map(String))}]};
  const mean=meanMeasuredFocus(rows.map(([dCm,bCm])=>({dCm,bCm})));
  const formatted=mean.toLocaleString('ru-RU',{maximumFractionDigits:2});
  assert.ok(suggestedCalculation(snap).includes('/ 4 ≈ '+formatted+' см'));
  assert.doesNotMatch(suggestedCalculation({...snap,tables:[{rows:[['40','48']]}]}),/Среднее/);
  assert.equal(suggestedCalculation({...snap,accepted:false}),'');
});

import { saveReportDraft, loadReportDraft } from '../src/components/common/reportDraft.ts';
test('equivalent inverse-gap header does not orphan an existing written capacitor report',()=>{
  const old={meta:{id:'capacitor'},mode:'labwork',tables:[{title:'Журнал',headers:['d, мм','1/d','U, В','q, нКл'],rows:[['2','0,5','10','1']],context:'Пластины A'}],readings:[],answers:[],goal:'',formula:''};
  const store=storage(), draft={name:'',calculation:'Собственный расчёт',conclusion:'Вывод'};
  assert.ok(saveReportDraft(old,draft,store));
  const current={...old,tables:[{...old.tables[0],headers:['d, мм','1/d, мм⁻¹','U, В','q, нКл']}]};
  assert.deepEqual(loadReportDraft(current,store),draft);
  assert.equal(loadReportDraft({...current,tables:[{...current.tables[0],context:'Пластины B'}]},store).conclusion,'');
});
