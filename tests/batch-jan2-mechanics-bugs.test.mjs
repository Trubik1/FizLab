import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { computeIncline, inclinePullReadingN, sameInclineSetup } from '../src/physics/incline.ts';

const incline = { massKg: 1, angleDeg: 30, lengthM: 2, muStatic: .35, muKinetic: .25, pullForceN: 0 };
test('incline series uses the force instrument resolution and restores old exact preset records', () => {
  const ideal = computeIncline(incline).uniformPullN;
  assert.equal(inclinePullReadingN(ideal), 7.03);
  const old = { ...incline, pullForceN: ideal }, current = { ...incline, pullForceN: 7.03 };
  assert.ok(sameInclineSetup(old, current));
  assert.ok(sameInclineSetup(current, old));
  assert.ok(Math.abs(computeIncline(current, .5).accelerationMs2) < .02, 'rounded preset still satisfies the uniform-motion tolerance');
  assert.equal(sameInclineSetup(old, { ...current, pullForceN: 7.02 }), false);
  for (const change of [{ massKg: 1.2 }, { angleDeg: 31 }, { muStatic: .4 }, { muKinetic: .3 }])
    assert.equal(sameInclineSetup(old, { ...current, ...change }), false);
});

test('both accepted lever mode changes terminate an existing pointer capture before changing settings', () => {
  const text = readFileSync(new URL('../src/labs/lever/LeverLab.tsx', import.meta.url), 'utf8');
  assert.match(text, /onChangeMode=\{\(m\) => \{\s*labAudio\.playClick\(\);\s*if\(m===mode\)return;\s*finishDrag\(\);\s*setMode\(m\);/);
});

test('mobile offline mechanics: identical force restores rows across reload and lever mode switch cannot receive old drag', {
  skip: !process.env.FIZLAB_TOUCH_CHROME && 'Set FIZLAB_TOUCH_CHROME to run the browser regression',
}, async () => {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({ executablePath: process.env.FIZLAB_TOUCH_CHROME, headless: true });
  const html = new URL('../dist-standalone/FizLab.html', import.meta.url).href;
  const mobile = { viewport: { width:390, height:844 }, isMobile:true, hasTouch:true, offline:true };
  try {
    const context = await browser.newContext(mobile);
    const page = await context.newPage();
    page.on('dialog', d=>d.accept());
    await page.goto(html + '#lab/incline');
    const lab = page.locator('[data-lab=incline][data-active=true]');
    await lab.waitFor();
    await lab.getByRole('button', { name:'Лабораторная работа' }).click();
    await lab.locator('summary[aria-label="Настройки и примеры"]').click();
    await lab.getByRole('button', { name:'Равномерный подъём (30°)' }).click();
    await page.waitForTimeout(100);
    await lab.getByRole('button', { name:'Пауза' }).click();
    const force = lab.getByRole('slider', { name:'Сила тяги вверх, Н' });
    assert.equal(await force.inputValue(), '7.03');
    assert.equal(await force.getAttribute('value'), '7.03', 'model and slider use the same value');
    await lab.getByRole('button', { name:'Записать замер со стенда' }).click();
    const rows = lab.locator('[data-measurement-row=true]');
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Подъём/);
    const row = await rows.first().textContent();
    await force.press('ArrowLeft');
    assert.equal(await force.inputValue(), '7.02');
    assert.equal(await rows.count(), 0, 'different force hides the current series');
    await force.press('ArrowRight');
    assert.equal(await rows.count(), 1, 'same reading restores the row');
    // Simulate an existing draft from the old version, not a fictional observation:
    // keep the actual recorded row and give it the old exact representation.
    await page.evaluate(ideal=>{
      const key='fizlab:draft:1:incline:records';
      const saved=JSON.parse(localStorage.getItem(key));
      saved.data[0].pullForceN=ideal;
      localStorage.setItem(key,JSON.stringify(saved));
    }, computeIncline(incline).uniformPullN);
    await page.reload();await lab.waitFor();
    assert.equal(await rows.count(), 1, 'legacy exact-force row is not lost');
    assert.equal(await rows.first().textContent(), row);
    await context.close();

    for (const cancel of [false,true]) {
      const ctx = await browser.newContext(mobile);
      const p=await ctx.newPage(), cdp=await ctx.newCDPSession(p);
      const fire=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:7}]});
      let dialogs=0;
      p.on('dialog', async d=>{dialogs++;await(cancel?d.dismiss():d.accept());});
      await p.goto(html+'#lab/lever');
      const at=p.locator('[data-lab=lever][data-active=true]');
      await at.waitFor();
      const handle=at.getByRole('slider',{name:'Правый груз — положение на рычаге'}), value=()=>handle.getAttribute('aria-valuenow');
      const initial=await value();
      await at.getByRole('button',{name:'Лабораторная работа'}).click();
      if(cancel)await at.getByRole('button',{name:'Записать замер',exact:true}).click();
      await p.waitForTimeout(100);
      await handle.scrollIntoViewIfNeeded();
      const box=await handle.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
      const guided=await value();
      await fire('touchStart',x,y);await fire('touchMove',x+20,y);
      const moved=await value();
      assert.notEqual(moved,guided,'touch changes arm before the switch');
      // Keep emulator finger down while invoking the public toolbar command.
      await at.getByRole('button',{name:'Свободный опыт'}).evaluate(el=>el.click());
      const restored=await value();
      if(cancel){
        assert.equal(dialogs,1);
        assert.equal(restored,moved);
        assert.equal(await at.locator('[data-measurement-row=true]').count(),1);
      }else assert.equal(restored,initial);
      await fire('touchMove',x+65,y);const after=await value();await fire('touchEnd',0,0);
      assert.equal(after!==restored,cancel,'a prior gesture must obey the accepted or declined switch');
      await ctx.close();
    }
  } finally { await browser.close(); }
});
