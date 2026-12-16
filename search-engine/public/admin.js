(function () {
  'use strict';
  const tokenInput = document.getElementById('adminToken');
  const tokenState = document.getElementById('tokenState');
  const pill = document.getElementById('adminPill');
  const cardsEl = document.getElementById('adminCards');
  const crawlStatusEl = document.getElementById('crawlStatus');
  const crawlOut = document.getElementById('crawlOut');
  const topEl = document.getElementById('adminTop');
  const emptyEl = document.getElementById('adminEmpty');
  const updatedEl = document.getElementById('adminUpdated');
  const depthInput = document.getElementById('crawlDepth');

  // Токен живёт только в этой вкладке (sessionStorage), не в куках.
  tokenInput.value = sessionStorage.getItem('mixAdminToken') || '';
  function token() { return tokenInput.value.trim(); }
  function updateTokenState() {
    tokenState.textContent = token() ? 'токен задан' : 'токен не задан';
  }
  updateTokenState();

  function setPill(text, state) {
    pill.textContent = text;
    pill.dataset.state = state || 'idle';
  }
  function showOut(value) {
    crawlOut.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  }

  async function api(path, opts) {
    const o = Object.assign({ headers: {} }, opts || {});
    if (o.admin) {
      if (!token()) throw new Error('нужен admin-токен');
      o.headers['x-admin-token'] = token();
      o.headers['Content-Type'] = 'application/json';
    }
    delete o.admin;
    const res = await fetch(path, o);
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    if (!res.ok) throw new Error((data && data.error) || ('HTTP ' + res.status));
    return data;
  }

  function card(label, value, hint) {
    const d = document.createElement('div');
    d.className = 'admin-card';
    const v = document.createElement('div');
    v.className = 'admin-card-value';
    v.textContent = value;
    const l = document.createElement('div');
    l.className = 'admin-card-label';
    l.textContent = label;
    d.appendChild(v);
    d.appendChild(l);
    if (hint) {
      const h = document.createElement('div');
      h.className = 'admin-card-hint';
      h.textContent = hint;
      d.appendChild(h);
    }
    return d;
  }

  function listRows(el, items, fmt) {
    el.textContent = '';
    if (!items || !items.length) { el.textContent = 'Нет данных'; return; }
    for (const it of items) {
      const row = document.createElement('div');
      row.className = 'admin-list-row';
      row.textContent = fmt(it);
      el.appendChild(row);
    }
  }

  async function loadAll() {
    setPill('Загрузка…', 'loading');
    try {
      const [stats, trending, empties, cert] = await Promise.all([
        api('/api/stats'),
        api('/api/analytics/trending').catch(() => []),
        api('/api/analytics/empty-results').catch(() => []),
        api('/api/https/cert-status').catch(() => null),
      ]);
      const byStatus = (stats && stats.byStatus) || {};
      const analytics = (stats && stats.analytics) || {};
      cardsEl.textContent = '';
      cardsEl.appendChild(card('Страниц в индексе', stats.pages, 'pages'));
      cardsEl.appendChild(card('Терминов', stats.terms, 'index'));
      cardsEl.appendChild(card('Очередь', stats.queue, 'pending: ' + (byStatus.pending || 0)));
      cardsEl.appendChild(card('Сидов', stats.seeds, 'seeds.txt'));
      cardsEl.appendChild(card('Поисков', analytics.totalSearches || 0, 'аналитика'));
      cardsEl.appendChild(card('Уникальных запросов', analytics.uniqueQueries || 0, ''));
      cardsEl.appendChild(card('Пустых выдач', analytics.emptyResultsCount || 0, ''));
      cardsEl.appendChild(card('Кэш (диск)', (stats.diskCache && stats.diskCache.entries) || 0, ((stats.diskCache && Math.round((stats.diskCache.totalSizeBytes || 0) / 1024)) || 0) + ' КБ'));
      cardsEl.appendChild(card('HTTPS', cert && cert.httpsEnabled ? 'вкл' : 'выкл', cert && cert.certExists ? 'сертификат есть' : 'нет сертификата'));
      const up = Number(stats.uptimeSec) || 0;
      const upText = up >= 86400 ? Math.floor(up / 86400) + 'д ' + Math.floor((up % 86400) / 3600) + 'ч'
        : up >= 3600 ? Math.floor(up / 3600) + 'ч ' + Math.floor((up % 3600) / 60) + 'м'
          : Math.floor(up / 60) + 'м';
      cardsEl.appendChild(card('Аптайм', upText, 'процесс'));
      cardsEl.appendChild(card('Память', (Number(stats.memoryMB) || 0) + ' МБ', 'RSS'));

      listRows(topEl, trending, (x) => (x.query || '?') + '  ×' + (x.count || 0) + (x.avgResults !== undefined ? '  (рез. ' + x.avgResults + ')' : ''));
      listRows(emptyEl, empties, (x) => (x.query || '?') + (x.timestamp ? '  · ' + new Date(x.timestamp).toLocaleString() : ''));

      crawlStatusEl.textContent = 'Готово: ' + (byStatus.done || 0) + ' · пропущено: ' + (byStatus.skipped || 0)
        + ' · ошибок: ' + (byStatus.error || 0) + ' · в работе: ' + (byStatus.crawling || 0)
        + ' · ожидает: ' + (byStatus.pending || 0);
      updatedEl.textContent = 'Обновлено: ' + new Date().toLocaleTimeString();
      setPill('Онлайн', 'ok');
    } catch (e) {
      setPill('Ошибка: ' + e.message, 'error');
      updatedEl.textContent = '';
    }
  }

  async function crawlAction(kind) {
    try {
      if (kind === 'start') {
        const depth = parseInt(depthInput.value, 10) || 0;
        showOut(await api('/api/crawl/start', { method: 'POST', admin: true, body: JSON.stringify({ maxDepth: depth }) }));
      } else if (kind === 'stop') {
        showOut(await api('/api/crawl/stop', { method: 'POST', admin: true }));
      } else if (kind === 'cache') {
        showOut(await api('/api/cache/clear', { method: 'POST', admin: true }));
      }
      await loadAll();
    } catch (e) {
      showOut('Ошибка: ' + e.message);
      setPill('Ошибка: ' + e.message, 'error');
    }
  }

  document.getElementById('btnSaveToken').addEventListener('click', () => {
    sessionStorage.setItem('mixAdminToken', token());
    updateTokenState();
    loadAll();
  });
  document.getElementById('btnRefresh').addEventListener('click', loadAll);
  document.getElementById('btnCrawlStart').addEventListener('click', () => crawlAction('start'));
  document.getElementById('btnCrawlStop').addEventListener('click', () => crawlAction('stop'));
  document.getElementById('btnCacheClear').addEventListener('click', () => crawlAction('cache'));
  tokenInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { sessionStorage.setItem('mixAdminToken', token()); updateTokenState(); loadAll(); } });

  loadAll();
  // Автообновление раз в 10 секунд, только пока вкладка видима.
  setInterval(() => { if (document.visibilityState === 'visible') loadAll(); }, 10000);
})();
