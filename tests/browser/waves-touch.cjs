// npm run build:standalone, then with Playwright available:
// CHROMIUM_PATH=/path/to/chromium node tests/browser/waves-touch.cjs
// Pass an older standalone HTML as argv[2] to reproduce the regression.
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
    await page.addInitScript(()=>{
      window.waveWrites=[];
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        if(key.startsWith('fizlab:draft:1:wave-interference:'))window.waveWrites.push(key.split(':').pop());
        return write.call(this,key,value);
      };
    });
    const file=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../../dist-standalone/FizLab.html'))).href;
    await page.goto(file+'#lab/wave-interference');
    const lab=page.locator('[data-lab="wave-interference"][data-active="true"]');
    const canvas=lab.locator('.wave-basin canvas');
    const reset=lab.locator('.wave-bench-action[aria-label="Сбросить"]');
    const mode=name=>lab.getByRole('button',{name,exact:true});
    const active=()=>canvas.evaluate(c=>c.hasPointerCapture(window.wavePointer));
    await canvas.scrollIntoViewIfNeeded();
    await canvas.evaluate(c=>c.addEventListener('pointerdown',e=>{window.wavePointer=e.pointerId}));
    const cdp=await context.newCDPSession(page);
    const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]});
    const point=async(wx,wy)=>{
      const r=await canvas.boundingBox();
      const p=r.width<515;
      const scale=Math.min((r.width-48)/(p?140:240),(r.height-47)/(p?240:140));
      return {x:r.x+(r.width-(p?140:240)*scale)/2+(p?wy:wx)*scale,y:r.y+(r.height-(p?240:140)*scale)/2+(p?wx:wy)*scale};
    };
    const tapAction=button=>button.evaluate(el=>el.click()); // Toolbar activation while an actual native touch stays captured.
    const writes=()=>page.evaluate(()=>window.waveWrites.slice());
    const clearWrites=()=>page.evaluate(()=>{window.waveWrites.length=0;});
    const saved=field=>page.evaluate(f=>JSON.parse(localStorage.getItem('fizlab:draft:1:wave-interference:'+f))?.data??null,field);
    const emitLost=()=>canvas.evaluate(c=>c.dispatchEvent(new PointerEvent('lostpointercapture',{pointerId:window.wavePointer,bubbles:true})));
    const moved=async()=>{for(let i=0;i<12;i++)await touch('touchMove',await point(112+i,65+i/2));};
    const release=()=>touch('touchEnd');
    // Baseline bug: a stale touch recreates a probe after the reset.
    await touch('touchStart',await point(110,70));await touch('touchMove',await point(115,70));
    assert.equal(await active(),true);
    await tapAction(reset);
    await touch('touchMove',await point(125,75));await release();
    assert.equal(await saved('probe'),null,'A touch from the old attempt recreated a reset probe');
    assert.equal(await lab.locator('[data-probe-amplitude]').count(),0);
    // Keep a recorded point and capture intact if dialog cancelled, then switch.
    await canvas.scrollIntoViewIfNeeded();
    await touch('touchStart',await point(120,70));await release();
    await tapAction(lab.getByRole('button',{name:'Записать точку',exact:true}));
    const finding=lab.locator('[data-wave-finding="enhancement"]');
    assert.equal(await finding.getAttribute('data-completed'),'true');
    const answers=[];
    page.on('dialog',async dialog=>{answers.push(dialog.message());if(answers.length<=2)await dialog.dismiss();else await dialog.accept();});
    await touch('touchStart',await point(123,70));await touch('touchMove',await point(124,70));
    await tapAction(reset);await tapAction(mode('Один источник'));
    assert.equal(answers.length,2);
    assert.equal(await active(),true);assert.equal(await finding.getAttribute('data-completed'),'true');
    await touch('touchMove',await point(126,72));
    await tapAction(mode('Один источник'));assert.equal(answers.length,3);
    await touch('touchMove',await point(121,79));await emitLost();await release();
    assert.equal(await mode('Один источник').getAttribute('aria-pressed'),'true');
    assert.equal(await saved('probe'),null);assert.equal(await active(),false);
    // One finished probe drag writes once, then keyboard stepping stays durable.
    await canvas.scrollIntoViewIfNeeded();await clearWrites();
    await touch('touchStart',await point(111,65));await moved();
    assert.equal((await writes()).filter(k=>k==='probe').length,0,'probe writes while dragging');
    await release();assert.equal((await writes()).filter(k=>k==='probe').length,1);
    const probe=await saved('probe');
    await canvas.focus();await page.keyboard.press('ArrowRight');
    const stepped=await saved('probe');
    assert.equal(stepped.x,probe.x);assert.equal(stepped.y,Math.round((probe.y+1)*10)/10);
    // Source drag: live range readout, no geometry/findings writes per movement.
    await tapAction(mode('Два источника'));await canvas.scrollIntoViewIfNeeded();await clearWrites();
    await touch('touchStart',await point(44,43));
    for(let i=1;i<=12;i++)await touch('touchMove',await point(44+i,43+i));
    const sx=lab.getByRole('slider',{name:'Источник S1, координата x, см'});
    assert.ok(+await sx.inputValue()>50);
    const sourceDuring=await writes();
    assert.equal(sourceDuring.filter(k=>['positions','findings','answer'].includes(k)).length,0,'per-move geometry/finding writes');
    await release();
    assert.equal((await writes()).filter(k=>k==='positions').length,1);
    const geometry=await saved('positions');
    await page.reload();await canvas.waitFor();
    assert.equal(Math.abs(Number(await sx.inputValue())-geometry.double[0].x)<0.11,true);
    // Reset/mode switch in an active source gesture cannot move a new source.
    for(const action of ['mode','reset']){
      await tapAction(reset);await canvas.scrollIntoViewIfNeeded();
      await touch('touchStart',await point(44,43));await touch('touchMove',await point(54,56));
      if(action==='mode')await tapAction(mode('Один источник'));else await tapAction(reset);
      await touch('touchMove',await point(85,77));await release();
      assert.equal(Number(await sx.inputValue()),44);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS (Chromium, 390×844, native touch + toolbar): reset, switch, cancelled/accepted dialog, late capture, single-write drags, keyboard and reload.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
