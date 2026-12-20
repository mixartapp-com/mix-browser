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

function runShim(code, opts) {
  opts = opts || {};
  const image = opts.image || new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
  const measureText = opts.measureThrows
    ? function () { throw new Error('boom'); }
    : function () { return this.font; };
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
    CanvasRenderingContext2D: { prototype: { getImageData: () => ({ data: image.slice() }), measureText } },
    AudioBuffer: { prototype: { getChannelData: () => new Float32Array([1, 2, 3]) } },
    AudioContext: { prototype: {} },
    AnalyserNode: { prototype: { getFloatFrequencyData() {} } },
    WebGLRenderingContext: { prototype: { getParameter: () => 'real' } },
    WebGL2RenderingContext: { prototype: { getParameter: () => 'real' } },
    Navigator: { prototype: {} },
    navigator: { getBattery: () => Promise.resolve({}) },
    screen: opts.screen || { width: 1366, height: 768 },
  };
  if (opts.predefine) opts.predefine(sandbox.Navigator.prototype);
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
  assert.equal(s.WebGLRenderingContext.prototype.getParameter(0x9246), 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)');
  vm.runInNewContext(code, s); // второй запуск не должен бросать/дублировать
  assert.equal(desc('hardwareConcurrency'), 4);
});

test('shim: guard marker is neutral and non-enumerable, second run is a no-op', () => {
  const { exports } = loadPreload({ auth: false, mode: 'standard', seed: 'aaaaaaaa' });
  const code = exports.buildFpShim('standard', 'aaaaaaaa');
  const s = runShim(code);
  const marker = Symbol.for('c1a5f0e2');
  const desc = Object.getOwnPropertyDescriptor(s.window, marker);
  assert.ok(desc, 'guard marker is set');
  assert.equal(desc.enumerable, false);
  assert.deepEqual(Object.keys(s.window), []);
  vm.runInNewContext(code, s);
  assert.equal(Object.getOwnPropertyDescriptor(s.window, marker).value, 1);
  assert.ok(!source.includes('__mixFpSpoofed'));
  assert.ok(!source.includes('__mixFpStrict'));
});

test('shim: canvas noise depends on pixel content', () => {
  const { exports } = loadPreload({ auth: false, mode: 'standard', seed: 'aaaaaaaa' });
  const code = exports.buildFpShim('standard', 'aaaaaaaa');
  const read = (image) => Array.from(
    runShim(code, { image }).CanvasRenderingContext2D.prototype.getImageData.call({}, 0, 0, 2, 1).data
  ).join(',');
  const a = read(new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]));
  const b = read(new Uint8ClampedArray([11, 20, 30, 255, 40, 50, 60, 255]));
  assert.notEqual(a, b);
});

