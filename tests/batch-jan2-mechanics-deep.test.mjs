import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { computeHookeForces, hookeVectorLengths } from '../src/physics/hooke.ts';

test('Hooke vector geometry preserves relative force magnitudes at equilibrium, at release and near the floor', () => {
  for (const force of [.4905, 2.4525, 11.772, 200]) {
    const equal = hookeVectorLengths(force, force, 45, 70);
    assert.ok(equal.gravityPx > 0 && equal.gravityPx <= 45);
    assert.equal(equal.gravityPx, equal.elasticPx, 'equal forces must have equal arrow lengths');
    const double = hookeVectorLengths(force, force*2, 45, 70);
    assert.ok(Math.abs(double.elasticPx-double.gravityPx*2)<1e-10);
    assert.ok(double.gravityPx <= 45 && double.elasticPx <= 70);
    const broken = hookeVectorLengths(force, 0, 40, 0);
    assert.ok(broken.gravityPx > 0 && broken.gravityPx <= 40);
    assert.equal(broken.elasticPx, 0);
  }
  assert.deepEqual(hookeVectorLengths(0,0,45,70),{gravityPx:0,elasticPx:0});
  for (const massKg of [.05, .25, 1.2]) {
    const params={massKg,stiffnessNm:35,damping:.35,elasticLimitN:8,breakingLimitN:10.8,extremeEnabled:false};
    const extensionM=massKg*9.81/params.stiffnessNm;
    const forces=computeHookeForces({extensionM,velocityMs:0,isBroken:false,isDeformed:false,plasticOffsetM:0},params);
    const arrows=hookeVectorLengths(forces.gravityN,forces.elasticN,40,70);
    assert.ok(Math.abs(arrows.gravityPx-arrows.elasticPx)<1e-10);
  }
});

test('offline mobile Hooke canvas: actual stroked gravity and elastic arrows agree at equilibrium and after rupture', {
  skip: !process.env.FIZLAB_TOUCH_CHROME && 'Set FIZLAB_TOUCH_CHROME to run the browser regression',
}, async () => {
  const { chromium }=createRequire(import.meta.url)('playwright');
  const browser=await chromium.launch({executablePath:process.env.FIZLAB_TOUCH_CHROME,headless:true});
  const html=new URL('../dist-standalone/FizLab.html',import.meta.url).href;
  try {
    for(const width of [320,390]) {
      const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true,offline:true});
      await context.addInitScript(()=>{
        // Capture the rendered line segments, independent of the model helper.
        // Leave the original canvas methods and pixels unchanged.
        window.vectorStrokes=[];
        const prototype=CanvasRenderingContext2D.prototype;
        const begin=prototype.beginPath,move=prototype.moveTo,line=prototype.lineTo,stroke=prototype.stroke;
        prototype.beginPath=function(){this.probePath=[];return begin.call(this);};
        prototype.moveTo=function(x,y){this.probePath?.push(['M',x,y]);return move.call(this,x,y);};
        prototype.lineTo=function(x,y){this.probePath?.push(['L',x,y]);return line.call(this,x,y);};
        prototype.stroke=function(...args){
          if(this.lineWidth===3&&/^#(?:dc2626|059669)$/i.test(this.strokeStyle)&&this.probePath?.length===2){
            const dy=this.probePath[1][2]-this.probePath[0][2];
            window.vectorStrokes.push({color:this.strokeStyle.toLowerCase(),dy});
            if(window.vectorStrokes.length>40)window.vectorStrokes.shift();
          }
          return stroke.apply(this,args);
        };
      });
      const p=await context.newPage();await p.goto(html+'#lab/hooke');
      const at=p.locator('[data-lab=hooke][data-active=true]');await at.waitFor();
      const mass=at.getByRole('spinbutton',{name:'Масса груза, г'});
      await mass.fill('50');await mass.press('Enter');
      await at.getByRole('button',{name:'Сбросить',exact:true}).click();
      await p.waitForTimeout(300);
      const arrows=await p.evaluate(()=>Object.fromEntries(window.vectorStrokes.slice(-2).map(s=>[s.color,s.dy])));
      assert.ok(arrows['#dc2626']>0 && arrows['#059669']<0,'gravity points down, elastic force up');
      assert.ok(Math.abs(arrows['#dc2626']+arrows['#059669'])<1e-7,'0.49 N on both arrows: actual strokes equal');
      await at.locator('summary[aria-label="Настройки и примеры"]').click();
      await at.getByRole('button',{name:'Экстрим: разрыв пружины'}).click();
      await at.getByText('Превышен предел прочности! Пружина порвалась.',{exact:false}).waitFor();
      await p.evaluate(()=>{window.vectorStrokes=[];});
      await p.waitForTimeout(200);
      const after=await p.evaluate(()=>window.vectorStrokes);
      assert.ok(after.some(s=>s.color==='#dc2626'));
      assert.ok(after.every(s=>s.color==='#dc2626'&&s.dy>0),'after rupture gravity still points down; no elastic force');
      await context.close();
    }
  } finally { await browser.close(); }
});
