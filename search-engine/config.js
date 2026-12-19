const path = require('node:path');
const fs = require('node:fs');

const DATA_DIR = process.env.MIX_DATA_DIR || path.join(__dirname, 'data');

// Убедимся, что папка данных существует
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

module.exports = {
  // --- Сетевые настройки ---
  PORT: parseInt(process.env.MIX_SEARCH_PORT) || 3456,
  HOST: process.env.MIX_SEARCH_HOST || '0.0.0.0', // по умолчанию доступно в сети
  PUBLIC_HOST: process.env.MIX_PUBLIC_HOST || 'http://localhost:3456',
  ENABLE_HTTPS: process.env.MIX_ENABLE_HTTPS === 'true',
  HTTPS_PORT: parseInt(process.env.MIX_HTTPS_PORT) || 3457,
  CERT_DIR: path.join(__dirname, 'certs'),
  CERT_PATH: path.join(__dirname, 'certs', 'cert.pem'),
  KEY_PATH: path.join(__dirname, 'certs', 'key.pem'),

  // --- Данные ---
  DATA_DIR,
  DB_PATH: path.join(DATA_DIR, 'mix-search.db'),
  SEEDS_PATH: path.join(__dirname, 'seeds.txt'),
  CACHE_DIR: path.join(DATA_DIR, 'cache'),

  // --- Лимиты поиска ---
  MAX_RESULTS: 20,
  DEFAULT_LIMIT: 10,
  MAX_SNIPPET_LENGTH: 220,
  MAX_QUERY_LENGTH: 500,

  // --- Краулер ---
  CRAWL_DELAY_MS: 800,
  MAX_PAGES_PER_DOMAIN: 50,
  MAX_CRAWL_DEPTH: 3,
  MAX_CRAWL_PAGES: 500, // лимит на ОДИН запуск краулера (не накопительно)
  MAX_CONCURRENT_CRAWL: 3,
  USER_AGENT: 'MIXBot/1.2 (+https://mix-browser.local/bot)',
  RESPECT_ROBOTS: true,
  FOLLOW_SITEMAP: true,

  // --- Кэш ---
  CACHE_ENABLED: true,
  CACHE_TTL_MS: 5 * 60 * 1000, // 5 минут
  CACHE_MAX_ENTRIES: 1000,

  // --- Rate limiting (DDoS-защита) ---
  RATE_LIMIT_ENABLED: true,
  RATE_LIMIT_WINDOW_MS: 60 * 1000, // 1 минута
  RATE_LIMIT_MAX_REQUESTS: 60, // запросов в минуту на IP

  // --- Безопасный поиск ---
  SAFE_SEARCH_DEFAULT: 'moderate', // strict | moderate | off
  SAFE_SEARCH_BLOCKED_TERMS: [
    // базовый список для фильтрации (расширяется администратором)
  ],

  // --- Региональность ---
  DEFAULT_REGION: 'ru',
  REGIONS: {
    'ru': { name: 'Россия', tld: 'ru', lang: 'ru-RU' },
    'ua': { name: 'Украина', tld: 'ua', lang: 'uk-UA' },
    'kz': { name: 'Казахстан', tld: 'kz', lang: 'kk-KZ' },
    'by': { name: 'Беларусь', tld: 'by', lang: 'be-BY' },
    'world': { name: 'Мир', tld: 'com', lang: 'en-US' },
  },

  // --- !bang команды ---
  BANG_COMMANDS: {
    '!g': 'https://www.google.com/search?q=__QUERY__',
    '!y': 'https://yandex.ru/search/?text=__QUERY__',
    '!b': 'https://www.bing.com/search?q=__QUERY__',
    '!ddg': 'https://duckduckgo.com/?q=__QUERY__',
    '!w': 'https://ru.wikipedia.org/w/index.php?search=__QUERY__',
    '!git': 'https://github.com/search?q=__QUERY__&type=repositories',
    '!yt': 'https://www.youtube.com/results?search_query=__QUERY__',
    '!tor': 'https://duckduckgo.com/?q=__QUERY__',
  },

  // --- Настройки поискового ранжирования ---
  RANKING: {
    PAGE_RANK_ITERATIONS: 20,
    PAGE_RANK_DAMPING: 0.85,
    DOMAIN_AUTHORITY_WEIGHT: 0.15,
    FRESHNESS_WEIGHT: 0.1,
    CTR_WEIGHT: 0.05,
    ALL_TERMS_BONUS: 1.5,
    REGION_MATCH_BONUS: 1.4,
    REGION_MISMATCH_PENALTY: 0.6,
    // Обученная модель ранжирования (появляется после `npm run search:train`).
    MODEL_PATH: path.join(DATA_DIR, 'ranking-model.json'),
    CLICKS_PATH: path.join(DATA_DIR, 'search-clicks.json'),
  },

  // --- Шифрование и приватность ---
  PRIVACY: {
    NO_LOG_IP: true,
    NO_LOG_QUERY: true,
    NO_COOKIE_TRACKING: true,
    ENCRYPT_QUERY_PARAMS: false,
    ANONYMIZE_IP: true, // Remove last octet of IP address in logs
    BLOCK_TRACKING_DOMAINS: true, // Block known tracking domains (google.com, doubleclick.net, etc.)
    ENABLE_DNS_OVER_HTTPS: false, // Use DNS-over-HTTPS resolver
    STRICT_TOR: false, // Force all searches through Tor network
    DISABLE_JAVASCRIPT: false, // Disable JavaScript to reduce fingerprinting
    DO_NOT_TRACK: true, // Send Do Not Track header
    BLOCK_FINGERPRINTING: true, // Disable canvas/window fingerprinting APIs
    MINIMIZE_DATA_COLLECTION: true, // Collect only essential data for search functionality
  },

  // --- Сокращение вывода результатов поиска ---
  // Когда есть ответ (AI/Zero-Click/Instant), показываем ответ + топ-N карточек
  // вместо длинного списка — "технология для сокращения вывода результатов".
  SEARCH_OUTPUT_REDUCTION: {
    ENABLED: true,            // включена ли технология сокращения вывода
    COMPACT_RESULTS: 6,       // сколько карточек показываем с ответом
    MIN_RESULTS_TO_REDUCE: 8, // сокращаем только если результатов >= этого значения
  },
};
