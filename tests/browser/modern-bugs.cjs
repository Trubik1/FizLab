// npm run build:standalone, then CHROMIUM_PATH=/path/to/chromium node tests/browser/modern-bugs.cjs
// Optionally pass a different standalone HTML as argv[2].
const {chromium}=require('playwright');const {pathToFileURL}=require('node:url');const path=require('node:path');const assert=require('node:assert/strict');
const entry=path.resolve(process.argv[2]||path.join(__dirname,'../../dist-standalone/FizLab.html'));
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:1,offline:true});const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const url=pathToFileURL(entry).href;
 const open=async id=>{await page.goto(url+'#lab/'+id);const active=page.locator('[data-lab="'+id+'"][data-active=true]');await active.waitFor();return active};
 const tableRows=lab=>lab.locator('table[data-report-table=recorded] tr[data-measurement-row=true]');
 let lab=await open('spectra');
 await lab.getByRole('button',{name:'Лабораторная работа',exact:true}).click();
 await lab.getByRole('slider',{name:'Визир спектроскопа, нм'}).fill('655');
 await lab.getByRole('button',{name:'Записать линию',exact:true}).click();
 assert.equal(await lab.getByText(/^Измерено: ≈ 655 нм/).count(),1);
 await lab.getByRole('button',{name:'Начальный уровень 3',exact:true}).click();
 const saved=await lab.getByText(/^Измерено: ≈ 655 нм/).count();
 console.log('spectra same selection retains observation?',saved===1);
 assert.equal(saved,1);
 lab=await open('radioactive-decay');await lab.getByRole('button',{name:'Лабораторная работа',exact:true}).click();
 // Synchronously record one instrument reading eleven times, while paused.
 for(let i=0;i<11;i++)await lab.getByRole('button',{name:'В таблицу',exact:true}).click();
 const count=await tableRows(lab).count();console.log('radioactive decay journal after 11 clicks:',count);assert.equal(count,11);
 lab=await open('astronomy');await lab.getByRole('button',{name:'Пауза',exact:true}).click();await lab.getByRole('spinbutton',{name:'Эксцентриситет — число',exact:true}).fill('0.017');await lab.getByRole('spinbutton',{name:'Эксцентриситет — число',exact:true}).press('Enter');
 await lab.getByRole('button',{name:'Замеры',exact:true}).click(); for(let i=0;i<11;i++){let axis=lab.getByRole('spinbutton',{name:'Большая полуось — число, а.е.',exact:true});await axis.fill(String((1+i*.01).toFixed(2)));await axis.press('Enter');await lab.getByRole('button',{name:/В таблицу|Записать орбиту/}).click()}
 const n=await tableRows(lab).count(),e=await tableRows(lab).first().locator('td').nth(5).innerText();console.log('astronomy journal rows/first eccentricity:',n,e);assert.equal(n,11);assert.equal(e,'0.017');

 {
   const key='fizlab:draft:1:astronomy:recordsByMode';
   await page.reload();lab=page.locator('[data-lab=astronomy][data-active=true]');await lab.waitFor();const accordion=lab.getByRole('button',{name:'Замеры',exact:true});if(await accordion.getAttribute('aria-expanded')==='false')await accordion.click();
   assert.equal(await tableRows(lab).count(),11);assert.equal(await tableRows(lab).last().locator('td').nth(1).innerText(),'1.00');
   await page.evaluate(key=>{const stored=JSON.parse(localStorage.getItem(key));const template=stored.data.free[0];stored.data.free=Array.from({length:200},(_,i)=>({...template,id:1+i}));localStorage.setItem(key,JSON.stringify(stored));},key);
   await page.reload();lab=page.locator('[data-lab=astronomy][data-active=true]');await lab.waitFor();const a=lab.getByRole('button',{name:'Замеры',exact:true});if(await a.getAttribute('aria-expanded')==='false')await a.click();
   assert.equal(await tableRows(lab).count(),200);assert.equal(await lab.getByRole('button',{name:'В таблицу',exact:true}).isDisabled(),true);assert.equal(await lab.getByText('Журнал заполнен.',{exact:false}).count(),1);
   await tableRows(lab).first().getByRole('button',{name:'Удалить замер'}).click();await lab.getByRole('button',{name:'В таблицу',exact:true}).click();
   assert.equal(await tableRows(lab).count(),200);assert.equal(await tableRows(lab).last().getAttribute('data-measurement-id'),'200');
   lab=await open('radioactive-decay');assert.equal(await tableRows(lab).count(),11);
   const decayKey='fizlab:draft:1:radioactive-decay:records';
   await page.evaluate(key=>{const stored=JSON.parse(localStorage.getItem(key));const template=stored.data[0];stored.data=Array.from({length:200},(_,i)=>({...template,id:1+i}));localStorage.setItem(key,JSON.stringify(stored));},decayKey);
   await page.reload();lab=page.locator('[data-lab=radioactive-decay][data-active=true]');await lab.waitFor();
   assert.equal(await tableRows(lab).count(),200);assert.equal(await lab.getByRole('button',{name:'В таблицу',exact:true}).isDisabled(),true);assert.equal(await lab.getByText('Журнал заполнен.',{exact:false}).count(),1);
   await tableRows(lab).first().getByRole('button',{name:'Удалить замер'}).click();await lab.getByRole('button',{name:'В таблицу',exact:true}).click();
   assert.equal(await tableRows(lab).count(),200);assert.equal(await tableRows(lab).last().getAttribute('data-measurement-id'),'200');
   console.log('Both journals retained 11 rows on reload, 200 at capacity, delete/re-record preserved last row');
 }
 assert.deepEqual(errors,[]);
 await ctx.close();
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
