# Защита от fingerprinting — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Снизить энтропию отпечатка браузера детерминированными document-start шимами с пресетами Off/Standard/Strict и per-site переопределением через существующий щит.

**Architecture:** Синхронный IPC `guest:settings` из sandbox-preload (`guest-preload.js`) возвращает режим и seed; preload патчит canvas/audio/WebGL/navigator в main world. Приоритет режима вынесен в чистый модуль `scripts/fingerprint-policy.js`, которым пользуются и main, и тесты. Старый `FINGERPRINT_SCRIPT` из `app.js` удаляется, тумблер щита остаётся единственным per-site управлением.

**Tech Stack:** Electron 45, чистый CommonJS, `node:test` + `node:assert/strict` + `node:vm`, без новых зависимостей.

**Spec:** `docs/superpowers/specs/2026-12-19-fingerprint-protection-design.md`

## Global Constraints

- Node 18+, CommonJS, без новых runtime-зависимостей и нативных модулей.
- Sandbox-preload может `require` только `electron`, `events`, `timers`, `url` — никаких локальных модулей в `guest-preload.js`.
- На auth-хостах (`isAuthUrl` из `scripts/auth-policy.js`) шимы отпечатка НЕ применяются никогда.
- Весь видимый текст — по-русски в разметке, переводы в `i18n.js` (`npm test` проверяет полноту).
- Каждый патч обёрнут в `try/catch`, идемпотентен (guard `window.__mixFpSpoofed`), не бросает наружу.
- Шум детерминирован от `(seed, координаты, канал)`: повторное чтение в сессии обязано давать тот же результат.
- Коммиты — Conventional Commits. `npm test` остаётся зелёным после каждой задачи.
- Не коммитить чужое изменение `package-lock.json`.

## Review Focus

- Auth-хост при Strict получает `off`, вход не блокируется.
- Тумблер щита `fingerprint: false` выключает защиту для origin.
- Повторное чтение canvas в одной сессии даёт одинаковый результат.
- Другой seed между сессиями даёт другой отпечаток.
- Старый недетерминированный скрипт удалён, двойного патчинга нет.

---

## File Structure

| Файл | Ответственность |
|---|---|
| `scripts/fingerprint-policy.js` | Чистая логика режима: нормализация и приоритет preset/щит/auth |
| `tests/fingerprint-policy.test.js` | Тесты политики |
| `main.js` | Конфиг, seed, sync-IPC `guest:settings`, подключение preload |
| `guest-preload.js` | Шимы auth и fingerprint, чтение настроек |
| `tests/fingerprint-shim.test.js` | Тесты шима в `vm` + статические гарантии |
| `scripts/e2e/fingerprint-order.e2e.js` | Спайк: шим успевает до первого скрипта страницы |
| `app.js` | Удаление старого скрипта; сохранение/загрузка пресета в UI |
| `index.html` | Селектор пресета в «Приватности» |
| `i18n.js` | Переводы новых строк |
| `README.md`, `docs/FUNCTIONAL-AUDIT.md` | Отметка о снятом ограничении |

---

## Task 1: Политика режимов отпечатка

**Files:**
- Create: `scripts/fingerprint-policy.js`
- Test: `tests/fingerprint-policy.test.js`

**Interfaces:**
- Consumes: ничего.
- Produces:
  - `MODES: string[]` = `['off', 'standard', 'strict']`
  - `normalizeMode(raw: unknown): 'off' | 'standard' | 'strict'`
  - `effectiveFingerprintMode(options?: { preset?: unknown, shieldEntry?: object, isAuth?: boolean }): 'off' | 'standard' | 'strict'`

- [ ] **Step 1: Написать падающий тест**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { MODES, normalizeMode, effectiveFingerprintMode } = require('../scripts/fingerprint-policy');

test('fingerprint-policy: normalizeMode falls back to standard', () => {
  assert.deepEqual(MODES, ['off', 'standard', 'strict']);
  assert.equal(normalizeMode('STRICT'), 'strict');
  assert.equal(normalizeMode('off'), 'off');
  assert.equal(normalizeMode('junk'), 'standard');
  assert.equal(normalizeMode(undefined), 'standard');
});

