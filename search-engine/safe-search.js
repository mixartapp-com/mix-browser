/**
 * MIX Search — Безопасный поиск (Safe Search)
 * Фильтрация взрослого/запрещённого контента: strict | moderate | off
 */

const config = require('./config');

// Расширяемый список сигналов для фильтрации.
// В producción этот список загружается из отдельного файла/базы и регулярно обновляется.
const ADULT_SIGNALS_STRICT = [
  'porno', 'porn', 'xxx', 'sex', 'seks', 'эротик', 'взросл', '18+',
  'nude', 'naked', 'strip', 'prostitut', 'bordel', 'bordelel',
];

const ADULT_SIGNALS_MODERATE = [
  'porno', 'porn', 'xxx', 'エロ', '섹스', 'секс-сайт', 'xxx-video',
];

/**
 * Проверяет, должен ли результат быть заблокирован на уровне safe search.
 * @param {Object} result - результат поиска {title, description, url}
 * @param {string} level - 'strict' | 'moderate' | 'off'
 * @returns {boolean} true — результат безопасен (показывать), false — заблокирован
 */
function isSafe(result, level = config.SAFE_SEARCH_DEFAULT || 'moderate') {
  if (level === 'off') return true;

  const text = `${result.title || ''} ${result.description || ''} ${result.url || ''}`.toLowerCase();

  if (level === 'strict') {
    return !ADULT_SIGNALS_STRICT.some((s) => text.includes(s));
  }

  // moderate
  return !ADULT_SIGNALS_MODERATE.some((s) => text.includes(s));
}

/**
 * Фильтрует массив результатов по safe search.
 */
function filterResults(results, level = config.SAFE_SEARCH_DEFAULT || 'moderate') {
  return results.filter((r) => isSafe(r, level));
}

module.exports = { isSafe, filterResults, ADULT_SIGNALS_STRICT, ADULT_SIGNALS_MODERATE };