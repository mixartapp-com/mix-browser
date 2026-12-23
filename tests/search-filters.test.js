const test = require('node:test');
const assert = require('node:assert/strict');
const sf = require('../search-engine/search-filters');

test('search-filters: extractOperators pulls site/filetype out of the query', () => {
  const a = sf.extractOperators('site:example.com наука filetype:pdf');
  assert.equal(a.query, 'наука');
  assert.equal(a.site, 'example.com');
  assert.equal(a.filetype, 'pdf');
  const b = sf.extractOperators('  обычный   запрос ');
  assert.deepEqual(b, { query: 'обычный запрос', site: '', filetype: '' });
  const c = sf.extractOperators('ext:.DOCX тест');
  assert.equal(c.filetype, 'docx');
  assert.equal(c.query, 'тест');
  const d = sf.extractOperators('site:bad_host! запрос');
  assert.equal(d.site, '', 'invalid site operator dropped');
  assert.equal(d.query, 'запрос');
});

test('search-filters: normalizeFilters period and explicit dates', () => {
  const now = 1700000000000;
  const p = sf.normalizeFilters({ period: 'week' }, now);
  assert.equal(p.dateFrom, now - 7 * 86400000);
  assert.equal(p.dateTo, null);
  const explicit = sf.normalizeFilters({ dateFrom: '2024-01-01', dateTo: '2024-02-01' }, now);
  assert.equal(explicit.dateFrom, Date.parse('2024-01-01'));
  assert.equal(explicit.dateTo, Date.parse('2024-02-01'));
  const swapped = sf.normalizeFilters({ dateFrom: 2000, dateTo: 1000 }, now);
  assert.ok(swapped.dateFrom < swapped.dateTo, 'range auto-swapped');
  const junk = sf.normalizeFilters({ period: 'forever', site: 'bad host', filetype: '..exe!' }, now);
  assert.deepEqual(junk, { site: '', filetype: '', period: '', dateFrom: null, dateTo: null });
});

test('search-filters: parseDateMs handles ms, seconds and ISO', () => {
  assert.equal(sf.parseDateMs(1700000000000), 1700000000000);
  assert.equal(sf.parseDateMs(1700000000), 1700000000000);
  assert.equal(sf.parseDateMs('1700000000'), 1700000000000);
  assert.equal(sf.parseDateMs('2024-01-15'), Date.parse('2024-01-15'));
  assert.equal(sf.parseDateMs('not-a-date'), null);
  assert.equal(sf.parseDateMs(null), null);
});

test('search-filters: site matching includes subdomains, www-insensitive', () => {
  const filters = sf.normalizeFilters({ site: 'example.com' });
  assert.equal(sf.matchesFilters({ url: 'https://example.com/a', domain: 'example.com' }, filters), true);
  assert.equal(sf.matchesFilters({ url: 'https://sub.example.com/a' }, filters), true);
  assert.equal(sf.matchesFilters({ url: 'https://www.example.com/a' }, filters), true);
  assert.equal(sf.matchesFilters({ url: 'https://notexample.com/a' }, filters), false);
  assert.equal(sf.matchesFilters({ url: 'https://example.com.evil.com/a' }, filters), false);
});

test('search-filters: filetype matching uses pathname suffix', () => {
  const filters = sf.normalizeFilters({ filetype: 'pdf' });
  assert.equal(sf.matchesFilters({ url: 'https://x.com/doc.PDF?v=2' }, filters), true);
  assert.equal(sf.matchesFilters({ url: 'https://x.com/doc.pdf.html' }, filters), false);
  assert.equal(sf.matchesFilters({ url: 'https://x.com/page' }, filters), false);
});

test('search-filters: date filtering uses crawled_at from result or index page', () => {
  const now = 1700000000000;
  const filters = sf.normalizeFilters({ period: 'month' }, now);
  const pagesMap = { 'https://old.example/x': { crawled_at: now - 90 * 86400000 } };
  assert.equal(sf.matchesFilters({ url: 'https://x.example/y', crawled_at: now - 86400000 }, filters, pagesMap), true);
  assert.equal(sf.matchesFilters({ url: 'https://old.example/x', crawled_at: now - 90 * 86400000 }, filters, pagesMap), false);
  assert.equal(sf.matchesFilters({ url: 'https://old.example/x' }, filters, pagesMap), false, 'falls back to pagesMap crawled_at');
  assert.equal(sf.matchesFilters({ url: 'https://nodate.example/z' }, filters, pagesMap), false, 'dateless excluded under date filter');
});

test('search-filters: applyResultFilters no-op without filters and filterKey stable', () => {
  const list = [{ url: 'https://a.com/1.pdf' }, { url: 'https://b.com/2.html' }];
  assert.deepEqual(sf.applyResultFilters(list, {}), list);
  assert.equal(sf.filterKey({}), '');
  assert.equal(sf.filterKey({ site: 'a.com', filetype: 'pdf' }), 'a.com|pdf||');
  assert.equal(sf.filterKey({ site: 'A.COM' }), sf.filterKey({ site: 'a.com' }));
});
