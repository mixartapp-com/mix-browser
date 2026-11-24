/**
 * MIX Search — Расширенное ранжирование результатов
 * PageRank-подобный алгоритм, авторитет домена, свежесть контента, CTR, региональность
 */
const config = require('./config');

/**
 * Вычисление PageRank для всех страниц в индексе на основе изходящих ссылок.
 * Использует метод итераций (Power Iteration).
 */
function computePageRank(pages) {
  const urls = Object.keys(pages);
  const n = urls.length;
  if (n === 0) return {};

  // Инициализация рангов
  const ranks = {};
  for (const u of urls) ranks[u] = 1 / n;

  // Построение карты изходящих ссылок (из индексированных страниц)
  const outLinks = {};
  for (const u of urls) {
    const p = pages[u];
    let links = [];
    if (p && p.outbound_links) {
      try {
        links = JSON.parse(p.outbound_links || '[]');
      } catch { links = []; }
    }
    // Оставляем только ссылки, которые есть в нашем индексе
    outLinks[u] = links.filter(l => ranks[l] !== undefined);
  }

  const d = config.RANKING.PAGE_RANK_DAMPING || 0.85;
  const iterations = config.RANKING.PAGE_RANK_ITERATIONS || 20;

  for (let iter = 0; iter < iterations; iter++) {
    const newRanks = {};
    const leak = (1 - d) / n;

    for (const u of urls) {
      let sum = 0;
      // Найдем все страницы, которые ссылаются на u
      for (const v of urls) {
        if (outLinks[v] && outLinks[v].includes(u)) {
          const vOut = outLinks[v].length || 1;
          sum += ranks[v] / vOut;
        }
      }
      newRanks[u] = leak + d * sum;
    }
    // Нормализация
    let total = 0;
    for (const u of urls) total += newRanks[u];
    for (const u of urls) ranks[u] = newRanks[u] / total;
  }

  return ranks;
}

/**
 * Вычисление авторитета домена на основе количества и качества страниц.
 */
function computeDomainAuthority(pages, pageRanks) {
  const domainStats = {}; // domain -> { count, avgRank, maxRank }

  for (const [url, page] of Object.entries(pages)) {
    const domain = page.domain || '';
    if (!domainStats[domain]) {
      domainStats[domain] = { count: 0, rankSum: 0, maxRank: 0 };
    }
    domainStats[domain].count += 1;
    domainStats[domain].rankSum += (pageRanks[url] || 0);
    domainStats[domain].maxRank = Math.max(domainStats[domain].maxRank, pageRanks[url] || 0);
  }

  const domainAuthority = {};
  for (const [domain, stats] of Object.entries(domainStats)) {
    const avgRank = stats.rankSum / stats.count;
    // Логарифмическая шкала для количества страниц + средний ранг
    domainAuthority[domain] = Math.log(stats.count + 1) * 0.5 + avgRank * 0.5;
  }

  return domainAuthority;
}

/**
 * Свежесть контента — чем новее страница, тем выше оценка.
 * Возвращает коэффициент от 0 до 1.
 */
function computeFreshness(page) {
  const now = Date.now();
  const crawled = page.crawled_at || 0;
  if (!crawled) return 0.5;

  const ageMs = now - crawled;
  const ageDays = ageMs / (1000 * 60 * 60 * 24);

  // Экспоненциальное затухание:半жизнь ~ 90 дней
  const halfLifeDays = 90;
  return Math.exp(-Math.log(2) * ageDays / halfLifeDays);
}

/**
 * Улучшенная оценка результата поиска.
 * Объединяет TF-IDF, PageRank, авторитет домена, свежесть, региональность, CTR.
 */
function rankResults(results, pages, pageRanks, domainAuthority, options = {}) {
  const {
    region = config.DEFAULT_REGION,
    userCtr = {}, // url -> ctr (0..1) из локального хранилища
  } = options;

  const wDomain = config.RANKING.DOMAIN_AUTHORITY_WEIGHT || 0.15;
  const wFresh = config.RANKING.FRESHNESS_WEIGHT || 0.1;
  const wCtr = config.RANKING.CTR_WEIGHT || 0.05;
  const allTermsBonus = config.RANKING.ALL_TERMS_BONUS || 1.5;
  const regionMatchBonus = config.RANKING.REGION_MATCH_BONUS || 1.4;
  const regionMismatchPenalty = config.RANKING.REGION_MISMATCH_PENALTY || 0.6;

  return results.map((r) => {
    const page = pages[r.url] || {};
    let score = r.score || 0; // базовый TF-IDF

    // Бонус за все термы запроса
    if (r.allTermsFound) score *= allTermsBonus;

    // PageRank
    const pr = pageRanks[r.url] || 0;
    score += pr * 2.0;

    // Авторитет домена
    const da = domainAuthority[page.domain || ''] || 0;
    score += da * wDomain;

    // Свежесть
    const fresh = computeFreshness(page);
    score += fresh * wFresh;

    // CTR (поведенческий фактор)
    const ctr = userCtr[r.url] || 0;
    score += ctr * wCtr;

    // Региональность
    let regionMatch = true;
    if (region !== 'world' && page.region && page.region !== region) {
      regionMatch = false;
      score *= regionMismatchPenalty;
    } else if (page.region === region) {
      score *= regionMatchBonus;
    }

    return {
      ...r,
      score: Math.round(score * 1000) / 1000,
      pageRank: Math.round(pr * 1000) / 1000,
      domainAuthority: Math.round(da * 1000) / 1000,
      freshness: Math.round(fresh * 100) / 100,
      regionMatch,
    };
  });
}

/**
 * Фильтрация результатов по безопасному поиску.
 * level: 'strict' | 'moderate' | 'off'
 */
function applySafeSearch(results, level = 'moderate') {
  if (level === 'off') return results;

  const adultSignals = [
    // базовые сигналы для фильтрации (расширяется)
    'porno', 'porn', 'xxx', 'sex', 'seks', 'эротик', 'взросл', '18+',
  ];

  return results.filter((r) => {
    const text = `${r.title || ''} ${r.description || ''} ${r.url || ''}`.toLowerCase();
    if (level === 'strict') {
      // В строгом режиме блокируем даже косвенные сигналы
      return !adultSignals.some((s) => text.includes(s));
    }
    // moderate — блокируем только явные совпадения в URL и заголовке
    const explicit = adultSignals.filter((s) => s.length > 4);
    return !explicit.some((s) => text.includes(s));
  });
}

module.exports = {
  computePageRank,
  computeDomainAuthority,
  computeFreshness,
  rankResults,
  applySafeSearch,
};