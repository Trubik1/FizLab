import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draggedOpticsDistance, pickOpticsHolder } from '../src/labs/optics/opticsDrag.ts';

test('optical carriage follows horizontal drag without jumping to the initial finger location', () => {
  for (const scale of [0.8, 1.75, 4]) {
    assert.equal(draggedOpticsDistance('object', 36.3, 0, scale), 36.3);
    assert.equal(draggedOpticsDistance('screen', 57.1, 0, scale), 57.1);
    assert.equal(draggedOpticsDistance('object', 36.3, scale * 5, scale), 31.3);
    assert.equal(draggedOpticsDistance('screen', 57.1, scale * 5, scale), 62.1);
    assert.equal(draggedOpticsDistance('object', 36.3, scale * 1000, scale), 5);
    assert.equal(draggedOpticsDistance('object', 36.3, -scale * 1000, scale), 150);
    assert.equal(draggedOpticsDistance('screen', 57.1, scale * 1000, scale), 150);
    assert.equal(draggedOpticsDistance('screen', 57.1, -scale * 1000, scale), 10);
  }
  assert.equal(draggedOpticsDistance('screen', 57.1, 42, 0), 57.1);
});

test('holder picking includes actual supports in the projected view and ignores blank canvas', () => {
  const segments = { object: [{ x: 65, y: 120 }, { x: 65, y: 278 }], screen: [{ x: 218, y: 78 }, { x: 218, y: 259 }] };
  assert.equal(pickOpticsHolder({ x: 70, y: 265 }, segments, 24), 'object');
  assert.equal(pickOpticsHolder({ x: 239, y: 233 }, segments, 24), 'screen');
  assert.equal(pickOpticsHolder({ x: 65, y: 32 }, segments, 24), null);
  assert.equal(pickOpticsHolder({ x: 218, y: 320 }, segments, 24), null);
  assert.equal(pickOpticsHolder({ x: 148, y: 190 }, segments, 24), null);
  const close = { object: [{ x: 150, y: 130 }, { x: 150, y: 280 }], screen: [{ x: 168, y: 80 }, { x: 168, y: 280 }] };
  assert.equal(pickOpticsHolder({ x: 148, y: 240 }, close, 24), 'object');
  assert.equal(pickOpticsHolder({ x: 170, y: 240 }, close, 24), 'screen');
});
