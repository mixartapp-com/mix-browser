/**
 * MIX Search — AI Answer Module
 * Генерация мгновенных ответов (AI Answers / Zero-Click Answers)
 *
 * Тренды 2026:
 * - AI Answers (60%+ queries without click)
 * - GEO (Generative Engine Optimization)
 * - Zero-click search
 * - Structured data for AI systems
 *
 * Источники:
 * 1. DuckDuckGo Instant Answers (уже есть)
 * 2. Wikipedia Extracts
 * 3. Local Index (все страницы в индексе)
 * 4. Internet Search (новые результаты извлечение)
 * 5. Cross-references между результатами
 */

const { getAllPages, getTermIndex } = require('./database');

// Lazy require чтобы избежать circular dependency (indexer.js → ai-answers.js → indexer.js)
let _tokenize;
function getTokenize() {
  if (!_tokenize) {
    _tokenize = require('./indexer').tokenize;
  }
  return _tokenize;
}

const STOP_WORDS = new Set([
  'и','в','во','не','что','он','на','я','с','со','как','а','то','все','она','но','это',
  'они','к','у','за','от','из','по','для','под','над','при','без','между','через','о','об',
  'перед','после','до','про','нас','вас','тебя','мне','тебе','какой','какая','какое',
  'некоторый','многий','немногий','который','которая','которое','несколько','очень',
  'самый','весь','все','никакой','никакая','ничей','коего','коей','любой','любая',
  'каждый','каждая','каждое','каждый','свой','своя','свое','свои','наш','ваш','их',
  'кто','кто-то','кто-либо','кто-нибудь','что-то','что-либо','что-нибудь',
  'где','куда','откуда','когда','как','почему','зачем','зачем','сколько','который',
]);

const AI_ANSWER_LENGTH = 400;
const MIN_ANSWER_WORDS = 10;

/**
 * Извлекает ключевые факты из текста (сущности: имена, числа, даты)
 */
function extractEntities(text) {
  const entities = {
    names: [],        // Имена людей (капитализированные слова)
    dates: [],        // Даты
    numbers: [],      // Числа
    organizations: [], // Организации
    locations: [],    // Локации (города, страны)
  };

  if (!text) return entities;

  // Имена (слова с большой буквы, длина > 3, в тексте)
  const nameRegex = /[A-ЯA-Z][a-яа-я]{3,}/g;
  let match;
  while ((match = nameRegex.exec(text)) !== null) {
    if (!STOP_WORDS.has(match[0].toLowerCase())) {
      entities.names.push(match[0]);
    }
  }

  // Даты (день.месяц.год, год, и т.д.)
  const yearRegex = /(\d{4})/g;
  while ((match = yearRegex.exec(text)) !== null) {
    entities.dates.push(match[1]);
  }
  const dateRegex = /(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})/g;
  while ((match = dateRegex.exec(text)) !== null) {
    entities.dates.push(match[0]);
  }

  // Числа
  const numRegex = /(\d+(?:\.\d+)?[KM%%]?)/g;
  while ((match = numRegex.exec(text)) !== null) {
    entities.numbers.push(match[1]);
  }

  // Локации (города, страны - распознавание по базе знаний)
  const LOCATIONS = [
    'Москва', 'Петербург', 'Киев', 'Харьков', 'Екатеринбург', 'Новосибирск',
    'Россия', 'Украина', 'Китай', 'США', 'Германия', 'Франция', 'Испания',
    'Италия', 'Бразилия', 'Япония', 'Австрия', 'Англия',
  ];
  for (const loc of LOCATIONS) {
    if (text.toLowerCase().includes(loc.toLowerCase())) {
      entities.locations.push(loc);
    }
  }

  // Организации (слова с большой буквы, которые выглядят как бренды)
  const orgRegex = /[A-ЯA-Z][a-яa-z]{4,}\s+[a-яa-z]{3,}/g;
  const seenOrgs = new Set();
  while ((match = orgRegex.exec(text)) !== null) {
    if (!seenOrgs.has(match[0]) && !STOP_WORDS.has(match[0].toLowerCase())) {
      entities.organizations.push(match[0]);
      seenOrgs.add(match[0]);
    }
  }

  return entities;
}

/**
 * Семантический сегментатор текста - выделение самой информативной части
 */
function extractBestSegment(text, maxLength = AI_ANSWER_LENGTH) {
  if (!text) return '';

  // Убираем HTML
  text = text.replace(/<[^>]*>/g, ' ');
  // Декодируем сущности
  text = text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
             .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
  // Нормализуем пробелы
  text = text.replace(/\s+/g, ' ').trim();

  if (text.length <= maxLength) return text;

  // Разбиваем на предложения
  const sentences = text.split(/(?<=[.!?])\s+/).filter(s => s.length > 3);

  // Оцениваем каждое предложение (содержит ли ключевые слова запроса)
  const queryWords = getTokenize()(text.substring(0, 50)); // берем первые 50 слов как приближение

  const scored = sentences.map((sentence) => {
    const words = getTokenize()(sentence);
    const matchCount = queryWords.filter(w => words.includes(w)).length;
    return { sentence, matchCount };
  });

  // Сортируем по релевантности (matchCount DESC, длина ASC)
  scored.sort((a, b) => b.matchCount - a.matchCount || a.sentence.length - b.sentence.length);

  // Собираем ответ
  let result = '';
  for (const { sentence } of scored) {
    if (result.length + sentence.length <= maxLength) {
      result += sentence + '. ';
    } else {
      break;
    }
  }

  if (!result) {
    // Fallback: возьмем начало текста
    result = text.substring(0, maxLength);
  }

  return result.trim() + (result.trim().endsWith('.') ? '' : '.');
}

