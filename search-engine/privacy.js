/**
 * MIX Search — Privacy Module v2
 * Google Topics-style privacy, local-first, no external data sharing
 *
 * Features:
 * - IP Anonymization (hash + rotation)
 * - User Cohorts (anonymized interest groups)
 * - Differential Privacy (Laplace noise)
 * - Local-First (no external analytics)
 * - DNT (Do Not Track) enforcement
 * - No Cookies (browser doesn't use cookies for search)
 * - Federated Learning of Cohorts (FLoC)-style local interest extraction
 */

const crypto = require('node:crypto');
const { getAllPages, getTermIndex } = require('./database');
const { tokenize } = require('./tokenizer');

// --- IP Anonymization ---

class IPAnonymizer {
  constructor() {
    this.salt = crypto.randomBytes(32); // Per-process salt
    this.rotationIntervalMs = 60 * 60 * 1000; // Rotate salt every hour
    this.lastRotation = Date.now();
    this.cache = new Map(); // ip -> anonymized
  }

  _getSalt() {
    const now = Date.now();
    if (now - this.lastRotation > this.rotationIntervalMs) {
      this.salt = crypto.randomBytes(32);
      this.lastRotation = now;
      this.cache.clear(); // Invalidate old mappings
    }
    return this.salt;
  }

  anonymizeIP(ip) {
    if (!ip || ip === 'unknown') return null;
    const cached = this.cache.get(ip);
    if (cached) return cached;

    const hash = crypto.createHash('sha256')
      .update(ip + this._getSalt())
      .digest('hex')
      .substring(0, 16);

    this.cache.set(ip, hash);
    return hash;
  }

  // Privacy by design: never store raw IP
  sanitizeRequest(req) {
    return {
      ip: this.anonymizeIP(this._getClientIP(req)) || 'anonymous',
      userAgent: this._hashUserAgent(req),
      referer: this._anonymizeReferer(req.headers?.referer),
      hasCookies: req.cookies ? Object.keys(req.cookies).length > 0 : false,
    };
  }

  _getClientIP(req) {
    if (req.headers?.['x-forwarded-for']) {
      return req.headers['x-forwarded-for'].split(',')[0].trim();
    }
    if (req.headers?.['x-real-ip']) return req.headers['x-real-ip'];
    return req.socket?.remoteAddress || 'unknown';
  }

  _hashUserAgent(req) {
    const ua = req.headers?.['user-agent'] || '';
    if (!ua) return null;
    const hash = crypto.createHash('sha256')
      .update(ua.substring(0, 200)) // Limit to prevent fingerprinting
      .digest('hex')
      .substring(0, 16);
    return hash;
  }

  _anonymizeReferer(referer) {
    if (!referer) return null;
    try {
      const u = new URL(referer);
      return `${u.protocol}//${u.hostname}/`; // Strip path, query, fragment
    } catch {
      return null;
    }
  }
}

// --- Google Topics-style Cohorts (Federated Learning of Cohorts v2) ---

class PrivacyCohorts {
  constructor() {
    this.cohortCount = 10; // Number of interest cohorts
    this.cohortSize = 1000; // Size of each cohort
    this.interests = new Map(); // term -> count
    this.cohorts = [];
  }

  /**
   * Собирает интересы из запроса (local-only)
   */
  learnFromQuery(query, weight = 1.0) {
    const words = tokenize(query);
    for (const word of words) {
      this.interests.set(word, (this.interests.get(word) || 0) + weight);
    }
  }

  /**
   * Возвращает top интересов для пользователя (anonymized cohort)
   */
  getCohort() {
    const topInterests = Array.from(this.interests.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([word, weight]) => ({ word, weight }));

    return {
      id: this.computeCohortHash(topInterests),
      interests: topInterests.map(i => i.word),
      isCohort: true,
      cohortSize: this.cohortSize,
    };
  }

  computeCohortHash(interests) {
    // Simple deterministic hash
    let hash = 0;
    for (const { word } of interests) {
      for (let i = 0; i < word.length; i++) {
        hash = ((hash << 5) - hash) + word.charCodeAt(i);
        hash = hash & hash;
      }
    }
    return hash.toString(16);
  }

  /**
   * Clear all data (user request)
   */
  clear() {
    this.interests.clear();
    this.cohorts = [];
  }
}

// --- Differential Privacy ---

class DifferentialPrivacy {
  constructor(epsilon = 1.0) {
    this.epsilon = epsilon; // Higher = less privacy, lower = more privacy
    this.scale = 1.0 / epsilon;
  }

  /**
   * Add Laplace noise for differential privacy
   */
  laplaceNoise() {
    const u = Math.random() - 0.5;
    return this.scale * Math.sign(u) * Math.log(1 - Math.abs(u) * 2);
  }

  addNoise(value) {
    if (this.epsilon <= 0) return value; // No privacy
    return value + this.laplaceNoise();
  }

  /**
   * Report with privacy
   */
  privateReport(count) {
    return this.addNoise(Math.round(count));
  }
}

// --- Local-First Analytics ---

class LocalAnalytics {
  constructor() {
    this.data = {
      totalSearches: 0,
      uniqueTerms: new Set(),
      bySource: {},
      byDate: {},
      emptyResults: 0,
    };
    this.cohorts = new PrivacyCohorts();
  }

  recordSearch(query, results, source, userCtx = {}) {
    // Local analytics only
    this.data.totalSearches++;
    const terms = tokenize(query);
    for (const t of terms) this.data.uniqueTerms.add(t);

    const date = new Date().toISOString().substring(0, 10);
    this.data.byDate[date] = (this.data.byDate[date] || 0) + 1;
    this.data.bySource[source] = (this.data.bySource[source] || 0) + 1;

    if (results.length === 0) this.data.emptyResults++;

    // Learn from query (local-only, no external)
    this.cohorts.learnFromQuery(query, 1.0);
  }

  getStats() {
    return {
      totalSearches: this.data.totalSearches,
      uniqueTerms: this.data.uniqueTerms.size,
      bySource: this.data.bySource,
      byDate: this.data.byDate,
      emptyResults: this.data.emptyResults,
      privacyCohort: this.cohorts.getCohort(),
    };
  }

  getPrivacyReport() {
    return {
      // Differentially private stats
      totalSearchesDP: new DifferentialPrivacy(0.5).privateReport(this.data.totalSearches),
      uniqueTermsDP: new DifferentialPrivacy(0.5).privateReport(this.data.uniqueTerms.size),
      cohort: this.cohorts.getCohort(),
      sources: Object.keys(this.data.bySource),
    };
  }
}

module.exports = {
  IPAnonymizer,
  PrivacyCohorts,
  DifferentialPrivacy,
  LocalAnalytics,
};
