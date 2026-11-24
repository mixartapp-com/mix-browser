/**
 * MIX Search — Tokenizer v2
 * Изолированный модуль для токенизации (устраняет circular dependency)
 *
 * Features:
 * - Русская стеммана (PorterStemmerRu)
 * - Английская стеммана (PorterStemmer)
 * - Stopwords (EN + RU)
 * - Regex-based извлечение слов
 */

const { PorterStemmerRu, PorterStemmer } = require('natural');

// --- Stopwords ---

const STOP_WORDS_RU = new Set([
  'и','в','во','не','что','он','на','я','с','со','как','а','то','все','она','но','её','это',
  'они','к','у','за','от','из','по','для','под','над','при','без','между','через','о','об',
  'перед','после','до','про','нас','вас','тебя','мне','тебе','нему','ей','ним','них','их',
  'мои','твои','свои','наши','ваши','их','из-под','из-за','изо','ото',
  'мой','твой','его','её','их','свой','этот','эта','это','тот','та','то','те',
]);
const STOP_WORDS_EN = new Set([
  'the','and','or','but','in','on','at','to','for','of','with','a','an','is','are','was',
  'were','be','been','being','have','has','had','do','does','did','will','would','could',
  'should','may','might','must','shall','can','this','that','these','those','i','you','he',
  'she','it','we','they','me','him','her','us','them','my','your','his','its','our','their',
]);

// --- Токенизация ---

function tokenize(text) {
  if (!text) return [];
  const lower = text.toLowerCase();
  const words = lower.match(/[а-яёa-z0-9]+/g) || [];
  const stemmed = [];
  for (const w of words) {
    if (w.length < 2) continue;
    if (STOP_WORDS_RU.has(w) || STOP_WORDS_EN.has(w)) continue;
    if (/[а-яё]/.test(w)) {
      stemmed.push(PorterStemmerRu.stem(w));
    } else {
      stemmed.push(PorterStemmer.stem(w));
    }
  }
  return stemmed;
}

// --- Вспомогательные функции ---

function tokenizeNoStopWords(text) {
  if (!text) return [];
  const lower = text.toLowerCase();
  return lower.match(/[а-яёa-z0-9]+/g) || [];
}

function tokenizeAll(text) {
  if (!text) return [];
  const lower = text.toLowerCase();
  return lower.match(/[а-яёa-z0-9]+/g) || [];
}

module.exports = {
  tokenize,
  tokenizeNoStopWords,
  tokenizeAll,
  STOP_WORDS_RU,
  STOP_WORDS_EN,
  PorterStemmerRu,
  PorterStemmer,
};
