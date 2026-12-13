const test = require('node:test');
const assert = require('node:assert/strict');
const { isTrackingParam, stripTrackingParams, createBlockMatcher } = require('../scripts/url-cleaner');

test('url-cleaner: tracking params are removed, useful ones kept', () => {
  assert.equal(
    stripTrackingParams('https://example.com/page?id=42&utm_source=news&utm_medium=email&fbclid=abc&gclid=xyz'),
    'https://example.com/page?id=42'
  );
  assert.equal(stripTrackingParams('https://example.com/?q=test'), 'https://example.com/?q=test');
  assert.equal(stripTrackingParams('not a url'), 'not a url');
  assert.equal(stripTrackingParams('file:///C:/x.html?utm_source=a'), 'file:///C:/x.html?utm_source=a');
});

test('url-cleaner: param matching', () => {
  assert.equal(isTrackingParam('utm_campaign'), true);
  assert.equal(isTrackingParam('FBCLID'), true);
  assert.equal(isTrackingParam('page'), false);
});

test('url-cleaner: block matcher handles subdomains and paths', () => {
  const match = createBlockMatcher(['doubleclick.net', 'yandex.ru/adfox', 'facebook.com/tr']);
  assert.equal(match('https://ad.doubleclick.net/x.js'), true);
  assert.equal(match('https://doubleclick.net/x.js'), true);
  assert.equal(match('https://notdoubleclick.net/x.js'), false);
  assert.equal(match('https://an.yandex.ru/adfox/show'), true);
  assert.equal(match('https://an.yandex.ru/other'), false);
  assert.equal(match('https://www.facebook.com/tr?id=1'), true);
  assert.equal(match('https://www.facebook.com/profile'), false);
  assert.equal(match('broken'), false);
});
