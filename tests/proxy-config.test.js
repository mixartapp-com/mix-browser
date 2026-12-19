const test = require('node:test');
const assert = require('node:assert/strict');
const px = require('../scripts/proxy-config');

test('proxy: legacy torEnabled resolves to tor mode when proxyMode absent', () => {
  const cfg = px.resolveEffectiveProxy({ torEnabled: true, torProxy: '127.0.0.1:9150' });
  assert.equal(cfg.mode, 'tor');
  assert.equal(cfg.torProxy, '127.0.0.1:9150');
  assert.equal(cfg.valid, true);
});

test('proxy: no settings resolves to direct', () => {
  assert.equal(px.resolveEffectiveProxy({}).mode, 'direct');
  assert.equal(px.resolveEffectiveProxy(null).mode, 'direct');
  assert.equal(px.resolveEffectiveProxy({ torEnabled: false }).mode, 'direct');
});

test('proxy: stored proxyMode wins over legacy torEnabled', () => {
  const cfg = px.resolveEffectiveProxy({ proxyMode: 'custom', torEnabled: true, proxyHost: 'proxy.example.com', proxyPort: 3128 });
  assert.equal(cfg.mode, 'custom');
  assert.equal(cfg.host, 'proxy.example.com');
  assert.equal(cfg.port, 3128);
  assert.equal(px.resolveEffectiveProxy({ proxyMode: 'bogus', torEnabled: true, torProxy: '127.0.0.1:9050' }).mode, 'tor');
});

test('proxy: parseHostPort handles plain and schemed values, rejects junk', () => {
  assert.deepEqual(px.parseHostPort('127.0.0.1:9050'), { host: '127.0.0.1', port: 9050 });
  assert.deepEqual(px.parseHostPort('socks5://127.0.0.1:9050'), { host: '127.0.0.1', port: 9050 });
  assert.equal(px.parseHostPort('127.0.0.1'), null);
  assert.equal(px.parseHostPort('host:abc'), null);
  assert.equal(px.parseHostPort('host:70000'), null);
  assert.equal(px.parseHostPort('bad host:80'), null);
  assert.equal(px.parseHostPort(''), null);
});

test('proxy: cleanHost strips scheme/port/path and rejects bad hosts', () => {
  assert.equal(px.cleanHost(' https://Proxy.Example.com:3128/path '), 'proxy.example.com');
  assert.equal(px.cleanHost('bad host!'), '');
  assert.equal(px.cleanHost('a..b'), '');
  assert.equal(px.cleanHost(''), '');
});

test('proxy: normalizeProxy validates custom mode', () => {
  const bad = px.normalizeProxy({ mode: 'custom', protocol: 'ftp', host: 'bad host', port: 70000 });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.includes('invalid-host'));
  assert.ok(bad.errors.includes('invalid-port'));
  assert.ok(bad.errors.includes('invalid-protocol'));
  const good = px.normalizeProxy({ mode: 'custom', protocol: 'socks5', host: '10.0.0.2', port: '1080', bypass: 'localhost; *.local' });
  assert.equal(good.valid, true);
  assert.equal(good.port, 1080);
  assert.equal(good.bypass, 'localhost; *.local');
});

test('proxy: normalizeProxy flags invalid tor proxy in tor mode only', () => {
  const bad = px.normalizeProxy({ mode: 'tor', torProxy: 'nonsense' });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.includes('invalid-tor-proxy'));
  const direct = px.normalizeProxy({ mode: 'direct', torProxy: 'nonsense' });
  assert.equal(direct.valid, true);
});

test('proxy: sanitizeBypass defaults to <local> and strips unsafe characters', () => {
  assert.equal(px.sanitizeBypass(''), '<local>');
  assert.equal(px.sanitizeBypass(null), '<local>');
  assert.equal(px.sanitizeBypass('<local>'), '<local>');
  assert.equal(px.sanitizeBypass('localhost;<script>'), 'localhost;script');
  assert.equal(px.sanitizeBypass('  a.com ,   b.com  '), 'a.com , b.com');
});

test('proxy: buildElectronProxy for each mode', () => {
  assert.deepEqual(px.buildElectronProxy(px.normalizeProxy({ mode: 'direct' })), { mode: 'direct' });
  assert.deepEqual(px.buildElectronProxy(px.normalizeProxy({ mode: 'system' })), { mode: 'system' });
  assert.deepEqual(
    px.buildElectronProxy(px.normalizeProxy({ mode: 'tor', torProxy: '127.0.0.1:9150' })),
    { mode: 'fixed_servers', proxyRules: 'socks5://127.0.0.1:9150', proxyBypassRules: '<local>' }
  );
  assert.deepEqual(
    px.buildElectronProxy(px.normalizeProxy({ mode: 'custom', protocol: 'http', host: 'proxy.example.com', port: 3128, bypass: 'localhost' })),
    { mode: 'fixed_servers', proxyRules: 'http://proxy.example.com:3128', proxyBypassRules: 'localhost' }
  );
});

test('proxy: isolated tab partitions are distinct persist partitions', () => {
  assert.notEqual(px.TAB_TOR_PARTITION, px.TAB_CUSTOM_PARTITION);
  for (const p of [px.TAB_TOR_PARTITION, px.TAB_CUSTOM_PARTITION]) assert.match(p, /^persist:mix-/);
});

test('proxy: buildTorProxy always targets Tor SOCKS5 for isolated tab', () => {
  assert.deepEqual(px.buildTorProxy('127.0.0.1:9150', '<local>'),
    { mode: 'fixed_servers', proxyRules: 'socks5://127.0.0.1:9150', proxyBypassRules: '<local>' });
  assert.deepEqual(px.buildTorProxy('junk', undefined),
    { mode: 'fixed_servers', proxyRules: 'socks5://127.0.0.1:9050', proxyBypassRules: '<local>' });
  assert.equal(px.buildTorProxy('10.0.0.5:9050', 'localhost').proxyRules, 'socks5://10.0.0.5:9050');
});

test('proxy: buildElectronProxy falls back to direct for invalid tor/custom', () => {
  assert.deepEqual(px.buildElectronProxy(px.normalizeProxy({ mode: 'tor', torProxy: 'junk' })), { mode: 'direct' });
  assert.deepEqual(px.buildElectronProxy(px.normalizeProxy({ mode: 'custom', host: '', port: 0 })), { mode: 'direct' });
  assert.deepEqual(px.buildElectronProxy(null), { mode: 'direct' });
});

test('proxy: maskProxyForRenderer never exposes a password field', () => {
  const masked = px.maskProxyForRenderer(px.normalizeProxy({ mode: 'custom', host: 'h.example', port: 8080, username: 'u' }), true);
  assert.equal(masked.hasPassword, true);
  assert.equal('password' in masked, false);
  assert.equal(masked.username, 'u');
  assert.equal(px.maskProxyForRenderer(px.normalizeProxy({ mode: 'direct' }), false).hasPassword, false);
});
