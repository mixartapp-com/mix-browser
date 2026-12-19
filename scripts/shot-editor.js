// Геометрия редактора скриншотов (чистые функции, тесты в tests/shot-editor.test.js).
// Координаты в пикселях исходного изображения (canvas без масштаба).

// Прямоугольник из двух точек (drag) в нормализованном виде.
function normalizeRect(a, b) {
  const x1 = Number(a && a.x) || 0;
  const y1 = Number(a && a.y) || 0;
  const x2 = Number(b && b.x) || 0;
  const y2 = Number(b && b.y) || 0;
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}

// Ограничение прямоугольника границами изображения.
function clampRect(r, width, height) {
  const maxW = Math.max(0, Number(width) || 0);
  const maxH = Math.max(0, Number(height) || 0);
  const x = Math.max(0, Math.min(Number(r && r.x) || 0, maxW));
  const y = Math.max(0, Math.min(Number(r && r.y) || 0, maxH));
  const w = Math.max(0, Math.min(Number(r && r.w) || 0, maxW - x));
  const h = Math.max(0, Math.min(Number(r && r.h) || 0, maxH - y));
  return { x, y, w, h };
}

// Геометрия стрелки: линия от начала до кончика + треугольный наконечник.
function arrowGeometry(a, b, headLength = 12) {
  const x1 = Number(a && a.x) || 0;
  const y1 = Number(a && a.y) || 0;
  const x2 = Number(b && b.x) || 0;
  const y2 = Number(b && b.y) || 0;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const hl = Math.min(headLength, len);
  const bx = x2 - ux * hl;
  const by = y2 - uy * hl;
  const halfWidth = hl * 0.45;
  return {
    line: { x1, y1, x2, y2 },
    head: [
      { x: x2, y: y2 },
      { x: bx - uy * halfWidth, y: by + ux * halfWidth },
      { x: bx + uy * halfWidth, y: by - ux * halfWidth },
    ],
  };
}

const shotGeometryApi = { normalizeRect, clampRect, arrowGeometry };
// Общий модуль для main (require) и оболочки (обычный <script> в index.html).
if (typeof module !== 'undefined' && module.exports) module.exports = shotGeometryApi;
if (typeof window !== 'undefined') window.MIX_SHOT_GEOM = shotGeometryApi;
