// npm run build:standalone, then with Playwright available:
// CHROMIUM_PATH=/path/to/chromium node tests/browser/electrothermo-bugs.cjs
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 const file=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../../dist-standalone/FizLab.html'))).href;
 const errors=[];
 try{
  const mobile=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},offline:true});
  const page=await mobile.newPage();page.on('pageerror',e=>errors.push(e.message));
  const goto=async(p,id)=>{await p.goto(file+'#lab/'+id);const lab=p.locator('[data-lab="'+id+'"][data-active=true]');await lab.waitFor();return lab;};
  const action=(lab,name)=>lab.getByRole('button',{name,exact:true}).evaluate(el=>el.click());
  const volume=lab=>lab.getByRole('slider',{name:'Объём, литры',exact:true});
  let lab=await goto(page,'gas-laws');
  const handle=lab.getByRole('slider',{name:'Поршень — объём газа'});
  const cdp=await mobile.newCDPSession(page);
  let pt;
  const start=async()=>{
    await handle.scrollIntoViewIfNeeded();
    const box=await handle.boundingBox();
    pt={x:box.x+box.width/2,y:box.y+box.height/2,id:1};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});
  };
  const move=dy=>cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...pt,y:pt.y+dy}]});
  const end=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  // True captured mobile touch kept down while a toolbar action is activated.
  await start();await move(-30);assert.ok(+await volume(lab).inputValue()>1);
  await action(lab,'Сбросить');assert.equal(+await volume(lab).inputValue(),1);
  await move(-65);await end();assert.equal(+await volume(lab).inputValue(),1,'old touch changed a reset apparatus');
  await start();await move(-20);await action(lab,'p = const');await action(lab,'T = const');
  const restored=await volume(lab).inputValue();
  await move(-60);await end();assert.equal(await volume(lab).inputValue(),restored);
  // A fresh touch can still control the replacement apparatus.
  await start();await move(-35);await end();assert.ok(+await volume(lab).inputValue()>+restored);
  // An old free-experiment contact cannot affect a freshly selected lab work.
  await start();await move(-20);await action(lab,'Лабораторная работа');assert.equal(+await volume(lab).inputValue(),1);
  await move(-70);await end();assert.equal(+await volume(lab).inputValue(),1);
  await mobile.close();
  console.log("gas touch checks complete");

  const desktop=await browser.newContext({viewport:{width:1440,height:900},offline:true});
  const p=await desktop.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  lab=await goto(p,'circuits');
  const r=lab.getByRole('spinbutton',{name:'Внутреннее сопротивление r — число, Ом'});
  const slider=lab.getByRole('slider',{name:'Внутреннее сопротивление r, Ом'});
  await r.fill('2.5');assert.equal(await slider.inputValue(),'1');await r.press('Escape');await r.press('Tab');assert.equal(await slider.inputValue(),'1');
  await r.fill('2,3');await r.press('Enter');assert.equal(await slider.inputValue(),'2.3');
  await r.press('ArrowUp');assert.equal(await slider.inputValue(),'2.4');
  await r.fill('0');await r.press('Enter');assert.equal(await slider.inputValue(),'0.1');
  await r.fill('990');await r.press('Enter');assert.equal(await slider.inputValue(),'5');
  await r.fill('');await r.press('Tab');assert.equal(await slider.inputValue(),'5');
  // Record an open-circuit point, then 30 load settings; the required open
  // measurement must still exist and be exportable after reload.
  await action(lab,'Лабораторная работа');await action(lab,'Ключ замкнут');await action(lab,'В таблицу');await action(lab,'Ключ разомкнут');
  const resistance=lab.getByRole('spinbutton',{name:'Нагрузка реостата R — число, Ом'});
  const add=lab.getByRole('button',{name:'В таблицу',exact:true});
  const rows=lab.locator('[data-measurement-row=true]');
  for(let i=1;i<=30;i++){await resistance.fill(String(i*3));await resistance.press('Enter');await add.evaluate(el=>el.click());}
  assert.equal(await rows.count(),31);
  assert.equal(await rows.evaluateAll(rs=>rs.filter(r=>r.cells[0].textContent.includes('Разомкн.')).length),1);
  const old=await rows.evaluateAll(rs=>rs.map(r=>r.dataset.measurementId));
  console.log("circuit 31 rows complete");
  await p.reload();await rows.first().waitFor();
  assert.deepEqual(await rows.evaluateAll(rs=>rs.map(r=>r.dataset.measurementId)),old);
  const dlPromise=p.waitForEvent('download');await action(lab,'Скачать CSV');
  const dl=await dlPromise;assert.match(await fs.readFile(await dl.path(),'utf8'),/Разомкн\./);
  // At a full persisted journal, keep a visible row and fill the remaining
  // entries with other valid free-experiment series. Export/deletion remain.
  await p.evaluate(()=>{
    const key='fizlab:draft:1:circuits:allRecords',data=JSON.parse(localStorage.getItem(key)).data;
    const active=data.find(row=>!row.isClosed);
    const hidden=Array.from({length:2499},(_,i)=>{
      const emf=1+(i%23)*.5,internal=.1+(Math.floor(i/23)%50)*.1,r=1+Math.floor(i/1150),I=emf/(r+internal);
      return {id:100000+i,sourceKey:'free:'+emf+':'+Number(internal.toFixed(1)),isClosed:true,rOhm:r,currentA:+I.toFixed(3),voltageV:+(I*r).toFixed(3),powerW:I*I*r};
    });
    localStorage.setItem(key,JSON.stringify({version:1,data:[active,...hidden]}));
  });
  await p.reload();await rows.first().waitFor();
  assert.equal(await rows.count(),1);assert.equal(await add.isDisabled(),true);
  assert.match(await lab.getByText('Журнал заполнен', {exact:false}).innerText(),/2500/);
  const fullExport=p.waitForEvent('download');await action(lab,'Скачать CSV');assert.match(await fs.readFile(await (await fullExport).path(),'utf8'),/Разомкн\./);
  console.log("full journal export complete");
  await rows.first().locator('button').evaluate(el=>el.click());
  assert.equal(await add.isDisabled(),false);await add.evaluate(el=>el.click());
  await p.reload();await rows.first().waitFor();assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('fizlab:draft:1:circuits:allRecords')).data.length),2500);
  // Free capacitor: 31 distinct gap/voltage observations, oldest persists.
  lab=await goto(p,'capacitor');
  await lab.getByRole('button',{name:'Замеры',exact:true}).click();
  const capRows=lab.locator('[data-measurement-row=true]');
  const setRange=(name,val)=>lab.getByRole('slider',{name,exact:true}).evaluate((el,v)=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(v));
    el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
  },val);
  for(let i=0;i<31;i++){
    await setRange('Напряжение источника U, В',i<27?3:4);
    await setRange('Зазор d, мм',Number((.3+(i%27)*.1).toFixed(1)));
    await action(lab,'В таблицу');
  }
  assert.equal(await capRows.count(),31);
  const capIds=await capRows.evaluateAll(rs=>rs.map(r=>r.dataset.measurementId));
  console.log("capacitor 31 rows complete");
  await p.reload();if(!await capRows.first().isVisible())await lab.getByRole('button',{name:'Замеры',exact:true}).click();await capRows.first().waitFor();assert.deepEqual(await capRows.evaluateAll(rs=>rs.map(r=>r.dataset.measurementId)),capIds);
  assert.deepEqual(errors,[]);
  console.log('PASS (Chromium mobile and desktop): gas reset/process/mode drag cancellation, comma/Esc numeric input, circuit and capacitor 31-row journals and reload, capacity guard, export and deletion.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
