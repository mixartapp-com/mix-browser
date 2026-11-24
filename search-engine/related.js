/**
 * MIX Search — Related Questions Module (v2)
 * Генерация связанных вопросов:
 * - Из локального индекса (Wikipedia подобные)
 * - Из интернет-поиска (DuckDuckGo Related)
 * - Паттерни вопросов (Google-style)
 */

const { getAllPages } = require('./database');
const { tokenize } = require('./tokenizer');

// --- Генерация вопросов из локального индекса ---
function generateQuestionsFromLocal(query, maxResults = 5) {
  const queryWords = tokenize(query);
  const pages = getAllPages();
  const related = new Set();

  for (const page of pages) {
    if (!page.title || page.title.length < 3) continue;
    const titleWords = tokenize(page.title);
    const commonWords = queryWords.filter(w => titleWords.includes(w));
    if (commonWords.length > 0) {
      const question = generateQuestionFromTitle(page.title, queryWords);
      if (question) related.add(question);
    }
  }

  return Array.from(related).slice(0, maxResults);
}

// --- Паттерны вопросов ---
const QUESTION_PATTERNS = [
  {
    question: 'Как использовать',
    pattern: /^([A-ЯA-Z][a-яa-z]+)/,
    match: 1,
    template: 'Как использовать ${word}?',
  },
  {
    question: 'Что такое',
    pattern: /^(\w{3,})$/,
    match: 1,
    template: 'Что такое ${word}?',
  },
  {
    question: 'Как работает',
    pattern: /(процесс|механизм|алгоритм)$/i,
    match: 0,
    template: 'Как работает ${word}?',
  },
  {
    question: 'Когда',
    pattern: /(дата|время|создание|разработка)$/i,
    match: 0,
    template: 'Когда ${word}?',
  },
  {
    question: 'Почему',
    pattern: /(причина|победитель|признание)$/i,
    match: 0,
    template: 'Почему ${word}?',
  },
  {
    question: 'Где',
    pattern: /(место|локация|офис|центр)$/i,
    match: 0,
    template: 'Где ${word}?',
  },
  {
    question: 'Сколько',
    pattern: /(количество|стоимость|цена)$/i,
    match: 0,
    template: 'Сколько стоит ${word}?',
  },
];

function generateQuestionFromTitle(title, queryWords) {
  // Извлекаем основное слово из заголовка
  const words = tokenize(title);
  if (words.length === 0) return null;

  // Находим слово, совпадающее с запросом
  let keyWord = null;
  for (const qw of queryWords) {
    if (words.includes(qw)) {
      keyWord = qw;
      break;
    }
  }

  if (!keyWord) {
    keyWord = words[0]; // первое слово
  }

  // Генерируем вопрос по паттерну
  for (const p of QUESTION_PATTERNS) {
    const match = title.match(p.pattern);
    if (match) {
      const word = p.match === 1 ? (match[1] || keyWord) : keyWord;
      if (word && word.length >= 3) {
        return p.template.replace('${word}', capitalize(word));
      }
    }
  }

  // Генерируем базовый вопрос
  return `Как работает ${keyWord}?`;
}

function capitalize(word) {
  return word[0].toUpperCase() + word.slice(1);
}

// --- Генерация из DuckDuckGo Related ---
function generateQuestionsFromDdg(ddgResults, maxResults = 5) {
  // DDG Related topics содержат ссылки - извлекаем заголовки
  const questions = [];
  for (const r of ddgResults) {
    if (r.source === 'duckduckgo-related' && r.title && r.title.length >= 3) {
      const question = `${r.title}?`;
      if (!questions.includes(question)) {
        questions.push(question);
      }
    }
  }
  return questions.slice(0, maxResults);
}

// --- Полный список связанных вопросов ---
function getRelatedQuestions(query, maxResults = 8) {
  const questions = new Set();

  // 1. Из локального индекса
  const localQuestions = generateQuestionsFromLocal(query, maxResults);
  localQuestions.forEach(q => questions.add(q));

  // 2. Из библиотеки quality.js (если доступна)
  try {
    const { SpellChecker } = require('./quality');
    const spellChecker = new SpellChecker();
    const relatedWords = spellChecker.getRelatedQuestions(query, 4);
    relatedWords.forEach(q => questions.add(q));
  } catch {}

  // 3. Добавляем "What if" стиль вопросов
  const queryWords = tokenize(query);
  if (queryWords.length > 0) {
    const firstWord = queryWords[0];
    const capitalized = firstWord[0].toUpperCase() + firstWord.slice(1);
    questions.add(`${capitalized}`);

    const relatedTo = queryWords.find(w => ['как', 'что', 'кто', 'где', 'когда'].includes(w));
    if (relatedTo) {
      const subject = queryWords.find(w => w !== relatedTo && w.length > 3);
      if (subject) {
        questions.add(`${relatedTo[0].toUpperCase() + relatedTo.slice(1)} ${subject}`);
      }
    }
  }

  return Array.from(questions).slice(0, maxResults);
}

module.exports = {
  getRelatedQuestions,
  generateQuestionsFromLocal,
  generateQuestionsFromDdg,
};
