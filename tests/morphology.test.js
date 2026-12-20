const test = require('node:test');
const assert = require('node:assert/strict');

const { tokenize } = require('../search-engine/tokenizer');

test('morphology: inflected Russian forms collapse to the same terms', () => {
  assert.deepEqual(tokenize('Поиском браузеры'), tokenize('поиск браузер'));
  assert.deepEqual(tokenize('новостей'), tokenize('новости'));
});

// related-search должен искать в term-индексе стеммы, а не сырые словоформы,
// иначе запрос «поиском» не находит страницу, проиндексированную как «поиск».
function loadRelatedWithDb(db) {
  const dbPath = require.resolve('../search-engine/database');
  require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
  const relPath = require.resolve('../search-engine/related-search');
  delete require.cache[relPath];
  return require('../search-engine/related-search');
}

test('related-search: inflected query matches the stemmed term index', () => {
  const pages = [{ url: 'https://a.test', title: 'Поиск в интернете', description: '', content: 'браузер поиск' }];
  const termIndex = { 'поиск': [{ url: 'https://a.test' }] };
  const mod = loadRelatedWithDb({ getAllPages: () => pages, getTermIndex: () => termIndex });
  const related = mod.getRelatedSearches('поиском', 5);
  assert.ok(related.some((r) => r.term === 'браузер'), JSON.stringify(related));
});
