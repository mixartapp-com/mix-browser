/**
 * MIX Search — Quality Module
 * Улучшенные алгоритмы качества:
 * - BM25 вместо TF-IDF (более точное ранжирование)
 * - Result Diversity (максимум 3 результата от одного домена)
 * - Autocorrect (исправление опечаток)
 * - Relevance Scoring (позиция + точное совпадение + свежесть)
 * - Snippet Extraction v2 (позиционное извлечение)
 * - Multi-query Generation (расширение запросов)
 */

const config = require('./config');
const { getTermIndex, getAllPages, getPage } = require('./database');
const { tokenize } = require('./tokenizer');

// --- BM25 Ранжирование ---
class BM25 {
  constructor(params = {}) {
    this.k1 = params.k1 || 1.2;
    this.b = params.b || 0.75;
    this.epsilon = params.epsilon || 0.5;
  }

  /**
   * Расчёт BM25 score для одного документа
   * @param {number[]} termFrequencies - TF для запросных термов в документе
   * @param {number} avgDocLength - средняя длина документа
   * @param {number} docLength - длина текущего документа
   * @param {number} dfArray - количество документов, содержащих каждый терм (из ITF)
   * @param {number} totalDocs - общее количество документов
   */
  score(termFrequencies, avgDocLength, docLength, dfArray, totalDocs) {
    let score = 0;
    const N = totalDocs;

    for (let i = 0; i < termFrequencies.length; i++) {
      const tf = termFrequencies[i];
      const df = dfArray[i];
      if (tf <= 0) continue;

      // IDF: log((N - df + 0.5) / (df + 0.5)) + 1 (вариант Lucene)
      const idf = Math.log((N - df + 0.5) / (df + 0.5) + 1);

      // TF: (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * docLength / avgDocLength))
      const tfComponent = (tf * (this.k1 + 1)) / (tf + this.k1 * (1 - this.b + this.b * (docLength / (avgDocLength || 1))));

      score += idf * tfComponent;
    }

    return score;
  }

  // Вспомогательный: расчёт IDF
  idf(df, totalDocs) {
    return Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
  }

  // Вспомогательный: TF с нормализацией
  tf(termFreq, docLength, avgDocLength, k1, b) {
    if (docLength <= 0) return 0;
    return (termFreq * (k1 + 1)) / (termFreq + k1 * (1 - b + b * (docLength / (avgDocLength || 1))));
  }
}

// --- Diversity Filter ---
function applyDiversityFilter(results, maxPerDomain = 3) {
  const counts = {};
  const filtered = [];

  for (const r of results) {
    const domain = r.domain || r.url.split('/')[2] || '';
    counts[domain] = (counts[domain] || 0) + 1;
    if (counts[domain] <= maxPerDomain) {
      filtered.push(r);
    }
  }
  return filtered;
}

// --- Autocorrect (Исправление опечаток) ---
class SpellChecker {
  constructor() {
    this.dictionary = new Map();
    this._dictionaryBuilt = false;
  }

  _ensureBuilt() {
    if (!this._dictionaryBuilt) {
      this._dictionaryBuilt = true;
      this._buildDictionary();
    }
  }

  _tokenize(text) {
    return tokenize(text);
  }

  _buildDictionary() {
    const pages = getAllPages();
    for (const page of pages) {
      const words = this._tokenize(`${page.title || ''} ${page.description || ''} ${page.content || ''}`);
      for (const word of words) {
        if (word.length >= 3) {
          this.dictionary.set(word, (this.dictionary.get(word) || 0) + 1);
        }
      }
    }
  }

  // Levenshtein distance
  _levenshtein(s1, s2) {
    if (s1.length === 0) return s2.length;
    if (s2.length === 0) return s1.length;

    const prevRow = Array(s2.length + 1).fill(0);
    for (let j = 0; j <= s2.length; j++) prevRow[j] = j;

    for (let i = 1; i <= s1.length; i++) {
      const currRow = Array(s2.length + 1);
      currRow[0] = i;
      for (let j = 1; j <= s2.length; j++) {
        const cost = s1[i-1] === s2[j-1] ? 0 : 1;
        currRow[j] = Math.min(currRow[j-1] + 1, prevRow[j] + 1, prevRow[j-1] + cost);
      }
      prevRow.splice(0, prevRow.length, ...currRow);
    }
    return prevRow[s2.length];
  }

  // Предлагаем исправления
  suggest(word, maxSuggestions = 3) {
    this._ensureBuilt();
    if (word.length < 3) return [];
    const distanceThreshold = Math.ceil(word.length / 3);
    const suggestions = [];

    for (const [dictWord, freq] of this.dictionary.entries()) {
      if (Math.abs(dictWord.length - word.length) > distanceThreshold) continue;
      const dist = this._levenshtein(word, dictWord);
      if (dist <= distanceThreshold && dist > 0) {
        suggestions.push({ word: dictWord, distance: dist, frequency: freq });
      }
    }

    suggestions.sort((a, b) => a.distance - b.distance || b.frequency - a.frequency);
    return suggestions.slice(0, maxSuggestions);
  }

