const { getAllPages, getTermIndex, setTermIndex, upsertPage, removePage, getPage } = require('./database');
const config = require('./config');
const { computePageRank, computeDomainAuthority, rankResults, applySafeSearch } = require('./ranking');
const { checkQuery } = require('./spell-check');
const { generateAIAnswer, extractQuestion } = require('./ai-answers');
const { applyDiversityFilter, extractSnippetV2, computeFreshness, SpellChecker } = require('./quality');
const { tokenize } = require('./tokenizer');
const { extractOperators, normalizeFilters, applyResultFilters } = require('./search-filters');

const spellChecker = new SpellChecker();

// LTR-модель ранжирования: кэш по mtime, без перезапуска сервера после обучения.
let _ltrModel;
let _ltrMtime = 0;
function getLtrModel() {
  try {
    const fs = require('node:fs');
    const p = config.RANKING.MODEL_PATH;
    if (!p || !fs.existsSync(p)) return null;
    const mt = fs.statSync(p).mtimeMs;
    if (_ltrModel === undefined || mt !== _ltrMtime) {
      _ltrMtime = mt;
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      _ltrModel = require('./learning-to-rank').isValidModel(parsed) ? parsed : null;
    }
    return _ltrModel;
  } catch { return null; }
}

function computeTF(words) {
  const tf = {};
  const total = words.length || 1;
  for (const w of words) tf[w] = (tf[w] || 0) + 1;
  for (const w in tf) tf[w] = tf[w] / total;
  return tf;
}

function computeIDF(totalDocs, docsWithTerm) {
  if (docsWithTerm === 0) return 0;
  return Math.log(totalDocs / docsWithTerm) + 1;
}

// BM25: насыщение частоты термина + нормализация по длине документа.
function bm25Score(tf, df, totalDocs, docLen, avgDocLen, k1 = 1.2, b = 0.75) {
  if (!tf || !totalDocs || !df) return 0;
  const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
  const denom = tf + k1 * (1 - b + b * (docLen / (avgDocLen || 1)));
  if (denom <= 0) return 0;
  return idf * ((tf * (k1 + 1)) / denom);
}

// --- Индексация страницы ---
function indexPage(page) {
  const { url, title, description, content, domain, language, region, word_count } = page;
  const fullText = `${title || ''} ${description || ''} ${content || ''}`.trim();
  const words = tokenize(fullText);
  const tf = computeTF(words);

  const termIndex = getTermIndex();

  // Удаляем старые записи для этого url
  for (const term in termIndex) {
    termIndex[term] = termIndex[term].filter(entry => entry.url !== url);
    if (termIndex[term].length === 0) delete termIndex[term];
  }

  // Добавляем новые
  for (const term in tf) {
    if (!termIndex[term]) termIndex[term] = [];
    termIndex[term].push({ url, tf: tf[term] });
  }

  setTermIndex(termIndex);
  upsertPage(page);
}

