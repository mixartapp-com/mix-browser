const test = require('node:test');
const assert = require('node:assert/strict');
const hg = require('../scripts/history-groups');

const DAY = 86400000;
const now = new Date(2026, 11, 13, 15, 30, 0).getTime(); // 13 Dec 2026, 15:30 local
const todayStart = hg.startOfDay(now);

function entry(daysAgo, url) {
  return { url: url || ('https://x.example/' + daysAgo), lastVisit: todayStart - daysAgo * DAY + 3600000 };
}

test('history-groups: buckets by local calendar periods', () => {
  const groups = hg.groupHistoryByDate([
    entry(0), { url: 'just-now', lastVisit: now }, entry(1), entry(3), entry(6), entry(10), entry(29), entry(45), entry(400),
  ], now);
  const byKey = Object.fromEntries(groups.map((g) => [g.key, g.items.length]));
  assert.equal(byKey.today, 2);
  assert.equal(byKey.yesterday, 1);
  assert.equal(byKey.week, 2, '3d and 6d ago');
  assert.equal(byKey.month, 2, '10d and 29d ago');
  assert.equal(byKey.older, 2, '45d and 400d ago');
});

test('history-groups: group bounds are contiguous and delete-ready', () => {
  const bounds = hg.periodBounds(now);
  assert.equal(bounds[0].to, null);
  assert.equal(bounds[0].from, todayStart);
  assert.equal(bounds[1].from, todayStart - DAY);
  assert.equal(bounds[1].to, todayStart);
  assert.equal(bounds[2].from, todayStart - 6 * DAY);
  assert.equal(bounds[2].to, todayStart - DAY);
  assert.equal(bounds[3].from, todayStart - 29 * DAY);
  assert.equal(bounds[3].to, todayStart - 6 * DAY);
  assert.equal(bounds[4].from, 0);
  assert.equal(bounds[4].to, todayStart - 29 * DAY);
});

test('history-groups: items sorted desc, empty/invalid input handled', () => {
  const groups = hg.groupHistoryByDate([entry(0, 'a'), entry(0, 'b'), { url: 'bad' }, null], now);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].key, 'today');
  assert.deepEqual(groups[0].items.map((i) => i.url), ['a', 'b']);
  assert.deepEqual(hg.groupHistoryByDate([], now), []);
  assert.deepEqual(hg.groupHistoryByDate(null, now), []);
  assert.deepEqual(hg.groupHistoryByDate(undefined, now), []);
});

test('history-groups: boundary timestamps land in the right bucket', () => {
  const at = (ts) => hg.groupHistoryByDate([{ url: 'u', lastVisit: ts }], now)[0].key;
  assert.equal(at(todayStart), 'today');
  assert.equal(at(todayStart - 1), 'yesterday');
  assert.equal(at(todayStart - DAY), 'yesterday');
  assert.equal(at(todayStart - DAY - 1), 'week');
  assert.equal(at(todayStart - 6 * DAY), 'week');
  assert.equal(at(todayStart - 6 * DAY - 1), 'month');
  assert.equal(at(todayStart - 29 * DAY), 'month');
  assert.equal(at(todayStart - 29 * DAY - 1), 'older');
});

test('BrowserHistory.removeRange: removes [from,to) only and reports count', () => {
  const { BrowserHistory } = require('../search-engine/browser-features');
  const hist = Object.create(BrowserHistory.prototype);
  hist.data = [100, 200, 300, 400].map((ts) => ({ url: 'u' + ts, lastVisit: ts }));
  let saved = 0;
  hist._scheduleSave = () => { saved++; };
  assert.equal(hist.removeRange(200, 400), 2);
  assert.deepEqual(hist.data.map((h) => h.lastVisit), [100, 400]);
  assert.equal(saved, 1);
  assert.equal(hist.removeRange(0, null), 2, 'null to = open range');
  assert.deepEqual(hist.data, []);
  assert.equal(hist.removeRange(0, 999999), 0, 'no-op on empty');
});