test('fingerprint-policy: auth always wins', () => {
  assert.equal(effectiveFingerprintMode({ preset: 'strict', shieldEntry: { fingerprint: true }, isAuth: true }), 'off');
});

test('fingerprint-policy: shield override wins over preset', () => {
  assert.equal(effectiveFingerprintMode({ preset: 'strict', shieldEntry: { fingerprint: false } }), 'off');
  assert.equal(effectiveFingerprintMode({ preset: 'off', shieldEntry: { fingerprint: true } }), 'standard');
});

test('fingerprint-policy: preset applies without override', () => {
  assert.equal(effectiveFingerprintMode({ preset: 'off' }), 'off');
  assert.equal(effectiveFingerprintMode({ preset: 'standard' }), 'standard');
  assert.equal(effectiveFingerprintMode({ preset: 'strict' }), 'strict');
  assert.equal(effectiveFingerprintMode({ preset: 'strict', shieldEntry: { fingerprint: true } }), 'strict');
});
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `node --test tests/fingerprint-policy.test.js`
Expected: FAIL — `Cannot find module '../scripts/fingerprint-policy'`

- [ ] **Step 3: Реализовать `scripts/fingerprint-policy.js`**

Экспортировать три имени из Interfaces. Правила:
1. `normalizeMode`: строка в нижнем регистре; если входит в `MODES` — вернуть её, иначе `'standard'`.
2. `effectiveFingerprintMode`: при `isAuth` сразу `'off'`.
3. Иначе `enabled = shieldEntry.fingerprint !== undefined ? !!shieldEntry.fingerprint : normalizeMode(preset) !== 'off'`.
4. Если не `enabled` → `'off'`; если `normalizeMode(preset) === 'strict'` → `'strict'`; иначе `'standard'`.

- [ ] **Step 4: Убедиться, что тест проходит**

Run: `node --test tests/fingerprint-policy.test.js`
Expected: PASS, 4 теста

- [ ] **Step 5: Коммит**

```bash
git add scripts/fingerprint-policy.js tests/fingerprint-policy.test.js
git commit -m "feat: fingerprint mode policy module"
```

---

## Task 2: Проводка в main.js

**Files:**
- Modify: `main.js` (шапка require, `CONFIG_DEFAULTS`, `will-attach-webview`, `guestPreload`, OAuth-попап, config get/set, sync-IPC)
- Test: `tests/fingerprint-main.test.js`

**Interfaces:**
- Consumes: `effectiveFingerprintMode`, `normalizeMode` из Task 1.
- Produces:
  - конфиг-ключ `fingerprintProtection: 'off' | 'standard' | 'strict'` (default `'standard'`);
  - sync-канал `guest:settings` → `event.returnValue = { auth: boolean, mode: 'off' | 'standard' | 'strict', seed: string }`;
  - `guest-preload.js` подключается ко всем гостям безусловно.

- [ ] **Step 1: Написать падающий статический тест**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');

