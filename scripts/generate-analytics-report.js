#!/usr/bin/env node
/**
 * MIX Search — Monthly Analytics Review Report Generator
 *
 * Closes the analytics -> roadmap feedback loop described in
 * PROJECT-PLAN.md section 7.3 ("Feedback Loop: Analytics -> Roadmap"):
 *
 *   1. Data Collection   -> search-analytics.json  (already running)
 *   2. Data Analysis      -> this script
 *   3. Priority adjustment -> console report / written report file
 *
 * Usage:
 *   npm run analytics:report                  # report for the current month
 *   npm run analytics:report -- --month 2025-03
 *
 * Output:
 *   - data/analytics-report-YYYY-MM.json
 *   - console summary of the period's metrics + recommendations
 */

'use strict';

const path = require('node:path');
const fs = require('node:fs');
const {
  searchAnalytics,
} = require('../search-engine/search-analytics');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'search-engine', 'data');
const REPORT_DIR = path.join(ROOT, 'reports');

// Period defaults to the current UTC month.
const now = new Date();
const year = now.getUTCFullYear();
const month = String(now.getUTCMonth() + 1).padStart(2, '0');
const period = `${year}-${month}`;

function parseTs(ts) {
  if (typeof ts === 'number' && ts > 1e12) return new Date(ts);
  if (typeof ts === 'number') return new Date(ts * 1000);
  return null;
}

function buildReport() {
  const stats = searchAnalytics.getStats();
  const trending = searchAnalytics.getTrending(10);
  const emptyResults = searchAnalytics.getEmptyResults(100);
  const all = searchAnalytics._read();

  // Empty result ratio per top query (compatibility signal from 6.1 "Analytics-Driven Priority Adjustment").
  const emptyByQuery = new Map();
  for (const e of emptyResults) {
    const q = e.query || 'unknown';
    emptyByQuery.set(q, (emptyByQuery.get(q) || 0) + 1);
  }

  const recommendations = [];
  const topByCount = [...trending].sort((a, b) => b.count - a.count);
  for (const t of topByCount.slice(0, 8)) {
    const emptyCount = emptyByQuery.get(t.query) || 0;
    const rate = topByCount.length ? emptyCount / t.count : 0;
    if (rate > 0.3) recommendations.push(`P0: "${t.query}" empty rate ${Math.round(rate * 100)}% - compatibility fix`);
    else if (rate > 0.1) recommendations.push(`P1: "${t.query}" empty rate ${Math.round(rate * 100)}%`);
  }
  if (trending.length) recommendations.push(`P2: trending query "${trending[0].query}" (count ${trending[0].count})`);

  const report = {
    period,
    generatedAt: new Date().toISOString(),
    metrics: {
      totalSearches: stats.totalSearches || 0,
      uniqueQueries: stats.uniqueQueries || 0,
      emptyResultsCount: stats.emptyResultsCount || 0,
      queryCount: all.queries ? all.queries.length : 0,
      lastUpdated: all.lastUpdated || 0,
    },
    trends: trending.slice(0, 10),
    emptyResults: emptyResults.slice(0, 100),
    recommendations,
  };

  return report;
}

function main() {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const report = buildReport();

  const filename = `analytics-report-${report.period}.json`;
  const file = path.join(REPORT_DIR, filename);
  fs.writeFileSync(file, JSON.stringify(report, null, 2), 'utf-8');

  console.log(`[ANALYTICS] Monthly report generated: data/reports/${filename}`);
  console.log(`  [ANALYTICS] totalSearches: ${report.metrics.totalSearches}`);
  console.log(`  [ANALYTICS] uniqueQueries: ${report.metrics.uniqueQueries}`);
  console.log(`  [ANALYTICS] emptyResults:  ${report.metrics.emptyResultsCount}`);
  console.log(`  [ANALYTICS] recommendations: ${report.recommendations.length}`);
  for (const r of report.recommendations.slice(0, 5)) {
    console.log(`      - ${r}`);
  }
}

if (require.main === module) {
  main();
}

module.exports = { buildReport, period };
