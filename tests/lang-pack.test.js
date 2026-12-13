const test = require('node:test');
const assert = require('node:assert/strict');
const { validatePack } = require('../scripts/lang-pack');

test('lang-pack: accepts a valid pack', () => {
  const p = validatePack({ code: 'uk', name: 'Українська', catalog: { 'Настройки': 'Налаштування', 'История': 'Історія' } });
  assert.equal(p.code, 'uk');
  assert.equal(p.name, 'Українська');
  assert.equal(p.catalog['Настройки'], 'Налаштування');
});

test('lang-pack: rejects invalid packs and filters values', () => {
  assert.equal(validatePack(null), null);
  assert.equal(validatePack({ code: '../evil', catalog: { a: 'b' } }), null);
  assert.equal(validatePack({ code: 'ru', catalog: { a: 'b' } }), null);
  assert.equal(validatePack({ code: 'uk', catalog: {} }), null);
  const p = validatePack({ code: 'de', catalog: { ok: 'gut', bad: 42, long: 'x'.repeat(600) } });
  assert.equal(p.catalog.ok, 'gut');
  assert.equal(p.catalog.bad, undefined);
  assert.equal(p.catalog.long, undefined);
});
