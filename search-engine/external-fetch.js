// Небольшой HTTPS/HTTP GET с редиректами и лимитами для внешних медиа-источников.
// Использует глобальные агенты, поэтому при MIX_TOR_PROXY работает через Tor.
const https = require('node:https');
const http = require('node:http');

function chromeMajor() {
  const v = parseInt(String((process.versions && process.versions.chrome) || '140').split('.')[0], 10);
  return v > 0 ? v : 140;
}

function fetchText(rawUrl, options = {}) {
  const maxBytes = options.maxBytes || 2 * 1024 * 1024;
  const timeout = options.timeout || 6000;
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + chromeMajor() + '.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
    'Accept-Encoding': 'identity',
    ...(options.headers || {}),
  };

  return new Promise((resolve, reject) => {
    let redirects = 0;
    const go = (url) => {
      let u;
      try { u = new URL(url); } catch { return reject(new Error('bad url')); }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return reject(new Error('bad protocol'));
      const mod = u.protocol === 'https:' ? https : http;
      const req = mod.get(u, { headers }, (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 4) {
          redirects++;
          res.resume();
          return go(new URL(res.headers.location, u).href);
        }
        if (res.statusCode !== 200) { res.resume(); return reject(new Error('http-' + res.statusCode)); }
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (c) => {
          data += c;
          if (data.length > maxBytes) { req.destroy(); reject(new Error('too large')); }
        });
        res.on('end', () => resolve(data));
      });
      req.setTimeout(timeout, () => req.destroy(new Error('timeout')));
      req.on('error', reject);
    };
    go(rawUrl);
  });
}

module.exports = { fetchText };
