// npm run build:standalone; CHROMIUM_PATH=/path/to/chromium node tests/browser/wave-protection.cjs
// Pass an older standalone HTML to reproduce the loss of observations.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try {
    const context=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},offline:true});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const file=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../../dist-standalone/FizLab.html'))).href;
    await page.goto(file+'#lab/wave-interference');
    const lab=page.locator('[data-lab="wave-interference"][data-active="true"]');
    const canvas=lab.locator('.wave-basin canvas');
    const finding=lab.locator('[data-wave-finding="enhancement"]');
    const wavelength=lab.getByRole('slider',{name:'Длина волны, см'});
    const speed=lab.getByRole('slider',{name:'Скорость волн, см/с'});
    const source=lab.getByRole('slider',{name:'Источник S1, координата x, см'});
    const cdp=await context.newCDPSession(page);
    const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]});
    const point=async(wx,wy)=>{
      const r=await canvas.boundingBox();
      const p=r.width<515;
      const scale=Math.min((r.width-48)/(p?140:240),(r.height-47)/(p?240:140));
      return {x:r.x+(r.width-(p?140:240)*scale)/2+(p?wy:wx)*scale,y:r.y+(r.height-(p?240:140)*scale)/2+(p?wx:wy)*scale};
    };
    const saved=field=>page.evaluate(f=>JSON.parse(localStorage.getItem('fizlab:draft:1:wave-interference:'+f))?.data??null,field);
    const record=async()=>{
      await canvas.scrollIntoViewIfNeeded();
      await touch('touchStart',await point(120,70));await touch('touchEnd');
      await lab.getByRole('button',{name:'Записать точку',exact:true}).evaluate(el=>el.click());
      assert.equal(await finding.getAttribute('data-completed'),'true');
    };
    await record();
    const initial=await saved('findings');
    const prompts=[];
    let accept=false;
    page.on('dialog',async dialog=>{prompts.push(dialog.message());await (accept?dialog.accept():dialog.dismiss());});

    // All keyboard range adjustments can invalidate recorded evidence.
    for(const slider of [wavelength,speed,source]){
      const before=await slider.inputValue(),number=prompts.length;
      await slider.press('ArrowRight');
      assert.equal(prompts.length,number+1,'Changing an experiment silently loses the journal');
      assert.equal(await slider.inputValue(),before,'Cancelled change reached the simulation');
      assert.deepEqual(await saved('findings'),initial,'Cancelled change erased observations');
      assert.equal(await finding.getAttribute('data-completed'),'true');
    }

    // Pointer-driven range editing and subsequent movement are one rejected gesture.
    await wavelength.scrollIntoViewIfNeeded();
    const rangeBox=await wavelength.boundingBox();
    const count=prompts.length;
    const atRange=fraction=>({x:rangeBox.x+rangeBox.width*fraction,y:rangeBox.y+rangeBox.height/2});
    await touch('touchStart',atRange(.7));
    await touch('touchMove',atRange(.85));
    await touch('touchEnd');
    assert.equal(prompts.length,count+1,'One prompt for an entire rejected range gesture');
    assert.equal(Number(await wavelength.inputValue()),18);
    assert.deepEqual(await saved('findings'),initial);

    // Reject a native source drag with actual motion. Only one prompt.
    await canvas.scrollIntoViewIfNeeded();
    const n=prompts.length;
    await touch('touchStart',await point(44,43));
    await touch('touchMove',await point(50,50));
    await touch('touchMove',await point(60,55));
    await touch('touchEnd');
    assert.equal(prompts.length,n+1);
    assert.equal(Number(await source.inputValue()),44);
    assert.deepEqual(await saved('findings'),initial);

    // Accepted parameter change must invalidate the old context; it cannot reappear.
    accept=true;
    await wavelength.press('ArrowRight');
    assert.equal(Number(await wavelength.inputValue()),19);
    assert.equal(await finding.getAttribute('data-completed'),'false');
    await wavelength.press('ArrowLeft');
    assert.equal(Number(await wavelength.inputValue()),18);
    assert.equal(await finding.getAttribute('data-completed'),'false');
    await page.reload();
    assert.equal(await finding.getAttribute('data-completed'),'false');

    // The source is not locked: accept once, move freely, invalidate only on release.
    await record();
    const beforeSource=prompts.length;
    await canvas.scrollIntoViewIfNeeded();
    await touch('touchStart',await point(44,43));
    await touch('touchMove',await point(52,50));
    await touch('touchMove',await point(60,55));
    assert.equal(prompts.length,beforeSource+1);
    assert.equal(await finding.getAttribute('data-completed'),'true');
    await touch('touchEnd');
    assert.equal(await finding.getAttribute('data-completed'),'false');
    assert.ok(Number(await source.inputValue())>50);
    await lab.getByRole('button',{name:'Сбросить',exact:true}).evaluate(el=>el.click());

    // A settings change from another tab cancels an already captured probe.
    const other=await context.newPage();
    await other.goto(file+'#lab/wave-interference');
    await other.locator('.wave-basin canvas').waitFor();
    await page.bringToFront();
    await canvas.scrollIntoViewIfNeeded();
    await canvas.evaluate(c=>c.addEventListener('pointerdown',e=>{window.heldWavePointer=e.pointerId}));
    await touch('touchStart',await point(110,70));await touch('touchMove',await point(115,72));
    assert.equal(await canvas.evaluate(c=>c.hasPointerCapture(window.heldWavePointer)),true);
    await other.getByRole('button',{name:'Один источник',exact:true}).evaluate(el=>el.click());
    await page.waitForFunction(()=>document.querySelector('[data-lab="wave-interference"] button[aria-pressed=true]')?.textContent==='Один источник');
    await touch('touchMove',await point(128,75));await touch('touchEnd');
    assert.equal(await saved('probe'),null,'A probe from a prior tab context overwrote the current one');
    await other.close();
    assert.deepEqual(errors,[]);
    console.log('PASS: protected recorded waves against keyboard ranges and touch-source edits; accepted new settings invalidate the old context.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
