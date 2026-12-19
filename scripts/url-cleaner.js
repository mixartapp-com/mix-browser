// Утилиты приватности для URL: удаление рекламных меток и сопоставление
// доменов со списками блокировки. Чистые функции — тестируются в tests/.

const TRACKING_PARAMS = [
  /^utm_/i,
  /^fbclid$/i, /^gclid$/i, /^dclid$/i, /^msclkid$/i, /^yclid$/i, /^twclid$/i,
  /^mc_cid$/i, /^mc_eid$/i, /^_hsenc$/i, /^_hsmi$/i, /^mkt_tok$/i,
  /^igshid$/i, /^vero_id$/i, /^wickedid$/i, /^oly_enc_id$/i, /^oly_anon_id$/i,
  /^rb_clickid$/i, /^s_cid$/i, /^elqtrackid$/i, /^elqtrack$/i,
  /^pk_campaign$/i, /^pk_kwd$/i, /^piwik_campaign$/i, /^piwik_kwd$/i,
  /^epik$/i, /^irclickid$/i, /^sc_cid$/i, /^ttclid$/i, /^li_fat_id$/i,
];

function isTrackingParam(name) {
  return TRACKING_PARAMS.some((re) => re.test(String(name || '')));
}

// Убирает рекламные метки из query. Не трогает не-http(s) и битые URL.
function stripTrackingParams(raw) {
  const input = String(raw || '');
  try {
    const u = new URL(input);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return input;
    let changed = false;
    for (const key of [...u.searchParams.keys()]) {
      if (isTrackingParam(key)) { u.searchParams.delete(key); changed = true; }
    }
    return changed ? u.href : input;
  } catch {
    return input;
  }
}

// Быстрый матчер для списков вида ['doubleclick.net', 'yandex.ru/adfox'].
// URL парсится один раз на запрос; проверка домена идёт по суффиксам.
function createBlockMatcher(rules) {
  const list = (rules || []).map((r) => String(r || '').toLowerCase()).filter(Boolean);
  return function matches(rawUrl) {
    let u;
    try { u = new URL(String(rawUrl)); } catch { return false; }
    const host = u.hostname.toLowerCase();
    const pathAndQuery = (u.pathname + u.search).toLowerCase();
    for (const rule of list) {
      const slash = rule.indexOf('/');
      const ruleHost = slash === -1 ? rule : rule.slice(0, slash);
      if (host !== ruleHost && !host.endsWith('.' + ruleHost)) continue;
      if (slash !== -1 && !pathAndQuery.startsWith(rule.slice(slash))) continue;
      return true;
    }
    return false;
  };
}

module.exports = { TRACKING_PARAMS, isTrackingParam, stripTrackingParams, createBlockMatcher };
