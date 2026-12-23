const test = require('node:test');
const assert = require('node:assert/strict');
const { BUILTIN, MAX_CUSTOM, isValidTemplate, normalizeCustom, allEngines, resolveEngine, mixTemplate, templateFor, buildSearchUrl } = require('../scripts/search-engines');

test('search-engines: builtin list is unique and mix is first', () => {
  const ids = BUILTIN.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids[0], 'mix');
  assert.ok(ids.includes('brave') && ids.includes('google') && ids.includes('ddg'));
});

test('search-engines: template validation', () => {
  assert.equal(isValidTemplate('https://x.test/?q={query}'), true);
  assert.equal(isValidTemplate('http://x.test/?q={query}'), true);
  assert.equal(isValidTemplate('https://x.test/?q=no-placeholder'), false);
  assert.equal(isValidTemplate('ftp://x.test/{query}'), false);
  assert.equal(isValidTemplate('javascript:alert({query})'), false);
  assert.equal(isValidTemplate(''), false);
  assert.equal(isValidTemplate(null), false);
});

test('search-engines: custom normalization rejects junk and caps', () => {
  const list = normalizeCustom([
    { id: 'My Eng', name: 'My', template: 'https://m.test/?q={query}' },
    { id: 'bad', name: 'Bad', template: 'https://m.test/?q=no' },
    { id: 'ftp', name: 'Ftp', template: 'ftp://m.test/{query}' },
    { id: 'google', name: 'Google', template: 'https://g.test/{query}' },
    { id: 'my-eng', name: 'Dup', template: 'https://d.test/{query}' },
    { id: 'x', name: '', template: 'https://x.test/{query}' },
    null,
    'junk',
  ]);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'myeng');
  assert.equal(list[0].name, 'My');
  assert.equal(list[1].id, 'my-eng');

  const many = [];
  for (let i = 0; i < MAX_CUSTOM + 5; i++) many.push({ id: 'e' + i, name: 'E' + i, template: 'https://e' + i + '.test/?q={query}' });
  assert.equal(normalizeCustom(many).length, MAX_CUSTOM);
});

test('search-engines: resolve falls back to mix', () => {
  assert.equal(resolveEngine([], 'google').id, 'google');
  assert.equal(resolveEngine([], 'nope').id, 'mix');
  assert.equal(resolveEngine(null, null).id, 'mix');
  const custom = [{ id: 'mine', name: 'Mine', template: 'https://m.test/?q={query}' }];
  assert.equal(resolveEngine(custom, 'mine').template, 'https://m.test/?q={query}');
  assert.equal(allEngines(custom).length, BUILTIN.length + 1);
});

test('search-engines: mix template uses configured base', () => {
  assert.equal(mixTemplate('https://suruuk.ru/'), 'https://suruuk.ru/?q={query}');
  assert.equal(mixTemplate(''), 'https://suruuk.ru/?q={query}');
  assert.equal(templateFor({ id: 'mix' }, 'http://127.0.0.1:3456'), 'http://127.0.0.1:3456/?q={query}');
});

test('search-engines: build url encodes the query', () => {
  const google = resolveEngine([], 'google');
  assert.equal(buildSearchUrl(google, 'a b&c', ''), 'https://www.google.com/search?q=a%20b%26c');
  assert.equal(buildSearchUrl(resolveEngine([], 'mix'), 'яндекс', 'https://s.test'), 'https://s.test/?q=%D1%8F%D0%BD%D0%B4%D0%B5%D0%BA%D1%81');
  assert.equal(buildSearchUrl(google, '', ''), 'https://www.google.com/search?q=');
});
