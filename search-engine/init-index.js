const { load, save, upsertPage } = require('./database');
const { indexPage } = require('./indexer');
const config = require('./config');

const samplePages = [
  {
    url: 'http://127.0.0.1:3456/about',
    title: 'О MIX Browser — приватный браузер с Tor',
    description: 'MIX Browser — кроссплатформенный браузер с собственным поиском, блокировкой рекламы и Tor-шифрованием.',
    content: 'MIX Browser — это приватный браузер для Windows, Linux, Android и iOS. Он сочетает возможности Brave Search, DuckDuckGo и Яндекс Поиска. Встроен Tor-шифрование, блокировка рекламы и трекеров, собственный поисковый индекс.',
    domain: '127.0.0.1',
    language: 'ru',
    region: 'ru',
    word_count: 40,
  },
  {
    url: 'http://127.0.0.1:3456/search',
    title: 'MIX Search — приватный поисковик',
    description: 'Независимый поисковый индекс без отслеживания. Поиск в стиле Brave, DuckDuckGo и Яндекс.',
    content: 'MIX Search предоставляет анонимный поиск в интернете. Мы не собираем персональные данные, не используем файлы cookie для отслеживания и не создаём профили пользователей. Поддерживаются !bang команды для быстрого перехода на другие поисковые системы.',
    domain: '127.0.0.1',
    language: 'ru',
    region: 'ru',
    word_count: 45,
  },
  {
    url: 'http://127.0.0.1:3456/tor',
    title: 'Tor-шифрование в MIX Browser',
    description: 'Как настроить и использовать Tor-шифрование в браузере MIX на всех платформах.',
    content: 'Tor-шифрование направляет ваш трафик через сеть Tor, скрывая IP-адрес и обеспечивая анонимность. Поддерживается на Windows, Linux, Android (через Orbot) и iOS (через Onion Browser).',
    domain: '127.0.0.1',
    language: 'ru',
    region: 'ru',
    word_count: 35,
  },
  {
    url: 'https://example.com',
    title: 'Example Domain',
    description: 'This domain is for use in illustrative examples in documents.',
    content: 'Example Domain. This domain is for use in illustrative examples in documents. You may use this domain in literature without prior coordination or asking for permission.',
    domain: 'example.com',
    language: 'en',
    region: 'world',
    word_count: 30,
  },
];

function init() {
  load();
  // Не пересеиваем индекс при каждом старте (Docker CMD вызывает этот скрипт):
  // если страницы уже есть, оставляем данные пользователя нетронутыми.
  const existing = require('./database').getAllPages();
  if (existing.length > 0 && process.env.MIX_FORCE_SEED !== '1') {
    console.log(`[INIT] Индекс уже содержит ${existing.length} страниц(ы) — сидирование пропущено`);
    return;
  }
  const now = Date.now();
  for (const p of samplePages) {
    upsertPage({
      ...p,
      status_code: 200,
      content_type: 'text/html',
      crawled_at: now,
      rank_score: 0,
      outbound_links: '[]',
    });
    indexPage(p);
  }
  save();

  const pages = require('./database').getAllPages();
  console.log(`[INIT] Проиндексировано образцов: ${samplePages.length}`);
  console.log(`[INIT] Всего страниц в индексе: ${pages.length}`);
  console.log('[INIT] База готова. Запустите: node search-engine/server.js');
}

init();
