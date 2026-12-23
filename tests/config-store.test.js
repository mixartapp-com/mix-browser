const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ConfigStore = require('../scripts/config-store');

function tempStore(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-config-store-'));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ } });
  return { dir, file: path.join(dir, 'config.json') };
}

test('config-store: get/set/has/delete roundtrip with defaults', (t) => {
  const { file } = tempStore(t);
  const store = new ConfigStore({ path: file });
  assert.equal(store.get('missing'), undefined);
  assert.equal(store.get('missing', 'fallback'), 'fallback');
  assert.equal(store.has('theme'), false);
  store.set('theme', 'dark');
  store.set('windowState', { width: 1280, maximized: false });
  assert.equal(store.get('theme'), 'dark');
  assert.deepEqual(store.get('windowState'), { width: 1280, maximized: false });
  assert.equal(store.has('theme'), true);
  store.delete('theme');
  assert.equal(store.has('theme'), false);
  assert.equal(store.get('windowState.width'), 1280, 'dot path read');
});

test('config-store: persists to disk and reloads in a new instance (electron-store compatible file)', (t) => {
  const { file } = tempStore(t);
  const first = new ConfigStore({ path: file });
  first.set('lang', 'uk');
  first.set('nested', { a: { b: 42 } });
  const onDisk = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(onDisk.lang, 'uk');
  const second = new ConfigStore({ path: file });
  assert.equal(second.get('lang'), 'uk');
  assert.equal(second.get('nested.a.b'), 42);
  assert.deepEqual(second.store, onDisk);
});

test('config-store: corrupt/absent file starts empty; store setter and clear work', (t) => {
  const { file } = tempStore(t);
  fs.writeFileSync(file, '{broken json', 'utf8');
  const store = new ConfigStore({ path: file });
  assert.deepEqual(store.store, {});
  store.store = { x: 1 };
  assert.equal(store.get('x'), 1);
  store.clear();
  assert.deepEqual(store.store, {});
  assert.equal(fs.existsSync(file), true);
});
