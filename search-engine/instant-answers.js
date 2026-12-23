// Zero-click ответы: безопасная арифметика и конвертация единиц.
// Без eval: собственный рекурсивный парсер.

const LENGTH = { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 };
const MASS = { mg: 1e-6, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237 };
const DATA = { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4 };
const TIME = { s: 1, min: 60, h: 3600, d: 86400 };

const GROUPS = [
  { units: LENGTH },
  { units: MASS },
  { units: DATA },
  { units: TIME },
];

const ALIASES = {
  'мм': 'mm', 'см': 'cm', 'м': 'm', 'км': 'km', 'дюйм': 'in', 'фут': 'ft', 'ярд': 'yd', 'миля': 'mi', 'миль': 'mi',
  'мг': 'mg', 'г': 'g', 'кг': 'kg', 'т': 't', 'унция': 'oz', 'фунт': 'lb',
  'байт': 'b', 'кб': 'kb', 'мб': 'mb', 'гб': 'gb', 'тб': 'tb',
  'с': 's', 'сек': 's', 'мин': 'min', 'ч': 'h', 'час': 'h', 'день': 'd',
};

const TEMP_ALIASES = {
  c: 'c', '°c': 'c', celsius: 'c', 'цельсий': 'c', 'ц': 'c',
  f: 'f', '°f': 'f', fahrenheit: 'f', 'фаренгейт': 'f', 'ф': 'f',
  k: 'k', kelvin: 'k', 'кельвин': 'k', 'к': 'k',
};

function formatNumber(n) {
  if (!isFinite(n)) return '';
  const abs = Math.abs(n);
  if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) return n.toExponential(6);
  const rounded = Math.round(n * 1e10) / 1e10;
  return String(rounded);
}

function parseNumber(s) {
  const n = parseFloat(String(s || '').replace(/\s+/g, '').replace(',', '.'));
  return isFinite(n) ? n : null;
}

// --- Арифметика ---
function tryMath(raw) {
  const expr = String(raw || '').trim().replace(/\s+/g, '').replace(/,/g, '.');
  if (!expr || expr.length > 120) return null;
  if (!/^[\d.+\-*/^()]+$/.test(expr)) return null;
  if (!/\d/.test(expr) || !/[+\-*/^]/.test(expr)) return null;

  let pos = 0;
  const peek = () => expr[pos];
  const eat = (ch) => { if (expr[pos] === ch) { pos++; return true; } return false; };

  function number() {
    const start = pos;
    while (pos < expr.length && /[\d.]/.test(expr[pos])) pos++;
    if (start === pos) throw new Error('number');
    const n = parseFloat(expr.slice(start, pos));
    if (!isFinite(n)) throw new Error('number');
    return n;
  }
  function primary() {
    if (eat('(')) { const v = sum(); if (!eat(')')) throw new Error('paren'); return v; }
    return number();
  }
  function power() {
    let base = primary();
    if (eat('^')) base = Math.pow(base, power());
    return base;
  }
  function unary() {
    if (eat('-')) return -unary();
    if (eat('+')) return unary();
    return power();
  }
  function product() {
    let v = unary();
    for (;;) {
      if (eat('*')) v *= unary();
      else if (eat('/')) {
        const d = unary();
        if (d === 0) throw new Error('div0');
        v /= d;
      } else break;
    }
    return v;
  }
  function sum() {
    let v = product();
    for (;;) {
      if (eat('+')) v += product();
      else if (eat('-')) v -= product();
      else break;
    }
    return v;
  }

  try {
    const value = sum();
    if (pos !== expr.length || !isFinite(value)) return null;
    const text = formatNumber(value);
    return { type: 'calculator', text: expr + ' = ' + text, title: text };
  } catch {
    return null;
  }
}

// --- Единицы ---
function normalizeUnit(u) {
  const raw = String(u || '').trim().toLowerCase().replace(/\.$/, '');
  if (ALIASES[raw]) return ALIASES[raw];
  if (TEMP_ALIASES[raw]) return 'temp:' + TEMP_ALIASES[raw];
  return raw;
}

function convertTemperature(value, from, to) {
  const toC = (v, u) => (u === 'c' ? v : u === 'f' ? (v - 32) * 5 / 9 : v - 273.15);
  const fromC = (v, u) => (u === 'c' ? v : u === 'f' ? v * 9 / 5 + 32 : v + 273.15);
  return fromC(toC(value, from), to);
}

function tryConversion(raw) {
  const m = String(raw || '').trim().match(/^(-?[\d\s.,]+)\s*([a-zA-Zа-яА-Я°]+)\s*(?:to|in|в|->|=>)\s*([a-zA-Zа-яА-Я°]+)$/);
  if (!m) return null;
  const value = parseNumber(m[1]);
  if (value === null) return null;
  let from = normalizeUnit(m[2]);
  let to = normalizeUnit(m[3]);
  if (!from || !to) return null;

  if (from.startsWith('temp:') || to.startsWith('temp:')) {
    if (!from.startsWith('temp:') || !to.startsWith('temp:')) return null;
    const out = convertTemperature(value, from.slice(5), to.slice(5));
    return { type: 'conversion', title: formatNumber(out), text: formatNumber(value) + ' ' + m[2] + ' = ' + formatNumber(out) + ' ' + m[3] };
  }

  for (const g of GROUPS) {
    if (g.units[from] !== undefined && g.units[to] !== undefined) {
      const out = value * g.units[from] / g.units[to];
      return { type: 'conversion', title: formatNumber(out), text: formatNumber(value) + ' ' + from + ' = ' + formatNumber(out) + ' ' + to };
    }
  }
  return null;
}

function getInstantAnswer(query) {
  const q = String(query || '').trim();
  if (!q || q.length > 200) return null;
  return tryConversion(q) || tryMath(q);
}

module.exports = { getInstantAnswer, tryMath, tryConversion, formatNumber };
