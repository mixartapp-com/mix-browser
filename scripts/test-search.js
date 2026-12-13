const http = require('node:http');
const { fork } = require('node:child_process');
const path = require('node:path');

const serverPath = path.join(__dirname, '..', 'search-engine', 'server.js');
const ADMIN_TOKEN = 'test-admin-token-123';
const child = fork(serverPath, [], {
  env: { ...process.env, MIX_SEARCH_HOST: '127.0.0.1', MIX_SEARCH_PORT: '3456', MIX_ADMIN_TOKEN: ADMIN_TOKEN, MIX_DISABLE_EXTERNAL_MEDIA: '1' },
  silent: true,
});

let serverReady = false;
child.stdout.on('data', (d) => {
  const s = d.toString();
  if (s.includes('HTTP сервер:')) serverReady = true;
  process.stdout.write('[SEARCH] ' + s);
});
child.stderr.on('data', (d) => process.stderr.write('[SEARCH ERR] ' + d.toString()));

function get(url, headers = {}) {
  return new Promise((resolve, reject) => {
    http.get(url, { headers }, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
    }).on('error', reject);
  });
}

function post(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body || {});
    const req = http.request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers },
    }, (res) => {
      let out = '';
      res.on('data', (c) => out += c);
      res.on('end', () => resolve({ status: res.statusCode, body: out, headers: res.headers }));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function runTests() {
  for (let i = 0; i < 20 && !serverReady; i++) {
    await new Promise(r => setTimeout(r, 500));
  }
  if (!serverReady) {
    console.error('Сервер не запустился');
    child.kill();
    process.exit(1);
  }

  let passed = 0;
  let failed = 0;

  function assert(condition, name) {
    if (condition) { passed++; console.log(`  ✅ ${name}`); }
    else { failed++; console.log(`  ❌ ${name}`); }
  }

  console.log('\n=== ТЕСТ 1: Основной поиск ===');
  const r1 = await get('http://127.0.0.1:3456/api/search?q=браузер&region=ru&limit=5');
  const d1 = JSON.parse(r1.body);
  assert(r1.status === 200, 'Статус 200');
  assert(d1.total > 0, 'Есть результаты');
  assert(d1.safe === 'moderate', 'Безопасный поиск');
  assert(Array.isArray(d1.related), 'Есть связанные запросы');
  assert(d1.results.length > 0, 'Результаты не пустые');
  console.log(`   Результатов: ${d1.total}, Связанных: ${d1.related.length}`);

  console.log('\n=== ТЕСТ 2: Поиск по изображениям ===');
  const r2 = await get('http://127.0.0.1:3456/api/search/images?q=тест&region=ru&limit=10');
  const d2 = JSON.parse(r2.body);
  assert(r2.status === 200, 'Статус 200');
  assert(Array.isArray(d2.results), 'Результаты - массив');
  console.log(`   Изображений: ${d2.total}`);

  console.log('\n=== ТЕСТ 3: Поиск по видео ===');
  const r3 = await get('http://127.0.0.1:3456/api/search/videos?q=тест&region=ru&limit=10');
  const d3 = JSON.parse(r3.body);
  assert(r3.status === 200, 'Статус 200');
  assert(Array.isArray(d3.results), 'Результаты - массив');
  console.log(`   Видео: ${d3.total}`);

  console.log('\n=== ТЕСТ 4: Поиск по новостям ===');
  const r4 = await get('http://127.0.0.1:3456/api/search/news?q=тест&region=ru&limit=10');
  const d4 = JSON.parse(r4.body);
  assert(r4.status === 200, 'Статус 200');
  assert(Array.isArray(d4.results), 'Результаты - массив');
  console.log(`   Новостей: ${d4.total}`);

  console.log('\n=== ТЕСТ 5: Связанные запросы ===');
  const r5 = await get('http://127.0.0.1:3456/api/search/related?q=браузер');
  const d5 = JSON.parse(r5.body);
  assert(r5.status === 200, 'Статус 200');
  assert(Array.isArray(d5), 'Массив связанных');
  console.log(`   Связанных запросов: ${d5.length}`);

  console.log('\n=== ТЕСТ 6: Трендовые запросы ===');
  const r6 = await get('http://127.0.0.1:3456/api/search/trending?limit=5');
  const d6 = JSON.parse(r6.body);
  assert(r6.status === 200, 'Статус 200');
  assert(Array.isArray(d6), 'Массив трендов');
  console.log(`   Трендов: ${d6.length}`);

  console.log('\n=== ТЕСТ 7: Форматы изображений ===');
  const r7 = await get('http://127.0.0.1:3456/api/search/image-formats');
  const d7 = JSON.parse(r7.body);
  assert(r7.status === 200, 'Статус 200');
  assert(Array.isArray(d7), 'Массив форматов');
  console.log(`   Форматов: ${d7.length}`);

  console.log('\n=== ТЕСТ 8: Источники видео ===');
  const r8 = await get('http://127.0.0.1:3456/api/search/video-sources');
  const d8 = JSON.parse(r8.body);
  assert(r8.status === 200, 'Статус 200');
  assert(Array.isArray(d8), 'Массив источников');
  console.log(`   Источников: ${d8.length}`);

  console.log('\n=== ТЕСТ 9: Категории новостей ===');
  const r9 = await get('http://127.0.0.1:3456/api/search/news-categories');
  const d9 = JSON.parse(r9.body);
  assert(r9.status === 200, 'Статус 200');
  assert(Array.isArray(d9), 'Массив категорий');
  console.log(`   Категорий: ${d9.length}`);

  console.log('\n=== ТЕСТ 10: Кэш (второй запрос должен быть HIT) ===');
  const r10a = await get('http://127.0.0.1:3456/api/search?q=тест-кэш&region=ru');
  const r10b = await get('http://127.0.0.1:3456/api/search?q=тест-кэш&region=ru');
  assert(r10b.headers['x-cache'] === 'HIT' || r10b.headers['x-cache'] === 'DISK-HIT', 'Кэш работает (HIT/DISK-HIT)');
  console.log(`   X-Cache: ${r10b.headers['x-cache']}`);

  console.log('\n=== ТЕСТ 11: Статистика (с диском и аналитикой) ===');
  const r11 = await get('http://127.0.0.1:3456/api/stats');
  const d11 = JSON.parse(r11.body);
  assert(r11.status === 200, 'Статус 200');
  assert(d11.pages >= 0, 'Есть страницы');
  assert(d11.cache !== undefined, 'Кэш в статистике');
  assert(d11.diskCache !== undefined, 'Дисковый кэш в статистике');
  assert(d11.analytics !== undefined, 'Аналитика в статистике');
  console.log(`   Страниц: ${d11.pages}, Термов: ${d11.terms}`);
  console.log(`   Кэш: ${d11.cache.entries} записей, Диск: ${d11.diskCache.entries} записей`);

  console.log('\n=== ТЕСТ 12: Проверка орфографии ===');
  const r12 = await get('http://127.0.0.1:3456/api/spell-check?q=брозаер');
  const d12 = JSON.parse(r12.body);
  assert(r12.status === 200, 'Статус 200');
  assert(d12.corrected === null || typeof d12.corrected === 'string', 'Структура ответа');

  console.log('\n=== ТЕСТ 13: Безопасный поиск ===');
  const r13 = await get('http://127.0.0.1:3456/api/search?q=тест&safe=strict');
  assert(r13.status === 200, 'Safe strict работает');

  console.log('\n=== ТЕСТ 14: Админ-аутентификация ===');
  const r14a = await post('http://127.0.0.1:3456/api/cache/clear', {});
  assert(r14a.status === 401, 'Без токена — 401');
  const r14b = await post('http://127.0.0.1:3456/api/cache/clear', {}, { 'x-admin-token': 'wrong' });
  assert(r14b.status === 401, 'Неверный токен — 401');
  const r14c = await post('http://127.0.0.1:3456/api/cache/clear', {}, { 'x-admin-token': ADMIN_TOKEN });
  assert(r14c.status === 200, 'С токеном — 200');

  console.log('\n=== ТЕСТ 16: Мгновенные ответы ===');
  const r16 = await get('http://127.0.0.1:3456/api/search?q=10%20km%20to%20m');
  const d16 = JSON.parse(r16.body);
  assert(!!(d16.instantAnswer && d16.instantAnswer.type === 'conversion'), 'Конвертация единиц');
  assert(String(d16.instantAnswer.title) === '10000', '10 km = 10000 m');
  const r16b = await get('http://127.0.0.1:3456/api/search?q=7*6');
  const d16b = JSON.parse(r16b.body);
  assert(!!d16b.instantAnswer && String(d16b.instantAnswer.title) === '42', 'Калькулятор 7*6=42');

  console.log('\n=== ТЕСТ 15: HTML-страница поиска и searchTimeMs ===');
  const r15 = await get('http://127.0.0.1:3456/search?q=MIX%20Browser');
  assert(r15.status === 200, 'Страница /search отвечает 200');
  assert(/<html/i.test(r15.body) && !/^\s*\{/.test(r15.body), 'Это HTML, а не JSON API');
  const r15b = await get('http://127.0.0.1:3456/api/search?q=' + encodeURIComponent('браузер ' + Date.now()));
  const d15 = JSON.parse(r15b.body);
  assert(typeof d15.searchTimeMs === 'number' && d15.searchTimeMs >= 0 && d15.searchTimeMs < 60000, 'searchTimeMs — длительность, а не timestamp');

  console.log('\n=== ТЕСТ 17: Админ-панель краулера ===');
  const r17 = await get('http://127.0.0.1:3456/admin');
  assert(r17.status === 200 && /Управление краулером/.test(r17.body), 'Админ-страница отдаётся');
  const r17b = await get('http://127.0.0.1:3456/api/crawl/stats');
  assert(r17b.status === 401, 'Статистика без токена — 401');
  const r17c = await get('http://127.0.0.1:3456/api/crawl/stats', { 'x-admin-token': ADMIN_TOKEN });
  assert(r17c.status === 200, 'Статистика с токеном — 200');

  console.log(`\n=== ИТОГО: ${passed} пройдено, ${failed} не пройдено ===`);
  child.kill();
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((e) => {
  console.error('Тест упал:', e);
  child.kill();
  process.exit(1);
});