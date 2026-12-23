// Гостевой preload (sandbox, без привилегированных API): document-start shims,
// чтобы встроенный Chromium выглядел согласованно с подменённым Chrome UA
// сессии. Без auth-шима Google/Яндекс/VK и др. провайдеры режут вход ошибкой
// «This browser or app may not be secure» (нет window.chrome, в
// userAgentData нет бренда Google Chrome).
// Значения не выдумываем: бренд добавляется с версией настоящего Chromium,
// getHighEntropyValues делегирует настоящему UA-CH и только дополняет бренд.
//
// Второй шим (fingerprint protection) читает режим и seed из main через
// синхронный guest:settings и встраивается в document-start: страница не должна
// успеть снять отпечаток до подмены. Режим и политику решает main
// (scripts/fingerprint-policy.js), preload лишь исполняет.
const { webFrame, ipcRenderer } = require('electron');

function buildAuthShim() {
  return `(function () {
  try {
    if (window.__mixAuthShim) return;
    window.__mixAuthShim = true;
    var c = window.chrome || (window.chrome = {});
    if (!c.runtime) c.runtime = {};
    if (!c.app) c.app = {
      isInstalled: false,
      InstallState: { DISABLED: 'disabled', INSTALLED: 'installed', NOT_INSTALLED: 'not_installed' },
      RunningState: { CANNOT_RUN: 'cannot_run', READY_TO_RUN: 'ready_to_run', RUNNING: 'running' }
    };
    if (!c.csi) c.csi = function () { return {}; };
    if (!c.loadTimes) c.loadTimes = function () { return {}; };
  } catch (e) { /* ignore */ }
  try {
    var uad = navigator.userAgentData;
    if (uad && Array.isArray(uad.brands)) {
      var brands = uad.brands.map(function (b) { return { brand: b.brand, version: b.version }; });
      if (!brands.some(function (b) { return b.brand === 'Google Chrome'; })) {
        var chromium = brands.find(function (b) { return b.brand === 'Chromium'; });
        if (chromium) brands.push({ brand: 'Google Chrome', version: chromium.version });
      }
      var real = uad;
      var withChromeBrand = function (list) {
        if (!Array.isArray(list)) return list;
        if (list.some(function (b) { return b.brand === 'Google Chrome'; })) return list;
        var ch = list.find(function (b) { return b.brand === 'Chromium'; });
        return ch ? list.concat([{ brand: 'Google Chrome', version: ch.version }]) : list;
      };
      Object.defineProperty(Navigator.prototype, 'userAgentData', {
        configurable: true,
        get: function () {
          return {
            brands: brands,
            mobile: real.mobile,
            platform: real.platform,
            getHighEntropyValues: function (hints) {
              // Делегируем настоящему UA-CH, но дополняем бренд Chrome и там:
              // иначе brands (low-entropy) и high-entropy разойдутся.
              return real.getHighEntropyValues(hints).then(function (v) {
                try {
                  if (v && Array.isArray(v.brands)) v.brands = withChromeBrand(v.brands);
                  if (v && Array.isArray(v.fullVersionList)) v.fullVersionList = withChromeBrand(v.fullVersionList);
                } catch (e) { /* ignore */ }
                return v;
              });
            }
          };
        }
      });
    }
  } catch (e) { /* ignore */ }
})();`;
}

