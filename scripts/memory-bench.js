// Замер памяти браузера на тяжёлых страницах: открывает набор URL отдельными
// окнами-вкладками и печатает суммарную и пофайловую память процессов.
// Запуск: npm run mem:bench [-- --tabs=6 --seconds=30 --urls=a,b]
// По умолчанию проверяются сайты, на которые жалуется пользователь.
const { app, BrowserWindow } = require('electron');

const DEFAULT_URLS = [
  'https://www.youtube.com',
  'https://rutube.ru',
  'https://www.kinopoisk.ru',
  'https://vk.com',
  'https://x.com',
  'https://www.instagram.com',
];

function argvValue(name, fallback) {
  const pref = '--' + name + '=';
  const hit = process.argv.find((a) => a.startsWith(pref));
  return hit ? hit.slice(pref.length) : fallback;
}

const urls = String(argvValue('urls', '')).trim()
  ? String(argvValue('urls', '')).split(',').map((s) => s.trim()).filter(Boolean)
  : DEFAULT_URLS;
const tabs = Math.max(1, Math.min(urls.length, parseInt(argvValue('tabs', String(urls.length)), 10) || urls.length));
const seconds = Math.max(4, Math.min(300, parseInt(argvValue('seconds', '30'), 10) || 30));
const settleMs = Math.max(2000, parseInt(argvValue('settle', '12000'), 10) || 12000);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function snapshot() {
  const metrics = app.getAppMetrics();
  const rows = metrics.map((m) => ({
    type: String((m.type && (m.type.split(':')[0] || m.type)) || ''),
    pid: m.pid,
    memoryMB: Math.round(((m.memory && m.memory.workingSetSize) || 0) / 1024),
    cpu: Math.round(((m.cpu && m.cpu.percentCPUUsage) || 0) * 10) / 10,
  })).sort((a, b) => b.memoryMB - a.memoryMB);
  const totalMB = rows.reduce((s, r) => s + r.memoryMB, 0);
  const byType = {};
  for (const r of rows) byType[r.type] = (byType[r.type] || 0) + r.memoryMB;
  return { totalMB, processes: rows.length, byType, top: rows.slice(0, 8) };
}

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const wins = [];
  console.log('[MEM] Открываю ' + tabs + ' вкладок: ' + urls.slice(0, tabs).join(' | '));
  for (let i = 0; i < tabs; i++) {
    const win = new BrowserWindow({
      show: false, width: 1280, height: 850,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    wins.push(win);
    win.loadURL(urls[i]).catch((e) => console.log('[MEM] ' + urls[i] + ' → ' + (e && e.message)));
  }
  await sleep(settleMs);
  const samples = [];
  const step = Math.max(1, Math.round(seconds / 5));
  for (let i = 0; i < 5; i++) {
    const s = snapshot();
    samples.push(s.totalMB);
    console.log('[MEM] t+' + (i * step) + 's: всего ' + s.totalMB + ' МБ · процессов ' + s.processes
      + ' · ' + Object.entries(s.byType).map(([k, v]) => k + ' ' + v).join(', '));
    if (i === 4) for (const r of s.top) console.log('        #' + r.pid + ' ' + r.type + ' ' + r.memoryMB + ' МБ');
    await sleep(step * 1000);
  }
  const peak = Math.max(...samples);
  const avg = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
  console.log('[MEM] Итог: среднее ' + avg + ' МБ, пик ' + peak + ' МБ на ' + tabs + ' вкладок');
  for (const w of wins) { try { w.destroy(); } catch { /* ignore */ } }
  app.quit();
});
