// Optional: npm run build:standalone; CHROMIUM_PATH=/path/to/chromium node tests/browser/wave-report-identity.cjs
// Pass an older standalone HTML as argv[2] to reproduce unintended report reuse.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try {
    const context=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},offline:true});
    const page=await context.newPage();const errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    const artifact=path.resolve(process.argv[2]||path.join(__dirname,'../../dist-standalone/FizLab.html'));
    await page.goto(pathToFileURL(artifact).href+'#lab/wave-interference');
    const lab=page.locator('[data-lab="wave-interference"][data-active="true"]');
    const canvas=lab.locator('.wave-basin canvas');
    const row=lab.locator('[data-wave-finding="enhancement"]');
    const report=page.locator('dialog.fizlab-report-dialog[open]');
    const open=page.getByRole('button',{name:'Открыть отчёт по опыту',exact:true});
    const conclusion=report.getByLabel('Ваш вывод');
    const close=()=>report.getByRole('button',{name:'Закрыть отчёт'}).click();
    const cdp=await context.newCDPSession(page);
    const record=async()=>{
      await canvas.scrollIntoViewIfNeeded();
      const r=await canvas.boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2,id:1}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await lab.getByRole('button',{name:'Записать точку',exact:true}).evaluate(el=>el.click());
      assert.equal(await row.getAttribute('data-completed'),'true');
      return row.getAttribute('data-measurement-id');
    };
    const firstId=await record(),firstText=await row.innerText();
    await open.click();
    const previousConclusion='ТЕСТ: вывод из первой серии';
    await conclusion.fill(previousConclusion);await close();
    await page.reload();await row.waitFor();
    assert.equal(await row.getAttribute('data-measurement-id'),firstId,'Reload changed the identity of a recorded point');
    await open.click();assert.equal(await conclusion.inputValue(),previousConclusion,'Same saved observation lost its own report');await close();
    await lab.getByRole('button',{name:'Сбросить',exact:true}).evaluate(el=>el.click());
    const secondId=await record();
    assert.equal(await row.innerText(),firstText,'Re-recording did not produce identical shown evidence');
    await open.click();
    assert.notEqual(await conclusion.inputValue(),previousConclusion,'A previous conclusion was attributed to a newly recorded point');
    assert.ok(firstId&&secondId&&firstId!==secondId,'Recorded points need stable, distinct IDs');
    const archive=report.getByRole('button',{name:/Посмотреть текст прошлых черновиков/});
    assert.ok(await archive.isVisible(),'The old draft must remain available, not be deleted');
    await archive.click();
    assert.ok((await report.locator('textarea[readonly]').evaluateAll(els=>els.map(el=>el.value))).includes(previousConclusion));
    assert.deepEqual(errors,[]);
    console.log('PASS: identical measurements from distinct wave attempts have distinct report drafts; previous text is recoverable.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
