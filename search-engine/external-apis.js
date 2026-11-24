const http = require('node:http');
const qs = require('node:querystring');
const config = require('./config');

const EXTERNAL = {
  brave: {enabled: process.env.MIX_ENABLE_BRAVE !== 'false'},
  duckduckgo: {enabled: process.env.MIX_ENABLE_DUCKDUCKGO !== 'false'},
  yandex: {enabled: process.env.MIX_ENABLE_YANDEX !== 'false'}
};

function qExternal(api, q) {
  return new Promise((resolve, reject) => {
    const h = EXTERNAL[api];
    if (!h) return reject(new Error('no such api'));
    const u = new URL('https://' + api + '.com/search');
    u.search = qs.stringify({q: encodeURIComponent(q), format: 'json'});
    const req = http.request({hostname: u.hostname, path: u.pathname + u.search, method: 'GET', headers: {'Accept': 'application/json'}}, (r) => {
      let d = '';
      r.on('data', c => d += c);
      r.on('end', () => { try { resolve(JSON.parse(d)); } catch { resolve(null); } });
    });
    req.on('error', reject);
    req.end();
  });
}

function norm(r, api) {
  if (!r) return null;
  if (api === 'duckduckgo') {
    if (r.data.Abstract) return {url: r.data.AbstractURL, title: r.data.Heading, description: r.data.Abstract, domain: '', score: 1};
    if (r.data.RelatedTopics) return r.data.RelatedTopics.filter(t => t.Result).map(t => ({url: t.Result.url, title: t.Result.title, description: t.Result.text, domain: '', score: 1}));
  }
  if (api === 'yandex') return {url: r.data.url, title: r.data.title, description: r.data.snippet, domain: r.data.domain, score: r.data.frequency || 1};
  return null;
}

module.exports = {qExternal, norm};