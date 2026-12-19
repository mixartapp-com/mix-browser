const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cr = require('../scripts/crash-report');

test('crash-report: builds a normalized report', () => {
  const r = cr.buildCrashReport({
    kind: 'renderer',
    details: { reason: 'crashed', exitCode: -1073741819 },
    version: '1.2.82', platform: 'win32', arch: 'x64', now: 1700000000000,
  });
  assert.match(r.id, /^crash-/);
  assert.equal(r.kind, 'renderer');
  assert.equal(r.reason, 'crashed');
  assert.equal(r.exitCode, -1073741819);
  assert.equal(r.version, '1.2.82');
  assert.equal(r.at, new Date(1700000000000).toISOString());
});

test('crash-report: writes, lists and trims reports', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-crash-'));
  for (let i = 0; i < 4; i++) {
    cr.writeReport(dir, cr.buildCrashReport({ kind: 'child', details: { reason: 'x' + i }, now: 1700000000000 + i }));
  }
  const list = cr.listReports(dir, 10);
  assert.equal(list.length, 4);
  assert.ok(list[0].file);
  cr.clearReports(dir);
  assert.equal(cr.listReports(dir).length, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});
