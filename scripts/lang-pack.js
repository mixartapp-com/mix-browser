// Валидация пользовательских языковых пакетов (lang-packs/*.json).
// Формат: { "code": "uk", "name": "Українська", "catalog": { "Настройки": "Налаштування", ... } }
const MAX_ENTRIES = 5000;
const MAX_KEY = 300;
const MAX_VALUE = 500;

function validatePack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const code = String(raw.code || '').trim().toLowerCase();
  if (!/^[a-z]{2,8}(-[a-z0-9]{2,8})?$/.test(code)) return null;
  if (code === 'ru') return null; // исходный язык
  const name = String(raw.name || code).trim().slice(0, 40) || code;
  const source = raw.catalog && typeof raw.catalog === 'object' ? raw.catalog : {};
  const catalog = {};
  let n = 0;
  for (const [key, value] of Object.entries(source)) {
    if (typeof key !== 'string' || !key || typeof value !== 'string') continue;
    if (key.length > MAX_KEY || value.length > MAX_VALUE) continue;
    catalog[key] = value;
    if (++n >= MAX_ENTRIES) break;
  }
  if (!n) return null;
  return { code, name, catalog };
}

module.exports = { validatePack, MAX_ENTRIES };
