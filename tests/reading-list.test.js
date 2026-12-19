const test = require('node:test');
const assert = require('node:assert/strict');
const { ReadingList } = require('../search-engine/browser-features');

function makeList() {
  const list = Object.create(ReadingList.prototype);
  list.data = [];
  list._saveTimer = null;
  list._touch = () => {};
  return list;
}

test('reading-list: add puts newest first and dedupes by url', () => {
  const list = makeList();
  const a = list.add('https://a.example/one', 'One');
  assert.equal(a.ok, true);
  assert.equal(a.added, true);
  list.add('https://b.example/two', 'Two');
  assert.deepEqual(list.list().map((e) => e.url), ['https://b.example/two', 'https://a.example/one']);
  const again = list.add('https://a.example/one', 'One updated');
  assert.equal(again.added, false);
  assert.equal(list.list().length, 2);
  assert.equal(list.list().find((e) => e.url === 'https://a.example/one').title, 'One updated');
});

test('reading-list: rejects non-http(s) urls', () => {
  const list = makeList();
  assert.equal(list.add('file:///etc/passwd', 'x').ok, false);
  assert.equal(list.add('javascript:alert(1)', 'x').ok, false);
  assert.equal(list.add('not a url', 'x').ok, false);
  assert.equal(list.list().length, 0);
});

test('reading-list: title falls back to hostname', () => {
  const list = makeList();
  list.add('https://example.com/path');
  assert.equal(list.list()[0].title, 'example.com');
  assert.ok(list.list()[0].id);
  assert.ok(typeof list.list()[0].addedAt === 'number');
});

test('reading-list: toggle adds then removes', () => {
  const list = makeList();
  const on = list.toggle('https://a.example/', 'A');
  assert.equal(on.inList, true);
  assert.equal(list.has('https://a.example/'), true);
  const off = list.toggle('https://a.example/', 'A');
  assert.equal(off.inList, false);
  assert.equal(list.has('https://a.example/'), false);
  assert.equal(list.list().length, 0);
});

test('reading-list: remove by id or url, clear empties', () => {
  const list = makeList();
  list.add('https://a.example/', 'A');
  list.add('https://b.example/', 'B');
  const idB = list.list()[0].id;
  assert.equal(list.remove(idB), true);
  assert.equal(list.remove('https://a.example/'), true);
  assert.equal(list.remove('https://missing.example/'), false);
  list.add('https://c.example/', 'C');
  list.clear();
  assert.deepEqual(list.list(), []);
});
