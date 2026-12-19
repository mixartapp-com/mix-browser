const test = require('node:test');
const assert = require('node:assert/strict');
const { siteKey, isThirdParty } = require('../scripts/cookie-policy');

test('cookie-policy: site keys', () => {
  assert.equal(siteKey('https://www.example.com/path'), 'example.com');
  assert.equal(siteKey('example.com'), 'example.com');
  assert.equal(siteKey('a.b.example.co.uk'), 'example.co.uk');
  assert.equal(siteKey('127.0.0.1'), '127.0.0.1');
  assert.equal(siteKey(''), '');
});

test('cookie-policy: third-party detection', () => {
  assert.equal(isThirdParty('https://example.com/page', 'https://cdn.example.com/x.js'), false);
  assert.equal(isThirdParty('https://example.com/page', 'https://tracker.other.com/x.js'), true);
  assert.equal(isThirdParty('https://shop.example.co.uk', 'https://static.example.co.uk/x'), false);
  assert.equal(isThirdParty('https://shop.example.co.uk', 'https://ads.other.co.uk/x'), true);
  assert.equal(isThirdParty('file:///app.html', 'https://x.example/a'), false);
});
