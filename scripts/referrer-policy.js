'use strict';

// Политика Referrer для приватностных профилей.
// Режимы: 'default' — не трогаем заголовок; 'strict-origin' — на чужих
// хостах обрезаем referrer до origin (https://host/), при понижении
// https→http удаляем полностью; 'none' — всегда удаляем.

const MODES = ['default', 'strict-origin', 'none'];

function normalizeReferrerPolicy(value) {
  return MODES.includes(value) ? value : 'default';
}

// Возвращает новое значение Referer или null (удалить заголовок).
function applyReferrerPolicy(referer, topUrl, targetUrl, mode) {
  if (!referer) return referer;
  const m = normalizeReferrerPolicy(mode);
  if (m === 'default') return referer;
  if (m === 'none') return null;
  if (!topUrl || !targetUrl) return referer;
  try {
    const top = new URL(topUrl);
    const tgt = new URL(targetUrl);
    if (top.host === tgt.host) return referer;
    if (top.protocol === 'https:' && tgt.protocol === 'http:') return null;
    return top.protocol + '//' + top.host + '/';
  } catch {
    return referer;
  }
}

// Пресеты профилей приватности: имя → значения подлежащих настроек.
const PRIVACY_PRESETS = {
  standard: {
    dnt: true,
    anonymizeIP: true,
    blockThirdPartyCookies: false,
    stripTrackingParams: true,
    noCookies: false,
    referrerPolicy: 'default',
  },
  strict: {
    dnt: true,
    anonymizeIP: true,
    blockThirdPartyCookies: true,
    stripTrackingParams: true,
    noCookies: false,
    referrerPolicy: 'strict-origin',
  },
};

function normalizePrivacyProfile(value) {
  return value === 'standard' || value === 'strict' || value === 'custom' ? value : 'standard';
}

module.exports = {
  MODES,
  PRIVACY_PRESETS,
  normalizeReferrerPolicy,
  normalizePrivacyProfile,
  applyReferrerPolicy,
};
