const test = require('node:test');
const assert = require('node:assert/strict');
const ia = require('../search-engine/instant-answers');

test('instant answers: arithmetic', () => {
  assert.equal(ia.tryMath('2+2').title, '4');
  assert.equal(ia.tryMath('2 + 3 * 4').title, '14');
  assert.equal(ia.tryMath('(2 + 3) * 4').title, '20');
  assert.equal(ia.tryMath('2^10').title, '1024');
  assert.equal(ia.tryMath('-5 + 2').title, '-3');
  assert.equal(ia.tryMath('1/0'), null);
  assert.equal(ia.tryMath('alert(1)'), null);
  assert.equal(ia.tryMath('https://example.com/2'), null);
});

test('instant answers: unit conversion', () => {
  assert.equal(ia.tryConversion('10 km to m').title, '10000');
  assert.equal(ia.tryConversion('1 mi -> km').title, '1.609344');
  assert.equal(ia.tryConversion('2 gb в mb').title, '2048');
  assert.equal(ia.tryConversion('90 min in h').title, '1.5');
  assert.equal(ia.tryConversion('100 c to f').title, '212');
  assert.equal(ia.tryConversion('1 kg to km'), null);
});

test('instant answers: dispatcher prefers conversion', () => {
  const r = ia.getInstantAnswer('10 km to m');
  assert.equal(r.type, 'conversion');
  assert.equal(ia.getInstantAnswer('7*6').title, '42');
  assert.equal(ia.getInstantAnswer('hello'), null);
});
