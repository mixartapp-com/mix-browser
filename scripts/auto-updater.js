// Auto-updater for MIX Browser.
// Реализация без Squirrel: проверяем GitHub Releases, скачиваем подходящий
// установщик и запускаем его. Не требует подписи feed-сервера.
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');

const UPDATE_CONFIG = {
  owner: 'mixartapp-com',
  repo: 'mix-browser',
  channel: 'stable',
  timeoutMs: 8000,
};

function apiUrl() {
  return `https://api.github.com/repos/${UPDATE_CONFIG.owner}/${UPDATE_CONFIG.repo}/releases/latest`;
}

function parseVersion(v) {
  return String(v || '')
    .trim()
    .replace(/^v/i, '')
    .split(/[.+-]/)
    .map((part) => parseInt(part, 10))
    .map((n) => (Number.isFinite(n) ? n : 0));
}

function isNewer(latest, current) {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

// Выбираем установщик под текущую платформу из assets релиза.
function pickAsset(release) {
  const assets = Array.isArray(release && release.assets) ? release.assets : [];
  if (!assets.length) return null;
  const patterns = process.platform === 'win32'
    ? [/setup.*\.exe$/i, /\.exe$/i]
    : process.platform === 'darwin'
      ? [/\.dmg$/i, /\.zip$/i]
      : [/\.appimage$/i, /\.deb$/i, /\.rpm$/i];
  for (const re of patterns) {
    const a = assets.find((x) => x && typeof x.name === 'string' && re.test(x.name) && typeof x.browser_download_url === 'string');
    if (a) return { name: a.name, url: a.browser_download_url, size: a.size || 0 };
  }
  return null;
}

function escapeRegExp(s) {
  return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Достаём sha512 нужного файла из latest.yml.
// Имена нормализуем (пробелы/точки/дефисы эквивалентны): electron-builder
// пишет в yml имена через дефисы, GitHub API отдаёт ассеты с точками.
function normAssetName(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function findSha512(ymlText, assetName) {
  if (!ymlText || !assetName) return null;
  const target = normAssetName(assetName);
  if (!target) return null;
  const re = /url:\s*(.+?)\s*\r?\n\s*sha512:\s*([A-Za-z0-9+/=]+)/g;
  let m;
  while ((m = re.exec(String(ymlText))) !== null) {
    if (normAssetName(m[1]) === target) return m[2];
  }
  return null;
}

// Простой GET текста с редиректами (для latest.yml с контрольными суммами).
function fetchText(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'MIX-Browser-Updater' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 4) {
        res.resume();
        return fetchText(new URL(res.headers.location, url).href, redirects + 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('http-' + res.statusCode)); }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; if (body.length > 2 * 1024 * 1024) { req.destroy(); reject(new Error('too-large')); } });
      res.on('end', () => resolve(body));
    });
    req.setTimeout(UPDATE_CONFIG.timeoutMs, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

// sha512 файла (base64) в потоке, без загрузки всего файла в память.
function sha512File(file) {
  return new Promise((resolve, reject) => {
    const hash = require('node:crypto').createHash('sha512');
    const rs = fs.createReadStream(file);
    rs.on('data', (chunk) => hash.update(chunk));
    rs.on('end', () => resolve(hash.digest('base64')));
    rs.on('error', reject);
  });
}

function fetchLatestRelease() {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const req = https.get(
      apiUrl(),
      {
        headers: {
          'User-Agent': 'MIX-Browser-Updater',
          Accept: 'application/vnd.github+json',
        },
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          return done(null);
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
          if (body.length > 1024 * 1024) {
            req.destroy();
            done(null);
          }
        });
        res.on('end', () => {
          try { done(JSON.parse(body)); } catch { done(null); }
        });
      }
    );
    req.setTimeout(UPDATE_CONFIG.timeoutMs, () => {
      req.destroy();
      done(null);
    });
    req.on('error', () => done(null));
  });
}

// Проверка обновлений: { available, current, latest, url, assetUrl, assetName, name, notes }
async function checkForUpdates() {
  const { app } = require('electron');
  const current = app.getVersion();
  const release = await fetchLatestRelease();
  if (!release || !release.tag_name) {
    return { available: false, current, latest: null, error: 'no-release-info' };
  }
  const latest = String(release.tag_name).replace(/^v/i, '');
  const asset = pickAsset(release);
  // Контрольная сумма из latest.yml (electron-builder кладёт её в релиз).
  let assetSha512 = null;
  if (asset) {
    try {
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const yml = assets.find((a) => a && /^latest.*\.yml$/i.test(a.name || '') && typeof a.browser_download_url === 'string');
      if (yml) {
        const text = await fetchText(yml.browser_download_url);
        assetSha512 = findSha512(text, asset.name);
      }
    } catch { assetSha512 = null; }
  }
  if (!isNewer(latest, current)) {
    return { available: false, current, latest, url: release.html_url || null };
  }
  return {
    available: true,
    current,
    latest,
    url: release.html_url || null,
    assetUrl: asset ? asset.url : null,
    assetName: asset ? asset.name : null,
    assetSha512,
    name: release.name || release.tag_name,
    notes: typeof release.body === 'string' ? release.body.slice(0, 2000) : '',
  };
}

