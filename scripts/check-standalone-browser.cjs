/**
 * Optional browser-level smoke test of the actual one-file competition build.
 * The application does not depend on Playwright; see README for installation.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
let chromium;
try { ({ chromium } = require('playwright')); }
catch {
  console.error('Установите Playwright для браузерной проверки (см. README).');
  process.exit(1);
}

const root = path.resolve(__dirname, '..');
const artifact = path.resolve(process.argv[2] || path.join(root, 'dist-standalone', 'FizLab.html'));
const file = pathToFileURL(artifact).href;
const viewportSizes = [
  { width: 320, height: 740 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];
const errors = [];
const requests = [];

function watch(page, label) {
  page.on('pageerror', e => errors.push(label + ': ' + e.message));
}
async function overflow(page, label) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(extra <= 1, label + ': horizontal overflow ' + extra + 'px');
}
async function newContext(browser, viewport) {
  const mobile = viewport.width < 600;
  const context = await browser.newContext({
    viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1,
    acceptDownloads: true, offline: true,
  });
  await context.route(/^https?:\/\//, route => {
    requests.push(route.request().url());
    return route.abort();
  });
  return context;
}

async function checkRoutes(browser, viewport, ids) {
  const context = await newContext(browser, viewport);
  const label = viewport.width + 'px';
  try {
    const page = await context.newPage();
    watch(page, label + ' catalog');
    await page.goto(file);
    await page.locator('[data-catalog-card]').first().waitFor();
    assert.deepEqual((await page.locator('[data-catalog-card]').evaluateAll(
      cards => cards.map(card => card.dataset.catalogCard)
    )).sort(), [...ids].sort(), label + ': missing or duplicate catalog cards');
    await page.locator('[data-offline-status="standalone"]').waitFor();
    const images = await page.locator('img.lab-preview-image').evaluateAll(async imgs => {
      await Promise.all(imgs.map(img => { img.loading = 'eager'; return img.decode(); }));
      return imgs.filter(img => img.naturalWidth > 0 && img.src.startsWith('data:')).length;
    });
    assert.equal(images, 23, label + ': previews'); // the 24th preview is a canvas
    await overflow(page, label + ' catalog');

    // Normal navigation, not just direct URLs.
    const first = page.locator('[data-catalog-card="' + ids[0] + '"]');
    await first.focus();
    await first.press('Enter');
    await page.locator('[data-lab="' + ids[0] + '"][data-active="true"]').waitFor();
    await page.getByRole('button', { name: 'К списку опытов' }).click();
    await first.waitFor();
    assert.equal(await first.evaluate(el => document.activeElement === el), true, label + ': focus restored');
    await page.close();

    for (const id of ids) {
      // A fresh tab tests the standalone deep link without a previously visited lab.
      const tab = await context.newPage();
      watch(tab, label + ' ' + id);
      try {
        await tab.goto(file + '#lab/' + id, { waitUntil: 'domcontentloaded' });
        const active = tab.locator('[data-lab="' + id + '"][data-active="true"]');
        await active.waitFor();
        assert.ok((await active.locator('[data-workspace-heading]').innerText()).trim(), id + ': heading');
        await overflow(tab, label + ' ' + id);
      } finally { await tab.close(); }
    }
    console.log(label + ': catalog, keyboard navigation and ' + ids.length + ' direct routes OK');
  } finally { await context.close(); }
}

async function checkReport(browser, viewport, dir) {
  const context = await newContext(browser, viewport);
  const label = viewport.width + 'px report';
  try {
    const page = await context.newPage();
    watch(page, label);
    page.on('dialog', dialog => dialog.accept());
    await page.goto(file + '#lab/lever');
    await page.locator('[data-lab="lever"][data-active="true"]').waitFor();
    await page.getByRole('button', { name: /Лабораторная работа/ }).click();
    const arm = page.getByRole('slider', { name: 'Правое плечо, м' });
    const record = page.getByRole('button', { name: 'Записать замер' });
    await record.click();
    await arm.press('ArrowRight'); await record.click();
    await arm.press('ArrowRight'); await record.click();
    await arm.press('ArrowLeft');
    const rows = await page.locator('[data-measurement-row]').allTextContents();
    assert.equal(rows.length, 3, label + ': measurements');
    await page.locator('[data-report-student-answer]').fill('11,77');
    await page.getByRole('button', { name: 'Проверить', exact: true }).click();
    assert.equal(await page.locator('[data-report-answer-form]').getAttribute('data-report-verification'), 'ok');
    const report = page.locator('dialog.fizlab-report-dialog[open]');
    const openReport = page.getByRole('button', { name: 'Открыть отчёт по опыту', exact: true });
    await openReport.click(); await report.waitFor();
    // These are synthetic browser-test values, not real experiment results.
    await report.getByPlaceholder('Фамилия и имя').fill('ТЕСТОВАЯ ЗАПИСЬ');
    await report.getByLabel('Реальный результат, замер 1').fill('0,31');
    await report.getByText('Условия реального опыта', { exact: true }).click();
    await report.getByLabel('Прибор и фактические условия').fill('ТЕСТ: прибор не проверен');
    await report.getByLabel('Цена деления / шаг прибора').fill('ТЕСТ: 0,1 м');
    const pending = page.waitForEvent('download');
    await report.getByRole('button', { name: /Скачать сравнение CSV/ }).click();
    const download = await pending;
    const csvPath = path.join(dir, 'comparison-' + viewport.width + '.csv');
    assert.ok(download.suggestedFilename().endsWith('-comparison.csv'));
    await download.saveAs(csvPath);
    const csv = await fs.readFile(csvPath, 'utf8');
    assert.match(csv, /0[,.]31/);
    assert.ok(csv.includes('ТЕСТ: прибор не проверен'));
    const pdf = await page.pdf({ path: path.join(dir, 'report-' + viewport.width + '.pdf'), format: 'A4', printBackground: true });
    assert.equal(pdf.toString('ascii', 0, 5), '%PDF-');
    await report.getByRole('button', { name: 'Закрыть отчёт' }).click();
    await page.reload();
    await page.locator('[data-lab="lever"][data-active="true"]').waitFor();
    assert.deepEqual(await page.locator('[data-measurement-row]').allTextContents(), rows, label + ': stored rows');
    await openReport.click(); await report.waitFor();
    assert.equal(await report.getByPlaceholder('Фамилия и имя').inputValue(), 'ТЕСТОВАЯ ЗАПИСЬ');
    assert.equal(await report.getByLabel('Реальный результат, замер 1').inputValue(), '0,31');
    await report.getByText('Условия реального опыта', { exact: true }).click();
    assert.equal(await report.getByLabel('Прибор и фактические условия').inputValue(), 'ТЕСТ: прибор не проверен');
    await overflow(page, label);
    console.log(label + ': measurements, answer, CSV, PDF, offline reload OK');
  } finally { await context.close(); }
}

(async () => {
  await fs.access(artifact);
  const registry = await fs.readFile(path.join(root, 'src', 'labs', 'registry.ts'), 'utf8');
  const ids = [...registry.matchAll(/\bid:\s*'([a-z-]+)'/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, 24);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fizlab-browser-check-'));
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}),
    });
    for (const viewport of viewportSizes) await checkRoutes(browser, viewport, ids);
    for (const viewport of [viewportSizes[0], viewportSizes[2]]) await checkReport(browser, viewport, dir);
    assert.deepEqual(errors, [], 'Browser errors');
    assert.deepEqual(requests, [], 'Unexpected network requests');
    console.log('PASS: ' + ids.length * viewportSizes.length + ' offline routes, 2 report workflows, 0 JS errors, 0 network requests.');
  } finally {
    try { await browser?.close(); } finally { await fs.rm(dir, { recursive: true, force: true }); }
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
