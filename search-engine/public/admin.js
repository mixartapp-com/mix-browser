(function () {
  'use strict';
  const tokenInput = document.getElementById('adminToken');
  const out = document.getElementById('adminOutput');
  function show(value) {
    out.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  }
  async function call(path, method) {
    const token = tokenInput.value.trim();
    if (!token) { show('Введите admin-токен'); return; }
    try {
      const res = await fetch(path, { method: method || 'GET', headers: { 'x-admin-token': token } });
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); } catch { data = text; }
      show({ status: res.status, data });
    } catch (e) {
      show('Ошибка: ' + e.message);
    }
  }
  document.getElementById('btnCrawlStart').addEventListener('click', () => call('/api/crawl/start', 'POST'));
  document.getElementById('btnCrawlStop').addEventListener('click', () => call('/api/crawl/stop', 'POST'));
  document.getElementById('btnCrawlStats').addEventListener('click', () => call('/api/crawl/stats'));
  tokenInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') call('/api/crawl/stats'); });
})();
