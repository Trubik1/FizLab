// npm run build:standalone, then with Playwright available:
// CHROMIUM_PATH=/path/to/chromium node tests/browser/electrothermo-deep.cjs
const {chromium}=require('playwright');
const {pathToFileURL}=require('url');
const path=require('path');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 const file=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../../dist-standalone/FizLab.html'))).href;
 const errors=[];
 try{
  // Two real tabs update the same versioned browser drafts, as ordinary
  // students may do when they reopen an experiment or compare measurements.
  const ctx=await browser.newContext({offline:true,viewport:{width:1440,height:900}});
  const first=await ctx.newPage(),second=await ctx.newPage();
  first.on('pageerror',e=>errors.push(e.message));second.on('pageerror',e=>errors.push(e.message));
  const root=(page,id='generator')=>page.locator('[data-lab="'+id+'"][data-active=true]');
  const click=(page,name)=>root(page).getByRole('button',{name,exact:true}).evaluate(el=>el.click());
  const f=page=>root(page).getByRole('slider',{name:'Частота вращения f, Гц'});
  const peak=page=>root(page).getByText('Пиковый вольтметр ℰ₀',{exact:true}).locator('..').innerText();
  const save=page=>root(page).getByRole('button',{name:'В таблицу',exact:true});
  const waitEnabled=async page=>{for(let i=0;i<80;i++){if(await save(page).isEnabled())return;await page.waitForTimeout(100);}throw Error('No full observed period');};
  await first.goto(file+'#lab/generator');await click(first,'Лабораторная работа');await waitEnabled(first);
  // Fill the old 2-Hz trace with more than a second of simulated data, so
  // before the fix that trace also satisfied the 1-Hz "complete period" gate.
  await first.waitForTimeout(1800);await click(first,'Пауза');
  assert.match(await peak(first),/2\.51 В/);
  await second.goto(file+'#lab/generator');await f(second).press('Home');await f(second).press('ArrowRight');await f(second).press('ArrowRight');
  for(let i=0;i<30&&await f(first).inputValue()!=='1';i++)await first.waitForTimeout(50);
  assert.equal(await f(first).inputValue(),'1');
  assert.equal(await save(first).isEnabled(),false,'the old 2-Hz samples were eligible for a 1-Hz observation');
  assert.match(await peak(first),/Ожидание оборота/);
  await click(first,'Продолжить');await waitEnabled(first);await click(first,'Пауза');
  assert.match(await peak(first),/1\.26 В/);
  await save(first).evaluate(el=>el.click());assert.equal(await root(first).locator('[data-measurement-row=true]').first().innerText().then(s=>s.trim().replace(/\s+/g,' ')),'1.0 1.26');
  // Activity reactivation must not adopt a history from another frequency.
  await first.goto(file+'#lab/capacitor');await root(first,'capacitor').waitFor();
  await f(second).press('Home');for(let i=0;i<4;i++)await f(second).press('ArrowRight');
  await first.goto(file+'#lab/generator');await root(first).waitFor();
  assert.equal(await f(first).inputValue(),'2');assert.equal(await save(first).isEnabled(),false);
  assert.match(await peak(first),/Ожидание оборота/);
  await f(first).press('Home');assert.equal(await f(first).inputValue(),'0');
  assert.equal(await save(first).isEnabled(),false);assert.match(await peak(first),/Нет вращения/);
  await ctx.close();
  console.log('generator cross-tab, mode restoration and zero-frequency checks passed');
  // Real mobile touch events with reset/view controls invoked while the
  // initial contact is still held (no mocked pointer ownership).
  const mobile=await browser.newContext({offline:true,viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const page=await mobile.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  const cdp=await mobile.newCDPSession(page);
  for(const id of ['circuits','capacitor']){
   await page.goto(file+'#lab/'+id);const lab=root(page,id);
   const action=name=>lab.getByRole('button',{name,exact:true}).evaluate(el=>el.click());
   const state=()=>lab.getByRole('button',{name:id==='circuits'?/Ключ (замкнут|разомкнут)/:/^(Подключён|Изолирован)$/}).innerText();
   await action('Схема');
   const canvas=lab.locator(id==='circuits'?'canvas[aria-label^="Схема цепи"]':'canvas[aria-label^="Две обкладки"]');
   await canvas.scrollIntoViewIfNeeded();await page.waitForTimeout(100);
   const {x,y,width:w,height:h}=await canvas.boundingBox();
   let hit;
   if(id==='circuits'){
    const boardW=Math.min(w-14,660),bx=(w-boardW)/2,wide=Math.min(1,Math.max(0,(boardW-270)/320));
    hit={x:x+(bx+boardW*.34+bx+boardW*(.85+.015*wide))/2,y:y+h-66,id:1};
   }else{
    const stageW=Math.min(w-12,700),margin=(w-stageW)/2,cy=(32+h-25)/2-5,wide=Math.min(1,Math.max(0,(stageW-270)/350)),plateW=Math.max(54,Math.min(stageW-170,338)*.8),gapPx=(43+1/3*75)*(1+wide*.19),thick=11+4*wide,topLead=cy-gapPx/2-thick/2,bladeEnd=w/2-plateW/2-6,bladeStart=Math.max(margin+21+18*wide+8,bladeEnd-25-7*wide);
    hit={x:x+(bladeStart+bladeEnd)/2,y:y+topLead,id:1};
   }
   const down=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[hit]});
   const up=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   const initial=id==='circuits'?'Ключ замкнут':'Подключён',opposite=id==='circuits'?'Ключ разомкнут':'Изолирован';
   assert.equal(await state(),initial);
   await down();await up();assert.equal(await state(),opposite);
   await down();await up();assert.equal(await state(),initial);
   await down();await action('Сбросить');await up();assert.equal(await state(),initial,'stale release toggled reset apparatus');
   await down();await action('3D-стенд');await action('Схема');await page.waitForTimeout(100);await up();assert.equal(await state(),initial,'stale release toggled replacement view');
   await down();await up();assert.equal(await state(),opposite,'new deliberate tap was blocked');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS (Chromium mobile/desktop): generator sample identity + cross-tab restoration; stale circuit/capacitor touch after reset or view change; normal new contacts.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
