const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeContainers, sanitizeContainerId, containerPartition } = require('../scripts/containers');

test('containers: normalize keeps valid entries, defaults color/name', () => {
  const out = normalizeContainers([
    { id: 'c-work', name: 'Работа', color: '#3B82F6' },
    { id: 'c2', name: '  Личное  ', color: 'red' },
    { id: 'c3', color: '' },
  ]);
  assert.deepEqual(out, [
    { id: 'c-work', name: 'Работа', color: '#3B82F6' },
    { id: 'c2', name: 'Личное', color: '#3b82f6' },
    { id: 'c3', name: 'Контейнер', color: '#3b82f6' },
  ]);
});

test('containers: normalize rejects bad ids, dupes, non-objects; caps at 20', () => {
  assert.deepEqual(normalizeContainers(null), []);
  assert.deepEqual(normalizeContainers('x'), []);
  const out = normalizeContainers([
    { id: '../evil', name: 'x' },
    { id: 'has space', name: 'y' },
    { id: '', name: 'z' },
    null, 42, 'str',
    { id: 'ok-1', name: 'Первый' },
    { id: 'ok-1', name: 'Дубль' },
    ...Array.from({ length: 30 }, (_, i) => ({ id: 'c' + i, name: 'N' + i })),
  ]);
  assert.equal(out.length, 20);
  assert.equal(out[0].id, 'ok-1');
  assert.equal(sanitizeContainerId('a_B'), null);
  assert.equal(sanitizeContainerId('Abc-123'), 'Abc-123');
});

test('containers: partition format isolates containers within profile', () => {
  assert.equal(containerPartition('persist:mix-main', 'c-work'), 'persist:mix-main-container-c-work');
  assert.equal(containerPartition('persist:mix-work', 'c2'), 'persist:mix-work-container-c2');
  assert.equal(containerPartition('persist:mix-main', null), 'persist:mix-main');
  assert.equal(containerPartition(undefined, 'bad id'), 'persist:mix-main');
  assert.equal(containerPartition('', 'c1'), 'persist:mix-main-container-c1');
});

test('containers: long names are truncated to 40 chars', () => {
  const out = normalizeContainers([{ id: 'c1', name: 'д'.repeat(100) }]);
  assert.equal(out[0].name.length, 40);
});
