/**
 * MIX Search — Knowledge Graph Module
 * Локальный Knowledge Graph для структурированной информации
 *
 * Features:
 * - Schema.org JSON-LD parsing (Google-style)
 * - Entity Extraction (всего индекса)
 * - Relationship graph (Сущности → отношения)
 * - Local Knowledge Panels
 * - Disambiguation (для нескольких сущностей с одним именем)
 * - Entity Authority (PageRank-like для каждой сущности)
 */

const { getAllPages } = require('./database');
const { tokenize } = require('./tokenizer');

// --- Schema.org JSON-LD Parser ---

const COMMON_SCHEMA_TYPES = {
  'Article': 'article',
  'NewsArticle': 'article',
  'BlogPosting': 'article',
  'Person': 'person',
  'Organization': 'organization',
  'LocalBusiness': 'organization',
  'Place': 'place',
  'Product': 'product',
  'SoftwareApplication': 'software',
  'VideoObject': 'video',
  'ImageObject': 'image',
  'WebPage': 'page',
  'WebSite': 'site',
  'AboutPage': 'page',
  ' FAQPage': 'faq',
  'Event': 'event',
  'Recipe': 'recipe',
  'HowTo': 'howto',
  'Book': 'book',
  'Film': 'film',
  'MusicAlbum': 'music',
  'MusicRecording': 'music',
  'Thing': 'thing',
};

class SchemaParser {
  /**
   * Парсит JSON-LD схемы из HTML
   */
  parseJsonLD(html) {
    const results = [];
    const regex = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let match;

    while ((match = regex.exec(html)) !== null) {
      try {
        const json = match[1].trim();
        if (!json) continue;
        const parsed = JSON.parse(json);

        if (Array.isArray(parsed)) {
          results.push(...parsed.filter(p => p && p['@type']));
        } else if (parsed && parsed['@type']) {
          results.push(parsed);
        }
      } catch {
        // Skip invalid JSON-LD
      }
    }

    return results;
  }

  /**
   * Парсит microdata (data-* атрибуты)
   */
  parseMicrodata(html) {
    // Упрощённый парсинг microdata - ищем data-* атрибуты
    const results = [];
    const regex = /data-[a-z-]+="([^"]+)"/gi;
    let match;
    while ((match = regex.exec(html)) !== null) {
      // Игнорируем data-url, data-src и другие
      if (match[1].startsWith('http')) {
        results.push({ source: 'microdata', url: match[1] });
      }
    }
    return results;
  }

  /**
   * Извлекает сущности из всех страниц
   */
  extractEntitiesFromPages() {
    const pages = getAllPages();
    const entities = [];

    for (const page of pages) {
      const pageEntities = this.parsePageEntities(page);
      entities.push(...pageEntities);
    }

    return entities;
  }

  parsePageEntities(page) {
    const entities = [];
    const html = page.content || '';

    // JSON-LD схемы
    const jsonld = this.parseJsonLD(html);
    for (const schema of jsonld) {
      const type = this._normalizeType(schema['@type']);
      const entity = {
        name: schema.name || schema.headline || schema.author?.name || schema.organization?.name || schema.brand?.name,
        type,
        url: schema.url || page.url,
        description: schema.description || schema.articleBody || schema.text,
        author: schema.author?.name || schema.author,
        organization: schema.organization?.name,
        startDate: schema.startDate,
        endDate: schema.endDate,
        price: schema.price,
        rating: schema.rating?.value,
        image: schema.image,
        embeds: [schema.embedUrl, schema.thumbnailUrl].filter(Boolean),
      };
      if (entity.name) entities.push(entity);
    }

    // Простые извлечения из текста
    const text = `${page.title || ''} ${page.description || ''} ${page.content || ''}`.substring(0, 1000);
    const words = tokenize(text);
    const capitalizedWords = text.match(/[A-ЯA-Z][a-яa-z]{2,}/g) || [];
    const uniqueCapWords = [...new Set(capitalizedWords)];

    for (const word of uniqueCapWords.slice(0, 10)) {
      if (!entityExists(word, entities)) {
        entities.push({
          name: word,
          type: this._guessEntityType(word, text),
          url: page.url,
          description: text.substring(0, 150),
        });
      }
    }

    return entities;
  }

  _normalizeType(type) {
    if (!type) return 'unknown';
    if (Array.isArray(type)) type = type[0];
    return COMMON_SCHEMA_TYPES[type] || 'thing';
  }

  _guessEntityType(word, text) {
    const w = word.toLowerCase();
    if (['москва', 'петербург', 'киев', 'харьков'].includes(w)) return 'place';
    if (['россия', 'украина', 'китай', 'франция'].includes(w)) return 'place';
    if (['гитхаб', 'яндекс', 'браузер', 'википедия'].includes(w)) return 'organization';
    if (text.includes('создан') || text.includes('разработан') || text.includes('основан')) return 'organization';
    return 'thing';
  }
}

