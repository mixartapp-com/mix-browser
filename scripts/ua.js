// Современный User-Agent для маскировки устаревшего Chromium Electron 28.
// Это обходной путь для сайтов, которые блокируют старые браузеры; реальный
// апгрейд Chromium делается обновлением Electron.

// Реальная версия Chromium текущего Electron (в обычном Node — запасное значение).
const CHROME_MAJOR = (function () {
  const v = parseInt(String((process.versions && process.versions.chrome) || '134').split('.')[0], 10);
  return v > 0 ? v : 134;
})();

function platformString(platform) {
  if (platform === 'win32') return 'Windows NT 10.0; Win64; x64';
  if (platform === 'darwin') return 'Macintosh; Intel Mac OS X 10_15_7';
  return 'X11; Linux x86_64';
}

function buildUserAgent(platform) {
  return 'Mozilla/5.0 (' + platformString(platform) + ') AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + CHROME_MAJOR + '.0.0.0 Safari/537.36';
}

function chromeClientHints() {
  const v = String(CHROME_MAJOR);
  return {
    'sec-ch-ua': '"Chromium";v="' + v + '", "Not_A Brand";v="24", "Google Chrome";v="' + v + '"',
    'sec-ch-ua-full-version': v + '.0.0.0',
    'sec-ch-ua-full-version-list': '"Chromium";v="' + v + '.0.0.0", "Not_A Brand";v="24.0.0.0", "Google Chrome";v="' + v + '.0.0.0"',
  };
}

module.exports = { CHROME_MAJOR, buildUserAgent, chromeClientHints, platformString };
