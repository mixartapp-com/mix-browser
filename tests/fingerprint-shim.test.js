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

test('shim: toDataURL encodes exactly one noise pass, same as getImageData', () => {
  const { exports } = loadPreload({ auth: false, mode: 'standard', seed: 'aaaaaaaa' });
  const code = exports.buildFpShim('standard', 'aaaaaaaa');
  const source = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
  // Copy-контекст наследует patched-прототипу: со старым двойным шумом
  // toDataURL кодирует 2× шум, а прямой getImageData отдаёт 1×.
  const ctxProto = {
    _pixels: null,
    drawImage(src) { this._pixels = src._pixels; },
    getImageData() { return { width: 2, height: 1, data: new Uint8ClampedArray(this._pixels) }; },
    putImageData(img) { this._pixels = new Uint8ClampedArray(img.data); },
  };
  const sandbox = {
    window: {},
    Math,
    JSON,
    Object,
    Float32Array,
    Uint8ClampedArray,
    document: {
      createElement: () => {
        const canvas = { width: 0, height: 0 };
        canvas.getContext = () => canvas._ctx || (canvas._ctx = Object.create(ctxProto));
        return canvas;
      },
    },
    HTMLCanvasElement: {
      prototype: {
        width: 2,
        height: 1,
        toDataURL: function () { return JSON.stringify(Array.from(this.getContext('2d')._pixels)); },
      },
    },
    CanvasRenderingContext2D: { prototype: ctxProto },
    AudioBuffer: { prototype: { getChannelData: () => new Float32Array([1, 2, 3]) } },
    AnalyserNode: { prototype: { getFloatFrequencyData() {} } },
    WebGLRenderingContext: { prototype: { getParameter: () => 'real' } },
    WebGL2RenderingContext: { prototype: { getParameter: () => 'real' } },
    Navigator: { prototype: {} },
    navigator: {},
  };
  vm.runInNewContext(code, sandbox);
  const sourceCtx = Object.create(ctxProto);
  sourceCtx._pixels = source;
  const sourceCanvas = Object.create(sandbox.HTMLCanvasElement.prototype);
  sourceCanvas._pixels = source;
  const decoded = JSON.parse(sandbox.HTMLCanvasElement.prototype.toDataURL.call(sourceCanvas, 'image/png'));
  const direct = Array.from(sandbox.CanvasRenderingContext2D.prototype.getImageData.call(sourceCtx, 0, 0, 2, 1).data);
  assert.deepEqual(decoded, direct);
});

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

test('app: legacy fingerprint script is gone', () => {
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  assert.ok(!app.includes('FINGERPRINT_SCRIPT'));
  assert.ok(!app.includes('__mixFpSpoofed'));
  assert.ok(!app.includes('Google SwiftShader'));
});
