const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseText, compile, matches, cosmeticCss, suffixList,
  normalizeShields, effectiveShield, normalizeUserFilters,
} = require('../scripts/filter-lists');

const LIST = [
  '[Adblock Plus 2.0]',
  '! comment',
  '||ads.example.com^',
  '||tracker.example.net/pixel',
  '||allow.example.org^',
  '@@||allow.example.org^',
  '||optioned.example.com^$third-party',
  '/regex-rule/',
  'plain-substring-adserver',
  '##.generic-ad',
  '##.common-banner',
  'example.com##.site-ad',
  'example.com#@#.common-banner',
  'sub.example.com##.sub-only',
  'example.com#?#div:has(.x)',
].join('\n');

test('filter-lists: parses supported subset and skips unsupported', () => {
  const c = parseText(LIST);
  assert.equal(c.blockHosts.has('ads.example.com'), true);
  assert.equal(c.blockHosts.has('tracker.example.net'), true);
  assert.equal(c.blockHosts.has('optioned.example.com'), false, '$options rules are skipped');
  assert.deepEqual(c.blockSubstr, ['plain-substring-adserver']);
  assert.equal(c.exceptHosts.has('allow.example.org'), true);
  assert.equal(c.cosmetic.generic.includes('.generic-ad'), true);
  assert.equal(c.cosmetic.byDomain.get('example.com').includes('.site-ad'), true);
  assert.equal(c.cosmetic.exceptByDomain.get('example.com').includes('.common-banner'), true);
  assert.ok(c.stats.skipped >= 2);
});

test('filter-lists: host matching is suffix-aware, path-aware, exceptions win', () => {
  const c = parseText(LIST);
  assert.equal(matches(c, 'https://ads.example.com/banner.js'), true);
  assert.equal(matches(c, 'https://cdn.ads.example.com/x'), true);
  assert.equal(matches(c, 'https://notads.example.com/x'), false);
  assert.equal(matches(c, 'https://tracker.example.net/pixel/1.gif'), true);
  assert.equal(matches(c, 'https://tracker.example.net/other'), false);
  assert.equal(matches(c, 'https://allow.example.org/anything'), false, 'exception overrides block');
  assert.equal(matches(c, 'https://x.test/plain-substring-adserver.js'), true);
  assert.equal(matches(c, 'not a url'), false);
  assert.equal(matches(c, 'file:///C:/x.html'), false);
});

test('filter-lists: cosmetic css merges generic + domain rules, applies exceptions', () => {
  const c = parseText(LIST);
  const css = cosmeticCss(c, 'https://www.example.com/page');
  assert.ok(css.includes('.generic-ad'));
  assert.ok(css.includes('.site-ad'));
  assert.ok(!css.includes('.common-banner'), 'generic exception for domain removes it');
  assert.ok(!css.includes('.sub-only'), 'sub.example.com rule does not apply to www');
  const cssSub = cosmeticCss(c, 'https://sub.example.com/');
  assert.ok(cssSub.includes('.sub-only'));
  assert.ok(cosmeticCss(c, 'https://unrelated.test/').includes('.generic-ad'));
});

test('filter-lists: cosmetic css is capped', () => {
  const many = Array.from({ length: 300 }, (_, i) => '##.ad' + i).join('\n');
  const c = parseText(many);
  const css = cosmeticCss(c, 'https://example.com/', 1000);
  assert.ok(css.length <= 1100);
});

test('filter-lists: suffixList', () => {
  assert.deepEqual(suffixList('a.b.example.com'), ['a.b.example.com', 'b.example.com', 'example.com']);
  assert.deepEqual(suffixList('localhost'), []);
});

test('filter-lists: normalizeShields keeps valid origins/keys only', () => {
  const out = normalizeShields({
    'https://example.com': { adBlock: false, cookieMode: 'blockall', scripts: 'yes', bogus: 1 },
    'ftp://bad': { adBlock: false },
    'not a url': { adBlock: false },
    'https://other.org/path': { trackerBlock: false, cookieMode: 'nope' },
  });
  assert.deepEqual(out, {
    'https://example.com': { adBlock: false, cookieMode: 'blockall' },
    'https://other.org': { trackerBlock: false },
  });
  assert.deepEqual(normalizeShields(null), {});
});

test('filter-lists: effectiveShield merges site over global', () => {
  const global = { adBlockEnabled: true, trackerBlockEnabled: true, noCookies: false, blockThirdPartyCookies: true, forceHttps: true };
  const shields = { 'https://a.test': { adBlock: false, cookieMode: 'allow' } };
  const a = effectiveShield(global, shields, 'https://a.test');
  assert.equal(a.adBlock, false);
  assert.equal(a.trackerBlock, true);
  assert.equal(a.cookieMode, 'allow');
  const b = effectiveShield(global, shields, 'https://b.test');
  assert.equal(b.cookieMode, 'block3p');
  const c = effectiveShield({ noCookies: true }, {}, 'https://c.test');
  assert.equal(c.cookieMode, 'blockall');
  assert.equal(c.scripts, false);
});

test('filter-lists: aggressive mode is a per-site override with global default', () => {
  assert.equal(effectiveShield({}, {}, 'https://a.test').aggressive, false);
  assert.equal(effectiveShield({ aggressiveMode: true }, {}, 'https://a.test').aggressive, true);
  assert.equal(effectiveShield({ aggressiveMode: true }, { 'https://a.test': { aggressive: false } }, 'https://a.test').aggressive, false);
  const norm = normalizeShields({ 'https://a.test': { aggressive: true } });
  assert.deepEqual(norm, { 'https://a.test': { aggressive: true } });
});

test('filter-lists: user filters compile with the engine', () => {
  const text = normalizeUserFilters('  ! my rule\n||my-ads.test^\n\n##.my-banner   \n');
  assert.equal(text, '! my rule\n||my-ads.test^\n##.my-banner');
  const c = compile(['||ads.example.com^', text]);
  assert.equal(matches(c, 'https://my-ads.test/x.js'), true);
  assert.equal(matches(c, 'https://ads.example.com/x.js'), true);
  assert.ok(cosmeticCss(c, 'https://any.test/').includes('.my-banner'));
  assert.equal(normalizeUserFilters(null), '');
  assert.ok(normalizeUserFilters('x'.repeat(300000)).length <= 200000);
});

test('filter-lists: real bundled lists compile to a substantial matcher', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..', 'assets', 'filter-lists');
  if (!fs.existsSync(path.join(dir, 'easylist.txt'))) return;
  const compiled = compile([
    fs.readFileSync(path.join(dir, 'easylist.txt'), 'utf8'),
    fs.readFileSync(path.join(dir, 'easyprivacy.txt'), 'utf8'),
  ]);
  assert.ok(compiled.stats.hostRules > 10000, 'host rules: ' + compiled.stats.hostRules);
  assert.ok(compiled.stats.cosmeticRules > 1000);
  assert.equal(matches(compiled, 'https://ad.doubleclick.net/ad'), true);
  assert.equal(matches(compiled, 'https://googlesyndication.com/pagead/js/adsbygoogle.js'), true);
  assert.equal(matches(compiled, 'https://example.com/article'), false);
});
