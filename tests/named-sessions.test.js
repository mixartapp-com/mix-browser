const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeNamedSessions } = require('../scripts/named-sessions');

test('named-sessions: keeps valid sessions/tabs, drops invalid', () => {
  const out = normalizeNamedSessions([
    {
      id: 's-1', name: ' Работа ', createdAt: 123,
      tabs: [
        { url: 'https://example.com', title: 'Ex', pinned: true, containerId: 'c-work', proxyMode: 'tor' },
        { url: 'javascript:alert(1)' },
        { url: 'https://ok.test', title: 'Ok' },
        null,
      ],
    },
    { id: 'bad id', name: 'X', tabs: [{ url: 'https://a.test' }] },
    { id: 's-2', name: '', tabs: [{ url: 'https://a.test' }] },
    { id: 's-3', name: 'Empty', tabs: [] },
    { id: 's-1', name: 'Дубль', tabs: [{ url: 'https://a.test' }] },
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 's-1');
  assert.equal(out[0].name, 'Работа');
  assert.equal(out[0].createdAt, 123);
  assert.deepEqual(out[0].tabs.map((t) => t.url), ['https://example.com', 'https://ok.test']);
  assert.deepEqual(out[0].tabs[0], { url: 'https://example.com', title: 'Ex', pinned: true, containerId: 'c-work', proxyMode: 'tor' });
  assert.equal(out[0].tabs[1].proxyMode, null);
});

test('named-sessions: caps and junk input', () => {
  assert.deepEqual(normalizeNamedSessions(null), []);
  assert.deepEqual(normalizeNamedSessions('x'), []);
  const many = Array.from({ length: 40 }, (_, i) => ({ id: 's' + i, name: 'N' + i, tabs: [{ url: 'https://a.test' }] }));
  assert.equal(normalizeNamedSessions(many).length, 30);
  const huge = { id: 's-h', name: 'Huge', tabs: Array.from({ length: 500 }, (_, i) => ({ url: 'https://a.test/' + i })) };
  assert.equal(normalizeNamedSessions([huge])[0].tabs.length, 200);
  assert.equal(normalizeNamedSessions([{ id: 'ok', name: 'x'.repeat(100), tabs: [{ url: 'about:blank' }] }])[0].name.length, 60);
});
