    // Глобальный объект действий с вкладками (для контекстного меню)
    window.mixTabActions = {};

    const mixApi = window.mixAPI;

    // Действия главного меню (вызываются делегированно через data-call).
    window.openIncognitoWindow = () => mixApi.newWindow({ incognito: true });
    window.openTorWindow = async () => {
      try {
        if (!config.torEnabled) await toggleTor();
        if (config.torEnabled) mixApi.newWindow({ incognito: true, tor: true });
      } catch (e2) { /* ignore */ }
    };
    window.mixOpenSettings = () => {
      try {
        renderConfig();
        if (elSettingsSearch) elSettingsSearch.value = '';
        filterSettingsByQuery('');
        elModal.classList.add('open');
        resetSettingsNav();
      } catch (e2) { /* ignore */ }
    };
    window.mixToggleBookmarksBar = async () => {
      config.showBookmarksBar = !(config.showBookmarksBar === true);
      try { await mixApi.setConfig({ showBookmarksBar: !!config.showBookmarksBar }); } catch (e2) { /* ignore */ }
      loadBookmarksBar();
    };
    window.mixToggleVerticalTabs = async () => {
      config.verticalTabs = !(config.verticalTabs === true);
      try { await mixApi.setConfig({ verticalTabs: !!config.verticalTabs }); } catch (e2) { /* ignore */ }
      applyShellLayout(config.verticalTabs);
      applyDockPanels(config.dockPanels);
      applySidebar(config.showSidebar);
    };
    window.mixToggleTheme = async () => {
      const next = config.theme === 'light' ? 'dark' : 'light';
      config.theme = next;
      applyShellTheme(next);
      try { await mixApi.setConfig({ theme: next }); } catch (e2) { /* ignore */ }
    };
    window.mixZoomIn = () => zoomTab(ZOOM_STEP);
    window.mixZoomOut = () => zoomTab(-ZOOM_STEP);
    window.mixZoomReset = () => resetZoom();
    window.mixShotArea = () => onShot(true);
    window.mixSaveWorkspace = async () => {
      const name = await askFolderName('Название рабочего пространства:');
      if (!name) return;
      await saveWorkspace(name);
      renderMenuWorkspaces();
    };

    // CSP: единый делегированный обработчик вместо inline onclick.
    // capture=true — срабатывает раньше обработчиков, закрывающих меню.
    document.addEventListener('click', (e) => {
      const el = e.target.closest && e.target.closest('[data-taba], [data-mixapi], [data-call]');
      if (!el) return;
      const taba = el.getAttribute('data-taba');
      const api = el.getAttribute('data-mixapi');
      const call = el.getAttribute('data-call');
      try {
        if (taba && window.mixTabActions && typeof window.mixTabActions[taba] === 'function') window.mixTabActions[taba]();
        else if (api && window.mixAPI && typeof window.mixAPI[api] === 'function') window.mixAPI[api]();
        else if (call && typeof window[call] === 'function') window[call]();
      } catch (e2) { /* ignore */ }
    }, true);

    // Элементы DOM
    let elAddress = document.getElementById('address');
    const elAddressClear = document.getElementById('addressClear');
    const elChip = document.getElementById('chipSecurity');
    const elBtnBack = document.getElementById('btnBack');
    const elBtnForward = document.getElementById('btnForward');
    const elBtnReload = document.getElementById('btnReload');
    const elBtnGo = document.getElementById('btnGo');
    const elBtnTor = document.getElementById('btnTor');
    const elBtnSettings = document.getElementById('btnSettings');
    const elTabsBar = document.getElementById('tabsBar');
    const elWrap = document.getElementById('webviewWrap');
    const elWvMenu = document.getElementById('wvMenu');
    const elHistMenu = document.getElementById('histMenu');
    const elOnboardBackdrop = document.getElementById('onboardBackdrop');
    const elOnboardStart = document.getElementById('btnOnboardStart');
    const elOnboardSkip = document.getElementById('btnOnboardSkip');
    const elEmpty = elWrap.querySelector('.empty');
    const elEmptyTitle = elEmpty ? elEmpty.querySelector('h2') : null;
    const elEmptyText = elEmpty ? elEmpty.querySelector('p') : null;
    const EMPTY_DEFAULTS = {
      title: elEmptyTitle ? elEmptyTitle.textContent : '',
      text: elEmptyText ? elEmptyText.textContent : '',
    };

    // Ошибки рендерера уходят в лог main-процесса (userData/logs в проде).
    window.addEventListener('error', (e) => {
      try { mixApi.logError({ message: e.message, source: e.filename, line: e.lineno, stack: e.error && e.error.stack }); } catch (e2) { /* ignore */ }
    });
    window.addEventListener('unhandledrejection', (e) => {
      try {
        const r = e.reason;
        mixApi.logError({ message: r && r.message ? r.message : String(r), stack: r && r.stack });
      } catch (e2) { /* ignore */ }
    });
    const elDotTor = document.getElementById('dotTor');
    const elTxtTor = document.getElementById('txtTor');
    const elDotAd = document.getElementById('dotAd');
    const elDotTrack = document.getElementById('dotTrack');
    const elTxtUrl = document.getElementById('txtUrl');
    const elBookmarkStar = document.getElementById('bookmarkStar');
    const elBtnOpenHome = document.getElementById('btnOpenHome');
    const elModal = document.getElementById('modalSettings');
    const elTabContextMenu = document.getElementById('tabContextMenu');
    const elAutocomplete = document.getElementById('addressAutocomplete');
    const elCfgRestoreSession = document.getElementById('cfgRestoreSession');
    const elCfgMemorySaver = document.getElementById('cfgMemorySaver');
    const elCfgMemoryLimitMB = document.getElementById('cfgMemoryLimitMB');
    const elCfgMemoryAggressive = document.getElementById('cfgMemoryAggressive');
    const elCfgTheme = document.getElementById('cfgTheme');
    const elCfgLang = document.getElementById('cfgLang');
    const elBtnLangPacksOpen = document.getElementById('btnLangPacksOpen');
    const elCfgVerticalTabs = document.getElementById('cfgVerticalTabs');

    const elCfgDockPanels = document.getElementById('cfgDockPanels');
    const elCfgShowSidebar = document.getElementById('cfgShowSidebar');
    const elCfgClearOnExit = document.getElementById('cfgClearOnExit');
    const elCfgForgetOnLeave = document.getElementById('cfgForgetOnLeave');
    const elCfgCoeCookies = document.getElementById('cfgCoeCookies');
    const elCfgCoeCache = document.getElementById('cfgCoeCache');
    const elCfgCoeSiteData = document.getElementById('cfgCoeSiteData');
    const elCfgCoeHistory = document.getElementById('cfgCoeHistory');
    const elCfgCoeSearchHistory = document.getElementById('cfgCoeSearchHistory');
    const elCfgCoeSession = document.getElementById('cfgCoeSession');
    const elCfgProxyMode = document.getElementById('cfgProxyMode');
    const elCfgProxyProto = document.getElementById('cfgProxyProto');
    const elCfgProxyHost = document.getElementById('cfgProxyHost');
    const elCfgProxyPort = document.getElementById('cfgProxyPort');
    const elCfgProxyBypass = document.getElementById('cfgProxyBypass');
    const elCfgProxyUser = document.getElementById('cfgProxyUser');
    const elCfgProxyPass = document.getElementById('cfgProxyPass');
    const elCfgProxyPassClear = document.getElementById('cfgProxyPassClear');
    const elCfgPrivacyProfile = document.getElementById('cfgPrivacyProfile');
    const elCfgReferrerPolicy = document.getElementById('cfgReferrerPolicy');
    const elCfgFingerprintProtection = document.getElementById('cfgFingerprintProtection');
    const elCfgDownloadDir = document.getElementById('cfgDownloadDir');
    const elCfgAskDownloadPath = document.getElementById('cfgAskDownloadPath');
    const elBtnCheckBreaches = document.getElementById('btnCheckBreaches');
    const elBreachReport = document.getElementById('breachReport');
    const elBtnExportSettings = document.getElementById('btnExportSettings');
    const elBtnResetSettings = document.getElementById('btnResetSettings');
    const elNetPrivacyStatus = document.getElementById('netPrivacyStatus');
    const elBtnCheckNetPrivacy = document.getElementById('btnCheckNetPrivacy');

    async function refreshNetPrivacy() {
      if (!elNetPrivacyStatus) return;
      let st = null;
      try { st = await mixApi.torStatus(); } catch (e2) { st = null; }
      let passkey = false;
      try {
        passkey = !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
      } catch { passkey = false; }
      const isEn = config.lang === 'en';
      const doh = config.dnsOverHttps || 'none';
      if (isEn) {
        const tor = st && st.available ? (st.enabled ? 'on' : 'available, off') : 'unavailable';
        elNetPrivacyStatus.textContent = 'Tor: ' + tor + ' · DNS: ' + (doh === 'none' ? 'system' : doh)
          + ' · WebRTC: public interface only · Passkeys: ' + (passkey ? 'yes' : 'no');
      } else {
        const dohNames = { none: 'системный DNS', cloudflare: 'Cloudflare DoH', google: 'Google DoH', firefox: 'Mozilla DoH' };
        const tor = st && st.available ? (st.enabled ? 'включён' : 'доступен, выключен') : 'недоступен';
        elNetPrivacyStatus.textContent = 'Tor: ' + tor + ' · DNS: ' + (dohNames[doh] || doh)
          + ' · WebRTC: только публичный интерфейс · Passkeys: ' + (passkey ? 'да' : 'нет');
      }
    }
    if (elBtnCheckNetPrivacy) elBtnCheckNetPrivacy.addEventListener('click', refreshNetPrivacy);
    const elCfgSearchSuggest = document.getElementById('cfgSearchSuggest');
    const elCfgDefaultSearchEngine = document.getElementById('cfgDefaultSearchEngine');
    const elCfgCustomEngineName = document.getElementById('cfgCustomEngineName');
    const elCfgCustomEngineTemplate = document.getElementById('cfgCustomEngineTemplate');
    const elBtnAddSearchEngine = document.getElementById('btnAddSearchEngine');
    const elCustomEnginesList = document.getElementById('customEnginesList');
    const elCfgAiEndpoint = document.getElementById('cfgAiEndpoint');
    const elCfgAiKey = document.getElementById('cfgAiKey');
    const elCfgAiModel = document.getElementById('cfgAiModel');
    const elCfgStripTracking = document.getElementById('cfgStripTracking');
    const elCfgBlock3pCookies = document.getElementById('cfgBlock3pCookies');
    const elCfgHttpsInterstitial = document.getElementById('cfgHttpsInterstitial');
    const elCfgSpoofUA = document.getElementById('cfgSpoofUA');
    const elCfgOauthCompat = document.getElementById('cfgOauthCompat');
    const elCfgUserFilters = document.getElementById('cfgUserFilters');
    const elCfgContainersList = document.getElementById('cfgContainersList');
    const elCfgContainerName = document.getElementById('cfgContainerName');
    const elCfgContainerColor = document.getElementById('cfgContainerColor');
    const elBtnAddContainer = document.getElementById('btnAddContainer');
    let containersDraft = [];
    const elCfgTranslateEndpoint = document.getElementById('cfgTranslateEndpoint');
    const elCfgTranslateKey = document.getElementById('cfgTranslateKey');
    const elCfgTranslateTarget = document.getElementById('cfgTranslateTarget');
    const elCfgTranslatePublicFallback = document.getElementById('cfgTranslatePublicFallback');
    const elCfgSyncDir = document.getElementById('cfgSyncDir');
    const elCfgWebdavUrl = document.getElementById('cfgWebdavUrl');
    const elCfgWebdavUser = document.getElementById('cfgWebdavUser');
    const elCfgWebdavPass = document.getElementById('cfgWebdavPass');
    const elBtnWebdavUpload = document.getElementById('btnWebdavUpload');
    const elBtnWebdavDownload = document.getElementById('btnWebdavDownload');
    const elBtnAutoSyncNow = document.getElementById('btnAutoSyncNow');
    const elCfgAutoSync = document.getElementById('cfgAutoSync');
    const elCfgAutoSyncInterval = document.getElementById('cfgAutoSyncInterval');
    const elCfgSyncPassphrase = document.getElementById('cfgSyncPassphrase');
    const elCfgNewTabMode = document.getElementById('cfgNewTabMode');
    const elCfgCrashUrl = document.getElementById('cfgCrashUrl');
    const elBtnCrashRefresh = document.getElementById('btnCrashRefresh');
    const elBtnCrashOpen = document.getElementById('btnCrashOpen');
    const elBtnCrashClear = document.getElementById('btnCrashClear');
    const elCrashList = document.getElementById('crashList');

    async function loadCrashReports() {
      if (!elCrashList) return;
      let list = [];
      try { list = await mixApi.crashReportsList(); } catch { list = []; }
      elCrashList.textContent = '';
      if (!Array.isArray(list) || !list.length) {
        elCrashList.textContent = 'Падений не зафиксировано';
        return;
      }
      for (const c of list.slice(0, 10)) {
        const row = document.createElement('div');
        row.className = 'crash-row';
        row.textContent = (c.at || '') + ' · ' + (c.kind || '?')
          + (c.reason ? ' · ' + c.reason : '')
          + (c.exitCode !== null && c.exitCode !== undefined ? ' (' + c.exitCode + ')' : '');
        elCrashList.appendChild(row);
      }
    }
    if (elBtnCrashRefresh) elBtnCrashRefresh.addEventListener('click', loadCrashReports);
    if (elBtnCrashOpen) elBtnCrashOpen.addEventListener('click', async () => { try { await mixApi.crashReportsOpen(); } catch (e2) { /* ignore */ } });
    if (elBtnCrashClear) {
      elBtnCrashClear.addEventListener('click', async () => {
        try { await mixApi.crashReportsClear(); } catch (e2) { /* ignore */ }
        loadCrashReports();
      });
    }
    const elSettingsNav = document.getElementById('settingsNav');
    const elSettingsBody = document.getElementById('settingsBody');
    const elBtnCloseSettingsTop = document.getElementById('btnCloseSettingsTop');

    // Навигация по разделам настроек (страница с боковым меню).
    if (elBtnCloseSettingsTop) {
      elBtnCloseSettingsTop.addEventListener('click', () => {
        elModal.classList.remove('open');
        if (elBtnSettings) elBtnSettings.focus();
      });
    }
    if (elSettingsNav) {
      elSettingsNav.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-settings-target]');
        if (!btn) return;
        const target = document.getElementById(btn.getAttribute('data-settings-target'));
        if (!target) return;
        try { target.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e2) { target.scrollIntoView(); }
      });
    }
    if (elSettingsBody) {
      let navRaf = 0;
      elSettingsBody.addEventListener('scroll', () => {
        if (navRaf) return;
        navRaf = requestAnimationFrame(() => { navRaf = 0; updateSettingsNavActive(); });
      });
    }
    const elBtnSyncChoose = document.getElementById('btnSyncChoose');
    const elBtnSyncExport = document.getElementById('btnSyncExport');
    const elBtnSyncImport = document.getElementById('btnSyncImport');
    const elSyncStatus = document.getElementById('syncStatus');

    if (elBtnSyncChoose) {
      elBtnSyncChoose.addEventListener('click', async () => {
        try {
          const r = await mixApi.syncChooseDir();
          if (r && r.ok && elCfgSyncDir) elCfgSyncDir.value = r.dir;
        } catch (e2) { /* ignore */ }
      });
    }
    async function syncSaveSettings() {
      const cfg = { syncDir: ((elCfgSyncDir && elCfgSyncDir.value) || '').trim() };
      if (elCfgWebdavUrl) cfg.webdavUrl = elCfgWebdavUrl.value.trim();
      if (elCfgWebdavUser) cfg.webdavUser = elCfgWebdavUser.value.trim();
      if (elCfgWebdavPass && elCfgWebdavPass.value) cfg.webdavPassword = elCfgWebdavPass.value;
      try {
        await mixApi.setConfig(cfg);
        if (elCfgWebdavPass) elCfgWebdavPass.value = '';
      } catch (e2) { /* ignore */ }
    }

    async function webdavAction(kind) {
      const pass = await askFolderName('Пароль шифрования синхронизации (пусто — без шифрования):', 'password');
      if (pass === null) return;
      await syncSaveSettings();
      let r = null;
      try {
        r = kind === 'upload' ? await mixApi.webdavUpload(pass) : await mixApi.webdavDownload(pass);
      } catch (e2) { r = { ok: false, error: e2 && e2.message }; }
      if (!r || !r.ok) {
        const errText = r && r.error === 'passphrase-required' ? 'файл зашифрован — нужен пароль'
          : r && r.error === 'bad-passphrase' ? 'неверный пароль'
            : r && r.error === 'no-url' ? 'укажите WebDAV URL'
              : ((r && r.error) || '?');
        if (elSyncStatus) elSyncStatus.textContent = '❌ ' + errText;
        return;
      }
      if (kind === 'upload') {
        if (elSyncStatus) elSyncStatus.textContent = '✅ Загружено: ' + r.url + (r.encrypted ? ' (зашифровано)' : '');
        return;
      }
      if (elSyncStatus) {
        elSyncStatus.textContent = `✅ Закладки: ${r.added.bookmarks}, история: ${r.added.history}, поиск: ${r.added.searchHistory}. Перезапустите браузер для полного применения.`;
      }
      try {
        config = await mixApi.getConfig();
        applyShellTheme(config.theme);
        applyUiLang(config.lang);
        renderConfig();
        loadBookmarksBar();
      } catch (e2) { /* ignore */ }
    }
    if (elBtnWebdavUpload) elBtnWebdavUpload.addEventListener('click', () => webdavAction('upload'));
    if (elBtnWebdavDownload) elBtnWebdavDownload.addEventListener('click', () => webdavAction('download'));

    // Фоновая синхронизация: ручной запуск и статус (от main / по событию).
    function renderSyncStatus(st) {
      if (!elSyncStatus || !st) return;
      if (st.ok === null || st.ok === undefined) return;
      if (st.ok) {
        const a = st.added || {};
        elSyncStatus.textContent = '✅ Синхронизация: закладки +' + (a.bookmarks || 0) + ', история +' + (a.history || 0)
          + ', поиск +' + (a.searchHistory || 0) + (st.encrypted ? ' (зашифровано)' : '');
      } else {
        const map = { 'no-url': 'укажите WebDAV URL', 'passphrase-required': 'файл зашифрован — задайте пароль синхронизации', 'bad-passphrase': 'неверный пароль синхронизации', busy: 'синхронизация уже идёт' };
        elSyncStatus.textContent = '❌ ' + (map[st.error] || st.error || 'ошибка');
      }
    }
    if (elBtnAutoSyncNow) {
      elBtnAutoSyncNow.addEventListener('click', async () => {
        await syncSaveSettings();
        if (elSyncStatus) elSyncStatus.textContent = 'Синхронизация…';
        let st = null;
        try { st = await mixApi.autoSyncNow(); } catch (e2) { st = { ok: false, error: e2 && e2.message }; }
        renderSyncStatus(st);
        try { config = await mixApi.getConfig(); } catch (e2) { /* ignore */ }
      });
    }
    if (mixApi.onSyncStatus) mixApi.onSyncStatus((st) => renderSyncStatus(st));
    if (elBtnSyncExport) {
      elBtnSyncExport.addEventListener('click', async () => {
        const pass = await askFolderName('Пароль шифрования синхронизации (пусто — без шифрования):', 'password');
        if (pass === null) return;
        await syncSaveSettings();
        let r = null;
        try { r = await mixApi.syncExport(pass); } catch (e2) { r = { ok: false, error: e2 && e2.message }; }
        if (elSyncStatus) elSyncStatus.textContent = r && r.ok ? ('✅ ' + r.path + (r.encrypted ? ' (зашифровано)' : '')) : ('❌ ' + ((r && r.error) || '?'));
      });
    }
    if (elBtnSyncImport) {
      elBtnSyncImport.addEventListener('click', async () => {
        const pass = await askFolderName('Пароль синхронизации (если файл зашифрован):', 'password');
        if (pass === null) return;
        await syncSaveSettings();
        let r = null;
        try { r = await mixApi.syncImport(pass); } catch (e2) { r = { ok: false, error: e2 && e2.message }; }
        if (!r || !r.ok) {
          const errText = r && r.error === 'passphrase-required' ? 'файл зашифрован — нужен пароль'
            : r && r.error === 'bad-passphrase' ? 'неверный пароль'
              : ((r && r.error) || '?');
          if (elSyncStatus) elSyncStatus.textContent = r && r.canceled ? '' : ('❌ ' + errText);
          return;
        }
        if (elSyncStatus) {
          elSyncStatus.textContent = `✅ Закладки: ${r.added.bookmarks}, история: ${r.added.history}, поиск: ${r.added.searchHistory}. Перезапустите браузер для полного применения.`;
        }
        try {
          config = await mixApi.getConfig();
          applyShellTheme(config.theme);
          applyUiLang(config.lang);
          renderConfig();
          loadBookmarksBar();
        } catch (e2) { /* ignore */ }
      });
    }
    const elBtnChooseDownloadDir = document.getElementById('btnChooseDownloadDir');
    const elVtabsResizer = document.getElementById('vtabsResizer');
    const elTabPreview = document.getElementById('tabPreview');
    const elBtnShields = document.getElementById('btnShields');
    const elShieldsCount = document.getElementById('shieldsCount');
    const elShieldsPanel = document.getElementById('shieldsPanel');
    const elShieldsOrigin = document.getElementById('shieldsOrigin');
    const elShieldsCounts = document.getElementById('shieldsCounts');
    const elShieldsHosts = document.getElementById('shieldsHosts');
    const elShAdBlock = document.getElementById('shAdBlock');
    const elShTrackerBlock = document.getElementById('shTrackerBlock');
    const elShScripts = document.getElementById('shScripts');
    const elShFingerprint = document.getElementById('shFingerprint');
    const elShHttpsUpgrade = document.getElementById('shHttpsUpgrade');
    const elShAggressive = document.getElementById('shAggressive');
    const elShForget = document.getElementById('shForget');
    const elShCookieMode = document.getElementById('shCookieMode');
    const elShieldsPickElement = document.getElementById('shieldsPickElement');
    const elShieldsReset = document.getElementById('shieldsReset');
    const elShieldsUpdateLists = document.getElementById('shieldsUpdateLists');
    const elShieldsStatus = document.getElementById('shieldsStatus');
    const elAnCards = document.getElementById('anCards');
    const elAnTop = document.getElementById('anTop');
    const elAnEmpty = document.getElementById('anEmpty');
    const elBtnAnalyticsRefresh = document.getElementById('btnAnalyticsRefresh');
    const elTaskManagerModal = document.getElementById('taskManagerModal');
    const elTmSummary = document.getElementById('tmSummary');
    const elTmList = document.getElementById('tmList');
    const elTmClose = document.getElementById('tmClose');
    const elSplitResizer = document.getElementById('splitResizer');
    const elBtnAppMenu = document.getElementById('btnAppMenu');
    const elAppMenu = document.getElementById('appMenu');
    const elAppMenuBackdrop = document.getElementById('appMenuBackdrop');

    if (elBtnLangPacksOpen) {
      elBtnLangPacksOpen.addEventListener('click', async () => {
        try {
          const r = await mixApi.langPacksOpen();
          if (r && r.ok) showShotToast('Папка языковых пакетов открыта');
        } catch (e2) { /* ignore */ }
      });
    }

    if (elBtnChooseDownloadDir) {
      elBtnChooseDownloadDir.addEventListener('click', async () => {
        try {
          const r = await mixApi.chooseDownloadDir();
          if (r && r.ok && elCfgDownloadDir) elCfgDownloadDir.value = r.path;
        } catch (e2) { /* ignore */ }
      });
    }

    if (elBtnExportSettings) {
      elBtnExportSettings.addEventListener('click', async () => {
        try {
          const r = await mixApi.configExport();
          if (r && r.ok) showShotToast('✅ Настройки экспортированы', r.path || '');
        } catch (e2) { /* ignore */ }
      });
    }
    if (elBtnResetSettings) {
      elBtnResetSettings.addEventListener('click', async () => {
        try {
          const r = await mixApi.configReset();
          if (!r || !r.ok) return;
          config = await mixApi.getConfig();
          applyShellTheme(config.theme);
          applyUiLang(config.lang);
          applyShellLayout(config.verticalTabs);
      applyDockPanels(config.dockPanels);
          applySidebar(config.showSidebar);
          renderConfig();
          updateStatusIndicators();
          startMemorySaver();
          loadBookmarksBar();
          showShotToast('✅ Настройки сброшены', 'Перезапуск не требуется');
        } catch (e2) { /* ignore */ }
      });
    }
    if (elBtnCheckBreaches) {
      elBtnCheckBreaches.addEventListener('click', async () => {
        if (elBreachReport) elBreachReport.textContent = 'Проверка…';
        try {
          const r = await mixApi.passwordBreachCheck();
          if (!r || !r.ok) {
            if (elBreachReport) elBreachReport.textContent = 'Проверка недоступна: ' + ((r && r.error) || '?');
            return;
          }
          if (!r.findings.length) {
            if (elBreachReport) elBreachReport.textContent = '✅ Утечек не найдено (проверено: ' + r.checked + ')';
            return;
          }
          if (elBreachReport) {
            elBreachReport.textContent = '⚠️ Утечки: ' + r.findings.map((f) => f.origin + ' (' + f.count + ')').slice(0, 5).join(', ');
          }
        } catch (e2) {
          if (elBreachReport) elBreachReport.textContent = 'Ошибка проверки';
        }
      });
    }

    // --- Ширина вертикального сайдбара (перетаскивание за край) ---
    const VTABS_WIDTH_KEY = 'mix.vtabs.width';
    let vtabsWidth = 224;
    try {
      const savedW = parseInt(localStorage.getItem(VTABS_WIDTH_KEY) || '224', 10);
      if (savedW >= 160 && savedW <= 420) vtabsWidth = savedW;
    } catch { /* ignore */ }
    function applyVtabsWidth(w) {
      vtabsWidth = Math.min(420, Math.max(160, Math.round(w) || 224));
      try { shellEl.style.setProperty('--vtabs-width', vtabsWidth + 'px'); } catch (e2) { /* ignore */ }
      try { localStorage.setItem(VTABS_WIDTH_KEY, String(vtabsWidth)); } catch (e2) { /* ignore */ }
    }
    applyVtabsWidth(vtabsWidth);
    if (elVtabsResizer) {
      elVtabsResizer.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const startX = e.clientX;
        const startW = vtabsWidth;
        const move = (ev) => applyVtabsWidth(startW + ev.clientX - startX);
        const up = () => {
          document.removeEventListener('mousemove', move);
          document.removeEventListener('mouseup', up);
          document.body.style.cursor = '';
          document.body.style.userSelect = '';
        };
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', up);
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
      });
      elVtabsResizer.addEventListener('dblclick', () => applyVtabsWidth(224));
    }

    // Перетаскиваемый разделитель split-view.
    if (elSplitResizer) {
      elSplitResizer.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        elSplitResizer.classList.add('dragging');
        const rect = elWrap.getBoundingClientRect();
        const move = (ev) => {
          splitRatio = Math.min(0.85, Math.max(0.15, (ev.clientX - rect.left) / rect.width));
          layoutWebviews();
        };
        const up = () => {
          document.removeEventListener('mousemove', move);
          document.removeEventListener('mouseup', up);
          elSplitResizer.classList.remove('dragging');
          document.body.style.cursor = '';
          document.body.style.userSelect = '';
        };
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', up);
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
      });
      elSplitResizer.addEventListener('dblclick', () => { splitRatio = 0.5; layoutWebviews(); });
    }
    const elCfgDomainUrl = document.getElementById('cfgDomainUrl');
    const elCfgZenMode = document.getElementById('cfgZenMode');
    const elCfgDnsDoH = document.getElementById('cfgDnsDoH');
    const elZenBar = document.getElementById('zenBar');
    const elZenToggle = document.getElementById('zenToggle');
    const elZenAddress = document.getElementById('zenAddress');
    const shellEl = document.querySelector('.shell');
    const elFindPanel = document.getElementById('findPanel');
    const elFindInput = document.getElementById('findInput');
    const elFindCount = document.getElementById('findCount');
    const elFindPrev = document.getElementById('findPrev');
    const elFindNext = document.getElementById('findNext');
    const elFindClose = document.getElementById('findClose');
    const elFindCaseBtn = document.getElementById('findCaseBtn');
    const elBtnShot = document.getElementById('btnShot');
    const elBtnShotArea = document.getElementById('btnShotArea');
    const elShotEditorModal = document.getElementById('shotEditorModal');
    const elSeCanvas = document.getElementById('seCanvas');
    const elSeColor = document.getElementById('seColor');
    const elSeUndo = document.getElementById('seUndo');
    const elSeCopy = document.getElementById('seCopy');
    const elSeSave = document.getElementById('seSave');
    const elSeCancel = document.getElementById('seCancel');
    const elShotToast = document.getElementById('shotToast');
    const elIeStatus = document.getElementById('ieStatus');
    const elShortcutsPanel = document.getElementById('shortcutsPanel');
    const elBtnPrint = document.getElementById('btnPrint');
    const elBtnNewWindow = document.getElementById('btnNewWindow');
    const elBtnUserDataSearch = document.getElementById('btnUserDataSearch');
    const elUdsModal = document.getElementById('userDataSearchModal');
    const elUdsInput = document.getElementById('udsInput');
    const elUdsResults = document.getElementById('udsResults');
    const elBtnCompressData = document.getElementById('btnCompressData');
    const elBtnNewsFeed = document.getElementById('btnNewsFeed');
    const elNewsModal = document.getElementById('newsFeedModal');
    const elNewsList = document.getElementById('newsList');
    const elBtnReader = document.getElementById('btnReader');
    const elBtnZoom = document.getElementById('btnZoom');
    const elZoomPopover = document.getElementById('zoomPopover');
    const elZoomMinus = document.getElementById('zoomMinus');
    const elZoomPlus = document.getElementById('zoomPlus');
    const elZoomPct = document.getElementById('zoomPct');
    const elZoomSlider = document.getElementById('zoomSlider');
    const elZoomReset = document.getElementById('zoomReset');
    const elSecurityViewerModal = document.getElementById('securityViewerModal');
    const elCertHost = document.getElementById('certHost');
    const elCertProtocol = document.getElementById('certProtocol');
    const elCertTor = document.getElementById('certTor');
    const elCertSubject = document.getElementById('certSubject');
    const elCertIssuer = document.getElementById('certIssuer');
    const elCertSerial = document.getElementById('certSerial');
    const elCertNotBefore = document.getElementById('certNotBefore');
    const elCertNotAfter = document.getElementById('certNotAfter');
    const elCertSan = document.getElementById('certSan');
    const elCertUrl = document.getElementById('certUrl');
    const elSitePermissionsList = document.getElementById('sitePermissionsList');
    const elBtnClearSiteData = document.getElementById('btnClearSiteData');
    const elBtnRevokeSitePermissions = document.getElementById('btnRevokeSitePermissions');
    const elBtnClearData = document.getElementById('btnClearData');
    const elClearDataPanel = document.getElementById('clearDataPanel');
    const elCloseClearData = document.getElementById('btnCloseClearData');
    const elDoClearData = document.getElementById('btnDoClearData');
    const elCancelClearData = document.getElementById('btnCancelClearData');
    const elCdStatus = document.getElementById('cdStatus');
    const elCdTabs = document.getElementById('cdTabs');
    const elCdHistory = document.getElementById('cdHistory');
    const elCdCookies = document.getElementById('cdCookies');
    const elCdPasswords = document.getElementById('cdPasswords');
    const elCdSession = document.getElementById('cdSession');
    const elCdBookmarks = document.getElementById('cdBookmarks');
    const elCdDownloads = document.getElementById('cdDownloads');
    const elCdSearchHistory = document.getElementById('cdSearchHistory');
    const elIeExtStatus = document.getElementById('ieExtStatus');
    const elIeBtnAddExtension = document.getElementById('ieBtnAddExtension');
    const elIeCwsId = document.getElementById('ieCwsId');
    const elIeBtnDownloadCws = document.getElementById('ieBtnDownloadCws');
    const elIeBtnUpdateExtensions = document.getElementById('ieBtnUpdateExtensions');
    const elCfgExtensionsAutoUpdate = document.getElementById('cfgExtensionsAutoUpdate');
    const elCfgPasswordAutofill = document.getElementById('cfgPasswordAutofill');
    const elIeExtensionsList = document.getElementById('ieExtensionsList');
    const elBtnShortcuts = document.getElementById('btnShortcuts');
    const elCloseShortcuts = document.getElementById('btnCloseShortcuts');
    const elBtnFindInPage = document.getElementById('btnFindInPage');
    // (локальные прикрепления убраны)
    const elSettingsFooter = document.getElementById('settingsFooter');
    const elSettingsSearch = document.getElementById('settingsSearch');

    // Переменные состояния
    let tabs = [];
    let activeTabId = null;
    let splitTabId = null;
    let splitRatio = 0.5;
    let config = {};
    let platform = 'desktop';
    let contextMenuTabId = null;
    let dragSource = null;
    let dragOverIndex = -1;
    let pinnedOnlyMode = false;
    let SEARCH_SERVER = 'https://suruuk.ru';
    // (не используется; поисковый сервер определяется в config.searchServerUrl)

    // --- Скриншоты ---
    function showShotToast(title, path) {
      elShotToast.textContent = '';
      const titleEl = document.createElement('div');
      titleEl.className = 'tt-title';
      titleEl.textContent = title;
      elShotToast.appendChild(titleEl);
      if (path) {
        const pathEl = document.createElement('div');
        pathEl.className = 'tt-path';
        pathEl.textContent = path;
        elShotToast.appendChild(pathEl);
      }
      const closeEl = document.createElement('button');
      closeEl.type = 'button';
      closeEl.className = 'toast-close';
      closeEl.textContent = '×';
      closeEl.addEventListener('click', () => elShotToast.classList.remove('show'));
      elShotToast.appendChild(closeEl);
      elShotToast.classList.add('show');
      setTimeout(() => elShotToast.classList.remove('show'), 3200);
    }
    // Полный кадр вкладки как data: URL (для редактора; без уменьшения).
    async function captureActiveTabDataUrl(rect) {
      return captureTabDataUrl(curTab(), rect);
    }
    async function captureTabDataUrl(t, rect) {
      if (!t || !t.webview) return '';
      const wv = t.webview;
      const wcvId = wv.dataset && wv.dataset.wcvId;
      if (wcvId && mixApi.wcv && mixApi.wcv.capture) {
        const r = await mixApi.wcv.capture(wcvId, rect || null, 0);
        return r && r.dataUrl ? r.dataUrl : '';
      }
      if (typeof wv.capturePage === 'function') {
        const img = await wv.capturePage(rect);
        return img && typeof img.toDataURL === 'function' ? img.toDataURL() : '';
      }
      return '';
    }
    function onShot(area) {
      const t = activeTabId ? tabs.find((x) => x.id === activeTabId) : null;
      const wv = t && t.webview;
      if (!wv) { showShotToast('❌ Нет активной вкладки'); return; }
      let rect;
      if (area) {
        const r = wv.getBoundingClientRect();
        if (r.width > 10 && r.height > 10) {
          rect = { x: 0, y: 0, width: Math.max(1, Math.round(r.width)), height: Math.max(1, Math.round(r.height)) };
        }
      }
      captureActiveTabDataUrl(rect)
        .then((dataUrl) => {
          if (!dataUrl) { showShotToast('❌ Не удалось сделать скриншот'); return; }
          openShotEditor(dataUrl);
        })
        .catch((e) => showShotToast('❌ ' + ((e && e.message) || 'Ошибка скриншота')));
    }

    // --- Редактор скриншотов: обрезка + пометки (прямоугольник, стрелка, текст) ---
    // Геометрия — общий модуль scripts/shot-editor.js (загружен до app.js).
    const shotGeom = window.MIX_SHOT_GEOM || {};
    const normalizeShotRect = shotGeom.normalizeRect || ((a, b) => ({
      x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y),
    }));
    const clampShotRect = shotGeom.clampRect || ((r) => r);
    const arrowShotGeometry = shotGeom.arrowGeometry || (() => ({
      line: { x1: 0, y1: 0, x2: 0, y2: 0 },
      head: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }],
    }));
    let seTool = 'rect';
    let seShapes = [];
    let seBase = null; // Image или canvas с текущим изображением
    let seHistory = [];
    let seDrag = null;
    function seRedraw() {
      if (!elSeCanvas || !seBase) return;
      const ctx = elSeCanvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, elSeCanvas.width, elSeCanvas.height);
      ctx.drawImage(seBase, 0, 0);
      for (const s of seShapes) drawShotShape(ctx, s, false);
      if (seDrag) drawShotShape(ctx, shotPreviewShape(seDrag), true);
    }
    function shotPreviewShape(d) {
      const a = { x: d.x1, y: d.y1 };
      const b = { x: d.x2, y: d.y2 };
      if (seTool === 'crop') return { tool: 'crop', rect: clampShotRect(normalizeShotRect(a, b), elSeCanvas.width, elSeCanvas.height) };
      return { tool: seTool, a, b, color: elSeColor ? elSeColor.value : '#f43f5e' };
    }
    function drawShotShape(ctx, s, preview) {
      ctx.save();
      ctx.lineWidth = 3;
      ctx.strokeStyle = s.color || '#f43f5e';
      ctx.fillStyle = s.color || '#f43f5e';
      if (preview) ctx.setLineDash([6, 4]);
      if (s.tool === 'rect') {
        const r = normalizeShotRect(s.a, s.b);
        ctx.strokeRect(r.x, r.y, r.w, r.h);
      } else if (s.tool === 'arrow') {
        const g = arrowShotGeometry(s.a, s.b);
        ctx.beginPath();
        ctx.moveTo(g.line.x1, g.line.y1);
        ctx.lineTo(g.line.x2, g.line.y2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(g.head[0].x, g.head[0].y);
        ctx.lineTo(g.head[1].x, g.head[1].y);
        ctx.lineTo(g.head[2].x, g.head[2].y);
        ctx.closePath();
        ctx.fill();
      } else if (s.tool === 'text') {
        ctx.font = '18px sans-serif';
        ctx.fillText(s.text || '', s.a.x, s.a.y);
      } else if (s.tool === 'crop' && s.rect) {
        ctx.strokeRect(s.rect.x, s.rect.y, s.rect.w, s.rect.h);
      }
      ctx.restore();
    }
    function shotPoint(ev) {
      const r = elSeCanvas.getBoundingClientRect();
      const sx = r.width ? elSeCanvas.width / r.width : 1;
      const sy = r.height ? elSeCanvas.height / r.height : 1;
      return { x: Math.round((ev.clientX - r.left) * sx), y: Math.round((ev.clientY - r.top) * sy) };
    }
    function sePushHistory() {
      seHistory.push({ base: seBase, shapes: seShapes.map((s) => ({ ...s })), w: elSeCanvas.width, h: elSeCanvas.height });
      if (seHistory.length > 30) seHistory.shift();
    }
    function applyShotShape(s) {
      if (s.tool === 'crop') {
        const r = s.rect;
        if (!r || r.w < 2 || r.h < 2) return;
        const nc = document.createElement('canvas');
        nc.width = Math.round(r.w);
        nc.height = Math.round(r.h);
        nc.getContext('2d').drawImage(elSeCanvas, r.x, r.y, r.w, r.h, 0, 0, nc.width, nc.height);
        seBase = nc;
        seShapes = [];
        elSeCanvas.width = nc.width;
        elSeCanvas.height = nc.height;
      } else {
        seShapes.push(s);
      }
      seRedraw();
    }
    function openShotEditor(dataUrl) {
      if (!elShotEditorModal || !elSeCanvas) return;
      const img = new Image();
      img.onload = () => {
        seBase = img;
        seShapes = [];
        seHistory = [];
        seDrag = null;
        elSeCanvas.width = img.naturalWidth || 1;
        elSeCanvas.height = img.naturalHeight || 1;
        elShotEditorModal.classList.add('open');
        seRedraw();
      };
      img.onerror = () => showShotToast('❌ Не удалось открыть скриншот');
      img.src = String(dataUrl || '');
    }
    function closeShotEditor() {
      if (elShotEditorModal) elShotEditorModal.classList.remove('open');
      seDrag = null;
    }
    if (elSeCanvas) {
      elSeCanvas.addEventListener('mousedown', (ev) => {
        if (!seBase) return;
        const p = shotPoint(ev);
        seDrag = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
        seRedraw();
      });
      window.addEventListener('mousemove', (ev) => {
        if (!seDrag || !elSeCanvas) return;
        const p = shotPoint(ev);
        seDrag.x2 = p.x;
        seDrag.y2 = p.y;
        seRedraw();
      });
      window.addEventListener('mouseup', async () => {
        if (!seDrag) return;
        const d = seDrag;
        seDrag = null;
        const moved = Math.abs(d.x2 - d.x1) > 3 || Math.abs(d.y2 - d.y1) > 3;
        if (!moved) { seRedraw(); return; }
        const a = { x: d.x1, y: d.y1 };
        const b = { x: d.x2, y: d.y2 };
        if (seTool === 'text') {
          const text = await askFolderName('Текст пометки:', 'text');
          if (text) { sePushHistory(); applyShotShape({ tool: 'text', a, text: text.slice(0, 200), color: elSeColor ? elSeColor.value : '#f43f5e' }); }
          else seRedraw();
          return;
        }
        sePushHistory();
        if (seTool === 'crop') applyShotShape({ tool: 'crop', rect: clampShotRect(normalizeShotRect(a, b), elSeCanvas.width, elSeCanvas.height) });
        else applyShotShape({ tool: seTool, a, b, color: elSeColor ? elSeColor.value : '#f43f5e' });
      });
    }
    document.querySelectorAll('.se-tool').forEach((btn) => {
      btn.addEventListener('click', () => {
        seTool = btn.getAttribute('data-tool') || 'rect';
        document.querySelectorAll('.se-tool').forEach((b) => {
          const on = b === btn;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      });
    });
    if (elSeUndo) {
      elSeUndo.addEventListener('click', () => {
        const prev = seHistory.pop();
        if (!prev) return;
        seBase = prev.base;
        seShapes = prev.shapes;
        elSeCanvas.width = prev.w;
        elSeCanvas.height = prev.h;
        seRedraw();
      });
    }
    if (elSeSave) {
      elSeSave.addEventListener('click', () => {
        if (!seBase || !mixApi.saveScreenshot) return;
        const dataUrl = elSeCanvas.toDataURL('image/png');
        mixApi.saveScreenshot(dataUrl, false).then((res) => {
          if (res && res.ok) { showShotToast('📷 Скриншот сохранён', res.fileName || ''); closeShotEditor(); }
          else showShotToast('❌ ' + ((res && res.error) || 'не удалось сохранить'));
        }).catch(() => showShotToast('❌ Не удалось сохранить'));
      });
    }
    if (elSeCopy) {
      elSeCopy.addEventListener('click', () => {
        if (!seBase || !mixApi.saveScreenshot) return;
        mixApi.saveScreenshot(elSeCanvas.toDataURL('image/png'), true).then((res) => {
          showShotToast(res && res.ok ? '📋 Скриншот скопирован' : '❌ Не удалось скопировать');
        }).catch(() => showShotToast('❌ Не удалось скопировать'));
      });
    }
    if (elSeCancel) elSeCancel.addEventListener('click', closeShotEditor);
    // Для e2e/отладки: программное открытие и проверка редактора.
    try {
      window.mixShotEditor = {
        open: openShotEditor,
        addShape: (s) => { sePushHistory(); applyShotShape(s); },
        shapes: () => seShapes.length,
        png: () => (elSeCanvas ? elSeCanvas.toDataURL('image/png') : ''),
        close: closeShotEditor,
      };
    } catch (e2) { /* ignore */ }

    // --- Импорт/экспорт данных (настройки) ---
    function ieLabel(kind) {
      return kind === 'bookmarks' ? 'Закладки' : kind === 'history' ? 'История' : 'Пароли';
    }
    async function ieExport(kind, format) {
      elIeStatus.textContent = 'Экспорт…';
      try {
        const res = await mixApi.exportData(kind, format);
        if (!res || !res.ok) {
          if (res && res.canceled) { elIeStatus.textContent = ''; return; }
          elIeStatus.textContent = 'Ошибка: ' + (res && res.error === 'locked' ? 'сначала разблокируйте пароли master-паролем' : (res && res.error ? res.error : 'не удалось экспортировать'));
          return;
        }
        const name = (res.filePath || '').split(/[\\/]/).pop() || res.filePath;
        elIeStatus.textContent = '✅ ' + ieLabel(kind) + ': файл ' + name + ' (' + res.count + ' элементов)';
        setTimeout(() => { elIeStatus.textContent = ''; }, 5000);
      } catch (e) { elIeStatus.textContent = 'Ошибка: ' + ((e && e.message) || '?'); }
    }
    async function ieImport(kind) {
      elIeStatus.textContent = 'Импорт…';
      try {
        const res = await mixApi.importData(kind);
        if (!res || !res.ok) {
          if (res && res.canceled) { elIeStatus.textContent = ''; return; }
          elIeStatus.textContent = 'Ошибка: ' + (res && res.error === 'locked' ? 'сначала разблокируйте пароли master-паролем' : (res && res.error ? res.error : 'не удалось импортировать'));
          return;
        }
        elIeStatus.textContent = '✅ ' + ieLabel(kind) + ': импортировано ' + (res.count || 0);
        setTimeout(() => { elIeStatus.textContent = ''; }, 5000);
      } catch (e) { elIeStatus.textContent = 'Ошибка: ' + ((e && e.message) || '?'); }
    }

    // --- Панель комбинаций клавиш (Shortcuts panel) ---
    function toggleShortcuts() {
      elShortcutsPanel.hidden = !elShortcutsPanel.hidden;
    }
    function closeShortcuts() { elShortcutsPanel.hidden = true; }

    // --- Очистка данных (вкладки/история/куки/пароли/сессия) ---
    function toggleClearData() {
      elClearDataPanel.hidden = !elClearDataPanel.hidden;
    }
    function closeClearData() { elClearDataPanel.hidden = true; }
    async function doClearData() {
      elCdStatus.textContent = 'Очистка…';
      const opts = {};
      if (elCdTabs.checked) opts.tabs = true;
      if (elCdHistory.checked) opts.history = true;
      if (elCdCookies.checked) opts.cookies = true;
      if (elCdPasswords.checked) opts.passwords = true;
      if (elCdSession.checked) opts.session = true;
      if (elCdBookmarks.checked) opts.bookmarks = true;
      if (elCdDownloads.checked) opts.downloads = true;
      if (elCdSearchHistory.checked) opts.searchHistory = true;
      try {
        // Основная очистка через clearData (без диалогов): история, куки, сессия, закладки, загрузки, поисковая история
        const mainOpts = {};
        if (opts.history) mainOpts.history = true;
        if (opts.cookies) mainOpts.cookies = true;
        if (opts.session) mainOpts.session = true;
        if (opts.bookmarks) mainOpts.bookmarks = true;
        if (opts.downloads) mainOpts.downloads = true;
        if (opts.searchHistory) mainOpts.searchHistory = true;
        if (Object.keys(mainOpts).length) {
          const res = await mixApi.clearData(mainOpts);
          if (!res || !res.ok) throw new Error((res && res.error) || 'clear-error');
        }
        if (opts.passwords) await mixApi.passwordsClear();
        if (opts.tabs) { tabs.slice().forEach((t) => closeTab(t.id)); }
        elCdStatus.textContent = '✅ Очищено';
        setTimeout(() => { elCdStatus.textContent = ''; }, 4000);
      } catch (e2) {
        elCdStatus.textContent = '❌ Ошибка: ' + ((e2 && e2.message) || '?');
      }
    }

    // --- Расширения ---
    async function renderExtensions() {
      const list = await mixApi.extensionsList();
      elIeExtensionsList.innerHTML = '';
      const entries = (list || []).filter((e) => e && e.path);
      if (!entries.length) {
        const row = document.createElement('div');
        row.className = 'ie-row';
        const name = document.createElement('span');
        name.className = 'ie-label';
        name.style.minWidth = '0';
        name.textContent = 'Расширения не загружены';
        row.appendChild(name);
        elIeExtensionsList.appendChild(row);
        return;
      }
      for (const ext of entries) {
        const row = document.createElement('div');
        row.className = 'ie-row';
        row.style.alignItems = 'flex-start';

        const info = document.createElement('div');
        info.style.flex = '1';
        info.style.minWidth = '0';

        const name = document.createElement('div');
        name.className = 'ie-label';
        name.style.minWidth = '0';
        name.textContent = (ext.name || ext.id) + (ext.version ? ' v' + ext.version : '') + (ext.enabled === false ? ' (выключено)' : '');

        const pathLine = document.createElement('div');
        pathLine.style.fontSize = '11px';
        pathLine.style.opacity = '0.75';
        pathLine.style.wordBreak = 'break-all';
        pathLine.textContent = ext.path;

        info.appendChild(name);
        info.appendChild(pathLine);

        const perms = [...(ext.permissions || []), ...(ext.hostPermissions || [])];
        if (perms.length) {
          const permLine = document.createElement('div');
          permLine.style.fontSize = '11px';
          permLine.style.marginTop = '2px';
          const broad = (ext.hostPermissions || []).some((p) => p === '<all_urls>' || /\*:\/\/\*/.test(p));
          permLine.style.color = broad ? 'var(--warning)' : 'var(--text-muted)';
          permLine.textContent = (broad ? '⚠ ' : '') + 'Доступ: ' + perms.join(', ');
          permLine.title = perms.join(', ');
          info.appendChild(permLine);
        }

        const toggle = document.createElement('button');
        toggle.className = 'ie-btn';
        toggle.textContent = ext.enabled === false ? 'Включить' : 'Выключить';
        toggle.addEventListener('click', () => {
          mixApi.extensionsToggle(ext.id, ext.enabled === false).then((r) => {
            if (r && r.ok === false) showShotToast('❌ ' + (r.error || 'Ошибка'));
            renderExtensions();
          }).catch(() => {});
        });

        const btn = document.createElement('button');
        btn.className = 'ie-btn';
        btn.textContent = 'Убрать';
        btn.addEventListener('click', () => {
          mixApi.extensionsRemove(ext.id, ext.path).then(() => renderExtensions()).catch(() => {});
        });

        row.appendChild(info);
        row.appendChild(toggle);
        row.appendChild(btn);
        elIeExtensionsList.appendChild(row);
      }
    }
    async function doExtensionsAdd() {
      elIeExtStatus.textContent = 'Открыть папку расширения…';
      try {
        const res = await mixApi.extensionsAdd();
        if (!res || !res.ok) {
          if (res && res.canceled) { elIeExtStatus.textContent = ''; return; }
          elIeExtStatus.textContent = '❌ ' + ((res && res.error) || 'Ошибка');
          return;
        }
        elIeExtStatus.textContent = '✅ ' + (res.added || 'Расширение добавлено');
        setTimeout(() => { elIeExtStatus.textContent = ''; }, 4000);
        await renderExtensions();
      } catch (e2) { elIeExtStatus.textContent = '❌ ' + ((e2 && e2.message) || '?'); }
    }
    async function doExtensionsCws() {
      const id = (elIeCwsId.value || '').trim();
      if (!/^[a-p]{32}$/.test(id)) {
        elIeExtStatus.textContent = '❌ Введите ID расширения (32 буквы)';
        return;
      }
      elIeExtStatus.textContent = 'Скачивание из Chrome Web Store…';
      try {
        const res = await mixApi.extensionsDownloadCws(id);
        if (!res || !res.ok) {
          elIeExtStatus.textContent = '❌ ' + ((res && res.error) || 'Ошибка');
          return;
        }
        elIeExtStatus.textContent = '✅ ' + (res.added || 'Расширение скачано и загружено');
        setTimeout(() => { elIeExtStatus.textContent = ''; }, 4000);
        await renderExtensions();
      } catch (e2) { elIeExtStatus.textContent = '❌ ' + ((e2 && e2.message) || '?'); }
    }

    function openNewWindow() {
      const t = curTab();
      mixApi.newWindow({ url: t ? t.url : undefined, tor: t ? t.tor : undefined, incognito: t ? t.incognito : undefined });
    }

    // --- Безопасность соединения (чип в адресной строке → модалка) ---
    const SITE_PERMISSIONS = [
      ['notifications', 'Уведомления'],
      ['geolocation', 'Геолокация'],
      ['media', 'Камера и микрофон'],
      ['clipboard-read', 'Буфер обмена (чтение)'],
      ['clipboard-sanitized-write', 'Буфер обмена (запись)'],
      ['midi', 'MIDI'],
      ['pointerLock', 'Захват указателя'],
      ['usb', 'USB'],
      ['serial', 'Последовательный порт'],
      ['hid', 'HID-устройства'],
      ['display-capture', 'Захват экрана'],
      ['idle-detection', 'Определение простоя'],
      ['window-management', 'Управление окнами'],
      ['openExternal', 'Открытие внешних приложений'],
    ];

    function currentSiteOrigin() {
      const t = curTab();
      const url = (elAddress && elAddress.value) || (t && t.url) || '';
      try {
        const o = new URL(url).origin;
        return o === 'null' ? '' : o;
      } catch { return ''; }
    }

    async function renderSitePermissions(origin) {
      if (!elSitePermissionsList) return;
      elSitePermissionsList.textContent = '';
      if (!origin) {
        const empty = document.createElement('div');
        empty.className = 'site-perms-empty';
        empty.textContent = 'Для этого адреса разрешения недоступны';
        elSitePermissionsList.appendChild(empty);
        return;
      }
      let perms = {};
      try {
        const res = await mixApi.permissionList(origin);
        perms = (res && res.permissions) || {};
      } catch { perms = {}; }
      for (const [key, label] of SITE_PERMISSIONS) {
        const row = document.createElement('label');
        row.className = 'site-perm-row';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = perms[key] === true;
        cb.setAttribute('data-permission', key);
        cb.addEventListener('change', async () => {
          try { await mixApi.permissionSet(origin, key, cb.checked); } catch (e2) { cb.checked = !cb.checked; }
        });
        const span = document.createElement('span');
        span.textContent = label;
        row.appendChild(cb);
        row.appendChild(span);
        elSitePermissionsList.appendChild(row);
      }
    }

    function openSecurityViewer() {
      const t = curTab();
      const url = (elAddress && elAddress.value) || (t && t.url) || '';
      const u = (() => { try { return new URL(url); } catch { return null; } })();
      const host = u ? u.hostname : '';
      const isHttps = !!u && u.protocol === 'https:';
      const certFields = [elCertSubject, elCertIssuer, elCertSerial, elCertNotBefore, elCertNotAfter, elCertSan];
      if (elCertUrl) elCertUrl.textContent = url || '—';
      elCertHost.textContent = host;
      elCertProtocol.textContent = u ? (u.protocol.replace(':', '').toUpperCase() || 'FILE') : 'FILE';
      elCertTor.textContent = (t && t.tor) ? 'Да' : 'Нет';
      elSecurityViewerModal.style.display = 'flex';
      renderSitePermissions(currentSiteOrigin());
      if (isHttps) {
        for (const el of certFields) el.textContent = 'Загрузка…';
        mixApi.certificateInfo(url)
          .then((res) => {
            if (!res || !res.ok) { elCertSubject.textContent = 'Сертификат недоступен'; return; }
            elCertSubject.textContent = res.subject || '—';
            elCertIssuer.textContent = res.issuer || '—';
            elCertSerial.textContent = res.serialNumber || '—';
            elCertNotBefore.textContent = res.notBefore || '—';
            elCertNotAfter.textContent = res.notAfter || '—';
            elCertSan.textContent = res.subjectAltName || '—';
          })
          .catch(() => { elCertSubject.textContent = 'Сертификат недоступен'; });
      } else {
        elCertSubject.textContent = 'Сертификат доступен только для HTTPS-сайтов';
      }
    }
    function closeSecurityViewer() { elSecurityViewerModal.style.display = 'none'; }
    elChip.addEventListener('click', openSecurityViewer);
    document.getElementById('btnCloseSecurityViewer').addEventListener('click', closeSecurityViewer);
    if (elBtnRevokeSitePermissions) {
      elBtnRevokeSitePermissions.addEventListener('click', async () => {
        const origin = currentSiteOrigin();
        if (!origin) return;
        try { await mixApi.permissionClear(origin); } catch (e2) { /* ignore */ }
        renderSitePermissions(origin);
        showShotToast('Разрешения отозваны', origin);
      });
    }
    if (elBtnClearSiteData) {
      elBtnClearSiteData.addEventListener('click', async () => {
        const origin = currentSiteOrigin();
        if (!origin) return;
        try {
          const res = await mixApi.clearSiteData(origin);
          if (res && res.ok) {
            showShotToast('🧹 Данные сайта очищены', origin);
            const t = curTab();
            if (t && t.webview) t.webview.reload();
          }
        } catch (e2) { /* ignore */ }
      });
    }

    // --- Reader mode + Zoom UI (доступность) ---
    const READER_MODE_CSS = [
      ':root { background: #ffffff !important; color: #1a1a1a !important; }',
      'body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important; font-size: 19px !important; line-height: 1.7 !important; max-width: 720px !important; margin: 40px auto !important; padding: 0 20px !important; text-align: left !important; }',
      'nav, header, footer, aside, [role="banner"], [role="navigation"], [role="complementary"], [role="contentinfo"],'
      + ' .ad, .ads, .adwrap, .sidebar, .recommended, .related, .share, .social, .comment, .comments,'
      + ' .cookie-banner, .cookie-consent, .popup, .modal, .sticky-nav, .breadcrumb,'
      + ' [class*="cookie"], [class*="banner"], [class*="subscribe"], [class*="newsletter"], [class*="gdpr"],'
      + ' .top-bar, .fixed-header, .sticky-header { display: none !important; }',
      'img { max-width: 100%; height: auto; }',
    ].join('\n');

    async function onToggleReader() {
      const t = curTab();
      const wv = t && t.webview;
      if (!wv) { showShotToast('❌ Нет активной вкладки'); return; }
      try {
        if (t.readerMode) {
          await wv.executeJavaScript('(function(){ var el = document.getElementById("mix-reader-mode"); if (el) el.remove(); return true; })()');
          t.readerMode = false;
          showShotToast('📖 Режим чтения — выкл');
        } else {
          const css = JSON.stringify(READER_MODE_CSS);
          await wv.executeJavaScript(`(function(){ var style = document.createElement("style"); style.id = "mix-reader-mode"; style.textContent = ${css}; (document.head || document.documentElement).appendChild(style); return true; })()`);
          t.readerMode = true;
          showShotToast('📖 Режим чтения — вкл');
        }
      } catch (e2) { showShotToast('❌ ' + ((e2 && e2.message) || '?')); }
    }

    function openZoomPopover() {
      const t = curTab();
      if (!t) return;
      elZoomPopover.style.display = 'flex';
      elZoomMinus.focus();
      setZoomPopoverValues(t);
    }
    function closeZoomPopover() { elZoomPopover.style.display = 'none'; }
    function setZoomPopoverValues(t) {
      const zoom = (t && t.zoom) || 1;
      elZoomPct.textContent = Math.round(zoom * 100) + '%';
      elZoomSlider.value = Math.round(zoom * 100);
    }
    function applyZoom(t, value) {
      const zoom = Math.min(Math.max(value, ZOOM_MIN), ZOOM_MAX);
      try { t.webview.zoomFactor = zoom; } catch {}
      t.zoom = zoom;
      rememberZoom(t.url, zoom);
      updateZoomIndicator();
      elZoomPct.textContent = Math.round(zoom * 100) + '%';
      elZoomSlider.value = Math.round(zoom * 100);
    }
    function zoomPlus() { const t = curTab(); if (t) applyZoom(t, (t.zoom || 1) + ZOOM_STEP); }
    function zoomMinus() { const t = curTab(); if (t) applyZoom(t, (t.zoom || 1) - ZOOM_STEP); }
    function zoomReset() { const t = curTab(); if (t) applyZoom(t, 1); }

    // --- Печать (Ctrl+P — диалог; Ctrl+Shift+P — сохранить страницу как PDF) ---
    function printActivePage() {
      const t = tabs.find((x) => x.id === activeTabId);
      const wv = t && t.webview;
      if (!wv) { showShotToast('❌ Нет активной вкладки'); return; }
      try {
        if (typeof wv.print === 'function') {
          showShotToast('🖨 Выберите принтер в диалоге печати…');
          wv.print().catch(() => {});
        }
      } catch (e2) { showShotToast('❌ ' + ((e2 && e2.message) || '?')); }
    }
    async function printPageToPdf() {
      const t = tabs.find((x) => x.id === activeTabId);
      const wv = t && t.webview;
      if (!wv) { showShotToast('❌ Нет активной вкладки'); return; }
      try {
        const pdf = await wv.printToPDF({ printBackground: true, pageSize: 'A4' });
        if (!pdf || !pdf.length) { showShotToast('❌ Пустая страница'); return; }
        const host = (() => { try { return new URL(t.url || '').hostname; } catch { return ''; } })();
        const base = String(t.title || host || 'page').replace(/[\\/:*?"<>|]/g, '_').slice(0, 48).trim() || 'page';
        const fileName = base + '.pdf';
        // renderer sandbox: нет Node Buffer; webview.printToPDF→Uint8Array → base64.
        const bytes = pdf instanceof Uint8Array ? pdf : new Uint8Array(pdf && pdf.buffer ? pdf.buffer : pdf || []);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        const base64 = btoa(binary);
        const res = await mixApi.savePdf(base64, fileName);
        if (res && res.ok) showShotToast('✅ PDF сохранён', fileName);
        else showShotToast('❌ Не удалось сохранить PDF');
      } catch (e2) { showShotToast('❌ ' + ((e2 && e2.message) || '?')); }
    }

    // --- Поиск по данным пользователя (Книги, История, Пароли) ---
    let udsResults = [];
    function openUserDataSearch() {
      elUdsModal.style.display = 'flex';
      elUdsInput.value = '';
      elUdsInput.focus();
      refreshUdsResults();
    }
    function closeUserDataSearch() { elUdsModal.style.display = 'none'; }
    function buildUdsResults(data) {
      const q = (elUdsInput.value || '').trim().toLowerCase();
      const out = [];
      if (!q) return out;
      const pushRow = (type, text, sub, action, extra) => out.push({ type, text, sub, action, ...extra });
      for (const b of (data.bookmarks || [])) {
        if (b && !b.isFolder && b.url && String(b.url).toLowerCase().includes(q)) pushRow('Книга', b.title || b.url, b.url, 'bookmark', { url: b.url });
      }
      for (const h of (data.history || [])) {
        if (h && (String(h.url || '').toLowerCase().includes(q) || String(h.title || '').toLowerCase().includes(q))) pushRow('История', (h.title || h.url || ''), h.url, 'history', { url: h.url });
      }
      for (const p of (data.passwords || [])) {
        if (p && String(p.origin || '').toLowerCase().includes(q)) pushRow('Пароль', p.origin, p.username ? 'user: ' + p.username : '', 'password', { origin: p.origin, username: p.username });
      }
      return out;
    }
    async function refreshUdsResults() {
      const [bookmarks, history, passwords] = await Promise.all([
        mixApi.bookmarksList(),
        mixApi.historyGet({ limit: 200 }),
        mixApi.passwordsList(),
      ]);
      udsResults = buildUdsResults({ bookmarks, history, passwords });
      renderUdsResults();
    }
    function renderUdsResults() {
      elUdsResults.innerHTML = '';
      if (!udsResults.length) {
        elUdsResults.innerHTML = '<div class="uds-empty">Нет результатов</div>';
        return;
      }
      for (const r of udsResults.slice(0, 20)) {
        const row = document.createElement('div');
        row.className = 'uds-row';
        row.setAttribute('role', 'option');
        row.innerHTML = `<span class="uds-type">${escapeHtml(r.type)}</span><span class="uds-text">${escapeHtml(String(r.text || ''))}</span>${r.sub ? `<span class="uds-sub">${escapeHtml(String(r.sub || ''))}</span>` : ''}`;
        row.addEventListener('click', () => udsGo(r));
        elUdsResults.appendChild(row);
      }
    }
    function udsGo(r) {
      closeUserDataSearch();
      if (r.action === 'bookmark' || r.action === 'history') {
        if (r.url) newTab(r.url, false);
      } else if (r.action === 'password') {
        revealPassword(r.origin, r.username);
      }
    }
    elBtnUserDataSearch.addEventListener('click', openUserDataSearch);
    elUdsInput.addEventListener('input', () => refreshUdsResults());
    elUdsModal.addEventListener('click', (e) => { if (e.target === elUdsModal) closeUserDataSearch(); });

    // --- Новости: функции и wiring ---
    async function loadNewsFeed() {
      const res = await mixApi.newsFeed();
      elNewsList.innerHTML = '';
      if (!res || !res.ok || !res.items.length) {
        elNewsList.innerHTML = '<div class="news-empty">Нет новостей</div>';
        return;
      }
      for (const item of res.items) {
        const row = document.createElement('a');
        row.className = 'news-row';
        row.setAttribute('role', 'link');
        row.href = '#';
        row.innerHTML = `<span class="news-title">${escapeHtml(item.title || '')}</span><span class="news-link">${escapeHtml(item.link || '')}</span>`;
        row.addEventListener('click', (e) => { e.preventDefault(); closeNewsFeed(); if (item.link) newTab(item.link, false); });
        elNewsList.appendChild(row);
      }
    }
    async function openNewsFeed() { elNewsModal.style.display = 'flex'; await loadNewsFeed(); }
    function closeNewsFeed() { elNewsModal.style.display = 'none'; }
    elBtnNewsFeed.addEventListener('click', openNewsFeed);
    elNewsModal.addEventListener('click', (e) => { if (e.target === elNewsModal) closeNewsFeed(); });
    
// --- Инициализация ---
    const openOnStart = [];
    // --- Панели функций (Пароли, История, Закладки, Загрузки) ---
    function setupFeaturePanels() {
      const btnPasswords = document.getElementById('btnPasswords');
      const btnHistory = document.getElementById('btnHistory');
      const btnBookmarks = document.getElementById('btnBookmarks');
      const btnDownloads = document.getElementById('btnDownloads');
      if (btnPasswords) btnPasswords.addEventListener('click', togglePasswords);
      if (btnHistory) btnHistory.addEventListener('click', toggleHistory);
      if (btnBookmarks) btnBookmarks.addEventListener('click', toggleBookmarks);
      if (btnDownloads) btnDownloads.addEventListener('click', toggleDownloads);
      // Master-пароль
      const mpSet = document.getElementById('btnMasterSet');
      const mpUnlock = document.getElementById('btnMasterUnlock');
      const mpLock = document.getElementById('btnMasterLock');
      const mpClear = document.getElementById('btnMasterClear');
      if (mpSet) mpSet.addEventListener('click', async () => { const v = masterPwValue(); if (!v) return; try { await mixApi.passwordMasterSet(v); } catch (e2) { /* ignore */ } await afterMaster(); });
      if (mpUnlock) mpUnlock.addEventListener('click', async () => { try { await mixApi.passwordUnlock(masterPwValue()); } catch (e2) { /* ignore */ } await afterMaster(); });
      if (mpLock) mpLock.addEventListener('click', async () => { try { await mixApi.passwordLock(); } catch (e2) { /* ignore */ } await afterMaster(); });
      if (mpClear) mpClear.addEventListener('click', async () => { try { await mixApi.passwordMasterClear(); } catch (e2) { /* ignore */ } await afterMaster(); });
    }

    async function init() {
      // Слушатель: вкладки, открытые при загрузке оболочки (новое окно через createWindow)
      mixApi.onOpenNewTab((url) => {
        if (!url) return;
        if (tabs.length === 0) { openOnStart.push(url); return; }
        newTab(url);
      });

      // Вкладка принята другим окном — закрываем её в исходном.
      if (mixApi.onTabDragConsumed) {
        mixApi.onTabDragConsumed((payload) => {
          if (!payload || !payload.dragId) return;
          const t = tabs.find((x) => x._dragId === payload.dragId);
          if (t) { t._dragId = null; closeTab(t.id); }
        });
      }

      // Браузерные горячие клавиши, нажатые внутри гостевой страницы (<webview>),
      // пробрасываются из main и обрабатываются тем же keydown-обработчиком оболочки.
      if (mixApi.onShellShortcut) {
        mixApi.onShellShortcut((input) => {
          if (!input) return;
          try {
            document.dispatchEvent(new KeyboardEvent('keydown', {
              key: input.key || '',
              code: input.code || '',
              ctrlKey: !!input.ctrl,
              altKey: !!input.alt,
              shiftKey: !!input.shift,
              metaKey: !!input.meta,
              bubbles: true,
              cancelable: true,
            }));
          } catch (e2) { /* ignore */ }
        });
      }

      // .onion-навигация из обычной вкладки → новая Tor-вкладка (main шлёт событие).
      if (mixApi.onOpenTorTab) {
        mixApi.onOpenTorTab((url) => { if (url) newTab(url, false, false, null, 'tor'); });
      }

      // Обновления: фоновая проверка при старте + прогресс скачивания.
      if (mixApi.onUpdateAvailable) {
        mixApi.onUpdateAvailable((info) => {
          if (info && info.latest) showShotToast('⬆️ Доступно обновление ' + info.latest, 'Настройки → Проверить обновления');
        });
      }
      if (mixApi.onUpdateProgress) {
        mixApi.onUpdateProgress((p) => {
          const btn = document.getElementById('btnCheckUpdates');
          if (btn && p) btn.textContent = 'Скачивание… ' + (p.percent || 0) + '%';
        });
      }

      // Загрузки из webview: обновление панели и уведомление о завершении.
      if (mixApi.onDownloadsUpdated) {        mixApi.onDownloadsUpdated((payload) => {
          try {
            if (payload && payload.done) {
              const ok = payload.done.state === 'completed';
              showShotToast(ok ? '✅ Загрузка завершена' : '❌ Ошибка загрузки', payload.done.filename || '');
            }
            if (elDownloadsPanel && elDownloadsPanel.classList.contains('open')) loadDownloads().catch(() => {});
          } catch (e2) { /* ignore */ }
        });
      }

      config = await mixApi.getConfig();
      await loadLanguagePacks();
      applyPlatformChrome();
      applyShellTheme(config.theme);
      applyUiLang(config.lang);
      applyShellLayout(config.verticalTabs);
      applyDockPanels(config.dockPanels);
      applySidebar(config.showSidebar);
      renderConfig();
      updateStatusIndicators();
      refreshNetPrivacy();
      startMemorySaver();
      loadBookmarksBar();
      if (mixApi.onBookmarksChanged) {
        mixApi.onBookmarksChanged(() => {
          loadBookmarksBar();
          if (elBookmarksPanel.classList.contains('open')) loadBookmarks();
        });
      }
      if (config.zenMode) setZenMode(true);

      // Встречающее окно — только при первом запуске
      if (config.firstRun !== false) {
        config.firstRun = false;
        await mixApi.setConfig({ firstRun: false });
        showOnboard();
      }

      // Восстановление вкладок из сессии (если включено)
      const session = await mixApi.sessionGet().catch(() => ({ tabs: [] }));
      const saved = (session && session.tabs) || [];
      const restoreEnabled = config.restoreSession === true;

      // Санитайзация URL: только http/https/about/file — отсекаем мёртвые домены из сессии
      const sanitizeUrl = (u) => {
        if (typeof u !== 'string' || !u) return null;
        try { const p = new URL(u); if (p.protocol === 'http:' || p.protocol === 'https:' || p.protocol === 'about:' || p.protocol === 'file:') return u; } catch {}
        return null;
      };
      // Корень поискового сервера и локальная start.html — это не «страница пользователя»,
      // а стартовая страница. В сессии они не восстанавливаются: домашняя = https://suruuk.ru.
      const isSearchRoot = (u) => {
        const server = String((config && config.searchServerUrl) || SEARCH_SERVER).trim().replace(/\/+$/, '');
        const val = String(u || '').trim().replace(/\/+$/, '');
        return !!val && (val === server || val === 'http://127.0.0.1:3456');
      };
      const isStartPage = (u) => /^file:\/\//i.test(String(u || '')) && /start\.html/i.test(String(u || ''));
      const isTransientPage = (u) => isSearchRoot(u) || isStartPage(u);

      // Первая вкладка: openOnStart → сессия → домашняя страница
      const openFirst = openOnStart.find((u) => !isTransientPage(u)) || '';
      const savedFirstEntry = restoreEnabled && saved.length && saved[0] ? saved[0] : null;
      const savedFirst = savedFirstEntry ? sanitizeUrl(savedFirstEntry.url) : null;
      // Без восстановления сессии стартуем с новой вкладки (стартовая страница по умолчанию).
      const startupFallback = newTabUrl();
      const firstRaw = openFirst || (savedFirst && !isTransientPage(savedFirst) ? savedFirst : '') || startupFallback;
      const firstUrl = sanitizeUrl(firstRaw) || startupFallback;
      // Пока пользователь ничего не сделал, не перезаписываем сохранённую сессию,
      // чтобы её можно было восстановить, включив настройку позже.
      sessionSavePaused = !restoreEnabled && !openOnStart.length;
      startupPageUrl = firstUrl;
      const firstId = await newTab(firstUrl, false, false, (savedFirstEntry && savedFirstEntry.containerId) || null, (savedFirstEntry && savedFirstEntry.proxyMode) || null);
      const firstTab = tabs.find((x) => x.id === firstId);
      if (firstTab && savedFirstEntry && savedFirstEntry.groupId && groupById(savedFirstEntry.groupId)) {
        firstTab.groupId = savedFirstEntry.groupId;
      }
      saveSessionState();

      // Остальные вкладки: открытые при загрузке + из сессии (0 уже открыта)
      const extras = [];
      const seenExtras = new Set();
      for (const u of openOnStart) {
        if (!u || isTransientPage(u) || seenExtras.has(u)) continue;
        seenExtras.add(u);
        extras.push({ url: u });
      }
      if (restoreEnabled) {
        for (let i = 1; i < saved.length; i++) {
          const u = sanitizeUrl(saved[i] && saved[i].url);
          if (!u || isTransientPage(u) || seenExtras.has(u)) continue;
          seenExtras.add(u);
          const gid = saved[i].groupId && groupById(saved[i].groupId) ? saved[i].groupId : null;
          extras.push({ url: u, groupId: gid, containerId: saved[i].containerId || null, proxyMode: saved[i].proxyMode || null });
        }
      }
      for (const item of extras) {
        const eid = await newTab(item.url, false, false, item.containerId || null, item.proxyMode || null);
        const et = tabs.find((x) => x.id === eid);
        if (et && item.groupId) et.groupId = item.groupId;
      }
      renderTabs();

      // События адресной строки
      elAddress.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (!runFirstCommand(elAddress.value)) navigateTo(elAddress.value);
          hideAutocomplete();
        }
        if (e.key === 'Escape') { elAddress.blur(); hideAutocomplete(); }
      });
      elAddress.addEventListener('focus', () => { if (elAddress.value) elAddress.select(); updateAutocomplete(); updateAddressClear(); });
      elAddress.addEventListener('input', () => { updateAutocomplete(); updateAddressClear(); });
      elAddressClear.addEventListener('click', () => {
        elAddress.value = '';
        updateAddressClear();
        hideAutocomplete();
        elAddress.focus();
      });
      elBtnGo.addEventListener('click', () => { navigateTo(elAddress.value); hideAutocomplete(); updateAddressClear(); });

      // Навигация
      elBtnBack.addEventListener('click', () => goBack());
      elBtnForward.addEventListener('click', () => goForward());
      elBtnReload.addEventListener('click', () => reload());
      elBtnOpenHome.addEventListener('click', () => {
        // «Открыть домашнюю страницу» — реально перейти home, не просто активировать tab-0.
        const t = curTab();
        const home = (config && config.homepage) || 'https://suruuk.ru';
        if (t && t.webview) { try { t.webview.loadURL(home); } catch (e2) {} }
        else { newTab(home); }
      });

      // Встречающее окно
      elOnboardStart.addEventListener('click', () => { closeOnboard(); setActiveTab(tabs[0]?.id); });
      elOnboardSkip.addEventListener('click', closeOnboard);

      // Импорт из других браузеров (онбординг ведёт в настройки → Импорт/Экспорт)
      const elOnboardImport = document.getElementById('btnOnboardImport');
      const elImportScan = document.getElementById('btnImportScan');
      const elImportSourcesList = document.getElementById('importSourcesList');
      const elImportBrowserStatus = document.getElementById('importBrowserStatus');
      if (elOnboardImport) elOnboardImport.addEventListener('click', () => {
        closeOnboard();
        window.mixOpenSettings();
        if (elImportScan) elImportScan.click();
        const sec = document.getElementById('sec-data');
        if (sec && sec.scrollIntoView) sec.scrollIntoView();
      });
      if (elImportScan) elImportScan.addEventListener('click', async () => {
        if (!mixApi.importBrowsersScan) return;
        elImportBrowserStatus.textContent = 'Ищем установленные браузеры…';
        let res = null;
        try { res = await mixApi.importBrowsersScan(); } catch (e2) { res = null; }
        const sources = (res && res.sources) || [];
        elImportSourcesList.textContent = '';
        elImportBrowserStatus.textContent = sources.length ? '' : 'Браузеры с закладками или историей не найдены';
        for (const s of sources) {
          const row = document.createElement('div');
          row.className = 'import-source';
          const name = document.createElement('span');
          name.className = 'import-name';
          name.textContent = s.name;
          const bmLabel = document.createElement('label');
          bmLabel.className = 'coe-cat';
          const bmCb = document.createElement('input');
          bmCb.type = 'checkbox';
          bmCb.checked = !!s.bookmarks;
          bmCb.disabled = !s.bookmarks;
          bmLabel.append(bmCb, document.createTextNode(' Закладки'));
          const hsLabel = document.createElement('label');
          hsLabel.className = 'coe-cat';
          const hsCb = document.createElement('input');
          hsCb.type = 'checkbox';
          hsCb.checked = !!s.history;
          hsCb.disabled = !s.history;
          hsLabel.append(hsCb, document.createTextNode(' История'));
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ie-btn';
          btn.textContent = 'Импортировать';
          btn.addEventListener('click', async () => {
            btn.disabled = true;
            elImportBrowserStatus.textContent = 'Импорт из ' + s.name + '…';
            let r = null;
            try { r = await mixApi.importBrowsersApply({ id: s.id, bookmarks: bmCb.checked, history: hsCb.checked }); } catch (e2) { r = null; }
            elImportBrowserStatus.textContent = r && r.ok
              ? 'Импортировано: закладок ' + ((r.added && r.added.bookmarks) || 0) + ', записей истории ' + ((r.added && r.added.history) || 0)
              : 'Не удалось импортировать';
            btn.disabled = false;
            loadBookmarks().catch(() => { /* ignore */ });
          });
          row.append(name, bmLabel, hsLabel, btn);
          elImportSourcesList.appendChild(row);
        }
      });

      // Tor
      elBtnTor.addEventListener('click', toggleTor);

      // Скриншоты
      elBtnShot.addEventListener('click', () => onShot(false));
      elBtnShotArea.addEventListener('click', () => onShot(true));

      // Импорт/экспорт данных (настройки)
      document.getElementById('ieBookmarksExportJson').addEventListener('click', () => ieExport('bookmarks', 'json'));
      document.getElementById('ieBookmarksExportCsv').addEventListener('click', () => ieExport('bookmarks', 'csv'));
      document.getElementById('ieBookmarksImport').addEventListener('click', () => ieImport('bookmarks'));
      document.getElementById('ieHistoryExportJson').addEventListener('click', () => ieExport('history', 'json'));
      document.getElementById('ieHistoryExportCsv').addEventListener('click', () => ieExport('history', 'csv'));
      document.getElementById('ieHistoryImport').addEventListener('click', () => ieImport('history'));
      document.getElementById('iePasswordsExportJson').addEventListener('click', () => ieExport('passwords', 'json'));
      document.getElementById('iePasswordsExportCsv').addEventListener('click', () => ieExport('passwords', 'csv'));
      document.getElementById('iePasswordsImport').addEventListener('click', () => ieImport('passwords'));

      // Найти на странице (поиск на вкладке)
      elBtnFindInPage.addEventListener('click', openFind);

      // Закладки: звёздочки в адресной строке (обычная + Zen); статус-бар — копирование URL
      elBookmarkStar.addEventListener('click', toggleBookmarkStar);
      document.getElementById('zenBookmarkStar').addEventListener('click', toggleBookmarkStar);
      elTxtUrl.addEventListener('click', copyActiveUrl);

      // Панель комбинаций клавиш
      elBtnShortcuts.addEventListener('click', toggleShortcuts);
      elCloseShortcuts.addEventListener('click', closeShortcuts);

      // Панель очистки данных
      elBtnClearData.addEventListener('click', toggleClearData);
      elCloseClearData.addEventListener('click', closeClearData);
      elCancelClearData.addEventListener('click', closeClearData);
      elDoClearData.addEventListener('click', () => doClearData());
      elIeBtnAddExtension.addEventListener('click', doExtensionsAdd);
      elIeBtnDownloadCws.addEventListener('click', doExtensionsCws);
      if (elIeBtnUpdateExtensions) {
        elIeBtnUpdateExtensions.addEventListener('click', async () => {
          elIeExtStatus.textContent = 'Обновление расширений…';
          let r = null;
          try { r = await mixApi.extensionsUpdateAll(); } catch (e2) { r = { ok: false, error: e2 && e2.message }; }
          if (!r || r.ok === false) { elIeExtStatus.textContent = '❌ ' + ((r && r.error) || 'Ошибка'); return; }
          const upd = (r.updated || []).length;
          const errs = (r.errors || []).length;
          elIeExtStatus.textContent = '✅ Проверено: ' + (r.checked || 0) + ', обновлено: ' + upd
            + ', актуальных: ' + (r.upToDate || 0) + (errs ? ', ошибок: ' + errs : '');
          if (upd) showShotToast('🧩 Расширения обновлены: ' + (r.updated || []).map((x) => x.name + ' ' + x.from + '→' + x.to).join(', '));
          await renderExtensions();
          setTimeout(() => { elIeExtStatus.textContent = ''; }, 6000);
        });
      }
      

    // --- Сжатие данных пользователя (скриншоты, PDF) ---
    async function compressData() {
      const res = await mixApi.compressData();
      if (res && res.ok) showShotToast('📦 Сжато: ' + res.compressed + ' файлов');
      else showShotToast('❌ Не удалось сжать данные');
    }
elBtnCompressData.addEventListener('click', compressData);

    elBtnPrint.addEventListener('click', printActivePage);
      elBtnNewWindow.addEventListener('click', openNewWindow);
      elBtnReader.addEventListener('click', onToggleReader);
      elBtnZoom.addEventListener('click', openZoomPopover);
      elZoomMinus.addEventListener('click', zoomMinus);
      elZoomPlus.addEventListener('click', zoomPlus);
      elZoomReset.addEventListener('click', zoomReset);
      elZoomSlider.addEventListener('input', () => { const t = curTab(); if (t) applyZoom(t, elZoomSlider.value / 100); });

      // Настройки
      elBtnSettings.addEventListener('click', () => {
        renderConfig();
        elSettingsSearch.value = '';
        filterSettingsByQuery('');
        elModal.classList.add('open');
        resetSettingsNav();
        // Фокус — на первое поле ввода в модалке
        setTimeout(() => {
          const first = elModal.querySelector('input, select, button.btn-primary');
          if (first) first.focus();
        }, 50);
      });
      document.getElementById('btnCloseSettings').addEventListener('click', () => {
        elModal.classList.remove('open');
        elBtnSettings.focus();
      });

      document.getElementById('btnSaveSettings').addEventListener('click', saveSettings);
      if (elCfgClearOnExit) elCfgClearOnExit.addEventListener('change', syncClearOnExitCatsDisabled);
      if (elCfgProxyMode) elCfgProxyMode.addEventListener('change', syncProxyFieldsDisabled);
      // Профиль приватности: ручное изменение покрываемых настроек → «Свой»;
      // выбор standard/strict сразу раскладывает пресет по переключателям.
      const markProfileCustom = () => { if (elCfgPrivacyProfile) elCfgPrivacyProfile.value = 'custom'; };
      for (const id of ['cfgDnt', 'cfgAnonymizeIP', 'cfgBlock3pCookies', 'cfgStripTracking', 'cfgNoCookies', 'cfgReferrerPolicy']) {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', markProfileCustom);
      }
      if (elCfgPrivacyProfile) elCfgPrivacyProfile.addEventListener('change', () => applyPrivacyPresetToUi(elCfgPrivacyProfile.value));
      { const btnClearAllPermissions = document.getElementById('btnClearAllPermissions'); if (btnClearAllPermissions) btnClearAllPermissions.addEventListener('click', async () => { try { await mixApi.permissionClear(); } catch (e2) { /* ignore */ } await renderPermissions(); }); }
      document.getElementById('btnCheckUpdates').addEventListener('click', async () => {
        const btn = document.getElementById('btnCheckUpdates');
        const label = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Проверяем…';
        try {
          const info = await mixApi.checkForUpdates();
          if (info && info.available) {
            showShotToast('⬆️ Доступна версия ' + info.latest, info.assetName ? ('Скачиваем ' + info.assetName) : 'Открываем страницу загрузки');
            const dl = await mixApi.downloadUpdate(info);
            if (dl && dl.ok && !dl.installing) showShotToast('✅ Установщик загружен', dl.fileName || 'Нажмите «Установить» в диалоге');
            else if (dl && dl.opened) showShotToast('Открыта страница загрузки', '');
            else if (dl && dl.error) showShotToast('⚠️ Не удалось скачать обновление', dl.error);
          } else if (info && info.current) {
            showShotToast('✅ У вас последняя версия', 'v' + info.current);
          } else {
            showShotToast('⚠️ Не удалось проверить обновления', 'Проверьте соединение');
          }
        } catch (e2) {
          showShotToast('⚠️ Не удалось проверить обновления');
        } finally {
          btn.disabled = false;
          btn.textContent = label;
        }
      });

      // Закрытие модалки по клику вне
      elModal.addEventListener('click', (e) => { if (e.target === elModal) { elModal.classList.remove('open'); elBtnSettings.focus(); } });

      // Focus trap в модалке настроек (WCAG 2.2 SC 2.1.2)
      elModal.addEventListener('keydown', (e) => {
        if (!elModal.classList.contains('open')) return;
        if (e.key !== 'Tab') return;
        const focusables = Array.from(elModal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
          .filter((el) => !el.disabled && el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      });

      // Контекстное меню
      elTabContextMenu.addEventListener('click', (e) => e.stopPropagation());
      document.addEventListener('click', () => {
        elTabContextMenu.classList.remove('open');
        contextMenuTabId = null;
      });

      // Подписка на URL
      mixApi.onUrlChanged((url) => {
        elTxtUrl.textContent = url;
        updateChip(url);
        const t = activeTabId ? tabs.find(x => x.id === activeTabId) : null;
        if (t) t.url = url;
      });

      // Статус
      document.getElementById('statusAd').addEventListener('click', () => {
        elModal.classList.add('open');
      });
      document.getElementById('statusTrack').addEventListener('click', () => {
        elModal.classList.add('open');
      });

      // Панель функций
      setupFeaturePanels();
    }

    // --- Feature Panels (Пароли, История, Закладки, Загрузки) ---
    const elPasswordsPanel = document.getElementById('passwordsPanel');
    const elHistoryPanel = document.getElementById('historyPanel');
    const elBookmarksPanel = document.getElementById('bookmarksPanel');
    const elDownloadsPanel = document.getElementById('downloadsPanel');
    const elPasswordsContent = document.getElementById('passwordsContent');
    const elNotesContent = document.getElementById('notesContent');
    const elNoteDialog = document.getElementById('noteDialog');
    const elNoteTitle = document.getElementById('noteTitle');
    const elNoteBody = document.getElementById('noteBody');
    const elNoteSave = document.getElementById('noteSave');
    const elNoteCancel = document.getElementById('noteCancel');
    const elBtnAddNote = document.getElementById('btnAddNote');
    const elBtnRefreshNotes = document.getElementById('btnRefreshNotes');
    const elOtpsContent = document.getElementById('otpsContent');
    const elOtpDialog = document.getElementById('otpDialog');
    const elOtpIssuer = document.getElementById('otpIssuer');
    const elOtpAccount = document.getElementById('otpAccount');
    const elOtpSecret = document.getElementById('otpSecret');
    const elOtpSave = document.getElementById('otpSave');
    const elOtpCancel = document.getElementById('otpCancel');
    const elBtnAddOtp = document.getElementById('btnAddOtp');
    const elBtnRefreshOtps = document.getElementById('btnRefreshOtps');
    const elHistoryContent = document.getElementById('historyContent');
    const elHistorySearch = document.getElementById('historySearch');
    const elBookmarksContent = document.getElementById('bookmarksContent');
    const elBookmarksSearch = document.getElementById('bookmarksSearch');
    const elBkMenu = document.getElementById('bkMenu');
    const elDownloadsContent = document.getElementById('downloadsContent');

    function closeAllPanels() {
      elPasswordsPanel.classList.remove('open');
      elHistoryPanel.classList.remove('open');
      elBookmarksPanel.classList.remove('open');
      elDownloadsPanel.classList.remove('open');
      const pl = document.getElementById('playlistPanel');
      if (pl) pl.classList.remove('open');
      const player = document.getElementById('playlistPlayer');
      if (player) { try { player.pause(); } catch (e2) { /* ignore */ } }
      stopDownloadsRefresh();
      stopOtpTimer();
      otpCache = [];
    }
    function closePanelById(id) {
      const el = document.getElementById(id);
      if (el) el.classList.remove('open');
      if (id === 'downloadsPanel') stopDownloadsRefresh();
    }
    document.querySelectorAll('.feature-header button.panel-close').forEach((b) => {
      b.addEventListener('click', () => closePanelById(b.dataset.close));
    });

    // --- Боковая панель (Brave Sidebar) ---
    const elSidebarRail = document.getElementById('sidebarRail');
    if (elSidebarRail) {
      const railPanels = () => ({
        bookmarks: elBookmarksPanel,
        history: elHistoryPanel,
        downloads: elDownloadsPanel,
        passwords: elPasswordsPanel,
        playlist: document.getElementById('playlistPanel'),
      });
      const syncRailActive = () => {
        const panels = railPanels();
        elSidebarRail.querySelectorAll('.rail-btn[data-rail]').forEach((b) => {
          const el = panels[b.dataset.rail];
          const open = !!(el && el.classList.contains('open'));
          b.classList.toggle('active', open);
          b.setAttribute('aria-pressed', open ? 'true' : 'false');
        });
      };
      elSidebarRail.addEventListener('click', (e) => {
        const btn = e.target.closest('.rail-btn[data-rail]');
        if (!btn) return;
        const rail = btn.dataset.rail;
        if (rail === 'bookmarks' || rail === 'reading') toggleBookmarks();
        else if (rail === 'history') toggleHistory();
        else if (rail === 'downloads') toggleDownloads();
        else if (rail === 'passwords') togglePasswords();
        else if (rail === 'playlist') togglePlaylist();
        else if (rail === 'news') { const b = document.getElementById('btnNewsFeed'); if (b) b.click(); }
        syncRailActive();
      });
      const railCollapse = document.getElementById('railCollapse');
      if (railCollapse) railCollapse.addEventListener('click', async () => {
        config.showSidebar = false;
        applySidebar(false);
        try { await mixApi.setConfig({ showSidebar: false }); } catch (e2) { /* ignore */ }
      });
      for (const el of Object.values(railPanels())) {
        if (el) new MutationObserver(syncRailActive).observe(el, { attributes: true, attributeFilter: ['class'] });
      }
      syncRailActive();
    }

    // Password panel
    async function togglePasswords() {
      closeAllPanels();
      elPasswordsPanel.classList.add('open');
      await renderMasterState();
      await loadPasswords();
      await loadNotes();
      await loadOtps();
      await loadAddresses();
    }

    // --- Master-пароль: статус + действия (без window.prompt — Electron его не поддерживает) ---
    async function renderMasterState() {
      const statusEl = document.getElementById('masterPwStatus');
      if (!statusEl || !mixApi.passwordLockStatus) return;
      let st; try { st = await mixApi.passwordLockStatus(); } catch { st = null; }
      const has = !!(st && st.hasMasterPassword);
      const unlocked = !!(st && st.unlocked);
      statusEl.textContent = !has ? 'Master не задан. Всё доступно.' : (unlocked ? 'Master задан. Разблокировано.' : 'Master задан. Заблокировано.');
    }
    function masterPwValue() { const el = document.getElementById('masterPwInput'); return el ? el.value : ''; }
    function clearMasterPwInput() { const el = document.getElementById('masterPwInput'); if (el) el.value = ''; }
    async function afterMaster() { clearMasterPwInput(); await renderMasterState(); await loadPasswords(); await loadNotes(); await loadOtps(); await loadAddresses(); }

    // --- Кошелёк: защищённые заметки ---
    async function loadNotes() {
      if (!elNotesContent || !mixApi.notesList) return;
      let notes = [];
      try { notes = await mixApi.notesList(); } catch { notes = []; }
      elNotesContent.textContent = '';
      if (!Array.isArray(notes) || !notes.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.innerHTML = '<h3>Нет заметок</h3><p>Заметки шифруются и доступны после разблокировки master-пароля</p>';
        elNotesContent.appendChild(empty);
        return;
      }
      for (const n of notes) {
        const row = document.createElement('div');
        row.className = 'password-item';

        const icon = document.createElement('span');
        icon.className = 'icon';
        icon.textContent = '📝';

        const info = document.createElement('div');
        info.className = 'info';
        const name = document.createElement('div');
        name.className = 'site-name';
        name.textContent = n.title || 'Заметка';
        const sub = document.createElement('div');
        sub.className = 'username';
        try { sub.textContent = new Date(n.updatedAt || n.createdAt || Date.now()).toLocaleString(); } catch { sub.textContent = ''; }
        info.appendChild(name);
        info.appendChild(sub);

        const edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'del';
        edit.title = 'Открыть';
        edit.setAttribute('aria-label', 'Открыть заметку');
        edit.textContent = '✎';
        edit.addEventListener('click', (e2) => { e2.stopPropagation(); openNoteDialog(n); });

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'del';
        del.title = 'Удалить';
        del.setAttribute('aria-label', 'Удалить заметку');
        del.textContent = '×';
        del.addEventListener('click', async (e2) => {
          e2.stopPropagation();
          try { await mixApi.noteDelete(n.id); } catch (e3) { /* ignore */ }
          loadNotes();
        });

        row.appendChild(icon);
        row.appendChild(info);
        row.appendChild(edit);
        row.appendChild(del);
        row.addEventListener('click', (e2) => { if (!e2.target.closest('.del')) openNoteDialog(n); });
        elNotesContent.appendChild(row);
      }
    }

    async function openNoteDialog(note) {
      if (!elNoteDialog) return;
      elNoteDialog.dataset.id = note ? note.id : '';
      if (elNoteTitle) elNoteTitle.value = note ? (note.title || '') : '';
      if (elNoteBody) elNoteBody.value = '';
      if (note) {
        try { const r = await mixApi.noteGet(note.id); if (r && r.success && elNoteBody) elNoteBody.value = r.content || ''; } catch (e2) { /* ignore */ }
      }
      try { elNoteDialog.showModal(); } catch (e2) { /* ignore */ }
      setTimeout(() => { try { elNoteTitle.focus(); } catch (e2) { /* ignore */ } }, 20);
    }

    if (elNoteSave) {
      elNoteSave.addEventListener('click', async () => {
        const id = (elNoteDialog && elNoteDialog.dataset.id) || null;
        const title = ((elNoteTitle && elNoteTitle.value) || '').trim() || 'Заметка';
        try { await mixApi.noteSet(id, title, (elNoteBody && elNoteBody.value) || ''); } catch (e2) { /* ignore */ }
        try { elNoteDialog.close(); } catch (e2) { /* ignore */ }
        loadNotes();
      });
    }
    if (elNoteCancel) elNoteCancel.addEventListener('click', () => { try { elNoteDialog.close(); } catch (e2) { /* ignore */ } });
    if (elBtnAddNote) elBtnAddNote.addEventListener('click', () => openNoteDialog(null));
    if (elBtnRefreshNotes) elBtnRefreshNotes.addEventListener('click', () => loadNotes());

    // --- Кошелёк: адреса для автозаполнения ---
    const elAddressesContent = document.getElementById('addressesContent');
    const elAddressDialog = document.getElementById('addressDialog');
    const ADDRESS_INPUTS = { label: 'addrLabel', name: 'addrName', street: 'addrStreet', city: 'addrCity', region: 'addrRegion', zip: 'addrZip', country: 'addrCountry', phone: 'addrPhone', email: 'addrEmail' };
    let editingAddressId = '';

    async function loadAddresses() {
      if (!elAddressesContent || !mixApi.addressList) return;
      let list = [];
      try { list = await mixApi.addressList(); } catch { list = []; }
      elAddressesContent.textContent = '';
      if (!Array.isArray(list) || !list.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.innerHTML = '<h3>Нет адресов</h3><p>Добавьте адрес, чтобы заполнять формы на сайтах</p>';
        elAddressesContent.appendChild(empty);
        return;
      }
      for (const a of list) {
        const row = document.createElement('div');
        row.className = 'password-item';
        const icon = document.createElement('span');
        icon.className = 'icon';
        icon.textContent = '🏠';
        const info = document.createElement('div');
        info.className = 'info';
        const name = document.createElement('div');
        name.className = 'site-name';
        name.textContent = a.label || 'Адрес';
        const sub = document.createElement('div');
        sub.className = 'username';
        sub.textContent = [a.street, a.city, a.zip, a.country].filter(Boolean).join(', ');
        info.append(name, sub);
        const fill = document.createElement('button');
        fill.type = 'button';
        fill.className = 'del';
        fill.title = 'Заполнить на странице';
        fill.setAttribute('aria-label', 'Заполнить адрес на странице');
        fill.textContent = '↵';
        fill.addEventListener('click', (e2) => { e2.stopPropagation(); fillAddressOnActiveTab(a); });
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'del';
        edit.title = 'Изменить';
        edit.setAttribute('aria-label', 'Изменить адрес');
        edit.textContent = '✎';
        edit.addEventListener('click', (e2) => { e2.stopPropagation(); openAddressDialog(a); });
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'del';
        del.title = 'Удалить';
        del.setAttribute('aria-label', 'Удалить адрес');
        del.textContent = '×';
        del.addEventListener('click', async (e2) => {
          e2.stopPropagation();
          try { await mixApi.addressDelete(a.id); } catch (e3) { /* ignore */ }
          loadAddresses();
        });
        row.append(icon, info, fill, edit, del);
        elAddressesContent.appendChild(row);
      }
    }

    function openAddressDialog(a) {
      if (!elAddressDialog) return;
      editingAddressId = (a && a.id) || '';
      for (const [k, id] of Object.entries(ADDRESS_INPUTS)) {
        const el = document.getElementById(id);
        if (el) el.value = (a && a[k]) || '';
      }
      try { elAddressDialog.showModal(); } catch (e2) { /* ignore */ }
    }

    async function fillAddressOnActiveTab(a) {
      const t = curTab();
      if (!t || !t.webview || !window.MIX_ADDRESS) { showShotToast('Нет активной вкладки'); return; }
      try {
        const n = await t.webview.executeJavaScript(window.MIX_ADDRESS.buildFillScript(a));
        showShotToast(n ? 'Адрес заполнен (' + n + ')' : 'Поля адреса не найдены');
      } catch (e2) { showShotToast('Не удалось заполнить адрес'); }
    }

    const elBtnAddAddress = document.getElementById('btnAddAddress');
    const elBtnRefreshAddresses = document.getElementById('btnRefreshAddresses');
    const elAddressSave = document.getElementById('addressSave');
    const elAddressCancel = document.getElementById('addressCancel');
    if (elBtnAddAddress) elBtnAddAddress.addEventListener('click', () => openAddressDialog(null));
    if (elBtnRefreshAddresses) elBtnRefreshAddresses.addEventListener('click', () => loadAddresses());
    if (elAddressSave) elAddressSave.addEventListener('click', async () => {
      const data = {};
      if (editingAddressId) data.id = editingAddressId;
      for (const [k, id] of Object.entries(ADDRESS_INPUTS)) {
        const el = document.getElementById(id);
        if (el) data[k] = el.value.trim();
      }
      let r = null;
      try { r = await mixApi.addressSet(data); } catch (e2) { r = null; }
      if (!r || !r.ok) { showShotToast(r && r.error === 'locked' ? 'Кошелёк заблокирован' : 'Не удалось сохранить адрес'); return; }
      if (elAddressDialog) { try { elAddressDialog.close(); } catch (e2) { /* ignore */ } }
      loadAddresses();
    });
    if (elAddressCancel) elAddressCancel.addEventListener('click', () => { try { elAddressDialog.close(); } catch (e2) { /* ignore */ } });

    // --- Кошелёк: одноразовые коды (TOTP) ---
    let otpCache = [];
    let otpTimer = null;
    function stopOtpTimer() { if (otpTimer) { clearInterval(otpTimer); otpTimer = null; } }
    function startOtpTimer() { stopOtpTimer(); otpTimer = setInterval(renderOtps, 1000); }

    function renderOtps() {
      if (!elOtpsContent) return;
      const now = Date.now();
      elOtpsContent.textContent = '';
      if (!otpCache.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.innerHTML = '<h3>Нет одноразовых кодов</h3><p>Доступны после разблокировки master-пароля</p>';
        elOtpsContent.appendChild(empty);
        return;
      }
      for (const o of otpCache) {
        const row = document.createElement('div');
        row.className = 'password-item';

        const icon = document.createElement('span');
        icon.className = 'icon';
        icon.textContent = '🔐';

        const info = document.createElement('div');
        info.className = 'info';
        const name = document.createElement('div');
        name.className = 'site-name';
        name.textContent = (o.issuer || 'TOTP') + (o.account ? ' · ' + o.account : '');
        const code = document.createElement('span');
        code.className = 'otp-code';
        code.textContent = '••• •••';
        if (window.MIX_TOTP && o.secret) {
          window.MIX_TOTP.totp(o.secret, now).then((c) => { code.textContent = c; }).catch(() => { code.textContent = '------'; });
        }
        const left = document.createElement('span');
        left.className = 'otp-left';
        left.textContent = (window.MIX_TOTP ? window.MIX_TOTP.secondsLeft(now) : 0) + 's';
        info.appendChild(name);
        info.appendChild(code);
        info.appendChild(left);

        const copy = document.createElement('button');
        copy.type = 'button';
        copy.className = 'del';
        copy.title = 'Скопировать';
        copy.setAttribute('aria-label', 'Скопировать код');
        copy.textContent = '⧉';
        copy.addEventListener('click', async (e2) => {
          e2.stopPropagation();
          try { await mixApi.copyText(code.textContent); showShotToast('Код скопирован'); } catch (e3) { /* ignore */ }
        });

        const edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'del';
        edit.title = 'Изменить';
        edit.textContent = '✎';
        edit.addEventListener('click', (e2) => { e2.stopPropagation(); openOtpDialog(o); });

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'del';
        del.title = 'Удалить';
        del.textContent = '×';
        del.addEventListener('click', async (e2) => {
          e2.stopPropagation();
          try { await mixApi.otpDelete(o.id); } catch (e3) { /* ignore */ }
          loadOtps();
        });

        row.appendChild(icon);
        row.appendChild(info);
        row.appendChild(copy);
        row.appendChild(edit);
        row.appendChild(del);
        elOtpsContent.appendChild(row);
      }
    }

    async function loadOtps() {
      if (!mixApi.otpList) return;
      try { otpCache = await mixApi.otpList(); } catch { otpCache = []; }
      renderOtps();
      startOtpTimer();
    }

    function openOtpDialog(o) {
      if (!elOtpDialog) return;
      elOtpDialog.dataset.id = o ? o.id : '';
      if (elOtpIssuer) elOtpIssuer.value = o ? (o.issuer || '') : '';
      if (elOtpAccount) elOtpAccount.value = o ? (o.account || '') : '';
      if (elOtpSecret) elOtpSecret.value = '';
      try { elOtpDialog.showModal(); } catch (e2) { /* ignore */ }
      setTimeout(() => { try { elOtpIssuer.focus(); } catch (e2) { /* ignore */ } }, 20);
    }

    if (elOtpSave) {
      elOtpSave.addEventListener('click', async () => {
        const id = (elOtpDialog && elOtpDialog.dataset.id) || null;
        const secret = ((elOtpSecret && elOtpSecret.value) || '').trim();
        if (!secret && !id) return;
        try { await mixApi.otpSet(id, (elOtpIssuer && elOtpIssuer.value) || '', (elOtpAccount && elOtpAccount.value) || '', secret); } catch (e2) { /* ignore */ }
        try { elOtpDialog.close(); } catch (e2) { /* ignore */ }
        loadOtps();
      });
    }
    if (elOtpCancel) elOtpCancel.addEventListener('click', () => { try { elOtpDialog.close(); } catch (e2) { /* ignore */ } });
    if (elBtnAddOtp) elBtnAddOtp.addEventListener('click', () => openOtpDialog(null));
    if (elBtnRefreshOtps) elBtnRefreshOtps.addEventListener('click', loadOtps);

    async function loadPasswords() {
      try {
        const passwords = await window.mixAPI.passwordsList();
        if (!passwords.length) {
          elPasswordsContent.innerHTML = `
            <div class="feature-content empty-state">
              <h3>Нет паролей</h3>
              <p>Сохраните пароли сайтов для автоматического входа</p>
            </div>
          `;
          return;
        }
        elPasswordsContent.innerHTML = passwords.map(p => `
          <div class="password-item" data-origin="${escapeAttr(p.origin)}" data-username="${escapeAttr(p.username)}">
            <span class="icon">🔒</span>
            <div class="info">
              <div class="site-name">${escapeHtml(p.siteName)}</div>
              <div class="username">${escapeHtml(p.username)}</div>
            </div>
            <span class="strength ${p.strength}">${p.strength === 'strong' ? 'Сильный' : p.strength === 'medium' ? 'Средний' : 'Слабый'}</span>
            <button class="remove-btn" data-remove="1">×</button>
          </div>
        `).join('');
        elPasswordsContent.querySelectorAll('.password-item').forEach((row) => {
          const origin = row.getAttribute('data-origin') || '';
          const username = row.getAttribute('data-username') || '';
          row.addEventListener('click', () => revealPassword(origin, username));
          const btn = row.querySelector('.remove-btn');
          if (btn) {
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              window.mixAPI.passwordDelete(origin, username).then(() => loadPasswords()).catch(() => {});
            });
          }
        });
      } catch (e) {
        elPasswordsContent.innerHTML = '<div class="feature-content empty-state"><h3>Ошибка</h3><p>Попробуйте позже</p></div>';
      }
    }

    // Показ пароля: копируем в буфер обмена, не выводя его на экран целиком.
    async function revealPassword(origin, username) {
      try {
        const res = await window.mixAPI.passwordGet(origin, username);
        if (!res || !res.success || !res.password) {
          showShotToast('❌ Пароль не найден', origin || '');
          return;
        }
        const copy = await window.mixAPI.copyText(res.password);
        showShotToast(copy && copy.ok ? '🔑 Пароль скопирован в буфер' : '🔑 Пароль: ' + res.password, origin || '');
      } catch (e2) {
        showShotToast('❌ Не удалось получить пароль');
      }
    }

    // Безопасный on-demand autofill: НЕ тихий; только по клику; сопоставление origin;
    // webview не имеет mixAPI; заполнение из оболочки через wv.executeJavaScript; не читаем значения обратно.
    async function autofillPassword() {
      const t = curTab();
      if (!t || !t.webview) { showShotToast('❌ Нет активной вкладки'); return; }
      let origin = '';
      try { origin = new URL((t.webview.getURL ? t.webview.getURL() : '') || t.url || '').origin; } catch { /* ignore */ }
      if (!origin) { showShotToast('❌ Не удалось определить сайт'); return; }
      try {
        const list = await mixApi.passwordsList();
        const match = (Array.isArray(list) ? list : []).filter((p) => p && p.origin === origin);
        if (!match.length) { showShotToast('🔑 Нет сохранённого пароля для ' + origin); return; }
        const p = match[0];
        const res = await mixApi.passwordGet(p.origin, p.username);
        if (!res || !res.success || !res.password) { showShotToast('❌ Не удалось получить пароль'); return; }
        const user = JSON.stringify(p.username || '');
        const pass = JSON.stringify(res.password);
        const script = `(function(user, pass){
          const pw = document.querySelector('input[type="password"]');
          let userEl = null;
          if (pw && pw.form) userEl = pw.form.querySelector('input[type="text"],input[type="email"],input[type="username"],input[name*="user" i],input[name*="email" i],input[name*="login" i],input[name*="account" i]');
          if (!userEl) userEl = document.querySelector('input[type="text"],input[type="email"],input[type="username"],input[name*="user" i],input[name*="email" i],input[name*="login" i]');
          function setVal(el, v){ if(!el) return; try { const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(el, v); } catch(e){ try{el.value=v;}catch(_){} } el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); }
          if (userEl) setVal(userEl, user);
          if (pw) setVal(pw, pass);
          return { filledUser: !!userEl, filledPass: !!pw };
        })(${user}, ${pass});`;
        const out = await t.webview.executeJavaScript(script);
        showShotToast(out && out.filledPass ? '🔑 Заполнено' : '⚠️ Поле пароля не найдено', origin);
      } catch (e2) { showShotToast('❌ Не удалось заполнить'); }
    }
    window.autofillPassword = autofillPassword;

    function generateSecurePassword() {
      // Используем crypto.randomBytes для генерации
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
      const length = 16;
      let password = '';
      const randomValues = new Uint8Array(length);
      crypto.getRandomValues(randomValues);
      for (let i = 0; i < length; i++) {
        password += chars[randomValues[i] % chars.length];
      }
      navigator.clipboard.writeText(password).then(() => showShotToast('Пароль скопирован', 'Скопировано в буфер обмена')).catch(() => showShotToast('Не удалось скопировать пароль', ''));
    }

    // History panel
    async function toggleHistory() {
      closeAllPanels();
      elHistoryPanel.classList.add('open');
      elHistorySearch.value = '';
      await loadHistory();
    }

    // --- Сохранённые сессии (именованные наборы вкладок) ---
    const SAVED_SESSIONS_KEY = 'mix.sessions.v1';
    function loadSavedSessions() {
      try {
        const arr = JSON.parse(localStorage.getItem(SAVED_SESSIONS_KEY) || '[]');
        return Array.isArray(arr) ? arr.filter((s) => s && s.id && Array.isArray(s.tabs)) : [];
      } catch { return []; }
    }
    function persistSavedSessions(list) {
      try { localStorage.setItem(SAVED_SESSIONS_KEY, JSON.stringify(list)); } catch { /* ignore */ }
    }
    function renderSavedSessionsSection() {
      const list = loadSavedSessions();
      const rows = list.map((s) => `
        <div class="history-item session-item" data-session-id="${escapeAttr(s.id)}">
          <span class="icon">🗂</span>
          <div class="info">
            <div class="title">${escapeHtml(s.name || 'Сессия')}</div>
            <div class="url">${s.tabs.length} вкладок · ${formatTime(s.createdAt || Date.now())}</div>
          </div>
          <button type="button" class="open-btn" data-session-restore title="Открыть" aria-label="Открыть сессию">▶</button>
          <button type="button" class="del" data-session-delete title="Удалить" aria-label="Удалить сессию">×</button>
        </div>`).join('');
      return `<div class="section-title session-head">
          <span>Сохранённые сессии</span>
          <button type="button" class="btn-ghost" data-session-save>Сохранить текущие</button>
        </div>
        ${rows || '<div class="ie-status session-empty">Нет сохранённых сессий</div>'}`;
    }

    function workspaceEntriesFromTabs() {
      return tabs
        .filter((t) => !t.incognito && t.url)
        .map((t) => ({ url: t.url, title: t.title || '', isPinned: !!t.pinned, groupId: t.groupId || null }));
    }

    async function saveWorkspace(name) {
      if (!name) return false;
      const entries = workspaceEntriesFromTabs();
      if (!entries.length) { showShotToast('Нет вкладок для сохранения'); return false; }
      const list = loadSavedSessions();
      const existing = list.find((s) => String(s.name).toLowerCase() === String(name).toLowerCase());
      if (existing) { existing.tabs = entries; existing.createdAt = Date.now(); }
      else list.unshift({ id: 's-' + Date.now().toString(36), name, createdAt: Date.now(), tabs: entries });
      persistSavedSessions(list);
      showShotToast('🗂 Сессия сохранена', name);
      return true;
    }

    async function openSavedSession(saved) {
      if (!saved || !Array.isArray(saved.tabs)) return;
      for (const entry of saved.tabs) {
        if (!entry || !entry.url) continue;
        const nid = await newTab(entry.url, false);
        const nt = tabs.find((x) => x.id === nid);
        if (nt) {
          if (entry.isPinned) nt.pinned = true;
          if (entry.groupId && groupById(entry.groupId)) nt.groupId = entry.groupId;
        }
      }
      renderTabs();
    }

    elHistoryContent.addEventListener('click', async (e) => {
      if (e.target.closest('[data-session-save]')) {
        const name = await askFolderName('Название сессии:');
        if (name && await saveWorkspace(name)) loadHistory();
        return;
      }

      const row = e.target.closest('.session-item');
      if (!row) return;
      const id = row.getAttribute('data-session-id');
      if (e.target.closest('[data-session-delete]')) {
        persistSavedSessions(loadSavedSessions().filter((s) => s.id !== id));
        loadHistory();
        return;
      }
      if (e.target.closest('[data-session-restore]') || e.target.closest('.info') || e.target === row) {
        const saved = loadSavedSessions().find((s) => s.id === id);
        if (saved) await openSavedSession(saved);
      }
    });

    // Недавно закрытые вкладки (общий стек с Ctrl+Shift+T) — восстановить можно любую.
    function renderClosedTabsSection() {
      if (!closedTabsStack.length) return '';
      const items = closedTabsStack.slice().reverse().map((c, i) => `
        <div class="history-item closed-item" data-closed-index="${i}">
          <span class="icon">↺</span>
          <div class="info">
            <div class="title">${escapeHtml(c.title || c.url || '')}</div>
            <div class="url">${escapeHtml(c.url || '')}</div>
          </div>
          <button type="button" class="del" title="Убрать из списка" aria-label="Убрать из списка">×</button>
        </div>`).join('');
      return `<div class="section-title history-subtitle">Недавно закрытые</div>${items}
        <div class="section-title history-subtitle history-subtitle-gap">История</div>`;
    }

    function bindClosedTabsSection() {
      elHistoryContent.querySelectorAll('.closed-item').forEach((item) => {
        const pos = () => closedTabsStack.length - 1 - (parseInt(item.getAttribute('data-closed-index'), 10) || 0);
        item.addEventListener('click', (e) => {
          if (e.target && e.target.closest && e.target.closest('.del')) return;
          const i = pos();
          const c = closedTabsStack[i];
          if (!c) return;
          closedTabsStack.splice(i, 1);
          newTab(c.url, !!c.tor, !!c.incognito);
          loadHistory();
        });
        const del = item.querySelector('.del');
        if (del) del.addEventListener('click', (e) => {
          e.stopPropagation();
          const i = pos();
          if (i >= 0) closedTabsStack.splice(i, 1);
          loadHistory();
        });
      });
    }

    async function loadHistory() {
      try {
        let history = await window.mixAPI.historyGet({});
        if (Array.isArray(history)) history.sort((a, b) => (b.lastVisit || 0) - (a.lastVisit || 0));
        const q = (elHistorySearch.value || '').trim().toLowerCase();
        if (q && Array.isArray(history)) history = history.filter((h) => {
          const s = String(h.url || '').toLowerCase() + ' ' + String(h.title || '').toLowerCase();
          return s.includes(q);
        });
        const sessionsHtml = renderSavedSessionsSection();
        const closedHtml = renderClosedTabsSection();
        if (!history || history.length === 0) {
          elHistoryContent.innerHTML = sessionsHtml + (closedHtml || `
            <div class="feature-content empty-state">
              <h3>Нет истории</h3>
              <p>Ваши посещённые сайты появятся здесь после навигации</p>
            </div>
          `);
          bindClosedTabsSection();
          return;
        }
        const historyItemHtml = (h) => `
          <div class="history-item" data-url="${escapeAttr(h.url)}">
            <span class="icon">🌐</span>
            <div class="info">
              <div class="title">${escapeHtml(h.title)}</div>
              <div class="url">${escapeHtml(h.url)}</div>
              <div class="time">${formatTime(h.lastVisit)} · ${h.visitCount} посещений</div>
            </div>
            <button type="button" class="del" title="Удалить из истории" aria-label="Удалить запись из истории">×</button>
          </div>
        `;
        let listHtml;
        const histGroups = (window.MIX_HISTORY_GROUPS && MIX_HISTORY_GROUPS.groupHistoryByDate)
          ? MIX_HISTORY_GROUPS.groupHistoryByDate(history)
          : null;
        if (histGroups && histGroups.length) {
          const tr = (s) => (window.MIX_I18N && MIX_I18N.translate) ? MIX_I18N.translate(s) : s;
          listHtml = histGroups.map((g) => `
            <div class="history-group">
              <div class="history-group-head">
                <span class="history-group-label">${escapeHtml(tr(g.label))}</span>
                <span class="history-group-count">${g.items.length}</span>
                <button type="button" class="history-group-del" data-from="${g.from}" data-to="${g.to === null ? '' : g.to}" title="Удалить этот период">${escapeHtml(tr('Удалить период'))}</button>
              </div>
              ${g.items.map(historyItemHtml).join('')}
            </div>
          `).join('');
        } else {
          listHtml = history.map(historyItemHtml).join('');
        }
        elHistoryContent.innerHTML = sessionsHtml + closedHtml + listHtml;
        elHistoryContent.querySelectorAll('.history-item:not(.closed-item):not(.session-item) .del').forEach((btn) => {
          btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const item = btn.closest('.history-item');
            try { await window.mixAPI.historyRemove(item.dataset.url); } catch (e2) { /* ignore */ }
            setTimeout(loadHistory, 120);
          });
        });
        elHistoryContent.querySelectorAll('.history-group-del').forEach((btn) => {
          btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const toRaw = btn.getAttribute('data-to');
            try {
              await window.mixAPI.historyRemoveRange(Number(btn.getAttribute('data-from')) || 0, toRaw === '' ? null : Number(toRaw));
            } catch (e2) { /* ignore */ }
            setTimeout(loadHistory, 120);
          });
        });
        bindClosedTabsSection();
        elHistoryContent.querySelectorAll('.history-item:not(.closed-item):not(.session-item)').forEach((item) => {
          // Без инлайн-onclick: клик → открыть вкладку; данные из data-* (атрибут-безопасные).
          item.addEventListener('click', (e) => {
            if (e.target && e.target.closest && e.target.closest('.del')) return;
            const url = item.getAttribute('data-url') || '';
            if (url) { try { window.mixAPI.loadHistoryUrl(url); } catch (e2) { /* ignore */ } }
          });
          item.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const titleEl = item.querySelector('.title');
            renderHistoryMenu(e.clientX, e.clientY, { url: item.getAttribute('data-url') || '', title: titleEl ? titleEl.textContent : '' });
          });
        });
        elHistorySearch.addEventListener('input', () => { if (elHistoryPanel.classList.contains('open')) loadHistory(); });
      } catch (e) {
        elHistoryContent.innerHTML = '<div class="feature-content empty-state"><h3>Ошибка</h3><p>Попробуйте позже</p></div>';
      }
    }

    function formatTime(timestamp) {
      const seconds = Math.floor((Date.now() - timestamp) / 1000);
      if (seconds < 60) return 'Только что';
      if (seconds < 3600) return Math.floor(seconds / 60) + ' мин назад';
      if (seconds < 86400) return Math.floor(seconds / 3600) + ' час назад';
      return Math.floor(seconds / 86400) + ' дн назад';
    }

    // Bookmarks panel
    async function toggleBookmarks() {
      closeAllPanels();
      elBookmarksPanel.classList.add('open');
      await loadBookmarks();
    }

    function sortTree(items) {
      if (!Array.isArray(items)) return items;
      return items.slice().sort((a, b) => {
        const fa = !!a.isFolder, fb = !!b.isFolder;
        if (fa !== fb) return fa ? -1 : 1;
        return String(a.title || '').localeCompare(String(b.title || ''));
      }).map((i) => (i.isFolder ? { ...i, children: sortTree(i.children) } : i));
    }
    function filterTree(items, q) {
      if (!Array.isArray(items)) return [];
      const out = [];
      for (const item of items) {
        if (!item) continue;
        const title = String(item.title || '').toLowerCase();
        const url = String(item.url || '').toLowerCase();
        if (item.isFolder) {
          const children = filterTree(item.children, q);
          if (children.length || (q && title.includes(q))) out.push({ ...item, children });
        } else if (!q || title.includes(q) || url.includes(q)) {
          out.push(item);
        }
      }
      return out;
    }
    // Секция «Список чтения» наверху панели закладок.
    async function renderReadingSection(q) {
      try {
        let items = await window.mixAPI.readingList();
        if (!Array.isArray(items)) return '';
        if (q) items = items.filter((e) => (String(e.url || '') + ' ' + String(e.title || '')).toLowerCase().includes(q));
        if (!items.length) return '';
        const tr = (s) => (window.MIX_I18N && MIX_I18N.translate) ? MIX_I18N.translate(s) : s;
        return `<div class="reading-section">
          <div class="history-group-head">
            <span class="history-group-label">📚 ${escapeHtml(tr('Список чтения'))}</span>
            <span class="history-group-count">${items.length}</span>
          </div>
          ${items.map((e) => `
            <div class="history-item reading-item" data-id="${escapeAttr(e.id)}" data-url="${escapeAttr(e.url)}">
              <span class="icon">📚</span>
              <div class="info">
                <div class="title">${escapeHtml(e.title)}</div>
                <div class="url">${escapeHtml(e.url)}</div>
              </div>
              <button type="button" class="del" title="Удалить из списка чтения" aria-label="Удалить из списка чтения">×</button>
            </div>`).join('')}
        </div>`;
      } catch (e2) { return ''; }
    }

    function bindReadingSection() {
      elBookmarksContent.querySelectorAll('.reading-item').forEach((item) => {
        item.addEventListener('click', (e) => {
          if (e.target && e.target.closest && e.target.closest('.del')) return;
          const url = item.getAttribute('data-url') || '';
          if (url) { try { window.mixAPI.loadHistoryUrl(url); } catch (e2) { /* ignore */ } }
        });
      });
      elBookmarksContent.querySelectorAll('.reading-item .del').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const item = btn.closest('.reading-item');
          try { await window.mixAPI.readingRemove(item.dataset.id); } catch (e2) { /* ignore */ }
          setTimeout(loadBookmarks, 120);
        });
      });
    }

    async function loadBookmarks() {
      try {
        let bookmarks = await window.mixAPI.bookmarksList();
        bookmarks = sortTree(bookmarks);
        const q = (elBookmarksSearch.value || '').trim().toLowerCase();
        const tree = q ? filterTree(bookmarks, q) : bookmarks;
        const readingHtml = await renderReadingSection(q);
        elBookmarksContent.innerHTML = readingHtml + renderBookmarkTree(tree, 'root', 0);
        bindReadingSection();
        if (q && !elBookmarksContent.children.length) {
          elBookmarksContent.innerHTML = `<div class="bookmark-tree empty-hint">Нет закладок, подходящих под «${escapeHtml(q)}»</div>`;
        }
      } catch (e) {
        elBookmarksContent.innerHTML = '<div class="feature-content empty-state"><h3>Ошибка</h3><p>Попробуйте позже</p></div>';
      }
    }
    elBookmarksSearch.addEventListener('input', () => {
      if (elBookmarksPanel.classList.contains('open')) loadBookmarks();
    });

    // --- Панель закладок (быстрый доступ под тулбаром) ---
    const elBookmarksBar = document.getElementById('bookmarksBar');
    const elBtnBookmarksBar = document.getElementById('btnBookmarksBar');

    function closeBookmarksBarMenu() {
      const m = document.getElementById('bbMenu');
      if (m) m.remove();
    }

    function openBookmarksBarFolder(folder, anchor) {
      closeBookmarksBarMenu();
      const menu = document.createElement('div');
      menu.className = 'bb-menu';
      menu.id = 'bbMenu';
      const addNode = (node, depth) => {
        if (!node) return;
        const pad = 10 + depth * 14;
        if (node.isFolder) {
          const head = document.createElement('div');
          head.className = 'bb-menu-folder';
          head.style.paddingLeft = pad + 'px';
          head.textContent = '📁 ' + (node.title || 'Папка');
          menu.appendChild(head);
          (node.children || []).forEach((c) => addNode(c, depth + 1));
        } else if (node.url) {
          const it = document.createElement('div');
          it.className = 'bb-menu-item';
          it.style.paddingLeft = pad + 'px';
          it.textContent = node.title || node.url;
          it.title = node.url;
          it.addEventListener('click', () => { closeBookmarksBarMenu(); newTab(node.url); });
          menu.appendChild(it);
        }
      };
      (folder.children || []).forEach((c) => addNode(c, 0));
      if (!menu.children.length) {
        const empty = document.createElement('div');
        empty.className = 'bb-menu-item';
        empty.textContent = 'Папка пуста';
        menu.appendChild(empty);
      }
      document.body.appendChild(menu);
      const r = anchor.getBoundingClientRect();
      menu.style.top = Math.round(r.bottom + 4) + 'px';
      menu.style.left = Math.round(Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8))) + 'px';
    }

    function bbInitial(s) {
      const t = String(s || '?').trim();
      return t ? t.charAt(0).toUpperCase() : '?';
    }
    function bbColor(u) {
      const s = String(u || '');
      let h = 0;
      for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
      const palette = ['#14b8a6', '#2563eb', '#f0b429', '#a855f7', '#ef4444', '#22c55e', '#f97316', '#06b6d4'];
      return palette[h % palette.length];
    }

    async function loadBookmarksBar() {
      if (!elBookmarksBar) return;
      if (!config || config.showBookmarksBar !== true) {
        elBookmarksBar.hidden = true;
        closeBookmarksBarMenu();
        return;
      }
      let items = [];
      try { items = await window.mixAPI.bookmarksList(); } catch { items = []; }
      elBookmarksBar.hidden = false;
      elBookmarksBar.textContent = '';
      const tree = sortTree(items || []);
      if (!tree.length) {
        const hint = document.createElement('span');
        hint.className = 'bb-empty';
        hint.textContent = 'Нет закладок';
        elBookmarksBar.appendChild(hint);
        return;
      }
      for (const item of tree) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bb-item';
        btn.title = item.isFolder ? (item.title || 'Папка') : ((item.title || '') + (item.url ? '\n' + item.url : ''));
        const ico = document.createElement('span');
        ico.className = 'bb-ico';
        if (item.isFolder) {
          ico.textContent = '📁';
        } else {
          ico.classList.add('avatar');
          ico.textContent = bbInitial(item.title || item.url);
          ico.style.background = bbColor(item.url);
        }
        const label = document.createElement('span');
        label.className = 'bb-label';
        label.textContent = item.title || (item.isFolder ? 'Папка' : (item.url || ''));
        btn.appendChild(ico);
        btn.appendChild(label);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (item.isFolder) openBookmarksBarFolder(item, btn);
          else if (item.url) newTab(item.url);
        });
        elBookmarksBar.appendChild(btn);
      }
    }

    if (elBtnBookmarksBar) {
      elBtnBookmarksBar.addEventListener('click', async () => {
        config.showBookmarksBar = !(config && config.showBookmarksBar === true);
        try { await mixApi.setConfig({ showBookmarksBar: !!config.showBookmarksBar }); } catch (e2) { /* ignore */ }
        loadBookmarksBar();
      });
    }
    document.addEventListener('click', (e) => {
      const menu = document.getElementById('bbMenu');
      if (menu && !menu.contains(e.target)) closeBookmarksBarMenu();
    });
    window.addEventListener('resize', closeBookmarksBarMenu);

    function renderBookmarkTree(children, parentId, depth) {
      if (!children || children.length === 0) return '';
      let html = '';
      for (const child of children) {
        if (child.isFolder) {
          html += `
            <div class="bookmark-item expanded" data-bm='${escapeHtml(JSON.stringify({ id: child.id }))}'>
              <span class="chevron">▸</span>
              <span class="bookmark-icon">📁</span>
              <span class="title">${escapeHtml(child.title)}</span>
              <button type="button" class="remove-btn" title="Удалить" aria-label="Удалить закладку">×</button>
            </div>
            <div class="bookmark-children">
              ${renderBookmarkTree(child.children, child.id, depth + 1)}
            </div>
          `;
        } else {
          html += `
            <div class="bookmark-item" data-bm='${escapeHtml(JSON.stringify({ id: child.id, url: child.url }))}'>
              <span class="bookmark-icon">🔖</span>
              <span class="title">${escapeHtml(child.title)}</span>
              <button type="button" class="remove-btn" title="Удалить" aria-label="Удалить закладку">×</button>
              <button type="button" class="bk-menu-trigger" title="Контекстное меню" aria-label="Контекстное меню закладки">⋮</button>
            </div>
          `;
        }
      }
      return html;
    }

    function openBookmarkInNewTab(url) {
      if (!url) return;
      newTab(url);
    }

    // Делегированные действия панели закладок (CSP: без inline-обработчиков).
    function bookmarkFromEvent(e) {
      const item = e.target.closest && e.target.closest('.bookmark-item');
      if (!item) return null;
      try { return { item, bm: JSON.parse(item.getAttribute('data-bm') || '{}') }; } catch { return { item, bm: {} }; }
    }
    elBookmarksContent.addEventListener('click', (e) => {
      const hit = bookmarkFromEvent(e);
      if (!hit) return;
      if (e.target.closest('.remove-btn')) { e.stopPropagation(); if (hit.bm.id) window.mixAPI.bookmarksRemove(hit.bm.id); return; }
      if (e.target.closest('.bk-menu-trigger')) { e.stopPropagation(); openBookmarkMenu(e, e.target.closest('.bk-menu-trigger')); return; }
      if (hit.bm.url) window.mixAPI.loadHistoryUrl(hit.bm.url);
      else if (hit.bm.id) window.mixAPI.bookmarksToggle(hit.bm.id);
    });
    elBookmarksContent.addEventListener('dblclick', (e) => {
      const hit = bookmarkFromEvent(e);
      if (hit && hit.bm.url) { e.stopPropagation(); openBookmarkInNewTab(hit.bm.url); }
    });

    function closeBkMenu() { elBkMenu.classList.remove('open'); }
    function openBookmarkMenu(e, btn) {
      const item = btn && btn.closest('.bookmark-item');
      if (!item || !item.hasAttribute('data-bm')) return;
      try {
        const bm = JSON.parse(item.getAttribute('data-bm'));
        renderBookmarkMenu(e.clientX, e.clientY, bm);
      } catch { /* ignore */ }
    }
    function renderBookmarkMenu(x, y, child) {
      elBkMenu.innerHTML = '';
      const addItem = (icon, label, action) => {
        const d = document.createElement('div');
        d.className = 'bk-menu-item';
        d.innerHTML = `<span class="bk-menu-icon" aria-hidden="true">${icon}</span><span>${escapeHtml(label)}</span>`;
        d.addEventListener('click', () => { closeBkMenu(); if (action) action(); });
        elBkMenu.appendChild(d);
      };
      if (child.url) addItem('🔗', 'Открыть в новой вкладке', () => { openBookmarkInNewTab(child.url); });
      addItem('➡️', 'Открыть в текущей вкладке', () => { window.mixAPI.loadHistoryUrl(child.url); });
      const sep = document.createElement('div');
      sep.className = 'ctx-separator';
      elBkMenu.appendChild(sep);
      addItem('🗑', 'Удалить закладку', () => { window.mixAPI.bookmarksRemove(child.id); loadBookmarks(); });
      elBkMenu.classList.add('open');
      const w = elBkMenu.offsetWidth || 200;
      elBkMenu.style.left = Math.max(8, Math.min(x, window.innerWidth - w - 12)) + 'px';
      elBkMenu.style.top = Math.max(8, Math.min(y, window.innerHeight - elBkMenu.offsetHeight - 12)) + 'px';
    }

    // --- Drag & Drop в панели закладок (перемещение по папкам) ---
    let bookmarksDragId = null;
    let bookmarksDragUrl = null;
    function _bkDragOver(e) {
      if (!bookmarksDragId) return;
      const item = e.target.closest('.bookmark-item');
      if (item && item.hasAttribute('data-bm') && item.dataset.bm !== bookmarksDragId) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        item.classList.add('bk-drag-over');
      }
    }
    function _bkDrop(e) {
      const item = e.target.closest('.bookmark-item');
      if (item && item.hasAttribute('data-bm') && bookmarksDragId) {
        e.preventDefault();
        try {
          const target = JSON.parse(item.getAttribute('data-bm'));
          if (target.id && target.id !== bookmarksDragId) {
            window.mixAPI.bookmarksMove(bookmarksDragId, target.id).then(() => loadBookmarks()).catch(() => { /* ignore */ });
          }
        } catch { /* ignore */ }
      }
      bookmarksDragId = null;
      document.querySelectorAll('.bookmark-item.bk-drag-over').forEach((el) => el.classList.remove('bk-drag-over'));
    }
    function _bkDragEnd() {
      bookmarksDragId = null;
      bookmarksDragUrl = null;
      document.querySelectorAll('.bookmark-item.bk-drag-over, .bookmark-item.bk-dragging').forEach((el) => el.classList.remove('bk-drag-over', 'bk-dragging'));
    }
    document.addEventListener('dragstart', (e) => {
      const item = e.target.closest('.bookmark-item');
      if (!item || !item.hasAttribute('data-bm')) return;
      const bm = JSON.parse(item.getAttribute('data-bm'));
      bookmarksDragId = bm.id;
      bookmarksDragUrl = bm.url || null;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', bookmarksDragId);
      setTimeout(() => item.classList.add('bk-dragging'), 0);
    }, true);
    document.addEventListener('dragover', _bkDragOver, true);
    document.addEventListener('drop', _bkDrop, true);
    document.addEventListener('dragend', _bkDragEnd, true);
    document.addEventListener('drop', (e) => {
      if (bookmarksDragId && bookmarksDragUrl && e.target.closest('.tabs-bar')) {
        e.preventDefault();
        newTab(bookmarksDragUrl);
      }
      bookmarksDragId = null;
      bookmarksDragUrl = null;
    }, true);
    // Дроп закладки на адресную строку — заполняем её
    document.addEventListener('drop', (e) => {
      if (bookmarksDragId && bookmarksDragUrl && elAddress && (e.target === elAddress || e.target.closest('.address-wrap'))) {
        e.preventDefault();
        elAddress.value = bookmarksDragUrl;
        updateAddressClear();
        elAddress.focus();
      }
    }, true);

    async function addBookmark() {
      const t = curTab();
      if (!t) return;
      const result = await window.mixAPI.bookmarksAdd(t.url, t.title);
      if (result.success) {
        showShotToast('Закладка добавлена', '');
        loadBookmarks();
      }
    }

    function askFolderName(label, inputType) {
      return new Promise(resolve => {
        const dlg = document.createElement('dialog');
        dlg.className = 'mix-dialog';
        const title = document.createElement('label');
        title.className = 'mix-dialog-title';
        title.textContent = label;
        title.id = 'mixDialogLabel';
        dlg.setAttribute('aria-labelledby', title.id);
        const input = document.createElement('input');
        input.type = inputType || 'text'; input.className = 'mix-dialog-input';
        const row = document.createElement('div'); row.className = 'mix-dialog-actions';
        const ok = document.createElement('button'); ok.type = 'button'; ok.textContent = 'ОК';
        const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Отмена';
        const close = (val) => { try { dlg.close(); } catch (e2) {} dlg.remove(); resolve(val); };
        ok.addEventListener('click', () => close((input.value || '').trim()));
        cancel.addEventListener('click', () => close(null));
        input.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); close((input.value || '').trim()); }
          else if (e.key === 'Escape') { e.preventDefault(); close(null); }
        });
        dlg.addEventListener('cancel', e => { e.preventDefault(); close(null); });
        row.appendChild(ok); row.appendChild(cancel);
        dlg.appendChild(title); dlg.appendChild(input); dlg.appendChild(row);
        document.body.appendChild(dlg);
        dlg.showModal(); input.focus();
      });
    }

    async function createBookmarkFolder() {
      const name = await askFolderName('Название папки:');
      if (name) {
        await window.mixAPI.bookmarksCreateFolder(name);
        loadBookmarks();
      }
    }

    // Downloads panel
    async function toggleDownloads() {
      closeAllPanels();
      elDownloadsPanel.classList.add('open');
      startDownloadsRefresh();
      await loadDownloads();
    }
    let downloadsRefreshTimer = null;
    function startDownloadsRefresh() {
      stopDownloadsRefresh();
      downloadsRefreshTimer = setInterval(() => { if (document.getElementById('downloadsPanel').classList.contains('open')) loadDownloads().catch(() => { /* ignore */ }); }, 5000);
    }
    function stopDownloadsRefresh() { if (downloadsRefreshTimer) { clearInterval(downloadsRefreshTimer); downloadsRefreshTimer = null; } }

    async function loadDownloads() {
      try {
        const result = await window.mixAPI.downloadsList();
        let html = '';

        if (result.active && result.active.length > 0) {
          html += result.active.map(d => `
            <div class="download-item">
              <span class="icon">${d.paused ? '⏸' : '⏬'}</span>
              <div class="info">
                <div class="name">${escapeHtml(d.filename)}</div>
                <div class="progress-bar">
                  <div class="progress" data-progress="${d.progress || 0}"></div>
                </div>
                <div class="status">${d.paused ? 'Пауза' : 'Загрузка'} · ${d.progress || 0}%</div>
              </div>
              ${d.paused
                ? `<button type="button" class="open-btn" title="Возобновить" data-dl-action="resume" data-dl-id="${escapeAttr(d.id)}">▶</button>`
                : `<button type="button" class="open-btn" title="Пауза" data-dl-action="pause" data-dl-id="${escapeAttr(d.id)}">⏸</button>`}
              <button type="button" class="remove-btn" title="Отмена" data-dl-action="cancel" data-dl-id="${escapeAttr(d.id)}">✕</button>
            </div>
          `).join('');
        }

        if (result.completed && result.completed.length > 0) {
          html += result.completed.map(d => `
            <div class="download-item">
              <span class="icon">✓</span>
              <div class="info">
                <div class="name">${escapeHtml(d.filename)}</div>
                <div class="size">${formatSize(d.size)}</div>
                <div class="status">Завершено</div>
              </div>
              <button type="button" class="open-btn" title="Открыть файл" data-dl-action="open" data-dl-id="${escapeAttr(d.id)}">📂</button>
              <button type="button" class="reveal-btn" title="Показать в папке" data-dl-action="reveal" data-dl-id="${escapeAttr(d.id)}">📁</button>
              <button type="button" class="remove-btn" title="Убрать из списка" data-dl-action="remove" data-dl-id="${escapeAttr(d.id)}">×</button>
            </div>
          `).join('');
        }

        if (html === '') {
          elDownloadsContent.innerHTML = `
            <div class="feature-content empty-state">
              <h3>Нет загрузок</h3>
              <p>Начните загрузку из других приложений, чтобы увидеть здесь</p>
            </div>
          `;
        } else {
          elDownloadsContent.innerHTML = html;
          // Ширина прогресса задаётся через CSSOM (CSP: без inline style-атрибутов).
          elDownloadsContent.querySelectorAll('.progress[data-progress]').forEach((bar) => {
            const pct = parseInt(bar.getAttribute('data-progress'), 10);
            bar.style.width = (isNaN(pct) ? 0 : Math.min(100, Math.max(0, pct))) + '%';
          });
        }
      } catch (e) {
        elDownloadsContent.innerHTML = '<div class="feature-content empty-state"><h3>Ошибка</h3><p>Попробуйте позже</p></div>';
      }
    }

    // Делегированные действия панели загрузок (CSP: без inline-обработчиков).
    elDownloadsContent.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('[data-dl-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-dl-action');
      const id = btn.getAttribute('data-dl-id') || '';
      const map = {
        resume: 'downloadsResume', pause: 'downloadsPause', cancel: 'downloadsCancel',
        open: 'downloadsOpen', reveal: 'downloadsShowInFolder', remove: 'downloadsRemove',
      };
      const fn = window.mixAPI[map[action]];
      if (typeof fn === 'function') {
        fn(id);
        if (['resume', 'pause', 'cancel', 'remove'].includes(action)) {
          setTimeout(() => loadDownloads().catch(() => { /* ignore */ }), 300);
        }
      }
    });

    function formatSize(bytes) {
      if (bytes === 0) return '0 B';
      const k = 1024;
      const sizes = ['B', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // --- Плейлист (Brave Playlist): сохранённые медиа со страниц ---
    const elPlaylistPanel = document.getElementById('playlistPanel');
    const elPlaylistList = document.getElementById('playlistList');
    const elPlaylistPlayer = document.getElementById('playlistPlayer');

    async function togglePlaylist() {
      closeAllPanels();
      elPlaylistPanel.classList.add('open');
      await renderPlaylist();
    }
    async function renderPlaylist() {
      if (!elPlaylistList) return;
      let list = [];
      try { list = await mixApi.playlistList(); } catch (e2) { list = []; }
      elPlaylistList.textContent = '';
      if (!Array.isArray(list) || !list.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.innerHTML = '<h3>Плейлист пуст</h3><p>Правый клик по видео или аудио на странице → «Добавить в плейлист»</p>';
        elPlaylistList.appendChild(empty);
        return;
      }
      for (const item of list) {
        const row = document.createElement('div');
        row.className = 'playlist-item';
        const icon = document.createElement('span');
        icon.className = 'pl-icon';
        icon.textContent = item.kind === 'audio' ? '🎵' : '🎬';
        const title = document.createElement('span');
        title.className = 'pl-title';
        title.textContent = item.title;
        title.title = item.url;
        const play = document.createElement('button');
        play.type = 'button';
        play.className = 'pl-btn';
        play.textContent = '▶';
        play.title = 'Играть';
        play.addEventListener('click', () => playPlaylistItem(item));
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'pl-btn pl-del';
        del.textContent = '✕';
        del.title = 'Удалить';
        del.addEventListener('click', async () => {
          try { await mixApi.playlistRemove(item.id); } catch (e2) { /* ignore */ }
          renderPlaylist();
        });
        row.append(icon, title, play, del);
        elPlaylistList.appendChild(row);
      }
    }
    function playPlaylistItem(item) {
      if (!elPlaylistPlayer || !item) return;
      elPlaylistPlayer.src = item.url;
      elPlaylistPlayer.play().catch(() => { /* автоплей может быть запрещён */ });
    }
    async function addToPlaylist(media, t) {
      if (!media || !media.src) return;
      let res = null;
      try { res = await mixApi.playlistAdd({ url: media.src, title: media.title || (t && t.title) || '', kind: media.kind }); } catch (e2) { res = null; }
      showShotToast(res && res.ok ? '🎬 Добавлено в плейлист' : 'Не удалось добавить в плейлист');
      if (res && res.ok) renderPlaylist();
    }
    const elBtnPlaylistClear = document.getElementById('btnPlaylistClear');
    if (elBtnPlaylistClear) elBtnPlaylistClear.addEventListener('click', async () => {
      try { await mixApi.playlistClear(); } catch (e2) { /* ignore */ }
      renderPlaylist();
    });
    const elBtnPlaylistRefresh = document.getElementById('btnPlaylistRefresh');
    if (elBtnPlaylistRefresh) elBtnPlaylistRefresh.addEventListener('click', () => renderPlaylist());

    // --- Пользовательские горячие клавиши ---
    // База остаётся в основном обработчике; здесь хранятся только переопределения.
    const SHORTCUTS_KEY = 'mix.shortcuts.v1';
    const SHORTCUT_LABELS = {
      'new-tab': 'Новая вкладка',
      'close-tab': 'Закрыть вкладку',
      'focus-address': 'Фокус в адресную строку',
      'find': 'Найти на странице',
      'find-next': 'Следующее совпадение',
      'reload': 'Обновить страницу',
      'hard-reload': 'Обновить без кэша',
      'back': 'Назад',
      'forward': 'Вперёд',
      'next-tab': 'Следующая вкладка',
      'prev-tab': 'Предыдущая вкладка',
      'history': 'История',
      'downloads': 'Загрузки',
      'bookmarks': 'Закладки',
      'passwords': 'Пароли',
      'settings': 'Настройки',
      'tab-search': 'Поиск по вкладкам',
      'user-data': 'Поиск по данным',
      'shortcuts': 'Комбинации клавиш',
      'restore-tab': 'Восстановить вкладку',
      'zoom-in': 'Увеличить масштаб',
      'zoom-out': 'Уменьшить масштаб',
      'zoom-reset': 'Сбросить масштаб',
      'print': 'Печать',
      'save-pdf': 'Сохранить как PDF',
      'new-window': 'Новое окно',
      'zen': 'Zen-режим',
      'devtools': 'DevTools',
      'bookmark-page': 'Добавить в закладки',
    };
    const SHORTCUT_DEFAULTS = {
      'new-tab': ['Ctrl+T'],
      'close-tab': ['Ctrl+W'],
      'focus-address': ['Ctrl+L', 'Alt+D', 'Ctrl+K'],
      'find': ['Ctrl+F'],
      'find-next': ['F3'],
      'reload': ['Ctrl+R', 'F5'],
      'hard-reload': ['Ctrl+Shift+R'],
      'back': ['Alt+ArrowLeft'],
      'forward': ['Alt+ArrowRight'],
      'next-tab': ['Ctrl+Tab'],
      'prev-tab': ['Ctrl+Shift+Tab'],
      'history': ['Ctrl+H'],
      'downloads': ['Ctrl+J'],
      'bookmarks': ['Ctrl+Shift+B'],
      'passwords': ['Ctrl+Shift+L'],
      'settings': ['Ctrl+Shift+S'],
      'tab-search': ['Ctrl+Shift+A'],
      'user-data': ['Ctrl+Shift+F'],
      'shortcuts': ['Ctrl+/'],
      'restore-tab': ['Ctrl+Shift+T'],
      'zoom-in': ['Ctrl+='],
      'zoom-out': ['Ctrl+-'],
      'zoom-reset': ['Ctrl+0'],
      'print': ['Ctrl+P'],
      'save-pdf': ['Ctrl+Shift+P'],
      'new-window': ['Ctrl+Shift+N'],
      'zen': ['F8'],
      'devtools': ['F12'],
      'bookmark-page': ['Ctrl+D'],
    };
    const SHORTCUT_ACTIONS = {
      'new-tab': () => newTab(),
      'close-tab': () => { if (activeTabId) closeTab(activeTabId); },
      'focus-address': () => { elAddress.focus(); elAddress.select(); },
      'find': () => openFind(),
      'find-next': () => { if (elFindPanel.classList.contains('open')) runFind(true); else openFind(); },
      'reload': () => reload(),
      'hard-reload': () => hardReload(),
      'back': () => goBack(),
      'forward': () => goForward(),
      'next-tab': () => cycleTab(1),
      'prev-tab': () => cycleTab(-1),
      'history': () => toggleHistory(),
      'downloads': () => toggleDownloads(),
      'bookmarks': () => toggleBookmarks(),
      'passwords': () => togglePasswords(),
      'settings': () => elModal.classList.add('open'),
      'tab-search': () => toggleTabSearch(),
      'user-data': () => { if (elUdsModal.style.display === 'flex') closeUserDataSearch(); else openUserDataSearch(); },
      'shortcuts': () => toggleShortcuts(),
      'restore-tab': () => restoreClosedTab(),
      'zoom-in': () => zoomTab(ZOOM_STEP),
      'zoom-out': () => zoomTab(-ZOOM_STEP),
      'zoom-reset': () => resetZoom(),
      'print': () => printActivePage(),
      'save-pdf': () => printPageToPdf(),
      'new-window': () => openNewWindow(),
      'zen': () => toggleZen(),
      'devtools': () => {
        const wv = curTab() && curTab().webview;
        if (!wv) return;
        try {
          if (typeof wv.isDevToolsOpened === 'function' && wv.isDevToolsOpened()) wv.closeDevTools();
          else wv.openDevTools();
        } catch (e2) { /* ignore */ }
      },
      'bookmark-page': () => addBookmark(),
    };
    function cycleTab(delta) {
      if (tabs.length < 2) return;
      const idx = tabs.findIndex((t) => t.id === activeTabId);
      const next = tabs[(idx + delta + tabs.length) % tabs.length];
      if (next) setActiveTab(next.id);
    }
    function loadShortcutOverrides() {
      try {
        const v = JSON.parse(localStorage.getItem(SHORTCUTS_KEY) || '{}');
        return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
      } catch { return {}; }
    }
    function persistShortcutOverrides(v) { try { localStorage.setItem(SHORTCUTS_KEY, JSON.stringify(v)); } catch { /* ignore */ } }
    function parseCombo(str) {
      const parts = String(str || '').toLowerCase().split('+').map((s) => s.trim()).filter(Boolean);
      const key = parts.pop() || '';
      return { ctrl: parts.includes('ctrl'), alt: parts.includes('alt'), shift: parts.includes('shift'), meta: parts.includes('meta'), key };
    }
    function sameCombo(a, b) {
      return a.ctrl === b.ctrl && a.alt === b.alt && a.shift === b.shift && a.meta === b.meta && a.key === b.key;
    }
    function eventToCombo(e) {
      const parts = [];
      if (e.ctrlKey) parts.push('Ctrl');
      if (e.altKey) parts.push('Alt');
      if (e.shiftKey) parts.push('Shift');
      if (e.metaKey) parts.push('Meta');
      let k = e.key === ' ' ? 'Space' : e.key;
      if (k && k.length === 1) k = k.toUpperCase();
      parts.push(k);
      return parts.join('+');
    }
    function comboMatches(combo, e) {
      if (combo.ctrl !== e.ctrlKey || combo.alt !== e.altKey || combo.shift !== e.shiftKey || combo.meta !== e.metaKey) return false;
      const ek = String(e.key || '').toLowerCase();
      const ck = combo.key;
      if (ck === '+' || ck === '=') return ek === '+' || ek === '=';
      if (ck === '/') return ek === '/' || ek === '?';
      return ck === ek;
    }
    function customShortcutFor(e) {
      const overrides = loadShortcutOverrides();
      for (const action of Object.keys(overrides)) {
        for (const combo of overrides[action] || []) {
          if (comboMatches(parseCombo(combo), e)) return action;
        }
      }
      return null;
    }
    function blockedDefaultFor(e) {
      const overrides = loadShortcutOverrides();
      for (const action of Object.keys(overrides)) {
        const customs = (overrides[action] || []).map(parseCombo);
        for (const def of SHORTCUT_DEFAULTS[action] || []) {
          const combo = parseCombo(def);
          if (customs.some((c) => sameCombo(c, combo))) continue;
          if (comboMatches(combo, e)) return action;
        }
      }
      return null;
    }

    let recordingShortcut = null;
    document.addEventListener('keydown', (e) => {
      if (!recordingShortcut) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') { recordingShortcut = null; renderShortcutSettings(); return; }
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      const combo = eventToCombo(e);
      const overrides = loadShortcutOverrides();
      overrides[recordingShortcut] = [combo];
      persistShortcutOverrides(overrides);
      showShotToast('⌨ ' + combo, SHORTCUT_LABELS[recordingShortcut] || recordingShortcut);
      recordingShortcut = null;
      renderShortcutSettings();
    }, true);

    function renderShortcutSettings() {
      const box = document.getElementById('shortcutsList');
      if (!box) return;
      const overrides = loadShortcutOverrides();
      box.innerHTML = Object.keys(SHORTCUT_LABELS).map((action) => {
        const custom = overrides[action];
        const combos = (custom && custom.length ? custom : (SHORTCUT_DEFAULTS[action] || [])).join(' / ');
        return `<div class="shortcut-row" data-shortcut="${escapeAttr(action)}">
          <span class="shortcut-label">${escapeHtml(SHORTCUT_LABELS[action])}</span>
          <kbd class="shortcut-kbd">${escapeHtml(combos)}</kbd>
          <button type="button" class="btn-ghost" data-shortcut-record>${recordingShortcut === action ? 'Нажмите…' : 'Изменить'}</button>
          ${custom ? '<button type="button" class="btn-ghost" data-shortcut-reset title="Сбросить">×</button>' : ''}
        </div>`;
      }).join('');
    }
    document.addEventListener('click', (e) => {
      const row = e.target.closest && e.target.closest('.shortcut-row');
      if (!row) return;
      const action = row.getAttribute('data-shortcut');
      if (e.target.closest('[data-shortcut-record]')) {
        recordingShortcut = action;
        renderShortcutSettings();
      } else if (e.target.closest('[data-shortcut-reset]')) {
        const overrides = loadShortcutOverrides();
        delete overrides[action];
        persistShortcutOverrides(overrides);
        renderShortcutSettings();
      }
    }, true);

    // --- Клавиатурные сокращения ---
    document.addEventListener('keydown', (e) => {
      // Пользовательские переопределения идут первыми и побеждают дефолтные.
      const customAction = customShortcutFor(e);
      if (customAction && SHORTCUT_ACTIONS[customAction]) {
        e.preventDefault();
        e.stopPropagation();
        SHORTCUT_ACTIONS[customAction]();
        return;
      }
      if (blockedDefaultFor(e)) { e.preventDefault(); e.stopPropagation(); return; }

      // Ctrl+Shift+F — поиск по данным пользователя (Книги, История, Пароли)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        if (elUdsModal.style.display === 'flex') closeUserDataSearch();
        else openUserDataSearch();
      }
      // Ctrl+Shift+A — поиск по открытым вкладкам
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        toggleTabSearch();
      }
      // F8 — Zen-режим (скрыть/показать верхнюю панель)
      if (e.key === 'F8') { e.preventDefault(); toggleZen(); }
      // F12 — переключение DevTools активной вкладки
      if (e.key === 'F12') {
        e.preventDefault();
        const wv = curTab() && curTab().webview;
        if (wv) {
          try {
            if (typeof wv.isDevToolsOpened === 'function' && wv.isDevToolsOpened()) { wv.closeDevTools(); }
            else { wv.openDevTools(); }
          } catch (e2) { /* ignore */ }
        }
      }
      // Ctrl+P — печать страницы (нативный диалог); Ctrl+Shift+P — сохранить страницу как PDF
      if (e.ctrlKey && (e.key === 'P' || e.key === 'p')) {
        e.preventDefault();
        if (e.shiftKey) printPageToPdf();
        else printActivePage();
      }
      // Ctrl+/ — панель комбинаций клавиш
      if (e.ctrlKey && (e.key === '/' || e.key === '?')) { e.preventDefault(); toggleShortcuts(); }
      // Ctrl+Shift+T — восстановить закрытую вкладку
      if (e.ctrlKey && e.shiftKey && (e.key === 'T' || e.key === 't')) { e.preventDefault(); restoreClosedTab(); }
      // Ctrl+W закрыть вкладку; Ctrl+Shift+W зарезервирован (не дублировать).
      if (e.ctrlKey && !e.shiftKey && (e.key === 'W' || e.key === 'w')) { e.preventDefault(); if (activeTabId) closeTab(activeTabId); }
      // Ctrl+L / Alt+L — фокус в адресную строку
      if ((e.ctrlKey || e.altKey) && !e.shiftKey && (e.key === 'l' || e.key === 'L')) { e.preventDefault(); elAddress.focus(); elAddress.select(); }
      // Ctrl+K / Ctrl+E — фокус в адресную строку
      if (e.ctrlKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); elAddress.focus(); elAddress.select(); }
      if (e.ctrlKey && !e.shiftKey && (e.key === 'e' || e.key === 'E')) { e.preventDefault(); elAddress.focus(); }
      // Alt+D — фокус в адресную строку (стандарт)
      if (e.altKey && !e.ctrlKey && !e.shiftKey && (e.key === 'd' || e.key === 'D')) { e.preventDefault(); elAddress.focus(); elAddress.select(); }
      // Shift+Esc — диспетчер задач вкладок (до общего обработчика Escape ниже).
      if (e.shiftKey && !e.ctrlKey && !e.altKey && e.key === 'Escape') { e.preventDefault(); toggleTaskManager(); return; }
      // Ctrl+T — новая вкладка
      if (e.ctrlKey && !e.shiftKey && (e.key === 'T' || e.key === 't')) { e.preventDefault(); newTab(); }
      // F5 / Ctrl+R — обновить страницу; Ctrl+Shift+R — жёсткая перезагрузка без кэша
      if (e.ctrlKey && e.shiftKey && (e.key === 'R' || e.key === 'r')) { e.preventDefault(); hardReload(); }
      else if (e.key === 'F5' || (e.ctrlKey && (e.key === 'r' || e.key === 'R'))) { e.preventDefault(); reload(); }
      // Alt+← / Alt+→ — назад / вперёд
      if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); goBack(); }
      if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); goForward(); }
      // Масштаб страницы (Ctrl + / Ctrl - / Ctrl 0)
      if (e.ctrlKey && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomTab(ZOOM_STEP); }
      if (e.ctrlKey && e.key === '-') { e.preventDefault(); zoomTab(-ZOOM_STEP); }
      if (e.ctrlKey && e.key === '0') { e.preventDefault(); resetZoom(); }
      // Найти на странице: Ctrl+F открыть, F3 дальше, Shift+F3 предыдущее
      if (e.ctrlKey && !e.shiftKey && e.key === 'f') { e.preventDefault(); openFind(); }
      if (e.key === 'F3') {
        e.preventDefault();
        if (elFindPanel.classList.contains('open')) runFind(!e.shiftKey);
        else openFind();
      }
      // Ctrl+Shift+L — пароли
      if (e.ctrlKey && e.shiftKey && (e.key === 'l' || e.key === 'L')) { e.preventDefault(); togglePasswords(); }
      // Ctrl+Shift+S — настройки
      if (e.ctrlKey && e.shiftKey && (e.key === 's' || e.key === 'S')) { e.preventDefault(); elModal.classList.add('open'); }
      // Ctrl+Shift+B — панель закладок
      if (e.ctrlKey && e.shiftKey && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); toggleBookmarks(); }
      // Ctrl+Shift+N — новое окно
      if (e.ctrlKey && e.shiftKey && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); openNewWindow(); }
      // Ctrl+Tab / Ctrl+Shift+Tab — следующая / предыдущая вкладка
      if (e.ctrlKey && e.key === 'Tab') {
        e.preventDefault();
        const idx = tabs.findIndex((t) => t.id === activeTabId);
        if (tabs.length > 1) {
          const next = e.shiftKey ? tabs[(idx - 1 + tabs.length) % tabs.length] : tabs[(idx + 1) % tabs.length];
          if (next) setActiveTab(next.id);
        }
      }
      // Ctrl+Shift+H — история; Ctrl+D — добавить закладку; Ctrl+Shift+J — загрузки
      if (e.ctrlKey && e.shiftKey && (e.key === 'h' || e.key === 'H')) { e.preventDefault(); toggleHistory(); }
      else if (e.ctrlKey && !e.shiftKey && e.key === 'h') { e.preventDefault(); toggleHistory(); }
      if (e.ctrlKey && !e.shiftKey && e.key === 'd') { e.preventDefault(); addBookmark(); }
      if (e.ctrlKey && e.shiftKey && (e.key === 'j' || e.key === 'J')) { e.preventDefault(); toggleDownloads(); }
      else if (e.ctrlKey && !e.shiftKey && e.key === 'j') { e.preventDefault(); toggleDownloads(); }
      if (e.key === 'Escape') { closeAllPanels(); closeShortcuts(); closeClearData(); closeZoomPopover(); closeShieldsPanel(); closeTaskManager(); closeShotEditor(); closeSecurityViewer(); closeNewsFeed(); closeUserDataSearch(); closeTabSearch(); closeAppMenu(); hideHttpsWarning(); hideAutocomplete(); closeWvMenu(); closeOnboard(); }
    });

    // Клик вне панелей закрывает их
    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('feature-panel')) {
        closeAllPanels();
      }
    });
    document.addEventListener('click', (e) => {
      if (!elAutocomplete.contains(e.target) && e.target !== elAddress) hideAutocomplete();
      if (!elWvMenu.contains(e.target)) closeWvMenu();
      if (elShieldsPanel && !elShieldsPanel.hidden && !elShieldsPanel.contains(e.target) && !(elBtnShields && elBtnShields.contains(e.target))) closeShieldsPanel();
      if (elOnboardBackdrop && elOnboardBackdrop.style.display === 'flex' && !elOnboardBackdrop.contains(e.target)) closeOnboard();
      if (!elBkMenu.contains(e.target)) closeBkMenu();
      if (!elHistMenu.contains(e.target)) closeHistMenu();
    });

    // Страница входа/OAuth (зеркало scripts/auth-policy.js, укороченно):
    // фингерпринт-спуф и косметику на таких страницах не применяем, а над
    // ними показываем подсказку «Открыть в системном браузере».
    function isAuthTabUrl(rawUrl) {
      try {
        const u = new URL(String(rawUrl || ''));
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
        const h = u.hostname.toLowerCase();
        if (/(^|\.)accounts\.google\.|(^|\.)passport\.yandex\.|(^|\.)(id|oauth)\.vk\.com$|(^|\.)(account|login|auth|id)\.mail\.ru$|(^|\.)login\.microsoftonline\.com$|(^|\.)login\.live\.com$|(^|\.)appleid\.apple\.com$|(^|\.)(login|log-in|signin|sign-in|auth|oauth|oauth2|accounts|account|passport|sso)\./.test(h)) return true;
        return /\/(login|log-in|signin|sign-in|oauth2?|authorize|auth)(\/|$)/i.test(u.pathname || '');
      } catch (e2) { return false; }
    }

    // Косметическая фильтрация: скрываем типовые рекламные контейнеры.
    // Селекторы намеренно консервативные, чтобы не прятать легитимные блоки
    // (префиксы через [class^=]/[class*= " ..."], а не произвольную подстроку).
    const COSMETIC_CSS = `
      .adsbygoogle, ins.adsbygoogle,
      iframe[src*="doubleclick.net"], iframe[src*="googlesyndication.com"], iframe[src*="amazon-adsystem.com"],
      [id^="google_ads"], [id^="div-gpt-ad"], [id^="aswift_"], [id^="taboola-"], [id^="criteo-"],
      [data-ad-slot], [data-ad-client], [data-google-query-id],
      .taboola, .outbrain, .trc_related_container, .OUTBRAIN,
      [aria-label="Advertisement" i], [aria-label="Реклама" i],
      [class*="advertisement" i],
      [class^="ad-banner" i], [class*=" ad-banner" i],
      [class^="ad-slot" i], [class*=" ad-slot" i]
    { display: none !important; }
    `;

    // --- Предупреждение перед незащищённым HTTP ---
    const elHttpsWarning = document.getElementById('httpsWarning');
    const elHttpsWarningText = document.getElementById('httpsWarningText');
    const elHttpsGoSecure = document.getElementById('httpsGoSecure');
    const elHttpsProceed = document.getElementById('httpsProceed');
    const elHttpsCancel = document.getElementById('httpsCancel');
    let pendingHttpUrl = null;

    function showHttpsWarning(url) {
      pendingHttpUrl = url;
      let host = url;
      try { host = new URL(url).host; } catch { /* ignore */ }
      if (elHttpsWarningText) {
        elHttpsWarningText.textContent = config.lang === 'en'
          ? host + ' — the connection without HTTPS is not encrypted.'
          : host + ' — соединение без HTTPS не шифруется.';
      }
      if (elHttpsWarning) elHttpsWarning.hidden = false;
    }
    function hideHttpsWarning() {
      pendingHttpUrl = null;
      if (elHttpsWarning) elHttpsWarning.hidden = true;
    }
    if (elHttpsGoSecure) {
      elHttpsGoSecure.addEventListener('click', () => {
        const u = pendingHttpUrl;
        hideHttpsWarning();
        if (u) navigateTo(u.replace(/^http:/i, 'https:'), true);
      });
    }
    if (elHttpsProceed) {
      elHttpsProceed.addEventListener('click', () => {
        const u = pendingHttpUrl;
        hideHttpsWarning();
        if (u) navigateTo(u, true);
      });
    }
    if (elHttpsCancel) elHttpsCancel.addEventListener('click', hideHttpsWarning);

    // --- Ошибка загрузки страницы (вместо белого экрана) ---
    const elPageError = document.getElementById('pageError');
    const elPageErrorTitle = document.getElementById('pageErrorTitle');
    const elPageErrorText = document.getElementById('pageErrorText');
    const elPageErrorRetry = document.getElementById('pageErrorRetry');
    const elPageErrorHome = document.getElementById('pageErrorHome');

    function showPageError(t, e) {
      if (!elPageError) return;
      if (t) t._errorShown = true;
      if (elPageErrorTitle) elPageErrorTitle.textContent = 'Не удалось открыть страницу';
      if (elPageErrorText) {
        const code = e && e.errorCode ? ' (' + e.errorCode + ')' : '';
        elPageErrorText.textContent = ((e && e.errorDescription) || 'Ошибка загрузки') + code + (t && t.url ? '\n' + t.url : '');
      }
      elPageError.hidden = false;
      try { if (t && t.webview) t.webview.style.display = 'none'; } catch (e2) { /* ignore */ }
    }

    function hidePageError(t) {
      if (t) t._errorShown = false;
      if (elPageError) elPageError.hidden = true;
    }

    // --- Подсказка над страницей входа: запасной путь через системный браузер ---
    // Провайдеры могут всё равно резать embedded Chromium (политика Google
    // запрещает OAuth во встраиваемых браузерах) — тогда вход открывается в
    // настоящем системном браузере пользователя, где он гарантированно работает.
    const elAuthHint = document.getElementById('authHint');
    const elAuthHintExternal = document.getElementById('authHintExternal');
    const elAuthHintClose = document.getElementById('authHintClose');
    function updateAuthHint() {
      if (!elAuthHint) return;
      const t = tabs.find((x) => x.id === activeTabId);
      const show = !!t && !t._authHintDismissed && isAuthTabUrl(t.url);
      elAuthHint.hidden = !show;
      if (show) { try { layoutWebviews(); } catch (e2) { /* ignore */ } }
    }
    if (elAuthHintExternal) {
      elAuthHintExternal.addEventListener('click', () => {
        const t = tabs.find((x) => x.id === activeTabId);
        if (t && t.url) { try { mixApi.openExternal(t.url); } catch (e2) { /* ignore */ } }
      });
    }
    if (elAuthHintClose) {
      elAuthHintClose.addEventListener('click', () => {
        const t = tabs.find((x) => x.id === activeTabId);
        if (t) t._authHintDismissed = true;
        if (elAuthHint) elAuthHint.hidden = true;
        try { layoutWebviews(); } catch (e2) { /* ignore */ }
      });
    }

    // --- Перевод выделенного текста (контекстное меню страницы) ---
    const elSelTranslate = document.getElementById('selTranslate');
    const elSelTranslateText = document.getElementById('selTranslateText');
    const elSelTranslateClose = document.getElementById('selTranslateClose');
    async function translateSelection(text) {
      const src = String(text || '').trim();
      if (!src || !mixApi.translate) return;
      if (elSelTranslate) elSelTranslate.hidden = false;
      if (elSelTranslateText) elSelTranslateText.textContent = 'Перевод…';
      try {
        const res = await mixApi.translate([src], config.translateTarget || 'ru');
        const tr = res && res.ok && Array.isArray(res.translations) ? String(res.translations[0] || '') : '';
        if (elSelTranslateText) elSelTranslateText.textContent = tr || ((res && res.error) || 'Не удалось перевести');
      } catch (e2) {
        if (elSelTranslateText) elSelTranslateText.textContent = 'Не удалось перевести';
      }
    }
    if (elSelTranslateClose) elSelTranslateClose.addEventListener('click', () => { if (elSelTranslate) elSelTranslate.hidden = true; });

    // --- Щит (Brave Shields-стиль): кнопка в адресной строке, панель, счётчики ---
    let shieldsRefreshTimer = null;
    function originOfUrl(raw) {
      try {
        const u = new URL(String(raw || ''));
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
        return u.origin;
      } catch { return ''; }
    }
    // .onion-адреса (общий модуль scripts/onion.js загружен до app.js).
    const onionApiRef = window.MIX_ONION || {};
    function isOnionUrl(raw) {
      return typeof onionApiRef.isOnionUrl === 'function' ? onionApiRef.isOnionUrl(raw) : false;
    }
    function wcIdOfTab(t) {
      try { return t && t.webview && typeof t.webview.getWebContentsId === 'function' ? t.webview.getWebContentsId() : null; } catch (e2) { return null; }
    }
    function renderShieldsPanel(d) {
      if (!d || d.error) return;
      const c = d.counts || {};
      const eff = d.effective || {};
      if (elShieldsOrigin) elShieldsOrigin.textContent = d.origin || '';
      if (elShieldsCounts) {
        elShieldsCounts.textContent = 'Заблокировано — реклама: ' + (c.ads || 0) + ' · трекеры: ' + (c.trackers || 0)
          + ' · куки: ' + (c.cookies || 0) + ' · скрипты: ' + (c.scripts || 0);
      }
      if (elShieldsHosts) {
        elShieldsHosts.textContent = '';
        const hosts = Object.entries(c.byHost || {}).sort((a, b) => b[1] - a[1]).slice(0, 10);
        if (hosts.length) {
          const title = document.createElement('div');
          title.className = 'sh-hosts-title';
          title.textContent = 'Заблокированные домены';
          elShieldsHosts.appendChild(title);
          for (const [h, n] of hosts) {
            const row = document.createElement('div');
            row.className = 'sh-host-row';
            row.textContent = h + ' ×' + n;
            elShieldsHosts.appendChild(row);
          }
        }
      }
      if (elShAdBlock) elShAdBlock.checked = eff.adBlock !== false;
      if (elShTrackerBlock) elShTrackerBlock.checked = eff.trackerBlock !== false;
      if (elShScripts) elShScripts.checked = eff.scripts !== false;
      if (elShFingerprint) elShFingerprint.checked = eff.fingerprint !== false;
      if (elShHttpsUpgrade) elShHttpsUpgrade.checked = eff.httpsUpgrade !== false;
      if (elShAggressive) elShAggressive.checked = eff.aggressive === true;
      if (elShForget && d.origin) elShForget.checked = !!(config.forgetSites && config.forgetSites[d.origin]);
      if (elShCookieMode) elShCookieMode.value = eff.cookieModeSite || 'default';
    }
    function refreshShieldsBadge() {
      if (!elBtnShields) return;
      const t = curTab();
      const origin = t ? originOfUrl(t.url) : '';
      if (!origin || !mixApi.shieldsGet) {
        elBtnShields.classList.remove('active');
        if (elShieldsCount) elShieldsCount.hidden = true;
        return;
      }
      mixApi.shieldsGet(origin, wcIdOfTab(t)).then((d) => {
        if (!d || d.error) return;
        const c = d.counts || {};
        const total = (c.ads || 0) + (c.trackers || 0) + (c.cookies || 0) + (c.scripts || 0);
        elBtnShields.classList.toggle('active', total > 0);
        if (elShieldsCount) {
          elShieldsCount.textContent = total > 99 ? '99+' : String(total);
          elShieldsCount.hidden = total === 0;
        }
        if (elShieldsPanel && !elShieldsPanel.hidden) renderShieldsPanel(d);
      }).catch(() => { /* ignore */ });
    }
    function positionShieldsPanel() {
      if (!elShieldsPanel || !elBtnShields) return;
      const r = elBtnShields.getBoundingClientRect();
      const w = elShieldsPanel.offsetWidth || 320;
      const h = elShieldsPanel.offsetHeight || 300;
      elShieldsPanel.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
      elShieldsPanel.style.top = Math.max(8, Math.min(r.bottom + 6, window.innerHeight - h - 8)) + 'px';
    }
    function openShieldsPanel() {
      if (!elShieldsPanel) return;
      elShieldsPanel.hidden = false;
      if (elBtnShields) elBtnShields.setAttribute('aria-expanded', 'true');
      positionShieldsPanel();
      refreshShieldsBadge();
      if (shieldsRefreshTimer) clearInterval(shieldsRefreshTimer);
      shieldsRefreshTimer = setInterval(() => { if (elShieldsPanel.hidden) return; refreshShieldsBadge(); }, 2000);
    }
    function closeShieldsPanel() {
      if (!elShieldsPanel) return;
      elShieldsPanel.hidden = true;
      if (elBtnShields) elBtnShields.setAttribute('aria-expanded', 'false');
      if (shieldsRefreshTimer) { clearInterval(shieldsRefreshTimer); shieldsRefreshTimer = null; }
    }
    function applyShieldResponse(origin, res) {
      if (!res || !res.ok) return;
      config.shields = config.shields || {};
      if (res.site && Object.keys(res.site).length) config.shields[origin] = res.site;
      else delete config.shields[origin];
    }
    function shieldToggle(input, key) {
      if (!input) return;
      input.addEventListener('change', () => {
        const t = curTab();
        const origin = t ? originOfUrl(t.url) : '';
        if (!origin || !mixApi.shieldsSet) return;
        mixApi.shieldsSet(origin, key, input.checked).then((res) => { applyShieldResponse(origin, res); refreshShieldsBadge(); }).catch(() => { /* ignore */ });
      });
    }
    shieldToggle(elShAdBlock, 'adBlock');
    shieldToggle(elShTrackerBlock, 'trackerBlock');
    shieldToggle(elShScripts, 'scripts');
    shieldToggle(elShFingerprint, 'fingerprint');
    shieldToggle(elShHttpsUpgrade, 'httpsUpgrade');
    shieldToggle(elShAggressive, 'aggressive');

    // «Забыть сайт»: посайтовая отметка хранится в конфиге, не в щите.
    if (elShForget) elShForget.addEventListener('change', async () => {
      const t = curTab();
      const origin = t ? originOfUrl(t.url) : '';
      if (!origin) return;
      config.forgetSites = { ...(config.forgetSites || {}) };
      if (elShForget.checked) config.forgetSites[origin] = true;
      else delete config.forgetSites[origin];
      try { await mixApi.setConfig({ forgetSites: config.forgetSites }); } catch (e2) { /* ignore */ }
    });

    // --- «Заблокировать элемент»: пикер в гостевой странице ---
    // Строит короткий CSS-селектор для элемента (#id, .класс, путь с nth-of-type).
    function mixSelectorFor(el) {
      if (!el || el.nodeType !== 1) return '';
      const parts = [];
      let cur = el;
      let depth = 0;
      while (cur && cur.nodeType === 1 && cur !== document.documentElement && depth < 4) {
        if (cur.id && /^[A-Za-z][\w-]*$/.test(cur.id)) { parts.unshift('#' + cur.id); break; }
        const tag = cur.tagName.toLowerCase();
        const cls = Array.prototype.slice.call(cur.classList || [])
          .filter((c) => /^[A-Za-z_-][\w-]*$/.test(c)).slice(0, 2);
        let seg = tag + (cls.length ? '.' + cls.join('.') : '');
        const parent = cur.parentElement;
        if (parent) {
          const same = Array.prototype.filter.call(parent.children, (s) => s.tagName === cur.tagName);
          if (same.length > 1) seg += ':nth-of-type(' + (same.indexOf(cur) + 1) + ')';
        }
        parts.unshift(seg);
        cur = parent;
        depth++;
      }
      return parts.join(' > ');
    }
    try { window.mixPicker = { selectorFor: mixSelectorFor }; } catch (e2) { /* ignore */ }

    function pickerScript() {
      return `(function(){
  var selectorFor = (${mixSelectorFor.toString()});
  return new Promise(function (resolve) {
    if (window.__mixPicker) return resolve(null);
    window.__mixPicker = true;
    var box = document.createElement('div');
    box.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border:2px solid #f59e0b;background:rgba(245,158,11,.15);border-radius:3px;';
    var tip = document.createElement('div');
    tip.textContent = 'Нажмите на элемент, чтобы заблокировать. Esc — отмена.';
    tip.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;pointer-events:none;background:#111;color:#fff;font:12px sans-serif;padding:6px 10px;border-radius:6px;';
    document.documentElement.appendChild(box);
    document.documentElement.appendChild(tip);
    function cleanup() {
      try { box.remove(); tip.remove(); } catch (e) {}
      window.__mixPicker = false;
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
    }
    function onMove(e) {
      var el = document.elementFromPoint(e.clientX, e.clientY);
      if (!el || el === box || el === tip) return;
      var r = el.getBoundingClientRect();
      box.style.left = r.left + 'px'; box.style.top = r.top + 'px';
      box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
      window.__mixPickerEl = el;
    }
    function onClick(e) {
      e.preventDefault(); e.stopPropagation();
      var el = window.__mixPickerEl;
      var sel = el ? selectorFor(el) : '';
      cleanup();
      resolve(sel || null);
    }
    function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); cleanup(); resolve(null); } }
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
  });
})();`;
    }
    if (elShieldsPickElement) {
      elShieldsPickElement.addEventListener('click', async () => {
        closeShieldsPanel();
        const t = curTab();
        if (!t || !t.webview || typeof t.webview.executeJavaScript !== 'function') return;
        const origin = originOfUrl(t.url);
        if (!origin) return;
        let selector = null;
        try { selector = await t.webview.executeJavaScript(pickerScript(), true); } catch (e2) { selector = null; }
        if (!selector) return;
        let host = '';
        try { host = new URL(origin).hostname; } catch (e2) { return; }
        const rule = host + '##' + selector;
        const current = String((config && config.userFilters) || '');
        const next = (current.trim() ? current.trim() + '\n' : '') + rule;
        config.userFilters = next;
        if (elCfgUserFilters) elCfgUserFilters.value = next;
        try { await mixApi.setConfig({ userFilters: next }); } catch (e2) { /* ignore */ }
        try { t.webview.insertCSS(selector + ' { display: none !important; }'); } catch (e2) { /* ignore */ }
        showShotToast('🛡 Элемент заблокирован');
      });
    }
    if (elShCookieMode) {
      elShCookieMode.addEventListener('change', () => {
        const t = curTab();
        const origin = t ? originOfUrl(t.url) : '';
        if (!origin || !mixApi.shieldsSet) return;
        mixApi.shieldsSet(origin, 'cookieMode', elShCookieMode.value).then((res) => { applyShieldResponse(origin, res); refreshShieldsBadge(); }).catch(() => { /* ignore */ });
      });
    }
    if (elShieldsReset) {
      elShieldsReset.addEventListener('click', () => {
        const t = curTab();
        const origin = t ? originOfUrl(t.url) : '';
        if (!origin || !mixApi.shieldsResetSite) return;
        mixApi.shieldsResetSite(origin).then(() => {
          if (config.shields) delete config.shields[origin];
          refreshShieldsBadge();
        }).catch(() => { /* ignore */ });
      });
    }
    if (elShieldsUpdateLists) {
      elShieldsUpdateLists.addEventListener('click', () => {
        if (!mixApi.shieldsUpdateLists) return;
        if (elShieldsStatus) elShieldsStatus.textContent = 'Обновление списков…';
        mixApi.shieldsUpdateLists().then((res) => {
          if (elShieldsStatus) elShieldsStatus.textContent = res && res.ok ? 'Списки обновлены' : ('Не удалось: ' + ((res && res.error) || 'ошибка'));
        }).catch(() => { if (elShieldsStatus) elShieldsStatus.textContent = 'Не удалось обновить списки'; });
      });
    }
    if (elBtnShields) {
      elBtnShields.addEventListener('click', () => {
        if (elShieldsPanel && elShieldsPanel.hidden) openShieldsPanel();
        else closeShieldsPanel();
      });
    }

    // --- Дашборд аналитики в настройках (поиск + данные браузера) ---
    async function renderAnalytics() {
      if (!elAnCards || !mixApi.analytics) return;
      let d = null;
      try { d = await mixApi.analytics(); } catch (e2) { d = null; }
      if (!d || d.error) { elAnCards.textContent = 'Нет данных'; return; }
      const s = d.search || {};
      const b = d.browser || {};
      const bl = b.blocked || {};
      const cards = [
        ['Поисков', s.totalSearches || 0],
        ['Уникальных запросов', s.uniqueQueries || 0],
        ['Пустых выдач', s.emptyResultsCount || 0],
        ['Заблокировано щитом', (bl.ads || 0) + (bl.trackers || 0) + (bl.cookies || 0) + (bl.scripts || 0)],
        ['История', b.history || 0],
        ['Закладки', b.bookmarks || 0],
        ['Загрузки', b.downloads || 0],
      ];
      elAnCards.textContent = '';
      for (const [label, num] of cards) {
        const card = document.createElement('div');
        card.className = 'an-card';
        const n = document.createElement('div');
        n.className = 'an-num';
        n.textContent = String(num);
        const l = document.createElement('div');
        l.className = 'an-label';
        l.textContent = label;
        card.appendChild(n);
        card.appendChild(l);
        elAnCards.appendChild(card);
      }
      if (elAnTop) {
        elAnTop.textContent = '';
        const list = d.topQueries || [];
        const max = Math.max(1, ...list.map((x) => x.count || 0));
        if (!list.length) elAnTop.textContent = 'Нет данных';
        for (const x of list) {
          const row = document.createElement('div');
          row.className = 'an-bar';
          const q = document.createElement('span');
          q.className = 'an-q';
          q.textContent = x.query;
          q.title = x.query;
          const track = document.createElement('span');
          track.className = 'an-track';
          const fill = document.createElement('span');
          fill.className = 'an-fill';
          fill.style.width = Math.round(((x.count || 0) / max) * 100) + '%';
          track.appendChild(fill);
          const c = document.createElement('span');
          c.className = 'an-c';
          c.textContent = String(x.count || 0);
          row.appendChild(q);
          row.appendChild(track);
          row.appendChild(c);
          elAnTop.appendChild(row);
        }
      }
      if (elAnEmpty) {
        elAnEmpty.textContent = '';
        const list = d.emptyTop || [];
        if (!list.length) elAnEmpty.textContent = 'Нет данных';
        for (const x of list) {
          const sp = document.createElement('span');
          sp.textContent = x.query + ' ×' + x.count;
          elAnEmpty.appendChild(sp);
        }
      }
    }
    if (elBtnAnalyticsRefresh) elBtnAnalyticsRefresh.addEventListener('click', () => renderAnalytics().catch(() => {}));

    // --- Отчёт о приватности (Brave-стиль): итоги щита за всё время ---
    async function renderPrivacyReport() {
      const api = window.MIX_PRIVACY_STATS;
      if (!api || !mixApi.privacyTotals) return;
      let raw = null;
      try { raw = await mixApi.privacyTotals(); } catch (e2) { raw = null; }
      if (!raw) return;
      const t = api.sanitizeTotals(raw);
      const lang = (config && config.lang) || 'ru';
      const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      setText('prAds', String(t.ads));
      setText('prTrackers', String(t.trackers));
      setText('prSaved', api.formatBytes(t.savedBytes, lang));
      setText('prTime', api.formatSavedTime(t.savedMs, lang));
      const daysEl = document.getElementById('prDays');
      if (daysEl) {
        daysEl.textContent = '';
        const keys = [];
        const today = new Date();
        for (let i = 13; i >= 0; i--) keys.push(api.dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i).getTime()));
        const vals = keys.map((k) => { const v = t.perDay[k] || {}; return (v.ads || 0) + (v.trackers || 0); });
        const max = Math.max(1, ...vals);
        keys.forEach((k, i) => {
          const bar = document.createElement('div');
          bar.className = 'pr-day';
          bar.title = k + ': ' + vals[i];
          bar.style.height = Math.max(4, Math.round((vals[i] / max) * 100)) + '%';
          daysEl.appendChild(bar);
        });
      }
      const sitesEl = document.getElementById('prSites');
      if (sitesEl) {
        sitesEl.textContent = '';
        const sites = api.topSites(t, 8);
        if (!sites.length) sitesEl.textContent = 'Нет данных';
        for (const s of sites) {
          const row = document.createElement('div');
          row.className = 'pr-site';
          const h = document.createElement('span');
          h.className = 'pr-host';
          h.textContent = s.host;
          const c = document.createElement('span');
          c.className = 'pr-count';
          c.textContent = String(s.count);
          row.append(h, c);
          sitesEl.appendChild(row);
        }
      }
    }
    const elBtnPrivacyReset = document.getElementById('btnPrivacyReset');
    if (elBtnPrivacyReset) elBtnPrivacyReset.addEventListener('click', async () => {
      try { await mixApi.privacyReset(); } catch (e2) { /* ignore */ }
      renderPrivacyReport().catch(() => {});
    });

    // --- Диспетчер задач вкладок (Shift+Esc) ---
    let tmTimer = null;
    function taskManagerOpen() { return !!(elTaskManagerModal && elTaskManagerModal.classList.contains('open')); }
    async function refreshTaskManager() {
      if (!taskManagerOpen() || !elTmList || !mixApi.processMetrics) return;
      const list = tabs.map((t) => ({ t, wcId: wcIdOfTab(t) })).filter((x) => x.wcId);
      let metrics = null;
      try { metrics = await mixApi.processMetrics(list.map((x) => x.wcId)); } catch (e2) { metrics = null; }
      if (!taskManagerOpen()) return;
      const byId = (metrics && metrics.byId) || {};
      const rows = list.map(({ t, wcId }) => ({ t, m: byId[wcId] || {} }))
        .sort((a, b) => (b.m.memoryMB || 0) - (a.m.memoryMB || 0));
      if (elTmSummary) {
        const tot = (metrics && metrics.total) || {};
        elTmSummary.textContent = 'Все процессы: CPU ' + (tot.cpu || 0) + '% · память ' + (tot.memoryMB || 0) + ' МБ · ' + (tot.processes || 0) + ' пр.';
      }
      elTmList.textContent = '';
      for (const { t, m } of rows) {
        const row = document.createElement('div');
        row.className = 'tm-row';
        const title = document.createElement('div');
        title.className = 'tm-title';
        title.textContent = t.title || 'Новая вкладка';
        const sub = document.createElement('small');
        sub.textContent = t.url || '';
        title.appendChild(sub);
        const cpu = document.createElement('span');
        cpu.className = 'tm-num';
        cpu.textContent = (Math.round((m.cpu || 0) * 10) / 10) + '%';
        const mem = document.createElement('span');
        mem.className = 'tm-num';
        mem.textContent = (m.memoryMB || 0) + ' МБ';
        const actions = document.createElement('div');
        actions.className = 'tm-actions';
        const sleepBtn = document.createElement('button');
        sleepBtn.type = 'button';
        sleepBtn.className = 'btn-ghost';
        sleepBtn.textContent = 'Усыпить';
        sleepBtn.addEventListener('click', () => { hibernateTab(t, { force: true }); refreshTaskManager(); });
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'btn-ghost';
        closeBtn.textContent = 'Закрыть';
        closeBtn.addEventListener('click', () => { closeTab(t.id); refreshTaskManager(); });
        actions.appendChild(sleepBtn);
        actions.appendChild(closeBtn);
        row.appendChild(title);
        row.appendChild(cpu);
        row.appendChild(mem);
        row.appendChild(actions);
        elTmList.appendChild(row);
      }
    }
    function openTaskManager() {
      if (!elTaskManagerModal) return;
      elTaskManagerModal.classList.add('open');
      refreshTaskManager();
      if (tmTimer) clearInterval(tmTimer);
      tmTimer = setInterval(() => {
        if (!taskManagerOpen()) { clearInterval(tmTimer); tmTimer = null; return; }
        refreshTaskManager();
      }, 2000);
    }
    function closeTaskManager() {
      if (elTaskManagerModal) elTaskManagerModal.classList.remove('open');
      if (tmTimer) { clearInterval(tmTimer); tmTimer = null; }
    }
    function toggleTaskManager() { if (taskManagerOpen()) closeTaskManager(); else openTaskManager(); }
    if (elTmClose) elTmClose.addEventListener('click', closeTaskManager);
    if (elTaskManagerModal) {
      elTaskManagerModal.addEventListener('click', (e) => { if (e.target === elTaskManagerModal) closeTaskManager(); });
    }

    // --- Автозаполнение паролей в формах входа ---
    // Поля помечаются временными data-mix-af атрибутами: у форм часто нет
    // стабильных id/name, а селектор по атрибуту надёжен. Пароль в page-скрипт
    // попадает только после успешной расшифровки в main по точному origin.
    const AUTOFILL_DETECT = `(function(){
      try {
        var pw = Array.prototype.filter.call(document.querySelectorAll('input[type=password]'), function(i){ return i.offsetParent !== null && !i.disabled && !i.readOnly; })[0];
        if (!pw) return null;
        var scope = pw.form || document;
        var cands = scope.querySelectorAll('input[type=email], input[type=text], input[autocomplete=username], input[name*=user i], input[name*=login i], input[name*=email i], input[id*=user i], input[id*=login i]');
        var user = null;
        for (var i = 0; i < cands.length; i++) {
          var c = cands[i];
          if (c.offsetParent !== null && !c.disabled && !c.readOnly && c.type !== 'hidden' && c.type !== 'password') { user = c; break; }
        }
        pw.setAttribute('data-mix-af', 'p');
        if (user) user.setAttribute('data-mix-af', 'u');
        return { hasPassword: true, hasUser: !!user };
      } catch (e) { return null; }
    })()`;

    function autofillFillScript(username, password) {
      const data = JSON.stringify({ u: String(username || ''), p: String(password || '') });
      return `(function(d){
        function setValue(el, v){
          if (!el) return;
          try {
            var desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
            if (desc && desc.set) desc.set.call(el, v); else el.value = v;
          } catch (e) { el.value = v; }
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
        var u = document.querySelector('[data-mix-af="u"]');
        var p = document.querySelector('[data-mix-af="p"]');
        setValue(u, d.u);
        setValue(p, d.p);
        [u, p].forEach(function(el){ if (el) el.removeAttribute('data-mix-af'); });
        return { u: !!u, p: !!p };
      })(${data})`;
    }

    async function maybeAutofill(t) {
      try {
        if (!t || t.incognito || t.sleeping || !t.webview || typeof t.webview.executeJavaScript !== 'function') return;
        if (config.passwordAutofill === false) return;
        const origin = originOfUrl(t.url);
        if (!origin || !mixApi.autofillMatch) return;
        if (t._autofilledFor === t.url) return;
        t._autofilledFor = t.url;
        const hasForm = await t.webview.executeJavaScript(AUTOFILL_DETECT);
        if (!hasForm) return;
        const m = await mixApi.autofillMatch(origin);
        if (!m || !Array.isArray(m.usernames) || !m.usernames.length) {
          if (m && m.locked) showShotToast('🔒 Хранилище паролей заблокировано', 'Разблокируйте его в меню «Пароли» для автозаполнения');
          return;
        }
        const username = m.usernames[0];
        const res = await mixApi.passwordGet(origin, username);
        if (!res || !res.success || typeof res.password !== 'string') return;
        const filled = await t.webview.executeJavaScript(autofillFillScript(username, res.password));
        if (filled && filled.p) showShotToast('🔑 Пароль подставлен: ' + username);
      } catch (e2) { /* ignore */ }
    }

    if (elPageErrorRetry) {
      elPageErrorRetry.addEventListener('click', () => {
        const t = curTab();
        if (!t || !t.webview) return;
        hidePageError(t);
        try { t.webview.style.display = 'flex'; t.webview.loadURL(t.url); } catch (e2) { /* ignore */ }
      });
    }
    if (elPageErrorHome) {
      elPageErrorHome.addEventListener('click', () => {
        const t = curTab();
        if (t) hidePageError(t);
        if (t && t.webview) { try { t.webview.style.display = 'flex'; t.webview.loadURL(config.homepage); } catch (e2) { /* ignore */ } }
        else newTab(config.homepage);
      });
    }

    // --- Вкладки ---
    // Что открывать в новой вкладке: лёгкую стартовую страницу или домашнюю (suruuk.ru).
    function newTabUrl() {
      if (config && config.newTabMode === 'home') return config.homepage;
      return config.startPageUrl || config.homepage;
    }

    // --- WebContentsView-вкладки (экспериментальная фаза 1) ---
    const WCV_ENABLED = !!(mixApi.wcv);
    const wcvHandlers = new Map();
    const wcvEls = new Map();
    const WCV_EVENTS = new Set([
      'did-navigate', 'page-title-updated', 'page-favicon-updated', 'did-change-theme-color',
      'media-started-playing', 'media-paused', 'will-navigate', 'did-finish-load',
      'did-fail-load', 'found-in-page', 'contextmenu', 'mousedown', 'dom-ready',
    ]);

    function isShellOverlayOpen() {
      try {
        if (document.querySelector('.app-menu.open, .modal-backdrop.open, .feature-panel.open, .wv-menu.open, .bk-menu.open, .tab-context-menu.open, .ts-backdrop.open, .backdrop.open, .sc-panel:not([hidden]), .cd-panel:not([hidden]), .ac-dropdown.open, .tab-preview.open, .shields-panel:not([hidden])')) return true;
        const ob = document.getElementById('onboardBackdrop');
        if (ob && ob.style.display === 'flex') return true;
        const pe = document.getElementById('pageError');
        if (pe && !pe.hidden) return true;
        const hw = document.getElementById('httpsWarning');
        if (hw && !hw.hidden) return true;
        const zp = document.getElementById('zoomPopover');
        if (zp && zp.style.display === 'flex') return true;
      } catch (e2) { /* ignore */ }
      return false;
    }

    if (WCV_ENABLED) {
      mixApi.wcv.onEvent(({ id, event, payload }) => {
        const handlers = wcvHandlers.get(id);
        const el = wcvEls.get(id);
        if (!handlers || !handlers[event]) return;
        let data = payload || {};
        if (typeof data.preventDefault !== 'function') data.preventDefault = function () {};
        if (event === 'contextmenu' && el) {
          const r = el.getBoundingClientRect();
          data = { ...data, clientX: r.left + (data.x || 0), clientY: r.top + (data.y || 0) };
        }
        if (event === 'did-navigate' && el && data.url) el.dataset.url = data.url;
        if (event === 'page-title-updated' && el && data.title) el.dataset.title = data.title;
        for (const fn of handlers[event]) { try { fn(data); } catch (e2) { /* ignore */ } }
      });
      // Оверлеи рисуются в DOM поверх области контента: на это время прячем нативные view.
      try {
        new MutationObserver(() => {
          for (const el of wcvEls.values()) { if (el._wcvSync) el._wcvSync(); }
        }).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class', 'style', 'hidden'] });
      } catch (e2) { /* ignore */ }
    }

    async function createWcvElement(partition) {
      let created = null;
      try { created = await mixApi.wcv.create({ partition }); } catch (e2) { created = { error: (e2 && e2.message) || 'create-failed' }; }
      const wcvId = created && created.id;
      const el = document.createElement('div');
      el.className = 'wcv-placeholder';
      if (!wcvId) { el.dataset.wcvError = (created && created.error) || 'create-failed'; return el; }

      el.dataset.wcvId = wcvId;
      wcvEls.set(wcvId, el);
      const handlers = {};
      wcvHandlers.set(wcvId, handlers);

      const origAdd = el.addEventListener.bind(el);
      el.addEventListener = (type, fn, opts) => {
        if (WCV_EVENTS.has(type)) { (handlers[type] = handlers[type] || []).push(fn); return; }
        origAdd(type, fn, opts);
      };
      // Навигацию откладываем до первого setBounds: гость должен стартовать
      // уже с правильным размером, а не 1×1.
      let hasBounds = false;
      let pendingUrl = '';
      const navigate = (url) => {
        const u = String(url);
        if (hasBounds) mixApi.wcv.navigate(wcvId, u);
        else pendingUrl = u;
      };
      const origSet = el.setAttribute.bind(el);
      el.setAttribute = (name, value) => {
        if (name === 'src') { navigate(value); return; }
        if (name === 'partition') return;
        origSet(name, value);
      };
      const origRemove = el.remove.bind(el);
      el.remove = () => {
        try { mixApi.wcv.close(wcvId); } catch (e2) { /* ignore */ }
        wcvEls.delete(wcvId);
        wcvHandlers.delete(wcvId);
        origRemove();
      };

      el.loadURL = (url) => navigate(url);
      el.reload = () => mixApi.wcv.action(wcvId, 'reload');
      el.reloadIgnoringCache = () => mixApi.wcv.action(wcvId, 'reloadIgnoringCache');
      el.goBack = () => mixApi.wcv.action(wcvId, 'back');
      el.goForward = () => mixApi.wcv.action(wcvId, 'forward');
      el.stop = () => mixApi.wcv.action(wcvId, 'stop');
      el.executeJavaScript = (code, userGesture) => mixApi.wcv.execute(wcvId, code, userGesture);
      el.insertCSS = (css) => mixApi.wcv.action(wcvId, 'insertCSS', css);
      el.capturePage = (rect) => mixApi.wcv.capture(wcvId, rect, 360).then((r) => ({ toDataURL: () => (r && r.dataUrl) || '' }));
      el.openDevTools = () => mixApi.wcv.action(wcvId, 'openDevTools');
      el.closeDevTools = () => mixApi.wcv.action(wcvId, 'closeDevTools');
      el.isDevToolsOpened = () => false;
      let audioMuted = false;
      el.setAudioMuted = (m) => { audioMuted = !!m; mixApi.wcv.action(wcvId, 'setAudioMuted', m); };
      el.isAudioMuted = () => audioMuted;
      el.findInPage = (text, opts) => mixApi.wcv.action(wcvId, 'findInPage', { text, opts });
      el.stopFindInPage = (a) => mixApi.wcv.action(wcvId, 'stopFindInPage', a);
      el.print = () => mixApi.wcv.action(wcvId, 'print');
      el.printToPDF = (opts) => mixApi.wcv.action(wcvId, 'printToPDF', opts);
      el.getURL = () => el.dataset.url || '';
      el.getTitle = () => el.dataset.title || '';
      el.getWebContentsId = () => created.webContentsId;
      Object.defineProperty(el, 'zoomFactor', {
        configurable: true,
        get: () => parseFloat(el.dataset.zoom || '1'),
        set: (v) => { el.dataset.zoom = String(v); mixApi.wcv.action(wcvId, 'setZoom', v); },
      });
      // hibernate выставляет src = about:blank
      Object.defineProperty(el, 'src', {
        configurable: true,
        get: () => el.dataset.url || '',
        set: (v) => navigate(v),
      });

      const sync = () => {
        if (!el.isConnected || isShellOverlayOpen()) { mixApi.wcv.hide(wcvId); return; }
        const r = el.getBoundingClientRect();
        if (el.style.display === 'none' || r.width < 2 || r.height < 2) { mixApi.wcv.hide(wcvId); return; }
        mixApi.wcv.setBounds(wcvId, { x: r.left, y: r.top, width: r.width, height: r.height });
        hasBounds = true;
        if (pendingUrl) { const u = pendingUrl; pendingUrl = ''; mixApi.wcv.navigate(wcvId, u); }
      };
      el._wcvSync = sync;
      if (typeof ResizeObserver === 'function') {
        try { new ResizeObserver(() => sync()).observe(el); } catch (e2) { /* ignore */ }
      }
      // Без rAF: в фоновом/невидимом окне он не выполняется.
      window.addEventListener('resize', sync);
      setTimeout(sync, 50);
      return el;
    }

    // proxyMode: 'tor' → вкладка в изолированной Tor-партиции (свой прокси на вкладку).
    async function newTab(url = newTabUrl(), tor = false, incognito = false, containerId = null, proxyMode = null) {
      // Открытие ещё одной вкладки — действие пользователя: снова сохраняем сессию.
      if (tabs.length > 0) sessionSavePaused = false;
      // Домашняя страница открывается как встроенная ссылка https://suruuk.ru,
      // а не как локальный файл start.html.
      const initialUrl = url;
      const id = 'tab-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      // Изолированная сессия на вкладку; incognito без persist; отдельно от shell.
      // Контейнер (если задан и существует) — своя persist-партиция внутри профиля.
      const cid = (!incognito && containerId && containerById(containerId)) ? containerId : null;
      // Прокси-партиции приоритетнее контейнера: Tor или пользовательский
      // прокси из настроек (в main им для этих партиций выставляется прокси).
      const torTab = !incognito && proxyMode === 'tor';
      const customProxyTab = !incognito && proxyMode === 'custom';
      const partition = incognito
        ? ('mix-incognito-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8))
        : (torTab ? 'persist:mix-tor' : customProxyTab ? 'persist:mix-proxy-custom' : containerPartitionFor(cid));
      const wv = (!config.legacyWebview && WCV_ENABLED)
        ? await createWcvElement(partition)
        : document.createElement('webview');
      wv.id = 'wv-' + id;
      wv.setAttribute('partition', partition);
      // src выставляется в конце, когда элемент уже разложен на полный размер
      // и все обработчики событий навешаны. Не скрываем webview до загрузки:
      // в новых Electron это мешает гостевой странице инициализироваться.
      // Не доверять allowpopups; popup-обработка через mixAPI/new tab в main.
      wv.setAttribute('allowpopups', '');
      wv.setAttribute('allowfullscreen', ''); // fullscreen permission разрешена (не опасна)
      wv.style.flex = '1';
      wv.style.width = '100%';
      wv.style.height = '100%';

      wv.addEventListener('did-navigate', (e) => {
        const u = e.url || initialUrl;
        const t = tabs.find(x => x.id === id);
        if (t && t.sleeping) return; // фоновая навигация about:blank у спящей вкладки
        if (t) t.url = u;
        // «Забыть сайт»: при уходе на другой origin очищаем данные прошлого.
        if (t) {
          const newOrigin = originOfUrl(u);
          if (t.origin && newOrigin && t.origin !== newOrigin) maybeForgetOrigin(t.origin);
          if (newOrigin) t.origin = newOrigin;
        }
        if (t) t._previewUrl = null; // новый кадр страницы — старая миниатюра превью недействительна
        // Уход со стартовой страницы = действие пользователя: возобновляем сохранение сессии.
        if (sessionSavePaused && u !== startupPageUrl && !/^about:/i.test(u)) {
          sessionSavePaused = false;
          saveSessionState();
        }
        // Масштаб, сохранённый для этого сайта (per-origin).
        if (t) {
          const siteZoom = storedZoomFor(u);
          if (Math.abs((t.zoom || 1) - siteZoom) > 0.001) {
            t.zoom = siteZoom;
            try { wv.zoomFactor = siteZoom; } catch (e3) { /* ignore */ }
            if (activeTabId === id) updateZoomIndicator();
          }
        }
        // Записывать историю реальных посещённых страниц (webview), не только shell.
        // Внутренние страницы (about:, локальная start.html) историю не засоряют.
        const isInternalPage = /^about:/i.test(u) || (/^file:/i.test(u) && /start\.html/i.test(u));
        try { if (!t || !t.incognito) { if (!isInternalPage) mixApi.historyAdd(u, t ? t.title : '', 0); } } catch (e3) {}
        if (activeTabId === id) {
          const isStartPage = /^file:\/\//i.test(u) && /start\.html/i.test(u);
          elAddress.value = isStartPage ? '' : u;
          elTxtUrl.textContent = isStartPage ? 'Новая вкладка' : u;
          updateChip(u);
          updateTorBtnState(!!config.torEnabled);
          updateBookmarkStar(u);
          updateAuthHint();
          refreshShieldsBadge();
        }
        updateTabTitle(id);
        // Переход на PDF — открываем во вкладке просмотрщика
        if (isPdfUrl(u) && !t?.pdfViewer) {
          setTimeout(() => openPdfViewer(u), 100);
        }
      });
      wv.addEventListener('page-title-updated', (e) => {
        const t = tabs.find(x => x.id === id);
        if (t && t.sleeping) return;
        if (t) t.title = e.title;
        updateTabTitle(id);
        renderTabs();
      });
      // Favicon вкладки: берём иконку сайта, тянем через main proxy (CSP img-src + privacy).
      wv.addEventListener('page-favicon-updated', (e) => {
        const t = tabs.find(x => x.id === id);
        if (!t || t.sleeping) return;
        const fav = (e.favicons && e.favicons[0]) ? e.favicons[0] : '';
        if (!fav || fav === t._faviconSrc) return;
        t._faviconSrc = fav;
        try {
          mixApi.favicon(fav).then((res) => {
            const tt = tabs.find(x => x.id === id);
            if (tt && res && res.ok && res.dataUrl) { tt.favicon = res.dataUrl; renderTabs(); }
          }).catch(() => {});
        } catch (e2) { /* ignore */ }
      });
      // Цвет темы страницы → тинт вкладки.
      wv.addEventListener('did-change-theme-color', (e) => {
        const t = tabs.find(x => x.id === id);
        if (!t) return;
        t.themeColor = (e.themeColor && typeof e.themeColor === 'string') ? e.themeColor : '';
        renderTabs();
      });
      // Индикатор звука: вкладка играет / приглушена.
      wv.addEventListener('media-started-playing', () => { const t = tabs.find(x => x.id === id); if (t) { t.audible = true; renderTabs(); } });
      wv.addEventListener('media-paused', () => { const t = tabs.find(x => x.id === id); if (t) { t.audible = false; renderTabs(); } });
      wv.addEventListener('will-navigate', () => {
        const t = tabs.find(x => x.id === id);
        if (t && t.sleeping) return;
        if (t) t.loading = true;
        if (activeTabId === id) showLoading();
      });
      wv.addEventListener('did-finish-load', () => {
        const t = tabs.find(x => x.id === id);
        if (t && t.sleeping) return;
        if (t) { t.loading = false; t._errorShown = false; }
        // Страница загрузилась: снимаем возможный оверлей ошибки и возвращаем webview.
        hidePageError(t);
        wv.style.display = 'flex';
        updateTabTitle(id);
        if (activeTabId === id) {
          elWrap.classList.remove('empty-show');
          if (elEmpty) elEmpty.hidden = true;
          refreshShieldsBadge();
          // Счётчики щита пополняются сабресурсами и после did-finish-load.
          setTimeout(() => { if (activeTabId === id) refreshShieldsBadge(); }, 1500);
        }
        // Автозаполнение сохранённого пароля (если хранилище разблокировано).
        maybeAutofill(t);
        layoutWebviews();
      });
      wv.addEventListener('did-fail-load', (e) => {
        const t = tabs.find(x => x.id === id);
        if (t && t.sleeping) return;
        if (e.errorCode === -3) return; // ABORTED: редирект или новая навигация
        if (e.isMainFrame === false) return; // ошибка подфрейма не должна ломать вкладку
        if (t) {
          t.loading = false;
          if (e.validatedURL) t.url = e.validatedURL;
        }
        try {
          mixApi.logError({
            message: 'webview did-fail-load ' + (e.errorCode || '') + ' ' + (e.errorDescription || ''),
            source: e.validatedURL || (t && t.url) || '',
          });
        } catch (e2) { /* ignore */ }
        // Страница не загрузилась: показываем вебвью и пустое состояние,
        // чтобы не оставлять черный экран (.webview-wrap имеет фон #000)
        if (activeTabId === id) {
          elWrap.classList.remove('empty-show');
          // Не накрываем страницу ошибки оверлеем пустого состояния.
          if (elEmpty) elEmpty.hidden = true;
          if (t) {
            elAddress.value = t.url;
            updateTabTitle(id);
          }
        }
        wv.style.display = 'flex';

        // Fallback: если поисковая страница по доменному серверу не открылась — повторить с локальным
        const remoteSearch = (config && config.searchServerUrl && String(config.searchServerUrl).trim().replace(/\/+$/, '')) || '';
        const localSearch = 'http://127.0.0.1:3456';
        if (t && remoteSearch && remoteSearch !== localSearch && e.validatedURL && String(e.validatedURL).indexOf(remoteSearch) === 0) {
          const localUrl = String(e.validatedURL).replace(remoteSearch, localSearch);
          setTimeout(() => {
            const tt = tabs.find((x) => x.id === id);
            if (tt && tt.webview) { hidePageError(tt); try { tt.webview.loadURL(localUrl); tt.url = localUrl; } catch { /* ignore */ } }
          }, 400);
        }

        // Последний рубеж: поисковый сервер/домашняя страница недоступны — открываем встроенную
        // светлую стартовую страницу вместо чёрного экрана (работает офлайн, без сервера).
        const failedUrl = String(e.validatedURL || '');
        const isSearchOrHome = failedUrl.indexOf(localSearch) === 0
          || (remoteSearch && failedUrl.indexOf(remoteSearch) === 0)
          || (config.homepage && failedUrl === config.homepage);
        if (t && !t.startPageShown && config.startPageUrl && isSearchOrHome) {
          t.startPageShown = true;
          setTimeout(() => {
            const tt = tabs.find((x) => x.id === id);
            if (tt && tt.webview) {
              hidePageError(tt);
              try { tt.webview.loadURL(config.startPageUrl); tt.url = config.startPageUrl; } catch { /* ignore */ }
            }
          }, 500);
        }
        // Для обычных сайтов показываем понятную ошибку вместо белого экрана.
        if (activeTabId === id && !isSearchOrHome) showPageError(t, e);
      });
      wv.addEventListener('found-in-page', (ev) => { updateFindCount(ev); });
      // Правый клик на странице — контекстное меню
      wv.addEventListener('contextmenu', (e) => {
        if (activeTabId !== id) return;
        e.preventDefault();
        const rect = wv.getBoundingClientRect();
        const cx = e.clientX, cy = e.clientY;
        wv.executeJavaScript(`(function(){
          const x = ${cx} - (${rect.left}), y = ${cy} - (${rect.top});
          const el = document.elementFromPoint(x, y);
          let link = null;
          let media = null;
          if (el) {
            const a = el.closest('a[href]'); if (a) link = a.getAttribute('href');
            const m = el.closest('video,audio');
            if (m) {
              const src = m.currentSrc || m.src || '';
              if (src) media = { src: src, kind: m.tagName === 'AUDIO' ? 'audio' : 'video', title: document.title || '' };
            }
          }
          let selection = '';
          try { selection = String(window.getSelection ? window.getSelection().toString() : '').trim().slice(0, 5000); } catch (e) {}
          if (!link && !selection && !media) return null;
          return { link: link, selection: selection, media: media };
        })()`)
          .then((info) => {
            if (activeTabId !== id) return;
            renderWvMenu(cx, cy, info, tabs.find((x) => x.id === id) || null);
          })
          .catch(() => { /* ignore */ });
      });
      // Side buttons: 3 — назад, 4 — вперёд
      wv.addEventListener('mousedown', (e) => {
        if (e.button === 3) { e.preventDefault(); goBack(); }
        else if (e.button === 4) { e.preventDefault(); goForward(); }
      });

      elWrap.appendChild(wv);
      // Electron <webview>: внутренний iframe растягивается flex-ом в shadow DOM.
      // Если host получает display:block, iframe остаётся дефолтные 150px и страница
      // рисуется узкой полосой сверху. Явно растягиваем iframe ДО начала загрузки.
      try {
        const sr = wv.shadowRoot;
        const ifr = sr && sr.querySelector('iframe');
        // CSSOM-присваивание разрешено даже при style-src 'self'.
        if (ifr) ifr.style.height = '100%';
      } catch (e2) { /* ignore */ }
      // Пустое состояние (оверлей с кнопкой «домашняя страница») показываем
      // ТОЛЬКО когда вкладок нет вообще (closeTab). Здесь, при создании
      // вкладки, его НЕ показываем: иначе оно вспыхивало при каждой новой
      // вкладке и при старте окна поверх ещё не загрузившегося гостя.
      // Во время загрузки достаточно самого гостя и спиннера на вкладке.
      if (elEmpty) elEmpty.hidden = true;
      const tab = { id, webview: wv, title: 'Новая вкладка', url: initialUrl, origin: originOfUrl(initialUrl), tor, incognito, containerId: cid, proxyMode: torTab ? 'tor' : (customProxyTab ? 'custom' : null), zoom: 1, loading: !!(initialUrl && initialUrl.startsWith('http')), readerMode: false, sleeping: false, lastActiveAt: Date.now() };
      tabs.push(tab);
      renderTabs();
      setActiveTab(id);
      // Не скрываем webview сразу: гость должен прикрепиться к видимому элементу,
      // иначе его viewport остаётся дефолтным (150px) и страница рисуется полосой.
      saveSessionState();

      wv.addEventListener('dom-ready', () => {
        const t = tabs.find(x => x.id === id);
        if (t && (t.sleeping || t._errorShown)) { wv.style.display = 'none'; if (activeTabId === id && elEmpty) elEmpty.hidden = true; return; }
        wv.style.display = 'flex';
        if (elEmpty) elEmpty.hidden = true;
        elWrap.classList.add('empty-show');
        layoutWebviews();
        // Повторная синхронизация после показа окна/анимации раскладки.
        setTimeout(layoutWebviews, 400);
        updateTabTitle(id);
        // Косметическая фильтрация рекламных контейнеров (если блокировка включена).
        if (!isAuthTabUrl(t ? t.url : '') && config.adBlockEnabled !== false && typeof wv.insertCSS === 'function') {
          try { wv.insertCSS(COSMETIC_CSS); } catch (e2) { /* ignore */ }
        }
      });

      // Стартуем загрузку последней: к этому моменту webview уже в DOM,
      // имеет полный размер и все слушатели событий.
      try { wv.setAttribute('src', initialUrl); } catch (e2) { /* ignore */ }
      return id;
    }

    function closeTab(id) {
      const idx = tabs.findIndex(x => x.id === id);
      if (idx === -1) return;
      const isActive = activeTabId === id;
      const t = tabs[idx];
      if (t.url) {
        closedTabsStack.push({ url: t.url, title: t.title, tor: t.tor, incognito: !!t.incognito, pinned: !!t.pinned, groupId: t.groupId || null, containerId: t.containerId || null, proxyMode: t.proxyMode || null });
        if (closedTabsStack.length > 20) closedTabsStack.shift();
      }
      const wasSplit = splitTabId === id;
      // «Забыть сайт»: закрыли последнюю вкладку origin — очищаем его данные.
      const leavingOrigin = t.origin || originOfUrl(t.url);
      if (leavingOrigin && !tabs.some((x) => x.id !== id && (x.origin || originOfUrl(x.url)) === leavingOrigin)) maybeForgetOrigin(leavingOrigin);
      t.webview.remove();
      tabs.splice(idx, 1);
      if (wasSplit) { splitTabId = null; elWrap.classList.remove('split-view'); }
      pruneGroups();
      renderTabs();
      saveSessionState();

      if (!isActive && wasSplit && activeTabId) setActiveTab(activeTabId);
      if (isActive && tabs.length > 0) {
        setActiveTab(tabs[Math.min(idx, tabs.length - 1)].id);
      } else if (tabs.length === 0) {
        elWrap.classList.remove('empty-show');
        if (elEmpty) elEmpty.hidden = false;
      }
    }

    // --- Split-view: активная вкладка слева, вторая страница справа ---
    function openSplitView(id) {
      if (!id || id === activeTabId) return false;
      splitTabId = id;
      elWrap.classList.add('split-view');
      setActiveTab(activeTabId);
      return true;
    }

    function closeSplitView() {
      if (!splitTabId) return;
      splitTabId = null;
      elWrap.classList.remove('split-view');
      setActiveTab(activeTabId);
    }

    // Явные размеры webview в пикселях: гостевая страница иногда получает размер
    // до показа окна и не переразмеривается. При смене размера принудительно
    // пересоздаём поверхность (display none → block).
    function layoutWebviews() {
      if (!elWrap) return;
      const rect = elWrap.getBoundingClientRect();
      if (!rect.height || !rect.width) return;
      // Боковая панель занимает padding-left контейнера: ширину считаем по
      // контентной области, иначе страница уезжает под рейл.
      const cs = getComputedStyle(elWrap);
      const padL = parseFloat(cs.paddingLeft) || 0;
      const padR = parseFloat(cs.paddingRight) || 0;
      const contentW = Math.max(1, Math.round(rect.width) - padL - padR);
      const hasSplit = !!splitTabId;
      const divider = hasSplit ? 6 : 0;
      const total = Math.max(1, contentW - divider);
      const leftW = hasSplit ? Math.round(total * splitRatio) : Math.round(contentW);
      const rightW = hasSplit ? total - leftW : 0;
      const height = Math.max(1, Math.round(rect.height));
      if (elSplitResizer) {
        elSplitResizer.hidden = !hasSplit;
        if (hasSplit) elSplitResizer.style.left = (padL + leftW) + 'px';
      }
      for (const t of tabs) {
        if (!t.webview) continue;
        const visible = t.id === activeTabId || (hasSplit && t.id === splitTabId);
        if (!visible) { t.webview.style.width = ''; t.webview.style.height = ''; continue; }
        const width = hasSplit ? (t.id === activeTabId ? leftW : rightW) : Math.round(contentW);
        const changed = t._wvW !== width || t._wvH !== height;
        t._wvW = width;
        t._wvH = height;
        t.webview.style.width = width + 'px';
        // Не прячем webview (это ломает доставку dom-ready): вместо этого
        // при смене размера даём гостю resize-событие через дельту в 2px.
        if (changed) {
          t.webview.style.height = Math.max(1, height - 2) + 'px';
          requestAnimationFrame(() => {
            try { t.webview.style.height = height + 'px'; } catch (e2) { /* ignore */ }
            try { t.webview.dispatchEvent(new Event('resize')); } catch (e2) { /* ignore */ }
          });
        } else {
          t.webview.style.height = height + 'px';
        }
      }
    }
    window.addEventListener('resize', () => requestAnimationFrame(layoutWebviews));
    if (typeof ResizeObserver === 'function' && elWrap) {
      try { new ResizeObserver(() => requestAnimationFrame(layoutWebviews)).observe(elWrap); } catch (e2) { /* ignore */ }
    }

    function setActiveTab(id) {
      if (!id) return;
      activeTabId = id;
      const waking = tabs.find((x) => x.id === id);
      if (waking) {
        waking.lastActiveAt = Date.now();
        if (waking.sleeping) wakeHibernatedTab(waking);
      }
      const splitTab = splitTabId ? tabs.find((x) => x.id === splitTabId) : null;
      if (splitTab) {
        splitTab.lastActiveAt = Date.now();
        if (splitTab.sleeping) wakeHibernatedTab(splitTab);
      }
      for (const t of tabs) {
        const visible = t.id === id || (splitTab && t.id === splitTab.id);
        t.webview.style.display = visible ? 'flex' : 'none';
        t.webview.style.order = splitTab ? (t.id === id ? '1' : (t.id === splitTab.id ? '2' : '')) : '';
      }
      layoutWebviews();
      const hadTabFocus = elTabsBar.contains(document.activeElement);
      renderTabs();
      // renderTabs перестраивает DOM: фокус возвращаем только если он был в таб-стрипе,
      // иначе не выдёргиваем его из адресной строки/поиска (WCAG 2.4.3).
      if (hadTabFocus) {
        requestAnimationFrame(() => {
          const el = document.querySelector('.tab[aria-selected="true"]');
          if (el) el.focus();
        });
      }
      const t = tabs.find(x => x.id === id);
      if (t) {
        // Оверлей ошибки принадлежит активной вкладке.
        if (t._errorShown) {
          if (elPageError) elPageError.hidden = false;
          try { t.webview.style.display = 'none'; } catch (e2) { /* ignore */ }
        } else {
          hidePageError(t);
        }
        elAddress.value = t.url;
        elTxtUrl.textContent = t.url;
        updateChip(t.url);
        updateTorBtnState(!!config.torEnabled);
        // Восстановление масштаба таба при переключении
        try { t.webview.zoomFactor = t.zoom || 1; } catch {}
        updateZoomIndicator();
      }
      updateAuthHint();
      refreshShieldsBadge();
      saveSessionState();
    }

    elTabsBar.addEventListener('keydown', (e) => {
      const list = Array.from(elTabsBar.querySelectorAll('.tab'));
      const idx = list.indexOf(document.activeElement);
      let nextIdx = -1;
      if (e.key === 'ArrowRight') nextIdx = idx + 1;
      else if (e.key === 'ArrowLeft') nextIdx = idx - 1;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = list.length - 1;
      const next = nextIdx >= 0 ? list[nextIdx] : null;
      if (next && next.getAttribute && next.getAttribute('role') === 'tab') {
        e.preventDefault();
        next.focus();
        setActiveTab(next.dataset.tabId);
      }
    });

    // --- Межоконный перенос вкладок: drop на полосу вкладок другого окна ---
    const MIX_TAB_MIME = 'application/x-mix-tab';
    elTabsBar.addEventListener('dragover', (e) => {
      try {
        if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes(MIX_TAB_MIME)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      } catch (e2) { /* ignore */ }
    }, true);
    elTabsBar.addEventListener('drop', (e) => {
      if (!e.dataTransfer) return;
      let raw = '';
      try { raw = e.dataTransfer.getData(MIX_TAB_MIME); } catch (e2) { raw = ''; }
      if (!raw) return;
      let payload = null;
      try { payload = JSON.parse(raw); } catch { return; }
      if (!payload || !payload.url || !payload.dragId) return;
      // Локальный перенос обрабатывается reorder внутри этого же окна:
      // не перехватываем drop, иначе до вкладки-цели он не дойдёт.
      if (tabs.some((t) => t._dragId === payload.dragId)) return;
      e.preventDefault();
      e.stopPropagation();
      (async () => {
        const nid = await newTab(payload.url, false);
        const nt = tabs.find((x) => x.id === nid);
        if (nt) {
          if (payload.pinned) nt.pinned = true;
          if (payload.groupId && groupById(payload.groupId)) nt.groupId = payload.groupId;
          renderTabs();
        }
        try { await mixApi.tabDragConsumed(payload.dragId); } catch (e2) { /* ignore */ }
      })();
    }, true);
    // --- Группы вкладок ---
    const TAB_GROUPS_KEY = 'mix.tabgroups.v1';
    const GROUP_COLORS = ['#14b8a6', '#2563eb', '#f0b429', '#a855f7', '#ef4444', '#22c55e', '#f97316', '#06b6d4'];
    function loadTabGroups() {
      try {
        const arr = JSON.parse(localStorage.getItem(TAB_GROUPS_KEY) || '[]');
        return Array.isArray(arr) ? arr.filter((g) => g && typeof g.id === 'string') : [];
      } catch { return []; }
    }
    let tabGroups = loadTabGroups();
    function saveTabGroups() { try { localStorage.setItem(TAB_GROUPS_KEY, JSON.stringify(tabGroups)); } catch { /* ignore */ } }
    function groupById(id) { return id ? (tabGroups.find((g) => g.id === id) || null) : null; }
    function tabGroup(t) { return t && t.groupId ? groupById(t.groupId) : null; }

    // --- Именованные сессии вкладок (сохранение/восстановление наборов) ---
    function namedSessionsList() { return Array.isArray(config.namedSessions) ? config.namedSessions : []; }
    function renderNamedSessions() {
      const el = document.getElementById('namedSessionsList');
      if (!el) return;
      const list = namedSessionsList();
      el.textContent = '';
      if (!list.length) { el.textContent = 'Сохранённых сессий нет.'; return; }
      for (const s of list) {
        const row = document.createElement('div');
        row.className = 'profile-row';
        const name = document.createElement('strong');
        name.className = 'profile-name';
        name.textContent = s.name + ' · ' + ((s.tabs || []).length) + ' вкладок';
        const open = document.createElement('button');
        open.type = 'button';
        open.className = 'btn-ghost';
        open.textContent = 'Открыть';
        open.addEventListener('click', () => { openNamedSession(s.id); });
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn-ghost';
        del.textContent = '×';
        del.setAttribute('aria-label', 'Удалить сессию');
        del.addEventListener('click', () => {
          persistNamedSessions(namedSessionsList().filter((x) => x.id !== s.id));
        });
        row.appendChild(name);
        row.appendChild(open);
        row.appendChild(del);
        el.appendChild(row);
      }
    }
    async function persistNamedSessions(list) {
      config.namedSessions = list;
      renderNamedSessions();
      try { await mixApi.setConfig({ namedSessions: list }); } catch (e2) { /* ignore */ }
    }
    async function saveNamedSession() {
      const input = document.getElementById('cfgSessionName');
      const name = input ? input.value.trim() : '';
      if (!name) return;
      const tabsData = tabs.map((t) => ({
        url: t.url,
        title: t.title || '',
        pinned: !!t.pinned,
        containerId: t.containerId || null,
        proxyMode: t.proxyMode || null,
      }));
      if (!tabsData.length) return;
      const id = 's-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5);
      const list = [{ id, name: name.slice(0, 60), createdAt: Date.now(), tabs: tabsData }, ...namedSessionsList()].slice(0, 30);
      if (input) input.value = '';
      await persistNamedSessions(list);
      showShotToast('💾 Сессия сохранена: ' + name);
    }
    async function openNamedSession(id) {
      const s = namedSessionsList().find((x) => x.id === id);
      if (!s) return;
      for (const entry of (s.tabs || [])) {
        const nid = await newTab(entry.url, false, false, entry.containerId || null, entry.proxyMode || null);
        const t = tabs.find((x) => x.id === nid);
        if (t && entry.pinned) t.pinned = true;
      }
      renderTabs();
      showShotToast('📂 Сессия открыта: ' + s.name);
    }
    {
      const elBtnSaveNamedSession = document.getElementById('btnSaveNamedSession');
      if (elBtnSaveNamedSession) elBtnSaveNamedSession.addEventListener('click', () => saveNamedSession().catch(() => {}));
    }

    // --- Контейнеры вкладок: изолированные партиции (куки/хранилище) внутри профиля ---
    // Формула партиции повторяет scripts/containers.js (main валидирует конфиг).
    function containersList() { return Array.isArray(config.containers) ? config.containers : []; }
    function containerById(id) { return id ? (containersList().find((c) => c && c.id === id) || null) : null; }
    function containerPartitionFor(cid) {
      const base = config.profilePartition || 'persist:mix-main';
      return cid ? base + '-container-' + cid : base;
    }
    function pruneGroups() {
      const before = tabGroups.length;
      tabGroups = tabGroups.filter((g) => tabs.some((t) => t.groupId === g.id));
      if (tabGroups.length !== before) saveTabGroups();
    }
    function createGroupForTab(t, name) {
      if (!t) return;
      const id = 'g-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5);
      tabGroups.push({
        id,
        name: String(name || 'Группа').slice(0, 40),
        color: GROUP_COLORS[tabGroups.length % GROUP_COLORS.length],
        collapsed: false,
      });
      t.groupId = id;
      saveTabGroups(); renderTabs(); saveSessionState();
    }
    function removeTabFromGroup(t) {
      if (!t) return;
      t.groupId = null;
      pruneGroups(); renderTabs(); saveSessionState();
    }
    function toggleGroupCollapsed(g) {
      if (!g) return;
      g.collapsed = !g.collapsed;
      saveTabGroups();
      if (g.collapsed) {
        const active = tabs.find((t) => t.id === activeTabId);
        if (active && active.groupId === g.id) {
          const next = tabs.find((t) => t.groupId !== g.id);
          if (next) setActiveTab(next.id);
        }
      }
      renderTabs();
    }
    function deleteGroup(g) {
      if (!g) return;
      tabs.forEach((t) => { if (t.groupId === g.id) t.groupId = null; });
      tabGroups = tabGroups.filter((x) => x.id !== g.id);
      saveTabGroups(); renderTabs(); saveSessionState();
    }
    function renderGroupChip(g) {
      const chip = document.createElement('div');
      chip.className = 'tab-group-chip' + (g.collapsed ? ' collapsed' : '');
      chip.style.setProperty('--group-color', g.color);
      chip.title = g.name + ' — ' + (g.collapsed ? 'развернуть' : 'свернуть') + ' (двойной клик — переименовать)';
      const dot = document.createElement('span'); dot.className = 'tg-dot';
      const name = document.createElement('span'); name.className = 'tg-name'; name.textContent = g.name;
      const count = document.createElement('span'); count.className = 'tg-count';
      count.textContent = String(tabs.filter((t) => t.groupId === g.id).length);
      const x = document.createElement('span'); x.className = 'tg-x'; x.setAttribute('role', 'button');
      x.setAttribute('aria-label', 'Удалить группу'); x.textContent = '×';
      chip.appendChild(dot); chip.appendChild(name); chip.appendChild(count); chip.appendChild(x);
      chip.addEventListener('click', (e) => {
        if (e.target.closest('.tg-x')) { deleteGroup(g); return; }
        toggleGroupCollapsed(g);
      });
      chip.addEventListener('dblclick', async (e) => {
        e.stopPropagation();
        const next = await askFolderName('Название группы:');
        if (next) { g.name = next; saveTabGroups(); renderTabs(); }
      });
      return chip;
    }

    // --- Превью вкладки при наведении ---
    let tabPreviewTimer = null;
    let tabPreviewId = null;
    function hideTabPreview() {
      if (tabPreviewTimer) { clearTimeout(tabPreviewTimer); tabPreviewTimer = null; }
      tabPreviewId = null;
      if (elTabPreview) elTabPreview.classList.remove('open');
    }
    function positionTabPreview(anchor) {
      if (!elTabPreview || !anchor) return;
      const r = anchor.getBoundingClientRect();
      const w = elTabPreview.offsetWidth || 280;
      const h = elTabPreview.offsetHeight || 120;
      let left = r.left;
      let top = r.bottom + 6;
      if (shellEl.classList.contains('vertical-tabs')) { left = r.right + 6; top = r.top; }
      left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
      top = Math.max(8, Math.min(top, window.innerHeight - h - 8));
      elTabPreview.style.left = Math.round(left) + 'px';
      elTabPreview.style.top = Math.round(top) + 'px';
    }
    function showTabPreview(anchor, t) {
      if (!elTabPreview || !t) return;
      tabPreviewId = t.id;
      elTabPreview.textContent = '';

      const title = document.createElement('div');
      title.className = 'tp-title';
      title.textContent = t.title || 'Новая вкладка';
      const url = document.createElement('div');
      url.className = 'tp-url';
      url.textContent = t.url || '';
      const shot = document.createElement('img');
      shot.className = 'tp-shot';
      shot.alt = '';
      elTabPreview.appendChild(title);
      elTabPreview.appendChild(url);
      elTabPreview.appendChild(shot);

      const badges = [];
      if (t.sleeping) badges.push('💤 спит');
      if (t.audible) badges.push('🔊 звук');
      if (t.muted) badges.push('🔇 без звука');
      if (t.id === splitTabId) badges.push('▥ split');
      const grp = tabGroup(t);
      if (grp) badges.push('🗂 ' + grp.name);
      const contP = t.containerId ? containerById(t.containerId) : null;
      if (contP) badges.push('🧩 ' + contP.name);
      if (badges.length) {
        const note = document.createElement('div');
        note.className = 'tp-note';
        note.textContent = badges.join(' · ');
        elTabPreview.appendChild(note);
      }
      // СНАЧАЛА снимаем кадр и только потом открываем попап: класс .open
      // триггерит MutationObserver оболочки, который прячет нативные view
      // из-под превью, — захват после этого возвращал пустой (белый) кадр.
      const openNow = () => {
        if (tabPreviewId !== t.id) return;
        elTabPreview.classList.add('open');
        positionTabPreview(anchor);
      };
      // Миниатюра у любой вкладки (не только активной): при неудаче остаётся
      // текстовая карточка (img без src скрыт CSS).
      if (t.sleeping || !t.webview) { openNow(); return; }
      const fresh = t._previewUrl && t._previewAt && (Date.now() - t._previewAt < 1500);
      if (fresh) { shot.src = t._previewUrl; openNow(); return; }
      captureTabPreview(t).then((data) => {
        if (tabPreviewId !== t.id) return;
        if (data) {
          t._previewUrl = data;
          t._previewAt = Date.now();
          shot.src = data;
        }
        openNow();
      }).catch(() => { if (tabPreviewId === t.id) openNow(); });
    }

    // Реальный кадр страницы вкладки как data: URL (миниатюра ~360px).
    // WCV: через main (wcv:capture снимает и скрытые вкладки).
    // Legacy <webview>: нативный capturePage элемента.
    async function captureTabPreview(t) {
      try {
        if (!t || t.sleeping || !t.webview) return '';
        const wv = t.webview;
        const wcvId = wv.dataset && wv.dataset.wcvId;
        if (wcvId && mixApi.wcv && mixApi.wcv.capture) {
          const r = await mixApi.wcv.capture(wcvId, null, 360);
          return r && r.dataUrl ? r.dataUrl : '';
        }
        if (typeof wv.capturePage === 'function') {
          let image = await wv.capturePage();
          if (!image) return '';
          try { if (image.isEmpty && image.isEmpty()) return ''; } catch (e2) { /* ignore */ }
          try { if (image.resize && image.getSize().width > 360) image = image.resize({ width: 360 }); } catch (e2) { /* ignore */ }
          return typeof image.toDataURL === 'function' ? image.toDataURL() : '';
        }
      } catch (e2) { /* ignore */ }
      return '';
    }

    function toggleTabMute(id) {
      const t = tabs.find(x => x.id === id);
      if (!t || !t.webview) return;
      let muted;
      try {
        muted = !t.webview.isAudioMuted();
        t.webview.setAudioMuted(muted);
      } catch (e2) { return; }
      t.muted = muted;
      renderTabs();
    }
    // Клик по индикатору звука на вкладке переключает мьют (capture: раньше
    // активации вкладки).
    elTabsBar.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('.audio-badge[data-audio-tab]');
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      toggleTabMute(b.dataset.audioTab);
    }, true);

    function renderTabs() {
      elTabsBar.className = 'tabs-bar density-' + (config.tabDensity || 'comfortable') + (pinnedOnlyMode ? ' pinned-filter-on' : '');
      elTabsBar.innerHTML = '';
      elTabsBar.setAttribute('role', 'tablist');
      const renderedGroups = new Set();
      tabs.forEach((t, i) => {
        if (pinnedOnlyMode && !t.pinned) return;
        const grp = tabGroup(t);
        if (grp && !renderedGroups.has(grp.id)) {
          renderedGroups.add(grp.id);
          elTabsBar.appendChild(renderGroupChip(grp));
        }
        if (grp && grp.collapsed && t.id !== activeTabId) return;
        const div = document.createElement('div');
        div.className = 'tab' + (t.id === activeTabId ? ' active' : '') + (t.loading ? ' loading' : '') + (t.pinned ? ' pinned' : '');
        div.dataset.index = i;
        div.dataset.tabId = t.id;
        div.tabIndex = 0;
        div.title = t.url || 'Новая вкладка';
        div.setAttribute('role', 'tab');
        div.setAttribute('aria-selected', t.id === activeTabId ? 'true' : 'false');
        div.setAttribute('aria-label', t.title || 'Новая вкладка');

        const incognitoBadge = t.incognito ? '<svg class="mix-icon mix-icon-badge" width="15" height="15" viewBox="0 0 24 24"><use href="#mix-icon-incognito"></use></svg>' : '';
        const pdfBadge = t.pdfViewer ? '<img src="assets/icons8/pdf.png" class="mix-icon mix-icon-badge" width="15" height="15" alt="">' : '';
        const titleText = escapeHtml(t.title || 'Новая вкладка');
        const closeBtn = tabs.length > 1 ? `<button type="button" class="close" aria-label="Закрыть вкладку"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"></use></svg></button>` : '';
        const pinIcon = t.pinned ? '<span class="pin-icon" aria-hidden="true">📌</span>' : '';
        const sleepBadge = t.sleeping ? '<span class="sleep-badge" aria-hidden="true" title="Вкладка спит">💤</span>' : '';
        const groupBadge = grp ? `<span class="tab-group-dot" title="${escapeAttr(grp.name)}"></span>` : '';
        const cont = t.containerId ? containerById(t.containerId) : null;
        const containerBadge = cont ? `<span class="tab-container-dot" title="${escapeAttr(cont.name)}"></span>` : '';
        const torBadge = t.proxyMode === 'tor' ? '<span class="tor-badge" title="Через Tor" aria-hidden="true">🧅</span>'
          : t.proxyMode === 'custom' ? '<span class="tor-badge" title="Через прокси" aria-hidden="true">🌐</span>' : '';
        const splitBadge = t.id === splitTabId ? '<span class="split-badge" aria-hidden="true" title="Разделённый экран">▥</span>' : '';
        // Favicon вкладки (data: URL из main proxy; CSP img-src data: + safe). Иначе универсальная иконка.
        const faviconHtml = t.favicon
          ? `<img class="favicon" src="${escapeAttr(t.favicon)}" alt="" width="14" height="14">`
          : `<span class="favicon" aria-hidden="true">🌐</span>`;
        // Индикатор звука: вкладка играет / приглушена (клик переключает мьют).
        const muteLabel = t.muted ? 'Включить звук' : 'Выключить звук';
        const audioBadge = (t.audible || t.muted)
          ? `<button type="button" class="audio-badge" data-audio-tab="${escapeAttr(t.id)}" title="${muteLabel}" aria-label="${muteLabel}">${t.muted ? '🔇' : '🔊'}</button>`
          : '';

        div.innerHTML = `${groupBadge}${containerBadge}${torBadge}${pinIcon}${faviconHtml}<span class="tab-title">${titleText}</span>${sleepBadge}${splitBadge}${audioBadge}${incognitoBadge}${pdfBadge}${closeBtn}`;
        if (grp) {
          const gd = div.querySelector('.tab-group-dot');
          if (gd) gd.style.background = grp.color; // CSSOM, не inline-атрибут
        }
        if (cont) {
          const cd = div.querySelector('.tab-container-dot');
          if (cd) cd.style.background = cont.color; // CSSOM, не inline-атрибут
        }
        // Цвет темы страницы → тинт верхней границы вкладки (CSS-цвет, browser no-op если invalid).
        if (t.themeColor) { try { div.style.borderTop = '2px solid ' + t.themeColor; } catch (e2) { /* ignore */ } }

        // Превью при наведении: реальный кадр страницы (captureTabPreview).
        div.addEventListener('mouseenter', () => {
          clearTimeout(tabPreviewTimer);
          tabPreviewTimer = setTimeout(() => showTabPreview(div, t), 550);
        });
        div.addEventListener('mouseleave', hideTabPreview);

        // Click на вкладку
        div.addEventListener('click', (e) => {
          hideTabPreview();
          if (e.target.closest('.close')) {
            e.stopPropagation();
            closeTab(t.id);
          } else {
            // Двойной клик — закрепить/открепить вкладку
            if (e.detail === 2) { t.pinned = !t.pinned; renderTabs(); }
            div.focus();
            setActiveTab(t.id);
          }
        });

        // Middle-click закрывает
        div.addEventListener('auxclick', (e) => {
          if (e.button === 1) { e.preventDefault(); closeTab(t.id); }
        });

        // Drag & drop
        div.addEventListener('dragstart', (e) => {
          hideTabPreview();
          dragSource = t.id;
          div.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', t.id);
          // Межоконный перенос: id живёт до подтверждения от окна-получателя.
          t._dragId = 'drag-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
          try {
            e.dataTransfer.setData(MIX_TAB_MIME, JSON.stringify({
              dragId: t._dragId,
              url: t.url,
              title: t.title || '',
              pinned: !!t.pinned,
              groupId: t.groupId || null,
            }));
          } catch (e2) { /* ignore */ }
        });
        div.addEventListener('dragend', () => {
          div.classList.remove('dragging');
          elTabsBar.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
          dragSource = null;
        });
        div.addEventListener('dragover', (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          const els = elTabsBar.querySelectorAll('.tab');
          els.forEach(el => el.classList.remove('drag-over'));
          div.classList.add('drag-over');
        });
        div.addEventListener('drop', (e) => {
          e.preventDefault();
          div.classList.remove('drag-over');
          // Перестановка выполняется здесь: в dragend цель drop уже неизвестна.
          if (dragSource) {
            const from = tabs.findIndex(x => x.id === dragSource);
            const to = tabs.findIndex(x => x.id === t.id);
            if (from !== -1 && to !== -1 && from !== to) {
              const [removed] = tabs.splice(from, 1);
              tabs.splice(to, 0, removed);
              renderTabs();
            }
            dragSource = null;
          }
          setActiveTab(t.id);
        });
        div.draggable = true;

        // Контекстное меню
        div.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          e.stopPropagation();
          contextMenuTabId = t.id;
          updateReadingMenuLabelAsync(t);
          showTabContextMenu(e);
        });

        elTabsBar.appendChild(div);
      });

      // Кнопка новой вкладки
      const nt = document.createElement('button');
      nt.type = 'button';
      nt.className = 'new-tab';
      nt.title = 'Новая вкладка (Ctrl+T)';
      nt.setAttribute('aria-label', 'Новая вкладка (Ctrl+T)');
      nt.innerHTML = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
      nt.addEventListener('click', () => newTab());
      nt.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); showNewTabContainerMenu(e); });
      elTabsBar.appendChild(nt);
    }

    function updateTabTitle(id) {
      const t = tabs.find(x => x.id === id);
      if (!t || !t.webview) return;
      try {
        const title = t.webview.getTitle() || 'Новая вкладка';
        t.title = title;
      } catch {}
    }

    function updateReadingMenuLabel(url, inList) {
      const lbl = document.getElementById('readingLabel');
      if (lbl) lbl.textContent = inList ? 'Убрать из списка чтения' : 'Прочитать позже';
      void url;
    }

    async function updateReadingMenuLabelAsync(t) {
      const lbl = document.getElementById('readingLabel');
      if (!lbl || !t) return;
      try {
        const list = await mixApi.readingList();
        const inList = Array.isArray(list) && list.some((e) => e.url === t.url);
        updateReadingMenuLabel(t.url, inList);
      } catch (e2) { /* ignore */ }
    }

    // Пункты «открыть в контейнере» в меню вкладки (динамический список).
    function fillTabContainerMenuItems() {
      const box = document.getElementById('tcItems');
      const sep = document.getElementById('tcSeparator');
      if (!box) return;
      box.textContent = '';
      const t = tabs.find(x => x.id === contextMenuTabId);
      const list = containersList();
      if (sep) sep.hidden = !t;
      if (!t) return;
      const addItem = (label, color, cid, proxyMode, iconText) => {
        const d = document.createElement('div');
        d.className = 'ctx-item';
        const icon = document.createElement('span');
        icon.className = 'icon';
        if (iconText) {
          icon.textContent = iconText;
        } else {
          const dot = document.createElement('span');
          dot.className = 'tab-container-dot';
          dot.style.background = color || 'transparent';
          icon.appendChild(dot);
        }
        const lab = document.createElement('span');
        lab.className = 'label';
        lab.textContent = label;
        d.appendChild(icon);
        d.appendChild(lab);
        d.addEventListener('click', () => {
          elTabContextMenu.classList.remove('open');
          newTab(t.url, t.tor, t.incognito, cid, proxyMode);
        });
        box.appendChild(d);
      };
      if (t.containerId) addItem('Без контейнера', 'transparent', null);
      for (const c of list) {
        if (t.containerId === c.id) continue;
        addItem(c.name, c.color, c.id);
      }
      // Прокси на вкладку: Tor- или пользовательский прокси-сессия, либо обычная.
      if (t.proxyMode === 'tor') addItem('Открыть без Tor', null, null, null, '🌐');
      else addItem('Открыть через Tor', null, null, 'tor', '🧅');
      const hasCustomProxy = !!(config && config.proxy && config.proxy.host);
      if (hasCustomProxy) {
        if (t.proxyMode === 'custom') addItem('Открыть без прокси', null, null, null, '🌐');
        else addItem('Открыть через прокси', null, null, 'custom', '🌐');
      }
    }

    // Меню кнопки «+» по правому клику: обычная/Tor-вкладка или в контейнере.
    function showNewTabContainerMenu(e) {
      const list = containersList();
      elWvMenu.innerHTML = '';
      const addItem = (label, color, cid, proxyMode, iconText) => {
        const d = document.createElement('div');
        d.className = 'wv-menu-item';
        d.setAttribute('role', 'menuitem');
        const icon = document.createElement('span');
        icon.className = 'wv-menu-icon';
        if (iconText) {
          icon.textContent = iconText;
        } else {
          const dot = document.createElement('span');
          dot.className = 'tab-container-dot';
          dot.style.background = color || 'transparent';
          icon.appendChild(dot);
        }
        const lab = document.createElement('span');
        lab.textContent = label;
        d.appendChild(icon);
        d.appendChild(lab);
        d.addEventListener('click', () => { closeWvMenu(); newTab(undefined, false, false, cid, proxyMode); });
        elWvMenu.appendChild(d);
      };
      addItem('Новая обычная вкладка', 'transparent', null);
      for (const c of list) addItem(c.name, c.color, c.id);
      const sep = document.createElement('div');
      sep.className = 'wv-menu-sep';
      elWvMenu.appendChild(sep);
      addItem('Новая Tor-вкладка', null, null, 'tor', '🧅');
      if (config && config.proxy && config.proxy.host) addItem('Новая прокси-вкладка', null, null, 'custom', '🌐');
      elWvMenu.classList.add('open');
      const w = elWvMenu.offsetWidth || 220;
      const h = elWvMenu.offsetHeight || 160;
      elWvMenu.style.left = Math.max(8, Math.min(e.clientX, window.innerWidth - w - 12)) + 'px';
      elWvMenu.style.top = Math.max(8, Math.min(e.clientY + 6, window.innerHeight - h - 12)) + 'px';
    }

    function showTabContextMenu(e) {
      fillTabContainerMenuItems();
      elTabContextMenu.classList.add('open');
      const menuEl = elTabContextMenu;
      const x = Math.min(e.clientX, window.innerWidth - 260);
      const y = Math.min(e.clientY, window.innerHeight - menuEl.offsetHeight);
      menuEl.style.left = x + 'px';
      menuEl.style.top = y + 'px';
    }

    // Действия с вкладками
    window.mixTabActions = {
      newTabHere() {
        const t = tabs.find(x => x.id === contextMenuTabId);
        newTab(t ? t.url : config.homepage);
        elTabContextMenu.classList.remove('open');
      },
      bookmarkTab() {
        const t = tabs.find(x => x.id === contextMenuTabId);
        if (!t) return;
        mixApi.bookmarksAdd(t.url, t.title).then(() => updateBookmarkStar(t.url)).catch(() => { /* ignore */ });
        showShotToast('⭐ Добавлено в закладки');
        elTabContextMenu.classList.remove('open');
      },
      toggleReadingList() {
        const t = tabs.find(x => x.id === contextMenuTabId);
        elTabContextMenu.classList.remove('open');
        if (!t) return;
        mixApi.readingToggle(t.url, t.title).then((res) => {
          if (res && res.ok) {
            showShotToast(res.inList ? '📚 Добавлено в список чтения' : 'Убрано из списка чтения');
            updateReadingMenuLabel(t.url, res.inList);
          }
        }).catch(() => { /* ignore */ });
      },
      copyUrl() {
        const t = tabs.find(x => x.id === contextMenuTabId);
        if (!t) return;
        const saved = t.url;
        // Временно устанавливаем активную вкладку, чтобы copyActiveUrl взял её URL
        const prev = activeTabId;
        activeTabId = t.id;
        copyActiveUrl();
        activeTabId = prev;
        void saved;
        elTabContextMenu.classList.remove('open');
      },
      pinTab() {
        if (!contextMenuTabId) return;
        const t = tabs.find(x => x.id === contextMenuTabId);
        if (t) { t.pinned = !t.pinned; renderTabs(); }
        elTabContextMenu.classList.remove('open');
      },
      toggleTabSleep() {
        const t = tabs.find(x => x.id === contextMenuTabId);
        if (t) {
          if (t.sleeping) wakeHibernatedTab(t);
          else hibernateTab(t, { force: true });
        }
        elTabContextMenu.classList.remove('open');
      },
      async groupTab() {
        const t = tabs.find(x => x.id === contextMenuTabId);
        elTabContextMenu.classList.remove('open');
        if (!t) return;
        const name = await askFolderName('Название группы:');
        if (name) createGroupForTab(t, name);
      },
      ungroupTab() {
        const t = tabs.find(x => x.id === contextMenuTabId);
        elTabContextMenu.classList.remove('open');
        if (t) removeTabFromGroup(t);
      },
      splitTab() {
        const t = tabs.find(x => x.id === contextMenuTabId);
        elTabContextMenu.classList.remove('open');
        if (!t) return;
        const other = t.id === activeTabId ? tabs.find(x => x.id !== activeTabId) : t;
        if (other) openSplitView(other.id);
      },
      closeSplit() {
        elTabContextMenu.classList.remove('open');
        closeSplitView();
      },
      newWindowTab() {
        if (!contextMenuTabId) return;
        const t = tabs.find(x => x.id === contextMenuTabId);
        if (t) {
          mixApi.newWindow({ url: t.url, tor: t.tor, incognito: !!t.incognito });
          closeTab(t.id);
        }
        elTabContextMenu.classList.remove('open');
      },
      openIncognito() {
        mixApi.newWindow({ incognito: true });
        elTabContextMenu.classList.remove('open');
      },
      moveTabToWindow() {
        if (!contextMenuTabId) return;
        const t = tabs.find(x => x.id === contextMenuTabId);
        if (t) {
          mixApi.newWindow({ url: t.url, tor: t.tor, incognito: !!t.incognito });
          closeTab(t.id);
        }
        elTabContextMenu.classList.remove('open');
      },
      async duplicateTab() {
        if (!contextMenuTabId) return;
        const t = tabs.find(x => x.id === contextMenuTabId);
        if (t) {
          const newId = await newTab(t.url, t.tor, t.incognito);
          const newTabObj = tabs.find(x => x.id === newId);
          if (newTabObj) {
            newTabObj.zoom = t.zoom || 1;
            if (t.groupId && groupById(t.groupId)) newTabObj.groupId = t.groupId;
          }
        }
        elTabContextMenu.classList.remove('open');
      },
      muteTab() {
        const id = contextMenuTabId;
        elTabContextMenu.classList.remove('open');
        toggleTabMute(id);
        const lbl = document.getElementById('muteLabel');
        const t = tabs.find(x => x.id === id);
        if (lbl && t) lbl.textContent = t.muted ? 'Включить звук' : 'Выключить звук';
      },
      closeTab() {
        if (!contextMenuTabId) return;
        closeTab(contextMenuTabId);
        elTabContextMenu.classList.remove('open');
      },
      closeOthers() {
        const keep = contextMenuTabId;
        if (!keep) return;
        tabs.slice().forEach((t) => { if (t.id !== keep) closeTab(t.id); });
        elTabContextMenu.classList.remove('open');
      },
      pinnedOnly() {
        pinnedOnlyMode = !pinnedOnlyMode;
        renderTabs();
        // Если активная вкладка стала скрытой — активируем ближайшую закреплённую
        if (pinnedOnlyMode) {
          const active = tabs.find((t) => t.id === activeTabId);
          if (active && !active.pinned) {
            const next = tabs.find((t) => t.pinned);
            if (next) setActiveTab(next.id);
          }
        }
        elTabContextMenu.classList.remove('open');
      },
      togglePin(id) {
        const t = tabs.find((x) => x.id === (id || contextMenuTabId));
        if (t) { t.pinned = !t.pinned; renderTabs(); saveSessionState(); }
      },
    };

    // --- Сохранение / восстановление сессии ---
    const closedTabsStack = [];
    let sessionSaveTimer = null;
    let sessionSavePaused = false;
    let startupPageUrl = '';
    async function sendSessionState() {
      try {
        await mixApi.sessionSave(tabs.map(t => ({ url: t.url, title: t.title, isPinned: !!t.pinned, incognito: !!t.incognito, groupId: t.groupId || null, containerId: t.containerId || null, proxyMode: t.proxyMode || null })));
      } catch {}
    }
    function saveSessionState() {
      if (sessionSavePaused) return;
      if (sessionSaveTimer) clearTimeout(sessionSaveTimer);
      sessionSaveTimer = setTimeout(sendSessionState, 250);
    }
    async function restoreClosedTab() {
      const tab = closedTabsStack.pop();
      if (!tab) return;
      const id = await newTab(tab.url, tab.tor, !!tab.incognito, tab.containerId || null, tab.proxyMode || null);
      const t = tabs.find((x) => x.id === id);
      if (t) { if (tab.pinned) t.pinned = true; renderTabs(); saveSessionState(); }
    }

    // --- Командная палитра в адресной строке (`>`) ---
    const COMMANDS = [
      { label: 'Новая вкладка', hint: 'Ctrl+T', run: () => newTab() },
      { label: 'Новое окно', hint: 'Ctrl+Shift+N', run: () => openNewWindow() },
      { label: 'История', hint: 'Ctrl+H', run: () => toggleHistory() },
      { label: 'Загрузки', hint: 'Ctrl+J', run: () => toggleDownloads() },
      { label: 'Закладки', hint: 'Ctrl+Shift+B', run: () => toggleBookmarks() },
      { label: 'Пароли', hint: 'Ctrl+Shift+L', run: () => togglePasswords() },
      { label: 'Настройки', hint: 'Ctrl+Shift+S', run: () => elModal.classList.add('open') },
      { label: 'Поиск по вкладкам', hint: 'Ctrl+Shift+A', run: () => toggleTabSearch() },
      { label: 'Комбинации клавиш', hint: 'Ctrl+/', run: () => toggleShortcuts() },
      { label: 'Добавить в закладки', hint: 'Ctrl+D', run: () => addBookmark() },
      { label: 'Вернуть закрытую вкладку', hint: 'Ctrl+Shift+T', run: () => restoreClosedTab() },
      { label: 'Обновить страницу', hint: 'Ctrl+R', run: () => reload() },
      { label: 'Печать страницы', hint: 'Ctrl+P', run: () => printActivePage() },
      { label: 'Сохранить как PDF', hint: 'Ctrl+Shift+P', run: () => printPageToPdf() },
      { label: 'Zen-режим', hint: 'F8', run: () => toggleZen() },
      { label: 'Очистить данные', run: () => toggleClearData() },
      {
        label: 'Переключить тему', hint: 'Тёмная / светлая',
        run: async () => {
          const next = config.theme === 'light' ? 'dark' : 'light';
          config.theme = next;
          applyShellTheme(next);
          try { await mixApi.setConfig({ theme: next }); } catch (e2) { /* ignore */ }
        },
      },
      {
        label: 'Показать/скрыть панель закладок',
        run: async () => {
          config.showBookmarksBar = !(config.showBookmarksBar === true);
          try { await mixApi.setConfig({ showBookmarksBar: !!config.showBookmarksBar }); } catch (e2) { /* ignore */ }
          loadBookmarksBar();
        },
      },
      { label: 'Усыпить остальные вкладки', run: () => { tabs.forEach((t) => { if (t.id !== activeTabId) hibernateTab(t, { force: true }); }); } },
      { label: 'Разделить экран', run: () => { const other = tabs.find((t) => t.id !== activeTabId); if (other) openSplitView(other.id); } },
      { label: 'Закрыть разделённый экран', run: () => closeSplitView() },
      { label: 'Перевести страницу', run: () => translateActivePage() },
      { label: 'Вернуть оригинал', run: () => restoreTranslatedPage() },
    ];

    // Нечёткое совпадение: подпоследовательность символов с бонусом за начало слова.
    function fuzzyScore(text, query) {
      const t = String(text || '').toLowerCase();
      const q = String(query || '').toLowerCase().trim();
      if (!q) return 1;
      let ti = 0;
      let score = 0;
      let streak = 0;
      for (const ch of q) {
        const idx = t.indexOf(ch, ti);
        if (idx === -1) return -1;
        streak = idx === ti ? streak + 1 : 0;
        score += 1 + streak * 2 - Math.min(idx - ti, 10) * 0.1;
        ti = idx + 1;
      }
      return score;
    }

    function runFirstCommand(value) {
      const raw = String(value || '').trim();
      if (!raw.startsWith('>')) return false;
      const query = raw.slice(1).trim().toLowerCase();
      const best = COMMANDS
        .map((c) => ({ c, score: fuzzyScore(c.label, query) }))
        .filter((x) => x.score >= 0)
        .sort((a, b) => b.score - a.score)[0];
      const cmd = best ? best.c : null;
      if (!cmd) return false;
      try { cmd.run(); } catch (e2) { /* ignore */ }
      elAddress.value = '';
      return true;
    }

    // --- Автодополнение адресной строки (история поиска + закладки + подсказки MIX Search) ---
    let acItems = [];
    let acSeq = 0;
    async function updateAutocomplete() {
      const q = (elAddress.value || '').trim();
      if (!q) { hideAutocomplete(); return; }
      if (q.startsWith('>')) {
        const query = q.slice(1).trim().toLowerCase();
        acItems = COMMANDS
          .map((c) => ({ c, score: fuzzyScore(c.label, query) }))
          .filter((x) => x.score >= 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 8)
          .map((x) => ({ text: x.c.label, hint: x.c.hint || '', kind: 'command', command: x.c }));
        renderAutocomplete();
        return;
      }
      const seq = ++acSeq;
      try {
        const [history, bookmarks] = await Promise.all([
          mixApi.searchHistoryGet(q),
          mixApi.bookmarksSearch(q),
        ]);
        if (seq !== acSeq) return; // устаревший ответ
        acItems = [];
        for (const h of history || []) { if (h && h !== q) acItems.push({ text: String(h), kind: 'history' }); }
        for (const b of bookmarks || []) { if (b && b.url) acItems.push({ text: String(b.title || b.url), url: b.url, kind: 'bookmark' }); }

        // Подсказки из MIX Search (через main; внешних сервисов не касаемся).
        if (mixApi.suggest && config.searchSuggest !== false) {
          let suggestions = [];
          try { suggestions = await mixApi.suggest(q); } catch { suggestions = []; }
          if (seq !== acSeq) return;
          const seen = new Set(acItems.map((i) => String(i.text || '').toLowerCase()));
          for (const s of suggestions || []) {
            const text = String(s || '').trim();
            if (!text || seen.has(text.toLowerCase())) continue;
            seen.add(text.toLowerCase());
            acItems.push({ text, kind: 'suggest' });
          }
        }
        renderAutocomplete();
      } catch { hideAutocomplete(); }
    }
    function renderAutocomplete() {
      if (!acItems || !acItems.length) { hideAutocomplete(); return; }
      const html = acItems.slice(0, 8).map((item, i) => `
        <div class="ac-item" role="option" data-ac-index="${i}">
          <span class="ac-icon">${item.kind === 'bookmark' ? '⭐' : item.kind === 'command' ? '⌘' : item.kind === 'suggest' ? '🔎' : '🔍'}</span>
          <span class="ac-query">${escapeHtml(String(item.text || ''))}</span>
          ${item.hint ? `<span class="ac-hint">${escapeHtml(String(item.hint))}</span>` : ''}
        </div>`).join('');
      elAutocomplete.innerHTML = html;
      elAutocomplete.classList.add('open');
      elAutocomplete.setAttribute('aria-hidden', 'false');
    }
    function onAcClick(i) {
      hideAutocomplete();
      const r = acItems[i];
      if (r && r.kind === 'command' && r.command) {
        try { r.command.run(); } catch (e2) { /* ignore */ }
        elAddress.value = '';
      } else if (r && r.kind === 'bookmark' && r.url) newTab(r.url);
      else if (r && r.text) navigateTo(r.text);
    }
    // CSP: без inline-обработчиков в списке автодополнения.
    elAutocomplete.addEventListener('click', (e) => {
      const item = e.target.closest && e.target.closest('.ac-item');
      if (!item) return;
      const i = parseInt(item.getAttribute('data-ac-index'), 10);
      if (!isNaN(i)) onAcClick(i);
    });
    function hideAutocomplete() {
      elAutocomplete.classList.remove('open');
      elAutocomplete.setAttribute('aria-hidden', 'true');
    }

    // --- Навигация ---
    function navigateTo(input, allowHttp) {
      sessionSavePaused = false;
      if (!input) { if (config.homepage) navigateTo(config.homepage); return; }
      let url = input.trim();
      if (!url) { if (config.homepage) navigateTo(config.homepage); return; }
      // Встроенная стартовая страница (file://) — открываем как есть
      if (/^file:\/\//i.test(url)) {
        const ft = activeTabId ? tabs.find(x => x.id === activeTabId) : null;
        if (ft && ft.webview) {
          ft.webview.loadURL(url);
          ft.url = url;
          elAddress.value = '';
          updateChip(url);
        }
        return;
      }
      const searchServer = getSearchBase();
      let isSearch = false;

      if (!/^https?:\/\//i.test(url)) {
        if (/^www\./i.test(url)) url = 'https://' + url;
        else if (isSearchQuery(url)) { url = buildSearchUrl(url); isSearch = true; }
        else url = 'https://' + url;
      }
      // .onion резолвится только через Tor: из обычной вкладки открываем новую
      // Tor-вкладку; внутри Tor-вкладки грузим как есть и не апгрейдим на HTTPS.
      const onion = isOnionUrl(url);
      if (onion) {
        const curT = activeTabId ? tabs.find(x => x.id === activeTabId) : null;
        if (!curT || curT.proxyMode !== 'tor') {
          newTab(url, false, false, null, 'tor');
          showShotToast('🧅 .onion открыт в Tor-вкладке');
          return;
        }
      }
      if (!onion && !allowHttp && config.forceHttps && config.httpsInterstitial && /^http:\/\//i.test(url) && !url.startsWith(searchServer)) {
        showHttpsWarning(url);
        return;
      }
      if (!onion && !allowHttp && config.forceHttps && url.startsWith('http://') && !url.startsWith(searchServer)) url = 'https://' + url.slice(7);

      // Поисковая вкладка открывается в новой вкладке
      if (isSearch) {
        newTab(url);
        return;
      }

      const t = activeTabId ? tabs.find(x => x.id === activeTabId) : null;
      if (t && t.webview) {
        showLoading();
        t.webview.loadURL(url);
        t.url = url;
        elAddress.value = url;
        updateChip(url);
      }
    }

    function showLoading() {
      const t = activeTabId ? tabs.find(x => x.id === activeTabId) : null;
      if (t) t.loading = true;
      renderTabs();
    }

    function isSearchQuery(s) { return !s.includes('.') || s.includes(' '); }
    function getSearchBase() {
      const domain = (config && config.domain && config.domain.enabled) ? String(config.domain.url || '').trim().replace(/\/+$/, '') : '';
      if (domain) return domain;
      return String((config && config.searchServerUrl) || SEARCH_SERVER).trim().replace(/\/+$/, '');
    }

    // --- Поисковые движки (Brave-стиль): встроенные + свои шаблоны ---
    let searchEnginesDraft = null;
    function customEnginesDraft() {
      if (!Array.isArray(searchEnginesDraft)) {
        searchEnginesDraft = (config.searchEngines || []).map((e) => ({ id: e.id, name: e.name, template: e.template }));
      }
      return searchEnginesDraft;
    }
    function buildSearchUrl(query) {
      const api = window.MIX_SEARCH_ENGINES;
      if (!api) return getSearchBase() + '/?q=' + encodeURIComponent(query);
      return api.buildSearchUrl(api.resolveEngine(customEnginesDraft(), config.defaultSearchEngine || 'mix'), query, getSearchBase());
    }
    function renderSearchEngines() {
      const api = window.MIX_SEARCH_ENGINES;
      if (!api) return;
      const draft = customEnginesDraft();
      const engines = api.allEngines(draft);
      if (elCfgDefaultSearchEngine) {
        const prev = elCfgDefaultSearchEngine.value;
        const current = engines.some((e) => e.id === config.defaultSearchEngine) ? config.defaultSearchEngine : 'mix';
        elCfgDefaultSearchEngine.textContent = '';
        for (const e of engines) {
          const o = document.createElement('option');
          o.value = e.id;
          o.textContent = e.name;
          elCfgDefaultSearchEngine.appendChild(o);
        }
        // Не сбрасываем несохранённый выбор пользователя при перерисовке списка.
        elCfgDefaultSearchEngine.value = engines.some((e) => e.id === prev) ? prev : current;
      }
      if (elCustomEnginesList) {
        elCustomEnginesList.textContent = '';
        for (const e of draft) {
          const row = document.createElement('div');
          row.className = 'engine-row';
          const name = document.createElement('span');
          name.className = 'engine-name';
          name.textContent = e.name + ' — ' + e.template;
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'engine-del';
          del.textContent = '✕';
          del.setAttribute('aria-label', 'Удалить движок ' + e.name);
          del.addEventListener('click', () => {
            searchEnginesDraft = customEnginesDraft().filter((x) => x.id !== e.id);
            renderSearchEngines();
          });
          row.append(name, del);
          elCustomEnginesList.appendChild(row);
        }
      }
    }
    if (elBtnAddSearchEngine) {
      elBtnAddSearchEngine.addEventListener('click', () => {
        const api = window.MIX_SEARCH_ENGINES;
        const name = elCfgCustomEngineName ? elCfgCustomEngineName.value.trim() : '';
        const template = elCfgCustomEngineTemplate ? elCfgCustomEngineTemplate.value.trim() : '';
        if (!api || !name || !api.isValidTemplate(template)) {
          showShotToast('Укажите название и шаблон с {query} (http/https)');
          return;
        }
        const id = ('custom-' + name).toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 32);
        searchEnginesDraft = customEnginesDraft().filter((x) => x.id !== id);
        searchEnginesDraft.push({ id, name, template });
        if (elCfgCustomEngineName) elCfgCustomEngineName.value = '';
        if (elCfgCustomEngineTemplate) elCfgCustomEngineTemplate.value = '';
        renderSearchEngines();
      });
    }
    function goBack() { const t = curTab(); if (t && t.webview) { try { t.webview.goBack(); } catch {} } }
    function goForward() { const t = curTab(); if (t && t.webview) { try { t.webview.goForward(); } catch {} } }
    function reload() { const t = curTab(); if (t && t.webview) { try { t.webview.reload(); } catch {} } }
    function hardReload() { const t = curTab(); if (t && t.webview) { try { t.webview.reloadIgnoringCache(); } catch {} } }
    function curTab() { return activeTabId ? tabs.find(x => x.id === activeTabId) : null; }

    // --- Поиск по вкладкам (Ctrl+Shift+A) ---
    const elTabSearch = document.getElementById('tabSearch');
    const elTabSearchInput = document.getElementById('tabSearchInput');
    const elTabSearchList = document.getElementById('tabSearchList');
    let tabSearchIndex = 0;

    function renderTabSearch() {
      const q = (elTabSearchInput.value || '').trim().toLowerCase();
      const items = tabs.filter((t) => !q || ((t.title || '') + ' ' + (t.url || '')).toLowerCase().includes(q));
      tabSearchIndex = Math.min(tabSearchIndex, Math.max(0, items.length - 1));
      elTabSearchList.textContent = '';
      if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'ts-empty';
        empty.textContent = 'Нет подходящих вкладок';
        elTabSearchList.appendChild(empty);
        elTabSearch._items = [];
        return;
      }
      items.forEach((t, idx) => {
        const row = document.createElement('div');
        row.className = 'ts-item' + (idx === tabSearchIndex ? ' sel' : '');
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', idx === tabSearchIndex ? 'true' : 'false');

        const fav = document.createElement('span');
        fav.className = 'ts-fav';
        fav.textContent = t.pinned ? '📌' : (t.incognito ? '🕵' : '🌐');
        const title = document.createElement('span');
        title.className = 'ts-title';
        title.textContent = t.title || t.url || 'Новая вкладка';
        const url = document.createElement('span');
        url.className = 'ts-url';
        url.textContent = t.url || '';

        row.appendChild(fav);
        row.appendChild(title);
        row.appendChild(url);
        row.addEventListener('click', () => { closeTabSearch(); setActiveTab(t.id); });
        row.addEventListener('mousemove', () => {
          if (tabSearchIndex !== idx) { tabSearchIndex = idx; renderTabSearch(); }
        });
        elTabSearchList.appendChild(row);
      });
      elTabSearch._items = items;
    }

    function openTabSearch() {
      if (!tabs.length) return;
      elTabSearch.classList.add('open');
      elTabSearchInput.value = '';
      tabSearchIndex = 0;
      renderTabSearch();
      setTimeout(() => { try { elTabSearchInput.focus(); } catch (e2) { /* ignore */ } }, 10);
    }
    function closeTabSearch() { elTabSearch.classList.remove('open'); }
    function toggleTabSearch() { elTabSearch.classList.contains('open') ? closeTabSearch() : openTabSearch(); }

    // --- Главное меню браузера ---
    function updateAppMenuState() {
      const val = document.getElementById('amZoomVal');
      if (val) {
        const t = curTab();
        val.textContent = Math.round(((t && t.zoom) || 1) * 100) + '%';
      }
      const name = document.getElementById('amProfileName');
      if (name) name.textContent = (config.profile && config.profile.name) || 'MIX';
    }
    function renderMenuWorkspaces() {
      const box = document.getElementById('amWorkspaces');
      if (!box) return;
      box.textContent = '';
      const list = loadSavedSessions().slice(0, 6);
      if (!list.length) {
        const empty = document.createElement('div');
        empty.className = 'am-empty';
        empty.textContent = 'Нет сохранённых';
        box.appendChild(empty);
        return;
      }
      for (const s of list) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'am-item';
        btn.innerHTML = '<span class="am-ico"><svg class="ui-icon" aria-hidden="true"><use href="#ui-group"></use></svg></span><span class="am-label"></span><span class="am-key"></span>';
        btn.querySelector('.am-label').textContent = s.name || 'Пространство';
        btn.querySelector('.am-key').textContent = (s.tabs ? s.tabs.length : 0) + ' в.';
        btn.addEventListener('click', async () => {
          closeAppMenu();
          await openSavedSession(s);
        });
        box.appendChild(btn);
      }
    }

    function openAppMenu() {
      if (!elAppMenu) return;
      updateAppMenuState();
      renderMenuWorkspaces();
      elAppMenu.classList.add('open');
      if (elAppMenuBackdrop) elAppMenuBackdrop.hidden = false;
      if (elBtnAppMenu) {
        elBtnAppMenu.setAttribute('aria-expanded', 'true');
        // Позиционируем строго под кнопкой меню, чтобы не накрывать тулбар.
        const r = elBtnAppMenu.getBoundingClientRect();
        const w = elAppMenu.offsetWidth || 320;
        elAppMenu.style.top = Math.round(r.bottom + 6) + 'px';
        elAppMenu.style.left = Math.round(Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8))) + 'px';
        elAppMenu.style.right = 'auto';
      }
    }
    function closeAppMenu() {
      if (elAppMenu) elAppMenu.classList.remove('open');
      if (elAppMenuBackdrop) elAppMenuBackdrop.hidden = true;
      if (elBtnAppMenu) elBtnAppMenu.setAttribute('aria-expanded', 'false');
    }
    function toggleAppMenu() {
      if (elAppMenu && elAppMenu.classList.contains('open')) closeAppMenu();
      else openAppMenu();
    }
    if (elBtnAppMenu) {
      elBtnAppMenu.addEventListener('click', (e) => { e.stopPropagation(); toggleAppMenu(); });
    }
    document.addEventListener('click', (e) => {
      if (!elAppMenu || !elAppMenu.classList.contains('open')) return;
      if (elAppMenu.contains(e.target) || (elBtnAppMenu && elBtnAppMenu.contains(e.target))) return;
      closeAppMenu();
    }, true);
    if (elAppMenu) {
      elAppMenu.addEventListener('click', (e) => {
        if (e.target.closest('[data-call], [data-mixapi], [data-taba]')) setTimeout(closeAppMenu, 0);
      });
    }
    // Клик по странице (webview) не доходит до документа оболочки — закрываем через подложку.
    if (elAppMenuBackdrop) elAppMenuBackdrop.addEventListener('click', closeAppMenu);
    window.addEventListener('resize', closeAppMenu);

    elTabSearchInput.addEventListener('input', () => { tabSearchIndex = 0; renderTabSearch(); });
    elTabSearchInput.addEventListener('keydown', (e) => {
      const items = elTabSearch._items || [];
      if (e.key === 'Escape') { e.preventDefault(); closeTabSearch(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); if (items.length) { tabSearchIndex = (tabSearchIndex + 1) % items.length; renderTabSearch(); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (items.length) { tabSearchIndex = (tabSearchIndex - 1 + items.length) % items.length; renderTabSearch(); } }
      else if (e.key === 'Enter') {
        e.preventDefault();
        const item = items[tabSearchIndex];
        if (item) { closeTabSearch(); setActiveTab(item.id); }
      }
    });
    elTabSearch.addEventListener('mousedown', (e) => { if (e.target === elTabSearch) closeTabSearch(); });

    // --- Масштаб с запоминанием для сайта ---
    const ZOOM_SITES_KEY = 'mix.zoom.sites';
    function zoomSites() {
      try { const v = JSON.parse(localStorage.getItem(ZOOM_SITES_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
    }
    function originOfUrl(u) { try { const o = new URL(String(u || '')).origin; return o === 'null' ? '' : o; } catch { return ''; } }

    // --- «Забыть сайт»: очистка данных origin при уходе ---
    function forgetEnabledFor(origin) {
      const api = window.MIX_FORGET;
      if (!api) return false;
      return api.shouldForget({ globalOn: config.forgetOnLeave === true, sites: config.forgetSites || {}, origin: origin });
    }
    function maybeForgetOrigin(origin) {
      if (!origin || !forgetEnabledFor(origin)) return;
      try { mixApi.clearSiteData(origin, true); } catch (e2) { /* ignore */ }
    }
    function storedZoomFor(u) { const z = zoomSites()[originOfUrl(u)]; return (typeof z === 'number' && isFinite(z)) ? z : 1; }
    function rememberZoom(u, zoom) {
      const origin = originOfUrl(u);
      if (!origin) return;
      const map = zoomSites();
      if (Math.abs(zoom - 1) < 0.001) delete map[origin]; else map[origin] = zoom;
      try { localStorage.setItem(ZOOM_SITES_KEY, JSON.stringify(map)); } catch { /* ignore */ }
    }

    // --- Экономия памяти: усыпление неактивных вкладок ---
    // Страница выгружается в about:blank; при возврате загружается заново по сохранённому URL.
    const MEMORY_SAVER_INTERVAL = 60 * 1000;
    const MEMORY_SAVER_IDLE_MS = 30 * 60 * 1000;
    let memorySaverTimer = null;

    function hibernateTab(t, opts) {
      const force = !!(opts && opts.force);
      if (!t || t.sleeping || !t.webview) return false;
      if (t.id === activeTabId || t.id === splitTabId || t.pdfViewer) return false;
      if (!force && (t.audible || t.pinned)) return false;
      try {
        const live = (typeof t.webview.getURL === 'function') ? t.webview.getURL() : '';
        if (live && /^https?:/i.test(live)) t.url = live;
      } catch (e2) { /* ignore */ }
      t.sleeping = true;
      t.loading = false;
      t.lastActiveAt = Date.now();
      try { t.webview.style.display = 'none'; } catch (e2) { /* ignore */ }
      const wcvId = t.webview.dataset && t.webview.dataset.wcvId;
      if (wcvId && mixApi.wcv) {
        // Полный discard: процесс вкладки уничтожается, view пересоздастся при пробуждении.
        t.discarded = true;
        try { mixApi.wcv.action(wcvId, 'discard'); } catch (e2) { /* ignore */ }
      } else {
        try { t.webview.src = 'about:blank'; } catch (e2) { /* ignore */ }
      }
      renderTabs();
      saveSessionState();
      return true;
    }

    async function wakeHibernatedTab(t) {
      if (!t || !t.sleeping || !t.webview) return false;
      t.sleeping = false;
      t.lastActiveAt = Date.now();
      const wcvId = t.webview.dataset && t.webview.dataset.wcvId;
      if (t.discarded && wcvId && mixApi.wcv) {
        t.discarded = false;
        try { await mixApi.wcv.action(wcvId, 'wake'); } catch (e2) { /* ignore */ }
      }
      try { t.webview.loadURL(t.url); } catch (e2) {
        try { t.webview.src = t.url; } catch (e3) { /* ignore */ }
      }
      renderTabs();
      return true;
    }

    // Лимит памяти: усыпляем самые старые фоновые вкладки, пока суммарная
    // память процессов выше лимита. Возвращает список усыплённых id.
    let lastSystemMemoryMB = 0;
    async function enforceMemoryLimit() {
      if (!config || config.memorySaver === false) return [];
      if (!mixApi.processMetrics || !window.MIX_MEMORY) return [];
      const list = tabs.map((t) => ({ t, wcId: wcIdOfTab(t) })).filter((x) => x.wcId);
      if (!list.length) return [];
      let metrics = null;
      try { metrics = await mixApi.processMetrics(list.map((x) => x.wcId)); } catch (e2) { metrics = null; }
      if (!metrics || metrics.error) return [];
      const total = metrics.total || {};
      if (total.systemMemoryMB) lastSystemMemoryMB = total.systemMemoryMB;
      const limitMB = MIX_MEMORY.effectiveLimitMB(config.memoryLimitMB, lastSystemMemoryMB);
      const victims = MIX_MEMORY.chooseVictims(tabs, {
        totalMB: total.memoryMB || 0,
        limitMB,
        activeId: activeTabId,
        splitId: splitTabId,
        now: Date.now(),
        minIdleMs: config.memoryAggressive ? 60 * 1000 : 5 * 60 * 1000,
        maxVictims: config.memoryAggressive ? 5 : 3,
      });
      for (const id of victims) {
        const t = tabs.find((x) => x.id === id);
        if (t) hibernateTab(t);
      }
      return victims;
    }

    function startMemorySaver() {
      stopMemorySaver();
      if (!config || config.memorySaver === false) return;
      memorySaverTimer = setInterval(() => {
        if (!config || config.memorySaver === false) return;
        const baseIdle = config.memoryAggressive ? 5 * 60 * 1000 : MEMORY_SAVER_IDLE_MS;
        const now = Date.now();
        for (const t of tabs) {
          if (t.id === activeTabId || t.id === splitTabId || t.sleeping || t.audible || t.pinned || t.pdfViewer) continue;
          // Для тяжёлых сайтов (YouTube, VK, соцсети) порог короче.
          const idleMs = window.MIX_MEMORY ? MIX_MEMORY.idleThresholdMs(t.url, baseIdle) : baseIdle;
          if (t.lastActiveAt && now - t.lastActiveAt >= idleMs) hibernateTab(t);
        }
        enforceMemoryLimit().catch(() => { /* ignore */ });
      }, MEMORY_SAVER_INTERVAL);
    }
    function stopMemorySaver() { if (memorySaverTimer) { clearInterval(memorySaverTimer); memorySaverTimer = null; } }

    // Окно свёрнуто/скрыто: фоновые вкладки всё равно не видны, держать их
    // страницы в памяти незачем. Звучащие и закреплённые не трогаем.
    function hibernateHiddenWindowTabs(hidden) {
      if (!config || config.memorySaver === false) return [];
      const isHidden = hidden === undefined ? document.hidden : !!hidden;
      if (!isHidden) return [];
      const out = [];
      for (const t of tabs) {
        if (t.id === activeTabId || t.id === splitTabId || t.sleeping || t.audible || t.pinned || t.pdfViewer) continue;
        if (hibernateTab(t)) out.push(t.id);
      }
      return out;
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) hibernateHiddenWindowTabs(true);
    });

    // --- Перевод страниц (LibreTranslate через main; по умолчанию выключен) ---
    // Извлекаем текстовые узлы в самой странице и держим ссылки на них в window цели,
    // чтобы применить перевод вторым вызовом executeJavaScript.
    const TRANSLATE_EXTRACT_SCRIPT = `(function(){
      try {
        if (window.__mixTrNodes && window.__mixTrNodes.length) return window.__mixTrTexts || [];
        var skip = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|CODE|PRE|KBD)$/;
        var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
        var nodes = [], texts = [], n;
        while ((n = walker.nextNode()) && nodes.length < 400) {
          var p = n.parentElement;
          if (!p || skip.test(p.tagName)) continue;
          if (p.closest && p.closest('[data-no-translate], .no-translate')) continue;
          var raw = n.nodeValue;
          if (!raw || raw.trim().length < 2) continue;
          if (!/\\p{L}/u.test(raw)) continue;
          nodes.push(n); texts.push(raw);
        }
        window.__mixTrNodes = nodes;
        window.__mixTrTexts = texts;
        return texts;
      } catch (e) { return []; }
    })()`;

    function translateApplyScript(translations) {
      return `(function(){
        try {
          var nodes = window.__mixTrNodes || [];
          var tr = ${JSON.stringify(translations || [])};
          var count = 0;
          for (var i = 0; i < nodes.length && i < tr.length; i++) {
            var n = nodes[i];
            if (!n || !n.parentNode) continue;
            if (n.__mixOrig === undefined) n.__mixOrig = n.nodeValue;
            var lead = (n.__mixOrig.match(/^\\s*/) || [''])[0];
            var trail = (n.__mixOrig.match(/\\s*$/) || [''])[0];
            n.nodeValue = lead + String(tr[i] || '').trim() + trail;
            count++;
          }
          return count;
        } catch (e) { return 0; }
      })()`;
    }

    const TRANSLATE_RESTORE_SCRIPT = `(function(){
      try {
        var nodes = window.__mixTrNodes || [];
        for (var i = 0; i < nodes.length; i++) {
          if (nodes[i] && nodes[i].__mixOrig !== undefined) nodes[i].nodeValue = nodes[i].__mixOrig;
        }
        window.__mixTrNodes = []; window.__mixTrTexts = [];
        return true;
      } catch (e) { return false; }
    })()`;

    async function translateActivePage() {
      const t = curTab();
      if (!t || !t.webview) { showShotToast('❌ Нет активной вкладки'); return; }
      if (!config.translateEndpoint) {
        showShotToast('🌐 Перевод не настроен', 'Укажите сервер в Настройках → Перевод страниц');
        elModal.classList.add('open');
        return;
      }
      showShotToast('🌐 Перевод…', t.title || t.url);
      try {
        const texts = await t.webview.executeJavaScript(TRANSLATE_EXTRACT_SCRIPT);
        if (!Array.isArray(texts) || !texts.length) { showShotToast('🌐 Нечего переводить'); return; }
        const res = await mixApi.translate(texts, config.translateTarget || 'ru');
        if (!res || !res.ok) { showShotToast('❌ Ошибка перевода', (res && res.error) || ''); return; }
        const applied = await t.webview.executeJavaScript(translateApplyScript(res.translations));
        showShotToast('🌐 Переведено фрагментов: ' + (applied || 0), t.title || t.url);
      } catch (e2) {
        showShotToast('❌ Ошибка перевода', (e2 && e2.message) || '');
      }
    }

    async function restoreTranslatedPage() {
      const t = curTab();
      if (!t || !t.webview) return;
      try {
        await t.webview.executeJavaScript(TRANSLATE_RESTORE_SCRIPT);
        showShotToast('↩ Оригинал восстановлен');
      } catch (e2) { /* ignore */ }
    }

    // --- Масштаб страницы (zoom per-tab) ---
    const ZOOM_MIN = 0.25, ZOOM_MAX = 3.0, ZOOM_STEP = 0.1;
    function zoomTab(delta) {
      const t = curTab();
      if (!t || !t.webview) return;
      try {
        const current = t.webview.zoomFactor || 1;
        const next = Math.min(Math.max(current + delta, ZOOM_MIN), ZOOM_MAX);
        const zoom = Math.round(next * 100) / 100;
        t.webview.zoomFactor = zoom;
        t.zoom = zoom;
        rememberZoom(t.url, zoom);
        updateZoomIndicator();
      } catch {}
    }
    function resetZoom() {
      const t = curTab();
      if (!t || !t.webview) return;
      try { t.webview.zoomFactor = 1; t.zoom = 1; rememberZoom(t.url, 1); updateZoomIndicator(); } catch {}
    }
    function updateZoomIndicator() {
      const t = curTab();
      const zoom = (t && t.zoom) || 1;
      const el = document.getElementById('txtZoom');
      if (el) el.textContent = Math.round(zoom * 100) + '%';
    }

    // --- PDF Viewer (Просмотр PDF) ---
    function isPdfUrl(url) {
      try { return new URL(url).pathname.toLowerCase().endsWith('.pdf'); } catch { return false; }
    }
    function openPdfViewer(url) {
      const existing = tabs.find((t) => t.pdfViewer && t.url === url);
      if (existing) { setActiveTab(existing.id); return; }
      newTab(url, false);
      // newTab асинхронна — таб уже добавлен в массив
      const lastTab = tabs[tabs.length - 1];
      if (lastTab && lastTab.url === url) {
        lastTab.pdfViewer = true;
        renderTabs();
      }
    }
    function downloadPdf(url) {
      const link = document.createElement('a');
      link.href = url;
      link.download = url.split('/').pop() || 'file.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    // Контекстное меню вкладки: PDF-просмотрщик
    window.mixTabActions.savePdf = function () {
      const t = tabs.find((x) => x.id === contextMenuTabId);
      if (t && t.pdfViewer) downloadPdf(t.url);
      elTabContextMenu.classList.remove('open');
    };
    // Аннотирование PDF: снимаем видимую страницу и открываем в редакторе
    // скриншотов (прямоугольник/стрелка/текст/обрезка → PNG в screenshots).
    // Заполнение форм делает встроенный PDFium-просмотрщик (тулбар «Сохранить»).
    window.mixTabActions.annotatePdf = async function () {
      const t = tabs.find((x) => x.id === contextMenuTabId);
      elTabContextMenu.classList.remove('open');
      if (!t || !t.pdfViewer) return;
      let dataUrl = '';
      try { dataUrl = await captureTabDataUrl(t); } catch { dataUrl = ''; }
      if (!dataUrl) { showShotToast('❌ Не удалось снять страницу PDF'); return; }
      openShotEditor(dataUrl);
    };
    window.mixTabActions.openPdfExternal = function () {
      const t = tabs.find((x) => x.id === contextMenuTabId);
      if (t) mixApi.openExternal(t.url);
      elTabContextMenu.classList.remove('open');
    };

    // --- Find-in-page (Найти на странице) ---
    let findMatches = 0, findOrdinal = 0, findCaseSensitive = false;
    function openFind() {
      const t = curTab();
      if (!t || !t.webview) return;
      elFindInput.value = '';
      elFindCount.textContent = '';
      elFindPanel.classList.add('open');
      setTimeout(() => { elFindInput.focus(); elFindInput.select(); }, 30);
    }
    function closeFind() {
      elFindPanel.classList.remove('open');
      elFindInput.blur();
      const t = curTab();
      if (t && t.webview) { try { t.webview.stopFindInPage('clearSelection'); } catch {} }
    }
    function runFind(forward = true) {
      const t = curTab();
      if (!t || !t.webview) return;
      const text = elFindInput.value;
      if (!text) {
        try { t.webview.stopFindInPage('clearSelection'); } catch {}
        elFindCount.textContent = '';
        return;
      }
      try { t.webview.findInPage(text, { forward, findNext: true, matchCase: findCaseSensitive }); } catch {}
    }
    function toggleFindCase() {
      findCaseSensitive = !findCaseSensitive;
      elFindCaseBtn.classList.toggle('active', findCaseSensitive);
      const t = curTab();
      if (t && t.webview && elFindInput.value) { try { t.webview.stopFindInPage('clearSelection'); t.webview.findInPage(elFindInput.value, { matchCase: findCaseSensitive, findNext: false }); } catch {} }
    }
    function updateFindCount(e) {
      if (!elFindPanel.classList.contains('open')) return;
      findMatches = e?.result?.matches || 0;
      findOrdinal = e?.result?.activeMatchOrdinal || 0;
      elFindCount.textContent = findMatches ? `${findOrdinal}/${findMatches}` : '';
    }
    elFindPrev.addEventListener('click', () => { if (elFindPanel.classList.contains('open')) runFind(false); });
    elFindNext.addEventListener('click', () => { if (elFindPanel.classList.contains('open')) runFind(true); });
    elFindClose.addEventListener('click', closeFind);
    elFindCaseBtn.addEventListener('click', toggleFindCase);
    elFindInput.addEventListener('input', () => { if (elFindPanel.classList.contains('open')) runFind(true); });
    elFindInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); closeFind(); }
      if (e.key === 'Enter') { e.preventDefault(); runFind(true); }
    });
    document.addEventListener('click', (e) => {
      if (elFindPanel.contains(e.target)) return;
      if (elFindPanel.classList.contains('open')) {
        const t = curTab();
        if (t && t.webview) { try { t.webview.stopFindInPage('clearSelection'); } catch {} }
        elFindPanel.classList.remove('open');
      }
    });

    function updateAddressClear() {
      elAddressClear.classList.toggle('open', !!(elAddress.value && elAddress.value.trim()));
    }

    // --- Меню записи истории ---
    function closeHistMenu() { elHistMenu.classList.remove('open'); }
    function renderHistoryMenu(x, y, item) {
      elHistMenu.innerHTML = '';
      const addItem = (icon, label, action) => {
        const d = document.createElement('div');
        d.className = 'wv-menu-item';
        d.setAttribute('role', 'menuitem');
        d.innerHTML = `<span class="wv-menu-icon" aria-hidden="true">${icon}</span><span>${escapeHtml(label)}</span>`;
        d.addEventListener('click', () => { closeHistMenu(); if (action) action(); });
        elHistMenu.appendChild(d);
      };
      const url = item && item.url;
      if (url) {
        addItem('🔗', 'Открыть в новой вкладке', () => newTab(url));
        addItem('➡️', 'Открыть в текущей вкладке', () => window.mixAPI.loadHistoryUrl(url));
        const sep = document.createElement('div');
        sep.className = 'wv-menu-sep';
        elHistMenu.appendChild(sep);
      }
      addItem('🗑', 'Удалить из истории', async () => {
        if (url) { try { await window.mixAPI.historyRemove(url); } catch (e2) { /* ignore */ } loadHistory(); }
      });
      elHistMenu.classList.add('open');
      const w = elHistMenu.offsetWidth || 200;
      elHistMenu.style.left = Math.max(8, Math.min(x, window.innerWidth - w - 12)) + 'px';
      elHistMenu.style.top = Math.max(8, Math.min(y, window.innerHeight - elHistMenu.offsetHeight - 12)) + 'px';
    }

    // --- Встречающее окно (первый запуск) ---
    function showOnboard() {
      if (elOnboardBackdrop) elOnboardBackdrop.style.display = 'flex';
    }
    function closeOnboard() {
      if (elOnboardBackdrop) elOnboardBackdrop.style.display = 'none';
    }

    // --- Открыть локальный файл ---
    // (локальные прикрепления убраны)
    // --- Контекстное меню webview (правый клик на странице) ---
    function copyToClipboard(text) {
      if (!text) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).catch(() => { /* ignore */ }); }
        else {
          const input = document.createElement('input');
          input.value = text;
          document.body.appendChild(input);
          input.select();
          document.execCommand('copy');
          input.remove();
        }
      } catch (e2) { /* ignore */ }
    }
    function closeWvMenu() { elWvMenu.classList.remove('open'); }
    function renderWvMenu(x, y, info, t) {
      const addItem = (label, icon, action) => {
        const d = document.createElement('div');
        d.className = 'wv-menu-item';
        d.setAttribute('role', 'menuitem');
        d.innerHTML = `<span class="wv-menu-icon" aria-hidden="true">${icon}</span><span>${escapeHtml(label)}</span>`;
        d.addEventListener('click', () => { closeWvMenu(); if (action) action(); });
        elWvMenu.appendChild(d);
      };
      elWvMenu.innerHTML = '';
      const url = (t && t.url) || '';
      const hasLink = !!(info && info.link);
      if (hasLink) {
        addItem('Открыть в новой вкладке', '🔗', () => { if (info.link) newTab(info.link); });
        addItem('Скопировать ссылку', '📋', () => { copyToClipboard(info.link); });
        const sep = document.createElement('div');
        sep.className = 'wv-menu-sep';
        elWvMenu.appendChild(sep);
      }
      if (info && info.media && info.media.src) {
        addItem('Добавить в плейлист', '🎬', () => { addToPlaylist(info.media, t); });
        const sepM = document.createElement('div');
        sepM.className = 'wv-menu-sep';
        elWvMenu.appendChild(sepM);
      } else if (hasLink && window.MIX_PLAYLIST && MIX_PLAYLIST.mediaKind(info.link)) {
        addItem('Добавить ссылку в плейлист', '🎬', () => { addToPlaylist({ src: info.link, kind: MIX_PLAYLIST.mediaKind(info.link), title: info.link }, t); });
        const sepM2 = document.createElement('div');
        sepM2.className = 'wv-menu-sep';
        elWvMenu.appendChild(sepM2);
      }
      if (info && info.selection) {
        addItem('Перевести выделенное', '🌐', () => { translateSelection(info.selection); });
        const sep2 = document.createElement('div');
        sep2.className = 'wv-menu-sep';
        elWvMenu.appendChild(sep2);
      }
      addItem('Назад', '⬅', goBack);
      addItem('Вперёд', '➡', goForward);
      addItem('Обновить', '🔄', reload);
      addItem('Перевести страницу', '🌐', () => { translateActivePage(); });
      addItem('Вернуть оригинал', '↩', () => { restoreTranslatedPage(); });
      addItem('Скопировать URL страницы', '🔗', () => { copyToClipboard(url); });
      elWvMenu.classList.add('open');
      const w = elWvMenu.offsetWidth || 200;
      const h = elWvMenu.offsetHeight || 180;
      elWvMenu.style.left = Math.max(8, Math.min(x + 10, window.innerWidth - w - 12)) + 'px';
      elWvMenu.style.top = Math.max(8, Math.min(y + 10, window.innerHeight - h - 12)) + 'px';
    }

    // --- Закладки (звёздочка в адресной строке) ---
    async function updateBookmarkStar(url) {
      if (!elBookmarkStar || !url) return;
      try {
        const list = await mixApi.bookmarksList();
        const found = (list || []).find((b) => !b.isFolder && b.url === url);
        elBookmarkStar.classList.toggle('active', !!found);
      } catch { /* ignore */ }
    }
    async function toggleBookmarkStar() {
      const t = curTab();
      if (!t || !t.url) return;
      try {
        const list = await mixApi.bookmarksList();
        const found = (list || []).find((b) => !b.isFolder && b.url === t.url);
        if (found) await mixApi.bookmarksRemove(found.id);
        else await mixApi.bookmarksAdd(t.url, t.title);
      } catch (e2) { /* ignore */ }
      await updateBookmarkStar(t.url);
      showShotToast(elBookmarkStar.classList.contains('active') ? '⭐ Закладка добавлена' : '⭐ Закладка убрана');
    }
    async function copyActiveUrl() {
      const t = curTab();
      if (!t || !t.url) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(t.url);
        else {
          const input = document.createElement('input');
          input.value = t.url;
          document.body.appendChild(input);
          input.select();
          document.execCommand('copy');
          input.remove();
        }
      } catch (e2) { /* ignore */ }
      showShotToast('🔗 URL скопирован');
    }

    // --- Безопасность ---
    function updateChip(url) {
      const isStart = /^file:\/\//i.test(url || '') && /start\.html/i.test(url);
      const isTor = config.torEnabled || (curTab() ? curTab().tor : false);
      if (isStart) elChip.className = 'security-chip secure';
      else if (!/^https:\/\//i.test(url || '')) elChip.className = 'security-chip insecure';
      else if (isTor) elChip.className = 'security-chip tor';
      else elChip.className = 'security-chip secure';
      elChip.title = isStart
        ? 'Внутренняя страница MIX'
        : (elChip.classList.contains('insecure')
          ? 'Соединение не защищено (HTTP)'
          : (isTor ? 'Tor-соединение' : 'Защищённое HTTPS-соединение'));
    }

    // --- Tor ---
    async function toggleTor() {
      const next = !config.torEnabled;
      // Не включаем Tor вслепую: без работающего SOCKS-прокси страницы перестанут грузиться.
      if (next) {
        let st = null;
        try { st = await mixApi.torStatus(); } catch (e2) { st = null; }
        if (!st || !st.available) {
          showShotToast('⚠️ Tor-прокси недоступен', 'Запустите Tor (9050) или Tor Browser (9150) и укажите порт в Настройках');
          updateStatusIndicators();
          return;
        }
      }
      config.torEnabled = next;
      try { await mixApi.setConfig({ torEnabled: next }); } catch (e2) { /* ignore */ }
      // Перечитываем авторитетную конфигурацию (proxyMode/torEnabled могли измениться в main).
      try { config = await mixApi.getConfig(); } catch (e2) { /* ignore */ }
      renderConfig();
      updateStatusIndicators();
      updateTorBtnState(config.torEnabled);
      showShotToast(next ? '🧅 Tor включён' : 'Tor выключен', next ? 'Трафик идёт через Tor (поиску нужен перезапуск)' : 'Обычное соединение');
      const t = curTab();
      if (t && t.webview) t.webview.reload();
    }
    function updateTorBtnState(on) {
      elBtnTor.className = 'btn ' + (on ? 'tor-on active' : 'tor-off');
      elBtnTor.title = on ? 'Tor включён' : 'Tor выключен';
      elBtnTor.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    // --- Zen-режим (скрытие верхней панели: табы, toolbar, статус-бар) ---
    function setZenMode(on) {
      config.zenMode = !!on;
      mixApi.setConfig({ zenMode: config.zenMode });
      shellEl.classList.toggle('zen-active', config.zenMode);
      if (config.zenMode) {
        // Плавающая адресная строка вместо скрытого toolbar
        elZenAddress.value = document.getElementById('address').value || config.homepage;
        elAddress = elZenAddress;
        updateBookmarkStar(elZenAddress.value);
      } else {
        // Возврат в обычный режим: toolbar вернётся, переносим значение адреса
        document.getElementById('address').value = elZenAddress.value;
        elAddress = document.getElementById('address');
        updateChip(elAddress.value);
        updateBookmarkStar(elAddress.value);
      }
      updateTorBtnState(!!config.torEnabled);
      saveSessionState();
    }
    function toggleZen() { setZenMode(!config.zenMode); }

    // Zen-бар: переключатель и адресная строка
    elZenToggle.addEventListener('click', () => setZenMode(false));
    elZenAddress.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); navigateTo(elZenAddress.value); hideAutocomplete(); }
      if (e.key === 'Escape') { elZenAddress.blur(); hideAutocomplete(); }
    });
    elZenAddress.addEventListener('input', () => updateAutocomplete());

    // --- Статус ---
    async function updateStatusIndicators() {
      try {
        const st = await mixApi.torStatus();
        elDotTor.className = 'dot ' + (st.available ? 'on' : 'off');
        elTxtTor.textContent = !st.available ? 'Tor недоступен' : (st.enabled ? 'Tor включён' : 'Tor выключен');
        if (!st.available) elBtnTor.classList.add('warn');
        else elBtnTor.classList.remove('warn');
      } catch {
        elDotTor.className = 'dot off';
        elTxtTor.textContent = 'Tor';
      }
      elDotAd.className = 'dot ' + (config.adBlockEnabled ? 'on' : 'off');
      elDotTrack.className = 'dot ' + (config.trackerBlockEnabled ? 'on' : 'off');
    }

    // --- Поиск в настройках ---
    function filterSettingsByQuery(q) {
      const card = elModal.querySelector('.modal-card');
      if (!card) return;
      card.querySelectorAll('.section-title, .setting, .ie-row').forEach((item) => {
        const text = (item.textContent || '').toLowerCase();
        item.style.display = q && !text.includes(q) ? 'none' : '';
      });
    }
    elSettingsSearch.addEventListener('input', () => {
      if (elModal.classList.contains('open')) filterSettingsByQuery((elSettingsSearch.value || '').trim().toLowerCase());
    });

    // --- Настройки ---
    function updateSettingsNavActive() {
      if (!elSettingsNav || !elSettingsBody) return;
      const bodyTop = elSettingsBody.getBoundingClientRect().top + 48;
      const sections = [...elSettingsBody.querySelectorAll('.section-title[id]')];
      let active = '';
      for (const s of sections) {
        if (s.getBoundingClientRect().top <= bodyTop) active = s.id;
      }
      if (!active && sections.length) active = sections[0].id;
      elSettingsNav.querySelectorAll('button[data-settings-target]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-settings-target') === active);
      });
    }

    function resetSettingsNav() {
      try {
        if (elSettingsBody) elSettingsBody.scrollTop = 0;
        updateSettingsNavActive();
      } catch (e2) { /* ignore */ }
    }

    function applyShellTheme(theme) {
      const light = theme === 'light';
      document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');
      // Системные кнопки окна (Windows frameless) под цвет темы.
      try {
        if (mixApi.titlebarOverlay) {
          mixApi.titlebarOverlay(light
            ? { color: '#f4f7fb', symbolColor: '#101d2c' }
            : { color: '#060e1a', symbolColor: '#eef1f6' });
        }
      } catch (e2) { /* ignore */ }
    }

    function applyPlatformChrome() {
      try { document.documentElement.classList.toggle('win-frameless', config.platform === 'win32'); } catch (e2) { /* ignore */ }
    }

    function applyShellLayout(vertical) {
      try { shellEl.classList.toggle('vertical-tabs', !!vertical); } catch (e2) { /* ignore */ }
    }

    function applyDockPanels(on) {
      try { document.body.classList.toggle('dock-panels', !!on); } catch (e2) { /* ignore */ }
    }

    // Боковая панель (Brave Sidebar): видимость по настройке + подсветка
    // активной панели. Управление иконками навешивается ниже, у панелей.
    function applySidebar(show) {
      const on = show !== false;
      try { document.body.classList.toggle('has-sidebar', on); } catch (e2) { /* ignore */ }
      const rail = document.getElementById('sidebarRail');
      if (rail) rail.hidden = !on;
    }

    function applyUiLang(lang) {
      try { if (window.MIX_I18N) window.MIX_I18N.apply(lang || 'ru'); } catch (e2) { /* ignore */ }
    }

    // Пользовательские языковые пакеты из userData/lang-packs.
    async function loadLanguagePacks() {
      try {
        const packs = await mixApi.langPacksList();
        for (const p of packs || []) {
          if (window.MIX_I18N && MIX_I18N.registerCatalog) MIX_I18N.registerCatalog(p.code, p.catalog, p.name);
        }
      } catch (e2) { /* ignore */ }
    }

    // Категории очистки при выходе активны только при включённом тоггле.
    function syncClearOnExitCatsDisabled() {
      const on = elCfgClearOnExit ? elCfgClearOnExit.checked : false;
      const fields = [elCfgCoeCookies, elCfgCoeCache, elCfgCoeSiteData, elCfgCoeHistory, elCfgCoeSearchHistory, elCfgCoeSession];
      for (const el of fields) if (el) el.disabled = !on;
      const wrap = document.getElementById('coeCats');
      if (wrap) wrap.classList.toggle('is-disabled', !on);
    }

    // Поля Tor — только в режиме tor, поля пользовательского прокси — только в custom.
    function syncProxyFieldsDisabled() {
      const mode = elCfgProxyMode ? elCfgProxyMode.value : 'direct';
      const torInput = document.getElementById('cfgTorProxy');
      if (torInput) torInput.disabled = mode !== 'tor';
      const customFields = [elCfgProxyProto, elCfgProxyHost, elCfgProxyPort, elCfgProxyBypass, elCfgProxyUser, elCfgProxyPass, elCfgProxyPassClear];
      for (const el of customFields) if (el) el.disabled = mode !== 'custom';
    }

    // Раскладывает пресет профиля по переключателям UI (зеркало main PRIVACY_PRESETS).
    function applyPrivacyPresetToUi(profile) {
      const presets = {
        standard: { dnt: true, anonymizeIP: true, block3p: false, strip: true, noCookies: false, referrer: 'default' },
        strict: { dnt: true, anonymizeIP: true, block3p: true, strip: true, noCookies: false, referrer: 'strict-origin' },
      };
      const p = presets[profile];
      if (!p) return;
      const setChecked = (id, v) => { const el = document.getElementById(id); if (el) el.checked = v; };
      setChecked('cfgDnt', p.dnt);
      setChecked('cfgAnonymizeIP', p.anonymizeIP);
      setChecked('cfgBlock3pCookies', p.block3p);
      setChecked('cfgStripTracking', p.strip);
      setChecked('cfgNoCookies', p.noCookies);
      if (elCfgReferrerPolicy) elCfgReferrerPolicy.value = p.referrer;
    }

    function renderConfig() {
      elCfgTorProxy = document.getElementById('cfgTorProxy');
      elCfgAd = document.getElementById('cfgAd');
      elCfgTrack = document.getElementById('cfgTrack');
      elCfgHttps = document.getElementById('cfgHttps');
      elCfgHome = document.getElementById('cfgHome');
      elCfgSearchEngine = document.getElementById('cfgSearchEngine');
      elCfgSafeSearch = document.getElementById('cfgSafeSearch');
      elCfgSearchRegion = document.getElementById('cfgSearchRegion');
      elCfgTabDensity = document.getElementById('cfgTabDensity');
      elCfgTabSound = document.getElementById('cfgTabSound');
      elCfgNoCookies = document.getElementById('cfgNoCookies');
      elCfgDnt = document.getElementById('cfgDnt');
      elCfgAnonymizeIP = document.getElementById('cfgAnonymizeIP');
      const proxyCfg = config.proxy || {};
      if (elCfgProxyMode) elCfgProxyMode.value = proxyCfg.mode || (config.torEnabled ? 'tor' : 'direct');
      elCfgTorProxy.value = config.torProxy || proxyCfg.torProxy || '127.0.0.1:9050';
      if (elCfgProxyProto) elCfgProxyProto.value = proxyCfg.protocol || 'http';
      if (elCfgProxyHost) elCfgProxyHost.value = proxyCfg.host || '';
      if (elCfgProxyPort) elCfgProxyPort.value = String(proxyCfg.port || 8080);
      if (elCfgProxyBypass) elCfgProxyBypass.value = proxyCfg.bypass || '<local>';
      if (elCfgProxyUser) elCfgProxyUser.value = proxyCfg.username || '';
      if (elCfgProxyPass) {
        elCfgProxyPass.value = '';
        elCfgProxyPass.placeholder = proxyCfg.hasPassword
          ? ((window.MIX_I18N && MIX_I18N.translate) ? MIX_I18N.translate('сохранён — оставьте пустым, чтобы не менять') : 'сохранён — оставьте пустым, чтобы не менять')
          : '';
      }
      if (elCfgProxyPassClear) elCfgProxyPassClear.checked = false;
      syncProxyFieldsDisabled();
      elCfgAd.checked = !!config.adBlockEnabled;
      elCfgTrack.checked = !!config.trackerBlockEnabled;
      elCfgHttps.checked = !!config.forceHttps;
      if (elCfgHttpsInterstitial) elCfgHttpsInterstitial.checked = config.httpsInterstitial === true;
      elCfgHome.value = config.homepage || 'about:blank';
      if (elCfgDownloadDir) elCfgDownloadDir.value = config.downloadDir || '';
      if (elCfgAskDownloadPath) elCfgAskDownloadPath.checked = config.askDownloadPath === true;
      elCfgSearchEngine.value = config.searchServerUrl || SEARCH_SERVER;
      renderSearchEngines();
      if (elCfgSearchSuggest) elCfgSearchSuggest.checked = config.searchSuggest !== false;
      if (elCfgAiEndpoint) elCfgAiEndpoint.value = config.aiEndpoint || '';
      if (elCfgAiKey) elCfgAiKey.value = config.aiApiKey || '';
      if (elCfgAiModel) elCfgAiModel.value = config.aiModel || 'gpt-4o-mini';
      if (elCfgTranslateEndpoint) elCfgTranslateEndpoint.value = config.translateEndpoint || '';
      if (elCfgTranslateKey) elCfgTranslateKey.value = config.translateApiKey || '';
      if (elCfgTranslateTarget) elCfgTranslateTarget.value = config.translateTarget || 'ru';
      if (elCfgTranslatePublicFallback) elCfgTranslatePublicFallback.checked = config.translatePublicFallback !== false;
      if (elCfgSyncDir) elCfgSyncDir.value = config.syncDir || '';
      if (elCfgAutoSync) elCfgAutoSync.checked = config.autoSyncEnabled === true;
      if (elCfgAutoSyncInterval) elCfgAutoSyncInterval.value = String(config.autoSyncIntervalMin || 15);
      if (elCfgSyncPassphrase) {
        elCfgSyncPassphrase.value = '';
        elCfgSyncPassphrase.placeholder = config.hasSyncPassphrase ? 'сохранён — оставьте пустым, чтобы не менять' : 'необязательно';
      }
      if (elCfgCrashUrl) elCfgCrashUrl.value = config.crashReportUrl || '';
      if (elCfgNewTabMode) elCfgNewTabMode.value = config.newTabMode === 'home' ? 'home' : 'start';
      elCfgSafeSearch.value = config.searchSafeSearch || 'moderate';
      elCfgSearchRegion.value = config.searchRegion || 'ru';
      elCfgTabDensity.value = config.tabDensity || 'comfortable';
      elCfgTabSound.checked = config.tabSound !== false;
      elCfgNoCookies.checked = config.noCookies !== false;
      if (elCfgBlock3pCookies) elCfgBlock3pCookies.checked = config.blockThirdPartyCookies === true;
      if (elCfgStripTracking) elCfgStripTracking.checked = config.stripTrackingParams !== false;
      if (elCfgSpoofUA) elCfgSpoofUA.checked = config.spoofUserAgent !== false;
      if (elCfgOauthCompat) elCfgOauthCompat.checked = config.oauthCompat === true;
      if (elCfgPrivacyProfile) elCfgPrivacyProfile.value = config.privacyProfile || 'custom';
      if (elCfgReferrerPolicy) elCfgReferrerPolicy.value = config.referrerPolicy || 'default';
      if (elCfgFingerprintProtection) elCfgFingerprintProtection.value = config.fingerprintProtection || 'standard';
      elCfgDnt.checked = config.dnt === true;
      elCfgAnonymizeIP.checked = config.anonymizeIP === true;
      if (elCfgClearOnExit) elCfgClearOnExit.checked = config.clearOnExit === true;
      if (elCfgForgetOnLeave) elCfgForgetOnLeave.checked = config.forgetOnLeave === true;
      const coeCats = config.clearOnExitCategories || {};
      if (elCfgCoeCookies) elCfgCoeCookies.checked = coeCats.cookies !== false;
      if (elCfgCoeCache) elCfgCoeCache.checked = coeCats.cache !== false;
      if (elCfgCoeSiteData) elCfgCoeSiteData.checked = coeCats.siteData !== false;
      if (elCfgCoeHistory) elCfgCoeHistory.checked = coeCats.history !== false;
      if (elCfgCoeSearchHistory) elCfgCoeSearchHistory.checked = coeCats.searchHistory !== false;
      if (elCfgCoeSession) elCfgCoeSession.checked = coeCats.session !== false;
      syncClearOnExitCatsDisabled();
      elCfgRestoreSession.checked = config.restoreSession === true;
      if (elCfgMemorySaver) elCfgMemorySaver.checked = config.memorySaver !== false;
      if (elCfgMemoryLimitMB) elCfgMemoryLimitMB.value = String(config.memoryLimitMB || 0);
      if (elCfgMemoryAggressive) elCfgMemoryAggressive.checked = config.memoryAggressive === true;
      if (elCfgTheme) elCfgTheme.value = config.theme === 'light' ? 'light' : 'dark';
      if (elCfgLang) {
        const langs = (window.MIX_I18N && MIX_I18N.languages) ? MIX_I18N.languages() : [{ code: 'ru', name: 'Русский' }, { code: 'en', name: 'English' }];
        elCfgLang.textContent = '';
        for (const l of langs) {
          const opt = document.createElement('option');
          opt.value = l.code;
          opt.textContent = l.name;
          elCfgLang.appendChild(opt);
        }
        elCfgLang.value = config.lang || 'ru';
      }
      if (elCfgVerticalTabs) elCfgVerticalTabs.checked = config.verticalTabs === true;

      if (elCfgDockPanels) elCfgDockPanels.checked = config.dockPanels === true;
      if (elCfgShowSidebar) elCfgShowSidebar.checked = config.showSidebar !== false;
      elCfgDomainUrl.value = (config.domain && config.domain.url) || '';
      if (elCfgUserFilters) elCfgUserFilters.value = config.userFilters || '';
      if (elCfgExtensionsAutoUpdate) elCfgExtensionsAutoUpdate.checked = config.extensionsAutoUpdate !== false;
      if (elCfgPasswordAutofill) elCfgPasswordAutofill.checked = config.passwordAutofill !== false;
      elCfgZenMode.checked = config.zenMode === true;
      elCfgDnsDoH.value = config.dnsOverHttps || 'none';
      renderExtensions().catch(() => {});
      renderPermissions().catch(() => {});
      renderProfiles().catch(() => {});
      renderNamedSessions();
      initContainersDraft();
      renderAnalytics().catch(() => {});
      renderPrivacyReport().catch(() => {});
      renderShortcutSettings();
      if (mixApi.appVersion) {
        mixApi.appVersion().then((v) => {
          if (v && v.version) elSettingsFooter.textContent = 'MIX Browser v' + v.version;
        }).catch(() => {});
      }
    }

    async function saveSettings() {
      const newCfg = {
        torProxy: elCfgTorProxy.value.trim() || '127.0.0.1:9050',
        proxy: {
          mode: elCfgProxyMode ? elCfgProxyMode.value : 'direct',
          protocol: elCfgProxyProto ? elCfgProxyProto.value : 'http',
          host: elCfgProxyHost ? elCfgProxyHost.value.trim() : '',
          port: elCfgProxyPort ? parseInt(elCfgProxyPort.value, 10) || 0 : 0,
          bypass: elCfgProxyBypass ? elCfgProxyBypass.value : '',
          username: elCfgProxyUser ? elCfgProxyUser.value.trim() : '',
          password: elCfgProxyPass && elCfgProxyPass.value ? elCfgProxyPass.value : undefined,
          passwordClear: elCfgProxyPassClear ? elCfgProxyPassClear.checked : false,
        },
        adBlockEnabled: elCfgAd.checked,
        trackerBlockEnabled: elCfgTrack.checked,
        forceHttps: elCfgHttps.checked,
        httpsInterstitial: elCfgHttpsInterstitial ? elCfgHttpsInterstitial.checked : false,
        homepage: elCfgHome.value.trim() || 'about:blank',
        downloadDir: elCfgDownloadDir ? elCfgDownloadDir.value.trim() : '',
        askDownloadPath: elCfgAskDownloadPath ? elCfgAskDownloadPath.checked : false,
        searchServerUrl: elCfgSearchEngine.value.trim() || SEARCH_SERVER,
        searchEngines: customEnginesDraft(),
        defaultSearchEngine: elCfgDefaultSearchEngine ? elCfgDefaultSearchEngine.value : 'mix',
        searchSuggest: elCfgSearchSuggest ? elCfgSearchSuggest.checked : true,
        aiEndpoint: elCfgAiEndpoint ? elCfgAiEndpoint.value.trim() : '',
        aiApiKey: elCfgAiKey ? elCfgAiKey.value : '',
        aiModel: elCfgAiModel ? elCfgAiModel.value.trim() : 'gpt-4o-mini',
        translateEndpoint: elCfgTranslateEndpoint ? elCfgTranslateEndpoint.value.trim() : '',
        translateApiKey: elCfgTranslateKey ? elCfgTranslateKey.value : '',
        translateTarget: elCfgTranslateTarget ? elCfgTranslateTarget.value : 'ru',
        translatePublicFallback: elCfgTranslatePublicFallback ? elCfgTranslatePublicFallback.checked : true,
        syncDir: elCfgSyncDir ? elCfgSyncDir.value.trim() : '',
        autoSyncEnabled: elCfgAutoSync ? elCfgAutoSync.checked : false,
        autoSyncIntervalMin: elCfgAutoSyncInterval ? parseInt(elCfgAutoSyncInterval.value, 10) || 15 : 15,
        ...(elCfgSyncPassphrase && elCfgSyncPassphrase.value ? { syncPassphrase: elCfgSyncPassphrase.value } : {}),
        crashReportUrl: elCfgCrashUrl ? elCfgCrashUrl.value.trim() : '',
        newTabMode: elCfgNewTabMode ? elCfgNewTabMode.value : 'start',
        searchSafeSearch: elCfgSafeSearch.value,
        searchRegion: elCfgSearchRegion.value,
        tabDensity: elCfgTabDensity.value,
        tabSound: elCfgTabSound.checked,
        noCookies: elCfgNoCookies.checked,
        blockThirdPartyCookies: elCfgBlock3pCookies ? elCfgBlock3pCookies.checked : false,
        stripTrackingParams: elCfgStripTracking ? elCfgStripTracking.checked : true,
        spoofUserAgent: elCfgSpoofUA ? elCfgSpoofUA.checked : true,
        oauthCompat: elCfgOauthCompat ? elCfgOauthCompat.checked : false,
        containers: containersDraft,
        userFilters: elCfgUserFilters ? elCfgUserFilters.value : '',
        extensionsAutoUpdate: elCfgExtensionsAutoUpdate ? elCfgExtensionsAutoUpdate.checked : true,
        passwordAutofill: elCfgPasswordAutofill ? elCfgPasswordAutofill.checked : true,
        dnt: elCfgDnt.checked,
        anonymizeIP: elCfgAnonymizeIP.checked,
        privacyProfile: elCfgPrivacyProfile ? elCfgPrivacyProfile.value : 'custom',
        referrerPolicy: elCfgReferrerPolicy ? elCfgReferrerPolicy.value : 'default',
        fingerprintProtection: elCfgFingerprintProtection ? elCfgFingerprintProtection.value : 'standard',
        clearOnExit: elCfgClearOnExit ? elCfgClearOnExit.checked : false,
        forgetOnLeave: elCfgForgetOnLeave ? elCfgForgetOnLeave.checked : false,
        clearOnExitCategories: {
          cookies: elCfgCoeCookies ? elCfgCoeCookies.checked : true,
          cache: elCfgCoeCache ? elCfgCoeCache.checked : true,
          siteData: elCfgCoeSiteData ? elCfgCoeSiteData.checked : true,
          history: elCfgCoeHistory ? elCfgCoeHistory.checked : true,
          searchHistory: elCfgCoeSearchHistory ? elCfgCoeSearchHistory.checked : true,
          session: elCfgCoeSession ? elCfgCoeSession.checked : true,
        },
        restoreSession: elCfgRestoreSession.checked,
        memorySaver: elCfgMemorySaver ? elCfgMemorySaver.checked : true,
        memoryLimitMB: elCfgMemoryLimitMB ? (parseInt(elCfgMemoryLimitMB.value, 10) || 0) : 0,
        memoryAggressive: elCfgMemoryAggressive ? elCfgMemoryAggressive.checked : false,
        theme: elCfgTheme ? elCfgTheme.value : 'dark',
        lang: elCfgLang ? elCfgLang.value : 'ru',
        verticalTabs: elCfgVerticalTabs ? elCfgVerticalTabs.checked : false,

        dockPanels: elCfgDockPanels ? elCfgDockPanels.checked : false,
        showSidebar: elCfgShowSidebar ? elCfgShowSidebar.checked : true,
        domain: {
          enabled: elCfgDomainUrl.value.trim() !== '',
          url: elCfgDomainUrl.value.trim(),
        },
        zenMode: elCfgZenMode.checked,
        dnsOverHttps: elCfgDnsDoH.value,
      };
      await mixApi.setConfig(newCfg);
      // Перечитываем авторитетную конфигурацию, а не верим `{ok:true}`.
      try { config = await mixApi.getConfig(); } catch (e2) {}
      searchEnginesDraft = null;
      applyPlatformChrome();
      applyShellTheme(config.theme);
      applyUiLang(config.lang);
      applyShellLayout(config.verticalTabs);
      applyDockPanels(config.dockPanels);
      applySidebar(config.showSidebar);
      renderConfig();
      updateStatusIndicators();
      refreshNetPrivacy();
      startMemorySaver();
      loadBookmarksBar();
      elModal.classList.remove('open');
      const t = curTab();
      if (t && t.webview) t.webview.reload();
    }

    // --- Список разрешений per-site + отзыв ---
    async function renderPermissions() {
      const el = document.getElementById('permissionsList');
      if (!el) return;
      let data;
      try { data = await mixApi.permissionList(); } catch { data = null; }
      const sp = (data && data.sitePermissions) || {};
      const origins = Object.keys(sp).sort();
      if (!origins.length) { el.textContent = 'Нет выданных разрешений.'; return; }
      el.innerHTML = origins.map((origin) => {
        const perms = sp[origin] || {};
        const granted = Object.keys(perms).filter((k) => perms[k] === true);
        return `<div class="perm-row">
          <div><strong>${escapeHtml(origin)}</strong></div>
          <div class="perm-perms">${escapeHtml(granted.join(', ') || '—')}</div>
          <button type="button" class="btn-ghost perm-revoke" data-origin="${escapeAttr(origin)}">Отозвать</button>
        </div>`;
      }).join('');
      el.querySelectorAll('button[data-origin]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try { await mixApi.permissionClear(btn.getAttribute('data-origin') || ''); } catch (e2) { /* ignore */ }
          await renderPermissions();
        });
      });
    }
    window.renderPermissions = renderPermissions;

    // --- Профили ---
    async function renderProfiles() {
      const el = document.getElementById('profilesList');
      if (!el || !mixApi.profilesList) return;
      let data = null;
      try { data = await mixApi.profilesList(); } catch { data = null; }
      if (!data || !Array.isArray(data.profiles)) { el.textContent = 'Не удалось загрузить профили'; return; }
      const current = data.active;
      el.innerHTML = data.profiles.map((p) => `
        <div class="profile-row" data-id="${escapeAttr(p.id)}" data-name="${escapeAttr(p.name)}">
          <span class="profile-color" data-color="${escapeAttr(p.color || '#14b8a6')}"></span>
          <strong class="profile-name">${escapeHtml(p.name)}${p.id === current ? ' <span class="profile-current">(текущий)</span>' : ''}</strong>
          ${p.id !== current ? '<button type="button" class="btn-ghost" data-act="switch">Переключить</button>' : ''}
          <button type="button" class="btn-ghost" data-act="rename" title="Переименовать" aria-label="Переименовать профиль">✎</button>
          ${p.id !== 'default' && p.id !== current ? '<button type="button" class="btn-ghost" data-act="delete" title="Удалить" aria-label="Удалить профиль">×</button>' : ''}
        </div>`).join('');
      el.querySelectorAll('.profile-color[data-color]').forEach((dot) => {
        dot.style.background = dot.getAttribute('data-color') || '#14b8a6'; // CSSOM
      });
      el.querySelectorAll('.profile-row').forEach((row) => {
        const id = row.getAttribute('data-id') || '';
        const name = row.getAttribute('data-name') || '';
        row.querySelectorAll('button[data-act]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const act = btn.getAttribute('data-act');
            if (act === 'rename') { beginProfileRename(row, id, name); return; }
            try {
              if (act === 'switch') await mixApi.profileSwitch(id);
              else if (act === 'delete') await mixApi.profileDelete(id);
            } catch (e2) { /* ignore */ }
            renderProfiles();
          });
        });
      });
    }

    // --- Контейнеры вкладок (черновик в настройках; сохранение — через saveSettings) ---
    function renderContainersList() {
      const el = elCfgContainersList;
      if (!el) return;
      el.textContent = '';
      if (!containersDraft.length) { el.textContent = 'Нет контейнеров.'; return; }
      containersDraft.forEach((c, idx) => {
        const row = document.createElement('div');
        row.className = 'profile-row';
        const dot = document.createElement('span');
        dot.className = 'profile-color';
        dot.style.background = c.color || '#3b82f6';
        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.value = c.name || '';
        nameInput.maxLength = 40;
        nameInput.setAttribute('aria-label', 'Название контейнера');
        nameInput.addEventListener('input', () => { containersDraft[idx].name = nameInput.value; });
        const colorInput = document.createElement('input');
        colorInput.type = 'color';
        colorInput.value = c.color || '#3b82f6';
        colorInput.setAttribute('aria-label', 'Цвет контейнера');
        colorInput.addEventListener('input', () => {
          containersDraft[idx].color = colorInput.value;
          dot.style.background = colorInput.value;
        });
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn-ghost';
        del.textContent = '×';
        del.title = 'Удалить контейнер';
        del.setAttribute('aria-label', 'Удалить контейнер');
        del.addEventListener('click', () => {
          containersDraft.splice(idx, 1);
          renderContainersList();
        });
        row.appendChild(dot);
        row.appendChild(nameInput);
        row.appendChild(colorInput);
        row.appendChild(del);
        el.appendChild(row);
      });
    }
    function initContainersDraft() {
      containersDraft = containersList().map((c) => ({ id: c.id, name: c.name || '', color: c.color || '#3b82f6' }));
      renderContainersList();
    }
    if (elBtnAddContainer) {
      elBtnAddContainer.addEventListener('click', () => {
        if (containersDraft.length >= 20) return;
        const name = elCfgContainerName ? elCfgContainerName.value.trim() : '';
        const color = elCfgContainerColor ? elCfgContainerColor.value : '#3b82f6';
        const id = 'c-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
        containersDraft.push({ id, name: name || 'Контейнер', color: /^#[0-9a-f]{6}$/i.test(color) ? color : '#3b82f6' });
        if (elCfgContainerName) elCfgContainerName.value = '';
        renderContainersList();
      });
    }

    function beginProfileRename(row, id, currentName) {
      const strong = row.querySelector('strong');
      if (!strong) return;
      const input = document.createElement('input');
      input.type = 'text';
      input.value = currentName;
      input.maxLength = 40;
      input.setAttribute('aria-label', 'Новое имя профиля');
      input.style.flex = '1';
      input.style.minWidth = '0';
      strong.replaceWith(input);
      input.focus();
      input.select();
      let done = false;
      const finish = async (commit) => {
        if (done) return;
        done = true;
        const next = input.value.trim();
        if (commit && next && next !== currentName) {
          try { await mixApi.profileRename(id, next); } catch (e2) { /* ignore */ }
        }
        renderProfiles();
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      });
      input.addEventListener('blur', () => finish(true));
    }

    const elProfileNameInput = document.getElementById('profileNameInput');
    const elBtnCreateProfile = document.getElementById('btnCreateProfile');
    function createProfileFromInput() {
      const name = ((elProfileNameInput && elProfileNameInput.value) || '').trim();
      if (!name) { if (elProfileNameInput) elProfileNameInput.focus(); return; }
      mixApi.profileCreate(name).then(() => {
        if (elProfileNameInput) elProfileNameInput.value = '';
        renderProfiles();
      }).catch(() => {});
    }
    if (elBtnCreateProfile) elBtnCreateProfile.addEventListener('click', createProfileFromInput);
    if (elProfileNameInput) elProfileNameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); createProfileFromInput(); } });

    // --- Утилиты ---
    function escapeHtml(s) { const d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
    function escapeAttr(s) { return escapeHtml(s).replace(/'/g, '&#39;').replace(/"/g, '&quot;'); }

    window.addEventListener('beforeunload', () => {
      clearTimeout(sessionSaveTimer);
      stopMemorySaver();
      // Не затираем прошлую сессию, если пользователь ещё ничего не открыл.
      if (!sessionSavePaused) sendSessionState();
    });

    window.addEventListener('error', (e) => {
      console.error('[MIX] uncaught error:', e.error && e.error.message ? e.error.message : e.message);
    });
    window.addEventListener('unhandledrejection', (e) => {
      console.error('[MIX] unhandled promise:', e.reason && e.reason.message ? e.reason.message : e.reason);
    });

    init().catch((err) => {
      console.error('[MIX] init failed:', err && err.message ? err.message : err);
    });
  