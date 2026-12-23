// Политика экономии памяти: какие фоновые вкладки усыпить, когда суммарная
// память процессов превышает лимит. Общий модуль: require в тестах,
// window.MIX_MEMORY в оболочке.
//
// Защищены всегда: активная вкладка, вторая вкладка split-view, PDF-просмотрщик,
// уже спящие, закреплённые и играющие звук (иначе оборвётся музыка/видео).

const DEFAULT_MAX_VICTIMS = 3;

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// 0 = авто, иначе 64..65536 МБ.
function parseLimitMB(value, fallback) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n) || n < 0) return fallback || 0;
  if (n === 0) return 0;
  return Math.min(65536, Math.max(64, n));
}

// Авто-лимит: ~60% системной памяти, но не меньше 512 МБ.
function autoLimitMB(systemMemoryMB) {
  const sys = num(systemMemoryMB);
  if (!sys) return 2048;
  return Math.max(512, Math.round(sys * 0.6));
}

function effectiveLimitMB(configured, systemMemoryMB) {
  const c = parseLimitMB(configured, 0);
  return c > 0 ? c : autoLimitMB(systemMemoryMB);
}

function chooseVictims(tabs, opts) {
  const o = opts || {};
  const limit = num(o.limitMB);
  const total = num(o.totalMB);
  if (!limit || total <= limit) return [];
  const now = Number(o.now) || Date.now();
  const minIdle = num(o.minIdleMs);
  const max = Math.max(1, parseInt(o.maxVictims, 10) || DEFAULT_MAX_VICTIMS);
  const list = (Array.isArray(tabs) ? tabs : [])
    .filter((t) => t && t.webview && !t.sleeping && !t.pinned && !t.audible && !t.pdfViewer
      && t.id !== o.activeId && t.id !== o.splitId)
    .filter((t) => now - (Number(t.lastActiveAt) || 0) >= minIdle)
    .sort((a, b) => (Number(a.lastActiveAt) || 0) - (Number(b.lastActiveAt) || 0));
  return list.slice(0, max).map((t) => t.id);
}

const memoryApi = { DEFAULT_MAX_VICTIMS, parseLimitMB, autoLimitMB, effectiveLimitMB, chooseVictims };
if (typeof module !== 'undefined' && module.exports) module.exports = memoryApi;
if (typeof window !== 'undefined') window.MIX_MEMORY = memoryApi;
