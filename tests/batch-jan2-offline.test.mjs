import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { webcrypto } from 'node:crypto';

// Boot-time recovery must work without the React retry button: it cannot
// render when the cached shell/JS is the broken resource.
async function fixture(t) {
  const dir=await mkdtemp(path.join(tmpdir(),'fizlab-sw-boot-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const assets={'index.html':'<html>edition one</html>','assets/lab.js':'console.log(1)'};
  await mkdir(path.join(dir,'assets'));
  for(const [name,bytes] of Object.entries(assets))await writeFile(path.join(dir,name),bytes);
  execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/generate-sw.mjs',import.meta.url)),dir],{stdio:'ignore'});
  const scope='https://test.example/FizLab/', store=new Map(), requested=[];
  const hooks={}, self={registration:{scope},navigator:{onLine:true},addEventListener:(type,fn)=>{hooks[type]=fn}};
  const cache={match:async url=>store.get(url)?.clone(),put:async(url,response)=>{store.set(url,response.clone());}};
  const caches={open:async()=>cache};
  await runInNewContext(await readFile(path.join(dir,'sw.js'),'utf8'),{
    self,caches,URL,Request,Response,crypto:webcrypto,Uint8Array,
    fetch:async req=>{const key=req.url.slice(scope.length);requested.push(key);
      return key in assets?new Response(assets[key]):new Response(null,{status:404});},
  });
  const visit=(file,navigation=false)=>{
    let reply;hooks.fetch({request:{method:'GET',url:scope+file,mode:navigation?'navigate':'same-origin'},respondWith:p=>{reply=p;}});
    assert.ok(reply,'worker owns this request');return reply;
  };
  return {scope,store,assets,requested,self,caches,visit};
}

test('normal navigation repairs bad shell and bundle; sound cached copies need no network',async t=>{
  const f=await fixture(t);
  for(const file of ['index.html','assets/lab.js']) {
    f.store.set(f.scope+file,new Response('damaged'));
    const address=file==='index.html'?'?from=school':file;
    assert.equal(await (await f.visit(address,file==='index.html')).text(),f.assets[file]);
    assert.equal(await f.store.get(f.scope+file).clone().text(),f.assets[file]);
    assert.equal(await (await f.visit(address,file==='index.html')).text(),f.assets[file]);
  }
  assert.deepEqual(f.requested,['index.html','assets/lab.js']);
});

test('bad cached script never runs offline or gets replaced by a different release',async t=>{
  const f=await fixture(t),file='assets/lab.js';
  f.store.set(f.scope+file,new Response('broken'));f.self.navigator.onLine=false;
  assert.equal((await f.visit(file)).type,'error');assert.deepEqual(f.requested,[]);
  f.self.navigator.onLine=true;f.assets[file]='different release';
  assert.equal((await f.visit(file)).type,'error');
  assert.equal(await f.store.get(f.scope+file).text(),'broken');
});

test('online navigation still works if browser cache storage cannot be opened',async t=>{
  const f=await fixture(t);f.caches.open=async()=>{throw new Error('storage unavailable')};
  assert.equal(await (await f.visit('',true)).text(),f.assets['index.html']);
  assert.deepEqual(f.requested,['index.html']);
});
