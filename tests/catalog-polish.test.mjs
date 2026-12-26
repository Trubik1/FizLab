import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCatalogSearch, matchesCatalogSearch } from '../src/components/catalogSearch.ts';

test('catalog accepts е/ё and punctuation independent spellings',()=>{
  assert.equal(normalizeCatalogSearch('  РешЁтка – 11 класс '),'решетка 11 класс');
  assert.equal(matchesCatalogSearch('решетка дифракционная',['Дифракционная решётка','11 класс']),true);
});
test('query can combine experiment, grade, and subject fields',()=>{
  assert.equal(matchesCatalogSearch('11 юнга оптика',['Опыт Юнга','11 класс','Оптика']),true);
  assert.equal(matchesCatalogSearch('10 юнга',['Опыт Юнга','11 класс']),false);
  assert.equal(matchesCatalogSearch('   ',['Опыт Юнга']),true);
});
