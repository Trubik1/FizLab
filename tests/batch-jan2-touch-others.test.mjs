import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const source = relative => readFileSync(new URL(relative, import.meta.url), 'utf8');

test('incline setup changes discard the captured drag before an old event can change the new incline', () => {
  const ui = source('../src/labs/incline/InclineLab.tsx');
  assert.match(ui, /if\(!d\|\|\(e&&d\.id!==e\.pointerId\)\)return;\s*rampDragRef\.current=null;[\s\S]*?releasePointerCapture\(d\.id\)/);
  assert.match(ui, /handleApplyPreset = [^{]+\{\s*finishRamp\(\)/);
  assert.match(ui, /if\(m===mode\)return;finishRamp\(\);setMode\(m\)/);
  assert.match(ui, /onReset=\{\(\) => \{\s*if\(mode==='labwork'\)\{setRecords\(\[\]\);handleApplyPreset\('climb'\);\}\s*else \{finishRamp\(\)/);
});

test('both optics views detach stale pointers on accepted reset, preset, mode or camera change', () => {
  const ui = source('../src/labs/optics/OpticsLab.tsx');
  assert.match(ui, /const benchKey=`\$\{mode\}:\$\{flipped\}:\$\{setupRevision\}`/);
  assert.match(ui, /<OpticsBench3D key=\{benchKey\}/);
  assert.match(ui, /<OpticsCanvas key=\{benchKey\}/);
  assert.match(ui, /handleApplyPreset = [^{]+\{\s*setSetupRevision\(n=>n\+1\)/);
  assert.match(ui, /onReset=\{\(\) => \{\s*setSetupRevision\(n=>n\+1\)/);
});

// Optional end-to-end route: build:standalone first, provide Playwright and
// set FIZLAB_TOUCH_CHROME to a Chromium executable. Nothing is downloaded.
test('offline mobile Chromium: accepted reset wins over a finger still down, a cancelled reset preserves it', {
  skip: !process.env.FIZLAB_TOUCH_CHROME && 'Set FIZLAB_TOUCH_CHROME to run the browser regression',
}, async () => {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({ executablePath: process.env.FIZLAB_TOUCH_CHROME, headless: true });
  const html = new URL('../dist-standalone/FizLab.html', import.meta.url);
  try {
    for (const [lab, view, cancel] of [
      ['incline', '3d', false], ['optics', 'diagram', false],
      ['optics', '3d', false], ['optics', 'diagram', true],
    ]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, offline: true });
      const page = await context.newPage();
      const session = await context.newCDPSession(page);
      const touch = (type, x, y) => session.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 7 }],
      });
      const isRamp = lab === 'incline';
      await page.goto(html.href + '#lab/' + lab);
      const at = page.locator('[data-lab="' + lab + '"][data-active=true]');
      await at.waitFor();
      let dialogs = 0;
      page.on('dialog', async d => { dialogs++; await (cancel ? d.dismiss() : d.accept()); });
      if (view === 'diagram') await at.getByRole('button', { name: 'Схема лучей', exact: true }).click();
      if (cancel) {
        await at.getByRole('button', { name: 'Замеры', exact: true }).click();
        await at.getByRole('button', { name: 'В таблицу', exact: true }).click();
      }
      const el = isRamp ? at.getByRole('slider', { name: 'Подъём края наклонной плоскости' }) :
        at.locator(view === '3d' ? 'canvas[aria-label^="Трёхмерная оптическая скамья"]' : 'canvas[aria-label^="Оптическая скамья."]');
      await el.scrollIntoViewIfNeeded();
      const box = await el.boundingBox();
      const read = async () => Number(isRamp ? await el.getAttribute('aria-valuenow') :
        await at.getByRole('spinbutton', { name: 'Предмет d (см)' }).inputValue());
      const start = await read();
      let x = box.x + box.width / 2, y = box.y + box.height / 2;
      if (!isRamp && view === 'diagram') {
        x = box.x + Math.round(box.width * .5) - start * box.width * .45 / 165;
        y = box.y + box.height * .58;
      } else if (!isRamp) {
        // Find the visibly red object arrow on the left half of the 3D stand.
        const position = await el.evaluate(c => {
          const ctx = c.getContext('2d'), { data } = ctx.getImageData(0, 0, c.width, c.height);
          let sx = 0, sy = 0, n = 0;
          for (let j = Math.floor(c.height / 5); j < c.height * .8; j++)
            for (let i = 0; i < c.width / 2; i++) {
              const k = 4 * (j * c.width + i);
              if (data[k] > 110 && data[k] > data[k + 1] * 2.4 && data[k] > data[k + 2] * 2.4) {
                sx += i; sy += j; n++;
              }
            }
          return n ? [sx / n / c.width, sy / n / c.height] : null;
        });
        assert.ok(position, '3D object arrow is visible');
        x = box.x + position[0] * box.width; y = box.y + position[1] * box.height;
      }
      await touch('touchStart', x, y);
      await touch('touchMove', x - (isRamp ? 0 : 16), y - (isRamp ? 40 : 0));
      const moved = await read();
      assert.notEqual(moved, start, lab + ': a real touch drag starts');
      // Invoke the public toolbar command without lifting the emulator finger.
      await at.getByRole('button', { name: 'Сбросить', exact: true }).evaluate(button => button.click());
      const reset = await read();
      if (cancel) {
        assert.equal(dialogs, 1, 'a real recorded measurement caused confirmation');
        assert.equal(reset, moved);
        assert.equal(await at.locator('[data-measurement-row="true"]').count(), 1);
      }
      await touch('touchMove', x - (isRamp ? 0 : 35), y - (isRamp ? 80 : 0));
      const afterMove = await read();
      assert.equal(afterMove !== reset, cancel, lab + ': stale move must obey the committed decision');
      await touch('touchEnd', 0, 0);
      assert.equal(await read(), afterMove, 'release does not overwrite the setup');
      await context.close();
    }
  } finally { await browser.close(); }
});
