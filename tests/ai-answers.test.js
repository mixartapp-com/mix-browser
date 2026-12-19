const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-aians-'));
process.env.MIX_DATA_DIR = dir;

const { generateAIAnswer } = require('../search-engine/ai-answers');
const database = require('../search-engine/database');

test('ai-answers: local extractive answer without any endpoint', () => {
  const results = [
    { title: 'Приватный браузер', description: 'MIX Browser блокирует рекламу и трекеры и шифрует трафик через Tor.', url: 'https://example.com/a', domain: 'example.com', score: 3 },
    { title: 'Поиск', description: 'Собственный поисковый индекс отвечает на запросы без слежки.', url: 'https://example.com/b', domain: 'example.com', score: 2 },
  ];
  const answer = generateAIAnswer('приватный браузер', { localResults: results });
  assert.ok(answer, 'answer expected');
  assert.equal(answer.type, 'ai_answer');
  assert.equal(typeof answer.text, 'string');
  assert.ok(answer.text.length > 10);
  assert.ok(answer.citation && answer.citation.url);
  assert.ok(Array.isArray(answer.structured.facts));
});

test('ai-answers: null when there is too little text', () => {
  assert.equal(generateAIAnswer('x', { localResults: [] }), null);
  assert.equal(generateAIAnswer('x', { localResults: [{ title: 'a', description: 'b' }] }), null);
});

test.after(() => {
  try { database.closeFtsIndex(); } catch { /* ignore */ }
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
});
