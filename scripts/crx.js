// Безопасная распаковка ZIP (полезная нагрузка CRX расширений).
// Заменяет extract-zip, у которого нет фикса для path traversal через symlink:
// здесь каждая запись проверяется до записи на диск, symlink-записи отклоняются,
// а итоговый путь обязан оставаться внутри destDir.
const fs = require('fs');
const path = require('path');
const yauzl = require('yauzl');

const MAX_ENTRIES = 10000;
const MAX_TOTAL_BYTES = 512 * 1024 * 1024;

// Итоговый путь записи внутри destDir или исключение.
function safeTarget(destDir, fileName) {
  const name = String(fileName || '').replace(/\\/g, '/');
  if (!name || name.startsWith('/') || /^[A-Za-z]:/.test(name)) throw new Error('unsafe-zip-entry');
  const segments = name.split('/').filter((s) => s !== '' && s !== '.');
  if (segments.includes('..')) throw new Error('unsafe-zip-entry');
  const root = path.resolve(destDir);
  const target = path.resolve(root, segments.join('/'));
  const rel = path.relative(root, target);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('unsafe-zip-entry');
  return target;
}

// Unix-режим из externalFileAttributes: symlink?
function isSymlink(entry) {
  const mode = (entry.externalFileAttributes || 0) >>> 16;
  return mode !== 0 && (mode & 0o170000) === 0o120000;
}

function isDirectory(entry) {
  return /\/$/.test(String(entry.fileName || ''));
}

function extractZip(zipBuf, destDir) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(destDir, { recursive: true });
    yauzl.fromBuffer(zipBuf, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err);
      let entries = 0;
      let total = 0;
      let settled = false;
      const fail = (e) => {
        if (settled) return;
        settled = true;
        try { zip.close(); } catch { /* ignore */ }
        // yauzl сам отвергает абсолютные и ../ имена ещё до выдачи записи:
        // приводим его ошибку к тому же контракту, что и наши проверки.
        reject(/invalid relative path|absolute path/i.test(String(e && e.message)) ? new Error('unsafe-zip-entry') : e);
      };
      zip.on('entry', (entry) => {
        let target;
        try {
          if (++entries > MAX_ENTRIES) throw new Error('zip-too-large');
          if (isSymlink(entry)) throw new Error('unsafe-zip-entry');
          target = safeTarget(destDir, entry.fileName);
          total += entry.uncompressedSize || 0;
          if (total > MAX_TOTAL_BYTES) throw new Error('zip-too-large');
          if (isDirectory(entry)) {
            fs.mkdirSync(target, { recursive: true });
            zip.readEntry();
            return;
          }
        } catch (e) {
          return fail(e);
        }
        zip.openReadStream(entry, (streamErr, stream) => {
          if (streamErr) return fail(streamErr);
          fs.mkdirSync(path.dirname(target), { recursive: true });
          const out = fs.createWriteStream(target);
          stream.on('error', fail);
          out.on('error', fail);
          out.on('close', () => { if (!settled) zip.readEntry(); });
          stream.pipe(out);
        });
      });
      zip.on('end', () => {
        if (settled) return;
        settled = true;
        resolve();
      });
      zip.on('error', fail);
      zip.readEntry();
    });
  });
}

module.exports = { extractZip, safeTarget, isSymlink, MAX_ENTRIES, MAX_TOTAL_BYTES };
