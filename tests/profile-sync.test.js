const test = require('node:test');
const assert = require('node:assert/strict');

test('profile-sync: merges reading list and named sessions without deletions', () => {
  const ps = require('../scripts/profile-sync');
  assert.deepEqual(
    ps.mergeReadingList([{ url: 'https://a.test' }], [{ url: 'https://a.test' }, { url: 'https://b.test', title: 'B' }, { url: 'bad' }]),
    [{ url: 'https://b.test', title: 'B' }]
  );
  const local = [{ name: 'Утро', tabs: [{ url: 'https://a.test' }] }];
  const remote = [
    { name: ' утро ', tabs: [{ url: 'https://z.test' }] },
    { name: 'Работа', tabs: [{ url: 'https://w.test' }] },
    { name: 'Empty', tabs: [] },
  ];
  const add = ps.mergeNamedSessions(local, remote);
  assert.equal(add.length, 1);
  assert.equal(add[0].name, 'Работа');
  // planMerge переносит их и считает конфликты.
  const plan = ps.planMerge({ readingList: [{ url: 'https://a.test' }], namedSessions: local }, { readingList: [{ url: 'https://b.test' }], namedSessions: remote });
  assert.equal(plan.readingToAdd.length, 1);
  assert.equal(plan.sessionsToAdd.length, 1);
  assert.equal(plan.conflicts.namedSessions, 2, 'remote minus added (empty session is not added)');
});

test('profile-sync: planMerge unions data and counts conflicts', () => {
  const profileSync = require('../scripts/profile-sync');
  const local = {
    bookmarks: [{ url: 'https://a.test', title: 'A' }, { url: 'https://b.test', title: 'B' }],
    history: [{ url: 'https://a.test', visitCount: 2, lastVisit: 10 }],
    searchQueries: ['кот'],
  };
  const remote = {
    bookmarks: [{ url: 'https://b.test', title: 'B2' }, { url: 'https://c.test', title: 'C' }],
    history: [{ url: 'https://a.test', visitCount: 5, lastVisit: 20 }, { url: 'https://d.test', visitCount: 1 }],
    searchHistory: [{ query: 'кот' }, { query: 'пёс' }],
  };
  const plan = profileSync.planMerge(local, remote);
  assert.deepEqual(plan.bookmarksToAdd, [{ url: 'https://c.test', title: 'C' }]);
  assert.deepEqual(plan.historyToAdd.map((h) => h.url), ['https://d.test']);
  assert.deepEqual(plan.searchToAdd, ['пёс']);
  assert.equal(plan.conflicts.bookmarks, 1);
  assert.equal(plan.conflicts.searchHistory, 1);
  // Пустые входы не падают.
  const empty = profileSync.planMerge({}, {});
  assert.deepEqual(empty.bookmarksToAdd, []);
  assert.deepEqual(empty.historyToAdd, []);
  assert.deepEqual(empty.searchToAdd, []);
});
const sync = require('../scripts/profile-sync');

test('profile-sync: config whitelist drops secrets and machine-specific settings', () => {
  const picked = sync.pickConfig({
    theme: 'light',
    lang: 'en',
    adBlockEnabled: true,
    domain: { enabled: true, url: 'https://secret.example' },
    passwordMaster: { salt: 'x', hash: 'y' },
    translateApiKey: 'secret-key',
    extensions: [{ path: 'C:/x' }],
    windowState: { width: 1 },
    __proto__: { polluted: true },
    unknown: 'value',
  });
  assert.equal(picked.theme, 'light');
  assert.equal(picked.lang, 'en');
  assert.equal(picked.adBlockEnabled, true);
  for (const bad of ['domain', 'passwordMaster', 'translateApiKey', 'extensions', 'windowState', 'unknown', 'polluted']) {
    assert.equal(Object.prototype.hasOwnProperty.call(picked, bad), false, bad);
  }
});

test('profile-sync: invalid values fall back to safe defaults', () => {
  const picked = sync.pickConfig({ theme: 'neon', lang: 'xx', tabDensity: 'huge', dnsOverHttps: 'evil', forceHttps: 'false' });
  assert.equal(picked.theme, 'dark');
  assert.equal(picked.lang, 'ru');
  assert.equal(picked.tabDensity, 'comfortable');
  assert.equal(picked.dnsOverHttps, 'none');
  assert.equal(picked.forceHttps, false);
});

test('profile-sync: bundle round-trip and validation', () => {
  const bundle = sync.buildBundle({
    profileId: 'default', profileName: 'Main',
    config: { theme: 'light', passwordMaster: 'x' },
    bookmarks: [{ url: 'https://a.example', title: 'A' }],
    history: [{ url: 'https://a.example', visitCount: 2 }],
    searchHistory: [{ query: 'hello' }],
  });
  const parsed = sync.parseBundle(JSON.stringify(bundle));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.bundle.config.theme, 'light');
  assert.equal(parsed.bundle.config.passwordMaster, undefined);
  assert.equal(parsed.bundle.bookmarks.length, 1);

  assert.equal(sync.parseBundle('not json').ok, false);
  assert.equal(sync.parseBundle(JSON.stringify({ type: 'other', version: 1 })).ok, false);
});

test('profile-sync: bookmark merge adds only new http(s) URLs', () => {
  const local = sync.flattenBookmarks([{ url: 'https://a.example' }, { isFolder: true, children: [{ url: 'https://b.example' }] }]);
  const add = sync.mergeBookmarks(local, [
    { url: 'https://a.example' },
    { url: 'https://c.example', title: 'C' },
    { url: 'javascript:alert(1)' },
  ]);
  assert.deepEqual(add, [{ url: 'https://c.example', title: 'C' }]);
});

test('profile-sync: history merge keeps max visits and lastVisit', () => {
  const merged = sync.mergeHistory(
    [{ url: 'https://a.example', visitCount: 2, lastVisit: 100 }],
    [
      { url: 'https://a.example', visitCount: 5, lastVisit: 50 },
      { url: 'https://b.example', visitCount: 1, lastVisit: 300 },
      { url: 'javascript:alert(1)' },
    ]
  );
  const a = merged.find((h) => h.url === 'https://a.example');
  assert.equal(a.visitCount, 5);
  assert.equal(a.lastVisit, 100);
  assert.ok(merged.some((h) => h.url === 'https://b.example'));
  assert.equal(merged.length, 2);
});

test('profile-sync: encrypted bundle roundtrip and wrong passphrase', () => {
  const text = JSON.stringify({ type: 'mix-profile-sync', version: 1, hello: 'world' });
  const enc = sync.encryptBundle(text, 'correct horse battery staple');
  assert.equal(sync.isEncryptedBundle(enc), true);
  assert.equal(enc.data.includes('hello'), false);
  assert.equal(sync.decryptBundle(enc, 'correct horse battery staple'), text);
  assert.throws(() => sync.decryptBundle(enc, 'wrong'));
  assert.equal(sync.isEncryptedBundle({ type: 'other' }), false);
});

test('profile-sync: search history merge dedupes', () => {
  assert.deepEqual(sync.mergeSearchHistory(['a'], [{ query: 'a' }, { query: 'b' }, 'c']), ['b', 'c']);
});
