const http = require('node:http');
const { fork } = require('node:child_process');
const path = require('node:path');

const serverPath = path.join(__dirname, '..', 'search-engine', 'server.js');
const child = fork(serverPath, [], {
  env: { ...process.env, MIX_SEARCH_HOST: '127.0.0.1', MIX_SEARCH_PORT: '3456' },
  silent: true,
});

let serverReady = false;
child.stdout.on('data', (d) => {
  const s = d.toString();
  if (s.includes('HTTP сервер:')) serverReady = true;
  process.stdout.write('[SEARCH] ' + s);
});
child.stderr.on('data', (d) => process.stderr.write('[SEARCH ERR] ' + d.toString()));

function get(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
    }).on('error', reject);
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

  console.log(`\n=== ИТОГО: ${passed} пройдено, ${failed} не пройдено ===`);
  child.kill();
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((e) => {
  console.error('Тест упал:', e);
  child.kill();
  process.exit(1);
});