const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { available, FtsIndex } = require('../search-engine/fts-index');

test('fts-index: index, search, update and remove', { skip: !available() ? 'node:sqlite unavailable' : false }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-fts-'));
  const idx = new FtsIndex(path.join(dir, 'fts.db'));
  try {
    idx.upsert({ url: 'https://a.example', title: 'Docker guide', description: 'containers', content: 'how to run docker', word_count: 5 });
    idx.upsert({ url: 'https://b.example', title: 'Other page', description: '', content: 'docker docker everywhere', word_count: 3 });
    idx.upsert({ url: 'https://c.example', title: 'Unrelated', description: '', content: 'cooking recipes', word_count: 2 });

    let rows = idx.search(['docker'], 10);
    assert.equal(rows.length, 2);
    assert.ok(rows.every((r) => r.score > 0));
    assert.equal(idx.count(), 3);

    idx.upsert({ url: 'https://c.example', title: 'Kubernetes notes', description: '', content: 'pods and services', word_count: 3 });
    assert.ok(idx.search(['kubernetes'], 10).some((r) => r.url === 'https://c.example'));
    assert.ok(!idx.search(['cooking'], 10).some((r) => r.url === 'https://c.example'));

    idx.remove('https://b.example');
    assert.ok(!idx.search(['docker'], 10).some((r) => r.url === 'https://b.example'));
    assert.equal(idx.count(), 2);
  } finally {
    idx.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