// Шим отпечатка: детерминированный шум по seed (одно и то же чтение дважды в
// сессии даёт одно и то же значение, разные профили — разные отпечатки) плюс
// нормализация «редких» параметров. Каждый патч изолирован try/catch и
// идемпотентен через нейтральный Symbol-маркер (без названия браузера).
function buildFpShim(mode, seed) {
  if ((mode !== 'standard' && mode !== 'strict') || !seed) return '';
  const strict = mode === 'strict';
  const seedLiteral = JSON.stringify(String(seed));
  return `(function () {
  var GUARD = Symbol.for('c1a5f0e2');
  try {
    if (window[GUARD]) return;
    Object.defineProperty(window, GUARD, { value: 1 });
  } catch (e) { return; }
  var SEED = ${seedLiteral};
  // Свёртка по всей длине seed: slice(1, 9) на нестандартном seed давал NaN/0
  // и разные seed могли совпасть.
  var SEEDNUM = 0;
  for (var si = 0; si < SEED.length; si++) SEEDNUM = (SEEDNUM * 31 + SEED.charCodeAt(si)) >>> 0;
  var STRICT = ${strict ? 'true' : 'false'};
  // Детерминированный шум: чистая функция от координат, канала, исходного
  // значения и seed. Значение в хэше важно: иначе сплошной холст раскрывал бы
  // всё шумовое поле и шум можно было бы откалибровать.
  function noise(x, y, ch, value) {
    var n = (x * 374761393 + y * 668265263 + ch * 97 + (value | 0) * 2246822519 + SEEDNUM) | 0;
    n = (n ^ (n >>> 13)) * 1274126177 | 0;
    return ((n ^ (n >>> 16)) >>> 0) % 3 - 1;
  }
  function clamp(v) { return v < 0 ? 0 : v > 255 ? 255 : v; }
  // sx/sy — origin запрошенного прямоугольника: getImageData(sx, sy, ...)
  // обязан шуметь те же пиксели так же, как полноэкранное чтение.
  function perturb(data, width, sx, sy) {
    if (!data || !width) return;
    sx = sx || 0; sy = sy || 0;
    for (var i = 0; i < data.length; i += 4) {
      var p = i / 4;
      var x = sx + p % width;
      var y = sy + Math.floor(p / width);
      for (var ch = 0; ch < 3; ch++) data[i + ch] = clamp(data[i + ch] + noise(x, y, ch, data[i + ch]));
    }
  }
  // Canvas: шум в getImageData и в растеризациях toDataURL/toBlob.
  try {
    var gid = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (sx, sy, sw, sh) {
      var res = gid.apply(this, arguments);
      try {
        var width = (res && res.width) || sw;
        perturb(res && res.data, width, sx, sy);
      } catch (e) { /* ignore */ }
      return res;
    };
  } catch (e) { /* ignore */ }
  try {
    var tdu = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function () {
      try {
        var copy = document.createElement('canvas');
        copy.width = this.width;
        copy.height = this.height;
        var ctx = copy.getContext('2d');
        ctx.drawImage(this, 0, 0);
        // gid, а не ctx.getImageData: getImageData выше уже патчен, иначе шум
        // наложится дважды и toDataURL разойдётся с getImageData на единицу.
        var img = gid.call(ctx, 0, 0, copy.width, copy.height);
        perturb(img && img.data, copy.width, 0, 0);
        ctx.putImageData(img, 0, 0);
        return tdu.apply(copy, arguments);
      } catch (e) {
        return tdu.apply(this, arguments);
      }
    };
  } catch (e) { /* ignore */ }
  try {
    var tbol = HTMLCanvasElement.prototype.toBlob;
    if (tbol) {
      HTMLCanvasElement.prototype.toBlob = function () {
        try {
          var copy = document.createElement('canvas');
          copy.width = this.width;
          copy.height = this.height;
          var ctx = copy.getContext('2d');
          ctx.drawImage(this, 0, 0);
          var img = gid.call(ctx, 0, 0, copy.width, copy.height);
          perturb(img && img.data, copy.width, 0, 0);
          ctx.putImageData(img, 0, 0);
          return tbol.apply(copy, arguments);
        } catch (e) {
          return tbol.apply(this, arguments);
        }
      };
    }
  } catch (e) { /* ignore */ }
  // OffscreenCanvas: тот же шум для 2d-контекста и convertToBlob.
  try {
    if (typeof OffscreenCanvasRenderingContext2D !== 'undefined' && OffscreenCanvasRenderingContext2D.prototype && OffscreenCanvasRenderingContext2D.prototype.getImageData) {
      var ogid = OffscreenCanvasRenderingContext2D.prototype.getImageData;
      OffscreenCanvasRenderingContext2D.prototype.getImageData = function (sx, sy, sw, sh) {
        var res = ogid.apply(this, arguments);
        try { perturb(res && res.data, (res && res.width) || sw, sx, sy); } catch (e) { /* ignore */ }
        return res;
      };
    }
  } catch (e) { /* ignore */ }
  try {
    if (typeof OffscreenCanvas !== 'undefined' && OffscreenCanvas.prototype && OffscreenCanvas.prototype.convertToBlob) {
      var ocb = OffscreenCanvas.prototype.convertToBlob;
      OffscreenCanvas.prototype.convertToBlob = function () {
        try {
          // Шумим копию, а не исходный холст: putImageData в него записал бы
          // шум навсегда, и повторное чтение дало бы другой blob (и испортило
          // содержимое страницы).
          var copy = new OffscreenCanvas(this.width, this.height);
          var cctx = copy.getContext('2d');
          cctx.drawImage(this, 0, 0);
          var cimg = cctx.getImageData(0, 0, copy.width, copy.height);
          cctx.putImageData(cimg, 0, 0);
          return ocb.apply(copy, arguments);
        } catch (e) {
          return ocb.apply(this, arguments);
        }
      };
    }
  } catch (e) { /* ignore */ }
  // Audio: чуть заметный шум только на копиях буферов.
  try {
    var gcd = AudioBuffer.prototype.getChannelData;
    AudioBuffer.prototype.getChannelData = function () {
      var arr = gcd.apply(this, arguments);
      try {
        var out = new Float32Array(arr.length);
        for (var i = 0; i < arr.length; i++) out[i] = arr[i] + noise(i, 0, 0, Math.round(arr[i] * 1e7)) * 1e-7;
        return out;
      } catch (e) { return arr; }
    };
  } catch (e) { /* ignore */ }
  try {
    var gffd = AnalyserNode.prototype.getFloatFrequencyData;
    AnalyserNode.prototype.getFloatFrequencyData = function (arr) {
      gffd.apply(this, arguments);
      try {
        for (var i = 0; i < arr.length; i++) arr[i] += noise(i, 0, 1, Math.round(arr[i] * 1e7)) * 1e-7;
      } catch (e) { /* ignore */ }
    };
  } catch (e) { /* ignore */ }
  // WebGL: вендор/рендерер без названия реальной видеокарты, но правдоподобные
  // и согласованные с платформой (иначе строка сама выдаёт браузер).
  function glRenderer() {
    var platform = '';
    try { platform = (typeof navigator !== 'undefined' && navigator.platform) || ''; } catch (e) { /* ignore */ }
    if (/Mac/i.test(platform)) return 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)';
    if (/Linux/i.test(platform)) return 'ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)';
    return 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)';
  }
  function patchGL(GL) {
    try {
      if (!GL || !GL.prototype) return;
      var gp = GL.prototype.getParameter;
      GL.prototype.getParameter = function (p) {
        if (p === 0x9245) return 'Google Inc.';
        if (p === 0x9246) return glRenderer();
        return gp.apply(this, arguments);
      };
    } catch (e) { /* ignore */ }
  }
  if (typeof WebGLRenderingContext !== 'undefined') patchGL(WebGLRenderingContext);
  if (typeof WebGL2RenderingContext !== 'undefined') patchGL(WebGL2RenderingContext);
  // Navigator: типовые значения, а не уникальные для машины.
  try {
    if (typeof Navigator !== 'undefined' && Navigator.prototype) {
      function typedArray(list) {
        var arr = list.slice();
        Object.defineProperty(arr, 'item', {
          value: function (i) { return arr[i] || null; },
          enumerable: false,
        });
        Object.defineProperty(arr, 'namedItem', {
          value: function (name) {
            for (var i = 0; i < arr.length; i++) if (arr[i].name === name) return arr[i];
            return null;
          },
          enumerable: false,
        });
        return arr;
      }
      var pluginSet = typedArray([
        { name: 'PDF Viewer', filename: 'internal-pdf-viewer' },
        { name: 'Chrome PDF Viewer', filename: 'internal-pdf-viewer' },
        { name: 'Chromium PDF Viewer', filename: 'internal-pdf-viewer' }
      ]);
      var mimeSet = typedArray(pluginSet.map(function (p) {
        return { type: 'application/pdf', suffixes: 'pdf', description: p.name, enabledPlugin: p };
      }));
      var navProps = {
        hardwareConcurrency: 4,
        deviceMemory: 8,
        webdriver: false,
        vendor: 'Google Inc.',
        plugins: pluginSet,
        mimeTypes: mimeSet
      };
      // По одному try/catch на свойство: неконфигурируемое свойство не должно
      // отменять патч остальных.
      Object.keys(navProps).forEach(function (name) {
        try {
          var value = navProps[name];
          Object.defineProperty(Navigator.prototype, name, {
            configurable: true,
            enumerable: true,
            get: function () { return value; }
          });
        } catch (e) { /* ignore */ }
      });
    }
  } catch (e) { /* ignore */ }
  if (STRICT) {
    // Strict-поверхности: только в strict, standard не трогаем.
    try {
      if (typeof screen !== 'undefined' && screen) {
        var round100 = function (v) { return typeof v === 'number' ? Math.round(v / 100) * 100 : v; };
        var sw = round100(screen.width);
        var sh = round100(screen.height);
        var saw = round100(screen.availWidth);
        var sah = round100(screen.availHeight);
        // Независимое округление могло дать availHeight > height (невозможная
        // геометрия, сама по себе отпечаток) — прижимаем к размеру окна.
        if (typeof saw === 'number' && typeof sw === 'number') saw = Math.min(saw, sw);
        if (typeof sah === 'number' && typeof sh === 'number') sah = Math.min(sah, sh);
        [['width', sw], ['height', sh], ['availWidth', saw], ['availHeight', sah]].forEach(function (pair) {
          if (typeof pair[1] !== 'number') return;
          Object.defineProperty(screen, pair[0], {
            configurable: true,
            enumerable: true,
            get: function () { return pair[1]; }
          });
        });
      }
    } catch (e) { /* ignore */ }
    // Battery API выдаёт заряд и состояние машины — убираем целиком.
    try { if (typeof navigator !== 'undefined') delete navigator.getBattery; } catch (e) { /* ignore */ }
    try { if (typeof Navigator !== 'undefined' && Navigator.prototype) delete Navigator.prototype.getBattery; } catch (e) { /* ignore */ }
    try { if (typeof window !== 'undefined') delete window.BatteryManager; } catch (e) { /* ignore */ }
    // Шрифты: нестандартное семейство в measureText заменяем на sans-serif,
    // сохраняя размер, — список установленных шрифтов перестаёт утекать.
    try {
      var measure = CanvasRenderingContext2D.prototype.measureText;
      var ALLOWED = ['arial', 'helvetica', 'sans-serif', 'serif', 'monospace', 'times new roman', 'courier new', 'verdana', 'georgia', 'tahoma'];
      var sanitizeFont = function (font) {
        if (typeof font !== 'string') return font;
        // Префикс (стиль/вес) и размер сохраняем, меняем только семейство.
        var m = /^(.*?)([\\d.]+(?:px|pt|em|rem|%|ex|ch|vw|vh|vmin|vmax|cm|mm|in|pc))\\s+(.+)$/i.exec(font);
        if (!m) return font;
        var families = m[3].split(',').map(function (f) {
          return f.trim().replace(/^["']|["']$/g, '').toLowerCase();
        });
        var ok = families.every(function (f) { return ALLOWED.indexOf(f) !== -1; });
        return ok ? font : m[1] + m[2] + ' sans-serif';
      };
      CanvasRenderingContext2D.prototype.measureText = function () {
        var saved = this.font;
        try {
          var clean = sanitizeFont(saved);
          if (clean !== saved) this.font = clean;
          return measure.apply(this, arguments);
        } catch (e) {
          // Ничего не выпускаем в страницу: восстанавливаем шрифт и пробуем
          // нативный вызов ещё раз.
          try { this.font = saved; } catch (e2) { /* ignore */ }
          try { return measure.apply(this, arguments); } catch (e3) { return { width: 0 }; }
        } finally {
          try { if (this.font !== saved) this.font = saved; } catch (e4) { /* ignore */ }
        }
      };
    } catch (e) { /* ignore */ }
  }
})();`;
}

// Настройки приходят из main (Task 2): авторитетный режим по пресету,
// посайтовым щитам и auth-страницам. Любая ошибка → выключено.
function readSettings() {
  try {
    const s = ipcRenderer.sendSync('guest:settings');
    if (s && typeof s === 'object') {
      return {
        auth: !!s.auth,
        mode: typeof s.mode === 'string' ? s.mode : 'off',
        seed: typeof s.seed === 'string' ? s.seed : '',
      };
    }
  } catch (e) { /* ignore */ }
  return { auth: false, mode: 'off', seed: '' };
}

function apply() {
  const settings = readSettings();
  const run = (src) => {
    try {
      const p = webFrame.executeJavaScript(src);
      if (p && p.catch) p.catch(() => {}); // отказ не должен стать unhandled rejection
    } catch (e) { /* ignore */ }
  };
  if (settings.auth) run(buildAuthShim());
  const fp = buildFpShim(settings.mode, settings.seed);
  if (fp) run(fp);
}

// Экспорт нужен только тестам (tests/fingerprint-shim.test.js) и безвреден в preload.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { buildAuthShim, buildFpShim };
}

apply();
