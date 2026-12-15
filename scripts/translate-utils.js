// Утилиты перевода без своего endpoint (публичный сервис). Чистые функции.
const PUBLIC_MAX_CHARS = 450;

// Режет текст на куски <= max символов по границам предложений/слов,
// чтобы уложиться в лимиты публичного translate API.
function splitForPublicTranslate(text, max = PUBLIC_MAX_CHARS) {
  const s = String(text == null ? '' : text);
  if (!s) return [];
  const limit = Math.max(50, Number(max) || PUBLIC_MAX_CHARS);
  if (s.length <= limit) return [s];
  const out = [];
  let rest = s;
  while (rest.length > limit) {
    let cut = -1;
    const window = rest.slice(0, limit + 1);
    for (const re of [/[.!?]\s/g, /[,;:]\s/g, /\s/g]) {
      let m;
      let last = -1;
      while ((m = re.exec(window)) !== null) last = m.index + m[0].length;
      if (last > 0) { cut = last; break; }
    }
    if (cut <= 0) cut = limit;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) out.push(rest);
  return out;
}

// Грубое определение языка по письменности (для langpair публичного API).
function guessLang(text) {
  const s = String(text || '');
  // Украинские буквы проверяем раньше: остальные кириллические общие с русским.
  if (/[іїєґ]/i.test(s)) return 'uk';
  if (/[а-яё]/i.test(s)) return 'ru';
  return 'en';
}

module.exports = { splitForPublicTranslate, guessLang, PUBLIC_MAX_CHARS };
