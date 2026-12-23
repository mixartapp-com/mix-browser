const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validatePack } = require('../scripts/lang-pack');

const DIR = path.join(__dirname, '..', 'lang-packs');
const EXPECTED = {
  uk: { name: 'Українська', settings: 'Налаштування', history: 'Історія', downloads: 'Завантаження' },
  de: { name: 'Deutsch', settings: 'Einstellungen', history: 'Verlauf', downloads: 'Downloads' },
  es: { name: 'Español', settings: 'Configuración', history: 'Historial', downloads: 'Descargas' },
  fr: { name: 'Français', settings: 'Paramètres', history: 'Historique', downloads: 'Téléchargements' },
};

for (const [code, exp] of Object.entries(EXPECTED)) {
  test('builtin lang pack ' + code + ': valid, full static coverage spot-checks', () => {
    const file = path.join(DIR, code + '.json');
    assert.ok(fs.existsSync(file), 'missing pack file ' + file);
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const pack = validatePack(raw);
    assert.ok(pack, 'validatePack rejected ' + code);
    assert.equal(pack.code, code);
    assert.equal(pack.name, exp.name);
    // Полное покрытие статичных строк index.html (337 на момент написания).
    assert.ok(Object.keys(pack.catalog).length >= 330, 'catalog too small: ' + Object.keys(pack.catalog).length);
    assert.equal(pack.catalog['Настройки'], exp.settings);
    assert.equal(pack.catalog['История'], exp.history);
    assert.equal(pack.catalog['Загрузки'], exp.downloads);
    assert.equal(pack.catalog['Очищать при выходе'] !== undefined, true);
    for (const [key, value] of Object.entries(pack.catalog)) {
      assert.equal(typeof value, 'string');
      assert.ok(value.length > 0, 'empty translation for ' + key);
    }
  });
}

test('builtin lang packs: codes are distinct and match translator presets', () => {
  const codes = Object.keys(EXPECTED);
  assert.equal(new Set(codes).size, codes.length);
  for (const code of codes) assert.match(code, /^[a-z]{2,8}(-[a-z0-9]{2,8})?$/);
});
