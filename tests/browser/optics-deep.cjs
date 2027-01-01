// npm run build:standalone; CHROMIUM_PATH=/path/to/chromium node tests/browser/optics-deep.cjs
// Optional argument: an alternate local HTML or development server URL.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
  const arg=process.argv[2]||path.join(__dirname,'../../dist-standalone/FizLab.html');
  const root=/^https?:/.test(arg)?arg:pathToFileURL(path.resolve(arg)).href;
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,offline:!/^https?:/.test(root)});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await page.addInitScript(()=>{
      window.angleWrites=[];
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        if(key==='fizlab:draft:1:polarization:angle')window.angleWrites.push(JSON.parse(value).data);
        return write.call(this,key,value);
      };
    });
    const open=async id=>{await page.goto(root+'#lab/'+id);const lab=page.locator('[data-lab="'+id+'"][data-active="true"]');await lab.waitFor();return lab;};
    for(const id of ['young','dispersion']){
      const lab=await open(id);
      const add=lab.getByRole('button',{name:id==='young'?'Записать замер':'Записать угол',exact:true});
      if(id==='dispersion'){
        const cursor=lab.getByRole('slider',{name:'Визир угломера'});
        await cursor.press('Home');
        for(let i=0;i<200&&!await add.isEnabled();i++)await cursor.press('ArrowRight');
      }
      await add.click();
      const row=lab.locator('[data-measurement-row="true"]').first();
      const report=page.locator('dialog.fizlab-report-dialog[open]');
      const openReport=async()=>{
        await page.getByRole('button',{name:'Открыть отчёт по опыту',exact:true}).click();
        await report.waitFor();
        const picker=report.locator('.real-comparison-screen select');
        const options=await picker.locator('option').allTextContents();
        await picker.selectOption({index:options.findIndex(x=>x.includes(id==='young'?'x, мм':'δ, °'))});
        return report.getByLabel('Реальный результат, замер 1');
      };
      const close=()=>report.getByRole('button',{name:'Закрыть отчёт'}).click();
      const orig=await row.getAttribute('data-measurement-id');assert.ok(orig);
      let field=await openReport();await field.fill('12,34');await field.blur();await close();
      await page.reload();await lab.waitFor();
      assert.equal(await row.getAttribute('data-measurement-id'),orig);
      field=await openReport();assert.equal(await field.inputValue(),'12,34');await close();
      await add.click();const next=await row.getAttribute('data-measurement-id');assert.ok(next&&next!==orig);
      field=await openReport();assert.equal(await field.inputValue(),'');await close();
      // Emulate an existing pre-ID draft in the same isolated browser.
      await page.evaluate(id=>{
        const key='fizlab:draft:1:'+id+':'+(id==='young'?'recordsByMode':'records');
        const state=JSON.parse(localStorage.getItem(key));
        const active=id==='young'?state.data.free:state.data;
        active.forEach(row=>delete row.id);
        localStorage.setItem(key,JSON.stringify(state));
      },id);
      await page.reload();await lab.waitFor();
      assert.equal(await row.getAttribute('data-measurement-id'),null);
      field=await openReport();await field.fill('15,01');await field.blur();await close();
      await add.click();assert.ok(await row.getAttribute('data-measurement-id'));
      field=await openReport();assert.equal(await field.inputValue(),'');
      assert.match(await report.locator('.real-comparison-rows').innerText(),/Старый ввод: 15,01/);
      assert.equal(await report.getByRole('button',{name:'Скачать сравнение CSV'}).isEnabled(),false);
      await close();
    }

    const lab=await open('polarization');
    const slider=lab.getByRole('slider',{name:'Угол между осями θ'});
    const canvas=lab.locator('canvas[aria-label^="Трёхмерная оптическая скамья. Лампа"]');
    await canvas.scrollIntoViewIfNeeded();
    const box=await canvas.boundingBox(),cdp=await ctx.newCDPSession(page);
    // Transform points on the visible analyzer dial through the bench camera.
    // These are actual native Chromium touch events, with a toolbar command
    // activated while the finger stays captured.
    const sub=(a,b)=>a.map((v,i)=>v-b[i]);
    const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
    const norm=a=>a.map(v=>v/Math.hypot(...a));
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const direction=norm([-.59,.47,.77]),right=norm(cross([0,1,0],direction)),up=norm(cross(direction,right));
    const at=[-5,14,0],bounds=[];
    for(const x of [-66,56])for(const y of [0,36])for(const z of [-15,15])bounds.push([x,y,z]);
    const xs=bounds.map(v=>dot(sub(v,at),right)),ys=bounds.map(v=>dot(sub(v,at),up));
    const loX=Math.min(...xs),hiX=Math.max(...xs),loY=Math.min(...ys),hiY=Math.max(...ys);
    const scale=Math.min((box.width-20)/(hiX-loX),(box.height-100)/(hiY-loY));
    const px=box.width/2-(loX+hiX)*scale/2,py=(box.height+14)/2+(loY+hiY)*scale/2;
    const touch=async(type,angle)=>{
      let point;
      if(angle!==undefined){
        const a=angle*Math.PI/180,v=[6.8,19+7*Math.cos(a),7*Math.sin(a)];
        point={x:box.x+px+dot(sub(v,at),right)*scale,y:box.y+py-dot(sub(v,at),up)*scale,id:1};
      }
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
    };
    await touch('touchStart',40);await touch('touchMove',50);
    assert.ok(Number(await slider.inputValue())>30);
    await lab.getByRole('button',{name:'Сбросить',exact:true}).evaluate(el=>el.click());
    await touch('touchMove',70);await touch('touchEnd');assert.equal(await slider.inputValue(),'0');

    await page.evaluate(()=>window.angleWrites.length=0);
    await lab.getByRole('button',{name:'Продолжить',exact:true}).click();
    await page.waitForFunction(()=>Number(document.querySelector('[data-lab="polarization"] input[aria-label="Угол между осями θ"]').value)>8);
    assert.equal(await page.evaluate(()=>window.angleWrites.length),0);
    await lab.getByRole('button',{name:'Пауза',exact:true}).click();
    const stopped=await slider.inputValue();
    assert.deepEqual(await page.evaluate(()=>window.angleWrites),[Number(stopped)]);
    await page.reload();await lab.waitFor();assert.equal(await slider.inputValue(),stopped);
    assert.deepEqual(errors,[]);
    console.log('PASS optical provenance, legacy hints, analyzer reset and transient rotation, Chromium touch 390×844.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