test('shim: getImageData noise uses the crop origin', () => {
  const { exports } = loadPreload({ auth: false, mode: 'standard', seed: 'aaaaaaaa' });
  const s = runShim(exports.buildFpShim('standard', 'aaaaaaaa'));
  const gid = s.CanvasRenderingContext2D.prototype.getImageData;
  const at = (sx, sy) => Array.from(gid.call({}, sx, sy, 2, 1).data).join(',');
  assert.equal(at(0, 0), at(0, 0)); // детерминизм
  assert.notEqual(at(0, 0), at(5, 7)); // origin учитывается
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

test('shim: toBlob and OffscreenCanvas are noise-patched once, deterministic and non-mutating', () => {
  const { exports } = loadPreload({ auth: false, mode: 'standard', seed: 'aaaaaaaa' });
  const code = exports.buildFpShim('standard', 'aaaaaaaa');
  const pixels = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
  // writeBack=true моделирует реальный контекст: putImageData меняет пиксели
  // самого холста, а не только объекта контекста.
  const makeCtxProto = (writeBack) => ({
    _pixels: null,
    drawImage(src) { this._pixels = src._pixels; },
    getImageData(sx, sy, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(this._pixels) }; },
    putImageData(img) {
      this._pixels = new Uint8ClampedArray(img.data);
      if (writeBack && this._canvas) this._canvas._pixels = new Uint8ClampedArray(img.data);
    },
  });
  const ctxProto = makeCtxProto(false);
  const offCtxProto = makeCtxProto(true);
  const makeCanvas = () => {
    const canvas = { width: 2, height: 1, getContext() { return this._ctx || (this._ctx = Object.create(ctxProto)); } };
    return canvas;
  };
  function OffscreenCanvas(width, height) {
    this.width = width;
    this.height = height;
    this._pixels = null;
  }
  OffscreenCanvas.prototype = {
    getContext() {
      if (!this._ctx) this._ctx = Object.assign(Object.create(offCtxProto), { _pixels: this._pixels, _canvas: this });
      return this._ctx;
    },
    convertToBlob() { return Array.from(this.getContext('2d')._pixels); },
  };
  const sandbox = {
    window: {}, Math, JSON, Object, Float32Array, Uint8ClampedArray,
    document: { createElement: makeCanvas },
    HTMLCanvasElement: {
      prototype: {
        width: 2, height: 1,
        toDataURL: () => 'x',
        toBlob: function (cb) { cb(Array.from(this.getContext('2d')._pixels)); },
      },
    },
    OffscreenCanvas,
    OffscreenCanvasRenderingContext2D: { prototype: offCtxProto },
    CanvasRenderingContext2D: { prototype: ctxProto },
    AudioBuffer: { prototype: { getChannelData: () => new Float32Array([1]) } },
    AnalyserNode: { prototype: { getFloatFrequencyData() {} } },
    WebGLRenderingContext: { prototype: { getParameter: () => 'real' } },
    WebGL2RenderingContext: { prototype: { getParameter: () => 'real' } },
    Navigator: { prototype: {} }, navigator: {}, screen: { width: 100, height: 100 },
  };
  vm.runInNewContext(code, sandbox);

  const canvas = Object.create(sandbox.HTMLCanvasElement.prototype);
  canvas._pixels = pixels;
  let blob;
  sandbox.HTMLCanvasElement.prototype.toBlob.call(canvas, (v) => { blob = v; });
  const direct = Array.from(sandbox.CanvasRenderingContext2D.prototype.getImageData
    .call(Object.assign(Object.create(ctxProto), { _pixels: pixels }), 0, 0, 2, 1).data);
  assert.notDeepEqual(blob, Array.from(pixels)); // шум реально применён
  assert.deepEqual(blob, direct); // ровно один проход, как у getImageData

  const off = new sandbox.OffscreenCanvas(2, 1);
  off._pixels = new Uint8ClampedArray(pixels);
  const offBlob1 = sandbox.OffscreenCanvas.prototype.convertToBlob.call(off);
  const afterFirst = Array.from(off._pixels);
  const offBlob2 = sandbox.OffscreenCanvas.prototype.convertToBlob.call(off);
  const afterSecond = Array.from(off._pixels);
  const offDirect = Array.from(sandbox.OffscreenCanvasRenderingContext2D.prototype.getImageData
    .call(Object.assign(Object.create(offCtxProto), { _pixels: pixels }), 0, 0, 2, 1).data);
  assert.notDeepEqual(offBlob1, Array.from(pixels)); // шум реально применён
  assert.deepEqual(offBlob1, offDirect); // ровно один проход
  assert.deepEqual(offBlob1, offBlob2); // повторное чтение детерминировано
  assert.deepEqual(afterFirst, Array.from(pixels)); // холст не изменён
  assert.deepEqual(afterSecond, Array.from(pixels));
});

test('shim: measureText failure does not escape and restores font', () => {
  const { exports } = loadPreload({ auth: false, mode: 'strict', seed: 'aaaaaaaa' });
  const s = runShim(exports.buildFpShim('strict', 'aaaaaaaa'), { measureThrows: true });
  const ctx = { font: '12px FooBar' };
  let result;
  assert.doesNotThrow(() => {
    result = s.CanvasRenderingContext2D.prototype.measureText.call(ctx, 'x');
  });
  assert.equal(result.width, 0);
  assert.equal(ctx.font, '12px FooBar');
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

test('shim: navigator descriptors are enumerable and plugins have array shape', () => {
  const { exports } = loadPreload({ auth: false, mode: 'standard', seed: 'aaaaaaaa' });
  const s = runShim(exports.buildFpShim('standard', 'aaaaaaaa'));
  for (const name of ['hardwareConcurrency', 'deviceMemory', 'webdriver', 'vendor', 'plugins', 'mimeTypes']) {
    const d = Object.getOwnPropertyDescriptor(s.Navigator.prototype, name);
    assert.ok(d, name + ' defined');
    assert.equal(d.enumerable, true, name + ' enumerable');
  }
  const plugins = Object.getOwnPropertyDescriptor(s.Navigator.prototype, 'plugins').get();
  assert.equal(plugins.length, 3);
  assert.equal(typeof plugins.item, 'function');
  assert.equal(plugins.item(0).name, 'PDF Viewer');
  assert.equal(plugins.namedItem('PDF Viewer').name, 'PDF Viewer');
});

test('shim: one non-configurable navigator property does not stop the rest', () => {
  const { exports } = loadPreload({ auth: false, mode: 'standard', seed: 'aaaaaaaa' });
  const s = runShim(exports.buildFpShim('standard', 'aaaaaaaa'), {
    predefine: (navProto) => Object.defineProperty(navProto, 'vendor', { value: 'locked', configurable: false }),
  });
  assert.equal(Object.getOwnPropertyDescriptor(s.Navigator.prototype, 'hardwareConcurrency').get(), 4);
  assert.ok(Object.getOwnPropertyDescriptor(s.Navigator.prototype, 'mimeTypes'), 'mimeTypes still patched');
});

test('shim: seed is folded over its whole length', () => {
  const { exports } = loadPreload({ auth: false, mode: 'standard', seed: 'zz' });
  const read = (seed) => Array.from(
    runShim(exports.buildFpShim('standard', seed)).CanvasRenderingContext2D.prototype.getImageData.call({}, 0, 0, 2, 1).data
  ).join(',');
  assert.notEqual(read('zz'), read('yy'));
});

test('shim: strict screen rounding keeps avail* within width/height', () => {
  const { exports } = loadPreload({ auth: false, mode: 'strict', seed: 'aaaaaaaa' });
  const s = runShim(exports.buildFpShim('strict', 'aaaaaaaa'), {
    screen: { width: 1366, height: 740, availWidth: 1366, availHeight: 751 },
  });
  assert.ok(s.screen.availHeight <= s.screen.height, JSON.stringify({ height: s.screen.height, availHeight: s.screen.availHeight }));
  assert.ok(s.screen.availWidth <= s.screen.width);
});

test('shim: executeJavaScript rejections are handled', () => {
  assert.match(source, /executeJavaScript\([\s\S]{0,80}?\.catch\(/);
});

test('app: legacy fingerprint script is gone', () => {
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  assert.ok(!app.includes('FINGERPRINT_SCRIPT'));
  assert.ok(!app.includes('__mixFpSpoofed'));
  assert.ok(!app.includes('Google SwiftShader'));
});
