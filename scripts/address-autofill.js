// Автозаполнение форм адреса (Brave-стиль): сопоставление полей страницы
// с профилем адреса и генерация скрипта заполнения.
// Общий модуль: require в main/тестах, window.MIX_ADDRESS в оболочке.

const FIELDS = ['name', 'street', 'city', 'region', 'zip', 'country', 'phone', 'email'];
const MAX_ADDRESSES = 20;

function clean(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 120); }

function normalizeAddress(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  let filled = 0;
  for (const f of FIELDS) {
    out[f] = clean(raw[f], f === 'street' ? 240 : 120);
    if (out[f]) filled++;
  }
  // Адрес без улицы/города бесполезен для формы, но одиночные поля (телефон,
  // email) тоже бывают нужны: требуем хотя бы одно непустое значение.
  if (!filled) return null;
  out.label = clean(raw.label, 60) || out.name || out.city || out.street || out.email || 'Адрес';
  return out;
}

const AUTOCOMPLETE_MAP = {
  name: ['name', 'given-name', 'family-name', 'additional-name'],
  street: ['street-address', 'address-line1', 'address-line2'],
  city: ['address-level2'],
  region: ['address-level1', 'region'],
  zip: ['postal-code'],
  country: ['country', 'country-name'],
  phone: ['tel', 'tel-national'],
  email: ['email'],
};

const HINTS = [
  ['email', /e-?mail|почт/i],
  ['phone', /phone|tel\b|мобил|телефон/i],
  ['zip', /zip|postal|postcode|индекс/i],
  ['country', /country|страна/i],
  ['region', /state|region|province|област|регион/i],
  ['city', /city|town|город/i],
  ['street', /street|address|addr|улиц|адрес/i],
  ['name', /full.?name|first.?name|last.?name|^name$|имя|фио|фамил/i],
];

// fields: [{autocomplete, name, id, placeholder, label, type}]
// -> [{index, key}]
function matchAddressFields(fields) {
  const out = [];
  for (let i = 0; i < (Array.isArray(fields) ? fields.length : 0); i++) {
    const f = fields[i] || {};
    const type = String(f.type || '').toLowerCase();
    if (type === 'password' || type === 'hidden' || type === 'submit' || type === 'checkbox' || type === 'radio' || type === 'file') continue;
    const ac = String(f.autocomplete || '').toLowerCase().split(/\s+/).pop();
    let key = '';
    for (const [k, tokens] of Object.entries(AUTOCOMPLETE_MAP)) {
      if (tokens.includes(ac)) { key = k; break; }
    }
    if (!key) {
      const hay = [f.label, f.placeholder, f.name, f.id].filter(Boolean).join(' ');
      for (const [k, re] of HINTS) {
        if (re.test(hay)) { key = k; break; }
      }
    }
    if (key) out.push({ index: i, key });
  }
  return out;
}

// Скрипт выполняется внутри страницы: находит поля формы и подставляет
// значения нативным сеттером с событиями input/change (React-совместимо).
function buildFillScript(address) {
  const addr = normalizeAddress(address) || {};
  const seed = {};
  for (const f of FIELDS) if (addr[f]) seed[f] = addr[f];
  return `(function(){
  var ADDR = ${JSON.stringify(seed)};
  var FIELDS = ${JSON.stringify(FIELDS)};
  var AUTOCOMPLETE_MAP = ${JSON.stringify(AUTOCOMPLETE_MAP)};
  var HINTS = ${JSON.stringify(HINTS.map(([k, re]) => [k, re.source, re.flags]))};
  function labelFor(el) {
    try {
      if (el.labels && el.labels.length) return Array.prototype.map.call(el.labels, function(l){ return l.textContent || ''; }).join(' ');
      var l = el.closest('label'); if (l) return l.textContent || '';
      var id = el.getAttribute('id');
      if (id) { var x = document.querySelector('label[for="' + id.replace(/"/g, '\\\\"') + '"]'); if (x) return x.textContent || ''; }
    } catch (e) {}
    return '';
  }
  var inputs = Array.prototype.slice.call(document.querySelectorAll('input, textarea, select'));
  var filled = 0;
  for (var i = 0; i < inputs.length; i++) {
    var el = inputs[i];
    var type = String(el.type || '').toLowerCase();
    if (['password','hidden','submit','checkbox','radio','file','button','image','reset'].indexOf(type) >= 0) continue;
    if (el.disabled || el.readOnly) continue;
    var ac = String(el.getAttribute('autocomplete') || '').toLowerCase().split(/\\s+/).pop();
    var key = '';
    for (var k in AUTOCOMPLETE_MAP) { if (AUTOCOMPLETE_MAP[k].indexOf(ac) >= 0) { key = k; break; } }
    if (!key) {
      var hay = [labelFor(el), el.getAttribute('placeholder'), el.getAttribute('name'), el.getAttribute('id')].filter(Boolean).join(' ');
      for (var h = 0; h < HINTS.length; h++) { if (new RegExp(HINTS[h][1], HINTS[h][2]).test(hay)) { key = HINTS[h][0]; break; } }
    }
    if (!key || !ADDR[key] || FIELDS.indexOf(key) < 0) continue;
    var value = ADDR[key];
    try {
      var proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : (el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype);
      var desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && desc.set) desc.set.call(el, value); else el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      filled++;
    } catch (e) {}
  }
  return filled;
})();`;
}

function addressId(seed) {
  const s = String(seed || '') + ':' + Date.now() + ':' + Math.random();
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'a' + (h >>> 0).toString(36);
}

const addressApi = { FIELDS, MAX_ADDRESSES, normalizeAddress, matchAddressFields, buildFillScript, addressId };
if (typeof module !== 'undefined' && module.exports) module.exports = addressApi;
if (typeof window !== 'undefined') window.MIX_ADDRESS = addressApi;
