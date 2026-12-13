const test = require('node:test');
const assert = require('node:assert/strict');
const { unwrapBingUrl, parseQuery } = require('../search-engine/internet-search');

test('internet-search: unwraps Bing redirect URLs', () => {
  assert.equal(unwrapBingUrl('https://www.bing.com/ck/a?!&u=a1aHR0cHM6Ly9leGFtcGxlLmNvbS8'), 'https://example.com/');
  assert.equal(unwrapBingUrl('https://www.bing.com/ck/a?!&amp;&amp;u=a1aHR0cHM6Ly9leGFtcGxlLmNvbS8'), 'https://example.com/');
  assert.equal(unwrapBingUrl('https://example.org/x'), 'https://example.org/x');
  assert.equal(unwrapBingUrl('not a url'), 'not a url');
});

test('internet-search: parses operators', () => {
  const p = parseQuery('site:github.com docker -windows "exact phrase"');
  assert.ok(Array.isArray(p.terms));
  assert.ok(p.phrases.includes('exact phrase'));
  assert.ok(p.minus.includes('windows'));
});
