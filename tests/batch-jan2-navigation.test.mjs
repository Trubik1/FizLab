import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolveAnchors } from '../src/components/common/workspaceAnchors.ts';

const node = (textContent='', { hidden=false, reveal=false }={}) => ({
  textContent, offsetWidth: hidden ? 0 : 240, offsetHeight: hidden ? 0 : 32,
  closest: s => s==='[data-workspace-advanced]' && reveal ? {} : null,
});
const lab = (selectors) => ({
  querySelectorAll: s=>selectors[s] ?? [],
  querySelector: s=>selectors[s]?.[0] ?? null,
});

test('the guided hydrogen stand is addressable before its optional spectroscope canvas exists',()=>{
  const title=node('Спектр водорода'),guide=node('Откуда берутся цвета?'),canvas=node('');
  const selectors={'[data-workspace-heading], [data-lab-heading]':[title], '.guided-spectrum h3':[guide], h3:[guide]};
  assert.equal(resolveAnchors(lab(selectors)).find(x=>x.id==='bench').target,guide);
  assert.equal(resolveAnchors(lab({...selectors,canvas:[canvas]})).find(x=>x.id==='bench').target,canvas);
});

test('measurement shortcuts land on the reticle first, then an addressable readout (not hidden views)',()=>{
  const table=node('Таблица замеров',{hidden:true,reveal:true}),meter=node('Измеритель линии · шкала в нм'),
    readings=node('Снятые показания'),hidden=node('Измеритель линии · шкала в нм',{hidden:true});
  const pick=headings=>resolveAnchors(lab({h3:headings})).find(x=>x.id==='work')?.target;
  assert.equal(pick([table,meter]),meter);
  assert.equal(pick([hidden,readings]),readings);
  assert.equal(pick([table]),table);
  assert.equal(pick([hidden,node('Состояния цикла')]),undefined);
});

test('the catalog’s native jump targets its focusable heading and filter reset restores that same focus',async()=>{
  const template=await readFile(new URL('../src/components/HomeCatalog.tsx',import.meta.url),'utf8');
  const target=/<a\s+href="#([^"]+)"/.exec(template)?.[1];
  assert.ok(target);
  const heading=template.match(/<h2\b[^>]*data-catalog-heading[^>]*>/)?.[0];
  assert.ok(heading?.includes('id="'+target+'"'));
  assert.ok(heading?.includes('tabIndex={-1}'));
  assert.match(template,/headingRef\.current\?\.focus\(\)/);
  assert.match(template,/onClick=\{resetFromResults\}/);
});
