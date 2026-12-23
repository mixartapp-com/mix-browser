// Эвристика «сторонний ли запрос» для блокировки третьесторонних куки.
// Полный Public Suffix List не тянем: покрываем частые двухуровневые суффиксы.

const TWO_LEVEL_SUFFIXES = new Set([
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk',
  'com.au', 'net.au', 'org.au',
  'co.jp', 'ne.jp', 'or.jp',
  'co.kr', 'or.kr',
  'com.br', 'com.cn', 'com.tr', 'com.mx', 'com.ar', 'com.pl',
  'co.in', 'co.za', 'co.nz', 'co.id', 'co.il',
  'com.ua', 'kiev.ua', 'dp.ua', 'com.kz',
]);

function hostOf(url) {
  try { return new URL(String(url)).hostname.toLowerCase().replace(/\.$/, ''); } catch { return ''; }
}

// Регистрируемый домен (eTLD+1) или IP.
function siteKey(hostOrUrl) {
  const host = String(hostOrUrl || '').includes('://') ? hostOf(hostOrUrl) : String(hostOrUrl || '').toLowerCase();
  if (!host) return '';
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) return host;
  const parts = host.split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = parts.slice(-2).join('.');
  if (TWO_LEVEL_SUFFIXES.has(lastTwo)) return parts.slice(-3).join('.');
  return lastTwo;
}

function isThirdParty(topUrl, requestUrl) {
  const top = siteKey(topUrl);
  const req = siteKey(requestUrl);
  if (!top || !req) return false;
  return top !== req;
}

module.exports = { hostOf, siteKey, isThirdParty };