/**
 * Структурируем ответ для AI (GEO-отмимизация)
 * Добавляет: структуру, цитаты, факты, списки, даты, источники
 */
function formatStructuredAnswer(answerText, source) {
  if (!answerText) return null;

  // Выделяем сущности
  const entities = extractEntities(answerText);

  // Выделяем списки (строки, начинающиеся с дефиса/номера)
  const listItems = answerText
    .split('\n')
    .filter(l => l.trim().startsWith('-') || l.trim().match(/^\d+[.)]\s/))
    .map(l => l.trim().replace(/^[-\d.]+\s*/, ''));

  // Выделяем предложения-факты (с числами, датами, именами)
  const facts = [];
  const sentences = answerText.replace(/<[^>]*>/g, ' ').split(/(?<=[.!?])\s+/).filter(s => s.length > 10);
  for (const sentence of sentences) {
    const numCount = (sentence.match(/\d+/g) || []).length;
    const nameCount = (sentence.match(/[A-ЯA-Z][a-яa-z]{3,}/g) || []).length;
    if (numCount > 0 || nameCount > 0) {
      facts.push(sentence.trim());
    }
  }

  return {
    type: 'ai_answer',
    text: answerText,
    entities,
    structured: {
      facts: facts.slice(0, 5),
      lists: listItems.slice(0, 10),
    },
    source,
    citation: {
      url: source?.url || null,
      domain: source?.domain || null,
      authority: source?.rank_score || 0,
    },
    timestamp: Date.now(),
  };
}

/**
 * Создаёт мгновенный ответ (Zero-Click Answer) из локальных данных и интернета
 */
function generateAIAnswer(query, options = {}) {
  const {
    localResults = [],
    internetResults = [],
    maxLength = AI_ANSWER_LENGTH,
    minWords = MIN_ANSWER_WORDS,
  } = options;

  // Собираем все описания
  const texts = [
    ...localResults.map(r => `${r.title}: ${r.description}`),
    ...internetResults.map(r => `${r.title}: ${r.description}`),
  ];

  const allText = texts.filter(t => t && t.length > 3).join(' ');

  if (allText.length < 20) {
    return null;
  }

  const words = getTokenize()(allText);
  if (words.length < minWords) {
    return null;
  }

  const segment = extractBestSegment(allText, maxLength);

  // Определяем лучший источник (топ-3 результатов)
  const sources = [...localResults, ...internetResults]
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 3);

  const answer = formatStructuredAnswer(segment, sources[0]);

  return answer;
}

/**
 * Извлекает вопрос из сложного запроса
 */
function extractQuestion(query) {
  const q = query.trim().toLowerCase();
  const patterns = [
    /как\s+\w+/, /что\s+\w+/, /кто\s+\w+/, /где\s+\w+/,
    /когда\s+\w+/, /почему\s+\w+/, /зачем\s+\w+/, /сколько\s+\w+/,
    /какой\s+\w+/, /какая\s+\w+/, /какое\s+\w+/, /какие\s+\w+/,
    /что.*/, /кто.*/, /где.*/, /когда.*/,
  ];
  for (const p of patterns) {
    if (p.test(q)) {
      const match = q.match(p);
      if (match) return match[0];
    }
  }
  return null;
}

/**
 * Генерирует связанные вопросы (Related Questions - как в Google)
 */
function generateRelatedQuestions(query) {
  const pageTexts = getAllPages()
    .map(p => `${p.title}: ${p.description}`)
    .join(' ');
  const allText = `${query} ${pageTexts}`;

  // Находим слова, близкие к запросу (косинусное сходство по словам)
  const queryWords = getTokenize()(query);
  const pageWords = getTokenize()(allText).filter(w => !STOP_WORDS.has(w));

  // Находим уникальные слова, которые присутствуют
  const related = [];
  const seen = new Set();
  for (const word of pageWords) {
    if (!seen.has(word) && queryWords.some(qw => {
      // Косинусное сходство по символам (чтобы найти схожие слова)
      return qw && word && (qw === word ||
        word.startsWith(qw.substring(0, 3)) ||
        qw.startsWith(word.substring(0, 3)));
    })) {
      seen.add(word);
      related.push(word);
      if (related.length >= 5) break;
    }
  }

  // Формируем вопросы
  const questions = [];
  for (const word of related) {
    const capitalized = word[0].toUpperCase() + word.slice(1);
    questions.push({
      question: `Что такое ${capitalized}?`,
      source: 'local',
    });
    questions.push({
      question: `Как работает ${capitalized}?`,
      source: 'local',
    });
  }
  return questions.slice(0, 8);
}

/**
 * Генерирует трендовые запросы (Trending Queries - как в Google)
 */
function generateTrendingQueries() {
  const pages = getAllPages();
  const wordCounts = {};

  for (const page of pages) {
    const words = getTokenize()(page.content || page.title || '');
    for (const word of words) {
      wordCounts[word] = (wordCounts[word] || 0) + 1;
    }
  }

  // Топ слов (максимум 10)
  return Object.entries(wordCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word]) => word[0].toUpperCase() + word.slice(1));
}

module.exports = {
  generateAIAnswer,
  extractQuestion,
  generateRelatedQuestions,
  generateTrendingQueries,
  formatStructuredAnswer,
  extractEntities,
  extractBestSegment,
};
