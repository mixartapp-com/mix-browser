'use strict';

// Группировка истории по календарным периодам (локальная зона) для панели
// истории. Чистая логика: используется и в unit-тестах (node), и в renderer
// (window.MIX_HISTORY_GROUPS через UMD-обёртку внизу).

var DAY_MS = 86400000;

function startOfDay(ms) {
  var d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// Границы периодов: [from, to); to === null означает «до настоящего момента».
function periodBounds(now) {
  var todayStart = startOfDay(now);
  return [
    { key: 'today', label: 'Сегодня', from: todayStart, to: null },
    { key: 'yesterday', label: 'Вчера', from: todayStart - DAY_MS, to: todayStart },
    { key: 'week', label: 'Последние 7 дней', from: todayStart - 6 * DAY_MS, to: todayStart - DAY_MS },
    { key: 'month', label: 'Последние 30 дней', from: todayStart - 29 * DAY_MS, to: todayStart - 6 * DAY_MS },
    { key: 'older', label: 'Старше', from: 0, to: todayStart - 29 * DAY_MS },
  ];
}

function groupHistoryByDate(entries, now) {
  var at = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
  var bounds = periodBounds(at);
  var groups = bounds.map(function (b) {
    return { key: b.key, label: b.label, from: b.from, to: b.to, items: [] };
  });
  var list = Array.isArray(entries) ? entries.filter(function (e) { return e && typeof e.lastVisit === 'number'; }) : [];
  for (var i = 0; i < list.length; i++) {
    var ts = list[i].lastVisit;
    for (var j = 0; j < bounds.length; j++) {
      var b = bounds[j];
      if (ts >= b.from && (b.to === null || ts < b.to)) { groups[j].items.push(list[i]); break; }
    }
  }
  return groups.filter(function (g) {
    if (g.items.length) g.items.sort(function (a, b) { return b.lastVisit - a.lastVisit; });
    return g.items.length > 0;
  });
}

var api = { startOfDay: startOfDay, periodBounds: periodBounds, groupHistoryByDate: groupHistoryByDate };

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
} else if (typeof window !== 'undefined') {
  window.MIX_HISTORY_GROUPS = api;
}