test('main: fingerprint config and guest settings IPC are wired', () => {
  assert.match(main, /fingerprintProtection: 'standard'/);
  assert.match(main, /ipcMain\.on\('guest:settings'/);
  assert.match(main, /effectiveFingerprintMode\(/);
  assert.match(main, /isAuthUrl\(/);
});

test('main: guest preload is always attached', () => {
  const block = (main.match(/will-attach-webview[\s\S]{0,900}/) || [''])[0];
  assert.match(block, /webPreferences\.preload = path\.join\(__dirname, 'guest-preload\.js'\)/);
  assert.doesNotMatch(block, /if \(get\('oauthCompat'\) !== false\) webPreferences\.preload/);
});
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `node --test tests/fingerprint-main.test.js`
Expected: FAIL на первом assert

- [ ] **Step 3: Внести правки в `main.js`**

- Шапка: `const crypto = require('crypto');` и `const fpPolicy = require('./scripts/fingerprint-policy');`.
- `CONFIG_DEFAULTS` (после `oauthCompat: true,`): `fingerprintProtection: 'standard',`.
- Рядом с дефолтами: `const FP_SEED = crypto.randomBytes(16).toString('hex');` (seed на жизнь процесса).
- `will-attach-webview` (~1917): заменить условную установку preload на безусловную `webPreferences.preload = path.join(__dirname, 'guest-preload.js');`; комментарий обновить: auth-шим гейтится внутри по `oauthCompat`.
- `guestPreload` (~1442): `guestPreload: () => path.join(__dirname, 'guest-preload.js'),`.
- OAuth-попап (~1187): `preload: path.join(__dirname, 'guest-preload.js'),` безусловно.
- Config getter (~2028, рядом с `oauthCompat`): `fingerprintProtection: fpPolicy.normalizeMode(get('fingerprintProtection')),`.
- Config setter (~2133): `if (config.fingerprintProtection !== undefined) set('fingerprintProtection', fpPolicy.normalizeMode(config.fingerprintProtection));`.
- Рядом с `shields:get` (~2333):

```js
// Режим и seed для гостевого preload (document-start). Синхронно: шим должен
// встать раньше первого скрипта страницы. Возвращаются только несекретные данные.
ipcMain.on('guest:settings', (event) => {
  let url = '';
  try { url = (event.senderFrame && event.senderFrame.url) || event.sender.getURL() || ''; } catch { /* ignore */ }
  const origin = originOf(url);
  const mode = fpPolicy.effectiveFingerprintMode({
    preset: get('fingerprintProtection'),
    shieldEntry: (get('shields') || {})[origin] || {},
    isAuth: isAuthUrl(url),
  });
  event.returnValue = {
    auth: get('oauthCompat') !== false,
    mode,
    seed: mode === 'off' ? '' : FP_SEED,
  };
});
```

- [ ] **Step 4: Прогнать тесты**

Run: `node --test tests/fingerprint-main.test.js tests/fingerprint-policy.test.js`
Expected: PASS

- [ ] **Step 5: Коммит**

```bash
git add main.js tests/fingerprint-main.test.js
git commit -m "feat: wire fingerprint settings into main"
```

---

## Task 3: Шим в guest-preload (Standard)

**Files:**
- Modify: `guest-preload.js`
- Test: `tests/fingerprint-shim.test.js`
- Create: `scripts/e2e/fingerprint-order.e2e.js`

**Interfaces:**
- Consumes: `guest:settings` из Task 2.
- Produces (через `module.exports`, только для тестов; в preload экспорт безвреден):
  - `buildAuthShim(): string`
  - `buildFpShim(mode: string, seed: string): string` — пустая строка для `off`/пустого seed;
  - guard `window.__mixFpSpoofed` в исполняемом коде.

- [ ] **Step 1: Написать падающий тест**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'guest-preload.js'), 'utf8');

function loadPreload(settings) {
  const executed = [];
  const sandbox = {
    require: (m) => m === 'electron'
      ? { ipcRenderer: { sendSync: () => settings }, webFrame: { executeJavaScript: (src) => { executed.push(src); } } }
      : require(m),
    module: { exports: {} },
    console,
  };
  vm.runInNewContext(source, sandbox, { filename: 'guest-preload.js' });
  return { exports: sandbox.module.exports, executed };
}

function runShim(code) {
  const image = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
  const sandbox = {
    window: {},
    Math,
    JSON,
    Object,
    Float32Array,
    Uint8ClampedArray,
    document: {
      createElement: () => ({
        width: 0, height: 0,
        getContext: () => ({
          drawImage() {},
          getImageData: () => ({ data: image.slice() }),
          putImageData() {},
        }),
      }),
    },
    HTMLCanvasElement: { prototype: { width: 2, height: 1, toDataURL: () => 'data:original' } },
    CanvasRenderingContext2D: { prototype: { getImageData: () => ({ data: image.slice() }), measureText: function () { return this.font; } } },
    AudioBuffer: { prototype: { getChannelData: () => new Float32Array([1, 2, 3]) } },
    AudioContext: { prototype: {} },
    AnalyserNode: { prototype: { getFloatFrequencyData() {} } },
    WebGLRenderingContext: { prototype: { getParameter: () => 'real' } },
    WebGL2RenderingContext: { prototype: { getParameter: () => 'real' } },
    Navigator: { prototype: {} },
    navigator: { getBattery: () => Promise.resolve({}) },
    screen: { width: 1366, height: 768 },
  };
  vm.runInNewContext(code, sandbox);
  return sandbox;
}

test('shim: off or missing seed builds nothing', () => {
  const { exports } = loadPreload({ auth: false, mode: 'off', seed: '' });
  assert.equal(exports.buildFpShim('off', 'aaaaaaaa'), '');
  assert.equal(exports.buildFpShim('standard', ''), '');
});

test('shim: canvas noise is deterministic per seed and differs across seeds', () => {
  const { exports } = loadPreload({ auth: false, mode: 'standard', seed: 'aaaaaaaa' });
  const a1 = runShim(exports.buildFpShim('standard', 'aaaaaaaa'));
  const a2 = runShim(exports.buildFpShim('standard', 'aaaaaaaa'));
  const b = runShim(exports.buildFpShim('standard', 'bbbbbbbb'));
  const read = (s) => Array.from(s.CanvasRenderingContext2D.prototype.getImageData.call({}, 0, 0, 2, 1).data).join(',');
  assert.equal(read(a1), read(a2));
  assert.notEqual(read(a1), read(b));
  assert.equal(read(a1), read(a1)); // повторное чтение в одной сессии
});

test('shim: navigator and WebGL are normalized once', () => {
  const { exports } = loadPreload({ auth: false, mode: 'standard', seed: 'aaaaaaaa' });
  const code = exports.buildFpShim('standard', 'aaaaaaaa');
  const s = runShim(code);
  const desc = (name) => Object.getOwnPropertyDescriptor(s.Navigator.prototype, name).get();
  assert.equal(desc('hardwareConcurrency'), 4);
  assert.equal(desc('deviceMemory'), 8);
  assert.equal(desc('webdriver'), false);
  assert.equal(s.WebGLRenderingContext.prototype.getParameter(0x9246), 'ANGLE (MIX)');
  vm.runInNewContext(code, s); // второй запуск не должен бросать/дублировать
  assert.equal(desc('hardwareConcurrency'), 4);
});
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `node --test tests/fingerprint-shim.test.js`
Expected: FAIL — `exports.buildFpShim is not a function`

- [ ] **Step 3: Реализовать шим в `guest-preload.js`**

Структура файла:
1. `const { webFrame, ipcRenderer } = require('electron');`
2. `buildAuthShim()` возвращает текущий существующий shim-текст (перенести без изменений в шаблонную строку).
3. `buildFpShim(mode, seed)`:
   - если `mode !== 'standard' && mode !== 'strict'` или `!seed` → `''`;
   - `const strict = mode === 'strict';`
   - вернуть IIFE-строку с вставленными `JSON.stringify(seed)` и `strict`.
4. `readSettings()`: `ipcRenderer.sendSync('guest:settings')` в `try/catch`; при ошибке → `{ auth: false, mode: 'off', seed: '' }`.
5. `apply()`: если `settings.auth` → `webFrame.executeJavaScript(buildAuthShim())`; если `settings.mode` не `off` и есть seed → то же для `buildFpShim`.
6. `if (typeof module !== 'undefined' && module.exports) module.exports = { buildAuthShim, buildFpShim };` затем `apply();`.

Внутри шима:
- Guard: `if (window.__mixFpSpoofed) return; window.__mixFpSpoofed = true;`.
- `var SEED = JSON.stringify(seed); var SEEDNUM = parseInt(SEED.slice(1, 9), 16) >>> 0;`
- Детерминированный шум:

```js
function noise(x, y, ch) {
  var n = (x * 374761393 + y * 668265263 + ch * 97 + SEEDNUM) | 0;
  n = (n ^ (n >>> 13)) * 1274126177 | 0;
  return ((n ^ (n >>> 16)) >>> 0) % 3 - 1;
}
```

- Canvas `getImageData`: вызвать оригинал, пройти пиксели (`i += 4`), для каналов R/G/B прибавить `noise(x, y, ch)`, клампить 0..255; `x = (i / 4) % width`, `y = Math.floor(i / 4 / width)`.
- Canvas `toDataURL`: создать `document.createElement('canvas')` тех же размеров, `drawImage(this)`, `getImageData`, возмутить те же пиксели, `putImageData`, вернуть оригинальный `toDataURL` вызванный на копии с исходными `arguments`; при любой ошибке — оригинал на `this`.
- Audio: `AudioBuffer.prototype.getChannelData` → копия `Float32Array` из оригинала, к каждому значению `+ noise(i, 0, 0) * 1e-7`; `AnalyserNode.prototype.getFloatFrequencyData` → оригинал + `noise(i, 0, 1) * 1e-7`.
- WebGL `getParameter`: `0x9245` → `'Google Inc.'`, `0x9246` → `'ANGLE (MIX)'`.
- Navigator через `Object.defineProperty(Navigator.prototype, name, { get: () => value, configurable: true })`: `hardwareConcurrency` 4, `deviceMemory` 8, `webdriver` false, `vendor` `'Google Inc.'`, `plugins`/`mimeTypes` — фиксированный типовой набор длиной 3.

- [ ] **Step 4: Прогнать тесты**

Run: `node --test tests/fingerprint-shim.test.js`
Expected: PASS

- [ ] **Step 5: Спайк порядка document-start**

Создать `scripts/e2e/fingerprint-order.e2e.js`:

```js
// Проверка: шим из preload успевает раньше первого inline-скрипта страницы.
// Запуск: npx electron scripts/e2e/fingerprint-order.e2e.js
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
app.disableHardwareAcceleration();
ipcMain.on('guest:settings', (e) => { e.returnValue = { auth: false, mode: 'standard', seed: '0123456789abcdef' }; });
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    webPreferences: { preload: path.join(__dirname, '..', '..', 'guest-preload.js'), sandbox: true, contextIsolation: true },
  });
  const html = '<script>window.__early = { spoofed: !!window.__mixFpSpoofed, hc: navigator.hardwareConcurrency };</script>';
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  const early = await win.webContents.executeJavaScript('window.__early');
  const pass = !!(early && early.spoofed);
  console.log((pass ? 'PASS' : 'FAIL') + ' document-start ordering ' + JSON.stringify(early));
  app.exit(pass ? 0 : 1);
});
```

Run: `npx electron scripts/e2e/fingerprint-order.e2e.js`
Expected: `PASS document-start ordering {"spoofed":true,...}`

Если FAIL: остановиться и вернуться к дизайну — CDP-fallback (`webContents.debugger` + `Page.addScriptToEvaluateOnNewDocument`) требует переноса исходника шима в модуль, доступный main, и меняет архитектуру. Не продолжать задачи 4-7 на непроверенном основании.

- [ ] **Step 6: Коммит**

```bash
git add guest-preload.js tests/fingerprint-shim.test.js scripts/e2e/fingerprint-order.e2e.js
git commit -m "feat: document-start fingerprint shim in guest preload"
```

---

## Task 4: Удалить старую подмену из app.js

**Files:**
- Modify: `app.js` (удалить `FINGERPRINT_SCRIPT` ~3200-3275 и инъекцию на `dom-ready` ~4281-4283)
- Test: `tests/fingerprint-shim.test.js` (добавить статические проверки)

**Interfaces:**
- Consumes: новый шим из Task 3 (единственный слой патчинга).
- Produces: ничего.

- [ ] **Step 1: Добавить падающий статический тест в `tests/fingerprint-shim.test.js`**

```js
test('app: legacy fingerprint script is gone', () => {
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  assert.ok(!app.includes('FINGERPRINT_SCRIPT'));
  assert.ok(!app.includes('__mixFpSpoofed'));
  assert.ok(!app.includes('Google SwiftShader'));
});
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `node --test tests/fingerprint-shim.test.js`
Expected: FAIL на `!app.includes('FINGERPRINT_SCRIPT')`

- [ ] **Step 3: Удалить старое**

- Удалить блок `const FINGERPRINT_SCRIPT = ...` целиком (вместе с комментарием 3200-3204).
- В `dom-ready` удалить `if (...) { wv.executeJavaScript(FINGERPRINT_SCRIPT...) }` (4281-4283), оставив косметическую фильтрацию и остальные ветки.
- Не трогать `isAuthTabUrl` и `shieldsForUrl`: они нужны косметической фильтрации.

- [ ] **Step 4: Прогнать все тесты**

Run: `npm test`
Expected: PASS, 0 не пройдено

- [ ] **Step 5: Коммит**

```bash
git add app.js tests/fingerprint-shim.test.js
git commit -m "refactor: drop legacy dom-ready fingerprint script"
```

---

## Task 5: Strict-поверхности

**Files:**
- Modify: `guest-preload.js`
- Test: `tests/fingerprint-shim.test.js`

**Interfaces:**
- Consumes: `buildFpShim(mode, seed)` из Task 3.
- Produces: те же сигнатуры; для `mode === 'strict'` дополнительные патчи.

- [ ] **Step 1: Написать падающие тесты**

```js
test('shim: strict adds screen rounding, battery removal and font limiting', () => {
  const { exports } = loadPreload({ auth: false, mode: 'strict', seed: 'aaaaaaaa' });
  const s = runShim(exports.buildFpShim('strict', 'aaaaaaaa'));
  assert.equal(s.screen.width % 100, 0);
  assert.equal(s.navigator.getBattery, undefined);
  const m = s.CanvasRenderingContext2D.prototype.measureText.call({ font: '12px FooBar' }, 'x');
  assert.equal(m, '12px sans-serif');
});

test('shim: standard leaves strict-only surfaces alone', () => {
  const { exports } = loadPreload({ auth: false, mode: 'standard', seed: 'aaaaaaaa' });
  const s = runShim(exports.buildFpShim('standard', 'aaaaaaaa'));
  assert.equal(s.screen.width, 1366);
  assert.equal(typeof s.navigator.getBattery, 'function');
  const m = s.CanvasRenderingContext2D.prototype.measureText.call({ font: '12px FooBar' }, 'x');
  assert.equal(m, '12px FooBar');
});
```

`runShim` из Task 3 уже содержит `screen: { width: 1366, height: 768 }`, `navigator.getBattery` и заглушку `measureText`, возвращающую `this.font`; при необходимости добавить их в тот же helper, не создавая второй.

- [ ] **Step 2: Убедиться, что тесты падают**

Run: `node --test tests/fingerprint-shim.test.js`
Expected: FAIL на `s.screen.width % 100`

- [ ] **Step 3: Реализовать strict-ветку в `buildFpShim`**

Только при `strict`:
- `screen.width/height/availWidth/availHeight` → округлить до ближайших 100 через `Object.defineProperty` на самом объекте `screen` (не на `Screen.prototype`: тест и реальный код читают `screen.width`).
- `delete navigator.getBattery` (и `BatteryManager`, если есть) через `try/catch`.
- `CanvasRenderingContext2D.prototype.measureText`: если `this.font` содержит семейство не из типового allowlist (`Arial, Helvetica, sans-serif, serif, monospace, Times New Roman, Courier New, Verdana, Georgia, Tahoma`), заменить семейство на `sans-serif`, сохранив размер, и вызвать оригинал.

- [ ] **Step 4: Прогнать тесты**

Run: `node --test tests/fingerprint-shim.test.js`
Expected: PASS

- [ ] **Step 5: Коммит**

```bash
git add guest-preload.js tests/fingerprint-shim.test.js
git commit -m "feat: strict fingerprint surfaces"
```

---

## Task 6: UI пресета

**Files:**
- Modify: `index.html` (секция `sec-privacy`, после настройки `cfgSpoofUA` ~604)
- Modify: `app.js` (объявления ~134, загрузка ~6256, `saveSettings` ~6356)
- Modify: `i18n.js`
- Test: `tests/fingerprint-main.test.js` (статические проверки) + существующий i18n-тест

**Interfaces:**
- Consumes: конфиг-ключ `fingerprintProtection` из Task 2.
- Produces: DOM-элемент `#cfgFingerprintProtection` со значениями `off|standard|strict`.

- [ ] **Step 1: Добавить падающий статический тест**

```js
test('ui: fingerprint preset selector is present and saved', () => {
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.match(index, /id="cfgFingerprintProtection"/);
  assert.match(app, /fingerprintProtection: elCfgFingerprintProtection/);
});
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `node --test tests/fingerprint-main.test.js`
Expected: FAIL

- [ ] **Step 3: Добавить UI и проводку**

`index.html` после настройки `cfgSpoofUA`:

```html
<div class="setting">
  <label>Защита от отпечатка<small>Детерминированный шум для canvas/audio/WebGL и нормализация navigator. Strict может ломать сайты; для сайта переопределяется в панели щита.</small></label>
  <select id="cfgFingerprintProtection">
    <option value="off">Выключена</option>
    <option value="standard">Стандартная</option>
    <option value="strict">Строгая</option>
  </select>
</div>
```

`app.js`:
- рядом с `elCfgReferrerPolicy` (~135): `const elCfgFingerprintProtection = document.getElementById('cfgFingerprintProtection');`
- при загрузке конфига (~6256): `if (elCfgFingerprintProtection) elCfgFingerprintProtection.value = config.fingerprintProtection || 'standard';`
- в `saveSettings` (~6356): `fingerprintProtection: elCfgFingerprintProtection ? elCfgFingerprintProtection.value : 'standard',`

`i18n.js` (каталог `en`): `'Защита от отпечатка': 'Fingerprint protection'`, `'Выключена': 'Off'`, `'Стандартная': 'Standard'`, `'Строгая': 'Strict'` и полный перевод текста `<small>`, если он ещё не переведён.

- [ ] **Step 4: Прогнать тесты**

Run: `npm test`
Expected: PASS, включая `i18n: every static Cyrillic UI string is translated`

- [ ] **Step 5: Коммит**

```bash
git add index.html app.js i18n.js tests/fingerprint-main.test.js
git commit -m "feat: fingerprint preset selector in settings"
```

---

## Task 7: Документация и финальная проверка

**Files:**
- Modify: `README.md` (раздел «Ограничения»)
- Modify: `docs/FUNCTIONAL-AUDIT.md` (новая партия)
- Modify: `docs/superpowers/specs/2026-12-19-fingerprint-protection-design.md` (статус → реализовано)

**Interfaces:** не добавляет кода.

- [ ] **Step 1: Обновить README**

В «Ограничениях» заменить строку про отсутствие защиты от отпечатков на: защита от отпечатка есть в режимах Off/Standard/Strict, но не заменяет нативную защиту Tor Browser и не гарантирует неотличимость.

- [ ] **Step 2: Добавить запись в FUNCTIONAL-AUDIT**

Раздел «Партия N (fingerprint)»: что сделано (policy, `guest:settings`, шим, strict, UI, удаление старого скрипта), какие тесты прогнаны, что осталось (подпись/иное, если есть).

- [ ] **Step 3: Отметить статус дизайна**

В дизайн-документе заменить `**Статус:** на согласование` на `**Статус:** реализовано (см. план 2026-12-19-fingerprint-protection.md)`.

- [ ] **Step 4: Финальная проверка**

Run: `npm test`
Expected: PASS, 0 не пройдено

Run: `npx electron scripts/e2e/fingerprint-order.e2e.js`
Expected: `PASS document-start ordering`

- [ ] **Step 5: Коммит**

```bash
git add README.md docs/FUNCTIONAL-AUDIT.md docs/superpowers/specs/2026-12-19-fingerprint-protection-design.md
git commit -m "docs: fingerprint protection shipped"
```

---

## Self-Review (заполнено при написании плана)

- **Покрытие спеки:** 5.1 → Task 1-2, 5.2 Standard → Task 3, Strict → Task 5, 5.3 → Task 2-3, 5.4 → Task 3 Step 5, 5.6 UI → Task 6, 5.7 миграция → Task 4, 5.8 файлы → File Structure, 6 тесты → Task 1, 3, 4, 5, 6, 7. Пробелов нет.
- **Порядок шагов:** каждый шаг даёт одно проверяемое действие; тесты идут до реализации.
- **Согласованность типов:** `buildFpShim(mode, seed)` одинаков в Task 3 и 5; `guest:settings` → `{ auth, mode, seed }` одинаков в Task 2 и 3; `fingerprintProtection` одинаков в Task 2, 6.
- **Review Focus:** все 5 строк имеют тест в задачах 1, 3, 4.
- **Пропорция:** код в плане ограничен тестами и сигнатурами; тела функций описаны правилами.
