const test = require('node:test');
const assert = require('node:assert/strict');

test('version-compare: orders dotted versions and ignores v prefix', () => {
  const { compareVersions } = require('../scripts/version-compare');
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
  assert.equal(compareVersions('v1.2.10', '1.2.9'), 1);
  assert.equal(compareVersions('1.2', '1.2.0.0'), 0);
  assert.equal(compareVersions('0.9.9', '1.0.0'), -1);
  assert.equal(compareVersions('2.0', '10.0'), -1);
  assert.equal(compareVersions('', '1.0'), -1);
  assert.equal(compareVersions('1.0', 'junk'), 1);
});
const updater = require('../scripts/auto-updater');

test('updater: semantic version comparison', () => {
  assert.equal(updater.isNewer('1.3.0', '1.2.31'), true);
  assert.equal(updater.isNewer('1.2.31', '1.2.31'), false);
  assert.equal(updater.isNewer('1.2.30', '1.2.31'), false);
  assert.equal(updater.isNewer('v2.0.0', '1.9.9'), true);
  assert.equal(updater.isNewer('1.2.31-beta', '1.2.31'), false);
});

test('updater: picks the platform installer from release assets', () => {
  const byPlatform = {
    win32: [
      { name: 'MIX Browser 1.2.32.exe', browser_download_url: 'https://example/portable.exe', size: 10 },
      { name: 'MIX Browser Setup 1.2.32.exe', browser_download_url: 'https://example/setup.exe', size: 20 },
    ],
    darwin: [
      { name: 'MIX Browser 1.2.32.zip', browser_download_url: 'https://example/app.zip', size: 10 },
      { name: 'MIX Browser 1.2.32.dmg', browser_download_url: 'https://example/app.dmg', size: 20 },
    ],
    linux: [
      { name: 'mix-browser_1.2.32.deb', browser_download_url: 'https://example/app.deb', size: 10 },
      { name: 'MIX-Browser-1.2.32.AppImage', browser_download_url: 'https://example/app.AppImage', size: 20 },
    ],
  };
  const release = {
    assets: [
      { name: 'latest.yml', browser_download_url: 'https://example/latest.yml' },
      ...(byPlatform[process.platform] || byPlatform.win32),
    ],
  };
  const asset = updater.pickAsset(release);
  assert.ok(asset, 'expected an asset for platform ' + process.platform);
  if (process.platform === 'win32') {
    assert.equal(asset.name, 'MIX Browser Setup 1.2.32.exe');
    assert.equal(asset.size, 20);
  } else if (process.platform === 'darwin') {
    assert.match(asset.name, /\.dmg$/i);
  } else {
    assert.match(asset.name, /\.AppImage$/i);
  }
});

test('updater: no assets -> no asset', () => {
  assert.equal(updater.pickAsset({ assets: [] }), null);
  assert.equal(updater.pickAsset(null), null);
});

test('updater: reads sha512 for the matching asset from latest.yml', () => {
  const yml = [
    'version: 1.2.32',
    'files:',
    '  - url: MIX Browser Setup 1.2.32.exe',
    '    sha512: AAAABBBBCCCC==',
    '    size: 100',
    '  - url: MIX Browser Setup 1.2.32.exe.blockmap',
    '    sha512: DDDDEEEEFFFF==',
    '    size: 10',
    'path: MIX Browser Setup 1.2.32.exe',
    'sha512: AAAABBBBCCCC==',
  ].join('\n');
  assert.equal(updater.findSha512(yml, 'MIX Browser Setup 1.2.32.exe'), 'AAAABBBBCCCC==');
  assert.equal(updater.findSha512(yml, 'MIX Browser Setup 1.2.32.exe.blockmap'), 'DDDDEEEEFFFF==');
  assert.equal(updater.findSha512(yml, 'missing.exe'), null);
});

test('updater: findSha512 tolerates dash/dot/space name variants', () => {
  const dashed = [
    'files:',
    '  - url: MIX-Browser-Setup-1.2.104.exe',
    '    sha512: ZZZZYYYYXXXX==',
    'path: MIX-Browser-Setup-1.2.104.exe',
    'sha512: ZZZZYYYYXXXX==',
  ].join('\n');
  // GitHub API отдаёт имя с точками, builder пишет yml с дефисами — сумма должна находиться.
  assert.equal(updater.findSha512(dashed, 'MIX.Browser.Setup.1.2.104.exe'), 'ZZZZYYYYXXXX==');
  assert.equal(updater.findSha512(dashed, 'MIX Browser Setup 1.2.104.exe'), 'ZZZZYYYYXXXX==');
  assert.equal(updater.findSha512(dashed, 'MIX-Browser-Setup-1.2.104.exe'), 'ZZZZYYYYXXXX==');
  assert.equal(updater.findSha512(dashed, 'other.exe'), null);
});

test('updater: streamed sha512 matches crypto', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const crypto = require('node:crypto');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mix-hash-')), 'x.bin');
  const data = crypto.randomBytes(4096);
  fs.writeFileSync(file, data);
  const expected = crypto.createHash('sha512').update(data).digest('base64');
  assert.equal(await updater.sha512File(file), expected);
  fs.rmSync(path.dirname(file), { recursive: true, force: true });
});
