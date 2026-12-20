// Бенчмарк ранжирования MIX Search на фиксированном корпусе и gold-наборе.
// Запуск: npm run search:bench  (опции: --json, --fail-under=0.5)
// Работает в изолированном MIX_DATA_DIR — реальный индекс пользователя не трогает.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-bench-'));
process.env.MIX_DATA_DIR = dataDir;

// Офлайн-стенд: локальная выдача измеряется детерминированно, без сетевого fallback.
const internetPath = require.resolve('../search-engine/internet-search');
require.cache[internetPath] = {
  id: internetPath,
  filename: internetPath,
  loaded: true,
  exports: { searchInternet: async () => [] },
};

const { load, save, upsertPage, closeFtsIndex } = require('../search-engine/database');
const { indexPage, search } = require('../search-engine/indexer');
const { reciprocalRank, recallAtK, mean, latencyStats } = require('./ranking-metrics');

const docs = [
  {
    url: 'https://corpus.test/privacy-browser',
    title: 'MIX Browser — приватный браузер с блокировкой рекламы',
    description: 'Приватный браузер с Tor, антитрекингом и собственным поиском.',
    content: 'MIX Browser блокирует рекламу и трекеры, поддерживает Tor-шифрование, изолированные вкладки и защиту от отпечатка. Приватность по умолчанию: без профилирования и cookie для слежки.',
    domain: 'corpus.test', language: 'ru', region: 'ru', word_count: 38,
  },
  {
    url: 'https://corpus.test/search-engine',
    title: 'MIX Search — поисковый движок',
    description: 'Собственный поисковый индекс, BM25 и ранжирование результатов.',
    content: 'Поисковый движок MIX Search строит инвертированный индекс, ранжирует документы через BM25, учитывает авторитет домена, свежесть и переходы. Поддерживает морфологию русского языка и безопасный поиск.',
    domain: 'corpus.test', language: 'ru', region: 'ru', word_count: 33,
  },
  {
    url: 'https://corpus.test/tor-guide',
    title: 'Настройка Tor',
    description: 'Как подключить Tor-прокси и проверить анонимность.',
    content: 'Настройка Tor: запустите прокси SOCKS5 на 9050 или Tor Browser на 9150, укажите адрес в браузере и включите шифрование. Проверьте выходной узел на check.torproject.org, чтобы убедиться, что IP скрыт.',
    domain: 'corpus.test', language: 'ru', region: 'ru', word_count: 34,
  },
  {
    url: 'https://corpus.test/fingerprint',
    title: 'Защита от отпечатка браузера',
    description: 'Canvas, WebGL и audio fingerprinting и как от них защититься.',
    content: 'Отпечаток браузера собирают через canvas, WebGL, audio и свойства navigator. Защита добавляет детерминированный шум в canvas и audio, нормализует navigator и ограничивает шрифты в строгом режиме.',
    domain: 'corpus.test', language: 'ru', region: 'ru', word_count: 31,
  },
  {
    url: 'https://corpus.test/electron-dev',
    title: 'Electron: webview, preload и IPC',
    description: 'Паттерны разработки на Electron.',
    content: 'Electron приложение состоит из main-процесса и renderer. Preload через contextBridge отдаёт безопасный API, webview изолирует сторонние страницы, а IPC связывает их с main. Sandbox и contextIsolation обязательны.',
    domain: 'corpus.test', language: 'ru', region: 'ru', word_count: 30,
  },
  {
    url: 'https://corpus.test/example-domain',
    title: 'Example Domain',
    description: 'This domain is for use in illustrative examples in documents.',
    content: 'Example Domain. This domain is for use in illustrative examples in documents. You may use this domain in literature without prior coordination or asking for permission.',
    domain: 'corpus.test', language: 'en', region: 'world', word_count: 30,
  },
];

// gold: запрос → релевантные URL (ожидание из смысла документов, не из выдачи).
const gold = [
  { query: 'приватный браузер блокировка рекламы', relevant: ['https://corpus.test/privacy-browser'] },
  { query: 'поисковый движок ранжирование', relevant: ['https://corpus.test/search-engine'] },
  { query: 'поиском', relevant: ['https://corpus.test/search-engine'] },
  { query: 'настройка tor прокси', relevant: ['https://corpus.test/tor-guide'] },
  { query: 'защита отпечатка canvas', relevant: ['https://corpus.test/fingerprint'] },
  { query: 'electron preload ipc', relevant: ['https://corpus.test/electron-dev'] },
  { query: 'example domain', relevant: ['https://corpus.test/example-domain'] },
  { query: 'тор анонимность ip', relevant: ['https://corpus.test/tor-guide'] },
];

function seed() {
  load();
  const now = Date.now();
  for (const p of docs) {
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
}

function urlOf(result) {
  if (!result) return '';
  return result.url || (result.page && result.page.url) || '';
}

async function run(failUnder) {
  seed();
  const rows = [];
  const latencies = [];
  for (const item of gold) {
    const urls = [];
    let ms = 0;
    for (let i = 0; i < 10; i++) {
      const t0 = process.hrtime.bigint();
      const res = await search(item.query);
      ms = Number(process.hrtime.bigint() - t0) / 1e6;
      latencies.push(ms);
      if (i === 0) urls.push(...((res && res.results) || []).map(urlOf));
    }
    rows.push({
      query: item.query,
      rr: reciprocalRank(urls, item.relevant),
      recall: recallAtK(urls, item.relevant, 10),
      hits: urls.length,
      ms,
    });
  }
  const mrr = mean(rows.map((r) => r.rr));
  const recall = mean(rows.map((r) => r.recall));
  const empty = rows.filter((r) => r.hits === 0).length;
  const lat = latencyStats(latencies);

  return {
    queries: rows.length,
    mrr,
    recallAt10: recall,
    emptyQueries: empty,
    latencyMs: lat,
    rows,
  };
}

function print(report) {
  console.log('query'.padEnd(40), 'RR'.padStart(6), 'recall'.padStart(7), 'hits'.padStart(5), 'ms'.padStart(8));
  for (const r of report.rows) {
    console.log(r.query.padEnd(40), r.rr.toFixed(3).padStart(6), r.recall.toFixed(3).padStart(7), String(r.hits).padStart(5), r.ms.toFixed(2).padStart(8));
  }
  console.log('---');
  console.log(`MRR@10: ${report.mrr.toFixed(4)}  recall@10: ${report.recallAt10.toFixed(4)}  empty: ${report.emptyQueries}/${report.queries}`);
  console.log(`latency ms: median ${report.latencyMs.median.toFixed(2)}  p95 ${report.latencyMs.p95.toFixed(2)}  max ${report.latencyMs.max.toFixed(2)}`);
}

async function main() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const failArg = args.find((a) => a.startsWith('--fail-under='));
  const failUnder = failArg ? Number(failArg.split('=')[1]) : null;
  try {
    const report = await run(failUnder);
    if (json) console.log(JSON.stringify(report, null, 2));
    else print(report);
    if (failUnder !== null && report.mrr < failUnder) {
      console.error(`MRR ${report.mrr.toFixed(4)} ниже порога ${failUnder}`);
      process.exitCode = 1;
    }
  } finally {
    try { closeFtsIndex(); } catch { /* ignore */ }
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* temp cleanup */ }
  }
}

if (require.main === module) {
  main().catch((e) => { console.error(e); process.exitCode = 1; });
}

module.exports = { docs, gold, run };
