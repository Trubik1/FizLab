import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { releaseHiddenLabCanvases } from '../src/components/common/workspaceCanvas.ts';

test('release only inactive hidden laboratory bitmaps, retaining canvas element identity', () => {
  const hidden = { width:1600,height:840 };
  const hiddenChart = { width:600,height:300 };
  const visible = { width:1600,height:840 };
  const catalog = { width:990,height:450 };
  const root = { querySelectorAll(selector) {
    assert.equal(selector,'[data-lab][data-active="false"][hidden] canvas');
    return [hidden,hiddenChart];
  }};
  releaseHiddenLabCanvases(root);
  assert.deepEqual(hidden,{width:0,height:0});
  assert.deepEqual(hiddenChart,{width:0,height:0});
  assert.deepEqual(visible,{width:1600,height:840});
  assert.deepEqual(catalog,{width:990,height:450});
  releaseHiddenLabCanvases(root); // idempotent
  assert.deepEqual(hidden,{width:0,height:0});
});

// Optional actual browser regression. Reuse an existing preview, or:
// FIZLAB_DEEP_TEST_HTML=dist-standalone/FizLab.html CHROMIUM_PATH=/path/to/chromium node --test tests/batch-jan2-ui-deep.test.mjs
const url=process.env.FIZLAB_DEEP_TEST_URL ??
  (process.env.FIZLAB_DEEP_TEST_HTML ? pathToFileURL(path.resolve(process.env.FIZLAB_DEEP_TEST_HTML)).href : null);
const browserTest={skip:!url,timeout:180000};
const launch=()=>createRequire(import.meta.url)('playwright').chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage'],
});

// Read real pixels from the rendered canvas, not just its declared dimensions.
const painted=canvas=>{
  if(!canvas||canvas.width<10||canvas.height<10)return false;
  const sample=document.createElement('canvas');
  sample.width=24; sample.height=24;
  const ctx=sample.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(canvas,0,0,24,24);
  const bytes=ctx.getImageData(0,0,24,24).data;
  const colors=new Set();
  for(let i=0;i<bytes.length;i+=4) if(bytes[i+3])colors.add((bytes[i]<<16)+(bytes[i+1]<<8)+bytes[i+2]);
  return colors.size>3;
};

test('all 24 visited labs discard hidden bitmaps and repaint on repeat visits, including paused and static stands',browserTest,async()=>{
  const browser=await launch();
  try {
    for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
      const ctx=await browser.newContext({viewport,deviceScaleFactor:2,reducedMotion:'reduce'});
      try {
        const page=await ctx.newPage(),errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await page.goto(url);
        await page.locator('[data-catalog-card]').first().waitFor();
        const ids=await page.locator('[data-catalog-card]').evaluateAll(cards=>cards.map(e=>e.dataset.catalogCard));
        assert.equal(ids.length,24);

        const activate=async id=>{
          await page.evaluate(id=>location.hash='#lab/'+id,id);
          const lab=page.locator(`[data-active=true][data-lab="${id}"]`);
          await lab.waitFor();
          await page.waitForFunction(()=>[...document.querySelectorAll('[data-lab][hidden] canvas')].every(c=>!c.width&&!c.height));
          return lab;
        };
        const check=async(id,pause)=>{
          const lab=await activate(id);
          if(id==='spectra'&&await lab.locator('canvas').count()===0)await lab.getByRole('button',{name:'3D и все уровни'}).click();
          const control=lab.getByRole('button',{name:'Пауза',exact:true});
          if(pause&&await control.count()&&await control.first().isVisible())await control.first().click();
          const primary=lab.locator('canvas:not([data-fizlab-chart] canvas)');
          assert.ok(await primary.count(),id+' primary scene');
          for(const canvas of await primary.all()){
            // Some models have a second optional canvas inside a disclosed graph.
            if(!await canvas.isVisible())continue;
            await page.waitForFunction(painted,await canvas.elementHandle());
          }
          return !!(await lab.getByRole('button',{name:'Продолжить',exact:true}).count());
        };
        const state=new Map();
        const bobPosition=()=>page.evaluate(()=>{
          const handle=document.querySelector('[aria-label^="Груз маятника: отпустить"]');
          const canvas=document.querySelector('[data-lab=pendulum] canvas');
          const r=handle.getBoundingClientRect(),c=canvas.getBoundingClientRect();
          return [r.x-c.x,r.y-c.y,r.width,r.height];
        });
        let bob;
        for(const id of ids){
          state.set(id,await check(id,true));
          if(id==='pendulum')bob=await bobPosition();
        }
        assert.equal(await page.locator('[data-lab]').count(),24);
        for(const id of [...ids].reverse()){
          assert.equal(await check(id,false),state.get(id),id+' paused state');
          if(id==='pendulum'){
            const after=await bobPosition();
            assert.ok(after.every((x,i)=>Math.abs(x-bob[i])<2),'bob remains aligned with canvas');
            const lab=page.locator('[data-lab=pendulum]');
            if(viewport.width<1024)await page.getByRole('button',{name:'Перейти: График',exact:true}).click();
            else await lab.locator('.workspace-advanced-buttons button').filter({hasText:'График'}).click();
            const chart=lab.locator('[data-fizlab-chart] canvas').first();
            await chart.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
            await page.waitForFunction(painted,await chart.elementHandle());
          }
        }
        await page.evaluate(()=>location.hash='#topics');
        await page.locator('[data-catalog]').waitFor();
        await page.waitForFunction(()=>[...document.querySelectorAll('[data-lab][hidden] canvas')].every(c=>!c.width&&!c.height));
        assert.deepEqual(errors,[]);
      } finally {await ctx.close();}
    }
  } finally {await browser.close();}
});

