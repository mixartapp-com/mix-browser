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
