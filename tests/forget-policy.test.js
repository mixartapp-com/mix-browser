const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeSites, shouldForget, MAX_SITES } = require('../scripts/forget-policy');

test('forget: normalize sites', () => {
  assert.deepEqual(normalizeSites(null), {});
  assert.deepEqual(normalizeSites({ 'https://A.test/path': true, 'file:///x': true, 'http://b.test': false, 'https://c.test': 1 }), { 'https://a.test': true, 'https://c.test': true });
  const many = {};
  for (let i = 0; i < MAX_SITES + 5; i++) many['https://s' + i + '.test'] = true;
  assert.equal(Object.keys(normalizeSites(many)).length, MAX_SITES);
});

test('forget: decision', () => {
  assert.equal(shouldForget({ globalOn: true, origin: 'https://a.test' }), true);
  assert.equal(shouldForget({ globalOn: false, origin: 'https://a.test' }), false);
  assert.equal(shouldForget({ globalOn: false, sites: { 'https://a.test': true }, origin: 'https://a.test/' }), true);
  assert.equal(shouldForget({ globalOn: true, sites: {}, origin: 'https://a.test' }), true);
  assert.equal(shouldForget({ globalOn: false, origin: 'about:blank' }), false);
  assert.equal(shouldForget({ globalOn: true, origin: '' }), false);
  assert.equal(shouldForget(), false);
});
