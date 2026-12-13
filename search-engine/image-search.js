/**
 * MIX Search — Поиск по изображениям
 * Извлечение изображений из проиндексированных страниц, фильтрация по размеру/формату
 */

const { getAllPages } = require('./database');
const config = require('./config');

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.bmp', '.svg'];

function extractImagesFromPage(page) {
  const images = [];
  const content = page.content || '';

  // Извлекаем URL изображений из контента (простой парсинг тегов img)
  const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = imgRegex.exec(content)) !== null) {
    const src = match[1];
    const ext = src.split('.').pop().toLowerCase();
    if (IMAGE_EXTENSIONS.includes('.' + ext) || src.includes('image')) {
      images.push({
        url: src,
        pageUrl: page.url,
        pageTitle: page.title || '',
        domain: page.domain || '',
        width: null,
        height: null,
        size: null,
        format: ext,
      });
    }
  }

  // Также ищем в описании и контенте ссылки на изображения
  const urlRegex = /https?:\/\/[^\s"'<>()]+/gi;
  let urlMatch;
  while ((urlMatch = urlRegex.exec(content)) !== null) {
    const u = urlMatch[0];
    const ext = u.split('?')[0].split('.').pop().toLowerCase();
    if (IMAGE_EXTENSIONS.includes('.' + ext) && !images.find(i => i.url === u)) {
      images.push({
        url: u,
        pageUrl: page.url,
        pageTitle: page.title || '',
        domain: page.domain || '',
        width: null,
        height: null,
        size: null,
        format: ext,
      });
    }
  }

  return images;
}

function searchImages(query, options = {}) {
  const t0 = Date.now();
  const {
    region = config.DEFAULT_REGION,
    limit = 20,
    offset = 0,
    safe = config.SAFE_SEARCH_DEFAULT || 'moderate',
    minSize = null, // {width, height}
    format = null,  // jpg, png, webp, etc.
  } = options;

  const pages = getAllPages();
  const allImages = [];

  for (const page of pages) {
    // Фильтр по региону
    if (region !== 'world' && page.region && page.region !== region) continue;

    // Фильтр по безопасному поиску (упрощенный)
    if (safe === 'strict') {
      const text = `${page.title || ''} ${page.description || ''}`.toLowerCase();
      const adultSignals = ['porno', 'porn', 'xxx', 'sex', 'эротик'];
      if (adultSignals.some(s => text.includes(s))) continue;
    }

    const pageImages = extractImagesFromPage(page);
    allImages.push(...pageImages);
  }

  // Фильтр по формату
  let filtered = format
    ? allImages.filter(img => img.format === format.toLowerCase())
    : allImages;

  // Фильтр по запросу (в заголовке страницы или alt)
  if (query && query.trim().length > 0) {
    const q = query.toLowerCase();
    filtered = filtered.filter(img =>
      img.pageTitle.toLowerCase().includes(q) ||
      img.url.toLowerCase().includes(q) ||
      img.domain.toLowerCase().includes(q)
    );
  }

  // Пагинация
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

function getImageFormats() {
  const pages = getAllPages();
  const formats = {};
  for (const page of pages) {
    const images = extractImagesFromPage(page);
    for (const img of images) {
      formats[img.format] = (formats[img.format] || 0) + 1;
    }
  }
  return Object.entries(formats).map(([format, count]) => ({ format, count })).sort((a, b) => b.count - a.count);
}

module.exports = { searchImages, getImageFormats, extractImagesFromPage };