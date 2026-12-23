const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { extractZip } = require('../scripts/crx');

// Минимальный ZIP-билдер: stored-записи, central directory с unix-режимом в
// externalFileAttributes (старшие 16 бит), как у настоящих CRX-архивов.
function makeZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = Buffer.from(entry.data || '', 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt32LE(0, 14); // crc (yauzl не проверяет)
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x031e, 4); // made by: unix
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(0, 16); // crc
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(entry.mode ? (entry.mode << 16) >>> 0 : 0, 38);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, data);
    centrals.push(central, name);
    offset += local.length + name.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'mix-crx-'));
}

test('crx: extracts regular entries under destDir', async () => {
  const dir = tmpDir();
  await extractZip(makeZip([
    { name: 'manifest.json', data: '{"name":"x"}' },
    { name: 'sub/app.js', data: 'console.log(1)' },
  ]), dir);
  assert.equal(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'), '{"name":"x"}');
  assert.equal(fs.readFileSync(path.join(dir, 'sub', 'app.js'), 'utf8'), 'console.log(1)');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('crx: rejects parent traversal', async () => {
  const dir = tmpDir();
  await assert.rejects(extractZip(makeZip([{ name: '../evil.txt', data: 'x' }]), dir), /unsafe-zip-entry/);
  assert.equal(fs.existsSync(path.join(path.dirname(dir), 'evil.txt')), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('crx: rejects absolute paths and drive letters', async () => {
  const dir = tmpDir();
  await assert.rejects(extractZip(makeZip([{ name: '/abs.txt', data: 'x' }]), dir), /unsafe-zip-entry/);
  await assert.rejects(extractZip(makeZip([{ name: 'C:/win.txt', data: 'x' }]), dir), /unsafe-zip-entry/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('crx: rejects symlink entries', async () => {
  const dir = tmpDir();
  await assert.rejects(
    extractZip(makeZip([{ name: 'link', data: '/etc/passwd', mode: 0o120777 }]), dir),
    /unsafe-zip-entry/
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

test('crx: rejects backslash traversal', async () => {
  const dir = tmpDir();
  await assert.rejects(extractZip(makeZip([{ name: '..\\evil.txt', data: 'x' }]), dir), /unsafe-zip-entry/);
  fs.rmSync(dir, { recursive: true, force: true });
});
