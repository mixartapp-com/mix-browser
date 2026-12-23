const test = require('node:test');
const assert = require('node:assert/strict');
const { parseLimitMB, autoLimitMB, effectiveLimitMB, chooseVictims, isHeavyUrl, idleThresholdMs } = require('../scripts/memory-policy');

test('memory: limit parsing', () => {
  assert.equal(parseLimitMB(0, 100), 0);
  assert.equal(parseLimitMB('1024', 0), 1024);
  assert.equal(parseLimitMB(10, 0), 64);
  assert.equal(parseLimitMB(999999, 0), 65536);
  assert.equal(parseLimitMB('junk', 512), 512);
  assert.equal(parseLimitMB(-5, 256), 256);
});

test('memory: auto and effective limit', () => {
  assert.equal(autoLimitMB(0), 2048);
  assert.equal(autoLimitMB(4096), 2458);
  assert.equal(autoLimitMB(512), 512);
  assert.equal(effectiveLimitMB(0, 8192), 4915);
  assert.equal(effectiveLimitMB(1024, 8192), 1024);
});

function tab(id, extra) {
  return { id, webview: {}, lastActiveAt: 1000, ...(extra || {}) };
}

test('memory: no pressure, no victims', () => {
  const tabs = [tab('a'), tab('b')];
  assert.deepEqual(chooseVictims(tabs, { totalMB: 100, limitMB: 200, minIdleMs: 0 }), []);
  assert.deepEqual(chooseVictims(tabs, { totalMB: 100, limitMB: 0, minIdleMs: 0 }), []);
  assert.deepEqual(chooseVictims(null, { totalMB: 300, limitMB: 100 }), []);
});

test('memory: oldest unprotected tabs first', () => {
  const now = 100000;
  const tabs = [
    tab('active', { lastActiveAt: 1 }),
    tab('split', { lastActiveAt: 2 }),
    tab('pinned', { lastActiveAt: 3, pinned: true }),
    tab('audible', { lastActiveAt: 4, audible: true }),
    tab('sleeping', { lastActiveAt: 5, sleeping: true }),
    tab('pdf', { lastActiveAt: 6, pdfViewer: true }),
    tab('recent', { lastActiveAt: now - 1000 }),
    tab('old', { lastActiveAt: now - 50000 }),
    tab('mid', { lastActiveAt: now - 20000 }),
  ];
  const victims = chooseVictims(tabs, { totalMB: 3000, limitMB: 1000, activeId: 'active', splitId: 'split', now, minIdleMs: 5000 });
  assert.deepEqual(victims, ['old', 'mid']);
});

test('memory: max victims and idle gate', () => {
  const now = 100000;
  const tabs = [tab('a', { lastActiveAt: now - 1000 }), tab('b', { lastActiveAt: now - 5000 }), tab('c', { lastActiveAt: now - 9000 })];
  assert.deepEqual(chooseVictims(tabs, { totalMB: 900, limitMB: 100, now, minIdleMs: 2000, maxVictims: 2 }), ['c', 'b']);
  assert.deepEqual(chooseVictims(tabs, { totalMB: 900, limitMB: 100, now, minIdleMs: 60000 }), []);
});

test('memory: heavy sites get a shorter idle threshold', () => {
  assert.equal(isHeavyUrl('https://www.youtube.com/watch?v=1'), true);
  assert.equal(isHeavyUrl('https://m.vk.com/feed'), true);
  assert.equal(isHeavyUrl('https://x.com/home'), true);
  assert.equal(isHeavyUrl('https://instagram.com/'), true);
  assert.equal(isHeavyUrl('https://example.com/'), false);
  assert.equal(isHeavyUrl('not a url'), false);
  assert.equal(idleThresholdMs('https://youtube.com/', 30 * 60 * 1000), 10 * 60 * 1000);
  assert.equal(idleThresholdMs('https://youtube.com/', 5 * 60 * 1000), 5 * 60 * 1000);
  assert.equal(idleThresholdMs('https://example.com/', 30 * 60 * 1000), 30 * 60 * 1000);
  assert.equal(idleThresholdMs('https://youtube.com/', 0), 10 * 60 * 1000);
});
