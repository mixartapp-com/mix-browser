// Auto-updater for MIX Browser.
// Реализация без Squirrel: проверяем GitHub Releases и предлагаем скачать установщик.
// Такой подход честно работает для NSIS-сборок Windows/Linux и не требует подписи feed-сервера.

const https = require('node:https');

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

// Проверка обновлений: { available, current, latest, url, name, notes }
async function checkForUpdates() {
  const { app } = require('electron');
  const current = app.getVersion();
  const release = await fetchLatestRelease();
  if (!release || !release.tag_name) {
    return { available: false, current, latest: null, error: 'no-release-info' };
  }
  const latest = String(release.tag_name).replace(/^v/i, '');
  if (!isNewer(latest, current)) {
    return { available: false, current, latest, url: release.html_url || null };
  }
  return {
    available: true,
    current,
    latest,
    url: release.html_url || null,
    name: release.name || release.tag_name,
    notes: typeof release.body === 'string' ? release.body.slice(0, 2000) : '',
  };
}

// Скачивание: открываем страницу релиза — установщик скачает пользователь.
async function downloadUpdate(url) {
  try {
    const { shell } = require('electron');
    const target = typeof url === 'string' && /^https:\/\//i.test(url)
      ? url
      : `https://github.com/${UPDATE_CONFIG.owner}/${UPDATE_CONFIG.repo}/releases/latest`;
    await shell.openExternal(target);
    return { ok: true, opened: true, url: target };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'open-failed' };
  }
}

// Установка выполняется установщиком; приложение просто перезапускается.
function installUpdate() {
  try {
    const { app } = require('electron');
    app.relaunch();
    app.exit(0);
    return { ok: true, restarting: true };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'restart-failed' };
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
};
