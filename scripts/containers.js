// Контейнеры вкладок: изолированные сессии (куки/хранилище) внутри профиля.
// Чистые функции валидации/партиций — покрыты tests/containers.test.js.
// Формат партиции: `<profilePartition>-container-<id>`; рендерер повторяет
// формулу при создании вкладки (scripts/auth-policy.js — аналогичный паттерн).

const MAX_CONTAINERS = 20;
const DEFAULT_COLOR = '#3b82f6';

function sanitizeContainerId(id) {
  const s = String(id || '');
  return /^[A-Za-z0-9-]{1,64}$/.test(s) ? s : null;
}

function normalizeContainers(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const c of raw) {
    if (!c || typeof c !== 'object') continue;
    const id = sanitizeContainerId(c.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const name = String(c.name || '').trim().slice(0, 40) || 'Контейнер';
    const color = /^#[0-9a-fA-F]{6}$/.test(String(c.color || '')) ? String(c.color) : DEFAULT_COLOR;
    out.push({ id, name, color });
    if (out.length >= MAX_CONTAINERS) break;
  }
  return out;
}

function containerPartition(profilePartition, id) {
  const base = String(profilePartition || 'persist:mix-main');
  const cid = sanitizeContainerId(id);
  return cid ? base + '-container-' + cid : base;
}

module.exports = { normalizeContainers, sanitizeContainerId, containerPartition, MAX_CONTAINERS, DEFAULT_COLOR };
