/**
 * MIX Search — Проверка орфографии и автокоррекция
 * На основе расстояния Левенштейна и частоты термов в индексе
 */

const { getTermIndex } = require('./database');
const config = require('./config');

/**
 * Расстояние Левенштейна между двумя строками.
 */
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = [];
  for (let i = 0; i <= m; i++) dp[i] = [i];
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,      // удаление
        dp[i][j - 1] + 1,      // вставка
        dp[i - 1][j - 1] + cost // замена
      );
    }
  }
  return dp[m][n];
}

/**
 * Находит ближайшие корректные термы из индекса для ошибочного слова.
 * @param {string} word - слово с возможной ошибкой
 * @param {number} maxDistance - максимальное расстояние Левенштейна
 * @returns {Array<{term: string, distance: number}>}
 */
function suggestCorrections(word, maxDistance = 2) {
  const termIndex = getTermIndex();
  const terms = Object.keys(termIndex);
  const suggestions = [];

  for (const term of terms) {
    if (Math.abs(term.length - word.length) > maxDistance) continue;
    const dist = levenshtein(word, term);
    if (dist > 0 && dist <= maxDistance) {
      suggestions.push({ term, distance: dist, freq: termIndex[term].length });
    }
  }

  // Сортируем по расстоянию, затем по частоте (чем чаще терм, тем выше)
  suggestions.sort((a, b) => a.distance - b.distance || b.freq - a.freq);
  return suggestions.slice(0, 5);
}

/**
 * Проверяет запрос и возвращает возможные исправления.
 * @param {string} query - пользовательский запрос
 * @returns {Object} { corrected: string|null, suggestions: Array<string> }
 */
function checkQuery(query) {
  const words = query.toLowerCase().match(/[а-яёa-z0-9]+/g) || [];
  if (words.length === 0) return { corrected: null, suggestions: [] };

  let needsCorrection = false;
  const correctedWords = [];
  const allSuggestions = [];

  for (const w of words) {
    if (w.length < 4) {
      correctedWords.push(w);
      continue;
    }
    const suggestions = suggestCorrections(w, 2);
    if (suggestions.length > 0) {
      // Если есть очень близкое совпадение (distance=1) и слово редкое/отсутствует в индексе
      const termIndex = getTermIndex();
      const isKnown = termIndex[w] && termIndex[w].length > 0;
      const best = suggestions[0];
      if (!isKnown && best.distance === 1) {
        correctedWords.push(best.term);
        needsCorrection = true;
        allSuggestions.push({ original: w, suggestion: best.term });
      } else {
        correctedWords.push(w);
      }
    } else {
      correctedWords.push(w);
    }
  }

  return {
    corrected: needsCorrection ? correctedWords.join(' ') : null,
    suggestions: allSuggestions,
  };
}

module.exports = { levenshtein, suggestCorrections, checkQuery };