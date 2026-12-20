// Плейлист (Brave Playlist): список сохранённых медиа со страниц.
// Общий модуль: require в main/тестах, window.MIX_PLAYLIST в оболочке.
// Сохраняем только прямые http(s)-медиа: blob:/data: живут внутри гостевой
// страницы и в оболочке не воспроизведутся.

const MAX_ITEMS = 200;

const VIDEO_EXT = /\.(mp4|webm|ogv|mov|m4v|mkv)(?:$|[?#])/i;
const AUDIO_EXT = /\.(mp3|ogg|oga|wav|m4a|aac|flac|opus)(?:$|[?#])/i;

function mediaKind(url, hint) {
  if (hint === 'video' || hint === 'audio') return hint;
  const u = String(url || '');
  if (VIDEO_EXT.test(u)) return 'video';
  if (AUDIO_EXT.test(u)) return 'audio';
  return '';
}

// Стабильный id по URL: повторное добавление того же медиа не плодит дубли.
function idFor(url) {
  const s = String(url || '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

function normalizeItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  let u;
  try { u = new URL(String(raw.url || '')); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const kind = mediaKind(u.href, raw.kind);
  if (!kind) return null;
  const title = String(raw.title || '').trim().slice(0, 200) || u.hostname;
  return { id: idFor(u.href), url: u.href, title, kind, addedAt: Number(raw.addedAt) || Date.now() };
}

function normalizeList(list) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    const it = normalizeItem(raw);
    if (!it || seen.has(it.id)) continue;
    seen.add(it.id);
    out.push(it);
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

const playlistApi = { MAX_ITEMS, mediaKind, idFor, normalizeItem, normalizeList };
if (typeof module !== 'undefined' && module.exports) module.exports = playlistApi;
if (typeof window !== 'undefined') window.MIX_PLAYLIST = playlistApi;
