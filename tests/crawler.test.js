const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-crawl-'));
process.env.MIX_DATA_DIR = dir;
process.env.MIX_ALLOW_PRIVATE_CRAWL = '1';

const crawler = require('../search-engine/crawler');
const database = require('../search-engine/database');
const config = require('../search-engine/config');

test('crawler: BFS honors depth, robots and page limit', { timeout: 30000 }, async () => {
  config.MAX_CRAWL_DEPTH = 2;
  config.MAX_CRAWL_PAGES = 10;
  config.CRAWL_DELAY_MS = 0;
  config.FOLLOW_SITEMAP = false;

  const routes = {
    '/': ['/a', '/b', '/blocked'],
    '/a': ['/c'],
    '/b': [],
    '/c': ['/deep'],
    '/deep': [],
    '/blocked': [],
  };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/robots.txt') {
      res.setHeader('content-type', 'text/plain');
      return res.end('User-agent: *\nDisallow: /blocked\n');
    }
    const links = routes[u.pathname];
    if (!links) { res.statusCode = 404; return res.end('nope'); }
    res.setHeader('content-type', 'text/html');
    res.end('<html><head><title>' + u.pathname + '</title></head><body>' + links.map((l) => '<a href="' + l + '">' + l + '</a>').join('') + '</body></html>');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;

  await crawler.startCrawl({ seeds: [base + '/'], maxDepth: 2 });

  const urls = database.getAllPages().map((p) => p.url);
  assert.ok(urls.includes(base + '/'));
  assert.ok(urls.includes(base + '/a'));
  assert.ok(urls.includes(base + '/b'));
  assert.ok(urls.includes(base + '/c'));
  assert.ok(!urls.includes(base + '/blocked'), 'robots disallow must be honored');
  assert.ok(!urls.includes(base + '/deep'), 'depth limit must be honored');
  assert.ok(urls.length <= 10, 'page limit');

  if (server.closeAllConnections) server.closeAllConnections();
  await new Promise((r) => server.close(r));
});

test('crawler: private host detection', () => {
  assert.equal(crawler.isPrivateHost('127.0.0.1'), true);
  assert.equal(crawler.isPrivateHost('192.168.1.10'), true);
  assert.equal(crawler.isPrivateHost('10.0.0.5'), true);
  assert.equal(crawler.isPrivateHost('172.20.0.1'), true);
  assert.equal(crawler.isPrivateHost('example.com'), false);
});

test('crawler: robots longest match and allow', () => {
  const parsed = crawler.parseRobots('User-agent: *\nDisallow: /p\nAllow: /p/open\n');
  assert.equal(crawler.robotsAllows(parsed, '/p/x'), false);
  assert.equal(crawler.robotsAllows(parsed, '/p/open/x'), true);
  assert.equal(crawler.robotsAllows(parsed, '/other'), true);
});

test.after(() => {
  try { database.closeFtsIndex(); } catch { /* ignore */ }
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows: open files */ }
});
