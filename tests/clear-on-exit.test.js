const test = require('node:test');
const assert = require('node:assert/strict');
const coe = require('../scripts/clear-on-exit');

test('clear-on-exit: normalize defaults to legacy all-categories for missing/invalid input', () => {
  assert.deepEqual(coe.normalizeClearOnExit(null), coe.DEFAULT_CATEGORIES);
  assert.deepEqual(coe.normalizeClearOnExit('junk'), coe.DEFAULT_CATEGORIES);
  assert.deepEqual(coe.normalizeClearOnExit(undefined), coe.DEFAULT_CATEGORIES);
});

test('clear-on-exit: normalize overrides only boolean keys present', () => {
  const out = coe.normalizeClearOnExit({ cache: false, history: false, cookies: 'yes', bogus: true });
  assert.equal(out.cache, false);
  assert.equal(out.history, false);
  assert.equal(out.cookies, true, 'non-boolean ignored → default');
  assert.equal(out.siteData, true);
  assert.equal('bogus' in out, false);
});

test('clear-on-exit: hasAnySelection', () => {
  assert.equal(coe.hasAnySelection({ cookies: false, cache: false, siteData: false, history: false, searchHistory: false, session: false }), false);
  assert.equal(coe.hasAnySelection({ session: true }), true);
  assert.equal(coe.hasAnySelection(null), true);
});

test('clear-on-exit: storagesFor protects shell localStorage in default session only', () => {
  const all = coe.DEFAULT_CATEGORIES;
  const def = coe.storagesFor(all, true);
  assert.deepEqual(def, ['cookies', 'cache', 'shadercache', 'cachestorage', 'serviceworkers', 'indexdb']);
  const guest = coe.storagesFor(all, false);
  assert.ok(guest.includes('localstorage'));
  assert.ok(guest.includes('sessionstorage'));
  assert.ok(guest.includes('indexdb'));
});

test('clear-on-exit: storagesFor respects categories', () => {
  const none = { cookies: false, cache: false, siteData: false, history: false, searchHistory: false, session: false };
  assert.deepEqual(coe.storagesFor(none, false), []);
  assert.deepEqual(coe.storagesFor({ ...none, cookies: true }, false), ['cookies']);
  assert.deepEqual(coe.storagesFor({ ...none, siteData: true }, true), ['indexdb']);
});

function fakeSession() {
  return {
    storageCalls: [],
    cacheCalls: 0,
    async clearStorageData(arg) { this.storageCalls.push(arg); },
    async clearCache() { this.cacheCalls++; },
  };
}

test('clear-on-exit: perform with defaults clears all sessions and shell-safe storages', async () => {
  const shell = fakeSession();
  const guest = fakeSession();
  const calls = [];
  const res = await coe.performClearOnExit({
    categories: null,
    sessions: [shell, guest, shell],
    defaultSession: shell,
    clearHistory: () => calls.push('history'),
    clearSearchHistory: () => calls.push('search'),
    clearSession: () => calls.push('session'),
  });
  assert.equal(shell.storageCalls.length, 1, 'deduped');
  assert.ok(!shell.storageCalls[0].storages.includes('localstorage'));
  assert.ok(guest.storageCalls[0].storages.includes('localstorage'));
  assert.equal(shell.cacheCalls, 1);
  assert.equal(guest.cacheCalls, 1);
  assert.deepEqual(calls, ['history', 'search', 'session']);
  assert.deepEqual(res.cleared, ['cookies', 'cache', 'site-data', 'history', 'search-history', 'session']);
});

test('clear-on-exit: perform with history only touches nothing else', async () => {
  const ses = fakeSession();
  const res = await coe.performClearOnExit({
    categories: { cookies: false, cache: false, siteData: false, history: true, searchHistory: false, session: false },
    sessions: [ses],
    defaultSession: ses,
    clearHistory: () => {},
    clearSearchHistory: () => { throw new Error('must not be called'); },
    clearSession: () => { throw new Error('must not be called'); },
  });
  assert.equal(ses.storageCalls.length, 0);
  assert.equal(ses.cacheCalls, 0);
  assert.deepEqual(res.cleared, ['history']);
});
