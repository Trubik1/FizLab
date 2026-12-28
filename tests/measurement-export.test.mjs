import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measurementCsv } from '../src/components/common/measurementCsv.ts';

test('exports measured rows with UTF-8 BOM, semicolon separators and decimal commas',()=>{
  const csv=measurementCsv(['L, см','x₋, см','x₊, см'],[['50','-2.0','+2.0'],['40','−1.6','1.6']], 'N = 100 штр/мм; d = 10000 нм');
  assert.equal(csv,'\uFEFFL, см;x₋, см;x₊, см;Источник;Условия опыта\r\n50;-2,0;+2,0;Виртуальная модель ФизЛаб;"N = 100 штр/мм; d = 10000 нм"\r\n40;-1,6;1,6;Виртуальная модель ФизЛаб;"N = 100 штр/мм; d = 10000 нм"\r\n');
});
test('does not export empty or malformed rows',()=>{
  assert.equal(measurementCsv(['t','N'],[]),null);
  assert.equal(measurementCsv(['t','N'],[['Пока нет замеров']]),null);
  const csv=measurementCsv(['t','N'],[['',''],['3','10'],['лишнее']]);
  assert.ok(csv.includes('3;10;Виртуальная модель ФизЛаб'));
  assert.ok(!csv.includes('лишнее'));
});
test('quotes text and prevents spreadsheet formula interpretation',()=>{
  const csv=measurementCsv(['Измерение'],[['=2+2'],['сказал "да"; строка'],['-0.25']]);
  assert.ok(csv.includes("'=2+2;"));
  assert.ok(csv.includes('"сказал ""да""; строка";'));
  assert.ok(csv.includes('-0,25;'));
});
