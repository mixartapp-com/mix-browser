// Внешние источники для вертикалей поиска: картинки (Bing), видео (YouTube),
// новости (Google News RSS). Парсеры чистые и тестируются на фикстурах.
const { fetchText } = require('./external-fetch');

function decodeEntities(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseBingImages(html, limit = 20) {
  const out = [];
  const seen = new Set();
  const re = /\bm="([^"]+)"/g;
  let m;
  const text = String(html || '');
  while ((m = re.exec(text)) && out.length < limit) {
    let j;
    try { j = JSON.parse(decodeEntities(m[1])); } catch { continue; }
    if (!j || !j.murl || !/^https?:\/\//i.test(j.murl) || seen.has(j.murl)) continue;
    seen.add(j.murl);
    out.push({ url: j.murl, pageUrl: j.purl || j.murl, pageTitle: decodeEntities(j.t || '') });
  }
  return out;
}

function parseYouTubeVideos(html, limit = 20) {
  const out = [];
  const seen = new Set();
  const re = /"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{6,})"[\s\S]*?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"\}\]/g;
  let m;
  const text = String(html || '');
  while ((m = re.exec(text)) && out.length < limit) {
    const id = m[1];
    if (seen.has(id)) continue;
    seen.add(id);
    let title = m[2];
    try { title = JSON.parse('"' + title + '"'); } catch { /* ignore */ }
    out.push({
      url: 'https://www.youtube.com/watch?v=' + id,
      thumbnail: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg',
      pageTitle: title,
      title,
      type: 'youtube',
      duration: null,
    });
  }
  return out;
}

function parseGoogleNewsRss(xml, limit = 20) {
  const out = [];
  const items = String(xml || '').match(/<item>[\s\S]*?<\/item>/g) || [];
  for (const it of items) {
    if (out.length >= limit) break;
    const title = decodeEntities((it.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').trim();
    const link = decodeEntities((it.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '').trim();
    const pub = decodeEntities((it.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '').trim();
    const src = decodeEntities((it.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '').trim();
    if (!title || !link) continue;
    out.push({
      url: link,
      title,
      description: '',
      source: src || 'Google News',
      domain: src || 'news.google.com',
      published: pub ? (Date.parse(pub) || undefined) : undefined,
    });
  }
  return out;
}

async function externalImages(query, limit, safe) {
  const adlt = safe === 'strict' ? 'strict' : safe === 'off' ? 'off' : 'moderate';
  const html = await fetchText('https://www.bing.com/images/search?q=' + encodeURIComponent(query) + '&adlt=' + adlt, { timeout: 5000, maxBytes: 3 * 1024 * 1024 });
  return parseBingImages(html, limit);
}

async function externalVideos(query, limit) {
  const html = await fetchText('https://www.youtube.com/results?search_query=' + encodeURIComponent(query), { timeout: 5000, maxBytes: 4 * 1024 * 1024 });
  return parseYouTubeVideos(html, limit);
}

async function externalNews(query, limit, region) {
  const gl = region === 'ua' ? 'UA' : region === 'kz' ? 'KZ' : 'RU';
  const xml = await fetchText('https://news.google.com/rss/search?q=' + encodeURIComponent(query) + '&hl=ru&gl=' + gl + '&ceid=' + gl + ':ru', { timeout: 5000 });
  return parseGoogleNewsRss(xml, limit);
}

module.exports = {
  decodeEntities,
  parseBingImages,
  parseYouTubeVideos,
  parseGoogleNewsRss,
  externalImages,
  externalVideos,
  externalNews,
};
