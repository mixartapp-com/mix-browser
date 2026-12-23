// Проверка: шим из preload успевает раньше первого inline-скрипта страницы,
// применяется во вложенных фреймах и НЕ применяется на auth-страницах.
// Запуск: npx electron scripts/e2e/fingerprint-order.e2e.js
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const http = require('node:http');
const fpPolicy = require('../../scripts/fingerprint-policy');
app.disableHardwareAcceleration();
// Настоящая политика, а не заглушка: auth-хосты (в т.ч. /login) получают off.
ipcMain.on('guest:settings', (e) => {
  let url = '';
  try { url = (e.senderFrame && e.senderFrame.url) || e.sender.getURL() || ''; } catch { /* ignore */ }
  e.returnValue = fpPolicy.guestSettings({ preset: 'strict', shields: {}, url, oauthCompat: true, seed: '0123456789abcdef' });
});

// Нейтральный guard-ключ шима (см. guest-preload.js).
const GUARD = "Symbol.for('c1a5f0e2')";
const parentHtml = '<!doctype html><html><body>top<script>window.__early = {'
  + ' spoofed: !!window[' + GUARD + '],'
  + ' hc: navigator.hardwareConcurrency,'
  + ' nativeGid: /\\[native code\\]/.test(CanvasRenderingContext2D.prototype.getImageData.toString())'
  + ' };</script></body></html>';

app.whenReady().then(async () => {
  const server = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(req.url === '/frame' ? '<!doctype html><html><body>frame</body></html>' : parentHtml);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', '..', 'guest-preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // Как в main.js (will-attach-webview): preload исполняется в каждом фрейме.
      nodeIntegrationInSubFrames: true,
    },
  });
  await win.loadURL('http://127.0.0.1:' + port + '/');
  const early = await win.webContents.executeJavaScript('window.__early');

  // Создаём same-origin iframe из самой страницы и читаем его realm.
  const frame = await win.webContents.executeJavaScript(`new Promise(function (resolve) {
    var f = document.createElement('iframe');
    var done = false;
    function check() {
      if (done) return;
      done = true;
      try {
        var w = f.contentWindow;
        resolve({
          spoofed: !!w[${GUARD}],
          hc: w.navigator.hardwareConcurrency,
          nativeGid: /\\[native code\\]/.test(w.CanvasRenderingContext2D.prototype.getImageData.toString())
        });
      } catch (e) { resolve({ error: String(e) }); }
    }
    f.addEventListener('load', check);
    f.src = '/frame';
    document.body.appendChild(f);
    setTimeout(check, 1000);
  })`);

  const topOk = !!(early && (early.spoofed || !early.nativeGid) && early.hc === 4);
  const frameOk = !!(frame && (frame.spoofed || !frame.nativeGid) && frame.hc === 4);

  // Auth-исключение: /login по пути распознаётся isAuthUrl, шим не применяется.
  await win.loadURL('http://127.0.0.1:' + port + '/login');
  const authEarly = await win.webContents.executeJavaScript('window.__early');
  const authOk = !!(authEarly && authEarly.spoofed === false && authEarly.nativeGid === true);

  const pass = topOk && frameOk && authOk;
  console.log((pass ? 'PASS' : 'FAIL') + ' fingerprint realms'
    + ' top ' + JSON.stringify(early)
    + ' subframe ' + JSON.stringify(frame)
    + ' auth ' + JSON.stringify(authEarly));
  try { server.close(); } catch (e) { /* ignore */ }
  app.exit(pass ? 0 : 1);
});
