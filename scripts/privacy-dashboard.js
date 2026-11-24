const { ipcRenderer } = require('electron');

// --- Элементы DOM (будут рендериться динамически или подключаться через SDK) ---
// Этот модуль предоставляет API для основного процесса (main.js)
// и ожидает, что в HTML будет готово место для панели.

// Инициализация панели (вызывается из main.js через ipcRenderer.invoke или直接 DOM-манипуляция)
function initPrivacyPanel() {
  const container = document.createElement('div');
  container.id = 'privacy-dashboard-container';
  container.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    width: 320px;
    background: #1e293b;
    border: 1px solid #475569;
    border-radius: 10px;
    padding: 20px;
    z-index: 1000;
    font-family: system-ui, sans-serif;
    max-height: calc(100vh - 40px);
    overflow-y: auto;
  `;
  container.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
      <h3 style="margin: 0; font-size: 18px; color: #f8fafc;">Privacy Dashboard</h3>
      <button id="pd-close" style="background: none; border: none; color: #94a3b8; font-size: 20px; cursor: pointer;">×</button>
    </div>
    <div style="margin-bottom: 15px;">
      <h4 style="margin: 5px 0 10px 0; font-size: 14px; color: #94a3b8;">Safe Search</h4>
      <select id="pd-safe-search">
        <option value="strict">Строгий</option>
        <option value="moderate" selected>Умеренный</option>
        <option value="off">Выкл.</option>
      </select>
    </div>
    <div style="margin-bottom: 15px;">
      <h4 style="margin: 5px 0 10px 0; font-size: 14px; color: #94a3b8;">Anonymity</h4>
      <label style="display: block; margin-bottom: 5px;">
        <input type="checkbox" id="pd-ip-anonymize" checked style="margin-right: 5px; transform: scale(0.8); vertical-align: middle;">
        Anonymize IP
      </label>
      <label style="display: block; margin-bottom: 5px;">
        <input type="checkbox" id="pd-no-cookies" checked style="margin-right: 5px; transform: scale(0.8); vertical-align: middle;">
        No Cookies
      </label>
      <label style="display: block; margin-bottom: 5px;">
        <input type="checkbox" id="pd-do-not-track" checked style="margin-right: 5px; transform: scale(0.8); vertical-align: middle;">
        Do Not Track
      </label>
    </div>
    <div style="margin-bottom: 15px; border-top: 1px solid #475569; padding-top: 10px;">
      <h4 style="margin: 5px 0 10px 0; font-size: 14px; color: #94a3b8;">Statistics</h4>
      <div id="pd-stats" style="font-size: 12px; color: #94a3b8;">
        <div>Total searches: <span id="pd-total-searches">Loading...</span></div>
        <div>Safe search: <span id="pd-safe-value">moderate</span></div>
        <div>Anonymity: <span id="pd-anonymity-value">Enabled</span></div>
      </div>
    </div>
    <div style="margin-top: 15px; padding-top: 10px; border-top: 1px solid #475569;">
      <button id="pd-apply" style="width: 100%; padding: 10px; background: #3b82f6; color: #ffffff; border: none; border-radius: 5px; cursor: pointer; font-size: 14px;">
        Apply
      </button>
    </div>
  `;
  document.body.appendChild(container);

  // Event listeners
  const pdClose = document.getElementById('pd-close');
  const pdApply = document.getElementById('pd-apply');
  const pdSafeSearch = document.getElementById('pd-safe-search');
  const pdIpAnonymize = document.getElementById('pd-ip-anonymize');
  const pdNoCookies = document.getElementById('pd-no-cookies');
  const pdDoNotTrack = document.getElementById('pd-do-not-track');
  const pdTotalSearches = document.getElementById('pd-total-searches');
  const pdSafeValue = document.getElementById('pd-safe-value');
  const pdAnonymityValue = document.getElementById('pd-anonymity-value');

  async function refreshStats() {
    try {
      const stats = await ipcRenderer.invoke('privacy:stats-request');
      if (pdTotalSearches) pdTotalSearches.textContent = stats.totalSearches || 0;
      if (pdSafeValue) pdSafeValue.textContent = stats.safeSearch || 'moderate';
      if (pdAnonymityValue) pdAnonymityValue.textContent = stats.anonymizeIP ? 'Enabled' : 'Disabled';
    } catch (err) {
      console.warn('[privacy] stats request failed', err);
    }
  }

  if (pdClose) pdClose.addEventListener('click', () => container.remove());

  if (pdApply) {
    pdApply.addEventListener('click', async () => {
      const payload = {
        safeSearch: pdSafeSearch.value,
        noCookies: pdNoCookies.checked,
        doNotTrack: pdDoNotTrack.checked,
        anonymizeIP: pdIpAnonymize.checked,
      };
      ipcRenderer.send('privacy:safe-search-change', payload.safeSearch);
      ipcRenderer.send('privacy:no-cookies-change', payload.noCookies);
      ipcRenderer.send('privacy:do-not-track-change', payload.doNotTrack);
      ipcRenderer.send('privacy:ip-anonymize-change', payload.anonymizeIP);
      await refreshStats();
      container.remove();
    });
  }

  if (pdSafeSearch) {
    pdSafeSearch.addEventListener('change', async (e) => {
      ipcRenderer.send('privacy:safe-search-change', e.target.value);
      await refreshStats();
    });
  }
  if (pdIpAnonymize) {
    pdIpAnonymize.addEventListener('change', async (e) => {
      ipcRenderer.send('privacy:ip-anonymize-change', e.target.checked);
      await refreshStats();
    });
  }
  if (pdNoCookies) {
    pdNoCookies.addEventListener('change', async (e) => {
      ipcRenderer.send('privacy:no-cookies-change', e.target.checked);
      await refreshStats();
    });
  }
  if (pdDoNotTrack) {
    pdDoNotTrack.addEventListener('change', async (e) => {
      ipcRenderer.send('privacy:do-not-track-change', e.target.checked);
      await refreshStats();
    });
  }

  // Request analytics stats on open (total searches, trending, empty results, etc.)
  void refreshStats();

  // Public API exposed to the main process (rendered inside the browser window)
  function showPrivacyDashboard() {
    if (document.getElementById('privacy-dashboard-container')) return;
    initPrivacyPanel();
  }

  function hidePrivacyDashboard() {
    const el = document.getElementById('privacy-dashboard-container');
    if (el) el.remove();
  }
}

module.exports = {
  initPrivacyPanel,
  showPrivacyDashboard,
  hidePrivacyDashboard,
};