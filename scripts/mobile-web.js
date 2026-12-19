// Собирает web-ассеты мобильного приложения в www/ для Capacitor.
// Capacitor 9 не принимает webDir='.' (весь репозиторий), поэтому копируем
// белый список файлов оболочки — тот же набор, что у electron-builder.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'www');
const FILES = [
  'index.html', 'app.js', 'i18n.js', 'styles.css',
  'start.html', 'start.js', 'start.css',
  'totp.js', 'mix-icons.js', 'manifest.json',
];
const DIRS = ['assets', 'lang-packs'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let copied = 0;
for (const f of FILES) {
  const src = path.join(ROOT, f);
  if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(OUT, f)); copied++; }
}
for (const d of DIRS) {
  const src = path.join(ROOT, d);
  if (fs.existsSync(src)) { fs.cpSync(src, path.join(OUT, d), { recursive: true }); copied++; }
}
console.log('[MOBILE] www/ собран, элементов:', copied);
