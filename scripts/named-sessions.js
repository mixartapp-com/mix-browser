// Именованные сессии вкладок: сохранение/восстановление наборов вкладок.
// Чистая валидация хранимых данных (конфиг может прийти из синхронизации
// или старой версии) — покрыта tests/named-sessions.test.js.
const MAX_SESSIONS = 30;
const MAX_TABS_PER_SESSION = 200;

function isValidTabUrl(u) {
  try {
    const p = new URL(String(u));
    return p.protocol === 'http:' || p.protocol === 'https:' || p.protocol === 'about:' || p.protocol === 'file:';
  } catch { return false; }
}

function normalizeNamedSessions(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const s of raw) {
    if (!s || typeof s !== 'object') continue;
    const id = String(s.id || '');
    if (!/^[A-Za-z0-9-]{1,64}$/.test(id) || seen.has(id)) continue;
    const name = String(s.name || '').trim().slice(0, 60);
    if (!name) continue;
    const tabsIn = Array.isArray(s.tabs) ? s.tabs : [];
    const tabsOut = [];
    for (const t of tabsIn) {
      if (!t || typeof t !== 'object' || !isValidTabUrl(t.url)) continue;
      tabsOut.push({
        url: String(t.url),
        title: String(t.title || '').slice(0, 300),
        pinned: t.pinned === true,
        containerId: typeof t.containerId === 'string' ? t.containerId.slice(0, 64) : null,
        proxyMode: t.proxyMode === 'tor' ? 'tor' : null,
      });
      if (tabsOut.length >= MAX_TABS_PER_SESSION) break;
    }
    if (!tabsOut.length) continue;
    seen.add(id);
    out.push({ id, name, createdAt: Number(s.createdAt) || 0, tabs: tabsOut });
    if (out.length >= MAX_SESSIONS) break;
  }
  return out;
}

module.exports = { normalizeNamedSessions, isValidTabUrl, MAX_SESSIONS, MAX_TABS_PER_SESSION };
