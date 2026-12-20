const test = require('node:test');
const assert = require('node:assert/strict');
const { MAX_ITEMS, mediaKind, idFor, normalizeItem, normalizeList } = require('../scripts/playlist-store');

test('playlist: media kind by extension and hint', () => {
  assert.equal(mediaKind('https://x.test/a.mp4'), 'video');
  assert.equal(mediaKind('https://x.test/a.mp4?t=1'), 'video');
  assert.equal(mediaKind('https://x.test/a.mp3'), 'audio');
  assert.equal(mediaKind('https://x.test/page.html'), '');
  assert.equal(mediaKind('https://x.test/stream', 'audio'), 'audio');
  assert.equal(mediaKind(''), '');
});

test('playlist: normalize rejects non-playable urls', () => {
  assert.equal(normalizeItem({ url: 'blob:https://x.test/1', kind: 'video' }), null);
  assert.equal(normalizeItem({ url: 'data:video/mp4;base64,AAAA', kind: 'video' }), null);
  assert.equal(normalizeItem({ url: 'javascript:alert(1)', kind: 'video' }), null);
  assert.equal(normalizeItem({ url: 'https://x.test/page.html' }), null);
  assert.equal(normalizeItem(null), null);
  assert.equal(normalizeItem('junk'), null);
});

test('playlist: normalize keeps fields and dedupes by url', () => {
  const item = normalizeItem({ url: 'https://cdn.test/v.mp4', title: '  Clip  ', kind: 'video', addedAt: 5 });
  assert.equal(item.kind, 'video');
  assert.equal(item.title, 'Clip');
  assert.equal(item.addedAt, 5);
  assert.equal(item.id, idFor('https://cdn.test/v.mp4'));
  const untitled = normalizeItem({ url: 'https://cdn.test/a.mp3' });
  assert.equal(untitled.title, 'cdn.test');
  assert.equal(untitled.kind, 'audio');

  const list = normalizeList([item, { url: 'https://cdn.test/v.mp4', title: 'dup' }, { url: 'https://cdn.test/b.mp4' }]);
  assert.equal(list.length, 2);
  assert.equal(list[0].title, 'Clip');
});

test('playlist: cap', () => {
  const many = [];
  for (let i = 0; i < MAX_ITEMS + 10; i++) many.push({ url: 'https://cdn.test/v' + i + '.mp4' });
  assert.equal(normalizeList(many).length, MAX_ITEMS);
  assert.equal(normalizeList('junk').length, 0);
});
