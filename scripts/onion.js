// .onion-адреса резолвятся только через Tor-прокси: в обычной вкладке их
// открывать бессмысленно (DNS не разрешится), поэтому они маршрутизируются
// в Tor-партицию и не подвергаются HTTPS-апгрейду (часто живут по http).
// Общий модуль: require в main/тестах и window.MIX_ONION в оболочке.

function isOnionHost(host) {
  const h = String(host || '').toLowerCase().replace(/\.$/, '');
  return h === 'onion' || h.endsWith('.onion');
}

function isOnionUrl(raw) {
  try {
    const u = new URL(String(raw || ''));
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    return isOnionHost(u.hostname);
  } catch {
    return false;
  }
}

const onionApi = { isOnionHost, isOnionUrl };
if (typeof module !== 'undefined' && module.exports) module.exports = onionApi;
if (typeof window !== 'undefined') window.MIX_ONION = onionApi;