// --- Поиск (TF-IDF + PageRank + авторитет домена + свежесть + региональность + безопасный поиск) ---
async function search(query, options = {}) {
  const t0 = Date.now();
  const {
    region = config.DEFAULT_REGION,
    limit = config.DEFAULT_LIMIT,
    offset = 0,
    safe = config.SAFE_SEARCH_DEFAULT || 'moderate',
    userCtr = {},
  } = options;

  // Операторы site:/filetype: в запросе + явные фильтры из API/UI.
  const ops = extractOperators(query);
  query = ops.query || query;
  const filters = normalizeFilters({
    site: options.site || ops.site,
    filetype: options.filetype || ops.filetype,
    period: options.period,
    dateFrom: options.dateFrom,
    dateTo: options.dateTo,
  });

  const words = tokenize(query);
  if (words.length === 0) {
    return { query, results: [], total: 0, region, words: [], instantAnswer: null, spellCheck: null };
  }

  const pages = getAllPages();
  const totalDocs = pages.length || 1;
  const termIndex = getTermIndex();

  const pagesMap = {};
  const docLen = {};
  let totalLen = 0;
  for (const p of pages) {
    pagesMap[p.url] = p;
    const len = Math.max(1, Number(p.word_count) || String(p.content || '').split(/\s+/).length || 1);
    docLen[p.url] = len;
    totalLen += len;
  }
  const avgDocLen = totalLen / totalDocs || 1;
  const k1 = config.RANKING.BM25_K1 !== undefined ? config.RANKING.BM25_K1 : 1.2;
  const b = config.RANKING.BM25_B !== undefined ? config.RANKING.BM25_B : 0.75;

  const docScores = {};
  const docTerms = {};

  // FTS5 (если доступен) даёт кандидатов и BM25 напрямую; иначе JSON-индекс.
  let ftsRows = null;
  try {
    const { getFtsIndex } = require('./database');
    const fts = getFtsIndex ? getFtsIndex() : null;
    if (fts) ftsRows = fts.search(words, 500);
  } catch { ftsRows = null; }

  if (ftsRows && ftsRows.length) {
    for (const row of ftsRows) {
      docScores[row.url] = Math.max(0, Number(row.score) || 0);
      const page = pagesMap[row.url] || {};
      const hay = (String(page.title || '') + ' ' + String(page.description || '') + ' ' + String(page.content || '')).toLowerCase();
      docTerms[row.url] = {};
      for (const w of words) docTerms[row.url][w] = hay.includes(w) ? 1 : 0;
    }
  } else {
    for (const term of words) {
      const entries = termIndex[term] || [];
      const docsWithTerm = entries.length;

      for (const entry of entries) {
        if (!docScores[entry.url]) {
          docScores[entry.url] = 0;
          docTerms[entry.url] = {};
        }
        // В индексе tf нормирован на длину документа — восстанавливаем счётчик.
        const rawTf = entry.tf * (docLen[entry.url] || 1);
        docScores[entry.url] += bm25Score(rawTf, docsWithTerm, totalDocs, docLen[entry.url] || 1, avgDocLen, k1, b);
        docTerms[entry.url][term] = entry.tf;
      }
    }
  }

  const urls = Object.keys(docScores);

  const baseResults = urls.map((url) => {
    const page = pagesMap[url] || {};
    let score = docScores[url];

    const allTermsFound = words.every((w) => docTerms[url] && docTerms[url][w] > 0);
    if (allTermsFound) score *= config.RANKING.ALL_TERMS_BONUS || 1.5;

    score += (page.rank_score || 0) * 0.1;

    let regionMatch = true;
    if (region !== 'world' && page.region && page.region !== region) {
      regionMatch = false;
      score *= config.RANKING.REGION_MISMATCH_PENALTY || 0.6;
    } else if (page.region === region) {
      score *= config.RANKING.REGION_MATCH_BONUS || 1.4;
    }

    return {
      url,
      title: page.title || 'Без названия',
      description: page.description || '',
      domain: page.domain || '',
      region: page.region || region,
      score: Math.round(score * 1000) / 1000,
      regionMatch,
      allTermsFound,
      date: Number(page.crawled_at) > 0 ? new Date(Number(page.crawled_at)).toISOString() : null,
    };
  });

  baseResults.sort((a, b) => b.score - a.score);

  // PageRank + авторитет домена + свежесть + CTR
  const pageRanks = computePageRank(pagesMap);
  const domainAuthority = computeDomainAuthority(pagesMap, pageRanks);
  let ranked = rankResults(baseResults, pagesMap, pageRanks, domainAuthority, { region, userCtr });
  ranked.sort((a, b) => b.score - a.score);
  // Обученная LTR-модель (если есть) переранжирует выдачу; без неё — эвристика.
  try {
    const model = getLtrModel();
    if (model) ranked = require('./learning-to-rank').rankWithModel(ranked, model, userCtr);
  } catch { /* ignore */ }

  // Безопасный поиск
  const safeResults = applySafeSearch(ranked, safe);

  // --- Интернет-поиск (fallback, если локальных результатов недостаточно) ---
  let internetResults = [];
  const MIN_LOCAL_RESULTS = 3;
  if (safeResults.length < MIN_LOCAL_RESULTS) {
    try {
      const { searchInternet } = require('./internet-search');
      internetResults = await searchInternet(query, { safeSearch: safe });
      // Дедупликация: убираем результаты, уже есть в локальных
      const localUrls = new Set(safeResults.map(r => r.url));
      internetResults = internetResults.filter(r => !localUrls.has(r.url));
      // Применяем безопасный поиск к интернет-результатам
      internetResults = applySafeSearch(internetResults, safe);
    } catch (e) {
      console.error('[Indexer] Интернет-поиск ошибка:', e.message);
    }
  }

  // Объединяем: локальные + интернет
  const allResults = [...safeResults, ...internetResults];
  // Сортируем по score
  allResults.sort((a, b) => (b.score || 0) - (a.score || 0));

  // --- AI Answer (Zero-Click Answer) ---
  let aiAnswer = null;
  const allSources = [...safeResults, ...internetResults];
  if (allSources.length >= 2) {
    try {
      aiAnswer = generateAIAnswer(query, {
        localResults: safeResults,
        internetResults: internetResults,
      });
      // Источник ответа: встроенный экстрактивный (без endpoint/ключей).
      // Нейросетевой ответ (если настроен) заменяет его в server.js.
      if (aiAnswer) aiAnswer.provider = 'local';
    } catch (e) {
      console.error('[AI Answer] Error:', e.message);
    }
  }

  // --- Quality Improvements ---

  // 1. Diversity Filter (максимум 3 результата от одного домена)
  let diversified = applyDiversityFilter(allResults);

  // Фильтры выдачи: сайт / тип файла / период (дата crawl или публикации).
  diversified = applyResultFilters(diversified, filters, pagesMap);

  // 2. Freshness Boost (бонус за свежесть)
  for (const r of diversified) {
    const freshness = computeFreshness(pagesMap[r.url] || { crawled_at: Date.now() });
    r.freshness = freshness;
    r.score = (r.score || 0) * (1 + freshness * 0.1);
  }
  diversified.sort((a, b) => b.score - a.score);

  // 3. Улучшенный сниппет (v2 - позиционный)
  const queryTermsForSnippet = words;
  for (const r of diversified) {
    if (!r.description && pagesMap[r.url]) {
      r.description = extractSnippetV2(
        pagesMap[r.url].description || pagesMap[r.url].content || '',
        queryTermsForSnippet,
        200
      );
    }
  }

  // 4. Autocorrect + Spell Check (если результатов мало)
  let spellCheck = null;
  if (diversified.length === 0 && words.length > 0) {
    // Сначала пробуем автокоррекцию
    const correctedQuery = spellChecker.autoCorrect(query);
    if (correctedQuery !== query.trim().toLowerCase()) {
      spellCheck = {
        corrected: correctedQuery,
        suggestions: spellChecker.suggest(words[words.length - 1], 3),
        type: 'autocorrect',
      };
    }
  }

  // --- Технология сокращения вывода результатов ---
  // Когда есть ответ (AI/Zero-Click/Instant), сокращаем список карточек:
  // вместо длинного списка показываем ответ наверху + топ-N.
  // Остальные результаты остаются в total (подгружаются через offset/pagination).
  const reduction = config.SEARCH_OUTPUT_REDUCTION;
  let effectiveLimit = limit;
  let reduced = false;
  if (reduction.ENABLED && aiAnswer && offset === 0 && diversified.length >= reduction.MIN_RESULTS_TO_REDUCE) {
    const compactLimit = Math.min(reduction.COMPACT_RESULTS, diversified.length);
    if (compactLimit < effectiveLimit) {
      effectiveLimit = compactLimit;
      reduced = true;
    }
  }

  const paginated = diversified.slice(offset, offset + effectiveLimit);
  const instantAnswer = generateInstantAnswer(query, paginated);

  return {
    query,
    words,
    total: diversified.length,
    region,
    results: paginated,
    instantAnswer: instantAnswer || aiAnswer,
    aiAnswer,
    reduced,
    spellCheck,
    freshnessScores: diversified.map(r => ({ url: r.url, freshness: r.freshness })),
    searchTimeMs: Date.now() - t0,
    safe,
    filters,
    internetFallback: internetResults.length > 0,
  };
}

function generateInstantAnswer(query, results) {
  if (!results || results.length === 0) return null;
  const top = results.slice(0, 3);
  const answers = top.map((r) => r.description).filter((d) => d && d.length > 10);
  if (answers.length === 0) return null;
  return {
    text: answers[0].substring(0, 300),
    source: top[0].url,
    type: 'extractive',
  };
}

function updateRank(url, scoreDelta) {
  const page = getPage(url);
  if (page) {
    page.rank_score = (page.rank_score || 0) + scoreDelta;
    upsertPage(page);
  }
}

function getStats() {
  const pages = getAllPages();
  const termIndex = getTermIndex();
  return {
    pages: pages.length,
    terms: Object.keys(termIndex).length,
  };
}

// Knowledge Graph + Privacy (integrated)
const { kg } = require('./knowledge-graph');
const { LocalAnalytics, IPAnonymizer } = require('./privacy');

const analytics = new LocalAnalytics();
const ipAnonymizer = new IPAnonymizer();

module.exports = {
  indexPage, search, updateRank, getStats, tokenize, rankResults, applySafeSearch, bm25Score,
  kg,
  analytics,
  ipAnonymizer,
};
