#!/usr/bin/env node
// Обучение модели ранжирования на записанных кликах (data/search-clicks.json).
// Клик по результату = позитив, остальные результаты той же выдачи = негативы.
// Модель сохраняется в data/ranking-model.json и подхватывается сервером без перезапуска.
// Запуск: npm run search:train
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const config = require('../search-engine/config');
const ltr = require('../search-engine/learning-to-rank');

const clicksPath = config.RANKING.CLICKS_PATH;
const modelPath = config.RANKING.MODEL_PATH;

let clicks = [];
try { clicks = JSON.parse(fs.readFileSync(clicksPath, 'utf8')); } catch { clicks = []; }
if (!Array.isArray(clicks) || !clicks.length) {
  console.log('[TRAIN] Нет кликов (' + clicksPath + ') — модель не обучена, ранжирование остаётся эвристическим.');
  process.exit(0);
}

const samples = [];
for (const c of clicks) {
  if (!c || !Array.isArray(c.results)) continue;
  for (const r of c.results) {
    if (!r || !Array.isArray(r.features) || r.features.length < ltr.FEATURES.length) continue;
    samples.push({ features: r.features.slice(0, ltr.FEATURES.length), label: r.url === c.url ? 1 : 0 });
  }
}
const positives = samples.filter((s) => s.label === 1).length;
if (positives < 20) {
  console.log(`[TRAIN] Мало данных: кликов-позитивов ${positives} (нужно ≥20). Продолжайте собирать клики.`);
  process.exit(0);
}

const model = ltr.trainLogistic(samples, { epochs: 400, lr: 0.2, l2: 1e-4 });
if (!model) {
  console.log('[TRAIN] Не удалось обучить модель.');
  process.exit(1);
}
fs.mkdirSync(path.dirname(modelPath), { recursive: true });
fs.writeFileSync(modelPath, JSON.stringify(model, null, 2));
console.log(`[TRAIN] Готово: ${modelPath}`);
console.log(`  samples=${model.meta.samples} positives=${model.meta.positives} loss=${model.meta.loss}`);
console.log('  weights=' + JSON.stringify(model.weights));
