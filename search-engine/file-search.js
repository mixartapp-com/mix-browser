const { getAllPages } = require('./database');
const pdf = require('pdf-parse');
const docx = require('docx-pdf');
const fs = require('node:fs');
const path = require('node:path');
const stopwords = require('stopword');

const FILE_EXTENSIONS = ['.pdf', '.doc', '.docx', '.txt', '.rtf'];

function extractTextFromPDF(filePath) {
  return new Promise((resolve, reject) => {
    fs.readFile(filePath, (err, data) => {
      if (err) return reject(err);
      pdf(data).then((result) => {
        resolve(result.text);
      }).catch(reject);
    });
  });
}

function extractTextFromDOCX(filePath) {
  return new Promise((resolve, reject) => {
    docx(filePath).then((text) => {
      resolve(text);
    }).catch(reject);
  });
}

function extractTextFromTXT(filePath) {
  return new Promise((resolve, reject) => {
    fs.readFile(filePath, 'utf-8', (err, data) => {
      if (err) return reject(err);
      resolve(data);
    });
  });
}

/**
 * Извлечение текста из файла любого поддерживаемого типа
 * @param {string} filePath - Путь к файлу
 * @returns {Promise<string>} Текст файла
 */
async function extractText(filePath) {
  const ext = path.extname(filePath).toLowerCase();

  try {
    if (FILE_EXTENSIONS.includes(ext)) {
      switch (ext) {
        case '.pdf':
          return await extractTextFromPDF(filePath);
        case '.docx':
        case '.doc':
          return await extractTextFromDOCX(filePath);
        case '.txt':
          return await extractTextFromTXT(filePath);
        default:
          return 'Формат не поддерживается';
      }
    } else {
      return 'Неподдерживаемый формат файла';
    }
  } catch (error) {
    console.error(`[FILE SEARCH] Ошибка извлечения текста из ${filePath}:`, error.message);
    return '';
  }
}

/**
 * Токенизация и очистка текста
 * @param {string} text - Исходный текст
 * @returns {Array<string>} Массив очищенных слов
 */
function tokenizeText(text) {
  if (!text) return [];
  const lower = text.toLowerCase();
  const words = lower.match(/[а-яёa-z0-9]+/g) || [];
  // Удаляем стоп-слова для русского и английского языков
  return stopwords.enRU(words).filter(w => w.length >= 2);
}

/**
 * Поиск по содержимому загруженных файлов
 * @param {string} query - Поисковый запрос
 * @param {object} options - Опции поиска
 * @returns {object} Результат поиска
 */
async function searchFiles(query, options = {}) {
  const t0 = Date.now();
  const { region = config.DEFAULT_REGION, limit = 20, offset = 0, safe = config.SAFE_SEARCH_DEFAULT || 'moderate' } = options;

  if (!query || query.trim().length < 2) {
    return { query, results: [], total: 0, region, external: false };
  }

  const pages = getAllPages();
  const queryLower = query.toLowerCase();
  const queryTokens = tokenizeText(query);
  const results = [];

  for (const page of pages) {
    // Фильтр по региону
    if (region !== 'world' && page.region && page.region !== region) continue;

    // Безопасный поиск
    if (safe === 'strict') {
      const text = `${page.title || ''} ${page.description || ''}`.toLowerCase();
      const adultSignals = ['porno', 'porn', 'xxx', 'sex', 'эротик'];
      if (adultSignals.some(s => text.includes(s))) continue;
    }

    // Если в странице есть ссылка на файл, проверяем его
    if (page.content && page.content.includes('.pdf') || page.content.includes('.doc') || page.content.includes('.docx')) {
      // Для простоты предполагаем, что файлы проиндексированы в content
      // В реальной системе файлы сохранялись бы на диск и парсились
      const pageScore = (page.tfScore || 0) * 0.5;

      results.push({
        url: page.url,
        title: page.title || 'Файл',
        description: page.description || '',
        domain: page.domain || '',
        score: pageScore,
        regionMatch: page.region === region || region === 'world',
        allTermsFound: queryTokens.every(t => (page.title + ' ' + page.description).toLowerCase().includes(t)),
        fileType: 'document',
      });
    }
  }

  // Сортировка по relevance
  results.sort((a, b) => b.score - a.score);

  const total = results.length;
  const paginated = results.slice(offset, offset + limit);

  return {
    query,
    region,
    total,
    results: paginated,
    offset,
    limit,
    safe,
    external: false,
    searchTimeMs: Date.now() - t0,
  };
}

module.exports = { extractText, tokenizeText, searchFiles, FILE_EXTENSIONS };