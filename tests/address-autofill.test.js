const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeAddress, matchAddressFields, buildFillScript, addressId } = require('../scripts/address-autofill');

test('address: normalize trims, caps and requires something', () => {
  assert.equal(normalizeAddress(null), null);
  assert.equal(normalizeAddress({}), null);
  const a = normalizeAddress({ name: '  Иван ', street: 'x'.repeat(500), city: 'Москва', zip: '101000', junk: 1 });
  assert.equal(a.name, 'Иван');
  assert.equal(a.street.length, 240);
  assert.equal(a.city, 'Москва');
  assert.equal(a.label, 'Иван');
  assert.equal(a.junk, undefined);
  assert.equal(normalizeAddress({ email: 'a@b.c' }).label, 'a@b.c');
});

test('address: match fields by autocomplete first', () => {
  const m = matchAddressFields([
    { autocomplete: 'section-red shipping street-address' },
    { autocomplete: 'postal-code' },
    { autocomplete: 'cc-number', name: 'card' },
    { type: 'password', autocomplete: 'current-password' },
    { name: 'agree', type: 'checkbox' },
  ]);
  assert.deepEqual(m, [{ index: 0, key: 'street' }, { index: 1, key: 'zip' }]);
});

test('address: match fields by russian and english hints', () => {
  const m = matchAddressFields([
    { placeholder: 'Индекс' },
    { label: 'Город' },
    { label: 'Улица, дом' },
    { name: 'user_email' },
    { placeholder: 'Телефон' },
    { label: 'Страна' },
    { label: 'Имя получателя' },
    { type: 'hidden', name: 'city' },
  ]);
  assert.deepEqual(m, [
    { index: 0, key: 'zip' },
    { index: 1, key: 'city' },
    { index: 2, key: 'street' },
    { index: 3, key: 'email' },
    { index: 4, key: 'phone' },
    { index: 5, key: 'country' },
    { index: 6, key: 'name' },
  ]);
});

test('address: fill script embeds escaped values only', () => {
  const evil = 'x"; alert(1); //';
  const script = buildFillScript({ name: 'Evil', street: evil, city: 'City' });
  const m = script.match(/var ADDR = (.+?);\n/);
  assert.ok(m, 'ADDR literal present');
  const parsed = JSON.parse(m[1]);
  assert.deepEqual(parsed, { name: 'Evil', street: evil, city: 'City' });
  assert.ok(!script.includes('alert(1); //\n'));
  assert.equal(buildFillScript({}) .includes('var ADDR = {};'), true);
});

test('address: id is stable-shaped', () => {
  assert.match(addressId('x'), /^a[0-9a-z]+$/);
});
