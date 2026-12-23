const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeTotals, mergeTotals, estimateSaved, formatBytes, formatSavedTime, dayKey, topSites, MAX_HOSTS } = require('../scripts/privacy-stats');

test('privacy-stats: sanitize junk', () => {
  assert.deepEqual(sanitizeTotals(null).ads, 0);
  const t = sanitizeTotals({ ads: '3', trackers: -5, cookies: 1.9, scripts: Infinity, savedBytes: 'x', byHost: { 'A.com': 2, '': 5, 'b.com': '1' } });
  assert.equal(t.ads, 3);
  assert.equal(t.trackers, 0);
  assert.equal(t.cookies, 1);
  assert.equal(t.scripts, 0);
  assert.equal(t.savedBytes, 0);
  assert.deepEqual(t.byHost, { 'a.com': 2, 'b.com': 1 });
});

test('privacy-stats: merge sums and keeps since', () => {
  const base = sanitizeTotals({ ads: 2, trackers: 1, savedBytes: 100, savedMs: 10, since: 12345, byHost: { 'a.com': 2 } });
  const out = mergeTotals(base, { ads: 3, trackers: 4, savedBytes: 50, savedMs: 5, byHost: { 'a.com': 1, 'b.com': 2 } });
  assert.equal(out.ads, 5);
  assert.equal(out.trackers, 5);
  assert.equal(out.savedBytes, 150);
  assert.equal(out.savedMs, 15);
  assert.equal(out.byHost['a.com'], 3);
  assert.equal(out.byHost['b.com'], 2);
  assert.equal(out.since, 12345);
});

test('privacy-stats: byHost capped', () => {
  const many = {};
  for (let i = 0; i < MAX_HOSTS + 20; i++) many['h' + i + '.com'] = 1;
  const t = sanitizeTotals({ byHost: many });
  assert.equal(Object.keys(t.byHost).length, MAX_HOSTS);
  const merged = mergeTotals({ byHost: many }, { byHost: { 'h0.com': 1, 'new.com': 1 } });
  assert.equal(merged.byHost['new.com'], undefined);
  assert.equal(merged.byHost['h0.com'], 2);
});

test('privacy-stats: estimateSaved', () => {
  assert.deepEqual(estimateSaved({ ads: 2, trackers: 1, scripts: 1 }), { bytes: 4 * 45 * 1024, ms: 4 * 80 });
  assert.deepEqual(estimateSaved({ cookies: 9 }), { bytes: 0, ms: 0 });
  assert.deepEqual(estimateSaved(null), { bytes: 0, ms: 0 });
});

test('privacy-stats: formatBytes', () => {
  assert.equal(formatBytes(0, 'ru'), '0 Б');
  assert.equal(formatBytes(1536, 'ru'), '1,5 КБ');
  assert.equal(formatBytes(1536, 'en'), '1.5 KB');
  assert.equal(formatBytes(5 * 1024 * 1024, 'en'), '5.0 MB');
  assert.equal(formatBytes(120 * 1024 * 1024, 'en'), '120 MB');
  assert.equal(formatBytes('junk', 'ru'), '0 Б');
});

test('privacy-stats: formatSavedTime', () => {
  assert.equal(formatSavedTime(0, 'ru'), '0 мин');
  assert.equal(formatSavedTime(90 * 1000, 'ru'), '2 мин');
  assert.equal(formatSavedTime(59 * 60000, 'en'), '59 min');
  assert.equal(formatSavedTime(60 * 60000, 'en'), '1 h');
  assert.equal(formatSavedTime(125 * 60000, 'ru'), '2 ч 5 мин');
});

test('privacy-stats: perDay sanitize and merge', () => {
  const t = sanitizeTotals({ perDay: { '2026-12-20': { ads: 2, trackers: 1 }, 'bad': { ads: 1 }, '2026-12-19': { ads: 0 }, '2026-12-18': 'junk' } });
  assert.deepEqual(t.perDay, { '2026-12-20': { ads: 2, trackers: 1 } });
  const merged = mergeTotals(t, { perDay: { '2026-12-20': { ads: 1, scripts: 3 }, '2026-12-21': { trackers: 2 } } });
  assert.equal(merged.perDay['2026-12-20'].ads, 3);
  assert.equal(merged.perDay['2026-12-20'].scripts, 3);
  assert.equal(merged.perDay['2026-12-21'].trackers, 2);
});

test('privacy-stats: dayKey and topSites', () => {
  assert.match(dayKey(new Date(2026, 11, 20).getTime()), /^2026-12-20$/);
  const sites = topSites({ byHost: { a: 2, b: 5, c: 2 } }, 2);
  assert.deepEqual(sites, [{ host: 'b', count: 5 }, { host: 'a', count: 2 }]);
  assert.deepEqual(topSites(null, 5), []);
});