test('native audio suspends when idle, muting cancels already scheduled sources, new effects still work',browserTest,async()=>{
  const browser=await launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.audioCtxs=[];
      window.oscillators=[];
      const Original=window.AudioContext;
      window.AudioContext=class extends Original{
        constructor(...args){super(...args);window.audioCtxs.push(this);}
        createOscillator(){
          const osc=super.createOscillator(),calls={end:false,stops:0,disconnects:0};
          window.oscillators.push(calls);
          const stop=osc.stop.bind(osc),disconnect=osc.disconnect.bind(osc);
          osc.stop=(...args)=>{calls.stops++;return stop(...args);};
          osc.disconnect=(...args)=>{calls.disconnects++;return disconnect(...args);};
          osc.addEventListener('ended',()=>calls.end=true);
          return osc;
        }
      };
    });
    await page.goto(url);
    await page.locator('[data-catalog-card=lever]').click();
    await page.locator('[data-lab=lever][data-active=true]').waitFor();
    await page.waitForFunction(()=>audioCtxs[0]?.state==='suspended'&&oscillators[0]?.end&&oscillators[0]?.disconnects>0);
    await page.getByRole('button',{name:'Лабораторная работа',exact:true}).click();
    const arm=page.getByRole('slider',{name:'Правое плечо, м'});
    const record=page.getByRole('button',{name:'Записать замер',exact:true});
    await record.click();
    await arm.press('ArrowRight');await record.click();
    await arm.press('ArrowRight');await record.click();
    await arm.press('ArrowLeft');
    await page.locator('[data-report-student-answer]').fill('11,77');
    const before=await page.evaluate(()=>oscillators.length);
    // Mute within the same event turn while the three-part success chime
    // still has future scheduled sources.
    await page.evaluate(()=>{
      [...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Проверить').click();
      document.querySelector('.workspace-sound').click();
    });
    await page.waitForFunction(()=>audioCtxs[0]?.state==='suspended');
    assert.equal(await page.locator('[data-report-answer-form]').getAttribute('data-report-verification'),'ok');
    const voices=await page.evaluate(n=>oscillators.slice(n),before);
    assert.equal(voices.length,3);
    assert.ok(voices.every(v=>v.stops===2&&v.disconnects===1));
    const time=await page.evaluate(()=>audioCtxs[0].currentTime),count=await page.evaluate(()=>oscillators.length);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(()=>audioCtxs[0].currentTime),time);
    await page.getByRole('button',{name:'Проверить',exact:true}).click();
    assert.equal(await page.evaluate(()=>oscillators.length),count);
    await page.getByRole('button',{name:'Включить звук'}).click();
    await page.getByRole('button',{name:'Проверить',exact:true}).click();
    await page.waitForFunction(n=>oscillators.length===n+3&&audioCtxs[0].state==='running',count);
    await page.waitForFunction(n=>oscillators.slice(n).every(x=>x.end&&x.disconnects===1)&&audioCtxs[0].state==='suspended',count);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});
