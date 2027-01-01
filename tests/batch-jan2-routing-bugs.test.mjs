import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

test('route entries distinguish revisits and listen to both browser history events',async()=>{
  const app=await readFile(new URL('../src/App.tsx',import.meta.url),'utf8');
  assert.match(app,/fizlabEntry:newEntryKey\(\)/);
  assert.match(app,/addEventListener\('popstate',onHistory\)/);
  assert.match(app,/addEventListener\('hashchange',onHistory\)/);
  assert.match(app,/positions\.current\.get\(currentEntry\.current/);
  assert.match(app,/currentHash\.current==='#topics'/);
  assert.match(app,/history\.scrollRestoration = restore/);
});

// Optional browser regression. To exercise final portable HTML:
 // FIZLAB_ROUTE_TEST_HTML=dist-standalone/FizLab.html CHROMIUM_PATH=/path/to/chromium node --test tests/batch-jan2-routing-bugs.test.mjs
 // Or set FIZLAB_ROUTE_TEST_URL to an already-running Vite preview.
const url = process.env.FIZLAB_ROUTE_TEST_URL ??
  (process.env.FIZLAB_ROUTE_TEST_HTML ? pathToFileURL(path.resolve(process.env.FIZLAB_ROUTE_TEST_HTML)).href : null);
test('browser history restores intro, catalog and exact experiment position at mobile and desktop sizes',{
  skip:!url,timeout:60000,
},async()=>{
  const {chromium}=createRequire(import.meta.url)('playwright');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage']});
  try {
    for(const viewport of [{width:320,height:740},{width:390,height:844},{width:1280,height:720}]){
      const ctx=await browser.newContext({viewport,hasTouch:viewport.width<600,isMobile:viewport.width<600,reducedMotion:'reduce'});
      try {
        const page=await ctx.newPage(),errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await page.goto(url+'#topics');
        const heading=page.locator('#topics');
        await page.waitForFunction(()=>Math.abs(document.querySelector('#topics')?.getBoundingClientRect().top??10000)<2);
        await page.goto(url);
        const cta=page.locator('.home-copy a');
        await cta.focus();await cta.press('Enter');
        await page.waitForFunction(()=>location.hash==='#topics'&&document.activeElement?.id==='topics');
        const top=await page.evaluate(()=>scrollY);
        assert.ok(top>100);
        await page.goBack();
        await page.waitForFunction(()=>!location.hash&&scrollY<2);
        assert.equal(await cta.evaluate(el=>document.activeElement===el),true);
        await page.goForward();
        await page.waitForFunction(y=>location.hash==='#topics'&&Math.abs(scrollY-y)<2,top);
        assert.equal(await heading.evaluate(el=>document.activeElement===el),true);

        const card=page.locator('[data-catalog-card=pendulum]');
        await card.click();
        const active=page.locator('[data-lab=pendulum][data-active=true]');
        await active.waitFor();
        const length=active.getByRole('slider',{name:'Длина нити, м'});
        await length.press('ArrowRight');
        const adjustedLength=await length.inputValue();
        await active.locator('.workspace-theory').scrollIntoViewIfNeeded();
        const oldScroll=await page.evaluate(()=>scrollY);
        assert.ok(oldScroll>100);
        await page.locator('.workspace-menu-button').click();
        await page.getByRole('searchbox',{name:'Поиск опытов'}).fill('опыт юнга');
        await page.locator('.workspace-sidebar[open] a[href="#lab/young"]').click();
        await page.locator('[data-lab=young][data-active=true]').waitFor();
        await page.evaluate(()=>window.scrollTo(0,320));
        const otherScroll=await page.evaluate(()=>scrollY);
        await page.goBack();
        await active.waitFor();
        await page.waitForFunction(y=>Math.abs(scrollY-y)<2,oldScroll);
        assert.equal(await length.inputValue(),adjustedLength);
        assert.equal(await page.locator('[data-lab=young]').evaluate(el=>el.hidden),true);
        await page.goForward();
        await page.locator('[data-lab=young][data-active=true]').waitFor();
        await page.waitForFunction(y=>Math.abs(scrollY-y)<2,otherScroll);
        await page.goBack();
        await active.waitFor();
        await page.getByRole('button',{name:'К списку опытов'}).click();
        await card.waitFor();
        assert.equal(await card.evaluate(el=>document.activeElement===el),true);
        // Opening an experiment again is a *new* entry, not a browser restoration.
        await card.click();await active.waitFor();
        await page.waitForFunction(()=>scrollY<2);
        assert.equal(await length.inputValue(),adjustedLength);
        await page.getByRole('button',{name:'Открыть отчёт по опыту'}).click();
        await page.locator('dialog.fizlab-report-dialog[open]').waitFor();
        await page.goBack();
        await card.waitFor();
        assert.equal(await page.locator('dialog[open]').count(),0);
        assert.equal(await card.evaluate(el=>document.activeElement===el),true);
        assert.deepEqual(errors,[]);
      } finally {await ctx.close();}
    }
  } finally {await browser.close();}
});
