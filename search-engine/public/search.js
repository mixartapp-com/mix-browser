(function () {
  const BASE = window.location.origin || window.location.protocol + '//' + window.location.host;
  const API = BASE + '/api';

  const elForm = document.getElementById('searchForm');
  const elInput = document.getElementById('searchInput');
  const elSuggestions = document.getElementById('suggestions');
  const elStartView = document.getElementById('startView');
  const elResultsView = document.getElementById('resultsView');
  const elResultsList = document.getElementById('resultsList');
  const elSearchSummary = document.getElementById('searchSummary');
  const elSearchMeta = document.getElementById('searchMeta');
  const elInstantAnswer = document.getElementById('instantAnswer');
  const elIAContent = document.getElementById('iaContent');
  const elIASource = document.getElementById('iaSource');
  const elPagination = document.getElementById('pagination');
  const elBangNotice = document.getElementById('bangNotice');
  const elBtnRegion = document.getElementById('btnRegion');
  const elRegionLabel = document.getElementById('regionLabel');
  const elSettingsPanel = document.getElementById('settingsPanel');
  const elSelRegion = document.getElementById('selRegion');
  const elSelSafe = document.getElementById('selSafe');
  const elRelatedQuestions = document.getElementById('relatedQuestions');
  const elRelatedQuestionsList = document.getElementById('relatedQuestionsList');

  const elAiAnswer = document.getElementById('aiAnswer');
  const elAiAnswerText = document.getElementById('aiAnswerText');
  const elAiSourceUrl = document.getElementById('aiSourceUrl');
  const elAiFacts = document.getElementById('aiFacts');
  const elAiFactsList = document.getElementById('aiFactsList');
  const elAiEntities = document.getElementById('aiEntities');
  const elAiEntityChips = document.getElementById('aiEntityChips');
  const elBtnClearResults = document.getElementById('btnClearResults');
  const elSearchTabs = document.getElementById('searchTabs');
  const elVerticalFilters = document.getElementById('verticalFilters');
  const elVfLabel = document.getElementById('vfLabel');
  const elVfSelect = document.getElementById('vfSelect');
  const elMainFilters = document.getElementById('mainFilters');
  const elFltPeriod = document.getElementById('fltPeriod');
  const elFltType = document.getElementById('fltType');
  const elFltSite = document.getElementById('fltSite');
  const elFltReset = document.getElementById('fltReset');

  let currentQuery = '';
  let lastResults = []; // последняя выдача: признаки для обучения ранжированию
  let currentRegion = 'ru';
  let currentOffset = 0;
  let currentLimit = 10;
  let currentTotal = 0;
  let isLoading = false;
  let suggestTimer = null;
  let lastQueryResults = [];
  let sourceInfo = { loadedFrom: 'local', freshness: 0 };
  let currentTab = 'all';
  const currentFilters = { format: '', source: '', period: '' };
  const mainFilters = { period: '', filetype: '', site: '' };

  const CURATED_SUGGESTIONS = [
    'наука и космос', 'технологии', 'музыка', 'путешествия', 'спорт', 'криптовалюта', 'новости',
    'архитектура', 'фотография', 'психология', 'еда', 'кино', 'природа', 'горы и север', 'литература',
    'искусство', 'история', 'игры', 'здоровье', 'экономика'
  ];

  function curatedSuggestions(q) {
    const s = String(q || '').toLowerCase();
    const out = CURATED_SUGGESTIONS.filter(x => x.toLowerCase().includes(s));
    if (out.length > 0) return out.slice(0, 8);
    const query = String(q || '').trim();
    return query ? [query].slice(0, 6) : [];
  }

  async function init() {
    await loadRegions();
    await loadBangs();
    setupEvents();
    setupInfiniteScroll();

    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    const urlPeriod = params.get('period'); if (urlPeriod) mainFilters.period = urlPeriod;
    const urlFiletype = params.get('filetype'); if (urlFiletype) mainFilters.filetype = urlFiletype;
    const urlSite = params.get('site'); if (urlSite) mainFilters.site = urlSite;
    if (elFltPeriod && mainFilters.period) elFltPeriod.value = mainFilters.period;
    if (elFltType && mainFilters.filetype) elFltType.value = mainFilters.filetype;
    if (elFltSite && mainFilters.site) elFltSite.value = mainFilters.site;
    if (q) {
      elInput.value = q;
      currentQuery = q;
      runSearch(q, 0);
    } else {
      showStart();
    }
  }

  function setupEvents() {
    elInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); navigateTo(elInput.value); }
      if (e.key === 'Escape') { elInput.blur(); elSuggestions.style.display = 'none'; }
      if (e.key === 'ArrowDown' && elSuggestions.style.display === 'block') {
        e.preventDefault();
        moveSuggestion(1);
      }
      if (e.key === 'ArrowUp' && elSuggestions.style.display === 'block') {
        e.preventDefault();
        moveSuggestion(-1);
      }
    });
    elInput.addEventListener('focus', () => { if (elInput.value) elInput.select(); });
    elForm.addEventListener('submit', onSubmit);
    elSuggestions.addEventListener('click', onSuggestionClick);
    elSuggestions.addEventListener('keydown', onSuggestionKeyDown);
    elBtnRegion.addEventListener('click', toggleSettings);
    document.getElementById('btnCloseSettings').addEventListener('click', () => {
      elSettingsPanel.style.display = 'none';
    });

    elSelRegion.addEventListener('change', (e) => {
      currentRegion = e.target.value;
      elRegionLabel.textContent = e.target.selectedOptions[0].text;
      elSettingsPanel.style.display = 'none';
      if (currentQuery) runSearch(currentQuery, 0);
    });
    elSelSafe.addEventListener('change', () => {
      if (currentQuery) runSearch(currentQuery, 0);
    });

    if (elSearchTabs) {
      elSearchTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-tab]');
        if (!btn) return;
        const tab = btn.getAttribute('data-tab');
        if (tab === currentTab || !currentQuery) return;
        currentTab = tab;
        elSearchTabs.querySelectorAll('.search-tab').forEach((b) => b.classList.toggle('active', b === btn));
        currentOffset = 0;
        lastQueryResults = [];
        setupVerticalFilters(tab);
        runSearch(currentQuery, 0);
      });
    }
    if (elVfSelect) {
      elVfSelect.addEventListener('change', () => {
        const v = elVfSelect.value;
        if (currentTab === 'images') currentFilters.format = v;
        else if (currentTab === 'videos') currentFilters.source = v;
        else if (currentTab === 'news') currentFilters.period = v;
        if (currentQuery) runSearch(currentQuery, 0);
      });
    }

    // Фильтры основной выдачи (период / тип файла / сайт).
    if (elFltPeriod) elFltPeriod.addEventListener('change', () => { syncMainFilterState(); if (currentQuery) runSearch(currentQuery, 0); });
    if (elFltType) elFltType.addEventListener('change', () => { syncMainFilterState(); if (currentQuery) runSearch(currentQuery, 0); });
    if (elFltSite) elFltSite.addEventListener('change', () => { syncMainFilterState(); if (currentQuery) runSearch(currentQuery, 0); });
    if (elFltReset) elFltReset.addEventListener('click', () => {
      if (elFltPeriod) elFltPeriod.value = '';
      if (elFltType) elFltType.value = '';
      if (elFltSite) elFltSite.value = '';
      syncMainFilterState();
      if (currentQuery) runSearch(currentQuery, 0);
    });
    setupVerticalFilters(currentTab);

    // Уточнение выдачи по домену из карточки результата.
    if (elResultsList) {
      elResultsList.addEventListener('click', (e) => {
        const site = e.target.closest('[data-site]');
        if (!site) return;
        const domain = site.getAttribute('data-site');
        if (!domain) return;
        const q = 'site:' + domain + (currentQuery ? ' ' + currentQuery : '');
        elInput.value = q;
        navigateTo(q);
      });
      // Клик по результату → неявная обратная связь для обучения ранжированию.
      // Отправляем снимок SERP (признаки конкурентов) и кликнутый URL; без IP/куки.
      elResultsList.addEventListener('click', (e) => {
        const link = e.target.closest('a.result-link');
        if (!link) return;
        try {
          const results = lastResults.slice(0, 30).map((r) => ({
            url: r.url,
            features: [r.score || 0, r.pageRank || 0, r.domainAuthority || 0, r.freshness || 0, 0, r.regionMatch === false ? 0 : 1, r.allTermsFound ? 1 : 0],
          }));
          const payload = JSON.stringify({
            query: currentQuery,
            url: link.href,
            position: parseInt(link.getAttribute('data-rank-pos'), 10) || 0,
            results,
          });
          if (navigator.sendBeacon) navigator.sendBeacon('/api/search/click', new Blob([payload], { type: 'application/json' }));
          else fetch('/api/search/click', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true });
        } catch (err) { /* ignore */ }
      });
    }

    document.addEventListener('click', () => {
      elSettingsPanel.style.display = 'none';
      elSuggestions.style.display = 'none';
    });
  }

  function setupInfiniteScroll() {
    document.addEventListener('scroll', () => {
      if (isLoading) return;
      const currentScroll = document.documentElement.scrollTop;
      const scrollHeight = document.documentElement.scrollHeight;
      const clientHeight = window.innerHeight;
      const distanceFromBottom = scrollHeight - (currentScroll + clientHeight);

      if (distanceFromBottom < 300) {
        loadNextPage();
      }
    });
  }

  function loadNextPage() {
    if (!currentQuery || isLoading) return;
    const nextOffset = currentOffset + currentLimit;
    if (nextOffset >= currentTotal) return;

    // Добавляем "загружающуюся" строку
    elPagination.innerHTML = '<div class="empty-state"><div class="loading-spinner"></div></div>';
    runSearch(currentQuery, nextOffset, true); // true = infinite scroll
  }

  async function loadRegions() {
    try {
      const r = await fetch(API + '/regions');
      const regions = await r.json();
      elSelRegion.innerHTML = regions.map(reg => `<option value="${reg.code}" ${reg.code === currentRegion ? 'selected' : ''}>${reg.name}</option>`).join('');
      elRegionLabel.textContent = regions.find(reg => reg.code === currentRegion)?.name || currentRegion;
    } catch {
      elSelRegion.innerHTML = '<option value="ru" selected>Россия</option><option value="world">Мир</option>';
    }
  }

  async function loadBangs() {
    try {
      const r = await fetch(API + '/bangs');
      window.__bangs = await r.json();
    } catch {}
  }

  function toggleSettings() {
    elSettingsPanel.style.display = elSettingsPanel.style.display === 'block' ? 'none' : 'block';
  }

  function backToStart() {
    elResultsView.style.display = 'none';
    elStartView.style.display = 'flex';
    currentQuery = '';
    currentOffset = 0;
    elInput.value = '';
    elInput.focus();
    elBtnClearResults.style.display = 'none';
  }
  elBtnClearResults.addEventListener('click', backToStart);

  async function onSubmit(e) {
    e.preventDefault();
    const q = elInput.value.trim();
    if (!q) return;
    currentQuery = q;
    currentOffset = 0;
    lastQueryResults = [];
    runSearch(q, 0);
  }

  async function runSearch(q, offset, isInfinite = false) {
    if (isLoading) return;
    isLoading = true;
    currentOffset = offset;

    if (!isInfinite) showLoading();

    try {
      const bang = window.__bangs?.find(b => b.bang === q);
      if (bang) { showBangRedirect(q, bang.url_template); isLoading = false; return; }

      const vertical = currentTab !== 'all';
      let extra = '';
      if (!vertical) extra += mainFilterParams();
      if (vertical) {
        if (currentTab === 'images' && currentFilters.format) extra += '&format=' + encodeURIComponent(currentFilters.format);
        if (currentTab === 'videos' && currentFilters.source) extra += '&source=' + encodeURIComponent(currentFilters.source);
        if (currentTab === 'news' && currentFilters.period) {
          const ms = { day: 86400000, week: 7 * 86400000, month: 30 * 86400000, year: 365 * 86400000 }[currentFilters.period] || 0;
          if (ms) extra += '&dateFrom=' + (Date.now() - ms);
        }
      }
      const url = API + (vertical ? '/search/' + currentTab : '/search') + '?q=' + encodeURIComponent(q) +
        '&region=' + encodeURIComponent(currentRegion) +
        '&limit=' + currentLimit +
        '&offset=' + offset +
        '&safe=' + elSelSafe.value + extra;

      const res = await fetch(url, { mode: 'cors', cache: 'no-cache' });
      if (!res.ok) {
        throw new Error('HTTP ' + res.status);
      }
      const data = await res.json();

      if (data.bang) { showBangRedirect(q, data.url); isLoading = false; return; }

      if (vertical) {
        // Вертикальные выдачи (картинки/видео/новости) имеют общий формат.
        lastQueryResults = data.results || [];
        renderVerticalResults(currentTab, data);
      } else if (!isInfinite) {
        // Если это был последний запрос — обновляем полностью
        lastQueryResults = data.results || [];
        renderResults(data);
        loadRelatedQuestions(q);
      } else {
        // Добавляем новые результаты
        appendResults(data);
      }
    } catch (err) {
      showError(err);
    } finally {
      isLoading = false;
    }
  }

  function showLoading() {
    elResultsList.innerHTML = `
      <div class="empty-state">
        <div class="loading-spinner"></div>
        <p style="color:var(--accent);margin-top:16px;">Поиск результатов…</p>
      </div>
    `;
    elResultsView.style.display = 'block';
    elStartView.style.display = 'none';
    elBtnClearResults.style.display = 'block';
    elInstantAnswer.style.display = 'none';
    elAiAnswer.style.display = 'none';
    elRelatedQuestions.style.display = 'none';
    elPagination.innerHTML = '';
  }

  function showError(err) {
    elResultsList.innerHTML = `
      <div class="empty-state">
        <h2>Ошибка поиска</h2>
        <p style="color:var(--danger);">${escapeHtml(err.message || 'Не удалось выполнить поиск')}</p>
        <button class="btn-primary" onclick="location.reload()" style="margin-top:16px;">Повторить поиск</button>
      </div>
    `;
    elResultsView.style.display = 'block';
    elStartView.style.display = 'none';
    elPagination.innerHTML = '';
  }

  function showBangRedirect(q, urlTemplate) {
    const targetUrl = urlTemplate.replace('__QUERY__', encodeURIComponent(q));
    elBangNotice.innerHTML = `<span style="display:flex;align-items:center;gap:8px;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3H7a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z"/><path d="M14 13h5a2 2 0 0 0 2-2v-5a2 2 0 0 0-2-2h-5a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2z"/></svg><a href="${escapeHtml(targetUrl)}" target="_blank" rel="noopener">${escapeHtml(targetUrl)}</a></span>`;
    elBangNotice.style.display = 'block';
    elResultsView.style.display = 'block';
    elStartView.style.display = 'none';
  }

  function showStart() {
    elStartView.style.display = 'flex';
    elResultsView.style.display = 'none';
    elBtnClearResults.style.display = 'none';
  }

  function renderResults(data) {
    currentTotal = data.total || 0;
    elSearchSummary.textContent = `Результаты для «${escapeHtml(currentQuery)}»`;
    const timeMs = data.searchTimeMs ? (data.searchTimeMs % 1000).toString().padStart(3, '0') : '0';
    const regionName = elSelRegion.options[elSelRegion.selectedIndex]?.text || currentRegion;
    elSearchMeta.textContent = `Найдено: ${currentTotal} · Регион: ${regionName} · Время: ${timeMs}мс`;
    if (data.reduced) {
      elSearchMeta.textContent += ` · Сокращённый вывод: ${data.results.length} из ${currentTotal}`;
    }
    // Какие поисковые системы дали результаты.
    const counts = {};
    (data.results || []).forEach((r) => { if (r && r.source) counts[r.source] = (counts[r.source] || 0) + 1; });
    const engineNames = {
      google: 'Google', bing: 'Bing', brave: 'Brave', yandex: 'Yandex', 'yandex-api': 'Yandex',
      duckduckgo: 'DuckDuckGo', 'duckduckgo-api': 'DuckDuckGo', wikipedia: 'Wikipedia',
      seznam: 'Seznam', local: 'MIX',
    };
    const engineStr = Object.keys(counts).map((k) => (engineNames[k] || k) + ' ' + counts[k]).join(' · ');
    if (engineStr) elSearchMeta.textContent += ' · ' + engineStr;

    if (data.aiAnswer && data.aiAnswer.text) {
      renderAIAnswer(data.aiAnswer);
    } else {
      elAiAnswer.style.display = 'none';
    }

    if (data.instantAnswer && data.instantAnswer.text) {
      elIAContent.textContent = data.instantAnswer.text;
      if (data.instantAnswer.source) {
        elIASource.href = data.instantAnswer.source;
        elIASource.textContent = new URL(data.instantAnswer.source).hostname;
        elIASource.style.display = '';
      } else {
        elIASource.style.display = 'none';
      }
      elInstantAnswer.style.display = 'block';
    } else {
      elInstantAnswer.style.display = 'none';
    }

    renderResultList(data.results);
    renderPagination();

    // Related Questions
    loadRelatedQuestions(currentQuery);
  }

  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return String(u || ''); }
  }

  // Фильтры под активной вертикалью (формат / источник / период).
  async function setupVerticalFilters(kind) {
    if (elMainFilters) elMainFilters.hidden = kind !== 'all';
    if (!elVerticalFilters || !elVfSelect) return;
    if (kind === 'all') { elVerticalFilters.hidden = true; return; }
    elVerticalFilters.hidden = false;
    let label = 'Фильтр';
    const options = [];
    if (kind === 'images') {
      label = 'Формат';
      options.push({ value: '', label: 'Все форматы' });
      try {
        const r = await fetch(API + '/search/image-formats');
        const list = r.ok ? await r.json() : [];
        for (const f of list || []) options.push({ value: f.format, label: String(f.format || '?').toUpperCase() + ' (' + (f.count || 0) + ')' });
      } catch { /* ignore */ }
      elVfSelect.value = currentFilters.format;
    } else if (kind === 'videos') {
      label = 'Источник';
      options.push({ value: '', label: 'Все источники' });
      try {
        const r = await fetch(API + '/search/video-sources');
        const list = r.ok ? await r.json() : [];
        for (const v of list || []) options.push({ value: v.type, label: String(v.type || '?') + ' (' + (v.count || 0) + ')' });
      } catch { /* ignore */ }
    } else {
      label = 'Период';
      options.push(
        { value: '', label: 'За всё время' },
        { value: 'day', label: 'За сутки' },
        { value: 'week', label: 'За неделю' },
        { value: 'month', label: 'За месяц' },
        { value: 'year', label: 'За год' }
      );
    }
    if (elVfLabel) elVfLabel.textContent = label;
    elVfSelect.innerHTML = '';
    for (const o of options) {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      elVfSelect.appendChild(opt);
    }
    elVfSelect.value = kind === 'images' ? currentFilters.format : kind === 'videos' ? currentFilters.source : currentFilters.period;
  }

  function renderVerticalResults(kind, data) {
    currentTotal = data.total || 0;
    const labels = { images: 'Картинки', videos: 'Видео', news: 'Новости' };
    elSearchSummary.textContent = (labels[kind] || '') + ' по запросу «' + currentQuery + '»';
    elSearchMeta.textContent = 'Найдено: ' + currentTotal + ' · Время: ' + (data.searchTimeMs || 0) + 'мс';
    elAiAnswer.style.display = 'none';
    elInstantAnswer.style.display = 'none';
    elRelatedQuestions.style.display = 'none';
    elBtnClearResults.style.display = 'block';
    elResultsView.style.display = 'block';
    elStartView.style.display = 'none';

    const items = data.results || [];
    if (!items.length) {
      elResultsList.innerHTML = '<div class="empty-state"><h2>Ничего не найдено</h2><p>Попробуйте другой запрос или вкладку «Все».</p></div>';
      renderPagination();
      return;
    }

    if (kind === 'images') {
      elResultsList.innerHTML = '<div class="media-grid">' + items.map((img) => {
        const page = img.pageUrl || img.url;
        const title = img.pageTitle || '';
        return '<a class="media-card" href="' + escapeHtml(page) + '" target="_blank" rel="noopener">' +
          '<img src="' + escapeHtml(img.url) + '" alt="' + escapeHtml(title) + '" loading="lazy" referrerpolicy="no-referrer" />' +
          '<span class="media-caption">' + escapeHtml(title || hostOf(page)) + '</span></a>';
      }).join('') + '</div>';
    } else if (kind === 'videos') {
      elResultsList.innerHTML = items.map((v) => {
        const thumb = v.thumbnail
          ? '<a class="media-thumb" href="' + escapeHtml(v.url) + '" target="_blank" rel="noopener"><img src="' + escapeHtml(v.thumbnail) + '" alt="" loading="lazy" referrerpolicy="no-referrer" /></a>'
          : '<span class="media-thumb media-thumb-empty" aria-hidden="true">▶</span>';
        return '<div class="media-row">' + thumb +
          '<div class="media-body"><a class="media-title" href="' + escapeHtml(v.url) + '" target="_blank" rel="noopener">' +
          escapeHtml(v.pageTitle || v.title || v.url) + '</a><div class="media-sub">' +
          escapeHtml(hostOf(v.url)) + (v.type ? ' · ' + escapeHtml(v.type) : '') + '</div></div></div>';
      }).join('');
    } else {
      elResultsList.innerHTML = items.map((n) => {
        return '<div class="result"><div class="result-title"><a href="' + escapeHtml(n.url) + '" target="_blank" class="result-link">' +
          escapeHtml(n.title || n.url) + '</a></div><div class="result-site"><span class="result-domain">' +
          escapeHtml(n.source || hostOf(n.url)) + '</span></div>' +
          (n.description ? '<div class="result-snippet">' + escapeHtml(n.description) + '</div>' : '') + '</div>';
      }).join('');
    }
    renderPagination();
  }

  function appendResults(data) {
    currentTotal = data.total || 0;
    const existingIds = new Set(lastQueryResults.map(r => r.url));
    const newResults = data.results.filter(r => !existingIds.has(r.url));
    lastQueryResults = lastQueryResults.concat(newResults);

    if (newResults.length > 0) {
      elResultsList.insertAdjacentHTML('beforeend', newResults.map(r => renderResultItem(r)).join(''));
      elPagination.innerHTML = ''; // убираем полосу загрузки
    }
  }

  function renderAIAnswer(ai) {
    elAiAnswer.style.display = 'block';
    elAiAnswerText.textContent = ai.text;
    if (ai.citation?.url) {
      elAiSourceUrl.href = ai.citation.url;
      elAiSourceUrl.title = new URL(ai.citation.url).hostname;
      elAiSourceUrl.style.display = 'flex';
    } else {
      elAiSourceUrl.style.display = 'none';
    }

    if (ai.structured?.facts?.length > 0) {
      elAiFacts.style.display = 'block';
      elAiFactsList.innerHTML = ai.structured.facts.slice(0, 8).map(f => `<div class="ai-fact-item">${escapeHtml(f)}</div>`).join('');
    } else {
      elAiFacts.style.display = 'none';
    }

    if (ai.entities) {
      const chips = [];
      if (ai.entities.names?.length) ai.entities.names.forEach(n => chips.push(`<span class="entity-chip name">${escapeHtml(n)}</span>`));
      if (ai.entities.locations?.length) ai.entities.locations.forEach(n => chips.push(`<span class="entity-chip location">${escapeHtml(n)}</span>`));
      if (ai.entities.organizations?.length) ai.entities.organizations.forEach(n => chips.push(`<span class="entity-chip org">${escapeHtml(n)}</span>`));
      if (ai.entities.dates?.length) ai.entities.dates.forEach(n => chips.push(`<span class="entity-chip date">${escapeHtml(n)}</span>`));
      if (chips.length > 0) {
        elAiEntityChips.innerHTML = chips.slice(0, 14).join('');
        elAiEntities.style.display = 'block';
      } else {
        elAiEntities.style.display = 'none';
      }
    } else {
      elAiEntities.style.display = 'none';
    }
  }

  async function loadRelatedQuestions(q) {
    try {
      const res = await fetch(API + '/search/related?q=' + encodeURIComponent(q));
      const related = await res.json();
      if (Array.isArray(related) && related.length > 0) {
        renderRelatedQuestionsList(related);
      }
    } catch {}
  }

  function renderRelatedQuestionsList(questions) {
    elRelatedQuestionsList.innerHTML = questions.slice(0, 6).map(q =>
      `<a class="related-item" href="#" title="Открыть: ${escapeHtml(q)}" onclick="document.getElementById('searchInput').value='${escapeHtml(q)}';document.getElementById('searchForm').dispatchEvent(new Event('submit'));return false;">${escapeHtml(q)}</a>`
    ).join('');
    elRelatedQuestions.style.display = 'block';
  }

  function renderResultList(results) {
    if (!results || results.length === 0) {
      elResultsList.innerHTML = `
        <div class="empty-state">
          <h2>Ничего не найдено</h2>
          <p style="margin-top:12px;">Попробуйте: <a href="#" onclick="elSpellLink?.click();return false;" style="color:var(--accent);">исправление опечаток</a></p>
          <p>Или измените регион.</p>
        </div>
      `;
      return;
    }
    lastResults = results;
    elResultsList.innerHTML = results.map((r, i) => renderResultItem(r, i)).join('');
  }

  function renderResultItem(r, rankIndex) {
    const source = r.source || 'local';
    const sourceLabels = {
      'duckduckgo': 'DuckDuckGo', 'duckduckgo-instant': 'DuckDuckGo', 'duckduckgo-answer': 'DuckDuckGo',
      'duckduckgo-related': 'DuckDuckGo', 'wikipedia': 'Wikipedia', 'brave': 'Brave',
      'yandex': 'Yandex', 'yandex-api': 'Yandex API', 'seznam': 'Seznam', 'google': 'Google',
      'local': 'MIX Local',
    };
    const sourceColors = {
      'duckduckgo': '#de5833', 'duckduckgo-instant': '#de5833', 'duckduckgo-answer': '#de5833',
      'duckduckgo-related': '#de5833', 'wikipedia': '#3366cc', 'brave': '#fb542b',
      'yandex': '#ffcc00', 'yandex-api': '#e53935', 'seznam': '#ec121f', 'google': '#4285f4',
      'local': '#38bdf8',
    };

    const tags = [];
    const label = sourceLabels[source] || source;
    const color = sourceColors[source] || '#38bdf8';

    if (label && source !== 'local') tags.push(`<span class="result-tag" style="background:${color}20;color:${color};border:1px solid ${color}40;">${label}</span>`);
    if (r.domain) tags.push(`<span class="result-tag">${escapeHtml(r.domain)}</span>`);
    if (r.freshness !== undefined && r.freshness > 0) tags.push(`<span class="result-tag" title="Свежесть контента: ${Math.round(r.freshness*100)}%">Свежесть ${Math.round(r.freshness*100)}%</span>`);

    let host = '';
    let urlPath = '';
    try {
      const u = new URL(r.url);
      host = u.hostname.replace(/^www\./, '');
      urlPath = u.pathname === '/' ? '' : u.pathname + u.search;
    } catch { host = r.domain || ''; }
    const initial = (host || '?').charAt(0).toUpperCase();
    let hue = 0;
    for (let i = 0; i < host.length; i++) hue = (hue * 31 + host.charCodeAt(i)) % 360;

    return `
      <div class="result">
        <div class="result-site">
          <span class="result-fav" style="background:hsl(${hue} 55% 42%)">${escapeHtml(initial)}</span>
          <button type="button" class="result-domain" data-site="${escapeAttr(host)}" title="Искать только на этом сайте">${escapeHtml(host)}</button>
          ${urlPath ? `<span class="result-path">${escapeHtml(urlPath)}</span>` : ''}
        </div>
        <div class="result-title"><a href="${escapeHtml(r.url)}" target="_blank" class="result-link" data-rank-pos="${rankIndex || 0}">${escapeHtml(r.title)}</a></div>
        ${r.description ? `<div class="result-snippet">${escapeHtml(r.description)}</div>` : ''}
        ${tags.length ? `<div class="result-meta">${tags.join('')}</div>` : ''}
      </div>
    `;
  }

  function renderPagination() {
    const totalPages = Math.ceil(currentTotal / currentLimit);
    const currentPage = Math.floor(currentOffset / currentLimit) + 1;
    if (totalPages <= 1) { elPagination.innerHTML = ''; return; }

    let html = '';
    // Предыдущая страница
    html += `<button class="btn-page" onclick="runSearchPage(${Math.max(0, currentOffset - currentLimit)})"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg></button>`;

    const start = Math.max(0, currentPage - 2);
    const end = Math.min(totalPages, currentPage + 3);
    for (let p = start; p < end; p++) {
      html += `<button class="btn-page ${p === currentPage ? 'active' : ''}" onclick="runSearchPage(${p * currentLimit})">${p + 1}</button>`;
    }

    if (end < totalPages) html += `<span class="btn-page" style="cursor:default;">…</span>`;
    if (totalPages > 1 && end === totalPages) html += `<button class="btn-page" onclick="runSearchPage(${(totalPages-1)*currentLimit})">${totalPages}</button>`;

    // Следующая страница
    html += `<button class="btn-page" onclick="runSearchPage(${currentOffset + currentLimit})"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg></button>`;

    elPagination.innerHTML = html;
  }

  window.runSearchPage = function (offset) {
    runSearch(currentQuery, offset);
  };

  // --- Предложения ---
  function onSuggestionClick(e) {
    const item = e.target.closest('.suggestion-item');
    if (!item) return;
    elInput.value = item.textContent;
    elSuggestions.style.display = 'none';
    onSubmit(new Event('submit'));
  }

  function onSuggestionKeyDown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const active = elSuggestions.querySelector('.suggestion-item:focus');
      if (active) { active.click(); return; }
      navigateTo(elInput.value);
    }
  }

  async function onInput() {
    const q = elInput.value.trim();
    clearTimeout(suggestTimer);
    elSuggestions.style.display = 'none';
    if (!q || q.length < 2) return;

    suggestTimer = setTimeout(() => fetchSuggest(q), 250);
  }

  async function fetchSuggest(q) {
    try {
      const r = await fetch(API + '/suggest?q=' + encodeURIComponent(q) + (currentRegion ? '&region=' + currentRegion : ''));
      const suggs = await r.json();
      renderSuggestions(suggs, q);
    } catch {}
  }

  function renderSuggestions(list, q) {
    const source = (Array.isArray(list) && list.length > 0) ? list : curatedSuggestions(q);
    if (!source || source.length === 0) {
      elSuggestions.style.display = 'none';
      return;
    }
    elSuggestions.innerHTML = source.slice(0, 8).map(s =>
      `<div class="suggestion-item" tabindex="0" role="option">${escapeHtml(s)}</div>`
    ).join('');
    elSuggestions.style.display = 'block';
  }

  function moveSuggestion(dir) {
    const items = Array.from(elSuggestions.querySelectorAll('.suggestion-item'));
    if (!items.length) return;
    let idx = items.indexOf(document.activeElement);
    if (idx === -1) idx = dir === 1 ? 0 : items.length - 1;
    const next = (idx + dir + items.length) % items.length;
    items[next].focus();
  }

  elInput.addEventListener('input', onInput);

  // --- Helpers ---
  function syncMainFilterState() {
    if (elFltPeriod) mainFilters.period = elFltPeriod.value;
    if (elFltType) mainFilters.filetype = elFltType.value;
    if (elFltSite) mainFilters.site = elFltSite.value.trim();
  }

  function mainFilterParams() {
    syncMainFilterState();
    let s = '';
    if (mainFilters.period) s += '&period=' + encodeURIComponent(mainFilters.period);
    if (mainFilters.filetype) s += '&filetype=' + encodeURIComponent(mainFilters.filetype);
    if (mainFilters.site) s += '&site=' + encodeURIComponent(mainFilters.site);
    return s;
  }

  function navigateTo(input) {
    if (!input) return;
    let url = input.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      if (/^www\./i.test(url)) url = 'https://' + url;
      else if (isSearchQuery(url)) url = BASE + '/?q=' + encodeURIComponent(url) + mainFilterParams();
      else url = 'https://' + url;
    }
    if (isSearchPage(url)) {
      // Если URL содержит ?q= — перезагружаем страницу поиска
      const params = new URL(url, BASE).searchParams;
      if (params.get('q')) {
        location.href = url;
        return;
      }
    }
    window.open(url, '_blank', 'noopener');
  }

  function isSearchPage(url) {
    try {
      const u = new URL(url, BASE);
      return u.pathname.startsWith('/search') || u.pathname === '/';
    } catch { return false; }
  }

  function isSearchQuery(s) { return !s.includes('.') || s.includes(' '); }

  function escapeAttr(s) {
    return escapeHtml(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function escapeHtml(s) {
    if (s == null) return '';
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  init();
})();

// Service Worker registration (PWA offline cache) — external script для CSP script-src 'self'.
if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
