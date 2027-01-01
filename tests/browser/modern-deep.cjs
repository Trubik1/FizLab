// npm run build:standalone && CHROMIUM_PATH=/path/to/chromium node tests/browser/modern-deep.cjs
// Optional argv[2]: path to a different standalone HTML. Uses a fresh offline browser context only.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try {
    const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:1,offline:true});
    const errors=[];
    const file=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../../dist-standalone/FizLab.html'))).href;
    const open=async id=>{
      const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
      await page.goto(file+'#lab/'+id);
      const lab=page.locator('[data-lab="'+id+'"][data-active=true]');
      await lab.waitFor();return {page,lab};
    };
    const restore=async ({page,lab},id,fields)=>{
      await page.evaluate(({id,fields})=>{
        for(const [key,data] of Object.entries(fields)){
          localStorage.setItem('fizlab:draft:1:'+id+':'+key,JSON.stringify({version:1,data}));
        }
      },{id,fields});
      await page.reload();await lab.waitFor();
    };
    const record=lab=>lab.getByRole('button',{name:'В таблицу',exact:true});
    const row=lab=>lab.locator('tr[data-measurement-row=true]').first();
    const chamber=lab=>lab.locator('canvas[aria-label^=Статистическая]');
    const a=await open('radioactive-decay');await a.lab.getByRole('button',{name:'Пауза',exact:true}).click();
    const b=await open('radioactive-decay');await b.lab.getByRole('button',{name:'Пауза',exact:true}).click();
    // Two genuine browser tabs share storage. A paused sample cannot retain
    // >64 alive nuclei after the other tab creates a new 64-nucleus sample.
    await b.lab.getByRole('button',{name:'Начальное число ядер: 64',exact:true}).click();
    await a.page.bringToFront();
    await a.page.waitForFunction(()=>document.querySelector('[data-lab=radioactive-decay][data-active=true] canvas[aria-label^=Статистическая]')?.getAttribute('aria-label')?.includes('Начальное число ядер 64'));
    assert.match(await chamber(a.lab).getAttribute('aria-label'),/Начальное число ядер 64, осталось 64, распалось 0/);
    const journal=a.lab.getByRole('button',{name:'Замеры',exact:true});
    if(await journal.count()&&await journal.getAttribute('aria-expanded')==='false')await journal.click();
    await record(a.lab).click();
    assert.equal(await row(a.lab).locator('td').nth(1).innerText(),'64');
    await restore(a,'radioactive-decay',{mode:'labwork',initialCount:64,records:[],halfObservation:null});
    assert.match(await chamber(a.lab).getAttribute('aria-label'),/Начальное число ядер 1024, осталось 1024/);
    await a.page.close();await b.page.close();

    const c=await open('photoelectric');
    // Simulate a partially saved older draft: all field values are individually
    // legal but the guided controls would previously be disabled and unusable.
    await restore(c,'photoelectric',{mode:'labwork',wavelengthNm:650,intensityPct:0,seriesRecords:[]});
    assert.equal(await c.lab.getByRole('slider',{name:'Длина волны, нм'}).inputValue(),'360');
    assert.equal(await c.lab.getByRole('slider',{name:'Интенсивность света, %'}).inputValue(),'80');
    const voltage=c.lab.getByRole('slider',{name:'Напряжение, В'});
    await voltage.fill('-1.1');await record(c.lab).click();
    await voltage.fill('-1');await record(c.lab).click();
    assert.equal(await c.lab.locator('form[data-report-answer-form] button').isEnabled(),true);
    await c.page.close();

    const d=await open('astronomy');
    await restore(d,'astronomy',{mode:'labwork',starMassSolar:3,isRadialFall:true,semiMajorAu:1});
    const axis=d.lab.getByRole('spinbutton',{name:'Большая полуось — число, а.е.'});
    assert.equal(await d.lab.getByRole('slider',{name:'Масса звезды, солнечные массы'}).inputValue(),'1');
    assert.equal(await axis.isEnabled(),true);
    await d.lab.getByRole('button',{name:'Начать замер оборота'}).click();
    await axis.fill('1.6');await axis.press('Enter');await axis.fill('1');await axis.press('Enter');
    assert.equal(await d.lab.getByText('Поставьте планету на метку и запустите секундомер.',{exact:true}).count(),1);
    await d.lab.getByRole('button',{name:'Начать замер оборота'}).click();
    await d.lab.getByText(/^Оборот завершён:/).waitFor({timeout:20000});
    await d.page.close();

    const g=await open('eclipses');
    await restore(g,'eclipses',{mode:'labwork',moonRadiusDeg:.23,inside:.1,outside:.11,phaseDeg:0});
    assert.equal(await g.lab.locator('form[data-report-answer-form] button').isEnabled(),false);
    const offset=g.lab.getByRole('slider',{name:'Поперечное смещение, градусы'});
    await offset.fill('0.544');await g.lab.getByRole('button',{name:'Записать: диски перекрываются'}).click();
    await offset.fill('0.546');await g.lab.getByRole('button',{name:'Записать: диски разошлись'}).click();
    assert.equal(await g.lab.locator('form[data-report-answer-form] button').isEnabled(),true);
    assert.deepEqual(errors,[]);
    console.log('Modern restore/multi-tab checks passed: decay sample, prescribed settings, orbital clock, eclipse contact.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
