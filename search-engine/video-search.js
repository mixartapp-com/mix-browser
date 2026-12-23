/**
 * MIX Search — Поиск по видео
 * Извлечение видео-ссылок из индексированных страниц (YouTube, Vimeo, прямые ссылки)
 */

const { getAllPages } = require('./database');
const config = require('./config');

const VIDEO_DOMAINS = ['youtube.com', 'youtu.be', 'vimeo.com', 'dailymotion.com', 'twitch.tv', 'rutube.ru', 'vk.com'];
const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.ogg', '.mov', '.avi', '.mkv', '.flv'];

function extractVideosFromPage(page) {
  const videos = [];
  const content = page.content || '';
  const url = page.url || '';

  // YouTube вставки
  const ytRegex = /(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/gi;
  let match;
  while ((match = ytRegex.exec(content)) !== null) {
    const videoId = match[1];
    videos.push({
      type: 'youtube',
      videoId,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube.com/embed/${videoId}`,
      thumbnail: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
      pageUrl: page.url,
      pageTitle: page.title || '',
      domain: page.domain || '',
      duration: null,
    });
  }

  // Vimeo
  const viRegex = /vimeo\.com\/(?:channels\/[^/]+\/|[0-9]+)/gi;
  while ((match = viRegex.exec(content)) !== null) {
    videos.push({
      type: 'vimeo',
      url: match[0],
      pageUrl: page.url,
      pageTitle: page.title || '',
      domain: page.domain || '',
      thumbnail: null,
      duration: null,
    });
  }

  // Прямые видео-ссылки
  const urlRegex = /https?:\/\/[^\s"'<>()]+/gi;
  let urlMatch;
  while ((urlMatch = urlRegex.exec(content)) !== null) {
    const u = urlMatch[0];
    const ext = u.split('?')[0].split('.').pop().toLowerCase();
    if (VIDEO_EXTENSIONS.includes('.' + ext) && !videos.find(v => v.url === u)) {
      videos.push({
        type: 'direct',
        url: u,
        pageUrl: page.url,
        pageTitle: page.title || '',
        domain: page.domain || '',
        thumbnail: null,
        duration: null,
      });
    }
  }

  return videos;
}

function searchVideos(query, options = {}) {
  const t0 = Date.now();
  const {
    region = config.DEFAULT_REGION,
    limit = 20,
    offset = 0,
    safe = config.SAFE_SEARCH_DEFAULT || 'moderate',
    duration = null, // short, medium, long
    source = null,   // youtube, vimeo, direct
  } = options;

  const pages = getAllPages();
  const allVideos = [];

  for (const page of pages) {
    if (region !== 'world' && page.region && page.region !== region) continue;

    if (safe === 'strict') {
      const text = `${page.title || ''} ${page.description || ''}`.toLowerCase();
      const adultSignals = ['porno', 'porn', 'xxx', 'sex', 'эротик'];
      if (adultSignals.some(s => text.includes(s))) continue;
    }

    const pageVideos = extractVideosFromPage(page);
    allVideos.push(...pageVideos);
  }

  let filtered = source
    ? allVideos.filter(v => v.type === source)
    : allVideos;

  if (query && query.trim().length > 0) {
    const q = query.toLowerCase();
    filtered = filtered.filter(v =>
      v.pageTitle.toLowerCase().includes(q) ||
      v.url.toLowerCase().includes(q) ||
      v.domain.toLowerCase().includes(q)
    );
  }

  const total = filtered.length;
  const paginated = filtered.slice(offset, offset + limit);

  return {
    query,
    region,
    total,
    results: paginated,
    offset,
    limit,
    safe,
    searchTimeMs: Date.now() - t0,
  };
}

function getVideoSources() {
  const pages = getAllPages();
  const sources = {};
  for (const page of pages) {
    const videos = extractVideosFromPage(page);
    for (const v of videos) {
      sources[v.type] = (sources[v.type] || 0) + 1;
    }
  }
  return Object.entries(sources).map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count);
}

module.exports = { searchVideos, getVideoSources, extractVideosFromPage };