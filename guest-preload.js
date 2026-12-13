// Экспериментальный preload для гостевых webview: включает OAuth-совместимость.
// Загружается ТОЛЬКО когда в настройках включён «OAuth-совместимость».
// Работает в sandbox/contextIsolation; патчит main-world через webFrame.
const { webFrame } = require('electron');

const SHIM = `(function () {
  try {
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
        brands.push({ brand: 'Google Chrome', version: (chromium && chromium.version) || '0' });
      }
      var real = uad;
      Object.defineProperty(Navigator.prototype, 'userAgentData', {
        configurable: true,
        get: function () {
          return {
            brands: brands,
            mobile: real.mobile,
            platform: real.platform,
            getHighEntropyValues: function (hints) { return real.getHighEntropyValues(hints); }
          };
        }
      });
    }
  } catch (e) { /* ignore */ }
})();`;

try { webFrame.executeJavaScript(SHIM); } catch (e) { /* ignore */ }