// Скачивание файла с поддержкой редиректов и прогрессом.
function downloadFile(url, dest, onProgress, redirects = 0) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'MIX-Browser-Updater' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 6) {
        res.resume();
        const next = new URL(res.headers.location, url).href;
        return downloadFile(next, dest, onProgress, redirects + 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('http-' + res.statusCode));
      }
      const total = parseInt(res.headers['content-length'] || '0', 10) || 0;
      let received = 0;
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const out = fs.createWriteStream(dest);
      res.on('data', (chunk) => {
        received += chunk.length;
        if (onProgress && total > 0) {
          try { onProgress({ percent: Math.round((received / total) * 100), received, total }); } catch { /* ignore */ }
        }
      });
      res.on('error', reject);
      out.on('error', reject);
      out.on('finish', () => out.close(() => resolve({ path: dest, size: received })));
      res.pipe(out);
    });
    req.setTimeout(UPDATE_CONFIG.timeoutMs * 6, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

// Скачивание обновления. arg: info из checkForUpdates, URL файла или URL страницы релиза.
async function downloadUpdate(arg, onProgress) {
  const { app, shell } = require('electron');
  try {
    let url = '';
    let version = '';
    let expectedSha512 = '';
    if (arg && typeof arg === 'object') {
      url = arg.assetUrl || arg.url || '';
      version = arg.latest || '';
      expectedSha512 = arg.assetSha512 || arg.sha512 || '';
    } else if (typeof arg === 'string') {
      url = arg;
    }

    // Если это не прямой файл установщика — уточняем актуальный asset.
    if (!/\.(exe|msi|appimage|deb|rpm|dmg|zip|pkg)(\?|$)/i.test(url)) {
      const info = await checkForUpdates();
      if (info && info.available && info.assetUrl) {
        url = info.assetUrl;
        version = info.latest || version;
      } else if (url) {
        await shell.openExternal(url);
        return { ok: true, opened: true, url };
      } else {
        return { ok: false, error: 'no-update' };
      }
    }

    if (!/^https:\/\//i.test(url)) return { ok: false, error: 'bad-url' };

    const dir = path.join(app.getPath('userData'), 'updates');
    const base = decodeURIComponent(new URL(url).pathname.split('/').pop() || 'MIX-Browser-update.exe');
    const name = base.replace(/[^\w.\-]+/g, '_') || 'MIX-Browser-update.exe';
    const dest = path.join(dir, name);
    await downloadFile(url, dest, onProgress);
    if (expectedSha512) {
      const actual = await sha512File(dest);
      if (actual !== expectedSha512) {
        try { fs.rmSync(dest, { force: true }); } catch { /* ignore */ }
        return { ok: false, error: 'checksum-mismatch' };
      }
      return { ok: true, filePath: dest, fileName: name, version, verified: true };
    }
    return { ok: true, filePath: dest, fileName: name, version, verified: false };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'download-failed' };
  }
}

// Установка: запускаем скачанный установщик (Windows) или открываем файл, затем выходим.
function installUpdate(filePath) {
  try {
    const { app, shell } = require('electron');
    const updatesDir = path.resolve(path.join(app.getPath('userData'), 'updates')) + path.sep;
    const resolved = typeof filePath === 'string' ? path.resolve(filePath) : '';
    if (resolved && !resolved.startsWith(updatesDir)) {
      return { ok: false, error: 'forbidden-path' };
    }
    if (resolved && /\.(exe|msi)$/i.test(resolved) && fs.existsSync(resolved)) {
      const { spawn } = require('node:child_process');
      const child = spawn(resolved, [], { detached: true, stdio: 'ignore' });
      child.unref();
      setTimeout(() => { try { app.quit(); } catch { /* ignore */ } }, 400);
      return { ok: true, installing: true };
    }
    if (resolved && fs.existsSync(resolved)) {
      shell.openPath(resolved);
      return { ok: true, opened: true };
    }
    app.relaunch();
    app.exit(0);
    return { ok: true, restarting: true };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'install-failed' };
  }
}

// Фоновая проверка при старте: уведомляем оболочку, ничего не устанавливаем молча.
function setupAutoUpdater(mainWindow) {
  checkForUpdates()
    .then((info) => {
      if (!info || !info.available) return;
      try {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('update:available', info);
        }
      } catch { /* ignore */ }
    })
    .catch(() => { /* offline — не мешаем запуску */ });
}

module.exports = {
  checkForUpdates,
  downloadUpdate,
  installUpdate,
  setupAutoUpdater,
  isNewer,
  pickAsset,
  findSha512,
  sha512File,
};
