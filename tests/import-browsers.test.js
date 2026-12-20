const test = require('node:test');
const assert = require('node:assert/strict');
const { chromiumBookmarks, chromiumTimeToMs, historyRows, firefoxBookmarks, mergeBookmarks, MAX_BOOKMARKS } = require('../scripts/import-browsers');

const CHROME_FIXTURE = {
  roots: {
    bookmark_bar: {
      type: 'folder', name: 'Панель',
      children: [
        { type: 'url', name: 'Example', url: 'https://example.com/' },
        { type: 'url', name: 'JS', url: 'javascript:alert(1)' },
        { type: 'url', name: 'Dup', url: 'https://example.com/' },
        {
          type: 'folder', name: 'Docs',
          children: [
            { type: 'url', name: 'MDN', url: 'https://developer.mozilla.org/' },
            { type: 'url', name: '', url: 'https://untitled.test/' },
          ],
        },
      ],
    },
    other: { type: 'folder', name: 'Другое', children: [{ type: 'url', name: 'Other', url: 'http://other.test/' }] },
    synced: null,
    junk: 'x',
  },
};

test('import: chromium bookmarks flatten with folders and dedupe', () => {
  const list = chromiumBookmarks(CHROME_FIXTURE);
  assert.deepEqual(list.map((x) => x.url), ['https://example.com/', 'https://developer.mozilla.org/', 'https://untitled.test/', 'http://other.test/']);
  assert.equal(list[0].title, 'Example');
  assert.equal(list[1].folder, 'Панель/Docs');
  assert.equal(list[3].folder, 'Другое');
  assert.deepEqual(chromiumBookmarks(null), []);
  assert.deepEqual(chromiumBookmarks({ roots: 'junk' }), []);
});

test('import: chromium bookmarks capped', () => {
  const children = [];
  for (let i = 0; i < MAX_BOOKMARKS + 10; i++) children.push({ type: 'url', name: 'x' + i, url: 'https://x' + i + '.test/' });
  assert.equal(chromiumBookmarks({ roots: { bookmark_bar: { type: 'folder', children } } }).length, MAX_BOOKMARKS);
});

test('import: chromium time conversion', () => {
  // 2020-01-01T00:00:00Z в chrome-времени (1000 * (unix_ms + 11644473600000)).
  const ms = Date.UTC(2020, 0, 1);
  assert.equal(chromiumTimeToMs((ms + 11644473600000) * 1000), ms);
  assert.equal(chromiumTimeToMs(0), 0);
  assert.equal(chromiumTimeToMs(-5), 0);
  assert.equal(chromiumTimeToMs('junk'), 0);
});

test('import: history rows normalize and dedupe', () => {
  const rows = historyRows([
    { url: 'https://a.test/', title: 'A', visits: 3, lastVisit: 10 },
    { url: 'https://a.test/', title: 'dup', visits: 1, lastVisit: 20 },
    { url: 'file:///etc/passwd', title: 'no', visits: 1, lastVisit: 1 },
    { url: 'https://b.test/', title: '', visits: 'x', lastVisit: 5 },
  ], (t) => t * 2);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { url: 'https://a.test/', title: 'A', visits: 3, lastVisit: 20 });
  assert.equal(rows[1].visits, 1);
  assert.deepEqual(historyRows('junk'), []);
});

test('import: firefox bookmarks and merge', () => {
  const ff = firefoxBookmarks([
    { url: 'https://ff.test/', title: 'FF', folder: 'Меню' },
    { url: 'chrome://settings', title: 'no', folder: '' },
    { url: 'https://ff.test/', title: 'dup', folder: '' },
  ]);
  assert.equal(ff.length, 1);
  const merged = mergeBookmarks([{ url: 'https://have.test/' }, 'https://ff.test/'], ff);
  assert.equal(merged.length, 0);
  const merged2 = mergeBookmarks(['https://have.test/'], ff);
  assert.equal(merged2.length, 1);
  assert.equal(merged2[0].url, 'https://ff.test/');
  assert.deepEqual(mergeBookmarks(null, null), []);
});
