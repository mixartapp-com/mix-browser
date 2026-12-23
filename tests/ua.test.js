const test = require('node:test');
const assert = require('node:assert/strict');
const ua = require('../scripts/ua');

test('ua: modern chrome user agent without Electron/MIX tokens', () => {
  const value = ua.buildUserAgent('win32');
  assert.match(value, /Windows NT 10\.0/);
  assert.match(value, new RegExp('Chrome/' + ua.CHROME_MAJOR + '\\.'));
  assert.doesNotMatch(value, /Electron|MIX Browser/i);
  assert.notEqual(ua.buildUserAgent('linux'), value);
});

test('ua: client hints match the spoofed major version', () => {
  const hints = ua.chromeClientHints();
  assert.match(hints['sec-ch-ua'], new RegExp('Chromium";v="' + ua.CHROME_MAJOR));
  assert.match(hints['sec-ch-ua'], /Google Chrome/);
  assert.equal(hints['sec-ch-ua-full-version'], ua.CHROME_MAJOR + '.0.0.0');
});
