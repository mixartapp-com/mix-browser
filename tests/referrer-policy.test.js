const test = require('node:test');
const assert = require('node:assert/strict');
const rp = require('../scripts/referrer-policy');

test('referrer: default mode leaves header untouched', () => {
  assert.equal(rp.applyReferrerPolicy('https://a.com/page?x=1', 'https://a.com/', 'https://b.com/', 'default'), 'https://a.com/page?x=1');
  assert.equal(rp.applyReferrerPolicy('https://a.com/', 'https://a.com/', 'https://b.com/', 'bogus'), 'https://a.com/');
});

test('referrer: none mode always deletes', () => {
  assert.equal(rp.applyReferrerPolicy('https://a.com/page', 'https://a.com/', 'https://a.com/other', 'none'), null);
  assert.equal(rp.applyReferrerPolicy('', 'https://a.com/', 'https://b.com/', 'none'), '');
});

test('referrer: strict-origin keeps same-host referrer fully', () => {
  assert.equal(
    rp.applyReferrerPolicy('https://a.com/deep/page?q=1', 'https://a.com/deep/page?q=1', 'https://a.com/api/data', 'strict-origin'),
    'https://a.com/deep/page?q=1'
  );
});

test('referrer: strict-origin trims cross-host referrer to origin', () => {
  assert.equal(
    rp.applyReferrerPolicy('https://a.com/deep/page?q=1', 'https://a.com/deep/page?q=1', 'https://b.com/x', 'strict-origin'),
    'https://a.com/'
  );
  assert.equal(
    rp.applyReferrerPolicy('http://a.com:8080/p', 'http://a.com:8080/p', 'https://b.com/x', 'strict-origin'),
    'http://a.com:8080/'
  );
});

test('referrer: strict-origin drops referrer on https→http downgrade', () => {
  assert.equal(
    rp.applyReferrerPolicy('https://a.com/p', 'https://a.com/p', 'http://b.com/x', 'strict-origin'),
    null
  );
});

test('referrer: invalid URLs pass through unchanged', () => {
  assert.equal(rp.applyReferrerPolicy('not a url', 'also not', 'https://b.com/', 'strict-origin'), 'not a url');
  assert.equal(rp.applyReferrerPolicy('https://a.com/p', '', 'https://b.com/', 'strict-origin'), 'https://a.com/p');
});

test('referrer: normalizers and presets', () => {
  assert.equal(rp.normalizeReferrerPolicy('strict-origin'), 'strict-origin');
  assert.equal(rp.normalizeReferrerPolicy('whatever'), 'default');
  assert.equal(rp.normalizePrivacyProfile('strict'), 'strict');
  assert.equal(rp.normalizePrivacyProfile('custom'), 'custom');
  assert.equal(rp.normalizePrivacyProfile('paranoid'), 'standard');
  assert.equal(rp.PRIVACY_PRESETS.strict.referrerPolicy, 'strict-origin');
  assert.equal(rp.PRIVACY_PRESETS.strict.dnt, true);
  assert.equal(rp.PRIVACY_PRESETS.standard.blockThirdPartyCookies, false);
});
