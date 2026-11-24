/**
 * MIX Search — Rate Limiting (защита от DDoS и brute force)
 * Окно фиксированного времени на IP-адрес
 */

const config = require('./config');

class RateLimiter {
  constructor() {
    this.enabled = config.RATE_LIMIT_ENABLED !== false;
    this.windowMs = config.RATE_LIMIT_WINDOW_MS || 60 * 1000;
    this.maxRequests = config.RATE_LIMIT_MAX_REQUESTS || 60;
    this.clients = new Map(); // ip -> { count, resetAt }
  }

  _getClientKey(ip) {
    return ip || 'unknown';
  }

  /**
   * Проверяет, не превышен ли лимит для клиента.
   * @returns {boolean} true — запрос разрешён, false — лимит превышен
   */
  check(ip) {
    if (!this.enabled) return true;

    const key = this._getClientKey(ip);
    const now = Date.now();
    let client = this.clients.get(key);

    if (!client || now > client.resetAt) {
      client = { count: 1, resetAt: now + this.windowMs };
      this.clients.set(key, client);
      return true;
    }

    if (client.count >= this.maxRequests) {
      return false;
    }

    client.count += 1;
    return true;
  }

  getRemaining(ip) {
    const key = this._getClientKey(ip);
    const client = this.clients.get(key);
    if (!client) return this.maxRequests;
    return Math.max(0, this.maxRequests - client.count);
  }

  reset(ip) {
    const key = this._getClientKey(ip);
    this.clients.delete(key);
  }

  stats() {
    return {
      enabled: this.enabled,
      windowMs: this.windowMs,
      maxRequests: this.maxRequests,
      activeClients: this.clients.size,
    };
  }
}

const rateLimiter = new RateLimiter();

// Express middleware
function rateLimitMiddleware(req, res, next) {
  const ip = req.ip || req.connection.remoteAddress || req.socket.remoteAddress || 'unknown';
  if (!rateLimiter.check(ip)) {
    res.set('Retry-After', Math.ceil(config.RATE_LIMIT_WINDOW_MS / 1000));
    return res.status(429).json({
      error: 'Too many requests',
      message: 'Превышен лимит запросов. Попробуйте позже.',
      retryAfter: Math.ceil(config.RATE_LIMIT_WINDOW_MS / 1000),
    });
  }
  res.set('X-RateLimit-Limit', rateLimiter.maxRequests);
  res.set('X-RateLimit-Remaining', rateLimiter.getRemaining(ip));
  next();
}

module.exports = { RateLimiter, rateLimiter, rateLimitMiddleware };