function entityExists(name, entities) {
  return entities.some(e => e.name && e.name.toLowerCase() === name.toLowerCase());
}

// --- Local Knowledge Graph ---

class KnowledgeGraph {
  constructor() {
    this.entities = new Map(); // name -> Entity
    this.typeCounts = {};
    this._built = false;
    // Ленивая инициализация
  }

  _ensureBuilt() {
    if (!this._built) {
      this._buildGraph();
      this._built = true;
    }
  }

  _buildGraph() {
    const parser = new SchemaParser();
    const allEntities = parser.extractEntitiesFromPages();

    for (const entity of allEntities) {
      if (!entity.name) continue;
      const key = entity.name.toLowerCase();

      if (!this.entities.has(key)) {
        this.entities.set(key, {
          name: entity.name,
          type: entity.type,
          urls: new Set([entity.url]),
          description: entity.description,
          author: entity.author,
          organization: entity.organization,
          startDate: entity.startDate,
          endDate: entity.endDate,
          price: entity.price,
          rating: entity.rating,
          image: entity.image,
          relatedTerms: new Set(),
          cooccurrence: new Map(), // related entity -> count
        });
        this.typeCounts[entity.type] = (this.typeCounts[entity.type] || 0) + 1;
      } else {
        const existing = this.entities.get(key);
        existing.urls.add(entity.url);
        if (entity.description && !existing.description) {
          existing.description = entity.description;
        }
      }
    }
  }

  /**
   * Находит все сущности, похожие на query
   */
  findEntities(query) {
    this._ensureBuilt();
    const queryLower = query.toLowerCase();
    const results = [];
    for (const [key, entity] of this.entities) {
      if (key.includes(queryLower) || entity.name.toLowerCase().includes(queryLower)) {
        results.push(entity);
      }
    }
    return results;
  }

  /**
   * Возвращает топ сущностей по типу
   */
  getTopEntities(type, limit = 5) {
    this._ensureBuilt();
    return Array.from(this.entities.values()).filter(e => e.type === type).slice(0, limit);
  }

  /**
   * Сбор локальной информации о сущности
   */
  getLocalInfo(query) {
    this._ensureBuilt();
    const entities = this.findEntities(query);
    if (entities.length === 0) return null;
    const top = entities[0];
    return {
      name: top.name,
      type: top.type,
      description: top.description,
      author: top.author,
      organization: top.organization,
      urls: Array.from(top.urls),
      related: this.getRelatedEntities(top.name, 5),
      cooccurrence: Array.from(top.cooccurrence.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10),
      authority: this.computeEntityAuthority(top),
    };
  }

  /**
   * Связанные сущности
   */
  getRelatedEntities(entityName, limit = 10) {
    this._ensureBuilt();
    const entity = this.entities.get(entityName.toLowerCase());
    if (!entity) return [];
    return Array.from(entity.cooccurrence.entries()).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name]) => name);
  }

  /**
   * Авторитет сущности
   */
  computeEntityAuthority(entity) {
    this._ensureBuilt();
    let authority = entity.urls.size * 2;
    authority += entity.cooccurrence.size * 1.5;
    authority += (entity.author || entity.organization) ? 2 : 0;
    authority += entity.rating ? 1 : 0;
    return Math.round(authority * 10) / 10;
  }

  /**
   * Disambiguation
   */
  disambiguate(query) {
    this._ensureBuilt();
    const entities = this.findEntities(query);
    return entities.map(e => ({
      name: e.name,
      type: e.type,
      description: e.description ? e.description.substring(0, 200) : '',
      authority: this.computeEntityAuthority(e),
    }));
  }
}

const kg = new KnowledgeGraph();

module.exports = {
  SchemaParser,
  KnowledgeGraph,
  kg,
};
