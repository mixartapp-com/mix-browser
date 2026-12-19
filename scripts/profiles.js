// Профили MIX Browser: отдельные каталоги данных и session-партиции на профиль.
// profiles.json лежит в базовом userData и не переезжает между профилями.
const fs = require('node:fs');
const path = require('node:path');

const COLORS = ['#14b8a6', '#2563eb', '#f0b429', '#a855f7', '#ef4444', '#22c55e', '#f97316', '#06b6d4'];
const ID_RE = /^[a-zA-Z0-9_-]{1,40}$/;

function baseDir(app) {
  try {
    return app.getPath('userData');
  } catch {
    return path.join(process.env.APPDATA || process.env.HOME || '/tmp', 'MIX Browser');
  }
}

function configPath(base) {
  return path.join(base, 'profiles.json');
}

function defaultConfig() {
  return {
    active: 'default',
    profiles: [{ id: 'default', name: 'Основной', color: COLORS[0] }],
  };
}

function sanitize(cfg) {
  const fallback = defaultConfig();
  if (!cfg || typeof cfg !== 'object') cfg = fallback;
  let list = Array.isArray(cfg.profiles) ? cfg.profiles : [];
  list = list
    .filter((p) => p && typeof p.id === 'string' && ID_RE.test(p.id))
    .map((p) => ({
      id: p.id,
      name: String(p.name || p.id).trim().slice(0, 40) || p.id,
      color: /^#[0-9a-f]{6}$/i.test(String(p.color || '')) ? p.color : COLORS[0],
    }));
  // Уникальные id
  const seen = new Set();
  list = list.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  if (!list.length) list = fallback.profiles;
  if (!list.some((p) => p.id === 'default')) list.unshift(fallback.profiles[0]);
  let active = typeof cfg.active === 'string' && list.some((p) => p.id === cfg.active) ? cfg.active : list[0].id;
  return { active, profiles: list };
}

function load(base) {
  let raw = null;
  try { raw = JSON.parse(fs.readFileSync(configPath(base), 'utf8')); } catch { raw = null; }
  return sanitize(raw);
}

function save(base, cfg) {
  const clean = sanitize(cfg);
  try {
    fs.mkdirSync(base, { recursive: true });
    fs.writeFileSync(configPath(base), JSON.stringify(clean, null, 2));
    return clean;
  } catch {
    return clean;
  }
}

// Каталоги профиля. default сохраняет исторические пути (совместимость с 1.x).
function pathsFor(base, id) {
  if (id === 'default') {
    return { userData: base, featuresData: path.join(base, 'userdata') };
  }
  const dir = path.join(base, 'profiles', id);
  return { userData: dir, featuresData: path.join(dir, 'userdata') };
}

function partitionFor(id) {
  return id === 'default' ? 'persist:mix-main' : 'persist:mix-' + id;
}

function activeProfile(cfg) {
  const c = cfg || defaultConfig();
  return c.profiles.find((p) => p.id === c.active) || c.profiles[0];
}

function createProfile(cfg, name) {
  const c = sanitize(cfg);
  const id = 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  const color = COLORS[c.profiles.length % COLORS.length];
  c.profiles.push({ id, name: String(name || 'Профиль').trim().slice(0, 40) || 'Профиль', color });
  return { cfg: c, profile: c.profiles[c.profiles.length - 1] };
}

function renameProfile(cfg, id, name) {
  const c = sanitize(cfg);
  const p = c.profiles.find((x) => x.id === id);
  if (!p) return c;
  p.name = String(name || '').trim().slice(0, 40) || p.name;
  return c;
}

function deleteProfile(cfg, id) {
  const c = sanitize(cfg);
  if (id === 'default' || id === c.active) return c;
  c.profiles = c.profiles.filter((p) => p.id !== id);
  return c;
}

module.exports = {
  COLORS,
  baseDir,
  configPath,
  defaultConfig,
  load,
  save,
  pathsFor,
  partitionFor,
  activeProfile,
  createProfile,
  renameProfile,
  deleteProfile,
};
