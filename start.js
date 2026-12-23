(function () {
  'use strict';
  var params = new URLSearchParams(location.search);
  var LANG = params.get('lang') === 'en' ? 'en' : 'ru';
  if (window.MIX_I18N) { try { window.MIX_I18N.apply(LANG); } catch (e) { /* ignore */ } }
  var SERVER = (params.get('server') || localStorage.getItem('mix.start.server') || 'https://suruuk.ru').replace(/\/+$/, '');
  var KEY_LINKS = 'mix.start.links';
  var KEY_THEME = 'mix.start.theme';
  var KEY_SERVER = 'mix.start.server';
  var DOMAIN = (params.get('domain') || localStorage.getItem('mix.start.domain') || '').replace(/\/+$/, '');
  // Шаблон выбранного поискового движка (оболочка передаёт его в ?template=).
  var TEMPLATE = params.get('template') || '';

  try { localStorage.setItem(KEY_SERVER, SERVER); } catch (e) { /* ignore */ }

  var DEFAULTS = [
    { name: 'YouTube', url: 'https://youtube.com', color: '#ef4444' },
    { name: 'GitHub', url: 'https://github.com', color: '#24292f' },
    { name: 'Википедия', url: 'https://ru.wikipedia.org', color: '#64748b' },
    { name: 'Telegram', url: 'https://web.telegram.org', color: '#2aabee' },
    { name: 'Почта', url: 'https://mail.google.com', color: '#ea4335' },
    { name: 'Карты', url: 'https://maps.google.com', color: '#22c55e' },
    { name: 'Погода', url: 'https://yandex.ru/pogoda', color: '#f59e0b' },
    { name: 'Перевод', url: 'https://translate.google.com', color: '#2563eb' }
  ];

  var CHIPS = [
    { q: 'наука и космос' },
    { q: 'технологии' },
    { q: 'музыка' },
    { q: 'путешествия' },
    { q: 'спорт' },
    { q: 'криптовалюта' },
    { q: 'новости' },
    { q: 'архитектура' },
    { q: 'фотография' },
    { q: 'психология' },
    { q: 'еда' },
    { q: 'кино' },
    { q: 'природа' },
    { q: 'горы и север' },
    { q: 'литература' },
    { q: 'искусство' },
    { q: 'история' },
    { q: 'игры' },
    { q: 'здоровье' },
    { q: 'экономика' }
  ];

  var grid = document.getElementById('grid');
  var chipsBox = document.getElementById('chips');
  var form = document.getElementById('searchForm');
  var input = document.getElementById('q');
  var themeBtn = document.getElementById('themeBtn');
  var themeIcon = document.getElementById('themeIcon');
  var backdrop = document.getElementById('backdrop');
  var addUrl = document.getElementById('addUrl');
  var addName = document.getElementById('addName');

  function readLinks() {
    try {
      var raw = localStorage.getItem(KEY_LINKS);
      if (!raw) return null;
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : null;
    } catch (e) { return null; }
  }
  function writeLinks(arr) {
    try { localStorage.setItem(KEY_LINKS, JSON.stringify(arr)); } catch (e) { /* ignore */ }
  }
  function normUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/+/, '');
    try { return new URL(u).href; } catch (e) { return ''; }
  }
  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; }
  }
  function initialOf(name) {
    var s = String(name || '?').trim();
    return s ? s.charAt(0).toUpperCase() : '?';
  }

  function renderLinks() {
    var links = readLinks() || DEFAULTS;
    grid.textContent = '';
    links.forEach(function (item, idx) {
      var a = document.createElement('a');
      a.className = 'tile';
      a.href = item.url;
      a.title = item.name + ' — ' + item.url;
      a.setAttribute('aria-label', 'Открыть ' + item.name);

      var fav = document.createElement('span');
      fav.className = 'fav';
      fav.style.background = item.color || 'linear-gradient(135deg,#14b8a6,#2563eb)';
      fav.textContent = initialOf(item.name);

      // Фавиконки не тянем из внешнего сервиса (утечка доменов в Google):
      // плитка показывает локальный буквенный аватар.

      var name = document.createElement('span');
      name.className = 'name';
      name.textContent = item.name;

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'del';
      del.textContent = '×';
      del.title = 'Убрать';
      del.setAttribute('aria-label', 'Убрать ' + item.name);
      del.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var current = readLinks() || DEFAULTS.slice();
        current.splice(idx, 1);
        writeLinks(current);
        renderLinks();
      });

      a.appendChild(fav);
      a.appendChild(name);
      a.appendChild(del);
      grid.appendChild(a);
    });

    var add = document.createElement('button');
    add.type = 'button';
    add.className = 'add';
    add.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg><span>Добавить</span>';
    add.addEventListener('click', openDialog);
    grid.appendChild(add);
  }

  function openDialog() {
    backdrop.classList.add('open');
    addUrl.value = '';
    addName.value = '';
    setTimeout(function () { addUrl.focus(); }, 30);
  }
  function closeDialog() {
    backdrop.classList.remove('open');
  }
  document.getElementById('addCancel').addEventListener('click', closeDialog);
  document.getElementById('addSave').addEventListener('click', function () {
    var url = normUrl(addUrl.value);
    if (!url) { addUrl.focus(); addUrl.style.borderColor = '#d9480f'; return; }
    var name = addName.value.trim() || hostOf(url);
    var current = (readLinks() || DEFAULTS.slice()).slice();
    current.push({ name: name, url: url, color: 'linear-gradient(135deg,#14b8a6,#2563eb)' });
    writeLinks(current);
    renderLinks();
    closeDialog();
  });
  addUrl.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('addSave').click(); } });
  addName.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('addSave').click(); } });
  backdrop.addEventListener('click', function (e) { if (e.target === backdrop) closeDialog(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && backdrop.classList.contains('open')) closeDialog(); });

  document.getElementById('resetLinks').addEventListener('click', function () {
    try { localStorage.removeItem(KEY_LINKS); } catch (e) { /* ignore */ }
    renderLinks();
  });

  function runSearch(q) {
    q = String(q || '').trim();
    if (!q) { input.focus(); return; }
    if (/^https?:\/\//i.test(q)) { location.href = q; return; }
    if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(q)) { location.href = 'https://' + q; return; }
    location.href = (TEMPLATE || ((DOMAIN || SERVER) + '/?q={query}')).replace(/\{query\}/g, encodeURIComponent(q));
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    runSearch(input.value);
  });

  Array.prototype.forEach.call(document.querySelectorAll('.hint'), function (btn) {
    btn.addEventListener('click', function () {
      input.value = btn.getAttribute('data-hint') || '';
      input.focus();
      try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) { /* ignore */ }
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (btn) {
    btn.addEventListener('click', function () {
      var q = btn.getAttribute('data-q') || '';
      input.value = q;
      try { input.setSelectionRange(q.length, q.length); } catch (e) { /* ignore */ }
      if (typeof form.requestSubmit === 'function') { try { form.requestSubmit(); } catch (e) { runSearch(q); } }
      else { runSearch(q); }
    });
  });

  // «/» — фокус в поиск
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && document.activeElement !== input && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement && document.activeElement.tagName) || '')) {
      e.preventDefault();
      input.focus();
    }
  });

  // Часы
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function tick() {
    var d = new Date();
    document.getElementById('clockTime').textContent = pad(d.getHours()) + ':' + pad(d.getMinutes());
    try {
      document.getElementById('clockDate').textContent = d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
    } catch (e) { document.getElementById('clockDate').textContent = d.toLocaleDateString(); }
  }
  tick();
  setInterval(tick, 15000);

  // Тема
  function applyTheme(t, persist) {
    document.documentElement.setAttribute('data-theme', t);
    themeIcon.innerHTML = t === 'dark'
      ? '<path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.5 6.5 0 0 0 9.8 9.8Z"></path>'
      : '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"></path>';
    themeBtn.setAttribute('aria-label', t === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
    if (persist !== false) { try { localStorage.setItem(KEY_THEME, t); } catch (e) { /* ignore */ } }
  }

  // Атмосфера по местному времени: утро / день / вечер / ночь.
  function phaseForHour(h) {
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 17) return 'day';
    if (h >= 17 && h < 21) return 'evening';
    return 'night';
  }
  function applyAtmosphere(now) {
    var d = now || new Date();
    var phase = phaseForHour(d.getHours());
    document.documentElement.setAttribute('data-time', phase);
    var saved = null;
    try { saved = localStorage.getItem(KEY_THEME); } catch (e) { saved = null; }
    // Если тему не выбирали вручную, ночью включаем тёмную, днём светлую.
    if (!saved) applyTheme(phase === 'night' ? 'dark' : 'light', false);
    return phase;
  }
  window.MIXStart = { phaseForHour: phaseForHour, applyAtmosphere: applyAtmosphere };

  var savedTheme = null;
  try { savedTheme = localStorage.getItem(KEY_THEME); } catch (e) { savedTheme = null; }
  applyAtmosphere();
  if (savedTheme) applyTheme(savedTheme === 'dark' ? 'dark' : 'light', false);
  setInterval(applyAtmosphere, 60000);
  themeBtn.addEventListener('click', function () {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  function renderChips() {
    chipsBox.textContent = '';
    CHIPS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.setAttribute('data-q', c.q);
      b.textContent = c.q;
      b.addEventListener('click', function () {
        input.value = c.q;
        try { input.setSelectionRange(c.q.length, c.q.length); } catch (e) { /* ignore */ }
        if (typeof form.requestSubmit === 'function') { try { form.requestSubmit(); } catch (e2) { runSearch(c.q); } }
        else { runSearch(c.q); }
      });
      chipsBox.appendChild(b);
    });
  }
  async function loadTrending() {
    var box = document.getElementById('trending');
    var chips = document.getElementById('trendingChips');
    if (!box || !chips) return;
    try {
      var res = await fetch(SERVER + '/api/search/trending?limit=8', { mode: 'cors', cache: 'no-cache' });
      if (!res.ok) return;
      var data = await res.json();
      var list = Array.isArray(data) ? data : ((data && (data.queries || data.trending)) || []);
      list = list.map(function (x) { return typeof x === 'string' ? x : ((x && (x.query || x.term)) || ''); }).filter(Boolean).slice(0, 8);
      if (!list.length) return;
      chips.textContent = '';
      list.forEach(function (q) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = q;
        b.addEventListener('click', function () { input.value = q; runSearch(q); });
        chips.appendChild(b);
      });
      box.hidden = false;
    } catch (e) { /* офлайн — просто не показываем */ }
  }

  // Статистика щита из ?stats= (передаёт оболочка). Без данных блок скрыт.
  (function renderPrivacyStats() {
    var raw = params.get('stats');
    if (!raw || !window.MIX_PRIVACY_STATS) return;
    try {
      var st = JSON.parse(raw) || {};
      var blocked = (Number(st.a) || 0) + (Number(st.t) || 0);
      if (blocked <= 0) return;
      document.getElementById('statBlocked').textContent = String(blocked);
      document.getElementById('statSaved').textContent = window.MIX_PRIVACY_STATS.formatBytes(st.b, LANG);
      document.getElementById('statTime').textContent = window.MIX_PRIVACY_STATS.formatSavedTime(st.m, LANG);
      document.getElementById('privacyStats').hidden = false;
    } catch (e) { /* ignore */ }
  })();

  renderChips();
  renderLinks();
  loadTrending();
  input.focus();
})();
