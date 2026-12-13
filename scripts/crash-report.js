// Формирование и хранение отчётов о падениях (без внешних сервисов по умолчанию).
const fs = require('node:fs');
const path = require('node:path');

function buildCrashReport({ kind, details, version, platform, arch, now }) {
  const time = now || Date.now();
  const d = details || {};
  return {
    id: 'crash-' + time.toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    at: new Date(time).toISOString(),
    kind: String(kind || 'unknown'),
    reason: d.reason ? String(d.reason) : '',
    exitCode: d.exitCode !== undefined ? d.exitCode : null,
    processType: d.type ? String(d.type) : '',
    serviceName: d.serviceName ? String(d.serviceName) : '',
    version: String(version || ''),
    platform: String(platform || process.platform),
    arch: String(arch || process.arch),
  };
}

function listReports(dir, limit = 20) {
  try {
    return fs.readdirSync(dir)
      .filter((f) => /^crash-.*\.json$/.test(f))
      .map((f) => {
        try {
          const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
          return { ...data, file: f };
        } catch { return null; }
      })
      .filter(Boolean)
      .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      .slice(0, limit);
  } catch { return []; }
}

function writeReport(dir, report, keep = 20) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, report.id + '.json'), JSON.stringify(report, null, 2));
    const all = fs.readdirSync(dir).filter((f) => /^crash-.*\.json$/.test(f));
    if (all.length > keep) {
      all.map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
        .sort((a, b) => b.t - a.t)
        .slice(keep)
        .forEach((x) => { try { fs.rmSync(path.join(dir, x.f), { force: true }); } catch { /* ignore */ } });
    }
    return true;
  } catch { return false; }
}

function clearReports(dir) {
  try {
    for (const f of fs.readdirSync(dir)) {
      if (/^crash-.*\.json$/.test(f)) fs.rmSync(path.join(dir, f), { force: true });
    }
    return true;
  } catch { return false; }
}

module.exports = { buildCrashReport, listReports, writeReport, clearReports };
