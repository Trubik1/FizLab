// Optional: npm run build:standalone; CHROMIUM_PATH=/path/to/chromium node tests/browser/all-lab-modes.cjs
// Pass a specific HTML as argv[2]. All browser contexts and measurements are synthetic/offline.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs/promises');
const assert=require('node:assert/strict');

(async()=>{
  const artifact=path.resolve(process.argv[2]||path.join(__dirname,'../../dist-standalone/FizLab.html'));
  const registry=await fs.readFile(path.join(__dirname,'../../src/labs/registry.ts'),'utf8');
  const ids=[...registry.matchAll(/\bid:\s*'([a-z-]+)'/g)].map(m=>m[1]);
  assert.equal(ids.length,24);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  const failures=[],notes=[];
  const file=pathToFileURL(artifact).href;
  try {
    for(const id of ids) {
      const ctx=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},offline:true});
      const page=await ctx.newPage();
      const errors=[],requests=[];
      await ctx.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});
      page.on('pageerror',e=>errors.push(e.message));
      page.on('dialog',d=>d.accept());
      try {
        await page.goto(file+'#lab/'+id);
        const lab=page.locator('[data-lab="'+id+'"][data-active="true"]');
        await lab.waitFor();
        const report=page.locator('dialog.fizlab-report-dialog[open]');
        const open=page.getByRole('button',{name:'Открыть отчёт по опыту',exact:true});
        const readReport=async(mode)=>{
          await open.click();await report.waitFor();
          const title=(await report.locator('h1').innerText()).trim();
          assert.ok(title.length>0);
          assert.ok((await report.locator('.fizlab-report-meta').innerText()).includes(mode),id+': incorrect mode in report');
          const recorded=await report.locator('.fizlab-report-count').count()
            ? Number((await report.locator('.fizlab-report-count').innerText()).match(/\d+/)?.[0])
            : 0;
          assert.ok(Number.isInteger(recorded)&&recorded>=0,id+': invalid recorded count');
          assert.ok(await report.locator('.fizlab-report-source').innerText(),id+': provenance missing');
          await page.keyboard.press('Escape');
          await report.waitFor({state:'hidden'});
          assert.equal(await open.evaluate(el=>document.activeElement===el),true,id+': report did not restore focus');
          return recorded;
        };
        if(id==='wave-interference'){
          const count=await readReport('Мини-опыт');
          assert.equal(count,0);
          await page.reload();await lab.waitFor();await readReport('Мини-опыт');
          notes.push({id,guided:0,free:0});
        }else{
          const guided=lab.getByRole('button',{name:'Лабораторная работа',exact:true});
          const free=lab.getByRole('button',{name:'Свободный опыт',exact:true});
          await guided.click();
          assert.equal(await guided.getAttribute('aria-pressed'),'true');
          const before=await readReport('Лабораторная работа');
          assert.equal(before,0,id+': fresh guided report contains unrecorded observations');
          await page.reload();await lab.waitFor();
          assert.equal(await guided.getAttribute('aria-pressed'),'true',id+': guided mode lost after reload');
          const restored=await readReport('Лабораторная работа');
          assert.equal(restored,before,id+': unexpected recorded evidence after reload');
          await lab.getByRole('button',{name:'Сбросить',exact:true}).click();
          const reset=await readReport('Лабораторная работа');
          assert.equal(reset,0,id+': reset report contains unrecorded observations');
          await free.click();assert.equal(await free.getAttribute('aria-pressed'),'true');
          const freeCount=await readReport('Свободный опыт');
          assert.equal(freeCount,0,id+': fresh free report contains unrecorded observations');
          await page.reload();await lab.waitFor();
          assert.equal(await free.getAttribute('aria-pressed'),'true',id+': free mode lost after reload');
          assert.equal(await readReport('Свободный опыт'),freeCount,id+': free evidence changed after reload');
          notes.push({id,guided:before,reset,free:freeCount});
        }
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,id+': width overflow');
        assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
        console.log('PASS',id,JSON.stringify(notes.at(-1)));
      }catch(e){failures.push({id,message:String(e.message),errors,requests});console.error('FAIL',id,e.message);}
      finally{await ctx.close();}
    }
    console.log(JSON.stringify({passed:notes.length,failures,notes},null,2));
    assert.deepEqual(failures,[]);
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
