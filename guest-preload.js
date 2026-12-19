// Гостевой preload (sandbox, без привилегированных API): document-start shim,
// чтобы встроенный Chromium выглядел согласованно с подменённым Chrome UA
// сессии. Без него Google/Яндекс/VK и др. провайдеры режут вход ошибкой
// «This browser or app may not be secure» (нет window.chrome, в
// userAgentData нет бренда Google Chrome).
// Значения не выдумываем: бренд добавляется с версией настоящего Chromium,
// getHighEntropyValues делегирует настоящему UA-CH и только дополняет бренд.
const { webFrame } = require('electron');

const SHIM = `(function () {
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

try { webFrame.executeJavaScript(SHIM); } catch (e) { /* ignore */ }
