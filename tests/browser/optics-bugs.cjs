// npm run build:standalone; CHROMIUM_PATH=/path/to/chromium node tests/browser/optics-bugs.cjs
// Optional argument: an alternate local HTML or development server URL.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
  const arg=process.argv[2]||path.join(__dirname,'../../dist-standalone/FizLab.html');
  const root=/^https?:/.test(arg)?arg:pathToFileURL(path.resolve(arg)).href;
  try {
    const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,offline:!/^https?:/.test(root)});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const open=async id=>{await page.goto(root+'#lab/'+id);const lab=page.locator('[data-lab="'+id+'"][data-active="true"]');await lab.waitFor();return lab;};
    const dialogs=[];let accept=false;
    page.on('dialog',async d=>{dialogs.push(d.message());await (accept?d.accept():d.dismiss());});
    const count=lab=>lab.locator('[data-measurement-row="true"]').count();

    let lab=await open('young');
    await lab.getByRole('button',{name:'Записать замер',exact:true}).click();
    assert.equal(await count(lab),1);
    const wavelength=lab.getByRole('slider',{name:'Длина волны, нм',exact:true});
    await wavelength.press('ArrowRight');
    assert.equal(await count(lab),1);
    assert.equal(await wavelength.inputValue(),'532');
    assert.equal(dialogs.length,1);
    accept=true;await wavelength.press('ArrowRight');
    assert.equal(await wavelength.inputValue(),'533');
    assert.equal(await count(lab),0);
    assert.equal(dialogs.length,2);
    // A native touch slide may emit multiple input events after a dialog.
    // Reject the first change, then continue moving that same finger.
    await lab.getByRole('button',{name:'Записать замер',exact:true}).click();
    accept=false;
    const cdp=await ctx.newCDPSession(page);
    const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{...p,id:1}]:[]});
    const point=(rect,x,y)=>({x:rect.x+rect.width*x,y:rect.y+rect.height*y});
    await wavelength.scrollIntoViewIfNeeded();
    const track=await wavelength.boundingBox();
    await touch('touchStart',point(track,.65,.5));
    for(const x of [.7,.75,.8,.85])await touch('touchMove',point(track,x,.5));
    await touch('touchEnd');
    assert.equal(await wavelength.inputValue(),'533');
    assert.equal(await count(lab),1);
    assert.equal(dialogs.length,3,'cancelled slider gesture generated more than one confirmation');
    // A distinct keyboard action is allowed again.
    accept=true;await wavelength.press('ArrowRight');
    assert.equal(await count(lab),0);assert.equal(dialogs.length,4);

    lab=await open('dispersion');
    const target=lab.getByRole('slider',{name:'Визир угломера'});
    await target.press('Home');
    const rec=lab.getByRole('button',{name:'Записать угол'});
    for(let i=0;i<200&&!await rec.isEnabled();i++)await target.press('ArrowRight');
    await rec.click();assert.equal(await count(lab),1);
    await lab.getByRole('button',{name:'Крон BK7',exact:true}).click();
    assert.equal(await count(lab),1);assert.equal(dialogs.length,4);
    accept=false;await lab.getByRole('button',{name:'Флинт F2',exact:true}).click();
    assert.equal(await count(lab),1);assert.equal(dialogs.length,5);
    assert.equal(await lab.getByRole('button',{name:'Крон BK7',exact:true}).getAttribute('aria-pressed'),'true');
    accept=true;await lab.getByRole('button',{name:'Флинт F2',exact:true}).click();
    assert.equal(await count(lab),0);assert.equal(dialogs.length,6);

    lab=await open('refraction');
    const angle=lab.getByRole('spinbutton',{name:'Угол падения α (°)'});
    const slider=lab.getByRole('slider',{name:'Угол падения α (°)'});
    const old=await slider.inputValue();
    await angle.fill('');assert.equal(await slider.inputValue(),old);
    await angle.fill('32,5');assert.equal(await slider.inputValue(),old);
    await angle.press('Enter');assert.equal(await slider.inputValue(),'32.5');
    await angle.fill('13,5');await angle.press('Escape');assert.equal(await angle.inputValue(),'32.5');

    await lab.getByRole('button',{name:'Схема',exact:true}).click();
    let canvas=lab.locator('canvas[aria-label^="Вид сверху: красный"]');
    await canvas.scrollIntoViewIfNeeded();
    let rect=await canvas.boundingBox();
    await touch('touchStart',point(rect,.3,.3));
    assert.notEqual(await slider.inputValue(),'32.5');
    await lab.getByRole('button',{name:'Сбросить',exact:true}).evaluate(el=>el.click());
    await touch('touchMove',point(rect,.08,.4));await touch('touchEnd');
    assert.equal(await slider.inputValue(),'45');

    lab=await open('optics');
    const d=lab.getByRole('spinbutton',{name:'Предмет d (см)'});
    const ds=lab.getByRole('slider',{name:'Предмет d (см)'});
    await d.fill('');assert.equal(await d.inputValue(),'');assert.equal(await ds.inputValue(),'30');
    await d.fill('31,5');await d.press('Enter');assert.equal(await ds.inputValue(),'31.5');

    lab=await open('diffraction');
    canvas=lab.locator('canvas[aria-label^="Вид через решётку"]');await canvas.scrollIntoViewIfNeeded();
    rect=await canvas.boundingBox();
    await touch('touchStart',point(rect,.3,.48));
    const markers=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fizlab:draft:1:diffraction:markers'))?.data);
    const before=await markers();assert.notEqual(before.violet.left,1);
    await lab.getByRole('button',{name:'Красный',exact:true}).evaluate(el=>el.click());
    await touch('touchMove',point(rect,.2,.48));await touch('touchEnd');
    assert.deepEqual(await markers(),before);

    // Seed a long *synthetic test* journal to exercise the exact, bounded
    // assessment evidence without repeatedly moving 52 test reticles.
    const rows=Array.from({length:13},(_,i)=>20+i).flatMap(distanceCm=>['violet','red'].map((edge,i)=>{
      const sin=(i?760:400)/10000;
      const x=Math.round(distanceCm*sin/Math.sqrt(1-sin*sin)*10)/10;
      return {id:'test-'+distanceCm+'-'+edge,edge,distanceCm,linesPerMm:100,order:1,leftCm:-x,rightCm:x};
    }));
    const mean=edge=>(rows.filter(r=>r.edge===edge).reduce((s,r)=>s+10000*r.rightCm/Math.hypot(r.distanceCm,r.rightCm),0)/(rows.length/2)).toFixed(2);
    await page.evaluate(rows=>{
      const set=(key,v)=>localStorage.setItem('fizlab:draft:1:diffraction:'+key,JSON.stringify({version:1,data:v}));
      set('mode','labwork');set('recordsByMode',{labwork:rows,free:[]});
    },rows);
    await page.reload();await lab.waitFor();
    await lab.getByLabel('Средняя длина волны фиолетового света λ, нм').fill(mean('violet'));
    await lab.getByLabel('Средняя длина волны красного света λ, нм').fill(mean('red'));
    await lab.getByRole('button',{name:'Проверить оба результата'}).click();
    const status=lab.locator('form [role=status]');
    assert.match(await status.innerText(),/Обе длины волн и снятые отсчёты согласуются/);
    const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('fizlab:draft:1:diffraction:checkedAttempt'))?.data);
    assert.ok(Array.isArray(stored)&&stored.length>2);
    await page.reload();await lab.waitFor();
    assert.match(await status.innerText(),/Обе длины волн и снятые отсчёты согласуются/);
    await lab.getByLabel('Средняя длина волны фиолетового света λ, нм').fill('123');
    assert.equal(await status.count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS optics: mobile Chromium 390×844, destructive parameter changes, decimal inputs, native touch, long-journal persistence/invalidation.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
