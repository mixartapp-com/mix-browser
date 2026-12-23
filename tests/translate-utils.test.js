const test = require('node:test');
const assert = require('node:assert/strict');
const { splitForPublicTranslate, guessLang } = require('../scripts/translate-utils');

test('translate-utils: split keeps text, respects limit, prefers sentence boundaries', () => {
  assert.deepEqual(splitForPublicTranslate(''), []);
  assert.deepEqual(splitForPublicTranslate('short'), ['short']);
  const sentence = 'Первое предложение. Второе предложение. ';
  const text = sentence.repeat(40);
  const parts = splitForPublicTranslate(text, 120);
  assert.ok(parts.length > 1);
  for (const p of parts) assert.ok(p.length <= 121, 'chunk length ' + p.length);
  assert.equal(parts.join(''), text, 'no characters lost');
  assert.ok(parts[0].endsWith('. '), 'cut at sentence boundary: ' + JSON.stringify(parts[0].slice(-5)));
});

test('translate-utils: long word without separators is hard-split', () => {
  const text = 'x'.repeat(250);
  const parts = splitForPublicTranslate(text, 100);
  assert.equal(parts.join(''), text);
  for (const p of parts) assert.ok(p.length <= 101);
});

test('translate-utils: guessLang by script', () => {
  assert.equal(guessLang('Привет мир'), 'ru');
  assert.equal(guessLang('Привіт світ'), 'uk');
  assert.equal(guessLang('Hello world'), 'en');
  assert.equal(guessLang(''), 'en');
});
