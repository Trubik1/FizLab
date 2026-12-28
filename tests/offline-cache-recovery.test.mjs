import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { webcrypto } from 'node:crypto';

// Execute the generated worker with the browser's real Request/Response
// primitives and CacheStorage mock, not a string assertion about its code.
// Actual install/reload/navigation are covered in the separate browser check.
async function fixture(t){
 const dir=await mkdtemp(path.join(tmpdir(),'fizlab-sw-test-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const assets={'index.html':'<html>v1</html>','assets/lab.js':'console.log("v1")','previews/card.webp':'preview bytes'};
 for(const [name,bytes] of Object.entries(assets)){
  await mkdir(path.dirname(path.join(dir,name)),{recursive:true});await writeFile(path.join(dir,name),bytes);
 }
 execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/generate-sw.mjs',import.meta.url)),dir],{stdio:'ignore'});
 const code=await readFile(path.join(dir,'sw.js'),'utf8'),scope='https://test.example/FizLab/';
 const values=new Map(),eventHandlers={},fetches=[],registration={scope,waiting:null};
 const cache={
  match:async key=>values.get(typeof key==='string'?key:key.url)?.clone(),
  put:async (key,response)=>values.set(typeof key==='string'?key:key.url,response.clone())
 };
 const self={registration,navigator:{onLine:true},addEventListener:(name,fn)=>eventHandlers[name]=fn};
 const fetch=async req=>{
  const name=req.url.slice(scope.length);fetches.push(name);
  return Object.hasOwn(assets,name)?new Response(assets[name]):new Response('not found',{status:404});
 };
 runInNewContext(code,{self,caches:{open:async()=>cache},URL,Request,Response,crypto:webcrypto,Uint8Array,fetch});
 const install=()=>{let completion;eventHandlers.install({waitUntil:p=>{completion=p;}});return completion;};
 const message=async type=>{
  let completion,result;
  eventHandlers.message({data:{type},ports:[{postMessage:p=>{result=p;}}],waitUntil:p=>{completion=p;}});
  await completion;return result;
 };
 return {scope,values,assets,fetches,registration,install,message};
}
test('missing core JS and corrupt HTML are repaired, readiness follows verified bytes',async t=>{
 const f=await fixture(t);await f.install();
 assert.equal((await f.message('fizlab-cache-status')).core,true);
 f.values.delete(f.scope+'assets/lab.js');
 f.values.set(f.scope+'index.html',new Response('corrupt'));
 assert.equal((await f.message('fizlab-cache-status')).core,false);
 f.fetches.length=0;
 const repaired=await f.message('fizlab-cache-retry');
 assert.equal(repaired.core,true);assert.equal(repaired.optionalMissing,0);
 assert.deepEqual(f.fetches.sort(),['assets/lab.js','index.html']);
 assert.equal(await f.values.get(f.scope+'index.html').text(),'<html>v1</html>');
});
test('new deployment cannot poison stale worker cache, and optional preview failure does not block core',async t=>{
 const f=await fixture(t);await f.install();
 f.values.delete(f.scope+'index.html');f.values.delete(f.scope+'previews/card.webp');
 f.assets['index.html']='<html>v2</html>';delete f.assets['previews/card.webp'];
 const status=await f.message('fizlab-cache-retry');
 assert.equal(status.core,false);assert.equal(status.optionalMissing,1);
 assert.equal(f.values.has(f.scope+'index.html'),false);
 f.assets['index.html']='<html>v1</html>';
 const repaired=await f.message('fizlab-cache-retry');
 assert.equal(repaired.core,true);assert.equal(repaired.optionalMissing,1);
});
test('install fails rather than activate mismatched core bytes',async t=>{
 const f=await fixture(t);f.assets['index.html']='<html>new deploy while installing</html>';
 await assert.rejects(f.install(),/different release/);
});
