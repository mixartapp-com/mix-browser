const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const index = read('index.html');
const app = read('app.js');
const preload = read('preload.js');

function loadI18n() {
  const sandbox = {
    window: {},
    document: { documentElement: {}, body: null, title: '' },
    console,
  };
  vm.runInNewContext(read('i18n.js'), sandbox, { filename: 'i18n.js' });
  const i18n = sandbox.window.MIX_I18N;
  i18n.apply('en');
  return i18n;
}

function staticStrings() {
  const clean = index
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const out = new Set();
  const add = (s) => {
    s = s.replace(/\s+/g, ' ').trim();
    if (s && /[А-Яа-яЁё]/.test(s) && s.length > 1) out.add(s);
  };
  for (const m of clean.matchAll(/(?:placeholder|title|aria-label|alt)="([^"]+)"/g)) add(m[1]);
  for (const part of clean.split(/<[^>]+>/)) add(part.replace(/&[a-z]+;/gi, ' '));
  return [...out];
}

test('shell: no inline event handlers', () => {
  const found = [...index.matchAll(/\bon([a-z]+)\s*=\s*["']/gi)].map((m) => m[0]);
  assert.deepEqual(found, []);
});

test('shell: no inline script blocks', () => {
  assert.equal((index.match(/<script(?![^>]*\bsrc=)/gi) || []).length, 0);
});

test('shell: CSP forbids inline scripts', () => {
  const csp = (index.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
  assert.match(csp, /script-src 'self'/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/);
});

test('shell: CSP forbids inline styles and no style attributes remain', () => {
  for (const file of ['index.html', 'start.html']) {
    const html = read(file);
    assert.equal((html.match(/\sstyle="/g) || []).length, 0, file + ': style attributes');
    assert.equal((html.match(/<style/gi) || []).length, 0, file + ': style blocks');
    const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
    assert.match(csp, /style-src 'self'/, file + ': style-src self');
    assert.doesNotMatch(csp, /style-src[^;]*unsafe-inline/, file + ': no unsafe-inline');
  }
  assert.equal((app.match(/style="/g) || []).length, 0, 'app.js template style attributes');
});

test('i18n: every static Cyrillic UI string is translated', () => {
  const i18n = loadI18n();
  const missing = staticStrings().filter((s) => i18n.translate(s).replace(/\s+/g, ' ').trim() === s);
  assert.deepEqual(missing, []);
});

test('i18n: catalog has no broken characters', () => {
  assert.equal((read('i18n.js').match(/\uFFFD/g) || []).length, 0);
});

test('csp: data-taba targets exist in mixTabActions', () => {
  const block = (app.match(/window\.mixTabActions = \{\r?\n([\s\S]*?)\n    \};/) || [])[1] || '';
  const defined = new Set([...block.matchAll(/^\s{6}(?:async\s+)?([A-Za-z0-9_]+)\s*\(/gm)].map((m) => m[1]));
  for (const m of app.matchAll(/window\.mixTabActions\.([A-Za-z0-9_]+)\s*=\s*(?:async\s+)?function/g)) defined.add(m[1]);
  const used = [...new Set([...index.matchAll(/data-taba="([^"]+)"/g)].map((m) => m[1]))];
  assert.deepEqual(used.filter((x) => !defined.has(x)), []);
});

test('csp: data-mixapi targets exist in preload', () => {
  const exposed = new Set([...preload.matchAll(/^\s{2}([A-Za-z0-9_]+):/gm)].map((m) => m[1]));
  const used = [...new Set([...index.matchAll(/data-mixapi="([^"]+)"/g)].map((m) => m[1]))];
  assert.deepEqual(used.filter((x) => !exposed.has(x)), []);
});

test('csp: data-call targets are defined in app.js', () => {
  const used = [...new Set([...index.matchAll(/data-call="([^"]+)"/g)].map((m) => m[1]))];
  const missing = used.filter((name) => !new RegExp('(?:function\\s+' + name + '\\b|window\\.' + name + '\\s*=|const\\s+' + name + '\\s*=)').test(app));
  assert.deepEqual(missing, []);
});