  // Проверка на ошибку
  isCorrect(word) {
    this._ensureBuilt();
    return this.dictionary.has(word.toLowerCase());
  }

  // Автокоррекция
  autoCorrect(query) {
    this._ensureBuilt();
    const words = this._tokenize(query);
    const corrected = [];

    for (const word of words) {
      if (this.isCorrect(word)) {
        corrected.push(word);
      } else {
        const suggestions = this.suggest(word);
        if (suggestions.length > 0 && suggestions[0].distance === 1) {
          corrected.push(suggestions[0].word);
        } else {
          corrected.push(word); // оставляем как есть
        }
      }
    }

    return corrected.join(' ');
  }

  // Получить связанные вопросы (Related Questions)
  getRelatedQuestions(query, maxResults = 8) {
    const queryWords = this._tokenize(query).filter(w => w.length >= 3);
    const pages = getAllPages();
    const related = new Set();

    for (const page of pages) {
      const words = this._tokenize(`${page.title || ''} ${page.description || ''}`);
      const commonWords = queryWords.filter(w => words.includes(w));
      if (commonWords.length > 0 && page.title) {
        // Генерируем вопрос из заголовка страницы
        const question = this._generateQuestion(page);
        if (question) related.add(question);
      }
    }

    return Array.from(related).slice(0, maxResults);
  }

  _generateQuestion(page) {
    const title = page.title || '';
    // Простое генерирование вопроса
    const patterns = [
      /^(\d+)/, /^([A-ЯA-Z][a-яa-z]+)/, /([A-ЯA-Z][a-яa-z]+)$/
    ];
    for (const p of patterns) {
      const match = title.match(p);
      if (match) {
        return `Что такое ${match[1]}?`;
      }
    }
    return null;
  }
}

// --- Multi-Query Generation (расширение запросов) ---
function expandQuery(query, maxExpanded = 3) {
  // Добавляем синонимы и расширения
  const synonyms = {
    'да': ['верно', 'точно', 'правда'],
    'нет': ['возможно', 'не уверен', 'может быть'],
    'браузер': ['browser', 'веб-навигатор', 'интернет-браузер'],
    'поиск': ['поисковый', 'найти', 'гугл'],
    'сервер': ['сервера', 'сервис', 'сервисы'],
    'база данных': ['БД', 'система управления базами данных'],
    'искусственный интеллект': ['ИИ', 'AI', 'машинное обучение'],
  };

  const queries = [query];
  const words = query.toLowerCase().split(/\s+/);
  for (let i = 0; i < words.length && queries.length < maxExpanded; i++) {
    const word = words[i];
    if (synonyms[word]) {
      const newQuery = words.slice(0, i).join(' ') + ' ' + synonyms[word].join(' ') + ' ' + words.slice(i+1).join(' ');
      const trimmed = newQuery.trim().replace(/\s+/g, ' ');
      if (trimmed && trimmed !== query && !queries.includes(trimmed)) {
        queries.push(trimmed);
      }
    }
  }
  return queries;
}

// --- Snippet Extraction v2 (позиционное извлечение) ---
function extractSnippetV2(text, queryTerms, maxLength = 200) {
  if (!text) return '';

  // Разбиваем на предложения
  const sentences = text.split(/(?<=[.!?])\s+/).filter(s => s.length > 3);
  if (sentences.length === 0) {
    return text.substring(0, maxLength);
  }

  // Находим предложение с максимальным score
  let bestSentence = '';
  let bestScore = 0;

  for (const sentence of sentences) {
    const sentenceLower = sentence.toLowerCase();
    let score = 0;
    for (const term of queryTerms) {
      // Позиционный вес: чем ближе к началу, тем выше
      const positions = sentenceLower.split(term.toLowerCase()).length - 1;
      if (positions > 0) {
        score += (1 / (1 + sentenceLower.indexOf(term.toLowerCase()))) * positions * 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestSentence = sentence;
    }
  }

  if (bestSentence) {
    // Если есть точное совпадение всех термов — добавляем связанное предложение
    const allTermsFound = queryTerms.every(t => bestSentence.toLowerCase().includes(t.toLowerCase()));
    if (allTermsFound && bestSentence.length > 100) {
      // Пытаемся добавить следующее предложение
      const idx = sentences.indexOf(bestSentence);
      if (idx >= 0 && idx + 1 < sentences.length && bestSentence.length + sentences[idx+1].length <= maxLength) {
        return (bestSentence + ' ' + sentences[idx+1]).substring(0, maxLength);
      }
    }
    return bestSentence.substring(0, maxLength);
  }

  return text.substring(0, maxLength);
}

// --- Freshness Filter (фильтр свежести) ---
function computeFreshness(page, maxAgeDays = 365) {
  const now = Date.now();
  const crawledAt = page.crawled_at || 0;
  const ageMs = now - crawledAt;
  const ageDays = ageMs / (1000 * 60 * 60 * 24);
  return Math.max(0, 1 - (ageDays / maxAgeDays));
}

module.exports = {
  BM25,
  SpellChecker,
  applyDiversityFilter,
  expandQuery,
  extractSnippetV2,
  computeFreshness,
};
