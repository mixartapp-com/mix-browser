const test = require('node:test');
const assert = require('node:assert/strict');
const { isOnionUrl, isOnionHost } = require('../scripts/onion');

test('onion: host detection', () => {
  assert.equal(isOnionHost('abc.onion'), true);
  assert.equal(isOnionHost('a.b.c.onion.'), true);
  assert.equal(isOnionHost('ONION'), true);
  assert.equal(isOnionHost('onion.com'), false);
  assert.equal(isOnionHost('notonion'), false);
  assert.equal(isOnionHost(''), false);
});

test('onion: url detection only for http(s)', () => {
  assert.equal(isOnionUrl('http://duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion/'), true);
  assert.equal(isOnionUrl('https://sub.example.onion/path?q=1'), true);
  assert.equal(isOnionUrl('ftp://x.onion/'), false);
  assert.equal(isOnionUrl('file:///C:/x.onion.html'), false);
  assert.equal(isOnionUrl('https://onion.example.com/'), false);
  assert.equal(isOnionUrl('not a url'), false);
  assert.equal(isOnionUrl(''), false);
});
