const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeRect, clampRect, arrowGeometry } = require('../scripts/shot-editor');

test('shot-editor: normalizeRect handles any drag direction', () => {
  assert.deepEqual(normalizeRect({ x: 10, y: 20 }, { x: 4, y: 8 }), { x: 4, y: 8, w: 6, h: 12 });
  assert.deepEqual(normalizeRect({ x: 5, y: 5 }, { x: 5, y: 5 }), { x: 5, y: 5, w: 0, h: 0 });
  assert.deepEqual(normalizeRect(null, undefined), { x: 0, y: 0, w: 0, h: 0 });
});

test('shot-editor: clampRect fits into the image', () => {
  assert.deepEqual(clampRect({ x: -5, y: 10, w: 30, h: 30 }, 100, 40), { x: 0, y: 10, w: 30, h: 30 });
  assert.deepEqual(clampRect({ x: 90, y: 35, w: 30, h: 30 }, 100, 40), { x: 90, y: 35, w: 10, h: 5 });
  assert.deepEqual(clampRect({ x: 0, y: 0, w: 10, h: 10 }, 0, 0), { x: 0, y: 0, w: 0, h: 0 });
});

test('shot-editor: arrowGeometry line and head point forward', () => {
  const g = arrowGeometry({ x: 0, y: 0 }, { x: 100, y: 0 });
  assert.deepEqual(g.line, { x1: 0, y1: 0, x2: 100, y2: 0 });
  assert.equal(g.head.length, 3);
  assert.deepEqual(g.head[0], { x: 100, y: 0 });
  // Основание головы позади кончика, треугольник симметричен относительно линии.
  assert.ok(g.head[1].x < 100 && g.head[2].x < 100);
  assert.ok(Math.abs(g.head[1].y + g.head[2].y) < 1e-9);
  // Короткая стрелка не выходит за начало.
  const short = arrowGeometry({ x: 0, y: 0 }, { x: 3, y: 0 }, 12);
  assert.ok(short.head.every((p) => p.x >= 0));
});
